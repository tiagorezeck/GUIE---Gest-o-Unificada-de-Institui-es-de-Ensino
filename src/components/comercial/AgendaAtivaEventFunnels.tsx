import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Tag,
  TrendingUp,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { storage as agendaAtivaStorage } from '../../modules/agenda-ativa/services/storageService';
import { buildPublicEventPath } from '../../modules/agenda-ativa/services/driveSyncService';
import {
  AgendamentoEntity,
  CrmOportunidadeEntity,
  EstagioCrm,
  EventoEntity,
  FormaPagamentoVenda,
  LeadEntity,
  PagamentoGanhoRegistro,
  TipoHistoricoCrm,
} from '../../modules/agenda-ativa/types/database';
import {
  formatarDataBR,
  formatarMoedaBRL,
  formatarTelefoneBR,
  gerarCodigoAleatorio,
} from '../../modules/agenda-ativa/utils/formatters';
import { getEventoCustosResumo } from '../../modules/agenda-ativa/utils/produtoCustos';
import { useSchoolStore } from '../../services/store';
import { ClassItem, Course, Student, UserProfile } from '../../types';

interface Props {
  classes: ClassItem[];
  courses: Course[];
  students: Student[];
  currentUser?: UserProfile;
  onOpenWhatsApp: (recipient: string, phone: string, email: string, message: string) => void;
  onOpenStudentDetails?: (student: Student) => void;
  onOpenAgendaAtivaModule?: () => void;
}

type FunnelColId =
  | 'ENTRADA'
  | 'REUNIAO'
  | 'FOLLOW_UP_STAND_BY'
  | 'GANHO'
  | 'PERDIDO'
  | 'CANCELADO';

const FUNNEL_COLUMNS: Array<{
  id: FunnelColId;
  label: string;
  accent: string;
  headerBg: string;
  dotColor: string;
}> = [
  {
    id: 'ENTRADA',
    label: '1. Entrada',
    accent: 'border-t-blue-500',
    headerBg: 'bg-blue-50/70 text-blue-900',
    dotColor: 'bg-blue-500',
  },
  {
    id: 'REUNIAO',
    label: '2. Reunião',
    accent: 'border-t-indigo-500',
    headerBg: 'bg-indigo-50/70 text-indigo-900',
    dotColor: 'bg-indigo-500',
  },
  {
    id: 'FOLLOW_UP_STAND_BY',
    label: '3. Follow-up / Stand By',
    accent: 'border-t-amber-500',
    headerBg: 'bg-amber-50/70 text-amber-900',
    dotColor: 'bg-amber-500',
  },
  {
    id: 'GANHO',
    label: '4. Ganho',
    accent: 'border-t-emerald-500',
    headerBg: 'bg-emerald-50/70 text-emerald-900',
    dotColor: 'bg-emerald-500',
  },
  {
    id: 'PERDIDO',
    label: '5. Perdido',
    accent: 'border-t-rose-500',
    headerBg: 'bg-rose-50/70 text-rose-900',
    dotColor: 'bg-rose-500',
  },
  {
    id: 'CANCELADO',
    label: '6. Cancelado',
    accent: 'border-t-slate-400',
    headerBg: 'bg-slate-100 text-slate-700',
    dotColor: 'bg-slate-400',
  },
];

function mapStageToCol(estagio: EstagioCrm): FunnelColId {
  if (estagio === 'FOLLOW_UP' || estagio === 'STAND_BY' || estagio === 'FOLLOW_UP_STAND_BY') {
    return 'FOLLOW_UP_STAND_BY';
  }
  if (
    estagio === 'ENTRADA' ||
    estagio === 'REUNIAO' ||
    estagio === 'GANHO' ||
    estagio === 'PERDIDO' ||
    estagio === 'CANCELADO'
  ) {
    return estagio;
  }
  return 'ENTRADA';
}

export const AgendaAtivaEventFunnels: React.FC<Props> = ({
  classes,
  courses,
  students,
  currentUser,
  onOpenWhatsApp,
  onOpenStudentDetails,
  onOpenAgendaAtivaModule,
}) => {
  const store = useSchoolStore();
  const [aaVersion, setAaVersion] = useState(0);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);

  // Detail modal
  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteType, setNewNoteType] = useState<TipoHistoricoCrm>('NOTA');

  // Perdido modal
  const [lostModalCard, setLostModalCard] = useState<CrmOportunidadeEntity | null>(null);
  const [lostReason, setLostReason] = useState('Não teve interesse (Interesse)');

  // Ganho & Matrícula GUIE modal
  const [ganhoModalCard, setGanhoModalCard] = useState<CrmOportunidadeEntity | null>(null);
  const [ganhoDataPag, setGanhoDataPag] = useState(() => new Date().toISOString().slice(0, 10));
  const [ganhoMatriculaStatus, setGanhoMatriculaStatus] = useState<'PAGO' | 'ISENTO' | 'PENDENTE'>('PAGO');
  const [ganhoMatriculaValor, setGanhoMatriculaValor] = useState('0');
  const [ganhoParcelasQtd, setGanhoParcelasQtd] = useState(12);
  const [ganhoValorParcela, setGanhoValorParcela] = useState('0');
  const [ganhoMaterialValor, setGanhoMaterialValor] = useState('0');
  const [ganhoFormaPag, setGanhoFormaPag] = useState<FormaPagamentoVenda>('BOLETO');
  const [ganhoObs, setGanhoObs] = useState('');
  const [enrollInGuie, setEnrollInGuie] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedDueDay, setSelectedDueDay] = useState(10);

  useEffect(() => {
    const unsub = agendaAtivaStorage.subscribe(() => {
      setAaVersion((v) => v + 1);
    });
    const cs = agendaAtivaStorage.getCloudState();
    if (!cs.loadedFromCloud && !cs.bootstrapping) {
      void agendaAtivaStorage.bootstrapFromCloud();
    }
    return () => unsub();
  }, []);

  const db = useMemo(() => agendaAtivaStorage.getDatabase(), [aaVersion]);

  const leadsById = useMemo(() => {
    const m = new Map<string, LeadEntity>();
    (db.leads || []).forEach((l) => m.set(l.id_lead, l));
    return m;
  }, [db.leads]);

  const agdById = useMemo(() => {
    const m = new Map<string, AgendamentoEntity>();
    (db.agendamentos || []).forEach((a) => m.set(a.id_agendamento, a));
    return m;
  }, [db.agendamentos]);

  const eventosById = useMemo(() => {
    const m = new Map<string, EventoEntity>();
    (db.eventos || []).forEach((e) => m.set(e.id_evento, e));
    return m;
  }, [db.eventos]);

  const resolveCardContext = (card: CrmOportunidadeEntity) => {
    const lead = leadsById.get(card.id_lead);
    const agd =
      (card.id_agendamento_origem ? agdById.get(card.id_agendamento_origem) : undefined) ||
      (db.agendamentos || []).find((a) => a.id_lead === card.id_lead && a.status !== 'CANCELADO') ||
      (db.agendamentos || []).find((a) => a.id_lead === card.id_lead);

    let evento: EventoEntity | undefined;
    if (card.id_evento) evento = eventosById.get(card.id_evento);
    if (!evento && agd?.id_evento) evento = eventosById.get(agd.id_evento);
    if (!evento && card.produto_nome) {
      evento = (db.eventos || []).find(
        (ev) => ev.produto_nome === card.produto_nome || ev.nome === card.produto_nome
      );
    }
    if (!evento && lead?.origem_primeiro_evento) {
      evento = eventosById.get(lead.origem_primeiro_evento);
    }

    const alunoNome =
      (agd?.aluno_ganhador || '').trim() ||
      (lead?.aluno_ganhador || '').trim() ||
      lead?.nome ||
      card.titulo.replace(/^Atendimento:\s*/i, '').trim();

    const localStr = (agd?.local || '').trim() || (lead?.local || lead?.empresa || '').trim();
    const leadNome = lead?.nome || card.titulo.replace(/^Atendimento:\s*/i, '').trim();

    return { lead, agd, evento, alunoNome, localStr, leadNome };
  };

  // Group CRM cards strictly by event id
  const { eventList, orphanCardsCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let orphans = 0;
    (db.crm || []).forEach((card) => {
      const { lead, evento } = resolveCardContext(card);
      if (lead?.excluido) return;
      if (evento) {
        counts.set(evento.id_evento, (counts.get(evento.id_evento) || 0) + 1);
      } else {
        orphans += 1;
      }
    });

    const sortedEvents = [...(db.eventos || [])].sort((a, b) => {
      const aActive = a.status === 'PUBLICADO' ? 0 : 1;
      const bActive = b.status === 'PUBLICADO' ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return (counts.get(b.id_evento) || 0) - (counts.get(a.id_evento) || 0);
    });

    return {
      eventList: sortedEvents.map((ev) => ({
        evento: ev,
        count: counts.get(ev.id_evento) || 0,
      })),
      orphanCardsCount: orphans,
    };
  }, [db.eventos, db.crm, db.leads, db.agendamentos, aaVersion]);

  // Keep selectedEventId pointing to an existing event (1 funnel per event)
  useEffect(() => {
    if (selectedEventId === '__ORPHANS__' && orphanCardsCount > 0) return;
    const stillExists = eventList.some((e) => e.evento.id_evento === selectedEventId);
    if (!stillExists) {
      if (eventList.length > 0) {
        setSelectedEventId(eventList[0].evento.id_evento);
      } else if (orphanCardsCount > 0) {
        setSelectedEventId('__ORPHANS__');
      } else {
        setSelectedEventId('');
      }
    }
  }, [eventList, orphanCardsCount, selectedEventId]);

  const activeEvento =
    selectedEventId && selectedEventId !== '__ORPHANS__'
      ? eventosById.get(selectedEventId)
      : undefined;

  // Cards belonging strictly to the currently selected event funnel
  const eventCards = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return (db.crm || []).filter((card) => {
      const { lead, agd, evento, alunoNome, localStr, leadNome } = resolveCardContext(card);
      if (lead?.excluido) return false;
      if (selectedEventId === '__ORPHANS__') {
        if (evento) return false;
      } else if (!selectedEventId || evento?.id_evento !== selectedEventId) {
        return false;
      }
      if (!term) return true;
      return (
        leadNome.toLowerCase().includes(term) ||
        alunoNome.toLowerCase().includes(term) ||
        localStr.toLowerCase().includes(term) ||
        (lead?.whatsapp || '').includes(term) ||
        (agd?.protocolo || '').toLowerCase().includes(term) ||
        card.titulo.toLowerCase().includes(term)
      );
    });
  }, [db.crm, selectedEventId, searchTerm, aaVersion]);

  const funnelMetrics = useMemo(() => {
    const total = eventCards.length;
    const won = eventCards.filter((c) => c.estagio === 'GANHO');
    const enrolled = won.filter((c) => Boolean(c.guie_student_id)).length;
    const wonRevenue = won.reduce(
      (acc, c) => acc + (Number(c.valor_fechado) || Number(c.valor_estimado) || 0),
      0
    );
    const activePipe = eventCards
      .filter((c) => !['GANHO', 'PERDIDO', 'CANCELADO'].includes(c.estagio))
      .reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0);
    const conversion = total > 0 ? Math.round((won.length / total) * 100) : 0;
    return { total, wonCount: won.length, enrolled, wonRevenue, activePipe, conversion };
  }, [eventCards]);

  const handleSyncCloud = async () => {
    setSyncingNow(true);
    try {
      await agendaAtivaStorage.pullFromCloud(true);
      toast.success('Funis do Agenda Ativa sincronizados com o Google Sheets.');
    } catch (err: any) {
      toast.error(err?.message || 'Não foi possível sincronizar o Agenda Ativa agora.');
    } finally {
      setSyncingNow(false);
    }
  };

  const openGanhoEnrollmentModal = (card: CrmOportunidadeEntity) => {
    const { evento } = resolveCardContext(card);
    const custos = getEventoCustosResumo(evento);
    const existing = card.pagamento_ganho;
    const matItem = existing?.itens.find((i) => i.tipo === 'MATRICULA');
    const parcItem = existing?.itens.find((i) => i.tipo === 'PARCELAS');
    const outrosTotal = existing
      ? existing.total_outros_contrato
      : Array.isArray(card.produto_outros_custos) && card.produto_outros_custos.length > 0
      ? card.produto_outros_custos.reduce((s, c) => s + (Number(c.valor) || 0), 0)
      : custos.outrosCustosTotal;

    const matVal =
      matItem?.valor ?? card.produto_matricula_valor ?? custos.matriculaValor ?? 0;
    const isIsenta =
      matItem?.isento ??
      card.produto_matricula_isenta ??
      (custos.matriculaIsenta || matVal <= 0);
    const parcQtd =
      parcItem?.parcelas || card.produto_parcelas || custos.parcelas || 12;
    const parcVal =
      parcItem?.valor_parcela ??
      card.produto_valor_mensal ??
      (custos.valorMensal > 0
        ? custos.valorMensal
        : parcQtd > 0 && card.valor_estimado > 0
        ? Math.max(0, (card.valor_estimado - (isIsenta ? 0 : matVal) - outrosTotal) / parcQtd)
        : 0);

    setGanhoDataPag(
      existing?.data_pagamento || card.data_fechamento || new Date().toISOString().slice(0, 10)
    );
    setGanhoMatriculaStatus(
      matItem ? (matItem.isento ? 'ISENTO' : matItem.pago ? 'PAGO' : 'PENDENTE') : isIsenta ? 'ISENTO' : 'PAGO'
    );
    setGanhoMatriculaValor(String(Math.round(matVal * 100) / 100));
    setGanhoParcelasQtd(Math.max(1, parcQtd));
    setGanhoValorParcela(String(Math.round(parcVal * 100) / 100));
    setGanhoMaterialValor(String(Math.round(outrosTotal * 100) / 100));
    setGanhoFormaPag(parcItem?.forma_pagamento || 'BOLETO');
    setGanhoObs(existing?.observacao || '');
    setEnrollInGuie(!card.guie_student_id);

    const openClasses = classes.filter((c) => c.status === 'Aberta' || c.status === 'Em andamento');
    const matchedClass =
      openClasses.find(
        (c) =>
          (card.produto_nome && c.courseName.toLowerCase().includes(card.produto_nome.toLowerCase())) ||
          (evento?.produto_nome && c.courseName.toLowerCase().includes(evento.produto_nome.toLowerCase()))
      ) ||
      openClasses[0] ||
      classes[0];
    setSelectedClassId(card.guie_turma_id || matchedClass?.id || '');
    setGanhoModalCard(card);
  };

  const handleMoveCardToColumn = (card: CrmOportunidadeEntity, colId: FunnelColId) => {
    const currentCol = mapStageToCol(card.estagio);
    if (currentCol === colId && colId !== 'GANHO') return;

    if (colId === 'GANHO') {
      openGanhoEnrollmentModal(card);
      return;
    }

    if (colId === 'PERDIDO') {
      setLostReason(card.motivo_perda || 'Não teve interesse (Interesse)');
      setLostModalCard(card);
      return;
    }

    agendaAtivaStorage.updateCrmStage(card.id_oportunidade, colId as EstagioCrm, {
      descricao: `Estágio alterado no funil do evento via Comercial GUIE`,
    });
    toast.success(`Lead movido para "${FUNNEL_COLUMNS.find((c) => c.id === colId)?.label}".`);
  };

  const handleConfirmLost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostModalCard) return;
    agendaAtivaStorage.updateCrmStage(lostModalCard.id_oportunidade, 'PERDIDO', {
      motivoPerda: lostReason.trim() || 'Desistência',
      descricao: `Perdido via Comercial GUIE: ${lostReason.trim() || 'Desistência'}`,
    });
    toast.info('Oportunidade marcada como Perdida no Agenda Ativa.');
    setLostModalCard(null);
  };

  const handleConfirmGanhoAndEnroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ganhoModalCard) return;

    const { lead, evento, alunoNome } = resolveCardContext(ganhoModalCard);
    const matVal = ganhoMatriculaStatus === 'ISENTO' ? 0 : Math.max(0, Number(ganhoMatriculaValor) || 0);
    const parcelCount = Math.max(1, Math.min(72, Math.floor(Number(ganhoParcelasQtd) || 1)));
    const parcelVal = Math.max(0, Number(ganhoValorParcela) || 0);
    const materialVal = Math.max(0, Number(ganhoMaterialValor) || 0);
    const totalContrato = Math.round((matVal + parcelCount * parcelVal + materialVal) * 100) / 100;

    const pagamentoGanho: PagamentoGanhoRegistro = {
      data_pagamento: ganhoDataPag || new Date().toISOString().slice(0, 10),
      itens: [
        {
          id: `MAT-${gerarCodigoAleatorio(4)}`,
          tipo: 'MATRICULA',
          nome: 'Taxa de Matrícula',
          valor: matVal,
          pago: ganhoMatriculaStatus === 'PAGO',
          isento: ganhoMatriculaStatus === 'ISENTO',
          forma_pagamento: ganhoFormaPag,
        },
        ...(materialVal > 0
          ? [
              {
                id: `EXT-${gerarCodigoAleatorio(4)}`,
                tipo: 'OUTRO_CUSTO' as const,
                nome: 'Material Didático / Extras',
                valor: materialVal,
                pago: true,
                forma_pagamento: ganhoFormaPag,
              },
            ]
          : []),
        {
          id: `PARC-${gerarCodigoAleatorio(4)}`,
          tipo: 'PARCELAS',
          nome: `Curso (${parcelCount}x)`,
          valor: Math.round(parcelCount * parcelVal * 100) / 100,
          pago: false,
          forma_pagamento: ganhoFormaPag,
          parcelas: parcelCount,
          valor_parcela: parcelVal,
        },
      ],
      total_matricula_paga: ganhoMatriculaStatus === 'PAGO' ? matVal : 0,
      total_outros_pagos: materialVal,
      total_outros_contrato: materialVal,
      total_parcelas_contratado: Math.round(parcelCount * parcelVal * 100) / 100,
      total_recebido_agora: (ganhoMatriculaStatus === 'PAGO' ? matVal : 0) + materialVal,
      total_contrato: totalContrato,
      pagamento_pendente: ganhoMatriculaStatus === 'PENDENTE',
      observacao: ganhoObs.trim() || undefined,
    };

    const existingStudent = ganhoModalCard.guie_student_id
      ? students.find((s) => s.id === ganhoModalCard.guie_student_id)
      : undefined;

    if (enrollInGuie && !existingStudent) {
      const targetClass = classes.find((c) => c.id === selectedClassId) || classes[0];
      const matchedCourse =
        (targetClass &&
          courses.find((cr) => cr.id === targetClass.courseId || cr.name === targetClass.courseName)) ||
        courses.find((cr) =>
          (ganhoModalCard.produto_nome || evento?.produto_nome || '')
            .toLowerCase()
            .includes(cr.name.toLowerCase())
        ) ||
        courses[0];

      const resolvedCourseName =
        targetClass?.courseName ||
        matchedCourse?.name ||
        ganhoModalCard.produto_nome ||
        evento?.produto_nome ||
        evento?.nome ||
        'Curso Escolar';

      const formaMap: Record<FormaPagamentoVenda, string> = {
        BOLETO: 'Boleto Bancário',
        PIX: 'Pix',
        CARTAO_CREDITO: 'Cartão de Crédito',
        CARTAO_DEBITO: 'Cartão de Débito',
        DINHEIRO: 'Dinheiro',
        TRANSFERENCIA: 'Transferência Bancária',
        OUTRO: 'Outro',
      };

      const createdStudent = store.addStudent(
        {
          name: alunoNome || lead?.nome || 'Aluno Agenda Ativa',
          cpf: '',
          rg: '',
          birthDate: '',
          gender: 'Outro',
          email: lead?.email || '',
          phone: formatarTelefoneBR(lead?.whatsapp || ''),
          address: {
            street: '',
            number: '',
            neighborhood: '',
            city: '',
            state: '',
            zip: '',
          },
          parent: {
            name: lead?.nome || alunoNome || 'Responsável',
            cpf: '',
            relationship: 'Responsável',
            phone: formatarTelefoneBR(lead?.whatsapp || ''),
            email: lead?.email || '',
            isFinancialResponsible: true,
          },
          classId: targetClass?.id || '',
          className: targetClass?.name || 'Sem Turma',
          courseId: targetClass?.courseId || matchedCourse?.id || '',
          courseName: resolvedCourseName,
          enrollmentDate: ganhoDataPag || new Date().toISOString().slice(0, 10),
          enrollmentFee: matVal,
          enrollmentPaymentStatus: ganhoMatriculaStatus === 'PAGO' ? 'Pago' : 'Agendado',
          materialFee: materialVal,
          monthlyFee: parcelVal,
          packageDurationMonths: parcelCount,
          dueDay: selectedDueDay,
          status: 'Ativo',
          notes: `Matriculado via Agenda Ativa · Evento: ${evento?.nome || 'Evento'}${
            ganhoObs ? ` · Obs: ${ganhoObs}` : ''
          }`,
          documents: [],
        },
        {
          installments: parcelCount,
          installmentValueOverride: parcelVal > 0 ? parcelVal : undefined,
          enrollmentFee: matVal,
          enrollmentPaymentStatus: ganhoMatriculaStatus === 'PAGO' ? 'Pago' : 'Agendado',
          materialFee: materialVal,
          entryPaymentDate: ganhoDataPag,
          paymentMethod: formaMap[ganhoFormaPag] || 'Boleto Bancário',
          sellerName: currentUser?.name || 'Comercial',
          totalAmountOverride: totalContrato > 0 ? totalContrato : undefined,
        }
      );

      agendaAtivaStorage.updateCrmStage(ganhoModalCard.id_oportunidade, 'GANHO', {
        pagamentoGanho,
        valorFechado: totalContrato,
        descricao: `Negócio Ganho e matriculado no GUIE (Aluno ${createdStudent.name} · Matrícula ${createdStudent.enrollmentNumber || createdStudent.id})`,
      });

      const latestCard = agendaAtivaStorage
        .getDatabase()
        .crm.find((c) => c.id_oportunidade === ganhoModalCard.id_oportunidade);
      if (latestCard) {
        agendaAtivaStorage.saveCrmOpportunity({
          ...latestCard,
          id_evento: evento?.id_evento || latestCard.id_evento,
          guie_student_id: createdStudent.id,
          guie_matriculado_em: new Date().toISOString(),
          guie_turma_id: targetClass?.id || '',
          guie_turma_nome: targetClass?.name || 'Sem Turma',
        });
      }

      toast.success(
        `Ganho confirmado e aluno "${createdStudent.name}" matriculado na Secretaria com contrato e parcelas gerados!`
      );
    } else {
      agendaAtivaStorage.updateCrmStage(ganhoModalCard.id_oportunidade, 'GANHO', {
        pagamentoGanho,
        valorFechado: totalContrato,
        descricao: 'Negócio marcado como Ganho via funil do evento no Comercial GUIE',
      });
      toast.success('Oportunidade confirmada como Ganho e sincronizada com o Agenda Ativa!');
    }

    setGanhoModalCard(null);
  };

  const detailCard = detailCardId
    ? (db.crm || []).find((c) => c.id_oportunidade === detailCardId) || null
    : null;

  const detailContext = detailCard ? resolveCardContext(detailCard) : null;
  const detailHistory = useMemo(() => {
    if (!detailCard) return [];
    return (db.historico_crm || []).filter((h) => h.id_oportunidade === detailCard.id_oportunidade);
  }, [db.historico_crm, detailCard?.id_oportunidade]);

  const handleAddHistoryNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailCard || !newNoteText.trim()) return;
    agendaAtivaStorage.addCrmHistory(
      detailCard.id_oportunidade,
      newNoteType,
      `[${currentUser?.name || 'Comercial'}] ${newNoteText.trim()}`
    );
    setNewNoteText('');
    toast.success('Anotação registrada e sincronizada com o Agenda Ativa.');
  };

  const previewContratoTotal = useMemo(() => {
    const mat = ganhoMatriculaStatus === 'ISENTO' ? 0 : Math.max(0, Number(ganhoMatriculaValor) || 0);
    const qtd = Math.max(1, Number(ganhoParcelasQtd) || 1);
    const valP = Math.max(0, Number(ganhoValorParcela) || 0);
    const ext = Math.max(0, Number(ganhoMaterialValor) || 0);
    return Math.round((mat + qtd * valP + ext) * 100) / 100;
  }, [ganhoMatriculaStatus, ganhoMatriculaValor, ganhoParcelasQtd, ganhoValorParcela, ganhoMaterialValor]);

  return (
    <div className="flex-1 min-h-0 flex flex-col space-y-2.5 lg:overflow-hidden">
      {/* Top Event Funnel Switcher & Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <CalendarClock className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xs font-black text-slate-900 uppercase tracking-tight truncate">
                Funis por Evento — Agenda Ativa
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Cada evento possui seu funil individual com sincronia bidirecional e matrícula automática no Ganho
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar no funil do evento..."
                className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <button
              type="button"
              onClick={handleSyncCloud}
              disabled={syncingNow}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin text-indigo-600' : ''}`} />
              <span>Sincronizar</span>
            </button>

            {onOpenAgendaAtivaModule && (
              <button
                type="button"
                onClick={onOpenAgendaAtivaModule}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir Agenda Ativa</span>
              </button>
            )}
          </div>
        </div>

        {/* Individual Event Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto subtle-scrollbar pb-0.5">
          {eventList.length === 0 && orphanCardsCount === 0 ? (
            <div className="text-xs text-slate-500 py-1 px-2">
              Nenhum evento cadastrado no Agenda Ativa ainda. Crie um evento no módulo Agenda Ativa para ativar seu funil.
            </div>
          ) : (
            <>
              {eventList.map(({ evento, count }) => {
                const isSelected = selectedEventId === evento.id_evento;
                return (
                  <button
                    key={evento.id_evento}
                    type="button"
                    onClick={() => setSelectedEventId(evento.id_evento)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        evento.status === 'PUBLICADO'
                          ? 'bg-emerald-500'
                          : evento.status === 'PAUSADO'
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span className="max-w-[200px] truncate">{evento.nome}</span>
                    <span
                      className={`font-mono tabular-nums text-[10px] px-1.5 py-0.2 rounded ${
                        isSelected ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              {orphanCardsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedEventId('__ORPHANS__')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    selectedEventId === '__ORPHANS__'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>Sem Evento Vinculado</span>
                  <span className="font-mono tabular-nums text-[10px] px-1.5 rounded bg-slate-200 text-slate-800">
                    {orphanCardsCount}
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Active Event Metrics Strip */}
        {activeEvento && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <span>
                Produto:{' '}
                <strong className="text-slate-900">
                  {activeEvento.produto_nome || activeEvento.nome}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                Total no Funil: <strong className="text-slate-900">{funnelMetrics.total}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Ganhos:{' '}
                <strong className="text-emerald-700">
                  {funnelMetrics.wonCount} ({funnelMetrics.conversion}%)
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                Matriculados no GUIE:{' '}
                <strong className="text-indigo-700">{funnelMetrics.enrolled}</strong>
              </span>
              <span className="font-mono tabular-nums">
                Receita Fechada:{' '}
                <strong className="text-emerald-700">
                  {formatarMoedaBRL(funnelMetrics.wonRevenue)}
                </strong>
              </span>
            </div>

            <a
              href={buildPublicEventPath(activeEvento.slug, undefined, activeEvento.fase_atual)}
              target="_blank"
              rel="noreferrer"
              className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
            >
              <span>Página Pública do Evento</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>

      {/* Kanban Columns for the Selected Event */}
      <div className="flex-1 min-h-0 flex gap-3 overflow-x-auto pb-2 subtle-scrollbar">
        {FUNNEL_COLUMNS.map((col) => {
          const colCards = eventCards.filter((c) => mapStageToCol(c.estagio) === col.id);
          const colTotal = colCards.reduce(
            (s, c) => s + (Number(c.valor_fechado) || Number(c.valor_estimado) || 0),
            0
          );

          return (
            <div
              key={col.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!draggedCardId) return;
                const dragged = eventCards.find((c) => c.id_oportunidade === draggedCardId);
                setDraggedCardId(null);
                if (dragged) handleMoveCardToColumn(dragged, col.id);
              }}
              className={`w-[295px] shrink-0 bg-slate-50 rounded-2xl border border-slate-200 border-t-4 ${col.accent} flex flex-col max-h-full`}
            >
              <div className={`p-3 border-b border-slate-200 rounded-t-xl ${col.headerBg} shrink-0`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full ${col.dotColor} shrink-0`} />
                    <span className="text-xs font-bold truncate">{col.label}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 bg-white/80 rounded-md border border-slate-200/70">
                    {colCards.length}
                  </span>
                </div>
                <p className="text-[10px] font-mono tabular-nums opacity-75 mt-1">
                  {formatarMoedaBRL(colTotal)}
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 subtle-scrollbar">
                {colCards.length === 0 ? (
                  <div className="p-4 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 rounded-xl">
                    Sem cards nesta etapa
                  </div>
                ) : (
                  colCards.map((card) => {
                    const { lead, agd, alunoNome, localStr, leadNome } = resolveCardContext(card);
                    const enrolledStudent = card.guie_student_id
                      ? students.find((s) => s.id === card.guie_student_id)
                      : undefined;
                    const displayVal = Number(card.valor_fechado) || Number(card.valor_estimado) || 0;

                    return (
                      <div
                        key={card.id_oportunidade}
                        draggable
                        onDragStart={() => setDraggedCardId(card.id_oportunidade)}
                        onDragEnd={() => setDraggedCardId(null)}
                        onClick={() => setDetailCardId(card.id_oportunidade)}
                        className="bg-white rounded-xl border border-slate-200 hover:border-indigo-300 p-3 space-y-2 cursor-pointer transition shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{leadNome}</p>
                            {alunoNome && alunoNome !== leadNome && (
                              <p className="text-[11px] text-indigo-700 font-medium flex items-center gap-1 truncate mt-0.5">
                                <GraduationCap className="w-3 h-3 shrink-0" />
                                <span className="truncate">{alunoNome}</span>
                              </p>
                            )}
                          </div>
                          {card.repick && (
                            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                              Repick
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 text-[11px] text-slate-500">
                          {lead?.whatsapp && (
                            <div className="flex items-center gap-1.5 font-mono">
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{formatarTelefoneBR(lead.whatsapp)}</span>
                            </div>
                          )}
                          {agd && (
                            <div className="flex items-center gap-1.5 font-mono">
                              <Calendar className="w-3 h-3 text-indigo-500 shrink-0" />
                              <span>
                                {formatarDataBR(agd.data_agendamento)} · {agd.hora_inicio}
                              </span>
                            </div>
                          )}
                          {localStr && (
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{localStr}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[11px]">
                          <span className="font-mono tabular-nums font-bold text-slate-800">
                            {formatarMoedaBRL(displayVal)}
                          </span>

                          {col.id === 'GANHO' ? (
                            enrolledStudent ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenStudentDetails?.(enrolledStudent);
                                }}
                                className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center gap-1 hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Matriculado</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openGanhoEnrollmentModal(card);
                                }}
                                className="px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 transition flex items-center gap-1"
                              >
                                <UserCheck className="w-3 h-3" />
                                <span>Matricular no GUIE</span>
                              </button>
                            )
                          ) : (
                            <select
                              value={mapStageToCol(card.estagio)}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                e.stopPropagation();
                                handleMoveCardToColumn(card, e.target.value as FunnelColId);
                              }}
                              className="text-[10px] bg-slate-50 border border-slate-200 rounded-md px-1.5 py-0.5 text-slate-700 font-semibold"
                            >
                              {FUNNEL_COLUMNS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Detalhes do Lead no Funil do Evento */}
      {detailCard && detailContext && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-indigo-300 font-bold block">
                  {detailContext.evento?.nome || 'Agenda Ativa'}
                </span>
                <h3 className="text-base font-bold truncate">{detailContext.leadNome}</h3>
                {detailContext.alunoNome && detailContext.alunoNome !== detailContext.leadNome && (
                  <p className="text-xs text-slate-300 mt-0.5">
                    Aluno(a): <strong>{detailContext.alunoNome}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailCardId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs flex-1 subtle-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Contato & Origem
                  </span>
                  <p className="font-mono text-slate-800">
                    WhatsApp: {formatarTelefoneBR(detailContext.lead?.whatsapp || '—')}
                  </p>
                  <p className="text-slate-600">E-mail: {detailContext.lead?.email || '—'}</p>
                  {detailContext.localStr && (
                    <p className="text-slate-600">Local/Escola: {detailContext.localStr}</p>
                  )}
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Agendamento & Negócio
                  </span>
                  <p className="text-slate-800">
                    Data:{' '}
                    <strong>
                      {detailContext.agd
                        ? `${formatarDataBR(detailContext.agd.data_agendamento)} às ${detailContext.agd.hora_inicio}`
                        : 'Sem agendamento'}
                    </strong>
                  </p>
                  <p className="font-mono text-slate-600">
                    Protocolo: {detailContext.agd?.protocolo || '—'}
                  </p>
                  <p className="font-mono font-bold text-indigo-700">
                    Valor:{' '}
                    {formatarMoedaBRL(
                      Number(detailCard.valor_fechado) || Number(detailCard.valor_estimado) || 0
                    )}
                  </p>
                </div>
              </div>

              {/* Ações Rápidas */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={mapStageToCol(detailCard.estagio)}
                  onChange={(e) => handleMoveCardToColumn(detailCard, e.target.value as FunnelColId)}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                >
                  {FUNNEL_COLUMNS.map((c) => (
                    <option key={c.id} value={c.id}>
                      Etapa: {c.label}
                    </option>
                  ))}
                </select>

                {detailContext.lead?.whatsapp && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWhatsApp(
                        detailContext.leadNome,
                        detailContext.lead?.whatsapp || '',
                        detailContext.lead?.email || '',
                        `Olá ${detailContext.leadNome}! Sobre seu agendamento para ${
                          detailContext.evento?.nome || 'nosso evento'
                        }, como podemos ajudar?`
                      )
                    }
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                )}

                {detailCard.guie_student_id ? (
                  <button
                    type="button"
                    onClick={() => {
                      const st = students.find((s) => s.id === detailCard.guie_student_id);
                      if (st && onOpenStudentDetails) {
                        setDetailCardId(null);
                        onOpenStudentDetails(st);
                      }
                    }}
                    className="px-3 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl font-bold flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Matriculado ({detailCard.guie_turma_nome || 'GUIE'})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailCard;
                      setDetailCardId(null);
                      openGanhoEnrollmentModal(target);
                    }}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center gap-1.5"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Fechar Ganho & Matricular no GUIE</span>
                  </button>
                )}
              </div>

              {/* Registrar Nova Nota */}
              <form onSubmit={handleAddHistoryNote} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">Registrar Atendimento (Sincronizado)</span>
                  <select
                    value={newNoteType}
                    onChange={(e) => setNewNoteType(e.target.value as TipoHistoricoCrm)}
                    className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px]"
                  >
                    <option value="NOTA">Anotação</option>
                    <option value="LIGACAO">Ligação</option>
                    <option value="REUNIAO">Reunião</option>
                    <option value="PROPOSTA">Proposta</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Escreva o retorno do contato, proposta ou observação..."
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-xl font-bold flex items-center gap-1"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Salvar</span>
                  </button>
                </div>
              </form>

              {/* Histórico CRM */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800">Histórico do Lead ({detailHistory.length})</h4>
                {detailHistory.length === 0 ? (
                  <p className="text-slate-400">Nenhuma movimentação registrada ainda.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto subtle-scrollbar">
                    {detailHistory.map((h) => (
                      <div key={h.id_historico} className="p-2.5 bg-white border border-slate-200 rounded-xl">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="font-bold text-indigo-700">{h.tipo}</span>
                          <span>{new Date(h.criado_em).toLocaleString('pt-BR')}</span>
                        </div>
                        <p className="text-slate-700 mt-1">{h.descricao}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Motivo de Perda */}
      {lostModalCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmLost}
            className="bg-white rounded-2xl max-w-md w-full p-5 border border-slate-200 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-sm text-slate-900">Registrar Motivo da Perda</h3>
              <button type="button" onClick={() => setLostModalCard(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Motivo</label>
              <input
                type="text"
                required
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLostModalCard(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-rose-600 text-white rounded-xl font-bold"
              >
                Confirmar Perda
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Ganho + Matrícula Automática GUIE */}
      {ganhoModalCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmGanhoAndEnroll}
            className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden text-xs"
          >
            <div className="p-4 bg-emerald-700 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-200 block">
                  Fechamento Ganho &amp; Secretaria GUIE
                </span>
                <h3 className="text-sm font-bold">{resolveCardContext(ganhoModalCard).leadNome}</h3>
              </div>
              <button type="button" onClick={() => setGanhoModalCard(null)}>
                <X className="w-5 h-5 text-emerald-100" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 subtle-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Data do Fechamento</label>
                  <input
                    type="date"
                    value={ganhoDataPag}
                    onChange={(e) => setGanhoDataPag(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Forma de Pagamento</label>
                  <select
                    value={ganhoFormaPag}
                    onChange={(e) => setGanhoFormaPag(e.target.value as FormaPagamentoVenda)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="BOLETO">Boleto Bancário</option>
                    <option value="PIX">PIX</option>
                    <option value="CARTAO_CREDITO">Cartão de Crédito</option>
                    <option value="CARTAO_DEBITO">Cartão de Débito</option>
                    <option value="DINHEIRO">Dinheiro</option>
                    <option value="TRANSFERENCIA">Transferência</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Matrícula</label>
                  <select
                    value={ganhoMatriculaStatus}
                    onChange={(e) => setGanhoMatriculaStatus(e.target.value as any)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="PAGO">Paga</option>
                    <option value="PENDENTE">Agendada</option>
                    <option value="ISENTO">Isenta</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Valor Matrícula (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    disabled={ganhoMatriculaStatus === 'ISENTO'}
                    value={ganhoMatriculaValor}
                    onChange={(e) => setGanhoMatriculaValor(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parcelas</label>
                  <input
                    type="number"
                    min="1"
                    max="72"
                    value={ganhoParcelasQtd}
                    onChange={(e) => setGanhoParcelasQtd(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Valor Parcela (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={ganhoValorParcela}
                    onChange={(e) => setGanhoValorParcela(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Material / Outros Custos (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={ganhoMaterialValor}
                    onChange={(e) => setGanhoMaterialValor(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                  <span className="font-bold text-emerald-900">Total do Contrato:</span>
                  <span className="text-base font-black font-mono tabular-nums text-emerald-700">
                    {formatarMoedaBRL(previewContratoTotal)}
                  </span>
                </div>
              </div>

              {/* Integração com Secretaria GUIE */}
              {ganhoModalCard.guie_student_id ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Este card já possui aluno matriculado no GUIE ({ganhoModalCard.guie_turma_nome || 'Turma vinculada'}).
                  </span>
                </div>
              ) : (
                <div className="p-3.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-3">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-indigo-950">
                    <input
                      type="checkbox"
                      checked={enrollInGuie}
                      onChange={(e) => setEnrollInGuie(e.target.checked)}
                      className="rounded border-indigo-300 text-indigo-600"
                    />
                    <span>Efetivar Matrícula Automática na Secretaria do GUIE</span>
                  </label>

                  {enrollInGuie && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Turma de Destino *
                        </label>
                        <select
                          value={selectedClassId}
                          onChange={(e) => setSelectedClassId(e.target.value)}
                          className="w-full p-2 bg-white border border-indigo-200 rounded-xl"
                        >
                          <option value="">Sem turma definida (alocar depois)</option>
                          {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} · {c.courseName} ({c.enrolledStudentIds.length}/{c.maxCapacity})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Dia Vencimento
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          value={selectedDueDay}
                          onChange={(e) =>
                            setSelectedDueDay(Math.max(1, Math.min(31, Number(e.target.value) || 10)))
                          }
                          className="w-full p-2 bg-white border border-indigo-200 rounded-xl font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Observações</label>
                <input
                  type="text"
                  value={ganhoObs}
                  onChange={(e) => setGanhoObs(e.target.value)}
                  placeholder="Detalhes do fechamento ou condição combinada..."
                  className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGanhoModalCard(null)}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{enrollInGuie && !ganhoModalCard.guie_student_id ? 'Confirmar Ganho e Matricular' : 'Confirmar Ganho'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
