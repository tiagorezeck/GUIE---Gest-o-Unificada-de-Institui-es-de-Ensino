import React, { useState, useRef } from 'react';
import { ContractTemplate, ContractClause, ContractTemplateVersion } from '../../types';
import { CONTRACT_PLACEHOLDERS } from '../../utils/contractEngine';
import { 
  X, Save, Plus, Trash2, ArrowUp, ArrowDown, Copy, History, 
  Eye, Edit3, Code, Sparkles, AlertCircle, FileText, CheckCircle
} from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  template: ContractTemplate;
  versions: ContractTemplateVersion[];
  onSave: (template: ContractTemplate, changeSummary?: string) => void;
  onClose: () => void;
}

export const TemplateEditorModal: React.FC<Props> = ({
  template,
  versions,
  onSave,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'editor' | 'preview' | 'historico'>('editor');
  const [title, setTitle] = useState(template.title);
  const [description, setDescription] = useState(template.description);
  const [presentationText, setPresentationText] = useState(template.presentationText);
  const [clauses, setClauses] = useState<ContractClause[]>([...template.clauses]);
  const [changeSummary, setChangeSummary] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('todos');

  // Track focused field for placeholder insertion
  const [focusedField, setFocusedField] = useState<{ type: 'presentation' | 'clause'; index?: number }>({
    type: 'presentation',
  });

  const handleInsertPlaceholder = (tag: string) => {
    if (focusedField.type === 'presentation') {
      setPresentationText((prev) => prev + ' ' + tag);
      toast.info(`Marcador ${tag} inserido na apresentação.`);
    } else if (focusedField.type === 'clause' && focusedField.index !== undefined) {
      const idx = focusedField.index;
      setClauses((prev) => {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          body: (copy[idx].body || '') + ' ' + tag,
        };
        return copy;
      });
      toast.info(`Marcador ${tag} inserido na Cláusula ${idx + 1}.`);
    }
  };

  const handleAddClause = () => {
    const nextNum = clauses.length + 1;
    const newCls: ContractClause = {
      id: 'cls-' + Date.now(),
      title: `CLÁUSULA ${nextNum} - TÍTULO DA CLÁUSULA`,
      body: 'Insira o texto legal desta cláusula contratual utilizando os marcadores dinâmicos.',
    };
    setClauses([...clauses, newCls]);
    setFocusedField({ type: 'clause', index: clauses.length });
    toast.success('Nova cláusula adicionada.');
  };

  const handleRemoveClause = (id: string) => {
    if (clauses.length <= 1) {
      toast.error('O modelo contratual deve manter ao menos 1 cláusula.');
      return;
    }
    setClauses(clauses.filter((c) => c.id !== id));
    toast.info('Cláusula removida.');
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

  const handleSave = () => {
    if (!title.trim()) {
      toast.error('O título do modelo contratual é obrigatório.');
      return;
    }
    if (clauses.length === 0) {
      toast.error('Adicione ao menos uma cláusula ao contrato.');
      return;
    }

    const updated: ContractTemplate = {
      ...template,
      title: title.trim(),
      description: description.trim(),
      presentationText: presentationText.trim(),
      clauses,
      updatedAt: new Date().toISOString(),
    };

    onSave(updated, changeSummary || 'Atualização no editor de modelo contratual.');
    toast.success('Modelo de contrato salvo com sucesso!');
    onClose();
  };

  const handleDuplicate = () => {
    const copyTemplate: ContractTemplate = {
      ...template,
      id: 'tmpl-' + Date.now(),
      title: `${title} (Cópia / Alternativo)`,
      version: 1,
      isDefault: false,
      updatedAt: new Date().toISOString(),
    };
    onSave(copyTemplate, 'Criação de versão duplicada do modelo contratual.');
    toast.success('Modelo duplicado como novo modelo alternativo!');
    onClose();
  };

  const handleRestoreVersion = (ver: ContractTemplateVersion) => {
    if (window.confirm(`Deseja restaurar o texto da versão v${ver.version} de ${new Date(ver.savedAt).toLocaleString('pt-BR')}?`)) {
      setTitle(ver.title);
      setPresentationText(ver.presentationText);
      setClauses([...ver.clauses]);
      setActiveTab('editor');
      toast.success(`Versão v${ver.version} restaurada no editor!`);
    }
  };

  const filteredPlaceholders = selectedCategory === 'todos'
    ? CONTRACT_PLACEHOLDERS
    : CONTRACT_PLACEHOLDERS.filter((p) => p.category === selectedCategory);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header Modal */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl text-white">
              <Edit3 className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base leading-tight">
                  Editor de Modelo Contratual Padrão
                </h3>
                <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold rounded-md">
                  v{template.version || 1}.0
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Altere cláusulas, textos jurídicos e formate os marcadores dinâmicos do sistema.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleDuplicate}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
              title="Duplicar modelo para criar alternativa"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Duplicar Modelo</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="px-6 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between shrink-0 text-xs font-bold">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('editor')}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 ${
                activeTab === 'editor'
                  ? 'bg-white text-indigo-600 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>Editor Visual de Cláusulas</span>
            </button>
            <button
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
              onClick={() => setActiveTab('historico')}
              className={`px-4 py-2 rounded-xl transition flex items-center gap-2 ${
                activeTab === 'historico'
                  ? 'bg-white text-indigo-600 shadow-xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Histórico de Versões ({versions.length})</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-500 font-normal hidden md:block">
            Última alteração: {new Date(template.updatedAt || Date.now()).toLocaleString('pt-BR')} por {template.updatedBy || 'Administrador'}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* TAB 1: EDITOR VISUAL */}
          {activeTab === 'editor' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Form Fields and Clause List */}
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
                      placeholder="Ex: Modelo de contrato para turmas regulares presenciais"
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Texto do Parágrafo de Apresentação / Preâmbulo
                    </label>
                    <textarea
                      rows={2}
                      value={presentationText}
                      onFocus={() => setFocusedField({ type: 'presentation' })}
                      onChange={(e) => setPresentationText(e.target.value)}
                      className="w-full p-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>

                {/* Clause List Header */}
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-indigo-600" />
                    <h4 className="font-extrabold text-sm text-slate-900">
                      Cláusulas do Modelo ({clauses.length})
                    </h4>
                  </div>

                  <button
                    onClick={handleAddClause}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Nova Cláusula</span>
                  </button>
                </div>

                {/* Clauses Accordions / Fields */}
                <div className="space-y-4">
                  {clauses.map((clause, idx) => (
                    <div
                      key={clause.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3 relative hover:border-slate-300 transition"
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
                              copy[idx].title = e.target.value;
                              setClauses(copy);
                            }}
                            className="w-full px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg font-bold text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                        </div>

                        {/* Reorder and Delete Controls */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveClause(idx, 'up')}
                            className="p-1 hover:bg-slate-100 rounded text-slate-500 disabled:opacity-30"
                            title="Mover para cima"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === clauses.length - 1}
                            onClick={() => handleMoveClause(idx, 'down')}
                            className="p-1 hover:bg-slate-100 rounded text-slate-500 disabled:opacity-30"
                            title="Mover para baixo"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveClause(clause.id)}
                            className="p-1 hover:bg-rose-50 text-rose-600 rounded"
                            title="Excluir cláusula"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Body Field */}
                      <div>
                        <textarea
                          rows={4}
                          value={clause.body}
                          onFocus={() => setFocusedField({ type: 'clause', index: idx })}
                          onChange={(e) => {
                            const copy = [...clauses];
                            copy[idx].body = e.target.value;
                            setClauses(copy);
                          }}
                          className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none leading-relaxed font-sans"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Placeholders Palette Chip Inserter */}
              <div className="space-y-4">
                <div className="bg-gradient-to-br from-indigo-50 via-white to-slate-50 p-5 rounded-2xl border border-indigo-100 shadow-xs space-y-4 sticky top-0">
                  <div>
                    <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-xs uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      <span>Marcadores Dinâmicos de Preenchimento</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Clique em qualquer marcador para inseri-lo no campo em foco. Os marcadores serão substituídos pelos dados reais ao gerar o contrato.
                    </p>
                  </div>

                  {/* Category Filter */}
                  <div className="flex flex-wrap gap-1 border-b border-indigo-100 pb-2">
                    {['todos', 'empresa', 'contratante', 'aluno', 'curso', 'contrato', 'turma', 'material', 'vendedor'].map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase transition ${
                          selectedCategory === cat
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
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
                        <span className="text-[10px] text-slate-600 font-medium">
                          {ph.label}
                        </span>
                        <span className="text-[9px] text-slate-400 italic">
                          Ex: {ph.example}
                        </span>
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
                      placeholder="Ex: Atualizada cláusula de rescisão e vigência"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PRÉVIA A4 DO DOCUMENTO */}
          {activeTab === 'preview' && (
            <div className="bg-slate-100 p-6 sm:p-8 rounded-3xl border border-slate-300 flex justify-center">
              <div className="w-full max-w-3xl bg-white shadow-xl rounded-xl p-8 space-y-4 text-slate-800 text-xs leading-relaxed border border-slate-200">
                <div className="border border-slate-400 text-[11px] text-slate-900">
                  <div className="text-center font-extrabold uppercase tracking-wide py-1.5 px-3 border-b border-slate-400 bg-slate-100 text-xs">
                    {title}
                  </div>
                  <div className="p-2.5 border-b border-slate-400 flex flex-wrap justify-between gap-2 text-[10.5px]">
                    <div>
                      <div className="font-bold">{"{{empresa.fantasia}}"}</div>
                      <div>{"{{empresa.nome}}"} • CNPJ: {"{{empresa.cnpj}}"}</div>
                      <div>{"{{empresa.endereco}}"} — {"{{empresa.telefone}}"}</div>
                    </div>
                    <div className="font-mono text-right">
                      <div>Contrato Matrícula: {"{{contrato.numero}}"}</div>
                      <div>Data: {"{{contrato.data_emissao}}"}</div>
                    </div>
                  </div>
                  <div className="text-center font-extrabold uppercase py-1 border-b border-slate-400 bg-slate-100">
                    FICHA DE MATRÍCULA
                  </div>
                  <div className="p-2.5 border-b border-slate-400 space-y-0.5">
                    <div>Aluno: {"{{aluno.nome}}"} • Nascimento: {"{{aluno.data_nascimento}}"}</div>
                    <div>Profissão: {"{{aluno.profissao}}"} • CPF: {"{{aluno.cpf}}"}</div>
                    <div>Endereço: {"{{aluno.endereco}}"} • CEP: {"{{aluno.cep}}"} • Tel: {"{{aluno.telefone}}"}</div>
                  </div>
                  <div className="text-center font-extrabold uppercase py-1 border-b border-slate-400 bg-slate-100">
                    CURSO CONTRATADO & CONDIÇÕES DE PAGAMENTOS
                  </div>
                  <div className="p-2.5 space-y-0.5 text-[10.5px]">
                    <div>( X ) {"{{curso.nome}}"} ({"{{curso.duracao}}"}) • Turma: {"{{plano.nome}}"} • Dias: {"{{turma.dias_semana}}"} • Horário: {"{{turma.horario}}"}</div>
                    <div>Valor do Curso: {"{{contrato.valor_total}}"} • Parcelas: {"{{contrato.quantidade_parcelas}}"}x de {"{{contrato.valor_parcela}}"} • Matrícula: {"{{contrato.valor_matricula}}"} • Vencimento: Dia {"{{contrato.dia_vencimento}}"}</div>
                    <div>Forma Pgto: {"{{contrato.forma_pagamento}}"} • Desconto pontualidade: {"{{contrato.desconto_pontualidade}}"} • Entrada: {"{{contrato.data_entrada}}"}</div>
                  </div>
                </div>

                <div className="border border-slate-300 p-3 text-slate-800 bg-white">
                  {presentationText}
                </div>

                <div className="space-y-3">
                  {clauses.map((c) => (
                    <div key={c.id} className="border border-slate-300 p-2.5">
                      <h4 className="font-bold text-slate-900 mb-1 text-center uppercase text-[11px] bg-slate-100 py-0.5 border-b border-slate-200">
                        {c.title}
                      </h4>
                      <p className="text-slate-700 whitespace-pre-wrap pt-1 text-[11px]">{c.body}</p>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-xs">
                  <div className="space-y-1">
                    <div className="h-12 border-b border-slate-300"></div>
                    <p className="font-bold">{"{{representante_escola.nome}}"}</p>
                    <p className="text-[11px] text-slate-500">Contratada / Representante Legal</p>
                  </div>
                  <div className="space-y-1">
                    <div className="h-12 border-b border-slate-300"></div>
                    <p className="font-bold">{"{{contratante.nome}}"}</p>
                    <p className="text-[11px] text-slate-500">Contratante / Responsável Legal</p>
                  </div>
                </div>

                <div className="border border-slate-300 p-3 text-[10px] text-slate-600 flex flex-wrap justify-between gap-2">
                  <span><strong>Vistos:</strong> Contratante / Responsável legal __________</span>
                  <span>Contratada: ________</span>
                  <span>Testemunhas: ________</span>
                  <span>Orientadora: ______</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: HISTÓRICO DE VERSÕES */}
          {activeTab === 'historico' && (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex items-center justify-between text-xs text-indigo-900 font-medium">
                <span>
                  Cada alteração efetuada gera uma nova versão imutável no histórico com data, hora e usuário responsável.
                </span>
                <span className="font-bold font-mono">Total: {versions.length} versões</span>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                {versions.map((ver) => (
                  <div key={ver.id} className="p-4 hover:bg-slate-50 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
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
                      onClick={() => handleRestoreVersion(ver)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-indigo-50 text-indigo-700 hover:text-indigo-800 rounded-xl text-xs font-bold border border-slate-200 transition shrink-0"
                    >
                      Restaurar esta Versão no Editor
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3 shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            {clauses.length} cláusulas ativas no modelo contratual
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
              <span>Salvar Alterações do Modelo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
