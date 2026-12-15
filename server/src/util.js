/**
 * 通用工具：唯一 ID、日期、年龄判定、JSON 编解码
 */
import crypto from 'node:crypto';

/** 生成唯一 ID（与前端 genId 前缀风格一致） */
export function genId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

/** 今日日期串（Y-M-D），用于 AI 配额计数 */
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** 根据生日计算是否未成年（<18） */
export function isMinorByBirthday(birthday) {
  if (!birthday) return false;
  const b = new Date(birthday);
  if (Number.isNaN(b.getTime())) return false;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age < 18;
}

/** JSON 字段序列化入库 */
export function toJson(v) {
  return JSON.stringify(v ?? null);
}

/** JSON 字段反序列化出库（数组/对象） */
export function fromJson(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback;
  try {
    return JSON.parse(v);
  } catch (e) {
    return fallback;
  }
}

/** 通用 JSON 数组解析（默认 []） */
export function toArray(v) {
  const r = fromJson(v, []);
  return Array.isArray(r) ? r : [];
}

/** 通用 JSON 对象解析（默认 {}） */
export function toObject(v) {
  const r = fromJson(v, {});
  return r && typeof r === 'object' && !Array.isArray(r) ? r : {};
}

/** 联系方式加密：与前端 src/utils/crypto.js 的 XOR + Base64 算法一致，供服务端生成 contactEnc */
const CONTACT_SECRET = 'pet-adoption-demo-secret';
export function encryptContact(plainText) {
  if (!plainText) return '';
  const s = String(plainText);
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    out += String.fromCharCode(s.charCodeAt(i) ^ CONTACT_SECRET.charCodeAt(i % CONTACT_SECRET.length));
  }
  return Buffer.from(out, 'utf8').toString('base64');
}
