/**
 * 课堂演示账号配置（Mock / 离线演示环境）
 *
 * 说明：
 *   - 项目以手机号作为账号主键，Mock 登录固定使用短信验证码 000000 作为演示密码；
 *   - 演示账号与预置业务数据由 services/mock.js 的 seedDemoAccounts() 自动注入，
 *     环境重置（清空本地存储）后会重新生成，无需手工建号；
 *   - 登录入口：登录页「课堂演示账号」一键登录，或手动微信登录后绑定对应手机号；
 *   - 完整说明见 docs/演示账号配置说明.md。
 */
export const DEMO_SMS_CODE = '000000';

export const DEMO_ACCOUNTS = [
  {
    key: 'adopter',
    userId: 'u_demo_adopter',
    openid: 'demo_openid_adopter',
    mobile: '13800001001',
    password: DEMO_SMS_CODE,
    nickname: '演示·领养人小李',
    role: 'user',
    scenario: '领养方视角：浏览与筛选宠物、收藏、发起领养意向、会话聊天、消息中心',
  },
  {
    key: 'publisher',
    userId: 'u_demo_publisher',
    openid: 'demo_openid_publisher',
    mobile: '13800001002',
    password: DEMO_SMS_CODE,
    nickname: '演示·送养人小王',
    role: 'user',
    scenario: '送养方视角：我的发布（含审核中帖子）、接受/拒绝领养意向、消息通知',
  },
];

/** 按 key 读取演示账号配置 */
export function getDemoAccount(key) {
  return DEMO_ACCOUNTS.find((a) => a.key === key) || null;
}
