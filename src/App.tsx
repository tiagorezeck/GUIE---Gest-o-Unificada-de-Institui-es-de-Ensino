import React, { useState, useEffect, useMemo } from 'react';
import { useSchoolStore } from './services/store';
import { Navbar } from './components/navbar/Navbar';
import { Drawer } from './components/navbar/Drawer';
import { Home } from './components/home/Home';
import { Secretaria } from './components/secretaria/Secretaria';
import { Professores } from './components/professores/Professores';
import { Comercial } from './components/comercial/Comercial';
import { Marketing } from './components/marketing/Marketing';
import { Administration } from './components/adm/Administration';
import { ExternalEnroll } from './components/estudante/ExternalEnroll';
import { PortalAluno } from './components/portais/PortalAluno';
import { PortalFamilia } from './components/portais/PortalFamilia';
import { LoginAnnouncementsSlideModal } from './components/portais/LoginAnnouncementsSlideModal';
import {
  filterPresentationAnnouncements,
  getAnnouncementAudienceForRole,
} from './utils/announcementHelpers';
import { getEffectiveContratanteFromStudent } from './utils/staffHelpers';
import { BilletModal } from './components/shared/BilletModal';
import { ContractModal } from './components/shared/ContractModal';
import { ContractViewModal } from './components/contratos/ContractViewModal';
import { ContractAddendumModal } from './components/contratos/ContractAddendumModal';
import { GuieSignModal } from './components/contratos/GuieSignModal';
import { MobileSignPage } from './components/contratos/MobileSignPage';
import { VerifySignaturePage } from './components/contratos/VerifySignaturePage';
import { StudentDetailsModal } from './components/shared/StudentDetailsModal';
import { StudentDeclarationModal } from './components/shared/StudentDeclarationModal';
import { EditStudentModal } from './components/shared/EditStudentModal';
import {
  GlobalAiAgentDrawer,
  AiAgentProposedAction,
} from './components/shared/GlobalAiAgentDrawer';
import {
  StudentLifecycleModal,
  StudentLifecycleModalMode,
} from './components/shared/StudentLifecycleModal';
import { WhatsAppNotificationModal } from './components/shared/WhatsAppNotificationModal';
import { FinanceiroPage } from './components/financeiro/FinanceiroPage';
import { Configuracoes } from './components/configuracoes/Configuracoes';
import { ColaboradoresRH } from './components/rh/ColaboradoresRH';
import { GuieRhModule } from './components/rh/guie/GuieRhModule';
import { ControleJornadaWorkspace } from './components/ponto/ControleJornadaWorkspace';
import { GuieTasksModule } from './components/tasks/GuieTasksModule';
import AgendaAtivaModuleApp from './modules/agenda-ativa/App';
import type { ActiveTab as AgendaAtivaTab } from './modules/agenda-ativa/components/layout/Sidebar';
import { parsePublicBookingPath } from './modules/agenda-ativa/services/driveSyncService';
import { storage as agendaAtivaStorage } from './modules/agenda-ativa/services/storageService';
import { PublicSurveyPage } from './components/surveys/PublicSurveyPage';
import { parsePublicSurveyPath } from './utils/surveyEngine';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { FirstOpenInstallModal } from './components/pwa/FirstOpenInstallModal';
import { syncAppBadge, syncDocumentTitleBadge } from './utils/pwaBadge';
import { AuthPortal } from './components/auth/AuthPortal';
import { DemoPushAuthModal } from './components/auth/DemoPushAuthModal';
import {
  DatabaseInstallerModal,
  OnboardingStep,
} from './components/auth/DatabaseInstallerModal';
import {
  AlertTriangle,
  CloudUpload,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { exportSnapshotToExcel } from './utils/sheetsTemplateExport';
import {
  AuthBootstrapStatus,
  fetchAuthStatus,
  fetchCurrentSession,
  hydrateInviteAndGasFromUrl,
  logoutSession,
} from './services/authService';
import {
  DriveEngineConfig,
  getDriveConfig,
  getEffectiveDriveUrl,
  subscribeDriveConfig,
} from './services/driveDatabase';
import { getOfflineStorageStatus } from './services/offlineStorage';
import { sendNotificationViaServer } from './services/notificationsClient';
import {
  subscribeSessionExpired,
  tryRenewSessionTokenDetailed,
} from './services/sessionToken';
import { isSchoolManagerRole, ROLE_DISPLAY_LABELS } from './components/shared/UserAvatar';
import {
  applyDynamicPortalManifest,
  getPortalAppMeta,
  PortalAppKey,
  resolvePortalAppFromLocation,
} from './utils/portalApps';
import {
  buildSchoolDiagnostics,
  buildAiAgentContextSnapshot,
  DeepNavTarget,
} from './utils/schoolDiagnostics';
import {
  buildPedagogicalBellNotifications,
  computePedagogicalCompliance,
} from './utils/pedagogicalComplianceEngine';
import { Student, Billet, Contract, UserProfile } from './types';

const ONBOARDING_DISMISSED_KEY = 'guie_onboarding_dismissed';

function userRequiresAdminSetup(user: UserProfile | null | undefined): boolean {
  if (!user || user.role !== 'master') return false;
  return Boolean(
    user.needsSetup === true ||
      user.id === 'usr-default-admin' ||
      user.id === 'usr-dev-master'
  );
}

const ROLE_DEFAULT_ROUTE: Record<UserProfile['role'], string> = {
  master: '/',
  socio: '/',
  diretor: '/',
  secretaria: '/secretaria',
  comercial: '/comercial',
  marketing: '/marketing',
  professor: '/professores',
  instrutor: '/professores',
  limpeza: '/ponto',
  freelancer: '/ponto',
  aluno: '/aluno',
  familia: '/familia',
};

const ALL_SCHOOL_ROUTES: string[] = [
  '/',
  '/secretaria',
  '/comercial',
  '/marketing',
  '/agenda-ativa',
  '/professores',
  '/adm',
  '/financeiro',
  '/rh',
  '/ponto',
  '/tarefas',
  '/aluno',
  '/familia',
  '/configuracoes',
];

const ROLE_ALLOWED_ROUTES: Record<UserProfile['role'], string[]> = {
  master: ALL_SCHOOL_ROUTES,
  socio: ALL_SCHOOL_ROUTES,
  diretor: ALL_SCHOOL_ROUTES,
  secretaria: ['/', '/secretaria', '/rh', '/ponto', '/tarefas', '/configuracoes'],
  comercial: ['/', '/comercial', '/agenda-ativa', '/ponto', '/tarefas', '/configuracoes'],
  marketing: ['/', '/marketing', '/agenda-ativa', '/ponto', '/tarefas', '/configuracoes'],
  professor: ['/', '/professores', '/ponto', '/tarefas'],
  instrutor: ['/', '/professores', '/ponto', '/tarefas'],
  limpeza: ['/', '/ponto', '/tarefas'],
  freelancer: ['/', '/ponto', '/tarefas'],
  aluno: ['/', '/aluno'],
  familia: ['/', '/aluno', '/familia'],
};

export default function App() {
  const store = useSchoolStore();

  const [activePortalApp] = useState<PortalAppKey>(() => resolvePortalAppFromLocation());
  const [agendaAtivaInitialTab, setAgendaAtivaInitialTab] = useState<AgendaAtivaTab>('dashboard');
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const path = window.location.pathname;
    if (
      [
        '/secretaria',
        '/comercial',
        '/marketing',
        '/agenda-ativa',
        '/professores',
        '/adm',
        '/financeiro',
        '/rh',
        '/ponto',
        '/tarefas',
        '/estudante/matricula',
        '/aluno',
        '/familia',
        '/configuracoes',
      ].includes(path)
    ) {
      return path;
    }
    return '/';
  });


  const [urlInviteInfo] = useState(() => hydrateInviteAndGasFromUrl());
  const [sessionUser, setSessionUser] = useState<UserProfile | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthBootstrapStatus | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [sessionExpiredBanner, setSessionExpiredBanner] = useState<string | null>(null);
  const [loginAnnouncementsOpen, setLoginAnnouncementsOpen] = useState(false);

  useEffect(() => {
    return subscribeSessionExpired((reason) => {
      store.resetBootstrapLock();
      setOnboardingOpen(false);
      setLoginAnnouncementsOpen(false);
      setSessionExpiredBanner(
        reason || 'Sua sessão expirou. Faça login novamente para continuar.'
      );
      setSessionUser(null);
      void refreshAuthStatus();
    });
  }, []);

  // Abre automaticamente a apresentação de slides ao entrar no Portal do Aluno ou Responsável
  useEffect(() => {
    if (!sessionUser) return;
    if (currentRoute === '/aluno' || currentRoute === '/familia') {
      setLoginAnnouncementsOpen(true);
    }
  }, [currentRoute, sessionUser?.id]);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [secretariaInitialTab, setSecretariaInitialTab] = useState(0);
  const [admInitialTab, setAdmInitialTab] = useState(0);
  const [professoresInitialTab, setProfessoresInitialTab] = useState(1);
  const [rhInitialTab, setRhInitialTab] = useState<
    'colaboradores' | 'pontos' | 'documentos' | 'fechamento' | 'ocorrencias' | 'cargos'
  >('colaboradores');
  const [tabSyncNonce, setTabSyncNonce] = useState(0);
  const [configInitialTab, setConfigInitialTab] = useState<'modulos' | 'rbac' | 'dados' | 'acessos' | 'escola'>(
    () => urlInviteInfo.initialConfigTab || 'modulos'
  );
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiPendingPrompt, setAiPendingPrompt] = useState<{ text: string; nonce: number } | null>(
    null
  );
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<OnboardingStep>('database');
  const [localDriveConnected, setLocalDriveConnected] = useState<boolean>(() =>
    Boolean(getEffectiveDriveUrl())
  );
  const [driveConfig, setDriveConfig] = useState<DriveEngineConfig>(() => getDriveConfig());

  useEffect(() => {
    return subscribeDriveConfig(() => {
      setDriveConfig(getDriveConfig());
      setLocalDriveConnected(Boolean(getEffectiveDriveUrl()));
    });
  }, []);

  const [activeBillet, setActiveBillet] = useState<Billet | null>(null);
  const [demoPushModalOpen, setDemoPushModalOpen] = useState(false);
  const [activeContract, setActiveContract] = useState<Contract | null>(null);
  const [addendumContract, setAddendumContract] = useState<Contract | null>(null);
  const [guieSignContract, setGuieSignContract] = useState<Contract | null>(null);
  const [selectedStudentForDetails, setSelectedStudentForDetails] = useState<Student | null>(null);
  const [selectedStudentForDeclaration, setSelectedStudentForDeclaration] = useState<Student | null>(null);
  const [selectedStudentForEdit, setSelectedStudentForEdit] = useState<Student | null>(null);
  const [studentLifecycleModal, setStudentLifecycleModal] = useState<{
    student: Student;
    mode: StudentLifecycleModalMode;
  } | null>(null);
  const [whatsAppData, setWhatsAppData] = useState<{
    recipient?: string;
    phone?: string;
    email?: string;
    message?: string;
  } | null>(null);

  const navigate = (route: string) => {
    setCurrentRoute(route);
    try {
      window.history.pushState({}, '', route);
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const refreshAuthStatus = async (inviteOverride?: string) => {
    try {
      const status = await fetchAuthStatus(
        inviteOverride !== undefined ? inviteOverride : urlInviteInfo.inviteCode
      );
      setAuthStatus(status);
    } catch {
      // fallback if offline
    }
  };

  const getEffectiveAllowedRoutes = (
    role: UserProfile['role'],
    secondaryRoles?: UserProfile['role'][]
  ): string[] => {
    const roles: UserProfile['role'][] = Array.from(
      new Set([role, ...(Array.isArray(secondaryRoles) ? secondaryRoles : [])])
    );
    const enabledMods = store.rbacConfig?.enabledModules;
    if (roles.some((r) => r === 'master' || r === 'socio' || r === 'diretor')) {
      return enabledMods?.agenda_ativa === false
        ? ALL_SCHOOL_ROUTES.filter((rt) => rt !== '/agenda-ativa')
        : ALL_SCHOOL_ROUTES;
    }
    const base = new Set<string>(['/']);
    const routeToModule: Record<string, string> = {
      '/secretaria': 'secretaria',
      '/comercial': 'comercial',
      '/marketing': 'marketing',
      '/agenda-ativa': 'agenda_ativa',
      '/professores': 'professores',
      '/adm': 'adm',
      '/financeiro': 'financeiro',
      '/rh': 'rh',
      '/ponto': 'ponto',
      '/tarefas': 'tasks',
      '/aluno': 'aluno',
      '/familia': 'familia',
    };
    for (const r of roles) {
      const roleSet = new Set(ROLE_ALLOWED_ROUTES[r] || ['/']);
      const rbacPerms = store.rbacConfig?.permissions?.[r];
      if (rbacPerms && typeof rbacPerms === 'object') {
        Object.entries(routeToModule).forEach(([route, modKey]) => {
          const val = (rbacPerms as any)[modKey];
          if (val === true) roleSet.add(route);
          else if (val === false) roleSet.delete(route);
        });
      }
      roleSet.forEach((rt) => base.add(rt));
    }
    if (enabledMods && typeof enabledMods === 'object') {
      Object.entries(routeToModule).forEach(([route, modKey]) => {
        if ((enabledMods as any)[modKey] === false) base.delete(route);
      });
    }
    base.add('/');
    return Array.from(base);
  };

  const effectiveAllowedRoutes = getEffectiveAllowedRoutes(
    store.currentUser.role,
    store.currentUser.secondaryRoles
  );
  const agendaAtivaEnabled = store.rbacConfig?.enabledModules?.agenda_ativa !== false;
  const canAccessAgendaAtiva =
    agendaAtivaEnabled && effectiveAllowedRoutes.includes('/agenda-ativa');

  const openAgendaAtiva = (tab: AgendaAtivaTab = 'dashboard') => {
    setAgendaAtivaInitialTab(tab);
    navigate('/agenda-ativa');
  };

  const diagnostics = useMemo(
    () =>
      buildSchoolDiagnostics(
        {
          schoolInfo: store.schoolInfo,
          students: store.students,
          classes: store.classes,
          preEnrollments: store.preEnrollments,
          billets: store.billets,
          transactions: store.transactions,
          financialAccounts: store.financialAccounts,
          contracts: store.contracts,
          attendance: store.attendance,
          grades: store.grades,
          documentRequests: store.documentRequests,
          leads: store.leads,
          occurrences: store.occurrences,
          submissions: store.submissions,
          colaboradores: store.colaboradores,
          ocorrenciasRH: store.ocorrenciasRH,
          pontoAdjustments: store.pontoAdjustments,
          userAccounts: store.userAccounts,
          events: store.events,
          tasks: store.tasks,
          lessonLogs: store.lessonLogs,
          assignments: store.assignments,
          ppiDocuments: store.pedagogicalPpis,
          lessonPlans: store.pedagogicalLessonPlans,
          pedagogicalAlertAcks: store.pedagogicalAlertAcks,
        },
        store.currentUser,
        effectiveAllowedRoutes
      ),
    [
      store.schoolInfo,
      store.students,
      store.classes,
      store.preEnrollments,
      store.billets,
      store.transactions,
      store.financialAccounts,
      store.contracts,
      store.attendance,
      store.grades,
      store.documentRequests,
      store.leads,
      store.occurrences,
      store.submissions,
      store.colaboradores,
      store.ocorrenciasRH,
      store.pontoAdjustments,
      store.userAccounts,
      store.events,
      store.tasks,
      store.lessonLogs,
      store.assignments,
      store.pedagogicalPpis,
      store.pedagogicalLessonPlans,
      store.pedagogicalAlertAcks,
      store.currentUser,
      store.rbacConfig,
    ]
  );

  // Sino pedagógico virtual (sem spam no store, desaparece automaticamente ao resolver)
  const [readPedBellIds, setReadPedBellIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('guie_read_ped_bell_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const markPedBellRead = (ids: string[]) => {
    setReadPedBellIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids])).slice(-80);
      try {
        localStorage.setItem('guie_read_ped_bell_ids', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const mergedNotifications = useMemo(() => {
    const user = store.currentUser;
    const isTeacherOnly = user.role === 'professor' || user.role === 'instrutor';
    const userEmail = (user.email || '').trim().toLowerCase();
    const userName = (user.name || '').trim().toLowerCase();
    const scopedClasses = isTeacherOnly
      ? (store.classes || []).filter((c) => {
          if (user.teacherId && c.teacherId === user.teacherId) return true;
          if (userName && (c.teacherName || '').trim().toLowerCase() === userName) return true;
          const teacherMatch = (store.teachers || []).find(
            (t) => userEmail && (t.email || '').trim().toLowerCase() === userEmail
          );
          return Boolean(teacherMatch && c.teacherId === teacherMatch.id);
        })
      : store.classes || [];
    const allowedClassIds = new Set(scopedClasses.map((c) => c.id));
    const scopedStudents = isTeacherOnly
      ? (store.students || []).filter(
          (s) =>
            allowedClassIds.has(s.classId) ||
            scopedClasses.some((c) => (c.enrolledStudentIds || []).includes(s.id))
        )
      : store.students || [];

    const pedAlerts = computePedagogicalCompliance({
      schoolInfo: store.schoolInfo,
      classes: scopedClasses,
      students: scopedStudents,
      teachers: store.teachers,
      colaboradores: store.colaboradores,
      events: store.events,
      attendance: store.attendance || [],
      lessonLogs: store.lessonLogs || [],
      grades: store.grades || [],
      assignments: store.assignments || [],
      submissions: store.submissions || [],
      occurrences: store.occurrences || [],
      ppiDocuments: store.pedagogicalPpis || [],
      lessonPlans: store.pedagogicalLessonPlans || [],
      alertAcks: store.pedagogicalAlertAcks || [],
    }).alerts;

    const readSet = new Set(readPedBellIds);
    const virtualBell = buildPedagogicalBellNotifications(
      pedAlerts,
      user,
      store.notifications || []
    ).map((n) => ({
      ...n,
      read: readSet.has(n.id),
    }));

    return [...virtualBell, ...(store.notifications || [])];
  }, [
    store.currentUser,
    store.classes,
    store.teachers,
    store.students,
    store.schoolInfo,
    store.colaboradores,
    store.events,
    store.attendance,
    store.lessonLogs,
    store.grades,
    store.assignments,
    store.submissions,
    store.occurrences,
    store.pedagogicalPpis,
    store.pedagogicalLessonPlans,
    store.pedagogicalAlertAcks,
    store.notifications,
    readPedBellIds,
  ]);

  // Sincroniza número de notificação no ícone do PWA (Badging API) e no título da aba
  useEffect(() => {
    if (currentRoute === '/aluno') return;
    const unreadCount = mergedNotifications.filter((n) => !n.read).length;
    syncAppBadge(unreadCount);
    syncDocumentTitleBadge(unreadCount);
  }, [mergedNotifications, currentRoute]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await store.hydratePublicCatalog().catch(() => {});
        const [statusRes, sessionRes] = await Promise.all([
          fetchAuthStatus(urlInviteInfo.inviteCode).catch(() => null),
          fetchCurrentSession().catch(() => null),
        ]);
        if (!active) return;
        if (statusRes) setAuthStatus(statusRes);
        if (sessionRes?.authenticated && sessionRes.user) {
          setSessionUser(sessionRes.user);
          store.setCurrentUser(sessionRes.user);
          if (sessionRes.userAccounts || sessionRes.inviteLinks) {
            store.setAuthCollections({
              userAccounts: sessionRes.userAccounts,
              inviteLinks: sessionRes.inviteLinks,
            });
          }
          store
            .bootstrapFromCloud()
            .catch(() => {})
            .finally(() => {
              if (active) store.startCloudLiveSync(30000);
            });
          void agendaAtivaStorage.bootstrapFromCloud().catch(() => {});
          const restoredNeedsAdmin = userRequiresAdminSetup(sessionRes.user);
          const restoredDbConnected = Boolean(
            statusRes?.driveConnected || urlInviteInfo.gasLinkedFromUrl || getEffectiveDriveUrl()
          );
          setLocalDriveConnected(restoredDbConnected);
          const dismissed =
            typeof window !== 'undefined' &&
            window.sessionStorage.getItem(ONBOARDING_DISMISSED_KEY) === '1';
          if (sessionRes.user.role === 'master' && !dismissed) {
            if (!restoredDbConnected) {
              setOnboardingStep('database');
              setOnboardingOpen(true);
            } else if (restoredNeedsAdmin) {
              setOnboardingStep('admin');
              setOnboardingOpen(true);
            }
          }
          const allowedForSession = getEffectiveAllowedRoutes(sessionRes.user.role);
          if (
            urlInviteInfo.initialConfigTab &&
            allowedForSession.includes('/configuracoes')
          ) {
            setConfigInitialTab(urlInviteInfo.initialConfigTab);
            setCurrentRoute('/configuracoes');
          } else if (activePortalApp !== 'sistema') {
            const portalMeta = getPortalAppMeta(activePortalApp);
            if (allowedForSession.includes(portalMeta.route)) {
              setCurrentRoute(portalMeta.route);
            }
          }
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
      store.stopCloudLiveSync();
    };
  }, []);

  useEffect(() => {
    const routeAppMap: Record<string, PortalAppKey> = {
      '/ponto': 'ponto',
      '/aluno': 'aluno',
      '/familia': 'familia',
      '/professores': 'professor',
      '/comercial': 'comercial',
      '/marketing': 'marketing',
      '/adm': 'financeiro',
      '/financeiro': 'financeiro',
    };
    const key: PortalAppKey = sessionUser
      ? routeAppMap[currentRoute] || activePortalApp || 'sistema'
      : activePortalApp || 'sistema';
    applyDynamicPortalManifest(key, store.schoolInfo.name);
  }, [activePortalApp, currentRoute, sessionUser, store.schoolInfo.name]);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(window.location.pathname || '/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Auto-save completo (local + nuvem) ao sair/minimizar/fechar o PWA + renovação contínua silenciosa da sessão
  useEffect(() => {
    if (!sessionUser || store.isDemoMode) return;

    let lastKeepaliveAt = Date.now();
    const keepSessionAlive = () => {
      const now = Date.now();
      if (now - lastKeepaliveAt < 2 * 60 * 1000) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      lastKeepaliveAt = now;
      void tryRenewSessionTokenDetailed(getEffectiveDriveUrl());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void store.saveAllNow({ reason: 'hide', keepalive: true });
      } else if (document.visibilityState === 'visible') {
        keepSessionAlive();
      }
    };

    const handlePageHide = () => {
      void store.saveAllNow({ reason: 'exit', keepalive: true });
    };

    const handleBeforeUnload = () => {
      void store.saveAllNow({ reason: 'exit', keepalive: true });
    };

    const keepaliveInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        keepSessionAlive();
      }
    }, 10 * 60 * 1000);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('freeze', handlePageHide as EventListener);

    return () => {
      window.clearInterval(keepaliveInterval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('freeze', handlePageHide as EventListener);
    };
  }, [sessionUser?.id, store.isDemoMode]);

  useEffect(() => {
    if (!sessionUser) return;
    const allowed = getEffectiveAllowedRoutes(
      store.currentUser.role,
      store.currentUser.secondaryRoles
    );
    if (currentRoute !== '/estudante/matricula' && !allowed.includes(currentRoute)) {
      const fallback = ROLE_DEFAULT_ROUTE[store.currentUser.role] || '/';
      setCurrentRoute(allowed.includes(fallback) ? fallback : '/');
    }
  }, [sessionUser, store.currentUser.role, store.currentUser.secondaryRoles, store.rbacConfig, currentRoute]);

  const handleOpenAccessManagement = () => {
    setConfigInitialTab('acessos');
    navigate('/configuracoes');
  };

  const handleOpenAiAgent = (initialPrompt?: string) => {
    setAiDrawerOpen(true);
    if (initialPrompt && initialPrompt.trim()) {
      setAiPendingPrompt({ text: initialPrompt.trim(), nonce: Date.now() });
    }
  };

  const handleDeepNavigate = (target: DeepNavTarget) => {
    const allowed = getEffectiveAllowedRoutes(
      store.currentUser.role,
      store.currentUser.secondaryRoles
    );

    if (target.entityType) {
      const needle = String(target.entityName || '').trim().toLowerCase();
      if (target.entityType === 'student_details' || target.entityType === 'student_edit') {
        const st =
          store.students.find((s) => s.id === target.entityId) ||
          store.students.find((s) => s.name.toLowerCase().includes(needle));
        if (st) {
          if (target.entityType === 'student_edit') setSelectedStudentForEdit(st);
          else setSelectedStudentForDetails(st);
          return;
        }
      } else if (target.entityType === 'billet') {
        const b =
          store.billets.find((x) => x.id === target.entityId) ||
          store.billets.find(
            (x) =>
              x.status !== 'Pago' &&
              x.status !== 'Cancelado' &&
              x.studentName.toLowerCase().includes(needle)
          ) ||
          store.billets.find((x) => x.studentName.toLowerCase().includes(needle));
        if (b) {
          setActiveBillet(b);
          return;
        }
      } else if (target.entityType === 'contract' || target.entityType === 'contract_addendum') {
        const ct =
          store.contracts.find((c) => c.id === target.entityId) ||
          store.contracts.find((c) => c.studentId === target.entityId) ||
          store.contracts.find((c) => c.studentName.toLowerCase().includes(needle));
        if (ct) {
          if (target.entityType === 'contract_addendum') {
            setAddendumContract(ct);
          } else if (ct.manualSigned) {
            toast.info(
              `Contrato nº ${ct.contractNumber} registrado como assinado manualmente.`
            );
          } else {
            setActiveContract(ct);
          }
          return;
        }
      }
      toast.warning(`Registro "${target.entityName || target.entityId || ''}" não encontrado.`);
      return;
    }

    const destRoute = target.route || '/';
    if (!allowed.includes(destRoute)) {
      toast.warning('Seu perfil atual não possui permissão para acessar esta tela.');
      return;
    }

    if (target.subTab !== undefined) {
      if (destRoute === '/secretaria') setSecretariaInitialTab(Number(target.subTab) || 0);
      else if (destRoute === '/adm') setAdmInitialTab(Number(target.subTab) || 0);
      else if (destRoute === '/professores') setProfessoresInitialTab(Number(target.subTab) || 0);
      else if (destRoute === '/rh') setRhInitialTab(String(target.subTab) as any);
      else if (destRoute === '/configuracoes') setConfigInitialTab(String(target.subTab) as any);
      setTabSyncNonce((n) => n + 1);
    }
    navigate(destRoute);
  };

  const handleExecuteAiAction = async (
    action: AiAgentProposedAction
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const p = action.params || {};
      const labelLower = String(action.targetLabel || '').trim().toLowerCase();

      if (action.actionType === 'write_off_billet') {
        const billet =
          store.billets.find((b) => b.id === action.targetId) ||
          store.billets.find(
            (b) =>
              b.status !== 'Pago' &&
              b.status !== 'Cancelado' &&
              (b.studentName.toLowerCase().includes(labelLower) ||
                b.billetNumber.toLowerCase().includes(labelLower))
          );
        if (!billet) {
          return { ok: false, message: 'Boleto alvo não encontrado para baixa.' };
        }
        const validMethods = ['Pix', 'Boleto', 'Cartão', 'Dinheiro'] as const;
        const method = validMethods.includes(p.method) ? p.method : 'Pix';
        const amount = Number(p.amount) > 0 ? Number(p.amount) : billet.amount;
        store.writeOffBillet(billet.id, method, amount);
        toast.success(`Baixa realizada para ${billet.studentName} (${billet.billetNumber}).`);
        return {
          ok: true,
          message: `Boleto nº ${billet.billetNumber} de ${billet.studentName} baixado via ${method}.`,
        };
      }

      if (action.actionType === 'update_doc_status') {
        const docReq =
          store.documentRequests.find((d) => d.id === action.targetId) ||
          store.documentRequests.find((d) => d.studentName.toLowerCase().includes(labelLower));
        if (!docReq) {
          return { ok: false, message: 'Solicitação de documento não encontrada.' };
        }
        const validStatuses = ['Pendente', 'Processando', 'Disponível', 'Entregue'] as const;
        const nextStatus = validStatuses.includes(p.status) ? p.status : 'Disponível';
        store.updateDocumentRequestStatus(docReq.id, nextStatus, p.pickupNotes);
        toast.success(`Documento de ${docReq.studentName} atualizado para "${nextStatus}".`);
        return {
          ok: true,
          message: `Solicitação de ${docReq.docType} (${docReq.studentName}) atualizada para ${nextStatus}.`,
        };
      }

      if (action.actionType === 'register_occurrence') {
        const st =
          store.students.find((s) => s.id === (p.studentId || action.targetId)) ||
          store.students.find((s) =>
            s.name.toLowerCase().includes(String(p.studentName || labelLower).toLowerCase())
          );
        const studentId = st?.id || String(p.studentId || action.targetId || 'geral');
        const studentName = st?.name || String(p.studentName || action.targetLabel || 'Aluno');
        const classId = st?.classId || String(p.classId || '');
        const className = st?.className || String(p.className || 'Turma');
        store.addOccurrence({
          studentId,
          studentName,
          classId,
          className,
          date: new Date().toISOString().split('T')[0],
          type: p.type || 'Atendimento aos Pais',
          severity: p.severity || 'média',
          title: String(p.title || 'Registro via Agente de IA'),
          description: String(p.description || action.summary),
          registeredBy: store.currentUser.name,
          notifiedParents: false,
        });
        toast.success(`Ocorrência registrada para ${studentName}.`);
        return {
          ok: true,
          message: `Ocorrência "${String(p.title || 'Registro')}" salva na ficha de ${studentName}.`,
        };
      }

      if (action.actionType === 'update_pre_enrollment') {
        const pre =
          store.preEnrollments.find((x) => x.id === action.targetId) ||
          store.preEnrollments.find((x) => x.studentName.toLowerCase().includes(labelLower));
        if (!pre) {
          return { ok: false, message: 'Pré-matrícula não encontrada.' };
        }
        const nextStatus = p.status || 'Em Contato';
        store.updatePreEnrollmentStatus(pre.id, nextStatus);
        toast.success(`Pré-matrícula de ${pre.studentName} marcada como "${nextStatus}".`);
        return {
          ok: true,
          message: `Status da pré-matrícula de ${pre.studentName} alterado para ${nextStatus}.`,
        };
      }

      if (action.actionType === 'review_ponto_adjustment') {
        const adj =
          store.pontoAdjustments.find((x) => x.id === action.targetId) ||
          store.pontoAdjustments.find(
            (x) => x.status === 'Pendente' && x.colaboradorNome.toLowerCase().includes(labelLower)
          );
        if (!adj) {
          return { ok: false, message: 'Solicitação de ajuste de ponto não encontrada.' };
        }
        const decision = p.decision === 'Recusado' ? 'Recusado' : 'Aprovado';
        store.reviewPontoAdjustment(adj.id, decision, store.currentUser.name, {
          reviewNotes: p.reviewNotes ? String(p.reviewNotes) : undefined,
        });
        toast.success(`Ajuste de ponto de ${adj.colaboradorNome}: ${decision}.`);
        return {
          ok: true,
          message: `Solicitação de ponto de ${adj.colaboradorNome} marcada como ${decision}.`,
        };
      }

      if (action.actionType === 'create_calendar_event') {
        const title = String(p.title || action.title || 'Evento Escolar');
        const date = String(p.date || new Date().toISOString().split('T')[0]);
        const startTime = String(p.startTime || '09:00');
        store.addEvent({
          title,
          date,
          startTime,
          type: p.type || 'reuniao',
          description: p.description ? String(p.description) : action.summary,
          color: 'indigo',
        });
        toast.success(`Evento "${title}" agendado no calendário.`);
        return {
          ok: true,
          message: `Evento "${title}" adicionado ao calendário em ${date} às ${startTime}.`,
        };
      }

      return { ok: false, message: 'Tipo de ação não suportado.' };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || 'Não foi possível concluir a ação solicitada.',
      };
    }
  };

  const handleEnterDemo = () => {
    setSessionExpiredBanner(null);
    setOnboardingOpen(false);
    const demoUser = store.enterDemoSandbox('diretor');
    setSessionUser(demoUser);
    setLoginAnnouncementsOpen(true);
    const portalMeta = getPortalAppMeta(activePortalApp);
    if (activePortalApp !== 'sistema' && ALL_SCHOOL_ROUTES.includes(portalMeta.route)) {
      navigate(portalMeta.route);
    } else {
      navigate('/');
    }
  };

  const handleLogout = async () => {
    setLoginAnnouncementsOpen(false);
    if (store.isDemoMode) {
      store.exitDemoSandbox();
      setOnboardingOpen(false);
      setSessionUser(null);
      navigate('/');
      return;
    }
    try {
      await Promise.race([
        store.saveAllNow({ reason: 'logout' }),
        new Promise<void>((resolve) => setTimeout(resolve, 6000)),
      ]);
    } catch {
      // prossegue com logout mesmo se nuvem estiver indisponível (backup local já salvo)
    }
    store.resetBootstrapLock();
    setOnboardingOpen(false);
    try {
      window.sessionStorage.removeItem(ONBOARDING_DISMISSED_KEY);
    } catch {
      // ignore
    }
    await logoutSession();
    setSessionUser(null);
    await refreshAuthStatus();
    navigate('/');
  };

  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const signTokenFromUrl = searchParams.get('signToken') || '';
  const verifyCodeFromUrl = searchParams.get('verifySign') || '';

  if (signTokenFromUrl) {
    return <MobileSignPage token={signTokenFromUrl} />;
  }

  if (verifyCodeFromUrl || currentRoute === '/verificar-assinatura') {
    return (
      <VerifySignaturePage
        initialCode={verifyCodeFromUrl}
        onBackToSystem={() => {
          try {
            window.history.replaceState({}, '', '/');
          } catch {
            // ignore
          }
          navigate('/');
        }}
      />
    );
  }

  const isExternalPortal = currentRoute === '/estudante/matricula';

  if (isExternalPortal) {
    return (
      <ExternalEnroll
        courses={store.courses}
        schoolInfo={store.schoolInfo}
        onSubmitEnrollment={(data) => store.submitPublicPreEnrollment(data)}
        onBackToSystem={() => navigate('/')}
      />
    );
  }

  const parsedPublicBooking =
    typeof window !== 'undefined'
      ? parsePublicBookingPath(window.location.pathname)
      : { isPublic: false, slug: '', stageSegment: '', isThankYou: false };

  if (parsedPublicBooking.isPublic) {
    return (
      <AgendaAtivaModuleApp
        publicRoute={{
          isPublic: true,
          slug: parsedPublicBooking.slug,
          isThankYou: parsedPublicBooking.isThankYou,
        }}
      />
    );
  }

  const parsedPublicSurvey =
    typeof window !== 'undefined'
      ? parsePublicSurveyPath(window.location.pathname)
      : { isPublic: false, slug: '' };

  if (parsedPublicSurvey.isPublic) {
    return <PublicSurveyPage slug={parsedPublicSurvey.slug} />;
  }

  if (!sessionUser) {
    const rawPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    return (
      <>
        {sessionExpiredBanner && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[calc(100%-1.5rem)] bg-amber-50 border border-amber-300 text-amber-950 px-4 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center justify-between gap-3">
            <span>{sessionExpiredBanner}</span>
            <button
              type="button"
              onClick={() => setSessionExpiredBanner(null)}
              className="text-amber-700 hover:text-amber-950 font-bold shrink-0"
            >
              OK
            </button>
          </div>
        )}
        <AuthPortal
          schoolInfo={store.schoolInfo}
          authStatus={authStatus}
          loadingStatus={authChecking}
          initialInviteCode={urlInviteInfo.inviteCode}
          initialMode={rawPath === '/cadastro' ? 'register' : 'login'}
          activePortalApp={activePortalApp}
          gasLinkedFromUrl={urlInviteInfo.gasLinkedFromUrl}
          onRefreshStatus={refreshAuthStatus}
          onNavigateExternalEnroll={() => navigate('/estudante/matricula')}
          onEnterDemo={handleEnterDemo}
          onAuthenticated={({ user, needsAdminSetup, driveConnected, userAccounts, inviteLinks }) => {
            if (store.isDemoMode) store.exitDemoSandbox();
            setSessionExpiredBanner(null);
            setSessionUser(user);
            store.setCurrentUser(user);
            setLoginAnnouncementsOpen(true);
            if (userAccounts || inviteLinks) {
              store.setAuthCollections({ userAccounts, inviteLinks }, true);
            }
            const dbConnectedNow = Boolean(
              driveConnected ||
                authStatus?.driveConnected ||
                urlInviteInfo.gasLinkedFromUrl ||
                getEffectiveDriveUrl()
            );
            setLocalDriveConnected(dbConnectedNow);
            const pendingAdmin = Boolean(needsAdminSetup) || userRequiresAdminSetup(user);
            if (user.role === 'master' && (!dbConnectedNow || pendingAdmin)) {
              try {
                window.sessionStorage.removeItem(ONBOARDING_DISMISSED_KEY);
              } catch {
                // ignore
              }
              setOnboardingStep(!dbConnectedNow ? 'database' : 'admin');
              setOnboardingOpen(true);
            }
            store.resetBootstrapLock();
            store
              .bootstrapFromCloud()
              .catch(() => {})
              .finally(() => {
                store.startCloudLiveSync(30000);
              });
            void agendaAtivaStorage.bootstrapFromCloud().catch(() => {});
            const allowedForUser = getEffectiveAllowedRoutes(user.role);
            const portalMeta = getPortalAppMeta(activePortalApp);
            if (urlInviteInfo.initialConfigTab && allowedForUser.includes('/configuracoes')) {
              setConfigInitialTab(urlInviteInfo.initialConfigTab);
              navigate('/configuracoes');
            } else if (activePortalApp !== 'sistema' && allowedForUser.includes(portalMeta.route)) {
              navigate(portalMeta.route);
            } else {
              const targetRoute = ROLE_DEFAULT_ROUTE[user.role] || '/';
              navigate(allowedForUser.includes(targetRoute) ? targetRoute : '/');
            }
          }}
        />
        <FirstOpenInstallModal
          schoolInfo={store.schoolInfo}
          forceOpen={isInstallModalOpen}
          onCloseManual={() => setIsInstallModalOpen(false)}
        />
      </>
    );
  }

  const pendingUsersCount = (store.userAccounts || []).filter((u) => u.status === 'pendente').length;

  const isAdminPreview = isSchoolManagerRole(sessionUser.role);
  const isSimulatingOtherRole =
    isSchoolManagerRole(sessionUser.role) && store.currentUser.role !== sessionUser.role;
  const defaultConfigTabForSession: 'dados' | 'acessos' | 'escola' =
    sessionUser.role === 'master'
      ? 'dados'
      : isSchoolManagerRole(sessionUser.role)
      ? 'escola'
      : ('modulos' as any);

  const currentStudent =
    store.currentUser.role === 'aluno'
      ? store.students.find((s) => s.id === store.currentUser.studentId) ||
        store.students.find(
          (s) =>
            Boolean(store.currentUser.email) &&
            (s.email || '').toLowerCase() === store.currentUser.email.toLowerCase()
        ) ||
        store.students.find(
          (s) =>
            (s.name || '').trim().toLowerCase() ===
            (store.currentUser.name || '').trim().toLowerCase()
        ) ||
        (isAdminPreview ? store.students[0] || null : null)
      : isAdminPreview
      ? store.students[0] || null
      : null;

  const presentationAudience =
    currentRoute === '/aluno'
      ? currentStudent && getEffectiveContratanteFromStudent(currentStudent).isSelfResponsible
        ? 'aluno_responsavel'
        : 'aluno'
      : currentRoute === '/familia'
      ? 'pais'
      : getAnnouncementAudienceForRole(store.currentUser.role);

  const presentationUserKey =
    currentRoute === '/aluno' && currentStudent
      ? `student:${currentStudent.id}`
      : currentRoute === '/familia'
      ? `parent:${store.currentUser.id}`
      : `login:${sessionUser.id || store.currentUser.id}`;

  const presentationSlides = filterPresentationAnnouncements(
    store.announcements,
    presentationAudience,
    presentationUserKey
  );
  const isSlidePresentationVisible =
    loginAnnouncementsOpen && Boolean(sessionUser) && presentationSlides.length > 0;

  if (currentRoute === '/agenda-ativa' && agendaAtivaEnabled && canAccessAgendaAtiva) {
    return (
      <AgendaAtivaModuleApp
        guieUser={{
          id: store.currentUser.id,
          name: store.currentUser.name,
          email: store.currentUser.email,
          role: store.currentUser.role,
          avatarUrl: store.currentUser.avatar,
        }}
        initialTab={agendaAtivaInitialTab}
        onBackToGuie={() => navigate('/')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-800">
      <Navbar
        currentUser={store.currentUser}
        sessionRole={sessionUser.role}
        pendingUsersCount={pendingUsersCount}
        notifications={mergedNotifications}
        onOpenDrawer={() => setIsDrawerOpen((prev) => !prev)}
        onSwitchUser={(user) => {
          if (!isSchoolManagerRole(sessionUser.role)) return;
          if (sessionUser.role !== 'master' && user.role === 'master') return;
          store.setCurrentUser(user);
          if (user.role === 'aluno') navigate('/aluno');
          else if (user.role === 'familia') navigate('/familia');
          else if (user.role === 'secretaria') navigate('/secretaria');
          else if (user.role === 'comercial') navigate('/comercial');
          else if (user.role === 'marketing') navigate('/marketing');
          else if (user.role === 'professor' || user.role === 'instrutor') navigate('/professores');
          else if (user.role === 'limpeza' || user.role === 'freelancer') navigate('/ponto');
          else navigate('/');
        }}
        onResetData={() => {
          if (sessionUser.role !== 'master') return;
          void store.seedDemoData({ syncCloud: true });
        }}
        onLogout={handleLogout}
        onOpenAccessManagement={handleOpenAccessManagement}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        onMarkNotificationRead={(id) => {
          if (id.startsWith('ped-bell-')) {
            markPedBellRead([id]);
            setProfessoresInitialTab(id.startsWith('ped-bell-docs') ? 7 : 6);
            setTabSyncNonce((n) => n + 1);
            return;
          }
          store.markNotificationRead(id);
        }}
        onClearNotifications={() => {
          const virtualIds = mergedNotifications
            .filter((n) => n.id.startsWith('ped-bell-'))
            .map((n) => n.id);
          if (virtualIds.length > 0) markPedBellRead(virtualIds);
          store.clearNotifications();
        }}
        onNavigate={(r) => {
          if (r === '/configuracoes') setConfigInitialTab(defaultConfigTabForSession);
          if (r === '/agenda-ativa') {
            openAgendaAtiva('dashboard');
            return;
          }
          navigate(r);
        }}
        onOpenAiAgent={() => handleOpenAiAgent()}
        diagnosticsCount={diagnostics.length}
        agendaAtivaEnabled={agendaAtivaEnabled}
        canAccessAgendaAtiva={canAccessAgendaAtiva}
        schoolInfo={store.schoolInfo}
      />

      <Drawer
        isOpen={isDrawerOpen}
        onOpen={() => setIsDrawerOpen(true)}
        onClose={() => setIsDrawerOpen(false)}
        currentRoute={currentRoute}
        onNavigate={(r) => {
          if (r === '/configuracoes') setConfigInitialTab(defaultConfigTabForSession);
          navigate(r);
        }}
        currentUser={store.currentUser}
        schoolInfo={store.schoolInfo}
        rbacConfig={store.rbacConfig}
        pendingUsersCount={pendingUsersCount}
      />

      <div className="flex-1 flex flex-col pl-14 md:pl-16 min-w-0 overflow-x-clip">
        {store.isDemoMode && (
          <div className="no-print bg-indigo-600 text-white px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs">
            <span className="font-medium">
              <strong>Modo Demonstração:</strong> dados fictícios isolados. Para ver todos os cabeçalhos do Sheets, baixe o Excel ou faça Push autenticado como Admin.
            </span>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  try {
                    const demoSnap = store.getDemoSnapshotForExport();
                    const { tabsExported, rowsExported } = exportSnapshotToExcel(demoSnap);
                    toast.success(
                      `Planilha modelo baixada (${tabsExported} abas, ${rowsExported} linhas demo + índice de cabeçalhos)!`
                    );
                  } catch (err: any) {
                    toast.error(err?.message || 'Erro ao gerar planilha Excel.');
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition whitespace-nowrap inline-flex items-center gap-1"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Modelo Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setDemoPushModalOpen(true)}
                className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition whitespace-nowrap inline-flex items-center gap-1"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>Push Demo p/ Nuvem</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const freshUser = store.enterDemoSandbox('diretor');
                  setSessionUser(freshUser);
                  navigate('/');
                }}
                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold border border-white/25 transition whitespace-nowrap"
              >
                Restaurar Demo
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1 rounded-lg bg-white text-indigo-700 hover:bg-indigo-50 font-bold transition whitespace-nowrap"
              >
                Fazer Login
              </button>
            </div>
          </div>
        )}

        <OfflineIndicator />

        {!store.isDemoMode && store.cloudState.lastError && (() => {
          const sheetsFallbackUrl =
            driveConfig.spreadsheetUrl ||
            'https://drive.google.com/drive/search?q=GUIE_ESCOLAR_DATABASE_SHEETS';
          const driveFallbackUrl =
            driveConfig.folders?.planilhasUrl ||
            driveConfig.folders?.rootUrl ||
            'https://drive.google.com/drive/search?q=SistemaEscolar_DB';
          const hasPendingLocal = getOfflineStorageStatus().pendingDatabaseSync;

          return (
            <div className="no-print bg-rose-50 border-b border-rose-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
              <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0">
                  <span className="font-medium block truncate">
                    <strong>Conexão com o Drive/Sheets oscilou:</strong> {store.cloudState.lastError}
                  </span>
                  <span className="text-[11px] text-rose-800 block">
                    Suas novas alterações continuam salvas localmente neste dispositivo e serão enviadas automaticamente assim que reconectar.
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={store.cloudState.syncing}
                  onClick={async () => {
                    try {
                      if (hasPendingLocal) {
                        await store.pushToCloud({ silent: false });
                        toast.success('Reconectado e alterações locais enviadas para o Google Drive & Sheets!');
                      } else {
                        const res = await store.pullFromCloud(true);
                        toast.success(
                          `Reconectado com sucesso (${res?.appliedCount || 0} coleções sincronizadas)!`
                        );
                      }
                    } catch (err: any) {
                      toast.error(err?.message || 'Falha ao reconectar com o Drive & Sheets.');
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${store.cloudState.syncing ? 'animate-spin' : ''}`} />
                  <span>{hasPendingLocal ? 'Reconectar e Enviar Pendentes' : 'Reconectar Agora'}</span>
                </button>

                <a
                  href={sheetsFallbackUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1 transition"
                  title={
                    driveConfig.spreadsheetUrl
                      ? 'Abrir planilha conectada no Google Sheets'
                      : 'Buscar planilha GUIE_ESCOLAR_DATABASE_SHEETS no Google Drive'
                  }
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Abrir Planilha</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <a
                  href={driveFallbackUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-900 font-bold inline-flex items-center gap-1 transition"
                  title="Abrir pasta do banco de dados no Google Drive"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Abrir Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    try {
                      const snap = store.getFullDatabaseSnapshot();
                      const { tabsExported, rowsExported } = exportSnapshotToExcel(snap);
                      toast.success(
                        `Excel gerado com seus dados atuais (${tabsExported} abas, ${rowsExported} linhas)!`
                      );
                    } catch (err: any) {
                      toast.error(err?.message || 'Não foi possível exportar a planilha local.');
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-900 font-bold inline-flex items-center gap-1 transition"
                  title="Baixar planilha Excel (.xlsx) completa dos dados atuais deste navegador"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel (.xlsx)</span>
                </button>

                {getEffectiveAllowedRoutes(store.currentUser.role).includes('/configuracoes') && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfigInitialTab('dados');
                      navigate('/configuracoes');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 font-bold transition"
                  >
                    Configurações
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {isSimulatingOtherRole && (
          <div className="no-print bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <span className="font-medium">
              Modo visualização ativo: vendo o sistema como{' '}
              <strong>{ROLE_DISPLAY_LABELS[store.currentUser.role] || store.currentUser.role}</strong>. Algumas áreas do menu ficam ocultas nesta simulação.
            </span>
            <button
              type="button"
              onClick={() => {
                store.setCurrentUser(sessionUser);
                navigate('/');
              }}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition whitespace-nowrap"
            >
              Voltar para {ROLE_DISPLAY_LABELS[sessionUser.role]}
            </button>
          </div>
        )}

        {sessionUser.role === 'master' &&
          !onboardingOpen &&
          (userRequiresAdminSetup(sessionUser) ||
            !(authStatus?.driveConnected || localDriveConnected || getEffectiveDriveUrl())) && (
            <div className="no-print bg-indigo-50 border-b border-indigo-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="truncate font-medium">
                  {userRequiresAdminSetup(sessionUser) &&
                  !(authStatus?.driveConnected || localDriveConnected || getEffectiveDriveUrl())
                    ? 'Configuração inicial pendente: conecte o banco de dados e finalize o cadastro do administrador.'
                    : userRequiresAdminSetup(sessionUser)
                    ? 'Finalize o cadastro do administrador para desativar o acesso padrão admin/admin.'
                    : 'Banco de dados em nuvem (Google Drive & Sheets) ainda não conectado.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!(authStatus?.driveConnected || localDriveConnected || getEffectiveDriveUrl()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnboardingStep('database');
                      setOnboardingOpen(true);
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Conectar Banco</span>
                  </button>
                )}
                {userRequiresAdminSetup(sessionUser) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnboardingStep('admin');
                      setOnboardingOpen(true);
                    }}
                    className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Finalizar Cadastro</span>
                  </button>
                )}
              </div>
            </div>
          )}

        <main
          className={`flex-1 w-full mx-auto min-w-0 ${
            currentRoute === '/comercial'
              ? 'max-w-[1920px] px-2.5 sm:px-4 py-2 flex flex-col lg:h-[calc(100vh-65px)] lg:overflow-hidden'
              : currentRoute === '/tarefas'
              ? 'max-w-none px-2.5 sm:px-4 py-2 flex flex-col lg:h-[calc(100vh-65px)] lg:overflow-hidden'
              : 'max-w-none p-2.5 sm:p-4 lg:p-6'
          }`}
        >
        {currentRoute === '/' && (
          <Home
            students={store.students}
            leads={store.leads}
            classes={store.classes}
            preEnrollments={store.preEnrollments}
            billets={store.billets}
            currentUser={store.currentUser}
            schoolInfo={store.schoolInfo}
            pendingUsersCount={pendingUsersCount}
            diagnostics={diagnostics}
            announcements={store.announcements}
            onNavigate={navigate}
            onDeepNavigate={handleDeepNavigate}
            onOpenAiAgent={handleOpenAiAgent}
            onOpenAccessManagement={handleOpenAccessManagement}
            agendaAtivaEnabled={agendaAtivaEnabled}
            canAccessAgendaAtiva={canAccessAgendaAtiva}
            onOpenAgendaAtiva={() => openAgendaAtiva('dashboard')}
          />
        )}

        {currentRoute === '/aluno' && currentStudent && (
          <PortalAluno
            student={currentStudent}
            classes={store.classes}
            grades={store.grades}
            attendance={store.attendance}
            lessonLogs={store.lessonLogs}
            occurrences={store.occurrences}
            billets={store.billets}
            materials={store.studyMaterials}
            announcements={store.announcements}
            documentRequests={store.documentRequests}
            assignments={store.assignments}
            submissions={store.submissions}
            contracts={store.contracts}
            suppressAutoPopup={isSlidePresentationVisible}
            onOpenBillet={(b) => setActiveBillet(b)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onRequestDoc={(stId, stName, docType, notes) =>
              store.createDocumentRequest(stId, stName, docType, notes)
            }
            onSubmitAssignment={(sub) => store.submitAssignment(sub)}
            onOpenContract={(ct) => {
              if (ct.manualSigned) {
                toast.info(
                  `Contrato nº ${ct.contractNumber} registrado como já assinado manualmente.`
                );
                return;
              }
              setActiveContract(ct);
            }}
          />
        )}

        {currentRoute === '/aluno' && !currentStudent && (
          <div className="max-w-xl mx-auto mt-10 bg-white rounded-3xl border border-slate-200 shadow-xs p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto font-black text-lg">
              !
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              Conta ativa — aguardando vínculo de matrícula
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Seu login (<strong>{store.currentUser.name}</strong>) foi aprovado, mas ainda não está vinculado a uma ficha de aluno. Por segurança e privacidade, solicite à secretaria da{' '}
              <strong>{store.schoolInfo.name}</strong> que associe sua conta à sua matrícula em{' '}
              <em>Configurações → Usuários &amp; Acessos</em>.
            </p>
            {store.schoolInfo.phone && (
              <p className="text-xs font-mono text-indigo-700 pt-1">
                Atendimento: {store.schoolInfo.phone}
              </p>
            )}
          </div>
        )}

        {currentRoute === '/familia' && (
          <PortalFamilia
            parentUser={store.currentUser}
            isAdminPreview={isAdminPreview}
            schoolName={store.schoolInfo.name}
            schoolPhone={store.schoolInfo.phone}
            students={store.students}
            classes={store.classes}
            grades={store.grades}
            attendance={store.attendance}
            lessonLogs={store.lessonLogs}
            billets={store.billets}
            announcements={store.announcements}
            documentRequests={store.documentRequests}
            occurrences={store.occurrences}
            assignments={store.assignments}
            submissions={store.submissions}
            contracts={store.contracts}
            suppressAutoPopup={isSlidePresentationVisible}
            onOpenBillet={(b) => setActiveBillet(b)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onRequestDoc={(stId, stName, docType, notes) =>
              store.createDocumentRequest(stId, stName, docType, notes)
            }
            onOpenContract={(ct) => {
              if (ct.manualSigned) {
                toast.info(
                  `Contrato nº ${ct.contractNumber} registrado como já assinado manualmente.`
                );
                return;
              }
              setActiveContract(ct);
            }}
          />
        )}

        {currentRoute === '/secretaria' && (
          <Secretaria
            students={store.students}
            classes={store.classes}
            courses={store.courses}
            coursePackages={store.coursePackages || []}
            teachers={store.teachers}
            colaboradores={store.colaboradores}
            userAccounts={store.userAccounts}
            rooms={store.rooms}
            preEnrollments={store.preEnrollments}
            schoolInfo={store.schoolInfo}
            billets={store.billets}
            grades={store.grades}
            documentRequests={store.documentRequests}
            notificationLogs={store.notificationLogs}
            contracts={store.contracts}
            contractTemplates={store.contractTemplates}
            representatives={store.schoolRepresentatives}
            defaultWitnesses={store.defaultWitnesses}
            onRandomizeWitnesses={() => store.randomizeDefaultWitnesses()}
            onAddStudent={(s, opts) => store.addStudent(s, opts)}
            onUpdateStudent={(id, s) => store.updateStudent(id, s)}
            onDeleteStudent={(id) => store.deleteStudent(id)}
            onAddClass={(c) => store.addClass(c)}
            onUpdateClass={(id, updates) => store.updateClass(id, updates)}
            onDeleteClass={(id) => store.deleteClass(id)}
            onConvertPreEnrollment={(preId, classId) =>
              store.convertPreEnrollmentToStudent(preId, classId)
            }
            onUpdatePreStatus={(id, s) => store.updatePreEnrollmentStatus(id, s)}
            onAddCourse={(c) => store.addCourse(c)}
            onUpdateCourse={(id, updates) => store.updateCourse(id, updates)}
            onDeleteCourse={(id) => store.deleteCourse(id)}
            onAddCoursePackage={(pkg) => store.addCoursePackage(pkg)}
            onUpdateCoursePackage={(id, updates) => store.updateCoursePackage(id, updates)}
            onDeleteCoursePackage={(id) => store.deleteCoursePackage(id)}
            onAddRoom={(r) => store.addRoom(r)}
            onUpdateRoom={(id, updates) => store.updateRoom(id, updates)}
            onDeleteRoom={(id) => store.deleteRoom(id)}
            onUpdateSchoolInfo={(info) => store.updateSchoolInfo(info)}
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onEditStudent={(st) => setSelectedStudentForEdit(st)}
            onTransferStudent={(st) => setStudentLifecycleModal({ student: st, mode: 'transfer' })}
            onSuspendStudent={(st) => setStudentLifecycleModal({ student: st, mode: 'suspend' })}
            onCancelStudent={(st) => setStudentLifecycleModal({ student: st, mode: 'cancel' })}
            onNavigateToExternalForm={() => navigate('/estudante/matricula')}
            onUpdateDocStatus={(id, status, notes) =>
              store.updateDocumentRequestStatus(id, status, notes)
            }
            onRequestDoc={(studentId, studentName, docType, notes) =>
              store.createDocumentRequest(studentId, studentName, docType, notes)
            }
            onOpenWhatsApp={(rec, pho, eml, msg) =>
              setWhatsAppData({ recipient: rec, phone: pho, email: eml, message: msg })
            }
            onOpenStudentContract={(st) => {
              const existing = store.contracts.find((c) => c.studentId === st.id);
              if (existing) {
                if (existing.manualSigned) {
                  toast.info(
                    `Contrato nº ${existing.contractNumber} já marcado como assinado manualmente — abertura do contrato do sistema dispensada.`
                  );
                  return;
                }
                setActiveContract(existing);
              } else {
                const newCt = store.createOfficialContractForStudent(st, { persist: true });
                setActiveContract(newCt);
              }
            }}
            onOpenBillet={(b) => setActiveBillet(b)}
            onSaveContract={(c) => store.saveContract(c)}
            initialTab={secretariaInitialTab}
            tabSyncNonce={tabSyncNonce}
          />
        )}

        {currentRoute === '/comercial' && (
          <Comercial
            leads={store.leads}
            classes={store.classes}
            courses={store.courses}
            students={store.students}
            billets={store.billets}
            contracts={store.contracts}
            colaboradores={store.colaboradores}
            userAccounts={store.userAccounts}
            currentUser={store.currentUser}
            onAddLead={(l) => store.addLead(l)}
            onUpdateLead={(id, updates) => store.updateLead(id, updates)}
            onUpdateLeadStage={(id, stage) => store.updateLeadStage(id, stage)}
            onAddLeadInteraction={(leadId, it) => store.addLeadInteraction(leadId, it)}
            onConvertLeadToStudent={(leadId, classId, closingData) =>
              store.convertLeadToStudent(leadId, classId, closingData)
            }
            onCloseLeadAsWon={(leadId, closingData) =>
              store.closeLeadAsWon(leadId, closingData)
            }
            onOpenWhatsApp={(rec, pho, eml, msg) =>
              setWhatsAppData({ recipient: rec, phone: pho, email: eml, message: msg })
            }
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onOpenBillet={(b) => setActiveBillet(b)}
            agendaAtivaEnabled={agendaAtivaEnabled}
            onOpenAgendaAtiva={() => openAgendaAtiva('crm')}
          />
        )}

        {currentRoute === '/marketing' && (
          <Marketing
            schoolName={store.schoolInfo.name}
            campaigns={store.campaigns}
            courses={store.courses}
            leads={store.leads}
            onAddCampaign={(c) => store.addCampaign(c)}
            onUpdateCampaign={(id, u) => store.updateCampaign(id, u)}
            onSendBulkBroadcast={async (channel, targetGroup, msg, audienceKeys) => {
              const recipients: Array<{ name: string; contact: string }> = [];
              const pickContact = (phone?: string, email?: string) =>
                (channel === 'Email' ? email : phone)?.trim() || '';

              for (const key of audienceKeys) {
                if (key === 'pais') {
                  for (const st of store.students) {
                    const isSelf = Boolean(st.parent?.isSelfResponsible);
                    const contact = isSelf
                      ? pickContact(st.parent?.phone || st.phone, st.parent?.email || st.email)
                      : pickContact(st.parent?.phone, st.parent?.email);
                    if (contact) {
                      recipients.push({
                        name: st.parent?.name || `Responsável de ${st.name}`,
                        contact,
                      });
                    }
                  }
                } else if (key === 'alunos') {
                  for (const st of store.students) {
                    const contact = pickContact(st.phone, st.email);
                    if (contact) recipients.push({ name: st.name, contact });
                  }
                } else if (key === 'professores') {
                  for (const t of store.teachers) {
                    const contact = pickContact(t.phone, t.email);
                    if (contact) recipients.push({ name: t.name, contact });
                  }
                } else if (key === 'colaboradores') {
                  for (const c of store.colaboradores) {
                    const contact = pickContact(c.phone, c.email);
                    if (contact) recipients.push({ name: c.name, contact });
                  }
                } else if (key === 'leads') {
                  for (const l of store.leads) {
                    if (l.statusLead === 'excluido') continue;
                    const contact = pickContact(l.phone, l.email);
                    if (contact) recipients.push({ name: l.name, contact });
                  }
                }
              }

              if (recipients.length === 0) {
                store.sendAutomatedNotification(channel, targetGroup, msg, {
                  status: 'Falha',
                  errorMessage: 'Nenhum contato válido encontrado para o público selecionado.',
                });
                return {
                  ok: false,
                  sentCount: 0,
                  queuedCount: 0,
                  failedCount: 0,
                  error: 'Nenhum contato válido encontrado para o público selecionado.',
                };
              }

              const res = await sendNotificationViaServer({
                channel,
                schoolName: store.schoolInfo.name,
                subject: `Comunicado - ${store.schoolInfo.name}`,
                message: msg,
                recipients,
                queueIfOffline: true,
              });

              const status = res.requiresExternalConfig
                ? 'Registrado (Manual)'
                : (res.sentCount || 0) > 0
                ? 'Enviado'
                : (res.queuedCount || 0) > 0
                ? 'Na fila'
                : 'Falha';

              store.sendAutomatedNotification(channel, targetGroup, msg, {
                status,
                errorMessage: res.error,
              });

              return res;
            }}
            onNavigateToExternalPortal={() => navigate('/estudante/matricula')}
            agendaAtivaEnabled={agendaAtivaEnabled}
            onOpenAgendaAtiva={(tab) => openAgendaAtiva(tab || 'eventos')}
            announcements={store.announcements}
            currentAuthorName={store.currentUser?.name || 'Marketing & Comunicação'}
            onAddAnnouncement={(ann) => store.addAnnouncement(ann)}
            onUpdateAnnouncement={(id, patch) => store.updateAnnouncement(id, patch)}
            onDeleteAnnouncement={(id) => store.deleteAnnouncement(id)}
          />
        )}

        {currentRoute === '/professores' && (
          <Professores
            classes={store.classes}
            students={store.students}
            teachers={store.teachers}
            colaboradores={store.colaboradores}
            courses={store.courses}
            attendance={store.attendance}
            grades={store.grades}
            lessonLogs={store.lessonLogs}
            occurrences={store.occurrences}
            currentUser={store.currentUser}
            subjects={store.subjects}
            assignments={store.assignments}
            submissions={store.submissions}
            studyMaterials={store.studyMaterials}
            pontos={store.pontos}
            schoolInfo={store.schoolInfo}
            teacherDiaryClosings={store.teacherDiaryClosings}
            announcements={store.announcements}
            onSaveAttendance={(record) => store.saveAttendance(record)}
            onSaveGrade={(g) => store.saveGrade(g)}
            onDeleteGrade={(id) => store.deleteGrade(id)}
            onAddLessonLog={(l) => store.addLessonLog(l)}
            onUpdateLessonLog={(id, u) => store.updateLessonLog(id, u)}
            onDeleteLessonLog={(id) => store.deleteLessonLog(id)}
            onSaveTeacherDiaryClosing={(doc) => store.saveTeacherDiaryClosing(doc)}
            onDeleteTeacherDiaryClosing={(id) => store.deleteTeacherDiaryClosing(id)}
            onAddOccurrence={(occ) => store.addOccurrence(occ)}
            onDeleteOccurrence={(id) => store.deleteOccurrence(id)}
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onAddSubject={(s) => store.addSubject(s)}
            onDeleteSubject={(id) => store.deleteSubject(id)}
            onAddAssignment={(a) => store.addAssignment(a)}
            onDeleteAssignment={(id) => store.deleteAssignment(id)}
            onAddStudyMaterial={(m) => store.addStudyMaterial(m)}
            onDeleteStudyMaterial={(id) => store.deleteStudyMaterial(id)}
            onGradeSubmission={(id, score, fb, evalBy) => store.gradeSubmission(id, score, fb, evalBy)}
            onUpdateStudent={(id, updates) => store.updateStudent(id, updates)}
            onUpdateClass={(id, updates) => store.updateClass(id, updates)}
            onUpdateSchoolInfo={(info) => store.updateSchoolInfo(info)}
            onIniciarPontoTurma={(colabId, colabNome, classId, className, start, end) =>
              store.iniciarPontoTurma(colabId, colabNome, classId, className, start, end)
            }
            onFinalizarPontoTurma={(pontoId, end) => store.finalizarPontoTurma(pontoId, end)}
            initialTab={professoresInitialTab}
            tabSyncNonce={tabSyncNonce}
          />
        )}

        {currentRoute === '/rh' && (
          <GuieRhModule
            initialLegacyTab={rhInitialTab}
            tabSyncNonce={tabSyncNonce}
            legacyProps={{
              colaboradores: store.colaboradores,
              pontos: store.pontos,
              pontoAdjustments: store.pontoAdjustments,
              ocorrenciasRH: store.ocorrenciasRH,
              cargosRH: store.cargosRH,
              schoolInfo: store.schoolInfo,
              classes: store.classes,
              contracts: store.contracts,
              leads: store.leads,
              currentUser: store.currentUser,
              onAddColaborador: (c) => store.addColaborador(c),
              onUpdateColaborador: (id, u) => store.updateColaborador(id, u),
              onDeleteColaborador: (id) => store.deleteColaborador(id),
              onRegistrarPontoManual: (p) => store.registrarPontoManual(p),
              onAjustarPontoGestor: (id, adj) => store.ajustarPontoGestor(id, adj),
              onAddOcorrenciaRH: (o) => store.addOcorrenciaRH(o),
              onUpdateOcorrenciaRH: (id, u) => store.updateOcorrenciaRH(id, u),
              onDeleteOcorrenciaRH: (id) => store.deleteOcorrenciaRH(id),
              onAddCargoRH: (c) => store.addCargoRH(c),
              onUpdateCargoRH: (id, u) => store.updateCargoRH(id, u),
              onDeleteCargoRH: (id) => store.deleteCargoRH(id),
              onRestoreBasicCargosRH: () => store.restoreBasicCargosRH(),
              onIniciarPausaPonto: (pId, tipo, mot) => store.iniciarPausaPonto(pId, tipo, mot),
              onFinalizarPausaPonto: (pId, pausaId) => store.finalizarPausaPonto(pId, pausaId),
              onFecharPontoColaborador: (pId, end, notes) => store.fecharPontoColaborador(pId, end, notes),
              onUpdateSchoolInfo: (info) => store.updateSchoolInfo(info),
              onReviewPontoAdjustment: (reqId, decision, rev, opts) =>
                store.reviewPontoAdjustment(reqId, decision, rev, opts),
              onEditPontoFullAdmin: (pId, updates) => store.editPontoFullAdmin(pId, updates),
              onDeletePonto: (pId) => store.deletePonto(pId),
              onUpdateColaboradorHourBank: (cId, min, opts) =>
                store.updateColaboradorHourBank(cId, min, opts),
              employeeDocuments: store.rhDocuments || [],
              onAddEmployeeDocument: (docData) => store.addEmployeeDocument(docData),
              onDeleteEmployeeDocument: (docId) => store.deleteEmployeeDocument(docId),
              onOpenStandalonePonto: () => navigate('/ponto'),
              financialAccounts: store.financialAccounts,
              onPostPayrollToFinance: (monthRef, totalAmount, description, contaId) =>
                store.postMonthlyPayrollToFinance(monthRef, totalAmount, description, contaId),
              currentUserId: sessionUser?.id || store.currentUser.id,
              userAccounts: store.userAccounts || [],
              inviteLinks: store.inviteLinks || [],
              onUpdateAuthCollections: (payload) => store.setAuthCollections(payload, true),
              initialTab: rhInitialTab,
              tabSyncNonce: tabSyncNonce,
            }}
          />
        )}

        {currentRoute === '/ponto' && (
          <ControleJornadaWorkspace
            currentUser={store.currentUser}
            colaboradores={store.colaboradores}
            cargosRH={store.cargosRH}
            pontos={store.pontos}
            pontoAdjustments={store.pontoAdjustments}
            employeeDocuments={store.rhDocuments || []}
            rooms={store.rooms}
            classes={store.classes}
            teachers={store.teachers}
            events={store.events}
            schoolInfo={store.schoolInfo}
            workSchedules={store.workSchedules || []}
            authorizedDevices={store.authorizedDevices || []}
            deviceChangeRequests={store.deviceChangeRequests || []}
            teacherSubstitutions={store.teacherSubstitutions || []}
            pedagogicalExecutions={store.pedagogicalExecutions || []}
            pontoOccurrences={store.pontoOccurrences || []}
            pontoAuditLogs={store.pontoAuditLogs || []}
            monthlyPontoClosings={store.monthlyPontoClosings || []}
            onRegistrarPonto={(p) => store.registrarPontoManual(p)}
            onFecharPonto={(pId, end, notes) => store.fecharPontoColaborador(pId, end, notes)}
            onIniciarPausa={(pId, tipo, mot) => store.iniciarPausaPonto(pId, tipo, mot)}
            onFinalizarPausa={(pId, pausaId) => store.finalizarPausaPonto(pId, pausaId)}
            onSubmitPontoAdjustment={(req) => store.submitPontoAdjustment(req)}
            onMarkDocumentViewed={(docId) => store.markEmployeeDocumentViewed(docId)}
            onSignEmployeeDocument={(docId, payload) => store.signEmployeeDocument(docId, payload)}
            onOpenInstallModal={() => setIsInstallModalOpen(true)}
            onOpenAdminRH={
              ['master', 'socio', 'diretor', 'secretaria'].includes(store.currentUser.role) ||
              (store.currentUser.secondaryRoles || []).some((r) =>
                ['socio', 'diretor', 'secretaria'].includes(r)
              )
                ? () => navigate('/rh')
                : undefined
            }
            onIniciarPontoGeral={(p) => store.iniciarPontoGeral(p)}
            onTrocarFuncaoPontoComCorrecao={(p) => store.trocarFuncaoPontoComCorrecao(p)}
            onGenerateGeneralQrToken={(unitName, opts) => store.generateGeneralQrToken(unitName, opts)}
            onGenerateRoomQrToken={(rId, opts) => store.generateRoomQrToken(rId, opts)}
            onOpenPedagogicalClassWithQr={(p) => store.openPedagogicalClassWithQr(p)}
            onOpenPedagogicalClassWithContingency={(p) =>
              store.openPedagogicalClassWithContingency(p)
            }
            onMarkPontoOfflineSynced={(items) => store.markPontoOfflineSynced(items)}
            onClosePedagogicalClass={(p) => store.closePedagogicalClass(p)}
            onMarkForgottenClosingsPending={() => store.markForgottenClosingsPending()}
            onAddWorkSchedule={(s) => store.addWorkSchedule(s)}
            onUpdateWorkSchedule={(id, u) => store.updateWorkSchedule(id, u)}
            onDeleteWorkSchedule={(id) => store.deleteWorkSchedule(id)}
            onUpdateColaborador={(id, u) => store.updateColaborador(id, u)}
            onUpdateSchoolInfo={(info) => store.updateSchoolInfo(info)}
            onAuthorizeDevice={(p) => store.authorizeDeviceForColaborador(p)}
            onRevokeDevice={(id, by, reason) => store.revokeAuthorizedDevice(id, by, reason)}
            onSubmitDeviceChangeRequest={(req) => store.submitDeviceChangeRequest(req)}
            onReviewDeviceChangeRequest={(id, dec, rev, notes) =>
              store.reviewDeviceChangeRequest(id, dec, rev, notes)
            }
            onCreateTeacherSubstitution={(sub) => store.createTeacherSubstitution(sub)}
            onReviewTeacherSubstitution={(id, dec, rev, notes) =>
              store.reviewTeacherSubstitution(id, dec, rev, notes)
            }
            onReviewPontoAdjustment={(reqId, dec, rev, opts) =>
              store.reviewPontoAdjustment(reqId, dec, rev, opts)
            }
            onAddPontoOccurrence={(occ) => store.addPontoOccurrence(occ)}
            onJustifyPontoOccurrence={(id, j) => store.justifyPontoOccurrence(id, j)}
            onReviewPontoOccurrence={(id, dec, rev, opts) =>
              store.reviewPontoOccurrence(id, dec, rev, opts)
            }
            onCloseMonthlyPonto={(m, cId, by, notes) =>
              store.closeMonthlyPontoForColaborador(m, cId, by, notes)
            }
          />
        )}

        {currentRoute === '/adm' && (
          <Administration
            billets={store.billets}
            transactions={store.transactions}
            contracts={store.contracts}
            students={store.students}
            schoolInfo={store.schoolInfo}
            onOpenBillet={(b) => setActiveBillet(b)}
            onOpenContract={(ct) => {
              if (ct.manualSigned) {
                toast.info(
                  `Contrato nº ${ct.contractNumber} registrado como já assinado manualmente.`
                );
                return;
              }
              setActiveContract(ct);
            }}
            onWriteOffBillet={(bId, method, amt) => store.writeOffBillet(bId, method, amt)}
            onAddTransaction={(t) => store.addTransaction(t)}
            initialTab={admInitialTab}
            tabSyncNonce={tabSyncNonce}
          />
        )}

        {currentRoute === '/financeiro' && (
          <FinanceiroPage onBackToDashboard={() => navigate('/adm')} />
        )}

        {currentRoute === '/tarefas' && <GuieTasksModule />}

        {currentRoute === '/configuracoes' && (
          <Configuracoes
            onNavigate={navigate}
            initialTab={configInitialTab}
            currentUserId={sessionUser.id}
            sessionRole={sessionUser.role}
            onOpenInstallPopup={() => setIsInstallModalOpen(true)}
            onCurrentUserUpdated={(updated) => {
              setSessionUser(updated);
              store.setCurrentUser(updated);
            }}
            onLogout={handleLogout}
          />
        )}
      </main>


      {/* Global Modals */}
      {activeBillet && (
        <BilletModal
          billet={activeBillet}
          schoolInfo={store.schoolInfo}
          financialAccounts={store.financialAccounts}
          onClose={() => setActiveBillet(null)}
          onWriteOff={(bId, method, amt, contaId) => store.writeOffBillet(bId, method, amt, contaId)}
        />
      )}

      {activeContract && (
        <ContractViewModal
          contract={store.contracts.find((c) => c.id === activeContract.id) || activeContract}
          schoolInfo={store.schoolInfo}
          representatives={store.schoolRepresentatives || []}
          defaultWitnesses={store.defaultWitnesses || []}
          currentUserRole={store.currentUser.role}
          guieSignAudits={store.guieSignAudits || []}
          onClose={() => setActiveContract(null)}
          onUpdateWitnesses={(cId, ids, snaps) => store.updateContractWitnesses(cId, ids, snaps)}
          onRandomizeWitnesses={() => store.randomizeDefaultWitnesses()}
          onOpenGuieSign={(ct) => {
            setActiveContract(null);
            setGuieSignContract(ct);
          }}
          onCreateNewVersion={(id) => {
            const next = store.createNewContractVersion(id, store.currentUser.name);
            if (next) setActiveContract(next);
          }}
          onUpdateEmailLogs={(id, logs) => store.updateGuieSignEmailLogs(id, logs)}
          onUpdateFingerprintCard={(id, card) => store.updateContractFingerprintCard(id, card)}
          onSignClient={(id, sig, name) => {
            store.signContractClient(id, sig, name);
            setActiveContract((prev) =>
              prev && prev.id === id
                ? {
                    ...prev,
                    signatureDataUrl: sig,
                    signedByName: name,
                    signedAt: new Date().toISOString(),
                    status: prev.schoolSignatureDataUrl ? 'Assinado' : 'Pendente',
                  }
                : prev
            );
          }}
          onSignSchool={(id, sig, name) => {
            store.signContractSchool(id, sig, name);
            setActiveContract((prev) =>
              prev && prev.id === id
                ? {
                    ...prev,
                    schoolSignatureDataUrl: sig,
                    schoolSignedByName: name,
                    schoolSignedAt: new Date().toISOString(),
                    status: prev.signatureDataUrl ? 'Assinado' : 'Pendente',
                  }
                : prev
            );
          }}
          onOpenCreateAddendum={(ct) => setAddendumContract(ct)}
          onSignAddendum={(cId, addId, target, sig, name) => {
            const updatedAddendum = store.signContractAddendum(cId, addId, target, sig, name);
            if (updatedAddendum) {
              setActiveContract((prev) =>
                prev && prev.id === cId
                  ? {
                      ...prev,
                      addendums: (prev.addendums || []).map((ad) =>
                        ad.id === updatedAddendum.id ? updatedAddendum : ad
                      ),
                    }
                  : prev
              );
            }
          }}
        />
      )}

      {addendumContract && (
        <ContractAddendumModal
          contract={
            store.contracts.find((c) => c.id === addendumContract.id) || addendumContract
          }
          student={store.students.find((s) => s.id === addendumContract.studentId)}
          courses={store.courses}
          coursePackages={store.coursePackages || []}
          classes={store.classes}
          schoolInfo={store.schoolInfo}
          onSaveAddendum={(cId, input, opts) => {
            const createdAddendum = store.addContractAddendum(cId, input, opts);
            if (createdAddendum) {
              setActiveContract((prev) =>
                prev && prev.id === cId
                  ? {
                      ...prev,
                      addendums: [...(prev.addendums || []), createdAddendum],
                    }
                  : prev
              );
              const extraCount = opts?.generateExtraBillets
                ? Math.max(0, Math.round(Number(input.additionalInstallments || 0)))
                : 0;
              const extraMsg =
                extraCount > 0 ? ` e ${extraCount} parcela(s) extra(s) gerada(s)` : '';
              toast.success(
                `${createdAddendum.title} salvo${extraMsg}! Contrato e assinaturas originais mantidos intactos.`
              );
            }
            setAddendumContract(null);
          }}
          onClose={() => setAddendumContract(null)}
        />
      )}

      {guieSignContract && (
        <GuieSignModal
          contract={guieSignContract}
          student={store.students.find((s) => s.id === guieSignContract.studentId)}
          schoolInfo={store.schoolInfo}
          representatives={store.schoolRepresentatives || []}
          defaultWitnesses={store.defaultWitnesses || []}
          onUpdateWitnesses={(cId, ids, snaps) => store.updateContractWitnesses(cId, ids, snaps)}
          onCompleted={(cId, record, sigUrl, extra) => {
            const updated = store.completeGuieSignContract(cId, record, sigUrl, extra);
            if (updated) {
              setActiveContract(updated);
            }
          }}
          onSaveAudit={(entry) => store.saveGuieSignAudit(entry)}
          onUpdateEmailLogs={(cId, logs) => store.updateGuieSignEmailLogs(cId, logs)}
          onClose={() => {
            const latest = store.contracts.find((c) => c.id === guieSignContract.id);
            setGuieSignContract(null);
            if (latest) setActiveContract(latest);
          }}
        />
      )}

      {selectedStudentForDetails && (
        <StudentDetailsModal
          student={
            store.students.find((s) => s.id === selectedStudentForDetails.id) ||
            selectedStudentForDetails
          }
          billets={store.billets}
          grades={store.grades}
          schoolInfo={store.schoolInfo}
          onClose={() => setSelectedStudentForDetails(null)}
          onOpenBillet={(b) => setActiveBillet(b)}
          onGenerateDeclaration={(st) => {
            setSelectedStudentForDetails(null);
            setSelectedStudentForDeclaration(st);
          }}
          onEditStudent={(st) => {
            setSelectedStudentForDetails(null);
            setSelectedStudentForEdit(st);
          }}
          onTransferStudent={(st) => setStudentLifecycleModal({ student: st, mode: 'transfer' })}
          onSuspendStudent={(st) => setStudentLifecycleModal({ student: st, mode: 'suspend' })}
          onCancelStudent={(st) => setStudentLifecycleModal({ student: st, mode: 'cancel' })}
        />
      )}

      {selectedStudentForDeclaration && (
        <StudentDeclarationModal
          student={selectedStudentForDeclaration}
          schoolInfo={store.schoolInfo}
          onClose={() => setSelectedStudentForDeclaration(null)}
        />
      )}

      {selectedStudentForEdit && (
        <EditStudentModal
          student={selectedStudentForEdit}
          classes={store.classes}
          courses={store.courses}
          coursePackages={store.coursePackages || []}
          contracts={store.contracts}
          billets={store.billets}
          schoolInfo={store.schoolInfo}
          colaboradores={store.colaboradores}
          userAccounts={store.userAccounts}
          representatives={store.schoolRepresentatives}
          onClose={() => setSelectedStudentForEdit(null)}
          onSave={(id, updates) => store.updateStudent(id, updates)}
          onUpdateClass={(classId, updates) => store.updateClass(classId, updates)}
          onUpdateContract={(contractId, updates) =>
            store.updateContractDetails(contractId, updates)
          }
          onCreateContractVersion={(contractId, createdBy) =>
            store.createNewContractVersion(contractId, createdBy)
          }
          onCreateContractForStudent={(st) =>
            store.createOfficialContractForStudent(st, { persist: true })
          }
          onOpenContractAddendum={(ct) => setAddendumContract(ct)}
          onAddModuleToCourse={(courseIdOrName, moduleName) =>
            store.addCourseModule(courseIdOrName, moduleName)
          }
        />
      )}

      {studentLifecycleModal && (
        <StudentLifecycleModal
          open={true}
          mode={studentLifecycleModal.mode}
          student={
            store.students.find((s) => s.id === studentLifecycleModal.student.id) ||
            studentLifecycleModal.student
          }
          classes={store.classes}
          billets={store.billets}
          contracts={store.contracts}
          onClose={() => setStudentLifecycleModal(null)}
          onTransferClass={(params) => store.transferStudentClass(params)}
          onSuspendStudent={(params) => store.suspendStudent(params)}
          onReactivateStudent={(params) => store.reactivateStudent(params)}
          onCancelEnrollment={(params) => store.cancelStudentEnrollment(params)}
        />
      )}

      {whatsAppData && (
        <WhatsAppNotificationModal
          schoolName={store.schoolInfo.name}
          defaultRecipient={whatsAppData.recipient}
          defaultPhone={whatsAppData.phone}
          defaultEmail={whatsAppData.email}
          presetMessage={whatsAppData.message}
          onClose={() => setWhatsAppData(null)}
          onSend={(channel, recipient, message, meta) => {
            store.sendAutomatedNotification(channel, recipient, message, meta);
          }}
        />
      )}

        <footer className="no-print bg-white border-t border-slate-200 py-4 px-4 sm:px-6 text-center text-xs text-slate-500">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <p>
              <strong>{store.schoolInfo.name}</strong> • CNPJ {store.schoolInfo.cnpj}
            </p>
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/estudante/matricula')}
                className="text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Portal de Matrícula Externa
              </button>
              <span>•</span>
              <span className="text-slate-400">GUIE &amp; Sistema Escolar Integrados</span>
            </div>
          </div>
        </footer>
      </div>
      <GlobalAiAgentDrawer
        open={aiDrawerOpen}
        pendingPrompt={aiPendingPrompt}
        diagnostics={diagnostics}
        buildContextSnapshot={() =>
          buildAiAgentContextSnapshot(
            {
              schoolInfo: store.schoolInfo,
              students: store.students,
              classes: store.classes,
              preEnrollments: store.preEnrollments,
              billets: store.billets,
              transactions: store.transactions,
              financialAccounts: store.financialAccounts,
              contracts: store.contracts,
              attendance: store.attendance,
              grades: store.grades,
              documentRequests: store.documentRequests,
              leads: store.leads,
              occurrences: store.occurrences,
              submissions: store.submissions,
              colaboradores: store.colaboradores,
              ocorrenciasRH: store.ocorrenciasRH,
              pontoAdjustments: store.pontoAdjustments,
              userAccounts: store.userAccounts,
              events: store.events,
              tasks: store.tasks,
            },
            diagnostics,
            store.currentUser,
            effectiveAllowedRoutes,
            currentRoute
          )
        }
        onDeepNavigate={handleDeepNavigate}
        onExecuteProposedAction={handleExecuteAiAction}
        onClose={() => setAiDrawerOpen(false)}
      />
      <FirstOpenInstallModal
        schoolInfo={store.schoolInfo}
        forceOpen={isInstallModalOpen}
        onCloseManual={() => setIsInstallModalOpen(false)}
      />

      {sessionUser.role === 'master' && (
        <DatabaseInstallerModal
          open={onboardingOpen}
          mode="onboarding"
          initialStep={onboardingStep}
          databaseAlreadyConnected={Boolean(
            authStatus?.driveConnected || localDriveConnected || getEffectiveDriveUrl()
          )}
          needsAdminSetup={userRequiresAdminSetup(sessionUser)}
          requiresAdminPasscode={Boolean(authStatus?.requiresAdminPasscode)}
          onClose={() => {
            setOnboardingOpen(false);
            try {
              window.sessionStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
            } catch {
              // ignore
            }
          }}
          onInstalled={async () => {
            const effectiveUrl = getEffectiveDriveUrl();
            setLocalDriveConnected(Boolean(effectiveUrl));
            await refreshAuthStatus();
            if (effectiveUrl) {
              try {
                const res = await store.switchDatabaseConnection(effectiveUrl, { mode: 'auto' });
                if (res.cloudHasData) {
                  toast.success(
                    `Dados reais da escola carregados do Google Drive/Sheets (${res.appliedCount} registros)!`
                  );
                }
              } catch (err: any) {
                toast.error(
                  err?.message ||
                    'URL conectada, mas não foi possível carregar os dados da nuvem.'
                );
              }
            } else {
              store.resetBootstrapLock();
              await store.bootstrapFromCloud().catch((err: any) => {
                toast.error(err?.message || 'Não foi possível carregar os dados da nuvem.');
              });
            }
            store.startCloudLiveSync(30000);
          }}
          onAdminCompleted={async ({ user, userAccounts, inviteLinks }) => {
            setSessionUser(user);
            store.setCurrentUser(user);
            if (userAccounts || inviteLinks) {
              store.setAuthCollections({ userAccounts, inviteLinks }, true);
            }
            await refreshAuthStatus();
          }}
        />
      )}
      {demoPushModalOpen && store.isDemoMode && (
        <DemoPushAuthModal
          onClose={() => setDemoPushModalOpen(false)}
          onDownloadExcel={() => {
            try {
              const demoSnap = store.getDemoSnapshotForExport();
              const { tabsExported, rowsExported } = exportSnapshotToExcel(demoSnap);
              toast.success(
                `Modelo Excel baixado (${tabsExported} abas, ${rowsExported} linhas demo + índice de cabeçalhos)!`
              );
            } catch (err: any) {
              toast.error(err?.message || 'Erro ao gerar planilha Excel.');
            }
          }}
          onAuthenticatedAndPush={async ({
            user,
            userAccounts,
            inviteLinks,
            driveConnected,
            hasUrl,
          }) => {
            store.exitDemoSandbox();
            setDemoPushModalOpen(false);
            setSessionExpiredBanner(null);
            setSessionUser(user);
            store.setCurrentUser(user);
            if (userAccounts || inviteLinks) {
              store.setAuthCollections({ userAccounts, inviteLinks }, true);
            }
            const connected = Boolean(driveConnected || hasUrl || getEffectiveDriveUrl());
            setLocalDriveConnected(connected);

            const res = await store.seedDemoData({ syncCloud: connected });
            if (res.cloudSynced) {
              toast.success(
                `Dados demo enviados para o Google Sheets! ${res.collectionsSynced || 42} abas (${res.rowsWritten || 0} linhas) preenchidas com cabeçalhos.`
              );
            } else if (res.warning) {
              toast.warning(
                `Dados demo carregados localmente. Aviso da nuvem: ${res.warning}`
              );
            } else {
              toast.info(
                'Dados demo carregados! Cole a URL do Google Apps Script abaixo e clique em "Enviar para Nuvem (Push Agora)".'
              );
            }

            setConfigInitialTab('dados');
            navigate('/configuracoes');
          }}
        />
      )}
      <LoginAnnouncementsSlideModal
        isOpen={isSlidePresentationVisible}
        announcements={presentationSlides}
        userKey={presentationUserKey}
        userName={store.currentUser.name}
        onConfirmClose={() => setLoginAnnouncementsOpen(false)}
      />
    </div>
  );
}
