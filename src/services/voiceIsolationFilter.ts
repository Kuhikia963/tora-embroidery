/**
 * VOICE ISOLATION & OUTSIDE NOISE REDUCTION DSP SERVICE
 *
 * Implements real-time clinical acoustic filtering:
 * 1. Human Voice Bandpass Filtering (85 Hz - 3,400 Hz telephony/clinical vocal envelope)
 *    - 90 Hz Cascaded High-pass filter (eliminates HVAC rumble, traffic thud, wind, desk thumps)
 *    - 50 Hz & 60 Hz Notch filters (eliminates AC electrical mains hum)
 *    - 3,400 Hz Low-pass filter (eliminates fan hiss, electronic whine, typing clatter, clicks)
 *    - 1,800 Hz Vocal Formant Peaking (+2.5 dB intelligibility boost for patient speech)
 * 2. Vocal Dynamics Compression (normalizes soft patient voice, prevents loud ambient spikes)
 * 3. Spectral Energy Voice Activity Detection (VAD) & Adaptive Noise Gate:
 *    - Distinguishes human harmonic formant energy from ambient background/room noise
 *    - Dynamic noise floor tracker adapts to quiet rooms or noisy clinic environments
 *    - Gates out room silence and outside chatter while preserving smooth syllable tails
 */

export interface VoiceIsolationConfig {
  noiseSuppressionEnabled: boolean;
  vocalBandpassEnabled: boolean;
  noiseGateEnabled: boolean;
  voicePresenceBoost: boolean;
  sensitivity: 'gentle' | 'balanced' | 'clinical_strict';
}

export interface VoiceIsolationMetrics {
  isVoiceDetected: boolean;
  isNoiseSuppressed: boolean;
  vocalEnergy: number;       // 0 - 100%
  ambientNoiseFloor: number; // 0 - 100%
  snrDb: number;             // Signal-to-Noise ratio in dB
  gateGain: number;          // 0.0 - 1.0
  filterActive: boolean;
}

export type VoiceIsolationListener = (metrics: VoiceIsolationMetrics) => void;

export class VoiceIsolationProcessor {
  private static config: VoiceIsolationConfig = {
    noiseSuppressionEnabled: true,
    vocalBandpassEnabled: true,
    noiseGateEnabled: true,
    voicePresenceBoost: true,
    sensitivity: 'gentle',
  };

  private static listeners: Set<VoiceIsolationListener> = new Set();
  private static lastMetrics: VoiceIsolationMetrics = {
    isVoiceDetected: false,
    isNoiseSuppressed: false,
    vocalEnergy: 0,
    ambientNoiseFloor: 8,
    snrDb: 0,
    gateGain: 1.0,
    filterActive: true,
  };

  /**
   * Get current configuration
   */
  public static getConfig(): VoiceIsolationConfig {
    return { ...this.config };
  }

  /**
   * Update configuration and apply changes dynamically to running audio pipelines
   */
  public static setConfig(partial: Partial<VoiceIsolationConfig>): void {
    this.config = { ...this.config, ...partial };
    this.lastMetrics.filterActive = this.config.noiseSuppressionEnabled;
    this.notifyListeners();
  }

  /**
   * Subscribe to real-time voice isolation metrics (for UI visualizers)
   */
  public static subscribe(listener: VoiceIsolationListener): () => void {
    this.listeners.add(listener);
    listener(this.lastMetrics);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public static getLatestMetrics(): VoiceIsolationMetrics {
    return { ...this.lastMetrics };
  }

  private static notifyListeners(): void {
    const copy = { ...this.lastMetrics };
    for (const cb of this.listeners) {
      cb(copy);
    }
  }

  /**
   * Browser microphone constraint preset for hardware & WebRTC DSP
   */
  public static getAudioConstraints(): MediaTrackConstraints {
    return {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      // Chromium & WebRTC specific acoustic properties
      ...({
        googEchoCancellation: { ideal: true },
        googAutoGainControl: { ideal: true },
        googNoiseSuppression: { ideal: true },
        googHighpassFilter: { ideal: true },
        googTypingNoiseDetection: { ideal: true },
        googAudioMirroring: { ideal: false },
      } as any),
    };
  }

  /**
   * Build a complete Web Audio DSP node chain on an existing AudioContext.
   * Connects: source -> highpass -> 50/60 notch -> lowpass -> presence -> compressor -> noiseGate -> analyser
   * Returns: { outputNode, analyserNode, cleanup }
   */
  public static createFilterPipeline(
    audioCtx: AudioContext,
    sourceNode: AudioNode
  ): {
    outputNode: AudioNode;
    analyserNode: AnalyserNode;
    getMetrics: () => VoiceIsolationMetrics;
    cleanup: () => void;
  } {
    // 1. High-Pass Filter (cuts sub-vocal rumble, AC drafts, floor/mic vibrations < 90Hz)
    const highPass = audioCtx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 90;
    highPass.Q.value = 0.707;

    // 2. Electrical Mains AC Hum Notch Filter (50Hz / 60Hz worldwide standard)
    const notch50 = audioCtx.createBiquadFilter();
    notch50.type = 'notch';
    notch50.frequency.value = 50;
    notch50.Q.value = 4.0;

    const notch60 = audioCtx.createBiquadFilter();
    notch60.type = 'notch';
    notch60.frequency.value = 60;
    notch60.Q.value = 4.0;

    // 3. Low-Pass Filter (cuts high-frequency hiss, electronic static, keyboard clicks > 3400Hz)
    const lowPass = audioCtx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 3400;
    lowPass.Q.value = 0.707;

    // 4. Vocal Formant Presence Boost (1.8 kHz peaking filter for speech intelligibility)
    const presenceBoost = audioCtx.createBiquadFilter();
    presenceBoost.type = 'peaking';
    presenceBoost.frequency.value = 1800;
    presenceBoost.Q.value = 1.1;
    presenceBoost.gain.value = this.config.voicePresenceBoost ? 2.5 : 0;

    // 5. Vocal Dynamics Compressor (normalizes quiet speech, dampens unexpected clangs)
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 10;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.08;

    // 6. Adaptive Noise Gate Gain Node
    const noiseGate = audioCtx.createGain();
    noiseGate.gain.value = 1.0;

    // 7. Spectral Analyser Node
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.25;

    // Connect node chain
    sourceNode.connect(highPass);
    highPass.connect(notch50);
    notch50.connect(notch60);
    notch60.connect(lowPass);
    lowPass.connect(presenceBoost);
    presenceBoost.connect(compressor);
    compressor.connect(noiseGate);
    noiseGate.connect(analyser);

    // Monitoring state
    let animFrame: number | null = null;
    let isDisposed = false;
    let adaptiveNoiseFloor = 10; // 0-100 baseline
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const binFreqResolution = audioCtx.sampleRate / analyser.fftSize;

    // Calculate bin index boundaries for human speech vs out-of-band noise
    const vocalBinStart = Math.max(1, Math.floor(100 / binFreqResolution));
    const vocalBinEnd = Math.min(analyser.frequencyBinCount - 1, Math.ceil(3400 / binFreqResolution));

    const checkAcoustics = () => {
      if (isDisposed) return;

      try {
        analyser.getByteFrequencyData(freqData);

        let vocalSum = 0;
        let vocalCount = 0;
        let outOfBandSum = 0;
        let outOfBandCount = 0;

        for (let i = 0; i < freqData.length; i++) {
          const val = freqData[i];
          if (i >= vocalBinStart && i <= vocalBinEnd) {
            vocalSum += val;
            vocalCount++;
          } else {
            outOfBandSum += val;
            outOfBandCount++;
          }
        }

        const avgVocal = vocalCount > 0 ? vocalSum / vocalCount : 0;
        const avgOutOfBand = outOfBandCount > 0 ? outOfBandSum / outOfBandCount : 0;

        const vocalEnergy = Math.min(100, Math.round((avgVocal / 128) * 100));
        const outOfBandEnergy = Math.min(100, Math.round((avgOutOfBand / 128) * 100));
        const totalEnergy = vocalEnergy + outOfBandEnergy;

        // Spectral ratio: how much of the energy is specifically human vocal frequency
        const vocalRatio = totalEnergy > 0 ? vocalEnergy / totalEnergy : 0;

        // Dynamic noise floor tracking (slow moving baseline during pauses)
        if (vocalEnergy < adaptiveNoiseFloor * 1.5) {
          adaptiveNoiseFloor = adaptiveNoiseFloor * 0.96 + vocalEnergy * 0.04;
        }

        // Sensitivity multipliers
        const sensitivity = VoiceIsolationProcessor.config.sensitivity;
        const energyThresholdMultiplier =
          sensitivity === 'clinical_strict' ? 1.8 : sensitivity === 'gentle' ? 1.2 : 1.45;
        const ratioThreshold =
          sensitivity === 'clinical_strict' ? 0.52 : sensitivity === 'gentle' ? 0.35 : 0.42;
        const minEnergyFloor = sensitivity === 'clinical_strict' ? 14 : sensitivity === 'gentle' ? 6 : 9;

        // Patient voice detection heuristic:
        // 1. Vocal energy significantly exceeds the dynamic background noise floor
        // 2. Vocal energy exceeds minimum absolute floor
        // 3. Spectral concentration is heavily focused in human vocal formants (100Hz - 3.4kHz)
        const isVoice =
          vocalEnergy > adaptiveNoiseFloor * energyThresholdMultiplier &&
          vocalEnergy >= minEnergyFloor &&
          vocalRatio >= ratioThreshold;

        // Calculate Estimated Signal-to-Noise Ratio (SNR) in dB
        const snr = Math.max(
          0,
          Math.min(36, Math.round(20 * Math.log10((vocalEnergy + 1) / (adaptiveNoiseFloor + 1))))
        );

        // Outside noise is actively suppressed when out-of-band energy is detected or when vocal gate is dampening
        const isNoiseSuppressed =
          VoiceIsolationProcessor.config.noiseSuppressionEnabled &&
          (outOfBandEnergy > 5 || (!isVoice && vocalEnergy > 3));

        // Adaptive Noise Gate control
        const now = audioCtx.currentTime;
        let currentGateGain = 1.0;

        if (VoiceIsolationProcessor.config.noiseGateEnabled && VoiceIsolationProcessor.config.noiseSuppressionEnabled) {
          if (isVoice) {
            // Patient is speaking: open gate smoothly and instantly (15ms attack)
            noiseGate.gain.setTargetAtTime(1.0, now, 0.015);
            currentGateGain = 1.0;
          } else {
            // Outside noise / ambient silence: attenuate gate (120ms release to protect natural breath/syllables)
            const floorGain = sensitivity === 'clinical_strict' ? 0.0 : 0.04;
            noiseGate.gain.setTargetAtTime(floorGain, now, 0.12);
            currentGateGain = floorGain;
          }
        } else {
          noiseGate.gain.setTargetAtTime(1.0, now, 0.02);
          currentGateGain = 1.0;
        }

        // Update presence filter dynamically based on config
        presenceBoost.gain.value = VoiceIsolationProcessor.config.voicePresenceBoost ? 2.5 : 0;

        // Store metrics
        VoiceIsolationProcessor.lastMetrics = {
          isVoiceDetected: isVoice,
          isNoiseSuppressed: isNoiseSuppressed,
          vocalEnergy: vocalEnergy,
          ambientNoiseFloor: Math.round(adaptiveNoiseFloor),
          snrDb: snr,
          gateGain: currentGateGain,
          filterActive: VoiceIsolationProcessor.config.noiseSuppressionEnabled,
        };

        VoiceIsolationProcessor.notifyListeners();
      } catch (e) {
        // audio context might be transitioning
      }

      animFrame = requestAnimationFrame(checkAcoustics);
    };

    animFrame = requestAnimationFrame(checkAcoustics);

    return {
      outputNode: noiseGate,
      analyserNode: analyser,
      getMetrics: () => VoiceIsolationProcessor.lastMetrics,
      cleanup: () => {
        isDisposed = true;
        if (animFrame) cancelAnimationFrame(animFrame);
        try {
          sourceNode.disconnect();
          highPass.disconnect();
          notch50.disconnect();
          notch60.disconnect();
          lowPass.disconnect();
          presenceBoost.disconnect();
          compressor.disconnect();
          noiseGate.disconnect();
          analyser.disconnect();
        } catch {
          // ignore cleanup errors
        }
      },
    };
  }
}
