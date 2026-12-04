/**
 * AI 管理员网关（架构设计 1.4 / 5 / T06）
 *
 * 单一出入口：所有 AI 能力（审核 D1/D2、问答 B3、摘要 D3）统一经此网关。
 * 前端/审核服务永不直接调用大模型；密钥由平台托管（云端模式经 ai-gateway）。
 *
 * 职责：
 *  1. complianceFilter  合规前置过滤（极端敏感/敏感词，命中即拦截/打标）
 *  2. enforceQuota      单用户日调用上限（默认 20）
 *  3. truncateContext   上下文轮次/Token 截断
 *  4. callLLM           调用大模型（Mock 模式为规则判定；云端模式走 ai-gateway）
 *  5. postProcess       后处理（追加免责声明、token 统计占位）
 *
 * ⚠️ 图片审核：本期大模型大概率不支持图片识别，使用「待接入内容安全 API」占位（见 imageReview）。
 */
import ENV from '@/env';
import { ERROR_CODE, ok } from '@/constants/errorCode';
import { EXTREME_SENSITIVE, SENSITIVE_WORDS } from '@/prompts/review';
import { QA_DISCLAIMER } from '@/prompts/qa';
import { storage } from './storage';

/** 生成唯一 ID */
export function genId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 今日日期串（Y-M-D） */
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * 合规前置过滤
 * @param {string} text
 * @returns {{level:'pass'|'review'|'block', riskLevel, reason, report?:boolean}}
 */
export function complianceFilter(text = '') {
  const t = String(text || '');
  for (const w of EXTREME_SENSITIVE) {
    if (t.includes(w)) {
      return { level: 'block', riskLevel: 'high', reason: `命中极端敏感词「${w}」，已标记上报`, report: true };
    }
  }
  for (const w of SENSITIVE_WORDS) {
    if (t.includes(w)) {
      return { level: 'review', riskLevel: 'medium', reason: `命中敏感词「${w}」，转人工复核` };
    }
  }
  return { level: 'pass', riskLevel: 'low', reason: '' };
}

/**
 * 单用户日配额检查（仅检查，不扣减）
 * @returns {boolean} true=配额内，false=已超限
 */
export function checkQuota(userId) {
  if (!userId) return true; // 未登录放行（由调用方决定是否拦截）
  const key = `ai_quota_${userId}_${todayKey()}`;
  const used = storage.get(key, 0);
  return used < ENV.AI_DAILY_QUOTA;
}

/**
 * 扣减一次配额（调用者必须先 checkQuota 通过后再调）
 */
export function consumeQuota(userId) {
  if (!userId) return;
  const key = `ai_quota_${userId}_${todayKey()}`;
  storage.set(key, storage.get(key, 0) + 1);
}

/**
 * 单用户日配额检查+扣减（兼容旧调用点：发布侧审核不关心扣减顺序）
 * @deprecated 建议改用 checkQuota() + consumeQuota() 两步分离，便于拦截后不扣减
 */
export function enforceQuota(userId) {
  if (!userId) return true;
  if (!checkQuota(userId)) return false;
  consumeQuota(userId);
  return true;
}

/** 查询剩余配额 */
export function quotaLeft(userId) {
  if (!userId) return ENV.AI_DAILY_QUOTA;
  const used = storage.get(`ai_quota_${userId}_${todayKey()}`, 0);
  return Math.max(0, ENV.AI_DAILY_QUOTA - used);
}

/**
 * 上下文截断（架构设计 1.4）
 * 保留最近 maxTurns 轮，且总字符数不超过 maxTokens（粗略估算）。
 */
export function truncateContext(turns = [], maxTurns = ENV.MAX_CONTEXT_TURNS, maxTokens = ENV.MAX_CONTEXT_TOKENS) {
  const recent = turns.slice(-maxTurns);
  let total = 0;
  const out = [];
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const len = (recent[i].content || '').length;
    if (total + len > maxTokens) break;
    out.unshift(recent[i]);
    total += len;
  }
  return out;
}

/**
 * 调用大模型（云端模式由 services/cloud 实现；此处为 Mock 规则判定）
 * Mock 下直接复用合规过滤 + 简单打分，return null 表示未真正调用模型。
 */
async function callLLM({ system, user }) {
  if (ENV.USE_MOCK) {
    // Mock 审核：基于合规过滤结果 + 正则启发式打分
    const text = `${system || ''}\n${user || ''}`;
    const filter = complianceFilter(text);
    if (filter.level === 'block') return { aiResult: 'block', riskLevel: 'high', reason: filter.reason, confidence: 0.95 };
    if (filter.level === 'review') return { aiResult: 'review', riskLevel: 'medium', reason: filter.reason, confidence: 0.6 };
    return { aiResult: 'pass', riskLevel: 'low', reason: '内容未发现风险', confidence: 0.9 };
  }
  // 云端模式：调用 ai-gateway（密钥不落地前端）
  // 由 services/cloud.aiReview 实现，此处不重复。返回 null 交由云端分支。
  return null;
}

/** 后处理：追加免责声明 */
export function postProcess(answer = '') {
  if (!answer) return answer;
  return `${answer.trim()}\n\n${QA_DISCLAIMER}`;
}

/**
 * 文本审核主入口（D1/D2）——供发帖/编辑/会话触发
 * @param {{targetType:string, targetId:string, text:string}} params
 * @returns {Promise<{code:number, data:{aiResult, riskLevel, reason, confidence, report?}}>}
 */
export async function reviewText({ targetType, targetId, text }) {
  const filter = complianceFilter(text);
  if (filter.level === 'block') {
    return ok({ aiResult: 'block', riskLevel: 'high', reason: filter.reason, confidence: 0.95, report: true });
  }
  if (filter.level === 'review') {
    return ok({ aiResult: 'review', riskLevel: 'medium', reason: filter.reason, confidence: 0.6 });
  }
  const llm = await callLLM({ system: '', user: text });
  const res = llm || { aiResult: 'pass', riskLevel: 'low', reason: '内容未发现风险', confidence: 0.9 };
  return ok(res);
}

/**
 * 图片审核占位（TODO：接入内容安全 API）
 * 免密钥大模型大概率不支持图片识别，本期标注待接入微信 imgSecCheck / 云厂商内容安全。
 * @param {string[]} images
 * @returns {Promise<{code:number, data:{aiResult, riskLevel, reason}}>}
 */
export async function reviewImages(images = []) {
  // TODO: 接入内容安全 API（微信 imgSecCheck / 云厂商）。本期默认放行并打标。
  return ok({ aiResult: 'pass', riskLevel: 'low', reason: '图片审核待接入内容安全 API（TODO）', pendingApi: true });
}

/**
 * 生成摘要与标签（D3，占位）
 * Mock 下基于文本简单抽取；云端模式调 ai-gateway。
 */
export async function generateSummary(text = '') {
  if (ENV.USE_MOCK) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    const summary = clean.slice(0, 40) + (clean.length > 40 ? '…' : '');
    const tags = [];
    if (clean.includes('猫')) tags.push('猫');
    if (clean.includes('狗')) tags.push('狗');
    if (clean.includes('疫苗')) tags.push('已疫苗');
    if (clean.includes('绝育')) tags.push('已绝育');
    if (clean.includes('温顺')) tags.push('温顺');
    // 科普向扩展标签（additive：不影响既有领养帖标签）
    if (clean.includes('营养')) tags.push('营养');
    if (clean.includes('训练')) tags.push('训练');
    if (clean.includes('行为')) tags.push('行为');
    if (clean.includes('医疗') || clean.includes('健康')) tags.push('健康');
    if (clean.includes('驱虫')) tags.push('已驱虫');
    if (clean.includes('幼')) tags.push('幼宠');
    return ok({ summary: summary || '暂无摘要', tags: tags.slice(0, 5) });
  }
  // 云端：由 services/cloud.aiSummary 实现
  return ok({ summary: '', tags: [] });
}

/**
 * AI 科普问答（B3，基础版）
 * 先检查配额与合规，均通过后才扣减配额并调用大模型。
 * 三态处理：
 *   block  → 立即拦截，返回 CONTENT_BLOCKED，不扣配额
 *   review → 提示合规，返回 CONTENT_REVIEW（需走平台会话），不扣配额（BUG-S4-003 修复）
 *   pass   → 扣减配额后返回答案（BUG-S4-005 修复）
 *
 * @param {{userId:string, sessionId:string, question:string}} params
 */
export async function chat({ userId, question }) {
  // ① 检查配额（仅检查，不扣减）—— BUG-S4-005
  if (!checkQuota(userId)) {
    return { code: ERROR_CODE.AI_QUOTA_EXCEEDED, msg: '今日 AI 调用次数已达上限（20 次/日）', data: null };
  }

  // ② 合规过滤（block / review / pass 三态）
  const filter = complianceFilter(question);
  if (filter.level === 'block') {
    return { code: ERROR_CODE.CONTENT_BLOCKED, msg: '内容不合规，已被拦截', data: null };
  }
  if (filter.level === 'review') {
    // 命中交易/联系方式/私下交易等敏感词 —— BUG-S4-003
    return { code: ERROR_CODE.CONTENT_REVIEW, msg: '该问题涉及交易或联系方式，请通过平台会话沟通', data: null };
  }

  // ③ 合规通过 + 配额充足 → 扣减配额后调大模型
  consumeQuota(userId);

  if (ENV.USE_MOCK) {
    const answer = mockQaAnswer(question);
    return ok({ answer: postProcess(answer), quotaLeft: quotaLeft(userId), disclaimer: true });
  }
  // 云端：由 services/cloud.aiChat 实现
  return { code: ERROR_CODE.SERVER_ERROR, data: null };
}

/**
 * Mock 问答答案（分层次结构，模拟 deepseek 风格）
 * 背景 → 操作步骤 → 注意事项 → 就医提示
 */
function mockQaAnswer(question = '') {
  const q = String(question);

  // ----- 幼猫喂养 -----
  if (/(幼猫|小猫|奶猫|喂食|喂|吃饭)/.test(q)) {
    return [
      '## 核心原则',
      '幼猫胃容量小，少食多餐更健康。',
      '',
      '### 喂食频率',
      '- 0~2 月：每日 4~5 次，泡软羊奶粉+幼猫粮',
      '- 2~4 月：每日 3~4 次，逐步过渡到硬粮',
      '- 4 月以上：每日 2~3 次，固定时间段',
      '',
      '### 注意事项',
      '- 换粮需 7 天逐步过渡（25%→50%→75%→100%），避免拉稀',
      '- 保证充足饮水，饮水机比静止水更吸引猫',
      '- 不要喂牛奶（乳糖不耐）、洋葱、巧克力、葡萄',
      '',
      '### 何时就医',
      '持续呕吐/腹泻、不吃不喝超过 24 小时、精神萎靡 → 请及时就诊。',
    ].join('\n');
  }

  // ----- 疫苗 -----
  if (/疫苗|打针|接种/.test(q)) {
    return [
      '## 疫苗时间表',
      '',
      '### 必打疫苗',
      '- **猫三联**（防猫瘟/鼻支/杯状）：8 周龄首针，间隔 21 天连打 3 针，之后每年加强 1 次',
      '- **狂犬疫苗**：满 3 月龄打 1 针，每年加强（部分地区要求）',
      '',
      '### 注意事项',
      '- 接种前必须健康：体温正常、无呕吐拉稀、饮食排便正常',
      '- 接种后在医院观察 30 分钟，罕见过敏反应',
      '- 接种后 7 天内不要洗澡，避免应激',
      '',
      '### 何时就医',
      '接种后持续发烧 >24h、面部/眼睑肿胀、呼吸急促 → 立即就诊。',
    ].join('\n');
  }

  // ----- 绝育 -----
  if (/绝育|结扎|去势/.test(q)) {
    return [
      '## 绝育利弊',
      '绝育可显著降低生殖系统疾病（乳腺肿瘤、子宫蓄脓、睾丸癌）与走失风险，',
      '但也可能带来代谢变慢、体重增加，需控制饮食。',
      '',
      '### 手术时机',
      '- 公猫：6~8 月龄（睾丸下降后）',
      '- 母猫：6~8 月龄（首次发情前最佳）',
      '- 具体由兽医评估体重与健康状态',
      '',
      '### 术前准备',
      '- 禁食 8~12h，禁水 4h',
      '- 提前体检：血常规+生化+心电',
      '- 回家后准备安静温暖的恢复空间',
      '',
      '### 何时就医',
      '术后持续出血、伤口红肿渗液、精神萎靡超 24h → 请复诊。',
    ].join('\n');
  }

  // ----- 领养 -----
  if (/领养|收养/.test(q)) {
    return [
      '## 领养前的自我评估',
      '',
      '### 时间成本',
      '- 每天至少 30 分钟互动 + 早晚各 1 次清洁',
      '- 猫寿命 15~20 年，请确认长期稳定',
      '',
      '### 经济准备',
      '- 首年费用：疫苗+绝育+体检 ≈ 2000~4000 元',
      '- 年度日常：猫粮+猫砂+驱虫 ≈ 1500~3000 元',
      '- 医疗储备：突发疾病可能数千元',
      '',
      '### 选猫建议',
      '- 优先健康、已疫苗、性格匹配的（别只看颜值）',
      '- 多只猫 >1 岁通常性格更稳定',
      '- 签署领养协议，接受回访',
      '',
      '### 关键提醒',
      '**领养代替购买**。如果只是一时兴起养宠，请慎重。',
    ].join('\n');
  }

  // ----- 驱虫 -----
  if (/驱虫|打虫/.test(q)) {
    return [
      '## 驱虫方案',
      '',
      '### 体内驱虫',
      '- 2 周龄开始，每 2 周 1 次至 12 周龄',
      '- 12 周后每月 1 次至 6 月龄',
      '- 6 月龄后每 1~3 个月 1 次（看外出频率）',
      '',
      '### 体外驱虫',
      '- 每月 1 次，滴剂（如大宠爱、福来恩）',
      '- 洗澡后 24h 再滴，避免沾水失效',
      '',
      '### 注意事项',
      '- 体内外可同天，但分开部位滴',
      '- 怀孕母猫请遵医嘱，部分药物禁用',
      '- 发现便便有虫体/呕吐虫体 → 10 天后加强 1 次',
    ].join('\n');
  }

  // ----- 便秘 -----
  if (/便秘|拉不出|硬便/.test(q)) {
    return [
      '## 猫便秘的常见原因',
      '饮食过干、饮水不足、吞毛过多、运动量少、老年肠道蠕动变慢。',
      '',
      '### 居家处理（持续 3 天内）',
      '- 增加饮水量：换饮水机/湿粮/加温水',
      '- 加化毛膏或猫草（排毛球）',
      '- 增加运动：逗猫棒 15 分钟/次',
      '- 按摩腹部：顺时针轻轻打圈',
      '',
      '### 何时立即就医',
      '- 超过 48h 无排便',
      '- 频繁蹲厕无产出+嚎叫',
      '- 呕吐、拒食、精神差',
      '- 6 岁以上老年猫 → 先拍片排查结肠问题',
    ].join('\n');
  }

  // ----- 通用兜底 -----
  return [
    '## 这是一个 Mock 演示的 AI 科普助手',
    '',
    '已支持的问题方向包括：',
    '- 🐱 幼猫喂养 / 换粮 / 饮食禁忌',
    '- 💉 疫苗时间表 / 接种前后注意',
    '- ✂️ 绝育手术时机与术前准备',
    '- 🪱 体内外驱虫方案',
    '- 🫃 便秘 / 呕吐 / 拉稀 等常见症状',
    '- 🏠 领养前的自我评估',
    '',
    '真实部署时将对接 deepseek-chat 模型，提供专业、分层次的养宠建议。',
    '',
    '**小提示**：具体医疗问题请及时咨询执业兽医，AI 无法替代确诊。',
  ].join('\n');
}

export default {
  genId,
  complianceFilter,
  checkQuota,
  consumeQuota,
  enforceQuota,
  quotaLeft,
  truncateContext,
  reviewText,
  reviewImages,
  generateSummary,
  chat,
  postProcess,
};
