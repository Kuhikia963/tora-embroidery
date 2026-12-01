/**
 * VOICE SERVICE — CALM FEMALE VOICE & SPEECH RECOGNITION
 *
 * Implements:
 * - Calm, warm, reassuring female voice persona
 * - Speed control: slow (0.75x), normal (0.85x default), fast (1.0x)
 * - Interruption / barge-in support (cancels immediately when user speaks)
 * - Natural pauses between sentences
 * - Language-specific voice selection for English, Hindi, and Assamese
 * - Sequential option read-out
 * - Silence detection timer with patient reminders
 */

import {
  AnswerOption,
  ScreeningQuestion,
  AssessmentInterruptionPoint,
  AssessmentVoiceState,
} from '../types/clinical';
import {
  VoiceIsolationProcessor,
  VoiceIsolationMetrics,
} from './voiceIsolationFilter';
import {
  getVoiceProfile,
  buildVoiceCacheKey,
} from '../config/voiceProfiles';

export type VoiceSpeed = '0.75x' | '1.0x' | '1.25x' | '1.5x' | 'slow' | 'normal' | 'fast';
export type AppLanguage = 'en' | 'hi' | 'as';
export type { AssessmentInterruptionPoint, AssessmentVoiceState };

export interface CompleteQuestionSpeech {
  fullNarrationText: string;
  questionSpokenText: string;
  optionsSpoken: Array<{
    optionId: number;
    optionIndex: number;
    letter: string;
    label: string;
    spokenText: string;
    cleanText: string;
  }>;
}

export interface ReadAssessmentSequenceOptions {
  question: ScreeningQuestion;
  questionNumber?: number;
  lang: AppLanguage;
  speed: VoiceSpeed;
  simplified: boolean;
  startPhase?: 'question' | 'option';
  startOptionIndex?: number;
  onPhaseChange?: (phase: 'reading_question' | 'reading_options' | 'listening' | 'paused' | 'idle') => void;
  onOptionHighlight?: (optionId?: number, optionIndex?: number) => void;
  onInterrupted?: (point: AssessmentInterruptionPoint) => void;
}

const SPEED_RATES: Record<VoiceSpeed, number> = {
  '0.75x': 0.75,
  '1.0x': 1.0,
  '1.25x': 1.25,
  '1.5x': 1.5,
  slow: 0.75,
  normal: 1.0,
  fast: 1.25,
};

export class VoiceService {
  private static synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis
      : null;

  private static recognition: any = null;
  private static accumulatedTranscript: string = '';
  private static isListeningActive = false;
  private static shouldKeepListening = false;
  private static currentUtterance: SpeechSynthesisUtterance | null = null;
  private static currentAudioElement: HTMLAudioElement | null = null;
  private static sharedAudioElement: HTMLAudioElement | null = null;
  private static currentAudioResolver: (() => void) | null = null;
  private static audioBlobCache: Map<string, string> = new Map();
  private static readonly MAX_AUDIO_CACHE_ENTRIES = 45;
  private static ttsQuotaCooldownUntil: number = 0;
  private static silenceTimer: any = null;
  private static silenceCount = 0;
  private static reconnectTimer: any = null;

  private static activeSpeakToken = 0;
  private static activeUtterances: Set<SpeechSynthesisUtterance> = new Set();
  private static activeTtsAbortController: AbortController | null = null;
  private static voicesLoaded = false;
  private static voicesLoadingPromise: Promise<SpeechSynthesisVoice[]> | null = null;
  private static isGlobalUnlockBound = false;
  private static audioUnlockCallbacks: Set<() => void> = new Set();
  private static lastFinalTranscriptSegment = '';
  private static lastFinalTranscriptAt = 0;
  private static recognitionSessionId = 0;
  private static consecutiveRecognitionFailures = 0;
  private static isMicPermissionDenied = false;
  private static isAudioPausedByInterruption = false;

  /**
   * Bounded LRU cache setter to prevent mobile RAM leaks during long assessments on 4GB Android phones
   */
  private static cacheAudioUri(cacheKey: string, dataUri: string): void {
    if (this.audioBlobCache.has(cacheKey)) {
      this.audioBlobCache.delete(cacheKey);
    }
    this.audioBlobCache.set(cacheKey, dataUri);
    while (this.audioBlobCache.size > this.MAX_AUDIO_CACHE_ENTRIES) {
      const oldestKey = this.audioBlobCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.audioBlobCache.delete(oldestKey);
      } else {
        break;
      }
    }
  }

  // Interruption & Sequence State Tracking
  private static activeSequenceToken = 0;
  private static lastInterruptionPoint: AssessmentInterruptionPoint | null = null;
  private static currentReadingPhase: 'question' | 'option' | null = null;
  private static currentQuestionBeingRead: ScreeningQuestion | null = null;
  private static currentOptionIndexBeingRead: number = 0;
  private static activeSequenceQuestionNumber: number = 1;
  private static activeSequenceOptions: ReadAssessmentSequenceOptions | null = null;
  private static isSequencePaused = false;
  private static onInterruptedCallback: ((point: AssessmentInterruptionPoint) => void) | null = null;

  // Web Audio API volume detection & voice isolation
  private static audioContext: AudioContext | null = null;
  private static analyser: AnalyserNode | null = null;
  private static micStream: MediaStream | null = null;
  private static isolationPipeline: {
    outputNode: AudioNode;
    analyserNode: AnalyserNode;
    getMetrics: () => VoiceIsolationMetrics;
    cleanup: () => void;
  } | null = null;
  private static audioLevelCallbacks: Set<(level: number) => void> = new Set();
  private static stateCallbacks: Set<(listening: boolean) => void> = new Set();
  private static audioMeterAnimFrame: number | null = null;
  private static currentLang: AppLanguage = 'hi';
  private static lastResultCb: ((transcript: string, isFinal: boolean, alternatives?: string[]) => void) | null = null;
  private static lastErrorCb: ((error: string) => void) | null = null;
  private static lastStatusCb: ((status: 'listening' | 'transcribing' | 'ready') => void) | null = null;
  private static isAudioUnlocked = false;
  private static isVisibilityHandlerBound = false;
  private static isTemporarilyInterruptedByBackground = false;
  private static isTtsSpeaking = false;

  // Dual-engine capture state: Browser Web Speech (primary) + Server-Side Gemini Transcribe VAD (automatic fallback)
  private static captureMode: 'web_speech' | 'server_gemini' = 'web_speech';
  private static useServerTranscriptionFallback = false;
  private static hasEverReceivedWebSpeechResult = false;
  private static webSpeechStartWatchdog: any = null;
  private static webSpeechSpeechWatchdog: any = null;
  private static webSpeechIframeWatchdog: any = null;
  private static fallbackStream: MediaStream | null = null;
  private static fallbackSourceNode: MediaStreamAudioSourceNode | null = null;
  private static fallbackProcessor: ScriptProcessorNode | null = null;
  private static fallbackZeroGain: GainNode | null = null;
  private static fallbackAbortController: AbortController | null = null;
  private static isFallbackListeningActive = false;
  private static isFallbackTranscribing = false;
  private static flushPendingSpeechFn: (() => boolean) | null = null;

  /**
   * Dedicated single studio voice name for AI TTS per language (from shared voiceProfiles registry):
   * English ('en'): 'Kore' (warm, resonant female voice — neutral international English accent)
   * Hindi ('hi'): 'Zephyr' (warm, resonant soothing female voice — natural Indian Hindi hi-IN accent)
   * Assamese ('as'): 'Zephyr' (warm regional female voice — as-IN)
   */
  public static getVoiceNameForLanguage(lang: AppLanguage): string {
    return getVoiceProfile(lang).voiceName;
  }

  /**
   * Cleans leading numeric/label prefix from question text so question numbers are never read double.
   * e.g. "1. DEPRESSED MOOD" -> "DEPRESSED MOOD"
   * e.g. "1: Depressed Mood" -> "Depressed Mood"
   * e.g. "१. उदास मन" -> "उदास मन"
   * e.g. "১. মন মৰা বা দুখ লগা" -> "মন মৰা বা দুখ লগা"
   */
  public static cleanQuestionSpokenText(text: string): string {
    if (!text) return '';
    let cleaned = text.trim();
    cleaned = cleaned.replace(/^(?:Question|सवाल|প্ৰশ্ন)?\s*[0-9০-৯०-९]+\s*[:.\-–—]\s*/i, '').trim();
    return cleaned || text.trim();
  }

  /**
   * Cleans leading numeric/label redundancy from option text so option numbers are never read double.
   * e.g. "0 — Not present (None / absent)" -> "Not present (None / absent)"
   * e.g. "0: Absent." -> "Absent."
   * e.g. "0 - Absent" -> "Absent"
   * e.g. "Option 0: Absent" -> "Absent"
   * e.g. "विकल्प 0: अनुपस्थित।" -> "अनुपस्थित।"
   * e.g. "বিকল্প 0: অনুপস্থিত।" -> "অনুপস্থিত।"
   */
  public static cleanOptionSpokenText(text: string, optId?: number): string {
    if (!text) return '';
    let cleaned = text.trim();
    // Strip leading "Option A:", "Option 0:", "A.", "0 —", "0 -", "0:", "0.", etc.
    cleaned = cleaned.replace(
      /^(?:Option|विकल्प|বিকল্প|Choice)?\s*(?:[A-Za-z]|[0-9০-৯०-९]+)\s*[:\-–—.]\s*/i,
      ''
    ).trim();
    if (optId !== undefined) {
      cleaned = cleaned.replace(
        new RegExp(`^(?:Option|विकल्प|বিকল্প|Choice)?\\s*${optId}\\s*[:\\-–—.]\\s*`, 'i'),
        ''
      ).trim();
    }
    return cleaned || text.trim();
  }

  /**
   * Centralized Question & Answer Option Speech Builder
   * Constructs the complete question lead-in, question body, and EVERY answer option formatted as:
   * "Question {N}. {Question Text}. Option 1. {Option 1 Text}. Option 2. {Option 2 Text}..."
   *
   * Guarantees:
   * 1. No options are excluded or skipped.
   * 2. Formats numbered labels (Option 1, Option 2, Option 3, ...)
   * 3. Emits required diagnostic logging:
   *    console.log("Question:", question.question_text);
   *    console.log("Total answer options:", question.options?.length);
   *    console.log("Options:", question.options);
   *    console.log("Complete narration text:", completeNarrationText);
   */
  public static buildQuestionSpeech(
    question: ScreeningQuestion,
    options: {
      questionNumber?: number;
      lang?: AppLanguage;
      simplified?: boolean;
    } = {}
  ): CompleteQuestionSpeech {
    const qNum = options.questionNumber ?? 1;
    const lang = options.lang || this.currentLang || 'hi';
    const simplified = options.simplified || false;

    let qText = question.question_text;
    if (lang === 'hi') {
      qText = simplified
        ? question.hindi_simplified_text || question.hindi_question_text || question.question_text
        : question.hindi_question_text || question.question_text;
    } else if (lang === 'as') {
      qText = simplified
        ? question.assamese_simplified_text || question.assamese_question_text || question.question_text
        : question.assamese_question_text || question.question_text;
    } else if (simplified) {
      qText = question.simplified_text || question.question_text;
    }

    const cleanedQ = this.cleanQuestionSpokenText(qText);
    const qPunct = /[.?!।]$/.test(cleanedQ) ? '' : (lang === 'hi' || lang === 'as' ? '।' : '.');
    const questionSpokenText =
      lang === 'hi'
        ? `सवाल ${qNum}। ${cleanedQ}${qPunct}`
        : lang === 'as'
        ? `প্ৰশ্ন ${qNum}। ${cleanedQ}${qPunct}`
        : `Question ${qNum}. ${cleanedQ}${qPunct}`;

    const rawOptions = Array.isArray(question.options) ? question.options : [];
    const optionsSpoken = rawOptions.map((opt, idx) => {
      const optionNumber = idx + 1; // 1, 2, 3, 4, 5...
      let optText = opt.spoken_option;
      if (lang === 'hi' && opt.hindi_spoken_option) optText = opt.hindi_spoken_option;
      else if (lang === 'as' && opt.assamese_spoken_option) optText = opt.assamese_spoken_option;

      const cleanedOpt = this.cleanOptionSpokenText(optText, opt.option_id);
      const optPunct = /[.?!।]$/.test(cleanedOpt) ? '' : (lang === 'hi' || lang === 'as' ? '।' : '.');

      const spokenText =
        lang === 'hi'
          ? `विकल्प ${optionNumber}। ${cleanedOpt}${optPunct}`
          : lang === 'as'
          ? `বিকল্প ${optionNumber}। ${cleanedOpt}${optPunct}`
          : `Option ${optionNumber}. ${cleanedOpt}${optPunct}`;

      return {
        optionId: opt.option_id,
        optionIndex: idx,
        letter: `${optionNumber}`,
        label: `Option ${optionNumber}`,
        spokenText,
        cleanText: cleanedOpt,
      };
    });

    const fullNarrationText = `${questionSpokenText} ${optionsSpoken.map((o) => o.spokenText).join(' ')}`.trim();

    // Required Diagnostic Logging
    console.log('Question:', question.question_text);
    console.log('Total answer options:', rawOptions.length);
    console.log('Options:', rawOptions);
    console.log('Complete narration text:', fullNarrationText);

    return {
      fullNarrationText,
      questionSpokenText,
      optionsSpoken,
    };
  }

  /**
   * Ensure browser SpeechSynthesis voices are loaded (critical on Xiaomi/Redmi/OPPO/Vivo/Realme/Samsung Android browsers
   * where getVoices() initially returns [] until voiceschanged fires or OEM TTS finishes initializing).
   */
  public static async ensureVoicesLoaded(timeoutMs: number = 1200): Promise<SpeechSynthesisVoice[]> {
    if (!this.synth) return [];
    const existing = this.synth.getVoices();
    if (existing && existing.length > 0) {
      this.voicesLoaded = true;
      return existing;
    }

    if (this.voicesLoadingPromise) {
      return this.voicesLoadingPromise;
    }

    this.voicesLoadingPromise = new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let settled = false;
      let pollInterval: any = null;
      let timeoutId: any = null;

      const finish = (voices: SpeechSynthesisVoice[]) => {
        if (settled) return;
        settled = true;
        if (pollInterval) clearInterval(pollInterval);
        if (timeoutId) clearTimeout(timeoutId);
        try {
          if (this.synth && typeof this.synth.removeEventListener === 'function') {
            this.synth.removeEventListener('voiceschanged', onVoicesChanged);
          }
        } catch {}
        if (voices.length > 0) {
          this.voicesLoaded = true;
        }
        this.voicesLoadingPromise = null;
        resolve(voices);
      };

      const onVoicesChanged = () => {
        const loaded = this.synth?.getVoices() || [];
        if (loaded.length > 0) {
          finish(loaded);
        }
      };

      try {
        if (typeof this.synth!.addEventListener === 'function') {
          this.synth!.addEventListener('voiceschanged', onVoicesChanged);
        } else {
          this.synth!.onvoiceschanged = onVoicesChanged;
        }
      } catch {}

      // Poll every 120ms for MIUI/ColorOS/FuntouchOS WebViews where voiceschanged may not fire reliably
      pollInterval = setInterval(() => {
        const loaded = this.synth?.getVoices() || [];
        if (loaded.length > 0) {
          finish(loaded);
        }
      }, 120);

      timeoutId = setTimeout(() => {
        finish(this.synth?.getVoices() || []);
      }, timeoutMs);
    });

    return this.voicesLoadingPromise;
  }

  /**
   * Find a warm, resonant female browser voice with STRICT language & accent separation.
   * - English ('en'): Neutral international English female voices ONLY (excludes en-IN and Indian/Hindi voice names).
   * - Hindi ('hi'): Natural Indian Hindi (hi-IN / hi) voices ONLY. Returns null if none installed — NEVER substitutes English!
   * - Assamese ('as'): Regional as/bn/hi voices ONLY. Returns null if none installed — NEVER substitutes English!
   * Normalizes underscore locales (e.g. hi_IN on Xiaomi/OPPO/Vivo Android TTS engines).
   */
  public static getPreferredVoice(
    lang: AppLanguage
  ): SpeechSynthesisVoice | null {
    if (!this.synth) return null;
    const voices = this.synth.getVoices();
    if (!voices || voices.length === 0) return null;

    const profile = getVoiceProfile(lang);
    const normLang = (v: SpeechSynthesisVoice) => (v.lang || '').replace(/_/g, '-').toLowerCase();
    const normName = (v: SpeechSynthesisVoice) => (v.name || '').toLowerCase();

    const isEligibleForProfile = (v: SpeechSynthesisVoice): boolean => {
      const vLang = normLang(v);
      const vName = normName(v);

      // Enforce explicit locale exclusions (e.g., exclude en-in for neutral international English, exclude en for Hindi)
      if (profile.excludedLocalePrefixes.some((ex) => vLang === ex || vLang.startsWith(`${ex}-`))) {
        return false;
      }
      // Enforce explicit voice name exclusions to avoid cross-accent bleed
      if (profile.excludedVoiceNameFragments.some((frag) => vName.includes(frag))) {
        return false;
      }
      // Must match one of the profile's allowed locale prefixes
      return profile.allowedLocalePrefixes.some(
        (prefix) => vLang === prefix || vLang.startsWith(`${prefix}-`) || vLang.startsWith(prefix)
      );
    };

    const eligibleVoices = voices.filter(isEligibleForProfile);
    if (eligibleVoices.length === 0) {
      // Strictly never fall back to a wrong-language voice (e.g. English for Hindi or Hindi for English)
      return null;
    }

    // 1. Prefer highest-quality named warm female voices in priority order
    for (const nameFrag of profile.preferredBrowserVoiceNames) {
      const matched = eligibleVoices.find((v) => normName(v).includes(nameFrag));
      if (matched) return matched;
    }

    // 2. Prefer exact locale match (e.g., en-us / en-gb for English, hi-in for Hindi)
    for (const prefix of profile.allowedLocalePrefixes) {
      const localeMatched = eligibleVoices.find(
        (v) => normLang(v) === prefix || normLang(v).startsWith(`${prefix}-`)
      );
      if (localeMatched) return localeMatched;
    }

    return eligibleVoices[0];
  }

  /**
   * Pre-fetches high-quality AI audio for a question and its options
   * Ensures zero-latency playback when reading begins.
   * If quota limits are reached, gently pauses prefetching and relies on browser SpeechSynthesis.
   */
  public static async prefetchQuestionAudio(
    question: ScreeningQuestion,
    lang: AppLanguage = 'hi',
    questionNumber: number = 1
  ): Promise<void> {
    try {
      // If currently in quota cooldown, skip speculative network requests
      if (Date.now() < this.ttsQuotaCooldownUntil) {
        return;
      }

      const speech = this.buildQuestionSpeech(question, { questionNumber, lang });
      const textsToFetch: string[] = [
        speech.questionSpokenText,
        ...speech.optionsSpoken.map((o) => o.spokenText),
        speech.fullNarrationText,
      ];

      // Fetch sequentially or bail if quota limited to avoid bursts of 429 errors
      for (const text of textsToFetch) {
        if (Date.now() < this.ttsQuotaCooldownUntil) break;
        const cacheKey = buildVoiceCacheKey(lang, text);
        if (this.audioBlobCache.has(cacheKey)) continue;

        try {
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text,
              lang,
              voiceName: this.getVoiceNameForLanguage(lang),
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.quotaLimited) {
              const retrySec = data.retryAfterSec || 30;
              this.ttsQuotaCooldownUntil = Date.now() + retrySec * 1000;
              break;
            }
            if (data.audioBase64) {
              this.cacheAudioUri(cacheKey, `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
            }
          }
        } catch {
          // Non-blocking prefetch error
          break;
        }
      }
    } catch (e) {
      // Background prefetch error is non-blocking
    }
  }

  /**
   * Returns a persistent shared HTMLAudioElement that retains mobile autoplay unlock
   * across async /api/tts fetches on Xiaomi, Redmi, POCO, OPPO, Vivo, Realme, Samsung, and iOS.
   */
  private static getSharedAudioElement(): HTMLAudioElement {
    if (!this.sharedAudioElement) {
      const el = new Audio();
      el.preload = 'auto';
      (el as any).playsInline = true;
      el.setAttribute('playsinline', 'true');
      el.setAttribute('webkit-playsinline', 'true');
      this.sharedAudioElement = el;
    }
    return this.sharedAudioElement;
  }

  /**
   * Play base64 audio data using the persistent pre-unlocked HTML5 Audio element with instant cancellation support
   */
  private static playAudioDataUri(
    dataUri: string,
    options: {
      speed?: VoiceSpeed;
      onStart?: () => void;
      onEnd?: () => void;
      onError?: () => void;
    } = {},
    speakToken?: number
  ): Promise<boolean> {
    return new Promise((resolve) => {
      // Guard against stale audio play if cancelled before starting
      if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
        options.onEnd?.();
        resolve(false);
        return;
      }

      try {
        // Explicitly force-mute the microphone during the entire duration of AI TTS playback
        VoiceService.forceMuteMicrophoneForTts();

        const audio = this.getSharedAudioElement();
        this.currentAudioElement = audio;

        // Clear any old handlers cleanly before setting the new clip
        audio.onplay = null;
        audio.onended = null;
        audio.onerror = null;
        try {
          audio.pause();
        } catch {}

        audio.src = dataUri;
        audio.volume = 1.0;
        const speed = options.speed || '1.0x';
        audio.playbackRate = SPEED_RATES[speed] || 1.0;
        try {
          audio.currentTime = 0;
        } catch {}

        let hasResolved = false;
        let hasStarted = false;
        let watchdogTimer: any = null;
        let startWatchdogTimer: any = null;

        const cleanupAndResolve = (isError = false) => {
          if (hasResolved) return;
          hasResolved = true;
          if (watchdogTimer) {
            clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
          if (startWatchdogTimer) {
            clearTimeout(startWatchdogTimer);
            startWatchdogTimer = null;
          }
          this.currentAudioResolver = null;
          if (this.currentAudioElement === audio) {
            this.currentAudioElement = null;
          }
          try {
            audio.onplay = null;
            audio.onended = null;
            audio.onerror = null;
            audio.pause();
            audio.currentTime = 0;
          } catch {
            // ignore
          }
          if (isError) {
            options.onError?.();
          } else {
            options.onEnd?.();
          }
          // Restore microphone listening immediately after TTS playback completes
          VoiceService.unmuteMicrophoneAfterTts();
          resolve(!isError);
        };

        this.currentAudioResolver = () => cleanupAndResolve(false);

        // Startup watchdog (4.5s) in case an OEM Android browser silently stalls audio.play() without rejecting
        startWatchdogTimer = setTimeout(() => {
          if (!hasStarted && !hasResolved) {
            console.warn('[VoiceService] HTML5 Audio start watchdog expired on mobile browser');
            cleanupAndResolve(true);
          }
        }, 4500);

        // Safety watchdog: estimates audio length from base64 dataUri and resolves if onended doesn't fire
        const estimatedDurationMs = Math.max(30000, Math.ceil(dataUri.length * 0.12) + 12000);
        watchdogTimer = setTimeout(() => {
          cleanupAndResolve(false);
        }, estimatedDurationMs);

        audio.onplay = () => {
          hasStarted = true;
          if (startWatchdogTimer) {
            clearTimeout(startWatchdogTimer);
            startWatchdogTimer = null;
          }
          if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
            cleanupAndResolve(false);
            return;
          }
          this.isAudioUnlocked = true;
          options.onStart?.();
        };

        audio.onended = () => {
          cleanupAndResolve(false);
        };

        audio.onerror = (e) => {
          console.warn('[VoiceService] HTML5 Audio error event:', e);
          cleanupAndResolve(true);
        };

        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              // Ensure rate is applied on Android browsers that reset playbackRate on play()
              try {
                audio.playbackRate = SPEED_RATES[speed] || 1.0;
              } catch {}
            })
            .catch((err) => {
              console.warn('[VoiceService] HTML5 Audio play() rejected or blocked by autoplay:', err);
              cleanupAndResolve(true);
            });
        }
      } catch (err) {
        console.warn('[VoiceService] Audio initialization exception:', err);
        options.onError?.();
        VoiceService.unmuteMicrophoneAfterTts();
        resolve(false);
      }
    });
  }

  /**
   * Splits long text into natural sentence chunks (<= 175 chars) so Android Chrome, MIUI/HyperOS,
   * OPPO ColorOS, Vivo FuntouchOS, and Realme UI TTS engines never drop or stall mid-sentence.
   */
  private static splitTextForMobileSynth(text: string, maxChunkLen: number = 175): string[] {
    const normalized = text.replace(/\s+/g, ' ').trim();
    if (!normalized) return [];
    if (normalized.length <= maxChunkLen) return [normalized];

    const rawSentences = normalized.split(/(?<=[.?!।])\s+/);
    const chunks: string[] = [];
    let current = '';

    for (const sentence of rawSentences) {
      if (!sentence) continue;
      if (sentence.length > maxChunkLen) {
        if (current) {
          chunks.push(current.trim());
          current = '';
        }
        // Further break long clause on commas/colons/semicolons
        const subParts = sentence.split(/(?<=[,;:])\s+/);
        for (const sub of subParts) {
          if ((current + ' ' + sub).trim().length > maxChunkLen && current) {
            chunks.push(current.trim());
            current = sub;
          } else {
            current = current ? `${current} ${sub}` : sub;
          }
        }
      } else if ((current + ' ' + sentence).trim().length > maxChunkLen && current) {
        chunks.push(current.trim());
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }

    if (current.trim()) {
      chunks.push(current.trim());
    }
    return chunks.length > 0 ? chunks : [normalized];
  }

  /**
   * Speaks a single utterance chunk via browser SpeechSynthesis with startup watchdog & Android keepalive
   */
  private static speakSingleBrowserChunk(
    chunk: string,
    options: {
      speed?: VoiceSpeed;
      lang?: AppLanguage;
      pitch?: number;
      volume?: number;
      onStart?: () => void;
    },
    speakToken?: number,
    isFirstChunk: boolean = true
  ): Promise<'ok' | 'cancelled' | 'error' | 'unsupported_lang'> {
    return new Promise((resolve) => {
      if (!this.synth || (speakToken !== undefined && this.activeSpeakToken !== speakToken)) {
        resolve('cancelled');
        return;
      }

      const lang = options.lang || this.currentLang || 'hi';
      const profile = getVoiceProfile(lang);
      const installedVoices = this.synth.getVoices() || [];
      const voice = this.getPreferredVoice(lang);

      // Strict language separation guard: if the device exposes a voice list and has NO voice matching
      // the selected language profile, refuse to substitute a wrong-language voice (e.g. English for Hindi).
      if (installedVoices.length > 0 && !voice) {
        console.warn(
          `[VoiceService] No native ${profile.locale} browser voice installed; skipping cross-language SpeechSynthesis substitution.`
        );
        resolve('unsupported_lang');
        return;
      }

      try {
        if (this.synth.paused) {
          this.synth.resume();
        }
      } catch {}

      const utterance = new SpeechSynthesisUtterance(chunk);
      this.currentUtterance = utterance;
      this.activeUtterances.add(utterance);

      const speed = options.speed || 'normal';
      utterance.rate = speed === 'normal' ? 0.95 : SPEED_RATES[speed] || 0.95;
      utterance.pitch = options.pitch ?? 1.0;
      utterance.volume = options.volume !== undefined ? Math.min(1.0, Math.max(0.1, options.volume)) : 1.0;
      utterance.lang = profile.locale;

      if (voice) utterance.voice = voice;

      let hasResolved = false;
      let hasStarted = false;
      let startWatchdog: any = null;
      let maxWatchdog: any = null;
      let keepAliveInterval: any = null;

      const finish = (outcome: 'ok' | 'cancelled' | 'error' | 'unsupported_lang') => {
        if (hasResolved) return;
        hasResolved = true;
        if (startWatchdog) clearTimeout(startWatchdog);
        if (maxWatchdog) clearTimeout(maxWatchdog);
        if (keepAliveInterval) clearInterval(keepAliveInterval);
        this.activeUtterances.delete(utterance);
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
        }
        utterance.onstart = null;
        utterance.onend = null;
        utterance.onerror = null;
        resolve(outcome);
      };

      // Android OEM / iOS Safari startup watchdog: if onstart doesn't fire within 2.4s, treat as blocked/stalled
      startWatchdog = setTimeout(() => {
        if (!hasStarted && !hasResolved) {
          if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
            finish('cancelled');
            return;
          }
          // On some Xiaomi/Vivo devices, speechSynthesis.speaking is true even if onstart event was suppressed
          if (this.synth?.speaking) {
            hasStarted = true;
            if (isFirstChunk) options.onStart?.();
            return;
          }
          try {
            this.synth?.cancel();
          } catch {}
          finish('error');
        }
      }, 2400);

      // Upper-bound duration watchdog so queue never hangs indefinitely
      const maxDurationMs = Math.max(4500, chunk.length * 105 + 3500);
      maxWatchdog = setTimeout(() => {
        finish(hasStarted ? 'ok' : 'error');
      }, maxDurationMs);

      // Android Chrome & Chromium OEM keepalive to prevent 15s TTS freeze
      if (!this.isIOS()) {
        keepAliveInterval = setInterval(() => {
          if (hasStarted && !hasResolved && this.synth?.speaking && !this.synth?.paused) {
            try {
              this.synth.resume();
            } catch {}
          }
        }, 5000);
      }

      utterance.onstart = () => {
        if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
          finish('cancelled');
          return;
        }
        hasStarted = true;
        if (startWatchdog) {
          clearTimeout(startWatchdog);
          startWatchdog = null;
        }
        if (isFirstChunk) {
          options.onStart?.();
        }
      };

      utterance.onend = () => {
        finish('ok');
      };

      utterance.onerror = (e: any) => {
        const errName = e?.error || '';
        if (errName === 'canceled' || errName === 'interrupted') {
          finish('cancelled');
          return;
        }
        console.warn('Browser SpeechSynthesis error:', errName || e);
        finish('error');
      };

      try {
        this.synth.speak(utterance);
      } catch (err) {
        console.warn('synth.speak() exception:', err);
        finish('error');
      }
    });
  }

  /**
   * Browser SpeechSynthesis fallback when offline or AI TTS is unavailable.
   * Awaits voice list readiness on Android OEMs and speaks chunk-by-chunk for 100% reliability.
   */
  public static async speakWithBrowserSynth(
    text: string,
    options: {
      speed?: VoiceSpeed;
      lang?: AppLanguage;
      pitch?: number;
      volume?: number;
      onStart?: () => void;
      onEnd?: () => void;
      onError?: () => void;
    } = {},
    speakToken?: number
  ): Promise<void> {
    if (!this.synth || (speakToken !== undefined && this.activeSpeakToken !== speakToken)) {
      options.onEnd?.();
      return;
    }

    // Explicitly force-mute the microphone during the entire duration of browser speech synthesis
    VoiceService.forceMuteMicrophoneForTts();

    try {
      // Ensure Android/iOS voice registry is populated before speaking
      await this.ensureVoicesLoaded(1200);
      if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
        options.onEnd?.();
        return;
      }

      const chunks = this.splitTextForMobileSynth(text, this.isAndroid() ? 155 : 220);
      let startedNotified = false;

      for (let i = 0; i < chunks.length; i++) {
        if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
          options.onEnd?.();
          return;
        }

        let outcome = await this.speakSingleBrowserChunk(
          chunks[i],
          {
            ...options,
            onStart: () => {
              if (!startedNotified) {
                startedNotified = true;
                options.onStart?.();
              }
            },
          },
          speakToken,
          i === 0
        );

        // One clean retry on first chunk if Android OEM TTS needed a cancel/resume nudge
        if (outcome === 'error' && i === 0 && (speakToken === undefined || this.activeSpeakToken === speakToken)) {
          try {
            this.synth.cancel();
            this.synth.resume();
          } catch {}
          await new Promise((r) => setTimeout(r, 120));
          if (speakToken !== undefined && this.activeSpeakToken !== speakToken) {
            options.onEnd?.();
            return;
          }
          outcome = await this.speakSingleBrowserChunk(
            chunks[i],
            {
              ...options,
              onStart: () => {
                if (!startedNotified) {
                  startedNotified = true;
                  options.onStart?.();
                }
              },
            },
            speakToken,
            true
          );
        }

        if (outcome === 'cancelled' || outcome === 'unsupported_lang') {
          options.onEnd?.();
          return;
        }
        if (outcome === 'error') {
          options.onError?.();
          return;
        }
      }

      options.onEnd?.();
    } finally {
      // Restore microphone listening immediately after TTS completes
      VoiceService.unmuteMicrophoneAfterTts();
    }
  }

  /**
   * Speak a sentence with natural pauses and rate control.
   * Uses Gemini AI TTS (gemini-3.8-flash-lite-tts) with dedicated English ('Kore') and Hindi ('Zephyr') profiles,
   * with strict same-language browser SpeechSynthesis fallback (never substituting wrong-accent voices).
   */
  public static async speak(
    text: string,
    options: {
      speed?: VoiceSpeed;
      lang?: AppLanguage;
      pitch?: number;
      volume?: number;
      onStart?: () => void;
      onEnd?: () => void;
      onError?: () => void;
    } = {}
  ): Promise<void> {
    // 1. Immediately stop any currently playing individual audio element or speech
    this.stopCurrentAudioPlayback();

    if (!text || !text.trim()) {
      options.onEnd?.();
      return;
    }

    const speakToken = this.activeSpeakToken;
    const trimmed = text.trim();
    const lang = options.lang || this.currentLang || 'hi';
    const cacheKey = buildVoiceCacheKey(lang, trimmed);

    // Suppress premature onError during HTML5 Audio attempts so fallback to browser synth runs cleanly without double-retrying
    const audioOnlyOptions = {
      speed: options.speed,
      onStart: options.onStart,
      onEnd: options.onEnd,
    };

    // 2. Check client memory cache
    if (this.audioBlobCache.has(cacheKey)) {
      const dataUri = this.audioBlobCache.get(cacheKey)!;
      if (this.activeSpeakToken !== speakToken) return;
      const cachedPlayed = await this.playAudioDataUri(dataUri, audioOnlyOptions, speakToken);
      if (cachedPlayed) return;
      if (this.activeSpeakToken !== speakToken) return;
      console.warn('[VoiceService] Cached HTML5 Audio playback blocked or failed. Attempting browser synth fallback...');
    }

    // 3. Request AI TTS from server if not in active quota cooldown
    if (Date.now() >= this.ttsQuotaCooldownUntil) {
      try {
        const controller = new AbortController();
        this.activeTtsAbortController = controller;

        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed,
            lang,
            voiceName: this.getVoiceNameForLanguage(lang),
          }),
          signal: controller.signal,
        });

        if (this.activeTtsAbortController === controller) {
          this.activeTtsAbortController = null;
        }

        if (this.activeSpeakToken !== speakToken) {
          return;
        }

        if (response.ok) {
          const json = await response.json();
          if (this.activeSpeakToken !== speakToken) {
            return;
          }
          if (json.quotaLimited) {
            const retrySec = json.retryAfterSec || 30;
            this.ttsQuotaCooldownUntil = Date.now() + retrySec * 1000;
          } else if (json.audioBase64 && !json.fallback) {
            const dataUri = `data:${json.mimeType || 'audio/wav'};base64,${json.audioBase64}`;
            this.cacheAudioUri(cacheKey, dataUri);
            if (this.activeSpeakToken !== speakToken) {
              return;
            }
            const playedSuccessfully = await this.playAudioDataUri(dataUri, audioOnlyOptions, speakToken);
            if (playedSuccessfully) {
              return;
            }
            if (this.activeSpeakToken !== speakToken) {
              return;
            }
            console.warn('[VoiceService] HTML5 Audio playback blocked or failed. Attempting browser SpeechSynthesis fallback...');
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || this.activeSpeakToken !== speakToken) {
          return;
        }
        console.warn('AI TTS fetch failed; proceeding to browser SpeechSynthesis fallback:', err);
      }
    }

    if (this.activeSpeakToken !== speakToken) {
      return;
    }

    // 4. Reliable fallback to browser SpeechSynthesis (fires options.onError only if BOTH engines fail/block)
    return this.speakWithBrowserSynth(trimmed, options, speakToken);
  }

  /**
   * Smooth, natural sequence reading for HAM-D and HAM-A:
   * 1. Read complete question
   * 2. Pause briefly (350ms)
   * 3. Read Option 1
   * 4. Pause briefly (300ms)
   * 5. Read Option 2...
   * 6. Continue until all options read
   * 7. Stop speaking and wait for the patient to respond (LISTENING)
   *
   * Completely avoids unnecessary filler phrases or conversational commentary.
   * Tracks exact interruption phase & option index.
   */
  public static async readAssessmentSequence(
    options: ReadAssessmentSequenceOptions
  ): Promise<void> {
    const {
      question,
      questionNumber,
      lang,
      speed,
      simplified,
      startPhase = 'question',
      startOptionIndex = 0,
      onPhaseChange,
      onOptionHighlight,
      onInterrupted,
    } = options;

    // Reset any previous sequence without triggering an interruption event
    this.cancel(false);

    const token = ++this.activeSequenceToken;
    this.currentQuestionBeingRead = question;
    this.onInterruptedCallback = onInterrupted || null;
    this.activeSequenceOptions = options;
    this.isSequencePaused = false;

    const qNum =
      questionNumber ??
      options.questionNumber ??
      (question.question_id ? parseInt(question.question_id.replace(/\D/g, ''), 10) || 1 : 1);
    this.activeSequenceQuestionNumber = qNum;

    // Build the complete narration object using centralized builder
    const speech = this.buildQuestionSpeech(question, {
      questionNumber: qNum,
      lang,
      simplified,
    });

    console.log(`[VoiceService] Starting readAssessmentSequence: Question ${qNum} (startPhase: ${startPhase}, startIndex: ${startPhase === 'option' ? startOptionIndex : 0}, totalOptions: ${speech.optionsSpoken.length})`);

    // Parallel background prefetch of all options so transitions between options are immediate
    this.prefetchQuestionOptions(question, lang, qNum);

    // Step 1: Read complete question if starting from question phase
    if (startPhase === 'question') {
      this.currentReadingPhase = 'question';
      this.currentOptionIndexBeingRead = 0;
      onPhaseChange?.('reading_question');
      onOptionHighlight?.(undefined, undefined);

      await this.speak(speech.questionSpokenText, { speed, lang });
      if (token !== this.activeSequenceToken) return;

      // Step 2: Brief natural pause between question and options (350ms)
      await this.pause(350);
      if (token !== this.activeSequenceToken) return;
    }

    // Step 3: Read each option sequentially in exact displayed order ("Option 1", "Option 2", ...)
    this.currentReadingPhase = 'option';
    onPhaseChange?.('reading_options');

    const startIndex = startPhase === 'option' ? Math.max(0, startOptionIndex) : 0;
    for (let i = startIndex; i < speech.optionsSpoken.length; i++) {
      if (token !== this.activeSequenceToken) {
        console.log(`[VoiceService] Sequence token mismatch; stopping at option ${i}.`);
        return;
      }

      this.currentOptionIndexBeingRead = i;
      const optItem = speech.optionsSpoken[i];
      console.log(`[VoiceService] Reading option ${optItem.letter} (${i + 1}/${speech.optionsSpoken.length}): "${optItem.spokenText}"`);
      onOptionHighlight?.(optItem.optionId, i);

      await this.speak(optItem.spokenText, { speed, lang });
      if (token !== this.activeSequenceToken) {
        console.log(`[VoiceService] Sequence token mismatch after option ${optItem.letter}; aborting.`);
        return;
      }

      // Step 4: Brief natural pause between options (300ms)
      if (i < speech.optionsSpoken.length - 1) {
        await this.pause(300);
        if (token !== this.activeSequenceToken) return;
      }
    }

    console.log(`[VoiceService] Finished all ${speech.optionsSpoken.length} options for Question ${qNum}.`);

    // Completed smoothly without interruption
    if (token === this.activeSequenceToken) {
      this.currentReadingPhase = null;
      this.currentQuestionBeingRead = null;
      this.onInterruptedCallback = null;
      this.isSequencePaused = false;
      onOptionHighlight?.(undefined, undefined);
      onPhaseChange?.('listening');
    }
  }

  /**
   * Pre-fetches all answer options for a question in parallel so playback between options has 0ms latency.
   */
  public static prefetchQuestionOptions(
    question: ScreeningQuestion,
    lang: AppLanguage = 'hi',
    questionNumber: number = 1
  ): void {
    if (Date.now() < this.ttsQuotaCooldownUntil) return;
    try {
      const speech = this.buildQuestionSpeech(question, { questionNumber, lang });
      for (const opt of speech.optionsSpoken) {
        const cacheKey = buildVoiceCacheKey(lang, opt.spokenText);
        if (this.audioBlobCache.has(cacheKey)) continue;

        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: opt.spokenText,
            lang,
            voiceName: this.getVoiceNameForLanguage(lang),
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.audioBase64 && !data.fallback) {
              this.cacheAudioUri(
                cacheKey,
                `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`
              );
            }
          })
          .catch(() => {});
      }
    } catch {}
  }

  /**
   * Pause active reading sequence and store the exact position for resumption
   */
  public static pauseSequence(): AssessmentInterruptionPoint | null {
    if (!this.currentQuestionBeingRead) {
      this.isSequencePaused = true;
      this.cancel(false);
      return null;
    }
    const point: AssessmentInterruptionPoint = {
      phase: this.currentReadingPhase || 'question',
      optionIndex: this.currentOptionIndexBeingRead,
      optionId: this.currentQuestionBeingRead.options[this.currentOptionIndexBeingRead]?.option_id,
      questionId: this.currentQuestionBeingRead.question_id,
    };
    this.lastInterruptionPoint = point;
    this.isSequencePaused = true;
    this.cancel(false);
    return point;
  }

  /**
   * Resume reading sequence from paused position
   */
  public static async resumeSequence(
    overrideOptions?: Partial<ReadAssessmentSequenceOptions>
  ): Promise<void> {
    if (!this.activeSequenceOptions) return;
    this.isSequencePaused = false;
    const point = this.lastInterruptionPoint;
    const startPhase = point ? point.phase : 'question';
    const startOptionIndex = point ? point.optionIndex : 0;

    await this.readAssessmentSequence({
      ...this.activeSequenceOptions,
      ...overrideOptions,
      startPhase,
      startOptionIndex,
    });
  }

  /**
   * Replay active question and all options from Step 1
   */
  public static async replaySequence(
    overrideOptions?: Partial<ReadAssessmentSequenceOptions>
  ): Promise<void> {
    if (!this.activeSequenceOptions) return;
    this.isSequencePaused = false;
    this.lastInterruptionPoint = null;

    await this.readAssessmentSequence({
      ...this.activeSequenceOptions,
      ...overrideOptions,
      startPhase: 'question',
      startOptionIndex: 0,
    });
  }

  /**
   * Stop sequence reading completely
   */
  public static stopSequence(): void {
    this.isSequencePaused = false;
    this.lastInterruptionPoint = null;
    this.cancel(false);
  }

  public static isPausedSequence(): boolean {
    return this.isSequencePaused;
  }

  /**
   * Backward-compatible wrapper for speakQuestionWithOptions
   */
  public static async speakQuestionWithOptions(
    question: ScreeningQuestion,
    lang: AppLanguage,
    speed: VoiceSpeed,
    simplified: boolean,
    onProgress: (phase: string, currentOptionId?: number) => void,
    isInterruptedCheck: () => boolean
  ): Promise<void> {
    return this.readAssessmentSequence({
      question,
      lang,
      speed,
      simplified,
      onPhaseChange: (p) => onProgress(p),
      onOptionHighlight: (optId) => onProgress('reading_option', optId),
      onInterrupted: () => {},
    });
  }

  /**
   * Pause utility for natural pacing
   */
  public static pause(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Stop currently playing audio or speech element without cancelling an active assessment sequence.
   */
  public static stopCurrentAudioPlayback(): void {
    // 1. Immediately pause and destroy any current HTML5 Audio element FIRST
    const activeAudio = this.currentAudioElement;
    this.currentAudioElement = null;
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
        activeAudio.src = '';
        activeAudio.load();
      } catch (e) {
        // ignore
      }
      activeAudio.onplay = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
    }

    // 2. Resolve pending audio promise so callers unblock immediately
    if (this.currentAudioResolver) {
      const resolver = this.currentAudioResolver;
      this.currentAudioResolver = null;
      resolver();
    }

    // 3. Invalidate active speak token & abort in-flight TTS fetch
    this.activeSpeakToken++;
    if (this.activeTtsAbortController) {
      try {
        this.activeTtsAbortController.abort();
      } catch (e) {
        // ignore
      }
      this.activeTtsAbortController = null;
    }

    // 4. Immediately stop browser SpeechSynthesis unconditionally (avoids Chrome/Safari stale speaking flag)
    if (this.synth) {
      if (this.currentUtterance) {
        this.currentUtterance.onstart = null;
        this.currentUtterance.onend = null;
        this.currentUtterance.onerror = null;
        this.activeUtterances.delete(this.currentUtterance);
        this.currentUtterance = null;
      }
      this.activeUtterances.forEach((utt) => {
        utt.onstart = null;
        utt.onend = null;
        utt.onerror = null;
      });
      this.activeUtterances.clear();
      try {
        this.synth.cancel();
      } catch (e) {
        // ignore
      }
    }

    this.isTtsSpeaking = false;
    this.isAudioPausedByInterruption = false;
  }

  /**
   * Cleanly pauses currently playing audio/speech without discarding position (for calls/tab switches/screen lock)
   */
  public static pauseActivePlayback(): boolean {
    let didPause = false;
    if (this.currentAudioElement && !this.currentAudioElement.paused && !this.currentAudioElement.ended) {
      try {
        this.currentAudioElement.pause();
        this.isAudioPausedByInterruption = true;
        didPause = true;
      } catch {}
    } else if (this.synth && this.synth.speaking && !this.synth.paused) {
      try {
        this.synth.pause();
        this.isAudioPausedByInterruption = true;
        didPause = true;
      } catch {}
    }
    return didPause;
  }

  /**
   * Resumes audio/speech paused by an interruption from the exact paused timestamp without replaying from start
   */
  public static async resumeActivePlayback(): Promise<boolean> {
    if (this.currentAudioElement && this.currentAudioElement.paused && !this.currentAudioElement.ended && this.currentAudioElement.src) {
      try {
        this.isAudioPausedByInterruption = false;
        const p = this.currentAudioElement.play();
        if (p !== undefined) {
          await p;
        }
        return true;
      } catch {
        this.isAudioPausedByInterruption = true;
        return false;
      }
    }
    if (this.synth && this.synth.paused) {
      try {
        this.synth.resume();
        this.isAudioPausedByInterruption = false;
        return true;
      } catch {
        return false;
      }
    }
    this.isAudioPausedByInterruption = false;
    return false;
  }

  /**
   * Releases microphone hardware tracks and Web Audio analyser resources when leaving Voice Mode or pages
   */
  public static releaseMicrophoneResources(): void {
    this.stopServerAudioFallback(true);
    if (this.audioMeterAnimFrame) {
      cancelAnimationFrame(this.audioMeterAnimFrame);
      this.audioMeterAnimFrame = null;
    }
    if (this.isolationPipeline) {
      try {
        this.isolationPipeline.cleanup();
      } catch {}
      this.isolationPipeline = null;
    }
    if (this.micStream) {
      try {
        this.micStream.getTracks().forEach((track) => track.stop());
      } catch {}
      this.micStream = null;
    }
    this.analyser = null;
    this.notifyAudioLevel(0);
  }

  /**
   * Cancel ongoing speech immediately (Barge-in / user interruption)
   * Captures the exact phase and option index if interrupted during active sequence.
   * Stops both HTML5 Audio and browser SpeechSynthesis instantaneously (0ms latency).
   */
  public static cancel(triggerInterruptionCallback = true): void {
    if (this.currentReadingPhase && this.currentQuestionBeingRead) {
      const point: AssessmentInterruptionPoint = {
        phase: this.currentReadingPhase,
        optionIndex: this.currentOptionIndexBeingRead,
        optionId: this.currentQuestionBeingRead.options[this.currentOptionIndexBeingRead]?.option_id,
        questionId: this.currentQuestionBeingRead.question_id,
      };
      this.lastInterruptionPoint = point;
      const cb = this.onInterruptedCallback;
      this.currentReadingPhase = null;
      this.currentQuestionBeingRead = null;
      this.activeSequenceToken++;
      if (triggerInterruptionCallback && cb) {
        cb(point);
      }
    } else {
      this.activeSequenceToken++;
    }

    this.stopCurrentAudioPlayback();
  }

  public static getLastInterruptionPoint(): AssessmentInterruptionPoint | null {
    return this.lastInterruptionPoint;
  }

  public static clearInterruptionPoint(): void {
    this.lastInterruptionPoint = null;
  }

  /**
   * Spoken Continuation Prompt:
   * “Would you like me to continue reading the question and answer options? Please say ‘Yes’ or ‘No’.”
   */
  public static async speakContinuationPrompt(
    lang: AppLanguage,
    speed: VoiceSpeed
  ): Promise<void> {
    const text =
      lang === 'hi'
        ? "क्या आप चाहते हैं कि मैं सवाल और विकल्प पढ़ना जारी रखूँ? कृपया 'हाँ' या 'नहीं' कहें।"
        : lang === 'as'
        ? "আপুনি বিচাৰে নেকি যে মই প্ৰশ্ন আৰু বিকল্পবোৰ পঢ়ি যাওঁ? অনুগ্ৰহ কৰি 'হয়' বা 'নহয়' কওক।"
        : "Would you like me to continue reading the question and answer options? Please say 'Yes' or 'No'.";
    await this.speak(text, { speed, lang });
  }

  /**
   * Spoken Clarification Prompt:
   * “Please say ‘Yes’ to continue or ‘No’ to stop.”
   */
  public static async speakClarificationPrompt(
    lang: AppLanguage,
    speed: VoiceSpeed
  ): Promise<void> {
    const text =
      lang === 'hi'
        ? "कृपया जारी रखने के लिए 'हाँ' या रोकने के लिए 'नहीं' कहें।"
        : lang === 'as'
        ? "অব্যাহত ৰাখিবলৈ 'হয়' বা বন্ধ কৰিবলৈ 'নহয়' কওক।"
        : "Please say 'Yes' to continue or 'No' to stop.";
    await this.speak(text, { speed, lang });
  }

  /**
   * Affirmation when user confirms 'Yes'
   */
  public static async speakConfirmationAffirmation(
    lang: AppLanguage,
    speed: VoiceSpeed
  ): Promise<void> {
    const text =
      lang === 'hi'
        ? 'ठीक है, आगे पढ़ रही हूँ।'
        : lang === 'as'
        ? 'ঠিক আছে, পঢ়ি গৈ আছোঁ।'
        : 'Continuing.';
    await this.speak(text, { speed, lang });
  }

  /**
   * Acknowledgment when user says 'No'
   */
  public static async speakPausedAcknowledgment(
    lang: AppLanguage,
    speed: VoiceSpeed
  ): Promise<void> {
    const text =
      lang === 'hi'
        ? 'समझ गई। मैं यहीं प्रतीक्षा करूँगी। आप कभी भी उत्तर चुन सकते हैं या दोबारा पढ़ने को कह सकते हैं।'
        : lang === 'as'
        ? 'বুজি পালোঁ। মই ইয়াতেই অপেক্ষা কৰিম। আপুনি উত্তৰ বাছি ল’ব পাৰে বা পুনৰ পঢ়িবলৈ ক’ব পাৰে।'
        : 'Understood. I will wait here. You can select an answer or ask me to read again whenever you are ready.';
    await this.speak(text, { speed, lang });
  }

  public static isSpeaking(): boolean {
    const isAudioPlaying = !!(
      this.currentAudioElement &&
      !this.currentAudioElement.paused &&
      !this.currentAudioElement.ended &&
      this.currentAudioElement.currentTime > 0
    );
    const isSynthPlaying = !!(
      this.synth &&
      (this.currentUtterance !== null || this.activeUtterances.size > 0) &&
      (this.synth.speaking || this.synth.pending)
    );
    return isAudioPlaying || isSynthPlaying || this.currentReadingPhase !== null || this.isTtsSpeaking;
  }

  /**
   * Silence Management with Empathetic Progression:
   * 1. Allow an 8.5s quiet window (user requirement: 8-10 seconds) without rushing.
   * 2. First prompt: Gentle notice asking the test taker to speak again or tap a choice.
   * 3. Follow-up prompt (after another 8.5s): Offer to read question and options again.
   * 4. Cap at 2 prompts; do not repeatedly speak over the patient.
   */
  public static startSilenceWatch(
    lang: AppLanguage,
    speed: VoiceSpeed,
    onSilencePrompt: (message: string) => void
  ): void {
    this.clearSilenceWatch();
    this.silenceCount = 0;

    const checkInterval = () => {
      // 8500ms (8.5 seconds) - within the user's 8 to 10 seconds range
      this.silenceTimer = setTimeout(async () => {
        this.silenceCount++;

        let promptText = '';
        if (this.silenceCount === 1) {
          promptText =
            lang === 'hi'
              ? 'मैंने आपका उत्तर सुना नहीं। कृपया अपना उत्तर बोलें (जैसे "विकल्प 1" या "विकल्प 2") या स्क्रीन पर विकल्प चुनें।'
              : lang === 'as'
              ? 'মই আপোনাৰ উত্তৰটো শুনিবলৈ নাপালোঁ। অনুগ্ৰহ কৰি আপোনাৰ উত্তৰ কওক (যেনে "বিকল্প ১" বা "বিকল্প ২") বা স্ক্ৰীনত বাছক।'
              : "I didn't catch your response. Please say your answer (e.g. 'Option 1', 'Option 2') or tap any choice on screen.";
        } else if (this.silenceCount === 2) {
          promptText =
            lang === 'hi'
              ? 'क्या आपको थोड़ा और समय चाहिए, या आप चाहते हैं कि मैं सवाल और विकल्प फिर से पढ़ूँ?'
              : lang === 'as'
              ? 'আপোনাক অলপ অধিক সময় লাগিব নেকি, নে মই প্ৰশ্ন আৰু বিকল্পবোৰ পুনৰ পঢ়িম?'
              : 'Would you like a little more time, or would you prefer me to read the question and options again?';
        }

        if (promptText) {
          onSilencePrompt(promptText);
          const wasListening = this.shouldKeepListening;
          if (wasListening && this.recognition) {
            try {
              this.recognition.abort();
            } catch {}
          }
          await this.speak(promptText, { speed, lang });
          if (wasListening && this.lastResultCb && this.lastErrorCb) {
            this.startListening(this.currentLang, this.lastResultCb, this.lastErrorCb);
          }
        }

        // Only schedule second prompt if this was prompt 1.
        // Cap at 2 reminders to never generate an endless sequence of reminders.
        if (this.silenceCount < 2) {
          checkInterval();
        }
      }, 8500);
    };

    checkInterval();
  }

  /**
   * Extends the quiet waiting window when the patient asks for more time (Rule 4 & 6)
   */
  public static extendSilenceWindowForPatient(
    lang: AppLanguage,
    speed: VoiceSpeed,
    onAck: (message: string) => void
  ): void {
    this.clearSilenceWatch();
    const ack =
      lang === 'hi'
        ? 'बिल्कुल, आप जितना समय चाहें लें। मैं शांत रहकर आपकी प्रतीक्षा करूंगी।'
        : lang === 'as'
        ? 'নিশ্চয়, যিমান সময় লাগে লওক। আপুনি সাজু নোহোৱালৈকে মই অপেক্ষা কৰিম।'
        : "Take all the time you need. I'll wait quietly until you're ready.";
    onAck(ack);
    this.speak(ack, { speed, lang });

    // Give an extended 40s quiet window before any further follow-up
    this.silenceTimer = setTimeout(() => {
      this.startSilenceWatch(lang, speed, onAck);
    }, 40000);
  }

  public static clearSilenceWatch(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    this.silenceCount = 0;
  }

  /**
   * Request explicit microphone permissions and start audio level monitoring
   */
  public static async requestMicrophoneAccess(): Promise<{
    granted: boolean;
    error?: string;
  }> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return {
        granted: false,
        error: 'Microphone API is not supported in this browser. Please use Chrome or Edge, or select choices on screen.',
      };
    }

    try {
      let stream: MediaStream;
      try {
        const constraints = VoiceIsolationProcessor.getAudioConstraints();
        stream = await navigator.mediaDevices.getUserMedia({
          audio: constraints as any,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
      }

      this.micStream = stream;
      this.initAudioAnalyser(stream);
      return { granted: true };
    } catch (err: any) {
      console.warn('Microphone permission not granted:', err);
      let errorMsg = 'Microphone permission was not granted. Please check browser permissions.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        if (VoiceService.isIOS()) {
          errorMsg = 'Microphone access is blocked. On iPhone/iPad: tap the "aA" or website settings icon in your Safari address bar > Website Settings > Microphone > Allow, then tap to retry.';
        } else if (VoiceService.isAndroid()) {
          errorMsg = 'Microphone access is blocked. In Chrome on Android: tap the lock or tune icon in the address bar > Permissions > Microphone > Allow, then tap to retry.';
        } else {
          errorMsg = 'Microphone access is blocked. Please click the lock or camera icon in your browser address bar and set Microphone to "Allow".';
        }
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errorMsg = 'No microphone device was detected on your phone, tablet, or computer. Please tap choices on screen.';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        errorMsg = 'Microphone is already in use by another application. Please close other audio apps and try again.';
      }
      return {
        granted: false,
        error: errorMsg,
      };
    }
  }

  /**
   * Initialize Web Audio API Analyser & Voice Isolation Pipeline for real-time volume detection (0 - 100%)
   * Focuses strictly on human vocal frequencies (85Hz - 3400Hz) and suppresses outside ambient noise.
   */
  private static initAudioAnalyser(stream: MediaStream): void {
    try {
      if (this.audioContext && this.audioContext.state === 'suspended') {
        this.audioContext.resume();
      }

      if (!this.audioContext) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        this.audioContext = new AudioCtx();
      }

      if (this.isolationPipeline) {
        this.isolationPipeline.cleanup();
        this.isolationPipeline = null;
      }

      const source = this.audioContext.createMediaStreamSource(stream);
      
      // Build voice isolation filter & noise reduction pipeline
      this.isolationPipeline = VoiceIsolationProcessor.createFilterPipeline(
        this.audioContext,
        source
      );
      this.analyser = this.isolationPipeline.analyserNode;

      const checkVolume = () => {
        if (!this.isolationPipeline) return;
        
        const metrics = this.isolationPipeline.getMetrics();
        // Use human vocal energy percentage
        const normalized = metrics.vocalEnergy;

        // Notify subscribers for visual audio meter / VU display
        for (const cb of this.audioLevelCallbacks) {
          cb(normalized);
        }

        this.audioMeterAnimFrame = requestAnimationFrame(checkVolume);
      };

      if (this.audioMeterAnimFrame) {
        cancelAnimationFrame(this.audioMeterAnimFrame);
      }
      this.audioMeterAnimFrame = requestAnimationFrame(checkVolume);
    } catch (err) {
      console.warn('Web Audio Analyser & Voice Isolation init error:', err);
    }
  }

  public static onAudioLevel(callback: (level: number) => void): () => void {
    this.audioLevelCallbacks.add(callback);
    return () => {
      this.audioLevelCallbacks.delete(callback);
    };
  }

  public static onListeningState(callback: (listening: boolean) => void): () => void {
    this.stateCallbacks.add(callback);
    return () => {
      this.stateCallbacks.delete(callback);
    };
  }

  private static notifyListeningState(listening: boolean): void {
    this.isListeningActive = listening;
    for (const cb of this.stateCallbacks) {
      cb(listening);
    }
  }

  public static notifyAudioLevel(level: number): void {
    for (const cb of this.audioLevelCallbacks) {
      cb(level);
    }
  }

  /**
   * Explicitly force-mutes the microphone during the entire duration of the AI assistant's TTS playback,
   * preventing potential feedback loops and speaker-microphone collisions on mobile devices and desktop speakers.
   */
  public static forceMuteMicrophoneForTts(): void {
    this.isTtsSpeaking = true;
    this.clearWebSpeechWatchdogs();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.recognition) {
      try {
        const rec = this.recognition;
        this.recognition = null;
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch {
        // ignore
      }
    }
    // On mobile & tablet (iOS Safari / Android Chrome), keeping an active getUserMedia mic stream
    // open while playing HTML5 Audio forces the device into muffled earpiece/call-volume mode.
    // Release the mic stream during TTS on mobile so question reading plays at full loudspeaker clarity.
    this.stopServerAudioFallback(this.isMobileDevice());
    this.notifyListeningState(false);
  }

  /**
   * Restores microphone listening immediately after TTS playback completes
   */
  public static unmuteMicrophoneAfterTts(): void {
    this.isTtsSpeaking = false;
    if (this.shouldKeepListening && this.lastResultCb && this.lastErrorCb) {
      const delay = this.isMobileDevice() ? 220 : 60;
      setTimeout(() => {
        if (!this.isTtsSpeaking && this.shouldKeepListening && this.lastResultCb && this.lastErrorCb) {
          this.startListening(
            this.currentLang,
            this.lastResultCb,
            this.lastErrorCb,
            this.lastStatusCb || undefined
          );
        }
      }, delay);
    }
  }

  /**
   * Device detection utilities for mobile phones and tablets
   */
  public static isMobileDevice(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isTouch = navigator.maxTouchPoints > 0;
    return (
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
      (isTouch && window.innerWidth <= 1024)
    );
  }

  public static isIOS(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return (
      /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  }

  public static isAndroid(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return /Android/i.test(navigator.userAgent || '');
  }

  /**
   * Proactively initializes Web Audio and SpeechSynthesis to enable immediate autoplay on screen load
   */
  public static initializeAudio(): void {
    if (typeof window === 'undefined') return;
    try {
      this.unlockMobileAudio();
      if (this.synth) {
        if (this.synth.paused) {
          try {
            this.synth.resume();
          } catch {}
        }
        try {
          this.synth.getVoices();
        } catch {}
      }
    } catch (e) {
      console.warn('[VoiceService] initializeAudio error:', e);
    }
  }

  /**
   * Subscribe to the first confirmed mobile audio unlock event
   */
  public static onAudioUnlocked(cb: () => void): () => void {
    this.audioUnlockCallbacks.add(cb);
    return () => {
      this.audioUnlockCallbacks.delete(cb);
    };
  }

  public static isMobileAudioUnlocked(): boolean {
    return this.isAudioUnlocked;
  }

  /**
   * Binds resilient global touch/pointer/click listeners once so that ANY user interaction
   * on Xiaomi, Redmi, POCO, OPPO, Vivo, Realme, Samsung, or iOS immediately unlocks
   * the persistent shared HTMLAudioElement, Web AudioContext, and SpeechSynthesis engine.
   */
  public static bindGlobalAudioUnlock(): void {
    if (typeof window === 'undefined' || this.isGlobalUnlockBound) return;
    this.isGlobalUnlockBound = true;

    const handleGestureUnlock = () => {
      this.unlockMobileAudio();
      this.ensureVoicesLoaded(1000).catch(() => {});
      if (this.isAudioUnlocked) {
        window.removeEventListener('touchstart', handleGestureUnlock, true);
        window.removeEventListener('pointerdown', handleGestureUnlock, true);
        window.removeEventListener('click', handleGestureUnlock, true);
        window.removeEventListener('keydown', handleGestureUnlock, true);
      }
    };

    window.addEventListener('touchstart', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('pointerdown', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('click', handleGestureUnlock, { capture: true, passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { capture: true, passive: true });
  }

  /**
   * Unlocks Web Audio, the persistent shared HTML5 Audio element, and SpeechSynthesis
   * on Xiaomi/Redmi/POCO/OPPO/Vivo/Realme/Samsung Android and iOS devices.
   */
  public static unlockMobileAudio(): void {
    if (typeof window === 'undefined') return;

    try {
      // 1. Prime or resume AudioContext
      if (this.audioContext && this.audioContext.state === 'suspended') {
        this.audioContext.resume().catch(() => {});
      } else if (!this.audioContext) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          this.audioContext = ctx;
          ctx.resume().then(() => {
            try {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              gain.gain.value = 0.0001;
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.01);
            } catch {}
          }).catch(() => {});
        }
      }

      // 2. Wake SpeechSynthesis & trigger voice registry loading
      if (this.synth) {
        try {
          if (this.synth.paused) this.synth.resume();
          this.synth.getVoices();
        } catch {}
      }

      if (this.isAudioUnlocked) return;

      // 3. Unlock the PERSISTENT sharedAudioElement (only if not currently playing real TTS)
      const sharedEl = this.getSharedAudioElement();
      if (!this.currentAudioElement || this.currentAudioElement.paused) {
        const silentWav = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        sharedEl.muted = true;
        sharedEl.volume = 0.01;
        sharedEl.src = silentWav;
        const playPromise = sharedEl.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              // Only pause if real TTS hasn't taken over the element in the meantime
              if (sharedEl.src === silentWav) {
                sharedEl.pause();
                sharedEl.currentTime = 0;
              }
              sharedEl.muted = false;
              sharedEl.volume = 1.0;
              if (!this.isAudioUnlocked) {
                this.isAudioUnlocked = true;
                this.audioUnlockCallbacks.forEach((cb) => {
                  try {
                    cb();
                  } catch {}
                });
              }
            })
            .catch(() => {
              sharedEl.muted = false;
              sharedEl.volume = 1.0;
            });
        } else {
          sharedEl.muted = false;
          sharedEl.volume = 1.0;
          this.isAudioUnlocked = true;
          this.audioUnlockCallbacks.forEach((cb) => {
            try {
              cb();
            } catch {}
          });
        }
      }
    } catch {
      // ignore
    }
  }

  /**
   * Plays a pleasant melodic confirmation chime (Web Audio API) when an answer option is recognized.
   * Zero latency, zero external asset dependencies, works seamlessly on mobile, tablet, and laptop.
   */
  public static playSuccessChime(): void {
    if (typeof window === 'undefined') return;
    try {
      this.unlockMobileAudio();
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = this.audioContext && this.audioContext.state !== 'closed'
        ? this.audioContext
        : new AudioCtx();

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;

      // Tone 1: C5 (523.25 Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(0.2, now + 0.02);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.23);

      // Tone 2: G5 (783.99 Hz) - harmonic fifth interval
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(783.99, now + 0.09);
      gain2.gain.setValueAtTime(0.001, now + 0.09);
      gain2.gain.linearRampToValueAtTime(0.24, now + 0.11);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.09);
      osc2.stop(now + 0.40);
    } catch (err) {
      console.warn('Audio chime error:', err);
    }
  }

  /**
   * Handles interruptions from incoming phone calls, screen lock, app switching, and network recovery
   */
  public static initMobileInterruptionHandlers(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined' || this.isVisibilityHandlerBound) return;
    this.isVisibilityHandlerBound = true;

    // Visibility change handler (incoming call, app switch, screen lock/unlock)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        // App is backgrounded / screen locked / phone call arrived
        if (this.isListeningActive || this.shouldKeepListening) {
          this.isTemporarilyInterruptedByBackground = true;
          this.recognitionSessionId++;
          if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
          }
          if (this.recognition) {
            const rec = this.recognition;
            this.recognition = null;
            try {
              rec.onstart = null;
              rec.onresult = null;
              rec.onerror = null;
              rec.onend = null;
              rec.abort();
            } catch {}
          }
          this.notifyListeningState(false);
        }
        // Pause active audio element gently without resetting its position
        if (this.currentAudioElement && !this.currentAudioElement.paused) {
          try {
            this.currentAudioElement.pause();
            this.isAudioPausedByInterruption = true;
          } catch {}
        }
      } else if (document.visibilityState === 'visible') {
        // Returned from phone call or app switch
        if (this.isTemporarilyInterruptedByBackground && this.shouldKeepListening && !this.isTtsSpeaking && !this.isMicPermissionDenied) {
          this.isTemporarilyInterruptedByBackground = false;
          // Short delay to allow mobile OS audio routing to stabilize
          setTimeout(() => {
            if (
              document.visibilityState === 'visible' &&
              this.shouldKeepListening &&
              !this.isTtsSpeaking &&
              !this.isMicPermissionDenied &&
              this.lastResultCb &&
              this.lastErrorCb
            ) {
              this.startListening(this.currentLang, this.lastResultCb, this.lastErrorCb);
            }
          }, 420);
        }
      }
    });

    // Network connectivity online recovery handler
    window.addEventListener('online', () => {
      if (
        document.visibilityState === 'visible' &&
        this.shouldKeepListening &&
        !this.isTtsSpeaking &&
        !this.isMicPermissionDenied &&
        this.lastResultCb &&
        this.lastErrorCb
      ) {
        this.consecutiveRecognitionFailures = 0;
        setTimeout(() => {
          if (
            document.visibilityState === 'visible' &&
            this.shouldKeepListening &&
            !this.isTtsSpeaking &&
            this.lastResultCb &&
            this.lastErrorCb
          ) {
            this.startListening(this.currentLang, this.lastResultCb, this.lastErrorCb);
          }
        }, 550);
      }
    });
  }

  /**
   * Check if browser-native Web Speech API is available in current environment
   */
  public static isSpeechRecognitionSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }

  /**
   * Check if EITHER Web Speech API OR microphone capture (for server-side Gemini transcription) is supported
   */
  public static isVoiceInputSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const hasGetUserMedia =
      typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
    return this.isSpeechRecognitionSupported() || hasGetUserMedia;
  }

  public static getCaptureMode(): 'web_speech' | 'server_gemini' {
    return this.captureMode;
  }

  private static isRunningInIframe(): boolean {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  }

  private static clearWebSpeechWatchdogs(): void {
    if (this.webSpeechStartWatchdog) {
      clearTimeout(this.webSpeechStartWatchdog);
      this.webSpeechStartWatchdog = null;
    }
    if (this.webSpeechSpeechWatchdog) {
      clearTimeout(this.webSpeechSpeechWatchdog);
      this.webSpeechSpeechWatchdog = null;
    }
    if (this.webSpeechIframeWatchdog) {
      clearTimeout(this.webSpeechIframeWatchdog);
      this.webSpeechIframeWatchdog = null;
    }
  }

  /**
   * Encodes captured Float32 PCM chunks into a compact 16kHz 16-bit mono WAV base64 string
   * for zero-clipping server-side Gemini transcription (gemini-3.5-transcribe).
   */
  private static encodeFloat32ChunksToWavBase64(
    chunks: Float32Array[],
    inputSampleRate: number
  ): string {
    let totalLength = 0;
    for (const c of chunks) totalLength += c.length;
    if (totalLength === 0) return '';

    const merged = new Float32Array(totalLength);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const targetRate = 16000;
    const ratio = inputSampleRate / targetRate;
    const outLength = Math.max(1, Math.floor(merged.length / ratio));
    const pcm16 = new Int16Array(outLength);

    for (let i = 0; i < outLength; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(idx0 + 1, merged.length - 1);
      const frac = srcIdx - idx0;
      const sample = merged[idx0] * (1 - frac) + merged[idx1] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }

    const dataByteLength = pcm16.length * 2;
    const buffer = new ArrayBuffer(44 + dataByteLength);
    const view = new DataView(buffer);

    const writeStr = (pos: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(pos + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataByteLength, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataByteLength, true);

    let byteOffset = 44;
    for (let i = 0; i < pcm16.length; i++) {
      view.setInt16(byteOffset, pcm16[i], true);
      byteOffset += 2;
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
      binary += String.fromCharCode(...sub);
    }
    return btoa(binary);
  }

  /**
   * Stops and cleans up the server-side VAD audio capture pipeline
   */
  private static stopServerAudioFallback(releaseStream = true): void {
    this.isFallbackListeningActive = false;
    this.isFallbackTranscribing = false;
    this.flushPendingSpeechFn = null;

    if (this.fallbackAbortController) {
      try {
        this.fallbackAbortController.abort();
      } catch {}
      this.fallbackAbortController = null;
    }

    if (this.fallbackProcessor) {
      try {
        this.fallbackProcessor.onaudioprocess = null;
        this.fallbackProcessor.disconnect();
      } catch {}
      this.fallbackProcessor = null;
    }
    if (this.fallbackSourceNode) {
      try {
        this.fallbackSourceNode.disconnect();
      } catch {}
      this.fallbackSourceNode = null;
    }
    if (this.fallbackZeroGain) {
      try {
        this.fallbackZeroGain.disconnect();
      } catch {}
      this.fallbackZeroGain = null;
    }

    if (releaseStream && this.fallbackStream) {
      try {
        this.fallbackStream.getTracks().forEach((track) => track.stop());
      } catch {}
      this.fallbackStream = null;
    }
    this.notifyAudioLevel(0);
  }

  /**
   * Engine B: Automatic Server-Side Gemini Transcription Fallback (gemini-3.5-transcribe)
   * Uses a Web Audio 500ms pre-roll PCM ring buffer + Voice Activity Detection (VAD)
   * so short spoken choices ("Option 2", "Not at all", "Quite a bit") are captured cleanly
   * without clipped first syllables on desktop Chrome/Edge and inside preview iframes.
   */
  private static async startServerAudioFallback(
    sessionId: number,
    lang: AppLanguage,
    onResult: (transcript: string, isFinal: boolean, alternatives?: string[]) => void,
    onError: (error: string) => void,
    onStatusChange?: (status: 'listening' | 'transcribing' | 'ready') => void
  ): Promise<void> {
    if (sessionId !== this.recognitionSessionId || !this.shouldKeepListening || this.isTtsSpeaking) {
      return;
    }

    // Ensure Web Speech API is completely closed so there is zero desktop microphone contention
    this.clearWebSpeechWatchdogs();
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      try {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch {}
    }

    // Release any old analyser stream that might hold the mic
    if (this.micStream && this.micStream !== this.fallbackStream) {
      try {
        this.micStream.getTracks().forEach((t) => t.stop());
      } catch {}
      this.micStream = null;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.shouldKeepListening = false;
      this.notifyListeningState(false);
      onStatusChange?.('ready');
      onError('Microphone capture is not supported in this browser. Please tap your answer choices directly.');
      return;
    }

    this.captureMode = 'server_gemini';
    this.useServerTranscriptionFallback = true;

    try {
      // Reuse existing live stream if tracks are still active
      let stream = this.fallbackStream;
      const hasLiveTrack =
        stream && stream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled);
      if (!hasLiveTrack) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
        this.fallbackStream = stream;
      }

      if (sessionId !== this.recognitionSessionId || !this.shouldKeepListening || this.isTtsSpeaking) {
        return;
      }

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API unavailable in this browser.');
      }
      if (!this.audioContext || this.audioContext.state === 'closed') {
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume().catch(() => {});
      }

      // Clean up any previous fallback audio nodes without stopping the live stream
      this.stopServerAudioFallback(false);

      const ctx = this.audioContext;
      const source = ctx.createMediaStreamSource(stream!);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const zeroGain = ctx.createGain();
      zeroGain.gain.value = 0;

      this.fallbackSourceNode = source;
      this.fallbackProcessor = processor;
      this.fallbackZeroGain = zeroGain;
      this.isFallbackListeningActive = true;
      this.isFallbackTranscribing = false;

      const sampleRate = ctx.sampleRate || 48000;
      const frameDurationMs = (4096 / sampleRate) * 1000;
      const maxPreRollFrames = Math.max(4, Math.ceil(500 / frameDurationMs));

      const preRoll: Float32Array[] = [];
      let speechChunks: Float32Array[] = [];
      let isCapturingSpeech = false;
      let speechDurationMs = 0;
      let silenceDurationMs = 0;
      let consecutiveVoiceFrames = 0;
      let ambientFloorRms = 0.006;
      let calibrationFrames = 0;

      const sendCapturedUtterance = async (capturedChunks: Float32Array[]) => {
        if (
          sessionId !== this.recognitionSessionId ||
          !this.shouldKeepListening ||
          this.isTtsSpeaking
        ) {
          return;
        }

        const wavBase64 = this.encodeFloat32ChunksToWavBase64(capturedChunks, sampleRate);
        if (!wavBase64) return;

        this.isFallbackTranscribing = true;
        onStatusChange?.('transcribing');

        const controller = new AbortController();
        this.fallbackAbortController = controller;

        try {
          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: wavBase64,
              mimeType: 'audio/wav',
              lang,
            }),
            signal: controller.signal,
          });

          if (sessionId !== this.recognitionSessionId || !this.shouldKeepListening || this.isTtsSpeaking) {
            return;
          }

          if (response.ok) {
            const data = await response.json();
            const transcript = (data?.transcript || '').trim();
            if (transcript) {
              this.accumulatedTranscript = transcript;
              onResult(transcript, true, [transcript]);
            }
          }
        } catch (err: any) {
          if (err?.name !== 'AbortError') {
            console.warn('[VoiceService] Server transcription request error:', err);
          }
        } finally {
          if (this.fallbackAbortController === controller) {
            this.fallbackAbortController = null;
          }
          this.isFallbackTranscribing = false;
          if (
            sessionId === this.recognitionSessionId &&
            this.shouldKeepListening &&
            !this.isTtsSpeaking
          ) {
            onStatusChange?.('listening');
          }
        }
      };

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        if (
          sessionId !== this.recognitionSessionId ||
          !this.isFallbackListeningActive ||
          this.isTtsSpeaking
        ) {
          return;
        }

        const input = event.inputBuffer.getChannelData(0);
        const frameCopy = new Float32Array(input.length);
        frameCopy.set(input);

        // Compute RMS energy
        let sumSq = 0;
        for (let i = 0; i < frameCopy.length; i++) {
          sumSq += frameCopy[i] * frameCopy[i];
        }
        const rms = Math.sqrt(sumSq / frameCopy.length);

        // Emit normalized VU meter level (0 - 100) for real-time visual confirmation
        const visualLevel = Math.min(100, Math.round(rms * 650));
        this.notifyAudioLevel(visualLevel);

        // Skip capturing while previous clip is transcribing
        if (this.isFallbackTranscribing) {
          return;
        }

        // Brief adaptive ambient noise floor tracking while idle
        if (!isCapturingSpeech) {
          if (calibrationFrames < 6) {
            ambientFloorRms = calibrationFrames === 0 ? rms : ambientFloorRms * 0.7 + rms * 0.3;
            calibrationFrames++;
          } else if (rms < ambientFloorRms * 1.6) {
            ambientFloorRms = ambientFloorRms * 0.96 + rms * 0.04;
          }
        }

        const sensitivity = VoiceIsolationProcessor.getConfig().sensitivity;
        const minOnset = sensitivity === 'gentle' ? 0.009 : sensitivity === 'clinical_strict' ? 0.022 : 0.015;
        const floorMult = sensitivity === 'gentle' ? 2.1 : sensitivity === 'clinical_strict' ? 3.2 : 2.6;
        const floorPad = sensitivity === 'gentle' ? 0.005 : sensitivity === 'clinical_strict' ? 0.012 : 0.008;
        const onsetThreshold = Math.min(0.055, Math.max(minOnset, ambientFloorRms * floorMult + floorPad));
        const holdThreshold = onsetThreshold * 0.72;

        if (!isCapturingSpeech) {
          preRoll.push(frameCopy);
          if (preRoll.length > maxPreRollFrames) {
            preRoll.shift();
          }

          if (rms >= onsetThreshold) {
            consecutiveVoiceFrames++;
            if (consecutiveVoiceFrames >= 2 || rms >= onsetThreshold * 1.55) {
              isCapturingSpeech = true;
              speechChunks = [...preRoll];
              speechDurationMs = frameDurationMs;
              silenceDurationMs = 0;
              consecutiveVoiceFrames = 0;
            }
          } else {
            consecutiveVoiceFrames = 0;
          }
        } else {
          speechChunks.push(frameCopy);
          speechDurationMs += frameDurationMs;

          if (rms >= holdThreshold) {
            silenceDurationMs = 0;
          } else {
            silenceDurationMs += frameDurationMs;
          }

          const reachedPostSpeechSilence = silenceDurationMs >= 780 && speechDurationMs >= 200;
          const reachedMaxUtterance = speechDurationMs >= 6000;

          if (reachedPostSpeechSilence || reachedMaxUtterance) {
            const toSend = speechChunks;
            isCapturingSpeech = false;
            speechChunks = [];
            speechDurationMs = 0;
            silenceDurationMs = 0;
            preRoll.length = 0;
            sendCapturedUtterance(toSend);
          }
        }
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(ctx.destination);

      // Allow mobile/tablet tap-to-send to immediately flush any buffered speech without waiting for VAD silence
      this.flushPendingSpeechFn = () => {
        if (
          sessionId !== this.recognitionSessionId ||
          !this.isFallbackListeningActive ||
          this.isFallbackTranscribing ||
          this.isTtsSpeaking
        ) {
          return false;
        }
        const chunksToSend = speechChunks.length > 0 ? [...speechChunks] : [...preRoll];
        if (chunksToSend.length === 0) return false;
        isCapturingSpeech = false;
        speechChunks = [];
        speechDurationMs = 0;
        silenceDurationMs = 0;
        preRoll.length = 0;
        sendCapturedUtterance(chunksToSend);
        return true;
      };

      this.isMicPermissionDenied = false;
      this.notifyListeningState(true);
      onStatusChange?.('listening');
    } catch (err: any) {
      console.warn('[VoiceService] Server audio fallback microphone error:', err);
      this.isFallbackListeningActive = false;
      this.shouldKeepListening = false;
      this.notifyListeningState(false);
      onStatusChange?.('ready');

      let errorMsg = 'Microphone could not be started. Please check browser microphone permissions or tap your answer choices directly.';
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        this.isMicPermissionDenied = true;
        errorMsg = 'Microphone access is blocked. Please click the lock/microphone icon in your browser address bar, set Microphone to "Allow", and click Retry.';
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        errorMsg = 'No microphone was detected on your computer. Please connect a microphone or tap answer choices directly.';
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        errorMsg = 'Microphone is currently in use by another app. Close other audio apps and click Retry.';
      }
      onError(errorMsg);
    }
  }

  /**
   * Dynamically update active locked language for standard speech recognition and synthesis
   */
  public static setLanguage(lang: AppLanguage): void {
    const changed = this.currentLang !== lang;
    this.currentLang = lang;
    if (changed) {
      // Prevent previous-language audio from finishing after a language/voice profile switch
      this.stopCurrentAudioPlayback();
    }
    if (this.shouldKeepListening && !this.isTtsSpeaking && this.lastResultCb && this.lastErrorCb) {
      this.startListening(lang, this.lastResultCb, this.lastErrorCb, this.lastStatusCb || undefined);
    }
  }

  /**
   * Dual-engine speech recognition initialization:
   * - Primary: Browser Web Speech API (instant live interim transcripts, maxAlternatives=3, zero desktop mic contention)
   * - Automatic Fallback: Server-side Gemini audio transcription (gemini-3.5-transcribe) with VAD PCM capture
   *   whenever Web Speech fails, stalls silently in an iframe, or is unsupported.
   */
  public static startListening(
    lang: AppLanguage,
    onResult: (transcript: string, isFinal: boolean, alternatives?: string[]) => void,
    onError: (error: string) => void,
    onStatusChange?: (status: 'listening' | 'transcribing' | 'ready') => void
  ): boolean {
    if (typeof window === 'undefined') return false;

    // Never spin up recognition while page is backgrounded
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.isTemporarilyInterruptedByBackground = true;
      return false;
    }

    this.initMobileInterruptionHandlers();
    if (!this.isAudioUnlocked) {
      this.unlockMobileAudio();
    }
    this.currentLang = lang;
    this.lastResultCb = onResult;
    this.lastErrorCb = onError;
    this.lastStatusCb = onStatusChange || null;
    this.shouldKeepListening = true;
    this.isMicPermissionDenied = false;

    // If assistant TTS is still finishing, keep listening intent registered so unmuteMicrophoneAfterTts()
    // automatically starts capture the millisecond playback finishes (prevents TTS-to-mic deadlock).
    if (this.isTtsSpeaking) {
      return true;
    }

    // Cancel pending reconnect & stale watchdogs
    this.clearWebSpeechWatchdogs();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Increment session generation so stale events from any prior recognizer are ignored
    const sessionId = ++this.recognitionSessionId;

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    // Use Server-Side Gemini Transcription Fallback directly if Web Speech is unavailable
    // OR previously failed/stalled in this desktop session
    if (!SpeechRecognition || this.useServerTranscriptionFallback) {
      this.startServerAudioFallback(sessionId, lang, onResult, onError, onStatusChange);
      return true;
    }

    // Stop any previous fallback nodes cleanly (keeping stream closed so Web Speech owns the mic without contention)
    this.stopServerAudioFallback(true);
    if (this.micStream) {
      try {
        this.micStream.getTracks().forEach((t) => t.stop());
      } catch {}
      this.micStream = null;
    }

    this.captureMode = 'web_speech';

    const triggerServerFallback = (reason: string) => {
      if (sessionId !== this.recognitionSessionId || !this.shouldKeepListening || this.isTtsSpeaking) {
        return;
      }
      console.info(`[VoiceService] Promoting to server-side Gemini transcription (${reason}).`);
      this.useServerTranscriptionFallback = true;
      this.startServerAudioFallback(sessionId, lang, onResult, onError, onStatusChange);
    };

    try {
      if (this.recognition) {
        const rec = this.recognition;
        this.recognition = null;
        try {
          rec.onstart = null;
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          rec.abort();
        } catch {
          // ignore
        }
      }

      const recognition = new SpeechRecognition();
      this.recognition = recognition;
      // On Android Chrome & iOS Safari, continuous=true frequently duplicates words or stalls silently.
      // Single-utterance mode with clean onend auto-restart is far more reliable on phones & tablets.
      recognition.continuous = !this.isMobileDevice();
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      if (lang === 'hi') recognition.lang = 'hi-IN';
      else if (lang === 'as') recognition.lang = 'as-IN';
      else recognition.lang = 'en-US';

      let receivedSpeechInSession = false;
      let receivedAnyResultInSession = false;

      // Startup watchdog: if Web Speech fails to fire onstart within 1.8s, switch automatically to Gemini fallback
      this.webSpeechStartWatchdog = setTimeout(() => {
        if (sessionId === this.recognitionSessionId && !this.isListeningActive) {
          triggerServerFallback('Web Speech startup timeout');
        }
      }, 1800);

      recognition.onstart = () => {
        if (sessionId !== this.recognitionSessionId) return;
        if (this.webSpeechStartWatchdog) {
          clearTimeout(this.webSpeechStartWatchdog);
          this.webSpeechStartWatchdog = null;
        }
        this.consecutiveRecognitionFailures = 0;
        this.isMicPermissionDenied = false;
        this.notifyListeningState(true);
        onStatusChange?.('listening');

        // Inside embedded preview iframes, Chrome Web Speech often starts silently without routing mic audio.
        // If Web Speech has never produced a transcript yet, seamlessly switch to Gemini VAD capture after 3s.
        if (!this.hasEverReceivedWebSpeechResult && this.isRunningInIframe()) {
          this.webSpeechIframeWatchdog = setTimeout(() => {
            if (
              sessionId === this.recognitionSessionId &&
              !receivedAnyResultInSession &&
              !this.hasEverReceivedWebSpeechResult &&
              this.shouldKeepListening &&
              !this.isTtsSpeaking
            ) {
              triggerServerFallback('embedded iframe silent Web Speech');
            }
          }, 3000);
        }
      };

      recognition.onaudiostart = () => {
        if (sessionId !== this.recognitionSessionId) return;
        VoiceService.notifyAudioLevel(20);
      };

      recognition.onsoundstart = () => {
        if (sessionId !== this.recognitionSessionId) return;
        VoiceService.notifyAudioLevel(45);
      };

      recognition.onspeechstart = () => {
        if (sessionId !== this.recognitionSessionId) return;
        receivedSpeechInSession = true;
        VoiceService.notifyAudioLevel(75);
        // If speech audio is detected but Web Speech yields zero transcripts within 2.2s, promote to Gemini fallback
        if (!this.webSpeechSpeechWatchdog) {
          this.webSpeechSpeechWatchdog = setTimeout(() => {
            if (sessionId === this.recognitionSessionId && !receivedAnyResultInSession) {
              triggerServerFallback('speech detected with zero Web Speech transcripts');
            }
          }, 2200);
        }
      };

      recognition.onspeechend = () => {
        if (sessionId !== this.recognitionSessionId) return;
        VoiceService.notifyAudioLevel(15);
      };

      recognition.onaudioend = () => {
        if (sessionId !== this.recognitionSessionId) return;
        VoiceService.notifyAudioLevel(0);
      };

      recognition.onresult = (event: any) => {
        if (sessionId !== this.recognitionSessionId) return;
        receivedSpeechInSession = true;
        receivedAnyResultInSession = true;
        this.hasEverReceivedWebSpeechResult = true;
        this.clearWebSpeechWatchdogs();
        this.consecutiveRecognitionFailures = 0;

        let interim = '';
        let currentFinal = '';
        const altSet = new Set<string>();

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i];
          if (item.isFinal) {
            currentFinal += item[0].transcript;
          } else {
            interim += item[0].transcript;
          }
          const altCount = Math.min(item.length || 1, 3);
          for (let a = 0; a < altCount; a++) {
            const altText = (item[a]?.transcript || '').trim();
            if (altText) altSet.add(altText);
          }
        }

        if (currentFinal) {
          const trimmedFinal = currentFinal.trim();
          const now = Date.now();
          const isDuplicateAndroidEcho =
            this.isAndroid() &&
            trimmedFinal &&
            trimmedFinal.toLowerCase() === this.lastFinalTranscriptSegment.toLowerCase() &&
            now - this.lastFinalTranscriptAt < 1800;

          if (trimmedFinal && !isDuplicateAndroidEcho) {
            this.lastFinalTranscriptSegment = trimmedFinal;
            this.lastFinalTranscriptAt = now;
            this.accumulatedTranscript = this.accumulatedTranscript
              ? `${this.accumulatedTranscript} ${trimmedFinal}`
              : trimmedFinal;
          }
        }

        const fullText = (this.accumulatedTranscript + (interim ? ` ${interim.trim()}` : '')).trim();
        const alternatives = Array.from(new Set([fullText, ...Array.from(altSet)])).filter(Boolean);

        if (fullText) {
          VoiceService.notifyAudioLevel(85);

          // If assistant is actively reading question or options aloud,
          // allow barge-in for stop/pause commands or explicit answer choices:
          if (this.currentReadingPhase !== null && this.isSpeaking()) {
            const cleanCmd = fullText.toLowerCase();
            const isExplicitPauseOrChoice =
              cleanCmd === 'stop' ||
              cleanCmd === 'pause' ||
              cleanCmd === 'wait' ||
              cleanCmd === 'hold on' ||
              cleanCmd === 'रुको' ||
              cleanCmd === 'रुकिए' ||
              cleanCmd === 'ৰ’ব' ||
              cleanCmd.startsWith('option') ||
              cleanCmd.startsWith('choice') ||
              cleanCmd.startsWith('विकल्प') ||
              cleanCmd.startsWith('বিকল্প') ||
              /^[a-e1-5]$/i.test(cleanCmd);

            if (isExplicitPauseOrChoice) {
              this.cancel(true);
              onResult(fullText, !!currentFinal, alternatives);
            }
            return;
          }

          onResult(fullText, !!currentFinal, alternatives);
        }
      };

      recognition.onerror = (event: any) => {
        if (sessionId !== this.recognitionSessionId) return;

        if (event.error === 'aborted') {
          return;
        }

        if (event.error === 'no-speech') {
          if (!this.hasEverReceivedWebSpeechResult) {
            triggerServerFallback('Web Speech no-speech with no prior results');
          }
          return;
        }

        console.warn('SpeechRecognition error:', event.error);

        // Automatically switch to server-side Gemini transcription for network, audio-capture,
        // service-not-allowed (common in iframes), or language-not-supported errors!
        if (
          event.error === 'network' ||
          event.error === 'audio-capture' ||
          event.error === 'service-not-allowed' ||
          event.error === 'language-not-supported'
        ) {
          triggerServerFallback(`Web Speech error: ${event.error}`);
          return;
        }

        if (event.error === 'not-allowed') {
          this.isMicPermissionDenied = true;
          this.shouldKeepListening = false;
          this.notifyListeningState(false);
          onStatusChange?.('ready');
          let message = 'Microphone permission was denied. Please enable Microphone in your browser site settings or tap your answer choices directly.';
          if (VoiceService.isIOS()) {
            message = 'Microphone access is blocked. On iPhone/iPad: tap the "aA" or settings icon in Safari > Website Settings > Microphone > Allow, then tap Retry.';
          } else if (VoiceService.isAndroid()) {
            message = 'Microphone permission is blocked. On Android: tap the lock/tune icon in the address bar > Permissions > Microphone > Allow, then tap Retry.';
          }
          onError(message);
          return;
        }

        triggerServerFallback(`Web Speech unexpected error: ${event.error}`);
      };

      recognition.onend = () => {
        if (sessionId !== this.recognitionSessionId) return;
        this.clearWebSpeechWatchdogs();

        if (this.recognition === recognition) {
          this.recognition = null;
        }

        // If already promoted to server fallback, do not restart Web Speech
        if (this.useServerTranscriptionFallback) {
          return;
        }

        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          this.isTemporarilyInterruptedByBackground = true;
          this.notifyListeningState(false);
          return;
        }

        if (this.shouldKeepListening && !this.isTtsSpeaking && !this.isMicPermissionDenied) {
          if (!receivedSpeechInSession && !receivedAnyResultInSession) {
            this.consecutiveRecognitionFailures++;
            // If Web Speech ends without producing any transcript when it has never worked, switch cleanly to Gemini fallback
            if (!this.hasEverReceivedWebSpeechResult && this.consecutiveRecognitionFailures >= 1) {
              triggerServerFallback('Web Speech ended with zero transcripts');
              return;
            }
          } else {
            this.consecutiveRecognitionFailures = 0;
          }

          if (this.consecutiveRecognitionFailures > 6) {
            this.shouldKeepListening = false;
            this.notifyListeningState(false);
            onStatusChange?.('ready');
            onError('Microphone paused after inactivity. Click "Tap to Speak" whenever you are ready, or click any choice above.');
            return;
          }

          const backoffDelays = [220, 380, 650, 1000, 1400, 1800];
          const delay = VoiceService.isMobileDevice()
            ? backoffDelays[Math.min(this.consecutiveRecognitionFailures, backoffDelays.length - 1)]
            : 120;

          this.reconnectTimer = setTimeout(() => {
            if (
              sessionId === this.recognitionSessionId &&
              this.shouldKeepListening &&
              !this.isTtsSpeaking &&
              !this.isMicPermissionDenied &&
              (typeof document === 'undefined' || document.visibilityState === 'visible') &&
              this.lastResultCb &&
              this.lastErrorCb
            ) {
              this.startListening(
                this.currentLang,
                this.lastResultCb,
                this.lastErrorCb,
                this.lastStatusCb || undefined
              );
            }
          }, delay);
        } else {
          this.notifyListeningState(false);
          onStatusChange?.('ready');
        }
      };

      try {
        recognition.start();
      } catch (startErr: any) {
        if (startErr.name === 'InvalidStateError' || startErr.message?.includes('already started')) {
          this.reconnectTimer = setTimeout(() => {
            if (
              sessionId === this.recognitionSessionId &&
              this.shouldKeepListening &&
              !this.isTtsSpeaking &&
              this.lastResultCb &&
              this.lastErrorCb
            ) {
              this.startListening(
                this.currentLang,
                this.lastResultCb,
                this.lastErrorCb,
                this.lastStatusCb || undefined
              );
            }
          }, 320);
          return true;
        }
        triggerServerFallback(`Web Speech start exception: ${startErr?.message || startErr}`);
        return true;
      }

      return true;
    } catch (err: any) {
      console.warn('Failed to start Web Speech recognition; switching to server transcription:', err);
      triggerServerFallback('Web Speech init exception');
      return true;
    }
  }

  public static stopListening(): void {
    this.shouldKeepListening = false;
    this.isTemporarilyInterruptedByBackground = false;
    this.recognitionSessionId++;
    this.consecutiveRecognitionFailures = 0;
    this.accumulatedTranscript = '';
    this.clearWebSpeechWatchdogs();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      try {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
      } catch {
        // ignore
      }
    }
    this.stopServerAudioFallback(this.isMobileDevice());
    this.notifyListeningState(false);
    this.lastStatusCb?.('ready');
  }

  /**
   * Immediately sends any buffered speech in server-side Gemini fallback mode for transcription
   * (ideal for mobile/tablet users who tap "Send Voice" right after speaking).
   */
  public static flushServerAudioCapture(): boolean {
    if (this.flushPendingSpeechFn) {
      return this.flushPendingSpeechFn();
    }
    return false;
  }

  public static clearAccumulatedTranscript(): void {
    this.accumulatedTranscript = '';
  }

  public static getAccumulatedTranscript(): string {
    return this.accumulatedTranscript;
  }

  public static isListening(): boolean {
    return this.isListeningActive;
  }

  private static numberToWord(num: number): string {
    const words = [
      'zero',
      'one',
      'two',
      'three',
      'four',
      'five',
      'six',
      'seven',
      'eight',
      'nine',
      'ten',
    ];
    return words[num] || `${num}`;
  }
}
