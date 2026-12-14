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
    openGallery: "Open gallery",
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
    searchEntities: "Search items…",
    zoomImage: "Zoom image: {alt}",
    closeImage: "Close image",
    scrollRight: "Scroll →",
    noData: "No data",
    nothingFound: "Nothing found",
    filterPlaceholder: "Filter…",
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
    yes: "yes",
    no: "no",
    progress: "Progress",
    numberRangeError: "Enter a number between {min} and {max}.",
    diagTitle: "Rich block not parsed",
    diagSubtitle:
      "The document failed schema validation and was not rendered.",
    diagCopyError: "Copy error",
    diagShowSource: "Show the source JSON",
    diagNote:
      "The document is displayed as plain text without executing any code.",
  },
  zh: {
    copied: "已复制",
    copyFailed: "复制失败",
    actionFailed: "操作失败：{reason}",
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
    openGallery: "打开图集",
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
    searchEntities: "筛选条目…",
    zoomImage: "放大查看：{alt}",
    closeImage: "关闭预览",
    scrollRight: "向右滑动 →",
    noData: "暂无数据",
    nothingFound: "未找到匹配项",
    filterPlaceholder: "筛选…",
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
    yes: "是",
    no: "否",
    progress: "进度",
    numberRangeError: "请输入 {min} 到 {max} 之间的数字。",
    diagTitle: "富交互块未能解析",
    diagSubtitle: "该文档未通过 Schema 校验，因此未进行渲染。",
    diagCopyError: "复制错误",
    diagShowSource: "查看原始 JSON",
    diagNote: "内容仅作为纯文本展示，不会执行任何代码。",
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
