import React from 'react';
import metallicTextureUrl from '../assets/images/metallic_ring_texture.webp';

export const AppleAmbientBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f4f7ff] select-none"
    >
      {/* Subtle drifting liquid-cobalt & silver glass texture */}
      <div className="metallic-texture-drift absolute -inset-[8%]">
        <img
          src={metallicTextureUrl}
          alt=""
          className="h-full w-full object-cover object-center opacity-35"
          draggable={false}
        />
      </div>

      {/* Soft pearlescent fade keeping the background calm and foreground content crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 45%, rgba(255, 255, 255, 0.48) 0%, rgba(246, 248, 255, 0.28) 65%, rgba(240, 244, 255, 0.34) 100%)',
        }}
      />
    </div>
  );
};
