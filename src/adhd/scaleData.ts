export type RatingPoint = 0 | 1 | 2 | 3;

export interface AnswerOption {
  value: RatingPoint;
  label: string;
}

export interface ScaleItem {
  number: number;
  text: string;
  subsetId: SubsetId;
}

export type SubsetId = 'inattention' | 'hyperactivity_impulsivity' | 'opposition_defiance';

export interface SeverityRangeRule {
  min: number;
  max: number;
  rangeText: string;
  label: string;
}

export interface SubsetDefinition {
  id: SubsetId;
  heading: string;
  shortName: string;
  itemStart: number;
  itemEnd: number;
  itemCount: number;
  maxScore: number;
  targetThreshold: number;
  suggestedTargetText: string;
  ranges: SeverityRangeRule[];
}

export interface FormDetails {
  patientClientName: string;
  dateOfBirth: string;
  gender: string;
  grade: string;
  typeOfClass: string;
  classSize: string;
  completedBy: string;
  date: string;
  therapistName: string;
}

export type FormFieldKey = keyof FormDetails;

export interface FormFieldConfig {
  key: FormFieldKey;
  label: string;
  inputType: 'text' | 'date';
  gridSpan?: 'full' | 'half' | 'third';
}

export const APP_TITLE = 'ADHD Screening Test';
export const SCALE_SUBTITLE = '26-Item Teacher and Parent Rating Scale';
export const CREDIT_LINE = 'James M. Swanson, Ph.D., University of California, Irvine, CA 92715';
export const ITEM_INSTRUCTION = 'For each item, check the column which best describes this child/adolescent:';

export const FORM_FIELDS: FormFieldConfig[] = [
  { key: 'patientClientName', label: 'Patient/Client Name', inputType: 'text', gridSpan: 'full' },
  { key: 'dateOfBirth', label: 'Date of birth', inputType: 'date', gridSpan: 'half' },
  { key: 'gender', label: 'Gender', inputType: 'text', gridSpan: 'half' },
  { key: 'grade', label: 'Grade', inputType: 'text', gridSpan: 'third' },
  { key: 'typeOfClass', label: 'Type of class', inputType: 'text', gridSpan: 'third' },
  { key: 'classSize', label: 'Class size', inputType: 'text', gridSpan: 'third' },
  { key: 'completedBy', label: 'Completed by', inputType: 'text', gridSpan: 'half' },
  { key: 'date', label: 'Date', inputType: 'date', gridSpan: 'half' },
  { key: 'therapistName', label: 'Therapist Name', inputType: 'text', gridSpan: 'full' },
];

export const EMPTY_FORM_DETAILS: FormDetails = {
  patientClientName: '',
  dateOfBirth: '',
  gender: '',
  grade: '',
  typeOfClass: '',
  classSize: '',
  completedBy: '',
  date: '',
  therapistName: '',
};

export const ANSWER_OPTIONS: AnswerOption[] = [
  { value: 0, label: 'Not at all' },
  { value: 1, label: 'Just a little' },
  { value: 2, label: 'Quite a bit' },
  { value: 3, label: 'Very much' },
];

export const SCALE_ITEMS: ScaleItem[] = [
  // Questions 1 - 9: Inattention Subset
  {
    number: 1,
    text: 'Often fails to give close attention to details or makes careless mistakes in schoolwork or tasks',
    subsetId: 'inattention',
  },
  {
    number: 2,
    text: 'Often has difficulty sustaining attention in tasks or play activities',
    subsetId: 'inattention',
  },
  {
    number: 3,
    text: 'Often does not seem to listen when spoken to directly',
    subsetId: 'inattention',
  },
  {
    number: 4,
    text: 'Often does not follow through on instructions and fails to finish schoolwork, chores, or duties',
    subsetId: 'inattention',
  },
  {
    number: 5,
    text: 'Often has difficulty organizing tasks and activities',
    subsetId: 'inattention',
  },
  {
    number: 6,
    text: 'Often avoids, dislikes, or reluctantly engages in tasks requiring sustained mental effort',
    subsetId: 'inattention',
  },
  {
    number: 7,
    text: 'Often loses things necessary for activities (e.g., toys, school assignments, pencils or books',
    subsetId: 'inattention',
  },
  {
    number: 8,
    text: 'Often is distracted by extraneous stimuli',
    subsetId: 'inattention',
  },
  {
    number: 9,
    text: 'Often is forgetful in daily activities',
    subsetId: 'inattention',
  },

  // Questions 10 - 18: Hyperactivity/Impulsivity Subset
  {
    number: 10,
    text: 'Often fidgets with hands or feet or squirms in seat',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 11,
    text: 'Often leaves seat in classroom or in other situations in which remaining seated is expected',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 12,
    text: 'Often runs about or climbs excessively in situations in which it is inappropriate',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 13,
    text: 'Often has difficulty playing or engaging in leisure activities quietly',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 14,
    text: 'Often is “on the go” or often acts as if “driven by a motor”',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 15,
    text: 'Often talks excessively',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 16,
    text: 'Often blurts out answers before questions have been completed',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 17,
    text: 'Often has difficulty awaiting turn',
    subsetId: 'hyperactivity_impulsivity',
  },
  {
    number: 18,
    text: 'Often interrupts or intrudes on others (e.g., butts into conversations/games',
    subsetId: 'hyperactivity_impulsivity',
  },

  // Questions 19 - 26: Opposition/Defiance Subset
  {
    number: 19,
    text: 'Often loses temper',
    subsetId: 'opposition_defiance',
  },
  {
    number: 20,
    text: 'Often argues with adults',
    subsetId: 'opposition_defiance',
  },
  {
    number: 21,
    text: 'Often actively defies or refuses adult requests or rules',
    subsetId: 'opposition_defiance',
  },
  {
    number: 22,
    text: 'Often deliberately does things that annoy other people',
    subsetId: 'opposition_defiance',
  },
  {
    number: 23,
    text: 'Often blames others for his or her mistakes or misbehaviour',
    subsetId: 'opposition_defiance',
  },
  {
    number: 24,
    text: 'Often is touchy or easily annoyed by others',
    subsetId: 'opposition_defiance',
  },
  {
    number: 25,
    text: 'Often is angry and resentful',
    subsetId: 'opposition_defiance',
  },
  {
    number: 26,
    text: 'Often is spiteful or vindictive',
    subsetId: 'opposition_defiance',
  },
];

export const SUBSET_DEFINITIONS: SubsetDefinition[] = [
  {
    id: 'inattention',
    heading: 'Questions 1 – 9: Inattention Subset',
    shortName: 'Inattention Subset',
    itemStart: 1,
    itemEnd: 9,
    itemCount: 9,
    maxScore: 27,
    targetThreshold: 13,
    suggestedTargetText: '<13/27 for inattention',
    ranges: [
      { min: 0, max: 12, rangeText: '< 13/27', label: 'Symptoms not clinically significant' },
      { min: 13, max: 17, rangeText: '13 – 17', label: 'Mild symptoms' },
      { min: 18, max: 22, rangeText: '18 – 22', label: 'Moderate symptoms' },
      { min: 23, max: 27, rangeText: '23 – 27', label: 'Severe symptoms' },
    ],
  },
  {
    id: 'hyperactivity_impulsivity',
    heading: 'Questions 10 – 18: Hyperactivity/Impulsivity Subset',
    shortName: 'Hyperactivity/Impulsivity Subset',
    itemStart: 10,
    itemEnd: 18,
    itemCount: 9,
    maxScore: 27,
    targetThreshold: 13,
    suggestedTargetText: '<13/27 for hyperactivity/impulsivity',
    ranges: [
      { min: 0, max: 12, rangeText: '<13/27', label: 'Symptoms not clinically significant' },
      { min: 13, max: 17, rangeText: '13 – 17', label: 'Mild symptoms' },
      { min: 18, max: 22, rangeText: '18 – 22', label: 'Moderate symptoms' },
      { min: 23, max: 27, rangeText: '23 – 27', label: 'Severe symptoms' },
    ],
  },
  {
    id: 'opposition_defiance',
    heading: 'Questions 19 – 26: Opposition/Defiance Subset',
    shortName: 'Opposition/Defiance Subset',
    itemStart: 19,
    itemEnd: 26,
    itemCount: 8,
    maxScore: 24,
    targetThreshold: 8,
    suggestedTargetText: '<8/24 for oppositional defiant disorder',
    ranges: [
      { min: 0, max: 7, rangeText: '< 8/24', label: 'Symptoms not clinically significant' },
      { min: 8, max: 13, rangeText: '8 – 13', label: 'Mild symptoms' },
      { min: 14, max: 18, rangeText: '14 – 18', label: 'Moderate symptoms' },
      { min: 19, max: 24, rangeText: '19 – 24', label: 'Severe symptoms' },
    ],
  },
];
