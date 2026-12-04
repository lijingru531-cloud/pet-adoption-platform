<script setup>
import { onLaunch, onShow } from '@dcloudio/uni-app';
import { useUserStore } from '@/store/user';
import { getUnreadCount } from '@/api/notification';

const MESSAGE_TAB_INDEX = 3;

const userStore = useUserStore();

/** 刷新消息未读红点（消息 Tab） */
async function refreshBadge() {
  try {
    if (!userStore.isLogin) {
      // 传入 fail 回调，避免 uni API 以 Promise 方式 reject 造成 unhandled rejection
      uni.removeTabBarBadge({ index: MESSAGE_TAB_INDEX, fail: () => {} });
      return;
    }
    const res = await getUnreadCount();
    if (res.code === 0 && res.data.count > 0) {
      uni.setTabBarBadge({ index: MESSAGE_TAB_INDEX, text: String(res.data.count), fail: () => {} });
    } else {
      uni.removeTabBarBadge({ index: MESSAGE_TAB_INDEX, fail: () => {} });
    }
  } catch (e) {
    // 红点属非关键路径，失败静默，不阻塞启动
  }
}

onLaunch(() => {
  userStore.initFromStorage();
  refreshBadge();
});

onShow(() => {
  refreshBadge();
});
</script>

<template>
  <view class="app-root"></view>
</template>

<style lang="scss">
.app-root {
  min-height: 100vh;
}
</style>
