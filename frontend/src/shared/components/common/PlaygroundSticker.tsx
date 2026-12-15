import React, { useEffect, useRef, useState } from 'react';

interface PlaygroundStickerProps {
  className?: string;
}

export const PlaygroundSticker: React.FC<PlaygroundStickerProps> = ({
  className = '',
}) => {
  const [infoOpen, setInfoOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!infoOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setInfoOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInfoOpen(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [infoOpen]);

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center shrink-0 select-none ${className}`}
    >
      <button
        type="button"
        onClick={() => setInfoOpen((prev) => !prev)}
        aria-expanded={infoOpen}
        aria-label="Play Ground sandbox mode details"
        title="Play Ground — View-only Google Sheet sandbox (edits reset on refresh)"
        className="group relative inline-flex items-center justify-center rounded-[8px] border border-[#D97706]/55 bg-gradient-to-br from-[#FFE359] via-[#FFC524] to-[#F59E0B] px-2.5 py-1 pr-3.5 ring-[2px] ring-white/95 dark:ring-[#0b1325] shadow-[0_4px_12px_-2px_rgba(180,83,9,0.34),0_2px_4px_rgba(15,23,42,0.16)] -rotate-2 hover:rotate-0 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer overflow-hidden"
      >
        {/* Subtle vinyl glossy top highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[48%] bg-gradient-to-b from-white/45 to-transparent"
        />

        <span className="relative z-10 font-display text-[11px] font-extrabold tracking-[-0.015em] leading-none text-neutral-950 whitespace-nowrap">
          Play Ground
        </span>

        {/* Die-cut peeled bottom-right corner */}
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className="pointer-events-none absolute bottom-0 right-0 h-2.5 w-2.5"
        >
          <path d="M12 0 L12 12 L0 12 Z" fill="rgba(15, 23, 42, 0.14)" />
          <path d="M12 2 L2 12 L2 5.5 Q2 2 5.5 2 Z" fill="#FFF3B0" />
          <path d="M12 2 L2 12" stroke="#D97706" strokeWidth="0.6" strokeOpacity="0.45" />
        </svg>
      </button>

      {infoOpen && (
        <div
          role="dialog"
          aria-label="Play Ground sandbox details"
          className="absolute left-0 top-full mt-2.5 z-50 w-72 rounded-2xl border border-black/[0.08] bg-white/95 p-3.5 text-left shadow-[0_16px_38px_-8px_rgba(15,23,42,0.22)] backdrop-blur-xl"
        >
          <p className="font-display text-xs font-bold text-[#1D1D1F]">
            Play Ground Sandbox
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-[#6E6E73]">
            Google Sheets and Drive remain strictly view-only. Any new exams,
            edits, deletions, or live mark simulations stay in memory and reset
            when you refresh.
          </p>
        </div>
      )}
    </div>
  );
};
