/**
 * DeepSeek 大模型客户端封装
 *
 * 两条调用路径：
 *   A. 云端代理（生产推荐）—— services/cloud.ai.chat() → 后端 → deepseek，密钥不出前端
 *   B. 前端直连（仅本地调试）—— 直接 fetch https://api.deepseek.com/v1/chat/completions
 *      需要 ENV.DEEPSEEK_API_KEY 非空；否则自动回退到路径 A / Mock。
 *
 * 客户端永远先检查合规（complianceFilter）再调模型，避免浪费配额。
 */
import ENV from '@/env';
import { ERROR_CODE, ok, fail } from '@/constants/errorCode';
import { QA_SYSTEM_PROMPT } from '@/prompts/qa';
import { complianceFilter, checkQuota, consumeQuota, quotaLeft, postProcess } from './ai';

/** 判断是否可以前端直连（必须同时满足） */
function canDirectConnect() {
  return !ENV.USE_MOCK && !!ENV.DEEPSEEK_API_KEY;
}

/**
 * 构建 DeepSeek Chat Completions 请求体
 * @param {string} question 用户问题
 * @param {Array<{role:string, content:string}>} history 多轮历史（可选）
 */
function buildMessages(question, history = []) {
  const messages = [{ role: 'system', content: QA_SYSTEM_PROMPT }];
  if (Array.isArray(history) && history.length > 0) {
    messages.push(...history.slice(-ENV.MAX_CONTEXT_TURNS));
  }
  messages.push({ role: 'user', content: question });
  return messages;
}

/**
 * 前端直连 DeepSeek Chat Completions
 * @returns {Promise<{code:number, data?:{answer:string, quotaLeft:number}, msg?:string}>}
 */
async function callDirect({ question, history, userId }) {
  try {
    const resp = await fetch(
      `${ENV.DEEPSEEK_BASE_URL}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ENV.DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify({
          model: ENV.DEEPSEEK_MODEL,
          messages: buildMessages(question, history),
          temperature: 0.7,
          max_tokens: 800,
          stream: false,
        }),
      },
    );

    if (!resp.ok) {
      const text = await resp.text();
      console.warn('[deepseek] HTTP', resp.status, text);
      return fail(ERROR_CODE.SERVER_ERROR, `AI 服务异常 (${resp.status})`);
    }

    const json = await resp.json();
    const answer = json?.choices?.[0]?.message?.content || '';
    if (!answer) {
      return fail(ERROR_CODE.SERVER_ERROR, 'AI 返回内容为空');
    }

    return ok({
      answer: postProcess(answer),
      quotaLeft: quotaLeft(userId),
      disclaimer: true,
      model: ENV.DEEPSEEK_MODEL,
    });
  } catch (err) {
    console.warn('[deepseek] 直连失败', err?.message || err);
    return fail(ERROR_CODE.SERVER_ERROR, `AI 调用失败：${err?.message || '网络异常'}`);
  }
}

/**
 * AI 科普问答主入口（与 services/ai.js 的 chat() 外部契约一致）
 *
 * 执行顺序：合规 → 配额检查 → 选择调用路径 → 扣减配额
 */
export async function chat({ userId, question, history = [] }) {
  // ① 合规过滤（三态：pass / review / block）
  const filter = complianceFilter(question);
  if (filter.level === 'block') {
    return fail(ERROR_CODE.CONTENT_BLOCKED, '内容不合规，已被拦截');
  }
  if (filter.level === 'review') {
    return fail(ERROR_CODE.CONTENT_REVIEW, '该问题涉及交易或联系方式，请通过平台会话沟通');
  }

  // ② 配额检查（仅检查，不扣减）
  if (!checkQuota(userId)) {
    return fail(ERROR_CODE.AI_QUOTA_EXCEEDED, '今日 AI 调用次数已达上限（20 次/日）');
  }

  // ③ 选择调用路径
  let result;
  if (canDirectConnect()) {
    result = await callDirect({ question, history, userId });
  } else if (!ENV.USE_MOCK && ENV.CLOUD_BASE_URL) {
    // 云端代理路径（services/index.js 已合并，这里留给 deepseek 模块独立调用）
    const cloudModule = await import('./cloud');
    result = await cloudModule.default.ai.chat({ userId, question, history });
  } else {
    return fail(
      ERROR_CODE.SERVER_ERROR,
      '未配置 AI 服务端点。请在 .env.local 填写 VITE_DEEPSEEK_API_KEY 或 VITE_CLOUD_BASE_URL。',
    );
  }

  // ④ 仅当调用成功时才扣减配额
  if (result.code === ERROR_CODE.SUCCESS) {
    consumeQuota(userId);
    // 重新计算剩余配额
    result.data.quotaLeft = quotaLeft(userId);
  }

  return result;
}

export default {
  chat,
  canDirectConnect,
};
