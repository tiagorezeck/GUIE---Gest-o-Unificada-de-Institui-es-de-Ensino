import React, { useState, useEffect } from 'react';
import {
  Building2,
  Save,
  Upload,
  PenTool,
  Plus,
  Trash2,
  Shuffle,
  UserCheck,
  ShieldCheck,
  FileSignature,
  Check,
  Edit3,
  Mail,
  Sliders,
  Award,
} from 'lucide-react';
import { Colaborador, DefaultWitness, SchoolInfo, SchoolRepresentative } from '../../types';
import { useSchoolStore } from '../../services/store';
import { attachPatchTargetToQueuedMedia, saveMediaOfflineFirst } from '../../services/offlineStorage';
import { ResolvedImage } from '../shared/ResolvedImage';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { GradingConfigModal } from '../shared/GradingConfigModal';
import { getAssessmentWeightSharePct, resolveEffectiveGradingConfig } from '../../utils/gradingConfig';
import { isValidCpf, generateValidCpf } from '../../utils/witnessUtils';
import {
  maskCNPJ,
  maskCPF,
  maskPhone,
  maskRG,
  maskUF,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../utils/masks';

interface SchoolSettingsTabProps {
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

export const SchoolSettingsTab: React.FC<SchoolSettingsTabProps> = ({ onNotify }) => {
  const store = useSchoolStore();
  const [schoolForm, setSchoolForm] = useState<SchoolInfo>(store.schoolInfo);

  useEffect(() => {
    setSchoolForm(store.schoolInfo);
  }, [store.schoolInfo]);

  // Sub-modals / inline editors for Representatives
  const [editingRep, setEditingRep] = useState<SchoolRepresentative | null>(null);
  const [showRepSignPad, setShowRepSignPad] = useState(false);

  // Inline signature editor for Sellers/Admins (Colaboradores)
  const [signingColabTarget, setSigningColabTarget] = useState<Colaborador | null>(null);

  // Editor for Default Witnesses
  const [editingWitness, setEditingWitness] = useState<DefaultWitness | null>(null);
  const [showWitnessSignPad, setShowWitnessSignPad] = useState(false);

  // Grading Criteria Modal
  const [showGradingConfigModal, setShowGradingConfigModal] = useState(false);
  const effectiveGrading = resolveEffectiveGradingConfig(store.schoolInfo);

  const handleSaveSchoolProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolForm.name.trim() || !schoolForm.razaoSocial.trim() || !schoolForm.cnpj.trim()) {
      onNotify('Preencha Nome Fantasia, Razão Social e CNPJ da escola.', 'error');
      return;
    }
    store.updateSchoolInfo(schoolForm);
    onNotify('Cadastro completo da escola atualizado com sucesso!', 'success');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Selecione uma imagem válida (PNG, JPG, WEBP ou SVG).', 'error');
      return;
    }
    try {
      const saved = await saveMediaOfflineFirst(file, 'imagens');
      setSchoolForm((prev) => ({ ...prev, logoUrl: saved.url }));
      store.updateSchoolInfo({ logoUrl: saved.url });
      if (saved.url.startsWith('offline-media://')) {
        void attachPatchTargetToQueuedMedia(saved.url, {
          collection: 'schoolInfo',
          recordId: 'school',
          field: 'logoUrl',
        });
      }
      onNotify(
        saved.uploadedToDrive
          ? 'Logotipo da escola salvo no Google Drive (/Imagens)!'
          : 'Logotipo salvo localmente e agendado para sincronização.',
        'success'
      );
    } catch {
      onNotify('Erro ao enviar logotipo da escola.', 'error');
    }
  };

  const handleNewRepresentative = () => {
    setEditingRep({
      id: `rep-${Date.now()}`,
      name: '',
      cpf: '',
      title: 'Diretor(a) / Representante Legal',
      email: schoolForm.email || '',
      phone: schoolForm.phone || '',
      isDefault: false,
      signatureDataUrl: '',
    });
    setShowRepSignPad(false);
  };

  const handleSaveRepresentative = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRep || !editingRep.name.trim() || !editingRep.cpf.trim()) {
      onNotify('Informe o nome e CPF do representante da escola.', 'error');
      return;
    }
    store.saveSchoolRepresentative(editingRep);
    setEditingRep(null);
    setShowRepSignPad(false);
    onNotify('Assinatura e cadastro do representante salvos!', 'success');
  };

  const handleNewWitness = () => {
    setEditingWitness({
      id: `wit-${Date.now()}`,
      name: '',
      cpf: generateValidCpf(),
      rg: '',
      signatureDataUrl: '',
      isDefault: true,
    });
    setShowWitnessSignPad(false);
  };

  const handleSaveWitness = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWitness || !editingWitness.name.trim() || !editingWitness.cpf.trim()) {
      onNotify('Informe nome e CPF da testemunha.', 'error');
      return;
    }
    if (!isValidCpf(editingWitness.cpf)) {
      onNotify('O CPF informado para a testemunha possui dígitos verificadores inválidos.', 'error');
      return;
    }
    store.saveDefaultWitness(editingWitness);
    setEditingWitness(null);
    setShowWitnessSignPad(false);
    onNotify('Testemunha salva no cadastro padrão da escola!', 'success');
  };

  const handleRandomizeWitnesses = () => {
    const created = store.randomizeDefaultWitnesses();
    onNotify(
      `2 testemunhas padrão geradas automaticamente (${created.map((w) => w.name).join(' e ')}).`,
      'success'
    );
  };

  const signableStaff = (store.colaboradores || []).filter((c) => {
    const roles = new Set([
      c.role,
      ...(c.secondaryRoles || []),
      ...((c.funcoes || []).map((f) => f.role)),
    ]);
    return (
      roles.has('comercial') ||
      roles.has('master') ||
      roles.has('socio') ||
      roles.has('diretor') ||
      roles.has('secretaria')
    );
  });

  return (
    <div className="space-y-6">
      {/* 1. CADASTRO COMPLETO DA ESCOLA */}
      <form onSubmit={handleSaveSchoolProfile} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Cadastro Institucional da Escola</h2>
              <p className="text-xs text-slate-500">
                Estes dados alimentam cabeçalhos de contratos, certificados GUIE SIGN, boletos e documentos oficiais.
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>Salvar Cadastro da Escola</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Logo Upload */}
          <div className="lg:col-span-3 flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="w-28 h-28 rounded-2xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden p-2">
              {schoolForm.logoUrl ? (
                <ResolvedImage
                  src={schoolForm.logoUrl}
                  alt={schoolForm.name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Building2 className="w-10 h-10 text-slate-300" />
              )}
            </div>
            <label className="w-full py-2 px-3 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-center font-semibold text-slate-700 cursor-pointer flex items-center justify-center gap-1.5 transition">
              <Upload className="w-3.5 h-3.5 text-indigo-600" />
              <span>Enviar Logo / Brasão</span>
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
            <input
              type="url"
              placeholder="Ou cole URL pública da imagem..."
              value={schoolForm.logoUrl || ''}
              onChange={(e) => setSchoolForm({ ...schoolForm, logoUrl: e.target.value })}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-mono outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {/* Institutional Fields */}
          <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Nome Fantasia / Unidade *</label>
              <input
                type="text"
                required
                value={schoolForm.name}
                onChange={(e) => setSchoolForm({ ...schoolForm, name: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">CNPJ *</label>
              <input
                type="text"
                required
                placeholder={STANDARD_PLACEHOLDERS.cnpj}
                value={schoolForm.cnpj}
                onChange={(e) => setSchoolForm({ ...schoolForm, cnpj: maskCNPJ(e.target.value) })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Razão Social Completa *</label>
              <input
                type="text"
                required
                value={schoolForm.razaoSocial}
                onChange={(e) => setSchoolForm({ ...schoolForm, razaoSocial: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Contato / WhatsApp</label>
              <input
                type="tel"
                placeholder={STANDARD_PLACEHOLDERS.phone}
                value={schoolForm.phone}
                onChange={(e) => setSchoolForm({ ...schoolForm, phone: maskPhone(e.target.value) })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-indigo-600" />
                <span>E-mail Institucional (Destino da cópia dos contratos GUIE SIGN) *</span>
              </label>
              <input
                type="email"
                required
                placeholder={STANDARD_PLACEHOLDERS.email}
                value={schoolForm.email}
                onChange={(e) => setSchoolForm({ ...schoolForm, email: normalizeEmail(e.target.value) })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Diretor(a) Geral</label>
              <input
                type="text"
                value={schoolForm.directorName}
                onChange={(e) => setSchoolForm({ ...schoolForm, directorName: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Endereço Completo (Rua, Nº, Bairro)</label>
              <input
                type="text"
                value={schoolForm.address}
                onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Cidade (Foro)</label>
                <input
                  type="text"
                  value={schoolForm.city}
                  onChange={(e) => setSchoolForm({ ...schoolForm, city: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">UF</label>
                <input
                  type="text"
                  maxLength={2}
                  placeholder={STANDARD_PLACEHOLDERS.uf}
                  value={schoolForm.state}
                  onChange={(e) => setSchoolForm({ ...schoolForm, state: maskUF(e.target.value) })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono text-center uppercase outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block font-bold text-slate-700 mb-1">Coordenação Pedagógica</label>
              <input
                type="text"
                value={schoolForm.pedagogicalCoordinator}
                onChange={(e) => setSchoolForm({ ...schoolForm, pedagogicalCoordinator: e.target.value })}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>
      </form>

      {/* 1.5 CRITÁRIOS DE AVALIAÇÃO, MÉDIAS & AVALIAÇÕES DINÂMICAS */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-indigo-600" />
              Critérios de Avaliação, Médias e Avaliações Dinâmicas
            </h3>
            <p className="text-xs text-slate-500">
              Defina a média escolar para aprovação, tipo de média (ponderada ou simples) e crie, renomeie ou remova quantas avaliações quiser (AV1, PPI, Trabalho, Seminário, etc.).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGradingConfigModal(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Configurar Média & Avaliações</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold font-mono">
            Média Aprovação: {effectiveGrading.config.passingAverage.toFixed(1)}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold font-mono">
            Recuperação: {effectiveGrading.config.recoveryAverage.toFixed(1)}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
            {effectiveGrading.config.calculationMode === 'simples'
              ? 'Média Aritmética Simples'
              : 'Média Ponderada por Pesos'}
          </span>
          {effectiveGrading.config.assessments.map((av) => (
            <span
              key={av.id}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold"
            >
              {av.name}{' '}
              <span className="font-mono text-[10px] text-indigo-600">
                ({effectiveGrading.config.calculationMode === 'simples'
                  ? `0–${av.maxScore}`
                  : `${getAssessmentWeightSharePct(av, effectiveGrading.config)}%`})
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* 2. ASSINATURAS DA ESCOLA (REPRESENTANTES) & VENDEDORES HABILITADOS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Representantes da Escola */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-indigo-600" />
                Assinaturas da Escola (Representantes)
              </h3>
              <p className="text-xs text-slate-500">Disponíveis para escolha na assinatura da Contratada.</p>
            </div>
            <button
              type="button"
              onClick={handleNewRepresentative}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Representante</span>
            </button>
          </div>

          <div className="space-y-2.5 text-xs">
            {(store.schoolRepresentatives || []).map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 truncate">{rep.name}</span>
                    {rep.isDefault && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                        Padrão
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {rep.title} • <span className="font-mono">CPF: {rep.cpf}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {rep.signatureDataUrl ? (
                    <img
                      src={rep.signatureDataUrl}
                      alt={`Assinatura ${rep.name}`}
                      className="h-10 w-24 object-contain bg-white border border-slate-200 rounded px-1"
                    />
                  ) : (
                    <span className="text-[11px] text-amber-600 font-semibold">Sem assinatura</span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRep(rep);
                      setShowRepSignPad(false);
                    }}
                    className="p-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700"
                    title="Editar representante e assinatura"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {(store.schoolRepresentatives || []).length > 1 && (
                    <button
                      type="button"
                      onClick={() => store.deleteSchoolRepresentative(rep.id)}
                      className="p-2 bg-white border border-slate-200 hover:bg-rose-50 rounded-lg text-rose-600"
                      title="Excluir"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {editingRep && (
            <form onSubmit={handleSaveRepresentative} className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 uppercase text-[11px]">Editar / Cadastrar Representante</span>
                <button type="button" onClick={() => setEditingRep(null)} className="text-slate-500 hover:text-slate-800">
                  Fechar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Nome Completo *"
                  value={editingRep.name}
                  onChange={(e) => setEditingRep({ ...editingRep, name: e.target.value })}
                  className="p-2 bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="CPF *"
                  value={editingRep.cpf}
                  onChange={(e) => setEditingRep({ ...editingRep, cpf: e.target.value })}
                  className="p-2 bg-white border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="text"
                  placeholder="Cargo / Função"
                  value={editingRep.title}
                  onChange={(e) => setEditingRep({ ...editingRep, title: e.target.value })}
                  className="p-2 bg-white border border-slate-300 rounded-lg"
                />
                <label className="flex items-center gap-2 font-semibold text-slate-700 px-2">
                  <input
                    type="checkbox"
                    checked={editingRep.isDefault}
                    onChange={(e) => setEditingRep({ ...editingRep, isDefault: e.target.checked })}
                    className="w-4 h-4 rounded text-indigo-600"
                  />
                  <span>Definir como padrão</span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Assinatura Manuscrita</span>
                  <button
                    type="button"
                    onClick={() => setShowRepSignPad((v) => !v)}
                    className="px-2.5 py-1 bg-white border border-indigo-300 text-indigo-700 rounded-lg font-bold flex items-center gap-1"
                  >
                    <PenTool className="w-3 h-3" />
                    <span>{editingRep.signatureDataUrl ? 'Redesenhar Assinatura' : 'Capturar Assinatura'}</span>
                  </button>
                </div>
                {editingRep.signatureDataUrl && !showRepSignPad && (
                  <img
                    src={editingRep.signatureDataUrl}
                    alt="Prévia assinatura"
                    className="h-14 bg-white border border-slate-200 rounded-lg p-1.5 object-contain"
                  />
                )}
                {showRepSignPad && (
                  <DigitalSignaturePad
                    compact
                    signeeName={editingRep.name || 'Representante'}
                    confirmLabel="Usar Assinatura"
                    onCancel={() => setShowRepSignPad(false)}
                    onConfirm={(url) => {
                      setEditingRep({ ...editingRep, signatureDataUrl: url });
                      setShowRepSignPad(false);
                    }}
                  />
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Salvar Representante</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Vendedores & Administradores Habilitados */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              Habilitação de Vendedores &amp; Administradores
            </h3>
            <p className="text-xs text-slate-500">
              Vendedores só ficam habilitados para assinar contratos após cadastrar sua assinatura pessoal (aqui ou em Time).
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            {signableStaff.map((staff) => {
              const isHabilitado = Boolean(staff.signatureEnabled && staff.signatureDataUrl);
              return (
                <div
                  key={staff.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 truncate">{staff.name}</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          isHabilitado ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isHabilitado ? 'Habilitado' : 'Pendente assinatura'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {staff.jobTitle} • {staff.department}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {staff.signatureDataUrl && (
                      <img
                        src={staff.signatureDataUrl}
                        alt={`Assinatura ${staff.name}`}
                        className="h-10 w-24 object-contain bg-white border border-slate-200 rounded px-1"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setSigningColabTarget(staff)}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <PenTool className="w-3 h-3" />
                      <span>{staff.signatureDataUrl ? 'Atualizar' : 'Cadastrar Assinatura'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {signingColabTarget && (
            <div className="space-y-2">
              <DigitalSignaturePad
                compact
                signeeName={signingColabTarget.name}
                title={`Assinatura para Habilitação — ${signingColabTarget.name}`}
                confirmLabel="Salvar & Habilitar Vendedor"
                onCancel={() => setSigningColabTarget(null)}
                onConfirm={(url) => {
                  store.updateColaborador(signingColabTarget.id, {
                    signatureDataUrl: url,
                    signatureEnabled: true,
                  });
                  onNotify(`${signingColabTarget.name} agora está habilitado(a) para assinar contratos!`, 'success');
                  setSigningColabTarget(null);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. TESTEMUNHAS PADRÃO (COM BOTÃO RANDÔMICO) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              Testemunhas Padrão dos Contratos ({(store.defaultWitnesses || []).length})
            </h3>
            <p className="text-xs text-slate-500">
              Cadastradas pela escola para uso em todos os contratos. Você pode editar manualmente ou gerar pares válidos automaticamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRandomizeWitnesses}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5 text-emerald-400" />
              <span>Gerar Testemunhas Aleatórias</span>
            </button>
            <button
              type="button"
              onClick={handleNewWitness}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Testemunha</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {(store.defaultWitnesses || []).map((wit) => (
            <div
              key={wit.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{wit.name}</span>
                    {wit.isDefault && (
                      <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded">
                        Padrão
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-600 mt-1 tabular-nums">
                    CPF: {wit.cpf} {wit.rg ? `• RG: ${wit.rg}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWitness(wit);
                      setShowWitnessSignPad(false);
                    }}
                    className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700"
                    title="Editar testemunha"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => store.deleteDefaultWitness(wit.id)}
                    className="p-1.5 bg-white border border-slate-200 hover:bg-rose-50 rounded-lg text-rose-600"
                    title="Excluir testemunha"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-2 flex items-center justify-between">
                {wit.signatureDataUrl ? (
                  <img src={wit.signatureDataUrl} alt={`Assinatura ${wit.name}`} className="h-12 object-contain" />
                ) : (
                  <span className="text-[11px] text-amber-600 font-semibold">Assinatura não cadastrada</span>
                )}
                <span className="text-[10px] font-mono text-slate-400">
                  {isValidCpf(wit.cpf) ? 'CPF válido' : 'Verificar CPF'}
                </span>
              </div>
            </div>
          ))}
        </div>

        {editingWitness && (
          <form onSubmit={handleSaveWitness} className="p-4 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 uppercase text-[11px]">Cadastro de Testemunha</span>
              <button type="button" onClick={() => setEditingWitness(null)} className="text-slate-500 hover:text-slate-800">
                Fechar
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                placeholder="Nome Completo *"
                value={editingWitness.name}
                onChange={(e) => setEditingWitness({ ...editingWitness, name: e.target.value })}
                className="p-2 bg-white border border-slate-300 rounded-lg"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  required
                  placeholder={`CPF (${STANDARD_PLACEHOLDERS.cpf}) *`}
                  value={editingWitness.cpf}
                  onChange={(e) => setEditingWitness({ ...editingWitness, cpf: maskCPF(e.target.value) })}
                  className="flex-1 p-2 bg-white border border-slate-300 rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={() => setEditingWitness({ ...editingWitness, cpf: generateValidCpf() })}
                  className="px-2 bg-slate-200 hover:bg-slate-300 rounded-lg font-semibold text-[10px]"
                  title="Gerar CPF válido"
                >
                  CPF
                </button>
              </div>
              <input
                type="text"
                placeholder={`RG (${STANDARD_PLACEHOLDERS.rg})`}
                value={editingWitness.rg || ''}
                onChange={(e) => setEditingWitness({ ...editingWitness, rg: maskRG(e.target.value) })}
                className="p-2 bg-white border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingWitness.isDefault}
                  onChange={(e) => setEditingWitness({ ...editingWitness, isDefault: e.target.checked })}
                  className="w-4 h-4 rounded text-indigo-600"
                />
                <span>Usar como testemunha padrão automática nos novos contratos</span>
              </label>

              <button
                type="button"
                onClick={() => setShowWitnessSignPad((v) => !v)}
                className="px-3 py-1.5 bg-white border border-indigo-300 text-indigo-700 rounded-lg font-bold flex items-center gap-1"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{editingWitness.signatureDataUrl ? 'Alterar Assinatura' : 'Assinar Testemunha'}</span>
              </button>
            </div>

            {editingWitness.signatureDataUrl && !showWitnessSignPad && (
              <img
                src={editingWitness.signatureDataUrl}
                alt="Assinatura testemunha"
                className="h-14 bg-white border border-slate-200 rounded-lg p-1.5 object-contain"
              />
            )}

            {showWitnessSignPad && (
              <DigitalSignaturePad
                compact
                signeeName={editingWitness.name || 'Testemunha'}
                confirmLabel="Aplicar Assinatura"
                onCancel={() => setShowWitnessSignPad(false)}
                onConfirm={(url) => {
                  setEditingWitness({ ...editingWitness, signatureDataUrl: url });
                  setShowWitnessSignPad(false);
                }}
              />
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Salvar Testemunha</span>
              </button>
            </div>
          </form>
        )}
      </div>

      <GradingConfigModal
        isOpen={showGradingConfigModal}
        onClose={() => setShowGradingConfigModal(false)}
        schoolInfo={store.schoolInfo}
        onSaveSchoolConfig={(cfg) => store.updateSchoolInfo({ gradingConfig: cfg })}
      />
    </div>
  );
};
