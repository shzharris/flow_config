import { ASSET_IDS, ASSET_MAP, MAX_STEMS, MOOD_IDS, VASE_IDS } from '../data/catalog';
import { resolveStemPose, VASE_PROFILES, wrapAngle } from '../engine/VaseConstraint';
import type { BouquetSnapshot, StemInstance, StemPose } from '../types/bouquet';

export const SHARE_SCHEMA_VERSION = 1;
export const MAX_SHARE_PAYLOAD_CHARS = 512;

const HEADER_BYTES = 4;
const STEM_BYTES = 9;
const TWO_PI = Math.PI * 2;
const BEND_MIN = -0.25;
const BEND_MAX = 1.0;

class BitWriter {
  private bytes: Uint8Array;
  private bitPos = 0;

  constructor(byteLength: number) {
    this.bytes = new Uint8Array(byteLength);
  }

  public write(value: number, bits: number): void {
    const mask = (1 << bits) - 1;
    const v = Math.floor(value) & mask;
    for (let i = bits - 1; i >= 0; i--) {
      const bit = (v >>> i) & 1;
      const byteIdx = this.bitPos >>> 3;
      const bitIdx = 7 - (this.bitPos & 7);
      if (bit) {
        this.bytes[byteIdx] |= 1 << bitIdx;
      }
      this.bitPos += 1;
    }
  }

  public toUint8Array(): Uint8Array {
    return this.bytes;
  }
}

class BitReader {
  private bytes: Uint8Array;
  private bitPos = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  public read(bits: number): number {
    let val = 0;
    for (let i = 0; i < bits; i++) {
      const byteIdx = this.bitPos >>> 3;
      const bitIdx = 7 - (this.bitPos & 7);
      const bit = (this.bytes[byteIdx] >>> bitIdx) & 1;
      val = (val << 1) | bit;
      this.bitPos += 1;
    }
    return val >>> 0;
  }
}

function quantize(value: number, min: number, max: number, bits: number): number {
  const maxInt = (1 << bits) - 1;
  const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
  const frac = (clamped - min) / Math.max(1e-6, max - min);
  return Math.round(frac * maxInt);
}

function dequantize(intVal: number, min: number, max: number, bits: number): number {
  const maxInt = (1 << bits) - 1;
  return min + (intVal / maxInt) * (max - min);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(payload: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  const padded = payload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (payload.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Fixed-length binary bit-packing serializer (PRD §5.1):
 * - Header: 4 bytes (schemaVersion 4b, vaseId 4b, moodId 4b, bouquetSeed 8b, stemCount 5b, reserved 7b)
 * - Each stem: 9 bytes (72 bits exact):
 *   assetId(5b) + seed(8b) + anchorR(7b) + anchorTheta(9b) + height(8b) +
 *   tilt(8b) + azimuth(9b) + bend(7b) + roll(7b) + colorShift(4b)
 */
export function encodeBouquetPayload(snapshot: BouquetSnapshot): string {
  const vaseIdx = Math.max(0, VASE_IDS.indexOf(snapshot.vaseId));
  const moodIdx = Math.max(0, MOOD_IDS.indexOf(snapshot.moodId));
  const vase = VASE_PROFILES[VASE_IDS[vaseIdx]];
  const stems = snapshot.stems.slice(0, MAX_STEMS);

  const totalBytes = HEADER_BYTES + stems.length * STEM_BYTES;
  const writer = new BitWriter(totalBytes);

  // Header (32 bits)
  writer.write(SHARE_SCHEMA_VERSION, 4);
  writer.write(vaseIdx, 4);
  writer.write(moodIdx, 4);
  writer.write(snapshot.bouquetSeed & 255, 8);
  writer.write(stems.length, 5);
  writer.write(0, 7); // reserved

  // Stems (72 bits each = 9 bytes)
  for (const s of stems) {
    const assetIdx = Math.max(0, ASSET_IDS.indexOf(s.assetId));
    const r = resolveStemPose(s.resolved, s.assetId, vase);

    writer.write(assetIdx, 5);
    writer.write(s.seed & 255, 8);
    writer.write(quantize(r.anchorR, 0, 1, 7), 7);
    writer.write(quantize(wrapAngle(r.anchorTheta), 0, TWO_PI, 9), 9);
    writer.write(quantize(r.height, vase.minHeight, vase.maxHeight, 8), 8);
    writer.write(quantize(r.tilt, 0, vase.maxTilt, 8), 8);
    writer.write(quantize(wrapAngle(r.azimuth), 0, TWO_PI, 9), 9);
    writer.write(quantize(r.bend, BEND_MIN, BEND_MAX, 7), 7);
    writer.write(quantize(wrapAngle(r.roll), 0, TWO_PI, 7), 7);
    writer.write(Math.max(0, Math.min(15, r.colorShift)), 4);
  }

  return bytesToBase64Url(writer.toUint8Array());
}

export type DecodeResult =
  | { ok: true; snapshot: BouquetSnapshot }
  | { ok: false; reason: 'too_long' | 'invalid_format' | 'unsupported_version' | 'corrupted' };

/**
 * Decodes a Base64URL binary payload with full security guardrails (PRD §5.1):
 * - Rejects payloads > 512 chars before decoding
 * - Validates schemaVersion, exact byte length, enum bounds, and finite numbers
 * - Applies secondary VaseConstraint clamping to every stem
 */
export function decodeBouquetPayload(payload: string): DecodeResult {
  const trimmed = payload.trim();
  if (!trimmed || trimmed.length > MAX_SHARE_PAYLOAD_CHARS) {
    return { ok: false, reason: trimmed.length > MAX_SHARE_PAYLOAD_CHARS ? 'too_long' : 'invalid_format' };
  }

  const bytes = base64UrlToBytes(trimmed);
  if (!bytes || bytes.length < HEADER_BYTES) {
    return { ok: false, reason: 'invalid_format' };
  }

  const reader = new BitReader(bytes);
  const version = reader.read(4);
  if (version !== SHARE_SCHEMA_VERSION) {
    // Only report unsupported_version if payload structurally looks like a valid future version frame
    const looksValidFrame =
      version > SHARE_SCHEMA_VERSION &&
      (bytes.length - HEADER_BYTES) % STEM_BYTES === 0;
    return { ok: false, reason: looksValidFrame ? 'unsupported_version' : 'corrupted' };
  }

  const vaseIdx = reader.read(4);
  const moodIdx = reader.read(4);
  const bouquetSeed = reader.read(8);
  const stemCount = reader.read(5);
  reader.read(7); // reserved

  if (
    vaseIdx >= VASE_IDS.length ||
    moodIdx >= MOOD_IDS.length ||
    stemCount > MAX_STEMS ||
    bytes.length !== HEADER_BYTES + stemCount * STEM_BYTES
  ) {
    return { ok: false, reason: 'corrupted' };
  }

  const vaseId = VASE_IDS[vaseIdx];
  const moodId = MOOD_IDS[moodIdx];
  const vase = VASE_PROFILES[vaseId];

  const stems: StemInstance[] = [];
  for (let i = 0; i < stemCount; i++) {
    const assetIdx = reader.read(5);
    if (assetIdx >= ASSET_IDS.length) {
      return { ok: false, reason: 'corrupted' };
    }
    const assetId = ASSET_IDS[assetIdx];
    const seed = reader.read(8);
    const anchorR = dequantize(reader.read(7), 0, 1, 7);
    const anchorTheta = dequantize(reader.read(9), 0, TWO_PI, 9);
    const height = dequantize(reader.read(8), vase.minHeight, vase.maxHeight, 8);
    const tilt = dequantize(reader.read(8), 0, vase.maxTilt, 8);
    const azimuth = dequantize(reader.read(9), 0, TWO_PI, 9);
    const bend = dequantize(reader.read(7), BEND_MIN, BEND_MAX, 7);
    const roll = dequantize(reader.read(7), 0, TWO_PI, 7);
    const rawColor = reader.read(4);

    const nums = [anchorR, anchorTheta, height, tilt, azimuth, bend, roll];
    if (!nums.every(Number.isFinite)) {
      return { ok: false, reason: 'corrupted' };
    }

    const asset = ASSET_MAP[assetId];
    const colorShift = Math.min(rawColor, Math.max(0, asset.palettes.length - 1));
    const rawPose: StemPose = {
      anchorR,
      anchorTheta,
      height,
      tilt,
      azimuth,
      bend,
      roll,
      colorShift,
    };
    const resolved = resolveStemPose(rawPose, assetId, vase);

    stems.push({
      id: `shared_${i + 1}`,
      assetId,
      seed,
      desired: { ...resolved },
      resolved,
    });
  }

  return {
    ok: true,
    snapshot: {
      vaseId,
      moodId,
      bouquetSeed,
      stems,
    },
  };
}

/**
 * Generates shareable URL using Query param `?b=<payload>` primary (WeChat/in-app browser safe).
 */
export function buildShareUrl(snapshot: BouquetSnapshot): string {
  const payload = encodeBouquetPayload(snapshot);
  const url = new URL(window.location.href);
  url.hash = '';
  url.searchParams.set('b', payload);
  return url.toString();
}

/**
 * Extracts `?b=` (primary) or `#b=` (fallback) from browser location.
 */
export function extractSharePayloadFromLocation(loc: Location = window.location): string | null {
  const params = new URLSearchParams(loc.search);
  const fromQuery = params.get('b');
  if (fromQuery) return fromQuery;

  const hash = loc.hash.replace(/^#/, '');
  if (hash.startsWith('b=')) {
    return decodeURIComponent(hash.slice(2));
  }
  const hashParams = new URLSearchParams(hash);
  return hashParams.get('b');
}

/**
 * Clears `?b=` and `#b=` without triggering navigation when entering edit/remix mode.
 */
export function clearShareParamFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('b');
    if (url.hash.includes('b=')) {
      url.hash = '';
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore in restricted environments
  }
}
