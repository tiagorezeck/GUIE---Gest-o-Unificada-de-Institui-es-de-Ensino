import React, { useState } from 'react';
import { Student, ClassItem } from '../../types';
import { X, Save, Camera, Upload, QrCode, CheckCircle, Link as LinkIcon } from 'lucide-react';
import { StudentPhotoModal } from '../estudante/StudentPhotoModal';
import { ResolvedImage } from './ResolvedImage';
import { attachPatchTargetToQueuedMedia } from '../../services/offlineStorage';

interface Props {
  student: Student | null;
  classes: ClassItem[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<Student>) => void;
}

export const EditStudentModal: React.FC<Props> = ({ student, classes, onClose, onSave }) => {
  if (!student) return null;

  const [name, setName] = useState(student.name);
  const [cpf, setCpf] = useState(student.cpf);
  const [rg, setRg] = useState(student.rg);
  const [email, setEmail] = useState(student.email);
  const [phone, setPhone] = useState(student.phone);
  const [status, setStatus] = useState(student.status);
  const [classId, setClassId] = useState(student.classId);
  const [individualCourseName, setIndividualCourseName] = useState(student.individualCourseName || student.courseName || '');
  const [currentModule, setCurrentModule] = useState(student.currentModule || 'Módulo 1: Fundamentos & Prática');
  const [street, setStreet] = useState(student.address.street);
  const [number, setNumber] = useState(student.address.number);
  const [neighborhood, setNeighborhood] = useState(student.address.neighborhood);
  const [city, setCity] = useState(student.address.city);
  const [notes, setNotes] = useState(student.notes || '');
  const [photoUrl, setPhotoUrl] = useState(student.photoUrl || '');

  // Photo modal state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTab, setPhotoModalTab] = useState<'webcam' | 'upload' | 'qrcode' | 'url'>('webcam');

  // Input masks
  const handleCpfChange = (val: string) => {
    let clean = val.replace(/\D/g, '').slice(0, 11);
    clean = clean.replace(/(\d{3})(\d)/, '$1.$2');
    clean = clean.replace(/(\d{3})(\d)/, '$1.$2');
    clean = clean.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    setCpf(clean);
  };

  const handleRgChange = (val: string) => {
    let clean = val.replace(/\D/g, '').slice(0, 9);
    clean = clean.replace(/(\d{2})(\d)/, '$1.$2');
    clean = clean.replace(/(\d{3})(\d)/, '$1.$2');
    clean = clean.replace(/(\d{3})(\d{1})$/, '$1-$2');
    setRg(clean);
  };

  const handlePhoneChange = (val: string) => {
    let clean = val.replace(/\D/g, '').slice(0, 11);
    if (clean.length > 2) {
      clean = `(${clean.slice(0, 2)}) ${clean.slice(2)}`;
    }
    if (clean.length > 9) {
      clean = `${clean.slice(0, 10)}-${clean.slice(10)}`;
    }
    setPhone(clean);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedClass = classes.find((c) => c.id === classId);
    onSave(student.id, {
      name,
      cpf,
      rg,
      email,
      phone,
      photoUrl: photoUrl || undefined,
      status,
      classId,
      className: selectedClass ? selectedClass.name : student.className,
      courseId: selectedClass ? selectedClass.courseId : student.courseId,
      courseName: selectedClass ? selectedClass.courseName : student.courseName,
      individualCourseName: individualCourseName || (selectedClass ? selectedClass.courseName : student.courseName),
      currentModule,
      address: {
        ...student.address,
        street,
        number,
        neighborhood,
        city,
      },
      notes,
    });
    if (photoUrl && photoUrl.startsWith('offline-media://')) {
      void attachPatchTargetToQueuedMedia(photoUrl, {
        collection: 'students',
        recordId: student.id,
        field: 'photoUrl',
      });
    }
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
        <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95">
          <div className="bg-slate-900 text-white p-4.5 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-700 border border-slate-600 shrink-0">
                {photoUrl ? (
                  <ResolvedImage src={photoUrl} alt={student.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Camera className="w-4 h-4" />
                  </div>
                )}
              </div>
              <h3 className="font-bold text-base">Editar Aluno: {student.name}</h3>
            </div>
            <button onClick={onClose} className="p-1 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
            {/* Foto de Identificação do Aluno */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-50 via-slate-50 to-indigo-50/40 rounded-2xl border border-indigo-100 flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
              <div className="relative group shrink-0">
                <div className="w-24 h-24 rounded-full border-4 border-white shadow-md overflow-hidden bg-slate-200 flex items-center justify-center">
                  {photoUrl ? (
                    <ResolvedImage src={photoUrl} alt="Foto do Aluno" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-9 h-9 text-slate-400 group-hover:scale-110 transition duration-200" />
                  )}
                </div>
                {photoUrl && (
                  <span className="absolute bottom-0 right-0 p-1 bg-emerald-600 text-white rounded-full shadow-xs">
                    <CheckCircle className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>

              <div className="space-y-1.5 text-center sm:text-left flex-1">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h4 className="font-bold text-slate-900 text-sm">Foto de Identificação do Aluno</h4>
                  {photoUrl ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Foto Vinculada
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                      Sem Foto
                    </span>
                  )}
                </div>
                <p className="text-slate-600 text-xs">
                  Abra a webcam ao vivo do computador, use a câmera do celular/tablet, selecione um arquivo ou informe uma URL.
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('webcam');
                      setShowPhotoModal(true);
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Tirar Foto (Webcam ao Vivo)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('url');
                      setShowPhotoModal(true);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <LinkIcon className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Usar URL / Link</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('upload');
                      setShowPhotoModal(true);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>Upload Arquivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('qrcode');
                      setShowPhotoModal(true);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Celular (QR)</span>
                  </button>

                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="text-xs text-rose-600 hover:underline px-1.5"
                    >
                      Remover foto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Situação / Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="Ativo">Ativo</option>
                  <option value="Inativo">Inativo</option>
                  <option value="Trancado">Trancado</option>
                  <option value="Concluído">Concluído</option>
                  <option value="Cancelado">Cancelado</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CPF</label>
                <input
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => handleCpfChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">RG</label>
                <input
                  type="text"
                  placeholder="00.000.000-0"
                  value={rg}
                  onChange={(e) => handleRgChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Turma Atual</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.courseName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Searchable Autocomplete Lists for Courses & Modules */}
            <datalist id="edit-student-courses-list">
              {Array.from(new Set(classes.map((c) => c.courseName).concat(['Informática Básica', 'Programação Python', 'Excel Avançado', 'Power BI & Analytics', 'Design Gráfico']))).map((courseItem, i) => (
                <option key={i} value={courseItem} />
              ))}
            </datalist>

            <datalist id="edit-student-modules-list">
              {[
                'Módulo 1: Fundamentos & Prática',
                'Módulo 2: Excel do Básico ao Avançado',
                'Módulo 3: PowerPoint & Apresentações',
                'Módulo 4: Lógica de Programação & Python',
                'Módulo 5: Banco de Dados & SQL',
                'Módulo 6: Power BI & Dashboards',
                'Módulo 7: Projeto Prático & Certificação',
              ].map((modItem, i) => (
                <option key={i} value={modItem} />
              ))}
            </datalist>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-100">
              <div>
                <label className="block font-semibold text-indigo-950 mb-1">Curso Específico do Aluno (Busca/Lista)</label>
                <input
                  type="text"
                  list="edit-student-courses-list"
                  placeholder="Buscar ou selecionar curso..."
                  value={individualCourseName}
                  onChange={(e) => setIndividualCourseName(e.target.value)}
                  className="w-full border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-bold text-indigo-900"
                  title="Digite para buscar ou selecione um curso cadastrado"
                />
              </div>

              <div>
                <label className="block font-semibold text-indigo-950 mb-1">Módulo Atual do Aluno (Busca/Lista)</label>
                <input
                  type="text"
                  list="edit-student-modules-list"
                  placeholder="Buscar ou selecionar módulo..."
                  value={currentModule}
                  onChange={(e) => setCurrentModule(e.target.value)}
                  className="w-full border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium text-slate-800"
                  title="Digite para buscar ou selecione um módulo cadastrado"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Telefone / Celular</label>
                <input
                  type="text"
                  placeholder="(00) 00000-0000"
                  value={phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Logradouro / Rua</label>
                <input
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Número</label>
                <input
                  type="text"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Bairro</label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Observações da Secretaria</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-slate-600 hover:bg-slate-100 rounded-xl font-medium transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl flex items-center space-x-1.5 transition shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>Salvar Alterações</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {showPhotoModal && (
        <StudentPhotoModal
          currentPhoto={photoUrl}
          initialTab={photoModalTab}
          onSavePhoto={(newPhoto) => setPhotoUrl(newPhoto)}
          onClose={() => setShowPhotoModal(false)}
        />
      )}
    </>
  );
};
