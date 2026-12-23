import React, { useState, useMemo } from 'react';
import { PlanoContaItem, TipoGrupoContabil } from '../../types';
import * as XLSX from 'xlsx';
import {
  Search,
  Plus,
  Download,
  Trash2,
  ChevronRight,
  ChevronDown,
  Layers,
  FolderTree,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { ModalNovaContaHierarquica } from './ModalNovaContaHierarquica';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import {
  mergePlanoContasWithStandard,
  PLANO_CONTAS_ESCOLAR_PADRAO,
} from '../../utils/planoContasEscolar';
import { useSchoolStore } from '../../services/store';

interface Props {
  planoContas: PlanoContaItem[];
  onSaveConta: (item: PlanoContaItem) => void;
  onDeleteConta: (codigo: string) => void;
}

interface GrupoDef {
  key: TipoGrupoContabil;
  codigoBase: string;
  titulo: string;
  badgeColor: string;
  accentBorder: string;
  tagBg: string;
  descricao: string;
}

const GRUPOS_ESTRATEGICOS: GrupoDef[] = [
  {
    key: 'ativo',
    codigoBase: '1',
    titulo: '1. ATIVO (Disponibilidades, Realizável & Imobilizado)',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    accentBorder: 'border-l-emerald-500',
    tagBg: 'bg-emerald-50 text-emerald-700',
    descricao: 'Bens e direitos da instituição, dinheiro em caixa, bancos e mensalidades a receber.',
  },
  {
    key: 'passivo',
    codigoBase: '2',
    titulo: '2. PASSIVO (Obrigações Trabalhistas, Fornecedores & Impostos)',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
    accentBorder: 'border-l-rose-500',
    tagBg: 'bg-rose-50 text-rose-700',
    descricao: 'Dívidas, compromissos com professores, impostos retidos e faturas a pagar.',
  },
  {
    key: 'patrimonio',
    codigoBase: '3',
    titulo: '3. PATRIMÔNIO LÍQUIDO (Capital Social & Superávit)',
    badgeColor: 'bg-violet-100 text-violet-800 border-violet-200',
    accentBorder: 'border-l-violet-500',
    tagBg: 'bg-violet-50 text-violet-700',
    descricao: 'Recursos próprios dos mantenedores, reservas de capital e lucros acumulados.',
  },
  {
    key: 'receita',
    codigoBase: '4',
    titulo: '4. RECEITA OPERACIONAL BRUTA (Mensalidades & Matrículas)',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
    accentBorder: 'border-l-blue-500',
    tagBg: 'bg-blue-50 text-blue-700',
    descricao: 'Entradas brutas oriundas de mensalidades escolares, venda de apostilas e certificados.',
  },
  {
    key: 'deducao',
    codigoBase: '5',
    titulo: '5. DEDUÇÕES DA RECEITA (Bolsas, Descontos & Tributos)',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    accentBorder: 'border-l-amber-500',
    tagBg: 'bg-amber-50 text-amber-700',
    descricao: 'Bolsas de estudo, descontos pontualidade concedidos e impostos diretos de ensino.',
  },
  {
    key: 'custo',
    codigoBase: '6',
    titulo: '6. CUSTOS DOS SERVIÇOS PRESTADOS (CSP Educacional)',
    badgeColor: 'bg-orange-100 text-orange-800 border-orange-200',
    accentBorder: 'border-l-orange-500',
    tagBg: 'bg-orange-50 text-orange-700',
    descricao: 'Salários e honorários diretos de professores, aquisição de livros didáticos e licenças.',
  },
  {
    key: 'despesa',
    codigoBase: '7',
    titulo: '7. DESPESAS OPERACIONAIS & ADMINISTRATIVAS (SG&A)',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
    accentBorder: 'border-l-slate-500',
    tagBg: 'bg-slate-100 text-slate-700',
    descricao: 'Aluguel do prédio, energia, internet, publicidade, secretária e limpeza.',
  },
  {
    key: 'financeiro',
    codigoBase: '8',
    titulo: '8. RESULTADO FINANCEIRO (Juros, Multas & Tarifas Bancárias)',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-200',
    accentBorder: 'border-l-teal-500',
    tagBg: 'bg-teal-50 text-teal-700',
    descricao: 'Rendimentos de aplicações, juros recebidos de atraso vs tarifas bancárias e boletos.',
  },
  {
    key: 'nao_operacional',
    codigoBase: '9',
    titulo: '9. RESULTADOS NÃO OPERACIONAIS & IMPOSTOS S/ LUCRO',
    badgeColor: 'bg-zinc-100 text-zinc-800 border-zinc-200',
    accentBorder: 'border-l-zinc-500',
    tagBg: 'bg-zinc-50 text-zinc-700',
    descricao: 'Ganhos/perdas extraordinárias fora da operação e provisão de IRPJ/CSLL.',
  },
];

export const PlanoContasTab: React.FC<Props> = ({ planoContas, onSaveConta, onDeleteConta }) => {
  const store = useSchoolStore();
  const [busca, setBusca] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedParentForModal, setSelectedParentForModal] = useState<string | undefined>(undefined);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDeleteCode, setPendingDeleteCode] = useState<string | null>(null);

  const missingStandardCount = useMemo(() => {
    const existingCodes = new Set((planoContas || []).map((p) => p.codigo));
    return PLANO_CONTAS_ESCOLAR_PADRAO.filter((p) => !existingCodes.has(p.codigo)).length;
  }, [planoContas]);

  const handleLoadStandard = () => {
    const merged = mergePlanoContasWithStandard(planoContas || []);
    store.replacePlanoContas(merged);
    toast.success(`Plano de Contas Escolar atualizado (${merged.length} contas no total). Suas contas personalizadas foram preservadas!`);
  };

  const toggleAllGroups = (open: boolean) => {
    const next: Record<string, boolean> = {};
    GRUPOS_ESTRATEGICOS.forEach((g) => {
      next[g.key] = open;
    });
    setExpandedGroups(next);
  };

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenAdd = (parentCode?: string) => {
    setSelectedParentForModal(parentCode);
    setIsModalOpen(true);
    setActionError(null);
  };

  const handleDelete = (codigo: string) => {
    setActionError(null);
    setPendingDeleteCode(codigo);
  };

  const confirmDeleteConta = () => {
    if (!pendingDeleteCode) return;
    try {
      setActionError(null);
      onDeleteConta(pendingDeleteCode);
    } catch (e: any) {
      setActionError(e.message || 'Erro ao excluir conta.');
    }
    setPendingDeleteCode(null);
  };

  const filteredContas = useMemo(() => {
    if (!busca.trim()) return planoContas;
    const term = busca.toLowerCase().trim();
    return planoContas.filter(
      (c) =>
        c.codigo.toLowerCase().includes(term) ||
        c.nome.toLowerCase().includes(term) ||
        (c.grupo && c.grupo.toLowerCase().includes(term))
    );
  }, [planoContas, busca]);

  const exportToExcel = () => {
    const dataToExport = planoContas
      .slice()
      .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }))
      .map((item) => ({
        'Código Contábil': item.codigo,
        'Nome da Conta': item.nome,
        'Grupo Estratégico': item.tipo.toUpperCase(),
        'Subgrupo / Classificação': item.grupo || '-',
        'Nível Hierárquico': item.codigo.split('.').length,
      }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Plano de Contas');
    XLSX.writeFile(workbook, `Plano_Contas_Escolar_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header with Search, Add and Excel Export */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <FolderTree className="text-indigo-600" size={20} />
            <h3 className="text-base font-bold text-slate-900">Plano de Contas Estruturado (DRE & Balanço)</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Classificação contábil padronizada em 9 grupos estratégicos com códigos hierárquicos e subcontas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={15} />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por código ou conta..."
              className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={() => toggleAllGroups(true)}
            className="px-2.5 py-2 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Expandir
          </button>
          <button
            type="button"
            onClick={() => toggleAllGroups(false)}
            className="px-2.5 py-2 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
          >
            Recolher
          </button>

          {missingStandardCount > 0 && (
            <button
              type="button"
              onClick={handleLoadStandard}
              className="px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="Adiciona todas as contas padrão para escola de cursos profissionalizantes sem apagar suas contas personalizadas"
            >
              <RefreshCw size={13} />
              <span>Completar Padrão (+{missingStandardCount})</span>
            </button>
          )}

          <button
            onClick={exportToExcel}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition flex items-center gap-1.5 shrink-0 cursor-pointer"
            title="Exportar para Excel (.xlsx)"
          >
            <Download size={14} />
            <span className="hidden sm:inline">Exportar</span>
          </button>

          <button
            onClick={() => handleOpenAdd()}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition flex items-center gap-1.5 shrink-0 shadow-xs cursor-pointer"
          >
            <Plus size={14} />
            <span>Nova Conta</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-rose-500 hover:text-rose-700 font-bold">
            ×
          </button>
        </div>
      )}

      {/* 9 Strategic Groups Container */}
      <div className="space-y-4">
        {GRUPOS_ESTRATEGICOS.map((grp) => {
          const isExpanded = busca.trim() ? true : Boolean(expandedGroups[grp.key]);
          const contasDoGrupo = filteredContas
            .filter((c) => c.tipo === grp.key || c.codigo.startsWith(grp.codigoBase))
            .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));

          return (
            <div
              key={grp.key}
              className={`bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden border-l-4 ${grp.accentBorder}`}
            >
              {/* Group Header */}
              <div
                onClick={() => toggleGroup(grp.key)}
                className="px-5 py-3.5 flex items-center justify-between cursor-pointer hover:bg-slate-50/80 transition select-none"
              >
                <div className="flex items-center gap-3">
                  <button className="text-slate-400 hover:text-slate-600">
                    {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 tracking-tight">{grp.titulo}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border ${grp.badgeColor}`}>
                        {contasDoGrupo.length} contas
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{grp.descricao}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => handleOpenAdd(grp.codigoBase)}
                    className="px-2.5 py-1 text-[11px] font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition flex items-center gap-1"
                    title={`Adicionar subconta em ${grp.titulo}`}
                  >
                    <Plus size={12} />
                    Subconta
                  </button>
                </div>
              </div>

              {/* Group Subaccounts Table */}
              {isExpanded && (
                <div className="border-t border-slate-100 divide-y divide-slate-100 bg-white">
                  {contasDoGrupo.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      Nenhuma conta cadastrada neste grupo com os filtros atuais.
                    </div>
                  ) : (
                    contasDoGrupo.map((conta) => {
                      const level = conta.codigo.split('.').length;
                      const isRoot = level === 1;
                      const isSub = level > 1;

                      return (
                        <div
                          key={conta.codigo}
                          className={`px-5 py-2.5 flex items-center justify-between hover:bg-slate-50/70 transition group ${
                            isRoot ? 'bg-slate-50/40 font-semibold' : ''
                          }`}
                          style={{ paddingLeft: `${Math.min(level * 20, 60)}px` }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`text-xs font-mono tabular-nums px-2 py-0.5 rounded-md ${
                                isRoot
                                  ? 'bg-slate-900 text-white font-bold'
                                  : 'bg-slate-100 text-slate-700 font-medium'
                              }`}
                            >
                              {conta.codigo}
                            </span>
                            <div className="min-w-0">
                              <span
                                className={`text-xs truncate ${
                                  isRoot ? 'font-bold text-slate-900' : 'text-slate-800 font-medium'
                                }`}
                              >
                                {conta.nome}
                              </span>
                              {conta.grupo && (
                                <span className="ml-2 text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                  {conta.grupo}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 opacity-80 group-hover:opacity-100 shrink-0">
                            <button
                              onClick={() => handleOpenAdd(conta.codigo)}
                              className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition"
                              title={`Adicionar subconta sob ${conta.codigo}`}
                            >
                              <Plus size={13} />
                            </button>
                            {!isRoot && (
                              <button
                                onClick={() => handleDelete(conta.codigo)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                title={`Excluir conta ${conta.codigo}`}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ModalNovaContaHierarquica
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={onSaveConta}
        existingAccounts={planoContas}
        defaultParentCode={selectedParentForModal}
      />
      <ConfirmDialog
        open={Boolean(pendingDeleteCode)}
        title="Remover conta contábil"
        message={pendingDeleteCode ? `Deseja realmente remover a conta ${pendingDeleteCode}?` : ''}
        confirmLabel="Remover"
        variant="danger"
        onConfirm={confirmDeleteConta}
        onCancel={() => setPendingDeleteCode(null)}
      />
    </div>
  );
};
