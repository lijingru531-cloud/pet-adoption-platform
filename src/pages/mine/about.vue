<template>
  <view class="about-page">
    <view class="hero">
      <u-icon name="shield" color="#E4572E" size="80" />
      <text class="name">{{ info.fullName }}</text>
      <text class="version">v{{ info.version }} · {{ info.sprint }}</text>
      <text class="slogan">{{ info.slogan }}</text>
    </view>

    <view class="card">
      <text class="card-title">关于我们</text>
      <text class="desc">{{ info.description }}</text>
    </view>

    <view class="card">
      <text class="card-title">联系方式</text>
      <view class="kv"><text class="k">邮箱</text><text class="v">{{ info.contact.email }}</text></view>
      <view class="kv"><text class="k">官网</text><text class="v">{{ info.contact.website }}</text></view>
    </view>

    <view class="card">
      <text class="card-title">隐私声明</text>
      <text class="desc">{{ info.policies.privacy }}</text>
    </view>

    <view class="card">
      <text class="card-title">服务条款</text>
      <text class="desc">{{ info.policies.terms }}</text>
    </view>

    <view class="card">
      <text class="card-title">未成年人保护</text>
      <text class="desc">{{ info.policies.minor }}</text>
    </view>
  </view>
</template>

<script setup>
import { APP_INFO as info } from '@/constants/appInfo';
</script>

<style scoped lang="scss">
.about-page {
  min-height: 100vh;
  background: #f8f6f3;
  padding: 24rpx;
  .hero {
    background: #fff;
    border-radius: 16rpx;
    padding: 40rpx;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12rpx;
    margin-bottom: 24rpx;
    .name { font-size: 36rpx; font-weight: 700; color: #303133; }
    .version { font-size: 24rpx; color: #909399; }
    .slogan { font-size: 26rpx; color: #E4572E; margin-top: 8rpx; }
  }
  .card {
    background: #fff;
    border-radius: 16rpx;
    padding: 24rpx;
    margin-bottom: 24rpx;
    .card-title { display: block; font-size: 28rpx; font-weight: 600; color: #303133; margin-bottom: 12rpx; }
    .desc { font-size: 26rpx; color: #606266; line-height: 1.8; white-space: pre-wrap; }
    .kv { display: flex; justify-content: space-between; padding: 12rpx 0; font-size: 26rpx; .k { color: #909399; } .v { color: #303133; } }
  }
}
</style>
