/**
 * 环境与运行配置（集中管理，详见架构设计 8.5）
 *
 * 优先读取 Vite define 注入的 __APP_ENV__（来自 .env.local / .env），
 * 未注入时回退到硬编码默认值，保证纯静态/无构建工具场景也能跑。
 *
 * 前端不落地任何密钥；DEEPSEEK_API_KEY 仅本地调试用（风险自担）。
 * 生产接入请走 CLOUD_BASE_URL 云端网关，后端代理大模型，密钥不出前端。
 */

// Vite define 会把 __APP_ENV__ 替换为 JSON 字符串；非 Vite 场景下为 undefined
const injected = typeof __APP_ENV__ !== 'undefined' ? __APP_ENV__ : null;

const ENV = {
  /** 是否使用本地 Mock 后端。生产接入云服务时置为 false */
  USE_MOCK: injected ? injected.VITE_USE_MOCK : true,

  /**
   * 云端函数统一入口（WorkBuddy cloud-service）。
   * 真实接入时填写，例如 https://your-cloud.fn.example.com
   */
  CLOUD_BASE_URL: injected ? injected.VITE_CLOUD_BASE_URL : '',

  /**
   * DeepSeek 直连（仅本地调试！）。
   * ⚠️ 生产请勿开启：API Key 会被打包到前端，任何人可抓包获取。
   * 空字符串 = 不直连，优先走云端网关。
   */
  DEEPSEEK_API_KEY: injected ? injected.VITE_DEEPSEEK_API_KEY : '',
  DEEPSEEK_BASE_URL: injected ? injected.VITE_DEEPSEEK_BASE_URL : 'https://api.deepseek.com/v1',
  DEEPSEEK_MODEL: injected ? injected.VITE_DEEPSEEK_MODEL : 'deepseek-chat',

  /** 单用户每日 AI 调用上限（架构设计：20） */
  AI_DAILY_QUOTA: 20,

  /** 单次问答上下文轮次上限 */
  MAX_CONTEXT_TURNS: 10,

  /** 单次问答上下文 token 上限（粗略字符估算） */
  MAX_CONTEXT_TOKENS: 4000,

  /** 是否启用地图模块（本期 P2，默认关闭） */
  ENABLE_MAP: false,

  /** 未成年限制发布/领养（实名校验占位，本期默认开启拦截） */
  MINOR_RESTRICT: true,

  /** 单帖最多照片数 */
  MAX_PHOTOS: 6,

  /** 当前编译端（由 uniapp 注入 UNI_PLATFORM） */
  PLATFORM: (typeof process !== 'undefined' && process.env && process.env.UNI_PLATFORM) || 'h5',
};

export default ENV;
