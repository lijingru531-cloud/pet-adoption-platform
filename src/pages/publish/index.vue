﻿﻿﻿﻿﻿﻿<template>
  <view class="publish">
    <!-- 步骤指示 -->
    <u-steps :current="step" :list="steps" />

    <view class="form">
      <!-- 第一步：基本信息 -->
      <view v-if="step === 0" class="step">
        <u-form label-position="top">
          <u-form-item label="物种" required>
            <picker
              class="full-width"
              mode="selector"
              :range="speciesLabels"
              :value="speciesIndex"
              @change="onSpeciesChange"
            >
              <view class="select-row">
                <text class="select-text" :class="{ placeholder: !form.species }">
                  {{ selectedSpecies ? selectedSpecies.label : '请选择物种' }}
                </text>
                <u-icon name="arrow-down" size="26" color="#c0c4cc" />
              </view>
            </picker>
          </u-form-item>
          <u-form-item label="品种" required>
            <picker
              class="full-width"
              mode="selector"
              :range="breedOptions"
              :value="breedIndex"
              :disabled="!form.species"
              @change="onBreedChange"
            >
              <view class="select-row" :class="{ disabled: !form.species }">
                <text class="select-text" :class="{ placeholder: !form.breed }">
                  {{ form.breed || (form.species ? '请选择品种' : '请先选择物种') }}
                </text>
                <u-icon name="arrow-down" size="26" color="#c0c4cc" />
              </view>
            </picker>
          </u-form-item>
          <u-form-item label="出生日期" required>
            <u-datetime-picker
              :show="showBirthPicker"
              v-model="birthPickerValue"
              mode="date"
              :min-date="minBirthday"
              :max-date="maxBirthday"
              :close-on-click-overlay="true"
              @confirm="onBirthdayConfirm"
              @cancel="showBirthPicker = false"
              @close="showBirthPicker = false"
            />
            <view class="select-row" @click="openBirthdayPicker">
              <text class="select-text" :class="{ placeholder: !form.birthday }">
                {{ form.birthday || '请选择出生日期' }}
              </text>
              <text v-if="form.birthday" class="select-extra">{{ ageMonthText }}</text>
              <u-icon name="arrow-right" size="26" color="#c0c4cc" />
            </view>
          </u-form-item>
          <u-form-item label="性别" required>
            <u-radio-group v-model="form.gender">
              <u-radio v-for="(label, key) in genderOptions" :key="key" :name="key" :label="label" class="radio" />
            </u-radio-group>
          </u-form-item>
          <u-form-item label="所在地" required>
            <LocationPicker :model-value="form.location" @update:model-value="onLocationChange" />
          </u-form-item>
        </u-form>
      </view>

      <!-- 第二步：照片 -->
      <view v-else-if="step === 1" class="step">
        <text class="hint">请上传至少 1 张、最多 6 张宠物照片（必填）</text>
        <u-upload
          :file-list="fileList"
          :max-count="6"
          @afterRead="onAfterRead"
          @delete="onDelete"
        />
      </view>

      <!-- 第三步：健康与性格 -->
      <view v-else-if="step === 2" class="step">
        <u-form label-position="top">
          <u-form-item label="健康状态（可多选）">
            <u-checkbox-group v-model="form.healthStatus">
              <u-checkbox v-for="(label, key) in healthOptions" :key="key" :name="key" :label="label" class="check" />
            </u-checkbox-group>
          </u-form-item>
          <u-form-item label="性格描述">
            <u-textarea v-model="form.personality" placeholder="如：温顺亲人、活泼好动" height="120" />
          </u-form-item>
        </u-form>
      </view>

      <!-- 第四步：送养原因 -->
      <view v-else class="step">
        <u-form label-position="top">
          <u-form-item label="送养原因" required>
            <u-textarea v-model="form.reason" placeholder="请说明送养原因，帮助领养人了解背景" height="200" />
          </u-form-item>
          <u-form-item label="补充说明（选填）">
            <u-textarea v-model="form.note" placeholder="疫苗/绝育/饮食习惯等" height="120" />
          </u-form-item>
        </u-form>
      </view>
    </view>

    <!-- 底部步骤控制 -->
    <view class="footer">
      <u-button v-if="step > 0" text="上一步" @click="prev" />
      <u-button v-if="step < steps.length - 1" type="primary" text="下一步" @click="next" />
      <u-button v-else type="primary" :loading="postStore.submitting" text="提交并进入 AI 审核" @click="submit" />
    </view>

    <!-- 审核结果 -->
    <u-modal
      :show="result.show"
      :title="result.title"
      :show-cancel-button="false"
      confirm-text="好的"
      @confirm="onResultConfirm"
    >
      <view class="result-modal">
        <u-icon :name="result.icon" :color="result.color" size="56" />
        <text class="result-text">{{ result.text }}</text>
      </view>
    </u-modal>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import dayjs from 'dayjs';
import { usePostStore } from '@/store/post';
import { useUserStore } from '@/store/user';
import { chooseImages, uploadImage } from '@/utils/upload';
import { SPECIES_OPTIONS, GENDER, GENDER_LABEL, HEALTH_STATUS, HEALTH_STATUS_LABEL } from '@/constants/enum';
import { getBreedOptions } from '@/constants/breed';
import { validateLocation } from '@/utils/region';
import { canPublishOrAdopt, checkMinor } from '@/utils/minor';
import LocationPicker from '@/components/location-picker.vue';

const postStore = usePostStore();
const userStore = useUserStore();

const steps = [
  { title: '基本信息' },
  { title: '照片' },
  { title: '健康性格' },
  { title: '送养原因' },
];
const step = ref(0);

const genderOptions = GENDER_LABEL;
const healthOptions = HEALTH_STATUS_LABEL;

const form = reactive({
  species: '',
  breed: '',
  birthday: '',
  gender: GENDER.UNKNOWN,
  location: {
    province: '',
    provinceCode: '',
    city: '',
    cityCode: '',
    district: '',
    districtCode: '',
    address: '',
  },
  healthStatus: [],
  personality: '',
  reason: '',
  note: '',
  photos: [],
});

/** 地区选择联动回写 */
function onLocationChange(value) {
  form.location = value;
}

/** 物种下拉选项：集中配置在 constants/enum.js，新增物种只需扩展 SPECIES_OPTIONS */const speciesOptions = SPECIES_OPTIONS;
const speciesLabels = speciesOptions.map((item) => item.label);
const speciesIndex = computed(() => {
  const idx = speciesOptions.findIndex((item) => item.value === form.species);
  return idx < 0 ? 0 : idx;
});
const selectedSpecies = computed(
  () => speciesOptions.find((item) => item.value === form.species) || null
);

const fileList = ref([]);
const result = reactive({ show: false, title: '', text: '', icon: 'checkmark-circle-fill', color: '#2E9E7E' });

/* ---------------- 品种联动 ---------------- */
/** 当前物种对应的品种下拉选项 */
const breedOptions = computed(() => getBreedOptions(form.species));
const breedIndex = computed(() => {
  const idx = breedOptions.value.indexOf(form.breed);
  return idx < 0 ? 0 : idx;
});

function onBreedChange(e) {
  const breed = breedOptions.value[Number(e.detail.value)];
  if (breed) form.breed = breed;
}

function onSpeciesChange(e) {
  const option = speciesOptions[Number(e.detail.value)];
  if (!option || option.value === form.species) return;
  // 物种切换后品种选项随之变化，清空原有品种避免误提交
  if ((form.breed || '').trim()) form.breed = '';
  form.species = option.value;
}

/* ---------------- 出生日期 / 月龄 ---------------- */
const showBirthPicker = ref(false);
const birthPickerValue = ref('');
const minBirthday = ref(0);
const maxBirthday = ref(0);

function refreshBirthdayRange() {
  const now = new Date();
  const min = new Date(now);
  min.setFullYear(min.getFullYear() - 100); // 往前 100 年
  min.setHours(0, 0, 0, 0);
  const max = new Date(now);
  max.setHours(23, 59, 59, 999); // 截止今天
  minBirthday.value = min.getTime();
  maxBirthday.value = max.getTime();
}

function openBirthdayPicker() {
  refreshBirthdayRange();
  birthPickerValue.value = form.birthday || dayjs().subtract(1, 'year').format('YYYY-MM-DD');
  showBirthPicker.value = true;
}

function onBirthdayConfirm(e) {
  // u-datetime-picker confirm 返回 { value, mode }，date 模式下 value 为毫秒时间戳
  const raw = e && e.value !== undefined ? e.value : birthPickerValue.value;
  const picked = dayjs(raw);
  if (picked.isValid()) form.birthday = picked.format('YYYY-MM-DD');
  showBirthPicker.value = false;
}

/** 出生日期换算月龄（提交给后端的 age 字段仍为“月”） */
const ageMonths = computed(() => {
  if (!form.birthday) return 0;
  return Math.max(dayjs().diff(dayjs(form.birthday), 'month'), 0);
});

const ageMonthText = computed(() => {
  if (!form.birthday) return '';
  const months = ageMonths.value;
  if (months < 1) return '不足 1 个月';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years <= 0) return `约 ${months} 个月`;
  return rest > 0 ? `约 ${years} 岁 ${rest} 个月` : `约 ${years} 岁`;
});

/* ---------------- 登录与提交 ---------------- */
onShow(() => {
  if (!userStore.isLogin) {
    uni.$u.toast('请先登录');
    setTimeout(() => uni.navigateTo({ url: '/pages/login/index' }), 600);
  }
});

function validateStep() {
  if (step.value === 0) {
    if (!form.species) return '请选择物种';
    if (!(form.breed || '').trim()) return '请选择品种';
    if (!form.birthday) return '请选择出生日期';
    if (!form.gender || form.gender === GENDER.UNKNOWN) return '请选择性别';
    const locationError = validateLocation(form.location);
    if (locationError) return locationError;
  }
  if (step.value === 1) {
    if (form.photos.length === 0) return '请至少上传 1 张照片';
  }
  if (step.value === 3) {
    if (!(form.reason || '').trim()) return '请填写送养原因';
  }
  return '';
}

function next() {
  const err = validateStep();
  if (err) return uni.$u.toast(err);
  step.value += 1;
}
function prev() {
  step.value -= 1;
}

async function onAfterRead(event) {
  const { file } = event;
  const item = Array.isArray(file) ? file[0] : file;
  // 上传（Mock 直接返回本地路径）
  const url = await uploadImage(item.url || item.path || item);
  form.photos.push(url);
  fileList.value.push({ url });
}
function onDelete(event) {
  const idx = event.index;
  fileList.value.splice(idx, 1);
  form.photos.splice(idx, 1);
}

function submit() {
  const err = validateStep();
  if (err) return uni.$u.toast(err);
  if (!userStore.isLogin) {
    return uni.showModal({ title: '需先登录', success: () => uni.navigateTo({ url: '/pages/login/index' }) });
  }
  // 未成年门槛拦截（S4-F1 / A8）
  if (!canPublishOrAdopt(userStore.user)) {
    const { age } = checkMinor(userStore.user?.birthday);
    const hint = userStore.user?.birthday ? `当前年龄约 ${age} 岁，需年满 18 岁才能发布` : '平台需核实年龄后开放发布';
    return uni.showModal({ title: '未成年保护提示', content: hint, showCancel: false });
  }
  if (!userStore.user.mobile) {
    return uni.showModal({
      title: '需绑定手机号',
      content: '发布前请先绑定手机号',
      success: () => uni.navigateTo({ url: '/pages/login/index' }),
    });
  }
  const payload = {
    species: form.species,
    breed: form.breed.trim(),
    // 后端 age 字段语义为“月龄”，由出生日期换算后提交
    age: ageMonths.value,
    gender: form.gender,
    healthStatus: form.healthStatus,
    location: {
      province: form.location.province,
      city: form.location.city,
      district: form.location.district,
      address: (form.location.address || '').trim(),
    },
    personality: form.personality,
    reason: form.reason,
    photos: form.photos,
  };
  postStore.create(payload).then((res) => {
    if (res.code !== 0) {
      result.title = '提交失败';
      result.icon = 'close-circle-fill';
      result.color = '#fa3534';
      result.text = res.msg;
      result.show = true;
      return;
    }
    const status = res.data.aiReviewStatus;
    if (status === 'pass') {
      result.title = '发布成功';
      result.icon = 'checkmark-circle-fill';
      result.color = '#2E9E7E';
      result.text = 'AI 审核通过，帖子已公开！';
    } else if (status === 'blocked') {
      result.title = '未通过审核';
      result.icon = 'close-circle-fill';
      result.color = '#fa3534';
      result.text = '内容命中安全规则被拦截，可修改后重新发布或申诉。';
    } else {
      result.title = '审核中';
      result.icon = 'info-circle-fill';
      result.color = '#ff9900';
      result.text = '内容疑似需人工复核，审核通过后将自动公开（≤5 分钟）。';
    }
    result.show = true;
  });
}

function onResultConfirm() {
  result.show = false;
  uni.switchTab({ url: '/pages/adopt/list' });
}
</script>

<style scoped lang="scss">
.publish {
  min-height: 100vh;
  background: #f8f6f3;
  padding: 24rpx 24rpx 140rpx;
  .form { background: #fff; border-radius: 16rpx; padding: 24rpx; margin-top: 20rpx; }
  .radio, .check { margin: 12rpx 20rpx 12rpx 0; }

  .full-width { width: 100%; }
  .select-row {
    display: flex;
    align-items: center;
    gap: 12rpx;
    width: 100%;
    min-height: 72rpx;
    padding: 0 20rpx;
    box-sizing: border-box;
    border: 1rpx solid #dcdfe6;
    border-radius: 8rpx;
    background: #fff;
    &.disabled { background: #f5f7fa; }
  }
  .select-text {
    flex: 1;
    min-width: 0;
    font-size: 28rpx;
    color: #303133;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    &.placeholder { color: #c0c4cc; }
  }
  .select-extra { flex-shrink: 0; font-size: 24rpx; color: #909399; }

  .hint { display: block; font-size: 24rpx; color: #909399; margin-bottom: 16rpx; }
  .footer {
    position: fixed;
    left: 0; right: 0; bottom: 0;
    display: flex;
    gap: 16rpx;
    padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
    background: #fff;
    :deep(.u-button) { flex: 1; }
  }
  .result-modal { display: flex; flex-direction: column; align-items: center; gap: 16rpx; padding: 30rpx; .result-text { font-size: 26rpx; color: #606266; text-align: center; } }
}
</style>
