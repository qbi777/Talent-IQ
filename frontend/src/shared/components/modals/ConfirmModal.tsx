import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, ShieldAlert, X } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  details?: string[];
  checkbox?: {
    label: string;
    helperText?: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  };
  typedConfirmation?: {
    expectedValue: string;
    label?: string;
    placeholder?: string;
    helperText?: string;
  };
  acceptConfirmationLabel?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  details,
  checkbox,
  typedConfirmation,
  acceptConfirmationLabel,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const [typedInput, setTypedInput] = useState('');
  const [isConsciouslyAccepted, setIsConsciouslyAccepted] = useState(false);

  const effectiveExpectedValue = (
    typedConfirmation?.expectedValue ||
    (variant === 'danger' ? 'DELETE' : '')
  ).trim();

  useEffect(() => {
    if (isOpen) {
      setTypedInput('');
      setIsConsciouslyAccepted(false);
    }
  }, [isOpen, effectiveExpectedValue]);

  if (!isOpen) return null;

  const isTypedRequired = Boolean(variant === 'danger' || effectiveExpectedValue.length > 0);
  const isTypedMatch =
    !isTypedRequired ||
    typedInput.trim().toLowerCase() === effectiveExpectedValue.toLowerCase();

  const isAcceptanceRequired = variant === 'danger' || Boolean(acceptConfirmationLabel);
  const canConfirm = isTypedMatch && (!isAcceptanceRequired || isConsciouslyAccepted);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.18)] overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] px-6 py-4">
          <div className="flex items-center gap-3">
            {variant === 'danger' && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFECEE] text-[#D70015]">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
            )}
            <div>
              <h3
                id="confirm-modal-title"
                className="font-display text-base font-semibold text-[#1D1D1F]"
              >
                {title}
              </h3>
              {variant === 'danger' && (
                <p className="text-[11px] font-medium text-[#D70015]">
                  Conscious Deletion Verification Required
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F] transition-colors"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
          <p className="text-sm leading-relaxed text-[#6E6E73]">{description}</p>

          {details && details.length > 0 && (
            <ul className="space-y-1.5 rounded-xl bg-[#F5F5F7] px-4 py-3 text-xs text-[#1D1D1F]">
              {details.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#86868B]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {checkbox && (
            <label className="flex items-start gap-2.5 rounded-xl border border-black/[0.08] bg-[#FBFBFD] px-3.5 py-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={checkbox.checked}
                onChange={(e) => checkbox.onChange(e.target.checked)}
                disabled={isLoading}
                className="mt-0.5 h-4 w-4 rounded border-black/20 text-[#D70015] focus:ring-[#D70015]/30"
              />
              <span className="space-y-0.5">
                <span className="block font-semibold text-[#1D1D1F]">{checkbox.label}</span>
                {checkbox.helperText && (
                  <span className="block text-[11px] leading-relaxed text-[#6E6E73]">
                    {checkbox.helperText}
                  </span>
                )}
              </span>
            </label>
          )}

          {isTypedRequired && (
            <div className="rounded-xl border border-[#D70015]/25 bg-[#FFF5F5] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#1D1D1F]">
                  {typedConfirmation?.label ||
                    'Step 1 (Guidance): Write the exact text shown below to confirm:'}
                </p>
                <span className="rounded-md bg-[#D70015]/10 px-2 py-0.5 text-[10px] font-semibold text-[#D70015]">
                  Required Text
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-black/[0.08] bg-white px-3 py-2">
                <span className="font-mono text-xs font-semibold text-[#D70015] select-all break-all">
                  {effectiveExpectedValue}
                </span>
                <button
                  type="button"
                  onClick={() => setTypedInput(effectiveExpectedValue)}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 rounded-md border border-black/[0.08] bg-[#F5F5F7] px-2 py-1 text-[10px] font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors shrink-0"
                  title="Fill guided confirmation text"
                >
                  <Copy className="h-3 w-3" />
                  Use Guided Text
                </button>
              </div>

              <input
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canConfirm && !isLoading) {
                    e.preventDefault();
                    onConfirm();
                  }
                }}
                disabled={isLoading}
                autoFocus
                placeholder={
                  typedConfirmation?.placeholder ||
                  `Write "${effectiveExpectedValue}" here as guided above`
                }
                aria-label={typedConfirmation?.label || 'Write guided text to confirm deletion'}
                className={`w-full rounded-xl border bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:outline-none focus:ring-4 transition-colors ${
                  typedInput.length === 0
                    ? 'border-black/[0.14] focus:border-[#D70015] focus:ring-[#D70015]/15'
                    : isTypedMatch
                      ? 'border-[#248A3D] focus:border-[#248A3D] focus:ring-[#248A3D]/15'
                      : 'border-[#D70015] focus:border-[#D70015] focus:ring-[#D70015]/15'
                }`}
              />
              <p
                className={`flex items-center gap-1.5 text-[11px] font-medium ${
                  isTypedMatch
                    ? 'text-[#1E6F31]'
                    : typedInput.length > 0
                      ? 'text-[#D70015]'
                      : 'text-[#6E6E73]'
                }`}
              >
                {isTypedMatch ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Guided confirmation text verified.
                  </>
                ) : (
                  typedConfirmation?.helperText ||
                  `Please write "${effectiveExpectedValue}" in the box above to verify your intent.`
                )}
              </p>
            </div>
          )}

          {isAcceptanceRequired && (
            <label
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs cursor-pointer transition-colors ${
                isConsciouslyAccepted
                  ? 'border-[#248A3D]/40 bg-[#EBF9EE]/60'
                  : 'border-[#D70015]/25 bg-[#FFF9F9] hover:bg-[#FFF2F2]'
              }`}
            >
              <input
                type="checkbox"
                checked={isConsciouslyAccepted}
                onChange={(e) => setIsConsciouslyAccepted(e.target.checked)}
                disabled={isLoading}
                className="mt-0.5 h-4 w-4 rounded border-black/25 text-[#D70015] focus:ring-[#D70015]/30"
              />
              <span className="space-y-0.5">
                <span className="flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#D70015] shrink-0" />
                  Step 2 (Accept Deletion):{' '}
                  {acceptConfirmationLabel ||
                    'I consciously accept to delete this item and understand this action cannot be undone.'}
                </span>
                <span className="block text-[11px] leading-relaxed text-[#6E6E73]">
                  Check this box after writing the guided text above to enable the delete button.
                </span>
              </span>
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-black/[0.06] bg-[#FBFBFD] px-6 py-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading || !canConfirm}
            className={`rounded-full px-5 py-2 text-xs font-semibold text-white transition-all active:scale-[0.985] whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
              variant === 'danger'
                ? 'bg-[#D70015] hover:bg-[#B80012]'
                : 'bg-[#0071E3] hover:bg-[#0077ED]'
            }`}
          >
            {isLoading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
