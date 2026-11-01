import React, { useState } from 'react';
import { SchoolRepresentative } from '../../types';
import { X, Save, Plus, UserCheck, Shield, Trash2, Check } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  representatives: SchoolRepresentative[];
  onSaveRepresentative: (rep: SchoolRepresentative) => void;
  onClose: () => void;
}

export const RepresentativesConfigModal: React.FC<Props> = ({
  representatives,
  onSaveRepresentative,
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

  const handleSelectRep = (rep: SchoolRepresentative) => {
    setSelectedRep(rep);
    setName(rep.name);
    setCpf(rep.cpf);
    setTitle(rep.title);
    setEmail(rep.email);
    setPhone(rep.phone);
    setIsDefault(rep.isDefault);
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
      signatureDataUrl: selectedRep?.signatureDataUrl,
    };

    onSaveRepresentative(repToSave);
    toast.success(`Representante ${repToSave.name} salvo com sucesso!`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="p-2 bg-indigo-600 rounded-xl">
              <UserCheck className="w-5 h-5 text-white" />
            </span>
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                Representantes Autorizados da Escola
              </h3>
              <p className="text-xs text-slate-300">
                Configure quem tem poderes para assinar contratos em nome da instituição.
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

        {/* Content */}
        <div className="p-6 space-y-6">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <span className="text-xs font-bold uppercase text-slate-500">
              Representantes Cadastrados ({representatives.length})
            </span>
            <button
              onClick={handleNewRep}
              className="px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Novo Representante</span>
            </button>
          </div>

          {/* List of existing */}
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
                  <div className="flex items-center justify-between">
                    <h5 className="font-bold text-xs text-slate-900">{r.name}</h5>
                    {r.isDefault && (
                      <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 font-bold text-[9px] rounded uppercase">
                        Principal
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">{r.title}</p>
                </div>
                <span className="text-[10px] text-slate-400 font-mono mt-2">CPF: {r.cpf}</span>
              </div>
            ))}
          </div>

          {/* Form fields */}
          <form onSubmit={handleSave} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-4">
            <h4 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider">
              {selectedRep?.id ? 'Editar Dados do Representante' : 'Novo Representante Legal'}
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
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-2">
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
