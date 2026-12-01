import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Shield,
  Volume2,
  Mic,
  Sliders,
  CheckCircle2,
  X,
  Sparkles,
  Waves,
  Info,
} from 'lucide-react';
import {
  VoiceIsolationProcessor,
  VoiceIsolationConfig,
  VoiceIsolationMetrics,
} from '../services/voiceIsolationFilter';

interface NoiseReductionControlProps {
  compact?: boolean;
}

export const NoiseReductionControl: React.FC<NoiseReductionControlProps> = ({
  compact = false,
}) => {
  const [config, setConfig] = useState<VoiceIsolationConfig>(
    VoiceIsolationProcessor.getConfig()
  );
  const [metrics, setMetrics] = useState<VoiceIsolationMetrics>(
    VoiceIsolationProcessor.getLatestMetrics()
  );
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const unsub = VoiceIsolationProcessor.subscribe((m) => {
      setMetrics(m);
    });
    return unsub;
  }, []);

  const handleToggleNoiseSuppression = () => {
    const next = !config.noiseSuppressionEnabled;
    VoiceIsolationProcessor.setConfig({ noiseSuppressionEnabled: next });
    setConfig(VoiceIsolationProcessor.getConfig());
  };

  const handleToggleBandpass = () => {
    const next = !config.vocalBandpassEnabled;
    VoiceIsolationProcessor.setConfig({ vocalBandpassEnabled: next });
    setConfig(VoiceIsolationProcessor.getConfig());
  };

  const handleToggleNoiseGate = () => {
    const next = !config.noiseGateEnabled;
    VoiceIsolationProcessor.setConfig({ noiseGateEnabled: next });
    setConfig(VoiceIsolationProcessor.getConfig());
  };

  const handleToggleVoiceBoost = () => {
    const next = !config.voicePresenceBoost;
    VoiceIsolationProcessor.setConfig({ voicePresenceBoost: next });
    setConfig(VoiceIsolationProcessor.getConfig());
  };

  const handleSetSensitivity = (
    val: 'gentle' | 'balanced' | 'clinical_strict'
  ) => {
    VoiceIsolationProcessor.setConfig({ sensitivity: val });
    setConfig(VoiceIsolationProcessor.getConfig());
  };

  return (
    <>
      {/* Trigger Button / Badge */}
      <button
        id="noise-reduction-toggle-btn"
        type="button"
        onClick={() => setIsOpen(true)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
          config.noiseSuppressionEnabled
            ? 'bg-purple-50 text-purple-800 border border-purple-200/80 hover:bg-purple-100/80 shadow-xs'
            : 'bg-stone-100 text-stone-600 border border-stone-200 hover:bg-stone-200/70'
        } ${compact ? 'text-[11px] py-0.5 px-2' : ''}`}
        title="Voice Isolation & Outside Noise Reduction Settings"
      >
        {config.noiseSuppressionEnabled ? (
          <ShieldCheck className="w-3.5 h-3.5 text-purple-600 shrink-0" />
        ) : (
          <Shield className="w-3.5 h-3.5 text-stone-400 shrink-0" />
        )}

        <span className="font-semibold whitespace-nowrap">
          {config.noiseSuppressionEnabled ? 'Voice Focus' : 'Noise Filter Off'}
        </span>

        {config.noiseSuppressionEnabled && (
          <span
            className={`w-2 h-2 rounded-full transition-colors ${
              metrics.isVoiceDetected
                ? 'bg-violet-500 animate-pulse'
                : metrics.isNoiseSuppressed
                ? 'bg-purple-500'
                : 'bg-stone-300'
            }`}
            title={
              metrics.isVoiceDetected
                ? 'Human Patient Voice Active'
                : metrics.isNoiseSuppressed
                ? 'Outside Noise Suppressed'
                : 'Standby'
            }
          />
        )}
      </button>

      {/* Modal / Dialog */}
      {isOpen && (
        <div
          id="noise-reduction-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-900/60 backdrop-blur-xs animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-stone-200 w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden text-stone-900 animate-scale-in">
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-stone-100 bg-gradient-to-r from-purple-800 to-purple-900 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-purple-700/80 flex items-center justify-center text-purple-100 border border-purple-600/50 shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif text-sm sm:text-base font-bold flex flex-wrap items-center gap-1.5">
                    <span>Voice Isolation & Noise Reduction</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-sans font-semibold bg-purple-700/80 text-purple-200 border border-purple-600/40">
                      Active DSP
                    </span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-purple-200">
                    Filters ambient background sound to focus strictly on patient voice
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-purple-200 hover:text-white hover:bg-purple-700/60 transition-colors cursor-pointer touch-manipulation shrink-0"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-5 flex-1 overflow-y-auto">
              {/* Real-Time Acoustic Activity Card */}
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Waves className="w-3.5 h-3.5 text-purple-600" />
                    <span>Live Acoustic Monitor</span>
                  </span>

                  {metrics.isVoiceDetected ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-violet-100 text-violet-800 border border-violet-300">
                      <span className="w-2 h-2 rounded-full bg-violet-500 animate-ping" />
                      Patient Voice Detected
                    </span>
                  ) : metrics.isNoiseSuppressed ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-300">
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                      Outside Noise Filtered
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-200 text-stone-700">
                      Microphone Idle
                    </span>
                  )}
                </div>

                {/* Meter Bars */}
                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between text-xs text-stone-600 mb-1">
                      <span className="flex items-center gap-1">
                        <Mic className="w-3 h-3 text-violet-600" />
                        <span>Isolated Patient Vocal Energy (100Hz – 3.4kHz)</span>
                      </span>
                      <span className="font-mono font-semibold text-stone-800">
                        {metrics.vocalEnergy}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-stone-200 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-purple-500 to-violet-500 rounded-full transition-all duration-100"
                        style={{ width: `${metrics.vocalEnergy}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs text-stone-600 mb-1">
                      <span className="flex items-center gap-1">
                        <Volume2 className="w-3 h-3 text-stone-500" />
                        <span>Ambient Noise Floor (Suppressed)</span>
                      </span>
                      <span className="font-mono font-semibold text-stone-500">
                        {metrics.ambientNoiseFloor}% (SNR: +{metrics.snrDb} dB)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-stone-200 overflow-hidden">
                      <div
                        className="h-full bg-stone-400 rounded-full transition-all duration-150"
                        style={{ width: `${Math.min(100, metrics.ambientNoiseFloor * 2.5)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Filter Specs Pill Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="p-2 rounded-lg bg-white border border-stone-200 text-stone-700">
                    <span className="text-[10px] text-stone-400 block font-medium">BANDPASS</span>
                    <span className="font-semibold text-stone-800">85Hz – 3.4kHz</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-stone-200 text-stone-700">
                    <span className="text-[10px] text-stone-400 block font-medium">MAINS NOTCH</span>
                    <span className="font-semibold text-stone-800">50Hz / 60Hz AC Hum</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-stone-200 text-stone-700">
                    <span className="text-[10px] text-stone-400 block font-medium">SPEECH BOOST</span>
                    <span className="font-semibold text-violet-700">+2.5 dB Formant</span>
                  </div>
                </div>
              </div>

              {/* Toggles & Controls */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
                  Signal Processing Controls
                </h4>

                {/* Main Noise Suppression Master Switch */}
                <div className="flex items-center justify-between p-3 rounded-xl border border-stone-200 bg-white hover:border-purple-300 transition-colors">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-stone-800 flex items-center gap-1.5">
                      <span>Outside Noise Reduction</span>
                      {config.noiseSuppressionEnabled && (
                        <CheckCircle2 className="w-4 h-4 text-purple-600" />
                      )}
                    </div>
                    <p className="text-xs text-stone-500">
                      Suppresses fan noise, traffic rumble, room echo, and background chatter.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleNoiseSuppression}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      config.noiseSuppressionEnabled ? 'bg-purple-700' : 'bg-stone-300'
                    }`}
                    role="switch"
                    aria-checked={config.noiseSuppressionEnabled}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        config.noiseSuppressionEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Human Vocal Bandpass Filter */}
                <div className="flex items-center justify-between p-3 rounded-xl border border-stone-200 bg-white hover:border-purple-300 transition-colors">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-stone-800">
                      Human Voice Envelope (85Hz – 3.4kHz)
                    </div>
                    <p className="text-xs text-stone-500">
                      Cuts low-frequency floor thumps and high-frequency hissing outside the vocal spectrum.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleBandpass}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      config.vocalBandpassEnabled ? 'bg-purple-700' : 'bg-stone-300'
                    }`}
                    role="switch"
                    aria-checked={config.vocalBandpassEnabled}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        config.vocalBandpassEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Adaptive Noise Gate */}
                <div className="flex items-center justify-between p-3 rounded-xl border border-stone-200 bg-white hover:border-purple-300 transition-colors">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-stone-800">
                      Adaptive Noise Gate & Voice Activity (VAD)
                    </div>
                    <p className="text-xs text-stone-500">
                      Attenuates background silence and room flutter when the patient is not speaking.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleNoiseGate}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      config.noiseGateEnabled ? 'bg-purple-700' : 'bg-stone-300'
                    }`}
                    role="switch"
                    aria-checked={config.noiseGateEnabled}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        config.noiseGateEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Formant Presence Boost */}
                <div className="flex items-center justify-between p-3 rounded-xl border border-stone-200 bg-white hover:border-purple-300 transition-colors">
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-stone-800">
                      Patient Vocal Presence Boost (+2.5 dB)
                    </div>
                    <p className="text-xs text-stone-500">
                      Enhances clarity for quiet, fatigued, or soft-spoken clinical responses.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleVoiceBoost}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      config.voicePresenceBoost ? 'bg-purple-700' : 'bg-stone-300'
                    }`}
                    role="switch"
                    aria-checked={config.voicePresenceBoost}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                        config.voicePresenceBoost ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Environmental Preset Selection */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider block">
                  Environment Profile & Sensitivity
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetSensitivity('gentle')}
                    className={`min-h-[48px] p-3 sm:p-2.5 rounded-xl border text-left transition-all cursor-pointer touch-manipulation ${
                      config.sensitivity === 'gentle'
                        ? 'border-purple-600 bg-purple-50/70 text-purple-950 ring-1 ring-purple-600 shadow-xs'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="font-semibold text-xs block">Quiet Room (Default)</span>
                    <span className="text-[11px] text-stone-500">Gentle gate, high dynamic range</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetSensitivity('balanced')}
                    className={`min-h-[48px] p-3 sm:p-2.5 rounded-xl border text-left transition-all cursor-pointer touch-manipulation ${
                      config.sensitivity === 'balanced'
                        ? 'border-purple-600 bg-purple-50/70 text-purple-950 ring-1 ring-purple-600 shadow-xs'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="font-semibold text-xs block">Balanced</span>
                    <span className="text-[11px] text-stone-500">Filters HVAC, fans & echo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetSensitivity('clinical_strict')}
                    className={`min-h-[48px] p-3 sm:p-2.5 rounded-xl border text-left transition-all cursor-pointer touch-manipulation ${
                      config.sensitivity === 'clinical_strict'
                        ? 'border-purple-600 bg-purple-50/70 text-purple-950 ring-1 ring-purple-600 shadow-xs'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="font-semibold text-xs block">Clinical Strict</span>
                    <span className="text-[11px] text-stone-500">Strict vocal envelope isolation</span>
                  </button>
                </div>
              </div>

              {/* Technical Footnote */}
              <div className="p-3 rounded-xl bg-purple-50/50 border border-purple-200/60 text-[11px] text-purple-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                <p>
                  Voice isolation operates client-side in real time using the Web Audio DSP pipeline.
                  Both the streaming conversational live companion and speech recognition engine receive
                  this filtered acoustic stream.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-5 py-3 pb-safe border-t border-stone-100 bg-stone-50 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-purple-800 hover:bg-purple-900 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer touch-manipulation"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
