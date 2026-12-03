import React from 'react';
import {
  X,
  Home,
  Users,
  GraduationCap,
  Building,
  School,
  TrendingUp,
  Megaphone,
  DollarSign,
  UserCheck,
  ExternalLink,
  BarChart3,
  Settings,
} from 'lucide-react';

import { UserProfile, SchoolInfo } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentRoute: string;
  onNavigate: (route: string) => void;
  currentUser: UserProfile;
  schoolInfo: SchoolInfo;
}

interface NavSection {
  title: string;
  items: {
    label: string;
    route: string;
    icon: React.ComponentType<{ className?: string }>;
    desc: string;
    roles: string[];
    badge?: string;
  }[];
}

export const Drawer: React.FC<Props> = ({
  isOpen,
  onClose,
  currentRoute,
  onNavigate,
  currentUser,
  schoolInfo,
}) => {
  if (!isOpen) return null;

  const sections: NavSection[] = [
    {
      title: 'Visão Geral',
      items: [
        {
          label: 'Início / Dashboard Geral',
          route: '/',
          icon: Home,
          desc: 'Resumo geral do dia e atalhos',
          roles: ['master', 'secretaria', 'comercial', 'marketing', 'professor', 'aluno', 'familia'],
        },
      ],
    },
    {
      title: 'Captação & Vendas (Admissões)',
      items: [
        {
          label: 'Área Comercial',
          route: '/comercial',
          icon: TrendingUp,
          desc: 'Funil de matrículas, CRM e follow-ups',
          roles: ['master', 'comercial'],
          badge: 'Funil & CRM',
        },
        {
          label: 'Área de Marketing',
          route: '/marketing',
          icon: Megaphone,
          desc: 'Campanhas, captação, CAC e disparos',
          roles: ['master', 'marketing'],
          badge: 'Campanhas',
        },
      ],
    },
    {
      title: 'Gestão Escolar & Docência',
      items: [
        {
          label: 'Secretaria Escolar',
          route: '/secretaria',
          icon: Users,
          desc: 'Matrículas, alunos, turmas & secretaria digital',
          roles: ['master', 'secretaria'],
          badge: 'Secretaria Digital',
        },
        {
          label: 'Pedagógico / Professores',
          route: '/professores',
          icon: GraduationCap,
          desc: 'Diário de classe, notas, chamada & ocorrências',
          roles: ['master', 'professor'],
        },
        {
          label: 'Administração & Financeiro',
          route: '/adm',
          icon: DollarSign,
          desc: 'Baixa de boletos, caixa e contratos',
          roles: ['master'],
        },
        {
          label: 'Gestão Financeira & BI',
          route: '/financeiro',
          icon: BarChart3,
          desc: 'Produtividade, Fluxo de Caixa, Metas, DRE e Balanço',
          roles: ['master'],
          badge: 'BI & Balanço',
        },
        {
          label: 'Time',
          route: '/rh',
          icon: UserCheck,
          desc: 'Cadastro de equipe, ponto eletrônico, cargos, pausas e recibos',
          roles: ['master', 'secretaria'],
          badge: 'Ponto & RH',
        },
      ],
    },

    {
      title: 'Portais dos Usuários',
      items: [
        {
          label: 'Portal do Aluno',
          route: '/aluno',
          icon: GraduationCap,
          desc: 'Boletim, frequência, biblioteca e boletos',
          roles: ['master', 'aluno', 'familia'],
        },
        {
          label: 'Portal da Família / Pais',
          route: '/familia',
          icon: UserCheck,
          desc: 'Acompanhamento dos filhos e financeiro',
          roles: ['master', 'familia'],
        },
      ],
    },
    {
      title: 'Público & Inscrições Externas',
      items: [
        {
          label: 'Portal de Pré-Matrícula Externa',
          route: '/estudante/matricula',
          icon: ExternalLink,
          desc: 'Formulário aberto para captação de alunos',
          roles: ['master', 'secretaria', 'comercial', 'marketing', 'professor', 'aluno', 'familia'],
        },
      ],
    },
    {
      title: 'Sistema & Parâmetros',
      items: [
        {
          label: 'Configurações',
          route: '/configuracoes',
          icon: Settings,
          desc: 'Módulos, permissões de usuários (RBAC) e Banco de Dados (BD)',
          roles: ['master', 'secretaria', 'comercial', 'marketing'],
          badge: 'Módulos & BD',
        },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
      />

      {/* Drawer content */}
      <div className="relative w-84 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
        {/* Header */}
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow">
              <School className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="font-bold text-base tracking-tight leading-tight">
                Sistema Escolar
              </h2>
              <p className="text-[11px] text-indigo-300">Gestão Integrada GUIE</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current User Snapshot */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center space-x-3">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-9 h-9 rounded-full object-cover border border-slate-300"
          />
          <div className="overflow-hidden">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {currentUser.name}
            </p>
            <p className="text-[11px] text-slate-500 capitalize">
              Perfil ativo: <strong className="text-indigo-600">{currentUser.role}</strong>
            </p>
          </div>
        </div>

        {/* Menu list categorized by department */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {sections.map((sec) => {
            const visibleItems = sec.items.filter((item) =>
              currentUser.role === 'master' ? true : item.roles.includes(currentUser.role)
            );
            if (visibleItems.length === 0) return null;

            return (
              <div key={sec.title} className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 block">
                  {sec.title}
                </span>

                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentRoute === item.route;
                  return (
                    <button
                      key={item.route}
                      onClick={() => {
                        onNavigate(item.route);
                        onClose();
                      }}
                      className={`w-full text-left p-2.5 rounded-xl flex items-start space-x-3 transition group ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-900 font-semibold border border-indigo-100 shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-lg shrink-0 ${
                          isActive
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="overflow-hidden flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold block leading-tight truncate">
                            {item.label}
                          </span>
                          {item.badge && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-700 font-bold ml-1 shrink-0">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 font-normal block mt-0.5 truncate">
                          {item.desc}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-semibold text-slate-700">{schoolInfo.name}</p>
          <p className="text-[11px] text-slate-400">
            {schoolInfo.city} - {schoolInfo.state} • {schoolInfo.phone}
          </p>
        </div>
      </div>
    </div>
  );
};
