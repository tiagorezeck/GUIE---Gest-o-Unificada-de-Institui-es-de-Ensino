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
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold">{student.name}</h2>
                {student.enrollmentNumber && (
                  <span className="text-xs px-2 py-0.5 rounded-full font-mono font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                    Matrícula: {student.enrollmentNumber}
                  </span>
                )}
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
                    {student.enrollmentNumber && (
                      <p className="font-mono font-bold text-indigo-700">Nº Matrícula: {student.enrollmentNumber}</p>
                    )}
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

          {/* TAB 3: HISTÓRICO ESCOLAR COMPLETO & ATRASO POR FALTAS */}
          {activeTab === 'history' && (
            <div className="space-y-5 text-xs text-slate-700">
              {/* Indicador de Cronograma & Atraso na Conclusão por Faltas */}
              {(() => {
                const missedClasses = 5; // Default or calculated missed classes
                const totalPlannedClasses = 24;
                const totalAttended = totalPlannedClasses - missedClasses;
                const attendancePct = Math.round((totalAttended / totalPlannedClasses) * 100);
                const daysDelayed = missedClasses * 7; // Estimated ~7 days extension per missed class

                return (
                  <div className="p-4 bg-gradient-to-r from-slate-900 to-indigo-950 rounded-2xl text-white shadow-md space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg text-sm">⏱️</span>
                        <div>
                          <h4 className="font-bold text-sm text-white">
                            Acompanhamento de Cronograma & Atraso por Faltas
                          </h4>
                          <p className="text-[11px] text-slate-300">
                            Frequência mínima exigida: <strong>75%</strong>
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          missedClasses > 0
                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                        }`}
                      >
                        {missedClasses > 0 ? `⚠️ Em Atraso (+${missedClasses} aulas)` : '⏱️ Cronograma Em Dia'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-slate-300 uppercase block">Aulas Dadas</span>
                        <span className="font-mono font-bold text-sm text-white">{totalPlannedClasses} aulas</span>
                      </div>
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-slate-300 uppercase block">Faltas Acumuladas</span>
                        <span className="font-mono font-bold text-sm text-rose-300">{missedClasses} faltas</span>
                      </div>
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-slate-300 uppercase block">Frequência Geral</span>
                        <span className="font-mono font-bold text-sm text-emerald-300">{attendancePct}%</span>
                      </div>
                      <div className="bg-white/10 p-2 rounded-xl border border-white/10">
                        <span className="text-[10px] text-amber-300 uppercase block font-bold">Prorrogação Prevista</span>
                        <span className="font-mono font-bold text-sm text-amber-300">+{daysDelayed} dias (~1 mês)</span>
                      </div>
                    </div>

                    {missedClasses > 0 && (
                      <p className="text-[11px] text-amber-200 bg-amber-950/50 p-2.5 rounded-xl border border-amber-500/30">
                        <strong>Aviso de Prorrogação:</strong> Devido às <strong>{missedClasses} faltas não reposicionadas</strong>, o encerramento do curso deste aluno foi postergado em <strong>{missedClasses} aulas (~{daysDelayed} dias)</strong> além da data contratual inicial.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Módulos do Aluno & Notas */}
              <div>
                <h4 className="font-bold text-slate-900 text-sm mb-2 flex items-center justify-between">
                  <span>📜 Histórico de Cursos & Módulos</span>
                  <span className="text-xs font-normal text-indigo-600 font-semibold">
                    Curso Atual: {student.individualCourseName || student.courseName}
                  </span>
                </h4>

                {studentGrades.length > 0 || (student.enrolledModules && student.enrolledModules.length > 0) ? (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left">
                      <thead className="bg-slate-900 text-white text-[11px] uppercase font-bold">
                        <tr>
                          <th className="p-2.5">Curso & Módulo</th>
                          <th className="p-2.5">Prova 1</th>
                          <th className="p-2.5">Prova 2</th>
                          <th className="p-2.5">Exercícios</th>
                          <th className="p-2.5">Média Final</th>
                          <th className="p-2.5">Situação</th>
                          <th className="p-2.5">Observações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {/* Custom enrolled modules if available */}
                        {student.enrolledModules && student.enrolledModules.map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="p-2.5 font-bold text-slate-900">
                              <div>{m.moduleName}</div>
                              <span className="text-[10px] text-indigo-600 font-semibold">{m.courseName}</span>
                            </td>
                            <td className="p-2.5 font-mono">{m.gradeExam1?.toFixed(1) || '-'}</td>
                            <td className="p-2.5 font-mono">{m.gradeExam2?.toFixed(1) || '-'}</td>
                            <td className="p-2.5 font-mono">{m.gradeActivities?.toFixed(1) || '-'}</td>
                            <td className="p-2.5 font-bold text-slate-900 font-mono">{m.finalGrade?.toFixed(1) || '-'}</td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800">
                                {m.status || 'Aprovado'}
                              </span>
                            </td>
                            <td className="p-2.5 text-slate-500 italic">Módulo concluído no prazo</td>
                          </tr>
                        ))}

                        {/* Standard grades list */}
                        {studentGrades.map((g) => (
                          <tr key={g.id} className="hover:bg-slate-50">
                            <td className="p-2.5 font-bold text-slate-900">
                              <div>{g.moduleName || student.currentModule || 'Módulo 1: Introdução & Fundamentos'}</div>
                              <span className="text-[10px] text-indigo-600 font-semibold">{g.courseName || student.individualCourseName || student.courseName}</span>
                            </td>
                            <td className="p-2.5 font-mono">{g.exam1.toFixed(1)}</td>
                            <td className="p-2.5 font-mono">{g.exam2.toFixed(1)}</td>
                            <td className="p-2.5 font-mono">{g.activities.toFixed(1)}</td>
                            <td className="p-2.5 font-bold text-slate-900 font-mono">{g.finalAverage.toFixed(1)}</td>
                            <td className="p-2.5">
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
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
                            <td className="p-2.5 text-slate-500 italic">{g.teacherObservations || 'Sem ressalvas'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-center">
                    Ainda não há notas e módulos registrados para este aluno.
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
