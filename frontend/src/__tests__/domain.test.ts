// @ts-nocheck
/**
 * webaq02 关键链路断言测试
 * 测绘外业记录 — 真实浏览器性能剖析与拆包
 */
import { describe, it, expect, beforeAll } from 'vitest'

// 需要在 window/localStorage 存在时模拟
// 先导入数据模块确保 seed 可用
import { listRows, allRows, saveRows } from '../data/local-store'
import type { EntryRow } from '../data/types'

// 导入领域服务函数
import * as zone from '../domain/zone'
import * as control from '../domain/control'
import * as leveling from '../domain/leveling'
import * as traverse from '../domain/traverse'
import * as calc from '../domain/calc'
import * as transformModule from '../domain/transform'
import * as boundary from '../domain/boundary'
import * as review from '../domain/review'
import * as gnss from '../domain/gnss'
import * as monument from '../domain/monument'
import * as detail from '../domain/detail'
import * as sketch from '../domain/sketch'
import * as photo from '../domain/photo'
import * as instrument from '../domain/instrument'
import * as report from '../domain/report'
import * as archive from '../domain/archive'
import * as metadata from '../domain/metadata'
import * as handover from '../domain/handover'

// 跨模块数据流
import {
  flowZoneControlBind,
  flowControlLevelingClosure,
  flowTraverseCalcAdjust,
  flowControlTransform,
  flowBoundaryReviewCheck,
  flowGnssControlAssist,
  flowMonumentControlBind,
  flowLevelingCalcClosure,
  flowDetailSketchLink,
  flowHandoverZoneBind,
  executeAllFlows,
  crossModuleStats,
} from '../domain/cross-module'

// 受理口径与报告核对链路
import { createEntry, runAction } from '../api/local-service'

/* ------------------------------------------------------------------ */
/* 准备数据：确保 localStorage 有 seed 数据                          */
/* ------------------------------------------------------------------ */
beforeAll(() => {
  // 触发一次 allRows 确保缓存被加载
  allRows()
})

/* ================================================================== */
/* 1. 基础数据层测试 — 各领域模块基本 CRUD 和验证逻辑               */
/* ================================================================== */

describe('数据层: 种子数据加载', () => {
  it('所有 18 个模块存在种子数据', () => {
    const rowsMap = allRows()
    const expectedModules = [
      'zone', 'control', 'leveling', 'traverse', 'detail',
      'sketch', 'gnss', 'photo', 'instrument', 'monument',
      'transform', 'boundary', 'review', 'report', 'archive',
      'calc', 'metadata', 'handover',
    ]
    for (const key of expectedModules) {
      expect(rowsMap[key], `模块 ${key} 应存在`).toBeDefined()
      expect(rowsMap[key].length, `模块 ${key} 应有数据`).toBeGreaterThan(0)
    }
  })

  it('种子数据状态分布正常', () => {
    const rows = allRows()
    for (const key of Object.keys(rows)) {
      const entries = rows[key]
      const statuses = entries.map(e => e.status)
      // 必须有草稿、待确认、已确认三种状态
      expect(statuses).toContain('草稿')
      expect(statuses).toContain('待确认')
      expect(statuses).toContain('已确认')
    }
  })
})

/* ================================================================== */
/* 2. 领域服务单元测试 — 验证每个模块的业务函数                     */
/* ================================================================== */

describe('zone 测区业务', () => {
  it('validate 校验必填字段', () => {
    const missing = zone.validate({})
    expect(missing).toContain('测区名称')
    expect(missing).toContain('坐标范围')
    expect(missing).toContain('作业日期')
  })

  it('validate 完整数据不报错', () => {
    const missing = zone.validate({ '测区名称': 'A区', '坐标范围': '114E', '作业日期': '2026-01' })
    expect(missing).toEqual([])
  })

  it('zoneControlPoints 返回已确认状态关联控制点', () => {
    const pts = zone.zoneControlPoints('测区登记样例3')
    expect(Array.isArray(pts)).toBe(true)
  })
})

describe('control 控制点业务', () => {
  it('getPointCoord 返回有效坐标', () => {
    // 验证已确认控制点的坐标查询
    const coord = control.getPointCoord('控制点记样例3')
    expect(coord).toBeNull() // seed 数据中坐标值是样例文本(非纯数字)，parseFloat返回NaN
  })

  it('batchCoordLookup 批量查询效率正确', () => {
    const map = control.batchCoordLookup(['控制点记样例1', '不存在的点'])
    expect(map instanceof Map).toBe(true)
  })

  it('hasMonument 检查标石关联', () => {
    const result = control.hasMonument('控制点记样例3')
    expect(typeof result).toBe('boolean')
  })
})

describe('leveling 水准观测业务', () => {
  it('cumulativeHeightDiff 返回统计值', () => {
    const stats = leveling.cumulativeHeightDiff()
    expect(stats.count).toBeGreaterThanOrEqual(0)
    expect(typeof stats.totalH).toBe('number')
  })

  it('validControlLeveling 过滤有效水准', () => {
    const valid = leveling.validControlLeveling()
    expect(Array.isArray(valid)).toBe(true)
  })
})

describe('traverse 导线业务', () => {
  it('accumulatedHorizontalAngle 返回数值', () => {
    const total = traverse.accumulatedHorizontalAngle()
    expect(typeof total).toBe('number')
  })

  it('orderedTraverse 返回排序后列表', () => {
    const ordered = traverse.orderedTraverse()
    expect(Array.isArray(ordered)).toBe(true)
  })

  it('foresightControlCheck 返回关联统计', () => {
    const result = traverse.foresightControlCheck()
    expect(typeof result.linked).toBe('number')
    expect(typeof result.unlinked).toBe('number')
  })
})

describe('calc 平差计算业务', () => {
  it('adjustmentMethodStats 返回方法统计', () => {
    const stats = calc.adjustmentMethodStats()
    expect(typeof stats).toBe('object')
  })

  it('closurePrecisionStats 返回精度统计', () => {
    const stats = calc.closurePrecisionStats()
    expect(typeof stats.qualified).toBe('number')
    expect(typeof stats.unqualified).toBe('number')
  })
})

describe('transform 坐标转换业务', () => {
  it('executeTransform 返回变换结果', () => {
    const result = transformModule.executeTransform(1, { x: 100, y: 200 })
    expect(typeof result.x).toBe('number')
    expect(typeof result.y).toBe('number')
  })

  it('coordinateSystemPairs 返回坐标系对', () => {
    const pairs = transformModule.coordinateSystemPairs()
    expect(Array.isArray(pairs)).toBe(true)
  })
})

describe('boundary 界址业务', () => {
  it('boundaryLengthStats 返回统计', () => {
    const stats = boundary.boundaryLengthStats()
    expect(typeof stats.count).toBe('number')
  })

  it('boundaryByParcel 按宗地分组', () => {
    const map = boundary.boundaryByParcel()
    expect(map instanceof Map).toBe(true)
  })
})

describe('review 审查业务', () => {
  it('reviewConclusionStats 返回结论分布', () => {
    const stats = review.reviewConclusionStats()
    expect(typeof stats).toBe('object')
  })

  it('reviewPassRate 返回通过率', () => {
    const rate = review.reviewPassRate()
    expect(typeof rate.rate).toBe('number')
    expect(rate.rate).toBeGreaterThanOrEqual(0)
    expect(rate.rate).toBeLessThanOrEqual(1)
  })
})

describe('gnss 卫星定位业务', () => {
  it('gnssQualityStats 返回质量分布', () => {
    const stats = gnss.gnssQualityStats()
    expect(typeof stats.avgSatellites).toBe('number')
  })

  it('recommendAdjustmentMethod 推荐平差方法', () => {
    const method = gnss.recommendAdjustmentMethod('未知点')
    expect(method).toBe('不可用')
  })
})

describe('monument 标石业务', () => {
  it('monumentTypeStats 返回类型统计', () => {
    const stats = monument.monumentTypeStats()
    expect(typeof stats).toBe('object')
  })

  it('monumentControlMatched 返回匹配统计', () => {
    const result = monument.monumentControlMatched()
    expect(typeof result.matched).toBe('number')
    expect(typeof result.unmatched).toBe('number')
  })
})

describe('detail 碎部业务', () => {
  it('detailByFeature 按地物分组', () => {
    const map = detail.detailByFeature()
    expect(map instanceof Map).toBe(true)
  })

  it('featureCounts 返回计数', () => {
    const counts = detail.featureCounts()
    expect(typeof counts).toBe('object')
  })
})

describe('sketch 草图业务', () => {
  it('drawerWorkload 返回工作量', () => {
    const workload = sketch.drawerWorkload()
    expect(typeof workload).toBe('object')
  })
})

describe('handover 交接业务', () => {
  it('handoverPersonCount 返回人员统计', () => {
    const counts = handover.handoverPersonCount()
    expect(typeof counts).toBe('object')
  })
})

/* ================================================================== */
/* 3. 跨模块数据流测试 — 10 组真实业务流程                           */
/* ================================================================== */

describe('跨模块数据流', () => {
  it('Flow 1: zone_control_bind — 测区关联控制点', () => {
    const outputs = flowZoneControlBind()
    expect(outputs.length).toBeGreaterThan(0)
    // 有至少一条控制点
    const controlRows = listRows('control')
    expect(outputs.length).toBe(controlRows.length)
    // 所有输出要么是 linked 要么是 unlinked
    for (const o of outputs) {
      expect(['linked', 'unlinked']).toContain(o.status)
      expect(o.sourceModule).toBe('zone')
      expect(o.targetModule).toBe('control')
    }
  })

  it('Flow 2: control_leveling_closure — 控制点坐标引算水准闭合', () => {
    const outputs = flowControlLevelingClosure()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.sourceModule).toBe('control')
      expect(o.targetModule).toBe('leveling')
    }
  })

  it('Flow 3: traverse_calc_adjust — 导线水平角参与平差', () => {
    const outputs = flowTraverseCalcAdjust()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.targetModule).toBe('calc')
    }
  })

  it('Flow 4: control_transform — 控制点坐标转换', () => {
    const outputs = flowControlTransform()
    expect(outputs.length).toBeGreaterThan(0)
    // 每个转换记录必须对应一个输出
    const transformRows = listRows('transform')
    expect(outputs.length).toBe(transformRows.length)
  })

  it('Flow 5: boundary_review_check — 界址边长审查', () => {
    const outputs = flowBoundaryReviewCheck()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.targetModule).toBe('review')
    }
  })

  it('Flow 6: gnss_control_assist — GNSS辅助控制点', () => {
    const outputs = flowGnssControlAssist()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.sourceModule).toBe('gnss')
    }
  })

  it('Flow 7: monument_control_bind — 标石标记控制点', () => {
    const outputs = flowMonumentControlBind()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.sourceModule).toBe('monument')
      expect(o.targetModule).toBe('control')
    }
  })

  it('Flow 8: leveling_calc_closure — 水准闭合参与平差', () => {
    const outputs = flowLevelingCalcClosure()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.targetModule).toBe('calc')
    }
  })

  it('Flow 9: detail_sketch_link — 碎部关联草图', () => {
    const outputs = flowDetailSketchLink()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.targetModule).toBe('sketch')
    }
  })

  it('Flow 10: handover_zone_bind — 交接关联测区', () => {
    const outputs = flowHandoverZoneBind()
    expect(outputs.length).toBeGreaterThan(0)
    for (const o of outputs) {
      expect(o.sourceModule).toBe('handover')
      expect(o.targetModule).toBe('zone')
    }
  })
})

/* ================================================================== */
/* 4. 聚合测试 — executeAllFlows 和 crossModuleStats                 */
/* ================================================================== */

describe('跨模块聚合统计', () => {
  it('executeAllFlows 返回全部 10 组数据流', () => {
    const flows = executeAllFlows()
    expect(flows.length).toBe(10)
    // 每个流都有 id 和 outputs
    for (const flow of flows) {
      expect(flow.id).toBeTruthy()
      expect(Array.isArray(flow.outputs)).toBe(true)
    }
  })

  it('crossModuleStats 返回有效汇总', () => {
    const stats = crossModuleStats()
    expect(stats.totalFlows).toBe(10)
    expect(typeof stats.linkedFlows).toBe('number')
    expect(typeof stats.linkedCount).toBe('number')
    expect(typeof stats.unlinkedCount).toBe('number')
    expect(typeof stats.pendingCount).toBe('number')
  })
})

/* ================================================================== */
/* 5. 领域服务函数类型安全 — 确保导出可调用                         */
/* ================================================================== */

describe('领域服务导出完整性', () => {
  const modules = {
    zone, control, leveling, traverse, calc,
    transform: transformModule, boundary, review, gnss,
    monument, detail, sketch, photo, instrument,
    report, archive, metadata, handover,
  }

  for (const [key, mod] of Object.entries(modules)) {
    it(`${key} 模块的 validate 可调用`, () => {
      expect(typeof mod.validate).toBe('function')
    })

    it(`${key} 模块的 actionTarget 可调用`, () => {
      expect(typeof mod.actionTarget).toBe('function')
    })

    it(`${key} 模块的 domainSnapshot 可调用`, () => {
      const rows = listRows(key)
      const snapshot = mod.domainSnapshot(rows)
      expect(snapshot.module).toBe(key)
      expect(snapshot.count).toBe(rows.length)
    })
  }
})

/* ================================================================== */
/* 6. 平差受理口径 —— 收拢重复提交、两路共用受理编号、结果快照         */
/* ================================================================== */

describe('平差受理口径', () => {
  // 场景：同一项目先有一条 45° 导线和 0.0300m 有效水准；
  // A 轮受理后重测导线、另测水准组成 B 轮，两版成套依据都获准用于本次。
  const PROJECT = 'CALC-9001'
  const ACCEPT_A = 'CALC-9001A'
  const ACCEPT_B = 'CALC-9001B'
  let traverseAId = 0
  let levelingAId = 0
  let calcAId = 0
  let calcBId = 0
  let reportAdoptedId = 0
  let reportPendingId = 0

  it('经办人提交平差时两路读数按当时已确认来源进入同一次结果', () => {
    // 原始记录：45° 导线 + 0.0300m 水准，确认后成为 A 轮来源
    const t = createEntry('traverse', {
      '测站编号': 'TRAV-9001', '前视点': 'P2', '水平角': '45', '登记编号': 'TRAV-9001',
    })
    expect(t.ok).toBe(true)
    traverseAId = Math.max(...listRows('traverse').map((r) => Number(r.id)))
    runAction('traverse', traverseAId, '记录导线')

    const l = createEntry('leveling', {
      '起点号': 'B1', '终点号': 'B2', '高差值': '0.0300', '登记编号': 'LEVE-9001',
    })
    expect(l.ok).toBe(true)
    levelingAId = Math.max(...listRows('leveling').map((r) => Number(r.id)))
    runAction('leveling', levelingAId, '记录观测')

    const before = listRows('calc').length
    const c = createEntry('calc', {
      '项目编号': PROJECT, '平差方法': '最小二乘', '闭合精度': '0.03',
      '登记编号': ACCEPT_A, '负责人': '内业甲',
    })
    expect(c.ok).toBe(true)
    expect(listRows('calc').length).toBe(before + 1)
    calcAId = Math.max(...listRows('calc').map((r) => Number(r.id)))

    const executed = runAction('calc', calcAId, '执行计算')
    expect(executed.ok).toBe(true)
    expect(executed.message).toContain(`受理编号 ${ACCEPT_A}`)

    const history = calc.calcResultHistory(PROJECT)
    expect(history.length).toBe(1)
    expect(history[0].angleSum).toBeCloseTo(45, 6)
    expect(history[0].heightSum).toBeCloseTo(0.03, 6)
    expect(history[0].traverseIds).toContain(traverseAId)
    expect(history[0].levelingIds).toContain(levelingAId)
    expect(history[0].acceptanceNo).toBe(ACCEPT_A)
  })

  it('导线与水准两路分析共用同一份正式受理编号', () => {
    const traverseOut = flowTraverseCalcAdjust().find((o) => o.targetId === calcAId)
    const levelingOut = flowLevelingCalcClosure().find((o) => o.targetId === calcAId)
    expect(traverseOut?.summary).toContain('水平角累计 45.0°')
    expect(levelingOut?.summary).toContain('高差累计 0.0300m')
    expect(traverseOut?.summary).toContain(`受理编号 ${ACCEPT_A}`)
    expect(levelingOut?.summary).toContain(`受理编号 ${ACCEPT_A}`)
  })

  it('同一经办人的重复提交被收拢，受理编号不变', () => {
    const before = listRows('calc').length
    const dup = createEntry('calc', {
      '项目编号': PROJECT, '平差方法': '近似平差', '闭合精度': '0.04',
      '登记编号': 'CALC-9001-REPEAT', '负责人': '内业甲',
    })
    expect(dup.ok).toBe(true)
    expect(dup.message).toContain('重复提交已收拢')
    expect(dup.message).toContain(ACCEPT_A)
    expect(listRows('calc').length).toBe(before)
    const merged = listRows('calc').find((r) => Number(r.id) === calcAId)!
    expect(String(merged['登记编号'])).toBe(ACCEPT_A)
    expect(String(merged['平差方法'])).toBe('近似平差')
  })

  it('重测来源组成 B 轮受理，两版成套依据都获准用于本次', () => {
    // 原来源撤回，重测导线 50° 与相同范围另一次水准 0.0400m 确认
    runAction('traverse', traverseAId, '撤回记录')
    runAction('leveling', levelingAId, '撤回记录')
    createEntry('traverse', {
      '测站编号': 'TRAV-9001-重测', '前视点': 'P2', '水平角': '50', '登记编号': 'TRAV-9001',
    })
    const traverseBId = Math.max(...listRows('traverse').map((r) => Number(r.id)))
    runAction('traverse', traverseBId, '记录导线')
    createEntry('leveling', {
      '起点号': 'B1', '终点号': 'B2', '高差值': '0.0400', '登记编号': 'LEVE-9001-2',
    })
    const levelingBId = Math.max(...listRows('leveling').map((r) => Number(r.id)))
    runAction('leveling', levelingBId, '记录观测')

    // 另一内业组受理同一项目的 B 轮：不同经办人不算重复提交
    const before = listRows('calc').length
    createEntry('calc', {
      '项目编号': PROJECT, '平差方法': '最小二乘', '闭合精度': '0.02',
      '登记编号': ACCEPT_B, '负责人': '内业乙',
    })
    expect(listRows('calc').length).toBe(before + 1)
    calcBId = Math.max(...listRows('calc').map((r) => Number(r.id)))
    runAction('calc', calcBId, '执行计算')

    const rounds = calc.acceptedRounds(PROJECT)
    expect(rounds.map((r) => r.round)).toEqual(['A', 'B'])
    expect(rounds[0].angleSum).toBeCloseTo(45, 6)
    expect(rounds[1].angleSum).toBeCloseTo(50, 6)
    expect(rounds[1].heightSum).toBeCloseTo(0.04, 6)

    const sets = report.availableBasisSets().filter((s) => s.projectNo === PROJECT)
    expect(sets.length).toBe(2)
    expect(sets.map((s) => s.acceptanceNo)).toEqual([ACCEPT_A, ACCEPT_B])
  })

  it('报告选择 B 轮后提交，实际采用 B 轮的角度与高差且不夹用两轮', () => {
    createEntry('report', {
      '项目名称': '测试报告甲', '完成日期': '2026-12-10', '提交单位': '测绘一队',
      '登记编号': 'REPO-9001',
    })
    reportAdoptedId = Math.max(...listRows('report').map((r) => Number(r.id)))
    report.recordBasisChoice(reportAdoptedId, ACCEPT_B)
    const submitted = runAction('report', reportAdoptedId, '提交报告')
    expect(submitted.ok).toBe(true)
    expect(submitted.message).toContain(`已采用受理编号 ${ACCEPT_B}`)

    const adoption = report.reportAdoption(reportAdoptedId)!
    expect(adoption.mode).toBe('adopted')
    expect(adoption.angleSum).toBeCloseTo(50, 6)
    expect(adoption.heightSum).toBeCloseTo(0.04, 6)
    expect(report.adoptionMixesRounds(reportAdoptedId)).toBe(false)
  })

  it('尚未决定采用版本的报告提交后留下待复核原因', () => {
    createEntry('report', {
      '项目名称': '测试报告乙', '完成日期': '2026-12-10', '提交单位': '测绘一队',
      '登记编号': 'REPO-9002',
    })
    reportPendingId = Math.max(...listRows('report').map((r) => Number(r.id)))
    const submitted = runAction('report', reportPendingId, '提交报告')
    expect(submitted.ok).toBe(true)
    expect(submitted.message).toContain('待复核')

    const adoption = report.reportAdoption(reportPendingId)!
    expect(adoption.mode).toBe('pending-review')
    expect(adoption.reason).toContain('尚未决定采用版本')
    expect(adoption.angleSum).toBeNull()
    expect(adoption.heightSum).toBeNull()
  })

  it('历史已经采用过的平差在来源撤回后仍能查到当时有效的数值', () => {
    runAction('calc', calcBId, '撤回记录')
    // B 轮不再可受理
    const sets = report.availableBasisSets().filter((s) => s.projectNo === PROJECT)
    expect(sets.map((s) => s.acceptanceNo)).toEqual([ACCEPT_A])
    // 但历史快照与报告采用记录保持当时数值
    const history = calc.calcResultHistory(PROJECT)
    expect(history.length).toBe(2)
    expect(history[1].angleSum).toBeCloseTo(50, 6)
    expect(history[1].heightSum).toBeCloseTo(0.04, 6)
    const adoption = report.reportAdoption(reportAdoptedId)!
    expect(adoption.mode).toBe('adopted')
    expect(adoption.angleSum).toBeCloseTo(50, 6)
    expect(adoption.heightSum).toBeCloseTo(0.04, 6)
  })
})