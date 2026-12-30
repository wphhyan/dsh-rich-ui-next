export type RichUiLocale = "zh" | "en";

let overrideLocale: RichUiLocale | undefined;

export function setRichUiLocale(locale?: RichUiLocale): void {
  overrideLocale = locale;
}

/** Detect UI language: explicit override > <html lang> > browser navigator (skipping jsdom). */
export function detectLocale(): RichUiLocale {
  if (overrideLocale) return overrideLocale;
  if (typeof document !== "undefined") {
    const htmlLang = document.documentElement?.lang?.trim().toLowerCase();
    if (htmlLang) return htmlLang.startsWith("zh") ? "zh" : "en";
  }
  if (typeof navigator !== "undefined") {
    const ua = navigator.userAgent ?? "";
    if (!/jsdom/i.test(ua)) {
      const lang = (navigator.language || "").toLowerCase();
      if (lang.startsWith("zh")) return "zh";
    }
  }
  return "en";
}

const MESSAGES = {
  en: {
    copied: "Copied",
    copyFailed: "Copy failed",
    actionFailed: "Action failed: {reason}",
    calculationError: "calculation error",
    details: "Details",
    detailsFor: "Details: {title}",
    openEntity: "Open: {title}",
    computeError: "Could not compute this block.",
    interactiveResponse: "Interactive response",
    prevCards: "Previous cards",
    nextCards: "Next cards",
    closeDetails: "Close details",
    prevImage: "Previous image",
    nextImage: "Next image",
    prevPhotos: "Previous photos",
    nextPhotos: "Next photos",
    closeGallery: "Close gallery",
    imageUnavailable: "Image unavailable",
    mediaUnavailable: "{kind} unavailable.",
    openFile: "Open the file",
    video: "Video",
    audio: "Audio",
    cast: "Cast",
    sources: "Sources",
    related: "Related",
    sourcesFootnote: "Details on this panel are linked to the sources above.",
    noEntityData: "No entity data.",
    entity: "Entity",
    code: "Code",
    copyCode: "Copy code",
    failed: "Failed",
    wrapOn: "Wrap lines",
    wrapOff: "No wrap",
    copyCsv: "Copy CSV",
    copyMarkdown: "Copy Markdown",
    copySvg: "Copy SVG",
    exportPng: "Download PNG",
    exportedPng: "Saved PNG",
    chartKeepOneSeries: "Keep at least one visible series",
    searchEntities: "Search items…",
    zoomImage: "Zoom image: {alt}",
    closeImage: "Close image",
    scrollRight: "Scroll →",
    noData: "No data",
    nothingFound: "Nothing found",
    filterPlaceholder: "Filter…",
    filterTable: "Filter the table",
    clearFilter: "Clear filter",
    rowCount: "{visible} of {total}",
    showMoreRows: "Show all {total} rows",
    share: "Share",
    value: "Value",
    total: "total",
    point: "Point",
    chartError: "Could not render the chart.",
    donutNegative: "Donut values cannot be negative.",
    chartNoData: "No data for the chart.",
    chartKindBar: "Bar chart",
    chartCategory: "Category",
    chartLabel: "Label",
    cardCollection: "Card collection",
    chartKindHorizontalBar: "Horizontal bar chart",
    chartKindLine: "Line chart",
    chartKindArea: "Area chart",
    chartKindDonut: "Donut chart",
    chartDescCategories: "{kind}: {count} categories",
    chartDescCategoriesSeries: "{kind}: {count} categories, {series} series",
    chartDescScatter: "Scatter chart: {count} points",
    yes: "yes",
    no: "no",
    progress: "Progress",
    numberRangeError: "Enter a number between {min} and {max}.",
    diagTitle: "Rich block not parsed",
    diagSubtitle: "The document failed schema validation and was not rendered.",
    diagCopyError: "Copy error",
    diagShowSource: "Show the source JSON",
    diagNote:
      "The document is displayed as plain text without executing any code.",
    diagRegion: "rich-ui error",
    diagSchema: "Schema:",
    truncated: "truncated",
    settingsSectionTitle: "Rich UI",
    settingsPageTitle: "Rich UI Next",
    settingsSummary:
      "Configure rich-ui prompt injection mode and the pre-emit schema validation tool.",
    settingsLoading: "Loading configuration…",
    settingsUnavailable:
      "Configuration is not exposed by this host or runtime.",
    settingsUnavailableNoNamespace:
      "Namespace rich-ui-next was not returned by the host settings service. Make sure the plugin is enabled and restart DeepSeek Harness.",
    settingsUnavailableNoChannel:
      "Neither configForms nor remote.settings is available in this host.",
    settingsRefresh: "Retry",
    settingsPromptModeLabel: "Prompt injection mode",
    settingsPromptModeHint:
      "Controls when the rich-ui output instructions are injected into the system prompt.",
    settingsPromptModeDefault:
      "Structured Markdown + Rich UI enhancement (recommended)",
    settingsPromptModeAlways:
      "Always Rich UI (wrap substantive replies in rich-ui blocks)",
    settingsPromptModeOnDemand:
      "Clean Markdown + on-demand Rich UI (trigger only when asked)",
    settingsPromptModeOff: "Off (keep client renderer only, zero extra tokens)",
    settingsValidateToolLabel: "Pre-emit schema validation tool",
    settingsValidateToolHint:
      "Register rich_ui_validate so the model can check and fix schema errors before replying.",
    settingsSave: "Save",
    settingsSaving: "Saving…",
    settingsReset: "Reset",
    settingsSaved:
      "Saved. Changes apply immediately on DSH 0.3+ (restart on older hosts).",
    settingsSaveFailed: "Failed to save. Please try again.",
    settingsReadOnly: "Configuration is read-only on this host.",
  },
  zh: {
    copied: "已复制",
    copyFailed: "复制失败",
    actionFailed: "操作失败：{reason}",
    calculationError: "计算出错",
    details: "详情",
    detailsFor: "详情：{title}",
    openEntity: "查看：{title}",
    computeError: "该模块计算失败。",
    interactiveResponse: "富交互回答",
    prevCards: "上一组卡片",
    nextCards: "下一组卡片",
    closeDetails: "关闭详情",
    prevImage: "上一张图片",
    nextImage: "下一张图片",
    prevPhotos: "上一组图片",
    nextPhotos: "下一组图片",
    closeGallery: "关闭图集",
    imageUnavailable: "图片无法加载",
    mediaUnavailable: "{kind}无法播放。",
    openFile: "打开文件",
    video: "视频",
    audio: "音频",
    cast: "主要成员",
    sources: "参考来源",
    related: "相关条目",
    sourcesFootnote: "本面板详情均关联自上方参考来源。",
    noEntityData: "暂无条目数据。",
    entity: "详情",
    code: "代码",
    copyCode: "复制代码",
    failed: "失败",
    wrapOn: "自动换行",
    wrapOff: "取消换行",
    copyCsv: "复制 CSV",
    copyMarkdown: "复制 Markdown",
    copySvg: "复制 SVG",
    exportPng: "导出 PNG",
    exportedPng: "已导出",
    chartKeepOneSeries: "至少保留一个可见系列",
    searchEntities: "筛选条目…",
    zoomImage: "放大查看：{alt}",
    closeImage: "关闭预览",
    scrollRight: "向右滑动 →",
    noData: "暂无数据",
    nothingFound: "未找到匹配项",
    filterPlaceholder: "筛选…",
    filterTable: "筛选表格",
    clearFilter: "清空筛选",
    rowCount: "{visible} / {total}",
    showMoreRows: "展开全部 {total} 行",
    share: "占比",
    value: "数值",
    total: "合计",
    point: "数据点",
    chartError: "图表渲染失败。",
    donutNegative: "环形图数值不能为负数。",
    chartNoData: "暂无图表数据。",
    chartKindBar: "柱状图",
    chartCategory: "类别",
    chartLabel: "标签",
    cardCollection: "卡片集合",
    chartKindHorizontalBar: "水平条形图",
    chartKindLine: "折线图",
    chartKindArea: "面积图",
    chartKindDonut: "环形图",
    chartDescCategories: "{kind}：{count} 项",
    chartDescCategoriesSeries: "{kind}：{count} 项，{series} 个系列",
    chartDescScatter: "散点图：{count} 个点",
    yes: "是",
    no: "否",
    progress: "进度",
    numberRangeError: "请输入 {min} 到 {max} 之间的数字。",
    diagTitle: "富交互块未能解析",
    diagSubtitle: "该文档未通过 Schema 校验，因此未进行渲染。",
    diagCopyError: "复制错误",
    diagShowSource: "查看原始 JSON",
    diagNote: "内容仅作为纯文本展示，不会执行任何代码。",
    diagRegion: "富交互块错误",
    diagSchema: "Schema：",
    truncated: "已截断",
    settingsSectionTitle: "富交互视图",
    settingsPageTitle: "富交互视图 (Rich UI Next)",
    settingsSummary: "配置富交互提示词注入模式与输出前 Schema 校验工具。",
    settingsLoading: "正在加载配置…",
    settingsUnavailable: "当前宿主或运行时未开放该插件的配置项。",
    settingsUnavailableNoNamespace:
      "宿主设置通道中未找到 rich-ui-next 命名空间；请确认插件已启用并完全重启 DeepSeek Harness 后重试。",
    settingsUnavailableNoChannel:
      "当前宿主未暴露 configForms 或 remote.settings 设置通道。",
    settingsRefresh: "刷新重试",
    settingsPromptModeLabel: "提示词注入模式",
    settingsPromptModeHint: "控制何时向系统提示词注入 rich-ui 输出规范。",
    settingsPromptModeDefault: "ChatGPT 结构化排版 + 富交互增强（推荐）",
    settingsPromptModeAlways:
      "全量 Rich UI 模式（实质回复默认用 Rich UI 卡片呈现）",
    settingsPromptModeOnDemand:
      "轻量按需模式（清晰 Markdown，仅明确要求时触发 Rich UI）",
    settingsPromptModeOff: "关闭提示词注入（仅保留客户端渲染器）",
    settingsValidateToolLabel: "启用预校验工具",
    settingsValidateToolHint:
      "注册 rich_ui_validate，让模型在输出前校验并修正 Schema 错误。",
    settingsSave: "保存",
    settingsSaving: "保存中…",
    settingsReset: "重置",
    settingsSaved: "已保存。DSH 0.3+ 即时生效（旧版宿主需重启）。",
    settingsSaveFailed: "保存失败，请重试。",
    settingsReadOnly: "当前宿主配置为只读，无法保存。",
  },
} as const;

export type MessageKey = keyof (typeof MESSAGES)["en"];

export function t(
  key: MessageKey,
  params?: Record<string, string | number>,
  locale: RichUiLocale = detectLocale(),
): string {
  const dict = MESSAGES[locale] ?? MESSAGES.en;
  let template: string = dict[key] ?? MESSAGES.en[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

export function localeTag(locale: RichUiLocale = detectLocale()): string {
  return locale === "zh" ? "zh-CN" : "en-US";
}
