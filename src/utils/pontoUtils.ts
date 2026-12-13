import { Colaborador, PontoPausa, PontoRecord } from '../types';

export function parseHHMMToMinutes(timeStr?: string): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const parts = timeStr.trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function formatMinutesHM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatSignedMinutesHM(signedMinutes: number): string {
  const rounded = Math.round(signedMinutes || 0);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h}h ${String(m).padStart(2, '0')}m`;
}

export function computeExpectedDailyWorkloadMinutes(colab?: Colaborador | null): number {
  if (colab?.dailyWorkloadHours !== undefined && Number.isFinite(Number(colab.dailyWorkloadHours))) {
    const val = Number(colab.dailyWorkloadHours);
    if (val >= 0) return Math.round(val * 60);
  }
  if (colab?.weeklyHours && Number.isFinite(Number(colab.weeklyHours)) && Number(colab.weeklyHours) > 0) {
    // 5 dias úteis padrão quando semanal é informada (ex: 40h -> 8h/dia, 20h -> 4h/dia)
    return Math.round((Number(colab.weeklyHours) / 5) * 60);
  }
  // Padrão pontoHM: 8h diárias (480 min)
  return 480;
}

export function extractLunchTimesFromPonto(p: Partial<PontoRecord>): {
  lunchStart?: string;
  lunchEnd?: string;
} {
  if (p.lunchStart || p.lunchEnd) {
    return { lunchStart: p.lunchStart, lunchEnd: p.lunchEnd };
  }
  const lunchPause = (p.pausas || []).find((pa) => pa.tipo === 'Almoço');
  if (!lunchPause) return {};
  return {
    lunchStart: lunchPause.startTime,
    lunchEnd: lunchPause.endTime,
  };
}

export function isUnpaidPause(pausa: PontoPausa): boolean {
  return pausa.tipo !== 'Serviço Externo';
}

export function computePauseMinutes(
  pausas?: PontoPausa[],
  lunchStart?: string,
  lunchEnd?: string
): number {
  const list = pausas || [];
  let sum = 0;
  let hasLunchInPausas = false;

  for (const pa of list) {
    if (pa.tipo === 'Almoço') hasLunchInPausas = true;
    if (!isUnpaidPause(pa)) continue;
    if (typeof pa.durationMinutes === 'number' && pa.durationMinutes > 0) {
      sum += pa.durationMinutes;
      continue;
    }
    const s = parseHHMMToMinutes(pa.startTime);
    const e = parseHHMMToMinutes(pa.endTime);
    if (s !== null && e !== null && e > s) {
      sum += e - s;
    }
  }

  if (!hasLunchInPausas && lunchStart && lunchEnd) {
    const ls = parseHHMMToMinutes(lunchStart);
    const le = parseHHMMToMinutes(lunchEnd);
    if (ls !== null && le !== null && le > ls) {
      sum += le - ls;
    }
  }

  return Math.max(0, sum);
}

export function computePontoDurations(params: {
  startTime: string;
  endTime?: string;
  pausas?: PontoPausa[];
  lunchStart?: string;
  lunchEnd?: string;
  discountMinutes?: number;
  expectedWorkloadMinutes?: number;
}): {
  grossMinutes: number;
  pauseDeductedMinutes: number;
  netDurationMinutes: number;
  overtimeMinutes: number;
} {
  const startMin = parseHHMMToMinutes(params.startTime);
  const endMin = parseHHMMToMinutes(params.endTime);

  let grossMinutes = 0;
  if (startMin !== null && endMin !== null) {
    // Suporta virada de meia-noite caso endMin < startMin (ex: turno noturno)
    grossMinutes = endMin >= startMin ? endMin - startMin : 24 * 60 - startMin + endMin;
  }

  const pauseDeductedMinutes = computePauseMinutes(
    params.pausas,
    params.lunchStart,
    params.lunchEnd
  );
  const discount = Math.max(0, Number(params.discountMinutes) || 0);
  const netDurationMinutes = Math.max(0, grossMinutes - pauseDeductedMinutes - discount);

  const expected =
    params.expectedWorkloadMinutes !== undefined ? Math.max(0, params.expectedWorkloadMinutes) : 480;
  const overtimeMinutes = endMin !== null ? netDurationMinutes - expected : 0;

  return {
    grossMinutes,
    pauseDeductedMinutes,
    netDurationMinutes,
    overtimeMinutes,
  };
}
