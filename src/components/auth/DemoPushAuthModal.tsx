import React, { useState } from 'react';
import {
  CloudUpload,
  X,
  Lock,
  User,
  Eye,
  EyeOff,
  FileSpreadsheet,
  AlertTriangle,
  Link2,
  RefreshCw,
} from 'lucide-react';
import { UserAccount, UserProfile } from '../../types';
import { loginWithPassword, logoutSession } from '../../services/authService';
import {
  getDriveConfig,
  getEffectiveDriveUrl,
  saveDriveConfig,
  validateGasUrlClient,
} from '../../services/driveDatabase';

interface DemoPushAuthModalProps {
  onClose: () => void;
  onDownloadExcel: () => void;
  onAuthenticatedAndPush: (payload: {
    user: UserProfile;
    userAccounts?: UserAccount[];
    inviteLinks?: any[];
    driveConnected?: boolean;
    hasUrl: boolean;
  }) => Promise<void>;
}

export const DemoPushAuthModal: React.FC<DemoPushAuthModalProps> = ({
  onClose,
  onDownloadExcel,
  onAuthenticatedAndPush,
}) => {
  const existingUrl = getEffectiveDriveUrl();
  const existingToken = getDriveConfig().apiToken || '';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [webappUrl, setWebappUrl] = useState(existingUrl);
  const [apiToken, setApiToken] = useState(existingToken);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUrl = webappUrl.trim();
    if (trimmedUrl) {
      const check = validateGasUrlClient(trimmedUrl);
      if (!check.valid) {
        setError(check.error || 'URL do Google Apps Script inválida.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await loginWithPassword(identifier.trim(), password, true);
      if (res.user.role !== 'master') {
        await logoutSession().catch(() => {});
        setError(
          'Apenas a conta Administrador do Sistema pode gravar os dados demo diretamente no Google Sheets.'
        );
        return;
      }

      let hasUrl = Boolean(res.driveConnected || getEffectiveDriveUrl());
      if (trimmedUrl) {
        const check = validateGasUrlClient(trimmedUrl);
        if (check.valid) {
          saveDriveConfig({
            webappUrl: check.normalizedUrl,
            ...(apiToken.trim() ? { apiToken: apiToken.trim() } : {}),
          });
          hasUrl = true;
        }
      }

      await onAuthenticatedAndPush({
        user: res.user,
        userAccounts: res.userAccounts,
        inviteLinks: res.inviteLinks,
        driveConnected: res.driveConnected,
        hasUrl,
      });
    } catch (err: any) {
      setError(err?.message || 'Não foi possível validar o login de Administrador.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md max-h-[92dvh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-800">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <CloudUpload className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                Enviar Dados Demo p/ Google Sheets
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Preencha todas as abas e cabeçalhos para importação
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Opção rápida sem login: baixar Excel local com todas as abas e cabeçalhos */}
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
            <p className="font-bold text-emerald-950">
              Quer só ver os cabeçalhos das abas agora (sem login)?
            </p>
            <p className="text-[11px] text-emerald-800 leading-relaxed">
              Baixe a planilha modelo (.xlsx) com todas as 42 abas, nomes exatos do Google Sheets, cabeçalhos e linhas de exemplo.
            </p>
            <button
              type="button"
              onClick={onDownloadExcel}
              className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Baixar Modelo Excel Demo (.xlsx)</span>
            </button>
          </div>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-slate-200 w-full" />
            <span className="bg-white px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
              ou enviar para a nuvem (push agora)
            </span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Por segurança, confirme o login de <strong>Administrador</strong> para gravar os dados demo na sua planilha do Google Drive &amp; Sheets.
            </p>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 text-[11px] font-medium">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Usuário Administrador
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Nome do admin (ou admin)"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Senha do Administrador
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                  aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                URL do Google Apps Script (/exec){existingUrl ? ' — já conectada' : ' (opcional)'}
              </label>
              <div className="relative">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="url"
                  value={webappUrl}
                  onChange={(e) => setWebappUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              {!existingUrl && (
                <p className="text-[10px] text-slate-400 mt-1">
                  Se deixar em branco, você será levado para Configurações → Motor BD com os dados demo prontos para enviar.
                </p>
              )}
            </div>

            {webappUrl.trim() && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Token de Segurança (se configurado no script)
                </label>
                <input
                  type="password"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition disabled:opacity-60"
              >
                {submitting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>{submitting ? 'Enviando Demo...' : 'Confirmar e Fazer Push Demo'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
