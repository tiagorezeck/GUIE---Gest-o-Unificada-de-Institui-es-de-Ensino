import React, { useMemo, useState } from 'react';
import { Calendar, Plus, CheckCircle2, Trash2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type {
  Colaborador,
  RhColaboradorProfile,
  RhVacationRecord,
  VacationStatus,
} from '../../../types';
import { getDaysUntil, mapRhDepartment } from '../../../utils/rhEngine';
import { RhAvatar } from './RhAvatar';

interface RhVacationsTabProps {
  colaboradores: Colaborador[];
  profiles: RhColaboradorProfile[];
  vacations: RhVacationRecord[];
  currentUserName: string;
  onAddVacation: (data: Omit<RhVacationRecord, 'id' | 'createdAt'>) => void;
  onUpdateVacation: (id: string, updates: Partial<RhVacationRecord>) => void;
  onDeleteVacation: (id: string) => void;
  onOpenDossier: (colab: Colaborador) => void;
}

const STATUS_LABELS: Record<VacationStatus, { label: string; cls: string }> = {
  programada: { label: 'Programada', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  aprovada: { label: 'Aprovada', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  em_gozo: { label: 'Em gozo', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  concluida: { label: 'Concluída', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  cancelada: { label: 'Cancelada', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const RhVacationsTab: React.FC<RhVacationsTabProps> = ({
  colaboradores,
  profiles,
  vacations,
  currentUserName,
  onAddVacation,
  onUpdateVacation,
  onDeleteVacation,
  onOpenDossier,
}) => {
  const activeColabs = useMemo(
    () => colaboradores.filter((c) => c.status !== 'Desligado'),
    [colaboradores]
  );

  const [showForm, setShowForm] = useState(false);
  const [colabId, setColabId] = useState('');
  const [acqStart, setAcqStart] = useState('');
  const [acqEnd, setAcqEnd] = useState('');
  const [concLimit, setConcLimit] = useState('');
  const [daysEntitled, setDaysEntitled] = useState('30');
  const [daysUsed, setDaysUsed] = useState('0');
  const [schedStart, setSchedStart] = useState('');
  const [schedEnd, setSchedEnd] = useState('');
  const [notes, setNotes] = useState('');

  const profileMap = useMemo(
    () => new Map(profiles.map((p) => [p.colaboradorId, p])),
    [profiles]
  );

  const obligations = useMemo(() => {
    const items: Array<{ colab: Colaborador; type: string; date: string; days: number; detail: string }> = [];
    activeColabs.forEach((c) => {
      const p = profileMap.get(c.id);
      if (p?.probationEndDate) {
        const d = getDaysUntil(p.probationEndDate);
        if (d !== null && d <= 45) {
          items.push({ colab: c, type: 'Período de Experiência', date: p.probationEndDate, days: d, detail: 'Decidir efetivação e registrar feedback.' });
        }
      }
      if (p?.asoExpiryDate) {
        const d = getDaysUntil(p.asoExpiryDate);
        if (d !== null && d <= 60) {
          items.push({ colab: c, type: 'Exame Ocupacional (ASO)', date: p.asoExpiryDate, days: d, detail: `Status atual: ${p.asoResult || 'Pendente'}` });
        }
      }
      if (p?.contractExpiryDate) {
        const d = getDaysUntil(p.contractExpiryDate);
        if (d !== null && d <= 60) {
          items.push({ colab: c, type: 'Vencimento Contratual', date: p.contractExpiryDate, days: d, detail: `Modelo: ${c.contractType}` });
        }
      }
    });
    return items.sort((a, b) => a.days - b.days);
  }, [activeColabs, profileMap]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const colab = activeColabs.find((c) => c.id === colabId);
    if (!colab || !acqStart || !acqEnd || !concLimit) {
      toast.error('Selecione o colaborador e preencha os períodos aquisitivo e concessivo.');
      return;
    }
    onAddVacation({
      colaboradorId: colab.id,
      colaboradorNome: colab.name,
      acquisitionStart: acqStart,
      acquisitionEnd: acqEnd,
      concessionLimit: concLimit,
      daysEntitled: Number(daysEntitled || 30),
      daysUsed: Number(daysUsed || 0),
      scheduledStart: schedStart || undefined,
      scheduledEnd: schedEnd || undefined,
      status: 'programada',
      notes: notes.trim() || undefined,
    });
    setShowForm(false);
    setColabId('');
    setNotes('');
    toast.success('Programação de férias registrada!');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Férias, Experiência e Obrigações Administrativas</h3>
          <p className="text-xs text-slate-500">
            Controle gerencial de períodos aquisitivos, concessivos, ASO e vencimentos contratuais. Não substitui folha oficial nem obrigações de eSocial.
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Programar Férias
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Colaborador *</label>
              <select value={colabId} onChange={(e) => setColabId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="">Selecione...</option>
                {activeColabs.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({mapRhDepartment(c.department)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Início Aquisitivo *</label>
              <input type="date" value={acqStart} onChange={(e) => setAcqStart(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Fim Aquisitivo *</label>
              <input type="date" value={acqEnd} onChange={(e) => setAcqEnd(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Limite Concessivo *</label>
              <input type="date" value={concLimit} onChange={(e) => setConcLimit(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Dias Adquiridos</label>
              <input type="number" min={0} max={60} value={daysEntitled} onChange={(e) => setDaysEntitled(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Dias Utilizados</label>
              <input type="number" min={0} max={60} value={daysUsed} onChange={(e) => setDaysUsed(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Saída Programada</label>
              <input type="date" value={schedStart} onChange={(e) => setSchedStart(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-600 block mb-1">Retorno Programado</label>
              <input type="date" value={schedEnd} onChange={(e) => setSchedEnd(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações (abono, fracionamento...)" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Salvar Férias</button>
          </div>
        </form>
      )}

      {/* Vacation Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-indigo-600" />
          <h4 className="text-xs font-extrabold text-slate-900">Controle de Férias ({vacations.length})</h4>
        </div>
        {vacations.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">Nenhuma programação de férias cadastrada ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="text-left px-4 py-2.5 font-bold">Colaborador</th>
                  <th className="text-left px-4 py-2.5 font-bold">Aquisitivo</th>
                  <th className="text-left px-4 py-2.5 font-bold">Limite Concessivo</th>
                  <th className="text-left px-4 py-2.5 font-bold">Saldo</th>
                  <th className="text-left px-4 py-2.5 font-bold">Período Programado</th>
                  <th className="text-left px-4 py-2.5 font-bold">Status</th>
                  <th className="text-right px-4 py-2.5 font-bold">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vacations.map((v) => {
                  const colab = colaboradores.find((c) => c.id === v.colaboradorId);
                  const saldo = Math.max(0, v.daysEntitled - v.daysUsed);
                  const daysLeft = getDaysUntil(v.concessionLimit);
                  const st = STATUS_LABELS[v.status];
                  return (
                    <tr key={v.id}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <RhAvatar name={v.colaboradorNome} avatar={colab?.avatar} size="xs" />
                          <span className="font-bold text-slate-900">{v.colaboradorNome}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">{v.acquisitionStart} → {v.acquisitionEnd}</td>
                      <td className="px-4 py-2.5 tabular-nums">
                        <span className={daysLeft !== null && daysLeft <= 30 && v.status !== 'concluida' ? 'font-bold text-rose-700' : 'text-slate-700'}>
                          {v.concessionLimit}
                        </span>
                        {daysLeft !== null && v.status !== 'concluida' && (
                          <span className="block text-[10px] text-slate-400">
                            {daysLeft < 0 ? `Vencido há ${Math.abs(daysLeft)}d` : `Faltam ${daysLeft}d`}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-black tabular-nums text-slate-900">{saldo}d <span className="text-[10px] font-normal text-slate-400">({v.daysUsed}/{v.daysEntitled})</span></td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                        {v.scheduledStart ? `${v.scheduledStart} → ${v.scheduledEnd || '?'}` : 'A definir'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {v.status === 'programada' && (
                            <button
                              onClick={() => {
                                onUpdateVacation(v.id, { status: 'aprovada', approvedBy: currentUserName, approvedAt: new Date().toISOString() });
                                toast.success('Férias aprovadas!');
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Aprovar
                            </button>
                          )}
                          {v.status === 'aprovada' && (
                            <button
                              onClick={() => onUpdateVacation(v.id, { status: 'concluida', daysUsed: v.daysEntitled })}
                              className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold"
                            >
                              Concluir
                            </button>
                          )}
                          <button
                            onClick={() => onDeleteVacation(v.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Remover"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upcoming Obligations */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <h4 className="text-xs font-extrabold text-slate-900">Vencimentos Próximos: Experiência, ASO e Contratos</h4>
        </div>
        {obligations.length === 0 ? (
          <div className="p-5 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center">
            <ShieldCheck className="w-6 h-6 text-emerald-500 mx-auto mb-1" />
            <p className="text-xs text-slate-600">Nenhum vencimento de experiência, ASO ou contrato nos próximos 60 dias.</p>
            <p className="text-[11px] text-slate-400 mt-0.5">Preencha as datas na Ficha Individual de cada colaborador.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {obligations.map((ob, i) => (
              <div key={i} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <RhAvatar name={ob.colab.name} avatar={ob.colab.avatar} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{ob.type} · {ob.colab.name}</p>
                    <p className="text-[11px] text-slate-600 truncate">
                      {ob.date} ({ob.days < 0 ? `Vencido há ${Math.abs(ob.days)}d` : `em ${ob.days}d`}) · {ob.detail}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onOpenDossier(ob.colab)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0"
                >
                  Abrir Ficha
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
