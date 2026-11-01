import React, { useState } from 'react';
import { PlanoContaItem, TipoGrupoContabil } from '../../types';
import { X, Plus, AlertCircle } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: PlanoContaItem) => void;
  existingAccounts: PlanoContaItem[];
  defaultParentCode?: string;
}

const GRUPO_TIPOS: { tipo: TipoGrupoContabil; label: string; prefix: string }[] = [
  { tipo: 'ativo', label: '1 - ATIVO', prefix: '1' },
  { tipo: 'passivo', label: '2 - PASSIVO', prefix: '2' },
  { tipo: 'patrimonio', label: '3 - PATRIMÔNIO LÍQUIDO', prefix: '3' },
  { tipo: 'receita', label: '4 - RECEITA OPERACIONAL', prefix: '4' },
  { tipo: 'deducao', label: '5 - DEDUÇÕES DA RECEITA', prefix: '5' },
  { tipo: 'custo', label: '6 - CUSTOS (CSP)', prefix: '6' },
  { tipo: 'despesa', label: '7 - DESPESAS OPERACIONAIS', prefix: '7' },
  { tipo: 'financeiro', label: '8 - RESULTADO FINANCEIRO', prefix: '8' },
  { tipo: 'nao_operacional', label: '9 - NÃO OPERACIONAL', prefix: '9' },
];

export const ModalNovaContaHierarquica: React.FC<Props> = ({
  isOpen,
  onClose,
  onSave,
  existingAccounts,
  defaultParentCode,
}) => {
  const [selectedParent, setSelectedParent] = useState<string>(defaultParentCode || '');
  const [nome, setNome] = useState('');
  const [grupo, setGrupo] = useState('');
  const [tipo, setTipo] = useState<TipoGrupoContabil>('despesa');
  const [codigoPersonalizado, setCodigoPersonalizado] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Suggest next code based on selected parent
  React.useEffect(() => {
    if (selectedParent) {
      const parentAcc = existingAccounts.find((a) => a.codigo === selectedParent);
      if (parentAcc) {
        setTipo(parentAcc.tipo);
        setGrupo(parentAcc.grupo || '');
      }

      const directChildren = existingAccounts.filter((a) => {
        if (!a.codigo.startsWith(selectedParent + '.')) return false;
        const remainder = a.codigo.slice(selectedParent.length + 1);
        return !remainder.includes('.'); // only direct child
      });

      let nextIndex = 1;
      if (directChildren.length > 0) {
        const lastNums = directChildren
          .map((c) => parseInt(c.codigo.slice(selectedParent.length + 1), 10))
          .filter((n) => !isNaN(n));
        if (lastNums.length > 0) {
          nextIndex = Math.max(...lastNums) + 1;
        }
      }
      const formattedSub = nextIndex < 10 ? `0${nextIndex}` : `${nextIndex}`;
      setCodigoPersonalizado(`${selectedParent}.${formattedSub}`);
    } else {
      setCodigoPersonalizado('');
    }
  }, [selectedParent, existingAccounts]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cod = codigoPersonalizado.trim();
    if (!cod) {
      setError('Informe o código contábil da conta.');
      return;
    }
    if (!nome.trim()) {
      setError('Informe o nome da conta.');
      return;
    }
    if (existingAccounts.some((a) => a.codigo === cod)) {
      setError(`O código ${cod} já está em uso por outra conta.`);
      return;
    }

    onSave({
      codigo: cod,
      nome: nome.trim(),
      tipo,
      grupo: grupo.trim() || undefined,
    });

    setNome('');
    setSelectedParent('');
    setCodigoPersonalizado('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/60">
          <div>
            <h3 className="font-semibold text-slate-900 text-base">Nova Conta no Plano Contábil</h3>
            <p className="text-xs text-slate-500 mt-0.5">Cadastre uma conta analítica ou sintética na hierarquia</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Conta Pai (Subordinação Hierárquica)
            </label>
            <select
              value={selectedParent}
              onChange={(e) => setSelectedParent(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">-- Nível Raiz (Sem conta pai) --</option>
              {existingAccounts
                .slice()
                .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }))
                .map((acc) => (
                  <option key={acc.codigo} value={acc.codigo}>
                    {acc.codigo} - {acc.nome} ({acc.tipo.toUpperCase()})
                  </option>
                ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Ao selecionar uma conta pai, o código sugerido calculará automaticamente o próximo nível.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Código Contábil</label>
              <input
                type="text"
                value={codigoPersonalizado}
                onChange={(e) => setCodigoPersonalizado(e.target.value)}
                placeholder="Ex: 7.1.06"
                className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2.5 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Grupo Estratégico (DRE)</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoGrupoContabil)}
                disabled={Boolean(selectedParent)}
                className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white disabled:bg-slate-100 disabled:text-slate-500"
              >
                {GRUPO_TIPOS.map((g) => (
                  <option key={g.tipo} value={g.tipo}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nome da Conta Contábil</label>
            <input
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Propaganda em Mídias Sociais & Tráfego Pago"
              className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Classificação / Subgrupo</label>
            <input
              type="text"
              value={grupo}
              onChange={(e) => setGrupo(e.target.value)}
              placeholder="Ex: Comercial & Vendas, Tributário, etc."
              className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition flex items-center gap-1.5 shadow-xs"
            >
              <Plus size={14} />
              Criar Conta Contábil
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
