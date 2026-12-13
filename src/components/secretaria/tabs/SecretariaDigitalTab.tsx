import React, { useState } from 'react';
import { DocumentRequest, Student, NotificationLog, Billet, Contract } from '../../../types';
import {
  FileText,
  CheckCircle,
  Clock,
  Send,
  PlusCircle,
  Search,
  Printer,
  MessageCircle,
  Mail,
  ShieldCheck,
  Check,
  Filter,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatDateBRL, getCertificateReleaseStatus } from '../../../utils/contractEngine';

interface Props {
  documentRequests: DocumentRequest[];
  students: Student[];
  billets?: Billet[];
  contracts?: Contract[];
  notificationLogs?: NotificationLog[];
  onUpdateStatus: (id: string, status: DocumentRequest['status'], pickupNotes?: string) => void;
  onRequestDoc: (studentId: string, studentName: string, docType: string, pickupNotes?: string) => void;
  onOpenWhatsApp: (defaultRecipient?: string, defaultPhone?: string, defaultEmail?: string, presetMessage?: string) => void;
}

export const SecretariaDigitalTab: React.FC<Props> = ({
  documentRequests,
  students,
  billets = [],
  contracts = [],
  notificationLogs = [],
  onUpdateStatus,
  onRequestDoc,
  onOpenWhatsApp,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'solicitacoes' | 'disparos'>('solicitacoes');
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');
  const [docType, setDocType] = useState('Declaração de Matrícula & Frequência');
  const [pickupNotes, setPickupNotes] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [previewDoc, setPreviewDoc] = useState<DocumentRequest | null>(null);

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const st = students.find((s) => s.id === selectedStudentId);
    if (!st) return;
    onRequestDoc(st.id, st.name, docType, pickupNotes.trim() || undefined);
    setShowNewModal(false);
    setPickupNotes('');
  };

  const filteredRequests = documentRequests.filter((req) => {
    const matchesSearch =
      req.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.docType.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'todos' || req.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const countPending = documentRequests.filter((d) => d.status === 'Pendente').length;
  const countProcessing = documentRequests.filter((d) => d.status === 'Processando').length;
  const countAvailable = documentRequests.filter((d) => d.status === 'Disponível').length;
  const countDelivered = documentRequests.filter((d) => d.status === 'Entregue').length;

  const isCertificateDocType = (typeStr?: string) =>
    String(typeStr || '').toLowerCase().includes('certificado');

  const handleAdvanceStatus = (
    req: DocumentRequest,
    nextStatus: DocumentRequest['status']
  ) => {
    if (
      isCertificateDocType(req.docType) &&
      (nextStatus === 'Disponível' || nextStatus === 'Entregue')
    ) {
      const studentContract = contracts.find((c) => c.studentId === req.studentId);
      const certStatus = getCertificateReleaseStatus(req.studentId, billets, studentContract);
      if (!certStatus.canRelease) {
        toast.error(
          certStatus.reason ||
            'O certificado só pode ser liberado/entregue após o pagamento da última parcela!'
        );
        return;
      }
    }
    onUpdateStatus(req.id, nextStatus);
  };

  const handleNotifyStudentWhatsApp = (req: DocumentRequest) => {
    const student = students.find((s) => s.id === req.studentId);
    const phone = student?.phone || '';
    const email = student?.email || '';
    const message = `Olá ${req.studentName}, informamos que sua solicitação de "${req.docType}" na Secretaria Escolar foi atualizada para "${req.status}". ${
      req.status === 'Disponível'
        ? 'O documento já está pronto para download ou retirada com autenticação digital.'
        : 'Estamos processando seu documento com agilidade.'
    }`;
    onOpenWhatsApp(req.studentName, phone, email, message);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner and Actions */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            Secretaria Digital & Documentação Automatizada
          </h2>
          <p className="text-xs text-slate-500">
            Processamento de pedidos de documentos digitais e histórico de disparos transacionais via WhatsApp e E-mail.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={() => onOpenWhatsApp()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
          >
            <Send className="w-4 h-4" />
            <span>Novo Disparo WhatsApp / Email</span>
          </button>
          <button
            onClick={() => setShowNewModal(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 shadow-xs transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Emitir Nova Solicitação</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Pendentes</span>
          <p className="text-2xl font-bold text-amber-600 mt-1">{countPending}</p>
          <span className="text-[10px] text-slate-400">Aguardando análise</span>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Em Preparação</span>
          <p className="text-2xl font-bold text-blue-600 mt-1">{countProcessing}</p>
          <span className="text-[10px] text-slate-400">Em conferência e assinatura</span>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Disponíveis</span>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{countAvailable}</p>
          <span className="text-[10px] text-slate-400">Prontos p/ download</span>
        </div>
        <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase">Entregues</span>
          <p className="text-2xl font-bold text-slate-700 mt-1">{countDelivered}</p>
          <span className="text-[10px] text-slate-400">Finalizados com sucesso</span>
        </div>
      </div>

      {/* Sub tabs: Solicitações vs Disparos */}
      <div className="flex border-b border-slate-200 bg-white rounded-2xl px-3 pt-2 shadow-xs border">
        <button
          onClick={() => setActiveSubTab('solicitacoes')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeSubTab === 'solicitacoes'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Solicitações de Documentos ({documentRequests.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('disparos')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center space-x-2 ${
            activeSubTab === 'disparos'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageCircle className="w-4 h-4" />
          <span>Histórico de Comunicações ({notificationLogs.length})</span>
        </button>
      </div>

      {activeSubTab === 'solicitacoes' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white p-3.5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Buscar por aluno ou tipo de documento..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-xl outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center space-x-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold text-slate-600">Filtrar status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-slate-300 rounded-xl px-2.5 py-1.5 outline-none bg-white font-medium"
              >
                <option value="todos">Todos ({documentRequests.length})</option>
                <option value="Pendente">Pendente ({countPending})</option>
                <option value="Processando">Processando ({countProcessing})</option>
                <option value="Disponível">Disponível ({countAvailable})</option>
                <option value="Entregue">Entregue ({countDelivered})</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden text-xs">
            <table className="w-full text-left">
              <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                <tr>
                  <th className="p-3.5">Aluno(a)</th>
                  <th className="p-3.5">Documento</th>
                  <th className="p-3.5">Data do Pedido</th>
                  <th className="p-3.5">Observação / Finalidade</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Ações & Disparos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      Nenhuma solicitação encontrada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredRequests.map((req) => {
                    const isCert = isCertificateDocType(req.docType);
                    const stContract = contracts.find((c) => c.studentId === req.studentId);
                    const certStatus = isCert
                      ? getCertificateReleaseStatus(req.studentId, billets, stContract)
                      : null;

                    return (
                      <tr key={req.id} className="hover:bg-slate-50 transition">
                        <td className="p-3.5">
                          <span className="font-bold text-slate-900 block">{req.studentName}</span>
                          <span className="text-[10px] text-slate-400">ID: {req.studentId}</span>
                        </td>
                        <td className="p-3.5">
                          <span className="font-semibold text-slate-800 block">{req.docType}</span>
                          {certStatus && (
                            <span
                              className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                !certStatus.canRelease
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : certStatus.hasBillets
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                              title={
                                certStatus.reason ||
                                'Todas as parcelas quitadas — entrega do certificado liberada.'
                              }
                            >
                              {!certStatus.canRelease ? (
                                <>
                                  <Lock className="w-3 h-3" />
                                  <span>
                                    Retido • Faltam {certStatus.unpaidCount} parcela(s)
                                  </span>
                                </>
                              ) : certStatus.hasBillets ? (
                                <span>
                                  Última parcela quitada ({certStatus.paidCount}/{certStatus.totalInstallments})
                                </span>
                              ) : (
                                <span>Conferir quitação da última parcela</span>
                              )}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-slate-500 whitespace-nowrap">
                          {new Date(req.requestDate).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="p-3.5 text-slate-600 max-w-xs truncate" title={req.pickupNotes}>
                          {req.pickupNotes || 'Solicitação online padrão'}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              req.status === 'Disponível' || req.status === 'Entregue'
                                ? 'bg-emerald-100 text-emerald-800'
                                : req.status === 'Processando'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {req.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end space-x-1.5">
                            {/* Notify via WhatsApp button */}
                            <button
                              onClick={() => handleNotifyStudentWhatsApp(req)}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg transition"
                              title="Notificar Aluno via WhatsApp"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>

                            {/* Preview / Digital stamp */}
                            <button
                              onClick={() => setPreviewDoc(req)}
                              className="p-1.5 text-slate-700 hover:bg-slate-100 rounded-lg transition"
                              title="Visualizar / Imprimir Documento"
                            >
                              <Printer className="w-4 h-4" />
                            </button>

                            {/* Status progression buttons */}
                            {req.status === 'Pendente' && (
                              <button
                                onClick={() => handleAdvanceStatus(req, 'Processando')}
                                className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded font-medium"
                              >
                                Processar
                              </button>
                            )}
                            {req.status === 'Processando' && (
                              <button
                                onClick={() => handleAdvanceStatus(req, 'Disponível')}
                                className={`px-2.5 py-1 rounded font-medium ${
                                  certStatus && !certStatus.canRelease
                                    ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                                title={
                                  certStatus && !certStatus.canRelease
                                    ? certStatus.reason
                                    : 'Disponibilizar documento'
                                }
                              >
                                Disponibilizar
                              </button>
                            )}
                            {req.status === 'Disponível' && (
                              <button
                                onClick={() => handleAdvanceStatus(req, 'Entregue')}
                                className={`px-2.5 py-1 rounded font-medium ${
                                  certStatus && !certStatus.canRelease
                                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                                    : 'bg-slate-800 text-white hover:bg-slate-700'
                                }`}
                                title={
                                  certStatus && !certStatus.canRelease
                                    ? certStatus.reason
                                    : 'Concluir Entrega'
                                }
                              >
                                Concluir Entrega
                              </button>
                            )}
                            {req.status === 'Entregue' && (
                              <span className="text-emerald-700 font-medium text-[11px] flex items-center gap-1 justify-end">
                                <Check className="w-3.5 h-3.5" /> Entregue
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Disparos Sub-tab */}
      {activeSubTab === 'disparos' && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden text-xs">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-900">Registro de Comunicações Transacionais</h3>
              <p className="text-[11px] text-slate-500">
                Disparos realizados automaticamente ou manualmente para alunos e responsáveis financeiros.
              </p>
            </div>
            <button
              onClick={() => onOpenWhatsApp()}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Novo Disparo</span>
            </button>
          </div>

          <table className="w-full text-left">
            <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
              <tr>
                <th className="p-3.5">Canal</th>
                <th className="p-3.5">Destinatário</th>
                <th className="p-3.5">Conteúdo da Mensagem</th>
                <th className="p-3.5">Data / Hora</th>
                <th className="p-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {notificationLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    Nenhum disparo registrado ainda.
                  </td>
                </tr>
              ) : (
                notificationLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-bold">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] ${
                          log.channel === 'WhatsApp'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {log.channel === 'WhatsApp' ? (
                          <MessageCircle className="w-3 h-3" />
                        ) : (
                          <Mail className="w-3 h-3" />
                        )}
                        {log.channel}
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-slate-900">{log.recipientName}</td>
                    <td className="p-3.5 text-slate-600 max-w-md">{log.message}</td>
                    <td className="p-3.5 text-slate-500 whitespace-nowrap">
                      {new Date(log.sentAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="p-3.5">
                      <span className="text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" /> {log.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* New Request Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Registrar Solicitação de Documento</h3>
              <button onClick={() => setShowNewModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleCreateRequest} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Aluno(a) Solicitante *</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none bg-white font-semibold"
                  required
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.className})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Tipo de Documento Oficial *</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none bg-white font-semibold"
                >
                  <option value="Declaração de Matrícula & Frequência">Declaração de Matrícula & Frequência</option>
                  <option value="Histórico Escolar Parcial">Histórico Escolar Parcial</option>
                  <option value="Certificado de Conclusão de Módulo">Certificado de Conclusão de Módulo</option>
                  <option value="Declaração de Quitação Financeira">Declaração de Quitação Financeira</option>
                  <option value="Ementa do Curso & Conteúdo Programático">Ementa do Curso & Conteúdo Programático</option>
                </select>
              </div>

              {isCertificateDocType(docType) &&
                selectedStudentId &&
                (() => {
                  const stContract = contracts.find((c) => c.studentId === selectedStudentId);
                  const certStatus = getCertificateReleaseStatus(
                    selectedStudentId,
                    billets,
                    stContract
                  );
                  if (certStatus.canRelease) return null;
                  return (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Aviso Financeiro:</strong> {certStatus.reason}
                      </span>
                    </div>
                  );
                })()}

              <div>
                <label className="block font-medium text-slate-700 mb-1">Observações ou Motivo da Solicitação</label>
                <textarea
                  rows={2}
                  value={pickupNotes}
                  onChange={(e) => setPickupNotes(e.target.value)}
                  placeholder="Ex: Para comprovação em processo seletivo / estágio..."
                  className="w-full border border-slate-300 rounded-lg p-2 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Cadastrar Solicitação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Digital Document Modal */}
      {previewDoc && (() => {
        const isCert = isCertificateDocType(previewDoc.docType);
        const stContract = contracts.find((c) => c.studentId === previewDoc.studentId);
        const certStatus = isCert
          ? getCertificateReleaseStatus(previewDoc.studentId, billets, stContract)
          : null;
        const isBlocked = Boolean(certStatus && !certStatus.canRelease);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in-95">
              <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Visualização do Documento Digital Autenticado
                </h3>
                <button onClick={() => setPreviewDoc(null)} className="text-slate-400 hover:text-white">✕</button>
              </div>

              <div className="p-8 space-y-6 text-slate-800 bg-slate-50/50">
                {isBlocked && certStatus && (
                  <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-900 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Entrega do Certificado Bloqueada por Parcelas em Aberto</p>
                      <p className="text-[11px] mt-0.5">
                        {certStatus.reason}
                        {certStatus.lastInstallmentDueDate
                          ? ` (Vencimento previsto da última parcela: ${formatDateBRL(certStatus.lastInstallmentDueDate)})`
                          : ''}
                      </p>
                    </div>
                  </div>
                )}
                <div className="text-center border-b pb-4">
                  <h2 className="text-lg font-bold text-slate-900 uppercase tracking-wide">
                    Secretaria Escolar — GUIE
                  </h2>
                  <p className="text-xs text-slate-500">Secretaria Escolar Geral • Documento Digital Autenticado</p>
                  <div className="mt-4 inline-block px-3 py-1 bg-indigo-100 text-indigo-900 font-bold rounded-lg text-xs">
                    {previewDoc.docType}
                  </div>
                </div>

                <div className="text-xs space-y-3 leading-relaxed">
                  <p>
                    Certificamos para os devidos fins que o(a) aluno(a){' '}
                    <strong className="text-slate-900 font-bold underline">{previewDoc.studentName}</strong> encontra-se
                    devidamente registrado(a) nesta instituição de ensino.
                  </p>
                  <p>
                    A presente certidão é emitida com status <strong>{previewDoc.status}</strong> em{' '}
                    {new Date(previewDoc.requestDate).toLocaleDateString('pt-BR')}, sob o protocolo{' '}
                    <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono text-slate-800">{previewDoc.id}</code>.
                  </p>
                  <p className="text-slate-500 italic">
                    Observações complementares: {previewDoc.pickupNotes || 'Documento autenticado eletronicamente.'}
                  </p>
                </div>

                <div className="border-t pt-4 flex items-center justify-between text-[11px] text-slate-500">
                  <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                    <ShieldCheck className="w-4 h-4" />
                    Assinatura Digital Válida
                  </div>
                  <span>Código de Verificação: {previewDoc.id.toUpperCase()}-VERIFIED</span>
                </div>
              </div>

              <div className="p-4 bg-slate-100 flex justify-end gap-2 border-t border-slate-200">
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold"
                >
                  Fechar
                </button>
                <button
                  disabled={isBlocked}
                  onClick={() => {
                    if (isBlocked) {
                      toast.error(certStatus?.reason || 'Aguarde o pagamento da última parcela.');
                      return;
                    }
                    window.print();
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs ${
                    isBlocked
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  }`}
                >
                  {isBlocked ? <Lock className="w-3.5 h-3.5" /> : <Printer className="w-3.5 h-3.5" />}
                  <span>{isBlocked ? 'Aguardando Quitação' : 'Imprimir Documento'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
