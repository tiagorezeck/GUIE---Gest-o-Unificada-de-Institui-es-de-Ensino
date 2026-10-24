import React, { useState } from 'react';
import { Student, Billet, SchoolInfo, GradeRecord } from '../../types';
import {
  X,
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  CreditCard,
  FileText,
  GraduationCap,
  Award,
  AlertCircle,
  CheckCircle,
  Eye,
  Printer,
  Upload,
} from 'lucide-react';

interface Props {
  student: Student | null;
  billets: Billet[];
  grades: GradeRecord[];
  schoolInfo: SchoolInfo;
  onClose: () => void;
  onOpenBillet: (billet: Billet) => void;
  onGenerateDeclaration: (student: Student) => void;
  onEditStudent: (student: Student) => void;
}

export const StudentDetailsModal: React.FC<Props> = ({
  student,
  billets,
  grades,
  schoolInfo,
  onClose,
  onOpenBillet,
  onGenerateDeclaration,
  onEditStudent,
}) => {
  const [activeTab, setActiveTab] = useState<'info' | 'parents' | 'history' | 'billets' | 'docs'>('info');

  if (!student) return null;

  const studentBillets = billets.filter((b) => b.studentId === student.id);
  const studentGrades = grades.filter((g) => g.studentId === student.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Modal Top Bar */}
        <div className="bg-slate-900 text-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <img
              src={student.photoUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(student.name)}&background=4f46e5&color=fff`}
              alt={student.name}
              className="w-14 h-14 rounded-full object-cover border-2 border-indigo-400 shadow-md"
            />
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-xl font-bold">{student.name}</h2>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    student.status === 'Ativo'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {student.status}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                CPF: {student.cpf} • Turma: <span className="font-semibold text-white">{student.className}</span> ({student.courseName})
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => onGenerateDeclaration(student)}
              className="px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center space-x-1.5 shadow transition"
            >
              <Award className="w-4 h-4" />
              <span>Declaração</span>
            </button>
            <button
              onClick={() => onEditStudent(student)}
              className="px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition"
            >
              Editar
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 text-xs font-medium text-slate-600 overflow-x-auto">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'info'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Dados Pessoais</span>
          </button>
          <button
            onClick={() => setActiveTab('parents')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'parents'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <AlertCircle className="w-4 h-4" />
            <span>Responsáveis</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'history'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>Histórico & Notas</span>
          </button>
          <button
            onClick={() => setActiveTab('billets')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'billets'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Boletos & Mensalidades ({studentBillets.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('docs')}
            className={`py-3 px-4 border-b-2 transition flex items-center space-x-2 whitespace-nowrap ${
              activeTab === 'docs'
                ? 'border-indigo-600 text-indigo-600 font-semibold bg-white'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Documentos ({student.documents.length})</span>
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {/* TAB 1: DADOS PESSOAIS */}
          {activeTab === 'info' && (
            <div className="space-y-6 text-xs text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <span className="text-slate-400 block mb-1">Identificação</span>
                  <p className="font-semibold text-slate-800 text-sm">{student.name}</p>
                  <p className="text-slate-600 mt-1">CPF: {student.cpf}</p>
                  <p className="text-slate-600">RG: {student.rg}</p>
                  <p className="text-slate-600">Gênero: {student.gender}</p>
                  <p className="text-slate-600">Nascimento: {new Date(student.birthDate).toLocaleDateString('pt-BR')}</p>
                </div>

                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <span className="text-slate-400 block mb-1">Contatos</span>
                  <p className="flex items-center text-slate-700 gap-1.5 mt-1">
                    <Mail className="w-3.5 h-3.5 text-indigo-500" />
                    <span>{student.email}</span>
                  </p>
                  <p className="flex items-center text-slate-700 gap-1.5 mt-2">
                    <Phone className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{student.phone}</span>
                  </p>
                  <div className="mt-3 pt-2 border-t border-slate-200">
                    <span className="text-slate-400 block mb-1">Matrícula</span>
                    <p className="font-medium text-slate-800">Início: {new Date(student.enrollmentDate).toLocaleDateString('pt-BR')}</p>
                    <p className="text-slate-600">Mensalidade: R$ {student.monthlyFee.toFixed(2)}</p>
                    <p className="text-slate-600">Dia de Vencimento: {student.dueDay}</p>
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <span className="text-slate-400 block mb-1">Endereço Residencial</span>
                  <p className="flex items-start text-slate-700 gap-1.5 mt-1">
                    <MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>
                      {student.address.street}, {student.address.number}
                      {student.address.complement ? ` - ${student.address.complement}` : ''}
                      <br />
                      {student.address.neighborhood} - {student.address.city}/{student.address.state}
                      <br />
                      CEP: {student.address.zip}
                    </span>
                  </p>
                </div>
              </div>

              {student.notes && (
                <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-lg">
                  <span className="font-semibold text-indigo-900 block mb-1">Observações da Secretaria / Pedagógicas:</span>
                  <p className="text-indigo-800">{student.notes}</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: RESPONSÁVEIS */}
          {activeTab === 'parents' && (
            <div className="space-y-4 text-xs text-slate-700">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg max-w-xl">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 mb-3">
                  <h4 className="font-bold text-slate-900 text-sm">{student.parent.name}</h4>
                  <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[11px] font-semibold">
                    {student.parent.relationship}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-400 block">CPF do Responsável</span>
                    <p className="font-medium text-slate-800">{student.parent.cpf}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Telefone / WhatsApp</span>
                    <p className="font-medium text-slate-800">{student.parent.phone}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 block">E-mail</span>
                    <p className="font-medium text-slate-800">{student.parent.email}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Responsável Financeiro?</span>
                    <p className="font-medium text-emerald-700 flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5" /> Sim, contratante legal
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HISTÓRICO & NOTAS */}
          {activeTab === 'history' && (
            <div className="space-y-6 text-xs text-slate-700">
              <div>
                <h4 className="font-bold text-slate-900 mb-2">Desempenho no Período Atual</h4>
                {studentGrades.length > 0 ? (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left">
                      <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                        <tr>
                          <th className="p-2.5">Turma</th>
                          <th className="p-2.5">Prova 1</th>
                          <th className="p-2.5">Prova 2</th>
                          <th className="p-2.5">Atividades</th>
                          <th className="p-2.5">Média Final</th>
                          <th className="p-2.5">Situação</th>
                          <th className="p-2.5">Parecer</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {studentGrades.map((g) => (
                          <tr key={g.id} className="hover:bg-slate-50">
                            <td className="p-2.5 font-medium">{student.className}</td>
                            <td className="p-2.5">{g.exam1.toFixed(1)}</td>
                            <td className="p-2.5">{g.exam2.toFixed(1)}</td>
                            <td className="p-2.5">{g.activities.toFixed(1)}</td>
                            <td className="p-2.5 font-bold text-slate-900">{g.finalAverage.toFixed(1)}</td>
                            <td className="p-2.5">
                              <span
                                className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                                  g.status === 'Aprovado'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : g.status === 'Recuperação'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {g.status}
                              </span>
                            </td>
                            <td className="p-2.5 text-slate-500 italic">{g.teacherObservations || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 text-center">
                    Ainda não há notas lançadas para este aluno neste semestre.
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-bold text-slate-900 mb-2">Histórico Acadêmico Anterior</h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                      <tr>
                        <th className="p-2.5">Semestre</th>
                        <th className="p-2.5">Curso / Nível</th>
                        <th className="p-2.5">Nota Final</th>
                        <th className="p-2.5">Frequência</th>
                        <th className="p-2.5">Resultado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {student.academicHistory.map((h, i) => (
                        <tr key={i}>
                          <td className="p-2.5 font-medium">{h.semester}</td>
                          <td className="p-2.5">{h.courseName}</td>
                          <td className="p-2.5 font-semibold">{h.finalGrade > 0 ? h.finalGrade.toFixed(1) : '-'}</td>
                          <td className="p-2.5">{h.attendancePercentage}%</td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-800">
                              {h.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BOLETOS */}
          {activeTab === 'billets' && (
            <div className="space-y-4 text-xs text-slate-700">
              <div className="flex justify-between items-center">
                <p className="text-slate-500">Carnê de mensalidades vinculado a este cadastro:</p>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                    <tr>
                      <th className="p-2.5">Mês Ref.</th>
                      <th className="p-2.5">Vencimento</th>
                      <th className="p-2.5">Valor</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Pagamento</th>
                      <th className="p-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {studentBillets.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="p-2.5 font-semibold text-slate-900">{b.referenceMonth}</td>
                        <td className="p-2.5">{new Date(b.dueDate).toLocaleDateString('pt-BR')}</td>
                        <td className="p-2.5 font-bold">R$ {b.amount.toFixed(2)}</td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              b.status === 'Pago'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.status === 'Vencido'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-slate-500">
                          {b.paidDate ? `${new Date(b.paidDate).toLocaleDateString('pt-BR')} (${b.paymentMethod})` : '-'}
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            onClick={() => onOpenBillet(b)}
                            className="px-2.5 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-white rounded font-medium inline-flex items-center gap-1 transition"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Ver Boleto</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: DOCUMENTOS */}
          {activeTab === 'docs' && (
            <div className="space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {student.documents.map((doc) => (
                  <div key={doc.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between bg-slate-50">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 bg-indigo-100 text-indigo-600 rounded">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">{doc.name}</p>
                        <p className="text-[11px] text-slate-500">Formato {doc.type} • Entregue em {doc.uploadDate}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded">
                      {doc.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium rounded-lg transition"
          >
            Fechar Janela
          </button>
        </div>
      </div>
    </div>
  );
};
