<template>
  <view class="app-page mine">
    <desktop-nav active="mine" />

    <!-- 用户信息卡 -->
    <view class="hero" @click="goProfile">
      <view class="prow">
        <view class="pavatar">
          <image v-if="userStore.avatar" class="pavatar-img" :src="userStore.avatar" mode="aspectFill" />
          <text v-else>🐱</text>
        </view>
        <view class="pinfo">
          <view class="pname">{{ userStore.nickname || '未登录' }}</view>
          <view class="psub">{{ userStore.mobileBound ? '已绑定手机号 · 已实名' : '未绑定手机号' }}</view>
        </view>
        <text class="pchev">›</text>
      </view>

      <view class="stats">
        <view class="stat" @click.stop="goMyPosts">
          <text class="num">{{ postCount }}</text>
          <text class="lab">我的发布</text>
        </view>
        <view class="stat" @click.stop="goFavorites">
          <text class="num">{{ favCount }}</text>
          <text class="lab">我的收藏</text>
        </view>
        <view class="stat">
          <text class="num">{{ adoptCount }}</text>
          <text class="lab">已领养</text>
        </view>
      </view>
    </view>

    <!-- 功能列表 -->
    <view class="card menu">
      <view class="lrow" @click="goMyPosts">
        <view class="avatar">📝</view>
        <view class="ltxt">
          <view class="ltitle">我的发布</view>
          <view class="lsub">领养帖与经验贴</view>
        </view>
        <text class="chev">›</text>
      </view>
      <view class="lrow" @click="goFavorites">
        <view class="avatar warnbg">⭐</view>
        <view class="ltxt">
          <view class="ltitle">我的收藏</view>
          <view class="lsub">收藏的科普与宠物</view>
        </view>
        <text class="chev">›</text>
      </view>
      <view class="lrow" @click="goProfile">
        <view class="avatar okbg">👤</view>
        <view class="ltxt">
          <view class="ltitle">编辑资料</view>
          <view class="lsub">头像 / 昵称 / 年龄信息</view>
        </view>
        <text class="chev">›</text>
      </view>
    </view>

    <view class="card menu mt12">
      <view class="lrow" @click="goSettings">
        <view class="avatar graybg">🔔</view>
        <view class="ltxt">
          <view class="ltitle">消息与隐私设置</view>
        </view>
        <text class="chev">›</text>
      </view>
      <view class="lrow" @click="goAbout">
        <view class="avatar graybg">ℹ️</view>
        <view class="ltxt">
          <view class="ltitle">关于平台</view>
          <view class="lsub">版本 1.0.0 · 用户协议与隐私政策</view>
        </view>
        <text class="chev">›</text>
      </view>
    </view>

    <view v-if="userStore.isLogin" class="btn ghost block logout" @click="logout">退出登录</view>
    <view v-else class="btn block login-btn" @click="goLogin">登录 / 注册</view>
  </view>
</template>

<script setup>
import { onShow } from '@dcloudio/uni-app';
import { ref } from 'vue';
import { useUserStore } from '@/store/user';
import { usePostStore } from '@/store/post';
import { useConversationStore } from '@/store/conversation';
import DesktopNav from '@/components/desktop-nav.vue';

const userStore = useUserStore();
const postStore = usePostStore();
const convStore = useConversationStore();
const postCount = ref(0);
const favCount = ref(0);
const adoptCount = ref(0);

function goProfile() {
  uni.navigateTo({ url: '/pages/mine/profile' });
}
function goMyPosts() {
  uni.navigateTo({ url: '/pages/mine/myposts' });
}
function goFavorites() {
  uni.navigateTo({ url: '/pages/mine/favorites' });
}
function goSettings() {
  uni.navigateTo({ url: '/pages/mine/settings' });
}
function goAbout() {
  uni.navigateTo({ url: '/pages/mine/about' });
}
function goLogin() {
  uni.navigateTo({ url: '/pages/login/index' });
}
function logout() {
  uni.showModal({
    title: '确认退出？',
    success: (r) => {
      if (r.confirm) {
        userStore.logout();
        resetCounts();
      }
    },
  });
}
function resetCounts() {
  postCount.value = 0;
  favCount.value = 0;
  adoptCount.value = 0;
}

onShow(() => {
  if (!userStore.isLogin) {
    userStore.initFromStorage();
  }
  if (userStore.isLogin) {
    postStore.fetchMyPosts().then(() => (postCount.value = postStore.myPosts.length));
    postStore.fetchMyFavorites().then(() => (favCount.value = postStore.myFavorites.length));
    // 已领养 = 我作为领养方、会话已被接受的记录数（而非「我发布的帖子中被领养」）
    convStore.fetchList().then(() => {
      const myId = userStore.user?._id;
      adoptCount.value = convStore.list.filter((c) => c.adopterId === myId && c.status === 'accepted').length;
    });
  }
});
</script>

<style scoped lang="scss">
.mine {
  padding: 24rpx 32rpx 60rpx;
}
.hero {
  border-radius: 22rpx;
  padding: 32rpx 28rpx 8rpx;
  color: #fff;
  background: linear-gradient(135deg, #e4572e 0%, #d9502b 45%, #24504d 130%);
  box-shadow: 0 28rpx 60rpx rgba(200, 74, 40, 0.26);
  .prow {
    display: flex;
    align-items: center;
    gap: 24rpx;
  }
  .pavatar {
    width: 108rpx;
    height: 108rpx;
    border-radius: 36rpx;
    background: rgba(255, 255, 255, 0.22);
    display: grid;
    place-items: center;
    font-size: 48rpx;
    overflow: hidden;
    flex: 0 0 auto;
    .pavatar-img {
      width: 100%;
      height: 100%;
    }
  }
  .pinfo {
    flex: 1;
    min-width: 0;
  }
  .pname {
    font-size: 34rpx;
    font-weight: 800;
    color: #fff;
  }
  .psub {
    margin-top: 6rpx;
    font-size: 22rpx;
    color: rgba(255, 255, 255, 0.86);
  }
  .pchev {
    font-size: 34rpx;
    opacity: 0.8;
  }
  .stats {
    display: flex;
    margin-top: 28rpx;
    padding-top: 24rpx;
    border-top: 1rpx solid rgba(255, 255, 255, 0.2);
    .stat {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6rpx;
      padding-bottom: 22rpx;
      .num {
        font-size: 36rpx;
        font-weight: 800;
        color: #fff;
      }
      .lab {
        font-size: 21rpx;
        color: rgba(255, 255, 255, 0.82);
      }
    }
  }
}
.menu {
  margin-top: 24rpx;
  padding: 0 28rpx;
  .lrow {
    gap: 22rpx;
  }
  .avatar {
    width: 76rpx;
    height: 76rpx;
    border-radius: 24rpx;
    font-size: 30rpx;
    &.warnbg {
      background: #fdf4e5;
    }
    &.okbg {
      background: #e9f7f1;
    }
    &.graybg {
      background: #eff1f4;
    }
  }
  .ltxt {
    flex: 1;
    min-width: 0;
  }
  .ltitle {
    font-size: 27rpx;
    font-weight: 600;
    color: #1e2226;
  }
  .lsub {
    margin-top: 4rpx;
    font-size: 21rpx;
    color: #8a9099;
  }
}
.mt12 {
  margin-top: 24rpx;
}
.logout {
  margin-top: 40rpx;
  color: #d64545;
}
.login-btn {
  margin-top: 40rpx;
}

@media (min-width: 1024px) {
  .mine {
    max-width: 860px;
    margin: 0 auto;
    padding: 24px 0 64px;
  }
  .hero {
    border-radius: 20px;
    padding: 28px 24px 6px;
  }
  .pavatar {
    width: 58px;
    height: 58px;
    border-radius: 18px;
    font-size: 24px;
  }
  .pname {
    font-size: 18px;
  }
  .stats .stat .num {
    font-size: 19px;
  }
  .menu .ltitle {
    font-size: 14px;
  }
  .menu .lsub {
    font-size: 12px;
  }
}
</style>
