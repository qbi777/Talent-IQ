import React, { useEffect, useRef, useState } from 'react';
import { useAppearance } from '../../../services/appearanceSettings';

interface LoginParticleIntroProps {
  isOpen: boolean;
  onScatterStart: () => void;
  onComplete: () => void;
}

interface Particle {
  // Perimeter start outside viewport edges
  startX: number;
  startY: number;
  // Center "Talent IQ" glyph target
  textX: number;
  textY: number;
  // Live webpage element / wording destination
  endX: number;
  endY: number;
  // Motion parameters
  inDelay: number;
  outDelay: number;
  swirlSign: number;
  swirlAmp: number;
  size: number;
  flightColor: string;
  textColor: string;
  endColor: string;
  isIQ: boolean;
}

interface ScatterTarget {
  left: number;
  top: number;
  width: number;
  height: number;
  kind: 'heading' | 'wording' | 'card' | 'nav';
}

// Timeline milestones in ms
const T_VOID_END = 280; // Empty blank screen right after login
const T_CONVERGE_END = 1580; // Particles arrive from all sides & form "Talent IQ"
const T_HOLD_END = 2320; // Crisp "Talent IQ" center showcase
const T_SCATTER_END = 3660; // Particles spread into webpage elements & wordings
const T_TOTAL_END = 3960; // Clean crossfade settle

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

function collectWebpageTargets(width: number, height: number): ScatterTarget[] {
  const targets: ScatterTarget[] = [];
  const root = document.querySelector('[data-intro-stage="true"]');

  if (root) {
    const selectors: Array<{ sel: string; kind: ScatterTarget['kind'] }> = [
      { sel: 'header button, header nav button', kind: 'nav' },
      { sel: 'h1', kind: 'heading' },
      { sel: 'h1 + p, h2', kind: 'wording' },
      { sel: '.apple-card-static p', kind: 'wording' },
      { sel: '.apple-card-static', kind: 'card' },
      { sel: 'table th, table td', kind: 'wording' },
      { sel: 'main button.rounded-full', kind: 'nav' },
    ];

    const seen = new Set<Element>();
    for (const { sel, kind } of selectors) {
      const nodes = root.querySelectorAll(sel);
      for (const el of Array.from(nodes)) {
        if (seen.has(el)) continue;
        seen.add(el);
        const r = el.getBoundingClientRect();
        if (
          r.width >= 16 &&
          r.height >= 10 &&
          r.bottom > 0 &&
          r.top < height &&
          r.right > 0 &&
          r.left < width
        ) {
          targets.push({
            left: Math.max(8, r.left),
            top: Math.max(8, r.top),
            width: Math.min(width - 16, r.width),
            height: Math.min(height - 16, r.height),
            kind,
          });
        }
      }
    }
  }

  // Fallback proportional targets matching Faculty Console layout if DOM isn't populated yet
  if (targets.length < 6) {
    const padX = Math.max(24, width * 0.08);
    const colW = (width - padX * 2) / 4;
    targets.push(
      { left: padX, top: 18, width: width - padX * 2, height: 34, kind: 'nav' },
      { left: padX, top: 96, width: Math.min(460, width * 0.55), height: 40, kind: 'heading' },
      { left: padX, top: 144, width: Math.min(520, width * 0.6), height: 22, kind: 'wording' },
      { left: padX, top: 230, width: colW - 14, height: 112, kind: 'card' },
      { left: padX + colW, top: 230, width: colW - 14, height: 112, kind: 'card' },
      { left: padX + colW * 2, top: 230, width: colW - 14, height: 112, kind: 'card' },
      { left: padX + colW * 3, top: 230, width: colW - 14, height: 112, kind: 'card' },
      { left: padX, top: 372, width: (width - padX * 2) * 0.42, height: 260, kind: 'card' },
      {
        left: padX + (width - padX * 2) * 0.44,
        top: 372,
        width: (width - padX * 2) * 0.56,
        height: 260,
        kind: 'card',
      }
    );
  }

  return targets;
}

function sampleTalentIQParticles(
  width: number,
  height: number,
  isDark: boolean,
  targets: ScatterTarget[]
): { particles: Particle[]; fontSize: number } {
  const offscreen = document.createElement('canvas');
  offscreen.width = Math.max(320, Math.floor(width));
  offscreen.height = Math.max(240, Math.floor(height));
  const octx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!octx) {
    return { particles: [], fontSize: 64 };
  }

  const fontSize = Math.round(Math.max(46, Math.min(width * 0.115, 118)));
  const fontSpec = `800 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  octx.font = fontSpec;
  octx.textBaseline = 'middle';
  octx.textAlign = 'left';

  const word1 = 'Talent ';
  const word2 = 'IQ';
  const w1 = octx.measureText(word1).width;
  const w2 = octx.measureText(word2).width;
  const totalW = w1 + w2;

  const startTextX = (width - totalW) / 2;
  const centerY = height * 0.47;

  // Render "Talent " in pure red channel marker (#FF0000) and "IQ" in pure blue channel marker (#0000FF)
  // so we can assign distinct typography colors with zero overlap ambiguity.
  octx.clearRect(0, 0, width, height);
  octx.fillStyle = '#FF0000';
  octx.fillText(word1, startTextX, centerY);

  octx.fillStyle = '#0000FF';
  octx.fillText(word2, startTextX + w1, centerY);

  const step = width < 640 ? 3 : width < 1100 ? 4 : 4;
  const imgData = octx.getImageData(0, 0, offscreen.width, offscreen.height).data;

  const rawPoints: Array<{ x: number; y: number; isIQ: boolean }> = [];
  const minX = Math.max(0, Math.floor(startTextX - 12));
  const maxX = Math.min(offscreen.width - 1, Math.ceil(startTextX + totalW + 12));
  const minY = Math.max(0, Math.floor(centerY - fontSize));
  const maxY = Math.min(offscreen.height - 1, Math.ceil(centerY + fontSize));

  for (let y = minY; y <= maxY; y += step) {
    for (let x = minX; x <= maxX; x += step) {
      const idx = (y * offscreen.width + x) * 4;
      const alpha = imgData[idx + 3];
      if (alpha > 110) {
        const red = imgData[idx];
        const blue = imgData[idx + 2];
        rawPoints.push({
          x: x + (Math.random() - 0.5) * 0.8,
          y: y + (Math.random() - 0.5) * 0.8,
          isIQ: blue > red,
        });
      }
    }
  }

  // Cap density smoothly so 60fps stays silky even on large displays
  const maxParticles = width < 640 ? 1100 : 1850;
  let selectedPoints = rawPoints;
  if (rawPoints.length > maxParticles) {
    const stride = rawPoints.length / maxParticles;
    selectedPoints = [];
    for (let i = 0; i < maxParticles; i++) {
      selectedPoints.push(rawPoints[Math.floor(i * stride)]);
    }
  }

  const accentPalette = ['#0071E3', '#4285F4', '#34A853', '#FBBC05', '#EA4335', '#38BDF8'];
  const talentColor = isDark ? '#F8FAFC' : '#1D1D1F';
  const iqColor = isDark ? '#60A5FA' : '#0071E3';

  const particles: Particle[] = selectedPoints.map((pt, index) => {
    // Distribute ingress evenly across ALL 4 sides + corners (top, right, bottom, left)
    const side = index % 4;
    const edgePad = 36 + Math.random() * 140;
    let startX = 0;
    let startY = 0;
    if (side === 0) {
      // Top edge
      startX = Math.random() * width;
      startY = -edgePad;
    } else if (side === 1) {
      // Right edge
      startX = width + edgePad;
      startY = Math.random() * height;
    } else if (side === 2) {
      // Bottom edge
      startX = Math.random() * width;
      startY = height + edgePad;
    } else {
      // Left edge
      startX = -edgePad;
      startY = Math.random() * height;
    }

    // Choose a real webpage element / wording box for dispersion
    const targetBox = targets[index % targets.length];
    let endX = targetBox.left + Math.random() * targetBox.width;
    let endY = targetBox.top + Math.random() * targetBox.height;

    // For card targets, bias slightly toward the heading/wording top edge or border outline
    // so particles visibly crystallize into card edges & text lines
    if (targetBox.kind === 'card' && index % 3 !== 0) {
      endX = targetBox.left + 16 + Math.random() * Math.max(24, targetBox.width - 32);
      endY = targetBox.top + 14 + Math.random() * Math.min(48, targetBox.height * 0.45);
    }

    const flightColor =
      index % 5 === 0
        ? accentPalette[index % accentPalette.length]
        : pt.isIQ
          ? iqColor
          : talentColor;

    const endColor =
      targetBox.kind === 'heading' || targetBox.kind === 'wording'
        ? isDark
          ? '#E2E8F0'
          : '#1D1D1F'
        : targetBox.kind === 'nav'
          ? isDark
            ? '#60A5FA'
            : '#0071E3'
          : accentPalette[index % accentPalette.length];

    return {
      startX,
      startY,
      textX: pt.x,
      textY: pt.y,
      endX,
      endY,
      inDelay: (index % 17) * 0.011 + Math.random() * 0.08,
      outDelay: Math.random() * 0.16,
      swirlSign: index % 2 === 0 ? 1 : -1,
      swirlAmp: 24 + Math.random() * 68,
      size: width < 640 ? 1.65 + Math.random() * 1.3 : 1.9 + Math.random() * 1.5,
      flightColor,
      textColor: pt.isIQ ? iqColor : talentColor,
      endColor,
      isIQ: pt.isIQ,
    };
  });

  return { particles, fontSize };
}

export const LoginParticleIntro: React.FC<LoginParticleIntroProps> = ({
  isOpen,
  onScatterStart,
  onComplete,
}) => {
  const { settings } = useAppearance();
  const isDark = settings.theme === 'dark';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onScatterStartRef = useRef(onScatterStart);
  const onCompleteRef = useRef(onComplete);
  onScatterStartRef.current = onScatterStart;
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState<'void' | 'converge' | 'form' | 'scatter' | 'done'>('void');
  const [fontSize, setFontSize] = useState(72);
  const [wordmarkOpacity, setWordmarkOpacity] = useState(0);
  const [backdropOpacity, setBackdropOpacity] = useState(1);
  const [reducedMotion, setReducedMotion] = useState(false);

  const skipRef = useRef(false);
  const scatterNotifiedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;

    skipRef.current = false;
    scatterNotifiedRef.current = false;
    setPhase('void');
    setWordmarkOpacity(0);
    setBackdropOpacity(1);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReducedMotion(prefersReduced);

    if (prefersReduced) {
      setPhase('form');
      setWordmarkOpacity(1);
      const t1 = window.setTimeout(() => {
        if (!scatterNotifiedRef.current) {
          scatterNotifiedRef.current = true;
          onScatterStartRef.current();
        }
        setPhase('scatter');
        setBackdropOpacity(0);
        setWordmarkOpacity(0);
      }, 420);
      const t2 = window.setTimeout(() => {
        setPhase('done');
        onCompleteRef.current();
      }, 820);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    let rafId = 0;
    let cancelled = false;

    const runAnimation = async () => {
      // Wait briefly for Plus Jakarta Sans font metrics before sampling glyph pixels
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => window.setTimeout(resolve, 160)),
        ]);
      }
      if (cancelled) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const width = window.innerWidth;
      const height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onScatterStartRef.current();
        onCompleteRef.current();
        return;
      }

      let targets = collectWebpageTargets(width, height);
      const sampled = sampleTalentIQParticles(width, height, isDark, targets);
      let particles = sampled.particles;
      setFontSize(sampled.fontSize);

      const startTime = performance.now();
      let targetsRefreshedForScatter = false;

      const tick = (now: number) => {
        if (cancelled) return;

        let elapsed = now - startTime;
        if (skipRef.current && elapsed < T_HOLD_END) {
          elapsed = T_HOLD_END;
        }

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        // Phase 0: Empty Screen (0..T_VOID_END)
        if (elapsed < T_VOID_END) {
          setPhase('void');
          ctx.restore();
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        // Phase 1: Converge from every perimeter side into center "Talent IQ"
        if (elapsed < T_CONVERGE_END) {
          setPhase('converge');
          const globalP = clamp01(
            (elapsed - T_VOID_END) / (T_CONVERGE_END - T_VOID_END)
          );

          // Gentle wordmark bloom during the final 25% of particle arrival
          if (globalP > 0.72) {
            setWordmarkOpacity(clamp01((globalP - 0.72) / 0.28) * 0.85);
          }

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const localP = clamp01((globalP - p.inDelay * 0.45) / (1 - p.inDelay * 0.45));
            const eased = easeOutQuint(localP);

            // Curved orbital drift that collapses cleanly to 0 at destination
            const dx = p.textX - p.startX;
            const dy = p.textY - p.startY;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const arc = Math.sin(localP * Math.PI) * p.swirlAmp * p.swirlSign * (1 - eased * 0.5);

            const cx = p.startX + dx * eased + nx * arc;
            const cy = p.startY + dy * eased + ny * arc;

            const alpha = localP < 0.08 ? localP / 0.08 : 0.92;
            const r = p.size * (1.28 - eased * 0.28);

            ctx.globalAlpha = alpha;
            ctx.fillStyle = localP > 0.78 ? p.textColor : p.flightColor;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        // Phase 2: Crisp "Talent IQ" center lock & subtle living micro-shimmer
        if (elapsed < T_HOLD_END) {
          setPhase('form');
          const holdP = clamp01(
            (elapsed - T_CONVERGE_END) / (T_HOLD_END - T_CONVERGE_END)
          );
          setWordmarkOpacity(0.85 + Math.sin(holdP * Math.PI) * 0.15);

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const shimmer = Math.sin(elapsed * 0.008 + i * 0.35) * 0.75;
            const pulseAlpha = holdP > 0.55 ? 1 - (holdP - 0.55) * 0.45 : 1;

            ctx.globalAlpha = pulseAlpha;
            ctx.fillStyle = p.textColor;
            ctx.beginPath();
            ctx.arc(p.textX + shimmer * 0.5, p.textY - shimmer * 0.3, p.size, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        // Transition right when dispersion begins: notify App to crystallize dashboard elements
        if (!scatterNotifiedRef.current) {
          scatterNotifiedRef.current = true;
          setPhase('scatter');
          onScatterStartRef.current();
        }

        // Refresh DOM destinations once right before dispersing outward
        if (!targetsRefreshedForScatter) {
          targetsRefreshedForScatter = true;
          const freshTargets = collectWebpageTargets(width, height);
          if (freshTargets.length > 0) {
            targets = freshTargets;
            particles = particles.map((p, idx) => {
              const box = targets[idx % targets.length];
              let ex = box.left + Math.random() * box.width;
              let ey = box.top + Math.random() * box.height;
              if (box.kind === 'card' && idx % 3 !== 0) {
                ex = box.left + 16 + Math.random() * Math.max(24, box.width - 32);
                ey = box.top + 14 + Math.random() * Math.min(48, box.height * 0.45);
              }
              return { ...p, endX: ex, endY: ey };
            });
          }
        }

        // Phase 3: Spread outward from "Talent IQ" and become elements/wordings of the page
        if (elapsed < T_TOTAL_END) {
          const scatterP = clamp01(
            (elapsed - T_HOLD_END) / (T_SCATTER_END - T_HOLD_END)
          );
          const settleFadeP = clamp01(
            (elapsed - (T_SCATTER_END - 220)) / (T_TOTAL_END - (T_SCATTER_END - 220))
          );

          // Dissolve wordmark quickly as particles burst from it toward UI elements
          setWordmarkOpacity(Math.max(0, 1 - scatterP * 2.7));
          // Fade overlay backdrop cleanly so the real webpage reveals beneath incoming particles
          setBackdropOpacity(Math.max(0, 1 - easeOutCubic(clamp01(scatterP * 1.45))));

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const lp = clamp01((scatterP - p.outDelay * 0.6) / (1 - p.outDelay * 0.6));
            const eased = easeInOutCubic(lp);

            const dx = p.endX - p.textX;
            const dy = p.endY - p.textY;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const arc = Math.sin(lp * Math.PI) * (p.swirlAmp * 0.65) * p.swirlSign;

            const cx = p.textX + dx * eased + nx * arc;
            const cy = p.textY + dy * eased + ny * arc;

            // Morph particle shape slightly wider/softer as it lands on wording/UI surfaces
            const landingGlow = lp > 0.72 ? (lp - 0.72) / 0.28 : 0;
            const radius = Math.max(0.4, p.size * (1.05 - lp * 0.55) + landingGlow * 0.6);
            const alpha = (1 - Math.pow(lp, 2.4) * 0.82) * (1 - settleFadeP);

            if (alpha <= 0.01) continue;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = lp < 0.35 ? p.textColor : p.endColor;
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.restore();
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        // Complete
        ctx.restore();
        setPhase('done');
        onCompleteRef.current();
      };

      rafId = window.requestAnimationFrame(tick);
    };

    void runAnimation();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isOpen, isDark]);

  if (!isOpen || phase === 'done') return null;

  const handleSkip = () => {
    if (reducedMotion) {
      onScatterStartRef.current();
      onCompleteRef.current();
      return;
    }
    skipRef.current = true;
    if (!scatterNotifiedRef.current) {
      scatterNotifiedRef.current = true;
      onScatterStartRef.current();
    }
    setBackdropOpacity(0);
    setWordmarkOpacity(0);
    window.setTimeout(() => {
      setPhase('done');
      onCompleteRef.current();
    }, 260);
  };

  return (
    <div
      role="presentation"
      aria-label="Talent IQ sign-in transition"
      className="fixed inset-0 z-50 overflow-hidden select-none pointer-events-auto"
    >
      {/* Clean initial blank backdrop that dissolves as elements crystallize underneath */}
      <div
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: backdropOpacity,
          background: isDark
            ? 'radial-gradient(circle at 50% 47%, #0B1530 0%, #050B1C 68%, #030712 100%)'
            : 'radial-gradient(circle at 50% 47%, #FFFFFF 0%, #F8FAFC 65%, #EFF4FB 100%)',
        }}
      />

      {/* Particle physics layer */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full pointer-events-none"
      />

      {/* Crisp subtitle underneath the particle-formed "Talent IQ" (plus full wordmark when reduced motion is preferred) */}
      <div
        className="absolute left-0 right-0 flex flex-col items-center pointer-events-none px-6"
        style={{
          top: reducedMotion ? '47%' : `calc(47% + ${Math.round(fontSize * 0.62)}px)`,
          transform: reducedMotion ? 'translateY(-50%)' : 'none',
          opacity: wordmarkOpacity,
          transition: reducedMotion ? 'opacity 320ms ease' : 'opacity 180ms linear',
        }}
      >
        {reducedMotion && (
          <div
            className="font-display font-extrabold tracking-tight leading-none whitespace-nowrap mb-3"
            style={{ fontSize: `${fontSize}px` }}
          >
            <span className={isDark ? 'text-slate-50' : 'text-[#1D1D1F]'}>Talent </span>
            <span className={isDark ? 'text-[#60A5FA]' : 'text-[#0071E3]'}>IQ</span>
          </div>
        )}
        <p
          className={`text-xs sm:text-sm font-medium tracking-[0.14em] uppercase transition-all duration-300 text-center ${
            isDark ? 'text-slate-400' : 'text-[#6E6E73]'
          }`}
          style={{
            opacity: reducedMotion || phase === 'form' ? 0.92 : 0,
            transform: reducedMotion || phase === 'form' ? 'translateY(0)' : 'translateY(6px)',
          }}
        >
          Learning Evaluation &amp; Academic Intelligence
        </p>
      </div>

      {/* Discreet skip affordance (>= 40px target) */}
      <button
        type="button"
        onClick={handleSkip}
        className={`fixed bottom-6 right-6 z-10 inline-flex min-h-[40px] items-center rounded-full border px-4 py-2 text-xs font-semibold backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
          isDark
            ? 'border-slate-700/80 bg-slate-900/75 text-slate-200 hover:bg-slate-800/90'
            : 'border-black/10 bg-white/85 text-[#1D1D1F] hover:bg-white shadow-sm'
        }`}
      >
        Skip Intro
      </button>
    </div>
  );
};
