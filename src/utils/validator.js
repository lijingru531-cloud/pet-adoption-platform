/**
 * 登录模块通用表单校验（无第三方依赖）
 * 统一文案，供页面直接复用，避免各页面重复写正则与提示。
 */

/** 中国大陆手机号 */
export const MOBILE_REG = /^1[3-9]\d{9}$/;
/** 6 位数字验证码 */
export const SMS_CODE_REG = /^\d{6}$/;

export const VALIDATION_MESSAGE = {
  MOBILE_EMPTY: '请输入手机号',
  MOBILE_INVALID: '请输入正确的 11 位手机号',
  SMS_EMPTY: '请输入验证码',
  SMS_INVALID: '请输入 6 位数字验证码',
  AGREEMENT_REQUIRED: '请先阅读并勾选《用户协议》和《隐私政策》',
  NICKNAME_EMPTY: '昵称不能为空',
  NICKNAME_LENGTH: '昵称需 2-20 个字符',
};

/** 是否合法手机号 */
export function isMobile(value) {
  return MOBILE_REG.test(String(value || '').trim());
}

/** 是否合法验证码 */
export function isSmsCode(value) {
  return SMS_CODE_REG.test(String(value || '').trim());
}

/**
 * 校验手机号
 * @returns {string} 空串表示通过，否则返回错误文案
 */
export function validateMobile(value) {
  const v = String(value || '').trim();
  if (!v) return VALIDATION_MESSAGE.MOBILE_EMPTY;
  if (!isMobile(v)) return VALIDATION_MESSAGE.MOBILE_INVALID;
  return '';
}

/** 校验验证码 */
export function validateSmsCode(value) {
  const v = String(value || '').trim();
  if (!v) return VALIDATION_MESSAGE.SMS_EMPTY;
  if (!isSmsCode(v)) return VALIDATION_MESSAGE.SMS_INVALID;
  return '';
}

/** 校验协议勾选 */
export function validateAgreement(checked) {
  return checked ? '' : VALIDATION_MESSAGE.AGREEMENT_REQUIRED;
}

/** 校验昵称 */
export function validateNickname(value) {
  const v = String(value || '').trim();
  if (!v) return VALIDATION_MESSAGE.NICKNAME_EMPTY;
  if (v.length < 2 || v.length > 20) return VALIDATION_MESSAGE.NICKNAME_LENGTH;
  return '';
}
