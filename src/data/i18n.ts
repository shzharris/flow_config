import type { Locale } from '../types/bouquet';

export interface I18nStrings {
  appName: string;
  appTagline: string;
  panelTitle: string;
  panelSubtitle: string;
  flowers: string;
  vase: string;
  greens: string;
  mood: string;
  stemCount: (count: number, max: number) => string;
  limitReached: string;
  clearVase: string;
  clearConfirm: string;
  undo: string;
  redo: string;
  cameraFront: string;
  cameraTop: string;
  camera45: string;
  cameraAutoRotate: string;
  cameraReset: string;
  soundOn: string;
  soundOff: string;
  musicOn: string;
  musicOff: string;
  langSwitch: string;
  inspectorHeight: string;
  inspectorBend: string;
  inspectorRoll: string;
  inspectorColor: string;
  inspectorDuplicate: string;
  inspectorDelete: string;
  dragHintSelected: string;
  dragHintIdle: string;
  vaseNarrow: string;
  vaseMedium: string;
  vaseWide: string;
  tabSave: string;
  myBouquets: string;
  templates: string;
  saveToGallery: string;
  exportImage: string;
  savedToast: string;
  templateAppliedToast: string;
  loadedToast: string;
  galleryLimitError: string;
  storageUnavailableError: string;
  exportModalTitle: string;
  exportModalDesc: string;
  exportPure: string;
  exportPureDesc: string;
  exportFramed: string;
  exportFramedDesc: string;
  exporting: string;
  longPressSaveTitle: string;
  longPressSaveHint: string;
  downloadDirect: string;
  close: string;
  galleryModalTitle: string;
  galleryEmpty: string;
  galleryCount: (count: number, max: number) => string;
  galleryLoad: string;
  galleryDelete: string;
  defaultBouquetTitle: string;
  templatesModalTitle: string;
  templatesModalDesc: string;
  useTemplate: string;
}

export const I18N: Record<Locale, I18nStrings> = {
  zh: {
    appName: 'PetalCraft · 拾花',
    appTagline: '3D 治愈系手工插花',
    panelTitle: '插一束花',
    panelSubtitle: '点击花材或绿叶插入花瓶，选中花头后可直接拖拽摆姿，拖动空白处 360° 赏花。',
    flowers: '花朵',
    vase: '花瓶',
    greens: '绿叶',
    mood: '氛围',
    stemCount: (count, max) => `${count} / ${max} 支`,
    limitReached: '已达 30 支流畅上限，可先移除几枝再添新花',
    clearVase: '清空',
    clearConfirm: '确定清空当前花瓶里的全部枝条吗？（可随时撤销）',
    undo: '撤销',
    redo: '重做',
    cameraFront: '正面',
    cameraTop: '俯视',
    camera45: '45°',
    cameraAutoRotate: '自动展示',
    cameraReset: '复位',
    soundOn: '音效开',
    soundOff: '已静音',
    musicOn: '轻音乐',
    musicOff: '音乐关',
    langSwitch: 'EN',
    inspectorHeight: '剪枝高度',
    inspectorBend: '花茎弯折',
    inspectorRoll: '花面朝向',
    inspectorColor: '花色',
    inspectorDuplicate: '复制',
    inspectorDelete: '移除',
    dragHintSelected: '按住高亮花头拖动可自然调整倾角与方向，滑杆可微调高度与弯折',
    dragHintIdle: '点击花朵选中调姿 · 拖动空白处 360° 旋转视角',
    vaseNarrow: '窄口',
    vaseMedium: '直筒',
    vaseWide: '宽口剑山',
    tabSave: '作品与导出',
    myBouquets: '我的花束',
    templates: '灵感模板',
    saveToGallery: '存入花束集',
    exportImage: '导出高清美图',
    savedToast: '已存入「我的花束」',
    templateAppliedToast: '已应用灵感模板（支持一键撤销）',
    loadedToast: '已载入花束（支持一键撤销）',
    galleryLimitError: '我的花束已达 50 束上限，请先清理几束后再保存',
    storageUnavailableError: '当前无痕/隐私浏览模式限制了本地作品集存储',
    exportModalTitle: '导出高清美图',
    exportModalDesc: '以高清分辨率定格当前 3D 视角，支持纯净壁纸或艺术画框典藏版。',
    exportPure: '纯净花束图',
    exportPureDesc: '高清无边框，适合壁纸与头像',
    exportFramed: '艺术画框典藏图',
    exportFramedDesc: '柔美留白画框 + 氛围色标',
    exporting: '正在渲染高清图...',
    longPressSaveTitle: '高清成品已生成',
    longPressSaveHint: '移动端或微信内请长按下方图片保存至相册',
    downloadDirect: '下载 PNG',
    close: '关闭',
    galleryModalTitle: '我的花束',
    galleryEmpty: '还没有保存过花束，快把满意的作品存入这里吧',
    galleryCount: (count, max) => `${count} / ${max}`,
    galleryLoad: '载入编辑',
    galleryDelete: '删除',
    defaultBouquetTitle: '我的花束',
    templatesModalTitle: '灵感模板',
    templatesModalDesc: '选一套精选花艺起手式，应用后仍可自由微调或随时撤销。',
    useTemplate: '套用此花束',
  },
  en: {
    appName: 'PetalCraft',
    appTagline: '3D Mindful Flower Arranging',
    panelTitle: 'Make a bouquet',
    panelSubtitle: 'Tap flowers or greens to add stems. Select a bloom and drag its head to pose, or drag elsewhere to orbit 360°.',
    flowers: 'Flowers',
    vase: 'Vase',
    greens: 'Greens',
    mood: 'Mood',
    stemCount: (count, max) => `${count} / ${max} stems`,
    limitReached: 'Reached the 30-stem limit for smooth 3D arranging',
    clearVase: 'Clear',
    clearConfirm: 'Clear all stems from the vase? (You can undo anytime)',
    undo: 'Undo',
    redo: 'Redo',
    cameraFront: 'Front',
    cameraTop: 'Top',
    camera45: '45°',
    cameraAutoRotate: 'Showcase',
    cameraReset: 'Reset',
    soundOn: 'Sound On',
    soundOff: 'Muted',
    musicOn: 'Music',
    musicOff: 'Music Off',
    langSwitch: '中文',
    inspectorHeight: 'Height',
    inspectorBend: 'Bend',
    inspectorRoll: 'Rotate',
    inspectorColor: 'Tone',
    inspectorDuplicate: 'Copy',
    inspectorDelete: 'Remove',
    dragHintSelected: 'Drag the highlighted bloom head to pose angle & lean; use sliders for height & curve',
    dragHintIdle: 'Click any stem to pose · Drag canvas to orbit 360°',
    vaseNarrow: 'Narrow',
    vaseMedium: 'Medium',
    vaseWide: 'Wide Bowl',
    tabSave: 'Save & Export',
    myBouquets: 'My Bouquets',
    templates: 'Templates',
    saveToGallery: 'Save to Gallery',
    exportImage: 'Export High-Res PNG',
    savedToast: 'Saved to My Bouquets',
    templateAppliedToast: 'Template applied (undo anytime)',
    loadedToast: 'Bouquet loaded (undo anytime)',
    galleryLimitError: 'Gallery limit (50 bouquets) reached. Delete a few to save more.',
    storageUnavailableError: 'Local gallery storage is restricted in Private Browsing mode.',
    exportModalTitle: 'Export High-Res Image',
    exportModalDesc: 'Capture your current 3D camera angle as a crisp borderless PNG or framed art print.',
    exportPure: 'Pure Bouquet PNG',
    exportPureDesc: 'Borderless high-res for wallpaper or avatar',
    exportFramed: 'Art Frame Edition',
    exportFramedDesc: 'Watercolor mat border + mood palette swatches',
    exporting: 'Rendering high-res image...',
    longPressSaveTitle: 'Image Ready',
    longPressSaveHint: 'On mobile or in-app browsers, long-press the image below to save',
    downloadDirect: 'Download PNG',
    close: 'Close',
    galleryModalTitle: 'My Bouquets',
    galleryEmpty: 'No saved bouquets yet. Save your favorite creations here!',
    galleryCount: (count, max) => `${count} / ${max}`,
    galleryLoad: 'Edit',
    galleryDelete: 'Delete',
    defaultBouquetTitle: 'Bouquet',
    templatesModalTitle: 'Inspiration Templates',
    templatesModalDesc: 'Start from a curated floral composition — edit freely or undo anytime.',
    useTemplate: 'Use Template',
  },
};
