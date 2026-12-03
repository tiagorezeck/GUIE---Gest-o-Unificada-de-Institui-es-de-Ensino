import React from 'react';
import {
  Users,
  Building,
  GraduationCap,
  TrendingUp,
  Megaphone,
  DollarSign,
  UserCheck,
  Home,
  Settings,
} from 'lucide-react';
import { UserProfile } from '../../types';

interface Props {
  currentRoute: string;
  onNavigate: (route: string) => void;
  currentUser: UserProfile;
}

export const AreaHeaderBar: React.FC<Props> = ({
  currentRoute,
  onNavigate,
  currentUser,
}) => {
  const areas = [
    {
      id: 'secretaria',
      label: 'Secretaria',
      route: '/secretaria',
      icon: Users,
      badge: 'Alunos & Matrículas',
      roles: ['master', 'secretaria'],
      accentColor: 'border-emerald-500 text-emerald-600',
    },
    {
      id: 'comercial',
      label: 'Comercial',
      route: '/comercial',
      icon: TrendingUp,
      badge: 'Funil & CRM',
      roles: ['master', 'comercial'],
      accentColor: 'border-indigo-500 text-indigo-600',
    },
    {
      id: 'marketing',
      label: 'Marketing',
      route: '/marketing',
      icon: Megaphone,
      badge: 'Campanhas & CAC',
      roles: ['master', 'marketing'],
      accentColor: 'border-purple-500 text-purple-600',
    },
    {
      id: 'pedagogico',
      label: 'Pedagógico',
      route: '/professores',
      icon: GraduationCap,
      badge: 'Docência & Notas',
      roles: ['master', 'professor'],
      accentColor: 'border-amber-500 text-amber-600',
    },
    {
      id: 'adm',
      label: 'Financeiro / ADM',
      route: '/adm',
      icon: DollarSign,
      badge: 'Boletos & Caixa',
      roles: ['master'],
      accentColor: 'border-rose-500 text-rose-600',
    },
    {
      id: 'rh',
      label: 'Time',
      route: '/rh',
      icon: UserCheck,
      badge: 'Ponto & Colaboradores',
      roles: ['master', 'secretaria'],
      accentColor: 'border-cyan-500 text-cyan-600',
    },
    {
      id: 'aluno',
      label: 'Portal do Aluno',
      route: '/aluno',
      icon: UserCheck,
      badge: 'Boletim & Boletos',
      roles: ['master', 'aluno', 'familia'],
      accentColor: 'border-blue-500 text-blue-600',
    },
    {
      id: 'familia',
      label: 'Portal da Família',
      route: '/familia',
      icon: Home,
      badge: 'Acompanhamento',
      roles: ['master', 'familia'],
      accentColor: 'border-fuchsia-500 text-fuchsia-600',
    },
    {
      id: 'configuracoes',
      label: 'Configurações',
      route: '/configuracoes',
      icon: Settings,
      badge: 'Dados & Acessos',
      roles: ['master', 'secretaria', 'comercial', 'marketing'],
      accentColor: 'border-slate-500 text-slate-600',
    },
  ];

  // If user is specific role, filter to allowed roles; if master, can view all
  const visibleAreas = currentUser.role === 'master'
    ? areas
    : areas.filter((a) => a.roles.includes(currentUser.role));

  return (
    <div className="bg-white border-b border-slate-200 sticky top-16 z-30 shadow-xs overflow-x-auto no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center space-x-1 sm:space-x-2 py-2 min-w-max">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pr-2 hidden sm:inline-block">
            Áreas:
          </span>

          {visibleAreas.map((area) => {
            const Icon = area.icon;
            const isActive = currentRoute === area.route;
            return (
              <button
                key={area.id}
                onClick={() => onNavigate(area.route)}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-indigo-400' : 'text-slate-500'}`} />
                <span>{area.label}</span>
                <span
                  className={`text-[9px] px-1.5 py-0.2 rounded font-normal ${
                    isActive
                      ? 'bg-slate-800 text-indigo-300'
                      : 'bg-slate-200/60 text-slate-500'
                  }`}
                >
                  {area.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
