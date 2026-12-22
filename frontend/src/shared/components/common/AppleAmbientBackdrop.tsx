import React from 'react';
import { useAppearance } from '../../../services/appearanceSettings';

export const AppleAmbientBackdrop: React.FC = () => {
  const { settings, resolvedImageUrl } = useAppearance();
  const isDark = settings.theme === 'dark';

  const durationBase =
    settings.motionSpeed === 'dynamic'
      ? 14
      : settings.motionSpeed === 'gentle'
        ? 36
        : 22;

  const intensityRatio = Math.max(0.2, Math.min(1, settings.intensity / 100));

  // Image visibility scales cleanly with user's intensity slider
  const primaryOpacity = isDark
    ? 0.42 + intensityRatio * 0.48
    : 0.24 + intensityRatio * 0.48;

  const secondaryOpacity = isDark
    ? 0.16 + intensityRatio * 0.22
    : 0.12 + intensityRatio * 0.2;

  // Readability veil balances contrast so cards & text remain crystal clear
  const veilAlphaCenter = isDark
    ? 0.56 - intensityRatio * 0.34
    : 0.72 - intensityRatio * 0.42;
  const veilAlphaEdge = isDark
    ? 0.72 - intensityRatio * 0.32
    : 0.58 - intensityRatio * 0.32;

  const blurStyle =
    settings.backdropBlur > 0 ? `blur(${settings.backdropBlur}px)` : undefined;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none transition-colors duration-500 ${
        isDark ? 'bg-[#050B1C]' : 'bg-[#EEF6FF]'
      }`}
    >
      {/* Layer 1: Primary Flowing Silk Wave Artwork */}
      {resolvedImageUrl && (
        <div
          className={`absolute -inset-[10%] ${
            settings.animateBackground ? 'wave-flow-primary' : ''
          }`}
          style={{
            animationDuration: settings.animateBackground ? `${durationBase}s` : undefined,
          }}
        >
          <img
            src={resolvedImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center transition-opacity duration-500"
            style={{
              opacity: primaryOpacity,
              filter: blurStyle,
            }}
            draggable={false}
          />
        </div>
      )}

      {/* Layer 2: Counter-Drifting Specular Wave Sheen (creates continuous ripple along wave folds) */}
      {resolvedImageUrl && (
        <div
          className={`absolute -inset-[12%] ${
            settings.animateBackground ? 'wave-flow-secondary' : ''
          }`}
          style={{
            animationDuration: settings.animateBackground
              ? `${Math.round(durationBase * 1.32)}s`
              : undefined,
            mixBlendMode: isDark ? 'screen' : 'soft-light',
          }}
        >
          <img
            src={resolvedImageUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center scale-x-[-1] transition-opacity duration-500"
            style={{
              opacity: secondaryOpacity,
              filter: `blur(${Math.max(2, settings.backdropBlur + 2)}px) saturate(1.14)`,
            }}
            draggable={false}
          />
        </div>
      )}

      {/* Layer 3: Subtle Luminous Caustic Orbs aligned with the wave palette */}
      <div
        className={`absolute -top-[18%] -left-[12%] h-[62vh] w-[62vw] rounded-full ${
          settings.animateBackground ? 'wave-caustic-a' : ''
        }`}
        style={{
          animationDuration: settings.animateBackground
            ? `${Math.round(durationBase * 0.9)}s`
            : undefined,
          background: isDark
            ? 'radial-gradient(circle, rgba(66,133,244,0.34) 0%, rgba(99,102,241,0.14) 45%, transparent 72%)'
            : 'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(251,188,5,0.14) 48%, transparent 72%)',
          filter: 'blur(42px)',
          opacity: 0.55 * intensityRatio + 0.15,
        }}
      />

      <div
        className={`absolute -bottom-[20%] -right-[10%] h-[60vh] w-[60vw] rounded-full ${
          settings.animateBackground ? 'wave-caustic-b' : ''
        }`}
        style={{
          animationDuration: settings.animateBackground
            ? `${Math.round(durationBase * 1.15)}s`
            : undefined,
          background: isDark
            ? 'radial-gradient(circle, rgba(59,130,246,0.30) 0%, rgba(30,64,175,0.16) 46%, transparent 74%)'
            : 'radial-gradient(circle, rgba(66,133,244,0.22) 0%, rgba(14,165,233,0.12) 48%, transparent 74%)',
          filter: 'blur(46px)',
          opacity: 0.55 * intensityRatio + 0.15,
        }}
      />

      {/* Layer 4: Adaptive Frosted Contrast Veil for Crisp Typography */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: isDark
            ? `radial-gradient(ellipse 95% 88% at 50% 38%, rgba(7, 13, 30, ${veilAlphaCenter.toFixed(2)}) 0%, rgba(5, 10, 24, ${veilAlphaEdge.toFixed(2)}) 100%)`
            : `radial-gradient(ellipse 95% 88% at 50% 38%, rgba(255, 255, 255, ${veilAlphaCenter.toFixed(2)}) 0%, rgba(242, 247, 255, ${veilAlphaEdge.toFixed(2)}) 100%)`,
        }}
      />
    </div>
  );
};
