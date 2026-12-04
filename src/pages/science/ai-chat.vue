<template>
  <view class="ai-chat">
    <!-- 消息流 -->
    <scroll-view
      class="msg-scroll"
      scroll-y
      :scroll-into-view="scrollAnchor"
      :scroll-with-animation="true"
    >
      <view class="meta-row">
        <text class="tag teal">DeepSeek</text>
        <text v-if="quotaLeft !== null" class="caption">今日剩余 {{ quotaLeft }} / 20 次</text>
        <text class="spacer" />
        <text class="tag warn">AI 生成 · 仅供参考</text>
      </view>

      <view
        v-for="(m, i) in messages"
        :id="`msg-${i}`"
        :key="i"
        class="msg-row"
        :class="m.role"
      >
        <view v-if="m.role === 'ai'" class="bubble ai-bubble">
          <view
            v-for="(line, li) in renderMarkdown(m.content)"
            :key="li"
            :class="line.cls"
          >{{ line.text }}</view>
        </view>
        <view v-else class="bubble">{{ m.content }}</view>
      </view>

      <view v-if="loading" class="msg-row ai">
        <view class="bubble typing">正在思考…</view>
      </view>
    </scroll-view>

    <!-- 输入区 -->
    <view class="composer">
      <input
        v-model="question"
        class="input"
        placeholder="问问养宠问题，如：小猫怎么喂养？"
        placeholder-class="input-ph"
        confirm-type="send"
        :maxlength="200"
        @confirm="send"
      />
      <view class="btn sm send" :class="{ disabled: loading }" @click="send">发送</view>
    </view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useUserStore } from '@/store/user';
import { services } from '@/services';
import { ERROR_CODE } from '@/constants/errorCode';

const userStore = useUserStore();
const question = ref('');
const loading = ref(false);
const messages = ref([]);
const quotaLeft = ref(null);
const scrollAnchor = ref('');

onMounted(() => {
  messages.value.push({
    role: 'ai',
    content: '你好，我是幸运锦鲤的 AI 养宠助手（演示版）。关于猫狗喂养、健康、行为、领养的问题都可以问我～',
  });
});

onShow(() => {
  if (!userStore.isLogin) userStore.initFromStorage();
});

/**
 * 简易 Markdown 渲染（仅处理 mock/AI 会用到的语法）
 */
function renderMarkdown(text = '') {
  return String(text).split('\n').map((raw) => {
    const line = raw.replace(/\*\*(.+?)\*\*/g, '$1');
    const trimmed = line.trim();
    if (!trimmed) return { cls: 'md-blank', text: '' };
    if (/^##\s+/.test(line)) return { cls: 'md-h2', text: line.replace(/^##\s+/, '') };
    if (/^###\s+/.test(line)) return { cls: 'md-h3', text: line.replace(/^###\s+/, '') };
    if (/^-\s+/.test(line)) return { cls: 'md-li', text: line.replace(/^-\s+/, '• ') };
    if (/^\d+\.\s+/.test(line)) return { cls: 'md-li', text: line.replace(/^\d+\.\s+/, '') };
    return { cls: 'md-p', text: line };
  });
}

function userId() {
  return (userStore.user && userStore.user._id) || 'anonymous';
}

function scrollToBottom() {
  setTimeout(() => {
    scrollAnchor.value = `msg-${messages.value.length - 1}`;
  }, 50);
}

async function send() {
  const q = (question.value || '').trim();
  if (!q) return uni.$u.toast('请输入你的问题');
  if (loading.value) return;

  messages.value.push({ role: 'user', content: q });
  question.value = '';
  loading.value = true;
  scrollToBottom();

  const res = await services.ai.chat({ userId: userId(), question: q });
  loading.value = false;

  if (res.code === ERROR_CODE.AI_QUOTA_EXCEEDED) {
    messages.value.push({ role: 'ai', content: '今日 AI 调用次数已达上限（20 次/日），明天再来吧～' });
    quotaLeft.value = 0;
    scrollToBottom();
    return;
  }
  if (res.code === ERROR_CODE.CONTENT_BLOCKED) {
    messages.value.push({ role: 'ai', content: '内容不合规，已被拦截。请换一个养宠相关的问题～' });
    scrollToBottom();
    return;
  }
  if (res.code !== ERROR_CODE.SUCCESS || !res.data) {
    messages.value.push({ role: 'ai', content: '抱歉，我暂时无法回答，请稍后再试。' });
    scrollToBottom();
    return;
  }

  messages.value.push({ role: 'ai', content: res.data.answer });
  quotaLeft.value = res.data.quotaLeft;
  scrollToBottom();
}
</script>

<style scoped lang="scss">
.ai-chat {
  display: flex;
  flex-direction: column;
  height: calc(100vh - var(--window-top, 0px) - var(--window-bottom, 0px));
  box-sizing: border-box;
  background: #f8f6f3;
  .meta-row {
    display: flex;
    align-items: center;
    gap: 14rpx;
    margin: 8rpx 0 24rpx;
    .spacer {
      flex: 1;
    }
  }
  .msg-scroll {
    flex: 1;
    padding: 24rpx 32rpx;
    overflow-y: auto;
    box-sizing: border-box;
  }
  .msg-row {
    display: flex;
    margin: 18rpx 0;
    &.user {
      justify-content: flex-end;
    }
    &.ai {
      justify-content: flex-start;
    }
    .bubble {
      max-width: 82%;
      padding: 22rpx 26rpx;
      border-radius: 20rpx;
      font-size: 27rpx;
      line-height: 1.7;
      white-space: pre-wrap;
      word-break: break-word;
    }
    &.user .bubble {
      background: #e4572e;
      color: #fff;
      border-top-right-radius: 6rpx;
      box-shadow: 0 10rpx 24rpx rgba(228, 87, 46, 0.24);
    }
    &.ai .bubble {
      background: #fff;
      color: #1e2226;
      border: 1rpx solid #ede8e2;
      border-top-left-radius: 6rpx;
      box-shadow: 0 2rpx 4rpx rgba(30, 34, 38, 0.04), 0 8rpx 24rpx rgba(30, 34, 38, 0.05);
    }
    .typing {
      color: #8a9099;
    }
  }

  .ai-bubble {
    line-height: 1.75;
    font-size: 27rpx;
    word-break: break-word;
  }
  .md-blank {
    height: 12rpx;
  }
  .md-p {
    margin: 6rpx 0;
    line-height: 1.75;
  }
  .md-h2 {
    font-size: 29rpx;
    font-weight: 700;
    color: #c23f1c;
    margin: 18rpx 0 8rpx;
  }
  .md-h3 {
    font-size: 27rpx;
    font-weight: 600;
    color: #24504d;
    margin: 14rpx 0 6rpx;
  }
  .md-li {
    margin: 4rpx 0 4rpx 22rpx;
  }
  .composer {
    display: flex;
    align-items: center;
    gap: 16rpx;
    padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom));
    background: #fff;
    border-top: 1rpx solid #ede8e2;
    .input {
      flex: 1;
      height: 80rpx;
      padding: 0 26rpx;
      background: #f8f6f3;
      border: 1rpx solid #ede8e2;
      border-radius: 999rpx;
      font-size: 25rpx;
      color: #1e2226;
    }
    .input-ph {
      color: #8a9099;
    }
    .send {
      flex: 0 0 auto;
      height: 80rpx;
      padding: 0 34rpx;
    }
  }
}

@media (min-width: 1024px) {
  .ai-chat {
    max-width: 860px;
    margin: 0 auto;
    height: calc(100vh - var(--window-top, 0px) - 64px);
    background: transparent;
  }
  .msg-scroll {
    padding: 20px 0;
  }
  .composer {
    border-radius: 16px;
    border: 1px solid #ede8e2;
    padding: 12px 16px;
    margin-bottom: 16px;
  }
  .composer .input {
    height: 40px;
    font-size: 13px;
  }
  .composer .send {
    height: 40px;
  }
}
</style>
