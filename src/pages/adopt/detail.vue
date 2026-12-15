<template>
  <view class="detail" v-if="postStore.detail">
    <!-- 主图 -->
    <view class="hero">
      <u-swiper
        v-if="photos.length"
        :list="photos"
        height="500rpx"
        radius="0"
        :autoplay="false"
        indicator
        indicator-mode="line"
      />
      <view v-else class="hero-empty">
        <image class="hero-ph" :src="PLACEHOLDER_COVER" mode="aspectFill" />
      </view>
      <view class="float-actions">
        <view class="icon-btn" @click="showReport = true">
          <u-icon name="more-dot-fill" size="20" color="#1E2226" />
        </view>
      </view>
    </view>

    <view class="content">
      <view class="title-row">
        <view class="title-block">
          <view class="h1">{{ post.breed }}</view>
          <view class="meta title-meta">{{ ageText }} · {{ genderLabel }} · {{ locationText }}</view>
        </view>
        <text class="tag status-tag" :class="statusClass">{{ statusLabel }}</text>
      </view>

      <!-- 基本信息 -->
      <view class="card info-card">
        <view class="lrow">
          <text class="k">品种</text>
          <text class="v">{{ post.breed }}</text>
        </view>
        <view class="lrow">
          <text class="k">健康状况</text>
          <view class="v tags">
            <text v-for="h in healthList" :key="h" class="tag ok">{{ h }}</text>
          </view>
        </view>
        <view class="lrow">
          <text class="k">性格</text>
          <text class="v">{{ post.personality || '未填写' }}</text>
        </view>
        <view class="lrow">
          <text class="k">送养原因</text>
          <text class="v">{{ post.reason || '未填写' }}</text>
        </view>
      </view>

      <!-- 送养人 -->
      <view v-if="post.author" class="card author">
        <view class="avatar">🐱</view>
        <view class="author-info">
          <view class="name">{{ post.author.nickname }}</view>
          <view class="sub">已实名认证 · 送养人</view>
        </view>
        <view class="btn ghost sm" @click="onAdopt">联系</view>
      </view>
    </view>

    <!-- 底部操作栏 -->
    <view class="footer">
      <view class="fav" @click="onFavorite">
        <u-icon
          :name="favorited ? 'heart-fill' : 'heart'"
          :color="favorited ? '#E4572E' : '#8A9099'"
          size="22"
        />
        <text class="fav-text">{{ favorited ? '已收藏' : '收藏' }}</text>
      </view>

      <!-- 发帖人：状态管理 -->
      <view v-if="isAuthor" class="author-actions">
        <view
          v-if="post.status === 'adoptable'"
          class="btn ghost sm"
          @click="onChangeStatus('taken_down')"
        >撤下</view>
        <view
          v-if="post.status === 'taken_down'"
          class="btn sm"
          @click="onChangeStatus('adoptable')"
        >重新上架</view>
        <view
          v-if="post.status === 'adoptable'"
          class="btn soft sm"
          @click="onChangeStatus('reserved')"
        >标记已预定</view>
      </view>

      <!-- 领养人：发起领养 -->
      <view
        v-else
        class="btn block adopt-btn"
        :class="{ disabled: post.status !== 'adoptable' }"
        @click="onAdopt"
      >我要领养</view>
    </view>

    <report-modal
      :show="showReport"
      target-type="post"
      :target-id="post._id"
      @submit="onReport"
      @close="showReport = false"
    />
  </view>
</template>

<script setup>
import { onLoad } from '@dcloudio/uni-app';
import { computed, ref } from 'vue';
import { usePostStore } from '@/store/post';
import { useUserStore } from '@/store/user';
import { createReport } from '@/api/report';
import { createConversation } from '@/api/conversation';
import ReportModal from '@/components/report-modal.vue';
import {
  POST_STATUS_LABEL,
  GENDER_LABEL,
  HEALTH_STATUS,
  HEALTH_STATUS_LABEL,
} from '@/constants/enum';
import { PLACEHOLDER_COVER } from '@/constants/appInfo';
import { formatAge, formatLocation } from '@/utils/format';

const postStore = usePostStore();
const userStore = useUserStore();
const postId = ref('');
const favorited = ref(false);
const showReport = ref(false);

const post = computed(() => postStore.detail || {});
const photos = computed(() => (post.value.photos || []).map((p) => ({ url: p })));
const statusLabel = computed(() => POST_STATUS_LABEL[post.value.status] || post.value.status);
const statusClass = computed(() => {
  const map = {
    adoptable: 'ok',
    reserved: 'teal',
    pending: 'warn',
    adopted: '',
    taken_down: 'bad',
  };
  return map[post.value.status] || '';
});
const genderLabel = computed(() => GENDER_LABEL[post.value.gender] || '');
const ageText = computed(() => formatAge(post.value.age));
const locationText = computed(() => formatLocation(post.value.location));
const healthList = computed(() => {
  const status = post.value.healthStatus || [];
  const labels = status.map((h) => HEALTH_STATUS_LABEL[h]).filter(Boolean);
  if (!status.includes(HEALTH_STATUS.VACCINATED)) labels.push('未接种疫苗');
  if (!status.includes(HEALTH_STATUS.NEUTERED)) labels.push('未绝育');
  return labels;
});
const isAuthor = computed(() => userStore.user && post.value.authorId === userStore.user._id);

onLoad((query) => {
  postId.value = query.id || '';
  const favs = uni.getStorageSync('mock_db_favorites') || [];
  favorited.value = favs.some((f) => f.targetId === postId.value);
  postStore.fetchDetail(postId.value);
});

function onFavorite() {
  if (!userStore.isLogin) return toLogin();
  postStore.favorite(postId.value).then((res) => {
    if (res.code === 0) {
      favorited.value = res.data.favorited;
      uni.$u.toast(favorited.value ? '已收藏' : '已取消收藏');
    } else {
      uni.$u.toast(res.msg);
    }
  });
}

function onAdopt() {
  if (!userStore.isLogin) return toLogin();
  if (post.value.status !== 'adoptable') return uni.$u.toast('该宠物暂不可申请领养');
  uni.showLoading({ title: '创建会话中' });
  createConversation(postId.value).then((res) => {
    uni.hideLoading();
    if (res.code === 0) {
      uni.navigateTo({ url: `/pages/message/chat?id=${res.data.conversationId}` });
    } else {
      uni.$u.toast(res.msg);
    }
  });
}

function onChangeStatus(status) {
  postStore.changeStatus(postId.value, status).then((res) => {
    if (res.code === 0) {
      uni.$u.toast('状态已更新');
      postStore.fetchDetail(postId.value);
    } else {
      uni.$u.toast(res.msg);
    }
  });
}

function onReport(payload) {
  createReport(payload).then((res) => {
    showReport.value = false;
    uni.$u.toast(res.code === 0 ? '举报已提交，平台将复核' : res.msg);
  });
}

function toLogin() {
  uni.navigateTo({ url: '/pages/login/index' });
}
</script>

<style scoped lang="scss">
.detail {
  min-height: 100vh;
  background: #f8f6f3;
  padding-bottom: calc(160rpx + env(safe-area-inset-bottom));
  .hero {
    position: relative;
    background: #f4efe9;
    border-radius: 0 0 44rpx 44rpx;
    overflow: hidden;
    .hero-empty {
      height: 500rpx;
      .hero-ph {
        width: 100%;
        height: 100%;
      }
    }
    .float-actions {
      position: absolute;
      top: 24rpx;
      right: 28rpx;
      display: flex;
      gap: 16rpx;
      z-index: 5;
      .icon-btn {
        width: 64rpx;
        height: 64rpx;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.92);
        display: grid;
        place-items: center;
        box-shadow: 0 4rpx 14rpx rgba(30, 34, 38, 0.12);
      }
    }
  }
  .content {
    padding: 28rpx 32rpx 0;
  }
  .title-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20rpx;
  }
  .title-block {
    min-width: 0;
  }
  .h1 {
    font-size: 40rpx;
  }
  .title-meta {
    margin-top: 10rpx;
  }
  .status-tag {
    flex: 0 0 auto;
    padding: 10rpx 20rpx;
    font-size: 22rpx;
  }
  .info-card {
    margin-top: 28rpx;
    padding: 0 28rpx;
  }
  .lrow {
    align-items: flex-start;
    .k {
      width: 140rpx;
      flex: 0 0 140rpx;
      font-size: 23rpx;
      color: #8a9099;
      padding-top: 2rpx;
    }
    .v {
      flex: 1;
      font-size: 25rpx;
      line-height: 1.6;
      color: #1e2226;
      font-weight: 500;
      word-break: break-word;
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 10rpx;
    }
  }
  .author {
    margin-top: 24rpx;
    padding: 26rpx 28rpx;
    display: flex;
    align-items: center;
    gap: 22rpx;
    .author-info {
      flex: 1;
      min-width: 0;
      .name {
        font-size: 27rpx;
        font-weight: 700;
        color: #1e2226;
      }
      .sub {
        margin-top: 6rpx;
        font-size: 21rpx;
        color: #8a9099;
      }
    }
  }
  .footer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: 20rpx;
    padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom));
    background: #fff;
    border-top: 1rpx solid #ede8e2;
    z-index: 30;
    .fav {
      width: 96rpx;
      flex: 0 0 96rpx;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4rpx;
      .fav-text {
        font-size: 20rpx;
        color: #8a9099;
      }
    }
    .adopt-btn {
      flex: 1;
    }
    .author-actions {
      flex: 1;
      display: flex;
      gap: 16rpx;
      justify-content: flex-end;
    }
  }
}

@media (min-width: 1024px) {
  .detail {
    max-width: 860px;
    margin: 0 auto;
    padding: 0 0 120px;
  }
  .hero {
    margin-top: 24px;
    border-radius: 22px;
  }
  .content {
    padding: 24px 0 0;
  }
  .footer {
    left: 50%;
    transform: translateX(-50%);
    width: 860px;
    border-radius: 16px 16px 0 0;
    padding: 12px 0;
  }
}
</style>
