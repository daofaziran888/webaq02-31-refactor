/**
 * 平差受理结果与报告采用记录的本地持久化。
 *
 * 与 local-store 分开存放：业务记录（导线、水准、平差、报告）仍在
 * `survey-field-desk:entries`，这里只保存「受理结果快照」与「报告采用记录」，
 * 保证历史已经采用过的平差数值在来源变化后仍可查到当时有效的结果。
 */

/** 一次平差受理的结果快照：两路读数按原业务含义在同一受理编号下进入同一次结果 */
export interface CalcResultSnapshot {
  /** 产生本次结果的平差记录 id */
  calcId: number
  /** 正式受理编号 —— 同一笔平差下导线与水准两路来源共用 */
  acceptanceNo: string
  /** 项目编号 */
  projectNo: string
  /** 经办人（负责人） */
  handler: string
  /** 导线水平角累计（当时已确认来源，原业务含义） */
  angleSum: number
  /** 水准高差累计（当时已确认来源，原业务含义） */
  heightSum: number
  /** 当时已确认的导线来源行 id */
  traverseIds: number[]
  /** 当时已确认的水准来源行 id */
  levelingIds: number[]
  /** 受理时间（ISO 字符串） */
  acceptedAt: string
}

/** 报告的本轮取证选择（经办人在提交前记录，提交时凭它核对） */
export interface ReportBasisChoice {
  reportId: number
  /** 选中的受理编号 */
  acceptanceNo: string
  chosenAt: string
}

/** 报告提交核对后的采用记录：真正采用哪一套，或为何仍待复核 */
export interface ReportAdoption {
  reportId: number
  /** adopted = 已采用某一成套受理依据；pending-review = 尚未决定，待复核 */
  mode: 'adopted' | 'pending-review'
  /** 采用的受理编号（待复核时为空串） */
  acceptanceNo: string
  projectNo: string
  /** 实际采用的水平角累计（待复核时为 null） */
  angleSum: number | null
  /** 实际采用的高差累计（待复核时为 null） */
  heightSum: number | null
  /** 采用说明或待复核原因 */
  reason: string
  /** 本次核对时间 */
  verifiedAt: string
}

const RESULT_KEY = 'survey-field-desk:calc-results'
const CHOICE_KEY = 'survey-field-desk:report-choices'
const ADOPTION_KEY = 'survey-field-desk:report-adoptions'

function readList<T>(key: string): T[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return memoryFallback(key) as T[]
  }
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function writeList<T>(key: string, value: T[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    memoryStore.set(key, value)
    return
  }
  window.localStorage.setItem(key, JSON.stringify(value))
}

/* node 环境（vitest）下没有 localStorage，用内存 Map 兜底 */
const memoryStore = new Map<string, unknown[]>()
function memoryFallback(key: string): unknown[] {
  return memoryStore.get(key) ?? []
}

/* ---------------- 平差受理结果快照 ---------------- */

export function listCalcResults(): CalcResultSnapshot[] {
  return readList<CalcResultSnapshot>(RESULT_KEY)
}

export function appendCalcResult(snapshot: CalcResultSnapshot): void {
  writeList(RESULT_KEY, [...listCalcResults(), snapshot])
}

/* ---------------- 报告本轮取证选择 ---------------- */

export function listBasisChoices(): ReportBasisChoice[] {
  return readList<ReportBasisChoice>(CHOICE_KEY)
}

export function saveBasisChoice(choice: ReportBasisChoice): void {
  const rest = listBasisChoices().filter((item) => item.reportId !== choice.reportId)
  writeList(CHOICE_KEY, [...rest, choice])
}

export function basisChoiceOf(reportId: number): ReportBasisChoice | undefined {
  return listBasisChoices().find((item) => item.reportId === reportId)
}

/* ---------------- 报告采用记录 ---------------- */

export function listReportAdoptions(): ReportAdoption[] {
  return readList<ReportAdoption>(ADOPTION_KEY)
}

export function saveReportAdoption(adoption: ReportAdoption): void {
  const rest = listReportAdoptions().filter((item) => item.reportId !== adoption.reportId)
  writeList(ADOPTION_KEY, [...rest, adoption])
}

export function reportAdoptionOf(reportId: number): ReportAdoption | undefined {
  return listReportAdoptions().find((item) => item.reportId === reportId)
}
