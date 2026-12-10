import type { EntryRow } from '@/data/types'
import { listRows } from '@/data/local-store'
import { appendCalcResult, listCalcResults } from '@/data/result-store'
import type { CalcResultSnapshot } from '@/data/result-store'

export const MODULE = 'calc'
export const ENTITY = '平差计算'
export const NAME = '平差计算'
export const OPERATION_TERM = "执行计算"
export const FIELDS = ["项目编号", "平差方法", "闭合精度", "登记编号", "负责人", "生效版本", "附注"]
export const REQUIRED_FIELDS = ["项目编号", "平差方法", "闭合精度"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"执行计算": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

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

/** 平差方法统计 */
export function adjustmentMethodStats(): Record<string, number> {
  const stats: Record<string, number> = {}
  for (const r of listRows('calc')) {
    const method = String(r['平差方法'])
    stats[method] = (stats[method] || 0) + 1
  }
  return stats
}

/** 有效性检查：平差计算是否关联了控制点 */
export function calcControlBinding(projectId: string): boolean {
  const controls = listRows('control')
  return controls.some(c => String(c['登记编号']).includes(projectId))
}

/** 闭合精度统计 */
export function closurePrecisionStats(): { qualified: number; unqualified: number } {
  let qualified = 0
  let unqualified = 0
  for (const r of listRows('calc')) {
    const precision = parseFloat(String(r['闭合精度']))
    if (isNaN(precision)) { unqualified++; continue }
    if (precision < 0.05) qualified++
    else unqualified++
  }
  return { qualified, unqualified }
}

/* ------------------------------------------------------------------ */
/* 受理口径：同一笔平差一份正式受理编号，导线与水准两路来源共用        */
/* ------------------------------------------------------------------ */

/** 正式受理编号：同一笔平差下导线与水准两路来源共用这一份 */
export function acceptanceNumber(calc: EntryRow): string {
  return String(calc['登记编号'] ?? '')
}

/**
 * 收拢重复提交：同一经办人（负责人）对同一项目编号的平差，
 * 只保留首次受理的那一笔；已撤回的受理不占口径，可重新登记。
 */
export function duplicateOf(rows: EntryRow[], values: Record<string, string>): EntryRow | undefined {
  const projectNo = values['项目编号']?.trim()
  const handler = values['负责人']?.trim()
  if (!projectNo || !handler) return undefined
  return rows.find(
    (row) =>
      String(row['项目编号']) === projectNo &&
      String(row['负责人']) === handler &&
      row.status !== '已撤回',
  )
}

/** 两路来源的当前读数：按原业务含义取当时已确认的导线与水准 */
export function sourceReadings(calc: EntryRow): {
  angleSum: number
  heightSum: number
  traverseIds: number[]
  levelingIds: number[]
} {
  const projectNo = String(calc['项目编号'])
  const traverseTag = projectNo.replace('CALC-', 'TRAV-')
  const levelingTag = projectNo.replace('CALC-', 'LEVE-')
  const traverses = listRows('traverse').filter(
    (r) => r.status === '已确认' && String(r['测站编号']).includes(traverseTag),
  )
  const levelings = listRows('leveling').filter(
    (r) => r.status === '已确认' && String(r['登记编号']).includes(levelingTag),
  )
  const angleSum = traverses.reduce((sum, r) => {
    const angle = parseFloat(String(r['水平角']))
    return sum + (isNaN(angle) ? 0 : angle)
  }, 0)
  const heightSum = levelings.reduce((sum, r) => {
    const h = parseFloat(String(r['高差值']))
    return sum + (isNaN(h) ? 0 : h)
  }, 0)
  return {
    angleSum,
    heightSum,
    traverseIds: traverses.map((r) => Number(r.id)),
    levelingIds: levelings.map((r) => Number(r.id)),
  }
}

/**
 * 执行计算后落存本次受理结果：两路读数按原业务含义和当时已确认的来源
 * 进入同一次结果，导线与水准共用同一受理编号。快照一旦落存不再改写，
 * 历史已经采用过的平差仍能查到当时有效的数值。
 */
export function snapshotAcceptedResult(calcId: number): CalcResultSnapshot | null {
  const calc = listRows('calc').find((r) => Number(r.id) === calcId)
  if (!calc) return null
  const readings = sourceReadings(calc)
  const snapshot: CalcResultSnapshot = {
    calcId,
    acceptanceNo: acceptanceNumber(calc),
    projectNo: String(calc['项目编号']),
    handler: String(calc['负责人'] ?? ''),
    angleSum: readings.angleSum,
    heightSum: readings.heightSum,
    traverseIds: readings.traverseIds,
    levelingIds: readings.levelingIds,
    acceptedAt: new Date().toISOString(),
  }
  appendCalcResult(snapshot)
  return snapshot
}

/** 某笔平差的全部受理结果快照（按受理时间先后），撤回与重测后历史数值仍可查 */
export function calcResultHistory(projectNo?: string): CalcResultSnapshot[] {
  const all = listCalcResults()
  const matched = projectNo ? all.filter((s) => s.projectNo === projectNo) : all
  return [...matched].sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt))
}

/** 同一项目的受理轮次：最早受理为 A 轮，其后依次 B、C… */
export function acceptedRounds(projectNo: string): (CalcResultSnapshot & { round: string })[] {
  return calcResultHistory(projectNo).map((snapshot, index) => ({
    ...snapshot,
    round: String.fromCharCode(65 + index),
  }))
}

/** 动作后置钩子：执行计算时把两路读数落进同一次受理结果 */
export function afterAction(row: EntryRow, action: string): string | void {
  if (action !== '执行计算') return
  const snapshot = snapshotAcceptedResult(Number(row.id))
  if (!snapshot) return
  return (
    `受理编号 ${snapshot.acceptanceNo} 本次结果已记录：` +
    `水平角累计 ${snapshot.angleSum.toFixed(1)}°，高差累计 ${snapshot.heightSum.toFixed(4)}m`
  )
}