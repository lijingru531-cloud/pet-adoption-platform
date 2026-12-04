<template>
  <view class="post-card" @click="onClick">
    <view class="cover">
      <image class="cover-img" :src="cover" mode="aspectFill" lazy-load />
      <view v-if="showStatus" class="status" :class="`st-${post.status}`">{{ statusLabel }}</view>
    </view>
    <view class="pbody">
      <view class="ptitle">{{ post.breed || '未知品种' }}</view>
      <view class="pmeta">{{ metaText }}</view>
      <view v-if="tags.length" class="ptags">
        <text v-for="t in tags" :key="t" class="tag ok">{{ t }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue';
import { POST_STATUS_LABEL, GENDER_LABEL, HEALTH_STATUS_LABEL } from '@/constants/enum';
import { PLACEHOLDER_COVER } from '@/constants/appInfo';
import { formatAge, formatLocation, firstPhoto } from '@/utils/format';

const props = defineProps({
  post: { type: Object, required: true },
});
const emit = defineEmits(['click']);

const cover = computed(() => firstPhoto(props.post.photos) || PLACEHOLDER_COVER);
const statusLabel = computed(() => POST_STATUS_LABEL[props.post.status] || props.post.status);
const showStatus = computed(() => !!props.post.status && props.post.status !== 'adoptable');
const genderLabel = computed(() => GENDER_LABEL[props.post.gender] || '');
const metaText = computed(() =>
  [formatAge(props.post.age), genderLabel.value, formatLocation(props.post.location)]
    .filter(Boolean)
    .join(' · ')
);
const tags = computed(() => {
  const health = (props.post.healthStatus || [])
    .map((k) => HEALTH_STATUS_LABEL[k])
    .filter(Boolean)
    .slice(0, 2);
  if (health.length) return health;
  return (props.post.aiTags || []).slice(0, 2);
});

function onClick() {
  emit('click', props.post);
}
</script>

<style scoped lang="scss">
.post-card {
  position: relative;
  background: #fff;
  border-radius: 16rpx;
  border: 1rpx solid #ede8e2;
  overflow: hidden;
  box-shadow: 0 2rpx 4rpx rgba(30, 34, 38, 0.04), 0 8rpx 24rpx rgba(30, 34, 38, 0.05);
  transition: transform 0.16s ease;
  &:active {
    transform: scale(0.985);
  }
  .cover {
    position: relative;
    width: 100%;
    padding-top: 100%;
    background: #f4efe9;
    .cover-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .status {
      position: absolute;
      top: 12rpx;
      left: 12rpx;
      padding: 6rpx 14rpx;
      border-radius: 999rpx;
      font-size: 20rpx;
      color: #fff;
      background: rgba(30, 34, 38, 0.55);
      backdrop-filter: blur(4px);
      &.st-pending {
        background: rgba(232, 163, 61, 0.92);
      }
      &.st-reserved {
        background: rgba(36, 80, 77, 0.9);
      }
      &.st-adopted {
        background: rgba(138, 144, 153, 0.9);
      }
      &.st-taken_down {
        background: rgba(214, 69, 69, 0.9);
      }
    }
  }
  .pbody {
    padding: 18rpx 20rpx 22rpx;
  }
  .ptitle {
    font-size: 27rpx;
    font-weight: 700;
    line-height: 1.35;
    color: #1e2226;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .pmeta {
    margin-top: 6rpx;
    font-size: 21rpx;
    color: #8a9099;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .ptags {
    display: flex;
    flex-wrap: wrap;
    gap: 8rpx;
    margin-top: 14rpx;
  }
}
</style>
