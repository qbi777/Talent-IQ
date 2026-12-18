import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import lightWaveUrl from '../../assets/images/light_wave_wallpaper_1796156133073.jpg';
import darkWaveUrl from '../../assets/images/dark_wave_wallpaper_1796156133365.jpg';
import type { AtmospherePresetMode } from '../../features/atmosphere/atmosphereEngine';

export type ThemeMode = 'light' | 'dark';
export type BackgroundImageMode = 'auto' | 'light_wave' | 'dark_wave' | 'minimal';
export type MotionSpeed = 'gentle' | 'normal' | 'dynamic';

export interface AppearanceSettings {
  theme: ThemeMode;
  backgroundMode: BackgroundImageMode;
  animateBackground: boolean;
  motionSpeed: MotionSpeed;
  intensity: number; // 20..100
  backdropBlur: number; // 0..12 (px)
  topAtmosphere: AtmospherePresetMode;
}

export const LIGHT_WAVE_IMAGE = lightWaveUrl;
export const DARK_WAVE_IMAGE = darkWaveUrl;

const STORAGE_KEY = 'talentiq_appearance_v1';

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  theme: 'light',
  backgroundMode: 'auto',
  animateBackground: true,
  motionSpeed: 'normal',
  intensity: 64,
  backdropBlur: 0,
  topAtmosphere: 'auto',
};

const VALID_ATMOSPHERE_MODES = new Set<AtmospherePresetMode>([
  'auto',
  'christmas_city_night',
  'clear_day',
  'starry_night',
  'snowfall',
  'rain_clouds',
  'autumn_breeze',
  'off',
]);

function sanitizeSettings(raw: Partial<AppearanceSettings> | null | undefined): AppearanceSettings {
  const base = { ...DEFAULT_APPEARANCE_SETTINGS };
  if (!raw || typeof raw !== 'object') return base;

  const theme: ThemeMode = raw.theme === 'dark' ? 'dark' : 'light';
  const backgroundMode: BackgroundImageMode =
    raw.backgroundMode === 'light_wave' ||
    raw.backgroundMode === 'dark_wave' ||
    raw.backgroundMode === 'minimal' ||
    raw.backgroundMode === 'auto'
      ? raw.backgroundMode
      : 'auto';
  const animateBackground =
    typeof raw.animateBackground === 'boolean' ? raw.animateBackground : true;
  const motionSpeed: MotionSpeed =
    raw.motionSpeed === 'gentle' || raw.motionSpeed === 'dynamic' || raw.motionSpeed === 'normal'
      ? raw.motionSpeed
      : 'normal';
  const intensity =
    typeof raw.intensity === 'number' && Number.isFinite(raw.intensity)
      ? Math.max(20, Math.min(100, Math.round(raw.intensity)))
      : base.intensity;
  const backdropBlur =
    typeof raw.backdropBlur === 'number' && Number.isFinite(raw.backdropBlur)
      ? Math.max(0, Math.min(12, Math.round(raw.backdropBlur)))
      : base.backdropBlur;
  const topAtmosphere: AtmospherePresetMode =
    raw.topAtmosphere && VALID_ATMOSPHERE_MODES.has(raw.topAtmosphere)
      ? raw.topAtmosphere
      : 'auto';

  return {
    theme,
    backgroundMode,
    animateBackground,
    motionSpeed,
    intensity,
    backdropBlur,
    topAtmosphere,
  };
}

function loadStoredSettings(): AppearanceSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_APPEARANCE_SETTINGS;
  }
}

interface AppearanceContextValue {
  settings: AppearanceSettings;
  updateSettings: (patch: Partial<AppearanceSettings>) => void;
  setTheme: (theme: ThemeMode) => void;
  resetSettings: () => void;
  resolvedImageUrl: string | null;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export const AppearanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppearanceSettings>(() => loadStoredSettings());

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppearanceSettings>) => {
    setSettings((prev) => sanitizeSettings({ ...prev, ...patch }));
  }, []);

  const setTheme = useCallback((theme: ThemeMode) => {
    setSettings((prev) => sanitizeSettings({ ...prev, theme }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_APPEARANCE_SETTINGS);
  }, []);

  const resolvedImageUrl =
    settings.backgroundMode === 'minimal'
      ? null
      : settings.backgroundMode === 'light_wave'
        ? LIGHT_WAVE_IMAGE
        : settings.backgroundMode === 'dark_wave'
          ? DARK_WAVE_IMAGE
          : settings.theme === 'dark'
            ? DARK_WAVE_IMAGE
            : LIGHT_WAVE_IMAGE;

  return (
    <AppearanceContext.Provider
      value={{
        settings,
        updateSettings,
        setTheme,
        resetSettings,
        resolvedImageUrl,
      }}
    >
      {children}
    </AppearanceContext.Provider>
  );
};

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext);
  if (!ctx) {
    return {
      settings: DEFAULT_APPEARANCE_SETTINGS,
      updateSettings: () => {},
      setTheme: () => {},
      resetSettings: () => {},
      resolvedImageUrl: LIGHT_WAVE_IMAGE,
    };
  }
  return ctx;
}
