import React, { useMemo, useState } from 'react';
import {
  Contract,
  DefaultWitness,
  FingerprintBiometryCard,
  GuieSignAuditEntry,
  GuieSignEmailLog,
  SchoolInfo,
  SchoolRepresentative,
  UserProfile,
} from '../../types';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { BiometryFingerprintCard } from '../shared/BiometryFingerprintCard';
import {
  generateContractPdf,
  generateGuieSignCertificatePdf,
  triggerBlobDownload,
} from '../../utils/guieSignPdf';
import { useResolvedMediaUrl } from '../../services/offlineStorage';
import { resolveContractRenderedText } from '../../services/store';
import { buildAuthHeaders } from '../../services/sessionToken';
import {
  X,
  Printer,
  CheckCircle,
  Clock,
  ShieldCheck,
  PenTool,
  FileText,
  Download,
  Lock,
  Copy,
  FileCheck2,
  FilePlus2,
  Mail,
  RefreshCw,
  History,
  EyeOff,
  Users,
  Shuffle,
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  contract: Contract;
  schoolInfo: SchoolInfo;
  representatives: SchoolRepresentative[];
  defaultWitnesses?: DefaultWitness[];
  currentUserRole?: UserProfile['role'];
  guieSignAudits?: GuieSignAuditEntry[];
  onClose: () => void;
  onSignClient?: (contractId: string, signatureDataUrl: string, name: string) => void;
  onSignSchool?: (contractId: string, signatureDataUrl: string, name: string) => void;
  onUpdateWitnesses?: (
    contractId: string,
    selectedWitnessIds: string[],
    witnessSnapshots: Contract['witnessSnapshots']
  ) => void;
  onRandomizeWitnesses?: () => DefaultWitness[];
  onOpenGuieSign?: (contract: Contract) => void;
  onCreateNewVersion?: (contractId: string) => void;
  onUpdateEmailLogs?: (contractId: string, logs: GuieSignEmailLog[]) => void;
  onUpdateFingerprintCard?: (
    contractId: string,
    card: FingerprintBiometryCard | undefined
  ) => void;
  onOpenCreateAddendum?: (contract: Contract) => void;
  onSignAddendum?: (
    contractId: string,
    addendumId: string,
    target: 'client' | 'school',
    signatureDataUrl: string,
    signerName: string
  ) => void;
}

function base64ToBlob(base64: string, mime = 'application/pdf'): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export const ContractViewModal: React.FC<Props> = ({
  contract,
  schoolInfo,
  representatives,
  defaultWitnesses = [],
  currentUserRole = 'master',
  guieSignAudits = [],
  onClose,
  onSignClient,
  onSignSchool,
  onUpdateWitnesses,
  onRandomizeWitnesses,
  onOpenGuieSign,
  onCreateNewVersion,
  onUpdateEmailLogs,
  onUpdateFingerprintCard,
  onOpenCreateAddendum,
  onSignAddendum,
}) => {
  const [signingTarget, setSigningTarget] = useState<'client' | 'school' | null>(null);
  const [signingAddendum, setSigningAddendum] = useState<{
    addendumId: string;
    target: 'client' | 'school';
    addendumNumber: string;
  } | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingCert, setDownloadingCert] = useState(false);
  const [resendingMail, setResendingMail] = useState(false);

  const resolvedLogoUrl = useResolvedMediaUrl(schoolInfo.logoUrl);
  const effectiveLogoUrl =
    resolvedLogoUrl ||
    (schoolInfo.logoUrl && !schoolInfo.logoUrl.startsWith('offline-media://') ? schoolInfo.logoUrl : '');

  const isClientSigned = !!contract.signatureDataUrl;
  const isSchoolSigned = !!contract.schoolSignatureDataUrl;
  const isManualSigned = Boolean(contract.manualSigned);
  const isFullySigned = contract.status === 'Assinado' || isManualSigned || (isClientSigned && isSchoolSigned);
  const isLocked = Boolean(contract.isLockedSigned);

  const canViewBiometricPhoto = ['master', 'secretaria', 'comercial'].includes(currentUserRole);

  const defaultRep =
    representatives.find((r) => r.name === contract.schoolRepresentativeName) ||
    representatives.find((r) => r.isDefault) ||
    representatives[0];
  const repName = contract.schoolRepresentativeName || defaultRep?.name || schoolInfo.directorName;
  const repSigUrl = contract.schoolSignatureDataUrl || defaultRep?.signatureDataUrl;

  const contractAudits = useMemo(
    () =>
      (guieSignAudits || [])
        .filter((a) => a.contractId === contract.id || a.contractNumber === contract.contractNumber)
        .sort((a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)),
    [guieSignAudits, contract.id, contract.contractNumber]
  );

  const activeAddendums = useMemo(
    () => (contract.addendums || []).filter((a) => a.status !== 'Cancelado'),
    [contract.addendums]
  );

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      if (contract.guieSign?.finalPdfBase64 && activeAddendums.length === 0) {
        const blob = base64ToBlob(contract.guieSign.finalPdfBase64, 'application/pdf');
        const safeNum = (contract.contractNumber || 'contrato').replace(/[^a-zA-Z0-9_-]/g, '_');
        triggerBlobDownload(blob, `Contrato_${safeNum}_Assinado.pdf`);
        toast.success('PDF assinado original baixado com integridade SHA-256 preservada!');
      } else {
        const res = await generateContractPdf(contract, schoolInfo, {
          schoolSignatureOverride: repSigUrl,
        });
        triggerBlobDownload(res.blob, res.fileName);
        toast.success(
          activeAddendums.length > 0
            ? `PDF gerado com o contrato original + ${activeAddendums.length} página(s) de Termo Aditivo!`
            : 'Arquivo PDF gerado e baixado!'
        );
      }
    } catch {
      toast.error('Erro ao gerar o PDF do contrato.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadCertificate = async () => {
    if (!contract.guieSign) return;
    setDownloadingCert(true);
    try {
      if (contract.guieSign.certificatePdfBase64) {
        const blob = base64ToBlob(contract.guieSign.certificatePdfBase64, 'application/pdf');
        triggerBlobDownload(blob, `Certificado_GUIE_SIGN_${contract.guieSign.verificationCode}.pdf`);
      } else {
        const verifyUrl = `${window.location.origin}/?verifySign=${encodeURIComponent(
          contract.guieSign.verificationCode
        )}`;
        const cert = await generateGuieSignCertificatePdf(contract, schoolInfo, contract.guieSign, verifyUrl);
        triggerBlobDownload(cert.blob, cert.fileName);
      }
      toast.success('Certificado GUIE SIGN baixado em PDF!');
    } catch {
      toast.error('Erro ao gerar o certificado em PDF.');
    } finally {
      setDownloadingCert(false);
    }
  };

  const handleResendEmails = async () => {
    if (!contract.guieSign) return;
    setResendingMail(true);
    try {
      const gs = contract.guieSign;
      let contractBase64 = gs.finalPdfBase64;
      let certBase64 = gs.certificatePdfBase64;

      if (!contractBase64) {
        const pdf = await generateContractPdf(contract, schoolInfo, { schoolSignatureOverride: repSigUrl });
        contractBase64 = pdf.base64;
      }
      if (!certBase64) {
        const verifyUrl = `${window.location.origin}/?verifySign=${encodeURIComponent(gs.verificationCode)}`;
        const cert = await generateGuieSignCertificatePdf(contract, schoolInfo, gs, verifyUrl);
        certBase64 = cert.base64;
      }

      const prevAttempts: Record<string, number> = {};
      (gs.emailLogs || []).forEach((l) => {
        prevAttempts[l.recipientType] = l.attempts || 1;
      });

      const res = await fetch('/api/guie-sign?action=send_emails', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          contractNumber: contract.contractNumber,
          verificationCode: gs.verificationCode,
          certificateNumber: gs.certificateNumber,
          signerName: gs.signerName,
          signerEmail: gs.signerEmail,
          schoolName: schoolInfo.name || schoolInfo.razaoSocial,
          schoolEmail: schoolInfo.email,
          finalPdfHash: gs.finalPdfHash,
          contractPdfBase64: contractBase64,
          certificatePdfBase64: certBase64,
          previousAttempts: prevAttempts,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data?.emailLogs) && onUpdateEmailLogs) {
        onUpdateEmailLogs(contract.id, data.emailLogs);
        if (data.ok) {
          toast.success('Reenvio aceito pelo servidor SMTP com o código original preservado!');
        } else {
          toast.warning('Falha no envio SMTP registrada no histórico (sem simulação).');
        }
      }
    } catch {
      toast.error('Erro de comunicação ao reenviar e-mails.');
    } finally {
      setResendingMail(false);
    }
  };

  const handleConfirmSignature = (dataUrl: string) => {
    if (signingAddendum && onSignAddendum) {
      const signerName =
        signingAddendum.target === 'client'
          ? contract.responsibleName || contract.studentName
          : repName;
      onSignAddendum(
        contract.id,
        signingAddendum.addendumId,
        signingAddendum.target,
        dataUrl,
        signerName
      );
      toast.success(
        `Assinatura do ${signingAddendum.addendumNumber} (${
          signingAddendum.target === 'client' ? 'Contratante' : 'Escola'
        }) registrada sem alterar o contrato original!`
      );
      setSigningAddendum(null);
      return;
    }

    if (signingTarget === 'client' && onSignClient && !isLocked) {
      onSignClient(contract.id, dataUrl, contract.responsibleName || contract.studentName);
      toast.success('Assinatura do Contratante registrada com sucesso!');
    } else if (signingTarget === 'school' && onSignSchool) {
      onSignSchool(contract.id, dataUrl, repName);
      toast.success('Assinatura do Representante da Escola registrada com sucesso!');
    }
    setSigningTarget(null);
  };

  const witnesses = useMemo(() => (contract.witnessSnapshots || []).slice(0, 2), [contract.witnessSnapshots]);

  const selectedWitness1Id =
    contract.selectedWitnessIds?.[0] || witnesses[0]?.id || '';
  const selectedWitness2Id =
    contract.selectedWitnessIds?.[1] || witnesses[1]?.id || '';

  const applyWitnessSelection = (w1Id: string, w2Id: string) => {
    if (!onUpdateWitnesses || isLocked) return;
    const w1 = defaultWitnesses.find((w) => w.id === w1Id);
    const w2 = defaultWitnesses.find((w) => w.id === w2Id);
    const chosen = [w1, w2].filter(Boolean) as DefaultWitness[];
    onUpdateWitnesses(
      contract.id,
      chosen.map((w) => w.id),
      chosen.map((w) => ({
        id: w.id,
        name: w.name,
        cpf: w.cpf,
        signatureDataUrl: w.signatureDataUrl,
      }))
    );
  };

  const displayRenderedHtml = useMemo(() => {
    return resolveContractRenderedText(contract, { resolvedLogoUrl: effectiveLogoUrl });
  }, [contract, effectiveLogoUrl]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[93vh]">
        {/* Modal Header (Hidden on Print) */}
        <div className="no-print px-5 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <span className="p-2 bg-indigo-600 rounded-xl shrink-0">
              <FileText className="w-5 h-5 text-white" />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-sm sm:text-base leading-tight truncate">
                Contrato de Prestação de Serviços Educacionais
              </h3>
              <p className="text-xs text-slate-300 font-mono truncate tabular-nums">
                {contract.contractNumber} (V{contract.documentVersion || 1}) • {contract.studentName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isManualSigned && !isLocked && contract.status !== 'Cancelado' && onOpenGuieSign && (
              <button
                type="button"
                onClick={() => onOpenGuieSign(contract)}
                className="px-3.5 py-1.5 text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center space-x-1.5 transition shadow-xs whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Assinar via GUIE SIGN</span>
              </button>
            )}

            {contract.status !== 'Cancelado' && onOpenCreateAddendum && (
              <button
                type="button"
                onClick={() => onOpenCreateAddendum(contract)}
                className="px-3.5 py-1.5 text-xs font-extrabold bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl flex items-center space-x-1.5 transition shadow-xs whitespace-nowrap"
                title="Gerar Termo Aditivo mantendo contrato e assinaturas originais intactos"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>+ Aditivo</span>
              </button>
            )}

            {!isManualSigned && isLocked && onCreateNewVersion && (
              <button
                type="button"
                onClick={() => onCreateNewVersion(contract.id)}
                className="px-3.5 py-1.5 text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl flex items-center space-x-1.5 transition shadow-xs whitespace-nowrap"
              >
                <Copy className="w-4 h-4" />
                <span>Criar Nova Versão</span>
              </button>
            )}

            {!isManualSigned && !isLocked && !isClientSigned && onSignClient && (
              <button
                type="button"
                onClick={() => setSigningTarget('client')}
                className="px-3 py-1.5 text-xs font-bold bg-slate-700 hover:bg-slate-600 text-white rounded-xl flex items-center space-x-1.5 transition whitespace-nowrap"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Assinatura Rápida</span>
              </button>
            )}

            {!isManualSigned && !isSchoolSigned && !repSigUrl && onSignSchool && (
              <button
                type="button"
                onClick={() => setSigningTarget('school')}
                className="px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl flex items-center space-x-1.5 transition whitespace-nowrap"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Assinar Escola</span>
              </button>
            )}

            {!isManualSigned && (
              <>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPdf}
                  className="px-3.5 py-1.5 text-xs font-bold bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white rounded-xl flex items-center space-x-1.5 transition whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>{downloadingPdf ? 'Gerando...' : 'Baixar PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl flex items-center space-x-1.5 transition whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Strip (Hidden on Print) */}
        <div className="no-print px-6 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold ${
                isFullySigned
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-amber-100 text-amber-800 border border-amber-300'
              }`}
            >
              {isFullySigned ? (
                <>
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  {isManualSigned
                    ? 'Já Assinado Manualmente (Legado)'
                    : isLocked
                    ? 'Autenticado & Bloqueado (GUIE SIGN)'
                    : 'Assinado'}
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-amber-600" />
                  Aguardando Assinatura(s)
                </>
              )}
            </span>

            {!isManualSigned && (
              <span className="text-slate-500 font-medium">
                Cliente: {isClientSigned ? '✅ Assinado' : '⏳ Pendente'} • Escola:{' '}
                {isSchoolSigned || repSigUrl ? '✅ Assinado' : '⏳ Pendente'}
              </span>
            )}
          </div>

          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {isManualSigned
              ? `Contrato Nº ${contract.contractNumber}`
              : `Hash: ${contract.guieSign?.finalPdfHash?.slice(0, 24) || contract.hashValidation?.substring(0, 24)}...`}
          </span>
        </div>

        {/* Inline Signature Pad when active (Main Contract or Addendum) */}
        {(signingTarget || signingAddendum) && (
          <div className="no-print p-6 bg-indigo-50 border-b border-indigo-200 shrink-0">
            {signingAddendum && (
              <p className="text-xs font-bold text-indigo-900 mb-2">
                Assinando {signingAddendum.addendumNumber} ({signingAddendum.target === 'client' ? 'Contratante' : 'Representante da Escola'}) — o contrato original permanece intocado.
              </p>
            )}
            <DigitalSignaturePad
              signeeName={
                (signingAddendum?.target || signingTarget) === 'client'
                  ? contract.responsibleName || contract.studentName
                  : repName
              }
              onConfirm={handleConfirmSignature}
              onCancel={() => {
                setSigningTarget(null);
                setSigningAddendum(null);
              }}
            />
          </div>
        )}

        {/* Printable Contract A4 Document OR Manual Signed Summary */}
        {isManualSigned ? (
          <div className="printable-area p-6 sm:p-8 overflow-y-auto flex-1 text-slate-800 space-y-5 text-xs font-sans">
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <FileCheck2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-extrabold text-sm text-emerald-950">
                  Contrato Já Assinado Manualmente (Arquivo Físico / Legado)
                </h4>
                <p className="text-emerald-800 leading-relaxed">
                  Este contrato foi marcado como <strong>já assinado manualmente</strong> antes da implantação do sistema. Portanto, o modelo de contrato do sistema não foi gerado e não há necessidade de assinatura eletrônica.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Nº do Contrato</span>
                <strong className="font-mono text-base text-slate-900">{contract.contractNumber}</strong>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Aluno / Contratante</span>
                <strong className="text-sm text-slate-900 block">{contract.studentName}</strong>
                <span className="text-[11px] text-slate-500 font-mono">CPF: {contract.studentCpf}</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Curso & Turma</span>
                <strong className="text-sm text-slate-900 block">{contract.courseName}</strong>
                <span className="text-[11px] text-slate-600">{contract.className}</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Condições Financeiras</span>
                <strong className="font-mono text-sm text-slate-900 block">
                  {contract.installments}x de R$ {(contract.installmentValue || 0).toFixed(2)}
                </strong>
                <span className="text-[11px] text-slate-500">
                  Total: R$ {(contract.totalAmount || 0).toFixed(2)} • Venc. dia {contract.dueDay}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Vigência</span>
                <strong className="font-mono text-xs text-slate-900 block">
                  {contract.startDate ? new Date(contract.startDate).toLocaleDateString('pt-BR') : '-'} até{' '}
                  {contract.endDate ? new Date(contract.endDate).toLocaleDateString('pt-BR') : '-'}
                </strong>
                <span className="text-[11px] text-emerald-700 font-semibold">Status: Assinado Manualmente</span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Observações</span>
                <span className="text-slate-700">{contract.notes || 'Sem observações adicionais.'}</span>
              </div>
            </div>

            {Array.isArray(contract.addendums) && contract.addendums.length > 0 && (
              <div className="space-y-6 pt-4 border-t border-slate-200">
                <div className="no-print flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-extrabold text-sm text-slate-900 uppercase tracking-wide flex items-center gap-2">
                    <FilePlus2 className="w-4 h-4 text-indigo-600" />
                    <span>Páginas Adicionais — Termos Aditivos ({contract.addendums.length})</span>
                  </h4>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Contrato principal e assinaturas originais mantidos inalterados
                  </span>
                </div>
                {contract.addendums.map((ad, adIdx) => (
                  <div
                    key={ad.id}
                    className="print-page-break space-y-3 border-2 border-indigo-200 rounded-2xl p-5 bg-white shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-100 text-[11px]">
                      <span className="font-black uppercase tracking-wider text-indigo-900">
                        Página Adicional {adIdx + 1}/{contract.addendums?.length} • Anexo Integrante do Contrato Nº{' '}
                        {contract.contractNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                          ad.status === 'Assinado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ad.status === 'Cancelado'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ad.status}
                      </span>
                    </div>
                    <div dangerouslySetInnerHTML={{ __html: ad.renderedHtml }} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                      <div className="text-center space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                        <div className="h-14 flex items-center justify-center">
                          {ad.schoolSignatureDataUrl ? (
                            <img src={ad.schoolSignatureDataUrl} alt="Assinatura Escola Aditivo" className="max-h-12 object-contain" />
                          ) : onSignAddendum && ad.status !== 'Cancelado' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSigningAddendum({
                                  addendumId: ad.id,
                                  target: 'school',
                                  addendumNumber: ad.addendumNumber,
                                })
                              }
                              className="no-print px-2.5 py-1 bg-indigo-600 text-white rounded-lg text-[11px] font-bold"
                            >
                              Assinar Aditivo (Escola)
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Aguardando Escola</span>
                          )}
                        </div>
                        <div className="border-t border-slate-300 pt-1 text-[11px] font-bold text-slate-900">
                          {ad.schoolSignedByName || repName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Contratada • Aditivo {ad.addendumNumber}
                          {ad.schoolSignedAt ? ` (${new Date(ad.schoolSignedAt).toLocaleDateString('pt-BR')})` : ''}
                        </div>
                      </div>
                      <div className="text-center space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                        <div className="h-14 flex items-center justify-center">
                          {ad.clientSignatureDataUrl ? (
                            <img src={ad.clientSignatureDataUrl} alt="Assinatura Cliente Aditivo" className="max-h-12 object-contain" />
                          ) : onSignAddendum && ad.status !== 'Cancelado' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSigningAddendum({
                                  addendumId: ad.id,
                                  target: 'client',
                                  addendumNumber: ad.addendumNumber,
                                })
                              }
                              className="no-print px-2.5 py-1 bg-slate-800 text-white rounded-lg text-[11px] font-bold"
                            >
                              Assinar Aditivo (Cliente)
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Aguardando Contratante</span>
                          )}
                        </div>
                        <div className="border-t border-slate-300 pt-1 text-[11px] font-bold text-slate-900">
                          {ad.clientSignedByName || contract.responsibleName || contract.studentName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Contratante • Aditivo {ad.addendumNumber}
                          {ad.clientSignedAt ? ` (${new Date(ad.clientSignedAt).toLocaleDateString('pt-BR')})` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
        <div className="printable-area p-6 sm:p-8 overflow-y-auto flex-1 text-slate-800 space-y-6 text-xs leading-relaxed font-sans">
          {!displayRenderedHtml?.includes('data-ficha-matricula="true"') && (
            <>
              <div className="border border-slate-300 rounded-2xl overflow-hidden bg-white">
                <div className="bg-slate-900 text-white text-center font-extrabold uppercase tracking-wide py-2 px-4 text-xs">
                  INSTRUMENTO PARTICULAR DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS
                </div>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-gradient-to-r from-slate-50 via-white to-slate-50">
                  <div className="sm:col-span-2 flex items-center justify-center">
                    {effectiveLogoUrl ? (
                      <div className="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shadow-2xs">
                        <img
                          src={effectiveLogoUrl}
                          alt={schoolInfo.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 flex items-center justify-center font-black text-lg">
                        {(schoolInfo.name || 'IE').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="sm:col-span-7 space-y-0.5 text-[11px]">
                    <div className="text-[9px] font-black uppercase tracking-widest text-indigo-700">
                      Contratada • Instituição de Ensino
                    </div>
                    <h2 className="text-sm font-black tracking-tight text-slate-900 uppercase">
                      {schoolInfo.name || schoolInfo.razaoSocial}
                    </h2>
                    <p className="text-slate-700">
                      <strong>Razão Social:</strong> {schoolInfo.razaoSocial || schoolInfo.name} •{' '}
                      <strong>CNPJ:</strong> <span className="font-mono">{schoolInfo.cnpj}</span>
                    </p>
                    <p className="text-slate-700">
                      <strong>Endereço:</strong> {schoolInfo.address} — {schoolInfo.city}/{schoolInfo.state}
                    </p>
                    <p className="text-slate-600 flex flex-wrap gap-x-4">
                      {schoolInfo.phone && (
                        <span>
                          <strong>Tel:</strong> <span className="font-mono">{schoolInfo.phone}</span>
                        </span>
                      )}
                      {schoolInfo.email && (
                        <span>
                          <strong>E-mail:</strong> {schoolInfo.email}
                        </span>
                      )}
                      {schoolInfo.directorName && (
                        <span>
                          <strong>Direção:</strong> {schoolInfo.directorName}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="sm:col-span-3 bg-white border border-slate-300 rounded-xl p-2.5 text-[11px] font-mono sm:text-right">
                    <div className="text-[9px] font-sans font-bold uppercase text-slate-400">Contrato Nº</div>
                    <div className="font-black text-slate-900">{contract.contractNumber}</div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="font-bold text-slate-900 block mb-1">CONTRATADA (ESCOLA):</span>
                  <p className="text-slate-700">
                    <strong>{schoolInfo.razaoSocial || schoolInfo.name}</strong>, inscrita no CNPJ sob o nº {schoolInfo.cnpj}, com sede em {schoolInfo.address}, {schoolInfo.city} - {schoolInfo.state}.
                  </p>
                </div>

                <div>
                  <span className="font-bold text-slate-900 block mb-1">CONTRATANTE / ALUNO:</span>
                  <p className="text-slate-700">
                    <strong>{contract.responsibleName || contract.studentName}</strong>, inscrito no CPF/CNPJ nº{' '}
                    <strong>{contract.studentCpf}</strong>, matriculado no curso <strong>{contract.courseName}</strong> ({contract.className}).
                  </p>
                </div>
              </div>
            </>
          )}

          {/* Main Contract Body Text */}
          <div className="space-y-4">
            {displayRenderedHtml ? (
              <div dangerouslySetInnerHTML={{ __html: displayRenderedHtml }} />
            ) : (
              <div className="space-y-3">
                <div>
                  <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA PRIMEIRA - DO OBJETO</h4>
                  <p>
                    O presente contrato tem por objeto a prestação de serviços educacionais pela CONTRATADA ao CONTRATANTE para o curso de <strong>{contract.courseName}</strong>, na turma <strong>{contract.className}</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* FIXED STRUCTURAL SIGNATURE BLOCKS */}
          <div className="pt-8 space-y-6 border-t border-slate-200">
            <p className="text-right text-xs text-slate-600 tabular-nums">
              {schoolInfo.city} - {schoolInfo.state},{' '}
              {new Date(contract.createdAt || Date.now()).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
              .
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
              {/* BLOCK 1: SCHOOL REPRESENTATIVE */}
              <div className="text-center space-y-1.5 flex flex-col justify-end bg-slate-50/50 p-4 rounded-2xl border border-slate-200">
                <div className="h-20 flex items-center justify-center">
                  {repSigUrl ? (
                    <img
                      src={repSigUrl}
                      alt="Assinatura Digital da Escola"
                      className="max-h-16 max-w-full object-contain filter contrast-125"
                    />
                  ) : (
                    <div className="text-slate-400 italic text-[11px] border border-dashed border-slate-300 rounded px-3 py-1">
                      Aguardando Assinatura do Representante
                    </div>
                  )}
                </div>
                <div className="border-t border-slate-400 mx-4 pt-2"></div>
                <p className="font-bold text-xs text-slate-900">{repName}</p>
                <p className="text-[11px] text-slate-500 font-medium">
                  Contratada • {defaultRep?.title || 'Representante Legal'} ({schoolInfo.name})
                </p>
              </div>

              {/* BLOCK 2: CLIENT / CONTRATANTE */}
              <div className="text-center space-y-1.5 flex flex-col justify-end bg-slate-50/50 p-4 rounded-2xl border border-slate-200">
                <div className="h-20 flex items-center justify-center">
                  {contract.signatureDataUrl ? (
                    <img
                      src={contract.signatureDataUrl}
                      alt="Assinatura Digital do Cliente"
                      className="max-h-16 max-w-full object-contain filter contrast-125"
                    />
                  ) : (
                    <div className="text-slate-400 italic text-[11px] border border-dashed border-slate-300 rounded px-3 py-1">
                      Aguardando Assinatura do Cliente
                    </div>
                  )}
                </div>
                <div className="border-t border-slate-400 mx-4 pt-2"></div>
                <p className="font-bold text-xs text-slate-900">{contract.responsibleName || contract.studentName}</p>
                <p className="text-[11px] text-slate-500 font-medium tabular-nums">
                  Contratante / Responsável legal • CPF: {contract.responsibleCpf || contract.studentCpf}
                </p>
                {contract.signedAt && (
                  <p className="text-[10px] text-emerald-700 font-mono font-bold pt-0.5 tabular-nums">
                    Assinado em: {new Date(contract.signedAt).toLocaleString('pt-BR')}
                  </p>
                )}
              </div>
            </div>

            {/* Seller Signature (when present) */}
            {(contract.sellerName || contract.sellerSignatureDataUrl) && (
              <div className="bg-slate-50/70 p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Consultor / Vendedor Habilitado
                  </span>
                  <span className="font-bold text-xs text-slate-900">{contract.sellerName}</span>
                </div>
                {contract.sellerSignatureDataUrl ? (
                  <img
                    src={contract.sellerSignatureDataUrl}
                    alt="Assinatura do Vendedor"
                    className="h-12 max-w-[200px] object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-400 italic">Sem assinatura digital habilitada</span>
                )}
              </div>
            )}

            {/* 2 Witnesses near footer (CPF + Signature from Witness Database) */}
            <div className="border border-slate-300 rounded-xl p-4 space-y-4 bg-white text-[11px] text-slate-700">
              {!isLocked && defaultWitnesses.length > 0 && onUpdateWitnesses && (
                <div className="no-print bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[11px] text-indigo-950 uppercase tracking-wider flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      Banco de Testemunhas (Selecionar para Assinatura)
                    </span>
                    {onRandomizeWitnesses && (
                      <button
                        type="button"
                        onClick={() => {
                          const picked = onRandomizeWitnesses();
                          const two = picked.slice(0, 2);
                          onUpdateWitnesses(
                            contract.id,
                            two.map((w) => w.id),
                            two.map((w) => ({
                              id: w.id,
                              name: w.name,
                              cpf: w.cpf,
                              signatureDataUrl: w.signatureDataUrl,
                            }))
                          );
                          toast.success('2 testemunhas aleatórias preenchidas no rodapé do contrato!');
                        }}
                        className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition"
                      >
                        <Shuffle className="w-3 h-3" /> Sortear 2 Testemunhas
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Testemunha 1</label>
                      <select
                        value={selectedWitness1Id}
                        onChange={(e) => applyWitnessSelection(e.target.value, selectedWitness2Id)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">Selecionar do banco de testemunhas...</option>
                        {defaultWitnesses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} • CPF: {w.cpf}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Testemunha 2</label>
                      <select
                        value={selectedWitness2Id}
                        onChange={(e) => applyWitnessSelection(selectedWitness1Id, e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">Selecionar do banco de testemunhas...</option>
                        {defaultWitnesses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} • CPF: {w.cpf}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[0, 1].map((idx) => {
                  const w = witnesses[idx];
                  return (
                    <div key={idx} className="space-y-1.5">
                      <div className="font-bold text-slate-900 uppercase text-[10px] tracking-wider">
                        TESTEMUNHA {idx + 1}
                      </div>
                      <div className="h-10 border-b border-slate-400 flex items-end pb-1">
                        {w?.signatureDataUrl ? (
                          <img
                            src={w.signatureDataUrl}
                            alt={`Assinatura Testemunha ${idx + 1}`}
                            className="h-9 object-contain"
                          />
                        ) : null}
                      </div>
                      <div>
                        Nome: <strong>{w?.name || '______________________________________'}</strong>
                      </div>
                      <div className="font-mono tabular-nums">
                        CPF: <strong>{w?.cpf || '__________________'}</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* EVIDÊNCIAS DE ASSINATURA — GUIE SIGN (Seção 9) */}
            {(contract.guieSign || contractAudits.length > 0) && (
              <div className="border-2 border-indigo-200 rounded-2xl p-5 bg-indigo-50/40 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 pb-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-indigo-600" />
                    <h4 className="font-black text-xs sm:text-sm uppercase tracking-wider text-slate-900">
                      EVIDÊNCIAS DE ASSINATURA — GUIE SIGN
                    </h4>
                  </div>
                  {contract.guieSign && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={downloadingCert}
                        onClick={handleDownloadCertificate}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>{downloadingCert ? 'Gerando...' : 'Baixar Certificado GUIE SIGN (PDF)'}</span>
                      </button>
                      <a
                        href={`/?verifySign=${encodeURIComponent(contract.guieSign.verificationCode)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-[11px] font-bold flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5 text-emerald-600" /> Verificar Código
                      </a>
                    </div>
                  )}
                </div>

                {contract.guieSign && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Biometric Photo Card */}
                      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 space-y-2">
                        <div className="text-[10px] font-extrabold uppercase text-slate-500">
                          Registro Fotográfico (Selfie)
                        </div>
                        {canViewBiometricPhoto ? (
                          contract.guieSign.photoDataUrl ? (
                            <>
                              <img
                                src={contract.guieSign.photoDataUrl}
                                alt="Selfie do Contratante"
                                className="w-full h-36 object-cover rounded-xl border border-slate-200"
                              />
                              <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                                Capturada em:{' '}
                                {contract.guieSign.photoCapturedAt
                                  ? new Date(contract.guieSign.photoCapturedAt).toLocaleString('pt-BR')
                                  : '-'}
                              </div>
                            </>
                          ) : (
                            <div className="p-3 bg-amber-50 rounded-xl text-[11px] text-amber-800">
                              Exceção técnica registrada: {contract.guieSign.photoFailureReason || 'Câmera indisponível'}
                            </div>
                          )
                        ) : (
                          <div className="p-4 bg-slate-100 rounded-xl text-center space-y-1 text-[11px] text-slate-500">
                            <EyeOff className="w-5 h-5 mx-auto text-slate-400" />
                            <span>Imagem facial restrita a ADM, Secretaria e Comercial.</span>
                          </div>
                        )}
                      </div>

                      {/* Technical Telemetry */}
                      <div className="md:col-span-2 bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Código de Verificação &amp; Certificado
                          </span>
                          <span className="font-mono font-black text-indigo-800">
                            {contract.guieSign.verificationCode}
                          </span>
                          <span className="block font-mono text-[10px] text-slate-500">
                            {contract.guieSign.certificateNumber}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Operação &amp; Fluxo
                          </span>
                          <span className="font-mono font-bold text-slate-800">
                            {contract.guieSign.operationId}
                          </span>
                          <span className="block text-slate-600">
                            {contract.guieSign.method === 'qrcode' ? 'QR Code Celular' : 'Tablet Presencial'} • Versão{' '}
                            {contract.guieSign.version}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Concordância Expressa
                          </span>
                          <span className="font-mono text-emerald-700 font-bold tabular-nums">
                            Aceita em {new Date(contract.guieSign.consentAt).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Confirmação OTP
                          </span>
                          <span className="text-slate-700">
                            {contract.guieSign.otpValidation?.valid
                              ? `Validado (${contract.guieSign.otpValidation.destinationMasked}) em ${new Date(
                                  contract.guieSign.otpValidation.validatedAt || ''
                                ).toLocaleString('pt-BR')}`
                              : contract.guieSign.otpValidation?.methodNote || 'Conferência presencial'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            IP &amp; Dispositivo
                          </span>
                          <span className="font-mono text-slate-800 break-all">
                            {contract.guieSign.signerIp} — {contract.guieSign.signerDevice}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Hash SHA-256 do PDF Final
                          </span>
                          <span className="font-mono text-[10px] font-bold text-slate-900 break-all tabular-nums">
                            {contract.guieSign.finalPdfHash}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Email Delivery Logs */}
                    <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-slate-800 flex items-center gap-1.5">
                          <Mail className="w-4 h-4 text-indigo-600" />
                          Envio Automático das Cópias por E-mail
                        </span>
                        <button
                          type="button"
                          disabled={resendingMail}
                          onClick={handleResendEmails}
                          className="no-print px-3 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                        >
                          <RefreshCw className={`w-3 h-3 ${resendingMail ? 'animate-spin' : ''}`} />
                          <span>Reenviar</span>
                        </button>
                      </div>
                      {(!contract.guieSign.emailLogs || contract.guieSign.emailLogs.length === 0) && (
                        <p className="text-[11px] text-slate-500">Nenhum disparo registrado até o momento.</p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(contract.guieSign.emailLogs || []).map((log) => (
                          <div
                            key={log.id}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <strong className="text-slate-900">
                                {log.recipientType === 'contratante' ? 'Contratante' : 'Escola'}: {log.recipientEmail}
                              </strong>
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                  log.status === 'Aceito pelo servidor' || log.status === 'Entregue'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {log.status}
                              </span>
                            </div>
                            {log.serverMessageId && (
                              <div className="font-mono text-[10px] text-slate-500">ID: {log.serverMessageId}</div>
                            )}
                            {log.errorMessage && <div className="text-[10px] text-rose-600">{log.errorMessage}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* Full Audit Trail including aborted/cancelled attempts */}
                {contractAudits.length > 0 && (
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
                    <div className="text-[11px] font-extrabold text-slate-800 flex items-center gap-1.5">
                      <History className="w-4 h-4 text-slate-600" />
                      <span>Histórico Completo de Operações e Tentativas ({contractAudits.length})</span>
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px]">
                      {contractAudits.map((a) => (
                        <div
                          key={a.id}
                          className="p-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-mono font-bold text-slate-900">{a.operationId}</span>{' '}
                            <span className="text-slate-500">
                              ({a.method.toUpperCase()} • Etapa: {a.stepReached})
                            </span>
                            {a.failureOrCancelReason && (
                              <span className="block text-[10px] text-rose-600">{a.failureOrCancelReason}</span>
                            )}
                          </div>
                          <div className="text-right font-mono text-[10px]">
                            <span
                              className={`px-2 py-0.5 rounded font-bold uppercase ${
                                a.status === 'concluido'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : a.status === 'cancelado' || a.status === 'falha'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {a.status}
                            </span>
                            <div className="text-slate-400 mt-0.5 tabular-nums">
                              {new Date(a.updatedAt || a.createdAt).toLocaleString('pt-BR')}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Card de Biometria (Impressão Digital estilo carteira de identidade) */}
            {(contract.fingerprintCard ||
              contract.guieSign?.fingerprintCard ||
              schoolInfo.pontoSettings?.contractBiometryMode === 'digital_aparelho' ||
              schoolInfo.pontoSettings?.contractBiometryMode === 'ambos' ||
              Boolean(onUpdateFingerprintCard)) && (
              <div className="pt-4">
                <BiometryFingerprintCard
                  card={contract.fingerprintCard || contract.guieSign?.fingerprintCard}
                  signerName={
                    contract.signedByName || contract.responsibleName || contract.studentName
                  }
                  readerBridgeUrl={schoolInfo.pontoSettings?.biometryReader?.bridgeUrl}
                  editable={Boolean(onUpdateFingerprintCard) && !contract.isLockedSigned}
                  capturedBy={currentUserRole}
                  onSaveCard={(nextCard) => onUpdateFingerprintCard?.(contract.id, nextCard)}
                />
              </div>
            )}

            {/* Termos Aditivos Vinculados (páginas extras preservando contrato principal e assinaturas originais acima) */}
            {Array.isArray(contract.addendums) && contract.addendums.length > 0 && (
              <div className="pt-6 border-t-2 border-indigo-200 space-y-6">
                <div className="no-print flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-black text-xs sm:text-sm uppercase tracking-wider text-slate-900 flex items-center gap-2">
                    <FilePlus2 className="w-4 h-4 text-indigo-600" />
                    <span>Páginas Adicionais — Termos Aditivos ({contract.addendums.length})</span>
                  </h4>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Contrato principal e assinaturas originais mantidos inalterados acima
                  </span>
                </div>

                {contract.addendums.map((ad, adIdx) => (
                  <div
                    key={ad.id}
                    className="print-page-break space-y-3 border-2 border-indigo-200 rounded-2xl p-5 bg-white shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-100 text-[11px]">
                      <div>
                        <span className="font-black uppercase tracking-wider text-indigo-900 block">
                          Página Adicional {adIdx + 1}/{contract.addendums?.length} — Termo Aditivo Integrante
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          Anexo ao Contrato Nº {contract.contractNumber} • {ad.addendumNumber}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                          ad.status === 'Assinado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : ad.status === 'Cancelado'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ad.status}
                      </span>
                    </div>

                    <div dangerouslySetInnerHTML={{ __html: ad.renderedHtml }} />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                      <div className="text-center space-y-1.5 bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                        <div className="h-16 flex items-center justify-center">
                          {ad.schoolSignatureDataUrl ? (
                            <img
                              src={ad.schoolSignatureDataUrl}
                              alt="Assinatura Escola Aditivo"
                              className="max-h-14 object-contain"
                            />
                          ) : onSignAddendum && ad.status !== 'Cancelado' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSigningAddendum({
                                  addendumId: ad.id,
                                  target: 'school',
                                  addendumNumber: ad.addendumNumber,
                                })
                              }
                              className="no-print px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold transition"
                            >
                              Assinar Aditivo (Escola)
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Aguardando Escola</span>
                          )}
                        </div>
                        <div className="border-t border-slate-400 pt-1.5 text-xs font-bold text-slate-900">
                          {ad.schoolSignedByName || repName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Contratada • {ad.addendumNumber}
                          {ad.schoolSignedAt ? ` (${new Date(ad.schoolSignedAt).toLocaleDateString('pt-BR')})` : ''}
                        </div>
                      </div>

                      <div className="text-center space-y-1.5 bg-slate-50/70 p-3 rounded-xl border border-slate-200">
                        <div className="h-16 flex items-center justify-center">
                          {ad.clientSignatureDataUrl ? (
                            <img
                              src={ad.clientSignatureDataUrl}
                              alt="Assinatura Contratante Aditivo"
                              className="max-h-14 object-contain"
                            />
                          ) : onSignAddendum && ad.status !== 'Cancelado' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSigningAddendum({
                                  addendumId: ad.id,
                                  target: 'client',
                                  addendumNumber: ad.addendumNumber,
                                })
                              }
                              className="no-print px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[11px] font-bold transition"
                            >
                              Assinar Aditivo (Cliente)
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Aguardando Contratante</span>
                          )}
                        </div>
                        <div className="border-t border-slate-400 pt-1.5 text-xs font-bold text-slate-900">
                          {ad.clientSignedByName || contract.responsibleName || contract.studentName}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Contratante • {ad.addendumNumber}
                          {ad.clientSignedAt ? ` (${new Date(ad.clientSignedAt).toLocaleDateString('pt-BR')})` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Cryptographic Protocol Verification Box */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Protocolo de Autenticidade Digital:</span>
                <strong className="font-mono text-slate-800 break-all">
                  {contract.guieSign?.finalPdfHash
                    ? `SHA256:${contract.guieSign.finalPdfHash}`
                    : contract.hashValidation || 'SHA256:AUTHENTICATED'}
                </strong>
              </div>
              <span className="font-mono text-[10px] text-slate-400">GUIE SIGN • Autenticação Documental</span>
            </div>
          </div>
        </div>
        )}

        {/* Modal Footer */}
        <div className="no-print p-4 bg-slate-100 border-t border-slate-200 flex justify-between items-center shrink-0">
          <div className="text-xs text-slate-500 font-medium tabular-nums">
            Emissão: {new Date(contract.createdAt || Date.now()).toLocaleDateString('pt-BR')}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition shadow-xs"
          >
            Fechar Visualização
          </button>
        </div>
      </div>
    </div>
  );
};
