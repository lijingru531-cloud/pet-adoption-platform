<template>
  <view class="app-page science-list">
    <desktop-nav active="science" />

    <!-- 搜索 -->
    <view class="searchbar">
      <u-icon name="search" size="16" color="#8A9099" />
      <input
        v-model="keyword"
        class="search-input"
        placeholder="搜索科普标题 / 内容 / 标签"
        placeholder-class="search-ph"
        confirm-type="search"
        @confirm="onSearch"
      />
    </view>

    <!-- 分类 -->
    <scroll-view class="cat-scroll" scroll-x :show-scrollbar="false">
      <view class="cat-row">
        <text
          v-for="(t, i) in tabs"
          :key="t.value"
          class="cat"
          :class="{ on: currentIndex === i }"
          @click="onTab(t, i)"
        >{{ t.name }}</text>
      </view>
    </scroll-view>

    <!-- 标签 -->
    <scroll-view v-if="scienceStore.tags.length" class="tag-scroll" scroll-x :show-scrollbar="false">
      <view class="tag-row">
        <text class="chip" :class="{ on: !scienceStore.tag }" @click="onTag('')">全部</text>
        <text
          v-for="t in scienceStore.tags"
          :key="t.tag"
          class="chip"
          :class="{ on: scienceStore.tag === t.tag }"
          @click="onTag(t.tag)"
        >{{ t.tag }}</text>
      </view>
    </scroll-view>

    <!-- 列表 -->
    <view v-if="scienceStore.loading" class="loading">
      <u-loading-icon color="#E4572E" />
    </view>
    <empty-state
      v-else-if="scienceStore.list.length === 0"
      text="没有符合条件的科普帖"
      icon="book"
    >
      <view class="btn ghost sm reset" @click="reset">重置筛选</view>
    </empty-state>
    <view v-else class="list">
      <science-card
        v-for="item in scienceStore.list"
        :key="item._id"
        :post="item"
        @click="openDetail"
        @tag="onTag"
      />
    </view>

    <u-loadmore
      v-if="scienceStore.list.length > 0"
      :status="loadStatus"
      color="#8A9099"
      @loadmore="loadMore"
    />

    <!-- 悬浮按钮组 -->
    <view class="fab-group">
      <view class="fab fab-secondary" @click="goChat">
        <u-icon name="chat" color="#fff" size="20" />
      </view>
      <view class="fab fab-main" @click="goPublish">
        <u-icon name="plus" color="#fff" size="26" />
      </view>
    </view>

    <!-- 详情弹层 -->
    <u-popup :show="detailShow" mode="bottom" :round="16" @close="detailShow = false">
      <view v-if="scienceStore.detail" class="detail">
        <image class="detail-cover" :src="scienceStore.detail.cover || PLACEHOLDER_COVER" mode="aspectFill" />
        <view class="detail-body">
          <view class="detail-head">
            <text class="detail-title">{{ scienceStore.detail.title }}</text>
            <text class="tag brand">{{ categoryLabel }}</text>
          </view>
          <view class="detail-meta">
            <text>{{ authorName }}</text>
            <text>·</text>
            <text>{{ scienceStore.detail.views || 0 }} 浏览</text>
          </view>
          <view class="detail-content md-wrap">
            <view
              v-for="(line, li) in renderMarkdown(scienceStore.detail.content)"
              :key="li"
              :class="line.cls"
            >{{ line.text }}</view>
          </view>
          <view class="detail-tags">
            <text
              v-for="t in scienceStore.detail.tags"
              :key="t"
              class="tag"
              @click="onTag(t)"
            >{{ t }}</text>
          </view>
        </view>
      </view>
    </u-popup>
  </view>
</template>

<script setup>
import { onShow, onReachBottom } from '@dcloudio/uni-app';
import { ref, computed } from 'vue';
import { useScienceStore } from '@/store/science';
import { SCIENCE_CATEGORY_LABEL } from '@/constants/enum';
import { PLACEHOLDER_COVER } from '@/constants/appInfo';
import DesktopNav from '@/components/desktop-nav.vue';
import ScienceCard from '@/components/science-card.vue';
import EmptyState from '@/components/empty-state.vue';

const scienceStore = useScienceStore();
const keyword = ref('');
const detailShow = ref(false);
const currentIndex = ref(0);

const tabs = [
  { name: '全部', value: '' },
  ...Object.keys(SCIENCE_CATEGORY_LABEL).map((k) => ({ name: SCIENCE_CATEGORY_LABEL[k], value: k })),
];

const loadStatus = computed(() => (scienceStore.hasMore ? 'loadmore' : 'nomore'));
const categoryLabel = computed(() =>
  SCIENCE_CATEGORY_LABEL[scienceStore.detail && scienceStore.detail.category] || '科普'
);
const authorName = computed(() => {
  const a = scienceStore.detail && scienceStore.detail.author;
  return (a && a.nickname) || '匿名作者';
});

function onSearch() {
  scienceStore.setKeyword(keyword.value);
  scienceStore.fetchList({ page: 1 });
}
function onTab(item, index) {
  currentIndex.value = index;
  scienceStore.setFilter({ category: item.value });
  scienceStore.fetchList({ page: 1 });
}
function onTag(tag) {
  scienceStore.setTag(tag);
  scienceStore.fetchList({ page: 1 });
  detailShow.value = false;
}
function reset() {
  currentIndex.value = 0;
  keyword.value = '';
  scienceStore.resetFilter();
  scienceStore.fetchList({ page: 1 });
}
function openDetail(post) {
  scienceStore.fetchDetail(post._id);
  detailShow.value = true;
}
function loadMore() {
  if (scienceStore.hasMore) {
    scienceStore.fetchList({ page: scienceStore.page + 1, append: true });
  }
}
function goChat() {
  uni.navigateTo({ url: '/pages/science/ai-chat' });
}
function goPublish() {
  uni.navigateTo({ url: '/pages/science/post' });
}

/** 简易 Markdown 渲染（与 ai-chat.vue 共用逻辑） */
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

onShow(() => {
  scienceStore.fetchTags();
  scienceStore.fetchList({ page: 1 });
});
onReachBottom(() => loadMore());
</script>

<style scoped lang="scss">
.science-list {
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
.cat-scroll {
  margin-top: 24rpx;
  white-space: nowrap;
  width: 100%;
}
.cat-row {
  display: inline-flex;
  gap: 36rpx;
  padding-bottom: 14rpx;
}
.cat {
  position: relative;
  font-size: 26rpx;
  color: #4b5563;
  padding-bottom: 10rpx;
  &.on {
    color: #1e2226;
    font-weight: 700;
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
.tag-scroll {
  white-space: nowrap;
  width: 100%;
  margin-top: 6rpx;
}
.tag-row {
  display: inline-flex;
  gap: 14rpx;
  padding: 4rpx 2rpx;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  margin-top: 20rpx;
}
.loading {
  padding: 80rpx 0;
  display: flex;
  justify-content: center;
}
.reset {
  margin-top: 20rpx;
}
.fab-group {
  position: fixed;
  right: 36rpx;
  bottom: calc(150rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  z-index: 20;
}
.fab {
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease;
  &:active {
    transform: scale(0.92);
  }
  &.fab-main {
    width: 104rpx;
    height: 104rpx;
    background: #e4572e;
    box-shadow: 0 16rpx 40rpx rgba(228, 87, 46, 0.42);
  }
  &.fab-secondary {
    width: 80rpx;
    height: 80rpx;
    background: #24504d;
    box-shadow: 0 12rpx 28rpx rgba(36, 80, 77, 0.35);
  }
}
.detail {
  max-height: 82vh;
  overflow-y: auto;
  background: #f8f6f3;
  .detail-cover {
    width: 100%;
    height: 340rpx;
    background: #f4efe9;
  }
  .detail-body {
    padding: 28rpx 32rpx 40rpx;
  }
  .detail-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16rpx;
    .detail-title {
      flex: 1;
      font-size: 36rpx;
      font-weight: 800;
      line-height: 1.4;
      color: #1e2226;
    }
  }
  .detail-meta {
    margin-top: 14rpx;
    display: flex;
    gap: 10rpx;
    font-size: 22rpx;
    color: #8a9099;
  }
  .detail-content {
    margin-top: 24rpx;
    font-size: 27rpx;
    color: #1e2226;
    line-height: 1.75;
  }
  .md-wrap {
    word-break: break-word;
    .md-blank {
      height: 16rpx;
    }
    .md-p {
      margin: 8rpx 0;
      line-height: 1.75;
    }
    .md-h2 {
      font-size: 30rpx;
      font-weight: 700;
      color: #c23f1c;
      margin: 22rpx 0 10rpx;
      border-bottom: 2rpx solid #fdefe9;
      padding-bottom: 8rpx;
    }
    .md-h3 {
      font-size: 28rpx;
      font-weight: 600;
      color: #24504d;
      margin: 18rpx 0 8rpx;
    }
    .md-li {
      margin: 6rpx 0 6rpx 24rpx;
    }
  }
  .detail-tags {
    margin-top: 26rpx;
    display: flex;
    flex-wrap: wrap;
    gap: 12rpx;
  }
}

@media (min-width: 1024px) {
  .science-list {
    padding: 0 0 64px;
    max-width: 900px;
    margin: 0 auto;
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
  .cat-scroll {
    margin-top: 20px;
  }
  .fab-group {
    right: calc(50% - 570px);
  }
}
</style>
