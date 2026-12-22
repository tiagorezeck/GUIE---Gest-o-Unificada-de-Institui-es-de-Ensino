import React, { useEffect, useMemo, useState } from 'react';
import { Billet, FinancialAccount, SchoolInfo } from '../../types';
import {
  AlertTriangle,
  Award,
  CheckCheck,
  CheckCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Info,
  MessageCircle,
  Printer,
  QrCode,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useSchoolStore } from '../../services/store';
import {
  analyzeStudentPaymentProfile,
  buildWhatsappCollectionUrl,
  computeClientsAbcCurve,
} from '../../utils/paymentAbcEngine';
import { formatDateBRL } from '../../utils/contractEngine';

interface Props {
  billet: Billet | null;
  schoolInfo?: SchoolInfo;
  financialAccounts?: FinancialAccount[];
  onClose: () => void;
  onWriteOff: (
    billetId: string,
    method: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro',
    amount: number,
    contaId?: string
  ) => void;
  initialView?: 'atual' | 'historico';
}

export const BilletModal: React.FC<Props> = ({
  billet,
  schoolInfo,
  financialAccounts = [],
  onClose,
  onWriteOff,
  initialView = 'atual',
}) => {
  const store = useSchoolStore();
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [selectedBilletId, setSelectedBilletId] = useState<string>(billet?.id || '');
  const [activeView, setActiveView] = useState<'atual' | 'historico'>(initialView);
  const [showWriteOffForm, setShowWriteOffForm] = useState(false);
  const [method, setMethod] = useState<'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro'>('Boleto');
  const [amount, setAmount] = useState<number>(billet?.amount || 0);

  // Seleção múltipla de boletos anteriores para baixa em lote (único check)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchMethod, setBatchMethod] = useState<
    'Boleto' | 'Pix' | 'Débito' | 'Crédito' | 'Dinheiro'
  >('Boleto');
  const [batchDateMode, setBatchDateMode] = useState<'due_date' | 'today' | 'custom'>('due_date');
  const [batchCustomDate, setBatchCustomDate] = useState<string>(todayStr);

  // Pagamento dedicado da taxa de matrícula
  const [showEnrollmentForm, setShowEnrollmentForm] = useState(false);
  const [enrollmentMethod, setEnrollmentMethod] = useState<
    'Pix' | 'Débito' | 'Crédito' | 'Dinheiro'
  >('Pix');
  const [enrollmentAmount, setEnrollmentAmount] = useState<number>(0);
  const [enrollmentPaidDate, setEnrollmentPaidDate] = useState<string>(todayStr);

  const defaultAccount =
    financialAccounts.find((a) => a.type !== 'cartao_credito') || financialAccounts[0];
  const [contaId, setContaId] = useState<string>(defaultAccount?.id || '');

  useEffect(() => {
    if (billet) {
      setSelectedBilletId(billet.id);
      setAmount(billet.amount);
      setShowWriteOffForm(false);
      setShowEnrollmentForm(false);
      setSelectedIds([]);
      setActiveView(initialView);
    }
  }, [billet?.id, initialView]);

  const activeBillet = useMemo(() => {
    if (!billet) return null;
    return (
      (store.billets || []).find((b) => b.id === selectedBilletId) ||
      (store.billets || []).find((b) => b.id === billet.id) ||
      billet
    );
  }, [billet, selectedBilletId, store.billets]);

  const profile = useMemo(() => {
    if (!activeBillet) return null;
    const student = (store.students || []).find((s) => s.id === activeBillet.studentId);
    return analyzeStudentPaymentProfile({
      studentId: activeBillet.studentId,
      student,
      allBillets: store.billets || [activeBillet],
      contracts: store.contracts || [],
    });
  }, [activeBillet, store.students, store.billets, store.contracts]);

  const clientAbcEntry = useMemo(() => {
    if (!activeBillet) return null;
    const abc = computeClientsAbcCurve({
      students: store.students || [],
      billets: store.billets || [],
      contracts: store.contracts || [],
    });
    return abc.items.find((i) => i.studentId === activeBillet.studentId) || null;
  }, [activeBillet, store.students, store.billets, store.contracts]);

  if (!activeBillet || !profile) return null;

  const unpaidEntries = profile.entries.filter(
    (e) => e.billet.status !== 'Pago' && e.billet.status !== 'Cancelado'
  );
  const unpaidPastEntries = unpaidEntries.filter((e) => {
    const due = e.dueDateIso || (e.billet.dueDate || '').split('T')[0];
    return Boolean(due && due <= todayStr);
  });
  const selectedEntries = unpaidEntries.filter((e) => selectedIds.includes(e.billet.id));
  const selectedTotal = selectedEntries.reduce((sum, e) => sum + (e.billet.amount || 0), 0);
  const allUnpaidSelected =
    unpaidEntries.length > 0 && unpaidEntries.every((e) => selectedIds.includes(e.billet.id));

  const toggleSelectBillet = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllUnpaid = () => {
    if (allUnpaidSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(unpaidEntries.map((e) => e.billet.id));
    }
  };

  const handleSelectPastPending = () => {
    const pastMonthly = unpaidPastEntries.filter((e) => !e.isEnrollment);
    const list = pastMonthly.length > 0 ? pastMonthly : unpaidPastEntries;
    if (list.length === 0) {
      toast.info('Não há boletos anteriores em aberto para selecionar.');
      return;
    }
    setSelectedIds(list.map((e) => e.billet.id));
  };

  const handleBatchConfirm = () => {
    if (selectedIds.length === 0) return;
    if (batchDateMode === 'custom' && !batchCustomDate) {
      toast.error('Informe a data específica do pagamento.');
      return;
    }
    const res = store.writeOffBilletsBatch(selectedIds, batchMethod, {
      paidDateMode: batchDateMode,
      customDate: batchDateMode === 'custom' ? batchCustomDate : undefined,
      contaId: contaId || undefined,
    });
    if (res.count > 0) {
      toast.success(
        `${res.count} boleto(s) marcados como pagos (R$ ${res.totalAmount.toFixed(2)}) via ${batchMethod}.`
      );
      setSelectedIds([]);
    }
  };

  const handleOpenEnrollmentForm = () => {
    setEnrollmentAmount(profile.enrollmentAmount ?? 0);
    setEnrollmentMethod('Pix');
    setEnrollmentPaidDate(todayStr);
    setShowEnrollmentForm(true);
    setShowWriteOffForm(false);
  };

  const handleConfirmEnrollmentPayment = (e: React.FormEvent) => {
    e.preventDefault();
    store.registerEnrollmentPayment(
      profile.studentId,
      enrollmentMethod,
      enrollmentAmount,
      enrollmentPaidDate,
      contaId || undefined
    );
    toast.success(`Matrícula registrada como paga via ${enrollmentMethod}.`);
    setShowEnrollmentForm(false);
  };

  const handlePrint = () => {
    setActiveView('atual');
    setTimeout(() => window.print(), 60);
  };

  const handleConfirmWriteOff = (e: React.FormEvent) => {
    e.preventDefault();
    onWriteOff(activeBillet.id, method, amount, contaId || undefined);
    setShowWriteOffForm(false);
  };

  const handleSwitchBillet = (target: Billet) => {
    setSelectedBilletId(target.id);
    setAmount(target.amount);
    setShowWriteOffForm(false);
    setActiveView('atual');
  };

  const whatsappUrl = buildWhatsappCollectionUrl({
    phone: profile.studentPhone,
    studentName: profile.studentName,
    message:
      profile.overdueCount > 0
        ? `Olá, ${profile.studentName}! Identificamos ${profile.overdueCount} boleto(s) em aberto totalizando R$ ${profile.overdueAmount.toFixed(
            2
          )}. Podemos enviar o PIX atualizado para regularização?`
        : profile.hasRecurringLateHabit
        ? `Olá, ${profile.studentName}! Tudo bem? Passando com antecedência para lembrar do próximo vencimento (${activeBillet.referenceMonth}) em ${formatDateBRL(
            activeBillet.dueDate
          )} no valor de R$ ${activeBillet.amount.toFixed(2)}.`
        : `Olá, ${profile.studentName}! Segue o lembrete do boleto ${activeBillet.referenceMonth} com vencimento em ${formatDateBRL(
            activeBillet.dueDate
          )} (R$ ${activeBillet.amount.toFixed(2)}).`,
  });

  const showAlertBanner =
    profile.overdueCount > 0 || profile.hasRecurringLateHabit || profile.enrollmentIsOverdue;

  const displayStatus =
    activeBillet.status && activeBillet.status.trim()
      ? activeBillet.status
      : activeBillet.paidDate
      ? 'Pago'
      : (activeBillet.dueDate || '').split('T')[0] < todayStr
      ? 'Vencido'
      : 'Aberto';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-2 sm:p-3 overflow-hidden">
      <div className="relative w-full max-w-5xl max-h-[95vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Top Header */}
        <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-slate-900 text-white">
          <div className="flex items-center space-x-2.5 min-w-0">
            <span className="p-1.5 bg-indigo-600 rounded-lg shrink-0">
              <QrCode className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate leading-tight">
                Acompanhamento de Boletos &amp; Histórico
              </h3>
              <p className="text-[11px] text-slate-300 truncate leading-tight">
                {profile.studentName} · Somente leitura/controle interno · Ref: {activeBillet.referenceMonth}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-1.5 shrink-0">
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{profile.hasRecurringLateHabit || profile.overdueCount > 0 ? 'Cobrar no WhatsApp' : 'WhatsApp'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center space-x-1 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable inner body (safety fallback on tiny screens; fits cleanly on 16:9 desktop without scrolling) */}
        <div className="flex-1 min-h-0 overflow-y-auto">
        {/* Summary Strip: Matrícula, Atrasos, Hábito & Curva ABC */}
        <div className="no-print bg-slate-50 border-b border-slate-200 px-4 py-2 grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          {/* Matrícula */}
          <div className="bg-white border border-slate-200 rounded-xl p-2 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Taxa de Matrícula
              </span>
              {profile.enrollmentAmount ? (
                <span className="text-[10px] font-mono font-bold text-slate-600 tabular-nums">
                  R$ {profile.enrollmentAmount.toFixed(2)}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {profile.enrollmentStatus === 'Pago' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  Paga{profile.enrollmentPaymentMethod ? ` · ${profile.enrollmentPaymentMethod}` : ''}
                </span>
              ) : profile.enrollmentIsOverdue ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  Passou do prazo
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                  <Clock className="w-3 h-3" />
                  Agendada
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <p className="text-[10px] text-slate-500 tabular-nums truncate">
                {profile.enrollmentStatus === 'Pago' && profile.enrollmentPaidDate
                  ? `Pago em ${formatDateBRL(profile.enrollmentPaidDate)}`
                  : profile.enrollmentDueDate
                  ? `Prazo: ${formatDateBRL(profile.enrollmentDueDate)}`
                  : 'Sem data definida'}
              </p>
              {profile.enrollmentStatus !== 'Pago' && (
                <button
                  type="button"
                  onClick={handleOpenEnrollmentForm}
                  className="px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold whitespace-nowrap transition shrink-0"
                >
                  Pagar Matrícula
                </button>
              )}
            </div>
          </div>

          {/* Atrasos em aberto */}
          <div
            className={`border rounded-xl p-2 space-y-0.5 ${
              profile.overdueCount > 0
                ? 'bg-rose-50/70 border-rose-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Atrasos em Aberto
            </span>
            <p
              className={`text-sm font-bold tabular-nums leading-tight ${
                profile.overdueCount > 0 ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {profile.overdueCount === 0
                ? '0 atrasos'
                : `${profile.overdueCount} ${profile.overdueCount === 1 ? 'boleto' : 'boletos'}`}
            </p>
            <p className="text-[10px] text-slate-600 tabular-nums">
              {profile.overdueCount > 0
                ? `Total: R$ ${profile.overdueAmount.toFixed(2)}`
                : `${profile.paidCount} pago(s) · ${profile.openFutureCount} a vencer`}
            </p>
          </div>

          {/* Hábito de pagamento */}
          <div
            className={`border rounded-xl p-2 space-y-0.5 ${
              profile.hasRecurringLateHabit
                ? 'bg-amber-50/80 border-amber-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Hábito de Pagamento
            </span>
            <p
              className={`text-xs font-bold leading-snug ${
                profile.habitSeverity === 'critico'
                  ? 'text-rose-700'
                  : profile.habitSeverity === 'alerta'
                  ? 'text-amber-800'
                  : 'text-emerald-700'
              }`}
            >
              {profile.habitBadgeLabel}
            </p>
            <p className="text-[10px] text-slate-500 tabular-nums">
              {profile.paidEarlyCount} adiant. · {profile.paidOnTimeCount} em dia ·{' '}
              {profile.paidLateCount} atras.
            </p>
          </div>

          {/* Curva ABC */}
          <div className="bg-white border border-slate-200 rounded-xl p-2 space-y-0.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Curva ABC &amp; Score
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  clientAbcEntry?.abcClass === 'A'
                    ? 'bg-emerald-100 text-emerald-800'
                    : clientAbcEntry?.abcClass === 'B'
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                Classe {clientAbcEntry?.abcClass || '—'}
              </span>
              <span className="text-xs font-bold text-slate-900 font-mono tabular-nums">
                {profile.punctualityScore}/100
              </span>
            </div>
            <p className="text-[10px] text-slate-500 tabular-nums">
              Fator ABC: {profile.punctualityMultiplier.toFixed(2)}x sobre receita
            </p>
          </div>
        </div>

        {/* Inline Enrollment Payment Panel */}
        {showEnrollmentForm && profile.enrollmentStatus !== 'Pago' && (
          <form
            onSubmit={handleConfirmEnrollmentPayment}
            className="no-print mx-4 mt-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 space-y-2 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-indigo-950 text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  Registrar Pagamento da Matrícula
                </h4>
                <p className="text-[11px] text-indigo-800/80">
                  Diferente das mensalidades em boleto, a matrícula costuma ser paga via Pix, cartão ou dinheiro.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrollmentForm(false)}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
              >
                Cancelar
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Forma de Pagamento da Matrícula
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['Pix', 'Débito', 'Crédito', 'Dinheiro'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setEnrollmentMethod(opt)}
                      className={`py-2 px-1 rounded-lg border text-[11px] font-bold transition ${
                        enrollmentMethod === opt
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={enrollmentAmount}
                  onChange={(e) => setEnrollmentAmount(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                  required
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Data
                </label>
                <input
                  type="date"
                  value={enrollmentPaidDate}
                  onChange={(e) => setEnrollmentPaidDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                  required
                />
              </div>

              <div className="md:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition flex items-center justify-center gap-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Confirmar Matrícula</span>
                </button>
              </div>
            </div>

            {financialAccounts.filter((a) => a.type !== 'cartao_credito').length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Conta / Caixa:
                </label>
                <select
                  value={contaId}
                  onChange={(e) => setContaId(e.target.value)}
                  className="text-xs rounded-lg border border-slate-300 px-2.5 py-1 bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  {financialAccounts
                    .filter((a) => a.type !== 'cartao_credito')
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.nome || acc.label || acc.name} (Saldo: R$ {(acc.saldo ?? 0).toFixed(2)})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </form>
        )}

        {/* Alerta de Atraso Recorrente / Inadimplência */}
        {showAlertBanner && (
          <div
            className={`no-print mx-4 mt-2 rounded-xl border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              profile.habitSeverity === 'critico'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <AlertTriangle
                className={`w-3.5 h-3.5 shrink-0 ${
                  profile.habitSeverity === 'critico' ? 'text-rose-600' : 'text-amber-600'
                }`}
              />
              <div className="flex flex-wrap items-baseline gap-x-2 min-w-0">
                <span className="font-bold">{profile.habitAlertTitle}</span>
                <span className="opacity-90 text-[11px]">{profile.habitAlertMessage}</span>
              </div>
            </div>
            {profile.recommendedAdvanceDays > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white/80 border border-current/20 text-[10px] font-bold uppercase tracking-wide shrink-0 tabular-nums">
                Cobrar {profile.recommendedAdvanceDays}d antes
              </span>
            )}
          </div>
        )}

        {/* View Toggle: Espelho Atual vs Histórico Completo */}
        <div className="no-print px-4 pt-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
          <div className="inline-flex bg-slate-100 p-0.5 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setActiveView('atual')}
              className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                activeView === 'atual'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Espelho Atual ({activeBillet.referenceMonth})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('historico')}
              className={`px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition ${
                activeView === 'historico'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Todo o Histórico ({profile.entries.length})</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-500 tabular-nums">
            Total pago: <strong className="text-emerald-700 font-mono">R$ {profile.totalPaidAmount.toFixed(2)}</strong>
            {' · '}
            Contratado: <strong className="text-slate-800 font-mono">R$ {profile.totalContractedAmount.toFixed(2)}</strong>
          </div>
        </div>

        {/* VIEW 1: PRINTABLE CURRENT BILLET (Compact single-screen layout, no barcode) */}
        {activeView === 'atual' && (
          <div className="printable-area px-5 py-3 space-y-2.5 bg-white text-slate-800 font-sans">
            <div className="no-print flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>
                <strong>Somente leitura e acompanhamento:</strong> os boletos não são emitidos no sistema. Use esta tela para conferência e registro manual de recebimento.
              </span>
            </div>

            {/* Header Bank Row */}
            <div className="border-b-2 border-slate-900 pb-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center space-x-2.5">
                <div className="px-2.5 py-0.5 bg-amber-500 font-bold text-white rounded text-base tracking-wider">
                  237-2
                </div>
                {activeBillet.billetNumber && (
                  <span className="text-xs font-mono font-bold text-slate-700 tracking-wider">
                    {activeBillet.billetNumber}
                  </span>
                )}
              </div>
              <div className="text-right leading-tight">
                <span className="text-[10px] text-slate-500 block">Vencimento</span>
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {formatDateBRL(activeBillet.dueDate)}
                </span>
              </div>
            </div>

            {/* Details Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-300 rounded-md divide-y md:divide-y-0 md:divide-x divide-slate-300 text-xs">
              <div className="p-2.5 space-y-0.5">
                <span className="text-[10px] text-slate-500 font-medium block">Beneficiário</span>
                <p className="font-semibold text-slate-800">
                  {schoolInfo?.name || 'GUIE - Instituição de Ensino'}
                </p>
                {schoolInfo?.cnpj && <p className="text-slate-600 text-[11px]">CNPJ: {schoolInfo.cnpj}</p>}
                {(schoolInfo?.address || schoolInfo?.city) && (
                  <p className="text-slate-600 text-[11px] leading-snug">
                    {[schoolInfo.address, schoolInfo.city, schoolInfo.state]
                      .filter(Boolean)
                      .join(' - ')}
                  </p>
                )}
              </div>
              <div className="p-2.5 space-y-0.5">
                <span className="text-[10px] text-slate-500 font-medium block">Dados do Pagador</span>
                <p className="font-semibold text-slate-800">{activeBillet.studentName}</p>
                <p className="text-slate-600 text-[11px]">CPF: {activeBillet.studentCpf || 'Não informado'}</p>
                <p className="text-slate-600 text-[11px]">
                  Turma: {activeBillet.className || '—'}
                  {activeBillet.courseName ? ` (${activeBillet.courseName})` : ''}
                </p>
              </div>
              <div className="p-2.5 space-y-0.5 bg-slate-50">
                <span className="text-[10px] text-slate-500 font-medium block">Valor do Documento</span>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums leading-tight">
                  R$ {activeBillet.amount.toFixed(2)}
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <span className="text-slate-500 text-[11px]">Status:</span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                      displayStatus === 'Pago'
                        ? 'bg-emerald-100 text-emerald-800'
                        : displayStatus === 'Vencido'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {displayStatus}
                  </span>
                </div>
                {activeBillet.paidDate && (
                  <p className="text-emerald-700 text-[11px] tabular-nums">
                    Pago em {formatDateBRL(activeBillet.paidDate)} via {activeBillet.paymentMethod}
                  </p>
                )}
              </div>
            </div>

            {/* Pix & Instructions (compact, no barcode) */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 border border-dashed border-slate-300 rounded-lg p-3 bg-slate-50 items-center">
              <div className="md:col-span-3 space-y-1 text-[11px]">
                <h4 className="font-bold text-slate-800 uppercase tracking-wide text-xs">
                  Instruções de Pagamento
                </h4>
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600 leading-snug">
                  <li>Pagável em qualquer agência bancária ou internet banking até o vencimento.</li>
                  <li>Após o vencimento, cobrar multa de 2% e juros de mora de 0,033% ao dia.</li>
                  <li>Pague instantaneamente via PIX apontando a câmera do celular para o QR Code ao lado.</li>
                  <li>
                    Dúvidas? Entre em contato com a secretaria da escola
                    {schoolInfo?.phone ? ` pelo fone ${schoolInfo.phone}` : ''}.
                  </li>
                </ul>
              </div>
              <div className="flex flex-col items-center justify-center p-2 bg-white rounded border border-slate-200">
                <div className="w-16 h-16 bg-slate-100 rounded flex items-center justify-center border border-slate-300">
                  <QrCode className="w-12 h-12 text-slate-800" />
                </div>
                <span className="text-[10px] font-bold text-slate-600 mt-1 text-center leading-tight">
                  PIX / QR Demonstrativo
                </span>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: FULL PAYMENT HISTORY & BEHAVIOR */}
        {activeView === 'historico' && (
          <div className="no-print px-4 py-2.5 space-y-2.5">
            {/* Punctuality Points Breakdown */}
            <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5">
                <Award className="w-5 h-5 text-indigo-600 shrink-0" />
                <div>
                  <p className="font-bold text-slate-900">
                    Pontuação de Pontualidade (Curva ABC): {profile.punctualityScore}/100 pts
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Base {profile.punctualityPointsBreakdown.base}
                    {profile.punctualityPointsBreakdown.earlyBonus > 0
                      ? ` · +${profile.punctualityPointsBreakdown.earlyBonus} adiantados`
                      : ''}
                    {profile.punctualityPointsBreakdown.onTimeBonus > 0
                      ? ` · +${profile.punctualityPointsBreakdown.onTimeBonus} em dia`
                      : ''}
                    {profile.punctualityPointsBreakdown.zeroLateBonus > 0
                      ? ` · +${profile.punctualityPointsBreakdown.zeroLateBonus} sem atrasos`
                      : ''}
                    {profile.punctualityPointsBreakdown.paidLatePenalty > 0
                      ? ` · -${profile.punctualityPointsBreakdown.paidLatePenalty} pagos atrasado`
                      : ''}
                    {profile.punctualityPointsBreakdown.overduePenalty > 0
                      ? ` · -${profile.punctualityPointsBreakdown.overduePenalty} em aberto`
                      : ''}
                    {profile.punctualityPointsBreakdown.enrollmentPenalty > 0
                      ? ` · -${profile.punctualityPointsBreakdown.enrollmentPenalty} matr. vencida`
                      : ''}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-white border border-indigo-200 rounded-full px-3 py-1 tabular-nums">
                <TrendingUp className="w-3.5 h-3.5" />
                Multiplicador {profile.punctualityMultiplier.toFixed(2)}x
              </span>
            </div>

            {/* Multi-select toolbar & single check for past paid months */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                Marque os meses anteriores já pagos e confirme todos com um único clique.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {unpaidPastEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSelectPastPending}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 font-semibold text-[11px] inline-flex items-center gap-1.5 transition"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Selecionar anteriores pendentes ({unpaidPastEntries.length})</span>
                  </button>
                )}
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:bg-slate-100 font-medium text-[11px] transition"
                  >
                    Limpar seleção
                  </button>
                )}
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-emerald-950 font-bold tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {selectedIds.length} boleto(s) selecionado(s) · R$ {selectedTotal.toFixed(2)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={batchMethod}
                    onChange={(e) => setBatchMethod(e.target.value as any)}
                    className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    title="Forma de pagamento das mensalidades selecionadas"
                  >
                    <option value="Boleto">Forma: Boleto</option>
                    <option value="Pix">Forma: Pix</option>
                    <option value="Débito">Forma: Débito</option>
                    <option value="Crédito">Forma: Crédito</option>
                    <option value="Dinheiro">Forma: Dinheiro</option>
                  </select>

                  <select
                    value={batchDateMode}
                    onChange={(e) => setBatchDateMode(e.target.value as any)}
                    className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    title="Data a registrar nos boletos pagos em lote"
                  >
                    <option value="due_date">Na data do vencimento (mantém ABC)</option>
                    <option value="today">Data de hoje</option>
                    <option value="custom">Data específica</option>
                  </select>

                  {batchDateMode === 'custom' && (
                    <input
                      type="date"
                      value={batchCustomDate}
                      onChange={(e) => setBatchCustomDate(e.target.value)}
                      className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  )}

                  <button
                    type="button"
                    onClick={handleBatchConfirm}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1.5 shadow-2xs transition"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Marcar como Pagos</span>
                  </button>
                </div>
              </div>
            )}

            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="overflow-x-auto max-h-[280px]">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500 sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2.5 w-9 text-center">
                        {unpaidEntries.length > 0 && (
                          <input
                            type="checkbox"
                            checked={allUnpaidSelected}
                            onChange={handleSelectAllUnpaid}
                            aria-label="Selecionar todos os boletos pendentes"
                            className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                        )}
                      </th>
                      <th className="px-3.5 py-2.5">Competência / Tipo</th>
                      <th className="px-3.5 py-2.5">Vencimento</th>
                      <th className="px-3.5 py-2.5 text-right">Valor</th>
                      <th className="px-3.5 py-2.5">Pagamento</th>
                      <th className="px-3.5 py-2.5">Comportamento</th>
                      <th className="px-3.5 py-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.entries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-400">
                          Nenhum boleto registrado para este aluno.
                        </td>
                      </tr>
                    ) : (
                      profile.entries.map((entry) => {
                        const isSelected = entry.billet.id === activeBillet.id;
                        const isChecked = selectedIds.includes(entry.billet.id);
                        const canCheck =
                          entry.billet.status !== 'Pago' && entry.billet.status !== 'Cancelado';
                        return (
                          <tr
                            key={entry.billet.id}
                            className={`transition ${
                              isChecked
                                ? 'bg-emerald-50/70'
                                : isSelected
                                ? 'bg-indigo-50/70'
                                : entry.behavior === 'atrasado'
                                ? 'bg-rose-50/40 hover:bg-rose-50/70'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3 py-2.5 text-center">
                              {canCheck ? (
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelectBillet(entry.billet.id)}
                                  aria-label={`Selecionar boleto ${entry.billet.referenceMonth}`}
                                  className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                                />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 inline-block" />
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-900">
                                  {entry.billet.referenceMonth}
                                </span>
                                {entry.isEnrollment && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[9px] font-bold uppercase">
                                    Matrícula
                                  </span>
                                )}
                                {isSelected && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[9px] font-bold uppercase">
                                    Atual
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-700">
                              {formatDateBRL(entry.dueDateIso || entry.billet.dueDate)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                              R$ {(entry.billet.paidAmount || entry.billet.amount).toFixed(2)}
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600 tabular-nums">
                              {entry.paidDateIso ? (
                                <span>
                                  {formatDateBRL(entry.paidDateIso)}
                                  {entry.billet.paymentMethod
                                    ? ` · ${entry.billet.paymentMethod}`
                                    : ''}
                                </span>
                              ) : (
                                <span className="text-slate-400">Em aberto</span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  entry.behavior === 'pago_adiantado'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : entry.behavior === 'pago_em_dia'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : entry.behavior === 'pago_atrasado'
                                    ? 'bg-amber-100 text-amber-800'
                                    : entry.behavior === 'atrasado'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {entry.behavior === 'pago_adiantado' ||
                                entry.behavior === 'pago_em_dia' ? (
                                  <ShieldCheck className="w-3 h-3" />
                                ) : entry.behavior === 'atrasado' ||
                                  entry.behavior === 'pago_atrasado' ? (
                                  <AlertTriangle className="w-3 h-3" />
                                ) : (
                                  <Clock className="w-3 h-3" />
                                )}
                                {entry.behaviorLabel}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleSwitchBillet(entry.billet)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-800 font-semibold text-[11px] transition"
                              >
                                {entry.billet.status === 'Pago' ? 'Ver espelho' : 'Detalhes / Baixar'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        </div>
        {/* Action Footer (Non-Printable) */}
        <div className="no-print shrink-0 px-5 py-2.5 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            Identificador do Boleto:{' '}
            <span className="font-mono font-medium">{activeBillet.id}</span>
          </div>

          <div className="flex items-center space-x-2">
            {activeBillet.status !== 'Pago' && !showWriteOffForm && (
              <button
                type="button"
                onClick={() => setShowWriteOffForm(true)}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium text-xs flex items-center space-x-1.5 shadow-sm transition"
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Dar Baixa (Registrar Pagamento)</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium transition"
            >
              Fechar
            </button>
          </div>
        </div>

        {/* Quick Write-Off Form Drawer */}
        {showWriteOffForm && (
          <div className="no-print shrink-0 border-t border-emerald-200 bg-emerald-50/70 p-4 animate-in fade-in slide-in-from-bottom-2">
            <form onSubmit={handleConfirmWriteOff} className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-emerald-900 text-sm flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  Confirmar Baixa de Boleto ({activeBillet.referenceMonth})
                </h4>
                <button
                  type="button"
                  onClick={() => setShowWriteOffForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Forma de Pagamento (mensalidades normalmente são Boleto)
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as any)}
                    className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="Boleto">Boleto Bancário (Mensalidade)</option>
                    <option value="Pix">PIX Instantâneo</option>
                    <option value="Cartão">Cartão de Crédito / Débito</option>
                    <option value="Dinheiro">Dinheiro em Espécie (Caixa da Secretaria)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Valor Recebido (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white focus:ring-2 focus:ring-emerald-500 outline-none font-semibold"
                    required
                  />
                </div>
              </div>

              {financialAccounts.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Conta / Caixa de Destino
                  </label>
                  <select
                    value={contaId}
                    onChange={(e) => setContaId(e.target.value)}
                    className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    {financialAccounts
                      .filter((a) => a.type !== 'cartao_credito')
                      .map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.nome || acc.label || acc.name} (Saldo: R${' '}
                          {(acc.saldo ?? 0).toFixed(2)})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWriteOffForm(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded"
                >
                  Voltar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium shadow-sm transition"
                >
                  Confirmar Baixa e Registrar Receita
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
