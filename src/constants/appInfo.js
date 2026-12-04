/**
 * 占位封面图（内联 SVG，不依赖任何网络资源，避免离线/外链失效导致破图）
 */
export const PLACEHOLDER_COVER =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">' +
      '<rect width="400" height="300" fill="#F4EFEA"/>' +
      '<circle cx="200" cy="128" r="46" fill="#EADFD6"/>' +
      '<text x="200" y="146" font-family="Arial" font-size="40" fill="#C9B4A4" text-anchor="middle">PET</text>' +
      '<text x="200" y="212" font-family="Arial" font-size="20" fill="#B9A696" text-anchor="middle">暂无封面</text>' +
      '</svg>'
  );

/**
 * 平台与版本常量（S4-F5 关于页）
 */
export const APP_INFO = {
  name: '幸运锦鲤',
  fullName: '幸运锦鲤 · 宠物领养与互助平台',
  version: '1.0.0',
  sprint: 'Sprint 4',
  slogan: '让每一只宠物都找到温暖的家',
  description:
    '幸运锦鲤是一个零金钱交易的宠物领养与知识分享平台，支持领养配对、科普发布、AI 问答、举报复核等功能，由北京工业大学「PBL 大三上」小组开发。',
  contact: {
    email: 'support@luckykoi.pet',
    website: 'https://luckykoi.pet',
  },
  policies: {
    privacy: '本平台严格保护用户隐私，联系方式仅在双方同意后互相可见；\n未经实名认证的用户不允许发布或申请领养。',
    terms: '请遵守国家法律法规，平台严禁任何形式的金钱交易、广告发布与违规内容；\n违规账号将被永久封禁，涉嫌违法者将移交司法机关。',
    minor: '根据《未成年人保护法》，未满 18 周岁的用户不可发布待领养帖或作为领养人。',
  },
};
