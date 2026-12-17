import { resolveBouquetStems, resolveStemPose, VASE_PROFILES } from '../engine/VaseConstraint';
import type { AssetId, BouquetSnapshot, MoodId, StemPose, VaseId } from '../types/bouquet';

export interface BouquetTemplate {
  id: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  accentSwatch: string;
  build: () => BouquetSnapshot;
}

interface RawTemplateStem {
  assetId: AssetId;
  seed: number;
  pose: StemPose;
}

function compileTemplate(
  vaseId: VaseId,
  moodId: MoodId,
  bouquetSeed: number,
  defs: RawTemplateStem[]
): BouquetSnapshot {
  const vase = VASE_PROFILES[vaseId];
  return {
    vaseId,
    moodId,
    bouquetSeed,
    stems: resolveBouquetStems(
      defs.map((d, idx) => ({
        id: `tpl_${idx + 1}`,
        assetId: d.assetId,
        seed: d.seed,
        desired: { ...d.pose },
        resolved: resolveStemPose(d.pose, d.assetId, vase),
      })),
      vase
    ),
  };
}

export const BOUQUET_TEMPLATES: BouquetTemplate[] = [
  {
    id: 'spring-blush',
    nameZh: '春日柔粉',
    nameEn: 'Spring Blush',
    descZh: '粉彩圆瓶配白雏菊、芍药、洋牡丹与满天星尤加利',
    descEn: 'Blush vase with daisy, peony, peach ranunculus & eucalyptus',
    accentSwatch: '#f7c5d1',
    build: () =>
      compileTemplate('pink-bulbous', 'blush-pink', 42, [
        { assetId: 'daisy', seed: 41, pose: { anchorR: 0.2, anchorTheta: 1.5, height: 1.84, tilt: 0.08, azimuth: 1.45, bend: 0.14, roll: 0.05, colorShift: 0 } },
        { assetId: 'peony', seed: 73, pose: { anchorR: 0.54, anchorTheta: 3.05, height: 1.42, tilt: 0.42, azimuth: 2.95, bend: 0.22, roll: 0.25, colorShift: 0 } },
        { assetId: 'ranunculus', seed: 109, pose: { anchorR: 0.56, anchorTheta: 0.15, height: 1.46, tilt: 0.44, azimuth: 0.18, bend: 0.22, roll: 6.02, colorShift: 0 } },
        { assetId: 'babys-breath', seed: 27, pose: { anchorR: 0.45, anchorTheta: 4.5, height: 1.72, tilt: 0.34, azimuth: 4.5, bend: 0.22, roll: 0.8, colorShift: 0 } },
        { assetId: 'eucalyptus', seed: 19, pose: { anchorR: 0.72, anchorTheta: 3.35, height: 1.82, tilt: 0.62, azimuth: 3.2, bend: 0.34, roll: 0.4, colorShift: 0 } },
        { assetId: 'eucalyptus', seed: 88, pose: { anchorR: 0.72, anchorTheta: 6.05, height: 1.85, tilt: 0.65, azimuth: 6.1, bend: 0.38, roll: 1.8, colorShift: 0 } },
        { assetId: 'eucalyptus', seed: 152, pose: { anchorR: 0.46, anchorTheta: 4.7, height: 1.65, tilt: 0.28, azimuth: 4.7, bend: 0.2, roll: 3.1, colorShift: 0 } },
      ]),
  },
  {
    id: 'sunny-mason',
    nameZh: '阳光玻璃罐',
    nameEn: 'Sunny Mason Jar',
    descZh: '透明麻绳罐里摇曳的向日葵、雏菊与金色麦穗',
    descEn: 'Clear mason jar with sunflowers, daisies & golden wheat',
    accentSwatch: '#f6c23b',
    build: () =>
      compileTemplate('mason-jar', 'warm-cream', 77, [
        { assetId: 'sunflower', seed: 12, pose: { anchorR: 0.25, anchorTheta: 2.8, height: 1.76, tilt: 0.22, azimuth: 2.7, bend: 0.16, roll: 0.2, colorShift: 0 } },
        { assetId: 'sunflower', seed: 64, pose: { anchorR: 0.48, anchorTheta: 0.3, height: 1.48, tilt: 0.42, azimuth: 0.25, bend: 0.18, roll: 6.0, colorShift: 1 } },
        { assetId: 'daisy', seed: 91, pose: { anchorR: 0.55, anchorTheta: 3.4, height: 1.56, tilt: 0.48, azimuth: 3.3, bend: 0.2, roll: 0.3, colorShift: 0 } },
        { assetId: 'cosmos', seed: 118, pose: { anchorR: 0.42, anchorTheta: 5.5, height: 1.86, tilt: 0.36, azimuth: 5.6, bend: 0.28, roll: 6.1, colorShift: 2 } },
        { assetId: 'wheat', seed: 33, pose: { anchorR: 0.65, anchorTheta: 2.2, height: 2.02, tilt: 0.52, azimuth: 2.4, bend: 0.34, roll: 0.5, colorShift: 0 } },
        { assetId: 'wheat', seed: 55, pose: { anchorR: 0.68, anchorTheta: 0.7, height: 1.96, tilt: 0.55, azimuth: 0.65, bend: 0.36, roll: 1.7, colorShift: 0 } },
        { assetId: 'eucalyptus', seed: 141, pose: { anchorR: 0.6, anchorTheta: 4.5, height: 1.62, tilt: 0.45, azimuth: 4.6, bend: 0.26, roll: 0.9, colorShift: 1 } },
      ]),
  },
  {
    id: 'french-lavender',
    nameZh: '法式薰衣草',
    nameEn: 'Provence Mist',
    descZh: '竖纹磨砂瓶搭配蓝绣球、香槟玫瑰、薰衣草与橄榄枝',
    descEn: 'Ribbed glass with hydrangea, champagne roses & lavender',
    accentSwatch: '#b7a0e2',
    build: () =>
      compileTemplate('ribbed-glass', 'lavender-mist', 108, [
        { assetId: 'hydrangea', seed: 22, pose: { anchorR: 0.35, anchorTheta: 2.9, height: 1.38, tilt: 0.28, azimuth: 2.9, bend: 0.14, roll: 0.1, colorShift: 0 } },
        { assetId: 'rose', seed: 58, pose: { anchorR: 0.44, anchorTheta: 0.35, height: 1.54, tilt: 0.34, azimuth: 0.35, bend: 0.14, roll: 6.1, colorShift: 2 } },
        { assetId: 'rose', seed: 84, pose: { anchorR: 0.3, anchorTheta: 1.4, height: 1.72, tilt: 0.14, azimuth: 1.4, bend: 0.12, roll: 0.08, colorShift: 1 } },
        { assetId: 'lavender', seed: 102, pose: { anchorR: 0.62, anchorTheta: 2.3, height: 1.98, tilt: 0.44, azimuth: 2.4, bend: 0.24, roll: 0.4, colorShift: 0 } },
        { assetId: 'lavender', seed: 135, pose: { anchorR: 0.62, anchorTheta: 0.9, height: 1.92, tilt: 0.46, azimuth: 0.85, bend: 0.26, roll: 1.9, colorShift: 1 } },
        { assetId: 'olive', seed: 47, pose: { anchorR: 0.72, anchorTheta: 3.3, height: 1.84, tilt: 0.56, azimuth: 3.25, bend: 0.34, roll: 0.6, colorShift: 0 } },
        { assetId: 'olive', seed: 79, pose: { anchorR: 0.72, anchorTheta: 5.9, height: 1.78, tilt: 0.56, azimuth: 5.95, bend: 0.32, roll: 2.2, colorShift: 0 } },
      ]),
  },
  {
    id: 'zen-ikebana',
    nameZh: '东方禅意水盘',
    nameEn: 'Zen Ikebana Bowl',
    descZh: '雾蓝宽口剑山水盘中的马蹄莲、银柳与垂坠常春藤',
    descEn: 'Wide ceramic bowl with calla lilies, pussy willow & draping ivy',
    accentSwatch: '#8db0c9',
    build: () =>
      compileTemplate('blue-bowl', 'sage-breeze', 163, [
        { assetId: 'calla-lily', seed: 15, pose: { anchorR: 0.26, anchorTheta: 2.5, height: 2.08, tilt: 0.18, azimuth: 2.6, bend: 0.18, roll: 0.3, colorShift: 0 } },
        { assetId: 'calla-lily', seed: 49, pose: { anchorR: 0.45, anchorTheta: 0.35, height: 1.62, tilt: 0.48, azimuth: 0.35, bend: 0.24, roll: 5.9, colorShift: 0 } },
        { assetId: 'pussy-willow', seed: 83, pose: { anchorR: 0.52, anchorTheta: 3.2, height: 2.28, tilt: 0.54, azimuth: 3.1, bend: 0.34, roll: 0.8, colorShift: 0 } },
        { assetId: 'pussy-willow', seed: 117, pose: { anchorR: 0.48, anchorTheta: 4.2, height: 2.04, tilt: 0.38, azimuth: 4.2, bend: 0.28, roll: 2.1, colorShift: 0 } },
        { assetId: 'fern', seed: 61, pose: { anchorR: 0.58, anchorTheta: 0.9, height: 1.66, tilt: 0.62, azimuth: 0.85, bend: 0.44, roll: 0.4, colorShift: 0 } },
        { assetId: 'ivy', seed: 95, pose: { anchorR: 0.68, anchorTheta: 2.1, height: 1.62, tilt: 0.66, azimuth: 2.1, bend: 0.82, roll: 0.5, colorShift: 0 } },
      ]),
  },
  {
    id: 'rustic-pitcher',
    nameZh: '田园陶壶',
    nameEn: 'Rustic Pitcher',
    descZh: '复古陶土单耳壶里的粉白百合、波斯菊与郁金香',
    descEn: 'Terracotta pitcher with blush lilies, cosmos & tulips',
    accentSwatch: '#d99b7e',
    build: () =>
      compileTemplate('terracotta-pitcher', 'berry-rose', 201, [
        { assetId: 'lily', seed: 31, pose: { anchorR: 0.25, anchorTheta: 2.2, height: 1.82, tilt: 0.16, azimuth: 2.3, bend: 0.16, roll: 0.1, colorShift: 0 } },
        { assetId: 'tulip', seed: 66, pose: { anchorR: 0.48, anchorTheta: 3.2, height: 1.56, tilt: 0.38, azimuth: 3.15, bend: 0.2, roll: 0.4, colorShift: 3 } },
        { assetId: 'tulip', seed: 98, pose: { anchorR: 0.44, anchorTheta: 0.2, height: 1.62, tilt: 0.36, azimuth: 0.25, bend: 0.18, roll: 5.9, colorShift: 0 } },
        { assetId: 'cosmos', seed: 129, pose: { anchorR: 0.58, anchorTheta: 5.7, height: 1.84, tilt: 0.48, azimuth: 5.75, bend: 0.32, roll: 0.15, colorShift: 0 } },
        { assetId: 'cosmos', seed: 155, pose: { anchorR: 0.58, anchorTheta: 2.8, height: 1.78, tilt: 0.52, azimuth: 2.75, bend: 0.3, roll: 6.0, colorShift: 1 } },
        { assetId: 'babys-breath', seed: 171, pose: { anchorR: 0.5, anchorTheta: 4.5, height: 1.68, tilt: 0.35, azimuth: 4.5, bend: 0.24, roll: 1.0, colorShift: 1 } },
        { assetId: 'wheat', seed: 189, pose: { anchorR: 0.64, anchorTheta: 1.1, height: 2.0, tilt: 0.48, azimuth: 1.1, bend: 0.34, roll: 0.7, colorShift: 1 } },
      ]),
  },
];
