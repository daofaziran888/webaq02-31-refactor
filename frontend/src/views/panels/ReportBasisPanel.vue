<template>
  <section class="basis-panel" data-testid="report-basis-panel">
    <h3 class="basis-title">平差依据采用</h3>
    <p class="basis-desc">
      同一笔平差的导线与水准共用一份正式受理编号；报告提交时凭实际成套受理的依据核对，
      确认后的成果不夹用两轮来源。
    </p>

    <div v-if="basisSets.length === 0" class="empty-state" data-testid="basis-empty">
      尚无完整可受理的平差结果，报告可继续原办理，提交时将记录为待复核。
    </div>

    <ul v-else class="basis-set-list" data-testid="basis-set-list">
      <li v-for="set in basisSets" :key="`${set.acceptanceNo}-${set.acceptedAt}`" class="basis-set">
        <span class="basis-round">{{ set.round }} 轮</span>
        <span class="basis-no">受理编号 {{ set.acceptanceNo }}</span>
        <span class="basis-values">
          水平角累计 {{ set.angleSum.toFixed(1) }}° · 高差累计 {{ set.heightSum.toFixed(4) }}m
        </span>
        <span class="basis-meta">经办 {{ set.handler || '—' }} · {{ set.projectNo }}</span>
      </li>
    </ul>

    <div
      v-for="report in reports"
      :key="report.id"
      class="basis-report"
      :data-testid="`basis-report-${report.id}`"
    >
      <header class="basis-report-head">
        <strong>{{ report['项目名称'] }}</strong>
        <span class="basis-report-meta">{{ report['登记编号'] }} · 当前状态 {{ report.status }}</span>
      </header>

      <p class="basis-current" :data-testid="`basis-current-${report.id}`">
        <template v-if="adoptionOf(report.id)?.mode === 'adopted'">
          实际采用：受理编号 {{ adoptionOf(report.id)?.acceptanceNo }} ·
          水平角累计 {{ adoptionOf(report.id)?.angleSum?.toFixed(1) }}° ·
          高差累计 {{ adoptionOf(report.id)?.heightSum?.toFixed(4) }}m
        </template>
        <template v-else-if="adoptionOf(report.id)?.mode === 'pending-review'">
          待复核：{{ adoptionOf(report.id)?.reason }}
        </template>
        <template v-else>
          本轮尚未做取证选择
        </template>
      </p>

      <div v-if="basisSets.length > 0" class="basis-choice">
        <label
          v-for="set in basisSets"
          :key="`${report.id}-${set.acceptanceNo}-${set.acceptedAt}`"
          class="basis-option"
        >
          <input
            type="radio"
            :name="`basis-choice-${report.id}`"
            :value="set.acceptanceNo"
            :checked="choiceOf(report.id) === set.acceptanceNo"
            :data-testid="`basis-option-${report.id}-${set.acceptanceNo}`"
            @change="choose(report.id, set.acceptanceNo)"
          />
          <span>{{ set.round }} 轮 · {{ set.acceptanceNo }}</span>
        </label>
        <span v-if="choiceOf(report.id)" class="basis-choice-note">
          本轮已选 {{ choiceOf(report.id) }}，提交报告时据此核对
        </span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { listEntries } from '@/api/local-service'
import type { EntryRow } from '@/data/types'
import {
  availableBasisSets,
  recordBasisChoice,
  reportAdoption,
  reportBasisChoice,
} from '@/domain/report'
import type { BasisSet } from '@/domain/report'
import type { ReportAdoption } from '@/data/result-store'

// 工作台每次刷新列表都会递增这个 token，面板跟着重取数据
const props = defineProps<{ reloadToken: number }>()

const reports = ref<EntryRow[]>([])
const basisSets = ref<BasisSet[]>([])
const adoptions = ref<Map<number, ReportAdoption>>(new Map())
const choices = ref<Map<number, string>>(new Map())

function refresh() {
  reports.value = listEntries('report').items
  basisSets.value = availableBasisSets()
  const adoptionMap = new Map<number, ReportAdoption>()
  const choiceMap = new Map<number, string>()
  for (const report of reports.value) {
    const adoption = reportAdoption(Number(report.id))
    if (adoption) adoptionMap.set(Number(report.id), adoption)
    const choice = reportBasisChoice(Number(report.id))
    if (choice) choiceMap.set(Number(report.id), choice)
  }
  adoptions.value = adoptionMap
  choices.value = choiceMap
}

function adoptionOf(reportId: number): ReportAdoption | undefined {
  return adoptions.value.get(reportId)
}

function choiceOf(reportId: number): string | undefined {
  return choices.value.get(reportId)
}

function choose(reportId: number, acceptanceNo: string) {
  recordBasisChoice(reportId, acceptanceNo)
  choices.value = new Map(choices.value).set(reportId, acceptanceNo)
}

onMounted(refresh)
watch(() => props.reloadToken, refresh)
</script>

<style scoped>
.basis-panel {
  margin: 14px 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #fff;
  padding: 12px 16px;
}
.basis-title { margin: 0 0 6px; font-size: 15px; }
.basis-desc { margin: 0 0 10px; font-size: 12px; color: var(--muted); }
.basis-set-list { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 6px; }
.basis-set {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: baseline;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 10px;
  background: #fafcf9;
  font-size: 13px;
}
.basis-round { font-weight: 700; }
.basis-no { color: var(--brand); font-weight: 600; }
.basis-values { font-variant-numeric: tabular-nums; }
.basis-meta { font-size: 11px; color: var(--muted); }
.basis-report { border-top: 1px solid var(--border); padding: 10px 0; }
.basis-report-head { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
.basis-report-meta { font-size: 12px; color: var(--muted); }
.basis-current { margin: 6px 0; font-size: 13px; }
.basis-choice { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; font-size: 13px; }
.basis-option { display: inline-flex; gap: 4px; align-items: center; }
.basis-choice-note { font-size: 12px; color: var(--muted); }
</style>
