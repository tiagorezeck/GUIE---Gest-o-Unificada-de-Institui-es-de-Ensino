import React, { useState } from 'react';
import { FinancialAccount, Transaction } from '../../types';
import { X, CreditCard, Calendar, CheckCircle2, DollarSign, ArrowRight, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  cardAccount: FinancialAccount | null;
  bankAccounts: FinancialAccount[];
  transactions: Transaction[];
  onSettleInvoice: (cardId: string, sourceAccountId: string, amount: number, date: string) => void;
}

export const CreditCardInvoiceModal: React.FC<Props> = ({
  isOpen,
  onClose,
  cardAccount,
  bankAccounts,
  transactions,
  onSettleInvoice,
}) => {
  const [sourceAccountId, setSourceAccountId] = useState<string>(
    bankAccounts.find((b) => b.type === 'corrente')?.id || bankAccounts[0]?.id || ''
  );
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [customAmount, setCustomAmount] = useState<string>('');
  const [showConfirm, setShowConfirm] = useState(false);

  if (!isOpen || !cardAccount) return null;

  const currentDebt = Math.abs(cardAccount.saldo || 0);
  const limit = cardAccount.creditLimit || 15000;
  const available = Math.max(0, limit - currentDebt);
  const percentUsed = limit > 0 ? Math.min(100, (currentDebt / limit) * 100) : 0;

  // Filter transactions for this card
  const cardTxs = transactions.filter((t) => t.contaId === cardAccount.id || t.paymentMethod?.toLowerCase().includes('cartão'));

  const amountToPay = customAmount ? parseFloat(customAmount) : currentDebt;

  const handleExecutePayment = () => {
    if (!sourceAccountId) {
      toast.warning('Selecione uma conta bancária de débito para liquidar a fatura.');
      return;
    }
    if (amountToPay <= 0) {
      toast.warning('O valor a pagar deve ser maior que zero.');
      return;
    }
    onSettleInvoice(cardAccount.id, sourceAccountId, amountToPay, paymentDate);
    setShowConfirm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <CreditCard size={20} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{cardAccount.nome || cardAccount.label}</h3>
              <p className="text-xs text-slate-500">
                {cardAccount.institution || cardAccount.banco} • Cartão Corporativo
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Card Status & Cycle Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Fatura Atual</span>
              <p className="text-xl font-bold text-rose-600 tabular-nums mt-1">
                R$ {currentDebt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <span className="text-[10px] text-slate-500">Saldo devedor em aberto</span>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Limite Total</span>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                R$ {limit.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <div className="w-full bg-slate-200 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className={`h-1.5 rounded-full ${percentUsed > 80 ? 'bg-rose-500' : 'bg-indigo-600'}`}
                  style={{ width: `${percentUsed}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-500 mt-1 block">
                Disponível: R$ {available.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Ciclo da Fatura</span>
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Melhor dia:</span>
                  <span className="font-semibold text-slate-900">Dia {cardAccount.closingDay || 25}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Vencimento:</span>
                  <span className="font-semibold text-rose-600">Dia {cardAccount.dueDay || 5}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Settle Invoice Section */}
          <div className="bg-indigo-50/50 rounded-2xl p-4 border border-indigo-100 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-indigo-600" />
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Liquidação / Pagamento da Fatura
                </h4>
              </div>
              <span className="text-xs font-medium text-indigo-700">Baixa automática em conta</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Debitar da Conta</label>
                <select
                  value={sourceAccountId}
                  onChange={(e) => setSourceAccountId(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-300 px-2.5 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {bankAccounts
                    .filter((b) => b.id !== cardAccount.id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nome || b.label} (Saldo: R$ {(b.saldo || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Data do Pagamento</label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-300 px-2.5 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Valor a Liquidar (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder={currentDebt.toFixed(2)}
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-300 px-2.5 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleExecutePayment}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition flex items-center gap-1.5 shadow-xs"
              >
                <CheckCircle2 size={14} />
                Confirmar Liquidação de R$ {amountToPay.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </button>
            </div>
          </div>

          {/* Transactions on Card */}
          <div>
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">
              Lançamentos & Compras no Cartão
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
              {cardTxs.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Nenhum lançamento recente encontrado para este cartão corporativo.
                </div>
              ) : (
                cardTxs.map((tx) => (
                  <div key={tx.id} className="p-3 flex items-center justify-between hover:bg-slate-50 transition text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{tx.description}</p>
                      <span className="text-[11px] text-slate-500">
                        {tx.date} • {tx.category}
                      </span>
                    </div>
                    <span className="font-bold text-rose-600 tabular-nums">
                      - R$ {tx.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-xl transition"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
