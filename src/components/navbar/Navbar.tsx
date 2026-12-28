import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  Bell,
  User,
  Shield,
  GraduationCap,
  Briefcase,
  ChevronDown,
  RefreshCw,
  ExternalLink,
  Check,
  Trash2,
  Maximize,
  Minimize,
  LogOut,
  UserCheck,
  Clock,
  Sparkles,
  CalendarClock,
} from 'lucide-react';
import { toast } from 'sonner';
import { UserProfile, NotificationItem, SchoolInfo } from '../../types';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import {
  applyAppUpdate,
  checkForAppUpdate,
  usePwaUpdate,
} from '../../utils/pwaUpdate';
import {
  UserAvatar,
  ROLE_DISPLAY_LABELS,
  STAFF_ROLES,
  isSchoolManagerRole,
} from '../shared/UserAvatar';

const ROLE_PREVIEW_OPTIONS: Array<{ role: UserProfile['role']; label: string }> = [
  { role: 'master', label: 'Admin do Sistema (Total)' },
  { role: 'socio', label: 'Sócio(a) (Escola Completa • Sem Ponto)' },
  { role: 'diretor', label: 'Diretor(a) (Escola Completa)' },
  { role: 'secretaria', label: 'Secretaria Escolar' },
  { role: 'comercial', label: 'Comercial / CRM' },
  { role: 'marketing', label: 'Marketing' },
  { role: 'professor', label: 'Portal do Professor' },
  { role: 'instrutor', label: 'Instrutor(a)' },
  { role: 'limpeza', label: 'Limpeza / Serviços Gerais' },
  { role: 'freelancer', label: 'Freelancer' },
  { role: 'aluno', label: 'Portal do Aluno' },
  { role: 'familia', label: 'Portal da Família' },
];

interface Props {
  currentUser: UserProfile;
  sessionRole: UserProfile['role'];
  pendingUsersCount?: number;
  notifications: NotificationItem[];
  onOpenDrawer: () => void;
  onSwitchUser: (user: UserProfile) => void;
  onResetData: () => void;
  onLogout: () => void;
  onOpenAccessManagement?: () => void;
  onOpenInstallModal?: () => void;
  onMarkNotificationRead: (id: string) => void;
  onClearNotifications: () => void;
  onNavigate: (route: string) => void;
  onOpenAiAgent?: () => void;
  diagnosticsCount?: number;
  agendaAtivaEnabled?: boolean;
  canAccessAgendaAtiva?: boolean;
  schoolInfo?: SchoolInfo;
}

export const Navbar: React.FC<Props> = ({
  currentUser,
  sessionRole,
  pendingUsersCount = 0,
  notifications,
  onOpenDrawer,
  onSwitchUser,
  onResetData,
  onLogout,
  onOpenAccessManagement,
  onOpenInstallModal,
  onMarkNotificationRead,
  onClearNotifications,
  onNavigate,
  onOpenAiAgent,
  diagnosticsCount = 0,
  agendaAtivaEnabled = true,
  canAccessAgendaAtiva = false,
  schoolInfo,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [schoolInfo?.logoUrl]);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setShowNotifications(false);
      }

      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setShowUserMenu(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifications(false);
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside, true);
    document.addEventListener('touchstart', handleClickOutside, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside, true);
      document.removeEventListener('touchstart', handleClickOutside, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch (e) {
      console.warn('Fullscreen not allowed or supported', e);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const roleLabelMap: Record<UserProfile['role'], string> = ROLE_DISPLAY_LABELS;

  const roleBadgeColor: Record<UserProfile['role'], string> = {
    master: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    socio: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
    diretor: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    secretaria: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    comercial: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    marketing: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    professor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    instrutor: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    limpeza: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    freelancer: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    aluno: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    familia: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
  };

  const pwaUpdate = usePwaUpdate();

  const handleManualPwaUpdateCheck = async () => {
    const status = await checkForAppUpdate({ force: true });
    if (status === 'offline') {
      toast.warning('Sem conexão com a internet para buscar atualizações.');
      return;
    }
    if (status === 'update-found') {
      toast.info('Nova versão encontrada! Atualizando aplicativo...');
      await applyAppUpdate();
      return;
    }
    toast.success('O aplicativo já está na versão mais recente.');
  };

  const canManage = isSchoolManagerRole(sessionRole);
  const previewOptions =
    sessionRole === 'master'
      ? ROLE_PREVIEW_OPTIONS
      : ROLE_PREVIEW_OPTIONS.filter((opt) => opt.role !== 'master');

  return (
    <header className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 text-white shadow-md">
      <div className="w-full px-2.5 sm:px-4">
        <div className="flex items-center justify-between h-16">
          {/* Left: Hamburger & Brand */}
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              data-sidebar-toggle="true"
              onClick={onOpenDrawer}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none transition"
              title="Abrir / Recolher Menu Lateral"
              aria-label="Abrir / Recolher Menu Lateral"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div
              onClick={() => onNavigate('/')}
              className="flex items-center space-x-2.5 cursor-pointer group min-w-0"
            >
              {schoolInfo?.logoUrl && !logoError ? (
                <div className="w-9 h-9 rounded-lg bg-white p-0.5 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform shrink-0 overflow-hidden">
                  <img
                    src={schoolInfo.logoUrl}
                    alt={schoolInfo.name || 'Logo da Escola'}
                    onError={() => setLogoError(true)}
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <img
                  src="/guie-g.png"
                  alt="GUIE"
                  className="w-9 h-9 object-contain group-hover:scale-105 transition-transform shrink-0"
                />
              )}
              <div className="min-w-0">
                <span className="font-bold text-base sm:text-lg tracking-tight text-white block leading-tight truncate max-w-[160px] sm:max-w-[260px]">
                  {schoolInfo?.name?.trim() || 'Sistema Escolar'}
                </span>
                <span className="text-[11px] text-indigo-400 font-medium block leading-tight">
                  GUIE • Gestão Escolar
                </span>
              </div>
            </div>
          </div>

          {/* Right: Quick Links, Notifications, Profile */}
          <div className="flex items-center space-x-2 sm:space-x-4">
            {/* PWA Install CTA */}
            <PWAInstallButton onOpenGuide={onOpenInstallModal} />

            {/* Portal do Ponto Eletrônico (Notebook & Mobile shortcut + standalone tab) */}
            {STAFF_ROLES.includes(currentUser.role) && (
              <div className="flex items-center bg-emerald-950/70 border border-emerald-700/40 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => onNavigate('/ponto')}
                  className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:text-white hover:bg-emerald-900/60 transition"
                  title="Abrir Portal do Time (Ponto Eletrônico)"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ponto</span>
                </button>
                <a
                  href="/ponto?app=ponto"
                  target="_blank"
                  rel="noreferrer"
                  className="px-2 py-1.5 text-emerald-400 hover:text-white hover:bg-emerald-900/60 border-l border-emerald-800/60 transition"
                  title="Abrir App do Ponto em janela separada"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {/* Global AI Agent Trigger (Staff only) */}
            {STAFF_ROLES.includes(currentUser.role) && onOpenAiAgent && (
              <button
                type="button"
                onClick={onOpenAiAgent}
                className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition whitespace-nowrap shrink-0"
                title="Abrir Agente de IA GUIE"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">IA GUIE</span>
                {diagnosticsCount > 0 && (
                  <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.2 bg-indigo-900/70 text-indigo-100 rounded">
                    {diagnosticsCount}
                  </span>
                )}
              </button>
            )}

            {/* Direct Launch Button: Agenda Ativa */}
            {agendaAtivaEnabled && canAccessAgendaAtiva && (
              <button
                type="button"
                onClick={() => onNavigate('/agenda-ativa')}
                className="flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:text-white bg-indigo-950/80 hover:bg-indigo-800/80 border border-indigo-600/50 rounded-lg transition whitespace-nowrap shrink-0"
                title="Abrir Módulo Agenda Ativa (Eventos, Agendamento e CRM)"
              >
                <CalendarClock className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden md:inline">Agenda Ativa</span>
              </button>
            )}

            {/* Direct Link to External Enrollment */}
            <button
              onClick={() => onNavigate('/estudante/matricula')}
              className="hidden md:flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:text-white bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-700/40 rounded-lg transition whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Matrícula Externa</span>
            </button>

            {/* Expand / Collapse Screen (Icon Only) */}
            <button
              onClick={toggleFullscreen}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
              title={isFullscreen ? 'Recolher tela inteira' : 'Expandir tela inteira'}
              aria-label={isFullscreen ? 'Recolher tela inteira' : 'Expandir tela inteira'}
            >
              {isFullscreen ? (
                <Minimize className="w-5 h-5 text-indigo-400" />
              ) : (
                <Maximize className="w-5 h-5" />
              )}
            </button>

            {/* Notifications Popover */}
            <div ref={notificationsRef} className="relative">
              <button
                onClick={() => {
                  setShowNotifications((prev) => !prev);
                  setShowUserMenu(false);
                }}
                className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
                title="Notificações"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold font-mono tabular-nums text-white shadow">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="p-3 bg-slate-900 text-white flex items-center justify-between text-xs">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-indigo-400" />
                      Notificações ({unreadCount} novas)
                    </span>
                    {notifications.length > 0 && (
                      <button
                        onClick={onClearNotifications}
                        className="text-slate-400 hover:text-rose-400 flex items-center gap-1 text-[11px]"
                      >
                        <Trash2 className="w-3 h-3" /> Limpar
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto subtle-scrollbar divide-y divide-slate-100 text-xs">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-slate-400">
                        Nenhuma notificação no momento.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => {
                            onMarkNotificationRead(n.id);
                            if (n.link) onNavigate(n.link);
                            setShowNotifications(false);
                          }}
                          className={`p-3.5 hover:bg-slate-50 cursor-pointer transition ${
                            !n.read ? 'bg-indigo-50/50' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-semibold text-slate-900 leading-tight">
                              {n.title}
                            </h4>
                            <span className="text-[10px] text-slate-400 whitespace-nowrap">
                              {n.timestamp}
                            </span>
                          </div>
                          <p className="text-slate-600 mt-1 text-[11px] leading-relaxed">
                            {n.message}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={userMenuRef} className="relative">
              <button
                onClick={() => {
                  setShowUserMenu((prev) => !prev);
                  setShowNotifications(false);
                }}
                className="flex items-center space-x-2.5 p-1.5 rounded-lg hover:bg-slate-800 transition"
              >
                <UserAvatar
                  name={currentUser.name}
                  role={currentUser.role}
                  avatar={currentUser.avatar}
                  className={`w-8 h-8 ${
                    currentUser.role === 'master'
                      ? 'rounded-lg'
                      : 'rounded-full border border-indigo-400'
                  }`}
                />
                <div className="hidden lg:block text-left">
                  <span className="block text-xs font-semibold text-white leading-tight">
                    {currentUser.name}
                  </span>
                  <span
                    className={`inline-block text-[10px] px-1.5 py-0.2 rounded border ${
                      roleBadgeColor[currentUser.role]
                    }`}
                  >
                    {roleLabelMap[currentUser.role]}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-72 bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="p-4 bg-slate-900 text-white flex items-center gap-3">
                    <UserAvatar
                      name={currentUser.name}
                      role={currentUser.role}
                      avatar={currentUser.avatar}
                      className={`w-10 h-10 shrink-0 ${
                        currentUser.role === 'master'
                          ? 'rounded-xl'
                          : 'rounded-full border border-slate-700'
                      }`}
                      textClassName="text-sm"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{currentUser.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {currentUser.email || 'Login por nome (sem e-mail)'}
                      </p>
                      <span
                        className={`inline-block text-[10px] px-2 py-0.5 rounded mt-1.5 border ${
                          roleBadgeColor[currentUser.role]
                        }`}
                      >
                        {roleLabelMap[currentUser.role]}
                      </span>
                    </div>
                  </div>

                  {/* Admin & Diretor Quick Controls */}
                  {canManage && (
                    <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
                      {onOpenAccessManagement && (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenAccessManagement();
                            setShowUserMenu(false);
                          }}
                          className="w-full px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 flex items-center justify-between transition"
                        >
                          <span className="flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Acessos & Links de Cadastro</span>
                          </span>
                          {pendingUsersCount > 0 && (
                            <span className="font-mono tabular-nums text-[11px] font-bold text-amber-700">
                              {pendingUsersCount} pend.
                            </span>
                          )}
                        </button>
                      )}

                      <div>
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                          Simular Visão de Área
                        </span>
                        <div className="space-y-1 max-h-44 overflow-y-auto subtle-scrollbar">
                          {previewOptions.map((opt) => {
                            const isActive = currentUser.role === opt.role;
                            return (
                              <button
                                key={opt.role}
                                onClick={() => {
                                  onSwitchUser({
                                    ...currentUser,
                                    role: opt.role,
                                  });
                                  setShowUserMenu(false);
                                }}
                                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition ${
                                  isActive
                                    ? 'bg-indigo-600 text-white font-medium'
                                    : 'text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                <span className="truncate">{opt.label}</span>
                                {isActive && <Check className="w-3.5 h-3.5" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-2 space-y-1 text-xs">
                    <button
                      type="button"
                      disabled={pwaUpdate.isChecking || pwaUpdate.isUpdating}
                      onClick={() => {
                        setShowUserMenu(false);
                        if (pwaUpdate.hasUpdate) {
                          void applyAppUpdate();
                        } else {
                          void handleManualPwaUpdateCheck();
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg flex items-center justify-between transition ${
                        pwaUpdate.hasUpdate
                          ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center space-x-2">
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            pwaUpdate.isChecking || pwaUpdate.isUpdating ? 'animate-spin' : ''
                          }`}
                        />
                        <span>
                          {pwaUpdate.hasUpdate
                            ? 'Instalar Atualização Agora'
                            : 'Verificar Atualização do App'}
                        </span>
                      </span>
                      {pwaUpdate.hasUpdate && (
                        <span className="w-2 h-2 rounded-full bg-indigo-600" />
                      )}
                    </button>

                    {sessionRole === 'master' && (
                      <button
                        onClick={() => {
                          onResetData();
                          setShowUserMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 text-amber-700 hover:bg-amber-50 rounded-lg flex items-center space-x-2 transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Carregar Dados Fictícios</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        onLogout();
                      }}
                      className="w-full text-left px-3 py-2 text-rose-700 hover:bg-rose-50 rounded-lg flex items-center space-x-2 font-semibold transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sair do Sistema</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
