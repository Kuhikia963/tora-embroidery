import { EMPTY_FORM_DETAILS, FormDetails } from './scaleData';
import { ItemResponses } from './scoring';

const DRAFT_STORAGE_KEY = 'adhd_screening_test_draft_v1';
const SAVED_ENTRIES_STORAGE_KEY = 'adhd_screening_test_entries_v1';

export type AssessmentStep = 'form' | 'items' | 'results';

export interface LocalDraft {
  step: AssessmentStep;
  formDetails: FormDetails;
  responses: ItemResponses;
  updatedAt: string;
}

export interface SavedDeviceEntry {
  id: string;
  savedAt: string;
  formDetails: FormDetails;
  responses: ItemResponses;
}

export function loadLocalDraft(): LocalDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalDraft>;
    if (!parsed || typeof parsed !== 'object') return null;

    const validStep: AssessmentStep =
      parsed.step === 'items' || parsed.step === 'results' ? parsed.step : 'form';

    const formDetails: FormDetails = {
      ...EMPTY_FORM_DETAILS,
      ...(parsed.formDetails && typeof parsed.formDetails === 'object' ? parsed.formDetails : {}),
    };

    const responses: ItemResponses = {};
    if (parsed.responses && typeof parsed.responses === 'object') {
      for (const [key, val] of Object.entries(parsed.responses)) {
        const num = Number(key);
        if (
          Number.isInteger(num) &&
          num >= 1 &&
          num <= 26 &&
          (val === 0 || val === 1 || val === 2 || val === 3)
        ) {
          responses[num] = val;
        }
      }
    }

    return {
      step: validStep,
      formDetails,
      responses,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveLocalDraft(draft: Omit<LocalDraft, 'updatedAt'>): void {
  try {
    const payload: LocalDraft = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore device storage quota errors
  }
}

export function clearLocalDraft(): void {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedEntries(): SavedDeviceEntry[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedDeviceEntry =>
        entry &&
        typeof entry === 'object' &&
        typeof entry.id === 'string' &&
        typeof entry.savedAt === 'string' &&
        entry.formDetails &&
        entry.responses
    );
  } catch {
    return [];
  }
}

export function saveEntryOnDevice(
  formDetails: FormDetails,
  responses: ItemResponses,
  existingId?: string | null
): SavedDeviceEntry {
  const entries = loadSavedEntries();
  const id =
    existingId ||
    `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const entry: SavedDeviceEntry = {
    id,
    savedAt: new Date().toISOString(),
    formDetails: { ...formDetails },
    responses: { ...responses },
  };

  const nextEntries = [entry, ...entries.filter((e) => e.id !== id)];
  try {
    window.localStorage.setItem(SAVED_ENTRIES_STORAGE_KEY, JSON.stringify(nextEntries));
  } catch {
    // Ignore storage quota errors
  }
  return entry;
}

export function deleteSavedEntryOnDevice(id: string): SavedDeviceEntry[] {
  const nextEntries = loadSavedEntries().filter((e) => e.id !== id);
  try {
    window.localStorage.setItem(SAVED_ENTRIES_STORAGE_KEY, JSON.stringify(nextEntries));
  } catch {
    // Ignore storage errors
  }
  return nextEntries;
}

export function clearAllSavedEntriesOnDevice(): void {
  try {
    window.localStorage.removeItem(SAVED_ENTRIES_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
