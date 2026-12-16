import { UserProfile } from '../types';
import { getEffectiveDriveUrl } from '../services/driveDatabase';

export type PortalAppKey =
  | 'sistema'
  | 'ponto'
  | 'aluno'
  | 'familia'
  | 'professor'
  | 'comercial'
  | 'marketing'
  | 'financeiro';

export interface PortalAppMeta {
  key: PortalAppKey;
  title: string;
  shortName: string; // max 12 chars for PWA standard
  route: string;
  description: string;
  themeColor: string;
  accentClass: string;
  badgeText: string;
  allowedRoles: UserProfile['role'][];
}

export const PORTAL_APPS: PortalAppMeta[] = [
  {
    key: 'ponto',
    title: 'Controle de Jornada & Ponto (GUIE)',
    shortName: 'Ponto GUIE',
    route: '/ponto',
    description: 'Ponto geral por função, ponto pedagógico via QR Code de sala, escalas, dispositivos, apuração e auditoria.',
    themeColor: '#0f172a',
    accentClass: 'bg-emerald-600 text-white',
    badgeText: 'Jornada & Ponto',
    allowedRoles: [
      'master',
      'socio',
      'diretor',
      'secretaria',
      'comercial',
      'marketing',
      'professor',
      'instrutor',
      'limpeza',
      'freelancer',
    ],
  },
  {
    key: 'aluno',
    title: 'Portal do Aluno',
    shortName: 'Portal Aluno',
    route: '/aluno',
    description: 'Boletim, apostilas e exercícios do Drive, presença e boletos.',
    themeColor: '#1e1b4b',
    accentClass: 'bg-indigo-600 text-white',
    badgeText: 'Estudante',
    allowedRoles: ['master', 'aluno', 'familia'],
  },
  {
    key: 'familia',
    title: 'Portal do Responsável',
    shortName: 'Responsável',
    route: '/familia',
    description: 'Acompanhamento dos filhos, frequência, boletos e contratos.',
    themeColor: '#064e3b',
    accentClass: 'bg-teal-600 text-white',
    badgeText: 'Família',
    allowedRoles: ['master', 'familia'],
  },
  {
    key: 'professor',
    title: 'Portal do Professor (Pedagógico)',
    shortName: 'Professor',
    route: '/professores',
    description: 'Diário de classe, turmas, notas, chamada, materiais e ponto.',
    themeColor: '#78350f',
    accentClass: 'bg-amber-600 text-white',
    badgeText: 'Pedagógico',
    allowedRoles: ['master', 'professor'],
  },
  {
    key: 'comercial',
    title: 'Portal Comercial (CRM)',
    shortName: 'Comercial',
    route: '/comercial',
    description: 'Funil Kanban de matrículas, leads, SLA e conversões.',
    themeColor: '#1e3a8a',
    accentClass: 'bg-blue-600 text-white',
    badgeText: 'CRM & Vendas',
    allowedRoles: ['master', 'comercial'],
  },
  {
    key: 'marketing',
    title: 'Portal MKT (Campanhas)',
    shortName: 'Marketing',
    route: '/marketing',
    description: 'Campanhas, CPL/CAC, links rastreáveis e disparos.',
    themeColor: '#581c87',
    accentClass: 'bg-purple-600 text-white',
    badgeText: 'Marketing',
    allowedRoles: ['master', 'marketing'],
  },
  {
    key: 'financeiro',
    title: 'Portal Financeiro',
    shortName: 'Financeiro',
    route: '/adm',
    description: 'Boletos, caixa, fluxo financeiro, DRE e contratos.',
    themeColor: '#065f46',
    accentClass: 'bg-emerald-700 text-white',
    badgeText: 'Financeiro',
    allowedRoles: ['master'],
  },
  {
    key: 'sistema',
    title: 'Sistema Completo (Administração)',
    shortName: 'GUIE App',
    route: '/',
    description: 'Acesso completo integrado a todos os módulos da escola.',
    themeColor: '#0f172a',
    accentClass: 'bg-slate-900 text-white',
    badgeText: 'Completo',
    allowedRoles: ['master', 'secretaria', 'comercial', 'marketing', 'professor', 'aluno', 'familia'],
  },
];

export function getPortalAppMeta(key?: string | null): PortalAppMeta {
  const found = PORTAL_APPS.find((p) => p.key === key);
  return found || PORTAL_APPS[PORTAL_APPS.length - 1];
}

export function resolvePortalAppFromLocation(): PortalAppKey {
  if (typeof window === 'undefined') return 'sistema';
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('app') as PortalAppKey | null;
  if (fromQuery && PORTAL_APPS.some((p) => p.key === fromQuery)) {
    return fromQuery;
  }
  const path = window.location.pathname;
  if (path === '/ponto') return 'ponto';
  if (path === '/aluno') return 'aluno';
  if (path === '/familia') return 'familia';
  if (path === '/professores') return 'professor';
  if (path === '/comercial') return 'comercial';
  if (path === '/marketing') return 'marketing';
  if (path === '/adm' || path === '/financeiro') return 'financeiro';
  return 'sistema';
}

export function buildPortalInstallUrl(
  appKey: PortalAppKey,
  options?: { includeGas?: boolean }
): string {
  const meta = getPortalAppMeta(appKey);
  if (typeof window === 'undefined') return `${meta.route}?app=${meta.key}`;
  const url = new URL(window.location.origin);
  url.pathname = meta.route;
  if (meta.key !== 'sistema') {
    url.searchParams.set('app', meta.key);
  }
  if (options?.includeGas) {
    const gas = getEffectiveDriveUrl();
    if (gas) url.searchParams.set('gas', gas);
  }
  return url.toString();
}

export function applyDynamicPortalManifest(appKey: PortalAppKey, schoolName?: string): void {
  if (typeof document === 'undefined') return;
  const meta = getPortalAppMeta(appKey);

  const manifestHref =
    appKey === 'sistema'
      ? '/manifest.webmanifest'
      : `/api/manifest?app=${encodeURIComponent(appKey)}${
          schoolName ? `&school=${encodeURIComponent(schoolName)}` : ''
        }`;

  let link = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'manifest';
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== manifestHref) {
    link.setAttribute('href', manifestHref);
  }

  const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) {
    appleTitle.setAttribute('content', meta.shortName);
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', meta.themeColor);
  }
}
