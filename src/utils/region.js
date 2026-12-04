/**
 * 中国行政区划数据（省—市—县/区）
 * 数据源：china-area-data（离线数据包，无需网络与第三方地图服务）
 * 说明：直辖市与港澳做归一化处理，统一为“省 → 市 → 区/县”结构，便于级联选择。
 */
import AREA_DATA from 'china-area-data/data.json';

const ROOT_CODE = '86';
/** 直辖市：省级节点下只有“市辖区/县”虚拟层级，统一合并为同名城市 */
const MUNICIPALITY_CODES = new Set(['110000', '120000', '310000', '500000']);
/** 港澳：省级节点下直接为区级，直接作为城市级展示 */
const DIRECT_CITY_PROVINCES = new Set(['810000', '820000']);
/** 虚拟城市层级名称 */
const PSEUDO_CITY_NAMES = new Set(['市辖区', '县', '省直辖县级行政区划', '自治区直辖县级行政区划']);

function toEntries(map) {
  return Object.entries(map || {}).map(([code, name]) => ({ code, name }));
}

function buildTree() {
  return toEntries(AREA_DATA[ROOT_CODE]).map((province) => {
    const cityMap = AREA_DATA[province.code] || {};
    const cities = [];

    if (DIRECT_CITY_PROVINCES.has(province.code)) {
      cities.push({ code: province.code, name: province.name, districts: toEntries(cityMap) });
      return { ...province, cities };
    }

    if (MUNICIPALITY_CODES.has(province.code)) {
      // 合并“市辖区”“县”等虚拟层级下的区县
      const districts = [];
      toEntries(cityMap).forEach(({ code }) => districts.push(...toEntries(AREA_DATA[code])));
      cities.push({ code: province.code, name: province.name, districts });
      return { ...province, cities };
    }

    toEntries(cityMap).forEach(({ code: cityCode, name: cityName }) => {
      const children = AREA_DATA[cityCode] || {};
      if (PSEUDO_CITY_NAMES.has(cityName)) {
        // 省直辖县级行政区划：下级单位直接作为城市级选项
        toEntries(children).forEach(({ code, name }) => {
          cities.push({ code, name, districts: toEntries(AREA_DATA[code]) });
        });
      } else {
        cities.push({ code: cityCode, name: cityName, districts: toEntries(children) });
      }
    });

    return { ...province, cities };
  });
}

const REGION_TREE = buildTree();

/** 全部省级行政区 */
export function getProvinces() {
  return REGION_TREE.map(({ code, name }) => ({ code, name }));
}

/** 指定省份下的城市 */
export function getCities(provinceCode) {
  const province = REGION_TREE.find((item) => item.code === provinceCode);
  if (!province) return [];
  return province.cities.map(({ code, name }) => ({ code, name }));
}

/** 指定省份与城市下的区/县；部分城市（如省直辖县级市）无下级 */
export function getDistricts(provinceCode, cityCode) {
  const province = REGION_TREE.find((item) => item.code === provinceCode);
  if (!province) return [];
  const city = province.cities.find((item) => item.code === cityCode);
  return city ? city.districts.map(({ code, name }) => ({ code, name })) : [];
}

function normalizeName(name = '') {
  return String(name).replace(/(省|市|自治区|特别行政区|自治州|地区|盟|区|县)$/u, '');
}

/**
 * 按名称回填行政区划（用于编辑资料等历史数据兼容）
 * 兼容仅存城市名（如“深圳”）或存全称（如“深圳市”）两种历史格式。
 */
export function findLocationByNames({ province = '', city = '', district = '', address = '' } = {}) {
  const empty = {
    province: '',
    provinceCode: '',
    city: '',
    cityCode: '',
    district: '',
    districtCode: '',
    address,
  };
  if (!province && !city) return empty;

  const provinceItem =
    REGION_TREE.find((p) => p.name === province || normalizeName(p.name) === normalizeName(province)) ||
    REGION_TREE.find((p) => p.cities.some((c) => c.name === city || normalizeName(c.name) === normalizeName(city)));
  if (!provinceItem) return { ...empty, address };

  const cityItem =
    provinceItem.cities.find((c) => c.name === city || normalizeName(c.name) === normalizeName(city)) ||
    provinceItem.cities[0];
  const districtItem = cityItem && district
    ? cityItem.districts.find((d) => d.name === district || normalizeName(d.name) === normalizeName(district))
    : null;

  return {
    province: provinceItem.name,
    provinceCode: provinceItem.code,
    city: cityItem ? cityItem.name : '',
    cityCode: cityItem ? cityItem.code : '',
    district: districtItem ? districtItem.name : '',
    districtCode: districtItem ? districtItem.code : '',
    address,
  };
}

/**
 * 校验行政区划选择
 * 直辖市与省直辖县级市可能没有区/县层级，此时只校验到城市级。
 */
export function validateLocation(location = {}) {
  if (!location.provinceCode && !location.province) return '请选择省份';
  if (!location.cityCode && !location.city) return '请选择城市';
  const districts = getDistricts(location.provinceCode, location.cityCode);
  if (districts.length > 0 && !location.district) return '请选择区/县';
  return '';
}
