import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Gauge,
  Sparkles,
  ListRestart,
} from 'lucide-react';
import { AppLanguage, VoiceService, VoiceSpeed } from '../services/voiceService';

export interface QuestionAudioToolbarProps {
  isPlaying: boolean;
  isPaused: boolean;
  currentPhase: 'idle' | 'reading_question' | 'reading_options' | 'listening' | 'paused';
  currentOptionIndex?: number;
  totalOptions?: number;
  currentOptionText?: string;
  questionNumber: number;
  totalQuestions: number;
  speechSpeed: VoiceSpeed;
  autoReadEnabled: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
  lang: AppLanguage;
  onPlay: () => void;
  onPause: () => void;
  onResume: () => void;
  onReplay: () => void;
  onReadOptionsAgain?: () => void;
  onStop: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSpeedChange: (speed: VoiceSpeed) => void;
  onToggleAutoRead: (enabled: boolean) => void;
}

const AVAILABLE_SPEEDS: VoiceSpeed[] = ['0.75x', '1.0x', '1.25x', '1.5x'];

export const QuestionAudioToolbar: React.FC<QuestionAudioToolbarProps> = ({
  isPlaying,
  isPaused,
  currentPhase,
  currentOptionIndex = 0,
  totalOptions = 0,
  currentOptionText = '',
  questionNumber,
  totalQuestions,
  speechSpeed,
  autoReadEnabled,
  canGoPrevious,
  canGoNext,
  lang,
  onPlay,
  onPause,
  onResume,
  onReplay,
  onReadOptionsAgain,
  onStop,
  onPrevious,
  onNext,
  onSpeedChange,
  onToggleAutoRead,
}) => {
  // Localized text snippets
  const getStatusLabel = () => {
    if (isPaused || currentPhase === 'paused') {
      if (lang === 'hi') return 'आवाज़ रोक दी गई है (विराम)';
      if (lang === 'as') return 'কণ্ঠস্বৰ স্থগিত কৰা হৈছে';
      return 'Audio Paused';
    }

    if (currentPhase === 'reading_question') {
      if (lang === 'hi') return `सवाल ${questionNumber} पढ़ा जा रहा है...`;
      if (lang === 'as') return `প্ৰশ্ন ${questionNumber} পঢ়ি থকা হৈছে...`;
      return `Reading Question ${questionNumber} of ${totalQuestions}...`;
    }

    if (currentPhase === 'reading_options') {
      const optNum = currentOptionIndex + 1;
      const snippet = currentOptionText
        ? ` — "${currentOptionText.length > 36 ? currentOptionText.substring(0, 36) + '...' : currentOptionText}"`
        : '';
      if (lang === 'hi') return `विकल्प ${optNum}/${totalOptions} पढ़ा जा रहा है${snippet}`;
      if (lang === 'as') return `বিকল্প ${optNum}/${totalOptions} পঢ়ি থকা হৈছে${snippet}`;
      return `Reading Option ${optNum} of ${totalOptions}${snippet}`;
    }

    if (currentPhase === 'listening') {
      if (lang === 'hi') return 'सुन रहे हैं — उत्तर चुनें या बोलें';
      if (lang === 'as') return 'শুনি আছোঁ — উত্তৰ বাছক বা কওক';
      return 'Listening for answer — speak or tap any choice';
    }

    if (lang === 'hi') return 'तैयार — सवाल और सभी विकल्प सुनने के लिए "बोलकर सुनाएँ" टैप करें';
    if (lang === 'as') return 'সাজু — প্ৰশ্ন আৰু সকলো বিকল্প শুনিবলৈ "পঢ়ি শুনাওক" টেপ কৰক';
    return 'Ready — Tap "Read Aloud" to hear the question and all options';
  };

  const getPlayButtonText = () => {
    if (lang === 'hi') return 'बोलकर सुनाएँ';
    if (lang === 'as') return 'পঢ়ি শুনাওক';
    return 'Read Aloud';
  };

  const getPauseButtonText = () => {
    if (lang === 'hi') return 'रोकें';
    if (lang === 'as') return 'ৰওক';
    return 'Pause';
  };

  const getResumeButtonText = () => {
    if (lang === 'hi') return 'जारी रखें';
    if (lang === 'as') return 'অব্যাহত';
    return 'Resume';
  };

  const getReplayButtonText = () => {
    if (lang === 'hi') return 'दोहराएँ';
    if (lang === 'as') return 'পুনৰ পঢ়ক';
    return 'Replay';
  };

  const getOptionsAgainText = () => {
    if (lang === 'hi') return 'विकल्प फिर से';
    if (lang === 'as') return 'বিকল্পবোৰ পুনৰ';
    return 'Read Options Again';
  };

  const getStopButtonText = () => {
    if (lang === 'hi') return 'बंद करें';
    if (lang === 'as') return 'বন্ধ';
    return 'Stop';
  };

  const isReadingActive = isPlaying && !isPaused && (currentPhase === 'reading_question' || currentPhase === 'reading_options');

  return (
    <div
      id="question-audio-toolbar"
      role="region"
      aria-label="Question Audio Controls"
      className="mb-5 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 text-white p-3.5 sm:p-4 shadow-sm border border-slate-700/60"
    >
      {/* Top Bar: Status Marquee & Auto-Read Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
        <div className="flex items-center space-x-2.5 min-w-0">
          {/* Animated sound indicator icon */}
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
              isReadingActive
                ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/40'
                : isPaused
                ? 'bg-amber-400/10 text-amber-400'
                : 'bg-purple-500/20 text-purple-400'
            }`}
          >
            {isReadingActive ? (
              <div className="flex items-end gap-0.5 h-3.5">
                <span className="w-0.5 bg-amber-400 rounded-full animate-[pulse_0.6s_ease-in-out_infinite] h-2" />
                <span className="w-0.5 bg-amber-400 rounded-full animate-[pulse_0.4s_ease-in-out_infinite] h-3.5" />
                <span className="w-0.5 bg-amber-400 rounded-full animate-[pulse_0.7s_ease-in-out_infinite] h-1.5" />
                <span className="w-0.5 bg-amber-400 rounded-full animate-[pulse_0.5s_ease-in-out_infinite] h-3" />
              </div>
            ) : isPaused ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Audio Reader
              </span>
              {isReadingActive && (
                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                  Playing
                </span>
              )}
              {isPaused && (
                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  Paused
                </span>
              )}
            </div>
            <p
              id="audio-toolbar-status-text"
              className="text-xs font-semibold text-slate-200 line-clamp-2 sm:truncate"
              title={getStatusLabel()}
            >
              {getStatusLabel()}
            </p>
          </div>
        </div>

        {/* Auto-Read Toggle Control */}
        <label
          htmlFor="toolbar-toggle-autoread-btn"
          className="flex items-center space-x-2 shrink-0 self-end sm:self-auto min-h-[44px] sm:min-h-0 px-1 cursor-pointer select-none touch-manipulation"
        >
          <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
            Auto-Read:
          </span>
          <button
            id="toolbar-toggle-autoread-btn"
            type="button"
            onClick={() => {
              VoiceService.unlockMobileAudio();
              onToggleAutoRead(!autoReadEnabled);
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden touch-manipulation ${
              autoReadEnabled ? 'bg-purple-500' : 'bg-slate-700'
            }`}
            role="switch"
            aria-checked={autoReadEnabled}
            title={
              autoReadEnabled
                ? 'Auto-read on navigation is ON (tap to disable)'
                : 'Auto-read on navigation is OFF (tap to enable)'
            }
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                autoReadEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <span
            className={`text-[11px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${
              autoReadEnabled
                ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                : 'bg-slate-800 text-slate-400 border border-slate-700'
            }`}
          >
            {autoReadEnabled ? 'ON' : 'OFF'}
          </span>
        </label>
      </div>

      {/* Main Interactive Row: Playback Buttons + Speed + Prev/Next */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
        {/* 1. Primary Playback Buttons */}
        <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-wrap gap-2">
          {/* Read Aloud / Play */}
          {!isReadingActive && !isPaused && (
            <button
              id="toolbar-read-aloud-btn"
              type="button"
              onClick={() => {
                VoiceService.unlockMobileAudio();
                onPlay();
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 active:scale-[0.98] text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-purple-500/20 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
              title="Start reading current question and all answer options"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{getPlayButtonText()}</span>
            </button>
          )}

          {/* Pause */}
          {isReadingActive && (
            <button
              id="toolbar-pause-audio-btn"
              type="button"
              onClick={onPause}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
              title="Pause current audio playback"
            >
              <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{getPauseButtonText()}</span>
            </button>
          )}

          {/* Resume */}
          {isPaused && (
            <button
              id="toolbar-resume-audio-btn"
              type="button"
              onClick={() => {
                VoiceService.unlockMobileAudio();
                onResume();
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 active:scale-[0.98] text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-purple-500/20 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
              title="Resume reading from where playback was paused"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{getResumeButtonText()}</span>
            </button>
          )}

          {/* Replay Full Question & All Options */}
          <button
            id="toolbar-replay-audio-btn"
            type="button"
            onClick={() => {
              VoiceService.unlockMobileAudio();
              onReplay();
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] text-slate-200 border border-slate-700/80 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
            title="Repeat current question and all options from the beginning"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>{getReplayButtonText()}</span>
          </button>

          {/* Read Options Again */}
          {onReadOptionsAgain && (
            <button
              id="toolbar-read-options-again-btn"
              type="button"
              onClick={() => {
                VoiceService.unlockMobileAudio();
                onReadOptionsAgain();
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl bg-purple-900/40 hover:bg-purple-800/60 active:scale-[0.98] text-purple-200 border border-purple-700/60 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs touch-manipulation whitespace-nowrap ${
                !(isReadingActive || isPaused) ? 'col-span-2 sm:col-span-1' : ''
              }`}
              title="Replay all answer options starting from Option 1"
            >
              <ListRestart className="w-3.5 h-3.5 text-purple-400 shrink-0" />
              <span>{getOptionsAgainText()}</span>
            </button>
          )}

          {/* Stop */}
          {(isReadingActive || isPaused) && (
            <button
              id="toolbar-stop-audio-btn"
              type="button"
              onClick={onStop}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/40 hover:text-rose-300 hover:border-rose-800/80 active:scale-[0.98] text-slate-300 border border-slate-700/80 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
              title="Stop audio playback completely"
            >
              <Square className="w-3.5 h-3.5 shrink-0" />
              <span>{getStopButtonText()}</span>
            </button>
          )}
        </div>

        {/* 2. Speed + Prev/Next Row (compactly paired on mobile & tablet) */}
        <div className="flex items-center justify-between sm:justify-end flex-wrap gap-2">
          {/* Playback Speed Selector */}
          <div className="flex items-center gap-1 bg-slate-800/90 p-1 rounded-xl border border-slate-700/70 text-xs flex-1 sm:flex-initial justify-between sm:justify-start">
            <div className="flex items-center gap-1 pl-1.5 pr-1 text-slate-400">
              <Gauge className="w-3.5 h-3.5 shrink-0" />
              <span className="text-[11px] font-medium hidden sm:inline">Speed:</span>
            </div>
            <div className="flex items-center gap-1 flex-1 sm:flex-initial justify-end">
              {AVAILABLE_SPEEDS.map((spd) => {
                const isSelected =
                  speechSpeed === spd ||
                  (spd === '0.75x' && speechSpeed === 'slow') ||
                  (spd === '1.0x' && speechSpeed === 'normal') ||
                  (spd === '1.25x' && speechSpeed === 'fast');

                return (
                  <button
                    key={spd}
                    id={`toolbar-speed-btn-${spd.replace('.', '_')}`}
                    type="button"
                    onClick={() => {
                      VoiceService.unlockMobileAudio();
                      onSpeedChange(spd);
                    }}
                    className={`min-h-[40px] sm:min-h-[36px] min-w-[42px] flex-1 sm:flex-initial px-2 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer touch-manipulation whitespace-nowrap ${
                      isSelected
                        ? 'bg-purple-500 text-slate-950 shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
                    }`}
                    title={`Set audio playback speed to ${spd}`}
                  >
                    {spd}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question Navigation Controls (shown on tablet/desktop; mobile uses sticky thumb bar) */}
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              id="toolbar-prev-question-btn"
              type="button"
              onClick={onPrevious}
              disabled={!canGoPrevious}
              className={`min-h-[44px] lg:min-h-[38px] min-w-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 transition-all touch-manipulation whitespace-nowrap ${
                canGoPrevious
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 cursor-pointer'
                  : 'bg-slate-800/40 text-slate-600 border-slate-800 cursor-not-allowed'
              }`}
              title={canGoPrevious ? 'Navigate to previous question' : 'This is the first question'}
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden md:inline">Prev</span>
            </button>

            <span className="text-xs font-mono font-semibold text-slate-400 px-1 tabular-nums">
              {questionNumber}/{totalQuestions}
            </span>

            <button
              id="toolbar-next-question-btn"
              type="button"
              onClick={onNext}
              disabled={!canGoNext}
              className={`min-h-[44px] lg:min-h-[38px] min-w-[44px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 transition-all touch-manipulation whitespace-nowrap ${
                canGoNext
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 cursor-pointer'
                  : 'bg-slate-800/40 text-slate-600 border-slate-800 cursor-not-allowed'
              }`}
              title={canGoNext ? 'Navigate to next question' : 'No next question'}
            >
              <span className="hidden md:inline">Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
