<template>
  <view class="app-page notification">
    <desktop-nav active="message" />

    <!-- 顶部：通知 / 会话 + 实时状态 -->
    <view class="toprow">
      <view class="tabs">
        <text class="t on">通知</text>
        <text class="t" @click="goConversations">会话</text>
      </view>
      <view class="live" :class="{ off: !online }">
        <view class="dot" />
        <text>{{ online ? '实时在线' : '连接中…' }}</text>
      </view>
    </view>

    <view class="bar">
      <text class="caption">共 {{ list.length }} 条 · 未读 {{ unreadCount }}</text>
      <text class="see" @click="markAll">全部已读</text>
    </view>

    <view v-if="loading" class="loading">
      <u-loading-icon color="#E4572E" />
    </view>
    <empty-state v-else-if="list.length === 0" text="暂无通知" icon="bell" />
    <view v-else class="items">
      <view
        v-for="n in list"
        :key="n._id"
        class="noti card"
        :class="{ unread: !n.read }"
        @click="onClick(n)"
      >
        <view class="noti-top">
          <text class="tag" :class="tagClass(n.type)">{{ typeLabel(n.type) }}</text>
          <text class="caption">{{ fromNow(n.createdAt) }}</text>
        </view>
        <view class="noti-content">{{ n.content }}</view>
        <view v-if="n.relatedId && n.type === 'intent'" class="noti-actions">
          <text class="chip" @click.stop="onClick(n)">查看会话</text>
        </view>
      </view>
    </view>

    <view class="tip">断线时顶部显示「连接中…」，恢复后自动拉取未读消息</view>
  </view>
</template>

<script setup>
import { onShow, onLoad } from '@dcloudio/uni-app';
import { ref, computed } from 'vue';
import { listNotifications, markRead } from '@/api/notification';
import EmptyState from '@/components/empty-state.vue';
import DesktopNav from '@/components/desktop-nav.vue';
import { NOTIFICATION_TYPE_LABEL } from '@/constants/enum';
import { fromNow } from '@/utils/format';

const list = ref([]);
const loading = ref(false);
const online = ref(true);

const unreadCount = computed(() => list.value.filter((n) => !n.read).length);

function typeLabel(t) {
  return NOTIFICATION_TYPE_LABEL[t] || '通知';
}
function tagClass(t) {
  const map = {
    intent: 'teal',
    accept: 'ok',
    reject: 'bad',
    report: 'warn',
    appeal: 'warn',
    system: '',
  };
  return map[t] || '';
}
async function load() {
  loading.value = true;
  const res = await listNotifications();
  loading.value = false;
  if (res.code === 0) list.value = res.data;
}
function onClick(n) {
  if (!n.read) markRead(n._id);
  if (n.relatedId && n.type === 'intent') {
    uni.navigateTo({ url: `/pages/message/chat?id=${n.relatedId}` });
  }
}
function markAll() {
  markRead('').then(load);
}
function goConversations() {
  uni.navigateTo({ url: '/pages/message/conversation-list' });
}
function refreshBadge() {
  const unread = unreadCount.value;
  if (unread > 0) uni.setTabBarBadge({ index: 3, text: String(unread), fail: () => {} });
  else uni.removeTabBarBadge({ index: 3, fail: () => {} });
}

onLoad(() => {
  uni.getNetworkType({
    success: (r) => {
      online.value = r.networkType !== 'none';
    },
    fail: () => {},
  });
  uni.onNetworkStatusChange((r) => {
    online.value = r.isConnected;
  });
});

onShow(() => {
  load().then(refreshBadge);
});
</script>

<style scoped lang="scss">
.notification {
  padding: 24rpx 32rpx 60rpx;
}
.toprow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
}
.tabs {
  display: flex;
  align-items: center;
  gap: 36rpx;
  .t {
    position: relative;
    font-size: 30rpx;
    color: #4b5563;
    padding-bottom: 12rpx;
    &.on {
      color: #1e2226;
      font-weight: 800;
      &::after {
        content: '';
        position: absolute;
        left: 50%;
        bottom: 0;
        transform: translateX(-50%);
        width: 36rpx;
        height: 6rpx;
        border-radius: 4rpx;
        background: #e4572e;
      }
    }
  }
}
.live {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  font-size: 21rpx;
  color: #1f7c61;
  background: #e9f7f1;
  border: 1rpx solid #cdeadf;
  padding: 8rpx 16rpx;
  border-radius: 999rpx;
  .dot {
    width: 12rpx;
    height: 12rpx;
    border-radius: 50%;
    background: #2e9e7e;
  }
  &.off {
    color: #a56e17;
    background: #fdf4e5;
    border-color: #f4e2c2;
    .dot {
      background: #e8a33d;
    }
  }
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 26rpx 0 18rpx;
}
.loading {
  padding: 80rpx 0;
  display: flex;
  justify-content: center;
}
.items {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.noti {
  padding: 26rpx 28rpx;
  border-left: 6rpx solid transparent;
  &.unread {
    border-left-color: #e4572e;
  }
}
.noti-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.noti-content {
  margin-top: 14rpx;
  font-size: 26rpx;
  line-height: 1.65;
  color: #4b5563;
}
.noti-actions {
  margin-top: 16rpx;
}
.tip {
  margin-top: 30rpx;
  text-align: center;
  font-size: 21rpx;
  color: #b3b8bf;
}

@media (min-width: 1024px) {
  .notification {
    max-width: 860px;
    margin: 0 auto;
    padding: 24px 0 64px;
  }
  .tabs .t {
    font-size: 18px;
  }
  .noti-content {
    font-size: 13px;
  }
}
</style>
