/**
 * Client-Side Real-Time Voice Conversation Service
 * Bridges user microphone PCM audio (16kHz) to the server-side Gemini Live API
 * (gemini-3.1-flash-live-preview) via WebSockets, and plays back streaming 24kHz audio.
 *
 * Supports real-time multilingual interaction in:
 * - Hindi (हिंदी)
 * - Assamese (অসমীয়া)
 * - English
 */

import {
  VoiceIsolationProcessor,
  VoiceIsolationMetrics,
} from './voiceIsolationFilter';
import { AiNormalizer } from './aiNormalizer';
import { ScreeningQuestion } from '../types/clinical';

export type LiveConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'listening'
  | 'speaking'
  | 'error';

export interface LiveTranscriptItem {
  id: string;
  sender: 'user' | 'model';
  text: string;
  timestamp: string;
  isStreaming?: boolean;
}

export interface AssessmentQuestionVoicePayload {
  questionIndex: number;
  questionNumber: number;
  totalQuestions: number;
  questionName: string;
  category?: string;
  questionText: string;
  simplifiedText?: string;
  hindiQuestionText?: string;
  hindiSimplifiedText?: string;
  assameseQuestionText?: string;
  assameseSimplifiedText?: string;
  options: {
    option_id: number;
    spoken_option: string;
    hindi_spoken_option?: string;
    assamese_spoken_option?: string;
    score: number;
  }[];
  lang: 'en' | 'hi' | 'as';
  isSimplified?: boolean;
  speed?: 'slow' | 'normal' | 'fast';
}

type AudioLevelListener = (level: number, source: 'user' | 'model') => void;
type StateListener = (state: LiveConnectionState) => void;
type TranscriptListener = (item: LiveTranscriptItem) => void;
type ErrorListener = (error: string) => void;
type OptionDetectedListener = (optionId: number, rawText: string) => void;
type ReadingStateListener = (isReading: boolean, questionNumber: number) => void;
export type LanguageSwitchListener = (newLang: 'en' | 'hi' | 'as') => void;

export class LiveVoiceService {
  private static ws: WebSocket | null = null;
  private static state: LiveConnectionState = 'disconnected';
  private static isSessionReady: boolean = false;

  // Web Audio Contexts
  private static inputAudioCtx: AudioContext | null = null;
  private static outputAudioCtx: AudioContext | null = null;
  private static mediaStream: MediaStream | null = null;
  private static scriptProcessor: ScriptProcessorNode | null = null;
  private static inputSource: MediaStreamAudioSourceNode | null = null;
  private static isolationPipeline: {
    outputNode: AudioNode;
    analyserNode: AnalyserNode;
    getMetrics: () => VoiceIsolationMetrics;
    cleanup: () => void;
  } | null = null;

  // Audio Playback Queue
  private static nextStartTime = 0;
  private static activeAudioSources: AudioBufferSourceNode[] = [];

  // Listeners
  private static audioLevelListeners: Set<AudioLevelListener> = new Set();
  private static stateListeners: Set<StateListener> = new Set();
  private static transcriptListeners: Set<TranscriptListener> = new Set();
  private static errorListeners: Set<ErrorListener> = new Set();
  private static optionDetectedListeners: Set<OptionDetectedListener> = new Set();
  private static readingStateListeners: Set<ReadingStateListener> = new Set();
  private static languageSwitchListeners: Set<LanguageSwitchListener> = new Set();

  private static currentLang: string = 'en';
  private static currentModelTurnText: string = '';
  private static currentUserTurnText: string = '';
  private static currentTurnId: string = '';
  private static lastHandledOptionTurnKey: string = '';
  private static isReadingAssessmentQuestion: boolean = false;
  private static currentQuestionPayload: AssessmentQuestionVoicePayload | null = null;
  private static pendingQuestionRead: AssessmentQuestionVoicePayload | null = null;
  private static userSpeechNormalizeTimer: any = null;

  /**
   * Connect to Gemini Live via WebSocket
   */
  public static async connect(lang: 'en' | 'hi' | 'as' = 'en', context: string = ''): Promise<void> {
    this.disconnect();
    this.currentLang = lang;
    this.setState('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/api/live?lang=${encodeURIComponent(lang)}&context=${encodeURIComponent(context)}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('LiveVoiceService: WebSocket connected, awaiting session_ready');
      };

      this.ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleServerMessage(msg);
        } catch (e) {
          console.error('Error parsing live WS message:', e);
        }
      };

      this.ws.onerror = (err) => {
        console.warn('LiveVoiceService WebSocket error:', err);
        this.notifyError('Connection error with Gemini Live API');
        this.setState('error');
      };

      this.ws.onclose = () => {
        console.log('LiveVoiceService WebSocket closed');
        if (this.state !== 'error') {
          this.setState('disconnected');
        }
        this.stopAudioCapture();
      };
    } catch (err: any) {
      console.error('LiveVoiceService connect failed:', err);
      this.notifyError(err?.message || 'Could not initiate connection');
      this.setState('error');
    }
  }

  /**
   * Start microphone audio capture and stream 16kHz PCM to Gemini Live
   */
  public static async startAudioCapture(): Promise<boolean> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('Cannot start audio capture: WebSocket not open');
      return false;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone not supported on this browser');
      }

      const constraints = VoiceIsolationProcessor.getAudioConstraints();
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: constraints as any,
      });

      // 16kHz audio context for streaming to Gemini Live
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.inputAudioCtx = new AudioContextClass({ sampleRate: 16000 });
      await this.inputAudioCtx.resume();

      this.inputSource = this.inputAudioCtx.createMediaStreamSource(this.mediaStream);

      // Connect human vocal bandpass & adaptive noise reduction DSP
      if (this.isolationPipeline) {
        this.isolationPipeline.cleanup();
        this.isolationPipeline = null;
      }
      this.isolationPipeline = VoiceIsolationProcessor.createFilterPipeline(
        this.inputAudioCtx,
        this.inputSource
      );

      // Buffer size of 4096 gives approx 256ms frames at 16kHz
      this.scriptProcessor = this.inputAudioCtx.createScriptProcessor(4096, 1, 1);

      this.scriptProcessor.onaudioprocess = (e) => {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        const channelData = e.inputBuffer.getChannelData(0);

        // Calculate RMS audio level for UI indicator
        let sumSquares = 0;
        for (let i = 0; i < channelData.length; i++) {
          sumSquares += channelData[i] * channelData[i];
        }
        const rms = Math.sqrt(sumSquares / channelData.length);
        const normalizedLevel = Math.min(1, rms * 5);
        this.notifyAudioLevel(normalizedLevel, 'user');

        // Convert Float32 to 16-bit PCM Linear Base64
        const pcm16 = this.floatTo16BitPCM(channelData);
        const base64Audio = this.arrayBufferToBase64(pcm16);

        this.ws.send(
          JSON.stringify({
            type: 'audio',
            audio: base64Audio,
          })
        );
      };

      // Connect pipeline output to scriptProcessor
      this.isolationPipeline.outputNode.connect(this.scriptProcessor);
      this.scriptProcessor.connect(this.inputAudioCtx.destination);

      this.setState('listening');
      return true;
    } catch (err: any) {
      console.error('Error starting audio capture:', err);
      this.notifyError(err?.message || 'Could not access microphone');
      return false;
    }
  }

  /**
   * Stop microphone capture
   */
  public static stopAudioCapture(): void {
    if (this.isolationPipeline) {
      this.isolationPipeline.cleanup();
      this.isolationPipeline = null;
    }
    if (this.scriptProcessor) {
      this.scriptProcessor.disconnect();
      this.scriptProcessor = null;
    }
    if (this.inputSource) {
      this.inputSource.disconnect();
      this.inputSource = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.inputAudioCtx && this.inputAudioCtx.state !== 'closed') {
      this.inputAudioCtx.close().catch(() => {});
      this.inputAudioCtx = null;
    }
    if (this.state === 'listening') {
      this.setState('connected');
    }
  }

  /**
   * Send a text message to Gemini Live
   */
  public static sendTextMessage(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('Cannot send text: Live WS not connected');
      return;
    }

    const item: LiveTranscriptItem = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    this.notifyTranscript(item);

    this.ws.send(
      JSON.stringify({
        type: 'text',
        text,
      })
    );
  }

  /**
   * Send an initial warm greeting request based on language
   */
  public static sendInitialGreeting(lang: 'en' | 'hi' | 'as' = 'en'): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    let greetingPrompt = 'Hello, please introduce yourself gently as an AI health companion.';
    if (lang === 'hi') {
      greetingPrompt =
        'कृपया हिंदी में एक छोटा और विनम्र अभिवादन दें, और कहें कि आप उनकी बात सुनने के लिए तैयार हैं।';
    } else if (lang === 'as') {
      greetingPrompt =
        'অনুগ্ৰহ কৰি অসমীয়াত এটা চমু আৰু আন্তৰিক সম্ভাষণ জনাওক, আৰু কওক যে আপুনি মনৰ কথা শুনিবলৈ সাজু।';
    }

    this.ws.send(
      JSON.stringify({
        type: 'text',
        text: greetingPrompt,
      })
    );
  }

  /**
   * Interrupt the assistant's speech immediately
   */
  public static interruptSpeech(): void {
    // Stop all playing audio sources
    this.activeAudioSources.forEach((source) => {
      try {
        source.stop();
        source.disconnect();
      } catch (e) {
        // ignore
      }
    });
    this.activeAudioSources = [];
    if (this.outputAudioCtx) {
      this.nextStartTime = this.outputAudioCtx.currentTime;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'interrupt' }));
    }

    if (this.state === 'speaking') {
      this.setState('connected');
    }
  }

  /**
   * Disconnect and clean up
   */
  public static disconnect(): void {
    this.stopAudioCapture();
    this.interruptSpeech();

    if (this.outputAudioCtx && this.outputAudioCtx.state !== 'closed') {
      this.outputAudioCtx.close().catch(() => {});
      this.outputAudioCtx = null;
    }

    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {
        // ignore
      }
      this.ws = null;
    }

    this.setState('disconnected');
  }

  // --- Internal message handling & audio playback ---

  private static handleServerMessage(msg: any): void {
    switch (msg.type) {
      case 'session_ready':
        this.isSessionReady = true;
        this.setState('connected');
        if (this.pendingQuestionRead) {
          const pending = this.pendingQuestionRead;
          this.pendingQuestionRead = null;
          this.readAssessmentQuestion(pending);
        } else {
          // Automatically request a friendly bilingual welcome
          this.sendInitialGreeting((msg.lang || this.currentLang) as any);
        }
        break;

      case 'audio':
        if (msg.audio) {
          this.setState('speaking');
          this.playAudioChunk(msg.audio);
        }
        break;

      case 'model_text':
        if (msg.text) {
          this.accumulateModelText(msg.text);
        }
        break;

      case 'output_transcription':
        if (msg.text) {
          this.accumulateModelText(msg.text);
        }
        break;

      case 'input_transcription':
        if (msg.text) {
          this.accumulateUserText(msg.text);
        }
        break;

      case 'interrupted':
        this.interruptSpeech();
        break;

      case 'turn_complete':
        this.finalizeModelTurn();
        if (this.state === 'speaking') {
          this.setState(this.mediaStream ? 'listening' : 'connected');
        }
        break;

      case 'error':
        console.error('Gemini Live API error message:', msg.error);
        this.notifyError(msg.error || 'Gemini Live encountered an error');
        this.setState('error');
        break;

      case 'session_closed':
        this.isSessionReady = false;
        this.setState('disconnected');
        break;

      default:
        break;
    }
  }

  private static accumulateModelText(chunk: string): void {
    if (!this.currentTurnId) {
      this.currentTurnId = `mod_${Date.now()}`;
      this.currentModelTurnText = '';
    }
    this.currentModelTurnText += chunk;

    this.notifyTranscript({
      id: this.currentTurnId,
      sender: 'model',
      text: this.currentModelTurnText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isStreaming: true,
    });

    // Detect option selections tag: [OPTION_SELECTED: <id>]
    const match = this.currentModelTurnText.match(/\[OPTION_SELECTED:\s*(\d+)\]/i);
    if (match) {
      const optId = parseInt(match[1], 10);
      const turnKey = `${this.currentTurnId}_opt_${optId}`;
      if (this.lastHandledOptionTurnKey !== turnKey) {
        this.lastHandledOptionTurnKey = turnKey;
        this.notifyOptionDetected(optId, this.currentModelTurnText);
      }
    }

    // Detect explicit patient language switch tag: [LANGUAGE_SWITCH: <en|hi|as>]
    const langMatch = this.currentModelTurnText.match(/\[LANGUAGE_SWITCH:\s*(en|hi|as)\]/i);
    if (langMatch) {
      const targetLang = langMatch[1].toLowerCase() as 'en' | 'hi' | 'as';
      const langTurnKey = `${this.currentTurnId}_lang_${targetLang}`;
      if (this.lastHandledOptionTurnKey !== langTurnKey) {
        this.lastHandledOptionTurnKey = langTurnKey;
        this.notifyLanguageSwitch(targetLang);
      }
    }
  }

  private static finalizeModelTurn(): void {
    if (this.currentTurnId && this.currentModelTurnText.trim()) {
      this.notifyTranscript({
        id: this.currentTurnId,
        sender: 'model',
        text: this.currentModelTurnText.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isStreaming: false,
      });
    }
    this.currentTurnId = '';
    this.currentModelTurnText = '';
  }

  private static accumulateUserText(text: string): void {
    this.currentUserTurnText = text;
    this.notifyTranscript({
      id: `usr_${Date.now()}`,
      sender: 'user',
      text: this.currentUserTurnText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });

    // Client-side instant intent normalization on user transcript (zero API quota used)
    if (this.currentQuestionPayload && text.trim().length > 1) {
      if (this.userSpeechNormalizeTimer) {
        clearTimeout(this.userSpeechNormalizeTimer);
      }
      this.userSpeechNormalizeTimer = setTimeout(() => {
        this.checkSpokenIntentLocally(text.trim());
      }, 500);
    }
  }

  private static checkSpokenIntentLocally(spokenText: string): void {
    if (!this.currentQuestionPayload) return;
    try {
      const q = this.currentQuestionPayload;
      const screeningQuestion: ScreeningQuestion = {
        question_id: `Q${q.questionNumber}`,
        question_name: q.questionName,
        question_text: q.questionText,
        simplified_text: q.simplifiedText || q.questionText,
        category: q.category || 'general',
        options: q.options.map((o) => ({
          option_id: o.option_id,
          spoken_option: o.spoken_option,
          score: o.score,
          hindi_spoken_option: o.hindi_spoken_option,
          assamese_spoken_option: o.assamese_spoken_option,
        })),
        hindi_question_text: q.hindiQuestionText,
        hindi_simplified_text: q.hindiSimplifiedText,
        assamese_question_text: q.assameseQuestionText,
        assamese_simplified_text: q.assameseSimplifiedText,
      };

      const norm = AiNormalizer.normalizeResponse(spokenText, screeningQuestion, q.lang);
      if (norm.intent === 'option_selected' && typeof norm.selected_option === 'number') {
        const key = `user_norm_${q.questionNumber}_${norm.selected_option}`;
        if (this.lastHandledOptionTurnKey !== key) {
          this.lastHandledOptionTurnKey = key;
          this.notifyOptionDetected(norm.selected_option, spokenText);
        }
      } else if (norm.intent === 'language_change' && norm.target_language) {
        this.notifyLanguageSwitch(norm.target_language);
      } else if (norm.intent === 'repeat_question') {
        this.triggerVoiceCommand('repeat');
      } else if (norm.intent === 'simplify_question') {
        this.triggerVoiceCommand('simplify');
      } else if (norm.intent === 'speed_change') {
        if (norm.speed_target === 'slow') this.triggerVoiceCommand('speak_slower');
        else if (norm.speed_target === 'fast') this.triggerVoiceCommand('speak_fast');
      } else if (norm.intent === 'next_question') {
        this.triggerVoiceCommand('next');
      }
    } catch {
      // ignore
    }
  }

  /**
   * Schedule streaming 24kHz PCM linear audio chunks
   */
  private static async playAudioChunk(base64Audio: string): Promise<void> {
    try {
      if (!this.outputAudioCtx || this.outputAudioCtx.state === 'closed') {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        this.outputAudioCtx = new AudioContextClass({ sampleRate: 24000 });
      }

      if (this.outputAudioCtx.state === 'suspended') {
        await this.outputAudioCtx.resume();
      }

      const arrayBuffer = this.base64ToArrayBuffer(base64Audio);
      const audioBuffer = this.pcm16ToAudioBuffer(this.outputAudioCtx, arrayBuffer, 24000);

      const source = this.outputAudioCtx.createBufferSource();
      source.buffer = audioBuffer;

      // Connect to destination and also an analyzer for output visualizer
      source.connect(this.outputAudioCtx.destination);

      const currentTime = this.outputAudioCtx.currentTime;
      if (this.nextStartTime < currentTime) {
        this.nextStartTime = currentTime + 0.02; // 20ms jitter buffer
      }

      source.start(this.nextStartTime);
      this.nextStartTime += audioBuffer.duration;

      this.activeAudioSources.push(source);
      source.onended = () => {
        const idx = this.activeAudioSources.indexOf(source);
        if (idx !== -1) {
          this.activeAudioSources.splice(idx, 1);
        }
        if (this.activeAudioSources.length === 0 && this.state === 'speaking') {
          this.setState(this.mediaStream ? 'listening' : 'connected');
        }
      };

      // Notify animated audio level for AI speaker
      this.notifyAudioLevel(0.65 + Math.random() * 0.35, 'model');
    } catch (e) {
      console.warn('Error playing audio chunk:', e);
    }
  }

  // --- Audio Format Conversion Utilities ---

  private static floatTo16BitPCM(float32Array: Float32Array): ArrayBuffer {
    const buffer = new ArrayBuffer(float32Array.length * 2);
    const view = new DataView(buffer);
    let offset = 0;
    for (let i = 0; i < float32Array.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return buffer;
  }

  private static arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private static base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private static pcm16ToAudioBuffer(
    audioCtx: AudioContext,
    arrayBuffer: ArrayBuffer,
    sampleRate = 24000
  ): AudioBuffer {
    const dataView = new DataView(arrayBuffer);
    const numSamples = Math.floor(arrayBuffer.byteLength / 2);
    const audioBuffer = audioCtx.createBuffer(1, numSamples, sampleRate);
    const channelData = audioBuffer.getChannelData(0);

    for (let i = 0; i < numSamples; i++) {
      const int16 = dataView.getInt16(i * 2, true);
      channelData[i] = int16 < 0 ? int16 / 0x8000 : int16 / 0x7fff;
    }
    return audioBuffer;
  }

  // --- State & Observer subscriptions ---

  private static setState(newState: LiveConnectionState): void {
    if (this.state === newState) return;
    this.state = newState;
    this.stateListeners.forEach((cb) => cb(newState));
  }

  private static notifyAudioLevel(level: number, source: 'user' | 'model'): void {
    this.audioLevelListeners.forEach((cb) => cb(level, source));
  }

  private static notifyTranscript(item: LiveTranscriptItem): void {
    this.transcriptListeners.forEach((cb) => cb(item));
  }

  private static notifyError(err: string): void {
    this.errorListeners.forEach((cb) => cb(err));
  }

  public static onStateChange(cb: StateListener): () => void {
    this.stateListeners.add(cb);
    cb(this.state);
    return () => this.stateListeners.delete(cb);
  }

  public static onAudioLevel(cb: AudioLevelListener): () => void {
    this.audioLevelListeners.add(cb);
    return () => this.audioLevelListeners.delete(cb);
  }

  public static onTranscript(cb: TranscriptListener): () => void {
    this.transcriptListeners.add(cb);
    return () => this.transcriptListeners.delete(cb);
  }

  public static onError(cb: ErrorListener): () => void {
    this.errorListeners.add(cb);
    return () => this.errorListeners.delete(cb);
  }

  public static getState(): LiveConnectionState {
    return this.state;
  }

  public static isReady(): boolean {
    return this.isSessionReady && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public static isReading(): boolean {
    return this.isReadingAssessmentQuestion;
  }

  public static onOptionDetected(cb: OptionDetectedListener): () => void {
    this.optionDetectedListeners.add(cb);
    return () => this.optionDetectedListeners.delete(cb);
  }

  private static notifyOptionDetected(optionId: number, rawText: string): void {
    this.optionDetectedListeners.forEach((cb) => cb(optionId, rawText));
  }

  public static onReadingStateChange(cb: ReadingStateListener): () => void {
    this.readingStateListeners.add(cb);
    return () => this.readingStateListeners.delete(cb);
  }

  private static notifyReadingState(isReading: boolean, questionNumber: number): void {
    this.readingStateListeners.forEach((cb) => cb(isReading, questionNumber));
  }

  public static onLanguageSwitch(cb: LanguageSwitchListener): () => void {
    this.languageSwitchListeners.add(cb);
    return () => this.languageSwitchListeners.delete(cb);
  }

  private static notifyLanguageSwitch(newLang: 'en' | 'hi' | 'as'): void {
    this.languageSwitchListeners.forEach((cb) => cb(newLang));
  }

  /**
   * Take over reading the clinical assessment question and its options out loud
   * in English, Hindi, or Assamese with the warm, human-like Live Voice companion.
   */
  public static readAssessmentQuestion(payload: AssessmentQuestionVoicePayload): void {
    this.currentQuestionPayload = payload;
    this.currentLang = payload.lang;
    this.isReadingAssessmentQuestion = true;
    this.notifyReadingState(true, payload.questionNumber);

    // Stop any in-flight speech
    this.interruptSpeech();

    // Make sure mic audio capture is running for real-time live interaction
    this.startAudioCapture().catch(() => {});

    // Immediately stop any lingering audio playback from the previous question
    this.interruptSpeech();

    // If WebSocket is not ready yet, queue the question and connect
    if (!this.isReady()) {
      this.pendingQuestionRead = payload;
      this.connect(payload.lang, `Clinical Screening: Question ${payload.questionNumber} of ${payload.totalQuestions}`);
      return;
    }

    let promptText = '';

    if (payload.lang === 'hi') {
      const qText = payload.isSimplified
        ? payload.hindiSimplifiedText || payload.hindiQuestionText || payload.questionText
        : payload.hindiQuestionText || payload.questionText;

      const optsText = payload.options
        .map(
          (o) =>
            `विकल्प ${o.option_id}: ${o.hindi_spoken_option || o.spoken_option}`
        )
        .join('\n');

      promptText = `[CLINICAL ASSESSMENT - READ QUESTION & OPTIONS IN HINDI]
कृपया मरीज के लिए प्रश्न ${payload.questionNumber} (कुल ${payload.totalQuestions}: ${payload.questionName}) और इसके सभी विकल्पों को बहुत ही मधुर, स्पष्ट और आत्मीय हिंदी में बोलकर सुनाएं।

सवाल: "${qText}"

विकल्प:
${optsText}

निर्देश:
1. आवाज़ बहुत विनम्र, स्पष्ट और शांत रखें${payload.speed === 'slow' ? ' (धीमी गति)' : payload.speed === 'fast' ? ' (तेज़ गति)' : ' (सामान्य गति)'}।
2. पहले सवाल को आराम से पढ़ें।
3. फिर हर विकल्प को उसके नंबर के साथ बोलें (उदा. "विकल्प १: ... विकल्प २: ...")।
4. पढ़ने के बाद उनसे पूछें कि वे क्या चुनना चाहते हैं।
5. जब मरीज अपना जवाब दे (जैसे "विकल्प २", "दूसरा", आदि), तो संक्षेप में पुष्टि करें और उत्तर में [OPTION_SELECTED: <option_id>] शामिल करें।
6. अति-महत्वपूर्ण नियम: मरीज से कभी न पूछें कि "क्या हम अगले सवाल पर चलें?" या उनके "अगला/Next" कहने का इंतज़ार न करें। विकल्प मिलते ही सिस्टम बिना मरीज के प्रॉम्प्ट किए स्वतः अगले प्रश्न पर चला जाएगा।`;
    } else if (payload.lang === 'as') {
      const qText = payload.isSimplified
        ? payload.assameseSimplifiedText || payload.assameseQuestionText || payload.questionText
        : payload.assameseQuestionText || payload.questionText;

      const optsText = payload.options
        .map(
          (o) =>
            `বিকল্প ${o.option_id}: ${o.assamese_spoken_option || o.spoken_option}`
        )
        .join('\n');

      promptText = `[CLINICAL ASSESSMENT - READ QUESTION & OPTIONS IN ASSAMESE]
অনুগ্ৰহ কৰি প্ৰশ্ন ${payload.questionNumber} (মুঠ ${payload.totalQuestions}: ${payload.questionName}) আৰু ইয়াৰ সকলো উত্তৰ বিকল্প আন্তৰিক, স্পষ্ট আৰু শান্ত অসমীয়াত পঢ়ি শুনাওক।

প্ৰশ্ন: "${qText}"

বিকল্পসমূহ:
${optsText}

নিৰ্দেশনা:
1. অতি শান্ত আৰু সহজ ভাষাত কওক${payload.speed === 'slow' ? ' (লাহেকৈ)' : payload.speed === 'fast' ? ' (সোনকালে)' : ' (স্বাভাৱিক গতিত)'}।
2. প্ৰথমে প্ৰশ্নটো ধীৰে-সুস্থে পঢ়ক।
3. তাৰ পিছত প্ৰতিটো বিকল্প তাৰ নম্বৰৰ সৈতে স্পষ্টকৈ পঢ়ক (যেনে "বিকল্প ১: ... বিকল্প ২: ...")।
4. পঢ়াৰ অন্তত সুধক যে তেওঁলোকে কোনটো বিকল্প বাছি ল’ব বিচাৰে।
5. যেতিয়া ৰোগীয়ে উত্তৰ দিব, আন্তৰিকতাৰে সঁহাৰি জনাওক আৰু আপোনাৰ উত্তৰত [OPTION_SELECTED: <option_id>] অন্তৰ্ভুক্ত কৰক।
6. অতি গুৰুত্বপূৰ্ণ নিয়ম: ৰোগীক কেতিয়াও নুসুধিব "আমি পিছৰ প্ৰশ্নলৈ যাওঁ নেকি?" বা ৰোগীৰ অনুমতিৰ বাবে অপেক্ষা নকৰিব। বিকল্প নিশ্চিত হোৱাৰ লগে লগে ব্যৱস্থাটো স্বয়ংক্ৰিয়ভাৱে পিছৰ প্ৰশ্নলৈ যাব।`;
    } else {
      const qText = payload.isSimplified
        ? payload.simplifiedText || payload.questionText
        : payload.questionText;

      const optsText = payload.options
        .map((o) => `Option ${o.option_id}: ${o.spoken_option}`)
        .join('\n');

      promptText = `[CLINICAL ASSESSMENT - READ QUESTION & OPTIONS IN ENGLISH]
Please read Question ${payload.questionNumber} of ${payload.totalQuestions} (${payload.questionName}) and all response options aloud clearly, warmly, and empathetically to the patient.

Question: "${qText}"

Options:
${optsText}

Instructions:
1. Speak in a gentle, warm tone${payload.speed === 'slow' ? ' at a slow, calm pace' : payload.speed === 'fast' ? ' at a brisk, clear pace' : ' at a natural pace'}.
2. First read the question clearly.
3. Then read each option clearly with its number (e.g. "Option 1: ... Option 2: ...").
4. Conclude by warmly asking them which option fits them best or how they have been feeling.
5. When the user responds with their choice, acknowledge warmly and include [OPTION_SELECTED: <option_id>] in your reply.
6. CRITICAL RULE - AUTOMATIC TRANSITION (NO PROMPTING FROM PATIENT): The system must go to the next question without prompting from the patient. NEVER ask the patient "Shall we move to the next question?", "Are you ready for the next question?", or "Say next to proceed". Do NOT wait for the patient to prompt you to move forward. As soon as [OPTION_SELECTED: <option_id>] is provided, the system advances automatically.`;
    }

    this.sendTextMessage(promptText);
  }

  /**
   * Triggers active voice prompts ("Repeat That", "I didn't understand", "Speak slower", "Speak fast")
   * directly inside the active Live Voice conversation session.
   */
  public static triggerVoiceCommand(
    command: 'repeat' | 'simplify' | 'speak_slower' | 'speak_fast' | 'next'
  ): void {
    if (!this.currentQuestionPayload) return;
    const payload = this.currentQuestionPayload;
    let commandText = '';

    if (command === 'repeat') {
      if (payload.lang === 'hi') {
        commandText = `मरीज ने कहा: "फिर से बोलो"। कृपया प्रश्न ${payload.questionNumber} और इसके सभी विकल्पों को दोबारा विनम्रता से बोलकर सुनाएं।`;
      } else if (payload.lang === 'as') {
        commandText = `ৰোগীয়ে ক’লে: "পুনৰ কোৱা"। অনুগ্ৰহ কৰি প্ৰশ্ন ${payload.questionNumber} আৰু ইয়াৰ সকলো বিকল্প পুনৰ পঢ়ি শুনাওক।`;
      } else {
        commandText = `The patient asked: "Repeat That". Please repeat Question ${payload.questionNumber} and all its options clearly now.`;
      }
    } else if (command === 'simplify') {
      payload.isSimplified = true;
      if (payload.lang === 'hi') {
        const qText = payload.hindiSimplifiedText || payload.hindiQuestionText || payload.questionText;
        commandText = `मरीज ने कहा: "समझ नहीं आया"। कृपया उन्हें तसल्ली दें और बहुत ही सरल शब्दों में समझाएं: "${qText}" और फिर विकल्प बताएं।`;
      } else if (payload.lang === 'as') {
        const qText = payload.assameseSimplifiedText || payload.assameseQuestionText || payload.questionText;
        commandText = `ৰোগীয়ে ক’লে: "বুজি পোৱা নাই"। অনুগ্ৰহ কৰি তেওঁলোকক সান্ত্বনা দি অতি সহজ অসমীয়াত বুজাই কওক: "${qText}" আৰু বিকল্পসমূহ কওক।`;
      } else {
        const qText = payload.simplifiedText || payload.questionText;
        commandText = `The patient said: "I didn't understand". Please reassure them and explain this question in very simple everyday words: "${qText}" and read the options clearly.`;
      }
    } else if (command === 'speak_slower') {
      payload.speed = 'slow';
      if (payload.lang === 'hi') {
        commandText = `मरीज ने कहा: "धीरे बोलो"। कृपया थोड़ी धीमी और सहज गति से प्रश्न ${payload.questionNumber} और विकल्प पढ़ें।`;
      } else if (payload.lang === 'as') {
        commandText = `ৰোগীয়ে ক’লে: "লাহেकৈ কোৱা"। অনুগ্ৰহ কৰি লাহেकৈ প্ৰশ্ন ${payload.questionNumber} আৰু বিকল্পসমূহ পঢ়ক।`;
      } else {
        commandText = `The patient asked to speak slower. Please acknowledge warmly and re-read Question ${payload.questionNumber} at a slower, relaxed pace.`;
      }
    } else if (command === 'speak_fast') {
      payload.speed = 'fast';
      if (payload.lang === 'hi') {
        commandText = `मरीज ने कहा: "तेज़ बोलो"। कृपया थोड़ी तेज़ और स्पष्ट गति से प्रश्न ${payload.questionNumber} और विकल्प पढ़ें।`;
      } else if (payload.lang === 'as') {
        commandText = `ৰোগীয়ে ক’লে: "সোনকালে কোৱা"। অনুগ্ৰহ কৰি অলপ সোনকালে প্ৰশ্ন ${payload.questionNumber} আৰু বিকল্পসমূহ পঢ়ক।`;
      } else {
        commandText = `The patient asked to speak faster. Please acknowledge and read at a brisk, energetic pace.`;
      }
    } else if (command === 'next') {
      if (payload.lang === 'hi') {
        commandText = `मरीज ने कहा: "अगला सवाल"। कृपया बिना किसी संकोच के अगले सवाल पर आगे बढ़ें।`;
      } else if (payload.lang === 'as') {
        commandText = `ৰোগীয়ে ক’লে: "পিছৰ প্ৰশ্ন"। অনুগ্ৰহ কৰি পলম নকৰি পিছৰ প্ৰশ্নলৈ আগবাঢ়ক।`;
      } else {
        commandText = `The patient said: "Next question". Moving smoothly to the next question.`;
      }
    }

    this.interruptSpeech();
    this.sendTextMessage(commandText);
  }

  /**
   * Fallback text/REST conversation method with gemini-3.8-flash and browser TTS
   * if WebSocket is unavailable or blocked in certain restricted environments.
   */
  public static async sendFallbackChatMessage(
    message: string,
    lang: 'en' | 'hi' | 'as' = 'en',
    history: { role: 'user' | 'assistant'; text: string }[] = []
  ): Promise<string> {
    const res = await fetch('/api/conversational/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, lang, history }),
    });
    if (!res.ok) {
      throw new Error(`Chat API error ${res.status}`);
    }
    const data = await res.json();
    return data.reply || '';
  }
}
