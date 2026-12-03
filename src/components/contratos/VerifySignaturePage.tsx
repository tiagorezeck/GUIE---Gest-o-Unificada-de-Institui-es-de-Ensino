import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, Lock, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';

interface Props {
  initialCode?: string;
  onBackToSystem?: () => void;
}

export const VerifySignaturePage: React.FC<Props> = ({ initialCode = '', onBackToSystem }) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(Boolean(initialCode));
  const [verification, setVerification] = useState<any>(null);
  const [disclaimer, setDisclaimer] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const lookup = async (targetCode: string) => {
    const clean = targetCode.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    setVerification(null);
    try {
      const res = await fetch(`/api/guie-sign?action=verify_code&code=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!data?.ok || !data?.valid) {
        setErrorMsg(data?.error || 'Código não encontrado na base oficial do GUIE SIGN.');
      } else {
        setVerification(data.verification);
        setDisclaimer(data.disclaimer || '');
      }
    } catch {
      setErrorMsg('Falha de comunicação ao consultar autenticação.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      lookup(initialCode);
    }
  }, [initialCode]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <header className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="p-2 bg-indigo-600 rounded-xl">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div>
            <h1 className="font-extrabold text-sm sm:text-base">GUIE SIGN — Portal Público de Autenticação</h1>
            <p className="text-[11px] text-slate-300">Verificação de integridade criptográfica e registro eletrônico</p>
          </div>
        </div>
        {onBackToSystem && (
          <button
            type="button"
            onClick={onBackToSystem}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-bold rounded-xl"
          >
            Voltar ao Sistema
          </button>
        )}
      </header>

      <main className="max-w-2xl w-full mx-auto p-4 sm:p-8 space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(codeInput);
          }}
          className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-3"
        >
          <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Código de Verificação GUIE SIGN
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Ex: GUIE-SIGN-XXXX-XXXX-XXXX"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs font-bold outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !codeInput.trim()}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold whitespace-nowrap"
            >
              {loading ? 'Consultando...' : 'Verificar Autenticidade'}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="bg-white rounded-3xl p-6 border border-rose-200 flex items-start gap-3 text-rose-800">
            <XCircle className="w-6 h-6 text-rose-500 shrink-0" />
            <div>
              <h2 className="font-black text-sm">Autenticação Não Localizada</h2>
              <p className="text-xs text-rose-700 mt-1">{errorMsg}</p>
            </div>
          </div>
        )}

        {verification && (
          <div className="bg-white rounded-3xl p-6 border border-emerald-200 shadow-sm space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-emerald-800">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <div>
                  <h2 className="font-black text-base text-slate-900">Assinatura Eletrônica Autêntica</h2>
                  <p className="text-[11px] font-mono text-slate-500">{verification.verificationCode}</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" /> Registro Válido
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Contrato &amp; Versão</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {verification.contractNumber} (Versão {verification.documentVersion})
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Certificado</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">{verification.certificateNumber}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Signatário</span>
                <span className="font-bold text-slate-900">{verification.signerName}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">CPF (Mascarado LGPD)</span>
                <span className="font-mono font-bold text-slate-800 tabular-nums">{verification.signerCpfMasked}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Instituição Contratada</span>
                <span className="font-bold text-slate-900">{verification.schoolName}</span>
                {verification.schoolCnpj && (
                  <span className="block font-mono text-[11px] text-slate-500">CNPJ: {verification.schoolCnpj}</span>
                )}
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Data/Hora &amp; Fluxo</span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {new Date(verification.signedAt).toLocaleString('pt-BR')} (
                  {verification.method === 'qrcode' ? 'QR Code Celular' : 'Tablet Presencial'})
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
              <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-indigo-600" /> Hash SHA-256 do PDF Final Assinado
              </div>
              <div className="font-mono text-xs font-bold text-indigo-900 break-all tabular-nums">
                {verification.finalPdfHash}
              </div>
            </div>

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-[11px] text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {disclaimer ||
                  'Autenticação técnica privada emitida pelo módulo GUIE SIGN. Não substitui certificado ICP-Brasil quando legalmente exigido.'}
              </span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
