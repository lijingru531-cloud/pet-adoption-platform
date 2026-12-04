<template>
  <view class="dnav">
    <view class="dnav-inner">
      <view class="logo" @click="goTab('/pages/home/index')">
        <text class="logo-mark">鲤</text>
        <text class="logo-text">幸运锦鲤</text>
      </view>
      <view class="links">
        <text
          v-for="l in links"
          :key="l.key"
          class="link"
          :class="{ on: l.key === active }"
          @click="onLink(l)"
        >{{ l.text }}</text>
      </view>
      <view class="right">
        <view class="dsearch" @click="goSearch">
          <u-icon name="search" size="16" color="#8A9099" />
          <text class="dsearch-text">搜索品种 / 城市 / 科普</text>
        </view>
        <view class="davatar" @click="goTab('/pages/mine/index')">
          <image v-if="userStore.avatar" class="davatar-img" :src="userStore.avatar" mode="aspectFill" />
          <text v-else>🐱</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { useUserStore } from '@/store/user';

defineProps({
  active: { type: String, default: 'home' },
});

const userStore = useUserStore();
const links = [
  { key: 'home', text: '首页', path: '/pages/home/index', tab: true },
  { key: 'adopt', text: '领养', path: '/pages/adopt/list', tab: true },
  { key: 'science', text: '科普', path: '/pages/science/list', tab: true },
  { key: 'ai', text: 'AI 问答', path: '/pages/science/ai-chat', tab: false },
];

function goTab(path) {
  uni.switchTab({ url: path, fail: () => uni.navigateTo({ url: path }) });
}
function onLink(l) {
  if (l.tab) goTab(l.path);
  else uni.navigateTo({ url: l.path });
}
function goSearch() {
  uni.navigateTo({ url: '/pages/search/index' });
}
</script>

<style scoped lang="scss">
.dnav {
  display: none;
}
@media (min-width: 1024px) {
  .dnav {
    display: block;
    position: sticky;
    top: 0;
    z-index: 50;
    margin: -24px -24px 0;
    padding: 0 24px;
    background: rgba(255, 255, 255, 0.9);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid #ede8e2;
  }
  .dnav-inner {
    height: 64px;
    display: flex;
    align-items: center;
    gap: 28px;
  }
  .logo {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
  }
  .logo-mark {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    background: #e4572e;
    color: #fff;
    font-size: 16px;
    font-weight: 800;
    display: grid;
    place-items: center;
    box-shadow: 0 6px 14px rgba(228, 87, 46, 0.28);
  }
  .logo-text {
    font-size: 17px;
    font-weight: 800;
    letter-spacing: -0.3px;
    color: #1e2226;
  }
  .links {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .link {
    font-size: 14px;
    color: #4b5563;
    padding: 8px 14px;
    border-radius: 999px;
    cursor: pointer;
  }
  .link.on {
    color: #c23f1c;
    background: #fdefe9;
    font-weight: 700;
  }
  .right {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .dsearch {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 240px;
    height: 36px;
    padding: 0 14px;
    border-radius: 999px;
    background: #fff;
    border: 1px solid #ede8e2;
    cursor: pointer;
  }
  .dsearch-text {
    font-size: 12.5px;
    color: #8a9099;
  }
  .davatar {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: #fdefe9;
    display: grid;
    place-items: center;
    font-size: 17px;
    overflow: hidden;
    cursor: pointer;
  }
  .davatar-img {
    width: 100%;
    height: 100%;
  }
}
</style>
