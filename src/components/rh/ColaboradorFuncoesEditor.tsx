import React from 'react';
import {
  CargoRH,
  Colaborador,
  ColaboradorFuncao,
  RemuneracaoTipo,
} from '../../types';
import {
  COLABORADOR_ROLE_CATALOG,
  REMUNERACAO_TIPO_LABELS,
  createDefaultFuncao,
  getCatalogItemForRole,
  inferColaboradorRoleFromCargo,
} from '../../utils/colaboradorRoles';
import { formatCurrencyBRL } from '../../utils/masks';
import {
  Briefcase,
  Check,
  Clock,
  DollarSign,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface ColaboradorFuncoesEditorProps {
  funcoes: ColaboradorFuncao[];
  onChangeFuncoes: (next: ColaboradorFuncao[]) => void;
  pontoEnabled: boolean;
  onChangePontoEnabled: (enabled: boolean) => void;
  cargosRH: CargoRH[];
  allowPrivilegedRoles: boolean; // master can assign socio/diretor freely; existing socio/diretor always preserved
}

const DEPARTMENTS: Colaborador['department'][] = [
  'Direção',
  'Secretaria',
  'Comercial',
  'Marketing',
  'Pedagógico',
  'Financeiro',
  'Operacional & Manutenção',
  'Geral',
];

const CONTRACTS: Colaborador['contractType'][] = [
  'CLT',
  'PJ',
  'Horista',
  'Freelancer',
  'Estágio',
];

export const ColaboradorFuncoesEditor: React.FC<ColaboradorFuncoesEditorProps> = ({
  funcoes,
  onChangeFuncoes,
  pontoEnabled,
  onChangePontoEnabled,
  cargosRH,
  allowPrivilegedRoles,
}) => {
  const [selectedCargoId, setSelectedCargoId] = React.useState('');

  const activeRolesSet = React.useMemo(
    () => new Set(funcoes.map((f) => f.role)),
    [funcoes]
  );

  const hasSocio = activeRolesSet.has('socio');
  const isPureSocio = funcoes.length > 0 && funcoes.every((f) => f.role === 'socio');
  const hasDiretor = activeRolesSet.has('diretor');

  const handleToggleRole = (role: Colaborador['role']) => {
    const exists = funcoes.some((f) => f.role === role);
    if (exists) {
      if (funcoes.length <= 1) return; // keep at least 1 function
      const next = funcoes.filter((f) => f.role !== role);
      onChangeFuncoes(next);
      // If Sócio was removed and no Sócio remains, re-enable ponto automatically
      if (role === 'socio' && !next.some((f) => f.role === 'socio')) {
        onChangePontoEnabled(true);
      }
      return;
    }

    const matchingCargo = cargosRH.find(
      (c) => inferColaboradorRoleFromCargo(c) === role && c.active !== false
    );
    const created = createDefaultFuncao(role, {
      title: matchingCargo?.title || getCatalogItemForRole(role).shortLabel,
      amount:
        matchingCargo?.suggestedSalaryOrRate && matchingCargo.suggestedSalaryOrRate > 0
          ? matchingCargo.suggestedSalaryOrRate
          : 0,
      remunerationType:
        role === 'socio'
          ? 'pro_labore'
          : matchingCargo?.rateType === 'hora'
          ? 'hora'
          : matchingCargo?.rateType === 'diaria'
          ? 'diaria'
          : getCatalogItemForRole(role).defaultRemunerationType,
    });
    const next = [...funcoes, created];
    onChangeFuncoes(next);

    // Sócio never punches in by default
    if (role === 'socio') {
      onChangePontoEnabled(false);
    }
  };

  const handleAddFromCargo = () => {
    if (!selectedCargoId) return;
    const cargo = cargosRH.find((c) => c.id === selectedCargoId);
    if (!cargo) return;
    const inferredRole = inferColaboradorRoleFromCargo(cargo);
    if (
      !allowPrivilegedRoles &&
      (inferredRole === 'socio' || inferredRole === 'diretor') &&
      !activeRolesSet.has(inferredRole)
    ) {
      return;
    }
    const created = createDefaultFuncao(inferredRole, {
      title: cargo.title,
      department: cargo.department,
      contractType: cargo.contractModels?.[0] || getCatalogItemForRole(inferredRole).defaultContract,
      remunerationType:
        inferredRole === 'socio'
          ? 'pro_labore'
          : cargo.rateType === 'hora'
          ? 'hora'
          : cargo.rateType === 'diaria'
          ? 'diaria'
          : 'mensal',
      amount: Number(cargo.suggestedSalaryOrRate || 0),
    });
    onChangeFuncoes([...funcoes, created]);
    if (inferredRole === 'socio' || cargo.pontoExemptByDefault) {
      onChangePontoEnabled(false);
    }
    setSelectedCargoId('');
  };

  const handleUpdateFuncao = (id: string, patch: Partial<ColaboradorFuncao>) => {
    onChangeFuncoes(funcoes.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleRemoveFuncao = (id: string) => {
    if (funcoes.length <= 1) return;
    const removed = funcoes.find((f) => f.id === id);
    const next = funcoes.filter((f) => f.id !== id);
    onChangeFuncoes(next);
    if (removed?.role === 'socio' && !next.some((f) => f.role === 'socio')) {
      onChangePontoEnabled(true);
    }
  };

  // Live totals
  const summary = React.useMemo(() => {
    let fixed = 0;
    let proLabore = 0;
    let commission = 0;
    let estimatedVar = 0;
    let hasUnestimatedVar = false;

    for (const f of funcoes) {
      const amt = Number.isFinite(Number(f.amount)) ? Math.max(0, Number(f.amount)) : 0;
      const units =
        f.expectedUnits !== undefined && Number.isFinite(Number(f.expectedUnits))
          ? Math.max(0, Number(f.expectedUnits))
          : 0;
      if (f.remunerationType === 'mensal') fixed += amt;
      else if (f.remunerationType === 'pro_labore') proLabore += amt;
      else if (f.remunerationType === 'comissao') commission += amt;
      else if (f.remunerationType === 'hora' || f.remunerationType === 'diaria') {
        if (units > 0) estimatedVar += amt * units;
        else if (amt > 0) hasUnestimatedVar = true;
      }
    }

    const totalFixoBase = Number((fixed + proLabore + commission).toFixed(2));
    const totalUnificadoEstimado = Number((totalFixoBase + estimatedVar).toFixed(2));
    return {
      fixed,
      proLabore,
      commission,
      estimatedVar,
      totalFixoBase,
      totalUnificadoEstimado,
      hasUnestimatedVar,
    };
  }, [funcoes]);

  return (
    <div className="space-y-4">
      {/* 1. Seleção múltipla de funções (acúmulo) */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
              <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Funções na Escola (pode acumular várias) *</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Ex: Sócio + Diretor + Professor, Secretaria + Comercial, Professor + Freelancer.
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[10px] font-bold">
            {funcoes.length} {funcoes.length === 1 ? 'função' : 'funções'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {COLABORADOR_ROLE_CATALOG.map((item) => {
            const isSelected = activeRolesSet.has(item.role);
            const isPriv = item.role === 'socio' || item.role === 'diretor';
            const lockedForActor = isPriv && !allowPrivilegedRoles && !isSelected;
            return (
              <button
                key={item.role}
                type="button"
                disabled={lockedForActor}
                onClick={() => handleToggleRole(item.role)}
                title={
                  lockedForActor
                    ? 'Apenas o Admin ou Direção autorizada pode atribuir este perfil'
                    : item.description
                }
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition ${
                  isSelected
                    ? item.role === 'socio'
                      ? 'bg-violet-700 text-white border-violet-700 shadow-2xs'
                      : item.role === 'diretor'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                } disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                {isSelected ? (
                  <Check className="w-3 h-3 shrink-0" />
                ) : (
                  <Plus className="w-3 h-3 opacity-60 shrink-0" />
                )}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Adicionar cargo personalizado já cadastrado no RH (ou segunda linha da mesma função) */}
        {cargosRH.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
            <select
              value={selectedCargoId}
              onChange={(e) => setSelectedCargoId(e.target.value)}
              className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-xl text-[11px] font-medium text-slate-700"
            >
              <option value="">+ Adicionar outro cargo cadastrado no RH...</option>
              {cargosRH
                .filter((c) => c.active !== false)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.department})
                    {c.suggestedSalaryOrRate
                      ? ` • Sug.: R$ ${c.suggestedSalaryOrRate.toFixed(2)}`
                      : ''}
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!selectedCargoId}
              onClick={handleAddFromCargo}
              className="px-3 py-1.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 disabled:opacity-40 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Remuneração separada por função */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {funcoes.length > 1
                ? 'Remuneração Separada por Função (somada no fechamento)'
                : 'Cargo, Contrato & Remuneração'}
            </span>
          </p>
        </div>

        {funcoes.map((fn, idx) => {
          const cat = getCatalogItemForRole(fn.role);
          const typeInfo = REMUNERACAO_TIPO_LABELS[fn.remunerationType];
          const showUnits = fn.remunerationType === 'hora' || fn.remunerationType === 'diaria';
          const amt = Number.isFinite(Number(fn.amount)) ? Math.max(0, Number(fn.amount)) : 0;
          const units =
            fn.expectedUnits !== undefined && Number.isFinite(Number(fn.expectedUnits))
              ? Math.max(0, Number(fn.expectedUnits))
              : 0;

          return (
            <div
              key={fn.id}
              className="p-3 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold shrink-0 ${cat.badgeClass}`}
                  >
                    {idx === 0 ? 'Principal • ' : `#${idx + 1} • `}
                    {cat.shortLabel}
                  </span>
                  {fn.role === 'socio' && (
                    <span className="text-[10px] font-semibold text-violet-700 truncate">
                      Acesso total • sem ponto
                    </span>
                  )}
                  {fn.role === 'diretor' && (
                    <span className="text-[10px] font-semibold text-indigo-700 truncate">
                      Acesso total (exceto BD)
                    </span>
                  )}
                </div>

                {funcoes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveFuncao(fn.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                    title="Remover esta função"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nome do Cargo / Função *
                  </label>
                  <input
                    type="text"
                    required
                    value={fn.title}
                    onChange={(e) => handleUpdateFuncao(fn.id, { title: e.target.value })}
                    placeholder={cat.label}
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Departamento
                  </label>
                  <select
                    value={fn.department}
                    onChange={(e) =>
                      handleUpdateFuncao(fn.id, {
                        department: e.target.value as Colaborador['department'],
                      })
                    }
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs bg-white"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d === 'Operacional & Manutenção' ? 'Operacional & Limpeza' : d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Contrato
                  </label>
                  <select
                    value={fn.contractType}
                    onChange={(e) =>
                      handleUpdateFuncao(fn.id, {
                        contractType: e.target.value as Colaborador['contractType'],
                      })
                    }
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs bg-white"
                  >
                    {CONTRACTS.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  showUnits ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                } gap-2.5 text-xs`}
              >
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tipo de Remuneração
                  </label>
                  <select
                    value={fn.remunerationType}
                    onChange={(e) =>
                      handleUpdateFuncao(fn.id, {
                        remunerationType: e.target.value as RemuneracaoTipo,
                      })
                    }
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs bg-white font-medium"
                  >
                    {(Object.keys(REMUNERACAO_TIPO_LABELS) as RemuneracaoTipo[]).map((k) => (
                      <option key={k} value={k}>
                        {REMUNERACAO_TIPO_LABELS[k].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Valor ({typeInfo.unit === '/mês' ? 'R$ / mês' : `R$ ${typeInfo.unit}`})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00"
                    value={fn.amount > 0 ? String(fn.amount) : ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const parsed = raw === '' ? 0 : Math.max(0, Number(raw) || 0);
                      handleUpdateFuncao(fn.id, { amount: parsed });
                    }}
                    className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono font-bold text-emerald-800"
                  />
                </div>

                {showUnits && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      {fn.remunerationType === 'hora'
                        ? 'Horas prev./mês (opc.)'
                        : 'Diárias/mês (opc.)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step={fn.remunerationType === 'hora' ? '0.5' : '1'}
                      placeholder={fn.remunerationType === 'hora' ? 'Ex: 20' : 'Ex: 4'}
                      value={fn.expectedUnits && fn.expectedUnits > 0 ? String(fn.expectedUnits) : ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = raw === '' ? undefined : Math.max(0, Number(raw) || 0);
                        handleUpdateFuncao(fn.id, { expectedUnits: parsed });
                      }}
                      className="w-full border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {showUnits && amt > 0 && units > 0 && (
                <p className="text-[11px] text-emerald-700 font-semibold text-right">
                  Previsto nesta função: {units}
                  {fn.remunerationType === 'hora' ? 'h' : ' diária(s)'} × {formatCurrencyBRL(amt)}{' '}
                  = <span className="font-mono font-extrabold">{formatCurrencyBRL(amt * units)}</span>
                </p>
              )}
            </div>
          );
        })}

        {/* Resumo Unificado das Remunerações */}
        <div className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-emerald-950 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-emerald-700" />
              <span>
                {funcoes.length > 1
                  ? 'Remuneração Unificada (prévia mensal)'
                  : 'Resumo da Remuneração'}
              </span>
            </span>
            <span className="font-mono font-extrabold text-sm text-emerald-800">
              {formatCurrencyBRL(summary.totalUnificadoEstimado)}
              {summary.hasUnestimatedVar ? ' + variáveis' : ''}
            </span>
          </div>
          {funcoes.length > 1 && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-emerald-900/90 pt-1 border-t border-emerald-200/70">
              {funcoes.map((fn) => {
                const t = REMUNERACAO_TIPO_LABELS[fn.remunerationType];
                const amt = Number(fn.amount || 0);
                return (
                  <span key={fn.id} className="inline-flex items-center gap-1">
                    <strong>{fn.title || getCatalogItemForRole(fn.role).shortLabel}:</strong>
                    <span className="font-mono">
                      {amt > 0
                        ? `${formatCurrencyBRL(amt)}${t.unit === '/mês' ? '' : t.unit}`
                        : 'a definir'}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
          <p className="text-[10px] text-emerald-800/80">
            No <strong>Fechamento Mensal</strong>, as horas registradas no ponto são somadas automaticamente aos valores fixos/pró-labore e diárias, exibindo cada função separada e o total unificado.
          </p>
        </div>
      </div>

      {/* 3. Botão de Controle de Ponto (Habilitar / Desabilitar) */}
      <div
        className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
          isPureSocio
            ? 'bg-violet-50/70 border-violet-200'
            : pontoEnabled
            ? 'bg-slate-50 border-slate-200'
            : 'bg-amber-50/70 border-amber-200'
        }`}
      >
        <div className="min-w-0">
          <p className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
            {isPureSocio ? (
              <ShieldCheck className="w-4 h-4 text-violet-700 shrink-0" />
            ) : (
              <Clock
                className={`w-4 h-4 shrink-0 ${
                  pontoEnabled ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
            )}
            <span>
              {isPureSocio
                ? 'Registro de Ponto Desabilitado (Sócio)'
                : pontoEnabled
                ? 'Registro de Ponto Habilitado'
                : 'Registro de Ponto Desabilitado (Dispensado)'}
            </span>
          </p>
          <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
            {isPureSocio
              ? 'Sócios não batem ponto por padrão. Se também ministrar aulas e quiser registrar horas, acumule a função Professor.'
              : hasSocio
              ? 'Sócio com função acumulada: ponto desabilitado por padrão. Ative apenas se desejar registrar horas trabalhadas/aulas.'
              : hasDiretor
              ? 'Opcional para Diretor: desabilite se for o dono da escola; mantenha ligado se for diretor contratado.'
              : 'Habilite para exigir ponto eletrônico/GPS ou desabilite se este colaborador for dispensado de ponto.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isPureSocio ? false : pontoEnabled}
          disabled={isPureSocio}
          onClick={() => onChangePontoEnabled(!pontoEnabled)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
            isPureSocio
              ? 'bg-violet-300 cursor-not-allowed'
              : pontoEnabled
              ? 'bg-emerald-600 cursor-pointer'
              : 'bg-slate-300 cursor-pointer'
          }`}
          title={
            isPureSocio
              ? 'Sócio é dispensado de bater ponto'
              : pontoEnabled
              ? 'Clique para desabilitar o registro de ponto'
              : 'Clique para habilitar o registro de ponto'
          }
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              !isPureSocio && pontoEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </div>
  );
};
