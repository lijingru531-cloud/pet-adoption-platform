<template>
  <view class="app-page home">
    <desktop-nav active="home" />

    <!-- Hero -->
    <view class="hero">
      <image class="hero-bg" src="/static/pets/hero-pets.jpg" mode="aspectFill" />
      <view class="hero-inner">
        <view class="hero-title">给流浪的它，一个家</view>
        <view class="hero-sub">0 元领养 · 全程审核 · 拒绝买卖</view>
        <view class="hero-search">
          <u-icon name="search" size="16" color="#ffffff" />
          <input
            v-model="keyword"
            class="hero-input"
            placeholder="搜索品种 / 城市 / 科普"
            placeholder-class="hero-input-ph"
            confirm-type="search"
            @confirm="onSearch"
          />
        </view>
        <view class="hero-cta only-desktop">
          <view class="btn sm" @click="goPublish">发布待领养</view>
        </view>
      </view>
    </view>

    <!-- 快捷入口 -->
    <view class="quick">
      <view class="q" @click="goAdopt">
        <view class="qi">🐾</view>
        <text class="qt">领养</text>
      </view>
      <view class="q" @click="goScience">
        <view class="qi">📖</view>
        <text class="qt">科普</text>
      </view>
      <view class="q" @click="goAi">
        <view class="qi teal">🤖</view>
        <text class="qt">AI 问答</text>
      </view>
    </view>

    <view class="feed-layout">
      <!-- 推荐 -->
      <view class="feed-main">
        <view class="sechead">
          <view class="sechead-title">为你推荐</view>
          <text class="see" @click="goAdopt">全部 ›</text>
        </view>

        <view class="seg">
          <view class="seg-item" :class="{ on: sort === 'latest' }" @click="setSort('latest')">最新</view>
          <view class="seg-item" :class="{ on: sort === 'hot' }" @click="setSort('hot')">热门</view>
        </view>

        <view v-if="postStore.loading" class="loading">
          <u-loading-icon color="#E4572E" />
        </view>
        <empty-state v-else-if="sortedPosts.length === 0" text="暂无待领养宠物，换个筛选试试" icon="heart" />
        <view v-else class="pet-grid">
          <post-card
            v-for="post in sortedPosts"
            :key="post._id"
            :post="post"
            @click="goDetail"
          />
        </view>
      </view>

      <!-- 科普 + AI -->
      <view class="feed-side">
        <view class="sechead">
          <view class="sechead-title">养宠科普</view>
          <text class="see" @click="goScience">全部 ›</text>
        </view>
        <view v-if="scienceStore.loading" class="loading">
          <u-loading-icon color="#E4572E" />
        </view>
        <view v-else-if="scienceStore.list.length === 0" class="side-empty">
          <text>暂无相关科普，去发布第一篇吧</text>
        </view>
        <view v-else class="sci-list">
          <science-card
            v-for="item in sciencePreview"
            :key="item._id"
            :post="item"
            @click="goScience"
          />
        </view>

        <view class="ai-card only-desktop" @click="goAi">
          <view class="ai-title">AI 科普助手</view>
          <view class="ai-desc">问一句，得到分层次的专业建议</view>
          <view class="ai-btn">开始提问</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { onShow } from '@dcloudio/uni-app';
import { ref, computed } from 'vue';
import { usePostStore } from '@/store/post';
import { useScienceStore } from '@/store/science';
import DesktopNav from '@/components/desktop-nav.vue';
import PostCard from '@/components/post-card.vue';
import ScienceCard from '@/components/science-card.vue';
import EmptyState from '@/components/empty-state.vue';

const postStore = usePostStore();
const scienceStore = useScienceStore();
const keyword = ref('');
const sort = ref('latest');

const sortedPosts = computed(() => {
  const arr = [...postStore.list];
  if (sort.value === 'hot') {
    const hot = (p) => (p.favoriteCount || 0) * 3 + (p.viewCount || 0);
    arr.sort((a, b) => hot(b) - hot(a));
  } else {
    arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  return arr;
});
const sciencePreview = computed(() => scienceStore.list.slice(0, 5));

function setSort(key) {
  sort.value = key;
}
function onSearch() {
  const kw = (keyword.value || '').trim();
  if (!kw) {
    uni.navigateTo({ url: '/pages/search/index' });
    return;
  }
  uni.navigateTo({ url: `/pages/search/index?kw=${encodeURIComponent(kw)}` });
}
function goAdopt() {
  uni.switchTab({ url: '/pages/adopt/list' });
}
function goScience() {
  uni.switchTab({ url: '/pages/science/list' });
}
function goAi() {
  uni.navigateTo({ url: '/pages/science/ai-chat' });
}
function goPublish() {
  uni.navigateTo({ url: '/pages/publish/index' });
}
function goDetail(post) {
  uni.navigateTo({ url: `/pages/adopt/detail?id=${post._id}` });
}

onShow(() => {
  postStore.fetchList({ page: 1 });
  scienceStore.fetchList({ page: 1 });
});
</script>

<style scoped lang="scss">
.home {
  padding-left: 32rpx;
  padding-right: 32rpx;
  padding-bottom: 48rpx;
}

/* Hero */
.hero {
  position: relative;
  margin-top: 20rpx;
  border-radius: 44rpx;
  overflow: hidden;
  background: linear-gradient(135deg, #e4572e 0%, #d9502b 45%, #24504d 130%);
  box-shadow: 0 28rpx 60rpx rgba(200, 74, 40, 0.28);
}
.hero-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.2;
}
.hero-inner {
  position: relative;
  z-index: 2;
  padding: 36rpx 32rpx 32rpx;
}
.hero-title {
  font-size: 38rpx;
  font-weight: 800;
  letter-spacing: -0.6rpx;
  color: #fff;
}
.hero-sub {
  margin-top: 8rpx;
  font-size: 23rpx;
  color: rgba(255, 255, 255, 0.88);
}
.hero-search {
  margin-top: 28rpx;
  display: flex;
  align-items: center;
  gap: 16rpx;
  height: 80rpx;
  padding: 0 26rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.16);
  border: 1rpx solid rgba(255, 255, 255, 0.3);
}
.hero-input {
  flex: 1;
  height: 80rpx;
  font-size: 25rpx;
  color: #fff;
}
.hero-input-ph {
  color: rgba(255, 255, 255, 0.78);
}

/* 快捷入口 */
.quick {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20rpx;
  margin-top: 28rpx;
}
.q {
  background: #fff;
  border: 1rpx solid #ede8e2;
  border-radius: 22rpx;
  padding: 24rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
  box-shadow: 0 2rpx 4rpx rgba(30, 34, 38, 0.04), 0 8rpx 24rpx rgba(30, 34, 38, 0.05);
  &:active {
    transform: scale(0.98);
  }
}
.qi {
  width: 76rpx;
  height: 76rpx;
  border-radius: 22rpx;
  background: #fdefe9;
  display: grid;
  place-items: center;
  font-size: 36rpx;
  &.teal {
    background: #e7efee;
  }
}
.qt {
  font-size: 24rpx;
  font-weight: 600;
  color: #1e2226;
}

/* 内容区 */
.feed-layout {
  display: block;
}
.pet-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22rpx;
  margin-top: 20rpx;
}
.sci-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.side-empty {
  padding: 48rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: #8a9099;
}
.loading {
  padding: 60rpx 0;
  display: flex;
  justify-content: center;
}
.ai-card {
  margin-top: 28rpx;
  padding: 28rpx;
  border-radius: 22rpx;
  background: linear-gradient(135deg, #e4572e, #24504d);
  color: #fff;
  cursor: pointer;
}
.ai-title {
  font-size: 30rpx;
  font-weight: 800;
}
.ai-desc {
  margin: 10rpx 0 22rpx;
  font-size: 23rpx;
  line-height: 1.6;
  opacity: 0.86;
}
.ai-btn {
  display: inline-flex;
  align-items: center;
  height: 64rpx;
  padding: 0 28rpx;
  border-radius: 999rpx;
  background: #fff;
  color: #c23f1c;
  font-size: 24rpx;
  font-weight: 700;
}

/* ============ 桌面端 ============ */
@media (min-width: 1024px) {
  .home {
    padding-left: 0;
    padding-right: 0;
  }
  .hero {
    margin-top: 24px;
    border-radius: 22px;
  }
  .hero-inner {
    padding: 32px 28px;
  }
  .hero-title {
    font-size: 26px;
  }
  .hero-sub {
    font-size: 13px;
  }
  .hero-search {
    margin-top: 18px;
    max-width: 420px;
    height: 40px;
  }
  .hero-input {
    height: 40px;
  }
  .hero-cta {
    position: absolute;
    right: 0;
    bottom: 8px;
  }
  .quick {
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
    margin-top: 20px;
  }
  .q {
    flex-direction: row;
    justify-content: center;
    gap: 12px;
    padding: 14px 0;
    border-radius: 14px;
  }
  .qi {
    width: 38px;
    height: 38px;
    border-radius: 12px;
    font-size: 18px;
  }
  .feed-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 20px;
    align-items: start;
  }
  .feed-main .seg {
    max-width: 300px;
  }
  .pet-grid {
    grid-template-columns: repeat(3, 1fr);
    gap: 16px;
  }
  .feed-side .sechead {
    margin-top: 36px;
  }
}
</style>
