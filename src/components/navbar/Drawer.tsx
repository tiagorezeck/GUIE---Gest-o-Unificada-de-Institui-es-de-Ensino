import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  Users,
  GraduationCap,
  TrendingUp,
  Megaphone,
  DollarSign,
  UserCheck,
  ExternalLink,
  BarChart3,
  Settings,
  BookOpen,
  Clock,
  Fingerprint,
  ChevronRight,
  CheckSquare,
  CalendarClock,
  X,
} from 'lucide-react';
import { UserProfile, SchoolInfo, RbacConfig } from '../../types';
import { UserAvatar, ROLE_DISPLAY_LABELS, isSchoolManagerRole, STAFF_ROLES } from '../shared/UserAvatar';

interface Props {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  currentRoute: string;
  onNavigate: (route: string) => void;
  currentUser: UserProfile;
  schoolInfo: SchoolInfo;
  rbacConfig?: RbacConfig;
  pendingUsersCount?: number;
}

interface NavItem {
  id: string;
  label: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
  desc: string;
  roles: UserProfile['role'][];
  meta?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export const Drawer: React.FC<Props> = ({
  isOpen,
  onOpen,
  onClose,
  currentRoute,
  onNavigate,
  currentUser,
  schoolInfo,
  rbacConfig,
  pendingUsersCount = 0,
}) => {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });
  const [isHovered, setIsHovered] = useState(false);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => {
      setIsDesktop(mq.matches);
      if (!mq.matches) {
        setIsHovered(false);
      }
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const isExpanded = isDesktop ? isHovered || isOpen : isOpen;

  // On mobile: tapping outside the expanded menu (including top Navbar) closes it
  useEffect(() => {
    if (isDesktop || !isOpen) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-sidebar-toggle="true"]')) return;
      if (asideRef.current && !asideRef.current.contains(target)) {
        onClose();
      }
    };

    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('pointerdown', handleOutsidePointer, true);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer, true);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isDesktop, isOpen, onClose]);

  const ALL_USER_ROLES: UserProfile['role'][] = [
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
    'aluno',
    'familia',
  ];

  const sections: NavSection[] = [
    {
      title: 'Visão Geral',
      items: [
        {
          id: 'home',
          label: 'Início',
          route: '/',
          icon: Home,
          desc: 'Dashboard geral e atalhos',
          roles: ALL_USER_ROLES,
        },
      ],
    },
    {
      title: 'Captação & Vendas',
      items: [
        {
          id: 'comercial',
          label: 'Comercial',
          route: '/comercial',
          icon: TrendingUp,
          desc: 'Funil de matrículas e CRM',
          roles: ['master', 'diretor', 'comercial'],
          meta: 'CRM',
        },
        {
          id: 'marketing',
          label: 'Marketing',
          route: '/marketing',
          icon: Megaphone,
          desc: 'Campanhas, captação e CAC',
          roles: ['master', 'diretor', 'marketing'],
        },
        {
          id: 'agenda_ativa',
          label: 'Agenda Ativa',
          route: '/agenda-ativa',
          icon: CalendarClock,
          desc: 'Eventos, agendamento e links públicos',
          roles: ['master', 'diretor', 'comercial', 'marketing'],
          meta: 'Eventos',
        },
      ],
    },
    {
      title: 'Gestão Escolar',
      items: [
        {
          id: 'secretaria',
          label: 'Secretaria',
          route: '/secretaria',
          icon: Users,
          desc: 'Alunos, turmas e matrículas',
          roles: ['master', 'diretor', 'secretaria'],
        },
        {
          id: 'pedagogico',
          label: 'Pedagógico',
          route: '/professores',
          icon: BookOpen,
          desc: 'Docência, notas e chamada',
          roles: ['master', 'diretor', 'professor', 'instrutor'],
        },
        {
          id: 'adm',
          label: 'Financeiro / ADM',
          route: '/adm',
          icon: DollarSign,
          desc: 'Boletos, caixa e contratos',
          roles: ['master', 'diretor'],
        },
        {
          id: 'financeiro',
          label: 'Gestão & BI',
          route: '/financeiro',
          icon: BarChart3,
          desc: 'Fluxo de caixa, DRE e metas',
          roles: ['master', 'diretor'],
        },
        {
          id: 'ponto',
          label: 'Controle de Jornada',
          route: '/ponto',
          icon: Fingerprint,
          desc: 'Ponto geral, aulas via QR Code, escalas e apuração',
          roles: STAFF_ROLES,
          meta: 'Jornada',
        },
        {
          id: 'rh',
          label: 'GUIE RH',
          route: '/rh',
          icon: Clock,
          desc: 'Pessoas, desempenho 360°, PDI, carreira e ponto',
          roles: ['master', 'diretor', 'secretaria'],
        },
        {
          id: 'tasks',
          label: 'GUIE Tasks',
          route: '/tarefas',
          icon: CheckSquare,
          desc: 'Tarefas, projetos, times e subtarefas',
          roles: STAFF_ROLES,
          meta: 'Projetos',
        },
      ],
    },
    {
      title: 'Portais & Público',
      items: [
        {
          id: 'aluno',
          label: 'Portal do Aluno',
          route: '/aluno',
          icon: GraduationCap,
          desc: 'Boletim, materiais e boletos',
          roles: ['master', 'diretor', 'aluno', 'familia'],
        },
        {
          id: 'familia',
          label: 'Portal da Família',
          route: '/familia',
          icon: UserCheck,
          desc: 'Acompanhamento dos filhos',
          roles: ['master', 'diretor', 'familia'],
        },
        {
          id: 'externa',
          label: 'Matrícula Externa',
          route: '/estudante/matricula',
          icon: ExternalLink,
          desc: 'Formulário público de inscrição',
          roles: ALL_USER_ROLES,
        },
      ],
    },
    {
      title: 'Sistema',
      items: [
        {
          id: 'configuracoes',
          label: 'Configurações',
          route: '/configuracoes',
          icon: Settings,
          desc:
            currentUser.role === 'master'
              ? 'Dados, Drive, Sheets & Acessos'
              : 'Escola, Módulos, RBAC & Acessos',
          roles: ['master', 'diretor', 'secretaria', 'comercial', 'marketing'],
          meta: pendingUsersCount > 0 ? `${pendingUsersCount} pend.` : undefined,
        },
      ],
    },
  ];

  const isItemVisible = (item: NavItem): boolean => {
    const userRoles: UserProfile['role'][] = Array.from(
      new Set([currentUser.role, ...(currentUser.secondaryRoles || [])])
    );

    const itemToModuleKey: Record<string, string> = {
      secretaria: 'secretaria',
      comercial: 'comercial',
      marketing: 'marketing',
      agenda_ativa: 'agenda_ativa',
      pedagogico: 'professores',
      adm: 'adm',
      financeiro: 'financeiro',
      rh: 'rh',
      ponto: 'ponto',
      tasks: 'tasks',
      aluno: 'aluno',
      familia: 'familia',
    };
    const modKey = itemToModuleKey[item.id];
    if (modKey && rbacConfig?.enabledModules?.[modKey] === false) {
      return false;
    }

    // Admin (master), Sócio, and Diretor always see ALL enabled school areas in the sidebar
    if (userRoles.some((r) => isSchoolManagerRole(r))) return true;

    return userRoles.some((r) => {
      const rolePerm = modKey ? (rbacConfig?.permissions?.[r] as any)?.[modKey] : undefined;
      if (rolePerm === true) return true;
      if (rolePerm === false) return false;
      return item.roles.includes(r);
    });
  };

  const handleMouseEnter = () => {
    if (isDesktop) setIsHovered(true);
  };

  const handleMouseLeave = () => {
    if (isDesktop) {
      setIsHovered(false);
      if (isOpen) onClose();
    }
  };

  const handleRailClick = () => {
    if (!isDesktop && !isExpanded) {
      onOpen();
    }
  };

  const handleItemClick = (e: React.MouseEvent, route: string) => {
    if (!isDesktop && !isExpanded) {
      e.stopPropagation();
      onOpen();
      return;
    }
    onNavigate(route);
    setIsHovered(false);
    onClose();
  };

  return (
    <>
      {/* Mobile outside-tap backdrop */}
      {!isDesktop && isExpanded && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 top-16 z-30 bg-slate-950/45 backdrop-blur-[1px] transition-opacity duration-150 md:hidden no-print"
        />
      )}

      <aside
        ref={asideRef}
        aria-label="Menu lateral de áreas"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={() => {
          if (isDesktop) setIsHovered(true);
        }}
        onBlur={(e) => {
          if (isDesktop && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsHovered(false);
            if (isOpen) onClose();
          }
        }}
        onClick={handleRailClick}
        className={`fixed left-0 top-16 bottom-0 z-40 bg-white border-r border-slate-200 flex flex-col overflow-hidden transition-[width,box-shadow] duration-150 ease-out no-print select-none ${
          isExpanded
            ? 'w-72 shadow-2xl'
            : 'w-14 md:w-16 shadow-2xs cursor-pointer md:cursor-default'
        }`}
      >
        {/* Top User Row */}
        <div className="h-12 border-b border-slate-100 flex items-center shrink-0">
          <div className="w-14 md:w-16 shrink-0 flex items-center justify-center relative">
            <UserAvatar
              name={currentUser.name}
              role={currentUser.role}
              avatar={currentUser.avatar}
              className={`w-8 h-8 ${
                currentUser.role === 'master'
                  ? 'rounded-lg'
                  : 'rounded-lg border border-slate-200'
              }`}
            />
          </div>
          <div
            className={`flex-1 min-w-0 pr-3 flex items-center justify-between transition-opacity duration-150 ${
              isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate leading-tight">
                {currentUser.name}
              </p>
              <p className="text-[10.5px] text-slate-500 truncate leading-tight">
                {ROLE_DISPLAY_LABELS[currentUser.role] || currentUser.role}
              </p>
            </div>
            {!isDesktop ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                aria-label="Recolher menu"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
            )}
          </div>
        </div>

        {/* Areas Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden py-1.5 space-y-1.5 subtle-scrollbar">
          {sections.map((section, sectionIdx) => {
            const visibleItems = section.items.filter(isItemVisible);
            if (visibleItems.length === 0) return null;

            return (
              <div key={section.title} className="space-y-0.5">
                {/* Section Header when expanded, subtle hairline divider when collapsed */}
                {isExpanded ? (
                  <div className="px-4 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap leading-none">
                    {section.title}
                  </div>
                ) : (
                  sectionIdx > 0 && (
                    <div className="mx-3 my-1.5 border-t border-slate-100" aria-hidden="true" />
                  )
                )}

                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentRoute === item.route;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={!isExpanded ? `${item.label} — ${item.desc}` : undefined}
                      onClick={(e) => handleItemClick(e, item.route)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full flex items-center text-left transition-colors duration-100 group h-9 overflow-hidden ${
                        isActive
                          ? isExpanded
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-900'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      {/* Fixed-width icon rail cell so icons stay aligned */}
                      <div className="w-14 md:w-16 shrink-0 flex items-center justify-center relative">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                            isActive
                              ? isExpanded
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-900 text-white shadow-xs'
                              : 'text-slate-500 group-hover:text-slate-900'
                          }`}
                        >
                          <Icon className="w-[17px] h-[17px]" />
                        </div>
                        {!isExpanded && item.id === 'configuracoes' && pendingUsersCount > 0 && (
                          <span className="absolute top-0.5 right-2.5 text-[9px] font-mono tabular-nums font-bold text-amber-700 bg-amber-100 px-1 rounded">
                            {pendingUsersCount}
                          </span>
                        )}
                      </div>

                      {/* Expanded Label & Zero-Shift Hover Description */}
                      <div
                        className={`relative flex-1 min-w-0 h-full pr-3 flex items-center transition-opacity duration-150 ${
                          isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
                        }`}
                      >
                        <div
                          className={`w-full flex items-center justify-between gap-2 transition-transform duration-150 ease-out ${
                            isExpanded
                              ? 'group-hover:-translate-y-[6.5px] group-focus-visible:-translate-y-[6.5px]'
                              : ''
                          }`}
                        >
                          <span
                            className={`text-xs font-semibold truncate whitespace-nowrap leading-[14px] ${
                              isActive ? 'text-white' : 'text-slate-800'
                            }`}
                          >
                            {item.label}
                          </span>
                          {item.meta && (
                            <span
                              className={`text-[10px] font-mono tabular-nums font-semibold shrink-0 ${
                                isActive ? 'text-indigo-300' : 'text-amber-700'
                              }`}
                            >
                              {item.meta}
                            </span>
                          )}
                        </div>
                        {isExpanded && (
                          <span
                            className={`absolute left-0 right-3 bottom-[3px] text-[10px] leading-[12px] truncate opacity-0 pointer-events-none group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 ${
                              isActive ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {item.desc}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Bottom School Footer */}
        <div className="border-t border-slate-100 h-11 flex items-center shrink-0 bg-slate-50/70">
          <div className="w-14 md:w-16 shrink-0 flex items-center justify-center">
            <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
              {schoolInfo.state || 'BR'}
            </span>
          </div>
          <div
            className={`flex-1 min-w-0 pr-3 transition-opacity duration-150 ${
              isExpanded ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <p className="text-[11px] font-semibold text-slate-700 truncate leading-tight">
              {schoolInfo.name}
            </p>
            <p className="text-[10px] text-slate-400 truncate leading-tight">
              {schoolInfo.city} - {schoolInfo.state}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};
