import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type GoogleColorTone = 'blue' | 'red' | 'yellow' | 'green';

interface GoogleIndicatorCardProps {
  tone: GoogleColorTone;
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon: LucideIcon;
  badgeIcon?: LucideIcon;
  compact?: boolean;
  valueColorMode?: 'neutral' | 'tone';
  className?: string;
}

const TONE_PALETTE: Record<
  GoogleColorTone,
  {
    cardClass: string;
    leftIconClass: string;
    leftIconPlateClass: string;
    rightBadgeClass: string;
    rightIconClass: string;
    valueClass: string;
    waveStart: string;
    waveEnd: string;
    waveBack: string;
  }
> = {
  blue: {
    cardClass: 'tiq-google-card tiq-google-card-blue',
    leftIconClass: 'text-[#1967D2]',
    leftIconPlateClass: 'bg-[#E8F0FE] ring-1 ring-[#4285F4]/25',
    rightBadgeClass: 'tiq-google-emblem-blue',
    rightIconClass: 'text-[#4285F4]',
    valueClass: 'text-[#1967D2]',
    waveStart: '#93C5FD',
    waveEnd: '#4285F4',
    waveBack: '#60A5FA',
  },
  red: {
    cardClass: 'tiq-google-card tiq-google-card-red',
    leftIconClass: 'text-[#C5221F]',
    leftIconPlateClass: 'bg-[#FCE8E6] ring-1 ring-[#EA4335]/25',
    rightBadgeClass: 'tiq-google-emblem-red',
    rightIconClass: 'text-[#EA4335]',
    valueClass: 'text-[#C5221F]',
    waveStart: '#FCA5A5',
    waveEnd: '#EA4335',
    waveBack: '#F87171',
  },
  yellow: {
    cardClass: 'tiq-google-card tiq-google-card-yellow',
    leftIconClass: 'text-[#B06000]',
    leftIconPlateClass: 'bg-[#FEF7E0] ring-1 ring-[#FBBC04]/40',
    rightBadgeClass: 'tiq-google-emblem-yellow',
    rightIconClass: 'text-[#E37400]',
    valueClass: 'text-[#B06000]',
    waveStart: '#FDE68A',
    waveEnd: '#FBBC04',
    waveBack: '#FBBF24',
  },
  green: {
    cardClass: 'tiq-google-card tiq-google-card-green',
    leftIconClass: 'text-[#137333]',
    leftIconPlateClass: 'bg-[#E6F4EA] ring-1 ring-[#34A853]/25',
    rightBadgeClass: 'tiq-google-emblem-green',
    rightIconClass: 'text-[#34A853]',
    valueClass: 'text-[#137333]',
    waveStart: '#86EFAC',
    waveEnd: '#34A853',
    waveBack: '#4ADE80',
  },
};

export const GoogleIndicatorCard: React.FC<GoogleIndicatorCardProps> = ({
  tone,
  label,
  value,
  subtext,
  icon: Icon,
  badgeIcon: BadgeIcon,
  compact = false,
  valueColorMode = 'neutral',
  className = '',
}) => {
  const palette = TONE_PALETTE[tone];
  const RightIcon = BadgeIcon || Icon;
  const gradientId = React.useId();

  return (
    <div
      className={`apple-card-static ${palette.cardClass} relative overflow-hidden ${
        compact ? 'px-4 py-3.5' : 'p-5'
      } ${className}`}
    >
      {/* Layered bottom-right curved wave accent matching reference silhouette */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 96"
        preserveAspectRatio="none"
        className="pointer-events-none select-none absolute bottom-0 right-0 h-[76%] w-[78%]"
      >
        <defs>
          <linearGradient id={`${gradientId}-front`} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.waveStart} stopOpacity="0.16" />
            <stop offset="55%" stopColor={palette.waveStart} stopOpacity="0.28" />
            <stop offset="100%" stopColor={palette.waveEnd} stopOpacity="0.46" />
          </linearGradient>
        </defs>
        <path
          d="M28,96 C92,94 128,44 220,30 L220,96 Z"
          fill={palette.waveBack}
          fillOpacity="0.14"
        />
        <path
          d="M72,96 C128,92 162,56 220,44 L220,96 Z"
          fill={`url(#${gradientId}-front)`}
        />
      </svg>

      <div className={`relative z-10 flex items-center justify-between ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <div className={`flex items-start min-w-0 flex-1 ${compact ? 'gap-2.5' : 'gap-3'}`}>
          <div
            aria-hidden="true"
            className={`shrink-0 flex items-center justify-center rounded-xl ${palette.leftIconPlateClass} ${
              compact ? 'h-8 w-8 mt-0.5' : 'h-9 w-9 mt-0.5'
            }`}
          >
            <Icon
              className={`${palette.leftIconClass} ${compact ? 'h-4 w-4' : 'h-[18px] w-[18px]'}`}
              strokeWidth={2.2}
            />
          </div>

          <div className="min-w-0 flex-1">
            <p
              className={`font-semibold text-[#334155] truncate ${
                compact ? 'text-[11px]' : 'text-xs'
              }`}
            >
              {label}
            </p>
            <div
              className={`font-display font-bold tabular-nums leading-tight ${
                valueColorMode === 'tone' ? palette.valueClass : 'text-[#0F172A]'
              } ${compact ? 'mt-0.5 text-xl' : 'mt-1 text-2xl sm:text-[28px]'}`}
            >
              {value}
            </div>
            {subtext && (
              <div
                className={`text-[#475569] leading-snug ${
                  compact ? 'mt-0.5 text-[10.5px]' : 'mt-1 text-[11px]'
                }`}
              >
                {subtext}
              </div>
            )}
          </div>
        </div>

        <div
          aria-hidden="true"
          className={`pointer-events-none select-none shrink-0 items-center justify-center rounded-2xl ${
            palette.rightBadgeClass
          } ${compact ? 'hidden md:flex h-9 w-9' : 'hidden sm:flex h-11 w-11'}`}
        >
          <RightIcon
            className={`${palette.rightIconClass} opacity-85 ${
              compact ? 'h-[18px] w-[18px]' : 'h-[22px] w-[22px]'
            }`}
            strokeWidth={2}
          />
        </div>
      </div>
    </div>
  );
};
