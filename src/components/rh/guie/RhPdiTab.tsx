import React, { useMemo, useState } from 'react';
import { Target, Plus, Sparkles, CheckCircle2, Trash2, Paperclip } from 'lucide-react';
import { toast } from 'sonner';
import type {
  Colaborador,
  PdiStatus,
  RhColaboradorProductivity,
  RhColaboradorProfile,
  RhCompetencyItem,
  RhEvaluationRecord,
  RhPdiItem,
  SurveyAggregateReport,
} from '../../../types';
import {
  buildAutoPdiProposals,
  canManageRh,
  computeEvaluationDossier,
  mapRhDepartment,
} from '../../../utils/rhEngine';
import { RhAvatar } from './RhAvatar';

interface RhPdiTabProps {
  departmentFilter: string;
  colaboradores: Colaborador[];
  profiles: RhColaboradorProfile[];
  productivityMap: Map<string, RhColaboradorProductivity>;
  evaluations: RhEvaluationRecord[];
  competencies: RhCompetencyItem[];
  pdis: RhPdiItem[];
  surveyAggregate: SurveyAggregateReport;
  currentUserName: string;
  currentUserRole: string;
  onAddPdi: (data: Omit<RhPdiItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdatePdi: (id: string, updates: Partial<RhPdiItem>) => void;
  onDeletePdi: (id: string) => void;
}

const STATUS_META: Record<PdiStatus, { label: string; cls: string }> = {
  proposta: { label: 'Proposta', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  em_andamento: { label: 'Em andamento', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  pausado: { label: 'Pausado', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  concluido: { label: 'Concluído', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  cancelado: { label: 'Cancelado', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const RhPdiTab: React.FC<RhPdiTabProps> = ({
  departmentFilter,
  colaboradores,
  profiles,
  productivityMap,
  evaluations,
  competencies,
  pdis,
  surveyAggregate,
  currentUserName,
  currentUserRole,
  onAddPdi,
  onUpdatePdi,
  onDeletePdi,
}) => {
  const isManager = canManageRh(currentUserRole);
  const [showForm, setShowForm] = useState(false);
  const [colabId, setColabId] = useState('');
  const [title, setTitle] = useState('');
  const [competencyName, setCompetencyName] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [objective, setObjective] = useState('');
  const [metric, setMetric] = useState('');
  const [action, setAction] = useState('');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10));
  const [evidenceInput, setEvidenceInput] = useState<Record<string, string>>({});

  const activeColabs = useMemo(
    () => colaboradores.filter((c) => c.status !== 'Desligado'),
    [colaboradores]
  );

  const visiblePdis = useMemo(() => {
    return pdis.filter((p) => {
      if (departmentFilter === 'todos') return true;
      const col = colaboradores.find((c) => c.id === p.colaboradorId);
      return col ? mapRhDepartment(col.department) === departmentFilter : false;
    });
  }, [pdis, departmentFilter, colaboradores]);

  const handleGenerateProposals = () => {
    let created = 0;
    const profileMap = new Map(profiles.map((p) => [p.colaboradorId, p]));
    const surveyMap = new Map<string, number>();
    surveyAggregate.colaboradorAverages.forEach((a) => surveyMap.set(a.entityId, a.averageScore10));
    surveyAggregate.teacherAverages.forEach((a) => surveyMap.set(a.entityId, a.averageScore10));

    activeColabs.forEach((colab) => {
      const dossier = computeEvaluationDossier({ colaboradorId: colab.id, evaluations, competencies });
      const propsList = buildAutoPdiProposals({
        colaborador: colab,
        profile: profileMap.get(colab.id),
        prod: productivityMap.get(colab.id),
        dossier,
        surveyScore10: surveyMap.get(colab.id) ?? (colab.teacherId ? surveyMap.get(colab.teacherId) : null),
      });
      propsList.forEach((prop) => {
        const exists = pdis.some(
          (ex) => ex.colaboradorId === prop.colaboradorId && ex.title === prop.title && ex.status !== 'cancelado'
        );
        if (!exists) {
          onAddPdi({ ...prop, evidences: [], createdBy: currentUserName });
          created += 1;
        }
      });
    });

    if (created > 0) {
      toast.success(`${created} proposta(s) de PDI gerada(s) com base nos dados reais!`);
    } else {
      toast.info('Nenhuma nova lacuna detectada além dos PDIs já existentes.');
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const col = activeColabs.find((c) => c.id === colabId);
    if (!col || !title.trim()) {
      toast.error('Selecione o colaborador e informe o título do PDI.');
      return;
    }
    const prof = profiles.find((p) => p.colaboradorId === col.id);
    onAddPdi({
      colaboradorId: col.id,
      colaboradorNome: col.name,
      title: title.trim(),
      competencyName: competencyName.trim() || 'Desenvolvimento Geral',
      origin: 'manual',
      currentDiagnosis: diagnosis.trim(),
      objective: objective.trim(),
      targetMetric: metric.trim(),
      developmentAction: action.trim(),
      responsibleName: prof?.managerName || currentUserName,
      dueDate,
      progressPercent: 0,
      status: 'em_andamento',
      evidences: [],
      createdBy: currentUserName,
    });
    setShowForm(false);
    setTitle('');
    setDiagnosis('');
    setObjective('');
    setMetric('');
    setAction('');
    toast.success('PDI criado com sucesso!');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Desenvolvimento e PDI (Plano de Desenvolvimento Individual)</h3>
          <p className="text-xs text-slate-500">
            Integrado às avaliações 360°, produtividade, pesquisas institucionais e plano de carreira.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isManager && (
            <button
              onClick={handleGenerateProposals}
              className="px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" /> Gerar Propostas Automáticas
            </button>
          )}
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Novo PDI
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select value={colabId} onChange={(e) => setColabId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Colaborador *</option>
              {activeColabs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título do PDI *" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={competencyName} onChange={(e) => setCompetencyName(e.target.value)} placeholder="Competência-alvo" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} rows={2} placeholder="Diagnóstico atual..." className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <textarea value={objective} onChange={(e) => setObjective(e.target.value)} rows={2} placeholder="Objetivo esperado..." className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={metric} onChange={(e) => setMetric(e.target.value)} placeholder="Meta / Indicador de evolução" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Ação de desenvolvimento / treinamento" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Salvar PDI</button>
          </div>
        </form>
      )}

      {visiblePdis.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center">
          <Target className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">Nenhum PDI registrado ainda</p>
          <p className="text-xs text-slate-500 mt-1">Crie manualmente ou clique em “Gerar Propostas Automáticas” após avaliações 360° e entregas no Tasks.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visiblePdis.map((pdi) => {
            const colab = colaboradores.find((c) => c.id === pdi.colaboradorId);
            const st = STATUS_META[pdi.status];
            return (
              <div key={pdi.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <RhAvatar name={pdi.colaboradorNome} avatar={colab?.avatar} size="md" />
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900 truncate">{pdi.title}</h4>
                      <p className="text-[11px] text-slate-500 truncate">{pdi.colaboradorNome} · {pdi.competencyName} · Origem: {pdi.origin}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${st.cls}`}>{st.label}</span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  {pdi.currentDiagnosis && <p><strong className="text-slate-800">Diagnóstico:</strong> {pdi.currentDiagnosis}</p>}
                  {pdi.objective && <p><strong className="text-slate-800">Objetivo:</strong> {pdi.objective}</p>}
                  {pdi.developmentAction && <p><strong className="text-slate-800">Ação:</strong> {pdi.developmentAction}</p>}
                  <p className="text-[11px] text-slate-500">Responsável: {pdi.responsibleName} · Prazo: {pdi.dueDate}</p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-slate-700">Evolução</span>
                    <span className="font-black text-indigo-700 tabular-nums">{pdi.progressPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={pdi.progressPercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      onUpdatePdi(pdi.id, {
                        progressPercent: val,
                        status: val === 100 ? 'concluido' : pdi.status === 'proposta' ? 'em_andamento' : pdi.status,
                      });
                    }}
                    className="w-full accent-indigo-600"
                  />
                </div>

                {/* Evidences */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  {pdi.evidences.length > 0 && (
                    <div className="space-y-1">
                      {pdi.evidences.map((ev) => (
                        <p key={ev.id} className="text-[11px] text-slate-600 flex items-center gap-1">
                          <Paperclip className="w-3 h-3 text-slate-400" /> {ev.title} ({ev.date})
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={evidenceInput[pdi.id] || ''}
                      onChange={(e) => setEvidenceInput((prev) => ({ ...prev, [pdi.id]: e.target.value }))}
                      placeholder="Registrar treinamento ou evidência..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                    <button
                      onClick={() => {
                        const txt = (evidenceInput[pdi.id] || '').trim();
                        if (!txt) return;
                        onUpdatePdi(pdi.id, {
                          evidences: [
                            ...pdi.evidences,
                            {
                              id: `ev-${Date.now()}`,
                              title: txt,
                              type: 'evidencia',
                              date: new Date().toISOString().slice(0, 10),
                              addedBy: currentUserName,
                            },
                          ],
                        });
                        setEvidenceInput((prev) => ({ ...prev, [pdi.id]: '' }));
                        toast.success('Evidência registrada!');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    {pdi.status === 'proposta' && isManager && (
                      <button
                        onClick={() => onUpdatePdi(pdi.id, { status: 'em_andamento', approvedBy: currentUserName, approvedAt: new Date().toISOString() })}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Aprovar
                      </button>
                    )}
                  </div>
                  {isManager && (
                    <button onClick={() => onDeletePdi(pdi.id)} className="p-1.5 text-slate-400 hover:text-rose-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
