import type {
  ResolvedSlice,
  SlicePaletteId,
  ThemeId,
  WheelSkinId,
} from '../core/types';
import {
  THEMES,
  getReadableSliceTextColor,
  isValidHexColor,
  resolveSliceColor,
  type ThemeDefinition,
} from '../core/themes';
import { POINTER_ANGLE_RAD, TAU } from './physics';

export interface WheelRenderParams {
  slices: readonly ResolvedSlice[];
  skin: WheelSkinId;
  themeId: ThemeId;
  paletteId: SlicePaletteId;
  customAccent?: string;
  rotationRad: number;
  flapperAngleRad: number;
  timeSec: number;
  spinState: 'idle' | 'spinning' | 'won';
  velocityNorm: number;
  highlightedSliceId?: string | null;
  highlightFade?: number;
  reducedMotion?: boolean;
  mysteryMode?: boolean;
  revealedOptionId?: string | null;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function parseHex(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 180, g: 40, b: 60 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function toHex(rgb: RgbColor): string {
  const clampByte = (v: number) =>
    Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clampByte(rgb.r)}${clampByte(rgb.g)}${clampByte(rgb.b)}`;
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const k = Math.min(Math.max(t, 0), 1);
  return toHex({
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  });
}

function hexAlpha(hex: string, alpha: number): string {
  const { r, g, b } = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.min(Math.max(alpha, 0), 1).toFixed(3)})`;
}

interface WheelGeometry {
  size: number;
  cx: number;
  cy: number;
  outerR: number;
  wheelR: number;
  hubR: number;
  pointerPivotY: number;
}

function computeGeometry(size: number): WheelGeometry {
  const cx = size * 0.5;
  const cy = size * 0.515; // Slight downward room for the 12 o'clock pointer mount
  const outerR = size * 0.452;
  const wheelR = outerR * 0.875;
  const hubR = wheelR * 0.175;
  const pointerPivotY = cy - outerR * 0.995;
  return { size, cx, cy, outerR, wheelR, hubR, pointerPivotY };
}

function buildCacheKey(
  size: number,
  dpr: number,
  skin: WheelSkinId,
  themeId: ThemeId,
  paletteId: SlicePaletteId,
  accent: string,
  activeSlices: readonly ResolvedSlice[],
  mysteryMode: boolean,
  revealedOptionId: string | null,
): string {
  const sliceSig = activeSlices
    .map(
      (s) =>
        `${s.pocketKey ?? s.option.id}|${s.logicalIndex ?? ''}|${s.logicalCount ?? ''}|${s.option.label}|${s.option.kind}|${s.option.color ?? ''}|${s.startAngle.toFixed(4)}|${s.endAngle.toFixed(4)}`,
    )
    .join(';');
  return `${Math.round(size)}:${dpr.toFixed(2)}:${skin}:${themeId}:${paletteId}:${accent}:${mysteryMode ? 'M' : 'N'}:${revealedOptionId ?? ''}:${sliceSig}`;
}

function truncateTextToFit(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 8) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const ellipsisW = ctx.measureText(ellipsis).width;
  if (ellipsisW >= maxWidth) return '';

  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const candidate = text.slice(0, mid).trimEnd() + ellipsis;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  if (lo <= 0) return '';
  return text.slice(0, lo).trimEnd() + ellipsis;
}

/**
 * Draws a crisp vector nested-wheel indicator (concentric mini-wheel ring + chevron)
 * directly on canvas. Never uses emoji.
 */
function drawNestedWheelGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.15, radius * 0.24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer micro ring
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TAU);
  ctx.stroke();

  // Inner core dot
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.3, 0, TAU);
  ctx.fill();

  // Subtle right chevron outside ring to denote descending into sub-wheel
  const cx = radius * 1.48;
  const ch = radius * 0.62;
  ctx.beginPath();
  ctx.moveTo(cx - ch * 0.45, -ch);
  ctx.lineTo(cx + ch * 0.45, 0);
  ctx.lineTo(cx - ch * 0.45, ch);
  ctx.stroke();

  ctx.restore();
}

/**
 * Deterministic pseudo-random helper for crisp non-flickering starfield / texture details.
 */
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Safari <15.4 compatible rounded-rect path helper (never throws on missing ctx.roundRect).
 */
function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function releaseCanvas(canvas: HTMLCanvasElement | null): null {
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
  return null;
}

/**
 * High-DPI Canvas 2D wheel renderer with multi-layer offscreen caching for the
 * static bezel + ground shadow, rotating wheel body, center hub, marquee bulb
 * sprites, and vinyl strobe ring so 60–120fps animation only composites pre-rasterized
 * buffers plus the live spring flapper pointer.
 */
export class WheelCanvasRenderer {
  private rotorCanvas: HTMLCanvasElement | null = null;
  private rotorCacheKey = '';
  private lastRotorRefs: {
    slices: readonly ResolvedSlice[];
    cssSize: number;
    dpr: number;
    skin: WheelSkinId;
    themeId: ThemeId;
    paletteId: SlicePaletteId;
    accent: string;
    mysteryMode: boolean;
    revealedOptionId: string | null;
  } | null = null;
  private lastActiveSlices: readonly ResolvedSlice[] = [];

  private bezelCanvas: HTMLCanvasElement | null = null;
  private bezelCacheKey = '';
  private lastBezelRefs: {
    cssSize: number;
    dpr: number;
    skin: WheelSkinId;
    themeId: ThemeId;
    accent: string;
  } | null = null;

  private hubCanvas: HTMLCanvasElement | null = null;
  private hubCacheKey = '';
  private hubSizeCss = 0;

  private marqueeBulbCanvases: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] | null = null;
  private marqueeBulbKey = '';
  private marqueeBulbSizeCss = 0;

  private strobeCanvas: HTMLCanvasElement | null = null;
  private strobeCacheKey = '';
  private strobeSizeCss = 0;

  private ensureCanvas(
    current: HTMLCanvasElement | null,
    widthPx: number,
    heightPx: number,
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const canvas = current ?? document.createElement('canvas');
    if (canvas.width !== widthPx || canvas.height !== heightPx) {
      canvas.width = widthPx;
      canvas.height = heightPx;
    }
    return canvas;
  }

  public invalidateCache(): void {
    this.rotorCacheKey = '';
    this.lastRotorRefs = null;
    this.bezelCacheKey = '';
    this.lastBezelRefs = null;
    this.hubCacheKey = '';
    this.marqueeBulbKey = '';
    this.strobeCacheKey = '';
  }

  public dispose(): void {
    this.rotorCanvas = releaseCanvas(this.rotorCanvas);
    this.bezelCanvas = releaseCanvas(this.bezelCanvas);
    this.hubCanvas = releaseCanvas(this.hubCanvas);
    this.strobeCanvas = releaseCanvas(this.strobeCanvas);
    if (this.marqueeBulbCanvases) {
      releaseCanvas(this.marqueeBulbCanvases[0]);
      releaseCanvas(this.marqueeBulbCanvases[1]);
      releaseCanvas(this.marqueeBulbCanvases[2]);
      this.marqueeBulbCanvases = null;
    }
    this.lastActiveSlices = [];
    this.invalidateCache();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    dpr: number,
    params: WheelRenderParams,
  ): void {
    if (cssSize <= 0) return;

    const theme = THEMES[params.themeId] ?? THEMES['fire-red'];
    const accent = isValidHexColor(params.customAccent)
      ? params.customAccent
      : theme.cssVars.accent;

    const geo = computeGeometry(cssSize);
    const rotorSizeCss = Math.ceil(geo.wheelR * 2 + 28);
    const rotorPx = Math.max(1, Math.round(rotorSizeCss * dpr));

    const mysteryMode = Boolean(params.mysteryMode);
    const revealedOptionId = params.revealedOptionId ?? null;

    // Fast-path ref check skips filtering & string cache-key serialization on every spin frame
    const rotorRefsMatch =
      this.rotorCanvas !== null &&
      this.lastRotorRefs !== null &&
      this.lastRotorRefs.slices === params.slices &&
      this.lastRotorRefs.cssSize === cssSize &&
      this.lastRotorRefs.dpr === dpr &&
      this.lastRotorRefs.skin === params.skin &&
      this.lastRotorRefs.themeId === params.themeId &&
      this.lastRotorRefs.paletteId === params.paletteId &&
      this.lastRotorRefs.accent === accent &&
      this.lastRotorRefs.mysteryMode === mysteryMode &&
      this.lastRotorRefs.revealedOptionId === revealedOptionId;

    let activeSlices: readonly ResolvedSlice[];
    let rotorBuffer: HTMLCanvasElement | null;

    if (rotorRefsMatch) {
      activeSlices = this.lastActiveSlices;
      rotorBuffer = this.rotorCanvas;
    } else {
      activeSlices = params.slices.filter(
        (s) => s.status === 'active' && s.endAngle > s.startAngle,
      );
      this.lastActiveSlices = activeSlices;
      const cacheKey = buildCacheKey(
        cssSize,
        dpr,
        params.skin,
        params.themeId,
        params.paletteId,
        accent,
        activeSlices,
        mysteryMode,
        revealedOptionId,
      );
      rotorBuffer = this.ensureCanvas(this.rotorCanvas, rotorPx, rotorPx);
      this.rotorCanvas = rotorBuffer;

      if (rotorBuffer && this.rotorCacheKey !== cacheKey) {
        const rCtx = rotorBuffer.getContext('2d');
        if (rCtx) {
          rCtx.save();
          rCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          rCtx.clearRect(0, 0, rotorSizeCss, rotorSizeCss);
          this.drawRotorBody(
            rCtx,
            rotorSizeCss * 0.5,
            rotorSizeCss * 0.5,
            geo.wheelR,
            geo.hubR,
            activeSlices,
            params.skin,
            theme,
            params.paletteId,
            accent,
            mysteryMode,
            revealedOptionId,
          );
          rCtx.restore();
          this.rotorCacheKey = cacheKey;
        }
      }

      this.lastRotorRefs = {
        slices: params.slices,
        cssSize,
        dpr,
        skin: params.skin,
        themeId: params.themeId,
        paletteId: params.paletteId,
        accent,
        mysteryMode,
        revealedOptionId,
      };
    }

    // Ensure offscreen static bezel + hub (+ skin-specific sprites) with fast-path ref check
    const bezelRefsMatch =
      this.bezelCanvas !== null &&
      this.hubCanvas !== null &&
      this.lastBezelRefs !== null &&
      this.lastBezelRefs.cssSize === cssSize &&
      this.lastBezelRefs.dpr === dpr &&
      this.lastBezelRefs.skin === params.skin &&
      this.lastBezelRefs.themeId === params.themeId &&
      this.lastBezelRefs.accent === accent;

    if (!bezelRefsMatch) {
      const staticKey = `${Math.round(cssSize)}:${dpr.toFixed(2)}:${params.skin}:${params.themeId}:${accent}`;

      // Release skin-specific caches when switching away
      if (params.skin !== 'marquee-vegas' && this.marqueeBulbCanvases) {
        releaseCanvas(this.marqueeBulbCanvases[0]);
        releaseCanvas(this.marqueeBulbCanvases[1]);
        releaseCanvas(this.marqueeBulbCanvases[2]);
        this.marqueeBulbCanvases = null;
        this.marqueeBulbKey = '';
      }
      if (params.skin !== 'vinyl-turntable' && this.strobeCanvas) {
        this.strobeCanvas = releaseCanvas(this.strobeCanvas);
        this.strobeCacheKey = '';
      }

      // 1. Static outer bezel + drop shadow (+ vinyl tonearm boom)
      const fullPx = Math.max(1, Math.round(cssSize * dpr));
      const bezelBuffer = this.ensureCanvas(this.bezelCanvas, fullPx, fullPx);
      this.bezelCanvas = bezelBuffer;
      if (bezelBuffer && this.bezelCacheKey !== staticKey) {
        const bCtx = bezelBuffer.getContext('2d');
        if (bCtx) {
          bCtx.save();
          bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          bCtx.clearRect(0, 0, cssSize, cssSize);
          this.drawStaticBezel(bCtx, geo, params.skin, theme, accent);
          bCtx.restore();
          this.bezelCacheKey = staticKey;
        }
      }

      // 2. Static center hub medallion (or rotating vinyl 45rpm hub sprite)
      const hubSizeCss = Math.ceil(geo.hubR * 2.7 + 16);
      const hubPx = Math.max(1, Math.round(hubSizeCss * dpr));
      const hubBuffer = this.ensureCanvas(this.hubCanvas, hubPx, hubPx);
      this.hubCanvas = hubBuffer;
      this.hubSizeCss = hubSizeCss;
      if (hubBuffer && this.hubCacheKey !== staticKey) {
        const hCtx = hubBuffer.getContext('2d');
        if (hCtx) {
          hCtx.save();
          hCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          hCtx.clearRect(0, 0, hubSizeCss, hubSizeCss);
          this.drawStaticHub(
            hCtx,
            hubSizeCss * 0.5,
            hubSizeCss * 0.5,
            geo.hubR,
            params.skin,
            theme,
            accent,
          );
          hCtx.restore();
          this.hubCacheKey = staticKey;
        }
      }

      // 3. Marquee Vegas pre-rendered bulb sprites (dim, warm, peak)
      if (params.skin === 'marquee-vegas') {
        this.ensureMarqueeBulbSprites(geo, dpr, staticKey, accent);
      }

      // 4. Vinyl Turntable pre-rendered strobe dot ring
      if (params.skin === 'vinyl-turntable') {
        this.ensureStrobeCanvas(geo, dpr, staticKey);
      }

      this.lastBezelRefs = {
        cssSize,
        dpr,
        skin: params.skin,
        themeId: params.themeId,
        accent,
      };
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    // 1. Stationary cached outer housing / bezel + shadow
    if (this.bezelCanvas) {
      ctx.drawImage(this.bezelCanvas, 0, 0, cssSize, cssSize);
    } else {
      this.drawStaticBezel(ctx, geo, params.skin, theme, accent);
    }

    // 1b. Live animated bezel perimeter overlays (marquee bulb sprites, cyber HUD arcs, vinyl strobe ring)
    this.drawLiveBezelOverlay(ctx, geo, params, accent);

    // 2. Rotating cached wheel body
    ctx.save();
    ctx.translate(geo.cx, geo.cy);
    ctx.rotate(params.rotationRad);
    if (rotorBuffer) {
      ctx.drawImage(
        rotorBuffer,
        -rotorSizeCss * 0.5,
        -rotorSizeCss * 0.5,
        rotorSizeCss,
        rotorSizeCss,
      );
    } else {
      this.drawRotorBody(
        ctx,
        0,
        0,
        geo.wheelR,
        geo.hubR,
        activeSlices,
        params.skin,
        theme,
        params.paletteId,
        accent,
        mysteryMode,
        revealedOptionId,
      );
    }

    // 2b. Optional subtle highlight shimmer on the winning slice when settled (fades out cleanly)
    const highlightFade = params.highlightFade ?? 1;
    if (params.highlightedSliceId && highlightFade > 0.001 && activeSlices.length > 0) {
      const winSlice = activeSlices.find(
        (s) => (s.pocketKey ?? s.option.id) === params.highlightedSliceId,
      );
      if (winSlice) {
        const basePulse = params.reducedMotion
          ? 0.24
          : 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(params.timeSec * 5.2));
        const pulse = basePulse * highlightFade;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, geo.wheelR - 1, winSlice.startAngle, winSlice.endAngle);
        ctx.closePath();
        const winGrad = ctx.createRadialGradient(0, 0, geo.hubR, 0, 0, geo.wheelR);
        winGrad.addColorStop(0, hexAlpha('#ffffff', pulse * 0.4));
        winGrad.addColorStop(0.75, hexAlpha('#ffffff', pulse));
        winGrad.addColorStop(1, hexAlpha(accent, pulse * 1.1));
        ctx.fillStyle = winGrad;
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    // 3. Subtle overhead specular glass/lighting vignette on wheel rim
    this.drawInnerRimOverlay(ctx, geo, params.skin, theme, accent);

    // 4. Cached center hub medallion
    if (this.hubCanvas) {
      const halfHub = this.hubSizeCss * 0.5;
      if (params.skin === 'vinyl-turntable') {
        // Unrotated subtle drop shadow beneath rotating record hub
        ctx.beginPath();
        ctx.arc(geo.cx, geo.cy + 2, geo.hubR * 1.24, 0, TAU);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.fill();

        ctx.save();
        ctx.translate(geo.cx, geo.cy);
        ctx.rotate(params.rotationRad);
        ctx.drawImage(this.hubCanvas, -halfHub, -halfHub, this.hubSizeCss, this.hubSizeCss);
        ctx.restore();
      } else {
        ctx.drawImage(
          this.hubCanvas,
          geo.cx - halfHub,
          geo.cy - halfHub,
          this.hubSizeCss,
          this.hubSizeCss,
        );
      }
    } else {
      this.drawStaticHub(ctx, geo.cx, geo.cy, geo.hubR, params.skin, theme, accent);
    }

    // 5. Dynamic 12 o'clock pointer / flapper (or turntable stylus cartridge)
    this.drawPointer(ctx, geo, params, theme, accent);

    ctx.restore();
  }

  private ensureMarqueeBulbSprites(
    geo: WheelGeometry,
    dpr: number,
    cacheKey: string,
    accent: string,
  ): void {
    if (typeof document === 'undefined') return;
    if (this.marqueeBulbCanvases && this.marqueeBulbKey === cacheKey) return;

    const bulbR = Math.max(3.6, (geo.outerR - geo.wheelR) * 0.26);
    const spriteCss = Math.ceil(bulbR * 4.8 + 4);
    const spritePx = Math.max(1, Math.round(spriteCss * dpr));
    const states: Array<{ brightness: number; tint: string }> = [
      { brightness: 0.45, tint: mixHex(accent, '#ffdd88', 0.45) }, // 0: dim
      { brightness: 0.72, tint: '#fff4cf' }, // 1: warm
      { brightness: 1.0, tint: '#fff9e0' }, // 2: peak
    ];

    const existing = this.marqueeBulbCanvases;
    const next: HTMLCanvasElement[] = [];

    for (let i = 0; i < 3; i++) {
      const c = this.ensureCanvas(existing?.[i] ?? null, spritePx, spritePx);
      if (!c) return;
      const bCtx = c.getContext('2d');
      if (bCtx) {
        const { brightness, tint } = states[i]!;
        const half = spriteCss * 0.5;
        bCtx.save();
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bCtx.clearRect(0, 0, spriteCss, spriteCss);

        // Warm outer halo
        const halo = bCtx.createRadialGradient(half, half, bulbR * 0.2, half, half, bulbR * 2.3);
        halo.addColorStop(0, hexAlpha(tint, 0.55 * brightness));
        halo.addColorStop(1, hexAlpha(tint, 0));
        bCtx.fillStyle = halo;
        bCtx.beginPath();
        bCtx.arc(half, half, bulbR * 2.3, 0, TAU);
        bCtx.fill();

        // Incandescent glass globe
        const globe = bCtx.createRadialGradient(
          half - bulbR * 0.25,
          half - bulbR * 0.25,
          bulbR * 0.1,
          half,
          half,
          bulbR,
        );
        globe.addColorStop(0, '#ffffff');
        globe.addColorStop(0.55, mixHex('#8a6220', tint, brightness));
        globe.addColorStop(1, mixHex('#4a300b', '#f2b84b', brightness * 0.75));
        bCtx.beginPath();
        bCtx.arc(half, half, bulbR, 0, TAU);
        bCtx.fillStyle = globe;
        bCtx.fill();

        bCtx.restore();
      }
      next.push(c);
    }

    this.marqueeBulbCanvases = [next[0]!, next[1]!, next[2]!];
    this.marqueeBulbKey = cacheKey;
    this.marqueeBulbSizeCss = spriteCss;
  }

  private ensureStrobeCanvas(
    geo: WheelGeometry,
    dpr: number,
    cacheKey: string,
  ): void {
    if (this.strobeCanvas && this.strobeCacheKey === cacheKey) return;
    const strobeSizeCss = Math.ceil(geo.outerR * 2 + 8);
    const strobePx = Math.max(1, Math.round(strobeSizeCss * dpr));
    const buf = this.ensureCanvas(this.strobeCanvas, strobePx, strobePx);
    this.strobeCanvas = buf;
    this.strobeSizeCss = strobeSizeCss;
    if (!buf) return;

    const sCtx = buf.getContext('2d');
    if (!sCtx) return;

    const half = strobeSizeCss * 0.5;
    sCtx.save();
    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sCtx.clearRect(0, 0, strobeSizeCss, strobeSizeCss);
    sCtx.translate(half, half);

    const rows = [
      { count: 60, radFrac: 0.72, dotR: 1.45 },
      { count: 48, radFrac: 0.5, dotR: 2.15 },
      { count: 60, radFrac: 0.28, dotR: 1.45 },
    ];
    sCtx.fillStyle = '#dfe5ee';
    for (const row of rows) {
      const orbit = geo.wheelR + (geo.outerR - geo.wheelR) * row.radFrac;
      for (let s = 0; s < row.count; s++) {
        const th = (s / row.count) * TAU;
        sCtx.beginPath();
        sCtx.arc(Math.cos(th) * orbit, Math.sin(th) * orbit, row.dotR, 0, TAU);
        sCtx.fill();
      }
    }

    sCtx.restore();
    this.strobeCacheKey = cacheKey;
  }

  // ---------------------------------------------------------------------------
  // ROTATING WHEEL BODY (OFFSCREEN CACHED)
  // ---------------------------------------------------------------------------
  private drawRotorBody(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    wheelR: number,
    hubR: number,
    slices: readonly ResolvedSlice[],
    skin: WheelSkinId,
    theme: ThemeDefinition,
    paletteId: SlicePaletteId,
    accent: string,
    mysteryMode: boolean,
    revealedOptionId: string | null,
  ): void {
    const v = theme.cssVars;

    ctx.save();
    ctx.translate(cx, cy);

    if (slices.length === 0) {
      // Elegant blank wheel disc for empty state
      ctx.beginPath();
      ctx.arc(0, 0, wheelR, 0, TAU);
      const emptyGrad = ctx.createRadialGradient(0, 0, hubR * 0.4, 0, 0, wheelR);
      emptyGrad.addColorStop(0, v.bgSurfaceElevated);
      emptyGrad.addColorStop(1, v.bgBase);
      ctx.fillStyle = emptyGrad;
      ctx.fill();

      ctx.strokeStyle = hexAlpha(v.metalMid, 0.35);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, wheelR * 0.62, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // 1. Draw each sector wedge with skin-specific material finish
    const resolvedColors: string[] = [];
    const effectiveTextBg: string[] = [];
    const allowSliceInlay = slices.length <= 48;
    const isSingleSlice = slices.length === 1;

    for (let i = 0; i < slices.length; i++) {
      const slice = slices[i]!;
      const rawColor = resolveSliceColor(
        theme.id,
        paletteId,
        slice.logicalIndex ?? i,
        slice.logicalCount ?? slices.length,
        slice.option.color,
      );
      resolvedColors.push(rawColor);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, wheelR, slice.startAngle, slice.endAngle);
      ctx.closePath();

      const midAngle = (slice.startAngle + slice.endAngle) * 0.5;

      switch (skin) {
        case 'grand-roulette': {
          // Rich velvet radial sheen with subtle dark inner pocket shadow
          const grad = ctx.createRadialGradient(0, 0, hubR * 0.85, 0, 0, wheelR);
          grad.addColorStop(0, mixHex(rawColor, '#090405', 0.36));
          grad.addColorStop(0.28, mixHex(rawColor, '#000000', 0.14));
          grad.addColorStop(0.76, rawColor);
          grad.addColorStop(1, mixHex(rawColor, '#000000', 0.24));
          ctx.fillStyle = grad;
          ctx.fill();
          effectiveTextBg.push(mixHex(rawColor, '#000000', 0.08));
          break;
        }

        case 'marquee-vegas': {
          // Glossy candy-enamel sector with specular outer sheen band
          const grad = ctx.createRadialGradient(0, 0, hubR * 0.7, 0, 0, wheelR);
          grad.addColorStop(0, mixHex(rawColor, '#ffffff', 0.18));
          grad.addColorStop(0.55, rawColor);
          grad.addColorStop(0.84, mixHex(rawColor, '#ffffff', 0.14));
          grad.addColorStop(1, mixHex(rawColor, '#000000', 0.22));
          ctx.fillStyle = grad;
          ctx.fill();
          effectiveTextBg.push(rawColor);
          break;
        }

        case 'cyber-neon': {
          // Smoked translucent glass tinted toward neon edge filaments
          const glassInner = mixHex(rawColor, '#070b14', 0.82);
          const glassMid = mixHex(rawColor, '#0a101d', 0.66);
          const glassEdge = mixHex(rawColor, '#0f172a', 0.35);
          const grad = ctx.createRadialGradient(0, 0, hubR * 0.7, 0, 0, wheelR);
          grad.addColorStop(0, glassInner);
          grad.addColorStop(0.68, glassMid);
          grad.addColorStop(0.93, glassEdge);
          grad.addColorStop(1, mixHex(rawColor, '#ffffff', 0.2));
          ctx.fillStyle = grad;
          ctx.fill();

          // Laser-etched outer arc glow inside sector (skip per-slice clip above 48 slices)
          if (allowSliceInlay) {
            ctx.save();
            ctx.clip();
            const outerStart = isSingleSlice ? 0 : slice.startAngle + 0.008;
            const outerEnd = isSingleSlice ? TAU : slice.endAngle - 0.008;
            ctx.beginPath();
            ctx.arc(0, 0, wheelR - 3, outerStart, outerEnd);
            ctx.strokeStyle = hexAlpha(rawColor, 0.92);
            ctx.lineWidth = 3.2;
            ctx.stroke();

            const innerStart = isSingleSlice ? 0 : slice.startAngle + 0.015;
            const innerEnd = isSingleSlice ? TAU : slice.endAngle - 0.015;
            ctx.beginPath();
            ctx.arc(0, 0, wheelR - 7, innerStart, innerEnd);
            ctx.strokeStyle = hexAlpha(rawColor, 0.3);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }

          effectiveTextBg.push(glassMid);
          break;
        }

        case 'celestial-astrolabe': {
          // Deep observatory enamel with delicate starfield & orbital arc inlays
          const baseTone = mixHex(rawColor, '#090c18', theme.isLight ? 0.16 : 0.34);
          const grad = ctx.createRadialGradient(0, 0, hubR, 0, 0, wheelR);
          grad.addColorStop(0, mixHex(baseTone, '#060812', 0.32));
          grad.addColorStop(0.65, baseTone);
          grad.addColorStop(1, mixHex(baseTone, '#000000', 0.2));
          ctx.fillStyle = grad;
          ctx.fill();

          if (allowSliceInlay) {
            ctx.save();
            ctx.clip();
            // Fine engraved orbital inlay arcs
            ctx.strokeStyle = hexAlpha(v.metalLight, 0.18);
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.arc(0, 0, wheelR * 0.78, slice.startAngle, slice.endAngle);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, wheelR * 0.44, slice.startAngle, slice.endAngle);
            ctx.stroke();

            // Subtle deterministic constellation star dots
            const span = slice.endAngle - slice.startAngle;
            const starCount = Math.max(2, Math.min(6, Math.round(span * 5)));
            for (let st = 0; st < starCount; st++) {
              const sSeed = i * 31 + st * 17 + 3;
              const ang =
                slice.startAngle + span * (0.15 + 0.7 * seededRandom(sSeed));
              const rad =
                wheelR * (0.28 + 0.64 * seededRandom(sSeed + 99));
              const sx = Math.cos(ang) * rad;
              const sy = Math.sin(ang) * rad;
              const sr = 0.75 + seededRandom(sSeed + 201) * 0.95;
              ctx.fillStyle = hexAlpha(v.metalLight, 0.34);
              ctx.beginPath();
              ctx.arc(sx, sy, sr, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
          }

          effectiveTextBg.push(baseTone);
          break;
        }

        case 'porcelain-brass': {
          // Crisp matte ceramic glaze — softly luminous & clean
          const ceramicTone = mixHex(rawColor, '#fbf6ec', 0.12);
          const grad = ctx.createRadialGradient(
            Math.cos(midAngle) * wheelR * 0.2,
            Math.sin(midAngle) * wheelR * 0.2,
            hubR * 0.5,
            0,
            0,
            wheelR,
          );
          grad.addColorStop(0, mixHex(ceramicTone, '#ffffff', 0.12));
          grad.addColorStop(0.75, ceramicTone);
          grad.addColorStop(1, mixHex(ceramicTone, '#2b1e14', 0.14));
          ctx.fillStyle = grad;
          ctx.fill();

          if (allowSliceInlay) {
            // Subtle fine ceramic inner hairline ring
            ctx.save();
            ctx.clip();
            ctx.strokeStyle = hexAlpha(v.metalLight, 0.35);
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(0, 0, wheelR * 0.91, slice.startAngle, slice.endAngle);
            ctx.stroke();
            ctx.restore();
          }

          effectiveTextBg.push(ceramicTone);
          break;
        }

        case 'vinyl-turntable': {
          // Pressed vinyl matte sheen + concentric micro-grooves
          const vinylTone = mixHex(rawColor, '#111318', 0.24);
          const grad = ctx.createRadialGradient(0, 0, hubR, 0, 0, wheelR);
          grad.addColorStop(0, mixHex(vinylTone, '#000000', 0.2));
          grad.addColorStop(0.55, vinylTone);
          grad.addColorStop(1, mixHex(vinylTone, '#000000', 0.26));
          ctx.fillStyle = grad;
          ctx.fill();
          effectiveTextBg.push(vinylTone);
          break;
        }
      }

      ctx.restore();
    }

    // Fast continuous ring replacements for dense (>48 slice) inlay skins
    if (!allowSliceInlay) {
      if (skin === 'cyber-neon') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, wheelR - 3, 0, TAU);
        ctx.strokeStyle = hexAlpha(accent, 0.85);
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      } else if (skin === 'celestial-astrolabe') {
        ctx.save();
        ctx.strokeStyle = hexAlpha(v.metalLight, 0.18);
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(0, 0, wheelR * 0.78, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, wheelR * 0.44, 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else if (skin === 'porcelain-brass') {
        ctx.save();
        ctx.strokeStyle = hexAlpha(v.metalLight, 0.35);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(0, 0, wheelR * 0.91, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Skin-specific full-face rotor textures (e.g. vinyl grooves, roulette pocket ring)
    if (skin === 'vinyl-turntable') {
      // Concentric LP micro-groove rings across entire platter
      ctx.save();
      for (let r = hubR * 1.42; r < wheelR - 3; r += 3.2) {
        const isTrackGap = Math.abs((r - wheelR * 0.56)) < 1.8 || Math.abs((r - wheelR * 0.78)) < 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.strokeStyle = isTrackGap
          ? 'rgba(0, 0, 0, 0.34)'
          : r % 6.4 < 3.2
            ? 'rgba(255, 255, 255, 0.065)'
            : 'rgba(0, 0, 0, 0.14)';
        ctx.lineWidth = isTrackGap ? 1.4 : 0.75;
        ctx.stroke();
      }
      // Classic LP diagonal specular light wedges (anisotropic vinyl reflection)
      const sheenAngles = [-Math.PI * 0.72, Math.PI * 0.28];
      for (const ang of sheenAngles) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, wheelR, ang - 0.24, ang + 0.24);
        ctx.closePath();
        const sg = ctx.createRadialGradient(0, 0, hubR, 0, 0, wheelR);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(0.55, 'rgba(255,255,255,0.08)');
        sg.addColorStop(1, 'rgba(255,255,255,0.015)');
        ctx.fillStyle = sg;
        ctx.fill();
      }
      ctx.restore();
    } else if (skin === 'grand-roulette') {
      // Subtle recessed roulette number-track brass inlay ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, wheelR * 0.945, 0, TAU);
      ctx.strokeStyle = hexAlpha(v.metalLight, 0.38);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, hubR * 1.38, 0, TAU);
      ctx.strokeStyle = hexAlpha(v.metalMid, 0.65);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Slice Dividers (distinct geometry per skin; scaled cleanly for dense 36–500 slice wheels)
    if (slices.length > 1) {
      const dividerScale =
        slices.length > 120
          ? 0.42
          : slices.length > 60
            ? 0.58
            : slices.length > 36
              ? 0.78
              : 1;
      const dividerStartR =
        slices.length > 120
          ? hubR + (wheelR - hubR) * 0.45
          : slices.length > 60
            ? hubR + (wheelR - hubR) * 0.28
            : slices.length > 36
              ? hubR * 1.16
              : hubR * 0.95;
      const denseDividers = slices.length > 60;

      for (let i = 0; i < slices.length; i++) {
        const slice = slices[i]!;
        const angle = slice.startAngle;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x0 = cos * dividerStartR;
        const y0 = sin * dividerStartR;
        const x1 = cos * wheelR;
        const y1 = sin * wheelR;

        ctx.save();
        switch (skin) {
          case 'grand-roulette': {
            // 3-layer beveled brass fret
            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
              ctx.lineWidth = 3.4 * dividerScale;
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = v.metalMid;
            ctx.lineWidth = Math.max(0.6, 2 * dividerScale);
            ctx.stroke();

            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = hexAlpha(v.metalLight, 0.78);
              ctx.lineWidth = 0.75 * dividerScale;
              ctx.stroke();
            }
            break;
          }

          case 'marquee-vegas': {
            // Bold showtime gold-and-white divider
            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
              ctx.lineWidth = 3.2 * dividerScale;
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = '#fff5d6';
            ctx.lineWidth = Math.max(0.6, 1.6 * dividerScale);
            ctx.stroke();
            break;
          }

          case 'cyber-neon': {
            // Laser-etched glowing neon edge filament
            const edgeCol = resolvedColors[i] ?? accent;
            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = hexAlpha(edgeCol, 0.42);
              ctx.lineWidth = 4.2 * dividerScale;
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = mixHex(edgeCol, '#ffffff', 0.45);
            ctx.lineWidth = Math.max(0.55, 1.25 * dividerScale);
            ctx.stroke();
            break;
          }

          case 'celestial-astrolabe': {
            // Fine antique brass meridian lines
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = hexAlpha(v.metalMid, 0.88);
            ctx.lineWidth = Math.max(0.55, 1.4 * dividerScale);
            ctx.stroke();

            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = hexAlpha(v.metalLight, 0.6);
              ctx.lineWidth = 0.6 * dividerScale;
              ctx.stroke();
            }
            break;
          }

          case 'porcelain-brass': {
            // Crisp hairline gold-leaf dividers
            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = hexAlpha(v.metalDark, 0.45);
              ctx.lineWidth = 1.8 * dividerScale;
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = v.metalLight;
            ctx.lineWidth = Math.max(0.55, 1.05 * dividerScale);
            ctx.stroke();
            break;
          }

          case 'vinyl-turntable': {
            // Clean track-separator groove with subtle silver pinstripe
            if (!denseDividers) {
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
              ctx.lineWidth = 2.2 * dividerScale;
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.strokeStyle = 'rgba(225, 232, 242, 0.42)';
            ctx.lineWidth = Math.max(0.5, 0.85 * dividerScale);
            ctx.stroke();
            break;
          }
        }
        ctx.restore();
      }
    }

    // 4. Radially-aligned crisp slice typography + nested-wheel glyph
    this.drawSliceLabels(
      ctx,
      wheelR,
      hubR,
      slices,
      effectiveTextBg,
      skin,
      mysteryMode,
      revealedOptionId,
    );

    // 5. Rim pegs at every slice boundary
    this.drawRotorPegs(ctx, wheelR, slices, resolvedColors, skin, theme, accent);

    ctx.restore();
  }

  private drawSliceLabels(
    ctx: CanvasRenderingContext2D,
    wheelR: number,
    hubR: number,
    slices: readonly ResolvedSlice[],
    effectiveTextBg: readonly string[],
    skin: WheelSkinId,
    mysteryMode: boolean,
    revealedOptionId: string | null,
  ): void {
    const innerTextR = hubR + Math.max(14, wheelR * 0.11);
    const outerTextR = wheelR - Math.max(16, wheelR * 0.085);
    const availableLen = Math.max(20, outerTextR - innerTextR);
    const midR = (innerTextR + outerTextR) * 0.5;

    for (let i = 0; i < slices.length; i++) {
      const slice = slices[i]!;
      const span = slice.endAngle - slice.startAngle;
      const midAngle = (slice.startAngle + slice.endAngle) * 0.5;

      // Available vertical thickness inside the wedge at mid-radius
      const chordHeight = 2 * midR * Math.sin(Math.min(span, Math.PI * 0.5) * 0.5);
      if (chordHeight < 8.5) {
        // Ultra-dense slice (<8.5px chord): skip cramped text to avoid illegible overlap
        continue;
      }

      const maxFontFromRadius = Math.max(12, wheelR * 0.088);
      const maxFontFromChord = chordHeight * 0.56;
      const countScale =
        slices.length <= 6
          ? 1
          : slices.length <= 12
            ? 0.92
            : slices.length <= 24
              ? 0.82
              : 0.72;
      const fontSize = Math.max(
        8.5,
        Math.min(18.5, maxFontFromRadius * countScale, maxFontFromChord),
      );

      const bgHex = effectiveTextBg[i] ?? '#1a1a1a';
      const textColor = getReadableSliceTextColor(bgHex);
      const isDarkText = textColor === '#140e0d';
      const isMysteryHidden = mysteryMode && slice.option.id !== revealedOptionId;
      const isNestedWheel = !isMysteryHidden && slice.option.kind === 'wheel';
      const glyphReserve = isNestedWheel ? fontSize * 1.45 : 0;

      ctx.save();
      ctx.rotate(midAngle);

      const fontFamily = "'Plus Jakarta Sans Variable', system-ui, -apple-system, sans-serif";
      ctx.textBaseline = 'middle';

      if (isMysteryHidden) {
        const mysteryFont = Math.max(
          10,
          Math.min(23, fontSize * 1.24, chordHeight * 0.72),
        );
        const mysteryR = midR + availableLen * 0.12;
        ctx.restore();
        ctx.save();
        ctx.translate(Math.cos(midAngle) * mysteryR, Math.sin(midAngle) * mysteryR);
        ctx.rotate(midAngle + Math.PI * 0.5);
        ctx.font = `700 ${mysteryFont.toFixed(1)}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = isDarkText
          ? 'rgba(255, 255, 255, 0.22)'
          : 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = skin === 'cyber-neon' ? 4 : 2;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0.75;
        ctx.fillStyle = hexAlpha(textColor, 0.92);
        ctx.fillText('?', 0, 0);
        ctx.restore();
        continue;
      }

      ctx.font = `600 ${fontSize.toFixed(1)}px ${fontFamily}`;
      ctx.textAlign = 'right';

      const maxTextWidth = availableLen - glyphReserve;
      const label = truncateTextToFit(ctx, slice.option.label, maxTextWidth);

      if (label.length > 0) {
        // Subtle crisp shadow for ink legibility over glossy/textured sectors
        ctx.shadowColor = isDarkText
          ? 'rgba(255, 255, 255, 0.22)'
          : 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = skin === 'cyber-neon' ? 4 : 2;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0.75;
        ctx.fillStyle = textColor;

        const textAnchorX = outerTextR - (isNestedWheel ? glyphReserve * 0.92 : 0);
        ctx.fillText(label, textAnchorX, 0);

        if (isNestedWheel) {
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          const glyphR = Math.max(3.2, Math.min(5.4, fontSize * 0.3));
          drawNestedWheelGlyph(
            ctx,
            outerTextR - glyphR * 1.55,
            0,
            glyphR,
            hexAlpha(textColor, 0.88),
          );
        }
      }

      ctx.restore();
    }
  }

  private drawRotorPegs(
    ctx: CanvasRenderingContext2D,
    wheelR: number,
    slices: readonly ResolvedSlice[],
    resolvedColors: readonly string[],
    skin: WheelSkinId,
    theme: ThemeDefinition,
    accent: string,
  ): void {
    // Skip orphan peg on 1-slice wheels
    if (slices.length <= 1) return;

    const v = theme.cssVars;
    // Cap/decimate pegs above 60 slices so pegs never fuse into a muddy band
    const pegStep = slices.length > 60 ? Math.ceil(slices.length / 60) : 1;
    const pegR =
      slices.length > 36
        ? 2.1
        : slices.length > 20
          ? 2.8
          : Math.max(3.2, Math.min(4.8, wheelR * 0.022));
    const orbitR = wheelR - pegR * 0.85;

    for (let i = 0; i < slices.length; i += pegStep) {
      const slice = slices[i]!;
      const angle = slice.startAngle;
      const px = Math.cos(angle) * orbitR;
      const py = Math.sin(angle) * orbitR;

      ctx.save();
      ctx.translate(px, py);

      switch (skin) {
        case 'cyber-neon': {
          // Glowing diamond LED node
          const col = resolvedColors[i] ?? accent;
          ctx.rotate(angle + Math.PI * 0.25);
          ctx.fillStyle = hexAlpha(col, 0.35);
          ctx.fillRect(-pegR * 1.25, -pegR * 1.25, pegR * 2.5, pegR * 2.5);
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-pegR * 0.6, -pegR * 0.6, pegR * 1.2, pegR * 1.2);
          break;
        }

        case 'celestial-astrolabe': {
          // Tiny gilded celestial orb with dark collar
          ctx.beginPath();
          ctx.arc(0, 0, pegR * 1.15, 0, TAU);
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fill();
          const g = ctx.createRadialGradient(-pegR * 0.3, -pegR * 0.3, 0.2, 0, 0, pegR);
          g.addColorStop(0, v.metalLight);
          g.addColorStop(0.6, v.metalMid);
          g.addColorStop(1, v.metalDark);
          ctx.beginPath();
          ctx.arc(0, 0, pegR * 0.9, 0, TAU);
          ctx.fillStyle = g;
          ctx.fill();
          break;
        }

        case 'porcelain-brass': {
          // Flat-topped gold-leaf rivet
          ctx.beginPath();
          ctx.arc(0, 0, pegR * 0.95, 0, TAU);
          ctx.fillStyle = v.metalMid;
          ctx.fill();
          ctx.strokeStyle = v.metalLight;
          ctx.lineWidth = 0.9;
          ctx.stroke();
          break;
        }

        case 'vinyl-turntable': {
          // Machined brushed aluminum index pin
          const g = ctx.createRadialGradient(-pegR * 0.3, -pegR * 0.3, 0.2, 0, 0, pegR);
          g.addColorStop(0, '#f8fafc');
          g.addColorStop(0.55, '#9ca3af');
          g.addColorStop(1, '#374151');
          ctx.beginPath();
          ctx.arc(0, 0, pegR * 0.85, 0, TAU);
          ctx.fillStyle = g;
          ctx.fill();
          break;
        }

        case 'marquee-vegas': {
          // Bright chrome stud pin
          ctx.beginPath();
          ctx.arc(0, 0, pegR * 1.12, 0, TAU);
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fill();
          const g = ctx.createRadialGradient(-pegR * 0.35, -pegR * 0.35, 0.3, 0, 0, pegR);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.5, '#f2d98d');
          g.addColorStop(1, '#7a5a1a');
          ctx.beginPath();
          ctx.arc(0, 0, pegR * 0.95, 0, TAU);
          ctx.fillStyle = g;
          ctx.fill();
          break;
        }

        case 'grand-roulette':
        default: {
          // Turned spherical brass peg with contact shadow
          ctx.beginPath();
          ctx.arc(0.8, 1.1, pegR * 1.05, 0, TAU);
          ctx.fillStyle = 'rgba(0,0,0,0.48)';
          ctx.fill();
          const g = ctx.createRadialGradient(-pegR * 0.32, -pegR * 0.32, 0.2, 0, 0, pegR);
          g.addColorStop(0, v.metalLight);
          g.addColorStop(0.52, v.metalMid);
          g.addColorStop(1, v.metalDark);
          ctx.beginPath();
          ctx.arc(0, 0, pegR, 0, TAU);
          ctx.fillStyle = g;
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // STATIONARY OUTER BEZELS (OFFSCREEN CACHED) & LIVE ANIMATED OVERLAYS
  // ---------------------------------------------------------------------------
  private drawStaticBezel(
    ctx: CanvasRenderingContext2D,
    geo: WheelGeometry,
    skin: WheelSkinId,
    theme: ThemeDefinition,
    accent: string,
  ): void {
    const { cx, cy, outerR, wheelR, pointerPivotY } = geo;
    const v = theme.cssVars;

    ctx.save();
    ctx.translate(cx, cy);

    // Ambient ground drop shadow beneath the entire wheel instrument (rasterized once!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, outerR * 0.035, outerR * 1.015, 0, TAU);
    ctx.shadowColor = theme.isLight ? 'rgba(30, 18, 10, 0.22)' : 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = outerR * 0.14;
    ctx.shadowOffsetY = outerR * 0.04;
    ctx.fillStyle = 'rgba(0,0,0,0.01)';
    ctx.fill();
    ctx.restore();

    switch (skin) {
      case 'grand-roulette': {
        // Tiered lacquered mahogany outer bowl
        const mahoganyDark = mixHex('#1e0907', v.bgBase, 0.32);
        const mahoganyMid = mixHex('#4a1912', v.bgRadial, 0.28);
        const mahoganyHi = mixHex('#782d1e', v.metalMid, 0.22);

        const bowlGrad = ctx.createRadialGradient(
          -outerR * 0.25,
          -outerR * 0.28,
          wheelR * 0.7,
          0,
          0,
          outerR,
        );
        bowlGrad.addColorStop(0, mahoganyHi);
        bowlGrad.addColorStop(0.55, mahoganyMid);
        bowlGrad.addColorStop(0.92, mahoganyDark);
        bowlGrad.addColorStop(1, '#120504');

        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, TAU);
        ctx.fillStyle = bowlGrad;
        ctx.fill();

        // Outer gold trim ring
        ctx.beginPath();
        ctx.arc(0, 0, outerR - 1.5, 0, TAU);
        ctx.strokeStyle = hexAlpha(v.metalMid, 0.65);
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Stepped mahogany inner ledge
        const midRimR = (outerR + wheelR) * 0.52;
        ctx.beginPath();
        ctx.arc(0, 0, midRimR, 0, TAU);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, midRimR - 1, 0, TAU);
        ctx.strokeStyle = hexAlpha(v.metalLight, 0.28);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Brushed metallic inner bezel ring
        const innerRingGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
        innerRingGrad.addColorStop(0, v.metalLight);
        innerRingGrad.addColorStop(0.35, v.metalMid);
        innerRingGrad.addColorStop(0.7, v.metalDark);
        innerRingGrad.addColorStop(1, v.metalMid);

        ctx.beginPath();
        ctx.arc(0, 0, wheelR + (outerR - wheelR) * 0.36, 0, TAU);
        ctx.fillStyle = innerRingGrad;
        ctx.fill();

        // 8 brass diamond canoe deflectors around the mahogany bowl
        const deflectorOrbit = (outerR + wheelR) * 0.52;
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * TAU + Math.PI / 8;
          ctx.save();
          ctx.rotate(ang);
          ctx.translate(deflectorOrbit, 0);
          ctx.beginPath();
          ctx.moveTo(0, -6.5);
          ctx.lineTo(3.2, 0);
          ctx.lineTo(0, 6.5);
          ctx.lineTo(-3.2, 0);
          ctx.closePath();
          ctx.fillStyle = v.metalLight;
          ctx.fill();
          ctx.strokeStyle = v.metalDark;
          ctx.lineWidth = 0.9;
          ctx.stroke();
          ctx.restore();
        }
        break;
      }

      case 'marquee-vegas': {
        // Scalloped showtime marquee bezel (cached static polygon + 24 brass bulb sockets)
        const bulbCount = 24;
        const scallopAmp = outerR * 0.022;
        const baseR = outerR - scallopAmp;

        ctx.beginPath();
        const steps = bulbCount * 10;
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * TAU;
          const r = baseR + scallopAmp * Math.abs(Math.cos(theta * (bulbCount * 0.5)));
          const x = Math.cos(theta) * r;
          const y = Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        const bezelGrad = ctx.createRadialGradient(0, 0, wheelR, 0, 0, outerR);
        bezelGrad.addColorStop(0, mixHex(accent, '#12090d', 0.55));
        bezelGrad.addColorStop(0.55, mixHex(v.bgSurfaceElevated, '#1a0c10', 0.45));
        bezelGrad.addColorStop(1, '#12080a');
        ctx.fillStyle = bezelGrad;
        ctx.fill();

        ctx.strokeStyle = v.metalMid;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Inner chrome ring
        ctx.beginPath();
        ctx.arc(0, 0, wheelR + (outerR - wheelR) * 0.25, 0, TAU);
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 24 static dark brass bulb sockets (live bulb sprites composite cleanly on top)
        const bulbOrbit = (outerR + wheelR) * 0.51;
        const bulbR = Math.max(3.6, (outerR - wheelR) * 0.26);
        ctx.fillStyle = '#291c0d';
        for (let b = 0; b < bulbCount; b++) {
          const theta = (b / bulbCount) * TAU - Math.PI * 0.5;
          ctx.beginPath();
          ctx.arc(Math.cos(theta) * bulbOrbit, Math.sin(theta) * bulbOrbit, bulbR * 1.25, 0, TAU);
          ctx.fill();
        }
        break;
      }

      case 'cyber-neon': {
        // Dark anodized carbon housing + static 72-tick holographic degree ring
        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, TAU);
        const hudBg = ctx.createRadialGradient(0, 0, wheelR * 0.9, 0, 0, outerR);
        hudBg.addColorStop(0, '#070b14');
        hudBg.addColorStop(0.75, '#0b1222');
        hudBg.addColorStop(1, '#04070e');
        ctx.fillStyle = hudBg;
        ctx.fill();

        // Outer neon perimeter contour
        ctx.beginPath();
        ctx.arc(0, 0, outerR - 1.5, 0, TAU);
        ctx.strokeStyle = hexAlpha(accent, 0.65);
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 72 holographic degree ticks around the inner HUD bezel
        const tickOuter = wheelR + (outerR - wheelR) * 0.62;
        for (let t = 0; t < 72; t++) {
          const ang = (t / 72) * TAU;
          const isMajor = t % 6 === 0;
          const tickInner = wheelR + (outerR - wheelR) * (isMajor ? 0.22 : 0.36);
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * tickInner, Math.sin(ang) * tickInner);
          ctx.lineTo(Math.cos(ang) * tickOuter, Math.sin(ang) * tickOuter);
          ctx.strokeStyle = isMajor
            ? hexAlpha(accent, 0.92)
            : hexAlpha(v.metalLight, 0.32);
          ctx.lineWidth = isMajor ? 1.6 : 0.85;
          ctx.stroke();
        }
        break;
      }

      case 'celestial-astrolabe': {
        // Concentric engraved observatory brass rings with degree graduations
        const ringBg = ctx.createRadialGradient(0, 0, wheelR, 0, 0, outerR);
        ringBg.addColorStop(0, mixHex(v.metalDark, '#12101a', 0.55));
        ringBg.addColorStop(0.5, '#141320');
        ringBg.addColorStop(0.84, mixHex(v.metalDark, '#1f170b', 0.4));
        ringBg.addColorStop(1, v.metalMid);

        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, TAU);
        ctx.fillStyle = ringBg;
        ctx.fill();

        // Outer & middle engraved brass fillets
        ctx.beginPath();
        ctx.arc(0, 0, outerR - 2, 0, TAU);
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, wheelR + (outerR - wheelR) * 0.2, 0, TAU);
        ctx.strokeStyle = v.metalMid;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 120 fine astrolabe degree graduations
        const rIn = wheelR + (outerR - wheelR) * 0.26;
        for (let g = 0; g < 120; g++) {
          const ang = (g / 120) * TAU;
          const isCardinal = g % 30 === 0;
          const isMajor = g % 10 === 0;
          const rOut =
            wheelR +
            (outerR - wheelR) * (isCardinal ? 0.82 : isMajor ? 0.72 : 0.52);
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * rIn, Math.sin(ang) * rIn);
          ctx.lineTo(Math.cos(ang) * rOut, Math.sin(ang) * rOut);
          ctx.strokeStyle = isCardinal
            ? v.metalLight
            : hexAlpha(v.metalMid, isMajor ? 0.85 : 0.42);
          ctx.lineWidth = isCardinal ? 1.8 : isMajor ? 1.2 : 0.65;
          ctx.stroke();
        }

        // 12 zodiac-division gilded dots around outer perimeter
        const dotR = wheelR + (outerR - wheelR) * 0.78;
        for (let d = 0; d < 12; d++) {
          const ang = (d / 12) * TAU;
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * dotR, Math.sin(ang) * dotR, 2.2, 0, TAU);
          ctx.fillStyle = v.metalLight;
          ctx.fill();
        }
        break;
      }

      case 'porcelain-brass': {
        // Scalloped Art Deco sunburst porcelain & brushed-brass rim
        const decoCount = 36;
        const amp = outerR * 0.015;
        const base = outerR - amp;
        ctx.beginPath();
        const totalPts = decoCount * 6;
        for (let i = 0; i <= totalPts; i++) {
          const th = (i / totalPts) * TAU;
          const r = base + amp * Math.abs(Math.sin(th * decoCount * 0.5));
          const x = Math.cos(th) * r;
          const y = Math.sin(th) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        const rimGrad = ctx.createRadialGradient(-outerR * 0.2, -outerR * 0.2, wheelR * 0.9, 0, 0, outerR);
        rimGrad.addColorStop(0, '#fdf9f0');
        rimGrad.addColorStop(0.75, '#efe5d2');
        rimGrad.addColorStop(1, '#d9c7a7');
        ctx.fillStyle = rimGrad;
        ctx.fill();

        ctx.strokeStyle = v.metalMid;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Fine Art Deco radial sunburst flutes etched into the porcelain rim
        const fluteIn = wheelR + (outerR - wheelR) * 0.2;
        const fluteOut = outerR - (outerR - wheelR) * 0.2;
        for (let f = 0; f < decoCount; f++) {
          const th = (f / decoCount) * TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(th) * fluteIn, Math.sin(th) * fluteIn);
          ctx.lineTo(Math.cos(th) * fluteOut, Math.sin(th) * fluteOut);
          ctx.strokeStyle = hexAlpha(v.metalMid, 0.52);
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Brushed-brass inner collar
        ctx.beginPath();
        ctx.arc(0, 0, wheelR + (outerR - wheelR) * 0.18, 0, TAU);
        ctx.strokeStyle = v.metalMid;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, wheelR + (outerR - wheelR) * 0.18, 0, TAU);
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1;
        ctx.stroke();
        break;
      }

      case 'vinyl-turntable': {
        // Brushed aluminum hi-fi platter rim (strobe dots composite live from strobeCanvas)
        const aluGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
        aluGrad.addColorStop(0, '#e5e9f0');
        aluGrad.addColorStop(0.28, '#9aa3b0');
        aluGrad.addColorStop(0.55, '#59616e');
        aluGrad.addColorStop(0.8, '#bcc4d0');
        aluGrad.addColorStop(1, '#464d59');

        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, TAU);
        ctx.fillStyle = aluGrad;
        ctx.fill();

        // Recessed dark platter moat
        ctx.beginPath();
        ctx.arc(0, 0, outerR - (outerR - wheelR) * 0.14, 0, TAU);
        ctx.fillStyle = '#1b1f26';
        ctx.fill();

        // Inner machined chrome lip
        ctx.beginPath();
        ctx.arc(0, 0, wheelR + 2, 0, TAU);
        ctx.strokeStyle = '#d1d8e3';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Static hi-fi tonearm boom & gimbal pivot base (cached on bezelCanvas)
        const gimbalX = outerR * 0.74;
        const gimbalY = -outerR * 0.72;
        const headX = 0;
        const headY = pointerPivotY - cy + 4;

        ctx.beginPath();
        ctx.moveTo(gimbalX, gimbalY);
        ctx.quadraticCurveTo(outerR * 0.44, -outerR * 1.03, headX + 6, headY + 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.42)';
        ctx.lineWidth = 7.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(gimbalX, gimbalY);
        ctx.quadraticCurveTo(outerR * 0.44, -outerR * 1.03, headX + 6, headY + 2);
        ctx.strokeStyle = '#d1d8e3';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(gimbalX, gimbalY, outerR * 0.085, 0, TAU);
        ctx.fillStyle = '#242933';
        ctx.fill();
        ctx.strokeStyle = '#c8d0dc';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(gimbalX, gimbalY, outerR * 0.04, 0, TAU);
        ctx.fillStyle = '#e5e9f0';
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  private drawLiveBezelOverlay(
    ctx: CanvasRenderingContext2D,
    geo: WheelGeometry,
    params: WheelRenderParams,
    accent: string,
  ): void {
    const { cx, cy, outerR, wheelR } = geo;

    if (params.skin === 'marquee-vegas') {
      const sprites = this.marqueeBulbCanvases;
      if (!sprites) return;
      const bulbCount = 24;
      const bulbOrbit = (outerR + wheelR) * 0.51;
      const spriteSize = this.marqueeBulbSizeCss;
      const halfSprite = spriteSize * 0.5;

      for (let b = 0; b < bulbCount; b++) {
        const theta = (b / bulbCount) * TAU - Math.PI * 0.5;
        const bx = cx + Math.cos(theta) * bulbOrbit;
        const by = cy + Math.sin(theta) * bulbOrbit;

        let spriteIdx: 0 | 1 | 2 = 2;
        if (!params.reducedMotion) {
          if (params.spinState === 'won') {
            const phase = (b + Math.floor(params.timeSec * 12)) % 2;
            spriteIdx = phase === 0 ? 2 : 0;
          } else if (params.spinState === 'spinning') {
            const speed = 5 + params.velocityNorm * 14;
            const wave = Math.sin(theta * 3 - params.timeSec * speed);
            const brightness = 0.45 + 0.55 * (0.5 + 0.5 * wave);
            spriteIdx = brightness >= 0.82 ? 2 : brightness >= 0.6 ? 1 : 0;
          } else {
            const wave = Math.sin(theta * 4 - params.timeSec * 2.2);
            const brightness = 0.58 + 0.42 * (0.5 + 0.5 * wave);
            spriteIdx = brightness >= 0.85 ? 2 : brightness >= 0.68 ? 1 : 0;
          }
        }

        ctx.drawImage(
          sprites[spriteIdx],
          bx - halfSprite,
          by - halfSprite,
          spriteSize,
          spriteSize,
        );
      }
      return;
    }

    if (params.skin === 'cyber-neon') {
      ctx.save();
      ctx.translate(cx, cy);
      const hudArcR = outerR - (outerR - wheelR) * 0.22;
      const hudSweep = params.reducedMotion
        ? 0
        : params.timeSec * (params.spinState === 'spinning' ? 1.8 : 0.28);
      ctx.strokeStyle = hexAlpha(accent, params.spinState === 'spinning' ? 0.8 : 0.45);
      ctx.lineWidth = 2.4;
      for (let q = 0; q < 4; q++) {
        const a0 = hudSweep + (q * Math.PI) / 2 + 0.18;
        const a1 = hudSweep + ((q + 1) * Math.PI) / 2 - 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, hudArcR, a0, a1);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (params.skin === 'vinyl-turntable' && this.strobeCanvas) {
      const halfStrobe = this.strobeSizeCss * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(params.rotationRad * 0.45);
      ctx.drawImage(
        this.strobeCanvas,
        -halfStrobe,
        -halfStrobe,
        this.strobeSizeCss,
        this.strobeSizeCss,
      );
      ctx.restore();
    }
  }

  private drawInnerRimOverlay(
    ctx: CanvasRenderingContext2D,
    geo: WheelGeometry,
    skin: WheelSkinId,
    theme: ThemeDefinition,
    accent: string,
  ): void {
    const { cx, cy, wheelR } = geo;
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle inner rim vignette so wheel feels recessed inside its bezel
    const rimShadow = ctx.createRadialGradient(0, 0, wheelR * 0.88, 0, 0, wheelR);
    rimShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    rimShadow.addColorStop(1, theme.isLight ? 'rgba(25, 16, 8, 0.18)' : 'rgba(0, 0, 0, 0.34)');
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, 0, TAU);
    ctx.fillStyle = rimShadow;
    ctx.fill();

    // Crisp rim outline
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, 0, TAU);
    ctx.strokeStyle =
      skin === 'cyber-neon'
        ? hexAlpha(accent, 0.72)
        : skin === 'vinyl-turntable'
          ? 'rgba(220, 228, 238, 0.45)'
          : hexAlpha(theme.cssVars.metalLight, 0.4);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // CENTER HUB MEDALLIONS (OFFSCREEN CACHED, UNIQUE PER SKIN)
  // ---------------------------------------------------------------------------
  private drawStaticHub(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    hubR: number,
    skin: WheelSkinId,
    theme: ThemeDefinition,
    accent: string,
  ): void {
    const v = theme.cssVars;

    ctx.save();
    ctx.translate(cx, cy);

    // Hub drop shadow (unrotated for static skins; vinyl draws its shadow before rotating)
    if (skin !== 'vinyl-turntable') {
      ctx.beginPath();
      ctx.arc(0, 2, hubR * 1.12, 0, TAU);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fill();
    }

    switch (skin) {
      case 'grand-roulette': {
        // Knurled brass center compass turret
        const knurlCount = 32;
        ctx.beginPath();
        for (let i = 0; i < knurlCount * 2; i++) {
          const ang = (i / (knurlCount * 2)) * TAU;
          const r = i % 2 === 0 ? hubR * 1.07 : hubR * 0.99;
          const x = Math.cos(ang) * r;
          const y = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        const knurlGrad = ctx.createLinearGradient(-hubR, -hubR, hubR, hubR);
        knurlGrad.addColorStop(0, v.metalLight);
        knurlGrad.addColorStop(0.5, v.metalMid);
        knurlGrad.addColorStop(1, v.metalDark);
        ctx.fillStyle = knurlGrad;
        ctx.fill();

        // Dark recessed enamel collar
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.84, 0, TAU);
        ctx.fillStyle = v.bgBase;
        ctx.fill();

        // Stepped brass inner turret dome
        const dome = ctx.createRadialGradient(-hubR * 0.25, -hubR * 0.25, 1, 0, 0, hubR * 0.72);
        dome.addColorStop(0, v.metalLight);
        dome.addColorStop(0.52, v.metalMid);
        dome.addColorStop(1, v.metalDark);
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.72, 0, TAU);
        ctx.fillStyle = dome;
        ctx.fill();

        // 4-point compass cross + center jewel
        ctx.strokeStyle = v.bgBase;
        ctx.lineWidth = 1.6;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * hubR * 0.26, Math.sin(a) * hubR * 0.26);
          ctx.lineTo(Math.cos(a) * hubR * 0.62, Math.sin(a) * hubR * 0.62);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.24, 0, TAU);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      }

      case 'marquee-vegas': {
        // Sunburst showtime medallion
        const rays = 16;
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 1.08, 0, TAU);
        ctx.fillStyle = '#24140a';
        ctx.fill();

        for (let i = 0; i < rays; i++) {
          const a0 = (i / rays) * TAU;
          const a1 = ((i + 0.5) / rays) * TAU;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, hubR * 1.02, a0, a1);
          ctx.closePath();
          ctx.fillStyle = i % 2 === 0 ? v.metalLight : v.metalMid;
          ctx.fill();
        }

        // Glossy domed accent center button
        const btn = ctx.createRadialGradient(-hubR * 0.25, -hubR * 0.3, 1, 0, 0, hubR * 0.7);
        btn.addColorStop(0, mixHex(accent, '#ffffff', 0.45));
        btn.addColorStop(0.55, accent);
        btn.addColorStop(1, mixHex(accent, '#000000', 0.42));
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.68, 0, TAU);
        ctx.fillStyle = btn;
        ctx.fill();
        ctx.strokeStyle = '#fff5d6';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }

      case 'cyber-neon': {
        // Chamfered octagonal dark core + glowing neon rings
        const sides = 8;
        ctx.beginPath();
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * TAU + Math.PI / 8;
          const x = Math.cos(a) * hubR * 1.08;
          const y = Math.sin(a) * hubR * 1.08;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = '#070b14';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Inner glowing ring
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.66, 0, TAU);
        ctx.strokeStyle = hexAlpha(accent, 0.88);
        ctx.lineWidth = 2;
        ctx.stroke();

        // Core plasma dot + crosshair
        ctx.strokeStyle = hexAlpha('#ffffff', 0.55);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hubR * 0.48, 0);
        ctx.lineTo(-hubR * 0.22, 0);
        ctx.moveTo(hubR * 0.22, 0);
        ctx.lineTo(hubR * 0.48, 0);
        ctx.moveTo(0, -hubR * 0.48);
        ctx.lineTo(0, -hubR * 0.22);
        ctx.moveTo(0, hubR * 0.22);
        ctx.lineTo(0, hubR * 0.48);
        ctx.stroke();

        const coreGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, hubR * 0.34);
        coreGlow.addColorStop(0, '#ffffff');
        coreGlow.addColorStop(0.5, accent);
        coreGlow.addColorStop(1, hexAlpha(accent, 0));
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.34, 0, TAU);
        ctx.fill();
        break;
      }

      case 'celestial-astrolabe': {
        // Observatory compass-rose & crescent medallion
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 1.08, 0, TAU);
        ctx.fillStyle = '#0e101c';
        ctx.fill();
        ctx.strokeStyle = v.metalMid;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 8-point gilded compass star
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * TAU;
          const len = k % 2 === 0 ? hubR * 0.92 : hubR * 0.64;
          const halfW = k % 2 === 0 ? hubR * 0.16 : hubR * 0.12;
          ctx.save();
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(len, 0);
          ctx.lineTo(halfW, halfW);
          ctx.closePath();
          ctx.fillStyle = v.metalLight;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(len, 0);
          ctx.lineTo(halfW, -halfW);
          ctx.closePath();
          ctx.fillStyle = v.metalDark;
          ctx.fill();
          ctx.restore();
        }

        // Central engraved crescent & midnight disc
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.34, 0, TAU);
        ctx.fillStyle = '#121629';
        ctx.fill();
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-hubR * 0.04, 0, hubR * 0.19, 0, TAU);
        ctx.fillStyle = v.metalLight;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(hubR * 0.05, -hubR * 0.02, hubR * 0.16, 0, TAU);
        ctx.fillStyle = '#121629';
        ctx.fill();
        break;
      }

      case 'porcelain-brass': {
        // Fluted watch-crown medallion with porcelain enamel face
        const flutes = 28;
        ctx.beginPath();
        for (let i = 0; i < flutes * 2; i++) {
          const a = (i / (flutes * 2)) * TAU;
          const r = i % 2 === 0 ? hubR * 1.06 : hubR * 0.98;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        const crownGrad = ctx.createLinearGradient(-hubR, -hubR, hubR, hubR);
        crownGrad.addColorStop(0, v.metalLight);
        crownGrad.addColorStop(0.5, v.metalMid);
        crownGrad.addColorStop(1, v.metalDark);
        ctx.fillStyle = crownGrad;
        ctx.fill();

        // Crisp porcelain enamel disc
        const discGrad = ctx.createRadialGradient(-hubR * 0.2, -hubR * 0.2, 2, 0, 0, hubR * 0.82);
        discGrad.addColorStop(0, '#fffdf8');
        discGrad.addColorStop(1, '#e8dcc6');
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.82, 0, TAU);
        ctx.fillStyle = discGrad;
        ctx.fill();

        // Guilloché concentric hairline ring + blued steel pin
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.56, 0, TAU);
        ctx.strokeStyle = hexAlpha(v.metalMid, 0.72);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.18, 0, TAU);
        ctx.fillStyle = '#1e3f7a';
        ctx.fill();
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1;
        ctx.stroke();
        break;
      }

      case 'vinyl-turntable': {
        // Record label ring + iconic 45rpm 3-prong adapter + chrome center spindle
        // (pre-rendered into hubCanvas and rotated cleanly at composite time)
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 1.24, 0, TAU);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Subtle label inner pinstripe
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 1.02, 0, TAU);
        ctx.strokeStyle = hexAlpha(v.textOnAccent, 0.42);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Iconic 45rpm 3-prong spider adapter
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.78, 0, TAU);
        ctx.fillStyle = '#15181e';
        ctx.fill();

        // 3 adapter prongs radiating from center hub
        ctx.fillStyle = '#f3d04f';
        for (let p = 0; p < 3; p++) {
          ctx.save();
          ctx.rotate((p * TAU) / 3);
          ctx.beginPath();
          safeRoundRect(ctx, -hubR * 0.13, -hubR * 0.76, hubR * 0.26, hubR * 0.52, 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.32, 0, TAU);
        ctx.fillStyle = '#f3d04f';
        ctx.fill();

        // Machined chrome turntable spindle
        const spindle = ctx.createRadialGradient(-2, -2, 0.5, 0, 0, hubR * 0.17);
        spindle.addColorStop(0, '#ffffff');
        spindle.addColorStop(0.55, '#9ca3af');
        spindle.addColorStop(1, '#374151');
        ctx.beginPath();
        ctx.arc(0, 0, hubR * 0.17, 0, TAU);
        ctx.fillStyle = spindle;
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // 12 O'CLOCK POINTER / FLAPPER (LIVE SPRING PHYSICS)
  // ---------------------------------------------------------------------------
  private drawPointer(
    ctx: CanvasRenderingContext2D,
    geo: WheelGeometry,
    params: WheelRenderParams,
    theme: ThemeDefinition,
    accent: string,
  ): void {
    const { cx, outerR, wheelR, pointerPivotY } = geo;
    const v = theme.cssVars;
    const pointerLen = (outerR - wheelR) + wheelR * 0.125;

    // Pivot at 12 o'clock top; negative flapperAngle kicks tip to the right (clockwise spin)
    ctx.save();
    ctx.translate(cx, pointerPivotY);
    ctx.rotate(params.flapperAngleRad);

    // Subtle pointer shadow
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;

    switch (params.skin) {
      case 'grand-roulette': {
        // Weighted lacquered-and-gold top pointer
        const w = Math.max(11, pointerLen * 0.34);
        ctx.beginPath();
        ctx.moveTo(0, pointerLen);
        ctx.quadraticCurveTo(w, pointerLen * 0.38, w * 0.72, -2);
        ctx.arc(0, -2, w * 0.72, 0, Math.PI, true);
        ctx.quadraticCurveTo(-w, pointerLen * 0.38, 0, pointerLen);
        ctx.closePath();

        const g = ctx.createLinearGradient(-w, 0, w, 0);
        g.addColorStop(0, v.metalDark);
        g.addColorStop(0.35, v.metalLight);
        g.addColorStop(0.65, v.metalMid);
        g.addColorStop(1, v.metalDark);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Recessed lacquered enamel center jewel
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(0, pointerLen * 0.72);
        ctx.lineTo(w * 0.38, pointerLen * 0.22);
        ctx.lineTo(0, 0);
        ctx.lineTo(-w * 0.38, pointerLen * 0.22);
        ctx.closePath();
        ctx.fillStyle = accent;
        ctx.fill();

        // Top brass rivet pin
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.26, 0, TAU);
        ctx.fillStyle = v.metalLight;
        ctx.fill();
        break;
      }

      case 'marquee-vegas': {
        // Chrome showtime arrow flapper with accent stripe
        const w = Math.max(12, pointerLen * 0.38);
        ctx.beginPath();
        ctx.moveTo(0, pointerLen);
        ctx.lineTo(w, pointerLen * 0.26);
        ctx.lineTo(w * 0.48, pointerLen * 0.26);
        ctx.lineTo(w * 0.48, -4);
        ctx.lineTo(-w * 0.48, -4);
        ctx.lineTo(-w * 0.48, pointerLen * 0.26);
        ctx.lineTo(-w, pointerLen * 0.26);
        ctx.closePath();

        const chrome = ctx.createLinearGradient(-w, 0, w, 0);
        chrome.addColorStop(0, '#7c8491');
        chrome.addColorStop(0.32, '#ffffff');
        chrome.addColorStop(0.62, '#c8d0db');
        chrome.addColorStop(1, '#58606d');
        ctx.fillStyle = chrome;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(0, pointerLen * 0.78);
        ctx.lineTo(w * 0.36, pointerLen * 0.3);
        ctx.lineTo(-w * 0.36, pointerLen * 0.3);
        ctx.closePath();
        ctx.fillStyle = accent;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 2, 3.2, 0, TAU);
        ctx.fillStyle = '#fff5d6';
        ctx.fill();
        break;
      }

      case 'cyber-neon': {
        // Plasma chevron pointer with glowing neon edge
        const w = Math.max(11, pointerLen * 0.36);
        ctx.shadowColor = accent;
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 0;

        ctx.beginPath();
        ctx.moveTo(0, pointerLen);
        ctx.lineTo(w, pointerLen * 0.2);
        ctx.lineTo(w * 0.4, -2);
        ctx.lineTo(0, pointerLen * 0.24);
        ctx.lineTo(-w * 0.4, -2);
        ctx.lineTo(-w, pointerLen * 0.2);
        ctx.closePath();
        ctx.fillStyle = '#070b14';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Inner bright plasma core tip
        ctx.beginPath();
        ctx.moveTo(0, pointerLen * 0.86);
        ctx.lineTo(w * 0.34, pointerLen * 0.36);
        ctx.lineTo(0, pointerLen * 0.48);
        ctx.lineTo(-w * 0.34, pointerLen * 0.36);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        break;
      }

      case 'celestial-astrolabe': {
        // Ornate gilded spear pointer with filigreed diamond guard
        const w = Math.max(10, pointerLen * 0.32);
        ctx.beginPath();
        ctx.moveTo(0, pointerLen * 1.04);
        ctx.lineTo(w * 0.42, pointerLen * 0.42);
        ctx.lineTo(w * 0.86, pointerLen * 0.24);
        ctx.lineTo(w * 0.34, pointerLen * 0.08);
        ctx.lineTo(0, -5);
        ctx.lineTo(-w * 0.34, pointerLen * 0.08);
        ctx.lineTo(-w * 0.86, pointerLen * 0.24);
        ctx.lineTo(-w * 0.42, pointerLen * 0.42);
        ctx.closePath();

        const gold = ctx.createLinearGradient(-w, 0, w, 0);
        gold.addColorStop(0, v.metalDark);
        gold.addColorStop(0.42, v.metalLight);
        gold.addColorStop(0.68, v.metalMid);
        gold.addColorStop(1, v.metalDark);
        ctx.fillStyle = gold;
        ctx.fill();
        ctx.strokeStyle = v.metalLight;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(0, pointerLen * 0.24, w * 0.2, 0, TAU);
        ctx.fillStyle = '#121629';
        ctx.fill();
        break;
      }

      case 'porcelain-brass': {
        // Razor-sharp blued-steel watchmaker's needle with brass counterpoise ring
        const w = Math.max(7, pointerLen * 0.22);
        const steel = ctx.createLinearGradient(-w, 0, w, 0);
        steel.addColorStop(0, '#132952');
        steel.addColorStop(0.45, '#4c84e0');
        steel.addColorStop(1, '#102245');

        ctx.beginPath();
        ctx.moveTo(0, pointerLen * 1.04);
        ctx.lineTo(w * 0.62, pointerLen * 0.22);
        ctx.lineTo(0, -4);
        ctx.lineTo(-w * 0.62, pointerLen * 0.22);
        ctx.closePath();
        ctx.fillStyle = steel;
        ctx.fill();
        ctx.strokeStyle = '#9ac0ff';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Brass counterpoise ring around pivot
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(0, 2, w * 0.72, 0, TAU);
        ctx.fillStyle = '#fdf9f0';
        ctx.fill();
        ctx.strokeStyle = v.metalMid;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        break;
      }

      case 'vinyl-turntable': {
        // Precision top-aligned headshell & ruby stylus cartridge at 12 o'clock
        const w = Math.max(10, pointerLen * 0.34);
        ctx.beginPath();
        safeRoundRect(ctx, -w * 0.72, -3, w * 1.44, pointerLen * 0.62, 3);
        ctx.fillStyle = '#1f242d';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Cartridge mounting screws
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(-w * 0.36, pointerLen * 0.16, 1.8, 0, TAU);
        ctx.arc(w * 0.36, pointerLen * 0.16, 1.8, 0, TAU);
        ctx.fill();

        // Crisp angled ruby/accent stylus needle pointing cleanly at 12 o'clock
        ctx.beginPath();
        ctx.moveTo(-w * 0.38, pointerLen * 0.56);
        ctx.lineTo(w * 0.38, pointerLen * 0.56);
        ctx.lineTo(0, pointerLen * 1.04);
        ctx.closePath();
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }
}

export function getPointerAngleRad(): number {
  return POINTER_ANGLE_RAD;
}
