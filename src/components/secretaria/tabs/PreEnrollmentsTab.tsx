import React, { useState } from 'react';
import { PreEnrollment, ClassItem, Student } from '../../../types';
import {
  ClipboardList,
  UserCheck,
  CheckCircle,
  XCircle,
  PhoneCall,
  Mail,
  Clock,
  ExternalLink,
  Users,
  Search,
} from 'lucide-react';

interface Props {
  preEnrollments: PreEnrollment[];
  classes: ClassItem[];
  onConvert: (preId: string, classId: string) => Student | null;
  onUpdateStatus: (id: string, status: PreEnrollment['status']) => void;
  onNavigateToExternalForm: () => void;
  onStartEnrollment?: (preEnrollment: PreEnrollment) => void;
}

export const PreEnrollmentsTab: React.FC<Props> = ({
  preEnrollments,
  classes,
  onConvert,
  onUpdateStatus,
  onNavigateToExternalForm,
  onStartEnrollment,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [convertingItem, setConvertingItem] = useState<PreEnrollment | null>(null);
  const [selectedClassId, setSelectedClassId] = useState('');

  const filtered = preEnrollments.filter(
    (p) =>
      p.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.courseName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleOpenConvert = (item: PreEnrollment) => {
    if (onStartEnrollment) {
      onStartEnrollment(item);
      return;
    }
    setConvertingItem(item);
    const matchingClass = classes.find((c) => c.courseId === item.courseId);
    setSelectedClassId(matchingClass?.id || classes[0]?.id || '');
  };

  const handleConfirmConvert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingItem || !selectedClassId) return;
    onConvert(convertingItem.id, selectedClassId);
    setConvertingItem(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            Fila de Pré-Matrículas Online
          </h2>
          <p className="text-xs text-slate-500">
            Candidatos que preencheram o formulário de inscrição externa na internet.
          </p>
        </div>

        <button
          onClick={onNavigateToExternalForm}
          className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 transition"
        >
          <ExternalLink className="w-4 h-4" />
          <span>Ver Formulário Público</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por interessado, e-mail ou curso..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Table of Pre-enrollments */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 uppercase font-semibold text-[11px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3.5">Candidato(a)</th>
                <th className="p-3.5">Curso Escolhido</th>
                <th className="p-3.5">Turno Desejado</th>
                <th className="p-3.5">Contatos</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Ação / Efetivação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    Nenhuma pré-matrícula recebida no momento.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition">
                    <td className="p-3.5">
                      <p className="font-bold text-slate-900 text-sm">{item.studentName}</p>
                      <p className="text-[11px] text-slate-400">
                        Enviado em {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                      </p>
                    </td>

                    <td className="p-3.5">
                      <p className="font-semibold text-slate-900">{item.courseName}</p>
                      {item.comments && (
                        <p className="text-[11px] text-slate-500 italic truncate max-w-xs">
                          "{item.comments}"
                        </p>
                      )}
                    </td>

                    <td className="p-3.5">
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-md font-medium text-[11px]">
                        {item.preferredShift}
                      </span>
                    </td>

                    <td className="p-3.5">
                      <p className="text-slate-800 font-medium">{item.phone}</p>
                      <p className="text-[11px] text-slate-500">{item.email}</p>
                    </td>

                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          item.status === 'Pendente'
                            ? 'bg-amber-100 text-amber-800'
                            : item.status === 'Em Contato'
                            ? 'bg-blue-100 text-blue-800'
                            : item.status === 'Matriculado'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {item.status !== 'Matriculado' ? (
                          <>
                            <button
                              onClick={() => handleOpenConvert(item)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs flex items-center space-x-1.5 shadow-xs transition"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Efetivar Matrícula</span>
                            </button>

                            <button
                              onClick={() => onUpdateStatus(item.id, 'Em Contato')}
                              className="p-1.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-slate-600"
                              title="Marcar como Em Contato"
                            >
                              <PhoneCall className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => onUpdateStatus(item.id, 'Cancelado')}
                              className="p-1.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 rounded-lg text-slate-600"
                              title="Recusar / Desistência"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1 text-xs">
                            <CheckCircle className="w-4 h-4" /> Já Matriculado
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Convert Dialog */}
      {convertingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 bg-slate-900 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-base">Efetivar Matrícula do Aluno</h3>
                <p className="text-xs text-slate-300">{convertingItem.studentName}</p>
              </div>
              <button onClick={() => setConvertingItem(null)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmConvert} className="p-6 space-y-4 text-xs">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1">
                <p className="text-slate-700"><strong>Interessado:</strong> {convertingItem.studentName}</p>
                <p className="text-slate-700"><strong>Curso:</strong> {convertingItem.courseName}</p>
                <p className="text-slate-700"><strong>Turno Preferencial:</strong> {convertingItem.preferredShift}</p>
                <p className="text-slate-700"><strong>E-mail:</strong> {convertingItem.email}</p>
                <p className="text-slate-700"><strong>WhatsApp:</strong> {convertingItem.phone}</p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Selecione a Turma para Matricular este Aluno: *
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 bg-white outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                  required
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} - {c.courseName} ({c.scheduleDays.join('/')} {c.scheduleTime}) - {c.enrolledStudentIds.length}/{c.maxCapacity} vagas
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-[11px] text-slate-500">
                Ao confirmar, o sistema criará a ficha completa do aluno, o contrato de prestação de serviços com cláusulas legais e gerará os boletos no carnê financeiro.
              </p>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setConvertingItem(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold flex items-center space-x-1.5 shadow-md transition"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Confirmar e Efetivar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
