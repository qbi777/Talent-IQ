import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2, Upload } from 'lucide-react';
import type { Question, QuestionType } from '../../../types';
import { ExamDocumentImportPanel, type DocumentImportMode } from '../../question-bank/components/ExamDocumentImportPanel';
import type { DocumentQuestionParseResult } from '../../question-bank/parsers/documentQuestionParser';

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Single Choice',
  multiple_choice: 'Multiple Choice',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  descriptive: 'Descriptive',
};

const TOPIC_SUGGESTIONS = [
  'Logical Reasoning',
  'Quantitative Aptitude',
  'Verbal Ability',
  'Technical MCQ',
  'Data Structures',
  'DBMS',
  'Operating Systems',
  'Computer Networks',
  'Coding & Algorithms',
];

export function createDraftQuestion(type: QuestionType, order: number, defaultTopic = ''): Question {
  const optA = { id: crypto.randomUUID(), text: type === 'true_false' ? 'True' : 'Option A' };
  const optB = { id: crypto.randomUUID(), text: type === 'true_false' ? 'False' : 'Option B' };
  const optC = { id: crypto.randomUUID(), text: 'Option C' };
  const optD = { id: crypto.randomUUID(), text: 'Option D' };

  const options =
    type === 'true_false'
      ? [optA, optB]
      : type === 'short_answer' || type === 'descriptive'
        ? []
        : [optA, optB, optC, optD];

  return {
    id: crypto.randomUUID(),
    type,
    topic: defaultTopic.trim() || undefined,
    prompt: '',
    options,
    correctOptionIds: options.length > 0 ? [options[0].id] : [],
    correctTextAnswer: '',
    gradingRubric: '',
    marks: type === 'descriptive' ? 5 : 2,
    negativeMarks: 0,
    explanation: '',
    order,
  };
}

interface PaperQuestionComposerProps {
  questions: Question[];
  defaultTopic?: string;
  onChange: (nextQuestions: Question[]) => void;
}

export const PaperQuestionComposer: React.FC<PaperQuestionComposerProps> = ({
  questions,
  defaultTopic = '',
  onChange,
}) => {
  const [showImportPanel, setShowImportPanel] = useState(questions.length === 0);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [lastImportNote, setLastImportNote] = useState<string | null>(null);

  const totalMarks = Number(
    questions.reduce((sum, q) => sum + (Number.isFinite(q.marks) ? Math.max(0, q.marks) : 0), 0).toFixed(2)
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddQuestion = (type: QuestionType) => {
    const newQ = createDraftQuestion(type, questions.length + 1, defaultTopic);
    onChange([...questions, newQ]);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(newQ.id);
      return next;
    });
  };

  const updateQuestion = (questionId: string, patch: Partial<Question>) => {
    onChange(questions.map((q) => (q.id === questionId ? { ...q, ...patch } : q)));
  };

  const changeQuestionType = (questionId: string, newType: QuestionType) => {
    onChange(
      questions.map((q) => {
        if (q.id !== questionId || q.type === newType) return q;
        if (newType === 'true_false') {
          const opts = [
            { id: crypto.randomUUID(), text: 'True' },
            { id: crypto.randomUUID(), text: 'False' },
          ];
          return { ...q, type: newType, options: opts, correctOptionIds: [opts[0].id] };
        }
        if (newType === 'short_answer' || newType === 'descriptive') {
          return {
            ...q,
            type: newType,
            options: [],
            correctOptionIds: [],
            negativeMarks: 0,
          };
        }
        const opts =
          q.options.length >= 2 && q.type !== 'true_false'
            ? q.options
            : [
                { id: crypto.randomUUID(), text: 'Option A' },
                { id: crypto.randomUUID(), text: 'Option B' },
                { id: crypto.randomUUID(), text: 'Option C' },
                { id: crypto.randomUUID(), text: 'Option D' },
              ];
        return {
          ...q,
          type: newType,
          options: opts,
          correctOptionIds:
            newType === 'single_choice'
              ? [
                  q.correctOptionIds[0] && opts.some((o) => o.id === q.correctOptionIds[0])
                    ? q.correctOptionIds[0]
                    : opts[0].id,
                ]
              : q.correctOptionIds.filter((id) => opts.some((o) => o.id === id)),
        };
      })
    );
  };

  const toggleOptionCorrect = (question: Question, optionId: string) => {
    if (question.type === 'single_choice' || question.type === 'true_false') {
      updateQuestion(question.id, { correctOptionIds: [optionId] });
    } else if (question.type === 'multiple_choice') {
      const exists = question.correctOptionIds.includes(optionId);
      const next = exists
        ? question.correctOptionIds.filter((id) => id !== optionId)
        : [...question.correctOptionIds, optionId];
      updateQuestion(question.id, { correctOptionIds: next });
    }
  };

  const removeQuestion = (questionId: string) => {
    onChange(
      questions
        .filter((q) => q.id !== questionId)
        .map((q, idx) => ({ ...q, order: idx + 1 }))
    );
  };

  const moveQuestion = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= questions.length) return;
    const copy = [...questions];
    const temp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = temp;
    onChange(copy.map((q, i) => ({ ...q, order: i + 1 })));
  };

  const handleDocumentStagedChange = (qs: Question[]) => {
    onChange(qs.map((q, idx) => ({ ...q, order: idx + 1 })));
  };

  const handleApplyImportedToExisting = (
    imported: Question[],
    importMode: DocumentImportMode,
    result: DocumentQuestionParseResult
  ) => {
    const base = importMode === 'replace_unlocked' ? [] : questions;
    const combined = [...base, ...imported].map((q, idx) => ({
      ...q,
      order: idx + 1,
    }));
    onChange(combined);
    setLastImportNote(
      `Imported ${imported.length} question(s) from "${result.fileName}" (${result.summary.totalMarks} marks).`
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
            Paper Questions &amp; Marks ({questions.length} Qs ·{' '}
            <span className="tabular-nums text-[#0071E3]">{totalMarks}</span> marks)
          </h3>
          <p className="text-xs text-[#6E6E73]">
            Import from PDF / DOCX / Excel / CSV or add questions, options, question types &amp; marks directly.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowImportPanel((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showImportPanel
              ? 'border-[#0071E3] bg-[#0071E3] text-white'
              : 'border-[#0071E3]/30 bg-[#0071E3]/[0.07] text-[#0071E3] hover:bg-[#0071E3]/15'
          }`}
        >
          <Upload className="h-3.5 w-3.5" />
          {showImportPanel ? 'Hide Document Import' : 'Import PDF / DOCX / Excel'}
        </button>
      </div>

      {showImportPanel && (
        questions.length === 0 ? (
          <ExamDocumentImportPanel
            mode="create"
            stagedQuestions={questions}
            onStagedQuestionsChange={handleDocumentStagedChange}
          />
        ) : (
          <ExamDocumentImportPanel
            mode="edit"
            existingQuestionCount={questions.length}
            lockedQuestionCount={0}
            onApplyToExam={handleApplyImportedToExisting}
          />
        )
      )}

      {lastImportNote && (
        <p className="rounded-xl border border-[#248A3D]/25 bg-[#EBF9EE] px-3.5 py-2 text-xs font-medium text-[#1E6F31]">
          {lastImportNote}
        </p>
      )}

      {/* Manual Question Builder Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 px-3.5 py-2.5">
        <span className="text-[11px] font-semibold text-[#6E6E73] mr-1">Add Question:</span>
        {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => handleAddQuestion(type)}
            className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white px-2.5 py-1 text-xs font-medium text-[#1D1D1F] hover:border-[#0071E3]/40 hover:text-[#0071E3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            {QUESTION_TYPE_LABELS[type]}
          </button>
        ))}
      </div>

      {/* Inline Editable Question List */}
      {questions.length > 0 && (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {questions.map((q, qIdx) => {
            const isExpanded = expandedIds.has(q.id);
            const isChoice =
              q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'true_false';

            return (
              <div
                key={q.id}
                className="rounded-xl border border-black/[0.08] bg-white overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[#FBFBFD]">
                  <button
                    type="button"
                    onClick={() => toggleExpand(q.id)}
                    className="flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-[#6E6E73] shrink-0" />
                    )}
                    <span className="font-mono text-xs font-bold text-[#0071E3] tabular-nums shrink-0">
                      Q{qIdx + 1}
                    </span>
                    <span className="text-xs font-semibold text-[#1D1D1F] truncate">
                      {q.prompt.trim() || '(Untitled question — click to edit)'}
                    </span>
                  </button>

                  <div className="flex items-center gap-2 text-[11px] text-[#6E6E73] shrink-0">
                    <span className="font-medium text-[#1D1D1F]">
                      {QUESTION_TYPE_LABELS[q.type]}
                    </span>
                    {q.topic && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{q.topic}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold tabular-nums text-[#1E6F31]">
                      +{q.marks}m{q.negativeMarks > 0 ? ` / -${q.negativeMarks}` : ''}
                    </span>

                    <div className="flex items-center gap-0.5 ml-1">
                      <button
                        type="button"
                        onClick={() => moveQuestion(qIdx, -1)}
                        disabled={qIdx === 0}
                        className="rounded p-1 text-[#6E6E73] hover:bg-black/[0.05] disabled:opacity-30"
                        aria-label={`Move Q${qIdx + 1} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQuestion(qIdx, 1)}
                        disabled={qIdx === questions.length - 1}
                        className="rounded p-1 text-[#6E6E73] hover:bg-black/[0.05] disabled:opacity-30"
                        aria-label={`Move Q${qIdx + 1} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(q.id)}
                        className="rounded p-1 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015]"
                        aria-label={`Remove Q${qIdx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-black/[0.06] p-3.5 space-y-3 bg-white">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Format
                        </label>
                        <select
                          value={q.type}
                          onChange={(e) =>
                            changeQuestionType(q.id, e.target.value as QuestionType)
                          }
                          className="w-full rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        >
                          {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                            <option key={t} value={t}>
                              {QUESTION_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Question Type / Topic
                        </label>
                        <input
                          type="text"
                          list="tiq-composer-topic-presets"
                          value={q.topic || ''}
                          onChange={(e) => updateQuestion(q.id, { topic: e.target.value })}
                          placeholder="e.g., Logical Reasoning"
                          className="w-full rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Marks
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={q.marks}
                          onChange={(e) =>
                            updateQuestion(q.id, { marks: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Neg. Marks
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={0.25}
                          disabled={!isChoice}
                          value={q.negativeMarks}
                          onChange={(e) =>
                            updateQuestion(q.id, {
                              negativeMarks: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none disabled:bg-[#F5F5F7]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Question Prompt *
                      </label>
                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => updateQuestion(q.id, { prompt: e.target.value })}
                        placeholder="Enter question statement..."
                        className="w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>

                    {isChoice ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-[#6E6E73]">
                            Options ({q.type === 'multiple_choice' ? 'Select all correct' : 'Select correct answer'})
                          </span>
                          {q.type !== 'true_false' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestion(q.id, {
                                  options: [
                                    ...q.options,
                                    {
                                      id: crypto.randomUUID(),
                                      text: `Option ${String.fromCharCode(65 + q.options.length)}`,
                                    },
                                  ],
                                })
                              }
                              className="text-[11px] font-semibold text-[#0071E3] hover:underline cursor-pointer"
                            >
                              + Add Option
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const isCorrect = q.correctOptionIds.includes(opt.id);
                            return (
                              <div
                                key={opt.id}
                                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                                  isCorrect
                                    ? 'border-[#248A3D]/40 bg-[#EBF9EE]/60'
                                    : 'border-black/[0.1] bg-white'
                                }`}
                              >
                                <input
                                  type={q.type === 'multiple_choice' ? 'checkbox' : 'radio'}
                                  name={`composer-correct-${q.id}`}
                                  checked={isCorrect}
                                  onChange={() => toggleOptionCorrect(q, opt.id)}
                                  className="h-3.5 w-3.5 text-[#248A3D]"
                                  aria-label={`Mark option ${oIdx + 1} as correct`}
                                />
                                <span className="font-mono text-[11px] font-semibold text-[#6E6E73] w-4">
                                  {String.fromCharCode(65 + oIdx)}
                                </span>
                                <input
                                  type="text"
                                  value={opt.text}
                                  readOnly={q.type === 'true_false'}
                                  onChange={(e) =>
                                    updateQuestion(q.id, {
                                      options: q.options.map((o) =>
                                        o.id === opt.id ? { ...o, text: e.target.value } : o
                                      ),
                                    })
                                  }
                                  className="flex-1 bg-transparent text-xs text-[#1D1D1F] focus:outline-none"
                                />
                                {q.type !== 'true_false' && q.options.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateQuestion(q.id, {
                                        options: q.options.filter((o) => o.id !== opt.id),
                                        correctOptionIds: q.correctOptionIds.filter(
                                          (cid) => cid !== opt.id
                                        ),
                                      })
                                    }
                                    className="text-[#86868B] hover:text-[#D70015]"
                                    aria-label="Remove option"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                            Reference Answer Key
                          </label>
                          <input
                            type="text"
                            value={q.correctTextAnswer || ''}
                            onChange={(e) =>
                              updateQuestion(q.id, { correctTextAnswer: e.target.value })
                            }
                            placeholder="Expected answer keywords..."
                            className="w-full rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                            Grading Rubric / Notes
                          </label>
                          <input
                            type="text"
                            value={q.gradingRubric || ''}
                            onChange={(e) =>
                              updateQuestion(q.id, { gradingRubric: e.target.value })
                            }
                            placeholder="Points breakdown..."
                            className="w-full rounded-lg border border-black/[0.12] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <datalist id="tiq-composer-topic-presets">
        {TOPIC_SUGGESTIONS.map((topic) => (
          <option key={topic} value={topic} />
        ))}
      </datalist>
    </div>
  );
};
