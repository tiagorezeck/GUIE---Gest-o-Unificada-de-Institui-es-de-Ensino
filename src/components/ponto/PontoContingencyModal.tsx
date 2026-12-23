import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, ShieldAlert, WifiOff, X } from 'lucide-react';
import { ClassItem, Room } from '../../types';

const QUICK_REASONS = [
  'QR Code danificado ou ilegível',
  'Falha ou sem permissão na câmera',
  'Falta de energia ou internet no local',
  'Erro técnico na validação do QR',
];

interface PontoContingencyModalProps {
  isOpen: boolean;
  mode: 'geral' | 'pedagogico';
  isOnline: boolean;
  colaboradorName?: string;
  rooms?: Room[];
  classes?: ClassItem[];
  defaultRoomId?: string;
  defaultReason?: string;
  functionOptions?: Array<{ id: string; title: string }>;
  defaultFuncaoId?: string;
  onClose: () => void;
  onConfirm: (payload: {
    reason: string;
    funcaoId?: string;
    roomId?: string;
    classIdOverride?: string;
  }) => void;
}

export const PontoContingencyModal: React.FC<PontoContingencyModalProps> = ({
  isOpen,
  mode,
  isOnline,
  colaboradorName,
  rooms = [],
  classes = [],
  defaultRoomId,
  defaultReason = '',
  functionOptions = [],
  defaultFuncaoId,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState(defaultReason);
  const [funcaoId, setFuncaoId] = useState(defaultFuncaoId || functionOptions[0]?.id || '');
  const [roomId, setRoomId] = useState(defaultRoomId || rooms[0]?.id || '');
  const [classIdOverride, setClassIdOverride] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason(defaultReason);
      setFuncaoId(defaultFuncaoId || functionOptions[0]?.id || '');
      setRoomId(defaultRoomId || rooms[0]?.id || '');
      setClassIdOverride('');
      setError('');
    }
  }, [isOpen, defaultReason, defaultFuncaoId, defaultRoomId, functionOptions, rooms]);

  if (!isOpen) return null;

  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const selectedRoom = rooms.find((r) => r.id === roomId);
  const roomClasses = selectedRoom
    ? classes.filter((c) => c.room === selectedRoom.name || c.room === selectedRoom.id)
    : classes;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reason.trim();
    if (clean.length < 5) {
      setError('Descreva o motivo (mínimo 5 caracteres) para liberar a contingência.');
      return;
    }
    if (mode === 'pedagogico' && !roomId) {
      setError('Selecione a sala da aula.');
      return;
    }
    onConfirm({
      reason: clean,
      funcaoId: mode === 'geral' ? funcaoId || undefined : undefined,
      roomId: mode === 'pedagogico' ? roomId : undefined,
      classIdOverride: mode === 'pedagogico' ? classIdOverride || undefined : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-amber-500 px-5 py-3.5 text-slate-950">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/15">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black">
                {mode === 'geral'
                  ? 'Registro Manual de Contingência — Ponto Geral'
                  : 'Abertura Manual de Contingência — Ponto Pedagógico'}
              </h3>
              <p className="text-[11px] font-semibold opacity-85">
                Protocolo de segurança para quando o QR Code ou câmera falhar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 hover:bg-slate-950/10 transition"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-slate-700">
              <Clock className="h-4 w-4 text-slate-500" />
              <span>
                <strong>{colaboradorName || 'Colaborador'}</strong> • {dateStr} às{' '}
                <strong className="font-mono">{timeStr}</strong>
              </span>
            </div>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                <WifiOff className="h-3 w-3" />
                Salvo Offline
              </span>
            )}
          </div>

          {mode === 'geral' && functionOptions.length > 1 && (
            <div className="space-y-1">
              <label className="block font-bold text-slate-700">Função / Atividade</label>
              <select
                value={funcaoId}
                onChange={(e) => setFuncaoId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-amber-500 focus:outline-none"
              >
                {functionOptions.map((fn) => (
                  <option key={fn.id} value={fn.id}>
                    {fn.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'pedagogico' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block font-bold text-slate-700">Sala de Aula *</label>
                <select
                  value={roomId}
                  onChange={(e) => {
                    setRoomId(e.target.value);
                    setClassIdOverride('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-amber-500 focus:outline-none"
                >
                  {rooms.length === 0 && <option value="">Nenhuma sala cadastrada</option>}
                  {rooms.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.name} ({rm.unitName || 'Unidade Principal'})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block font-bold text-slate-700">Turma (opcional)</label>
                <select
                  value={classIdOverride}
                  onChange={(e) => setClassIdOverride(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Automático pela sala</option>
                  {roomClasses.map((cl) => (
                    <option key={cl.id} value={cl.id}>
                      {cl.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block font-bold text-slate-700">Motivo / Justificativa *</label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setReason(preset);
                    setError('');
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    reason === preset
                      ? 'border-amber-500 bg-amber-100 text-amber-950'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              placeholder="Explique o ocorrido (ex.: falta de energia na recepção, QR rasurado, câmera sem foco...)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-amber-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          )}

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
            Este registro libera sua entrada imediatamente com o horário atual, fica gravado na{' '}
            <strong>trilha de auditoria</strong> e é enviado automaticamente para validação do gestor na aba{' '}
            <strong>Autorizações</strong>.
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-400 transition shadow-xs"
            >
              Confirmar Registro em Contingência
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
