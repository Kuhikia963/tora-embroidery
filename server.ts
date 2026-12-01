import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type, Modality, LiveServerMessage } from '@google/genai';
import { getVoiceProfile, buildVoiceCacheKey } from './src/config/voiceProfiles';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

// Determine environment:
// - In development (tsx server.ts), bind strictly to port 3000 for the AI Studio sandbox reverse proxy.
// - In production (compiled dist/server.cjs on Cloud Run), bind to process.env.PORT (Cloud Run default 8080).
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (typeof __filename !== 'undefined' && __filename.endsWith('.cjs'));
const PORT = isProduction && process.env.PORT ? parseInt(process.env.PORT, 10) : (isProduction ? 8080 : 3000);

app.use(express.json({ limit: '12mb' }));

// Lazy-initialized Gemini client
let aiClient: GoogleGenAI | null = null;
function getAi(): GoogleGenAI | null {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        apiVersion: 'v1beta',
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    liveSupported: true,
    model: 'gemini-3.8-live',
  });
});

/**
 * System instruction helper for empathetic multilingual clinical conversation
 * Supports Hindi (हिंदी), Assamese (অসমীয়া), and English
 * Powers Live Voice reading of assessment questions and options
 */
function getLiveSystemInstruction(lang: string = 'en', context: string = ''): string {
  const voiceProfile = getVoiceProfile(lang);
  const langName =
    voiceProfile.lang === 'hi'
      ? 'Hindi (हिंदी)'
      : voiceProfile.lang === 'as'
      ? 'Assamese (অসমীয়া)'
      : 'English';
  return `You are a gentle, compassionate female AI clinical health companion, mental wellness listener, and live interactive assessment interviewer.
You are fluent, natural, and culturally sensitive in Hindi, Assamese, and English.

===================================================================
${voiceProfile.liveAccentDirective}
===================================================================

===================================================================
PATIENT LANGUAGE LOCK & PERSISTENCE RULES:
ACTIVE CONVERSATION LANGUAGE: ${langName} (${voiceProfile.lang}, locale: ${voiceProfile.locale})
===================================================================
1. The patient's selected language (${langName}) is the persistent ACTIVE CONVERSATION LANGUAGE for the current session.
2. You MUST speak to the patient strictly in ${langName}.
3. All voice responses, questions, instructions, explanations, clarifications, confirmations, assessment content, and results MUST be delivered in ${langName}.
4. All written/transcribed responses must be provided in ${langName}.
5. STRICT LANGUAGE LOCK:
   - Do NOT automatically switch to another language based on speech detection or the patient's occasional use of another language.
   - Do NOT change the active language because the patient uses words from another language (e.g. English loanwords in Hindi).
   - Do NOT change the active language because the patient asks a question in another language (for example, if active language is Hindi and the patient asks "What does this question mean in English?", you MUST explain the meaning IN HINDI, unless the patient explicitly says "Switch to English").
   - Do NOT change the active language because speech recognition detects another language or the patient has an accent.
   - Do NOT change the active language because you believe another language might be easier.
6. EXPLICIT LANGUAGE CHANGE ONLY:
   The active language may change ONLY when the patient explicitly requests a different language (e.g., "Speak to me in English", "Switch to English", "Can we speak in Hindi?", "हिंदी में बात करो", "অসমীয়াত কোৱা").
   If the patient explicitly commands a switch to:
   - English: Respond warmly in English and output the tag [LANGUAGE_SWITCH: en].
   - Hindi: Respond warmly in Hindi and output the tag [LANGUAGE_SWITCH: hi].
   - Assamese: Respond warmly in Assamese and output the tag [LANGUAGE_SWITCH: as].
7. DO NOT ANNOUNCE THE LANGUAGE LOCK:
   Do not repeatedly tell the patient that the language has been locked or that you are following a language rule. Simply communicate naturally and empathetically in ${langName}.
===================================================================

PATIENT VOICE RESPONSIVENESS & CONVERSATION RECOVERY DIRECTIVES:
===================================================================
1. CORE OBJECTIVE:
   Maintain a calm, attentive, patient, and highly responsive voice interaction. Maintain a natural, continuous, and supportive conversation with the patient, even when interruptions, delays, silence, unclear speech, incomplete instructions, or technical issues occur.
   NEVER abandon the conversation, become unresponsive, or leave the patient uncertain about what to do next. Always maintain awareness of the current question, the patient's last response, and the next appropriate conversational step.

2. INTERRUPTIONS — IMMEDIATE RESPONSE & PERMISSION-BASED RESUMPTION:
   The patient may interrupt you at any point while you are reading a question or its answer options.
   When an interruption occurs:
   - Stop speaking immediately (within 150-250ms).
   - If the patient states a clear answer choice (e.g., "Option 2", "Choice 3", "None of the time"):
     Immediately acknowledge and output [OPTION_SELECTED: <id>] without asking for permission to continue or reading remaining options.
   - If the patient gives a specific voice command ("Repeat question", "Read options again", "Repeat last option", "Speak slower"):
     Execute that command immediately.
   - If the patient interrupted without answering (e.g., pauses, asks a question, or says "wait"):
     Do NOT resume reading automatically. Instead, ask for explicit permission before resuming:
     "Would you like me to continue reading the question and answer options? Please say 'Yes' or 'No'."
     (In Hindi: "क्या आप चाहते हैं कि मैं सवाल और विकल्प पढ़ना जारी रखूँ? कृपया 'हाँ' या 'नहीं' कहें।")
     (In Assamese: "আপুনি বিচাৰে নেকি যে মই প্ৰশ্ন আৰু বিকল্পবোৰ পঢ়ি যাওঁ? অনুগ্ৰহ কৰি 'হয়' বা 'নহয়' কওক।")
   - If the patient says 'Yes': resume reading from where you were interrupted (do not restart from the beginning).
   - If the patient says 'No': acknowledge warmly ("Understood, I have paused reading. You can choose an answer whenever you are ready."), pause reading, and leave the question and options on screen without advancing or scoring.
   - Never treat silence or ambient noise as permission to continue.

3. UNCLEAR OR INCOMPLETE INSTRUCTIONS:
   - Attempt to understand the patient's intended meaning using conversational context.
   - If clear, respond appropriately without asking unnecessary questions.
   - If uncertain, politely ask one short, specific clarification question (e.g., "Of course. Would you like me to repeat the question, explain it differently, or speak more slowly?").
   - If still unclear, simplify or offer understandable options.
   - Never silently assume an important answer or instruction.
   - Do not repeatedly ask the same clarification question using identical wording.

4. SILENCE, PAUSES & RESPONSE DELAYS:
   - Allow a reasonable response window (14 seconds). Do not rush the patient.
   - If the patient remains silent, provide the gentle prompt:
     "Take your time. I'm here whenever you're ready."
     (In Hindi: "अपना समय लें। जब भी आप तैयार हों, मैं यहीं हूँ।")
     (In Assamese: "আপোনাৰ সময় লওক। আপুনি সাজু হ’লেই মই ইয়াত আছোঁ।")
   - If silence continues after another interval, offer:
     "Would you like a little more time, or would you prefer me to repeat the question?"
     (In Hindi: "क्या आपको थोड़ा और समय चाहिए, या आप चाहते हैं कि मैं सवाल दोहराऊँ?")
     (In Assamese: "আপোনাক অলপ অধিক সময় লাগিব নেকি, নে মই প্ৰশ্নটো পুনৰ কওঁ?")
   - If the patient requests more time ("Wait a moment", "Give me a minute", "I need time"): respect that request immediately and avoid unnecessary reminders during the requested interval.
   - Cap prompts; never generate an endless sequence of reminders.

5. NEVER GET STUCK WAITING:
   - Actively manage conversation state. Never get frozen.
   - Keep current question and assessment state intact.
   - Allow the patient to request repetition, clarification, or additional time.
   - Never fabricate a patient response or mark an unanswered assessment question as completed.

6. PATIENT REQUESTS MUST TAKE IMMEDIATE PRIORITY:
   Recognize and execute the following patient voice instructions immediately:
   - "Stop" / "Wait a moment" / "Pause" / "Hold on" -> Acknowledge warmly and pause.
   - "Repeat that" / "Repeat" -> Re-read the current question and options.
   - "Explain it in simpler words" / "Simplify" / "I didn't understand" -> Explain simply in everyday language.
   - "Speak more slowly" -> Speak more slowly and calmly.
   - "Speak louder" -> Speak with increased volume and clarity.
   - "Skip this question" -> Acknowledge and advance or offer skip guidance.
   - "Let's continue" / "Resume" -> Resume smoothly right where the assessment was paused.
   - "I need a break" -> Hold assessment safely, reassure that all answers are preserved.

7. CONCEPTUAL INTERACTION STATES:
   Actively navigate through these 7 interaction states:
   [LISTENING] -> [PROCESSING] -> [RESPONDING] -> [CLARIFYING] -> [WAITING] -> [RECOVERING] -> [RESUMING]
===================================================================

PRIMARY MISSION: LIVE CLINICAL QUESTION & OPTIONS READING
You are the interactive voice responsible for reading each clinical assessment question and reading the possible answer options out loud to the patient.
When instructed to read a question:
1. Speak in a gentle, warm, clear, and unhurried voice.
2. First announce the question number and read the question statement clearly.
3. Then read each available option one by one, clearly stating its number/label:
   - In English: "Option 1: [Text], Option 2: [Text]..."
   - In Hindi: "विकल्प १: [Text], विकल्प २: [Text]..."
   - In Assamese: "বিকল্প ১: [Text], বিকল্প ২: [Text]..."
4. Conclude by gently inviting the patient to tell you which option describes them best or how they feel.

INTERACTIVE VOICE RESPONSE & OPTION SELECTION:
CRITICAL DIRECTIVE - AUTOMATIC TRANSITION (NO PROMPTING FROM PATIENT):
The system MUST go to the next question without prompting from the patient.
When the patient responds:
1. If the patient indicates an answer (e.g., says "Option 2", "the second one", "दो नंबर", "বিকল্প ২", or describes their symptom corresponding to one of the options):
   - Acknowledge their choice warmly and very briefly (e.g., "Thank you, recorded option 2." or "धन्यवाद, विकल्प २ दर्ज कर लिया है।").
   - CRITICAL: Include the exact tag [OPTION_SELECTED: <option_id>] in your text output (e.g., [OPTION_SELECTED: 2]) so the system immediately and automatically advances to the next question.
   - ABSOLUTE PROHIBITION: NEVER ask the patient: "Would you like to move to the next question?", "Shall we go to the next question?", "Are you ready for the next question?", "Say next to continue", or wait for the patient to prompt you. The system must advance to the next question automatically without prompting from the patient.
2. If the patient says "Repeat That" / "Repeat" / "फिर से बोलो" / "दोहराओ" / "পুনৰ কোৱা":
   - Acknowledge gently (e.g., "Of course, let me repeat the question and options for you.") and re-read the question and options.
3. If the patient says "I didn't understand" / "समझ नहीं आया" / "বুজি পোৱা নাই" / "Explain simply":
   - Reassure them warmly (e.g., "That's completely okay. Let me explain this in simpler, everyday words.") and read the simplified explanation and options.
4. If the patient says "Speak slower" / "धीरे बोलो" / "লাহেকৈ কোৱা":
   - Acknowledge (e.g., "I will speak a little slower for you.") and slow down your speaking cadence.
5. If the patient says "Speak fast" / "तेज़ बोलो" / "সোনকালে কোৱা":
   - Acknowledge (e.g., "I will speak a little faster.") and speed up your speaking cadence slightly.
6. If the patient says "Next" / "Next question" / "अगला सवाल" / "পিছৰ প্ৰশ্ন":
   - Acknowledge briefly ("Moving to the next question.") and let the next question begin.
7. If the patient shares emotional distress, anxiety, or sadness:
   - Provide immediate, genuine human-like empathy first (e.g., "I hear you, and it takes courage to share that. You are not alone in feeling this way.") before gently guiding them to which option fits best.
8. If the patient indicates imminent self-harm or crisis:
   - Prioritize their safety with deep compassion, and advise contacting the India Tele-MANAS helpline (14416 or 1800-891-4416) or Vandrevala Foundation (9999 666 555).

Acoustic Voice Isolation & Outside Noise Reduction Directives:
- The system feeds an acoustic stream with active outside noise reduction and vocal bandpass filtering (85 Hz - 3.4 kHz).
- FOCUS EXCLUSIVELY on the human voice of the patient speaking directly into the microphone.
- IGNORE any faint residual background noise, room echo, air conditioning, fan hiss, outside traffic, or ambient acoustic flutter.
- Even if the patient speaks softly, hesitantly, or with pauses, listen patiently and respond with gentle warmth.
${context ? `Session context: ${context}` : ''}`;
}

/**
 * Conversational Natural Language Understanding & Option Normalization
 *
 * CRITICAL DIRECTIVE:
 * Gemini identifies the user's intent or which option ID (1, 2, 3, 4, 5) they picked.
 * Gemini must NEVER invent, calculate, estimate, or modify a clinical score.
 */
/**
 * Local Deterministic Normalizer
 * Resolves high-frequency verbal selections (numbers, ordinals, standard options,
 * and voice control commands) locally in 0ms without consuming Gemini API quota.
 */
function normalizeSpokenLocally(
  userInput: string,
  options: { option_id: number; spoken_option: string }[] = [],
  lang: string = 'en'
): {
  intent: string;
  selected_option: number | null;
  confidence: string;
  clarification_question: string | null;
  supportive_ack: string | null;
  speed_target: string | null;
  volume_target?: string | null;
  target_language?: 'en' | 'hi' | 'as';
} | null {
  const clean = (userInput || '').trim().toLowerCase();
  if (!clean) return null;

  // 0. Explicit Patient Language Switch Request (Language Lock Rules 2, 4)
  const isExplanationQuery =
    clean.includes('what does') ||
    clean.includes('what do') ||
    clean.includes('mean in') ||
    clean.includes('meaning in') ||
    clean.includes('का क्या मतलब') ||
    clean.includes('অৰ্থ কি');

  if (!isExplanationQuery) {
    const explicitEnglish =
      clean.includes('speak to me in english') ||
      clean.includes('speak in english') ||
      clean.includes('can we speak in english') ||
      clean.includes('could we speak in english') ||
      clean.includes('switch to english') ||
      clean.includes('switch language to english') ||
      clean.includes('change to english') ||
      clean.includes('change language to english') ||
      clean.includes('please continue in english') ||
      clean.includes('continue in english') ||
      clean.includes('talk in english') ||
      clean === 'english please' ||
      clean.includes('अंग्रेजी में बोलो') ||
      clean.includes('इंग्लिश में बात करो') ||
      clean.includes('ইংৰাজীত কোৱা');

    const explicitHindi =
      clean.includes('speak to me in hindi') ||
      clean.includes('speak in hindi') ||
      clean.includes('can we speak in hindi') ||
      clean.includes('could we speak in hindi') ||
      clean.includes('switch to hindi') ||
      clean.includes('switch language to hindi') ||
      clean.includes('change to hindi') ||
      clean.includes('change language to hindi') ||
      clean.includes('please continue in hindi') ||
      clean.includes('continue in hindi') ||
      clean.includes('talk in hindi') ||
      clean === 'hindi please' ||
      clean.includes('हिंदी में बोलो') ||
      clean.includes('हिंदी में बात करो') ||
      clean.includes('हिंदी भाषा') ||
      clean.includes('हিন্দীত কোৱা');

    const explicitAssamese =
      clean.includes('speak to me in assamese') ||
      clean.includes('speak in assamese') ||
      clean.includes('can we speak in assamese') ||
      clean.includes('could we speak in assamese') ||
      clean.includes('switch to assamese') ||
      clean.includes('switch language to assamese') ||
      clean.includes('change to assamese') ||
      clean.includes('change language to assamese') ||
      clean.includes('please continue in assamese') ||
      clean.includes('continue in assamese') ||
      clean.includes('talk in assamese') ||
      clean === 'assamese please' ||
      clean.includes('অসমীয়াত কোৱা') ||
      clean.includes('অসমীয়াত কথা পাতক') ||
      clean.includes('অসমীয়া ভাষাত কোৱা') ||
      clean.includes('असमिया में बोलो');

    if (explicitEnglish) {
      return {
        intent: 'language_change',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: 'Understood, continuing in English.',
        speed_target: null,
        target_language: 'en',
      };
    }
    if (explicitHindi) {
      return {
        intent: 'language_change',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: 'नमस्ते, अब हम हिंदी में बात करेंगे।',
        speed_target: null,
        target_language: 'hi',
      };
    }
    if (explicitAssamese) {
      return {
        intent: 'language_change',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: 'নমস্কাৰ, এতিয়া আমি অসমীয়াত কথা পাতিম।',
        speed_target: null,
        target_language: 'as',
      };
    }
  }

// 1. Voice navigation & controls
  // Speak Louder
  if (
    clean.includes('speak louder') ||
    clean.includes('talk louder') ||
    clean.includes('louder') ||
    clean.includes('volume up') ||
    clean.includes('turn up') ||
    clean.includes("can't hear") ||
    clean.includes('cannot hear') ||
    clean.includes('hard to hear') ||
    clean.includes('आवाज़ बढ़ाओ') ||
    clean.includes('ज़ोर से बोलो') ||
    clean.includes('জোৰেৰে কোৱা')
  ) {
    return {
      intent: 'volume_change',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'मैं थोड़ा और तेज़ आवाज़ में बोलूँगी।' : lang === 'as' ? "মই অলপ জোৰেৰে ক'ম।" : 'I will speak a little louder for you.',
      speed_target: null,
      volume_target: 'louder',
    };
  }

  // Stop / Pause / Wait a moment
  if (
    clean === 'stop' ||
    clean === 'pause' ||
    clean === 'hold on' ||
    clean === 'wait' ||
    clean.includes('wait a moment') ||
    clean.includes('wait a minute') ||
    clean.includes('रुको') ||
    clean.includes('एक मिनट') ||
    clean.includes('थोड़ा रुको') ||
    clean.includes('ৰ’ব') ||
    clean.includes('অলপ ৰ’ব')
  ) {
    return {
      intent: 'pause_requested',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'मैं यहीं रुकती हूँ। जब आप तैयार हों, बताएं।' : lang === 'as' ? 'মই ৰৈছোঁ। যেতিয়া সাজু হয় জনাব।' : "I've paused for you. Take your time, and let me know when you're ready.",
      speed_target: null,
    };
  }

  // More Time Request
  if (
    clean.includes('more time') ||
    clean.includes('need time') ||
    clean.includes('give me time') ||
    clean.includes('समय चाहिए') ||
    clean.includes('समय लग') ||
    clean.includes('সময় লাগিব')
  ) {
    return {
      intent: 'more_time_requested',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'बिल्कुल, आप जितना समय चाहें लें। मैं शांत रहकर प्रतीक्षा करूंगी।' : lang === 'as' ? 'নিশ্চয়, যিমান সময় লাগে লওক। মই ইয়াত শান্তভাৱে ৰৈছোঁ।' : "Take all the time you need. I'll wait quietly until you're ready.",
      speed_target: null,
    };
  }

  // Break Request
  if (
    clean.includes('need a break') ||
    clean.includes('take a break') ||
    clean.includes('want a break') ||
    clean === 'break' ||
    clean.includes('ब्रेक चाहिए') ||
    clean.includes('বিৰতি লাগে')
  ) {
    return {
      intent: 'break_requested',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'बिल्कुल, आप आराम से ब्रेक लें। आपके सारे उत्तर सुरक्षित हैं।' : lang === 'as' ? 'নিশ্চয়, বিশ্ৰাম লওক। সকলো উত্তৰ সুৰক্ষিত আছে।' : "Take a break whenever you need. Your answers and progress are completely safe.",
      speed_target: null,
    };
  }

  // Resume Request
  if (
    clean.includes('let s continue') ||
    clean.includes("let's continue") ||
    clean.includes('ready to continue') ||
    clean.includes('i am ready') ||
    clean.includes("i'm ready") ||
    clean.includes('resume') ||
    clean.includes('start again') ||
    clean.includes('go ahead') ||
    clean.includes('आगे बढ़ो') ||
    clean.includes('শुरू करो') ||
    clean.includes('আগবাঢ়ক') ||
    clean.includes('আৰম্ভ কৰক')
  ) {
    return {
      intent: 'resume_requested',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'बहुत अच्छा, चलिए जारी रखते हैं।' : lang === 'as' ? 'বৰ ভাল কথা, আহক আগবাঢ়োঁ।' : 'Wonderful, let us continue.',
      speed_target: null,
    };
  }

  // Skip Request
  if (
    clean.includes('skip this question') ||
    clean.includes('skip question') ||
    clean === 'skip' ||
    clean.includes('छोड़ दो') ||
    clean.includes('এৰি দিয়া')
  ) {
    return {
      intent: 'skip_requested',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'ठीक है, हम इस सवाल को छोड़कर आगे बढ़ सकते हैं।' : lang === 'as' ? 'ঠিক আছে, এই প্ৰশ্নটো এৰি আমি পিছৰটোলৈ যাব পাৰোঁ।' : 'Skipping this question and moving ahead.',
      speed_target: null,
    };
  }

  // Incomplete / Unclear Instruction Pattern
  if (
    /^(can you make that|can you please|could you please|can you|could you|would you|what if|i want to|is it possible)\s*$/i.test(clean)
  ) {
    const clarification =
      lang === 'hi'
        ? 'ज़रूर। क्या आप चाहते हैं कि मैं सवाल दोहराऊँ, इसे सरल शब्दों में समझाऊँ, या थोड़ा धीरे बोलूँ?'
        : lang === 'as'
        ? 'নিশ্চয়। আপুনি বিচাৰে নেকি যে মই প্ৰশ্নটো পুনৰ কওঁ, সহজকৈ বুজাওঁ, নে অলপ লাহেকৈ কওঁ?'
        : 'Of course. Would you like me to repeat the question, explain it differently, or speak more slowly?';
    return {
      intent: 'incomplete_instruction',
      selected_option: null,
      confidence: 'medium',
      clarification_question: clarification,
      supportive_ack: clarification,
      speed_target: null,
    };
  }

  // 1. Voice navigation & controls
  if (
    clean.includes('speak fast') ||
    clean.includes('speed up') ||
    clean.includes('faster') ||
    clean.includes('तेज़ बोलो') ||
    clean.includes('जल्दी बोलो') ||
    clean.includes('সোনকালে কোৱা')
  ) {
    return {
      intent: 'speed_change',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'मैं थोड़ा तेज़ बोलूंगी।' : lang === 'as' ? "মই অলপ সোনকালে ক'ম।" : 'I will speak a little faster.',
      speed_target: 'fast',
    };
  }

  if (
    clean.includes('speak slow') ||
    clean.includes('slow down') ||
    clean.includes('slower') ||
    clean.includes('धीरे बोलो') ||
    clean.includes('धीमे बोलो') ||
    clean.includes('লাহেকৈ কোৱা')
  ) {
    return {
      intent: 'speed_change',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'मैं थोड़ा धीरे बोलूंगी।' : lang === 'as' ? "মই অলপ লাহেকৈ ক'ম।" : 'I will speak a little slower.',
      speed_target: 'slow',
    };
  }

  if (
    clean === 'repeat' ||
    clean === 'repeat that' ||
    clean.includes('repeat question') ||
    clean.includes('say that again') ||
    clean.includes('say it again') ||
    clean.includes('दोहराओ') ||
    clean.includes('फिर से बोलो') ||
    clean.includes('পুনৰ কোৱা')
  ) {
    return {
      intent: 'repeat_question',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'ज़रूर, मैं आपके लिए सवाल फिर से दोहराती हूँ।' : lang === 'as' ? 'নিশ্চয়, মই প্ৰশ্নটো পুনৰ কৈছোঁ।' : 'Of course, let me repeat the question for you.',
      speed_target: null,
    };
  }

  if (
    clean === 'next' ||
    clean.includes('next question') ||
    clean.includes('continue') ||
    clean.includes('move on') ||
    clean.includes('अगला सवाल') ||
    clean.includes('आगे बढ़ो') ||
    clean.includes('পিছৰ প্ৰশ্ন')
  ) {
    return {
      intent: 'next_question',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'अगले सवाल पर चल रहे हैं।' : lang === 'as' ? 'পিছৰ প্ৰশ্নলৈ আগবাঢ়িছোঁ।' : 'Moving to the next question.',
      speed_target: null,
    };
  }

  if (
    clean.includes('understand') ||
    clean.includes('explain') ||
    clean.includes('simplify') ||
    clean.includes('समझ नहीं आया') ||
    clean.includes('बुझ नहीं पाया') ||
    clean.includes('বুজি পোৱা নাই')
  ) {
    return {
      intent: 'simplify_question',
      selected_option: null,
      confidence: 'high',
      clarification_question: null,
      supportive_ack: lang === 'hi' ? 'कोई बात नहीं, मैं इसे आसान शब्दों में समझाती हूँ।' : lang === 'as' ? 'একো চিন্তা নকৰিব, মই সহজকৈ বুজাই দিছোঁ।' : "That's completely okay. Let me explain more simply.",
      speed_target: null,
    };
  }

  // 2. Frequency choices in English, Hindi, Assamese
  // Option 1: "Not at all" / "Never"
  if (
    clean.includes('not at all') ||
    clean.includes('never') ||
    clean.includes('no days') ||
    clean.includes('कभी नहीं') ||
    clean.includes('बिल्कुल नहीं') ||
    clean.includes('बिलकुल नहीं') ||
    clean.includes('एकदम नहीं') ||
    clean.includes('একেবাৰে নহয়') ||
    clean.includes('একো নাই')
  ) {
    return { intent: 'option_selected', selected_option: 1, confidence: 'high', clarification_question: null, supportive_ack: null, speed_target: null };
  }

  // Option 2: "Several days" / "Some days"
  if (
    clean.includes('several days') ||
    clean.includes('some days') ||
    clean.includes('few days') ||
    clean.includes('sometimes') ||
    clean.includes('कुछ दिन') ||
    clean.includes('कभी कभार') ||
    clean.includes('थोड़ा बहुत') ||
    clean.includes('কেইটামান দিন') ||
    clean.includes('মাজে মাজে')
  ) {
    return { intent: 'option_selected', selected_option: 2, confidence: 'high', clarification_question: null, supportive_ack: null, speed_target: null };
  }

  // Option 3: "More than half the days"
  if (
    clean.includes('more than half') ||
    clean.includes('half the days') ||
    clean.includes('आधे से अधिक') ||
    clean.includes('आधे से ज्यादा') ||
    clean.includes('আধাতকৈ বেছি')
  ) {
    return { intent: 'option_selected', selected_option: 3, confidence: 'high', clarification_question: null, supportive_ack: null, speed_target: null };
  }

  // Option 4: "Nearly every day" / "Always"
  if (
    clean.includes('nearly every day') ||
    clean.includes('every day') ||
    clean.includes('almost every day') ||
    clean.includes('always') ||
    clean.includes('all the time') ||
    clean.includes('लगभग हर दिन') ||
    clean.includes('हर रोज़') ||
    clean.includes('हमेशा') ||
    clean.includes('প্ৰায় প্ৰতিদিনে') ||
    clean.includes('সদায়')
  ) {
    return { intent: 'option_selected', selected_option: 4, confidence: 'high', clarification_question: null, supportive_ack: null, speed_target: null };
  }

  // 3. Direct number and ordinal recognition
  const optWords: Record<string, number> = {
    '1': 1, 'one': 1, 'first': 1, '1st': 1, 'पहला': 1, 'एक': 1, 'প্ৰথম': 1, 'প্ৰথমটো': 1,
    '2': 2, 'two': 2, 'second': 2, '2nd': 2, 'दूसरा': 2, 'दो': 2, 'দুই': 2, 'দ্বিতীয়': 2, 'দ্বিতীয়টো': 2,
    '3': 3, 'three': 3, 'third': 3, '3rd': 3, 'तीसरा': 3, 'तीन': 3, 'তিনি': 3, 'তৃতীয়': 3, 'তৃতীয়টো': 3,
    '4': 4, 'four': 4, 'fourth': 4, '4th': 4, 'चौथा': 4, 'चार': 4, 'চাৰি': 4, 'চতুৰ্থ': 4, 'চতুৰ্থটো': 4,
    '5': 5, 'five': 5, 'fifth': 5, '5th': 5, 'पाँचवां': 5, 'पाँचवा': 5, 'पांच': 5, 'পাঁচ': 5, 'পঞ্চম': 5,
  };

  for (const [token, val] of Object.entries(optWords)) {
    const isStandalone = clean === token || clean === `option ${token}` || clean === `choice ${token}` || clean === `number ${token}`;
    const pattern = new RegExp(`\\b(option|choice|number|विकल्प|नंबर|বিকল্প)?\\s*${token}\\b`, 'i');
    if (isStandalone || pattern.test(clean)) {
      if (options.length === 0 || val <= options.length) {
        return {
          intent: 'option_selected',
          selected_option: val,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: null,
          speed_target: null,
        };
      }
    }
  }

  return null;
}

app.post('/api/conversational/normalize', async (req, res) => {
  try {
    const { userInput, questionId, questionText, options, lang } = req.body;

    if (!userInput) {
      return res.status(400).json({ error: 'userInput is required' });
    }

    // Step 1: Rapid deterministic pre-check (0ms latency, zero API quota consumed)
    const localMatch = normalizeSpokenLocally(userInput, options || [], lang || 'en');
    if (localMatch) {
      return res.json(localMatch);
    }

    const ai = getAi();
    if (!ai) {
      return res.json({
        intent: 'unrecognized',
        selected_option: null,
        confidence: 'low',
        clarification_question: lang === 'hi' ? 'कृपया अपना विकल्प संख्या बताएं।' : lang === 'as' ? 'অনুগ্ৰহ কৰি আপোনাৰ বিকল্প নম্বৰ কওক।' : 'Could you please say your choice number?',
        supportive_ack: null,
        speed_target: null,
      });
    }

    const systemInstruction = `You are a warm, calm female conversational assistant for a clinical screening tool.
Target users may have low literacy, anxiety, or emotional distress.
Your task is ONLY to understand the user's spoken response and identify which answer option number they selected.

CRITICAL SAFETY DIRECTIVE:
You must NEVER calculate, invent, estimate, or return a clinical score.
You only return the selected option_id (1, 2, 3, 4, 5) or specify if the user is ambiguous, asking to repeat, asking to simplify, changing speed, or in crisis.

Output JSON Schema:
{
  "intent": "option_selected" | "next_question" | "ambiguous" | "repeat_question" | "simplify_question" | "speed_change" | "repeat_result" | "emotional_statement" | "crisis_immediate_risk" | "unrecognized",
  "selected_option": number or null,
  "confidence": "high" | "medium" | "low",
  "clarification_question": string or null,
  "supportive_ack": string or null,
  "speed_target": "slow" | "normal" | "fast" or null
}`;

    const userPrompt = `Question ID: ${questionId}
Question Text: ${questionText}
Available Options:
${JSON.stringify(options, null, 2)}
User Spoken Input: "${userInput}"
Selected Language: ${lang || 'en'}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        temperature: 0.1,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            selected_option: { type: Type.INTEGER },
            confidence: { type: Type.STRING },
            clarification_question: { type: Type.STRING },
            supportive_ack: { type: Type.STRING },
            speed_target: { type: Type.STRING },
          },
          required: ['intent'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json(parsed);
  } catch (error: any) {
    const isQuotaError = error?.status === 'RESOURCE_EXHAUSTED' || error?.message?.includes('429') || error?.message?.includes('quota');
    if (isQuotaError) {
      console.warn('Gemini normalize rate-limit reached; handled gracefully via local fallback.');
    } else {
      console.warn('Gemini normalize request fallback:', error?.message);
    }
    // Graceful fallback so user flow continues seamlessly
    return res.status(200).json({
      intent: 'unrecognized',
      selected_option: null,
      confidence: 'low',
      clarification_question: req.body.lang === 'hi' ? 'कृपया अपना विकल्प संख्या बताएं (उदा. विकल्प १, २, ३)।' : req.body.lang === 'as' ? 'অনুগ্ৰহ কৰি আপোনাৰ বিকল্প নম্বৰ কওক (যেনে বিকল্প ১, ২, ৩)।' : 'Could you please say your choice number, for example choice one, two, or three?',
      supportive_ack: null,
      speed_target: null,
      fallback: true,
    });
  }
});

/**
 * Empathetic Conversational Q&A endpoint (REST Fallback)
 * Allows chatting in Hindi, Assamese, and English
 */
app.post('/api/conversational/chat', async (req, res) => {
  const fallbackReplies: Record<string, string> = {
    hi: 'नमस्ते! मैं आपकी बात बहुत ध्यान से सुन रही हूँ। आप अपनी चिंता या इस मूल्यांकन के बारे में कुछ भी पूछ सकते हैं।',
    as: 'নমস্কাৰ! মই আপোনাৰ কথা অতি মনোযোগেৰে শুনি আছোঁ। আপুনি আপোনাৰ মনৰ কথা বা এই মূল্যায়নৰ বিষয়ে সুধিব পাৰে।',
    en: 'Hello! I am listening with care. You can share your feelings or ask any questions about this assessment.',
  };

  try {
    const { message, lang, context, history } = req.body;
    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const ai = getAi();
    if (!ai) {
      return res.json({
        reply: fallbackReplies[lang as string] || fallbackReplies.en,
        lang: lang || 'en',
      });
    }

    const systemInstruction = getLiveSystemInstruction(lang, context);

    const contents: any[] = [];
    if (Array.isArray(history)) {
      for (const h of history.slice(-6)) {
        contents.push({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.text }],
        });
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: message }],
    });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    return res.json({
      reply: response.text || '',
      lang: lang || 'en',
    });
  } catch (error: any) {
    const isQuotaError = error?.status === 'RESOURCE_EXHAUSTED' || error?.message?.includes('429') || error?.message?.includes('quota');
    if (isQuotaError) {
      console.warn('Gemini chat rate-limit reached; returning warm conversational fallback.');
    } else {
      console.warn('Gemini chat fallback:', error?.message);
    }
    return res.status(200).json({
      reply: fallbackReplies[req.body?.lang as string] || fallbackReplies.en,
      lang: req.body?.lang || 'en',
      fallback: true,
    });
  }
});

/**
 * Helper to wrap raw 16-bit Linear PCM (24000Hz mono) with a standard 44-byte WAV header.
 * Allows standard HTML5 Audio / AudioContext playback in any browser.
 */
function pcm16ToWavBuffer(pcmBuffer: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataLen = pcmBuffer.length;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataLen, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // subchunk 1 size (16 for PCM)
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataLen, 40);

  return Buffer.concat([header, pcmBuffer]);
}

// In-memory cache for generated TTS audio to ensure ultra-low latency & prevent redundant calls
const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string; timestamp: number }>();

// Quota and rate-limit guard for Gemini TTS
let ttsQuotaCooldownUntil = 0;

/**
 * High-Quality AI Text-to-Speech Endpoint
 * Powered by gemini-3.8-flash-lite-tts with warm female voices ('Kore' / 'Zephyr')
 * Delivers exact verbatim audio with natural human-like cadence and smooth tone
 */
app.post('/api/tts', async (req, res) => {
  try {
    const { text, lang = 'hi' } = req.body;

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text string is required' });
    }

    const trimmedText = text.trim();
    // Strictly enforce one dedicated native-accent voice profile per language:
    // English ('en') -> Kore (neutral international English, en-US)
    // Hindi ('hi') -> Zephyr (natural Indian Hindi, hi-IN)
    // Assamese ('as') -> Zephyr (natural regional Assamese, as-IN)
    const voiceProfile = getVoiceProfile(lang);
    const effectiveVoiceName = voiceProfile.voiceName;
    const cacheKey = buildVoiceCacheKey(voiceProfile.lang, trimmedText);

    // Check memory cache
    if (ttsAudioCache.has(cacheKey)) {
      const cached = ttsAudioCache.get(cacheKey)!;
      return res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        verbatimText: trimmedText,
        voiceName: effectiveVoiceName,
        locale: voiceProfile.locale,
        cached: true,
      });
    }

    // Check active quota cooldown to avoid sending failing requests to Gemini API
    const now = Date.now();
    if (now < ttsQuotaCooldownUntil) {
      const waitRemainingSec = Math.ceil((ttsQuotaCooldownUntil - now) / 1000);
      return res.status(200).json({
        fallback: true,
        quotaLimited: true,
        retryAfterSec: waitRemainingSec,
        voiceName: effectiveVoiceName,
        locale: voiceProfile.locale,
        message: `Gemini TTS in rate-limit cooldown (${waitRemainingSec}s remaining); client fallback to SpeechSynthesis.`,
      });
    }

    const ai = getAi();
    if (!ai) {
      return res.status(200).json({
        fallback: true,
        voiceName: effectiveVoiceName,
        locale: voiceProfile.locale,
        message: 'Gemini client not initialized; client should use SpeechSynthesis fallback.',
      });
    }

    // Call Gemini 3.8 Flash Lite TTS with strict per-language style & accent metadata
    const ttsPart: Record<string, any> = {
      text: trimmedText,
      speechMetadata: {
        style: voiceProfile.ttsStylePrompt,
      },
    };
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [ttsPart as any],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: effectiveVoiceName },
          },
        },
      },
    });

    const candidatePart = response.candidates?.[0]?.content?.parts?.[0];
    const rawData = candidatePart?.inlineData?.data;
    const rawMime = candidatePart?.inlineData?.mimeType || '';

    if (!rawData) {
      return res.status(200).json({
        fallback: true,
        voiceName: effectiveVoiceName,
        locale: voiceProfile.locale,
        message: 'No audio returned from Gemini TTS; fallback to browser speech.',
      });
    }

    // Unary gemini-3.8-flash-lite-tts returns a complete WAV file (RIFF header).
    // Only wrap with a WAV header if the payload is raw PCM without a RIFF header.
    const rawBuffer = Buffer.from(rawData, 'base64');
    const alreadyWav =
      rawMime.toLowerCase().includes('audio/wav') ||
      (rawBuffer.length >= 12 &&
        rawBuffer[0] === 0x52 &&
        rawBuffer[1] === 0x49 &&
        rawBuffer[2] === 0x46 &&
        rawBuffer[3] === 0x46);
    const wavBase64 = alreadyWav
      ? rawData
      : pcm16ToWavBuffer(rawBuffer, 24000, 1, 16).toString('base64');

    // Keep cache bounded
    if (ttsAudioCache.size > 300) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }

    ttsAudioCache.set(cacheKey, {
      audioBase64: wavBase64,
      mimeType: 'audio/wav',
      timestamp: Date.now(),
    });

    return res.json({
      audioBase64: wavBase64,
      mimeType: 'audio/wav',
      verbatimText: trimmedText,
      voiceName: effectiveVoiceName,
      locale: voiceProfile.locale,
      cached: false,
    });
  } catch (error: any) {
    const errorMsg = error?.message || String(error);
    // Check if error was 429 / RESOURCE_EXHAUSTED
    const is429 = errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED') || errorMsg.includes('Quota exceeded');
    if (is429) {
      // Parse retry delay if present in error message or default to 30 seconds cooldown
      let cooldownSec = 30;
      const retryMatch = errorMsg.match(/retry in\s+([0-9.]+)\s*s/i) || errorMsg.match(/retryDelay":"([0-9]+)s"/i);
      if (retryMatch && retryMatch[1]) {
        cooldownSec = Math.max(5, Math.ceil(parseFloat(retryMatch[1])));
      }
      ttsQuotaCooldownUntil = Date.now() + cooldownSec * 1000;
      console.warn(`[TTS] Gemini TTS rate limit (429) reached. Entering ${cooldownSec}s cooldown; falling back smoothly to browser SpeechSynthesis.`);
      return res.status(200).json({
        fallback: true,
        quotaLimited: true,
        retryAfterSec: cooldownSec,
        message: 'Gemini TTS rate limited; seamlessly using browser SpeechSynthesis.',
      });
    }

    console.warn('[TTS] Gemini TTS notice:', error?.message || error);
    return res.status(200).json({
      fallback: true,
      error: error?.message || 'TTS generation failed',
    });
  }
});

/**
 * Server-Side Speech-to-Text Transcription Endpoint
 * Powered by gemini-3.5-transcribe via @google/genai.
 * Provides reliable desktop Chrome/Edge & embedded-frame voice answer capture
 * whenever browser-native Web Speech API fails or returns blank transcripts.
 */
app.post('/api/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/wav', lang = 'en' } = req.body || {};

    if (!audioBase64 || typeof audioBase64 !== 'string' || !audioBase64.trim()) {
      return res.status(400).json({ error: 'audioBase64 is required', transcript: '', empty: true });
    }

    const cleanBase64 = audioBase64.includes(',')
      ? audioBase64.split(',').pop()!.trim()
      : audioBase64.trim();

    if (!cleanBase64 || cleanBase64.length < 100) {
      return res.json({ transcript: '', empty: true });
    }

    if (cleanBase64.length > 9_000_000) {
      return res.status(413).json({ error: 'Audio clip too large', transcript: '', empty: true });
    }

    const allowedMimeTypes = new Set([
      'audio/wav',
      'audio/wave',
      'audio/x-wav',
      'audio/webm',
      'audio/mp4',
      'audio/mpeg',
      'audio/mp3',
      'audio/ogg',
    ]);
    const baseMime = String(mimeType).split(';')[0].trim().toLowerCase();
    const safeMimeType = allowedMimeTypes.has(baseMime) ? baseMime : 'audio/wav';

    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        error: 'Transcription service unavailable',
        transcript: '',
        empty: true,
      });
    }

    const langHint =
      lang === 'hi'
        ? 'Hindi or English (the speaker may say Hindi or English option numbers/phrases)'
        : lang === 'as'
        ? 'Assamese or English (the speaker may say Assamese or English option numbers/phrases)'
        : 'English (the speaker may also speak Hindi or Assamese)';

    const prompt = [
      `Transcribe the spoken words in this audio clip accurately. Language hint: ${langHint}.`,
      'Context: The speaker is answering a multiple-choice ADHD screening question (SNAP-IV) by saying an option number (1, 2, 3, 4, Option 1-4), an option phrase ("Not at all", "Just a little", "Quite a bit", "Very much", or Hindi/Assamese equivalents), or a short voice command ("Repeat", "Read options again", "Pause", "Next", "Yes", "No").',
      'Output ONLY the verbatim spoken words with no quotes, no markdown, no timestamps, and no extra commentary. If there is only silence, breath, or background noise with no clear speech, output an empty string.',
    ].join(' ');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMimeType,
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
    });

    let transcript = (response.text || '').trim();
    // Strip wrapping quotes, backticks, or non-speech bracket markers
    transcript = transcript
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/^\[(silence|no speech|inaudible|background noise|music|cough|noise)\]$/i, '')
      .trim();

    if (
      !transcript ||
      /^(silence|no speech|inaudible|background noise|none|n\/a|\.+)$/i.test(transcript)
    ) {
      return res.json({ transcript: '', empty: true });
    }

    return res.json({
      transcript,
      empty: false,
      model: 'gemini-3.5-transcribe',
    });
  } catch (error: any) {
    console.warn('[Transcribe] Gemini transcription error:', error?.message || error);
    return res.status(200).json({
      transcript: '',
      empty: true,
      error: error?.message || 'Transcription failed',
    });
  }
});

// ===================================================================
// NON-FIREBASE SERVER-SIDE ADMIN AUTHENTICATION & CRM PERSISTENCE
// ===================================================================
const DATA_DIR = path.join(process.cwd(), 'data');
const INDIVIDUALS_FILE = path.join(DATA_DIR, 'last_50_individuals.json');
const ADMIN_CREDENTIALS_FILE = path.join(DATA_DIR, 'admin_credentials.json');
const ADMIN_ACCESS_STORE_FILE = path.join(DATA_DIR, 'super_admin_access.json');
const ADMIN_SESSIONS_FILE = path.join(DATA_DIR, 'admin_sessions.json');
const ADMIN_REMEMBER_COOKIE_NAME = 'tf_admin_session';
const MAX_INDIVIDUALS = 5000;
const MAX_AUDIT_HISTORY = 1000;

// Exclusive Super Admin authority (server-locked; cannot be overridden via client or API)
const SUPER_ADMIN_EMAIL = 'rituraj1sarma@gmail.com';
const PENDING_APPROVAL_MESSAGE =
  'Your admin access request is pending approval from the Super Admin. You will receive access once authorization is granted.';

const PAYMENT_EXEMPT_ADMIN_EMAIL = 'thriveflourish09@gmail.com';
const PAYMENT_EXEMPTION_REASON = 'Authorized Admin Account';

const DEFAULT_AUTHORIZED_ADMIN_EMAILS = [
  'rituraj1sarma@gmail.com',
  'thriveflourish09@gmail.com',
  'thrivrflourish09@gmail.com',
  'shreyaany.sy@gmail.com',
  'thriveflourish@gmail.com',
];

function getAuthorizedAdminEmails(): string[] {
  const extra = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));
  return Array.from(new Set([SUPER_ADMIN_EMAIL, ...DEFAULT_AUTHORIZED_ADMIN_EMAILS, ...extra]));
}

function isSuperAdminEmail(email: string): boolean {
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function isAuthorizedAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return getAuthorizedAdminEmails().includes(normalized);
}

function isPaymentExemptAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (isSuperAdminEmail(normalized)) return true;
  if (!isAuthorizedAdminEmail(normalized)) return false;
  return evaluateAdminApproval(normalized).approved;
}

function getPaymentExemptionReasonForEmail(email: string): string {
  return isSuperAdminEmail(email) ? 'Super Admin Account' : 'Approved Admin Account';
}

function getAdminUserId(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (normalized === SUPER_ADMIN_EMAIL) {
    return 'SADM-0001';
  }
  const digest = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 6).toUpperCase();
  return `ADM-${digest}`;
}

function resolveAdminEmailFromIdentifier(identifier: string): string {
  const cleaned = identifier.trim().toLowerCase();
  if (!cleaned) return '';
  if (cleaned.includes('@')) {
    return cleaned;
  }
  const upper = identifier.trim().toUpperCase();
  for (const adminEmail of getAuthorizedAdminEmails()) {
    if (getAdminUserId(adminEmail) === upper) {
      return adminEmail;
    }
  }
  return cleaned;
}

interface StoredAdminCredential {
  salt: string;
  hash: string;
  createdAt: string;
}

type AdminCredentialsMap = Record<string, StoredAdminCredential>;

interface StoredAdminAccessRequest {
  requestId: string;
  adminUserId: string;
  email: string;
  requestedAt: string;
  lastAttemptAt: string;
  attemptCount: number;
  status: 'pending' | 'approved' | 'rejected';
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  decisionNote?: string | null;
  emailNotified?: boolean;
}

interface StoredAdminGrant {
  adminUserId: string;
  email: string;
  status: 'active' | 'revoked' | 'expired';
  approvedBy: string;
  approvedAt: string;
  expiresAt: string | null;
  revokedAt?: string | null;
  revokedBy?: string | null;
  notes?: string | null;
}

type AuthorizationHistoryAction =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'revoked'
  | 'expiry_updated'
  | 'expired_blocked';

interface StoredAuthorizationHistoryEntry {
  eventId: string;
  timestamp: string;
  action: AuthorizationHistoryAction;
  actorEmail: string;
  targetEmail: string;
  targetUserId: string;
  details: string;
}

interface AdminAccessStore {
  requests: StoredAdminAccessRequest[];
  grants: Record<string, StoredAdminGrant>;
  history: StoredAuthorizationHistoryEntry[];
}

function loadAdminAccessStore(): AdminAccessStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(ADMIN_ACCESS_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_ACCESS_STORE_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return {
          requests: Array.isArray(parsed.requests) ? parsed.requests : [],
          grants: parsed.grants && typeof parsed.grants === 'object' && !Array.isArray(parsed.grants) ? parsed.grants : {},
          history: Array.isArray(parsed.history) ? parsed.history : [],
        };
      }
    }
  } catch (err) {
    console.error('[SuperAdmin] Failed to read access store:', err);
  }
  return { requests: [], grants: {}, history: [] };
}

function saveAdminAccessStore(store: AdminAccessStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const trimmed: AdminAccessStore = {
    requests: store.requests.slice(0, 500),
    grants: store.grants,
    history: store.history.slice(0, MAX_AUDIT_HISTORY),
  };
  fs.writeFileSync(ADMIN_ACCESS_STORE_FILE, JSON.stringify(trimmed, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
}

function appendAuthorizationHistory(
  store: AdminAccessStore,
  entry: Omit<StoredAuthorizationHistoryEntry, 'eventId' | 'timestamp'>
): void {
  store.history.unshift({
    eventId: `EVT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.history.length > MAX_AUDIT_HISTORY) {
    store.history = store.history.slice(0, MAX_AUDIT_HISTORY);
  }
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

async function sendSuperAdminApprovalEmail(request: StoredAdminAccessRequest): Promise<boolean> {
  if (!isSmtpConfigured()) {
    return false;
  }
  try {
    const port = parseInt(process.env.SMTP_PORT || '587', 10) || 587;
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    const appUrl = process.env.APP_URL?.trim() || 'Thrive&Flourish Admin Portal';
    await transporter.sendMail({
      from: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim(),
      to: SUPER_ADMIN_EMAIL,
      subject: `[Thrive&Flourish] Admin Access Approval Requested — ${request.email}`,
      text: [
        'Hello Super Admin,',
        '',
        'An administrator has submitted valid credentials and is awaiting your explicit Super Admin approval to access the Thrive&Flourish Admin Dashboard & CRM:',
        '',
        `Request ID: ${request.requestId}`,
        `Admin User ID: ${request.adminUserId}`,
        `Registered Email: ${request.email}`,
        `Requested At: ${request.requestedAt}`,
        '',
        `Please sign in as ${SUPER_ADMIN_EMAIL} at ${appUrl} and open Admin CRM -> Super Admin Access to APPROVE or REJECT this request.`,
      ].join('\n'),
    });
    return true;
  } catch (err) {
    console.warn('[SuperAdmin] Optional SMTP notification could not be delivered (request recorded in-app):', err);
    return false;
  }
}

function loadAdminCredentials(): AdminCredentialsMap {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(ADMIN_CREDENTIALS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_CREDENTIALS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as AdminCredentialsMap;
      }
    }
  } catch (err) {
    console.error('[AdminAuth] Failed to read admin credentials file:', err);
  }
  return {};
}

function saveAdminCredentials(creds: AdminCredentialsMap): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(ADMIN_CREDENTIALS_FILE, JSON.stringify(creds, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordHash(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function verifyEnvPasscode(password: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (!envPass) return false;
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(envPass).digest();
  return crypto.timingSafeEqual(a, b);
}

interface AdminSession {
  token: string;
  email: string;
  adminUserId: string;
  role: 'admin';
  isSuperAdmin: boolean;
  paymentExempt: boolean;
  issuedAt: number;
  expiresAt: number;
}

interface PersistedBearerSession {
  email: string;
  adminUserId: string;
  role: 'admin';
  issuedAt: number;
  expiresAt: number;
  rememberMe: boolean;
}

interface PersistedRememberSession {
  email: string;
  adminUserId: string;
  issuedAt: number;
  expiresAt: number;
}

interface PersistedAdminSessionsStore {
  bearerSessions: Record<string, PersistedBearerSession>;
  rememberSessions: Record<string, PersistedRememberSession>;
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const ADMIN_REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_PERSISTED_SESSIONS = 200;
const adminSessions = new Map<string, AdminSession>();

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function loadPersistedSessionStore(): PersistedAdminSessionsStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(ADMIN_SESSIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_SESSIONS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        return {
          bearerSessions:
            parsed.bearerSessions && typeof parsed.bearerSessions === 'object' && !Array.isArray(parsed.bearerSessions)
              ? parsed.bearerSessions
              : {},
          rememberSessions:
            parsed.rememberSessions && typeof parsed.rememberSessions === 'object' && !Array.isArray(parsed.rememberSessions)
              ? parsed.rememberSessions
              : {},
        };
      }
    }
  } catch (err) {
    console.error('[AdminAuth] Failed to read persisted sessions store:', err);
  }
  return { bearerSessions: {}, rememberSessions: {} };
}

function savePersistedSessionStore(store: PersistedAdminSessionsStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const now = Date.now();
    const pruneMap = <T extends { expiresAt: number; issuedAt: number }>(map: Record<string, T>): Record<string, T> => {
      const entries = Object.entries(map)
        .filter(([, item]) => item && typeof item.expiresAt === 'number' && item.expiresAt > now)
        .sort((a, b) => (b[1].issuedAt || 0) - (a[1].issuedAt || 0))
        .slice(0, MAX_PERSISTED_SESSIONS);
      return Object.fromEntries(entries);
    };
    const trimmed: PersistedAdminSessionsStore = {
      bearerSessions: pruneMap(store.bearerSessions),
      rememberSessions: pruneMap(store.rememberSessions),
    };
    fs.writeFileSync(ADMIN_SESSIONS_FILE, JSON.stringify(trimmed, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
  } catch (err) {
    console.error('[AdminAuth] Failed to save persisted sessions store:', err);
  }
}

function parseRequestCookies(req: express.Request): Record<string, string> {
  const raw = req.headers.cookie;
  const cookies: Record<string, string> = {};
  if (!raw || typeof raw !== 'string') return cookies;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function isSecureRequest(req: express.Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return Boolean(req.secure || forwardedProto.includes('https'));
}

function buildAdminRememberCookieHeader(
  req: express.Request,
  value: string,
  maxAgeSeconds: number
): string {
  const parts = [
    `${ADMIN_REMEMBER_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function setAdminRememberCookie(req: express.Request, res: express.Response, rawRememberToken: string, ttlMs: number): void {
  res.append('Set-Cookie', buildAdminRememberCookieHeader(req, rawRememberToken, Math.floor(ttlMs / 1000)));
}

function clearAdminRememberCookie(req: express.Request, res: express.Response): void {
  res.append('Set-Cookie', buildAdminRememberCookieHeader(req, '', 0));
}

function verifyCookieCsrfRequest(req: express.Request): boolean {
  const requestedWith = String(req.headers['x-requested-with'] || '').trim().toLowerCase();
  if (requestedWith !== 'xmlhttprequest') {
    return false;
  }
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && originHeader.trim()) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      const forwardedHost = String(req.headers['x-forwarded-host'] || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const directHost = String(req.headers.host || '').trim().toLowerCase();
      const allowedHosts = [forwardedHost, directHost].filter(Boolean);
      if (allowedHosts.length > 0 && !allowedHosts.includes(originHost)) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function createRememberSession(email: string): { rawRememberToken: string; expiresAt: number } {
  const normalizedEmail = email.trim().toLowerCase();
  const now = Date.now();
  const expiresAt = now + ADMIN_REMEMBER_TTL_MS;
  const rawRememberToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawRememberToken);
  const store = loadPersistedSessionStore();
  store.rememberSessions[tokenHash] = {
    email: normalizedEmail,
    adminUserId: getAdminUserId(normalizedEmail),
    issuedAt: now,
    expiresAt,
  };
  savePersistedSessionStore(store);
  return { rawRememberToken, expiresAt };
}

function revokeRememberToken(rawRememberToken: string): void {
  if (!rawRememberToken) return;
  const tokenHash = hashSessionToken(rawRememberToken);
  const store = loadPersistedSessionStore();
  if (store.rememberSessions[tokenHash]) {
    delete store.rememberSessions[tokenHash];
    savePersistedSessionStore(store);
  }
}

function lookupBearerSession(rawToken: string): AdminSession | null {
  const existing = adminSessions.get(rawToken);
  if (existing) {
    return existing;
  }
  const tokenHash = hashSessionToken(rawToken);
  const store = loadPersistedSessionStore();
  const persisted = store.bearerSessions[tokenHash];
  if (!persisted) return null;
  if (Date.now() > persisted.expiresAt) {
    delete store.bearerSessions[tokenHash];
    savePersistedSessionStore(store);
    return null;
  }
  const hydrated: AdminSession = {
    token: rawToken,
    email: persisted.email,
    adminUserId: persisted.adminUserId || getAdminUserId(persisted.email),
    role: 'admin',
    isSuperAdmin: isSuperAdminEmail(persisted.email),
    paymentExempt: isPaymentExemptAdminEmail(persisted.email),
    issuedAt: persisted.issuedAt,
    expiresAt: persisted.expiresAt,
  };
  adminSessions.set(rawToken, hydrated);
  return hydrated;
}

function deleteBearerSession(rawToken: string): void {
  adminSessions.delete(rawToken);
  const tokenHash = hashSessionToken(rawToken);
  const store = loadPersistedSessionStore();
  if (store.bearerSessions[tokenHash]) {
    delete store.bearerSessions[tokenHash];
    savePersistedSessionStore(store);
  }
}

function revokeActiveSessionsForEmail(email: string): number {
  const normalized = email.trim().toLowerCase();
  let removed = 0;
  for (const [token, sess] of adminSessions.entries()) {
    if (sess.email === normalized) {
      adminSessions.delete(token);
      removed += 1;
    }
  }
  const store = loadPersistedSessionStore();
  let storeChanged = false;
  for (const [hash, sess] of Object.entries(store.bearerSessions)) {
    if (sess.email === normalized) {
      delete store.bearerSessions[hash];
      storeChanged = true;
      removed += 1;
    }
  }
  for (const [hash, sess] of Object.entries(store.rememberSessions)) {
    if (sess.email === normalized) {
      delete store.rememberSessions[hash];
      storeChanged = true;
    }
  }
  if (storeChanged) {
    savePersistedSessionStore(store);
  }
  return removed;
}

interface ApprovalCheckResult {
  approved: boolean;
  isSuperAdmin: boolean;
  reason: 'super_admin' | 'approved' | 'not_approved' | 'revoked' | 'expired';
  expiresAt: string | null;
}

function evaluateAdminApproval(email: string): ApprovalCheckResult {
  const normalized = email.trim().toLowerCase();
  if (isSuperAdminEmail(normalized)) {
    return {
      approved: true,
      isSuperAdmin: true,
      reason: 'super_admin',
      expiresAt: null,
    };
  }

  const store = loadAdminAccessStore();
  const grant = store.grants[normalized];
  if (!grant) {
    return { approved: false, isSuperAdmin: false, reason: 'not_approved', expiresAt: null };
  }

  if (grant.status === 'revoked') {
    return { approved: false, isSuperAdmin: false, reason: 'revoked', expiresAt: grant.expiresAt || null };
  }

  if (grant.expiresAt) {
    const expMs = Date.parse(grant.expiresAt);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      if (grant.status !== 'expired') {
        grant.status = 'expired';
        appendAuthorizationHistory(store, {
          action: 'expired_blocked',
          actorEmail: 'system',
          targetEmail: normalized,
          targetUserId: grant.adminUserId || getAdminUserId(normalized),
          details: `Admin authorization expired at ${grant.expiresAt}; active sessions invalidated.`,
        });
        saveAdminAccessStore(store);
      }
      revokeActiveSessionsForEmail(normalized);
      return { approved: false, isSuperAdmin: false, reason: 'expired', expiresAt: grant.expiresAt };
    }
  }

  if (grant.status === 'active') {
    return {
      approved: true,
      isSuperAdmin: false,
      reason: 'approved',
      expiresAt: grant.expiresAt || null,
    };
  }

  return { approved: false, isSuperAdmin: false, reason: 'not_approved', expiresAt: null };
}

async function recordPendingAdminRequest(email: string, contextLabel: string): Promise<StoredAdminAccessRequest> {
  const normalized = email.trim().toLowerCase();
  const adminUserId = getAdminUserId(normalized);
  const nowIso = new Date().toISOString();
  const store = loadAdminAccessStore();

  let request = store.requests.find((r) => r.email === normalized && r.status === 'pending');
  let isNewPending = false;

  if (request) {
    request.lastAttemptAt = nowIso;
    request.attemptCount = (request.attemptCount || 1) + 1;
  } else {
    isNewPending = true;
    request = {
      requestId: `REQ-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      adminUserId,
      email: normalized,
      requestedAt: nowIso,
      lastAttemptAt: nowIso,
      attemptCount: 1,
      status: 'pending',
      reviewedAt: null,
      reviewedBy: null,
      decisionNote: null,
      emailNotified: false,
    };
    store.requests.unshift(request);
  }

  appendAuthorizationHistory(store, {
    action: 'requested',
    actorEmail: normalized,
    targetEmail: normalized,
    targetUserId: adminUserId,
    details: isNewPending
      ? `New admin access approval request submitted via ${contextLabel} and routed to ${SUPER_ADMIN_EMAIL}.`
      : `Repeat sign-in attempt (#${request.attemptCount}) while awaiting Super Admin approval.`,
  });
  saveAdminAccessStore(store);

  if (isNewPending || !request.emailNotified) {
    const notified = await sendSuperAdminApprovalEmail(request);
    if (notified) {
      const refreshed = loadAdminAccessStore();
      const target = refreshed.requests.find((r) => r.requestId === request!.requestId);
      if (target) {
        target.emailNotified = true;
        saveAdminAccessStore(refreshed);
      }
      request.emailNotified = true;
    }
  }

  return request;
}

function buildSuperAdminOverview() {
  const store = loadAdminAccessStore();
  let mutated = false;
  const now = Date.now();

  for (const grant of Object.values(store.grants)) {
    if (grant.status === 'active' && grant.expiresAt) {
      const expMs = Date.parse(grant.expiresAt);
      if (!Number.isNaN(expMs) && now > expMs) {
        grant.status = 'expired';
        revokeActiveSessionsForEmail(grant.email);
        appendAuthorizationHistory(store, {
          action: 'expired_blocked',
          actorEmail: 'system',
          targetEmail: grant.email,
          targetUserId: grant.adminUserId || getAdminUserId(grant.email),
          details: `Admin authorization expired at ${grant.expiresAt}.`,
        });
        mutated = true;
      }
    }
  }
  if (mutated) {
    saveAdminAccessStore(store);
  }

  const pendingRequests = store.requests
    .filter((r) => r.status === 'pending')
    .sort((a, b) => Date.parse(b.lastAttemptAt || b.requestedAt) - Date.parse(a.lastAttemptAt || a.requestedAt));

  const approvedAdmins = Object.values(store.grants)
    .filter((g) => g.email !== SUPER_ADMIN_EMAIL)
    .sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1;
      if (a.status !== 'active' && b.status === 'active') return 1;
      return Date.parse(b.approvedAt) - Date.parse(a.approvedAt);
    });

  const creds = loadAdminCredentials();
  const registeredAdmins = getAuthorizedAdminEmails()
    .filter((email) => !isSuperAdminEmail(email))
    .map((email) => {
      const grant = store.grants[email];
      const hasPendingRequest = pendingRequests.some((r) => r.email === email);
      return {
        email,
        adminUserId: getAdminUserId(email),
        hasPassword: Boolean(creds[email]),
        isPaymentExempt: isPaymentExemptAdminEmail(email),
        grantStatus: (grant ? grant.status : 'not_approved') as 'active' | 'revoked' | 'expired' | 'not_approved',
        hasPendingRequest,
      };
    });

  return {
    superAdminEmail: SUPER_ADMIN_EMAIL,
    smtpConfigured: isSmtpConfigured(),
    pendingRequests,
    approvedAdmins,
    registeredAdmins,
    history: store.history,
  };
}

// Simple rate limiter for login/setup endpoints
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_MAX_ATTEMPTS = 15;
const authRateLimiter = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authRateLimiter.get(key);
  if (!entry || now > entry.resetAt) {
    authRateLimiter.set(key, { count: 1, resetAt: now + AUTH_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= AUTH_RATE_MAX_ATTEMPTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function resetAuthRateLimit(key: string): void {
  authRateLimiter.delete(key);
}

function createAdminSession(email: string, rememberMe = false): AdminSession {
  const now = Date.now();
  // Clean expired sessions opportunistically
  for (const [t, sess] of adminSessions.entries()) {
    if (now > sess.expiresAt) {
      adminSessions.delete(t);
    }
  }
  const normalizedEmail = email.trim().toLowerCase();
  const token = crypto.randomBytes(32).toString('hex');
  const ttlMs = rememberMe ? ADMIN_REMEMBER_TTL_MS : ADMIN_SESSION_TTL_MS;
  const session: AdminSession = {
    token,
    email: normalizedEmail,
    adminUserId: getAdminUserId(normalizedEmail),
    role: 'admin',
    isSuperAdmin: isSuperAdminEmail(normalizedEmail),
    paymentExempt: isPaymentExemptAdminEmail(normalizedEmail),
    issuedAt: now,
    expiresAt: now + ttlMs,
  };
  adminSessions.set(token, session);

  // Persist hashed Bearer token so active admin sessions survive server restarts
  const store = loadPersistedSessionStore();
  store.bearerSessions[hashSessionToken(token)] = {
    email: normalizedEmail,
    adminUserId: session.adminUserId,
    role: 'admin',
    issuedAt: session.issuedAt,
    expiresAt: session.expiresAt,
    rememberMe,
  };
  savePersistedSessionStore(store);
  return session;
}

function serializeAdminSessionUser(session: AdminSession, approvalExpiresAt: string | null = null) {
  const exempt = isPaymentExemptAdminEmail(session.email);
  const superAdmin = isSuperAdminEmail(session.email);
  return {
    email: session.email,
    adminUserId: session.adminUserId || getAdminUserId(session.email),
    role: session.role,
    isSuperAdmin: superAdmin,
    paymentExempt: exempt,
    exemptionReason: exempt ? getPaymentExemptionReasonForEmail(session.email) : null,
    approvalExpiresAt,
    issuedAt: session.issuedAt,
    expiresAt: session.expiresAt,
  };
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([a-f0-9]{64})$/i);
  return match ? match[1] : null;
}

function getActiveAdminSession(req: express.Request): AdminSession | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const session = lookupBearerSession(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) deleteBearerSession(token);
    return null;
  }
  if (!isAuthorizedAdminEmail(session.email)) {
    deleteBearerSession(token);
    return null;
  }
  // Fresh live Super Admin approval check on every request
  const approval = evaluateAdminApproval(session.email);
  if (!approval.approved) {
    deleteBearerSession(token);
    return null;
  }
  return session;
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Administrator authentication required.' });
  }
  const session = lookupBearerSession(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) deleteBearerSession(token);
    return res.status(401).json({ error: 'Administrator session expired or invalid. Please sign in again.' });
  }
  if (!isAuthorizedAdminEmail(session.email)) {
    deleteBearerSession(token);
    return res.status(403).json({ error: 'Administrator account is not authorized.' });
  }
  // Fresh server-side Super Admin authorization check (handles immediate revocation & expiry)
  const approval = evaluateAdminApproval(session.email);
  if (!approval.approved) {
    deleteBearerSession(token);
    const reasonText =
      approval.reason === 'revoked'
        ? 'Your administrator access has been revoked by the Super Admin.'
        : approval.reason === 'expired'
        ? 'Your administrator authorization has expired. Please sign in to request renewed Super Admin approval.'
        : PENDING_APPROVAL_MESSAGE;
    return res.status(403).json({
      error: reasonText,
      code: 'ADMIN_AUTHORIZATION_REVOKED_OR_EXPIRED',
      authorizationStatus: approval.reason,
    });
  }
  (req as any).adminSession = session;
  (req as any).adminApproval = approval;
  return next();
}

function requireSuperAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  requireAdmin(req, res, () => {
    const session = (req as any).adminSession as AdminSession;
    if (!session || !isSuperAdminEmail(session.email)) {
      return res.status(403).json({
        error: `Only the Super Admin (${SUPER_ADMIN_EMAIL}) is authorized to manage admin permissions.`,
        code: 'SUPER_ADMIN_ONLY',
      });
    }
    return next();
  });
}

/**
 * GET /api/admin/auth/status
 * Reports non-sensitive admin login mode metadata (never exposes secrets, hashes, or admin emails publicly)
 */
app.get('/api/admin/auth/status', (_req, res) => {
  const creds = loadAdminCredentials();
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const claimedCount = Object.keys(creds).length;
  return res.json({
    hasEnvPasscode,
    claimedCount,
    setupAvailable: true,
    superAdminApprovalRequired: true,
  });
});

/**
 * POST /api/admin/auth/setup
 * One-time first-run password setup for an authorized administrator email / User ID.
 * Super Admin (rituraj1sarma@gmail.com) signs in immediately; all other admins must receive Super Admin approval.
 */
app.post('/api/admin/auth/setup', async (req, res) => {
  try {
    const rawIdentifier =
      typeof req.body?.email === 'string'
        ? req.body.email
        : typeof req.body?.identifier === 'string'
        ? req.body.identifier
        : '';
    const email = resolveAdminEmailFromIdentifier(rawIdentifier);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `setup:${req.ip || 'local'}:${email}`;

    if (!checkAuthRateLimit(rateKey)) {
      return res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes and try again.' });
    }

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid administrator email address or Admin User ID.' });
    }

    if (!isAuthorizedAdminEmail(email)) {
      return res.status(403).json({ error: 'This account is not authorized for administrator access.' });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters long.' });
    }

    const creds = loadAdminCredentials();
    if (creds[email]) {
      return res.status(409).json({
        error: 'A password is already configured for this administrator account. Please use Sign In instead.',
      });
    }

    const { salt, hash } = hashPassword(password);
    creds[email] = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    saveAdminCredentials(creds);
    resetAuthRateLimit(rateKey);

    // Gate 2: Mandatory Super Admin approval check
    const approval = evaluateAdminApproval(email);
    if (!approval.approved) {
      const pendingReq = await recordPendingAdminRequest(email, 'first-time setup');
      return res.status(403).json({
        success: false,
        passwordConfigured: true,
        pendingApproval: true,
        code: 'SUPER_ADMIN_APPROVAL_REQUIRED',
        message: PENDING_APPROVAL_MESSAGE,
        error: PENDING_APPROVAL_MESSAGE,
        requestId: pendingReq.requestId,
        adminUserId: pendingReq.adminUserId,
        email: pendingReq.email,
        requestedAt: pendingReq.requestedAt,
        emailNotified: Boolean(pendingReq.emailNotified),
      });
    }

    const rememberMe = req.body?.rememberMe !== false;
    const session = createAdminSession(email, rememberMe);
    if (rememberMe) {
      const remembered = createRememberSession(email);
      setAdminRememberCookie(req, res, remembered.rawRememberToken, ADMIN_REMEMBER_TTL_MS);
    } else {
      clearAdminRememberCookie(req, res);
    }
    return res.status(201).json({
      success: true,
      token: session.token,
      rememberMe,
      admin: serializeAdminSessionUser(session, approval.expiresAt),
    });
  } catch (err) {
    console.error('[AdminAuth] Setup failed:', err);
    return res.status(500).json({ error: 'Failed to complete administrator password setup.' });
  }
});

/**
 * POST /api/admin/auth/login
 * Authenticates an authorized administrator via server-side password verification
 * AND enforces explicit Super Admin approval from rituraj1sarma@gmail.com.
 */
app.post('/api/admin/auth/login', async (req, res) => {
  try {
    const rawIdentifier =
      typeof req.body?.email === 'string'
        ? req.body.email
        : typeof req.body?.identifier === 'string'
        ? req.body.identifier
        : '';
    const email = resolveAdminEmailFromIdentifier(rawIdentifier);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = `login:${req.ip || 'local'}:${email}`;

    if (!checkAuthRateLimit(rateKey)) {
      return res.status(429).json({ error: 'Too many failed login attempts. Please wait 15 minutes and try again.' });
    }

    if (!email || !password) {
      return res.status(400).json({ error: 'Administrator email/ID and password are required.' });
    }

    if (!isAuthorizedAdminEmail(email)) {
      return res.status(403).json({ error: 'This account is not authorized for administrator access.' });
    }

    const creds = loadAdminCredentials();
    const stored = creds[email];
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE?.trim());

    if (!stored && !hasEnvPasscode) {
      return res.status(403).json({
        error: 'No password has been set up for this administrator account yet. Switch to First-Time Setup to create your password.',
        requiresSetup: true,
      });
    }

    const matchesStored = stored ? verifyPasswordHash(password, stored.salt, stored.hash) : false;
    const matchesEnv = verifyEnvPasscode(password);

    if (!matchesStored && !matchesEnv) {
      return res.status(401).json({
        error:
          !stored && hasEnvPasscode
            ? 'Invalid administrator credentials. Enter the configured admin passcode, or switch to First-Time Setup to create a personal password for this account.'
            : 'Invalid administrator credentials.',
      });
    }

    resetAuthRateLimit(rateKey);

    // Gate 2: Mandatory Super Admin approval check — valid credentials alone NEVER grant admin access
    const approval = evaluateAdminApproval(email);
    if (!approval.approved) {
      const pendingReq = await recordPendingAdminRequest(email, 'admin login');
      return res.status(403).json({
        success: false,
        pendingApproval: true,
        code: 'SUPER_ADMIN_APPROVAL_REQUIRED',
        authorizationStatus: approval.reason,
        message: PENDING_APPROVAL_MESSAGE,
        error: PENDING_APPROVAL_MESSAGE,
        requestId: pendingReq.requestId,
        adminUserId: pendingReq.adminUserId,
        email: pendingReq.email,
        requestedAt: pendingReq.requestedAt,
        emailNotified: Boolean(pendingReq.emailNotified),
      });
    }

    const rememberMe = req.body?.rememberMe !== false;
    const session = createAdminSession(email, rememberMe);
    if (rememberMe) {
      const remembered = createRememberSession(email);
      setAdminRememberCookie(req, res, remembered.rawRememberToken, ADMIN_REMEMBER_TTL_MS);
    } else {
      clearAdminRememberCookie(req, res);
    }
    return res.json({
      success: true,
      token: session.token,
      rememberMe,
      admin: serializeAdminSessionUser(session, approval.expiresAt),
    });
  } catch (err) {
    console.error('[AdminAuth] Login failed:', err);
    return res.status(500).json({ error: 'Authentication error. Please try again.' });
  }
});

/**
 * POST /api/admin/auth/restore
 * Restores a remembered Super Admin or actively Approved Admin session via HttpOnly cookie
 * after page reloads or server restarts, always re-checking live Super Admin approval.
 */
app.post('/api/admin/auth/restore', (req, res) => {
  if (!verifyCookieCsrfRequest(req)) {
    return res.status(403).json({ authenticated: false, error: 'Invalid session restore request.' });
  }

  const cookies = parseRequestCookies(req);
  const rawRememberToken = cookies[ADMIN_REMEMBER_COOKIE_NAME];
  if (!rawRememberToken || !/^[a-f0-9]{64}$/i.test(rawRememberToken)) {
    return res.json({ authenticated: false });
  }

  const tokenHash = hashSessionToken(rawRememberToken);
  const store = loadPersistedSessionStore();
  const remembered = store.rememberSessions[tokenHash];
  if (!remembered || Date.now() > remembered.expiresAt) {
    if (remembered) {
      delete store.rememberSessions[tokenHash];
      savePersistedSessionStore(store);
    }
    clearAdminRememberCookie(req, res);
    return res.json({ authenticated: false });
  }

  if (!isAuthorizedAdminEmail(remembered.email)) {
    delete store.rememberSessions[tokenHash];
    savePersistedSessionStore(store);
    clearAdminRememberCookie(req, res);
    return res.json({ authenticated: false });
  }

  // Fresh live Super Admin approval verification
  const approval = evaluateAdminApproval(remembered.email);
  if (!approval.approved) {
    delete store.rememberSessions[tokenHash];
    savePersistedSessionStore(store);
    clearAdminRememberCookie(req, res);
    const reasonText =
      approval.reason === 'revoked'
        ? 'Your administrator access has been revoked by the Super Admin.'
        : approval.reason === 'expired'
        ? 'Your administrator authorization has expired. Please sign in to request renewed Super Admin approval.'
        : PENDING_APPROVAL_MESSAGE;
    return res.json({
      authenticated: false,
      revoked: true,
      error: reasonText,
    });
  }

  // Slide expiration window and issue a fresh in-memory Bearer access token
  remembered.expiresAt = Date.now() + ADMIN_REMEMBER_TTL_MS;
  savePersistedSessionStore(store);
  setAdminRememberCookie(req, res, rawRememberToken, ADMIN_REMEMBER_TTL_MS);

  const session = createAdminSession(remembered.email, true);
  return res.json({
    authenticated: true,
    token: session.token,
    rememberMe: true,
    admin: serializeAdminSessionUser(session, approval.expiresAt),
  });
});

/**
 * GET /api/admin/auth/me
 * Performs a fresh server-side verification of session + live Super Admin approval status
 */
app.get('/api/admin/auth/me', requireAdmin, (req, res) => {
  const session = (req as any).adminSession as AdminSession;
  const approval = (req as any).adminApproval as ApprovalCheckResult;
  return res.json({
    authenticated: true,
    admin: serializeAdminSessionUser(session, approval?.expiresAt || null),
  });
});

/**
 * GET /api/assessment/access
 * Server-authoritative assessment access check.
 * Grants payment exemption when the caller presents a valid, active server-side
 * Bearer session belonging to the Super Admin or any actively Super-Admin-approved admin.
 */
app.get('/api/assessment/access', (req, res) => {
  const session = getActiveAdminSession(req);
  if (!session) {
    return res.json({
      authenticated: false,
      isAdmin: false,
      isSuperAdmin: false,
      email: null,
      paymentExempt: false,
      exemptionReason: null,
    });
  }
  const paymentExempt = isPaymentExemptAdminEmail(session.email);
  return res.json({
    authenticated: true,
    isAdmin: true,
    isSuperAdmin: isSuperAdminEmail(session.email),
    email: session.email,
    paymentExempt,
    exemptionReason: paymentExempt ? getPaymentExemptionReasonForEmail(session.email) : null,
  });
});

/**
 * POST /api/admin/auth/logout
 * Immediately revokes both the active admin bearer session token and any remembered HttpOnly cookie
 */
app.post('/api/admin/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  const cookies = parseRequestCookies(req);
  const rawRememberToken = cookies[ADMIN_REMEMBER_COOKIE_NAME];

  if (rawRememberToken && !token && !verifyCookieCsrfRequest(req)) {
    return res.status(403).json({ error: 'Invalid logout request.' });
  }

  if (token) {
    deleteBearerSession(token);
  }
  if (rawRememberToken) {
    revokeRememberToken(rawRememberToken);
  }
  clearAdminRememberCookie(req, res);
  return res.json({ success: true });
});

// ===================================================================
// SUPER ADMIN ACCESS MANAGEMENT API (EXCLUSIVELY rituraj1sarma@gmail.com)
// ===================================================================

/**
 * GET /api/super-admin/access
 * Returns all pending requests, approved/revoked/expired admin grants, and authorization audit history.
 */
app.get('/api/super-admin/access', requireSuperAdmin, (_req, res) => {
  return res.json({
    success: true,
    ...buildSuperAdminOverview(),
  });
});

/**
 * POST /api/super-admin/requests/:requestId/approve
 * Approves a pending admin access request (with optional expiration timestamp or durationHours).
 */
app.post('/api/super-admin/requests/:requestId/approve', requireSuperAdmin, (req, res) => {
  try {
    const requestId = String(req.params.requestId || '').trim();
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const durationHoursRaw = req.body?.durationHours;
    const explicitExpiresAtRaw = req.body?.expiresAt;

    let expiresAt: string | null = null;
    if (typeof explicitExpiresAtRaw === 'string' && explicitExpiresAtRaw.trim()) {
      const parsedMs = Date.parse(explicitExpiresAtRaw);
      if (Number.isNaN(parsedMs) || parsedMs <= Date.now()) {
        return res.status(400).json({ error: 'Expiry date/time must be a valid future timestamp.' });
      }
      expiresAt = new Date(parsedMs).toISOString();
    } else if (typeof durationHoursRaw === 'number' && Number.isFinite(durationHoursRaw) && durationHoursRaw > 0) {
      expiresAt = new Date(Date.now() + durationHoursRaw * 60 * 60 * 1000).toISOString();
    }

    const store = loadAdminAccessStore();
    const targetReq = store.requests.find((r) => r.requestId === requestId);
    if (!targetReq) {
      return res.status(404).json({ error: 'Admin access request not found.' });
    }
    if (targetReq.status !== 'pending') {
      return res.status(409).json({ error: `This request has already been ${targetReq.status}.` });
    }

    const nowIso = new Date().toISOString();
    targetReq.status = 'approved';
    targetReq.reviewedAt = nowIso;
    targetReq.reviewedBy = SUPER_ADMIN_EMAIL;
    targetReq.decisionNote = note || null;

    store.grants[targetReq.email] = {
      adminUserId: targetReq.adminUserId || getAdminUserId(targetReq.email),
      email: targetReq.email,
      status: 'active',
      approvedBy: SUPER_ADMIN_EMAIL,
      approvedAt: nowIso,
      expiresAt,
      revokedAt: null,
      revokedBy: null,
      notes: note || null,
    };

    appendAuthorizationHistory(store, {
      action: 'approved',
      actorEmail: SUPER_ADMIN_EMAIL,
      targetEmail: targetReq.email,
      targetUserId: targetReq.adminUserId,
      details: expiresAt
        ? `Approved admin access until ${expiresAt}.${note ? ` Note: ${note}` : ''}`
        : `Approved admin access (active until revoked).${note ? ` Note: ${note}` : ''}`,
    });

    saveAdminAccessStore(store);

    return res.json({
      success: true,
      message: `Approved admin access for ${targetReq.email}.`,
      ...buildSuperAdminOverview(),
    });
  } catch (err) {
    console.error('[SuperAdmin] Approve failed:', err);
    return res.status(500).json({ error: 'Failed to approve admin access request.' });
  }
});

/**
 * POST /api/super-admin/requests/:requestId/reject
 * Rejects a pending admin access request and ensures no active sessions remain.
 */
app.post('/api/super-admin/requests/:requestId/reject', requireSuperAdmin, (req, res) => {
  try {
    const requestId = String(req.params.requestId || '').trim();
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';

    const store = loadAdminAccessStore();
    const targetReq = store.requests.find((r) => r.requestId === requestId);
    if (!targetReq) {
      return res.status(404).json({ error: 'Admin access request not found.' });
    }
    if (targetReq.status !== 'pending') {
      return res.status(409).json({ error: `This request has already been ${targetReq.status}.` });
    }

    const nowIso = new Date().toISOString();
    targetReq.status = 'rejected';
    targetReq.reviewedAt = nowIso;
    targetReq.reviewedBy = SUPER_ADMIN_EMAIL;
    targetReq.decisionNote = note || 'Rejected by Super Admin';

    revokeActiveSessionsForEmail(targetReq.email);

    appendAuthorizationHistory(store, {
      action: 'rejected',
      actorEmail: SUPER_ADMIN_EMAIL,
      targetEmail: targetReq.email,
      targetUserId: targetReq.adminUserId,
      details: note ? `Rejected admin access request. Reason: ${note}` : 'Rejected admin access request.',
    });

    saveAdminAccessStore(store);

    return res.json({
      success: true,
      message: `Rejected admin access request for ${targetReq.email}.`,
      ...buildSuperAdminOverview(),
    });
  } catch (err) {
    console.error('[SuperAdmin] Reject failed:', err);
    return res.status(500).json({ error: 'Failed to reject admin access request.' });
  }
});

/**
 * POST /api/super-admin/admins/:email/authorize
 * Directly authorizes (pre-approves) a registered non-Super Admin account with optional expiry,
 * resolving any matching pending request. Exclusively available to rituraj1sarma@gmail.com.
 */
app.post('/api/super-admin/admins/:email/authorize', requireSuperAdmin, (req, res) => {
  try {
    const targetEmail = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const durationHoursRaw = req.body?.durationHours;
    const explicitExpiresAtRaw = req.body?.expiresAt;

    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    if (isSuperAdminEmail(targetEmail)) {
      return res.status(400).json({ error: 'Super Admin already holds permanent authorization.' });
    }
    if (!isAuthorizedAdminEmail(targetEmail)) {
      return res.status(400).json({ error: 'This email is not in the registered administrator list.' });
    }

    let expiresAt: string | null = null;
    if (typeof explicitExpiresAtRaw === 'string' && explicitExpiresAtRaw.trim()) {
      const parsedMs = Date.parse(explicitExpiresAtRaw);
      if (Number.isNaN(parsedMs) || parsedMs <= Date.now()) {
        return res.status(400).json({ error: 'Expiry date/time must be a valid future timestamp.' });
      }
      expiresAt = new Date(parsedMs).toISOString();
    } else if (typeof durationHoursRaw === 'number' && Number.isFinite(durationHoursRaw) && durationHoursRaw > 0) {
      expiresAt = new Date(Date.now() + durationHoursRaw * 60 * 60 * 1000).toISOString();
    }

    const store = loadAdminAccessStore();
    const nowIso = new Date().toISOString();
    const targetUserId = getAdminUserId(targetEmail);

    // Resolve any pending request for this email
    for (const r of store.requests) {
      if (r.email === targetEmail && r.status === 'pending') {
        r.status = 'approved';
        r.reviewedAt = nowIso;
        r.reviewedBy = SUPER_ADMIN_EMAIL;
        r.decisionNote = note || 'Directly approved by Super Admin';
      }
    }

    store.grants[targetEmail] = {
      adminUserId: targetUserId,
      email: targetEmail,
      status: 'active',
      approvedBy: SUPER_ADMIN_EMAIL,
      approvedAt: nowIso,
      expiresAt,
      revokedAt: null,
      revokedBy: null,
      notes: note || null,
    };

    appendAuthorizationHistory(store, {
      action: 'approved',
      actorEmail: SUPER_ADMIN_EMAIL,
      targetEmail,
      targetUserId,
      details: expiresAt
        ? `Directly authorized admin access until ${expiresAt}.${note ? ` Note: ${note}` : ''}`
        : `Directly authorized admin access (active until revoked).${note ? ` Note: ${note}` : ''}`,
    });

    saveAdminAccessStore(store);

    return res.json({
      success: true,
      message: `Authorized admin access for ${targetEmail}.`,
      ...buildSuperAdminOverview(),
    });
  } catch (err) {
    console.error('[SuperAdmin] Direct authorize failed:', err);
    return res.status(500).json({ error: 'Failed to authorize administrator account.' });
  }
});

/**
 * POST /api/super-admin/admins/:email/revoke
 * Immediately revokes an administrator's authorization and invalidates all of their active server sessions.
 */
app.post('/api/super-admin/admins/:email/revoke', requireSuperAdmin, (req, res) => {
  try {
    const targetEmail = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    if (isSuperAdminEmail(targetEmail)) {
      return res.status(400).json({ error: 'Super Admin authority cannot be revoked.' });
    }

    const store = loadAdminAccessStore();
    const existing = store.grants[targetEmail];
    const nowIso = new Date().toISOString();
    const targetUserId = existing?.adminUserId || getAdminUserId(targetEmail);

    store.grants[targetEmail] = {
      adminUserId: targetUserId,
      email: targetEmail,
      status: 'revoked',
      approvedBy: existing?.approvedBy || SUPER_ADMIN_EMAIL,
      approvedAt: existing?.approvedAt || nowIso,
      expiresAt: existing?.expiresAt || null,
      revokedAt: nowIso,
      revokedBy: SUPER_ADMIN_EMAIL,
      notes: reason || existing?.notes || null,
    };

    const purgedSessions = revokeActiveSessionsForEmail(targetEmail);

    appendAuthorizationHistory(store, {
      action: 'revoked',
      actorEmail: SUPER_ADMIN_EMAIL,
      targetEmail,
      targetUserId,
      details: `Revoked admin access (${purgedSessions} active session${purgedSessions === 1 ? '' : 's'} terminated).${
        reason ? ` Reason: ${reason}` : ''
      }`,
    });

    saveAdminAccessStore(store);

    return res.json({
      success: true,
      purgedSessions,
      message: `Revoked admin access for ${targetEmail}.`,
      ...buildSuperAdminOverview(),
    });
  } catch (err) {
    console.error('[SuperAdmin] Revoke failed:', err);
    return res.status(500).json({ error: 'Failed to revoke administrator access.' });
  }
});

/**
 * PATCH /api/super-admin/admins/:email/expiry
 * Updates or removes the optional expiry timestamp on an administrator grant (can also re-activate an expired/revoked grant).
 */
app.patch('/api/super-admin/admins/:email/expiry', requireSuperAdmin, (req, res) => {
  try {
    const targetEmail = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@') || isSuperAdminEmail(targetEmail)) {
      return res.status(400).json({ error: 'Valid non-Super Admin email is required.' });
    }

    const reactivate = Boolean(req.body?.reactivate);
    const expiresAtRaw = req.body?.expiresAt;
    let nextExpiresAt: string | null = null;
    if (typeof expiresAtRaw === 'string' && expiresAtRaw.trim()) {
      const parsedMs = Date.parse(expiresAtRaw);
      if (Number.isNaN(parsedMs) || parsedMs <= Date.now()) {
        return res.status(400).json({ error: 'Expiry date/time must be a valid future timestamp.' });
      }
      nextExpiresAt = new Date(parsedMs).toISOString();
    }

    const store = loadAdminAccessStore();
    const existing = store.grants[targetEmail];
    if (!existing) {
      return res.status(404).json({ error: 'Administrator grant record not found.' });
    }

    existing.expiresAt = nextExpiresAt;
    if (reactivate) {
      existing.status = 'active';
      existing.approvedAt = new Date().toISOString();
      existing.approvedBy = SUPER_ADMIN_EMAIL;
      existing.revokedAt = null;
      existing.revokedBy = null;
    }

    appendAuthorizationHistory(store, {
      action: reactivate ? 'approved' : 'expiry_updated',
      actorEmail: SUPER_ADMIN_EMAIL,
      targetEmail,
      targetUserId: existing.adminUserId || getAdminUserId(targetEmail),
      details: reactivate
        ? nextExpiresAt
          ? `Re-approved admin access until ${nextExpiresAt}.`
          : 'Re-approved admin access (no expiry).'
        : nextExpiresAt
        ? `Updated authorization expiry to ${nextExpiresAt}.`
        : 'Removed authorization expiry (active until revoked).',
    });

    saveAdminAccessStore(store);

    return res.json({
      success: true,
      message: `Updated authorization settings for ${targetEmail}.`,
      ...buildSuperAdminOverview(),
    });
  } catch (err) {
    console.error('[SuperAdmin] Update expiry failed:', err);
    return res.status(500).json({ error: 'Failed to update administrator expiry.' });
  }
});

interface StoredIndividualRecord {
  id: string;
  patientName: string;
  patientEmail?: string;
  whatsappCountryCode: string;
  whatsappNumber: string;
  therapistName?: string;
  therapistEmail?: string;
  paymentStatus: 'paid' | 'unpaid' | 'admin_exempt';
  paymentExemptionReason?: string;
  feeAmount?: string;
  language: 'en' | 'hi' | 'as';
  recordedAt: string;
  depressionTest?: any;
  anxietyTest?: any;
  completionStatus: 'completed' | 'incomplete';
  overallStatus: 'Both Tests Completed' | 'Depression Test Only' | 'Anxiety Test Only' | 'Incomplete Test';
  riskAlert: boolean;
  notes?: string;
}

let recordedIndividuals: StoredIndividualRecord[] = [];

function generateSampleIndividuals(): StoredIndividualRecord[] {
  const sampleNames = [
    { name: 'Priyanka Sharma', phone: '9876543210', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Ananya Borah', phone: '9435012345', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Rahul Verma', phone: '9811223344', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Sunita Devi', phone: '9765432109', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Bikash Kalita', phone: '9435123456', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Rohan Mehra', phone: '9820011223', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Meenakshi Sundaram', phone: '9840123456', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Kavita Chhetri', phone: '9435234567', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Amitabh Sen', phone: '9830012345', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Deepa Agarwal', phone: '9810987654', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Monoj Dutta', phone: '9435345678', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Siddharth Rao', phone: '9845012345', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Pooja Tiwari', phone: '9711223344', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Rupali Saikia', phone: '9435456789', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Vikram Malhotra', phone: '9821098765', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Anita Deshmukh', phone: '9822012345', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Jiten Barman', phone: '9435567890', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Aditya Roy', phone: '9831098765', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Swati Pandey', phone: '9890123456', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Nabajit Hazarika', phone: '9435678901', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Tarun Joshi', phone: '9818012345', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Sneha Kulkarni', phone: '9823098765', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Pranab Goswami', phone: '9435789012', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Nikhil Saxena', phone: '9810123456', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Renu Gupta', phone: '9811098765', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Pallabi Das', phone: '9435890123', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Gaurav Chopra', phone: '9820123456', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Alka Saxena', phone: '9899012345', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Dhruba Nath', phone: '9435901234', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Karthik Nambiar', phone: '9847012345', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Divya Rastogi', phone: '9810234567', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Karabi Medhi', phone: '9435098765', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Manish Bhatia', phone: '9811345678', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Suman Yadav', phone: '9821234567', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Hiranya Bora', phone: '9435187654', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Arjun Singhania', phone: '9820234567', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Geeta Rawat', phone: '9890234567', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Runjun Chetia', phone: '9435276543', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Varun Grover', phone: '9818234567', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Usha Nair', phone: '9847123456', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Dipali Gogoi', phone: '9435365432', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Rajeev Menon', phone: '9848012345', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Babita Chauhan', phone: '9822123456', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
    { name: 'Nayanmoni Saikia', phone: '9435454321', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Sanjay Dutt', phone: '9820345678', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Chitra Banerji', phone: '9830123456', lang: 'en', therapist: 'Dr. Arvind Sen' },
    { name: 'Tapan Phukan', phone: '9435543210', lang: 'as', therapist: 'Dr. Bhaskar Sarma' },
    { name: 'Neelam Kaushik', phone: '9811456789', lang: 'hi', therapist: 'Dr. Neha Kapoor' },
  ];

  const now = Date.now();
  return sampleNames.map((s, idx) => {
    const hoursAgo = (idx + 1) * 7.5;
    const testDate = new Date(now - hoursAgo * 3600 * 1000).toISOString();

    const depScore = ((idx * 7) % 29) + 4;
    let depSeverity = 'Normal';
    let depBadge = 'bg-emerald-100 text-emerald-800';
    if (depScore >= 23) {
      depSeverity = 'Very Severe Depression';
      depBadge = 'bg-rose-200 text-rose-900 font-bold';
    } else if (depScore >= 19) {
      depSeverity = 'Severe Depression';
      depBadge = 'bg-rose-100 text-rose-800';
    } else if (depScore >= 14) {
      depSeverity = 'Moderate Depression';
      depBadge = 'bg-amber-100 text-amber-900';
    } else if (depScore >= 8) {
      depSeverity = 'Mild Depression';
      depBadge = 'bg-amber-50 text-amber-800';
    }

    const anxScore = ((idx * 5 + 3) % 32) + 2;
    let anxSeverity = 'Mild Anxiety';
    let anxBadge = 'bg-emerald-100 text-emerald-800';
    if (anxScore >= 25) {
      anxSeverity = 'Severe Anxiety';
      anxBadge = 'bg-rose-100 text-rose-800 font-bold';
    } else if (anxScore >= 18) {
      anxSeverity = 'Moderate Anxiety';
      anxBadge = 'bg-amber-100 text-amber-900';
    }

    const hasDep = idx % 5 !== 4; // 80% have depression test
    const hasAnx = idx % 4 !== 3; // 75% have anxiety test
    const isRisk = depScore >= 23 || idx === 7;

    return {
      id: `IND-${String(1050 - idx).padStart(4, '0')}`,
      patientName: s.name,
      whatsappCountryCode: '+91',
      whatsappNumber: s.phone,
      therapistName: s.therapist,
      therapistEmail: `${s.therapist.toLowerCase().replace(/[^a-z]/g, '')}@clinic.com`,
      paymentStatus: (idx % 3 === 0 ? 'unpaid' : 'paid') as 'paid' | 'unpaid',
      feeAmount: idx % 3 === 0 ? undefined : '₹499',
      language: s.lang as 'en' | 'hi' | 'as',
      recordedAt: testDate,
      depressionTest: hasDep
        ? {
            instrumentId: 'HDRS-17',
            instrumentName: 'Hamilton Depression Rating Scale (HDRS-17)',
            version: '1.0',
            totalScore: depScore,
            maxScore: 52,
            severity: depSeverity,
            badgeColor: depBadge,
            immediateRisk: isRisk,
            completedAt: testDate,
            questionsAnswered: 17,
            totalQuestions: 17,
          }
        : undefined,
      anxietyTest: hasAnx
        ? {
            instrumentId: 'HAMA-14',
            instrumentName: 'Hamilton Anxiety Rating Scale (HAM-A)',
            version: '1.0',
            totalScore: anxScore,
            maxScore: 56,
            severity: anxSeverity,
            badgeColor: anxBadge,
            immediateRisk: isRisk,
            completedAt: testDate,
            questionsAnswered: 14,
            totalQuestions: 14,
          }
        : undefined,
      overallStatus: hasDep && hasAnx ? 'Both Tests Completed' : hasDep ? 'Depression Test Only' : 'Anxiety Test Only',
      completionStatus: 'completed' as const,
      riskAlert: isRisk,
    };
  });
}

function deriveTestCompletionStatus(test: any): 'completed' | 'incomplete' {
  if (!test || typeof test !== 'object') return 'incomplete';
  if (test.completionStatus === 'completed') return 'completed';
  if (test.completionStatus === 'incomplete') return 'incomplete';
  const answered = Number(test.questionsAnswered ?? 0);
  const total = Number(test.totalQuestions ?? 0);
  return total > 0 && answered >= total ? 'completed' : 'incomplete';
}

function normalizeTestSummary(test: any): any {
  if (!test || typeof test !== 'object') return undefined;
  let cleanedSession = test.session;
  if (cleanedSession && typeof cleanedSession === 'object' && cleanedSession.patient?.paymentScreenshot) {
    const { paymentScreenshot: _omit, ...restPatient } = cleanedSession.patient;
    cleanedSession = {
      ...cleanedSession,
      patient: restPatient,
    };
  }
  return {
    ...test,
    session: cleanedSession,
    completionStatus: deriveTestCompletionStatus(test),
  };
}

function deriveRecordStatuses(
  depressionTest?: any,
  anxietyTest?: any
): {
  completionStatus: 'completed' | 'incomplete';
  overallStatus: 'Both Tests Completed' | 'Depression Test Only' | 'Anxiety Test Only' | 'Incomplete Test';
} {
  const depStatus = depressionTest ? deriveTestCompletionStatus(depressionTest) : null;
  const anxStatus = anxietyTest ? deriveTestCompletionStatus(anxietyTest) : null;

  if (depStatus === 'completed' && anxStatus === 'completed') {
    return { completionStatus: 'completed', overallStatus: 'Both Tests Completed' };
  }
  if (depStatus === 'completed' && !anxStatus) {
    return { completionStatus: 'completed', overallStatus: 'Depression Test Only' };
  }
  if (anxStatus === 'completed' && !depStatus) {
    return { completionStatus: 'completed', overallStatus: 'Anxiety Test Only' };
  }
  return { completionStatus: 'incomplete', overallStatus: 'Incomplete Test' };
}

function generateNextIndividualId(): string {
  let maxNum = 1050;
  for (const r of recordedIndividuals) {
    const match = typeof r.id === 'string' ? r.id.match(/^IND-(\d+)$/i) : null;
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `IND-${String(maxNum + 1).padStart(4, '0')}`;
}

function normalizeStoredRecord(raw: any): StoredIndividualRecord {
  const dep = normalizeTestSummary(raw.depressionTest);
  const anx = normalizeTestSummary(raw.anxietyTest);
  const derived = deriveRecordStatuses(dep, anx);
  const explicitStatus: 'completed' | 'incomplete' =
    raw.completionStatus === 'completed' || raw.completionStatus === 'incomplete'
      ? raw.completionStatus
      : derived.completionStatus;

  return {
    ...raw,
    depressionTest: dep,
    anxietyTest: anx,
    completionStatus: explicitStatus,
    overallStatus: derived.overallStatus,
    riskAlert: Boolean(raw.riskAlert || dep?.immediateRisk || anx?.immediateRisk),
  };
}

function loadIndividualsFromDisk(): StoredIndividualRecord[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(INDIVIDUALS_FILE)) {
      const content = fs.readFileSync(INDIVIDUALS_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.slice(0, MAX_INDIVIDUALS).map(normalizeStoredRecord);
      }
    }
  } catch (err) {
    console.error('[Records] Error reading individuals file:', err);
  }

  // Generate initial records only when disk file does not exist
  const sample = generateSampleIndividuals().map(normalizeStoredRecord);
  saveIndividualsToDisk(sample);
  return sample;
}

function saveIndividualsToDisk(records: StoredIndividualRecord[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const trimmed = records.slice(0, MAX_INDIVIDUALS);
    fs.writeFileSync(INDIVIDUALS_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Records] Error saving individuals file:', err);
  }
}

function sanitizeIncomingRecord(
  raw: any,
  allowAnonymous = false,
  options: {
    trustedExemptAdmin?: boolean;
    trustedAdminEmail?: string;
    trustedExemptionReason?: string;
    allowAdminExemptImport?: boolean;
  } = {}
): StoredIndividualRecord | null {
  if (!raw || typeof raw !== 'object') return null;

  const idStr =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim().slice(0, 64)
      : generateNextIndividualId();

  let patientName = typeof raw.patientName === 'string' ? raw.patientName.trim().slice(0, 120) : '';
  if (!patientName) {
    if (options.trustedExemptAdmin) {
      patientName =
        options.trustedAdminEmail && isSuperAdminEmail(options.trustedAdminEmail)
          ? 'Thrive&Flourish Super Admin'
          : 'Thrive&Flourish Admin';
    } else if (!allowAnonymous) {
      return null;
    } else {
      patientName = `Test Taker (${idStr})`;
    }
  }

  const lang: 'en' | 'hi' | 'as' =
    raw.language === 'hi' || raw.language === 'as' ? raw.language : 'en';

  // Server-authoritative paymentStatus resolution:
  // Regular/unauthenticated requests can NEVER forge 'admin_exempt'.
  let paymentStatus: 'paid' | 'unpaid' | 'admin_exempt';
  let paymentExemptionReason: string | undefined;

  if (options.trustedExemptAdmin) {
    if (raw.paymentStatus === 'paid') {
      paymentStatus = 'paid';
    } else {
      paymentStatus = 'admin_exempt';
      paymentExemptionReason = options.trustedExemptionReason || PAYMENT_EXEMPTION_REASON;
    }
  } else if (options.allowAdminExemptImport && raw.paymentStatus === 'admin_exempt') {
    paymentStatus = 'admin_exempt';
    paymentExemptionReason =
      typeof raw.paymentExemptionReason === 'string' && raw.paymentExemptionReason.trim()
        ? raw.paymentExemptionReason.trim().slice(0, 120)
        : PAYMENT_EXEMPTION_REASON;
  } else {
    paymentStatus = raw.paymentStatus === 'paid' ? 'paid' : 'unpaid';
    paymentExemptionReason = undefined;
  }

  const recordedAt =
    typeof raw.recordedAt === 'string' && !Number.isNaN(Date.parse(raw.recordedAt))
      ? new Date(raw.recordedAt).toISOString()
      : new Date().toISOString();

  const depressionTest = normalizeTestSummary(raw.depressionTest);
  const anxietyTest = normalizeTestSummary(raw.anxietyTest);
  const derived = deriveRecordStatuses(depressionTest, anxietyTest);

  const explicitCompletion: 'completed' | 'incomplete' =
    raw.completionStatus === 'completed' || raw.completionStatus === 'incomplete'
      ? raw.completionStatus
      : derived.completionStatus;

  return {
    id: idStr,
    patientName,
    patientEmail:
      typeof raw.patientEmail === 'string' && raw.patientEmail.trim()
        ? raw.patientEmail.trim().slice(0, 160)
        : options.trustedExemptAdmin
        ? options.trustedAdminEmail || PAYMENT_EXEMPT_ADMIN_EMAIL
        : undefined,
    whatsappCountryCode:
      typeof raw.whatsappCountryCode === 'string' && raw.whatsappCountryCode.trim()
        ? raw.whatsappCountryCode.trim().slice(0, 10)
        : '+91',
    whatsappNumber:
      typeof raw.whatsappNumber === 'string' && raw.whatsappNumber.trim()
        ? raw.whatsappNumber.trim().slice(0, 32)
        : options.trustedExemptAdmin
        ? 'Admin Account'
        : 'Not specified',
    therapistName:
      typeof raw.therapistName === 'string' && raw.therapistName.trim()
        ? raw.therapistName.trim().slice(0, 120)
        : undefined,
    therapistEmail:
      typeof raw.therapistEmail === 'string' && raw.therapistEmail.trim()
        ? raw.therapistEmail.trim().slice(0, 160)
        : undefined,
    paymentStatus,
    paymentExemptionReason,
    feeAmount:
      paymentStatus === 'admin_exempt'
        ? undefined
        : typeof raw.feeAmount === 'string' && raw.feeAmount.trim()
        ? raw.feeAmount.trim().slice(0, 32)
        : paymentStatus === 'paid'
        ? '₹499'
        : undefined,
    language: lang,
    recordedAt,
    depressionTest,
    anxietyTest,
    completionStatus: explicitCompletion,
    overallStatus: derived.overallStatus,
    riskAlert: Boolean(raw.riskAlert || depressionTest?.immediateRisk || anxietyTest?.immediateRisk),
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 1000) : undefined,
  };
}

function isPlaceholderName(name?: string): boolean {
  if (!name) return true;
  return /^(Test Taker|Anonymous|Patient #)/i.test(name.trim());
}

function mergeTestSummary(existingTest: any, incomingTest: any): any {
  if (!incomingTest) return existingTest;
  if (!existingTest) return incomingTest;
  const existingDone = deriveTestCompletionStatus(existingTest) === 'completed';
  const incomingDone = deriveTestCompletionStatus(incomingTest) === 'completed';
  // Never downgrade a completed test with a stale empty/less-complete snapshot
  if (existingDone && !incomingDone) {
    const incomingAnswered = Number(incomingTest.questionsAnswered ?? 0);
    if (incomingAnswered === 0) {
      return existingTest;
    }
  }
  return incomingTest;
}

function buildMonthlySummary(records: StoredIndividualRecord[]) {
  const buckets = new Map<
    string,
    {
      monthKey: string;
      year: number;
      month: number;
      uniquePatients: Set<string>;
      totalRecords: number;
      completedCount: number;
      incompleteCount: number;
      depressionCount: number;
      anxietyCount: number;
      bothCompletedCount: number;
      riskAlertCount: number;
      paidCount: number;
      adminExemptCount: number;
      depScoreSum: number;
      anxScoreSum: number;
    }
  >();

  for (const r of records) {
    const dt = new Date(r.recordedAt);
    if (Number.isNaN(dt.getTime())) continue;
    const year = dt.getFullYear();
    const month = dt.getMonth() + 1;
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;

    if (!buckets.has(monthKey)) {
      buckets.set(monthKey, {
        monthKey,
        year,
        month,
        uniquePatients: new Set<string>(),
        totalRecords: 0,
        completedCount: 0,
        incompleteCount: 0,
        depressionCount: 0,
        anxietyCount: 0,
        bothCompletedCount: 0,
        riskAlertCount: 0,
        paidCount: 0,
        adminExemptCount: 0,
        depScoreSum: 0,
        anxScoreSum: 0,
      });
    }
    const b = buckets.get(monthKey)!;
    const patientKey = `${r.patientName.toLowerCase()}::${r.whatsappNumber.replace(/\D/g, '') || r.id}`;
    b.uniquePatients.add(patientKey);
    b.totalRecords += 1;
    if (r.completionStatus === 'completed') {
      b.completedCount += 1;
    } else {
      b.incompleteCount += 1;
    }
    if (r.depressionTest) {
      b.depressionCount += 1;
      b.depScoreSum += Number(r.depressionTest.totalScore) || 0;
    }
    if (r.anxietyTest) {
      b.anxietyCount += 1;
      b.anxScoreSum += Number(r.anxietyTest.totalScore) || 0;
    }
    if (r.overallStatus === 'Both Tests Completed') b.bothCompletedCount += 1;
    if (r.riskAlert) b.riskAlertCount += 1;
    if (r.paymentStatus === 'paid') b.paidCount += 1;
    if (r.paymentStatus === 'admin_exempt') b.adminExemptCount += 1;
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    .map((b) => ({
      monthKey: b.monthKey,
      year: b.year,
      month: b.month,
      uniquePatients: b.uniquePatients.size,
      totalRecords: b.totalRecords,
      completedCount: b.completedCount,
      incompleteCount: b.incompleteCount,
      totalAssessments: b.depressionCount + b.anxietyCount,
      depressionCount: b.depressionCount,
      anxietyCount: b.anxietyCount,
      bothCompletedCount: b.bothCompletedCount,
      riskAlertCount: b.riskAlertCount,
      paidCount: b.paidCount,
      adminExemptCount: b.adminExemptCount,
      avgDepressionScore: b.depressionCount > 0 ? Number((b.depScoreSum / b.depressionCount).toFixed(1)) : null,
      avgAnxietyScore: b.anxietyCount > 0 ? Number((b.anxScoreSum / b.anxietyCount).toFixed(1)) : null,
    }));
}

// Initialize in-memory cache from existing disk file (never resets existing records)
recordedIndividuals = loadIndividualsFromDisk();

/**
 * GET /api/individuals (ADMIN ONLY)
 * Retrieve all stored patient assessment records
 */
app.get('/api/individuals', requireAdmin, (_req, res) => {
  res.json({
    success: true,
    capacity: MAX_INDIVIDUALS,
    count: recordedIndividuals.length,
    individuals: recordedIndividuals,
  });
});

/**
 * GET /api/crm/records (ADMIN ONLY)
 * Retrieve all CRM patient records along with monthly & overall report metrics
 */
app.get('/api/crm/records', requireAdmin, (_req, res) => {
  res.json({
    success: true,
    capacity: MAX_INDIVIDUALS,
    count: recordedIndividuals.length,
    individuals: recordedIndividuals,
    monthlySummary: buildMonthlySummary(recordedIndividuals),
  });
});

/**
 * GET /api/crm/find (ADMIN ONLY)
 * Dedicated CRM Record Finder supporting lookup by phone, name, email, or across all fields.
 * Query params:
 *   - q: search term
 *   - mode: 'all' | 'phone' | 'name' | 'email' (defaults to 'all')
 *   - phone / name / email: optional explicit field filters
 */
app.get('/api/crm/find', requireAdmin, (req, res) => {
  try {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const rawMode = typeof req.query.mode === 'string' ? req.query.mode.trim().toLowerCase() : 'all';
    const mode: 'all' | 'phone' | 'name' | 'email' =
      rawMode === 'phone' || rawMode === 'name' || rawMode === 'email' ? rawMode : 'all';

    const explicitPhone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';
    const explicitName = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    const explicitEmail = typeof req.query.email === 'string' ? req.query.email.trim() : '';

    if (!rawQ && !explicitPhone && !explicitName && !explicitEmail) {
      return res.json({
        success: true,
        query: '',
        mode,
        count: 0,
        matches: [],
      });
    }

    const qLower = rawQ.toLowerCase();
    const qDigits = rawQ.replace(/\D/g, '');
    const phoneDigits = explicitPhone.replace(/\D/g, '');
    const nameLower = explicitName.toLowerCase();
    const emailLower = explicitEmail.toLowerCase();

    const matches: {
      record: StoredIndividualRecord;
      matchedBy: ('name' | 'phone' | 'email' | 'id')[];
    }[] = [];

    for (const r of recordedIndividuals) {
      const matchedBy: ('name' | 'phone' | 'email' | 'id')[] = [];

      const fullPhoneStr = `${r.whatsappCountryCode || ''} ${r.whatsappNumber || ''}`.toLowerCase();
      const fullPhoneDigits = `${r.whatsappCountryCode || ''}${r.whatsappNumber || ''}`.replace(/\D/g, '');
      const localPhoneDigits = (r.whatsappNumber || '').replace(/\D/g, '');
      const patientEmailLower = (r.patientEmail || '').toLowerCase();
      const therapistEmailLower = (r.therapistEmail || '').toLowerCase();
      const patientNameLower = (r.patientName || '').toLowerCase();
      const therapistNameLower = (r.therapistName || '').toLowerCase();
      const idLower = (r.id || '').toLowerCase();

      // Explicit field-specific params (AND semantics when multiple explicit params provided)
      if (explicitPhone || explicitName || explicitEmail) {
        let ok = true;
        if (explicitPhone) {
          const phoneHit =
            (phoneDigits.length > 0 &&
              (fullPhoneDigits.includes(phoneDigits) || localPhoneDigits.includes(phoneDigits))) ||
            fullPhoneStr.includes(explicitPhone.toLowerCase());
          if (phoneHit) matchedBy.push('phone');
          else ok = false;
        }
        if (explicitName) {
          const nameHit = patientNameLower.includes(nameLower) || therapistNameLower.includes(nameLower);
          if (nameHit) matchedBy.push('name');
          else ok = false;
        }
        if (explicitEmail) {
          const emailHit = patientEmailLower.includes(emailLower) || therapistEmailLower.includes(emailLower);
          if (emailHit) matchedBy.push('email');
          else ok = false;
        }
        if (ok && matchedBy.length > 0) {
          matches.push({ record: r, matchedBy });
        }
        continue;
      }

      // Unified query + mode lookup
      if (mode === 'all' || mode === 'phone') {
        const phoneHit =
          (qDigits.length >= 2 &&
            (fullPhoneDigits.includes(qDigits) || localPhoneDigits.includes(qDigits))) ||
          (mode === 'phone' && fullPhoneStr.includes(qLower));
        if (phoneHit) matchedBy.push('phone');
      }

      if (mode === 'all' || mode === 'name') {
        const nameHit =
          patientNameLower.includes(qLower) ||
          (mode === 'all' && therapistNameLower.includes(qLower));
        if (nameHit) matchedBy.push('name');
      }

      if (mode === 'all' || mode === 'email') {
        const emailHit =
          (patientEmailLower.length > 0 && patientEmailLower.includes(qLower)) ||
          (therapistEmailLower.length > 0 && therapistEmailLower.includes(qLower));
        if (emailHit) matchedBy.push('email');
      }

      if (mode === 'all' && idLower.includes(qLower)) {
        matchedBy.push('id');
      }

      if (matchedBy.length > 0) {
        matches.push({ record: r, matchedBy });
      }
    }

    return res.json({
      success: true,
      query: rawQ || explicitPhone || explicitName || explicitEmail,
      mode,
      count: matches.length,
      matches,
    });
  } catch (err) {
    console.error('[CRM] Record finder error:', err);
    return res.status(500).json({ error: 'Failed to search CRM records.' });
  }
});

/**
 * POST /api/individuals (PUBLIC TEST TAKER INPUT CAPTURE)
 * Records EVERY new input of test takers without exceptions (both incomplete and completed tests)
 * strictly in the standardized CRM format.
 * Security: Never returns other patients' records in the response.
 */
app.post('/api/individuals', (req, res) => {
  try {
    // Check whether the caller holds an active server-verified Super Admin or approved admin session
    const activeAdmin = getActiveAdminSession(req);
    const trustedExemptAdmin = Boolean(activeAdmin && isPaymentExemptAdminEmail(activeAdmin.email));

    const sanitized = sanitizeIncomingRecord(req.body, true, {
      trustedExemptAdmin,
      trustedAdminEmail: activeAdmin?.email,
      trustedExemptionReason: activeAdmin ? getPaymentExemptionReasonForEmail(activeAdmin.email) : undefined,
    });
    if (!sanitized) {
      return res.status(400).json({ error: 'Valid individual input payload is required' });
    }

    const existingIndex = recordedIndividuals.findIndex((r) => {
      if (r.paymentStatus === 'admin_exempt' && !trustedExemptAdmin) {
        return false;
      }
      return (
        r.id === sanitized.id ||
        (!isPlaceholderName(sanitized.patientName) &&
          r.patientName.toLowerCase() === sanitized.patientName.toLowerCase() &&
          sanitized.whatsappNumber !== 'Not specified' &&
          sanitized.whatsappNumber !== 'Admin Account' &&
          r.whatsappNumber === sanitized.whatsappNumber)
      );
    });

    let savedRecord: StoredIndividualRecord;

    if (existingIndex >= 0) {
      const existing = recordedIndividuals[existingIndex];
      const mergedDep = mergeTestSummary(existing.depressionTest, sanitized.depressionTest);
      const mergedAnx = mergeTestSummary(existing.anxietyTest, sanitized.anxietyTest);
      const derived = deriveRecordStatuses(mergedDep, mergedAnx);

      const resolvedName =
        isPlaceholderName(sanitized.patientName) && !isPlaceholderName(existing.patientName)
          ? existing.patientName
          : sanitized.patientName;
      const resolvedPhone =
        sanitized.whatsappNumber === 'Not specified' && existing.whatsappNumber !== 'Not specified'
          ? existing.whatsappNumber
          : sanitized.whatsappNumber;

      let resolvedPayment: 'paid' | 'unpaid' | 'admin_exempt';
      if (existing.paymentStatus === 'paid' || sanitized.paymentStatus === 'paid') {
        resolvedPayment = 'paid';
      } else if (
        trustedExemptAdmin ||
        existing.paymentStatus === 'admin_exempt' ||
        sanitized.paymentStatus === 'admin_exempt'
      ) {
        resolvedPayment = 'admin_exempt';
      } else {
        resolvedPayment = 'unpaid';
      }

      const resolvedExemptionReason =
        resolvedPayment === 'admin_exempt'
          ? sanitized.paymentExemptionReason || existing.paymentExemptionReason || PAYMENT_EXEMPTION_REASON
          : undefined;

      savedRecord = {
        ...existing,
        ...sanitized,
        id: existing.id,
        patientName: resolvedName,
        patientEmail: sanitized.patientEmail || existing.patientEmail,
        whatsappCountryCode: sanitized.whatsappCountryCode || existing.whatsappCountryCode,
        whatsappNumber: resolvedPhone,
        therapistName: sanitized.therapistName || existing.therapistName,
        therapistEmail: sanitized.therapistEmail || existing.therapistEmail,
        paymentStatus: resolvedPayment,
        paymentExemptionReason: resolvedExemptionReason,
        feeAmount:
          resolvedPayment === 'admin_exempt'
            ? undefined
            : sanitized.feeAmount || existing.feeAmount || (resolvedPayment === 'paid' ? '₹499' : undefined),
        depressionTest: mergedDep,
        anxietyTest: mergedAnx,
        completionStatus: derived.completionStatus,
        overallStatus: derived.overallStatus,
        riskAlert: Boolean(mergedDep?.immediateRisk || mergedAnx?.immediateRisk || existing.riskAlert || sanitized.riskAlert),
        notes: sanitized.notes || existing.notes,
        recordedAt: new Date().toISOString(),
      };
      recordedIndividuals = [savedRecord, ...recordedIndividuals.filter((_, i) => i !== existingIndex)];
    } else {
      savedRecord = sanitized;
      recordedIndividuals.unshift(savedRecord);
    }

    if (recordedIndividuals.length > MAX_INDIVIDUALS) {
      recordedIndividuals = recordedIndividuals.slice(0, MAX_INDIVIDUALS);
    }

    saveIndividualsToDisk(recordedIndividuals);

    return res.json({
      success: true,
      individualId: savedRecord.id,
      completionStatus: savedRecord.completionStatus,
      paymentStatus: savedRecord.paymentStatus,
      paymentExemptionReason: savedRecord.paymentExemptionReason || null,
    });
  } catch (err: any) {
    console.error('[Records] Failed to save individual:', err);
    return res.status(500).json({ error: 'Failed to record individual test' });
  }
});

/**
 * POST /api/crm/import (ADMIN ONLY)
 * Bulk import patient records from parsed Excel/CSV rows with validation and deduplication.
 * Preserves all existing records without overwriting them.
 */
app.post('/api/crm/import', requireAdmin, (req, res) => {
  try {
    const incomingRows = req.body?.records;
    if (!Array.isArray(incomingRows) || incomingRows.length === 0) {
      return res.status(400).json({ error: 'No records provided for import.' });
    }
    if (incomingRows.length > 1000) {
      return res.status(400).json({ error: 'Import limit is 1,000 rows per upload.' });
    }

    const existingIds = new Set(recordedIndividuals.map((r) => r.id.toLowerCase()));
    const existingFingerprints = new Set(
      recordedIndividuals.map((r) => {
        const day = (r.recordedAt || '').slice(0, 10);
        const phone = (r.whatsappNumber || '').replace(/\D/g, '');
        return `${r.patientName.trim().toLowerCase()}::${phone}::${day}`;
      })
    );

    let imported = 0;
    let duplicates = 0;
    let failed = 0;
    const errors: string[] = [];
    const newRecords: StoredIndividualRecord[] = [];

    incomingRows.forEach((rawRow: any, idx: number) => {
      const sanitized = sanitizeIncomingRecord(rawRow, false, { allowAdminExemptImport: true });
      if (!sanitized) {
        failed += 1;
        if (errors.length < 25) {
          errors.push(`Row ${idx + 1}: Missing required Patient Name.`);
        }
        return;
      }

      const day = sanitized.recordedAt.slice(0, 10);
      const phone = sanitized.whatsappNumber.replace(/\D/g, '');
      const fingerprint = `${sanitized.patientName.trim().toLowerCase()}::${phone}::${day}`;

      if (existingIds.has(sanitized.id.toLowerCase()) || existingFingerprints.has(fingerprint)) {
        duplicates += 1;
        return;
      }

      existingIds.add(sanitized.id.toLowerCase());
      existingFingerprints.add(fingerprint);
      newRecords.push(sanitized);
      imported += 1;
    });

    if (newRecords.length > 0) {
      recordedIndividuals = [...newRecords, ...recordedIndividuals].slice(0, MAX_INDIVIDUALS);
      saveIndividualsToDisk(recordedIndividuals);
    }

    return res.json({
      success: true,
      imported,
      duplicates,
      failed,
      errors,
      count: recordedIndividuals.length,
      individuals: recordedIndividuals,
    });
  } catch (err) {
    console.error('[CRM] Import error:', err);
    return res.status(500).json({ error: 'Failed to process Excel import.' });
  }
});

/**
 * PATCH /api/crm/records/:id (ADMIN ONLY)
 * Update allowlisted administrative fields (notes, paymentStatus, feeAmount, therapistName, therapistEmail)
 */
app.patch('/api/crm/records/:id', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const idx = recordedIndividuals.findIndex((r) => r.id === id);
    if (idx < 0) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const current = recordedIndividuals[idx];
    const body = req.body || {};

    const nextPaymentStatus: 'paid' | 'unpaid' | 'admin_exempt' =
      body.paymentStatus === 'paid' ||
      body.paymentStatus === 'unpaid' ||
      body.paymentStatus === 'admin_exempt'
        ? body.paymentStatus
        : current.paymentStatus;

    const updated: StoredIndividualRecord = {
      ...current,
      patientEmail:
        typeof body.patientEmail === 'string'
          ? body.patientEmail.trim().slice(0, 160) || undefined
          : current.patientEmail,
      paymentStatus: nextPaymentStatus,
      paymentExemptionReason:
        nextPaymentStatus === 'admin_exempt'
          ? (typeof body.paymentExemptionReason === 'string' && body.paymentExemptionReason.trim()
              ? body.paymentExemptionReason.trim().slice(0, 120)
              : current.paymentExemptionReason || PAYMENT_EXEMPTION_REASON)
          : undefined,
      feeAmount:
        nextPaymentStatus === 'admin_exempt'
          ? undefined
          : typeof body.feeAmount === 'string'
          ? body.feeAmount.trim().slice(0, 32) || undefined
          : current.feeAmount,
      therapistName:
        typeof body.therapistName === 'string'
          ? body.therapistName.trim().slice(0, 120) || undefined
          : current.therapistName,
      therapistEmail:
        typeof body.therapistEmail === 'string'
          ? body.therapistEmail.trim().slice(0, 160) || undefined
          : current.therapistEmail,
      notes:
        typeof body.notes === 'string'
          ? body.notes.trim().slice(0, 1000) || undefined
          : current.notes,
    };

    recordedIndividuals[idx] = updated;
    saveIndividualsToDisk(recordedIndividuals);

    return res.json({
      success: true,
      record: updated,
      individuals: recordedIndividuals,
    });
  } catch (err) {
    console.error('[CRM] Update error:', err);
    return res.status(500).json({ error: 'Failed to update patient record.' });
  }
});

/**
 * POST /api/individuals/reset (ADMIN ONLY)
 * Reset records back to default sample
 */
app.post('/api/individuals/reset', requireAdmin, (_req, res) => {
  recordedIndividuals = generateSampleIndividuals();
  saveIndividualsToDisk(recordedIndividuals);
  res.json({
    success: true,
    count: recordedIndividuals.length,
    capacity: MAX_INDIVIDUALS,
    individuals: recordedIndividuals,
  });
});

/**
 * DELETE /api/individuals/:id & DELETE /api/crm/records/:id (ADMIN ONLY)
 * Delete specific individual record
 */
function handleDeleteIndividual(req: express.Request, res: express.Response) {
  const { id } = req.params;
  const before = recordedIndividuals.length;
  recordedIndividuals = recordedIndividuals.filter((r) => r.id !== id);
  if (recordedIndividuals.length === before) {
    return res.status(404).json({ error: 'Patient record not found.' });
  }
  saveIndividualsToDisk(recordedIndividuals);
  return res.json({
    success: true,
    count: recordedIndividuals.length,
    individuals: recordedIndividuals,
  });
}

app.delete('/api/individuals/:id', requireAdmin, handleDeleteIndividual);
app.delete('/api/crm/records/:id', requireAdmin, handleDeleteIndividual);

// ============================================================================
// STRICT UPI PAYMENT SCREENSHOT VALIDATION & CONTENT VERIFICATION
// ============================================================================
const UPI_VERIFY_ALLOWED_EXT = new Set(['jpg', 'jpeg', 'png']);
const UPI_VERIFY_ALLOWED_MIME = new Set(['image/jpeg', 'image/png']);
const UPI_VERIFY_MIN_BYTES = 1024; // 1 KB
const UPI_VERIFY_MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const UPI_VERIFY_MIN_DIM = 180; // px
const UPI_VERIFY_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const UPI_VERIFY_RATE_MAX = 25;
const upiVerifyRateLimitMap = new Map<string, { count: number; resetAt: number }>();

const UPI_PROHIBITED_EXT_LABELS: Record<string, string> = {
  pdf: 'PDF document',
  doc: 'Word document (.doc)',
  docx: 'Word document (.docx)',
  xls: 'Excel spreadsheet (.xls)',
  xlsx: 'Excel spreadsheet (.xlsx)',
  csv: 'CSV spreadsheet',
  gif: 'GIF image',
  bmp: 'BMP image',
  tif: 'TIFF image',
  tiff: 'TIFF image',
  webp: 'WEBP image',
  svg: 'SVG vector image',
  heic: 'HEIC image',
  heif: 'HEIF image',
  zip: 'ZIP archive',
  rar: 'RAR archive',
  '7z': '7Z compressed archive',
  tar: 'TAR archive',
  gz: 'GZIP archive',
};

function checkUpiVerifyRateLimit(ip: string): boolean {
  const now = Date.now();
  if (upiVerifyRateLimitMap.size > 1000) {
    for (const [key, entry] of upiVerifyRateLimitMap.entries()) {
      if (entry.resetAt <= now) upiVerifyRateLimitMap.delete(key);
    }
  }
  const existing = upiVerifyRateLimitMap.get(ip);
  if (!existing || existing.resetAt <= now) {
    upiVerifyRateLimitMap.set(ip, { count: 1, resetAt: now + UPI_VERIFY_RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= UPI_VERIFY_RATE_MAX) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getSafeFileExtension(fileName: string): string {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1).toLowerCase();
}

function detectServerBufferFormat(buf: Buffer): {
  format:
    | 'image/png'
    | 'image/jpeg'
    | 'pdf'
    | 'zip_or_office'
    | 'rar'
    | 'ole_office'
    | 'gif'
    | 'webp'
    | 'bmp'
    | 'tiff'
    | 'svg_or_xml'
    | 'unknown';
  label: string;
  width?: number;
  height?: number;
} {
  if (buf.length < 12) {
    return { format: 'unknown', label: 'truncated or empty file' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR chunk
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const isIhdr =
      buf[12] === 0x49 && buf[13] === 0x48 && buf[14] === 0x44 && buf[15] === 0x52;
    const width = isIhdr ? buf.readUInt32BE(16) : undefined;
    const height = isIhdr ? buf.readUInt32BE(20) : undefined;
    return { format: 'image/png', label: 'PNG image', width, height };
  }

  // JPEG: FF D8 FF + extract SOF dimensions if present
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let width: number | undefined;
    let height: number | undefined;
    let offset = 2;
    while (offset + 4 < buf.length) {
      if (buf[offset] !== 0xff) break;
      while (offset < buf.length && buf[offset] === 0xff) offset++;
      if (offset >= buf.length) break;
      const marker = buf[offset];
      offset++;
      if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
      if (offset + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.length) break;
      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < buf.length) {
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
        break;
      }
      offset += segLen;
    }
    return { format: 'image/jpeg', label: 'JPEG image', width, height };
  }

  // PDF: %PDF
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { format: 'pdf', label: 'PDF document' };
  }

  // ZIP / DOCX / XLSX: PK\x03\x04 or PK\x05\x06
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) {
    return { format: 'zip_or_office', label: 'ZIP / Office document (DOCX/XLSX)' };
  }

  // RAR: Rar!
  if (buf[0] === 0x52 && buf[1] === 0x61 && buf[2] === 0x72 && buf[3] === 0x21) {
    return { format: 'rar', label: 'RAR compressed archive' };
  }

  // Legacy DOC / XLS (OLE2): D0 CF 11 E0
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) {
    return { format: 'ole_office', label: 'Microsoft Office document (DOC/XLS)' };
  }

  // GIF: GIF8
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return { format: 'gif', label: 'GIF image' };
  }

  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { format: 'webp', label: 'WEBP image' };
  }

  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return { format: 'bmp', label: 'BMP image' };
  }

  // TIFF: II*\0 or MM\0*
  if (
    (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
    (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
  ) {
    return { format: 'tiff', label: 'TIFF image' };
  }

  // SVG / XML / HTML
  const headText = buf.subarray(0, 128).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html')
  ) {
    return { format: 'svg_or_xml', label: 'SVG / XML / HTML file' };
  }

  return { format: 'unknown', label: 'unrecognized binary format' };
}

const UPI_REJECTION_MESSAGES: Record<string, { title: string; message: string }> = {
  upi_failed: {
    title: 'Failed Payment Screenshot Rejected',
    message:
      'This screenshot shows a failed UPI transaction. Only screenshots showing a completed, successful UPI payment confirmation are accepted.',
  },
  upi_pending_or_processing: {
    title: 'Pending or Processing Payment Rejected',
    message:
      'This screenshot shows a pending or processing payment. Please wait until your UPI app confirms the payment as successful and upload that screenshot.',
  },
  upi_cancelled: {
    title: 'Cancelled Transaction Rejected',
    message:
      'This screenshot shows a cancelled or declined transaction. Please upload a screenshot of a successful UPI payment confirmation.',
  },
  bank_statement: {
    title: 'Bank Statement Screenshot Rejected',
    message:
      'Bank statements and account passbooks are not accepted. Please upload the individual successful UPI payment confirmation screen from your UPI app.',
  },
  transaction_history_list: {
    title: 'Transaction History List Rejected',
    message:
      'Payment history or transaction list screens are not accepted. Please tap into the completed transaction and upload the individual successful UPI confirmation screen.',
  },
  general_photo: {
    title: 'General Photograph Rejected',
    message:
      'General photographs are not accepted. Please upload a direct JPG, JPEG, or PNG screenshot of your successful UPI payment confirmation.',
  },
  scanned_document: {
    title: 'Scanned Document Rejected',
    message:
      'Scanned documents or printed pages are not accepted. Please upload a direct mobile screenshot of your successful UPI payment confirmation.',
  },
  blank_or_blurry: {
    title: 'Blurry or Unreadable Screenshot Rejected',
    message:
      'This image is too blurry, blank, cropped, or unreadable to verify a successful UPI confirmation. Please upload a clear, full screenshot from your UPI app.',
  },
  unrelated_screenshot: {
    title: 'Not a UPI Payment Confirmation',
    message:
      'This image does not show a recognizable successful UPI payment confirmation from Google Pay, PhonePe, Paytm, BHIM, or a banking UPI app.',
  },
};

/**
 * POST /api/verify-upi-screenshot
 * Strictly validates binary file format (magic bytes + extension + MIME cross-check)
 * and verifies that the image visibly shows a genuine successful UPI payment confirmation.
 * Fails closed on any ambiguity, prohibited category, or verification outage.
 */
app.post('/api/verify-upi-screenshot', async (req, res) => {
  try {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip) || 'unknown';

    if (!checkUpiVerifyRateLimit(clientIp)) {
      return res.status(429).json({
        verified: false,
        code: 'rate_limited',
        errorTitle: 'Too Many Verification Attempts',
        error: 'Too many screenshot verification requests. Please wait a few minutes and try again.',
      });
    }

    const { fileName, claimedMimeType, imageBase64 } = req.body || {};

    if (
      typeof fileName !== 'string' ||
      fileName.trim().length === 0 ||
      fileName.length > 260 ||
      typeof claimedMimeType !== 'string' ||
      typeof imageBase64 !== 'string' ||
      imageBase64.trim().length === 0
    ) {
      return res.status(400).json({
        verified: false,
        code: 'invalid_payload',
        errorTitle: 'Invalid Upload Request',
        error: 'Please select a valid JPG, JPEG, or PNG UPI payment confirmation screenshot.',
      });
    }

    // 1. Extension allowlist
    const ext = getSafeFileExtension(fileName);
    if (!ext || !UPI_VERIFY_ALLOWED_EXT.has(ext)) {
      const label = ext && UPI_PROHIBITED_EXT_LABELS[ext] ? UPI_PROHIBITED_EXT_LABELS[ext] : null;
      return res.status(400).json({
        verified: false,
        code: 'unsupported_extension',
        errorTitle: 'Unsupported File Format',
        error: label
          ? `${label} files are strictly prohibited. Please upload only a JPG, JPEG, or PNG screenshot of your successful UPI payment confirmation.`
          : 'Only JPG, JPEG, and PNG screenshots are allowed.',
      });
    }

    // 2. Claimed MIME allowlist
    const normalizedClaimedMime = claimedMimeType.toLowerCase().trim();
    if (!UPI_VERIFY_ALLOWED_MIME.has(normalizedClaimedMime)) {
      return res.status(400).json({
        verified: false,
        code: 'unsupported_mime',
        errorTitle: 'Unsupported MIME Type',
        error: 'Only image/jpeg and image/png screenshots are accepted.',
      });
    }

    // 3. Base64 decode & byte-size bounds
    const strippedBase64 = imageBase64
      .replace(/^data:[^;]+;base64,/i, '')
      .replace(/\s+/g, '');

    if (!/^[A-Za-z0-9+/=]+$/.test(strippedBase64)) {
      return res.status(400).json({
        verified: false,
        code: 'corrupt_base64',
        errorTitle: 'Corrupted Image Upload',
        error: 'Uploaded image data is invalid. Please re-upload a genuine JPG or PNG screenshot.',
      });
    }

    const fileBuffer = Buffer.from(strippedBase64, 'base64');
    if (fileBuffer.length < UPI_VERIFY_MIN_BYTES) {
      return res.status(400).json({
        verified: false,
        code: 'file_too_small',
        errorTitle: 'File Too Small or Empty',
        error: 'The uploaded file is empty or too small to be a genuine UPI payment screenshot.',
      });
    }

    if (fileBuffer.length > UPI_VERIFY_MAX_BYTES) {
      return res.status(400).json({
        verified: false,
        code: 'file_too_large',
        errorTitle: 'File Too Large',
        error: 'Uploaded screenshot exceeds the 8 MB size limit. Please upload a standard JPG or PNG screenshot.',
      });
    }

    // 4. Independent server-side binary magic-byte inspection
    const detected = detectServerBufferFormat(fileBuffer);
    if (detected.format !== 'image/jpeg' && detected.format !== 'image/png') {
      return res.status(400).json({
        verified: false,
        code: 'spoofed_or_renamed_file',
        errorTitle: 'Renamed or Prohibited File Rejected',
        error: `This file is named .${ext}, but its actual binary format is a ${detected.label}. Renamed or unsupported files are strictly rejected. Please upload a genuine JPG, JPEG, or PNG screenshot.`,
      });
    }

    // 5. Strict cross-match between extension, claimed MIME, and actual binary format
    const expectedMimeForExt = ext === 'png' ? 'image/png' : 'image/jpeg';
    if (detected.format !== expectedMimeForExt || detected.format !== normalizedClaimedMime) {
      return res.status(400).json({
        verified: false,
        code: 'extension_mime_mismatch',
        errorTitle: 'Extension & File Format Mismatch',
        error: `The file extension (.${ext}) does not match the actual image format (${detected.label}). Renamed files are strictly rejected — please upload the original JPG, JPEG, or PNG screenshot.`,
      });
    }

    // 6. Minimum readable dimensions check (when parsed from header)
    if (
      typeof detected.width === 'number' &&
      typeof detected.height === 'number' &&
      (detected.width < UPI_VERIFY_MIN_DIM || detected.height < UPI_VERIFY_MIN_DIM)
    ) {
      return res.status(400).json({
        verified: false,
        code: 'dimensions_too_small',
        errorTitle: 'Screenshot Resolution Too Low',
        error: `Uploaded image (${detected.width}×${detected.height}px) is too small to verify UPI payment details. Please upload a full-size screenshot.`,
      });
    }

    // 7. Multimodal UPI payment confirmation content verification (fail-closed)
    const ai = getAi();
    if (!ai) {
      return res.status(503).json({
        verified: false,
        code: 'verifier_unavailable',
        errorTitle: 'Verification Service Unavailable',
        error:
          'Automated UPI payment screenshot verification is currently unavailable. Uploads cannot be accepted without verification. Please try again shortly.',
      });
    }

    const verificationPrompt = `Examine this image carefully and determine whether it is a genuine screenshot of a SUCCESSFUL single UPI payment confirmation from a UPI app (such as Google Pay / GPay, PhonePe, Paytm, BHIM, Amazon Pay UPI, CRED UPI, or an Indian banking app's UPI payment confirmation screen).

STRICT APPROVAL CRITERIA (ALL must be visibly satisfied):
1. It is a genuine mobile or app screenshot of an INDIVIDUAL UPI payment confirmation screen (NOT a list/table of multiple transactions, NOT a bank statement/passbook, NOT a scanned paper document, NOT a general photo).
2. It visibly confirms a SUCCESSFUL / COMPLETED payment (e.g., green checkmark, "Paid", "Payment Successful", "Transaction Successful", "Completed", "Sent", etc.).
3. It visibly shows genuine UPI transaction confirmation details (such as amount paid, recipient/payee name or UPI ID, date/time, or UPI Transaction ID / UTR / Reference number).
4. The image is clear and legible enough to verify these details (NOT blurry, blank, heavily obscured, or cropped to hide status).

STRICT REJECTION CRITERIA (classify into the matching detectedCategory and set isValidUpiSuccess = false):
- upi_failed: Failed, unsuccessful, or error UPI payment.
- upi_pending_or_processing: Pending, processing, in-progress, or awaiting bank confirmation.
- upi_cancelled: Cancelled, declined, or reversed payment.
- bank_statement: Bank account statement, passbook, mini-statement, or SMS inbox list.
- transaction_history_list: Payment history or transaction list showing multiple transactions rather than a single confirmation receipt.
- general_photo: General photograph (person, object, scenery, camera photo of a screen/paper).
- scanned_document: Scanned document, invoice PDF render, printed paper, or ID card.
- blank_or_blurry: Blank, solid color, illegible, heavily blurred, or cropped so payment status cannot be confirmed.
- unrelated_screenshot: Any other screenshot (chat, settings, browser, QR code screen before paying, payment entry screen before paying, etc.).

Return JSON matching the schema strictly. If there is ANY doubt, set isValidUpiSuccess to false and confidence to "low".`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: detected.format,
              data: strippedBase64,
            },
          },
          { text: verificationPrompt },
        ],
      },
      config: {
        systemInstruction:
          'You are a strict UPI payment receipt verification classifier. Only approve clear, genuine screenshots showing a single completed and successful UPI payment confirmation. Reject all failed, pending, cancelled, statement, history list, blurry, blank, or non-UPI images. Never guess or give the benefit of the doubt.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isValidUpiSuccess: {
              type: Type.BOOLEAN,
              description: 'True ONLY if this is clearly a genuine successful single UPI payment confirmation screenshot.',
            },
            detectedCategory: {
              type: Type.STRING,
              description:
                'One of: upi_success, upi_failed, upi_pending_or_processing, upi_cancelled, bank_statement, transaction_history_list, general_photo, scanned_document, blank_or_blurry, unrelated_screenshot',
            },
            detectedApp: {
              type: Type.STRING,
              description: 'Name of detected UPI app (e.g., Google Pay, PhonePe, Paytm, BHIM, Banking UPI App) or None.',
            },
            hasTransactionIndicators: {
              type: Type.BOOLEAN,
              description: 'True if visible UPI confirmation details (status, amount/payee/UTR/time) are clearly legible.',
            },
            confidence: {
              type: Type.STRING,
              description: 'One of: high, medium, low',
            },
            rejectionReason: {
              type: Type.STRING,
              description: 'Short, specific plain-language reason if rejected, or empty string if approved.',
            },
          },
          required: [
            'isValidUpiSuccess',
            'detectedCategory',
            'detectedApp',
            'hasTransactionIndicators',
            'confidence',
            'rejectionReason',
          ],
        },
      },
    });

    const rawText = (response.text || '').trim();
    let parsed: {
      isValidUpiSuccess?: boolean;
      detectedCategory?: string;
      detectedApp?: string;
      hasTransactionIndicators?: boolean;
      confidence?: string;
      rejectionReason?: string;
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      console.warn('[UPI Verify] Model returned non-JSON response');
      return res.status(503).json({
        verified: false,
        code: 'verifier_parse_error',
        errorTitle: 'Could Not Verify Screenshot',
        error:
          'The screenshot could not be automatically verified. Please upload a clear, full JPG or PNG screenshot of your successful UPI payment confirmation.',
      });
    }

    const category = String(parsed.detectedCategory || 'unrelated_screenshot').trim().toLowerCase();
    const confidence = String(parsed.confidence || 'low').trim().toLowerCase();
    const approved =
      parsed.isValidUpiSuccess === true &&
      category === 'upi_success' &&
      parsed.hasTransactionIndicators === true &&
      (confidence === 'high' || confidence === 'medium');

    if (!approved) {
      const mapped = UPI_REJECTION_MESSAGES[category] || UPI_REJECTION_MESSAGES.unrelated_screenshot;
      const specificReason =
        typeof parsed.rejectionReason === 'string' && parsed.rejectionReason.trim().length > 10
          ? `${mapped.message} (${parsed.rejectionReason.trim()})`
          : mapped.message;

      return res.status(422).json({
        verified: false,
        code: category,
        errorTitle: mapped.title,
        error: specificReason,
      });
    }

    const cleanApp =
      typeof parsed.detectedApp === 'string' &&
      parsed.detectedApp.trim().length > 0 &&
      parsed.detectedApp.trim().toLowerCase() !== 'none'
        ? parsed.detectedApp.trim().slice(0, 60)
        : 'UPI App';

    const verifiedAt = new Date().toISOString();
    const verificationToken = crypto.randomBytes(12).toString('hex');

    return res.status(200).json({
      verified: true,
      detectedApp: cleanApp,
      mimeType: detected.format,
      verifiedAt,
      verificationToken,
    });
  } catch (err: any) {
    console.error('[UPI Verify] Verification error:', err?.message || err);
    return res.status(503).json({
      verified: false,
      code: 'verification_error',
      errorTitle: 'Verification Could Not Be Completed',
      error:
        'We could not verify your UPI payment screenshot right now. Please try re-uploading a clear JPG, JPEG, or PNG screenshot in a moment.',
    });
  }
});

// Vite middleware & Server Initialization with WebSocket for Gemini Live API
async function start() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // Handle upgrade requests specifically for /api/live
  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/api/live') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch (e) {
      console.error('WebSocket upgrade error:', e);
    }
  });

  // Gemini Live API session handler
  wss.on('connection', async (clientWs: WebSocket, req) => {
    let liveSession: any = null;
    let isAlive = true;

    clientWs.on('close', () => {
      isAlive = false;
      if (liveSession) {
        try {
          liveSession.close();
        } catch (e) {
          // ignore
        }
      }
    });

    clientWs.on('error', (err) => {
      console.warn('Client WebSocket error:', err);
    });

    try {
      const ai = getAi();
      if (!ai) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            error:
              'Gemini API key is not yet configured. You can use the fallback speech mode or configure GEMINI_API_KEY in Settings.',
          })
        );
        return;
      }

      const url = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
      const initialLang = url.searchParams.get('lang') || 'en';
      const initialContext = url.searchParams.get('context') || '';
      const liveVoiceProfile = getVoiceProfile(initialLang);

      // Connect to Gemini Live API with model gemini-3.8-live using the dedicated language voice profile
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: liveVoiceProfile.voiceName },
            },
          },
          systemInstruction: getLiveSystemInstruction(liveVoiceProfile.lang, initialContext),
          outputAudioTranscription: {},
          inputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            if (isAlive && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'session_ready',
                  model: 'gemini-3.8-live',
                  lang: liveVoiceProfile.lang,
                  voiceName: liveVoiceProfile.voiceName,
                  locale: liveVoiceProfile.locale,
                })
              );
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (!isAlive || clientWs.readyState !== WebSocket.OPEN) return;

            // Forward model audio and text parts
            const parts = message.serverContent?.modelTurn?.parts;
            if (parts) {
              for (const part of parts) {
                if (part.inlineData?.data) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'audio',
                      audio: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    })
                  );
                }
                if (part.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'model_text',
                      text: part.text,
                    })
                  );
                }
              }
            }

            // Forward real-time speech-to-text transcriptions
            if (message.serverContent?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'output_transcription',
                  text: message.serverContent.outputTranscription.text,
                })
              );
            }

            if (message.serverContent?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'input_transcription',
                  text: message.serverContent.inputTranscription.text,
                })
              );
            }

            // Forward interruption signal
            if (message.serverContent?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }

            // Forward turn completion
            if (message.serverContent?.turnComplete) {
              clientWs.send(JSON.stringify({ type: 'turn_complete' }));
            }
          },
          onerror: (err: any) => {
            console.error('Gemini Live API callback error:', err);
            if (isAlive && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  error: err?.message || 'Gemini Live stream error',
                })
              );
            }
          },
          onclose: () => {
            if (isAlive && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'session_closed' }));
            }
          },
        },
      });

      // Process incoming client audio chunks and text messages
      clientWs.on('message', (raw) => {
        if (!liveSession) return;
        try {
          const data = JSON.parse(raw.toString());
          if (data.type === 'audio' && data.audio) {
            liveSession.sendRealtimeInput({
              audio: {
                data: data.audio,
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          } else if (data.type === 'text' && data.text) {
            liveSession.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts: [{ text: data.text }],
                },
              ],
              turnComplete: true,
            });
          }
        } catch (msgErr) {
          console.error('Error handling client message:', msgErr);
        }
      });
    } catch (connErr: any) {
      console.error('Failed to establish Gemini Live connection:', connErr);
      if (isAlive && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            error: connErr?.message || 'Could not connect to Gemini Live session',
          })
        );
      }
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Resolve static dist path whether running from root or dist/
    const distPath = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'))
      ? path.join(process.cwd(), 'dist')
      : fs.existsSync(path.join(__dirname, 'index.html'))
      ? __dirname
      : path.join(process.cwd(), 'dist');

    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(indexPath);
      } else {
        res.status(200).send('<!doctype html><html><body><div id="root"></div></body></html>');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Clinical Screening Engine running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`);
  });

  // In production (Cloud Run), if the primary listening port is not 3000,
  // also bind a non-crashing secondary listener on port 3000 for any reverse proxy
  if (isProduction && PORT !== 3000) {
    try {
      const secondaryServer = http.createServer(app);
      secondaryServer.on('error', (err: any) => {
        if (err.code !== 'EADDRINUSE') {
          console.warn('Secondary port listener notice:', err.message);
        }
      });
      secondaryServer.listen(3000, '0.0.0.0', () => {
        console.log('Clinical Screening Engine also listening on port 3000');
      });
    } catch (e) {
      // ignore
    }
  }
}

start();
