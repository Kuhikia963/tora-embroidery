import React from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import {
  APP_TITLE,
  CREDIT_LINE,
  FORM_FIELDS,
  FormDetails,
  FormFieldKey,
  SCALE_SUBTITLE,
} from '../../adhd/scaleData';

interface FormDetailsStepProps {
  formDetails: FormDetails;
  onChangeField: (key: FormFieldKey, value: string) => void;
  onContinue: () => void;
  onClearForm: () => void;
  answeredCount: number;
}

export const FormDetailsStep: React.FC<FormDetailsStepProps> = ({
  formDetails,
  onChangeField,
  onContinue,
  onClearForm,
  answeredCount,
}) => {
  const hasAnyValue = FORM_FIELDS.some((field) => formDetails[field.key].trim().length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onContinue();
  };

  return (
    <section aria-labelledby="form-step-heading" className="space-y-8">
      {/* Header & Credit */}
      <div className="space-y-2 border-b border-stone-200 pb-6">
        <p className="text-sm font-medium text-purple-700">{SCALE_SUBTITLE}</p>
        <h1
          id="form-step-heading"
          className="text-3xl sm:text-4xl font-semibold text-stone-900 tracking-tight"
        >
          {APP_TITLE}
        </h1>
        <p className="text-sm text-stone-600 pt-1">{CREDIT_LINE}</p>
      </div>

      {/* Form Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-100 pb-4">
          <h2 className="text-xl font-semibold text-stone-900">1. Form Details</h2>
          <span className="text-xs text-stone-500">Stored on this device only</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-6 gap-x-5 gap-y-5">
          {FORM_FIELDS.map((field) => {
            const colSpanClass =
              field.gridSpan === 'full'
                ? 'sm:col-span-6'
                : field.gridSpan === 'third'
                ? 'sm:col-span-2'
                : 'sm:col-span-3';

            return (
              <div key={field.key} className={colSpanClass}>
                <label
                  htmlFor={`field-${field.key}`}
                  className="block text-sm font-medium text-stone-800 mb-1.5"
                >
                  {field.label}
                </label>
                <input
                  id={`field-${field.key}`}
                  name={field.key}
                  type={field.inputType}
                  value={formDetails[field.key]}
                  onChange={(e) => onChangeField(field.key, e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm text-stone-900 bg-stone-50/70 border border-stone-300 rounded-lg transition-colors focus:bg-white focus:outline-none focus:border-purple-700 focus:ring-2 focus:ring-purple-700/15"
                />
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-stone-100 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
          {hasAnyValue ? (
            <button
              type="button"
              onClick={onClearForm}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-sm font-medium text-stone-600 hover:text-stone-900 border border-stone-200 hover:border-stone-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Clear Form</span>
            </button>
          ) : (
            <span className="text-xs text-stone-500 tabular-nums">
              {answeredCount > 0 ? `${answeredCount} / 26 items already selected` : '26 items next'}
            </span>
          )}

          <button
            type="submit"
            id="continue-to-items-btn"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-semibold text-white bg-purple-700 hover:bg-purple-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-2"
          >
            <span>Continue to 26 Items</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
};
