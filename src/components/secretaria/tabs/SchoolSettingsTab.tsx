import React, { useState } from 'react';
import { Course, Room, SchoolInfo } from '../../../types';
import {
  Settings,
  BookOpen,
  MapPin,
  Building,
  PlusCircle,
  Pencil,
  Trash2,
  Save,
  CheckCircle,
  X,
  Upload,
  Image as ImageIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { saveMediaOfflineFirst } from '../../../services/offlineStorage';
import { ResolvedImage } from '../../shared/ResolvedImage';
import { ConfirmDialog } from '../../shared/ConfirmDialog';

interface Props {
  courses: Course[];
  rooms: Room[];
  schoolInfo: SchoolInfo;
  onAddCourse: (course: Omit<Course, 'id'>) => void;
  onUpdateCourse: (id: string, updates: Partial<Course>) => void;
  onDeleteCourse: (id: string) => void;
  onAddRoom: (room: Omit<Room, 'id'>) => void;
  onUpdateRoom: (id: string, updates: Partial<Room>) => void;
  onDeleteRoom: (id: string) => void;
  onUpdateSchoolInfo: (info: Partial<SchoolInfo>) => void;
}

export const SchoolSettingsTab: React.FC<Props> = ({
  courses,
  rooms,
  schoolInfo,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onAddRoom,
  onUpdateRoom,
  onDeleteRoom,
  onUpdateSchoolInfo,
}) => {
  // Add Course form state
  const [showCourseModal, setShowCourseModal] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({ open: false, title: '', message: '', onConfirm: () => {} });
  const [courseName, setCourseName] = useState('');
  const [courseLevel, setCourseLevel] = useState('Iniciante');
  const [monthlyFee, setMonthlyFee] = useState(290);
  const [workload, setWorkload] = useState(120);
  const [duration, setDuration] = useState(12);
  const [courseDesc, setCourseDesc] = useState('');

  // Edit Course modal state
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);

  // Add Room form state
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomCapacity, setRoomCapacity] = useState(16);
  const [roomEquipment, setRoomEquipment] = useState('');

  // Edit Room modal state
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);

  // School Info local state
  const [infoName, setInfoName] = useState(schoolInfo.name);
  const [infoCnpj, setInfoCnpj] = useState(schoolInfo.cnpj);
  const [infoRazao, setInfoRazao] = useState(schoolInfo.razaoSocial);
  const [infoPhone, setInfoPhone] = useState(schoolInfo.phone);
  const [infoEmail, setInfoEmail] = useState(schoolInfo.email);
  const [infoAddress, setInfoAddress] = useState(schoolInfo.address);
  const [infoDirector, setInfoDirector] = useState(schoolInfo.directorName);
  const [infoCoord, setInfoCoord] = useState(schoolInfo.pedagogicalCoordinator);
  const [infoLogoUrl, setInfoLogoUrl] = useState(schoolInfo.logoUrl || '');
  const [logoUploading, setLogoUploading] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleUploadSchoolLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    try {
      const res = await saveMediaOfflineFirst(file, 'imagens', {
        customName: `logo_instituicao_${file.name}`,
        patchTarget: {
          collection: 'schoolInfo',
          recordId: 'schoolInfo',
          field: 'logoUrl',
        },
      });
      setInfoLogoUrl(res.url);
      onUpdateSchoolInfo({ logoUrl: res.url });
      toast.success(
        res.uploadedToDrive
          ? 'Logotipo salvo no Google Drive (/Imagens)!'
          : 'Logotipo salvo na pasta offline e agendado para sincronização no Drive!'
      );
    } catch {
      toast.error('Erro ao carregar o logotipo da escola.');
    } finally {
      setLogoUploading(false);
    }
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    onAddCourse({
      name: courseName,
      level: courseLevel,
      monthlyFee,
      workloadHours: workload,
      durationMonths: duration,
      description: courseDesc,
    });
    setCourseName('');
    setCourseDesc('');
    setShowCourseModal(false);
  };

  const handleUpdateCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;
    onUpdateCourse(editingCourse.id, {
      name: editingCourse.name,
      level: editingCourse.level,
      monthlyFee: editingCourse.monthlyFee,
      workloadHours: editingCourse.workloadHours,
      durationMonths: editingCourse.durationMonths,
      description: editingCourse.description,
    });
    setEditingCourse(null);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    onAddRoom({
      name: roomName,
      capacity: roomCapacity,
      equipment: roomEquipment,
    });
    setRoomName('');
    setRoomEquipment('');
    setShowRoomModal(false);
  };

  const handleUpdateRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    onUpdateRoom(editingRoom.id, {
      name: editingRoom.name,
      capacity: editingRoom.capacity,
      equipment: editingRoom.equipment,
    });
    setEditingRoom(null);
  };

  const handleSaveSchoolInfo = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSchoolInfo({
      name: infoName,
      cnpj: infoCnpj,
      razaoSocial: infoRazao,
      phone: infoPhone,
      email: infoEmail,
      address: infoAddress,
      directorName: infoDirector,
      pedagogicalCoordinator: infoCoord,
      logoUrl: infoLogoUrl || undefined,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="w-full space-y-6">
      {/* 1. School Info Form */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Building className="w-5 h-5 text-indigo-600" />
              Dados Cadastrais da Instituição
            </h2>
            <p className="text-xs text-slate-500">
              Informações impressas em contratos, declarações e carnês de mensalidade.
            </p>
          </div>
          {savedSuccess && (
            <span className="text-xs text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full font-semibold border border-emerald-200 flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> Salvo com sucesso!
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSchoolInfo} className="space-y-4 text-xs">
          {/* Logotipo da Escola (Drive /Imagens + Offline) */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
              {infoLogoUrl ? (
                <ResolvedImage src={infoLogoUrl} alt="Logo da Escola" className="w-full h-full object-contain p-1" />
              ) : (
                <ImageIcon className="w-7 h-7 text-slate-300" />
              )}
            </div>
            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <span className="font-bold text-slate-900 block">Logotipo da Instituição</span>
              <p className="text-[11px] text-slate-500">
                Salvo automaticamente na pasta offline (/imagens) e enviado ao Google Drive quando conectado.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                <label className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1.5 transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{logoUploading ? 'Processando...' : 'Enviar Logotipo'}</span>
                  <input type="file" accept="image/*" onChange={handleUploadSchoolLogo} className="hidden" />
                </label>
                {infoLogoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setInfoLogoUrl('');
                      onUpdateSchoolInfo({ logoUrl: undefined });
                    }}
                    className="px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 rounded-lg font-semibold transition"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nome Fantasia da Escola</label>
              <input
                type="text"
                value={infoName}
                onChange={(e) => setInfoName(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Razão Social</label>
              <input
                type="text"
                value={infoRazao}
                onChange={(e) => setInfoRazao(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">CNPJ</label>
              <input
                type="text"
                value={infoCnpj}
                onChange={(e) => setInfoCnpj(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Telefone Principal</label>
              <input
                type="text"
                value={infoPhone}
                onChange={(e) => setInfoPhone(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">E-mail Institucional</label>
              <input
                type="email"
                value={infoEmail}
                onChange={(e) => setInfoEmail(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Endereço Completo</label>
            <input
              type="text"
              value={infoAddress}
              onChange={(e) => setInfoAddress(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Diretor(a) Responsável</label>
              <input
                type="text"
                value={infoDirector}
                onChange={(e) => setInfoDirector(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Coordenação Pedagógica</label>
              <input
                type="text"
                value={infoCoord}
                onChange={(e) => setInfoCoord(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-1.5 shadow-sm transition"
            >
              <Save className="w-4 h-4" />
              <span>Salvar Dados da Escola</span>
            </button>
          </div>
        </form>
      </div>

      {/* 2. Cursos e Mensalidades */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600" />
              Cursos Oferecidos & Mensalidades
            </h2>
            <p className="text-xs text-slate-500">
              Grade curricular com precificação padrão e carga horária certificada.
            </p>
          </div>

          <button
            onClick={() => setShowCourseModal(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Adicionar Curso</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {courses.map((course) => (
            <div
              key={course.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-indigo-200 transition-all flex flex-col justify-between space-y-3 group"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-sm text-slate-900">{course.name}</h3>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      onClick={() => setEditingCourse({ ...course })}
                      className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-indigo-50 transition"
                      title="Editar Curso"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setConfirmState({
                          open: true,
                          title: 'Excluir curso',
                          message: `Deseja excluir o curso "${course.name}"?`,
                          onConfirm: () => {
                            onDeleteCourse(course.id);
                            setConfirmState((prev) => ({ ...prev, open: false }));
                          },
                        });
                      }}
                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"
                      title="Excluir Curso"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                  {course.level}
                </span>
                <p className="text-slate-600 mt-2 text-[11px] leading-relaxed line-clamp-2">
                  {course.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block">Mensalidade</span>
                  <span className="font-bold text-indigo-900 text-sm">
                    R$ {course.monthlyFee.toFixed(2)}/mês
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">Carga & Duração</span>
                  <span className="text-slate-700 font-semibold text-[11px]">
                    {course.workloadHours}h • {course.durationMonths} meses
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Salas de Aula */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-indigo-600" />
              Salas de Aula e Espaços Físicos
            </h2>
            <p className="text-xs text-slate-500">
              Controle de capacidade de alunos e recursos multimídia por ambiente.
            </p>
          </div>

          <button
            onClick={() => setShowRoomModal(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Adicionar Sala</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {rooms.map((room) => (
            <div
              key={room.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-indigo-200 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <h4 className="font-bold text-slate-900">{room.name}</h4>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      onClick={() => setEditingRoom({ ...room })}
                      className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-indigo-50 transition"
                      title="Editar Sala"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setConfirmState({
                          open: true,
                          title: 'Excluir sala',
                          message: `Deseja excluir a sala "${room.name}"?`,
                          onConfirm: () => {
                            onDeleteRoom(room.id);
                            setConfirmState((prev) => ({ ...prev, open: false }));
                          },
                        });
                      }}
                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"
                      title="Excluir Sala"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-indigo-600 font-semibold text-[11px]">
                  Capacidade: {room.capacity} alunos
                </p>
                <p className="text-slate-500 mt-2 text-[11px]">
                  <strong>Recursos:</strong> {room.equipment}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Course Modal */}
      {showCourseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Novo Curso na Grade</h3>
              <button onClick={() => setShowCourseModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateCourse} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome do Curso *</label>
                <input
                  type="text"
                  placeholder="Ex: Alemão Básico A1"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nível</label>
                  <input
                    type="text"
                    value={courseLevel}
                    onChange={(e) => setCourseLevel(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mensalidade (R$)</label>
                  <input
                    type="number"
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Carga Horária (h)</label>
                  <input
                    type="number"
                    value={workload}
                    onChange={(e) => setWorkload(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Duração (Meses)</label>
                  <input
                    type="number"
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={courseDesc}
                  onChange={(e) => setCourseDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCourseModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Salvar Curso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Course Modal */}
      {editingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-indigo-900 text-white flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <Pencil className="w-4 h-4 text-indigo-300" />
                <h3 className="font-bold text-sm">Editar Curso</h3>
              </div>
              <button onClick={() => setEditingCourse(null)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateCourseSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome do Curso *</label>
                <input
                  type="text"
                  value={editingCourse.name}
                  onChange={(e) => setEditingCourse({ ...editingCourse, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Nível</label>
                  <input
                    type="text"
                    value={editingCourse.level}
                    onChange={(e) => setEditingCourse({ ...editingCourse, level: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mensalidade (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingCourse.monthlyFee}
                    onChange={(e) => setEditingCourse({ ...editingCourse, monthlyFee: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Carga Horária (h)</label>
                  <input
                    type="number"
                    value={editingCourse.workloadHours}
                    onChange={(e) => setEditingCourse({ ...editingCourse, workloadHours: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Duração (Meses)</label>
                  <input
                    type="number"
                    value={editingCourse.durationMonths}
                    onChange={(e) => setEditingCourse({ ...editingCourse, durationMonths: Number(e.target.value) })}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Descrição</label>
                <textarea
                  rows={3}
                  value={editingCourse.description}
                  onChange={(e) => setEditingCourse({ ...editingCourse, description: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingCourse(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs transition"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Room Modal */}
      {showRoomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Adicionar Sala de Aula</h3>
              <button onClick={() => setShowRoomModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateRoom} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome do Espaço / Sala *</label>
                <input
                  type="text"
                  placeholder="Ex: Sala 04 - Auditório"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Capacidade de Alunos *</label>
                <input
                  type="number"
                  value={roomCapacity}
                  onChange={(e) => setRoomCapacity(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Equipamentos Instalados</label>
                <input
                  type="text"
                  placeholder="Ex: Projetor, Ar condicionado, 15 cadeiras estofadas"
                  value={roomEquipment}
                  onChange={(e) => setRoomEquipment(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowRoomModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Salvar Sala
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Room Modal */}
      {editingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-indigo-900 text-white flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <Pencil className="w-4 h-4 text-indigo-300" />
                <h3 className="font-bold text-sm">Editar Sala de Aula</h3>
              </div>
              <button onClick={() => setEditingRoom(null)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateRoomSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome do Espaço / Sala *</label>
                <input
                  type="text"
                  value={editingRoom.name}
                  onChange={(e) => setEditingRoom({ ...editingRoom, name: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Capacidade de Alunos *</label>
                <input
                  type="number"
                  value={editingRoom.capacity}
                  onChange={(e) => setEditingRoom({ ...editingRoom, capacity: Number(e.target.value) })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Equipamentos Instalados</label>
                <input
                  type="text"
                  value={editingRoom.equipment}
                  onChange={(e) => setEditingRoom({ ...editingRoom, equipment: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingRoom(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs transition"
                >
                  Salvar Alterações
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
        confirmLabel="Excluir"
        variant="danger"
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
