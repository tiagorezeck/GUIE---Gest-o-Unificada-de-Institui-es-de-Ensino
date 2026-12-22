import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
  Legend,
} from 'recharts';
import {
  X,
  User,
  Clock,
  TrendingUp,
  Award,
  Sparkles,
  Briefcase,
  FileText,
  Lock,
  ExternalLink,
  Save,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import type {
  Colaborador,
  DiscFactor,
  EmployeeDocumentRecord,
  OcorrenciaRH,
  PontoOccurrenceRecord,
  PontoRecord,
  RhAccessAuditEntry,
  RhCargoDescriptor,
  RhColaboradorProductivity,
  RhColaboradorProfile,
  RhCompetencyItem,
  RhEvaluationRecord,
  RhPdiItem,
  RhSalaryHistoryEntry,
} from '../../../types';
import {
  DISC_FACTOR_LABELS,
  canViewSensitiveRhData,
  computeEvaluationDossier,
  mapRhDepartment,
} from '../../../utils/rhEngine';
import { RhAvatar } from './RhAvatar';

interface RhEmployeeDossierModalProps {
  colaborador: Colaborador;
  profile?: RhColaboradorProfile;
  allColaboradores: Colaborador[];
  period: string;
  productivity?: RhColaboradorProductivity;
  pontos: PontoRecord[];
  pontoOccurrences: PontoOccurrenceRecord[];
  ocorrenciasRH: OcorrenciaRH[];
  evaluations: RhEvaluationRecord[];
  competencies: RhCompetencyItem[];
  pdis: RhPdiItem[];
  descriptors: RhCargoDescriptor[];
  salaryHistory: RhSalaryHistoryEntry[];
  documents: EmployeeDocumentRecord[];
  surveyScore10?: number | null;
  currentUserRole: string;
  onClose: () => void;
  onSaveProfile: (
    colaboradorId: string,
    updates: Partial<Omit<RhColaboradorProfile, 'id' | 'colaboradorId' | 'updatedAt'>>
  ) => void;
  onLogAccess: (
    action: RhAccessAuditEntry['action'],
    targetId?: string,
    targetName?: string,
    details?: string
  ) => void;
  onAddPdi?: (item: Omit<RhPdiItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateColaborador?: (colaboradorId: string, updates: Partial<Colaborador>) => void;
  currentUserName: string;
}

type DossierTab =
  | 'dados'
  | 'frequencia'
  | 'produtividade'
  | 'desempenho'
  | 'desenvolvimento'
  | 'carreira'
  | 'documentos';

export const RhEmployeeDossierModal: React.FC<RhEmployeeDossierModalProps> = ({
  colaborador,
  profile,
  allColaboradores,
  period,
  productivity,
  pontos,
  pontoOccurrences,
  ocorrenciasRH,
  evaluations,
  competencies,
  pdis,
  descriptors,
  salaryHistory,
  documents,
  surveyScore10,
  currentUserRole,
  onClose,
  onSaveProfile,
  onLogAccess,
  onAddPdi,
  onUpdateColaborador,
  currentUserName,
}) => {
  const [tab, setTab] = useState<DossierTab>('dados');
  const canViewSensitive = canViewSensitiveRhData(currentUserRole);

  // Editable complementary fields (never duplicates Colaborador)
  const [managerId, setManagerId] = useState(profile?.managerColaboradorId || '');
  const [gender, setGender] = useState<'Masculino' | 'Feminino' | 'Outro' | 'Não informado' | ''>(
    colaborador.gender || profile?.gender || ''
  );
  const [education, setEducation] = useState(profile?.education || '');
  const [emergencyName, setEmergencyName] = useState(profile?.emergencyContactName || '');
  const [emergencyPhone, setEmergencyPhone] = useState(profile?.emergencyContactPhone || '');
  const [probationEnd, setProbationEnd] = useState(profile?.probationEndDate || '');
  const [contractExpiry, setContractExpiry] = useState(profile?.contractExpiryDate || '');
  const [asoLast, setAsoLast] = useState(profile?.asoLastDate || '');
  const [asoExpiry, setAsoExpiry] = useState(profile?.asoExpiryDate || '');
  const [asoResult, setAsoResult] = useState<'Apto' | 'Apto com restrições' | 'Pendente'>(
    profile?.asoResult || 'Pendente'
  );
  const [benefitsSummary, setBenefitsSummary] = useState(profile?.benefitsSummary || '');
  const [careerLevel, setCareerLevel] = useState(profile?.careerLevel || '');
  const [professionalGoals, setProfessionalGoals] = useState(profile?.professionalGoals || '');

  // External DISC profile registration (NO DISC test!)
  const [discPrimary, setDiscPrimary] = useState<DiscFactor | ''>(profile?.discProfile?.primary || '');
  const [discSecondary, setDiscSecondary] = useState<DiscFactor | ''>(profile?.discProfile?.secondary || '');
  const [discLabel, setDiscLabel] = useState(profile?.discProfile?.label || '');
  const [discD, setDiscD] = useState<string>(profile?.discProfile?.scores?.D?.toString() || '');
  const [discI, setDiscI] = useState<string>(profile?.discProfile?.scores?.I?.toString() || '');
  const [discS, setDiscS] = useState<string>(profile?.discProfile?.scores?.S?.toString() || '');
  const [discC, setDiscC] = useState<string>(profile?.discProfile?.scores?.C?.toString() || '');
  const [discSystem, setDiscSystem] = useState(profile?.discProfile?.externalSystem || '');
  const [discUrl, setDiscUrl] = useState(profile?.discProfile?.externalReportUrl || '');
  const [discDate, setDiscDate] = useState(profile?.discProfile?.assessedAt || '');
  const [discNotes, setDiscNotes] = useState(profile?.discProfile?.notes || '');

  useEffect(() => {
    if (tab === 'carreira' && canViewSensitive) {
      onLogAccess('visualizacao_salario', colaborador.id, colaborador.name, 'Acesso à aba Remuneração e Carreira');
    } else if (tab === 'documentos' && canViewSensitive) {
      onLogAccess('visualizacao_saude', colaborador.id, colaborador.name, 'Acesso à aba Documentos e Histórico');
    } else if (tab === 'desempenho') {
      onLogAccess('visualizacao_avaliacao', colaborador.id, colaborador.name, 'Acesso ao Dossiê 360°');
    }
  }, [tab, canViewSensitive, colaborador.id, colaborador.name, onLogAccess]);

  const dossier = useMemo(
    () =>
      computeEvaluationDossier({
        colaboradorId: colaborador.id,
        evaluations,
        competencies,
      }),
    [colaborador.id, evaluations, competencies]
  );

  const monthPontos = useMemo(
    () =>
      pontos
        .filter((p) => p.colaboradorId === colaborador.id && (p.date || '').slice(0, 7) === period)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [pontos, colaborador.id, period]
  );

  const colabPontoOcc = useMemo(
    () => pontoOccurrences.filter((o) => o.colaboradorId === colaborador.id && (o.date || '').slice(0, 7) === period),
    [pontoOccurrences, colaborador.id, period]
  );

  const colabRhOcc = useMemo(
    () => ocorrenciasRH.filter((o) => o.colaboradorId === colaborador.id),
    [ocorrenciasRH, colaborador.id]
  );

  const colabPdis = useMemo(
    () => pdis.filter((p) => p.colaboradorId === colaborador.id),
    [pdis, colaborador.id]
  );

  const colabDocs = useMemo(
    () => documents.filter((d) => d.colaboradorId === colaborador.id),
    [documents, colaborador.id]
  );

  const colabSalaryHist = useMemo(
    () =>
      salaryHistory
        .filter((s) => s.colaboradorId === colaborador.id)
        .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate)),
    [salaryHistory, colaborador.id]
  );

  const matchingDescriptor = useMemo(
    () =>
      descriptors.find(
        (d) =>
          d.title.toLowerCase() === (colaborador.jobTitle || '').toLowerCase() ||
          mapRhDepartment(d.department) === mapRhDepartment(colaborador.department)
      ),
    [descriptors, colaborador.jobTitle, colaborador.department]
  );

  const nextLevel = useMemo(() => {
    if (!matchingDescriptor?.levels?.length) return null;
    const sorted = [...matchingDescriptor.levels].sort((a, b) => a.order - b.order);
    const currIdx = sorted.findIndex(
      (l) => l.name.toLowerCase() === (careerLevel || '').toLowerCase()
    );
    if (currIdx === -1) return sorted[0];
    return sorted[currIdx + 1] || null;
  }, [matchingDescriptor, careerLevel]);

  const handleSaveDataTab = () => {
    const mgr = allColaboradores.find((c) => c.id === managerId);
    onSaveProfile(colaborador.id, {
      managerColaboradorId: managerId || undefined,
      managerName: mgr?.name || undefined,
      gender: gender || undefined,
      education: education.trim() || undefined,
      emergencyContactName: emergencyName.trim() || undefined,
      emergencyContactPhone: emergencyPhone.trim() || undefined,
      probationEndDate: probationEnd || undefined,
      contractExpiryDate: contractExpiry || undefined,
      asoLastDate: asoLast || undefined,
      asoExpiryDate: asoExpiry || undefined,
      asoResult,
      benefitsSummary: benefitsSummary.trim() || undefined,
      careerLevel: careerLevel.trim() || undefined,
    });
    if (onUpdateColaborador && (gender || undefined) !== colaborador.gender) {
      onUpdateColaborador(colaborador.id, { gender: gender || undefined });
    }
    onLogAccess('alteracao_perfil', colaborador.id, colaborador.name, 'Atualização de dados complementares');
    toast.success('Dados complementares salvos!');
  };

  const handleSaveDevelopmentTab = () => {
    onSaveProfile(colaborador.id, {
      professionalGoals: professionalGoals.trim() || undefined,
      discProfile: discPrimary
        ? {
            primary: discPrimary,
            secondary: discSecondary || undefined,
            label: discLabel.trim() || undefined,
            scores: {
              ...(discD ? { D: Number(discD) } : {}),
              ...(discI ? { I: Number(discI) } : {}),
              ...(discS ? { S: Number(discS) } : {}),
              ...(discC ? { C: Number(discC) } : {}),
            },
            externalSystem: discSystem.trim() || undefined,
            externalReportUrl: discUrl.trim() || undefined,
            assessedAt: discDate || undefined,
            notes: discNotes.trim() || undefined,
            updatedAt: new Date().toISOString(),
          }
        : undefined,
    });
    onLogAccess('alteracao_perfil', colaborador.id, colaborador.name, 'Atualização de perfil DISC externo e objetivos');
    toast.success('Perfil de desenvolvimento salvo!');
  };

  const tabs: Array<{ id: DossierTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dados', label: 'Dados Pessoais', icon: User },
    { id: 'frequencia', label: 'Frequência', icon: Clock },
    { id: 'produtividade', label: 'Produtividade', icon: TrendingUp },
    { id: 'desempenho', label: 'Avaliação 360°', icon: Award },
    { id: 'desenvolvimento', label: 'Desenvolvimento', icon: Sparkles },
    { id: 'carreira', label: 'Remuneração & Carreira', icon: Briefcase },
    { id: 'documentos', label: 'Docs & Histórico', icon: FileText },
  ];

  const totalWorkedMin = monthPontos.reduce((s, p) => s + Number(p.workedMinutes ?? p.durationMinutes ?? 0), 0);
  const totalExpectedMin = monthPontos.reduce((s, p) => s + Number(p.expectedWorkloadMinutes || 0), 0);
  const totalOvertimeMin = monthPontos.reduce((s, p) => s + Number(p.overtimeMinutes || 0), 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50">
          <div className="flex items-center gap-4 min-w-0">
            <RhAvatar name={colaborador.name} avatar={colaborador.avatar} size="xl" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-black text-slate-900 truncate">{colaborador.name}</h2>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    colaborador.status === 'Ativo'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : colaborador.status === 'Férias'
                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {colaborador.status}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-600 mt-0.5">
                {colaborador.jobTitle} · {mapRhDepartment(colaborador.department)} · {colaborador.contractType}
              </p>
              <div className="flex items-center gap-4 mt-2 text-xs tabular-nums">
                <span className="text-slate-600">
                  Produtividade: <strong className="text-indigo-700">{productivity?.overallScore10 ?? 0}/10</strong>
                </span>
                <span className="text-slate-600">
                  Avaliação 360°:{' '}
                  <strong className="text-teal-700">
                    {dossier.overall10 !== null ? `${dossier.overall10}/10` : '—'}
                  </strong>
                </span>
                {surveyScore10 !== undefined && surveyScore10 !== null && (
                  <span className="text-slate-600">
                    Pesquisas: <strong className="text-violet-700">{surveyScore10.toFixed(1)}/10</strong>
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-500 self-end sm:self-start"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 7 Tabs */}
        <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center gap-1.5 overflow-x-auto subtle-scrollbar">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50/40">
          {/* TAB 1: Dados Pessoais e Funcionais */}
          {tab === 'dados' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div><span className="text-slate-400 block">E-mail</span><strong className="text-slate-800">{colaborador.email || '—'}</strong></div>
                <div><span className="text-slate-400 block">Telefone</span><strong className="text-slate-800">{colaborador.phone || '—'}</strong></div>
                <div><span className="text-slate-400 block">CPF / RG</span><strong className="text-slate-800">{colaborador.cpf || '—'} {colaborador.rg ? `/ ${colaborador.rg}` : ''}</strong></div>
                <div><span className="text-slate-400 block">Data de Nascimento</span><strong className="text-slate-800">{colaborador.birthDate || '—'}</strong></div>
                <div><span className="text-slate-400 block">Sexo</span><strong className="text-slate-800">{colaborador.gender || profile?.gender || '—'}</strong></div>
                <div><span className="text-slate-400 block">Admissão</span><strong className="text-slate-800">{colaborador.hireDate || '—'}</strong></div>
                <div><span className="text-slate-400 block">Carga Horária Semanal</span><strong className="text-slate-800">{colaborador.weeklyHours ? `${colaborador.weeklyHours}h` : '—'}</strong></div>
                <div>
                  <span className="text-slate-400 block">Salário Atual</span>
                  {canViewSensitive ? (
                    <strong className="text-slate-900 tabular-nums">
                      {colaborador.baseSalary
                        ? `R$ ${colaborador.baseSalary.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        : colaborador.hourlyRate
                        ? `R$ ${colaborador.hourlyRate.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/h`
                        : '—'}
                    </strong>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                      <Lock className="w-3 h-3" /> Restrito (LGPD)
                    </span>
                  )}
                </div>
                <div><span className="text-slate-400 block">Banco de Horas</span><strong className="text-slate-800 tabular-nums">{colaborador.hourBankMinutes ?? 0} min</strong></div>
                <div><span className="text-slate-400 block">Unidade</span><strong className="text-slate-800">{colaborador.unitName || 'Principal'}</strong></div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <span className="text-slate-400 block">Endereço</span>
                  <strong className="text-slate-800">
                    {colaborador.address && (colaborador.address.street || colaborador.address.zip || colaborador.address.city)
                      ? [
                          colaborador.address.street
                            ? `${colaborador.address.street}${colaborador.address.number ? `, ${colaborador.address.number}` : ''}`
                            : '',
                          colaborador.address.complement || '',
                          colaborador.address.neighborhood || '',
                          colaborador.address.city
                            ? `${colaborador.address.city}${colaborador.address.state ? `/${colaborador.address.state}` : ''}`
                            : '',
                          colaborador.address.zip ? `CEP ${colaborador.address.zip}` : '',
                        ]
                          .filter(Boolean)
                          .join(' — ')
                      : '—'}
                  </strong>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
                <h3 className="text-sm font-extrabold text-slate-900">Dados Complementares de RH</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Gestor Imediato</label>
                    <select
                      value={managerId}
                      onChange={(e) => setManagerId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Sem gestor vinculado</option>
                      {allColaboradores
                        .filter((c) => c.id !== colaborador.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Sexo (Demográfico RH)</label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">Não informado</option>
                      <option value="Feminino">Feminino</option>
                      <option value="Masculino">Masculino</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Formação</label>
                    <input value={education} onChange={(e) => setEducation(e.target.value)} placeholder="Ex.: Pedagogia" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Nível de Carreira</label>
                    <input value={careerLevel} onChange={(e) => setCareerLevel(e.target.value)} placeholder="Ex.: Pleno, Sênior" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Término Período de Experiência</label>
                    <input type="date" value={probationEnd} onChange={(e) => setProbationEnd(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Vencimento Contratual</label>
                    <input type="date" value={contractExpiry} onChange={(e) => setContractExpiry(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Benefícios</label>
                    <input value={benefitsSummary} onChange={(e) => setBenefitsSummary(e.target.value)} placeholder="Ex.: VT, VR, Plano" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Contato de Emergência</label>
                    <input value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} placeholder="Nome" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Telefone de Emergência</label>
                    <input value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} placeholder="(00) 00000-0000" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  {canViewSensitive && (
                    <>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Último ASO</label>
                        <input type="date" value={asoLast} onChange={(e) => setAsoLast(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Vencimento ASO</label>
                        <input type="date" value={asoExpiry} onChange={(e) => setAsoExpiry(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Situação ASO</label>
                        <select value={asoResult} onChange={(e) => setAsoResult(e.target.value as any)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                          <option value="Pendente">Pendente</option>
                          <option value="Apto">Apto</option>
                          <option value="Apto com restrições">Apto com restrições</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={handleSaveDataTab}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Salvar Complementos
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Frequência e Jornada */}
          {tab === 'frequencia' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-slate-500 font-bold uppercase">Horas Realizadas</p>
                  <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">{(totalWorkedMin / 60).toFixed(1)}h</p>
                  <p className="text-[10px] text-slate-400">Previsto: {(totalExpectedMin / 60).toFixed(1)}h</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-slate-500 font-bold uppercase">Horas Extras</p>
                  <p className="text-xl font-black text-indigo-700 tabular-nums mt-0.5">{(totalOvertimeMin / 60).toFixed(1)}h</p>
                  <p className="text-[10px] text-slate-400">Banco: {colaborador.hourBankMinutes ?? 0} min</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-slate-500 font-bold uppercase">Atrasos</p>
                  <p className="text-xl font-black text-amber-700 tabular-nums mt-0.5">{productivity?.lateCount ?? 0}</p>
                  <p className="text-[10px] text-slate-400">Saídas antec.: {productivity?.earlyExits ?? 0}</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-slate-500 font-bold uppercase">Faltas</p>
                  <p className="text-xl font-black text-rose-700 tabular-nums mt-0.5">{productivity?.unjustifiedAbsences ?? 0}</p>
                  <p className="text-[10px] text-slate-400">Justif./Atest.: {productivity?.justifiedAbsences ?? 0}</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-900">Registros de Ponto ({period})</h4>
                  <span className="text-[11px] text-slate-500">{monthPontos.length} marcação(ões)</span>
                </div>
                {monthPontos.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">Nenhum registro de ponto neste mês.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="text-left px-4 py-2 font-bold">Data</th>
                          <th className="text-left px-4 py-2 font-bold">Entrada</th>
                          <th className="text-left px-4 py-2 font-bold">Saída</th>
                          <th className="text-left px-4 py-2 font-bold">Trabalhado</th>
                          <th className="text-left px-4 py-2 font-bold">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {monthPontos.slice(0, 31).map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2 font-semibold text-slate-800">{p.date}</td>
                            <td className="px-4 py-2 tabular-nums">{p.startTime}</td>
                            <td className="px-4 py-2 tabular-nums">{p.realEndTime || 'Em aberto'}</td>
                            <td className="px-4 py-2 tabular-nums">{p.workedMinutes ?? p.durationMinutes} min</td>
                            <td className="px-4 py-2 text-slate-600">{p.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {(colabPontoOcc.length > 0 || colabRhOcc.length > 0) && (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-900">Justificativas, Atestados e Ocorrências</h4>
                  {colabRhOcc.map((o) => (
                    <div key={o.id} className="text-xs flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                      <span><strong>{o.date}</strong> · {o.type} — {o.description}</span>
                      <span className="text-[11px] font-bold text-slate-500">{o.isAbonado ? 'Abonado' : o.status}</span>
                    </div>
                  ))}
                  {colabPontoOcc.map((o) => (
                    <div key={o.id} className="text-xs flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                      <span><strong>{o.date}</strong> · {o.type} — {o.description}</span>
                      <span className="text-[11px] font-bold text-slate-500">{o.isAbonada ? 'Abonada' : o.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Produtividade */}
          {tab === 'produtividade' && (
            <div className="space-y-4">
              {!productivity ? (
                <p className="text-xs text-slate-500">Sem dados de produtividade calculados neste período.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Índice GUIE</p>
                      <p className="text-2xl font-black text-indigo-700 tabular-nums">{productivity.overallScore10}/10</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Tarefas Concluídas</p>
                      <p className="text-2xl font-black text-slate-900 tabular-nums">{productivity.tasksCompleted}</p>
                      <p className="text-[10px] text-slate-400">Atrasadas: {productivity.tasksOverdue} · Urgentes: {productivity.tasksUrgent}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Tempo Previsto × Real</p>
                      <p className="text-lg font-black text-slate-900 tabular-nums">
                        {Math.round(productivity.tasksPlannedMinutes / 60)}h × {Math.round(productivity.tasksRealMinutes / 60)}h
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Resultados Comerciais</p>
                      <p className="text-lg font-black text-emerald-700 tabular-nums">
                        R$ {productivity.salesValue.toLocaleString('pt-BR')}
                      </p>
                      <p className="text-[10px] text-slate-400">{productivity.salesCount} matrícula(s)</p>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-900">Transparência do Cálculo por Dimensão</h4>
                    {productivity.dimensions.map((d) => (
                      <div key={d.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800">
                            {d.label} <span className="text-slate-400 font-normal">(peso base {d.weight}% → efetivo {d.effectiveWeight}%)</span>
                          </span>
                          <span className="font-black tabular-nums text-slate-900">
                            {d.score10 !== null ? `${d.score10}/10` : 'N/A'}
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${d.applicable ? 'bg-indigo-600' : 'bg-slate-300'}`}
                            style={{ width: `${d.score10 !== null ? d.score10 * 10 : 0}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500">{d.details}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4: Avaliação de Desempenho 360° */}
          {tab === 'desempenho' && (
            <div className="space-y-4">
              {dossier.count === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center">
                  <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700">Sem avaliações 360° registradas</p>
                  <p className="text-xs text-slate-500 mt-1">Crie ou responda um ciclo em Avaliação de Desempenho.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Geral (1–5)</p><p className="text-xl font-black text-indigo-700 tabular-nums">{dossier.overall5?.toFixed(1) ?? '—'}</p></div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Técnica</p><p className="text-xl font-black text-slate-900 tabular-nums">{dossier.technical5?.toFixed(1) ?? '—'}</p></div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Comportamental</p><p className="text-xl font-black text-slate-900 tabular-nums">{dossier.behavioral5?.toFixed(1) ?? '—'}</p></div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Autoavaliação</p><p className="text-xl font-black text-amber-700 tabular-nums">{dossier.self5?.toFixed(1) ?? '—'}</p></div>
                    <div className="bg-white border border-slate-200 rounded-xl p-3"><p className="text-[10px] font-bold text-slate-400 uppercase">Externa</p><p className="text-xl font-black text-emerald-700 tabular-nums">{dossier.external5?.toFixed(1) ?? '—'}</p></div>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-white border border-slate-200 rounded-2xl p-4">
                      <h4 className="text-xs font-extrabold text-slate-900 mb-2">Radar de Competências (Autoavaliação × Externa)</h4>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart data={dossier.radarData}>
                            <PolarGrid stroke="#e2e8f0" />
                            <PolarAngleAxis dataKey="competency" tick={{ fontSize: 10, fill: '#334155' }} />
                            <PolarRadiusAxis domain={[0, 5]} tick={{ fontSize: 9, fill: '#64748b' }} />
                            <Radar name="Percepção Externa" dataKey="external" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.3} />
                            <Radar name="Autoavaliação" dataKey="self" stroke="#d97706" fill="#f59e0b" fillOpacity={0.18} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Tooltip />
                          </RadarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <h4 className="text-xs font-extrabold text-emerald-700 mb-2">Pontos Fortes</h4>
                        {dossier.strengths.map((s) => (
                          <div key={s.name} className="flex justify-between text-xs py-1">
                            <span className="text-slate-700 font-semibold">{s.name}</span>
                            <span className="font-black text-emerald-700 tabular-nums">{s.score.toFixed(1)}/5</span>
                          </div>
                        ))}
                      </div>
                      <div className="bg-white border border-slate-200 rounded-2xl p-4">
                        <h4 className="text-xs font-extrabold text-amber-700 mb-2">Pontos de Melhoria</h4>
                        {dossier.improvements.length === 0 ? (
                          <p className="text-xs text-slate-400">Todas as competências avaliadas atingiram ≥ 4,0.</p>
                        ) : (
                          dossier.improvements.map((s) => (
                            <div key={s.name} className="flex justify-between text-xs py-1">
                              <span className="text-slate-700 font-semibold">{s.name}</span>
                              <span className="font-black text-amber-700 tabular-nums">{s.score.toFixed(1)}/5</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 5: Desenvolvimento & Perfil DISC Externo (SEM teste DISC!) */}
          {tab === 'desenvolvimento' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">Perfil DISC (Registro Externo)</h4>
                  <p className="text-xs text-slate-500">
                    Registre aqui o resultado obtido no seu sistema externo de avaliação DISC. O GUIE não aplica teste DISC e usa o perfil apenas como apoio ao desenvolvimento.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Fator Predominante</label>
                    <select value={discPrimary} onChange={(e) => setDiscPrimary(e.target.value as DiscFactor | '')} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                      <option value="">Não informado</option>
                      {(['D', 'I', 'S', 'C'] as DiscFactor[]).map((f) => (
                        <option key={f} value={f}>{f} — {DISC_FACTOR_LABELS[f].label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Fator Secundário</label>
                    <select value={discSecondary} onChange={(e) => setDiscSecondary(e.target.value as DiscFactor | '')} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                      <option value="">Opcional</option>
                      {(['D', 'I', 'S', 'C'] as DiscFactor[]).map((f) => (
                        <option key={f} value={f}>{f} — {DISC_FACTOR_LABELS[f].label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Rótulo do Perfil</label>
                    <input value={discLabel} onChange={(e) => setDiscLabel(e.target.value)} placeholder="Ex.: DI — Influente" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Data da Avaliação Externa</label>
                    <input type="date" value={discDate} onChange={(e) => setDiscDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div><label className="text-[11px] font-bold text-rose-700 block mb-1">D (%)</label><input type="number" min={0} max={100} value={discD} onChange={(e) => setDiscD(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" /></div>
                  <div><label className="text-[11px] font-bold text-amber-700 block mb-1">I (%)</label><input type="number" min={0} max={100} value={discI} onChange={(e) => setDiscI(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" /></div>
                  <div><label className="text-[11px] font-bold text-emerald-700 block mb-1">S (%)</label><input type="number" min={0} max={100} value={discS} onChange={(e) => setDiscS(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" /></div>
                  <div><label className="text-[11px] font-bold text-indigo-700 block mb-1">C (%)</label><input type="number" min={0} max={100} value={discC} onChange={(e) => setDiscC(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" /></div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Sistema de Origem</label>
                    <input value={discSystem} onChange={(e) => setDiscSystem(e.target.value)} placeholder="Ex.: Solides, CIS Assessment, Profiler..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600 block mb-1">Link do Relatório Externo</label>
                    <div className="flex gap-1.5">
                      <input value={discUrl} onChange={(e) => setDiscUrl(e.target.value)} placeholder="https://..." className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                      {discUrl && (
                        <a href={discUrl} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 flex items-center">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Observações do Perfil</label>
                  <textarea value={discNotes} onChange={(e) => setDiscNotes(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Objetivos Profissionais</label>
                  <textarea value={professionalGoals} onChange={(e) => setProfessionalGoals(e.target.value)} rows={2} placeholder="Metas de carreira, certificações desejadas..." className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={handleSaveDevelopmentTab}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" /> Salvar Perfil e Objetivos
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-slate-900">PDIs do Colaborador ({colabPdis.length})</h4>
                  {onAddPdi && (
                    <button
                      onClick={() => {
                        onAddPdi({
                          colaboradorId: colaborador.id,
                          colaboradorNome: colaborador.name,
                          title: `Desenvolvimento ${colaborador.name}`,
                          competencyName: dossier.improvements[0]?.name || 'Desenvolvimento Contínuo',
                          origin: 'manual',
                          currentDiagnosis: 'PDI criado a partir da ficha individual.',
                          objective: 'Evoluir entregas e competências do cargo.',
                          targetMetric: 'Concluir ações previstas no prazo',
                          developmentAction: 'Acompanhamento mensal com gestor imediato.',
                          responsibleName: profile?.managerName || currentUserName,
                          dueDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
                          progressPercent: 0,
                          status: 'em_andamento',
                          evidences: [],
                          createdBy: currentUserName,
                        });
                        toast.success('PDI adicionado!');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Novo PDI
                    </button>
                  )}
                </div>
                {colabPdis.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum PDI registrado ainda.</p>
                ) : (
                  colabPdis.map((pdi) => (
                    <div key={pdi.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <strong className="text-slate-900">{pdi.title}</strong>
                        <span className="font-bold text-indigo-700 tabular-nums">{pdi.progressPercent}%</span>
                      </div>
                      <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pdi.progressPercent}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-500">Prazo: {pdi.dueDate} · Status: {pdi.status}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 6: Remuneração e Carreira */}
          {tab === 'carreira' && (
            <div className="space-y-4">
              {!canViewSensitive ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                  <Lock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800">Acesso restrito (LGPD)</p>
                  <p className="text-xs text-slate-500 mt-1">Apenas Direção/Sócio/Master podem visualizar informações salariais detalhadas.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Cargo & Nível Atual</p>
                      <p className="text-sm font-black text-slate-900 mt-1">{colaborador.jobTitle}</p>
                      <p className="text-xs text-indigo-700 font-semibold">{careerLevel || 'Nível não definido'}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Remuneração Base</p>
                      <p className="text-xl font-black text-emerald-700 tabular-nums mt-1">
                        R$ {Number(colaborador.baseSalary || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </p>
                      <p className="text-[11px] text-slate-500">{colaborador.contractType} · Pagto dia {colaborador.paymentDay || '5º dia útil'}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <p className="text-[11px] font-bold text-slate-500 uppercase">Próximo Nível</p>
                      <p className="text-sm font-black text-slate-900 mt-1">{nextLevel?.name || 'Topo / Sem trilha'}</p>
                      <p className="text-[11px] text-slate-500">
                        {nextLevel
                          ? `Faixa R$ ${nextLevel.minSalary.toLocaleString('pt-BR')} – ${nextLevel.maxSalary.toLocaleString('pt-BR')}`
                          : 'Configure em Cargos, Salários e Carreira'}
                      </p>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                    <h4 className="text-xs font-extrabold text-slate-900">Histórico Salarial e Evolução</h4>
                    {colabSalaryHist.length === 0 ? (
                      <p className="text-xs text-slate-400">Nenhum reajuste registrado no histórico.</p>
                    ) : (
                      colabSalaryHist.map((sh) => (
                        <div key={sh.id} className="flex flex-col sm:flex-row sm:items-center justify-between text-xs py-2 border-b border-slate-100 last:border-0">
                          <div>
                            <strong>{sh.effectiveDate}</strong> · {sh.reason} — {sh.notes || sh.newTitle || colaborador.jobTitle}
                          </div>
                          <div className="font-bold tabular-nums text-emerald-700">
                            R$ {sh.previousSalary.toLocaleString('pt-BR')} → R$ {sh.newSalary.toLocaleString('pt-BR')}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 7: Documentos e Histórico */}
          {tab === 'documentos' && (
            <div className="space-y-4">
              {!canViewSensitive ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
                  <Lock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-800">Documentos protegidos (LGPD)</p>
                  <p className="text-xs text-slate-500 mt-1">Solicite acesso ao gestor ou diretoria para visualizar o dossiê documental completo.</p>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-extrabold text-slate-900">Documentos Vinculados ({colabDocs.length})</h4>
                  {colabDocs.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhum documento enviado ainda. Utilize Frequência e Jornada → Holerites & Docs.</p>
                  ) : (
                    colabDocs.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between gap-2 text-xs py-2 border-b border-slate-100 last:border-0">
                        <div>
                          <strong className="text-slate-900">{doc.title}</strong>
                          <span className="text-slate-500 ml-2">{doc.category} · {doc.status}</span>
                        </div>
                        {doc.fileUrl && (
                          <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="text-indigo-600 font-bold flex items-center gap-1">
                            Abrir <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
