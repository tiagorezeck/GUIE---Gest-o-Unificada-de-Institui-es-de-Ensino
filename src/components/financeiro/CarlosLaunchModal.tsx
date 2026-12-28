import React, { useState, useRef, useMemo, useEffect } from 'react';
import { toast } from 'sonner';
import {
  X,
  Mic,
  Sparkles,
  Save,
  Loader2,
  Bot,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRightLeft,
  CheckCircle2,
  DollarSign,
  Tag,
  Building2,
  CreditCard,
  MessageSquare,
  Percent,
  TrendingUp,
  Repeat,
  Zap,
  Calendar as CalendarIcon,
  User,
  Camera,
  Upload,
  Trash2,
  Search,
} from 'lucide-react';
import { useSchoolStore } from '../../services/store';
import {
  parseFinancialTextLocally,
  analyzeReceiptImage,
  FinancialDraftExt,
} from '../../services/carlosAssistant';
import { Transaction } from '../../types';

export interface CarlosLaunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStep?: 'input' | 'review';
  defaultType?: 'saida' | 'entrada' | 'transferencia';
  onSaved?: () => void;
}

export function CarlosLaunchModal({
  isOpen,
  onClose,
  initialStep = 'review',
  defaultType = 'saida',
  onSaved,
}: CarlosLaunchModalProps) {
  const store = useSchoolStore();

  const [step, setStep] = useState<'input' | 'review'>(initialStep);
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep(initialStep || 'review');
      setDraft((prev) => ({ ...prev, type: defaultType }));
    }
  }, [isOpen, initialStep, defaultType]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<FinancialDraftExt>({
    type: defaultType,
    amount: 0,
    description: '',
    contact: '',
    person: 'Administrador (Gerente)',
    categoryId: '3.1.01',
    toAccountId: 'acc_caixa',
    paymentMethod: 'Boleto',
    date: new Date().toISOString().split('T')[0],
    installments: 1,
    status: 'confirmado',
    discount: 0,
    interest: 0,
    recurrent: false,
    recurrenceFrequency: 'mensal',
  });

  // Categories from Plano de Contas
  const categoryOptions = useMemo(() => {
    return (store.planoContas || []).length > 0
      ? store.planoContas
      : [
          { codigo: '3.1.01', nome: 'Aluguel & Instalações Prediais', tipo: 'despesa' },
          { codigo: '3.1.02', nome: 'Água (SAAE) & Energia Elétrica', tipo: 'despesa' },
          { codigo: '3.1.03', nome: 'Internet & Telefonia', tipo: 'despesa' },
          { codigo: '3.2.01', nome: 'Material Didático & Impressões', tipo: 'despesa' },
          { codigo: '3.3.01', nome: 'Folha de Pagamento & Salários', tipo: 'despesa' },
          { codigo: '3.4.01', nome: 'Pró-Labore & Retiradas dos Sócios', tipo: 'despesa' },
          { codigo: '1.1.01', nome: 'Mensalidades Escolares & Cursos', tipo: 'receita' },
          { codigo: '1.1.02', nome: 'Matrículas & Taxas de Inscrição', tipo: 'receita' },
          { codigo: '1.2.01', nome: 'Venda de Livros & Uniformes', tipo: 'receita' },
        ];
  }, [store.planoContas]);

  // Accounts
  const accountOptions = useMemo(() => {
    return (store.financialAccounts || []).length > 0
      ? store.financialAccounts
      : [
          { id: 'acc_caixa', name: 'Dinheiro (Caixa Interno)', type: 'caixa_fisico' },
          { id: 'acc_itau', name: 'Banco Itaú (Conta Principal)', type: 'corrente' },
          { id: 'acc_cora', name: 'Banco Cora / NuBank (PIX)', type: 'corrente' },
        ];
  }, [store.financialAccounts]);

  // Speech Recognition Web Speech API
  const handleStartSpeech = () => {
    const windowWithSpeech = window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any };
    const SpeechRecognitionClass = windowWithSpeech.SpeechRecognition || windowWithSpeech.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      toast.info('Reconhecimento de voz não suportado neste navegador. Utilize o Google Chrome.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'pt-BR';

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((result: any) => result[0]?.transcript || '')
          .join('');
        setInputText(transcript);
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleAnalyze = () => {
    if (!inputText.trim()) {
      toast.warning('Por favor, digite ou dite o seu lançamento antes de analisar.');
      return;
    }

    setLoading(true);
    setTimeout(() => {
      const parsed = parseFinancialTextLocally(
        inputText,
        categoryOptions as any,
        accountOptions as any,
        store.students || []
      );

      setDraft(parsed);
      setLoading(false);
      setStep('review');
    }, 350);
  };

  // OCR Receipt Analysis
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrLoading(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const rawResult = String(event.target?.result || '');
      const base64 = rawResult.includes(',') ? rawResult.split(',')[1] : rawResult;
      const result = await analyzeReceiptImage(base64, file.type);
      if (result.ok && result.draft) {
        const parsed = result.draft;
        setDraft((prev) => ({
          ...prev,
          ...parsed,
          description: parsed.description || prev.description,
          amount: parsed.amount ?? prev.amount,
          contact: parsed.contact || prev.contact,
          date: parsed.date || prev.date,
          paymentMethod: parsed.paymentMethod || prev.paymentMethod,
        }));
        toast.success('Comprovante lido pela IA. Revise os dados antes de salvar.');
        setStep('review');
      } else {
        toast.error(
          result.error || 'Não foi possível ler o comprovante. Preencha os dados manualmente.'
        );
      }
      setOcrLoading(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (!draft.description.trim() || draft.amount <= 0) {
      toast.warning('Preencha a descrição e o valor do lançamento.');
      return;
    }

    const effectiveStatus = draft.status === 'confirmado' ? 'Confirmado' : 'Pendente';
    const effectiveCategory =
      categoryOptions.find((c) => c.codigo === draft.categoryId)?.nome ||
      (draft.type === 'entrada' ? 'Mensalidades' : 'Instalações');

    store.addTransaction({
      type: draft.type === 'saida' ? 'despesa' : 'receita',
      description: draft.description,
      category: effectiveCategory,
      amount: Number(draft.amount),
      date: draft.date,
      status: effectiveStatus,
      paymentMethod: draft.paymentMethod || 'Boleto',
    });

    if (onSaved) onSaved();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      {/* Hidden file inputs for OCR */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*,.pdf"
        className="hidden"
        onChange={handleFileUpload}
      />
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileUpload}
      />

      {/* SCREEN 1: FIN - LANÇAMENTO RÁPIDO IA (DITAR OU DIGITAR) */}
      {step === 'input' && (
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 my-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-100 rounded-2xl flex items-center justify-center text-orange-600">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">FIN - Lançamento Rápido IA</h2>
                <p className="text-[11px] text-slate-500">
                  Fale ou digite para classificar contas, água (SAAE), luz e OSs
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Textarea with Mic Button Inside */}
          <div className="relative bg-slate-50 border border-slate-200 rounded-2xl p-4 transition focus-within:ring-2 focus-within:ring-orange-400 focus-within:bg-white">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ex: Paguei 120 da conta de água no boleto hoje..."
              className="w-full h-24 bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none resize-none"
            />
            <button
              onClick={handleStartSpeech}
              title={isListening ? 'Ouvindo microfone...' : 'Clique para ditar por voz'}
              className={`absolute bottom-3 right-3 p-3 rounded-full transition-all shadow-md ${
                isListening
                  ? 'bg-rose-500 text-white animate-pulse ring-4 ring-rose-200'
                  : 'bg-white border border-slate-200 text-orange-600 hover:scale-105'
              }`}
            >
              <Mic className="w-5 h-5" />
            </button>
          </div>

          {/* Info helper bar */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
            <div className="flex items-center gap-1.5 text-slate-600">
              <Bot className="w-3.5 h-3.5 text-orange-600" />
              <span>Reconhece água (SAAE), luz, OSs, contas e categorias</span>
            </div>
            <span className="font-semibold text-orange-600">Voz & Texto</span>
          </div>

          {/* Testes Rápidos / Modelos Prontos */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase text-slate-500 tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-orange-500" />
              <span>TESTES RÁPIDOS / MODELOS PRONTOS</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => setInputText('retirei 500 para o dono no Cora')}
                className="p-3 bg-slate-50 hover:bg-orange-50/50 border border-slate-200 hover:border-orange-200 rounded-2xl text-left transition space-y-0.5"
              >
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <span>👑</span> Retirada (Pró-labore)
                </p>
                <p className="text-[10px] text-slate-500 truncate">retirei 500 para o dono no Cora</p>
              </button>

              <button
                onClick={() => setInputText('Comprei peças VR 1000 Nu para Cora')}
                className="p-3 bg-slate-50 hover:bg-orange-50/50 border border-slate-200 hover:border-orange-200 rounded-2xl text-left transition space-y-0.5"
              >
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <span>📦</span> Compra de Peças / Mat.
                </p>
                <p className="text-[10px] text-slate-500 truncate">Comprei peças VR 1000 Nu...</p>
              </button>

              <button
                onClick={() => setInputText('Paguei Água SAAE 600 Tiago Nu')}
                className="p-3 bg-slate-50 hover:bg-orange-50/50 border border-slate-200 hover:border-orange-200 rounded-2xl text-left transition space-y-0.5"
              >
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <span>💧</span> Pagamentos
                </p>
                <p className="text-[10px] text-slate-500 truncate">Paguei Água SAAE 600 Tiago...</p>
              </button>

              <button
                onClick={() => setInputText('dia 01/08 paguei 450 peças para oficina...')}
                className="p-3 bg-slate-50 hover:bg-orange-50/50 border border-slate-200 hover:border-orange-200 rounded-2xl text-left transition space-y-0.5"
              >
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <span>📅</span> Data Específica
                </p>
                <p className="text-[10px] text-slate-500 truncate">dia 01/08 paguei 450 peças...</p>
              </button>
            </div>
          </div>

          {/* Leitor Inteligente de Comprovantes por IA (OCR) */}
          <div className="p-4 border-2 border-dashed border-slate-200 rounded-2xl space-y-2.5 text-center bg-slate-50/60">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-800">
              <Sparkles className="w-3.5 h-3.5 text-orange-500" />
              <span>Leitor Inteligente de Comprovantes por IA</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Tire foto do PIX/Recibo ou anexe um arquivo para leitura OCR instantânea
            </p>

            <div className="flex gap-2 justify-center pt-1">
              <button
                onClick={() => cameraInputRef.current?.click()}
                disabled={ocrLoading}
                className="py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
              >
                {ocrLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                <span>Tirar Foto Agora</span>
              </button>

              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={ocrLoading}
                className="py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition"
              >
                <Upload className="w-3.5 h-3.5 text-orange-500" />
                <span>Anexar Arquivo</span>
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep('review')}
              className="py-3 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs transition"
            >
              Preencher Manual
            </button>

            <button
              onClick={handleAnalyze}
              disabled={loading || !inputText.trim()}
              className="flex-1 py-3 bg-gradient-to-r from-orange-400 to-orange-500 hover:from-orange-500 hover:to-orange-600 text-white font-bold rounded-2xl text-xs flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>ANALISAR LANÇAMENTO</span>
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 2: LANÇAR CONTA (FIN) - FORMULÁRIO FINANCEIRO COMPLETO */}
      {step === 'review' && (
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95 my-8 max-h-[90vh] overflow-y-auto">
          {/* Top Modal Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-orange-100 rounded-2xl flex items-center justify-center text-orange-600">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Lançar Conta (FIN)</h2>
                <p className="text-[10px] text-slate-500">
                  Classificação financeira, favorecido e centro de custo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setStep('input')}
                className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold rounded-xl flex items-center gap-1 border border-orange-200 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                <span>Usar IA / Voz</span>
              </button>
              <button
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Abas Tipo: SAÍDA (DESPESA), ENTRADA (RECEITA), TRANSFERIR */}
          <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200 gap-1 text-xs">
            <button
              onClick={() => setDraft({ ...draft, type: 'saida' })}
              className={`flex-1 py-2 rounded-xl text-[10px] font-bold tracking-wider transition flex items-center justify-center gap-1.5 ${
                draft.type === 'saida'
                  ? 'bg-white text-rose-600 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5 text-rose-600" />
              <span>SAÍDA (DESPESA)</span>
            </button>

            <button
              onClick={() => setDraft({ ...draft, type: 'entrada' })}
              className={`flex-1 py-2 rounded-xl text-[10px] font-bold tracking-wider transition flex items-center justify-center gap-1.5 ${
                draft.type === 'entrada'
                  ? 'bg-white text-emerald-600 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
              <span>ENTRADA (RECEITA)</span>
            </button>

            <button
              onClick={() => setDraft({ ...draft, type: 'transferencia' })}
              className={`flex-1 py-2 rounded-xl text-[10px] font-bold tracking-wider transition flex items-center justify-center gap-1.5 ${
                draft.type === 'transferencia'
                  ? 'bg-white text-indigo-600 shadow-2xs font-black'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-600" />
              <span>TRANSFERIR</span>
            </button>
          </div>

          {/* IA Extraídos Banner */}
          <div className="p-3 bg-orange-50/70 border border-orange-200 rounded-2xl flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-500" />
              <span className="font-bold text-orange-950 text-[11px] uppercase tracking-wider">
                DADOS EXTRAÍDOS PELA IA
              </span>
              <span className="px-2 py-0.5 bg-white text-slate-700 font-mono text-[10px] font-bold rounded-lg border border-orange-200 flex items-center gap-1">
                <CalendarIcon className="w-2.5 h-2.5 text-slate-400" />
                {draft.date}
              </span>
              <span className="px-2 py-0.5 bg-white text-slate-700 font-mono text-[10px] font-bold rounded-lg border border-orange-200 flex items-center gap-1">
                <CreditCard className="w-2.5 h-2.5 text-slate-400" />
                {draft.paymentMethod || 'Boleto'}
              </span>
            </div>
            <span className="text-[10px] text-slate-400 font-semibold">Pronto para salvar</span>
          </div>

          {/* Amount Display Big Input */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
            <span className="text-xl font-black text-slate-900">R$</span>
            <input
              type="number"
              step="0.01"
              value={draft.amount || ''}
              onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })}
              placeholder="0.00"
              className="text-3xl font-black font-mono bg-transparent text-right outline-none w-full text-slate-900 placeholder-slate-400"
            />
          </div>

          {/* Descrição */}
          <div>
            <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
              DESCRIÇÃO (O QUE FOI?)
            </label>
            <input
              type="text"
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="Ex: Conta de Água, Internet, Almoço da Equipe, Peças..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>

          {/* Grid Favorecido & Responsável */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                FAVORECIDO / FORNECEDOR / CLIENTE
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={draft.contact}
                  onChange={(e) => setDraft({ ...draft, contact: e.target.value })}
                  placeholder="Buscar Favorecido (SAAE...)"
                  className="w-full pl-8 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                RESPONSÁVEL
              </label>
              <select
                value={draft.person}
                onChange={(e) => setDraft({ ...draft, person: e.target.value })}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none"
              >
                <option value="Administrador (Gerente)">Administrador (Gerente)</option>
                <option value="Secretaria Financeira">Secretaria Financeira</option>
                <option value="Coordenação Pedagógica">Coordenação Pedagógica</option>
              </select>
            </div>
          </div>

          {/* Categoria (Plano de Contas) */}
          <div>
            <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
              CATEGORIA (PLANO DE CONTAS) — DIGITE PARA BUSCAR
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
              <select
                value={draft.categoryId}
                onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
                className="w-full pl-8 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none cursor-pointer"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat.codigo} value={cat.codigo}>
                    {cat.codigo} - {cat.nome} ({cat.tipo})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Grid Conta Bancária & Forma de Pagamento */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                CONTA BANCÁRIA
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                <select
                  value={draft.toAccountId}
                  onChange={(e) => setDraft({ ...draft, toAccountId: e.target.value })}
                  className="w-full pl-8 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none cursor-pointer"
                >
                  {accountOptions.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name || 'Conta Principal'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                FORMA DE PAGAMENTO
              </label>
              <select
                value={draft.paymentMethod}
                onChange={(e) => setDraft({ ...draft, paymentMethod: e.target.value })}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none"
              >
                <option value="Boleto">Boleto</option>
                <option value="Pix">Pix</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão de Crédito">Cartão de Crédito</option>
                <option value="Cartão de Débito">Cartão de Débito</option>
              </select>
            </div>
          </div>

          {/* Grid 3: Desconto, Juros, Recorrência */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                % DESCONTO (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={draft.discount || ''}
                onChange={(e) => setDraft({ ...draft, discount: Number(e.target.value) })}
                placeholder="0.00"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium outline-none"
              />
            </div>

            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                ↗ JUROS / MULTA (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={draft.interest || ''}
                onChange={(e) => setDraft({ ...draft, interest: Number(e.target.value) })}
                placeholder="0.00"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium outline-none"
              />
            </div>

            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                ⇄ RECORRÊNCIA / FIXO
              </label>
              <select
                value={draft.recurrent ? draft.recurrenceFrequency : 'nao'}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    recurrent: e.target.value !== 'nao',
                    recurrenceFrequency: e.target.value as any,
                  })
                }
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none"
              >
                <option value="nao">Não</option>
                <option value="mensal">Mensal</option>
                <option value="anual">Anual</option>
              </select>
            </div>
          </div>

          {/* Grid 3: Data, Prestações, Status */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                DATA
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-medium outline-none"
                />
              </div>
            </div>

            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                PRESTAÇÕES
              </label>
              <select
                value={draft.installments}
                onChange={(e) => setDraft({ ...draft, installments: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none"
              >
                <option value="1">1x (À vista)</option>
                <option value="2">2x</option>
                <option value="3">3x</option>
                <option value="6">6x</option>
                <option value="12">12x</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] font-black uppercase text-slate-500 block mb-1">
                STATUS
              </label>
              <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, status: 'confirmado' })}
                  className={`flex-1 py-1.5 rounded-lg text-[9px] font-bold uppercase transition ${
                    draft.status === 'confirmado'
                      ? 'bg-emerald-600 text-white shadow-2xs font-black'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  REALIZADO
                </button>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, status: 'planejado' })}
                  className={`flex-1 py-1.5 rounded-lg text-[9px] font-bold uppercase transition ${
                    draft.status === 'planejado'
                      ? 'bg-amber-500 text-white shadow-2xs font-black'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  PREVISTO
                </button>
              </div>
            </div>
          </div>

          {/* Botões de Ação Final */}
          <div className="flex gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="py-3 px-6 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs transition"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="flex-1 py-3 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-extrabold rounded-2xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition"
            >
              <Save className="w-4 h-4" />
              <span>SALVAR LANÇAMENTO</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
