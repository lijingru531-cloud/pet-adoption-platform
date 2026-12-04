<template>
  <view class="app-page adopt-list">
    <desktop-nav active="adopt" />

    <!-- 搜索 -->
    <view class="searchbar">
      <u-icon name="search" size="16" color="#8A9099" />
      <input
        v-model="keyword"
        class="search-input"
        placeholder="搜索品种 / 城市"
        placeholder-class="search-ph"
        confirm-type="search"
        @confirm="onSearch"
      />
    </view>

    <!-- 快捷筛选 -->
    <view class="filter-wrap">
      <filter-bar :filter="postStore.filter" @change="onFilterChange" />
    </view>

    <!-- 统计 + 排序 -->
    <view class="list-head">
      <text class="meta">共 {{ postStore.total }} 只等待领养</text>
      <view class="head-right">
        <text class="meta">最新发布</text>
        <view class="btn sm only-desktop" @click="goPublish">发布待领养</view>
      </view>
    </view>

    <!-- 列表 -->
    <view v-if="postStore.loading" class="loading">
      <u-loading-icon color="#E4572E" />
    </view>
    <empty-state
      v-else-if="postStore.list.length === 0"
      text="没有符合条件的宠物"
      icon="search"
    >
      <view class="btn ghost sm reset" @click="reset">重置筛选</view>
    </empty-state>
    <view v-else class="grid">
      <post-card
        v-for="post in postStore.list"
        :key="post._id"
        :post="post"
        @click="goDetail"
      />
    </view>
    <u-loadmore v-if="postStore.list.length > 0" :status="loadStatus" color="#8A9099" @loadmore="loadMore" />

    <!-- 悬浮发帖按钮 -->
    <view class="fab" @click="goPublish">
      <u-icon name="plus" color="#fff" size="26" />
    </view>
  </view>
</template>

<script setup>
import { onShow, onReachBottom } from '@dcloudio/uni-app';
import { computed, ref } from 'vue';
import { usePostStore } from '@/store/post';
import DesktopNav from '@/components/desktop-nav.vue';
import FilterBar from '@/components/filter-bar.vue';
import PostCard from '@/components/post-card.vue';
import EmptyState from '@/components/empty-state.vue';

const postStore = usePostStore();
const keyword = ref('');

const loadStatus = computed(() =>
  postStore.list.length >= postStore.total ? 'nomore' : 'loadmore'
);

function onSearch() {
  postStore.setKeyword((keyword.value || '').trim());
  postStore.fetchList({ page: 1 });
}
function onFilterChange(filter) {
  postStore.setFilter(filter);
  postStore.fetchList({ page: 1 });
}
function reset() {
  keyword.value = '';
  postStore.resetFilter();
  postStore.fetchList({ page: 1 });
}
function goDetail(post) {
  uni.navigateTo({ url: `/pages/adopt/detail?id=${post._id}` });
}
function goPublish() {
  uni.navigateTo({ url: '/pages/publish/index' });
}
function loadMore() {
  if (postStore.list.length < postStore.total) {
    postStore.fetchList({ page: postStore.page + 1, append: true });
  }
}

onShow(() => {
  postStore.fetchList({ page: 1 });
});
onReachBottom(() => loadMore());
</script>

<style scoped lang="scss">
.adopt-list {
  padding: 20rpx 32rpx 180rpx;
}
.searchbar {
  display: flex;
  align-items: center;
  gap: 14rpx;
  height: 80rpx;
  padding: 0 28rpx;
  border-radius: 999rpx;
  background: #fff;
  border: 1rpx solid #ede8e2;
}
.search-input {
  flex: 1;
  height: 80rpx;
  font-size: 25rpx;
  color: #1e2226;
}
.search-ph {
  color: #8a9099;
}
.filter-wrap {
  margin-top: 22rpx;
}
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16rpx 0 18rpx;
}
.head-right {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22rpx;
}
.loading {
  padding: 80rpx 0;
  display: flex;
  justify-content: center;
}
.reset {
  margin-top: 20rpx;
}
.fab {
  position: fixed;
  right: 36rpx;
  bottom: calc(150rpx + env(safe-area-inset-bottom));
  width: 104rpx;
  height: 104rpx;
  border-radius: 50%;
  background: #e4572e;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 16rpx 40rpx rgba(228, 87, 46, 0.42);
  z-index: 20;
  transition: transform 0.15s ease;
  &:active {
    transform: scale(0.92);
  }
}

@media (min-width: 1024px) {
  .adopt-list {
    padding: 0 0 40px;
  }
  .searchbar {
    margin-top: 24px;
    max-width: 420px;
    height: 42px;
  }
  .search-input {
    height: 42px;
    font-size: 13px;
  }
  .grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-top: 16px;
  }
  .fab {
    display: none;
  }
  .list-head .meta {
    font-size: 13px;
  }
}
</style>
