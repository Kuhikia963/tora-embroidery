import React, { useState, useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  Play,
  Pause,
  HelpCircle,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Send,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Mic,
  MicOff,
  Gauge,
  Check,
  Keyboard,
  ListRestart,
  Repeat1,
  BookOpen,
  ListOrdered,
  Languages,
  X,
} from 'lucide-react';
import { AppLanguage, VoiceService, VoiceSpeed } from '../services/voiceService';
import {
  AnswerOption,
  QuestionScoreRecord,
  ScreeningQuestion,
  AssessmentVoiceState,
  MicrophoneStatus,
} from '../types/clinical';
import { QuestionAudioToolbar } from './QuestionAudioToolbar';

interface ActiveQuestionCardProps {
  question: ScreeningQuestion;
  questionIndex: number;
  totalQuestions: number;
  currentReadingOptionId?: number;
  currentReadingOptionIndex?: number;
  isSpeaking: boolean;
  selectedOptionId?: number;
  onSelectOption: (optionId: number, transcriptUsed?: string) => void;
  onRepeatQuestion: (simplify?: boolean) => void;
  onSpeedCommand: (speed: VoiceSpeed) => void;
  onTriggerVoicePrompt?: (action: 'repeat' | 'simplify' | 'speak_slower' | 'speak_fast') => void;
  onPreviousQuestion?: () => void;
  onNextQuestion?: () => void;
  onJumpToQuestion?: (index: number) => void;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
  answeredRecords?: QuestionScoreRecord[];
  lang: AppLanguage;
  speechSpeed: VoiceSpeed;
  liveTranscript: string;
  ambiguityClarification: { questionText: string; options: [number, number] } | null;
  onConfirmAmbiguity: (optionId: number) => void;
  supportiveNotice: string | null;
  isSimplifiedActive: boolean;
  onManualTextSubmit: (text: string) => void;
  isListening?: boolean;
  audioLevel?: number;
  onToggleMic?: () => void;
  assessmentVoiceState?: AssessmentVoiceState;
  onContinuationConfirm?: (resume: boolean) => void;
  onResumeReading?: () => void;
  onInterruptAndPause?: () => void;
  onReadOptionsAgain?: () => void;
  onRepeatLastOption?: () => void;
  autoReadEnabled?: boolean;
  onToggleAutoRead?: (enabled: boolean) => void;
  onPlayAudio?: () => void;
  onPauseAudio?: () => void;
  onResumeAudio?: () => void;
  onReplayAudio?: () => void;
  onStopAudio?: () => void;
  interactionMode?: 'voice' | 'read_only';
  onToggleInteractionMode?: (mode: 'voice' | 'read_only') => void;
  confirmingAdvanceOptionId?: number | null;
  micNotice?: string | null;
  onRequestMicPermission?: () => void;
  onLanguageChange?: (lang: AppLanguage) => void;
  micStatus?: MicrophoneStatus;
  scoringConfigured?: boolean;
}

export const ActiveQuestionCard: React.FC<ActiveQuestionCardProps> = ({
  question,
  questionIndex,
  totalQuestions,
  currentReadingOptionId,
  currentReadingOptionIndex,
  isSpeaking,
  selectedOptionId,
  onSelectOption,
  onRepeatQuestion,
  onSpeedCommand,
  onTriggerVoicePrompt,
  onPreviousQuestion,
  onNextQuestion,
  onJumpToQuestion,
  canGoPrevious = false,
  canGoNext = false,
  answeredRecords = [],
  lang,
  onLanguageChange,
  speechSpeed,
  liveTranscript,
  ambiguityClarification,
  onConfirmAmbiguity,
  supportiveNotice,
  isSimplifiedActive,
  onManualTextSubmit,
  isListening = false,
  audioLevel = 0,
  onToggleMic,
  assessmentVoiceState,
  onContinuationConfirm,
  onResumeReading,
  onInterruptAndPause,
  onReadOptionsAgain,
  onRepeatLastOption,
  autoReadEnabled = true,
  onToggleAutoRead,
  onPlayAudio,
  onPauseAudio,
  onResumeAudio,
  onReplayAudio,
  onStopAudio,
  interactionMode = 'voice',
  onToggleInteractionMode,
  confirmingAdvanceOptionId,
  micNotice,
  onRequestMicPermission,
  micStatus = 'ready',
  scoringConfigured = true,
}) => {
  const [typedInput, setTypedInput] = useState('');
  const [showManualSimulator, setShowManualSimulator] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  // Gently keep the currently spoken option visible on compact mobile screens
  useEffect(() => {
    if (
      interactionMode === 'read_only' ||
      !isSpeaking ||
      currentReadingOptionId === undefined ||
      typeof window === 'undefined' ||
      window.innerWidth >= 1024
    ) {
      return;
    }
    const el = document.getElementById(`option-card-${currentReadingOptionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentReadingOptionId, isSpeaking, interactionMode]);

  // Get localized question text
  let questionDisplay = question.question_text;
  if (lang === 'hi') {
    questionDisplay = isSimplifiedActive
      ? question.hindi_simplified_text || question.hindi_question_text || question.question_text
      : question.hindi_question_text || question.question_text;
  } else if (lang === 'as') {
    questionDisplay = isSimplifiedActive
      ? question.assamese_simplified_text || question.assamese_question_text || question.question_text
      : question.assamese_question_text || question.question_text;
  } else if (isSimplifiedActive) {
    questionDisplay = question.simplified_text || question.question_text;
  }

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedInput.trim()) return;
    onManualTextSubmit(typedInput.trim());
    setTypedInput('');
  };

  const answeredCount = answeredRecords.filter((r) => r.answered).length;
  const isCurrentAnswered = !!selectedOptionId;
  const isLastQuestion = questionIndex === totalQuestions - 1;

  return (
    <div
      id="active-screening-card"
      className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden transition-all"
    >
      {/* 1. Header Progress & Meta Banner */}
      <div className="bg-slate-50/80 border-b border-slate-200 px-3.5 sm:px-5 py-2.5 sm:py-3.5 landscape:py-2 landscape:px-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-2.5">
          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
            <span className="text-[11px] sm:text-xs font-bold text-slate-700 uppercase tracking-wider bg-white px-2 sm:px-2.5 py-1 rounded-md border border-slate-200/70 shadow-2xs">
              Question {questionIndex + 1} of {totalQuestions}
            </span>
            <span className="inline-flex items-center px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-semibold bg-purple-50 text-purple-800 border border-purple-200/80">
              {question.category}
            </span>
            {question.is_sensitive && (
              <span className="inline-flex items-center px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                <ShieldAlert className="w-3.5 h-3.5 mr-1 text-rose-600" />
                Sensitive Item
              </span>
            )}
          </div>

          {/* Progress Indicator */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500">
              {Math.round(((questionIndex + 1) / totalQuestions) * 100)}% complete
            </span>
            <div className="w-24 sm:w-36 bg-slate-200/90 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-purple-600 to-purple-500 h-full rounded-full transition-all duration-300 ease-out"
                style={{
                  width: `${((questionIndex + 1) / totalQuestions) * 100}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Nested Navigation: Language Option (English / Hindi / Assamese) — Prominently Visible Directly Over Question */}
        {onLanguageChange && (
          <div
            id="nested-nav-language-bar"
            className="mt-2 sm:mt-3 pt-2 sm:pt-2.5 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 landscape:mt-1.5 landscape:pt-1.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Languages className="w-4 h-4 text-purple-700 shrink-0" />
              <span>Assessment Language:</span>
            </div>

            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-300 shadow-2xs">
              <button
                id="nested-lang-toggle-en"
                type="button"
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  onLanguageChange('en');
                }}
                className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] landscape:min-h-[34px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 touch-manipulation whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Switch question to English"
              >
                <span>English</span>
                {lang === 'en' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
              </button>

              <button
                id="nested-lang-toggle-hi"
                type="button"
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  onLanguageChange('hi');
                }}
                className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] landscape:min-h-[34px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 touch-manipulation whitespace-nowrap ${
                  lang === 'hi'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Switch question to Hindi (हिन्दी)"
              >
                <span>हिन्दी</span>
                {lang === 'hi' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
              </button>

              <button
                id="nested-lang-toggle-as"
                type="button"
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  onLanguageChange('as');
                }}
                className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] landscape:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 touch-manipulation whitespace-nowrap ${
                  lang === 'as'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                }`}
                title="Switch question to Assamese (অসমীয়া)"
              >
                <span>অসমীয়া</span>
                {lang === 'as' && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
              </button>
            </div>
          </div>
        )}

        {/* 2. Interactive Stepper Navigation Bar: Compact Bottom-Sheet Trigger on Mobile, Horizontal Strip on Tablet/Desktop */}
        {onJumpToQuestion && (
          <div className="mt-3 pt-2.5 border-t border-slate-200/60">
            {/* Mobile View: Compact Bottom Sheet Trigger */}
            <div className="flex sm:hidden items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsPaletteOpen(true)}
                className="w-full min-h-[44px] py-2 px-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-between shadow-2xs active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
              >
                <div className="flex items-center gap-2">
                  <ListOrdered className="w-4 h-4 text-purple-700" />
                  <span>Question Palette</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-purple-800 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200 tabular-nums">
                    {answeredCount}/{totalQuestions} Answered
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            </div>

            {/* Tablet & Desktop View: Full Horizontal Stepper Strip */}
            <div className="hidden sm:block">
              <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px] text-slate-500">
                <span className="font-semibold text-slate-600">Quick Navigation:</span>
                <span>Click any question to review or revise</span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
                {Array.from({ length: totalQuestions }, (_, i) => {
                  const isCurrent = i === questionIndex;
                  const isAnswered = answeredRecords[i]?.answered;
                  return (
                    <button
                      key={i}
                      id={`step-jump-btn-${i + 1}`}
                      type="button"
                      onClick={() => onJumpToQuestion(i)}
                      className={`h-7 min-w-7 px-1.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
                        isCurrent
                          ? 'bg-purple-700 text-white shadow-xs ring-2 ring-purple-500/40'
                          : isAnswered
                          ? 'bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                      title={`Question ${i + 1}${isAnswered ? ' (Answered)' : ' (Unanswered)'}`}
                    >
                      {isAnswered && !isCurrent ? (
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : (
                        i + 1
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 sm:p-6 landscape:p-3 landscape:py-2.5">
        {/* Dedicated Audio Toolbar: Visible in Voice Mode; cleanly hidden/off in Read Only Mode */}
        {interactionMode === 'read_only' ? (
          <div
            id="read-only-status-bar"
            className="mb-5 rounded-2xl bg-slate-50 border border-slate-200 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-slate-700 shadow-2xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-stone-200/90 text-stone-700 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4 text-stone-700" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                    Mode
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-stone-200/80 text-stone-800">
                    Read Only (Silent)
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-800 truncate">
                  All voice audio options alongside questions are turned off. Read choices at your own pace.
                </p>
              </div>
            </div>
            {onToggleInteractionMode && (
              <button
                id="card-enable-voice-btn"
                type="button"
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  onToggleInteractionMode('voice');
                }}
                className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 shadow-2xs transition-colors cursor-pointer touch-manipulation"
                title="Turn Voice ON to hear questions and options read aloud"
              >
                <Volume2 className="w-4 h-4" />
                <span>Turn Voice ON</span>
              </button>
            )}
          </div>
        ) : (
          <QuestionAudioToolbar
            isPlaying={isSpeaking}
            isPaused={assessmentVoiceState === 'PAUSED'}
            currentPhase={
              assessmentVoiceState === 'PAUSED'
                ? 'paused'
                : assessmentVoiceState === 'READING_QUESTION'
                ? 'reading_question'
                : assessmentVoiceState === 'READING_OPTIONS'
                ? 'reading_options'
                : isListening
                ? 'listening'
                : isSpeaking
                ? 'reading_question'
                : 'idle'
            }
            currentOptionIndex={
              currentReadingOptionIndex ??
              (currentReadingOptionId ? Math.max(0, question.options.findIndex((o) => o.option_id === currentReadingOptionId)) : 0)
            }
            totalOptions={question.options.length}
            currentOptionText={(() => {
              const idx =
                currentReadingOptionIndex ??
                (currentReadingOptionId ? question.options.findIndex((o) => o.option_id === currentReadingOptionId) : 0);
              const opt = question.options[idx >= 0 ? idx : 0];
              if (!opt) return '';
              let t = opt.spoken_option;
              if (lang === 'hi' && opt.hindi_spoken_option) t = opt.hindi_spoken_option;
              else if (lang === 'as' && opt.assamese_spoken_option) t = opt.assamese_spoken_option;
              return t;
            })()}
            questionNumber={questionIndex + 1}
            totalQuestions={totalQuestions}
            speechSpeed={speechSpeed}
            autoReadEnabled={autoReadEnabled}
            canGoPrevious={canGoPrevious}
            canGoNext={canGoNext}
            lang={lang}
            onPlay={() => {
              if (onPlayAudio) onPlayAudio();
              else onRepeatQuestion(false);
            }}
            onPause={() => {
              if (onPauseAudio) onPauseAudio();
              else if (onInterruptAndPause) onInterruptAndPause();
            }}
            onResume={() => {
              if (onResumeAudio) onResumeAudio();
              else if (onResumeReading) onResumeReading();
            }}
            onReplay={() => {
              if (onReplayAudio) onReplayAudio();
              else onRepeatQuestion(false);
            }}
            onReadOptionsAgain={onReadOptionsAgain}
            onStop={() => {
              if (onStopAudio) onStopAudio();
            }}
            onPrevious={() => {
              if (onPreviousQuestion) onPreviousQuestion();
            }}
            onNext={() => {
              if (onNextQuestion) onNextQuestion();
            }}
            onSpeedChange={(newSpd) => {
              onSpeedCommand(newSpd);
            }}
            onToggleAutoRead={(enabled) => {
              if (onToggleAutoRead) onToggleAutoRead(enabled);
            }}
          />
        )}

        {/* Sensitive Question Warm Advisory */}
        {question.is_sensitive && (
          <div className="mb-4 p-3 bg-amber-50/80 border border-amber-200/90 rounded-xl text-xs text-amber-900 flex items-start space-x-2.5">
            <Sparkles className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              The female companion speaks this sensitive question with lower emotional intensity and gentle clarity. You can answer openly and without judgment.
            </p>
          </div>
        )}

        {/* Simplified wording notification */}
        {isSimplifiedActive && (
          <div className="mb-4 px-3.5 py-2.5 bg-purple-50/90 border border-purple-200 rounded-xl text-xs text-purple-900 flex items-center justify-between">
            <span className="font-medium">
              Speaking in simplified wording for clear understanding.
            </span>
            <button
              id="switch-standard-wording-btn"
              type="button"
              onClick={() => onRepeatQuestion(false)}
              className="text-purple-700 underline font-semibold hover:text-purple-900 ml-2 cursor-pointer"
            >
              Standard wording
            </button>
          </div>
        )}

        {/* Primary Question Headline - High Readability with Audio Highlight */}
        <div
          id="question-headline-container"
          className={`mb-4 sm:mb-6 p-3.5 sm:p-4 rounded-2xl border transition-all duration-300 landscape:mb-2.5 landscape:p-2.5 ${
            interactionMode !== 'read_only' && isSpeaking && (assessmentVoiceState === 'READING_QUESTION' || currentReadingOptionId === undefined)
              ? 'bg-amber-50/80 border-amber-300 shadow-sm ring-2 ring-amber-300/40'
              : 'bg-slate-50/50 border-slate-200/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
            <div className="flex items-center gap-2">
              {interactionMode !== 'read_only' && isSpeaking && (assessmentVoiceState === 'READING_QUESTION' || currentReadingOptionId === undefined) && (
                <span className="inline-flex items-center text-xs font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 sm:px-2.5 py-0.5 rounded-full animate-pulse shadow-2xs">
                  <Volume2 className="w-3.5 h-3.5 mr-1 text-amber-700" />
                  Reading Question...
                </span>
              )}
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Item:</span>
                <code className="font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                  {question.question_id}
                </code>
                <span>•</span>
                <span className="text-slate-600 font-medium">{question.question_name}</span>
              </div>
            </div>

            {/* Read-Only Mode wording toggle */}
            {interactionMode === 'read_only' && (
              <button
                id="toggle-simple-wording-text-btn"
                type="button"
                onClick={() => onRepeatQuestion(!isSimplifiedActive)}
                className="text-[11px] font-semibold text-purple-700 hover:text-purple-900 underline cursor-pointer"
                title="Toggle between everyday and standard clinical wording"
              >
                {isSimplifiedActive ? 'Standard wording' : 'Simpler wording'}
              </button>
            )}
          </div>
          <h2 className="text-lg sm:text-2xl font-bold text-slate-900 leading-snug tracking-tight landscape:text-base sm:landscape:text-lg">
            {questionDisplay}
          </h2>
        </div>

        {/* Supportive Acknowledgment Toast */}
        {supportiveNotice && (
          <div className="mb-5 p-3.5 bg-purple-50/90 border border-purple-200/90 rounded-xl flex items-start space-x-2.5">
            <Sparkles className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-purple-900">
                {interactionMode === 'read_only' ? 'Assessment Notice:' : 'Voice Companion Response:'}
              </p>
              <p className="text-xs text-purple-800 italic mt-0.5">"{supportiveNotice}"</p>
            </div>
          </div>
        )}

        {/* Ambiguity Clarification Callout */}
        {ambiguityClarification && (
          <div className="mb-6 p-4 bg-amber-50 border-2 border-amber-300 rounded-xl shadow-2xs">
            <div className="flex items-start space-x-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-bold text-amber-950">
                  Please Clarify Your Choice
                </p>
                <p className="text-xs text-amber-800 mt-1">
                  Your spoken answer could match two options. Speak your option number again or tap one directly below:
                </p>
                <p className="text-sm font-semibold text-slate-900 mt-2 italic bg-white/70 p-2 rounded-lg border border-amber-200">
                  "{ambiguityClarification.questionText}"
                </p>
                <div className="flex items-center flex-wrap gap-2.5 mt-3">
                  <button
                    id="confirm-ambiguity-opt1-btn"
                    type="button"
                    onClick={() => onConfirmAmbiguity(ambiguityClarification.options[0])}
                    className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 bg-white border border-amber-400 hover:bg-purple-50 hover:border-purple-500 hover:text-purple-950 text-amber-900 font-bold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer touch-manipulation"
                  >
                    Select Option {ambiguityClarification.options[0]}
                  </button>
                  <button
                    id="confirm-ambiguity-opt2-btn"
                    type="button"
                    onClick={() => onConfirmAmbiguity(ambiguityClarification.options[1])}
                    className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 bg-white border border-amber-400 hover:bg-purple-50 hover:border-purple-500 hover:text-purple-950 text-amber-900 font-bold text-xs rounded-xl shadow-2xs transition-colors cursor-pointer touch-manipulation"
                  >
                    Select Option {ambiguityClarification.options[1]}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Permission-based Continuation Confirmation Banner (Voice Mode Only) */}
        {interactionMode !== 'read_only' && assessmentVoiceState === 'WAITING_FOR_CONTINUATION_CONFIRMATION' && (
          <div
            id="continuation-confirmation-banner"
            className="mb-6 p-4 bg-amber-50/95 border-2 border-amber-400 rounded-xl shadow-xs animate-in fade-in duration-200"
          >
            <div className="flex items-start space-x-3.5">
              <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center shrink-0 mt-0.5 text-amber-700">
                <Volume2 className="w-5 h-5 animate-pulse" />
              </div>
              <div className="flex-1">
                <p className="text-xs uppercase tracking-wider font-bold text-amber-900">
                  {lang === 'hi'
                    ? 'पुनः शुरू करने की अनुमति'
                    : lang === 'as'
                    ? 'অব্যাহত ৰখাৰ অনুমতি'
                    : 'Permission to Continue Reading'}
                </p>
                <p className="text-sm font-semibold text-stone-900 mt-1">
                  {lang === 'hi'
                    ? "क्या आप चाहते हैं कि मैं सवाल और विकल्प पढ़ना जारी रखूँ? कृपया 'हाँ' या 'नहीं' कहें।"
                    : lang === 'as'
                    ? "আপুনি বিচাৰে নেকি যে মই প্ৰশ্ন আৰু বিকল্পবোৰ পঢ়ি যাওঁ? অনুগ্ৰহ কৰি 'হয়' বা 'নহয়' কওক।"
                    : "Would you like me to continue reading the question and answer options? Please say 'Yes' or 'No'."}
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 mt-3">
                  <button
                    id="confirm-continue-yes-btn"
                    type="button"
                    onClick={() => {
                      VoiceService.unlockMobileAudio();
                      onContinuationConfirm?.(true);
                    }}
                    className="min-h-[44px] px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold text-xs shadow-2xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 touch-manipulation"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{lang === 'hi' ? 'हाँ, जारी रखें' : lang === 'as' ? 'হয়, অব্যাহত ৰাখক' : 'Yes, Continue Reading'}</span>
                  </button>
                  <button
                    id="confirm-continue-no-btn"
                    type="button"
                    onClick={() => onContinuationConfirm?.(false)}
                    className="min-h-[44px] px-4 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 rounded-xl font-bold text-xs shadow-2xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 touch-manipulation"
                  >
                    <Pause className="w-3.5 h-3.5 text-stone-500" />
                    <span>{lang === 'hi' ? 'नहीं, रोकें' : lang === 'as' ? 'নহয়, ৰওক' : 'No, Stop Reading'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Paused State Banner (Voice Mode Only) */}
        {interactionMode !== 'read_only' && assessmentVoiceState === 'PAUSED' && (
          <div
            id="reading-paused-banner"
            className="mb-6 p-4 bg-stone-50 border border-stone-300 rounded-xl shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start space-x-3">
                <div className="w-8 h-8 rounded-full bg-stone-200 flex items-center justify-center shrink-0 mt-0.5 text-stone-600">
                  <Pause className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-stone-900">
                    {lang === 'hi' ? 'आवाज़ रोक दी गई है' : lang === 'as' ? 'কণ্ঠস্বৰ স্থগিত কৰা হৈছে' : 'Spoken Reading Paused'}
                  </p>
                  <p className="text-xs text-stone-600 mt-0.5">
                    {lang === 'hi'
                      ? 'आप कभी भी उत्तर चुन सकते हैं, या पढ़ना फिर से शुरू कर सकते हैं।'
                      : lang === 'as'
                      ? 'আপুনি যিকোনো সময়তে উত্তৰ বাছি ল’ব পাৰে, বা পুনৰ পঢ়িবলৈ ক’ব পাৰে।'
                      : 'You can tap an answer below at any time, or tap resume to hear the remaining options.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  id="resume-reading-btn"
                  type="button"
                  onClick={() => {
                    VoiceService.unlockMobileAudio();
                    onResumeReading?.();
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold text-xs shadow-2xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 touch-manipulation"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{lang === 'hi' ? 'जारी रखें' : lang === 'as' ? 'অব্যাহত ৰাখক' : 'Resume'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3. Answer Options List */}
        <div className="space-y-2.5 mb-5 sm:mb-6 landscape:space-y-1.5 landscape:mb-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1 sm:mb-1.5">
            <span className="font-semibold text-slate-700">
              {interactionMode === 'read_only'
                ? 'Answer Choices (Tap to Select):'
                : 'Spoken Choices (Speak or Tap):'}
            </span>
            <span className="hidden sm:inline text-[11px] text-slate-400 font-mono">
              {scoringConfigured
                ? 'Deterministic Map: Option # → Configured Score'
                : 'Response Capture • Scoring Pending'}
            </span>
          </div>

          {question.options.map((opt: AnswerOption, idx: number) => {
            const optionNumber = idx + 1;
            const isCurrentlyReading =
              interactionMode !== 'read_only' && isSpeaking && currentReadingOptionId === opt.option_id;
            const isSelected = selectedOptionId === opt.option_id;
            const isConfirmingAdvance = confirmingAdvanceOptionId === opt.option_id;

            let optionText = opt.spoken_option;
            if (lang === 'hi' && opt.hindi_spoken_option) {
              optionText = opt.hindi_spoken_option;
            } else if (lang === 'as' && opt.assamese_spoken_option) {
              optionText = opt.assamese_spoken_option;
            }

            return (
              <div
                key={opt.option_id}
                id={`option-card-${opt.option_id}`}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    VoiceService.unlockMobileAudio();
                    onSelectOption(opt.option_id, `Option ${optionNumber}`);
                  }
                }}
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  onSelectOption(opt.option_id, `Option ${optionNumber}`);
                }}
                className={`group relative p-3 sm:p-4 rounded-xl border transition-all cursor-pointer flex items-start space-x-3 select-none min-h-[56px] active:scale-[0.99] touch-manipulation landscape:p-2.5 landscape:min-h-[44px] ${
                  isConfirmingAdvance
                    ? 'bg-violet-50 border-violet-500 shadow-md ring-2 ring-violet-500/50'
                    : isSelected
                    ? 'bg-purple-50/90 border-purple-600 shadow-xs ring-2 ring-purple-500/20 hover:bg-orange-50 hover:border-orange-400 hover:ring-orange-300/60'
                    : isCurrentlyReading
                    ? 'bg-amber-50/90 border-amber-400 shadow-xs ring-2 ring-amber-300/40 hover:bg-orange-50 hover:border-orange-400'
                    : 'bg-white border-slate-200/90 hover:border-orange-300 hover:bg-orange-50 hover:shadow-xs hover:ring-1 hover:ring-orange-200'
                }`}
              >
                {/* Option Number Indicator */}
                <div
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${
                    isConfirmingAdvance
                      ? 'bg-violet-600 text-white shadow-xs font-extrabold'
                      : isSelected
                      ? 'bg-purple-700 text-white shadow-xs group-hover:bg-orange-600'
                      : isCurrentlyReading
                      ? 'bg-amber-500 text-white animate-pulse group-hover:bg-orange-500'
                      : 'bg-slate-100 text-slate-700 group-hover:bg-orange-100 group-hover:text-orange-950 group-hover:border group-hover:border-orange-200'
                  }`}
                  title={`Option ${optionNumber} (Choice ${opt.option_id})`}
                >
                  {optionNumber}
                </div>

                {/* Option Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-snug sm:leading-relaxed">
                    {optionText}
                  </p>
                  <div className="mt-1 flex items-center flex-wrap gap-1.5 sm:gap-2 text-[11px] text-slate-500">
                    {interactionMode !== 'read_only' ? (
                      <span>
                        Say <strong className="text-slate-800 font-bold">&ldquo;Option {optionNumber}&rdquo;</strong>
                      </span>
                    ) : (
                      <span>
                        Choice: <strong className="text-slate-800 font-bold">Option {optionNumber}</strong>
                      </span>
                    )}
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-medium text-purple-800 bg-purple-50/80 px-2 py-0.5 rounded border border-purple-200/60 tabular-nums">
                      Score: <strong className="font-mono text-purple-900">{scoringConfigured ? opt.score : 'Pending'}</strong>
                    </span>
                  </div>

                  {/* Brief Smooth Capture Transition Ribbon */}
                  {isConfirmingAdvance && (
                    <div className="mt-2.5 p-2 bg-violet-100/90 border border-violet-300 rounded-lg flex items-center justify-between gap-3 text-xs text-violet-950 font-medium">
                      <span className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-violet-700 shrink-0" />
                        Option {optionNumber} saved — Next question...
                      </span>
                      <div className="w-20 bg-violet-200/90 h-1.5 rounded-full overflow-hidden shrink-0 border border-violet-300/60">
                        <div className="bg-violet-600 h-full w-full animate-pulse" />
                      </div>
                    </div>
                  )}

                  {/* Status Badge inline on mobile (never squishes option text), right-aligned on sm+ */}
                  {(isConfirmingAdvance || isCurrentlyReading || isSelected) && (
                    <div className="mt-2 sm:hidden flex items-center flex-wrap gap-1.5">
                      {isConfirmingAdvance ? (
                        <span className="inline-flex items-center text-[11px] font-bold text-violet-950 bg-violet-200/90 border border-violet-400 px-2.5 py-0.5 rounded-full shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-violet-800" />
                          Saved
                        </span>
                      ) : isCurrentlyReading ? (
                        <span className="inline-flex items-center text-[11px] font-semibold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full animate-pulse">
                          <Volume2 className="w-3.5 h-3.5 mr-1" />
                          Reading...
                        </span>
                      ) : isSelected ? (
                        <span className="inline-flex items-center text-[11px] font-bold text-purple-800 bg-purple-100/90 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-purple-700" />
                          Selected
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Status Indicator on sm+ screens */}
                <div className="hidden sm:flex shrink-0 items-center space-x-1.5 pt-0.5">
                  {isConfirmingAdvance ? (
                    <span className="flex items-center text-xs font-bold text-violet-950 bg-violet-200/90 border border-violet-400 px-3 py-1 rounded-full shadow-2xs">
                      <CheckCircle2 className="w-4 h-4 mr-1 text-violet-800" />
                      Saved
                    </span>
                  ) : isCurrentlyReading ? (
                    <span className="flex items-center text-xs font-semibold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full animate-pulse">
                      <Volume2 className="w-3.5 h-3.5 mr-1" />
                      Reading...
                    </span>
                  ) : isSelected ? (
                    <span className="flex items-center text-xs font-bold text-purple-800 bg-purple-100/90 px-3 py-1 rounded-full">
                      <CheckCircle2 className="w-4 h-4 mr-1 text-purple-700" />
                      Selected
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* 4. Live Spoken Recognition / Transcript Bar (Voice Mode Only) */}
        {interactionMode !== 'read_only' && (
          <div
            className={`mb-5 p-3.5 rounded-xl border transition-all ${
              confirmingAdvanceOptionId
                ? 'bg-violet-50/90 border-violet-400 ring-2 ring-violet-300/50'
                : isListening
                ? 'bg-violet-50/60 border-violet-300 ring-1 ring-violet-200'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            {/* Microphone Connection / Permission Warning */}
            {micNotice && (
              <div className="mb-3 p-3 bg-rose-50 border border-rose-300 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs text-rose-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-rose-950">Microphone Notice</p>
                    <p className="text-[11px] text-rose-800 mt-0.5 leading-relaxed">{micNotice}</p>
                  </div>
                </div>
                {onRequestMicPermission && (
                  <button
                    type="button"
                    onClick={onRequestMicPermission}
                    className="min-h-[44px] px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs rounded-lg shadow-2xs transition-colors cursor-pointer shrink-0 self-stretch sm:self-auto text-center"
                  >
                    Allow Mic / Retry
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between mb-1.5 flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center flex-wrap gap-2">
                {isSpeaking ? (
                  <span className="flex items-center gap-1.5 text-amber-900 bg-amber-100/90 border border-amber-300 px-2 py-0.5 rounded text-[11px] font-bold">
                    <MicOff className="w-3.5 h-3.5 text-amber-700" />
                    <span>Microphone Force-Muted (Reading Question &amp; Options)</span>
                  </span>
                ) : confirmingAdvanceOptionId ? (
                  <span className="flex items-center gap-1 text-violet-900 bg-violet-100 border border-violet-300 px-2 py-0.5 rounded text-[11px] font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-violet-700" />
                    <span>Answer Captured:</span>
                  </span>
                ) : micStatus === 'processing' ? (
                  <span className="flex items-center gap-1.5 text-amber-950 bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-2xs">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                    <span>Status: Processing Voice Response...</span>
                  </span>
                ) : micStatus === 'listening' || isListening ? (
                  <span className="flex items-center gap-1.5 text-violet-950 bg-violet-100 border border-violet-300 px-2.5 py-0.5 rounded-full text-[11px] font-bold shadow-2xs">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-violet-600"></span>
                    </span>
                    <span>Status: Listening...</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-slate-700 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded-full text-[11px] font-semibold shadow-2xs">
                    <Mic className="w-3.5 h-3.5 text-slate-500" />
                    <span>Status: Ready</span>
                  </span>
                )}
              </span>

              {/* Tap to Speak or Audio Level Meter */}
              <div className="flex items-center space-x-2">
                {isSpeaking ? (
                  <span className="text-[10px] text-amber-800 font-medium italic">
                    Unmutes when reading finishes
                  </span>
                ) : isListening && audioLevel > 5 ? (
                  <div className="flex items-center space-x-1">
                    {[0.5, 1, 0.7, 0.9].map((f, i) => (
                      <span
                        key={i}
                        style={{
                          height: `${Math.max(3, Math.min(12, Math.round(audioLevel * f * 0.15)))}px`,
                        }}
                        className="w-1 bg-violet-500 rounded-full"
                      />
                    ))}
                    <span className="text-[10px] text-violet-800 font-bold">Sound detected</span>
                  </div>
                ) : null}

                {isListening && !isSpeaking && VoiceService.getCaptureMode() === 'server_gemini' && (
                  <button
                    id="card-send-speech-now-btn"
                    type="button"
                    onClick={() => VoiceService.flushServerAudioCapture()}
                    className="min-h-[44px] text-xs px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 bg-purple-700 hover:bg-purple-800 text-white shadow-2xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
                    title="Send your spoken answer now for immediate recognition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Voice</span>
                  </button>
                )}

                {onToggleMic && (
                  <button
                    id="card-toggle-mic-btn"
                    type="button"
                    onClick={() => {
                      VoiceService.unlockMobileAudio();
                      onToggleMic();
                    }}
                    className={`min-h-[44px] text-xs px-3.5 py-2 rounded-xl font-bold flex items-center space-x-1.5 transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                      isSpeaking
                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300'
                        : confirmingAdvanceOptionId
                        ? 'bg-violet-100 text-violet-900 border border-violet-300'
                        : isListening
                        ? 'bg-violet-600 hover:bg-violet-700 text-white shadow-xs'
                        : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-300'
                    }`}
                    title={
                      isSpeaking
                        ? 'Tap to stop reading and speak your answer now'
                        : isListening
                        ? 'Tap to pause mic'
                        : 'Tap to speak'
                    }
                  >
                    {isSpeaking ? (
                      <>
                        <Mic className="w-4 h-4 text-amber-800" />
                        <span>Speak Now</span>
                      </>
                    ) : confirmingAdvanceOptionId ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-violet-800" />
                        <span>Saved</span>
                      </>
                    ) : isListening ? (
                      <>
                        <Mic className="w-4 h-4 text-white" />
                        <span>Listening</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="w-4 h-4 text-slate-500" />
                        <span>Tap to Speak</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="min-h-9 text-xs text-slate-800 font-mono bg-white p-2.5 rounded-lg border border-slate-200 flex items-center justify-between">
              {confirmingAdvanceOptionId ? (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-violet-600 shrink-0" />
                  <span className="text-violet-950 font-bold font-mono">
                    {liveTranscript ? `✓ Captured ${liveTranscript}` : '✓ Option saved'}
                  </span>
                </div>
              ) : isSpeaking ? (
                <span className="text-amber-800 font-medium italic flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-amber-600 shrink-0 animate-pulse" />
                  <span>Reading aloud — listening begins automatically when reading ends, or click &quot;Speak Now&quot; to answer immediately.</span>
                </span>
              ) : micStatus === 'processing' ? (
                <span className="text-amber-800 font-medium italic flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
                  <span>{liveTranscript ? `Matching speech: "${liveTranscript}"` : 'Transcribing your spoken answer...'}</span>
                </span>
              ) : liveTranscript ? (
                <span className="text-slate-950 font-bold font-mono flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-violet-500 animate-pulse shrink-0"></span>
                  <span>"{liveTranscript}"</span>
                </span>
              ) : supportiveNotice && (supportiveNotice.toLowerCase().includes('catch') || supportiveNotice.toLowerCase().includes('repeat') || supportiveNotice.includes('सुना') || supportiveNotice.includes('स्पष्ट') || supportiveNotice.includes('শুনি') || supportiveNotice.includes('স্পষ্ট')) ? (
                <span className="text-amber-800 font-medium flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-amber-600 shrink-0 animate-pulse" />
                  <span>{supportiveNotice}</span>
                </span>
              ) : (
                <span className="text-slate-400 italic">
                  {isListening
                    ? 'Listening... Say "Option 1"–"Option 4" or "Not at all", "Just a little", "Quite a bit", "Very much".'
                    : 'Microphone ready. Click "Tap to Speak" or select any choice above.'}
                </span>
              )}
              {confirmingAdvanceOptionId ? (
                <span className="text-[10px] text-violet-800 bg-violet-100 border border-violet-300 px-2 py-0.5 rounded font-bold font-mono ml-2 shrink-0">
                  Saved &amp; Advancing
                </span>
              ) : liveTranscript ? (
                <span className="text-[10px] text-purple-800 bg-purple-100 px-2 py-0.5 rounded font-bold font-mono ml-2 shrink-0">
                  Transcribed
                </span>
              ) : null}
            </div>
          </div>
        )}

        {/* 5. Organized Voice Assistance & Pace Ribbon (Voice Mode Only) */}
        {interactionMode !== 'read_only' && (
          <div className="mb-6 p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
            {/* Voice Prompt Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1 mr-1">
                Voice Help:
              </span>

              {/* Pause or Resume Reading Button */}
              {(isSpeaking ||
                assessmentVoiceState === 'READING_QUESTION' ||
                assessmentVoiceState === 'READING_OPTIONS') && (
                <button
                  id="card-interrupt-pause-btn"
                  type="button"
                  onClick={onInterruptAndPause}
                  className="min-h-[44px] px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-semibold rounded-xl flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
                  title="Pause spoken reading"
                >
                  <Pause className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    {lang === 'hi' ? 'रोकें / विराम' : lang === 'as' ? 'ৰওক' : 'Pause Reading'}
                  </span>
                </button>
              )}

              {assessmentVoiceState === 'PAUSED' && (
                <button
                  id="card-resume-reading-btn"
                  type="button"
                  onClick={() => {
                    VoiceService.unlockMobileAudio();
                    onResumeReading?.();
                  }}
                  className="min-h-[44px] px-3 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold rounded-xl flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
                  title="Resume reading"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>
                    {lang === 'hi' ? 'जारी रखें' : lang === 'as' ? 'অব্যাহত ৰাখক' : 'Resume Reading'}
                  </span>
                </button>
              )}

              <button
                id="prompt-repeat-btn"
                type="button"
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  if (onTriggerVoicePrompt) onTriggerVoicePrompt('repeat');
                  else onRepeatQuestion(false);
                }}
                className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-xl flex items-center space-x-1.5 border border-slate-200/90 shadow-2xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
                title="Repeat the question and choices"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  {lang === 'hi' ? 'फिर से बोलो' : lang === 'as' ? 'পুনৰ কোৱা' : 'Repeat Question'}
                </span>
              </button>

              {onReadOptionsAgain && (
                <button
                  id="prompt-read-options-again-btn"
                  type="button"
                  onClick={() => {
                    VoiceService.unlockMobileAudio();
                    onReadOptionsAgain();
                  }}
                  className="min-h-[44px] px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-xl flex items-center space-x-1.5 border border-slate-200/90 shadow-2xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
                  title="Read choices again without repeating question"
                >
                  <ListRestart className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    {lang === 'hi' ? 'विकल्प फिर से' : lang === 'as' ? 'বিকল্পবোৰ পুনৰ' : 'Read Options Again'}
                  </span>
                </button>
              )}

              <button
                id="prompt-simplify-btn"
                type="button"
                onClick={() => {
                  VoiceService.unlockMobileAudio();
                  if (onTriggerVoicePrompt) onTriggerVoicePrompt('simplify');
                  else onRepeatQuestion(true);
                }}
                className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl flex items-center space-x-1.5 border shadow-2xs transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                  isSimplifiedActive
                    ? 'bg-amber-100 border-amber-300 text-amber-950 font-bold'
                    : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-200/90'
                }`}
                title="Explain in simpler everyday words"
              >
                <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  {lang === 'hi'
                    ? 'सरल शब्दों में'
                    : lang === 'as'
                    ? 'সহজকৈ কোৱা'
                    : 'Explain Simply'}
                </span>
              </button>
            </div>

            {/* Speech Pace Segmented Control */}
            <div className="flex items-center flex-wrap gap-1 bg-white p-1 rounded-xl border border-slate-200/90 shadow-2xs text-xs w-full sm:w-auto justify-between sm:justify-start">
              <div className="flex items-center pl-1">
                <Gauge className="w-3.5 h-3.5 text-slate-400 mr-1" />
                <span className="text-[11px] text-slate-500 font-medium hidden sm:inline">Pace:</span>
              </div>
              <div className="flex items-center gap-1 flex-1 sm:flex-initial justify-end">
                <button
                  id="pace-slow-btn"
                  type="button"
                  onClick={() => {
                    VoiceService.unlockMobileAudio();
                    if (onTriggerVoicePrompt) onTriggerVoicePrompt('speak_slower');
                    else onSpeedCommand('slow');
                  }}
                  className={`min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                    speechSpeed === 'slow' || speechSpeed === '0.75x'
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  0.75x Slow
                </button>
                <button
                  id="pace-normal-btn"
                  type="button"
                  onClick={() => {
                    VoiceService.unlockMobileAudio();
                    onSpeedCommand('normal');
                  }}
                  className={`min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                    speechSpeed === 'normal' || speechSpeed === '1.0x'
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Normal
                </button>
                <button
                  id="pace-fast-btn"
                  type="button"
                  onClick={() => {
                    VoiceService.unlockMobileAudio();
                    if (onTriggerVoicePrompt) onTriggerVoicePrompt('speak_fast');
                    else onSpeedCommand('fast');
                  }}
                  className={`min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-initial px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                    speechSpeed === 'fast' || speechSpeed === '1.25x' || speechSpeed === '1.5x'
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Fast
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 6. PRIMARY QUESTION NAVIGATION BAR: Fixed sticky thumb bar on mobile/tablet (< lg), inline footer on desktop */}
        <div
          id="primary-question-nav-bar"
          className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-2.5 py-2 sm:py-2.5 sm:px-6 shadow-xl pb-[max(0.6rem,env(safe-area-inset-bottom))] landscape:py-1.5 landscape:pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:static lg:bg-slate-50/50 lg:border-t lg:border-slate-200 lg:p-4 lg:rounded-xl lg:shadow-none flex items-center justify-between gap-1.5 sm:gap-2"
        >
          {/* Left: Previous Question */}
          <button
            id="nav-previous-question-btn"
            type="button"
            onClick={onPreviousQuestion}
            disabled={!canGoPrevious}
            className={`min-h-[44px] landscape:min-h-[38px] px-2.5 sm:px-4 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1 transition-all border active:scale-95 touch-manipulation whitespace-nowrap shrink-0 ${
              canGoPrevious
                ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs cursor-pointer hover:border-slate-400'
                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
            }`}
            title={canGoPrevious ? 'Go back to the previous question' : 'This is the first question'}
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline">Previous Question</span>
            <span className="inline md:hidden">Prev</span>
          </button>

          {/* Center-Left: Mobile & Tablet Thumb-Zone Speak / Mic Button (Voice Mode Only) */}
          {interactionMode !== 'read_only' && onToggleMic && (
            <button
              id="mobile-bottom-speak-btn"
              type="button"
              onClick={() => {
                VoiceService.unlockMobileAudio();
                onToggleMic();
              }}
              className={`lg:hidden min-h-[44px] landscape:min-h-[38px] px-3 sm:px-4 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation whitespace-nowrap shadow-xs ${
                isSpeaking
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : isListening
                  ? 'bg-violet-600 hover:bg-violet-700 text-white ring-2 ring-violet-300'
                  : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300'
              }`}
              title={
                isSpeaking
                  ? 'Tap to interrupt reading and speak your answer now'
                  : isListening
                  ? 'Listening — tap to pause microphone'
                  : 'Tap to speak your answer'
              }
            >
              {isSpeaking ? (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Speak Now</span>
                </>
              ) : isListening ? (
                <>
                  <Mic className="w-4 h-4 shrink-0 animate-pulse" />
                  <span>Listening</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Speak</span>
                </>
              )}
            </button>
          )}

          {/* Center: Question Counter & Mobile/Tablet Palette Trigger */}
          <button
            type="button"
            onClick={() => setIsPaletteOpen(true)}
            className="min-h-[44px] landscape:min-h-[38px] px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 bg-white/90 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-2xs touch-manipulation whitespace-nowrap shrink-0 tabular-nums"
            title="Open Question Palette"
          >
            <ListOrdered className="w-3.5 h-3.5 text-purple-700 shrink-0" />
            <span>
              <strong className="text-slate-900">{questionIndex + 1}</strong>
              <span className="text-slate-400 mx-0.5">/</span>
              <span className="text-slate-500">{totalQuestions}</span>
            </span>
            {isCurrentAnswered && (
              <span className="w-2 h-2 rounded-full bg-purple-600 inline-block shrink-0" title="Answer recorded" />
            )}
          </button>

          {/* Right: Next Question or Complete */}
          <button
            id="nav-next-question-btn"
            type="button"
            onClick={onNextQuestion}
            disabled={!canGoNext && !isCurrentAnswered && !isLastQuestion}
            className={`min-h-[44px] landscape:min-h-[38px] px-3 sm:px-5 py-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1 transition-all shadow-xs cursor-pointer active:scale-95 touch-manipulation whitespace-nowrap shrink-0 ${
              isLastQuestion && isCurrentAnswered
                ? 'bg-violet-700 hover:bg-violet-800 text-white shadow-violet-700/20'
                : isCurrentAnswered
                ? 'bg-purple-700 hover:bg-purple-800 text-white shadow-purple-700/20'
                : 'bg-purple-600 hover:bg-purple-700 text-white opacity-90'
            }`}
            title={
              isLastQuestion
                ? 'Complete assessment and generate diagnostic summary'
                : isCurrentAnswered
                ? 'Advance to next question'
                : 'Proceed to next question'
            }
          >
            <span>
              {isLastQuestion ? 'Complete' : 'Next'}
            </span>
            {isLastQuestion ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>

        {/* 7. Discreet Text/Keyboard Simulator Collapsible */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col items-center">
          <button
            id="toggle-manual-simulator-btn"
            type="button"
            onClick={() => setShowManualSimulator(!showManualSimulator)}
            className="text-[11px] text-slate-500 hover:text-slate-800 font-medium flex items-center gap-1.5 transition-colors cursor-pointer py-1"
          >
            <Keyboard className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {showManualSimulator
                ? 'Hide manual text simulator'
                : 'Need to type test responses manually? Click here'}
            </span>
          </button>

          {showManualSimulator && (
            <form onSubmit={handleManualSubmit} className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-2">
              <input
                id="manual-simulated-text-input"
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder="Type spoken response (e.g. Option 2, Repeat that)..."
                className="flex-1 min-h-[44px] text-base sm:text-xs px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-purple-500 text-slate-800"
              />
              <button
                id="manual-simulated-submit-btn"
                type="submit"
                className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer touch-manipulation"
              >
                <span>Simulate</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* 8. QUESTION PALETTE BOTTOM SHEET (Mobile & Tablet) */}
      {isPaletteOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          {/* Scrim Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsPaletteOpen(false)}
          />

          {/* Bottom Sheet Drawer */}
          <div className="relative w-full max-w-lg bg-white rounded-t-3xl shadow-2xl z-10 flex flex-col max-h-[85dvh] overflow-hidden animate-in slide-in-from-bottom duration-200 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {/* Drag Handle Bar */}
            <div
              className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto my-3 cursor-grab"
              onClick={() => setIsPaletteOpen(false)}
            />

            {/* Sheet Header */}
            <div className="px-5 pb-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ListOrdered className="w-4 h-4 text-purple-700" />
                  <span>Question Palette</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {answeredCount} of {totalQuestions} answered • Tap any question to jump
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPaletteOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer touch-manipulation"
                aria-label="Close question palette"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bottom Sheet Language Selector */}
            {onLanguageChange && (
              <div className="px-5 py-2.5 bg-white border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Languages className="w-4 h-4 text-purple-700" />
                  <span>Language:</span>
                </span>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      VoiceService.unlockMobileAudio();
                      onLanguageChange('en');
                    }}
                    className={`flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                      lang === 'en' ? 'bg-purple-700 text-white shadow-xs' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      VoiceService.unlockMobileAudio();
                      onLanguageChange('hi');
                    }}
                    className={`flex-1 sm:flex-none min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                      lang === 'hi' ? 'bg-purple-700 text-white shadow-xs' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    हिन्दी
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      VoiceService.unlockMobileAudio();
                      onLanguageChange('as');
                    }}
                    className={`flex-1 sm:flex-none min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer touch-manipulation ${
                      lang === 'as' ? 'bg-purple-700 text-white shadow-xs' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    অসমীয়া
                  </button>
                </div>
              </div>
            )}

            {/* Legend */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center gap-4 text-[11px] text-slate-600 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-md bg-purple-600 flex items-center justify-center text-white text-[9px] font-bold">✓</span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-md bg-white border-2 border-purple-600 text-purple-900 text-[9px] font-bold flex items-center justify-center">●</span>
                <span>Current</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-md bg-white border border-slate-300 text-slate-500 text-[9px] font-bold flex items-center justify-center">-</span>
                <span>Not Answered</span>
              </div>
            </div>

            {/* Questions Grid */}
            <div className="p-5 overflow-y-auto max-h-[55vh]">
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                {Array.from({ length: totalQuestions }, (_, i) => {
                  const isCurrent = i === questionIndex;
                  const isAnswered = answeredRecords[i]?.answered;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (onJumpToQuestion) {
                          onJumpToQuestion(i);
                        }
                        setIsPaletteOpen(false);
                      }}
                      className={`min-h-[48px] rounded-xl font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 transition-all active:scale-95 cursor-pointer ${
                        isCurrent
                          ? 'bg-purple-700 text-white shadow-sm ring-2 ring-purple-500/50'
                          : isAnswered
                          ? 'bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-300'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      <span className="text-xs">Q{i + 1}</span>
                      {isAnswered && !isCurrent ? (
                        <Check className="w-3 h-3 text-purple-700 stroke-[3]" />
                      ) : isCurrent ? (
                        <span className="text-[9px] text-purple-200 font-normal">Active</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Close Footer Button */}
            <div className="p-3 border-t border-slate-100 px-5 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsPaletteOpen(false)}
                className="w-full min-h-[44px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors active:scale-98 cursor-pointer touch-manipulation"
              >
                Close Palette
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
