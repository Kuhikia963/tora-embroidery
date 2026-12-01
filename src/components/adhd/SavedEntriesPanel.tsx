import React from 'react';
import { Trash2, X } from 'lucide-react';
import { SavedDeviceEntry } from '../../adhd/localStorage';
import { scoreRatingScale } from '../../adhd/scoring';

interface SavedEntriesPanelProps {
  isOpen: boolean;
  entries: SavedDeviceEntry[];
  onClose: () => void;
  onLoadEntry: (entry: SavedDeviceEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export const SavedEntriesPanel: React.FC<SavedEntriesPanelProps> = ({
  isOpen,
  entries,
  onClose,
  onLoadEntry,
  onDeleteEntry,
  onClearAll,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stone-950/40 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="saved-entries-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full shadow-2xl border-l border-stone-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
          <div>
            <h2 id="saved-entries-title" className="text-lg font-semibold text-stone-900">
              Saved on Device
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Stored locally in this browser only
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
            aria-label="Close saved entries"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {entries.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-stone-700">No saved ratings on this device</p>
              <p className="text-xs text-stone-500">
                Complete the 26 items and select Save on Device from the results screen.
              </p>
            </div>
          ) : (
            entries.map((entry) => {
              const results = scoreRatingScale(entry.responses);
              const displayName = entry.formDetails.patientClientName.trim() || 'Unnamed entry';
              const dateLabel =
                entry.formDetails.date.trim() ||
                new Date(entry.savedAt).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                });

              return (
                <div
                  key={entry.id}
                  className="p-4 rounded-xl border border-stone-200 hover:border-purple-300 transition-colors space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onLoadEntry(entry)}
                      className="text-left flex-1 min-w-0 cursor-pointer group"
                    >
                      <div className="text-sm font-semibold text-stone-900 group-hover:text-purple-800 truncate">
                        {displayName}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5 tabular-nums">
                        {dateLabel}
                        {entry.formDetails.completedBy.trim() && (
                          <> · {entry.formDetails.completedBy.trim()}</>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-stone-400 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      aria-label={`Delete saved entry for ${displayName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1 pt-2 border-t border-stone-100 text-xs tabular-nums">
                    {results.map((res) => (
                      <div key={res.subset.id} className="flex items-baseline justify-between gap-2">
                        <span className="text-stone-500">{res.subset.shortName}</span>
                        <span className="font-semibold text-stone-900">
                          {res.total}/{res.maxScore}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onLoadEntry(entry)}
                    className="w-full min-h-[38px] text-xs font-semibold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100/80 rounded-lg transition-colors cursor-pointer"
                  >
                    Open Results
                  </button>
                </div>
              );
            })
          )}
        </div>

        {entries.length > 0 && (
          <div className="px-6 py-4 border-t border-stone-200 flex items-center justify-between gap-3">
            <span className="text-xs text-stone-500 tabular-nums">
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'} on device
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-rose-700 hover:text-rose-900 underline cursor-pointer"
            >
              Clear All Device Entries
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
