/**
 * Clinical Screening & Deterministic Scoring Engine Types
 */

export interface AnswerOption {
  option_id: number;
  spoken_option: string;
  score: number;
  short_label?: string;
  hindi_spoken_option?: string;
  assamese_spoken_option?: string;
}

export interface ScreeningQuestion {
  question_id: string;
  question_name: string;
  category: string;
  question_text: string;
  simplified_text: string;
  options: AnswerOption[];
  is_sensitive?: boolean;
  is_crisis_check?: boolean;
  reverse_scored?: boolean;
  required?: boolean;
  hindi_question_text?: string;
  hindi_simplified_text?: string;
  assamese_question_text?: string;
  assamese_simplified_text?: string;
}

export interface InterpretationThreshold {
  min_score: number;
  max_score: number;
  severity: string;
  clinical_summary: string;
  patient_explanation: string;
  recommendation: string;
  color: string;
  badge_color: string;
}

export interface SubscaleInterpretationThreshold {
  min_score: number;
  max_score: number;
  severity: string;
  within_suggested_target: boolean;
  color: string;
  badge_color: string;
}

export interface SubscaleRule {
  subscale_id: string;
  name: string;
  question_ids: string[];
  description: string;
  max_score: number;
  item_range_label?: string;
  suggested_target_max_exclusive?: number;
  suggested_target_label?: string;
  thresholds?: SubscaleInterpretationThreshold[];
}

export interface InstrumentConfig {
  instrument_id: string;
  instrument_name: string;
  version: string;
  description: string;
  num_questions: number;
  max_possible_score: number;
  questions: ScreeningQuestion[];
  interpretation_thresholds: InterpretationThreshold[];
  subscales: SubscaleRule[];
  allow_unanswered: boolean;
  reverse_scoring_supported: boolean;
  completion_requirement: string;
  scoring_configured?: boolean;
}

export interface QuestionScoreRecord {
  question_id: string;
  question_name: string;
  category: string;
  selected_option: number;
  score: number;
  answered: boolean;
  confirmed_at: string;
  transcript?: string;
  clarified?: boolean;
}

export interface SubscaleScoreResult {
  subscale_id: string;
  name: string;
  score: number;
  max_score: number;
  percentage: number;
  item_count?: number;
  answered_count?: number;
  average_rating?: number;
  severity?: string;
  color?: string;
  badge_color?: string;
  suggested_target_label?: string;
  suggested_target_max_exclusive?: number;
  meets_suggested_target?: boolean;
}

export type AppLanguage = 'en' | 'hi' | 'as';

export interface VerifiedUpiScreenshot {
  dataUrl: string;
  fileName: string;
  fileSizeLabel: string;
  mimeType: 'image/jpeg' | 'image/png';
  verified: true;
  detectedApp: string;
  verifiedAt: string;
  verificationToken?: string;
}

export type PaymentStatusType = 'unpaid' | 'paid' | 'admin_exempt';

export interface PatientProfile {
  fullName: string;
  patientEmail?: string;
  whatsappCountryCode: string;
  whatsappNumber: string;
  therapistName?: string;
  therapistEmail?: string;
  paymentStatus: PaymentStatusType;
  paymentExemptionReason?: string;
  transactionId?: string;
  paidAt?: string;
  feeAmount?: string;
  paymentScreenshot?: string;
  screenshotFileName?: string;
  paymentScreenshotVerified?: boolean;
  paymentVerifiedApp?: string;
  paymentVerifiedAt?: string;
}

export interface SessionScoringObject {
  session_id: string;
  instrument: string;
  instrument_version: string;
  started_at: string;
  completed_at?: string;
  patient?: PatientProfile;
  questions: {
    question_id: string;
    question_name: string;
    selected_option: number;
    score: number;
    answered: boolean;
  }[];
  total_score: number;
  subscale_scores: SubscaleScoreResult[];
  interpretation?: InterpretationThreshold;
  immediate_risk_detected: boolean;
  language: AppLanguage;
  speech_speed: 'slow' | 'normal' | 'fast';
}

export type AssessmentVoiceState =
  | 'IDLE'
  | 'READING_QUESTION'
  | 'READING_OPTIONS'
  | 'LISTENING'
  | 'INTERRUPTED'
  | 'WAITING_FOR_CONTINUATION_CONFIRMATION'
  | 'PAUSED'
  | 'PROCESSING_ANSWER'
  | 'COMPLETED';

export interface AssessmentInterruptionPoint {
  phase: 'question' | 'option';
  optionIndex: number;
  optionId?: number;
  questionId: string;
}

export type ConversationInteractionState =
  | 'LISTENING'
  | 'PROCESSING'
  | 'RESPONDING'
  | 'CLARIFYING'
  | 'WAITING'
  | 'RECOVERING'
  | 'RESUMING';

export type ConversationIntent =
  | 'option_selected'
  | 'next_question'
  | 'ambiguous'
  | 'repeat_question'
  | 'read_options_again'
  | 'repeat_last_option'
  | 'simplify_question'
  | 'speed_change'
  | 'volume_change'
  | 'language_change'
  | 'pause_requested'
  | 'resume_requested'
  | 'break_requested'
  | 'more_time_requested'
  | 'skip_requested'
  | 'incomplete_instruction'
  | 'repeat_result'
  | 'emotional_statement'
  | 'crisis_immediate_risk'
  | 'unrecognized';

export interface NormalizationResult {
  intent: ConversationIntent;
  selected_option: number | null;
  confidence: 'high' | 'medium' | 'low';
  clarification_question: string | null;
  supportive_ack: string | null;
  speed_target?: 'slow' | 'normal' | 'fast';
  volume_target?: 'louder' | 'normal';
  target_language?: AppLanguage;
  raw_transcript: string;
}

export type TestCompletionLabel = 'completed' | 'incomplete';

export interface IndividualTestSummary {
  instrumentId: string;
  instrumentName: string;
  version: string;
  totalScore: number;
  maxScore: number;
  severity: string;
  badgeColor: string;
  immediateRisk: boolean;
  completedAt: string;
  questionsAnswered: number;
  totalQuestions: number;
  completionStatus?: TestCompletionLabel;
  session?: SessionScoringObject;
}

export type RecordFinderMode = 'all' | 'phone' | 'name' | 'email';

export interface IndividualRecord {
  id: string; // e.g. "IND-1051"
  patientName: string;
  patientEmail?: string;
  whatsappCountryCode: string;
  whatsappNumber: string;
  therapistName?: string;
  therapistEmail?: string;
  paymentStatus: PaymentStatusType;
  paymentExemptionReason?: string;
  feeAmount?: string;
  language: AppLanguage;
  recordedAt: string;
  depressionTest?: IndividualTestSummary;
  anxietyTest?: IndividualTestSummary;
  completionStatus?: TestCompletionLabel;
  overallStatus: 'Both Tests Completed' | 'Depression Test Only' | 'Anxiety Test Only' | 'Incomplete Test';
  riskAlert: boolean;
  notes?: string;
}
export type MicrophoneStatus = 'ready' | 'listening' | 'processing';

export interface PendingVoiceAnswer {
  optionId: number;
  optionNumber: number;
  optionText: string;
  transcript: string;
  score: number;
}
