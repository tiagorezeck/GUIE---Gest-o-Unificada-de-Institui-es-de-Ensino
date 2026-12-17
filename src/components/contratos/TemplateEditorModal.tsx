import React, { useMemo, useRef, useState } from 'react';
import {
  ContractTemplate,
  ContractClause,
  ContractTemplateVersion,
  DefaultWitness,
  SchoolInfo,
} from '../../types';
import {
  CONTRACT_PLACEHOLDERS,
  DEFAULT_FICHA_TEXTS,
  replacePlaceholders,
} from '../../utils/contractEngine';
import { useResolvedMediaUrl } from '../../services/offlineStorage';
import {
  X,
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  History,
  Eye,
  Edit3,
  Sparkles,
  FileText,
  ChevronDown,
  ChevronUp,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../shared/ConfirmDialog';

interface Props {
  template: ContractTemplate;
  versions: ContractTemplateVersion[];
  schoolInfo?: SchoolInfo;
  defaultWitnesses?: DefaultWitness[];
  isNew?: boolean;
  onSave: (template: ContractTemplate, changeSummary?: string) => void;
  onClose: () => void;
}

type FocusTarget =
  | { type: 'presentation' }
  | { type: 'paymentNotes' }
  | { type: 'closingNote' }
  | { type: 'clause'; index: number };

export const TemplateEditorModal: React.FC<Props> = ({
  template,
  versions,
  schoolInfo,
  defaultWitnesses = [],
  isNew = false,
  onSave,
  onClose,
}) => {
  const resolvedLogoUrl = useResolvedMediaUrl(schoolInfo?.logoUrl);
  const effectiveLogoUrl =
    resolvedLogoUrl ||
    (schoolInfo?.logoUrl && !schoolInfo.logoUrl.startsWith('offline-media://') ? schoolInfo.logoUrl : '');
  const [activeTab, setActiveTab] = useState<'editor' | 'preview' | 'historico'>('editor');
  const [previewSampleData, setPreviewSampleData] = useState<boolean>(false);
  const [showFichaTexts, setShowFichaTexts] = useState<boolean>(true);
  const [versionPendingRestore, setVersionPendingRestore] = useState<ContractTemplateVersion | null>(null);

  const [title, setTitle] = useState(template.title);
  const [description, setDescription] = useState(template.description);
  const [isDefault, setIsDefault] = useState(Boolean(template.isDefault));
  const [includeFichaMatricula, setIncludeFichaMatricula] = useState(
    template.includeFichaMatricula !== false
  );
  const [headerSubtitle, setHeaderSubtitle] = useState(
    template.headerSubtitle ?? DEFAULT_FICHA_TEXTS.headerSubtitle
  );
  const [fichaStudentSectionTitle, setFichaStudentSectionTitle] = useState(
    template.fichaStudentSectionTitle ?? DEFAULT_FICHA_TEXTS.fichaStudentSectionTitle
  );
  const [fichaCourseSectionTitle, setFichaCourseSectionTitle] = useState(
    template.fichaCourseSectionTitle ?? DEFAULT_FICHA_TEXTS.fichaCourseSectionTitle
  );
  const [fichaPaymentSectionTitle, setFichaPaymentSectionTitle] = useState(
    template.fichaPaymentSectionTitle ?? DEFAULT_FICHA_TEXTS.fichaPaymentSectionTitle
  );
  const [paymentNotesText, setPaymentNotesText] = useState(
    template.paymentNotesText ?? DEFAULT_FICHA_TEXTS.paymentNotesText
  );
  const [presentationText, setPresentationText] = useState(template.presentationText);
  const [clauses, setClauses] = useState<ContractClause[]>(
    () => (template.clauses || []).map((c) => ({ ...c }))
  );
  const [closingNoteText, setClosingNoteText] = useState(
    template.closingNoteText ?? DEFAULT_FICHA_TEXTS.closingNoteText
  );
  const [changeSummary, setChangeSummary] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('todos');

  const [focusedField, setFocusedField] = useState<FocusTarget>({ type: 'presentation' });
  const activeElementRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef<{ start: number; end: number } | null>(null);

  const templateVersions = useMemo(
    () => versions.filter((v) => v.templateId === template.id),
    [versions, template.id]
  );

  const recordCursor = (target: FocusTarget, el: HTMLTextAreaElement) => {
    setFocusedField(target);
    activeElementRef.current = el;
    selectionRef.current = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const insertAtCursor = (current: string, tag: string): string => {
    const sel = selectionRef.current;
    if (sel && sel.start >= 0 && sel.start <= current.length) {
      const next = `${current.slice(0, sel.start)}${tag}${current.slice(sel.end)}`;
      const nextPos = sel.start + tag.length;
      selectionRef.current = { start: nextPos, end: nextPos };
      return next;
    }
    return current ? `${current} ${tag}` : tag;
  };

  const handleInsertPlaceholder = (tag: string) => {
    if (focusedField.type === 'presentation') {
      setPresentationText((prev) => insertAtCursor(prev, tag));
      toast.info(`Marcador ${tag} inserido no preâmbulo.`);
    } else if (focusedField.type === 'paymentNotes') {
      setPaymentNotesText((prev) => insertAtCursor(prev, tag));
      toast.info(`Marcador ${tag} inserido nas condições de pagamento.`);
    } else if (focusedField.type === 'closingNote') {
      setClosingNoteText((prev) => insertAtCursor(prev, tag));
      toast.info(`Marcador ${tag} inserido no texto de encerramento.`);
    } else if (focusedField.type === 'clause') {
      const idx = focusedField.index;
      setClauses((prev) => {
        if (!prev[idx]) return prev;
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          body: insertAtCursor(copy[idx].body || '', tag),
        };
        return copy;
      });
      toast.info(`Marcador ${tag} inserido na Cláusula ${idx + 1}.`);
    }
  };

  const handleAddClause = (insertAfterIndex?: number) => {
    const nextNum =
      insertAfterIndex !== undefined ? insertAfterIndex + 2 : clauses.length + 1;
    const newCls: ContractClause = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: `CLÁUSULA ${nextNum} - NOVA CLÁUSULA`,
      body: 'Descreva aqui os termos e obrigações desta cláusula utilizando os marcadores dinâmicos do sistema.',
    };
    if (insertAfterIndex !== undefined) {
      const copy = [...clauses];
      copy.splice(insertAfterIndex + 1, 0, newCls);
      setClauses(copy);
      setFocusedField({ type: 'clause', index: insertAfterIndex + 1 });
    } else {
      setClauses([...clauses, newCls]);
      setFocusedField({ type: 'clause', index: clauses.length });
    }
    toast.success('Nova cláusula adicionada.');
  };

  const handleDuplicateClause = (index: number) => {
    const source = clauses[index];
    if (!source) return;
    const duplicated: ContractClause = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: `${source.title} (Cópia)`,
      body: source.body,
    };
    const copy = [...clauses];
    copy.splice(index + 1, 0, duplicated);
    setClauses(copy);
    toast.success('Cláusula duplicada abaixo.');
  };

  const handleRemoveClause = (id: string) => {
    setClauses((prev) => prev.filter((c) => c.id !== id));
    toast.info('Cláusula removida do modelo.');
  };

  const handleMoveClause = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= clauses.length) return;
    const copy = [...clauses];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;
    setClauses(copy);
  };

  const buildUpdatedTemplate = (overrideId?: string, overrideDefault?: boolean): ContractTemplate => ({
    ...template,
    id: overrideId ?? template.id,
    title: title.trim(),
    description: description.trim(),
    presentationText: presentationText.trim(),
    clauses,
    includeFichaMatricula,
    headerSubtitle: headerSubtitle.trim(),
    fichaStudentSectionTitle: fichaStudentSectionTitle.trim() || DEFAULT_FICHA_TEXTS.fichaStudentSectionTitle,
    fichaCourseSectionTitle: fichaCourseSectionTitle.trim() || DEFAULT_FICHA_TEXTS.fichaCourseSectionTitle,
    fichaPaymentSectionTitle: fichaPaymentSectionTitle.trim() || DEFAULT_FICHA_TEXTS.fichaPaymentSectionTitle,
    paymentNotesText: paymentNotesText.trim(),
    closingNoteText: closingNoteText.trim(),
    isDefault: overrideDefault ?? isDefault,
    updatedAt: new Date().toISOString(),
  });

  const handleSave = () => {
    if (!title.trim()) {
      toast.error('O título do modelo contratual é obrigatório.');
      return;
    }
    if (clauses.length === 0 && !presentationText.trim()) {
      toast.error('Inclua ao menos um texto de apresentação ou uma cláusula no contrato.');
      return;
    }

    const updated = buildUpdatedTemplate();
    onSave(
      updated,
      changeSummary || (isNew ? 'Criação de novo modelo contratual.' : 'Atualização no editor de modelo contratual.')
    );
    toast.success(isNew ? 'Novo modelo de contrato criado com sucesso!' : 'Modelo de contrato salvo com sucesso!');
    onClose();
  };

  const handleDuplicateAsNew = () => {
    if (!title.trim()) {
      toast.error('Informe um título antes de duplicar o modelo.');
      return;
    }
    const copyTemplate: ContractTemplate = {
      ...buildUpdatedTemplate('tmpl-' + Date.now(), false),
      title: `${title.trim()} (Personalizado)`,
      version: 1,
    };
    onSave(copyTemplate, 'Criação de novo modelo derivado a partir de modelo existente.');
    toast.success('Novo modelo personalizado criado mantendo o original intacto!');
    onClose();
  };

  const handleRestoreVersion = (ver: ContractTemplateVersion) => {
    setVersionPendingRestore(ver);
  };

  const confirmRestoreVersion = () => {
    const ver = versionPendingRestore;
    if (!ver) return;
    setTitle(ver.title);
    setPresentationText(ver.presentationText);
    setClauses((ver.clauses || []).map((c) => ({ ...c })));
    if (ver.includeFichaMatricula !== undefined) setIncludeFichaMatricula(ver.includeFichaMatricula);
    if (ver.headerSubtitle !== undefined) setHeaderSubtitle(ver.headerSubtitle);
    if (ver.fichaStudentSectionTitle !== undefined) setFichaStudentSectionTitle(ver.fichaStudentSectionTitle);
    if (ver.fichaCourseSectionTitle !== undefined) setFichaCourseSectionTitle(ver.fichaCourseSectionTitle);
    if (ver.fichaPaymentSectionTitle !== undefined) setFichaPaymentSectionTitle(ver.fichaPaymentSectionTitle);
    if (ver.paymentNotesText !== undefined) setPaymentNotesText(ver.paymentNotesText);
    if (ver.closingNoteText !== undefined) setClosingNoteText(ver.closingNoteText);
    setActiveTab('editor');
    toast.success(`Versão v${ver.version} carregada no editor!`);
    setVersionPendingRestore(null);
  };

  const sampleReplacementMap = useMemo(() => {
    const map: Record<string, string> = {};
    CONTRACT_PLACEHOLDERS.forEach((p) => {
      map[p.tag] = p.example;
    });
    if (schoolInfo) {
      map['{{empresa.fantasia}}'] = schoolInfo.name || schoolInfo.razaoSocial || map['{{empresa.fantasia}}'];
      map['{{empresa.nome}}'] = schoolInfo.razaoSocial || schoolInfo.name || map['{{empresa.nome}}'];
      map['{{empresa.cnpj}}'] = schoolInfo.cnpj || map['{{empresa.cnpj}}'];
      map['{{empresa.endereco}}'] = schoolInfo.address || map['{{empresa.endereco}}'];
      map['{{empresa.cidade}}'] = schoolInfo.city || map['{{empresa.cidade}}'];
      map['{{empresa.estado}}'] = schoolInfo.state || map['{{empresa.estado}}'];
      map['{{empresa.telefone}}'] = schoolInfo.phone || map['{{empresa.telefone}}'];
      map['{{empresa.email}}'] = schoolInfo.email || map['{{empresa.email}}'];
      map['{{empresa.diretor}}'] = schoolInfo.directorName || map['{{empresa.diretor}}'];
      map['{{representante_escola.nome}}'] = schoolInfo.directorName || map['{{representante_escola.nome}}'];
    }
    return map;
  }, [schoolInfo]);

  const renderPreviewText = (raw: string) => {
    if (!previewSampleData) return raw;
    return replacePlaceholders(raw, sampleReplacementMap, false);
  };

  const filteredPlaceholders =
    selectedCategory === 'todos'
      ? CONTRACT_PLACEHOLDERS
      : CONTRACT_PLACEHOLDERS.filter((p) => p.category === selectedCategory);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[94vh]">
        {/* Header Modal */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl text-white">
              <Edit3 className="w-5 h-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold text-base leading-tight">
                  {isNew ? 'Criar Novo Modelo de Contrato' : 'Editor Completo de Modelo Contratual'}
                </h3>
                {!isNew && (
                  <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold rounded-md">
                    v{template.version || 1}.0
                  </span>
                )}
                {isDefault && (
                  <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold rounded-md flex items-center gap-1">
                    <Star className="w-3 h-3" /> Padrão do Sistema
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300">
                Edite todos os textos, ficha inicial, preâmbulo, encerramento e adicione ou remova cláusulas livremente.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {!isNew && (
              <button
                type="button"
                onClick={handleDuplicateAsNew}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                title="Salvar alterações como um novo modelo mantendo o atual intacto"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Salvar como Novo Modelo</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="px-6 py-2 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs font-bold">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 ${
                activeTab === 'editor'
                  ? 'bg-white text-indigo-600 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Editor Completo de Textos & Cláusulas</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 ${
                activeTab === 'preview'
                  ? 'bg-white text-indigo-600 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>Prévia A4 do Documento</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('historico')}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 ${
                activeTab === 'historico'
                  ? 'bg-white text-indigo-600 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Histórico de Versões ({templateVersions.length})</span>
            </button>
          </div>

          {!isNew && (
            <div className="text-[11px] text-slate-500 font-normal hidden md:block">
              Última alteração: {new Date(template.updatedAt || Date.now()).toLocaleString('pt-BR')} por{' '}
              {template.updatedBy || 'Administrador'}
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* TAB 1: EDITOR VISUAL */}
          {activeTab === 'editor' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: All Editable Texts and Clause List */}
              <div className="lg:col-span-2 space-y-6">
                {/* Meta Fields */}
                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Título Oficial do Modelo de Contrato
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex: CONTRATO DE PRESTAÇÃO DE SERVIÇOS EDUCACIONAIS"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Descrição / Finalidade Administrativa
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Ex: Modelo para cursos livres, VIP, turmas presenciais ou online"
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeFichaMatricula}
                        onChange={(e) => setIncludeFichaMatricula(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Incluir Quadro de Ficha de Matrícula Automática (Dados, Turma, Horário e Pagamentos)</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isDefault}
                        disabled={template.isDefault}
                        onChange={(e) => setIsDefault(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Definir como Modelo Padrão do Sistema</span>
                    </label>
                  </div>
                </div>

                {/* Ficha de Matrícula Editable Texts */}
                {includeFichaMatricula && (
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <button
                      type="button"
                      onClick={() => setShowFichaTexts((prev) => !prev)}
                      className="w-full px-5 py-3.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-left border-b border-slate-200 transition"
                    >
                      <div>
                        <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-900">
                          Textos da Ficha de Matrícula & Condições de Pagamento
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Os dados do Contratante, Aluno, CPF, Endereço, Turma, Horário e Valores são preenchidos automaticamente. Edite abaixo os títulos e declarações de texto.
                        </p>
                      </div>
                      {showFichaTexts ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                    </button>

                    {showFichaTexts && (
                      <div className="p-5 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                              Subtítulo do Cabeçalho
                            </label>
                            <input
                              type="text"
                              value={headerSubtitle}
                              onChange={(e) => setHeaderSubtitle(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                              Título Seção Dados Pessoais
                            </label>
                            <input
                              type="text"
                              value={fichaStudentSectionTitle}
                              onChange={(e) => setFichaStudentSectionTitle(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                              Título Seção Curso / Turma / Horário
                            </label>
                            <input
                              type="text"
                              value={fichaCourseSectionTitle}
                              onChange={(e) => setFichaCourseSectionTitle(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                              Título Seção Pagamentos
                            </label>
                            <input
                              type="text"
                              value={fichaPaymentSectionTitle}
                              onChange={(e) => setFichaPaymentSectionTitle(e.target.value)}
                              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                            Textos e Declarações das Condições de Pagamento (multas, descontos, declarações)
                          </label>
                          <textarea
                            rows={5}
                            value={paymentNotesText}
                            onFocus={(e) => recordCursor({ type: 'paymentNotes' }, e.currentTarget)}
                            onClick={(e) => recordCursor({ type: 'paymentNotes' }, e.currentTarget)}
                            onKeyUp={(e) => recordCursor({ type: 'paymentNotes' }, e.currentTarget)}
                            onChange={(e) => setPaymentNotesText(e.target.value)}
                            className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none leading-relaxed"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Presentation / Preamble Text */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 shadow-xs">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Texto de Apresentação / Preâmbulo das Partes
                  </label>
                  <textarea
                    rows={4}
                    value={presentationText}
                    onFocus={(e) => recordCursor({ type: 'presentation' }, e.currentTarget)}
                    onClick={(e) => recordCursor({ type: 'presentation' }, e.currentTarget)}
                    onKeyUp={(e) => recordCursor({ type: 'presentation' }, e.currentTarget)}
                    onChange={(e) => setPresentationText(e.target.value)}
                    placeholder="Texto inicial que qualifica a escola, o contratante e o aluno..."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none leading-relaxed"
                  />
                </div>

                {/* Clause List Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-indigo-600" />
                    <h4 className="font-extrabold text-sm text-slate-900">
                      Cláusulas do Contrato ({clauses.length})
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddClause()}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Nova Cláusula</span>
                  </button>
                </div>

                {/* Clauses List */}
                <div className="space-y-4">
                  {clauses.length === 0 && (
                    <div className="p-8 text-center border-2 border-dashed border-slate-300 rounded-2xl text-xs text-slate-500 space-y-2">
                      <p>Nenhuma cláusula adicionada neste modelo.</p>
                      <button
                        type="button"
                        onClick={() => handleAddClause()}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded-xl font-bold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Criar Primeira Cláusula
                      </button>
                    </div>
                  )}

                  {clauses.map((clause, idx) => (
                    <div
                      key={clause.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3 relative hover:border-indigo-300 transition"
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                        <div className="flex items-center gap-2 flex-1">
                          <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-700 font-mono text-xs font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={clause.title}
                            onChange={(e) => {
                              const copy = [...clauses];
                              copy[idx] = { ...copy[idx], title: e.target.value };
                              setClauses(copy);
                            }}
                            placeholder="TÍTULO DA CLÁUSULA"
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                        </div>

                        {/* Reorder, Duplicate, Insert Below and Delete Controls */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAddClause(idx)}
                            className="p-1.5 hover:bg-indigo-50 rounded-lg text-indigo-600"
                            title="Inserir nova cláusula logo abaixo"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateClause(idx)}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600"
                            title="Duplicar esta cláusula"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveClause(idx, 'up')}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 disabled:opacity-30"
                            title="Mover para cima"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === clauses.length - 1}
                            onClick={() => handleMoveClause(idx, 'down')}
                            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 disabled:opacity-30"
                            title="Mover para baixo"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveClause(clause.id)}
                            className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg"
                            title="Excluir cláusula"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <textarea
                          rows={5}
                          value={clause.body}
                          onFocus={(e) => recordCursor({ type: 'clause', index: idx }, e.currentTarget)}
                          onClick={(e) => recordCursor({ type: 'clause', index: idx }, e.currentTarget)}
                          onKeyUp={(e) => recordCursor({ type: 'clause', index: idx }, e.currentTarget)}
                          onChange={(e) => {
                            const copy = [...clauses];
                            copy[idx] = { ...copy[idx], body: e.target.value };
                            setClauses(copy);
                          }}
                          className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none leading-relaxed font-sans"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Closing Note Text */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2 shadow-xs">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Texto de Encerramento / Disposição Final (antes das Assinaturas — Opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={closingNoteText}
                    onFocus={(e) => recordCursor({ type: 'closingNote' }, e.currentTarget)}
                    onClick={(e) => recordCursor({ type: 'closingNote' }, e.currentTarget)}
                    onKeyUp={(e) => recordCursor({ type: 'closingNote' }, e.currentTarget)}
                    onChange={(e) => setClosingNoteText(e.target.value)}
                    placeholder="Opcional: adicione observações finais, termos adicionais ou avisos exibidos imediatamente antes do quadro de assinaturas e testemunhas."
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none leading-relaxed"
                  />
                </div>
              </div>

              {/* Right Column: Placeholders Palette Chip Inserter */}
              <div className="space-y-4">
                <div className="bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-5 rounded-2xl border border-indigo-100 shadow-xs space-y-4 sticky top-0">
                  <div>
                    <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-xs uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <span>Marcadores Dinâmicos Automáticos</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Posicione o cursor em qualquer campo de texto e clique no marcador abaixo para inseri-lo. O sistema preencherá os dados automaticamente ao emitir o contrato.
                    </p>
                  </div>

                  {/* Category Filter */}
                  <div className="flex flex-wrap gap-1 border-b border-indigo-100 pb-2">
                    {['todos', 'empresa', 'contratante', 'aluno', 'curso', 'contrato', 'turma', 'material', 'vendedor'].map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase transition ${
                            selectedCategory === cat
                              ? 'bg-indigo-600 text-white'
                              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {cat}
                        </button>
                      )
                    )}
                  </div>

                  {/* Chips List */}
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {filteredPlaceholders.map((ph) => (
                      <div
                        key={ph.tag}
                        onClick={() => handleInsertPlaceholder(ph.tag)}
                        className="p-2.5 bg-white hover:bg-indigo-50/80 border border-slate-200 hover:border-indigo-300 rounded-xl cursor-pointer transition shadow-2xs group flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-indigo-700 group-hover:underline">
                            {ph.tag}
                          </span>
                          <span className="text-[9px] font-black uppercase text-indigo-500 bg-indigo-50 px-1.5 py-0.2 rounded">
                            {ph.category}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-600 font-medium">{ph.label}</span>
                        <span className="text-[9px] text-slate-400 italic">Ex: {ph.example}</span>
                      </div>
                    ))}
                  </div>

                  {/* Change Summary Field */}
                  <div className="pt-2 border-t border-slate-200">
                    <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                      Resumo da Alteração (para Histórico)
                    </label>
                    <input
                      type="text"
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                      placeholder="Ex: Nova cláusula adicionada e ajuste no texto de pagamento"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRÉVIA A4 DO DOCUMENTO */}
          {activeTab === 'preview' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200">
                <span className="text-xs font-semibold text-slate-700">
                  Visualização integral do documento com as alterações atuais
                </span>
                <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewSampleData(false)}
                    className={`px-3 py-1 rounded-lg transition ${
                      !previewSampleData ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Com Marcadores
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSampleData(true)}
                    className={`px-3 py-1 rounded-lg transition ${
                      previewSampleData ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Simular Preenchido
                  </button>
                </div>
              </div>

              <div className="bg-slate-100 p-6 sm:p-8 rounded-3xl border border-slate-300 flex justify-center">
                <div className="w-full max-w-3xl bg-white shadow-xl rounded-xl p-8 space-y-4 text-slate-800 text-xs leading-relaxed border border-slate-200">
                  {includeFichaMatricula && (
                    <div className="border border-slate-400 text-[11px] text-slate-900">
                      <div className="text-center font-extrabold uppercase tracking-wide py-2 px-3 border-b border-slate-400 bg-slate-900 text-white text-xs">
                        {title}
                      </div>
                      <div className="p-3.5 border-b border-slate-400 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center bg-gradient-to-r from-slate-50 via-white to-slate-50 text-[10.5px]">
                        <div className="sm:col-span-2 flex items-center justify-center">
                          {effectiveLogoUrl ? (
                            <div className="w-20 h-20 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center shadow-2xs">
                              <img
                                src={effectiveLogoUrl}
                                alt={schoolInfo?.name || 'Logo da Escola'}
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="w-16 h-16 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 flex items-center justify-center font-black text-base tracking-tight">
                              {(schoolInfo?.name || 'IE')
                                .split(/\s+/)
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((w) => w[0]?.toUpperCase() || '')
                                .join('') || 'IE'}
                            </div>
                          )}
                        </div>
                        <div className="sm:col-span-7 space-y-0.5 leading-snug">
                          <div className="text-[9px] font-black uppercase tracking-widest text-indigo-700">
                            Contratada • Instituição de Ensino
                          </div>
                          <div className="font-black text-sm text-slate-900 uppercase">
                            {renderPreviewText('{{empresa.fantasia}}')}
                          </div>
                          {headerSubtitle && (
                            <div className="text-[10px] text-slate-500 font-medium">{renderPreviewText(headerSubtitle)}</div>
                          )}
                          <div>
                            <strong>Razão Social:</strong> {renderPreviewText('{{empresa.nome}}')} • <strong>CNPJ:</strong>{' '}
                            <span className="font-mono">{renderPreviewText('{{empresa.cnpj}}')}</span>
                          </div>
                          <div>
                            <strong>Endereço:</strong> {renderPreviewText('{{empresa.endereco}}')} —{' '}
                            {renderPreviewText('{{empresa.cidade}}')}/{renderPreviewText('{{empresa.estado}}')}
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                            <span>
                              <strong>Tel:</strong> <span className="font-mono">{renderPreviewText('{{empresa.telefone}}')}</span>
                            </span>
                            <span>
                              <strong>E-mail:</strong> {renderPreviewText('{{empresa.email}}')}
                            </span>
                            <span>
                              <strong>Direção:</strong> {renderPreviewText('{{empresa.diretor}}')}
                            </span>
                          </div>
                        </div>
                        <div className="sm:col-span-3 bg-white border border-slate-300 rounded-xl p-2.5 font-mono sm:text-right space-y-1">
                          <div className="text-[9px] font-sans font-bold uppercase tracking-wider text-slate-400">
                            Identificação
                          </div>
                          <div>
                            <strong>Nº:</strong> {renderPreviewText('{{contrato.numero}}')}
                          </div>
                          <div>
                            <strong>Emissão:</strong> {renderPreviewText('{{contrato.data_emissao}}')}
                          </div>
                        </div>
                      </div>
                      <div className="text-center font-extrabold uppercase py-1 border-b border-slate-400 bg-slate-100">
                        {renderPreviewText(fichaStudentSectionTitle || DEFAULT_FICHA_TEXTS.fichaStudentSectionTitle)}
                      </div>
                      <div className="p-2.5 border-b border-slate-400 space-y-0.5">
                        <div>
                          <strong>Contratante:</strong> {renderPreviewText('{{contratante.nome}}')} •{' '}
                          <strong>CPF/CNPJ:</strong> {renderPreviewText('{{contratante.cpf_cnpj}}')}
                        </div>
                        <div>
                          <strong>Aluno:</strong> {renderPreviewText('{{aluno.nome}}')} • <strong>CPF:</strong>{' '}
                          {renderPreviewText('{{aluno.cpf}}')} • <strong>Nascimento:</strong>{' '}
                          {renderPreviewText('{{aluno.data_nascimento}}')}
                        </div>
                        <div>
                          <strong>Endereço:</strong> {renderPreviewText('{{aluno.endereco}}')} • <strong>CEP:</strong>{' '}
                          {renderPreviewText('{{aluno.cep}}')} • <strong>Tel:</strong>{' '}
                          {renderPreviewText('{{aluno.telefone}}')}
                        </div>
                      </div>
                      <div className="text-center font-extrabold uppercase py-1 border-b border-slate-400 bg-slate-100">
                        {renderPreviewText(fichaCourseSectionTitle || DEFAULT_FICHA_TEXTS.fichaCourseSectionTitle)}
                      </div>
                      <div className="p-2.5 border-b border-slate-400 space-y-0.5 text-[10.5px]">
                        <div className="font-semibold">
                          ( X ) {renderPreviewText('{{curso.nome}}')} ({renderPreviewText('{{curso.duracao}}')})
                        </div>
                        <div className="flex flex-wrap gap-x-8">
                          <span>
                            <strong>Turma:</strong> {renderPreviewText('{{plano.nome}}')}
                          </span>
                          <span>
                            <strong>Horário:</strong> {renderPreviewText('{{turma.horario}}')}
                          </span>
                        </div>
                      </div>
                      <div className="text-center font-extrabold uppercase py-1 border-b border-slate-400 bg-slate-100">
                        {renderPreviewText(fichaPaymentSectionTitle || DEFAULT_FICHA_TEXTS.fichaPaymentSectionTitle)}
                      </div>
                      <div className="p-2.5 space-y-1.5 text-[10.5px]">
                        <div>
                          <strong>Matrícula:</strong> {renderPreviewText('{{contrato.valor_matricula}}')} •{' '}
                          <strong>Valor do Curso:</strong> {renderPreviewText('{{contrato.valor_curso}}')} •{' '}
                          <strong>Valor de Material:</strong> {renderPreviewText('{{material.valor}}')} •{' '}
                          <strong>Valor Total:</strong> {renderPreviewText('{{contrato.valor_total}}')}
                        </div>
                        <div>
                          <strong>Mensalidade:</strong> {renderPreviewText('{{contrato.valor_parcela}}')} •{' '}
                          <strong>Parcelas:</strong> {renderPreviewText('{{contrato.quantidade_parcelas}}')} •{' '}
                          <strong>Vencimento:</strong> Dia {renderPreviewText('{{contrato.dia_vencimento}}')}
                        </div>
                        <div>
                          <strong>Forma Pgto:</strong> {renderPreviewText('{{contrato.forma_pagamento}}')} •{' '}
                          <strong>Entrada:</strong> {renderPreviewText('{{contrato.data_entrada}}')}
                        </div>
                        {paymentNotesText && (
                          <div className="whitespace-pre-wrap text-slate-700 pt-1">
                            {renderPreviewText(paymentNotesText)}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {presentationText.trim() && (
                    <div className="border border-slate-300 p-3 text-slate-800 bg-white whitespace-pre-wrap">
                      {renderPreviewText(presentationText)}
                    </div>
                  )}

                  <div className="space-y-3">
                    {clauses.map((c) => (
                      <div key={c.id} className="border border-slate-300 p-2.5">
                        <h4 className="font-bold text-slate-900 mb-1 text-center uppercase text-[11px] bg-slate-100 py-0.5 border-b border-slate-200">
                          {renderPreviewText(c.title)}
                        </h4>
                        <p className="text-slate-700 whitespace-pre-wrap pt-1 text-[11px]">
                          {renderPreviewText(c.body)}
                        </p>
                      </div>
                    ))}
                  </div>

                  {closingNoteText.trim() && (
                    <div className="border border-slate-300 p-3 bg-slate-50/70 text-slate-800 whitespace-pre-wrap text-[11px]">
                      {renderPreviewText(closingNoteText)}
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs">
                    <div className="space-y-1">
                      <div className="h-12 border-b border-slate-300"></div>
                      <p className="font-bold">{renderPreviewText('{{representante_escola.nome}}')}</p>
                      <p className="text-[11px] text-slate-500">Contratada / Representante Legal</p>
                    </div>
                    <div className="space-y-1">
                      <div className="h-12 border-b border-slate-300"></div>
                      <p className="font-bold">{renderPreviewText('{{contratante.nome}}')}</p>
                      <p className="text-[11px] text-slate-500">Contratante / Responsável Legal</p>
                    </div>
                  </div>

                  <div className="border border-slate-300 rounded-xl p-4 bg-white text-[11px] text-slate-700">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                      {[0, 1].map((idx) => {
                        const w = previewSampleData ? defaultWitnesses[idx] : undefined;
                        return (
                          <div key={idx} className="space-y-1.5">
                            <div className="font-bold text-slate-900 uppercase text-[10px] tracking-wider">
                              TESTEMUNHA {idx + 1}
                            </div>
                            <div className="h-10 border-b border-slate-400 flex items-end pb-1">
                              {w?.signatureDataUrl ? (
                                <img
                                  src={w.signatureDataUrl}
                                  alt={`Assinatura Testemunha ${idx + 1}`}
                                  className="h-9 object-contain"
                                />
                              ) : null}
                            </div>
                            <div>
                              Nome:{' '}
                              <strong>
                                {previewSampleData
                                  ? w?.name || `Testemunha ${idx + 1} (Banco de Testemunhas)`
                                  : `{{testemunha${idx + 1}.nome}}`}
                              </strong>
                            </div>
                            <div className="font-mono tabular-nums">
                              CPF:{' '}
                              <strong>
                                {previewSampleData
                                  ? w?.cpf || '000.000.000-00'
                                  : `{{testemunha${idx + 1}.cpf}}`}
                              </strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HISTÓRICO DE VERSÕES */}
          {activeTab === 'historico' && (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex items-center justify-between text-xs text-indigo-900 font-medium">
                <span>
                  Cada alteração salva gera uma nova versão imutável no histórico com data, hora e resumo da mudança.
                </span>
                <span className="font-bold font-mono">Total: {templateVersions.length} versões</span>
              </div>

              {templateVersions.length === 0 ? (
                <div className="p-8 text-center border border-slate-200 rounded-2xl text-xs text-slate-500">
                  Ainda não há versões salvas para este modelo. Ao salvar, a primeira versão será registrada aqui.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  {templateVersions.map((ver) => (
                    <div
                      key={ver.id}
                      className="p-4 hover:bg-slate-50 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-indigo-600 text-white rounded-md text-xs font-mono font-bold">
                            v{ver.version}.0
                          </span>
                          <h5 className="font-bold text-slate-900 text-xs">{ver.title}</h5>
                        </div>
                        <p className="text-xs text-slate-600">{ver.changeSummary}</p>
                        <p className="text-[11px] text-slate-400">
                          Salvo em {new Date(ver.savedAt).toLocaleString('pt-BR')} por {ver.savedBy}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(ver)}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-indigo-50 text-indigo-700 hover:text-indigo-800 rounded-xl text-xs font-bold border border-slate-200 transition shrink-0"
                      >
                        Restaurar esta Versão no Editor
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3 shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            {clauses.length} cláusula(s) neste modelo
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 border border-slate-300 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition shadow-xs flex items-center space-x-2"
            >
              <Save className="w-4 h-4" />
              <span>{isNew ? 'Criar Modelo de Contrato' : 'Salvar Alterações do Modelo'}</span>
            </button>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(versionPendingRestore)}
        title="Restaurar versão do modelo"
        message={
          versionPendingRestore
            ? `Deseja restaurar os textos da versão v${versionPendingRestore.version} de ${new Date(versionPendingRestore.savedAt).toLocaleString('pt-BR')}?`
            : ''
        }
        confirmLabel="Restaurar versão"
        variant="warning"
        onConfirm={confirmRestoreVersion}
        onCancel={() => setVersionPendingRestore(null)}
      />
    </div>
  );
};
