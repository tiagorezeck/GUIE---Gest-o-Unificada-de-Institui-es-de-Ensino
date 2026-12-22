import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Plus,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  PedagogicalDocStatus,
  PedagogicalLessonPlan,
  PedagogicalPpiDocument,
  UserProfile,
} from '../../types';
import { useSchoolStore } from '../../services/store';
import {
  evaluateLessonPlanCompliance,
  evaluatePpiCompliance,
} from '../../utils/pedagogicalComplianceEngine';
import { resolveEffectiveGradingConfig } from '../../utils/gradingConfig';

interface PedagogicalDocsTabProps {
  currentUser: UserProfile;
  scopedClassIds?: string[];
  initialStudentIdForPpi?: string;
}

const STATUS_META: Record<
  PedagogicalDocStatus,
  { label: string; textClass: string; bgClass: string }
> = {
  rascunho: { label: 'Rascunho', textClass: 'text-slate-700', bgClass: 'bg-slate-100' },
  em_revisao: { label: 'Em revisão', textClass: 'text-indigo-700', bgClass: 'bg-indigo-50' },
  conforme: { label: 'Conforme', textClass: 'text-emerald-700', bgClass: 'bg-emerald-50' },
  ajuste_solicitado: {
    label: 'Ajuste solicitado',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
  },
};

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatBrDate(iso?: string): string {
  if (!iso) return '—';
  const m = iso.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export const PedagogicalDocsTab: React.FC<PedagogicalDocsTabProps> = ({
  currentUser,
  scopedClassIds,
  initialStudentIdForPpi,
}) => {
  const store = useSchoolStore();
  const canReview =
    currentUser.role === 'master' ||
    currentUser.role === 'socio' ||
    currentUser.role === 'diretor' ||
    currentUser.role === 'secretaria';

  const [docSection, setDocSection] = useState<'ppi' | 'plano'>('ppi');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // PPI Modal
  const [ppiModalOpen, setPpiModalOpen] = useState(Boolean(initialStudentIdForPpi));
  const [editingPpiId, setEditingPpiId] = useState<string | null>(null);
  const [ppiForm, setPpiForm] = useState<Partial<PedagogicalPpiDocument>>(() => {
    const stu = initialStudentIdForPpi
      ? (store.students || []).find((s) => s.id === initialStudentIdForPpi)
      : undefined;
    const cls = stu ? (store.classes || []).find((c) => c.id === stu.classId) : undefined;
    return {
      studentId: stu?.id || '',
      studentName: stu?.name || '',
      classId: cls?.id || stu?.classId || '',
      className: cls?.name || stu?.className || '',
      teacherName: cls?.teacherName || currentUser.name,
      periodLabel: `${new Date().getFullYear()}`,
      learningProfile: '',
      needsAndAdaptations: '',
      objectives: '',
      strategies: '',
      evaluationCriteria: '',
      reviewDate: addDaysIso(30),
      attachmentName: '',
      attachmentUrl: '',
      status: 'rascunho',
    };
  });

  // Lesson Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState<Partial<PedagogicalLessonPlan>>({
    classId: '',
    className: '',
    courseName: '',
    moduleName: '',
    teacherName: currentUser.name,
    lessonDate: todayIso(),
    topic: '',
    objectives: '',
    methodology: '',
    resources: '',
    assessmentMethod: '',
    homework: '',
    attachmentName: '',
    attachmentUrl: '',
    status: 'rascunho',
  });

  // Request Adjustment Modal
  const [adjustTarget, setAdjustTarget] = useState<{
    kind: 'ppi' | 'plano';
    id: string;
    title: string;
  } | null>(null);
  const [adjustReason, setAdjustReason] = useState('');

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'ppi' | 'plano';
    id: string;
    title: string;
  } | null>(null);

  const allowedClassSet = useMemo(
    () => (scopedClassIds ? new Set(scopedClassIds) : null),
    [scopedClassIds]
  );

  const classOptions = useMemo(
    () =>
      (store.classes || [])
        .filter((c) => c.status !== 'Encerrada')
        .filter((c) => !allowedClassSet || allowedClassSet.has(c.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [store.classes, allowedClassSet]
  );

  const studentOptions = useMemo(
    () =>
      (store.students || [])
        .filter((s) => s.status === 'Ativo' || s.status === 'Suspenso')
        .filter((s) => !allowedClassSet || allowedClassSet.has(s.classId))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [store.students, allowedClassSet]
  );

  const ppiList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (store.pedagogicalPpis || []).filter((doc) => {
      if (allowedClassSet && doc.classId && !allowedClassSet.has(doc.classId)) return false;
      if (classFilter !== 'all' && doc.classId !== classFilter) return false;
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (q) {
        const hay = [doc.studentName, doc.className, doc.teacherName, doc.periodLabel]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [store.pedagogicalPpis, allowedClassSet, classFilter, statusFilter, searchTerm]);

  const planList = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (store.pedagogicalLessonPlans || []).filter((plan) => {
      if (allowedClassSet && plan.classId && !allowedClassSet.has(plan.classId)) return false;
      if (classFilter !== 'all' && plan.classId !== classFilter) return false;
      if (statusFilter !== 'all' && plan.status !== statusFilter) return false;
      if (q) {
        const hay = [plan.topic, plan.className, plan.teacherName, plan.moduleName, plan.courseName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [store.pedagogicalLessonPlans, allowedClassSet, classFilter, statusFilter, searchTerm]);

  // Students recommended for PPI (recovery, failed, or learning difficulty without PPI)
  const recommendedPpiStudents = useMemo(() => {
    const existingPpiStudents = new Set((store.pedagogicalPpis || []).map((p) => p.studentId));
    const recIds = new Set<string>();
    const classMap = new Map((store.classes || []).map((c) => [c.id, c]));

    (store.grades || []).forEach((g) => {
      if (existingPpiStudents.has(g.studentId)) return;
      const cls = classMap.get(g.classId);
      const passing = resolveEffectiveGradingConfig(cls, store.schoolInfo).config.passingAverage;
      if (
        g.status === 'Recuperação' ||
        g.status === 'Reprovado' ||
        Number(g.finalAverage || 0) < passing
      ) {
        recIds.add(g.studentId);
      }
    });
    (store.occurrences || []).forEach((o) => {
      if (o.type === 'Dificuldade de Aprendizagem' && !existingPpiStudents.has(o.studentId)) {
        recIds.add(o.studentId);
      }
    });

    return studentOptions.filter((s) => recIds.has(s.id));
  }, [store.pedagogicalPpis, store.grades, store.occurrences, store.classes, store.schoolInfo, studentOptions]);

  const ppiCompliance = useMemo(() => evaluatePpiCompliance(ppiForm), [ppiForm]);
  const planCompliance = useMemo(() => evaluateLessonPlanCompliance(planForm), [planForm]);

  const openCreatePpi = (studentId?: string) => {
    const stu = studentId ? studentOptions.find((s) => s.id === studentId) : undefined;
    const cls = stu
      ? classOptions.find((c) => c.id === stu.classId)
      : classOptions[0];
    setEditingPpiId(null);
    setPpiForm({
      studentId: stu?.id || '',
      studentName: stu?.name || '',
      classId: cls?.id || stu?.classId || '',
      className: cls?.name || stu?.className || '',
      teacherName: cls?.teacherName || currentUser.name,
      periodLabel: `${new Date().getFullYear()}`,
      learningProfile: '',
      needsAndAdaptations: '',
      objectives: '',
      strategies: '',
      evaluationCriteria: '',
      reviewDate: addDaysIso(30),
      attachmentName: '',
      attachmentUrl: '',
      status: 'rascunho',
    });
    setDocSection('ppi');
    setPpiModalOpen(true);
  };

  const openEditPpi = (doc: PedagogicalPpiDocument) => {
    setEditingPpiId(doc.id);
    setPpiForm({ ...doc });
    setPpiModalOpen(true);
  };

  const handleSavePpi = (targetStatus: PedagogicalDocStatus) => {
    if (!ppiForm.studentId) {
      toast.error('Selecione o aluno para o PPI.');
      return;
    }
    if (targetStatus === 'em_revisao' && !ppiCompliance.isComplete) {
      toast.error(`Preencha os itens obrigatórios antes de enviar: ${ppiCompliance.missing.join(', ')}.`);
      return;
    }
    const stu = (store.students || []).find((s) => s.id === ppiForm.studentId);
    const cls = (store.classes || []).find((c) => c.id === ppiForm.classId);

    store.savePedagogicalPpi({
      id: editingPpiId || undefined,
      studentId: ppiForm.studentId,
      studentName: stu?.name || ppiForm.studentName || 'Aluno',
      classId: ppiForm.classId || stu?.classId || '',
      className: cls?.name || ppiForm.className || stu?.className || '',
      teacherId: cls?.teacherId || currentUser.teacherId,
      teacherName: ppiForm.teacherName || cls?.teacherName || currentUser.name,
      periodLabel: ppiForm.periodLabel || `${new Date().getFullYear()}`,
      learningProfile: ppiForm.learningProfile || '',
      needsAndAdaptations: ppiForm.needsAndAdaptations || '',
      objectives: ppiForm.objectives || '',
      strategies: ppiForm.strategies || '',
      evaluationCriteria: ppiForm.evaluationCriteria || '',
      reviewDate: ppiForm.reviewDate || '',
      attachmentName: ppiForm.attachmentName || '',
      attachmentUrl: ppiForm.attachmentUrl || '',
      status: targetStatus,
    });
    toast.success(
      targetStatus === 'em_revisao'
        ? 'PPI enviado para revisão da coordenação.'
        : 'PPI salvo com sucesso.'
    );
    setPpiModalOpen(false);
  };

  const openCreatePlan = () => {
    const cls = classOptions[0];
    setEditingPlanId(null);
    setPlanForm({
      classId: cls?.id || '',
      className: cls?.name || '',
      courseName: cls?.courseName || '',
      moduleName: '',
      teacherName: cls?.teacherName || currentUser.name,
      lessonDate: todayIso(),
      topic: '',
      objectives: '',
      methodology: '',
      resources: '',
      assessmentMethod: '',
      homework: '',
      attachmentName: '',
      attachmentUrl: '',
      status: 'rascunho',
    });
    setDocSection('plano');
    setPlanModalOpen(true);
  };

  const openEditPlan = (plan: PedagogicalLessonPlan) => {
    setEditingPlanId(plan.id);
    setPlanForm({ ...plan });
    setPlanModalOpen(true);
  };

  const handleSavePlan = (targetStatus: PedagogicalDocStatus) => {
    if (!planForm.classId || !planForm.topic?.trim()) {
      toast.error('Informe a turma e o tema da aula.');
      return;
    }
    if (targetStatus === 'em_revisao' && !planCompliance.isComplete) {
      toast.error(
        `Complete os campos obrigatórios antes de enviar: ${planCompliance.missing.join(', ')}.`
      );
      return;
    }
    const cls = (store.classes || []).find((c) => c.id === planForm.classId);
    store.savePedagogicalLessonPlan({
      id: editingPlanId || undefined,
      classId: planForm.classId,
      className: cls?.name || planForm.className || '',
      courseName: planForm.courseName || cls?.courseName || '',
      moduleName: planForm.moduleName || '',
      teacherId: cls?.teacherId || currentUser.teacherId,
      teacherName: planForm.teacherName || cls?.teacherName || currentUser.name,
      lessonDate: planForm.lessonDate || todayIso(),
      topic: planForm.topic.trim(),
      objectives: planForm.objectives || '',
      methodology: planForm.methodology || '',
      resources: planForm.resources || '',
      assessmentMethod: planForm.assessmentMethod || '',
      homework: planForm.homework || '',
      attachmentName: planForm.attachmentName || '',
      attachmentUrl: planForm.attachmentUrl || '',
      status: targetStatus,
    });
    toast.success(
      targetStatus === 'em_revisao'
        ? 'Plano de aula enviado para revisão.'
        : 'Plano de aula salvo com sucesso.'
    );
    setPlanModalOpen(false);
  };

  const handleApproveDoc = (kind: 'ppi' | 'plano', id: string) => {
    if (kind === 'ppi') {
      store.reviewPedagogicalPpi(id, 'conforme', '', currentUser.name);
    } else {
      store.reviewPedagogicalLessonPlan(id, 'conforme', '', currentUser.name);
    }
    toast.success('Documento aprovado e marcado como conforme.');
  };

  const handleConfirmAdjustment = () => {
    if (!adjustTarget) return;
    if (!adjustReason.trim()) {
      toast.error('Descreva o motivo ou ajuste solicitado.');
      return;
    }
    if (adjustTarget.kind === 'ppi') {
      store.reviewPedagogicalPpi(
        adjustTarget.id,
        'ajuste_solicitado',
        adjustReason.trim(),
        currentUser.name
      );
    } else {
      store.reviewPedagogicalLessonPlan(
        adjustTarget.id,
        'ajuste_solicitado',
        adjustReason.trim(),
        currentUser.name
      );
    }
    toast.success('Ajuste solicitado ao professor.');
    setAdjustTarget(null);
    setAdjustReason('');
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'ppi') {
      store.deletePedagogicalPpi(deleteTarget.id);
    } else {
      store.deletePedagogicalLessonPlan(deleteTarget.id);
    }
    toast.success('Documento excluído.');
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Recommended PPI Strip */}
      {recommendedPpiStudents.length > 0 && (
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-amber-700 shrink-0" />
              <h3 className="text-xs font-bold text-amber-900">
                Alunos recomendados para PPI ({recommendedPpiStudents.length})
              </h3>
            </div>
            <span className="text-[11px] text-amber-800">
              Identificados por recuperação, nota baixa ou ocorrência de dificuldade de aprendizagem
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {recommendedPpiStudents.slice(0, 8).map((stu) => (
              <button
                key={stu.id}
                type="button"
                onClick={() => openCreatePpi(stu.id)}
                className="h-8 px-3 rounded-lg bg-white border border-amber-300 hover:bg-amber-100/70 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 transition"
              >
                <span>{stu.name}</span>
                <span className="text-[11px] text-slate-500 font-normal">· {stu.className}</span>
                <span className="text-amber-700 font-bold">+ Criar PPI</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Docs Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {/* Header switch & CTA */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setDocSection('ppi')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                docSection === 'ppi'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>PPI Individual</span>
              <span className="tabular-nums text-[11px] opacity-75">({ppiList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setDocSection('plano')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
                docSection === 'plano'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Planos de Aula</span>
              <span className="tabular-nums text-[11px] opacity-75">({planList.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => (docSection === 'ppi' ? openCreatePpi() : openCreatePlan())}
            className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{docSection === 'ppi' ? 'Novo PPI' : 'Novo Plano de Aula'}</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="p-3 bg-slate-50/60 border-b border-slate-200 flex flex-wrap lg:flex-nowrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                docSection === 'ppi'
                  ? 'Buscar aluno, turma ou professor...'
                  : 'Buscar tema, turma, módulo ou professor...'
              }
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
          >
            <option value="all">Todas as turmas</option>
            {classOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
          >
            <option value="all">Todos os status</option>
            <option value="rascunho">Rascunho</option>
            <option value="em_revisao">Em revisão</option>
            <option value="conforme">Conforme</option>
            <option value="ajuste_solicitado">Ajuste solicitado</option>
          </select>
        </div>

        {/* List: PPI */}
        {docSection === 'ppi' && (
          ppiList.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <ClipboardList className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-700">Nenhum PPI cadastrado</p>
              <p className="text-xs text-slate-500 mt-1">
                Crie um Plano Pedagógico Individual para alunos que precisam de adaptações ou reforço.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ppiList.map((doc) => {
                const check = evaluatePpiCompliance(doc);
                const st = STATUS_META[doc.status];
                return (
                  <div
                    key={doc.id}
                    className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${st.bgClass} ${st.textClass}`}
                        >
                          {st.label}
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900">{doc.studentName}</h4>
                        {!check.isComplete && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {check.missing.length} campo(s) pendente(s)
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 tabular-nums flex flex-wrap items-center gap-x-2">
                        <span>{doc.className || 'Sem turma'}</span>
                        <span>·</span>
                        <span>Prof. {doc.teacherName}</span>
                        <span>·</span>
                        <span>Período {doc.periodLabel}</span>
                        <span>·</span>
                        <span>Revisão: {formatBrDate(doc.reviewDate)}</span>
                      </div>

                      {doc.coordinatorFeedback && (
                        <p className="text-xs text-rose-700 bg-rose-50/70 rounded-lg px-2.5 py-1.5 inline-block mt-1">
                          Feedback da coordenação: {doc.coordinatorFeedback}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openEditPpi(doc)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      {doc.status !== 'em_revisao' && doc.status !== 'conforme' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!check.isComplete) {
                              toast.error(`Faltam itens obrigatórios: ${check.missing.join(', ')}.`);
                              return;
                            }
                            store.reviewPedagogicalPpi(doc.id, 'em_revisao');
                            toast.success('PPI enviado para revisão.');
                          }}
                          className="h-8 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar Revisão</span>
                        </button>
                      )}

                      {canReview && doc.status !== 'conforme' && (
                        <button
                          type="button"
                          onClick={() => handleApproveDoc('ppi', doc.id)}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>Aprovar</span>
                        </button>
                      )}

                      {canReview && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget({ kind: 'ppi', id: doc.id, title: `PPI — ${doc.studentName}` });
                            setAdjustReason(doc.coordinatorFeedback || '');
                          }}
                          className="h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                          <span>Ajustar</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'ppi', id: doc.id, title: `PPI — ${doc.studentName}` })
                        }
                        className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-400 inline-flex items-center justify-center"
                        title="Excluir PPI"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* List: Planos de Aula */}
        {docSection === 'plano' && (
          planList.length === 0 ? (
            <div className="py-12 px-6 text-center">
              <BookOpen className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-700">Nenhum plano de aula cadastrado</p>
              <p className="text-xs text-slate-500 mt-1">
                Cadastre planos de aula para acompanhar objetivos, metodologia e avaliação por turma.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {planList.map((plan) => {
                const check = evaluateLessonPlanCompliance(plan);
                const st = STATUS_META[plan.status];
                return (
                  <div
                    key={plan.id}
                    className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${st.bgClass} ${st.textClass}`}
                        >
                          {st.label}
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900">{plan.topic}</h4>
                        {!check.isComplete && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {check.missing.length} campo(s) pendente(s)
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 tabular-nums flex flex-wrap items-center gap-x-2">
                        <span>{plan.className}</span>
                        <span>·</span>
                        <span>Aula: {formatBrDate(plan.lessonDate)}</span>
                        <span>·</span>
                        <span>Prof. {plan.teacherName}</span>
                        {plan.moduleName && (
                          <>
                            <span>·</span>
                            <span>{plan.moduleName}</span>
                          </>
                        )}
                      </div>

                      {plan.coordinatorFeedback && (
                        <p className="text-xs text-rose-700 bg-rose-50/70 rounded-lg px-2.5 py-1.5 inline-block mt-1">
                          Feedback da coordenação: {plan.coordinatorFeedback}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openEditPlan(plan)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      {plan.status !== 'em_revisao' && plan.status !== 'conforme' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!check.isComplete) {
                              toast.error(`Faltam itens obrigatórios: ${check.missing.join(', ')}.`);
                              return;
                            }
                            store.reviewPedagogicalLessonPlan(plan.id, 'em_revisao');
                            toast.success('Plano enviado para revisão.');
                          }}
                          className="h-8 px-2.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar Revisão</span>
                        </button>
                      )}

                      {canReview && plan.status !== 'conforme' && (
                        <button
                          type="button"
                          onClick={() => handleApproveDoc('plano', plan.id)}
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>Aprovar</span>
                        </button>
                      )}

                      {canReview && (
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget({ kind: 'plano', id: plan.id, title: `Plano — ${plan.topic}` });
                            setAdjustReason(plan.coordinatorFeedback || '');
                          }}
                          className="h-8 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                          <span>Ajustar</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'plano', id: plan.id, title: `Plano — ${plan.topic}` })
                        }
                        className="h-8 w-8 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-400 inline-flex items-center justify-center"
                        title="Excluir plano de aula"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Modal: Create / Edit PPI */}
      {ppiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl my-8 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingPpiId ? 'Editar PPI' : 'Novo PPI (Plano Pedagógico Individual)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Checklist automático verifica conformidade antes do envio para revisão
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPpiModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Live Compliance Status */}
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                  ppiCompliance.isComplete
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                {ppiCompliance.isComplete ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>PPI completo e pronto para enviar para revisão da coordenação.</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Faltam para conformidade:</strong> {ppiCompliance.missing.join(' · ')}
                    </span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Aluno *</label>
                  <select
                    value={ppiForm.studentId || ''}
                    onChange={(e) => {
                      const stu = studentOptions.find((s) => s.id === e.target.value);
                      const cls = stu ? classOptions.find((c) => c.id === stu.classId) : undefined;
                      setPpiForm((prev) => ({
                        ...prev,
                        studentId: stu?.id || '',
                        studentName: stu?.name || '',
                        classId: cls?.id || stu?.classId || prev.classId,
                        className: cls?.name || stu?.className || prev.className,
                        teacherName: cls?.teacherName || prev.teacherName,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="">Selecione um aluno...</option>
                    {studentOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.className})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Turma *</label>
                  <select
                    value={ppiForm.classId || ''}
                    onChange={(e) => {
                      const cls = classOptions.find((c) => c.id === e.target.value);
                      setPpiForm((prev) => ({
                        ...prev,
                        classId: cls?.id || '',
                        className: cls?.name || '',
                        teacherName: cls?.teacherName || prev.teacherName,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="">Selecione uma turma...</option>
                    {classOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Período / Ciclo
                  </label>
                  <input
                    type="text"
                    value={ppiForm.periodLabel || ''}
                    onChange={(e) => setPpiForm((p) => ({ ...p, periodLabel: e.target.value }))}
                    placeholder="Ex: 2026 · 1º Semestre"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data de Revisão *
                  </label>
                  <input
                    type="date"
                    value={ppiForm.reviewDate || ''}
                    onChange={(e) => setPpiForm((p) => ({ ...p, reviewDate: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Necessidades e adaptações *
                </label>
                <textarea
                  rows={2}
                  value={ppiForm.needsAndAdaptations || ''}
                  onChange={(e) =>
                    setPpiForm((p) => ({ ...p, needsAndAdaptations: e.target.value }))
                  }
                  placeholder="Descreva dificuldades observadas, ritmo de aprendizagem ou adaptações necessárias..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Objetivos pedagógicos *
                </label>
                <textarea
                  rows={2}
                  value={ppiForm.objectives || ''}
                  onChange={(e) => setPpiForm((p) => ({ ...p, objectives: e.target.value }))}
                  placeholder="Metas claras e observáveis para o período..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estratégias de apoio e intervenção *
                </label>
                <textarea
                  rows={2}
                  value={ppiForm.strategies || ''}
                  onChange={(e) => setPpiForm((p) => ({ ...p, strategies: e.target.value }))}
                  placeholder="Atividades diferenciadas, reforço, materiais de apoio, monitoria..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Critérios de avaliação *
                </label>
                <textarea
                  rows={2}
                  value={ppiForm.evaluationCriteria || ''}
                  onChange={(e) =>
                    setPpiForm((p) => ({ ...p, evaluationCriteria: e.target.value }))
                  }
                  placeholder="Como o progresso do aluno será acompanhado e avaliado..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Link de anexo (opcional)
                </label>
                <input
                  type="url"
                  value={ppiForm.attachmentUrl || ''}
                  onChange={(e) => setPpiForm((p) => ({ ...p, attachmentUrl: e.target.value }))}
                  placeholder="https://drive.google.com/..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPpiModalOpen(false)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleSavePpi('rascunho')}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
              >
                Salvar Rascunho
              </button>
              <button
                type="button"
                onClick={() => handleSavePpi('em_revisao')}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar para Revisão</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Lesson Plan */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl my-8 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingPlanId ? 'Editar Plano de Aula' : 'Novo Plano de Aula'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Checklist automático verifica conformidade pedagógica antes do envio
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Live Compliance Status */}
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                  planCompliance.isComplete
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                {planCompliance.isComplete ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <span>Plano completo e pronto para enviar para revisão.</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      <strong>Faltam para conformidade:</strong> {planCompliance.missing.join(' · ')}
                    </span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Turma *</label>
                  <select
                    value={planForm.classId || ''}
                    onChange={(e) => {
                      const cls = classOptions.find((c) => c.id === e.target.value);
                      setPlanForm((prev) => ({
                        ...prev,
                        classId: cls?.id || '',
                        className: cls?.name || '',
                        courseName: cls?.courseName || '',
                        teacherName: cls?.teacherName || prev.teacherName,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="">Selecione uma turma...</option>
                    {classOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data da Aula *
                  </label>
                  <input
                    type="date"
                    value={planForm.lessonDate || ''}
                    onChange={(e) => setPlanForm((p) => ({ ...p, lessonDate: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tema da Aula *
                  </label>
                  <input
                    type="text"
                    value={planForm.topic || ''}
                    onChange={(e) => setPlanForm((p) => ({ ...p, topic: e.target.value }))}
                    placeholder="Ex: Fórmulas básicas no Excel"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Módulo / Unidade
                  </label>
                  <input
                    type="text"
                    value={planForm.moduleName || ''}
                    onChange={(e) => setPlanForm((p) => ({ ...p, moduleName: e.target.value }))}
                    placeholder="Ex: Módulo 2 — Planilhas"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Objetivos de aprendizagem *
                </label>
                <textarea
                  rows={2}
                  value={planForm.objectives || ''}
                  onChange={(e) => setPlanForm((p) => ({ ...p, objectives: e.target.value }))}
                  placeholder="O que os alunos deverão compreender ou realizar ao final da aula..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Metodologia / desenvolvimento *
                </label>
                <textarea
                  rows={2}
                  value={planForm.methodology || ''}
                  onChange={(e) => setPlanForm((p) => ({ ...p, methodology: e.target.value }))}
                  placeholder="Etapas da aula, prática guiada, dinâmicas ou exercícios..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Recursos didáticos *
                  </label>
                  <input
                    type="text"
                    value={planForm.resources || ''}
                    onChange={(e) => setPlanForm((p) => ({ ...p, resources: e.target.value }))}
                    placeholder="Ex: Projetor, apostila pág. 12, laboratório"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Avaliação / verificação *
                  </label>
                  <input
                    type="text"
                    value={planForm.assessmentMethod || ''}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, assessmentMethod: e.target.value }))
                    }
                    placeholder="Ex: Exercício prático em dupla"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tarefa de casa (opcional)
                </label>
                <input
                  type="text"
                  value={planForm.homework || ''}
                  onChange={(e) => setPlanForm((p) => ({ ...p, homework: e.target.value }))}
                  placeholder="Ex: Lista de exercícios 3 entregue pelo portal"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleSavePlan('rascunho')}
                className="h-9 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
              >
                Salvar Rascunho
              </button>
              <button
                type="button"
                onClick={() => handleSavePlan('em_revisao')}
                className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar para Revisão</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Request Adjustment */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Solicitar ajuste</h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">{adjustTarget.title}</p>
              <textarea
                rows={4}
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Explique claramente quais ajustes são necessários para conformidade..."
                className="w-full p-3 rounded-lg border border-slate-200 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="h-9 px-3 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAdjustment}
                  className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Solicitar Ajuste
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-sm overflow-hidden">
            <div className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Confirmar exclusão</h3>
              <p className="text-xs text-slate-600">
                Deseja excluir permanentemente <strong>{deleteTarget.title}</strong>?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="h-9 px-3 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  Excluir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
