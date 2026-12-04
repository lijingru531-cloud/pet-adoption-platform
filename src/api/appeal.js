/**
 * 误判申诉 API 门面（S4-F3 / D2）
 */
import { services } from '@/services';

/** 发起申诉 */
export const createAppeal = (params) => services.appeal.create(params);
/** 查询我的申诉列表 */
export const listMyAppeals = () => services.appeal.listMine();
/** 运营端查询全部申诉 */
export const listAppeals = () => services.appeal.list();
/** 运营端决策申诉（通过/驳回） */
export const decideAppeal = (appealId, decision) => services.appeal.decide({ appealId, decision });
