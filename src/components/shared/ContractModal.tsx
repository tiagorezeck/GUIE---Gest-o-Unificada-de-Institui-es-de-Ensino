import React from 'react';
import { Contract, SchoolInfo } from '../../types';
import { X, Printer, FileText, CheckCircle } from 'lucide-react';

interface Props {
  contract: Contract | null;
  schoolInfo: SchoolInfo;
  onClose: () => void;
}

export const ContractModal: React.FC<Props> = ({ contract, schoolInfo, onClose }) => {
  if (!contract) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header */}
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-lg">
              <FileText className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-semibold text-lg">Contrato de Prestação de Serviços Educacionais</h3>
              <p className="text-xs text-slate-300">
                {contract.contractNumber} • {contract.studentName}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center space-x-1.5 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir Contrato</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Contract Legal Document Content */}
        <div className="printable-area p-8 max-h-[75vh] overflow-y-auto text-slate-800 space-y-6 text-sm leading-relaxed">
          {/* Institution Header */}
          <div className="text-center border-b pb-4 border-slate-200 space-y-1">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
              {schoolInfo.name}
            </h2>
            <p className="text-xs text-slate-500">
              {schoolInfo.razaoSocial} | CNPJ: {schoolInfo.cnpj}
            </p>
            <p className="text-xs text-slate-500">
              {schoolInfo.address} - {schoolInfo.city}/{schoolInfo.state} | Tel: {schoolInfo.phone}
            </p>
            <h3 className="text-base font-semibold text-slate-800 pt-2 tracking-wide uppercase underline">
              INSTRUMENTO PARTICULAR DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS E CURSOS LIVRES
            </h3>
            <p className="text-xs font-mono text-slate-600">Número do Registro: {contract.contractNumber}</p>
          </div>

          {/* Parties */}
          <div className="space-y-3 bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs">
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

          {/* Clauses */}
          <div className="space-y-4 text-xs text-slate-700">
            <div>
              <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA PRIMEIRA - DO OBJETO</h4>
              <p>
                O presente contrato tem por objeto a prestação de serviços educacionais na área de ensino livre e idiomas pela CONTRATADA ao CONTRATANTE, referente ao curso de <strong>{contract.courseName}</strong>, a ser ministrado em conformidade com o cronograma pedagógico da turma <strong>{contract.className}</strong>.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA SEGUNDA - DO VALOR E FORMA DE PAGAMENTO</h4>
              <p>
                Pelos serviços educacionais prestados, o CONTRATANTE pagará à CONTRATADA o valor total de <strong>R$ {contract.totalAmount.toFixed(2)}</strong>, dividido em <strong>{contract.installments} parcelas mensais e consecutivas</strong> no valor de <strong>R$ {contract.installmentValue.toFixed(2)}</strong> cada uma, com vencimento estipulado no carnê/boleto bancário.
              </p>
              <p className="mt-1">
                Parágrafo Único: O não pagamento no prazo implicará em multa moratória de 2% (dois por cento) sobre o valor da parcela acrescida de juros legais de 1% ao mês pro-rata die.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA TERCEIRA - DAS OBRIGAÇÕES PEDAGÓGICAS</h4>
              <p>
                A CONTRATADA compromete-se a fornecer corpo docente qualificado, instalações adequadas e metodologia de ensino atualizada. O CONTRATANTE compromete-se a manter frequência mínima de 75% (setenta e cinco por cento) das aulas ministradas e cumprir o regulamento disciplinar da instituição.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA QUARTA - DA RESCISÃO E TRANCAMENTO</h4>
              <p>
                O presente contrato poderá ser rescindido por qualquer das partes mediante comunicação prévia e por escrito à secretaria com antecedência mínima de 30 (trinta) dias, com quitação de parcelas vincendas e proporcionais aos serviços já ministrados.
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 mb-1">CLÁUSULA QUINTA - DO FORO</h4>
              <p>
                Para dirimir eventuais controvérsias oriundas do presente instrumento, as partes elegem o foro da Comarca de {schoolInfo.city} - {schoolInfo.state}, com expressa renúncia a qualquer outro, por mais privilegiado que seja.
              </p>
            </div>
          </div>

          {/* Date and Signatures */}
          <div className="pt-8 space-y-8">
            <p className="text-right text-xs text-slate-600">
              {schoolInfo.city} - {schoolInfo.state}, {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}.
            </p>

            <div className="grid grid-cols-2 gap-8 pt-4">
              <div className="text-center space-y-1">
                <div className="border-t border-slate-400 mx-6 pt-2"></div>
                <p className="font-bold text-xs text-slate-900">{schoolInfo.directorName}</p>
                <p className="text-[11px] text-slate-500">Direção Geral - {schoolInfo.name}</p>
              </div>

              <div className="text-center space-y-1">
                <div className="border-t border-slate-400 mx-6 pt-2"></div>
                <p className="font-bold text-xs text-slate-900">{contract.studentName}</p>
                <p className="text-[11px] text-slate-500">Contratante / Aluno(a)</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="no-print p-4 bg-slate-100 border-t border-slate-200 flex justify-between items-center">
          <div className="flex items-center space-x-2 text-xs text-emerald-700 font-medium">
            <CheckCircle className="w-4 h-4" />
            <span>Status: Contrato {contract.status}</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium rounded-lg transition"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
