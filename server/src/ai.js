/**
 * AI 能力层（对应前端 services/ai.js + deepseek.js + prompts）
 * 职责：合规过滤、日配额、文本审核、摘要标签、DeepSeek 代理、科普分类。
 * 密钥由本后端托管，前端永不直接调用大模型（架构设计 1.4）。
 */
import config from './config.js';
import { db, aiSessions } from './db.js';
import { toJson, fromJson, todayKey } from './util.js';

/** 极端敏感词（命中即 block + 上报） */
const EXTREME_SENSITIVE = [
  '狗肉', '猫肉', '吃猫', '吃狗', '食用猫', '食用狗',
  '宰杀猫', '宰杀狗', '猫狗肉', '活体屠宰',
];

/** 普通敏感词（命中即 review 转人工） */
const SENSITIVE_WORDS = [
  '加微信', '转账', '付款', '定金', '押金', '代购', '微商',
  '兼职', '刷单', '贷款', '赌博', '色情', '现金交易', '售价', '出售宠物',
];

const QA_SYSTEM_PROMPT = `你是「幸运锦鲤宠物领养平台」的养宠科普助手。
职责：用通俗、温暖的中文回答用户关于宠物（猫狗为主）饲养、健康、行为、领养的问题。
约束：
1. 不提供医疗确诊，涉及疾病请建议「尽早就医」。
2. 语气友善，鼓励负责任领养，反对弃养与食用猫狗。
3. 若问题涉及违规/敏感内容，礼貌拒绝回答。
4. 回答控制在 200 字以内，条理清晰。`;

const SUMMARY_SYSTEM_PROMPT = `你是宠物领养平台的内容运营助手。
请根据帖子内容生成：
1. 一句话摘要（≤40 字，突出品种、年龄、性格亮点）。
2. 不超过 5 个标签（中文，便于检索与筛选）。
仅输出 JSON：{"summary":"...","tags":["...","..."]}`;

const QA_DISCLAIMER = '（AI 生成，仅供参考，必要时请及时就医）';

/** 合规前置过滤（block / review / pass 三态） */
export function complianceFilter(text = '') {
  const t = String(text || '');
  for (const w of EXTREME_SENSITIVE) {
    if (t.includes(w)) return { level: 'block', riskLevel: 'high', reason: `命中极端敏感词「${w}」，已标记上报`, report: true };
  }
  for (const w of SENSITIVE_WORDS) {
    if (t.includes(w)) return { level: 'review', riskLevel: 'medium', reason: `命中敏感词「${w}」，转人工复核` };
  }
  return { level: 'pass', riskLevel: 'low', reason: '' };
}

/** 文本审核（规则优先，确定性、零成本；与前端 mock 语义一致） */
export function reviewText({ text }) {
  const filter = complianceFilter(text);
  if (filter.level === 'block') {
    return { aiResult: 'block', riskLevel: 'high', reason: filter.reason, confidence: 0.95, report: true };
  }
  if (filter.level === 'review') {
    return { aiResult: 'review', riskLevel: 'medium', reason: filter.reason, confidence: 0.6 };
  }
  return { aiResult: 'pass', riskLevel: 'low', reason: '内容未发现风险', confidence: 0.9 };
}

/** 生成摘要与标签：有 Key 走 DeepSeek，否则规则抽取 */
export async function generateSummary(text = '') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (config.DEEPSEEK_API_KEY) {
    try {
      const answer = await callDeepSeek([
        { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
        { role: 'user', content: clean.slice(0, 2000) },
      ], { max_tokens: 200, temperature: 0.3 });
      const parsed = extractJson(answer);
      if (parsed && typeof parsed.summary === 'string') {
        const tags = Array.isArray(parsed.tags) ? parsed.tags.slice(0, 5) : [];
        return { summary: parsed.summary || fallbackSummary(clean), tags: tags.length ? tags : fallbackTags(clean) };
      }
    } catch (e) {
      console.warn('[ai] summary via deepseek failed, fallback to rules', e?.message);
    }
  }
  return { summary: fallbackSummary(clean), tags: fallbackTags(clean) };
}

function fallbackSummary(clean) {
  if (!clean) return '暂无摘要';
  return clean.slice(0, 40) + (clean.length > 40 ? '…' : '');
}

function fallbackTags(clean) {
  const tags = [];
  if (clean.includes('猫')) tags.push('猫');
  if (clean.includes('狗')) tags.push('狗');
  if (clean.includes('疫苗')) tags.push('已疫苗');
  if (clean.includes('绝育')) tags.push('已绝育');
  if (clean.includes('温顺')) tags.push('温顺');
  if (clean.includes('营养')) tags.push('营养');
  if (clean.includes('训练')) tags.push('训练');
  if (clean.includes('行为')) tags.push('行为');
  if (clean.includes('医疗') || clean.includes('健康')) tags.push('健康');
  if (clean.includes('驱虫')) tags.push('已驱虫');
  if (clean.includes('幼')) tags.push('幼宠');
  return tags.slice(0, 5);
}

/** 从模型输出中提取 JSON 对象（容错） */
function extractJson(text = '') {
  const t = String(text).trim();
  try {
    return JSON.parse(t);
  } catch (e) {
    const m = t.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch (e2) {
        return null;
      }
    }
    return null;
  }
}

/** 日配额：查询剩余次数 */
export function quotaLeft(userId) {
  if (!userId) return config.AI_DAILY_QUOTA;
  const row = db.prepare('SELECT count FROM ai_usage WHERE userId = ? AND date = ?').get(userId, todayKey());
  return Math.max(0, config.AI_DAILY_QUOTA - (row?.count || 0));
}

/** 日配额：是否在配额内 */
export function checkQuota(userId) {
  return quotaLeft(userId) > 0;
}

/** 日配额：扣减一次 */
export function consumeQuota(userId) {
  if (!userId) return;
  const date = todayKey();
  db.prepare(
    `INSERT INTO ai_usage (userId, date, count) VALUES (?, ?, 1)
     ON CONFLICT(userId, date) DO UPDATE SET count = count + 1`
  ).run(userId, date);
}

/** DeepSeek Chat Completions 调用 */
export async function callDeepSeek(messages, opts = {}) {
  const resp = await fetch(`${config.DEEPSEEK_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: config.DEEPSEEK_MODEL,
      messages,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.max_tokens ?? 800,
      stream: false,
    }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`DeepSeek HTTP ${resp.status}: ${text.slice(0, 200)}`);
  }
  const json = await resp.json();
  return json?.choices?.[0]?.message?.content || '';
}

/** 科普主题关键词分类（与前端 mock.js 一致） */
const SCIENCE_TOPIC_KEYWORDS = {
  feeding: ['喂养', '喂食', '猫粮', '狗粮', '换粮', '零食', '罐头', '饮水', '喝水', '幼猫', '幼犬', '奶粉', '营养', '挑食', '食欲', '主食', '辅食'],
  health: ['疫苗', '驱虫', '绝育', '生病', '呕吐', '腹泻', '拉稀', '便秘', '软便', '发烧', '感冒', '咳嗽', '皮肤', '耳螨', '口臭', '结石', '手术', '伤口', '兽医', '医院', '用药', '真菌'],
  behavior: ['训练', '定点', '排便训练', '咬人', '乱叫', '应激', '社交', '习惯', '服从', '牵引', '乱尿', '拆家', '焦虑', '打闹', '适应'],
  adoption: ['领养', '收养', '送养', '救助', '回访', '协议', '接回家', '新家', '磨合期'],
};

export function classifyScienceTopic(text = '') {
  const t = String(text);
  let best = 'other';
  let bestScore = 0;
  let tied = false;
  Object.keys(SCIENCE_TOPIC_KEYWORDS).forEach((cat) => {
    const score = SCIENCE_TOPIC_KEYWORDS[cat].reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = cat;
      tied = false;
    } else if (score === bestScore && score > 0) {
      tied = true;
    }
  });
  if (bestScore === 0) return { category: 'other', confident: false };
  return { category: best, confident: !tied };
}

/** 读取/初始化用户的 AI 会话 turns */
export function getSession(userId) {
  let session = aiSessions.findOne((s) => s.userId === userId);
  if (!session) {
    session = {
      _id: `ais_${userId}`,
      userId,
      turns: '[]',
      date: todayKey(),
      createdAt: Date.now(),
    };
    aiSessions.insert(session);
  }
  return session;
}

export function saveSessionTurns(userId, turns) {
  const session = getSession(userId);
  aiSessions.update(session._id, { turns: toJson(turns), date: todayKey() });
}

export function sessionTurns(userId) {
  return fromJson(getSession(userId).turns, []);
}

/** AI 科普问答主入口（合规 -> 配额 -> 调模型 -> 扣配额） */
export async function aiChat({ userId, question }) {
  const filter = complianceFilter(question);
  if (filter.level === 'block') {
    return { code: 3002, data: null, message: '内容不合规，已被拦截' };
  }
  if (filter.level === 'review') {
    return { code: 3003, data: null, message: '该问题涉及交易或联系方式，请通过平台会话沟通' };
  }
  if (!checkQuota(userId)) {
    return { code: 3001, data: null, message: '今日 AI 调用次数已达上限（20 次/日）' };
  }

  const history = sessionTurns(userId).slice(-config.MAX_CONTEXT_TURNS);
  const messages = [{ role: 'system', content: QA_SYSTEM_PROMPT }];
  history.forEach((t) => messages.push({ role: t.role, content: t.content }));
  messages.push({ role: 'user', content: question });

  let answer;
  if (config.DEEPSEEK_API_KEY) {
    answer = await callDeepSeek(messages, { max_tokens: 800, temperature: 0.7 });
  } else {
    answer = fallbackQa(question);
  }

  consumeQuota(userId);
  const nextTurns = [...history, { role: 'user', content: question }, { role: 'assistant', content: answer }].slice(-config.MAX_CONTEXT_TURNS * 2);
  saveSessionTurns(userId, nextTurns);

  return {
    code: 0,
    data: { answer: `${answer.trim()}\n\n${QA_DISCLAIMER}`, quotaLeft: quotaLeft(userId), disclaimer: true, model: config.DEEPSEEK_MODEL },
    message: 'ok',
  };
}

/** 无 Key 时的规则兜底问答 */
function fallbackQa(q = '') {
  const s = String(q);
  if (/(幼猫|小猫|奶猫|喂食|喂|吃饭)/.test(s)) return '幼猫胃容量小，建议少食多餐：0~2 月每日 4~5 次（泡软羊奶粉+幼猫粮），2~4 月每日 3~4 次，4 月以上每日 2~3 次。换粮需 7 天逐步过渡，保证充足饮水，不要喂牛奶、洋葱、巧克力。持续呕吐腹泻请及时就医。';
  if (/疫苗|打针|接种/.test(s)) return '猫三联 8 周龄首针，间隔 21 天连打 3 针，之后每年加强；狂犬疫苗满 3 月龄接种。接种前需健康，接种后医院观察 30 分钟、7 天内勿洗澡。';
  if (/绝育|结扎|去势/.test(s)) return '绝育可降低生殖疾病与走失风险，公猫/母猫一般 6~8 月龄（首次发情前）由兽医评估。术前禁食 8~12h、禁水 4h，术后注意伤口护理与静养。';
  if (/领养|收养/.test(s)) return '领养前请评估：每天至少 30 分钟互动，猫寿命 15~20 年需长期稳定，首年疫苗+绝育+体检约 2000~4000 元。优先健康、已疫苗、性格匹配的，签署领养协议并接受回访。领养代替购买。';
  if (/驱虫|打虫/.test(s)) return '体内驱虫 2 周龄开始，12 周后每月 1 次至 6 月龄，之后每 1~3 个月 1 次；体外驱虫每月 1 次滴剂。发现便便有虫体建议 10 天后加强 1 次。';
  if (/便秘|拉不出|硬便/.test(s)) return '便秘常见原因：饮食过干、饮水不足、吞毛过多。可增加饮水、加化毛膏或猫草、增加运动、顺时针按摩腹部。超 48h 无排便或伴呕吐拒食请立即就医。';
  return '我是幸运锦鲤 AI 养宠助手，可回答猫狗喂养、疫苗、绝育、驱虫、便秘、领养评估等问题。具体医疗问题请及时咨询执业兽医。';
}

export default { complianceFilter, reviewText, generateSummary, aiChat, checkQuota, consumeQuota, quotaLeft, classifyScienceTopic };
