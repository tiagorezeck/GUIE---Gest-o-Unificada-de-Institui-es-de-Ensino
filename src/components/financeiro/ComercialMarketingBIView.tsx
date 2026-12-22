import React, { useMemo, useState } from 'react';
import { useSchoolStore } from '../../services/store';
import {
  TrendingUp,
  Award,
  Target,
  Users,
  BookOpen,
  Megaphone,
  Filter,
  Search,
  Sparkles,
  BarChart3,
  Layers,
  DollarSign,
  Package,
  CalendarDays,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import { formatBRL } from '../../utils/contractEngine';
import { AudienceDemographicsPanel } from '../shared/AudienceDemographicsPanel';

interface Props {
  periodoInicio: string;
  periodoFim: string;
}

type AbcClass = 'A' | 'B' | 'C';
type ScopeMode = 'periodo' | 'geral';
type AbcFilter = 'todas' | AbcClass;

interface AbcRow {
  id: string;
  name: string;
  subtitle: string;
  quantity: number;
  paidAmount: number;
  value: number;
  ticketMedio: number;
  sharePct: number;
  cumulativePct: number;
  abcClass: AbcClass;
}

function normalizeText(value?: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function computeAbcClassification<
  T extends { id: string; name: string; subtitle: string; quantity: number; paidAmount: number; value: number }
>(items: T[]): AbcRow[] {
  const sorted = [...items]
    .filter((item) => item.value > 0 || item.quantity > 0)
    .sort((a, b) => b.value - a.value || b.quantity - a.quantity);

  const totalValue = sorted.reduce((acc, item) => acc + Math.max(0, item.value), 0);
  let cumulative = 0;

  return sorted.map((item, idx) => {
    const sharePct = totalValue > 0 ? (Math.max(0, item.value) / totalValue) * 100 : 0;
    const prevCumulative = cumulative;
    cumulative += sharePct;
    const boundedCumulative = Math.min(100, cumulative);

    let abcClass: AbcClass = 'C';
    if (totalValue === 0) {
      abcClass = idx === 0 ? 'A' : idx <= 2 ? 'B' : 'C';
    } else if (prevCumulative < 80) {
      abcClass = 'A';
    } else if (prevCumulative < 95) {
      abcClass = 'B';
    }

    return {
      ...item,
      ticketMedio: item.quantity > 0 ? item.value / item.quantity : item.value,
      sharePct,
      cumulativePct: boundedCumulative,
      abcClass,
    };
  });
}

function summarizeAbcClasses(rows: AbcRow[]) {
  const map: Record<AbcClass, { count: number; value: number; sharePct: number }> = {
    A: { count: 0, value: 0, sharePct: 0 },
    B: { count: 0, value: 0, sharePct: 0 },
    C: { count: 0, value: 0, sharePct: 0 },
  };
  rows.forEach((r) => {
    map[r.abcClass].count += 1;
    map[r.abcClass].value += r.value;
    map[r.abcClass].sharePct += r.sharePct;
  });
  return map;
}

export const ComercialMarketingBIView: React.FC<Props> = ({ periodoInicio, periodoFim }) => {
  const store = useSchoolStore();
  const [scope, setScope] = useState<ScopeMode>('geral');
  const [abcTab, setAbcTab] = useState<'produtos' | 'clientes'>('produtos');
  const [abcClassFilter, setAbcClassFilter] = useState<AbcFilter>('todas');
  const [abcSearch, setAbcSearch] = useState('');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<string>('todas');

  const inScopeDate = (rawDate?: string): boolean => {
    if (scope === 'geral') return true;
    const d = String(rawDate || '').slice(0, 10);
    if (!d) return false;
    return d >= periodoInicio && d <= periodoFim;
  };

  const periodoMesPrefix = periodoInicio ? periodoInicio.slice(0, 7) : new Date().toISOString().slice(0, 7);

  // Active MetaFinanceira for the selected month (or latest available)
  const activeMeta = useMemo(() => {
    const list = store.metasFinanceiras || [];
    return (
      list.find((m) => m.periodo === periodoMesPrefix) ||
      list[list.length - 1] ||
      null
    );
  }, [store.metasFinanceiras, periodoMesPrefix]);

  // Scoped Contracts (excluding Canceled)
  const activeContracts = useMemo(() => {
    return (store.contracts || []).filter((c) => {
      if (!c || c.status === 'Cancelado') return false;
      return inScopeDate(c.startDate || c.signedAt);
    });
  }, [store.contracts, scope, periodoInicio, periodoFim]);

  // Scoped Leads (active)
  const scopedLeads = useMemo(() => {
    return (store.leads || []).filter((l) => {
      if (!l || l.statusLead === 'excluido') return false;
      return inScopeDate(l.createdAt || l.closedAt);
    });
  }, [store.leads, scope, periodoInicio, periodoFim]);

  // Scoped Pre-enrollments
  const scopedPreEnrollments = useMemo(() => {
    return (store.preEnrollments || []).filter((p) => inScopeDate(p.createdAt));
  }, [store.preEnrollments, scope, periodoInicio, periodoFim]);

  // Scoped Paid Billets
  const paidBillets = useMemo(() => {
    return (store.billets || []).filter((b) => {
      if (b.status !== 'Pago') return false;
      return inScopeDate(b.paymentDate || b.paidDate || b.dueDate);
    });
  }, [store.billets, scope, periodoInicio, periodoFim]);

  // Comercial Top KPIs + Payment Mix + Discounts + Revenue Composition
  const comercialSummary = useMemo(() => {
    const totalContracted = activeContracts.reduce((s, c) => s + Number(c.totalAmount || 0), 0);
    const totalEnrollmentFees = activeContracts.reduce((s, c) => s + Number(c.enrollmentFee || 0), 0);
    const totalMaterialFees = activeContracts.reduce((s, c) => s + Number(c.materialFee || 0), 0);
    const totalCourseFees = Math.max(0, totalContracted - totalEnrollmentFees - totalMaterialFees);

    const signedCount = activeContracts.filter((c) => c.status === 'Assinado').length;
    const pendingCount = activeContracts.filter((c) => c.status === 'Pendente' || c.status === 'Rascunho').length;
    const ticketMedio = activeContracts.length > 0 ? totalContracted / activeContracts.length : 0;

    const discountedContracts = activeContracts.filter((c) => Number(c.discountPercent || 0) > 0);
    const avgDiscountPct =
      discountedContracts.length > 0
        ? discountedContracts.reduce((s, c) => s + Number(c.discountPercent || 0), 0) /
          discountedContracts.length
        : 0;
    const totalMonthlyDiscount = activeContracts.reduce((s, c) => s + Number(c.discountAmount || 0), 0);

    // Payment methods breakdown
    const paymentMap = new Map<string, { method: string; count: number; total: number }>();
    activeContracts.forEach((c) => {
      const m = (c.paymentMethod || 'Não informado').trim();
      const curr = paymentMap.get(m) || { method: m, count: 0, total: 0 };
      curr.count += 1;
      curr.total += Number(c.totalAmount || 0);
      paymentMap.set(m, curr);
    });
    const paymentMix = Array.from(paymentMap.values()).sort((a, b) => b.total - a.total);

    // Meta de receita & contratos
    const metaVendedoresSum = (activeMeta?.metasVendedores || []).reduce(
      (s, v) => s + Number(v.metaValor || 0),
      0
    );
    const metaReceita = metaVendedoresSum > 0 ? metaVendedoresSum : Number(activeMeta?.receitaAlvo || 0);
    const pctMetaReceita = metaReceita > 0 ? (totalContracted / metaReceita) * 100 : 0;

    const metaContratos =
      Number(activeMeta?.metasGerais?.metaNovosContratos || 0) ||
      (activeMeta?.metasVendedores || []).reduce((s, v) => s + Number(v.metaContratos || 0), 0);
    const pctMetaContratos = metaContratos > 0 ? (activeContracts.length / metaContratos) * 100 : 0;

    return {
      totalContracted,
      totalEnrollmentFees,
      totalMaterialFees,
      totalCourseFees,
      contractsCount: activeContracts.length,
      signedCount,
      pendingCount,
      ticketMedio,
      avgDiscountPct,
      totalMonthlyDiscount,
      paymentMix,
      metaReceita,
      pctMetaReceita,
      metaContratos,
      pctMetaContratos,
    };
  }, [activeContracts, activeMeta]);

  // Seller Ranking (Realizado via Contracts + Leads vs Metas individuais)
  const sellerRanking = useMemo(() => {
    interface SellerAcc {
      name: string;
      salesValue: number;
      contractsCount: number;
      leadsCount: number;
      convertedLeads: number;
      metaValue: number;
      metaContracts: number;
      metaProspects: number;
    }

    const sellerMap = new Map<string, SellerAcc>();

    const getOrCreate = (rawName: string): SellerAcc => {
      const clean = rawName.trim() || 'Sem Consultor Atribuído';
      const key = normalizeText(clean);
      let existing = sellerMap.get(key);
      if (!existing) {
        existing = {
          name: clean,
          salesValue: 0,
          contractsCount: 0,
          leadsCount: 0,
          convertedLeads: 0,
          metaValue: 0,
          metaContracts: 0,
          metaProspects: 0,
        };
        sellerMap.set(key, existing);
      }
      return existing;
    };

    // Seed registered commercial collaborators & seller goals
    (store.colaboradores || []).forEach((col) => {
      if (col.status === 'Desligado') return;
      const isCommercial =
        col.department === 'Comercial' ||
        col.role === 'comercial' ||
        (Array.isArray(col.secondaryRoles) &&
          col.secondaryRoles.some((r) => r === 'comercial')) ||
        (Array.isArray(col.funcoes) &&
          col.funcoes.some((f) => f.role === 'comercial'));
      if (isCommercial) {
        getOrCreate(col.name);
      }
    });

    (activeMeta?.metasVendedores || []).forEach((mv) => {
      const acc = getOrCreate(mv.vendedorNome);
      acc.metaValue += Number(mv.metaValor || 0);
      acc.metaContracts += Number(mv.metaContratos || 0);
      acc.metaProspects += Number(mv.metaProspects || 0);
    });

    const countedLeadKeys = new Set<string>();

    // Attribute contracts (respecting saleSplits when present)
    activeContracts.forEach((c) => {
      const totalAmt = Number(c.totalAmount || 0);
      if (c.leadId) countedLeadKeys.add(c.leadId);
      if (c.studentId) countedLeadKeys.add(`st:${c.studentId}`);

      if (c.saleSplits && c.saleSplits.length > 0) {
        c.saleSplits.forEach((sp) => {
          const acc = getOrCreate(sp.name || c.sellerName || 'Consultor');
          const amt =
            typeof sp.computedAmount === 'number'
              ? sp.computedAmount
              : sp.shareType === 'amount'
              ? Number(sp.value || 0)
              : (totalAmt * Number(sp.value || 0)) / 100;
          const pct =
            typeof sp.computedPercent === 'number'
              ? sp.computedPercent
              : sp.shareType === 'percent'
              ? Number(sp.value || 0)
              : totalAmt > 0
              ? (amt / totalAmt) * 100
              : 100 / c.saleSplits!.length;
          acc.salesValue += Number.isFinite(amt) ? amt : 0;
          acc.contractsCount += Number.isFinite(pct) ? pct / 100 : 0;
        });
      } else {
        const acc = getOrCreate(c.sellerName || 'Direto / Secretaria');
        acc.salesValue += totalAmt;
        acc.contractsCount += 1;
      }
    });

    // Attribute leads (pipeline volume + converted leads without contract yet)
    scopedLeads.forEach((l) => {
      const assigned = l.assignedTo || l.closedBy || 'Não atribuído';
      const acc = getOrCreate(assigned);
      acc.leadsCount += 1;

      const isConverted = l.stage === 'matriculado' || Boolean(l.convertedStudentId);
      if (isConverted) {
        acc.convertedLeads += 1;
        const stKey = l.convertedStudentId ? `st:${l.convertedStudentId}` : '';
        const alreadyInContract =
          countedLeadKeys.has(l.id) || (stKey && countedLeadKeys.has(stKey));
        if (!alreadyInContract) {
          const val = Number(l.closedValue ?? l.estimatedValue ?? 0);
          if (l.closingSplits && l.closingSplits.length > 0) {
            l.closingSplits.forEach((sp) => {
              const spAcc = getOrCreate(sp.name || assigned);
              const amt =
                typeof sp.computedAmount === 'number'
                  ? sp.computedAmount
                  : sp.shareType === 'amount'
                  ? Number(sp.value || 0)
                  : (val * Number(sp.value || 0)) / 100;
              const pct =
                typeof sp.computedPercent === 'number'
                  ? sp.computedPercent
                  : sp.shareType === 'percent'
                  ? Number(sp.value || 0)
                  : val > 0
                  ? (amt / val) * 100
                  : 100 / l.closingSplits!.length;
              spAcc.salesValue += Number.isFinite(amt) ? amt : 0;
              spAcc.contractsCount += Number.isFinite(pct) ? pct / 100 : 0;
            });
          } else {
            acc.salesValue += val;
            acc.contractsCount += 1;
          }
        }
      }
    });

    return Array.from(sellerMap.values())
      .map((s) => {
        const conversionRate = s.leadsCount > 0 ? (s.convertedLeads / s.leadsCount) * 100 : 0;
        const ticketMedio = s.contractsCount > 0 ? s.salesValue / s.contractsCount : 0;
        const metaPct = s.metaValue > 0 ? (s.salesValue / s.metaValue) * 100 : 0;
        return {
          ...s,
          contractsCount: Number(s.contractsCount.toFixed(1)),
          conversionRate,
          ticketMedio,
          metaPct,
        };
      })
      .sort((a, b) => b.salesValue - a.salesValue || b.contractsCount - a.contractsCount);
  }, [store.colaboradores, activeMeta, activeContracts, scopedLeads]);

  // Institutional Goals Actuals
  const institutionalGoals = useMemo(() => {
    const totalStudents = Math.max(1, (store.students || []).length);
    const activeStudentsCount = (store.students || []).filter((s) => s.status === 'Ativo').length;
    const canceledCount = (store.students || []).filter((s) => s.status === 'Cancelado').length;
    const totalBillets = Math.max(1, (store.billets || []).length);
    const overdueBillets = (store.billets || []).filter((b) => b.status === 'Vencido').length;

    const retentionReal = (activeStudentsCount / totalStudents) * 100;
    const cancelReal = (canceledCount / totalStudents) * 100;
    const delinquencyReal = (overdueBillets / totalBillets) * 100;

    return {
      retentionReal,
      retentionTarget: Number(activeMeta?.metasGerais?.taxaRetencaoAlvo || 90),
      cancelReal,
      cancelMax: Number(activeMeta?.metasGerais?.taxaCancelamentoMax || 5),
      delinquencyReal,
      delinquencyMax: Number(activeMeta?.metasGerais?.taxaInadimplenciaMax || 8),
      prospectsReal: scopedLeads.length,
      prospectsTarget: Number(activeMeta?.metasGerais?.metaNovosProspects || 0),
    };
  }, [store.students, store.billets, activeMeta, scopedLeads]);

  // CURVA ABC DE CLIENTES (Alunos / Contratantes)
  const abcClients = useMemo(() => {
    const clientMap = new Map<
      string,
      { id: string; name: string; subtitle: string; quantity: number; paidAmount: number; value: number }
    >();

    const paidByStudent = new Map<string, number>();
    paidBillets.forEach((b) => {
      if (!b.studentId) return;
      paidByStudent.set(b.studentId, (paidByStudent.get(b.studentId) || 0) + Number(b.paidAmount || b.amount || 0));
    });

    activeContracts.forEach((c) => {
      const key = c.studentId || c.studentCpf || c.studentName;
      const st = (store.students || []).find((s) => s.id === c.studentId);
      const labelCourse = c.packageName || c.courseName || st?.courseName || 'Curso Regular';
      const curr = clientMap.get(key) || {
        id: key,
        name: c.studentName || st?.name || 'Aluno',
        subtitle: c.responsibleName && c.responsibleName !== c.studentName
          ? `${labelCourse} · Resp: ${c.responsibleName}`
          : labelCourse,
        quantity: 0,
        paidAmount: paidByStudent.get(c.studentId) || 0,
        value: 0,
      };
      curr.quantity += 1;
      curr.value += Number(c.totalAmount || 0);
      clientMap.set(key, curr);
    });

    // Include students who have paid billets/tuition even if no contract record exists yet
    (store.students || []).forEach((st) => {
      if (st.status === 'Cancelado') return;
      if (clientMap.has(st.id)) return;
      if (scope === 'periodo' && !inScopeDate(st.enrollmentDate)) return;
      const paid = paidByStudent.get(st.id) || 0;
      const estTotal =
        paid > 0
          ? paid
          : Number(st.monthlyFee || 0) * Math.max(1, Number(st.packageDurationMonths || 12)) +
            Number(st.enrollmentFee || 0) +
            Number(st.materialFee || 0);
      if (estTotal <= 0) return;
      clientMap.set(st.id, {
        id: st.id,
        name: st.name,
        subtitle: st.packageName || st.courseName || 'Curso Regular',
        quantity: 1,
        paidAmount: paid,
        value: estTotal,
      });
    });

    return computeAbcClassification(Array.from(clientMap.values()));
  }, [activeContracts, store.students, paidBillets, scope, periodoInicio, periodoFim]);

  // CURVA ABC DE PRODUTOS (Cursos & Pacotes)
  const abcProducts = useMemo(() => {
    const prodMap = new Map<
      string,
      { id: string; name: string; subtitle: string; quantity: number; paidAmount: number; value: number }
    >();

    const paidByCourseName = new Map<string, number>();
    paidBillets.forEach((b) => {
      const k = normalizeText(b.courseName);
      if (!k) return;
      paidByCourseName.set(k, (paidByCourseName.get(k) || 0) + Number(b.paidAmount || b.amount || 0));
    });

    const addEntry = (rawName: string, subtitle: string, amt: number, qty = 1) => {
      const clean = rawName.trim() || 'Curso Regular';
      const key = normalizeText(clean);
      const curr = prodMap.get(key) || {
        id: key,
        name: clean,
        subtitle,
        quantity: 0,
        paidAmount: paidByCourseName.get(key) || 0,
        value: 0,
      };
      curr.quantity += qty;
      curr.value += amt;
      prodMap.set(key, curr);
    };

    const studentsWithContracts = new Set<string>();
    activeContracts.forEach((c) => {
      if (c.studentId) studentsWithContracts.add(c.studentId);
      if (c.packageName) {
        addEntry(c.packageName, 'Pacote Comercial / Combo', Number(c.totalAmount || 0), 1);
      } else if (Array.isArray(c.contractedCourses) && c.contractedCourses.length > 1) {
        const count = c.contractedCourses.length;
        c.contractedCourses.forEach((ec) => {
          const share =
            Number(ec.totalCourseAmount || 0) > 0
              ? Number(ec.totalCourseAmount)
              : Number(c.totalAmount || 0) / count;
          addEntry(ec.courseName || c.courseName, 'Curso em Combo Multi-Curso', share, 1);
        });
      } else {
        addEntry(c.courseName || 'Curso Regular', 'Curso Regular', Number(c.totalAmount || 0), 1);
      }
    });

    // Complement with active students who don't have a contract entry yet
    (store.students || []).forEach((st) => {
      if (st.status === 'Cancelado' || studentsWithContracts.has(st.id)) return;
      if (scope === 'periodo' && !inScopeDate(st.enrollmentDate)) return;
      const est =
        Number(st.monthlyFee || 0) * Math.max(1, Number(st.packageDurationMonths || 12)) +
        Number(st.enrollmentFee || 0) +
        Number(st.materialFee || 0);
      addEntry(
        st.packageName || st.courseName || 'Curso Regular',
        st.packageName ? 'Pacote Comercial' : 'Curso Regular',
        est,
        1
      );
    });

    return computeAbcClassification(Array.from(prodMap.values()));
  }, [activeContracts, store.students, paidBillets, scope, periodoInicio, periodoFim]);

  const activeAbcRows = abcTab === 'produtos' ? abcProducts : abcClients;
  const activeAbcSummary = useMemo(() => summarizeAbcClasses(activeAbcRows), [activeAbcRows]);
  const filteredAbcRows = useMemo(() => {
    const q = abcSearch.trim().toLowerCase();
    return activeAbcRows.filter((r) => {
      if (abcClassFilter !== 'todas' && r.abcClass !== abcClassFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q);
    });
  }, [activeAbcRows, abcClassFilter, abcSearch]);

  // MARKETING: Pacotes Promocionais & Eventos (ex: Aluno Nota 10)
  const packagesPerformance = useMemo(() => {
    const pkgs = store.coursePackages || [];
    const totalContractedAll = Math.max(1, comercialSummary.totalContracted);

    return pkgs.map((pkg) => {
      const matchedContracts = activeContracts.filter(
        (c) =>
          c.packageId === pkg.id ||
          normalizeText(c.packageName) === normalizeText(pkg.name)
      );
      const matchedStudents = (store.students || []).filter(
        (st) =>
          st.status !== 'Cancelado' &&
          (st.packageId === pkg.id || normalizeText(st.packageName) === normalizeText(pkg.name))
      );
      const revenue = matchedContracts.reduce((s, c) => s + Number(c.totalAmount || 0), 0);
      const qty = Math.max(matchedContracts.length, matchedStudents.length);
      const durationMonths =
        pkg.durationMode === 'custom' && pkg.customDurationMonths
          ? pkg.customDurationMonths
          : (pkg.items || []).reduce((s, i) => s + Number(i.durationMonths || 0), 0) || 12;

      return {
        id: pkg.id,
        name: pkg.name,
        description: pkg.description || `${(pkg.items || []).length} cursos integrados`,
        coursesLabel: (pkg.items || []).map((i) => i.courseName).join(' + ') || 'Combo de Cursos',
        deliveryMode: pkg.deliveryMode === 'sequencial' ? 'Sequencial' : 'Simultâneo',
        durationMonths,
        monthlyFee: Number(pkg.monthlyFee || 0),
        qty,
        revenue,
        sharePct: comercialSummary.totalContracted > 0 ? (revenue / totalContractedAll) * 100 : 0,
        active: pkg.active !== false,
      };
    }).sort((a, b) => b.revenue - a.revenue || b.qty - a.qty);
  }, [store.coursePackages, activeContracts, store.students, comercialSummary.totalContracted]);

  // MARKETING: Funil de Vendas & Origens de Leads + Pré-Matrículas
  const marketingFunnel = useMemo(() => {
    const stages: Array<{ key: string; label: string; color: string }> = [
      { key: 'novo', label: 'Novos Leads', color: '#6366f1' },
      { key: 'contato', label: 'Contato Feito', color: '#3b82f6' },
      { key: 'visita', label: 'Visita Agendada', color: '#0ea5e9' },
      { key: 'proposta', label: 'Proposta Enviada', color: '#f59e0b' },
      { key: 'matriculado', label: 'Matriculados', color: '#10b981' },
    ];

    const totalLeads = scopedLeads.length;
    const lostCount = scopedLeads.filter((l) => l.stage === 'perdido').length;
    const convertedCount = scopedLeads.filter(
      (l) => l.stage === 'matriculado' || Boolean(l.convertedStudentId)
    ).length;

    const stageRows = stages.map((st) => {
      const items = scopedLeads.filter((l) => l.stage === st.key);
      const potential = items.reduce(
        (s, l) => s + Number(l.closedValue ?? l.estimatedValue ?? 0),
        0
      );
      return {
        ...st,
        count: items.length,
        pctOfTotal: totalLeads > 0 ? (items.length / totalLeads) * 100 : 0,
        potential,
      };
    });

    const conversionRate = totalLeads > 0 ? (convertedCount / totalLeads) * 100 : 0;
    const pipelineValue = scopedLeads
      .filter((l) => l.stage !== 'perdido' && l.stage !== 'matriculado')
      .reduce((s, l) => s + Number(l.estimatedValue || 0), 0);

    // Origens / Canais de aquisição
    const sourceMap = new Map<
      string,
      { source: string; leads: number; conversions: number; value: number }
    >();
    scopedLeads.forEach((l) => {
      const src = (l.source || 'Direto / Não informado').trim();
      const curr = sourceMap.get(src) || { source: src, leads: 0, conversions: 0, value: 0 };
      curr.leads += 1;
      if (l.stage === 'matriculado' || l.convertedStudentId) {
        curr.conversions += 1;
        curr.value += Number(l.closedValue ?? l.estimatedValue ?? 0);
      }
      sourceMap.set(src, curr);
    });
    const sourceRows = Array.from(sourceMap.values())
      .map((r) => ({
        ...r,
        convRate: r.leads > 0 ? (r.conversions / r.leads) * 100 : 0,
      }))
      .sort((a, b) => b.leads - a.leads);

    // Temperatura dos leads ativos
    const hotCount = scopedLeads.filter((l) => l.classificacao === 'Quente').length;
    const warmCount = scopedLeads.filter((l) => l.classificacao === 'Morno').length;
    const coldCount = scopedLeads.filter((l) => l.classificacao === 'Frio').length;

    // Pré-matrículas por turno
    const prePending = scopedPreEnrollments.filter((p) => p.status === 'Pendente').length;
    const preEnrolled = scopedPreEnrollments.filter((p) => p.status === 'Matriculado').length;

    return {
      totalLeads,
      convertedCount,
      lostCount,
      conversionRate,
      pipelineValue,
      stageRows,
      sourceRows,
      hotCount,
      warmCount,
      coldCount,
      preTotal: scopedPreEnrollments.length,
      prePending,
      preEnrolled,
    };
  }, [scopedLeads, scopedPreEnrollments]);

  // MARKETING: Campanhas (CPL, CAC, Budget, Conversões)
  const campaignsSummary = useMemo(() => {
    const all = store.campaigns || [];
    const filtered = all.filter((c) => {
      if (campaignStatusFilter !== 'todas' && c.status !== campaignStatusFilter) return false;
      if (scope === 'periodo') {
        const start = c.startDate || '';
        const end = c.endDate || '9999-12-31';
        return start <= periodoFim && end >= periodoInicio;
      }
      return true;
    });

    const totalBudget = filtered.reduce((s, c) => s + Number(c.budget || 0), 0);
    const totalSpent = filtered.reduce((s, c) => s + Number(c.spent || 0), 0);
    const totalLeads = filtered.reduce((s, c) => s + Number(c.leadsGenerated || 0), 0);
    const totalConversions = filtered.reduce((s, c) => s + Number(c.conversions || 0), 0);
    const avgCpl = totalLeads > 0 ? totalSpent / totalLeads : 0;
    const avgCac = totalConversions > 0 ? totalSpent / totalConversions : 0;
    const estimatedRevenue = totalConversions * (comercialSummary.ticketMedio || 0);
    const roiPct = totalSpent > 0 ? ((estimatedRevenue - totalSpent) / totalSpent) * 100 : 0;

    return {
      items: filtered,
      totalBudget,
      totalSpent,
      totalLeads,
      totalConversions,
      avgCpl,
      avgCac,
      estimatedRevenue,
      roiPct,
    };
  }, [store.campaigns, campaignStatusFilter, scope, periodoInicio, periodoFim, comercialSummary.ticketMedio]);

  const sellerChartData = useMemo(
    () =>
      sellerRanking.slice(0, 8).map((s) => ({
        name: s.name.split(' ').slice(0, 2).join(' '),
        Realizado: Number(s.salesValue.toFixed(2)),
        Meta: Number(s.metaValue.toFixed(2)),
      })),
    [sellerRanking]
  );

  const abcChartData = useMemo(
    () =>
      activeAbcRows.slice(0, 10).map((r) => ({
        name: r.name.length > 18 ? `${r.name.slice(0, 16)}…` : r.name,
        Valor: Number(r.value.toFixed(2)),
        abcClass: r.abcClass,
      })),
    [activeAbcRows]
  );

  const abcColorMap: Record<AbcClass, string> = {
    A: '#4f46e5',
    B: '#0ea5e9',
    C: '#94a3b8',
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header & Escopo */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-600 shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              Inteligência Comercial &amp; Marketing
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ranking de vendedores, metas atingidas, Curvas ABC de clientes e cursos, pacotes como Aluno Nota 10, campanhas e funis de conversão.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setScope('geral')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              scope === 'geral'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Consolidado Geral
          </button>
          <button
            type="button"
            onClick={() => setScope('periodo')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
              scope === 'periodo'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            No Período ({periodoInicio.slice(5).split('-').reverse().join('/')} –{' '}
            {periodoFim.slice(5).split('-').reverse().join('/')})
          </button>
        </div>
      </div>

      {/* KPI Strip Executivo (4 cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Volume Contratado</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black font-mono tabular-nums text-slate-900">
            {formatBRL(comercialSummary.totalContracted)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {comercialSummary.contractsCount} contrato(s) · Ticket médio {formatBRL(comercialSummary.ticketMedio)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Meta Comercial Atingida</span>
            <Target className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-black font-mono tabular-nums text-indigo-700">
            {comercialSummary.metaReceita > 0 ? `${comercialSummary.pctMetaReceita.toFixed(1)}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {comercialSummary.metaReceita > 0
              ? `Meta: ${formatBRL(comercialSummary.metaReceita)}`
              : `${comercialSummary.signedCount} assinado(s) · ${comercialSummary.pendingCount} pendente(s)`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Funil &amp; Taxa de Conversão</span>
            <Filter className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-black font-mono tabular-nums text-slate-900">
            {marketingFunnel.conversionRate.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {marketingFunnel.convertedCount} matrícula(s) de {marketingFunnel.totalLeads} lead(s)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Investimento &amp; CAC (Marketing)</span>
            <Megaphone className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black font-mono tabular-nums text-slate-900">
            {formatBRL(campaignsSummary.totalSpent)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            CPL {formatBRL(campaignsSummary.avgCpl)} · CAC {formatBRL(campaignsSummary.avgCac)}
          </p>
        </div>
      </div>

      {/* BLOCO 1: COMERCIAL — RANKING DE VENDEDORES + METAS ATINGIDAS */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Ranking de Vendedores */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>Ranking de Vendedores &amp; Consultores</span>
              </h3>
              <p className="text-xs text-slate-500">
                Consolidado com contratos assinados/emitidos, rateios (splits) e leads convertidos
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {sellerRanking.length} consultor(es)
            </span>
          </div>

          {sellerRanking.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhuma venda atribuída a consultores no escopo selecionado.
            </div>
          ) : (
            <>
              {sellerChartData.length > 0 && (
                <div className="px-5 pt-4 pb-2 h-56 border-b border-slate-100">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sellerChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip
                        formatter={(val: any) => formatBRL(Number(val))}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Realizado" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Meta" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">Vendedor / Consultor</th>
                      <th className="py-3 px-4 text-right">Leads</th>
                      <th className="py-3 px-4 text-right">Matrículas</th>
                      <th className="py-3 px-4 text-right">Conversão</th>
                      <th className="py-3 px-4 text-right">Ticket Médio</th>
                      <th className="py-3 px-4 text-right">Realizado</th>
                      <th className="py-3 px-4 text-right">Meta / %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sellerRanking.map((s, idx) => (
                      <tr key={s.name} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-700">
                          {idx + 1}º
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{s.name}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {s.leadsCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-800">
                          {s.contractsCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {s.conversionRate.toFixed(1)}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatBRL(s.ticketMedio)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {formatBRL(s.salesValue)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {s.metaValue > 0 ? (
                            <div className="inline-flex flex-col items-end gap-1">
                              <span
                                className={`font-bold ${
                                  s.metaPct >= 100
                                    ? 'text-emerald-700'
                                    : s.metaPct >= 70
                                    ? 'text-indigo-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {s.metaPct.toFixed(1)}%
                              </span>
                              <div className="w-20 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    s.metaPct >= 100 ? 'bg-emerald-600' : 'bg-indigo-600'
                                  }`}
                                  style={{ width: `${Math.min(100, s.metaPct)}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Sem meta</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Painel Lateral Comercial: Metas Atingidas, Composição & Formas de Pagamento */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Target className="w-4 h-4 text-indigo-600" />
              <span>Metas &amp; Saúde Comercial</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Metas atingidas, descontos e composição comercial
            </p>
          </div>

          {/* Indicadores de Meta */}
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <span className="text-slate-700">Retenção de Alunos (Alvo {institutionalGoals.retentionTarget}%)</span>
                <span className="font-mono tabular-nums text-emerald-700">
                  {institutionalGoals.retentionReal.toFixed(1)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full"
                  style={{ width: `${Math.min(100, institutionalGoals.retentionReal)}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <span className="text-slate-700">Taxa de Cancelamento (Máx {institutionalGoals.cancelMax}%)</span>
                <span
                  className={`font-mono tabular-nums ${
                    institutionalGoals.cancelReal <= institutionalGoals.cancelMax
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  }`}
                >
                  {institutionalGoals.cancelReal.toFixed(1)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    institutionalGoals.cancelReal <= institutionalGoals.cancelMax
                      ? 'bg-emerald-500'
                      : 'bg-rose-500'
                  }`}
                  style={{ width: `${Math.min(100, institutionalGoals.cancelReal * 5)}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-semibold">
                <span className="text-slate-700">Inadimplência da Carteira (Máx {institutionalGoals.delinquencyMax}%)</span>
                <span
                  className={`font-mono tabular-nums ${
                    institutionalGoals.delinquencyReal <= institutionalGoals.delinquencyMax
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {institutionalGoals.delinquencyReal.toFixed(1)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    institutionalGoals.delinquencyReal <= institutionalGoals.delinquencyMax
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.min(100, institutionalGoals.delinquencyReal * 3)}%` }}
                />
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Composição Comercial (Matrícula x Curso x Material) */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold text-slate-800">Composição do Faturamento Contratado</h4>
            <div className="space-y-1.5 font-mono tabular-nums">
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-600">Cursos &amp; Mensalidades</span>
                <strong className="text-slate-900">{formatBRL(comercialSummary.totalCourseFees)}</strong>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-600">Taxas de Matrícula</span>
                <strong className="text-slate-900">{formatBRL(comercialSummary.totalEnrollmentFees)}</strong>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="font-sans text-slate-600">Material Didático / Apostilas</span>
                <strong className="text-slate-900">{formatBRL(comercialSummary.totalMaterialFees)}</strong>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="font-sans text-slate-600">Desconto Comercial Médio</span>
                <strong className="text-amber-700">
                  {comercialSummary.avgDiscountPct.toFixed(1)}% ({formatBRL(comercialSummary.totalMonthlyDiscount)}/mês)
                </strong>
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          {/* Meios de Pagamento */}
          <div className="space-y-2 text-xs">
            <h4 className="font-bold text-slate-800">Formas de Pagamento nos Contratos</h4>
            {comercialSummary.paymentMix.length === 0 ? (
              <p className="text-slate-400">Sem contratos registrados no escopo.</p>
            ) : (
              <div className="space-y-1.5">
                {comercialSummary.paymentMix.slice(0, 5).map((pm) => (
                  <div key={pm.method} className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 truncate">
                      {pm.method} · <span className="font-mono">{pm.count}x</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {formatBRL(pm.total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BLOCO 2: CURVA ABC DE PRODUTOS (CURSOS) & CLIENTES */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>Análise de Curva ABC (Pareto 80 / 15 / 5%)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Classe A concentra até 80% da receita acumulada · Classe B de 80% a 95% · Classe C os 5% finais
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch Produtos vs Clientes */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setAbcTab('produtos');
                  setAbcClassFilter('todas');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap ${
                  abcTab === 'produtos'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Produtos (Cursos &amp; Pacotes)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAbcTab('clientes');
                  setAbcClassFilter('todas');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap ${
                  abcTab === 'clientes'
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Clientes (Alunos)</span>
              </button>
            </div>

            {/* Filtro Classe ABC */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
              {(['todas', 'A', 'B', 'C'] as AbcFilter[]).map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setAbcClassFilter(cls)}
                  className={`px-2.5 py-1 rounded-lg font-semibold transition whitespace-nowrap ${
                    abcClassFilter === cls
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cls === 'todas' ? 'Todas' : `Classe ${cls}`}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={abcSearch}
                onChange={(e) => setAbcSearch(e.target.value)}
                placeholder={abcTab === 'produtos' ? 'Filtrar curso/pacote...' : 'Filtrar aluno...'}
                className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-xl text-xs bg-slate-50 focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500 w-44"
              />
            </div>
          </div>
        </div>

        {/* Resumo Faixas A / B / C + Gráfico Pareto */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 border-b border-slate-200 bg-slate-50/40">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
            {(['A', 'B', 'C'] as AbcClass[]).map((cls) => {
              const info = activeAbcSummary[cls];
              const labelMap: Record<AbcClass, string> = {
                A: 'Classe A · Alta Prioridade (até 80%)',
                B: 'Classe B · Intermediária (80% a 95%)',
                C: 'Classe C · Cauda Longa (5% finais)',
              };
              const accentMap: Record<AbcClass, string> = {
                A: 'text-indigo-700',
                B: 'text-sky-700',
                C: 'text-slate-600',
              };
              return (
                <div
                  key={cls}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className={`text-xs font-extrabold ${accentMap[cls]}`}>{labelMap[cls]}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {info.count} {abcTab === 'produtos' ? 'produto(s)' : 'cliente(s)'} ·{' '}
                      {info.sharePct.toFixed(1)}% da receita
                    </p>
                  </div>
                  <p className="text-sm font-black font-mono tabular-nums text-slate-900">
                    {formatBRL(info.value)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 h-64">
            {abcChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Sem dados suficientes para exibir o gráfico de Curva ABC.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={abcChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                  <Tooltip formatter={(val: any) => formatBRL(Number(val))} />
                  <Bar dataKey="Valor" radius={[4, 4, 0, 0]}>
                    {abcChartData.map((entry, index) => (
                      <Cell key={`abc-cell-${index}`} fill={abcColorMap[entry.abcClass]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Tabela Curva ABC */}
        <div className="overflow-x-auto subtle-scrollbar max-h-96">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200 sticky top-0">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">{abcTab === 'produtos' ? 'Curso / Pacote' : 'Cliente / Aluno'}</th>
                <th className="py-3 px-4 text-right">Qtd</th>
                <th className="py-3 px-4 text-right">Ticket Médio</th>
                <th className="py-3 px-4 text-right">Receita Liquidada</th>
                <th className="py-3 px-4 text-right">Valor Contratado</th>
                <th className="py-3 px-4 text-right">% Part.</th>
                <th className="py-3 px-4 text-right">% Acum.</th>
                <th className="py-3 px-4 text-center">Classe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAbcRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Nenhum item encontrado na Curva ABC com o filtro atual.
                  </td>
                </tr>
              ) : (
                filteredAbcRows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-4">
                      <p className="font-bold text-slate-900">{row.name}</p>
                      <p className="text-[11px] text-slate-500">{row.subtitle}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.quantity}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatBRL(row.ticketMedio)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatBRL(row.paidAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatBRL(row.value)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.sharePct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {row.cumulativePct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded font-mono font-bold text-[11px] ${
                          row.abcClass === 'A'
                            ? 'bg-indigo-100 text-indigo-800'
                            : row.abcClass === 'B'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {row.abcClass}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* BLOCO 3: MARKETING — PACOTES/EVENTOS (ALUNO NOTA 10), FUNIL & CANAIS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Pacotes de Eventos e Projetos Comerciais (ex: Aluno Nota 10) */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-indigo-600" />
                <span>Pacotes Comerciais &amp; Eventos (ex: Aluno Nota 10)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Adesão, receita e participação de pacotes multi-curso e projetos sazonais
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {packagesPerformance.length} pacote(s)
            </span>
          </div>

          {packagesPerformance.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <Sparkles className="w-6 h-6 text-slate-300 mx-auto" />
              <p>
                Nenhum pacote promocional cadastrado ainda. Cadastre projetos como &quot;Aluno Nota 10&quot; em Conf. da Escola → Pacotes de Cursos para acompanhar a adesão aqui.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {packagesPerformance.map((pkg) => (
                <div key={pkg.id} className="p-4 hover:bg-slate-50/70 transition space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-900 text-sm">{pkg.name}</h4>
                        <span className="text-[11px] font-medium text-slate-500">
                          · {pkg.deliveryMode} · {pkg.durationMonths} meses
                        </span>
                      </div>
                      <p className="text-xs text-indigo-700 font-medium mt-0.5">{pkg.coursesLabel}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-extrabold text-sm text-slate-900">{formatBRL(pkg.revenue)}</p>
                      <p className="text-[11px] text-slate-500">
                        {pkg.qty} adesão(ões) · {pkg.sharePct.toFixed(1)}% da receita
                      </p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(pkg.qty > 0 ? 6 : 0, pkg.sharePct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Termômetro de Pré-Matrículas Online */}
          <div className="mt-auto p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Pré-Matrículas</span>
              <strong className="font-mono tabular-nums text-sm text-slate-900">
                {marketingFunnel.preTotal}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Aguardando Contato</span>
              <strong className="font-mono tabular-nums text-sm text-amber-700">
                {marketingFunnel.prePending}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Efetivadas</span>
              <strong className="font-mono tabular-nums text-sm text-emerald-700">
                {marketingFunnel.preEnrolled}
              </strong>
            </div>
          </div>
        </div>

        {/* Funil de Conversão & Origens de Captação */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-600" />
                <span>Funil Comercial &amp; Origens de Captação</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pipeline em aberto: <strong className="font-mono">{formatBRL(marketingFunnel.pipelineValue)}</strong> · Perdidos:{' '}
                <strong className="font-mono">{marketingFunnel.lostCount}</strong>
              </p>
            </div>
            <div className="text-right text-[11px] font-mono tabular-nums text-slate-600">
              <span>Quente: <strong className="text-rose-600">{marketingFunnel.hotCount}</strong></span> ·{' '}
              <span>Morno: <strong className="text-amber-600">{marketingFunnel.warmCount}</strong></span> ·{' '}
              <span>Frio: <strong className="text-slate-500">{marketingFunnel.coldCount}</strong></span>
            </div>
          </div>

          <div className="p-5 space-y-3">
            {marketingFunnel.stageRows.map((st) => (
              <div key={st.key} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{st.label}</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    <strong>{st.count}</strong> ({st.pctOfTotal.toFixed(1)}%) · {formatBRL(st.potential)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(st.count > 0 ? 4 : 0, st.pctOfTotal)}%`,
                      backgroundColor: st.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Origens de Leads */}
          <div className="border-t border-slate-200 p-5 space-y-2.5">
            <h4 className="text-xs font-bold text-slate-800">Desempenho por Canal / Origem de Lead</h4>
            {marketingFunnel.sourceRows.length === 0 ? (
              <p className="text-xs text-slate-400">Sem leads registrados no escopo selecionado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10.5px] uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-1.5 pr-3">Origem / Canal</th>
                      <th className="py-1.5 px-2 text-right">Leads</th>
                      <th className="py-1.5 px-2 text-right">Matrículas</th>
                      <th className="py-1.5 px-2 text-right">Conv. %</th>
                      <th className="py-1.5 pl-2 text-right">Receita</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {marketingFunnel.sourceRows.slice(0, 6).map((src) => (
                      <tr key={src.source}>
                        <td className="py-2 pr-3 font-semibold text-slate-800">{src.source}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600">{src.leads}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {src.conversions}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-600">
                          {src.convRate.toFixed(1)}%
                        </td>
                        <td className="py-2 pl-2 text-right font-mono tabular-nums font-bold text-slate-900">
                          {formatBRL(src.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BLOCO 4: CAMPANHAS DE MARKETING (INVESTIMENTO, CPL, CAC & ROI) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-amber-600" />
              <span>Campanhas de Marketing &amp; Retorno sobre Investimento (ROI / CAC / CPL)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Orçado: <strong className="font-mono">{formatBRL(campaignsSummary.totalBudget)}</strong> · Investido:{' '}
              <strong className="font-mono">{formatBRL(campaignsSummary.totalSpent)}</strong> · ROI Estimado:{' '}
              <strong className={`font-mono ${campaignsSummary.roiPct >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {campaignsSummary.roiPct.toFixed(1)}%
              </strong>
            </p>
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
            {[
              { key: 'todas', label: 'Todas' },
              { key: 'Ativa', label: 'Ativas' },
              { key: 'Planejada', label: 'Planejadas' },
              { key: 'Pausada', label: 'Pausadas' },
              { key: 'Encerrada', label: 'Encerradas' },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setCampaignStatusFilter(st.key)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition whitespace-nowrap ${
                  campaignStatusFilter === st.key
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {campaignsSummary.items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-1.5">
            <AlertTriangle className="w-6 h-6 text-slate-300 mx-auto" />
            <p>Nenhuma campanha encontrada para este filtro.</p>
          </div>
        ) : (
          <div className="overflow-x-auto subtle-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Campanha</th>
                  <th className="py-3 px-4">Canal &amp; UTM</th>
                  <th className="py-3 px-4">Curso Alvo</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Orçado / Gasto</th>
                  <th className="py-3 px-4 text-right">Leads</th>
                  <th className="py-3 px-4 text-right">Matrículas</th>
                  <th className="py-3 px-4 text-right">CPL</th>
                  <th className="py-3 px-4 text-right">CAC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaignsSummary.items.map((camp) => {
                  const cpl = camp.leadsGenerated > 0 ? camp.spent / camp.leadsGenerated : 0;
                  const cac = camp.conversions > 0 ? camp.spent / camp.conversions : 0;
                  const convPct =
                    camp.leadsGenerated > 0 ? (camp.conversions / camp.leadsGenerated) * 100 : 0;
                  const budgetPct = camp.budget > 0 ? (camp.spent / camp.budget) * 100 : 0;

                  return (
                    <tr key={camp.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{camp.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {camp.startDate} → {camp.endDate}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{camp.channel}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{camp.utmSource}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{camp.targetCourse}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                            camp.status === 'Ativa'
                              ? 'text-emerald-700'
                              : camp.status === 'Pausada'
                              ? 'text-amber-700'
                              : camp.status === 'Planejada'
                              ? 'text-indigo-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {camp.status === 'Ativa' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          <span>{camp.status}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">{formatBRL(camp.spent)}</p>
                        <p className="text-[11px] text-slate-400">
                          de {formatBRL(camp.budget)} ({budgetPct.toFixed(0)}%)
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-800">
                        {camp.leadsGenerated}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span className="font-bold text-emerald-700">{camp.conversions}</span>{' '}
                        <span className="text-[11px] text-slate-400">({convPct.toFixed(1)}%)</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatBRL(cpl)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatBRL(cac)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Demografia de Alunos e Leads */}
      <AudienceDemographicsPanel
        students={store.students || []}
        leads={scopedLeads}
        title="Perfil Demográfico — Alunos e Leads"
        subtitle="Distribuição de alunos ativos por sexo e faixa etária e identificação de mulheres e homens nos leads pelo responsável."
      />
    </div>
  );
};
