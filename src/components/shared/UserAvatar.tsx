import React, { useState } from 'react';
import { UserProfile } from '../../types';

export const SYSTEM_LOGO_URL = '/guie-g.png';

const LEGACY_PLACEHOLDER_AVATARS = new Set([
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=100&h=100&fit=crop&crop=faces',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=100&h=100&fit=crop&crop=faces',
]);

export const ROLE_DISPLAY_LABELS: Record<UserProfile['role'], string> = {
  master: 'Admin do Sistema',
  socio: 'Sócio(a)',
  diretor: 'Diretor(a)',
  secretaria: 'Secretaria Escolar',
  comercial: 'Comercial / CRM',
  marketing: 'Marketing',
  professor: 'Professor(a)',
  instrutor: 'Instrutor(a)',
  limpeza: 'Limpeza / Serviços Gerais',
  freelancer: 'Freelancer',
  aluno: 'Aluno(a)',
  familia: 'Família / Responsável',
};

export const STAFF_ROLES: UserProfile['role'][] = [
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
];

export function isSchoolManagerRole(role?: UserProfile['role'] | string | null): boolean {
  return role === 'master' || role === 'socio' || role === 'diretor';
}

export function isValidCustomAvatarUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || LEGACY_PLACEHOLDER_AVATARS.has(trimmed)) return false;
  if (trimmed === SYSTEM_LOGO_URL || trimmed === '/icon.svg') return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  return false;
}

function getInitials(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const ROLE_INITIALS_BG: Record<UserProfile['role'], string> = {
  master: 'bg-slate-900 text-indigo-200',
  socio: 'bg-violet-700 text-white',
  diretor: 'bg-indigo-600 text-white',
  secretaria: 'bg-emerald-600 text-white',
  comercial: 'bg-sky-600 text-white',
  marketing: 'bg-purple-600 text-white',
  professor: 'bg-amber-600 text-white',
  instrutor: 'bg-orange-600 text-white',
  limpeza: 'bg-teal-600 text-white',
  freelancer: 'bg-cyan-600 text-white',
  aluno: 'bg-blue-600 text-white',
  familia: 'bg-fuchsia-600 text-white',
};

interface UserAvatarProps {
  name: string;
  role: UserProfile['role'];
  avatar?: string | null;
  className?: string;
  textClassName?: string;
  title?: string;
}

/**
 * Renders the system logo (/icon.svg) whenever the user is the System Admin (master),
 * and the user's real personal photo (or crisp initials fallback) for Diretor and all other roles.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  role,
  avatar,
  className = 'w-8 h-8 rounded-lg',
  textClassName = 'text-[11px]',
  title,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (role === 'master') {
    return (
      <img
        src={SYSTEM_LOGO_URL}
        alt="Logo do Sistema GUIE"
        title={title || `${name} • Admin do Sistema`}
        className={`${className} object-contain p-0.5 bg-transparent`}
      />
    );
  }

  const hasPhoto = !imgFailed && isValidCustomAvatarUrl(avatar);
  if (hasPhoto && avatar) {
    return (
      <img
        src={avatar}
        alt={name}
        title={title || name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} object-cover`}
      />
    );
  }

  const bgCls = ROLE_INITIALS_BG[role] || 'bg-slate-600 text-white';
  return (
    <div
      title={title || name}
      aria-label={name}
      className={`${className} ${bgCls} flex items-center justify-center font-bold select-none shrink-0 ${textClassName}`}
    >
      {getInitials(name)}
    </div>
  );
};
