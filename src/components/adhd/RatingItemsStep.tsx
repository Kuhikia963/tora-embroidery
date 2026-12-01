import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import {
  ANSWER_OPTIONS,
  CREDIT_LINE,
  ITEM_INSTRUCTION,
  RatingPoint,
  SCALE_ITEMS,
} from '../../adhd/scaleData';
import { getUnansweredItemNumbers, ItemResponses } from '../../adhd/scoring';

interface RatingItemsStepProps {
  responses: ItemResponses;
  onSelectAnswer: (itemNumber: number, value: RatingPoint) => void;
  onBackToForm: () => void;
  onViewResults: () => void;
  onClearResponses: () => void;
}

export const RatingItemsStep: React.FC<RatingItemsStepProps> = ({
  responses,
  onSelectAnswer,
  onBackToForm,
  onViewResults,
  onClearResponses,
}) => {
  const [showMissingAlert, setShowMissingAlert] = useState(false);

  const unanswered = getUnansweredItemNumbers(responses);
  const answeredCount = SCALE_ITEMS.length - unanswered.length;
  const progressPercent = Math.round((answeredCount / SCALE_ITEMS.length) * 100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (unanswered.length > 0) {
      setShowMissingAlert(true);
      const firstMissingEl = document.getElementById(`scale-item-${unanswered[0]}`);
      if (firstMissingEl) {
        firstMissingEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    setShowMissingAlert(false);
    onViewResults();
  };

  const handleSelect = (itemNumber: number, value: RatingPoint) => {
    onSelectAnswer(itemNumber, value);
    if (showMissingAlert && unanswered.length === 1 && unanswered[0] === itemNumber) {
      setShowMissingAlert(false);
    }
  };

  return (
    <section aria-labelledby="items-step-heading" className="space-y-6">
      {/* Section Header & Progress */}
      <div className="space-y-3 border-b border-stone-200 pb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="items-step-heading" className="text-2xl sm:text-3xl font-semibold text-stone-900">
            2. 26-Item Rating Scale
          </h2>
          <div className="text-sm text-stone-600 tabular-nums">
            <span className="font-semibold text-purple-800">{answeredCount}</span> / 26 answered
          </div>
        </div>

        <p className="text-sm sm:text-base font-medium text-stone-800">{ITEM_INSTRUCTION}</p>
        <p className="text-xs text-stone-500">{CREDIT_LINE}</p>

        {/* Clean Progress Bar */}
        <div
          className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={answeredCount}
          aria-valuemin={0}
          aria-valuemax={26}
          aria-label="Rating scale completion"
        >
          <div
            className="h-full bg-purple-700 transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Missing Items Alert */}
      {showMissingAlert && unanswered.length > 0 && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-900 space-y-1"
        >
          <p className="font-semibold">
            {unanswered.length === 1
              ? '1 item has not been answered yet.'
              : `${unanswered.length} items have not been answered yet.`}
          </p>
          <p className="text-xs text-rose-800 tabular-nums">
            Unanswered: {unanswered.map((n) => `#${n}`).join(', ')}
          </p>
        </div>
      )}

      {/* Rating Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          {/* Desktop Table Header */}
          <div className="hidden md:grid md:grid-cols-12 items-center bg-stone-50 border-b border-stone-200 px-5 py-3.5 sticky top-[61px] z-10">
            <div className="col-span-6 text-xs font-semibold text-stone-600 pr-4">Item</div>
            <div className="col-span-6 grid grid-cols-4 gap-2 text-center">
              {ANSWER_OPTIONS.map((opt) => (
                <div key={opt.value} className="text-xs font-semibold text-stone-800 leading-tight">
                  {opt.label}
                </div>
              ))}
            </div>
          </div>

          {/* 26 Items */}
          <div className="divide-y divide-stone-200">
            {SCALE_ITEMS.map((item, idx) => {
              const selectedValue = responses[item.number];
              const isMissing = showMissingAlert && selectedValue === undefined;

              return (
                <div
                  key={item.number}
                  id={`scale-item-${item.number}`}
                  role="radiogroup"
                  aria-labelledby={`item-label-${item.number}`}
                  className={`px-4 sm:px-5 py-4 transition-colors ${
                    isMissing
                      ? 'bg-rose-50/70'
                      : idx % 2 === 1
                      ? 'bg-stone-50/40'
                      : 'bg-white'
                  }`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-12 md:items-center gap-3 md:gap-2">
                    {/* Question Text */}
                    <div
                      id={`item-label-${item.number}`}
                      className="md:col-span-6 flex items-baseline gap-2.5 pr-2"
                    >
                      <span className="text-sm font-semibold text-stone-500 tabular-nums w-6 shrink-0 text-right">
                        {item.number}.
                      </span>
                      <span className="text-sm sm:text-[15px] text-stone-900 leading-snug">
                        {item.text}
                      </span>
                    </div>

                    {/* 4 Answer Columns */}
                    <div className="md:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-2 pl-8 md:pl-0">
                      {ANSWER_OPTIONS.map((opt) => {
                        const isSelected = selectedValue === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            aria-label={`Item ${item.number}: ${opt.label}`}
                            onClick={() => handleSelect(item.number, opt.value)}
                            className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-[13px] font-medium transition-colors cursor-pointer flex items-center justify-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-1 ${
                              isSelected
                                ? 'bg-purple-700 border-purple-700 text-white font-semibold'
                                : 'bg-white border-stone-200 text-stone-700 hover:border-purple-300 hover:bg-purple-50/50'
                            }`}
                          >
                            <span className="md:hidden leading-tight">{opt.label}</span>
                            <span className="hidden md:inline-flex items-center justify-center w-5 h-5 rounded-full border transition-colors">
                              {isSelected && (
                                <span className="w-2.5 h-2.5 rounded-full bg-white" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Navigation Bar */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToForm}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-stone-700 hover:text-stone-900 bg-white border border-stone-300 hover:border-stone-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Form</span>
            </button>

            {answeredCount > 0 && (
              <button
                type="button"
                onClick={onClearResponses}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-sm font-medium text-stone-500 hover:text-stone-800 border border-stone-200 hover:border-stone-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Clear Selections</span>
              </button>
            )}
          </div>

          <button
            type="submit"
            id="view-results-btn"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-purple-700 hover:bg-purple-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-2"
          >
            <span>View Results</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
};
