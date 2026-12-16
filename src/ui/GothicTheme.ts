import * as Phaser from 'phaser';
import { SettingsManager } from '../systems/SettingsManager';

/**
 * HW-DEV05-UIUX-01 — Unified Gothic Dark Fantasy Design System
 * Shared palette, typography, reduced-motion helper, and crisp Phaser Graphics primitives
 * (wrought iron / aged slate / antique bronze / crimson HP / amber stamina / dusk-violet sanity).
 */
export const GOTHIC_COLORS = {
  // Surfaces (wrought iron & aged obsidian)
  bgVoid: 0x0b0907,
  bgPanel: 0x130f0c,
  bgPanelElevated: 0x1b1510,
  bgInset: 0x0e0b08,
  bgSlot: 0x17120e,
  bgSlotHover: 0x241c14,
  bgSlotActive: 0x2d2215,

  // Metallic Borders (wrought iron & antique bronze)
  ironOuter: 0x2c241d,
  ironMid: 0x45392e,
  bronzeMuted: 0x6e5838,
  bronze: 0xa6834b,
  bronzeBright: 0xd4af5a,
  bronzeGold: 0xe6c373,

  // Vitals & Combat Feedback
  hpFill: 0xb82828,
  hpHighlight: 0xe04840,
  hpTrack: 0x251010,
  damageTrail: 0xf59e0b,
  staminaFill: 0xc98d28,
  staminaHighlight: 0xe8b54f,
  staminaTrack: 0x241b0d,
  sanityFill: 0x6e52b8,
  sanityHighlight: 0x9b7ee3,
  sanityTrack: 0x191229,
  spectralFill: 0x3ec89e,
  spectralHighlight: 0x7ef0ca,
  spectralTrack: 0x10241f,

  // Semantic Accents
  success: 0x38a169,
  successDark: 0x12261b,
  warning: 0xd4963a,
  warningDark: 0x261a0c,
  danger: 0xc53030,
  dangerDark: 0x281010,
  info: 0x8d7b56,
  infoDark: 0x171410,
} as const;

export const GOTHIC_TEXT = {
  ivory: '#f3ead8',
  parchment: '#e4d7be',
  gold: '#e6c373',
  bronze: '#c8a96e',
  muted: '#a69882',
  dim: '#7a6f5f',
  danger: '#f27874',
  warning: '#f3bd5e',
  success: '#6fd89c',
  spectral: '#b8ffea',
  strokeDark: '#090605',
  fontSerif: 'Georgia, "Times New Roman", serif',
  fontUi: '"Segoe UI", "Noto Sans", system-ui, sans-serif',
} as const;

function tracePoly(g: Phaser.GameObjects.Graphics, pts: ReadonlyArray<[number, number]>): void {
  if (pts.length === 0) return;
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    g.lineTo(pts[i][0], pts[i][1]);
  }
  g.closePath();
}

export function isReducedMotionEnabled(): boolean {
  try {
    return !!SettingsManager.getInstance().getSettings().reducedMotionEnabled;
  } catch {
    return false;
  }
}

export interface GothicPanelOptions {
  fillColor?: number;
  fillAlpha?: number;
  borderColor?: number;
  borderAlpha?: number;
  innerBorderColor?: number;
  radius?: number;
  rivets?: boolean;
  topAccent?: boolean;
}

/**
 * Draws a carved wrought-iron & antique-bronze Gothic modal/HUD panel
 * with double bevel, optional top highlight hairline, and corner rivets.
 */
export function drawGothicPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: GothicPanelOptions = {}
): void {
  const {
    fillColor = GOTHIC_COLORS.bgPanel,
    fillAlpha = 0.96,
    borderColor = GOTHIC_COLORS.bronze,
    borderAlpha = 0.92,
    innerBorderColor = GOTHIC_COLORS.ironMid,
    radius = 6,
    rivets = true,
    topAccent = true,
  } = opts;

  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  // Subtle drop shadow
  g.fillStyle(0x000000, 0.42);
  g.fillRoundedRect(rx + 2, ry + 3, rw, rh, radius + 1);

  // Main obsidian/iron body
  g.fillStyle(fillColor, fillAlpha);
  g.fillRoundedRect(rx, ry, rw, rh, radius);

  // Subtle upper sheen band for metallic depth
  if (topAccent && rh >= 28) {
    g.fillStyle(0xffffff, 0.035);
    g.fillRoundedRect(rx + 2, ry + 2, rw - 4, Math.min(18, Math.floor(rh * 0.25)), Math.max(2, radius - 2));
  }

  // Outer antique bronze border
  g.lineStyle(1.6, borderColor, borderAlpha);
  g.strokeRoundedRect(rx, ry, rw, rh, radius);

  // Inner wrought-iron recessed bevel
  if (rw >= 24 && rh >= 24) {
    g.lineStyle(1, innerBorderColor, 0.55);
    g.strokeRoundedRect(rx + 3, ry + 3, rw - 6, rh - 6, Math.max(2, radius - 2));
  }

  // Corner bronze diamond rivets
  if (rivets && rw >= 48 && rh >= 32) {
    const pad = 7;
    const pts = [
      [rx + pad, ry + pad],
      [rx + rw - pad, ry + pad],
      [rx + pad, ry + rh - pad],
      [rx + rw - pad, ry + rh - pad],
    ];
    g.fillStyle(GOTHIC_COLORS.bronzeBright, 0.78);
    for (const [cx, cy] of pts) {
      tracePoly(g, [
        [cx, cy - 2.5],
        [cx + 2.5, cy],
        [cx, cy + 2.5],
        [cx - 2.5, cy],
      ]);
      g.fillPath();
    }
  }
}

/**
 * Draws a slanted beveled Gothic progress bar (matching M1 Vitals HUD)
 * with track, optional delayed orange damage trail, active fill, upper specular highlight,
 * and optional diamond end-caps.
 */
export function drawSlantedGothicBar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  opts: {
    slant?: number;
    trackColor?: number;
    fillColor: number;
    highlightColor?: number;
    trailRatio?: number;
    trailColor?: number;
    borderColor?: number;
    endCaps?: boolean;
  }
): void {
  const slant = opts.slant ?? Math.min(10, Math.round(h * 0.75));
  const clampedRatio = Phaser.Math.Clamp(ratio, 0, 1);
  const clampedTrail = Phaser.Math.Clamp(opts.trailRatio ?? clampedRatio, clampedRatio, 1);
  const trackColor = opts.trackColor ?? GOTHIC_COLORS.hpTrack;
  const borderColor = opts.borderColor ?? GOTHIC_COLORS.bronze;
  const trailColor = opts.trailColor ?? GOTHIC_COLORS.damageTrail;

  const poly = (bx: number, bw: number, by: number, bh: number, sl: number): Array<[number, number]> => {
    const effSlant = Math.min(sl, bw);
    return [
      [bx + effSlant, by],
      [bx + bw, by],
      [bx + bw - effSlant, by + bh],
      [bx, by + bh],
    ];
  };

  // Recessed track
  g.fillStyle(trackColor, 0.95);
  tracePoly(g, poly(x, w, y, h, slant));
  g.fillPath();

  // Delayed orange damage trail
  if (clampedTrail > clampedRatio + 0.004) {
    const tw = Math.max(2, w * clampedTrail);
    g.fillStyle(trailColor, 0.92);
    tracePoly(g, poly(x, tw, y, h, slant));
    g.fillPath();
  }

  // Main active fill
  if (clampedRatio > 0.002) {
    const fw = Math.max(2, w * clampedRatio);
    g.fillStyle(opts.fillColor, 0.98);
    tracePoly(g, poly(x, fw, y, h, slant));
    g.fillPath();

    // Top specular edge highlight
    if (opts.highlightColor !== undefined && h >= 6) {
      g.fillStyle(opts.highlightColor, 0.42);
      tracePoly(g, poly(x + 1, Math.max(2, fw - 2), y + 1, Math.max(2, Math.floor(h * 0.34)), Math.max(1, Math.round(slant * 0.35))));
      g.fillPath();
    }
  }

  // Outer wrought-iron + bronze bevel stroke
  g.lineStyle(1.8, GOTHIC_COLORS.bgVoid, 0.95);
  tracePoly(g, poly(x - 1, w + 2, y - 1, h + 2, slant));
  g.strokePath();
  g.lineStyle(1.3, borderColor, 0.95);
  tracePoly(g, poly(x, w, y, h, slant));
  g.strokePath();

  // Ornamental Gothic diamond end-caps (ideal for Boss Health Bar)
  if (opts.endCaps) {
    const midY = y + h / 2;
    const capR = Math.max(5, Math.round(h * 0.55));
    const drawCap = (cx: number) => {
      const capPts: Array<[number, number]> = [
        [cx, midY - capR],
        [cx + capR, midY],
        [cx, midY + capR],
        [cx - capR, midY],
      ];
      g.fillStyle(GOTHIC_COLORS.bgPanelElevated, 1);
      tracePoly(g, capPts);
      g.fillPath();
      g.lineStyle(1.4, GOTHIC_COLORS.bronzeBright, 0.95);
      tracePoly(g, capPts);
      g.strokePath();
      g.fillStyle(opts.fillColor, 0.9);
      g.fillCircle(cx, midY, Math.max(2, Math.round(capR * 0.34)));
    };
    drawCap(x + 1);
    drawCap(x + w - 1);
  }
}

/**
 * Draws a horizontal Gothic hairline divider with a centered diamond ornament.
 */
export function drawGothicDivider(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  y: number,
  width: number,
  color: number = GOTHIC_COLORS.bronze,
  alpha: number = 0.72
): void {
  const half = Math.round(width / 2);
  const ry = Math.round(y);
  g.lineStyle(1, color, alpha * 0.55);
  g.beginPath();
  g.moveTo(cx - half, ry);
  g.lineTo(cx - 8, ry);
  g.moveTo(cx + 8, ry);
  g.lineTo(cx + half, ry);
  g.strokePath();

  g.fillStyle(GOTHIC_COLORS.bronzeBright, alpha);
  tracePoly(g, [
    [cx, ry - 3.5],
    [cx + 4.5, ry],
    [cx, ry + 3.5],
    [cx - 4.5, ry],
  ]);
  g.fillPath();
}

/**
 * Draws a Gothic metallic interactive button with clear default/hover/active/danger states.
 */
export function drawGothicButton(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  state: 'normal' | 'hover' | 'active' | 'danger' | 'disabled' = 'normal',
  radius = 4
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);

  let fill: number = GOTHIC_COLORS.bgSlot;
  let border: number = GOTHIC_COLORS.bronzeMuted;
  let alpha = 0.94;

  if (state === 'hover') {
    fill = GOTHIC_COLORS.bgSlotHover;
    border = GOTHIC_COLORS.bronzeBright;
  } else if (state === 'active') {
    fill = GOTHIC_COLORS.bgSlotActive;
    border = GOTHIC_COLORS.bronzeGold;
  } else if (state === 'danger') {
    fill = GOTHIC_COLORS.dangerDark;
    border = GOTHIC_COLORS.danger;
  } else if (state === 'disabled') {
    fill = GOTHIC_COLORS.bgInset;
    border = GOTHIC_COLORS.ironOuter;
    alpha = 0.72;
  }

  g.fillStyle(fill, alpha);
  g.fillRoundedRect(rx, ry, rw, rh, radius);

  if (state === 'hover' || state === 'active') {
    g.fillStyle(GOTHIC_COLORS.bronzeGold, state === 'active' ? 0.14 : 0.08);
    g.fillRoundedRect(rx + 1, ry + 1, rw - 2, Math.max(4, Math.floor(rh * 0.45)), Math.max(2, radius - 1));
  }

  g.lineStyle(state === 'active' || state === 'hover' ? 1.5 : 1.1, border, state === 'disabled' ? 0.55 : 0.95);
  g.strokeRoundedRect(rx, ry, rw, rh, radius);
}
