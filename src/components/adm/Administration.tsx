import React, { useState, useEffect } from 'react';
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
  PieChart,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  Check,
  Database,
  Download,
  Upload,
  History,
  RotateCcw,
  Save,
  Cloud,
  CloudCheck,
  CloudUpload,
  CloudDownload,
  Lock,
  RefreshCw,
  Copy,
  ExternalLink,
  Code2,
  Landmark,
  Activity,
} from 'lucide-react';
import {
  Billet,
  Transaction,
  Contract,
  Student,
  SchoolInfo,
} from '../../types';
import {
  getDriveConfig,
  saveDriveConfig,
  testDriveConnection,
  pushToGoogleDrive,
  fetchFromGoogleDrive,
  createDriveCheckpoint,
  listDriveFiles,
  DriveEngineConfig,
} from '../../services/driveDatabase';
import { APPS_SCRIPT_SOURCE_CODE } from '../../services/appsScriptTemplate';
import { ContasBancarias } from '../financeiro/ContasBancarias';
import { FinanceiroPage } from '../financeiro/FinanceiroPage';
import { ContractManagementView } from '../contratos/ContractManagementView';
import { CaixaVendasView } from '../financeiro/CaixaVendasView';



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

interface CheckpointItem {
  id: string;
  label: string;
  timestamp: string;
  data: Record<string, any>;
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
  const [activeTab, setActiveTab] = useState<number>(3); // Default to Baixa de Boletos or DRE
  const [billetFilter, setBilletFilter] = useState<'Todos' | 'Aberto' | 'Pago' | 'Vencido'>('Todos');
  const [billetSearch, setBilletSearch] = useState('');
  const [contractFilter, setContractFilter] = useState<'Todos' | 'Assinado' | 'Pendente'>('Todos');
  const [contractSearch, setContractSearch] = useState('');

  // Drive Engine State
  const [driveConfig, setDriveConfig] = useState<DriveEngineConfig>(() => getDriveConfig());
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [driveStatusMsg, setDriveStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [driveFilesList, setDriveFilesList] = useState<any[]>([]);
  const [showCodeSnippet, setShowCodeSnippet] = useState(false);

  // Checkpoints state
  const [checkpoints, setCheckpoints] = useState<CheckpointItem[]>([]);
  const [newCheckpointName, setNewCheckpointName] = useState('');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('sistema_escolar_checkpoints');
      if (stored) {
        setCheckpoints(JSON.parse(stored));
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSaveDriveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = saveDriveConfig(driveConfig);
    setDriveConfig(updated);
    setDriveStatusMsg({ type: 'info', text: 'Configurações do Google Drive salvas com sucesso!' });
  };

  const handleTestDriveConnection = async () => {
    if (!driveConfig.webappUrl.trim()) {
      setDriveStatusMsg({ type: 'error', text: 'Informe a URL do WebApp do Google Apps Script antes de testar.' });
      return;
    }
    setIsDriveLoading(true);
    setDriveStatusMsg({ type: 'info', text: 'Conectando ao Google Apps Script...' });
    try {
      const res = await testDriveConnection(driveConfig.webappUrl.trim(), driveConfig.apiToken?.trim());
      saveDriveConfig({ syncStatus: 'connected', lastSyncTimestamp: Date.now() });
      setDriveConfig((prev) => ({ ...prev, syncStatus: 'connected' }));
      setDriveStatusMsg({
        type: 'success',
        text: res.message || 'Conexão ativa! Motor v2.0 do Google Drive e Sheets pronto.',
      });
      // Try to load drive files
      handleListDriveFiles();
    } catch (err: any) {
      saveDriveConfig({ syncStatus: 'error' });
      setDriveConfig((prev) => ({ ...prev, syncStatus: 'error' }));
      setDriveStatusMsg({ type: 'error', text: err.message || 'Falha ao conectar com o Google Drive.' });
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handlePushToDrive = async () => {
    if (!driveConfig.webappUrl.trim()) {
      alert('Informe a URL do WebApp do Google Apps Script.');
      return;
    }
    setIsDriveLoading(true);
    try {
      const exportData: Record<string, any> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sistema_escolar_v2_')) {
          exportData[key] = localStorage.getItem(key);
        }
      }

      const res = await pushToGoogleDrive(driveConfig.webappUrl.trim(), exportData, driveConfig.apiToken?.trim());
      saveDriveConfig({ syncStatus: 'connected', lastSyncTimestamp: Date.now() });
      setDriveStatusMsg({
        type: 'success',
        text: `Dados e espelhamento em lote sincronizados com sucesso no Sheets (${res.spreadsheetName || 'APP_DATABASE_SHEETS'})!`,
      });
      handleListDriveFiles();
    } catch (err: any) {
      setDriveStatusMsg({ type: 'error', text: err.message || 'Erro ao sincronizar dados com o Google Drive.' });
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleFetchFromDrive = async () => {
    if (!driveConfig.webappUrl.trim()) {
      alert('Informe a URL do WebApp do Google Apps Script.');
      return;
    }
    if (!window.confirm('Deseja baixar e substituir os dados locais pelos dados salvos no Google Drive?')) {
      return;
    }
    setIsDriveLoading(true);
    try {
      const res = await fetchFromGoogleDrive(driveConfig.webappUrl.trim(), driveConfig.apiToken?.trim());
      const cloudData = res.data || res;
      if (cloudData && typeof cloudData === 'object') {
        Object.keys(cloudData).forEach((key) => {
          if (key.startsWith('sistema_escolar_v2_')) {
            localStorage.setItem(key, typeof cloudData[key] === 'string' ? cloudData[key] : JSON.stringify(cloudData[key]));
          }
        });
        alert('Dados baixados da nuvem e restaurados com sucesso! Recarregando aplicação...');
        window.location.reload();
      } else {
        alert('Nenhum dado encontrado no banco de dados do Drive.');
      }
    } catch (err: any) {
      setDriveStatusMsg({ type: 'error', text: err.message || 'Erro ao buscar dados do Google Drive.' });
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleCreateDriveCheckpoint = async () => {
    if (!driveConfig.webappUrl.trim()) {
      alert('Informe a URL do WebApp do Google Apps Script.');
      return;
    }
    setIsDriveLoading(true);
    try {
      const exportData: Record<string, any> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sistema_escolar_v2_')) {
          exportData[key] = localStorage.getItem(key);
        }
      }
      const res = await createDriveCheckpoint(driveConfig.webappUrl.trim(), exportData, driveConfig.apiToken?.trim());
      alert(`Checkpoint criado no Google Drive: ${res.fileName || 'Arquivo salvo'}`);
      handleListDriveFiles();
    } catch (err: any) {
      alert('Erro ao criar checkpoint no Drive: ' + err.message);
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleListDriveFiles = async () => {
    if (!driveConfig.webappUrl.trim()) return;
    try {
      const res = await listDriveFiles(driveConfig.webappUrl.trim(), driveConfig.apiToken?.trim());
      if (res.files && Array.isArray(res.files)) {
        setDriveFilesList(res.files);
      }
    } catch {
      // ignore
    }
  };

  const handleCreateCheckpoint = (labelName?: string) => {
    try {
      const exportData: Record<string, any> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sistema_escolar_v2_')) {
          exportData[key] = localStorage.getItem(key);
        }
      }
      const newChk: CheckpointItem = {
        id: 'chk-' + Date.now(),
        label: labelName || newCheckpointName.trim() || `Checkpoint #${checkpoints.length + 1}`,
        timestamp: new Date().toISOString(),
        data: exportData,
      };
      const updated = [newChk, ...checkpoints];
      setCheckpoints(updated);
      localStorage.setItem('sistema_escolar_checkpoints', JSON.stringify(updated));
      setNewCheckpointName('');
      alert('Checkpoint de segurança salvo com sucesso!');
    } catch (e) {
      alert('Erro ao salvar checkpoint no armazenamento local.');
    }
  };

  const handleRestoreCheckpoint = (chk: CheckpointItem) => {
    if (!window.confirm(`Tem certeza de que deseja restaurar o checkpoint "${chk.label}" do dia ${new Date(chk.timestamp).toLocaleString('pt-BR')}? Os dados atuais não salvos serão substituídos.`)) {
      return;
    }
    try {
      Object.keys(chk.data).forEach((key) => {
        if (chk.data[key] !== undefined && chk.data[key] !== null) {
          localStorage.setItem(key, chk.data[key]);
        }
      });
      alert('Dados restaurados com sucesso! Recarregando aplicação...');
      window.location.reload();
    } catch (e) {
      alert('Erro ao restaurar dados.');
    }
  };

  const handleExportJSON = () => {
    try {
      const exportData: Record<string, any> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('sistema_escolar_v2_')) {
          exportData[key] = localStorage.getItem(key);
        }
      }
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_banco_guie_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert('Erro ao exportar arquivo de backup.');
    }
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (window.confirm('Confirma a restauração do arquivo de backup selecionado?')) {
          Object.keys(parsed).forEach((key) => {
            if (key.startsWith('sistema_escolar_v2_')) {
              localStorage.setItem(key, parsed[key]);
            }
          });
          alert('Backup importado com sucesso! A página será recarregada.');
          window.location.reload();
        }
      } catch {
        alert('Arquivo de backup inválido.');
      }
    };
    reader.readAsText(file);
  };

  // Quick write-off modal
  const [writeOffBilletTarget, setWriteOffBilletTarget] = useState<Billet | null>(null);
  const [writeOffMethod, setWriteOffMethod] = useState<'Pix' | 'Boleto' | 'Cartão' | 'Dinheiro'>('Pix');
  const [writeOffAmount, setWriteOffAmount] = useState<number>(0);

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

  // DRE Categorization Breakdown
  const receitaMensalidades = totalPago;
  const receitaOutras = transactions
    .filter((t) => t.type === 'receita' && t.category !== 'Mensalidades')
    .reduce((acc, t) => acc + t.amount, 0);
  const receitaBrutaTotal = receitaMensalidades + receitaOutras;

  const custoFolha = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Folha de Pagamento')
    .reduce((acc, t) => acc + t.amount, 0);
  const custoMaterial = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Material Didático')
    .reduce((acc, t) => acc + t.amount, 0);
  const custoOperacionalTotal = custoFolha + custoMaterial;

  const lucroBruto = receitaBrutaTotal - custoOperacionalTotal;

  const despesaInstalacoes = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Instalações')
    .reduce((acc, t) => acc + t.amount, 0);
  const despesaServicos = transactions
    .filter((t) => t.type === 'despesa' && t.category === 'Serviços')
    .reduce((acc, t) => acc + t.amount, 0);
  const despesaOutras = transactions
    .filter(
      (t) =>
        t.type === 'despesa' &&
        !['Folha de Pagamento', 'Material Didático', 'Instalações', 'Serviços'].includes(t.category)
    )
    .reduce((acc, t) => acc + t.amount, 0);

  const despesasAdministrativasTotal = despesaInstalacoes + despesaServicos + despesaOutras;
  const resultadoEbitda = lucroBruto - despesasAdministrativasTotal;
  const margemLucroPercent =
    receitaBrutaTotal > 0 ? Math.round((resultadoEbitda / receitaBrutaTotal) * 100) : 0;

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

  const handleConfirmWriteOff = () => {
    if (!writeOffBilletTarget) return;
    onWriteOffBillet(writeOffBilletTarget.id, writeOffMethod, writeOffAmount || writeOffBilletTarget.amount);
    setWriteOffBilletTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Tab Navigation: Dashboard, DRE, Contratos, Financeiro, Boletos, Checkpoints */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-x-auto">
        <div className="flex border-b border-slate-200 min-w-max">
          {[
            { label: 'Dashboard', icon: Home, idx: 0 },
            {
              label: 'Gestão Financeira',
              icon: Activity,
              idx: 7,
            },
            { label: 'Contratos', icon: FileText, idx: 2, badge: contracts.length },
            { label: 'Fluxo Financeiro', icon: DollarSign, idx: 3 },
            {
              label: 'Boletos',
              icon: CreditCard,
              idx: 4,
              badge: billets.filter((b) => b.status === 'Aberto' || b.status === 'Vencido').length,
              badgeColor: 'bg-rose-500 text-white',
            },
            {
              label: 'Contas',
              icon: Landmark,
              idx: 6,
            },
            {
              label: 'BD',
              icon: Database,
              idx: 5,
              badge: checkpoints.length > 0 ? checkpoints.length : undefined,
              badgeColor: 'bg-indigo-600 text-white',
            },
          ].map((tab) => {


            const Icon = tab.icon;
            const isActive = activeTab === tab.idx;
            return (
              <button
                key={tab.label}
                onClick={() => setActiveTab(tab.idx)}
                className={`py-3.5 px-5 flex items-center space-x-2 text-xs font-semibold border-b-2 transition ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && Boolean(tab.badge) && (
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
              <p className="text-2xl font-bold text-emerald-600 mt-2 font-mono tabular-nums">
                R$ {receitaBrutaTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-slate-400 mt-1">Mensalidades & Matrículas</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Despesas Totais</span>
              <p className="text-2xl font-bold text-rose-600 mt-2 font-mono tabular-nums">
                R$ {totalDespesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-slate-400 mt-1">Folha, Aluguel e Serviços</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Resultado Líquido</span>
              <p
                className={`text-2xl font-bold mt-2 font-mono tabular-nums ${
                  resultadoEbitda >= 0 ? 'text-indigo-600' : 'text-rose-600'
                }`}
              >
                R$ {resultadoEbitda.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-slate-400 mt-1">Superávit da unidade ({margemLucroPercent}% margem)</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">A Vencer / Atrasados</span>
              <p className="text-2xl font-bold text-amber-600 mt-2 font-mono tabular-nums">
                R$ {(totalEmAberto + totalVencido).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-rose-500 font-semibold mt-1 font-mono tabular-nums">
                R$ {totalVencido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} em atraso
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
                <span className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
                  R$ {totalPago.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Inadimplência Atual:</span>
                <span className="text-lg font-bold text-rose-600 font-mono tabular-nums">
                  {billets.length > 0
                    ? Math.round((billets.filter((b) => b.status === 'Vencido').length / billets.length) * 100)
                    : 0}%
                </span>
              </div>
              <button
                onClick={() => setActiveTab(4)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition"
              >
                Gerenciar e Dar Baixa nos Boletos →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CENTRAL DE GESTÃO DE CONTRATOS */}
      {activeTab === 2 && <ContractManagementView />}




      {/* TAB 3: FINANCEIRO / FLUXO DE CAIXA UNIFICADO */}
      {activeTab === 3 && <CaixaVendasView />}

      {/* TAB 4: BAIXA DE BOLETOS (WriteOffBillets) */}
      {activeTab === 4 && (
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
                    <th className="p-3.5 text-right">Ações</th>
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

                        <td className="p-3.5 font-mono tabular-nums">
                          {new Date(b.dueDate).toLocaleDateString('pt-BR')}
                        </td>

                        <td className="p-3.5 font-bold text-slate-900 text-sm font-mono tabular-nums">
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
                            <span className="text-emerald-700 font-medium font-mono tabular-nums">
                              {new Date(b.paidDate).toLocaleDateString('pt-BR')} via {b.paymentMethod}
                            </span>
                          ) : (
                            <span className="text-slate-400">Em aberto</span>
                          )}
                        </td>

                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            {b.status !== 'Pago' && (
                              <button
                                onClick={() => {
                                  setWriteOffBilletTarget(b);
                                  setWriteOffAmount(b.amount);
                                }}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs flex items-center space-x-1 shadow-xs transition"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Dar Baixa PIX</span>
                              </button>
                            )}
                            <button
                              onClick={() => onOpenBillet(b)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium text-xs flex items-center space-x-1 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{b.status === 'Pago' ? 'Ver Recibo' : 'Ver Boleto'}</span>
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

      {/* TAB 5: CHECKPOINTS & BANCO DE DADOS (MOTOR GOOGLE DRIVE + SHEETS v2.0) */}
      {activeTab === 5 && (
        <div className="space-y-6">
          {/* Motor Nuvem v2.0 Card */}
          <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-indigo-600" />
                  Motor Universal v2.0 — Conexão Google Drive + Sheets (NoSQL + Batch Mirroring)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Conecte seu Google Apps Script WebApp para persistência em formato JSON documental no Drive e espelhamento em lote no Sheets.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                    driveConfig.syncStatus === 'connected'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : driveConfig.syncStatus === 'error'
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      driveConfig.syncStatus === 'connected'
                        ? 'bg-emerald-500 animate-pulse'
                        : driveConfig.syncStatus === 'error'
                        ? 'bg-rose-500'
                        : 'bg-slate-400'
                    }`}
                  />
                  {driveConfig.syncStatus === 'connected'
                    ? 'Motor Nuvem Conectado'
                    : driveConfig.syncStatus === 'error'
                    ? 'Erro de Conexão'
                    : 'Desconectado'}
                </span>
                <button
                  onClick={() => setShowCodeSnippet(!showCodeSnippet)}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition"
                >
                  <Code2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{showCodeSnippet ? 'Ocultar Código.gs' : 'Ver Código Apps Script'}</span>
                </button>
              </div>
            </div>

            {/* Apps Script Code Expander */}
            {showCodeSnippet && (
              <div className="p-4 bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 space-y-4 font-mono text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <span className="text-emerald-400 text-xs font-bold block">
                      Código.gs — Motor Universal Enterprise v2.0 (Google Drive + Sheets)
                    </span>
                    <span className="text-slate-400 text-[11px] font-sans">
                      Código limpo, formatado linha a linha com suporte a LockService, CacheService e gravação em lote (Batch).
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(APPS_SCRIPT_SOURCE_CODE);
                      alert('Código Apps Script copiado na íntegra para a sua área de transferência!');
                    }}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-sans font-semibold flex items-center gap-1.5 transition shadow-xs"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Código Completo (Código.gs)</span>
                  </button>
                </div>

                {/* Step-by-step instructions */}
                <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-800 font-sans text-xs space-y-2 text-slate-300">
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    Passo a Passo Obrigatório para Publicar no Google Apps Script:
                  </p>
                  <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300">
                    <li>Acesse <strong className="text-white">script.new</strong> no seu navegador (com sua conta Google).</li>
                    <li>Apague todo o código existente em <code className="text-indigo-300 font-mono">Código.gs</code> e cole o código completo abaixo.</li>
                    <li>Clique no ícone de disquete <strong className="text-white">Salvar projeto</strong> (ou Ctrl+S).</li>
                    <li>Clique no botão azul superior: <strong className="text-white">Implantar &gt; Nova implantação</strong>.</li>
                    <li>No ícone de engrenagem à esquerda, selecione o tipo: <strong className="text-white">App da Web</strong>.</li>
                    <li>Defina a descrição (ex: <em>Motor Banco LearnUp v2.0</em>).</li>
                    <li>Em <strong className="text-emerald-400">Executar como</strong>, escolha: <strong className="text-white">Eu (seu-email@gmail.com)</strong>.</li>
                    <li>Em <strong className="text-emerald-400">Quem tem acesso</strong>, selecione: <strong className="text-white">Qualquer pessoa (Anyone)</strong>.</li>
                    <li>Clique em <strong className="text-white">Implantar</strong>, autorize as permissões da conta Google e copie a <strong className="text-indigo-300">URL do App da Web</strong> terminada em <code className="text-indigo-300 font-mono">/exec</code> para a caixa abaixo.</li>
                  </ol>
                </div>

                {/* Code Preview Viewport */}
                <div className="relative">
                  <pre className="max-h-96 overflow-y-auto p-4 bg-slate-900 rounded-xl border border-slate-800 text-[11px] leading-relaxed font-mono text-emerald-300 selection:bg-indigo-600 selection:text-white">
                    {APPS_SCRIPT_SOURCE_CODE}
                  </pre>
                </div>
              </div>
            )}

            {/* Config Form */}
            <form onSubmit={handleSaveDriveSettings} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">
                    URL do WebApp do Google Apps Script (doGet / doPost)
                  </label>
                  <input
                    type="url"
                    placeholder="https://script.google.com/macros/s/.../exec"
                    value={driveConfig.webappUrl}
                    onChange={(e) => setDriveConfig({ ...driveConfig, webappUrl: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-indigo-600" />
                    <span>API Token / Secret (Opcional)</span>
                  </label>
                  <input
                    type="password"
                    placeholder="Chave secreta API_SECRET..."
                    value={driveConfig.apiToken || ''}
                    onChange={(e) => setDriveConfig({ ...driveConfig, apiToken: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-semibold flex items-center gap-1.5 transition"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar URL & Token</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestDriveConnection}
                    disabled={isDriveLoading}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center gap-1.5 shadow-xs transition disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isDriveLoading ? 'animate-spin' : ''}`} />
                    <span>Testar Conexão</span>
                  </button>
                </div>

                {driveConfig.lastSyncTimestamp && (
                  <span className="text-slate-400 font-mono text-[11px]">
                    Última sinc: {new Date(driveConfig.lastSyncTimestamp).toLocaleString('pt-BR')}
                  </span>
                )}
              </div>
            </form>

            {/* Status Message Alert */}
            {driveStatusMsg && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                  driveStatusMsg.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : driveStatusMsg.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                }`}
              >
                <span>{driveStatusMsg.text}</span>
                <button onClick={() => setDriveStatusMsg(null)} className="text-slate-400 hover:text-slate-700">
                  ✕
                </button>
              </div>
            )}

            {/* Direct Sync Action Buttons */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 text-xs">
              <h4 className="font-bold text-slate-900 flex items-center gap-2">
                <CloudUpload className="w-4 h-4 text-indigo-600" />
                Operações Sincronizadas na Nuvem (Google Drive + Sheets)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  onClick={handlePushToDrive}
                  disabled={isDriveLoading}
                  className="p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold flex flex-col items-center justify-center gap-1 shadow-xs transition disabled:opacity-50 text-center"
                >
                  <CloudUpload className="w-5 h-5" />
                  <span>Sincronizar com a Nuvem</span>
                  <span className="text-[10px] opacity-80 font-normal">Envia banco mestre JSON & expelho no Sheets</span>
                </button>

                <button
                  onClick={handleFetchFromDrive}
                  disabled={isDriveLoading}
                  className="p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex flex-col items-center justify-center gap-1 shadow-xs transition disabled:opacity-50 text-center"
                >
                  <CloudDownload className="w-5 h-5" />
                  <span>Baixar Dados da Nuvem</span>
                  <span className="text-[10px] opacity-80 font-normal">Restaura banco de dados local via Drive</span>
                </button>

                <button
                  onClick={handleCreateDriveCheckpoint}
                  disabled={isDriveLoading}
                  className="p-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold flex flex-col items-center justify-center gap-1 shadow-xs transition disabled:opacity-50 text-center"
                >
                  <Save className="w-5 h-5 text-indigo-400" />
                  <span>Criar Checkpoint no Drive</span>
                  <span className="text-[10px] opacity-80 font-normal">Gera snapshot timestamped na pasta SistemaEscolar_DB</span>
                </button>
              </div>
            </div>

            {/* Remote Drive Files Table */}
            {driveFilesList.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <Database className="w-4 h-4 text-slate-500" />
                  Arquivos & Checkpoints Remotos no Google Drive ({driveFilesList.length})
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                      <tr>
                        <th className="p-3">Nome do Arquivo</th>
                        <th className="p-3">Tipo / Status</th>
                        <th className="p-3">Tamanho</th>
                        <th className="p-3">Última Atualização</th>
                        <th className="p-3 text-right">Link no Drive</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {driveFilesList.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50 transition">
                          <td className="p-3 font-mono font-bold text-slate-900">{f.name}</td>
                          <td className="p-3">
                            {f.isRoot ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                                BANCO MESTRE JSON
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded font-semibold text-[10px]">
                                CHECKPOINT DRIVE
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-mono tabular-nums text-slate-600">
                            {(f.size / 1024).toFixed(1)} KB
                          </td>
                          <td className="p-3 font-mono tabular-nums text-slate-600">
                            {new Date(f.lastUpdated).toLocaleString('pt-BR')}
                          </td>
                          <td className="p-3 text-right">
                            <a
                              href={f.url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg inline-flex items-center gap-1 text-[11px] font-medium"
                            >
                              <ExternalLink className="w-3 h-3 text-slate-500" />
                              <span>Abrir no Drive</span>
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Local Checkpoints & JSON Backup Section */}
          <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Database className="w-5 h-5 text-indigo-600" />
                  Central de Checkpoints & Backups Locais (.JSON)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Crie pontos de restauração (checkpoints) em tempo real no navegador, exporte backups em JSON ou restaure versões anteriores do sistema.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleExportJSON}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Exportar Backup Completo (.JSON)</span>
                </button>

                <label className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer transition">
                  <Upload className="w-4 h-4 text-indigo-600" />
                  <span>Importar Arquivo .JSON</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImportJSON}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Quick Checkpoint Creation */}
            <div className="bg-indigo-50/60 p-4 rounded-xl border border-indigo-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 flex-1 min-w-[280px]">
                <Save className="w-5 h-5 text-indigo-600 shrink-0" />
                <div className="w-full">
                  <label className="font-bold text-indigo-950 block mb-1">
                    Criar Ponto de Restauração / Checkpoint Local
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Checkpoint Antes da Matrícula de Turmas de Inglês..."
                    value={newCheckpointName}
                    onChange={(e) => setNewCheckpointName(e.target.value)}
                    className="w-full p-2 bg-white border border-indigo-200 rounded-lg outline-none focus:ring-1 focus:ring-indigo-500 text-xs font-medium"
                  />
                </div>
              </div>

              <button
                onClick={() => handleCreateCheckpoint()}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs transition shrink-0"
              >
                Salvar Checkpoint Agora
              </button>
            </div>

            {/* Saved Checkpoints History List */}
            <div className="space-y-3">
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-slate-500" />
                Histórico de Checkpoints do Sistema ({checkpoints.length})
              </h4>

              {checkpoints.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-2xl border border-dashed">
                  Nenhum checkpoint salvo manualmente até o momento. Clique em &quot;Salvar Checkpoint Agora&quot; acima para registrar seu primeiro snapshot de segurança.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                      <tr>
                        <th className="p-3">Nome / Descrição do Checkpoint</th>
                        <th className="p-3">Data & Hora de Criação</th>
                        <th className="p-3">Total de Tabelas Mapeadas</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {checkpoints.map((chk) => (
                        <tr key={chk.id} className="hover:bg-slate-50 transition">
                          <td className="p-3 font-bold text-slate-900">{chk.label}</td>
                          <td className="p-3 font-mono tabular-nums text-slate-600">
                            {new Date(chk.timestamp).toLocaleDateString('pt-BR')} às{' '}
                            {new Date(chk.timestamp).toLocaleTimeString('pt-BR')}
                          </td>
                          <td className="p-3 font-mono text-indigo-600 font-semibold">
                            {Object.keys(chk.data).length} coleções
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => handleRestoreCheckpoint(chk)}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 shadow-xs transition"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Restaurar Este Checkpoint</span>
                            </button>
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
      )}

      {/* Tab 6: Contas Bancárias & Plano de Contas */}
      {activeTab === 6 && (
        <ContasBancarias />
      )}

      {/* Tab 7: Gestão Financeira Completa & Produtividade */}
      {activeTab === 7 && (
        <FinanceiroPage onBackToDashboard={() => setActiveTab(0)} />
      )}

      {/* Quick Write-off Modal */}
      {writeOffBilletTarget && (


        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Dar Baixa Manual em Mensalidade</h3>
              <button onClick={() => setWriteOffBilletTarget(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                <p className="font-bold text-slate-900">{writeOffBilletTarget.studentName}</p>
                <p className="text-slate-600">Ref: {writeOffBilletTarget.referenceMonth} • Vencimento: {writeOffBilletTarget.dueDate}</p>
                <p className="font-bold text-indigo-700 font-mono text-sm mt-1">Valor: R$ {writeOffBilletTarget.amount.toFixed(2)}</p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Método de Recebimento</label>
                <select
                  value={writeOffMethod}
                  onChange={(e) => setWriteOffMethod(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-semibold"
                >
                  <option value="Pix">Pix / QR Code Instantâneo</option>
                  <option value="Boleto">Boleto Bancário</option>
                  <option value="Cartão">Cartão de Crédito/Débito</option>
                  <option value="Dinheiro">Dinheiro Espécie no Balcão</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Valor Efetivamente Recebido (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={writeOffAmount}
                  onChange={(e) => setWriteOffAmount(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none font-bold text-slate-900 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setWriteOffBilletTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmWriteOff}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Confirmar Quitação
                </button>
              </div>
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
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-bold font-mono"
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

