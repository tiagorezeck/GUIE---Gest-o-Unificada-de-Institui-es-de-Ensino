import React from 'react';
import { Colaborador, PontoRecord, SchoolInfo } from '../../types';
import { 
  Printer, 
  X, 
  CheckCircle, 
  Calendar, 
  Clock, 
  DollarSign, 
  Copy, 
  Check, 
  Building2, 
  User, 
  FileText 
} from 'lucide-react';

interface ReciboDocenteModalProps {
  colaborador: Colaborador;
  pontos: PontoRecord[];
  schoolInfo: SchoolInfo;
  mesAno: string; // YYYY-MM
  onClose: () => void;
}

export const ReciboDocenteModal: React.FC<ReciboDocenteModalProps> = ({
  colaborador,
  pontos,
  schoolInfo,
  mesAno,
  onClose,
}) => {
  const [copiedPix, setCopiedPix] = React.useState(false);

  // Filtrar pontos do colaborador no mês selecionado
  const pontosDoPeriodo = pontos.filter((p) => {
    return p.colaboradorId === colaborador.id && p.date.startsWith(mesAno);
  });

  const rateHora = colaborador.hourlyRate || 50;

  // Calcular totais
  const totalMinutosBrutos = pontosDoPeriodo.reduce((acc, p) => acc + (p.durationMinutes + (p.discountMinutes || 0)), 0);
  const totalMinutosDescontados = pontosDoPeriodo.reduce((acc, p) => acc + (p.discountMinutes || 0), 0);
  const totalMinutosLiquidos = pontosDoPeriodo.reduce((acc, p) => acc + p.durationMinutes, 0);

  const totalHorasLiquidas = Number((totalMinutosLiquidos / 60).toFixed(2));
  const valorTotalBruto = Number(((totalMinutosBrutos / 60) * rateHora).toFixed(2));
  const valorDesconto = Number(((totalMinutosDescontados / 60) * rateHora).toFixed(2));
  const valorTotalLiquido = Number((totalHorasLiquidas * rateHora).toFixed(2));

  // Formatar mês por extenso
  const [ano, mes] = mesAno.split('-');
  const dataFormatada = new Date(parseInt(ano, 10), parseInt(mes, 10) - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden my-8 print:m-0 print:p-0 print:shadow-none print:w-full print:max-w-none">
        
        {/* Barra superior de ações (escondida na impressão) */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white print:hidden">
          <div className="flex items-center space-x-2">
            <FileText className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-lg">
              Demonstrativo & Recibo de Honorários Docentes
            </h3>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={handlePrint}
              className="flex items-center space-x-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition shadow-sm"
              title="Imprimir documento ou salvar como PDF"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / Salvar PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Conteúdo do Recibo Imprimível */}
        <div className="p-8 sm:p-10 space-y-6 text-slate-800 text-sm print:p-6 print:text-black">
          
          {/* Cabeçalho da Escola */}
          <div className="flex items-start justify-between border-b border-slate-200 pb-6 print:border-black">
            <div>
              <div className="flex items-center space-x-2 text-indigo-600 print:text-black">
                <Building2 className="w-7 h-7" />
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 print:text-black">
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
            <div className="text-right">
              <span className="inline-block px-3 py-1 bg-indigo-50 text-indigo-700 rounded-md text-xs font-semibold uppercase tracking-wider border border-indigo-200 print:border-black print:text-black">
                Recibo de Prestação de Serviços
              </span>
              <p className="text-xs text-slate-500 mt-1 font-mono">
                REF: {dataFormatada.toUpperCase()}
              </p>
              <p className="text-xs text-slate-500">
                Data de Emissão: {new Date().toLocaleDateString('pt-BR')}
              </p>
            </div>
          </div>

          {/* Dados do Prestador / Docente */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs print:bg-white print:border-black">
            <div>
              <h4 className="font-semibold text-slate-700 uppercase tracking-wider mb-2 flex items-center space-x-1.5 print:text-black">
                <User className="w-3.5 h-3.5 text-indigo-600 print:text-black" />
                <span>Dados do Colaborador / Docente</span>
              </h4>
              <p className="font-medium text-slate-900 text-sm print:text-black">{colaborador.name}</p>
              <p className="text-slate-600 mt-0.5 print:text-black">CPF: <span className="font-mono">{colaborador.cpf}</span> {colaborador.rg ? `• RG: ${colaborador.rg}` : ''}</p>
              <p className="text-slate-600 print:text-black">Cargo: <span className="font-semibold">{colaborador.jobTitle}</span> ({colaborador.department})</p>
              <p className="text-slate-600 print:text-black">
                Modalidade: <span className="inline-block font-semibold px-2 py-0.5 bg-slate-200 rounded text-slate-800 print:bg-white print:border print:border-black">{colaborador.contractType}</span>
                {' '}• Vencimento Base: <span className="font-semibold">{colaborador.paymentDay || '5º dia útil'}</span>
              </p>
            </div>

            <div>
              <h4 className="font-semibold text-slate-700 uppercase tracking-wider mb-2 flex items-center space-x-1.5 print:text-black">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600 print:text-black" />
                <span>Dados Financeiros & Pagamento</span>
              </h4>
              <p className="text-slate-600 print:text-black">
                Valor Hora-Aula Contratada: <span className="font-bold text-slate-900 print:text-black">R$ {rateHora.toFixed(2)}/h</span>
              </p>
              {colaborador.pixKey && (
                <div className="flex items-center space-x-2 mt-1">
                  <span className="text-slate-600 print:text-black">Chave PIX:</span>
                  <span className="font-mono font-bold text-indigo-700 print:text-black">{colaborador.pixKey}</span>
                  <button
                    onClick={handleCopyPix}
                    className="p-1 text-slate-400 hover:text-indigo-600 print:hidden transition"
                    title="Copiar PIX"
                  >
                    {copiedPix ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
              {colaborador.bankInfo && (
                <p className="text-slate-600 mt-0.5 print:text-black">
                  Dados Bancários: <span className="font-medium text-slate-800 print:text-black">{colaborador.bankInfo}</span>
                </p>
              )}
              <p className="text-slate-500 text-[11px] mt-1 print:text-black">
                Pagamento processado conforme registro e encerramento de turmas pelo sistema de ponto escolar.
              </p>
            </div>
          </div>

          {/* Tabela Discriminada de Aulas e Pontos */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-slate-800 text-sm flex items-center space-x-2 print:text-black">
                <Calendar className="w-4 h-4 text-indigo-600 print:text-black" />
                <span>Demonstrativo Discriminado de Aulas Assinaladas</span>
              </h4>
              <span className="text-xs text-slate-500 print:text-black font-medium">
                {pontosDoPeriodo.length} {pontosDoPeriodo.length === 1 ? 'registro assinalado' : 'registros assinalados'}
              </span>
            </div>

            {pontosDoPeriodo.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50 print:bg-white">
                <Clock className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-slate-600 font-medium">Nenhum ponto ou aula assinalada neste mês ({dataFormatada}).</p>
                <p className="text-xs text-slate-400 mt-1">
                  Assim que o docente ministrar e fechar turmas ou bater o ponto presencial, os itens aparecerão calculados aqui.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl print:border-black">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 print:bg-slate-200 print:border-black">
                    <tr>
                      <th className="py-2.5 px-3">Data</th>
                      <th className="py-2.5 px-3">Tipo / Descrição / Turma</th>
                      <th className="py-2.5 px-3">Horário</th>
                      <th className="py-2.5 px-3 text-center">Duração Bruta</th>
                      <th className="py-2.5 px-3 text-center">Descontos</th>
                      <th className="py-2.5 px-3 text-center">Horas Líquidas</th>
                      <th className="py-2.5 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 print:divide-black">
                    {pontosDoPeriodo.map((p, idx) => {
                      const horasBrutas = Number(((p.durationMinutes + (p.discountMinutes || 0)) / 60).toFixed(2));
                      const horasLiquidas = Number((p.durationMinutes / 60).toFixed(2));
                      const valorSubtotal = Number((horasLiquidas * rateHora).toFixed(2));

                      return (
                        <tr key={p.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50 print:bg-white'}>
                          <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap print:text-black">
                            {new Date(p.date + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-semibold text-slate-800 print:text-black">
                              {p.className || (p.tipo === 'aula_turma' ? 'Aula Regular' : 'Atividade Docente / Ponto')}
                            </span>
                            {p.locationName && (
                              <span className="block text-[11px] text-slate-500 truncate print:text-black">
                                📍 {p.locationName}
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
                            {Math.floor((p.durationMinutes + (p.discountMinutes || 0)) / 60)}h{' '}
                            {(p.durationMinutes + (p.discountMinutes || 0)) % 60}m
                            <span className="text-[10px] text-slate-400 block print:text-black">({horasBrutas}h)</span>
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
                            <span className="text-[10px] text-indigo-600 block print:text-black">({horasLiquidas}h)</span>
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap font-semibold text-slate-900 print:text-black">
                            R$ {valorSubtotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Resumo Consolidado de Fechamento */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 print:bg-white print:border-black">
            <div className="p-3 bg-white rounded-lg border border-slate-200 print:border-black">
              <span className="text-[11px] text-slate-500 font-medium block uppercase print:text-black">Total Horas Brutas</span>
              <span className="text-lg font-bold text-slate-900 print:text-black">
                {Math.floor(totalMinutosBrutos / 60)}h {totalMinutosBrutos % 60}m
              </span>
              <span className="text-[10px] text-slate-400 block print:text-black">R$ {valorTotalBruto.toFixed(2)}</span>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200 print:border-black">
              <span className="text-[11px] text-slate-500 font-medium block uppercase print:text-black">Total Descontos</span>
              <span className={`text-lg font-bold ${totalMinutosDescontados > 0 ? 'text-amber-600' : 'text-slate-900'} print:text-black`}>
                -{totalMinutosDescontados} min
              </span>
              <span className="text-[10px] text-amber-600 block print:text-black">-R$ {valorDesconto.toFixed(2)}</span>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200 print:border-black">
              <span className="text-[11px] text-slate-500 font-medium block uppercase print:text-black">Total Horas Faturadas</span>
              <span className="text-lg font-bold text-indigo-600 print:text-black">
                {totalHorasLiquidas}h
              </span>
              <span className="text-[10px] text-slate-500 block print:text-black">({Math.floor(totalMinutosLiquidos / 60)}h {totalMinutosLiquidos % 60}m)</span>
            </div>

            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 print:bg-white print:border-black">
              <span className="text-[11px] text-emerald-800 font-bold block uppercase print:text-black">Total Líquido a Pagar</span>
              <span className="text-xl font-extrabold text-emerald-700 print:text-black">
                R$ {valorTotalLiquido.toFixed(2)}
              </span>
              <span className="text-[10px] text-emerald-600 font-medium block print:text-black">Base: R$ {rateHora.toFixed(2)}/h</span>
            </div>
          </div>

          {/* Declaração de Quitação e Assinaturas */}
          <div className="pt-4 border-t border-slate-200 space-y-8 text-xs text-slate-600 print:border-black print:text-black">
            <p className="leading-relaxed">
              Declaro para os devidos fins que prestei os serviços de docência/atividades pedagógicas descritos acima para a instituição{' '}
              <strong className="text-slate-900 print:text-black">{schoolInfo.razaoSocial}</strong> durante o mês de{' '}
              <strong>{dataFormatada}</strong>, conferindo a exatidão das turmas e horários assinalados, outorgando plena quitação dos honorários correspondentes após a efetivação do pagamento.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-12 pt-8">
              <div className="text-center">
                <div className="border-t border-slate-400 pt-2 w-3/4 mx-auto print:border-black">
                  <p className="font-semibold text-slate-900 print:text-black">{colaborador.name}</p>
                  <p className="text-[11px] text-slate-500 print:text-black">Docente / Prestador(a) de Serviços</p>
                  <p className="text-[10px] text-slate-400 font-mono print:text-black">CPF: {colaborador.cpf}</p>
                </div>
              </div>

              <div className="text-center">
                <div className="border-t border-slate-400 pt-2 w-3/4 mx-auto print:border-black">
                  <p className="font-semibold text-slate-900 print:text-black">{schoolInfo.razaoSocial}</p>
                  <p className="text-[11px] text-slate-500 print:text-black">Direção / Gestão Financeira</p>
                  <p className="text-[10px] text-slate-400 font-mono print:text-black">CNPJ: {schoolInfo.cnpj}</p>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Rodapé com botão de fechar */}
        <div className="px-8 py-4 bg-slate-50 border-t border-slate-200 flex justify-end space-x-3 print:hidden">
          <button
            onClick={onClose}
            className="px-5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 transition shadow-sm"
          >
            Fechar
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center space-x-2 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition shadow-md"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Recibo</span>
          </button>
        </div>

      </div>
    </div>
  );
};
