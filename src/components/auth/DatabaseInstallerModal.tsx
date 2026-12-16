import React, { useEffect, useState } from 'react';
import {
  Database,
  ExternalLink,
  Copy,
  Check,
  Download,
  X,
  Code2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  FileSpreadsheet,
  KeyRound,
  Link2,
  ShieldCheck,
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
} from 'lucide-react';
import { toast } from 'sonner';
import { InviteLinkRecord, UserAccount, UserProfile } from '../../types';
import { APPS_SCRIPT_SOURCE_CODE } from '../../services/appsScriptTemplate';
import {
  DriveFoldersMap,
  hydrateRuntimeConfig,
  saveDriveConfig,
  validateGasUrlClient,
} from '../../services/driveDatabase';
import { completeAdminSetup } from '../../services/authService';
import { buildAuthHeaders } from '../../services/sessionToken';

export type OnboardingStep = 'database' | 'admin';

interface DatabaseInstallerModalProps {
  open: boolean;
  mode?: 'onboarding' | 'database_only';
  initialStep?: OnboardingStep;
  databaseAlreadyConnected?: boolean;
  needsAdminSetup?: boolean;
  requiresAdminPasscode?: boolean;
  onClose: () => void;
  onInstalled: () => Promise<void> | void;
  onAdminCompleted?: (payload: {
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: InviteLinkRecord[];
  }) => Promise<void> | void;
}

interface ConnectionResult {
  message: string;
  persistedOnServer?: boolean;
  normalizedUrl?: string;
  version?: string;
  hasDatabase?: boolean;
  securedWithToken?: boolean;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  spreadsheetId?: string;
  exportXlsxUrl?: string;
  folders?: DriveFoldersMap;
}

const CODE_LINES_COUNT = APPS_SCRIPT_SOURCE_CODE.split('\n').length;

export const DatabaseInstallerModal: React.FC<DatabaseInstallerModalProps> = ({
  open,
  mode = 'database_only',
  initialStep = 'database',
  databaseAlreadyConnected = false,
  needsAdminSetup = false,
  requiresAdminPasscode = false,
  onClose,
  onInstalled,
  onAdminCompleted,
}) => {
  const isOnboarding = mode === 'onboarding';
  const showStepper = isOnboarding && needsAdminSetup;

  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [showCode, setShowCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  // Database step state
  const [webappUrl, setWebappUrl] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [testing, setTesting] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<ConnectionResult | null>(null);
  const [installedResult, setInstalledResult] = useState<ConnectionResult | null>(null);

  // Admin completion step state
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep(initialStep);
      setErrorMsg(null);
      setAdminError(null);
      setPingResult(null);
      if (initialStep === 'database' && !databaseAlreadyConnected) {
        setInstalledResult(null);
      }
    }
  }, [open, initialStep, databaseAlreadyConnected]);

  if (!open) return null;

  const trimmedUrl = webappUrl.trim();
  const urlValidation = trimmedUrl ? validateGasUrlClient(trimmedUrl) : null;
  const dbDone = Boolean(databaseAlreadyConnected || installedResult);

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyCode = async () => {
    const ok = await copyTextSafely(APPS_SCRIPT_SOURCE_CODE);
    if (ok) {
      setCopiedCode(true);
      toast.success('Código Code.gs copiado! Cole no Google Apps Script.');
      setTimeout(() => setCopiedCode(false), 2600);
    } else {
      setShowCode(true);
      toast.error('Não foi possível copiar automaticamente. Selecione o código abaixo e pressione Ctrl+C.');
    }
  };

  const handleDownloadCode = () => {
    try {
      const blob = new Blob([APPS_SCRIPT_SOURCE_CODE], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Code.gs';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Arquivo Code.gs baixado!');
    } catch {
      toast.error('Falha ao baixar o arquivo Code.gs.');
    }
  };

  const readJsonResponse = async (
    res: Response
  ): Promise<{ ok: boolean; status: number; json: any; rawText: string; isJson: boolean }> => {
    const rawText = await res.text();
    const trimmed = rawText.trim();
    if (!trimmed) {
      return { ok: res.ok, status: res.status, json: null, rawText, isJson: false };
    }
    try {
      const json = JSON.parse(trimmed);
      return { ok: res.ok, status: res.status, json, rawText, isJson: true };
    } catch {
      return { ok: res.ok, status: res.status, json: null, rawText: trimmed, isJson: false };
    }
  };

  const directPingAppsScript = async (
    normalizedUrl: string,
    token?: string
  ): Promise<ConnectionResult> => {
    const pingUrl = new URL(normalizedUrl);
    pingUrl.searchParams.set('action', 'ping');
    if (token) pingUrl.searchParams.set('token', token);
    pingUrl.searchParams.set('t', String(Date.now()));

    const res = await fetch(pingUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json, text/plain, */*' },
    });
    const parsed = await readJsonResponse(res);
    if (!parsed.isJson || !parsed.json) {
      if (
        parsed.rawText.includes('<!DOCTYPE') ||
        parsed.rawText.includes('<html') ||
        parsed.rawText.includes('accounts.google.com')
      ) {
        throw new Error(
          'O Google Apps Script retornou HTML em vez de JSON. Verifique se publicou como "App da Web", "Executar como: Eu" e "Quem tem acesso: Qualquer pessoa".'
        );
      }
      throw new Error(`O Google Apps Script retornou uma resposta inválida (HTTP ${res.status}).`);
    }
    if (!res.ok || parsed.json.status === 'error' || parsed.json.status === 'unauthorized') {
      throw new Error(
        parsed.json.message || 'O Google Apps Script recusou a conexão. Verifique permissões e token.'
      );
    }
    return {
      message: 'Conexão validada diretamente com o Google Apps Script!',
      persistedOnServer: false,
      normalizedUrl,
      version: parsed.json.version,
      hasDatabase: Boolean(parsed.json.hasDatabase),
      securedWithToken: Boolean(parsed.json.securedWithToken),
      spreadsheetName: parsed.json.spreadsheetName,
      spreadsheetUrl: parsed.json.spreadsheetUrl,
      spreadsheetId: parsed.json.spreadsheetId,
      exportXlsxUrl: parsed.json.exportXlsxUrl,
      folders: parsed.json.folders,
    };
  };

  const handleTestConnection = async () => {
    setErrorMsg(null);
    setPingResult(null);
    const check = validateGasUrlClient(trimmedUrl);
    if (!check.valid) {
      setErrorMsg(check.error || 'Informe uma URL válida terminada em /exec.');
      return;
    }

    setTesting(true);
    try {
      const res = await fetch('/api/server-config', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          bootstrapInstall: true,
          action: 'test_bootstrap',
          webappUrl: check.normalizedUrl,
          apiToken: apiToken.trim() || undefined,
        }),
      });
      const parsed = await readJsonResponse(res);
      if (!parsed.isJson) {
        const direct = await directPingAppsScript(check.normalizedUrl, apiToken.trim() || undefined);
        setPingResult(direct);
        toast.success('Conexão validada com o Google Apps Script!');
        return;
      }
      if (!parsed.ok || parsed.json?.status === 'error') {
        throw new Error(parsed.json?.message || `Falha ao testar conexão (HTTP ${parsed.status}).`);
      }
      setPingResult(parsed.json);
      toast.success('Conexão com Google Apps Script validada!');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao testar a URL do Apps Script.');
    } finally {
      setTesting(false);
    }
  };

  const handleInstallDatabase = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const check = validateGasUrlClient(trimmedUrl);
    if (!check.valid) {
      setErrorMsg(check.error || 'Informe uma URL válida terminada em /exec.');
      return;
    }

    setInstalling(true);
    try {
      const res = await fetch('/api/server-config', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          bootstrapInstall: true,
          verifyPing: true,
          webappUrl: check.normalizedUrl,
          apiToken: apiToken.trim() || undefined,
          autoSync: true,
          passcode: passcode.trim() || undefined,
        }),
      });
      const parsed = await readJsonResponse(res);

      let json: ConnectionResult;
      if (!parsed.isJson) {
        if (requiresAdminPasscode && !isOnboarding) {
          throw new Error(
            `O servidor retornou uma resposta inesperada (HTTP ${parsed.status}). Tente novamente ou configure GAS_WEBAPP_URL no servidor.`
          );
        }
        const direct = await directPingAppsScript(check.normalizedUrl, apiToken.trim() || undefined);
        json = {
          ...direct,
          persistedOnServer: false,
          message:
            'Conexão validada com o Google Drive & Sheets e salva neste dispositivo!',
        };
      } else {
        if (!parsed.ok || parsed.json?.status === 'error') {
          throw new Error(
            parsed.json?.message || `Não foi possível conectar o banco de dados (HTTP ${parsed.status}).`
          );
        }
        json = parsed.json;
      }

      saveDriveConfig({
        webappUrl: json.normalizedUrl || check.normalizedUrl,
        apiToken: apiToken.trim() || '',
        autoSync: true,
        syncStatus: 'connected',
        lastSyncTimestamp: Date.now(),
        lastMessage: 'Banco de dados conectado pelo assistente inicial',
        spreadsheetName: json.spreadsheetName,
        spreadsheetUrl: json.spreadsheetUrl,
        spreadsheetId: json.spreadsheetId,
        exportXlsxUrl: json.exportXlsxUrl,
        folders: json.folders,
        securedWithToken: Boolean(json.securedWithToken),
        version: json.version || 'v2.5-Cloud',
      });

      await hydrateRuntimeConfig();
      await onInstalled();
      setInstalledResult(json);
      toast.success('Banco de dados Google Drive & Sheets conectado!');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao conectar o banco de dados.');
    } finally {
      setInstalling(false);
    }
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const trimmedName = adminName.trim();
    if (trimmedName.length < 2) {
      setAdminError('Informe seu nome completo.');
      return;
    }
    if (adminPassword.length < 6) {
      setAdminError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (adminPassword.trim().toLowerCase() === 'admin' || adminPassword.trim() === '123456') {
      setAdminError('Por segurança, escolha uma senha diferente da senha padrão.');
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setAdminError('As senhas informadas não conferem.');
      return;
    }

    setSavingAdmin(true);
    try {
      const res = await completeAdminSetup({
        name: trimmedName,
        email: adminEmail.trim() || undefined,
        phone: adminPhone.trim() || undefined,
        password: adminPassword,
        passcode: adminPasscode.trim() || undefined,
      });
      toast.success(res.message || 'Cadastro do Administrador concluído!');
      if (onAdminCompleted) {
        await onAdminCompleted({
          user: res.user,
          userAccounts: res.userAccounts,
          inviteLinks: res.inviteLinks,
        });
      }
      onClose();
    } catch (err: any) {
      setAdminError(err?.message || 'Não foi possível concluir o cadastro do administrador.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleSkipDatabase = () => {
    if (isOnboarding && needsAdminSetup) {
      setStep('admin');
    } else {
      onClose();
    }
  };

  const envSnippet = `GAS_WEBAPP_URL="${installedResult?.normalizedUrl || trimmedUrl}"${
    apiToken.trim() ? `\nDRIVE_API_SECRET="${apiToken.trim()}"` : ''
  }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="db-installer-title"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                  step === 'admin'
                    ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-300'
                    : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                }`}
              >
                {step === 'admin' ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : (
                  <Database className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="db-installer-title"
                  className="font-extrabold text-sm sm:text-base tracking-tight truncate"
                >
                  {isOnboarding
                    ? step === 'database'
                      ? 'Conectar Banco de Dados'
                      : 'Concluir Cadastro do Admin'
                    : 'Conectar Banco de Dados (Google Drive & Sheets)'}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                  {step === 'database'
                    ? 'Google Drive & Sheets • Sincronização automática na nuvem'
                    : 'Defina seu nome e nova senha pessoal para substituir admin/admin'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition shrink-0"
              aria-label="Fechar assistente"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {showStepper && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('database')}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition border ${
                  step === 'database'
                    ? 'bg-white text-slate-900 border-white'
                    : dbDone
                    ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30 hover:bg-emerald-500/25'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                    dbDone
                      ? 'bg-emerald-600 text-white'
                      : step === 'database'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  {dbDone ? <Check className="w-3 h-3" /> : '1'}
                </span>
                <span className="truncate">1. Banco de Dados</span>
              </button>

              <button
                type="button"
                onClick={() => setStep('admin')}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition border ${
                  step === 'admin'
                    ? 'bg-white text-slate-900 border-white'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                    step === 'admin'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  2
                </span>
                <span className="truncate">2. Cadastro do Admin</span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 text-slate-800">
          {step === 'database' ? (
            installedResult ? (
              <div className="space-y-4 py-1">
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-extrabold text-emerald-950">
                      Banco de dados conectado com sucesso!
                    </h3>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      {installedResult.message}
                    </p>
                    {(installedResult.version || installedResult.spreadsheetName) && (
                      <p className="text-[11px] font-mono text-emerald-700">
                        {installedResult.version ? `Motor ${installedResult.version}` : ''}
                        {installedResult.spreadsheetName
                          ? ` • ${installedResult.spreadsheetName}`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>

                {(installedResult.spreadsheetUrl || installedResult.folders?.rootUrl) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {installedResult.spreadsheetUrl && (
                      <a
                        href={installedResult.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50/70 transition flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 truncate">
                            Abrir Google Sheets
                          </span>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      </a>
                    )}
                    {installedResult.folders?.rootUrl && (
                      <a
                        href={installedResult.folders.rootUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50/70 transition flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FolderOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 truncate">
                            Abrir Pasta no Drive
                          </span>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      </a>
                    )}
                  </div>
                )}

                {installedResult.persistedOnServer === false && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
                    <p className="font-bold text-amber-950 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Para conectar automaticamente em outros PCs/celulares:</span>
                    </p>
                    <p className="text-[11px] text-amber-800">
                      Adicione esta variável nas configurações de ambiente do servidor:
                    </p>
                    <pre className="p-2.5 rounded-xl bg-slate-900 text-amber-200 font-mono text-[11px] overflow-x-auto">
                      {envSnippet}
                    </pre>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(envSnippet);
                        if (ok) {
                          setCopiedEnv(true);
                          toast.success('Variável copiada!');
                          setTimeout(() => setCopiedEnv(false), 2000);
                        }
                      }}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedEnv ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedEnv ? 'Copiado!' : 'Copiar variável'}</span>
                    </button>
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  {isOnboarding && needsAdminSetup ? (
                    <button
                      type="button"
                      onClick={() => setStep('admin')}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition inline-flex items-center gap-2"
                    >
                      <span>Continuar para Cadastro do Admin</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition inline-flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Concluir</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleInstallDatabase} className="space-y-4">
                {databaseAlreadyConnected && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Um banco de dados Google Drive já está conectado. Você pode avançar ou informar um novo link abaixo.</span>
                  </div>
                )}

                {/* Quick Actions: Open + Copy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span className="text-xs font-bold text-slate-900">Abra o Google Apps Script</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <a
                        href="https://script.new"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Novo projeto</span>
                      </a>
                      <a
                        href="https://script.google.com/home"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
                      >
                        <span>Meus projetos</span>
                      </a>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <span className="text-xs font-bold text-slate-900">Copie o código Code.gs</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="flex-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode ? 'Copiado!' : 'Copiar código'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCode}
                        title="Baixar arquivo Code.gs"
                        className="p-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCode((v) => !v)}
                        title={showCode ? 'Ocultar código' : 'Ver código'}
                        className="px-2.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 transition"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        {showCode ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                </div>

                {showCode && (
                  <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                    <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                      <span>Code.gs • v2.5-Cloud</span>
                      <span>{CODE_LINES_COUNT} linhas</span>
                    </div>
                    <pre className="p-3 text-emerald-300 font-mono text-[11px] overflow-auto max-h-48 leading-relaxed select-all">
                      {APPS_SCRIPT_SOURCE_CODE}
                    </pre>
                  </div>
                )}

                <p className="text-[11px] sm:text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  Apague tudo no editor, cole o código e salve (<strong>Ctrl+S</strong>). Depois clique em{' '}
                  <strong>Implantar &rarr; Nova implantação &rarr; App da Web</strong>, selecione{' '}
                  <strong>Executar como: Eu</strong> e <strong>Quem tem acesso: Qualquer pessoa</strong>, autorize e cole o link abaixo.
                </p>

                {/* Step 3: Paste URL */}
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>Cole o link do App da Web (/exec)</span>
                  </label>
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="url"
                      required
                      value={webappUrl}
                      onChange={(e) => {
                        setWebappUrl(e.target.value);
                        setErrorMsg(null);
                        setPingResult(null);
                      }}
                      placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  {urlValidation && !urlValidation.valid && (
                    <p className="text-[11px] text-rose-600 font-medium">{urlValidation.error}</p>
                  )}

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvanced((v) => !v)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-indigo-700 inline-flex items-center gap-1 transition"
                    >
                      <KeyRound className="w-3 h-3" />
                      <span>
                        {showAdvanced
                          ? 'Ocultar token avançado'
                          : 'Usar token secreto de API (opcional)'}
                      </span>
                    </button>

                    {(showAdvanced || (requiresAdminPasscode && !isOnboarding)) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
                        <input
                          type="password"
                          value={apiToken}
                          onChange={(e) => setApiToken(e.target.value)}
                          placeholder="Token de API do script (opcional)"
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        {requiresAdminPasscode && !isOnboarding && (
                          <input
                            type="password"
                            required
                            value={passcode}
                            onChange={(e) => setPasscode(e.target.value)}
                            placeholder="Código do servidor (ADMIN_PASSCODE)"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {pingResult && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">{pingResult.message}</p>
                      <p className="text-[11px] text-emerald-800">
                        {pingResult.version ? `Versão ${pingResult.version}` : 'Apps Script ativo'}
                        {pingResult.spreadsheetName ? ` • ${pingResult.spreadsheetName}` : ''}
                      </p>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSkipDatabase}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-2 transition"
                  >
                    {isOnboarding && needsAdminSetup
                      ? 'Pular por agora →'
                      : 'Fechar (usar base local)'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testing || installing || !trimmedUrl}
                      className="px-3.5 py-2.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                    >
                      {testing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{testing ? 'Testando...' : 'Testar'}</span>
                    </button>
                    <button
                      type="submit"
                      disabled={testing || installing || !trimmedUrl}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                    >
                      {installing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Database className="w-3.5 h-3.5" />
                      )}
                      <span>{installing ? 'Conectando...' : 'Conectar Banco'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )
          ) : (
            /* Step 2: Concluir Cadastro do Administrador */
            <form onSubmit={handleSaveAdmin} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-start gap-3 text-xs text-indigo-950">
                <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Finalize seu cadastro de Administrador</p>
                  <p className="text-indigo-800 mt-0.5 leading-relaxed">
                    Informe seu nome e crie uma nova senha pessoal. Ao salvar, o acesso inicial{' '}
                    <code className="font-mono bg-indigo-100 px-1 rounded">admin / admin</code> será desativado automaticamente.
                  </p>
                </div>
              </div>

              {adminError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{adminError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Nome completo (usado para login) *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      autoFocus
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Ex: Roberto Fernandes"
                      className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    E-mail (opcional)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="diretor@escola.com.br"
                      className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    WhatsApp / Telefone (opcional)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="(11) 99999-0000"
                      className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Nova senha (mín. 6 caracteres) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-9 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                    >
                      {showAdminPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                    Confirmar nova senha *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={adminConfirmPassword}
                      onChange={(e) => setAdminConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {requiresAdminPasscode && (
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                      Código do Servidor (ADMIN_PASSCODE) *
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="password"
                        required
                        value={adminPasscode}
                        onChange={(e) => setAdminPasscode(e.target.value)}
                        placeholder="Informe o código definido no servidor"
                        className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('database')}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Banco de dados</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="text-xs font-medium text-slate-400 hover:text-slate-700 transition"
                  >
                    Fazer depois
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm transition inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {savingAdmin ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{savingAdmin ? 'Salvando...' : 'Salvar e Entrar no Sistema'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
