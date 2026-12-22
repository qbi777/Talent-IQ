import type { OfflineExamBundlePayload } from '../../exam-builder/services/offlineExamBuilder';

export interface LiveQuizHtmlBuildParams {
  encryptedMaster: string;
  payload: OfflineExamBundlePayload;
  opaqueFileToken: string;
}

function jsStringLiteral(value: string): string {
  return JSON.stringify(String(value || ''));
}

export function buildLiveQuizHtml(params: LiveQuizHtmlBuildParams): string {
  const { encryptedMaster, opaqueFileToken } = params;

  return `<!doctype html>
<html lang="en">
<head>
  <script>
    var a = "";
    var b = "";
    var c = "";
    var d = "";
    var e = "";
    var k = ${jsStringLiteral(opaqueFileToken)};
    window.SESSION_MODE = "live_quiz";
  </script>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Talent IQ Live Quiz Arena</title>
  <meta name="description" content="Offline-resilient Live Quiz portal with continuous Google Sheet synchronization and automatic internet wait-and-flush recovery." />
  <meta property="og:title" content="Talent IQ Live Quiz Arena" />
  <meta property="og:description" content="Offline-resilient Live Quiz portal with continuous Google Sheet synchronization and automatic internet wait-and-flush recovery." />
  <meta property="og:type" content="website" />

  <script id="EXAM_MASTER_STRING" type="text/plain">
${encryptedMaster}
  </script>

  <style>
    :root {
      --lavender: #F5EEFF;
      --purple: #7542D8;
      --pink: #F5A6C8;
      --cyan: #B9F1EC;
      --yellow: #FFD45C;
      --white: #FFFFFF;
      --navy: #29213F;
      --muted: #89849A;
      --purple-soft: #F1E8FF;
      --purple-border: #E1D2F7;
      --pink-soft: #FDEDF5;
      --pink-border: #F6C9DE;
      --cyan-soft: #E9FAF7;
      --cyan-border: #B9F1EC;
      --teal: #2AAE9E;
      --teal-ink: #177F76;
      --yellow-soft: #FFF8DF;
      --yellow-border: #F5DF9A;
      --yellow-ink: #8A6600;
      --line: #EDE5FA;
      --line-strong: #DCCCF2;
      --font-sans: 'Segoe UI', Arial, sans-serif;
      --ink-muted: var(--muted);
      --danger: #C15C8D;
      --danger-soft: var(--pink-soft);
      --danger-border: var(--pink-border);
      --radius-xl: 20px; --radius-lg: 16px; --radius-md: 12px; --radius-sm: 10px;
      --shadow-sm: 0 2px 8px rgba(41,33,63,.06), 0 1px 2px rgba(41,33,63,.04);
      --shadow-md: 0 12px 28px rgba(41,33,63,.09), 0 4px 10px rgba(41,33,63,.04);
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { min-height: 100%; }
    body { position: relative; overflow-x: hidden; background: var(--lavender); color: var(--navy); font-family: var(--font-sans); font-size: 15px; line-height: 1.6; -webkit-font-smoothing: antialiased; }
    body::before, body::after { content: ""; position: fixed; border-radius: 50%; pointer-events: none; z-index: 0; }
    body::before { width: 340px; height: 340px; right: -120px; top: 110px; background: radial-gradient(circle, rgba(245,166,200,.48) 0%, rgba(245,166,200,0) 70%); }
    body::after { width: 300px; height: 300px; left: -110px; bottom: 60px; background: radial-gradient(circle, rgba(185,241,236,.55) 0%, rgba(185,241,236,0) 70%); }
    .tabular { font-variant-numeric: tabular-nums; } .mono { font-family: var(--font-sans); font-variant-numeric: tabular-nums; } .hidden { display: none !important; }
    button:focus-visible, input:focus-visible { outline: 2px solid rgba(117,66,216,.45); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; animation: none !important; } }
    @keyframes tiqPulse { 0%,100%{opacity:1;transform:scale(1);} 50%{opacity:.45;transform:scale(.88);} }
    .topbar { position: sticky; top: 0; z-index: 30; background: var(--white); border-bottom: 1px solid var(--line); box-shadow: 0 4px 18px rgba(41,33,63,.05); }
    .topbar-inner { max-width: 1360px; margin: 0 auto; padding: 14px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .brand-wrap { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .brand-mark { width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; position: relative; background: var(--purple); color: var(--white); display: inline-flex; align-items: center; justify-content: center; font-weight: 700; font-size: 15px; letter-spacing: normal; box-shadow: 0 8px 18px rgba(117,66,216,.25); }
    .brand-mark::after { content: ""; position: absolute; right: -2px; top: -2px; width: 11px; height: 11px; border-radius: 50%; background: var(--pink); border: 2px solid var(--white); }
    .brand-copy { min-width: 0; } .brand-kicker { font-size: 12px; font-weight: 600; letter-spacing: normal; color: var(--purple); margin-bottom: 2px; }
    .brand-title { font-size: 16px; font-weight: 600; letter-spacing: normal; color: var(--navy); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .topbar-center { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; }
    .mode-chip, .leaderboard-chip, .meta-chip, .net-pill { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; border: 1px solid var(--line); background: var(--white); font-size: 13px; font-weight: 500; color: var(--muted); white-space: nowrap; }
    .mode-chip { background: var(--purple-soft); border-color: var(--purple-border); color: var(--purple); } .mode-chip .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--purple); box-shadow: 0 0 0 4px rgba(117,66,216,.10); }
    .leaderboard-chip { background: var(--purple-soft); border-color: var(--purple-border); color: var(--purple); } .leaderboard-chip .lb-star { color: var(--pink); font-size: 14px; line-height: 1; }
    .meta-chip { background: var(--white); } .meta-chip.muted { color: var(--muted); font-weight: 500; }
    .net-pill.online { background: var(--cyan-soft); border-color: var(--cyan); color: var(--teal-ink); }
    .net-pill.syncing { background: var(--purple-soft); border-color: var(--purple-border); color: var(--purple); }
    .net-pill.offline, .net-pill.waiting { background: var(--yellow-soft); border-color: var(--yellow-border); color: var(--yellow-ink); }
    .status-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; background: var(--muted); }
    .status-dot.online { background: var(--teal); } .status-dot.syncing { background: var(--purple); animation: tiqPulse 1.1s infinite; } .status-dot.offline, .status-dot.waiting { background: var(--yellow); animation: tiqPulse 1.3s infinite; }
    .topbar-actions { display: flex; align-items: center; gap: 12px; flex-shrink: 0; flex-wrap: wrap; }
    .student-chip { display: flex; align-items: center; gap: 10px; padding: 6px 10px 6px 6px; border-radius: 14px; background: var(--white); border: 1px solid var(--line); min-width: 0; }
    .student-avatar { width: 34px; height: 34px; border-radius: 10px; background: var(--pink); color: var(--navy); display: inline-flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 700; flex-shrink: 0; }
    .student-meta { min-width: 0; line-height: 1.2; } .student-name { font-size: 13.5px; font-weight: 600; color: var(--navy); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; } .student-sub { font-size: 12px; font-weight: 400; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 180px; margin-top: 2px; }
    .timer-box { font-family: var(--font-sans); font-variant-numeric: tabular-nums; font-size: 21px; font-weight: 700; color: var(--purple); padding: 10px 16px; border: 1px solid var(--purple-border); border-radius: 14px; background: var(--white); white-space: nowrap; min-width: 96px; text-align: center; }
    .timer-box.warning { color: #C15C8D; border-color: var(--pink-border); background: var(--pink-soft); }
    .shell { max-width: 1360px; margin: 0 auto; padding: 28px 24px 64px; position: relative; z-index: 1; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 10px 18px; border-radius: 12px; border: 1px solid transparent; font-family: var(--font-sans); font-size: 14.5px; font-weight: 600; line-height: 1.3; cursor: pointer; white-space: nowrap; transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 80ms ease, box-shadow 140ms ease; }
    .btn:active:not(:disabled) { transform: translateY(1px); } .btn:disabled { opacity: .55; cursor: not-allowed; }
    .btn-primary { background: var(--purple); color: var(--white); box-shadow: 0 8px 18px rgba(117,66,216,.22); } .btn-primary:hover:not(:disabled) { background: #6535C2; }
    .btn-secondary { background: var(--white); color: var(--navy); border-color: var(--purple-border); } .btn-secondary:hover:not(:disabled) { background: var(--purple-soft); border-color: var(--purple); }
    .btn-ghost { background: transparent; color: var(--purple); } .btn-ghost:hover:not(:disabled) { background: var(--purple-soft); color: var(--purple); }
    .btn-flag-active { background: var(--yellow-soft); border-color: var(--yellow); color: var(--yellow-ink); }
    .card { background: var(--white); border: 1px solid var(--line); border-radius: var(--radius-xl); box-shadow: var(--shadow-md); padding: 28px; }
    .card-flat { background: var(--white); border: 1px solid var(--line); border-radius: var(--radius-lg); box-shadow: var(--shadow-sm); padding: 22px; }
    .page-title { font-size: 28px; font-weight: 700; line-height: 1.25; letter-spacing: normal; margin-bottom: 8px; color: var(--navy); }
    .meta-line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 13px; color: var(--muted); margin-bottom: 22px; } .meta-sep { color: var(--muted); user-select: none; }
    .reg-grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr); gap: 24px; align-items: start; }
    .exam-grid { display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(320px, 0.9fr); gap: 24px; align-items: start; }
    .results-grid { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 24px; align-items: start; }
    .sidebar-stack { display: flex; flex-direction: column; gap: 20px; position: sticky; top: 92px; }
    @media (max-width: 1120px) { .exam-grid, .results-grid { grid-template-columns: 1fr; } .sidebar-stack { position: static; } }
    @media (max-width: 960px) { .reg-grid { grid-template-columns: 1fr; } }
    @media (max-width: 720px) { .topbar-inner { padding: 12px 16px; } .shell { padding: 18px 16px 48px; } .card, .card-flat { padding: 20px; border-radius: 18px; } .topbar-center { order: 3; width: 100%; justify-content: flex-start; } .student-name, .student-sub { max-width: 140px; } .exam-head-right { width: 100%; justify-content: space-between; } }
    .section-heading { font-size: 15px; font-weight: 700; color: var(--navy); margin-bottom: 14px; letter-spacing: normal; } .section-heading-row { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom: 14px; } .section-sub { font-size: 13px; color: var(--muted); font-weight: 500; }
    .field-group { margin-bottom: 16px; } .field-label { display: block; margin-bottom: 6px; font-size: 13.5px; font-weight: 500; color: var(--navy); }
    .field-input { width: 100%; min-height: 46px; padding: 10px 14px; border: 1px solid var(--purple-border); border-radius: 12px; font-family: var(--font-sans); font-size: 15px; color: var(--navy); background: var(--white); transition: border-color 140ms ease, box-shadow 140ms ease; } .field-input:focus { border-color: var(--purple); outline: none; box-shadow: 0 0 0 4px rgba(117,66,216,.12); }
    .form-error { margin-bottom: 16px; padding: 12px 14px; border-radius: 12px; background: var(--pink-soft); border: 1px solid var(--pink-border); color: #A94E79; font-size: 13px; font-weight: 600; }
    .kv-list { list-style: none; } .kv-row { display: flex; justify-content: space-between; align-items: baseline; gap: 14px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 13.5px; } .kv-row:last-child { border-bottom: none; padding-bottom: 0; } .kv-key { color: var(--muted); font-weight: 500; } .kv-val { color: var(--navy); font-weight: 600; text-align: right; word-break: break-word; }
    .notice-box { padding: 18px 20px; border-radius: 16px; border: 1px solid var(--yellow-border); background: var(--yellow-soft); margin-bottom: 22px; } .notice-box.info { border-color: var(--purple-border); background: var(--purple-soft); } .notice-title { font-size: 16px; font-weight: 700; margin-bottom: 6px; color: var(--navy); } .notice-body { font-size: 13.5px; color: var(--navy); margin-bottom: 14px; } .notice-actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .live-strip { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 10px 14px; border-radius: 12px; margin-bottom: 18px; border: 1px solid var(--line); background: var(--white); font-size: 13px; font-weight: 500; color: var(--muted); }
    .live-strip.online { background: var(--cyan-soft); border-color: var(--cyan); color: var(--teal-ink); } .live-strip.syncing { background: var(--purple-soft); border-color: var(--purple-border); color: var(--purple); } .live-strip.offline { background: var(--yellow-soft); border-color: var(--yellow-border); color: var(--yellow-ink); }
    .live-strip-left { display: inline-flex; align-items: center; gap: 10px; } .strip-dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; flex-shrink: 0; } .live-strip.syncing .strip-dot { animation: tiqPulse 1.1s infinite; } .live-strip.offline .strip-dot { animation: tiqPulse 1.3s infinite; }
    .exam-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-bottom: 20px; margin-bottom: 22px; border-bottom: 1px solid var(--line); flex-wrap: wrap; } .exam-head-left { min-width: 0; }
    .q-subject { display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 999px; background: var(--purple-soft); border: 1px solid var(--purple-border); color: var(--purple); font-size: 13px; font-weight: 600; letter-spacing: normal; margin-bottom: 10px; }
    .exam-title { font-size: 28px; font-weight: 700; line-height: 1.25; letter-spacing: normal; color: var(--navy); margin: 0; } .exam-meta { margin-top: 8px; font-size: 13px; color: var(--muted); font-weight: 400; }
    .exam-head-right { display: flex; align-items: stretch; gap: 16px; margin-left: auto; flex-wrap: wrap; }
    .progress-block { min-width: 220px; } .progress-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin-bottom: 8px; } .progress-label { font-size: 13px; font-weight: 500; color: var(--muted); } .progress-label strong { color: var(--navy); } .progress-pct { font-size: 13px; font-weight: 600; color: var(--purple); }
    .progress-track { height: 8px; background: var(--lavender); border-radius: 999px; overflow: hidden; } .progress-fill { height: 100%; width: 0%; background: linear-gradient(90deg, var(--purple) 0%, var(--pink) 100%); border-radius: 999px; transition: width 180ms ease; }
    .timer-card { min-width: 120px; padding: 10px 14px 10px 38px; border-radius: 14px; position: relative; background: var(--white); border: 1px solid var(--purple-border); text-align: right; } .timer-card::before { content: "◷"; position: absolute; left: 14px; top: 12px; color: var(--purple); font-size: 18px; line-height: 1; } .timer-card-label { display: block; font-size: 12px; font-weight: 500; letter-spacing: normal; color: var(--muted); margin-bottom: 4px; } .timer-card-value { display: block; font-family: var(--font-sans); font-variant-numeric: tabular-nums; font-size: 21px; font-weight: 700; color: var(--purple); line-height: 1.2; } .timer-card-value.warning { color: #C15C8D; }
    .q-card { background: var(--white); border: 1px solid var(--line); border-top: 4px solid var(--pink); border-radius: 20px; padding: 24px; box-shadow: var(--shadow-md); }
    .q-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; } .q-card-top-left { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .q-index { font-size: 15px; font-weight: 700; color: var(--navy); } .q-index span { color: var(--muted); font-weight: 500; } .q-type-pill { display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 999px; background: var(--purple-soft); border: 1px solid var(--purple-border); color: var(--purple); font-size: 12.5px; font-weight: 600; }
    .q-marks-pill { display: inline-flex; align-items: center; padding: 7px 12px; border-radius: 999px; background: var(--yellow-soft); border: 1px solid var(--yellow); color: var(--yellow-ink); font-size: 13px; font-weight: 600; white-space: nowrap; }
    .q-subtitle { font-size: 13.5px; font-weight: 600; color: var(--purple); margin-bottom: 10px; } .q-prompt { font-size: 26px; font-weight: 700; line-height: 1.45; color: var(--navy); margin-bottom: 22px; white-space: pre-wrap; letter-spacing: normal; max-width: 72ch; }
    .q-image-stage { margin: 0 0 20px; padding: 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--lavender); text-align: center; } .q-image-stage img { max-width: 100%; max-height: 340px; border-radius: 8px; object-fit: contain; }
    .options-list { display: flex; flex-direction: column; gap: 12px; margin-bottom: 24px; }
    .option-btn { width: 100%; min-height: 56px; padding: 14px 16px; text-align: left; background: var(--white); border: 1.5px solid var(--purple-border); border-radius: 14px; cursor: pointer; display: flex; align-items: flex-start; gap: 14px; font-family: var(--font-sans); font-size: 17px; font-weight: 500; line-height: 1.5; color: var(--navy); transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 80ms ease; }
    .option-btn:hover { background: var(--pink-soft); border-color: var(--pink); box-shadow: 0 4px 10px rgba(245,166,200,.16); }
    .option-btn.selected { background: var(--cyan-soft); border-color: var(--teal); box-shadow: 0 0 0 1px var(--teal), 0 8px 18px rgba(42,174,158,.12); }
    .option-letter { width: 30px; height: 30px; border-radius: 9px; border: 1px solid var(--purple-border); background: var(--lavender); color: var(--purple); font-family: var(--font-sans); font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .option-btn.selected .option-letter { background: var(--teal); border-color: var(--teal); color: var(--white); box-shadow: 0 4px 10px rgba(42,174,158,.25); }
    .option-text { flex: 1; font-size: 17px; font-weight: 500; line-height: 1.5; padding-top: 3px; color: var(--navy); } .option-btn.selected .option-text { color: var(--navy); font-weight: 600; }
    .option-btn.selected::after { content: "Selected"; margin-left: auto; align-self: center; flex-shrink: 0; padding: 3px 9px; border-radius: 999px; background: var(--white); border: 1px solid var(--teal); color: var(--teal-ink); font-size: 11.5px; font-weight: 600; letter-spacing: normal; }
    .q-footer { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; padding-top: 20px; border-top: 1px solid var(--line); } .q-footer-group { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .legend-list { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 12px; font-size: 12.5px; color: var(--muted); margin-bottom: 16px; padding-bottom: 14px; border-bottom: 1px solid var(--line); } .legend-item { display: flex; align-items: center; gap: 8px; } .legend-swatch { width: 12px; height: 12px; border-radius: 4px; border: 1px solid var(--purple-border); flex-shrink: 0; background: var(--white); }
    .legend-swatch.current { background: var(--pink); border-color: var(--pink); } .legend-swatch.answered { background: var(--purple); border-color: var(--purple); } .legend-swatch.flagged { background: var(--yellow); border-color: var(--yellow); } .legend-swatch.unanswered { background: var(--lavender); border-color: var(--purple-border); }
    .nav-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; } .nav-num { min-height: 42px; border: 1px solid var(--purple-border); border-radius: 10px; background: var(--lavender); color: var(--purple); font-family: var(--font-sans); font-size: 13.5px; font-weight: 500; font-variant-numeric: tabular-nums; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: all 120ms ease; }
    .nav-num:hover { border-color: var(--purple); background: var(--purple-soft); color: var(--purple); } .nav-num.answered { background: var(--purple); border-color: var(--purple); color: var(--white); } .nav-num.flagged { background: var(--yellow); border-color: var(--yellow); color: var(--navy); } .nav-num.current { background: var(--pink); border-color: var(--pink); color: var(--navy); box-shadow: 0 6px 14px rgba(245,166,200,.45); } .nav-stats .kv-row { padding: 8px 0; }
    .leaderboard-card { border-color: var(--purple-border); } .leaderboard-list { list-style: none; display: flex; flex-direction: column; gap: 8px; } .leaderboard-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--white); }
    .rank-badge { min-width: 34px; height: 28px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; background: var(--purple-soft); color: var(--purple); flex-shrink: 0; } .rank-badge.first { background: var(--yellow); color: var(--navy); } .rank-badge.second { background: var(--cyan); color: var(--navy); } .rank-badge.third { background: var(--pink); color: var(--navy); }
    .leaderboard-name { flex: 1; min-width: 0; color: var(--muted); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .leaderboard-score { color: var(--purple); font-weight: 600; font-size: 13px; }
    .sync-banner { padding: 18px 20px; border-radius: 16px; border: 1.5px solid var(--purple-border); background: var(--purple-soft); margin-bottom: 22px; } .sync-banner.synced { background: var(--cyan-soft); border-color: var(--cyan); color: var(--teal-ink); } .sync-banner.syncing { background: var(--purple-soft); border-color: var(--purple-border); color: var(--purple); } .sync-banner.waiting { background: var(--yellow-soft); border-color: var(--yellow-border); color: var(--yellow-ink); }
    .sync-banner-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 6px; } .sync-banner-title { font-size: 17px; font-weight: 700; color: var(--navy); } .sync-banner-desc { font-size: 13.5px; color: var(--navy); line-height: 1.5; } .sync-wait-meta { margin-top: 10px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 13px; font-weight: 500; color: var(--navy); }
    .metric-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 22px; } @media (max-width: 640px) { .metric-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } } .metric-box { padding: 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--white); } .metric-label { font-size: 13px; color: var(--muted); margin-bottom: 4px; font-weight: 500; } .metric-value { font-size: 24px; font-weight: 700; color: var(--purple); font-variant-numeric: tabular-nums; } .action-row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
    .analysis-panel { margin-bottom: 22px; padding: 20px; border: 1px solid var(--line); border-radius: 16px; background: var(--white); } .analysis-summary { font-size: 14px; line-height: 1.55; color: var(--navy); margin-bottom: 16px; } .viz-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; } @media (max-width: 720px) { .viz-grid { grid-template-columns: 1fr; } } .viz-card { padding: 14px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--white); } .viz-title { font-size: 13.5px; font-weight: 600; color: var(--navy); margin-bottom: 10px; display: block; } .svg-chart-wrap { width: 100%; overflow-x: auto; }
    .analysis-table-wrap { overflow-x: auto; } .analysis-table { width: 100%; border-collapse: collapse; font-size: 13px; background: var(--white); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; } .analysis-table th, .analysis-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); } .analysis-table tr:last-child td { border-bottom: none; } .analysis-table th { font-size: 13px; font-weight: 600; color: var(--muted); background: var(--lavender); }
    .q-review-panel { margin-bottom: 22px; padding: 20px; border: 1px solid var(--line); border-radius: 16px; background: var(--white); } .q-review-top-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; } .q-filter-tabs { display: flex; flex-wrap: wrap; gap: 6px; } .q-filter-tab { padding: 7px 12px; font-size: 13px; font-weight: 500; border-radius: 8px; border: 1px solid var(--purple-border); background: var(--white); color: var(--purple); cursor: pointer; } .q-filter-tab.active { background: var(--purple); border-color: var(--purple); color: var(--white); font-weight: 600; }
    .q-review-list { display: flex; flex-direction: column; gap: 14px; } .q-review-card { padding: 16px; border-radius: 14px; border: 1px solid var(--line); border-left-width: 4px; background: var(--white); } .q-review-card.correct { border-left-color: var(--teal); } .q-review-card.wrong { border-left-color: var(--pink); } .q-review-card.unanswered { border-left-color: var(--muted); }
    .q-review-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px; } .q-review-qid { font-size: 14px; font-weight: 700; color: var(--navy); } .q-review-badges { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; } .q-pill { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 6px; font-size: 12px; font-weight: 600; } .q-pill.correct { background: var(--cyan-soft); color: var(--teal-ink); border: 1px solid var(--cyan); } .q-pill.wrong { background: var(--pink-soft); color: #A94E79; border: 1px solid var(--pink); } .q-pill.unanswered { background: var(--lavender); color: var(--muted); border: 1px solid var(--purple-border); } .q-pill.topic { background: var(--purple-soft); color: var(--purple); border: 1px solid var(--purple-border); } .q-pill.marks { background: var(--yellow-soft); color: var(--yellow-ink); border: 1px solid var(--yellow); } .q-pill.time { background: var(--yellow-soft); color: var(--yellow-ink); border: 1px solid var(--yellow); }
    .q-review-prompt { font-size: 15px; font-weight: 600; margin-bottom: 10px; white-space: pre-wrap; color: var(--navy); } .q-review-img { max-width: 100%; max-height: 240px; border-radius: 10px; border: 1px solid var(--line); margin-bottom: 10px; display: block; } .q-opts-grid { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; } .q-opt-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--white); font-size: 13px; } .q-opt-row.is-correct { background: var(--cyan-soft); border-color: var(--cyan); } .q-opt-row.is-student-wrong { background: var(--pink-soft); border-color: var(--pink); } .q-opt-tag { font-size: 11.5px; font-weight: 600; padding: 2px 7px; border-radius: 4px; white-space: nowrap; } .q-opt-tag.correct-tag { background: var(--teal); color: var(--white); } .q-opt-tag.wrong-tag { background: #A94E79; color: var(--white); } .q-exp-card { padding: 10px 12px; border-radius: 10px; background: var(--purple-soft); border: 1px solid var(--purple-border); border-left: 3px solid var(--purple); font-size: 13.5px; color: var(--navy); }
    .modal-backdrop { position: fixed; inset: 0; z-index: 50; background: rgba(41,33,63,.42); display: flex; align-items: center; justify-content: center; padding: 20px; } .modal-panel { width: 100%; max-width: 460px; background: var(--white); border: 1px solid var(--purple-border); border-radius: 20px; box-shadow: 0 24px 50px rgba(41,33,63,.22); padding: 26px; } .modal-title { font-size: 20px; font-weight: 700; margin-bottom: 8px; color: var(--navy); letter-spacing: normal; } .modal-text { font-size: 14px; color: var(--navy); margin-bottom: 20px; line-height: 1.6; } .modal-actions { display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
  </style>
</head>
<body>
  <iframe name="tiq_quiz_post_iframe" id="tiqPostIframe" title="Quiz Sync Transport" style="position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px;border:0;"></iframe>
  <form id="tiqPostForm" method="POST" target="tiq_quiz_post_iframe" accept-charset="UTF-8" style="display:none;">
    <input type="hidden" name="payload" id="tiqPostPayloadInput" value="" />
  </form>

  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand-wrap">
        <div class="brand-mark" aria-hidden="true">TQ</div>
        <div class="brand-copy">
          <div class="brand-kicker">Talent IQ</div>
          <div class="brand-title" id="topExamTitle">Live Quiz</div>
        </div>
      </div>
      <div class="topbar-center">
        <span class="mode-chip"><span class="dot" aria-hidden="true"></span>Live Quiz</span>
        <span class="leaderboard-chip"><span class="lb-star" aria-hidden="true">★</span><span>Leaderboard</span></span>
        <span class="meta-chip muted" id="topMetaChip">Assessment Session</span>
        <div class="net-pill syncing" id="topNetPill" aria-live="polite">
          <span class="status-dot syncing" id="topStatusDot"></span>
          <span id="topStatusText">Checking internet &amp; database...</span>
        </div>
      </div>
      <div class="topbar-actions">
        <div class="student-chip hidden" id="topStudentChip" aria-live="polite">
          <div class="student-avatar" id="topStudentAvatar">S</div>
          <div class="student-meta">
            <div class="student-name" id="topStudentName">Student</div>
            <div class="student-sub" id="topStudentId">ID</div>
          </div>
        </div>
        <div class="timer-box hidden tabular" id="topTimer">00:00</div>
        <button type="button" class="btn btn-primary hidden" id="topSubmitBtn">Finish &amp; Submit</button>
      </div>
    </div>
  </header>

  <main class="shell">
    <!-- SCREEN 0: TIME WINDOW LOCKED -->
    <section id="screenLocked" class="hidden">
      <div class="card" style="max-width: 620px; margin: 24px auto;">
        <h1 class="page-title" id="lockTitle">Quiz Window Locked</h1>
        <p class="meta-line" id="lockMetaLine"></p>
        <div class="notice-box" style="margin-bottom: 18px;">
          <p class="notice-title" id="lockNoticeTitle">Access Restricted Outside Quiz Schedule</p>
          <p class="notice-body" id="lockNoticeBody"></p>
          <div class="notice-actions">
            <button type="button" class="btn btn-primary" id="recheckTimeBtn">Check Current Time &amp; Unlock</button>
          </div>
        </div>
        <ul class="kv-list" id="lockDetailsList"></ul>
      </div>
    </section>

    <!-- SCREEN 0B: LOCATION VERIFICATION -->
    <section id="screenVerify" class="hidden">
      <div class="card" style="max-width: 620px; margin: 24px auto;">
        <h1 class="page-title" id="verifyTitle">Location Verification Required</h1>
        <p class="meta-line" id="verifyMetaLine"></p>
        <div class="notice-box info" style="margin-bottom: 18px;">
          <p class="notice-title" id="verifyNoticeTitle">Allow Location Access to Continue</p>
          <p class="notice-body" id="verifyNoticeBody"></p>
          <div id="verifyErrorBox" class="form-error hidden" role="alert"></div>
          <div class="notice-actions">
            <button type="button" class="btn btn-primary" id="verifyActionBtn">Enable Location</button>
          </div>
        </div>
        <ul class="kv-list" id="verifyDetailsList"></ul>
      </div>
    </section>

    <!-- SCREEN 0C: PASSCODE VERIFICATION -->
    <section id="screenPasscode" class="hidden">
      <div class="card" style="max-width: 620px; margin: 24px auto;">
        <h1 class="page-title" id="passcodeTitle">Passcode Verification Required</h1>
        <p class="meta-line" id="passcodeMetaLine"></p>
        <div class="notice-box info" style="margin-bottom: 18px;">
          <p class="notice-title" id="passcodeNoticeTitle">Enter Faculty Passcode</p>
          <p class="notice-body" id="passcodeNoticeBody"></p>
          <div id="passcodeErrorBox" class="form-error hidden" role="alert"></div>
          <form id="passcodeForm" novalidate style="margin-top: 10px;">
            <div class="field-group" style="margin-bottom: 14px;">
              <label class="field-label" for="passcodeInput">Quiz Passcode</label>
              <div style="display: flex; align-items: center; gap: 8px;">
                <input class="field-input mono" id="passcodeInput" type="password" autocomplete="off" placeholder="Enter passcode shared by faculty" required maxlength="64" style="flex: 1;" />
                <button type="button" class="btn btn-secondary" id="passcodeToggleBtn" style="min-height: 44px; padding: 8px 14px;">Show</button>
              </div>
            </div>
            <div class="notice-actions">
              <button type="submit" class="btn btn-primary" id="passcodeActionBtn">Unlock Live Quiz</button>
            </div>
          </form>
        </div>
        <ul class="kv-list" id="passcodeDetailsList"></ul>
      </div>
    </section>

    <!-- SCREEN A: STUDENT JOIN / RESUME -->
    <section id="screenRegister" class="hidden">
      <div id="recoveryContainer" class="hidden"></div>

      <div class="reg-grid">
        <div class="card">
          <h1 class="page-title" id="regExamTitle">Live Quiz Session</h1>
          <p class="meta-line" id="regMetaLine"></p>

          <div class="notice-box info" style="margin-bottom: 18px;">
            <p class="notice-title">Works Both Online &amp; Offline</p>
            <p class="notice-body" style="margin-bottom: 0;">You can enter and complete the entire quiz even if internet is unavailable. While online, every question attempt syncs live to the leaderboard. While offline, answers stay saved locally and auto-sync as soon as internet connects.</p>
          </div>

          <form id="registrationForm" novalidate>
            <div id="regError" class="form-error hidden" role="alert"></div>

            <div class="field-group">
              <label class="field-label" for="inputStudentName">Student Name</label>
              <input class="field-input" id="inputStudentName" type="text" autocomplete="name" placeholder="Enter your full name" required maxlength="120" />
            </div>

            <div class="field-group">
              <label class="field-label" for="inputStudentId">Student ID / Register Number</label>
              <input class="field-input mono" id="inputStudentId" type="text" placeholder="Enter your student ID" required maxlength="60" />
            </div>

            <div class="field-group">
              <label class="field-label" for="inputStudentEmail">Email ID</label>
              <input class="field-input" id="inputStudentEmail" type="email" autocomplete="email" placeholder="Enter your institutional email" required maxlength="200" />
            </div>

            <div class="field-group" id="clanFieldGroup">
              <label class="field-label" for="inputStudentClan">Clan / Team Name</label>
              <input class="field-input" id="inputStudentClan" type="text" autocomplete="organization" placeholder="Enter your clan or team name" maxlength="80" />
              <div id="clanFieldHint" style="font-size:12.5px;color:var(--muted);margin-top:4px;"></div>
            </div>

            <button type="submit" class="btn btn-primary" id="startExamBtn">Start / Continue Live Quiz</button>
          </form>
        </div>

        <aside class="card-flat">
          <h2 class="section-heading">Live Quiz Summary</h2>
          <ul class="kv-list" id="examSummaryList"></ul>
        </aside>
      </div>
    </section>

    <!-- SCREEN B: LIVE QUIZ WORKSPACE -->
    <section id="screenExam" class="hidden">
      <div class="exam-grid">
        <div class="card exam-main-card">
          <div class="live-strip syncing" id="workspaceLiveStrip">
            <div class="live-strip-left"><span class="strip-dot" aria-hidden="true"></span><span id="workspaceLiveText">Connecting to Live Quiz Database...</span></div>
            <span class="mono" id="workspaceSyncMeta">Local Save: Active</span>
          </div>
          <div class="exam-head">
            <div class="exam-head-left">
              <div class="q-subject" id="examSubjectLabel">Live Assessment</div>
              <h1 class="exam-title" id="examTitleHeading">Live Quiz</h1>
              <p class="exam-meta" id="examMetaLine">Answer carefully and track your progress as you go.</p>
            </div>
            <div class="exam-head-right">
              <div class="progress-block">
                <div class="progress-top">
                  <div class="progress-label">Question <strong id="progressCurrent">1</strong> <span>of</span> <strong id="progressTotal">1</strong></div>
                  <div class="progress-pct" id="progressPct">0%</div>
                </div>
                <div class="progress-track" aria-hidden="true"><div class="progress-fill" id="progressFill"></div></div>
              </div>
              <div class="timer-card" aria-label="Remaining time">
                <span class="timer-card-label">Time Left</span>
                <span class="timer-card-value tabular" id="timerValue">00:00</span>
              </div>
            </div>
          </div>
          <div class="q-card">
            <div class="q-card-top">
              <div class="q-card-top-left">
                <div class="q-index">Question <span id="qIndexCurrent">1</span> <span style="color:var(--muted);font-weight:600;">/</span> <span id="qIndexTotal">1</span></div>
                <span class="q-type-pill" id="qTypePill">Multiple Choice</span>
              </div>
              <span class="q-marks-pill" id="qMarksLabel">1 Mark</span>
            </div>
            <p class="q-subtitle hidden" id="qTopicLabel"></p>
            <h2 class="q-prompt" id="qPromptText"></h2>
            <div id="qImageStage" class="q-image-stage hidden">
              <img id="qImagePreview" alt="Question Figure" />
            </div>
            <div class="options-list" id="qOptionsList" role="radiogroup" aria-labelledby="qPromptText"></div>
            <div class="q-footer">
              <div class="q-footer-group">
                <button type="button" class="btn btn-secondary" id="prevQuestionBtn">Previous</button>
                <button type="button" class="btn btn-secondary" id="nextQuestionBtn">Next</button>
              </div>
              <div class="q-footer-group">
                <button type="button" class="btn btn-ghost" id="clearAnswerBtn">Clear Selection</button>
                <button type="button" class="btn btn-secondary" id="flagQuestionBtn">Mark for Review</button>
              </div>
            </div>
          </div>
          <div id="qPositionLabel" class="hidden">Question 1 of 1</div>
        </div>
        <div class="sidebar-stack">
          <aside class="card-flat leaderboard-card" aria-labelledby="leaderboardHeading">
            <div class="section-heading-row">
              <h2 class="section-heading" id="leaderboardHeading" style="margin:0;">Live Leaderboard</h2>
              <span class="section-sub">Syncs with scores</span>
            </div>
            <ol class="leaderboard-list">
              <li class="leaderboard-row"><span class="rank-badge first">1st</span><span class="leaderboard-name">Waiting for scores</span><span class="leaderboard-score">—</span></li>
              <li class="leaderboard-row"><span class="rank-badge second">2nd</span><span class="leaderboard-name">Waiting for scores</span><span class="leaderboard-score">—</span></li>
              <li class="leaderboard-row"><span class="rank-badge third">3rd</span><span class="leaderboard-name">Waiting for scores</span><span class="leaderboard-score">—</span></li>
            </ol>
          </aside>
          <aside class="card-flat">
            <div class="section-heading-row">
              <h2 class="section-heading" style="margin:0;">Question Navigator</h2>
              <span class="section-sub" id="navProgressText">0/0 answered</span>
            </div>
            <div class="legend-list">
              <div class="legend-item"><span class="legend-swatch current"></span><span>Current</span></div>
              <div class="legend-item"><span class="legend-swatch answered"></span><span>Answered</span></div>
              <div class="legend-item"><span class="legend-swatch flagged"></span><span>Marked for review</span></div>
              <div class="legend-item"><span class="legend-swatch unanswered"></span><span>Not visited</span></div>
            </div>
            <div class="nav-grid" id="questionNavGrid"></div>
            <ul class="kv-list nav-stats" id="examLiveCounts" style="margin-bottom: 18px;"></ul>
            <button type="button" class="btn btn-primary" style="width: 100%;" id="railSubmitBtn">Finish &amp; Submit Quiz</button>
          </aside>
        </div>
      </div>
    </section>

    <!-- SCREEN C: RESULTS & WAIT-FOR-INTERNET SYNC LOOP -->
    <section id="screenResults" class="hidden">
      <div class="results-grid">
        <div class="card">
          <h1 class="page-title">Live Quiz Completed</h1>
          <p class="meta-line" id="resMetaLine"></p>

          <div class="sync-banner waiting" id="syncBanner" aria-live="polite">
            <div class="sync-banner-head">
              <p class="sync-banner-title" id="syncBannerTitle">Waiting for Internet &amp; Database Sync...</p>
              <button type="button" class="btn btn-primary" id="retrySyncBtn" style="min-height: 36px; padding: 6px 14px; font-size: 14px;">Retry Sync Now</button>
            </div>
            <p class="sync-banner-desc" id="syncBannerDesc">Your answers and marks are saved safely on this device. Checking internet and Google Sheet connection continuously until upload is confirmed.</p>
            <div class="sync-wait-meta" id="syncWaitMeta"></div>
          </div>

          <div class="metric-row">
            <div class="metric-box">
              <div class="metric-label">Earned Score</div>
              <div class="metric-value tabular" id="resOverallMark">0 / 0</div>
            </div>
            <div class="metric-box">
              <div class="metric-label">Correct</div>
              <div class="metric-value tabular" id="resCorrectCount">0</div>
            </div>
            <div class="metric-box">
              <div class="metric-label">Wrong</div>
              <div class="metric-value tabular" id="resIncorrectCount">0</div>
            </div>
            <div class="metric-box">
              <div class="metric-label">Unanswered</div>
              <div class="metric-value tabular" id="resUnansweredCount">0</div>
            </div>
          </div>

          <div class="analysis-panel" id="topicAnalysisSection">
            <h2 class="section-heading" style="margin-bottom: 8px;">Performance Review &amp; Topic Analytics</h2>
            <p class="analysis-summary" id="topicAnalysisSummary"></p>
            <div class="viz-grid">
              <div class="viz-card">
                <span class="viz-title">Overall Score &amp; Outcome Split</span>
                <div class="svg-chart-wrap" id="scoreDonutChart"></div>
              </div>
              <div class="viz-card">
                <span class="viz-title">Per-Question Time &amp; Outcome</span>
                <div class="svg-chart-wrap" id="questionBarSvgChart"></div>
              </div>
            </div>
            <div class="analysis-table-wrap">
              <table class="analysis-table">
                <thead>
                  <tr>
                    <th>Topic</th>
                    <th>Correct / Wrong / Unans.</th>
                    <th>Accuracy</th>
                    <th>Time (Total / Avg)</th>
                  </tr>
                </thead>
                <tbody id="topicAnalysisBody"></tbody>
              </table>
            </div>
          </div>

          <div class="q-review-panel">
            <div class="q-review-top-bar">
              <div>
                <h2 class="section-heading" style="margin-bottom: 4px;">Question-by-Question Review &amp; Explanations</h2>
                <p style="font-size: 13px; color: var(--muted);">Compare your selected choice against the verified answer key.</p>
              </div>
              <div class="q-filter-tabs" id="questionReviewFilterTabs"></div>
            </div>
            <div class="q-review-list" id="questionReviewList"></div>
          </div>

          <div class="action-row">
            <button type="button" class="btn btn-secondary" id="downloadReceiptBtn">Download Receipt (JSON)</button>
            <button type="button" class="btn btn-ghost" id="newStudentBtn">Continue / Re-enter Quiz</button>
          </div>
        </div>

        <aside class="card-flat">
          <h2 class="section-heading">Submission Details</h2>
          <ul class="kv-list" id="resultDetailsList"></ul>
        </aside>
      </div>
    </section>
  </main>

  <!-- Confirm Modal -->
  <div id="confirmModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <div class="modal-panel">
      <h2 class="modal-title" id="modalTitle">Confirm Action</h2>
      <p class="modal-text" id="modalText"></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" id="modalCancelBtn">Cancel</button>
        <button type="button" class="btn btn-primary" id="modalConfirmBtn">Confirm</button>
      </div>
    </div>
  </div>

  <!-- Fullscreen Proctoring Grace Modal -->
  <div id="proctorWarnModal" class="modal-backdrop hidden" role="alertdialog" aria-modal="true" aria-labelledby="proctorWarnTitle" style="z-index: 60;">
    <div class="modal-panel" style="border-color: var(--danger-border);">
      <h2 class="modal-title" id="proctorWarnTitle" style="color: var(--danger);">Fullscreen Exit Warning</h2>
      <p class="modal-text" id="proctorWarnText"></p>
      <div style="margin-bottom: 18px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--danger-soft); border: 1px solid var(--danger-border); display: flex; align-items: center; justify-content: space-between; gap: 12px;">
        <span style="font-size: 13px; font-weight: 600; color: var(--danger);" id="proctorWarnChanceLabel">Chance 1 of 2</span>
        <span class="mono tabular" style="font-size: 22px; font-weight: 700; color: var(--danger);" id="proctorWarnCountdown">8s</span>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-primary" id="proctorReturnFsBtn" style="background: var(--danger);">Return to Fullscreen Now</button>
      </div>
    </div>
  </div>

  <script>
    (function () {
      "use strict";

      /* ----------------------------------------------------------------------
         1. CRYPTOGRAPHIC PRIMITIVES (SHA-256, PBKDF2-SHA256, AES-256-GCM)
            Works 100% offline and on file:// (even when crypto.subtle is absent)
         ---------------------------------------------------------------------- */
      var SHA_K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
      ]);

      function sha256(input) {
        var rotr = function (x, n) { return (x >>> n) | (x << (32 - n)); };
        var msgLen = input.length;
        var bitLen = msgLen * 8;
        var paddedLen = Math.ceil((msgLen + 9) / 64) * 64;
        var padded = new Uint8Array(paddedLen);
        padded.set(input);
        padded[msgLen] = 0x80;
        var view = new DataView(padded.buffer);
        view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
        view.setUint32(paddedLen - 4, bitLen >>> 0, false);

        var h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
        var w = new Uint32Array(64);
        for (var off = 0; off < paddedLen; off += 64) {
          for (var i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
          for (var i2 = 16; i2 < 64; i2++) {
            var s0 = rotr(w[i2 - 15], 7) ^ rotr(w[i2 - 15], 18) ^ (w[i2 - 15] >>> 3);
            var s1 = rotr(w[i2 - 2], 17) ^ rotr(w[i2 - 2], 19) ^ (w[i2 - 2] >>> 10);
            w[i2] = (w[i2 - 16] + s0 + w[i2 - 7] + s1) >>> 0;
          }
          var a0 = h[0], b0 = h[1], c0 = h[2], d0 = h[3], e0 = h[4], f0 = h[5], g0 = h[6], h0 = h[7];
          for (var j = 0; j < 64; j++) {
            var S1 = rotr(e0, 6) ^ rotr(e0, 11) ^ rotr(e0, 25);
            var ch = (e0 & f0) ^ (~e0 & g0);
            var temp1 = (h0 + S1 + ch + SHA_K[j] + w[j]) >>> 0;
            var S0 = rotr(a0, 2) ^ rotr(a0, 13) ^ rotr(a0, 22);
            var maj = (a0 & b0) ^ (a0 & c0) ^ (b0 & c0);
            var temp2 = (S0 + maj) >>> 0;
            h0 = g0; g0 = f0; f0 = e0; e0 = (d0 + temp1) >>> 0;
            d0 = c0; c0 = b0; b0 = a0; a0 = (temp1 + temp2) >>> 0;
          }
          h[0] = (h[0] + a0) >>> 0; h[1] = (h[1] + b0) >>> 0; h[2] = (h[2] + c0) >>> 0; h[3] = (h[3] + d0) >>> 0;
          h[4] = (h[4] + e0) >>> 0; h[5] = (h[5] + f0) >>> 0; h[6] = (h[6] + g0) >>> 0; h[7] = (h[7] + h0) >>> 0;
        }
        var out = new Uint8Array(32);
        var outView = new DataView(out.buffer);
        for (var k0 = 0; k0 < 8; k0++) outView.setUint32(k0 * 4, h[k0], false);
        return out;
      }

      function concatBytes() {
        var total = 0;
        for (var i = 0; i < arguments.length; i++) total += arguments[i].length;
        var out = new Uint8Array(total);
        var off = 0;
        for (var j = 0; j < arguments.length; j++) { out.set(arguments[j], off); off += arguments[j].length; }
        return out;
      }
      function b64ToBytes(b64) {
        var clean = String(b64 || "").replace(/\\s+/g, "");
        var bin = window.atob(clean);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      function utf8(str) { return new TextEncoder().encode(String(str || "")); }
      function decodeUtf8(bytes) { return new TextDecoder().decode(bytes); }

      function hmacSha256(keyBytes, msgBytes) {
        var k = keyBytes.length > 64 ? sha256(keyBytes) : keyBytes;
        var ipad = new Uint8Array(64), opad = new Uint8Array(64);
        for (var i = 0; i < 64; i++) {
          var b = i < k.length ? k[i] : 0;
          ipad[i] = b ^ 0x36;
          opad[i] = b ^ 0x5c;
        }
        return sha256(concatBytes(opad, sha256(concatBytes(ipad, msgBytes))));
      }

      function pbkdf2Sync(pwd, salt, iter, dkLen) {
        var blocks = Math.ceil(dkLen / 32), out = new Uint8Array(blocks * 32), ctr = new Uint8Array(4), cv = new DataView(ctr.buffer);
        for (var b = 1; b <= blocks; b++) {
          cv.setUint32(0, b, false);
          var u = hmacSha256(pwd, concatBytes(salt, ctr)), t = u.slice();
          for (var r = 2; r <= iter; r++) {
            u = hmacSha256(pwd, u);
            for (var j = 0; j < 32; j++) t[j] ^= u[j];
          }
          out.set(t, (b - 1) * 32);
        }
        return out.slice(0, dkLen);
      }

      var _sboxCache = null;
      function getAesSbox() {
        if (_sboxCache) return _sboxCache;
        var sb = new Uint8Array(256), p = 1, q = 1;
        var rotl = function (v, s) { return ((v << s) | (v >>> (8 - s))) & 0xff; };
        sb[0] = 0x63;
        do {
          p = p ^ (p << 1) ^ (p & 0x80 ? 0x1b : 0); p &= 0xff;
          q ^= q << 1; q ^= q << 2; q ^= q << 4; q ^= q & 0x80 ? 0x09 : 0; q &= 0xff;
          sb[p] = (q ^ rotl(q, 1) ^ rotl(q, 2) ^ rotl(q, 3) ^ rotl(q, 4)) ^ 0x63;
        } while (p !== 1);
        _sboxCache = sb;
        return sb;
      }
      function aes256KeyExpand(key32) {
        var sb = getAesSbox(), w = new Uint32Array(60), rc = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40];
        for (var i = 0; i < 8; i++) w[i] = ((key32[4 * i] << 24) | (key32[4 * i + 1] << 16) | (key32[4 * i + 2] << 8) | key32[4 * i + 3]) >>> 0;
        var sub = function (x) { return ((sb[(x >>> 24) & 0xff] << 24) | (sb[(x >>> 16) & 0xff] << 16) | (sb[(x >>> 8) & 0xff] << 8) | sb[x & 0xff]) >>> 0; };
        for (var j = 8; j < 60; j++) {
          var temp = w[j - 1];
          if (j % 8 === 0) temp = (sub(((temp << 8) | (temp >>> 24)) >>> 0) ^ ((rc[(j / 8) - 1] << 24) >>> 0)) >>> 0;
          else if (j % 8 === 4) temp = sub(temp);
          w[j] = (w[j - 8] ^ temp) >>> 0;
        }
        return w;
      }
      function aes256EncryptBlock(blk, rk) {
        var sb = getAesSbox(), s = new Uint8Array(16);
        for (var i = 0; i < 16; i++) s[i] = blk[i];
        var ark = function (rnd) {
          for (var c = 0; c < 4; c++) {
            var w = rk[rnd * 4 + c];
            s[4 * c] ^= (w >>> 24) & 0xff; s[4 * c + 1] ^= (w >>> 16) & 0xff; s[4 * c + 2] ^= (w >>> 8) & 0xff; s[4 * c + 3] ^= w & 0xff;
          }
        };
        var xt = function (a0) { return ((a0 << 1) ^ ((a0 & 0x80) ? 0x1b : 0)) & 0xff; };
        ark(0);
        for (var r = 1; r <= 14; r++) {
          for (var i2 = 0; i2 < 16; i2++) s[i2] = sb[s[i2]];
          var t1 = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t1;
          var t2 = s[2], t3 = s[6]; s[2] = s[10]; s[6] = s[14]; s[10] = t2; s[14] = t3;
          var t4 = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t4;
          if (r < 14) {
            for (var c2 = 0; c2 < 4; c2++) {
              var i0 = 4 * c2, v0 = s[i0], v1 = s[i0 + 1], v2 = s[i0 + 2], v3 = s[i0 + 3], tm = v0 ^ v1 ^ v2 ^ v3;
              s[i0] ^= tm ^ xt(v0 ^ v1); s[i0 + 1] ^= tm ^ xt(v1 ^ v2); s[i0 + 2] ^= tm ^ xt(v2 ^ v3); s[i0 + 3] ^= tm ^ xt(v3 ^ v0);
            }
          }
          ark(r);
        }
        return s;
      }
      function ghashMul(x, y) {
        var z = new Uint8Array(16), v = y.slice();
        for (var i = 0; i < 16; i++) {
          for (var b0 = 7; b0 >= 0; b0--) {
            if ((x[i] >>> b0) & 1) { for (var k0 = 0; k0 < 16; k0++) z[k0] ^= v[k0]; }
            var lsb = v[15] & 1;
            for (var k2 = 15; k2 > 0; k2--) v[k2] = ((v[k2] >>> 1) | ((v[k2 - 1] & 1) << 7)) & 0xff;
            v[0] = (v[0] >>> 1) & 0xff;
            if (lsb) v[0] ^= 0xe1;
          }
        }
        return z;
      }
      function ghash(H, aad, cipher) {
        var y = new Uint8Array(16);
        var proc = function (data) {
          for (var off = 0; off < data.length; off += 16) {
            for (var i = 0; i < 16 && off + i < data.length; i++) y[i] ^= data[off + i];
            y = ghashMul(y, H);
          }
        };
        if (aad.length > 0) proc(aad);
        if (cipher.length > 0) proc(cipher);
        var lb = new Uint8Array(16), lv = new DataView(lb.buffer);
        var ab = aad.length * 8, cb = cipher.length * 8;
        lv.setUint32(0, Math.floor(ab / 0x100000000), false); lv.setUint32(4, ab >>> 0, false);
        lv.setUint32(8, Math.floor(cb / 0x100000000), false); lv.setUint32(12, cb >>> 0, false);
        for (var i = 0; i < 16; i++) y[i] ^= lb[i];
        return ghashMul(y, H);
      }
      function aesGcmDecryptSync(key32, iv12, aad, cipherWithTag) {
        if (cipherWithTag.length < 16) throw new Error("Invalid encrypted data");
        var rk = aes256KeyExpand(key32), H = aes256EncryptBlock(new Uint8Array(16), rk);
        var cipher = cipherWithTag.subarray(0, cipherWithTag.length - 16);
        var tag = cipherWithTag.subarray(cipherWithTag.length - 16);
        var j0 = new Uint8Array(16); j0.set(iv12, 0); j0[15] = 1;
        var s0 = aes256EncryptBlock(j0, rk), gh = ghash(H, aad, cipher), diff = 0;
        for (var i = 0; i < 16; i++) diff |= (gh[i] ^ s0[i]) ^ tag[i];
        if (diff !== 0) throw new Error("Verification failed");
        var plain = new Uint8Array(cipher.length), ctr = j0.slice(), cv = new DataView(ctr.buffer);
        for (var off = 0; off < cipher.length; off += 16) {
          cv.setUint32(12, (cv.getUint32(12, false) + 1) >>> 0, false);
          var stream = aes256EncryptBlock(ctr, rk);
          for (var j = 0; j < 16 && off + j < cipher.length; j++) plain[off + j] = cipher[off + j] ^ stream[j];
        }
        return plain;
      }

      function pbkdf2Bytes(pwdStr, salt, iter, dkLen) {
        var pwd = utf8(pwdStr);
        if (window.crypto && window.crypto.subtle && window.isSecureContext !== false) {
          return window.crypto.subtle.importKey("raw", pwd, { name: "PBKDF2" }, false, ["deriveBits"])
            .then(function (bk) {
              return window.crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: iter }, bk, dkLen * 8);
            })
            .then(function (buf) { return new Uint8Array(buf); })
            .catch(function () { return pbkdf2Sync(pwd, salt, iter, dkLen); });
        }
        return Promise.resolve().then(function () { return pbkdf2Sync(pwd, salt, iter, dkLen); });
      }

      function aesGcmDecryptAsync(key32, iv12, aad, cipherWithTag) {
        if (window.crypto && window.crypto.subtle && window.isSecureContext !== false) {
          return window.crypto.subtle.importKey("raw", key32, { name: "AES-GCM" }, false, ["decrypt"])
            .then(function (ak) {
              return window.crypto.subtle.decrypt({ name: "AES-GCM", iv: iv12, additionalData: aad, tagLength: 128 }, ak, cipherWithTag);
            })
            .then(function (buf) { return new Uint8Array(buf); })
            .catch(function () { return aesGcmDecryptSync(key32, iv12, aad, cipherWithTag); });
        }
        return Promise.resolve().then(function () { return aesGcmDecryptSync(key32, iv12, aad, cipherWithTag); });
      }

      /* ----------------------------------------------------------------------
         2. STAGE 1 / STAGE 2 / STAGE 3 ENVELOPE DECRYPTION
         ---------------------------------------------------------------------- */
      function normalizeYmd(dateStr) {
        var m = String(dateStr || "").trim().match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);
        if (!m) return "";
        return m[1] + "-" + String(Math.min(12, Math.max(1, Number(m[2])))).padStart(2, "0") + "-" + String(Math.min(31, Math.max(1, Number(m[3])))).padStart(2, "0");
      }
      function parseMins(hhmm) {
        var m = String(hhmm || "").trim().match(/^(\\d{1,2}):(\\d{2})$/);
        if (!m) return -1;
        var hh = Number(m[1]), mm = Number(m[2]);
        return (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) ? (hh * 60 + mm) : -1;
      }
      function nowClockInfo() {
        var now = new Date();
        var ds = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
        var hh = now.getHours(), mm = now.getMinutes(), ss = now.getSeconds();
        return {
          dateStr: ds,
          minutes: hh * 60 + mm,
          hhmm: String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0"),
          hhmmss: String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0")
        };
      }
      function isInsideScheduleWindow(startStr, endStr, nowMins, targetDate, nowDate) {
        var nd = normalizeYmd(targetDate);
        if (!nd) return false;
        var sm = parseMins(startStr), em = parseMins(endStr);
        if (sm < 0 || em < 0) return false;
        if (sm <= em) return nowDate === nd && nowMins >= sm && nowMins <= em;
        if (nowDate === nd && nowMins >= sm) return true;
        var p = nd.split("-");
        var nextDt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + 1);
        var nextD = nextDt.getFullYear() + "-" + String(nextDt.getMonth() + 1).padStart(2, "0") + "-" + String(nextDt.getDate()).padStart(2, "0");
        return nowDate === nextD && nowMins <= em;
      }

      function decryptStage1Envelope(rawB64) {
        var packed = b64ToBytes(rawB64);
        if (packed.length < 34) throw new Error("Quiz data block is invalid.");
        for (var p = 0; p < packed.length; p++) packed[p] = packed[p] ^ ((p * 37 + 91) & 0xff);
        var fileSalt = packed.slice(0, 16);
        var slotCount = (packed[16] << 8) | packed[17];
        var tableEnd = 18 + slotCount * 40;
        if (slotCount < 1 || packed.length < tableEnd + 16) throw new Error("Quiz data block is invalid.");
        var clk = nowClockInfo();
        var tokens = [clk.dateStr + "|" + clk.hhmm, "__TIQ_OPEN_ACCESS__"];
        var dataKey = null;
        for (var ct = 0; ct < tokens.length && !dataKey; ct++) {
          var h = sha256(concatBytes(fileSalt, utf8("|" + tokens[ct])));
          for (var r = 1; r < 128; r++) h = sha256(h);
          var slotTag = sha256(concatBytes(h, utf8("|TAG"))).slice(0, 8);
          for (var sIdx = 0; sIdx < slotCount; sIdx++) {
            var off = 18 + sIdx * 40, diff = 0;
            for (var tb = 0; tb < 8; tb++) diff |= packed[off + tb] ^ slotTag[tb];
            if (diff === 0) {
              var cand = new Uint8Array(32);
              for (var kb = 0; kb < 32; kb++) cand[kb] = packed[off + 8 + kb] ^ h[kb];
              var testKey = sha256(concatBytes(utf8("TIQ_DATA_V3|"), fileSalt, cand));
              var mac = packed.slice(tableEnd, tableEnd + 16);
              var cph = packed.slice(tableEnd + 16);
              var expMac = sha256(concatBytes(testKey, fileSalt, cph)).slice(0, 16);
              var md = 0;
              for (var mi = 0; mi < 16; mi++) md |= mac[mi] ^ expMac[mi];
              if (md === 0) { dataKey = testKey; break; }
            }
          }
        }
        if (!dataKey) throw new Error("Quiz locked for current schedule or modified file.");
        var cipherBytes = packed.slice(tableEnd + 16);
        var plainBytes = new Uint8Array(cipherBytes.length);
        var ctrBuf = new Uint8Array(4), ctrView = new DataView(ctrBuf.buffer);
        for (var blk = 0; blk * 32 < cipherBytes.length; blk++) {
          ctrView.setUint32(0, blk, false);
          var stream = sha256(concatBytes(dataKey, ctrBuf));
          for (var j = 0; j < 32 && blk * 32 + j < cipherBytes.length; j++) {
            plainBytes[blk * 32 + j] = cipherBytes[blk * 32 + j] ^ stream[j];
          }
        }
        return JSON.parse(decodeUtf8(plainBytes));
      }

      function haversineMeters(lat1, lon1, lat2, lon2) {
        var R = 6371000, r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
        var a0 = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return 2 * R * Math.atan2(Math.sqrt(a0), Math.sqrt(1 - a0));
      }

      function getGeoGridCandidates(sLat, sLon, sAcc) {
        var step = 0.0005;
        var acc = (typeof sAcc === "number" && isFinite(sAcc) && sAcc >= 0) ? sAcc : 50;
        var tol = acc <= 25 ? 65 : (Math.min(acc, 90) + 42);
        var latSpan = tol / 111320 + step;
        var cosLat = Math.max(0.15, Math.cos(sLat * Math.PI / 180));
        var lonSpan = tol / (111320 * cosLat) + step;
        var minGx = Math.floor((sLat - latSpan) / step), maxGx = Math.ceil((sLat + latSpan) / step);
        var minGy = Math.floor((sLon - lonSpan) / step), maxGy = Math.ceil((sLon + lonSpan) / step);
        var list = [], seen = {};
        for (var gx = minGx; gx <= maxGx; gx++) {
          var cLat = gx * step;
          if (cLat < -90 || cLat > 90) continue;
          for (var gyRaw = minGy; gyRaw <= maxGy; gyRaw++) {
            var cLon = ((((gyRaw * step + 180) % 360) + 360) % 360) - 180;
            var gy = Math.round(cLon / step), k0 = gx + "," + gy;
            if (seen[k0]) continue;
            var dist = haversineMeters(sLat, sLon, cLat, cLon);
            if (dist <= tol) { seen[k0] = true; list.push({ gx: gx, gy: gy, d: dist }); }
          }
        }
        if (list.length === 0) {
          var nLon = ((((sLon + 180) % 360) + 360) % 360) - 180;
          list.push({ gx: Math.round(sLat / step), gy: Math.round(nLon / step), d: 0 });
        }
        list.sort(function (x, y) { return x.d - y.d; });
        return list.slice(0, 24);
      }

      function decryptStage2Envelope(envB64, sLat, sLon, sAcc, gateLookup) {
        if (typeof sAcc === "number" && isFinite(sAcc) && sAcc > 1500) {
          return Promise.reject(new Error("GPS accuracy is too coarse (" + Math.round(sAcc) + "m). Move to an open signal area and retry."));
        }
        var raw = b64ToBytes(envB64);
        if (raw.length >= 45 && raw[0] === 4) {
          var gate = gateLookup || {};
          var scriptUrl = String(gate.scriptUrl || "").trim();
          if (!scriptUrl) return Promise.reject(new Error("Location verification endpoint missing."));
          var gSalt = raw.slice(1, 17), gIv = raw.slice(17, 29), gCipher = raw.slice(29);
          var gAad = concatBytes(utf8("TIQ-GEO-V2|"), gSalt);
          var tCode = String(gate.testCode || "").trim(), tSheet = String(gate.targetSheet || "").trim(), cfgId = String(gate.configFileId || "").trim();
          var accNum = (typeof sAcc === "number" && isFinite(sAcc) && sAcc >= 0) ? Math.round(sAcc) : 50;
          var nonce = randomToken("n");
          var sep = scriptUrl.indexOf("?") === -1 ? "?" : "&";
          return dbGetJson(function (cbName) {
            return scriptUrl + sep + "action=verifyExamLocation&testCode=" + encodeURIComponent(tCode) + "&targetSheet=" + encodeURIComponent(tSheet) + "&lat=" + encodeURIComponent(String(sLat)) + "&lon=" + encodeURIComponent(String(sLon)) + "&acc=" + encodeURIComponent(String(accNum)) + "&nonce=" + encodeURIComponent(nonce) + "&callback=" + encodeURIComponent(cbName) + "&_t=" + Date.now();
          }, 15000).then(function (data) {
            if (data && data.gateVerified) {
              if (!data.allowed) {
                throw new Error(data.error ? String(data.error) : ("Outside quiz zone (" + Math.round(Number(data.distanceMeters) || 0) + "m away, limit " + Math.round(Number(data.radiusMeters) || 200) + "m)."));
              }
              var masked = b64ToBytes(String(data.maskedKey || ""));
              var mask = sha256(utf8("TIQ-NONCE|" + nonce));
              if (masked.length !== 32) throw new Error("Location gate verification failed.");
              var key32 = new Uint8Array(32);
              for (var bi = 0; bi < 32; bi++) key32[bi] = masked[bi] ^ mask[bi];
              return aesGcmDecryptAsync(key32, gIv, gAad, gCipher);
            }
            return dbGetJson(function (cbName2) {
              var u = scriptUrl + sep + "action=getExamConfig&testCode=" + encodeURIComponent(tCode) + "&targetSheet=" + encodeURIComponent(tSheet);
              if (cfgId) u += "&configFileId=" + encodeURIComponent(cfgId);
              return u + "&callback=" + encodeURIComponent(cbName2) + "&_t=" + Date.now();
            }, 15000).then(function (cfgRes) {
              var cfg = cfgRes && cfgRes.config;
              if (!cfg || !isFinite(Number(cfg.geoLatitude)) || !isFinite(Number(cfg.geoLongitude))) throw new Error("Location boundaries not found.");
              var tLat = Number(cfg.geoLatitude), tLon = Number(cfg.geoLongitude);
              var rad = Math.min(300, Math.max(100, Math.round(Number(cfg.geoRadiusMeters) || 200)));
              var dist = haversineMeters(sLat, sLon, tLat, tLon);
              if (dist > rad + Math.min(Math.max(accNum, 0), 150)) {
                throw new Error("Outside quiz zone (" + Math.round(dist) + "m away, limit " + rad + "m).");
              }
              var scopeId = String(cfg.testCode || cfg.subSheetName || tCode || tSheet || "").trim().toUpperCase();
              var key32 = sha256(utf8("TIQ-GEO-KEY-V1|" + scopeId + "|" + tLat.toFixed(6) + "|" + tLon.toFixed(6)));
              return aesGcmDecryptAsync(key32, gIv, gAad, gCipher);
            });
          }).then(function (plain) { return JSON.parse(decodeUtf8(plain)); });
        }
        if (raw.length < 48 || raw[0] !== 2) return Promise.reject(new Error("Invalid location envelope."));
        var geoSalt = raw.slice(1, 17), aesIv = raw.slice(17, 29), cnt = (raw[29] << 8) | raw[30];
        var tblEnd = 31 + cnt * 40;
        var aad = concatBytes(utf8("TIQ-GEO-V1"), geoSalt);
        var cipherWithTag = raw.slice(tblEnd);
        var cells = getGeoGridCandidates(sLat, sLon, sAcc);
        var idx = 0;
        function tryNext() {
          if (idx >= cells.length) return Promise.reject(new Error("Your current location is outside the permitted quiz area."));
          var cell = cells[idx++];
          return pbkdf2Bytes("TIQ_LOC_V1|" + cell.gx + "," + cell.gy, geoSalt, 1000, 40).then(function (derived) {
            var promises = [];
            for (var i = 0; i < cnt; i++) {
              var off = 31 + i * 40, diff = 0;
              for (var t = 0; t < 8; t++) diff |= raw[off + t] ^ derived[t];
              if (diff === 0) {
                var ck = new Uint8Array(32);
                for (var kb = 0; kb < 32; kb++) ck[kb] = raw[off + 8 + kb] ^ derived[8 + kb];
                promises.push(aesGcmDecryptAsync(ck, aesIv, aad, cipherWithTag));
              }
            }
            if (promises.length === 0) return tryNext();
            var pIdx = 0;
            function tryDec() {
              if (pIdx >= promises.length) return tryNext();
              return promises[pIdx++].then(function (p) { return JSON.parse(decodeUtf8(p)); }).catch(tryDec);
            }
            return tryDec();
          });
        }
        return tryNext();
      }

      function decryptStage3Envelope(envB64, rawPasscode) {
        var passcode = String(rawPasscode || "").trim();
        if (!passcode) return Promise.reject(new Error("Enter the quiz passcode."));
        var raw = b64ToBytes(envB64);
        if (raw.length < 45 || raw[0] !== 3) return Promise.reject(new Error("Invalid passcode envelope."));
        var passSalt = raw.slice(1, 17), aesIv = raw.slice(17, 29), cipherWithTag = raw.slice(29);
        var aad = concatBytes(utf8("TIQ-PASS-V1"), passSalt);
        return pbkdf2Bytes("TIQ_PASS_V1|" + passcode, passSalt, 15000, 32).then(function (key32) {
          return aesGcmDecryptAsync(key32, aesIv, aad, cipherWithTag);
        }).then(function (plain) { return JSON.parse(decodeUtf8(plain)); });
      }

      /* ----------------------------------------------------------------------
         3. UTILITIES, BUNDLE NORMALIZATION & LOCAL STORAGE / INDEXEDDB
         ---------------------------------------------------------------------- */
      function sanitizeSeg(v) {
        return String(v || "").trim().replace(/[\\/:?*\\[\\]]/g, "").replace(/\\s+/g, "").replace(/^'+|'+$/g, "");
      }
      function qidNum(qid) {
        var m = String(qid || "").match(/(\\d+)/);
        return m ? Number(m[1]) : 0;
      }
      function escapeHtml(text) {
        return String(text == null ? "" : text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      }
      function formatDuration(sec) {
        var s = Math.max(0, Math.floor(sec || 0));
        return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
      }
      function formatStamp(dateInput) {
        var d0 = dateInput instanceof Date ? dateInput : new Date(dateInput);
        if (isNaN(d0.getTime())) return String(dateInput || "");
        return d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0") + " " +
          String(d0.getHours()).padStart(2, "0") + ":" + String(d0.getMinutes()).padStart(2, "0") + ":" + String(d0.getSeconds()).padStart(2, "0");
      }
      function shuffle(arr) {
        var out = arr.slice();
        for (var i = out.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var t = out[i]; out[i] = out[j]; out[j] = t;
        }
        return out;
      }
      function randomToken(prefix) {
        var chars = "abcdefghijklmnopqrstuvwxyz";
        var out = prefix + "_";
        for (var i = 0; i < 12; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
        return out;
      }
      function generateSubmissionId() {
        var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        var rnd = "";
        for (var i = 0; i < 8; i++) rnd += chars.charAt(Math.floor(Math.random() * chars.length));
        return ("QZ-" + Date.now().toString(36).toUpperCase() + "-" + rnd).slice(0, 64);
      }
      function cleanStudentId(rawId) {
        return String(rawId || "").trim().replace(/\\s*#[0-9A-Za-z_-]+$/, "");
      }
      function detectEnv() {
        var ua = navigator.userAgent || "";
        var browser = "Browser";
        var m;
        if ((m = ua.match(/Edg(?:e|A|iOS)?\\/([\\d.]+)/))) browser = "Edge " + m[1].split(".")[0];
        else if ((m = ua.match(/OPR\\/([\\d.]+)/))) browser = "Opera " + m[1].split(".")[0];
        else if ((m = ua.match(/Firefox\\/([\\d.]+)/))) browser = "Firefox " + m[1].split(".")[0];
        else if ((m = ua.match(/Chrome\\/([\\d.]+)/))) browser = "Chrome " + m[1].split(".")[0];
        else if ((m = ua.match(/Version\\/([\\d.]+).*Safari/))) browser = "Safari " + m[1].split(".")[0];
        var plat = navigator.platform || "";
        var os = /Win/i.test(plat) ? "Windows" : (/Mac/i.test(plat) ? "macOS" : (/Android/i.test(ua) ? "Android" : (/iPhone|iPad|iPod/i.test(ua) ? "iOS" : (plat || "Device"))));
        var res = (window.screen && window.screen.width && window.screen.height) ? (window.screen.width + "x" + window.screen.height) : "";
        return { browserName: browser, deviceName: [os, res].filter(Boolean).join(" • ") };
      }

      function normalizeBundle(raw) {
        var creds = raw.credentials || raw.connection || {};
        var meta = raw.examMeta || raw.exam || {};
        var rawQs = Array.isArray(raw.questions) ? raw.questions : [];
        var questions = rawQs.map(function (q, idx) {
          var qid = String(q.id || ("Q" + String(idx + 1).padStart(2, "0"))).trim().toUpperCase();
          var opts = (Array.isArray(q.options) ? q.options : []).map(function (opt, oIdx) {
            if (opt && typeof opt === "object") {
              return { id: String(opt.id || String.fromCharCode(65 + oIdx)).trim().toUpperCase(), text: String(opt.text || "") };
            }
            var str = String(opt || "");
            var m = str.match(/^([A-Za-z])\\)\\s*(.*)$/);
            return { id: m ? m[1].toUpperCase() : String.fromCharCode(65 + oIdx), text: m ? m[2] : str };
          });
          var correctOpt = String(q.correctOption || "").trim().toUpperCase();
          if (!correctOpt && q.correctAnswer) {
            var t0 = String(q.correctAnswer).trim();
            var matchOpt = opts.find(function (o) { return o.text === t0 || (o.id + ") " + o.text) === t0 || o.id === t0.toUpperCase(); });
            correctOpt = matchOpt ? matchOpt.id : "A";
          }
          return {
            id: qid,
            typeOf: String(q.typeOf || q.topic || q.title || "General").trim(),
            question: String(q.question || q.prompt || ""),
            imageDataUri: String(q.imageDataUri || q.imageUrl || ""),
            imageName: String(q.imageName || ""),
            explanation: String(q.explanation || q.rationale || q.solution || "").trim(),
            marks: Math.max(0, Number(q.marks !== undefined ? q.marks : 1)),
            options: opts,
            correctOption: correctOpt || "A"
          };
        });
        questions.sort(function (x, y) { return qidNum(x.id) - qidNum(y.id); });

        var rqlRaw = Number(meta.randomQuestionLimit);
        var randomQuestionLimit = (isFinite(rqlRaw) && rqlRaw >= 1 && rqlRaw < questions.length) ? Math.floor(rqlRaw) : 0;
        var servedCount = randomQuestionLimit > 0 ? randomQuestionLimit : questions.length;
        var uniformMark = questions.length > 0 ? questions[0].marks : 1;
        var allSameMarks = questions.every(function (q) { return q.marks === uniformMark; });
        var totalMarks = (randomQuestionLimit > 0 && allSameMarks) ? (servedCount * uniformMark) : questions.reduce(function (s, q) { return s + q.marks; }, 0);

        var examName = String(meta.examName || "Live Quiz").trim();
        var examDate = String(meta.examDate || "").trim();
        var slotNo = String(meta.slotNo || "").trim();
        var facultyId = String(meta.facultyId || "").trim();
        var targetBucket = sanitizeSeg(meta.targetSheet || "") || [sanitizeSeg(examName), sanitizeSeg(examDate), sanitizeSeg(slotNo), sanitizeSeg(facultyId)].filter(Boolean).join("_").slice(0, 99);

        var rawAllowed = Array.isArray(raw.allowedStudents) ? raw.allowedStudents : [];
        var allowedStudents = rawAllowed.map(function (s) {
          if (!s || typeof s !== "object") return null;
          var sid = String(s.studentId || s.registerId || s.id || "").trim();
          var mail = String(s.email || s.studentEmail || "").trim().toLowerCase();
          var nm = String(s.name || s.studentName || "").trim();
          if (!sid || !mail) return null;
          return { studentId: sid, email: mail, name: nm, clanName: String(s.clanName || s.clan || "").trim() };
        }).filter(Boolean);

        return {
          credentials: {
            scriptUrl: String(creds.scriptUrl || "").trim(),
            storeGroup: String(creds.spreadsheetName || "").trim(),
            storeId: String(creds.spreadsheetId || "").trim()
          },
          examMeta: {
            testCode: String(meta.testCode || "").trim(),
            examName: examName,
            examDate: examDate,
            slotNo: slotNo,
            facultyId: facultyId,
            targetBucket: targetBucket,
            durationMinutes: Math.max(1, Number(meta.durationMinutes) || 15),
            randomizeQuestions: meta.randomizeQuestions !== false,
            randomQuestionLimit: randomQuestionLimit,
            bankQuestionCount: questions.length,
            allSameMarks: allSameMarks,
            randomizeOptions: meta.randomizeOptions !== false,
            showTopicToStudent: meta.showTopicToStudent !== false,
            timeLockEnabled: meta.timeLockEnabled !== false,
            windowStart: String(meta.windowStart || "00:00").trim(),
            windowEnd: String(meta.windowEnd || "23:59").trim(),
            windowDate: normalizeYmd(meta.windowDate || meta.examDate || "") || examDate,
            totalMarks: totalMarks,
            questionCount: servedCount
          },
          allowedStudents: allowedStudents,
          questions: questions
        };
      }

      function computeQuizKey(bundle) {
        var raw = [bundle.examMeta.targetBucket, bundle.examMeta.testCode, bundle.examMeta.examName, bundle.examMeta.examDate, bundle.examMeta.slotNo, bundle.questions.map(function (q) { return q.id; }).join(",")].join("|");
        var h = 0;
        for (var i = 0; i < raw.length; i++) { h = ((h << 5) - h) + raw.charCodeAt(i); h |= 0; }
        return "TIQ_LQ_" + bundle.examMeta.targetBucket + "_" + Math.abs(h).toString(36);
      }

      /* Dual Persistence: localStorage + IndexedDB */
      var IDB_NAME = "tiq_live_quiz_db_v1";
      var _idb = null;
      function openIdb() {
        if (_idb) return Promise.resolve(_idb);
        if (typeof window.indexedDB === "undefined") return Promise.resolve(null);
        return new Promise(function (resolve) {
          try {
            var req = window.indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = function (ev) {
              var db = ev.target.result;
              if (!db.objectStoreNames.contains("sessions")) db.createObjectStore("sessions", { keyPath: "examKey" });
              if (!db.objectStoreNames.contains("pendingFinals")) db.createObjectStore("pendingFinals", { keyPath: "examKey" });
            };
            req.onsuccess = function (ev) { _idb = ev.target.result; resolve(_idb); };
            req.onerror = function () { resolve(null); };
          } catch (err) { resolve(null); }
        });
      }
      function idbPut(store, key, val) {
        try { window.localStorage.setItem("tiq_lq_" + store + "_" + key, JSON.stringify(val)); } catch (e) {}
        return openIdb().then(function (db) {
          if (!db) return val;
          return new Promise(function (resolve) {
            try {
              var tx = db.transaction(store, "readwrite");
              tx.objectStore(store).put(val);
              tx.oncomplete = function () { resolve(val); };
              tx.onerror = function () { resolve(val); };
            } catch (e) { resolve(val); }
          });
        });
      }
      function idbGet(store, key) {
        return openIdb().then(function (db) {
          if (!db) {
            try { var r = window.localStorage.getItem("tiq_lq_" + store + "_" + key); return r ? JSON.parse(r) : null; } catch (e) { return null; }
          }
          return new Promise(function (resolve) {
            try {
              var tx = db.transaction(store, "readonly");
              var req = tx.objectStore(store).get(key);
              req.onsuccess = function () {
                if (req.result) return resolve(req.result);
                try { var r2 = window.localStorage.getItem("tiq_lq_" + store + "_" + key); resolve(r2 ? JSON.parse(r2) : null); } catch (e2) { resolve(null); }
              };
              req.onerror = function () {
                try { var r3 = window.localStorage.getItem("tiq_lq_" + store + "_" + key); resolve(r3 ? JSON.parse(r3) : null); } catch (e3) { resolve(null); }
              };
            } catch (e) { resolve(null); }
          });
        });
      }
      function idbDelete(store, key) {
        try { window.localStorage.removeItem("tiq_lq_" + store + "_" + key); } catch (e) {}
        return openIdb().then(function (db) {
          if (!db) return;
          return new Promise(function (resolve) {
            try {
              var tx = db.transaction(store, "readwrite");
              tx.objectStore(store).delete(key);
              tx.oncomplete = function () { resolve(); };
              tx.onerror = function () { resolve(); };
            } catch (e) { resolve(); }
          });
        });
      }

      /* ----------------------------------------------------------------------
         4. NETWORK & REAL GOOGLE SHEET DB TRANSPORT (ONLINE + OFFLINE)
         ---------------------------------------------------------------------- */
      function parseJsonpOrJson(rawText) {
        var t = String(rawText || "").trim();
        var m = t.match(/^[A-Za-z_0-9]+\\(([\\s\\S]*)\\);?$/);
        return JSON.parse(m ? m[1] : t);
      }

      function jsonpRequest(url, cbName, timeoutMs) {
        return new Promise(function (resolve, reject) {
          var done = false;
          var scriptEl = document.createElement("script");
          var timer = window.setTimeout(function () {
            if (done) return;
            done = true; cleanup();
            reject(new Error("DB timeout"));
          }, timeoutMs || 10000);
          function cleanup() {
            window.clearTimeout(timer);
            try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
            if (scriptEl && scriptEl.parentNode) scriptEl.parentNode.removeChild(scriptEl);
          }
          window[cbName] = function (data) {
            if (done) return;
            done = true; cleanup();
            resolve(data);
          };
          scriptEl.src = url;
          scriptEl.async = true;
          scriptEl.onerror = function () {
            if (done) return;
            done = true; cleanup();
            reject(new Error("Offline or network blocked"));
          };
          (document.body || document.head).appendChild(scriptEl);
        });
      }

      function dbGetJson(urlBuilder, timeoutMs) {
        var cbName = randomToken("tiqcb");
        var jsonpUrl = urlBuilder(cbName);
        if (typeof window.fetch === "function" && window.location && /^https?:/i.test(window.location.protocol)) {
          var ctrl = typeof AbortController === "function" ? new AbortController() : null;
          var tid = ctrl ? window.setTimeout(function () { ctrl.abort(); }, timeoutMs || 10000) : null;
          return window.fetch(urlBuilder(""), {
            method: "GET",
            mode: "cors",
            credentials: "omit",
            cache: "no-store",
            signal: ctrl ? ctrl.signal : undefined
          }).then(function (resp) {
            if (tid) window.clearTimeout(tid);
            if (!resp.ok) throw new Error("HTTP " + resp.status);
            return resp.text();
          }).then(parseJsonpOrJson).catch(function () {
            if (tid) window.clearTimeout(tid);
            return jsonpRequest(jsonpUrl, cbName, timeoutMs);
          });
        }
        return jsonpRequest(jsonpUrl, cbName, timeoutMs);
      }

      /* Authoritative connectivity + DB probe: never relies solely on navigator.onLine */
      function probeDbStatus(scriptUrl, submissionId, timeoutMs) {
        if (!scriptUrl) return Promise.resolve({ reachable: false, saved: false, error: "No DB URL configured." });
        var sep = scriptUrl.indexOf("?") === -1 ? "?" : "&";
        var sid = submissionId || "__TIQ_PING__";
        return dbGetJson(function (cbName) {
          return scriptUrl + sep + "action=status&submissionId=" + encodeURIComponent(sid) +
            (cbName ? ("&callback=" + encodeURIComponent(cbName)) : "") + "&_t=" + Date.now();
        }, timeoutMs || 6500).then(function (data) {
          if (!data || data.ok === false) {
            return { reachable: false, saved: false, error: (data && data.error) ? String(data.error) : "Invalid DB response" };
          }
          return { reachable: true, saved: Boolean(data.saved), duplicateStudent: Boolean(data.duplicateStudent), error: "" };
        }).catch(function (err) {
          return { reachable: false, saved: false, error: err && err.message ? err.message : "Database unreachable" };
        });
      }

      function submitIframeFormPost(scriptUrl, payloadJson) {
        try {
          var form = document.getElementById("tiqPostForm");
          var input = document.getElementById("tiqPostPayloadInput");
          if (!form || !input) return;
          form.action = scriptUrl;
          input.value = payloadJson;
          form.submit();
        } catch (e) {}
      }

      function postToDb(scriptUrl, payload, timeoutMs) {
        if (!scriptUrl) return Promise.reject(new Error("Missing scriptUrl"));
        var jsonStr = JSON.stringify(payload);
        var bodyStr = "payload=" + encodeURIComponent(jsonStr);
        if (typeof window.fetch === "function") {
          var ctrl = typeof AbortController === "function" ? new AbortController() : null;
          var tid = ctrl ? window.setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000) : null;
          return window.fetch(scriptUrl, {
            method: "POST",
            mode: "no-cors",
            credentials: "omit",
            cache: "no-store",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: bodyStr,
            signal: ctrl ? ctrl.signal : undefined
          }).then(function () {
            if (tid) window.clearTimeout(tid);
            return true;
          }, function (err) {
            if (tid) window.clearTimeout(tid);
            throw err;
          });
        }
        submitIframeFormPost(scriptUrl, jsonStr);
        return Promise.resolve(true);
      }

      /* ----------------------------------------------------------------------
         5. APPLICATION STATE & DOM REFERENCES
         ---------------------------------------------------------------------- */
      var bundle = null;
      var quizKey = "";
      var stage2Shell = null;
      var stage3Shell = null;
      var activeSession = null;
      var activeFinalRecord = null;
      var currentScreen = "locked";
      var modalConfirmCb = null;

      /* Sync engine state */
      var dbReachable = false;
      var lastDbProbeAt = 0;
      var liveSyncInFlight = false;
      var liveNeedsFollowUp = false;
      var liveDirty = false;
      var lastSyncedSeq = 0;
      var lastSyncedStep = 0;
      var lastLiveSyncSentAt = 0;
      var liveSyncTickTimer = null;
      var lastRowResolveAt = 0;
      var rowResolveInFlight = false;

      /* Final wait-for-internet loop state */
      var finalSyncInFlight = false;
      var finalRetryTimer = null;
      var finalRetryAttempts = 0;
      var finalNextRetryAt = 0;
      var finalWaitStartedAt = 0;

      /* Quiz timer & proctoring */
      var quizTimer = null;
      var persistCounter = 0;
      var proctorArmed = false;
      var fsEntered = false;
      var malpracticeFired = false;
      var submittingNow = false;
      var blurTimer = null;
      var violationCount = 0;
      var graceActive = false;
      var graceTimer = null;
      var graceRemaining = 8;
      var graceReason = "";
      var activeReviewFilter = "ALL";

      var elTopExamTitle = document.getElementById("topExamTitle");
      var elTopNetPill = document.getElementById("topNetPill");
      var elTopStatusDot = document.getElementById("topStatusDot");
      var elTopStatusText = document.getElementById("topStatusText");
      var elTopTimer = document.getElementById("topTimer");
      var elTopSubmitBtn = document.getElementById("topSubmitBtn");

      var elScreenLocked = document.getElementById("screenLocked");
      var elLockTitle = document.getElementById("lockTitle");
      var elLockMetaLine = document.getElementById("lockMetaLine");
      var elLockNoticeTitle = document.getElementById("lockNoticeTitle");
      var elLockNoticeBody = document.getElementById("lockNoticeBody");
      var elLockDetailsList = document.getElementById("lockDetailsList");
      var elRecheckTimeBtn = document.getElementById("recheckTimeBtn");

      var elScreenVerify = document.getElementById("screenVerify");
      var elVerifyMetaLine = document.getElementById("verifyMetaLine");
      var elVerifyNoticeBody = document.getElementById("verifyNoticeBody");
      var elVerifyErrorBox = document.getElementById("verifyErrorBox");
      var elVerifyActionBtn = document.getElementById("verifyActionBtn");
      var elVerifyDetailsList = document.getElementById("verifyDetailsList");

      var elScreenPasscode = document.getElementById("screenPasscode");
      var elPasscodeMetaLine = document.getElementById("passcodeMetaLine");
      var elPasscodeNoticeBody = document.getElementById("passcodeNoticeBody");
      var elPasscodeErrorBox = document.getElementById("passcodeErrorBox");
      var elPasscodeForm = document.getElementById("passcodeForm");
      var elPasscodeInput = document.getElementById("passcodeInput");
      var elPasscodeToggleBtn = document.getElementById("passcodeToggleBtn");
      var elPasscodeActionBtn = document.getElementById("passcodeActionBtn");
      var elPasscodeDetailsList = document.getElementById("passcodeDetailsList");

      var elScreenRegister = document.getElementById("screenRegister");
      var elRecoveryContainer = document.getElementById("recoveryContainer");
      var elRegExamTitle = document.getElementById("regExamTitle");
      var elRegMetaLine = document.getElementById("regMetaLine");
      var elRegForm = document.getElementById("registrationForm");
      var elRegError = document.getElementById("regError");
      var elExamSummaryList = document.getElementById("examSummaryList");
      var elStartExamBtn = document.getElementById("startExamBtn");
      var elInputName = document.getElementById("inputStudentName");
      var elInputId = document.getElementById("inputStudentId");
      var elInputEmail = document.getElementById("inputStudentEmail");
      var elInputClan = document.getElementById("inputStudentClan");
      var elClanFieldHint = document.getElementById("clanFieldHint");

      var elScreenExam = document.getElementById("screenExam");
      var elWorkspaceLiveStrip = document.getElementById("workspaceLiveStrip");
      var elWorkspaceLiveText = document.getElementById("workspaceLiveText");
      var elWorkspaceSyncMeta = document.getElementById("workspaceSyncMeta");
      var elQPosLabel = document.getElementById("qPositionLabel");
      var elTopMetaChip = document.getElementById("topMetaChip");
      var elTopStudentChip = document.getElementById("topStudentChip");
      var elTopStudentAvatar = document.getElementById("topStudentAvatar");
      var elTopStudentName = document.getElementById("topStudentName");
      var elTopStudentId = document.getElementById("topStudentId");
      var elExamSubjectLabel = document.getElementById("examSubjectLabel");
      var elExamTitleHeading = document.getElementById("examTitleHeading");
      var elExamMetaLine = document.getElementById("examMetaLine");
      var elProgressCurrent = document.getElementById("progressCurrent");
      var elProgressTotal = document.getElementById("progressTotal");
      var elProgressPct = document.getElementById("progressPct");
      var elProgressFill = document.getElementById("progressFill");
      var elTimerValue = document.getElementById("timerValue");
      var elQIndexCurrent = document.getElementById("qIndexCurrent");
      var elQIndexTotal = document.getElementById("qIndexTotal");
      var elQTypePill = document.getElementById("qTypePill");
      var elNavProgressText = document.getElementById("navProgressText");
      var elQMarksLabel = document.getElementById("qMarksLabel");
      var elQTopicLabel = document.getElementById("qTopicLabel");
      var elQPromptText = document.getElementById("qPromptText");
      var elQImageStage = document.getElementById("qImageStage");
      var elQImagePreview = document.getElementById("qImagePreview");
      var elQOptionsList = document.getElementById("qOptionsList");
      var elPrevBtn = document.getElementById("prevQuestionBtn");
      var elNextBtn = document.getElementById("nextQuestionBtn");
      var elClearBtn = document.getElementById("clearAnswerBtn");
      var elFlagBtn = document.getElementById("flagQuestionBtn");
      var elNavGrid = document.getElementById("questionNavGrid");
      var elLiveCounts = document.getElementById("examLiveCounts");
      var elRailSubmitBtn = document.getElementById("railSubmitBtn");

      var elScreenResults = document.getElementById("screenResults");
      var elResMetaLine = document.getElementById("resMetaLine");
      var elSyncBanner = document.getElementById("syncBanner");
      var elSyncBannerTitle = document.getElementById("syncBannerTitle");
      var elSyncBannerDesc = document.getElementById("syncBannerDesc");
      var elSyncWaitMeta = document.getElementById("syncWaitMeta");
      var elRetrySyncBtn = document.getElementById("retrySyncBtn");
      var elResOverallMark = document.getElementById("resOverallMark");
      var elResCorrect = document.getElementById("resCorrectCount");
      var elResIncorrect = document.getElementById("resIncorrectCount");
      var elResUnanswered = document.getElementById("resUnansweredCount");
      var elResultDetailsList = document.getElementById("resultDetailsList");
      var elDownloadReceiptBtn = document.getElementById("downloadReceiptBtn");
      var elNewStudentBtn = document.getElementById("newStudentBtn");

      var elModal = document.getElementById("confirmModal");
      var elModalTitle = document.getElementById("modalTitle");
      var elModalText = document.getElementById("modalText");
      var elModalCancelBtn = document.getElementById("modalCancelBtn");
      var elModalConfirmBtn = document.getElementById("modalConfirmBtn");

      var elProctorWarnModal = document.getElementById("proctorWarnModal");
      var elProctorWarnText = document.getElementById("proctorWarnText");
      var elProctorWarnChanceLabel = document.getElementById("proctorWarnChanceLabel");
      var elProctorWarnCountdown = document.getElementById("proctorWarnCountdown");
      var elProctorReturnFsBtn = document.getElementById("proctorReturnFsBtn");

      function setHeaderIdentity(student) {
        if (!elTopStudentChip) return;
        var name = student && String(student.name || "").trim();
        var sid = student && String(student.id || "").trim();
        if (!name && !sid) { elTopStudentChip.classList.add("hidden"); return; }
        elTopStudentName.textContent = name || "Student";
        elTopStudentId.textContent = sid || "ID not provided";
        elTopStudentAvatar.textContent = ((name || sid).trim().charAt(0) || "S").toUpperCase();
        elTopStudentChip.classList.remove("hidden");
      }

      function updateWorkspaceChrome() {
        if (!bundle) return;
        var meta = bundle.examMeta || {};
        var examName = String(meta.examName || "Live Quiz");
        if (elTopMetaChip) {
          elTopMetaChip.textContent = [meta.examDate, meta.slotNo, meta.facultyId].filter(Boolean).join("  •  ") || "Assessment Session";
        }
        if (elExamSubjectLabel) elExamSubjectLabel.textContent = String(meta.testCode || "Live Assessment");
        if (elExamTitleHeading) elExamTitleHeading.textContent = examName;
        if (elExamMetaLine) {
          var bits = [];
          if (meta.examDate) bits.push(meta.examDate);
          if (meta.slotNo) bits.push("Slot " + meta.slotNo);
          if (meta.facultyId) bits.push("Faculty " + meta.facultyId);
          if (meta.questionCount) bits.push(meta.questionCount + " questions");
          if (meta.durationMinutes) bits.push(meta.durationMinutes + " minutes");
          elExamMetaLine.textContent = bits.join("   •   ");
        }
        if (elProgressTotal) elProgressTotal.textContent = String(meta.questionCount || (bundle.questions && bundle.questions.length) || 0);
      }

      function updateQuestionProgress(idx, total) {
        var n = Math.max(0, Number(idx) || 0);
        var t = Math.max(0, Number(total) || 0);
        var pct = t > 0 ? Math.round(((n + 1) / t) * 100) : 0;
        if (elProgressCurrent) elProgressCurrent.textContent = String(n + 1);
        if (elProgressTotal) elProgressTotal.textContent = String(t);
        if (elProgressPct) elProgressPct.textContent = pct + "%";
        if (elProgressFill) elProgressFill.style.width = Math.min(100, pct) + "%";
        if (elQIndexCurrent) elQIndexCurrent.textContent = String(n + 1);
        if (elQIndexTotal) elQIndexTotal.textContent = String(t);
      }

      function setScreen(name) {
        currentScreen = name;
        elScreenLocked.classList.toggle("hidden", name !== "locked");
        elScreenVerify.classList.toggle("hidden", name !== "verify");
        elScreenPasscode.classList.toggle("hidden", name !== "passcode");
        elScreenRegister.classList.toggle("hidden", name !== "register");
        elScreenExam.classList.toggle("hidden", name !== "exam");
        elScreenResults.classList.toggle("hidden", name !== "results");
        var inQuiz = name === "exam";
        elTopTimer.classList.toggle("hidden", !inQuiz);
        elTopSubmitBtn.classList.toggle("hidden", !inQuiz);
      }

      function openModal(title, text, confirmLabel, onConfirm) {
        elModalTitle.textContent = title;
        elModalText.textContent = text;
        elModalConfirmBtn.textContent = confirmLabel;
        modalConfirmCb = onConfirm;
        elModal.classList.remove("hidden");
      }
      function closeModal() {
        elModal.classList.add("hidden");
        modalConfirmCb = null;
      }
      elModalCancelBtn.addEventListener("click", closeModal);
      elModalConfirmBtn.addEventListener("click", function () {
        var fn = modalConfirmCb;
        closeModal();
        if (typeof fn === "function") fn();
      });

      function updateTopStatus(mode, text) {
        elTopNetPill.className = "net-pill " + mode;
        elTopStatusDot.className = "status-dot " + mode;
        elTopStatusText.textContent = text;
      }

      function updateWorkspaceStrip(mode, text, metaText) {
        if (!elWorkspaceLiveStrip) return;
        elWorkspaceLiveStrip.className = "live-strip " + mode;
        if (elWorkspaceLiveText) elWorkspaceLiveText.textContent = text;
        if (elWorkspaceSyncMeta) elWorkspaceSyncMeta.textContent = metaText || "Saved Locally";
      }

      /* ----------------------------------------------------------------------
         6. EVALUATION & PAYLOAD BUILDER
         ---------------------------------------------------------------------- */
      function findQuestion(qid) {
        if (!bundle) return null;
        for (var i = 0; i < bundle.questions.length; i++) {
          if (bundle.questions[i].id === qid) return bundle.questions[i];
        }
        return null;
      }

      function buildQuizPayload(sess, isFinalSubmit, actionLabel, bumpSeq) {
        if (!sess || !bundle) return null;
        if (!sess.student || !((sess.student.name && String(sess.student.name).trim()) || (sess.student.email && String(sess.student.email).trim()) || (sess.student.id && String(sess.student.id).trim()))) return null;
        var allBankIds = bundle.questions.map(function (q) { return q.id; }).slice().sort(function (x, y) { return qidNum(x) - qidNum(y); });
        var servedIds = ((sess.questionOrder && sess.questionOrder.length > 0) ? sess.questionOrder : allBankIds).slice().sort(function (x, y) { return qidNum(x) - qidNum(y); });

        var answersMap = {};
        var statusOnlyMap = {};
        var selectedOptionsMap = {};
        var questionTimesMap = {};
        var questionTypesMap = {};
        var questionResultsMap = {};
        var totalMark = 0, maxMarks = 0, correctCount = 0, wrongCount = 0, unansweredCount = 0, totalTimeSeconds = 0;

        servedIds.forEach(function (qid) {
          var q = findQuestion(qid);
          if (!q) return;
          var qMarks = Number(q.marks !== undefined ? q.marks : 1);
          maxMarks += qMarks;
          var sel = (sess.selectedAnswers && sess.selectedAnswers[qid]) || "";
          var status = "Unanswered";
          if (!sel) {
            unansweredCount += 1;
          } else if (sel === q.correctOption) {
            correctCount += 1;
            totalMark += qMarks;
            status = "Correct";
          } else {
            wrongCount += 1;
            status = "Wrong";
          }
          var qt = Math.max(0, Math.round((sess.questionTimes && sess.questionTimes[qid]) || 0));
          totalTimeSeconds += qt;
          var cellText = sel ? (status + " (" + sel + ")") : "Unanswered";
          answersMap[qid] = cellText;
          statusOnlyMap[qid] = status;
          if (sel) selectedOptionsMap[qid] = sel;
          questionTimesMap[qid] = qt;
          questionTypesMap[qid] = q.typeOf || "General";
          questionResultsMap[qid] = { status: status, selectedOption: sel || "", cellText: cellText, timeSeconds: qt, typeOf: q.typeOf || "General" };
        });

        allBankIds.forEach(function (qid) {
          if (answersMap[qid] === undefined) {
            var q = findQuestion(qid);
            var tp = (q && q.typeOf) ? q.typeOf : "General";
            answersMap[qid] = "Not Served";
            statusOnlyMap[qid] = "Not Served";
            questionTimesMap[qid] = 0;
            questionTypesMap[qid] = tp;
            questionResultsMap[qid] = { status: "Not Served", selectedOption: "", cellText: "Not Served", timeSeconds: 0, typeOf: tp };
          }
        });

        var envNow = detectEnv();
        var deviceName = (sess.environment && sess.environment.deviceName) || envNow.deviceName;
        var browserName = (sess.environment && sess.environment.browserName) || envNow.browserName;
        var nowIso = new Date().toISOString();
        if (!sess.startTime) sess.startTime = formatStamp(sess.startedAt || nowIso);

        var nextSeq = Math.max(Date.now(), Number(sess.liveSyncSeq || 0) + 1);
        if (bumpSeq !== false) {
          sess.liveSyncSeq = nextSeq;
          sess.liveStepSeq = (Number(sess.liveStepSeq) || 0) + 1;
        } else {
          nextSeq = Number(sess.liveSyncSeq) || nextSeq;
          if (!sess.liveStepSeq) sess.liveStepSeq = 1;
        }

        if (!sess.submissionId) sess.submissionId = generateSubmissionId();
        var sIdClean = cleanStudentId(sess.student.id);
        sess.student.id = sIdClean;

        var payload = {
          action: isFinalSubmit ? "submitExam" : "liveQuizSync",
          isFinalSubmit: Boolean(isFinalSubmit),
          clientFinalized: Boolean(isFinalSubmit),
          allowUpsertOnResubmit: true,
          upsertByStudent: true,
          liveStatus: isFinalSubmit ? "Submitted" : "In Progress",
          syncSeq: nextSeq,
          liveStepSeq: Number(sess.liveStepSeq || 1),
          sessionMode: "live_quiz",
          targetRowNumber: (sess.dbLocation && Number(sess.dbLocation.rowNumber) >= 2) ? Number(sess.dbLocation.rowNumber) : 0,
          markedRowNumber: (sess.dbLocation && Number(sess.dbLocation.rowNumber) >= 2) ? Number(sess.dbLocation.rowNumber) : 0,
          lastAction: actionLabel || sess.lastAction || (isFinalSubmit ? "final_submit" : "live_sync"),
          currentQuestionId: (sess.questionOrder && sess.questionOrder[sess.currentIndex]) || "",
          testCode: bundle.examMeta.testCode || "",
          submissionId: sess.submissionId,
          spreadsheetName: bundle.credentials.storeGroup,
          spreadsheetId: bundle.credentials.storeId || "",
          targetSheet: bundle.examMeta.targetBucket,
          subSheetName: bundle.examMeta.targetBucket,
          examName: bundle.examMeta.examName,
          examDate: bundle.examMeta.examDate,
          slotNo: bundle.examMeta.slotNo,
          facultyId: bundle.examMeta.facultyId,
          startTime: sess.startTime,
          endTime: isFinalSubmit ? (sess.endTime || formatStamp(nowIso)) : "",
          startedAt: sess.startedAt,
          endedAt: nowIso,
          submittedAt: isFinalSubmit ? nowIso : "",
          laptopName: deviceName,
          deviceName: deviceName,
          browserName: browserName,
          malpractice: Boolean(sess.malpractice),
          malpracticeReason: sess.malpracticeReason || "",
          proctoringStatus: sess.proctoringStatus || (sess.malpractice ? "Malpractice" : "Normal"),
          environment: { deviceName: deviceName, browserName: browserName },
          exam: {
            name: bundle.examMeta.examName,
            date: bundle.examMeta.examDate,
            slotNo: bundle.examMeta.slotNo,
            facultyId: bundle.examMeta.facultyId
          },
          clanName: (sess.student && sess.student.clanName) || "",
          student: {
            name: sess.student.name,
            email: sess.student.email,
            id: sIdClean,
            rawId: sIdClean,
            clanName: (sess.student && sess.student.clanName) || ""
          },
          questionOrder: allBankIds,
          servedQuestionIds: servedIds,
          randomQuestionLimit: bundle.examMeta.randomQuestionLimit || 0,
          answers: answersMap,
          selectedOptions: selectedOptionsMap,
          questionTypes: questionTypesMap,
          questionTimes: questionTimesMap,
          questionResults: questionResultsMap,
          totalMark: totalMark,
          maxMarks: maxMarks,
          timeTaken: totalTimeSeconds,
          rank: ""
        };

        return {
          payload: payload,
          statusOnlyMap: statusOnlyMap,
          servedIds: servedIds,
          questionTimesMap: questionTimesMap,
          totalMark: totalMark,
          maxMarks: maxMarks,
          correctCount: correctCount,
          wrongCount: wrongCount,
          unansweredCount: unansweredCount,
          totalTimeSeconds: totalTimeSeconds,
          deviceName: deviceName,
          browserName: browserName
        };
      }

      /* ----------------------------------------------------------------------
         7. LIVE QUIZ SYNC ENGINE (EVERY 1s + IMMEDIATE ON EVERY ACTION)
            Continuous DB probing when offline -> instant auto-flush when online
         ---------------------------------------------------------------------- */
      function saveLocalSessionSync(sessObj) {
        var targetSess = sessObj || activeSession;
        if (!targetSess || !quizKey) return;
        try {
          var rawJson = JSON.stringify(targetSess);
          window.localStorage.setItem("tiq_lq_last_session_" + quizKey, rawJson);
          if (targetSess.student && targetSess.student.id) {
            window.localStorage.setItem("tiq_lq_last_stu_" + quizKey + "_" + cleanStudentId(targetSess.student.id).toUpperCase(), rawJson);
          }
        } catch (e) {}
      }

      function persistActiveSession() {
        if (!activeSession || !quizKey) return Promise.resolve();
        saveLocalSessionSync(activeSession);
        return idbPut("sessions", quizKey, activeSession);
      }

      function resolveMarkedDbRow(forceNow) {
        if (!activeSession || !bundle || !bundle.credentials.scriptUrl || !navigator.onLine) return;
        if (activeSession.dbLocation && Number(activeSession.dbLocation.rowNumber) >= 2) return;
        if (rowResolveInFlight) return;
        var nowMs = Date.now();
        if (!forceNow && (nowMs - lastRowResolveAt) < 3000) return;
        lastRowResolveAt = nowMs;
        rowResolveInFlight = true;
        var sUrl = bundle.credentials.scriptUrl;
        var sepC = sUrl.indexOf("?") === -1 ? "?" : "&";
        dbGetJson(function (cbName) {
          return sUrl + sepC + "action=checkStudent" +
            "&spreadsheetName=" + encodeURIComponent(bundle.credentials.storeGroup || "") +
            "&spreadsheetId=" + encodeURIComponent(bundle.credentials.storeId || "") +
            "&examName=" + encodeURIComponent(bundle.examMeta.examName || "") +
            "&examDate=" + encodeURIComponent(bundle.examMeta.examDate || "") +
            "&slotNo=" + encodeURIComponent(bundle.examMeta.slotNo || "") +
            "&facultyId=" + encodeURIComponent(bundle.examMeta.facultyId || "") +
            "&targetSheet=" + encodeURIComponent(bundle.examMeta.targetBucket || "") +
            "&subSheetName=" + encodeURIComponent(bundle.examMeta.targetBucket || "") +
            "&studentId=" + encodeURIComponent(cleanStudentId(activeSession.student.id)) +
            "&email=" + encodeURIComponent(activeSession.student.email || "") +
            (cbName ? ("&callback=" + encodeURIComponent(cbName)) : "") + "&_t=" + Date.now();
        }, 4500).then(function (res) {
          rowResolveInFlight = false;
          if (res && Number(res.rowNumber) >= 2 && activeSession) {
            activeSession.dbLocation = {
              spreadsheetId: res.spreadsheetId || bundle.credentials.storeId || "",
              tabName: res.tabName || bundle.examMeta.targetBucket || "",
              rowNumber: Number(res.rowNumber)
            };
            saveLocalSessionSync(activeSession);
          }
        }).catch(function () {
          rowResolveInFlight = false;
        });
      }

      function markQuizDirty(actionLabel) {
        if (!activeSession || activeSession.status !== "in_progress") return;
        activeSession.lastAction = actionLabel || "question_update";
        activeSession.lastUpdatedAt = new Date().toISOString();
        liveDirty = true;
        persistActiveSession();
        triggerLiveSync(actionLabel);
      }

      function triggerLiveSync(actionLabel) {
        if (!activeSession || activeSession.status !== "in_progress" || submittingNow) return;
        if (!bundle || !bundle.credentials.scriptUrl) {
          updateTopStatus("offline", "Offline Mode • Saved Locally");
          updateWorkspaceStrip("offline", "Local Mode (No DB Endpoint) — Answers Saved Locally", "Score Saved Locally");
          return;
        }
        if (liveSyncInFlight) {
          liveNeedsFollowUp = true;
          return;
        }
        if (!navigator.onLine) {
          dbReachable = false;
          lastDbProbeAt = Date.now();
          liveDirty = true;
          updateTopStatus("offline", "Offline — Saved Locally (Connecting to DB...)");
          updateWorkspaceStrip("offline", "No Internet — Quiz continues normally. Will sync when online.", "Saved Locally");
          return;
        }

        var scriptUrl = bundle.credentials.scriptUrl;
        var snap = buildQuizPayload(activeSession, false, actionLabel || activeSession.lastAction || "live_sync", true);
        if (!snap) return;

        liveSyncInFlight = true;
        lastLiveSyncSentAt = Date.now();
        var markedRowLabel = (activeSession.dbLocation && Number(activeSession.dbLocation.rowNumber) >= 2)
          ? ("Row #" + activeSession.dbLocation.rowNumber + " • ")
          : "";
        if (!dbReachable) {
          updateTopStatus("syncing", "Connecting to Google Sheet...");
          updateWorkspaceStrip("syncing", "Connecting to DB (" + snap.totalMark + "/" + snap.maxMarks + ")...", "Step #" + snap.payload.liveStepSeq);
        }

        var probePromise = !dbReachable
          ? probeDbStatus(scriptUrl, "__TIQ_PING__", 4500)
          : Promise.resolve({ reachable: true });

        probePromise.then(function (probeRes) {
          lastDbProbeAt = Date.now();
          if (!probeRes.reachable) {
            dbReachable = false;
            liveDirty = true;
            liveSyncInFlight = false;
            updateTopStatus("offline", "Offline — Saved Locally (Connecting to DB...)");
            updateWorkspaceStrip("offline", "No Internet / DB Offline — Quiz continues normally. Retrying every 2s...", "Queued Score: " + snap.totalMark + "/" + snap.maxMarks);
            return;
          }
          dbReachable = true;
          return postToDb(scriptUrl, snap.payload, 30000).then(function () {
            liveSyncInFlight = false;
            lastSyncedSeq = snap.payload.syncSeq;
            lastSyncedStep = snap.payload.liveStepSeq;
            activeSession.lastSyncedAt = new Date().toISOString();
            saveLocalSessionSync(activeSession);
            if (!activeSession.dbLocation || Number(activeSession.dbLocation.rowNumber) < 2) {
              resolveMarkedDbRow(false);
            }

            if (liveNeedsFollowUp) {
              liveNeedsFollowUp = false;
              liveDirty = true;
              window.setTimeout(function () { triggerLiveSync("follow_up"); }, 200);
              return;
            }
            liveDirty = false;
            var curRowTag = (activeSession.dbLocation && Number(activeSession.dbLocation.rowNumber) >= 2)
              ? ("Row #" + activeSession.dbLocation.rowNumber + " • ")
              : markedRowLabel;
            updateTopStatus("online", "Live DB Synced • Score " + snap.totalMark + "/" + snap.maxMarks);
            updateWorkspaceStrip("online", "Live Updated in Google Sheet (" + formatStamp(new Date()).slice(11) + ")", curRowTag + "Synced Score: " + snap.totalMark + "/" + snap.maxMarks);
          }).catch(function () {
            liveSyncInFlight = false;
            dbReachable = false;
            lastDbProbeAt = Date.now();
            liveDirty = true;
            updateTopStatus("offline", "Connection Interrupted — Saved Locally (Retrying DB...)");
            updateWorkspaceStrip("offline", "DB Upload Interrupted — Answers Saved Locally. Auto-retrying every 2s...", "Pending Score: " + snap.totalMark + "/" + snap.maxMarks);
          });
        });
      }

      function startLiveQuizHeartbeatLoop() {
        stopLiveQuizHeartbeatLoop();
        /* 1-second tick: syncs immediately when answers change, otherwise a slow 15s keepalive carries accumulated question times. Avoids flooding the Apps Script lock with unconditional per-second POSTs. */
        liveSyncTickTimer = window.setInterval(function () {
          if (!activeSession || activeSession.status !== "in_progress" || submittingNow || !bundle || !bundle.credentials.scriptUrl) return;
          if (liveSyncInFlight) return;
          var nowMs = Date.now();
          if (!dbReachable || !navigator.onLine) {
            if (nowMs - lastDbProbeAt >= 2000) {
              triggerLiveSync("reconnect_flush");
            }
          } else if (liveDirty || (nowMs - lastLiveSyncSentAt >= 15000)) {
            triggerLiveSync(liveDirty ? "live_dirty_sync" : "live_periodic_sync");
          }
        }, 1000);
      }

      function stopLiveQuizHeartbeatLoop() {
        if (liveSyncTickTimer) {
          window.clearInterval(liveSyncTickTimer);
          liveSyncTickTimer = null;
        }
      }

      /* ----------------------------------------------------------------------
         8. END-OF-QUIZ "WAIT FOR INTERNET & DATABASE SYNC" LOOP
         ---------------------------------------------------------------------- */
      function renderWaitSyncBanner(state, title, desc, metaHtml) {
        if (!elSyncBanner) return;
        elSyncBanner.className = "sync-banner " + state;
        elSyncBannerTitle.textContent = title;
        elSyncBannerDesc.textContent = desc;
        if (elSyncWaitMeta) elSyncWaitMeta.innerHTML = metaHtml || "";
        if (elRetrySyncBtn) {
          elRetrySyncBtn.classList.toggle("hidden", state === "synced");
          elRetrySyncBtn.disabled = (state === "syncing" || state === "synced");
          elRetrySyncBtn.textContent = state === "syncing" ? "Syncing to DB..." : "Retry Sync Now";
        }
        updateExitControls();
      }

      function stopFinalRetryLoop() {
        if (finalRetryTimer) {
          window.clearInterval(finalRetryTimer);
          finalRetryTimer = null;
        }
      }

      function confirmSavedInDb(scriptUrl, submissionId) {
        var delays = [900, 1600, 2500, 4000, 7000, 12000];
        var idx = 0;
        function step() {
          if (idx >= delays.length) return Promise.resolve({ reachable: dbReachable, saved: false });
          var w = delays[idx++];
          return new Promise(function (r) { window.setTimeout(r, w); }).then(function () {
            return probeDbStatus(scriptUrl, submissionId, 8000).then(function (res) {
              if (res.saved) return { reachable: true, saved: true };
              if (!res.reachable) return { reachable: false, saved: false };
              return step();
            });
          });
        }
        return step();
      }

      function attemptFinalSync(manualTrigger) {
        if (!activeFinalRecord) return Promise.resolve(false);
        if (activeFinalRecord.syncState === "synced") {
          stopFinalRetryLoop();
          renderWaitSyncBanner(
            "synced",
            "Confirmed Synced Live to Google Sheet Database",
            "Your completed quiz answers, clan score, and timestamps are safely recorded in the database.",
            "<span>Submission ID: <strong class='mono'>" + escapeHtml(activeFinalRecord.submissionId) + "</strong></span>" +
              (activeFinalRecord.syncedAt ? ("<span>Confirmed at: <strong>" + escapeHtml(formatStamp(activeFinalRecord.syncedAt)) + "</strong></span>") : "")
          );
          updateTopStatus("online", "Quiz Synced & Confirmed in DB");
          return Promise.resolve(true);
        }

        if (finalSyncInFlight) return Promise.resolve(false);
        var finStu = (activeFinalRecord.payload && activeFinalRecord.payload.student) || null;
        if (!finStu || !((finStu.name && String(finStu.name).trim()) || (finStu.email && String(finStu.email).trim()) || (finStu.id && String(finStu.id).trim()) || (finStu.rawId && String(finStu.rawId).trim()))) {
          stopFinalRetryLoop();
          renderWaitSyncBanner("waiting", "Submission Identity Missing", "This saved result has no student name, email or ID, so it cannot be uploaded to the database. Please re-enter the quiz with your details.", "");
          updateTopStatus("offline", "Saved Locally (Missing Student Identity)");
          return Promise.resolve(false);
        }
        var scriptUrl = (bundle && bundle.credentials.scriptUrl) || activeFinalRecord.scriptUrl || "";
        if (!scriptUrl) {
          renderWaitSyncBanner("waiting", "No Database URL Configured", "Saved locally. Download your JSON receipt for offline verification.", "");
          updateTopStatus("offline", "Saved Locally (No DB URL)");
          return Promise.resolve(false);
        }

        finalSyncInFlight = true;
        finalRetryAttempts += 1;
        if (!finalWaitStartedAt) finalWaitStartedAt = Date.now();
        var waitedSec = Math.round((Date.now() - finalWaitStartedAt) / 1000);

        updateTopStatus("syncing", "Connecting to DB to finalize quiz...");
        renderWaitSyncBanner(
          "syncing",
          manualTrigger ? "Connecting to Internet & Google Sheet Database..." : "Syncing Final Quiz Score to Database...",
          "Checking internet reachability and uploading your final score (" + activeFinalRecord.summary.totalMark + " / " + activeFinalRecord.summary.maxMarks + " marks) to the Google Sheet.",
          "<span>Attempt #" + finalRetryAttempts + "</span><span>Elapsed: " + waitedSec + "s</span>"
        );

        return probeDbStatus(scriptUrl, activeFinalRecord.submissionId, 6000).then(function (pre) {
          if (pre.reachable && pre.saved) {
            return finalizeSyncSuccess();
          }
          if (!pre.reachable) {
            dbReachable = false;
            finalSyncInFlight = false;
            finalNextRetryAt = Date.now() + 2000;
            updateTopStatus("waiting", "Waiting for Internet — Saved Locally");
            renderWaitSyncBanner(
              "waiting",
              "Waiting for Internet & Database Connection — Do Not Close This Page",
              "Internet or Google Sheet DB is currently unreachable. Your quiz answers (" + activeFinalRecord.summary.totalMark + " / " + activeFinalRecord.summary.maxMarks + " marks) are safely stored on this device and will upload automatically the moment internet connects.",
              "<span>Retry Attempt #" + finalRetryAttempts + "</span><span>Waiting: " + waitedSec + "s</span><span id='syncCountdownSpan'>Auto-retrying every 2s...</span>"
            );
            return false;
          }

          dbReachable = true;
          activeFinalRecord.payload.action = "submitExam";
          activeFinalRecord.payload.isFinalSubmit = true;
          activeFinalRecord.payload.clientFinalized = true;
          activeFinalRecord.payload.allowUpsertOnResubmit = true;
          activeFinalRecord.payload.upsertByStudent = true;
          activeFinalRecord.payload.liveStatus = "Submitted";
          activeFinalRecord.payload.syncSeq = Math.max(Date.now(), Number(activeFinalRecord.payload.syncSeq || 0) + 1);

          return postToDb(scriptUrl, activeFinalRecord.payload, 60000).then(function () {
            return confirmSavedInDb(scriptUrl, activeFinalRecord.submissionId);
          }, function () {
            submitIframeFormPost(scriptUrl, JSON.stringify(activeFinalRecord.payload));
            return confirmSavedInDb(scriptUrl, activeFinalRecord.submissionId);
          }).then(function (conf) {
            if (conf.saved) {
              return finalizeSyncSuccess();
            }
            if (conf.reachable) {
              /* Fallback hidden iframe POST once if fetch no-cors didn't commit yet */
              submitIframeFormPost(scriptUrl, JSON.stringify(activeFinalRecord.payload));
              return confirmSavedInDb(scriptUrl, activeFinalRecord.submissionId).then(function (conf2) {
                if (conf2.saved) return finalizeSyncSuccess();
                finalSyncInFlight = false;
                finalNextRetryAt = Date.now() + 2500;
                updateTopStatus("waiting", "Confirming DB Write — Retrying...");
                renderWaitSyncBanner(
                  "waiting",
                  "Waiting for Database Confirmation...",
                  "Connected to server, retrying confirmation of your submission in Google Sheets.",
                  "<span>Retry Attempt #" + finalRetryAttempts + "</span><span>Auto-retrying...</span>"
                );
                return false;
              });
            }
            dbReachable = false;
            finalSyncInFlight = false;
            finalNextRetryAt = Date.now() + 2000;
            updateTopStatus("waiting", "Waiting for Internet — Saved Locally");
            renderWaitSyncBanner(
              "waiting",
              "Waiting for Internet & Database Connection — Do Not Close This Page",
              "Connection dropped before confirmation. Your full quiz answers remain safely stored locally and will auto-upload as soon as internet returns.",
              "<span>Retry Attempt #" + finalRetryAttempts + "</span><span>Waiting: " + waitedSec + "s</span>"
            );
            return false;
          });
        });

        function finalizeSyncSuccess() {
          finalSyncInFlight = false;
          activeFinalRecord.syncState = "synced";
          activeFinalRecord.syncedAt = new Date().toISOString();
          stopFinalRetryLoop();
          idbDelete("pendingFinals", quizKey);
          idbPut("sessions", quizKey, Object.assign({}, activeSession || {}, { status: "submitted", syncedAt: activeFinalRecord.syncedAt }));
          updateTopStatus("online", "Quiz Synced & Confirmed in DB");
          renderWaitSyncBanner(
            "synced",
            "Confirmed Synced Live to Google Sheet Database",
            "Your completed quiz answers, clan name, and score (" + activeFinalRecord.summary.totalMark + " / " + activeFinalRecord.summary.maxMarks + " marks) are confirmed saved in Google Sheets.",
            "<span>Submission ID: <strong class='mono'>" + escapeHtml(activeFinalRecord.submissionId) + "</strong></span><span>Synced: <strong>" + escapeHtml(formatStamp(activeFinalRecord.syncedAt)) + "</strong></span>"
          );
          return true;
        }
      }

      function startWaitForInternetLoop() {
        stopFinalRetryLoop();
        finalWaitStartedAt = Date.now();
        attemptFinalSync(false);
        finalRetryTimer = window.setInterval(function () {
          if (!activeFinalRecord || activeFinalRecord.syncState === "synced") {
            stopFinalRetryLoop();
            return;
          }
          if (!finalSyncInFlight && Date.now() >= finalNextRetryAt) {
            attemptFinalSync(false);
          }
        }, 2000);
      }

      function updateExitControls() {
        if (!elNewStudentBtn) return;
        var unsynced = Boolean(activeFinalRecord && activeFinalRecord.syncState !== "synced");
        elNewStudentBtn.disabled = unsynced;
        elNewStudentBtn.textContent = unsynced ? "Waiting for Internet Sync..." : "Continue / Re-enter Quiz";
        elNewStudentBtn.title = unsynced ? "Wait until internet connects and syncs your quiz to Google Sheets." : "Re-open quiz session to continue or update.";
      }

      /* ----------------------------------------------------------------------
         9. QUIZ ANALYTICS, QUESTION REVIEW & RESULTS VIEW
         ---------------------------------------------------------------------- */
      function computeAnalytics(servedIds, statusOnlyMap, questionTimesMap) {
        var groups = {}, order = [], items = [];
        servedIds.forEach(function (qid) {
          var q = findQuestion(qid);
          var topic = (q && q.typeOf) ? q.typeOf : "General";
          if (!groups[topic]) {
            groups[topic] = { topic: topic, totalQuestions: 0, correctCount: 0, wrongCount: 0, unansweredCount: 0, earnedMarks: 0, maxMarks: 0, totalTimeSeconds: 0 };
            order.push(topic);
          }
          var g = groups[topic];
          var qMarks = Number(q && q.marks !== undefined ? q.marks : 1);
          var rawSt = String(statusOnlyMap[qid] || "Unanswered");
          var st = rawSt.indexOf("Correct") === 0 ? "Correct" : (rawSt.indexOf("Wrong") === 0 ? "Wrong" : "Unanswered");
          var qt = Number(questionTimesMap[qid] || 0);
          g.totalQuestions += 1; g.maxMarks += qMarks; g.totalTimeSeconds += qt;
          if (st === "Correct") { g.correctCount += 1; g.earnedMarks += qMarks; }
          else if (st === "Wrong") g.wrongCount += 1;
          else g.unansweredCount += 1;
          items.push({ id: qid, typeOf: topic, status: st, timeSeconds: qt, marks: qMarks, earnedMarks: st === "Correct" ? qMarks : 0 });
        });
        var topicStats = order.map(function (tp) {
          var g = groups[tp];
          return {
            topic: g.topic, totalQuestions: g.totalQuestions, correctCount: g.correctCount, wrongCount: g.wrongCount,
            unansweredCount: g.unansweredCount, earnedMarks: g.earnedMarks, maxMarks: g.maxMarks,
            totalTimeSeconds: g.totalTimeSeconds,
            avgTimeSeconds: g.totalQuestions > 0 ? Math.round(g.totalTimeSeconds / g.totalQuestions) : 0,
            accuracyPct: g.totalQuestions > 0 ? Math.round((g.correctCount / g.totalQuestions) * 100) : 0
          };
        });
        return { topics: topicStats, items: items };
      }

      function renderDonutSvg(cCnt, wCnt, uCnt, mark, maxM) {
        var total = Math.max(1, cCnt + wCnt + uCnt);
        var pct = Math.round((cCnt / total) * 100);
        var r = 44, cx = 64, cy = 64, circ = 2 * Math.PI * r;
        var cLen = (cCnt / total) * circ, wLen = (wCnt / total) * circ, uLen = Math.max(0, circ - cLen - wLen);
        var segs = "", off = 0;
        if (cLen > 0) { segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#2AAE9E" stroke-width="14" stroke-dasharray="' + cLen.toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>'; off += cLen; }
        if (wLen > 0) { segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#C15C8D" stroke-width="14" stroke-dasharray="' + wLen.toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>'; off += wLen; }
        if (uLen > 0) { segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#89849A" stroke-width="14" stroke-dasharray="' + uLen.toFixed(1) + ' ' + circ.toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>'; }
        return '<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;"><svg width="128" height="128" viewBox="0 0 128 128">' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#EDE5FA" stroke-width="14"/>' + segs +
          '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" font-size="18" font-weight="800" fill="#29213F">' + pct + '%</text>' +
          '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" font-size="10.5" fill="#89849A">Accuracy</text></svg>' +
          '<div style="font-size:13px;line-height:1.7;"><div><strong>Score:</strong> ' + mark + ' / ' + maxM + '</div>' +
          '<div style="color:#177F76;"><strong>Correct:</strong> ' + cCnt + '</div>' +
          '<div style="color:#A94E79;"><strong>Wrong:</strong> ' + wCnt + '</div>' +
          '<div style="color:#89849A;"><strong>Unanswered:</strong> ' + uCnt + '</div></div></div>';
      }

      function renderQuestionBarsSvg(items) {
        if (!items || !items.length) return "";
        var width = 360, height = 165, padL = 32, padR = 12, padT = 18, padB = 34;
        var plotW = width - padL - padR, plotH = height - padT - padB;
        var maxT = Math.max(5, items.reduce(function (m, it) { return Math.max(m, it.timeSeconds || 0); }, 1));
        var slotW = plotW / items.length, barW = Math.min(30, Math.max(10, slotW * 0.52));
        var bars = items.map(function (it, idx) {
          var cx = padL + idx * slotW + slotW / 2;
          var h = Math.max(3, ((it.timeSeconds || 0) / maxT) * plotH);
          var y = padT + plotH - h;
          var col = it.status === "Correct" ? "#2AAE9E" : (it.status === "Wrong" ? "#C15C8D" : "#89849A");
          return '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + col + '"/>' +
            '<text x="' + cx.toFixed(1) + '" y="' + (padT + plotH + 14) + '" text-anchor="middle" font-size="9.5" fill="#89849A">' + escapeHtml(it.id) + '</text>';
        }).join("");
        return '<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" height="auto">' +
          '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (width - padR) + '" y2="' + (padT + plotH) + '" stroke="#E1D2F7"/>' +
          '<text x="' + (padL - 5) + '" y="' + (padT + 6) + '" text-anchor="end" font-size="9.5" fill="#89849A">' + maxT + 's</text>' +
          bars + '</svg>';
      }

      function renderQuestionReview(record, items) {
        var elTabs = document.getElementById("questionReviewFilterTabs");
        var elList = document.getElementById("questionReviewList");
        if (!elTabs || !elList) return;
        var selMap = (record && record.payload && record.payload.selectedOptions) || {};
        var counts = { ALL: items.length, CORRECT: 0, WRONG: 0, UNANSWERED: 0 };
        items.forEach(function (it) {
          if (it.status === "Correct") counts.CORRECT++;
          else if (it.status === "Wrong") counts.WRONG++;
          else counts.UNANSWERED++;
        });
        var tabs = [
          { id: "ALL", label: "All (" + counts.ALL + ")" },
          { id: "CORRECT", label: "Correct (" + counts.CORRECT + ")" },
          { id: "WRONG", label: "Wrong (" + counts.WRONG + ")" },
          { id: "UNANSWERED", label: "Unanswered (" + counts.UNANSWERED + ")" }
        ];
        elTabs.innerHTML = tabs.map(function (t) {
          return '<button type="button" class="q-filter-tab' + (activeReviewFilter === t.id ? " active" : "") + '" data-filter="' + t.id + '">' + escapeHtml(t.label) + "</button>";
        }).join("");
        Array.prototype.slice.call(elTabs.querySelectorAll(".q-filter-tab")).forEach(function (btn) {
          btn.addEventListener("click", function () {
            activeReviewFilter = btn.getAttribute("data-filter") || "ALL";
            renderQuestionReview(record, items);
          });
        });

        var filtered = items.filter(function (it) {
          if (activeReviewFilter === "CORRECT") return it.status === "Correct";
          if (activeReviewFilter === "WRONG") return it.status === "Wrong";
          if (activeReviewFilter === "UNANSWERED") return it.status !== "Correct" && it.status !== "Wrong";
          return true;
        });

        if (filtered.length === 0) {
          elList.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px;">No questions match this filter.</div>';
          return;
        }

        elList.innerHTML = filtered.map(function (item) {
          var q = findQuestion(item.id);
          if (!q) return "";
          var selectedOpt = String(selMap[item.id] || "").trim().toUpperCase();
          var correctOpt = String(q.correctOption || "").trim().toUpperCase();
          var isC = item.status === "Correct", isW = item.status === "Wrong";
          var cls = isC ? "correct" : (isW ? "wrong" : "unanswered");
          var badgeText = isC ? "✓ Correct" : (isW ? "✗ Wrong" : "— Unanswered");
          var imgHtml = (q.imageDataUri && q.imageDataUri.toLowerCase().indexOf("data:image/") === 0)
            ? '<img class="q-review-img" src="' + escapeHtml(q.imageDataUri) + '" alt="Question Figure"/>' : "";
          var optsHtml = (q.options || []).map(function (o) {
            var oid = String(o.id || "").toUpperCase();
            var isKey = oid === correctOpt, isSel = oid === selectedOpt;
            var rCls = "q-opt-row", tag = "";
            if (isKey && isSel) { rCls += " is-correct"; tag = '<span class="q-opt-tag correct-tag">✓ Your Choice &amp; Correct</span>'; }
            else if (isKey) { rCls += " is-correct"; tag = '<span class="q-opt-tag correct-tag">✓ Correct Answer</span>'; }
            else if (isSel) { rCls += " is-student-wrong"; tag = '<span class="q-opt-tag wrong-tag">✗ Your Choice</span>'; }
            return '<div class="' + rCls + '"><div><strong>' + escapeHtml(oid) + ")</strong> " + escapeHtml(o.text) + "</div>" + tag + "</div>";
          }).join("");
          var expHtml = q.explanation ? ('<div class="q-exp-card"><strong>Explanation:</strong> ' + escapeHtml(q.explanation) + "</div>") : "";
          return '<div class="q-review-card ' + cls + '">' +
            '<div class="q-review-head"><span class="q-review-qid">' + escapeHtml(q.id) + '</span>' +
            '<div class="q-review-badges"><span class="q-pill topic">' + escapeHtml(q.typeOf) + '</span>' +
            '<span class="q-pill marks">' + item.earnedMarks + ' / ' + item.marks + ' Marks</span>' +
            '<span class="q-pill time">' + item.timeSeconds + 's</span>' +
            '<span class="q-pill ' + cls + '">' + badgeText + '</span></div></div>' +
            '<div class="q-review-prompt">' + escapeHtml(q.question) + "</div>" + imgHtml +
            '<div class="q-opts-grid">' + optsHtml + "</div>" + expHtml + "</div>";
        }).join("");
      }

      function renderResultsScreen(record) {
        updateWorkspaceChrome();
        setHeaderIdentity(record && record.summary && record.summary.student);
        setScreen("results");
        var s = record.summary;
        elResMetaLine.innerHTML = [bundle.examMeta.examName, bundle.examMeta.examDate, bundle.examMeta.slotNo, "ID: " + record.submissionId]
          .filter(Boolean).map(function (p) { return "<span>" + escapeHtml(p) + "</span>"; }).join('<span class="meta-sep">•</span>');
        elResOverallMark.textContent = s.totalMark + " / " + s.maxMarks;
        elResCorrect.textContent = String(s.correctCount);
        elResIncorrect.textContent = String(s.incorrectCount);
        elResUnanswered.textContent = String(s.unansweredCount);

        var computed = computeAnalytics(record.payload.servedQuestionIds || record.payload.questionOrder, s.statusOnlyMap || {}, record.payload.questionTimes || {});
        var sumEl = document.getElementById("topicAnalysisSummary");
        if (sumEl) {
          var pctAll = s.maxMarks > 0 ? Math.round((s.totalMark / s.maxMarks) * 100) : 0;
          sumEl.textContent = "You scored " + s.totalMark + " out of " + s.maxMarks + " marks (" + pctAll + "%) across " + computed.items.length + " questions in " + formatDuration(s.timeTaken) + ".";
        }
        var donutEl = document.getElementById("scoreDonutChart");
        if (donutEl) donutEl.innerHTML = renderDonutSvg(s.correctCount, s.incorrectCount, s.unansweredCount, s.totalMark, s.maxMarks);
        var barsEl = document.getElementById("questionBarSvgChart");
        if (barsEl) barsEl.innerHTML = renderQuestionBarsSvg(computed.items);
        var tBody = document.getElementById("topicAnalysisBody");
        if (tBody) {
          tBody.innerHTML = computed.topics.map(function (t) {
            return "<tr><td><strong>" + escapeHtml(t.topic) + "</strong></td>" +
              "<td>" + t.correctCount + " / " + t.wrongCount + " / " + t.unansweredCount + "</td>" +
              "<td>" + t.accuracyPct + "%</td>" +
              "<td>" + t.totalTimeSeconds + "s / " + t.avgTimeSeconds + "s</td></tr>";
          }).join("");
        }

        activeReviewFilter = "ALL";
        renderQuestionReview(record, computed.items);

        var rows = [
          ["Student Name", s.student.name],
          ["Student ID", s.student.id],
          ["Clan / Team", s.student.clanName || "—"],
          ["Email", s.student.email],
          ["Earned Score", s.totalMark + " / " + s.maxMarks],
          ["Proctoring", s.proctoringStatus || "Normal"],
          ["Started At", s.startTime || "—"],
          ["Completed At", s.endTime || "—"],
          ["Time Taken", s.timeTaken + " sec"],
          ["Device", s.deviceName || "—"],
          ["Browser", s.browserName || "—"],
          ["Submission ID", record.submissionId]
        ];
        elResultDetailsList.innerHTML = rows.map(function (pair) {
          return '<li class="kv-row"><span class="kv-key">' + escapeHtml(pair[0]) + '</span><span class="kv-val">' + escapeHtml(pair[1]) + "</span></li>";
        }).join("");

        updateExitControls();
      }

      /* ----------------------------------------------------------------------
         10. QUIZ WORKSPACE RENDERING, TIMERS & PROCTORING
         ---------------------------------------------------------------------- */
      function renderQuestionStage() {
        if (!activeSession || !bundle) return;
        var total = activeSession.questionOrder.length;
        var idx = activeSession.currentIndex;
        var qid = activeSession.questionOrder[idx];
        var q = findQuestion(qid);
        if (!q) return;

        elQPosLabel.textContent = "Question " + (idx + 1) + " of " + total;
        updateQuestionProgress(idx, total);
        if (elQTypePill) elQTypePill.textContent = q.typeOf || "General";
        elQMarksLabel.textContent = q.marks + (q.marks === 1 ? " Mark" : " Marks");
        var showTopic = bundle.examMeta.showTopicToStudent !== false;
        if (showTopic && q.typeOf) {
          elQTopicLabel.textContent = q.typeOf;
          elQTopicLabel.classList.remove("hidden");
        } else {
          elQTopicLabel.classList.add("hidden");
        }
        elQPromptText.textContent = q.question;

        if (q.imageDataUri && q.imageDataUri.toLowerCase().indexOf("data:image/") === 0) {
          elQImagePreview.src = q.imageDataUri;
          elQImagePreview.alt = q.imageName || "Question figure";
          elQImageStage.classList.remove("hidden");
        } else {
          elQImagePreview.removeAttribute("src");
          elQImageStage.classList.add("hidden");
        }

        var optOrder = activeSession.optionOrders[qid] || q.options.map(function (o) { return o.id; });
        var selectedOpt = activeSession.selectedAnswers[qid] || "";
        var letters = ["A", "B", "C", "D", "E", "F"];
        elQOptionsList.innerHTML = "";
        optOrder.forEach(function (permId, dispIdx) {
          var optObj = q.options.find(function (o) { return o.id === permId; });
          if (!optObj) return;
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "option-btn" + (selectedOpt === permId ? " selected" : "");
          btn.setAttribute("role", "radio");
          btn.setAttribute("aria-checked", selectedOpt === permId ? "true" : "false");
          btn.innerHTML = '<span class="option-letter">' + escapeHtml(letters[dispIdx] || String(dispIdx + 1)) + '</span>' +
            '<span class="option-text">' + escapeHtml(optObj.text) + "</span>";
          btn.addEventListener("click", function () {
            activeSession.selectedAnswers[qid] = permId;
            renderQuestionStage();
            renderNavigator();
            markQuizDirty("select_option:" + qid + "=" + permId);
          });
          elQOptionsList.appendChild(btn);
        });

        elPrevBtn.disabled = idx === 0;
        elNextBtn.textContent = idx === total - 1 ? "Finish & Submit" : "Next";
        var isFlagged = Boolean(activeSession.flagged[qid]);
        elFlagBtn.textContent = isFlagged ? "Marked (Remove)" : "Mark for Review";
        elFlagBtn.classList.toggle("btn-flag-active", isFlagged);
      }

      function renderNavigator() {
        if (!activeSession) return;
        var total = activeSession.questionOrder.length;
        var ansCount = 0, flagCount = 0;
        elNavGrid.innerHTML = "";
        activeSession.questionOrder.forEach(function (qid, idx) {
          var isA = Boolean(activeSession.selectedAnswers[qid]);
          var isF = Boolean(activeSession.flagged[qid]);
          var isC = idx === activeSession.currentIndex;
          if (isA) ansCount++;
          if (isF) flagCount++;
          var b = document.createElement("button");
          b.type = "button";
          b.className = "nav-num";
          if (isC) b.classList.add("current");
          else if (isF) b.classList.add("flagged");
          else if (isA) b.classList.add("answered");
          b.textContent = String(idx + 1);
          b.addEventListener("click", function () {
            activeSession.currentIndex = idx;
            renderQuestionStage();
            renderNavigator();
            markQuizDirty("nav_q:" + qid);
          });
          elNavGrid.appendChild(b);
        });
        elLiveCounts.innerHTML =
          '<li class="kv-row"><span class="kv-key">Answered</span><span class="kv-val">' + ansCount + ' / ' + total + '</span></li>' +
          '<li class="kv-row"><span class="kv-key">Marked for review</span><span class="kv-val">' + flagCount + '</span></li>' +
          '<li class="kv-row"><span class="kv-key">Not answered</span><span class="kv-val">' + (total - ansCount) + '</span></li>';
        if (elNavProgressText) elNavProgressText.textContent = ansCount + "/" + total + " answered";
      }

      function updateTimerDisplay() {
        if (!activeSession) return;
        elTopTimer.textContent = formatDuration(activeSession.remainingSeconds);
        elTopTimer.classList.toggle("warning", activeSession.remainingSeconds <= 120);
        if (elTimerValue) {
          elTimerValue.textContent = formatDuration(activeSession.remainingSeconds);
          elTimerValue.classList.toggle("warning", activeSession.remainingSeconds <= 120);
        }
      }

      function stopQuizTimer() {
        if (quizTimer) { window.clearInterval(quizTimer); quizTimer = null; }
        stopLiveQuizHeartbeatLoop();
      }

      function startQuizTimer() {
        stopQuizTimer();
        quizTimer = window.setInterval(function () {
          if (!activeSession || activeSession.status !== "in_progress") return;
          var qid = activeSession.questionOrder[activeSession.currentIndex];
          if (qid) activeSession.questionTimes[qid] = (activeSession.questionTimes[qid] || 0) + 1;
          activeSession.remainingSeconds = Math.max(0, activeSession.remainingSeconds - 1);
          activeSession.lastUpdatedAt = new Date().toISOString();
          saveLocalSessionSync(activeSession);
          persistCounter += 1;
          if (persistCounter >= 2) { persistCounter = 0; persistActiveSession(); }
          updateTimerDisplay();
          if (activeSession.remainingSeconds <= 0) {
            finalizeAndSubmitQuiz();
          }
        }, 1000);
        startLiveQuizHeartbeatLoop();
      }

      /* Proctoring (Fullscreen + Tab-switch 2-chance grace, never destroys HTML) */
      function inFullscreen() { return Boolean(document.fullscreenElement || document.webkitFullscreenElement); }
      function enterFullscreen() {
        try {
          var de = document.documentElement;
          var req = de.requestFullscreen ? de.requestFullscreen() : (de.webkitRequestFullscreen ? de.webkitRequestFullscreen() : null);
          if (req && typeof req.then === "function") req.then(function () { fsEntered = true; resolveGraceSuccess(); }).catch(function () {});
        } catch (e) {}
      }
      function exitFullscreen() {
        proctorArmed = false; fsEntered = false; clearGraceState();
        if (blurTimer) { window.clearTimeout(blurTimer); blurTimer = null; }
        try {
          if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
          else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
        } catch (e) {}
      }
      function clearGraceState() {
        graceActive = false; graceRemaining = 8; graceReason = "";
        if (graceTimer) { window.clearInterval(graceTimer); graceTimer = null; }
        if (elProctorWarnModal) elProctorWarnModal.classList.add("hidden");
      }
      function renderGraceModal() {
        if (elProctorWarnChanceLabel) elProctorWarnChanceLabel.textContent = "Chance " + violationCount + " of 2";
        if (elProctorWarnCountdown) elProctorWarnCountdown.textContent = graceRemaining + "s";
        if (elProctorWarnText) elProctorWarnText.textContent = "Proctoring warning (" + graceReason + "). Return to fullscreen within " + graceRemaining + "s or your quiz will be auto-submitted.";
      }
      function resolveGraceSuccess() {
        if (graceActive && inFullscreen() && !document.hidden && document.hasFocus()) { clearGraceState(); fsEntered = true; }
      }
      function handleProctorExit(reason) {
        if (!proctorArmed || malpracticeFired || submittingNow || !activeSession || activeSession.status !== "in_progress") return;
        if (graceActive) return;
        violationCount += 1;
        markQuizDirty("proctor_warning:" + reason);
        if (violationCount > 2) {
          malpracticeFired = true; proctorArmed = false; clearGraceState();
          activeSession.malpractice = true;
          activeSession.malpracticeReason = reason + " (Exceeded 2 warnings)";
          activeSession.proctoringStatus = "Malpractice (" + activeSession.malpracticeReason + ")";
          finalizeAndSubmitQuiz();
          return;
        }
        graceActive = true; graceRemaining = 8; graceReason = reason;
        closeModal(); renderGraceModal();
        if (elProctorWarnModal) elProctorWarnModal.classList.remove("hidden");
        graceTimer = window.setInterval(function () {
          if (!graceActive || !proctorArmed || malpracticeFired || submittingNow || !activeSession || activeSession.status !== "in_progress") { clearGraceState(); return; }
          if (inFullscreen() && !document.hidden && document.hasFocus()) { clearGraceState(); fsEntered = true; return; }
          graceRemaining -= 1;
          if (graceRemaining <= 0) {
            var fr = graceReason || reason;
            clearGraceState();
            malpracticeFired = true; proctorArmed = false;
            activeSession.malpractice = true;
            activeSession.malpracticeReason = fr + " (Grace expired)";
            activeSession.proctoringStatus = "Malpractice (" + activeSession.malpracticeReason + ")";
            finalizeAndSubmitQuiz();
            return;
          }
          renderGraceModal();
        }, 1000);
      }

      function enterQuizWorkspace() {
        malpracticeFired = false;
        submittingNow = false;
        proctorArmed = false;
        violationCount = 0;
        clearGraceState();
        updateWorkspaceChrome();
        setHeaderIdentity(activeSession && activeSession.student);
        setScreen("exam");
        renderQuestionStage();
        renderNavigator();
        updateTimerDisplay();
        startQuizTimer();
        triggerLiveSync(activeSession.lastAction || "join");
        window.setTimeout(function () {
          if (activeSession && activeSession.status === "in_progress" && !submittingNow && !malpracticeFired) {
            if (inFullscreen()) fsEntered = true;
            proctorArmed = true;
          }
        }, 800);
      }

      function promptFinishQuiz() {
        if (!activeSession) return;
        var total = activeSession.questionOrder.length;
        var answered = Object.keys(activeSession.selectedAnswers || {}).length;
        var unans = total - answered;
        var msg = "You have answered " + answered + " of " + total + " questions.";
        if (unans > 0) msg += " " + unans + " question(s) are unanswered.";
        msg += " Your attempted marks and answers will be saved as your final quiz result. Continue?";
        openModal("Finish & Submit Live Quiz?", msg, "Submit Quiz", finalizeAndSubmitQuiz);
      }

      function finalizeAndSubmitQuiz() {
        if (!activeSession || submittingNow) return;
        submittingNow = true;
        closeModal();
        exitFullscreen();
        stopQuizTimer();

        var endedIso = new Date().toISOString();
        activeSession.status = "submitted";
        activeSession.submittedAt = endedIso;
        activeSession.endTime = formatStamp(endedIso);
        if (!activeSession.startTime) activeSession.startTime = formatStamp(activeSession.startedAt || endedIso);

        var snap = buildQuizPayload(activeSession, true, "final_submit", true);
        if (!snap || !snap.payload) { submittingNow = false; return; }
        var record = {
          examKey: quizKey,
          submissionId: snap.payload.submissionId,
          scriptUrl: bundle.credentials.scriptUrl,
          payload: snap.payload,
          summary: {
            student: activeSession.student,
            totalMark: snap.totalMark,
            maxMarks: snap.maxMarks,
            correctCount: snap.correctCount,
            incorrectCount: snap.wrongCount,
            unansweredCount: snap.unansweredCount,
            timeTaken: snap.totalTimeSeconds,
            startTime: activeSession.startTime,
            endTime: activeSession.endTime,
            deviceName: snap.deviceName,
            browserName: snap.browserName,
            proctoringStatus: snap.payload.proctoringStatus,
            statusOnlyMap: snap.statusOnlyMap
          },
          syncState: "waiting",
          createdAt: endedIso,
          syncedAt: null
        };

        activeFinalRecord = record;
        Promise.all([idbPut("sessions", quizKey, activeSession), idbPut("pendingFinals", quizKey, record)]).then(function () {
          submittingNow = false;
          renderResultsScreen(record);
          startWaitForInternetLoop();
        });
      }

      elPrevBtn.addEventListener("click", function () {
        if (!activeSession || activeSession.currentIndex <= 0) return;
        activeSession.currentIndex -= 1;
        renderQuestionStage();
        renderNavigator();
        markQuizDirty("prev_q");
      });
      elNextBtn.addEventListener("click", function () {
        if (!activeSession) return;
        if (activeSession.currentIndex < activeSession.questionOrder.length - 1) {
          activeSession.currentIndex += 1;
          renderQuestionStage();
          renderNavigator();
          markQuizDirty("next_q");
        } else {
          promptFinishQuiz();
        }
      });
      elClearBtn.addEventListener("click", function () {
        if (!activeSession) return;
        var qid = activeSession.questionOrder[activeSession.currentIndex];
        delete activeSession.selectedAnswers[qid];
        renderQuestionStage();
        renderNavigator();
        markQuizDirty("clear_option:" + qid);
      });
      elFlagBtn.addEventListener("click", function () {
        if (!activeSession) return;
        var qid = activeSession.questionOrder[activeSession.currentIndex];
        if (activeSession.flagged[qid]) delete activeSession.flagged[qid];
        else activeSession.flagged[qid] = true;
        persistActiveSession();
        renderQuestionStage();
        renderNavigator();
      });

      elTopSubmitBtn.addEventListener("click", promptFinishQuiz);
      elRailSubmitBtn.addEventListener("click", promptFinishQuiz);
      elRetrySyncBtn.addEventListener("click", function () { attemptFinalSync(true); });

      elDownloadReceiptBtn.addEventListener("click", function () {
        if (!activeFinalRecord) return;
        var blob = new Blob([JSON.stringify(activeFinalRecord.summary, null, 2)], { type: "application/json" });
        var url = URL.createObjectURL(blob);
        var a0 = document.createElement("a");
        a0.href = url;
        a0.download = activeFinalRecord.submissionId + "-quiz-receipt.json";
        document.body.appendChild(a0);
        a0.click();
        document.body.removeChild(a0);
        URL.revokeObjectURL(url);
      });

      elNewStudentBtn.addEventListener("click", function () {
        if (activeFinalRecord && activeFinalRecord.syncState !== "synced") return;
        var clkBtn = nowClockInfo();
        if (bundle && bundle.examMeta.timeLockEnabled !== false && !isInsideScheduleWindow(bundle.examMeta.windowStart, bundle.examMeta.windowEnd, clkBtn.minutes, bundle.examMeta.windowDate, clkBtn.dateStr)) {
          showLockedScreen("Quiz schedule window is closed (" + clkBtn.dateStr + " " + clkBtn.hhmm + ").");
          return;
        }
        stopFinalRetryLoop();
        activeFinalRecord = null;
        if (activeSession) {
          activeSession.status = "in_progress";
          if (!activeSession.remainingSeconds || activeSession.remainingSeconds <= 0) {
            activeSession.remainingSeconds = bundle.examMeta.durationMinutes * 60;
          }
          persistActiveSession().then(function () {
            enterFullscreen();
            enterQuizWorkspace();
          });
        } else {
          setScreen("register");
          renderRegistrationMeta();
        }
      });

      /* ----------------------------------------------------------------------
         11. REGISTRATION, ROSTER & OFFLINE-SAFE ENTRY / RESUME
         ---------------------------------------------------------------------- */
      function findRosterEntry(studentId, email) {
        if (!bundle || !bundle.allowedStudents.length) return null;
        var sid = cleanStudentId(studentId).toUpperCase();
        var sem = String(email || "").trim().toLowerCase();
        for (var i = 0; i < bundle.allowedStudents.length; i++) {
          var s = bundle.allowedStudents[i];
          if (cleanStudentId(s.studentId).toUpperCase() === sid && String(s.email).trim().toLowerCase() === sem) return s;
        }
        return null;
      }

      function resolveCanonicalStudent(sId, email, typedName, rosterEntry) {
        var rEntry = rosterEntry || (bundle && bundle.allowedStudents.length > 0 ? findRosterEntry(sId, email) : null);
        var canonName = (rEntry && rEntry.name && String(rEntry.name).trim()) ? String(rEntry.name).trim() : String(typedName || "").trim();
        var canonId = (rEntry && rEntry.studentId) ? cleanStudentId(rEntry.studentId) : cleanStudentId(sId);
        var canonEmail = (rEntry && rEntry.email) ? String(rEntry.email).trim() : String(email || "").trim();
        return { name: canonName, id: canonId, email: canonEmail, rosterEntry: rEntry };
      }

      function pickFresherSession(sessA, sessB) {
        if (!sessA) return sessB || null;
        if (!sessB) return sessA || null;
        var tA = Date.parse(sessA.lastUpdatedAt || "") || 0;
        var tB = Date.parse(sessB.lastUpdatedAt || "") || 0;
        if (tA !== tB) return tA >= tB ? sessA : sessB;
        var rA = typeof sessA.remainingSeconds === "number" ? sessA.remainingSeconds : 999999;
        var rB = typeof sessB.remainingSeconds === "number" ? sessB.remainingSeconds : 999999;
        return rA <= rB ? sessA : sessB;
      }

      function loadLocalStorageSession(studentId) {
        try {
          if (studentId) {
            var rawStu = window.localStorage.getItem("tiq_lq_last_stu_" + quizKey + "_" + cleanStudentId(studentId).toUpperCase());
            if (rawStu) {
              var parsedStu = JSON.parse(rawStu);
              if (parsedStu && parsedStu.examKey === quizKey) return parsedStu;
            }
          }
          var rawGen = window.localStorage.getItem("tiq_lq_last_session_" + quizKey);
          if (rawGen) {
            var parsedGen = JSON.parse(rawGen);
            if (parsedGen && parsedGen.examKey === quizKey) {
              if (!studentId || (parsedGen.student && cleanStudentId(parsedGen.student.id).toUpperCase() === cleanStudentId(studentId).toUpperCase())) {
                return parsedGen;
              }
            }
          }
        } catch (e) {}
        return null;
      }

      function prefillClanFromRoster() {
        if (!elInputClan || !elInputId || !elInputEmail) return;
        var m = findRosterEntry(elInputId.value, elInputEmail.value);
        if (m && m.clanName && !elInputClan.value.trim()) elInputClan.value = m.clanName;
      }
      elInputId.addEventListener("blur", prefillClanFromRoster);
      elInputEmail.addEventListener("blur", prefillClanFromRoster);

      function renderRegistrationMeta() {
        elTopExamTitle.textContent = bundle.examMeta.examName;
        elRegExamTitle.textContent = bundle.examMeta.examName;
        updateWorkspaceChrome();
        setHeaderIdentity(null);
        elRegMetaLine.innerHTML = [bundle.examMeta.examDate, bundle.examMeta.slotNo, bundle.examMeta.facultyId, bundle.examMeta.questionCount + " Questions", bundle.examMeta.durationMinutes + " min"]
          .filter(Boolean).map(function (p) { return "<span>" + escapeHtml(p) + "</span>"; }).join('<span class="meta-sep">•</span>');

        var rows = [
          ["Quiz Title", bundle.examMeta.examName],
          ["Date", bundle.examMeta.examDate || "—"],
          ["Schedule Slot", bundle.examMeta.slotNo || "—"],
          ["Time Window", bundle.examMeta.timeLockEnabled === false ? "Open Anytime" : (bundle.examMeta.windowDate + " " + bundle.examMeta.windowStart + " - " + bundle.examMeta.windowEnd)],
          ["Questions", bundle.examMeta.randomQuestionLimit > 0 ? (bundle.examMeta.questionCount + " of " + bundle.examMeta.bankQuestionCount + " (Random)") : String(bundle.examMeta.questionCount)],
          ["Total Marks", String(bundle.examMeta.totalMarks)],
          ["Duration", bundle.examMeta.durationMinutes + " minutes"],
          ["Roster", bundle.allowedStudents.length > 0 ? (bundle.allowedStudents.length + " authorized student(s)") : "Open Registration"],
          ["Sync Engine", "Offline-Resilient + 1s Live DB Sync"]
        ];
        elExamSummaryList.innerHTML = rows.map(function (r) {
          return '<li class="kv-row"><span class="kv-key">' + escapeHtml(r[0]) + '</span><span class="kv-val">' + escapeHtml(r[1]) + "</span></li>";
        }).join("");
        if (elClanFieldHint) {
          elClanFieldHint.textContent = bundle.allowedStudents.length > 0
            ? "Roster clan fills automatically when listed; otherwise enter your Clan / Team name."
            : "Enter your Clan / Team Name for the Live Leaderboard.";
        }
      }

      function checkStartupState() {
        Promise.all([idbGet("pendingFinals", quizKey), idbGet("sessions", quizKey)]).then(function (res) {
          var pendingFinal = res[0];
          var idbSess = res[1];
          var lsSess = loadLocalStorageSession("");
          var savedSess = pickFresherSession(idbSess, lsSess);
          var pendingStu = pendingFinal && pendingFinal.payload && pendingFinal.payload.student;
          var pendingHasIdentity = Boolean(pendingStu && ((pendingStu.name && String(pendingStu.name).trim()) || (pendingStu.email && String(pendingStu.email).trim()) || (pendingStu.id && String(pendingStu.id).trim()) || (pendingStu.rawId && String(pendingStu.rawId).trim())));
          if (pendingFinal && pendingFinal.syncState !== "synced" && !pendingHasIdentity) {
            idbDelete("pendingFinals", quizKey);
          }
          if (pendingFinal && pendingFinal.syncState !== "synced" && pendingHasIdentity) {
            activeSession = savedSess || null;
            activeFinalRecord = pendingFinal;
            renderResultsScreen(pendingFinal);
            startWaitForInternetLoop();
            return;
          }
          if (savedSess && savedSess.student) {
            var canonStart = resolveCanonicalStudent(savedSess.student.id, savedSess.student.email, savedSess.student.name, null);
            savedSess.student.name = canonStart.name;
            savedSess.student.id = canonStart.id;
            savedSess.student.email = canonStart.email;
            if (savedSess.student.name) elInputName.value = savedSess.student.name;
            if (savedSess.student.id) elInputId.value = cleanStudentId(savedSess.student.id);
            if (savedSess.student.email) elInputEmail.value = savedSess.student.email;
            if (savedSess.student.clanName) elInputClan.value = savedSess.student.clanName;

            var savedHasIdentity = Boolean((savedSess.student.name && String(savedSess.student.name).trim()) || (savedSess.student.email && String(savedSess.student.email).trim()) || (savedSess.student.id && String(savedSess.student.id).trim()));
            if (savedSess.status === "in_progress" && savedHasIdentity) {
              var clkResume = nowClockInfo();
              if (bundle.examMeta.timeLockEnabled !== false && !isInsideScheduleWindow(bundle.examMeta.windowStart, bundle.examMeta.windowEnd, clkResume.minutes, bundle.examMeta.windowDate, clkResume.dateStr)) {
                showLockedScreen("Quiz schedule window is no longer valid (" + clkResume.dateStr + " " + clkResume.hhmm + ").");
                return;
              }
              activeSession = savedSess;
              if (Array.isArray(activeSession.questionOrder) && activeSession.questionOrder.length > 0) {
                activeSession.currentIndex = Math.min(Math.max(0, Number(activeSession.currentIndex) || 0), activeSession.questionOrder.length - 1);
              }
              if (typeof activeSession.remainingSeconds !== "number" || isNaN(activeSession.remainingSeconds) || activeSession.remainingSeconds <= 0) {
                activeSession.remainingSeconds = bundle.examMeta.durationMinutes * 60;
              }
              activeSession.lastAction = "auto_resume";
              persistActiveSession().then(enterQuizWorkspace);
              return;
            }
            /* Previously submitted & already synced: show recovery card allowing re-entry / resume (only with a valid student identity) */
            if (savedHasIdentity) {
            var ansCnt = Object.keys(savedSess.selectedAnswers || {}).length;
            var totalQ = (savedSess.questionOrder && savedSess.questionOrder.length) || bundle.questions.length;
            elRecoveryContainer.innerHTML =
              '<div class="notice-box info">' +
              '<p class="notice-title">Previous Live Quiz Attempt Found (' + escapeHtml(savedSess.student.name) + ' • ' + escapeHtml(savedSess.student.id) + ')</p>' +
              '<p class="notice-body">Answered ' + ansCnt + ' of ' + totalQ + ' questions. You can continue updating your quiz answers seamlessly.</p>' +
              '<div class="notice-actions"><button type="button" class="btn btn-primary" id="resumePrevQuizBtn">Continue Live Quiz</button></div></div>';
            elRecoveryContainer.classList.remove("hidden");
            var btn = document.getElementById("resumePrevQuizBtn");
            if (btn) {
              btn.addEventListener("click", function () {
                var clkBtn = nowClockInfo();
                if (bundle.examMeta.timeLockEnabled !== false && !isInsideScheduleWindow(bundle.examMeta.windowStart, bundle.examMeta.windowEnd, clkBtn.minutes, bundle.examMeta.windowDate, clkBtn.dateStr)) {
                  showLockedScreen("Quiz schedule window is closed (" + clkBtn.dateStr + " " + clkBtn.hhmm + ").");
                  return;
                }
                enterFullscreen();
                savedSess.status = "in_progress";
                if (!savedSess.remainingSeconds || savedSess.remainingSeconds <= 0) savedSess.remainingSeconds = bundle.examMeta.durationMinutes * 60;
                activeSession = savedSess;
                activeSession.lastAction = "resume";
                persistActiveSession().then(enterQuizWorkspace);
              });
            }
            }
          }
          probeDbStatus(bundle.credentials.scriptUrl, "__TIQ_PING__", 5000).then(function (p) {
            dbReachable = p.reachable;
            lastDbProbeAt = Date.now();
            updateTopStatus(p.reachable ? "online" : "offline", p.reachable ? "Online • Google Sheet DB Connected" : "Offline Mode • Quiz Ready to Start");
          });
        });
      }

      elRegForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        elRegError.classList.add("hidden");
        elRegError.textContent = "";

        var clk = nowClockInfo();
        if (bundle.examMeta.timeLockEnabled !== false && !isInsideScheduleWindow(bundle.examMeta.windowStart, bundle.examMeta.windowEnd, clk.minutes, bundle.examMeta.windowDate, clk.dateStr)) {
          showLockedScreen("Quiz schedule window does not match current browser clock (" + clk.dateStr + " " + clk.hhmm + ").");
          return;
        }

        var name = elInputName.value.trim();
        var sId = cleanStudentId(elInputId.value);
        var email = elInputEmail.value.trim();
        if (!name || !sId || !email) {
          elRegError.textContent = "Please enter Student Name, Student ID, and Email ID.";
          elRegError.classList.remove("hidden");
          return;
        }
        if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
          elRegError.textContent = "Please enter a valid Email ID.";
          elRegError.classList.remove("hidden");
          return;
        }

        var rosterMatch = bundle.allowedStudents.length > 0 ? findRosterEntry(sId, email) : null;
        if (bundle.allowedStudents.length > 0 && !rosterMatch) {
          elRegError.textContent = "Your Student ID and Email ID are not listed in the authorized quiz roster.";
          elRegError.classList.remove("hidden");
          return;
        }

        var canon = resolveCanonicalStudent(sId, email, name, rosterMatch);
        var canonicalName = canon.name;
        sId = canon.id;
        email = canon.email;
        var clanVal = (rosterMatch && rosterMatch.clanName) ? rosterMatch.clanName : (elInputClan ? elInputClan.value.trim().replace(/\\s+/g, " ") : "");
        var envSnap = detectEnv();
        enterFullscreen();

        /* Never block entry on network! Load any local backup for this student and enter immediately */
        idbGet("sessions", quizKey).then(function (idbSess) {
          var idbMatch = (idbSess && idbSess.student && cleanStudentId(idbSess.student.id).toUpperCase() === sId.toUpperCase()) ? idbSess : null;
          var lsMatch = loadLocalStorageSession(sId);
          var localStudentSess = pickFresherSession(idbMatch, lsMatch);

          if (localStudentSess && localStudentSess.student && cleanStudentId(localStudentSess.student.id).toUpperCase() === sId.toUpperCase()) {
            localStudentSess.status = "in_progress";
            localStudentSess.student = { name: canonicalName, id: sId, email: email, clanName: clanVal || (localStudentSess.student && localStudentSess.student.clanName) || "" };
            if (Array.isArray(localStudentSess.questionOrder) && localStudentSess.questionOrder.length > 0) {
              localStudentSess.currentIndex = Math.min(Math.max(0, Number(localStudentSess.currentIndex) || 0), localStudentSess.questionOrder.length - 1);
            }
            if (typeof localStudentSess.remainingSeconds !== "number" || isNaN(localStudentSess.remainingSeconds) || localStudentSess.remainingSeconds <= 0) {
              localStudentSess.remainingSeconds = bundle.examMeta.durationMinutes * 60;
            }
            activeSession = localStudentSess;
            activeSession.lastAction = "resume";
            persistActiveSession().then(enterQuizWorkspace);
            return;
          }

          var buildAndStartFreshSession = function (remoteState) {
            var canonicalIds = bundle.questions.map(function (q) { return q.id; });
            var rql = bundle.examMeta.randomQuestionLimit || 0;
            var pickRand = bundle.examMeta.randomizeQuestions || (rql > 0 && rql < canonicalIds.length);
            var poolOrder = pickRand ? shuffle(canonicalIds) : canonicalIds.slice();
            var displayOrder = (rql > 0 && rql < poolOrder.length) ? poolOrder.slice(0, rql) : poolOrder;
            if (remoteState && remoteState.servedIds && remoteState.servedIds.length > 0) {
              var validRemote = remoteState.servedIds.filter(function (qid) { return Boolean(findQuestion(qid)); });
              if (validRemote.length > 0) displayOrder = validRemote;
            }
            var optionOrders = {};
            var questionTimes = {};
            displayOrder.forEach(function (qid) {
              var q = findQuestion(qid);
              if (q) {
                var oids = q.options.map(function (o) { return o.id; });
                optionOrders[q.id] = bundle.examMeta.randomizeOptions ? shuffle(oids) : oids;
              }
              questionTimes[qid] = 0;
            });

            var restoredAnswers = (remoteState && remoteState.selectedAnswers) ? remoteState.selectedAnswers : {};
            var markedLoc = (remoteState && Number(remoteState.rowNumber) >= 2)
              ? { spreadsheetId: remoteState.spreadsheetId || bundle.credentials.storeId || "", tabName: remoteState.tabName || bundle.examMeta.targetBucket || "", rowNumber: Number(remoteState.rowNumber) }
              : { spreadsheetId: bundle.credentials.storeId || "", tabName: bundle.examMeta.targetBucket || "", rowNumber: 0 };
            var nowIso = new Date().toISOString();
            activeSession = {
              examKey: quizKey,
              submissionId: generateSubmissionId(),
              liveSyncSeq: Date.now(),
              liveStepSeq: 0,
              dbLocation: markedLoc,
              student: { name: canonicalName, id: sId, email: email, clanName: clanVal || "" },
              environment: { deviceName: envSnap.deviceName, browserName: envSnap.browserName },
              status: "in_progress",
              questionOrder: displayOrder,
              optionOrders: optionOrders,
              selectedAnswers: restoredAnswers,
              flagged: {},
              questionTimes: questionTimes,
              currentIndex: 0,
              remainingSeconds: bundle.examMeta.durationMinutes * 60,
              startedAt: nowIso,
              startTime: formatStamp(nowIso),
              submittedAt: null,
              endTime: "",
              lastUpdatedAt: nowIso,
              lastAction: Object.keys(restoredAnswers).length > 0 ? "resume" : "join"
            };

            persistActiveSession().then(enterQuizWorkspace);
          };

          if (!navigator.onLine || !bundle.credentials.scriptUrl || (!dbReachable && lastDbProbeAt > 0 && (Date.now() - lastDbProbeAt) < 15000)) {
            buildAndStartFreshSession(null);
            return;
          }

          elStartExamBtn.disabled = true;
          elStartExamBtn.textContent = "Checking Quiz State...";
          var sepR = bundle.credentials.scriptUrl.indexOf("?") === -1 ? "?" : "&";
          var remoteFetchPromise = dbGetJson(function (cbName) {
            return bundle.credentials.scriptUrl + sepR + "action=getResults&spreadsheetName=" + encodeURIComponent(bundle.credentials.storeGroup || "") +
              "&spreadsheetId=" + encodeURIComponent(bundle.credentials.storeId || "") +
              "&examName=" + encodeURIComponent(bundle.examMeta.examName || "") +
              "&examDate=" + encodeURIComponent(bundle.examMeta.examDate || "") +
              "&slotNo=" + encodeURIComponent(bundle.examMeta.slotNo || "") +
              "&facultyId=" + encodeURIComponent(bundle.examMeta.facultyId || "") +
              "&targetSheet=" + encodeURIComponent(bundle.examMeta.targetBucket || "") +
              "&subSheetName=" + encodeURIComponent(bundle.examMeta.targetBucket || "") +
              (cbName ? ("&callback=" + encodeURIComponent(cbName)) : "") + "&_t=" + Date.now();
          }, 1600);
          var remoteRaceCap = new Promise(function (resolve) {
            window.setTimeout(function () { resolve(null); }, 1800);
          });
          Promise.race([remoteFetchPromise, remoteRaceCap]).then(function (data) {
            elStartExamBtn.disabled = false;
            elStartExamBtn.textContent = "Start / Continue Live Quiz";
            if (!data || !Array.isArray(data.rows)) { buildAndStartFreshSession(null); return; }
            var normId = sId.toUpperCase(), normEm = email.toLowerCase();
            var matched = data.rows.filter(function (r) {
              if (!r) return false;
              var rId = cleanStudentId(r.studentId || r["Student ID"] || "").toUpperCase();
              var rEm = String(r.studentMail || r["Student Mail"] || r.email || "").trim().toLowerCase();
              return (normId && rId === normId) || (normEm && rEm === normEm);
            });
            if (!matched.length) { buildAndStartFreshSession(null); return; }
            var merged = {}, served = {}, markedRow = 0;
            matched.forEach(function (r) {
              if (!markedRow && Number(r.rowNumber) >= 2) markedRow = Number(r.rowNumber);
              var ansObj = (r.answers && typeof r.answers === "object") ? r.answers : {};
              Object.keys(ansObj).forEach(function (k0) {
                var qid = String(k0 || "").trim().toUpperCase();
                var v = String(ansObj[k0] || "").trim();
                if (!v) return;
                if (v.toLowerCase() !== "not served") served[qid] = true;
                var m = v.match(/\\(([A-Za-z0-9_-]+)\\)\\s*$/);
                if (m && m[1]) merged[qid] = m[1].toUpperCase();
                else if (/^[A-Za-z]$/.test(v)) merged[qid] = v.toUpperCase();
              });
            });
            buildAndStartFreshSession({
              selectedAnswers: merged,
              servedIds: Object.keys(served),
              rowNumber: markedRow,
              spreadsheetId: data.spreadsheetId || "",
              tabName: data.tabName || ""
            });
          }).catch(function () {
            elStartExamBtn.disabled = false;
            elStartExamBtn.textContent = "Start / Continue Live Quiz";
            buildAndStartFreshSession(null);
          });
        });
      });

      /* ----------------------------------------------------------------------
         12. UNLOCK FLOW (STAGE 1 -> STAGE 2 -> STAGE 3 -> REGISTRATION)
         ---------------------------------------------------------------------- */
      function activateBundle(rawPayload) {
        bundle = normalizeBundle(rawPayload);
        quizKey = computeQuizKey(bundle);
        stage2Shell = null;
        stage3Shell = null;
        renderRegistrationMeta();
        setScreen("register");
        checkStartupState();
      }

      function showLockedScreen(reason) {
        bundle = null; stage2Shell = null; stage3Shell = null; quizKey = "";
        var clk = nowClockInfo();
        elTopExamTitle.textContent = "Talent IQ Live Quiz";
        updateTopStatus("offline", "Schedule Locked");
        elLockTitle.textContent = "Quiz Window Locked";
        elLockMetaLine.innerHTML = "<span>Device Clock: " + escapeHtml(clk.dateStr + " " + clk.hhmmss) + "</span>";
        elLockNoticeTitle.textContent = "Access Restricted Outside Quiz Schedule";
        elLockNoticeBody.textContent = reason || ("This live quiz package unlocks automatically during its authorized schedule window (current time: " + clk.dateStr + " " + clk.hhmm + ").");
        elLockDetailsList.innerHTML = [
          ["Access Status", "Locked (Schedule Window)"],
          ["Encryption", "Time-Slot Cryptographic Lock"],
          ["Current Device Time", clk.dateStr + " " + clk.hhmmss]
        ].map(function (r) {
          return '<li class="kv-row"><span class="kv-key">' + escapeHtml(r[0]) + '</span><span class="kv-val">' + escapeHtml(r[1]) + "</span></li>";
        }).join("");
        setScreen("locked");
      }

      function showVerifyLocationScreen(shell) {
        var sum = (shell && shell.examSummary) || {};
        elTopExamTitle.textContent = sum.examName || "Live Quiz";
        updateTopStatus("syncing", "Location Verification Required");
        elVerifyMetaLine.innerHTML = [sum.examName, sum.examDate, sum.slotNo].filter(Boolean).map(function (p) { return "<span>" + escapeHtml(p) + "</span>"; }).join('<span class="meta-sep">•</span>');
        elVerifyNoticeBody.textContent = "Allow GPS / Location access to unlock this location-protected live quiz.";
        elVerifyErrorBox.classList.add("hidden");
        elVerifyDetailsList.innerHTML = [
          ["Quiz", sum.examName || "—"],
          ["Date", sum.examDate || "—"],
          ["Slot", sum.slotNo || "—"]
        ].map(function (r) { return '<li class="kv-row"><span class="kv-key">' + escapeHtml(r[0]) + '</span><span class="kv-val">' + escapeHtml(r[1]) + "</span></li>"; }).join("");
        setScreen("verify");
      }

      function showPasscodeScreen(shell) {
        var sum = (shell && shell.examSummary) || {};
        elTopExamTitle.textContent = sum.examName || "Live Quiz";
        updateTopStatus("syncing", "Passcode Required");
        elPasscodeMetaLine.innerHTML = [sum.examName, sum.examDate, sum.slotNo].filter(Boolean).map(function (p) { return "<span>" + escapeHtml(p) + "</span>"; }).join('<span class="meta-sep">•</span>');
        elPasscodeNoticeBody.textContent = "Enter the faculty passcode to decrypt and start the live quiz.";
        elPasscodeErrorBox.classList.add("hidden");
        elPasscodeInput.value = "";
        elPasscodeInput.type = "password";
        elPasscodeToggleBtn.textContent = "Show";
        elPasscodeDetailsList.innerHTML = [
          ["Quiz", sum.examName || "—"],
          ["Date", sum.examDate || "—"],
          ["Slot", sum.slotNo || "—"]
        ].map(function (r) { return '<li class="kv-row"><span class="kv-key">' + escapeHtml(r[0]) + '</span><span class="kv-val">' + escapeHtml(r[1]) + "</span></li>"; }).join("");
        setScreen("passcode");
      }

      elVerifyActionBtn.addEventListener("click", function () {
        if (!stage2Shell || !stage2Shell.stage2Envelope) { boot(); return; }
        elVerifyErrorBox.classList.add("hidden");
        if (!navigator.geolocation) {
          elVerifyErrorBox.textContent = "Geolocation is not supported in this browser.";
          elVerifyErrorBox.classList.remove("hidden");
          return;
        }
        elVerifyActionBtn.disabled = true;
        elVerifyActionBtn.textContent = "Checking Location...";
        navigator.geolocation.getCurrentPosition(function (pos) {
          decryptStage2Envelope(stage2Shell.stage2Envelope, pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, stage2Shell.gateLookup)
            .then(function (dec) {
              elVerifyActionBtn.disabled = false;
              elVerifyActionBtn.textContent = "Enable Location";
              if (dec && dec.stage3Required && dec.stage3Envelope) {
                stage2Shell = null; stage3Shell = dec; showPasscodeScreen(dec); return;
              }
              activateBundle(dec);
            }).catch(function (err) {
              elVerifyActionBtn.disabled = false;
              elVerifyActionBtn.textContent = "Retry Location";
              elVerifyErrorBox.textContent = (err && err.message) ? err.message : "Location check failed.";
              elVerifyErrorBox.classList.remove("hidden");
            });
        }, function (err) {
          elVerifyActionBtn.disabled = false;
          elVerifyActionBtn.textContent = "Retry Location";
          elVerifyErrorBox.textContent = err && err.code === 1 ? "Location permission denied. Allow location access in browser settings and retry." : "Unable to read device GPS coordinates.";
          elVerifyErrorBox.classList.remove("hidden");
        }, { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
      });

      elPasscodeToggleBtn.addEventListener("click", function () {
        var nextShow = elPasscodeInput.type === "password";
        elPasscodeInput.type = nextShow ? "text" : "password";
        elPasscodeToggleBtn.textContent = nextShow ? "Hide" : "Show";
      });

      elPasscodeForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (!stage3Shell || !stage3Shell.stage3Envelope) { boot(); return; }
        elPasscodeErrorBox.classList.add("hidden");
        var code = String(elPasscodeInput.value || "").trim();
        if (!code) {
          elPasscodeErrorBox.textContent = "Please enter the quiz passcode.";
          elPasscodeErrorBox.classList.remove("hidden");
          return;
        }
        elPasscodeActionBtn.disabled = true;
        elPasscodeActionBtn.textContent = "Unlocking...";
        window.setTimeout(function () {
          decryptStage3Envelope(stage3Shell.stage3Envelope, code).then(function (dec) {
            elPasscodeActionBtn.disabled = false;
            elPasscodeActionBtn.textContent = "Unlock Live Quiz";
            activateBundle(dec);
          }).catch(function () {
            elPasscodeActionBtn.disabled = false;
            elPasscodeActionBtn.textContent = "Unlock Live Quiz";
            elPasscodeErrorBox.textContent = "Incorrect passcode. Please check with faculty and try again.";
            elPasscodeErrorBox.classList.remove("hidden");
          });
        }, 16);
      });

      elRecheckTimeBtn.addEventListener("click", boot);

      function boot() {
        var el = document.getElementById("EXAM_MASTER_STRING");
        if (!el || !el.textContent) { showLockedScreen("Quiz package data missing."); return; }
        var stage1;
        try { stage1 = decryptStage1Envelope(el.textContent); } catch (err) { showLockedScreen(err && err.message); return; }
        if (stage1 && stage1.stage2Required && stage1.stage2Envelope) { stage2Shell = stage1; showVerifyLocationScreen(stage1); return; }
        if (stage1 && stage1.stage3Required && stage1.stage3Envelope) { stage3Shell = stage1; showPasscodeScreen(stage1); return; }
        activateBundle(stage1);
      }

      /* ----------------------------------------------------------------------
         13. BROWSER ONLINE / OFFLINE / UNLOAD / PROCTOR EVENTS
         ---------------------------------------------------------------------- */
      window.addEventListener("online", function () {
        lastDbProbeAt = 0;
        if (activeFinalRecord && activeFinalRecord.syncState !== "synced") {
          attemptFinalSync(true);
        } else if (activeSession && activeSession.status === "in_progress") {
          triggerLiveSync("browser_online");
        } else if (bundle && bundle.credentials.scriptUrl) {
          probeDbStatus(bundle.credentials.scriptUrl, "__TIQ_PING__", 5000).then(function (p) {
            dbReachable = p.reachable;
            lastDbProbeAt = Date.now();
            updateTopStatus(p.reachable ? "online" : "offline", p.reachable ? "Online • Google Sheet DB Connected" : "Offline Mode • Quiz Ready to Start");
          });
        }
      });

      window.addEventListener("offline", function () {
        dbReachable = false;
        lastDbProbeAt = Date.now();
        if (activeFinalRecord && activeFinalRecord.syncState !== "synced") {
          updateTopStatus("waiting", "Waiting for Internet — Saved Locally");
          renderWaitSyncBanner("waiting", "Waiting for Internet & Database Connection — Do Not Close This Page", "Connection went offline. Waiting continuously to upload your final quiz score when internet returns.", "<span>Auto-retrying every 2s...</span>");
        } else if (activeSession && activeSession.status === "in_progress") {
          liveDirty = true;
          persistActiveSession();
          updateTopStatus("offline", "Offline — Saved Locally (Connecting to DB...)");
          updateWorkspaceStrip("offline", "Offline Mode Active — Continue answering normally. Auto-syncs when online.", "Saved Locally");
        } else {
          updateTopStatus("offline", "Offline Mode • Quiz Ready to Start");
        }
      });

      window.addEventListener("beforeunload", function (ev) {
        if (activeSession && activeSession.status === "in_progress") {
          persistActiveSession();
          ev.preventDefault();
          ev.returnValue = "";
          return "";
        }
        if (activeFinalRecord && activeFinalRecord.syncState !== "synced") {
          ev.preventDefault();
          ev.returnValue = "";
          return "";
        }
      });

      window.addEventListener("pagehide", function () {
        if (activeSession && activeSession.status === "in_progress") {
          persistActiveSession();
        }
      });

      document.addEventListener("fullscreenchange", function () {
        if (document.fullscreenElement) { fsEntered = true; resolveGraceSuccess(); }
        else if (proctorArmed && fsEntered && !malpracticeFired && !submittingNow) handleProctorExit("Exited Fullscreen");
      });
      document.addEventListener("webkitfullscreenchange", function () {
        if (document.webkitFullscreenElement) { fsEntered = true; resolveGraceSuccess(); }
        else if (proctorArmed && fsEntered && !malpracticeFired && !submittingNow) handleProctorExit("Exited Fullscreen");
      });
      document.addEventListener("visibilitychange", function () {
        if (document.hidden && activeSession && activeSession.status === "in_progress") {
          persistActiveSession();
        }
        if (document.hidden && proctorArmed && !malpracticeFired && !submittingNow) handleProctorExit("Tab Switched or Minimized");
        else if (!document.hidden) resolveGraceSuccess();
      });
      window.addEventListener("blur", function () {
        if (!proctorArmed || malpracticeFired || submittingNow || graceActive) return;
        if (blurTimer) window.clearTimeout(blurTimer);
        blurTimer = window.setTimeout(function () {
          blurTimer = null;
          if (proctorArmed && !malpracticeFired && !submittingNow && !document.hasFocus()) handleProctorExit("Lost Window Focus");
        }, 300);
      });
      window.addEventListener("focus", function () {
        if (blurTimer) { window.clearTimeout(blurTimer); blurTimer = null; }
        resolveGraceSuccess();
      });
      if (elProctorReturnFsBtn) {
        elProctorReturnFsBtn.addEventListener("click", function () {
          enterFullscreen();
          window.setTimeout(resolveGraceSuccess, 150);
        });
      }

      boot();
    })();
  </script>
</body>
</html>`;
}
