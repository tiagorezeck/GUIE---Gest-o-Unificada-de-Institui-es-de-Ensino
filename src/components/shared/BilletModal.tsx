import React, { useState } from 'react';
import { Billet, FinancialAccount, SchoolInfo } from '../../types';
import { X, Printer, CheckCircle, QrCode } from 'lucide-react';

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
}

export const BilletModal: React.FC<Props> = ({
  billet,
  schoolInfo,
  financialAccounts = [],
  onClose,
  onWriteOff,
}) => {
  const [showWriteOffForm, setShowWriteOffForm] = useState(false);
  const [method, setMethod] = useState<'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro'>('Pix');
  const [amount, setAmount] = useState<number>(billet?.amount || 0);
  const defaultAccount =
    financialAccounts.find((a) => a.type !== 'cartao_credito') || financialAccounts[0];
  const [contaId, setContaId] = useState<string>(defaultAccount?.id || '');

  if (!billet) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleConfirmWriteOff = (e: React.FormEvent) => {
    e.preventDefault();
    onWriteOff(billet.id, method, amount, contaId || undefined);
    setShowWriteOffForm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Top Header */}
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-lg">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-semibold text-lg">Boleto Bancário / Carnê Escolar</h3>
              <p className="text-xs text-slate-300">Competência: {billet.referenceMonth} - {billet.studentName}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center space-x-1.5 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Boleto Body */}
        <div className="printable-area p-6 space-y-6 bg-white text-slate-800 font-sans">
          {/* Header Bank Row */}
          <div className="border-b-2 border-slate-900 pb-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="px-3 py-1 bg-amber-500 font-bold text-white rounded text-lg tracking-wider">
                237-2
              </div>
              <span className="text-sm font-mono font-bold text-slate-700 tracking-wider">
                {billet.billetNumber}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 block">Vencimento</span>
              <span className="text-lg font-bold text-slate-900">
                {new Date(billet.dueDate).toLocaleDateString('pt-BR')}
              </span>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-300 rounded-md divide-y md:divide-y-0 md:divide-x divide-slate-300 text-xs">
            <div className="p-3 space-y-1">
              <span className="text-slate-500 font-medium block">Beneficiário</span>
              <p className="font-semibold text-slate-800">{schoolInfo?.name || 'GUIE - Instituição de Ensino'}</p>
              {schoolInfo?.cnpj && <p className="text-slate-600">CNPJ: {schoolInfo.cnpj}</p>}
              {(schoolInfo?.address || schoolInfo?.city) && (
                <p className="text-slate-600">
                  {[schoolInfo.address, schoolInfo.city, schoolInfo.state].filter(Boolean).join(' - ')}
                </p>
              )}
            </div>
            <div className="p-3 space-y-1">
              <span className="text-slate-500 font-medium block">Dados do Pagador</span>
              <p className="font-semibold text-slate-800">{billet.studentName}</p>
              <p className="text-slate-600">CPF: {billet.studentCpf}</p>
              <p className="text-slate-600">Turma: {billet.className} ({billet.courseName})</p>
            </div>
            <div className="p-3 space-y-1 bg-slate-50">
              <span className="text-slate-500 font-medium block">Valor do Documento</span>
              <p className="text-xl font-bold text-slate-900">
                R$ {billet.amount.toFixed(2)}
              </p>
              <div className="pt-2">
                <span className="text-slate-500 block">Status Atual:</span>
                <span
                  className={`inline-block px-2 py-0.5 mt-1 rounded text-xs font-semibold ${
                    billet.status === 'Pago'
                      ? 'bg-emerald-100 text-emerald-800'
                      : billet.status === 'Vencido'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {billet.status}
                </span>
                {billet.paidDate && (
                  <p className="text-emerald-700 text-[11px] mt-1">
                    Pago em {new Date(billet.paidDate).toLocaleDateString('pt-BR')} via {billet.paymentMethod}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Pix & Instructions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-dashed border-slate-300 rounded-lg p-4 bg-slate-50">
            <div className="md:col-span-2 space-y-2 text-xs">
              <h4 className="font-bold text-slate-800 uppercase tracking-wide">Instruções de Pagamento</h4>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                <li>Pagável em qualquer agência bancária ou internet banking até o vencimento.</li>
                <li>Após o vencimento, cobrar multa de 2% e juros de mora de 0,033% ao dia.</li>
                <li>Pague instantaneamente via PIX apontando a câmera do celular para o QR Code ao lado.</li>
                <li>Dúvidas? Entre em contato com a secretaria da escola{schoolInfo?.phone ? ` pelo fone ${schoolInfo.phone}` : ''}.</li>
              </ul>
            </div>
            <div className="flex flex-col items-center justify-center p-2 bg-white rounded border border-slate-200">
              <div className="w-24 h-24 bg-slate-100 rounded flex items-center justify-center border border-slate-300">
                <QrCode className="w-20 h-20 text-slate-800" />
              </div>
              <span className="text-[11px] font-bold text-slate-600 mt-1 text-center">
                PIX / QR Demonstrativo
              </span>
            </div>
          </div>

          {/* Barcode visual */}
          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <div className="font-mono text-xs text-slate-600">{billet.barcode}</div>
              <span className="text-[10px] text-amber-700 font-semibold">
                Controle interno demonstrativo (não registrado em banco/gateway)
              </span>
            </div>
            <div className="h-14 w-full bg-repeating-linear-gradient flex items-center justify-center bg-slate-900 rounded-xs">
              <div className="flex w-full h-full justify-between items-center px-4 bg-white">
                {Array.from({ length: 55 }).map((_, i) => (
                  <div
                    key={i}
                    className="bg-black h-10"
                    style={{
                      width: i % 3 === 0 ? '4px' : i % 2 === 0 ? '2px' : '1px',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Action Footer (Non-Printable) */}
        <div className="no-print p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Identificador do Boleto: <span className="font-mono font-medium">{billet.id}</span>
          </div>

          <div className="flex items-center space-x-2">
            {billet.status !== 'Pago' && !showWriteOffForm && (
              <button
                onClick={() => setShowWriteOffForm(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium text-xs flex items-center space-x-2 shadow-sm transition"
              >
                <CheckCircle className="w-4 h-4" />
                <span>Dar Baixa (Registrar Pagamento)</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-medium transition"
            >
              Fechar
            </button>
          </div>
        </div>

        {/* Quick Write-Off Form Drawer */}
        {showWriteOffForm && (
          <div className="no-print border-t border-emerald-200 bg-emerald-50/70 p-5 animate-in fade-in slide-in-from-bottom-2">
            <form onSubmit={handleConfirmWriteOff} className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-emerald-900 text-sm flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  Confirmar Baixa de Boleto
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
                    Forma de Pagamento
                  </label>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as any)}
                    className="w-full text-xs rounded-lg border border-slate-300 p-2 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="Pix">PIX Instantâneo</option>
                    <option value="Boleto">Compensação Bancária (Boleto)</option>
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
                          {acc.nome || acc.label || acc.name} (Saldo: R$ {(acc.saldo ?? 0).toFixed(2)})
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
