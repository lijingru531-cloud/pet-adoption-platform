/**
 * 统一请求网关（架构设计 1.2 / 8.3）
 *
 * 封装 uni.request：鉴权头、统一响应归一、统一错误、loading 态。
 * 仅「真实云端模式（USE_MOCK=false）」下被 services/cloud.js 调用；
 * Mock 模式直接读写本地存储，不经过此网关。
 *
 * 统一响应结构：{ code, msg, data }
 */
import ENV from '@/env';
import { ERROR_CODE, ERROR_MESSAGE, fail, normalize } from '@/constants/errorCode';
import { gotoLogin, clearAuthStorage } from '@/utils/login-guard';

/** 请求超时时间（毫秒） */
const REQUEST_TIMEOUT = 15000;

let loadingCount = 0;
/** 登录失效跳转去重，避免并发请求触发多次跳转 */
let authRedirecting = false;

/** 统一处理登录失效：清理本地登录态并跳转登录页 */
function handleAuthExpired(msg) {
  clearAuthStorage();
  if (authRedirecting) return;
  authRedirecting = true;
  uni.showToast({ title: msg || ERROR_MESSAGE[ERROR_CODE.UNAUTHORIZED], icon: 'none' });
  setTimeout(() => {
    authRedirecting = false;
  }, 1500);
  gotoLogin();
}

function showLoading(title = '加载中') {
  loadingCount += 1;
  // H5 端 uni.showLoading 未实现（undefined），需做平台能力探测，避免直接调用抛错
  if (loadingCount === 1 && typeof uni.showLoading === 'function') {
    uni.showLoading({ title, mask: true });
  }
}

function hideLoading() {
  loadingCount -= 1;
  if (loadingCount <= 0) {
    loadingCount = 0;
    if (typeof uni.hideLoading === 'function') uni.hideLoading();
  }
}

/** 简易签名（占位）：真实生产应基于约定的密钥与 nonce/timestamp 生成 */
function buildSign(payload) {
  return `sig_${Date.now()}_${(payload && JSON.stringify(payload).length) || 0}`;
}

/**
 * 统一请求
 * @param {object} options
 * @param {string} options.url 云函数名（不含域名）
 * @param {string} [options.method='POST']
 * @param {object} [options.data={}]
 * @param {boolean} [options.auth=true] 是否携带 token
 * @param {boolean} [options.showLoading=true]
 */
export function request({ url, method = 'POST', data = {}, auth = true, showLoading: withLoading = true }) {
  return new Promise((resolve, reject) => {
    if (withLoading) showLoading();
    const token = uni.getStorageSync('token') || '';
    const header = {
      'Content-Type': 'application/json',
      'X-Sign': buildSign(data),
      'X-Timestamp': String(Date.now()),
    };
    if (auth && token) header['Authorization'] = `Bearer ${token}`;

    uni.request({
      url: `${ENV.CLOUD_BASE_URL}/${url}`,
      method,
      data,
      header,
      timeout: REQUEST_TIMEOUT,
      success: (res) => {
        const body = normalize(res.data);
        // 登录失效：HTTP 401 或业务码 1001
        if (res.statusCode === 401 || (body && body.code === ERROR_CODE.UNAUTHORIZED)) {
          const msg = (body && (body.msg || body.message)) || ERROR_MESSAGE[ERROR_CODE.UNAUTHORIZED];
          handleAuthExpired(msg);
          reject(fail(ERROR_CODE.UNAUTHORIZED, msg));
          return;
        }
        if (res.statusCode >= 200 && res.statusCode < 300 && body && typeof body.code === 'number') {
          resolve(body);
          return;
        }
        // 网络层异常归一
        const code =
          res.statusCode === 401 ? ERROR_CODE.UNAUTHORIZED : ERROR_CODE.SERVER_ERROR;
        reject(fail(code, (body && (body.msg || body.message)) || ERROR_MESSAGE[code]));
      },
      fail: (err) => {
        const errMsg = (err && (err.errMsg || err.msg)) || '';
        const isTimeout = /timeout/i.test(errMsg);
        reject(
          fail(
            ERROR_CODE.SERVER_ERROR,
            isTimeout ? '请求超时，请检查网络后重试' : errMsg || '网络请求失败'
          )
        );
      },
      complete: () => {
        if (withLoading) hideLoading();
      },
    });
  });
}

/** 供云函数直接返回成功/失败（便于 services 复用） */
export { fail, ERROR_CODE, ERROR_MESSAGE };
export default request;
