import React from 'react';
import { ArrowLeft, FileCode2, Lock } from 'lucide-react';
import { HeaderSettingsControl } from '../../../shared/components/layout/HeaderSettingsControl';
import { PlaygroundSticker } from '../../../shared/components/common/PlaygroundSticker';

interface StudentPortalProps {
  slug: string;
  onBackHome?: () => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ slug, onBackHome }) => {
  return (
    <div className="min-h-screen text-[#1D1D1F] flex flex-col">
      <header className="apple-glass sticky top-0 z-40 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-3.5">
          <div className="flex items-center gap-2.5 shrink-0">
            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                className="font-display text-lg font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0 hover:text-[#0071E3] transition-colors"
              >
                Talent-IQ
              </button>
            ) : (
              <span className="font-display text-lg font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0">
                Talent-IQ
              </span>
            )}
            <PlaygroundSticker />
          </div>
          <HeaderSettingsControl />
        </div>
      </header>
      <div className="flex-1 flex items-center justify-center p-6">
      <div className="apple-card-static max-w-lg w-full p-8 sm:p-10 space-y-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF4E5] text-[#B25000]">
          <Lock className="h-6 w-6" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B25000]">
            Access Restricted
          </p>
          <h1 className="font-display text-2xl font-bold text-[#1D1D1F]">
            Examination Link Access Restricted
          </h1>
          <p className="text-sm leading-relaxed text-[#6E6E73]">
            Portable student examination links{slug ? ` (${slug})` : ''} are currently disabled.
            Please open the encrypted offline examination HTML file provided by your faculty in
            Microsoft Edge or Google Chrome during the scheduled exam window.
          </p>
        </div>

        <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] p-4 text-left text-xs text-[#6E6E73] space-y-1.5">
          <p className="font-semibold text-[#1D1D1F] inline-flex items-center gap-1.5">
            <FileCode2 className="h-3.5 w-3.5 text-[#0071E3]" />
            Student Exam Instructions
          </p>
          <p>1. Locate the offline exam <code className="font-mono text-[#1D1D1F]">.html</code> file shared by your faculty.</p>
          <p>2. Double-click to open it locally in Chrome or Edge during your exam window.</p>
          <p>3. Enter your Student ID, Email, Name, and Phone Number to begin.</p>
        </div>

        {onBackHome && (
          <button
            type="button"
            onClick={onBackHome}
            className="apple-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Home
          </button>
        )}
      </div>
      </div>
    </div>
  );
};
