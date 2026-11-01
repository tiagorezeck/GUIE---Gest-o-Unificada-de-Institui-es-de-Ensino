import React, { useState } from 'react';
import { useSchoolStore } from '../../services/store';
import { FinancialAccount, PlanoContaItem, MetaFinanceira, Transaction, ReconciliationItem } from '../../types';
import { Landmark, BookOpen, Target, CreditCard, RefreshCw, Layers } from 'lucide-react';
import { AccountsView } from './AccountsView';
import { PlanoContasTab } from './PlanoContasTab';
import { MetasFinanceirasTab } from './MetasFinanceirasTab';
import { CreditCardInvoiceModal } from './CreditCardInvoiceModal';
import { BankReconciliationView } from './BankReconciliationView';

export function ContasBancarias() {
  const store = useSchoolStore();
  const [activeSubTab, setActiveSubTab] = useState<'contas' | 'plano' | 'metas'>('contas');
  const [invoiceAccount, setInvoiceAccount] = useState<FinancialAccount | null>(null);
  const [isReconciliationOpen, setIsReconciliationOpen] = useState(false);
  const [reconciliationTargetAccount, setReconciliationTargetAccount] = useState<FinancialAccount | null>(null);

  const handleSaveAccount = (account: FinancialAccount) => {
    store.saveFinancialAccount(account);
  };

  const handleRemoveAccount = (id: string) => {
    store.removeFinancialAccount(id);
  };

  const handleSettleInvoice = (
    cardId: string,
    sourceAccountId: string,
    amount: number,
    date: string
  ) => {
    // 1. Deduct from source account
    const sourceAcc = store.financialAccounts.find((a) => a.id === sourceAccountId);
    if (sourceAcc) {
      store.saveFinancialAccount({
        ...sourceAcc,
        saldo: (sourceAcc.saldo || 0) - amount,
      });
    }

    // 2. Clear / reset debt in card account
    const cardAcc = store.financialAccounts.find((a) => a.id === cardId);
    if (cardAcc) {
      const remainingDebt = Math.max(0, Math.abs(cardAcc.saldo || 0) - amount);
      store.saveFinancialAccount({
        ...cardAcc,
        saldo: -remainingDebt,
      });
    }

    // 3. Add settlement transaction in cash flow
    store.addTransaction({
      type: 'despesa',
      category: 'Fatura de Cartão de Crédito',
      description: `Liquidação Fatura ${cardAcc?.nome || 'Cartão Corporativo'} via ${sourceAcc?.nome || 'Conta Bancária'}`,
      amount,
      date,
      status: 'Confirmado',
      paymentMethod: 'Débito em Conta',
      contaId: sourceAccountId,
    });
  };

  const handleReconcileTransaction = (txId: string, item: ReconciliationItem) => {
    // Check if matching transaction exists
    const match = store.transactions.find((t) => t.id === txId);
    if (match) {
      store.addNotification({
        title: 'Lançamento Conciliado',
        message: `Transação "${match.description}" de R$ ${item.valor.toFixed(2)} conciliada com sucesso.`,
        type: 'success',
      });
    }
  };

  const handleAddTransactionFromExtrato = (tx: Omit<Transaction, 'id'>) => {
    store.addTransaction(tx);
    // Also update account balance if linked
    if (tx.contaId) {
      const acc = store.financialAccounts.find((a) => a.id === tx.contaId);
      if (acc) {
        const delta = tx.type === 'receita' ? tx.amount : -tx.amount;
        store.saveFinancialAccount({
          ...acc,
          saldo: (acc.saldo || 0) + delta,
        });
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar inside Financial Module */}
      <div className="bg-white rounded-2xl p-2 border border-slate-200 shadow-xs flex items-center justify-between">
        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => setActiveSubTab('contas')}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-2 transition ${
              activeSubTab === 'contas'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Landmark size={15} />
            <span>Contas Bancárias, Caixas & Cartões</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full ${
                activeSubTab === 'contas' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {store.financialAccounts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('plano')}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-2 transition ${
              activeSubTab === 'plano'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen size={15} />
            <span>Plano de Contas Estruturado (DRE)</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full ${
                activeSubTab === 'plano' ? 'bg-indigo-700 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {store.planoContas.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('metas')}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center space-x-2 transition ${
              activeSubTab === 'metas'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Target size={15} />
            <span>Metas Financeiras & EBITDA</span>
          </button>
        </div>

        <div className="flex items-center pr-2">
          <button
            onClick={() => {
              setReconciliationTargetAccount(store.financialAccounts[0] || null);
              setIsReconciliationOpen(true);
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl transition flex items-center gap-1.5 border border-teal-200"
          >
            <RefreshCw size={13} />
            <span>Conciliação OFX</span>
          </button>
        </div>
      </div>

      {/* Subtab Content */}
      {activeSubTab === 'contas' && (
        <AccountsView
          accounts={store.financialAccounts}
          transactions={store.transactions}
          onSaveAccount={handleSaveAccount}
          onRemoveAccount={handleRemoveAccount}
          onOpenInvoiceModal={(acc) => setInvoiceAccount(acc)}
          onOpenReconciliationModal={(acc) => {
            setReconciliationTargetAccount(acc);
            setIsReconciliationOpen(true);
          }}
          onOpenPlanoContas={() => setActiveSubTab('plano')}
          onOpenMetas={() => setActiveSubTab('metas')}
        />
      )}

      {activeSubTab === 'plano' && (
        <PlanoContasTab
          planoContas={store.planoContas}
          onSaveConta={(item) => store.savePlanoConta(item)}
          onDeleteConta={(codigo) => store.deletePlanoConta(codigo)}
        />
      )}

      {activeSubTab === 'metas' && (
        <MetasFinanceirasTab
          metas={store.metasFinanceiras}
          transactions={store.transactions}
          onSaveMeta={(meta) => store.saveMetaFinanceira(meta)}
        />
      )}

      {/* Credit Card Invoice Modal */}
      {invoiceAccount && (
        <CreditCardInvoiceModal
          isOpen={Boolean(invoiceAccount)}
          onClose={() => setInvoiceAccount(null)}
          cardAccount={invoiceAccount}
          bankAccounts={store.financialAccounts}
          transactions={store.transactions}
          onSettleInvoice={handleSettleInvoice}
        />
      )}

      {/* Bank Reconciliation Modal */}
      {isReconciliationOpen && (
        <BankReconciliationView
          isOpen={isReconciliationOpen}
          onClose={() => setIsReconciliationOpen(false)}
          accounts={store.financialAccounts}
          transactions={store.transactions}
          onReconcileTransaction={handleReconcileTransaction}
          onAddTransaction={handleAddTransactionFromExtrato}
        />
      )}
    </div>
  );
}
