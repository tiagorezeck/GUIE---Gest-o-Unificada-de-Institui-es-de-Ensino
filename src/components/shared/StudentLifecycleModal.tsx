import React, { useEffect, useMemo, useState } from 'react';
import { Billet, ClassItem, Contract, Student } from '../../types';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  History,
  PauseCircle,
  PlayCircle,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatShortScheduleDays, sortClassesByWeekday } from '../../utils/classSorting';

export type StudentLifecycleModalMode = 'transfer' | 'suspend' | 'cancel';

interface Props {
  open: boolean;
  mode: StudentLifecycleModalMode;
  student: Student | null;
  classes: ClassItem[];
  billets?: Billet[];
  contracts?: Contract[];
  onClose: () => void;
  onTransferClass: (params: {
    studentId: string;
    toClassId: string;
    reason?: string;
    updateCourseFromClass?: boolean;
    updateOpenBillets?: boolean;
  }) => void;
  onSuspendStudent: (params: { studentId: string; reason?: string }) => void;
  onReactivateStudent: (params: { studentId: string; reason?: string }) => void;
  onCancelEnrollment: (params: {
    studentId: string;
    reason: string;
    notes?: string;
    billetAction?: 'cancel_all_open' | 'cancel_future_only' | 'keep_all';
    cancelContracts?: boolean;
  }) => void;
}

const CANCEL_REASONS = [
  'Desistência / Saída voluntária do aluno',
  'Dificuldade financeira',
  'Inadimplência / Rescisão contratual',
  'Mudança de cidade ou indisponibilidade de horário',
  'Transferência para outra instituição',
  'Acordo administrativo / Distrato',
  'Outro motivo',
];

export const StudentLifecycleModal: React.FC<Props> = ({
  open,
  mode,
  student,
  classes,
  billets = [],
  contracts = [],
  onClose,
  onTransferClass,
  onSuspendStudent,
  onReactivateStudent,
  onCancelEnrollment,
}) => {
  const [toClassId, setToClassId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [updateCourseFromClass, setUpdateCourseFromClass] = useState(false);
  const [updateOpenBillets, setUpdateOpenBillets] = useState(true);

  const [suspendReason, setSuspendReason] = useState('');
  const [reactivateReason, setReactivateReason] = useState('');

  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelNotes, setCancelNotes] = useState('');
  const [billetAction, setBilletAction] = useState<
    'cancel_all_open' | 'cancel_future_only' | 'keep_all'
  >('cancel_all_open');
  const [cancelContracts, setCancelContracts] = useState(true);

  const eligibleDestinationClasses = useMemo(() => {
    if (!student) return [];
    return sortClassesByWeekday(classes).filter(
      (c) => c.id !== student.classId && c.status !== 'Encerrada'
    );
  }, [classes, student]);

  useEffect(() => {
    if (!open || !student) return;
    const firstDest = eligibleDestinationClasses[0]?.id || '';
    setToClassId(firstDest);
    setTransferReason('Solicitação de transferência de horário / turma');
    setUpdateCourseFromClass(false);
    setUpdateOpenBillets(true);

    setSuspendReason('Suspensão das aulas por falta de pagamento até acerto financeiro');
    setReactivateReason('Acerto financeiro realizado / Retorno às aulas liberado');

    setCancelReason(CANCEL_REASONS[0]);
    setCancelNotes('');
    setBilletAction('cancel_all_open');
    setCancelContracts(true);
  }, [open, mode, student?.id]);

  if (!open || !student) return null;

  const todayStr = new Date().toISOString().split('T')[0];
  const studentBillets = billets.filter((b) => b.studentId === student.id);
  const overdueBillets = studentBillets.filter(
    (b) => b.status === 'Vencido' || (b.status === 'Aberto' && b.dueDate < todayStr)
  );
  const openOrOverdueBillets = studentBillets.filter(
    (b) => b.status === 'Aberto' || b.status === 'Vencido'
  );
  const overdueTotal = overdueBillets.reduce((acc, b) => acc + Number(b.amount || 0), 0);
  const activeContracts = contracts.filter(
    (c) => c.studentId === student.id && c.status !== 'Cancelado'
  );

  const destinationClass = eligibleDestinationClasses.find((c) => c.id === toClassId);
  const isSuspended = student.status === 'Suspenso';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (mode === 'transfer') {
        if (!toClassId) {
          toast.error('Selecione a turma de destino.');
          return;
        }
        onTransferClass({
          studentId: student.id,
          toClassId,
          reason: transferReason.trim() || 'Transferência de turma',
          updateCourseFromClass,
          updateOpenBillets,
        });
        toast.success(
          `${student.name} transferido(a) para a turma ${destinationClass?.name || ''} com histórico registrado!`
        );
        onClose();
        return;
      }

      if (mode === 'suspend') {
        if (isSuspended) {
          onReactivateStudent({
            studentId: student.id,
            reason: reactivateReason.trim() || 'Acerto financeiro confirmado',
          });
          toast.success(`${student.name} reativado(a) para as aulas!`);
        } else {
          onSuspendStudent({
            studentId: student.id,
            reason:
              suspendReason.trim() ||
              'Suspensão das aulas por falta de pagamento até acerto financeiro',
          });
          toast.warning(
            `${student.name} suspenso(a) das aulas por pendência financeira até o acerto.`
          );
        }
        onClose();
        return;
      }

      if (mode === 'cancel') {
        onCancelEnrollment({
          studentId: student.id,
          reason: cancelReason,
          notes: cancelNotes.trim(),
          billetAction,
          cancelContracts,
        });
        toast.info(
          `Matrícula de ${student.name} cancelada e vaga na turma liberada com sucesso.`
        );
        onClose();
      }
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível concluir a operação.');
    }
  };

  const headerConfig =
    mode === 'transfer'
      ? {
          bg: 'bg-indigo-950',
          icon: <ArrowRightLeft className="w-5 h-5 text-indigo-300" />,
          title: 'Transferência de Turma',
          subtitle: 'Move o aluno de turma e registra a origem no histórico acadêmico.',
        }
      : mode === 'suspend'
      ? isSuspended
        ? {
            bg: 'bg-emerald-950',
            icon: <PlayCircle className="w-5 h-5 text-emerald-300" />,
            title: 'Reativar Aluno Suspenso',
            subtitle: 'Libera o aluno novamente para frequentar as aulas após o acerto.',
          }
        : {
            bg: 'bg-amber-950',
            icon: <PauseCircle className="w-5 h-5 text-amber-300" />,
            title: 'Suspender por Falta de Pagamento',
            subtitle: 'Suspende a participação nas aulas até a quitação, preservando a vaga.',
          }
      : {
          bg: 'bg-rose-950',
          icon: <Ban className="w-5 h-5 text-rose-300" />,
          title: 'Cancelamento de Matrícula & Contrato',
          subtitle: 'Rescinde o vínculo a qualquer momento e libera a vaga da turma.',
        };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden my-8 animate-in fade-in zoom-in-95">
        <div className={`p-5 ${headerConfig.bg} text-white flex items-start justify-between gap-4`}>
          <div className="flex items-start gap-3">
            <div className="p-2 bg-white/10 rounded-xl shrink-0">{headerConfig.icon}</div>
            <div>
              <h3 className="font-bold text-base">{headerConfig.title}</h3>
              <p className="text-xs text-white/75 mt-0.5">{headerConfig.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[78vh] overflow-y-auto">
          {/* Student summary card */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-bold text-slate-900 text-sm">{student.name}</p>
              <p className="text-slate-600 mt-0.5">
                Turma Atual: <strong className="text-indigo-700">{student.className || 'Sem turma'}</strong> •{' '}
                {student.individualCourseName || student.courseName}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                student.status === 'Ativo'
                  ? 'bg-emerald-100 text-emerald-800'
                  : student.status === 'Suspenso'
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : student.status === 'Cancelado'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {student.status}
            </span>
          </div>

          {mode === 'transfer' && (
            <>
              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                    Origem Atual
                  </span>
                  <strong className="text-slate-900 text-xs">
                    {student.className || 'Sem turma anterior'}
                  </strong>
                </div>
                <ArrowRight className="w-4 h-4 text-indigo-600 shrink-0" />
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-indigo-700 block">
                    Novo Destino
                  </span>
                  <strong className="text-indigo-900 text-xs">
                    {destinationClass ? destinationClass.name : 'Selecione abaixo'}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Turma de Destino *
                </label>
                {eligibleDestinationClasses.length === 0 ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                    Não há outras turmas abertas disponíveis para transferência. Cadastre uma nova turma primeiro.
                  </div>
                ) : (
                  <select
                    value={toClassId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setToClassId(nextId);
                      const nextCls = eligibleDestinationClasses.find((c) => c.id === nextId);
                      if (nextCls && nextCls.courseId !== student.courseId) {
                        setUpdateCourseFromClass(true);
                      }
                    }}
                    className="w-full border border-slate-300 rounded-xl p-2.5 bg-white font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  >
                    <option value="">Selecione a turma de destino...</option>
                    {eligibleDestinationClasses.map((cls) => {
                      const days = formatShortScheduleDays(cls);
                      const occ = cls.enrolledStudentIds.length;
                      const full = occ >= cls.maxCapacity;
                      return (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} — {cls.courseName} ({days || 'Sem dias'} {cls.scheduleTime}) • {occ}/{cls.maxCapacity} vagas
                          {full ? ' [LOTADA]' : ''}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motivo / Observação da Transferência
                </label>
                <input
                  type="text"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Ex: Troca de horário de trabalho, remanejamento de nível..."
                  className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateCourseFromClass}
                    onChange={(e) => setUpdateCourseFromClass(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="text-slate-700">
                    Atualizar o curso do aluno para{' '}
                    <strong>{destinationClass?.courseName || 'o curso da turma de destino'}</strong>
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateOpenBillets}
                    onChange={(e) => setUpdateOpenBillets(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  <span className="text-slate-700">
                    Atualizar nome da turma nos boletos em aberto e contratos em andamento
                  </span>
                </label>
              </div>

              {student.classTransferHistory && student.classTransferHistory.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-indigo-600" />
                    Origens / Transferências Anteriores ({student.classTransferHistory.length})
                  </span>
                  <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                    {student.classTransferHistory.map((tr) => (
                      <div
                        key={tr.id}
                        className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span>
                          <strong>{tr.fromClassName}</strong> ➔ <strong>{tr.toClassName}</strong>
                        </span>
                        <span className="text-slate-500">
                          {new Date(tr.date).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'suspend' && (
            <>
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
                  overdueBillets.length > 0
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {overdueBillets.length > 0
                      ? `${overdueBillets.length} parcela(s) em atraso — Total R$ ${overdueTotal.toFixed(2)}`
                      : 'Nenhum boleto vencido identificado automaticamente hoje.'}
                  </p>
                  <p className="text-[11px] opacity-90">
                    {isSuspended
                      ? 'Ao reativar, o aluno volta ao status Ativo e fica liberado na chamada dos professores.'
                      : 'Enquanto estiver Suspenso, o professor vê o aviso de bloqueio na chamada e o aluno é orientado no Portal a regularizar os débitos. A vaga na turma continua reservada.'}
                  </p>
                </div>
              </div>

              {isSuspended ? (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Motivo da Reativação / Acerto
                  </label>
                  <input
                    type="text"
                    value={reactivateReason}
                    onChange={(e) => setReactivateReason(e.target.value)}
                    placeholder="Ex: Quitação via PIX, acordo assinado..."
                    className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Motivo da Suspensão *
                  </label>
                  <textarea
                    rows={2}
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="Descreva a pendência financeira que motivou a suspensão..."
                    className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-amber-500"
                    required
                  />
                </div>
              )}
            </>
          )}

          {mode === 'cancel' && (
            <>
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Rescisão de Matrícula e Saída da Turma
                </p>
                <p className="text-[11px]">
                  O aluno será marcado como <strong>Cancelado</strong> e removido da lista de vagas da turma{' '}
                  <strong>{student.className || '-'}</strong>. Contratos ativos:{' '}
                  <strong>{activeContracts.length}</strong> • Boletos em aberto/vencidos:{' '}
                  <strong>{openOrOverdueBillets.length}</strong>.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motivo do Cancelamento *
                </label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 bg-white outline-none focus:ring-2 focus:ring-rose-500 font-medium"
                >
                  {CANCEL_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Observações / Detalhes do Desligamento
                </label>
                <textarea
                  rows={2}
                  value={cancelNotes}
                  onChange={(e) => setCancelNotes(e.target.value)}
                  placeholder="Ex: Solicitação presencial em secretaria, cálculo de multa rescisória..."
                  className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-800 block">
                  Tratamento dos Boletos ({openOrOverdueBillets.length} não pagos)
                </span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="billetAction"
                    checked={billetAction === 'cancel_all_open'}
                    onChange={() => setBilletAction('cancel_all_open')}
                  />
                  <span>Cancelar todos os boletos em aberto e vencidos (mantém apenas os pagos)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="billetAction"
                    checked={billetAction === 'cancel_future_only'}
                    onChange={() => setBilletAction('cancel_future_only')}
                  />
                  <span>Cancelar apenas parcelas futuras (mantém débitos já vencidos em cobrança)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="billetAction"
                    checked={billetAction === 'keep_all'}
                    onChange={() => setBilletAction('keep_all')}
                  />
                  <span>Manter todos os boletos como estão</span>
                </label>
              </div>

              <label className="flex items-center gap-2 cursor-pointer p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                <input
                  type="checkbox"
                  checked={cancelContracts}
                  onChange={(e) => setCancelContracts(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600"
                />
                <span className="text-slate-700 font-medium">
                  Encerrar / Rescindir os contratos vinculados ({activeContracts.length}) mesmo que já assinados
                </span>
              </label>
            </>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50 font-medium"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={mode === 'transfer' && eligibleDestinationClasses.length === 0}
              className={`px-5 py-2 text-white rounded-xl font-semibold flex items-center gap-1.5 shadow-xs disabled:opacity-50 ${
                mode === 'transfer'
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : mode === 'suspend'
                  ? isSuspended
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {mode === 'transfer'
                  ? 'Confirmar Transferência'
                  : mode === 'suspend'
                  ? isSuspended
                    ? 'Reativar Matrícula'
                    : 'Confirmar Suspensão'
                  : 'Confirmar Cancelamento'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
