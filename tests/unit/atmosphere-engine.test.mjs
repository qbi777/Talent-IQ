import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { bundleEntry } from '../helpers/bundle.mjs';

const {
  getSeasonForMonth,
  getTimePhaseForHour,
  mapWmoCodeToClimate,
  resolveAtmosphereDescriptor,
} = await import(
  pathToFileURL(
    bundleEntry(
      'frontend/src/features/atmosphere/atmosphereEngine.ts',
      'atmosphereEngine.mjs'
    )
  ).href
);

test('detects December day and night atmospheric snow, stars, and 50% mid-dark shade', () => {
  const decDay = resolveAtmosphereDescriptor({
    date: new Date(2026, 11, 16, 11, 0, 0),
    preset: 'auto',
  });
  assert.equal(decDay.monthName, 'December');
  assert.equal(decDay.season, 'winter');
  assert.equal(decDay.isNight, false);
  assert.equal(decDay.showSnow, true);
  assert.equal(decDay.showClouds, true);
  assert.equal(decDay.showStars, false);
  assert.ok(decDay.shadeTopColor.includes('0.50'));

  const decNight = resolveAtmosphereDescriptor({
    date: new Date(2026, 11, 16, 22, 30, 0),
    preset: 'auto',
  });
  assert.equal(decNight.isNight, true);
  assert.equal(decNight.showSnow, true);
  assert.equal(decNight.showStars, true);
  assert.equal(decNight.showMoon, true);
  assert.ok(decNight.shadeTopColor.includes('0.52'));
});

test('maps live WMO climate codes to rain, snow, cloudy, and clear correctly', () => {
  assert.equal(mapWmoCodeToClimate(63, 6, 24), 'rain');
  assert.equal(mapWmoCodeToClimate(75, 11, -1), 'snow');
  assert.equal(mapWmoCodeToClimate(3, 4, 21), 'cloudy');
  assert.equal(mapWmoCodeToClimate(0, 9, 17), 'breeze');
  assert.equal(mapWmoCodeToClimate(0, 3, 25), 'clear');

  const liveRain = resolveAtmosphereDescriptor({
    date: new Date(2026, 6, 10, 14, 0, 0),
    preset: 'auto',
    liveWeather: { weatherCode: 65, isDay: true, temperatureC: 22 },
  });
  assert.equal(liveRain.climate, 'rain');
  assert.equal(liveRain.showRain, true);
  assert.equal(liveRain.cloudDensity, 'heavy');
});

test('maps seasons, hours, and manual presets cleanly', () => {
  assert.equal(getSeasonForMonth(0), 'winter');
  assert.equal(getSeasonForMonth(3), 'spring');
  assert.equal(getSeasonForMonth(6), 'summer');
  assert.equal(getSeasonForMonth(9), 'autumn');

  assert.equal(getTimePhaseForHour(6), 'dawn');
  assert.equal(getTimePhaseForHour(13), 'day');
  assert.equal(getTimePhaseForHour(18), 'dusk');
  assert.equal(getTimePhaseForHour(23), 'night');

  const starry = resolveAtmosphereDescriptor({
    date: new Date(2026, 3, 12, 12, 0, 0),
    preset: 'starry_night',
  });
  assert.equal(starry.isNight, true);
  assert.equal(starry.showStars, true);
  assert.equal(starry.showMoon, true);

  const xmasCity = resolveAtmosphereDescriptor({
    date: new Date(2026, 11, 18, 12, 0, 0),
    preset: 'christmas_city_night',
  });
  assert.equal(xmasCity.isNight, true);
  assert.equal(xmasCity.showSnow, true);
  assert.equal(xmasCity.showStars, true);
  assert.equal(xmasCity.showMoon, true);
  assert.equal(xmasCity.showChristmasCity, true);
  assert.ok(xmasCity.shadeTopColor.includes('0.5'));

  const presets = [
    'christmas_city_night',
    'clear_day',
    'starry_night',
    'snowfall',
    'rain_clouds',
    'autumn_breeze',
  ];
  for (const preset of presets) {
    const desc = resolveAtmosphereDescriptor({
      date: new Date(2026, 11, 16, 14, 0, 0),
      preset,
    });
    assert.ok(desc.shadeTopColor.includes('0.5'), `${preset} should keep ~50% mid-dark top alpha`);
    assert.ok(desc.shadeLowerColor.startsWith('rgba('));
    assert.ok(desc.blueRibbonLeft.startsWith('rgba('));
    assert.ok(desc.blueRibbonCenter.startsWith('rgba('));
    assert.ok(desc.blueRibbonRight.startsWith('rgba('));
    assert.ok(desc.cloudTintPrimary.startsWith('rgba('));
    assert.ok(desc.cloudTintSecondary.startsWith('rgba('));
  }
});
