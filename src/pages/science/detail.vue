<template>
  <view class="detail" v-if="store.detail">
    <image v-if="store.detail.cover" :src="store.detail.cover" mode="widthFix" class="cover" />

    <view class="card">
      <view class="title">{{ store.detail.title }}</view>
      <view class="meta">
        <u-tag size="mini" :text="SCIENCE_CATEGORY_LABEL[store.detail.category] || store.detail.category" />
        <text class="sep">·</text>
        <text>{{ formatTime(store.detail.createdAt) }}</text>
      </view>
      <view class="summary" v-if="store.detail.summary">{{ store.detail.summary }}</view>
      <view class="tags" v-if="store.detail.tags?.length">
        <u-tag
          v-for="t in store.detail.tags"
          :key="t"
          size="mini"
          :text="t"
          mode="plain"
          custom-style="margin-right: 8rpx"
        />
      </view>
    </view>

    <view class="card author" v-if="store.detail.author">
      <u-avatar :src="store.detail.author.avatar" size="48" />
      <view class="author-info">
        <text class="name">{{ store.detail.author.nickname }}</text>
        <text class="sub">科普作者</text>
      </view>
    </view>

    <view class="card content">
      <rich-text :nodes="store.detail.content || ''"></rich-text>
    </view>

    <view class="footer">
      <view class="fav" @click="onFavorite">
        <u-icon :name="favorited ? 'star-fill' : 'star'" :color="favorited ? '#ff9900' : '#909399'" size="36" />
        <text>{{ favorited ? '已收藏' : '收藏' }}</text>
      </view>
      <u-button type="error" size="mini" text="举报" @click="showReport = true" />
    </view>

    <report-modal
      :show="showReport"
      target-type="science"
      :target-id="store.detail._id"
      @submit="onReport"
      @close="showReport = false"
    />
  </view>
  <view v-else class="empty">
    <u-loading-icon />
    <text>加载中</text>
  </view>
</template>

<script setup>
import { onLoad } from '@dcloudio/uni-app';
import { ref } from 'vue';
import { useScienceStore } from '@/store/science';
import { SCIENCE_CATEGORY_LABEL } from '@/constants/enum';
import { createReport } from '@/api/report';
import ReportModal from '@/components/report-modal.vue';

const store = useScienceStore();
const favorited = ref(false);
const showReport = ref(false);

onLoad((query) => {
  const id = query.id || '';
  if (id) {
    const favs = uni.getStorageSync('mock_db_favorites') || [];
    favorited.value = favs.some((f) => f.targetId === id && f.targetType === 'science');
    store.fetchDetail(id);
  }
});

function onFavorite() {
  const id = store.detail?._id;
  if (!id) return;
  const favs = uni.getStorageSync('mock_db_favorites') || [];
  const idx = favs.findIndex((f) => f.targetId === id && f.targetType === 'science');
  if (idx >= 0) {
    favs.splice(idx, 1);
    favorited.value = false;
    uni.$u.toast('已取消收藏');
  } else {
    favs.push({ targetId: id, targetType: 'science', createdAt: Date.now() });
    favorited.value = true;
    uni.$u.toast('已收藏');
  }
  uni.setStorageSync('mock_db_favorites', favs);
}

function onReport(payload) {
  createReport(payload).then((res) => {
    showReport.value = false;
    uni.$u.toast(res.code === 0 ? '举报已提交，平台将复核' : res.msg);
  });
}

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
</script>

<style scoped lang="scss">
.detail {
  min-height: 100vh;
  background: #f8f6f3;
  padding-bottom: 140rpx;
  .cover { width: 100%; display: block; }
  .card {
    background: #fff;
    margin: 16rpx;
    border-radius: 16rpx;
    padding: 24rpx;
  }
  .title { font-size: 36rpx; font-weight: 700; color: #303133; line-height: 1.4; }
  .meta { margin-top: 12rpx; font-size: 24rpx; color: #909399; display: flex; align-items: center; gap: 8rpx; }
  .sep { color: #dcdfe6; }
  .summary { margin-top: 16rpx; font-size: 26rpx; color: #606266; line-height: 1.6; }
  .tags { margin-top: 16rpx; display: flex; flex-wrap: wrap; gap: 8rpx; }
  .author { display: flex; align-items: center; gap: 16rpx; .author-info { display: flex; flex-direction: column; } .name { font-size: 28rpx; color: #303133; } .sub { font-size: 22rpx; color: #909399; } }
  .content :deep(p) { font-size: 28rpx; line-height: 1.7; color: #303133; margin-bottom: 16rpx; }
  .content :deep(img) { max-width: 100%; border-radius: 12rpx; margin: 12rpx 0; }
  .footer {
    position: fixed;
    left: 0; right: 0; bottom: 0;
    display: flex; align-items: center; gap: 16rpx;
    padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
    background: #fff;
    box-shadow: 0 -2rpx 12rpx rgba(0,0,0,0.05);
    .fav { display: flex; flex-direction: column; align-items: center; min-width: 100rpx; font-size: 22rpx; color: #909399; }
  }
  .empty { padding: 120rpx; text-align: center; color: #909399; display: flex; flex-direction: column; gap: 16rpx; align-items: center; }
}
</style>
