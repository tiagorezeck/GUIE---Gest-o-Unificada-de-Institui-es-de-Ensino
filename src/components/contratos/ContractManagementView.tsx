import React, { useState, useMemo } from 'react';
import { useSchoolStore } from '../../services/store';
import { Contract, ContractTemplate, SchoolRepresentative } from '../../types';
import { formatBRL, formatDateBRL } from '../../utils/contractEngine';
import { TemplateEditorModal } from './TemplateEditorModal';
import { GenerateContractModal } from './GenerateContractModal';
import { ContractViewModal } from './ContractViewModal';
import { RepresentativesConfigModal } from './RepresentativesConfigModal';
import { GuieSignModal } from './GuieSignModal';
import { 
  FileText, Edit3, Plus, Search, Filter, CheckCircle, Clock, 
  XCircle, Printer, Eye, PenTool, ShieldCheck, UserCheck, DollarSign,
  FileSpreadsheet, ArrowUpRight, History, LayoutGrid, List, Lock 
} from 'lucide-react';
import { toast } from 'sonner';

export const ContractManagementView: React.FC = () => {
  const store = useSchoolStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | 'Assinado' | 'Pendente' | 'Cancelado' | 'Rascunho'>('Todos');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modal active states
  const [isTemplateEditorOpen, setIsTemplateEditorOpen] = useState(false);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isRepsModalOpen, setIsRepsModalOpen] = useState(false);
  const [viewingContract, setViewingContract] = useState<Contract | null>(null);
  const [guieSignContract, setGuieSignContract] = useState<Contract | null>(null);

  const liveViewingContract = useMemo(
    () => (viewingContract ? (store.contracts || []).find((c) => c.id === viewingContract.id) || viewingContract : null),
    [viewingContract, store.contracts]
  );

  // Active default template or template 0
  const activeTemplate = useMemo(() => {
    return store.contractTemplates?.find((t) => t.isDefault) || store.contractTemplates?.[0] || {
      id: 'tmpl-padrao',
      title: 'Contrato Padrão de Prestação de Serviços Educacionais',
      description: 'Modelo oficial para matrículas em cursos e turmas regulares.',
      presentationText: 'Pelo presente instrumento particular, as partes ajustam as cláusulas seguintes:',
      clauses: [],
      isDefault: true,
      version: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: 'Administrador',
    };
  }, [store.contractTemplates]);

  // Filtered Contracts
  const filteredContracts = useMemo(() => {
    return (store.contracts || []).filter((c) => {
      const matchesSearch =
        c.contractNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.studentCpf.includes(searchTerm) ||
        c.courseName.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesStatus = statusFilter === 'Todos' || c.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [store.contracts, searchTerm, statusFilter]);

  // Stats
  const stats = useMemo(() => {
    const all = store.contracts || [];
    const totalCount = all.length;
    const signedCount = all.filter((c) => c.status === 'Assinado' || (!!c.signatureDataUrl && !!c.schoolSignatureDataUrl)).length;
    const pendingCount = all.filter((c) => c.status === 'Pendente').length;
    const totalValue = all.filter((c) => c.status !== 'Cancelado').reduce((acc, c) => acc + (c.totalAmount || 0), 0);

    return { totalCount, signedCount, pendingCount, totalValue };
  }, [store.contracts]);

  const handleSignClient = (contractId: string, sigData: string, name: string) => {
    store.signContractClient(contractId, sigData, name);
    if (viewingContract && viewingContract.id === contractId) {
      setViewingContract({
        ...viewingContract,
        signatureDataUrl: sigData,
        signedAt: new Date().toISOString(),
        signedByName: name,
        status: viewingContract.schoolSignatureDataUrl ? 'Assinado' : 'Pendente',
      });
    }
  };

  const handleSignSchool = (contractId: string, sigData: string, name: string) => {
    store.signContractSchool(contractId, sigData, name);
    if (viewingContract && viewingContract.id === contractId) {
      setViewingContract({
        ...viewingContract,
        schoolSignatureDataUrl: sigData,
        schoolSignedAt: new Date().toISOString(),
        schoolSignedByName: name,
        status: viewingContract.signatureDataUrl ? 'Assinado' : 'Pendente',
      });
    }
  };

  const handleCancel = (contractId: string) => {
    const target = (store.contracts || []).find((c) => c.id === contractId);
    if (target?.isLockedSigned) {
      toast.error('Contrato já autenticado pelo GUIE SIGN e bloqueado contra cancelamento/edição. Crie uma nova versão.');
      return;
    }
    if (window.confirm('Tem certeza de que deseja cancelar este contrato? O status será alterado para Cancelado.')) {
      try {
        store.cancelContract(contractId);
        toast.info('Contrato cancelado.');
      } catch (err: any) {
        toast.error(err?.message || 'Não foi possível cancelar este contrato.');
      }
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Action Banner Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-2 bg-indigo-600 rounded-xl text-white">
              <FileText className="w-6 h-6" />
            </span>
            <h2 className="text-xl font-black tracking-tight">
              Módulo de Gestão de Contratos Digitais
            </h2>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
            Edição de modelo padrão com marcadores automáticos, integração com cadastros da escola e assinatura digital para cliente e representante legal.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setIsTemplateEditorOpen(true)}
            className="px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white rounded-2xl text-xs font-black transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <Edit3 className="w-4 h-4" />
            <span>Editar Modelo do Contrato</span>
          </button>

          <button
            onClick={() => setIsGenerateModalOpen(true)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Gerar Novo Contrato</span>
          </button>

          <button
            onClick={() => setIsRepsModalOpen(true)}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-2xl transition border border-slate-700"
            title="Representantes Autorizados da Escola"
          >
            <UserCheck className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Total de Contratos</span>
            <FileText className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-black font-mono text-slate-900">
            {stats.totalCount}
          </p>
          <span className="text-[11px] text-slate-400">Contratos gerados no sistema</span>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Assinados (Ambas Partes)</span>
            <CheckCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black font-mono text-emerald-600">
            {stats.signedCount}
          </p>
          <span className="text-[11px] text-slate-400">Formalizados com biometria digital</span>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Pendentes de Assinatura</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black font-mono text-amber-600">
            {stats.pendingCount}
          </p>
          <span className="text-[11px] text-slate-400">Aguardando cliente ou representante</span>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Faturamento Contratado</span>
            <DollarSign className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-black font-mono text-blue-600">
            {formatBRL(stats.totalValue)}
          </p>
          <span className="text-[11px] text-slate-400">Volume financeiro acumulado</span>
        </div>
      </div>

      {/* Filter, Search and View Mode Toggle Bar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto flex-1">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nº contrato, aluno, CPF ou curso..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-2xl text-xs outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
            {(['Todos', 'Assinado', 'Pendente', 'Cancelado', 'Rascunho'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white shadow-xs font-extrabold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* View Mode Toggle: Bloco vs Lista */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              viewMode === 'grid'
                ? 'bg-white text-indigo-700 shadow-xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Visualização em Bloco (Cards)"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Blocos</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              viewMode === 'table'
                ? 'bg-white text-indigo-700 shadow-xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Visualização em Lista (Tabela)"
          >
            <List className="w-3.5 h-3.5" />
            <span>Lista</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredContracts.length === 0 && (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 space-y-3">
          <FileText className="w-12 h-12 text-slate-300 mx-auto" />
          <h4 className="font-bold text-slate-700 text-sm">Nenhum contrato encontrado</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Não há contratos que correspondam ao filtro ou termo de pesquisa pesquisado.
          </p>
        </div>
      )}

      {/* VIEW 1: CONTRACT CARDS GRID (BLOCOS) */}
      {viewMode === 'grid' && filteredContracts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredContracts.map((c) => {
            const isClientSigned = !!c.signatureDataUrl;
            const isSchoolSigned = !!c.schoolSignatureDataUrl;
            const isFullySigned = c.status === 'Assinado' || (isClientSigned && isSchoolSigned);

            return (
              <div
                key={c.id}
                className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-indigo-300 transition group"
              >
                <div className="space-y-3">
                  {/* Number & Status */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-xl">
                        <FileText className="w-4 h-4" />
                      </span>
                      <span className="font-mono font-black text-xs text-slate-900">
                        {c.contractNumber}
                      </span>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        isFullySigned
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.status === 'Cancelado'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>

                  {/* Contratante & Aluno */}
                  <div className="space-y-1">
                    <h4 className="font-extrabold text-sm text-slate-900 leading-snug group-hover:text-indigo-600 transition">
                      {c.studentName}
                    </h4>
                    <p className="text-xs text-slate-500 font-mono">
                      CPF: {c.studentCpf}
                    </p>
                    <p className="text-xs text-slate-700 font-semibold">
                      Curso: {c.courseName} ({c.className})
                    </p>
                  </div>

                  {/* Financial Summary */}
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Valor Contratado
                      </span>
                      <span className="font-mono font-black text-slate-900 text-sm">
                        {formatBRL(c.totalAmount)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Condições
                      </span>
                      <span className="font-mono font-bold text-slate-700">
                        {c.installments}x de {formatBRL(c.installmentValue)}
                      </span>
                    </div>
                  </div>

                  {/* Signatures Progress Badges */}
                  <div className="space-y-1.5 pt-1 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Assinatura Cliente:</span>
                      {isClientSigned ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Assinado ({c.signedByName || 'Cliente'})
                        </span>
                      ) : (
                        <span className="text-amber-600 font-medium flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Pendente
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Assinatura Escola:</span>
                      {isSchoolSigned ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Assinado ({c.schoolSignedByName || 'Representante'})
                        </span>
                      ) : (
                        <span className="text-amber-600 font-medium flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> Pendente
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Footer Action Buttons */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => setViewingContract(c)}
                    className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 flex-1 justify-center"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Visualizar / Assinar</span>
                  </button>

                  {!c.isLockedSigned && c.status !== 'Cancelado' ? (
                    <button
                      onClick={() => handleCancel(c.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition"
                      title="Cancelar Contrato"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  ) : c.isLockedSigned ? (
                    <span className="p-1.5 text-emerald-600" title="Autenticado e Bloqueado pelo GUIE SIGN">
                      <Lock className="w-4 h-4" />
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: CONTRACT TABLE (LISTA) */}
      {viewMode === 'table' && filteredContracts.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="p-4">Contrato Nº</th>
                  <th className="p-4">Aluno / CPF</th>
                  <th className="p-4">Curso & Turma</th>
                  <th className="p-4 text-right">Valor Contratado</th>
                  <th className="p-4 text-center">Condições</th>
                  <th className="p-4 text-center">Assinatura Cliente</th>
                  <th className="p-4 text-center">Assinatura Escola</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContracts.map((c) => {
                  const isClientSigned = !!c.signatureDataUrl;
                  const isSchoolSigned = !!c.schoolSignatureDataUrl;
                  const isFullySigned = c.status === 'Assinado' || (isClientSigned && isSchoolSigned);

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition">
                      {/* Contrato Nº */}
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                            <FileText className="w-3.5 h-3.5" />
                          </span>
                          <div>
                            <span className="font-mono font-bold text-slate-900 block">
                              {c.contractNumber}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {formatDateBRL(c.startDate)}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Aluno / CPF */}
                      <td className="p-4">
                        <p className="font-bold text-slate-900">{c.studentName}</p>
                        <p className="text-[11px] text-slate-500 font-mono">CPF: {c.studentCpf}</p>
                      </td>

                      {/* Curso & Turma */}
                      <td className="p-4">
                        <p className="font-semibold text-slate-800">{c.courseName}</p>
                        <p className="text-[11px] text-slate-500">{c.className}</p>
                      </td>

                      {/* Valor Contratado */}
                      <td className="p-4 text-right font-mono font-bold text-slate-900 text-sm">
                        {formatBRL(c.totalAmount)}
                      </td>

                      {/* Condições */}
                      <td className="p-4 text-center">
                        <span className="px-2.5 py-1 bg-slate-100 rounded-lg font-mono text-[11px] font-bold text-slate-700">
                          {c.installments}x de {formatBRL(c.installmentValue)}
                        </span>
                      </td>

                      {/* Assinatura Cliente */}
                      <td className="p-4 text-center">
                        {isClientSigned ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle className="w-3 h-3" />
                            <span>{c.signedByName || 'Cliente'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>Pendente</span>
                          </span>
                        )}
                      </td>

                      {/* Assinatura Escola */}
                      <td className="p-4 text-center">
                        {isSchoolSigned ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle className="w-3 h-3" />
                            <span>{c.schoolSignedByName || 'Escola'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>Pendente</span>
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="p-4 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase inline-block ${
                            isFullySigned
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.status === 'Cancelado'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>

                      {/* Ações */}
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setViewingContract(c)}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                            title="Visualizar ou Assinar Contrato"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Abrir</span>
                          </button>

                          {c.status !== 'Cancelado' && (
                            <button
                              onClick={() => handleCancel(c.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                              title="Cancelar Contrato"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODALS */}
      {isTemplateEditorOpen && (
        <TemplateEditorModal
          template={activeTemplate}
          versions={store.contractTemplateVersions || []}
          onSave={(t, summary) => store.saveContractTemplate(t, summary)}
          onClose={() => setIsTemplateEditorOpen(false)}
        />
      )}

      {isGenerateModalOpen && (
        <GenerateContractModal
          students={store.students || []}
          classes={store.classes || []}
          courses={store.courses || []}
          schoolInfo={store.schoolInfo}
          templates={store.contractTemplates || [activeTemplate]}
          representatives={store.schoolRepresentatives || []}
          colaboradores={store.colaboradores || []}
          defaultWitnesses={store.defaultWitnesses || []}
          onRandomizeWitnesses={() => store.randomizeDefaultWitnesses()}
          onSaveContract={(c) => store.saveContract(c)}
          onClose={() => setIsGenerateModalOpen(false)}
        />
      )}

      {isRepsModalOpen && (
        <RepresentativesConfigModal
          representatives={store.schoolRepresentatives || []}
          onSaveRepresentative={(r) => store.saveSchoolRepresentative(r)}
          onDeleteRepresentative={(id) => store.deleteSchoolRepresentative(id)}
          onClose={() => setIsRepsModalOpen(false)}
        />
      )}

      {liveViewingContract && (
        <ContractViewModal
          contract={liveViewingContract}
          schoolInfo={store.schoolInfo}
          representatives={store.schoolRepresentatives || []}
          currentUserRole={store.currentUser.role}
          guieSignAudits={store.guieSignAudits || []}
          onClose={() => setViewingContract(null)}
          onSignClient={handleSignClient}
          onSignSchool={handleSignSchool}
          onOpenGuieSign={(ct) => {
            setViewingContract(null);
            setGuieSignContract(ct);
          }}
          onCreateNewVersion={(id) => {
            const next = store.createNewContractVersion(id, store.currentUser.name);
            if (next) {
              setViewingContract(next);
              toast.success(`Nova versão ${next.contractNumber} gerada!`);
            }
          }}
          onUpdateEmailLogs={(cId, logs) => store.updateGuieSignEmailLogs(cId, logs)}
        />
      )}

      {guieSignContract && (
        <GuieSignModal
          contract={guieSignContract}
          student={(store.students || []).find((s) => s.id === guieSignContract.studentId)}
          schoolInfo={store.schoolInfo}
          representatives={store.schoolRepresentatives || []}
          defaultWitnesses={store.defaultWitnesses || []}
          onCompleted={(cId, record, sigUrl, extra) => {
            const updated = store.completeGuieSignContract(cId, record, sigUrl, extra);
            if (updated) {
              setViewingContract(updated);
            }
          }}
          onSaveAudit={(entry) => store.saveGuieSignAudit(entry)}
          onUpdateEmailLogs={(cId, logs) => store.updateGuieSignEmailLogs(cId, logs)}
          onClose={() => {
            const latest = (store.contracts || []).find((c) => c.id === guieSignContract.id);
            setGuieSignContract(null);
            if (latest) setViewingContract(latest);
          }}
        />
      )}
    </div>
  );
};
