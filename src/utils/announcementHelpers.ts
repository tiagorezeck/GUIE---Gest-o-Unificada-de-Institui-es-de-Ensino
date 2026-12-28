import {
  AnnouncementDisplayType,
  AnnouncementSlideTemplate,
  AnnouncementTargetGroup,
  SchoolAnnouncement,
  UserProfile,
} from '../types';

export type AnnouncementAudience =
  | 'aluno'
  | 'aluno_responsavel'
  | 'pais'
  | 'professor'
  | 'colaborador'
  | 'gestao';

const DISMISSED_POPUPS_KEY = 'guie_dismissed_announcement_popups_v1';
const SEEN_ANNOUNCEMENTS_KEY = 'guie_seen_announcements_v1';
const SESSION_SEEN_KEY = 'guie_session_seen_announcements_v1';
const VIEW_HISTORY_KEY = 'guie_announcement_view_history_v1';

export const SLIDE_DISPLAY_DURATION_MS = 5000;
export const MAX_PRESENTATION_SLIDES = 5;

export interface AnnouncementViewHistoryEntry {
  announcementId: string;
  title: string;
  viewedAt: string;
  source: 'slide' | 'popup' | 'mural';
}

export function isAnnouncementActive(ann: SchoolAnnouncement): boolean {
  const raw: unknown = ann.active;
  if (raw === false) return false;
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'false') {
    return false;
  }
  return true;
}

export function isAnnouncementNotStarted(ann: SchoolAnnouncement, todayIso?: string): boolean {
  if (!ann.startsAt) return false;
  const clean = String(ann.startsAt).trim();
  if (!clean) return false;
  const today = todayIso || new Date().toISOString().split('T')[0];
  return clean > today;
}

export function isAnnouncementExpired(ann: SchoolAnnouncement, todayIso?: string): boolean {
  if (!ann.expiresAt) return false;
  const clean = String(ann.expiresAt).trim();
  if (!clean) return false;
  const today = todayIso || new Date().toISOString().split('T')[0];
  return clean < today;
}

export function isAnnouncementWithinSchedule(ann: SchoolAnnouncement, todayIso?: string): boolean {
  return !isAnnouncementNotStarted(ann, todayIso) && !isAnnouncementExpired(ann, todayIso);
}

export function shouldReShowInSession(ann: SchoolAnnouncement): boolean {
  const raw: unknown = ann.reShowInSession;
  if (raw === true) return true;
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'true') return true;
  return false;
}

export const ALL_ANNOUNCEMENT_TARGET_GROUPS: AnnouncementTargetGroup[] = [
  'pais',
  'alunos',
  'professores',
  'colaboradores',
];

export const ANNOUNCEMENT_TARGET_GROUP_LABELS: Record<AnnouncementTargetGroup, string> = {
  pais: 'Responsáveis / Pais',
  alunos: 'Alunos',
  professores: 'Professores',
  colaboradores: 'Colaboradores',
};

function normalizeSingleTargetToken(token: string): AnnouncementTargetGroup | 'todos' | 'equipe' {
  const clean = token.trim().toLowerCase();
  if (clean === 'todos' || clean === 'all') return 'todos';
  if (clean === 'alunos' || clean === 'aluno') return 'alunos';
  if (
    clean === 'pais' ||
    clean === 'responsavel' ||
    clean === 'responsaveis' ||
    clean === 'responsáveis'
  ) {
    return 'pais';
  }
  if (clean === 'professores' || clean === 'professor' || clean === 'docentes') {
    return 'professores';
  }
  if (
    clean === 'colaboradores' ||
    clean === 'colaborador' ||
    clean === 'funcionarios' ||
    clean === 'funcionários'
  ) {
    return 'colaboradores';
  }
  if (clean === 'equipe' || clean === 'time' || clean === 'staff') return 'equipe';
  return 'todos';
}

export function normalizeAnnouncementTarget(
  target?: string
): SchoolAnnouncement['target'] {
  const raw = String(target || 'todos').trim();
  if (!raw) return 'todos';
  if (raw.includes(',')) {
    const parsed = parseAnnouncementTargetGroups(raw);
    return serializeAnnouncementTargets(parsed);
  }
  return normalizeSingleTargetToken(raw);
}

export function parseAnnouncementTargetGroups(
  target?: string,
  targets?: AnnouncementTargetGroup[]
): AnnouncementTargetGroup[] | 'todos' {
  if (Array.isArray(targets) && targets.length > 0) {
    const valid = ALL_ANNOUNCEMENT_TARGET_GROUPS.filter((g) => targets.includes(g));
    if (valid.length === ALL_ANNOUNCEMENT_TARGET_GROUPS.length) return 'todos';
    if (valid.length > 0) return valid;
  }

  const raw = String(target || 'todos').trim();
  if (!raw) return 'todos';

  const tokens = raw
    .split(',')
    .map((t) => normalizeSingleTargetToken(t))
    .filter(Boolean);

  if (tokens.includes('todos')) return 'todos';

  const set = new Set<AnnouncementTargetGroup>();
  tokens.forEach((tok) => {
    if (tok === 'equipe') {
      set.add('professores');
      set.add('colaboradores');
    } else if (tok !== 'todos') {
      set.add(tok);
    }
  });

  if (set.size === 0 || set.size === ALL_ANNOUNCEMENT_TARGET_GROUPS.length) {
    return 'todos';
  }
  return ALL_ANNOUNCEMENT_TARGET_GROUPS.filter((g) => set.has(g));
}

export function serializeAnnouncementTargets(
  groups: AnnouncementTargetGroup[] | 'todos'
): string {
  if (groups === 'todos') return 'todos';
  const unique = ALL_ANNOUNCEMENT_TARGET_GROUPS.filter((g) => groups.includes(g));
  if (unique.length === 0 || unique.length === ALL_ANNOUNCEMENT_TARGET_GROUPS.length) {
    return 'todos';
  }
  if (
    unique.length === 2 &&
    unique.includes('professores') &&
    unique.includes('colaboradores')
  ) {
    return 'equipe';
  }
  return unique.join(',');
}

export function getAnnouncementTargetLabel(
  target?: string,
  targets?: AnnouncementTargetGroup[]
): string {
  const parsed = parseAnnouncementTargetGroups(target, targets);
  if (parsed === 'todos') return 'Todos';
  const shortLabels: Record<AnnouncementTargetGroup, string> = {
    pais: 'Responsáveis',
    alunos: 'Alunos',
    professores: 'Professores',
    colaboradores: 'Colaboradores',
  };
  return parsed.map((g) => shortLabels[g]).join(' + ');
}

export function getAnnouncementAudienceForRole(role?: UserProfile['role']): AnnouncementAudience {
  if (role === 'aluno') return 'aluno';
  if (role === 'familia') return 'pais';
  if (role === 'professor' || role === 'instrutor' || role === 'freelancer') return 'professor';
  if (role === 'master' || role === 'socio' || role === 'diretor') {
    return 'gestao';
  }
  return 'colaborador';
}

export function isAnnouncementVisibleFor(
  ann: SchoolAnnouncement,
  audience: AnnouncementAudience
): boolean {
  if (!isAnnouncementActive(ann)) return false;
  if (!isAnnouncementWithinSchedule(ann)) return false;
  const groups = parseAnnouncementTargetGroups(ann.target, ann.targets);
  if (groups === 'todos') return true;
  if (audience === 'gestao') return true;
  // Aluno dependente (NÃO responsável) vê EXCLUSIVAMENTE avisos marcados para 'alunos'
  if (audience === 'aluno') return groups.includes('alunos');
  // Aluno que é o próprio responsável financeiro vê avisos de 'alunos' e 'pais'
  if (audience === 'aluno_responsavel') {
    return groups.includes('alunos') || groups.includes('pais');
  }
  if (audience === 'pais') return groups.includes('pais');
  if (audience === 'professor') return groups.includes('professores');
  if (audience === 'colaborador') return groups.includes('colaboradores');
  return true;
}

export function looksLikeBillingMessage(text: string): boolean {
  return /\b(cobran[çc]a|boleto|mensalidade|pagamento|fatura|vencimento|atraso|inadimpl[êe]ncia|parcela|pix)\b/i.test(
    text || ''
  );
}

export function filterVisibleAnnouncements(
  announcements: SchoolAnnouncement[],
  audience: AnnouncementAudience
): SchoolAnnouncement[] {
  return [...(announcements || [])]
    .filter((a) => isAnnouncementVisibleFor(a, audience))
    .sort((a, b) => {
      // Importantes primeiro, depois mais recentes
      const pa = String(a.priority || '').toLowerCase() === 'importante' ? 0 : 1;
      const pb = String(b.priority || '').toLowerCase() === 'importante' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (b.date || '').localeCompare(a.date || '');
    });
}

export function getAnnouncementDisplayType(ann: SchoolAnnouncement): AnnouncementDisplayType {
  const raw = String(ann.displayType || '').trim().toLowerCase();
  if (raw === 'popup') return 'popup';
  if (raw === 'slide') return 'slide';
  // Retrocompatibilidade com registros antigos sem displayType explícito
  const isImp = String(ann.priority || '').toLowerCase() === 'importante';
  const showPop: unknown = ann.showAsPopup;
  const popEnabled =
    showPop !== false &&
    !(typeof showPop === 'string' && showPop.trim().toLowerCase() === 'false');
  return isImp && popEnabled ? 'popup' : 'slide';
}

export function isPopupAnnouncement(ann: SchoolAnnouncement): boolean {
  return getAnnouncementDisplayType(ann) === 'popup';
}

const SLIDE_TEMPLATE_ORDER: AnnouncementSlideTemplate[] = [
  'classico',
  'destaques',
  'alerta',
  'informativo',
  'cta',
];

export function resolveAnnouncementSlideTemplate(
  ann: SchoolAnnouncement,
  fallbackIndex = 0
): AnnouncementSlideTemplate {
  const explicit = ann.slideTemplate;
  if (explicit && SLIDE_TEMPLATE_ORDER.includes(explicit)) {
    return explicit;
  }
  if (String(ann.priority || '').toLowerCase() === 'importante') {
    return 'alerta';
  }
  if (ann.imageUrl) {
    return 'classico';
  }
  if (ann.ctaUrl && ann.ctaUrl.trim()) {
    return 'cta';
  }
  if (ann.category === 'evento') {
    return 'destaques';
  }
  return SLIDE_TEMPLATE_ORDER[fallbackIndex % SLIDE_TEMPLATE_ORDER.length];
}

export function getSlideTemplateLabel(template?: AnnouncementSlideTemplate): string {
  switch (template) {
    case 'classico':
      return 'Clássico com imagem';
    case 'destaques':
      return 'Destaques e ícones';
    case 'alerta':
      return 'Alerta urgente';
    case 'informativo':
      return 'Informativo';
    case 'cta':
      return 'Chamada para ação';
    default:
      return 'Automático';
  }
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

function readSessionIdMap(): Record<string, string[]> {
  try {
    const raw = window.sessionStorage.getItem(SESSION_SEEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSessionIdMap(map: Record<string, string[]>): void {
  try {
    window.sessionStorage.setItem(SESSION_SEEN_KEY, JSON.stringify(map));
  } catch {
    // ignorar falha de quota
  }
}

export function getSessionSeenAnnouncementIds(userKey: string): Set<string> {
  const map = readSessionIdMap();
  return new Set(map[userKey] || []);
}

export function markSessionAnnouncementsSeen(userKey: string, ids: string[]): void {
  if (!ids.length) return;
  const map = readSessionIdMap();
  const current = new Set(map[userKey] || []);
  ids.forEach((id) => current.add(id));
  map[userKey] = Array.from(current).slice(-200);
  writeSessionIdMap(map);
}

export function recordAnnouncementViewHistory(
  userKey: string,
  items: Pick<SchoolAnnouncement, 'id' | 'title'>[],
  source: AnnouncementViewHistoryEntry['source'] = 'slide'
): void {
  if (!items.length) return;
  try {
    const raw = localStorage.getItem(VIEW_HISTORY_KEY);
    const map: Record<string, AnnouncementViewHistoryEntry[]> = raw ? JSON.parse(raw) : {};
    const current = Array.isArray(map[userKey]) ? map[userKey] : [];
    const nowIso = new Date().toISOString();
    const added: AnnouncementViewHistoryEntry[] = items.map((item) => ({
      announcementId: item.id,
      title: item.title,
      viewedAt: nowIso,
      source,
    }));
    map[userKey] = [...added, ...current].slice(0, 200);
    localStorage.setItem(VIEW_HISTORY_KEY, JSON.stringify(map));
  } catch {
    // ignorar falha de quota
  }
}

export function getAnnouncementViewHistory(userKey: string): AnnouncementViewHistoryEntry[] {
  try {
    const raw = localStorage.getItem(VIEW_HISTORY_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw);
    return Array.isArray(map?.[userKey]) ? map[userKey] : [];
  } catch {
    return [];
  }
}

export function filterPresentationAnnouncements(
  announcements: SchoolAnnouncement[],
  audience: AnnouncementAudience,
  userKey: string,
  options?: { ignoreSessionSeen?: boolean }
): SchoolAnnouncement[] {
  const slideOnly = filterVisibleAnnouncements(announcements, audience).filter(
    (ann) => getAnnouncementDisplayType(ann) === 'slide'
  );
  if (options?.ignoreSessionSeen) {
    return slideOnly.slice(0, MAX_PRESENTATION_SLIDES);
  }
  const sessionSeen = getSessionSeenAnnouncementIds(userKey);
  return slideOnly
    .filter((ann) => shouldReShowInSession(ann) || !sessionSeen.has(ann.id))
    .slice(0, MAX_PRESENTATION_SLIDES);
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
