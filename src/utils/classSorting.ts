import { ClassItem } from '../types';

export const WEEKDAY_CANONICAL_NAMES = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
] as const;

export const WEEKDAY_SHORT_NAMES = [
  'Seg',
  'Ter',
  'Qua',
  'Qui',
  'Sex',
  'Sáb',
  'Dom',
] as const;

export const WEEKDAY_FULL_LABELS = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
] as const;

function stripAccentsLower(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getWeekdayIndex(raw: string): number {
  const norm = stripAccentsLower(raw);
  if (!norm) return 99;
  if (norm === 'seg' || norm.startsWith('segunda') || norm === '2a' || norm === '2ª') return 0;
  if (norm === 'ter' || norm.startsWith('terca') || norm === '3a' || norm === '3ª') return 1;
  if (norm === 'qua' || norm.startsWith('quarta') || norm === '4a' || norm === '4ª') return 2;
  if (norm === 'qui' || norm.startsWith('quinta') || norm === '5a' || norm === '5ª') return 3;
  if (norm === 'sex' || norm.startsWith('sexta') || norm === '6a' || norm === '6ª') return 4;
  if (norm === 'sab' || norm.startsWith('sabado')) return 5;
  if (norm === 'dom' || norm.startsWith('domingo')) return 6;
  return 99;
}

function extractIndicesFromText(text: string): number[] {
  const norm = stripAccentsLower(text);
  if (!norm) return [];
  const found: number[] = [];
  const tokenRegex = /(?:^|[^a-z0-9])(seg(?:unda(?:-feira)?)?|ter(?:ca(?:-feira)?)?|qua(?:rta(?:-feira)?)?|qui(?:nta(?:-feira)?)?|sex(?:ta(?:-feira)?)?|sab(?:ado)?|dom(?:ingo)?)(?=$|[^a-z0-9])/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(norm)) !== null) {
    const idx = getWeekdayIndex(match[1]);
    if (idx !== 99 && !found.includes(idx)) {
      found.push(idx);
    }
  }
  return found;
}

export function extractClassWeekdayIndices(
  cls: Pick<ClassItem, 'scheduleDays' | 'name' | 'scheduleTime'>
): number[] {
  const indices = new Set<number>();
  const days = Array.isArray(cls.scheduleDays) ? cls.scheduleDays : [];
  for (const entry of days) {
    const direct = getWeekdayIndex(entry);
    if (direct !== 99) {
      indices.add(direct);
    } else {
      for (const idx of extractIndicesFromText(entry)) {
        indices.add(idx);
      }
    }
  }

  if (indices.size === 0) {
    for (const idx of extractIndicesFromText(`${cls.name || ''} ${cls.scheduleTime || ''}`)) {
      indices.add(idx);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export function getPrimaryWeekdayIndex(
  cls: Pick<ClassItem, 'scheduleDays' | 'name' | 'scheduleTime'>
): number {
  const indices = extractClassWeekdayIndices(cls);
  return indices.length > 0 ? indices[0] : 99;
}

export function sortScheduleDays(days: string[]): string[] {
  if (!Array.isArray(days)) return [];
  const indexed = days
    .map((raw, originalOrder) => {
      const clean = String(raw || '').trim();
      const idx = getWeekdayIndex(clean);
      const canonical = idx >= 0 && idx <= 6 ? WEEKDAY_CANONICAL_NAMES[idx] : clean;
      return { clean, canonical, idx, originalOrder };
    })
    .filter((item) => Boolean(item.clean));

  indexed.sort((a, b) => {
    if (a.idx !== b.idx) return a.idx - b.idx;
    return a.originalOrder - b.originalOrder;
  });

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of indexed) {
    const key = item.idx <= 6 ? `day-${item.idx}` : `other-${item.clean.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item.idx <= 6 ? item.canonical : item.clean);
    }
  }
  return result;
}

export function formatShortScheduleDays(
  cls: Pick<ClassItem, 'scheduleDays' | 'name' | 'scheduleTime'>,
  separator = ', '
): string {
  const indices = extractClassWeekdayIndices(cls);
  if (indices.length > 0) {
    return indices.map((idx) => WEEKDAY_SHORT_NAMES[idx]).join(separator);
  }
  const raw = Array.isArray(cls.scheduleDays) ? cls.scheduleDays.filter(Boolean) : [];
  return raw.join(separator);
}

export function extractStartMinutes(scheduleTime?: string): number {
  const raw = String(scheduleTime || '').trim();
  if (!raw) return 9999;
  const match = raw.match(/(\d{1,2})\s*[:hH]\s*(\d{2})?/);
  if (!match) return 9999;
  const hours = Number(match[1]);
  const mins = Number(match[2] || 0);
  if (!Number.isFinite(hours) || hours > 23) return 9999;
  return hours * 60 + (Number.isFinite(mins) && mins < 60 ? mins : 0);
}

export function compareClassesByWeekday(a: ClassItem, b: ClassItem): number {
  const aDays = extractClassWeekdayIndices(a);
  const bDays = extractClassWeekdayIndices(b);

  const aPrimary = aDays[0] ?? 99;
  const bPrimary = bDays[0] ?? 99;
  if (aPrimary !== bPrimary) return aPrimary - bPrimary;

  const aMinutes = extractStartMinutes(a.scheduleTime);
  const bMinutes = extractStartMinutes(b.scheduleTime);
  if (aMinutes !== bMinutes) return aMinutes - bMinutes;

  const maxLen = Math.max(aDays.length, bDays.length);
  for (let i = 1; i < maxLen; i++) {
    const aNext = aDays[i] ?? 99;
    const bNext = bDays[i] ?? 99;
    if (aNext !== bNext) return aNext - bNext;
  }

  return (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' });
}

export function sortClassesByWeekday<T extends ClassItem>(classes: T[]): T[] {
  return [...(classes || [])].sort(compareClassesByWeekday);
}

export function parseRoomList(roomStr?: string, roomsArr?: string[]): string[] {
  const source =
    Array.isArray(roomsArr) && roomsArr.length > 0
      ? roomsArr
      : String(roomStr || '').split(/\s*[+,]\s*/);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of source) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

export function formatRoomList(roomsArr?: string[], fallbackRoom?: string): string {
  const list = parseRoomList(fallbackRoom, roomsArr);
  return list.join(' + ');
}
