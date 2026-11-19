import React, { useState } from 'react';
import { FileSpreadsheet, FolderCheck, Link2, Sparkles } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminLoginViewProps {
  onSignIn: () => Promise<void>;
  onBackHome?: () => void;
  isLoading: boolean;
  error: string | null;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  onSignIn,
  onBackHome,
  isLoading,
  error,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen text-[#1d1d1f] flex flex-col">
      {/* Apple Frosted Glass Top Bar */}
      <header className="apple-glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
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
            <a href="#workflow" className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#storage" className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0">
              Drive &amp; Sheets
            </a>
            <a href="#student-access" className="hover:text-[#1d1d1f] transition-colors whitespace-nowrap shrink-0">
              Student Access
            </a>
          </nav>
          <div className="shrink-0">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={isLoading}
              label={isLoading ? 'Connecting...' : 'Sign in with Google'}
            />
          </div>
        </div>
      </header>

      {/* Main Split Hero: floating cards over sculpted ribbon canvas */}
      <main className="flex-1 flex items-center">
        <div className="mx-auto w-full max-w-7xl px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            {/* Left Content Column */}
            <div className="lg:col-span-6 apple-card-static p-8 sm:p-11 flex flex-col justify-center space-y-8">
              <div className="space-y-4">
                <p className="text-sm font-semibold text-[#0071e3]">
                  Super Admin Assessment Studio
                </p>
                <h1
                  className="font-display text-4xl sm:text-5xl font-bold text-[#1d1d1f] leading-[1.08]"
                  style={{ textWrap: 'balance' }}
                >
                  Author, publish, and evaluate examinations in one precision workspace.
                </h1>
                <p className="text-base leading-relaxed text-[#6E6E73] max-w-xl">
                  Sign in with your Google account to connect Google Drive and Google Sheets. Create
                  multi-format and AI-assisted question papers, share zero-login student links, and
                  sync graded results automatically.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-2xl border border-[#D70015]/20 bg-[#FFECEE] px-4 py-3 text-sm text-[#D70015]"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <GoogleSignInButton
                  onClick={onSignIn}
                  disabled={isLoading}
                  label={isLoading ? 'Connecting Google Account...' : 'Sign in as Super Admin'}
                />
                <span className="text-xs text-[#86868B]">
                  Students attend via shared links without signing in
                </span>
              </div>

              {/* Clean 2x2 capability grid */}
              <div
                id="workflow"
                className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-6 border-t border-black/[0.08]"
              >
                <div className="flex items-start gap-3">
                  <Sparkles className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">
                      AI &amp; Multi-Format Authoring
                    </h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Single-choice, multiple-choice, true/false, image-based, short, and descriptive items.
                    </p>
                  </div>
                </div>
                <div id="storage" className="flex items-start gap-3">
                  <FolderCheck className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">Google Drive Archive</h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Saves structured papers, formatted Google Docs, and question images to your Drive.
                    </p>
                  </div>
                </div>
                <div id="student-access" className="flex items-start gap-3">
                  <Link2 className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">
                      Zero-Login Student Portal
                    </h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Unique exam links with name/register entry, auto-save, live timer, and question palette.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <FileSpreadsheet className="h-5 w-5 text-[#0071e3] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-[#1d1d1f]">Per-Exam Google Sheets</h2>
                    <p className="text-xs leading-relaxed text-[#6E6E73] mt-0.5">
                      Auto-evaluates objective items, supports manual grading, and syncs timing &amp; scores.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Visual Column */}
            <div className="lg:col-span-6">
              <div className="apple-card-static h-full min-h-[380px] overflow-hidden shadow-[0_16px_44px_rgba(0,0,0,0.08)]">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_admin_studio_1794910116903.jpg"
                    alt="Talent-IQ examination studio and academic archive"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F5F5F7] to-[#E8E8ED] p-8 text-center">
                    <FolderCheck className="h-12 w-12 text-[#0071e3] mb-3" />
                    <p className="font-display text-lg font-semibold text-[#1d1d1f]">
                      Talent-IQ Examination Studio
                    </p>
                    <p className="text-sm text-[#6E6E73] mt-1 max-w-xs">
                      Connect your Google account to begin creating and managing assessments.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
