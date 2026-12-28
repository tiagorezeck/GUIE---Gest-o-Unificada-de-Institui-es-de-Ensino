import React, { useState, useMemo } from 'react';
import { useSchoolStore } from '../../services/store';
import { Contract, ContractTemplate } from '../../types';
import { DEFAULT_FICHA_TEXTS, formatBRL, formatDateBRL } from '../../utils/contractEngine';
import { TemplateEditorModal } from './TemplateEditorModal';
import { GenerateContractModal } from './GenerateContractModal';
import { ContractViewModal } from './ContractViewModal';
import { ContractAddendumModal } from './ContractAddendumModal';
import { RepresentativesConfigModal } from './RepresentativesConfigModal';
import { GuieSignModal } from './GuieSignModal';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import {
  FileText,
  FilePlus2,
  Edit3,
  Plus,
  Search,
  CheckCircle,
  Clock,
  XCircle,
  Eye,
  UserCheck,
  DollarSign,
  LayoutGrid,
  List,
  Lock,
  Copy,
  Trash2,
  Star,
  RotateCcw,
  Layers,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';

export const ContractManagementView: React.FC = () => {
  const store = useSchoolStore();

  const [sectionTab, setSectionTab] = useState<'contratos' | 'modelos'>('contratos');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | 'Assinado' | 'Pendente' | 'Cancelado' | 'Rascunho'>('Todos');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modal active states
  const [editingTemplateState, setEditingTemplateState] = useState<{
    template: ContractTemplate;
    isNew: boolean;
  } | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [preSelectedTemplateId, setPreSelectedTemplateId] = useState<string | undefined>(undefined);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [isRepsModalOpen, setIsRepsModalOpen] = useState(false);
  const [viewingContract, setViewingContract] = useState<Contract | null>(null);
  const [addendumContract, setAddendumContract] = useState<Contract | null>(null);
  const [guieSignContract, setGuieSignContract] = useState<Contract | null>(null);
  const [rescindModalContract, setRescindModalContract] = useState<Contract | null>(null);
  const [rescindReason, setRescindReason] = useState('Rescisão / Saída voluntária do aluno');
  const [rescindRemoveStudent, setRescindRemoveStudent] = useState(true);
  const [rescindBilletAction, setRescindBilletAction] = useState<
    'cancel_all_open' | 'cancel_future_only' | 'keep_all'
  >('cancel_all_open');
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'warning' | 'default';
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });

  const liveViewingContract = useMemo(
    () => (viewingContract ? (store.contracts || []).find((c) => c.id === viewingContract.id) || viewingContract : null),
    [viewingContract, store.contracts]
  );

  const templatesList = store.contractTemplates || [];

  const activeTemplate = useMemo(() => {
    return (
      templatesList.find((t) => t.isDefault) ||
      templatesList[0] || {
        id: 'tmpl-padrao',
        title: 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS',
        description: 'Modelo oficial padrão para matrículas em cursos e turmas regulares.',
        presentationText: 'Pelo presente instrumento particular, as partes ajustam as cláusulas seguintes:',
        clauses: [],
        includeFichaMatricula: true,
        ...DEFAULT_FICHA_TEXTS,
        isDefault: true,
        version: 1,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Administrador',
      }
    );
  }, [templatesList]);

  const officialDefaultTemplate = useMemo(
    () => templatesList.find((t) => t.id === 'tmpl-padrao') || activeTemplate,
    [templatesList, activeTemplate]
  );

  // Filtered Contracts
  const filteredContracts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const qDigits = searchTerm.replace(/\D/g, '');
    return (store.contracts || []).filter((c) => {
      const matchesSearch =
        !q ||
        (c.contractNumber || '').toLowerCase().includes(q) ||
        (c.studentName || '').toLowerCase().includes(q) ||
        (c.studentCpf || '').toLowerCase().includes(q) ||
        (qDigits.length > 0 && (c.studentCpf || '').replace(/\D/g, '').includes(qDigits)) ||
        (c.responsibleCpf || '').toLowerCase().includes(q) ||
        (qDigits.length > 0 && (c.responsibleCpf || '').replace(/\D/g, '').includes(qDigits)) ||
        (c.courseName || '').toLowerCase().includes(q);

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

  const handleCreateBlankTemplate = () => {
    const blankTemplate: ContractTemplate = {
      id: `tmpl-${Date.now()}`,
      title: 'NOVO MODELO DE CONTRATO PERSONALIZADO',
      description: 'Modelo personalizado criado pela administração.',
      presentationText:
        'Pelo presente instrumento particular, de um lado {{empresa.nome}} ({{empresa.fantasia}}), inscrita no CNPJ {{empresa.cnpj}}, e de outro lado {{contratante.nome}}, CPF {{contratante.cpf_cnpj}}, responsável pelo(a) aluno(a) {{aluno.nome}}, ajustam as cláusulas a seguir:',
      clauses: [
        {
          id: `cls-${Date.now()}-1`,
          title: 'CLÁUSULA PRIMEIRA - DO OBJETO',
          body: 'O presente contrato tem por objeto a prestação de serviços educacionais pela CONTRATADA para o curso {{curso.nome}}, turma {{plano.nome}}, no horário {{turma.horario}}.',
        },
        {
          id: `cls-${Date.now()}-2`,
          title: 'CLÁUSULA SEGUNDA - DOS VALORES E PAGAMENTO',
          body: 'Pelos serviços contratados, o CONTRATANTE pagará o valor total de {{contrato.valor_total}}, em {{contrato.quantidade_parcelas}} parcela(s) de {{contrato.valor_parcela}}, com vencimento todo dia {{contrato.dia_vencimento}}.',
        },
      ],
      includeFichaMatricula: true,
      headerSubtitle: DEFAULT_FICHA_TEXTS.headerSubtitle,
      fichaStudentSectionTitle: DEFAULT_FICHA_TEXTS.fichaStudentSectionTitle,
      fichaCourseSectionTitle: DEFAULT_FICHA_TEXTS.fichaCourseSectionTitle,
      fichaPaymentSectionTitle: DEFAULT_FICHA_TEXTS.fichaPaymentSectionTitle,
      paymentNotesText: DEFAULT_FICHA_TEXTS.paymentNotesText,
      closingNoteText: '',
      isDefault: false,
      version: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: store.currentUser?.name || 'Administrador',
    };
    setEditingTemplateState({ template: blankTemplate, isNew: true });
  };

  const handleCloneTemplate = (source: ContractTemplate) => {
    const cloned: ContractTemplate = {
      ...source,
      id: `tmpl-${Date.now()}`,
      title: `${source.title} (Personalizado)`,
      clauses: (source.clauses || []).map((c, idx) => ({
        ...c,
        id: `cls-${Date.now()}-${idx}`,
      })),
      isDefault: false,
      version: 1,
      updatedAt: new Date().toISOString(),
      updatedBy: store.currentUser?.name || 'Administrador',
    };
    setEditingTemplateState({ template: cloned, isNew: true });
  };

  const handleDeleteTemplate = (t: ContractTemplate) => {
    if (t.id === 'tmpl-padrao' || t.isDefault) {
      toast.error('O modelo padrão do sistema é protegido e não pode ser excluído.');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Excluir modelo contratual',
      message: `Deseja excluir o modelo "${t.title}"? Os contratos já emitidos não serão afetados.`,
      confirmLabel: 'Excluir modelo',
      variant: 'danger',
      onConfirm: () => {
        try {
          store.deleteContractTemplate(t.id);
          toast.info('Modelo contratual excluído.');
        } catch (err: any) {
          toast.error(err?.message || 'Não foi possível excluir este modelo.');
        }
        setConfirmState((prev) => ({ ...prev, open: false }));
      },
    });
  };

  const handleRestoreOfficialTemplate = () => {
    setConfirmState({
      open: true,
      title: 'Restaurar Modelo Padrão Oficial',
      message:
        'Deseja restaurar o texto e as 12 cláusulas do Modelo Padrão Oficial do sistema? Seus modelos personalizados extras serão mantidos.',
      confirmLabel: 'Restaurar padrão',
      variant: 'warning',
      onConfirm: () => {
        store.restoreOfficialDefaultTemplate();
        toast.success('Modelo Padrão Oficial restaurado com sucesso!');
        setConfirmState((prev) => ({ ...prev, open: false }));
      },
    });
  };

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
    if (!target || target.status === 'Cancelado') return;
    setRescindReason('Rescisão / Saída voluntária do aluno');
    setRescindRemoveStudent(true);
    setRescindBilletAction('cancel_all_open');
    setRescindModalContract(target);
  };

  const handleConfirmRescind = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescindModalContract) return;
    const reasonText = rescindReason.trim() || 'Rescisão contratual a pedido';
    try {
      store.cancelContract(rescindModalContract.id, {
        allowRescindSigned: true,
        reason: reasonText,
      });

      if (rescindRemoveStudent && rescindModalContract.studentId) {
        const linkedStudent = (store.students || []).find(
          (s) => s.id === rescindModalContract.studentId
        );
        if (linkedStudent && linkedStudent.status !== 'Cancelado') {
          store.cancelStudentEnrollment({
            studentId: linkedStudent.id,
            reason: reasonText,
            notes: `Rescisão via Contrato nº ${rescindModalContract.contractNumber}`,
            billetAction: rescindBilletAction,
            cancelContracts: true,
          });
        }
      }

      toast.info(
        rescindRemoveStudent
          ? `Contrato ${rescindModalContract.contractNumber} rescindido e vaga do aluno liberada.`
          : `Contrato ${rescindModalContract.contractNumber} cancelado/rescindido.`
      );
      setRescindModalContract(null);
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível cancelar este contrato.');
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
            <h2 className="text-xl font-black tracking-tight">Módulo de Gestão de Contratos Digitais</h2>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
            Modelo padrão mantido no sistema, criação e edição completa de modelos e cláusulas, geração automática com dados do aluno/turma/pagamentos e assinatura GUIE SIGN.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setSectionTab(sectionTab === 'modelos' ? 'contratos' : 'modelos')}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95 ${
              sectionTab === 'modelos'
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                : 'bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{sectionTab === 'modelos' ? 'Ver Contratos Emitidos' : 'Criação & Edição de Modelos'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingContract(null);
              setPreSelectedTemplateId(undefined);
              setIsGenerateModalOpen(true);
            }}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Gerar Novo Contrato</span>
          </button>

          <button
            type="button"
            onClick={() => setIsRepsModalOpen(true)}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-2xl transition border border-slate-700"
            title="Representantes Autorizados da Escola"
          >
            <UserCheck className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Section Navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSectionTab('contratos')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition ${
              sectionTab === 'contratos'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Contratos Emitidos ({(store.contracts || []).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('modelos')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition ${
              sectionTab === 'modelos'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Edit3 className="w-4 h-4" />
            <span>Criação e Edição de Modelos ({templatesList.length})</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-500 px-2 hidden sm:block">
          Modelo padrão ativo: <strong className="text-slate-800">{activeTemplate.title}</strong>
        </div>
      </div>

      {/* SECTION 1: CRIAÇÃO E EDIÇÃO DE MODELOS DE CONTRATO */}
      {sectionTab === 'modelos' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Templates Toolbar */}
          <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-600" />
                <span>Área de Criação e Edição de Contratos (Modelos & Cláusulas)</span>
              </h3>
              <p className="text-xs text-slate-500">
                O modelo padrão oficial é mantido no sistema. Crie novos modelos do zero, clone a partir do padrão ou edite textos, títulos e cláusulas livremente.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCreateBlankTemplate}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Criar Modelo do Zero</span>
              </button>

              <button
                type="button"
                onClick={() => handleCloneTemplate(officialDefaultTemplate)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition shadow-xs"
              >
                <Copy className="w-4 h-4" />
                <span>Novo a partir do Padrão</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreOfficialTemplate}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border border-slate-200"
                title="Restaurar o texto original de 12 cláusulas no modelo padrão do sistema"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Padrão</span>
              </button>
            </div>
          </div>

          {/* Templates Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templatesList.map((tmpl) => (
              <div
                key={tmpl.id}
                className={`bg-white rounded-3xl p-5 border shadow-xs flex flex-col justify-between space-y-4 transition ${
                  tmpl.isDefault ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200 hover:border-indigo-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {tmpl.isDefault && (
                          <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-lg text-[10px] font-black uppercase flex items-center gap-1">
                            <Star className="w-3 h-3" /> Padrão do Sistema
                          </span>
                        )}
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-lg text-[10px] font-mono font-bold">
                          v{tmpl.version || 1}.0
                        </span>
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-bold">
                          {(tmpl.clauses || []).length} cláusula(s)
                        </span>
                      </div>
                      <h4 className="font-extrabold text-sm text-slate-900 leading-snug pt-1">{tmpl.title}</h4>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {tmpl.description || 'Modelo contratual configurável com marcadores dinâmicos.'}
                  </p>

                  {/* Quick Clauses Preview Pills */}
                  <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Estrutura do Documento:
                    </div>
                    <div className="text-[11px] text-slate-700 line-clamp-3 leading-relaxed">
                      {tmpl.includeFichaMatricula !== false && (
                        <span className="font-bold text-indigo-700">Ficha de Matrícula Automática • </span>
                      )}
                      {(tmpl.clauses || []).map((c) => c.title).join(' • ') || 'Texto livre sem cláusulas numeradas'}
                    </div>
                  </div>

                  <div className="text-[10px] text-slate-400">
                    Atualizado em {new Date(tmpl.updatedAt || Date.now()).toLocaleString('pt-BR')} por{' '}
                    {tmpl.updatedBy || 'Administração'}
                  </div>
                </div>

                {/* Template Card Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTemplateState({ template: tmpl, isNew: false })}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar Textos & Cláusulas</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingContract(null);
                      setPreSelectedTemplateId(tmpl.id);
                      setIsGenerateModalOpen(true);
                    }}
                    className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Emitir Contrato</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCloneTemplate(tmpl)}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
                    title="Criar novo modelo baseado neste"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicar</span>
                  </button>

                  {!tmpl.isDefault && (
                    <button
                      type="button"
                      onClick={() => {
                        store.setDefaultContractTemplate(tmpl.id);
                        toast.success(`"${tmpl.title}" definido como padrão para novas matrículas!`);
                      }}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1 transition"
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>Tornar Padrão</span>
                    </button>
                  )}

                  {tmpl.id !== 'tmpl-padrao' && !tmpl.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tmpl)}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition ml-auto"
                      title="Excluir modelo personalizado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 2: CONTRATOS EMITIDOS */}
      {sectionTab === 'contratos' && (
        <div className="space-y-6">
          {/* 4 Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold uppercase tracking-wider">Total de Contratos</span>
                <FileText className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="text-2xl font-black font-mono text-slate-900">{stats.totalCount}</p>
              <span className="text-[11px] text-slate-400">Contratos gerados no sistema</span>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold uppercase tracking-wider">Assinados (Ambas Partes)</span>
                <CheckCircle className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-black font-mono text-emerald-600">{stats.signedCount}</p>
              <span className="text-[11px] text-slate-400">Formalizados com biometria digital</span>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold uppercase tracking-wider">Pendentes de Assinatura</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-black font-mono text-amber-600">{stats.pendingCount}</p>
              <span className="text-[11px] text-slate-400">Aguardando cliente ou representante</span>
            </div>

            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-bold uppercase tracking-wider">Faturamento Contratado</span>
                <DollarSign className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-2xl font-black font-mono text-blue-600">{formatBRL(stats.totalValue)}</p>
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
                    type="button"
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
                const isManualSigned = Boolean(c.manualSigned);
                const isFullySigned = c.status === 'Assinado' || isManualSigned || (isClientSigned && isSchoolSigned);
                const canEditContract = !c.isLockedSigned && !c.guieSign && (!isClientSigned || isManualSigned) && c.status !== 'Cancelado';

                return (
                  <div
                    key={c.id}
                    className="bg-white border border-slate-200 rounded-3xl p-5 shadow-xs flex flex-col justify-between space-y-4 hover:border-indigo-300 transition group"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-xl">
                            <FileText className="w-4 h-4" />
                          </span>
                          <span className="font-mono font-black text-xs text-slate-900">{c.contractNumber}</span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {isManualSigned && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Manual
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              c.status === 'Cancelado'
                                ? 'bg-rose-100 text-rose-800'
                                : isFullySigned
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {c.status}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <h4 className="font-extrabold text-sm text-slate-900 leading-snug group-hover:text-indigo-600 transition">
                          {c.studentName}
                        </h4>
                        <p className="text-xs text-slate-500 font-mono">CPF: {c.studentCpf}</p>
                        <p className="text-xs text-slate-700 font-semibold">
                          Curso: {c.courseName} ({c.className})
                        </p>
                        {Array.isArray(c.addendums) && c.addendums.length > 0 && (
                          <p className="text-[11px] font-bold text-indigo-700">
                            {c.addendums.length} {c.addendums.length === 1 ? 'Termo Aditivo vinculado' : 'Termos Aditivos vinculados'}
                          </p>
                        )}
                        {c.status === 'Cancelado' && c.cancellationReason && (
                          <p className="text-[11px] text-rose-700 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200 mt-1">
                            Motivo: {c.cancellationReason}
                          </p>
                        )}
                      </div>

                      <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">Valor Total</span>
                            <span className="font-mono font-black text-slate-900 text-sm">{formatBRL(c.totalAmount)}</span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">Condições</span>
                            <span className="font-mono font-bold text-slate-700">
                              {c.installments}x de {formatBRL(c.installmentValue)}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-200/70">
                          <span>Matrícula: {formatBRL(c.enrollmentFee || 0)}</span>
                          <span>Curso: {formatBRL((c.installments || 0) * (c.installmentValue || 0))}</span>
                          <span>Material: {formatBRL(c.materialFee || 0)}</span>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1 text-[11px]">
                        {isManualSigned ? (
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">Modalidade:</span>
                            <span className="text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5" /> Assinado Manualmente (Legado)
                            </span>
                          </div>
                        ) : (
                          <>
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
                          </>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingContract(c)}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 flex-1 justify-center"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isManualSigned ? 'Ver Registro' : 'Visualizar / Assinar'}</span>
                      </button>

                      {canEditContract && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingContract(c);
                            setPreSelectedTemplateId(c.templateId);
                            setIsGenerateModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-xl transition"
                          title="Editar dados, turma, horário, valores ou texto deste contrato"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}

                      {c.status !== 'Cancelado' && (
                        <button
                          type="button"
                          onClick={() => setAddendumContract(c)}
                          className="px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition flex items-center gap-1 whitespace-nowrap"
                          title="Gerar Termo Aditivo mantendo o contrato e assinaturas originais intactos"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>+ Aditivo</span>
                        </button>
                      )}

                      {c.isLockedSigned && (
                        <span className="p-1.5 text-emerald-600" title="Autenticado pelo GUIE SIGN">
                          <Lock className="w-4 h-4" />
                        </span>
                      )}
                      {c.status !== 'Cancelado' && (
                        <button
                          type="button"
                          onClick={() => handleCancel(c.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition"
                          title="Cancelar / Rescindir Contrato a qualquer momento"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}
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
                      const isManualSigned = Boolean(c.manualSigned);
                      const isFullySigned = c.status === 'Assinado' || isManualSigned || (isClientSigned && isSchoolSigned);
                      const canEditContract = !c.isLockedSigned && !c.guieSign && (!isClientSigned || isManualSigned) && c.status !== 'Cancelado';

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-4">
                            <div className="flex items-center gap-2">
                              <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                                <FileText className="w-3.5 h-3.5" />
                              </span>
                              <div>
                                <span className="font-mono font-bold text-slate-900 block">{c.contractNumber}</span>
                                <span className="text-[10px] text-slate-400">
                                  {formatDateBRL(c.startDate)}{isManualSigned ? ' • Manual' : ''}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="p-4">
                            <p className="font-bold text-slate-900">{c.studentName}</p>
                            <p className="text-[11px] text-slate-500 font-mono">CPF: {c.studentCpf}</p>
                          </td>

                          <td className="p-4">
                            <p className="font-semibold text-slate-800">{c.courseName}</p>
                            <p className="text-[11px] text-slate-500">{c.className}</p>
                          </td>

                          <td className="p-4 text-right font-mono font-bold text-slate-900 text-sm">
                            <div>{formatBRL(c.totalAmount)}</div>
                            {(Number(c.enrollmentFee || 0) > 0 || Number(c.materialFee || 0) > 0) && (
                              <div className="text-[10px] font-normal text-slate-500">
                                Mat. {formatBRL(c.enrollmentFee || 0)} • Mat.Did. {formatBRL(c.materialFee || 0)}
                              </div>
                            )}
                          </td>

                          <td className="p-4 text-center">
                            <span className="px-2.5 py-1 bg-slate-100 rounded-lg font-mono text-[11px] font-bold text-slate-700">
                              {c.installments}x de {formatBRL(c.installmentValue)}
                            </span>
                          </td>

                          <td className="p-4 text-center">
                            {isManualSigned ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <CheckCircle className="w-3 h-3" />
                                <span>Manual</span>
                              </span>
                            ) : isClientSigned ? (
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

                          <td className="p-4 text-center">
                            {isManualSigned ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <CheckCircle className="w-3 h-3" />
                                <span>Manual</span>
                              </span>
                            ) : isSchoolSigned ? (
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

                          <td className="p-4 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase inline-block ${
                                c.status === 'Cancelado'
                                  ? 'bg-rose-100 text-rose-800'
                                  : isFullySigned
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>

                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewingContract(c)}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-2xs"
                                title={isManualSigned ? 'Ver registro do contrato manual' : 'Visualizar ou Assinar Contrato'}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isManualSigned ? 'Registro' : 'Abrir'}</span>
                              </button>

                              {canEditContract && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingContract(c);
                                    setPreSelectedTemplateId(c.templateId);
                                    setIsGenerateModalOpen(true);
                                  }}
                                  className="p-1 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg transition"
                                  title="Editar Contrato"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}

                              {c.status !== 'Cancelado' && (
                                <button
                                  type="button"
                                  onClick={() => setAddendumContract(c)}
                                  className="p-1 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg transition"
                                  title="Gerar Termo Aditivo ao Contrato"
                                >
                                  <FilePlus2 className="w-4 h-4" />
                                </button>
                              )}

                              {c.status !== 'Cancelado' && (
                                <button
                                  type="button"
                                  onClick={() => handleCancel(c.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                  title="Cancelar / Rescindir Contrato a qualquer momento"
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
        </div>
      )}

      {/* MODALS */}
      {editingTemplateState && (
        <TemplateEditorModal
          template={editingTemplateState.template}
          isNew={editingTemplateState.isNew}
          versions={store.contractTemplateVersions || []}
          schoolInfo={store.schoolInfo}
          defaultWitnesses={store.defaultWitnesses || []}
          onSave={(t, summary) => store.saveContractTemplate(t, summary)}
          onClose={() => setEditingTemplateState(null)}
        />
      )}

      {isGenerateModalOpen && (
        <GenerateContractModal
          students={store.students || []}
          classes={store.classes || []}
          courses={store.courses || []}
          coursePackages={store.coursePackages || []}
          schoolInfo={store.schoolInfo}
          templates={templatesList.length > 0 ? templatesList : [activeTemplate]}
          representatives={store.schoolRepresentatives || []}
          colaboradores={store.colaboradores || []}
          userAccounts={store.userAccounts || []}
          defaultWitnesses={store.defaultWitnesses || []}
          initialTemplateId={preSelectedTemplateId}
          editingContract={editingContract}
          onRandomizeWitnesses={() => store.randomizeDefaultWitnesses()}
          onSaveContract={(c) => store.saveContract(c)}
          onClose={() => {
            setIsGenerateModalOpen(false);
            setEditingContract(null);
            setPreSelectedTemplateId(undefined);
          }}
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
          defaultWitnesses={store.defaultWitnesses || []}
          currentUserRole={store.currentUser.role}
          guieSignAudits={store.guieSignAudits || []}
          onClose={() => setViewingContract(null)}
          onSignClient={handleSignClient}
          onSignSchool={handleSignSchool}
          onUpdateWitnesses={(cId, ids, snaps) => store.updateContractWitnesses(cId, ids, snaps)}
          onRandomizeWitnesses={() => store.randomizeDefaultWitnesses()}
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
          onUpdateFingerprintCard={(cId, card) => store.updateContractFingerprintCard(cId, card)}
          onOpenCreateAddendum={(ct) => setAddendumContract(ct)}
          onSignAddendum={(cId, adId, target, sig, name) =>
            store.signContractAddendum(cId, adId, target, sig, name)
          }
        />
      )}

      {addendumContract && (
        <ContractAddendumModal
          contract={(store.contracts || []).find((c) => c.id === addendumContract.id) || addendumContract}
          student={(store.students || []).find((s) => s.id === addendumContract.studentId)}
          courses={store.courses || []}
          coursePackages={store.coursePackages || []}
          classes={store.classes || []}
          schoolInfo={store.schoolInfo}
          onSaveAddendum={(cId, input, opts) => {
            const createdAddendum = store.addContractAddendum(cId, input, opts);
            if (createdAddendum) {
              const extraCount = opts?.generateExtraBillets
                ? Math.max(0, Math.round(Number(input.additionalInstallments || 0)))
                : 0;
              const extraMsg =
                extraCount > 0 ? ` e ${extraCount} parcela(s) extra(s) gerada(s)` : '';
              toast.success(
                `${createdAddendum.title} salvo${extraMsg}! Contrato e assinaturas originais mantidos intactos.`
              );
            }
          }}
          onClose={() => setAddendumContract(null)}
        />
      )}

      {guieSignContract && (
        <GuieSignModal
          contract={guieSignContract}
          student={(store.students || []).find((s) => s.id === guieSignContract.studentId)}
          schoolInfo={store.schoolInfo}
          representatives={store.schoolRepresentatives || []}
          defaultWitnesses={store.defaultWitnesses || []}
          onUpdateWitnesses={(cId, ids, snaps) => store.updateContractWitnesses(cId, ids, snaps)}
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
      {rescindModalContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-8 animate-in fade-in zoom-in-95">
            <div className="p-4 bg-rose-950 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-300" />
                <div>
                  <h3 className="font-bold text-sm">Cancelar / Rescindir Contrato</h3>
                  <p className="text-[11px] text-rose-200">
                    Contrato {rescindModalContract.contractNumber} • {rescindModalContract.studentName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRescindModalContract(null)}
                className="text-white/70 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmRescind} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900">
                O contrato pode ser cancelado/rescindido a qualquer momento, mesmo se já assinado. O status passará para <strong>Cancelado</strong>.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Motivo do Cancelamento / Rescisão *
                </label>
                <input
                  type="text"
                  value={rescindReason}
                  onChange={(e) => setRescindReason(e.target.value)}
                  placeholder="Ex: Saída voluntária, mudança de cidade, acordo..."
                  className="w-full border border-slate-300 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <input
                  type="checkbox"
                  checked={rescindRemoveStudent}
                  onChange={(e) => setRescindRemoveStudent(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600"
                />
                <span className="font-semibold text-slate-800">
                  Também cancelar matrícula do aluno e retirar da turma ({rescindModalContract.className})
                </span>
              </label>

              {rescindRemoveStudent && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <span className="font-bold text-slate-800 block">
                    Tratamento dos boletos do aluno:
                  </span>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="rescindBilletAction"
                      checked={rescindBilletAction === 'cancel_all_open'}
                      onChange={() => setRescindBilletAction('cancel_all_open')}
                    />
                    <span>Cancelar boletos em aberto e vencidos</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="rescindBilletAction"
                      checked={rescindBilletAction === 'cancel_future_only'}
                      onChange={() => setRescindBilletAction('cancel_future_only')}
                    />
                    <span>Cancelar apenas parcelas futuras</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="rescindBilletAction"
                      checked={rescindBilletAction === 'keep_all'}
                      onChange={() => setRescindBilletAction('keep_all')}
                    />
                    <span>Manter todos os boletos</span>
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRescindModalContract(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Confirmar Cancelamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        variant={confirmState.variant}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
