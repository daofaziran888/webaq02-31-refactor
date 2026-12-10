import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'
import {
  basisChoiceOf,
  listReportAdoptions,
  reportAdoptionOf,
  saveBasisChoice,
  saveReportAdoption,
} from '@/data/result-store'
import type { ReportAdoption } from '@/data/result-store'
import { acceptedRounds, calcResultHistory } from './calc'
import type { CalcResultSnapshot } from '@/data/result-store'

export const MODULE = 'report'
export const ENTITY = '测绘报告'
export const NAME = '测绘报告'
export const OPERATION_TERM = "提交报告"
export const FIELDS = ["项目名称", "完成日期", "提交单位", "登记编号", "负责人", "生效版本", "附注"]
export const REQUIRED_FIELDS = ["项目名称", "完成日期", "提交单位"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"提交报告": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

export function validate(values: Record<string, string>): string[] {
  return REQUIRED_FIELDS.filter((field) => !values[field]?.trim())
}

export function actionTarget(action: string): string | undefined {
  return ACTION_RULES[action]
}

export function domainSnapshot(rows: EntryRow[]) {
  return {
    module: MODULE,
    entity: ENTITY,
    artifact: `${ENTITY}状态记录`,
    count: rows.length,
    abnormal: rows.filter((row) => row.abnormal).length,
    byStatus: Object.fromEntries(
      STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]),
    ),
  }
}

/** 按提交单位统计 */
export function reportsByUnit(): Map<string, EntryRow[]> {
  const map = new Map<string, EntryRow[]>()
  for (const r of listRows('report')) {
    const unit = String(r['提交单位'])
    if (!map.has(unit)) map.set(unit, [])
    map.get(unit)!.push(r)
  }
  return map
}

/** 按完成日期排序的最近报告 */
export function recentReports(count: number = 5): EntryRow[] {
  return [...listRows('report')]
    .sort((a, b) => String(b['完成日期']).localeCompare(String(a['完成日期'])))
    .slice(0, count)
}

/** 报告关联的项目平差计算 */
export function reportLinkedCalcs(projectName: string): EntryRow[] {
  return listRows('calc').filter(c =>
    String(c['项目编号']).includes(projectName.replace('测绘报告样例', 'CALC-'))
  )
}

/* ------------------------------------------------------------------ */
/* 平差依据采用：报告提交时凭实际成套受理的依据核对                     */
/* ------------------------------------------------------------------ */

/** 成套受理依据：一次受理里两路来源齐全，且所属平差当前仍已确认 */
export interface BasisSet extends CalcResultSnapshot {
  /** 受理轮次（同一项目内按受理先后标 A、B…） */
  round: string
}

function isCompleteAcceptable(snapshot: CalcResultSnapshot): boolean {
  if (snapshot.traverseIds.length === 0 || snapshot.levelingIds.length === 0) return false
  const calc = listRows('calc').find((r) => Number(r.id) === snapshot.calcId)
  return !!calc && calc.status === '已确认'
}

/** 当前获准用于本次的成套受理依据（各轮都算，提交时再核对） */
export function availableBasisSets(): BasisSet[] {
  const projects = new Set(calcResultHistory().map((snapshot) => snapshot.projectNo))
  const sets: BasisSet[] = []
  for (const projectNo of projects) {
    for (const item of acceptedRounds(projectNo)) {
      if (isCompleteAcceptable(item)) sets.push(item)
    }
  }
  return sets.sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt))
}

/** 经办人记录本轮取证选择（打开报告时尚未选择，选了 A 或 B 会改变实际采用值） */
export function recordBasisChoice(reportId: number, acceptanceNo: string): void {
  saveBasisChoice({ reportId, acceptanceNo, chosenAt: new Date().toISOString() })
}

/** 报告当前的本轮取证选择 */
export function reportBasisChoice(reportId: number): string | undefined {
  return basisChoiceOf(reportId)?.acceptanceNo
}

/** 报告最近一次提交核对留下的采用记录 */
export function reportAdoption(reportId: number): ReportAdoption | undefined {
  return reportAdoptionOf(reportId)
}

/**
 * 提交报告时核对：凭实际成套受理的依据。
 * - 经办人已做本轮取证选择且所选仍完整可受理 → 采用该套，两路读数同出一轮；
 * - 尚未决定采用版本，或所选已不可受理 → 留下待复核原因，报告继续原办理。
 */
export function verifyReportSubmission(reportId: number): ReportAdoption {
  const choice = basisChoiceOf(reportId)
  const sets = availableBasisSets()
  const now = new Date().toISOString()
  let adoption: ReportAdoption
  if (choice) {
    const set = sets.find((item) => item.acceptanceNo === choice.acceptanceNo)
    if (set) {
      adoption = {
        reportId,
        mode: 'adopted',
        acceptanceNo: set.acceptanceNo,
        projectNo: set.projectNo,
        angleSum: set.angleSum,
        heightSum: set.heightSum,
        reason: `采用 ${set.round} 轮受理依据（受理编号 ${set.acceptanceNo}）`,
        verifiedAt: now,
      }
    } else {
      adoption = {
        reportId,
        mode: 'pending-review',
        acceptanceNo: '',
        projectNo: '',
        angleSum: null,
        heightSum: null,
        reason: `所选受理编号 ${choice.acceptanceNo} 当前不是完整可受理结果，待复核`,
        verifiedAt: now,
      }
    }
  } else {
    adoption = {
      reportId,
      mode: 'pending-review',
      acceptanceNo: '',
      projectNo: '',
      angleSum: null,
      heightSum: null,
      reason:
        sets.length > 1
          ? `存在 ${sets.length} 套成套受理依据，尚未决定采用版本，待复核`
          : '尚无完整可受理的平差结果，待复核',
      verifiedAt: now,
    }
  }
  saveReportAdoption(adoption)
  return adoption
}

/**
 * 确认后的成果不得夹用两轮来源：采用记录里的角度与高差必须同出一次受理。
 * 返回 true 表示出现了夹用（数据被篡改时才可能发生）。
 */
export function adoptionMixesRounds(reportId: number): boolean {
  const adoption = reportAdoptionOf(reportId)
  if (!adoption || adoption.mode !== 'adopted') return false
  const snapshot = calcResultHistory(adoption.projectNo)
    .filter((item) => item.acceptanceNo === adoption.acceptanceNo)
    .pop()
  if (!snapshot) return true
  return snapshot.angleSum !== adoption.angleSum || snapshot.heightSum !== adoption.heightSum
}

/** 历史已经采用过的平差数值：提交核对时冻结，来源事后变化也不改写 */
export function adoptedResultHistory(): ReportAdoption[] {
  return listReportAdoptions()
}

/** 动作后置钩子：提交报告时留下真正采用哪套或为何仍待复核 */
export function afterAction(row: EntryRow, action: string): string | void {
  if (action !== '提交报告') return
  const adoption = verifyReportSubmission(Number(row.id))
  if (adoption.mode === 'adopted') {
    return (
      `已采用受理编号 ${adoption.acceptanceNo}：` +
      `水平角累计 ${adoption.angleSum?.toFixed(1)}°，高差累计 ${adoption.heightSum?.toFixed(4)}m`
    )
  }
  return adoption.reason
}