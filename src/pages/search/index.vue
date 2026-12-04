<template>
  <view class="search-page">
    <!-- 顶部搜索栏 -->
    <view class="search-bar">
      <u-search
        v-model="keyword"
        placeholder="搜索领养帖 / 科普内容 / 关键词"
        :show-action="true"
        action-text="搜索"
        :focus="true"
        @search="doSearch"
        @custom="doSearch"
      />
    </view>

    <!-- Tab 切换 -->
    <view class="tabs">
      <view
        :class="['tab', activeTab === 'all' && 'active']"
        @click="activeTab = 'all'"
      >全部 ({{ totalAll }})</view>
      <view
        :class="['tab', activeTab === 'post' && 'active']"
        @click="activeTab = 'post'"
      >领养 ({{ postList.length }})</view>
      <view
        :class="['tab', activeTab === 'science' && 'active']"
        @click="activeTab = 'science'"
      >科普 ({{ scienceList.length }})</view>
    </view>

    <!-- 结果列表 -->
    <scroll-view
      v-if="keyword"
      scroll-y
      class="result-scroll"
      @scrolltolower="onLoadMore"
    >
      <!-- 领养帖结果 -->
      <block v-if="activeTab === 'all' || activeTab === 'post'">
        <view class="section" v-if="(activeTab === 'all' || postList.length > 0)">
          <text class="section-title">领养帖</text>
          <view v-if="activeTab === 'post' && postLoading" class="loading">
            <u-loading-icon />
          </view>
          <empty-state
            v-else-if="activeTab === 'post' && postList.length === 0 && !postLoading"
            text="未找到相关领养帖"
          />
          <block v-else>
            <post-card
              v-for="post in postList"
              :key="post._id"
              :post="post"
              @click="goPostDetail(post)"
            />
          </block>
        </view>
      </block>

      <!-- 科普帖结果 -->
      <block v-if="activeTab === 'all' || activeTab === 'science'">
        <view class="section" v-if="(activeTab === 'all' || scienceList.length > 0)">
          <text class="section-title">科普内容</text>
          <view v-if="activeTab === 'science' && scienceLoading" class="loading">
            <u-loading-icon />
          </view>
          <empty-state
            v-else-if="activeTab === 'science' && scienceList.length === 0 && !scienceLoading"
            text="未找到相关科普帖"
          />
          <block v-else>
            <view
              v-for="item in scienceList"
              :key="item._id"
              class="science-item"
              @click="goScienceDetail(item)"
            >
              <image v-if="item.cover" :src="item.cover" mode="aspectFill" class="cover" />
              <view class="info">
                <text class="title">{{ item.title }}</text>
                <text class="summary" v-if="item.summary">{{ item.summary }}</text>
                <text class="meta">{{ SCIENCE_CATEGORY_LABEL[item.category] || item.category }}</text>
              </view>
            </view>
          </block>
        </view>
      </block>

      <!-- 全局空 -->
      <empty-state
        v-if="activeTab === 'all' && totalAll === 0 && !postLoading && !scienceLoading"
        text="未找到相关内容"
      />
    </scroll-view>

    <!-- 初始提示 -->
    <view v-else class="hint">
      <u-icon name="search" color="#c0c4cc" size="80" />
      <text>输入关键词搜索领养帖和科普内容</text>
    </view>
  </view>
</template>

<script setup>
import { onLoad } from '@dcloudio/uni-app';
import { ref, computed, watch } from 'vue';
import { usePostStore } from '@/store/post';
import { useScienceStore } from '@/store/science';
import { SCIENCE_CATEGORY_LABEL } from '@/constants/enum';
import PostCard from '@/components/post-card.vue';
import EmptyState from '@/components/empty-state.vue';

const postStore = usePostStore();
const scienceStore = useScienceStore();

const keyword = ref('');
const activeTab = ref('all');

const postList = computed(() => postStore.list);
const scienceList = computed(() => scienceStore.list);
const postLoading = computed(() => postStore.loading);
const scienceLoading = computed(() => scienceStore.loading);
const totalAll = computed(() => postList.value.length + scienceList.value.length);

onLoad((query) => {
  if (query?.kw) {
    keyword.value = decodeURIComponent(query.kw);
    doSearch();
  }
});

function doSearch() {
  const kw = keyword.value.trim();
  if (!kw) return;
  postStore.setKeyword(kw);
  postStore.fetchList({ page: 1 });
  scienceStore.setKeyword(kw);
  scienceStore.fetchList({ page: 1 });
}

function onLoadMore() {
  if (activeTab.value === 'post' || activeTab.value === 'all') {
    postStore.fetchList({ page: postStore.page + 1 });
  }
  if (activeTab.value === 'science' || activeTab.value === 'all') {
    scienceStore.fetchList({ page: scienceStore.page + 1 });
  }
}

function goPostDetail(post) {
  uni.navigateTo({ url: `/pages/adopt/detail?id=${post._id}` });
}

function goScienceDetail(item) {
  uni.navigateTo({ url: `/pages/science/detail?id=${item._id}` });
}

// Tab 切换时若未搜索过，自动触发
watch(activeTab, () => {
  if (keyword.value && totalAll.value === 0) doSearch();
});
</script>

<style scoped lang="scss">
.search-page {
  min-height: 100vh;
  background: #f8f6f3;
  display: flex;
  flex-direction: column;
  .search-bar { padding: 20rpx 24rpx; background: #fff; }
  .tabs {
    display: flex;
    background: #fff;
    padding: 16rpx 24rpx;
    border-bottom: 1rpx solid #ebeef5;
    .tab {
      flex: 1;
      text-align: center;
      font-size: 26rpx;
      color: #606266;
      padding: 12rpx 0;
      border-radius: 8rpx;
      &.active { color: #E4572E; background: #FDEFE9; font-weight: 600; }
    }
  }
  .result-scroll { flex: 1; }
  .hint {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24rpx;
    color: #909399;
    font-size: 26rpx;
  }
  .section { padding: 16rpx; }
  .section-title {
    display: block;
    font-size: 26rpx;
    color: #909399;
    margin: 8rpx 0 12rpx 16rpx;
  }
  .science-item {
    display: flex;
    background: #fff;
    border-radius: 16rpx;
    margin: 0 16rpx 16rpx;
    padding: 16rpx;
    gap: 16rpx;
    .cover { width: 180rpx; height: 180rpx; border-radius: 12rpx; flex-shrink: 0; }
    .info { flex: 1; display: flex; flex-direction: column; gap: 8rpx; min-width: 0; }
    .title { font-size: 28rpx; color: #303133; font-weight: 500; }
    .summary { font-size: 24rpx; color: #909399; line-height: 1.5; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
    .meta { font-size: 22rpx; color: #E4572E; }
  }
  .loading { padding: 40rpx; text-align: center; display: flex; justify-content: center; }
}
</style>
