import { Course, CoursePackage } from '../types';

export function roundCurrency(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function roundPercent(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function formatBrl(value: number): string {
  return roundCurrency(value).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

/**
 * Given list/table price (ex: 199.90) and negotiated/campaign price (ex: 159.90),
 * computes discount percentage (ex: 20.01%) and discount amount per month (ex: 40.00).
 */
export function computeDiscountFromPrice(
  basePriceRaw: number,
  negotiatedPriceRaw: number
): {
  basePrice: number;
  negotiatedPrice: number;
  discountPercent: number;
  discountAmount: number;
} {
  const basePrice = Math.max(0, roundCurrency(basePriceRaw));
  const negotiatedPrice = Math.max(0, roundCurrency(negotiatedPriceRaw));
  if (basePrice <= 0) {
    return {
      basePrice,
      negotiatedPrice,
      discountPercent: 0,
      discountAmount: 0,
    };
  }
  const diff = roundCurrency(basePrice - negotiatedPrice);
  const discountAmount = diff > 0 ? diff : 0;
  const discountPercent =
    diff > 0 ? Math.min(100, roundPercent((discountAmount / basePrice) * 100)) : 0;

  return {
    basePrice,
    negotiatedPrice,
    discountPercent,
    discountAmount,
  };
}

/**
 * Given list/table price (ex: 199.90) and discount percent (ex: 10%),
 * computes negotiated/final price (ex: 179.91) and discount amount (ex: 19.99).
 */
export function computePriceFromDiscount(
  basePriceRaw: number,
  discountPercentRaw: number
): {
  basePrice: number;
  negotiatedPrice: number;
  discountPercent: number;
  discountAmount: number;
} {
  const basePrice = Math.max(0, roundCurrency(basePriceRaw));
  const clampedPct = Math.max(0, Math.min(100, roundPercent(discountPercentRaw)));
  if (basePrice <= 0) {
    return {
      basePrice: 0,
      negotiatedPrice: 0,
      discountPercent: clampedPct,
      discountAmount: 0,
    };
  }
  const negotiatedPrice = roundCurrency(basePrice * (1 - clampedPct / 100));
  const discountAmount = roundCurrency(basePrice - negotiatedPrice);
  return {
    basePrice,
    negotiatedPrice,
    discountPercent: clampedPct,
    discountAmount,
  };
}

export function resolvePackageSummary(
  pkg: CoursePackage,
  catalogCourses: Course[] = []
): {
  totalCourseMonths: number;
  effectiveMonths: number;
  regularMonthlySum: number;
  effectiveMonthlyFee: number;
  courseNamesLabel: string;
} {
  const items = Array.isArray(pkg.items) ? pkg.items : [];
  let totalCourseMonths = 0;
  let regularMonthlySum = 0;
  const names: string[] = [];

  for (const item of items) {
    const matched = catalogCourses.find(
      (c) =>
        c.id === item.courseId ||
        c.name.trim().toLowerCase() === (item.courseName || '').trim().toLowerCase()
    );
    const months = Math.max(1, Math.round(Number(item.durationMonths || matched?.durationMonths || 12)));
    const fee = Math.max(0, Number(item.monthlyFee ?? matched?.monthlyFee ?? 0));
    totalCourseMonths += months;
    regularMonthlySum += fee;
    names.push(item.courseName || matched?.name || 'Curso');
  }

  const effectiveMonths =
    pkg.durationMode === 'custom' && Number(pkg.customDurationMonths || 0) > 0
      ? Math.max(1, Math.min(72, Math.round(Number(pkg.customDurationMonths))))
      : Math.max(1, totalCourseMonths || 12);

  const effectiveMonthlyFee = Math.max(0, roundCurrency(Number(pkg.monthlyFee || 0)));

  return {
    totalCourseMonths: Math.max(1, totalCourseMonths),
    effectiveMonths,
    regularMonthlySum: roundCurrency(regularMonthlySum),
    effectiveMonthlyFee,
    courseNamesLabel: names.join(' + '),
  };
}
