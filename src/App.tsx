import React, { useState, useEffect, useRef } from 'react';
import { Pause, Play, Coffee, ArrowRight, ArrowLeft, Volume2, VolumeX, BookOpen, Mic, MicOff, Sparkles, CheckCircle2, SlidersHorizontal, ChevronDown, ChevronUp, RotateCcw, HelpCircle, Clock, Radio, AlertTriangle } from 'lucide-react';
import { Header } from './components/Header';
import { VoiceCompanionAvatar } from './components/VoiceCompanionAvatar';
import { ActiveQuestionCard } from './components/ActiveQuestionCard';
import { CrisisSafetyBanner } from './components/CrisisSafetyBanner';
import { PatientResultsView } from './components/PatientResultsView';
import { DepressionIntroScreen } from './components/DepressionIntroScreen';
import { ClinicianAuditView } from './components/ClinicianAuditView';
import { Last50IndividualsLedger } from './components/Last50IndividualsLedger';
import { TestScoresSection } from './components/TestScoresSection';
import { PaymentPage } from './components/PaymentPage';
import { LiveVoiceConversationModal } from './components/LiveVoiceConversationModal';
import { VerbatimQAModal } from './components/VerbatimQAModal';
import { AdminAuthModal } from './components/AdminAuthModal';
import { AdminAccessRestricted } from './components/AdminAccessRestricted';
import { NoiseReductionControl } from './components/NoiseReductionControl';
import { useAuth } from './context/AuthContext';
import {
  SNAP_IV_26_CONFIG,
  AVAILABLE_INSTRUMENTS,
} from './data/instruments';
import { DeterministicScoringEngine } from './engine/scoringEngine';
import { AiNormalizer } from './services/aiNormalizer';
import { AppLanguage, VoiceService, VoiceSpeed } from './services/voiceService';
import { IndividualRecordService } from './services/individualRecordService';
import {
  LiveVoiceService,
  LiveConnectionState,
} from './services/liveVoiceService';
import {
  InstrumentConfig,
  QuestionScoreRecord,
  SessionScoringObject,
  PatientProfile,
  VerifiedUpiScreenshot,
  ConversationInteractionState,
  AssessmentVoiceState,
  AssessmentInterruptionPoint,
  IndividualRecord,
  MicrophoneStatus,
} from './types/clinical';

export type AssessmentJourneyStage =
  | 'depression_intro'
  | 'depression_test'
  | 'depression_results';

const DEPRESSION_VOICE_INTRO_STORAGE_KEY = 'mindvoice_depression_voice_intro_v3';
const INTERACTION_MODE_STORAGE_KEY = 'mindvoice_interaction_mode_v5';
const ACTIVE_SESSION_BACKUP_KEY = 'mindvoice_active_session_backup_v1';

interface ActiveSessionBackup {
  instrumentId: string;
  records: QuestionScoreRecord[];
  currentQuestionIndex: number;
  patientProfile: PatientProfile | null;
  journeyStage: AssessmentJourneyStage;
  timestamp: number;
}

const loadSessionBackup = (): ActiveSessionBackup | null => {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_BACKUP_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as ActiveSessionBackup;
    if (
      Date.now() - data.timestamp < 24 * 60 * 60 * 1000 &&
      Array.isArray(data.records) &&
      data.records.some((r) => r.answered)
    ) {
      return data;
    }
  } catch (err) {
    console.warn('Failed to load session backup:', err);
  }
  return null;
};

const persistActiveSession = (
  recordsToSave: QuestionScoreRecord[],
  qIndex: number,
  inst: InstrumentConfig,
  profile: PatientProfile | null,
  stage: AssessmentJourneyStage
) => {
  try {
    const backup: ActiveSessionBackup = {
      instrumentId: inst.instrument_id,
      records: recordsToSave,
      currentQuestionIndex: qIndex,
      patientProfile: profile,
      journeyStage: stage,
      timestamp: Date.now(),
    };
    localStorage.setItem(ACTIVE_SESSION_BACKUP_KEY, JSON.stringify(backup));
  } catch (err) {
    console.warn('Failed to persist session backup:', err);
  }
};

const clearSessionBackup = () => {
  try {
    localStorage.removeItem(ACTIVE_SESSION_BACKUP_KEY);
  } catch {}
};

const getStoredBoolPreference = (key: string, defaultValue: boolean): boolean => {
  try {
    const item = localStorage.getItem(key);
    if (item === null) return defaultValue;
    return item === 'true';
  } catch {
    return defaultValue;
  }
};

const setStoredBoolPreference = (key: string, value: boolean) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage errors
  }
};

export default function App() {
  // Assessment Journey Sequence State:
  // 1. Depression Test Introduction Screen
  // 2. Depression Test (HDRS-17) Assessment Questions
  // 3. Anxiety Test Introduction Screen
  // 4. Hamilton Anxiety Rating Scale (HAM-A) Assessment
  // 5. Anxiety Test Results Screen
  const [journeyStage, setJourneyStage] = useState<AssessmentJourneyStage>('depression_intro');
  const [depressionSession, setDepressionSession] = useState<SessionScoringObject | null>(null);
  const [depressionRecords, setDepressionRecords] = useState<QuestionScoreRecord[]>([]);

  // Voice Introduction Settings: Default to ON when app is opened
  const [depressionVoiceIntroEnabled, setDepressionVoiceIntroEnabled] = useState<boolean>(() =>
    getStoredBoolPreference(DEPRESSION_VOICE_INTRO_STORAGE_KEY, true)
  );

  const handleToggleDepressionVoiceIntro = (enabled: boolean) => {
    setDepressionVoiceIntroEnabled(enabled);
    setStoredBoolPreference(DEPRESSION_VOICE_INTRO_STORAGE_KEY, enabled);
    if (!enabled) {
      if (readQuestionTimeoutRef.current) {
        clearTimeout(readQuestionTimeoutRef.current);
        readQuestionTimeoutRef.current = null;
      }
      VoiceService.cancel();
      VoiceService.stopListening();
      try {
        LiveVoiceService.interruptSpeech();
      } catch {}
      setIsSpeaking(false);
    }
  };

  // Interaction Mode: Voice vs Read Only — Default mode is 'voice' so questions, options, and intros are read automatically
  const [interactionMode, setInteractionMode] = useState<'voice' | 'read_only'>(() => {
    try {
      const stored = localStorage.getItem('mindvoice_interaction_mode_v5');
      if (stored === 'voice' || stored === 'read_only') return stored;
    } catch {}
    return 'voice';
  });

  const handleInteractionModeChange = (mode: 'voice' | 'read_only') => {
    setInteractionMode(mode);
    try {
      localStorage.setItem('mindvoice_interaction_mode_v5', mode);
      localStorage.setItem(INTERACTION_MODE_STORAGE_KEY, mode);
    } catch {}

    if (mode === 'read_only') {
      if (readQuestionTimeoutRef.current) {
        clearTimeout(readQuestionTimeoutRef.current);
        readQuestionTimeoutRef.current = null;
      }
      // Read Only mode silences questions during the test, but must NOT cancel or block voice introduction
      if (journeyStage !== 'depression_intro') {
        VoiceService.cancel();
      }
      VoiceService.stopListening();
      VoiceService.releaseMicrophoneResources();
      setIsSpeaking(false);
      setIsListening(false);
      setMicNotice(null);
      updateAssessmentVoiceState('IDLE');
      setSupportiveNotice('Read Only mode active. Spoken question reading is muted; voice introduction remains active.');
    } else {
      VoiceService.unlockMobileAudio();
      setSupportiveNotice('Voice mode active. The companion will guide you through each question and option.');
      if (journeyStage === 'depression_test') {
        if (autoReadEnabled) {
          readCurrentQuestion(currentQuestionIndex, activeInstrument, isSimplifiedActive, speechSpeed, undefined, null, false, true);
        } else {
          startListeningForResponse();
        }
      }
    }
  };

  // Instrument & Configuration
  const [activeInstrument, setActiveInstrument] = useState<InstrumentConfig>(
    SNAP_IV_26_CONFIG
  );
  const [lang, setLang] = useState<AppLanguage>(() => {
    try {
      const stored = sessionStorage.getItem('clinical_session_locked_language');
      if (stored === 'hi' || stored === 'as' || stored === 'en') {
        return stored;
      }
    } catch {}
    return 'hi';
  });

  // Ensure VoiceService is synchronized with active language
  useEffect(() => {
    VoiceService.setLanguage(lang);
  }, [lang]);
  const [speechSpeed, setSpeechSpeed] = useState<VoiceSpeed>('normal');
  const [viewMode, setViewMode] = useState<'patient' | 'clinician' | 'individuals'>('patient');
  const [isVerbatimQAModalOpen, setIsVerbatimQAModalOpen] = useState(false);
  const [showMobileVoiceTools, setShowMobileVoiceTools] = useState(false);
  const {
    currentUser,
    authToken,
    isAdmin,
    isSuperAdmin,
    isPaymentExemptAdmin,
    paymentExemptionReason,
    verifyAdminSession,
    verifyAssessmentAccess,
  } = useAuth();
  const [isAdminAuthModalOpen, setIsAdminAuthModalOpen] = useState(false);
  const [pendingTargetViewMode, setPendingTargetViewMode] = useState<'clinician' | 'individuals' | null>(null);

  // Admin-only CRM patient records (loaded strictly after admin authentication)
  const [recordedIndividuals, setRecordedIndividuals] = useState<IndividualRecord[]>([]);

  // Stable CRM Individual ID for the current test-taker journey so every input updates the same CRM record
  const activeCrmIndividualIdRef = useRef<string | undefined>(
    (() => {
      try {
        return sessionStorage.getItem('active_crm_individual_id') || undefined;
      } catch {
        return undefined;
      }
    })()
  );

  const buildLiveSessionSnapshot = (
    inst: InstrumentConfig,
    qRecords: QuestionScoreRecord[],
    baseSession?: SessionScoringObject | null,
    profileOverride?: PatientProfile | null
  ): SessionScoringObject => {
    const totalScore = DeterministicScoringEngine.calculateTotalScore(qRecords);
    const subscaleScores = DeterministicScoringEngine.calculateSubscales(qRecords, inst.subscales);
    const interpretation = DeterministicScoringEngine.determineInterpretation(inst, totalScore, subscaleScores);
    const hasRisk = qRecords.some(
      (r) => r.answered && (r.question_id === 'Q3_SUICIDE' || r.question_id.includes('SUICIDE')) && r.score > 0
    );

    return {
      session_id: baseSession?.session_id || `${inst.instrument_id}_${Date.now()}`,
      instrument: inst.instrument_name,
      instrument_version: inst.version,
      started_at: baseSession?.started_at || new Date().toISOString(),
      completed_at: new Date().toISOString(),
      patient: profileOverride !== undefined ? profileOverride || undefined : patientProfile || undefined,
      questions: qRecords.map((r) => ({
        question_id: r.question_id,
        question_name: r.question_name,
        selected_option: r.selected_option,
        score: r.score,
        answered: r.answered,
      })),
      total_score: totalScore,
      subscale_scores: subscaleScores,
      interpretation,
      immediate_risk_detected: hasRisk || crisisSafetyActive,
      language: lang,
      speech_speed: speechSpeed,
    };
  };

  // Serialize CRM sync calls so rapid answers/completion always share the server-assigned Individual ID
  const crmSyncChainRef = useRef<Promise<void>>(Promise.resolve());

  const syncTestTakerInputToCrm = (params: {
    profile?: PatientProfile | null;
    depSession?: SessionScoringObject | null;
    depStatus?: 'completed' | 'incomplete';
    languageOverride?: AppLanguage;
  }) => {
    const profileSnapshot = params.profile !== undefined ? params.profile : patientProfile;
    const depSnapshot = params.depSession !== undefined ? params.depSession : depressionSession;
    const langSnapshot = params.languageOverride || lang;

    crmSyncChainRef.current = crmSyncChainRef.current
      .then(async () => {
        const saved = await IndividualRecordService.recordIndividualTest({
          individualId: activeCrmIndividualIdRef.current,
          patientProfile: profileSnapshot,
          depressionSession: depSnapshot,
          depressionStatus: params.depStatus,
          lang: langSnapshot,
        });
        const assignedId = saved?.serverAssignedId || saved?.id;
        if (assignedId) {
          activeCrmIndividualIdRef.current = assignedId;
          try {
            sessionStorage.setItem('active_crm_individual_id', assignedId);
          } catch {}
        }
      })
      .catch((err) => console.warn('Live CRM input sync error:', err));
  };

  useEffect(() => {
    const unsubscribe = IndividualRecordService.subscribe((list) => {
      setRecordedIndividuals(list);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isAdmin && authToken) {
      IndividualRecordService.getRecordedIndividuals().then((list) => {
        setRecordedIndividuals(list);
      });
    } else {
      IndividualRecordService.clearMemoryCache();
      setRecordedIndividuals([]);
      if (viewMode === 'individuals' || viewMode === 'clinician') {
        setViewMode('patient');
      }
    }
  }, [isAdmin, authToken]);

  const handleRefreshIndividuals = async () => {
    if (!isAdmin || !authToken) return;
    const list = await IndividualRecordService.getRecordedIndividuals();
    setRecordedIndividuals(list);
  };

  const handleSelectSessionToAudit = (selectedSession: SessionScoringObject) => {
    setSession(selectedSession);
    setDepressionSession(selectedSession);
    const matched =
      AVAILABLE_INSTRUMENTS.find((inst) => inst.instrument_name === selectedSession.instrument) ||
      SNAP_IV_26_CONFIG;
    setActiveInstrument(matched);
    setViewMode('clinician');
  };

  const handleNavigateToTestScores = (sessionId?: string) => {
    VoiceService.cancel();
    if (voiceEngine === 'live') {
      try {
        LiveVoiceService.interruptSpeech();
      } catch {}
    }
    setViewMode('patient');
    setJourneyStage('depression_intro');
    setShowPaymentPage(false);

    if (sessionId) {
      setHighlightedTestScoreId(sessionId);
    }

    // Scroll to the Test Scores section at the top of Patient View
    setTimeout(() => {
      const el = document.getElementById('patient-test-scores-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);

    // Reset highlight effect after 3.5 seconds
    setTimeout(() => {
      setHighlightedTestScoreId(null);
    }, 3500);
  };

  // Intake & Payment State (Beginning or Post-Test Flow)
  const [hasPaid, setHasPaid] = useState<boolean>(false);
  const [showPaymentPage, setShowPaymentPage] = useState<boolean>(false);
  const [highlightPaymentUpload, setHighlightPaymentUpload] = useState<boolean>(false);
  const [introConsentGiven, setIntroConsentGiven] = useState<boolean>(false);
  const introConsentGivenRef = useRef<boolean>(false);
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null);
  const [verifiedUpiScreenshot, setVerifiedUpiScreenshot] = useState<VerifiedUpiScreenshot | null>(null);
  const [highlightedTestScoreId, setHighlightedTestScoreId] = useState<string | null>(null);

  const hasVerifiedUpiProof = Boolean(
    isPaymentExemptAdmin ||
      verifiedUpiScreenshot?.verified ||
      (patientProfile?.paymentScreenshot && patientProfile?.paymentScreenshotVerified) ||
      hasPaid
  );

  /**
   * Centralized payment exemption policy across Depression, Anxiety, and future Stress tests.
   * Anxiety (HAM-A) remains payment-free for all users; ALL other tests (Depression, Stress, etc.)
   * are exempt for the authenticated Super Admin and all actively Super-Admin-approved admins.
   */
  const canBypassPaymentForInstrument = (_instrumentId: string): boolean => {
    return isPaymentExemptAdmin;
  };

  // Auto-fill admin identity on verified exempt login and revoke immediately on logout
  const prevExemptAdminRef = useRef(false);
  useEffect(() => {
    if (isPaymentExemptAdmin && currentUser?.email) {
      prevExemptAdminRef.current = true;
      setShowPaymentPage(false);
      setHighlightPaymentUpload(false);
      setPatientProfile((prev) => {
        if (prev && prev.paymentStatus === 'paid') {
          return prev;
        }
        return {
          fullName: isSuperAdmin ? 'Thrive&Flourish Super Admin' : 'Thrive&Flourish Admin',
          patientEmail: currentUser.email,
          whatsappCountryCode: '+91',
          whatsappNumber: 'Admin Account',
          paymentStatus: 'admin_exempt',
          paymentExemptionReason:
            paymentExemptionReason || (isSuperAdmin ? 'Super Admin Account' : 'Approved Admin Account'),
        };
      });
    } else if (prevExemptAdminRef.current && !isPaymentExemptAdmin) {
      // Admin signed out — revoke exemption immediately for subsequent unauthenticated sessions
      prevExemptAdminRef.current = false;
      setPatientProfile((prev) => (prev?.paymentStatus === 'admin_exempt' ? null : prev));
      setVerifiedUpiScreenshot(null);
      setHasPaid(false);
      setHighlightPaymentUpload(false);
      activeCrmIndividualIdRef.current = undefined;
      clearSessionBackup();
      try {
        sessionStorage.removeItem('active_crm_individual_id');
      } catch {}
      if (journeyStageRef.current === 'depression_test') {
        VoiceService.cancel();
        VoiceService.stopListening();
        setJourneyStage('depression_intro');
        journeyStageRef.current = 'depression_intro';
      }
    }
  }, [isPaymentExemptAdmin, isSuperAdmin, currentUser?.email, paymentExemptionReason]);

  const handleUpiScreenshotChange = (verified: VerifiedUpiScreenshot | null) => {
    setVerifiedUpiScreenshot(verified);
    if (verified) {
      setHighlightPaymentUpload(false);
      setPatientProfile((prev) => ({
        fullName: prev?.fullName || '',
        patientEmail: prev?.patientEmail,
        whatsappCountryCode: prev?.whatsappCountryCode || '+91',
        whatsappNumber: prev?.whatsappNumber || '',
        therapistName: prev?.therapistName,
        therapistEmail: prev?.therapistEmail,
        paymentStatus: prev?.paymentStatus === 'admin_exempt' ? 'admin_exempt' : 'paid',
        transactionId: prev?.transactionId,
        paidAt: prev?.paidAt || verified.verifiedAt,
        feeAmount: prev?.paymentStatus === 'admin_exempt' ? undefined : prev?.feeAmount || '₹499',
        paymentScreenshot: verified.dataUrl,
        screenshotFileName: verified.fileName,
        paymentScreenshotVerified: true,
        paymentVerifiedApp: verified.detectedApp,
        paymentVerifiedAt: verified.verifiedAt,
      }));
    } else {
      setPatientProfile((prev) =>
        prev
          ? {
              ...prev,
              paymentStatus:
                prev.paymentStatus === 'admin_exempt'
                  ? 'admin_exempt'
                  : hasPaid
                  ? 'paid'
                  : 'unpaid',
              paymentScreenshot: undefined,
              screenshotFileName: undefined,
              paymentScreenshotVerified: false,
              paymentVerifiedApp: undefined,
              paymentVerifiedAt: undefined,
            }
          : null
      );
    }
  };

  // Assessment Progress State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [records, setRecords] = useState<QuestionScoreRecord[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);
  const [session, setSession] = useState<SessionScoringObject | null>(null);

  // Voice Interaction State & Engine Mode
  const [voiceEngine, setVoiceEngine] = useState<'live' | 'standard'>('standard');
  const [liveConnectionState, setLiveConnectionState] = useState<LiveConnectionState>('disconnected');
  const [isLiveReading, setIsLiveReading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [micStatus, setMicStatus] = useState<MicrophoneStatus>('ready');
  const noSpeechTimerRef = useRef<any>(null);
  const [interactionState, setInteractionState] = useState<ConversationInteractionState>('LISTENING');
  const [isPaused, setIsPaused] = useState(false);
  const [currentPhase, setCurrentPhase] = useState('ready');
  const [currentReadingOptionId, setCurrentReadingOptionId] = useState<number | undefined>(undefined);
  const [currentReadingOptionIndex, setCurrentReadingOptionIndex] = useState<number | undefined>(undefined);
  const [autoReadEnabled, setAutoReadEnabled] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('clinical_auto_read_audio');
      if (stored !== null) return stored === 'true';
    } catch {}
    return true; // Enabled by default as specified in requirements
  });

  const handleToggleAutoRead = (enabled: boolean) => {
    setAutoReadEnabled(enabled);
    try {
      localStorage.setItem('clinical_auto_read_audio', String(enabled));
    } catch {}
    if (!enabled && isSpeaking) {
      VoiceService.cancel(false);
      setIsSpeaking(false);
      setCurrentReadingOptionId(undefined);
      setCurrentReadingOptionIndex(undefined);
      updateAssessmentVoiceState('IDLE');
    }
  };

  const [liveTranscript, setLiveTranscript] = useState('');
  const [isInterrupted, setIsInterrupted] = useState(false);
  const [assessmentVoiceState, setAssessmentVoiceState] = useState<AssessmentVoiceState>('IDLE');
  const assessmentVoiceStateRef = useRef<AssessmentVoiceState>('IDLE');
  const lastInterruptionRef = useRef<AssessmentInterruptionPoint | null>(null);

  const updateAssessmentVoiceState = (st: AssessmentVoiceState) => {
    assessmentVoiceStateRef.current = st;
    setAssessmentVoiceState(st);
  };

  // Conversational Adaptations
  const [isSimplifiedActive, setIsSimplifiedActive] = useState(false);
  const [supportiveNotice, setSupportiveNotice] = useState<string | null>(null);
  const [ambiguityClarification, setAmbiguityClarification] = useState<{
    questionText: string;
    options: [number, number];
  } | null>(null);
  const [crisisSafetyActive, setCrisisSafetyActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [confirmingAdvanceOptionId, setConfirmingAdvanceOptionId] = useState<number | null>(null);
  const activeTransitionRef = useRef<{
    questionIndex: number;
    optionId: number;
    generation: number;
  } | null>(null);
  const [isLiveVoiceModalOpen, setIsLiveVoiceModalOpen] = useState(false);

  // Refs for tracking async cancellation and state in callbacks
  const interruptedRef = useRef(false);
  const wasInterruptedByAppSwitchRef = useRef(false);
  const wasSpeakingBeforeBackgroundRef = useRef(false);
  const wasListeningBeforeBackgroundRef = useRef(false);
  const isSubmittingAssessmentRef = useRef(false);
  const isNavigatingQuestionRef = useRef(false);
  const isStartingTestRef = useRef(false);
  const isSpeakingRef = useRef(isSpeaking);
  isSpeakingRef.current = isSpeaking;
  const isListeningRef = useRef(isListening);
  isListeningRef.current = isListening;
  const autoReadEnabledRef = useRef(autoReadEnabled);
  autoReadEnabledRef.current = autoReadEnabled;
  const interactionModeRef = useRef(interactionMode);
  interactionModeRef.current = interactionMode;
  const isSimplifiedActiveRef = useRef(isSimplifiedActive);
  isSimplifiedActiveRef.current = isSimplifiedActive;
  const speechSpeedRef = useRef(speechSpeed);
  speechSpeedRef.current = speechSpeed;
  const currentQuestionIndexRef = useRef(currentQuestionIndex);
  currentQuestionIndexRef.current = currentQuestionIndex;
  const recordsRef = useRef(records);
  recordsRef.current = records;
  const activeInstrumentRef = useRef(activeInstrument);
  activeInstrumentRef.current = activeInstrument;
  const lockedLangRef = useRef<AppLanguage>(lang);
  lockedLangRef.current = lang;
  const journeyStageRef = useRef(journeyStage);
  journeyStageRef.current = journeyStage;
  const readQuestionTimeoutRef = useRef<any>(null);
  const utteranceDebounceRef = useRef<any>(null);
  const speechSilenceTimerRef = useRef<any>(null);
  const advanceTimerRef = useRef<any>(null);
  const clarificationAttemptRef = useRef(0);

  // Detect unfinished assessment saved in localStorage (protects against accidental refresh / Android OEM tab kill)
  const [savedRecoveryBackup, setSavedRecoveryBackup] = useState<ActiveSessionBackup | null>(() => {
    const backup = loadSessionBackup();
    if (
      backup &&
      Array.isArray(backup.records) &&
      backup.records.some((r) => r.answered) &&
      !backup.records.every((r) => r.answered)
    ) {
      return backup;
    }
    return null;
  });

  // Rule 3: Rotate clarification prompt phrasing so assistant never sounds robotic
  const getRotatedClarification = (l: AppLanguage, attempt: number) => {
    const en = [
      'Of course. Would you like me to repeat the question, explain it differently, or speak more slowly?',
      "I'm right here with you. Would you prefer me to explain the choices, or would you like to hear the question again?",
      'Take all the time you need. You can choose any option on the screen or ask me to repeat it whenever you are ready.',
    ];
    const hi = [
      'ज़रूर। क्या आप चाहते हैं कि मैं सवाल दोहराऊँ, इसे सरल शब्दों में समझाऊँ, या थोड़ा धीरे बोलूँ?',
      'मैं यहीं हूँ। क्या आप चाहेंगे कि मैं विकल्पों को और आसान शब्दों में समझाऊँ?',
      'कोई जल्दबाज़ी नहीं है। आप स्क्रीन पर दिया कोई भी विकल्प चुन सकते हैं या दोहराने को कह सकते हैं।',
    ];
    const as = [
      'নিশ্চয়। আপুনি বিচাৰে নেকি যে মই প্ৰশ্নটো পুনৰ কওঁ, সহজকৈ বুজাওঁ, নে অলপ লাহেকৈ কওঁ?',
      "মই আপোনাৰ লগত আছোঁ। বিকল্পবোৰ সহজকৈ বুজাই দিলে সহায় হ'ব নেকি?",
      "কোনো খৰখেদা নাই। আপুনি স্ক্ৰীণৰ যিকোনো এটা বিকল্প বাছি ল'ব পাৰে।",
    ];
    const list = l === 'hi' ? hi : l === 'as' ? as : en;
    return list[attempt % list.length];
  };

  const currentQuestion = activeInstrument.questions[currentQuestionIndex];

  // Subscribe to audio level and listening state updates from VoiceService
  useEffect(() => {
    const unsubAudio = VoiceService.onAudioLevel((level) => {
      setAudioLevel(level);
    });
    const unsubState = VoiceService.onListeningState((listening) => {
      setIsListening(listening);
      if (listening) {
        setMicStatus('listening');
      } else {
        setMicStatus((prev) => (prev === 'listening' ? 'ready' : prev));
      }
    });

    // Eagerly initialize audio & bind persistent global touch/pointer unlock for Xiaomi/OPPO/Vivo/Realme/Samsung/iOS
    VoiceService.bindGlobalAudioUnlock();
    VoiceService.initializeAudio();
    VoiceService.ensureVoicesLoaded(1500).catch(() => {});

    // Initialize mobile interruption handlers (call, screen lock, app switch)
    VoiceService.initMobileInterruptionHandlers();

    return () => {
      unsubAudio();
      unsubState();
    };
  }, []);

  // Mobile keyboard avoidance & view-change audio/mic cleanup
  useEffect(() => {
    const handleInputFocus = (e: FocusEvent) => {
      if (!VoiceService.isMobileDevice()) return;
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
        setTimeout(() => {
          try {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } catch {}
        }, 280);
      }
    };

    document.addEventListener('focusin', handleInputFocus);
    return () => {
      document.removeEventListener('focusin', handleInputFocus);
    };
  }, []);

  useEffect(() => {
    if (viewMode !== 'patient' || showPaymentPage) {
      VoiceService.cancel(false);
      VoiceService.stopListening();
      VoiceService.releaseMicrophoneResources();
      setIsSpeaking(false);
      setIsListening(false);
    }
  }, [viewMode, showPaymentPage]);

  // Resilient Mobile Interruption (Call / App Switch / Screen Lock) & Network Auto-Recovery Hook
  // Bound ONCE with refs so listeners never thrash on speech state changes and active tests resume cleanly
  useEffect(() => {
    let resumeTimer: any = null;

    const handleVisibilityChange = () => {
      const stage = journeyStageRef.current;
      const isInActiveTest = stage === 'depression_test';
      if (!isInActiveTest) return;

      if (document.visibilityState === 'hidden') {
        // Save local progress immediately before OS suspends tab
        if (recordsRef.current.length > 0) {
          persistActiveSession(
            recordsRef.current,
            currentQuestionIndexRef.current,
            activeInstrumentRef.current,
            patientProfile,
            stage
          );
        }
        if (isSpeakingRef.current || isListeningRef.current || VoiceService.isSpeaking()) {
          wasInterruptedByAppSwitchRef.current = true;
          wasSpeakingBeforeBackgroundRef.current = isSpeakingRef.current || VoiceService.isSpeaking();
          wasListeningBeforeBackgroundRef.current = isListeningRef.current;
          if (advanceTimerRef.current) {
            clearTimeout(advanceTimerRef.current);
            advanceTimerRef.current = null;
            activeTransitionRef.current = null;
            setConfirmingAdvanceOptionId(null);
          }
          if (readQuestionTimeoutRef.current) {
            clearTimeout(readQuestionTimeoutRef.current);
            readQuestionTimeoutRef.current = null;
          }
          VoiceService.pauseSequence();
          VoiceService.stopListening();
          setIsSpeaking(false);
          setIsListening(false);
          updateAssessmentVoiceState('PAUSED');
        }
      } else if (document.visibilityState === 'visible') {
        if (wasInterruptedByAppSwitchRef.current) {
          wasInterruptedByAppSwitchRef.current = false;
          const shouldResumeSpeech = wasSpeakingBeforeBackgroundRef.current;
          const shouldResumeMic = wasListeningBeforeBackgroundRef.current;
          wasSpeakingBeforeBackgroundRef.current = false;
          wasListeningBeforeBackgroundRef.current = false;

          setSupportiveNotice('Resumed assessment after interruption. Your progress is saved.');
          resumeTimer = setTimeout(() => {
            if (document.visibilityState !== 'visible') return;
            if (interactionModeRef.current !== 'voice') return;
            const currentStage = journeyStageRef.current;
            if (currentStage !== 'depression_test') return;

            if (shouldResumeSpeech && autoReadEnabledRef.current) {
              // Resume from the exact paused question/option point without replaying from the start
              if (VoiceService.isPausedSequence() && VoiceService.getLastInterruptionPoint()) {
                VoiceService.resumeSequence().catch(() => {});
              } else {
                readCurrentQuestion(
                  currentQuestionIndexRef.current,
                  activeInstrumentRef.current,
                  isSimplifiedActiveRef.current,
                  speechSpeedRef.current,
                  undefined,
                  null,
                  false,
                  true
                );
              }
            } else if (shouldResumeMic) {
              startListeningForResponse(lockedLangRef.current);
            }
          }, 450);
        }
      }
    };

    const handleOffline = () => {
      setSupportiveNotice('Connection temporarily lost. Your answers are safely saved on this device.');
    };

    const handleOnline = () => {
      setSupportiveNotice('Connection restored. Progress synced seamlessly.');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Subscribe to Live Voice events & bidirectional option detection
  useEffect(() => {
    const unsubLiveState = LiveVoiceService.onStateChange((st) => {
      setLiveConnectionState(st);
      if (st === 'speaking') {
        setIsSpeaking(true);
        setCurrentPhase('reading_question');
      } else if (st === 'listening') {
        setIsSpeaking(false);
        setIsListening(true);
        setCurrentPhase('listening');
      } else if (st === 'connected') {
        setIsListening(true);
      }
    });

    const unsubLiveAudio = LiveVoiceService.onAudioLevel((lvl) => {
      setAudioLevel(lvl);
    });

    const unsubLiveTranscript = LiveVoiceService.onTranscript((item) => {
      if (item.sender === 'user') {
        setLiveTranscript(item.text);
      }
    });

    const unsubOption = LiveVoiceService.onOptionDetected((optId, transcript) => {
      assignConfirmedOption(optId, transcript);
    });

    const unsubReading = LiveVoiceService.onReadingStateChange((isReading) => {
      setIsLiveReading(isReading);
      if (isReading) {
        setIsSpeaking(true);
        setCurrentPhase('reading_question');
      }
    });

    const unsubLiveLang = LiveVoiceService.onLanguageSwitch((newLang) => {
      handleLanguageChange(newLang);
    });

    return () => {
      unsubLiveState();
      unsubLiveAudio();
      unsubLiveTranscript();
      unsubOption();
      unsubReading();
      unsubLiveLang();
    };
  }, []);

  // Initialize or reset session
  const startNewSession = (
    instrumentToUse = activeInstrument,
    profile = patientProfile,
    shouldReadImmediately = true
  ) => {
    VoiceService.cancel();
    VoiceService.clearSilenceWatch();
    VoiceService.stopListening();

    const newSessionId = `sess_${Math.random().toString(36).substring(2, 9)}`;
    const initialRecords: QuestionScoreRecord[] = instrumentToUse.questions.map(
      (q) => ({
        question_id: q.question_id,
        question_name: q.question_name,
        category: q.category,
        selected_option: -1,
        score: 0,
        answered: false,
        confirmed_at: '',
      })
    );

    const existingBackup = loadSessionBackup();
    const hasExistingAnsweredBackup =
      existingBackup &&
      existingBackup.instrumentId === instrumentToUse.instrument_id &&
      existingBackup.records.some((r) => r.answered);

    let initialIndexToRead = 0;
    if (hasExistingAnsweredBackup && existingBackup) {
      setRecords(existingBackup.records);
      recordsRef.current = existingBackup.records;
      const targetIdx = Math.min(
        Math.max(0, existingBackup.currentQuestionIndex),
        instrumentToUse.questions.length - 1
      );
      setCurrentQuestionIndex(targetIdx);
      currentQuestionIndexRef.current = targetIdx;
      initialIndexToRead = targetIdx;
      setSupportiveNotice('Restored your previous test answers safely from local backup.');
    } else {
      setRecords(initialRecords);
      recordsRef.current = initialRecords;
      setCurrentQuestionIndex(0);
      currentQuestionIndexRef.current = 0;
      setSupportiveNotice(null);
    }

    setIsCompleted(false);
    setLiveTranscript('');
    setAmbiguityClarification(null);
    setIsSimplifiedActive(false);
    setCrisisSafetyActive(false);
    interruptedRef.current = false;
    setIsInterrupted(false);

    const newSession: SessionScoringObject = {
      session_id: newSessionId,
      instrument: instrumentToUse.instrument_name,
      instrument_version: instrumentToUse.version,
      started_at: new Date().toISOString(),
      patient: profile || undefined,
      questions: [],
      total_score: 0,
      subscale_scores: [],
      immediate_risk_detected: false,
      language: lang,
      speech_speed: speechSpeed,
    };
    setSession(newSession);

    // Only prompt speech if shouldReadImmediately is true, autoReadEnabled is active, interactionMode is voice, and strictly in an active test stage
    if (
      shouldReadImmediately &&
      autoReadEnabled &&
      interactionMode === 'voice' &&
      journeyStageRef.current !== 'depression_intro'
    ) {
      if (readQuestionTimeoutRef.current) {
        clearTimeout(readQuestionTimeoutRef.current);
      }
      readQuestionTimeoutRef.current = setTimeout(() => {
        readCurrentQuestion(initialIndexToRead, instrumentToUse, false);
      }, 400);
    }
  };

  const enterAdhdTestDirectly = (effectiveProfile: PatientProfile | null) => {
    isSubmittingAssessmentRef.current = false;
    setSavedRecoveryBackup(null);
    setShowPaymentPage(false);
    setHighlightPaymentUpload(false);
    VoiceService.cancel();
    if (voiceEngine === 'live') {
      LiveVoiceService.interruptSpeech();
    }
    setActiveInstrument(SNAP_IV_26_CONFIG);
    activeInstrumentRef.current = SNAP_IV_26_CONFIG;
    setCurrentQuestionIndex(0);
    currentQuestionIndexRef.current = 0;
    setJourneyStage('depression_test');
    journeyStageRef.current = 'depression_test';
    setIsSimplifiedActive(false);
    setAmbiguityClarification(null);
    setLiveTranscript('');
    setSupportiveNotice(null);

    // Initialize or restore 26 SNAP-IV items
    let existingDepRecords = depressionRecords;
    if (existingDepRecords.length !== SNAP_IV_26_CONFIG.questions.length) {
      existingDepRecords = SNAP_IV_26_CONFIG.questions.map((q) => ({
        question_id: q.question_id,
        question_name: q.question_name,
        category: q.category,
        selected_option: -1,
        score: 0,
        answered: false,
        confirmed_at: '',
      }));
      setDepressionRecords(existingDepRecords);
    }
    setRecords(existingDepRecords);
    recordsRef.current = existingDepRecords;

    // Immediately register started test in CRM as 'incomplete' (even if abandoned before Q1)
    const startedDepSnapshot = buildLiveSessionSnapshot(
      SNAP_IV_26_CONFIG,
      existingDepRecords,
      session,
      effectiveProfile
    );
    syncTestTakerInputToCrm({
      profile: effectiveProfile,
      depSession: startedDepSnapshot,
      depStatus: existingDepRecords.every((r) => r.answered) ? 'completed' : 'incomplete',
    });

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (readQuestionTimeoutRef.current) {
      clearTimeout(readQuestionTimeoutRef.current);
    }
    readQuestionTimeoutRef.current = setTimeout(() => {
      readCurrentQuestion(0, SNAP_IV_26_CONFIG, false);
    }, 350);
  };

  const handlePaymentComplete = (profile: PatientProfile) => {
    setPatientProfile(profile);
    setHasPaid(true);
    setHighlightPaymentUpload(false);
    setShowPaymentPage(false);

    // If the assessment was already completed before paying (payment after test was taken)
    if (isCompleted && session) {
      const updatedSession: SessionScoringObject = {
        ...session,
        patient: profile,
      };
      setSession(updatedSession);
      speakResults(updatedSession);

      // Synchronize completed assessment + patient profile into CRM
      syncTestTakerInputToCrm({
        profile,
        depSession: depressionSession || updatedSession,
      });
    } else if (introConsentGivenRef.current) {
      // User already gave Mandatory Consent on Page 1 (Intro) and completed Page 2 (Payment) -> start Question 1 directly
      syncTestTakerInputToCrm({ profile });
      enterAdhdTestDirectly(profile);
    } else {
      // Record intake/payment submission immediately in CRM and return to Intro page for Mandatory Consent
      syncTestTakerInputToCrm({ profile });
      setJourneyStage('depression_intro');
      startNewSession(activeInstrument, profile, false);
    }
  };

  const handleTakeTestFirst = () => {
    // Only allow visitors in the test section after verified UPI proof or authorized exempt admin login
    if (!canBypassPaymentForInstrument(activeInstrument.instrument_id) && !hasVerifiedUpiProof) {
      setHighlightPaymentUpload(true);
      setShowPaymentPage(true);
      return;
    }

    setShowPaymentPage(false);
    setHighlightPaymentUpload(false);
    if (introConsentGivenRef.current) {
      enterAdhdTestDirectly(patientProfile);
    } else {
      setJourneyStage('depression_intro');
      startNewSession(activeInstrument, patientProfile, false);
    }
  };

  useEffect(() => {
    const shouldAutoRead =
      !showPaymentPage &&
      journeyStage !== 'depression_intro';
    startNewSession(activeInstrument, patientProfile, shouldAutoRead);
    return () => {
      if (readQuestionTimeoutRef.current) {
        clearTimeout(readQuestionTimeoutRef.current);
        readQuestionTimeoutRef.current = null;
      }
      VoiceService.cancel();
      VoiceService.clearSilenceWatch();
      VoiceService.stopListening();
    };
  }, [activeInstrument]);

  /**
   * Sequentially read question and options using smooth VoiceService sequence with interruption tracking
   */
  const readCurrentQuestion = async (
    qIndex: number,
    instrumentToUse = activeInstrument,
    simplified = false,
    speedToUse?: VoiceSpeed,
    langToUse?: AppLanguage,
    resumePoint: AssessmentInterruptionPoint | null = null,
    readOnlyOptions = false,
    forceAudio = false
  ) => {
    if (qIndex >= instrumentToUse.questions.length) return;
    // Guard against reading questions when on introduction screens (unless explicitly forced)
    if (
      !forceAudio &&
      journeyStageRef.current === 'depression_intro'
    ) {
      return;
    }
    if (interactionMode === 'read_only' && !forceAudio) {
      setIsSpeaking(false);
      setIsListening(false);
      VoiceService.cancel();
      VoiceService.stopListening();
      updateAssessmentVoiceState('IDLE');
      setInteractionState('WAITING');
      return;
    }
    if (readQuestionTimeoutRef.current) {
      clearTimeout(readQuestionTimeoutRef.current);
      readQuestionTimeoutRef.current = null;
    }
    VoiceService.cancel(false);
    const question = instrumentToUse.questions[qIndex];
    const effectiveSpeed = speedToUse || speechSpeed;
    const effectiveLang = langToUse || lockedLangRef.current || lang;

    interruptedRef.current = false;
    setIsInterrupted(false);
    setIsSpeaking(true);
    setIsPaused(false);
    setCurrentReadingOptionId(undefined);
    setCurrentReadingOptionIndex(undefined);

    VoiceService.clearSilenceWatch();

    const startPhase = resumePoint ? resumePoint.phase : (readOnlyOptions ? 'option' : 'question');
    const startOptionIndex = resumePoint ? resumePoint.optionIndex : 0;

    updateAssessmentVoiceState(startPhase === 'question' ? 'READING_QUESTION' : 'READING_OPTIONS');
    setInteractionState('RESPONDING');

    // Mute microphone during active narration to guarantee clear, uninterrupted question and options playback
    VoiceService.stopListening();
    setIsListening(false);

    await VoiceService.readAssessmentSequence({
      question,
      questionNumber: qIndex + 1,
      lang: effectiveLang,
      speed: effectiveSpeed,
      simplified,
      startPhase,
      startOptionIndex,
      onPhaseChange: (phase) => {
        if (phase === 'reading_question') {
          updateAssessmentVoiceState('READING_QUESTION');
          setCurrentPhase('reading_question');
        } else if (phase === 'reading_options') {
          updateAssessmentVoiceState('READING_OPTIONS');
          setCurrentPhase('reading_options');
        } else if (phase === 'listening') {
          updateAssessmentVoiceState('LISTENING');
          setCurrentPhase('listening');
          setInteractionState('LISTENING');
          startListeningForResponse(effectiveLang);
        } else if (phase === 'paused') {
          updateAssessmentVoiceState('PAUSED');
          setIsPaused(true);
        } else if (phase === 'idle') {
          updateAssessmentVoiceState('IDLE');
          setIsSpeaking(false);
        }
      },
      onOptionHighlight: (optId, optIndex) => {
        setCurrentReadingOptionId(optId);
        setCurrentReadingOptionIndex(optIndex);
      },
      onInterrupted: (point) => {
        lastInterruptionRef.current = point;
        interruptedRef.current = true;
        setIsInterrupted(true);
        setIsSpeaking(false);
        setCurrentReadingOptionId(undefined);
        setCurrentReadingOptionIndex(undefined);
        updateAssessmentVoiceState('INTERRUPTED');
      },
    });

    setIsSpeaking(false);
    setCurrentReadingOptionId(undefined);
    setCurrentReadingOptionIndex(undefined);

    // If finished sequence without interruption, ensure speech recognition is active and listening
    if (!interruptedRef.current && !isPaused && interactionMode === 'voice') {
      if (!VoiceService.isListening()) {
        startListeningForResponse(effectiveLang);
      }
    }
  };

  /**
   * Stop audio completely
   */
  const handleStopAudio = () => {
    VoiceService.stopSequence();
    VoiceService.clearSilenceWatch();
    setIsSpeaking(false);
    setIsPaused(false);
    setCurrentReadingOptionId(undefined);
    setCurrentReadingOptionIndex(undefined);
    updateAssessmentVoiceState('IDLE');
    setInteractionState('WAITING');
  };

  /**
   * Handle user clicking Pause or interrupting reading
   */
  const handleInterruptAndPause = () => {
    VoiceService.cancel(true);
    const point = VoiceService.getLastInterruptionPoint();
    if (point) {
      lastInterruptionRef.current = point;
    }
    interruptedRef.current = true;
    setIsInterrupted(true);
    setIsSpeaking(false);
    setCurrentReadingOptionId(undefined);
    updateAssessmentVoiceState('WAITING_FOR_CONTINUATION_CONFIRMATION');
    VoiceService.clearSilenceWatch();
    VoiceService.speakContinuationPrompt(lockedLangRef.current || lang, speechSpeed);
    startListeningForResponse();
  };

  /**
   * Handle permission-based continuation confirmation ("Yes" or "No")
   */
  const handleContinuationConfirmation = async (resume: boolean) => {
    const activeLockedLang = lockedLangRef.current || lang;
    if (resume) {
      updateAssessmentVoiceState('READING_OPTIONS');
      setSupportiveNotice(
        activeLockedLang === 'hi'
          ? 'जारी रख रहे हैं।'
          : activeLockedLang === 'as'
          ? 'অব্যাহত ৰখা হৈছে।'
          : 'Continuing reading options.'
      );
      await VoiceService.speakConfirmationAffirmation(activeLockedLang, speechSpeed);
      await VoiceService.pause(250);

      const point = lastInterruptionRef.current;
      readCurrentQuestion(
        currentQuestionIndexRef.current,
        activeInstrumentRef.current,
        isSimplifiedActive,
        speechSpeed,
        activeLockedLang,
        point
      );
    } else {
      VoiceService.cancel(false);
      updateAssessmentVoiceState('PAUSED');
      setIsPaused(true);
      setSupportiveNotice(
        activeLockedLang === 'hi'
          ? 'पठन रोक दिया गया है। जब भी आप तैयार हों, उत्तर चुनें या दोबारा पढ़ने को कहें।'
          : activeLockedLang === 'as'
          ? 'পঢ়া বন্ধ কৰা হৈছে। আপুনি সাজু হ’লে উত্তৰ বাছি ল’ব পাৰে।'
          : 'Reading paused. You can choose an answer or ask to read again anytime.'
      );
      await VoiceService.speakPausedAcknowledgment(activeLockedLang, speechSpeed);
      VoiceService.clearSilenceWatch();
    }
  };

  /**
   * Resume reading options
   */
  const handleResumeReading = () => {
    handleContinuationConfirmation(true);
  };

  /**
   * Read options again from the beginning without repeating the question statement
   * Replays ALL answer options starting from Option 1 until the last available option
   */
  const handleReadOptionsAgain = () => {
    if (interactionMode === 'read_only') {
      handleInteractionModeChange('voice');
    }
    VoiceService.cancel(false);
    readCurrentQuestion(
      currentQuestionIndexRef.current,
      activeInstrumentRef.current,
      isSimplifiedActive,
      speechSpeed,
      lockedLangRef.current || lang,
      null,
      true,
      true
    );
  };

  /**
   * Repeat the last option read
   */
  const handleRepeatLastOption = () => {
    const inst = activeInstrumentRef.current;
    const q = inst.questions[currentQuestionIndexRef.current];
    const lastIdx = lastInterruptionRef.current
      ? lastInterruptionRef.current.optionIndex
      : (q ? Math.max(0, q.options.length - 1) : 0);

    VoiceService.cancel(false);
    readCurrentQuestion(
      currentQuestionIndexRef.current,
      inst,
      isSimplifiedActive,
      speechSpeed,
      lockedLangRef.current || lang,
      { phase: 'option', optionIndex: lastIdx, questionId: q?.question_id || '' },
      true,
      true
    );
  };

  /**
   * Universal handler for active voice prompts:
   * "Repeat That", "I didn't understand", "speak slower", "speak fast", pause, resume, break
   */
  const handleTriggerVoicePrompt = async (
    action: 'repeat' | 'simplify' | 'speak_slower' | 'speak_fast' | 'pause' | 'resume' | 'more_time' | 'break'
  ) => {
    VoiceService.cancel();
    VoiceService.clearSilenceWatch();
    const activeLang = lockedLangRef.current || lang;

    if (action === 'pause') {
      setIsPaused(true);
      setInteractionState('WAITING');
      const ack =
        activeLang === 'hi'
          ? 'मूल्यांकन रोक दिया गया है। आप जब भी तैयार हों, "आगे बढ़ें" कहें।'
          : activeLang === 'as'
          ? 'মূল্যাংকন স্থগিত কৰা হৈছে। যেতিয়া সাজু হ’ব ক’ব।'
          : "I've paused the assessment for you. Take your time, and say 'Let's continue' or click Resume when ready.";
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: speechSpeed, lang: activeLang });
      return;
    }

    if (action === 'resume') {
      setIsPaused(false);
      setInteractionState('RESUMING');
      const ack =
        activeLang === 'hi'
          ? 'बहुत अच्छा, चलिए जारी रखते हैं।'
          : activeLang === 'as'
          ? 'বৰ ভাল কথা, আহক আগবাঢ়োঁ।'
          : 'Wonderful, let us continue right where we left off.';
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: speechSpeed, lang: activeLang });
      await VoiceService.pause(300);
      readCurrentQuestion(
        currentQuestionIndexRef.current,
        activeInstrumentRef.current,
        isSimplifiedActive,
        speechSpeed,
        activeLang
      );
      return;
    }

    if (action === 'more_time') {
      setInteractionState('WAITING');
      const ack =
        activeLang === 'hi'
          ? 'बिल्कुल, आप जितना समय चाहें लें। मैं शांत रहकर प्रतीक्षा करूंगी।'
          : activeLang === 'as'
          ? 'নিশ্চয়, যিমান সময় লাগে লওক। মই ইয়াত শান্তভাৱে ৰৈছোঁ।'
          : "Take all the time you need. I'll wait quietly until you're ready.";
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: speechSpeed, lang: activeLang });
      VoiceService.extendSilenceWindowForPatient(activeLang, speechSpeed, (msg) => {
        setSupportiveNotice(msg);
      });
      return;
    }

    if (action === 'break') {
      setIsPaused(true);
      setInteractionState('WAITING');
      const ack =
        activeLang === 'hi'
          ? 'बिल्कुल, आप आराम से ब्रेक लें। आपके सारे उत्तर सुरक्षित हैं। जब तैयार हों, बताइएगा।'
          : activeLang === 'as'
          ? 'নিশ্চয়, বিশ্ৰাম লওক। আপোনাৰ সকলো উত্তৰ সুৰক্ষিত আছে। যেতিয়া সাজু হ’ব ক’ব।'
          : "Take a break whenever you need. Your answers and progress are completely safe. Whenever you're ready, we can continue right from here.";
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: speechSpeed, lang: activeLang });
      return;
    }

    if (action === 'speak_slower') {
      setSpeechSpeed('slow');
      if (voiceEngine === 'live') {
        LiveVoiceService.triggerVoiceCommand('speak_slower');
        return;
      }
      const ack =
        activeLang === 'hi'
          ? 'मैं आपके लिए थोड़ा धीरे बोलूंगी।'
          : activeLang === 'as'
          ? "মই আপোনাৰ বাবে অলপ লাহেকৈ ক'ম।"
          : 'I will speak a little slower for you.';
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: 'slow', lang: activeLang });
      await VoiceService.pause(300);
      readCurrentQuestion(
        currentQuestionIndexRef.current,
        activeInstrumentRef.current,
        isSimplifiedActive,
        'slow',
        activeLang
      );
      return;
    }

    if (action === 'speak_fast') {
      setSpeechSpeed('fast');
      if (voiceEngine === 'live') {
        LiveVoiceService.triggerVoiceCommand('speak_fast');
        return;
      }
      const ack =
        activeLang === 'hi'
          ? 'मैं थोड़ा तेज़ बोलूंगी।'
          : activeLang === 'as'
          ? "মই অলপ সোনকালে ক'ম।"
          : 'I will speak a little faster.';
      setSpeechSpeed('fast');
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: 'fast', lang: activeLang });
      await VoiceService.pause(300);
      readCurrentQuestion(
        currentQuestionIndexRef.current,
        activeInstrumentRef.current,
        isSimplifiedActive,
        'fast',
        activeLang
      );
      return;
    }

    if (action === 'repeat') {
      if (voiceEngine === 'live') {
        LiveVoiceService.triggerVoiceCommand('repeat');
        return;
      }
      const ack =
        activeLang === 'hi'
          ? 'ज़रूर, मैं आपके लिए सवाल फिर से दोहराती हूँ।'
          : activeLang === 'as'
          ? 'নিশ্চয়, মই প্ৰশ্নটো পুনৰ কৈছোঁ।'
          : 'Of course, let me repeat the question for you.';
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: speechSpeed, lang: activeLang });
      await VoiceService.pause(300);
      readCurrentQuestion(
        currentQuestionIndexRef.current,
        activeInstrumentRef.current,
        isSimplifiedActive,
        speechSpeed,
        activeLang
      );
      return;
    }

    if (action === 'simplify') {
      setIsSimplifiedActive(true);
      if (voiceEngine === 'live') {
        LiveVoiceService.triggerVoiceCommand('simplify');
        return;
      }
      const ack =
        activeLang === 'hi'
          ? 'कोई बात नहीं, मैं इसे और सरल शब्दों में समझाती हूँ।'
          : activeLang === 'as'
          ? 'একো চিন্তা নকৰিব, মই ইয়াক অধিক সহজকৈ বুজাই দিছোঁ।'
          : "That's completely okay. Let me say it more simply.";
      setSupportiveNotice(ack);
      await VoiceService.speak(ack, { speed: speechSpeed, lang: activeLang });
      await VoiceService.pause(300);
      readCurrentQuestion(
        currentQuestionIndexRef.current,
        activeInstrumentRef.current,
        true,
        speechSpeed,
        activeLang
      );
      return;
    }
  };

  // Keep latest utterance handler & ambiguity options in refs so asynchronous VoiceService callbacks never use stale React closures
  const handleUserUtteranceRef = useRef<(spokenText: string, alternatives?: string[]) => Promise<void>>(
    async () => {}
  );
  const ambiguityClarificationRef = useRef<{
    questionText: string;
    options: [number, number];
  } | null>(null);
  ambiguityClarificationRef.current = ambiguityClarification;
  const micStatusRef = useRef<MicrophoneStatus>(micStatus);
  micStatusRef.current = micStatus;

  /**
   * Start speech recognition for user's voice input with dual-engine fallback
   * (Browser Web Speech API + Server-Side Gemini Transcribe VAD) and fresh ref-backed callbacks
   */
  const startListeningForResponse = (langToUse?: AppLanguage) => {
    setMicNotice(null);
    const effectiveLang = langToUse || lockedLangRef.current || lang;

    // Clear any previous debounce and silence timers
    if (utteranceDebounceRef.current) {
      clearTimeout(utteranceDebounceRef.current);
      utteranceDebounceRef.current = null;
    }
    if (speechSilenceTimerRef.current) {
      clearTimeout(speechSilenceTimerRef.current);
      speechSilenceTimerRef.current = null;
    }
    if (noSpeechTimerRef.current) {
      clearTimeout(noSpeechTimerRef.current);
      noSpeechTimerRef.current = null;
    }

    if (!VoiceService.isVoiceInputSupported()) {
      let unsupportedMsg = 'Voice input is not supported in this browser. Please use Google Chrome or Microsoft Edge, or tap your answer choices on screen.';
      if (VoiceService.isIOS()) {
        unsupportedMsg = 'Voice input is not supported in this browser on iOS. Please open this assessment in Safari or Chrome, or tap your choices on screen.';
      } else if (VoiceService.isAndroid()) {
        unsupportedMsg = 'Voice input is not supported in this browser on Android. Please open this assessment in Google Chrome, or tap your choices on screen.';
      }
      setMicNotice(unsupportedMsg);
      setIsListening(false);
      setMicStatus('ready');
      return;
    }

    setMicStatus('listening');

    // Gentle silence prompt after 12 seconds ONLY if idle and not actively transcribing or transitioning
    noSpeechTimerRef.current = setTimeout(async () => {
      if (
        journeyStageRef.current === 'depression_test' &&
        VoiceService.isListening() &&
        micStatusRef.current !== 'processing' &&
        !activeTransitionRef.current &&
        !VoiceService.getAccumulatedTranscript()
      ) {
        setMicStatus('ready');
        const promptText =
          effectiveLang === 'hi'
            ? 'मैं सुन रही हूँ। कृपया अपना उत्तर बोलें, जैसे विकल्प 1, विकल्प 2, या बिल्कुल नहीं, या स्क्रीन पर चुनें।'
            : effectiveLang === 'as'
            ? 'মই শুনি আছোঁ। অনুগ্ৰহ কৰি আপোনাৰ উত্তৰটো কওক, যেনে বিকল্প ১ বা বিকল্প ২।'
            : 'I am listening. Say Option 1 to Option 4, or say Not at all, Just a little, Quite a bit, or Very much.';
        setSupportiveNotice(promptText);
        VoiceService.stopListening();
        setIsListening(false);
        await VoiceService.speak(promptText, { speed: speechSpeedRef.current, lang: effectiveLang });
        setLiveTranscript('');
        startListeningForResponse(effectiveLang);
      }
    }, 12000);

    const started = VoiceService.startListening(
      effectiveLang,
      (transcript, isFinal, alternatives) => {
        const trimmed = transcript.trim();
        if (!trimmed) return;

        // Speech detected! Cancel silence prompt timer
        if (noSpeechTimerRef.current) {
          clearTimeout(noSpeechTimerRef.current);
          noSpeechTimerRef.current = null;
        }

        // Display real-time recognized words immediately
        setLiveTranscript(trimmed);

        // Reset silence prompt watch immediately whenever user is speaking
        VoiceService.clearSilenceWatch();

        if (speechSilenceTimerRef.current) {
          clearTimeout(speechSilenceTimerRef.current);
          speechSilenceTimerRef.current = null;
        }

        const currQ = activeInstrumentRef.current.questions[currentQuestionIndexRef.current];
        if (!currQ) return;

        const candidateAlts = alternatives && alternatives.length > 0 ? alternatives : [trimmed];
        const activeLangNow = lockedLangRef.current || effectiveLang;
        const norm = AiNormalizer.normalizeResponseWithAlternatives(
          candidateAlts,
          currQ,
          activeLangNow,
          ambiguityClarificationRef.current?.options
        );

        // Accuracy gate: only treat as direct option match when confidence is clear (never low/partial)
        const hasDirectOptionMatch =
          norm.intent === 'option_selected' &&
          norm.selected_option !== null &&
          norm.confidence !== 'low';
        const hasHighConfidenceOptionMatch =
          hasDirectOptionMatch && norm.confidence === 'high';
        const hasExplicitCommand =
          norm.intent === 'read_options_again' ||
          norm.intent === 'repeat_question' ||
          norm.intent === 'repeat_last_option' ||
          norm.intent === 'simplify_question' ||
          norm.intent === 'pause_requested' ||
          norm.intent === 'resume_requested' ||
          norm.intent === 'more_time_requested' ||
          norm.intent === 'break_requested' ||
          norm.intent === 'speed_change' ||
          norm.intent === 'volume_change';

        // 1. If test taker stated an unambiguous answer option or explicit voice command:
        if (hasDirectOptionMatch || hasExplicitCommand) {
          if (utteranceDebounceRef.current) {
            clearTimeout(utteranceDebounceRef.current);
            utteranceDebounceRef.current = null;
          }
          if (isFinal) {
            setMicStatus('processing');
            handleUserUtteranceRef.current(trimmed, candidateAlts);
          } else if (hasHighConfidenceOptionMatch || hasExplicitCommand) {
            // Brief post-speech stabilization so partial interim speech resolves cleanly
            speechSilenceTimerRef.current = setTimeout(() => {
              setMicStatus('processing');
              handleUserUtteranceRef.current(trimmed, candidateAlts);
            }, 650);
          } else {
            speechSilenceTimerRef.current = setTimeout(() => {
              setMicStatus('processing');
              handleUserUtteranceRef.current(trimmed, candidateAlts);
            }, 1050);
          }
          return;
        }

        // 2. If response is incomplete or not yet recognized as an option:
        if (isFinal) {
          speechSilenceTimerRef.current = setTimeout(() => {
            setMicStatus('processing');
            handleUserUtteranceRef.current(trimmed, candidateAlts);
          }, 900);
        } else if (trimmed.length > 1) {
          speechSilenceTimerRef.current = setTimeout(() => {
            setMicStatus('processing');
            handleUserUtteranceRef.current(trimmed, candidateAlts);
          }, 1600);
        }
      },
      (error) => {
        console.warn('Speech recognition warning:', error);
        setMicNotice(error);
        setMicStatus('ready');
      },
      (status) => {
        if (status === 'transcribing') {
          if (noSpeechTimerRef.current) {
            clearTimeout(noSpeechTimerRef.current);
            noSpeechTimerRef.current = null;
          }
          setMicStatus('processing');
        } else if (status === 'listening') {
          setMicNotice(null);
          setMicStatus('listening');
          setIsListening(true);
        } else {
          setMicStatus('ready');
        }
      }
    );
    setIsListening(started);
    if (!started) {
      setMicStatus('ready');
    }
  };

  /**
   * Handle user interruption (Barge-in)
   * Rule 1 & 2: Immediate response, stop current spoken output, prioritize latest instruction,
   * preserve current question and confirmed answers.
   */
  const handleInterruptAndSpeak = () => {
    interruptedRef.current = true;
    setIsInterrupted(true);
    VoiceService.cancel(true);
    const pt = VoiceService.getLastInterruptionPoint();
    if (pt) {
      lastInterruptionRef.current = pt;
    }
    VoiceService.clearSilenceWatch();
    setIsSpeaking(false);
    setCurrentReadingOptionId(undefined);
    setInteractionState('LISTENING');
    if (voiceEngine === 'live') {
      LiveVoiceService.interruptSpeech();
    }
    startListeningForResponse();
  };

  /**
   * Central processor for natural spoken responses (always reads fresh active question via refs)
   */
  const handleUserUtterance = async (spokenText: string, alternatives?: string[]) => {
    const activeQuestion =
      activeInstrumentRef.current.questions[currentQuestionIndexRef.current];
    if (!activeQuestion) return;

    VoiceService.clearSilenceWatch();
    setIsProcessing(true);
    setInteractionState('PROCESSING');

    const activeLockedLang = lockedLangRef.current || lang;
    const currentAmbiguity = ambiguityClarificationRef.current?.options;
    const candidateAlts =
      alternatives && alternatives.length > 0 ? alternatives : [spokenText];
    const norm = AiNormalizer.normalizeResponseWithAlternatives(
      candidateAlts,
      activeQuestion,
      activeLockedLang,
      currentAmbiguity
    );

    setIsProcessing(false);

    // Flow A: If waiting for continuation confirmation after interruption ("Yes" / "No")
    if (assessmentVoiceStateRef.current === 'WAITING_FOR_CONTINUATION_CONFIRMATION') {
      const clean = spokenText.trim().toLowerCase();
      const isYes =
        /^(yes|yeah|yep|sure|continue|please|ok|okay|हाँ|जी हाँ|अवश्य|जारी|हय|হয়|হব|ঠিক আছে)$/i.test(clean) ||
        clean.includes('yes') ||
        clean.includes('continue') ||
        clean.includes('हाँ') ||
        clean.includes('जारी') ||
        clean.includes('হয়') ||
        clean.includes('অব্যাহত');

      const isNo =
        /^(no|nope|stop|don't|nah|नहीं|मत|रुको|रोको|নহয়|নকৰিব|ৰওক|না)$/i.test(clean) ||
        clean.includes('no') ||
        clean.includes('stop') ||
        clean.includes("don't") ||
        clean.includes('नहीं') ||
        clean.includes('নহয়');

      if (isYes) {
        handleContinuationConfirmation(true);
        return;
      }
      if (isNo) {
        handleContinuationConfirmation(false);
        return;
      }

      // If the patient gave a clear answer option, capture and save it directly
      if (norm.intent === 'option_selected' && norm.selected_option !== null && norm.confidence !== 'low') {
        setAmbiguityClarification(null);
        assignConfirmedOption(norm.selected_option, spokenText);
        return;
      }

      // If the patient requested a specific voice command:
      if (norm.intent === 'repeat_question') {
        handleTriggerVoicePrompt('repeat');
        return;
      }
      if (norm.intent === 'read_options_again') {
        handleReadOptionsAgain();
        return;
      }
      if (norm.intent === 'repeat_last_option') {
        handleRepeatLastOption();
        return;
      }

      // If unclear:
      VoiceService.stopListening();
      setIsListening(false);
      const clarText =
        activeLockedLang === 'hi'
          ? "कृपया जारी रखने के लिए 'हाँ' या रोकने के लिए 'नहीं' कहें।"
          : activeLockedLang === 'as'
          ? "অব্যাহত ৰাখিবলৈ 'হয়' বা বন্ধ কৰিবলৈ 'নহয়' কওক।"
          : "Please say 'Yes' to continue or 'No' to stop.";
      setSupportiveNotice(clarText);
      await VoiceService.speak(clarText, { speed: speechSpeed, lang: activeLockedLang });
      setLiveTranscript('');
      VoiceService.clearSilenceWatch();
      startListeningForResponse(activeLockedLang);
      return;
    }

    // Flow B: If patient spoke while the question or options were being actively read
    const wasReading =
      assessmentVoiceStateRef.current === 'READING_QUESTION' ||
      assessmentVoiceStateRef.current === 'READING_OPTIONS';

    if (wasReading) {
      VoiceService.cancel(true);
      const pt = VoiceService.getLastInterruptionPoint();
      if (pt) {
        lastInterruptionRef.current = pt;
      }
      setIsSpeaking(false);
      setCurrentReadingOptionId(undefined);
      updateAssessmentVoiceState('INTERRUPTED');

      // 1. Did the patient state a clear answer option? Capture and save directly!
      if (norm.intent === 'option_selected' && norm.selected_option !== null && norm.confidence !== 'low') {
        setAmbiguityClarification(null);
        assignConfirmedOption(norm.selected_option, spokenText);
        return;
      }

      // 2. Did the patient request an explicit command?
      if (norm.intent === 'read_options_again') {
        handleReadOptionsAgain();
        return;
      }
      if (norm.intent === 'repeat_last_option') {
        handleRepeatLastOption();
        return;
      }
      if (norm.intent === 'repeat_question') {
        readCurrentQuestion(currentQuestionIndexRef.current, activeInstrumentRef.current, false);
        return;
      }
      if (norm.intent === 'simplify_question') {
        setIsSimplifiedActive(true);
        readCurrentQuestion(currentQuestionIndexRef.current, activeInstrumentRef.current, true);
        return;
      }
      if (norm.intent === 'speed_change' && norm.speed_target) {
        handleTriggerVoicePrompt(norm.speed_target === 'slow' ? 'speak_slower' : 'speak_fast');
        return;
      }
      if (norm.intent === 'pause_requested' || norm.intent === 'break_requested' || norm.intent === 'more_time_requested') {
        handleContinuationConfirmation(false);
        return;
      }
      if (norm.intent === 'resume_requested') {
        handleContinuationConfirmation(true);
        return;
      }

      // 3. Otherwise: patient interrupted without an answer or specific command.
      // Ask for explicit permission before resuming!
      VoiceService.stopListening();
      setIsListening(false);
      updateAssessmentVoiceState('WAITING_FOR_CONTINUATION_CONFIRMATION');
      const continuationPrompt =
        activeLockedLang === 'hi'
          ? "क्या आप चाहते हैं कि मैं सवाल और विकल्प पढ़ना जारी रखूँ? कृपया 'हाँ' या 'नहीं' कहें।"
          : activeLockedLang === 'as'
          ? "আপুনি বিচাৰে নেকি যে মই প্ৰশ্ন আৰু বিকল্পবোৰ পঢ়ি যাওঁ? অনুগ্ৰহ কৰি 'হয়' বা 'নহয়' কওক।"
          : "Would you like me to continue reading the question and answer options? Please say 'Yes' or 'No'.";
      setSupportiveNotice(continuationPrompt);
      await VoiceService.speak(continuationPrompt, { speed: speechSpeed, lang: activeLockedLang });
      setLiveTranscript('');
      VoiceService.clearSilenceWatch();
      startListeningForResponse(activeLockedLang);
      return;
    }

    // 0. Explicit Patient Language Switch Request (Language Lock Rules 2, 4)
    if (norm.intent === 'language_change' && norm.target_language) {
      handleLanguageChange(norm.target_language);
      if (norm.supportive_ack) {
        setSupportiveNotice(norm.supportive_ack);
      }
      return;
    }

    // 0. Read options again
    if (norm.intent === 'read_options_again') {
      handleReadOptionsAgain();
      return;
    }

    // 0. Repeat last option
    if (norm.intent === 'repeat_last_option') {
      handleRepeatLastOption();
      return;
    }

    // 0b. Speak Louder Command
    if (norm.intent === 'volume_change') {
      const ack =
        norm.supportive_ack ||
        (lang === 'hi'
          ? 'मैं थोड़ा और तेज़ आवाज़ में बोलूँगी।'
          : lang === 'as'
          ? "মই অলপ জোৰেৰে ক'ম।"
          : 'I will speak a little louder for you.');
      setSupportiveNotice(ack);
      setInteractionState('RESPONDING');
      await VoiceService.speak(ack, {
        speed: speechSpeed,
        lang,
        volume: 1.0,
      });
      setInteractionState('LISTENING');
      startListeningForResponse();
      return;
    }

    // 0c. Stop / Pause / Wait a Moment Command
    if (norm.intent === 'pause_requested') {
      handleTriggerVoicePrompt('pause');
      return;
    }

    // 0d. Resume / Let's Continue Command
    if (norm.intent === 'resume_requested') {
      handleTriggerVoicePrompt('resume');
      return;
    }

    // 0e. More Time Requested ("Give me time", "Wait a moment", etc.)
    if (norm.intent === 'more_time_requested') {
      handleTriggerVoicePrompt('more_time');
      return;
    }

    // 0f. Break Requested
    if (norm.intent === 'break_requested') {
      handleTriggerVoicePrompt('break');
      return;
    }

    // 0g. Skip Question Command
    if (norm.intent === 'skip_requested') {
      const skipAck =
        norm.supportive_ack ||
        (activeLockedLang === 'hi'
          ? 'इस सवाल को छोड़कर आगे बढ़ रहे हैं।'
          : activeLockedLang === 'as'
          ? 'এই প্ৰশ্নটো এৰি আমি পিছৰটোলৈ গৈছোঁ।'
          : 'Skipping this question and moving ahead.');
      setSupportiveNotice(skipAck);
      setInteractionState('RESPONDING');
      await VoiceService.speak(skipAck, { speed: speechSpeed, lang: activeLockedLang });

      const qIdx = currentQuestionIndexRef.current;
      const inst = activeInstrumentRef.current;
      if (qIdx < inst.questions.length - 1) {
        const nextIndex = qIdx + 1;
        currentQuestionIndexRef.current = nextIndex;
        setCurrentQuestionIndex(nextIndex);
        setIsSimplifiedActive(false);
        setAmbiguityClarification(null);
        setLiveTranscript('');
        readCurrentQuestion(nextIndex, inst, false, speechSpeed, activeLockedLang);
      }
      return;
    }

    // 0h. Incomplete or Ambiguous Instruction: Rule 3 (Ask at most one clarification using rotated phrasing)
    if (norm.intent === 'incomplete_instruction') {
      VoiceService.stopListening();
      setIsListening(false);
      setInteractionState('CLARIFYING');
      clarificationAttemptRef.current += 1;
      const clarText = getRotatedClarification(
        activeLockedLang,
        clarificationAttemptRef.current
      );
      setSupportiveNotice(clarText);
      await VoiceService.speak(clarText, { speed: speechSpeed, lang: activeLockedLang });
      setLiveTranscript('');
      VoiceService.clearSilenceWatch();
      setInteractionState('LISTENING');
      startListeningForResponse(activeLockedLang);
      return;
    }

    // 1. Voice Speed Commands: "speak slower" / "speak fast"
    if (norm.intent === 'speed_change' && norm.speed_target) {
      handleTriggerVoicePrompt(
        norm.speed_target === 'slow' ? 'speak_slower' : 'speak_fast'
      );
      return;
    }

    // 2. Repeat Command: "Repeat That" / "Repeat"
    if (norm.intent === 'repeat_question') {
      handleTriggerVoicePrompt('repeat');
      return;
    }

    // 3. Simplify / "I didn't understand" Command
    if (norm.intent === 'simplify_question') {
      handleTriggerVoicePrompt('simplify');
      return;
    }

    // 3b. Next Question / Continue Command
    if (norm.intent === 'next_question') {
      const qIdx = currentQuestionIndexRef.current;
      const inst = activeInstrumentRef.current;
      if (qIdx < inst.questions.length - 1) {
        const nextIndex = qIdx + 1;
        currentQuestionIndexRef.current = nextIndex;
        setCurrentQuestionIndex(nextIndex);
        setIsSimplifiedActive(false);
        setAmbiguityClarification(null);
        setLiveTranscript('');
        setSupportiveNotice('Moving to next question...');
        readCurrentQuestion(nextIndex, inst, false);
      }
      return;
    }

    // 4. Repeat Result Command
    if (norm.intent === 'repeat_result' && isCompleted) {
      speakResults();
      return;
    }

    // 5. Emotional Statement
    if (norm.intent === 'emotional_statement' && norm.supportive_ack) {
      setSupportiveNotice(norm.supportive_ack);
      await VoiceService.speak(norm.supportive_ack, {
        speed: speechSpeed,
        lang: activeLockedLang,
      });
      // Continue listening after gentle response
      startListeningForResponse(activeLockedLang);
      return;
    }

    // 6. Acute Crisis Detection
    if (norm.intent === 'crisis_immediate_risk') {
      setCrisisSafetyActive(true);
      if (norm.supportive_ack) {
        setSupportiveNotice(norm.supportive_ack);
        await VoiceService.speak(norm.supportive_ack, {
          speed: 'slow',
          lang: activeLockedLang,
        });
      }
      // If safety question, also record the response
      if (activeQuestion.is_crisis_check) {
        assignConfirmedOption(5, spokenText);
      }
      return;
    }

    // 7. Ambiguous Response: DO NOT assign score!
    if (norm.intent === 'ambiguous' && norm.clarification_question) {
      VoiceService.stopListening();
      setIsListening(false);
      setAmbiguityClarification({
        questionText: norm.clarification_question,
        options: [3, 4], // default clarification pair if not specifically parsed
      });
      setSupportiveNotice(norm.clarification_question);
      setInteractionState('RESPONDING');
      await VoiceService.speak(norm.clarification_question, {
        speed: speechSpeed,
        lang: activeLockedLang,
      });

      // Clear previous voice transcript only after the app has finished speaking its clarification request
      setLiveTranscript('');
      VoiceService.clearSilenceWatch();
      if (speechSilenceTimerRef.current) {
        clearTimeout(speechSilenceTimerRef.current);
        speechSilenceTimerRef.current = null;
      }
      if (utteranceDebounceRef.current) {
        clearTimeout(utteranceDebounceRef.current);
        utteranceDebounceRef.current = null;
      }
      setInteractionState('LISTENING');
      startListeningForResponse(activeLockedLang);
      return;
    }

    // 8. Direct Spoken Option Selected: Capture and save immediately without extra confirmation
    if (norm.intent === 'option_selected' && norm.selected_option !== null && norm.confidence !== 'low') {
      setAmbiguityClarification(null);
      assignConfirmedOption(norm.selected_option, spokenText);
      return;
    }

    // 9. Unrecognized or low-confidence response: keep current question open, prompt gently, and listen again
    if (norm.intent === 'unrecognized' || (norm.intent === 'option_selected' && norm.confidence === 'low')) {
      // Ensure previous microphone session is completely stopped before speaking
      VoiceService.stopListening();
      setIsListening(false);

      const guidance =
        activeLockedLang === 'hi'
          ? 'मुझे आपका उत्तर स्पष्ट नहीं हुआ। कृपया अपना विकल्प नंबर दोहराएं, जैसे विकल्प 2 या दो।'
          : activeLockedLang === 'as'
          ? 'মই আপোনাৰ উত্তৰটো স্পষ্টকৈ বুজি নাপালোঁ। অনুগ্ৰহ কৰি বিকল্প নম্বৰটো কওক, যেনে বিকল্প ২ বা দুই।'
          : "I didn't quite catch that. Could you please repeat your option number, such as Option 2 or Two?";

      setSupportiveNotice(guidance);
      setInteractionState('RESPONDING');

      // Speak clarification request with microphone force-muted
      await VoiceService.speak(guidance, {
        speed: speechSpeed,
        lang: activeLockedLang,
      });

      // Clear previous voice transcript ONLY AFTER the app has finished speaking its clarification request
      setLiveTranscript('');

      // Reset voice recognition and make the microphone ready to listen again hands-free (zero duplicate sessions)
      VoiceService.clearSilenceWatch();
      if (speechSilenceTimerRef.current) {
        clearTimeout(speechSilenceTimerRef.current);
        speechSilenceTimerRef.current = null;
      }
      if (utteranceDebounceRef.current) {
        clearTimeout(utteranceDebounceRef.current);
        utteranceDebounceRef.current = null;
      }
      setInteractionState('LISTENING');
      startListeningForResponse(activeLockedLang);
      return;
    }
  };
  handleUserUtteranceRef.current = handleUserUtterance;

  /**
   * Unified Direct Answer Capture & Deterministic Scoring Assignment
   * Used by both Voice Mode (standard & Live Voice) and Manual Selection.
   * - Immediately registers & saves the matched/selected option (no per-question confirmation).
   * - Ignores duplicate rapid triggers for the same option on the same question.
   * - Allows changing to a different option during the ~600ms smooth transition window, saving only the latest selection.
   * - Ensures no unanswered question is skipped on final auto-completion.
   */
  const assignConfirmedOption = async (optionId: number, transcriptUsed = '') => {
    const qIdx = currentQuestionIndexRef.current;
    const inst = activeInstrumentRef.current;
    const currentQ = inst.questions[qIdx];
    if (!currentQ) return;

    // Duplicate & change-before-advance guard:
    // - Same option on same question while transitioning -> ignore duplicate
    // - Different option on same question while transitioning -> replace cleanly & reset smooth 600ms timer
    const existingTransition = activeTransitionRef.current;
    if (existingTransition && existingTransition.questionIndex === qIdx) {
      if (existingTransition.optionId === optionId) {
        return;
      }
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
    }

    const transitionGeneration = (existingTransition?.generation || 0) + 1;
    activeTransitionRef.current = {
      questionIndex: qIdx,
      optionId,
      generation: transitionGeneration,
    };

    setAmbiguityClarification(null);
    setMicStatus('ready');

    if (noSpeechTimerRef.current) {
      clearTimeout(noSpeechTimerRef.current);
      noSpeechTimerRef.current = null;
    }
    if (speechSilenceTimerRef.current) {
      clearTimeout(speechSilenceTimerRef.current);
      speechSilenceTimerRef.current = null;
    }
    if (utteranceDebounceRef.current) {
      clearTimeout(utteranceDebounceRef.current);
      utteranceDebounceRef.current = null;
    }

    VoiceService.clearSilenceWatch();
    VoiceService.stopListening();
    setIsListening(false);
    VoiceService.cancel(false);

    // Subtle audio chime only in Voice Mode (no spoken confirmation sentence)
    if (interactionModeRef.current !== 'read_only') {
      VoiceService.playSuccessChime();
    }

    // 1. DETERMINISTIC ENGINE LOOKUP
    const { score, option } = DeterministicScoringEngine.mapOptionToScore(
      currentQ,
      optionId
    );

    // 2. Check if this is an acute crisis option (e.g. Option 5 on Q03)
    if (currentQ.is_crisis_check && score >= 3) {
      setCrisisSafetyActive(true);
    }

    // 3. Store single active record for this question (overwrites in place, zero duplicates)
    const updatedRecord: QuestionScoreRecord = {
      question_id: currentQ.question_id,
      question_name: currentQ.question_name,
      category: currentQ.category,
      selected_option: optionId,
      score: score, // STRICT CONFIGURED SCORE
      answered: true,
      confirmed_at: new Date().toISOString(),
      transcript: transcriptUsed,
    };

    const newRecords = [...recordsRef.current];
    newRecords[qIdx] = updatedRecord;
    setRecords(newRecords);
    recordsRef.current = newRecords;

    // Persist session locally to protect against mobile connection drops, phone calls, or app reloads
    persistActiveSession(newRecords, qIdx, inst, patientProfile, journeyStageRef.current);

    // Record EVERY individual question answer into the CRM immediately without exceptions
    const isAllAnsweredNow = newRecords.every((r) => r.answered);
    const liveStatus: 'completed' | 'incomplete' = isAllAnsweredNow ? 'completed' : 'incomplete';
    const liveSnapshot = buildLiveSessionSnapshot(inst, newRecords, session, patientProfile);
    setDepressionRecords(newRecords);
    syncTestTakerInputToCrm({
      depSession: liveSnapshot,
      depStatus: liveStatus,
    });

    // 4. Visual capture highlight (~600ms smooth transition)
    const optIdx = currentQ.options.findIndex((o) => o.option_id === optionId);
    const optionNumber = optIdx >= 0 ? optIdx + 1 : optionId;
    setConfirmingAdvanceOptionId(optionId);
    const capturedText = transcriptUsed ? `"${transcriptUsed}"` : `Option ${optionNumber}`;
    setLiveTranscript(capturedText);
    const activeLockedLang = lockedLangRef.current || lang;
    const savedNotice =
      activeLockedLang === 'hi'
        ? `✓ विकल्प ${optionNumber} सहेजा गया। अगले सवाल पर जा रहे हैं...`
        : activeLockedLang === 'as'
        ? `✓ বিকল্প ${optionNumber} সংৰক্ষণ কৰা হ’ল। পৰৱৰ্তী প্ৰশ্নলৈ গৈছোঁ...`
        : `✓ Option ${optionNumber} saved${option?.spoken_option ? ` (${option.spoken_option})` : ''}. Moving to next question...`;
    setSupportiveNotice(savedNotice);
    updateAssessmentVoiceState('PROCESSING_ANSWER');

    // 5. Smooth 600ms transition to next question or automatic completion
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
    }

    advanceTimerRef.current = setTimeout(() => {
      // Guard against stale transition if superseded by another click or navigation
      if (
        !activeTransitionRef.current ||
        activeTransitionRef.current.generation !== transitionGeneration
      ) {
        return;
      }
      activeTransitionRef.current = null;
      advanceTimerRef.current = null;
      setConfirmingAdvanceOptionId(null);

      const latestRecords = recordsRef.current;
      const isLast = qIdx >= inst.questions.length - 1;

      const navigateToQuestion = (targetIdx: number, noticeMsg: string | null) => {
        currentQuestionIndexRef.current = targetIdx;
        setCurrentQuestionIndex(targetIdx);
        setIsSimplifiedActive(false);
        setAmbiguityClarification(null);
        setLiveTranscript('');
        setSupportiveNotice(noticeMsg);

        if (voiceEngine === 'live') {
          LiveVoiceService.interruptSpeech();
          if (autoReadEnabledRef.current && interactionModeRef.current === 'voice') {
            readCurrentQuestion(targetIdx, inst, false);
          } else if (interactionModeRef.current === 'voice') {
            startListeningForResponse();
          } else {
            VoiceService.cancel(false);
            setIsSpeaking(false);
            updateAssessmentVoiceState('IDLE');
          }
        } else {
          VoiceService.cancel(false);
          if (autoReadEnabledRef.current && interactionModeRef.current === 'voice') {
            readCurrentQuestion(targetIdx, inst, false);
          } else if (interactionModeRef.current === 'voice') {
            startListeningForResponse();
          } else {
            setIsSpeaking(false);
            updateAssessmentVoiceState('IDLE');
          }
        }
      };

      if (!isLast) {
        navigateToQuestion(qIdx + 1, null);
      } else {
        // Integrity guard: never skip unanswered earlier questions before auto-completing
        const firstUnansweredIdx = latestRecords.findIndex((r) => !r.answered);
        if (firstUnansweredIdx !== -1) {
          const unansweredPrompt =
            activeLockedLang === 'hi'
              ? `समाप्त करने से पहले कृपया सवाल ${firstUnansweredIdx + 1} का उत्तर दें।`
              : activeLockedLang === 'as'
              ? `সম্পূৰ্ণ কৰাৰ আগতে অনুগ্ৰহ কৰি প্ৰশ্ন ${firstUnansweredIdx + 1}-ৰ উত্তৰ দিয়ক।`
              : `Please answer Question ${firstUnansweredIdx + 1} before completing the assessment.`;
          navigateToQuestion(firstUnansweredIdx, unansweredPrompt);
        } else {
          // COMPLETE ASSESSMENT & CALCULATE DETERMINISTIC TOTAL AUTOMATICALLY
          completeAssessment(latestRecords);
        }
      }
    }, 600);
  };

  /**
   * Navigate backwards to review or edit previous question (with double-tap debounce)
   */
  const handlePreviousQuestion = () => {
    if (isNavigatingQuestionRef.current) return;
    isNavigatingQuestionRef.current = true;
    setTimeout(() => {
      isNavigatingQuestionRef.current = false;
    }, 200);

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    activeTransitionRef.current = null;
    setConfirmingAdvanceOptionId(null);

    if (currentQuestionIndex > 0) {
      const prevIndex = currentQuestionIndex - 1;
      currentQuestionIndexRef.current = prevIndex;
      setCurrentQuestionIndex(prevIndex);
      setIsSimplifiedActive(false);
      setAmbiguityClarification(null);
      setLiveTranscript('');
      VoiceService.cancel(false);
      if (voiceEngine === 'live') {
        LiveVoiceService.interruptSpeech();
      }
      if (autoReadEnabled && interactionMode === 'voice') {
        setTimeout(() => {
          readCurrentQuestion(prevIndex, activeInstrument, false);
        }, 100);
      } else if (interactionMode === 'voice') {
        startListeningForResponse();
      } else {
        setIsSpeaking(false);
        updateAssessmentVoiceState('IDLE');
      }
    }
  };

  /**
   * Navigate forward to next question or complete assessment (with double-tap debounce)
   */
  const handleNextQuestion = () => {
    if (isNavigatingQuestionRef.current) return;
    isNavigatingQuestionRef.current = true;
    setTimeout(() => {
      isNavigatingQuestionRef.current = false;
    }, 200);

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    activeTransitionRef.current = null;
    setConfirmingAdvanceOptionId(null);

    if (currentQuestionIndex < activeInstrument.questions.length - 1) {
      const nextIndex = currentQuestionIndex + 1;
      currentQuestionIndexRef.current = nextIndex;
      setCurrentQuestionIndex(nextIndex);
      setIsSimplifiedActive(false);
      setAmbiguityClarification(null);
      setLiveTranscript('');
      VoiceService.cancel(false);
      if (voiceEngine === 'live') {
        LiveVoiceService.interruptSpeech();
      }
      if (autoReadEnabled && interactionMode === 'voice') {
        setTimeout(() => {
          readCurrentQuestion(nextIndex, activeInstrument, false);
        }, 100);
      } else if (interactionMode === 'voice') {
        startListeningForResponse();
      } else {
        setIsSpeaking(false);
        updateAssessmentVoiceState('IDLE');
      }
    } else if (records.every((r) => r.answered)) {
      completeAssessment(records);
    }
  };

  /**
   * Jump directly to any question by index (with double-tap debounce)
   */
  const handleJumpToQuestion = (index: number) => {
    if (isNavigatingQuestionRef.current) return;
    isNavigatingQuestionRef.current = true;
    setTimeout(() => {
      isNavigatingQuestionRef.current = false;
    }, 200);

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    activeTransitionRef.current = null;
    setConfirmingAdvanceOptionId(null);

    if (
      index >= 0 &&
      index < activeInstrument.questions.length &&
      index !== currentQuestionIndex
    ) {
      currentQuestionIndexRef.current = index;
      setCurrentQuestionIndex(index);
      setIsSimplifiedActive(false);
      setAmbiguityClarification(null);
      setLiveTranscript('');
      VoiceService.cancel(false);
      if (voiceEngine === 'live') {
        LiveVoiceService.interruptSpeech();
      }
      if (autoReadEnabled && interactionMode === 'voice') {
        setTimeout(() => {
          readCurrentQuestion(index, activeInstrument, false);
        }, 100);
      } else if (interactionMode === 'voice') {
        startListeningForResponse();
      } else {
        setIsSpeaking(false);
        updateAssessmentVoiceState('IDLE');
      }
    }
  };

  /**
   * Compute final totals, subscales, and interpretation strictly through deterministic engine
   * Guarded against double-click / duplicate submissions
   */
  const completeAssessment = (finalRecords: QuestionScoreRecord[]) => {
    if (isSubmittingAssessmentRef.current) return;
    isSubmittingAssessmentRef.current = true;
    setTimeout(() => {
      isSubmittingAssessmentRef.current = false;
    }, 2000);

    VoiceService.stopListening();
    VoiceService.releaseMicrophoneResources();

    const totalScore = DeterministicScoringEngine.calculateTotalScore(finalRecords);
    const subscaleScores = DeterministicScoringEngine.calculateSubscales(
      finalRecords,
      activeInstrument.subscales
    );
    const interpretation = DeterministicScoringEngine.determineInterpretation(
      activeInstrument,
      totalScore,
      subscaleScores
    );

    const completedSession: SessionScoringObject = {
      session_id: session?.session_id || `${activeInstrument.instrument_id}_${Date.now()}`,
      instrument: activeInstrument.instrument_name,
      instrument_version: activeInstrument.version,
      started_at: session?.started_at || new Date().toISOString(),
      completed_at: new Date().toISOString(),
      questions: finalRecords.map((r) => ({
        question_id: r.question_id,
        question_name: r.question_name,
        selected_option: r.selected_option,
        score: r.score,
        answered: r.answered,
      })),
      total_score: totalScore,
      subscale_scores: subscaleScores,
      interpretation,
      immediate_risk_detected: crisisSafetyActive,
      language: lang,
      speech_speed: speechSpeed,
      patient: patientProfile || undefined,
    };

    // Assessment Completed -> Display completion screen with View Scores button
    setDepressionSession(completedSession);
    setDepressionRecords(finalRecords);
    setSession(completedSession);
    setIsCompleted(true);
    setJourneyStage('depression_results');

    // Record completed assessment in CRM
    syncTestTakerInputToCrm({
      profile: patientProfile,
      depSession: completedSession,
      depStatus: 'completed',
      languageOverride: lang,
    });

    VoiceService.cancel();
    if (voiceEngine === 'live') {
      LiveVoiceService.interruptSpeech();
    }
    speakResults(completedSession, lang);

    // Assessment is successfully complete; clear temporary active session backup
    clearSessionBackup();
  };

  const handleResumeSavedSession = () => {
    if (!savedRecoveryBackup) return;
    const inst =
      AVAILABLE_INSTRUMENTS.find((i) => i.instrument_id === savedRecoveryBackup.instrumentId) ||
      SNAP_IV_26_CONFIG;
    const targetStage: AssessmentJourneyStage = 'depression_test';
    const safeIdx = Math.min(
      Math.max(0, savedRecoveryBackup.currentQuestionIndex),
      inst.questions.length - 1
    );

    VoiceService.cancel(false);
    VoiceService.unlockMobileAudio();
    if (savedRecoveryBackup.patientProfile && !patientProfile) {
      setPatientProfile(savedRecoveryBackup.patientProfile);
    }
    setActiveInstrument(inst);
    activeInstrumentRef.current = inst;
    setRecords(savedRecoveryBackup.records);
    recordsRef.current = savedRecoveryBackup.records;
    setDepressionRecords(savedRecoveryBackup.records);
    setCurrentQuestionIndex(safeIdx);
    currentQuestionIndexRef.current = safeIdx;
    setJourneyStage(targetStage);
    journeyStageRef.current = targetStage;
    setSavedRecoveryBackup(null);
    setSupportiveNotice('Restored your saved assessment progress safely.');

    if (readQuestionTimeoutRef.current) {
      clearTimeout(readQuestionTimeoutRef.current);
    }
    readQuestionTimeoutRef.current = setTimeout(() => {
      if (interactionMode === 'voice' && autoReadEnabled) {
        readCurrentQuestion(safeIdx, inst, false);
      } else if (interactionMode === 'voice') {
        startListeningForResponse();
      }
    }, 300);
  };

  const handleDismissSavedSession = () => {
    clearSessionBackup();
    setSavedRecoveryBackup(null);
  };

  /**
   * Handle clicking the primary button on the Intro screen (after Mandatory Consent is toggled ON):
   * - Non-exempt unpaid users proceed to Page 2 (Payment Page) to register, pay & upload payment screenshot.
   * - Payment-exempt admins or users with verified payment proof enter Question 1 directly.
   */
  const handleStartDepressionTest = async () => {
    if (isStartingTestRef.current) return;
    isStartingTestRef.current = true;
    try {
      setIntroConsentGiven(true);
      introConsentGivenRef.current = true;
      let effectiveProfile = patientProfile;

      if (isPaymentExemptAdmin) {
        // Server-side authoritative verification before granting payment bypass
        const access = await verifyAssessmentAccess();
        if (!access.paymentExempt) {
          setHighlightPaymentUpload(false);
          setShowPaymentPage(true);
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
          return;
        }
        if (!effectiveProfile || effectiveProfile.paymentStatus !== 'paid') {
          effectiveProfile = {
            fullName: access.isSuperAdmin || isSuperAdmin ? 'Thrive&Flourish Super Admin' : 'Thrive&Flourish Admin',
            patientEmail: access.email || currentUser?.email || '',
            whatsappCountryCode: '+91',
            whatsappNumber: 'Admin Account',
            paymentStatus: 'admin_exempt',
            paymentExemptionReason:
              access.exemptionReason || (access.isSuperAdmin || isSuperAdmin ? 'Super Admin Account' : 'Approved Admin Account'),
          };
          setPatientProfile(effectiveProfile);
        }
      } else if (!hasVerifiedUpiProof) {
        // Navigate to Page 2 (Payment Page) so the user can register, pay, and upload payment screenshot
        setHighlightPaymentUpload(false);
        setShowPaymentPage(true);
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }

      enterAdhdTestDirectly(effectiveProfile);
    } finally {
      setTimeout(() => {
        isStartingTestRef.current = false;
      }, 600);
    }
  };

  /**
   * Reset all assessments and start fresh journey
   */
  const handleStartFreshJourney = () => {
    if (readQuestionTimeoutRef.current) {
      clearTimeout(readQuestionTimeoutRef.current);
      readQuestionTimeoutRef.current = null;
    }
    VoiceService.cancel();
    if (voiceEngine === 'live') {
      LiveVoiceService.interruptSpeech();
    }
    activeCrmIndividualIdRef.current = undefined;
    try {
      sessionStorage.removeItem('active_crm_individual_id');
    } catch {}
    setDepressionSession(null);
    setDepressionRecords([]);
    setIntroConsentGiven(false);
    introConsentGivenRef.current = false;
    setIsCompleted(false);
    setJourneyStage('depression_intro');
    journeyStageRef.current = 'depression_intro';
    setActiveInstrument(SNAP_IV_26_CONFIG);
    activeInstrumentRef.current = SNAP_IV_26_CONFIG;
    setShowPaymentPage(!hasPaid && !isPaymentExemptAdmin);
    clearSessionBackup();
    try {
      sessionStorage.removeItem('clinical_session_locked_language');
    } catch {}
    setLang('hi');
    lockedLangRef.current = 'hi';
    VoiceService.setLanguage('hi');
    startNewSession(SNAP_IV_26_CONFIG, patientProfile, false);
  };

  /**
   * Voice-First Result Presentation as required by prompt:
   * "We have finished the assessment." [pause]
   * "Your total score is eight." [pause]
   * "This score is not a diagnosis." [pause]
   * "Based on this result, it may be helpful to speak with a healthcare professional."
   */
  const speakResults = async (sessionToSpeak = session, langToUse?: AppLanguage) => {
    if (!sessionToSpeak) return;
    VoiceService.cancel();
    setIsSpeaking(true);

    const score = sessionToSpeak.total_score;
    const matchedInstrument = AVAILABLE_INSTRUMENTS.find(
      (i) => i.instrument_name === sessionToSpeak.instrument
    );
    const isScoringConfigured = matchedInstrument?.scoring_configured !== false;
    const effectiveLang = langToUse || sessionToSpeak.language || lockedLangRef.current || lang;

    const subsets = sessionToSpeak.subscale_scores || [];
    const inatt = subsets.find((s) => s.subscale_id === 'inattention');
    const hyper = subsets.find((s) => s.subscale_id === 'hyperactivity_impulsivity');
    const odd = subsets.find((s) => s.subscale_id === 'opposition_defiance');
    const hasSnapSubsets = Boolean(isScoringConfigured && inatt && hyper && odd);
    const allWithinTarget = hasSnapSubsets
      ? Boolean(inatt!.meets_suggested_target && hyper!.meets_suggested_target && odd!.meets_suggested_target)
      : false;

    let part1 = 'We have finished the ADHD test.';
    let part2 = hasSnapSubsets
      ? `Your total score is ${score} out of 78. Inattention is ${inatt!.score} out of 27, Hyperactivity and Impulsivity is ${hyper!.score} out of 27, and Opposition and Defiance is ${odd!.score} out of 24. ${
          allWithinTarget
            ? 'All three categories are within the suggested targets.'
            : 'One or more categories are above the suggested targets.'
        }`
      : isScoringConfigured
      ? `Your total score is ${score}.`
      : 'All of your responses have been recorded. Scoring is not yet assigned for this assessment.';
    let part3 = 'This screening is not a diagnosis.';
    let part4 =
      'Based on this assessment, it may be helpful to speak with a healthcare professional.';

    if (effectiveLang === 'hi') {
      part1 = 'हमने एडीएचडी टेस्ट पूरा कर लिया है।';
      part2 = hasSnapSubsets
        ? `आपका कुल स्कोर 78 में से ${score} है। इनअटेंशन 27 में से ${inatt!.score}, हाइपरएक्टिविटी और इम्पल्सिविटी 27 में से ${hyper!.score}, और अपोजिशन व डिफायंस 24 में से ${odd!.score} है। ${
            allWithinTarget
              ? 'तीनों श्रेणियां सुझाए गए लक्ष्यों के भीतर हैं।'
              : 'एक या अधिक श्रेणियां सुझाए गए लक्ष्यों से ऊपर हैं।'
          }`
        : isScoringConfigured
        ? `आपका कुल स्कोर ${score} है।`
        : 'आपके सभी उत्तर सुरक्षित रूप से दर्ज कर लिए गए हैं। इस परीक्षण के लिए स्कोरिंग अभी निर्धारित नहीं की गई है।';
      part3 = 'यह मूल्यांकन कोई चिकित्सा निदान नहीं है।';
      part4 = 'इस परिणाम के आधार पर, किसी स्वास्थ्य पेशेवर से बात करना मददगार हो सकता है।';
    } else if (effectiveLang === 'as') {
      part1 = 'আমি এডিএইচডি টেষ্ট সম্পূৰ্ণ কৰিলোঁ।';
      part2 = hasSnapSubsets
        ? `আপোনাৰ মুঠ স্ক’ৰ ৭৮-ৰ ভিতৰত ${score}। ইনএটেনচন ২৭-ৰ ভিতৰত ${inatt!.score}, হাইপাৰএক্টিভিটি আৰু ইম্পালচিভিটি ২৭-ৰ ভিতৰত ${hyper!.score}, আৰু অপ’জিচন ও ডিফায়েন্স ২৪-ৰ ভিতৰত ${odd!.score}। ${
            allWithinTarget
              ? 'তিনিওটা শ্ৰেণী পৰামৰ্শিত লক্ষ্যৰ ভিতৰত আছে।'
              : 'এক বা একাধিক শ্ৰেণী পৰামৰ্শিত লক্ষ্যতকৈ বেছি আছে।'
          }`
        : isScoringConfigured
        ? `আপোনাৰ মুঠ স্ক’ৰ হ’ল ${score}।`
        : 'আপোনাৰ সকলো উত্তৰ সুৰক্ষিতভাৱে সংৰক্ষণ কৰা হৈছে। এই পৰীক্ষাৰ বাবে স্ক’ৰিং এতিয়াও নিৰ্ধাৰণ কৰা হোৱা নাই।';
      part3 = 'এই মূল্যায়ন কোনো ৰোগ নিৰ্ণয় নহয়।';
      part4 = 'এই ফলাফলৰ ওপৰত ভিত্তি কৰি, এজন স্বাস্থ্য পেছাদাৰীৰ সৈতে কথা পতাটো সহায়ক হ’ব পাৰে।';
    }

    await VoiceService.speak(part1, { speed: speechSpeed, lang: effectiveLang });
    await VoiceService.pause(400);
    await VoiceService.speak(part2, { speed: speechSpeed, lang: effectiveLang });
    await VoiceService.pause(450);
    await VoiceService.speak(part3, { speed: speechSpeed, lang: effectiveLang });
    await VoiceService.pause(450);
    await VoiceService.speak(part4, { speed: speechSpeed, lang: effectiveLang });

    setIsSpeaking(false);
  };

  const getLanguageLabel = () => {
    if (lang === 'hi') return 'हिन्दी (Hindi)';
    if (lang === 'as') return 'অসমীয়া (Assamese)';
    return 'English';
  };

  const getSpeedLabel = () => {
    if (speechSpeed === 'slow') return 'Slow (0.75x)';
    if (speechSpeed === 'fast') return 'Fast (1.0x)';
    return 'Calm Normal (0.85x)';
  };

  const handleLanguageChange = (newLang: AppLanguage) => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    activeTransitionRef.current = null;
    setConfirmingAdvanceOptionId(null);
    setLang(newLang);
    lockedLangRef.current = newLang;
    try {
      sessionStorage.setItem('clinical_session_locked_language', newLang);
    } catch {}
    VoiceService.cancel(false);
    VoiceService.setLanguage(newLang);
    if (voiceEngine === 'live' || LiveVoiceService.isReady()) {
      LiveVoiceService.disconnect();
      LiveVoiceService.connect(newLang, `Assessment locked in ${newLang}`);
    }
    if (
      !showPaymentPage &&
      !isCompleted &&
      journeyStageRef.current === 'depression_test'
    ) {
      if (readQuestionTimeoutRef.current) {
        clearTimeout(readQuestionTimeoutRef.current);
      }
      readQuestionTimeoutRef.current = setTimeout(() => {
        readCurrentQuestion(
          currentQuestionIndexRef.current,
          activeInstrumentRef.current,
          isSimplifiedActive,
          speechSpeed,
          newLang
        );
      }, 350);
    } else if (isCompleted && session) {
      setTimeout(() => {
        speakResults({ ...session, language: newLang }, newLang);
      }, 350);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50/60 text-stone-900 flex flex-col font-sans selection:bg-purple-100 selection:text-purple-900">
      {/* Top Header */}
      <Header
        currentLang={lang}
        onLanguageChange={handleLanguageChange}
        speed={speechSpeed}
        onSpeedChange={(newSpeed) => {
          setSpeechSpeed(newSpeed);
          VoiceService.cancel();
        }}
        instruments={AVAILABLE_INSTRUMENTS}
        selectedInstrumentId={activeInstrument.instrument_id}
        onSelectInstrument={async (id) => {
          const found = AVAILABLE_INSTRUMENTS.find((i) => i.instrument_id === id);
          if (found) {
            VoiceService.cancel();
            setShowPaymentPage(false);
            setActiveInstrument(found);
            activeInstrumentRef.current = found;
            if (found.instrument_id === 'SNAP-IV-26') {
              setJourneyStage('depression_intro');
              startNewSession(found, patientProfile, false);
            } else {
              // Direct test question access
              if (isPaymentExemptAdmin) {
                const access = await verifyAssessmentAccess();
                if (!access.paymentExempt) {
                  setHighlightPaymentUpload(true);
                  setShowPaymentPage(true);
                  return;
                }
              } else if (!canBypassPaymentForInstrument(found.instrument_id) && !hasVerifiedUpiProof) {
                setHighlightPaymentUpload(true);
                setShowPaymentPage(true);
                return;
              }
              setJourneyStage('depression_test');
              startNewSession(found, patientProfile, true);
            }
          }
        }}
        viewMode={viewMode}
        onToggleViewMode={async (mode) => {
          if (mode === 'clinician' || mode === 'individuals') {
            if (!isAdmin) {
              setPendingTargetViewMode(mode);
              setIsAdminAuthModalOpen(true);
              return;
            }
            const verification = await verifyAdminSession();
            if (!verification.valid) {
              setViewMode('patient');
              setPendingTargetViewMode(mode);
              setIsAdminAuthModalOpen(true);
              return;
            }
          }
          setViewMode(mode);
        }}
        onOpenAdminAuthModal={() => {
          setPendingTargetViewMode('individuals');
          setIsAdminAuthModalOpen(true);
        }}
        onResetSession={handleStartFreshJourney}
        isAssessmentActive={
          !showPaymentPage &&
          journeyStage === 'depression_test' &&
          records.some((r) => r.answered)
        }
        patientProfile={patientProfile}
        hasPaid={hasPaid}
        isPaymentExemptAdmin={isPaymentExemptAdmin}
        onViewPayment={
          isPaymentExemptAdmin
            ? undefined
            : () => {
                VoiceService.cancel();
                setShowPaymentPage(true);
              }
        }
        onOpenLiveVoice={() => {
          VoiceService.cancel();
          setIsLiveVoiceModalOpen(true);
        }}
        interactionMode={interactionMode}
        onInteractionModeChange={handleInteractionModeChange}
        voiceIntroEnabled={depressionVoiceIntroEnabled}
        onToggleVoiceIntro={handleToggleDepressionVoiceIntro}
        onOpenVerbatimQA={() => setIsVerbatimQAModalOpen(true)}
        individualsCount={recordedIndividuals.length}
      />

      {/* Main Content Area */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-3 py-4 sm:p-6 lg:p-8 ${
          viewMode === 'patient' && (!showPaymentPage || isPaymentExemptAdmin) && journeyStage === 'depression_test'
            ? 'pb-28 lg:pb-8'
            : 'pb-safe'
        }`}
      >
        {/* Safety Crisis Alert (if active) */}
        {crisisSafetyActive && (
          <CrisisSafetyBanner
            lang={lang}
            onAcknowledgeSafety={() => setCrisisSafetyActive(false)}
          />
        )}

        {viewMode === 'individuals' ? (
          /* Tests of Last 50 Individuals Dedicated Ledger View (Restricted to Admins) */
          !isAdmin ? (
            <AdminAccessRestricted
              onBackToPatientView={() => setViewMode('patient')}
              onOpenAuthModal={() => {
                setPendingTargetViewMode('individuals');
                setIsAdminAuthModalOpen(true);
              }}
            />
          ) : (
            <Last50IndividualsLedger
              records={recordedIndividuals}
              onSelectSessionToAudit={handleSelectSessionToAudit}
              onRefresh={handleRefreshIndividuals}
              onClose={() => setViewMode('patient')}
            />
          )
        ) : viewMode === 'clinician' ? (
          /* Clinician and Audit Mode (Restricted to Admins) */
          !isAdmin ? (
            <AdminAccessRestricted
              onBackToPatientView={() => setViewMode('patient')}
              onOpenAuthModal={() => {
                setPendingTargetViewMode('clinician');
                setIsAdminAuthModalOpen(true);
              }}
            />
          ) : (
            <ClinicianAuditView
              session={
                session ||
                depressionSession ||
                recordedIndividuals[0]?.depressionTest?.session ||
                (() => {
                  const defaultRecords: QuestionScoreRecord[] = SNAP_IV_26_CONFIG.questions.map((q) => ({
                    question_id: q.question_id,
                    question_name: q.question_name,
                    category: q.category,
                    selected_option: 1,
                    score: 0,
                    answered: true,
                    confirmed_at: new Date().toISOString(),
                  }));
                  const defaultSubscales = DeterministicScoringEngine.calculateSubscales(
                    defaultRecords,
                    SNAP_IV_26_CONFIG.subscales
                  );
                  const defaultInterpretation = DeterministicScoringEngine.determineInterpretation(
                    SNAP_IV_26_CONFIG,
                    0,
                    defaultSubscales
                  );
                  return {
                    session_id: 'AUDIT_DEMO_001',
                    instrument: SNAP_IV_26_CONFIG.instrument_name,
                    instrument_version: SNAP_IV_26_CONFIG.version,
                    started_at: new Date().toISOString(),
                    completed_at: new Date().toISOString(),
                    questions: defaultRecords.map((r) => ({
                      question_id: r.question_id,
                      question_name: r.question_name,
                      selected_option: r.selected_option,
                      score: r.score,
                      answered: r.answered,
                    })),
                    total_score: 0,
                    subscale_scores: defaultSubscales,
                    interpretation: defaultInterpretation,
                    immediate_risk_detected: false,
                    language: lang,
                    speech_speed: speechSpeed,
                  };
                })()
              }
              instrument={
                AVAILABLE_INSTRUMENTS.find(
                  (i) => i.instrument_name === (session || depressionSession)?.instrument
                ) || SNAP_IV_26_CONFIG
              }
              onBackToPatientView={() => setViewMode('patient')}
              allIndividuals={recordedIndividuals}
              onSelectSessionToAudit={handleSelectSessionToAudit}
              onRefreshIndividuals={handleRefreshIndividuals}
            />
          )
        ) : showPaymentPage && !isPaymentExemptAdmin ? (
          /* The Payment Page - presented in the beginning or when requested (never shown to exempt admin) */
          <PaymentPage
            onPaymentComplete={handlePaymentComplete}
            defaultInstrumentName={activeInstrument.instrument_name}
            isPostTest={isCompleted}
            hasAlreadyPaid={hasPaid}
            onTakeTestFirst={handleTakeTestFirst}
            questionsTotal={activeInstrument.questions.length}
            initialProfile={patientProfile}
            onCancelOrBack={() => {
              setShowPaymentPage(false);
              setHighlightPaymentUpload(false);
            }}
            highlightUploadSection={highlightPaymentUpload}
            verifiedScreenshot={verifiedUpiScreenshot}
            onScreenshotChange={handleUpiScreenshotChange}
            onProfileDraftChange={(draft) => {
              syncTestTakerInputToCrm({ profile: draft });
            }}
          />
        ) : (
          /* Patient View: Test introduction appears first, with Test Scores section shifted to the bottom */
          <div className="space-y-6">
            {/* Saved Assessment Recovery Banner after accidental browser refresh or Android OEM tab reload */}
            {savedRecoveryBackup && journeyStage === 'depression_intro' && (
              <div
                id="session-recovery-banner"
                className="max-w-3xl mx-auto p-4 bg-purple-50 border-2 border-purple-400 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-left space-y-0.5">
                  <p className="text-sm font-extrabold text-purple-950">
                    Unfinished Assessment Progress Saved
                  </p>
                  <p className="text-xs text-purple-800">
                    ADHD Test (SNAP-IV 26-Item Rating Scale){' '}
                    • {savedRecoveryBackup.records.filter((r) => r.answered).length} of{' '}
                    {savedRecoveryBackup.records.length} questions answered
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    id="resume-saved-assessment-btn"
                    type="button"
                    onClick={handleResumeSavedSession}
                    className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs cursor-pointer touch-manipulation"
                  >
                    Resume Saved Test
                  </button>
                  <button
                    id="dismiss-saved-assessment-btn"
                    type="button"
                    onClick={handleDismissSavedSession}
                    className="min-h-[44px] px-3.5 py-2 bg-white hover:bg-stone-100 text-stone-700 border border-stone-300 text-xs font-bold rounded-xl cursor-pointer touch-manipulation"
                  >
                    Start Fresh
                  </button>
                </div>
              </div>
            )}

            {journeyStage === 'depression_intro' ? (
              /* 1. Dedicated Test Introduction Screen */
              <DepressionIntroScreen
                lang={lang}
                speechSpeed={speechSpeed}
                voiceIntroEnabled={depressionVoiceIntroEnabled}
                onToggleVoiceIntro={(enabled) => {
                  handleToggleDepressionVoiceIntro(enabled);
                }}
                onLanguageChange={handleLanguageChange}
                onStartDepressionTest={handleStartDepressionTest}
                verifiedScreenshot={verifiedUpiScreenshot}
                onScreenshotVerified={(verified) => handleUpiScreenshotChange(verified)}
                onScreenshotRemoved={() => handleUpiScreenshotChange(null)}
                hasAlreadyPaid={hasPaid}
                isPaymentExemptAdmin={isPaymentExemptAdmin}
              />
            ) : journeyStage === 'depression_results' && (depressionSession || session) ? (
          /* Results Screen with View Scores Button */
          <PatientResultsView
            session={depressionSession || session!}
            onHearResultAgain={() => speakResults(depressionSession || session!)}
            onOpenClinicianView={async () => {
              setSession(depressionSession || session!);
              if (!isAdmin) {
                setPendingTargetViewMode('clinician');
                setIsAdminAuthModalOpen(true);
                return;
              }
              const verification = await verifyAdminSession();
              if (!verification.valid) {
                setViewMode('patient');
                setPendingTargetViewMode('clinician');
                setIsAdminAuthModalOpen(true);
                return;
              }
              setViewMode('clinician');
            }}
            onRestartAssessment={handleStartFreshJourney}
            isSpeaking={isSpeaking}
            onOpenLiveVoice={() => {
              VoiceService.cancel();
              setIsLiveVoiceModalOpen(true);
            }}
            onViewPayment={
              isPaymentExemptAdmin ? undefined : () => setShowPaymentPage(true)
            }
            onViewScores={() =>
              handleNavigateToTestScores((depressionSession || session)?.session_id)
            }
          />
        ) : (
          /* Active Voice Screening Interface */
          <div className="space-y-5">
            {/* Assessment Journey Bar */}
            <div className="bg-white border border-stone-200 rounded-2xl p-3 sm:p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 shadow-xs bg-purple-700 text-white">
                  1
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                      Assessment Stage 1
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200 whitespace-nowrap">
                      {`${activeInstrument.instrument_id} (${activeInstrument.num_questions} Items)`}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-stone-900 mt-0.5 truncate">
                    {activeInstrument.instrument_name}
                  </p>
                </div>
              </div>

              {/* Controls on the right: Voice Intro Option or Read Only Badge */}
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
                {/* Voice Intro Option (Voice Mode Only) or Read Only Status Badge */}
                {interactionMode === 'voice' ? (
                  <div
                    id="assessment-voice-intro-control"
                    className="flex items-center space-x-1 bg-stone-100/90 border border-stone-200 rounded-xl p-1 shadow-2xs"
                    title="Voice Introduction: Turn spoken introductory guidance ON or OFF"
                  >
                    <div className="flex items-center gap-1.5 pl-2 pr-1 text-stone-600 font-bold text-xs whitespace-nowrap">
                      {depressionVoiceIntroEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                      )}
                      <span>Voice Intro:</span>
                    </div>
                    <button
                      id="assessment-voice-intro-on-btn"
                      type="button"
                      onClick={() => {
                        VoiceService.unlockMobileAudio();
                        handleToggleDepressionVoiceIntro(true);
                        setSupportiveNotice('Voice introduction enabled (ON). Spoken guidance is active.');
                      }}
                      className={`min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-lg font-bold text-xs transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                        depressionVoiceIntroEnabled
                          ? 'bg-purple-700 text-white shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                      }`}
                      title="Turn Voice Introduction ON (Audio guidance plays)"
                    >
                      ON
                    </button>
                    <button
                      id="assessment-voice-intro-off-btn"
                      type="button"
                      onClick={() => {
                        handleToggleDepressionVoiceIntro(false);
                        setSupportiveNotice('Voice introduction disabled (OFF). Silent text-only mode.');
                      }}
                      className={`min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-lg font-bold text-xs transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                        !depressionVoiceIntroEnabled
                          ? 'bg-stone-800 text-white shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
                      }`}
                      title="Turn Voice Introduction OFF (Text-only, no speech)"
                    >
                      OFF
                    </button>
                  </div>
                ) : (
                  <div
                    id="assessment-readonly-badge"
                    className="flex items-center gap-1.5 px-3 py-2 bg-stone-100 border border-stone-200 rounded-xl text-stone-700 font-bold text-xs shadow-2xs whitespace-nowrap"
                    title="Read Only mode is currently active (All voice audio is turned off)"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-stone-600 shrink-0" />
                    <span>Read Only Mode</span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Full Voice Companion Persona Avatar on Desktop */}
            <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20 space-y-4">
              <VoiceCompanionAvatar
                isSpeaking={isSpeaking}
                isListening={isListening}
                isProcessing={isProcessing}
                currentPhase={currentPhase}
                interactionMode={interactionMode}
                onToggleInteractionMode={handleInteractionModeChange}
                onInterruptAndSpeak={handleInterruptAndSpeak}
                onToggleMic={() => {
                  if (isListening && !isSpeaking) {
                    VoiceService.stopListening();
                    setIsListening(false);
                  } else {
                    if (isSpeaking || VoiceService.isSpeaking()) {
                      VoiceService.cancel(true);
                      setIsSpeaking(false);
                      setCurrentReadingOptionId(undefined);
                    }
                    startListeningForResponse();
                  }
                }}
                speechSpeedLabel={getSpeedLabel()}
                languageLabel={getLanguageLabel()}
                audioLevel={audioLevel}
                micErrorNotice={micNotice}
                onRequestMicPermission={() => {
                  VoiceService.requestMicrophoneAccess().then((res) => {
                    if (res.granted) {
                      VoiceService.releaseMicrophoneResources();
                      startListeningForResponse();
                    } else if (res.error) {
                      setMicNotice(res.error);
                    }
                  });
                }}
                onOpenLiveVoice={() => {
                  VoiceService.cancel();
                  setIsLiveVoiceModalOpen(true);
                }}
                onTriggerVoicePrompt={handleTriggerVoicePrompt}
                voiceEngine={voiceEngine}
                onToggleVoiceEngine={() => {
                  const next = voiceEngine === 'live' ? 'standard' : 'live';
                  setVoiceEngine(next);
                  const inActiveTest = journeyStageRef.current === 'depression_test';
                  if (next === 'live') {
                    LiveVoiceService.connect(lang, `Assessment in ${lang}`);
                    if (inActiveTest) {
                      readCurrentQuestion(currentQuestionIndex, activeInstrument, isSimplifiedActive, speechSpeed);
                    }
                  } else {
                    LiveVoiceService.interruptSpeech();
                    if (inActiveTest) {
                      readCurrentQuestion(currentQuestionIndex, activeInstrument, isSimplifiedActive, speechSpeed);
                    }
                  }
                }}
                liveConnectionState={liveConnectionState}
                isLiveReading={isLiveReading}
                interactionState={interactionState}
                isPaused={isPaused}
              />
            </div>

            {/* Right Column (or Full Width on Mobile): Focused Question & Choices Card */}
            <div className="col-span-1 lg:col-span-8">
              {/* Mobile & Tablet Compact Voice Companion Bar (< 1024px) with full desktop feature parity */}
              <div className="block lg:hidden mb-3">
                <div className="bg-white/95 backdrop-blur-md border border-stone-200/90 rounded-2xl p-2.5 sm:p-3 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-purple-700 via-purple-600 to-violet-500 p-0.5 shadow-xs flex items-center justify-center">
                          <img
                            src="/assets/aistudio/generated_companion_avatar_1772428628045.png"
                            alt="Companion"
                            className="w-full h-full rounded-full object-cover"
                          />
                        </div>
                        {isSpeaking && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-500 ring-2 ring-white animate-pulse" />
                        )}
                        {isListening && !isSpeaking && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-violet-500 ring-2 ring-white animate-ping" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                            {voiceEngine === 'live' ? 'Live Voice AI' : 'Female Companion'}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                            isSpeaking
                              ? 'bg-amber-50 text-amber-900 border-amber-300'
                              : isListening
                              ? 'bg-violet-50 text-violet-900 border-violet-300'
                              : 'bg-stone-100 text-stone-600 border-stone-200'
                          }`}>
                            {isSpeaking ? 'Reading Aloud' : isListening ? 'Listening' : 'Ready'}
                          </span>
                        </div>
                        <p className="text-[11px] text-stone-500 truncate mt-0.5">
                          {isSpeaking
                            ? 'Tap Speak Now to interrupt & answer'
                            : isListening
                            ? 'Speak your option (e.g. "Option 2" or "Quite a bit")'
                            : 'Tap mic or any option card to answer'}
                        </p>
                      </div>
                    </div>

                    {/* Quick controls on mobile & tablet */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        id="mobile-companion-mic-btn"
                        type="button"
                        onClick={() => {
                          VoiceService.unlockMobileAudio();
                          if (interactionMode === 'read_only') {
                            handleInteractionModeChange('voice');
                          }
                          if (isListening && !isSpeaking) {
                            VoiceService.stopListening();
                            setIsListening(false);
                          } else {
                            if (isSpeaking || VoiceService.isSpeaking()) {
                              VoiceService.cancel(true);
                              setIsSpeaking(false);
                              setCurrentReadingOptionId(undefined);
                            }
                            startListeningForResponse();
                          }
                        }}
                        className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-all cursor-pointer whitespace-nowrap touch-manipulation ${
                          isSpeaking
                            ? 'bg-amber-600 hover:bg-amber-700 text-white active:scale-95'
                            : isListening
                            ? 'bg-violet-600 text-white shadow-violet-600/20 active:scale-95'
                            : 'bg-purple-700 hover:bg-purple-800 text-white active:scale-95'
                        }`}
                        title={
                          isSpeaking
                            ? 'Tap to interrupt reading and speak your answer'
                            : isListening
                            ? 'Tap to pause microphone'
                            : 'Tap to speak your answer'
                        }
                      >
                        <Mic className={`w-4 h-4 shrink-0 ${isListening && !isSpeaking ? 'animate-pulse' : ''}`} />
                        {isListening && !isSpeaking ? (
                          <span className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                            {[0, 1, 2].map((bar) => (
                              <span
                                key={bar}
                                className="w-0.5 rounded-full bg-white transition-all duration-75"
                                style={{
                                  height: `${Math.max(4, Math.min(14, Math.round((audioLevel / 100) * 14 * (bar === 1 ? 1.15 : 0.75) + 4)))}px`,
                                }}
                              />
                            ))}
                          </span>
                        ) : null}
                        <span className="hidden sm:inline">
                          {isSpeaking ? 'Speak Now' : isListening ? 'Listening' : 'Speak'}
                        </span>
                      </button>

                      <button
                        id="mobile-companion-tools-toggle"
                        type="button"
                        onClick={() => setShowMobileVoiceTools((prev) => !prev)}
                        aria-expanded={showMobileVoiceTools}
                        className={`min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                          showMobileVoiceTools
                            ? 'bg-purple-50 border-purple-300 text-purple-900'
                            : 'bg-stone-50 border-stone-200 hover:bg-stone-100 text-stone-700'
                        }`}
                        title="Voice engine, noise filter, and voice help tools"
                      >
                        <SlidersHorizontal className="w-4 h-4 shrink-0" />
                        <span className="hidden sm:inline">Voice Tools</span>
                        {showMobileVoiceTools ? (
                          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Inline Microphone Notice on Mobile/Tablet */}
                  {micNotice && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span className="leading-snug">{micNotice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          VoiceService.unlockMobileAudio();
                          VoiceService.requestMicrophoneAccess().then((res) => {
                            if (res.granted) {
                              VoiceService.releaseMicrophoneResources();
                              setMicNotice(null);
                              startListeningForResponse();
                            } else if (res.error) {
                              setMicNotice(res.error);
                            }
                          });
                        }}
                        className="w-full sm:w-auto min-h-[44px] px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs shrink-0 cursor-pointer whitespace-nowrap touch-manipulation"
                      >
                        Allow Microphone
                      </button>
                    </div>
                  )}

                  {/* Expandable Mobile/Tablet Voice Controls Drawer (Desktop Companion Parity) */}
                  {showMobileVoiceTools && (
                    <div className="pt-2.5 border-t border-stone-200 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-150">
                      {/* Row 1: Mode + Voice Engine + Live Voice Chat */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => handleInteractionModeChange(interactionMode === 'voice' ? 'read_only' : 'voice')}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                            interactionMode === 'voice'
                              ? 'bg-purple-50 border-purple-300 text-purple-900'
                              : 'bg-stone-100 border-stone-300 text-stone-700'
                          }`}
                        >
                          {interactionMode === 'voice' ? (
                            <>
                              <Volume2 className="w-4 h-4 text-purple-700 shrink-0" />
                              <span>Voice Guidance: ON</span>
                            </>
                          ) : (
                            <>
                              <BookOpen className="w-4 h-4 text-stone-600 shrink-0" />
                              <span>Read Only Mode</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            const next = voiceEngine === 'live' ? 'standard' : 'live';
                            setVoiceEngine(next);
                            const inActiveTest = journeyStageRef.current === 'depression_test';
                            if (next === 'live') {
                              LiveVoiceService.connect(lang, `Assessment in ${lang}`);
                              if (inActiveTest) {
                                readCurrentQuestion(currentQuestionIndex, activeInstrument, isSimplifiedActive, speechSpeed);
                              }
                            } else {
                              LiveVoiceService.interruptSpeech();
                              if (inActiveTest) {
                                readCurrentQuestion(currentQuestionIndex, activeInstrument, isSimplifiedActive, speechSpeed);
                              }
                            }
                          }}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                            voiceEngine === 'live'
                              ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                              : 'bg-stone-50 border-stone-200 text-stone-700'
                          }`}
                        >
                          <Radio className="w-4 h-4 shrink-0" />
                          <span>Engine: {voiceEngine === 'live' ? 'Live Voice AI' : 'Standard TTS'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            VoiceService.cancel();
                            setIsLiveVoiceModalOpen(true);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          <Sparkles className="w-4 h-4 text-purple-200 shrink-0" />
                          <span>Live Voice Chat</span>
                        </button>
                      </div>

                      {/* Row 2: Noise Reduction & Environment Profile (Quiet Room default) */}
                      <div className="flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2">
                        <span className="text-[11px] font-bold text-stone-600 uppercase tracking-wider">
                          Mic Filter
                        </span>
                        <NoiseReductionControl compact />
                      </div>

                      {/* Row 3: Quick Voice Prompts */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            handleTriggerVoicePrompt('repeat');
                          }}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Repeat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            handleTriggerVoicePrompt('simplify');
                          }}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>Explain Simply</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            handleTriggerVoicePrompt(isPaused ? 'resume' : 'pause');
                          }}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          {isPaused ? <Play className="w-3.5 h-3.5 shrink-0" /> : <Pause className="w-3.5 h-3.5 shrink-0" />}
                          <span>{isPaused ? 'Resume' : 'Pause'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            handleTriggerVoicePrompt('more_time');
                          }}
                          className="min-h-[44px] px-2.5 py-2 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>More Time</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            VoiceService.unlockMobileAudio();
                            handleTriggerVoicePrompt('break');
                          }}
                          className="col-span-2 sm:col-span-1 min-h-[44px] px-2.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          <Coffee className="w-3.5 h-3.5 shrink-0" />
                          <span>Take a Break</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {isPaused && (
                <div className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-amber-200 flex items-center justify-center shrink-0 text-amber-800">
                      <Pause className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-bold text-sm">Assessment Paused</p>
                      <p className="text-xs text-amber-800">
                        Your progress ({currentQuestionIndex + 1}/{activeInstrument.questions.length}) and all confirmed answers are 100% safely preserved. Take all the time you need.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTriggerVoicePrompt('resume')}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-colors touch-manipulation"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume Assessment</span>
                  </button>
                </div>
              )}
              {currentQuestion && (
                <ActiveQuestionCard
                  question={currentQuestion}
                  questionIndex={currentQuestionIndex}
                  totalQuestions={activeInstrument.questions.length}
                  currentReadingOptionId={currentReadingOptionId}
                  currentReadingOptionIndex={currentReadingOptionIndex}
                  isSpeaking={isSpeaking}
                  assessmentVoiceState={assessmentVoiceState}
                  onContinuationConfirm={handleContinuationConfirmation}
                  onInterruptAndPause={handleInterruptAndPause}
                  onResumeReading={handleResumeReading}
                  onReadOptionsAgain={handleReadOptionsAgain}
                  autoReadEnabled={autoReadEnabled}
                  onToggleAutoRead={handleToggleAutoRead}
                  onPlayAudio={() => {
                    VoiceService.unlockMobileAudio();
                    readCurrentQuestion(
                      currentQuestionIndex,
                      activeInstrument,
                      isSimplifiedActive,
                      speechSpeed,
                      undefined,
                      null,
                      false,
                      true
                    );
                  }}
                  onPauseAudio={handleInterruptAndPause}
                  onResumeAudio={handleResumeReading}
                  onReplayAudio={() => {
                    VoiceService.unlockMobileAudio();
                    readCurrentQuestion(
                      currentQuestionIndex,
                      activeInstrument,
                      false,
                      speechSpeed,
                      undefined,
                      null,
                      false,
                      true
                    );
                  }}
                  onStopAudio={handleStopAudio}
                  selectedOptionId={
                    records[currentQuestionIndex]?.answered
                      ? records[currentQuestionIndex].selected_option
                      : undefined
                  }
                  onSelectOption={(optId, transcript) => {
                    assignConfirmedOption(optId, transcript);
                  }}
                  onRepeatQuestion={(simplify) => {
                    handleTriggerVoicePrompt(simplify ? 'simplify' : 'repeat');
                  }}
                  onSpeedCommand={(newSpeed) => {
                    setSpeechSpeed(newSpeed);
                    if (isSpeaking) {
                      readCurrentQuestion(
                        currentQuestionIndex,
                        activeInstrument,
                        isSimplifiedActive,
                        newSpeed,
                        undefined,
                        null,
                        false,
                        true
                      );
                    }
                  }}
                  onTriggerVoicePrompt={handleTriggerVoicePrompt}
                  onPreviousQuestion={handlePreviousQuestion}
                  onNextQuestion={handleNextQuestion}
                  onJumpToQuestion={handleJumpToQuestion}
                  canGoPrevious={currentQuestionIndex > 0}
                  canGoNext={currentQuestionIndex < activeInstrument.questions.length - 1 || records.every((r) => r.answered)}
                  answeredRecords={records}
                  lang={lang}
                  onLanguageChange={handleLanguageChange}
                  speechSpeed={speechSpeed}
                  liveTranscript={liveTranscript}
                  ambiguityClarification={ambiguityClarification}
                  onConfirmAmbiguity={(selectedOptionId) =>
                    assignConfirmedOption(selectedOptionId, `Option ${selectedOptionId}`)
                  }
                  supportiveNotice={supportiveNotice}
                  isSimplifiedActive={isSimplifiedActive}
                  onManualTextSubmit={(text) => handleUserUtterance(text)}
                  isListening={isListening}
                  audioLevel={audioLevel}
                  onToggleMic={() => {
                    VoiceService.unlockMobileAudio();
                    if (isListening && !isSpeaking) {
                      VoiceService.stopListening();
                      setIsListening(false);
                    } else {
                      if (isSpeaking || VoiceService.isSpeaking()) {
                        VoiceService.cancel(true);
                        setIsSpeaking(false);
                        setCurrentReadingOptionId(undefined);
                      }
                      startListeningForResponse();
                    }
                  }}
                  interactionMode={interactionMode}
                  onToggleInteractionMode={handleInteractionModeChange}
                  confirmingAdvanceOptionId={confirmingAdvanceOptionId}
                  micNotice={micNotice}
                  micStatus={micStatus}
                  scoringConfigured={activeInstrument.scoring_configured !== false}
                  onRequestMicPermission={() => {
                    VoiceService.unlockMobileAudio();
                    VoiceService.requestMicrophoneAccess().then((res) => {
                      if (res.granted) {
                        VoiceService.releaseMicrophoneResources();
                        startListeningForResponse();
                      } else if (res.error) {
                        setMicNotice(res.error);
                      }
                    });
                  }}
                />
              )}
            </div>
          </div>
        </div>
        )}

        {/* Dedicated Test Scores Section: Shifted to the bottom below the intro test */}
        <TestScoresSection
          currentProfile={patientProfile}
          depressionSession={depressionSession}
          allRecords={recordedIndividuals}
          onSelectSessionToAudit={handleSelectSessionToAudit}
          highlightedTestId={highlightedTestScoreId}
          hasPaid={hasPaid}
          isPaymentExemptAdmin={isPaymentExemptAdmin}
        />
      </div>
    )}
      </main>

      {/* Footer */}
      <footer
        className={`border-t border-stone-200 bg-white py-4 text-center text-xs text-stone-500 ${
          viewMode === 'patient' && (!showPaymentPage || isPaymentExemptAdmin) && journeyStage === 'depression_test'
            ? 'pb-24 lg:pb-4'
            : 'pb-safe'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            Clinical Screening Scoring Engine • Deterministic Option-to-Score Mapping
          </span>
          <span className="text-[11px] text-stone-400">
            Professional healthcare providers are responsible for clinical diagnosis and care.
          </span>
        </div>
      </footer>

      {/* Live Voice Conversation Modal (gemini-3.1-flash-live-preview) */}
      <LiveVoiceConversationModal
        isOpen={isLiveVoiceModalOpen}
        onClose={() => setIsLiveVoiceModalOpen(false)}
        initialLang={lang}
        onLanguageChange={handleLanguageChange}
        contextDescription={`Active scale: ${activeInstrument.instrument_name}. Patient name: ${
          patientProfile?.fullName || 'Anonymous'
        }. Current question: ${currentQuestion ? currentQuestion.question_text : 'Assessment'}. Completed: ${
          isCompleted ? 'Yes' : 'In Progress'
        }`}
      />

      {/* Verbatim Quality Assurance (QA) Modal */}
      <VerbatimQAModal
        isOpen={isVerbatimQAModalOpen}
        onClose={() => setIsVerbatimQAModalOpen(false)}
      />

      {/* Admin Portal Authentication Modal (Non-Firebase Server-Side Auth) */}
      <AdminAuthModal
        isOpen={isAdminAuthModalOpen}
        onClose={() => {
          setIsAdminAuthModalOpen(false);
          setPendingTargetViewMode(null);
        }}
        onSuccess={() => {
          setIsAdminAuthModalOpen(false);
          const targetView = pendingTargetViewMode || 'individuals';
          setViewMode(targetView);
          setPendingTargetViewMode(null);
        }}
      />
    </div>
  );
}
