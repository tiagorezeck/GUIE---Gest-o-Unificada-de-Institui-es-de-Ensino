import React, { useState } from 'react';
import { Briefcase, Plus, Layers, Lock, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import type {
  CargoRH,
  Colaborador,
  RhCargoDescriptor,
  RhCareerLevel,
  RhSalaryHistoryEntry,
} from '../../../types';
import { canViewSensitiveRhData } from '../../../utils/rhEngine';

interface RhCareerTabProps {
  cargosRH: CargoRH[];
  colaboradores: Colaborador[];
  descriptors: RhCargoDescriptor[];
  salaryHistory: RhSalaryHistoryEntry[];
  currentUserName: string;
  currentUserRole: string;
  onSaveDescriptor: (data: Omit<RhCargoDescriptor, 'id' | 'updatedAt'> & { id?: string }) => void;
  onAddSalaryHistory: (data: Omit<RhSalaryHistoryEntry, 'id' | 'createdAt'>) => void;
  onUpdateColaboradorSalary: (colabId: string, newSalary: number, newTitle?: string) => void;
  onOpenLegacyCargos: () => void;
}

export const RhCareerTab: React.FC<RhCareerTabProps> = ({
  cargosRH,
  colaboradores,
  descriptors,
  salaryHistory,
  currentUserName,
  currentUserRole,
  onSaveDescriptor,
  onAddSalaryHistory,
  onUpdateColaboradorSalary,
  onOpenLegacyCargos,
}) => {
  const canViewMoney = canViewSensitiveRhData(currentUserRole);
  const [selectedCargoId, setSelectedCargoId] = useState<string>(cargosRH[0]?.id || '');
  const [editing, setEditing] = useState(false);

  const selectedCargo = cargosRH.find((c) => c.id === selectedCargoId) || cargosRH[0];
  const currentDesc = descriptors.find((d) => d.cargoId === selectedCargo?.id);

  // Descriptor form state
  const [mission, setMission] = useState('');
  const [objective, setObjective] = useState('');
  const [education, setEducation] = useState('');
  const [experience, setExperience] = useState('');
  const [desiredDisc, setDesiredDisc] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [technicalReq, setTechnicalReq] = useState('');
  const [behavioralComp, setBehavioralComp] = useState('');
  const [benefits, setBenefits] = useState('');
  const [variableRules, setVariableRules] = useState('');
  const [levels, setLevels] = useState<RhCareerLevel[]>([]);

  // Salary history form
  const [showSalForm, setShowSalForm] = useState(false);
  const [salColabId, setSalColabId] = useState('');
  const [salNewVal, setSalNewVal] = useState('');
  const [salReason, setSalReason] = useState<RhSalaryHistoryEntry['reason']>('reajuste');
  const [salNotes, setSalNotes] = useState('');

  const openEditor = () => {
    if (!selectedCargo) return;
    setMission(currentDesc?.mission || '');
    setObjective(currentDesc?.objective || '');
    setEducation(currentDesc?.education || '');
    setExperience(currentDesc?.experience || '');
    setDesiredDisc(currentDesc?.desiredDiscProfile || '');
    setResponsibilities((currentDesc?.responsibilities || []).join('\n'));
    setTechnicalReq((currentDesc?.technicalRequirements || []).join('\n'));
    setBehavioralComp((currentDesc?.behavioralCompetencies || []).join('\n'));
    setBenefits((currentDesc?.benefits || []).join(', '));
    setVariableRules(currentDesc?.variablePayRules || '');
    setLevels(
      currentDesc?.levels?.length
        ? currentDesc.levels
        : [
            { id: `lvl-1`, name: 'Júnior', order: 1, minSalary: selectedCargo.suggestedSalaryOrRate || 2000, maxSalary: (selectedCargo.suggestedSalaryOrRate || 2000) * 1.25, minMonthsExperience: 0, technicalRequirements: [], behavioralRequirements: [] },
            { id: `lvl-2`, name: 'Pleno', order: 2, minSalary: (selectedCargo.suggestedSalaryOrRate || 2000) * 1.25, maxSalary: (selectedCargo.suggestedSalaryOrRate || 2000) * 1.6, minMonthsExperience: 18, technicalRequirements: [], behavioralRequirements: [] },
            { id: `lvl-3`, name: 'Sênior', order: 3, minSalary: (selectedCargo.suggestedSalaryOrRate || 2000) * 1.6, maxSalary: (selectedCargo.suggestedSalaryOrRate || 2000) * 2.1, minMonthsExperience: 36, technicalRequirements: [], behavioralRequirements: [] },
          ]
    );
    setEditing(true);
  };

  const handleSaveDesc = () => {
    if (!selectedCargo) return;
    onSaveDescriptor({
      id: currentDesc?.id,
      cargoId: selectedCargo.id,
      title: selectedCargo.title,
      department: selectedCargo.department,
      mission: mission.trim(),
      objective: objective.trim(),
      responsibilities: responsibilities.split('\n').map((s) => s.trim()).filter(Boolean),
      activities: [],
      technicalRequirements: technicalReq.split('\n').map((s) => s.trim()).filter(Boolean),
      education: education.trim(),
      experience: experience.trim(),
      behavioralCompetencies: behavioralComp.split('\n').map((s) => s.trim()).filter(Boolean),
      leadershipCompetencies: [],
      performanceIndicators: [],
      desiredDiscProfile: desiredDisc.trim() || undefined,
      benefits: benefits.split(',').map((s) => s.trim()).filter(Boolean),
      variablePayRules: variableRules.trim() || undefined,
      levels,
    });
    setEditing(false);
    toast.success('Descritivo e trilha de carreira salvos!');
  };

  const handleAddSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const colab = colaboradores.find((c) => c.id === salColabId);
    const val = Number(salNewVal || 0);
    if (!colab || val <= 0) {
      toast.error('Selecione o colaborador e informe o novo salário.');
      return;
    }
    onAddSalaryHistory({
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      effectiveDate: new Date().toISOString().slice(0, 10),
      previousSalary: Number(colab.baseSalary || 0),
      newSalary: val,
      reason: salReason,
      approvedBy: currentUserName,
      notes: salNotes.trim() || undefined,
    });
    onUpdateColaboradorSalary(colab.id, val);
    setShowSalForm(false);
    setSalColabId('');
    setSalNewVal('');
    setSalNotes('');
    toast.success('Reajuste registrado com aprovação humana!');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Cargos, Salários e Plano de Carreira</h3>
          <p className="text-xs text-slate-500">
            Integrado aos cargos cadastrados no GUIE. Promoções e reajustes exigem sempre aprovação humana explícita.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenLegacyCargos}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            Gerenciar Cargos Base ({cargosRH.length})
          </button>
          {canViewMoney && (
            <button
              onClick={() => setShowSalForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Registrar Reajuste / Promoção
            </button>
          )}
        </div>
      </div>

      {showSalForm && canViewMoney && (
        <form onSubmit={handleAddSalary} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-extrabold text-slate-900">Registro Manual de Reajuste ou Promoção</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select value={salColabId} onChange={(e) => setSalColabId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Colaborador *</option>
              {colaboradores.filter((c) => c.status !== 'Desligado').map((c) => (
                <option key={c.id} value={c.id}>{c.name} (Atual R$ {Number(c.baseSalary || 0).toLocaleString('pt-BR')})</option>
              ))}
            </select>
            <input type="number" step="0.01" value={salNewVal} onChange={(e) => setSalNewVal(e.target.value)} placeholder="Novo salário-base (R$)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <select value={salReason} onChange={(e) => setSalReason(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="reajuste">Reajuste</option>
              <option value="merito">Mérito</option>
              <option value="promocao">Promoção</option>
              <option value="enquadramento">Enquadramento</option>
              <option value="admissao">Admissão</option>
            </select>
            <input value={salNotes} onChange={(e) => setSalNotes(e.target.value)} placeholder="Justificativa / aprovação" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowSalForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">Aplicar e Registrar</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Cargo List */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-1.5 max-h-[540px] overflow-y-auto">
          {cargosRH.map((cargo) => {
            const active = selectedCargo?.id === cargo.id;
            const hasDesc = descriptors.some((d) => d.cargoId === cargo.id);
            return (
              <button
                key={cargo.id}
                onClick={() => { setSelectedCargoId(cargo.id); setEditing(false); }}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  active ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-slate-900">{cargo.title}</strong>
                  {hasDesc && <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Estruturado</span>}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">{cargo.department}</p>
              </button>
            );
          })}
        </div>

        {/* Descriptor & Career Ladder */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          {!selectedCargo ? (
            <p className="text-xs text-slate-400">Selecione um cargo ao lado.</p>
          ) : editing ? (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900">Editar Descritivo — {selectedCargo.title}</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={mission} onChange={(e) => setMission(e.target.value)} placeholder="Missão do cargo" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="Objetivo principal" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={education} onChange={(e) => setEducation(e.target.value)} placeholder="Formação desejada" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Experiência recomendada" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={desiredDisc} onChange={(e) => setDesiredDisc(e.target.value)} placeholder="Perfil DISC referência (ex.: IS — apoio, não eliminatório)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={benefits} onChange={(e) => setBenefits(e.target.value)} placeholder="Benefícios (separados por vírgula)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <textarea value={responsibilities} onChange={(e) => setResponsibilities(e.target.value)} rows={3} placeholder="Responsabilidades (uma por linha)" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <textarea value={technicalReq} onChange={(e) => setTechnicalReq(e.target.value)} rows={2} placeholder="Requisitos técnicos (um por linha)" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <textarea value={behavioralComp} onChange={(e) => setBehavioralComp(e.target.value)} rows={2} placeholder="Competências comportamentais (uma por linha)" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input value={variableRules} onChange={(e) => setVariableRules(e.target.value)} placeholder="Regras de remuneração variável / comissões" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-extrabold text-slate-800">Níveis da Trilha de Carreira</p>
                {levels.map((lv, i) => (
                  <div key={lv.id} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input value={lv.name} onChange={(e) => setLevels((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                    <input type="number" value={lv.minSalary} onChange={(e) => setLevels((prev) => prev.map((x, j) => (j === i ? { ...x, minSalary: Number(e.target.value) } : x)))} placeholder="Mín R$" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                    <input type="number" value={lv.maxSalary} onChange={(e) => setLevels((prev) => prev.map((x, j) => (j === i ? { ...x, maxSalary: Number(e.target.value) } : x)))} placeholder="Máx R$" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                    <input type="number" value={lv.minMonthsExperience} onChange={(e) => setLevels((prev) => prev.map((x, j) => (j === i ? { ...x, minMonthsExperience: Number(e.target.value) } : x)))} placeholder="Meses exp." className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs" />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setEditing(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
                <button onClick={handleSaveDesc} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Salvar Descritivo</button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-slate-900">{selectedCargo.title}</h4>
                    <p className="text-xs text-slate-500">{selectedCargo.department} · Modelos: {selectedCargo.contractModels.join(', ')}</p>
                  </div>
                </div>
                <button onClick={openEditor} className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold">
                  {currentDesc ? 'Editar Descritivo & Trilha' : 'Estruturar Cargo'}
                </button>
              </div>

              {!currentDesc ? (
                <div className="p-8 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center">
                  <Layers className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-700">Cargo sem descritivo estruturado</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Clique em “Estruturar Cargo” para definir missão, competências, faixas salariais e níveis de carreira.</p>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-400 block">Missão</span><p className="text-slate-800 mt-0.5">{currentDesc.mission || '—'}</p></div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-400 block">Perfil DISC (referência)</span><p className="text-slate-800 mt-0.5">{currentDesc.desiredDiscProfile || 'Não especificado'}</p></div>
                  </div>
                  {currentDesc.responsibilities.length > 0 && (
                    <div>
                      <p className="font-extrabold text-slate-800 mb-1">Responsabilidades</p>
                      <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
                        {currentDesc.responsibilities.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className="font-extrabold text-slate-800 mb-2">Trilha de Evolução (Plano de Carreira)</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[...currentDesc.levels].sort((a, b) => a.order - b.order).map((lv, idx, arr) => (
                        <div key={lv.id} className="p-3 rounded-xl border border-indigo-100 bg-indigo-50/40 relative">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-indigo-900">{lv.name}</span>
                            {idx < arr.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-indigo-400" />}
                          </div>
                          {canViewMoney ? (
                            <p className="text-[11px] font-bold text-slate-700 tabular-nums mt-1">
                              R$ {lv.minSalary.toLocaleString('pt-BR')} – {lv.maxSalary.toLocaleString('pt-BR')}
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-1"><Lock className="w-3 h-3" /> Faixa restrita</p>
                          )}
                          <p className="text-[10px] text-slate-500 mt-0.5">Exp. mín.: {lv.minMonthsExperience} mês(es)</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Salary History */}
      {canViewMoney && salaryHistory.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <h4 className="text-xs font-extrabold text-slate-900">Histórico Geral de Reajustes e Promoções</h4>
          {salaryHistory.slice(0, 12).map((sh) => (
            <div key={sh.id} className="flex flex-col sm:flex-row sm:items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0">
              <span><strong>{sh.colaboradorNome}</strong> · {sh.effectiveDate} · {sh.reason} {sh.notes ? `— ${sh.notes}` : ''}</span>
              <span className="font-bold text-emerald-700 tabular-nums">R$ {sh.previousSalary.toLocaleString('pt-BR')} → R$ {sh.newSalary.toLocaleString('pt-BR')} (aprov. {sh.approvedBy})</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
