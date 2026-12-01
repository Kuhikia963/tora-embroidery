import React from 'react';
import { Mic, MicOff, Volume2, Sparkles, Hand, RotateCcw, HelpCircle, Pause, Play, Clock, Coffee, BookOpen } from 'lucide-react';
import { motion } from 'motion/react';
import { ConversationInteractionState } from '../types/clinical';

interface VoiceCompanionAvatarProps {
  isSpeaking: boolean;
  isListening: boolean;
  isProcessing: boolean;
  currentPhase: string;
  onInterruptAndSpeak: () => void;
  onToggleMic: () => void;
  speechSpeedLabel: string;
  languageLabel: string;
  audioLevel?: number;
  micErrorNotice?: string | null;
  onRequestMicPermission?: () => void;
  onOpenLiveVoice?: () => void;
  onTriggerVoicePrompt?: (action: 'repeat' | 'simplify' | 'speak_slower' | 'speak_fast' | 'pause' | 'resume' | 'more_time' | 'break') => void;
  voiceEngine?: 'live' | 'standard';
  onToggleVoiceEngine?: () => void;
  liveConnectionState?: string;
  isLiveReading?: boolean;
  interactionState?: ConversationInteractionState;
  isPaused?: boolean;
  interactionMode?: 'voice' | 'read_only';
  onToggleInteractionMode?: (mode: 'voice' | 'read_only') => void;
}

export const VoiceCompanionAvatar: React.FC<VoiceCompanionAvatarProps> = ({
  isSpeaking,
  isListening,
  isProcessing,
  currentPhase,
  onInterruptAndSpeak,
  onToggleMic,
  speechSpeedLabel,
  languageLabel,
  audioLevel = 0,
  micErrorNotice,
  onRequestMicPermission,
  onOpenLiveVoice,
  onTriggerVoicePrompt,
  voiceEngine = 'live',
  onToggleVoiceEngine,
  liveConnectionState = 'connected',
  isLiveReading = false,
  interactionState = 'LISTENING',
  isPaused = false,
  interactionMode = 'voice',
  onToggleInteractionMode,
}) => {
  const getStatusMessage = () => {
    if (interactionMode === 'read_only') return 'Read Only mode active — read quietly and tap your answer below.';
    if (micErrorNotice) return 'Microphone issue detected — click to reconnect';
    if (isPaused) return 'Assessment paused. Take your time.';
    if (interactionState === 'CLARIFYING') return 'Asking for clarification...';
    if (interactionState === 'RECOVERING') return 'Recovering speech connection...';
    if (interactionState === 'RESUMING') return 'Resuming assessment seamlessly...';
    if (interactionState === 'WAITING') return "Waiting quietly. Here whenever you're ready.";
    if (isProcessing || interactionState === 'PROCESSING') return 'Understanding your answer...';
    if (isSpeaking || interactionState === 'RESPONDING') {
      if (voiceEngine === 'live') {
        return `Live Voice speaking (${languageLabel})`;
      }
      if (currentPhase === 'sensitive_preamble') return 'Speaking gently with reassurance...';
      if (currentPhase === 'question_text') return 'Reading question slowly...';
      if (currentPhase === 'reading_option') return 'Reading available choices...';
      if (currentPhase === 'prompt_answer') return 'Asking for your choice...';
      return 'Speaking in calm, warm female voice...';
    }
    if (isListening || interactionState === 'LISTENING') {
      if (audioLevel > 8) return 'Hearing your voice...';
      return voiceEngine === 'live'
        ? `Live Voice listening in ${languageLabel}...`
        : 'Listening... speak choice or thought';
    }
    return voiceEngine === 'live'
      ? `Live Voice Companion ready (${languageLabel})`
      : 'Calm Female Companion ready';
  };

  const getInteractionStateBadge = () => {
    if (interactionMode === 'read_only') {
      return {
        label: 'READ ONLY MODE',
        bg: 'bg-stone-100 text-stone-700 border-stone-300',
        dot: 'bg-stone-500',
      };
    }
    switch (interactionState) {
      case 'LISTENING':
        return {
          label: 'LISTENING',
          bg: 'bg-violet-50 text-violet-700 border-violet-200',
          dot: 'bg-violet-500 animate-pulse',
        };
      case 'PROCESSING':
        return {
          label: 'PROCESSING',
          bg: 'bg-blue-50 text-blue-700 border-blue-200',
          dot: 'bg-blue-500 animate-spin',
        };
      case 'RESPONDING':
        return {
          label: 'RESPONDING',
          bg: 'bg-purple-50 text-purple-800 border-purple-200',
          dot: 'bg-purple-500 animate-pulse',
        };
      case 'CLARIFYING':
        return {
          label: 'CLARIFYING',
          bg: 'bg-amber-50 text-amber-800 border-amber-200',
          dot: 'bg-amber-500 animate-ping',
        };
      case 'WAITING':
        return {
          label: 'WAITING',
          bg: 'bg-stone-100 text-stone-700 border-stone-300',
          dot: 'bg-stone-400',
        };
      case 'RECOVERING':
        return {
          label: 'RECOVERING',
          bg: 'bg-rose-50 text-rose-700 border-rose-200',
          dot: 'bg-rose-500 animate-pulse',
        };
      case 'RESUMING':
        return {
          label: 'RESUMING',
          bg: 'bg-violet-50 text-violet-800 border-violet-300',
          dot: 'bg-violet-600',
        };
      default:
        return {
          label: 'ACTIVE',
          bg: 'bg-slate-50 text-slate-700 border-slate-200',
          dot: 'bg-slate-400',
        };
    }
  };

  const badge = getInteractionStateBadge();

  return (
    <div className="bg-stone-50/80 border border-stone-200 rounded-2xl p-4 sm:p-5 flex flex-col items-center text-center relative overflow-hidden">
      {/* Visual Aura & Avatar */}
      <div className="relative mb-3 flex items-center justify-center">
        {/* Animated ambient ripple circles */}
        {isSpeaking && (
          <>
            <motion.div
              className="absolute w-24 h-24 rounded-full bg-purple-200/50"
              animate={{ scale: [1, 1.4, 1], opacity: [0.6, 0.1, 0.6] }}
              transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
            />
            <motion.div
              className="absolute w-20 h-20 rounded-full bg-purple-300/40"
              animate={{ scale: [1, 1.25, 1], opacity: [0.7, 0.2, 0.7] }}
              transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
            />
          </>
        )}

        {isListening && (
          <>
            <motion.div
              className="absolute w-24 h-24 rounded-full bg-violet-200/60"
              animate={{
                scale: [1, 1 + (audioLevel / 100) * 0.5, 1],
                opacity: [0.8, 0.3, 0.8],
              }}
              transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
            />
          </>
        )}

        {/* Center Orb */}
        <div
          className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm ${
            isSpeaking
              ? 'bg-gradient-to-br from-purple-500 to-purple-700 text-white shadow-purple-500/20'
              : isListening
              ? audioLevel > 10
                ? 'bg-gradient-to-br from-violet-400 to-violet-600 text-white ring-4 ring-violet-300 ring-offset-2'
                : 'bg-gradient-to-br from-violet-500 to-violet-700 text-white shadow-violet-500/20'
              : 'bg-stone-200 text-stone-600'
          }`}
        >
          {interactionMode === 'read_only' ? (
            <BookOpen className="w-7 h-7 text-stone-600" />
          ) : isSpeaking ? (
            <Volume2 className="w-7 h-7 animate-pulse" />
          ) : isListening ? (
            <Mic className={`w-7 h-7 ${audioLevel > 10 ? 'scale-110' : ''} transition-transform`} />
          ) : (
            <Sparkles className="w-7 h-7" />
          )}
        </div>
      </div>

      {/* Real-time Audio Level Equalizer Bars when listening */}
      {isListening && (
        <div className="flex items-center space-x-1 mb-2 h-4">
          {[0.4, 0.7, 1, 0.8, 0.5].map((factor, idx) => {
            const barHeight = Math.max(
              3,
              Math.min(16, Math.round(3 + (audioLevel * factor) / 4))
            );
            return (
              <span
                key={idx}
                style={{ height: `${barHeight}px` }}
                className={`w-1 rounded-full transition-all duration-75 ${
                  audioLevel > 8 ? 'bg-violet-500' : 'bg-stone-300'
                }`}
              />
            );
          })}
          <span className="text-[10px] font-medium text-violet-700 ml-1.5">
            {audioLevel > 8 ? 'Voice active' : 'Mic ready'}
          </span>
        </div>
      )}

      {/* Voice Persona Metadata */}
      <div className="space-y-1 max-w-md">
        <div className="flex items-center justify-center space-x-2">
          <span className="text-sm font-semibold text-stone-800">
            Calm Health Companion
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-stone-200/80 text-stone-700 font-medium">
            {languageLabel} • {speechSpeedLabel}
          </span>
        </div>

        {/* Conceptual Interaction State Badge */}
        <div className="flex items-center justify-center gap-2 pt-1">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border tracking-wider ${badge.bg}`}
          >
            <span className={`inline-block w-2 h-2 rounded-full ${badge.dot}`} />
            <span>{badge.label}</span>
          </span>
          {isPaused && (
            <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 font-semibold px-2 py-0.5 rounded-full">
              PAUSED
            </span>
          )}
        </div>

        {/* Live Voice Interactive Engine Pill */}
        <div className="flex items-center justify-center gap-2 pt-0.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              voiceEngine === 'live'
                ? 'bg-purple-100/90 text-purple-900 border border-purple-300 shadow-2xs'
                : 'bg-stone-200 text-stone-700'
            }`}
          >
            <Sparkles
              className={`w-3 h-3 ${
                voiceEngine === 'live'
                  ? 'text-purple-600 animate-pulse'
                  : 'text-stone-400'
              }`}
            />
            <span>
              {voiceEngine === 'live'
                ? 'Gemini Live Voice Active'
                : 'Standard TTS Voice'}
            </span>
          </span>
          {onToggleVoiceEngine && (
            <button
              type="button"
              onClick={onToggleVoiceEngine}
              className="text-[10px] text-purple-700 hover:text-purple-900 underline font-medium"
              title="Switch voice reading engine"
            >
              Switch to {voiceEngine === 'live' ? 'Standard' : 'Live Voice'}
            </button>
          )}
        </div>

        <p
          className={`text-xs font-medium min-h-[20px] leading-snug flex items-center justify-center ${
            micErrorNotice ? 'text-amber-700' : 'text-purple-800'
          }`}
        >
          {getStatusMessage()}
        </p>
      </div>

      {/* Microphone Error / Warning Banner */}
      {micErrorNotice && (
        <div className="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5 text-left w-full">
          <p className="font-semibold text-[11px]">{micErrorNotice}</p>
          {onRequestMicPermission && (
            <button
              type="button"
              onClick={onRequestMicPermission}
              className="inline-flex items-center space-x-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              <Mic className="w-3 h-3" />
              <span>Allow Microphone Access</span>
            </button>
          )}
        </div>
      )}

      {/* Read Only Mode Banner or Voice Interaction Controls */}
      {interactionMode === 'read_only' ? (
        <div className="w-full mt-4 p-3.5 rounded-xl bg-stone-100 border border-stone-200 text-left space-y-2.5">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-stone-700" />
            <span className="text-xs font-bold text-stone-900">Read Only Mode Active</span>
          </div>
          <p className="text-[11px] text-stone-600 leading-relaxed">
            All voice options alongside each question are turned off. Take your time to read questions and select choices at your own pace.
          </p>
          {onToggleInteractionMode && (
            <button
              id="avatar-switch-to-voice-btn"
              type="button"
              onClick={() => onToggleInteractionMode('voice')}
              className="w-full mt-1.5 py-2 px-3 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Turn Voice Mode ON</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Interruption & Mic Interaction Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {/* Barge-In Button */}
            {isSpeaking && (
              <button
                id="avatar-interrupt-speak-btn"
                type="button"
                onClick={onInterruptAndSpeak}
                className="min-h-[42px] inline-flex items-center space-x-1.5 px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-full text-xs font-bold shadow-2xs transition-colors cursor-pointer touch-manipulation"
                title="Interrupt speech and start speaking immediately"
              >
                <Hand className="w-3.5 h-3.5 text-amber-800" />
                <span>Interrupt &amp; Speak</span>
              </button>
            )}

            {/* Microphone Toggle */}
            <button
              id="avatar-toggle-mic-btn"
              type="button"
              onClick={onToggleMic}
              className={`min-h-[42px] inline-flex items-center space-x-1.5 px-4 py-2 rounded-full text-xs font-bold shadow-2xs transition-all cursor-pointer touch-manipulation ${
                isListening
                  ? 'bg-violet-600 hover:bg-violet-700 text-white ring-2 ring-violet-300 ring-offset-1'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
              }`}
            >
              {isListening ? (
                <>
                  <Mic className="w-3.5 h-3.5 animate-bounce" />
                  <span>Mic ON (Listening...)</span>
                </>
              ) : (
                <>
                  <MicOff className="w-3.5 h-3.5 text-slate-400" />
                  <span>Turn on Mic</span>
                </>
              )}
            </button>
          </div>

          {/* Active Voice Prompts Panel */}
          <div className="w-full mt-3.5 p-3 rounded-xl bg-purple-50/70 border border-purple-200/90 text-left space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-purple-950 flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full bg-purple-600 animate-pulse"></span>
                Active Voice Prompts
              </span>
              <span className="text-[10px] text-purple-700 bg-purple-100/90 border border-purple-200 px-1.5 py-0.5 rounded font-medium">
                Speak or Tap
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              You can say any of these prompts aloud to control the screening:
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                id="avatar-prompt-repeat-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.('repeat')}
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-100/80 active:bg-purple-200 border border-purple-200 text-slate-800 transition-colors flex items-center gap-1.5 text-left font-semibold shadow-2xs cursor-pointer touch-manipulation"
                title="Repeat That"
              >
                <RotateCcw className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="truncate">"Repeat That"</span>
              </button>
              <button
                id="avatar-prompt-simplify-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.('simplify')}
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-100/80 active:bg-purple-200 border border-purple-200 text-slate-800 transition-colors flex items-center gap-1.5 text-left font-semibold shadow-2xs cursor-pointer touch-manipulation"
                title="I didn't understand"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">"I didn't understand"</span>
              </button>
              <button
                id="avatar-prompt-slow-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.('speak_slower')}
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-100/80 active:bg-purple-200 border border-purple-200 text-slate-800 transition-colors flex items-center gap-1.5 text-left font-semibold shadow-2xs cursor-pointer touch-manipulation"
                title="Speak slower"
              >
                <span className="text-xs">🐢</span>
                <span className="truncate">"Speak slower"</span>
              </button>
              <button
                id="avatar-prompt-fast-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.('speak_fast')}
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-100/80 active:bg-purple-200 border border-purple-200 text-slate-800 transition-colors flex items-center gap-1.5 text-left font-semibold shadow-2xs cursor-pointer touch-manipulation"
                title="Speak fast"
              >
                <span className="text-xs">⚡</span>
                <span className="truncate">"Speak fast"</span>
              </button>
              <button
                id="avatar-prompt-pause-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.(isPaused ? 'resume' : 'pause')}
                className={`min-h-[40px] px-2.5 py-2 rounded-lg border transition-colors flex items-center gap-1.5 text-left font-semibold shadow-2xs cursor-pointer touch-manipulation ${
                  isPaused
                    ? 'bg-violet-50 hover:bg-violet-100 border-violet-300 text-violet-900'
                    : 'bg-white hover:bg-purple-100/80 border-purple-200 text-slate-800'
                }`}
                title={isPaused ? "Let's continue" : 'Wait a moment'}
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                ) : (
                  <Pause className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                )}
                <span className="truncate">{isPaused ? '"Let\'s continue"' : '"Wait a moment"'}</span>
              </button>
              <button
                id="avatar-prompt-more-time-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.('more_time')}
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-100/80 active:bg-purple-200 border border-purple-200 text-slate-800 transition-colors flex items-center gap-1.5 text-left font-semibold shadow-2xs cursor-pointer touch-manipulation"
                title="Need more time"
              >
                <Clock className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="truncate">"Need more time"</span>
              </button>
              <button
                id="avatar-prompt-break-btn"
                type="button"
                onClick={() => onTriggerVoicePrompt?.('break')}
                className="min-h-[40px] px-2.5 py-2 rounded-lg bg-white hover:bg-purple-100/80 active:bg-purple-200 border border-purple-200 text-slate-800 transition-colors flex items-center gap-1.5 text-left font-semibold col-span-2 shadow-2xs cursor-pointer touch-manipulation"
                title="Need a break"
              >
                <Coffee className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">"Need a break" (answers are 100% saved)</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
