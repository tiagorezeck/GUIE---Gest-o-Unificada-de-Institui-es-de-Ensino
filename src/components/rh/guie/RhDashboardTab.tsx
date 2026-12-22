import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import {
  Users,
  UserCheck,
  UserPlus,
  UserMinus,
  AlertTriangle,
  Clock,
  TrendingUp,
  Award,
  ClipboardCheck,
  Target,
  Calendar,
  Download,
  FileSpreadsheet,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  ShieldAlert,
} from 'lucide-react';
import jsPDF from 'jspdf';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import type {
  Colaborador,
  EmployeeDocumentRecord,
  Lead,
  MetaFinanceira,
  OcorrenciaRH,
  PontoOccurrenceRecord,
  PontoRecord,
  RhAlertActionRecord,
  RhColaboradorProductivity,
  RhColaboradorProfile,
  RhCompetencyItem,
  RhEvaluationCycle,
  RhEvaluationRecord,
  RhPdiItem,
  RhSmartAlert,
  RhVacationRecord,
  GuieRhSection,
} from '../../../types';
import { mapRhDepartment } from '../../../utils/rhEngine';

interface RhDashboardTabProps {
  period: string;
  departmentFilter: string;
  colaboradores: Colaborador[];
  profiles?: RhColaboradorProfile[];
  productivityMap: Map<string, RhColaboradorProductivity>;
  evaluations: RhEvaluationRecord[];
  cycles: RhEvaluationCycle[];
  competencies: RhCompetencyItem[];
  pdis: RhPdiItem[];
  vacations: RhVacationRecord[];
  pontos: PontoRecord[];
  pontoOccurrences: PontoOccurrenceRecord[];
  ocorrenciasRH: OcorrenciaRH[];
  documents: EmployeeDocumentRecord[];
  leads: Lead[];
  metasFinanceiras: MetaFinanceira[];
  alerts: RhSmartAlert[];
  alertActions: RhAlertActionRecord[];
  onNavigateSection: (section: GuieRhSection, colabId?: string) => void;
  onLogAlertAction: (data: Omit<RhAlertActionRecord, 'id' | 'createdAt'>) => void;
  onLogExportAudit: (format: string) => void;
  currentUserName: string;
}

export const RhDashboardTab: React.FC<RhDashboardTabProps> = ({
  period,
  departmentFilter,
  colaboradores,
  profiles = [],
  productivityMap,
  evaluations,
  cycles,
  competencies,
  pdis,
  vacations,
  pontos,
  pontoOccurrences,
  ocorrenciasRH,
  leads,
  metasFinanceiras,
  alerts,
  alertActions,
  onNavigateSection,
  onLogAlertAction,
  onLogExportAudit,
  currentUserName,
}) => {
  const [actionAlertId, setActionAlertId] = useState<string | null>(null);
  const [actionText, setActionText] = useState('');

  const filteredColabs = useMemo(
    () =>
      colaboradores.filter(
        (c) => departmentFilter === 'todos' || mapRhDepartment(c.department) === departmentFilter
      ),
    [colaboradores, departmentFilter]
  );

  const activeColabs = useMemo(
    () => filteredColabs.filter((c) => c.status !== 'Desligado'),
    [filteredColabs]
  );

  const kpis = useMemo(() => {
    const admissions = filteredColabs.filter((c) => (c.hireDate || '').slice(0, 7) === period).length;
    const terminated = filteredColabs.filter((c) => c.status === 'Desligado').length;
    const activeIds = new Set(activeColabs.map((c) => c.id));

    const monthPontos = pontos.filter(
      (p) => (p.date || '').slice(0, 7) === period && activeIds.has(p.colaboradorId)
    );
    const monthOcc = pontoOccurrences.filter(
      (o) => (o.date || '').slice(0, 7) === period && activeIds.has(o.colaboradorId)
    );
    const monthRhOcc = ocorrenciasRH.filter(
      (o) => (o.date || '').slice(0, 7) === period && activeIds.has(o.colaboradorId)
    );

    const lateCount =
      monthOcc.filter((o) => o.type === 'atraso' && !o.isAbonada).length +
      monthRhOcc.filter((o) => o.type === 'Atraso' && !o.isAbonado).length;
    const absences =
      monthOcc.filter((o) => o.type === 'falta_injustificada' && !o.isAbonada).length +
      monthRhOcc.filter((o) => o.type === 'Falta' && !o.isAbonado).length;

    const punctualityPct =
      monthPontos.length > 0
        ? Math.max(0, Math.min(100, ((monthPontos.length - lateCount) / monthPontos.length) * 100))
        : 100;
    const expectedWorkDays = Math.max(1, activeColabs.length * 22);
    const absenteeismPct = Math.min(100, (absences / expectedWorkDays) * 100);

    const prodScores = activeColabs
      .map((c) => productivityMap.get(c.id)?.overallScore10)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    const avgProd = prodScores.length
      ? prodScores.reduce((a, b) => a + b, 0) / prodScores.length
      : null;

    const evalScores = evaluations
      .filter((e) => activeIds.has(e.evaluatedId))
      .map((e) => e.averageScore5 * 2);
    const avgPerf = evalScores.length
      ? evalScores.reduce((a, b) => a + b, 0) / evalScores.length
      : null;

    const activeCycles = cycles.filter((c) => c.status === 'ativo');
    const pendingEvals = activeCycles.reduce(
      (sum, cyc) =>
        sum +
        activeColabs.filter(
          (c) => !evaluations.some((e) => e.cycleId === cyc.id && e.evaluatedId === c.id)
        ).length,
      0
    );

    const activePdis = pdis.filter(
      (p) => activeIds.has(p.colaboradorId) && (p.status === 'em_andamento' || p.status === 'proposta')
    ).length;

    const scheduledVacations = vacations.filter(
      (v) => activeIds.has(v.colaboradorId) && (v.status === 'programada' || v.status === 'aprovada' || v.status === 'em_gozo')
    ).length;

    const monthMeta = metasFinanceiras.find((m) => m.periodo === period);
    const goalTotal = (monthMeta?.metasVendedores || []).reduce(
      (s, m) => s + Number(m.metaValor || 0),
      0
    );
    const wonValue = leads
      .filter((l) => l.stage === 'matriculado' && (l.closedAt || l.createdAt || '').slice(0, 7) === period)
      .reduce((s, l) => s + Number(l.closedValue || l.estimatedValue || 0), 0);
    const metaPct = goalTotal > 0 ? Math.min(200, (wonValue / goalTotal) * 100) : null;

    const turnoverPct =
      filteredColabs.length > 0 ? (terminated / filteredColabs.length) * 100 : 0;

    return {
      total: filteredColabs.length,
      active: activeColabs.length,
      admissions,
      terminated,
      absenteeismPct: Number(absenteeismPct.toFixed(1)),
      punctualityPct: Number(punctualityPct.toFixed(1)),
      avgProd: avgProd !== null ? Number(avgProd.toFixed(1)) : null,
      avgPerf: avgPerf !== null ? Number(avgPerf.toFixed(1)) : null,
      pendingEvals,
      activePdis,
      scheduledVacations,
      metaPct: metaPct !== null ? Number(metaPct.toFixed(1)) : null,
      turnoverPct: Number(turnoverPct.toFixed(1)),
      hasPontos: monthPontos.length > 0,
      hasGoals: goalTotal > 0,
      wonValue,
      goalTotal,
    };
  }, [
    filteredColabs,
    activeColabs,
    period,
    pontos,
    pontoOccurrences,
    ocorrenciasRH,
    productivityMap,
    evaluations,
    cycles,
    pdis,
    vacations,
    metasFinanceiras,
    leads,
  ]);

  // Dados Demográficos (Gênero e Faixas Etárias reais dos colaboradores ativos)
  const demographics = useMemo(() => {
    const profileMap = new Map(profiles.map((p) => [p.colaboradorId, p]));
    let men = 0;
    let women = 0;
    let otherGender = 0;
    let unspecifiedGender = 0;

    const ageBuckets = [
      { label: '14 a 19', min: 14, max: 19, count: 0 },
      { label: '20 a 29', min: 20, max: 29, count: 0 },
      { label: '30 a 39', min: 30, max: 39, count: 0 },
      { label: '40 a 49', min: 40, max: 49, count: 0 },
      { label: '50 a 59', min: 50, max: 59, count: 0 },
      { label: '60+', min: 60, max: 200, count: 0 },
    ];
    let unknownAge = 0;
    const today = new Date();

    activeColabs.forEach((c) => {
      const g = c.gender || profileMap.get(c.id)?.gender;
      if (g === 'Masculino') men += 1;
      else if (g === 'Feminino') women += 1;
      else if (g === 'Outro') otherGender += 1;
      else unspecifiedGender += 1;

      if (!c.birthDate) {
        unknownAge += 1;
        return;
      }
      const birth = new Date(`${c.birthDate.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(birth.getTime())) {
        unknownAge += 1;
        return;
      }
      let age = today.getFullYear() - birth.getFullYear();
      const monthDiff = today.getMonth() - birth.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
        age -= 1;
      }
      const bucket = ageBuckets.find((b) => age >= b.min && age <= b.max);
      if (bucket) bucket.count += 1;
      else unknownAge += 1;
    });

    const total = Math.max(1, activeColabs.length);
    return {
      totalActive: activeColabs.length,
      men,
      women,
      otherGender,
      unspecifiedGender,
      menPct: activeColabs.length ? Math.round((men / total) * 100) : 0,
      womenPct: activeColabs.length ? Math.round((women / total) * 100) : 0,
      otherPct: activeColabs.length ? Math.round((otherGender / total) * 100) : 0,
      unspecifiedPct: activeColabs.length ? Math.round((unspecifiedGender / total) * 100) : 0,
      ageBuckets: ageBuckets.map((b) => ({
        faixa: b.label,
        quantidade: b.count,
        percentual: activeColabs.length ? Math.round((b.count / total) * 100) : 0,
      })),
      unknownAge,
    };
  }, [activeColabs, profiles]);

  // Last 6 months timeline series
  const sixMonthKeys = useMemo(() => {
    const [y, m] = period.split('-').map(Number);
    const base = new Date(y || 2026, (m || 12) - 1, 1);
    const keys: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return keys;
  }, [period]);

  const headcountSeries = useMemo(() => {
    return sixMonthKeys.map((mk) => {
      const count = filteredColabs.filter((c) => {
        const hireM = (c.hireDate || '2000-01').slice(0, 7);
        return hireM <= mk && (c.status !== 'Desligado' || mk < period);
      }).length;
      const absCount = pontoOccurrences.filter(
        (o) => (o.date || '').slice(0, 7) === mk && o.type === 'falta_injustificada' && !o.isAbonada
      ).length;
      const lateCount = pontoOccurrences.filter(
        (o) => (o.date || '').slice(0, 7) === mk && o.type === 'atraso' && !o.isAbonada
      ).length;
      const pontoCount = pontos.filter((p) => (p.date || '').slice(0, 7) === mk).length;
      const freqPct = pontoCount > 0 ? Math.max(0, Math.round(((pontoCount - lateCount) / pontoCount) * 100)) : 100;
      const monthSales = leads
        .filter((l) => l.stage === 'matriculado' && (l.closedAt || l.createdAt || '').slice(0, 7) === mk)
        .reduce((s, l) => s + Number(l.closedValue || l.estimatedValue || 0), 0);
      const monthMetaVal = (metasFinanceiras.find((mf) => mf.periodo === mk)?.metasVendedores || []).reduce(
        (s, v) => s + Number(v.metaValor || 0),
        0
      );
      return {
        mes: `${mk.slice(5)}/${mk.slice(2, 4)}`,
        colaboradores: count,
        pontualidade: freqPct,
        faltas: absCount,
        realizado: Math.round(monthSales),
        meta: Math.round(monthMetaVal),
      };
    });
  }, [sixMonthKeys, filteredColabs, pontoOccurrences, pontos, leads, metasFinanceiras, period]);

  const deptComparisonData = useMemo(() => {
    const groups = new Map<string, { dept: string; prodSum: number; prodN: number; perfSum: number; perfN: number; abs: number }>();
    activeColabs.forEach((c) => {
      const dept = mapRhDepartment(c.department);
      const g = groups.get(dept) || { dept, prodSum: 0, prodN: 0, perfSum: 0, perfN: 0, abs: 0 };
      const prod = productivityMap.get(c.id);
      if (prod && prod.overallScore10 > 0) {
        g.prodSum += prod.overallScore10;
        g.prodN += 1;
      }
      if (prod) {
        g.abs += prod.unjustifiedAbsences;
      }
      const evs = evaluations.filter((e) => e.evaluatedId === c.id);
      if (evs.length > 0) {
        g.perfSum += (evs.reduce((s, e) => s + e.averageScore5, 0) / evs.length) * 2;
        g.perfN += 1;
      }
      groups.set(dept, g);
    });
    return Array.from(groups.values()).map((g) => ({
      departamento: g.dept,
      produtividade: g.prodN > 0 ? Number((g.prodSum / g.prodN).toFixed(1)) : 0,
      desempenho: g.perfN > 0 ? Number((g.perfSum / g.perfN).toFixed(1)) : 0,
      faltas: g.abs,
    }));
  }, [activeColabs, productivityMap, evaluations]);

  const competencyRadarData = useMemo(() => {
    const behavioral = competencies.filter((c) => c.category === 'comportamental').slice(0, 8);
    return behavioral.map((comp) => {
      const scores: number[] = [];
      evaluations.forEach((ev) => {
        const v = ev.scores?.[comp.id];
        if (typeof v === 'number') scores.push(v);
      });
      return {
        competencia: comp.name.length > 15 ? `${comp.name.slice(0, 14)}…` : comp.name,
        media: scores.length ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)) : 0,
      };
    });
  }, [competencies, evaluations]);

  const managementInsights = useMemo(() => {
    const insights: Array<{ title: string; evidence: string; recommendation: string; tone: 'amber' | 'indigo' | 'emerald' }> = [];

    const worstAbsDept = [...deptComparisonData].sort((a, b) => b.faltas - a.faltas)[0];
    if (worstAbsDept && worstAbsDept.faltas > 0) {
      insights.push({
        title: `Maior concentração de faltas em ${worstAbsDept.departamento}`,
        evidence: `${worstAbsDept.faltas} falta(s) injustificada(s) no período ${period}.`,
        recommendation: 'Avaliar escala, carga horária e realizar escuta ativa com a liderança do setor.',
        tone: 'amber',
      });
    }

    const gapColabs = activeColabs
      .map((c) => {
        const prod = productivityMap.get(c.id)?.overallScore10 || 0;
        const evs = evaluations.filter((e) => e.evaluatedId === c.id);
        const perf = evs.length ? (evs.reduce((s, e) => s + e.averageScore5, 0) / evs.length) * 2 : 0;
        return { colab: c, prod, perf, diff: Math.abs(prod - perf) };
      })
      .filter((x) => x.prod > 0 && x.perf > 0 && x.diff >= 2);
    if (gapColabs.length > 0) {
      insights.push({
        title: `${gapColabs.length} colaborador(es) com diferença entre Produtividade e 360°`,
        evidence: `Exemplo: ${gapColabs[0].colab.name} (Produtividade ${gapColabs[0].prod.toFixed(1)} vs 360° ${gapColabs[0].perf.toFixed(1)}).`,
        recommendation: 'Cruzar entregas objetivas com percepção comportamental em conversa 1:1.',
        tone: 'indigo',
      });
    }

    const overloaded = activeColabs.filter(
      (c) => (productivityMap.get(c.id)?.tasksInProgress || 0) >= 6
    );
    if (overloaded.length > 0) {
      insights.push({
        title: `${overloaded.length} profissional(is) com alta carga simultânea`,
        evidence: `${overloaded.slice(0, 3).map((c) => c.name).join(', ')} com 6+ tarefas abertas.`,
        recommendation: 'Redistribuir demandas no GUIE Tasks para prevenir atrasos e queda de qualidade.',
        tone: 'amber',
      });
    }

    if (insights.length === 0) {
      insights.push({
        title: 'Base pronta para análises inteligentes contínuas',
        evidence: `${activeColabs.length} colaborador(es) ativo(s), ${evaluations.length} avaliação(ões) 360° e ${pontos.length} registro(s) de ponto.`,
        recommendation: 'À medida que ciclos 360°, tarefas e metas forem alimentados, os alertas de risco e oportunidades aparecerão automaticamente aqui.',
        tone: 'emerald',
      });
    }
    return insights;
  }, [deptComparisonData, period, activeColabs, productivityMap, evaluations, pontos.length]);

  const resolvedAlertIds = useMemo(
    () => new Set(alertActions.filter((a) => a.status === 'resolvido' || a.status === 'dispensado').map((a) => a.alertId)),
    [alertActions]
  );

  const visibleAlerts = useMemo(
    () => alerts.filter((a) => !resolvedAlertIds.has(a.id)),
    [alerts, resolvedAlertIds]
  );

  const handleExportExcel = () => {
    const rows = activeColabs.map((c) => {
      const prod = productivityMap.get(c.id);
      const evs = evaluations.filter((e) => e.evaluatedId === c.id);
      const perf = evs.length ? Number(((evs.reduce((s, e) => s + e.averageScore5, 0) / evs.length) * 2).toFixed(1)) : '';
      return {
        Colaborador: c.name,
        Cargo: c.jobTitle,
        Departamento: mapRhDepartment(c.department),
        Situação: c.status,
        Contrato: c.contractType,
        'Produtividade (0-10)': prod?.overallScore10 ?? '',
        'Desempenho 360° (0-10)': perf,
        'Tarefas Concluídas': prod?.tasksCompleted ?? 0,
        'Tarefas Atrasadas': prod?.tasksOverdue ?? 0,
        'Atrasos Ponto': prod?.lateCount ?? 0,
        'Faltas Injust.': prod?.unjustifiedAbsences ?? 0,
        'Vendas (R$)': prod?.salesValue ?? 0,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `RH_${period}`);
    XLSX.writeFile(wb, `GUIE_RH_Relatorio_${period}.xlsx`);
    onLogExportAudit('Excel');
    toast.success('Relatório Excel exportado!');
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(16);
    doc.text(`GUIE RH — Relatório Executivo (${period})`, 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`Filtro de departamento: ${departmentFilter === 'todos' ? 'Todos' : departmentFilter}`, 14, 25);
    doc.setTextColor(20);
    const lines = [
      `Colaboradores totais: ${kpis.total} | Ativos: ${kpis.active}`,
      `Admissões no período: ${kpis.admissions} | Desligamentos acumulados: ${kpis.terminated}`,
      `Pontualidade: ${kpis.hasPontos ? `${kpis.punctualityPct}%` : 'Sem registros'} | Absenteísmo: ${kpis.absenteeismPct}% | Turnover: ${kpis.turnoverPct}%`,
      `Média de Produtividade: ${kpis.avgProd !== null ? `${kpis.avgProd}/10` : 'Sem dados'}`,
      `Média de Desempenho 360°: ${kpis.avgPerf !== null ? `${kpis.avgPerf}/10` : 'Sem avaliações'}`,
      `Avaliações pendentes: ${kpis.pendingEvals} | PDIs ativos: ${kpis.activePdis} | Férias programadas: ${kpis.scheduledVacations}`,
      `Alertas abertos: ${visibleAlerts.length}`,
    ];
    let y = 36;
    lines.forEach((ln) => {
      doc.text(ln, 14, y);
      y += 7;
    });
    y += 4;
    doc.setFontSize(12);
    doc.text('Resumo por Colaborador', 14, y);
    y += 8;
    doc.setFontSize(9);
    activeColabs.slice(0, 28).forEach((c) => {
      const p = productivityMap.get(c.id);
      doc.text(
        `${c.name} (${mapRhDepartment(c.department)}) — Prod: ${p?.overallScore10 ?? 0}/10 | Tarefas: ${p?.tasksCompleted ?? 0} | Atrasos: ${p?.lateCount ?? 0}`,
        14,
        y
      );
      y += 5.5;
    });
    doc.save(`GUIE_RH_Executivo_${period}.pdf`);
    onLogExportAudit('PDF');
    toast.success('Relatório PDF exportado!');
  };

  const kpiCards = [
    { label: 'Total de Colaboradores', value: kpis.total, sub: `${kpis.terminated} desligado(s)`, icon: Users, tone: 'text-slate-900', iconBg: 'bg-slate-100 text-slate-700' },
    { label: 'Colaboradores Ativos', value: kpis.active, sub: 'Em atividade / férias', icon: UserCheck, tone: 'text-emerald-700', iconBg: 'bg-emerald-50 text-emerald-600' },
    { label: 'Admissões no Período', value: kpis.admissions, sub: `Ref. ${period}`, icon: UserPlus, tone: 'text-indigo-700', iconBg: 'bg-indigo-50 text-indigo-600' },
    { label: 'Desligamentos', value: kpis.terminated, sub: `Turnover ${kpis.turnoverPct}%`, icon: UserMinus, tone: 'text-slate-700', iconBg: 'bg-slate-100 text-slate-600' },
    { label: 'Absenteísmo', value: `${kpis.absenteeismPct}%`, sub: 'Faltas injustificadas', icon: AlertTriangle, tone: kpis.absenteeismPct > 5 ? 'text-rose-700' : 'text-slate-900', iconBg: 'bg-rose-50 text-rose-600' },
    { label: 'Pontualidade', value: kpis.hasPontos ? `${kpis.punctualityPct}%` : '—', sub: kpis.hasPontos ? 'Baseado no ponto real' : 'Sem pontos no mês', icon: Clock, tone: 'text-emerald-700', iconBg: 'bg-emerald-50 text-emerald-600' },
    { label: 'Média Produtividade', value: kpis.avgProd !== null ? `${kpis.avgProd}/10` : '—', sub: 'Índice GUIE (0–10)', icon: TrendingUp, tone: 'text-indigo-700', iconBg: 'bg-indigo-50 text-indigo-600' },
    { label: 'Média Desempenho', value: kpis.avgPerf !== null ? `${kpis.avgPerf}/10` : '—', sub: `${evaluations.length} aval. 360°`, icon: Award, tone: 'text-violet-700', iconBg: 'bg-violet-50 text-violet-600' },
    { label: 'Avaliações Pendentes', value: kpis.pendingEvals, sub: `${cycles.filter((c) => c.status === 'ativo').length} ciclo(s) ativo(s)`, icon: ClipboardCheck, tone: kpis.pendingEvals > 0 ? 'text-amber-700' : 'text-slate-900', iconBg: 'bg-amber-50 text-amber-600' },
    { label: 'PDIs em Andamento', value: kpis.activePdis, sub: 'Planos ativos/propostos', icon: Target, tone: 'text-cyan-700', iconBg: 'bg-cyan-50 text-cyan-600' },
    { label: 'Férias Programadas', value: kpis.scheduledVacations, sub: 'Aprovadas / em gozo', icon: Calendar, tone: 'text-slate-900', iconBg: 'bg-blue-50 text-blue-600' },
    { label: 'Metas Comerciais', value: kpis.metaPct !== null ? `${kpis.metaPct}%` : '—', sub: kpis.hasGoals ? `R$ ${kpis.wonValue.toLocaleString('pt-BR')} / ${kpis.goalTotal.toLocaleString('pt-BR')}` : 'Sem meta no período', icon: TrendingUp, tone: 'text-emerald-700', iconBg: 'bg-emerald-50 text-emerald-600' },
  ];

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">Painel Executivo de Pessoas</h2>
          <p className="text-xs text-slate-500">
            Indicadores consolidados em tempo real a partir de Colaboradores, Ponto, GUIE Tasks, Comercial e Avaliações 360°.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Exportar Excel
          </button>
          <button
            onClick={handleExportPdf}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Download className="w-4 h-4" />
            Exportar PDF
          </button>
        </div>
      </div>

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">
                  {card.label}
                </p>
                <p className={`text-2xl font-black tabular-nums mt-1 ${card.tone}`}>{card.value}</p>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">{card.sub}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Dados Demográficos */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Gênero */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Dados Demográficos — Gênero</h3>
            <p className="text-xs text-slate-500">Distribuição entre os {demographics.totalActive} colaborador(es) ativo(s).</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-[11px] font-bold uppercase text-sky-700">Homens</p>
              <p className="text-2xl font-black text-sky-900 tabular-nums mt-0.5">{demographics.men}</p>
              <p className="text-[11px] text-sky-700 tabular-nums">{demographics.menPct}% da equipe</p>
            </div>
            <div className="p-3.5 rounded-xl bg-fuchsia-50 border border-fuchsia-100">
              <p className="text-[11px] font-bold uppercase text-fuchsia-700">Mulheres</p>
              <p className="text-2xl font-black text-fuchsia-900 tabular-nums mt-0.5">{demographics.women}</p>
              <p className="text-[11px] text-fuchsia-700 tabular-nums">{demographics.womenPct}% da equipe</p>
            </div>
          </div>
          <div className="space-y-2 text-xs">
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex">
              {demographics.men > 0 && (
                <div className="bg-sky-500 h-full" style={{ width: `${demographics.menPct}%` }} title={`Homens: ${demographics.men}`} />
              )}
              {demographics.women > 0 && (
                <div className="bg-fuchsia-500 h-full" style={{ width: `${demographics.womenPct}%` }} title={`Mulheres: ${demographics.women}`} />
              )}
              {demographics.otherGender > 0 && (
                <div className="bg-indigo-500 h-full" style={{ width: `${demographics.otherPct}%` }} title={`Outro: ${demographics.otherGender}`} />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
              <span>Outro: <strong className="text-slate-700">{demographics.otherGender}</strong></span>
              <span>Não informado: <strong className="text-slate-700">{demographics.unspecifiedGender}</strong></span>
            </div>
            {demographics.unspecifiedGender > 0 && (
              <p className="text-[10px] text-slate-400">
                Preencha o campo Sexo no Cadastro de Colaboradores ou na Ficha Individual para completar a distribuição.
              </p>
            )}
          </div>
        </div>

        {/* Faixas Etárias */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Dados Demográficos — Faixas Etárias</h3>
              <p className="text-xs text-slate-500">Calculado a partir da data de nascimento dos colaboradores ativos.</p>
            </div>
            {demographics.unknownAge > 0 && (
              <span className="text-[11px] text-amber-700 font-semibold tabular-nums">
                {demographics.unknownAge} sem data de nascimento
              </span>
            )}
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={demographics.ageBuckets} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="faixa" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(val: any) => [`${val} colaborador(es)`, 'Quantidade']} />
                <Bar dataKey="quantidade" name="Colaboradores" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            {demographics.ageBuckets.map((b) => (
              <div key={b.faixa} className="rounded-xl bg-slate-50 border border-slate-100 py-2 px-1">
                <p className="text-[10px] font-bold text-slate-500">{b.faixa}</p>
                <p className="text-sm font-black text-slate-900 tabular-nums">{b.quantidade}</p>
                <p className="text-[10px] text-slate-400 tabular-nums">{b.percentual}%</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Produtividade & Desempenho por Departamento */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="mb-3">
            <h3 className="text-sm font-extrabold text-slate-900">Produtividade e Desempenho por Departamento</h3>
            <p className="text-xs text-slate-500">Escala de 0 a 10 comparando execução objetiva e avaliação 360°.</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptComparisonData} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="departamento" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="produtividade" name="Produtividade" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                <Bar dataKey="desempenho" name="Desempenho 360°" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Evolução do Quadro & Pontualidade */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="mb-3">
            <h3 className="text-sm font-extrabold text-slate-900">Evolução do Quadro e Frequência (6 meses)</h3>
            <p className="text-xs text-slate-500">Colaboradores ativos versus taxa de pontualidade (%).</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={headcountSeries} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="colaboradores" name="Colaboradores" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="pontualidade" name="Pontualidade (%)" stroke="#059669" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribuição de Competências */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="mb-3">
            <h3 className="text-sm font-extrabold text-slate-900">Distribuição Média de Competências</h3>
            <p className="text-xs text-slate-500">Média comportamental consolidada (escala 1 a 5).</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={competencyRadarData}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="competencia" tick={{ fontSize: 10, fill: '#334155' }} />
                <PolarRadiusAxis domain={[0, 5]} tick={{ fontSize: 10, fill: '#64748b' }} />
                <Radar name="Média da Escola" dataKey="media" stroke="#4f46e5" fill="#4f46e5" fillOpacity={0.28} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Evolução das Metas Comerciais & Absenteísmo */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="mb-3">
            <h3 className="text-sm font-extrabold text-slate-900">Evolução das Metas Comerciais (R$)</h3>
            <p className="text-xs text-slate-500">Comparativo entre valor realizado e meta registrada nos últimos 6 meses.</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={headcountSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(val: any) => `R$ ${Number(val).toLocaleString('pt-BR')}`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="meta" name="Meta (R$)" stroke="#94a3b8" fill="#e2e8f0" fillOpacity={0.5} />
                <Area type="monotone" dataKey="realizado" name="Realizado (R$)" stroke="#059669" fill="#10b981" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Área de Atenção & Inteligência de Gestão */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Área de Atenção do RH</h3>
                <p className="text-xs text-slate-500">
                  {visibleAlerts.length} alerta(s) automático(s) aguardando acompanhamento.
                </p>
              </div>
            </div>
          </div>

          {visibleAlerts.length === 0 ? (
            <div className="py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800">Tudo sob controle neste período</p>
              <p className="text-xs text-slate-500 mt-0.5">Nenhum alerta crítico ou pendente identificado.</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {visibleAlerts.map((alert) => {
                const isEditing = actionAlertId === alert.id;
                const badgeCls =
                  alert.severity === 'critico'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : alert.severity === 'atencao'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-sky-50 text-sky-700 border-sky-200';
                return (
                  <div
                    key={alert.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${badgeCls}`}>
                            {alert.severity === 'critico' ? 'Crítico' : alert.severity === 'atencao' ? 'Atenção' : 'Info'}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900">{alert.title}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{alert.evidence}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-semibold text-slate-700">Recomendação:</span> {alert.recommendation}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => onNavigateSection(alert.targetSection, alert.colaboradorId)}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center gap-1"
                        >
                          Abrir <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => {
                            setActionAlertId(isEditing ? null : alert.id);
                            setActionText('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-[11px] font-bold text-white"
                        >
                          Registrar providência
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
                        <input
                          value={actionText}
                          onChange={(e) => setActionText(e.target.value)}
                          placeholder="Descreva a providência adotada..."
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          onClick={() => {
                            if (!actionText.trim()) return;
                            onLogAlertAction({
                              alertId: alert.id,
                              alertTitle: alert.title,
                              colaboradorId: alert.colaboradorId,
                              actionTaken: actionText.trim(),
                              status: 'resolvido',
                              actorName: currentUserName,
                            });
                            setActionAlertId(null);
                            setActionText('');
                            toast.success('Providência registrada!');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Concluir
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inteligência de Gestão */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Inteligência de Gestão</h3>
              <p className="text-xs text-slate-500">Análises fundamentadas em evidências reais.</p>
            </div>
          </div>
          <div className="space-y-3 flex-1">
            {managementInsights.map((ins, idx) => (
              <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                <p className="text-xs font-extrabold text-slate-900">{ins.title}</p>
                <p className="text-[11px] text-slate-600 mt-1">{ins.evidence}</p>
                <p className="text-[11px] text-indigo-700 font-semibold mt-1.5">{ins.recommendation}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-400 mt-3 pt-3 border-t border-slate-100">
            Todas as recomendações apoiam decisões humanas — o sistema não automatiza medidas trabalhistas, disciplinares ou salariais.
          </p>
        </div>
      </div>
    </div>
  );
};
