import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  DoorOpen,
  Download,
  ExternalLink,
  Play,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Square,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ClassItem,
  Colaborador,
  PedagogicalExecution,
  PontoRecord,
  Room,
  SchoolCalendarEvent,
  SchoolInfo,
  Teacher,
  TeacherSubstitution,
  WorkSchedule,
} from '../../types';
import {
  buildClassroomQrPayload,
  ensureRoomQrToken,
  getEffectivePontoSettings,
  validatePedagogicalQrScan,
} from '../../utils/pontoEngine';
import { formatMinutesHM } from '../../utils/pontoUtils';
import { generateQrCodeDataUrl } from '../../utils/qrCode';
import { ClassroomQrScannerModal } from './ClassroomQrScannerModal';

interface PontoPedagogicoPanelProps {
  colaborador?: Colaborador | null;
  allColaboradores: Colaborador[];
  isManager: boolean;
  rooms: Room[];
  classes: ClassItem[];
  teachers: Teacher[];
  pontos: PontoRecord[];
  executions: PedagogicalExecution[];
  substitutions: TeacherSubstitution[];
  workSchedules: WorkSchedule[];
  events: SchoolCalendarEvent[];
  schoolInfo: SchoolInfo;
  deviceFingerprint: string;
  deviceLabel: string;
  onGenerateRoomQr: (roomId: string, opts?: { rotateVersion?: boolean }) => Room | undefined;
  onOpenClassWithQr: (params: {
    qrInput: string;
    colaboradorId: string;
    classIdOverride?: string;
    deviceFingerprint?: string;
    deviceLabel?: string;
  }) => { ok: boolean; error?: string; execution?: PedagogicalExecution; ponto?: PontoRecord };
  onCloseClass: (params: {
    executionId: string;
    lessonTopic?: string;
    activitiesPerformed?: string;
    pedagogicalOccurrences?: string;
    observations?: string;
    presentStudentsCount?: number;
    absentStudentsCount?: number;
    syncToLessonLog?: boolean;
  }) => { ok: boolean; error?: string; execution?: PedagogicalExecution };
  onCheckForgottenClosings: () => { markedPontoIds: string[]; markedExecutionIds: string[] };
  onRequestContingency?: (opts?: { roomId?: string; reasonHint?: string }) => void;
}

export const PontoPedagogicoPanel: React.FC<PontoPedagogicoPanelProps> = ({
  colaborador,
  allColaboradores,
  isManager,
  rooms,
  classes,
  teachers,
  pontos,
  executions,
  substitutions,
  workSchedules,
  events,
  schoolInfo,
  deviceFingerprint,
  deviceLabel,
  onGenerateRoomQr,
  onOpenClassWithQr,
  onCloseClass,
  onCheckForgottenClosings,
  onRequestContingency,
}) => {
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannedQrInput, setScannedQrInput] = useState('');
  const [selectedClassOverride, setSelectedClassOverride] = useState('');
  const [selectedDocenteId, setSelectedDocenteId] = useState<string>(colaborador?.id || '');

  // Closing lesson form state
  const [closingExecId, setClosingExecId] = useState<string | null>(null);
  const [lessonTopic, setLessonTopic] = useState('');
  const [activitiesPerformed, setActivitiesPerformed] = useState('');
  const [pedagogicalOccurrences, setPedagogicalOccurrences] = useState('');
  const [observations, setObservations] = useState('');
  const [presentStudentsCount, setPresentStudentsCount] = useState<string>('');
  const [absentStudentsCount, setAbsentStudentsCount] = useState<string>('');
  const [syncToLessonLog, setSyncToLessonLog] = useState(true);

  // Room QR data URLs cache
  const [roomQrImages, setRoomQrImages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (colaborador?.id && !selectedDocenteId) {
      setSelectedDocenteId(colaborador.id);
    }
  }, [colaborador?.id, selectedDocenteId]);

  const activeDocente = useMemo(() => {
    if (isManager && selectedDocenteId) {
      return allColaboradores.find((c) => c.id === selectedDocenteId) || colaborador || null;
    }
    return colaborador || null;
  }, [isManager, selectedDocenteId, allColaboradores, colaborador]);

  const settings = useMemo(() => getEffectivePontoSettings(schoolInfo), [schoolInfo]);
  const todayStr = new Date().toISOString().split('T')[0];
  const nowHHMM = useMemo(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  const normalizedRooms = useMemo(() => (rooms || []).map(ensureRoomQrToken), [rooms]);

  useEffect(() => {
    let active = true;
    (async () => {
      const nextMap: Record<string, string> = {};
      for (const rm of normalizedRooms) {
        try {
          const payload = buildClassroomQrPayload(rm);
          nextMap[rm.id] = await generateQrCodeDataUrl(payload, { width: 220, margin: 2 });
        } catch {
          // ignore
        }
      }
      if (active) setRoomQrImages(nextMap);
    })();
    return () => {
      active = false;
    };
  }, [normalizedRooms]);

  const myExecutions = useMemo(() => {
    const base = activeDocente
      ? (executions || []).filter((ex) => ex.colaboradorId === activeDocente.id)
      : executions || [];
    return [...base].sort((a, b) => `${b.date}T${b.openedAt}`.localeCompare(`${a.date}T${a.openedAt}`));
  }, [executions, activeDocente]);

  const openExecution = useMemo(
    () => myExecutions.find((ex) => ex.status === 'aberta'),
    [myExecutions]
  );

  const pendingForgottenExecutions = useMemo(
    () => (executions || []).filter((ex) => ex.status === 'pendente_fechamento'),
    [executions]
  );

  // Live preview of scanned QR
  const qrPreview = useMemo(() => {
    if (!scannedQrInput.trim() || !activeDocente) return null;
    return validatePedagogicalQrScan({
      qrInput: scannedQrInput.trim(),
      colaborador: activeDocente,
      rooms: normalizedRooms,
      classes,
      teachers,
      substitutions,
      existingPontos: pontos,
      existingExecutions: executions,
      workSchedules,
      events,
      date: todayStr,
      currentHHMM: nowHHMM,
      classIdOverride: selectedClassOverride || undefined,
      settings,
    });
  }, [
    scannedQrInput,
    activeDocente,
    normalizedRooms,
    classes,
    teachers,
    substitutions,
    pontos,
    executions,
    workSchedules,
    events,
    todayStr,
    nowHHMM,
    selectedClassOverride,
    settings,
  ]);

  const handleConfirmOpenLesson = () => {
    if (!activeDocente) {
      toast.error('Nenhum docente selecionado ou vinculado.');
      return;
    }
    if (!scannedQrInput.trim()) {
      toast.error('Leia ou informe o QR Code da sala.');
      return;
    }
    const res = onOpenClassWithQr({
      qrInput: scannedQrInput.trim(),
      colaboradorId: activeDocente.id,
      classIdOverride: selectedClassOverride || undefined,
      deviceFingerprint,
      deviceLabel,
    });
    if (!res.ok) {
      toast.error(res.error || 'Falha ao abrir aula pelo QR Code.');
      return;
    }
    toast.success(
      `Aula aberta com sucesso na ${res.execution?.roomName} (${res.execution?.className}) às ${res.execution?.openedAt}.`
    );
    setScannedQrInput('');
    setSelectedClassOverride('');
  };

  const handleCloseLessonSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = closingExecId || openExecution?.id;
    if (!targetId) return;

    const res = onCloseClass({
      executionId: targetId,
      lessonTopic,
      activitiesPerformed,
      pedagogicalOccurrences,
      observations,
      presentStudentsCount: presentStudentsCount !== '' ? Number(presentStudentsCount) : undefined,
      absentStudentsCount: absentStudentsCount !== '' ? Number(absentStudentsCount) : undefined,
      syncToLessonLog,
    });

    if (!res.ok) {
      toast.error(res.error || 'Preencha os campos obrigatórios para encerrar a aula.');
      return;
    }

    toast.success(`Aula encerrada com sucesso (${res.execution?.durationMinutes || 0} min registrados).`);
    setClosingExecId(null);
    setLessonTopic('');
    setActivitiesPerformed('');
    setPedagogicalOccurrences('');
    setObservations('');
    setPresentStudentsCount('');
    setAbsentStudentsCount('');
  };

  const printRoomPlaque = (room: Room) => {
    const imgUrl = roomQrImages[room.id];
    const payload = buildClassroomQrPayload(room);
    if (!imgUrl) return;
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>Placa QR - ${room.name}</title>
<style>
  body { font-family: system-ui, sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; background:#f8fafc; }
  .card { border:3px solid #0f172a; border-radius:24px; padding:32px; text-align:center; width:360px; background:#fff; }
  h1 { font-size:24px; margin:0 0 6px; color:#0f172a; }
  p { font-size:13px; color:#475569; margin:4px 0; }
  img { width:240px; height:240px; margin:16px auto; display:block; }
  .code { font-family:monospace; font-size:11px; background:#f1f5f9; padding:8px; border-radius:8px; word-break:break-all; color:#334155; }
  .tag { display:inline-block; background:#059669; color:#fff; font-weight:700; font-size:11px; padding:4px 12px; border-radius:999px; margin-bottom:10px; }
</style>
</head>
<body>
  <div class="card">
    <div class="tag">PONTO PEDAGÓGICO • GUIE</div>
    <h1>${room.name}</h1>
    <p>${room.unitName || 'Unidade Principal'} • Capacidade ${room.capacity} lugares</p>
    <img src="${imgUrl}" alt="QR ${room.name}" />
    <p><strong>Leia dentro do app GUIE autenticado</strong> para abrir e encerrar sua aula.</p>
    <div class="code">${payload}</div>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
  };

  return (
    <div className="space-y-6">
      {/* Header do Ponto Pedagógico */}
      <div className="rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 p-6 text-white shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 px-3 py-1 text-[11px] font-bold text-indigo-200">
              <QrCode className="h-3.5 w-3.5" />
              Ponto Pedagógico • QR Code por Sala
            </div>
            <h2 className="text-xl font-black tracking-tight">
              Abertura e Encerramento de Aulas em Sala
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              Exclusivo para execução docente (CLT mensalista, CLT horista, freelancer e substitutos habilitados). O QR Code é validado dentro da sessão autenticada do GUIE.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isManager && (
              <select
                value={selectedDocenteId}
                onChange={(e) => setSelectedDocenteId(e.target.value)}
                className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white focus:outline-none"
              >
                {allColaboradores.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-900">
                    {c.name} ({c.jobTitle})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              disabled={!activeDocente}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:bg-emerald-400 transition disabled:opacity-50"
            >
              <QrCode className="h-4 w-4" />
              Escanear QR da Sala
            </button>
            <button
              type="button"
              onClick={() => {
                const res = onCheckForgottenClosings();
                if (res.markedExecutionIds.length === 0 && res.markedPontoIds.length === 0) {
                  toast.info('Nenhuma aula ou turno pendente de fechamento fora da tolerância.');
                } else {
                  toast.warning(
                    `${res.markedPontoIds.length} registro(s) marcado(s) como pendente_fechamento (sem inventar horário de saída).`
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Verificar Esquecimentos
            </button>
          </div>
        </div>
      </div>

      {/* Aula atualmente aberta */}
      {openExecution && (
        <div className="rounded-3xl border-2 border-emerald-400 bg-emerald-50/70 p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                    Aula em Andamento
                  </span>
                  {openExecution.isSubstitute && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-300">
                      Substituição aprovada (Titular: {openExecution.expectedTeacherName})
                    </span>
                  )}
                </div>
                <h3 className="text-base font-black text-slate-900 mt-1">
                  {openExecution.className} • {openExecution.roomName}
                </h3>
                <p className="text-xs text-slate-600">
                  Docente: <strong>{openExecution.colaboradorNome}</strong> • Aberta às{' '}
                  <strong className="font-mono">{openExecution.openedAt}</strong>
                  {openExecution.scheduledStartTime && (
                    <> (Previsto: {openExecution.scheduledStartTime}–{openExecution.scheduledEndTime || '--:--'})</>
                  )}
                </p>
              </div>
            </div>

            {closingExecId !== openExecution.id && (
              <button
                type="button"
                onClick={() => setClosingExecId(openExecution.id)}
                className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-xs font-black text-white shadow hover:bg-rose-700 transition"
              >
                <Square className="h-4 w-4" />
                Encerrar Aula & Registrar Diário
              </button>
            )}
          </div>

          {closingExecId === openExecution.id && (
            <form
              onSubmit={handleCloseLessonSubmit}
              className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900">
                  Encerramento da Execução da Aula
                </h4>
                <span className="text-[11px] font-semibold text-slate-500">
                  Campos obrigatórios configurados pela direção
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Conteúdo / Tema Ministrado {settings.pedagogicalRequiredFields.requireLessonSummary && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    type="text"
                    value={lessonTopic}
                    onChange={(e) => setLessonTopic(e.target.value)}
                    placeholder="Ex: Módulo 2 — Planilhas Financeiras e Fórmulas"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Atividades Realizadas {settings.pedagogicalRequiredFields.requireActivities && <span className="text-rose-600">*</span>}
                  </label>
                  <textarea
                    rows={2}
                    value={activitiesPerformed}
                    onChange={(e) => setActivitiesPerformed(e.target.value)}
                    placeholder="Exercícios práticos, dinâmica em grupo..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ocorrências da Aula {settings.pedagogicalRequiredFields.requireOccurrences && <span className="text-rose-600">*</span>}
                  </label>
                  <textarea
                    rows={2}
                    value={pedagogicalOccurrences}
                    onChange={(e) => setPedagogicalOccurrences(e.target.value)}
                    placeholder="Comportamento, dúvidas recorrentes, infraestrutura..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alunos Presentes {settings.pedagogicalRequiredFields.requireStudentAttendance && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={presentStudentsCount}
                    onChange={(e) => setPresentStudentsCount(e.target.value)}
                    placeholder="Qtd. presentes"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Alunos Ausentes
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={absentStudentsCount}
                    onChange={(e) => setAbsentStudentsCount(e.target.value)}
                    placeholder="Qtd. ausentes"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Observações Gerais {settings.pedagogicalRequiredFields.requireObservations && <span className="text-rose-600">*</span>}
                  </label>
                  <input
                    type="text"
                    value={observations}
                    onChange={(e) => setObservations(e.target.value)}
                    placeholder="Notas adicionais para coordenação pedagógica"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={syncToLessonLog}
                  onChange={(e) => setSyncToLessonLog(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Registrar automaticamente também no Diário de Aulas da turma
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClosingExecId(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-black text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Encerramento da Aula
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Abertura manual via código / conferência QR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <DoorOpen className="h-4 w-4 text-indigo-600" />
              Validação de QR Code da Sala
            </h3>
            <span className="text-[11px] font-semibold text-slate-500">
              Data: {todayStr} • {nowHHMM}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={scannedQrInput}
              onChange={(e) => setScannedQrInput(e.target.value)}
              placeholder="Escaneie com a câmera ou cole o código/token da sala..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" />
              Abrir Câmera
            </button>
            {onRequestContingency && (
              <button
                type="button"
                onClick={() => onRequestContingency()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 whitespace-nowrap transition"
                title="Use se o QR da sala, câmera ou internet falhar"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Contingência
              </button>
            )}
          </div>

          {normalizedRooms.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 mr-1">Seleção rápida de sala (teste/admin):</span>
              {normalizedRooms.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => setScannedQrInput(buildClassroomQrPayload(rm))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition"
                >
                  {rm.name}
                </button>
              ))}
            </div>
          )}

          {qrPreview && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                qrPreview.allowed
                  ? 'border-emerald-300 bg-emerald-50/70'
                  : 'border-rose-300 bg-rose-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                      qrPreview.allowed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                    }`}
                  >
                    {qrPreview.allowed ? 'Aula Validada para Abertura' : qrPreview.errorCode || 'Bloqueado'}
                  </span>
                  {qrPreview.room && (
                    <p className="text-xs font-bold text-slate-900 mt-1.5">
                      Sala: {qrPreview.room.name} ({qrPreview.room.unitName || 'Unidade Principal'})
                    </p>
                  )}
                  {qrPreview.classItem && (
                    <p className="text-xs text-slate-700">
                      Turma: <strong>{qrPreview.classItem.name}</strong> • Horário:{' '}
                      {qrPreview.classItem.scheduleTime} • Titular: {qrPreview.classItem.teacherName}
                    </p>
                  )}
                  {qrPreview.isSubstitute && (
                    <p className="text-xs font-bold text-amber-700 mt-1">
                      Substituição autorizada detectada para esta aula.
                    </p>
                  )}
                  {!qrPreview.allowed && qrPreview.reason && (
                    <div className="mt-1 space-y-2">
                      <p className="text-xs font-semibold text-rose-800">{qrPreview.reason}</p>
                      {onRequestContingency && (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestContingency({
                              roomId: qrPreview.room?.id,
                              reasonHint: qrPreview.reason,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-amber-400 transition"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Abrir Aula em Contingência Manual
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {qrPreview.allowed && (
                <button
                  type="button"
                  onClick={handleConfirmOpenLesson}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow hover:bg-emerald-700 transition"
                >
                  <Play className="h-4 w-4" />
                  Confirmar Abertura da Aula Agora
                </button>
              )}
            </div>
          )}
        </div>

        {/* Pendências de fechamento sem saída inventada */}
        <div className="lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Pendências de Fechamento Docente ({pendingForgottenExecutions.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Aulas abertas cujo horário previsto expirou sem encerramento permanecem marcadas como{' '}
            <code className="font-mono text-amber-700">pendente_fechamento</code> — o GUIE nunca inventa horário de saída.
          </p>

          {pendingForgottenExecutions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Nenhuma aula pendente de fechamento no momento.
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {pendingForgottenExecutions.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{ex.className}</span>
                    <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      Sem Saída
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {ex.colaboradorNome} • {ex.roomName} • Aberta às {ex.openedAt} ({ex.date})
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Placas QR Code das Salas (Visão Administrativa / Secretaria) */}
      {isManager && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <QrCode className="h-4 w-4 text-indigo-600" />
                QR Codes Vinculados às Salas ({normalizedRooms.length})
              </h3>
              <p className="text-xs text-slate-500">
                Cada placa está vinculada diretamente ao cadastro oficial de Salas do GUIE. Reemita o token se precisar invalidar uma placa antiga.
              </p>
            </div>
          </div>

          {normalizedRooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              Nenhuma sala cadastrada em Secretaria &rarr; Salas. Cadastre as salas primeiro para gerar seus QR Codes.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {normalizedRooms.map((room) => (
                <div
                  key={room.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-slate-900">{room.name}</h4>
                      <p className="text-[11px] text-slate-500">
                        {room.unitName || 'Unidade Principal'} • Cap. {room.capacity} • v{room.qrVersion || 1}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        room.qrEnabled !== false
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {room.qrEnabled !== false ? 'Ativo' : 'Desativado'}
                    </span>
                  </div>

                  {roomQrImages[room.id] && (
                    <div className="flex justify-center rounded-xl bg-white p-3 border border-slate-200">
                      <img
                        src={roomQrImages[room.id]}
                        alt={`QR ${room.name}`}
                        className="h-36 w-36 object-contain"
                      />
                    </div>
                  )}

                  <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[10px] font-mono text-slate-600 break-all">
                    {buildClassroomQrPayload(room)}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => printRoomPlaque(room)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-[11px] font-bold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir Placa
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onGenerateRoomQr(room.id, { rotateVersion: true });
                        toast.success(`Novo token QR gerado para ${room.name}.`);
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      title="Reemitir/rotacionar token QR desta sala"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Girar Token
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Histórico recente de aulas executadas */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Clock className="h-4 w-4 text-indigo-600" />
          Execuções Pedagógicas Registradas ({myExecutions.length})
        </h3>
        {myExecutions.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Nenhuma aula registrada via QR Code até o momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Docente</th>
                  <th className="py-2 pr-3">Sala / Turma</th>
                  <th className="py-2 pr-3">Abertura / Saída</th>
                  <th className="py-2 pr-3">Duração</th>
                  <th className="py-2 pr-3">Tema / Presença</th>
                  <th className="py-2">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myExecutions.slice(0, 30).map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono">{ex.date}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {ex.colaboradorNome}
                      {ex.isSubstitute && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          Substituto
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="font-bold">{ex.className}</span>
                      <span className="block text-[11px] text-slate-500">{ex.roomName}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      {ex.openedAt} &rarr; {ex.closedAt || '--:--'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-slate-800">
                      {ex.durationMinutes > 0 ? formatMinutesHM(ex.durationMinutes) : '—'}
                    </td>
                    <td className="py-2.5 pr-3 max-w-xs">
                      <span className="block truncate font-medium text-slate-800">
                        {ex.lessonTopic || '—'}
                      </span>
                      {ex.presentStudentsCount !== undefined && (
                        <span className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Users className="h-3 w-3" /> {ex.presentStudentsCount} presentes
                        </span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            ex.status === 'encerrada'
                              ? 'bg-emerald-100 text-emerald-700'
                              : ex.status === 'pendente_fechamento'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {ex.status === 'encerrada'
                            ? 'Encerrada'
                            : ex.status === 'pendente_fechamento'
                            ? 'Pendente Fechamento'
                            : 'Aberta'}
                        </span>
                        {(ex.registrationOrigin === 'contingencia_manual' ||
                          ex.registrationOrigin === 'offline_manual') && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            Contingência
                          </span>
                        )}
                        {ex.syncStatus === 'pendente_sync' && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            Pendente Sync
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ClassroomQrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(val) => {
          setScannerOpen(false);
          setScannedQrInput(val);
        }}
      />
    </div>
  );
};
