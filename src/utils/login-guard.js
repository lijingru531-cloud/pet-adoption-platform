/**
 * 登录态与跳转守卫（登录模块）
 *
 * 统一处理：
 *   1) 跳转登录页并记录来源页（登录成功后原路返回）
 *   2) 登录成功跳转：来源页优先 -> 指定页 -> 首页
 *   3) tabBar 页必须用 switchTab，普通页用 navigateTo/redirectTo/reLaunch 逐级兜底
 *   4) 页面栈不足、目标页不存在等异常兜底
 *
 * 仅依赖 uni API 与本地存储，不依赖 store/services，避免循环引用。
 */

export const TOKEN_KEY = 'token';
export const USER_KEY = 'user';
export const REDIRECT_KEY = 'login_redirect';
export const LOGIN_PAGE = '/pages/login/index';

/** 与 pages.json 的 tabBar.list 保持一致 */
export const TAB_BAR_PAGES = [
  '/pages/home/index',
  '/pages/adopt/list',
  '/pages/science/list',
  '/pages/message/notification',
  '/pages/mine/index',
];

/** 补全前导斜杠 */
function normalize(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  return raw.charAt(0) === '/' ? raw : `/${raw}`;
}

/** 拆分 path 与 query */
export function splitUrl(url) {
  const s = normalize(url);
  const idx = s.indexOf('?');
  if (idx === -1) return { path: s, query: '' };
  return { path: s.slice(0, idx), query: s.slice(idx + 1) };
}

/** 是否 tabBar 页面 */
export function isTabBarPage(url) {
  return TAB_BAR_PAGES.indexOf(splitUrl(url).path) !== -1;
}

/** 当前页面完整地址（含 query），用于登录后回跳 */
export function getCurrentUrl() {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const cur = pages[pages.length - 1];
  if (!cur) return '';
  if (cur.fullPath) return normalize(cur.fullPath);
  const route = normalize(cur.route || '');
  if (!route) return '';
  const options = cur.options || {};
  const query = Object.keys(options)
    .map((k) => `${k}=${encodeURIComponent(options[k])}`)
    .join('&');
  return query ? `${route}?${query}` : route;
}

/** 记录登录后回跳地址（忽略登录页自身） */
export function setLoginRedirect(url) {
  const target = normalize(url);
  if (!target) return;
  if (splitUrl(target).path === LOGIN_PAGE) return;
  try {
    uni.setStorageSync(REDIRECT_KEY, target);
  } catch (e) {
    // 存储失败不影响主流程
  }
}

/** 取出并清除回跳地址 */
export function consumeLoginRedirect() {
  try {
    const url = uni.getStorageSync(REDIRECT_KEY) || '';
    if (url) uni.removeStorageSync(REDIRECT_KEY);
    return url;
  } catch (e) {
    return '';
  }
}

/** 清除回跳地址 */
export function clearLoginRedirect() {
  try {
    uni.removeStorageSync(REDIRECT_KEY);
  } catch (e) {
    // ignore
  }
}

/** 是否已登录（以本地 token + user 为准） */
export function isLogged() {
  try {
    const token = uni.getStorageSync(TOKEN_KEY) || '';
    const user = uni.getStorageSync(USER_KEY) || null;
    return !!(token && user);
  } catch (e) {
    return false;
  }
}

/** 清理登录态本地存储 */
export function clearAuthStorage() {
  try {
    uni.removeStorageSync(TOKEN_KEY);
  } catch (e) {
    // ignore
  }
  try {
    uni.removeStorageSync(USER_KEY);
  } catch (e) {
    // ignore
  }
}

/**
 * 打开登录页
 * @param {{redirect?:string, force?:boolean}} options
 *   redirect: 指定登录成功后的目标页
 *   force:    已登录也强制进入登录页（切换账号）
 */
export function gotoLogin(options = {}) {
  if (splitUrl(getCurrentUrl()).path === LOGIN_PAGE) return;
  if (options.redirect) {
    setLoginRedirect(options.redirect);
  } else {
    const current = getCurrentUrl();
    if (current) setLoginRedirect(current);
  }
  const url = options.force ? `${LOGIN_PAGE}?force=1` : LOGIN_PAGE;
  uni.navigateTo({
    url,
    fail: () => uni.reLaunch({ url }),
  });
}

/**
 * 页面级登录守卫
 * @returns {boolean} 已登录返回 true；未登录会跳转登录页并返回 false
 */
export function ensureLogin(options = {}) {
  if (isLogged()) return true;
  gotoLogin(options);
  return false;
}

/** 回首页（tabBar） */
export function goHome() {
  uni.switchTab({
    url: '/pages/home/index',
    fail: () => uni.reLaunch({ url: '/pages/home/index' }),
  });
}

/**
 * 登录成功后的跳转
 * 优先级：登录前记录的来源页 > 调用方指定 fallback > 首页
 */
export function redirectAfterLogin(fallback = '') {
  const target = consumeLoginRedirect() || normalize(fallback) || '/pages/home/index';
  const { path, query } = splitUrl(target);

  if (!path || path === LOGIN_PAGE) {
    goHome();
    return;
  }

  if (isTabBarPage(path)) {
    // switchTab 不支持 query，直接切换
    uni.switchTab({
      url: path,
      fail: () => uni.reLaunch({ url: path }),
    });
    return;
  }

  // 若登录页下方就是来源页，直接返回，避免页面栈重复
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const prev = pages[pages.length - 2];
  if (prev && normalize(prev.route || '') === path) {
    uni.navigateBack({
      fail: () => uni.redirectTo({ url: target }),
    });
    return;
  }

  uni.navigateTo({
    url: target,
    fail: () => {
      uni.redirectTo({
        url: target,
        fail: () => uni.reLaunch({ url: path }),
      });
    },
  });
}
