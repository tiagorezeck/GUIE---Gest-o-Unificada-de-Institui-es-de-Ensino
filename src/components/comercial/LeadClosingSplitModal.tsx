import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  DollarSign,
  Percent,
  Plus,
  ShieldCheck,
  Split,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  ClassItem,
  Colaborador,
  Course,
  Lead,
  SaleParticipantSplit,
  UserAccount,
  UserProfile,
} from '../../types';

export interface LeadClosingConfirmPayload {
  leadId: string;
  closedValue: number;
  splits: SaleParticipantSplit[];
  enrollNow: boolean;
  classId?: string;
}

interface LeadClosingSplitModalProps {
  isOpen: boolean;
  lead: Lead | null;
  classes: ClassItem[];
  courses: Course[];
  colaboradores: Colaborador[];
  userAccounts?: UserAccount[];
  currentUser?: UserProfile;
  initialEnrollChecked?: boolean;
  onClose: () => void;
  onConfirm: (payload: LeadClosingConfirmPayload) => void;
}

interface CandidatePerson {
  key: string;
  colaboradorId?: string;
  name: string;
  roleLabel: string;
  isActiveUser: boolean;
  isLeadOwner: boolean;
}

const normalizeName = (val?: string) =>
  String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const ROLE_LABELS: Record<string, string> = {
  master: 'Direção / Master',
  diretor: 'Diretor(a)',
  socio: 'Sócio(a)',
  comercial: 'Comercial',
  secretaria: 'Secretaria',
  marketing: 'Marketing',
  professor: 'Professor(a)',
  instrutor: 'Instrutor(a)',
  freelancer: 'Freelancer',
  limpeza: 'Apoio',
};

export const LeadClosingSplitModal: React.FC<LeadClosingSplitModalProps> = ({
  isOpen,
  lead,
  classes,
  courses,
  colaboradores,
  userAccounts = [],
  currentUser,
  initialEnrollChecked = true,
  onClose,
  onConfirm,
}) => {
  const [shareMode, setShareMode] = useState<'percent' | 'amount'>('percent');
  const [closedValue, setClosedValue] = useState<number>(0);
  const [splits, setSplits] = useState<SaleParticipantSplit[]>([]);
  const [enrollNow, setEnrollNow] = useState<boolean>(true);
  const [targetClassId, setTargetClassId] = useState<string>('');
  const [customParticipantName, setCustomParticipantName] = useState<string>('');

  const isDirectorOrAdminLogin = useMemo(() => {
    if (!currentUser) return false;
    const allRoles = [currentUser.role, ...(currentUser.secondaryRoles || [])];
    return allRoles.some((r) => r === 'master' || r === 'diretor' || r === 'socio');
  }, [currentUser]);

  // Build unified candidate list from active colaboradores + active staff userAccounts + currentUser + lead owner
  const candidates = useMemo<CandidatePerson[]>(() => {
    const map = new Map<string, CandidatePerson>();
    const activeNorm = normalizeName(currentUser?.name);
    const leadOwnerNorm = normalizeName(lead?.assignedTo);

    // 1. Active Colaboradores
    colaboradores
      .filter((c) => c.status !== 'Desligado' && c.name?.trim())
      .forEach((c) => {
        const norm = normalizeName(c.name);
        if (!norm) return;
        const primaryRole = c.jobTitle || (c.role ? ROLE_LABELS[c.role] : '') || c.department || 'Equipe';
        map.set(norm, {
          key: c.id,
          colaboradorId: c.id,
          name: c.name.trim(),
          roleLabel: primaryRole,
          isActiveUser: Boolean(
            (currentUser?.colaboradorId && currentUser.colaboradorId === c.id) ||
              (activeNorm && norm === activeNorm)
          ),
          isLeadOwner: Boolean(leadOwnerNorm && norm === leadOwnerNorm),
        });
      });

    // 2. Active Staff UserAccounts
    userAccounts
      .filter(
        (u) =>
          u.status === 'ativo' &&
          u.role !== 'aluno' &&
          u.role !== 'familia' &&
          u.name?.trim()
      )
      .forEach((u) => {
        const norm = normalizeName(u.name);
        if (!norm) return;
        const existing = map.get(norm);
        if (existing) {
          if (!existing.colaboradorId && u.colaboradorId) {
            existing.colaboradorId = u.colaboradorId;
          }
          if (u.id === currentUser?.id) existing.isActiveUser = true;
          return;
        }
        map.set(norm, {
          key: `usr-${u.id}`,
          colaboradorId: u.colaboradorId,
          name: u.name.trim(),
          roleLabel: ROLE_LABELS[u.role] || u.role,
          isActiveUser: Boolean(u.id === currentUser?.id || (activeNorm && norm === activeNorm)),
          isLeadOwner: Boolean(leadOwnerNorm && norm === leadOwnerNorm),
        });
      });

    // 3. Ensure active logged-in user is always selectable
    if (currentUser?.name?.trim()) {
      const norm = normalizeName(currentUser.name);
      if (!map.has(norm)) {
        map.set(norm, {
          key: `cur-${currentUser.id}`,
          colaboradorId: currentUser.colaboradorId,
          name: currentUser.name.trim(),
          roleLabel: ROLE_LABELS[currentUser.role] || currentUser.role,
          isActiveUser: true,
          isLeadOwner: Boolean(leadOwnerNorm && norm === leadOwnerNorm),
        });
      }
    }

    // 4. Ensure lead.assignedTo is selectable if custom
    if (lead?.assignedTo?.trim() && lead.assignedTo.trim() !== 'Geral') {
      const norm = normalizeName(lead.assignedTo);
      if (!map.has(norm)) {
        map.set(norm, {
          key: `lead-owner-${norm}`,
          name: lead.assignedTo.trim(),
          roleLabel: 'Consultor do Lead',
          isActiveUser: Boolean(activeNorm && norm === activeNorm),
          isLeadOwner: true,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.isActiveUser !== b.isActiveUser) return a.isActiveUser ? -1 : 1;
      if (a.isLeadOwner !== b.isLeadOwner) return a.isLeadOwner ? -1 : 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }, [colaboradores, userAccounts, currentUser, lead]);

  // Hydrate modal state whenever opened or lead changes
  useEffect(() => {
    if (!isOpen || !lead) return;

    const matchedCourse = courses.find(
      (c) => normalizeName(c.name) === normalizeName(lead.courseOfInterest)
    );
    const defaultVal =
      lead.closedValue && lead.closedValue > 0
        ? lead.closedValue
        : lead.estimatedValue && lead.estimatedValue > 0
        ? lead.estimatedValue
        : matchedCourse
        ? Number((matchedCourse.monthlyFee * (matchedCourse.durationMonths || 12)).toFixed(2))
        : 0;
    setClosedValue(defaultVal);

    // Default matching class
    const matchedClass = classes.find(
      (cls) => normalizeName(cls.courseName) === normalizeName(lead.courseOfInterest)
    );
    setTargetClassId(matchedClass?.id || classes[0]?.id || '');

    // Enrollment toggle
    setEnrollNow(lead.convertedStudentId ? false : initialEnrollChecked);

    // Hydrate splits
    if (lead.closingSplits && lead.closingSplits.length > 0) {
      const firstMode = lead.closingSplits[0].shareType || 'percent';
      setShareMode(firstMode);
      setSplits(
        lead.closingSplits.map((s) => ({
          ...s,
          shareType: firstMode,
        }))
      );
    } else {
      setShareMode('percent');
      const activeUserCandidate =
        candidates.find((c) => c.isActiveUser) ||
        candidates.find((c) => c.isLeadOwner) ||
        candidates[0];

      if (activeUserCandidate) {
        setSplits([
          {
            colaboradorId: activeUserCandidate.colaboradorId,
            name: activeUserCandidate.name,
            shareType: 'percent',
            value: 100,
            computedPercent: 100,
            computedAmount: defaultVal,
          },
        ]);
      } else {
        setSplits([
          {
            name: currentUser?.name || lead.assignedTo || 'Equipe Comercial',
            shareType: 'percent',
            value: 100,
            computedPercent: 100,
            computedAmount: defaultVal,
          },
        ]);
      }
    }
    setCustomParticipantName('');
  }, [isOpen, lead?.id]);

  if (!isOpen || !lead) return null;

  const totalRawValue = splits.reduce((acc, s) => acc + (Number(s.value) || 0), 0);

  const normalizedSplits: SaleParticipantSplit[] = splits.map((s) => {
    const val = Math.max(0, Number(s.value) || 0);
    if (shareMode === 'percent') {
      const pct = Number(val.toFixed(2));
      const amt = Number(((closedValue * pct) / 100).toFixed(2));
      return {
        ...s,
        shareType: 'percent',
        value: pct,
        computedPercent: pct,
        computedAmount: amt,
      };
    } else {
      const amt = Number(val.toFixed(2));
      const pct =
        closedValue > 0
          ? Number(((amt / closedValue) * 100).toFixed(2))
          : splits.length > 0
          ? Number((100 / splits.length).toFixed(2))
          : 0;
      return {
        ...s,
        shareType: 'amount',
        value: amt,
        computedPercent: pct,
        computedAmount: amt,
      };
    }
  });

  const isSplitValid =
    splits.length > 0 &&
    (shareMode === 'percent'
      ? Math.abs(totalRawValue - 100) <= 0.05
      : closedValue > 0
      ? Math.abs(totalRawValue - closedValue) <= 0.05
      : totalRawValue >= 0);

  const canConfirm =
    isSplitValid && (!enrollNow || Boolean(targetClassId) || classes.length === 0);

  const handleModeSwitch = (nextMode: 'percent' | 'amount') => {
    if (nextMode === shareMode) return;
    const nextSplits: SaleParticipantSplit[] = splits.map((s) => {
      const val = Math.max(0, Number(s.value) || 0);
      if (nextMode === 'amount') {
        const amt = Number(((closedValue * val) / 100).toFixed(2));
        return {
          ...s,
          shareType: 'amount',
          value: amt,
          computedPercent: val,
          computedAmount: amt,
        };
      } else {
        const pct =
          closedValue > 0
            ? Number(((val / closedValue) * 100).toFixed(2))
            : Number((100 / Math.max(1, splits.length)).toFixed(2));
        return {
          ...s,
          shareType: 'percent',
          value: pct,
          computedPercent: pct,
          computedAmount: val,
        };
      }
    });
    setShareMode(nextMode);
    setSplits(nextSplits);
  };

  const handleDivideEqually = (targetSplits?: SaleParticipantSplit[]) => {
    const list = targetSplits || splits;
    if (list.length === 0) return;
    if (shareMode === 'percent') {
      const base = Math.floor((10000 / list.length)) / 100;
      const remainder = Number((100 - base * list.length).toFixed(2));
      setSplits(
        list.map((s, idx) => {
          const pct = idx === 0 ? Number((base + remainder).toFixed(2)) : base;
          return {
            ...s,
            shareType: 'percent',
            value: pct,
            computedPercent: pct,
            computedAmount: Number(((closedValue * pct) / 100).toFixed(2)),
          };
        })
      );
    } else {
      const base = Math.floor((closedValue * 100) / list.length) / 100;
      const remainder = Number((closedValue - base * list.length).toFixed(2));
      setSplits(
        list.map((s, idx) => {
          const amt = idx === 0 ? Number((base + remainder).toFixed(2)) : base;
          const pct = closedValue > 0 ? Number(((amt / closedValue) * 100).toFixed(2)) : 0;
          return {
            ...s,
            shareType: 'amount',
            value: amt,
            computedPercent: pct,
            computedAmount: amt,
          };
        })
      );
    }
  };

  const isPersonSelected = (person: CandidatePerson) => {
    const pNorm = normalizeName(person.name);
    return splits.some(
      (s) =>
        (person.colaboradorId && s.colaboradorId === person.colaboradorId) ||
        normalizeName(s.name) === pNorm
    );
  };

  const toggleCandidate = (person: CandidatePerson) => {
    const pNorm = normalizeName(person.name);
    const exists = isPersonSelected(person);
    if (exists) {
      if (splits.length <= 1) return; // keep at least 1 closer
      const next = splits.filter(
        (s) =>
          !(
            (person.colaboradorId && s.colaboradorId === person.colaboradorId) ||
            normalizeName(s.name) === pNorm
          )
      );
      setSplits(next);
    } else {
      const added: SaleParticipantSplit = {
        colaboradorId: person.colaboradorId,
        name: person.name,
        shareType: shareMode,
        value: 0,
        computedPercent: 0,
        computedAmount: 0,
      };
      const next = [...splits, added];
      // If current single participant had 100% / full value, leave or let user adjust; if only 1 before and user adds 2nd, auto-split 50/50 if they want? Better: keep existing & if user clicks "Dividir igualmente" or edits, or auto-split equally only if adding with 0! Actually setting new one to remaining (if any) or 0 is intuitive, and showing "Dividir igualmente" right next to it is super clear!
      const currentSum = splits.reduce((a, b) => a + (Number(b.value) || 0), 0);
      const targetMax = shareMode === 'percent' ? 100 : closedValue;
      const remaining = Math.max(0, Number((targetMax - currentSum).toFixed(2)));
      added.value = remaining;
      setSplits(next);
    }
  };

  const handleAddCustomParticipant = () => {
    const trimmed = customParticipantName.trim();
    if (!trimmed) return;
    const norm = normalizeName(trimmed);
    if (splits.some((s) => normalizeName(s.name) === norm)) {
      setCustomParticipantName('');
      return;
    }
    const currentSum = splits.reduce((a, b) => a + (Number(b.value) || 0), 0);
    const targetMax = shareMode === 'percent' ? 100 : closedValue;
    const remaining = Math.max(0, Number((targetMax - currentSum).toFixed(2)));

    setSplits((prev) => [
      ...prev,
      {
        name: trimmed,
        shareType: shareMode,
        value: remaining,
      },
    ]);
    setCustomParticipantName('');
  };

  const handleUpdateSplitValue = (index: number, raw: string) => {
    const parsed = Math.max(0, Number(raw.replace(',', '.')) || 0);
    setSplits((prev) =>
      prev.map((item, i) => (i === index ? { ...item, value: parsed } : item))
    );
  };

  const handleRemoveSplit = (index: number) => {
    if (splits.length <= 1) return;
    setSplits((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    onConfirm({
      leadId: lead.id,
      closedValue: Number(closedValue.toFixed(2)),
      splits: normalizedSplits,
      enrollNow: lead.convertedStudentId ? false : enrollNow,
      classId: !lead.convertedStudentId && enrollNow ? targetClassId : undefined,
    });
  };

  const diffValue =
    shareMode === 'percent'
      ? Number((100 - totalRawValue).toFixed(2))
      : Number((closedValue - totalRawValue).toFixed(2));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">
                {lead.stage === 'matriculado'
                  ? 'Fechamento de Venda & Divisão de Comissão'
                  : 'Fechar Lead (Ganho) & Registrar Vendedores'}
              </h3>
              <p className="text-xs text-emerald-300 font-medium">
                {lead.name} • {lead.courseOfInterest}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Resumo do Lead e Valor Fechado */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-200">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                Aluno / Lead Ganho
              </span>
              <p className="font-bold text-slate-900 text-sm">{lead.name}</p>
              <p className="text-[11px] text-slate-600">
                {lead.phone} {lead.email ? `• ${lead.email}` : ''}
              </p>
              <p className="text-[11px] font-semibold text-indigo-700">
                Curso: {lead.courseOfInterest}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-emerald-800 block">
                Valor Fechado da Venda (R$) *
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 font-bold text-slate-500">R$</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={closedValue}
                  onChange={(e) => setClosedValue(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-emerald-300 rounded-xl font-mono font-black text-sm text-emerald-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>
              <p className="text-[10px] text-emerald-700">
                Usado para cálculo automático de comissões e divisão de fatia.
              </p>
            </div>
          </div>

          {/* Alerta contextual para Diretor / Admin */}
          <div
            className={`p-3 rounded-xl border flex items-start gap-2.5 ${
              isDirectorOrAdminLogin
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <ShieldCheck
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isDirectorOrAdminLogin ? 'text-indigo-600' : 'text-slate-500'
              }`}
            />
            <div className="space-y-0.5 leading-snug">
              <p className="font-bold">
                {isDirectorOrAdminLogin
                  ? `Login ativo: ${currentUser?.name} (Diretoria / Admin)`
                  : `Login ativo: ${currentUser?.name || lead.assignedTo || 'Equipe Comercial'}`}
              </p>
              <p className="text-[11px] opacity-85">
                {isDirectorOrAdminLogin
                  ? 'Como a venda está sendo lançada pelo login da Diretoria/Admin, marque todos os envolvidos que participaram do fechamento e informe a fatia (% ou R$) de cada um.'
                  : 'O login ativo entra automaticamente como responsável principal. Caso outro colaborador tenha ajudado a fechar, marque todos os envolvidos e defina a fatia de cada um.'}
              </p>
            </div>
          </div>

          {/* Seleção de Envolvidos */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-slate-800 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>Quem fechou esta venda? (Marque 1 ou mais envolvidos)</span>
              </label>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('percent')}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition ${
                      shareMode === 'percent'
                        ? 'bg-white text-indigo-600 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Percent className="w-3 h-3" />
                    <span>Fatia em %</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('amount')}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition ${
                      shareMode === 'amount'
                        ? 'bg-white text-emerald-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <DollarSign className="w-3 h-3" />
                    <span>Fatia em R$</span>
                  </button>
                </div>

                {splits.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDivideEqually()}
                    className="px-2.5 py-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[10.5px] flex items-center gap-1 transition"
                  >
                    <Split className="w-3 h-3" />
                    <span>Dividir igualmente</span>
                  </button>
                )}
              </div>
            </div>

            {/* Grade de Colaboradores / Usuários para marcar */}
            <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200 max-h-36 overflow-y-auto subtle-scrollbar">
              {candidates.map((person) => {
                const selected = isPersonSelected(person);
                return (
                  <button
                    key={person.key}
                    type="button"
                    onClick={() => toggleCandidate(person)}
                    className={`px-2.5 py-1.5 rounded-xl border text-left transition flex items-center gap-1.5 ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] font-black border ${
                        selected
                          ? 'bg-white text-indigo-600 border-white'
                          : 'border-slate-300 bg-slate-50'
                      }`}
                    >
                      {selected ? '✓' : ''}
                    </span>
                    <span className="font-bold text-[11px]">{person.name}</span>
                    {person.isActiveUser && (
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-black uppercase ${
                          selected
                            ? 'bg-indigo-500 text-white'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        Login ativo
                      </span>
                    )}
                    {!person.isActiveUser && person.isLeadOwner && (
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-bold ${
                          selected ? 'bg-indigo-500 text-white' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Lead
                      </span>
                    )}
                    <span
                      className={`text-[9.5px] ${
                        selected ? 'text-indigo-100' : 'text-slate-400'
                      }`}
                    >
                      • {person.roleLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Adicionar participante avulso */}
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Outro envolvido não listado? Digite o nome e clique em +"
                value={customParticipantName}
                onChange={(e) => setCustomParticipantName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomParticipant();
                  }
                }}
                className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] focus:ring-1 focus:ring-indigo-500 outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomParticipant}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-bold text-[11px] flex items-center gap-1 transition"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Adicionar</span>
              </button>
            </div>
          </div>

          {/* Lista de Fatias por Envolvido */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span>Distribuição da Venda ({splits.length} {splits.length === 1 ? 'envolvido' : 'envolvidos'})</span>
              </span>
              <span className="text-[10.5px] font-mono text-slate-500">
                {shareMode === 'percent' ? 'Soma deve totalizar 100%' : `Soma deve totalizar R$ ${closedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
              </span>
            </div>

            <div className="space-y-2">
              {normalizedSplits.map((split, idx) => {
                const isActive =
                  currentUser?.name && normalizeName(currentUser.name) === normalizeName(split.name);
                return (
                  <div
                    key={`${split.colaboradorId || split.name}-${idx}`}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-700 font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 truncate">{split.name}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[9px] font-black uppercase">
                              Login ativo
                            </span>
                          )}
                        </div>
                        <span className="text-[10.5px] text-slate-500 font-mono block">
                          {shareMode === 'percent'
                            ? `Equivale a R$ ${(split.computedAmount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                            : `Equivale a ${(split.computedPercent || 0).toFixed(1)}% da venda`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative w-32">
                        <span className="absolute left-2.5 top-2 text-[11px] font-bold text-slate-400">
                          {shareMode === 'percent' ? '%' : 'R$'}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={shareMode === 'percent' ? 100 : undefined}
                          step="0.01"
                          value={splits[idx]?.value ?? 0}
                          onChange={(e) => handleUpdateSplitValue(idx, e.target.value)}
                          className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-slate-900 text-right focus:ring-1 focus:ring-indigo-500 outline-none"
                        />
                      </div>

                      {splits.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSplit(idx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                          title="Remover participante"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Validador de soma */}
            <div
              className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold ${
                isSplitValid
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {isSplitValid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                )}
                <span>
                  {shareMode === 'percent'
                    ? `Total alocado: ${totalRawValue.toFixed(1)}% de 100%`
                    : `Total alocado: R$ ${totalRawValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} de R$ ${closedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                </span>
              </div>

              {!isSplitValid && (
                <div className="flex items-center gap-2">
                  <span>
                    {diffValue > 0
                      ? shareMode === 'percent'
                        ? `Faltam ${diffValue.toFixed(1)}%`
                        : `Faltam R$ ${diffValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                      : shareMode === 'percent'
                      ? `Excedeu ${Math.abs(diffValue).toFixed(1)}%`
                      : `Excedeu R$ ${Math.abs(diffValue).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDivideEqually()}
                    className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold transition"
                  >
                    Ajustar igualmente
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Integração com Secretaria */}
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
            {lead.convertedStudentId ? (
              <div className="flex items-center gap-2 text-emerald-700 font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Este lead já está matriculado na Secretaria. A confirmação atualizará os vendedores e a divisão no contrato e nas comissões.
                </span>
              </div>
            ) : (
              <>
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enrollNow}
                    onChange={(e) => setEnrollNow(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-emerald-600 border-slate-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">
                      Efetivar matrícula na Secretaria agora
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      Cria automaticamente o aluno na Secretaria, gera o contrato educacional com esta divisão de venda e emite os primeiros boletos.
                    </span>
                  </div>
                </label>

                {enrollNow && (
                  <div className="pt-1">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Selecione a Turma de Destino *
                    </label>
                    <select
                      value={targetClassId}
                      onChange={(e) => setTargetClassId(e.target.value)}
                      required={enrollNow && classes.length > 0}
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl focus:ring-1 focus:ring-emerald-500 font-medium text-slate-800"
                    >
                      {classes.length === 0 ? (
                        <option value="">Nenhuma turma cadastrada</option>
                      ) : (
                        classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} - {c.courseName} ({c.scheduleDays.join(', ')} {c.scheduleTime})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canConfirm}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {lead.convertedStudentId
                  ? 'Salvar Divisão da Venda'
                  : enrollNow
                  ? 'Confirmar Ganho & Matricular'
                  : 'Confirmar Venda (Ganho)'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
