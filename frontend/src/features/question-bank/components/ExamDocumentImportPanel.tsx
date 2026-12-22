import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DOCUMENT_IMPORT_RULES,
  EXCEL_CSV_IMPORT_RULES,
  EXCEL_CSV_TEMPLATE_HEADERS,
  downloadDemoQuestionFormatCsv,
  downloadDemoQuestionFormatDocx,
  downloadDemoQuestionFormatExcel,
  downloadDemoQuestionFormatPdf,
  parseQuestionsFromDocument,
  type DocumentQuestionParseResult,
} from '../parsers/documentQuestionParser';
import type { Question, QuestionType } from '../../../types';

export type DocumentImportMode = 'append' | 'replace_unlocked';

interface ExamDocumentImportPanelProps {
  mode: 'create' | 'edit';
  /** In 'create' mode, holds the currently staged questions parsed from the uploaded file. */
  stagedQuestions?: Question[];
  /** Called in 'create' mode when questions are parsed or cleared. */
  onStagedQuestionsChange?: (questions: Question[], result: DocumentQuestionParseResult | null) => void;
  /** Called in 'edit' mode when the user applies parsed questions to the active exam. */
  onApplyToExam?: (
    questions: Question[],
    importMode: DocumentImportMode,
    result: DocumentQuestionParseResult
  ) => void;
  existingQuestionCount?: number;
  lockedQuestionCount?: number;
}

const FORMAT_LABELS: Record<QuestionType, string> = {
  single_choice: 'Single Choice',
  multiple_choice: 'Multiple Choice',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  descriptive: 'Descriptive',
};

const ACCEPTED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.csv', '.txt', '.md'];

function isSupportedDocumentFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export const ExamDocumentImportPanel: React.FC<ExamDocumentImportPanelProps> = ({
  mode,
  stagedQuestions = [],
  onStagedQuestionsChange,
  onApplyToExam,
  existingQuestionCount = 0,
  lockedQuestionCount = 0,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [rulesTab, setRulesTab] = useState<'excel_csv' | 'pdf_docx'>('excel_csv');
  const [importMode, setImportMode] = useState<DocumentImportMode>('append');
  const [lastResult, setLastResult] = useState<DocumentQuestionParseResult | null>(null);
  const [appliedMessage, setAppliedMessage] = useState<string | null>(null);

  const previewQuestions = mode === 'create' ? stagedQuestions : lastResult?.questions ?? [];

  const handleFileSelected = async (file: File | undefined | null) => {
    if (!file) return;
    setParseError(null);
    setAppliedMessage(null);

    if (!isSupportedDocumentFile(file)) {
      setParseError(
        `Unsupported file "${file.name}". Upload an Excel (.xlsx, .xls), CSV (.csv), PDF (.pdf), Word (.docx, .doc), or .txt/.md question file.`
      );
      return;
    }

    setIsParsing(true);
    try {
      const result = await parseQuestionsFromDocument(file);
      setLastResult(result);

      if (result.questions.length === 0) {
        setParseError(
          result.warnings[0] ||
            'No structured questions were detected in this file. Check the Formatting Rules or download the Demo Excel, CSV, PDF, or DOCX template.'
        );
        if (mode === 'create') {
          onStagedQuestionsChange?.([], result);
        }
        return;
      }

      if (mode === 'create') {
        onStagedQuestionsChange?.(result.questions, result);
      }
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Failed to read or parse the uploaded question file.'
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClear = () => {
    setLastResult(null);
    setParseError(null);
    setAppliedMessage(null);
    if (mode === 'create') {
      onStagedQuestionsChange?.([], null);
    }
  };

  const handleApplyEditImport = () => {
    if (!lastResult || lastResult.questions.length === 0 || !onApplyToExam) return;
    onApplyToExam(lastResult.questions, importMode, lastResult);
    setAppliedMessage(
      importMode === 'append'
        ? `Appended ${lastResult.questions.length} question(s) from "${lastResult.fileName}". Review below and click Save & Sync DataBase.`
        : `Replaced unlocked questions with ${lastResult.questions.length} imported question(s) from "${lastResult.fileName}".`
    );
    setLastResult(null);
  };

  const formatBreakdownText = (() => {
    const counts = lastResult?.summary.byType;
    const computed = counts ?? {
      single_choice: previewQuestions.filter((q) => q.type === 'single_choice').length,
      multiple_choice: previewQuestions.filter((q) => q.type === 'multiple_choice').length,
      true_false: previewQuestions.filter((q) => q.type === 'true_false').length,
      short_answer: previewQuestions.filter((q) => q.type === 'short_answer').length,
      descriptive: previewQuestions.filter((q) => q.type === 'descriptive').length,
    };
    const parts = (Object.keys(FORMAT_LABELS) as QuestionType[])
      .filter((t) => computed[t] > 0)
      .map((t) => `${FORMAT_LABELS[t]}: ${computed[t]}`);
    return parts.join(' · ');
  })();

  const totalPreviewMarks =
    lastResult?.summary.totalMarks ??
    previewQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const totalPreviewImages =
    lastResult?.summary.imagesAttached ??
    previewQuestions.filter((q) => Boolean(q.imageUrl)).length;

  return (
    <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3.5">
      {/* Header & Demo Downloads + Rules Toggle */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#0071E3] shrink-0" />
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              Import Questions from Excel / CSV / PDF / DOCX
            </h3>
          </div>
          <p className="text-[11px] text-[#6E6E73]">
            Upload faculty spreadsheets (<span className="font-mono">.xlsx</span>,{' '}
            <span className="font-mono">.xls</span>, <span className="font-mono">.csv</span>) or
            documents (<span className="font-mono">.pdf</span>,{' '}
            <span className="font-mono">.docx</span>, <span className="font-mono">.doc</span>) to
            auto-extract all 5 question formats, marks, answer keys, rubrics, and explanations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => downloadDemoQuestionFormatExcel()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#248A3D]/30 bg-[#EBF9EE] px-2.5 py-1.5 text-[11px] font-semibold text-[#1E6F31] hover:bg-[#DCF4E1] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#248A3D]" />
            Demo Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => downloadDemoQuestionFormatCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#248A3D]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1E6F31] hover:bg-[#EBF9EE] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#248A3D]" />
            Demo CSV
          </button>
          <button
            type="button"
            onClick={() => downloadDemoQuestionFormatPdf()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#0071E3]" />
            Demo PDF
          </button>
          <button
            type="button"
            onClick={() => {
              void downloadDemoQuestionFormatDocx();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.1] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#0071E3]" />
            Demo DOCX
          </button>
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.07] px-2.5 py-1.5 text-[11px] font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Formatting Rules
            {showRules ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Collapsible Formatting Rules Reference */}
      {showRules && (
        <div className="rounded-xl border border-black/[0.08] bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRulesTab('excel_csv')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  rulesTab === 'excel_csv'
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBF0]'
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Excel &amp; CSV Column Rules
              </button>
              <button
                type="button"
                onClick={() => setRulesTab('pdf_docx')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  rulesTab === 'pdf_docx'
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBF0]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                PDF &amp; Word (DOCX / DOC) Rules
              </button>
            </div>
            <span className="text-[11px] text-[#6E6E73]">
              {rulesTab === 'excel_csv'
                ? 'Download Demo Excel (.xlsx) or Demo CSV above for a ready-to-fill faculty template'
                : 'Download Demo PDF or Demo DOCX above for a ready-to-edit document template'}
            </span>
          </div>

          {rulesTab === 'excel_csv' && (
            <div className="rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.04] px-3 py-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#1D1D1F]">
                  Standard Excel / CSV Column Headers (Row 1)
                </span>
                <span className="text-[10px] text-[#6E6E73]">
                  One question per row · Includes a second &quot;Formatting_Rules&quot; sheet inside Demo Excel
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {EXCEL_CSV_TEMPLATE_HEADERS.map((colName) => {
                  const isReq = colName === 'Question Prompt' || colName === 'Correct Answer';
                  return (
                    <span
                      key={colName}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        isReq
                          ? 'border-[#0071E3]/30 bg-white text-[#0071E3]'
                          : 'border-black/[0.08] bg-white text-[#1D1D1F]'
                      }`}
                    >
                      {colName}
                      {isReq && (
                        <span className="text-[9px] font-sans font-bold uppercase text-[#248A3D]">
                          *
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(rulesTab === 'excel_csv' ? EXCEL_CSV_IMPORT_RULES : DOCUMENT_IMPORT_RULES).map(
              (rule) => (
                <div
                  key={rule.tag}
                  className="rounded-xl border border-black/[0.06] bg-[#FBFBFD] px-3 py-2 space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#1D1D1F]">{rule.label}</span>
                    <span className="font-mono text-[10px] font-semibold text-[#0071E3]">
                      {rule.tag}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6E6E73] leading-snug">{rule.syntax}</p>
                  <p
                    className="font-mono text-[10px] text-[#1D1D1F]/80 truncate"
                    title={rule.example}
                  >
                    {rule.example}
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Drag & Drop + File Browser Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
          const droppedFile = e.dataTransfer.files?.[0];
          void handleFileSelected(droppedFile);
        }}
        className={`rounded-xl border border-dashed px-4 py-5 text-center transition-colors ${
          isDragging
            ? 'border-[#0071E3] bg-[#0071E3]/[0.06]'
            : 'border-black/[0.16] bg-white hover:border-[#0071E3]/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.doc,.xlsx,.xls,.csv,.txt,.md"
          className="hidden"
          onChange={(e) => {
            void handleFileSelected(e.target.files?.[0]);
          }}
        />

        {isParsing ? (
          <div className="flex flex-col items-center justify-center gap-2 py-1">
            <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
            <p className="text-xs font-semibold text-[#1D1D1F]">
              Extracting questions, answer keys, explanations &amp; embedded images...
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/[0.08] text-[#0071E3] shrink-0">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#1D1D1F]">
                  Drag &amp; drop an Excel, CSV, PDF, or Word question file here, or choose from computer
                </p>
                <p className="text-[11px] text-[#6E6E73]">
                  Supports <span className="font-mono font-medium">.xlsx</span>,{' '}
                  <span className="font-mono font-medium">.xls</span>,{' '}
                  <span className="font-mono font-medium">.csv</span>,{' '}
                  <span className="font-mono font-medium">.pdf</span>,{' '}
                  <span className="font-mono font-medium">.docx</span>,{' '}
                  <span className="font-mono font-medium">.doc</span>, and{' '}
                  <span className="font-mono font-medium">.txt / .md</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-full border border-black/[0.12] bg-[#F5F5F7] px-4 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#EBEBF0] transition-colors shrink-0 cursor-pointer"
            >
              Choose File
            </button>
          </div>
        )}
      </div>

      {/* Parse Error Banner */}
      {parseError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#D70015]/25 bg-[#FFECEE] px-3.5 py-2.5 text-xs text-[#D70015]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{parseError}</span>
        </div>
      )}

      {/* Applied Banner in Edit Mode */}
      {appliedMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#248A3D]/25 bg-[#EBF9EE] px-3.5 py-2.5 text-xs text-[#1E6F31]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{appliedMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setAppliedMessage(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Parsed Questions Summary & Preview */}
      {previewQuestions.length > 0 && (
        <div className="rounded-xl border border-black/[0.08] bg-white p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
                <CheckCircle2 className="h-4 w-4 text-[#248A3D] shrink-0" />
                <span>
                  {lastResult?.fileName ? `Parsed "${lastResult.fileName}"` : 'Staged Questions'}{' '}
                  · <span className="tabular-nums">{previewQuestions.length}</span> question(s) ·{' '}
                  <span className="tabular-nums">{totalPreviewMarks}</span> marks
                  {totalPreviewImages > 0 && (
                    <>
                      {' '}
                      · <span className="tabular-nums">{totalPreviewImages}</span> image(s)
                    </>
                  )}
                </span>
              </div>
              {formatBreakdownText && (
                <p className="text-[11px] text-[#6E6E73] tabular-nums">{formatBreakdownText}</p>
              )}
            </div>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#D70015] hover:bg-[#FFECEE] transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          {/* Warnings from parser */}
          {lastResult && lastResult.warnings.length > 0 && (
            <div className="rounded-xl border border-[#B25000]/25 bg-[#FFF6EB] px-3 py-2 text-[11px] text-[#9A4200] space-y-1">
              {lastResult.warnings.map((w, idx) => (
                <p key={idx} className="leading-snug">
                  • {w}
                </p>
              ))}
            </div>
          )}

          {/* Edit Mode Target Action Selector (Append vs Replace Unlocked) */}
          {mode === 'edit' && onApplyToExam && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/80 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F] cursor-pointer">
                  <input
                    type="radio"
                    name="tiq-doc-import-mode"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                    className="h-3.5 w-3.5 text-[#0071E3]"
                  />
                  Append ({existingQuestionCount} existing)
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F] cursor-pointer">
                  <input
                    type="radio"
                    name="tiq-doc-import-mode"
                    checked={importMode === 'replace_unlocked'}
                    onChange={() => setImportMode('replace_unlocked')}
                    className="h-3.5 w-3.5 text-[#0071E3]"
                  />
                  Replace Unlocked
                  {lockedQuestionCount > 0 && (
                    <span className="text-[11px] text-[#1E6F31] font-semibold">
                      ({lockedQuestionCount} locked protected)
                    </span>
                  )}
                </label>
              </div>

              <button
                type="button"
                onClick={handleApplyEditImport}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0071E3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0077ED] transition-colors cursor-pointer shrink-0"
              >
                Import {previewQuestions.length} Question(s)
              </button>
            </div>
          )}

          {/* Scrollable Compact Question Preview */}
          <div className="max-h-56 overflow-y-auto divide-y divide-black/[0.06] pr-1">
            {previewQuestions.map((q, idx) => {
              const hasKey =
                q.type === 'short_answer' || q.type === 'descriptive'
                  ? Boolean(q.correctTextAnswer?.trim() || q.gradingRubric?.trim())
                  : q.correctOptionIds.length > 0;
              return (
                <div key={q.id || idx} className="py-2 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-medium text-[#1D1D1F] line-clamp-1">
                      <span className="font-mono font-semibold text-[#0071E3] mr-1.5">
                        Q{idx + 1}.
                      </span>
                      {q.prompt || '(Image / untitled prompt)'}
                    </p>
                    <p className="text-[11px] text-[#6E6E73] tabular-nums">
                      {FORMAT_LABELS[q.type]} · {q.topic?.trim() || 'General'} · +{q.marks}m
                      {Number(q.negativeMarks) > 0 ? ` / -${q.negativeMarks}m` : ''}
                      {q.options.length > 0 ? ` · ${q.options.length} options` : ''}
                      {hasKey ? ' · Key attached' : ' · Key missing'}
                      {q.explanation?.trim() ? ' · Explanation' : ''}
                    </p>
                  </div>

                  {q.imageUrl && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <img
                        src={q.imageUrl}
                        alt={q.imageName || `Question ${idx + 1} diagram`}
                        className="h-9 w-12 rounded-md border border-black/[0.1] object-contain bg-[#F5F5F7]"
                      />
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#6E6E73]">
                        <ImageIcon className="h-3 w-3 text-[#0071E3]" />
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
