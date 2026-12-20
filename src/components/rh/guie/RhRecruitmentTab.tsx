import React, { useState } from 'react';
import { UserPlus, Plus, ExternalLink, CheckCircle2, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import type {
  Colaborador,
  RecruitmentStage,
  RhCandidate,
  RhJobOpening,
} from '../../../types';

interface RhRecruitmentTabProps {
  jobs: RhJobOpening[];
  candidates: RhCandidate[];
  currentUserName: string;
  onAddJob: (data: Omit<RhJobOpening, 'id' | 'openedAt'>) => void;
  onAddCandidate: (data: Omit<RhCandidate, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateCandidate: (id: string, updates: Partial<RhCandidate>) => void;
  onConvertToColaborador: (candidate: RhCandidate, job?: RhJobOpening) => Colaborador | void;
}

const STAGES: Array<{ id: RecruitmentStage; label: string }> = [
  { id: 'solicitacao', label: 'Solicitação' },
  { id: 'divulgacao', label: 'Divulgação' },
  { id: 'triagem', label: 'Triagem' },
  { id: 'entrevista', label: 'Entrevista' },
  { id: 'avaliacao', label: 'Avaliação' },
  { id: 'aprovado', label: 'Aprovado' },
  { id: 'admitido', label: 'Admitido' },
];

export const RhRecruitmentTab: React.FC<RhRecruitmentTabProps> = ({
  jobs,
  candidates,
  currentUserName,
  onAddJob,
  onAddCandidate,
  onUpdateCandidate,
  onConvertToColaborador,
}) => {
  const [showJobForm, setShowJobForm] = useState(false);
  const [showCandForm, setShowCandForm] = useState(false);

  const [jobTitle, setJobTitle] = useState('');
  const [jobDept, setJobDept] = useState('Pedagógico');
  const [jobContract, setJobContract] = useState<RhJobOpening['contractType']>('CLT');
  const [jobDesc, setJobDesc] = useState('');

  const [candJobId, setCandJobId] = useState('');
  const [candName, setCandName] = useState('');
  const [candEmail, setCandEmail] = useState('');
  const [candPhone, setCandPhone] = useState('');
  const [candResume, setCandResume] = useState('');
  const [candScore, setCandScore] = useState('');
  const [candNotes, setCandNotes] = useState('');

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobTitle.trim()) return;
    onAddJob({
      title: jobTitle.trim(),
      department: jobDept,
      contractType: jobContract,
      vacanciesCount: 1,
      description: jobDesc.trim(),
      requirements: [],
      status: 'aberta',
      requestedBy: currentUserName,
    });
    setShowJobForm(false);
    setJobTitle('');
    setJobDesc('');
    toast.success('Vaga aberta com sucesso!');
  };

  const handleCreateCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    const job = jobs.find((j) => j.id === candJobId) || jobs[0];
    if (!job || !candName.trim()) {
      toast.error('Abra uma vaga e informe o nome do candidato.');
      return;
    }
    onAddCandidate({
      jobId: job.id,
      jobTitle: job.title,
      name: candName.trim(),
      email: candEmail.trim(),
      phone: candPhone.trim(),
      resumeUrl: candResume.trim() || undefined,
      stage: 'triagem',
      competencyScores: {},
      interviews: [],
      overallScore5: candScore ? Number(candScore) : null,
      notes: candNotes.trim() || undefined,
    });
    setShowCandForm(false);
    setCandName('');
    setCandEmail('');
    setCandPhone('');
    setCandResume('');
    setCandScore('');
    setCandNotes('');
    toast.success('Candidato cadastrado no funil!');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Recrutamento e Seleção</h3>
          <p className="text-xs text-slate-500">
            Da abertura da vaga à conversão direta do candidato aprovado no cadastro único de Colaboradores (sem duplicar dados).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowJobForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4 text-indigo-600" /> Nova Vaga
          </button>
          <button
            onClick={() => setShowCandForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" /> Cadastrar Candidato
          </button>
        </div>
      </div>

      {showJobForm && (
        <form onSubmit={handleCreateJob} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Título da vaga *" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={jobDept} onChange={(e) => setJobDept(e.target.value)} placeholder="Departamento" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <select value={jobContract} onChange={(e) => setJobContract(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="CLT">CLT</option>
              <option value="PJ">PJ</option>
              <option value="Horista">Horista</option>
              <option value="Freelancer">Freelancer</option>
              <option value="Estágio">Estágio</option>
            </select>
          </div>
          <textarea value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} rows={2} placeholder="Descrição e requisitos..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowJobForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Abrir Vaga</button>
          </div>
        </form>
      )}

      {showCandForm && (
        <form onSubmit={handleCreateCandidate} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <select value={candJobId} onChange={(e) => setCandJobId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              <option value="">Selecione a vaga *</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title} ({j.department})</option>)}
            </select>
            <input value={candName} onChange={(e) => setCandName(e.target.value)} placeholder="Nome completo *" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={candEmail} onChange={(e) => setCandEmail(e.target.value)} placeholder="E-mail" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={candPhone} onChange={(e) => setCandPhone(e.target.value)} placeholder="WhatsApp / Telefone" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input value={candResume} onChange={(e) => setCandResume(e.target.value)} placeholder="Link do currículo (Drive/PDF)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="number" min={1} max={5} step="0.5" value={candScore} onChange={(e) => setCandScore(e.target.value)} placeholder="Nota inicial (1–5)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          </div>
          <textarea value={candNotes} onChange={(e) => setCandNotes(e.target.value)} rows={2} placeholder="Observações de triagem / entrevista..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCandForm(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">Salvar Candidato</button>
          </div>
        </form>
      )}

      {/* Open Jobs */}
      {jobs.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {jobs.map((j) => (
            <div key={j.id} className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex justify-between items-start">
                <h4 className="text-sm font-extrabold text-slate-900">{j.title}</h4>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">{j.status}</span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{j.department} · {j.contractType}</p>
              <p className="text-[11px] font-semibold text-indigo-700 mt-2">
                {candidates.filter((c) => c.jobId === j.id).length} candidato(s)
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Candidate Pipeline */}
      <div className="overflow-x-auto pb-2">
        <div className="flex gap-3 min-w-[980px]">
          {STAGES.map((stage) => {
            const items = candidates.filter((c) => c.stage === stage.id);
            const nextStage = STAGES[STAGES.findIndex((s) => s.id === stage.id) + 1];
            return (
              <div key={stage.id} className="flex-1 min-w-[165px] bg-slate-100/80 border border-slate-200 rounded-2xl p-2.5 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-extrabold text-slate-700">{stage.label}</span>
                  <span className="text-[10px] font-bold text-slate-500 tabular-nums">{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <p className="text-[10px] text-slate-400 text-center py-6">Vazio</p>
                ) : (
                  items.map((cand) => {
                    const job = jobs.find((j) => j.id === cand.jobId);
                    return (
                      <div key={cand.id} className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2 text-xs">
                        <div>
                          <p className="font-extrabold text-slate-900 truncate">{cand.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">{cand.jobTitle}</p>
                          {cand.overallScore5 !== null && (
                            <p className="text-[10px] font-bold text-indigo-700 tabular-nums">Nota: {cand.overallScore5}/5</p>
                          )}
                        </div>
                        {cand.resumeUrl && (
                          <a href={cand.resumeUrl} target="_blank" rel="noreferrer" className="text-[10px] text-indigo-600 font-bold inline-flex items-center gap-1">
                            Currículo <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        <div className="flex flex-col gap-1">
                          {stage.id === 'aprovado' && !cand.convertedColaboradorId && (
                            <button
                              onClick={() => {
                                const created = onConvertToColaborador(cand, job);
                                if (created) {
                                  onUpdateCandidate(cand.id, { stage: 'admitido', convertedColaboradorId: created.id });
                                  toast.success(`${cand.name} convertido(a) em colaborador(a)!`);
                                }
                              }}
                              className="w-full py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Admitir no GUIE
                            </button>
                          )}
                          {nextStage && stage.id !== 'aprovado' && stage.id !== 'admitido' && (
                            <button
                              onClick={() => onUpdateCandidate(cand.id, { stage: nextStage.id })}
                              className="w-full py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center gap-1"
                            >
                              {nextStage.label} <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
