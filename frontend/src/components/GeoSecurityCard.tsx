import React, { useCallback, useEffect, useState } from 'react';
import { Crosshair, ExternalLink, Loader2, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react';

interface GeoSecurityCardProps {
  enabled: boolean;
  latitude?: number;
  longitude?: number;
  radiusMeters: number;
  onChange: (next: {
    geoLockEnabled: boolean;
    geoLatitude?: number;
    geoLongitude?: number;
    geoRadiusMeters: number;
  }) => void;
}

const RADIUS_PRESETS = [100, 150, 200, 250, 300] as const;

function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getBrowserUnblockSteps(embedded: boolean): string[] {
  const steps: string[] = [];
  if (embedded) {
    steps.push(
      'This page is inside an embedded preview frame where the browser may block location prompts. Use "Open in New Tab" below to grant location directly.'
    );
  }
  if (typeof navigator === 'undefined') return steps;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) {
    steps.push(
      "Tap aA or the page menu in Safari's address bar -> Website Settings -> Location -> Allow.",
      'Confirm iOS Settings -> Privacy & Security -> Location Services is enabled for Safari.'
    );
    return steps;
  }
  if (/Android/i.test(ua)) {
    steps.push(
      'Tap the lock/tune icon next to the address bar -> Permissions -> Location -> Allow.',
      'Confirm Android Location (GPS) and your browser app location permission are turned On.'
    );
    return steps;
  }
  if (/Firefox\//i.test(ua)) {
    steps.push(
      'Click the lock/permissions icon in the address bar and clear the Blocked Location permission.',
      'Ensure OS Location Services are enabled, then click Allow Location & Detect again.'
    );
    return steps;
  }
  if (/Macintosh/i.test(ua) && /Safari\//i.test(ua) && !/Chrome\/|Edg\//i.test(ua)) {
    steps.push(
      'Open Safari -> Settings -> Websites -> Location and set this site to Allow.',
      'Verify macOS System Settings -> Privacy & Security -> Location Services is enabled for Safari.'
    );
    return steps;
  }
  steps.push(
    'Click the lock/tune icon to the left of the address bar -> set Location to Allow (or Reset permission).',
    'Ensure Windows/macOS Location Services are turned On, then click Allow Location & Detect.'
  );
  return steps;
}

export const GeoSecurityCard: React.FC<GeoSecurityCardProps> = ({
  enabled,
  latitude,
  longitude,
  radiusMeters,
  onChange,
}) => {
  const [detecting, setDetecting] = useState(false);
  const [detectedAccuracy, setDetectedAccuracy] = useState<number | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<'granted' | 'prompt' | 'denied' | 'unknown'>('unknown');
  const [embeddedBlockHint, setEmbeddedBlockHint] = useState(false);

  const embedded = isEmbeddedIframe();
  const clampedRadius = Math.min(300, Math.max(100, Math.round(radiusMeters || 200)));
  const hasValidCoords =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return;
    }
    let active = true;
    let statusObj: PermissionStatus | null = null;
    const syncPerm = () => {
      if (!active || !statusObj) return;
      if (statusObj.state === 'denied') {
        setPermissionState('denied');
      } else if (statusObj.state === 'granted') {
        setPermissionState('granted');
        setEmbeddedBlockHint(false);
        setGeoError((prev) =>
          prev && /blocked|denied|permission/i.test(prev) ? null : prev
        );
      } else {
        setPermissionState('prompt');
      }
    };
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (!active) return;
        statusObj = status;
        syncPerm();
        status.onchange = syncPerm;
      })
      .catch(() => {
        if (active) setPermissionState('unknown');
      });

    return () => {
      active = false;
      if (statusObj) statusObj.onchange = null;
    };
  }, [enabled]);

  const requestLocationAccess = useCallback(
    (forceEnabledFlag = true) => {
      setGeoError(null);
      setEmbeddedBlockHint(false);

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setGeoError(
          'Location access requires a secure HTTPS connection. Open this app over HTTPS or enter coordinates manually below.'
        );
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGeoError(
          'Browser geolocation is unavailable in this environment. You can enter coordinates manually below.'
        );
        return;
      }

      setDetecting(true);

      const onSuccess = (pos: GeolocationPosition) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lon = Number(pos.coords.longitude.toFixed(6));
        const acc =
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null;
        setDetectedAccuracy(acc);
        setPermissionState('granted');
        setEmbeddedBlockHint(false);
        setGeoError(null);
        setDetecting(false);
        onChange({
          geoLockEnabled: forceEnabledFlag,
          geoLatitude: lat,
          geoLongitude: lon,
          geoRadiusMeters: clampedRadius,
        });
      };

      const handleFailure = (err: GeolocationPositionError, allowRetry: boolean) => {
        if (allowRetry && (err.code === err.TIMEOUT || err.code === err.POSITION_UNAVAILABLE)) {
          navigator.geolocation.getCurrentPosition(
            onSuccess,
            (fallbackErr) => handleFailure(fallbackErr, false),
            { enableHighAccuracy: false, timeout: 25000, maximumAge: 60000 }
          );
          return;
        }

        setDetecting(false);
        if (err.code === err.PERMISSION_DENIED) {
          setPermissionState('denied');
          const policyBlocked =
            embedded || /policy|permissions policy|feature policy|iframe/i.test(err.message || '');
          setEmbeddedBlockHint(policyBlocked);
          setGeoError(
            policyBlocked
              ? 'Location permission was blocked inside this embedded frame or denied by browser settings. Use "Open in New Tab" or allow Location in your browser address bar, then retry.'
              : 'Location permission was denied or dismissed. Allow Location in your browser address bar (lock/tune icon) and click "Allow Location & Detect" again, or enter coordinates manually.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError(
            'Location request timed out. Ensure GPS or Wi-Fi location services are enabled and click to retry.'
          );
        } else {
          setGeoError(
            'Unable to obtain device coordinates right now. Verify location services are enabled or enter them manually.'
          );
        }
      };

      navigator.geolocation.getCurrentPosition(
        onSuccess,
        (err) => handleFailure(err, true),
        { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 }
      );
    },
    [clampedRadius, embedded, onChange]
  );

  const handleToggle = (checked: boolean) => {
    setGeoError(null);
    setEmbeddedBlockHint(false);
    onChange({
      geoLockEnabled: checked,
      geoLatitude: latitude,
      geoLongitude: longitude,
      geoRadiusMeters: clampedRadius,
    });
    // Immediately invoke the browser permission prompt from the user's click gesture if coordinates aren't set yet
    if (checked && !hasValidCoords) {
      requestLocationAccess(true);
    }
  };

  const handleRadiusChange = (nextRadius: number) => {
    const safeRadius = Math.min(300, Math.max(100, Math.round(nextRadius)));
    onChange({
      geoLockEnabled: enabled,
      geoLatitude: latitude,
      geoLongitude: longitude,
      geoRadiusMeters: safeRadius,
    });
  };

  const permissionBlocked = permissionState === 'denied';
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-[#0071E3] shrink-0" />
          <div>
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              Geographical Location Security (Optional · Stage 2 Encryption)
            </h3>
            <p className="text-[11px] text-[#6E6E73]">
              Require students to be within a permitted campus zone in addition to the date/time window.
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1D1D1F] cursor-pointer select-none whitespace-nowrap">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => handleToggle(e.target.checked)}
            className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
          />
          Enable Location Lock
        </label>
      </div>

      {enabled && (
        <div className="space-y-3 border-t border-black/[0.08] pt-3">
          {/* Quick Permission Prompt Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-white px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              {permissionState === 'granted' ? (
                <ShieldCheck className="h-4 w-4 text-[#1E6F31] shrink-0" />
              ) : permissionBlocked ? (
                <ShieldAlert className="h-4 w-4 text-[#D70015] shrink-0" />
              ) : (
                <MapPin className="h-4 w-4 text-[#0071E3] shrink-0" />
              )}
              <span className="text-[#1D1D1F] font-medium">
                {permissionState === 'granted'
                  ? 'Browser Location Permission: Allowed'
                  : permissionBlocked
                    ? 'Browser Location Permission: Blocked (reset in address bar or open in new tab)'
                    : 'Browser Location Permission: Tap "Allow Location & Detect" to grant access'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(embedded || embeddedBlockHint || permissionBlocked) && currentUrl && (
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-black/[0.12] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-black/[0.06] whitespace-nowrap"
                >
                  <ExternalLink className="h-3 w-3 text-[#0071E3]" />
                  Open in New Tab
                </a>
              )}
            </div>
          </div>

          {(geoError || permissionBlocked) && (
            <div
              role="alert"
              className="rounded-xl border border-[#D70015]/20 bg-[#FFECEE] px-3 py-2.5 text-xs text-[#D70015] space-y-1.5"
            >
              <p className="font-medium">
                {geoError ||
                  'Location permission is currently blocked for this site. Follow the steps below to allow access, then click "Allow Location & Detect".'}
              </p>
              {permissionBlocked && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#8E1B24]">
                  {getBrowserUnblockSteps(embedded || embeddedBlockHint).map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <button
                type="button"
                onClick={() => requestLocationAccess(true)}
                disabled={detecting}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {detecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5" />
                )}
                {detecting
                  ? 'Requesting Location...'
                  : permissionState === 'granted'
                    ? 'Detect Current Location'
                    : 'Allow Location & Detect'}
              </button>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                Latitude
              </label>
              <input
                type="number"
                step="any"
                min={-90}
                max={90}
                value={latitude ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const parsed = val === '' ? undefined : Number(val);
                  onChange({
                    geoLockEnabled: enabled,
                    geoLatitude: parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined,
                    geoLongitude: longitude,
                    geoRadiusMeters: clampedRadius,
                  });
                }}
                placeholder="e.g. 12.971599"
                className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                Longitude
              </label>
              <input
                type="number"
                step="any"
                min={-180}
                max={180}
                value={longitude ?? ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const parsed = val === '' ? undefined : Number(val);
                  onChange({
                    geoLockEnabled: enabled,
                    geoLatitude: latitude,
                    geoLongitude: parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined,
                    geoRadiusMeters: clampedRadius,
                  });
                }}
                placeholder="e.g. 77.594566"
                className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-black/[0.08] bg-white px-3.5 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#1D1D1F]">
                Permitted Geographical Radius:{' '}
                <span className="font-mono text-[#0071E3] tabular-nums">{clampedRadius} m</span>
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {RADIUS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleRadiusChange(preset)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors whitespace-nowrap ${
                      clampedRadius === preset
                        ? 'bg-[#0071E3] text-white'
                        : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {preset}m
                  </button>
                ))}
              </div>
            </div>

            <input
              type="range"
              min={100}
              max={300}
              step={10}
              value={clampedRadius}
              onChange={(e) => handleRadiusChange(Number(e.target.value))}
              aria-label="Permitted geographical radius in metres"
              className="w-full accent-[#0071E3] cursor-pointer"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
              <span>100 m (strict room/hall)</span>
              <span>200 m (default)</span>
              <span>300 m (campus block)</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
            {hasValidCoords ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1E6F31]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Stage 2 spatial region ready ({latitude?.toFixed(5)}, {longitude?.toFixed(5)} ·{' '}
                {clampedRadius} m{detectedAccuracy !== null ? ` · GPS ±${detectedAccuracy} m` : ''}).
                Coordinates are converted into salted region tokens and never stored in plaintext.
              </span>
            ) : (
              <span className="font-medium text-[#B25000]">
                Click &ldquo;Allow Location &amp; Detect&rdquo; or enter valid Latitude and Longitude before exporting the encrypted offline HTML.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
