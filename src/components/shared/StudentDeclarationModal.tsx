import React from 'react';
import { Student, SchoolInfo } from '../../types';
import { X, Printer, Award } from 'lucide-react';

interface Props {
  student: Student | null;
  schoolInfo: SchoolInfo;
  onClose: () => void;
}

export const StudentDeclarationModal: React.FC<Props> = ({ student, schoolInfo, onClose }) => {
  if (!student) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-emerald-600 rounded-lg">
              <Award className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-semibold text-lg">Declaração de Matrícula</h3>
              <p className="text-xs text-slate-300">{student.name} • {student.className}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center space-x-1.5 transition"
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

        {/* Printable Declaration Body */}
        <div className="printable-area p-10 space-y-8 bg-white text-slate-800 font-sans min-h-[480px]">
          <div className="text-center border-b pb-6 space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 uppercase">
              {schoolInfo.name}
            </h1>
            <p className="text-xs text-slate-500">
              {schoolInfo.razaoSocial} | CNPJ: {schoolInfo.cnpj}
            </p>
            <p className="text-xs text-slate-500">
              {schoolInfo.address} - {schoolInfo.city}/{schoolInfo.state} - Fone: {schoolInfo.phone}
            </p>
          </div>

          <div className="text-center py-4">
            <h2 className="text-lg font-bold tracking-wider uppercase underline text-slate-900">
              DECLARAÇÃO DE MATRÍCULA E FREQUÊNCIA
            </h2>
          </div>

          <div className="text-justify text-sm leading-relaxed space-y-4">
            <p>
              Declaramos para os devidos fins a quem possa interessar que o(a) aluno(a){' '}
              <strong className="text-slate-900 underline">{student.name.toUpperCase()}</strong>,
              portador(a) do RG nº <strong>{student.rg}</strong> e inscrito(a) no CPF sob o nº{' '}
              <strong>{student.cpf}</strong>, nascido(a) em{' '}
              <strong>{new Date(student.birthDate).toLocaleDateString('pt-BR')}</strong>, encontra-se
              regularmente matriculado(a) e com frequência ativa nesta instituição de ensino no curso
              de:
            </p>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
              {student.enrollmentNumber && (
                <p><strong>Nº da Matrícula:</strong> <span className="font-mono">{student.enrollmentNumber}</span></p>
              )}
              <p><strong>Curso:</strong> {student.courseName}</p>
              <p><strong>Turma:</strong> {student.className}</p>
              <p><strong>Data da Matrícula:</strong> {new Date(student.enrollmentDate).toLocaleDateString('pt-BR')}</p>
              <p><strong>Situação Cadastral:</strong> Regular / {student.status}</p>
            </div>

            <p>
              Por ser a expressão da verdade e para que surta seus jurídicos e legais efeitos, firmamos o
              presente documento.
            </p>
          </div>

          <div className="pt-12 text-center space-y-6">
            <p className="text-xs text-slate-600">
              {schoolInfo.city} - {schoolInfo.state},{' '}
              {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}.
            </p>

            <div className="pt-6 inline-block">
              <div className="border-t border-slate-600 w-72 mx-auto pt-2"></div>
              <p className="font-bold text-xs text-slate-900">{schoolInfo.pedagogicalCoordinator}</p>
              <p className="text-[11px] text-slate-500">Coordenação Pedagógica e Secretaria Geral</p>
            </div>
          </div>
        </div>

        <div className="no-print p-4 bg-slate-100 border-t border-slate-200 flex justify-end">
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
