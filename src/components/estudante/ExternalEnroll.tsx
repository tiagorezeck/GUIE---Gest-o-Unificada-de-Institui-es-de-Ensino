import React, { useState } from 'react';
import { toast } from 'sonner';
import { Course, SchoolInfo, PreEnrollment } from '../../types';
import {
  School,
  User,
  BookOpen,
  Calendar,
  CheckCircle,
  Clock,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Phone,
  Mail,
  ShieldCheck,
  ChevronLeft,
} from 'lucide-react';
import {
  maskCPF,
  maskPhone,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../utils/masks';

interface Props {
  courses: Course[];
  schoolInfo: SchoolInfo;
  onSubmitEnrollment: (
    data: Omit<PreEnrollment, 'id' | 'createdAt' | 'status'>
  ) => PreEnrollment | Promise<{ ok: boolean; preEnrollment?: PreEnrollment; error?: string }>;
  onBackToSystem: () => void;
}

export const ExternalEnroll: React.FC<Props> = ({
  courses,
  schoolInfo,
  onSubmitEnrollment,
  onBackToSystem,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [studentName, setStudentName] = useState('');
  const [cpf, setCpf] = useState('');
  const [birthDate, setBirthDate] = useState('2006-01-01');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const [courseId, setCourseId] = useState(courses[0]?.id || '');
  const [preferredShift, setPreferredShift] = useState<'Manhã' | 'Tarde' | 'Noite' | 'Sábado'>('Noite');
  const [comments, setComments] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [submittedProtocol, setSubmittedProtocol] = useState<string | null>(null);

  const selectedCourse = courses.find((c) => c.id === courseId) || courses[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termsAccepted) {
      toast.error('Por favor, confirme o aceite dos termos para prosseguir.');
      return;
    }
    if (!selectedCourse) {
      toast.error('Selecione um curso válido para enviar a pré-matrícula.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await Promise.resolve(
        onSubmitEnrollment({
          studentName: studentName.trim(),
          cpf: cpf.trim(),
          birthDate,
          email: email.trim(),
          phone: phone.trim(),
          courseId: selectedCourse.id,
          courseName: selectedCourse.name,
          preferredShift,
          comments: comments.trim(),
        })
      );
      if (result && typeof result === 'object' && 'ok' in result && !result.ok) {
        toast.error(result.error || 'Não foi possível enviar a pré-matrícula.');
        return;
      }
      setSubmittedProtocol('MATR-' + Math.floor(100000 + Math.random() * 900000));
    } catch {
      toast.error('Erro de conexão ao enviar sua pré-matrícula. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between">
      {/* Public Header */}
      <header className="bg-white border-b border-slate-200 py-4 px-6 shadow-xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md">
              <School className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                {schoolInfo.name}
              </h1>
              <p className="text-xs text-indigo-600 font-medium">Portal de Matrícula e Inscrição Online</p>
            </div>
          </div>

          <button
            onClick={onBackToSystem}
            className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-indigo-600 hover:bg-slate-50 border border-slate-300 rounded-lg flex items-center space-x-1.5 transition"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Voltar ao Sistema</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 lg:p-6 my-2 sm:my-4">
        {submittedProtocol ? (
          <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-xl border border-slate-200 text-center space-y-6 max-w-2xl mx-auto animate-in zoom-in-95">
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle className="w-12 h-12" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-black text-slate-900">
                Pré-Matrícula Recebida com Sucesso!
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Parabéns, <strong>{studentName}</strong>! Sua solicitação para o curso de{' '}
                <strong>{selectedCourse.name}</strong> foi registrada no sistema da escola.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl inline-block text-left text-xs space-y-1">
              <p className="text-slate-500">Número do Protocolo:</p>
              <p className="font-mono text-xl font-black text-indigo-700 tracking-wider">
                {submittedProtocol}
              </p>
              <p className="text-slate-500 pt-2">
                Nossa equipe da secretaria entrará em contato via WhatsApp no número <strong>{phone}</strong> para formalização do contrato e escolha da sua turma!
              </p>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                onClick={onBackToSystem}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md transition"
              >
                Retornar ao Painel Administrativo
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
            {/* Banner Top */}
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8">
              <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-500/20 text-indigo-300 rounded-full border border-indigo-400/30">
                Inscrições Abertas 2026
              </span>
              <h2 className="text-xl sm:text-3xl font-extrabold tracking-tight mt-3">
                Garanta Sua Vaga em Nossos Cursos
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                Preencha o formulário rápido abaixo. Em poucos minutos sua pré-matrícula estará reservada e nossa secretaria entrará em contato.
              </p>

              {/* Progress Steps */}
              <div className="grid grid-cols-3 gap-2 mt-6 max-w-md">
                {[
                  { num: 1, label: '1. Seus Dados' },
                  { num: 2, label: '2. Curso & Turno' },
                  { num: 3, label: '3. Confirmação' },
                ].map((s) => (
                  <div
                    key={s.num}
                    className={`py-2 px-3 rounded-xl text-center text-xs font-bold transition ${
                      step === s.num
                        ? 'bg-white text-indigo-950 shadow'
                        : step > s.num
                        ? 'bg-indigo-800/80 text-emerald-300'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {s.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Form Steps */}
            <div className="p-6 sm:p-8 text-xs">
              {step === 1 && (
                <div className="space-y-4 animate-in fade-in">
                  <h3 className="font-bold text-base text-slate-900 pb-2 border-b">
                    Dados do Estudante / Interessado
                  </h3>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Mariana dos Santos Oliveira"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">CPF *</label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.cpf}
                        value={cpf}
                        onChange={(e) => setCpf(maskCPF(e.target.value))}
                        className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-mono"
                        required
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Data de Nascimento *
                      </label>
                      <input
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs bg-white"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        E-mail para Contato *
                      </label>
                      <input
                        type="email"
                        placeholder={STANDARD_PLACEHOLDERS.email}
                        value={email}
                        onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                        className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                        required
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Contato / WhatsApp com DDD *
                      </label>
                      <input
                        type="tel"
                        placeholder={STANDARD_PLACEHOLDERS.phone}
                        value={phone}
                        onChange={(e) => setPhone(maskPhone(e.target.value))}
                        className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs font-mono"
                        required
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-4">
                    <button
                      type="button"
                      disabled={!studentName || !phone || !email}
                      onClick={() => setStep(2)}
                      className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold flex items-center space-x-2 shadow-md transition"
                    >
                      <span>Continuar para Curso</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5 animate-in fade-in">
                  <h3 className="font-bold text-base text-slate-900 pb-2 border-b">
                    Curso de Interesse e Disponibilidade de Horário
                  </h3>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-2">
                      Selecione o Curso Desejado: *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {courses.map((c) => {
                        const isSelected = c.id === courseId;
                        return (
                          <div
                            key={c.id}
                            onClick={() => setCourseId(c.id)}
                            className={`p-4 rounded-2xl border cursor-pointer transition ${
                              isSelected
                                ? 'bg-indigo-50 border-indigo-600 ring-2 ring-indigo-500/20'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            <h4 className="font-bold text-slate-900 text-sm">{c.name}</h4>
                            <p className="text-slate-500 text-[11px] mt-1">{c.level}</p>
                            <div className="mt-3 flex justify-between items-center text-xs">
                              <span className="font-extrabold text-indigo-700">
                                R$ {c.monthlyFee.toFixed(2)}/mês
                              </span>
                              <span className="text-slate-400">{c.workloadHours} horas</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-2">
                      Turno de Preferência para Estudar: *
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {(['Manhã', 'Tarde', 'Noite', 'Sábado'] as const).map((shift) => (
                        <button
                          key={shift}
                          type="button"
                          onClick={() => setPreferredShift(shift)}
                          className={`py-3 px-2 rounded-xl text-xs font-bold border transition ${
                            preferredShift === shift
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {shift}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Voltar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center space-x-2 shadow-md transition"
                    >
                      <span>Avançar para Confirmação</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <form onSubmit={handleSubmit} className="space-y-5 animate-in fade-in">
                  <h3 className="font-bold text-base text-slate-900 pb-2 border-b">
                    Revisão e Confirmação da Inscrição
                  </h3>

                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-slate-400 block">Estudante:</span>
                        <p className="font-bold text-slate-900 text-sm">{studentName}</p>
                        <p className="text-slate-600">CPF: {cpf}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Contatos:</span>
                        <p className="text-slate-800 font-medium">{phone}</p>
                        <p className="text-slate-600">{email}</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-slate-400 block">Curso Selecionado:</span>
                        <p className="font-bold text-indigo-900">{selectedCourse.name}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Turno Preferencial:</span>
                        <p className="font-semibold text-slate-800">{preferredShift}</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Algum comentário ou dúvida sobre nivelamento? (Opcional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Ex: Já estudei 1 ano de inglês antes, gostaria de fazer teste de nível..."
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl p-3 outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
                    />
                  </div>

                  <div className="p-4 bg-indigo-50/60 border border-indigo-100 rounded-2xl flex items-start space-x-3">
                    <input
                      type="checkbox"
                      id="terms"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4 cursor-pointer"
                    />
                    <label htmlFor="terms" className="text-[11px] text-slate-700 leading-relaxed cursor-pointer">
                      Concordo com os termos de pré-matrícula da instituição {schoolInfo.name} e autorizo o contato da secretaria escolar para orientações sobre matrículas, horários de turmas e envio de material.
                    </label>
                  </div>

                  <div className="flex justify-between pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="px-4 py-2 border border-slate-300 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Voltar</span>
                    </button>
                    <button
                      type="submit"
                      disabled={!termsAccepted || submitting}
                      className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-extrabold flex items-center space-x-2 shadow-lg hover:shadow-emerald-600/25 transition"
                    >
                      <CheckCircle className="w-5 h-5" />
                      <span>{submitting ? 'Enviando Inscrição...' : 'Finalizar Inscrição Online'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Public Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 px-4 text-center text-xs text-slate-500 space-y-1">
        <p className="font-semibold text-slate-700">{schoolInfo.name}</p>
        <p>{schoolInfo.address} • Fone: {schoolInfo.phone} • {schoolInfo.email}</p>
        <p className="text-[10px] text-slate-400 pt-1">
          © 2026 {schoolInfo.razaoSocial} • CNPJ {schoolInfo.cnpj}
        </p>
      </footer>
    </div>
  );
};
