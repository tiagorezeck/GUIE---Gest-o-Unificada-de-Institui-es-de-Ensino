import { SchoolAnnouncement } from '../types';

export type AnnouncementAudience = 'aluno' | 'aluno_responsavel' | 'pais';

const DISMISSED_POPUPS_KEY = 'guie_dismissed_announcement_popups_v1';
const SEEN_ANNOUNCEMENTS_KEY = 'guie_seen_announcements_v1';

export function isAnnouncementExpired(ann: SchoolAnnouncement, todayIso?: string): boolean {
  if (!ann.expiresAt) return false;
  const today = todayIso || new Date().toISOString().split('T')[0];
  return ann.expiresAt < today;
}

export function isAnnouncementVisibleFor(
  ann: SchoolAnnouncement,
  audience: AnnouncementAudience
): boolean {
  if (ann.active === false) return false;
  if (isAnnouncementExpired(ann)) return false;
  if (ann.target === 'todos') return true;
  if (audience === 'aluno_responsavel') return true;
  if (audience === 'aluno') return ann.target === 'alunos';
  if (audience === 'pais') return ann.target === 'pais';
  return true;
}

export function filterVisibleAnnouncements(
  announcements: SchoolAnnouncement[],
  audience: AnnouncementAudience
): SchoolAnnouncement[] {
  return [...(announcements || [])]
    .filter((a) => isAnnouncementVisibleFor(a, audience))
    .sort((a, b) => {
      // Importantes primeiro, depois mais recentes
      const pa = a.priority === 'importante' ? 0 : 1;
      const pb = b.priority === 'importante' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (b.date || '').localeCompare(a.date || '');
    });
}

export function isPopupAnnouncement(ann: SchoolAnnouncement): boolean {
  if (ann.priority !== 'importante') return false;
  return ann.showAsPopup !== false;
}

export function getAnnouncementCategoryMeta(category?: SchoolAnnouncement['category']): {
  label: string;
  badgeClass: string;
  slideGradient: string;
  accentDot: string;
} {
  switch (category) {
    case 'propaganda':
      return {
        label: 'Propaganda',
        badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
        slideGradient: 'from-purple-900 via-indigo-900 to-slate-900',
        accentDot: 'bg-purple-400',
      };
    case 'evento':
      return {
        label: 'Evento',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        slideGradient: 'from-emerald-900 via-teal-900 to-slate-900',
        accentDot: 'bg-emerald-400',
      };
    case 'aviso':
    default:
      return {
        label: 'Aviso',
        badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        slideGradient: 'from-slate-900 via-indigo-950 to-slate-900',
        accentDot: 'bg-amber-400',
      };
  }
}

export function formatShortBrDate(iso?: string): string {
  if (!iso) return '';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getSafeExternalUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}

function readIdMap(storageKey: string): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeIdMap(storageKey: string, map: Record<string, string[]>): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // ignorar falha de quota
  }
}

export function getDismissedPopupIds(userKey: string): Set<string> {
  const map = readIdMap(DISMISSED_POPUPS_KEY);
  return new Set(map[userKey] || []);
}

export function markPopupDismissed(userKey: string, announcementId: string): void {
  const map = readIdMap(DISMISSED_POPUPS_KEY);
  const current = new Set(map[userKey] || []);
  current.add(announcementId);
  map[userKey] = Array.from(current).slice(-100);
  writeIdMap(DISMISSED_POPUPS_KEY, map);
}

export function clearPopupDismissedForAnnouncement(announcementId: string): void {
  const map = readIdMap(DISMISSED_POPUPS_KEY);
  let changed = false;
  for (const key of Object.keys(map)) {
    const next = (map[key] || []).filter((id) => id !== announcementId);
    if (next.length !== (map[key] || []).length) {
      map[key] = next;
      changed = true;
    }
  }
  if (changed) writeIdMap(DISMISSED_POPUPS_KEY, map);
}

export function getSeenAnnouncementIds(userKey: string): Set<string> {
  const map = readIdMap(SEEN_ANNOUNCEMENTS_KEY);
  return new Set(map[userKey] || []);
}

export function markAnnouncementsSeen(userKey: string, ids: string[]): void {
  if (!ids.length) return;
  const map = readIdMap(SEEN_ANNOUNCEMENTS_KEY);
  const current = new Set(map[userKey] || []);
  ids.forEach((id) => current.add(id));
  map[userKey] = Array.from(current).slice(-200);
  writeIdMap(SEEN_ANNOUNCEMENTS_KEY, map);
}

/**
 * Redimensiona/comprime uma imagem enviada (PNG/JPG/WebP) para data URL leve,
 * evitando estourar o limite do localStorage.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxWidth = 1280,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
