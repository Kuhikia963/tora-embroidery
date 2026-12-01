/**
 * Hamilton Anxiety Rating Scale (HAM-A) Configuration
 *
 * Reference: Hamilton M. The assessment of anxiety states by rating.
 * Br J Med Psychol 1959; 32:50–55.
 * Additional references: Maier W, Buller R, Philipp M, Heuser I.
 * J Affect Disord 1988; 14(1):61–8.
 *
 * Scoring:
 * 14 items, each scored 0 to 4:
 * 0 = Not present
 * 1 = Mild
 * 2 = Moderate
 * 3 = Severe
 * 4 = Very severe
 *
 * Total score: 0–56
 * Interpretation ranges:
 * < 17: Mild severity
 * 18–24: Mild to moderate severity
 * 25–30: Moderate to severe severity
 * 31–56: Severe severity
 *
 * Subscales:
 * - Psychic Anxiety (items 1, 2, 3, 4, 5, 6, 14)
 * - Somatic Anxiety (items 7, 8, 9, 10, 11, 12, 13)
 */

import { InstrumentConfig, ScreeningQuestion } from '../types/clinical';

const STANDARD_HAMA_OPTIONS = [
  {
    option_id: 1,
    spoken_option: '0 — Not present (None / absent)',
    short_label: '0 — Not present',
    hindi_spoken_option: '0 — बिल्कुल नहीं (अनुपस्थित / कोई लक्षण नहीं)',
    assamese_spoken_option: '০ — একেবাৰেই নাই (অনুপস্থিত / কোনো লক্ষণ নাই)',
    score: 0,
  },
  {
    option_id: 2,
    spoken_option: '1 — Mild (Occasional / minor discomfort)',
    short_label: '1 — Mild',
    hindi_spoken_option: '1 — हल्का (कभी-कभार होने वाला / कम प्रभाव)',
    assamese_spoken_option: '১ — মৃদু (কেতিয়াবা হোৱা / কম অসুবিধা)',
    score: 1,
  },
  {
    option_id: 3,
    spoken_option: '2 — Moderate (Discernible discomfort / clearly present)',
    short_label: '2 — Moderate',
    hindi_spoken_option: '2 — मध्यम (स्पष्ट रूप से महसूस होने वाला)',
    assamese_spoken_option: '২ — মধ্যমীয়া (স্পষ্টকৈ অনুভৱ হোৱা অসুবিধা)',
    score: 2,
  },
  {
    option_id: 4,
    spoken_option: '3 — Severe (Persistent / substantial distress)',
    short_label: '3 — Severe',
    hindi_spoken_option: '3 — गंभीर (लगातार और अत्यधिक परेशानी पैदा करने वाला)',
    assamese_spoken_option: '৩ — গুৰুতৰ (অবিৰত আৰু যথেষ্ট কষ্টদায়ক)',
    score: 3,
  },
  {
    option_id: 5,
    spoken_option: '4 — Very severe (Incapacitating / continuous)',
    short_label: '4 — Very severe',
    hindi_spoken_option: '4 — अति गंभीर (बहुत ही कष्टदायी / असहनीय)',
    assamese_spoken_option: '৪ — অতি গুৰুতৰ (অসহনীয় / অতিশয় কষ্টদায়ক)',
    score: 4,
  },
];

export const HAMA_QUESTIONS: ScreeningQuestion[] = [
  {
    question_id: 'HAMA_01',
    question_name: 'Anxious Mood',
    category: 'Psychic Anxiety',
    question_text: '1. Anxious mood: Worries, anticipation of the worst, fearful anticipation, irritability.',
    simplified_text: 'How often have you felt worried, irritable, or constantly expecting the worst to happen?',
    hindi_question_text: '1. चिंतित मनोदशा: चिंताएं, बुरा होने की आशंका, डरावनी चिंता, चिड़चिड़ापन।',
    hindi_simplified_text: 'क्या आप अक्सर चिंताओं में घिरे रहते हैं, बुरा होने की आशंका या चिड़चिड़ापन महसूस करते हैं?',
    assamese_question_text: '১. উদ্বেগজনক মনোভাৱ: চিন্তা, আটাইতকৈ বেয়া ঘটনা ঘটিব বুলি আশংকা, ভয় আৰু খিংখিঙীয়া মনোভাৱ।',
    assamese_simplified_text: 'আপোনাৰ মনত কিবা বেয়া হ’ব বুলি অহৰহ দুশ্চিন্তা, ভয় বা খিংখিঙীয়া ভাব লাগি থাকে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_02',
    question_name: 'Tension',
    category: 'Psychic Anxiety',
    question_text: '2. Tension: Feelings of tension, fatigability, startle response, moved to tears easily, trembling, feelings of restlessness, inability to relax.',
    simplified_text: 'Do you feel tense, easily fatigued, startled, restless, or unable to relax?',
    hindi_question_text: '2. तनाव: खिंचाव या तनाव का अहसास, जल्दी थकान, चौंक जाना, आसानी से रोना आना, कंपकंपी, बेचैनी, आराम न कर पाना।',
    hindi_simplified_text: 'क्या आप शरीर या मन में खिंचाव, बेचैनी, जल्दी थकान महसूस करते हैं या बिल्कुल शांत नहीं हो पाते?',
    assamese_question_text: '২. মানসিক চাপ আৰু টান: মানসিক টান, সোনকালে ভাগৰি পৰা, চক খাই উঠা, সহজে চকুলো ওলোৱা, কঁপা, অস্থিৰতা আৰু বিশ্ৰাম ল’ব নোৱৰা।',
    assamese_simplified_text: 'আপুনি মানসিক বা শাৰীৰিক চাপ, অস্থিৰতা অনুভৱ কৰে নেকি আৰু শান্ত হ’ব নোৱাৰে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_03',
    question_name: 'Fears',
    category: 'Psychic Anxiety',
    question_text: '3. Fears: Of dark, of strangers, of being left alone, of animals, of traffic, of crowds.',
    simplified_text: 'Do you experience specific fears, such as fear of the dark, strangers, crowds, or being left alone?',
    hindi_question_text: '3. भय या डर: अंधेरे का, अजनबियों का, अकेले रहने का, जानवरों का, ट्रैफिक का, या भीड़भाड़ का डर।',
    hindi_simplified_text: 'क्या आपको अंधेरे, अकेले रहने, अजनबियों, जानवरों या भीड़भाड़ से असामान्य डर लगता है?',
    assamese_question_text: '৩. ভয় আৰু ভীতি: এন্ধাৰলৈ ভয়, অচিনাকি মানুহৰ ভয়, অকলে থকাৰ ভয়, জীৱ-জন্তুৰ ভয়, যান-জঁট বা জনসমাগমৰ ভয়।',
    assamese_simplified_text: 'আপোনাৰ এন্ধাৰ, অচিনাকি মানুহ, জনসমাগম বা অকলে থকালৈ কিবা বিশেষ ভয় লাগে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_04',
    question_name: 'Insomnia',
    category: 'Psychic Anxiety',
    question_text: '4. Insomnia: Difficulty in falling asleep, broken sleep, unsatisfying sleep and fatigue on waking, dreams, nightmares, night terrors.',
    simplified_text: 'Have you had trouble falling asleep, interrupted sleep, nightmares, or waking up feeling unrefreshed and exhausted?',
    hindi_question_text: '4. अनिद्रा: सोने में कठिनाई, टूटी-टूटी नींद, सुबह उठने पर थकान, बुरे सपने या रात में डरना।',
    hindi_simplified_text: 'क्या आपको रात में नींद आने में परेशानी, बार-बार नींद टूटने या बुरे सपने आने की समस्या है?',
    assamese_question_text: '৪. অনিদ্ৰা: টোপনি অহাত অসুবিধা, টোপনি ভাগি থকা, সাৰ পালে ক্লান্তি লগা, বেয়া সপোন বা ৰাতি ভয় খোৱা।',
    assamese_simplified_text: 'আপোনাৰ ৰাতি সহজে টোপনি নাহে নেকি, টোপনি ভাগে নেকি বা সাৰ পালে ভাগৰুৱা লাগে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_05',
    question_name: 'Intellectual (Cognitive)',
    category: 'Psychic Anxiety',
    question_text: '5. Intellectual: Difficulty in concentration, poor memory.',
    simplified_text: 'Do you find it difficult to concentrate, stay focused on tasks, or recall everyday things?',
    hindi_question_text: '5. बौद्धिक (संज्ञानात्मक): ध्यान केंद्रित करने में कठिनाई, याददाश्त में कमजोरी।',
    hindi_simplified_text: 'क्या आपको किसी काम में ध्यान लगाने या बातें याद रखने में कठिनाई होती है?',
    assamese_question_text: '৫. মনোযোগ আৰু স্মৃতিশক্তি: মনোযোগ দিয়াত অসুবিধা, দুৰ্বল স্মৃতিশক্তি।',
    assamese_simplified_text: 'আপোনাৰ কোনো কথাত মন বহুওৱাত অসুবিধা হয় নেকি বা পাহৰি যোৱা যেন লাগে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_06',
    question_name: 'Depressed Mood',
    category: 'Psychic Anxiety',
    question_text: '6. Depressed mood: Loss of interest, lack of pleasure in hobbies, depression, early waking, diurnal swing.',
    simplified_text: 'Have you felt down, lost interest in hobbies or activities you normally enjoy, or felt low especially in the mornings?',
    hindi_question_text: '6. उदास मन: काम या शौक में रुचि खत्म होना, खुशी न महसूस होना, उदासी, सुबह जल्दी नींद खुलना।',
    hindi_simplified_text: 'क्या आपका मन उदास रहता है और पसंदीदा शौक में भी खुशी या रुचि नहीं मिलती?',
    assamese_question_text: '৬. বিষাদগ্ৰস্ত মনোভাৱ: ৰুচি হেৰুওৱা, আনন্দ নলগা, মন মৰা, পুৱাই সাৰ পোৱা আৰু দিনটোত মনৰ তাৰতম্য।',
    assamese_simplified_text: 'আপোনাৰ মনটো বিষাদগ্ৰস্ত হৈ থাকে নেকি আৰু কোনো কামতে আনন্দ নোপোৱা হয় নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_07',
    question_name: 'Somatic (Muscular)',
    category: 'Somatic Anxiety',
    question_text: '7. Somatic (muscular): Pains and aches, twitching, stiffness, myoclonic jerks, grinding of teeth, unsteady voice, increased muscular tone.',
    simplified_text: 'Have you experienced muscle tension, body aches, stiffness, trembling, or jaw clenching / tooth grinding?',
    hindi_question_text: '7. शारीरिक (मांसपेशियां): बदन दर्द, मांसपेशियों में खिंचाव, अकड़न, दांत पीसना, कांपती आवाज़।',
    hindi_simplified_text: 'क्या आपको मांसपेशियों में अकड़न, दर्द, खिंचाव या बदन दर्द महसूस होता है?',
    assamese_question_text: '৭. শাৰীৰিক মাংসপেশীৰ লক্ষণ: বিষ-বেদনা, পেশীৰ স্পন্দন, টান হোৱা, দাঁত কৰচিয়া কৰা, কণ্ঠ কঁপা।',
    assamese_simplified_text: 'আপোনাৰ মাংসপেশী টান হোৱা, বিষোৱা বা শৰীৰত টান অনুভৱ হয় নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_08',
    question_name: 'Somatic (Sensory)',
    category: 'Somatic Anxiety',
    question_text: '8. Somatic (sensory): Tinnitus, blurring of vision, hot and cold flushes, feelings of weakness, pricking sensation.',
    simplified_text: 'Do you notice ringing in your ears, blurred vision, hot or cold flashes, feeling weak, or tingling/pricking sensations?',
    hindi_question_text: '8. शारीरिक (संवेदी): कानों में सीटी बजना, धुंधला दिखाई देना, गर्म या ठंडी लहरें महसूस होना, कमजोरी, झनझनाहट।',
    hindi_simplified_text: 'क्या आपको कानों में आवाज़ें आना, नजर धुंधली होना, गर्मी-ठंडी लगना या हाथ-पैर में झनझनाहट होती है?',
    assamese_question_text: '৮. শাৰীৰিক অনুভূতিজনিত লক্ষণ: কাণত শব্দ হোৱা, দৃষ্টি অস্পষ্ট হোৱা, গৰম বা ঠাণ্ডা লগাৰ অনুভূতি, দুৰ্বলতা, বিন্ধাৰ দৰে লগা।',
    assamese_simplified_text: 'আপোনাৰ কাণত কিবা বাজি থকা, চকুৰে ধোঁৱা-কোঁৱা দেখা বা শৰীৰত অদ্ভুত অনুভূতি হয় নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_09',
    question_name: 'Cardiovascular Symptoms',
    category: 'Somatic Anxiety',
    question_text: '9. Cardiovascular symptoms: Tachycardia, palpitations, pain in chest, throbbing of vessels, fainting feelings, missing beat.',
    simplified_text: 'Have you noticed a racing heart, palpitations, chest pressure, pounding pulse, or feeling faint?',
    hindi_question_text: '9. हृदय संबंधी लक्षण: दिल की धड़कन तेज होना, घबराहट, सीने में दर्द या भारीपन, नसों का धड़कना, बेहोशी जैसा लगना।',
    hindi_simplified_text: 'क्या आपका दिल तेजी से धड़कता है, घबराहट होती है या सीने में भारीपन महसूस होता है?',
    assamese_question_text: '৯. হৃদযন্ত্ৰৰ লক্ষণ: দ্ৰুত হৃদস্পন্দন, বুকুত ধপধপনি, বুকুৰ বিষ, নাড়ীৰ স্পন্দন তীব্ৰ হোৱা, অচেতন হোৱাৰ দৰে লগা।',
    assamese_simplified_text: 'আপোনাৰ বুকুৰ ধপধপনি বৃদ্ধি পোৱা বা বুকু গধুৰ লগা অনুভৱ হয় নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_10',
    question_name: 'Respiratory Symptoms',
    category: 'Somatic Anxiety',
    question_text: '10. Respiratory symptoms: Pressure or constriction in chest, choking feelings, sighing, dyspnea.',
    simplified_text: 'Do you feel shortness of breath, constriction in your chest, sighing often, or a choking feeling?',
    hindi_question_text: '10. श्वसन संबंधी लक्षण: सीने में दबाव या जकड़न, सांस लेने में घुटन या कठिनाई, गहरी सांसें लेना।',
    hindi_simplified_text: 'क्या आपको सांस लेने में तकलीफ, सीने में जकड़न या दम घुटने जैसा महसूस होता है?',
    assamese_question_text: '১০. শ্বাস-প্ৰশ্বাসৰ লক্ষণ: বুকুত চাপ বা জঁট লগা, উশাহ বন্ধ হোৱাৰ দৰে লগা, গভীৰ উশাহ লোৱা, শ্বাসকষ্ট।',
    assamese_simplified_text: 'আপোনাৰ উশাহ ল’বলৈ কষ্ট হোৱা বা বুকুত দম বন্ধ হোৱাৰ দৰে অনুভৱ হয় নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_11',
    question_name: 'Gastrointestinal Symptoms',
    category: 'Somatic Anxiety',
    question_text: '11. Gastrointestinal symptoms: Difficulty in swallowing, wind abdominal pain, burning sensations, abdominal fullness, nausea, vomiting, borborygmi, looseness of bowels, loss of weight, constipation.',
    simplified_text: 'Have you had stomach aches, nausea, heartburn, bloating, loose stools, constipation, or difficulty swallowing?',
    hindi_question_text: '11. पाचन संबंधी लक्षण: निगलने में कठिनाई, पेट दर्द, पेट में जलन या भारीपन, मतली, उल्टी, पेट में गुड़गुड़ाहट, दस्त या कब्ज।',
    hindi_simplified_text: 'क्या आपको पेट में दर्द, जलन, गैस, उल्टी जैसा लगना या पेट खराब रहने की शिकायत है?',
    assamese_question_text: '১১. পাকস্থলী আৰু পেটৰ লক্ষণ: গিলিবলৈ টান পোৱা, পেটৰ বিষ, পেট জ্বলা-পোৰা, বমি ভাব, পেট ফুলা, শৌচ ঢিলা হোৱা বা কোষ্ঠকাঠিন্য।',
    assamese_simplified_text: 'আপোনাৰ পেটৰ বিষ, গেছ, বমি বমি লগা বা পেটৰ কিবা অসুবিধা হৈছে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_12',
    question_name: 'Genitourinary Symptoms',
    category: 'Somatic Anxiety',
    question_text: '12. Genitourinary symptoms: Frequency of micturition, urgency of micturition, amenorrhea, menorrhagia, development of frigidity, premature ejaculation, loss of libido, impotence.',
    simplified_text: 'Have you noticed needing to urinate more urgently or frequently, or changes in your sexual drive or menstrual cycle?',
    hindi_question_text: '12. मूत्र एवं जननांग संबंधी लक्षण: बार-बार पेशाब जाना, पेशाब रोकने में कठिनाई, मासिक धर्म में बदलाव, यौन इच्छा में कमी।',
    hindi_simplified_text: 'क्या आपको बार-बार या अचानक पेशाब लगने की समस्या या अन्य शारीरिक बदलाव महसूस हुए हैं?',
    assamese_question_text: '১২. মূত্ৰ আৰু প্ৰজনন তন্ত্ৰৰ লক্ষণ: বাৰে বাৰে প্ৰস্ৰাৱ লগা, প্ৰস্ৰাৱ ৰখাৰ অসুবিধা, যৌন ইচ্ছা বা কাৰ্যকলাপত পৰিৱৰ্তন।',
    assamese_simplified_text: 'আপোনাৰ সঘনাই প্ৰস্ৰাৱ লগা বা যৌন ইচ্ছাত কিবা পৰিৱৰ্তন ঘটিছে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_13',
    question_name: 'Autonomic Symptoms',
    category: 'Somatic Anxiety',
    question_text: '13. Autonomic symptoms: Dry mouth, flushing, pallor, tendency to sweat, giddiness, tension headache, raising of hair.',
    simplified_text: 'Do you experience dry mouth, sudden flushing or paleness, sweating, dizziness, or tension headaches?',
    hindi_question_text: '13. स्वायत्त तंत्रिका संबंधी लक्षण: मुंह सूखना, चेहरा लाल या पीला पड़ना, पसीना आना, चक्कर आना, तनाव वाला सिरदर्द, रोंगटे खड़े होना।',
    hindi_simplified_text: 'क्या आपका मुंह सूखता है, अचानक पसीना आता है, चक्कर या सिर में तनाव वाला दर्द होता है?',
    assamese_question_text: '১৩. স্বয়ংক্ৰিয় স্নায়ুতন্ত্ৰৰ লক্ষণ: মুখ শুকাই যোৱা, মুখ ৰঙা বা শেঁতা পৰা, ঘাম ওলোৱা, মূৰ ঘূৰোৱা, মূৰৰ বিষ, নোম শিঁয়ৰি উঠা।',
    assamese_simplified_text: 'আপোনাৰ মুখ শুকাই যোৱা, ঘাম ওলোৱা, মূৰ ঘূৰোৱা বা মূৰৰ বিষ অনুভৱ হয় নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
  {
    question_id: 'HAMA_14',
    question_name: 'Behavior at Interview',
    category: 'Psychic Anxiety',
    question_text: '14. Behavior at interview: Fidgeting, restlessness or pacing, tremor of hands, furrowed brow, strained face, sighing or rapid respiration, facial pallor, swallowing, etc.',
    simplified_text: 'Do you notice yourself physically fidgeting, trembling hands, pacing, facial strain, or rapid breathing?',
    hindi_question_text: '14. व्यवहार / शारीरिक बेचैनी: बेचैनी से हिलना-डुलना, हाथ कांपना, माथे पर शिकन, चेहरे पर तनाव, गहरी सांसें लेना, बार-बार थूक निगलना।',
    hindi_simplified_text: 'क्या आप खुद को बेचैनी से हिलते-डुलते, हाथों में कंपन या चेहरे पर तनाव महसूस करते हैं?',
    assamese_question_text: '১৪. সাক্ষাৎকাৰ বা সাধাৰণ অৱস্থাত আচৰণ: অস্থিৰভাৱে লৰচৰ কৰা, হাত কঁপা, কপাল কোঁচ খোৱা, মুখত উদ্বেগৰ চাপ, সঘনাই উশাহ লোৱা।',
    assamese_simplified_text: 'আপুনি নিজকে অস্থিৰভাৱে লৰচৰ কৰা, হাত কঁপনি বা মুখমণ্ডলত তীব্ৰ মানসিক চাপ দেখা পাইছে নেকি?',
    is_sensitive: false,
    is_crisis_check: false,
    required: true,
    options: STANDARD_HAMA_OPTIONS,
  },
];

export const HAMILTON_HAMA14_CONFIG: InstrumentConfig = {
  instrument_id: 'HAMA-14',
  instrument_name: 'Hamilton Anxiety Rating Scale (HAM-A)',
  version: 'HAM-A (Hamilton 1959)',
  description:
    'Hamilton Anxiety Rating Scale (HAM-A) 14-item clinical assessment measuring psychic (mental agitation and psychological distress) and somatic (physical complaints) anxiety symptom severity (Hamilton M., 1959).',
  num_questions: 14,
  max_possible_score: 56,
  allow_unanswered: false,
  reverse_scoring_supported: false,
  completion_requirement:
    'All 14 items required for standardized HAM-A total score calculation.',
  subscales: [
    {
      subscale_id: 'psychic_anxiety',
      name: 'Psychic Anxiety (Mental Agitation & Psychological Distress)',
      question_ids: [
        'HAMA_01',
        'HAMA_02',
        'HAMA_03',
        'HAMA_04',
        'HAMA_05',
        'HAMA_06',
        'HAMA_14',
      ],
      description:
        'Measures psychological tension, anxious mood, phobic fears, cognitive concentration difficulty, insomnia, depressive mood, and observable interview tension.',
      max_score: 28,
    },
    {
      subscale_id: 'somatic_anxiety',
      name: 'Somatic Anxiety (Physical Complaints & Physiological Symptoms)',
      question_ids: [
        'HAMA_07',
        'HAMA_08',
        'HAMA_09',
        'HAMA_10',
        'HAMA_11',
        'HAMA_12',
        'HAMA_13',
      ],
      description:
        'Measures physiological anxiety complaints: muscular aches/spasms, sensory changes, cardiovascular racing, respiratory tightness, gastrointestinal upset, genitourinary frequency, and autonomic activation.',
      max_score: 28,
    },
  ],
  interpretation_thresholds: [
    {
      min_score: 0,
      max_score: 17,
      severity: 'Mild Severity (< 17)',
      clinical_summary:
        'Scores of 17 or lower on the HAM-A indicate mild anxiety severity (Hamilton M., 1959). Symptoms may be intermittently noticeable but do not significantly compromise daily functional capacity.',
      patient_explanation:
        'Your responses reflect mild anxiety symptoms. While you may experience occasional worry or bodily tension, your overall level appears manageable.',
      recommendation:
        'Supportive wellness practices, mindfulness or breathing exercises, structured sleep routines, and routine lifestyle monitoring are recommended.',
      color: 'emerald',
      badge_color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    },
    {
      min_score: 18,
      max_score: 24,
      severity: 'Mild to Moderate Severity (18–24)',
      clinical_summary:
        'Scores in the 18–24 range indicate mild to moderate anxiety severity on the Hamilton Anxiety Rating Scale, representing discernible psychological distress and physiological symptoms.',
      patient_explanation:
        'Your score shows mild-to-moderate anxiety symptoms. You may be dealing with noticeable worry, emotional tension, or physical discomfort in your day-to-day life.',
      recommendation:
        'Supportive counseling, cognitive stress-management strategies, and a consultation with a healthcare provider can help prevent further symptom escalation.',
      color: 'amber',
      badge_color: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
      min_score: 25,
      max_score: 30,
      severity: 'Moderate to Severe Severity (25–30)',
      clinical_summary:
        'Scores in the 25–30 range represent moderate to severe anxiety severity, with prominent psychic distress and marked somatic/autonomic reactivity.',
      patient_explanation:
        'Your responses indicate moderate-to-severe anxiety symptoms. You may be experiencing substantial emotional tension, frequent worry, and disruptive bodily discomfort.',
      recommendation:
        'A comprehensive diagnostic evaluation by a qualified healthcare professional, psychiatrist, or clinical psychologist is advised.',
      color: 'orange',
      badge_color: 'bg-orange-50 text-orange-800 border-orange-200',
    },
    {
      min_score: 31,
      max_score: 56,
      severity: 'Severe to Very Severe Anxiety (31–56)',
      clinical_summary:
        'Scores of 31 or greater indicate severe anxiety symptoms on the HAM-A, indicating acute psychic distress, cognitive disruption, and pronounced somatic/vegetative symptoms.',
      patient_explanation:
        'Your responses indicate severe anxiety that may be substantially interfering with your wellbeing, rest, and daily functioning. Professional therapeutic support is strongly recommended.',
      recommendation:
        'Prompt clinical evaluation by a mental health professional (psychiatrist or licensed psychologist) for structured medical or psychotherapeutic care.',
      color: 'rose',
      badge_color: 'bg-rose-50 text-rose-800 border-rose-200',
    },
  ],
  questions: HAMA_QUESTIONS,
};
