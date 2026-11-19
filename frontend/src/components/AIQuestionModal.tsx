import React, { useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import { adminApi } from '../services/api';
import type { Question, QuestionType } from '../types';

interface AIQuestionModalProps {
  isOpen: boolean;
  defaultTopic?: string;
  onClose: () => void;
  onInsertQuestions: (questions: Question[]) => void;
}

const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionType; label: string }> = [
  { value: 'single_choice', label: 'Single Choice' },
  { value: 'multiple_choice', label: 'Multiple Choice' },
  { value: 'true_false', label: 'True / False' },
  { value: 'short_answer', label: 'Short Answer' },
  { value: 'descriptive', label: 'Descriptive' },
];

export const AIQuestionModal: React.FC<AIQuestionModalProps> = ({
  isOpen,
  defaultTopic = '',
  onClose,
  onInsertQuestions,
}) => {
  const [topic, setTopic] = useState(defaultTopic);
  const [difficulty, setDifficulty] = useState('Intermediate');
  const [count, setCount] = useState(5);
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    'single_choice',
    'multiple_choice',
    'true_false',
  ]);
  const [marksPerQuestion, setMarksPerQuestion] = useState(2);
  const [negativeMarks, setNegativeMarks] = useState(0);
  const [contextMaterial, setContextMaterial] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<Question[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  if (!isOpen) return null;

  const toggleType = (type: QuestionType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      return [...prev, type];
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError('Please enter a topic or learning objective.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    try {
      const res = await adminApi.generateQuestions({
        topic: topic.trim(),
        difficulty,
        count,
        questionTypes: selectedTypes,
        marksPerQuestion,
        negativeMarks,
        contextMaterial,
      });
      setGenerated(res.questions);
      setSelectedIds(new Set(res.questions.map((q) => q.id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate questions.');
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleSelectQuestion = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmInsert = () => {
    const picked = generated.filter((q) => selectedIds.has(q.id));
    if (picked.length === 0) return;
    onInsertQuestions(picked);
    setGenerated([]);
    setSelectedIds(new Set());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.18)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[#0071E3]" />
            <h2 id="ai-modal-title" className="font-display text-base font-semibold text-[#1D1D1F]">
              AI Question Generator
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F] transition-colors"
            aria-label="Close generator"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Topic or Syllabus Focus
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Data Structures: Binary Search Trees and Graph Traversal"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Difficulty Level
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                >
                  <option value="Foundational">Foundational</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                Question Formats to Include
              </label>
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPE_OPTIONS.map((opt) => {
                  const active = selectedTypes.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleType(opt.value)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-[#0071E3] bg-[#0071E3]/10 text-[#0071E3]'
                          : 'border-black/[0.1] bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Number of Questions
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={count}
                  onChange={(e) => setCount(Math.min(15, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Marks per Question
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={marksPerQuestion}
                  onChange={(e) => setMarksPerQuestion(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Negative Marks (Objective)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.25}
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                Optional Source Passage / Reference Notes
              </label>
              <textarea
                rows={3}
                value={contextMaterial}
                onChange={(e) => setContextMaterial(e.target.value)}
                placeholder="Paste lecture notes, case study text, or curriculum guidelines to ground the generated questions..."
                className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-[#D70015]/20 bg-[#FFECEE] px-4 py-3 text-sm text-[#D70015]">
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isGenerating}
                className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Questions...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Questions
                  </>
                )}
              </button>
            </div>
          </form>

          {generated.length > 0 && (
            <div className="space-y-3 border-t border-black/[0.06] pt-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                  Generated Preview ({selectedIds.size} of {generated.length} selected)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.size === generated.length
                        ? new Set()
                        : new Set(generated.map((q) => q.id))
                    )
                  }
                  className="text-xs font-semibold text-[#0071E3] hover:underline"
                >
                  {selectedIds.size === generated.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>

              <div className="space-y-3">
                {generated.map((q, idx) => {
                  const isPicked = selectedIds.has(q.id);
                  return (
                    <div
                      key={q.id}
                      onClick={() => toggleSelectQuestion(q.id)}
                      className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                        isPicked
                          ? 'border-[#0071E3] bg-[#0071E3]/[0.04]'
                          : 'border-black/[0.08] bg-[#F5F5F7] hover:bg-[#EBEBF0]/70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs text-[#6E6E73]">
                            <span className="font-semibold text-[#1D1D1F]">Q{idx + 1}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{q.type.replace('_', ' ')}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">+{q.marks} marks</span>
                          </div>
                          <p className="text-sm font-medium text-[#1D1D1F]">{q.prompt}</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={isPicked}
                          onChange={() => {}}
                          className="mt-1 h-4 w-4 rounded border-black/20 text-[#0071E3]"
                          aria-label={`Select generated question ${idx + 1}`}
                        />
                      </div>

                      {q.options.length > 0 && (
                        <ul className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                          {q.options.map((opt) => {
                            const isCorrect = q.correctOptionIds.includes(opt.id);
                            return (
                              <li
                                key={opt.id}
                                className={`rounded-lg px-2.5 py-1.5 ${
                                  isCorrect
                                    ? 'bg-[#EBF9EE] text-[#248A3D] font-medium'
                                    : 'bg-white text-[#6E6E73]'
                                }`}
                              >
                                {opt.text}
                                {isCorrect ? ' (Correct)' : ''}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {q.explanation && (
                        <p className="mt-2 text-xs text-[#6E6E73]">
                          <span className="font-semibold text-[#1D1D1F]">Explanation:</span>{' '}
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-black/[0.06] bg-[#FBFBFD] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedIds.size === 0}
            onClick={handleConfirmInsert}
            className="rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Add {selectedIds.size > 0 ? `${selectedIds.size} ` : ''}Selected to Exam
          </button>
        </div>
      </div>
    </div>
  );
};
