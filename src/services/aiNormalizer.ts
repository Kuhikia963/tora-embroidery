/**
 * NATURAL LANGUAGE NORMALIZER & CONVERSATIONAL BRIDGE
 *
 * Responsibilities:
 * - Normalizing natural spoken input ("The fourth one", "Choice two", "That's me") into option_id
 * - Detecting ambiguity ("Did you mean choice three or choice four?")
 * - Handling voice commands ("Speak slower", "Repeat that", "I didn't understand")
 * - Acknowledging emotional responses ("Thank you for telling me. That sounds difficult...")
 * - Identifying safety/crisis expressions for calm crisis response triage
 *
 * NOTE: The conversational layer ONLY identifies option_id or intent.
 * It NEVER assigns, infers, or modifies a score.
 */

import {
  AppLanguage,
  NormalizationResult,
  ScreeningQuestion,
} from '../types/clinical';

export class AiNormalizer {
  /**
   * Evaluates primary speech transcript plus up to 3 Web Speech alternatives so short spoken
   * choices misheard as homophones ("two"->"to", "four"->"for") resolve reliably.
   */
  public static normalizeResponseWithAlternatives(
    alternatives: string[],
    question: ScreeningQuestion,
    lang: AppLanguage,
    currentAmbiguityOptions?: [number, number]
  ): NormalizationResult {
    const cleanedAlts = alternatives.map((a) => (a || '').trim()).filter(Boolean);
    if (cleanedAlts.length === 0) {
      return this.normalizeResponse('', question, lang, currentAmbiguityOptions);
    }

    let primaryResult: NormalizationResult | null = null;
    for (let i = 0; i < cleanedAlts.length; i++) {
      const res = this.normalizeResponse(cleanedAlts[i], question, lang, currentAmbiguityOptions);
      if (i === 0) primaryResult = res;
      if (
        (res.intent === 'option_selected' && res.selected_option !== null && res.confidence !== 'low') ||
        res.intent === 'repeat_question' ||
        res.intent === 'read_options_again' ||
        res.intent === 'repeat_last_option' ||
        res.intent === 'simplify_question' ||
        res.intent === 'pause_requested' ||
        res.intent === 'resume_requested' ||
        res.intent === 'speed_change' ||
        res.intent === 'language_change'
      ) {
        return res;
      }
    }

    return primaryResult || this.normalizeResponse(cleanedAlts[0], question, lang, currentAmbiguityOptions);
  }

  /**
   * Fast, deterministic local rule & pattern matching.
   * Runs instantly on client, with server-side AI fallback if needed.
   */
  public static normalizeResponse(
    userInput: string,
    question: ScreeningQuestion,
    lang: AppLanguage,
    currentAmbiguityOptions?: [number, number]
  ): NormalizationResult {
    const raw = userInput.trim();
    // Strip trailing/leading punctuation so "1." or "Choice 2." or "Three!" match cleanly
    const clean = raw
      .toLowerCase()
      .replace(/[.,/#!$%^&*;:{}=\-_`~()?"']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Reject non-speech ambient acoustic noise artifacts (e.g. coughs, throat clear, fan rustle, clicks)
    const noisePatterns = [
      /^\[?(cough|coughs|coughing|throat clearing|sigh|gasp|sneeze|snort|groan|laughter|laughing|applause|music|noise|silence|background noise)\]?$/i,
      /^(\*|\()?(cough|sigh|throat clear|background noise)(\*|\))?$/i,
      /^(shh+|psst|tsk|aha|huh|hmm+)$/i,
    ];
    if (!clean || noisePatterns.some((p) => p.test(clean))) {
      return {
        intent: 'unrecognized',
        selected_option: null,
        confidence: 'low',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }

    // 0. EXPLICIT PATIENT LANGUAGE SWITCH REQUEST (Patient Language Lock Rule 2, 3, 4)
    // Checks strictly for explicit requests to switch conversation language.
    // Explanation questions like "What does this question mean in English?" MUST NOT switch language.
    const isExplanationQuery =
      clean.includes('what does') ||
      clean.includes('what do') ||
      clean.includes('mean in') ||
      clean.includes('meaning in') ||
      clean.includes('का क्या मतलब') ||
      clean.includes('অৰ্থ কি');

    if (!isExplanationQuery) {
      // Check explicit request for English
      const explicitEnglish =
        clean.includes('speak to me in english') ||
        clean.includes('speak in english') ||
        clean.includes('can we speak in english') ||
        clean.includes('could we speak in english') ||
        clean.includes('switch to english') ||
        clean.includes('switch language to english') ||
        clean.includes('change to english') ||
        clean.includes('change language to english') ||
        clean.includes('change the language to english') ||
        clean.includes('please continue in english') ||
        clean.includes('continue in english') ||
        clean.includes('talk in english') ||
        clean.includes('talk to me in english') ||
        clean === 'english please' ||
        clean === 'in english please' ||
        clean.includes('अंग्रेजी में बोलो') ||
        clean.includes('अंग्रेजी में बात करो') ||
        clean.includes('इंग्लिश में बोलो') ||
        clean.includes('इंग्लिश में बात करो') ||
        clean.includes('ইংৰাজীত কোৱা') ||
        clean.includes('ইংৰাজীত কথা পাতক');

      // Check explicit request for Hindi
      const explicitHindi =
        clean.includes('speak to me in hindi') ||
        clean.includes('speak in hindi') ||
        clean.includes('can we speak in hindi') ||
        clean.includes('could we speak in hindi') ||
        clean.includes('switch to hindi') ||
        clean.includes('switch language to hindi') ||
        clean.includes('change to hindi') ||
        clean.includes('change language to hindi') ||
        clean.includes('change the language to hindi') ||
        clean.includes('please continue in hindi') ||
        clean.includes('continue in hindi') ||
        clean.includes('talk in hindi') ||
        clean.includes('talk to me in hindi') ||
        clean === 'hindi please' ||
        clean === 'in hindi please' ||
        clean.includes('हिंदी में बोलो') ||
        clean.includes('हिंदी में बात करो') ||
        clean.includes('हिंदी में बात करें') ||
        clean.includes('हिंदी भाषा में बोलो') ||
        clean.includes('हিন্দীত কোৱা') ||
        clean.includes('হিন্দীত কথা পাতক');

      // Check explicit request for Assamese
      const explicitAssamese =
        clean.includes('speak to me in assamese') ||
        clean.includes('speak in assamese') ||
        clean.includes('can we speak in assamese') ||
        clean.includes('could we speak in assamese') ||
        clean.includes('switch to assamese') ||
        clean.includes('switch language to assamese') ||
        clean.includes('change to assamese') ||
        clean.includes('change language to assamese') ||
        clean.includes('change the language to assamese') ||
        clean.includes('please continue in assamese') ||
        clean.includes('continue in assamese') ||
        clean.includes('talk in assamese') ||
        clean.includes('talk to me in assamese') ||
        clean === 'assamese please' ||
        clean === 'in assamese please' ||
        clean.includes('অসমীয়াত কোৱা') ||
        clean.includes('অসমীয়াত কথা পাতক') ||
        clean.includes('অসমীয়া ভাষাত কোৱা') ||
        clean.includes('অসমীয়াত বুলি কোৱা') ||
        clean.includes('असमिया में बोलो') ||
        clean.includes('असमिया में बात करो');

      // Check explicit request for Bengali or other regional languages
      const explicitOther =
        clean.includes('bengali') ||
        clean.includes('bangla') ||
        clean.includes('বাংলা') ||
        clean.includes('बंगाली');

      if (explicitEnglish) {
        return {
          intent: 'language_change',
          selected_option: null,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: 'Understood, continuing in English.',
          target_language: 'en',
          raw_transcript: raw,
        };
      }
      if (explicitHindi) {
        return {
          intent: 'language_change',
          selected_option: null,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: 'नमस्ते, अब हम हिंदी में बात करेंगे।',
          target_language: 'hi',
          raw_transcript: raw,
        };
      }
      if (explicitAssamese) {
        return {
          intent: 'language_change',
          selected_option: null,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: 'নমস্কাৰ, এতিয়া আমি অসমীয়াত কথা পাতিম।',
          target_language: 'as',
          raw_transcript: raw,
        };
      }
      if (explicitOther && (clean.includes('speak') || clean.includes('change') || clean.includes('switch') || clean.includes('continue'))) {
        const ack =
          lang === 'hi'
            ? 'वर्तमान में मैं हिंदी, असमिया और अंग्रेज़ी में उपलब्ध हूँ। आप इनमें से किसमें बात करना चाहेंगे?'
            : lang === 'as'
            ? 'বৰ্তমান মই অসমীয়া, হিন্দী আৰু ইংৰাজীত উপলব্ধ। আপুনি কোনটো বাছি ল’ব?'
            : 'Currently, I support English, Hindi, and Assamese. Which of these would you prefer?';
        return {
          intent: 'emotional_statement',
          selected_option: null,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: ack,
          raw_transcript: raw,
        };
      }
    }

    // 1. Check Voice Control Commands: "speak slower" / "slow down"
    if (
      clean.includes('speak slower') ||
      clean.includes('speak slow') ||
      clean.includes('talk slower') ||
      clean.includes('talk slow') ||
      clean.includes('slow down') ||
      clean === 'slower' ||
      clean === 'slow' ||
      clean.includes('too fast') ||
      clean.includes('go slow') ||
      clean.includes('आहिस्ता') ||
      clean.includes('धीरे बोलो') ||
      clean.includes('धीमे बोलो') ||
      clean.includes('লাহেকৈ কোৱা') ||
      clean.includes('লাহে লাহে কোৱা')
    ) {
      const ack =
        lang === 'hi'
          ? 'मैं आपके लिए थोड़ा धीरे बोलूंगी।'
          : lang === 'as'
          ? "মই আপোনাৰ বাবে অলপ লাহেকৈ ক'ম।"
          : 'I will speak a little slower for you.';
      return {
        intent: 'speed_change',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        speed_target: 'slow',
        raw_transcript: raw,
      };
    }

    // Voice Control Commands: "speak fast" / "speak faster" / "speed up"
    if (
      clean.includes('speak fast') ||
      clean.includes('speak faster') ||
      clean.includes('talk fast') ||
      clean.includes('talk faster') ||
      clean.includes('speed up') ||
      clean === 'faster' ||
      clean === 'fast' ||
      clean.includes('too slow') ||
      clean.includes('go faster') ||
      clean.includes('तेज़ बोलो') ||
      clean.includes('जल्दी बोलो') ||
      clean.includes('সোনকালে কোৱা') ||
      clean.includes('বেগাই কোৱা')
    ) {
      const ack =
        lang === 'hi'
          ? 'मैं थोड़ा तेज़ बोलूंगी।'
          : lang === 'as'
          ? "মই অলপ সোনকালে ক'ম।"
          : 'I will speak a little faster.';
      return {
        intent: 'speed_change',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        speed_target: 'fast',
        raw_transcript: raw,
      };
    }

    // 1b. Check "Speak Louder" Commands
    if (
      clean.includes('speak louder') ||
      clean.includes('talk louder') ||
      clean.includes('louder') ||
      clean.includes('volume up') ||
      clean.includes('turn up the volume') ||
      clean.includes('turn up volume') ||
      clean.includes("can't hear") ||
      clean.includes('cannot hear') ||
      clean.includes('hard to hear') ||
      clean.includes('आवाज़ बढ़ाओ') ||
      clean.includes('तेज़ आवाज़') ||
      clean.includes('ज़ोर से बोलो') ||
      clean.includes('জোৰেৰে কোৱা') ||
      clean.includes('শব্দ বঢ়াওক')
    ) {
      const ack =
        lang === 'hi'
          ? 'मैं थोड़ा और तेज़ आवाज़ में बोलूँगी।'
          : lang === 'as'
          ? "মই অলপ জোৰেৰে ক'ম যাতে স্পষ্টকৈ শুনে।"
          : 'I will speak a little louder for you.';
      return {
        intent: 'volume_change',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        volume_target: 'louder',
        raw_transcript: raw,
      };
    }

    // 1c. Check "Stop / Pause / Wait a moment / Hold on" Commands (Rule 2 & 6)
    if (
      clean === 'stop' ||
      clean === 'pause' ||
      clean === 'hold on' ||
      clean === 'wait' ||
      clean.includes('wait a moment') ||
      clean.includes('wait a minute') ||
      clean.includes('wait a sec') ||
      clean.includes('hold on a second') ||
      clean.includes('just a moment') ||
      clean.includes('just a minute') ||
      clean.includes('रुको') ||
      clean.includes('एक मिनट') ||
      clean.includes('थोड़ा रुको') ||
      clean.includes('ठहरो') ||
      clean.includes('ৰ’ব') ||
      clean.includes('অলপ ৰ’ব') ||
      clean.includes('এক মিনিট ৰ’ব')
    ) {
      const ack =
        lang === 'hi'
          ? 'मैं यहीं रुकती हूँ। जब आप तैयार हों, बस बताएं।'
          : lang === 'as'
          ? 'মই ৰৈছোঁ। আপুনি যেতিয়া সাজু হয়, জনাব।'
          : "I have paused for you. Take your time, and let me know when you're ready to continue.";
      return {
        intent: 'pause_requested',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 1d. Check "More Time" Request (Rule 4 & 6)
    if (
      clean.includes('more time') ||
      clean.includes('need time') ||
      clean.includes('little time') ||
      clean.includes('give me time') ||
      clean.includes('समय चाहिए') ||
      clean.includes('और समय') ||
      clean.includes('সময় লাগিব') ||
      clean.includes('অলপ সময় দিয়ক')
    ) {
      const ack =
        lang === 'hi'
          ? 'बिल्कुल, आप जितना समय चाहें लें। मैं शांत रहकर आपकी प्रतीक्षा करूंगी।'
          : lang === 'as'
          ? 'নিশ্চয়, যিমান সময় লাগে লওক। মই ইয়াত শান্তভাৱে ৰৈছোঁ।'
          : "Take all the time you need. I'll wait quietly until you're ready.";
      return {
        intent: 'more_time_requested',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 1e. Check "I Need a Break" Request (Rule 6)
    if (
      clean.includes('need a break') ||
      clean.includes('take a break') ||
      clean.includes('want a break') ||
      clean.includes('break please') ||
      clean === 'break' ||
      clean.includes('ब्रेक चाहिए') ||
      clean.includes('थोड़ा आराम') ||
      clean.includes('বিৰতি লাগে') ||
      clean.includes('অলপ জিৰণি')
    ) {
      const ack =
        lang === 'hi'
          ? 'बिल्कुल, आप आराम से ब्रेक लें। आपके सारे उत्तर सुरक्षित हैं। जब भी आप तैयार हों, हम आगे बढ़ेंगे।'
          : lang === 'as'
          ? 'নিশ্চয়, আপুনি বিশ্ৰাম লওক। আপোনাৰ সকলো উত্তৰ সুৰক্ষিত আছে। সাজু হ’লে আমি পুনৰ আৰম্ভ কৰিম।'
          : "Take a break whenever you need. Your answers and progress are completely safe. Whenever you're ready, we can continue right from here.";
      return {
        intent: 'break_requested',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 1f. Check "Resume / Let's continue / Ready" Request (Rule 6)
    if (
      clean.includes('let s continue') ||
      clean.includes("let's continue") ||
      clean.includes('ready to continue') ||
      clean.includes('i am ready') ||
      clean.includes("i'm ready") ||
      clean.includes('resume') ||
      clean.includes('start again') ||
      clean.includes('go ahead') ||
      clean.includes('शुरू करो') ||
      clean.includes('आगे बढ़ो') ||
      clean.includes('मैं तैयार हूँ') ||
      clean.includes('মই সাজু') ||
      clean.includes('আগবাঢ়ক') ||
      clean.includes('আৰম্ভ কৰক')
    ) {
      const ack =
        lang === 'hi'
          ? 'बहुत अच्छा, चलिए जारी रखते हैं।'
          : lang === 'as'
          ? 'বৰ ভাল কথা, আহক আগবাঢ়োঁ।'
          : 'Wonderful, let us continue.';
      return {
        intent: 'resume_requested',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 1g. Check "Skip this question" Request (Rule 6)
    if (
      clean.includes('skip this question') ||
      clean.includes('skip question') ||
      clean === 'skip' ||
      clean.includes('छोड़ दो') ||
      clean.includes('इस सवाल को छोड़ो') ||
      clean.includes('এই প্ৰশ্নটো এৰি দিয়া') ||
      clean.includes('এৰি দিয়ক')
    ) {
      const ack =
        lang === 'hi'
          ? 'ठीक है, हम इस सवाल को छोड़कर आगे बढ़ सकते हैं।'
          : lang === 'as'
          ? 'ঠিক আছে, এই প্ৰশ্নটো এৰি আমি পিছৰটোলৈ যাব পাৰোঁ।'
          : 'Understood, skipping this question and moving ahead.';
      return {
        intent: 'skip_requested',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 1h. Check Incomplete / Unclear Instructions (Rule 3)
    const incompletePatterns = [
      /^(can you make that|can you please|could you please|can you|could you|would you|what if|i want to|i wanted to|is it possible)\s*$/i,
      /^(can you|could you|please)\s+(make|do|say)\s*$/i,
    ];
    if (incompletePatterns.some((p) => p.test(clean))) {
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
        raw_transcript: raw,
      };
    }
    // 2a-1. Check "Read the options again" Commands
    if (
      clean.includes('read the options again') ||
      clean.includes('read options again') ||
      clean.includes('read options') ||
      clean.includes('read the choices again') ||
      clean.includes('read choices again') ||
      clean.includes('read choices') ||
      clean.includes('options again') ||
      clean.includes('choices again') ||
      clean.includes('tell me the options') ||
      clean.includes('tell me the choices') ||
      clean.includes('list the options') ||
      clean.includes('विकल्प फिर से बोलो') ||
      clean.includes('विकल्प पढ़ो') ||
      clean.includes('বিকল্পবোৰ আকৌ কোৱা') ||
      clean.includes('বিকল্পবোৰ পঢ়ক')
    ) {
      const ack =
        lang === 'hi'
          ? 'जरूर, मैं विकल्प फिर से पढ़ती हूँ।'
          : lang === 'as'
          ? 'নিশ্চয়, মই বিকল্পবোৰ আকৌ পঢ়িছোঁ।'
          : 'Reading the options again for you.';
      return {
        intent: 'read_options_again',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 2a-2. Check "Repeat the last option" Commands
    if (
      clean.includes('repeat the last option') ||
      clean.includes('repeat last option') ||
      clean.includes('repeat last choice') ||
      clean.includes('repeat the last choice') ||
      clean.includes('last option again') ||
      clean.includes('what was the last option') ||
      clean.includes('आखिरी विकल्प') ||
      clean.includes('पिछला विकल्प') ||
      clean.includes('শেষৰ বিকল্প')
    ) {
      const ack =
        lang === 'hi'
          ? 'ज़रूर, मैं आखिरी विकल्प दोहराती हूँ।'
          : lang === 'as'
          ? 'নিশ্চয়, মই শেষৰ বিকল্পটো পুনৰ কৈছোঁ।'
          : 'Repeating the last option for you.';
      return {
        intent: 'repeat_last_option',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    if (
      clean === 'repeat' ||
      clean === 'repeat that' ||
      clean.includes('repeat that') ||
      clean.includes('repeat question') ||
      clean.includes('can you repeat') ||
      clean.includes('could you repeat') ||
      clean.includes('please repeat') ||
      clean.includes('say that again') ||
      clean.includes('say it again') ||
      clean.includes('what was the question') ||
      clean.includes("didn't hear") ||
      clean.includes('दोहराओ') ||
      clean.includes('फिर से बोलो') ||
      clean.includes('पुनः कहो') ||
      clean.includes('পুনৰ কোৱা') ||
      clean.includes('আকৌ কোৱা')
    ) {
      const ack =
        lang === 'hi'
          ? 'ज़रूर, मैं आपके लिए सवाल फिर से दोहराती हूँ।'
          : lang === 'as'
          ? 'নিশ্চয়, মই প্ৰশ্নটো পুনৰ কৈছোঁ।'
          : 'Of course, let me repeat the question for you.';
      return {
        intent: 'repeat_question',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 2b. Check "Next Question / Continue" Commands
    if (
      clean === 'next' ||
      clean === 'next question' ||
      clean === 'continue' ||
      clean === 'move on' ||
      clean === 'go to next' ||
      clean === 'go next' ||
      clean === 'skip' ||
      clean.includes('next question') ||
      clean.includes('go to the next') ||
      clean.includes('move to next') ||
      clean.includes('अगला सवाल') ||
      clean.includes('आगे बढ़ो') ||
      clean.includes('आगे चलो') ||
      clean.includes('পরবর্তী প্রশ্ন') ||
      clean.includes('পিছৰ প্ৰশ্ন') ||
      clean.includes('পিছৰটো')
    ) {
      const ack =
        lang === 'hi'
          ? 'अगले सवाल पर चलते हैं।'
          : lang === 'as'
          ? 'পিছৰ প্ৰশ্নলৈ আগবাঢ়িছোঁ।'
          : 'Moving to the next question.';
      return {
        intent: 'next_question',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 3. Check "Simplify / I didn't understand" Commands
    if (
      clean.includes("didn't understand") ||
      clean.includes("did not understand") ||
      clean.includes("i didn't understand") ||
      clean.includes("i did not understand") ||
      clean.includes("don't understand") ||
      clean.includes("i don't understand") ||
      clean.includes("didn't get that") ||
      clean.includes("didn't get it") ||
      clean.includes("i didn't get it") ||
      clean.includes('not understanding') ||
      clean.includes('what do you mean') ||
      clean.includes('what does that mean') ||
      clean.includes('what does this mean') ||
      clean.includes('explain it') ||
      clean.includes('explain this') ||
      clean.includes('make it simple') ||
      clean.includes('simplify') ||
      clean.includes('समझ नहीं आया') ||
      clean.includes('समझ में नहीं आया') ||
      clean.includes('बुझि পোৱা নাই') ||
      clean.includes('বুজি নাপালোঁ') ||
      clean.includes('বুজি পোৱা নাই')
    ) {
      const ack =
        lang === 'hi'
          ? 'कोई बात नहीं, मैं इसे और सरल शब्दों में समझाती हूँ।'
          : lang === 'as'
          ? 'একো চিন্তা নকৰিব, মই ইয়াক অধিক সহজকৈ বুজাই দিছোঁ।'
          : "That's completely okay. Let me say it more simply.";
      return {
        intent: 'simplify_question',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: ack,
        raw_transcript: raw,
      };
    }

    // 4. Check "Repeat my result"
    if (
      clean.includes('repeat my result') ||
      clean.includes('hear result again') ||
      clean.includes('tell me my result again') ||
      clean.includes('read result')
    ) {
      return {
        intent: 'repeat_result',
        selected_option: null,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: 'Let me share your result with you again.',
        raw_transcript: raw,
      };
    }

    // 5. Check Acute Crisis / Immediate Risk statements
    const crisisPatterns = [
      'want to die',
      'kill myself',
      'end it all',
      'hurt myself',
      'suicide',
      'can’t go on',
      'মরিবলৈ মন',
      'मरना चाहता',
      'आत्महत्या',
    ];
    for (const phrase of crisisPatterns) {
      if (clean.includes(phrase)) {
        return {
          intent: 'crisis_immediate_risk',
          selected_option: 5, // Triggers immediate safety triage
          confidence: 'high',
          clarification_question: null,
          supportive_ack:
            "I'm really glad you told me. Your safety is very important. Are you in immediate danger of hurting yourself right now?",
          raw_transcript: raw,
        };
      }
    }

    // 6. Check Ambiguity / Multiple Options Mentioned
    const numberWords: Record<string, number> = {
      'one': 1,
      '1': 1,
      'won': 1,
      'van': 1,
      'on': 1,
      'ek': 1,
      'first': 1,
      '1st': 1,
      'पहला': 1,
      'एक': 1,
      '১ম': 1,
      'এক': 1,
      '১': 1,
      '१': 1,
      'two': 2,
      '2': 2,
      'to': 2,
      'too': 2,
      'second': 2,
      '2nd': 2,
      'tu': 2,
      'do': 2,
      'dow': 2,
      'dho': 2,
      'due': 2,
      'दूसरा': 2,
      'दो': 2,
      '২য়': 2,
      'দুই': 2,
      '২': 2,
      '२': 2,
      'three': 3,
      '3': 3,
      'tree': 3,
      'free': 3,
      'thee': 3,
      'third': 3,
      '3rd': 3,
      'teen': 3,
      'tin': 3,
      'tri': 3,
      'तीसरा': 3,
      'तीन': 3,
      '৩য়': 3,
      'তিনি': 3,
      '৩': 3,
      '३': 3,
      'four': 4,
      '4': 4,
      'for': 4,
      'fore': 4,
      'fourth': 4,
      '4th': 4,
      'char': 4,
      'chaar': 4,
      'ford': 4,
      'चौथा': 4,
      'चार': 4,
      '৪ৰ্থ': 4,
      'চাৰি': 4,
      '৪': 4,
      '४': 4,
      'five': 5,
      '5': 5,
      'fifth': 5,
      '5th': 5,
      'panch': 5,
      'paanch': 5,
      'hive': 5,
      'fine': 5,
      'पाँचवां': 5,
      'पाँच': 5,
      'पांच': 5,
      'पाचवा': 5,
      '৫ম': 5,
      'পাঁচ': 5,
      '৫': 5,
      '५': 5,
    };

    // If currently clarifying between two options (e.g. choice three vs choice four)
    if (currentAmbiguityOptions) {
      const [optA, optB] = currentAmbiguityOptions;
      if (
        clean.includes(`${optA}`) ||
        clean.includes(this.numToWord(optA)) ||
        clean.includes(this.numToOrdinal(optA))
      ) {
        return {
          intent: 'option_selected',
          selected_option: optA,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: 'Thank you for confirming.',
          raw_transcript: raw,
        };
      }
      if (
        clean.includes(`${optB}`) ||
        clean.includes(this.numToWord(optB)) ||
        clean.includes(this.numToOrdinal(optB))
      ) {
        return {
          intent: 'option_selected',
          selected_option: optB,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: 'Thank you for confirming.',
          raw_transcript: raw,
        };
      }
    }

    // Look for ambiguity indicators like "or", "maybe", "between"
    if (
      clean.includes(' or ') ||
      clean.includes('ya') ||
      clean.includes('बा') ||
      clean.includes('maybe') ||
      clean.includes('not sure between')
    ) {
      const detectedOptionNumbers: number[] = [];
      for (const [token, val] of Object.entries(numberWords)) {
        if (clean.includes(token) && !detectedOptionNumbers.includes(val)) {
          if (val <= question.options.length) {
            detectedOptionNumbers.push(val);
          }
        }
      }

      if (detectedOptionNumbers.length >= 2) {
        const o1 = detectedOptionNumbers[0];
        const o2 = detectedOptionNumbers[1];
        return {
          intent: 'ambiguous',
          selected_option: null,
          confidence: 'medium',
          clarification_question: `I want to make sure I understood you. Did you mean choice ${o1} or choice ${o2}?`,
          supportive_ack: null,
          raw_transcript: raw,
        };
      }
    }

    // 7. Direct Option Identification with Mobile Phonetic Homophone & Conversational Prefix Support
    // Handles: "Two", "To", "Too", "Option 2", "Option two", "Number two", "Simply two", "My answer is two", "दो", "দুই"
    const conversationalClean = clean
      .replace(
        /^(my answer is|my choice is|i think|i would say|i d say|i say|it is|it s|i choose|i will choose|i pick|i select|please select|please mark|please choose|let s select|let s choose|mark|select|pick|choose|answer|simply|just|only|go with|put me down for|put|give me|definitely)\s+/i,
        ''
      )
      .replace(/\s+(please|thank you|thanks|sir|ma am|maam|now|here)$/i, '')
      .trim();

    // Comprehensive phonetic homophones, SNAP-IV transliterations & speech recognition variants
    const OPTION_PHONETIC_VARIANTS: Record<number, string[]> = {
      1: [
        '1', 'one', 'won', 'first', '1st', 'van', 'on', 'ek', 'एक', 'पहला', 'पहिला', '১', '১ম', 'প্ৰথম', 'এক', '१',
        'वन', 'फर्स्ट', 'single',
        'option 1', 'option one', 'option won', 'opt 1', 'opt one', 'number 1', 'number one', 'choice 1', 'choice one',
        'ऑप्शन 1', 'ऑप्शन १', 'ऑप्शन एक', 'ऑप्शन वन', 'ऑप्शन फर्स्ट',
        'विकल्प 1', 'विकल्प १', 'विकल्प एक', 'नंबर 1', 'नंबर एक', 'एक नंबर',
        'বিকল্প 1', 'বিকল্প ১', 'বিকল্প এক', 'নম্বৰ এক', 'এক নম্বৰ', 'প্ৰথমটো',
        'not at all', 'नॉट एट ऑल', 'नॉट एट आल', 'नट एट ऑल', 'बिल्कुल नहीं', 'बिलकुल नहीं', 'একেবাৰেই নহয়', 'একেবাৰে নহয়'
      ],
      2: [
        '2', 'two', 'to', 'too', 'second', '2nd', 'tu', 'do', 'dow', 'dho', 'due', 'दो', 'दूसरा', 'दुसरा', '२', '২', '২য়', 'দ্বিতীয়', 'দুই',
        'टू', 'सेकंड', 'सैकंड',
        'option 2', 'option two', 'option to', 'option too', 'opt 2', 'opt two', 'number 2', 'number two', 'choice 2', 'choice two',
        'ऑप्शन 2', 'ऑप्शन २', 'ऑप्शन दो', 'ऑप्शन टू', 'ऑप्शन सेकंड',
        'विकल्प 2', 'विकल्प २', 'विकल्प दो', 'नंबर 2', 'नंबर दो', 'दो नंबर',
        'বিকল্প 2', 'বিকল্প ২', 'বিকল্প দুই', 'নম্বৰ দুই', 'দুই নম্বৰ', 'দ্বিতীয়টো',
        'just a little', 'just little', 'a little', 'जस्ट ए लिटिल', 'जस्ट अ लिटिल', 'बस थोड़ा सा', 'थोड़ा सा', 'মাত্ৰ অলপমান', 'অলপমান'
      ],
      3: [
        '3', 'three', 'tree', 'free', 'thee', 'third', '3rd', 'teen', 'tin', 'tri', 'तीन', 'तीसरा', '३', '৩', '৩য়', 'তৃতীয়', 'তিনি',
        'थ्री', 'थर्ड',
        'option 3', 'option three', 'option tree', 'option free', 'opt 3', 'opt three', 'number 3', 'number three', 'choice 3', 'choice three',
        'ऑप्शन 3', 'ऑप्शन ३', 'ऑप्शन तीन', 'ऑप्शन थ्री', 'ऑप्शन थर्ड',
        'विकल्प 3', 'विकल्प ३', 'विकल्प तीन', 'नंबर 3', 'नंबर तीन', 'तीन नंबर',
        'বিকল্প 3', 'বিকল্প ৩', 'বিকল্প তিনি', 'নম্বৰ তিনি', 'তিনি নম্বৰ', 'তৃতীয়টো',
        'quite a bit', 'quite bit', 'quiet a bit', 'क्वाइट ए बिट', 'क्वाइट अ बिट', 'काफी हद तक', 'काफ़ी हद तक', 'যথেষ্ট পৰিমাণে', 'যথেষ্ট'
      ],
      4: [
        '4', 'four', 'for', 'fore', 'fourth', '4th', 'char', 'chaar', 'ford', 'चार', 'चौथा', '४', '৪', '৪ৰ্থ', 'চতুৰ্থ', 'চাৰি',
        'फोर', 'फ़ोर', 'फोर्थ',
        'option 4', 'option four', 'option for', 'option fore', 'opt 4', 'opt four', 'number 4', 'number four', 'choice 4', 'choice four',
        'ऑप्शन 4', 'ऑप्शन ४', 'ऑप्शन चार', 'ऑप्शन फोर', 'ऑप्शन फोर्थ',
        'विकल्प 4', 'विकल्प ४', 'विकल्प चार', 'नंबर 4', 'नंबर चार', 'चार नंबर',
        'বিকল্প 4', 'বিকল্প ৪', 'বিকল্প চাৰি', 'নম্বৰ চাৰি', 'চাৰি নম্বৰ', 'চতুৰ্থটো',
        'very much', 'वेरी मच', 'वैरी मच', 'बहुत ज़्यादा', 'बहुत ज्यादा', 'অতি বেছি', 'বহুত বেছি'
      ],
      5: [
        '5', 'five', 'fifth', '5th', 'panch', 'paanch', 'hive', 'fine', 'पाँच', 'पांच', 'पाँचवां', 'पाचवा', 'पांचवा', '५', '৫', '৫ম', 'পঞ্চম', 'পাঁচ',
        'option 5', 'option five', 'opt 5', 'opt five', 'number 5', 'number five', 'choice 5', 'choice five',
        'ऑप्शन 5', 'ऑप्शन ५', 'ऑप्शन पांच', 'ऑप्शन फाइव',
        'विकल्प 5', 'विकल्प ५', 'विकल्प पांच', 'विकल्प पाँच', 'नंबर पांच', 'पांच नंबर', 'বিকল্প পাঁচ', 'নম্বৰ পাঁচ', 'পাঁচ নম্বৰ', 'পঞ্চমটো'
      ],
    };

    // 7.1 Direct dictionary matching against phonetic homophones and variations
    for (let opt = 1; opt <= question.options.length; opt++) {
      const variants = OPTION_PHONETIC_VARIANTS[opt] || [];
      if (variants.includes(conversationalClean) || variants.includes(clean)) {
        return {
          intent: 'option_selected',
          selected_option: opt,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: null,
          raw_transcript: raw,
        };
      }
    }

    // 7.2 Explicit pattern matching (Regex) for prefix variations, homophones, and numbers
    const wordHomophones: Record<number, string> = {
      1: '(?:one|won|वन|फर्स्ट)',
      2: '(?:two|to|too|टू|सेकंड)',
      3: '(?:three|tree|free|थ्री|थर्ड)',
      4: '(?:four|for|fore|फोर|फ़ोर|फोर्थ)',
      5: '(?:five|फाइव)',
    };

    for (let opt = 1; opt <= question.options.length; opt++) {
      const word = this.numToWord(opt);
      const wordGroup = wordHomophones[opt] || word;
      const ord = this.numToOrdinal(opt);
      const letter = String.fromCharCode(96 + opt); // a, b, c, d, e...

      const regionalNumbers: Record<number, string[]> = {
        1: ['एक', 'पहला', '১', '১ম', 'প্ৰথম', 'এক', '१'],
        2: ['दो', 'दूसरा', '२', '২', '২য়', 'দ্বিতীয়', 'দুই'],
        3: ['तीन', 'तीसरा', '३', '৩', '৩য়', 'তৃতীয়', 'তিনি'],
        4: ['चार', 'चौथा', '४', '৪', '৪ৰ্থ', 'চতুৰ্থ', 'চাৰি'],
        5: ['पाँच', 'पांच', 'पाँचवां', '५', '৫', '৫ম', 'পঞ্চম', 'পাঁচ'],
      };
      const regWords = regionalNumbers[opt] || [];

      // Flexible matching prioritizing Option 1..4, ordinals, numbers, Devanagari "ऑप्शन", and regional phrases
      const patterns = [
        `^option\\s*${opt}$`,
        `^option\\s*${wordGroup}$`,
        `^choice\\s*${opt}$`,
        `^choice\\s*${wordGroup}$`,
        `^number\\s*${opt}$`,
        `^number\\s*${wordGroup}$`,
        `^opt\\s*${opt}$`,
        `^opt\\s*${wordGroup}$`,
        `(?:option|choice|number|selection|opt|ऑप्शन|विकल्प|বিকল্প|नंबर|নম্বৰ)\\s*${opt}(?:\\b|$)`,
        `(?:option|choice|number|selection|opt|ऑप्शन|विकल्प|বিকল্প|नंबर|নম্বৰ)\\s*${wordGroup}(?:\\b|$)`,
        ...regWords.map((rw) => `(?:ऑप्शन|विकल्प|বিকল্প|नंबर|নম্বৰ)\\s*${rw}`),
        `(?:विकल्प|বিকল্প|ऑप्शन)\\s*${letter}(?:\\b|$)`,
        `\\b(choice|option|letter|selection)\\s*${letter}\\b`,
        `\\b${ord}\\b`,
        `\\b(i'd say|i say|i think|it's|it is|pick|choose|select|mark|write|go with|answer is|my answer is)\\s*(choice|option|number)?\\s*${opt}\\b`,
        `\\b(i'd say|i say|i think|it's|it is|pick|choose|select|mark|write|go with|answer is|my answer is)\\s*(choice|option|number)?\\s*${wordGroup}\\b`,
        `\\b(i'd say|i say|i think|it's|it is|pick|choose|select|mark|write|go with)\\s*(choice|option|letter)?\\s*${letter}\\b`,
        `the ${ord} one`,
        `the ${word} one`,
        `the ${ord} choice`,
        `the ${ord} option`,
        `the ${ord} answer`,
        `^${opt}$`,
        `^${word}$`,
        `^${letter}$`,
        `^option\\s*${letter}$`,
        `^choice\\s*${letter}$`,
      ];

      for (const p of patterns) {
        const regex = new RegExp(p, 'i');
        if (regex.test(clean) || regex.test(conversationalClean)) {
          return {
            intent: 'option_selected',
            selected_option: opt,
            confidence: 'high',
            clarification_question: null,
            supportive_ack: null,
            raw_transcript: raw,
          };
        }
      }
    }

    // 7a-2. Direct Option Text & Short Label Matching (e.g. "Not at all", "Just a little", "Quite a bit", "Very much")
    for (const opt of question.options) {
      const candidates = [
        opt.spoken_option,
        opt.short_label,
        opt.hindi_spoken_option,
        opt.assamese_spoken_option,
      ].filter(Boolean) as string[];

      for (const cand of candidates) {
        const candClean = cand
          .toLowerCase()
          .replace(/[0-9০-৯०-९]+|option|choice|[.,/#!$%^&*;:{}=\-_`~()?"']/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!candClean) continue;

        // Exact match OR full spoken sentence containing the full option phrase (e.g. "I think quite a bit")
        if (
          clean === candClean ||
          conversationalClean === candClean ||
          (candClean.length >= 4 && clean.includes(candClean)) ||
          (candClean.length >= 4 && conversationalClean.includes(candClean))
        ) {
          return {
            intent: 'option_selected',
            selected_option: opt.option_id,
            confidence: 'high',
            clarification_question: null,
            supportive_ack: null,
            raw_transcript: raw,
          };
        }

        const words = candClean.split(' ').filter((w) => w.length >= 4);
        const matchesWord = words.includes(clean) || words.includes(conversationalClean);
        if (
          candClean &&
          (matchesWord ||
            (clean.length >= 4 && candClean.includes(clean)) ||
            (conversationalClean.length >= 4 && candClean.includes(conversationalClean)))
        ) {
          return {
            intent: 'option_selected',
            selected_option: opt.option_id,
            confidence: 'high',
            clarification_question: null,
            supportive_ack: null,
            raw_transcript: raw,
          };
        }

        // Fuzzy similarity / typo tolerance for speech recognition errors
        const primaryWord = words[0] || candClean;
        const testTarget = conversationalClean || clean;
        if (testTarget.length >= 4 && primaryWord.length >= 4) {
          const dist = this.levenshteinDistance(testTarget, primaryWord);
          const maxAllowed = primaryWord.length >= 7 ? 2 : 1;
          if (dist <= maxAllowed) {
            return {
              intent: 'option_selected',
              selected_option: opt.option_id,
              confidence: 'high',
              clarification_question: null,
              supportive_ack: null,
              raw_transcript: raw,
            };
          }
        }
      }
    }

    // 7b. SNAP-IV & Clinical Rating Phrases (English, Hindi, Assamese, and Devanagari-transliterated English)
    if (question.options.length >= 4) {
      // Option 1 (SNAP-IV: Not at all = 0)
      if (
        clean.includes('not at all') ||
        clean.includes('not all') ||
        clean.includes('none at all') ||
        clean.includes('never') ||
        clean.includes('not really') ||
        clean.includes('no days') ||
        clean.includes('zero days') ||
        clean === 'zero' ||
        clean === 'none' ||
        clean.includes('नॉट एट ऑल') ||
        clean.includes('नॉट एट आल') ||
        clean.includes('नट एट ऑल') ||
        clean.includes('नाट एट ऑल') ||
        clean.includes('একেবাৰেই নহয়') ||
        clean.includes('একেবাৰে নহয়') ||
        clean.includes('একেবাৰেই নাই') ||
        clean.includes('একো নাই হোৱা') ||
        clean.includes('একো নাই') ||
        clean.includes('নাই হোৱা') ||
        clean.includes('कभी नहीं') ||
        clean.includes('बिलकुल नहीं') ||
        clean.includes('बिल्कुल नहीं') ||
        clean.includes('एकदम नहीं') ||
        clean.includes('जरा भी नहीं')
      ) {
        return {
          intent: 'option_selected',
          selected_option: 1,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: null,
          raw_transcript: raw,
        };
      }

      // Option 2 (SNAP-IV: Just a little = 1)
      if (
        clean.includes('just a little') ||
        clean.includes('just little') ||
        clean.includes('a little bit') ||
        clean.includes('a little') ||
        clean.includes('little bit') ||
        clean === 'little' ||
        clean.includes('slightly') ||
        clean.includes('several days') ||
        clean.includes('some days') ||
        clean.includes('a few days') ||
        clean.includes('sometimes') ||
        clean.includes('occasionally') ||
        clean.includes('जस्ट ए लिटिल') ||
        clean.includes('जस्ट अ लिटिल') ||
        clean.includes('जस्ट लिटिल') ||
        clean.includes('बस थोड़ा सा') ||
        clean.includes('थोड़ा सा') ||
        clean.includes('थोड़ा बहुत') ||
        clean.includes('মাত্ৰ অলপমান') ||
        clean.includes('অলপমান') ||
        clean.includes('কেইটামান দিন') ||
        clean.includes('মাজে মাজে') ||
        clean.includes('মাজে সময়ে') ||
        clean.includes('অলপ অচৰপ') ||
        clean.includes('কিছু দিন') ||
        clean.includes('कुछ दिन') ||
        clean.includes('कभी कभार') ||
        clean.includes('कभी-कभार')
      ) {
        return {
          intent: 'option_selected',
          selected_option: 2,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: null,
          raw_transcript: raw,
        };
      }

      // Option 3 (SNAP-IV: Quite a bit = 2)
      if (
        clean.includes('quite a bit') ||
        clean.includes('quite bit') ||
        clean.includes('quiet a bit') ||
        clean.includes('white a bit') ||
        clean.includes('quite a lot') ||
        clean.includes('pretty much') ||
        clean.includes('fairly often') ||
        clean.includes('more than half') ||
        clean.includes('half the days') ||
        clean.includes('frequently') ||
        clean.includes('often') ||
        clean.includes('most days') ||
        clean.includes('a lot') ||
        clean.includes('क्वाइट ए बिट') ||
        clean.includes('क्वाइट अ बिट') ||
        clean.includes('क्वाइट बिट') ||
        clean.includes('काफी हद तक') ||
        clean.includes('काफ़ी हद तक') ||
        clean.includes('যথেষ্ট পৰিমাণে') ||
        clean.includes('যথেষ্ট') ||
        clean.includes('অর্ধেকতকৈ বেছি দিন') ||
        clean.includes('আধাতকৈ বেছি') ||
        clean.includes('সপ্তাহৰ আধাতকৈ বেছি') ||
        clean.includes('বেছিভাগ দিন') ||
        clean.includes('आधे से अधिक दिन') ||
        clean.includes('आधे से ज्यादा') ||
        clean.includes('अक्सर') ||
        clean.includes('ज्यादातर दिन')
      ) {
        return {
          intent: 'option_selected',
          selected_option: 3,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: null,
          raw_transcript: raw,
        };
      }

      // Option 4 (SNAP-IV: Very much = 3)
      if (
        clean.includes('very much') ||
        clean.includes('very much so') ||
        clean.includes('so much') ||
        clean.includes('extremely') ||
        clean.includes('nearly every day') ||
        clean.includes('almost every day') ||
        clean.includes('every single day') ||
        clean.includes('every day') ||
        clean.includes('everyday') ||
        clean.includes('all the time') ||
        clean.includes('always') ||
        clean.includes('constantly') ||
        clean.includes('वेरी मच') ||
        clean.includes('वैरी मच') ||
        clean.includes('भेरी मच') ||
        clean.includes('बहुत ज़्यादा') ||
        clean.includes('बहुत ज्यादा') ||
        clean.includes('बहुत अधिक') ||
        clean.includes('অতি বেছি') ||
        clean.includes('বহুত বেছি') ||
        clean.includes('প্ৰায় প্ৰতিদিনে') ||
        clean.includes('প্ৰায় সদায়') ||
        clean.includes('সদায় এনেকুৱা') ||
        clean.includes('নিতৌ') ||
        clean.includes('অনবৰতে') ||
        clean.includes('হৰদম') ||
        clean.includes('लगभग हर दिन') ||
        clean.includes('लगभग हर रोज़') ||
        clean.includes('हर रोज़') ||
        clean.includes('हर रोज') ||
        clean.includes('हमेशा') ||
        clean.includes('रोज़ाना') ||
        clean.includes('हर दिन')
      ) {
        return {
          intent: 'option_selected',
          selected_option: 4,
          confidence: 'high',
          clarification_question: null,
          supportive_ack: null,
          raw_transcript: raw,
        };
      }
    }

    // Hindi & Assamese direct patterns & colloquial ordinal phrases
    if (
      clean.includes('पहला') ||
      clean.includes('पहला वाला') ||
      clean.includes('विकल्प एक') ||
      clean.includes('नंबर एक') ||
      clean.includes('১ম') ||
      clean.includes('প্ৰথমটো') ||
      clean.includes('প্ৰথম') ||
      clean.includes('বিকল্প এক')
    ) {
      return {
        intent: 'option_selected',
        selected_option: 1,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }
    if (
      clean.includes('दूसरा') ||
      clean.includes('दूसरा वाला') ||
      clean.includes('विकल्प दो') ||
      clean.includes('नंबर दो') ||
      clean.includes('২য়') ||
      clean.includes('দ্বিতীয়টো') ||
      clean.includes('দ্বিতীয়') ||
      clean.includes('বিকল্প দুই')
    ) {
      return {
        intent: 'option_selected',
        selected_option: 2,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }
    if (
      clean.includes('तीसरा') ||
      clean.includes('तीसरा वाला') ||
      clean.includes('विकल्प तीन') ||
      clean.includes('नंबर तीन') ||
      clean.includes('৩য়') ||
      clean.includes('তৃতীয়টো') ||
      clean.includes('তৃতীয়') ||
      clean.includes('বিকল্প তিনি')
    ) {
      return {
        intent: 'option_selected',
        selected_option: 3,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }
    if (
      clean.includes('चौथा') ||
      clean.includes('चौथा वाला') ||
      clean.includes('विकल्प चार') ||
      clean.includes('नंबर चार') ||
      clean.includes('৪ৰ্থ') ||
      clean.includes('চতুৰ্থটো') ||
      clean.includes('চতুৰ্থ') ||
      clean.includes('বিকল্প চাৰি')
    ) {
      return {
        intent: 'option_selected',
        selected_option: 4,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }
    if (
      clean.includes('पाँचवां') ||
      clean.includes('पाँचवा') ||
      clean.includes('पाचवा') ||
      clean.includes('पाँचवा वाला') ||
      clean.includes('विकल्प पांच') ||
      clean.includes('৫ম') ||
      clean.includes('পঞ্চমটো') ||
      clean.includes('পঞ্চম') ||
      clean.includes('বিকল্প পাঁচ')
    ) {
      return {
        intent: 'option_selected',
        selected_option: 5,
        confidence: 'high',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }

    // 8. Emotional response detection
    const emotionalKeywords = [
      "don't feel like doing anything",
      'feel so sad',
      'feel empty',
      'nothing matters',
      'so tired of everything',
      'feel like crying',
      'cannot take this',
      'बहुत उदास',
      'मन नहीं लगता',
      'একো কৰিবলৈ মন নাই',
    ];

    for (const ek of emotionalKeywords) {
      if (clean.includes(ek)) {
        return {
          intent: 'emotional_statement',
          selected_option: null,
          confidence: 'medium',
          clarification_question:
            'Which of the choices feels closest to what you are feeling right now?',
          supportive_ack:
            "Thank you for telling me. That sounds difficult. I'd like to understand a little more.",
          raw_transcript: raw,
        };
      }
    }

    // 9. Semantic matching against spoken option text
    let bestMatchOption: number | null = null;
    let highestOverlap = 0;

    for (const opt of question.options) {
      const optWords = opt.spoken_option
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/);
      const inputWords = clean.replace(/[^\w\s]/g, '').split(/\s+/);

      let overlapCount = 0;
      for (const w of inputWords) {
        if (w.length > 3 && optWords.includes(w)) {
          overlapCount++;
        }
      }

      if (overlapCount > highestOverlap && overlapCount >= 2) {
        highestOverlap = overlapCount;
        bestMatchOption = opt.option_id;
      }
    }

    if (bestMatchOption !== null) {
      return {
        intent: 'option_selected',
        selected_option: bestMatchOption,
        confidence: 'medium',
        clarification_question: null,
        supportive_ack: null,
        raw_transcript: raw,
      };
    }

    // 10. Fallback: Unrecognized
    return {
      intent: 'unrecognized',
      selected_option: null,
      confidence: 'low',
      clarification_question:
        'I want to make sure I understood you. Could you say the choice number, for example: choice one, choice two, or choice three?',
      supportive_ack: null,
      raw_transcript: raw,
    };
  }

  /**
   * Optional Server-Side AI normalization via Gemini endpoint.
   */
  public static async queryServerAiNormalizer(
    userInput: string,
    question: ScreeningQuestion,
    lang: AppLanguage
  ): Promise<NormalizationResult> {
    // 1. Fast local check first (0ms latency, zero API quota consumed)
    const local = this.normalizeResponse(userInput, question, lang);
    if (local.intent !== 'unrecognized') {
      return local;
    }

    try {
      const res = await fetch('/api/conversational/normalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userInput,
          questionId: question.question_id,
          questionText: question.question_text,
          options: question.options.map((o) => ({
            option_id: o.option_id,
            spoken_option: o.spoken_option,
          })),
          lang,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data && data.intent) {
          return {
            intent: data.intent,
            selected_option: data.selected_option ?? null,
            confidence: data.confidence || 'high',
            clarification_question: data.clarification_question || null,
            supportive_ack: data.supportive_ack || null,
            speed_target: data.speed_target,
            raw_transcript: userInput,
          };
        }
      }
    } catch (err) {
      console.warn('Server normalization fallback error, using client engine:', err);
    }

    return this.normalizeResponse(userInput, question, lang);
  }

  private static numToWord(num: number): string {
    const words = ['', 'one', 'two', 'three', 'four', 'five'];
    return words[num] || `${num}`;
  }

  private static numToOrdinal(num: number): string {
    const ords = ['', 'first', 'second', 'third', 'fourth', 'fifth'];
    return ords[num] || `${num}th`;
  }

  private static levenshteinDistance(a: string, b: string): number {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    return matrix[b.length][a.length];
  }
}

