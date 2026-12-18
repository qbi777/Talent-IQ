export type AtmosphereClimate =
  | 'clear'
  | 'cloudy'
  | 'rain'
  | 'snow'
  | 'breeze';

export type AtmosphereTimePhase = 'dawn' | 'day' | 'dusk' | 'night';

export type AtmosphereSeason = 'winter' | 'spring' | 'summer' | 'autumn';

export type AtmospherePresetMode =
  | 'auto'
  | 'christmas_city_night'
  | 'clear_day'
  | 'starry_night'
  | 'snowfall'
  | 'rain_clouds'
  | 'autumn_breeze'
  | 'off';

export interface AtmosphereDescriptor {
  climate: AtmosphereClimate;
  timePhase: AtmosphereTimePhase;
  season: AtmosphereSeason;
  monthIndex: number; // 0-11
  monthName: string;
  isNight: boolean;
  temperatureC?: number;
  label: string;
  shadeTopColor: string;
  shadeMidColor: string;
  shadeLowerColor: string;
  shadeFadeColor: string;
  blueRibbonLeft: string;
  blueRibbonCenter: string;
  blueRibbonRight: string;
  cloudTintPrimary: string;
  cloudTintSecondary: string;
  showStars: boolean;
  showMoon: boolean;
  showSunGlow: boolean;
  showClouds: boolean;
  cloudDensity: 'light' | 'medium' | 'heavy';
  showSnow: boolean;
  showRain: boolean;
  showLeaves: boolean;
  showSpringMotes: boolean;
  showChristmasCity: boolean;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getSeasonForMonth(monthIndex: number): AtmosphereSeason {
  if (monthIndex === 11 || monthIndex === 0 || monthIndex === 1) return 'winter';
  if (monthIndex >= 2 && monthIndex <= 4) return 'spring';
  if (monthIndex >= 5 && monthIndex <= 7) return 'summer';
  return 'autumn';
}

export function getTimePhaseForHour(hour: number): AtmosphereTimePhase {
  if (hour >= 5 && hour < 8) return 'dawn';
  if (hour >= 8 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

export function mapWmoCodeToClimate(
  wmoCode: number,
  monthIndex: number,
  temperatureC?: number
): AtmosphereClimate {
  // Snow / sleet / ice grains
  if (
    (wmoCode >= 71 && wmoCode <= 77) ||
    wmoCode === 85 ||
    wmoCode === 86 ||
    (typeof temperatureC === 'number' && temperatureC <= 2 && wmoCode >= 51)
  ) {
    return 'snow';
  }
  // Rain / drizzle / showers / thunderstorm
  if (
    (wmoCode >= 51 && wmoCode <= 67) ||
    (wmoCode >= 80 && wmoCode <= 82) ||
    (wmoCode >= 95 && wmoCode <= 99)
  ) {
    return 'rain';
  }
  // Cloudy / overcast / fog
  if (wmoCode === 2 || wmoCode === 3 || wmoCode === 45 || wmoCode === 48) {
    return 'cloudy';
  }
  const season = getSeasonForMonth(monthIndex);
  if (season === 'autumn' && wmoCode <= 1) return 'breeze';
  return 'clear';
}

export function resolveAtmosphereDescriptor(params: {
  date?: Date;
  preset?: AtmospherePresetMode;
  liveWeather?: {
    weatherCode?: number;
    temperatureC?: number;
    isDay?: boolean;
  } | null;
}): AtmosphereDescriptor {
  const now = params.date || new Date();
  const monthIndex = now.getMonth();
  const monthName = MONTH_NAMES[monthIndex] || 'December';
  const hour = now.getHours();
  const preset = params.preset || 'auto';

  let season = getSeasonForMonth(monthIndex);
  let timePhase = getTimePhaseForHour(hour);
  let climate: AtmosphereClimate;
  const temperatureC = params.liveWeather?.temperatureC;

  if (preset === 'christmas_city_night') {
    season = 'winter';
    timePhase = 'night';
    climate = 'snow';
  } else if (preset === 'clear_day') {
    timePhase = 'day';
    climate = 'clear';
  } else if (preset === 'starry_night') {
    timePhase = 'night';
    climate = 'clear';
  } else if (preset === 'snowfall') {
    season = 'winter';
    climate = 'snow';
  } else if (preset === 'rain_clouds') {
    climate = 'rain';
  } else if (preset === 'autumn_breeze') {
    season = 'autumn';
    climate = 'breeze';
  } else {
    // Auto mode: combine live weather (if available) with Month + Day/Night
    if (params.liveWeather && typeof params.liveWeather.isDay === 'boolean') {
      if (!params.liveWeather.isDay && timePhase === 'day') {
        timePhase = 'night';
      }
    }
    if (params.liveWeather && typeof params.liveWeather.weatherCode === 'number') {
      climate = mapWmoCodeToClimate(
        params.liveWeather.weatherCode,
        monthIndex,
        temperatureC
      );
    } else if (season === 'winter') {
      // Dec–Feb seasonal snow + winter clouds
      climate = 'snow';
    } else if (season === 'summer' && (monthIndex === 6 || monthIndex === 7)) {
      climate = hour >= 14 && hour <= 18 ? 'rain' : 'cloudy';
    } else if (season === 'autumn') {
      climate = 'breeze';
    } else {
      climate = 'clear';
    }
  }

  const isNight = timePhase === 'night';

  // Mid-darker 50% transparent multi-blue shade weaving all app blues (#050B1C, #0F172A, #1E3A8A, #1967D2, #0071E3, #4285F4, #0EA5E9, #38BDF8, #60A5FA, #93C5FD)
  let shadeTopColor = 'rgba(15, 29, 64, 0.50)'; // #0F1D40
  let shadeMidColor = 'rgba(25, 103, 210, 0.34)'; // #1967D2 royal blue
  let shadeLowerColor = 'rgba(14, 165, 233, 0.16)'; // #0EA5E9 cerulean sky
  let shadeFadeColor = 'rgba(14, 165, 233, 0)';

  let blueRibbonLeft = 'rgba(30, 58, 138, 0.42)'; // #1E3A8A cobalt indigo
  let blueRibbonCenter = 'rgba(0, 113, 227, 0.36)'; // #0071E3 Apple blue
  let blueRibbonRight = 'rgba(56, 189, 248, 0.34)'; // #38BDF8 sky cyan

  let cloudTintPrimary = 'rgba(232, 240, 254, 0.90)'; // #E8F0FE ice blue mist
  let cloudTintSecondary = 'rgba(147, 197, 253, 0.72)'; // #93C5FD frost blue

  if (preset === 'christmas_city_night') {
    shadeTopColor = 'rgba(7, 16, 44, 0.54)'; // deep Christmas eve midnight cobalt
    shadeMidColor = 'rgba(20, 52, 128, 0.40)'; // deep royal indigo
    shadeLowerColor = 'rgba(56, 189, 248, 0.19)'; // frosty sky cyan
    shadeFadeColor = 'rgba(56, 189, 248, 0)';
    blueRibbonLeft = 'rgba(5, 11, 28, 0.52)';
    blueRibbonCenter = 'rgba(29, 78, 216, 0.42)';
    blueRibbonRight = 'rgba(56, 189, 248, 0.34)';
    cloudTintPrimary = 'rgba(219, 234, 254, 0.52)';
    cloudTintSecondary = 'rgba(96, 165, 250, 0.38)';
  } else if (isNight) {
    shadeTopColor =
      climate === 'rain'
        ? 'rgba(5, 11, 28, 0.54)' // #050B1C midnight blue
        : 'rgba(10, 22, 58, 0.52)'; // deep cobalt midnight
    shadeMidColor = 'rgba(30, 58, 138, 0.36)'; // #1E3A8A cobalt
    shadeLowerColor = 'rgba(66, 133, 244, 0.18)'; // #4285F4 Google blue
    shadeFadeColor = 'rgba(66, 133, 244, 0)';
    blueRibbonLeft = 'rgba(5, 11, 28, 0.48)'; // #050B1C
    blueRibbonCenter = 'rgba(29, 78, 216, 0.38)'; // #1D4ED8
    blueRibbonRight = 'rgba(96, 165, 250, 0.32)'; // #60A5FA
    cloudTintPrimary = 'rgba(186, 230, 253, 0.62)'; // #BAE6FD
    cloudTintSecondary = 'rgba(96, 165, 250, 0.48)'; // #60A5FA
  } else if (timePhase === 'dawn' || timePhase === 'dusk') {
    shadeTopColor = 'rgba(20, 36, 82, 0.50)'; // #142452 twilight navy-blue
    shadeMidColor = 'rgba(29, 78, 216, 0.33)'; // #1D4ED8 royal blue
    shadeLowerColor = 'rgba(56, 189, 248, 0.16)'; // #38BDF8 sky cyan
    shadeFadeColor = 'rgba(56, 189, 248, 0)';
    blueRibbonLeft = 'rgba(30, 64, 175, 0.40)'; // #1E40AF
    blueRibbonCenter = 'rgba(66, 133, 244, 0.36)'; // #4285F4
    blueRibbonRight = 'rgba(147, 197, 253, 0.34)'; // #93C5FD
    cloudTintPrimary = 'rgba(232, 240, 254, 0.86)';
    cloudTintSecondary = 'rgba(147, 197, 253, 0.68)';
  } else if (climate === 'snow') {
    shadeTopColor = 'rgba(15, 34, 74, 0.50)'; // arctic navy-blue
    shadeMidColor = 'rgba(0, 113, 227, 0.32)'; // #0071E3 primary blue
    shadeLowerColor = 'rgba(147, 197, 253, 0.18)'; // #93C5FD ice blue
    shadeFadeColor = 'rgba(147, 197, 253, 0)';
    blueRibbonLeft = 'rgba(25, 103, 210, 0.38)'; // #1967D2
    blueRibbonCenter = 'rgba(56, 189, 248, 0.36)'; // #38BDF8
    blueRibbonRight = 'rgba(186, 230, 253, 0.36)'; // #BAE6FD
    cloudTintPrimary = 'rgba(238, 246, 255, 0.92)'; // #EEF6FF
    cloudTintSecondary = 'rgba(186, 230, 253, 0.78)'; // #BAE6FD
  } else if (climate === 'rain') {
    shadeTopColor = 'rgba(12, 26, 58, 0.52)'; // deep storm navy-blue
    shadeMidColor = 'rgba(30, 64, 175, 0.36)'; // #1E40AF deep cobalt
    shadeLowerColor = 'rgba(2, 132, 199, 0.18)'; // #0284C7 ocean blue
    shadeFadeColor = 'rgba(2, 132, 199, 0)';
    blueRibbonLeft = 'rgba(15, 23, 42, 0.45)'; // #0F172A
    blueRibbonCenter = 'rgba(25, 103, 210, 0.40)'; // #1967D2
    blueRibbonRight = 'rgba(14, 165, 233, 0.34)'; // #0EA5E9
    cloudTintPrimary = 'rgba(191, 219, 254, 0.78)'; // #BFDBFE
    cloudTintSecondary = 'rgba(96, 165, 250, 0.62)'; // #60A5FA
  } else if (climate === 'cloudy') {
    shadeTopColor = 'rgba(19, 38, 76, 0.50)';
    shadeMidColor = 'rgba(37, 99, 235, 0.32)'; // #2563EB
    shadeLowerColor = 'rgba(96, 165, 250, 0.16)'; // #60A5FA
    shadeFadeColor = 'rgba(96, 165, 250, 0)';
    blueRibbonLeft = 'rgba(30, 58, 138, 0.38)';
    blueRibbonCenter = 'rgba(66, 133, 244, 0.34)';
    blueRibbonRight = 'rgba(186, 230, 253, 0.32)';
  } else if (climate === 'breeze') {
    shadeTopColor = 'rgba(22, 34, 72, 0.50)'; // crisp dusk cobalt
    shadeMidColor = 'rgba(25, 103, 210, 0.32)'; // #1967D2
    shadeLowerColor = 'rgba(56, 189, 248, 0.15)'; // #38BDF8
    shadeFadeColor = 'rgba(56, 189, 248, 0)';
    blueRibbonLeft = 'rgba(30, 58, 138, 0.40)';
    blueRibbonCenter = 'rgba(0, 113, 227, 0.32)';
    blueRibbonRight = 'rgba(96, 165, 250, 0.30)';
  } else {
    // Clear Day utilizing all sky/azure/cobalt blues
    shadeTopColor = 'rgba(14, 38, 84, 0.50)';
    shadeMidColor = 'rgba(0, 113, 227, 0.32)'; // #0071E3
    shadeLowerColor = 'rgba(56, 189, 248, 0.16)'; // #38BDF8
    shadeFadeColor = 'rgba(56, 189, 248, 0)';
    blueRibbonLeft = 'rgba(25, 103, 210, 0.38)'; // #1967D2
    blueRibbonCenter = 'rgba(66, 133, 244, 0.36)'; // #4285F4
    blueRibbonRight = 'rgba(14, 165, 233, 0.36)'; // #0EA5E9
  }

  const showStars = isNight && climate !== 'rain';
  const showMoon = isNight;
  const showSunGlow = !isNight && climate !== 'rain';
  const showClouds =
    climate === 'cloudy' ||
    climate === 'rain' ||
    climate === 'snow' ||
    climate === 'clear' ||
    climate === 'breeze';
  const cloudDensity: 'light' | 'medium' | 'heavy' =
    climate === 'rain' || climate === 'cloudy'
      ? 'heavy'
      : climate === 'snow'
        ? 'medium'
        : isNight
          ? 'light'
          : 'medium';
  const showSnow = climate === 'snow';
  const showRain = climate === 'rain';
  const showLeaves = !showSnow && !showRain && (climate === 'breeze' || season === 'autumn');
  const showSpringMotes = !isNight && !showSnow && !showRain && season === 'spring';
  const showChristmasCity =
    preset === 'christmas_city_night' || (preset === 'auto' && monthIndex === 11);

  const climateWord =
    climate === 'snow'
      ? 'Snowfall'
      : climate === 'rain'
        ? 'Rain & Clouds'
        : climate === 'cloudy'
          ? 'Cloudy'
          : climate === 'breeze'
            ? 'Autumn Breeze'
            : 'Clear';
  const phaseWord =
    timePhase === 'night'
      ? 'Night'
      : timePhase === 'dawn'
        ? 'Dawn'
        : timePhase === 'dusk'
          ? 'Evening'
          : 'Day';

  return {
    climate,
    timePhase,
    season,
    monthIndex,
    monthName,
    isNight,
    temperatureC,
    label:
      preset === 'christmas_city_night'
        ? `${monthName} · Christmas City Night`
        : `${monthName} · ${climateWord} ${phaseWord}`,
    shadeTopColor,
    shadeMidColor,
    shadeLowerColor,
    shadeFadeColor,
    blueRibbonLeft,
    blueRibbonCenter,
    blueRibbonRight,
    cloudTintPrimary,
    cloudTintSecondary,
    showStars,
    showMoon,
    showSunGlow,
    showClouds,
    cloudDensity,
    showSnow,
    showRain,
    showLeaves,
    showSpringMotes,
    showChristmasCity,
  };
}
