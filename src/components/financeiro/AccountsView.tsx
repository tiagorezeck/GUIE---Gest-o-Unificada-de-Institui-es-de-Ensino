import React, { useState } from 'react';
import { FinancialAccount, Transaction } from '../../types';
import {
  Landmark,
  CreditCard,
  Wallet,
  Vault,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  MoreVertical,
  CheckCircle,
  FileText,
  Trash2,
  Edit2,
  DollarSign,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { ConfirmDialog } from '../shared/ConfirmDialog';

interface Props {
  accounts: FinancialAccount[];
  transactions: Transaction[];
  onSaveAccount: (account: FinancialAccount) => void;
  onRemoveAccount: (id: string) => void;
  onOpenInvoiceModal: (account: FinancialAccount) => void;
  onOpenReconciliationModal: (account: FinancialAccount) => void;
  onOpenPlanoContas: () => void;
  onOpenMetas: () => void;
}

export const AccountsView: React.FC<Props> = ({
  accounts,
  transactions,
  onSaveAccount,
  onRemoveAccount,
  onOpenInvoiceModal,
  onOpenReconciliationModal,
  onOpenPlanoContas,
  onOpenMetas,
}) => {
  const [filterType, setFilterType] = useState<string>('todos');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [accountPendingDelete, setAccountPendingDelete] = useState<FinancialAccount | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [type, setType] = useState<FinancialAccount['type']>('corrente');
  const [institution, setInstitution] = useState('Itaú Empresas');
  const [agency, setAgency] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [saldo, setSaldo] = useState<number>(0);
  const [pixKey, setPixKey] = useState('');
  const [creditLimit, setCreditLimit] = useState<number>(10000);
  const [closingDay, setClosingDay] = useState<number>(25);
  const [dueDay, setDueDay] = useState<number>(5);
  const [color, setColor] = useState('#4f46e5');

  // Calculate totals
  const totalBancos = accounts
    .filter((a) => a.type === 'corrente' || a.type === 'poupanca' || a.type === 'investimento')
    .reduce((sum, a) => sum + (a.saldo || 0), 0);

  const totalEspecie = accounts
    .filter((a) => a.type === 'carteira' || a.type === 'cofre')
    .reduce((sum, a) => sum + (a.saldo || 0), 0);

  const totalCartoesFatura = accounts
    .filter((a) => a.type === 'cartao_credito')
    .reduce((sum, a) => sum + Math.abs(a.saldo || 0), 0);

  const saldoLiquidoDisponivel = totalBancos + totalEspecie;

  const handleOpenEdit = (acc: FinancialAccount) => {
    setEditingAccount(acc);
    setName(acc.nome || acc.label || acc.name || '');
    setType(acc.type);
    setInstitution(acc.institution || acc.banco || '');
    setAgency(acc.agency || '');
    setAccountNumber(acc.accountNumber || '');
    setSaldo(acc.saldo ?? acc.initialBalance ?? 0);
    setPixKey(acc.pixKey || '');
    setCreditLimit(acc.creditLimit || 10000);
    setClosingDay(acc.closingDay || 25);
    setDueDay(acc.dueDay || 5);
    setColor(acc.color || '#4f46e5');
    setIsModalOpen(true);
  };

  const handleOpenNew = () => {
    setEditingAccount(null);
    setName('');
    setType('corrente');
    setInstitution('Banco Inter PJ');
    setAgency('0001');
    setAccountNumber('');
    setSaldo(0);
    setPixKey('');
    setCreditLimit(15000);
    setClosingDay(25);
    setDueDay(5);
    setColor('#ff7a00');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const acc: FinancialAccount = {
      id: editingAccount ? editingAccount.id : `acc-${Date.now()}`,
      name: name.trim(),
      label: name.trim(),
      nome: name.trim(),
      type,
      institution: institution.trim(),
      banco: institution.trim(),
      agency: agency.trim() || undefined,
      accountNumber: accountNumber.trim() || undefined,
      saldo: Number(saldo),
      initialBalance: Number(saldo),
      pixKey: pixKey.trim() || undefined,
      creditLimit: type === 'cartao_credito' ? Number(creditLimit) : undefined,
      closingDay: type === 'cartao_credito' ? Number(closingDay) : undefined,
      dueDay: type === 'cartao_credito' ? Number(dueDay) : undefined,
      color,
    };
    onSaveAccount(acc);
    setIsModalOpen(false);
  };

  const filteredAccounts = accounts.filter((a) => {
    if (filterType === 'todos') return true;
    if (filterType === 'bancos') return a.type === 'corrente' || a.type === 'poupanca' || a.type === 'investimento';
    if (filterType === 'especie') return a.type === 'carteira' || a.type === 'cofre';
    if (filterType === 'cartoes') return a.type === 'cartao_credito';
    return true;
  });

  const getAccountIcon = (accType: string) => {
    switch (accType) {
      case 'carteira':
        return <Wallet size={18} />;
      case 'cofre':
        return <Vault size={18} />;
      case 'cartao_credito':
        return <CreditCard size={18} />;
      default:
        return <Landmark size={18} />;
    }
  };

  const getAccountTypeLabel = (accType: string) => {
    switch (accType) {
      case 'corrente':
        return 'Conta Corrente PJ';
      case 'carteira':
        return 'Caixa Balcão (Secretaria)';
      case 'cofre':
        return 'Cofre Tesouraria';
      case 'cartao_credito':
        return 'Cartão de Crédito PJ';
      case 'investimento':
        return 'Aplicação Financeira';
      default:
        return 'Outra Conta';
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 Summary Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Bancos */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-semibold uppercase tracking-wider">Disponível em Bancos</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Landmark size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            R$ {totalBancos.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Itaú PJ, Inter PJ & Contas Bancárias</div>
        </div>

        {/* Total em Espécie */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-semibold uppercase tracking-wider">Dinheiro em Espécie</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Wallet size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-700 tabular-nums">
            R$ {totalEspecie.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Caixa da Secretaria & Cofre Físico</div>
        </div>

        {/* Fatura Aberta Cartão */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
            <span className="font-semibold uppercase tracking-wider">Fatura de Cartões</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <CreditCard size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-rose-600 tabular-nums">
            R$ {totalCartoesFatura.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Total a liquidar neste ciclo</div>
        </div>

        {/* Saldo Líquido Imediato */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
            <span className="font-semibold uppercase tracking-wider">Saldo Total Disponível</span>
            <div className="w-8 h-8 rounded-xl bg-slate-800 text-emerald-400 flex items-center justify-center">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-400 tabular-nums">
            R$ {saldoLiquidoDisponivel.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Caixas + Bancos (Líquido Imediato)</div>
        </div>
      </div>

      {/* Action Bar & Filter */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
          <button
            onClick={() => setFilterType('todos')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition ${
              filterType === 'todos' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todas ({accounts.length})
          </button>
          <button
            onClick={() => setFilterType('bancos')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition ${
              filterType === 'bancos' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Bancos & Contas
          </button>
          <button
            onClick={() => setFilterType('especie')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition ${
              filterType === 'especie' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Caixa & Cofre
          </button>
          <button
            onClick={() => setFilterType('cartoes')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition ${
              filterType === 'cartoes' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Cartões Corporativos
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={onOpenPlanoContas}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5"
          >
            <FileText size={14} className="text-indigo-600" />
            <span>Plano de Contas</span>
          </button>

          <button
            onClick={onOpenMetas}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5"
          >
            <CheckCircle size={14} className="text-teal-600" />
            <span>Metas EBITDA</span>
          </button>

          <button
            onClick={handleOpenNew}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition flex items-center gap-1.5 shadow-xs shrink-0"
          >
            <Plus size={14} />
            <span>Nova Conta</span>
          </button>
        </div>
      </div>

      {/* Account Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredAccounts.map((acc) => {
          const isCard = acc.type === 'cartao_credito';
          const saldoNum = acc.saldo || 0;

          return (
            <div
              key={acc.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold shadow-xs shrink-0"
                      style={{ backgroundColor: acc.color || '#4f46e5' }}
                    >
                      {getAccountIcon(acc.type)}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 leading-tight">
                        {acc.nome || acc.label || acc.name}
                      </h4>
                      <p className="text-[11px] text-slate-500">{acc.institution || acc.banco}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(acc)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition"
                      title="Editar Conta"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      onClick={() => setAccountPendingDelete(acc)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      title="Remover Conta"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 mb-4 text-xs text-slate-600">
                  <div className="flex justify-between py-0.5 border-b border-slate-100">
                    <span className="text-slate-500">Tipo:</span>
                    <span className="font-medium text-slate-800">{getAccountTypeLabel(acc.type)}</span>
                  </div>

                  {acc.agency && acc.accountNumber && (
                    <div className="flex justify-between py-0.5 border-b border-slate-100 font-mono text-[11px]">
                      <span className="text-slate-500">Ag / Conta:</span>
                      <span className="font-medium text-slate-800">
                        {acc.agency} / {acc.accountNumber}
                      </span>
                    </div>
                  )}

                  {acc.pixKey && (
                    <div className="flex justify-between py-0.5 border-b border-slate-100 text-[11px]">
                      <span className="text-slate-500">Chave PIX:</span>
                      <span className="font-mono text-slate-700 truncate max-w-[170px]">{acc.pixKey}</span>
                    </div>
                  )}

                  {isCard && (
                    <div className="flex justify-between py-0.5 border-b border-slate-100 text-[11px]">
                      <span className="text-slate-500">Vencimento:</span>
                      <span className="font-semibold text-rose-600">Todo dia {acc.dueDay || 5}</span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-slate-500">
                    {isCard ? 'Fatura Atual:' : 'Saldo Disponível:'}
                  </span>
                  <span
                    className={`text-lg font-bold tabular-nums ${
                      isCard
                        ? 'text-rose-600'
                        : saldoNum >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-600'
                    }`}
                  >
                    R$ {Math.abs(saldoNum).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {isCard ? (
                  <button
                    onClick={() => onOpenInvoiceModal(acc)}
                    className="w-full py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition flex items-center justify-center gap-1.5"
                  >
                    <CreditCard size={14} />
                    <span>Ver Fatura & Liquidar</span>
                  </button>
                ) : (
                  <button
                    onClick={() => onOpenReconciliationModal(acc)}
                    className="w-full py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition flex items-center justify-center gap-1.5"
                  >
                    <Landmark size={14} />
                    <span>Conciliação OFX</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Nova / Editar Conta */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingAccount ? 'Editar Conta Financeira' : 'Cadastrar Nova Conta Financeira'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome / Apelido da Conta</label>
                <input
                  type="text"
                  placeholder="Ex: Itaú Conta Movimento PJ"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo de Conta</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="corrente">Conta Corrente PJ</option>
                    <option value="carteira">Caixa Balcão (Secretaria)</option>
                    <option value="cofre">Cofre Tesouraria</option>
                    <option value="cartao_credito">Cartão Corporativo</option>
                    <option value="investimento">Aplicação Financeira</option>
                    <option value="poupanca">Poupança</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Instituição / Banco</label>
                  <input
                    type="text"
                    placeholder="Ex: Itaú, Inter, Caixa"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    required
                  />
                </div>
              </div>

              {type !== 'carteira' && type !== 'cofre' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Agência</label>
                    <input
                      type="text"
                      placeholder="Ex: 0001"
                      value={agency}
                      onChange={(e) => setAgency(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Número da Conta</label>
                    <input
                      type="text"
                      placeholder="Ex: 12345-6"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {type === 'cartao_credito' ? 'Fatura Atual (R$)' : 'Saldo Atual (R$)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={saldo}
                    onChange={(e) => setSaldo(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cor do Card</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="w-full h-9 rounded-xl border border-slate-300 p-1 cursor-pointer bg-white"
                  />
                </div>
              </div>

              {type === 'cartao_credito' ? (
                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Limite (R$)</label>
                    <input
                      type="number"
                      value={creditLimit}
                      onChange={(e) => setCreditLimit(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Fechamento</label>
                    <input
                      type="number"
                      value={closingDay}
                      onChange={(e) => setClosingDay(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Vencimento</label>
                    <input
                      type="number"
                      value={dueDay}
                      onChange={(e) => setDueDay(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chave PIX da Instituição</label>
                  <input
                    type="text"
                    placeholder="CNPJ, E-mail ou Telefone da Escola"
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs"
                >
                  Salvar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(accountPendingDelete)}
        title="Remover conta financeira"
        message={
          accountPendingDelete
            ? `Deseja remover a conta "${accountPendingDelete.nome || accountPendingDelete.label}"?`
            : ''
        }
        confirmLabel="Remover"
        variant="danger"
        onConfirm={() => {
          if (accountPendingDelete) onRemoveAccount(accountPendingDelete.id);
          setAccountPendingDelete(null);
        }}
        onCancel={() => setAccountPendingDelete(null)}
      />
    </div>
  );
};
