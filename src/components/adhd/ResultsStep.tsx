import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Printer,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  APP_TITLE,
  CREDIT_LINE,
  FORM_FIELDS,
  FormDetails,
  SCALE_ITEMS,
  SCALE_SUBTITLE,
  SUBSET_DEFINITIONS,
} from '../../adhd/scaleData';
import {
  getAnswerLabel,
  ItemResponses,
  scoreRatingScale,
  SubsetScoreResult,
} from '../../adhd/scoring';

interface ResultsStepProps {
  formDetails: FormDetails;
  responses: ItemResponses;
  onEditItems: () => void;
  onEditForm: () => void;
  onStartNew: () => void;
  onSaveToDevice: () => void;
  isSavedOnDevice: boolean;
}

export const ResultsStep: React.FC<ResultsStepProps> = ({
  formDetails,
  responses,
  onEditItems,
  onEditForm,
  onStartNew,
  onSaveToDevice,
  isSavedOnDevice,
}) => {
  const [showItemBreakdown, setShowItemBreakdown] = useState(false);

  const subsetResults: SubsetScoreResult[] = scoreRatingScale(responses);

  const handlePrint = () => {
    window.print();
  };

  return (
    <section aria-labelledby="results-step-heading" className="space-y-8">
      {/* Top Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-purple-700">{SCALE_SUBTITLE}</p>
          <h1
            id="results-step-heading"
            className="text-3xl sm:text-4xl font-semibold text-stone-900 tracking-tight"
          >
            {APP_TITLE} — Results
          </h1>
          <p className="text-sm text-stone-600">{CREDIT_LINE}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={onSaveToDevice}
            className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              isSavedOnDevice
                ? 'bg-purple-50 text-purple-800 border-purple-300'
                : 'bg-purple-700 hover:bg-purple-800 text-white border-purple-700'
            }`}
          >
            {isSavedOnDevice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{isSavedOnDevice ? 'Saved on Device' : 'Save on Device'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-medium text-stone-700 hover:text-stone-900 bg-white border border-stone-300 hover:border-stone-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Form Details Summary */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 print-break-avoid">
        <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-stone-100">
          <h2 className="text-lg font-semibold text-stone-900">Form Details</h2>
          <button
            type="button"
            onClick={onEditForm}
            className="text-xs font-medium text-purple-700 hover:text-purple-900 underline cursor-pointer no-print"
          >
            Edit Form
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
          {FORM_FIELDS.map((field) => {
            const val = formDetails[field.key].trim();
            return (
              <div key={field.key} className="space-y-0.5">
                <dt className="text-xs font-medium text-stone-500">{field.label}</dt>
                <dd className="text-sm font-medium text-stone-900 tabular-nums">
                  {val || '—'}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>

      {/* Three Subset Score Cards (Strictly per PDF: no overall score, no diagnosis, no advice) */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-semibold text-stone-900">Subset Scores</h2>
          <span className="text-xs text-stone-500 tabular-nums">
            Not at all = 0 · Just a little = 1 · Quite a bit = 2 · Very much = 3
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {subsetResults.map((result) => (
            <article
              key={result.subset.id}
              className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col justify-between space-y-5 print-break-avoid"
            >
              <div className="space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-medium text-stone-500 tabular-nums">
                    Questions {result.subset.itemStart} – {result.subset.itemEnd}
                  </p>
                  <h3 className="text-lg font-semibold text-stone-900">
                    {result.subset.shortName}
                  </h3>
                </div>

                {/* Primary Score & Average */}
                <div className="flex items-baseline justify-between gap-4 py-3 border-y border-stone-100">
                  <div>
                    <div className="text-xs text-stone-500">Subset Total</div>
                    <div className="text-3xl font-bold text-purple-800 tabular-nums mt-0.5">
                      {result.total}
                      <span className="text-base font-medium text-stone-400">
                        /{result.maxScore}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-stone-500">
                      Average ({result.itemCount} items)
                    </div>
                    <div className="text-xl font-semibold text-stone-800 tabular-nums mt-0.5">
                      {result.average.toFixed(2)}
                    </div>
                  </div>
                </div>

                {/* Exact PDF Severity Label */}
                <div className="space-y-1">
                  <div className="text-xs text-stone-500">Range Result</div>
                  <p className="text-base font-semibold text-stone-900">{result.severityLabel}</p>
                </div>

                {/* Exact PDF Scoring Guideline Ranges */}
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-medium text-stone-500">Scoring Guideline</div>
                  <ul className="space-y-1 text-xs">
                    {result.subset.ranges.map((range, idx) => {
                      const isActive = idx === result.activeRangeIndex;
                      return (
                        <li
                          key={range.rangeText}
                          className={`flex items-baseline justify-between gap-2 px-2.5 py-1.5 rounded-md tabular-nums ${
                            isActive
                              ? 'bg-purple-50 text-purple-900 font-semibold border border-purple-200'
                              : 'text-stone-600'
                          }`}
                        >
                          <span className="shrink-0">{range.rangeText}</span>
                          <span className="text-right">{range.label}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>

              {/* Exact PDF Suggested Target */}
              <div className="pt-3 border-t border-stone-100 flex items-baseline justify-between gap-2 text-xs">
                <span className="text-stone-500">Suggested Target</span>
                <span
                  className={`font-medium tabular-nums text-right ${
                    result.meetsTarget ? 'text-purple-800' : 'text-stone-800'
                  }`}
                >
                  {result.subset.suggestedTargetText}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Exact PDF Suggested Targets Block */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-3 print-break-avoid">
        <h2 className="text-lg font-semibold text-stone-900">Suggested Targets</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          {subsetResults.map((result) => (
            <div
              key={result.subset.id}
              className="flex flex-col space-y-1 text-sm border-t sm:border-t-0 sm:border-l first:border-0 border-stone-200 pt-3 sm:pt-0 sm:pl-4 first:pt-0 first:pl-0"
            >
              <span className="font-medium text-stone-900 tabular-nums">
                {result.subset.suggestedTargetText}
              </span>
              <span className="text-xs text-stone-600 tabular-nums">
                Score: {result.total}/{result.maxScore}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Itemized 26-Item Breakdown (Collapsible on screen, expanded on print) */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowItemBreakdown((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-stone-50 transition-colors cursor-pointer no-print"
          aria-expanded={showItemBreakdown}
        >
          <div>
            <h2 className="text-lg font-semibold text-stone-900">Itemized Responses (1 – 26)</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              View each item response and assigned point value (0–3) by subset
            </p>
          </div>
          {showItemBreakdown ? (
            <ChevronUp className="w-5 h-5 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-stone-500 shrink-0" />
          )}
        </button>

        <div className={showItemBreakdown ? 'block' : 'hidden print:block'}>
          <div className="border-t border-stone-200 divide-y divide-stone-200">
            {SUBSET_DEFINITIONS.map((subset) => {
              const subsetItems = SCALE_ITEMS.filter((item) => item.subsetId === subset.id);
              const subsetRes = subsetResults.find((r) => r.subset.id === subset.id);

              return (
                <div key={subset.id} className="p-6 space-y-3 print-break-avoid">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold text-stone-900">{subset.heading}</h3>
                    {subsetRes && (
                      <span className="text-xs font-semibold text-purple-800 tabular-nums">
                        Total: {subsetRes.total}/{subsetRes.maxScore} · Average:{' '}
                        {subsetRes.average.toFixed(2)}
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-stone-200 text-xs text-stone-500">
                          <th className="py-2 pr-3 font-medium w-10">#</th>
                          <th className="py-2 pr-4 font-medium">Item</th>
                          <th className="py-2 pr-4 font-medium w-32">Response</th>
                          <th className="py-2 text-right font-medium w-16">Points</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {subsetItems.map((item) => {
                          const pt = responses[item.number];
                          return (
                            <tr key={item.number}>
                              <td className="py-2.5 pr-3 text-stone-500 tabular-nums align-top">
                                {item.number}
                              </td>
                              <td className="py-2.5 pr-4 text-stone-900 align-top">{item.text}</td>
                              <td className="py-2.5 pr-4 text-stone-700 align-top whitespace-nowrap">
                                {getAnswerLabel(pt)}
                              </td>
                              <td className="py-2.5 text-right font-semibold text-stone-900 tabular-nums align-top">
                                {pt !== undefined ? pt : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 no-print">
        <button
          type="button"
          onClick={onEditItems}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-stone-700 hover:text-stone-900 bg-white border border-stone-300 hover:border-stone-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Edit 26 Items</span>
        </button>

        <button
          type="button"
          onClick={onStartNew}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-stone-800 hover:text-stone-950 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Start New Rating</span>
        </button>
      </div>
    </section>
  );
};
