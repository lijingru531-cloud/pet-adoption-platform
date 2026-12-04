<template>
  <view class="settings-page">
    <!-- 通知设置 -->
    <view class="group">
      <text class="group-title">通知设置</text>
      <view class="row" @click="toggle('notificationEnabled')">
        <text>接收消息通知</text>
        <u-switch v-model="settings.notificationEnabled" />
      </view>
      <view class="row" @click="toggle('appealNotice')">
        <text>申诉结果通知</text>
        <u-switch v-model="settings.appealNotice" />
      </view>
    </view>

    <!-- 隐私设置 -->
    <view class="group">
      <text class="group-title">隐私设置</text>
      <view class="row">
        <text>隐藏真实手机号</text>
        <text class="val">{{ settings.hideMobile ? '已开启' : '关闭' }}</text>
      </view>
      <view class="row">
        <text>隐藏微信等联系方式</text>
        <text class="val">{{ settings.hideSocial ? '已开启' : '关闭' }}</text>
      </view>
      <view class="row" @click="clearCache">
        <text class="danger">清除本地缓存</text>
        <u-icon name="arrow-right" size="24" color="#c0c4cc" />
      </view>
    </view>

    <!-- 关于 -->
    <view class="group">
      <view class="row" @click="goAbout">
        <text>关于幸运锦鲤</text>
        <u-icon name="arrow-right" size="24" color="#c0c4cc" />
      </view>
      <view class="row">
        <text>版本</text>
        <text class="val">{{ version }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue';
import { APP_INFO } from '@/constants/appInfo';

const settings = reactive({
  notificationEnabled: true,
  appealNotice: true,
  hideMobile: true,
  hideSocial: true,
});
const version = ref(APP_INFO.version);

onMounted(() => {
  const saved = uni.getStorageSync('user_settings');
  if (saved) Object.assign(settings, saved);
});

function toggle(key) {
  settings[key] = !settings[key];
  uni.setStorageSync('user_settings', { ...settings });
}

function clearCache() {
  uni.showModal({
    title: '确认清除',
    content: '将清除本地存储的缓存数据（不影响账号登录态）',
    success: ({ confirm }) => {
      if (confirm) {
        try {
          // 保留 token，清除其他
          const token = uni.getStorageSync('token');
          uni.clearStorageSync();
          if (token) uni.setStorageSync('token', token);
          uni.$u.toast('缓存已清除');
        } catch {
          uni.$u.toast('清除失败');
        }
      }
    },
  });
}

function goAbout() {
  uni.navigateTo({ url: '/pages/mine/about' });
}
</script>

<style scoped lang="scss">
.settings-page {
  min-height: 100vh;
  background: #f8f6f3;
  padding: 24rpx;
  .group {
    background: #fff;
    border-radius: 16rpx;
    margin-bottom: 24rpx;
    .group-title {
      display: block;
      padding: 20rpx 24rpx 0;
      font-size: 24rpx;
      color: #909399;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 28rpx 24rpx;
      border-bottom: 1rpx solid #f2f6fc;
      font-size: 28rpx;
      color: #303133;
      &:last-child { border-bottom: none; }
      .val { color: #909399; font-size: 24rpx; }
      .danger { color: #f56c6c; }
    }
  }
}
</style>
