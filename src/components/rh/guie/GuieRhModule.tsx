import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Clock,
  TrendingUp,
  Award,
  Target,
  Briefcase,
  UserPlus,
  Search,
  Lock,
  Eye,
  FileCheck2,
  Calendar,
  Settings2,
} from 'lucide-react';
import type {
  Colaborador,
  GuieRhMaturityLevel,
  GuieRhSection,
  RhCandidate,
  RhColaboradorProductivity,
  RhJobOpening,
} from '../../../types';
import { useSchoolStore } from '../../../services/store';
import {
  DEFAULT_COMPETENCIES,
  DEFAULT_RH_SETTINGS,
  MATURITY_LEVEL_META,
  computeColaboradorProductivity,
  formatMonthKey,
  generateRhSmartAlerts,
  isSectionUnlockedForLevel,
  mapRhDepartment,
} from '../../../utils/rhEngine';
import { computeSurveyScoreAggregates } from '../../../utils/surveyEngine';
import { ColaboradoresRH } from '../ColaboradoresRH';
import { RhAvatar } from './RhAvatar';
import { RhDashboardTab } from './RhDashboardTab';
import { RhEmployeeDossierModal } from './RhEmployeeDossierModal';
import { RhVacationsTab } from './RhVacationsTab';
import { RhProductivityTab } from './RhProductivityTab';
import { RhPerformance360Tab } from './RhPerformance360Tab';
import { RhPdiTab } from './RhPdiTab';
import { RhCareerTab } from './RhCareerTab';
import { RhRecruitmentTab } from './RhRecruitmentTab';

type LegacyRhTab = 'colaboradores' | 'pontos' | 'documentos' | 'fechamento' | 'ocorrencias' | 'cargos';

interface GuieRhModuleProps {
  legacyProps: React.ComponentProps<typeof ColaboradoresRH>;
  initialLegacyTab?: LegacyRhTab;
  tabSyncNonce?: number;
}

const SECTION_ITEMS: Array<{
  id: GuieRhSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'colaboradores', label: 'Colaboradores', icon: Users },
  { id: 'frequencia', label: 'Jornada', icon: Clock },
  { id: 'produtividade', label: 'Produtividade', icon: TrendingUp },
  { id: 'desempenho', label: 'Aval. Desempenho', icon: Award },
  { id: 'pdi', label: 'T&D', icon: Target },
  { id: 'cargos', label: 'C&S', icon: Briefcase },
  { id: 'recrutamento', label: 'R&S', icon: UserPlus },
];

export const GuieRhModule: React.FC<GuieRhModuleProps> = ({
  legacyProps,
  initialLegacyTab = 'colaboradores',
  tabSyncNonce = 0,
}) => {
  const store = useSchoolStore();
  const [section, setSection] = useState<GuieRhSection>('dashboard');
  const [period, setPeriod] = useState<string>(() => formatMonthKey(new Date()));
  const [departmentFilter, setDepartmentFilter] = useState<string>('todos');
  const [colabSearch, setColabSearch] = useState<string>('');
  const [colabViewMode, setColabViewMode] = useState<'fichas' | 'cadastro'>('fichas');
  const [freqSubTab, setFreqSubTab] = useState<'ferias' | 'pontos' | 'ocorrencias' | 'fechamento' | 'documentos'>('pontos');
  const [showLegacyCargos, setShowLegacyCargos] = useState(false);
  const [dossierColab, setDossierColab] = useState<Colaborador | null>(null);
  const [showLevelPicker, setShowLevelPicker] = useState(false);

  // Respect deep-links from diagnostics / home alerts into legacy /rh sub-tabs
  useEffect(() => {
    if (tabSyncNonce <= 0) return;
    if (initialLegacyTab === 'pontos' || initialLegacyTab === 'ocorrencias' || initialLegacyTab === 'fechamento' || initialLegacyTab === 'documentos') {
      setSection('frequencia');
      setFreqSubTab(initialLegacyTab);
    } else if (initialLegacyTab === 'cargos') {
      setSection('cargos');
      setShowLegacyCargos(true);
    } else if (initialLegacyTab === 'colaboradores') {
      setSection('colaboradores');
      setColabViewMode('cadastro');
    }
  }, [initialLegacyTab, tabSyncNonce]);

  const settings = store.rhSettings || DEFAULT_RH_SETTINGS;
  const maturityLevel: GuieRhMaturityLevel = settings.maturityLevel || 'estrategico';
  const profiles = store.rhProfiles || [];
  const proactivityBonuses = store.rhProactivityBonuses || [];
  const overrides = store.rhScoreOverrides || [];
  const competencies = (store.rhCompetencies && store.rhCompetencies.length > 0) ? store.rhCompetencies : DEFAULT_COMPETENCIES;
  const cycles = store.rhEvaluationCycles || [];
  const evaluations = store.rhEvaluations360 || [];
  const pdis = store.rhPdis || [];
  const descriptors = store.rhCargoDescriptors || [];
  const salaryHistory = store.rhSalaryHistory || [];
  const vacations = store.rhVacations || [];
  const jobs = store.rhJobs || [];
  const candidates = store.rhCandidates || [];
  const alertActions = store.rhAlertActions || [];

  const colaboradores = legacyProps.colaboradores || [];
  const currentUserName = legacyProps.currentUser?.name || store.currentUser?.name || 'Gestor';
  const currentUserRole = legacyProps.currentUser?.role || store.currentUser?.role || 'diretor';
  const currentUserId = legacyProps.currentUserId || store.currentUser?.id || 'system';

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    colaboradores.forEach((c) => {
      if (c.department) set.add(mapRhDepartment(c.department));
    });
    return Array.from(set).sort();
  }, [colaboradores]);

  const productivityMap = useMemo(() => {
    const map = new Map<string, RhColaboradorProductivity>();
    colaboradores.forEach((colab) => {
      const prod = computeColaboradorProductivity({
        colab,
        period,
        settings,
        tasks: store.tasks || [],
        pontos: legacyProps.pontos || [],
        pontoOccurrences: store.pontoOccurrences || [],
        ocorrenciasRH: legacyProps.ocorrenciasRH || [],
        leads: legacyProps.leads || [],
        contracts: legacyProps.contracts || [],
        metasFinanceiras: store.metasFinanceiras || [],
        proactivityBonuses,
        overrides,
        userAccounts: store.userAccounts || [],
      });
      map.set(colab.id, prod);
    });
    return map;
  }, [
    colaboradores,
    period,
    settings,
    store.tasks,
    legacyProps.pontos,
    store.pontoOccurrences,
    legacyProps.ocorrenciasRH,
    legacyProps.leads,
    legacyProps.contracts,
    store.metasFinanceiras,
    proactivityBonuses,
    overrides,
    store.userAccounts,
  ]);

  const surveyAggregate = useMemo(
    () => computeSurveyScoreAggregates(store.surveys || [], store.surveyResponses || []),
    [store.surveys, store.surveyResponses]
  );

  const alerts = useMemo(
    () =>
      generateRhSmartAlerts({
        colaboradores,
        profiles,
        productivityMap,
        vacations,
        pdis,
        cycles,
        evaluations,
        documents: legacyProps.employeeDocuments || [],
        settings,
      }),
    [colaboradores, profiles, productivityMap, vacations, pdis, cycles, evaluations, legacyProps.employeeDocuments, settings]
  );

  const filteredColaboradores = useMemo(() => {
    const q = colabSearch.trim().toLowerCase();
    return colaboradores
      .filter((c) => departmentFilter === 'todos' || mapRhDepartment(c.department) === departmentFilter)
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.jobTitle || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q)
        );
      });
  }, [colaboradores, departmentFilter, colabSearch]);

  const handleNavigateFromAlert = (target: GuieRhSection, colabId?: string) => {
    if (isSectionUnlockedForLevel(target, maturityLevel)) {
      setSection(target);
    }
    if (colabId) {
      const col = colaboradores.find((c) => c.id === colabId);
      if (col) setDossierColab(col);
    }
  };

  const handleConvertCandidate = (candidate: RhCandidate, job?: RhJobOpening) => {
    const existing = colaboradores.find(
      (c) =>
        (candidate.email && c.email && c.email.toLowerCase() === candidate.email.toLowerCase()) ||
        c.name.toLowerCase() === candidate.name.toLowerCase()
    );
    if (existing) {
      store.logRhAccess('conversao_candidato', existing.id, existing.name, 'Reaproveitado cadastro existente');
      return existing;
    }
    const created = legacyProps.onAddColaborador({
      name: candidate.name,
      email: candidate.email,
      phone: candidate.phone,
      cpf: '',
      role: 'operacional',
      jobTitle: job?.title || candidate.jobTitle,
      department: 'Geral',
      contractType: job?.contractType || 'CLT',
      hireDate: new Date().toISOString().slice(0, 10),
      status: 'Ativo',
      notes: `Convertido do Recrutamento GUIE RH (${candidate.jobTitle}).`,
    });
    if (created) {
      store.logRhAccess('conversao_candidato', created.id, created.name, 'Novo colaborador criado a partir de candidato aprovado');
    }
    return created;
  };

  const surveyScoreForColab = (c: Colaborador) => {
    const direct = surveyAggregate.colaboradorAverages.find((a) => a.entityId === c.id)?.averageScore10;
    if (direct !== undefined) return direct;
    if (c.teacherId) {
      return surveyAggregate.teacherAverages.find((a) => a.entityId === c.teacherId)?.averageScore10 ?? null;
    }
    return null;
  };

  const openAlertsCount = useMemo(() => {
    const resolved = new Set(alertActions.filter((a) => a.status === 'resolvido' || a.status === 'dispensado').map((a) => a.alertId));
    return alerts.filter((a) => !resolved.has(a.id)).length;
  }, [alerts, alertActions]);

  return (
    <div className="space-y-5">
      {/* Compact Unified GUIE RH Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">GUIE RH</h1>
              <button
                onClick={() => setShowLevelPicker((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold flex items-center gap-1 hover:bg-indigo-100 transition"
              >
                <Settings2 className="w-3 h-3" />
                {MATURITY_LEVEL_META[maturityLevel].label}
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Central integrada de pessoas, frequência, produtividade, desempenho 360°, PDI, carreira e recrutamento — sem duplicar cadastros.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 tabular-nums"
              title="Período de apuração"
            />
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
            >
              <option value="todos">Todos os departamentos</option>
              {departmentOptions.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Maturity Level Selector (Essencial / Estruturado / Estratégico) */}
        {showLevelPicker && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
            {(['essencial', 'estruturado', 'estrategico'] as GuieRhMaturityLevel[]).map((lvl) => {
              const meta = MATURITY_LEVEL_META[lvl];
              const active = maturityLevel === lvl;
              return (
                <button
                  key={lvl}
                  onClick={() => {
                    store.updateRhSettings({ maturityLevel: lvl });
                    if (!isSectionUnlockedForLevel(section, lvl)) setSection('dashboard');
                    setShowLevelPicker(false);
                  }}
                  className={`text-left p-3 rounded-xl border transition ${
                    active ? 'bg-indigo-50 border-indigo-300' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <p className={`text-xs font-extrabold ${active ? 'text-indigo-800' : 'text-slate-900'}`}>{meta.label}</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">{meta.description}</p>
                </button>
              );
            })}
          </div>
        )}

        {/* 8-Area Navigation Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto subtle-scrollbar pt-2 border-t border-slate-100">
          {SECTION_ITEMS.map((item) => {
            const Icon = item.icon;
            const unlocked = isSectionUnlockedForLevel(item.id, maturityLevel);
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (!unlocked) {
                    setShowLevelPicker(true);
                    return;
                  }
                  setSection(item.id);
                  if (item.id === 'cargos') setShowLegacyCargos(false);
                }}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : unlocked
                    ? 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                    : 'bg-slate-50 text-slate-400 border border-dashed border-slate-200'
                }`}
              >
                {unlocked ? <Icon className="w-3.5 h-3.5" /> : <Lock className="w-3 h-3" />}
                <span>{item.label}</span>
                {item.id === 'dashboard' && openAlertsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-white text-[10px] tabular-nums">
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: Dashboard RH */}
      {section === 'dashboard' && (
        <RhDashboardTab
          period={period}
          departmentFilter={departmentFilter}
          colaboradores={colaboradores}
          profiles={profiles}
          productivityMap={productivityMap}
          evaluations={evaluations}
          cycles={cycles}
          competencies={competencies}
          pdis={pdis}
          vacations={vacations}
          pontos={legacyProps.pontos || []}
          pontoOccurrences={store.pontoOccurrences || []}
          ocorrenciasRH={legacyProps.ocorrenciasRH || []}
          documents={legacyProps.employeeDocuments || []}
          leads={legacyProps.leads || []}
          metasFinanceiras={store.metasFinanceiras || []}
          alerts={alerts}
          alertActions={alertActions}
          onNavigateSection={handleNavigateFromAlert}
          onLogAlertAction={(d) => store.addRhAlertAction(d)}
          onLogExportAudit={(fmt) => store.logRhAccess('exportacao_relatorio', undefined, `RH ${period}`, `Exportação ${fmt}`)}
          currentUserName={currentUserName}
        />
      )}

      {/* SECTION 2: Colaboradores (Fichas modernas + acesso ao cadastro existente intacto) */}
      {section === 'colaboradores' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setColabViewMode('fichas')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  colabViewMode === 'fichas' ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                Fichas Individuais ({filteredColaboradores.length})
              </button>
              <button
                onClick={() => setColabViewMode('cadastro')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  colabViewMode === 'cadastro' ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                Cadastro, Convites & Edição
              </button>
            </div>

            {colabViewMode === 'fichas' && (
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={colabSearch}
                  onChange={(e) => setColabSearch(e.target.value)}
                  placeholder="Buscar colaborador ou cargo..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                />
              </div>
            )}
          </div>

          {colabViewMode === 'fichas' ? (
            filteredColaboradores.length === 0 ? (
              <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
                Nenhum colaborador encontrado. Use “Cadastro, Convites & Edição” para cadastrar sua equipe.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredColaboradores.map((colab) => {
                  const prod = productivityMap.get(colab.id);
                  const prof = profiles.find((p) => p.colaboradorId === colab.id);
                  const discLabel = prof?.discProfile?.primary
                    ? `${prof.discProfile.primary}${prof.discProfile.secondary || ''}`
                    : null;
                  return (
                    <div
                      key={colab.id}
                      className="bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-4 flex flex-col gap-3 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RhAvatar name={colab.name} avatar={colab.avatar} size="lg" />
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-slate-900 truncate">{colab.name}</h3>
                          <p className="text-[11px] text-slate-500 truncate">{colab.jobTitle}</p>
                          <p className="text-[10px] font-semibold text-indigo-600">{mapRhDepartment(colab.department)}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[11px] bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 tabular-nums">
                        <span className="text-slate-600">Produtividade: <strong className="text-indigo-700">{prod?.overallScore10 ?? 0}/10</strong></span>
                        {discLabel ? (
                          <span className="font-bold text-slate-700">DISC {discLabel}</span>
                        ) : (
                          <span className="text-slate-400">{colab.status}</span>
                        )}
                      </div>
                      <button
                        onClick={() => setDossierColab(colab)}
                        className="mt-auto w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" /> Abrir Ficha Completa
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <ColaboradoresRH {...legacyProps} initialTab="colaboradores" tabSyncNonce={tabSyncNonce + 1} />
          )}
        </div>
      )}

      {/* SECTION 3: Frequência e Jornada (reaproveita Ponto/Docs/Ocorrências/Fechamento + Férias/ASO) */}
      {section === 'frequencia' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto subtle-scrollbar">
            {[
              { id: 'pontos', label: 'Espelho de Ponto', icon: Clock },
              { id: 'ferias', label: 'Férias, Experiência & ASO', icon: Calendar },
              { id: 'ocorrencias', label: 'Faltas & Ocorrências', icon: FileCheck2 },
              { id: 'fechamento', label: 'Fechamento & Recibos', icon: FileCheck2 },
              { id: 'documentos', label: 'Holerites & Docs', icon: FileCheck2 },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setFreqSubTab(t.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap ${
                    freqSubTab === t.id ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              );
            })}
          </div>

          {freqSubTab === 'ferias' ? (
            <RhVacationsTab
              colaboradores={colaboradores}
              profiles={profiles}
              vacations={vacations}
              currentUserName={currentUserName}
              onAddVacation={(d) => store.addRhVacation(d)}
              onUpdateVacation={(id, u) => {
                store.updateRhVacation(id, u);
                if (u.status === 'aprovada') store.logRhAccess('aprovacao_ferias', id, undefined, 'Férias aprovadas');
              }}
              onDeleteVacation={(id) => store.deleteRhVacation(id)}
              onOpenDossier={(c) => setDossierColab(c)}
            />
          ) : (
            <ColaboradoresRH
              {...legacyProps}
              initialTab={freqSubTab}
              tabSyncNonce={tabSyncNonce + freqSubTab.length * 17}
            />
          )}
        </div>
      )}

      {/* SECTION 4: Produtividade */}
      {section === 'produtividade' && (
        <RhProductivityTab
          period={period}
          departmentFilter={departmentFilter}
          colaboradores={colaboradores}
          productivityMap={productivityMap}
          settings={settings}
          proactivityBonuses={proactivityBonuses}
          overrides={overrides}
          currentUserName={currentUserName}
          currentUserRole={currentUserRole}
          onUpdateSettings={(u) => store.updateRhSettings(u)}
          onAddProactivity={(d) => store.addRhProactivityBonus(d)}
          onReviewProactivity={(id, s, n) => store.reviewRhProactivityBonus(id, s, n)}
          onAddOverride={(d) => store.addRhScoreOverride(d)}
          onOpenDossier={(c) => setDossierColab(c)}
        />
      )}

      {/* SECTION 5: Avaliação de Desempenho 360° */}
      {section === 'desempenho' && (
        <RhPerformance360Tab
          departmentFilter={departmentFilter}
          colaboradores={colaboradores}
          productivityMap={productivityMap}
          competencies={competencies}
          cycles={cycles}
          evaluations={evaluations}
          pdis={pdis}
          surveyAggregate={surveyAggregate}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserRole={currentUserRole}
          onSaveCompetency={(item) => store.saveRhCompetency(item)}
          onDeleteCompetency={(id) => store.deleteRhCompetency(id)}
          onAddCycle={(d) => store.addRhEvaluationCycle(d)}
          onUpdateCycle={(id, u) => store.updateRhEvaluationCycle(id, u)}
          onSubmitEvaluation={(d) => store.submitRhEvaluation(d)}
          onOpenDossier={(c) => setDossierColab(c)}
        />
      )}

      {/* SECTION 6: Desenvolvimento e PDI */}
      {section === 'pdi' && (
        <RhPdiTab
          departmentFilter={departmentFilter}
          colaboradores={colaboradores}
          profiles={profiles}
          productivityMap={productivityMap}
          evaluations={evaluations}
          competencies={competencies}
          pdis={pdis}
          surveyAggregate={surveyAggregate}
          currentUserName={currentUserName}
          currentUserRole={currentUserRole}
          onAddPdi={(d) => store.addRhPdi(d)}
          onUpdatePdi={(id, u) => store.updateRhPdi(id, u)}
          onDeletePdi={(id) => store.deleteRhPdi(id)}
        />
      )}

      {/* SECTION 7: Cargos, Salários e Carreira */}
      {section === 'cargos' && (
        showLegacyCargos ? (
          <div className="space-y-3">
            <button
              onClick={() => setShowLegacyCargos(false)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              ← Voltar para Descritivos e Plano de Carreira
            </button>
            <ColaboradoresRH {...legacyProps} initialTab="cargos" tabSyncNonce={tabSyncNonce + 91} />
          </div>
        ) : (
          <RhCareerTab
            cargosRH={legacyProps.cargosRH || []}
            colaboradores={colaboradores}
            descriptors={descriptors}
            salaryHistory={salaryHistory}
            currentUserName={currentUserName}
            currentUserRole={currentUserRole}
            onSaveDescriptor={(d) => store.upsertRhCargoDescriptor(d)}
            onAddSalaryHistory={(d) => {
              store.addRhSalaryHistory(d);
              store.logRhAccess('alteracao_cargo_salario', d.colaboradorId, d.colaboradorNome, `Reajuste ${d.previousSalary} -> ${d.newSalary}`);
            }}
            onUpdateColaboradorSalary={(colabId, newSalary) => {
              legacyProps.onUpdateColaborador(colabId, { baseSalary: newSalary });
            }}
            onOpenLegacyCargos={() => setShowLegacyCargos(true)}
          />
        )
      )}

      {/* SECTION 8: Recrutamento e Seleção */}
      {section === 'recrutamento' && (
        <RhRecruitmentTab
          jobs={jobs}
          candidates={candidates}
          currentUserName={currentUserName}
          onAddJob={(d) => store.addRhJob(d)}
          onAddCandidate={(d) => store.addRhCandidate(d)}
          onUpdateCandidate={(id, u) => store.updateRhCandidate(id, u)}
          onConvertToColaborador={handleConvertCandidate}
        />
      )}

      {/* 7-Tab Individual Dossier Modal */}
      {dossierColab && (() => {
        const liveColab = colaboradores.find((c) => c.id === dossierColab.id) || dossierColab;
        return (
          <RhEmployeeDossierModal
            colaborador={liveColab}
            profile={profiles.find((p) => p.colaboradorId === liveColab.id)}
            allColaboradores={colaboradores}
            period={period}
            productivity={productivityMap.get(liveColab.id)}
            pontos={legacyProps.pontos || []}
            pontoOccurrences={store.pontoOccurrences || []}
            ocorrenciasRH={legacyProps.ocorrenciasRH || []}
            evaluations={evaluations}
            competencies={competencies}
            pdis={pdis}
            descriptors={descriptors}
            salaryHistory={salaryHistory}
            documents={legacyProps.employeeDocuments || []}
            surveyScore10={surveyScoreForColab(liveColab)}
            currentUserRole={currentUserRole}
            currentUserName={currentUserName}
            onClose={() => setDossierColab(null)}
            onSaveProfile={(cid, u) => store.upsertRhProfile(cid, u)}
            onUpdateColaborador={(cid, u) => legacyProps.onUpdateColaborador(cid, u)}
            onLogAccess={(action, tid, tname, det) => store.logRhAccess(action, tid, tname, det)}
            onAddPdi={(d) => store.addRhPdi(d)}
          />
        );
      })()}
    </div>
  );
};
