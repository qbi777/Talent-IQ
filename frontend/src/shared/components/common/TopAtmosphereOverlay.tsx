import React, { useEffect, useMemo, useState } from 'react';
import { useAppearance } from '../../../services/appearanceSettings';
import { resolveAtmosphereDescriptor } from '../../../features/atmosphere/atmosphereEngine';

interface TopAtmosphereOverlayProps {
  enabled: boolean;
}

interface LiveClimateCache {
  weatherCode: number;
  temperatureC?: number;
  isDay?: boolean;
  fetchedAt: number;
}

const CLIMATE_CACHE_KEY = 'talentiq_live_climate_v1';
const CLIMATE_CACHE_TTL_MS = 30 * 60 * 1000;

function readCachedClimate(): LiveClimateCache | null {
  try {
    const raw = window.localStorage.getItem(CLIMATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveClimateCache;
    if (
      !parsed ||
      typeof parsed.weatherCode !== 'number' ||
      typeof parsed.fetchedAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.fetchedAt > CLIMATE_CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

const CLOUD_LAYERS = [
  { id: 'c1', top: '12%', width: 220, height: 64, duration: 54, delay: -8, opacity: 0.24, reverse: false },
  { id: 'c2', top: '26%', width: 280, height: 78, duration: 68, delay: -31, opacity: 0.18, reverse: true },
  { id: 'c3', top: '6%', width: 170, height: 52, duration: 48, delay: -21, opacity: 0.20, reverse: false },
  { id: 'c4', top: '40%', width: 240, height: 68, duration: 76, delay: -44, opacity: 0.14, reverse: true },
  { id: 'c5', top: '20%', width: 195, height: 56, duration: 62, delay: -14, opacity: 0.19, reverse: false },
];

const STAR_NODES = [
  { id: 'st1', left: '6%', top: '14%', size: 2.5, delay: -0.4, dur: 3.6, sparkle: false },
  { id: 'st2', left: '12%', top: '34%', size: 3.5, delay: -1.7, dur: 4.4, sparkle: true },
  { id: 'st3', left: '19%', top: '18%', size: 2, delay: -2.2, dur: 3.2, sparkle: false },
  { id: 'st4', left: '24%', top: '48%', size: 3, delay: -0.9, dur: 4.8, sparkle: false },
  { id: 'st5', left: '31%', top: '12%', size: 4, delay: -3.1, dur: 4.1, sparkle: true },
  { id: 'st6', left: '37%', top: '36%', size: 2, delay: -1.2, dur: 3.5, sparkle: false },
  { id: 'st7', left: '43%', top: '22%', size: 2.5, delay: -2.6, dur: 4.6, sparkle: false },
  { id: 'st8', left: '49%', top: '44%', size: 3.5, delay: -0.3, dur: 3.9, sparkle: true },
  { id: 'st9', left: '55%', top: '14%', size: 2, delay: -2.8, dur: 3.4, sparkle: false },
  { id: 'st10', left: '61%', top: '31%', size: 3, delay: -1.5, dur: 4.2, sparkle: false },
  { id: 'st11', left: '67%', top: '19%', size: 4, delay: -0.7, dur: 4.7, sparkle: true },
  { id: 'st12', left: '72%', top: '49%', size: 2, delay: -3.4, dur: 3.7, sparkle: false },
  { id: 'st13', left: '78%', top: '12%', size: 2.5, delay: -2.1, dur: 4.0, sparkle: false },
  { id: 'st14', left: '84%', top: '38%', size: 3.5, delay: -1.1, dur: 4.5, sparkle: true },
  { id: 'st15', left: '91%', top: '24%', size: 2.5, delay: -2.9, dur: 3.8, sparkle: false },
  { id: 'st16', left: '95%', top: '44%', size: 2, delay: -0.5, dur: 3.3, sparkle: false },
  { id: 'st17', left: '15%', top: '56%', size: 2, delay: -2.4, dur: 4.3, sparkle: false },
  { id: 'st18', left: '52%', top: '27%', size: 2, delay: -1.9, dur: 3.5, sparkle: false },
];

const SNOW_NODES = [
  { id: 'sn1', left: '3%', size: 4, dur: 8.5, delay: -1.2, opacity: 0.78 },
  { id: 'sn2', left: '7%', size: 6, dur: 11.2, delay: -4.6, opacity: 0.9 },
  { id: 'sn3', left: '11%', size: 3.5, dur: 7.8, delay: -2.1, opacity: 0.7 },
  { id: 'sn4', left: '15%', size: 5.5, dur: 10.4, delay: -6.8, opacity: 0.84 },
  { id: 'sn5', left: '19%', size: 4, dur: 9.1, delay: -3.4, opacity: 0.74 },
  { id: 'sn6', left: '23%', size: 6.5, dur: 12.0, delay: -8.2, opacity: 0.92 },
  { id: 'sn7', left: '27%', size: 3.5, dur: 8.0, delay: -0.9, opacity: 0.72 },
  { id: 'sn8', left: '31%', size: 5, dur: 9.8, delay: -5.3, opacity: 0.8 },
  { id: 'sn9', left: '35%', size: 4.5, dur: 10.7, delay: -2.7, opacity: 0.76 },
  { id: 'sn10', left: '39%', size: 6, dur: 11.6, delay: -7.1, opacity: 0.86 },
  { id: 'sn11', left: '43%', size: 3.5, dur: 8.3, delay: -4.1, opacity: 0.7 },
  { id: 'sn12', left: '47%', size: 5.5, dur: 9.5, delay: -1.6, opacity: 0.82 },
  { id: 'sn13', left: '51%', size: 4, dur: 10.9, delay: -6.0, opacity: 0.76 },
  { id: 'sn14', left: '55%', size: 6.5, dur: 11.8, delay: -3.9, opacity: 0.88 },
  { id: 'sn15', left: '59%', size: 3.5, dur: 7.9, delay: -7.6, opacity: 0.68 },
  { id: 'sn16', left: '63%', size: 5, dur: 9.6, delay: -2.4, opacity: 0.8 },
  { id: 'sn17', left: '67%', size: 4.5, dur: 10.2, delay: -5.7, opacity: 0.78 },
  { id: 'sn18', left: '71%', size: 6, dur: 11.4, delay: -0.5, opacity: 0.86 },
  { id: 'sn19', left: '75%', size: 4, dur: 8.7, delay: -4.9, opacity: 0.74 },
  { id: 'sn20', left: '79%', size: 5, dur: 9.9, delay: -8.5, opacity: 0.79 },
  { id: 'sn21', left: '83%', size: 4.5, dur: 10.3, delay: -3.1, opacity: 0.82 },
  { id: 'sn22', left: '87%', size: 6, dur: 11.7, delay: -6.3, opacity: 0.88 },
  { id: 'sn23', left: '91%', size: 3.5, dur: 8.4, delay: -1.8, opacity: 0.72 },
  { id: 'sn24', left: '95%', size: 5.5, dur: 10.1, delay: -7.4, opacity: 0.84 },
  { id: 'sn25', left: '98%', size: 4, dur: 9.0, delay: -4.2, opacity: 0.74 },
  { id: 'sn26', left: '49%', size: 7, dur: 12.6, delay: -9.1, opacity: 0.9 },
];

const CHRISTMAS_LIGHT_COLORS = ['#EA4335', '#FBBC04', '#34A853', '#60A5FA', '#FDE68A'];

const CHRISTMAS_GARLAND_BULBS = Array.from({ length: 34 }, (_, idx) => {
  const t = idx / 33;
  const x = 18 + t * 1404;
  // Smooth scalloped catenary sag across two bays across 1440px width
  const sag =
    idx % 17 === 0
      ? 10
      : 10 + Math.sin(((idx % 17) / 16) * Math.PI) * 23;
  return {
    id: `cb-${idx}`,
    x,
    y: sag,
    color: CHRISTMAS_LIGHT_COLORS[idx % CHRISTMAS_LIGHT_COLORS.length],
    groupB: idx % 2 === 1,
    delay: -((idx * 0.37) % 2.8),
  };
});

interface CityBuildingSpec {
  id: string;
  x: number;
  width: number;
  height: number;
  roof?: 'flat' | 'gable' | 'spire';
  snowCap?: boolean;
  windows?: Array<{ rx: number; ry: number; color: string; twinkle?: 'a' | 'b' }>;
  fairyLights?: boolean;
}

const CITY_BUILDINGS_FRONT: CityBuildingSpec[] = [
  {
    id: 'b1',
    x: 18,
    width: 66,
    height: 74,
    roof: 'gable',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 14, ry: 22, color: '#FDE68A', twinkle: 'a' },
      { rx: 38, ry: 22, color: '#FCD34D' },
      { rx: 14, ry: 42, color: '#FCD34D', twinkle: 'b' },
      { rx: 38, ry: 42, color: '#93C5FD' },
    ],
  },
  {
    id: 'b2',
    x: 92,
    width: 54,
    height: 104,
    roof: 'flat',
    snowCap: true,
    windows: [
      { rx: 11, ry: 18, color: '#FDE68A', twinkle: 'b' },
      { rx: 30, ry: 18, color: '#BAE6FD' },
      { rx: 11, ry: 38, color: '#FCD34D' },
      { rx: 30, ry: 38, color: '#FDE68A', twinkle: 'a' },
      { rx: 11, ry: 58, color: '#93C5FD' },
      { rx: 30, ry: 58, color: '#FCD34D' },
    ],
  },
  {
    id: 'b3',
    x: 158,
    width: 78,
    height: 62,
    roof: 'gable',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 16, ry: 20, color: '#FCD34D' },
      { rx: 36, ry: 20, color: '#FDE68A', twinkle: 'a' },
      { rx: 56, ry: 20, color: '#FCD34D' },
      { rx: 24, ry: 39, color: '#BAE6FD', twinkle: 'b' },
      { rx: 46, ry: 39, color: '#FDE68A' },
    ],
  },
  {
    id: 'b4',
    x: 246,
    width: 62,
    height: 122,
    roof: 'spire',
    snowCap: true,
    windows: [
      { rx: 14, ry: 26, color: '#FDE68A', twinkle: 'a' },
      { rx: 36, ry: 26, color: '#FCD34D' },
      { rx: 14, ry: 48, color: '#93C5FD', twinkle: 'b' },
      { rx: 36, ry: 48, color: '#FDE68A' },
      { rx: 25, ry: 72, color: '#FCD34D' },
    ],
  },
  {
    id: 'b5',
    x: 320,
    width: 82,
    height: 70,
    roof: 'flat',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 12, ry: 18, color: '#FCD34D', twinkle: 'b' },
      { rx: 34, ry: 18, color: '#FDE68A' },
      { rx: 56, ry: 18, color: '#BAE6FD', twinkle: 'a' },
      { rx: 22, ry: 40, color: '#FDE68A' },
      { rx: 46, ry: 40, color: '#FCD34D' },
    ],
  },
  {
    id: 'b6',
    x: 416,
    width: 60,
    height: 92,
    roof: 'gable',
    snowCap: true,
    windows: [
      { rx: 14, ry: 24, color: '#FDE68A', twinkle: 'a' },
      { rx: 36, ry: 24, color: '#BAE6FD' },
      { rx: 14, ry: 48, color: '#FCD34D' },
      { rx: 36, ry: 48, color: '#FDE68A', twinkle: 'b' },
    ],
  },
  {
    id: 'b7',
    x: 492,
    width: 64,
    height: 54,
    roof: 'flat',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 14, ry: 16, color: '#FDE68A' },
      { rx: 38, ry: 16, color: '#FCD34D', twinkle: 'a' },
    ],
  },
  {
    id: 'b8',
    x: 880,
    width: 70,
    height: 60,
    roof: 'gable',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 15, ry: 20, color: '#FCD34D', twinkle: 'b' },
      { rx: 42, ry: 20, color: '#FDE68A' },
      { rx: 28, ry: 38, color: '#93C5FD' },
    ],
  },
  {
    id: 'b9',
    x: 964,
    width: 58,
    height: 112,
    roof: 'flat',
    snowCap: true,
    windows: [
      { rx: 12, ry: 18, color: '#FDE68A', twinkle: 'a' },
      { rx: 34, ry: 18, color: '#FCD34D' },
      { rx: 12, ry: 40, color: '#BAE6FD', twinkle: 'b' },
      { rx: 34, ry: 40, color: '#FDE68A' },
      { rx: 12, ry: 64, color: '#FCD34D' },
      { rx: 34, ry: 64, color: '#93C5FD' },
    ],
  },
  {
    id: 'b10',
    x: 1034,
    width: 78,
    height: 76,
    roof: 'gable',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 14, ry: 22, color: '#FCD34D' },
      { rx: 34, ry: 22, color: '#FDE68A', twinkle: 'a' },
      { rx: 54, ry: 22, color: '#BAE6FD' },
      { rx: 24, ry: 46, color: '#FDE68A', twinkle: 'b' },
      { rx: 46, ry: 46, color: '#FCD34D' },
    ],
  },
  {
    id: 'b11',
    x: 1126,
    width: 64,
    height: 126,
    roof: 'spire',
    snowCap: true,
    windows: [
      { rx: 14, ry: 28, color: '#FDE68A', twinkle: 'b' },
      { rx: 38, ry: 28, color: '#FCD34D' },
      { rx: 14, ry: 52, color: '#FDE68A' },
      { rx: 38, ry: 52, color: '#93C5FD', twinkle: 'a' },
      { rx: 26, ry: 76, color: '#FCD34D' },
    ],
  },
  {
    id: 'b12',
    x: 1202,
    width: 84,
    height: 68,
    roof: 'flat',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 14, ry: 18, color: '#FDE68A', twinkle: 'a' },
      { rx: 38, ry: 18, color: '#FCD34D' },
      { rx: 60, ry: 18, color: '#BAE6FD', twinkle: 'b' },
      { rx: 26, ry: 40, color: '#FDE68A' },
      { rx: 50, ry: 40, color: '#FCD34D' },
    ],
  },
  {
    id: 'b13',
    x: 1298,
    width: 58,
    height: 98,
    roof: 'flat',
    snowCap: true,
    windows: [
      { rx: 12, ry: 20, color: '#BAE6FD' },
      { rx: 34, ry: 20, color: '#FDE68A', twinkle: 'a' },
      { rx: 12, ry: 44, color: '#FCD34D', twinkle: 'b' },
      { rx: 34, ry: 44, color: '#FDE68A' },
    ],
  },
  {
    id: 'b14',
    x: 1366,
    width: 60,
    height: 64,
    roof: 'gable',
    snowCap: true,
    fairyLights: true,
    windows: [
      { rx: 14, ry: 22, color: '#FDE68A' },
      { rx: 36, ry: 22, color: '#FCD34D', twinkle: 'a' },
    ],
  },
];

const RAIN_NODES = Array.from({ length: 22 }, (_, i) => ({
  id: `rn${i + 1}`,
  left: `${3 + ((i * 4.4) % 94)}%`,
  height: 18 + (i % 4) * 6,
  dur: 1.05 + (i % 5) * 0.18,
  delay: -((i * 0.27) % 1.8),
}));

const LEAF_NODES = [
  { id: 'lf1', left: '8%', size: 12, dur: 11.5, delay: -2.0, color: '#F59E0B' },
  { id: 'lf2', left: '22%', size: 10, dur: 13.2, delay: -6.4, color: '#FB923C' },
  { id: 'lf3', left: '38%', size: 13, dur: 12.1, delay: -3.8, color: '#FBBF24' },
  { id: 'lf4', left: '54%', size: 11, dur: 14.0, delay: -8.9, color: '#F97316' },
  { id: 'lf5', left: '68%', size: 12, dur: 11.8, delay: -1.3, color: '#F59E0B' },
  { id: 'lf6', left: '82%', size: 10, dur: 12.9, delay: -5.2, color: '#FBBF24' },
];

export const TopAtmosphereOverlay: React.FC<TopAtmosphereOverlayProps> = ({ enabled }) => {
  const { settings } = useAppearance();
  const [now, setNow] = useState<Date>(() => new Date());
  const [liveClimate, setLiveClimate] = useState<LiveClimateCache | null>(() =>
    typeof window !== 'undefined' ? readCachedClimate() : null
  );

  const isVisible = enabled && settings.topAtmosphere !== 'off';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isVisible) {
      document.documentElement.dataset.topAtmosphere = 'active';
    } else {
      delete document.documentElement.dataset.topAtmosphere;
    }
    return () => {
      delete document.documentElement.dataset.topAtmosphere;
    };
  }, [isVisible]);

  // Keep Day / Night / Month synced automatically every minute
  useEffect(() => {
    if (!isVisible) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [isVisible]);

  // Silently fetch live climate from Open-Meteo ONLY when geolocation permission is already granted (zero prompts)
  useEffect(() => {
    if (!isVisible || settings.topAtmosphere !== 'auto') return;
    if (typeof navigator === 'undefined' || !navigator.onLine) return;
    if (liveClimate && Date.now() - liveClimate.fetchedAt < CLIMATE_CACHE_TTL_MS) return;

    let cancelled = false;
    const fetchWeatherForCoords = async (lat: number, lon: number) => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=weather_code,is_day,temperature_2m`,
          { cache: 'no-store' }
        );
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          current?: { weather_code?: number; is_day?: number; temperature_2m?: number };
        };
        if (json.current && typeof json.current.weather_code === 'number' && !cancelled) {
          const entry: LiveClimateCache = {
            weatherCode: json.current.weather_code,
            temperatureC:
              typeof json.current.temperature_2m === 'number'
                ? json.current.temperature_2m
                : undefined,
            isDay: json.current.is_day === 1,
            fetchedAt: Date.now(),
          };
          setLiveClimate(entry);
          try {
            window.localStorage.setItem(CLIMATE_CACHE_KEY, JSON.stringify(entry));
          } catch {
            // Ignore storage errors
          }
        }
      } catch {
        // Fallback smoothly to Month + Time-of-Day atmosphere
      }
    };

    const tryGrantedGeo = async () => {
      try {
        if (navigator.permissions && navigator.geolocation) {
          const status = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          if (status.state === 'granted' && !cancelled) {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                if (!cancelled) {
                  void fetchWeatherForCoords(pos.coords.latitude, pos.coords.longitude);
                }
              },
              () => {},
              { timeout: 6000, maximumAge: 600_000 }
            );
          }
        }
      } catch {
        // Ignore permissions API incompatibilities
      }
    };

    void tryGrantedGeo();
    return () => {
      cancelled = true;
    };
  }, [isVisible, settings.topAtmosphere, liveClimate]);

  // In December auto mode, always show the scenic Christmas night lightings & snowfall panorama
  const effectivePreset =
    settings.topAtmosphere === 'auto' && now.getMonth() === 11
      ? 'christmas_city_night'
      : settings.topAtmosphere;

  const descriptor = useMemo(
    () =>
      resolveAtmosphereDescriptor({
        date: now,
        preset: effectivePreset,
        liveWeather: liveClimate,
      }),
    [now, effectivePreset, liveClimate]
  );

  if (!isVisible) return null;

  const speedFactor =
    settings.motionSpeed === 'dynamic'
      ? 0.65
      : settings.motionSpeed === 'gentle'
        ? 1.55
        : 1;
  const animate = settings.animateBackground;

  const visibleClouds =
    descriptor.cloudDensity === 'heavy'
      ? CLOUD_LAYERS
      : descriptor.cloudDensity === 'medium'
        ? CLOUD_LAYERS.slice(0, 4)
        : CLOUD_LAYERS.slice(0, 2);

  return (
    <div
      aria-hidden="true"
      data-atmosphere-label={descriptor.label}
      className="pointer-events-none fixed top-0 left-0 right-0 z-[5] h-[312px] sm:h-[346px] overflow-hidden select-none transition-opacity duration-500"
    >
      {/* Mid-darker 50% transparent multi-blue shade fading cleanly into the ambient background wave */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{
          background: `linear-gradient(180deg, ${descriptor.shadeTopColor} 0%, ${descriptor.shadeTopColor} 40%, ${descriptor.shadeMidColor} 66%, ${descriptor.shadeLowerColor} 84%, ${descriptor.shadeFadeColor} 100%)`,
        }}
      />

      {/* Horizontal Blue-Spectrum Aurora Ribbons near the navigation bar */}
      <div
        className={`absolute -top-6 -left-[10%] h-40 w-[120%] ${
          animate ? 'tiq-blue-ribbon-a' : ''
        }`}
        style={{
          background: `radial-gradient(ellipse 34% 72% at 18% 36%, ${descriptor.blueRibbonLeft} 0%, transparent 72%), radial-gradient(ellipse 38% 76% at 50% 42%, ${descriptor.blueRibbonCenter} 0%, transparent 74%), radial-gradient(ellipse 34% 72% at 84% 34%, ${descriptor.blueRibbonRight} 0%, transparent 72%)`,
          filter: 'blur(32px)',
          animationDuration: animate ? `${(18 * speedFactor).toFixed(1)}s` : undefined,
        }}
      />
      <div
        className={`absolute top-[42px] -left-[8%] h-36 w-[116%] ${
          animate ? 'tiq-blue-ribbon-b' : ''
        }`}
        style={{
          background: `radial-gradient(ellipse 30% 65% at 32% 48%, rgba(66, 133, 244, 0.30) 0%, transparent 72%), radial-gradient(ellipse 32% 68% at 68% 45%, rgba(14, 165, 233, 0.28) 0%, rgba(0, 113, 227, 0.14) 46%, transparent 76%)`,
          filter: 'blur(36px)',
          animationDuration: animate ? `${(24 * speedFactor).toFixed(1)}s` : undefined,
        }}
      />

      {/* Masked animated atmospheric elements (clouds, stars, moon, sun glow, snow, rain, leaves) */}
      <div
        className="absolute inset-0"
        style={{
          maskImage:
            'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.95) 74%, rgba(0,0,0,0.52) 90%, rgba(0,0,0,0) 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.95) 74%, rgba(0,0,0,0.52) 90%, rgba(0,0,0,0) 100%)',
        }}
      >
        {/* Soft Sun + Azure Sky Glow (Day / Dawn / Dusk) */}
        {descriptor.showSunGlow && (
          <div
            className={`absolute -top-12 right-[8%] h-56 w-80 rounded-full ${
              animate ? 'tiq-sun-glow' : ''
            }`}
            style={{
              background:
                descriptor.timePhase === 'dawn' || descriptor.timePhase === 'dusk'
                  ? 'radial-gradient(circle at 60% 42%, rgba(251, 191, 36, 0.30) 0%, rgba(66, 133, 244, 0.24) 42%, rgba(56, 189, 248, 0.14) 64%, transparent 78%)'
                  : 'radial-gradient(circle at 60% 42%, rgba(253, 224, 71, 0.24) 0%, rgba(56, 189, 248, 0.26) 38%, rgba(0, 113, 227, 0.18) 62%, transparent 78%)',
              filter: 'blur(26px)',
              animationDuration: animate ? `${(10 * speedFactor).toFixed(1)}s` : undefined,
            }}
          />
        )}

        {/* Crescent Moon & Cobalt-Ice Halo (Night) */}
        {descriptor.showMoon && (
          <div className="absolute top-[64px] right-[9%] flex items-center justify-center">
            <div
              className="absolute h-32 w-32 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(186, 230, 253, 0.34) 0%, rgba(96, 165, 250, 0.24) 38%, rgba(14, 165, 233, 0.14) 62%, transparent 78%)',
                filter: 'blur(14px)',
              }}
            />
            <svg
              width="34"
              height="34"
              viewBox="0 0 36 36"
              fill="none"
              className="relative opacity-90"
            >
              <defs>
                <linearGradient id="tiq-moon-blue" x1="4" y1="4" x2="30" y2="30" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="58%" stopColor="#E8F0FE" />
                  <stop offset="100%" stopColor="#BAE6FD" />
                </linearGradient>
              </defs>
              <path
                d="M25.8 22.7A11.5 11.5 0 0 1 13.3 10.2c0-1.4.25-2.74.71-3.98A12 12 0 1 0 29.78 22a11.4 11.4 0 0 1-3.98.7Z"
                fill="url(#tiq-moon-blue)"
              />
            </svg>
          </div>
        )}

        {/* Twinkling Blue-Spectrum Stars & Shooting Star (Night) */}
        {descriptor.showStars && (
          <>
            {STAR_NODES.map((star, idx) => {
              const starColors = ['#FFFFFF', '#BAE6FD', '#93C5FD', '#60A5FA', '#38BDF8'];
              const starColor = starColors[idx % starColors.length];
              return (
                <div
                  key={star.id}
                  className={`absolute ${animate ? 'tiq-star-twinkle' : ''}`}
                  style={{
                    left: star.left,
                    top: star.top,
                    animationDuration: animate
                      ? `${(star.dur * speedFactor).toFixed(1)}s`
                      : undefined,
                    animationDelay: `${star.delay}s`,
                  }}
                >
                  {star.sparkle ? (
                    <svg
                      width={star.size * 3.2}
                      height={star.size * 3.2}
                      viewBox="0 0 16 16"
                      fill="none"
                    >
                      <path
                        d="M8 0L9.4 6.6L16 8L9.4 9.4L8 16L6.6 9.4L0 8L6.6 6.6L8 0Z"
                        fill={starColor}
                      />
                    </svg>
                  ) : (
                    <span
                      className="block rounded-full"
                      style={{
                        width: `${star.size}px`,
                        height: `${star.size}px`,
                        backgroundColor: starColor,
                        boxShadow: `0 0 7px ${starColor}, 0 0 12px rgba(56, 189, 248, 0.55)`,
                      }}
                    />
                  )}
                </div>
              );
            })}

            {animate && (
              <div
                className="tiq-shooting-star absolute top-[72px] right-[26%] h-[2px] w-24 rounded-full"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0.96) 0%, rgba(186,230,253,0.85) 26%, rgba(56,189,248,0.58) 56%, rgba(0,113,227,0.28) 80%, transparent 100%)',
                  animationDuration: `${(11 * speedFactor).toFixed(1)}s`,
                }}
              />
            )}
          </>
        )}

        {/* Moving Multi-Depth Clouds with Multi-Stop Blue Gradients */}
        {descriptor.showClouds &&
          visibleClouds.map((cloud, idx) => {
            const gradId = `tiq-cloud-grad-${cloud.id}`;
            return (
              <div
                key={cloud.id}
                className={`absolute left-0 ${
                  animate
                    ? cloud.reverse
                      ? 'tiq-cloud-drift-reverse'
                      : 'tiq-cloud-drift'
                    : ''
                }`}
                style={{
                  top: cloud.top,
                  opacity: cloud.opacity,
                  animationDuration: animate
                    ? `${Math.round(cloud.duration * speedFactor)}s`
                    : undefined,
                  animationDelay: animate ? `${cloud.delay}s` : undefined,
                  transform: !animate ? `translate3d(${cloud.reverse ? '55vw' : '18vw'}, 0, 0)` : undefined,
                }}
              >
                <svg
                  width={cloud.width}
                  height={cloud.height}
                  viewBox="0 0 220 72"
                  fill="none"
                  style={{ filter: 'blur(2px)' }}
                >
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="210" y2="64" gradientUnits="userSpaceOnUse">
                      <stop offset="0%" stopColor={descriptor.cloudTintPrimary} />
                      <stop
                        offset="55%"
                        stopColor={idx % 2 === 0 ? 'rgba(186, 230, 253, 0.82)' : 'rgba(147, 197, 253, 0.78)'}
                      />
                      <stop offset="100%" stopColor={descriptor.cloudTintSecondary} />
                    </linearGradient>
                  </defs>
                  <path
                    d="M36 62H184C199.464 62 212 50.807 212 37C212 24.47 201.662 14.091 188.248 12.275C183.153 4.864 174.16 0 163.9 0C153.214 0 143.899 5.268 138.943 13.195C133.904 9.295 127.434 7 120.38 7C104.706 7 92 18.864 92 33.5C92 34.406 92.049 35.301 92.144 36.183C87.484 32.309 81.397 30 74.75 30C60.529 30 49 40.745 49 54C49 56.78 49.506 59.448 50.438 61.933C45.951 61.977 41.073 62 36 62Z"
                    fill={`url(#${gradId})`}
                  />
                </svg>
              </div>
            );
          })}

        {/* Winter / Cold Climate Moving Snowflakes with Frost-Blue Aura */}
        {descriptor.showSnow &&
          SNOW_NODES.map((flake, idx) => {
            const flakeColor =
              idx % 3 === 0 ? '#FFFFFF' : idx % 3 === 1 ? '#E8F0FE' : '#BAE6FD';
            return (
              <span
                key={flake.id}
                className={`absolute top-0 rounded-full ${
                  animate ? 'tiq-snow-particle' : ''
                }`}
                style={{
                  left: flake.left,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  backgroundColor: flakeColor,
                  opacity: animate ? flake.opacity : flake.opacity * 0.65,
                  boxShadow:
                    '0 0 7px rgba(147, 197, 253, 0.8), 0 0 12px rgba(56, 189, 248, 0.45)',
                  animationDuration: animate
                    ? `${(flake.dur * speedFactor).toFixed(1)}s`
                    : undefined,
                  animationDelay: animate ? `${flake.delay}s` : undefined,
                  transform: !animate
                    ? `translate3d(0, ${(flake.size * 22) % 190}px, 0)`
                    : undefined,
                }}
              />
            );
          })}

        {/* Rain / Monsoon Streaks in Ice-Cyan-Royal Blue */}
        {descriptor.showRain &&
          RAIN_NODES.map((drop) => (
            <span
              key={drop.id}
              className={`absolute top-0 w-[1.5px] rounded-full ${
                animate ? 'tiq-rain-streak' : ''
              }`}
              style={{
                left: drop.left,
                height: `${drop.height}px`,
                background:
                  'linear-gradient(180deg, rgba(186, 230, 253, 0) 0%, rgba(56, 189, 248, 0.72) 55%, rgba(0, 113, 227, 0.85) 100%)',
                animationDuration: animate
                  ? `${(drop.dur * speedFactor).toFixed(2)}s`
                  : undefined,
                animationDelay: animate ? `${drop.delay}s` : undefined,
                transform: !animate ? 'translate3d(0, 90px, 0) rotate(14deg)' : undefined,
              }}
            />
          ))}

        {/* Autumn Leaves / Spring Blue-Mist Blossom Motes */}
        {(descriptor.showLeaves || descriptor.showSpringMotes) &&
          LEAF_NODES.map((leaf, idx) => {
            const springPalette = [
              'rgba(186, 230, 253, 0.88)',
              'rgba(147, 197, 253, 0.86)',
              'rgba(56, 189, 248, 0.80)',
              'rgba(232, 240, 254, 0.90)',
            ];
            return (
              <span
                key={leaf.id}
                className={`absolute top-0 ${animate ? 'tiq-leaf-float' : ''}`}
                style={{
                  left: leaf.left,
                  width: `${descriptor.showSpringMotes ? leaf.size * 0.55 : leaf.size}px`,
                  height: `${descriptor.showSpringMotes ? leaf.size * 0.55 : leaf.size * 0.65}px`,
                  borderRadius: descriptor.showSpringMotes ? '9999px' : '80% 10% 80% 10%',
                  backgroundColor: descriptor.showSpringMotes
                    ? springPalette[idx % springPalette.length]
                    : leaf.color,
                  opacity: 0.78,
                  boxShadow: descriptor.showSpringMotes
                    ? '0 0 8px rgba(56, 189, 248, 0.45)'
                    : undefined,
                  animationDuration: animate
                    ? `${(leaf.dur * speedFactor).toFixed(1)}s`
                    : undefined,
                  animationDelay: animate ? `${leaf.delay}s` : undefined,
                  transform: !animate ? `translate3d(0, ${60 + idx * 24}px, 0)` : undefined,
                }}
              />
            );
          })}
        {/* Scenic Christmas Night City Lightings Skyline & Festive Garland */}
        {descriptor.showChristmasCity && (
          <>
            {/* Hanging Christmas Garland String Lights just below the top navbar */}
            <div className="pointer-events-none absolute top-[50px] sm:top-[54px] left-0 right-0 h-[54px] overflow-hidden">
              <svg
                viewBox="0 0 1440 54"
                preserveAspectRatio="none"
                className="h-full w-full"
                fill="none"
              >
                <path
                  d="M0 10 Q360 44 720 10 Q1080 44 1440 10"
                  stroke="rgba(15, 23, 42, 0.52)"
                  strokeWidth="1.6"
                  fill="none"
                />
                {CHRISTMAS_GARLAND_BULBS.map((bulb) => (
                  <g
                    key={bulb.id}
                    className={
                      animate
                        ? bulb.groupB
                          ? 'tiq-christmas-bulb-b'
                          : 'tiq-christmas-bulb-a'
                        : undefined
                    }
                    style={{
                      animationDelay: animate ? `${bulb.delay}s` : undefined,
                      animationDuration: animate
                        ? `${(2.8 * speedFactor).toFixed(1)}s`
                        : undefined,
                    }}
                  >
                    <circle cx={bulb.x} cy={bulb.y + 5} r="8.5" fill={bulb.color} fillOpacity="0.24" />
                    <rect
                      x={bulb.x - 1.5}
                      y={bulb.y - 1}
                      width="3"
                      height="3"
                      rx="0.8"
                      fill="#1E293B"
                    />
                    <ellipse cx={bulb.x} cy={bulb.y + 5} rx="2.6" ry="3.8" fill={bulb.color} />
                    <circle cx={bulb.x - 0.6} cy={bulb.y + 3.8} r="0.8" fill="#FFFFFF" fillOpacity="0.85" />
                  </g>
                ))}
              </svg>
            </div>

            {/* Panoramic Christmas Eve City Skyline with Illuminated Windows & Trees */}
            <div className="pointer-events-none absolute bottom-[18px] left-0 right-0 h-[140px] sm:h-[156px]">
              {/* Warm golden harbor light wash along the city horizon */}
              <div
                className="absolute inset-x-0 bottom-0 h-14"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(251, 191, 36, 0) 0%, rgba(251, 191, 36, 0.14) 52%, rgba(56, 189, 248, 0.12) 100%)',
                }}
              />
              <svg
                viewBox="0 0 1440 160"
                preserveAspectRatio="xMidYMax slice"
                className="h-full w-full opacity-90"
                fill="none"
              >
                {/* Distant Skyline Ridge */}
                <path
                  d="M0 160 V112 H48 V90 H102 V106 H156 V72 H214 V102 H276 V64 H338 V96 H410 V76 H472 V108 H544 V82 H618 V98 H694 V68 H762 V94 H838 V78 H914 V104 H988 V70 H1066 V100 H1138 V62 H1208 V92 H1282 V76 H1356 V104 H1440 V160 Z"
                  fill="rgba(11, 22, 54, 0.44)"
                />

                {/* Distant Skyscraper City Lights */}
                {[172, 290, 428, 560, 712, 855, 1004, 1152, 1296].map((tx, i) => (
                  <g key={`dist-${tx}`} opacity="0.58">
                    <rect x={tx} y={84 + (i % 2) * 8} width="4" height="3" rx="0.6" fill="#FDE68A" />
                    <rect x={tx + 10} y={84 + (i % 2) * 8} width="4" height="3" rx="0.6" fill="#BAE6FD" />
                    <rect x={tx + 5} y={96 + (i % 2) * 6} width="4" height="3" rx="0.6" fill="#FCD34D" />
                  </g>
                ))}

                {/* Center Park Plaza Festive Promenade Arch Lights */}
                {[572, 594, 616, 638, 660, 778, 800, 822, 844, 866].map((lx, idx) => (
                  <g key={`lamp-${lx}`}>
                    <line x1={lx} y1="138" x2={lx} y2="156" stroke="rgba(15, 23, 42, 0.55)" strokeWidth="1.6" />
                    <circle
                      cx={lx}
                      cy="137"
                      r="5.5"
                      fill={idx % 2 === 0 ? '#FCD34D' : '#BAE6FD'}
                      fillOpacity="0.28"
                    />
                    <circle
                      cx={lx}
                      cy="137"
                      r="2.2"
                      fill={idx % 2 === 0 ? '#FDE68A' : '#E0F2FE'}
                    />
                  </g>
                ))}

                {/* Foreground Illuminated City Buildings */}
                {CITY_BUILDINGS_FRONT.map((b) => {
                  const baseY = 158;
                  const topY = baseY - b.height;
                  return (
                    <g key={b.id}>
                      {b.roof === 'gable' && (
                        <>
                          <polygon
                            points={`${b.x},${topY} ${b.x + b.width / 2},${topY - 18} ${b.x + b.width},${topY}`}
                            fill="rgba(8, 17, 46, 0.68)"
                          />
                          {b.snowCap && (
                            <polyline
                              points={`${b.x - 1},${topY + 1} ${b.x + b.width / 2},${topY - 18} ${b.x + b.width + 1},${topY + 1}`}
                              stroke="rgba(232, 240, 254, 0.62)"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              fill="none"
                            />
                          )}
                        </>
                      )}

                      {b.roof === 'spire' && (
                        <>
                          <polygon
                            points={`${b.x + 12},${topY} ${b.x + b.width / 2},${topY - 30} ${b.x + b.width - 12},${topY}`}
                            fill="rgba(8, 17, 46, 0.72)"
                          />
                          <circle
                            cx={b.x + b.width / 2}
                            cy={topY - 32}
                            r="4"
                            fill="#FDE68A"
                            fillOpacity="0.45"
                          />
                          <circle cx={b.x + b.width / 2} cy={topY - 32} r="1.8" fill="#FEF3C7" />
                        </>
                      )}

                      <rect
                        x={b.x}
                        y={topY}
                        width={b.width}
                        height={b.height}
                        rx="2"
                        fill="rgba(8, 17, 46, 0.68)"
                      />

                      {b.roof === 'flat' && b.snowCap && (
                        <rect
                          x={b.x}
                          y={topY}
                          width={b.width}
                          height="3"
                          rx="1.5"
                          fill="rgba(232, 240, 254, 0.56)"
                        />
                      )}

                      {/* Eave Christmas Fairy Lights */}
                      {b.fairyLights &&
                        Array.from({ length: Math.floor(b.width / 12) }, (_, fi) => {
                          const fx = b.x + 7 + fi * 12;
                          const fColor = CHRISTMAS_LIGHT_COLORS[(fi + b.x) % CHRISTMAS_LIGHT_COLORS.length];
                          return (
                            <g key={`${b.id}-fl-${fi}`}>
                              <circle cx={fx} cy={topY + 4} r="3.6" fill={fColor} fillOpacity="0.30" />
                              <circle cx={fx} cy={topY + 4} r="1.4" fill={fColor} />
                            </g>
                          );
                        })}

                      {/* Illuminated Warm & Ice-Blue City Windows */}
                      {b.windows?.map((w, wi) => (
                        <rect
                          key={`${b.id}-w-${wi}`}
                          x={b.x + w.rx}
                          y={topY + w.ry}
                          width="9"
                          height="12"
                          rx="1.2"
                          fill={w.color}
                          className={
                            animate
                              ? w.twinkle === 'a'
                                ? 'tiq-city-window-a'
                                : w.twinkle === 'b'
                                  ? 'tiq-city-window-b'
                                  : undefined
                              : undefined
                          }
                          fillOpacity="0.88"
                        />
                      ))}
                    </g>
                  );
                })}

                {/* Two Illuminated Christmas Plaza Pine Trees (Left & Right) */}
                {[
                  { cx: 562, scale: 1 },
                  { cx: 874, scale: 0.94 },
                ].map((tree, idx) => (
                  <g
                    key={`xmas-tree-${idx}`}
                    transform={`translate(${tree.cx}, 156) scale(${tree.scale})`}
                  >
                    <rect x="-3" y="-10" width="6" height="10" fill="rgba(30, 41, 59, 0.8)" />
                    <polygon points="0,-64 -20,-26 20,-26" fill="rgba(13, 52, 42, 0.82)" />
                    <polygon points="0,-52 -16,-16 16,-16" fill="rgba(16, 68, 52, 0.86)" />
                    <polygon points="0,-38 -22,-8 22,-8" fill="rgba(12, 48, 38, 0.90)" />
                    {/* Star topper */}
                    <circle cx="0" cy="-67" r="7.5" fill="#FDE68A" fillOpacity="0.34" />
                    <path
                      d="M0 -72 L1.6 -67.8 L6 -67.8 L2.4 -65.2 L3.8 -61 L0 -63.6 L-3.8 -61 L-2.4 -65.2 L-6 -67.8 L-1.6 -67.8 Z"
                      fill="#FEF08A"
                    />
                    {/* Glowing ornaments */}
                    <circle
                      cx="-6"
                      cy="-44"
                      r="2.1"
                      fill="#EA4335"
                      className={animate ? 'tiq-christmas-bulb-a' : undefined}
                    />
                    <circle
                      cx="6"
                      cy="-38"
                      r="2.1"
                      fill="#FBBC04"
                      className={animate ? 'tiq-christmas-bulb-b' : undefined}
                    />
                    <circle
                      cx="-9"
                      cy="-26"
                      r="2.1"
                      fill="#60A5FA"
                      className={animate ? 'tiq-christmas-bulb-a' : undefined}
                    />
                    <circle
                      cx="5"
                      cy="-22"
                      r="2.1"
                      fill="#34A853"
                      className={animate ? 'tiq-christmas-bulb-b' : undefined}
                    />
                    <circle
                      cx="-11"
                      cy="-13"
                      r="2.1"
                      fill="#FDE68A"
                      className={animate ? 'tiq-christmas-bulb-a' : undefined}
                    />
                    <circle
                      cx="10"
                      cy="-14"
                      r="2.1"
                      fill="#EA4335"
                      className={animate ? 'tiq-christmas-bulb-b' : undefined}
                    />
                  </g>
                ))}
              </svg>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
