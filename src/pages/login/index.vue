<template>
  <view class="login">
    <!-- 已登录提示（避免已登录用户重复进入登录页） -->
    <view v-if="alreadyIn" class="already">
      <u-icon name="checkmark-circle-fill" color="#2E9E7E" size="48" />
      <text class="already-text">您已登录，正在跳转…</text>
    </view>

    <template v-else>
      <view class="logo">
        <u-icon name="heart-fill" color="#E4572E" size="80" />
        <text class="app-name">幸运锦鲤 · 宠物领养与互助</text>
        <text class="slogan">负责任领养，从一次相遇开始</text>
      </view>

      <!-- ============ 新用户：绑定手机号 ============ -->
      <view v-if="needBind" class="panel">
        <text class="panel-title">绑定手机号</text>
        <text class="panel-desc">为保障领养双方安全，绑定手机号后才能发布与沟通</text>

        <!-- #ifdef MP-WEIXIN -->
        <button class="mp-phone-btn" open-type="getPhoneNumber" @getphonenumber="onGetPhoneNumber">
          微信手机号一键绑定
        </button>
        <!-- #endif -->

        <u-input
          v-model="mobile"
          placeholder="请输入手机号"
          type="number"
          border="bottom"
          class="mb"
        />
        <view class="code-row">
          <u-input
            v-model="smsCode"
            placeholder="请输入验证码（演示：000000）"
            border="bottom"
            class="code-input"
          />
          <u-button
            size="mini"
            :text="codeBtnText"
            :disabled="counting || !canSendCode"
            :loading="sendLoading"
            @click="sendCode"
          />
        </view>
        <u-button
          type="primary"
          text="绑定并进入"
          :loading="binding"
          :disabled="!canBind"
          @click="onBindMobile"
        />
        <text class="skip" @click="finishLogin">暂不绑定，先逛逛</text>
      </view>

      <!-- ============ 未登录：微信一键登录 ============ -->
      <view v-else class="main">
        <view class="login-card">
          <view class="agree-row" @click="agreed = !agreed">
            <view class="checkbox" :class="{ on: agreed }">
              <u-icon v-if="agreed" name="checkmark" color="#ffffff" size="22" />
            </view>
            <text class="agree-text">
              我已阅读并同意
              <text class="link" @click.stop="showPrivacy('user')">《用户协议》</text>
              和
              <text class="link" @click.stop="showPrivacy('privacy')">《隐私政策》</text>
            </text>
          </view>

          <u-button
            type="primary"
            text="微信一键登录"
            :loading="wechatLoading"
            :disabled="submitting"
            :custom-style="{ background: '#07C160', borderColor: '#07C160' }"
            @click="startWechatLogin"
          />
          <text class="desc">使用微信账号快速登录，自动获取昵称和头像</text>
        </view>
      </view>
    </template>

    <!-- ============ H5 / APP：模拟微信授权弹窗 ============ -->
    <u-modal
      :show="authPopup.show"
      title="微信授权"
      :show-cancel-button="false"
      confirm-text="允许"
      @confirm="onAuthConfirm"
    >
      <view class="auth-content">
        <u-avatar :src="authPopup.avatar" size="80" />
        <text class="auth-nickname">{{ authPopup.nickname }}</text>
        <text class="auth-tip">幸运锦鲤申请获取以上信息</text>
        <text class="auth-desc">用于创建您的领养互助账号</text>
      </view>
    </u-modal>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue';
import { onLoad, onUnload } from '@dcloudio/uni-app';
import { useUserStore } from '@/store/user';
import { getWechatLoginCode, getCurrentPlatform } from '@/utils/auth';
import {
  validateMobile,
  validateSmsCode,
  validateAgreement,
  VALIDATION_MESSAGE,
} from '@/utils/validator';
import {
  redirectAfterLogin,
  setLoginRedirect,
} from '@/utils/login-guard';

const userStore = useUserStore();

// ============ 页面状态 ============
const agreed = ref(false);
const submitting = ref(false);
const alreadyIn = ref(false);
const needBind = ref(false);

// ============ 微信登录 ============
const wechatLoading = ref(false);
const authPopup = ref({ show: false, nickname: '', avatar: '' });

// ============ 手机号绑定 ============
const binding = ref(false);
const mobile = ref('');
const smsCode = ref('');
const counting = ref(false);
const countdown = ref(60);
const sendLoading = ref(false);

let countdownTimer = null;
let redirectTarget = '';

const canSendCode = computed(() => /^1[3-9]\d{9}$/.test(mobile.value.trim()));
const canBind = computed(() => canSendCode.value && !binding.value);
const codeBtnText = computed(() => (counting.value ? `${countdown.value}s` : '获取验证码'));

const MOCK_WECHAT_USERS = [
  { nickname: '爱猫人士', avatar: '' },
  { nickname: '铲屎官小李', avatar: '' },
  { nickname: '汪汪队长', avatar: '' },
  { nickname: '萌宠达人', avatar: '' },
  { nickname: '动物救助者', avatar: '' },
];

function toast(title) {
  uni.showToast({ title: title || '操作失败', icon: 'none' });
}

function pickMockWechatUser() {
  return MOCK_WECHAT_USERS[Math.floor(Math.random() * MOCK_WECHAT_USERS.length)];
}

// ============ 生命周期 ============
onLoad((options = {}) => {
  // 支持分享 / 深链带入 redirect 参数
  if (options.redirect) {
    try {
      redirectTarget = decodeURIComponent(options.redirect);
    } catch (e) {
      redirectTarget = options.redirect;
    }
    setLoginRedirect(redirectTarget);
  }
  const forceMode = options.force === '1';

  if (!userStore.isLogin) userStore.initFromStorage();
  // 已登录用户访问登录页：提示并回到来源页（force=1 时允许切换账号）
  if (userStore.isLogin && !forceMode) {
    alreadyIn.value = true;
    toast('您已登录');
    setTimeout(() => redirectAfterLogin(redirectTarget), 400);
  }
});

onUnload(() => {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
});

// ============ 协议 & 隐私 ============
function checkAgreement() {
  const err = validateAgreement(agreed.value);
  if (err) {
    toast(err);
    return false;
  }
  return true;
}

function showPrivacy(which) {
  uni.showModal({
    title: which === 'user' ? '用户协议' : '隐私政策',
    content:
      '（演示）本平台仅用于宠物领养互助，禁止任何形式的买卖与违规交易。用户需保证发布信息真实，并遵守平台公约与相关法律法规。',
    showCancel: false,
    confirmText: '我知道了',
  });
}

// ============ 微信一键登录 ============
async function startWechatLogin() {
  if (submitting.value) return;
  if (!checkAgreement()) return;

  submitting.value = true;
  wechatLoading.value = true;
  try {
    const platform = getCurrentPlatform();
    const code = await getWechatLoginCode();

    if (platform === 'MP') {
      // 小程序：code 为空说明用户取消 / 授权失败
      if (!code) {
        toast('微信授权已取消');
        return;
      }
      await doLogin({ platform, code });
      return;
    }

    // H5 / APP：弹出模拟授权确认
    const u = pickMockWechatUser();
    authPopup.value = { show: true, nickname: u.nickname, avatar: u.avatar };
  } catch (e) {
    toast((e && e.msg) || '登录失败，请稍后重试');
  } finally {
    submitting.value = false;
    wechatLoading.value = false;
  }
}

async function onAuthConfirm() {
  authPopup.value.show = false;
  if (submitting.value) return;

  submitting.value = true;
  wechatLoading.value = true;
  try {
    const platform = getCurrentPlatform();
    await doLogin({
      platform,
      code: `mock_${platform}_${Date.now()}`,
      userInfo: { nickName: authPopup.value.nickname, avatarUrl: authPopup.value.avatar },
    });
  } catch (e) {
    toast((e && e.msg) || '登录失败，请稍后重试');
  } finally {
    submitting.value = false;
    wechatLoading.value = false;
  }
}

/** 统一登录处理：新用户需绑定手机号 */
async function doLogin({ platform, code, userInfo = {} }) {
  const res = await userStore.login({ platform, code, userInfo });
  if (res.code !== 0) {
    toast(res.msg || '登录失败，请重试');
    return res;
  }
  if (res.data && res.data.needBindMobile) {
    needBind.value = true;
    toast('登录成功，请绑定手机号');
  } else {
    finishLogin();
  }
  return res;
}

// ============ 手机号绑定 ============
/** 小程序一键获取手机号（真实环境需将 detail.code 提交后端解密） */
async function onGetPhoneNumber(e) {
  const detail = (e && e.detail) || {};
  if (!detail.errMsg || detail.errMsg.indexOf('ok') === -1) {
    toast('已取消手机号授权，可手动输入手机号');
    return;
  }
  if (binding.value) return;

  binding.value = true;
  try {
    const phone = detail.phoneNumber || demoPhone();
    const res = await userStore.bindMobile({
      mobile: phone,
      smsCode: '000000',
      phoneCode: detail.code || '',
    });
    if (res.code === 0) finishLogin();
    else toast(res.msg || '绑定失败');
  } catch (e) {
    toast((e && e.msg) || '绑定失败，请重试');
  } finally {
    binding.value = false;
  }
}

/** 演示用：生成稳定的本地手机号（Mock 模式） */
function demoPhone() {
  try {
    let seed = uni.getStorageSync('mock_device_seed');
    if (!seed) {
      seed = String(Date.now()).slice(-8);
      uni.setStorageSync('mock_device_seed', seed);
    }
    return `138${String(seed).padStart(8, '0').slice(-8)}`;
  } catch (e) {
    return '13800000000';
  }
}

async function onBindMobile() {
  if (binding.value) return;
  const mErr = validateMobile(mobile.value);
  if (mErr) return toast(mErr);
  const cErr = validateSmsCode(smsCode.value);
  if (cErr) return toast(cErr);

  binding.value = true;
  try {
    const res = await userStore.bindMobile({
      mobile: mobile.value.trim(),
      smsCode: smsCode.value.trim(),
    });
    if (res.code === 0) finishLogin();
    else toast(res.msg || '绑定失败');
  } catch (e) {
    toast((e && e.msg) || '绑定失败，请重试');
  } finally {
    binding.value = false;
  }
}

// ============ 验证码 ============
function sendCode() {
  if (counting.value || sendLoading.value) return;
  const err = validateMobile(mobile.value);
  if (err) return toast(err);

  sendLoading.value = true;
  setTimeout(() => {
    sendLoading.value = false;
    counting.value = true;
    countdown.value = 60;
    toast('验证码已发送（演示：000000）');

    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = setInterval(() => {
      countdown.value -= 1;
      if (countdown.value <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        counting.value = false;
      }
    }, 1000);
  }, 300);
}

// ============ 完成登录 ============
function finishLogin() {
  toast('登录成功');
  setTimeout(() => {
    redirectAfterLogin(redirectTarget);
  }, 500);
}
</script>

<style scoped lang="scss">
.login {
  min-height: 100vh;
  background: linear-gradient(180deg, #e4572e 0%, #f8f6f3 40%);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 120rpx 60rpx 60rpx;
  gap: 20rpx;
  box-sizing: border-box;

  .already {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20rpx;
    margin-top: 200rpx;
    color: #fff;

    .already-text {
      font-size: 28rpx;
      color: #fff;
    }
  }

  .logo {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16rpx;
    margin-bottom: 40rpx;

    .app-name {
      font-size: 36rpx;
      font-weight: 700;
      color: #fff;
    }

    .slogan {
      font-size: 24rpx;
      color: rgba(255, 255, 255, 0.85);
    }
  }

  .main {
    width: 100%;
  }

  .login-card {
    width: 100%;
    background: #fff;
    border-radius: 24rpx;
    padding: 32rpx 28rpx;
    box-shadow: 0 8rpx 30rpx rgba(120, 60, 30, 0.12);
    display: flex;
    flex-direction: column;
    gap: 24rpx;
    box-sizing: border-box;
  }

  .agree-row {
    display: flex;
    align-items: center;
    gap: 12rpx;
    width: 100%;

    .checkbox {
      width: 34rpx;
      height: 34rpx;
      border-radius: 8rpx;
      border: 2rpx solid #c0c4cc;
      display: flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;

      &.on {
        background: #e4572e;
        border-color: #e4572e;
      }
    }

    .agree-text {
      font-size: 22rpx;
      line-height: 1.5;
      color: #606266;
    }
  }

  :deep(.u-button) {
    width: 100%;
  }

  .desc {
    font-size: 22rpx;
    color: #909399;
    text-align: center;
  }

  .panel {
    width: 100%;
    background: #fff;
    border-radius: 24rpx;
    padding: 36rpx 28rpx;
    box-shadow: 0 4rpx 20rpx rgba(0, 0, 0, 0.04);
    display: flex;
    flex-direction: column;
    gap: 20rpx;
    box-sizing: border-box;

    .panel-title {
      font-size: 32rpx;
      font-weight: 600;
      color: #303133;
    }

    .panel-desc {
      font-size: 24rpx;
      color: #909399;
      margin-bottom: 8rpx;
    }

    .mb {
      margin-bottom: 8rpx;
    }

    .code-row {
      display: flex;
      gap: 16rpx;
      align-items: center;

      .code-input {
        flex: 1;
      }

      :deep(.u-button) {
        width: auto;
        white-space: nowrap;
        min-width: 180rpx;
      }
    }

    .mp-phone-btn {
      width: 100%;
      height: 88rpx;
      line-height: 88rpx;
      border-radius: 44rpx;
      background: #07c160;
      color: #fff;
      font-size: 30rpx;
      border: none;

      &::after {
        border: none;
      }
    }

    .skip {
      text-align: center;
      font-size: 24rpx;
      color: #909399;
      padding: 8rpx 0;
    }

    :deep(.u-button) {
      width: 100%;
    }
  }

  .link {
    color: #e4572e;
  }
}

.auth-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
  padding: 20rpx 0;

  .auth-nickname {
    font-size: 32rpx;
    font-weight: 600;
    color: #303133;
  }

  .auth-tip {
    font-size: 26rpx;
    color: #606266;
    margin-top: 12rpx;
  }

  .auth-desc {
    font-size: 24rpx;
    color: #909399;
  }
}
</style>
