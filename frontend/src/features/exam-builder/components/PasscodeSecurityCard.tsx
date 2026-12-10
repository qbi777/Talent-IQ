import React, { useState } from 'react';
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';

interface PasscodeSecurityCardProps {
  enabled: boolean;
  passcode?: string;
  onChange: (next: {
    passcodeLockEnabled: boolean;
    examPasscode?: string;
  }) => void;
}

const PASSCODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateReadablePasscode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PASSCODE_ALPHABET[bytes[i] % PASSCODE_ALPHABET.length];
  }
  return out;
}

export const PasscodeSecurityCard: React.FC<PasscodeSecurityCardProps> = ({
  enabled,
  passcode,
  onChange,
}) => {
  const [showPasscode, setShowPasscode] = useState(false);
  const [copied, setCopied] = useState(false);

  const normalized = (passcode || '').trim();
  const isValidPasscode = normalized.length >= 4;

  const handleToggle = (checked: boolean) => {
    setCopied(false);
    onChange({
      passcodeLockEnabled: checked,
      examPasscode: passcode,
    });
  };

  const handleGenerate = () => {
    setCopied(false);
    setShowPasscode(true);
    onChange({
      passcodeLockEnabled: true,
      examPasscode: generateReadablePasscode(6),
    });
  };

  const handleCopy = async () => {
    if (!normalized) return;
    try {
      await navigator.clipboard.writeText(normalized);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: reveal input so faculty can copy manually
      setShowPasscode(true);
    }
  };

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#0071E3] shrink-0" />
          <div>
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              Faculty Passcode Security (Optional · Stage 3 Encryption)
            </h3>
            <p className="text-[11px] text-[#6E6E73]">
              Require students to enter an in-person faculty passcode before questions unlock. Never stored in the HTML file.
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
          Enable Passcode Lock
        </label>
      </div>

      {enabled && (
        <div className="space-y-3 border-t border-black/[0.08] pt-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-6">
              <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                In-Person Exam Passcode
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode ?? ''}
                  autoComplete="new-password"
                  maxLength={64}
                  onChange={(e) => {
                    setCopied(false);
                    onChange({
                      passcodeLockEnabled: enabled,
                      examPasscode: e.target.value,
                    });
                  }}
                  placeholder="Enter passcode (min 4 chars)"
                  className="w-full rounded-xl border border-black/[0.12] bg-white pl-3 pr-10 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((prev) => !prev)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-2 rounded-lg p-1 text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                >
                  {showPasscode ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="md:col-span-4">
              <button
                type="button"
                onClick={handleGenerate}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Generate Passcode
              </button>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!normalized}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#1E6F31]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
            {isValidPasscode ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1E6F31]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Stage 3 passcode encryption ready. The passcode is never saved inside the student HTML—announce it to students in person to unlock the exam.
              </span>
            ) : (
              <span className="font-medium text-[#B25000]">
                Enter or generate a passcode of at least 4 characters (case-sensitive; leading/trailing spaces ignored).
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
