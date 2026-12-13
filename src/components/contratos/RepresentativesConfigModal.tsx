import React, { useState } from 'react';
import { SchoolRepresentative } from '../../types';
import { X, Save, Plus, UserCheck, Trash2, PenTool } from 'lucide-react';
import { toast } from 'sonner';
import { DigitalSignaturePad } from '../shared/DigitalSignaturePad';
import { maskCPF, normalizeEmail, STANDARD_PLACEHOLDERS } from '../../utils/masks';

interface Props {
  representatives: SchoolRepresentative[];
  onSaveRepresentative: (rep: SchoolRepresentative) => void;
  onDeleteRepresentative?: (id: string) => void;
  onClose: () => void;
}

export const RepresentativesConfigModal: React.FC<Props> = ({
  representatives,
  onSaveRepresentative,
  onDeleteRepresentative,
  onClose,
}) => {
  const [selectedRep, setSelectedRep] = useState<SchoolRepresentative | null>(
    representatives[0] || null
  );

  const [name, setName] = useState(selectedRep?.name || '');
  const [cpf, setCpf] = useState(selectedRep?.cpf || '');
  const [title, setTitle] = useState(selectedRep?.title || '');
  const [email, setEmail] = useState(selectedRep?.email || '');
  const [phone, setPhone] = useState(selectedRep?.phone || '');
  const [isDefault, setIsDefault] = useState(selectedRep?.isDefault || false);
  const [signatureDataUrl, setSignatureDataUrl] = useState(selectedRep?.signatureDataUrl || '');
  const [showSignPad, setShowSignPad] = useState(false);

  const handleSelectRep = (rep: SchoolRepresentative) => {
    setSelectedRep(rep);
    setName(rep.name);
    setCpf(rep.cpf);
    setTitle(rep.title);
    setEmail(rep.email);
    setPhone(rep.phone);
    setIsDefault(rep.isDefault);
    setSignatureDataUrl(rep.signatureDataUrl || '');
    setShowSignPad(false);
  };

  const handleNewRep = () => {
    const newRep: SchoolRepresentative = {
      id: 'rep-' + Date.now(),
      name: '',
      cpf: '',
      title: 'Diretor(a) Adjunto(a)',
      email: '',
      phone: '',
      isDefault: false,
    };
    setSelectedRep(newRep);
    setName('');
    setCpf('');
    setTitle('Diretor(a) Adjunto(a)');
    setEmail('');
    setPhone('');
    setIsDefault(false);
    setSignatureDataUrl('');
    setShowSignPad(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !cpf.trim()) {
      toast.error('Informe o nome e CPF do representante legal.');
      return;
    }

    const repToSave: SchoolRepresentative = {
      id: selectedRep?.id || 'rep-' + Date.now(),
      name: name.trim(),
      cpf: cpf.trim(),
      title: title.trim() || 'Representante Legal da Escola',
      email: email.trim(),
      phone: phone.trim(),
      isDefault,
      signatureDataUrl: signatureDataUrl || undefined,
    };

    onSaveRepresentative(repToSave);
    toast.success(`Representante ${repToSave.name} salvo com sucesso!`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6 max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl">
              <UserCheck className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                Representantes Autorizados da Escola
              </h3>
              <p className="text-xs text-slate-300">
                Configure quem tem poderes e assinatura cadastrada para assinar contratos pela escola.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto subtle-scrollbar">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <span className="text-xs font-bold uppercase text-slate-500">
              Representantes Cadastrados ({representatives.length})
            </span>
            <button
              type="button"
              onClick={handleNewRep}
              className="px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Representante</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {representatives.map((r) => (
              <div
                key={r.id}
                onClick={() => handleSelectRep(r)}
                className={`p-3 rounded-2xl border cursor-pointer transition flex flex-col justify-between ${
                  selectedRep?.id === r.id
                    ? 'bg-indigo-50/70 border-indigo-300 ring-2 ring-indigo-500/20'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="font-bold text-xs text-slate-900 truncate">{r.name}</h5>
                    <div className="flex items-center gap-1 shrink-0">
                      {r.isDefault && (
                        <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[9px] rounded uppercase">
                          Principal
                        </span>
                      )}
                      {onDeleteRepresentative && representatives.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRepresentative(r.id);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 rounded"
                          title="Excluir representante"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">{r.title}</p>
                </div>
                <div className="flex items-center justify-between mt-2 text-[10px]">
                  <span className="text-slate-400 font-mono">CPF: {r.cpf}</span>
                  <span className={r.signatureDataUrl ? 'text-emerald-700 font-bold' : 'text-amber-600 font-semibold'}>
                    {r.signatureDataUrl ? 'Assinatura salva' : 'Sem assinatura'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSave} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
            <h4 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider">
              {selectedRep?.id ? 'Editar Dados & Assinatura do Representante' : 'Novo Representante Legal'}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  CPF do Representante *
                </label>
                <input
                  type="text"
                  required
                  placeholder={STANDARD_PLACEHOLDERS.cpf}
                  value={cpf}
                  onChange={(e) => setCpf(maskCPF(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  Cargo / Função Oficial
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Diretor Geral & Representante Legal"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                  E-mail Institucional
                </label>
                <input
                  type="email"
                  placeholder={STANDARD_PLACEHOLDERS.email}
                  value={email}
                  onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Assinatura Digital do Representante */}
            <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-800">Assinatura da Escola (Representante)</p>
                  <p className="text-[11px] text-slate-500">Utilizada automaticamente nos contratos assinados por este representante.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignPad((v) => !v)}
                  className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold flex items-center gap-1.5"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>{signatureDataUrl ? 'Refazer Assinatura' : 'Cadastrar Assinatura'}</span>
                </button>
              </div>

              {signatureDataUrl && !showSignPad && (
                <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <img src={signatureDataUrl} alt="Assinatura representante" className="h-14 object-contain" />
                  <button
                    type="button"
                    onClick={() => setSignatureDataUrl('')}
                    className="text-xs text-rose-600 font-semibold hover:underline"
                  >
                    Remover
                  </button>
                </div>
              )}

              {showSignPad && (
                <DigitalSignaturePad
                  compact
                  signeeName={name || 'Representante da Escola'}
                  title="Desenhar Assinatura do Representante"
                  confirmLabel="Aplicar Assinatura"
                  onCancel={() => setShowSignPad(false)}
                  onConfirm={(url) => {
                    setSignatureDataUrl(url);
                    setShowSignPad(false);
                    toast.success('Assinatura capturada! Clique em Salvar Representante.');
                  }}
                />
              )}
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <input
                type="checkbox"
                id="isDefault"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded border-slate-300"
              />
              <label htmlFor="isDefault" className="text-xs font-bold text-slate-800 cursor-pointer">
                Definir este representante como padrão principal para assinaturas de contratos
              </label>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-300 text-slate-600 text-xs font-semibold rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition flex items-center space-x-1.5 shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Representante</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
