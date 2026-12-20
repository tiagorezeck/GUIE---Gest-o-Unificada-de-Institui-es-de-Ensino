import React, { useState, useEffect } from 'react';
import {
  Settings,
  Layers,
  ShieldCheck,
  Database,
  CheckCircle2,
  XCircle,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  AlertTriangle,
  Lock,
  Unlock,
  Sliders,
  Check,
  Search,
  Sparkles,
  School,
  FileSpreadsheet,
  Users,
  GraduationCap,
  TrendingUp,
  Megaphone,
  DollarSign,
  UserCheck,
  Cloud,
  CloudUpload,
  CloudDownload,
  KeyRound,
  ExternalLink,
  Copy,
  Pin,
  History,
  RotateCcw,
  Eye,
  EyeOff,
  FolderOpen,
  Save,
  HardDrive,
  FolderCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSchoolStore } from '../../services/store';
import { APPS_SCRIPT_SOURCE_CODE } from '../../services/appsScriptTemplate';
import { exportSnapshotToExcel } from '../../utils/sheetsTemplateExport';
import {
  configureDriveApiSecret,
  createDriveCheckpoint,
  DriveEngineConfig,
  DriveFileEntry,
  getDriveConfig,
  getEffectiveDriveUrl,
  getRuntimeServerConfig,
  getSavedDrives,
  listDriveFiles,
  normalizeGasUrl,
  removeSavedDriveProfile,
  restoreDriveCheckpoint,
  saveAndPinDriveProfile,
  saveDriveConfig,
  saveServerConfigOnBackend,
  SavedDriveProfile,
  selectSavedDriveProfile,
  subscribeDriveConfig,
  subscribeRuntimeConfig,
  testDriveConnection,
  validateGasUrlClient,
} from '../../services/driveDatabase';
import {
  disconnectDesktopFolder,
  downloadFileSmart,
  flushOfflineQueue,
  LocalArtifactFileEntry,
  LocalArtifactFolder,
  LocalBackupRecord,
  OFFLINE_CATEGORIES,
  pickLocalDesktopFolder,
  reauthorizeDesktopFolder,
  useOfflineStorageStatus,
} from '../../services/offlineStorage';
import { UserAccessManagementTab } from './UserAccessManagementTab';
import { DirectDeviceLinkPanel } from './DirectDeviceLinkPanel';
import { SchoolSettingsTab } from './SchoolSettingsTab';
import { forgetTrustedDevice, syncAuthStoreToDrive } from '../../services/authService';

export type ConfigTabId = 'modulos' | 'rbac' | 'dados' | 'acessos' | 'escola';

interface ConfiguracoesProps {
  onNavigate?: (route: string) => void;
  initialTab?: ConfigTabId | 'bd';
  currentUserId?: string;
  sessionRole?: import('../../types').UserProfile['role'];
  onOpenInstallPopup?: () => void;
  onCurrentUserUpdated?: (user: import('../../types').UserProfile) => void;
  onLogout?: () => Promise<void> | void;
}

interface ModuleToggle {
  id: string;
  category: 'core' | 'comercial' | 'secretaria' | 'pedagogico' | 'financeiro' | 'portais';
  name: string;
  description: string;
  enabled: boolean;
  route?: string;
}

interface RolePermission {
  roleId: string;
  roleName: string;
  modules: Record<string, boolean>;
}

const normalizeConfigTab = (tab?: string): ConfigTabId => {
  if (tab === 'bd' || tab === 'dados') return 'dados';
  if (tab === 'rbac' || tab === 'acessos' || tab === 'escola') return tab;
  return 'modulos';
};

export const Configuracoes: React.FC<ConfiguracoesProps> = ({
  onNavigate,
  initialTab,
  currentUserId,
  sessionRole,
  onOpenInstallPopup,
  onCurrentUserUpdated,
  onLogout,
}) => {
  const store = useSchoolStore();
  const effectiveRole = sessionRole || store.currentUser.role;
  const isMaster = effectiveRole === 'master';
  const safeNormalizeTab = (tab?: string): ConfigTabId => {
    const normalized = normalizeConfigTab(tab);
    if (normalized === 'dados' && !isMaster) {
      return effectiveRole === 'diretor' || effectiveRole === 'socio' ? 'escola' : 'modulos';
    }
    return normalized;
  };
  const [activeTab, setActiveTab] = useState<ConfigTabId>(() => safeNormalizeTab(initialTab));
  const [searchTerm, setSearchTerm] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [isSeedConfirmOpen, setIsSeedConfirmOpen] = useState(false);
  const [isEmptyPushPromptOpen, setIsEmptyPushPromptOpen] = useState(false);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetConfirmInput, setResetConfirmInput] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetWipeFiles, setResetWipeFiles] = useState(true);
  const [resetWipeCheckpoints, setResetWipeCheckpoints] = useState(true);
  const [resetWipeBackups, setResetWipeBackups] = useState(true);
  const [resetKeepSchoolInfo, setResetKeepSchoolInfo] = useState(false);
  const [resetWipeUsers, setResetWipeUsers] = useState(true);

  React.useEffect(() => {
    if (initialTab) setActiveTab(safeNormalizeTab(initialTab));
  }, [initialTab, isMaster, effectiveRole]);

  React.useEffect(() => {
    if (!isMaster && activeTab === 'dados') {
      setActiveTab(effectiveRole === 'diretor' || effectiveRole === 'socio' ? 'escola' : 'modulos');
    }
  }, [isMaster, activeTab, effectiveRole]);

  // Google Workspace Engine v2.3-Cloud State
  const [driveConfig, setDriveConfig] = useState<DriveEngineConfig>(() => getDriveConfig());
  const [runtimeInfo, setRuntimeInfo] = useState(() => getRuntimeServerConfig());
  const [appsScriptUrl, setAppsScriptUrl] = useState(() => getDriveConfig().webappUrl);
  const [apiTokenInput, setApiTokenInput] = useState(() => getDriveConfig().apiToken || '');
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [isTestingAppsScript, setIsTestingAppsScript] = useState(false);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [isApplyingSecret, setIsApplyingSecret] = useState(false);
  const offlineStatus = useOfflineStorageStatus();
  const [isPickingFolder, setIsPickingFolder] = useState(false);
  const [isFlushingOffline, setIsFlushingOffline] = useState(false);
  const [isPullConfirmOpen, setIsPullConfirmOpen] = useState(false);
  const [showAppsScriptModal, setShowAppsScriptModal] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileEntry[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [pendingRestoreFile, setPendingRestoreFile] = useState<string | null>(null);
  const [savedDrives, setSavedDrives] = useState<SavedDriveProfile[]>(() => getSavedDrives());
  const [profileLabelInput, setProfileLabelInput] = useState('');
  const [serverReadOnlyNotice, setServerReadOnlyNotice] = useState<string | null>(null);
  const [localBackups, setLocalBackups] = useState<LocalBackupRecord[]>([]);
  const [localArtifacts, setLocalArtifacts] = useState<LocalArtifactFileEntry[]>([]);
  const [isLoadingLocalBackups, setIsLoadingLocalBackups] = useState(false);
  const [isSyncingLocalSheets, setIsSyncingLocalSheets] = useState(false);
  const [isRestoringLocalBackup, setIsRestoringLocalBackup] = useState(false);
  const [pendingLocalRestoreId, setPendingLocalRestoreId] = useState<string | null>(null);
  const [pendingArtifactRestore, setPendingArtifactRestore] = useState<string | null>(null);
  const [pendingDeleteLocalId, setPendingDeleteLocalId] = useState<string | null>(null);
  const [localBackupLabelInput, setLocalBackupLabelInput] = useState('');
  const [localCheckpointLabelInput, setLocalCheckpointLabelInput] = useState('');
  const [localBackupPushToCloud, setLocalBackupPushToCloud] = useState(true);

  React.useEffect(() => {
    const unsubCfg = subscribeDriveConfig(() => {
      const next = getDriveConfig();
      setDriveConfig(next);
      if (next.webappUrl) {
        setAppsScriptUrl((prev) => (prev !== next.webappUrl ? next.webappUrl : prev));
      }
    });
    const unsubRt = subscribeRuntimeConfig(() => {
      const rt = getRuntimeServerConfig();
      setRuntimeInfo(rt);
      if (rt.webappUrl && !getDriveConfig().webappUrl) {
        setAppsScriptUrl(rt.webappUrl);
      }
    });
    return () => {
      unsubCfg();
      unsubRt();
    };
  }, []);

  const refreshLocalBackups = React.useCallback(async () => {
    setIsLoadingLocalBackups(true);
    try {
      const [list, artifacts] = await Promise.all([
        store.listLocalBackups(),
        store.listLocalFolderArtifacts(),
      ]);
      setLocalBackups(list);
      setLocalArtifacts(artifacts);
    } finally {
      setIsLoadingLocalBackups(false);
    }
  }, []);

  React.useEffect(() => {
    if (isMaster) {
      void refreshLocalBackups();
    }
  }, [isMaster, activeTab, store.cloudState.lastSyncTimestamp, offlineStatus.lastXlsxWriteTimestamp, refreshLocalBackups]);

  // System Modules Toggles State (for testing feature visibility)
  const [modules, setModules] = useState<ModuleToggle[]>([
    {
      id: 'secretaria',
      category: 'secretaria',
      name: 'Secretaria Escolar',
      description: 'Gestão de matrículas, cadastro de alunos, turmas, cursos e salas.',
      enabled: true,
      route: '/secretaria',
    },
    {
      id: 'comercial',
      category: 'comercial',
      name: 'CRM & Funil Comercial',
      description: 'Funil Kanban, gestão de Leads, classificação de temperatura e captação Macro.',
      enabled: true,
      route: '/comercial',
    },
    {
      id: 'marketing',
      category: 'comercial',
      name: 'Módulo de Marketing Escolar',
      description: 'Gestão de campanhas publicitárias, métricas de CAC e disparos de mensagens.',
      enabled: true,
      route: '/marketing',
    },
    {
      id: 'professores',
      category: 'pedagogico',
      name: 'Portal do Professor & Diário de Classe',
      description: 'Lançamento de chamadas, frequência, notas de boletim e ocorrências disciplinares.',
      enabled: true,
      route: '/professores',
    },
    {
      id: 'adm',
      category: 'financeiro',
      name: 'Administração & Baixa de Boletos',
      description: 'Baixa de boletos, controle de caixa, cobranças PIX e gestão de contratos.',
      enabled: true,
      route: '/adm',
    },
    {
      id: 'financeiro',
      category: 'financeiro',
      name: 'Gestão Financeira & BI Escolar',
      description: 'Fluxo de Caixa, DRE, Balanço Patrimonial, DRE sintético e Metas gerais.',
      enabled: true,
      route: '/financeiro',
    },
    {
      id: 'aluno',
      category: 'portais',
      name: 'Portal do Aluno',
      description: 'Área do estudante com boletim, faltas, materiais didáticos e parcelas de mensalidade.',
      enabled: true,
      route: '/aluno',
    },
    {
      id: 'familia',
      category: 'portais',
      name: 'Portal da Família / Responsáveis',
      description: 'Acompanhamento pedagógico e financeiro em tempo real pelos pais do aluno.',
      enabled: true,
      route: '/familia',
    },
    {
      id: 'pre_matricula',
      category: 'portais',
      name: 'Página de Pré-Matrícula Externa',
      description: 'Link público para preenchimento de cadastro e interesse por novos alunos.',
      enabled: true,
      route: '/estudante/matricula',
    },
    {
      id: 'boletos_pix',
      category: 'financeiro',
      name: 'Emissão de Boletos & PIX Automático',
      description: 'Integração bancária com geração de código de barras e chave PIX Copia e Cola.',
      enabled: true,
    },
    {
      id: 'contratos_digitais',
      category: 'secretaria',
      name: 'Gerador de Contratos Educacionais',
      description: 'Geração e impressão de contratos com minuta automatizada e assinaturas.',
      enabled: true,
    },
    {
      id: 'macro_leads',
      category: 'comercial',
      name: 'Captação Macro (Eventos da Escola)',
      description: 'Formulário simplificado de 4 campos para captação em massa na escola.',
      enabled: true,
    },
    {
      id: 'tasks',
      category: 'core',
      name: 'GUIE Tasks (Tarefas, Times & Projetos)',
      description: 'Kanban, Lista, Calendário, Gantt, subtarefas aninhadas e Painel Gerencial.',
      enabled: true,
      route: '/tarefas',
    },
    {
      id: 'agenda_ativa',
      category: 'comercial',
      name: 'Agenda Ativa (Eventos & Agendamento)',
      description: 'Motor completo de eventos, links públicos, QR Codes, agenda e CRM sincronizado ao Comercial.',
      enabled: true,
      route: '/agenda-ativa',
    },
  ]);

  // Roles & Permissions Matrix State (RBAC)
  const [permissions, setPermissions] = useState<RolePermission[]>([
    {
      roleId: 'master',
      roleName: 'Admin do Sistema (Total + Motor BD)',
      modules: {
        secretaria: true,
        comercial: true,
        marketing: true,
        professores: true,
        adm: true,
        financeiro: true,
        tasks: true,
        agenda_ativa: true,
        aluno: true,
        familia: true,
      },
    },
    {
      roleId: 'socio',
      roleName: 'Sócio(a) (Tudo, exceto Motor BD • Sem Ponto)',
      modules: {
        secretaria: true,
        comercial: true,
        marketing: true,
        professores: true,
        adm: true,
        financeiro: true,
        tasks: true,
        agenda_ativa: true,
        aluno: true,
        familia: true,
      },
    },
    {
      roleId: 'diretor',
      roleName: 'Diretor(a) (Tudo, exceto Motor BD)',
      modules: {
        secretaria: true,
        comercial: true,
        marketing: true,
        professores: true,
        adm: true,
        financeiro: true,
        tasks: true,
        agenda_ativa: true,
        aluno: true,
        familia: true,
      },
    },
    {
      roleId: 'secretaria',
      roleName: 'Secretaria Escolar',
      modules: {
        secretaria: true,
        comercial: false,
        marketing: false,
        professores: true,
        adm: true,
        financeiro: false,
        tasks: true,
        agenda_ativa: false,
        aluno: true,
        familia: true,
      },
    },
    {
      roleId: 'comercial',
      roleName: 'Comercial / Vendas',
      modules: {
        secretaria: false,
        comercial: true,
        marketing: true,
        professores: false,
        adm: false,
        financeiro: false,
        tasks: true,
        agenda_ativa: true,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'marketing',
      roleName: 'Marketing',
      modules: {
        secretaria: false,
        comercial: true,
        marketing: true,
        professores: false,
        adm: false,
        financeiro: false,
        tasks: true,
        agenda_ativa: true,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'professor',
      roleName: 'Professor / Pedagógico',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: true,
        adm: false,
        financeiro: false,
        tasks: true,
        agenda_ativa: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'instrutor',
      roleName: 'Instrutor(a)',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: true,
        adm: false,
        financeiro: false,
        tasks: true,
        agenda_ativa: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'limpeza',
      roleName: 'Limpeza / Serviços Gerais',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: false,
        adm: false,
        financeiro: false,
        tasks: true,
        agenda_ativa: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'freelancer',
      roleName: 'Freelancer',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: false,
        adm: false,
        financeiro: false,
        tasks: true,
        agenda_ativa: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'aluno',
      roleName: 'Aluno (Estudante)',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: false,
        adm: false,
        financeiro: false,
        tasks: false,
        agenda_ativa: false,
        aluno: true,
        familia: false,
      },
    },
    {
      roleId: 'familia',
      roleName: 'Família / Responsáveis',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: false,
        adm: false,
        financeiro: false,
        tasks: false,
        agenda_ativa: false,
        aluno: false,
        familia: true,
      },
    },
  ]);

  useEffect(() => {
    const savedMods = store.rbacConfig?.enabledModules;
    if (savedMods && Object.keys(savedMods).length > 0) {
      setModules((prev) =>
        prev.map((m) => (savedMods[m.id] !== undefined ? { ...m, enabled: Boolean(savedMods[m.id]) } : m))
      );
    }
    const savedPerms = store.rbacConfig?.permissions;
    if (savedPerms && Object.keys(savedPerms).length > 0) {
      setPermissions((prev) =>
        prev.map((role) =>
          savedPerms[role.roleId]
            ? { ...role, modules: { ...role.modules, ...(savedPerms[role.roleId] as Record<string, boolean>) } }
            : role
        )
      );
    }
  }, [store.rbacConfig?.updatedAt]);

  const persistRbacSnapshot = (nextModules: typeof modules, nextPerms: RolePermission[]) => {
    const enabledModules: Record<string, boolean> = {};
    nextModules.forEach((m) => {
      enabledModules[m.id] = m.enabled;
    });
    const permMap: Record<string, Record<string, boolean>> = {};
    nextPerms.forEach((r) => {
      permMap[r.roleId] = { ...r.modules };
    });
    store.saveRbacConfig({ enabledModules, permissions: permMap });
  };

  const showNotification = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleToggleModule = (id: string) => {
    setModules((prev) => {
      const next = prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m));
      persistRbacSnapshot(next, permissions);
      return next;
    });
    showNotification('Configuração do módulo salva e sincronizada!', 'success');
  };

  const handleTogglePermission = (roleId: string, moduleId: string) => {
    if (roleId === 'master') {
      showNotification('O perfil Master mantém acesso integral por segurança.', 'info');
      return;
    }
    setPermissions((prev) => {
      const next = prev.map((role) => {
        if (role.roleId === roleId) {
          return {
            ...role,
            modules: {
              ...role.modules,
              [moduleId]: !role.modules[moduleId],
            },
          };
        }
        return role;
      });
      persistRbacSnapshot(modules, next);
      return next;
    });
    showNotification('Permissão de acesso salva na nuvem para este perfil!', 'success');
  };

  // Database operations

  const handleExportFullJSON = () => {
    try {
      const dbData = {
        exportedAt: new Date().toISOString(),
        ...store.getFullDatabaseSnapshot(),
      };
      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
        JSON.stringify(dbData, null, 2)
      )}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', jsonString);
      downloadAnchor.setAttribute(
        'download',
        `backup-completo-escola-${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showNotification('Backup completo do Banco de Dados baixado com sucesso!');
    } catch {
      showNotification('Erro ao exportar banco de dados.', 'error');
    }
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsRestoringLocalBackup(true);
    try {
      const wantCloud = localBackupPushToCloud && Boolean(urlCheck?.valid);
      const res = await store.importSnapshotFromFile(file, { syncCloud: wantCloud });
      if ((sessionRole || store.currentUser.role) === 'master' && res.cloudSynced) {
        syncAuthStoreToDrive().catch(() => {});
      }
      await refreshLocalBackups();
      if (res.cloudSynced) {
        await handleRefreshFiles().catch(() => {});
      }
      const fmtLabel = res.format === 'xlsx' ? `Planilha Excel (${res.tabsCount || res.appliedCount} abas)` : 'JSON';
      if (res.warning) {
        showNotification(
          `Arquivo ${fmtLabel} importado (${res.appliedCount} coleções)! ${res.warning}`,
          'info'
        );
      } else {
        showNotification(
          `Backup ${fmtLabel} restaurado com sucesso (${res.appliedCount} coleções carregadas${
            res.cloudSynced ? ' + enviado ao Drive & Sheets' : ''
          })!`,
          'success'
        );
      }
    } catch (err: any) {
      showNotification(
        err?.message || 'Erro ao importar arquivo (.json ou .xlsx). Verifique se é um espelho do GUIE.',
        'error'
      );
    } finally {
      setIsRestoringLocalBackup(false);
    }
  };

  const handleDownloadLocalSheetsMirrorXlsx = () => {
    try {
      const snap = store.getFullDatabaseSnapshot();
      const { tabsExported, rowsExported } = exportSnapshotToExcel(snap, {
        fileName: `GUIE_ESCOLAR_DATABASE_SHEETS_${new Date().toISOString().slice(0, 10)}.xlsx`,
      });
      showNotification(
        `Planilha espelho (.xlsx) baixada com ${tabsExported} abas do Google Sheets (${rowsExported} linhas)!`,
        'success'
      );
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao gerar planilha .xlsx local.', 'error');
    }
  };

  const handleSyncLocalSheetsAndCheckpointNow = async (withCheckpoint = true) => {
    setIsSyncingLocalSheets(true);
    try {
      const sheetsRes = await store.syncLocalSheetsXlsxNow();
      let cpFile = '';
      if (withCheckpoint) {
        const cpRes = await store.createLocalCheckpointNow(localCheckpointLabelInput.trim() || 'checkpoint_manual');
        cpFile = cpRes?.checkpointResult?.xlsxFileName || cpRes?.checkpointResult?.jsonFileName || '';
        setLocalCheckpointLabelInput('');
      }
      await refreshLocalBackups();
      if (sheetsRes?.ok || cpFile) {
        showNotification(
          `Banco local espelhado em Planilhas/ (${sheetsRes?.tabsExported || 53} abas .xlsx)${
            cpFile ? ` + Checkpoint salvo em Checkpoints/${cpFile}` : ''
          }!`,
          'success'
        );
      } else {
        showNotification(
          'Espelho gerado no navegador. Para gravar arquivos reais no disco, vincule uma pasta no PC ou use um navegador com OPFS.',
          'info'
        );
      }
    } catch (err: any) {
      showNotification(err?.message || 'Falha ao gravar planilhas e checkpoint no banco local.', 'error');
    } finally {
      setIsSyncingLocalSheets(false);
    }
  };

  const handleDownloadLocalArtifact = async (folder: LocalArtifactFolder, fileName: string) => {
    const ok = await store.downloadLocalArtifact(folder, fileName);
    if (!ok) {
      showNotification(`Não foi possível baixar ${folder}/${fileName}.`, 'error');
    }
  };

  const handleRestoreLocalArtifact = async (folder: LocalArtifactFolder, fileName: string) => {
    setPendingArtifactRestore(null);
    setIsRestoringLocalBackup(true);
    try {
      const wantCloud = localBackupPushToCloud && Boolean(urlCheck?.valid);
      const res = await store.restoreFromLocalArtifact(folder, fileName, { syncCloud: wantCloud });
      if ((sessionRole || store.currentUser.role) === 'master' && res.cloudSynced) {
        syncAuthStoreToDrive().catch(() => {});
      }
      await refreshLocalBackups();
      if (res.cloudSynced) {
        await handleRefreshFiles().catch(() => {});
      }
      if (res.warning) {
        showNotification(
          `Restaurado de ${folder}/${fileName} (${res.appliedCount} coleções). ${res.warning}`,
          'info'
        );
      } else {
        showNotification(
          `Banco restaurado de ${folder}/${fileName} (${res.appliedCount} coleções${
            res.cloudSynced ? ' + reenviado ao Drive & Sheets' : ''
          })!`,
          'success'
        );
      }
    } catch (err: any) {
      showNotification(err?.message || `Erro ao restaurar de ${folder}/${fileName}.`, 'error');
    } finally {
      setIsRestoringLocalBackup(false);
    }
  };

  const urlCheck = appsScriptUrl.trim() ? validateGasUrlClient(appsScriptUrl) : null;

  const handleRefreshFiles = async (customUrl?: string, customToken?: string) => {
    const url = customUrl || appsScriptUrl;
    if (!url || !validateGasUrlClient(url).valid) return;
    setIsLoadingFiles(true);
    try {
      const res = await listDriveFiles(url, customToken ?? apiTokenInput);
      setDriveFiles(Array.isArray(res.files) ? res.files : []);
    } catch {
      // silent refresh error
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleSaveAndTestConnection = async (saveServerAlso = false) => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification(validation.error || 'URL inválida.', 'error');
      return;
    }

    const previousUrl = normalizeGasUrl(getEffectiveDriveUrl());
    const urlChanged = Boolean(previousUrl && previousUrl !== validation.normalizedUrl);

    setAppsScriptUrl(validation.normalizedUrl);
    saveDriveConfig({
      webappUrl: validation.normalizedUrl,
      apiToken: apiTokenInput.trim(),
    });

    setIsTestingAppsScript(true);
    try {
      const serverSavePromise = saveServerAlso
        ? saveServerConfigOnBackend({
            webappUrl: validation.normalizedUrl,
            apiToken: apiTokenInput.trim(),
            autoSync: driveConfig.autoSync,
          }).catch(() => null)
        : Promise.resolve(null);

      const [res, serverSaveRes] = await Promise.all([
        testDriveConnection(validation.normalizedUrl, apiTokenInput.trim()),
        serverSavePromise,
      ]);

      if (serverSaveRes && serverSaveRes.persistedOnServer === false) {
        setServerReadOnlyNotice(
          'Na Vercel, salvar pelo navegador atualiza este navegador (e outras guias dele). Para que novas guias anônimas, outros dispositivos ou novas URLs carreguem este novo banco automaticamente, atualize GAS_WEBAPP_URL nas variáveis de ambiente da Vercel (e faça Redeploy) ou use o Link Direto (?gas=...) abaixo.'
        );
      } else if (serverSaveRes && serverSaveRes.persistedOnServer === true) {
        setServerReadOnlyNotice(null);
      }

      if (urlChanged || isLocalDatabaseEmpty || !store.cloudState.loadedFromCloud) {
        const switchRes = await store.switchDatabaseConnection(validation.normalizedUrl, { mode: 'auto' });
        if (switchRes.cloudHasData) {
          showNotification(
            `Banco conectado, dados reais puxados da nuvem (${switchRes.appliedCount} coleções) e backup local salvo!`,
            'success'
          );
        } else if (urlChanged) {
          showNotification(
            'Novo link conectado! O banco na nuvem ainda está vazio — clique em "Enviar para Nuvem (Push Agora)" se quiser subir os dados locais.',
            'info'
          );
        } else {
          showNotification(res.message || 'Conexão confirmada com o Google Drive e Sheets!', 'success');
        }
      } else {
        const pullRes = await store.pullFromCloud(true).catch(() => null);
        if ((pullRes?.appliedCount || 0) > 0) {
          showNotification(
            `Conexão confirmada! Dados atuais puxados da nuvem (${pullRes.appliedCount} coleções) e backup local atualizado.`,
            'success'
          );
        } else {
          await store.createManualLocalBackup('Backup automático ao validar URL').catch(() => null);
          showNotification(
            `${res.message || 'Conexão confirmada com o Google Drive e Sheets!'} Backup local salvo.`,
            'success'
          );
        }
      }

      if ((sessionRole || store.currentUser.role) === 'master') {
        syncAuthStoreToDrive().catch(() => {});
      }
      await refreshLocalBackups();
      await handleRefreshFiles(validation.normalizedUrl, apiTokenInput.trim());
    } catch (err: any) {
      showNotification(err?.message || 'Falha ao conectar ao Google Apps Script.', 'error');
    } finally {
      setIsTestingAppsScript(false);
    }
  };

  const handleApplyApiSecret = async () => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification(validation.error || 'Informe e valide a URL /exec primeiro.', 'error');
      return;
    }
    setIsApplyingSecret(true);
    try {
      const previousToken = driveConfig.apiToken || '';
      const res = await configureDriveApiSecret(validation.normalizedUrl, apiTokenInput.trim(), previousToken);
      await saveServerConfigOnBackend({
        webappUrl: validation.normalizedUrl,
        apiToken: apiTokenInput.trim(),
      }).catch(() => {});
      showNotification(res.message || 'API_SECRET atualizado no Google Apps Script!', 'success');
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao aplicar API_SECRET.', 'error');
    } finally {
      setIsApplyingSecret(false);
    }
  };

  const isLocalDatabaseEmpty =
    store.students.length === 0 &&
    store.courses.length === 0 &&
    store.leads.length === 0 &&
    store.colaboradores.length === 0;

  const executeRawPushNow = async (allowEmptyOverwrite = false) => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification(validation.error || 'Configure uma URL /exec válida antes de enviar.', 'error');
      return;
    }
    setIsEmptyPushPromptOpen(false);
    saveDriveConfig({ webappUrl: validation.normalizedUrl, apiToken: apiTokenInput.trim() });
    setIsSyncingSheets(true);
    try {
      const res = await store.pushToCloud({ silent: false, allowEmptyOverwrite });
      showNotification(
        `Sincronizado! ${res?.collectionsSynced || 42} abas (${res?.rowsWritten || 0} linhas) espelhadas no Drive e Google Sheets.`,
        'success'
      );
      await handleRefreshFiles(validation.normalizedUrl, apiTokenInput.trim());
    } catch (err: any) {
      showNotification(err?.message || 'Falha ao sincronizar com a nuvem.', 'error');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handlePushNow = async () => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification(validation.error || 'Configure uma URL /exec válida antes de enviar.', 'error');
      return;
    }
    if (isLocalDatabaseEmpty) {
      setIsEmptyPushPromptOpen(true);
      return;
    }
    await executeRawPushNow(false);
  };

  const handleDownloadDemoExcel = () => {
    try {
      const demoSnap = store.getDemoSnapshotForExport();
      const { tabsExported, rowsExported } = exportSnapshotToExcel(demoSnap);
      showNotification(
        `Modelo Excel baixado! ${tabsExported} abas (${rowsExported} linhas demo) + aba índice com todos os cabeçalhos do Google Sheets.`,
        'success'
      );
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao gerar planilha Excel modelo.', 'error');
    }
  };

  const handlePullNow = async () => {
    setIsPullConfirmOpen(false);
    setIsSyncingSheets(true);
    try {
      const res = await store.pullFromCloud(true);
      await refreshLocalBackups();
      showNotification(
        `Dados baixados da nuvem (${res?.source || 'drive-json'})! ${res?.appliedCount || 0} coleções atualizadas e salvas em backup local.`,
        'success'
      );
    } catch (err: any) {
      showNotification(err?.message || 'Falha ao baixar dados da nuvem.', 'error');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleRecoverFromSheets = async () => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification(validation.error || 'Configure uma URL /exec válida primeiro.', 'error');
      return;
    }
    setIsPullConfirmOpen(false);
    setIsSyncingSheets(true);
    try {
      const res = await store.pullFromSheetsRecovery();
      await refreshLocalBackups();
      await handleRefreshFiles(validation.normalizedUrl, apiTokenInput.trim());
      if (res?.source === 'sheets-empty' || (res?.appliedCount || 0) === 0) {
        showNotification(
          res?.message ||
            'A planilha Google Sheets conectada não possui linhas de dados preenchidas (ou o histórico anterior precisa ser restaurado no Google Sheets).',
          'info'
        );
      } else {
        showNotification(
          `Recuperado da Planilha Sheets! ${res?.appliedCount || 0} coleções reconstruídas diretamente das abas (${res?.spreadsheetName || 'GUIE_ESCOLAR_DATABASE_SHEETS'}).`,
          'success'
        );
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/desconhecida|unknown/i.test(msg)) {
        showNotification(
          'Atualize o código Code.gs no Google Apps Script para v2.5-Cloud (Implantar > Gerenciar implantações > Nova versão) para liberar a reconstrução direta pela planilha e a trava anti-perda.',
          'error'
        );
      } else {
        showNotification(msg || 'Falha ao reconstruir dados pela planilha Google Sheets.', 'error');
      }
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleCreateLocalBackupNow = async () => {
    setIsLoadingLocalBackups(true);
    try {
      const created = await store.createManualLocalBackup(localBackupLabelInput.trim() || undefined);
      setLocalBackupLabelInput('');
      await refreshLocalBackups();
      showNotification(
        created
          ? `Backup local "${created.label}" salvo com ${created.stats.totalRecords} registros!`
          : 'Não foi possível criar o backup local agora.',
        created ? 'success' : 'error'
      );
    } finally {
      setIsLoadingLocalBackups(false);
    }
  };

  const handleRestoreLocalBackup = async (backupId: string, overrideSyncCloud?: boolean) => {
    setPendingLocalRestoreId(null);
    setIsRestoringLocalBackup(true);
    try {
      const wantCloud =
        overrideSyncCloud !== undefined
          ? overrideSyncCloud
          : localBackupPushToCloud && Boolean(urlCheck?.valid);
      const res = await store.restoreLocalBackup(backupId, { syncCloud: wantCloud });
      if ((sessionRole || store.currentUser.role) === 'master' && res.cloudSynced) {
        syncAuthStoreToDrive().catch(() => {});
      }
      await refreshLocalBackups();
      if (wantCloud && res.cloudSynced) {
        await handleRefreshFiles().catch(() => {});
        showNotification(
          `Backup "${res.record.label}" restaurado (${res.appliedCount} coleções) e reenviado para o Drive & Sheets!`,
          'success'
        );
      } else if (res.warning) {
        showNotification(
          `Backup "${res.record.label}" restaurado (${res.appliedCount} coleções)! ${res.warning}`,
          'info'
        );
      } else {
        showNotification(
          `Backup "${res.record.label}" restaurado no sistema local (${res.appliedCount} coleções)!`,
          'success'
        );
      }
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao restaurar backup local.', 'error');
    } finally {
      setIsRestoringLocalBackup(false);
    }
  };

  const handleDownloadLocalBackupRecord = (bkp: LocalBackupRecord) => {
    try {
      const payload = {
        _backupMeta: {
          id: bkp.id,
          createdAt: new Date(bkp.createdAt).toISOString(),
          reason: bkp.reason,
          label: bkp.label,
          sourceUrl: bkp.sourceUrl,
          stats: bkp.stats,
        },
        ...bkp.snapshot,
      };
      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
        JSON.stringify(payload, null, 2)
      )}`;
      const a = document.createElement('a');
      a.setAttribute('href', jsonString);
      a.setAttribute('download', `backup-local-${new Date(bkp.createdAt).toISOString().slice(0, 10)}.json`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      showNotification(`Backup "${bkp.label}" baixado em JSON.`, 'success');
    } catch {
      showNotification('Erro ao baixar backup local.', 'error');
    }
  };

  const handleDeleteLocalBackupRecord = async (backupId: string) => {
    setPendingDeleteLocalId(null);
    await store.deleteLocalBackup(backupId);
    await refreshLocalBackups();
    showNotification('Backup local removido da lista.', 'info');
  };

  const handleCreateDriveCheckpointNow = async () => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification('Configure a URL /exec antes de criar um checkpoint.', 'error');
      return;
    }
    setIsLoadingFiles(true);
    try {
      const snapshot = store.getFullDatabaseSnapshot();
      const res = await createDriveCheckpoint(
        validation.normalizedUrl,
        snapshot,
        apiTokenInput.trim(),
        checkpointLabel.trim() || undefined
      );
      setCheckpointLabel('');
      showNotification(res.message || `Checkpoint salvo: ${res.fileName}`, 'success');
      await handleRefreshFiles(validation.normalizedUrl, apiTokenInput.trim());
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao criar checkpoint no Google Drive.', 'error');
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleRestoreCheckpoint = async (fileName: string) => {
    setPendingRestoreFile(null);
    setIsLoadingFiles(true);
    try {
      await restoreDriveCheckpoint(appsScriptUrl, fileName, apiTokenInput.trim());
      await store.pullFromCloud(true);
      showNotification(`Checkpoint "${fileName}" restaurado como Banco Mestre e carregado no sistema!`, 'success');
      await handleRefreshFiles();
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao restaurar checkpoint.', 'error');
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handlePinDriveProfile = () => {
    const validation = validateGasUrlClient(appsScriptUrl);
    if (!validation.valid) {
      showNotification(validation.error || 'Informe uma URL /exec válida.', 'error');
      return;
    }
    const updated = saveAndPinDriveProfile({
      label: profileLabelInput.trim() || driveConfig.spreadsheetName || 'Banco Escola Principal',
      webappUrl: validation.normalizedUrl,
      apiToken: apiTokenInput.trim(),
      spreadsheetName: driveConfig.spreadsheetName,
      spreadsheetUrl: driveConfig.spreadsheetUrl,
      exportXlsxUrl: driveConfig.exportXlsxUrl,
    });
    setSavedDrives(updated);
    setProfileLabelInput('');
    showNotification('Conexão salva na lista de bancos favoritos!', 'success');
  };

  const handleSelectSavedProfile = async (id: string) => {
    const next = selectSavedDriveProfile(id);
    if (!next) return;
    setAppsScriptUrl(next.webappUrl);
    setApiTokenInput(next.apiToken || '');
    setDriveConfig(next);
    showNotification('Banco selecionado. Sincronizando dados da nuvem...', 'info');
    try {
      const res = await store.switchDatabaseConnection(next.webappUrl, { mode: 'auto' });
      await refreshLocalBackups();
      await handleRefreshFiles(next.webappUrl, next.apiToken);
      showNotification(
        res.cloudHasData
          ? `Banco conectado, ${res.appliedCount} coleções atualizadas e backup local salvo!`
          : 'Banco selecionado e conectado (planilha vazia na nuvem).',
        'success'
      );
    } catch (err: any) {
      showNotification(err?.message || 'Perfil carregado, mas houve erro ao buscar dados.', 'error');
    }
  };

  const handleSeedDemoData = async () => {
    setIsSeedingDemo(true);
    setIsEmptyPushPromptOpen(false);
    try {
      const validation = validateGasUrlClient(appsScriptUrl);
      if (validation.valid) {
        saveDriveConfig({ webappUrl: validation.normalizedUrl, apiToken: apiTokenInput.trim() });
      }
      const res = await store.seedDemoData({ syncCloud: true });
      setIsSeedConfirmOpen(false);
      if (res.cloudSynced) {
        await handleRefreshFiles(
          validation.valid ? validation.normalizedUrl : undefined,
          validation.valid ? apiTokenInput.trim() : undefined
        ).catch(() => {});
        const detail =
          res.collectionsSynced !== undefined
            ? ` ${res.collectionsSynced} abas (${res.rowsWritten || 0} linhas) preenchidas com cabeçalhos no Google Sheets!`
            : '';
        showNotification(
          `Dados demo carregados e enviados para a nuvem!${detail}`,
          'success'
        );
      } else if (res.warning) {
        showNotification(
          `Dados fictícios carregados localmente. Aviso da nuvem: ${res.warning}`,
          'info'
        );
      } else {
        showNotification('Dados fictícios carregados com sucesso no banco local!', 'success');
      }
    } catch (err: any) {
      showNotification(err?.message || 'Erro ao carregar dados fictícios.', 'error');
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const openResetModal = () => {
    setResetConfirmInput('');
    setResetError(null);
    setResetWipeFiles(true);
    setResetWipeCheckpoints(true);
    setResetWipeBackups(true);
    setResetKeepSchoolInfo(false);
    setResetWipeUsers(true);
    setIsResetConfirmOpen(true);
  };

  const handleResetDatabase = async () => {
    if (resetConfirmInput.trim().toUpperCase() !== 'ZERAR TUDO') {
      setResetError('Digite exatamente ZERAR TUDO para confirmar.');
      return;
    }
    setIsResetting(true);
    setResetError(null);
    try {
      const shouldLogout = resetWipeUsers;
      const res = await store.clearAllData({
        confirm: 'ZERAR TUDO',
        keepSchoolInfo: resetKeepSchoolInfo,
        wipeFiles: resetWipeFiles,
        wipeCheckpoints: resetWipeCheckpoints,
        wipeBackups: resetWipeBackups,
        wipeUsers: resetWipeUsers,
      });

      setIsResetConfirmOpen(false);
      setResetConfirmInput('');
      setDriveFiles([]);
      await refreshLocalBackups().catch(() => {});

      if (shouldLogout) {
        await forgetTrustedDevice().catch(() => {});
        showNotification(
          'Sistema zerado! Um backup automático pré-reset permaneceu salvo neste aparelho. Redirecionando para o login...',
          'success'
        );
        await onLogout?.();
        return;
      }

      if (urlCheck?.valid) {
        await handleRefreshFiles().catch(() => {});
      }

      if (res.legacyScriptFallback) {
        showNotification(
          'Dados locais, Google Sheets e banco JSON zerados! Atenção: seu Apps Script ainda está na versão antiga — atualize para o Code.gs v2.3-Cloud para também enviar arquivos/checkpoints/backups do Drive para a lixeira e separar as pastas.',
          'info'
        );
      } else if (res.cloudWiped && res.stats) {
        const parts: string[] = [];
        if (typeof res.stats.sheetsCleared === 'number') parts.push(`${res.stats.sheetsCleared} abas limpas no Sheets`);
        if (typeof res.stats.filesTrashed === 'number') parts.push(`${res.stats.filesTrashed} arquivo(s) na lixeira`);
        if (typeof res.stats.checkpointsTrashed === 'number') parts.push(`${res.stats.checkpointsTrashed} checkpoint(s)`);
        if (typeof res.stats.backupsTrashed === 'number') parts.push(`${res.stats.backupsTrashed} backup(s)`);
        showNotification(
          `Sistema zerado por completo (Local + Sheets + Drive)${parts.length ? `: ${parts.join(', ')}.` : '!'} Backup pré-reset mantido no cofre local.`,
          'success'
        );
      } else {
        showNotification(
          'Sistema zerado! Seu backup local pré-reset continua protegido na aba Dados para restauração.',
          'success'
        );
      }
    } catch (err: any) {
      setResetError(err?.message || 'Erro ao zerar o banco de dados.');
    } finally {
      setIsResetting(false);
    }
  };

  const filteredModules = modules.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-10">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-400/30 uppercase tracking-wider flex items-center gap-1">
              <Settings className="w-3 h-3" /> Configurações Gerais
            </span>
            <span className="text-slate-400 text-xs">• GUIE System</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight mt-1 flex items-center gap-2">
            Painel de Configurações do Sistema
          </h1>
          <p className="text-slate-300 text-xs mt-1 max-w-2xl">
            Gerencie os módulos ativos no ambiente de testes, controle as permissões de acesso por tipo de usuário (RBAC) e faça manutenção no Banco de Dados (BD).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setModules((prev) => prev.map((m) => ({ ...m, enabled: true })));
              showNotification('Todos os módulos foram ativados para testes.');
            }}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            Ativar Tudo (Modo Teste)
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center justify-between shadow-md border animate-in fade-in ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : statusMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : statusMessage.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            ) : (
              <Sparkles className="w-4 h-4 text-indigo-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-slate-700">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Tabs Navigation */}
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200 p-2 shadow-sm flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 w-full overflow-x-auto subtle-scrollbar md:overflow-visible md:flex-wrap">
          <button
            onClick={() => setActiveTab('modulos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition whitespace-nowrap shrink-0 ${
              activeTab === 'modulos'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>1. Módulos do Sistema</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {modules.filter((m) => m.enabled).length}/{modules.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('rbac')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition whitespace-nowrap shrink-0 ${
              activeTab === 'rbac'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>2. Permissões de Usuários (RBAC)</span>
          </button>

          {isMaster && (
            <button
              onClick={() => setActiveTab('dados')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition whitespace-nowrap shrink-0 ${
                activeTab === 'dados'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Database className="w-4 h-4" />
              <span>3. Motor de Banco de Dados (Drive &amp; Sheets)</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('acessos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition whitespace-nowrap shrink-0 ${
              activeTab === 'acessos'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>
              4. Usuários, Aprovações & Links
              {(store.userAccounts || []).filter((u) => u.status === 'pendente').length > 0 && (
                <span className="ml-1.5 font-mono tabular-nums text-amber-300">
                  ({(store.userAccounts || []).filter((u) => u.status === 'pendente').length})
                </span>
              )}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('escola')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition whitespace-nowrap shrink-0 ${
              activeTab === 'escola'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <School className="w-4 h-4" />
            <span>5. Escola, Assinaturas &amp; Testemunhas</span>
          </button>
        </div>

        {activeTab === 'modulos' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar módulo ou aba..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
            />
          </div>
        )}
      </div>

      {/* TAB 1: MÓDULOS DO SISTEMA */}
      {activeTab === 'modulos' && (
        <div className="space-y-4">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-900">Gerenciamento Dinâmico de Funcionalidades</p>
              <p>Ative ou desative seções inteiras da aplicação para simular diferentes contratações ou protótipos de apresentação.</p>
            </div>
            <button
              onClick={() => {
                setModules((prev) => prev.map((m) => ({ ...m, enabled: true })));
                showNotification('Todos os módulos foram restaurados para ativo.');
              }}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs transition"
            >
              Restaurar Padrões
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredModules.map((mod) => (
              <div
                key={mod.id}
                className={`p-5 rounded-2xl border transition shadow-2xs flex flex-col justify-between ${
                  mod.enabled
                    ? 'bg-white border-slate-200 hover:border-indigo-300'
                    : 'bg-slate-50/80 border-slate-200 opacity-75'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {mod.category}
                    </span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mod.enabled}
                        onChange={() => handleToggleModule(mod.id)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    {mod.name}
                  </h3>

                  <p className="text-xs text-slate-500 leading-relaxed">{mod.description}</p>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-400">
                    Status:{' '}
                    <strong className={mod.enabled ? 'text-emerald-600 font-bold' : 'text-slate-400 font-normal'}>
                      {mod.enabled ? '● Ativo no Sistema' : '○ Inativo / Oculto'}
                    </strong>
                  </span>

                  {mod.route && onNavigate && mod.enabled && (
                    <button
                      onClick={() => onNavigate(mod.route!)}
                      className="text-indigo-600 font-bold hover:underline flex items-center gap-1"
                    >
                      Acessar Aba →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: PERMISSÕES DE USUÁRIOS (RBAC) */}
      {activeTab === 'rbac' && (
        <div className="space-y-4">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-900">Matriz de Controle de Acesso por Perfil (RBAC)</p>
              <p>Defina quais telas cada cargo (Master, Secretaria, Vendedor, Professor, Aluno, Família) pode visualizar.</p>
            </div>
            <button
              onClick={() => {
                setPermissions((prev) => {
                  const next = prev.map((role) => ({
                    ...role,
                    modules: {
                      secretaria: true,
                      comercial: true,
                      marketing: true,
                      professores: true,
                      adm: true,
                      financeiro: true,
                      tasks: true,
                      agenda_ativa: true,
                      aluno: true,
                      familia: true,
                    },
                  }));
                  persistRbacSnapshot(modules, next);
                  return next;
                });
                showNotification('Matriz liberada e salva na nuvem para todos os cargos.');
              }}
              className="px-3 py-1.5 bg-indigo-600 text-white font-semibold rounded-xl text-xs hover:bg-indigo-700 transition"
            >
              Liberar Tudo (Modo Master)
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white border-b border-slate-800">
                    <th className="p-3 font-bold uppercase tracking-wider">Perfil / Cargo</th>
                    <th className="p-3 text-center">Secretaria</th>
                    <th className="p-3 text-center">Comercial</th>
                    <th className="p-3 text-center">Marketing</th>
                    <th className="p-3 text-center">Professores</th>
                    <th className="p-3 text-center">Financeiro</th>
                    <th className="p-3 text-center">GUIE Tasks</th>
                    <th className="p-3 text-center">Agenda Ativa</th>
                    <th className="p-3 text-center">Portal Aluno</th>
                    <th className="p-3 text-center">Portal Família</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {permissions.map((role) => (
                    <tr key={role.roleId} className="hover:bg-slate-50 transition">
                      <td className="p-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                          <span>{role.roleName}</span>
                        </div>
                      </td>

                      {[
                        'secretaria',
                        'comercial',
                        'marketing',
                        'professores',
                        'financeiro',
                        'tasks',
                        'agenda_ativa',
                        'aluno',
                        'familia',
                      ].map((modKey) => {
                        const isAllowed = role.modules[modKey];
                        return (
                          <td key={modKey} className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleTogglePermission(role.roleId, modKey)}
                              className={`p-1.5 rounded-lg border transition ${
                                isAllowed
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200'
                              }`}
                            >
                              {isAllowed ? (
                                <Check className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <XCircle className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DADOS (SCRIPT, SHEETS, DRIVE & LOCAL) — EXCLUSIVO ADMIN DO SISTEMA (MASTER) */}
      {activeTab === 'dados' && isMaster && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div>
            <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-600" />
              Visão Geral de Tabelas & Registros no Banco de Dados (38 Coleções)
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Alunos</span>
                <p className="text-xl font-black text-slate-900 font-mono tabular-nums">{store.students.length}</p>
                <span className="text-[10px] text-emerald-600 font-semibold">Matrículas</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Leads / Funil</span>
                <p className="text-xl font-black text-slate-900 font-mono tabular-nums">{store.leads.length}</p>
                <span className="text-[10px] text-indigo-600 font-semibold">CRM Comercial</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Turmas</span>
                <p className="text-xl font-black text-slate-900 font-mono tabular-nums">{store.classes.length}</p>
                <span className="text-[10px] text-amber-600 font-semibold">Classes ativas</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Boletos</span>
                <p className="text-xl font-black text-slate-900 font-mono tabular-nums">{store.billets.length}</p>
                <span className="text-[10px] text-cyan-600 font-semibold">Mensalidades</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Transações</span>
                <p className="text-xl font-black text-slate-900 font-mono tabular-nums">{store.transactions.length}</p>
                <span className="text-[10px] text-emerald-600 font-semibold">Fluxo & DRE</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Time / Pontos</span>
                <p className="text-xl font-black text-slate-900 font-mono tabular-nums">
                  {store.colaboradores.length} / {store.pontos.length}
                </p>
                <span className="text-[10px] text-purple-600 font-semibold">Colaboradores & RH</span>
              </div>
            </div>
          </div>

          {/* MOTOR GOOGLE DRIVE + SHEETS v2.3-CLOUD */}
          <div className="p-6 bg-slate-900 text-white rounded-2xl shadow-lg border border-slate-800 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shrink-0">
                  <Cloud className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base text-white tracking-tight">
                      Motor Google Drive & Sheets v2.5-Cloud
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      Trava Anti-Wipe + Auto-Sheets
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Leitura e gravação diretas no Google Drive (<code className="text-emerald-300">database_root.json</code>) com trava contra sobrescrita vazia + Reconstrução automática da planilha com dados.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAppsScriptModal(true)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ver Código Code.gs</span>
              </button>
            </div>

            {/* Status Telemetry Row (Single Clean Bar) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Status da Nuvem</span>
                <p className="font-semibold mt-1 text-white">
                  {store.cloudState.syncing
                    ? 'Sincronizando alterações...'
                    : store.cloudState.bootstrapping
                    ? 'Conectando ao Drive e Sheets...'
                    : store.cloudState.lastError || driveConfig.syncStatus === 'error'
                    ? 'Oscilação na nuvem (dados locais protegidos)'
                    : driveConfig.syncStatus === 'connected' || store.cloudState.loadedFromCloud
                    ? 'Conectado e operacional'
                    : urlCheck?.valid
                    ? 'URL válida (clique em Testar)'
                    : 'Aguardando URL /exec'}
                </p>
              </div>

              <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Última Sincronização</span>
                <p className="font-mono tabular-nums font-semibold mt-1 text-slate-200">
                  {store.cloudState.lastSyncTimestamp || driveConfig.lastSyncTimestamp
                    ? new Date(store.cloudState.lastSyncTimestamp || driveConfig.lastSyncTimestamp!).toLocaleString('pt-BR')
                    : 'Ainda não sincronizado'}
                </p>
              </div>

              <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Multi-dispositivo (Vercel Env)</span>
                <p className="font-semibold mt-1 text-slate-200">
                  {runtimeInfo.source === 'env'
                    ? 'Ativo via GAS_WEBAPP_URL'
                    : runtimeInfo.source === 'server-config'
                    ? 'Ativo via servidor local'
                    : 'Modo navegador (cole a URL abaixo)'}
                </p>
              </div>
            </div>

            {/* URL + API_SECRET Form */}
            <div className="space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-300 block mb-1.5">
                  URL do Web App do Google Apps Script (/exec)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    placeholder="https://script.google.com/macros/s/AKfycbx.../exec"
                    value={appsScriptUrl}
                    onChange={(e) => setAppsScriptUrl(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />

                  <button
                    type="button"
                    onClick={() => handleSaveAndTestConnection(true)}
                    disabled={isTestingAppsScript}
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isTestingAppsScript ? 'animate-spin' : ''}`} />
                    <span>{isTestingAppsScript ? 'Testando...' : 'Salvar & Testar (Ping)'}</span>
                  </button>
                </div>
                {urlCheck && !urlCheck.valid && (
                  <p className="text-xs text-rose-400 font-medium mt-1.5">{urlCheck.error}</p>
                )}

                {(serverReadOnlyNotice ||
                  (runtimeInfo.hydrated &&
                    urlCheck?.valid &&
                    runtimeInfo.webappUrl &&
                    runtimeInfo.webappUrl !== urlCheck.normalizedUrl)) && (
                  <div className="mt-2.5 p-3 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-100 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="font-bold text-amber-200">
                        {runtimeInfo.webappUrl && urlCheck?.valid && runtimeInfo.webappUrl !== urlCheck.normalizedUrl
                          ? 'Vercel (GAS_WEBAPP_URL) ainda aponta para o link antigo'
                          : 'Sincronização em novas guias / outros dispositivos na Vercel'}
                      </p>
                      <p className="text-amber-100/90 leading-relaxed">
                        {serverReadOnlyNotice ||
                          'Este navegador já está no novo link, mas novas abas anônimas ou outros usuários usarão o GAS_WEBAPP_URL da Vercel até você atualizar a variável na Vercel (+ Redeploy) ou abrir pelo Link Direto (?gas=...).'}
                      </p>
                    </div>
                    {urlCheck?.valid && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard
                            .writeText(urlCheck.normalizedUrl)
                            .then(() =>
                              showNotification(
                                'Nova URL copiada! Cole em Vercel > Settings > Environment Variables > GAS_WEBAPP_URL e faça Redeploy.',
                                'success'
                              )
                            )
                            .catch(() => {});
                        }}
                        className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-[11px] whitespace-nowrap shrink-0 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copiar Nova GAS_WEBAPP_URL</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* API SECRET + Auto Sync Toggle */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5 mb-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                    <span>API_SECRET (Proteção do Proxy & Script)</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showSecretInput ? 'text' : 'password'}
                        placeholder={
                          runtimeInfo.hasToken
                            ? 'Secret configurado no servidor (DRIVE_API_SECRET)'
                            : 'Digite uma chave secreta forte...'
                        }
                        value={apiTokenInput}
                        onChange={(e) => setApiTokenInput(e.target.value)}
                        className="w-full pl-3.5 pr-9 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecretInput((v) => !v)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                      >
                        {showSecretInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isApplyingSecret || !urlCheck?.valid}
                      onClick={handleApplyApiSecret}
                      className="px-3.5 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-semibold rounded-xl text-xs transition whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {isApplyingSecret ? 'Aplicando...' : 'Aplicar Secret no Script'}
                    </button>
                  </div>
                </div>

                <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-white block">Auto-sync Reativo</span>
                    <span className="text-[11px] text-slate-400">
                      Sincroniza automaticamente após cada edição no sistema
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={driveConfig.autoSync}
                      onChange={(e) => {
                        const updated = saveDriveConfig({ autoSync: e.target.checked });
                        setDriveConfig(updated);
                        showNotification(
                          e.target.checked
                            ? 'Auto-sync em tempo real ativado!'
                            : 'Auto-sync pausado (use Push/Pull manual).',
                          'info'
                        );
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                  </label>
                </div>
              </div>
            </div>

            {/* Action Bar: Push, Pull, Open Sheets, Download XLSX */}
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncingSheets || isSeedingDemo || !urlCheck?.valid}
                  onClick={handlePushNow}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs flex items-center gap-2 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>{isSyncingSheets ? 'Sincronizando...' : 'Enviar para Nuvem (Push Agora)'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSyncingSheets || isSeedingDemo || !urlCheck?.valid}
                  onClick={() => setIsSeedConfirmOpen(true)}
                  className="px-3.5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                  title="Carrega dados demo completos e sobe todas as abas e cabeçalhos para o Google Sheets"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isSeedingDemo ? 'Enviando Demo...' : 'Subir Demo p/ Sheets'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadDemoExcel}
                  className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                  title="Baixa planilha Excel (.xlsx) com todas as 42 abas, cabeçalhos exatos e exemplos para importação"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>Modelo Excel (.xlsx)</span>
                </button>

                {!isPullConfirmOpen ? (
                  <>
                    <button
                      type="button"
                      disabled={isSyncingSheets || isSeedingDemo || !urlCheck?.valid}
                      onClick={() => setIsPullConfirmOpen(true)}
                      className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs flex items-center gap-2 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      <CloudDownload className="w-4 h-4" />
                      <span>Puxar da Nuvem (Sem Cache)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSyncingSheets || isSeedingDemo || !urlCheck?.valid}
                      onClick={handleRecoverFromSheets}
                      className="px-3.5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-50"
                      title="Procura a planilha GUIE_ESCOLAR_DATABASE_SHEETS com dados no Google Drive e reconstrói o banco diretamente dela"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Recuperar da Planilha Sheets</span>
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 bg-slate-800 px-3 py-1.5 rounded-xl border border-indigo-500/40">
                    <span className="text-[11px] text-slate-200">Sobrescrever cache local?</span>
                    <button
                      type="button"
                      onClick={handlePullNow}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-[11px] font-semibold"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPullConfirmOpen(false)}
                      className="px-2 py-1 text-slate-400 hover:text-white text-[11px]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>

              {isEmptyPushPromptOpen && (
                <div className="w-full p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <p className="font-bold text-amber-200">
                      Seu banco local está vazio — sem dados, o Sheets exibe “Sem registros” nas abas.
                    </p>
                    <p className="text-[11px] text-amber-100/90">
                      Deseja subir os <strong>Dados Demo completos</strong> agora ou enviar vazio intencionalmente? Se sua planilha já tiver dados, clique em Cancelar e use <strong>Recuperar da Planilha Sheets</strong>.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSeedingDemo || isSyncingSheets}
                      onClick={handleSeedDemoData}
                      className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isSeedingDemo ? 'Enviando...' : 'Subir Dados Demo no Sheets'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSeedingDemo || isSyncingSheets}
                      onClick={() => void executeRawPushNow(true)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 font-semibold rounded-lg text-xs transition"
                    >
                      Enviar Vazio Mesmo
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEmptyPushPromptOpen(false)}
                      className="px-2 py-1.5 text-slate-300 hover:text-white text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={
                    driveConfig.spreadsheetUrl ||
                    'https://drive.google.com/drive/search?q=GUIE_ESCOLAR_DATABASE_SHEETS'
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title={
                    driveConfig.spreadsheetUrl
                      ? 'Abrir planilha direta no Google Sheets'
                      : 'Buscar planilha GUIE_ESCOLAR_DATABASE_SHEETS no Google Drive'
                  }
                >
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    {driveConfig.spreadsheetUrl ? 'Abrir Google Sheets' : 'Buscar Sheets no Drive'}
                  </span>
                </a>

                <a
                  href={
                    driveConfig.folders?.rootUrl ||
                    'https://drive.google.com/drive/search?q=SistemaEscolar_DB'
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title="Abrir pasta SistemaEscolar_DB no Google Drive mesmo se estiver desconectado"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {driveConfig.folders?.rootUrl ? 'Abrir Pasta Drive' : 'Buscar Pasta Drive'}
                  </span>
                </a>

                {driveConfig.exportXlsxUrl ? (
                  <a
                    href={driveConfig.exportXlsxUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Baixar Excel (.xlsx)</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const snap = store.getFullDatabaseSnapshot();
                        const { tabsExported, rowsExported } = exportSnapshotToExcel(snap);
                        showNotification(
                          `Excel local gerado com seus dados atuais (${tabsExported} abas, ${rowsExported} linhas)!`,
                          'success'
                        );
                      } catch (err: any) {
                        showNotification(err?.message || 'Erro ao exportar Excel local.', 'error');
                      }
                    }}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Baixar Excel Local (.xlsx)</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <DirectDeviceLinkPanel
            schoolName={store.schoolInfo.name}
            appsScriptUrl={appsScriptUrl}
            spreadsheetUrl={driveConfig.spreadsheetUrl}
            driveRootUrl={driveConfig.folders?.rootUrl}
            onNotify={(text, type) => showNotification(text, type || 'info')}
            onOpenInstallPopup={onOpenInstallPopup}
          />

          {/* ARMAZENAMENTO OFFLINE NO DISPOSITIVO (PC C:\ / CELULAR COFRE OPFS) */}
          <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base text-slate-900 tracking-tight">
                      Pasta Offline no Dispositivo (PC / Celular)
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                        offlineStatus.isOnline
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {offlineStatus.isOnline ? 'Online + Espelhado' : 'Offline Gravando Local'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    No notebook/PC escolha uma pasta real (ex: <code className="font-mono text-slate-700">C:\SistemaEscolar_Offline</code>); no celular ou PWA instalado usa o cofre interno seguro (OPFS + IndexedDB) com envio automático assim que a internet voltar.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {offlineStatus.supportsDesktopPicker && (
                  <button
                    type="button"
                    disabled={isPickingFolder}
                    onClick={async () => {
                      setIsPickingFolder(true);
                      const res = await pickLocalDesktopFolder();
                      setIsPickingFolder(false);
                      showNotification(
                        res.success
                          ? `Pasta "${res.folderName}" vinculada! Subpastas e database_root.json criados.`
                          : res.error || 'Não foi possível vincular a pasta local.',
                        res.success ? 'success' : 'error'
                      );
                    }}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                  >
                    <FolderCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {offlineStatus.desktopFolderName
                        ? 'Alterar Pasta no PC'
                        : 'Vincular Pasta no PC (C:\\)'}
                    </span>
                  </button>
                )}

                {offlineStatus.desktopPermissionState === 'prompt' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await reauthorizeDesktopFolder();
                      showNotification(
                        ok
                          ? 'Permissão da pasta local reativada e espelhada!'
                          : 'Permissão negada para gravar na pasta local.',
                        ok ? 'success' : 'error'
                      );
                    }}
                    className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition"
                  >
                    Reautorizar Pasta
                  </button>
                )}

                {offlineStatus.desktopFolderName && (
                  <button
                    type="button"
                    onClick={async () => {
                      await disconnectDesktopFolder();
                      showNotification('Pasta de desktop desvinculada. Usando cofre interno do navegador.', 'info');
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition"
                  >
                    Desvincular
                  </button>
                )}
              </div>
            </div>

            {/* 5 Metrics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Modo de Gravação Local
                </span>
                <p className="font-bold text-slate-900 mt-1 truncate">
                  {offlineStatus.storageMode === 'desktop-folder'
                    ? `Pasta PC: ${offlineStatus.desktopFolderName || 'Vinculada'}`
                    : offlineStatus.storageMode === 'opfs-vault'
                    ? 'Cofre Interno Celular/PWA (OPFS)'
                    : 'Cofre IndexedDB (Navegador)'}
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Tabelas Sheets (.xlsx)
                </span>
                <p className="font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                  {offlineStatus.hasLocalSheetsXlsx ? (
                    <>
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700">Espelhado (53 abas)</span>
                    </>
                  ) : (
                    <span className="text-amber-700">Ainda não gravado</span>
                  )}
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Checkpoints &amp; Mídias
                </span>
                <p className="text-base font-black text-slate-900 font-mono tabular-nums mt-0.5">
                  {offlineStatus.localCheckpointsCount}{' '}
                  <span className="text-[11px] font-semibold text-slate-500 font-sans">cp</span>
                  {' • '}
                  {offlineStatus.cachedMediaCount}{' '}
                  <span className="text-[11px] font-semibold text-slate-500 font-sans">mídias</span>
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Fila de Envio Pendente
                </span>
                <p className="text-lg font-black text-slate-900 font-mono tabular-nums mt-0.5">
                  {offlineStatus.pendingUploadsCount}{' '}
                  <span className="text-[11px] font-semibold text-slate-500 font-sans">
                    {offlineStatus.pendingDatabaseSync ? '+ Banco JSON' : 'arquivos'}
                  </span>
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Auto-Flush Fila
                  </span>
                  <p className="font-semibold text-slate-800 mt-1 flex items-center gap-1 truncate">
                    {offlineStatus.isOnline ? (
                      <>
                        <Wifi className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Pronto</span>
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>Aguardando rede</span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!offlineStatus.isOnline || isFlushingOffline || offlineStatus.isFlushing}
                  onClick={async () => {
                    setIsFlushingOffline(true);
                    const res = await flushOfflineQueue();
                    setIsFlushingOffline(false);
                    showNotification(
                      `Fila processada: ${res.uploadedCount} arquivo(s) enviado(s) ao Drive${
                        res.syncedDatabase ? ' + banco JSON atualizado no Sheets' : ''
                      }.`,
                      'success'
                    );
                  }}
                  className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {isFlushingOffline || offlineStatus.isFlushing ? 'Enviando...' : 'Sincronizar Fila'}
                </button>
              </div>
            </div>

            {/* Tabelas Sheets Locais (.xlsx) & Checkpoints para Recuperação Offline */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Espelho Local de Planilhas Sheets (.xlsx) &amp; Checkpoints</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Salva automaticamente todas as 53 abas em{' '}
                    <code className="font-mono text-slate-700">Planilhas/GUIE_ESCOLAR_DATABASE_SHEETS.xlsx</code> e pontos de restauração em{' '}
                    <code className="font-mono text-slate-700">Checkpoints/</code> (.json e .xlsx) para recuperação mesmo sem nuvem.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="text"
                    placeholder="Nome do checkpoint local..."
                    value={localCheckpointLabelInput}
                    onChange={(e) => setLocalCheckpointLabelInput(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs w-44 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={isSyncingLocalSheets}
                    onClick={() => handleSyncLocalSheetsAndCheckpointNow(true)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSyncingLocalSheets ? 'Gravando...' : 'Gravar Planilha .xlsx + Checkpoint'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadLocalSheetsMirrorXlsx}
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Baixar .xlsx</span>
                  </button>
                </div>
              </div>

              {localArtifacts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto subtle-scrollbar pt-1">
                  {localArtifacts.map((item) => {
                    const keyId = `${item.folder}/${item.fileName}`;
                    const folderColor =
                      item.folder === 'Planilhas'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : item.folder === 'Checkpoints'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : item.folder === 'BackupsLocais'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-slate-100 text-slate-700 border-slate-200';
                    const sizeKb = Math.max(1, Math.round((item.size || 0) / 1024));
                    return (
                      <div
                        key={keyId}
                        className="px-3 py-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${folderColor}`}>
                              {item.folder === 'root' ? 'Raiz' : item.folder}
                            </span>
                            <span className="font-mono font-semibold text-slate-800 truncate" title={item.fileName}>
                              {item.fileName}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono tabular-nums mt-0.5">
                            {sizeKb} KB • {item.lastModified ? new Date(item.lastModified).toLocaleString('pt-BR') : '-'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDownloadLocalArtifact(item.folder, item.fileName)}
                            className="p-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 rounded-md"
                            title="Baixar arquivo do banco local"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          {pendingArtifactRestore === keyId ? (
                            <div className="flex items-center gap-1 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              <button
                                type="button"
                                disabled={isRestoringLocalBackup}
                                onClick={() => handleRestoreLocalArtifact(item.folder, item.fileName)}
                                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold"
                              >
                                OK
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingArtifactRestore(null)}
                                className="text-[10px] text-slate-500 px-1"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isRestoringLocalBackup}
                              onClick={() => setPendingArtifactRestore(keyId)}
                              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
                              title="Restaurar banco de dados a partir deste arquivo"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Restaurar</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Clique em &quot;Gravar Planilha .xlsx + Checkpoint&quot; (ou vincule uma pasta no PC acima) para visualizar os arquivos espelhados aqui.
                </p>
              )}
            </div>

            {/* 4 Separated Root Structure Folders (v2.3-Cloud) */}
            <div className="pt-2 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Estrutura Organizada no Google Drive (Raiz <code className="font-mono">SistemaEscolar_DB/</code>)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Dados JSON, Planilha Sheets, Checkpoints manuais e Backups automáticos ficam em pastas totalmente separadas (v2.3-Cloud).
                  </p>
                </div>
                {driveConfig.folders?.rootUrl && (
                  <a
                    href={driveConfig.folders.rootUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Abrir Raiz no Drive</span>
                  </a>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {[
                  {
                    id: 'planilhas',
                    label: 'Planilhas Sheets',
                    path: '/Planilhas',
                    description: 'Planilha mestre GUIE_ESCOLAR_DATABASE_SHEETS (todas as abas espelhadas).',
                    url: driveConfig.folders?.planilhasUrl,
                    count: driveFiles.filter(
                      (f) => f.category === 'planilhas' || f.folder?.toLowerCase() === 'planilhas'
                    ).length,
                    accent: 'border-emerald-200 bg-emerald-50/50',
                  },
                  {
                    id: 'checkpoints',
                    label: 'Checkpoints',
                    path: '/Checkpoints',
                    description: 'Snapshots manuais (checkpoint_*.json) criados antes de grandes alterações.',
                    url: driveConfig.folders?.checkpointsUrl,
                    count: driveFiles.filter(
                      (f) => f.category === 'checkpoints' || f.folder?.toLowerCase() === 'checkpoints'
                    ).length,
                    accent: 'border-indigo-200 bg-indigo-50/50',
                  },
                  {
                    id: 'backups',
                    label: 'Backups Automáticos',
                    path: '/Backups',
                    description: 'Cópias noturnas automáticas, cópias de planilha e pré-restaurações.',
                    url: driveConfig.folders?.backupUrl,
                    count: driveFiles.filter(
                      (f) => f.category === 'backups' || f.folder?.toLowerCase() === 'backups'
                    ).length,
                    accent: 'border-amber-200 bg-amber-50/50',
                  },
                  {
                    id: 'data',
                    label: 'Banco Interno (JSON)',
                    path: '/AppDatabase_Data',
                    description: 'Somente database_root.json, auth_credentials.json e guie_sign_store.json.',
                    url: driveConfig.folders?.dataUrl,
                    count: driveFiles.filter(
                      (f) => f.category === 'data' || f.folder?.toLowerCase() === 'appdatabase_data'
                    ).length,
                    accent: 'border-slate-200 bg-slate-50/80',
                  },
                ].map((rootDir) => (
                  <div
                    key={rootDir.id}
                    className={`p-3.5 rounded-xl border ${rootDir.accent} flex flex-col justify-between gap-2.5`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">{rootDir.label}</span>
                        <span className="text-[10px] font-mono text-slate-500">{rootDir.path}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{rootDir.description}</p>
                    </div>
                    <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono tabular-nums text-slate-600">
                        Drive: {rootDir.count} item(ns)
                      </span>
                      {rootDir.url ? (
                        <a
                          href={rootDir.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 hover:text-indigo-800 font-semibold text-[11px] flex items-center gap-1 whitespace-nowrap"
                        >
                          <span>Abrir</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-[10px] text-slate-400">Conecte / v2.3</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 7 Categorized Drive & Local Folders */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Pastas de Arquivos &amp; Mídia (7 Categorias em <code className="font-mono">/Arquivos</code>)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Imagens, documentos, contratos, boletos, apostilas, exercícios e correções separados em <code className="font-mono">SistemaEscolar_DB/Arquivos/</code> e no disco offline.
                  </p>
                </div>
                {driveConfig.folders?.arquivosUrl && (
                  <a
                    href={driveConfig.folders.arquivosUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Abrir Raiz /Arquivos no Drive</span>
                  </a>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {OFFLINE_CATEGORIES.map((cat) => {
                  const localCount = offlineStatus.categoryCounts[cat.id] || 0;
                  const remoteCount = driveFiles.filter(
                    (f) => f.category === cat.id || f.folder?.toLowerCase().includes(cat.id)
                  ).length;
                  const folderUrl = (driveConfig.folders as Record<string, string | undefined> | undefined)?.[
                    `${cat.id}Url`
                  ];

                  return (
                    <div
                      key={cat.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{cat.label}</span>
                          <span className="text-[10px] font-mono text-slate-500">/{cat.id}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{cat.description}</p>
                      </div>

                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono tabular-nums text-slate-600">
                          Local: {localCount} • Drive: {remoteCount}
                        </span>
                        {folderUrl && (
                          <a
                            href={folderUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-indigo-600 hover:text-indigo-800 font-semibold text-[11px] flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>Abrir</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* BANCOS CONECTADOS (PERFIS SALVOS) + CHECKPOINTS REMOTOS NO GOOGLE DRIVE */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Saved Drive Profiles */}
            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <Pin className="w-4 h-4 text-indigo-600" />
                  <span>Bancos Google Drive Salvos ({savedDrives.length})</span>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Salve múltiplas unidades ou ambientes (Produção, Homologação) para alternar rapidamente entre planilhas sem reconfigurar.
              </p>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Nome do perfil (ex: Matriz Produção)"
                  value={profileLabelInput}
                  onChange={(e) => setProfileLabelInput(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  disabled={!urlCheck?.valid}
                  onClick={handlePinDriveProfile}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Fixar Conexão</span>
                </button>
              </div>

              {savedDrives.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Nenhuma conexão fixada ainda.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {savedDrives.map((prof) => {
                    const isCurrent = prof.webappUrl === appsScriptUrl.trim();
                    return (
                      <div
                        key={prof.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                          isCurrent ? 'bg-indigo-50/70 border-indigo-200' : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{prof.label}</p>
                          <p className="text-[11px] font-mono text-slate-500 truncate">{prof.webappUrl}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSelectSavedProfile(prof.id)}
                            className={`px-2.5 py-1.5 rounded-lg font-semibold text-[11px] whitespace-nowrap ${
                              isCurrent
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {isCurrent ? 'Ativo' : 'Usar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSavedDrives(removeSavedDriveProfile(prof.id))}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Remote Checkpoints & Drive Files */}
            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <History className="w-4 h-4 text-indigo-600" />
                  <span>Checkpoints & Backups no Drive ({driveFiles.length})</span>
                </div>
                <button
                  type="button"
                  disabled={!urlCheck?.valid || isLoadingFiles}
                  onClick={() => handleRefreshFiles()}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                  <span>Listar Drive</span>
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Rótulo do checkpoint (opcional, ex: pre_virada)"
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  disabled={!urlCheck?.valid || isLoadingFiles}
                  onClick={handleCreateDriveCheckpointNow}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Criar Checkpoint</span>
                </button>
              </div>

              {driveFiles.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Clique em &quot;Listar Drive&quot; para visualizar <code className="font-mono">database_root.json</code>, backups noturnos e checkpoints salvos.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {driveFiles.map((file) => (
                    <div
                      key={file.id}
                      className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 truncate">{file.name}</span>
                          {file.isRoot && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                              ROOT
                            </span>
                          )}
                          {file.folder && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-medium shrink-0">
                              {file.folder}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {(file.size / 1024).toFixed(1)} KB • {new Date(file.lastUpdated).toLocaleString('pt-BR')}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!file.isRoot && file.name.endsWith('.json') && (
                          pendingRestoreFile === file.name ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleRestoreCheckpoint(file.name)}
                                className="px-2 py-1 bg-amber-600 text-white rounded text-[10px] font-bold"
                              >
                                Restaurar
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingRestoreFile(null)}
                                className="px-1.5 py-1 text-slate-500 text-[10px]"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingRestoreFile(file.name)}
                              className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-semibold flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Promover a Root</span>
                            </button>
                          )
                        )}
                        {file.downloadUrl && !file.name.endsWith('.json') && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadFileSmart({
                                fileUrl: file.url,
                                downloadUrl: file.downloadUrl,
                                driveFileId: file.id,
                                fileName: file.name,
                              })
                            }
                            className="p-1.5 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 rounded-lg"
                            title="Baixar arquivo"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-lg"
                          title="Abrir no Google Drive"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Local Backup & Reset */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                <span>Exportar &amp; Importar Backup Local (.json / .xlsx)</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Baixe todas as 53 tabelas em JSON ou Excel (.xlsx no padrão do Google Sheets) ou importe qualquer arquivo <code className="font-mono">.json</code> / <code className="font-mono">.xlsx</code> para restaurar o banco inteiro.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleExportFullJSON}
                  className="flex-1 px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Exportar .json</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadLocalSheetsMirrorXlsx}
                  className="flex-1 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Baixar Planilha (.xlsx)</span>
                </button>

                <label className="flex-1 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Importar JSON / .xlsx</span>
                  <input
                    type="file"
                    accept=".json,.xlsx,.xls"
                    onChange={handleImportJSON}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Database className="w-5 h-5 text-amber-600" />
                <span>Dados Fictícios &amp; Reset Total de Fábrica</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                <strong>Carregar Dados Fictícios</strong> popula alunos, turmas, boletos e contratos de demonstração.{' '}
                <strong>Zerar Tudo</strong> apaga de verdade o banco local, Google Sheets, arquivos do Drive, checkpoints e backups.
              </p>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSeedingDemo || isResetting}
                  onClick={() => setIsSeedConfirmOpen(true)}
                  className="flex-1 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>{isSeedingDemo ? 'Carregando...' : 'Carregar Dados Fictícios'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSeedingDemo || isResetting}
                  onClick={openResetModal}
                  className="flex-1 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-2xs disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Zerar Tudo (BD + Drive)</span>
                </button>
              </div>
            </div>
          </div>

          {/* COFRE DE BACKUPS LOCAIS PROTEGIDOS (SOBREVIVEM AO ZERAR TUDO) */}
          <div className="p-6 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-base text-slate-900 tracking-tight">
                      Backups Locais Protegidos ({localBackups.length})
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Sobrevive ao &quot;Zerar Tudo&quot;
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Sempre que você conecta um link do banco, puxa dados da nuvem ou clica em <strong>Zerar Tudo</strong>, um snapshot completo é guardado no cofre deste aparelho (e espelhado em <code className="font-mono text-slate-700">BackupsLocais/backup_local_latest.json</code>) para restauração imediata.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isLoadingLocalBackups}
                onClick={refreshLocalBackups}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLocalBackups ? 'animate-spin' : ''}`} />
                <span>Atualizar Lista</span>
              </button>
            </div>

            {isLocalDatabaseEmpty && localBackups.length > 0 && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-emerald-900">
                    Sistema vazio no momento — encontramos {localBackups.length} backup(s) local(is) neste aparelho!
                  </p>
                  <p className="text-[11px] text-emerald-800">
                    Último snapshot: <strong>{localBackups[0].label}</strong> ({localBackups[0].stats.students} aluno(s), {localBackups[0].stats.classes} turma(s), {localBackups[0].stats.billets} boleto(s)).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isRestoringLocalBackup}
                  onClick={() => handleRestoreLocalBackup(localBackups[0].id)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isRestoringLocalBackup ? 'Restaurando...' : 'Restaurar Último Backup'}</span>
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-1 gap-2">
                <input
                  type="text"
                  placeholder="Nome do backup local manual (opcional)"
                  value={localBackupLabelInput}
                  onChange={(e) => setLocalBackupLabelInput(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  disabled={isLoadingLocalBackups || isRestoringLocalBackup}
                  onClick={handleCreateLocalBackupNow}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Salvar Backup Local Agora</span>
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={localBackupPushToCloud}
                  onChange={(e) => setLocalBackupPushToCloud(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Ao restaurar, também reenviar para a nuvem (Drive + Sheets)</span>
              </label>
            </div>

            {localBackups.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Nenhum snapshot salvo no cofre local ainda. Conecte uma URL do banco ou clique em &quot;Salvar Backup Local Agora&quot;.
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto subtle-scrollbar">
                {localBackups.map((bkp) => {
                  const reasonLabel =
                    bkp.reason === 'pre_reset'
                      ? 'Pré-Reset'
                      : bkp.reason === 'url_connect'
                      ? 'Conexão URL'
                      : bkp.reason === 'cloud_pull'
                      ? 'Sync Nuvem'
                      : 'Manual';
                  const reasonBadgeClass =
                    bkp.reason === 'pre_reset'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : bkp.reason === 'url_connect'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : bkp.reason === 'cloud_pull'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border-slate-200';

                  return (
                    <div
                      key={bkp.id}
                      className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 truncate">{bkp.label}</span>
                          <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${reasonBadgeClass}`}>
                            {reasonLabel}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {new Date(bkp.createdAt).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                          {bkp.stats.students} alunos • {bkp.stats.classes} turmas • {bkp.stats.courses} cursos • {bkp.stats.billets} boletos • {bkp.stats.transactions} lançamentos ({bkp.stats.totalRecords} registros)
                        </p>
                        {bkp.sourceUrl && (
                          <p className="text-[10px] font-mono text-slate-400 truncate max-w-xl">
                            Origem: {bkp.sourceUrl}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {pendingLocalRestoreId === bkp.id ? (
                          <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-emerald-300">
                            <button
                              type="button"
                              disabled={isRestoringLocalBackup}
                              onClick={() => handleRestoreLocalBackup(bkp.id)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold disabled:opacity-50"
                            >
                              {isRestoringLocalBackup ? 'Restaurando...' : 'Confirmar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingLocalRestoreId(null)}
                              className="px-1.5 py-1 text-slate-500 hover:text-slate-800 text-[11px]"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isRestoringLocalBackup}
                            onClick={() => setPendingLocalRestoreId(bkp.id)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restaurar Backup</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDownloadLocalBackupRecord(bkp)}
                          className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-lg"
                          title="Baixar snapshot em JSON"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        {pendingDeleteLocalId === bkp.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteLocalBackupRecord(bkp.id)}
                              className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteLocalId(null)}
                              className="px-1 py-1 text-slate-500 text-[10px]"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteLocalId(bkp.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                            title="Remover este backup local"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: USUÁRIOS, APROVAÇÕES & LINKS DE CADASTRO */}
      {activeTab === 'acessos' && (
        <UserAccessManagementTab
          currentUserId={currentUserId || store.currentUser.id}
          currentUserRole={sessionRole || store.currentUser.role}
          userAccounts={store.userAccounts || []}
          inviteLinks={store.inviteLinks || []}
          students={store.students}
          teachers={store.teachers}
          colaboradores={store.colaboradores}
          schoolName={store.schoolInfo.name}
          onUpdateAuthCollections={(payload) => store.setAuthCollections(payload, true)}
          onUpsertColaboradorFromApproval={(payload, existingId) => {
            const matched =
              (existingId ? store.colaboradores.find((c) => c.id === existingId) : undefined) ||
              store.colaboradores.find(
                (c) =>
                  (payload.cpf &&
                    c.cpf &&
                    c.cpf.replace(/\D/g, '') === payload.cpf.replace(/\D/g, '')) ||
                  c.name.trim().toLowerCase() === payload.name.trim().toLowerCase()
              );
            if (matched) {
              store.updateColaborador(matched.id, payload);
              return { ...matched, ...payload };
            }
            return store.addColaborador(payload);
          }}
          onCurrentUserUpdated={onCurrentUserUpdated}
          onNotify={(text, type) => showNotification(text, type || 'info')}
        />
      )}

      {/* TAB 5: CADASTRO DA ESCOLA, ASSINATURAS E TESTEMUNHAS */}
      {activeTab === 'escola' && (
        <SchoolSettingsTab onNotify={(text, type) => showNotification(text, type || 'info')} />
      )}

      {/* Seed Demo Data Confirmation Modal */}
      {isSeedConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-amber-700">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Carregar Dados Fictícios?</h3>
                <p className="text-xs text-amber-700 font-medium">Ambiente de demonstração e testes</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Esta ação substitui os registros atuais por alunos, cursos, turmas, boletos, leads e contratos de exemplo. Se o Google Drive &amp; Sheets estiver conectado, os dados de exemplo também serão sincronizados na nuvem. Suas contas de usuário permanecem preservadas.
            </p>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={isSeedingDemo}
                onClick={() => setIsSeedConfirmOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSeedingDemo}
                onClick={handleSeedDemoData}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs transition shadow-xs flex items-center gap-2 disabled:opacity-60"
              >
                {isSeedingDemo && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{isSeedingDemo ? 'Carregando e Sincronizando...' : 'Sim, Carregar Fictícios'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Factory Reset Confirmation Modal */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-rose-200 space-y-4 animate-in fade-in zoom-in-95 my-8">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-11 h-11 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Zerar Tudo (Sistema + Sheets + Drive)</h3>
                <p className="text-xs text-rose-600 font-semibold">
                  Limpeza real de fábrica — os registros não serão preenchidos com dados fictícios
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Esta ação apaga todas as 36 coleções neste navegador, limpa o cofre offline (IndexedDB), limpa os registros de assinaturas GUIE SIGN e — quando conectado — limpa todas as abas do <strong>Google Sheets</strong> e zera o <code className="font-mono">database_root.json</code>. Outros PCs e celulares abertos também serão zerados na próxima sincronização.
            </p>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Escolha o que também será limpo:
              </span>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetWipeFiles}
                  onChange={(e) => setResetWipeFiles(e.target.checked)}
                  disabled={isResetting}
                  className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-slate-700">
                  <strong>Enviar arquivos do Google Drive para a lixeira</strong> (todas as 7 pastas em{' '}
                  <code className="font-mono">/Arquivos</code>: Imagens, Documentos, Contratos, Boletos, Apostilas, Exercícios e Correções)
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetWipeCheckpoints}
                  onChange={(e) => setResetWipeCheckpoints(e.target.checked)}
                  disabled={isResetting}
                  className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-slate-700">
                  <strong>Apagar checkpoints manuais</strong> (<code className="font-mono">/Checkpoints</code>)
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={resetWipeBackups}
                  onChange={(e) => setResetWipeBackups(e.target.checked)}
                  disabled={isResetting}
                  className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-slate-700">
                  <strong>Apagar backups automáticos</strong> (<code className="font-mono">/Backups</code>)
                </span>
              </label>

              <div className="pt-1.5 border-t border-slate-200/80 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={resetKeepSchoolInfo}
                    onChange={(e) => setResetKeepSchoolInfo(e.target.checked)}
                    disabled={isResetting}
                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-slate-700">
                    Manter dados cadastrais da escola (nome, CNPJ, endereço e logo)
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={resetWipeUsers}
                    onChange={(e) => setResetWipeUsers(e.target.checked)}
                    disabled={isResetting}
                    className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  <span className="text-rose-800">
                    <strong>Também apagar contas de usuários/admin</strong> e voltar o primeiro login para{' '}
                    <code className="font-mono">admin / admin</code>
                  </span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 block">
                Para confirmar, digite <span className="font-mono text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">ZERAR TUDO</span> abaixo:
              </label>
              <input
                type="text"
                value={resetConfirmInput}
                onChange={(e) => {
                  setResetConfirmInput(e.target.value);
                  if (resetError) setResetError(null);
                }}
                disabled={isResetting}
                placeholder="ZERAR TUDO"
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500"
              />
            </div>

            {resetError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-medium flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>{resetError}</span>
                </div>
                {onLogout && /sess[aã]o|login|autentica/i.test(resetError) && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsResetConfirmOpen(false);
                      void onLogout();
                    }}
                    className="self-start px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition"
                  >
                    Sair e entrar novamente
                  </button>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isResetting || resetConfirmInput.trim().toUpperCase() !== 'ZERAR TUDO'}
                onClick={handleResetDatabase}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition shadow-xs flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isResetting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Zerando Sistema e Nuvem...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirmar e Zerar Tudo</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Apps Script Code Modal */}
      {showAppsScriptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 my-8 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Código Completo do Google Apps Script (v2.5-Cloud)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Proteção anti-wipe no Drive/Sheets, busca automática da planilha com dados, blocos ilimitados e reconstrução pelo Sheets
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAppsScriptModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs text-slate-700">
              <span className="font-bold text-slate-900 uppercase text-[10px] tracking-wider block">
                Como publicar ou atualizar para v2.5-Cloud:
              </span>
              <ol className="list-decimal pl-4 space-y-1 text-slate-600 text-[11px]">
                <li>Abra seu projeto atual no Google Apps Script (ou acesse <strong>script.new</strong> se for criar do zero).</li>
                <li>Substitua todo o conteúdo de <code className="font-mono">Code.gs</code> pelo código copiado abaixo e salve (Ctrl+S).</li>
                <li>Se já tinha URL, clique em <strong>Implantar</strong> &gt; <strong>Gerenciar implantações</strong> &gt; lápis (Editar) &gt; <strong>Nova versão</strong> &gt; <strong>Implantar</strong> (mantém a mesma URL!). Se for novo, clique em <strong>Nova implantação</strong> &gt; <strong>App da Web</strong> &gt; <strong>Qualquer pessoa</strong>.</li>
                <li>Confira se a URL terminada em <code className="font-mono">/exec</code> está salva no painel acima (ou em <code className="font-mono">GAS_WEBAPP_URL</code> na Vercel).</li>
              </ol>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono text-[11px]">apps-script/Code.gs ({APPS_SCRIPT_SOURCE_CODE.split('\n').length} linhas)</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(APPS_SCRIPT_SOURCE_CODE);
                    showNotification('Código completo Code.gs (v2.5-Cloud) copiado para a área de transferência!', 'success');
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Código Completo</span>
                </button>
              </div>
              <pre className="p-3.5 bg-slate-900 text-emerald-300 rounded-xl font-mono text-[11px] overflow-y-auto max-h-72 leading-relaxed select-all">
                {APPS_SCRIPT_SOURCE_CODE}
              </pre>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAppsScriptModal(false)}
                className="px-5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
