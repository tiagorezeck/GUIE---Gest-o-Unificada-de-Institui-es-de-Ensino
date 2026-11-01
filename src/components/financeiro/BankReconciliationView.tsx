import React, { useState } from 'react';
import { FinancialAccount, Transaction, ReconciliationItem } from '../../types';
import {
  Upload,
  CheckCircle,
  AlertTriangle,
  FileText,
  Search,
  RefreshCw,
  X,
  Check,
  ArrowRight,
  Landmark,
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  accounts: FinancialAccount[];
  transactions: Transaction[];
  onReconcileTransaction: (txId: string, statementItem: ReconciliationItem) => void;
  onAddTransaction: (tx: Omit<Transaction, 'id'>) => void;
}

const DEMO_EXTRATO: ReconciliationItem[] = [
  {
    id: 'ofx-1',
    data: '2026-10-24',
    descricao: 'PIX RECEBIDO - LUCAS GABRIEL MENSALIDADE',
    valor: 450.0,
    tipo: 'credito',
    documento: 'PIX-98231',
    status: 'pendente',
  },
  {
    id: 'ofx-2',
    data: '2026-10-23',
    descricao: 'DOC/TED ELETRONICO - MATERIAL DIDATICO OXFORD',
    valor: 1850.0,
    tipo: 'debito',
    documento: 'TED-00214',
    status: 'pendente',
  },
  {
    id: 'ofx-3',
    data: '2026-10-22',
    descricao: 'DEB AUT ENEL SP - ENERGIA ELETRICA SEDE',
    valor: 640.2,
    tipo: 'debito',
    documento: 'DEB-8819',
    status: 'pendente',
  },
  {
    id: 'ofx-4',
    data: '2026-10-21',
    descricao: 'CREDITO COBRANCA BANCO INTER - CAROLINE LIMA',
    valor: 420.0,
    tipo: 'credito',
    documento: 'BOL-77312',
    status: 'pendente',
  },
  {
    id: 'ofx-5',
    data: '2026-10-20',
    descricao: 'TAR MANUT PACOTE CONTA EMPRESARIAL',
    valor: 69.9,
    tipo: 'debito',
    documento: 'TAR-0091',
    status: 'pendente',
  },
];

export const BankReconciliationView: React.FC<Props> = ({
  isOpen,
  onClose,
  accounts,
  transactions,
  onReconcileTransaction,
  onAddTransaction,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || '');
  const [statementItems, setStatementItems] = useState<ReconciliationItem[]>(DEMO_EXTRATO);
  const [fileName, setFileName] = useState<string>('Extrato_Mensal_Outubro_2026.ofx');
  const [filter, setFilter] = useState<'todos' | 'pendentes' | 'conciliados'>('todos');
  const [searchTerm, setSearchTerm] = useState('');

  if (!isOpen) return null;

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);

  // File import parser (OFX or CSV)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (event) => {
      const content = event.target?.result as string;
      const parsedItems: ReconciliationItem[] = [];

      if (file.name.endsWith('.ofx') || content.includes('<OFX>') || content.includes('<STMTTRN>')) {
        // Regex extract OFX transactions
        const trnRegex = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
        let match;
        let counter = 1;

        while ((match = trnRegex.exec(content)) !== null) {
          const trnBlock = match[1];
          const typeMatch = /<TRNTYPE>([A-Z]+)/i.exec(trnBlock);
          const dateMatch = /<DTPOSTED>(\d{8})/i.exec(trnBlock);
          const amtMatch = /<TRNAMT>([-+]?[0-9]*\.?[0-9]+)/i.exec(trnBlock);
          const memoMatch = /<MEMO>([^<\r\n]+)/i.exec(trnBlock);
          const checkMatch = /<CHECKNUM>([^<\r\n]+)/i.exec(trnBlock);

          let dt = new Date().toISOString().slice(0, 10);
          if (dateMatch && dateMatch[1]) {
            const raw = dateMatch[1];
            dt = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
          }

          const amt = amtMatch ? Math.abs(parseFloat(amtMatch[1])) : 0;
          const isDeb = amtMatch ? parseFloat(amtMatch[1]) < 0 : false;

          parsedItems.push({
            id: `ofx-import-${counter++}`,
            data: dt,
            descricao: memoMatch ? memoMatch[1].trim() : 'Transação Bancária OFX',
            valor: amt,
            tipo: isDeb ? 'debito' : 'credito',
            documento: checkMatch ? checkMatch[1].trim() : undefined,
            status: 'pendente',
          });
        }
      } else {
        // Parse CSV (Date, Description, Value, Type)
        const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
        lines.slice(1).forEach((line, idx) => {
          const cols = line.split(/[;,]/).map((c) => c.replace(/["']/g, '').trim());
          if (cols.length >= 3) {
            const date = cols[0] || new Date().toISOString().slice(0, 10);
            const desc = cols[1] || 'Lançamento CSV';
            const rawVal = parseFloat(cols[2].replace(',', '.')) || 0;
            const isDebit = rawVal < 0 || (cols[3] && cols[3].toLowerCase().includes('d'));

            parsedItems.push({
              id: `csv-import-${idx + 1}`,
              data: date,
              descricao: desc,
              valor: Math.abs(rawVal),
              tipo: isDebit ? 'debito' : 'credito',
              documento: cols[4] || undefined,
              status: 'pendente',
            });
          }
        });
      }

      if (parsedItems.length > 0) {
        setStatementItems(parsedItems);
      }
    };

    reader.readAsText(file);
  };

  // Find matching system transaction
  const findMatch = (item: ReconciliationItem) => {
    return transactions.find((t) => {
      const matchType = item.tipo === 'credito' ? t.type === 'receita' : t.type === 'despesa';
      const matchAmount = Math.abs(t.amount - item.valor) < 0.05;
      return matchType && matchAmount;
    });
  };

  // Reconcile one item
  const handleReconcileSingle = (item: ReconciliationItem) => {
    const match = findMatch(item);
    if (match) {
      onReconcileTransaction(match.id, item);
      setStatementItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: 'conciliado', matchedTxId: match.id } : i))
      );
    } else {
      // Create new transaction in system if unmatched and reconcile
      onAddTransaction({
        type: item.tipo === 'credito' ? 'receita' : 'despesa',
        category: item.tipo === 'credito' ? 'Mensalidade Escolar' : 'Outras Despesas',
        description: `[Extrato] ${item.descricao}`,
        amount: item.valor,
        date: item.data,
        status: 'Confirmado',
        paymentMethod: 'Transferência Bancária',
        contaId: selectedAccountId,
      });
      setStatementItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: 'conciliado' } : i))
      );
    }
  };

  // Batch reconcile all
  const handleBatchReconcile = () => {
    statementItems.forEach((item) => {
      if (item.status === 'pendente') {
        handleReconcileSingle(item);
      }
    });
  };

  const filteredItems = statementItems.filter((i) => {
    if (filter === 'pendentes' && i.status !== 'pendente') return false;
    if (filter === 'conciliados' && i.status !== 'conciliado') return false;
    if (searchTerm) {
      return (
        i.descricao.toLowerCase().includes(searchTerm.toLowerCase()) ||
        i.data.includes(searchTerm) ||
        (i.documento && i.documento.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }
    return true;
  });

  const conciliadosCount = statementItems.filter((i) => i.status === 'conciliado').length;
  const pendentesCount = statementItems.filter((i) => i.status === 'pendente').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-600 flex items-center justify-center">
              <Landmark size={20} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Conciliação Bancária Automatizada (OFX / CSV)</h3>
              <p className="text-xs text-slate-500">
                Confronte o extrato bancário oficial contra os lançamentos financeiros do sistema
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

        {/* Account Selector & OFX Upload Bar */}
        <div className="p-6 bg-slate-50/50 border-b border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <label className="text-xs font-semibold text-slate-700 shrink-0">Conta Bancária:</label>
            <select
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="text-xs rounded-xl border border-slate-300 px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nome || acc.label} ({acc.institution || acc.banco}) - Saldo: R${' '}
                  {(acc.saldo || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-xs">
              <Upload size={14} className="text-indigo-600" />
              <span>Importar Extrato OFX/CSV</span>
              <input type="file" accept=".ofx,.csv,.txt" onChange={handleFileUpload} className="hidden" />
            </label>

            <button
              onClick={handleBatchReconcile}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition flex items-center gap-1.5 shadow-xs"
            >
              <CheckCircle size={14} />
              <span>Conciliar Tudo ({pendentesCount})</span>
            </button>
          </div>
        </div>

        {/* Status Pills and Search */}
        <div className="px-6 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFilter('todos')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                filter === 'todos' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todos ({statementItems.length})
            </button>
            <button
              onClick={() => setFilter('pendentes')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                filter === 'pendentes' ? 'bg-amber-500 text-white' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              Pendentes ({pendentesCount})
            </button>
            <button
              onClick={() => setFilter('conciliados')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                filter === 'conciliados' ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              Conciliados ({conciliadosCount})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2 text-slate-400" size={14} />
            <input
              type="text"
              placeholder="Buscar lançamento no extrato..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Table of Statement Items vs System Matches */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
            <div className="grid grid-cols-12 px-4 py-2.5 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <span className="col-span-2">Data</span>
              <span className="col-span-4">Descrição no Extrato</span>
              <span className="col-span-2 text-right">Valor</span>
              <span className="col-span-2 text-center">Correspondência</span>
              <span className="col-span-2 text-right">Ação</span>
            </div>

            {filteredItems.map((item) => {
              const match = findMatch(item);
              const isConciliado = item.status === 'conciliado';

              return (
                <div
                  key={item.id}
                  className={`grid grid-cols-12 px-4 py-3 items-center text-xs transition ${
                    isConciliado ? 'bg-emerald-50/30' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <span className="col-span-2 text-slate-600 font-mono text-[11px]">{item.data}</span>
                  <div className="col-span-4 min-w-0 pr-2">
                    <p className="font-semibold text-slate-900 truncate">{item.descricao}</p>
                    {item.documento && (
                      <span className="text-[10px] text-slate-400">Doc: {item.documento}</span>
                    )}
                  </div>
                  <span
                    className={`col-span-2 text-right font-bold tabular-nums ${
                      item.tipo === 'credito' ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {item.tipo === 'credito' ? '+' : '-'} R${' '}
                    {item.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>

                  <div className="col-span-2 text-center">
                    {isConciliado ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        <Check size={11} /> Conciliado
                      </span>
                    ) : match ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700" title={`Encontrado: ${match.description}`}>
                        Encontrado ({match.paymentMethod})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800">
                        Novo no Sistema
                      </span>
                    )}
                  </div>

                  <div className="col-span-2 text-right">
                    {isConciliado ? (
                      <span className="text-[11px] text-emerald-600 font-medium">OK</span>
                    ) : (
                      <button
                        onClick={() => handleReconcileSingle(item)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition inline-flex items-center gap-1"
                      >
                        <Check size={12} />
                        {match ? 'Conciliar' : 'Lançar & Conciliar'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Arquivo ativo: <strong className="text-slate-700">{fileName}</strong>
          </span>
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
