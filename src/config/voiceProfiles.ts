/**
 * AUTHORITATIVE VOICE PROFILE REGISTRY
 *
 * Single source of truth shared by both backend (/api/tts, /api/live) and client
 * (VoiceService, LiveVoiceService, QA utilities).
 *
 * Enforces strict language and accent separation:
 * - English ('en'): Neutral international English accent (en-US), warm resonant female voice ('Kore')
 * - Hindi ('hi'): Natural Indian Hindi accent (hi-IN), warm resonant soothing female voice ('Zephyr')
 * - Assamese ('as'): Natural regional Indian delivery (as-IN), warm female voice ('Zephyr')
 *
 * Only verified official Gemini 3.8 TTS & Live API prebuilt voices are used
 * (Puck, Charon, Kore, Fenrir, Zephyr).
 */

export type SupportedVoiceLanguage = 'en' | 'hi' | 'as';
export type VerifiedGeminiVoiceName = 'Kore' | 'Zephyr';

export interface VoiceProfile {
  lang: SupportedVoiceLanguage;
  voiceName: VerifiedGeminiVoiceName;
  locale: string;
  label: string;
  accentDescription: string;
  profileVersion: string;
  /** Style directive passed via speechMetadata.style to gemini-3.8-flash-lite-tts */
  ttsStylePrompt: string;
  /** Pronunciation & accent directive injected into gemini-3.8-live system instruction */
  liveAccentDirective: string;
  /** Preferred browser SpeechSynthesis female voice name fragments (ordered by priority) */
  preferredBrowserVoiceNames: string[];
  /** Allowed BCP-47 locale prefixes (lowercase, hyphenated) for strict same-language fallback */
  allowedLocalePrefixes: string[];
  /** Explicitly excluded locales or name fragments to prevent cross-accent bleed */
  excludedLocalePrefixes: string[];
  excludedVoiceNameFragments: string[];
}

export const VOICE_PROFILES: Record<SupportedVoiceLanguage, VoiceProfile> = {
  en: {
    lang: 'en',
    voiceName: 'Kore',
    locale: 'en-US',
    label: 'English (Neutral International)',
    accentDescription: 'Warm, resonant, professional female voice with a natural neutral international English accent',
    profileVersion: 'v2_intl_en',
    ttsStylePrompt:
      'Speak in a warm, resonant, calm, reassuring, and professional female clinical narrator voice using a fluent neutral international English accent. Use accurate native English phonetics, clear articulation, natural English word stress, smooth sentence rhythm, and steady moderate pacing suitable for a mental health assessment. Pronounce clinical and psychological terms naturally and clearly. Do not use any Hindi-influenced English pronunciation, regional Indian inflection, or robotic tone.',
    liveAccentDirective:
      'VOICE & ACCENT PROFILE (ENGLISH - STRICT): Speak with a warm, resonant, calm, and reassuring female voice in a fluent neutral international English accent. Maintain accurate native English phonetics, clear articulation, natural English intonation, stress, and rhythm, and a steady, moderate clinical pacing. Never introduce Hindi-accented English or non-English phonetics when speaking English.',
    preferredBrowserVoiceNames: [
      'samantha',
      'google us english',
      'google uk english female',
      'microsoft aria',
      'microsoft jenny',
      'microsoft ava',
      'microsoft libby',
      'microsoft sonia',
      'microsoft zira',
      'karen',
      'moira',
      'serena',
      'victoria',
      'fiona',
      'kate',
      'tessa',
      'ava',
      'allison',
      'susan',
      'female',
    ],
    allowedLocalePrefixes: ['en-us', 'en-gb', 'en-au', 'en-ca', 'en-nz', 'en-ie', 'en'],
    excludedLocalePrefixes: ['en-in', 'hi', 'as', 'bn'],
    excludedVoiceNameFragments: [
      'neerja',
      'heera',
      'raveena',
      'aditi',
      'priya',
      'kalpana',
      'lekha',
      'swara',
      'prabhat',
      'rishi',
      'india',
      'hindi',
      'हिन्दी',
    ],
  },
  hi: {
    lang: 'hi',
    voiceName: 'Zephyr',
    locale: 'hi-IN',
    label: 'हिन्दी (Natural Indian Hindi)',
    accentDescription: 'Warm, resonant, soothing female voice with authentic Indian Hindi (hi-IN) pronunciation',
    profileVersion: 'v2_in_hi',
    ttsStylePrompt:
      'Speak in a warm, resonant, soothing, confident, and empathetic female clinical narrator voice in authentic natural Indian Hindi (hi-IN). Use accurate Devanagari Hindi phonetics, pure retroflex and dental consonants, natural Indian intonation, authentic Hindi word stress, and steady moderate pacing suitable for a mental health assessment. Pronounce Hindi psychological terms, numbers, and option labels naturally and clearly. Do not use an English accent or English phonetics when speaking Hindi.',
    liveAccentDirective:
      'VOICE & ACCENT PROFILE (HINDI - STRICT hi-IN): Speak with a warm, resonant, soothing, and confident female voice in authentic natural Indian Hindi (hi-IN). Maintain accurate Hindi phonetics, natural Indian intonation, authentic Hindi word stress, and steady moderate pacing. Never use an English or foreign accent when speaking Hindi, and never pronounce Hindi words using English phonetics.',
    preferredBrowserVoiceNames: [
      'google हिन्दी',
      'google hindi',
      'microsoft swara',
      'swara',
      'lekha',
      'kalpana',
      'heera',
      'aditi',
      'hindi female',
      'hi-in',
      'हिन्दी',
      'hindi',
      'female',
    ],
    allowedLocalePrefixes: ['hi-in', 'hi'],
    excludedLocalePrefixes: ['en'],
    excludedVoiceNameFragments: ['english', 'en-us', 'en-gb'],
  },
  as: {
    lang: 'as',
    voiceName: 'Zephyr',
    locale: 'as-IN',
    label: 'অসমীয়া (Natural Assamese)',
    accentDescription: 'Warm, soothing female voice with natural Assamese regional pronunciation',
    profileVersion: 'v2_in_as',
    ttsStylePrompt:
      'Speak in a warm, resonant, calm, and compassionate female clinical narrator voice in natural Assamese (as-IN) with authentic Assamese phonetics, gentle intonation, clear articulation, and steady moderate pacing suitable for a mental health assessment. Do not use an English accent.',
    liveAccentDirective:
      'VOICE & ACCENT PROFILE (ASSAMESE - as-IN): Speak with a warm, soothing, compassionate female voice in natural Assamese (as-IN) with authentic regional phonetics, natural intonation, and steady moderate pacing. Never use an English accent when speaking Assamese.',
    preferredBrowserVoiceNames: [
      'assamese',
      'অসমীয়া',
      'as-in',
      'google বাংলা',
      'bengali',
      'tanishaa',
      'google हिन्दी',
      'swara',
      'lekha',
      'female',
    ],
    allowedLocalePrefixes: ['as-in', 'as', 'bn-in', 'bn', 'hi-in', 'hi'],
    excludedLocalePrefixes: ['en'],
    excludedVoiceNameFragments: ['english', 'en-us', 'en-gb'],
  },
};

/**
 * Resolves any language code string (e.g., 'en', 'en-US', 'hi', 'hi-IN', 'as')
 * to its strict authoritative VoiceProfile.
 */
export function normalizeVoiceLanguage(lang?: string | null): SupportedVoiceLanguage {
  const clean = (lang || 'en').trim().toLowerCase().replace(/_/g, '-');
  if (clean === 'hi' || clean.startsWith('hi-')) return 'hi';
  if (clean === 'as' || clean.startsWith('as-')) return 'as';
  return 'en';
}

export function getVoiceProfile(lang?: string | null): VoiceProfile {
  return VOICE_PROFILES[normalizeVoiceLanguage(lang)];
}

/**
 * Generates a versioned cache key that guarantees strict separation across languages,
 * dedicated voices, and voice profile versions.
 */
export function buildVoiceCacheKey(lang: string | null | undefined, text: string): string {
  const profile = getVoiceProfile(lang);
  return `${profile.lang}_${profile.voiceName}_${profile.profileVersion}_${text.trim()}`;
}
