export type Locale = 'zh' | 'en';

export type AssetCategory = 'flower' | 'green';

export type FlowerAssetId =
  | 'rose'
  | 'tulip'
  | 'daisy'
  | 'peony'
  | 'lily'
  | 'sunflower'
  | 'ranunculus'
  | 'hydrangea'
  | 'babys-breath'
  | 'lavender'
  | 'calla-lily'
  | 'cosmos';

export type GreenAssetId =
  | 'eucalyptus'
  | 'fern'
  | 'olive'
  | 'pussy-willow'
  | 'ivy'
  | 'wheat';

export type AssetId = FlowerAssetId | GreenAssetId;

export type VaseId =
  | 'pink-bulbous'
  | 'drip-cylinder'
  | 'mason-jar'
  | 'blue-bowl'
  | 'ribbed-glass'
  | 'terracotta-pitcher';

export type MoodId =
  | 'blush-pink'
  | 'warm-cream'
  | 'lavender-mist'
  | 'sage-breeze'
  | 'berry-rose'
  | 'midnight-navy';

export type MouthType = 'narrow' | 'medium' | 'wide';
export type AnchorMode = 'neck' | 'kenzan';

export type CameraPreset = 'front' | 'top' | 'angle45' | 'reset';

export interface StemPose {
  /** Normalized radius within mouth/kenzan [0, 1] */
  anchorR: number;
  /** Polar angle on anchor plane [0, 2*PI) */
  anchorTheta: number;
  /** Exposed stem length above anchor plane (world units) */
  height: number;
  /** Outward tilt angle from vertical (radians) */
  tilt: number;
  /** Outward lean direction around Y axis (radians) */
  azimuth: number;
  /** Natural arch/bend factor [-0.25, 1.0] (higher = more droop/arch) */
  bend: number;
  /** Axial rotation around stem tip (radians) */
  roll: number;
  /** Palette index [0..3] */
  colorShift: number;
}

export interface StemInstance {
  id: string;
  assetId: AssetId;
  /** Deterministic seed [0..255] */
  seed: number;
  /** User intent pose (preserved across vase swaps) */
  desired: StemPose;
  /** Geometrically clamped pose for current vase */
  resolved: StemPose;
}

export interface BouquetSnapshot {
  vaseId: VaseId;
  moodId: MoodId;
  bouquetSeed: number;
  stems: StemInstance[];
}

export interface BouquetState extends BouquetSnapshot {
  selectedStemId: string | null;
}

export interface VaseGeometryProfile {
  id: VaseId;
  neckY: number;
  neckRadius: number;
  bottomY: number;
  waterLevel: number;
  mouthType: MouthType;
  anchorMode: AnchorMode;
  kenzanHeight: number;
  kenzanRadius: number;
  maxTilt: number;
  minHeight: number;
  maxHeight: number;
  defaultHeight: number;
  isTransparent: boolean;
  innerRadiusAt(y: number): number;
  outerRadiusAt(y: number): number;
}

export interface ColorPaletteOption {
  id: number;
  primary: string;
  secondary: string;
  center: string;
  labelZh: string;
  labelEn: string;
}

export interface AssetCatalogItem {
  id: AssetId;
  category: AssetCategory;
  nameZh: string;
  nameEn: string;
  defaultHeightScale: number;
  defaultBend: number;
  maxBend: number;
  isDrooping: boolean;
  stemColor: string;
  stemRadius: number;
  headRadius: number;
  palettes: ColorPaletteOption[];
}

export interface VaseCatalogItem {
  id: VaseId;
  nameZh: string;
  nameEn: string;
  mouthType: MouthType;
  previewColor: string;
  accentColor: string;
}

export interface MoodCatalogItem {
  id: MoodId;
  nameZh: string;
  nameEn: string;
  swatch: string;
  bgInner: string;
  bgOuter: string;
  lightTint: string;
  rimTint: string;
  petalColors: string[];
  bokehColors: string[];
  isDark: boolean;
}
