import React, { useMemo } from 'react';
import { Colaborador, ColaboradorFuncao, Contract, Lead, PontoRecord, SchoolInfo } from '../../types';
import {
  Printer,
  X,
  Calendar,
  Clock,
  DollarSign,
  Copy,
  Check,
  Building2,
  User,
  FileText,
  Layers,
  ShieldOff,
} from 'lucide-react';
import {
  computeColaboradorMonthlyRemuneration,
  getCatalogItemForRole,
  isColaboradorPontoEnabled,
} from '../../utils/colaboradorRoles';
import { formatCurrencyBRL } from '../../utils/masks';

interface ReciboDocenteModalProps {
  colaborador: Colaborador;
  pontos: PontoRecord[];
  contracts?: Contract[];
  leads?: Lead[];
  schoolInfo: SchoolInfo;
  mesAno: string; // YYYY-MM
  onClose: () => void;
}

export const ReciboDocenteModal: React.FC<ReciboDocenteModalProps> = ({
  colaborador,
  pontos,
  contracts = [],
  leads = [],
  schoolInfo,
  mesAno,
  onClose,
}) => {
  const [copiedPix, setCopiedPix] = React.useState(false);

  // Filtrar pontos do colaborador no mês selecionado
  const pontosDoPeriodo = useMemo(
    () =>
      pontos
        .filter((p) => p.colaboradorId === colaborador.id && p.date.startsWith(mesAno))
        .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)),
    [pontos, colaborador.id, mesAno]
  );

  // Cálculo separado por função + unificado (sem contagem dupla de pontos)
  const resumo = useMemo(
    () =>
      computeColaboradorMonthlyRemuneration(colaborador, pontosDoPeriodo, {
        contracts,
        leads,
        mesAno,
      }),
    [colaborador, pontosDoPeriodo, contracts, leads, mesAno]
  );

  const pontoEnabled = isColaboradorPontoEnabled(colaborador);

  // Mapa para exibir em cada linha do ponto a função e a taxa exata aplicada
  const pontoFuncaoMap = useMemo(() => {
    const map = new Map<string, ColaboradorFuncao | null>();
    const allFns = resumo.items.map((i) => i.funcao);
    const fnById = new Map(allFns.map((f) => [f.id, f]));
    const hourlyFns = allFns.filter((f) => f.remunerationType === 'hora');
    const defaultDocenteFn =
      hourlyFns.find((f) => f.role === 'professor' || f.role === 'instrutor') || hourlyFns[0];
    const defaultOtherHourlyFn =
      hourlyFns.find((f) => f.id !== defaultDocenteFn?.id) || defaultDocenteFn;
    const firstDiariaFn = allFns.find((f) => f.remunerationType === 'diaria') || null;

    for (const p of pontosDoPeriodo) {
      if (p.funcaoId && fnById.has(p.funcaoId)) {
        map.set(p.id, fnById.get(p.funcaoId) || null);
      } else if (hourlyFns.length === 1) {
        map.set(p.id, hourlyFns[0]);
      } else if (hourlyFns.length > 1) {
        map.set(p.id, (p.tipo === 'aula_turma' ? defaultDocenteFn : defaultOtherHourlyFn) || null);
      } else {
        map.set(p.id, firstDiariaFn);
      }
    }
    return map;
  }, [resumo.items, pontosDoPeriodo]);

  const totalHorasLiquidas = Number((resumo.totalMinutosLiquidos / 60).toFixed(2));
  const totalFixoMaisProLabore = Number((resumo.totalFixo + resumo.totalProLabore).toFixed(2));

  // Formatar mês por extenso
  const [ano, mes] = mesAno.split('-');
  const dataFormatada = new Date(parseInt(ano, 10), parseInt(mes, 10) - 1, 1).toLocaleDateString(
    'pt-BR',
    {
      month: 'long',
      year: 'numeric',
    }
  );

  const handlePrint = () => {
    window.print();
  };

  const handleCopyPix = () => {
    if (colaborador.pixKey) {
      navigator.clipboard.writeText(colaborador.pixKey);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0 print:block">
      <div className="relative w-full max-w-4xl max-h-[92dvh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden print:max-h-none print:overflow-visible print:m-0 print:p-0 print:shadow-none print:rounded-none print:w-full print:max-w-none">
        {/* Barra superior de ações (escondida na impressão) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-900 text-white shrink-0 print:hidden">
          <div className="flex items-center space-x-2 min-w-0">
            <FileText className="w-5 h-5 text-indigo-400 shrink-0" />
            <h3 className="font-semibold text-sm sm:text-lg truncate">
              Demonstrativo & Recibo Unificado de Remuneração
            </h3>
          </div>
          <div className="flex items-center space-x-2 sm:space-x-3">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center space-x-1.5 px-3 sm:px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs sm:text-sm font-medium transition shadow-sm"
              title="Imprimir documento ou salvar como PDF"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / Salvar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Conteúdo do Recibo Imprimível */}
        <div className="p-5 sm:p-8 lg:p-10 space-y-6 text-slate-800 text-sm overflow-y-auto flex-1 print:overflow-visible print:p-6 print:text-black">
          {/* Cabeçalho da Escola */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5 print:border-black">
            <div>
              <div className="flex items-center space-x-2 text-indigo-600 print:text-black">
                <Building2 className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 print:text-black">
                  {schoolInfo.name}
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-1 print:text-black">
                {schoolInfo.razaoSocial} • CNPJ: {schoolInfo.cnpj}
              </p>
              <p className="text-xs text-slate-500 print:text-black">
                {schoolInfo.address}, {schoolInfo.city} - {schoolInfo.state} • Tel: {schoolInfo.phone}
              </p>
            </div>
            <div className="sm:text-right">
              <span className="inline-block px-3 py-1 bg-indigo-50 text-indigo-700 rounded-md text-xs font-semibold uppercase tracking-wider border border-indigo-200 print:border-black print:text-black">
                {resumo.hasMultipleFunctions
                  ? 'Recibo Unificado de Remuneração'
                  : 'Recibo de Remuneração / Serviços'}
              </span>
              <p className="text-xs text-slate-500 mt-1 font-mono print:text-black">
                REF: {dataFormatada.toUpperCase()}
              </p>
              <p className="text-xs text-slate-500 print:text-black">
                Data de Emissão: {new Date().toLocaleDateString('pt-BR')}
              </p>
            </div>
          </div>

          {/* Dados do Colaborador */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs print:bg-white print:border-black">
            <div className="space-y-1">
              <h4 className="font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center space-x-1.5 print:text-black">
                <User className="w-3.5 h-3.5 text-indigo-600 print:text-black" />
                <span>Dados do Colaborador</span>
              </h4>
              <p className="font-semibold text-slate-900 text-sm print:text-black">{colaborador.name}</p>
              <p className="text-slate-600 print:text-black">
                CPF: <span className="font-mono">{colaborador.cpf || 'Não informado'}</span>
                {colaborador.rg ? ` • RG: ${colaborador.rg}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {resumo.items.map((item) => {
                  const cat = getCatalogItemForRole(item.funcao.role);
                  return (
                    <span
                      key={item.funcao.id}
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border print:bg-white print:text-black print:border-black ${cat.badgeClass}`}
                    >
                      {item.funcao.title}
                    </span>
                  );
                })}
                {!pontoEnabled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border bg-slate-100 text-slate-700 border-slate-300 print:bg-white print:text-black print:border-black">
                    <ShieldOff className="w-2.5 h-2.5" />
                    Dispensado de Ponto
                  </span>
                )}
              </div>
              <p className="text-slate-600 pt-1 print:text-black">
                Departamento: <span className="font-semibold">{colaborador.department}</span> •
                Vencimento Base: <span className="font-semibold">{colaborador.paymentDay || '5º dia útil'}</span>
              </p>
            </div>

            <div className="space-y-1">
              <h4 className="font-semibold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center space-x-1.5 print:text-black">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600 print:text-black" />
                <span>Dados Financeiros & Pagamento</span>
              </h4>
              <p className="text-slate-600 print:text-black">
                Composição:{' '}
                <span className="font-bold text-slate-900 print:text-black">
                  {resumo.items.length}{' '}
                  {resumo.items.length === 1 ? 'função ativa' : 'funções acumuladas'}
                </span>{' '}
                • Total Líquido:{' '}
                <span className="font-bold text-emerald-700 print:text-black">
                  {formatCurrencyBRL(resumo.totalUnificado)}
                </span>
              </p>
              {colaborador.pixKey && (
                <div className="flex items-center space-x-2 mt-1">
                  <span className="text-slate-600 print:text-black">Chave PIX:</span>
                  <span className="font-mono font-bold text-indigo-700 break-all print:text-black">
                    {colaborador.pixKey}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPix}
                    className="p-1 text-slate-400 hover:text-indigo-600 print:hidden transition shrink-0"
                    title="Copiar PIX"
                  >
                    {copiedPix ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
              {colaborador.bankInfo && (
                <p className="text-slate-600 print:text-black">
                  Dados Bancários:{' '}
                  <span className="font-medium text-slate-800 print:text-black">
                    {colaborador.bankInfo}
                  </span>
                </p>
              )}
              <p className="text-slate-500 text-[11px] pt-1 print:text-black">
                Valores calculados separadamente por função e unificados para pagamento mensal.
              </p>
            </div>
          </div>

          {/* Seção 1: Composição da Remuneração por Função (Separada → Unificada) */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="font-semibold text-slate-800 text-sm flex items-center space-x-2 print:text-black">
                <Layers className="w-4 h-4 text-indigo-600 print:text-black" />
                <span>Composição da Remuneração por Função</span>
              </h4>
              <span className="text-xs text-slate-500 font-medium print:text-black">
                {resumo.hasMultipleFunctions ? 'Separadas e unificadas' : 'Função única'}
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl print:border-black">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 print:bg-slate-200 print:border-black">
                  <tr>
                    <th className="py-2.5 px-3">Função / Cargo</th>
                    <th className="py-2.5 px-3">Vínculo / Tipo</th>
                    <th className="py-2.5 px-3">Referência / Apuração</th>
                    <th className="py-2.5 px-3 text-right">Bruto</th>
                    <th className="py-2.5 px-3 text-right">Descontos</th>
                    <th className="py-2.5 px-3 text-right">Líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 print:divide-black">
                  {resumo.items.map((item, idx) => (
                    <tr
                      key={item.funcao.id}
                      className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50 print:bg-white'}
                    >
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-slate-900 print:text-black">
                          {item.funcao.title}
                        </p>
                        <p className="text-[11px] text-slate-500 print:text-black">
                          {item.funcao.department}
                          {item.funcao.notes ? ` • ${item.funcao.notes}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 print:text-black">
                        <span className="font-medium">{item.typeLabel}</span>
                        <span className="text-[10px] text-slate-400 block print:text-black">
                          {item.funcao.contractType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 print:text-black">
                        {item.unitsLabel}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-700 print:text-black">
                        {formatCurrencyBRL(item.gross)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {item.discount > 0 ? (
                          <span className="text-amber-700 font-semibold print:text-black">
                            -{formatCurrencyBRL(item.discount)}
                          </span>
                        ) : (
                          <span className="text-slate-400 print:text-black">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap font-bold text-slate-900 print:text-black">
                        {formatCurrencyBRL(item.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-emerald-50/70 border-t-2 border-emerald-200 font-bold text-slate-900 print:bg-white print:border-black">
                  <tr>
                    <td colSpan={3} className="py-2.5 px-3 text-right uppercase tracking-wide text-[11px]">
                      Total Unificado a Pagar
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {formatCurrencyBRL(resumo.totalBruto)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap text-amber-700 print:text-black">
                      {resumo.totalDescontos > 0 ? `-${formatCurrencyBRL(resumo.totalDescontos)}` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap text-emerald-700 text-sm print:text-black">
                      {formatCurrencyBRL(resumo.totalUnificado)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Seção 2: Tabela Discriminada de Aulas e Pontos */}
          {pontosDoPeriodo.length > 0 || resumo.hasHourlyOrDaily ? (
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h4 className="font-semibold text-slate-800 text-sm flex items-center space-x-2 print:text-black">
                  <Calendar className="w-4 h-4 text-indigo-600 print:text-black" />
                  <span>Demonstrativo Discriminado de Aulas & Pontos Registrados</span>
                </h4>
                <span className="text-xs text-slate-500 print:text-black font-medium">
                  {pontosDoPeriodo.length}{' '}
                  {pontosDoPeriodo.length === 1 ? 'registro assinalado' : 'registros assinalados'}
                </span>
              </div>

              {pontosDoPeriodo.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50 print:bg-white print:border-black">
                  <Clock className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-slate-600 font-medium text-xs sm:text-sm print:text-black">
                    Nenhum ponto ou aula registrada neste mês ({dataFormatada}).
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 print:text-black">
                    As parcelas variáveis (horas/diárias) serão atualizadas automaticamente conforme os registros de ponto e fechamento de turmas.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl print:border-black">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 print:bg-slate-200 print:border-black">
                      <tr>
                        <th className="py-2.5 px-3">Data</th>
                        <th className="py-2.5 px-3">Descrição / Função</th>
                        <th className="py-2.5 px-3">Horário</th>
                        <th className="py-2.5 px-3 text-center">Duração Bruta</th>
                        <th className="py-2.5 px-3 text-center">Descontos</th>
                        <th className="py-2.5 px-3 text-center">Horas Líquidas</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 print:divide-black">
                      {pontosDoPeriodo.map((p, idx) => {
                        const matchedFn = pontoFuncaoMap.get(p.id) || null;
                        const labelFuncao = p.funcaoTitle || matchedFn?.title;
                        const minBrutos = p.durationMinutes + (p.discountMinutes || 0);
                        const horasBrutas = Number((minBrutos / 60).toFixed(2));
                        const horasLiquidas = Number((p.durationMinutes / 60).toFixed(2));
                        const isHourly = matchedFn?.remunerationType === 'hora';
                        const isDiaria = matchedFn?.remunerationType === 'diaria';
                        const valorSubtotal = isHourly
                          ? Number((horasLiquidas * (matchedFn?.amount || 0)).toFixed(2))
                          : null;

                        return (
                          <tr
                            key={p.id}
                            className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50 print:bg-white'}
                          >
                            <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap print:text-black">
                              {new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-800 print:text-black">
                                  {p.className ||
                                    (p.tipo === 'aula_turma'
                                      ? 'Aula Regular'
                                      : 'Expediente / Ponto Presencial')}
                                </span>
                                {labelFuncao && (resumo.hasMultipleFunctions || p.funcaoTitle) && (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold print:bg-white print:text-black print:border-black">
                                    {labelFuncao}
                                  </span>
                                )}
                              </div>
                              {p.locationName && (
                                <span className="block text-[11px] text-slate-500 truncate max-w-xs print:text-black">
                                  {p.locationName}
                                </span>
                              )}
                              {p.discountReason && (
                                <span className="block text-[11px] text-amber-700 font-medium print:text-black">
                                  Motivo desconto: {p.discountReason}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap font-mono text-slate-600 print:text-black">
                              {p.startTime} - {p.realEndTime || p.expectedEndTime || '--:--'}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap text-slate-700 print:text-black">
                              {Math.floor(minBrutos / 60)}h {minBrutos % 60}m
                              <span className="text-[10px] text-slate-400 block print:text-black">
                                ({horasBrutas}h)
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              {p.discountMinutes > 0 ? (
                                <span className="text-amber-700 font-semibold print:text-black">
                                  -{p.discountMinutes} min
                                </span>
                              ) : (
                                <span className="text-slate-400 print:text-black">—</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-center whitespace-nowrap font-semibold text-slate-900 print:text-black">
                              {Math.floor(p.durationMinutes / 60)}h {p.durationMinutes % 60}m
                              <span className="text-[10px] text-indigo-600 block print:text-black">
                                ({horasLiquidas}h)
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap font-semibold text-slate-900 print:text-black">
                              {valorSubtotal !== null ? (
                                <>
                                  {formatCurrencyBRL(valorSubtotal)}
                                  <span className="text-[10px] text-slate-400 block font-normal print:text-black">
                                    {formatCurrencyBRL(matchedFn?.amount || 0)}/h
                                  </span>
                                </>
                              ) : isDiaria ? (
                                <span className="text-[11px] text-cyan-700 font-medium print:text-black">
                                  Ref. diária
                                </span>
                              ) : (
                                <span className="text-slate-400 font-normal print:text-black">
                                  Fixo
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2 print:bg-white print:border-black print:text-black">
              <ShieldOff className="w-4 h-4 text-slate-400 shrink-0 print:text-black" />
              <span>
                {resumo.totalVariavel > 0
                  ? 'Composição comercial / variável apurada no fechamento conforme tabela acima.'
                  : 'Remuneração composta por parcelas fixas / pró-labore — não há apontamentos de hora-aula para este fechamento.'}
              </span>
            </div>
          )}

          {/* Resumo Consolidado de Fechamento */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 print:grid-cols-4 print:bg-white print:border-black">
            <div className="p-3 bg-white rounded-lg border border-slate-200 print:border-black">
              <span className="text-[11px] text-slate-500 font-medium block uppercase print:text-black">
                Fixo + Pró-Labore
              </span>
              <span className="text-lg font-bold text-slate-900 print:text-black">
                {formatCurrencyBRL(totalFixoMaisProLabore)}
              </span>
              <span className="text-[10px] text-slate-400 block print:text-black">
                {resumo.totalProLabore > 0
                  ? `Pró-labore: ${formatCurrencyBRL(resumo.totalProLabore)}`
                  : 'Salário mensal fixo'}
              </span>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200 print:border-black">
              <span className="text-[11px] text-slate-500 font-medium block uppercase print:text-black">
                Horas / Diárias / Comissões
              </span>
              <span className="text-lg font-bold text-indigo-600 print:text-black">
                {formatCurrencyBRL(resumo.totalVariavel)}
              </span>
              <span className="text-[10px] text-slate-500 block print:text-black">
                {resumo.totalMinutosLiquidos > 0
                  ? `${totalHorasLiquidas}h líquidas apuradas`
                  : `${resumo.totalPontos} ponto(s) no mês`}
              </span>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200 print:border-black">
              <span className="text-[11px] text-slate-500 font-medium block uppercase print:text-black">
                Descontos de Ponto
              </span>
              <span
                className={`text-lg font-bold ${
                  resumo.totalMinutosDescontados > 0 ? 'text-amber-600' : 'text-slate-900'
                } print:text-black`}
              >
                {resumo.totalMinutosDescontados > 0
                  ? `-${resumo.totalMinutosDescontados} min`
                  : '0 min'}
              </span>
              <span className="text-[10px] text-amber-600 block print:text-black">
                {resumo.totalDescontos > 0
                  ? `-${formatCurrencyBRL(resumo.totalDescontos)}`
                  : 'Sem descontos'}
              </span>
            </div>

            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 print:bg-white print:border-black">
              <span className="text-[11px] text-emerald-800 font-bold block uppercase print:text-black">
                Total Unificado a Pagar
              </span>
              <span className="text-xl font-extrabold text-emerald-700 print:text-black">
                {formatCurrencyBRL(resumo.totalUnificado)}
              </span>
              <span className="text-[10px] text-emerald-600 font-medium block print:text-black">
                {resumo.items.length} {resumo.items.length === 1 ? 'função' : 'funções acumuladas'}
              </span>
            </div>
          </div>

          {/* Declaração de Quitação e Assinaturas */}
          <div className="pt-4 border-t border-slate-200 space-y-8 text-xs text-slate-600 print:border-black print:text-black">
            <p className="leading-relaxed">
              Declaro para os devidos fins que conferi a composição de remuneração referente às
              funções exercidas na instituição{' '}
              <strong className="text-slate-900 print:text-black">{schoolInfo.razaoSocial}</strong>{' '}
              durante o mês de <strong>{dataFormatada}</strong>, no valor total unificado de{' '}
              <strong className="text-slate-900 print:text-black">
                {formatCurrencyBRL(resumo.totalUnificado)}
              </strong>
              , outorgando plena quitação após a efetivação do pagamento.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-12 pt-8">
              <div className="text-center">
                <div className="border-t border-slate-400 pt-2 w-3/4 mx-auto print:border-black">
                  <p className="font-semibold text-slate-900 print:text-black">{colaborador.name}</p>
                  <p className="text-[11px] text-slate-500 print:text-black">
                    {colaborador.jobTitle || 'Colaborador(a) / Prestador(a)'}
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono print:text-black">
                    CPF: {colaborador.cpf || '—'}
                  </p>
                </div>
              </div>

              <div className="text-center">
                <div className="border-t border-slate-400 pt-2 w-3/4 mx-auto print:border-black">
                  <p className="font-semibold text-slate-900 print:text-black">
                    {schoolInfo.razaoSocial}
                  </p>
                  <p className="text-[11px] text-slate-500 print:text-black">
                    Direção / Gestão Financeira
                  </p>
                  <p className="text-[10px] text-slate-400 font-mono print:text-black">
                    CNPJ: {schoolInfo.cnpj}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé com botão de fechar */}
        <div className="px-4 sm:px-8 py-3.5 sm:py-4 bg-slate-50 border-t border-slate-200 flex justify-end space-x-3 shrink-0 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 sm:px-5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition shadow-sm"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center space-x-2 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition shadow-md"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Recibo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
