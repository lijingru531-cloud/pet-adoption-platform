<template>
  <view class="location-picker">
    <!-- 省 / 市 / 县区 同一横排 -->
    <view class="row-inline">
      <picker
        class="col"
        mode="selector"
        :range="provinceNames"
        :value="provinceIndex"
        @change="onProvinceChange"
      >
        <view class="select-row">
          <text class="select-text" :class="{ placeholder: !location.province }">
            {{ location.province || '省份' }}
          </text>
          <u-icon name="arrow-down" size="24" color="#c0c4cc" />
        </view>
      </picker>

      <!-- 市（选择省份后展开） -->
      <picker
        v-if="location.province"
        class="col"
        mode="selector"
        :range="cityNames"
        :value="cityIndex"
        @change="onCityChange"
      >
        <view class="select-row">
          <text class="select-text" :class="{ placeholder: !location.city }">
            {{ location.city || '城市' }}
          </text>
          <u-icon name="arrow-down" size="24" color="#c0c4cc" />
        </view>
      </picker>

      <!-- 县/区（选择城市后展开；部分城市无下级区县） -->
      <picker
        v-if="location.city && districtNames.length > 0"
        class="col"
        mode="selector"
        :range="districtNames"
        :value="districtIndex"
        @change="onDistrictChange"
      >
        <view class="select-row">
          <text class="select-text" :class="{ placeholder: !location.district }">
            {{ location.district || '区/县' }}
          </text>
          <u-icon name="arrow-down" size="24" color="#c0c4cc" />
        </view>
      </picker>
    </view>

    <!-- 详细地址（选填） -->
    <u-input v-model="addressValue" placeholder="详细地址（选填），如：科技园南路 1 号" />
  </view>
</template>

<script setup>
import { computed } from 'vue';
import { getProvinces, getCities, getDistricts } from '@/utils/region';

const props = defineProps({
  modelValue: { type: Object, default: () => ({}) },
});
const emit = defineEmits(['update:modelValue']);

const DEFAULT_LOCATION = {
  province: '',
  provinceCode: '',
  city: '',
  cityCode: '',
  district: '',
  districtCode: '',
  address: '',
};

const location = computed(() => ({ ...DEFAULT_LOCATION, ...(props.modelValue || {}) }));

const provinces = getProvinces();
const provinceNames = provinces.map((item) => item.name);
const provinceIndex = computed(() => {
  const idx = provinces.findIndex(
    (item) => item.code === location.value.provinceCode || item.name === location.value.province
  );
  return idx < 0 ? 0 : idx;
});

const cities = computed(() => getCities(location.value.provinceCode));
const cityNames = computed(() => cities.value.map((item) => item.name));
const cityIndex = computed(() => {
  const idx = cities.value.findIndex(
    (item) => item.code === location.value.cityCode || item.name === location.value.city
  );
  return idx < 0 ? 0 : idx;
});

const districts = computed(() => getDistricts(location.value.provinceCode, location.value.cityCode));
const districtNames = computed(() => districts.value.map((item) => item.name));
const districtIndex = computed(() => {
  const idx = districts.value.findIndex(
    (item) => item.code === location.value.districtCode || item.name === location.value.district
  );
  return idx < 0 ? 0 : idx;
});

const addressValue = computed({
  get: () => location.value.address || '',
  set: (value) => update({ address: value }),
});

function update(patch) {
  emit('update:modelValue', { ...location.value, ...patch });
}

function onProvinceChange(e) {
  const province = provinces[Number(e.detail.value)];
  if (!province) return;
  // 省份变化后重置市/区，避免出现跨省脏数据
  update({
    province: province.name,
    provinceCode: province.code,
    city: '',
    cityCode: '',
    district: '',
    districtCode: '',
  });
}

function onCityChange(e) {
  const city = cities.value[Number(e.detail.value)];
  if (!city) return;
  update({ city: city.name, cityCode: city.code, district: '', districtCode: '' });
}

function onDistrictChange(e) {
  const district = districts.value[Number(e.detail.value)];
  if (!district) return;
  update({ district: district.name, districtCode: district.code });
}
</script>

<style scoped lang="scss">
.location-picker {
  width: 100%;

  .row-inline {
    display: flex;
    gap: 12rpx;
    width: 100%;
    margin-bottom: 16rpx;
  }

  .col {
    flex: 1;
    min-width: 0;
  }

  .select-row {
    display: flex;
    align-items: center;
    gap: 12rpx;
    width: 100%;
    min-height: 72rpx;
    padding: 0 14rpx;
    box-sizing: border-box;
    border: 1rpx solid #dcdfe6;
    border-radius: 8rpx;
    background: #fff;
  }

  .select-text {
    flex: 1;
    min-width: 0;
    font-size: 26rpx;
    color: #303133;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &.placeholder {
      color: #c0c4cc;
    }
  }
}
</style>
