import type { Component } from 'vue'

import ReportBasisPanel from './ReportBasisPanel.vue'

/**
 * 模块专属面板注册表：工作台按模块 key 查这里，查不到就不渲染。
 * 共享页面本身不写业务判断，业务交互都收在各自面板组件里。
 */
export const MODULE_PANELS: Record<string, Component> = {
  report: ReportBasisPanel,
}
