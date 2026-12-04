<template>
  <view class="science-card" @click="onClick">
    <view class="cover">
      <image class="cover-img" :src="post.cover || PLACEHOLDER_COVER" mode="aspectFill" lazy-load />
    </view>
    <view class="info">
      <view class="title">{{ post.title || '未命名科普' }}</view>
      <view class="ptags">
        <text class="tag" :class="catClass">{{ categoryLabel }}</text>
        <text v-for="t in tags" :key="t" class="tag">{{ t }}</text>
      </view>
      <view class="meta">{{ authorName }} · {{ post.views || 0 }} 浏览</view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue';
import { SCIENCE_CATEGORY, SCIENCE_CATEGORY_LABEL } from '@/constants/enum';
import { PLACEHOLDER_COVER } from '@/constants/appInfo';

const props = defineProps({
  post: { type: Object, required: true },
});
const emit = defineEmits(['click', 'tag']);

const categoryLabel = computed(
  () => SCIENCE_CATEGORY_LABEL[props.post.category] || props.post.category || '科普'
);
const catClass = computed(() => {
  const map = {
    [SCIENCE_CATEGORY.FEEDING]: 'brand',
    [SCIENCE_CATEGORY.HEALTH]: 'ok',
    [SCIENCE_CATEGORY.BEHAVIOR]: 'teal',
    [SCIENCE_CATEGORY.ADOPTION]: 'warn',
  };
  return map[props.post.category] || '';
});
const tags = computed(() =>
  (props.post.tags || []).filter((t) => t !== categoryLabel.value).slice(0, 2)
);
const authorName = computed(() => {
  const a = props.post.author;
  return (a && a.nickname) || '爱心救助站';
});

function onClick() {
  emit('click', props.post);
}
</script>

<style scoped lang="scss">
.science-card {
  display: flex;
  align-items: stretch;
  gap: 24rpx;
  padding: 20rpx;
  background: #fff;
  border: 1rpx solid #ede8e2;
  border-radius: 16rpx;
  box-shadow: 0 2rpx 4rpx rgba(30, 34, 38, 0.04), 0 8rpx 24rpx rgba(30, 34, 38, 0.05);
  &:active {
    transform: scale(0.99);
  }
  .cover {
    width: 176rpx;
    height: 176rpx;
    flex: 0 0 176rpx;
    border-radius: 12rpx;
    overflow: hidden;
    background: #f4efe9;
    .cover-img {
      width: 100%;
      height: 100%;
    }
  }
  .info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .title {
    font-size: 27rpx;
    font-weight: 700;
    line-height: 1.45;
    color: #1e2226;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .ptags {
    display: flex;
    flex-wrap: wrap;
    gap: 8rpx;
    margin-top: 12rpx;
  }
  .meta {
    margin-top: auto;
    padding-top: 10rpx;
    font-size: 21rpx;
    color: #8a9099;
  }
}
</style>
