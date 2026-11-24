import React from 'react';

export const AppleAmbientBackdrop: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#eceef6] select-none"
    >
      {/* Drifting uploaded Apple-style 3D liquid glass element */}
      <div className="wallpaper-drift absolute -inset-[8%]">
        <img
          src="/assets/aistudio/image_c13a2283_optimized.png"
          alt=""
          className="h-full w-full object-cover object-center opacity-75"
          draggable={false}
        />
      </div>

      {/* Balanced pearlescent veil preserving dark text contrast outside cards */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 75% at 50% 35%, rgba(248, 249, 253, 0.42) 0%, rgba(242, 244, 251, 0.24) 65%, rgba(236, 238, 246, 0.32) 100%)',
        }}
      />
    </div>
  );
};
