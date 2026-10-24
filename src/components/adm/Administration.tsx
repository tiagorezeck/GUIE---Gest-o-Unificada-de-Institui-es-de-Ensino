import React, { useState } from 'react';
import {
  Home,
  FileText,
  DollarSign,
  CreditCard,
  PlusCircle,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  AlertTriangle,
  Printer,
  Eye,
  Filter,
  Search,
} from 'lucide-react';
import {
  Billet,
  Transaction,
  Contract,
  Student,
  SchoolInfo,
} from '../../types';

interface Props {
  billets: Billet[];
  transactions: Transaction[];
  contracts: Contract[];
  students: Student[];
  schoolInfo: SchoolInfo;
  onOpenBillet: (billet: Billet) => void;
  onOpenContract: (contract: Contract) => void;
  onWriteOffBillet: (billetId: string, method: 'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro', amount: number) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
}

export const Administration: React.FC<Props> = ({
  billets,
  transactions,
  contracts,
  students,
  schoolInfo,
  onOpenBillet,
  onOpenContract,
  onWriteOffBillet,
  onAddTransaction,
}) => {
  const [activeTab, setActiveTab] = useState<number>(3); // Default to Boletos / Baixa as requested often
  const [billetFilter, setBilletFilter] = useState<'Todos' | 'Aberto' | 'Pago' | 'Vencido'>('Todos');
  const [billetSearch, setBilletSearch] = useState('');

  // Transaction form state
  const [showAddTxModal, setShowAddTxModal] = useState(false);
  const [txType, setTxType] = useState<'receita' | 'despesa'>('despesa');
  const [txDesc, setTxDesc] = useState('');
  const [txCat, setTxCat] = useState('Instalações');
  const [txAmount, setTxAmount] = useState<number>(150);
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txMethod, setTxMethod] = useState('PIX');

  // Financial calculations
  const totalReceitas = transactions
    .filter((t) => t.type === 'receita')
    .reduce((acc, t) => acc + t.amount, 0);

  const totalDespesas = transactions
    .filter((t) => t.type === 'despesa')
    .reduce((acc, t) => acc + t.amount, 0);

  const saldoLiquido = totalReceitas - totalDespesas;

  const totalEmAberto = billets
    .filter((b) => b.status === 'Aberto')
    .reduce((acc, b) => acc + b.amount, 0);

  const totalVencido = billets
    .filter((b) => b.status === 'Vencido')
    .reduce((acc, b) => acc + b.amount, 0);

  const totalPago = billets
    .filter((b) => b.status === 'Pago')
    .reduce((acc, b) => acc + (b.paidAmount || b.amount), 0);

  // Filtered Billets
  const filteredBillets = billets.filter((b) => {
    const matchesFilter = billetFilter === 'Todos' || b.status === billetFilter;
    const matchesSearch =
      b.studentName.toLowerCase().includes(billetSearch.toLowerCase()) ||
      b.billetNumber.includes(billetSearch) ||
      b.referenceMonth.includes(billetSearch);
    return matchesFilter && matchesSearch;
  });

  const handleCreateTx = (e: React.FormEvent) => {
    e.preventDefault();
    onAddTransaction({
      type: txType,
      description: txDesc,
      category: txCat,
      amount: txAmount,
      date: txDate,
      status: 'Confirmado',
      paymentMethod: txMethod,
    });
    setTxDesc('');
    setShowAddTxModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation: Dashboard, Contratos, Financeiro, Boletos */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-x-auto">
        <div className="flex border-b border-slate-200 min-w-max">
          {[
            { label: 'Dashboard Executivo', icon: Home, idx: 0 },
            { label: 'Contratos de Alunos', icon: FileText, idx: 1, badge: contracts.length },
            { label: 'Fluxo Financeiro', icon: DollarSign, idx: 2 },
            {
              label: 'Baixa de Boletos & Mensalidades',
              icon: CreditCard,
              idx: 3,
              badge: billets.filter((b) => b.status === 'Aberto' || b.status === 'Vencido').length,
              badgeColor: 'bg-rose-500 text-white',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.idx;
            return (
              <button
                key={tab.label}
                onClick={() => setActiveTab(tab.idx)}
                className={`py-3.5 px-6 flex items-center space-x-2 text-xs font-semibold border-b-2 transition ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      tab.badgeColor || 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 0: DASHBOARD EXECUTIVO */}
      {activeTab === 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Receitas Totais</span>
              <p className="text-2xl font-bold text-emerald-600 mt-2">
                R$ {totalReceitas.toFixed(2)}
              </p>
              <p className="text-xs text-slate-400 mt-1">Mensalidades & Matrículas</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Despesas Totais</span>
              <p className="text-2xl font-bold text-rose-600 mt-2">
                R$ {totalDespesas.toFixed(2)}
              </p>
              <p className="text-xs text-slate-400 mt-1">Folha, Aluguel e Serviços</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Resultado Líquido</span>
              <p
                className={`text-2xl font-bold mt-2 ${
                  saldoLiquido >= 0 ? 'text-indigo-600' : 'text-rose-600'
                }`}
              >
                R$ {saldoLiquido.toFixed(2)}
              </p>
              <p className="text-xs text-slate-400 mt-1">Superávit da unidade</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">A Vencer / Atrasados</span>
              <p className="text-2xl font-bold text-amber-600 mt-2">
                R$ {(totalEmAberto + totalVencido).toFixed(2)}
              </p>
              <p className="text-xs text-rose-500 font-semibold mt-1">
                R$ {totalVencido.toFixed(2)} em atraso
              </p>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Saúde Financeira da Escola</h3>
            <p className="text-xs text-slate-500">
              Acompanhamento mensal de inadimplência e cobrança preventiva dos alunos.
            </p>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Boletos Quitados no Mês:</span>
                <span className="text-lg font-bold text-emerald-700">R$ {totalPago.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Inadimplência Atual:</span>
                <span className="text-lg font-bold text-rose-600">
                  {billets.length > 0
                    ? Math.round((billets.filter((b) => b.status === 'Vencido').length / billets.length) * 100)
                    : 0}%
                </span>
              </div>
              <button
                onClick={() => setActiveTab(3)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition"
              >
                Gerenciar e Dar Baixa nos Boletos →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CONTRATOS */}
      {activeTab === 1 && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                Contratos de Matrícula e Prestação de Serviços
              </h3>
              <p className="text-xs text-slate-500">
                Instrumentos jurídicos emitidos e assinados com os alunos da escola.
              </p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                <tr>
                  <th className="p-3">Nº Contrato</th>
                  <th className="p-3">Aluno Contratante</th>
                  <th className="p-3">CPF</th>
                  <th className="p-3">Curso & Turma</th>
                  <th className="p-3">Valor Total</th>
                  <th className="p-3">Parcelamento</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {contracts.map((ct) => (
                  <tr key={ct.id} className="hover:bg-slate-50 transition">
                    <td className="p-3 font-mono font-bold text-slate-900">{ct.contractNumber}</td>
                    <td className="p-3 font-semibold text-slate-900">{ct.studentName}</td>
                    <td className="p-3 text-slate-600">{ct.studentCpf}</td>
                    <td className="p-3">
                      <p className="font-medium text-slate-800">{ct.courseName}</p>
                      <p className="text-[11px] text-slate-400">{ct.className}</p>
                    </td>
                    <td className="p-3 font-bold text-slate-900">
                      R$ {ct.totalAmount.toFixed(2)}
                    </td>
                    <td className="p-3 text-slate-600">
                      {ct.installments}x de R$ {ct.installmentValue.toFixed(2)}
                    </td>
                    <td className="p-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        {ct.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => onOpenContract(ct)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 rounded-lg font-medium inline-flex items-center gap-1.5 transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Contrato</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: FINANCEIRO / FLUXO DE CAIXA */}
      {activeTab === 2 && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-indigo-600" />
                Fluxo de Caixa e Extrato de Lançamentos
              </h3>
              <p className="text-xs text-slate-500">
                Recebimentos de mensalidades e controle de despesas operacionais.
              </p>
            </div>

            <button
              onClick={() => setShowAddTxModal(true)}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-xs transition"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Novo Lançamento</span>
            </button>
          </div>

          <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                <tr>
                  <th className="p-3">Data</th>
                  <th className="p-3">Descrição</th>
                  <th className="p-3">Categoria</th>
                  <th className="p-3">Método</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="p-3 text-slate-600">
                      {new Date(tx.date).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="p-3 font-semibold text-slate-900">{tx.description}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                        {tx.category}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">{tx.paymentMethod}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          tx.type === 'receita'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td
                      className={`p-3 text-right font-bold text-sm ${
                        tx.type === 'receita' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {tx.type === 'receita' ? '+' : '-'} R$ {tx.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BAIXA DE BOLETOS (WriteOffBillets) */}
      {activeTab === 3 && (
        <div className="space-y-6">
          {/* Top Filter Bar */}
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                Baixa de Boletos & Conciliação de Mensalidades
              </h3>
              <p className="text-xs text-slate-500">
                Gerencie cobranças, emita segundas vias e dê baixa em pagamentos recebidos via Pix ou dinheiro.
              </p>
            </div>

            <div className="flex items-center space-x-2 text-xs">
              {(['Todos', 'Aberto', 'Vencido', 'Pago'] as const).map((status) => (
                <button
                  key={status}
                  onClick={() => setBilletFilter(status)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                    billetFilter === status
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Search Row */}
          <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 text-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Buscar por nome do aluno, número do boleto ou mês de referência (ex: 10/2026)..."
                value={billetSearch}
                onChange={(e) => setBilletSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Billets Table */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden text-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                  <tr>
                    <th className="p-3.5">Aluno Pagador</th>
                    <th className="p-3.5">Mês Ref.</th>
                    <th className="p-3.5">Vencimento</th>
                    <th className="p-3.5">Valor</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Pagamento</th>
                    <th className="p-3.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredBillets.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        Nenhum boleto encontrado com este filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredBillets.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50 transition">
                        <td className="p-3.5">
                          <p className="font-bold text-slate-900">{b.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            CPF: {b.studentCpf} • {b.className}
                          </p>
                        </td>

                        <td className="p-3.5 font-semibold text-slate-800">
                          {b.referenceMonth}
                        </td>

                        <td className="p-3.5">
                          {new Date(b.dueDate).toLocaleDateString('pt-BR')}
                        </td>

                        <td className="p-3.5 font-bold text-slate-900 text-sm">
                          R$ {b.amount.toFixed(2)}
                        </td>

                        <td className="p-3.5">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              b.status === 'Pago'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.status === 'Vencido'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>

                        <td className="p-3.5 text-slate-600">
                          {b.paidDate ? (
                            <span className="text-emerald-700 font-medium">
                              {new Date(b.paidDate).toLocaleDateString('pt-BR')} via {b.paymentMethod}
                            </span>
                          ) : (
                            <span className="text-slate-400">Em aberto</span>
                          )}
                        </td>

                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              onClick={() => onOpenBillet(b)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium text-xs flex items-center space-x-1 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{b.status === 'Pago' ? 'Ver Recibo' : 'Dar Baixa / Boleto'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Transaction Modal */}
      {showAddTxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Novo Lançamento Financeiro</h3>
              <button onClick={() => setShowAddTxModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateTx} className="p-6 space-y-4 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTxType('receita')}
                  className={`flex-1 py-2 rounded-lg font-bold border transition ${
                    txType === 'receita'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  + Receita
                </button>
                <button
                  type="button"
                  onClick={() => setTxType('despesa')}
                  className={`flex-1 py-2 rounded-lg font-bold border transition ${
                    txType === 'despesa'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  - Despesa
                </button>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Descrição</label>
                <input
                  type="text"
                  placeholder="Ex: Compra de materiais de limpeza"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Categoria</label>
                  <select
                    value={txCat}
                    onChange={(e) => setTxCat(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="Instalações">Instalações</option>
                    <option value="Serviços">Serviços / Utilidades</option>
                    <option value="Folha de Pagamento">Folha de Pagamento</option>
                    <option value="Material Didático">Material Didático</option>
                    <option value="Mensalidades">Mensalidades</option>
                    <option value="Outros">Outros</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={txAmount}
                    onChange={(e) => setTxAmount(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Data</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Método</label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  >
                    <option value="PIX">PIX</option>
                    <option value="Boleto">Boleto</option>
                    <option value="Cartão">Cartão</option>
                    <option value="Transferência">Transferência</option>
                    <option value="Dinheiro">Dinheiro</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddTxModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Registrar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
