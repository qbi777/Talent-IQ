import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CloudSun,
  Image as ImageIcon,
  Layers,
  Moon,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Waves,
  X,
} from 'lucide-react';
import {
  DARK_WAVE_IMAGE,
  LIGHT_WAVE_IMAGE,
  useAppearance,
  type BackgroundImageMode,
  type MotionSpeed,
} from '../../../services/appearanceSettings';
import type { AtmospherePresetMode } from '../../../features/atmosphere/atmosphereEngine';

interface HeaderSettingsControlProps {
  compact?: boolean;
}

export const HeaderSettingsControl: React.FC<HeaderSettingsControlProps> = ({
  compact = false,
}) => {
  const { settings, updateSettings, setTheme, resetSettings } = useAppearance();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const isDark = settings.theme === 'dark';

  const bgChoices: Array<{
    id: BackgroundImageMode;
    label: string;
    desc: string;
    thumb?: string;
  }> = [
    {
      id: 'auto',
      label: 'Match Theme',
      desc: 'Switches wave artwork automatically',
      thumb: isDark ? DARK_WAVE_IMAGE : LIGHT_WAVE_IMAGE,
    },
    {
      id: 'light_wave',
      label: 'Light Horizon',
      desc: 'Bright cyan & warm gold silk wave',
      thumb: LIGHT_WAVE_IMAGE,
    },
    {
      id: 'dark_wave',
      label: 'Cobalt Silk',
      desc: 'Deep royal indigo wave ribbon',
      thumb: DARK_WAVE_IMAGE,
    },
    {
      id: 'minimal',
      label: 'Minimal Solid',
      desc: 'Clean gradient without artwork',
    },
  ];

  const speedOptions: Array<{ id: MotionSpeed; label: string }> = [
    { id: 'gentle', label: 'Gentle' },
    { id: 'normal', label: 'Normal' },
    { id: 'dynamic', label: 'Dynamic' },
  ];

  const atmosphereOptions: Array<{ id: AtmospherePresetMode; label: string }> = [
    { id: 'auto', label: 'Auto (Seasonal Sky)' },
    { id: 'christmas_city_night', label: 'Christmas City Night' },
    { id: 'clear_day', label: 'Clear Day' },
    { id: 'starry_night', label: 'Starry Night' },
    { id: 'snowfall', label: 'Snowfall' },
    { id: 'rain_clouds', label: 'Rain & Clouds' },
    { id: 'autumn_breeze', label: 'Autumn Breeze' },
    { id: 'off', label: 'Off' },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Appearance and Background Settings"
        title="Appearance & Background Settings"
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
          isDark
            ? 'border-white/15 bg-slate-800/75 text-slate-100 hover:bg-slate-700/85'
            : 'border-black/[0.09] bg-white/75 text-[#1D1D1F] hover:bg-white shadow-2xs'
        }`}
      >
        <Settings className="h-3.5 w-3.5 text-[#4285F4]" />
        {!compact && <span>Settings</span>}
        <span
          className={`inline-flex items-center justify-center rounded-full p-0.5 ${
            isDark ? 'text-[#FBBC05]' : 'text-[#4285F4]'
          }`}
          aria-hidden="true"
        >
          {isDark ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="appearance-settings-title"
          >
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm transition-opacity"
              onClick={() => setOpen(false)}
            />

            {/* Settings Panel */}
            <div
              className={`relative z-10 w-full max-w-xl rounded-3xl border shadow-2xl overflow-hidden transition-colors ${
                isDark
                  ? 'border-white/15 bg-[#0B1325]/95 text-slate-100 backdrop-blur-2xl'
                  : 'border-black/[0.08] bg-white/95 text-[#0F172A] backdrop-blur-2xl'
              }`}
            >
              {/* Google 4-color hairline accent */}
              <div className="grid grid-cols-4 h-1 w-full">
                <div className="bg-[#4285F4]" />
                <div className="bg-[#EA4335]" />
                <div className="bg-[#FBBC05]" />
                <div className="bg-[#34A853]" />
              </div>

              {/* Header */}
              <div
                className={`flex items-center justify-between px-6 py-4 border-b ${
                  isDark ? 'border-white/10' : 'border-black/[0.06]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-2xl ${
                      isDark ? 'bg-[#4285F4]/20 text-[#60A5FA]' : 'bg-[#E8F0FE] text-[#1967D2]'
                    }`}
                  >
                    <SlidersHorizontal className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h2
                      id="appearance-settings-title"
                      className="font-display text-base font-bold tracking-tight"
                    >
                      Appearance &amp; Background Settings
                    </h2>
                    <p
                      className={`text-[11.5px] ${
                        isDark ? 'text-slate-400' : 'text-[#64748B]'
                      }`}
                    >
                      Switch Light / Dark mode and customize live animated background waves
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close settings"
                  className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                      : 'text-[#64748B] hover:bg-black/[0.06] hover:text-[#0F172A]'
                  }`}
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* Body */}
              <div className="max-h-[75vh] overflow-y-auto px-6 py-5 space-y-6">
                {/* 1. Theme Mode */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#4285F4]">
                      Theme Mode
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isDark ? 'text-slate-400' : 'text-[#64748B]'
                      }`}
                    >
                      Active: {isDark ? 'Dark Mode' : 'Light Mode'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      className={`group relative overflow-hidden rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        !isDark
                          ? 'border-[#4285F4] ring-2 ring-[#4285F4]/25 bg-[#E8F0FE]/45'
                          : isDark
                            ? 'border-white/10 bg-white/[0.04] hover:border-white/25'
                            : 'border-black/[0.08] bg-slate-50 hover:border-black/20'
                      }`}
                    >
                      <div className="relative h-16 w-full overflow-hidden rounded-xl mb-2.5 border border-black/10">
                        <img
                          src={LIGHT_WAVE_IMAGE}
                          alt="Light mode wave preview"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {!isDark && (
                          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#4285F4] text-white shadow">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Sun className="h-3.5 w-3.5 text-[#FBBC05]" />
                        <span className="text-xs font-bold">Light Mode</span>
                      </div>
                      <p
                        className={`text-[10.5px] mt-0.5 ${
                          isDark ? 'text-slate-400' : 'text-[#64748B]'
                        }`}
                      >
                        Luminous sky wave &amp; crisp frosted cards
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      className={`group relative overflow-hidden rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        isDark
                          ? 'border-[#4285F4] ring-2 ring-[#4285F4]/30 bg-[#4285F4]/15'
                          : 'border-black/[0.08] bg-slate-50 hover:border-black/20'
                      }`}
                    >
                      <div className="relative h-16 w-full overflow-hidden rounded-xl mb-2.5 border border-white/15">
                        <img
                          src={DARK_WAVE_IMAGE}
                          alt="Dark mode wave preview"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {isDark && (
                          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#4285F4] text-white shadow">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Moon className="h-3.5 w-3.5 text-[#60A5FA]" />
                        <span className="text-xs font-bold">Dark Mode</span>
                      </div>
                      <p
                        className={`text-[10.5px] mt-0.5 ${
                          isDark ? 'text-slate-400' : 'text-[#64748B]'
                        }`}
                      >
                        Deep cobalt wave &amp; obsidian glass cards
                      </p>
                    </button>
                  </div>
                </div>

                {/* 2. Background Artwork Choice */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-[#34A853]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#34A853]">
                      Background Artwork
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {bgChoices.map((choice) => {
                      const active = settings.backgroundMode === choice.id;
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          onClick={() => updateSettings({ backgroundMode: choice.id })}
                          className={`rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#4285F4] bg-[#4285F4]/10 ring-1 ring-[#4285F4]/30'
                              : isDark
                                ? 'border-white/10 bg-white/[0.03] hover:border-white/20'
                                : 'border-black/[0.08] bg-slate-50/70 hover:border-black/20'
                          }`}
                        >
                          <div className="h-9 w-full rounded-lg overflow-hidden mb-2 border border-black/10 flex items-center justify-center">
                            {choice.thumb ? (
                              <img
                                src={choice.thumb}
                                alt={choice.label}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div
                                className={`h-full w-full flex items-center justify-center ${
                                  isDark ? 'bg-slate-900' : 'bg-slate-100'
                                }`}
                              >
                                <Layers className="h-4 w-4 opacity-50" />
                              </div>
                            )}
                          </div>
                          <p className="text-[11.5px] font-semibold leading-tight">{choice.label}</p>
                          <p
                            className={`text-[10px] leading-snug mt-0.5 ${
                              isDark ? 'text-slate-400' : 'text-[#64748B]'
                            }`}
                          >
                            {choice.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Background Motion & Speed */}
                <div
                  className={`rounded-2xl border p-4 space-y-4 ${
                    isDark
                      ? 'border-white/10 bg-white/[0.03]'
                      : 'border-black/[0.07] bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-2.5">
                      <Waves className="h-4 w-4 text-[#4285F4] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold">Animated Wave Element Movement</p>
                        <p
                          className={`text-[11px] ${
                            isDark ? 'text-slate-400' : 'text-[#64748B]'
                          }`}
                        >
                          Continuously glides fluid silk folds &amp; luminous light ripples
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.animateBackground}
                      onClick={() =>
                        updateSettings({ animateBackground: !settings.animateBackground })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        settings.animateBackground
                          ? 'bg-[#4285F4]'
                          : isDark
                            ? 'bg-slate-700'
                            : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                          settings.animateBackground ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {settings.animateBackground && settings.backgroundMode !== 'minimal' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-black/[0.06] dark:border-white/10">
                      <span
                        className={`text-[11px] font-medium flex items-center gap-1.5 ${
                          isDark ? 'text-slate-300' : 'text-[#475569]'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#FBBC05]" />
                        Movement Cadence
                      </span>
                      <div
                        className={`inline-flex rounded-xl p-1 border ${
                          isDark
                            ? 'border-white/10 bg-slate-900/80'
                            : 'border-black/[0.07] bg-white'
                        }`}
                      >
                        {speedOptions.map((opt) => {
                          const active = settings.motionSpeed === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updateSettings({ motionSpeed: opt.id })}
                              className={`rounded-lg px-3 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                                active
                                  ? 'bg-[#4285F4] text-white shadow-2xs'
                                  : isDark
                                    ? 'text-slate-300 hover:text-white'
                                    : 'text-[#475569] hover:text-[#0F172A]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/10">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-semibold flex items-center gap-1.5 ${
                          isDark ? 'text-slate-200' : 'text-[#1D1D1F]'
                        }`}
                      >
                        <CloudSun className="h-3.5 w-3.5 text-[#4285F4]" />
                        Top Shaded Sky Animation (After Login)
                      </span>
                      <span
                        className={`text-[10.5px] ${
                          isDark ? 'text-slate-400' : 'text-[#64748B]'
                        }`}
                      >
                        Climate, Month &amp; Day/Night
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {atmosphereOptions.map((opt) => {
                        const active = settings.topAtmosphere === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ topAtmosphere: opt.id })}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                              active
                                ? 'border-[#4285F4] bg-[#4285F4] text-white shadow-2xs'
                                : isDark
                                  ? 'border-white/10 bg-slate-900/70 text-slate-300 hover:text-white'
                                  : 'border-black/[0.08] bg-white text-[#475569] hover:text-[#0F172A]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 4. Intensity & Softness Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      isDark
                        ? 'border-white/10 bg-white/[0.03]'
                        : 'border-black/[0.07] bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Background Intensity</span>
                      <span className="font-mono text-[11px] text-[#4285F4] font-bold tabular-nums">
                        {settings.intensity}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={100}
                      step={2}
                      value={settings.intensity}
                      onChange={(e) =>
                        updateSettings({ intensity: Number(e.target.value) })
                      }
                      aria-label="Background Intensity"
                      className="w-full accent-[#4285F4] cursor-pointer"
                    />
                    <div
                      className={`flex justify-between text-[10px] ${
                        isDark ? 'text-slate-400' : 'text-[#64748B]'
                      }`}
                    >
                      <span>Subtle</span>
                      <span>Balanced</span>
                      <span>Vivid</span>
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      isDark
                        ? 'border-white/10 bg-white/[0.03]'
                        : 'border-black/[0.07] bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">Atmospheric Softness</span>
                      <span className="font-mono text-[11px] text-[#34A853] font-bold tabular-nums">
                        {settings.backdropBlur}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      value={settings.backdropBlur}
                      onChange={(e) =>
                        updateSettings({ backdropBlur: Number(e.target.value) })
                      }
                      aria-label="Atmospheric Blur"
                      className="w-full accent-[#34A853] cursor-pointer"
                    />
                    <div
                      className={`flex justify-between text-[10px] ${
                        isDark ? 'text-slate-400' : 'text-[#64748B]'
                      }`}
                    >
                      <span>Crisp Silk</span>
                      <span>Soft</span>
                      <span>Frosted</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div
                className={`flex items-center justify-between px-6 py-3.5 border-t ${
                  isDark ? 'border-white/10 bg-white/[0.02]' : 'border-black/[0.06] bg-slate-50/70'
                }`}
              >
                <button
                  type="button"
                  onClick={resetSettings}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isDark
                      ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                      : 'text-[#475569] hover:bg-black/[0.06] hover:text-[#0F172A]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Defaults
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="apple-btn-primary px-5 py-1.5 text-xs cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
