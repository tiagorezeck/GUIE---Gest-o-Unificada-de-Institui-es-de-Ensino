import React, { useState } from 'react';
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
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { APPS_SCRIPT_SOURCE_CODE } from '../../services/appsScriptTemplate';
import {
  DriveFoldersMap,
  hydrateRuntimeConfig,
  saveDriveConfig,
  validateGasUrlClient,
} from '../../services/driveDatabase';
import { buildAuthHeaders } from '../../services/sessionToken';

interface DatabaseInstallerModalProps {
  open: boolean;
  requiresAdminPasscode?: boolean;
  onClose: () => void;
  onInstalled: () => Promise<void> | void;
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
  requiresAdminPasscode = false,
  onClose,
  onInstalled,
}) => {
  const [showCode, setShowCode] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const [webappUrl, setWebappUrl] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [testing, setTesting] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pingResult, setPingResult] = useState<ConnectionResult | null>(null);
  const [installedResult, setInstalledResult] = useState<ConnectionResult | null>(null);

  if (!open) return null;

  const trimmedUrl = webappUrl.trim();
  const urlValidation = trimmedUrl ? validateGasUrlClient(trimmedUrl) : null;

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
      toast.success('Código completo do Google Apps Script copiado!');
      setTimeout(() => setCopiedCode(false), 2600);
    } else {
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
      const json = await res.json();
      if (!res.ok || json.status === 'error') {
        throw new Error(json.message || 'Falha ao testar conexão com o Apps Script.');
      }
      setPingResult(json);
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
          webappUrl: check.normalizedUrl,
          apiToken: apiToken.trim() || undefined,
          autoSync: true,
          passcode: passcode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.status === 'error') {
        throw new Error(json.message || 'Não foi possível instalar o banco de dados.');
      }

      saveDriveConfig({
        webappUrl: json.normalizedUrl || check.normalizedUrl,
        apiToken: apiToken.trim() || '',
        autoSync: true,
        syncStatus: 'connected',
        lastSyncTimestamp: Date.now(),
        lastMessage: 'Banco de dados instalado via tela inicial',
        spreadsheetName: json.spreadsheetName,
        spreadsheetUrl: json.spreadsheetUrl,
        spreadsheetId: json.spreadsheetId,
        exportXlsxUrl: json.exportXlsxUrl,
        folders: json.folders,
        securedWithToken: Boolean(json.securedWithToken),
        version: json.version || 'v2.2-Cloud',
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
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 bg-slate-900 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="db-installer-title" className="font-extrabold text-sm sm:text-base tracking-tight truncate">
                Instalação do Banco de Dados (Google Drive & Sheets)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                Motor Apps Script v2.2-Cloud • Cria pastas, planilhas e backups automáticos na sua conta Google
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition shrink-0"
            aria-label="Fechar instalador"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-5 flex-1 text-slate-800">
          {installedResult ? (
            <div className="py-4 space-y-5">
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-emerald-950">
                    Sistema instalado e conectado à nuvem!
                  </h3>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    {installedResult.message}
                  </p>
                  {installedResult.version && (
                    <p className="text-[11px] font-mono text-emerald-700 pt-0.5">
                      Versão detectada: {installedResult.version}
                      {installedResult.spreadsheetName ? ` • Planilha: ${installedResult.spreadsheetName}` : ''}
                    </p>
                  )}
                </div>
              </div>

              {(installedResult.spreadsheetUrl || installedResult.folders?.rootUrl) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {installedResult.spreadsheetUrl && (
                    <a
                      href={installedResult.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50/70 transition flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-900 block truncate">
                            Abrir Planilha no Google Sheets
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {installedResult.spreadsheetName || 'Banco de dados espelhado'}
                          </span>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
                    </a>
                  )}
                  {installedResult.folders?.rootUrl && (
                    <a
                      href={installedResult.folders.rootUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50/70 transition flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FolderOpen className="w-5 h-5 text-indigo-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-900 block truncate">
                            Abrir Pasta no Google Drive
                          </span>
                          <span className="text-[11px] text-slate-500 block truncate">
                            Contratos, backups, fotos e apostilas
                          </span>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-indigo-600 shrink-0" />
                    </a>
                  )}
                </div>
              )}

              {installedResult.persistedOnServer === false && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5 text-xs">
                  <div className="flex items-start gap-2 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Dica para acesso em vários celulares e PCs:</p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        A conexão foi salva neste navegador. Para que novos dispositivos já abram conectados automaticamente em hospedagem serverless, adicione a variável abaixo nas configurações do servidor:
                      </p>
                    </div>
                  </div>
                  <div className="relative">
                    <pre className="p-3 rounded-xl bg-slate-900 text-amber-200 font-mono text-[11px] overflow-x-auto">
                      {envSnippet}
                    </pre>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(envSnippet);
                        if (ok) {
                          setCopiedEnv(true);
                          toast.success('Variáveis copiadas!');
                          setTimeout(() => setCopiedEnv(false), 2000);
                        }
                      }}
                      className="mt-2 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedEnv ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedEnv ? 'Copiado!' : 'Copiar variável de ambiente'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>Concluir e ir para o Login</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Passo 1: Abrir Google Apps Script */}
              <section className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Abra o Google Apps Script na conta Google da escola
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        A pasta do sistema e a planilha do banco de dados serão criadas automaticamente no Google Drive desta conta.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href="https://script.new"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Criar Novo Projeto (script.new)</span>
                      </a>
                      <a
                        href="https://script.google.com/home"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                        <span>Abrir Meus Projetos (script.google.com)</span>
                      </a>
                    </div>
                  </div>
                </div>
              </section>

              {/* Passo 2: Copiar Código e Implantar */}
              <section className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Cole o código do motor <code className="font-mono text-emerald-700">Code.gs</code> e implante como App da Web
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Substitua todo o conteúdo padrão do editor pelo código abaixo ({CODE_LINES_COUNT} linhas).
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedCode ? 'Código Copiado!' : 'Copiar Código Completo'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadCode}
                          className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Baixar Code.gs</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCode((v) => !v)}
                          className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          <span>{showCode ? 'Ocultar código' : 'Ver código'}</span>
                          {showCode ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {showCode && (
                      <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                        <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                          <span>apps-script/Code.gs • v2.2-Cloud</span>
                          <span>{CODE_LINES_COUNT} linhas</span>
                        </div>
                        <pre className="p-3.5 text-emerald-300 font-mono text-[11px] overflow-auto max-h-52 leading-relaxed select-all">
                          {APPS_SCRIPT_SOURCE_CODE}
                        </pre>
                      </div>
                    )}

                    <ol className="list-decimal pl-5 space-y-1 text-[11px] sm:text-xs text-slate-700 bg-white p-3 rounded-xl border border-slate-200">
                      <li>No editor do Apps Script, apague tudo, cole o código copiado e salve (<strong>Ctrl+S</strong>).</li>
                      <li>Clique no botão azul <strong>Implantar</strong> &rarr; <strong>Nova implantação</strong>.</li>
                      <li>No ícone de engrenagem (Selecionar tipo), escolha <strong>App da Web</strong>.</li>
                      <li>
                        Em <em>Executar como</em> deixe <strong>Eu</strong> e em <em>Quem tem acesso</em> selecione{' '}
                        <strong>Qualquer pessoa</strong>.
                      </li>
                      <li>Clique em <strong>Implantar</strong>, autorize o acesso da sua conta Google e copie a <strong>URL do App da Web</strong> (terminada em <code className="font-mono bg-slate-100 px-1 rounded">/exec</code>).</li>
                    </ol>
                  </div>
                </div>
              </section>

              {/* Passo 3: Colar URL e Conectar */}
              <form
                onSubmit={handleInstallDatabase}
                className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 space-y-3.5"
              >
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <div className="flex-1 min-w-0 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Cole o link do App da Web (<code className="font-mono">/exec</code>) e instale
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Ao conectar, o sistema testa a implantação e cria automaticamente a estrutura do banco no Google Drive e Sheets.
                      </p>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                        URL do Google Apps Script (/exec) *
                      </label>
                      <div className="relative">
                        <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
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
                        <p className="text-[11px] text-rose-600 mt-1 font-medium">
                          {urlValidation.error}
                        </p>
                      )}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowAdvanced((v) => !v)}
                        className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>
                          {showAdvanced
                            ? 'Ocultar opções avançadas (token / código de instalação)'
                            : 'Opções avançadas (Token secreto de API, se já configurado)'}
                        </span>
                      </button>

                      {(showAdvanced || requiresAdminPasscode) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Token de API do Script (opcional)
                            </label>
                            <input
                              type="password"
                              value={apiToken}
                              onChange={(e) => setApiToken(e.target.value)}
                              placeholder="Deixe vazio na primeira instalação"
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          {requiresAdminPasscode && (
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Código de Instalação (ADMIN_PASSCODE) *
                              </label>
                              <input
                                type="password"
                                required={requiresAdminPasscode}
                                value={passcode}
                                onChange={(e) => setPasscode(e.target.value)}
                                placeholder="Informe o código do servidor"
                                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>
                          )}
                        </div>
                      )}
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
                        <div className="space-y-0.5">
                          <p className="font-bold">{pingResult.message}</p>
                          <p className="text-[11px] text-emerald-800">
                            {pingResult.version ? `Versão ${pingResult.version}` : 'Apps Script ativo'}
                            {pingResult.spreadsheetName ? ` • Planilha: ${pingResult.spreadsheetName}` : ''}
                            {pingResult.hasDatabase ? ' • Base existente detectada!' : ' • Pronto para criar nova base.'}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold transition"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={testing || installing || !trimmedUrl}
                        className="px-4 py-2.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-300 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                      >
                        {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{testing ? 'Testando...' : 'Testar Conexão'}</span>
                      </button>
                      <button
                        type="submit"
                        disabled={testing || installing || !trimmedUrl}
                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                      >
                        {installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                        <span>{installing ? 'Instalando banco...' : 'Conectar e Instalar Banco'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
