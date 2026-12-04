<template>
  <view class="appeal-page">
    <view class="tip">
      <u-icon name="info-circle" color="#E4572E" size="32" />
      <text>如您的内容被 AI 误判拦截，可在此发起申诉，运营将在 24h 内复核。</text>
    </view>

    <view class="form-card">
      <view class="field">
        <text class="label">关联帖子 ID（选填）</text>
        <u-input v-model="form.postId" placeholder="若涉及具体帖子请填写" />
      </view>
      <view class="field">
        <text class="label">申诉原因 <text class="required">*</text></text>
        <u-textarea v-model="form.reason" placeholder="例如：AI 误判、内容合规等" height="80" />
      </view>
      <view class="field">
        <text class="label">详细说明 <text class="required">*</text></text>
        <u-textarea
          v-model="form.detail"
          placeholder="请详细描述申诉理由，并提供能支撑申诉的证据"
          height="240"
        />
      </view>
    </view>

    <u-button type="primary" text="提交申诉" @click="onSubmit" :loading="submitting" />
  </view>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { createAppeal } from '@/api/appeal';

const form = reactive({ postId: '', reason: '', detail: '' });
const submitting = ref(false);

async function onSubmit() {
  if (!form.reason.trim()) return uni.$u.toast('请填写申诉原因');
  if (!form.detail.trim()) return uni.$u.toast('请填写详细说明');
  submitting.value = true;
  try {
    const res = await createAppeal({
      postId: form.postId.trim(),
      reason: form.reason.trim(),
      detail: form.detail.trim(),
    });
    if (res.code === 0) {
      uni.showModal({ title: '申诉已提交', content: '平台将在 24h 内复核，结果将通过消息通知您', showCancel: false, success: () => uni.navigateBack() });
    } else {
      uni.$u.toast(res.msg);
    }
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped lang="scss">
.appeal-page {
  min-height: 100vh;
  background: #f8f6f3;
  padding: 24rpx;
  .tip {
    display: flex;
    align-items: flex-start;
    gap: 12rpx;
    padding: 20rpx 24rpx;
    background: #FDEFE9;
    border-radius: 12rpx;
    color: #606266;
    font-size: 24rpx;
    line-height: 1.6;
  }
  .form-card {
    background: #fff;
    border-radius: 16rpx;
    padding: 24rpx;
    margin: 20rpx 0;
  }
  .field {
    padding: 16rpx 0;
    border-bottom: 1rpx solid #f2f6fc;
    &:last-child { border-bottom: none; }
    .label { display: block; font-size: 26rpx; color: #606266; margin-bottom: 12rpx; }
    .required { color: #f56c6c; }
  }
  :deep(.u-button) { margin-top: 24rpx; }
}
</style>
