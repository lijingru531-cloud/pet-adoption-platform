/**
 * 中间件：JWT 鉴权、异步异常兜底、统一错误处理、文件上传
 */
import jwt from 'jsonwebtoken';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import config from './config.js';
import { users } from './db.js';
import { ERROR_CODE, fail } from './response.js';
import { genId } from './util.js';

/** 从 Authorization: Bearer <token> 解析 userId */
export function signToken(userId, role = 'user') {
  return jwt.sign({ userId, role }, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.JWT_SECRET);
  } catch (e) {
    return null;
  }
}

/** 鉴权中间件：注入 req.userId；未登录返回 1001 */
export function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? verifyToken(token) : null;
  if (!payload || !payload.userId) {
    return res.json(fail(ERROR_CODE.UNAUTHORIZED));
  }
  const user = users.getById(payload.userId);
  if (!user || user.status !== 'active') {
    return res.json(fail(ERROR_CODE.UNAUTHORIZED));
  }
  req.userId = payload.userId;
  req.user = user;
  req.role = payload.role || user.role || 'user';
  next();
}

/** 可选鉴权：有 token 则注入，无 token 放行（游客） */
export function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? verifyToken(token) : null;
  if (payload && payload.userId) {
    const user = users.getById(payload.userId);
    if (user) {
      req.userId = payload.userId;
      req.user = user;
      req.role = user.role || 'user';
    }
  }
  next();
}

/** 包装 async 处理器，异常统一交给错误中间件 */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/** 统一错误处理：未知异常 -> 5000 */
export function errorHandler(err, req, res, next) {
  // multer 错误归一为参数错误
  if (err && err.name === 'MulterError') {
    return res.json(fail(ERROR_CODE.INVALID_PARAM, err.message || '文件上传失败'));
  }
  console.error('[server] unhandled error:', err);
  return res.json(fail(ERROR_CODE.SERVER_ERROR));
}

/** 文件上传（图片），存储到 server/uploads */
fs.mkdirSync(config.UPLOAD_DIR, { recursive: true });
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '') || '.jpg';
    cb(null, `${genId('img')}${ext}`);
  },
});
export const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('仅支持图片文件'));
  },
});
