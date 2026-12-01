import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  X,
  Send,
  Radio,
  PhoneCall,
  Heart,
  RefreshCw,
  MessageSquare,
  Globe,
} from 'lucide-react';
import {
  LiveVoiceService,
  LiveConnectionState,
  LiveTranscriptItem,
} from '../services/liveVoiceService';
import { VoiceService } from '../services/voiceService';
import { NoiseReductionControl } from './NoiseReductionControl';

interface LiveVoiceConversationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLang?: 'en' | 'hi' | 'as';
  contextDescription?: string;
  onLanguageChange?: (newLang: 'en' | 'hi' | 'as') => void;
}

export const LiveVoiceConversationModal: React.FC<LiveVoiceConversationModalProps> = ({
  isOpen,
  onClose,
  initialLang = 'en',
  contextDescription = '',
  onLanguageChange,
}) => {
  const [lang, setLang] = useState<'en' | 'hi' | 'as'>(initialLang);
  const [state, setState] = useState<LiveConnectionState>('disconnected');
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [audioSource, setAudioSource] = useState<'user' | 'model'>('user');
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([]);
  const [inputMessage, setInputMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  // Sync initial language
  useEffect(() => {
    if (initialLang) setLang(initialLang);
  }, [initialLang]);

  // Connect on modal open
  useEffect(() => {
    if (!isOpen) {
      if (!LiveVoiceService.isReading()) {
        LiveVoiceService.disconnect();
      }
      return;
    }

    setErrorMessage(null);
    // Halt any standard local TTS
    VoiceService.cancel();

    // Subscribe to state changes
    const unsubState = LiveVoiceService.onStateChange((newState) => {
      setState(newState);
      if (newState === 'connected' && !isMuted) {
        // Auto-start audio streaming when connected
        LiveVoiceService.startAudioCapture().catch(() => {});
      }
    });

    // Subscribe to audio levels
    const unsubLevel = LiveVoiceService.onAudioLevel((level, src) => {
      setAudioLevel(level);
      setAudioSource(src);
    });

    // Subscribe to transcript entries
    const unsubTranscript = LiveVoiceService.onTranscript((item) => {
      setTranscripts((prev) => {
        const existingIdx = prev.findIndex((t) => t.id === item.id);
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = item;
          return updated;
        }
        return [...prev, item];
      });
    });

    // Subscribe to errors
    const unsubError = LiveVoiceService.onError((err) => {
      setErrorMessage(err);
    });

    // Always connect with the currently selected language so the server assigns the exact
    // dedicated voice profile ('Kore' for English, 'Zephyr' for Hindi/Assamese)
    LiveVoiceService.connect(lang, contextDescription);

    return () => {
      unsubState();
      unsubLevel();
      unsubTranscript();
      unsubError();
      if (!LiveVoiceService.isReading()) {
        LiveVoiceService.disconnect();
      }
    };
  }, [isOpen, lang, contextDescription]);

  // Scroll transcript to bottom
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  if (!isOpen) return null;

  const handleToggleMic = async () => {
    if (state === 'listening') {
      LiveVoiceService.stopAudioCapture();
      setIsMuted(true);
    } else {
      setIsMuted(false);
      const ok = await LiveVoiceService.startAudioCapture();
      if (!ok) {
        setErrorMessage('Microphone access denied or unavailable. You can type below instead.');
      }
    }
  };

  const handleInterrupt = () => {
    LiveVoiceService.interruptSpeech();
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = inputMessage.trim();
    if (!text) return;

    if (state === 'disconnected' || state === 'error') {
      // Fallback message handling
      handleFallbackSend(text);
    } else {
      LiveVoiceService.sendTextMessage(text);
    }
    setInputMessage('');
  };

  const handleFallbackSend = async (text: string) => {
    const userItem: LiveTranscriptItem = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setTranscripts((prev) => [...prev, userItem]);

    try {
      const history = transcripts.map((t) => ({
        role: t.sender === 'user' ? ('user' as const) : ('assistant' as const),
        text: t.text,
      }));
      const reply = await LiveVoiceService.sendFallbackChatMessage(text, lang, history);
      const modelItem: LiveTranscriptItem = {
        id: `mod_${Date.now()}`,
        sender: 'model',
        text: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setTranscripts((prev) => [...prev, modelItem]);
      // Speak reply in selected voice
      VoiceService.speak(reply, { lang });
    } catch (e: any) {
      setErrorMessage(e.message || 'Error communicating with assistant');
    }
  };

  const handleLanguageChange = (newLang: 'en' | 'hi' | 'as') => {
    VoiceService.cancel(false);
    VoiceService.setLanguage(newLang);
    setLang(newLang);
    onLanguageChange?.(newLang);
  };

  // Language suggestions
  const suggestions: Record<'en' | 'hi' | 'as', string[]> = {
    hi: [
      'क्या आप फिर से दोहरा सकती हैं? (Repeat That)',
      'मुझे समझ नहीं आया, सरल भाषा में समझाएं (I didn\'t understand)',
      'कृपया थोड़ा धीरे बोलें (Speak slower)',
      'कृपया थोड़ा तेज़ बोलें (Speak fast)',
      'नमस्ते, मुझे बहुत बेचैनी और तनाव महसूस हो रहा है',
      'ADHD टेस्ट क्या होता है?',
      'मन को शांत करने के लिए क्या करें?',
    ],
    as: [
      'অনুগ্ৰহ কৰি পুনৰ কওকচোন? (Repeat That)',
      'মই বুজি নাপালোঁ, সহজকৈ কওক (I didn\'t understand)',
      'অলপ লাহেকৈ কওকচোন (Speak slower)',
      'অলপ সোনকালে কওকচোন (Speak fast)',
      'নমস্কাৰ, মোৰ বহুত মানসিক চিন্তা আৰু ভাগৰ লাগিছে',
      'এই টেষ্টটোত কি সোধা হয়?',
      'মনটো শান্ত কৰিবলৈ এটা উপায় কওকচোন',
    ],
    en: [
      'Could you please repeat that? (Repeat That)',
      "I didn't understand, could you explain simply?",
      'Please speak a little slower (Speak slower)',
      'Please speak faster (Speak fast)',
      "Hello, I've been feeling overwhelmed and anxious lately",
      'Can you explain how this screening works?',
      'What are some simple techniques to calm down right now?',
    ],
  };

  return (
    <div
      id="live-voice-conversation-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-stone-900/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-stone-200 w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden text-stone-900">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-stone-100 flex items-center justify-between gap-2 bg-stone-50/70">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-700/20 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-serif text-base sm:text-lg font-bold text-stone-900 truncate">
                  Live Voice Companion
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-purple-100 text-purple-800 border border-purple-200">
                  <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse" />
                  Live Audio
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-stone-500 truncate">
                Real-time conversational audio in Hindi, Assamese & English
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NoiseReductionControl compact={true} />
            <button
              id="live-modal-close-btn"
              onClick={() => {
                LiveVoiceService.disconnect();
                onClose();
              }}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-stone-500 hover:text-stone-700 hover:bg-stone-200/70 transition-colors cursor-pointer touch-manipulation"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Language Selection Bar */}
        <div className="px-4 sm:px-6 py-2.5 bg-stone-100/80 border-b border-stone-200/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-stone-600 font-medium">
            <Globe className="w-4 h-4 text-stone-500 shrink-0" />
            <span>Spoken Language:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="lang-select-en"
              onClick={() => handleLanguageChange('en')}
              className={`min-h-[36px] px-3 py-1 rounded-full font-medium transition-all cursor-pointer touch-manipulation ${
                lang === 'en'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'bg-white text-stone-700 hover:bg-stone-200/80 border border-stone-300'
              }`}
            >
              English
            </button>
            <button
              id="lang-select-hi"
              onClick={() => handleLanguageChange('hi')}
              className={`min-h-[36px] px-3 py-1 rounded-full font-medium transition-all cursor-pointer touch-manipulation ${
                lang === 'hi'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'bg-white text-stone-700 hover:bg-stone-200/80 border border-stone-300'
              }`}
            >
              हिन्दी (Hindi)
            </button>
            <button
              id="lang-select-as"
              onClick={() => handleLanguageChange('as')}
              className={`min-h-[36px] px-3 py-1 rounded-full font-medium transition-all cursor-pointer touch-manipulation ${
                lang === 'as'
                  ? 'bg-violet-700 text-white shadow-sm'
                  : 'bg-white text-stone-700 hover:bg-stone-200/80 border border-stone-300'
              }`}
            >
              অসমীয়া (Assamese)
            </button>
          </div>
        </div>

        {/* Main Conversation & Visualizer Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Animated Interactive Audio Orb */}
          <div className="flex flex-col items-center justify-center py-4 bg-gradient-to-b from-stone-50 to-white rounded-3xl border border-stone-200/70 shadow-sm relative overflow-hidden">
            {/* Visualizer Rings */}
            <div className="relative flex items-center justify-center w-36 h-36">
              {/* Outer pulsing ring */}
              <div
                className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                  state === 'speaking'
                    ? 'bg-purple-500/20 animate-ping'
                    : state === 'listening'
                    ? 'bg-violet-500/20'
                    : 'bg-stone-200/40'
                }`}
                style={{
                  transform: `scale(${1 + audioLevel * 0.4})`,
                }}
              />
              {/* Middle ring */}
              <div
                className={`absolute inset-3 rounded-full transition-all duration-200 border-2 ${
                  state === 'speaking'
                    ? 'border-purple-400 bg-purple-50/80 shadow-lg shadow-purple-500/20'
                    : state === 'listening'
                    ? 'border-violet-400 bg-violet-50/80 shadow-lg shadow-violet-500/20'
                    : 'border-stone-300 bg-stone-100'
                }`}
              />
              {/* Core Orb */}
              <div
                className={`relative z-10 w-20 h-20 rounded-full flex items-center justify-center text-white shadow-xl transition-all duration-300 ${
                  state === 'speaking'
                    ? 'bg-gradient-to-tr from-purple-600 to-purple-500 scale-105'
                    : state === 'listening'
                    ? 'bg-gradient-to-tr from-violet-600 to-violet-500 scale-100'
                    : state === 'connecting'
                    ? 'bg-stone-600 animate-pulse'
                    : 'bg-stone-400'
                }`}
              >
                {state === 'speaking' ? (
                  <Volume2 className="w-9 h-9 animate-bounce" />
                ) : state === 'listening' ? (
                  <Mic className="w-9 h-9 animate-pulse" />
                ) : state === 'connecting' ? (
                  <RefreshCw className="w-8 h-8 animate-spin" />
                ) : (
                  <Sparkles className="w-8 h-8" />
                )}
              </div>
            </div>

            {/* Status Text */}
            <div className="mt-3 text-center space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                {state === 'speaking'
                  ? 'Voice Companion Speaking...'
                  : state === 'listening'
                  ? 'Listening to you (Speak freely)...'
                  : state === 'connecting'
                  ? 'Connecting to Gemini Live API...'
                  : 'Ready • Tap Mic to Speak'}
              </span>
              <p className="text-sm font-medium text-stone-800">
                {lang === 'hi'
                  ? 'हिंदी में खुलकर बात करें — मैं सुन रही हूँ'
                  : lang === 'as'
                  ? 'অসমীয়াত আপোনাৰ মনৰ কথা কওক — মই শুনি আছোঁ'
                  : 'Speak naturally in your preferred language'}
              </p>
            </div>

            {/* In-Session Quick Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 px-3">
              <button
                id="modal-toggle-mic-btn"
                onClick={handleToggleMic}
                className={`min-h-[44px] px-5 py-2.5 rounded-full font-medium text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer touch-manipulation ${
                  state === 'listening'
                    ? 'bg-violet-600 hover:bg-violet-700 text-white'
                    : 'bg-stone-900 hover:bg-stone-800 text-white'
                }`}
              >
                {state === 'listening' ? (
                  <>
                    <MicOff className="w-4 h-4" /> Mute Microphone
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" /> Start Speaking
                  </>
                )}
              </button>

              {state === 'speaking' && (
                <button
                  id="modal-interrupt-btn"
                  onClick={handleInterrupt}
                  className="min-h-[44px] px-4 py-2.5 rounded-full font-medium text-xs bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300 flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
                >
                  <VolumeX className="w-4 h-4" />
                  Interrupt Assistant
                </button>
              )}
            </div>
          </div>

          {/* Error Notice */}
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2.5">
              <Radio className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="font-semibold text-amber-900">Connection Notice</p>
                <p>{errorMessage}</p>
                <p className="mt-1 text-amber-700">
                  Tip: You can still type your questions below; our server fallback will reply with
                  empathetic speech.
                </p>
              </div>
            </div>
          )}

          {/* Real-time Bilingual Conversation Transcript */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-stone-500 font-medium px-1">
              <span className="flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                Live Audio Transcript
              </span>
              <span>{transcripts.length} exchanges</span>
            </div>

            <div className="bg-stone-50/70 border border-stone-200/80 rounded-2xl p-4 min-h-[160px] max-h-[260px] overflow-y-auto space-y-3">
              {transcripts.length === 0 ? (
                <div className="text-center py-8 text-xs text-stone-400">
                  No conversation yet. Speak into your microphone or pick a suggested topic below.
                </div>
              ) : (
                transcripts.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-col ${
                      item.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm leading-relaxed ${
                        item.sender === 'user'
                          ? 'bg-purple-700 text-white rounded-br-none shadow-sm'
                          : 'bg-white text-stone-800 border border-stone-200/90 rounded-bl-none shadow-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 text-[10px] mb-1 opacity-70">
                        <span className="font-semibold">
                          {item.sender === 'user' ? 'You' : 'AI Health Companion'}
                        </span>
                        <span>{item.timestamp}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{item.text}</p>
                    </div>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </div>

          {/* Quick Starter Topics */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">
              Suggested Questions ({lang.toUpperCase()}):
            </span>
            <div className="flex flex-wrap gap-2">
              {suggestions[lang].map((prompt, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setInputMessage(prompt);
                    LiveVoiceService.sendTextMessage(prompt);
                  }}
                  className="min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-purple-50 text-stone-700 hover:text-purple-800 border border-stone-200 hover:border-purple-200 text-xs transition-colors text-left cursor-pointer touch-manipulation"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Crisis Hotline Safeguard Banner */}
          <div className="p-3 rounded-2xl bg-rose-50/80 border border-rose-200 text-[11px] text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2">
              <PhoneCall className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Need urgent crisis support? National Tele-MANAS (India):{' '}
                <strong className="font-bold underline">14416</strong> or{' '}
                <strong className="font-bold">1800 891 4416</strong> (Toll-Free, 24/7)
              </span>
            </div>
            <span className="text-[10px] text-rose-700 font-medium shrink-0">Free & Confidential</span>
          </div>
        </div>

        {/* Modal Footer / Text Input */}
        <div className="p-3 sm:p-4 pb-safe border-t border-stone-200 bg-white">
          <form onSubmit={handleSendMessage} className="flex items-center gap-2">
            <input
              id="live-chat-text-input"
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'या यहाँ टाइप करें (हिंदी, অসমীয়া, English)...'
                  : lang === 'as'
                  ? 'বা ইয়াত লিখক (অসমীয়া, हिन्दी, English)...'
                  : 'Or type a message here (English, Hindi, Assamese)...'
              }
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-full border border-stone-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent bg-stone-50"
            />
            <button
              id="live-chat-send-btn"
              type="submit"
              disabled={!inputMessage.trim()}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-purple-700 hover:bg-purple-800 disabled:opacity-40 text-white shadow-sm transition-all flex-shrink-0 cursor-pointer touch-manipulation"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
