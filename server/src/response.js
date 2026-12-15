/**
 * 统一响应与错误码（架构设计 8.2）
 * 响应结构 { code, data, message }，与前端 request.js 归一逻辑对齐。
 */
export const ERROR_CODE = {
  SUCCESS: 0,
  UNAUTHORIZED: 1001,
  FORBIDDEN: 1002,
  INVALID_PARAM: 2001,
  AI_QUOTA_EXCEEDED: 3001,
  CONTENT_BLOCKED: 3002,
  CONTENT_REVIEW: 3003,
  NOT_FOUND: 4001,
  SERVER_ERROR: 5000,
  RATE_LIMITED: 6001,
};

export const ERROR_MESSAGE = {
  [ERROR_CODE.SUCCESS]: '成功',
  [ERROR_CODE.UNAUTHORIZED]: '未登录或登录态已失效，请重新登录',
  [ERROR_CODE.FORBIDDEN]: '无权限执行该操作',
  [ERROR_CODE.INVALID_PARAM]: '请求参数不完整或格式不正确',
  [ERROR_CODE.AI_QUOTA_EXCEEDED]: '今日 AI 调用次数已达上限（20 次/日）',
  [ERROR_CODE.CONTENT_BLOCKED]: '内容命中平台安全规则，已被拦截',
  [ERROR_CODE.CONTENT_REVIEW]: '该问题涉及交易或联系方式，请通过平台会话沟通',
  [ERROR_CODE.NOT_FOUND]: '请求的资源不存在',
  [ERROR_CODE.SERVER_ERROR]: '服务暂时不可用，请稍后重试',
  [ERROR_CODE.RATE_LIMITED]: '操作过于频繁，请稍后再试',
};

export function ok(data = null, message = 'ok') {
  return { code: ERROR_CODE.SUCCESS, data, message };
}

export function fail(code = ERROR_CODE.SERVER_ERROR, message) {
  return { code, data: null, message: message || ERROR_MESSAGE[code] || '未知错误' };
}
