import React, { useMemo, useState } from 'react';
import { Student, ClassItem, Course } from '../../types';
import {
  X,
  Save,
  Camera,
  Upload,
  QrCode,
  CheckCircle,
  Link as LinkIcon,
  Plus,
  Layers,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { StudentPhotoModal } from '../estudante/StudentPhotoModal';
import { ResolvedImage } from './ResolvedImage';
import { attachPatchTargetToQueuedMedia } from '../../services/offlineStorage';
import { formatShortScheduleDays, sortClassesByWeekday } from '../../utils/classSorting';

interface Props {
  student: Student | null;
  classes: ClassItem[];
  courses?: Course[];
  onClose: () => void;
  onSave: (id: string, updates: Partial<Student>) => void;
  onAddModuleToCourse?: (
    courseIdOrName: string,
    moduleName: string
  ) => { course: Course; added: boolean } | null;
}

export const EditStudentModal: React.FC<Props> = ({
  student,
  classes,
  courses = [],
  onClose,
  onSave,
  onAddModuleToCourse,
}) => {
  if (!student) return null;

  const [name, setName] = useState(student.name);
  const [enrollmentNumber, setEnrollmentNumber] = useState(student.enrollmentNumber || '');
  const [cpf, setCpf] = useState(student.cpf);
  const [rg, setRg] = useState(student.rg);
  const [email, setEmail] = useState(student.email);
  const [phone, setPhone] = useState(student.phone);
  const [status, setStatus] = useState(student.status);
  const [classId, setClassId] = useState(student.classId);
  const [individualCourseName, setIndividualCourseName] = useState(
    student.individualCourseName || student.courseName || ''
  );
  const [currentModule, setCurrentModule] = useState(student.currentModule || '');
  const [customCourseMode, setCustomCourseMode] = useState(false);
  const [showAddModuleBox, setShowAddModuleBox] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');
  const [street, setStreet] = useState(student.address.street);
  const [number, setNumber] = useState(student.address.number);
  const [neighborhood, setNeighborhood] = useState(student.address.neighborhood);
  const [city, setCity] = useState(student.address.city);
  const [notes, setNotes] = useState(student.notes || '');
  const [photoUrl, setPhotoUrl] = useState(student.photoUrl || '');

  // Photo modal state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTab, setPhotoModalTab] = useState<'webcam' | 'upload' | 'qrcode' | 'url'>('webcam');

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId),
    [classes, classId]
  );

  const effectiveCourseName = (individualCourseName || selectedClass?.courseName || '').trim();

  const registeredCourseOptions = useMemo(() => {
    const map = new Map<string, string>();
    const addUnique = (raw?: string) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    courses.forEach((c) => addUnique(c.name));
    classes.forEach((c) => addUnique(c.courseName));
    addUnique(student.individualCourseName);
    addUnique(student.courseName);
    addUnique(individualCourseName);
    return Array.from(map.values());
  }, [courses, classes, student.individualCourseName, student.courseName, individualCourseName]);

  const matchedCourse = useMemo(() => {
    const norm = effectiveCourseName.toLowerCase();
    if (norm) {
      const byName = courses.find((c) => (c.name || '').trim().toLowerCase() === norm);
      if (byName) return byName;
    }
    if (selectedClass?.courseId) {
      return courses.find((c) => c.id === selectedClass.courseId);
    }
    return undefined;
  }, [courses, effectiveCourseName, selectedClass]);

  const courseModules = useMemo(() => {
    const raw = matchedCourse?.modules || [];
    const seen = new Set<string>();
    const list: string[] = [];
    raw.forEach((m) => {
      const clean = String(m || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    });
    return list;
  }, [matchedCourse]);

  const isCurrentModuleRegistered = useMemo(() => {
    const clean = currentModule.trim().toLowerCase();
    if (!clean) return true;
    return courseModules.some((m) => m.toLowerCase() === clean);
  }, [currentModule, courseModules]);

  const handleQuickAddModule = (moduleToAdd?: string) => {
    const targetCourse = matchedCourse?.name || effectiveCourseName;
    if (!targetCourse) {
      toast.error('Selecione ou informe primeiro o curso do aluno para cadastrar o módulo.');
      return;
    }
    const cleanMod = String(moduleToAdd ?? newModuleName).trim();
    if (!cleanMod) {
      toast.error('Digite o nome do módulo antes de cadastrar.');
      return;
    }
    if (onAddModuleToCourse) {
      const res = onAddModuleToCourse(matchedCourse?.id || targetCourse, cleanMod);
      if (res) {
        if (!individualCourseName.trim()) {
          setIndividualCourseName(res.course.name);
        }
        setCurrentModule(cleanMod);
        setNewModuleName('');
        setShowAddModuleBox(false);
        if (res.added) {
          toast.success(
            `Módulo "${cleanMod}" cadastrado no curso "${res.course.name}" e já disponível para todos os alunos!`
          );
        } else {
          toast.info(`Módulo "${cleanMod}" já estava cadastrado em "${res.course.name}" e foi selecionado.`);
        }
      }
    } else {
      setCurrentModule(cleanMod);
      setNewModuleName('');
      setShowAddModuleBox(false);
    }
  };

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
    const chosenCourseName = individualCourseName.trim() || (selectedClass ? selectedClass.courseName : student.courseName);
    onSave(student.id, {
      name,
      enrollmentNumber: enrollmentNumber.trim() || undefined,
      cpf,
      rg,
      email,
      phone,
      photoUrl: photoUrl || undefined,
      status,
      classId,
      className: selectedClass ? selectedClass.name : student.className,
      courseId: selectedClass ? selectedClass.courseId : matchedCourse?.id || student.courseId,
      courseName: selectedClass ? selectedClass.courseName : matchedCourse?.name || student.courseName,
      individualCourseName: chosenCourseName,
      currentModule: currentModule.trim(),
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

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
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
                <label className="block font-medium text-slate-700 mb-1">Nº da Matrícula</label>
                <input
                  type="text"
                  placeholder="Ex: 2026001"
                  value={enrollmentNumber}
                  onChange={(e) => setEnrollmentNumber(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-semibold"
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
                  {sortClassesByWeekday(classes).map((c) => {
                    const daysLabel = formatShortScheduleDays(c);
                    return (
                      <option key={c.id} value={c.id}>
                        {daysLabel ? `${daysLabel} • ` : ''}
                        {c.name} ({c.courseName})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-100 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-indigo-950 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Curso do Aluno (Cadastrados)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setCustomCourseMode((prev) => !prev)}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      {customCourseMode ? 'Selecionar da lista' : 'Digitar outro'}
                    </button>
                  </div>
                  {customCourseMode ? (
                    <input
                      type="text"
                      placeholder="Digite o nome do curso..."
                      value={individualCourseName}
                      onChange={(e) => setIndividualCourseName(e.target.value)}
                      className="w-full border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-bold text-indigo-900"
                    />
                  ) : (
                    <select
                      value={individualCourseName}
                      onChange={(e) => {
                        const nextCourseName = e.target.value;
                        setIndividualCourseName(nextCourseName);
                      }}
                      className="w-full border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-bold text-indigo-900"
                    >
                      <option value="">Selecione um curso cadastrado...</option>
                      {registeredCourseOptions.map((courseOption) => {
                        const courseObj = courses.find(
                          (c) => (c.name || '').trim().toLowerCase() === courseOption.toLowerCase()
                        );
                        const modCount = (courseObj?.modules || []).length;
                        return (
                          <option key={courseOption} value={courseOption}>
                            {courseOption}
                            {courseObj
                              ? ` (${modCount} ${modCount === 1 ? 'módulo' : 'módulos'})`
                              : ' (via turma/legado)'}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-indigo-950 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Módulo Atual do Aluno</span>
                    </label>
                    {matchedCourse && (
                      <span className="text-[10px] font-semibold text-indigo-700">
                        {courseModules.length}{' '}
                        {courseModules.length === 1 ? 'módulo no curso' : 'módulos no curso'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={currentModule}
                      onChange={(e) => setCurrentModule(e.target.value)}
                      className="flex-1 min-w-0 border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium text-slate-800"
                    >
                      <option value="">
                        {courseModules.length > 0
                          ? 'Selecione um módulo do curso...'
                          : 'Nenhum módulo cadastrado ainda — clique em +'}
                      </option>
                      {courseModules.map((modItem) => (
                        <option key={modItem} value={modItem}>
                          {modItem}
                        </option>
                      ))}
                      {currentModule.trim() && !isCurrentModuleRegistered && (
                        <option value={currentModule}>
                          {currentModule} (ainda não salvo no curso)
                        </option>
                      )}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAddModuleBox((prev) => !prev);
                      }}
                      title="Cadastrar novo módulo neste curso"
                      className="px-3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1 shrink-0 shadow-2xs transition"
                    >
                      <Plus className="w-4 h-4" />
                      <span className="hidden sm:inline">Módulo</span>
                    </button>
                  </div>
                </div>
              </div>

              {currentModule.trim() && !isCurrentModuleRegistered && effectiveCourseName && (
                <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900">
                  <span>
                    O módulo <strong>"{currentModule}"</strong> ainda não está salvo na lista do curso{' '}
                    <strong>{matchedCourse?.name || effectiveCourseName}</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQuickAddModule(currentModule)}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-bold flex items-center gap-1 transition"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Salvar no curso agora</span>
                  </button>
                </div>
              )}

              {showAddModuleBox && (
                <div className="bg-white border border-indigo-200 rounded-xl p-3 space-y-2 shadow-2xs animate-in fade-in">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-950">
                      Novo módulo para o curso:{' '}
                      <span className="text-indigo-600">
                        {matchedCourse?.name || effectiveCourseName || 'Selecione um curso acima'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddModuleBox(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Ex: Corel Draw, Excel Avançado, Módulo 2..."
                      value={newModuleName}
                      onChange={(e) => setNewModuleName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleQuickAddModule();
                        }
                      }}
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => handleQuickAddModule()}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Cadastrar e Selecionar</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Ao cadastrar, o módulo fica salvo permanentemente no curso e disponível para todos os outros alunos.
                  </p>
                </div>
              )}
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
