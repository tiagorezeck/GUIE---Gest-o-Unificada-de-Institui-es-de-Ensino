import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Megaphone,
  Plus,
  Trash2,
  X,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AnnouncementDisplayType,
  AnnouncementSlideTemplate,
  AnnouncementTargetGroup,
  SchoolAnnouncement,
} from '../../types';
import {
  ALL_ANNOUNCEMENT_TARGET_GROUPS,
  ANNOUNCEMENT_TARGET_GROUP_LABELS,
  clearPopupDismissedForAnnouncement,
  compressImageFileToDataUrl,
  formatShortBrDate,
  getAnnouncementCategoryMeta,
  getAnnouncementDisplayType,
  getAnnouncementTargetLabel,
  isAnnouncementExpired,
  isAnnouncementWithinSchedule,
  isPopupAnnouncement,
  looksLikeBillingMessage,
  parseAnnouncementTargetGroups,
  serializeAnnouncementTargets,
} from '../../utils/announcementHelpers';
import { AnnouncementsSlider } from '../portais/AnnouncementsSlider';
import { ImportantAnnouncementPopup } from '../portais/ImportantAnnouncementPopup';

interface AnnouncementsManagerTabProps {
  announcements: SchoolAnnouncement[];
  defaultAuthor?: string;
  onAddAnnouncement: (ann: Omit<SchoolAnnouncement, 'id' | 'date'>) => void;
  onUpdateAnnouncement: (id: string, patch: Partial<Omit<SchoolAnnouncement, 'id'>>) => void;
  onDeleteAnnouncement: (id: string) => void;
}

type CategoryType = NonNullable<SchoolAnnouncement['category']>;
type PriorityType = SchoolAnnouncement['priority'];
type PopupModeType = NonNullable<SchoolAnnouncement['popupMode']>;
type SlideTemplateOption = '' | AnnouncementSlideTemplate;

const EMPTY_FORM = {
  title: '',
  content: '',
  author: '',
  category: 'aviso' as CategoryType,
  displayType: 'slide' as AnnouncementDisplayType,
  slideTemplate: '' as SlideTemplateOption,
  targetAll: true,
  selectedTargets: [...ALL_ANNOUNCEMENT_TARGET_GROUPS] as AnnouncementTargetGroup[],
  priority: 'normal' as PriorityType,
  showAsPopup: false,
  popupMode: 'auto' as PopupModeType,
  reShowInSession: false,
  imageUrl: '',
  startsAt: '',
  eventDate: '',
  expiresAt: '',
  ctaLabel: '',
  ctaUrl: '',
  active: true,
};

export const AnnouncementsManagerTab: React.FC<AnnouncementsManagerTabProps> = ({
  announcements,
  defaultAuthor = 'Direção & Marketing',
  onAddAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
}) => {
  const [filterCategory, setFilterCategory] = useState<'todos' | CategoryType>('todos');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, author: defaultAuthor });
  const [isUploading, setIsUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewPopupAnn, setPreviewPopupAnn] = useState<SchoolAnnouncement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const list = [...(announcements || [])].sort((a, b) =>
      (b.date || '').localeCompare(a.date || '')
    );
    if (filterCategory === 'todos') return list;
    return list.filter((a) => (a.category || 'aviso') === filterCategory);
  }, [announcements, filterCategory]);

  const stats = useMemo(() => {
    const activeList = announcements.filter((a) => a.active !== false && isAnnouncementWithinSchedule(a));
    return {
      activeSlides: activeList.length,
      importantPopups: activeList.filter((a) => isPopupAnnouncement(a)).length,
      events: activeList.filter((a) => a.category === 'evento').length,
      ads: activeList.filter((a) => a.category === 'propaganda').length,
    };
  }, [announcements]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, author: defaultAuthor });
    setIsModalOpen(true);
  };

  const openEdit = (ann: SchoolAnnouncement) => {
    const resolvedDisplayType = getAnnouncementDisplayType(ann);
    const parsedTargets = parseAnnouncementTargetGroups(ann.target, ann.targets);
    const isAll = parsedTargets === 'todos';
    setEditingId(ann.id);
    setForm({
      title: ann.title || '',
      content: ann.content || '',
      author: ann.author || defaultAuthor,
      category: ann.category || 'aviso',
      displayType: resolvedDisplayType,
      slideTemplate: ann.slideTemplate || '',
      targetAll: isAll,
      selectedTargets: isAll ? [...ALL_ANNOUNCEMENT_TARGET_GROUPS] : parsedTargets,
      priority: ann.priority || 'normal',
      showAsPopup: resolvedDisplayType === 'popup',
      popupMode: ann.popupMode || 'auto',
      reShowInSession: Boolean(ann.reShowInSession),
      imageUrl: ann.imageUrl || '',
      startsAt: ann.startsAt || '',
      eventDate: ann.eventDate || '',
      expiresAt: ann.expiresAt || '',
      ctaLabel: ann.ctaLabel || '',
      ctaUrl: ann.ctaUrl || '',
      active: ann.active !== false,
    });
    setIsModalOpen(true);
  };

  const toggleAllTargets = () => {
    setForm((prev) => {
      if (prev.targetAll) {
        return { ...prev, targetAll: false, selectedTargets: ['pais'] };
      }
      return {
        ...prev,
        targetAll: true,
        selectedTargets: [...ALL_ANNOUNCEMENT_TARGET_GROUPS],
      };
    });
  };

  const toggleSingleTarget = (group: AnnouncementTargetGroup) => {
    setForm((prev) => {
      const base = prev.targetAll ? [...ALL_ANNOUNCEMENT_TARGET_GROUPS] : prev.selectedTargets;
      const exists = base.includes(group);
      const next = exists ? base.filter((g) => g !== group) : [...base, group];
      const isAll = next.length === ALL_ANNOUNCEMENT_TARGET_GROUPS.length;
      return {
        ...prev,
        targetAll: isAll,
        selectedTargets: next,
      };
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione um arquivo de imagem (PNG, JPG ou WebP).');
      return;
    }
    setIsUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1280, 0.78);
      setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      toast.success('Arte carregada e otimizada com sucesso!');
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível processar a imagem.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Informe um título para o slide/aviso.');
      return;
    }
    if (!form.content.trim() && form.popupMode !== 'arte') {
      toast.error('Informe a mensagem ou escolha o modo "Somente Arte".');
      return;
    }
    if (form.popupMode === 'arte' && !form.imageUrl.trim()) {
      toast.error('Envie uma arte ou informe a URL da imagem para o modo "Somente Arte".');
      return;
    }

    if (!form.targetAll && form.selectedTargets.length === 0) {
      toast.error('Marque pelo menos um público para enviar este aviso.');
      return;
    }

    const isPopupMode = form.displayType === 'popup';
    const serializedTarget = serializeAnnouncementTargets(
      form.targetAll ? 'todos' : form.selectedTargets
    );
    const payload: Omit<SchoolAnnouncement, 'id' | 'date'> = {
      title: form.title.trim(),
      content: form.content.trim(),
      author: form.author.trim() || defaultAuthor,
      category: form.category,
      displayType: form.displayType,
      slideTemplate: !isPopupMode ? form.slideTemplate || undefined : undefined,
      target: serializedTarget,
      targets: form.targetAll ? undefined : [...form.selectedTargets],
      priority: form.priority,
      showAsPopup: isPopupMode,
      popupMode: form.popupMode,
      reShowInSession: form.reShowInSession || undefined,
      imageUrl: form.imageUrl.trim() || undefined,
      startsAt: form.startsAt || undefined,
      eventDate: form.category === 'evento' && form.eventDate ? form.eventDate : undefined,
      expiresAt: form.expiresAt || undefined,
      ctaLabel: form.ctaLabel.trim() || undefined,
      ctaUrl: form.ctaUrl.trim() || undefined,
      active: form.active,
    };

    if (editingId) {
      onUpdateAnnouncement(editingId, payload);
      if (isPopupMode) {
        clearPopupDismissedForAnnouncement(editingId);
      }
      toast.success('Aviso/slide atualizado com sucesso!');
    } else {
      onAddAnnouncement(payload);
      toast.success(
        isPopupMode
          ? 'Popup publicado com sucesso!'
          : 'Slide publicado na apresentação dos portais!'
      );
    }

    setIsModalOpen(false);
  };

  const previewTargetStr = serializeAnnouncementTargets(
    form.targetAll ? 'todos' : form.selectedTargets
  );
  const includesStudents = form.targetAll || form.selectedTargets.includes('alunos');
  const onlyParentsSelected =
    !form.targetAll &&
    form.selectedTargets.length === 1 &&
    form.selectedTargets[0] === 'pais';
  const isBillingContent = looksLikeBillingMessage(`${form.title} ${form.content}`);

  const livePreviewItem: SchoolAnnouncement = {
    id: 'preview-slide',
    title: form.title.trim() || 'Título do seu aviso, propaganda ou evento',
    content:
      form.content.trim() ||
      'Escreva aqui a mensagem principal que os usuários verão na apresentação ou no popup.',
    date: new Date().toISOString().split('T')[0],
    author: form.author.trim() || defaultAuthor,
    category: form.category,
    displayType: form.displayType,
    slideTemplate: form.slideTemplate || undefined,
    target: previewTargetStr,
    targets: form.targetAll ? undefined : [...form.selectedTargets],
    priority: form.priority,
    showAsPopup: form.displayType === 'popup',
    popupMode: form.popupMode,
    reShowInSession: form.reShowInSession || undefined,
    imageUrl: form.imageUrl.trim() || undefined,
    startsAt: form.startsAt || undefined,
    eventDate: form.category === 'evento' && form.eventDate ? form.eventDate : undefined,
    ctaLabel: form.ctaLabel.trim() || undefined,
    ctaUrl: form.ctaUrl.trim() || undefined,
    active: form.active,
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">
            Slides, Propagandas &amp; Popups do Portal do Aluno
          </h3>
          <p className="text-xs text-slate-500">
            Os itens ativos aparecem no carrossel da página inicial do aluno. Avisos marcados como{' '}
            <strong>Importante (popup)</strong> abrem automaticamente ao entrar no portal com arte ou mensagem.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Slide / Popup
        </button>
      </div>

      {/* Quick KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Slides Ativos</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {stats.activeSlides}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Popups Importantes</p>
          <p className="text-2xl font-bold text-amber-600 mt-1 font-mono tabular-nums">
            {stats.importantPopups}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Eventos</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1 font-mono tabular-nums">
            {stats.events}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Propagandas</p>
          <p className="text-2xl font-bold text-purple-600 mt-1 font-mono tabular-nums">
            {stats.ads}
          </p>
        </div>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'todos', label: 'Todos' },
          { id: 'aviso', label: 'Avisos' },
          { id: 'propaganda', label: 'Propagandas' },
          { id: 'evento', label: 'Eventos' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilterCategory(f.id as any)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              filterCategory === f.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <Bell className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Nenhum item encontrado</p>
          <p className="text-xs text-slate-500">
            Clique em &quot;Novo Slide / Popup&quot; para publicar avisos, propagandas ou eventos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ann) => {
            const meta = getAnnouncementCategoryMeta(ann.category);
            const expired = isAnnouncementExpired(ann);
            const isActive = ann.active !== false && !expired;
            const hasPopup = isPopupAnnouncement(ann);
            const CategoryIcon =
              ann.category === 'propaganda'
                ? Megaphone
                : ann.category === 'evento'
                ? Calendar
                : Bell;

            return (
              <div
                key={ann.id}
                className={`bg-white rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                  isActive ? 'border-slate-200' : 'border-slate-200 opacity-75'
                }`}
              >
                <div>
                  <div className="h-32 bg-slate-900 relative overflow-hidden">
                    {ann.imageUrl ? (
                      <img
                        src={ann.imageUrl}
                        alt={ann.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${meta.slideGradient} flex items-center justify-center p-4 text-white/80`}
                      >
                        <CategoryIcon className="w-9 h-9 opacity-60" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shadow-xs ${meta.badgeClass}`}
                      >
                        <CategoryIcon className="w-3 h-3" />
                        {meta.label}
                      </span>
                      {hasPopup ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-slate-950 shadow-xs">
                          <AlertTriangle className="w-3 h-3" />
                          Popup (1)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white shadow-xs">
                          Slide
                        </span>
                      )}
                    </div>
                    <div className="absolute top-2.5 right-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          expired
                            ? 'bg-rose-600 text-white'
                            : ann.active !== false
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-600 text-white'
                        }`}
                      >
                        {expired ? 'Expirado' : ann.active !== false ? 'Ativo' : 'Pausado'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2 text-xs">
                    <h4 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2">
                      {ann.title}
                    </h4>
                    <p className="text-slate-600 line-clamp-2 leading-relaxed">
                      {ann.content || '(Somente arte)'}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-500 pt-1">
                      <span>
                        Público:{' '}
                        <strong className="text-slate-700">
                          {getAnnouncementTargetLabel(ann.target, ann.targets)}
                        </strong>
                      </span>
                      {ann.eventDate && (
                        <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                          • Evento {formatShortBrDate(ann.eventDate)}
                        </span>
                      )}
                      {ann.expiresAt && (
                        <span className="font-mono tabular-nums">
                          • Até {formatShortBrDate(ann.expiresAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewPopupAnn(ann)}
                      title="Pré-visualizar popup"
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAnnouncement(ann.id, { active: ann.active === false })
                      }
                      title={ann.active !== false ? 'Pausar exibição' : 'Reativar exibição'}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                    >
                      {ann.active !== false ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(ann)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      Editar
                    </button>
                    {confirmDeleteId === ann.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteAnnouncement(ann.id);
                            setConfirmDeleteId(null);
                            toast.success('Aviso removido.');
                          }}
                          className="px-2 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ann.id)}
                        title="Excluir"
                        className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <h3 className="font-bold text-sm">
                {editingId ? 'Editar Slide / Aviso / Popup' : 'Novo Slide / Aviso / Popup'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto flex-1 p-5 space-y-5 text-xs">
              {/* Live Slide Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {form.displayType === 'popup'
                      ? 'Prévia do Popup (Apenas 1)'
                      : 'Prévia do Slide (Apresentação)'}
                  </span>
                  {form.displayType === 'popup' && (
                    <button
                      type="button"
                      onClick={() => setPreviewPopupAnn(livePreviewItem)}
                      className="text-[11px] font-semibold text-amber-700 hover:text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Testar Popup
                    </button>
                  )}
                </div>
                <AnnouncementsSlider announcements={[livePreviewItem]} autoPlayMs={60000} />
              </div>

              {/* Formato de Exibição: Slide vs Popup */}
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">
                  Formato de exibição ao entrar no portal *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        displayType: 'slide',
                        showAsPopup: false,
                      }))
                    }
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      form.displayType === 'slide'
                        ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p
                      className={`text-xs font-bold ${
                        form.displayType === 'slide' ? 'text-blue-900' : 'text-slate-800'
                      }`}
                    >
                      Slide — vários passando
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Entra na apresentação automática (5s por slide, até 5 slides).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        displayType: 'popup',
                        showAsPopup: true,
                      }))
                    }
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      form.displayType === 'popup'
                        ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p
                      className={`text-xs font-bold ${
                        form.displayType === 'popup' ? 'text-amber-950' : 'text-slate-800'
                      }`}
                    >
                      Popup — apenas 1
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Abre sozinho em destaque com botão X imediato.
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Título *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="Ex: Matrículas Abertas 2027 ou Aviso de Feriado"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tipo</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value as CategoryType }))
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="aviso">Aviso</option>
                    <option value="propaganda">Propaganda / Campanha</option>
                    <option value="evento">Evento</option>
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-semibold text-slate-800">
                      Quem vai receber este aviso? *
                    </label>
                    <span className="text-[11px] font-medium text-slate-500">
                      Marque um ou mais públicos
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <label
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition select-none ${
                        form.targetAll
                          ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={form.targetAll}
                        onChange={toggleAllTargets}
                        className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Todos</span>
                    </label>

                    {ALL_ANNOUNCEMENT_TARGET_GROUPS.map((group) => {
                      const checked = form.targetAll || form.selectedTargets.includes(group);
                      return (
                        <label
                          key={group}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition select-none ${
                            checked
                              ? group === 'pais'
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                : 'bg-blue-50 border-blue-500 text-blue-900'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSingleTarget(group)}
                            className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                          />
                          <span>{ANNOUNCEMENT_TARGET_GROUP_LABELS[group]}</span>
                        </label>
                      );
                    })}
                  </div>

                  {isBillingContent && includesStudents && (
                    <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-950 font-medium">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Atenção: este aviso menciona cobrança/pagamento e será exibido também para{' '}
                        <strong>alunos que não são responsáveis</strong>. Para enviar apenas a quem paga,
                        marque somente <strong>Responsáveis / Pais</strong>.
                      </span>
                    </div>
                  )}

                  {onlyParentsSelected && (
                    <p className="text-[11px] font-medium text-emerald-700">
                      Proteção ativa: alunos dependentes que não são responsáveis financeiros não verão
                      este aviso. Apenas responsáveis (e alunos que pagam a própria matrícula).
                    </p>
                  )}

                  {!form.targetAll && form.selectedTargets.length === 0 && (
                    <p className="text-[11px] font-semibold text-rose-700">
                      Selecione pelo menos um público acima para salvar.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Prioridade</label>
                  <select
                    value={form.priority}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, priority: e.target.value as PriorityType }))
                    }
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="normal">Normal</option>
                    <option value="importante">Importante (aparece primeiro)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Autor / Setor</label>
                  <input
                    type="text"
                    value={form.author}
                    onChange={(e) => setForm((p) => ({ ...p, author: e.target.value }))}
                    placeholder="Ex: Coordenação Pedagógica"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                {form.displayType === 'slide' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Modelo do Slide</label>
                    <select
                      value={form.slideTemplate}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          slideTemplate: e.target.value as SlideTemplateOption,
                        }))
                      }
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <option value="">Automático (conforme o tipo)</option>
                      <option value="classico">1. Clássico com imagem</option>
                      <option value="destaques">2. Destaques e ícones</option>
                      <option value="alerta">3. Alerta urgente</option>
                      <option value="informativo">4. Informativo</option>
                      <option value="cta">5. Chamada para ação (CTA)</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Modo do Popup</label>
                    <select
                      value={form.popupMode}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, popupMode: e.target.value as PopupModeType }))
                      }
                      className="w-full p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-xs font-semibold text-amber-950"
                    >
                      <option value="auto">Arte + Mensagem</option>
                      <option value="arte">Somente Arte (imagem cheia)</option>
                      <option value="mensagem">Somente Mensagem (texto)</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Mensagem {form.popupMode === 'arte' ? '(opcional no modo Somente Arte)' : '*'}
                </label>
                <textarea
                  rows={3}
                  value={form.content}
                  onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                  placeholder="Digite o comunicado, detalhes do evento ou oferta..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 resize-y"
                />
              </div>

              {/* Image Upload / URL */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-purple-600" />
                    Arte / Banner (opcional)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {isUploading ? 'Processando...' : 'Enviar imagem'}
                    </button>
                    {form.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, imageUrl: '' }))}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold cursor-pointer"
                      >
                        Remover
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={form.imageUrl.startsWith('data:') ? '' : form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  placeholder={
                    form.imageUrl.startsWith('data:')
                      ? 'Imagem enviada do computador (clique em Remover para trocar)'
                      : 'Ou cole uma URL direta da imagem (https://...)'
                  }
                  disabled={form.imageUrl.startsWith('data:')}
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-slate-100"
                />
              </div>

              {/* Dates & CTA */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {form.category === 'evento' && (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Data do Evento</label>
                    <input
                      type="date"
                      value={form.eventDate}
                      onChange={(e) => setForm((p) => ({ ...p, eventDate: e.target.value }))}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Publicar a partir de</label>
                  <input
                    type="date"
                    value={form.startsAt}
                    onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Exibir até (opcional)</label>
                  <input
                    type="date"
                    value={form.expiresAt}
                    onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Texto do botão (CTA)</label>
                  <input
                    type="text"
                    value={form.ctaLabel}
                    onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                    placeholder="Ex: Inscrever-se"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Link do botão (CTA)</label>
                  <input
                    type="url"
                    value={form.ctaUrl}
                    onChange={(e) => setForm((p) => ({ ...p, ctaUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.active}
                      onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Ativo (visível nos portais)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.reShowInSession}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, reShowInSession: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Reapresentar na mesma sessão</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {editingId ? 'Salvar Alterações' : 'Publicar no Portal'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup Preview */}
      {previewPopupAnn && (
        <ImportantAnnouncementPopup
          announcements={[previewPopupAnn]}
          userKey="preview"
          forceOpenAnnouncement={previewPopupAnn}
          onCloseForceOpen={() => setPreviewPopupAnn(null)}
        />
      )}
    </div>
  );
};
