import { useEffect, useRef } from 'react';
import { fragmentStage, getProfile } from '../engine';
import type { ForkState, OkazakiFragment, SimulationState } from '../engine';

interface ForkCanvasProps {
  state: SimulationState;
  /** ایندکس مبدأای که نمای نزدیک آن نمایش داده می‌شود */
  focusOrigin: number;
}

const COLORS = {
  duplexA: '#7d8ba1',
  duplexB: '#55657d',
  rung: 'rgba(100, 116, 139, 0.5)',
  template: '#94a3b8',
  leading: '#2dd4bf',
  lagging: '#60a5fa',
  primer: '#fbbf24',
  helicase: '#f472b6',
  polymerase: '#a78bfa',
  topo: '#34d399',
  ssb: '#fb7185',
  telomerase: '#f0abfc',
  text: '#e2e8f0',
  danger: '#fb7185',
  ligated: '#818cf8',
};

const faNumber = new Intl.NumberFormat('fa-IR');
const fa = (value: number) => faNumber.format(value);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawChip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  align: 'center' | 'left' | 'right' = 'center',
): void {
  ctx.save();
  ctx.font = '600 11.5px Vazirmatn, Tahoma, sans-serif';
  const width = ctx.measureText(text).width + 16;
  let left = x - width / 2;
  if (align === 'left') left = x;
  if (align === 'right') left = x - width;
  const height = 21;
  const top = y - height / 2;
  ctx.fillStyle = 'rgba(7, 12, 22, 0.86)';
  roundedRect(ctx, left, top, width, height, 999);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + width / 2, y + 0.5);
  ctx.restore();
}

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * نمای دوبعدی نزدیک چنگال همانندسازی:
 * رشتهٔ والد، حباب، رشته‌های جدید، قطعات اوکازاکی (بر اساس دادهٔ واقعی موتور)،
 * هلیکاز، پلیمرازها، SSB/RPA، توپوایزومراز و حلقه‌های پیچش.
 */
export function ForkCanvas({ state, focusOrigin }: ForkCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const focusRef = useRef(focusOrigin);
  stateRef.current = state;
  focusRef.current = focusOrigin;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = Math.max(300, rect.width);
      height = Math.max(260, rect.height || 380);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const render = (now: number) => {
      drawScene(ctx, width, height, stateRef.current, focusRef.current, now / 1000);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fork-canvas"
      role="img"
      aria-label="نمای نزدیک چنگال همانندسازی DNA"
    />
  );
}

/** رسم مارپیچ دوگانهٔ والد در بازهٔ [x0, x1] با دامنه‌ای که نزدیک حباب به صفر می‌رسد */
function drawDuplex(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  cy: number,
  time: number,
  edgeX: number | null,
  width: number,
): void {
  if (x1 - x0 < 2) return;
  const amp = 12;
  const phase = time * 1.1;
  const yAt = (x: number, sign: 1 | -1) => {
    let envelope = 1;
    if (edgeX != null) envelope = clamp(Math.abs(x - edgeX) / 34, 0, 1);
    return cy + sign * amp * envelope * Math.sin(x * 0.055 + phase);
  };
  const step = 4;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [sign, color] of [
    [1, COLORS.duplexA],
    [-1, COLORS.duplexB],
  ] as const) {
    ctx.beginPath();
    for (let x = x0; x <= x1 + 0.01; x += step) {
      const px = Math.min(x1, x);
      const y = yAt(px, sign);
      if (px === x0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // پله‌های بین دو رشته
  const rungStep = 15;
  const start = Math.ceil(x0 / rungStep) * rungStep;
  ctx.strokeStyle = COLORS.rung;
  ctx.lineWidth = 1.4;
  for (let x = start; x <= x1; x += rungStep) {
    const y1 = yAt(x, 1);
    const y2 = yAt(x, -1);
    if (Math.abs(y1 - y2) < 4) continue;
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
    ctx.stroke();
  }
  ctx.restore();
  void width;
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: SimulationState,
  focusOrigin: number,
  time: number,
): void {
  ctx.clearRect(0, 0, W, H);
  const profile = getProfile(state.speciesId);
  const originCount = state.chromosome.originPositions.length;
  const oi = clamp(focusOrigin, 0, Math.max(0, originCount - 1));
  const rev = state.forks.find((fork) => fork.originIndex === oi && fork.direction === 'reverse');
  const fwd = state.forks.find((fork) => fork.originIndex === oi && fork.direction === 'forward');
  if (!rev || !fwd) return;

  const cy = H * 0.53;
  const cx = W / 2;
  const maxHalf = Math.min(W * 0.43, 430);
  const maxSep = Math.min(58, H * 0.16);
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);

  let revFrac = rev.totalDistanceBp > 0 ? rev.distanceBp / rev.totalDistanceBp : 0;
  let fwdFrac = fwd.totalDistanceBp > 0 ? fwd.distanceBp / fwd.totalDistanceBp : 0;
  if (state.phase === 'initiation') {
    const opening = 0.025 + 0.085 * state.phaseProgress;
    revFrac = Math.max(revFrac, opening);
    fwdFrac = Math.max(fwdFrac, opening);
  }
  const xL = cx - maxHalf * clamp(revFrac, 0, 1);
  const xR = cx + maxHalf * clamp(fwdFrac, 0, 1);
  const bubbleW = xR - xL;
  const bulge = bubbleW > 12;

  // هالهٔ پس‌زمینه
  drawSoftGlow(ctx, cx, cy, Math.max(W * 0.36, 240), 'rgba(45, 212, 191, 0.16)', 0.7);

  const curve = (x: number): number => {
    if (bubbleW < 1) return 0;
    const t = clamp((x - xL) / bubbleW, 0, 1);
    return Math.sqrt(Math.max(0, Math.sin(Math.PI * t)));
  };
  const yTop = (x: number) => cy - maxSep * curve(x);
  const yBottom = (x: number) => cy + maxSep * curve(x);
  const yLag = (x: number) => yTop(x) + 8 * curve(x); // رشتهٔ جدید روی الگوی بالا (پسرو)
  const yLead = (x: number) => yBottom(x) - 8 * curve(x); // رشتهٔ جدید روی الگوی پایین (پیشرو)

  // رشتهٔ والد بیرون حباب
  if (bulge) {
    drawDuplex(ctx, 0, xL, cy, time, xL, W);
    drawDuplex(ctx, xR, W, cy, time, xR, W);
  } else {
    drawDuplex(ctx, 0, W, cy, time, null, W);
    // نشانگر مبدأ روی مارپیچ
    const glow = 0.55 + 0.45 * pulse;
    drawSoftGlow(ctx, cx, cy, 34, 'rgba(244, 114, 182, 0.45)', glow);
    ctx.fillStyle = COLORS.helicase;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0b1220';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // محتوای داخل حباب
  if (bulge) {
    // سایهٔ ملایم داخل حباب
    ctx.save();
    ctx.beginPath();
    const samples: number[] = [];
    for (let x = xL; x <= xR; x += 4) samples.push(x);
    if (samples[samples.length - 1] !== xR) samples.push(xR);
    samples.forEach((x, index) => {
      if (index === 0) ctx.moveTo(x, yTop(x));
      else ctx.lineTo(x, yTop(x));
    });
    for (let i = samples.length - 1; i >= 0; i--) {
      const x = samples[i]!;
      ctx.lineTo(x, yBottom(x));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.045)';
    ctx.fill();
    ctx.restore();

    // الگوهای تک‌رشته‌ای بالا و پایین
    const strokeCurve = (
      yFn: (x: number) => number,
      color: string,
      lineWidth: number,
    ) => {
      ctx.beginPath();
      for (const x of samples) {
        if (x === samples[0]) ctx.moveTo(x, yFn(x));
        else ctx.lineTo(x, yFn(x));
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    strokeCurve(yTop, 'rgba(148, 163, 184, 0.85)', 3);
    strokeCurve(yBottom, 'rgba(148, 163, 184, 0.85)', 3);

    // رشته‌های جدید: بالا (پسرو) آبی، پایین (پیشرو) فیروزه‌ای
    if (bubbleW > 24) {
      strokeCurve(yLag, 'rgba(96, 165, 250, 0.5)', 4.2);
      strokeCurve(yLead, 'rgba(45, 212, 191, 0.9)', 4.2);
    }

    // قطعات اوکازاکی نزدیک هر چنگال (دادهٔ واقعی موتور)
    const range = [xL + 6, xR - 6] as const;
    const sampleInside = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(
      (i) => range[0] + ((range[1] - range[0]) * i) / 8,
    );
    void sampleInside;

    drawLaggingSide(ctx, state, fwd, 'forward', xR, cx, yLag, time, pulse);
    drawLaggingSide(ctx, state, rev, 'reverse', xL, cx, yLag, time, pulse);

    // هلیکازها روی دو چنگال
    for (const [x, fork] of [
      [xR, fwd],
      [xL, rev],
    ] as const) {
      drawHelicase(ctx, x, cy, COLORS.helicase, pulse, fork.stalled);
    }

    // پلیمرازهای پیشرو روی رشتهٔ پایین
    const polyShort = profile.enzymes.leadingPolymerase;
    const leadingActive = state.enzymeActivity.leadingPolymerase >= 0.05;
    if (leadingActive && bubbleW > 50) {
      for (const [dir, fork] of [
        ['right', fwd],
        ['left', rev],
      ] as const) {
        const px = dir === 'right' ? xR - 30 : xL + 30;
        const py = yLead(px);
        drawPolymerase(ctx, px, py, COLORS.polymerase, pulse, fork.stalled && fork.stallReason === 'polymerase');
      }
      if (W > 620) {
        const labelX = clamp(xR - 30, 60, W - 60);
        drawChip(ctx, polyShort, labelX, cy + maxSep + 34, '#c4b5fd');
      }
    }

    // SSB / RPA روی نواحی تک‌رشته‌ای نزدیک چنگال‌ها
    const ssbActivity = clamp(state.enzymeActivity.ssb, 0, 1);
    const dotsPerFork = Math.round(4 * ssbActivity);
    for (const [forkX, dir, yFn] of [
      [xR, 1, yTop],
      [xL, -1, yTop],
      [xR, 1, yBottom],
      [xL, -1, yBottom],
    ] as const) {
      for (let i = 0; i < dotsPerFork; i++) {
        const x = forkX - dir * (12 + i * 8);
        drawSsbDot(ctx, x, yFn(x), COLORS.ssb, i);
      }
    }

    // توپوایزومراز و حلقه‌های پیچش جلوی هر چنگال
    const drawTopo = (fork: ForkState, forkX: number, dir: 1 | -1) => {
      const topoActive = state.enzymeActivity.topoisomerase >= 0.05;
      const tx = clamp(forkX + dir * 30, 14, W - 14);
      const loops = clamp(Math.ceil(fork.tension / 9), 0, 4);
      const hot = fork.tension >= 32;
      for (let i = 0; i < loops; i++) {
        const lx = forkX + dir * (18 + i * 9);
        if (lx < 6 || lx > W - 6) continue;
        ctx.save();
        ctx.strokeStyle = hot ? COLORS.danger : COLORS.primer;
        ctx.globalAlpha = 0.55 + 0.35 * pulse;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(lx, cy + (i % 2 === 0 ? -8 : 8), 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (topoActive) {
        ctx.save();
        ctx.translate(tx, cy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = COLORS.topo;
        ctx.shadowColor = COLORS.topo;
        ctx.shadowBlur = 8 + 6 * pulse;
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.restore();
        if (W > 700) {
          drawChip(ctx, 'توپوایزومراز', clamp(tx, 54, W - 54), cy - maxSep - 30, '#6ee7b7');
        }
      }
    };
    drawTopo(fwd, xR, 1);
    drawTopo(rev, xL, -1);
  }

  // هلیکاز و برچسب‌ها در فاز آغاز (حباب کوچک)
  if (state.phase === 'initiation') {
    drawHelicase(ctx, xR, cy, COLORS.helicase, pulse, false);
    drawHelicase(ctx, xL, cy, COLORS.helicase, pulse, false);
  }

  // برچسب هلیکازها
  if (bubbleW > 90 && W > 560) {
    const helicaseName = 'هلیکاز';
    drawChip(ctx, helicaseName, clamp(xR, 70, W - 70), cy - maxSep - 30, '#f9a8d4');
    if (bubbleW > 280) {
      drawChip(ctx, helicaseName, clamp(xL, 70, W - 70), cy - maxSep - 30, '#f9a8d4');
    }
  }

  // نشانگر مبدأ در بالا
  const originLabel =
    state.speciesId === 'eukaryote'
      ? `مبدأ ${fa(oi + 1)} از ${fa(originCount)}`
      : 'مبدأ همانندسازی';
  drawChip(ctx, originLabel, cx, 24, '#f9a8d4');

  // فاز آماده‌سازی مبدأ: پیام بارگذاری روی مارپیچ
  if (state.phase === 'licensing') {
    drawChip(ctx, 'بارگذاری هلیکاز روی DNA توسط پروتئین آغازگر', cx, cy + 52, '#5eead4');
  }

  // تلومر و تلومراز برای یوکاریوت
  if (state.speciesId === 'eukaryote') {
    for (const side of [0, 1] as const) {
      const ex = side === 0 ? 22 : W - 22;
      const capActive = state.phase === 'termination' || state.phase === 'complete';
      const telomeraseOn = state.enzymeActivity.telomerase >= 0.05;
      if (capActive) {
        const capColor = state.telomereLossBp > 0 ? COLORS.danger : COLORS.primer;
        ctx.save();
        ctx.fillStyle = capColor;
        ctx.shadowColor = capColor;
        ctx.shadowBlur = 10 + 8 * pulse;
        roundedRect(ctx, ex - 6, cy - 14, 12, 28, 6);
        ctx.fill();
        ctx.restore();
        if (telomeraseOn && state.phase === 'termination') {
          drawSoftGlow(ctx, ex, cy, 30, 'rgba(240, 171, 252, 0.5)', 0.6 + 0.4 * pulse);
          drawChip(ctx, 'تلومراز', side === 0 ? 58 : W - 58, cy + maxSep + 62, '#f0abfc');
        }
      }
    }
  }

  // هشدار توقف چنگال
  const stalledFork = state.forks.find((fork) => fork.originIndex === oi && fork.stalled);
  if (stalledFork && stalledFork.stallReason) {
    const reasons: Record<string, string> = {
      tension: 'توقف: فشار پیچش (توپوایزومراز لازم است)',
      ssb: `توقف: نبود ${profile.enzymes.ssb}`,
      helicase: `توقف: ${profile.enzymes.helicase} غیرفعال`,
      polymerase: `توقف: ${profile.enzymes.leadingPolymerase} غیرفعال`,
      primase: `توقف: ${profile.enzymes.primase} غیرفعال`,
    };
    const text = reasons[stalledFork.stallReason] ?? 'چنگال متوقف شد';
    const width = ctx.measureText(text).width + 34;
    ctx.save();
    ctx.globalAlpha = 0.75 + 0.25 * pulse;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.75)';
    roundedRect(ctx, cx - width / 2, H - 40, width, 26, 999);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#fecdd3';
    ctx.font = '600 12px Vazirmatn, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, H - 26.5);
    ctx.restore();
  }
}

function drawLaggingSide(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  fork: ForkState,
  direction: 'forward' | 'reverse',
  forkX: number,
  cx: number,
  yLag: (x: number) => number,
  time: number,
  pulse: number,
): void {
  const halfWidth = Math.abs(forkX - cx);
  if (halfWidth < 40) return;
  const maxPills = clamp(Math.floor((halfWidth - 18) / 36), 0, 5);
  if (maxPills === 0) return;
  const fragments = state.fragments
    .filter((fragment) => fragment.forkId === fork.id)
    .sort((a, b) => b.id - a.id)
    .slice(0, maxPills);

  fragments.forEach((fragment, index) => {
    const proximal = direction === 'forward' ? forkX - 18 - index * 36 : forkX + 18 + index * 36;
    const distal = direction === 'forward' ? proximal - 30 : proximal + 30;

    // اگر بیرون از حباب بود رسم نکن
    const minX = Math.min(distal, proximal);
    const maxX = Math.max(distal, proximal);
    if (minX < 0 || maxX > 100000) return;

    drawOkazakiPill(ctx, fragment, distal, proximal, yLag, time, pulse);
  });
}

function drawOkazakiPill(
  ctx: CanvasRenderingContext2D,
  fragment: OkazakiFragment,
  xa: number,
  xb: number,
  yFn: (x: number) => number,
  time: number,
  pulse: number,
): void {
  const stage = fragmentStage(fragment);
  const synthesis =
    fragment.synthesisDone || fragment.targetLengthBp <= 0
      ? 1
      : clamp(fragment.synthesizedBp / fragment.targetLengthBp, 0, 1);
  const lerp = (p: number) => xa + (xb - xa) * p;
  const seg = (p0: number, p1: number, color: string, width = 7, alpha = 1) => {
    if (p1 <= p0) return;
    const ax = lerp(p0);
    const bx = lerp(p1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, yFn(ax));
    ctx.lineTo(bx, yFn(bx));
    ctx.stroke();
    ctx.restore();
  };
  const dot = (p: number, color: string, radius: number, glow = false) => {
    const x = lerp(p);
    const y = yFn(x);
    ctx.save();
    ctx.fillStyle = color;
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 9 + 5 * pulse;
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // بستر کم‌رنگ قطعه
  seg(0, 1, 'rgba(96, 165, 250, 0.16)', 9);

  switch (stage) {
    case 'synthesizing': {
      seg(0, synthesis, COLORS.lagging, 7, 0.95);
      seg(0, 0.22, COLORS.primer, 7, 0.95);
      dot(synthesis, COLORS.polymerase, 4.6, true);
      break;
    }
    case 'primerRemoval': {
      seg(0, 1, COLORS.lagging, 7, 0.95);
      const capVisibility = 1 - clamp(fragment.primerRemovalProgress, 0, 1);
      seg(0, 0.22, COLORS.primer, 7, 0.95 * capVisibility);
      dot(clamp(0.12 + fragment.primerRemovalProgress * 0.4, 0, 1), '#6ee7b7', 3.6, true);
      break;
    }
    case 'gapFill': {
      seg(0, 1, 'rgba(148, 163, 184, 0.35)', 7);
      const fill = clamp(fragment.gapFilledProgress, 0, 1);
      seg(0, fill, COLORS.lagging, 7, 0.95);
      dot(fill, COLORS.polymerase, 4.2, true);
      break;
    }
    case 'ligation': {
      seg(0, 1, COLORS.ligated, 7, 0.95);
      const notch = 1 - clamp(fragment.ligationProgress, 0, 1);
      // شکاف باقی‌مانده نزدیک انتهای دور از چنگال
      const nx = lerp(0.04);
      ctx.save();
      ctx.globalAlpha = clamp(notch, 0, 1);
      ctx.fillStyle = '#0b1220';
      ctx.beginPath();
      ctx.arc(nx, yFn(nx), 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      dot(0.08, COLORS.topo, 3.4, true);
      break;
    }
    case 'ligated': {
      seg(0, 1, COLORS.ligated, 7, 0.95);
      seg(0.04, 0.96, 'rgba(224, 231, 255, 0.5)', 2, 0.7);
      break;
    }
  }
  void time;
}

function drawHelicase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  pulse: number,
  stalled: boolean,
): void {
  ctx.save();
  ctx.shadowColor = stalled ? COLORS.danger : color;
  ctx.shadowBlur = 10 + 8 * pulse;
  ctx.strokeStyle = stalled ? COLORS.danger : color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0b1220';
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = stalled ? COLORS.danger : color;
  ctx.beginPath();
  ctx.arc(x + Math.cos(pulse * Math.PI * 2) * 8, y + Math.sin(pulse * Math.PI * 2) * 8, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPolymerase(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  pulse: number,
  stalled: boolean,
): void {
  ctx.save();
  const fill = stalled ? COLORS.danger : color;
  ctx.fillStyle = fill;
  ctx.shadowColor = fill;
  ctx.shadowBlur = 8 + 6 * pulse;
  ctx.beginPath();
  ctx.arc(x, y, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(11, 18, 32, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawSsbDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  index: number,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(x, y + (index % 2 === 0 ? -3 : 3), 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
