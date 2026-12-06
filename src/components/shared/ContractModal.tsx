import React, { useMemo, useState } from 'react';
import { Contract, SchoolInfo } from '../../types';
import { X, Printer, FileText, CheckCircle, Clock, ShieldCheck, PenTool, Download } from 'lucide-react';
import { DigitalSignaturePad } from './DigitalSignaturePad';
import { generateContractPdf, triggerBlobDownload } from '../../utils/guieSignPdf';
import { useResolvedMediaUrl } from '../../services/offlineStorage';

interface Props {
  contract: Contract | null;
  schoolInfo: SchoolInfo;
  onClose: () => void;
  onSignContract?: (contractId: string, signatureDataUrl: string, signedByName: string) => void;
}

export const ContractModal: React.FC<Props> = ({
  contract,
  schoolInfo,
  onClose,
  onSignContract,
}) => {
  const [isSigning, setIsSigning] = useState(false);
  const resolvedLogoUrl = useResolvedMediaUrl(schoolInfo.logoUrl);
  const effectiveLogoUrl =
    resolvedLogoUrl ||
    (schoolInfo.logoUrl && !schoolInfo.logoUrl.startsWith('offline-media://') ? schoolInfo.logoUrl : '');

  const displayRenderedHtml = useMemo(() => {
    const raw = contract?.renderedText || '';
    if (!raw || contract?.isLockedSigned || !effectiveLogoUrl || raw.includes('data-school-logo="true"')) {
      return raw;
    }
    if (raw.includes('data-contract-header="v2"')) {
      return raw.replace(
        /<div class="w-16 h-16 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 flex items-center justify-center font-black text-lg tracking-tight">[^<]*<\/div>/,
        `<div class="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shadow-2xs"><img data-school-logo="true" src="${effectiveLogoUrl}" alt="Logo da Instituição" class="max-h-full max-w-full object-contain" /></div>`
      );
    }
    return raw;
  }, [contract?.renderedText, contract?.isLockedSigned, effectiveLogoUrl]);

  if (!contract) return null;

  const isSigned = contract.status === 'Assinado' && !!contract.signatureDataUrl;
  const witnesses = (contract.witnessSnapshots || []).slice(0, 2);

  const handlePrint = () => {
    window.print();
  };

  const handleConfirmSignature = (signatureDataUrl: string) => {
    if (onSignContract) {
      onSignContract(contract.id, signatureDataUrl, contract.studentName);
    }
    setIsSigning(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Top Modal Header (Hidden on Print) */}
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl">
              <FileText className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="font-bold text-base leading-tight">
                Contrato de Prestação de Serviços Educacionais
              </h3>
              <p className="text-xs text-slate-300 font-mono">
                {contract.contractNumber} • {contract.studentName}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {!isSigned && !isSigning && onSignContract && (
              <button
                onClick={() => setIsSigning(true)}
                className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center space-x-1.5 transition shadow-xs"
              >
                <PenTool className="w-4 h-4" />
                <span>Assinar Digitalmente</span>
              </button>
            )}
            <button
              onClick={async () => {
                const res = await generateContractPdf(contract, schoolInfo);
                triggerBlobDownload(res.blob, res.fileName);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center space-x-1.5 transition"
            >
              <Download className="w-4 h-4" />
              <span>Baixar PDF</span>
            </button>
            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center space-x-1.5 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Notification Strip */}
        <div className="no-print px-8 py-3 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-2">
            {isSigned ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-800 font-bold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                Contrato Assinado Digitalmente
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-800 font-bold bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200">
                <Clock className="w-4 h-4 text-amber-600" />
                Aguardando Assinatura do Aluno / Responsável
              </span>
            )}
            {contract.hashValidation && (
              <span className="font-mono text-[11px] text-slate-500 hidden sm:inline">
                Hash: {contract.hashValidation.substring(0, 28)}...
              </span>
            )}
          </div>

          <div className="text-slate-500 text-[11px]">
            Início: <strong>{new Date(contract.startDate).toLocaleDateString('pt-BR')}</strong> • Término: <strong>{new Date(contract.endDate).toLocaleDateString('pt-BR')}</strong>
          </div>
        </div>

        {/* Signature Pad In-line Expansion */}
        {isSigning && (
          <div className="no-print px-8 pt-4">
            <DigitalSignaturePad
              signeeName={contract.studentName}
              onConfirm={handleConfirmSignature}
              onCancel={() => setIsSigning(false)}
            />
          </div>
        )}

        {/* Printable Contract Legal Document */}
        <div className="printable-area p-8 max-h-[70vh] overflow-y-auto text-slate-800 space-y-6 text-xs leading-relaxed">
          {!contract.renderedText?.includes('data-ficha-matricula="true"') && (
            <>
              {/* Institution Header */}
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
                      <strong>Razão Social:</strong> {schoolInfo.razaoSocial || schoolInfo.name} • <strong>CNPJ:</strong>{' '}
                      <span className="font-mono">{schoolInfo.cnpj}</span>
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
                    </p>
                  </div>
                  <div className="sm:col-span-3 bg-white border border-slate-300 rounded-xl p-2.5 text-[11px] font-mono sm:text-right">
                    <div className="text-[9px] font-sans font-bold uppercase text-slate-400">Contrato Nº</div>
                    <div className="font-black text-slate-900">{contract.contractNumber}</div>
                  </div>
                </div>
              </div>

              {/* Parties */}
              <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="font-bold text-slate-900">CONTRATADA: </span>
                  <span>
                    {schoolInfo.razaoSocial}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº {schoolInfo.cnpj}, com sede em {schoolInfo.address}, {schoolInfo.city} - {schoolInfo.state}, doravante denominada simplesmente CONTRATADA.
                  </span>
                </div>
                <div>
                  <span className="font-bold text-slate-900">CONTRATANTE / ALUNO: </span>
                  <span>
                    <strong className="text-slate-900">{contract.studentName}</strong>, inscrito no CPF sob o nº {contract.studentCpf}, devidamente matriculado na turma <strong className="text-slate-900">{contract.className}</strong> para o curso de <strong className="text-slate-900">{contract.courseName}</strong>, doravante denominado simplesmente CONTRATANTE.
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Clauses or full renderedText */}
          {displayRenderedHtml ? (
            <div dangerouslySetInnerHTML={{ __html: displayRenderedHtml }} />
          ) : (
            <div className="space-y-4 text-slate-700">
              <div>
                <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA PRIMEIRA - DO OBJETO</h4>
                <p>
                  O presente contrato tem por objeto a prestação de serviços educacionais na área de ensino livre, capacitação profissional e idiomas pela CONTRATADA ao CONTRATANTE, referente ao curso de <strong>{contract.courseName}</strong>, a ser ministrado em conformidade com o cronograma pedagógico da turma <strong>{contract.className}</strong>.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA SEGUNDA - DO VALOR E FORMA DE PAGAMENTO</h4>
                <p>
                  Pelos serviços educacionais prestados, o CONTRATANTE pagará à CONTRATADA o valor total de <strong className="font-mono">R$ {contract.totalAmount.toFixed(2)}</strong>, dividido em <strong className="font-mono">{contract.installments} parcelas mensais e consecutivas</strong> no valor de <strong className="font-mono">R$ {contract.installmentValue.toFixed(2)}</strong> cada uma, com vencimento estipulado no carnê/boleto bancário.
                </p>
                <p className="mt-1 text-slate-600">
                  Parágrafo Único: O não pagamento no prazo implicará em multa moratória de 2% (dois por cento) sobre o valor da parcela acrescida de juros legais de 1% ao mês pro-rata die.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA TERCEIRA - DAS OBRIGAÇÕES PEDAGÓGICAS E FREQUÊNCIA</h4>
                <p>
                  A CONTRATADA compromete-se a fornecer corpo docente qualificado, instalações adequadas e metodologia de ensino atualizada. O CONTRATANTE compromete-se a manter frequência mínima de 75% (setenta e cinco por cento) das aulas ministradas e cumprir o regulamento disciplinar da instituição de ensino.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA QUARTA - DA RESCISÃO E TRANCAMENTO</h4>
                <p>
                  O presente contrato poderá ser rescindido por qualquer das partes mediante comunicação prévia e por escrito à secretaria com antecedência mínima de 30 (trinta) dias, com quitação de parcelas vincendas e proporcionais aos serviços já ministrados.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA QUINTA - DA VALIDADE DA ASSINATURA ELETRÔNICA</h4>
                <p>
                  As partes reconhecem a plena validade jurídica e eficácia probatória do presente instrumento firmado por meio de assinatura eletrônica grafada em tela digital, nos termos da legislação vigente e da Medida Provisória nº 2.200-2/2001 e Lei nº 14.063/2020.
                </p>
              </div>
            </div>
          )}

          {/* Date and Signatures */}
          <div className="pt-6 space-y-6">
            <p className="text-right text-xs text-slate-600">
              {schoolInfo.city} - {schoolInfo.state},{' '}
              {new Date(contract.createdAt || Date.now()).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}.
            </p>

            <div className="grid grid-cols-2 gap-8 pt-4">
              {/* Escola Signature */}
              <div className="text-center space-y-1 flex flex-col justify-end">
                <div className="h-16 flex items-center justify-center">
                  {contract.schoolSignatureDataUrl ? (
                    <img
                      src={contract.schoolSignatureDataUrl}
                      alt="Assinatura Digital da Escola"
                      className="max-h-14 max-w-full object-contain filter contrast-125"
                    />
                  ) : (
                    <div className="text-indigo-900 font-serif italic text-lg opacity-80 select-none">
                      {schoolInfo.directorName}
                    </div>
                  )}
                </div>
                <div className="border-t border-slate-400 mx-6 pt-2"></div>
                <p className="font-bold text-xs text-slate-900">{schoolInfo.directorName}</p>
                <p className="text-[11px] text-slate-500">Direção Geral • {schoolInfo.name}</p>
              </div>

              {/* Student Signature */}
              <div className="text-center space-y-1 flex flex-col justify-end">
                <div className="h-16 flex items-center justify-center">
                  {contract.signatureDataUrl ? (
                    <img
                      src={contract.signatureDataUrl}
                      alt="Assinatura Digital do Aluno"
                      className="max-h-14 max-w-full object-contain filter contrast-125"
                    />
                  ) : (
                    <div className="text-slate-400 italic text-[11px] border border-dashed border-slate-300 rounded px-3 py-1">
                      Assinatura Pendente
                    </div>
                  )}
                </div>
                <div className="border-t border-slate-400 mx-6 pt-2"></div>
                <p className="font-bold text-xs text-slate-900">{contract.responsibleName || contract.studentName}</p>
                <p className="text-[11px] text-slate-500">Contratante / Aluno(a)</p>
                {contract.signedAt && (
                  <p className="text-[10px] text-emerald-700 font-medium font-mono">
                    Assinado em: {new Date(contract.signedAt).toLocaleString('pt-BR')}
                  </p>
                )}
              </div>
            </div>

            {/* 2 Witnesses (CPF + Signature) */}
            <div className="border border-slate-300 rounded-xl p-4 bg-white text-[11px] text-slate-700">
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

            {/* Cryptographic Verification Box */}
            {contract.hashValidation && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
                <div className="flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Protocolo de Autenticidade Digital:</span>
                  <strong className="font-mono text-slate-800">{contract.hashValidation}</strong>
                </div>
                <span className="font-mono">Certificação GUIE SIGN</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer (Hidden on Print) */}
        <div className="no-print p-4 bg-slate-100 border-t border-slate-200 flex justify-between items-center">
          <div className="flex items-center space-x-2 text-xs">
            {isSigned ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <CheckCircle className="w-4 h-4" />
                Contrato Formalizado e Válido
              </span>
            ) : (
              <span className="text-amber-700 font-medium flex items-center gap-1">
                <Clock className="w-4 h-4" />
                Pendente de Assinatura
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl transition shadow-xs"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
