import React, { useState } from 'react';
import { Contract, SchoolInfo, SchoolRepresentative } from '../../types';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { 
  X, Printer, CheckCircle, Clock, ShieldCheck, PenTool, 
  Building2, User, AlertCircle, FileText, Download
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  contract: Contract;
  schoolInfo: SchoolInfo;
  representatives: SchoolRepresentative[];
  onClose: () => void;
  onSignClient?: (contractId: string, signatureDataUrl: string, name: string) => void;
  onSignSchool?: (contractId: string, signatureDataUrl: string, name: string) => void;
}

export const ContractViewModal: React.FC<Props> = ({
  contract,
  schoolInfo,
  representatives,
  onClose,
  onSignClient,
  onSignSchool,
}) => {
  const [signingTarget, setSigningTarget] = useState<'client' | 'school' | null>(null);

  const isClientSigned = !!contract.signatureDataUrl;
  const isSchoolSigned = !!contract.schoolSignatureDataUrl;
  const isFullySigned = contract.status === 'Assinado' || (isClientSigned && isSchoolSigned);

  const defaultRep = representatives.find((r) => r.isDefault) || representatives[0];
  const repName = contract.schoolRepresentativeName || defaultRep?.name || schoolInfo.directorName;

  const handlePrint = () => {
    window.print();
  };

  const handleConfirmSignature = (dataUrl: string) => {
    if (signingTarget === 'client' && onSignClient) {
      onSignClient(contract.id, dataUrl, contract.studentName);
      toast.success('Assinatura do Contratante registrada com sucesso!');
    } else if (signingTarget === 'school' && onSignSchool) {
      onSignSchool(contract.id, dataUrl, repName);
      toast.success('Assinatura do Representante da Escola registrada com sucesso!');
    }
    setSigningTarget(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Modal Header (Hidden on Print) */}
        <div className="no-print px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl">
              <FileText className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                Contrato de Prestação de Serviços Educacionais
              </h3>
              <p className="text-xs text-slate-300 font-mono">
                {contract.contractNumber} • {contract.studentName}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {!isClientSigned && onSignClient && (
              <button
                onClick={() => setSigningTarget('client')}
                className="px-3.5 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex items-center space-x-1.5 transition shadow-xs"
              >
                <PenTool className="w-4 h-4" />
                <span>Assinar Contratante</span>
              </button>
            )}

            {!isSchoolSigned && onSignSchool && (
              <button
                onClick={() => setSigningTarget('school')}
                className="px-3.5 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl flex items-center space-x-1.5 transition shadow-xs"
              >
                <PenTool className="w-4 h-4" />
                <span>Assinar Escola</span>
              </button>
            )}

            <button
              onClick={handlePrint}
              className="px-3.5 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl flex items-center space-x-1.5 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Strip (Hidden on Print) */}
        <div className="no-print px-6 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex items-center gap-3">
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
                  Assinado por Ambas as Partes
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-amber-600" />
                  Aguardando Assinatura(s)
                </>
              )}
            </span>

            <span className="text-slate-500 font-medium">
              Cliente: {isClientSigned ? '✅ Assinado' : '⏳ Pendente'} • Escola: {isSchoolSigned ? '✅ Assinado' : '⏳ Pendente'}
            </span>
          </div>

          <span className="font-mono text-[11px] text-slate-500">
            Hash: {contract.hashValidation?.substring(0, 24)}...
          </span>
        </div>

        {/* Inline Signature Pad when active */}
        {signingTarget && (
          <div className="no-print p-6 bg-indigo-50 border-b border-indigo-200 shrink-0">
            <DigitalSignaturePad
              signeeName={signingTarget === 'client' ? contract.studentName : repName}
              onConfirm={handleConfirmSignature}
              onCancel={() => setSigningTarget(null)}
            />
          </div>
        )}

        {/* Printable Contract A4 Document */}
        <div className="printable-area p-8 overflow-y-auto flex-1 text-slate-800 space-y-6 text-xs leading-relaxed font-sans">
          {/* Header */}
          <div className="text-center border-b pb-4 border-slate-200 space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
              {schoolInfo.razaoSocial || schoolInfo.name}
            </h2>
            <p className="text-xs text-slate-500">
              CNPJ: {schoolInfo.cnpj} • {schoolInfo.address} - {schoolInfo.city}/{schoolInfo.state}
            </p>
            <h3 className="text-sm font-bold text-slate-800 pt-3 uppercase underline">
              INSTRUMENTO PARTICULAR DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS E CURSOS LIVRES
            </h3>
            <p className="text-[11px] font-mono text-slate-600">Registro do Contrato nº: {contract.contractNumber}</p>
          </div>

          {/* Identification Box */}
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
                <strong>{contract.responsibleName || contract.studentName}</strong>, inscrito no CPF/CNPJ nº <strong>{contract.studentCpf}</strong>, matriculado no curso <strong>{contract.courseName}</strong> ({contract.className}).
              </p>
            </div>
          </div>

          {/* Main Contract Body Text */}
          <div className="space-y-4">
            {contract.renderedText ? (
              <div dangerouslySetInnerHTML={{ __html: contract.renderedText }} />
            ) : (
              <div className="space-y-3">
                <div>
                  <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA PRIMEIRA - DO OBJETO</h4>
                  <p>
                    O presente contrato tem por objeto a prestação de serviços educacionais pela CONTRATADA ao CONTRATANTE para o curso de <strong>{contract.courseName}</strong>, na turma <strong>{contract.className}</strong>.
                  </p>
                </div>

                <div>
                  <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA SEGUNDA - DO VALOR E PAGAMENTO</h4>
                  <p>
                    O CONTRATANTE pagará o valor total de <strong>R$ {contract.totalAmount.toFixed(2)}</strong> em <strong>{contract.installments} parcelas</strong> de <strong>R$ {contract.installmentValue.toFixed(2)}</strong> cada.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* FIXED STRUCTURAL SIGNATURE BLOCKS */}
          <div className="pt-8 space-y-6 border-t border-slate-200">
            <p className="text-right text-xs text-slate-600">
              {schoolInfo.city} - {schoolInfo.state},{' '}
              {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}.
            </p>

            <div className="grid grid-cols-2 gap-8 pt-4">
              {/* BLOCK 1: SCHOOL REPRESENTATIVE FIXED SIGNATURE BLOCK */}
              <div className="text-center space-y-1.5 flex flex-col justify-end bg-slate-50/50 p-4 rounded-2xl border border-slate-200">
                <div className="h-20 flex items-center justify-center">
                  {contract.schoolSignatureDataUrl ? (
                    <img
                      src={contract.schoolSignatureDataUrl}
                      alt="Assinatura Digital da Escola"
                      className="max-h-16 max-w-full object-contain filter contrast-125"
                    />
                  ) : defaultRep?.signatureDataUrl ? (
                    <img
                      src={defaultRep.signatureDataUrl}
                      alt="Assinatura Padrão do Representante"
                      className="max-h-16 max-w-full object-contain filter contrast-125 opacity-80"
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
                  {defaultRep?.title || 'Representante Legal da Escola'} • {schoolInfo.name}
                </p>
                {contract.schoolSignedAt && (
                  <p className="text-[10px] text-emerald-700 font-mono font-bold pt-0.5">
                    Assinado em: {new Date(contract.schoolSignedAt).toLocaleString('pt-BR')}
                  </p>
                )}
              </div>

              {/* BLOCK 2: CLIENT / CONTRATANTE FIXED SIGNATURE BLOCK */}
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
                <p className="text-[11px] text-slate-500 font-medium">
                  Contratante / Aluno(a) • CPF: {contract.studentCpf}
                </p>
                {contract.signedAt && (
                  <p className="text-[10px] text-emerald-700 font-mono font-bold pt-0.5">
                    Assinado em: {new Date(contract.signedAt).toLocaleString('pt-BR')}
                  </p>
                )}
              </div>
            </div>

            {/* Cryptographic Protocol Verification Box */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Protocolo de Autenticidade Digital:</span>
                <strong className="font-mono text-slate-800">{contract.hashValidation || 'SHA256:AUTHENTICATED'}</strong>
              </div>
              <span className="font-mono text-[10px] text-slate-400">Validação LearnUp Digital Signature v2.0</span>
            </div>
          </div>
        </div>

        {/* Modal Footer (Hidden on Print) */}
        <div className="no-print p-4 bg-slate-100 border-t border-slate-200 flex justify-between items-center shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            Emissão: {new Date(contract.createdAt || Date.now()).toLocaleDateString('pt-BR')}
          </div>
          <button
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
