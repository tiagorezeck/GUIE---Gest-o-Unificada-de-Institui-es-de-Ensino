import React, { useState } from 'react';
import { Course, CoursePackage, CoursePackageItem, CourseStudyMode, PackageDurationMode, Room, SchoolInfo } from '../../../types';
import {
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
  Hash,
  Layers,
  Plus,
  Check,
  Package,
  Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { resolvePackageSummary, roundCurrency } from '../../../utils/pricingHelpers';
import { saveMediaOfflineFirst } from '../../../services/offlineStorage';
import { formatSequentialNumber } from '../../../services/store';
import { ResolvedImage } from '../../shared/ResolvedImage';
import { ConfirmDialog } from '../../shared/ConfirmDialog';
import {
  maskCNPJ,
  maskPhone,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../../utils/masks';

interface Props {
  courses: Course[];
  coursePackages?: CoursePackage[];
  rooms: Room[];
  schoolInfo: SchoolInfo;
  onAddCourse: (course: Omit<Course, 'id'>) => void;
  onUpdateCourse: (id: string, updates: Partial<Course>) => void;
  onDeleteCourse: (id: string) => void;
  onAddCoursePackage?: (pkg: Omit<CoursePackage, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateCoursePackage?: (id: string, updates: Partial<CoursePackage>) => void;
  onDeleteCoursePackage?: (id: string) => void;
  onAddRoom: (room: Omit<Room, 'id'>) => void;
  onUpdateRoom: (id: string, updates: Partial<Room>) => void;
  onDeleteRoom: (id: string) => void;
  onUpdateSchoolInfo: (info: Partial<SchoolInfo>) => void;
}

export const SchoolSettingsTab: React.FC<Props> = ({
  courses,
  coursePackages = [],
  rooms,
  schoolInfo,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onAddCoursePackage,
  onUpdateCoursePackage,
  onDeleteCoursePackage,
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
  const [courseModules, setCourseModules] = useState<string[]>([]);
  const [newCourseModuleDraft, setNewCourseModuleDraft] = useState('');
  const [courseRooms, setCourseRooms] = useState<string[]>([]);

  // Edit Course modal state
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [editCourseModuleDraft, setEditCourseModuleDraft] = useState('');

  // Course Package modal state (Criar / Editar Pacote)
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgDescription, setPkgDescription] = useState('');
  const [pkgItems, setPkgItems] = useState<CoursePackageItem[]>([]);
  const [pkgSelectedCourseId, setPkgSelectedCourseId] = useState('');
  const [pkgDeliveryMode, setPkgDeliveryMode] = useState<CourseStudyMode>('simultaneo');
  const [pkgDurationMode, setPkgDurationMode] = useState<PackageDurationMode>('custom');
  const [pkgCustomDurationMonths, setPkgCustomDurationMonths] = useState<number>(24);
  const [pkgMonthlyFee, setPkgMonthlyFee] = useState<number>(159.9);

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

  // Sequência de matrículas e contratos
  const [enrSeqPrefix, setEnrSeqPrefix] = useState(schoolInfo.enrollmentSeqPrefix ?? '');
  const [enrSeqNext, setEnrSeqNext] = useState<number>(schoolInfo.enrollmentSeqNext ?? 1);
  const [enrSeqPadding, setEnrSeqPadding] = useState<number>(schoolInfo.enrollmentSeqPadding ?? 4);
  const [ctrSeqPrefix, setCtrSeqPrefix] = useState(
    schoolInfo.contractSeqPrefix ?? `CTR-${new Date().getFullYear()}-`
  );
  const [ctrSeqNext, setCtrSeqNext] = useState<number>(schoolInfo.contractSeqNext ?? 1);
  const [ctrSeqPadding, setCtrSeqPadding] = useState<number>(schoolInfo.contractSeqPadding ?? 4);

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

  const handleAddModuleToNewCourse = () => {
    const raw = newCourseModuleDraft.trim();
    if (!raw) return;
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    setCourseModules((prev) => {
      const next = [...prev];
      parts.forEach((p) => {
        if (!next.some((m) => m.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      });
      return next;
    });
    setNewCourseModuleDraft('');
  };

  const handleAddModuleToEditingCourse = () => {
    if (!editingCourse) return;
    const raw = editCourseModuleDraft.trim();
    if (!raw) return;
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const current = Array.isArray(editingCourse.modules) ? [...editingCourse.modules] : [];
    parts.forEach((p) => {
      if (!current.some((m) => m.toLowerCase() === p.toLowerCase())) {
        current.push(p);
      }
    });
    setEditingCourse({ ...editingCourse, modules: current });
    setEditCourseModuleDraft('');
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    const finalModules = [...courseModules];
    if (newCourseModuleDraft.trim()) {
      newCourseModuleDraft
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .forEach((p) => {
          if (!finalModules.some((m) => m.toLowerCase() === p.toLowerCase())) {
            finalModules.push(p);
          }
        });
    }
    onAddCourse({
      name: courseName,
      level: courseLevel,
      monthlyFee,
      workloadHours: workload,
      durationMonths: duration,
      description: courseDesc,
      modules: finalModules,
      rooms: courseRooms,
    });
    setCourseName('');
    setCourseDesc('');
    setCourseModules([]);
    setNewCourseModuleDraft('');
    setCourseRooms([]);
    setShowCourseModal(false);
    toast.success('Curso cadastrado com sucesso!');
  };

  const handleToggleNewCourseRoom = (rName: string) => {
    setCourseRooms((prev) =>
      prev.includes(rName) ? prev.filter((item) => item !== rName) : [...prev, rName]
    );
  };

  const handleToggleEditCourseRoom = (rName: string) => {
    if (!editingCourse) return;
    const current = Array.isArray(editingCourse.rooms) ? editingCourse.rooms : [];
    const next = current.includes(rName)
      ? current.filter((item) => item !== rName)
      : [...current, rName];
    setEditingCourse({ ...editingCourse, rooms: next });
  };

  const handleUpdateCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;
    const finalModules = Array.isArray(editingCourse.modules) ? [...editingCourse.modules] : [];
    if (editCourseModuleDraft.trim()) {
      editCourseModuleDraft
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .forEach((p) => {
          if (!finalModules.some((m) => m.toLowerCase() === p.toLowerCase())) {
            finalModules.push(p);
          }
        });
    }
    onUpdateCourse(editingCourse.id, {
      name: editingCourse.name,
      level: editingCourse.level,
      monthlyFee: editingCourse.monthlyFee,
      workloadHours: editingCourse.workloadHours,
      durationMonths: editingCourse.durationMonths,
      description: editingCourse.description,
      modules: finalModules,
      rooms: Array.isArray(editingCourse.rooms) ? editingCourse.rooms : [],
    });
    setEditingCourse(null);
    setEditCourseModuleDraft('');
    toast.success('Curso atualizado com sucesso!');
  };

  const openCreatePackageModal = () => {
    setEditingPackageId(null);
    setPkgName('');
    setPkgDescription('');
    setPkgItems([]);
    setPkgSelectedCourseId(courses[0]?.id || '');
    setPkgDeliveryMode('simultaneo');
    setPkgDurationMode('custom');
    setPkgCustomDurationMonths(24);
    setPkgMonthlyFee(courses[0]?.monthlyFee ? roundCurrency(courses[0].monthlyFee) : 159.9);
    setShowPackageModal(true);
  };

  const openEditPackageModal = (pkg: CoursePackage) => {
    setEditingPackageId(pkg.id);
    setPkgName(pkg.name);
    setPkgDescription(pkg.description || '');
    setPkgItems([...(pkg.items || [])]);
    setPkgSelectedCourseId(courses[0]?.id || '');
    setPkgDeliveryMode(pkg.deliveryMode || 'simultaneo');
    setPkgDurationMode(pkg.durationMode || 'sum');
    setPkgCustomDurationMonths(pkg.customDurationMonths || 24);
    setPkgMonthlyFee(Number(pkg.monthlyFee || 0));
    setShowPackageModal(true);
  };

  const handleAddCourseToPackageDraft = () => {
    const target = courses.find((c) => c.id === pkgSelectedCourseId);
    if (!target) {
      toast.warning('Selecione um curso cadastrado para incluir no pacote.');
      return;
    }
    if (pkgItems.some((it) => it.courseId === target.id)) {
      toast.info(`O curso "${target.name}" já faz parte deste pacote.`);
      return;
    }
    const nextItems: CoursePackageItem[] = [
      ...pkgItems,
      {
        courseId: target.id,
        courseName: target.name,
        durationMonths: Math.max(1, Number(target.durationMonths || 12)),
        monthlyFee: Math.max(0, Number(target.monthlyFee || 0)),
      },
    ];
    setPkgItems(nextItems);
    if (!editingPackageId && nextItems.length === 1 && target.monthlyFee > 0) {
      setPkgMonthlyFee(roundCurrency(target.monthlyFee));
    }
  };

  const handleSavePackageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = pkgName.trim();
    if (!cleanName) {
      toast.warning('Informe o nome do pacote (ex: Aluno Nota 10).');
      return;
    }
    if (pkgItems.length === 0) {
      toast.warning('Adicione pelo menos 1 curso ao pacote.');
      return;
    }
    const payload: Omit<CoursePackage, 'id' | 'createdAt' | 'updatedAt'> = {
      name: cleanName,
      description: pkgDescription.trim() || undefined,
      items: pkgItems,
      deliveryMode: pkgDeliveryMode,
      durationMode: pkgDurationMode,
      customDurationMonths:
        pkgDurationMode === 'custom'
          ? Math.max(1, Math.min(72, Math.round(Number(pkgCustomDurationMonths || 12))))
          : undefined,
      monthlyFee: Math.max(0, roundCurrency(Number(pkgMonthlyFee || 0))),
      active: true,
    };
    if (editingPackageId) {
      onUpdateCoursePackage?.(editingPackageId, payload);
      toast.success(`Pacote "${cleanName}" atualizado com sucesso!`);
    } else {
      onAddCoursePackage?.(payload);
      toast.success(`Pacote "${cleanName}" criado com sucesso!`);
    }
    setShowPackageModal(false);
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
      enrollmentSeqPrefix: enrSeqPrefix,
      enrollmentSeqNext: Math.max(1, Number(enrSeqNext) || 1),
      enrollmentSeqPadding: Math.max(1, Math.min(10, Number(enrSeqPadding) || 4)),
      contractSeqPrefix: ctrSeqPrefix,
      contractSeqNext: Math.max(1, Number(ctrSeqNext) || 1),
      contractSeqPadding: Math.max(1, Math.min(10, Number(ctrSeqPadding) || 4)),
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
                placeholder={STANDARD_PLACEHOLDERS.cnpj}
                value={infoCnpj}
                onChange={(e) => setInfoCnpj(maskCNPJ(e.target.value))}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contato Principal</label>
              <input
                type="tel"
                placeholder={STANDARD_PLACEHOLDERS.phone}
                value={infoPhone}
                onChange={(e) => setInfoPhone(maskPhone(e.target.value))}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">E-mail Institucional</label>
              <input
                type="email"
                placeholder={STANDARD_PLACEHOLDERS.email}
                value={infoEmail}
                onChange={(e) => setInfoEmail(normalizeEmail(e.target.value))}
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

          {/* Numeração Padrão de Matrículas e Contratos */}
          <div className="p-4 bg-indigo-50/50 border border-indigo-200/80 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
                  <Hash className="w-4 h-4 text-indigo-600" />
                  Sequência Numérica de Matrículas e Contratos
                </h3>
                <p className="text-[11px] text-slate-500">
                  Define o próximo número automático usado ao cadastrar alunos novos (sem contrato já assinado manualmente).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 bg-white rounded-xl border border-indigo-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-indigo-950">Numeração de Matrículas</span>
                  <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                    Próx.: {formatSequentialNumber(enrSeqPrefix, enrSeqNext, enrSeqPadding)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Prefixo</label>
                    <input
                      type="text"
                      placeholder="Ex: MAT-"
                      value={enrSeqPrefix}
                      onChange={(e) => setEnrSeqPrefix(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Próximo Nº</label>
                    <input
                      type="number"
                      min={1}
                      value={enrSeqNext}
                      onChange={(e) => setEnrSeqNext(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Dígitos</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={enrSeqPadding}
                      onChange={(e) => setEnrSeqPadding(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Numeração de Contratos</span>
                  <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                    Próx.: {formatSequentialNumber(ctrSeqPrefix, ctrSeqNext, ctrSeqPadding)}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Prefixo</label>
                    <input
                      type="text"
                      placeholder="Ex: CTR-2026-"
                      value={ctrSeqPrefix}
                      onChange={(e) => setCtrSeqPrefix(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Próximo Nº</label>
                    <input
                      type="number"
                      min={1}
                      value={ctrSeqNext}
                      onChange={(e) => setCtrSeqNext(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Dígitos</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={ctrSeqPadding}
                      onChange={(e) => setCtrSeqPadding(Number(e.target.value))}
                      className="w-full border border-slate-300 rounded-lg p-2 font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>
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
                      onClick={() => {
                        setEditCourseModuleDraft('');
                        setEditingCourse({
                          ...course,
                          modules: [...(course.modules || [])],
                          rooms: [...(course.rooms || [])],
                        });
                      }}
                      className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-indigo-50 transition"
                      title="Editar Curso, Salas e Módulos"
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
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="inline-block px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                    {course.level}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 text-[10px] font-semibold">
                    <Layers className="w-3 h-3 text-indigo-600" />
                    {(course.modules || []).length}{' '}
                    {(course.modules || []).length === 1 ? 'módulo' : 'módulos'}
                  </span>
                  {(course.rooms || []).length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100/80 text-emerald-800 text-[10px] font-semibold">
                      <MapPin className="w-3 h-3 text-emerald-600" />
                      {(course.rooms || []).join(' + ')}
                    </span>
                  )}
                </div>
                <p className="text-slate-600 mt-2 text-[11px] leading-relaxed line-clamp-2">
                  {course.description}
                </p>
                {(course.modules || []).length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {(course.modules || []).slice(0, 5).map((mod, idx) => (
                      <span
                        key={`${course.id}-mod-${idx}`}
                        className="px-2 py-0.5 bg-white border border-indigo-200/80 text-indigo-900 rounded-md text-[10px] font-medium"
                      >
                        {mod}
                      </span>
                    ))}
                    {(course.modules || []).length > 5 && (
                      <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[10px] font-bold">
                        +{(course.modules || []).length - 5}
                      </span>
                    )}
                  </div>
                )}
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

        {/* Subseção: Pacotes de Cursos & Combos */}
        <div className="mt-8 pt-6 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-600" />
                Pacotes de Cursos &amp; Combos Promocionais
              </h3>
              <p className="text-xs text-slate-500">
                Junte vários cursos com um nome comercial (ex: &quot;Aluno Nota 10&quot;), defina a soma dos meses ou a duração fechada do projeto (ex: 24 meses) e aplique direto no contrato.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreatePackageModal}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition shadow-xs shrink-0"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Criar Pacote</span>
            </button>
          </div>

          {coursePackages.length === 0 ? (
            <div className="p-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500">
              Nenhum pacote cadastrado ainda. Clique em <strong>Criar Pacote</strong> para combinar cursos (ex: Informática + ADM com vigência de 24 meses).
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {coursePackages.map((pkg) => {
                const summary = resolvePackageSummary(pkg, courses);
                const savingsPerMonth =
                  summary.regularMonthlySum > summary.effectiveMonthlyFee
                    ? roundCurrency(summary.regularMonthlySum - summary.effectiveMonthlyFee)
                    : 0;
                return (
                  <div
                    key={pkg.id}
                    className="p-4 rounded-xl border border-emerald-200/80 bg-emerald-50/30 hover:bg-white hover:border-emerald-300 transition-all flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wide mb-1">
                            <Package className="w-3 h-3" />
                            Pacote {pkg.deliveryMode === 'sequencial' ? '• Sequencial' : '• Simultâneo'}
                          </span>
                          <h4 className="font-bold text-sm text-slate-900">{pkg.name}</h4>
                        </div>
                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditPackageModal(pkg)}
                            className="text-slate-400 hover:text-indigo-600 p-1.5 rounded-lg hover:bg-indigo-50 transition"
                            title="Editar Pacote"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmState({
                                open: true,
                                title: 'Excluir pacote',
                                message: `Deseja excluir o pacote "${pkg.name}"?`,
                                onConfirm: () => {
                                  onDeleteCoursePackage?.(pkg.id);
                                  setConfirmState((prev) => ({ ...prev, open: false }));
                                  toast.success(`Pacote "${pkg.name}" excluído.`);
                                },
                              });
                            }}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"
                            title="Excluir Pacote"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {pkg.description && (
                        <p className="text-slate-600 mt-1 text-[11px] leading-relaxed line-clamp-2">
                          {pkg.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {pkg.items.map((item) => (
                          <span
                            key={`${pkg.id}-${item.courseId}`}
                            className="px-2 py-0.5 bg-white border border-emerald-200 text-slate-800 rounded-md text-[10px] font-semibold"
                          >
                            {item.courseName} ({item.durationMonths}m)
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-emerald-200/70 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Parcela do Pacote</span>
                        <span className="font-extrabold text-emerald-900 text-sm">
                          R$ {summary.effectiveMonthlyFee.toFixed(2)}/mês
                        </span>
                        {savingsPerMonth > 0 && (
                          <span className="block text-[10px] text-emerald-700 font-semibold">
                            Economia de R$ {savingsPerMonth.toFixed(2)}/mês vs avulso
                          </span>
                        )}
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">
                          {pkg.durationMode === 'custom' ? 'Tempo do Projeto' : 'Soma dos Cursos'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-800 font-bold text-[11px]">
                          <Clock className="w-3 h-3 text-emerald-600" />
                          {summary.effectiveMonths} meses
                        </span>
                        {pkg.durationMode === 'custom' && summary.totalCourseMonths !== summary.effectiveMonths && (
                          <span className="block text-[10px] text-slate-400">
                            (Soma original: {summary.totalCourseMonths}m)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 my-8">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Novo Curso na Grade</h3>
              <button
                type="button"
                onClick={() => setShowCourseModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateCourse} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nome do Curso *</label>
                <input
                  type="text"
                  placeholder="Ex: Informática Completa"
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

              {/* Módulos do Curso */}
              <div className="p-3 bg-indigo-50/60 border border-indigo-200/80 rounded-xl space-y-2.5">
                <label className="flex items-center gap-1.5 font-bold text-indigo-950">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Módulos do Curso</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ex: Windows, Word, Excel, Corel Draw..."
                    value={newCourseModuleDraft}
                    onChange={(e) => setNewCourseModuleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddModuleToNewCourse();
                      }
                    }}
                    className="flex-1 border border-indigo-200 bg-white rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddModuleToNewCourse}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1 shrink-0 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar</span>
                  </button>
                </div>
                {courseModules.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {courseModules.map((mod, idx) => (
                      <span
                        key={`new-mod-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-indigo-200 text-indigo-900 rounded-lg text-[11px] font-semibold"
                      >
                        <span>{mod}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setCourseModules((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-600 transition"
                          title="Remover módulo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Adicione os módulos deste curso (você também pode separar por vírgula ou cadastrar depois).
                  </p>
                )}
              </div>

              {/* Salas vinculadas ao Curso (permite mais de uma) */}
              <div className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-bold text-emerald-950">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Salas Utilizadas pelo Curso (selecione uma ou mais)</span>
                  </label>
                  <span className="text-[10px] font-semibold text-emerald-700">
                    {courseRooms.length} selecionada(s)
                  </span>
                </div>
                {rooms.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {rooms.map((r) => {
                      const active = courseRooms.includes(r.name);
                      return (
                        <button
                          key={`new-course-room-${r.id}`}
                          type="button"
                          onClick={() => handleToggleNewCourseRoom(r.name)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{r.name}</span>
                          <span className={`text-[10px] ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                            ({r.capacity} lug.)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Nenhuma sala cadastrada ainda em Salas de Aula.
                  </p>
                )}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 my-8">
            <div className="p-4 bg-indigo-900 text-white flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <Pencil className="w-4 h-4 text-indigo-300" />
                <h3 className="font-bold text-sm">Editar Curso e Módulos</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCourse(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateCourseSubmit} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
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

              {/* Módulos do Curso */}
              <div className="p-3 bg-indigo-50/60 border border-indigo-200/80 rounded-xl space-y-2.5">
                <label className="flex items-center gap-1.5 font-bold text-indigo-950">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Módulos Cadastrados no Curso ({(editingCourse.modules || []).length})</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Novo módulo (ex: Corel Draw)..."
                    value={editCourseModuleDraft}
                    onChange={(e) => setEditCourseModuleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddModuleToEditingCourse();
                      }
                    }}
                    className="flex-1 border border-indigo-200 bg-white rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddModuleToEditingCourse}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1 shrink-0 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar</span>
                  </button>
                </div>
                {(editingCourse.modules || []).length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(editingCourse.modules || []).map((mod, idx) => (
                      <span
                        key={`edit-mod-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-indigo-200 text-indigo-900 rounded-lg text-[11px] font-semibold"
                      >
                        <span>{mod}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingCourse({
                              ...editingCourse,
                              modules: (editingCourse.modules || []).filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600 transition"
                          title="Remover módulo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Nenhum módulo cadastrado ainda para este curso.
                  </p>
                )}
              </div>

              {/* Salas vinculadas ao Curso (permite mais de uma) */}
              <div className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-bold text-emerald-950">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Salas Utilizadas pelo Curso (selecione uma ou mais)</span>
                  </label>
                  <span className="text-[10px] font-semibold text-emerald-700">
                    {(editingCourse.rooms || []).length} selecionada(s)
                  </span>
                </div>
                {rooms.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {rooms.map((r) => {
                      const active = (editingCourse.rooms || []).includes(r.name);
                      return (
                        <button
                          key={`edit-course-room-${r.id}`}
                          type="button"
                          onClick={() => handleToggleEditCourseRoom(r.name)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{r.name}</span>
                          <span className={`text-[10px] ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                            ({r.capacity} lug.)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Nenhuma sala cadastrada ainda em Salas de Aula.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Descrição</label>
                <textarea
                  rows={2}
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
      {/* Create / Edit Course Package Modal */}
      {showPackageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95 my-8">
            <div className="p-4 bg-emerald-900 text-white flex justify-between items-center">
              <div className="flex items-center space-x-2">
                <Package className="w-4 h-4 text-emerald-300" />
                <h3 className="font-bold text-sm">
                  {editingPackageId ? 'Editar Pacote de Cursos' : 'Novo Pacote / Combo de Cursos'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPackageModal(false)}
                className="text-emerald-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePackageSubmit} className="p-6 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nome do Pacote *
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Aluno Nota 10"
                    value={pkgName}
                    onChange={(e) => setPkgName(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Regime dos Cursos
                  </label>
                  <select
                    value={pkgDeliveryMode}
                    onChange={(e) => setPkgDeliveryMode(e.target.value as CourseStudyMode)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-emerald-500 bg-white font-semibold"
                  >
                    <option value="simultaneo">Simultâneo (Faz ao mesmo tempo)</option>
                    <option value="sequencial">Sequencial (Um após o outro)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Descrição / Campanha Comercial
                </label>
                <input
                  type="text"
                  placeholder="Ex: Combo Informática + ADM com duração fechada de 2 anos"
                  value={pkgDescription}
                  onChange={(e) => setPkgDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Seleção dos cursos do pacote */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <label className="block font-bold text-slate-800">
                  Cursos Incluídos no Pacote ({pkgItems.length})
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={pkgSelectedCourseId}
                    onChange={(e) => setPkgSelectedCourseId(e.target.value)}
                    className="flex-1 border border-slate-300 bg-white rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="">Selecione um curso...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.durationMonths} meses • R$ {c.monthlyFee.toFixed(2)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddCourseToPackageDraft}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center justify-center gap-1 shrink-0 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Incluir Curso</span>
                  </button>
                </div>

                {pkgItems.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {pkgItems.map((it) => (
                      <div
                        key={it.courseId}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{it.courseName}</span>
                          <span className="text-[11px] text-slate-500 ml-2">
                            {it.durationMonths} meses • R$ {Number(it.monthlyFee || 0).toFixed(2)}/mês
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPkgItems((prev) => prev.filter((x) => x.courseId !== it.courseId))
                          }
                          className="text-slate-400 hover:text-rose-600 p-1 rounded"
                          title="Remover curso do pacote"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Adicione os cursos que formam este pacote (ex: Informática 12m + ADM 14m).
                  </p>
                )}
              </div>

              {/* Tempo do Projeto: Somar ou Definir tempo */}
              <div className="p-3.5 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2.5">
                <label className="block font-bold text-indigo-950">
                  Duração do Projeto no Contrato
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPkgDurationMode('sum')}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      pkgDurationMode === 'sum'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-300'
                    }`}
                  >
                    <div className="font-bold">Somar meses dos cursos</div>
                    <div className={`text-[10px] ${pkgDurationMode === 'sum' ? 'text-indigo-100' : 'text-slate-500'}`}>
                      Total automático:{' '}
                      {Math.max(
                        1,
                        pkgItems.reduce((acc, i) => acc + (i.durationMonths || 0), 0)
                      )}{' '}
                      meses
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPkgDurationMode('custom')}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      pkgDurationMode === 'custom'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-indigo-300'
                    }`}
                  >
                    <div className="font-bold">Definir tempo do projeto</div>
                    <div className={`text-[10px] ${pkgDurationMode === 'custom' ? 'text-indigo-100' : 'text-slate-500'}`}>
                      Ex: 24 meses (2 anos) para o combo
                    </div>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {pkgDurationMode === 'custom' && (
                    <div>
                      <label className="block font-semibold text-indigo-950 mb-1">
                        Duração Definida (Meses) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={72}
                        value={pkgCustomDurationMonths}
                        onChange={(e) => setPkgCustomDurationMonths(Number(e.target.value))}
                        className="w-full border border-indigo-300 bg-white rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                        required
                      />
                    </div>
                  )}
                  <div className={pkgDurationMode === 'sum' ? 'sm:col-span-2' : ''}>
                    <label className="block font-semibold text-indigo-950 mb-1">
                      Mensalidade do Pacote (R$) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={pkgMonthlyFee}
                      onChange={(e) => setPkgMonthlyFee(Number(e.target.value))}
                      className="w-full border border-indigo-300 bg-white rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                      required
                    />
                  </div>
                </div>
              </div>

              {pkgItems.length > 0 && (() => {
                const effMonths =
                  pkgDurationMode === 'custom'
                    ? Math.max(1, Math.round(Number(pkgCustomDurationMonths || 12)))
                    : Math.max(1, pkgItems.reduce((acc, i) => acc + (i.durationMonths || 0), 0));
                const totalContractVal = roundCurrency(effMonths * Number(pkgMonthlyFee || 0));
                return (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold block">{pkgName || 'Resumo do Pacote'}</span>
                      <span className="text-[11px] text-emerald-800">
                        {pkgItems.map((i) => i.courseName).join(' + ')} • {effMonths} meses
                      </span>
                    </div>
                    <div className="text-right font-mono">
                      <span className="font-extrabold text-sm block">
                        {effMonths}x R$ {Number(pkgMonthlyFee || 0).toFixed(2)}
                      </span>
                      <span className="text-[10px] text-emerald-700">
                        Total contrato: R$ {totalContractVal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPackageModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs transition"
                >
                  {editingPackageId ? 'Salvar Alterações' : 'Criar Pacote'}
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
