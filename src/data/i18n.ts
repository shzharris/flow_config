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
  tabStudio: string;
  m1Badge: string;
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
    tabStudio: '选材',
    m1Badge: 'M1 手感闭环',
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
    tabStudio: 'Palette',
    m1Badge: 'M1 Core Loop',
  },
};
