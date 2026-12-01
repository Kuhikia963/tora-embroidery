import {
  ANSWER_OPTIONS,
  RatingPoint,
  SCALE_ITEMS,
  SUBSET_DEFINITIONS,
  SubsetDefinition,
} from './scaleData';

export type ItemResponses = Record<number, RatingPoint>;

export interface SubsetScoreResult {
  subset: SubsetDefinition;
  total: number;
  maxScore: number;
  itemCount: number;
  average: number;
  severityLabel: string;
  activeRangeIndex: number;
  meetsTarget: boolean;
}

export function getAnswerLabel(point: RatingPoint | undefined): string {
  const match = ANSWER_OPTIONS.find((opt) => opt.value === point);
  return match ? match.label : '—';
}

export function getUnansweredItemNumbers(responses: ItemResponses): number[] {
  return SCALE_ITEMS.filter((item) => responses[item.number] === undefined).map(
    (item) => item.number
  );
}

export function calculateSubsetScore(
  subset: SubsetDefinition,
  responses: ItemResponses
): SubsetScoreResult {
  let total = 0;

  for (let itemNumber = subset.itemStart; itemNumber <= subset.itemEnd; itemNumber++) {
    const val = responses[itemNumber];
    if (val === 0 || val === 1 || val === 2 || val === 3) {
      total += val;
    }
  }

  let activeRangeIndex = subset.ranges.findIndex(
    (range) => total >= range.min && total <= range.max
  );
  if (activeRangeIndex === -1) {
    activeRangeIndex = 0;
  }

  const activeRange = subset.ranges[activeRangeIndex];
  const average = total / subset.itemCount;
  const meetsTarget = total < subset.targetThreshold;

  return {
    subset,
    total,
    maxScore: subset.maxScore,
    itemCount: subset.itemCount,
    average,
    severityLabel: activeRange.label,
    activeRangeIndex,
    meetsTarget,
  };
}

/**
 * Deterministic fixed-code scoring strictly per the attached PDF scoring guide.
 * Returns only the three subset scores (Inattention, Hyperactivity/Impulsivity,
 * Opposition/Defiance) with no overall combined score, no diagnosis, and no AI.
 */
export function scoreRatingScale(responses: ItemResponses): SubsetScoreResult[] {
  return SUBSET_DEFINITIONS.map((subset) => calculateSubsetScore(subset, responses));
}
