import {
  AssessmentDefinition,
  ClassItem,
  GradeAssessmentScore,
  GradeRecord,
  GradingConfig,
  SchoolInfo,
} from '../types';

export const DEFAULT_GRADING_CONFIG: GradingConfig = {
  passingAverage: 7.0,
  recoveryAverage: 5.0,
  calculationMode: 'ponderada',
  assessments: [
    { id: 'av-1', name: 'Prova 1', shortName: 'P1', weight: 40, maxScore: 10 },
    { id: 'av-2', name: 'Prova 2', shortName: 'P2', weight: 40, maxScore: 10 },
    { id: 'av-3', name: 'Atividades', shortName: 'Ativ', weight: 20, maxScore: 10 },
  ],
};

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeGradingConfig(raw?: Partial<GradingConfig> | null): GradingConfig {
  const passingAverage = Number(
    clampNumber(raw?.passingAverage, 1, 10, DEFAULT_GRADING_CONFIG.passingAverage).toFixed(1)
  );
  const rawRec = clampNumber(
    raw?.recoveryAverage,
    0,
    passingAverage,
    Math.min(DEFAULT_GRADING_CONFIG.recoveryAverage, passingAverage)
  );
  const recoveryAverage = Number(Math.min(rawRec, passingAverage).toFixed(1));
  const calculationMode: 'ponderada' | 'simples' =
    raw?.calculationMode === 'simples' ? 'simples' : 'ponderada';

  const rawAssessments = Array.isArray(raw?.assessments) ? raw!.assessments : [];
  const assessments: AssessmentDefinition[] = rawAssessments
    .map((item, idx) => {
      const name = String(item?.name || '').trim() || `AV${idx + 1}`;
      const shortName = String(item?.shortName || '').trim() || name.slice(0, 8);
      const weight = clampNumber(item?.weight, 0.1, 1000, 1);
      const maxScore = clampNumber(item?.maxScore, 1, 1000, 10);
      return {
        id: String(item?.id || '').trim() || `av-${idx + 1}`,
        name,
        shortName,
        weight,
        maxScore,
      };
    })
    .filter((a) => a.name.length > 0);

  return {
    passingAverage,
    recoveryAverage,
    calculationMode,
    assessments:
      assessments.length > 0
        ? assessments
        : DEFAULT_GRADING_CONFIG.assessments.map((a) => ({ ...a })),
  };
}

export function resolveEffectiveGradingConfig(
  schoolInfo?: Partial<SchoolInfo> | null,
  classItem?: Partial<ClassItem> | null
): { config: GradingConfig; source: 'turma' | 'escola' | 'padrao' } {
  if (
    classItem?.gradingConfig &&
    Array.isArray(classItem.gradingConfig.assessments) &&
    classItem.gradingConfig.assessments.length > 0
  ) {
    return { config: sanitizeGradingConfig(classItem.gradingConfig), source: 'turma' };
  }
  if (
    schoolInfo?.gradingConfig &&
    Array.isArray(schoolInfo.gradingConfig.assessments) &&
    schoolInfo.gradingConfig.assessments.length > 0
  ) {
    return { config: sanitizeGradingConfig(schoolInfo.gradingConfig), source: 'escola' };
  }
  return { config: sanitizeGradingConfig(DEFAULT_GRADING_CONFIG), source: 'padrao' };
}

export function getAssessmentWeightSharePct(
  assessment: AssessmentDefinition,
  config: GradingConfig
): number {
  if (config.calculationMode === 'simples' || config.assessments.length === 0) {
    return config.assessments.length > 0 ? Math.round(100 / config.assessments.length) : 100;
  }
  const totalWeight = config.assessments.reduce(
    (acc, a) => acc + (Number(a.weight) > 0 ? Number(a.weight) : 0),
    0
  );
  if (totalWeight <= 0) return Math.round(100 / config.assessments.length);
  return Math.round(((Number(assessment.weight) || 0) / totalWeight) * 100);
}

export function computeFinalAverageFromScores(
  scoreEntries: Array<{
    assessmentId?: string;
    score: number;
    weight?: number;
    maxScore?: number;
  }>,
  config: GradingConfig
): { average: number; status: GradeRecord['status'] } {
  const safeCfg = sanitizeGradingConfig(config);

  if (!scoreEntries || scoreEntries.length === 0) {
    return { average: 0, status: 'Reprovado' };
  }

  // Normalize each score to 0..10 scale when maxScore differs from 10
  const normalizedList = scoreEntries.map((entry, idx) => {
    const def =
      safeCfg.assessments.find((a) => entry.assessmentId && a.id === entry.assessmentId) ||
      safeCfg.assessments[idx];
    const maxScore = Number(entry.maxScore ?? def?.maxScore ?? 10) || 10;
    const rawScore = Number(entry.score) || 0;
    const clampedScore = Math.max(0, Math.min(maxScore, rawScore));
    const normalized10 = maxScore === 10 ? clampedScore : (clampedScore / maxScore) * 10;
    const weight = Number(entry.weight ?? def?.weight ?? 1);
    return {
      normalized10,
      weight: weight > 0 ? weight : 1,
    };
  });

  let avg = 0;
  if (safeCfg.calculationMode === 'simples') {
    const sum = normalizedList.reduce((acc, item) => acc + item.normalized10, 0);
    avg = sum / normalizedList.length;
  } else {
    const totalWeight = normalizedList.reduce((acc, item) => acc + item.weight, 0);
    if (totalWeight <= 0) {
      const sum = normalizedList.reduce((acc, item) => acc + item.normalized10, 0);
      avg = sum / normalizedList.length;
    } else {
      const weightedSum = normalizedList.reduce(
        (acc, item) => acc + item.normalized10 * item.weight,
        0
      );
      avg = weightedSum / totalWeight;
    }
  }

  const average = Number(avg.toFixed(1));
  const status: GradeRecord['status'] =
    average >= safeCfg.passingAverage
      ? 'Aprovado'
      : average >= safeCfg.recoveryAverage
      ? 'Recuperação'
      : 'Reprovado';

  return { average, status };
}

export function extractInitialScoreMap(
  existingGrade: GradeRecord | undefined,
  config: GradingConfig,
  defaultValue = 8.0
): Record<string, number> {
  const map: Record<string, number> = {};
  const legacyValues = [
    existingGrade?.exam1,
    existingGrade?.exam2,
    existingGrade?.activities,
  ];

  config.assessments.forEach((def, idx) => {
    const byId = existingGrade?.assessments?.find((a) => a.assessmentId === def.id);
    const byName =
      !byId && existingGrade?.assessments
        ? existingGrade.assessments.find(
            (a) => a.name.trim().toLowerCase() === def.name.trim().toLowerCase()
          )
        : undefined;
    const matched = byId || byName;

    if (matched && Number.isFinite(Number(matched.score))) {
      map[def.id] = Number(matched.score);
    } else if (existingGrade && idx < 3 && Number.isFinite(Number(legacyValues[idx]))) {
      map[def.id] = Number(legacyValues[idx]);
    } else {
      map[def.id] = Math.min(def.maxScore || 10, defaultValue);
    }
  });

  return map;
}

export function buildGradePayloadFromScoreMap(
  scoreMap: Record<string, number>,
  config: GradingConfig
): {
  assessments: GradeAssessmentScore[];
  exam1: number;
  exam2: number;
  activities: number;
  passingAverageApplied: number;
} {
  const safeCfg = sanitizeGradingConfig(config);
  const assessments: GradeAssessmentScore[] = safeCfg.assessments.map((def) => {
    const raw = Number(scoreMap[def.id]);
    const clamped = Number.isFinite(raw)
      ? Math.max(0, Math.min(def.maxScore || 10, raw))
      : 0;
    return {
      assessmentId: def.id,
      name: def.name,
      weight: safeCfg.calculationMode === 'simples' ? 1 : def.weight,
      score: Number(clamped.toFixed(1)),
      maxScore: def.maxScore || 10,
    };
  });

  return {
    assessments,
    exam1: assessments[0]?.score ?? 0,
    exam2: assessments[1]?.score ?? 0,
    activities: assessments[2]?.score ?? 0,
    passingAverageApplied: safeCfg.passingAverage,
  };
}

export function getGradeAssessmentEntries(
  grade: GradeRecord,
  fallbackConfig?: GradingConfig
): GradeAssessmentScore[] {
  if (Array.isArray(grade.assessments) && grade.assessments.length > 0) {
    return grade.assessments;
  }
  const defs = fallbackConfig?.assessments || DEFAULT_GRADING_CONFIG.assessments;
  return [
    {
      assessmentId: defs[0]?.id || 'av-1',
      name: defs[0]?.name || 'Prova 1',
      weight: defs[0]?.weight ?? 40,
      score: Number(grade.exam1) || 0,
      maxScore: defs[0]?.maxScore ?? 10,
    },
    {
      assessmentId: defs[1]?.id || 'av-2',
      name: defs[1]?.name || 'Prova 2',
      weight: defs[1]?.weight ?? 40,
      score: Number(grade.exam2) || 0,
      maxScore: defs[1]?.maxScore ?? 10,
    },
    {
      assessmentId: defs[2]?.id || 'av-3',
      name: defs[2]?.name || 'Atividades',
      weight: defs[2]?.weight ?? 20,
      score: Number(grade.activities) || 0,
      maxScore: defs[2]?.maxScore ?? 10,
    },
  ];
}
