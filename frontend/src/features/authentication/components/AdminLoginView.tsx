import React, { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCode2,
  FileDown,
  FileSpreadsheet,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { HeaderSettingsControl } from '../../../shared/components/layout/HeaderSettingsControl';
import { PlaygroundSticker } from '../../../shared/components/common/PlaygroundSticker';

interface AdminLoginViewProps {
  onLogin: (email: string, passcode: string, facultyId: string) => Promise<void>;
  onBackHome?: () => void;
  isLoading: boolean;
  error: string | null;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  onLogin,
  onBackHome,
  isLoading,
  error,
}) => {
  const [facultyId, setFacultyId] = useState('');
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = localError || error;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedFacultyId = facultyId.trim();
    const trimmedEmail = email.trim();

    if (!trimmedFacultyId) {
      setLocalError('Please enter your Faculty ID.');
      return;
    }
    if (!trimmedEmail) {
      setLocalError('Please enter your Email ID.');
      return;
    }
    if (!passcode) {
      setLocalError('Please enter your Passcode.');
      return;
    }

    await onLogin(trimmedEmail, passcode, trimmedFacultyId);
  };

  return (
    <div className="min-h-screen text-[#1d1d1f] flex flex-col">
      {/* Apple Frosted Glass Top Bar */}
      <header className="apple-glass sticky top-0 z-40 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <div className="flex items-center gap-2.5 shrink-0">
            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                className="font-display text-lg font-bold tracking-tight text-[#1d1d1f] whitespace-nowrap shrink-0 hover:text-[#0071e3] transition-colors"
              >
                Talent-IQ
              </button>
            ) : (
              <span className="font-display text-lg font-bold tracking-tight text-[#1d1d1f] whitespace-nowrap shrink-0">
                Talent-IQ
              </span>
            )}
            <PlaygroundSticker />
          </div>
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#6E6E73]">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
              >
                Home
              </button>
            )}
            <a
              href="#workflow"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#storage"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Local Exports
            </a>
            <a
              href="#student-access"
              className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0"
            >
              Student Access
            </a>
          </nav>
          <div className="shrink-0 flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
              <ShieldCheck className="h-4 w-4 text-[#0071e3]" />
              Playground Sandbox
            </span>
            <HeaderSettingsControl />
          </div>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 flex items-center">
        <div className="mx-auto w-full max-w-7xl px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            {/* Left Info Column */}
            <div className="lg:col-span-6 apple-card-static p-8 sm:p-11 flex flex-col justify-center space-y-8">
              <div className="space-y-4">
                <p className="text-sm font-semibold text-[#0071e3]">
                  Faculty Playground Portal
                </p>
                <h1
                  className="font-display text-4xl sm:text-5xl font-bold text-[#1d1d1f] leading-[1.08]"
                  style={{ textWrap: 'balance' }}
                >
                  Author, publish, and evaluate examinations directly in your browser.
                </h1>
                <p className="text-base leading-relaxed text-[#6E6E73] max-w-xl">
                  Runs in read-only Google Sheet Playground mode with zero database writes. Sign
                  in with the dedicated Playground Faculty account (DM01) to explore every feature
                  and live simulation safely.
                </p>
              </div>

              {/* Clean 2x2 capability grid */}
              <div
                id="workflow"
                className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-6 border-t border-black/[0.08]"
              >
                <div className="flex items-start gap-3">
                  <BadgeCheck className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">
                      Playground Single-Account Access
                    </h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Locked exclusively to Faculty ID DM01 (dm01@workplus.com) with read-only Google Sheet data viewing.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">
                      Multi-Format Authoring
                    </h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Single-choice, multiple-choice, true/false, image-based, short, and descriptive items.
                    </p>
                  </div>
                </div>
                <div id="storage" className="flex items-start gap-3">
                  <FileDown className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">
                      Portable Paper Exports
                    </h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Download structured JSON backups and printable HTML question papers locally.
                    </p>
                  </div>
                </div>
                <div id="student-access" className="flex items-start gap-3">
                  <FileCode2 className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">
                      Roster-Verified Offline Runner
                    </h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Encrypted offline HTML exams with roster verification, auto-save, live timer, and palette.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Auth Form Column */}
            <div className="lg:col-span-6 flex items-center">
              <div className="apple-card-static w-full p-8 sm:p-11 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0071e3]/10 text-[#0071e3]">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-[#1d1d1f]">
                      Playground Faculty Sign In
                    </h2>
                    <p className="text-xs text-[#6E6E73] mt-0.5">
                      Enter the fixed Playground Faculty ID, Email ID, and Passcode to access the studio.
                    </p>
                  </div>
                </div>

                {displayError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-[#D70015]/20 bg-[#FFECEE] px-4 py-3 text-sm text-[#D70015]"
                  >
                    {displayError}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="faculty-id"
                      className="block text-xs font-semibold text-[#1D1D1F] mb-1.5"
                    >
                      Faculty ID
                    </label>
                    <input
                      id="faculty-id"
                      type="text"
                      required
                      autoComplete="off"
                      value={facultyId}
                      onChange={(e) => setFacultyId(e.target.value)}
                      placeholder="DM01"
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="faculty-email"
                      className="block text-xs font-semibold text-[#1D1D1F] mb-1.5"
                    >
                      Email ID
                    </label>
                    <input
                      id="faculty-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="dm01@workplus.com"
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="faculty-passcode"
                      className="block text-xs font-semibold text-[#1D1D1F] mb-1.5"
                    >
                      Passcode
                    </label>
                    <div className="relative">
                      <input
                        id="faculty-passcode"
                        type={showPasscode ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter passcode"
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 pr-11 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#86868B] hover:text-[#1D1D1F]"
                        aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      >
                        {showPasscode ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="apple-btn-primary w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold disabled:opacity-60"
                  >
                    {isLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                    {isLoading ? 'Signing in...' : 'Sign In to Playground'}
                  </button>
                </form>

                <div className="rounded-2xl bg-[#F5F5F7] px-4 py-3 text-xs leading-relaxed text-[#6E6E73] flex items-start gap-2.5">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#0071e3] mt-0.5" />
                  <span>
                    <strong className="text-[#1D1D1F]">Playground Access Only:</strong> Faculty ID{' '}
                    <code className="font-semibold text-[#1D1D1F]">DM01</code> · Email{' '}
                    <code className="font-semibold text-[#1D1D1F]">dm01@workplus.com</code> · Passcode{' '}
                    <code className="font-semibold text-[#1D1D1F]">12345</code>. Remote database edits are
                    disabled and all local simulations reset on refresh.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
