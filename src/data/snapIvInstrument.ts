/**
 * SNAP-IV 26-Item Teacher and Parent Rating Scale
 * James M. Swanson, Ph.D., University of California, Irvine, CA 92715
 *
 * All 26 items, 4 response options, scoring weights (0–3), 3 symptom subsets/categories,
 * subset severity guidelines, and Suggested Targets configured verbatim from the official
 * Scoring Guide for SNAP-IV 26-Item Teacher and Parent Rating Scale:
 * - Not at all = 0
 * - Just a little = 1
 * - Quite a bit = 2
 * - Very much = 3
 *
 * Subsets & Suggested Targets:
 * - Questions 1–9: Inattention Subset (max 27) — Suggested Target: <13/27 for inattention
 * - Questions 10–18: Hyperactivity/Impulsivity Subset (max 27) — Suggested Target: <13/27 for hyperactivity/impulsivity
 * - Questions 19–26: Opposition/Defiance Subset (max 24) — Suggested Target: <8/24 for oppositional defiant disorder
 */

import { AnswerOption, InstrumentConfig, SubscaleInterpretationThreshold } from '../types/clinical';

function createSnapIvOptions(): AnswerOption[] {
  return [
    {
      option_id: 1,
      spoken_option: 'Not at all',
      short_label: 'Not at all',
      hindi_spoken_option: 'बिल्कुल नहीं',
      assamese_spoken_option: 'একেবাৰেই নহয়',
      score: 0,
    },
    {
      option_id: 2,
      spoken_option: 'Just a little',
      short_label: 'Just a little',
      hindi_spoken_option: 'बस थोड़ा सा',
      assamese_spoken_option: 'মাত্ৰ অলপমান',
      score: 1,
    },
    {
      option_id: 3,
      spoken_option: 'Quite a bit',
      short_label: 'Quite a bit',
      hindi_spoken_option: 'काफी हद तक',
      assamese_spoken_option: 'যথেষ্ট পৰিমাণে',
      score: 2,
    },
    {
      option_id: 4,
      spoken_option: 'Very much',
      short_label: 'Very much',
      hindi_spoken_option: 'बहुत ज़्यादा',
      assamese_spoken_option: 'অতি বেছি',
      score: 3,
    },
  ];
}

const ADHD_SUBSET_THRESHOLDS_27: SubscaleInterpretationThreshold[] = [
  {
    min_score: 0,
    max_score: 12,
    severity: 'Symptoms not clinically significant',
    within_suggested_target: true,
    color: 'emerald',
    badge_color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    min_score: 13,
    max_score: 17,
    severity: 'Mild symptoms',
    within_suggested_target: false,
    color: 'amber',
    badge_color: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    min_score: 18,
    max_score: 22,
    severity: 'Moderate symptoms',
    within_suggested_target: false,
    color: 'orange',
    badge_color: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  {
    min_score: 23,
    max_score: 27,
    severity: 'Severe symptoms',
    within_suggested_target: false,
    color: 'rose',
    badge_color: 'bg-rose-50 text-rose-800 border-rose-200',
  },
];

const ODD_SUBSET_THRESHOLDS_24: SubscaleInterpretationThreshold[] = [
  {
    min_score: 0,
    max_score: 7,
    severity: 'Symptoms not clinically significant',
    within_suggested_target: true,
    color: 'emerald',
    badge_color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    min_score: 8,
    max_score: 13,
    severity: 'Mild symptoms',
    within_suggested_target: false,
    color: 'amber',
    badge_color: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    min_score: 14,
    max_score: 18,
    severity: 'Moderate symptoms',
    within_suggested_target: false,
    color: 'orange',
    badge_color: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  {
    min_score: 19,
    max_score: 24,
    severity: 'Severe symptoms',
    within_suggested_target: false,
    color: 'rose',
    badge_color: 'bg-rose-50 text-rose-800 border-rose-200',
  },
];

export const SNAP_IV_26_CONFIG: InstrumentConfig = {
  instrument_id: 'SNAP-IV-26',
  instrument_name: 'ADHD Test (SNAP-IV 26-Item Rating Scale)',
  version: 'SNAP-IV 26-Item (Swanson)',
  description:
    'SNAP-IV 26-Item Teacher and Parent Rating Scale (James M. Swanson, Ph.D., University of California, Irvine). Symptom severity is rated on a 4-point scale (Not at all = 0, Just a little = 1, Quite a bit = 2, Very much = 3) across three subsets: Inattention (Questions 1–9), Hyperactivity/Impulsivity (Questions 10–18), and Opposition/Defiance (Questions 19–26).',
  num_questions: 26,
  max_possible_score: 78,
  scoring_configured: true,
  allow_unanswered: false,
  reverse_scoring_supported: false,
  completion_requirement:
    'All 26 items required for standardized SNAP-IV subset totals, average ratings, and Suggested Targets interpretation.',
  subscales: [
    {
      subscale_id: 'inattention',
      name: 'Inattention Subset',
      item_range_label: 'Questions 1 – 9',
      question_ids: [
        'SNAP_01',
        'SNAP_02',
        'SNAP_03',
        'SNAP_04',
        'SNAP_05',
        'SNAP_06',
        'SNAP_07',
        'SNAP_08',
        'SNAP_09',
      ],
      description:
        'DSM-IV criteria for ADHD Inattention symptoms (Questions 1–9). Suggested Target: <13/27 for inattention.',
      max_score: 27,
      suggested_target_max_exclusive: 13,
      suggested_target_label: '<13/27 for inattention',
      thresholds: ADHD_SUBSET_THRESHOLDS_27,
    },
    {
      subscale_id: 'hyperactivity_impulsivity',
      name: 'Hyperactivity/Impulsivity Subset',
      item_range_label: 'Questions 10 – 18',
      question_ids: [
        'SNAP_10',
        'SNAP_11',
        'SNAP_12',
        'SNAP_13',
        'SNAP_14',
        'SNAP_15',
        'SNAP_16',
        'SNAP_17',
        'SNAP_18',
      ],
      description:
        'DSM-IV criteria for ADHD Hyperactivity/Impulsivity symptoms (Questions 10–18). Suggested Target: <13/27 for hyperactivity/impulsivity.',
      max_score: 27,
      suggested_target_max_exclusive: 13,
      suggested_target_label: '<13/27 for hyperactivity/impulsivity',
      thresholds: ADHD_SUBSET_THRESHOLDS_27,
    },
    {
      subscale_id: 'opposition_defiance',
      name: 'Opposition/Defiance Subset',
      item_range_label: 'Questions 19 – 26',
      question_ids: [
        'SNAP_19',
        'SNAP_20',
        'SNAP_21',
        'SNAP_22',
        'SNAP_23',
        'SNAP_24',
        'SNAP_25',
        'SNAP_26',
      ],
      description:
        'DSM-IV criteria for Oppositional Defiant Disorder (ODD) symptoms (Questions 19–26). Suggested Target: <8/24 for oppositional defiant disorder.',
      max_score: 24,
      suggested_target_max_exclusive: 8,
      suggested_target_label: '<8/24 for oppositional defiant disorder',
      thresholds: ODD_SUBSET_THRESHOLDS_24,
    },
  ],
  interpretation_thresholds: [
    {
      min_score: 0,
      max_score: 31,
      severity: 'Within Suggested Targets (Symptoms Not Clinically Significant)',
      clinical_summary:
        'All three SNAP-IV subsets meet Suggested Targets: Inattention (<13/27), Hyperactivity/Impulsivity (<13/27), and Opposition/Defiance (<8/24).',
      patient_explanation:
        'Scores across Inattention, Hyperactivity/Impulsivity, and Opposition/Defiance fall within the SNAP-IV Suggested Targets and indicate symptoms are not clinically significant.',
      recommendation:
        'This screening is not a clinical diagnosis. Continue routine monitoring and consult a healthcare professional if behavioral concerns persist.',
      color: 'emerald',
      badge_color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    {
      min_score: 32,
      max_score: 47,
      severity: 'Above Suggested Target — Mild Symptoms',
      clinical_summary:
        'One or more SNAP-IV subsets exceed Suggested Targets in the Mild symptoms range (Inattention/Hyperactivity 13–17/27; Opposition/Defiance 8–13/24).',
      patient_explanation:
        'One or more symptom categories are above the SNAP-IV Suggested Targets at a mild level. This screening is not a diagnosis, and discussing these subset scores with a clinician can help guide next steps.',
      recommendation:
        'Review the three subset scores and Suggested Targets with a pediatrician, psychologist, or qualified healthcare provider.',
      color: 'amber',
      badge_color: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      min_score: 48,
      max_score: 62,
      severity: 'Above Suggested Target — Moderate Symptoms',
      clinical_summary:
        'One or more SNAP-IV subsets exceed Suggested Targets in the Moderate symptoms range (Inattention/Hyperactivity 18–22/27; Opposition/Defiance 14–18/24).',
      patient_explanation:
        'One or more symptom categories are noticeably above the SNAP-IV Suggested Targets at a moderate level. A comprehensive clinical evaluation is recommended.',
      recommendation:
        'Share this subset breakdown and Suggested Targets report with a qualified ADHD specialist or healthcare professional for full evaluation.',
      color: 'orange',
      badge_color: 'bg-orange-50 text-orange-800 border-orange-200',
    },
    {
      min_score: 63,
      max_score: 78,
      severity: 'Above Suggested Target — Severe Symptoms',
      clinical_summary:
        'One or more SNAP-IV subsets exceed Suggested Targets in the Severe symptoms range (Inattention/Hyperactivity 23–27/27; Opposition/Defiance 19–24/24).',
      patient_explanation:
        'One or more symptom categories are substantially above the SNAP-IV Suggested Targets at a severe level. Prompt evaluation by a qualified clinician is strongly encouraged.',
      recommendation:
        'Schedule a formal clinical assessment with a pediatrician, child psychiatrist, or behavioral health specialist and share all subset totals and average ratings.',
      color: 'rose',
      badge_color: 'bg-rose-50 text-rose-800 border-rose-200',
    },
  ],
  questions: [
    {
      question_id: 'SNAP_01',
      question_name: 'Careless Mistakes / Attention to Details',
      category: 'Inattention Subset',
      question_text:
        '1. Often fails to give close attention to details or makes careless mistakes in schoolwork or tasks',
      simplified_text:
        'Does the child or adolescent often miss small details or make careless mistakes in schoolwork or everyday tasks?',
      hindi_question_text:
        '1. अक्सर बारीकियों पर ध्यान देने में विफल रहता है या स्कूल के काम या अन्य कार्यों में लापरवाही से गलतियाँ करता है',
      hindi_simplified_text:
        'क्या बच्चा या किशोर अक्सर छोटी-छोटी बातों पर ध्यान नहीं दे पाता या स्कूल के काम और रोज़मर्रा के कामों में लापरवाही से गलतियाँ कर देता है?',
      assamese_question_text:
        '১. প্ৰায়ে সৰু সৰু কথাত মনোযোগ দিব নোৱাৰে বা স্কুলৰ কাম বা অন্যান্য কামত অসাৱধানতাৰে ভুল কৰে',
      assamese_simplified_text:
        'শিশু বা কিশোৰজনে প্ৰায়ে সৰু সৰু কথাবোৰ বাদ দিয়ে নে স্কুলৰ কামত অসাৱধানতাৰে ভুল কৰে?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_02',
      question_name: 'Difficulty Sustaining Attention',
      category: 'Inattention Subset',
      question_text:
        '2. Often has difficulty sustaining attention in tasks or play activities',
      simplified_text:
        'Does the child or adolescent often find it hard to keep focused during tasks or play activities?',
      hindi_question_text:
        '2. अक्सर कार्यों या खेल की गतिविधियों में ध्यान बनाए रखने में कठिनाई होती है',
      hindi_simplified_text:
        'क्या काम करते समय या खेलते समय लंबे समय तक ध्यान लगाए रखना अक्सर मुश्किल होता है?',
      assamese_question_text:
        '২. প্ৰায়ে কাম বা খেলা-ধূলাৰ কাৰ্যকলাপত মনোযোগ ধৰি ৰাখিবলৈ অসুবিধা পায়',
      assamese_simplified_text:
        'কাম কৰোঁতে বা খেলি থাকোঁতে বেছি সময় ধৰি মনোযোগ দি থকাটো প্ৰায়ে কঠিন হয় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_03',
      question_name: 'Does Not Seem to Listen',
      category: 'Inattention Subset',
      question_text: '3. Often does not seem to listen when spoken to directly',
      simplified_text:
        'When someone speaks directly to the child or adolescent, do they often seem like they are not listening?',
      hindi_question_text:
        '3. अक्सर सीधे बात करने पर सुनता हुआ प्रतीत नहीं होता',
      hindi_simplified_text:
        'जब सीधे उनसे बात की जाती है, तो क्या अक्सर ऐसा लगता है कि वे ध्यान से नहीं सुन रहे हैं?',
      assamese_question_text:
        '৩. প্ৰায়ে পোনে পোনে কথা ক’লে নুশুনা যেন লাগে',
      assamese_simplified_text:
        'পোনে পোনে কথা পাতিলে প্ৰায়ে এনে লাগে নেকি যে তেওঁ শুনি থকা নাই?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_04',
      question_name: 'Fails to Follow Through / Finish Tasks',
      category: 'Inattention Subset',
      question_text:
        '4. Often does not follow through on instructions and fails to finish schoolwork, chores, or duties',
      simplified_text:
        'Does the child or adolescent often start tasks or follow instructions only partway and fail to finish schoolwork, chores, or duties?',
      hindi_question_text:
        '4. अक्सर निर्देशों का पालन पूरा नहीं करता और स्कूल का काम, घर के काम या जिम्मेदारियाँ पूरी करने में विफल रहता है',
      hindi_simplified_text:
        'क्या वे अक्सर दिए गए निर्देश पूरे नहीं कर पाते और स्कूल का काम, घर के काम या अपनी जिम्मेदारियाँ अधूरी छोड़ देते हैं?',
      assamese_question_text:
        '৪. প্ৰায়ে নিৰ্দেশনা সম্পূৰ্ণকৈ পালন নকৰে আৰু স্কুলৰ কাম, ঘৰৰ কাম বা দায়িত্ব সম্পূৰ্ণ কৰাত ব্যৰ্থ হয়',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে দিয়া নিৰ্দেশ সম্পূৰ্ণকৈ নামানে আৰু স্কুলৰ বা ঘৰৰ কাম আধৰুৱাকৈ এৰি দিয়ে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_05',
      question_name: 'Difficulty Organizing Tasks',
      category: 'Inattention Subset',
      question_text: '5. Often has difficulty organizing tasks and activities',
      simplified_text:
        'Does the child or adolescent often struggle to organize their tasks, materials, or daily activities?',
      hindi_question_text:
        '5. अक्सर कार्यों और गतिविधियों को व्यवस्थित करने में कठिनाई होती है',
      hindi_simplified_text:
        'क्या अपने कामों और गतिविधियों को सही क्रम और तरीके से व्यवस्थित करना अक्सर कठिन लगता है?',
      assamese_question_text:
        '৫. প্ৰায়ে কাম-কাজ আৰু কাৰ্যকলাপবোৰ সুশৃংখলভাৱে সজাই-পৰাই লোৱাত অসুবিধা পায়',
      assamese_simplified_text:
        'নিজৰ কাম আৰু কাৰ্যকলাপবোৰ সঠিককৈ সাজি-পাৰি পৰিকল্পনা কৰিবলৈ প্ৰায়ে অসুবিধা হয় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_06',
      question_name: 'Avoids Sustained Mental Effort',
      category: 'Inattention Subset',
      question_text:
        '6. Often avoids, dislikes, or reluctantly engages in tasks requiring sustained mental effort',
      simplified_text:
        'Does the child or adolescent often avoid, dislike, or feel reluctant to do tasks that take continuous concentration and thinking?',
      hindi_question_text:
        '6. अक्सर उन कार्यों से बचता है, उन्हें नापसंद करता है या अनिच्छा से करता है जिनमें लगातार मानसिक प्रयास की आवश्यकता होती है',
      hindi_simplified_text:
        'क्या वे अक्सर ऐसे कामों से बचते हैं या उन्हें करने में आनाकानी करते हैं जिनमें लगातार दिमाग लगाने और एकाग्रता की ज़रूरत होती है?',
      assamese_question_text:
        '৬. প্ৰায়ে একেৰাহে মানসিক পৰিশ্ৰমৰ প্ৰয়োজন হোৱা কামবোৰ এৰাই চলে, অপছন্দ কৰে বা অনিচ্ছাৰে কৰে',
      assamese_simplified_text:
        'যিবোৰ কামত একেৰাহে মন দি ভাবিব লাগে, তেনে কামবোৰ তেওঁ প্ৰায়ে এৰাই চলে বা অনিচ্ছাৰে কৰে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_07',
      question_name: 'Loses Things Necessary for Activities',
      category: 'Inattention Subset',
      question_text:
        '7. Often loses things necessary for activities (e.g., toys, school assignments, pencils or books)',
      simplified_text:
        'Does the child or adolescent often misplace or lose things they need, such as toys, homework, pencils, or books?',
      hindi_question_text:
        '7. अक्सर गतिविधियों के लिए आवश्यक चीज़ें खो देता है (जैसे खिलौने, स्कूल का असाइनमेंट, पेंसिल या किताबें)',
      hindi_simplified_text:
        'क्या वे अक्सर ज़रूरी सामान जैसे खिलौने, स्कूल का काम, पेंसिल या किताबें खो देते हैं?',
      assamese_question_text:
        '৭. প্ৰায়ে কাৰ্যকলাপৰ বাবে প্ৰয়োজনীয় বস্তু হেৰুৱায় (যেনে— খেলনা, স্কুলৰ কাম, পেঞ্চিল বা কিতাপ)',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে দৰকাৰী বস্তুবোৰ যেনে খেলনা, স্কুলৰ বহী, পেঞ্চিল বা কিতাপ হেৰুৱাই পেলায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_08',
      question_name: 'Distracted by Extraneous Stimuli',
      category: 'Inattention Subset',
      question_text: '8. Often is distracted by extraneous stimuli',
      simplified_text:
        'Does the child or adolescent easily get distracted by noises, movement, or unrelated things going on around them?',
      hindi_question_text:
        '8. अक्सर बाहरी उत्तेजनाओं या आसपास की चीज़ों से ध्यान भटक जाता है',
      hindi_simplified_text:
        'क्या आसपास की आवाज़ों, हलचल या बाहरी बातों से उनका ध्यान आसानी से भटक जाता है?',
      assamese_question_text:
        '৮. প্ৰায়ে বাহ্যিক কাৰক বা চাৰিওফালৰ কথা-বতৰাত মনোযোগ ভংগ হয়',
      assamese_simplified_text:
        'চাৰিওফালৰ শব্দ বা বাহিৰা কথাবোৰৰ বাবে তেওঁৰ মনোযোগ সহজেই আঁতৰি যায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_09',
      question_name: 'Forgetful in Daily Activities',
      category: 'Inattention Subset',
      question_text: '9. Often is forgetful in daily activities',
      simplified_text:
        'Does the child or adolescent often forget routine everyday tasks or activities?',
      hindi_question_text:
        '9. अक्सर दैनिक गतिविधियों में भुलक्कड़ रहता है',
      hindi_simplified_text:
        'क्या वे रोज़मर्रा के कामों और नियमित बातों को अक्सर भूल जाते हैं?',
      assamese_question_text:
        '৯. প্ৰায়ে দৈনন্দিন কাৰ্যকলাপত পাহৰি যায়',
      assamese_simplified_text:
        'দৈনন্দিন জীৱনৰ নিয়মীয়া কামবোৰ তেওঁ প্ৰায়ে পাহৰি যায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_10',
      question_name: 'Fidgets or Squirms in Seat',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text: '10. Often fidgets with hands or feet or squirms in seat',
      simplified_text:
        'Does the child or adolescent often tap, fidget with their hands or feet, or wiggle around in their seat?',
      hindi_question_text:
        '10. अक्सर हाथों या पैरों को हिलाता रहता है या सीट पर बेचैनी से छटपटाता है',
      hindi_simplified_text:
        'क्या वे बैठते समय अक्सर हाथ-पैर हिलाते रहते हैं या कुर्सी पर स्थिर नहीं बैठ पाते?',
      assamese_question_text:
        '১০. প্ৰায়ে হাত বা ভৰি লৰাই থাকে অথবা আসনত অস্থিৰভাৱে ছটফটাই থাকে',
      assamese_simplified_text:
        'বহি থাকোঁতে তেওঁ প্ৰায়ে হাত-ভৰি লৰাই থাকে নে আসনত স্থিৰে বহি থাকিব নোৱাৰে?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_11',
      question_name: 'Leaves Seat When Seated Expected',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text:
        '11. Often leaves seat in classroom or in other situations in which remaining seated is expected',
      simplified_text:
        'Does the child or adolescent often get up and leave their seat in class or other places where they are expected to stay seated?',
      hindi_question_text:
        '11. अक्सर कक्षा में या अन्य परिस्थितियों में अपनी सीट छोड़ देता है जहाँ बैठे रहने की अपेक्षा की जाती है',
      hindi_simplified_text:
        'क्या वे कक्षा में या ऐसी जगहों पर जहाँ बैठे रहना ज़रूरी होता है, अक्सर अपनी जगह से उठ जाते हैं?',
      assamese_question_text:
        '১১. প্ৰায়ে শ্ৰেণীকোঠাত বা বহি থাকিবলগীয়া অন্যান্য পৰিস্থিতিত নিজৰ আসন এৰি উঠে',
      assamese_simplified_text:
        'শ্ৰেণীকোঠাত বা য’ত বহি থকাটো জৰুৰী তেনে ঠাইত তেওঁ প্ৰায়ে আসনৰ পৰা উঠি যায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_12',
      question_name: 'Runs About or Climbs Excessively',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text:
        '12. Often runs about or climbs excessively in situations in which it is inappropriate',
      simplified_text:
        'Does the child or adolescent often run around or climb too much in places where it is not appropriate?',
      hindi_question_text:
        '12. अक्सर उन परिस्थितियों में अत्यधिक दौड़ता-भागता या चढ़ता है जहाँ यह अनुचित होता है',
      hindi_simplified_text:
        'क्या वे अक्सर ऐसी जगहों पर बहुत ज़्यादा दौड़ते या चढ़ते हैं जहाँ ऐसा करना ठीक नहीं होता?',
      assamese_question_text:
        '১২. প্ৰায়ে অনুপযুক্ত পৰিস্থিতিত অতিমাত্ৰা দৌৰা-দৌৰি কৰে বা ওপৰলৈ বগাই যায়',
      assamese_simplified_text:
        'য’ত দৌৰা-দৌৰি কৰা বা বগোৱা উচিত নহয়, তেনে পৰিস্থিতিত তেওঁ প্ৰায়ে অতি বেছিকৈ তেনে কৰে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_13',
      question_name: 'Difficulty Playing Quietly',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text:
        '13. Often has difficulty playing or engaging in leisure activities quietly',
      simplified_text:
        'Does the child or adolescent often find it hard to play or enjoy free-time activities quietly?',
      hindi_question_text:
        '13. अक्सर शांति से खेलने या खाली समय की गतिविधियों में शामिल होने में कठिनाई होती है',
      hindi_simplified_text:
        'क्या उन्हें शांति से खेलने या आराम के समय की गतिविधियों को चुपचाप करने में अक्सर कठिनाई होती है?',
      assamese_question_text:
        '১৩. প্ৰায়ে শান্তভাৱে খেলা-ধূলা বা আজৰি সময়ৰ কাৰ্যকলাপত অংশ ল’বলৈ অসুবিধা পায়',
      assamese_simplified_text:
        'শান্তভাৱে খেলা বা আজৰি সময়ৰ কামবোৰ নীৰৱে কৰিবলৈ তেওঁ প্ৰায়ে অসুবিধা পায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_14',
      question_name: 'On the Go / Driven by a Motor',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text:
        '14. Often is “on the go” or often acts as if “driven by a motor”',
      simplified_text:
        'Does the child or adolescent often seem constantly in motion, always on the go, or as if driven by a motor?',
      hindi_question_text:
        '14. अक्सर लगातार सक्रिय (“ऑन द गो”) रहता है या ऐसा व्यवहार करता है जैसे “मोटर से चल रहा हो”',
      hindi_simplified_text:
        'क्या वे अक्सर लगातार चलते-फिरते रहते हैं या ऐसे लगते हैं जैसे अंदर कोई मोटर चल रही हो?',
      assamese_question_text:
        '১৪. প্ৰায়ে অনবৰতে ব্যস্ত (“অন দ্য গ’”) হৈ থাকে বা যেন “মটৰৰ দ্বাৰা চালিত” তেনে আচৰণ কৰে',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে অনবৰতে ঘূৰি-ফুৰি থাকে নে এনে লাগে যেন ভিতৰত এটা মটৰ চলি আছে?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_15',
      question_name: 'Talks Excessively',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text: '15. Often talks excessively',
      simplified_text: 'Does the child or adolescent often talk non-stop or excessively?',
      hindi_question_text: '15. अक्सर बहुत अधिक बोलता है',
      hindi_simplified_text: 'क्या वे अक्सर बहुत ज़्यादा या बिना रुके बोलते रहते हैं?',
      assamese_question_text: '১৫. প্ৰায়ে অতি বেছিকৈ কথা কয়',
      assamese_simplified_text: 'তেওঁ প্ৰায়ে বৰ বেছিকৈ বা নৰখাকৈ কথা কৈ থাকে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_16',
      question_name: 'Blurts Out Answers',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text:
        '16. Often blurts out answers before questions have been completed',
      simplified_text:
        'Does the child or adolescent often blurt out an answer before a question has even been finished?',
      hindi_question_text:
        '16. अक्सर प्रश्न पूरा होने से पहले ही तुरंत उत्तर बोल देता है',
      hindi_simplified_text:
        'क्या वे अक्सर सवाल पूरा सुने बिना ही पहले से जवाब बोल देते हैं?',
      assamese_question_text:
        '১৬. প্ৰায়ে প্ৰশ্ন সম্পূৰ্ণ হোৱাৰ আগতেই হঠাতে উত্তৰ কৈ দিয়ে',
      assamese_simplified_text:
        'প্ৰশ্নটো শেষ হোৱাৰ আগতেই তেওঁ প্ৰায়ে উত্তৰটো কৈ পেলায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_17',
      question_name: 'Difficulty Awaiting Turn',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text: '17. Often has difficulty awaiting turn',
      simplified_text:
        'Does the child or adolescent often have trouble waiting for their turn in lines, games, or group activities?',
      hindi_question_text:
        '17. अक्सर अपनी बारी का इंतज़ार करने में कठिनाई होती है',
      hindi_simplified_text:
        'क्या खेल, कतार या समूह में अपनी बारी की प्रतीक्षा करना अक्सर कठिन लगता है?',
      assamese_question_text:
        '১৭. প্ৰায়ে নিজৰ পাললৈ অপেক্ষা কৰাত অসুবিধা পায়',
      assamese_simplified_text:
        'খেল বা শাৰীত নিজৰ পাল অহালৈ ধৈৰ্য ধৰি ৰ’বলৈ তেওঁ প্ৰায়ে অসুবিধা পায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_18',
      question_name: 'Interrupts or Intrudes on Others',
      category: 'Hyperactivity/Impulsivity Subset',
      question_text:
        '18. Often interrupts or intrudes on others (e.g., butts into conversations/games)',
      simplified_text:
        'Does the child or adolescent often interrupt others or butt into conversations or games?',
      hindi_question_text:
        '18. अक्सर दूसरों को टोकता है या दखल देता है (जैसे बातचीत या खेल में बीच में कूद पड़ना)',
      hindi_simplified_text:
        'क्या वे अक्सर दूसरों की बातचीत या खेल के बीच में टोकते या दखल देते हैं?',
      assamese_question_text:
        '১৮. প্ৰায়ে আনৰ কথাত বাধা দিয়ে বা হস্তক্ষেপ কৰে (যেনে— কথা-বতৰা বা খেলৰ মাজত সোমাই পৰা)',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে আনৰ কথা-বতৰা বা খেলৰ মাজত বাধা দিয়ে বা সোমাই পৰে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_19',
      question_name: 'Loses Temper',
      category: 'Opposition/Defiance Subset',
      question_text: '19. Often loses temper',
      simplified_text:
        'Does the child or adolescent often lose their temper or get upset quickly?',
      hindi_question_text: '19. अक्सर अपना आपा खो देता है (जल्दी गुस्सा हो जाता है)',
      hindi_simplified_text: 'क्या वे अक्सर जल्दी गुस्सा हो जाते हैं या आपा खो देते हैं?',
      assamese_question_text: '১৯. প্ৰায়ে খং উঠে বা নিজৰ ধৈৰ্য হেৰুৱায়',
      assamese_simplified_text: 'তেওঁৰ প্ৰায়ে সোনকালে খং উঠে নে ধৈৰ্য হেৰুৱাই পেলায়?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_20',
      question_name: 'Argues with Adults',
      category: 'Opposition/Defiance Subset',
      question_text: '20. Often argues with adults',
      simplified_text: 'Does the child or adolescent often argue with adults?',
      hindi_question_text: '20. अक्सर बड़ों से बहस करता है',
      hindi_simplified_text: 'क्या वे अक्सर बड़ों के साथ बहस करते हैं?',
      assamese_question_text: '২০. প্ৰায়ে ডাঙৰৰ লগত তৰ্ক কৰে',
      assamese_simplified_text: 'তেওঁ প্ৰায়ে ডাঙৰ মানুহৰ লগত তৰ্ক-বিতৰ্ক কৰে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_21',
      question_name: 'Defies or Refuses Adult Requests/Rules',
      category: 'Opposition/Defiance Subset',
      question_text:
        '21. Often actively defies or refuses adult requests or rules',
      simplified_text:
        'Does the child or adolescent often openly defy or refuse to follow adult requests or rules?',
      hindi_question_text:
        '21. अक्सर बड़ों के अनुरोधों या नियमों की सक्रिय रूप से अवहेलना या अस्वीकार करता है',
      hindi_simplified_text:
        'क्या वे अक्सर बड़ों की बात या नियम मानने से साफ इनकार करते हैं?',
      assamese_question_text:
        '২১. প্ৰায়ে ডাঙৰৰ অনুৰোধ বা নিয়ম সক্রিয়ভাৱে অমান্য কৰে বা নাকচ কৰে',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে ডাঙৰৰ কথা বা নিয়ম মানিবলৈ পোনপটীয়াকৈ অমান্তি হয় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_22',
      question_name: 'Deliberately Annoys Others',
      category: 'Opposition/Defiance Subset',
      question_text:
        '22. Often deliberately does things that annoy other people',
      simplified_text:
        'Does the child or adolescent often do things on purpose to annoy other people?',
      hindi_question_text:
        '22. अक्सर जानबूझकर ऐसे काम करता है जो दूसरे लोगों को परेशान करते हैं',
      hindi_simplified_text:
        'क्या वे अक्सर जानबूझकर ऐसे काम करते हैं जिनसे दूसरों को चिढ़ या परेशानी हो?',
      assamese_question_text:
        '২২. প্ৰায়ে ইচ্ছাকৃতভাৱে এনে কাম কৰে যিয়ে আন মানুহক বিৰক্ত কৰে',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে ইচ্ছা কৰিয়েই আন মানুহক বিৰক্ত কৰা কামবোৰ কৰে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_23',
      question_name: 'Blames Others for Mistakes/Misbehaviour',
      category: 'Opposition/Defiance Subset',
      question_text:
        '23. Often blames others for his or her mistakes or misbehaviour',
      simplified_text:
        'Does the child or adolescent often blame other people for their own mistakes or misbehaviour?',
      hindi_question_text:
        '23. अक्सर अपनी गलतियों या दुर्व्यवहार के लिए दूसरों को दोष देता है',
      hindi_simplified_text:
        'क्या वे अक्सर अपनी गलती या बुरे व्यवहार का दोष दूसरों पर डाल देते हैं?',
      assamese_question_text:
        '২৩. প্ৰায়ে নিজৰ ভুল বা অসদাচৰণৰ বাবে আনক দোষাৰোপ কৰে',
      assamese_simplified_text:
        'নিজৰ ভুল বা বেয়া আচৰণৰ বাবে তেওঁ প্ৰায়ে আনক দোষ দিয়ে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_24',
      question_name: 'Touchy or Easily Annoyed',
      category: 'Opposition/Defiance Subset',
      question_text: '24. Often is touchy or easily annoyed by others',
      simplified_text:
        'Does the child or adolescent often seem touchy or get easily annoyed by other people?',
      hindi_question_text:
        '24. अक्सर चिड़चिड़ा रहता है या दूसरों से आसानी से नाराज़/परेशान हो जाता है',
      hindi_simplified_text:
        'क्या वे अक्सर चिड़चिड़े रहते हैं या दूसरों की छोटी बातों से जल्दी परेशान हो जाते हैं?',
      assamese_question_text:
        '২৪. প্ৰায়ে খিংখিঙীয়া হয় বা আনৰ কথাত সহজে বিৰক্ত হয়',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে খিংখিঙীয়া হৈ থাকে নে আনৰ কথাত সহজেই বিৰক্ত হয়?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_25',
      question_name: 'Angry and Resentful',
      category: 'Opposition/Defiance Subset',
      question_text: '25. Often is angry and resentful',
      simplified_text:
        'Does the child or adolescent often seem angry and resentful?',
      hindi_question_text: '25. अक्सर गुस्से में और नाराज़/रोषपूर्ण रहता है',
      hindi_simplified_text:
        'क्या वे अक्सर गुस्से में रहते हैं या मन में नाराज़गी रखते हैं?',
      assamese_question_text: '২৫. প্ৰায়ে খঙাল আৰু অসন্তুষ্ট হৈ থাকে',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে খঙাল বা মনত ক্ষোভ লৈ থাকে নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
    {
      question_id: 'SNAP_26',
      question_name: 'Spiteful or Vindictive',
      category: 'Opposition/Defiance Subset',
      question_text: '26. Often is spiteful or vindictive',
      simplified_text:
        'Does the child or adolescent often act spiteful or try to get back at others?',
      hindi_question_text:
        '26. अक्सर द्वेषपूर्ण या बदले की भावना रखने वाला होता है',
      hindi_simplified_text:
        'क्या वे अक्सर दूसरों के प्रति द्वेष रखते हैं या बदला लेने जैसा व्यवहार करते हैं?',
      assamese_question_text: '২৬. প্ৰায়ে বিদ্বেষপূৰ্ণ বা প্ৰতিশোধপৰায়ণ হয়',
      assamese_simplified_text:
        'তেওঁ প্ৰায়ে আনৰ প্ৰতি বিদ্বেষ বা প্ৰতিশোধ লোৱাৰ মনোভাৱ দেখুৱায় নেকি?',
      is_sensitive: false,
      is_crisis_check: false,
      required: true,
      options: createSnapIvOptions(),
    },
  ],
};
