import React from 'react';
import {
  Users,
  GraduationCap,
  Building,
  CreditCard,
  UserPlus,
  BookOpen,
  Calendar,
  Clock,
  ArrowRight,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  ExternalLink,
  ChevronRight,
  School,
  FileText,
  Megaphone,
} from 'lucide-react';
import { Student, ClassItem, PreEnrollment, Billet, UserProfile, SchoolInfo } from '../../types';
import { HorariosCalendarioView } from '../calendar/HorariosCalendarioView';

interface Props {
  students: Student[];
  classes: ClassItem[];
  preEnrollments: PreEnrollment[];
  billets: Billet[];
  currentUser: UserProfile;
  schoolInfo: SchoolInfo;
  pendingUsersCount?: number;
  onNavigate: (route: string) => void;
  onOpenNewStudent: () => void;
  onOpenAccessManagement?: () => void;
}

export const Home: React.FC<Props> = ({
  students,
  classes,
  preEnrollments,
  billets,
  currentUser,
  schoolInfo,
  pendingUsersCount = 0,
  onNavigate,
  onOpenNewStudent,
  onOpenAccessManagement,
}) => {
  const activeStudents = students.filter((s) => s.status === 'Ativo');
  const pendingPreEnrollments = preEnrollments.filter((p) => p.status === 'Pendente');
  const openBillets = billets.filter((b) => b.status === 'Aberto');
  const overdueBillets = billets.filter((b) => b.status === 'Vencido');
  const activeClasses = classes.filter((c) => c.status === 'Em andamento' || c.status === 'Aberta');

  const todayName = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' }).format(new Date());
  const formattedToday = new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 shadow-xl border border-slate-800">
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center space-x-2 px-3 py-1 bg-indigo-500/20 border border-indigo-400/30 rounded-full text-indigo-300 text-xs font-medium">
            <School className="w-3.5 h-3.5" />
            <span>{schoolInfo.name} • {formattedToday}</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            Olá, {currentUser.name.split(' ')[0]}!
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Bem-vindo ao painel integrado do Sistema Escolar. Gerencie matrículas, turmas, diário docente e fluxo financeiro em uma plataforma unificada.
          </p>

          <div className="pt-2 flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigate('/secretaria')}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow hover:shadow-emerald-500/25 transition flex items-center space-x-1.5"
            >
              <Users className="w-4 h-4" />
              <span>Secretaria Escolar</span>
            </button>

            <button
              onClick={() => onNavigate('/comercial')}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow hover:shadow-indigo-500/25 transition flex items-center space-x-1.5"
            >
              <TrendingUp className="w-4 h-4" />
              <span>Comercial & Funil</span>
            </button>

            <button
              onClick={() => onNavigate('/marketing')}
              className="px-3.5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold shadow hover:shadow-purple-500/25 transition flex items-center space-x-1.5"
            >
              <Megaphone className="w-4 h-4" />
              <span>Marketing & CAC</span>
            </button>

            <button
              onClick={() => onNavigate('/professores')}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-semibold shadow hover:shadow-amber-500/25 transition flex items-center space-x-1.5"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Pedagógico (Docente)</span>
            </button>

            <button
              onClick={() => onNavigate('/adm')}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5"
            >
              <Building className="w-4 h-4" />
              <span>Financeiro & ADM</span>
            </button>
          </div>
        </div>

        {/* Decorative backdrop shapes */}
        <div className="absolute right-0 top-0 -mt-10 -mr-10 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Pending First-Access Approvals Banner (Admin, Sócio & Diretor) */}
      {(currentUser.role === 'master' || currentUser.role === 'socio' || currentUser.role === 'diretor') && pendingUsersCount > 0 && onOpenAccessManagement && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-950 font-mono tabular-nums">
                {pendingUsersCount} solicitação(ões) de primeiro acesso aguardando autorização
              </p>
              <p className="text-xs text-amber-800">
                Novos usuários cadastrados precisam da sua aprovação para entrar no sistema.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAccessManagement}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Revisar & Aprovar Acessos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {/* Card 1: Alunos */}
        <div
          onClick={() => onNavigate('/secretaria')}
          className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 hover:border-indigo-300 hover:shadow-md cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Alunos Ativos
            </span>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl group-hover:scale-110 transition-transform">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{activeStudents.length}</span>
            <span className="text-xs text-slate-400 ml-2">de {students.length} cadastrados</span>
          </div>
          <p className="mt-2 text-xs text-emerald-600 flex items-center gap-1 font-medium">
            <TrendingUp className="w-3.5 h-3.5" /> 100% ativos e matriculados
          </p>
        </div>

        {/* Card 2: Turmas */}
        <div
          onClick={() => onNavigate('/secretaria')}
          className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 hover:border-indigo-300 hover:shadow-md cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Turmas em Curso
            </span>
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl group-hover:scale-110 transition-transform">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{activeClasses.length}</span>
            <span className="text-xs text-slate-400 ml-2">turmas ativas</span>
          </div>
          <p className="mt-2 text-xs text-indigo-600 font-medium">
            Inglês, Espanhol & Informática
          </p>
        </div>

        {/* Card 3: Pré-Matrículas */}
        <div
          onClick={() => onNavigate('/secretaria')}
          className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 hover:border-amber-300 hover:shadow-md cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Pré-Matrículas
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl group-hover:scale-110 transition-transform">
              <UserPlus className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{pendingPreEnrollments.length}</span>
            <span className="text-xs text-slate-400 ml-2">novas solicitações</span>
          </div>
          <p className="mt-2 text-xs text-amber-600 font-medium flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Aguardando efetivação
          </p>
        </div>

        {/* Card 4: Boletos / Finanças */}
        <div
          onClick={() => onNavigate('/adm')}
          className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 hover:border-rose-300 hover:shadow-md cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Boletos Pendentes
            </span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl group-hover:scale-110 transition-transform">
              <CreditCard className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-3xl font-bold text-slate-900">{openBillets.length}</span>
            <span className="text-xs text-rose-600 font-semibold ml-2">
              ({overdueBillets.length} vencidos)
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 font-medium">
            Prontos para baixa na administração
          </p>
        </div>
      </div>

      {/* SEÇÃO PRINCIPAL: CALENDÁRIO DE HORÁRIOS COM DIAS, TURMAS E EVENTOS AGENDADOS (OUTLOOK STYLE) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-600" />
              <span>Calendário de Horários, Turmas & Eventos</span>
            </h2>
            <p className="text-xs text-slate-500">
              Grade horária com as turmas fixadas e eventos escolares agendados (visualização em tabela quadrada ou lista)
            </p>
          </div>
        </div>

        <HorariosCalendarioView onNavigateToClass={() => onNavigate('/secretaria')} />
      </div>

      {/* Main Grid: Modules & Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Quick Module Navigation & Actions */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">
                Ações Rápidas por Módulo
              </h2>
              <span className="text-xs text-slate-400">Atalhos do Sistema</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Secretaria Box */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center space-x-2 text-indigo-700 font-semibold text-sm">
                  <Users className="w-4 h-4" />
                  <span>Secretaria</span>
                </div>
                <p className="text-xs text-slate-500">
                  Gerenciamento de alunos, turmas, fichas cadastrais e matrículas.
                </p>
                <div className="space-y-1.5 pt-1">
                  <button
                    onClick={() => {
                      onNavigate('/secretaria');
                      onOpenNewStudent();
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-indigo-700 hover:bg-indigo-100/60 rounded-lg font-medium flex items-center justify-between transition"
                  >
                    <span>+ Novo Aluno</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onNavigate('/secretaria')}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-200 rounded-lg font-medium flex items-center justify-between transition"
                  >
                    <span>Ver Todas Turmas</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Professores Box */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center space-x-2 text-emerald-700 font-semibold text-sm">
                  <GraduationCap className="w-4 h-4" />
                  <span>Professores</span>
                </div>
                <p className="text-xs text-slate-500">
                  Chamada diária, controle de frequência e lançamento de notas.
                </p>
                <div className="space-y-1.5 pt-1">
                  <button
                    onClick={() => onNavigate('/professores')}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-emerald-700 hover:bg-emerald-100/60 rounded-lg font-medium flex items-center justify-between transition"
                  >
                    <span>Diário de Classe</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onNavigate('/professores')}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-200 rounded-lg font-medium flex items-center justify-between transition"
                  >
                    <span>Fazer Chamada</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Administração Box */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center space-x-2 text-blue-700 font-semibold text-sm">
                  <Building className="w-4 h-4" />
                  <span>Administração</span>
                </div>
                <p className="text-xs text-slate-500">
                  Baixa de boletos, carnê de pagamento, contratos e fluxo de caixa.
                </p>
                <div className="space-y-1.5 pt-1">
                  <button
                    onClick={() => onNavigate('/adm')}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-blue-700 hover:bg-blue-100/60 rounded-lg font-medium flex items-center justify-between transition"
                  >
                    <span>Baixa de Boletos</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onNavigate('/adm')}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-200 rounded-lg font-medium flex items-center justify-between transition"
                  >
                    <span>Ver Contratos</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Turmas em Destaque */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Grade de Turmas Ativas
                </h3>
                <p className="text-xs text-slate-500">Cursos regulares e horários</p>
              </div>
              <button
                onClick={() => onNavigate('/secretaria')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
              >
                <span>Ver todas</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {classes.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg transition"
                >
                  <div className="space-y-0.5">
                    <span className="font-bold text-slate-900 text-sm">{c.name}</span>
                    <p className="text-slate-500">{c.courseName} • {c.teacherName}</p>
                    <p className="text-slate-400">
                      Dias: <strong className="text-slate-600">{c.scheduleDays.join(', ')}</strong> ({c.scheduleTime}) • {c.room}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-2 py-0.5 bg-indigo-50 text-indigo-700 font-semibold rounded text-[11px]">
                      {c.enrolledStudentIds.length} / {c.maxCapacity} alunos
                    </span>
                    <span className="block text-[10px] text-slate-400 mt-1">
                      Status: {c.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Pre-Enrollments & External Registration Link */}
        <div className="space-y-6">
          {/* External Registration Link Card */}
          <div className="bg-gradient-to-br from-indigo-900 to-indigo-800 text-white rounded-2xl p-6 shadow-md space-y-4">
            <div className="flex items-center space-x-2.5">
              <span className="p-2 bg-white/10 rounded-xl">
                <ExternalLink className="w-5 h-5 text-indigo-200" />
              </span>
              <div>
                <h3 className="font-bold text-sm">Portal de Pré-Matrícula</h3>
                <p className="text-[11px] text-indigo-200">Página pública para novos alunos</p>
              </div>
            </div>
            <p className="text-xs text-indigo-100 leading-relaxed">
              Compartilhe este link com novos interessados para que preencham o formulário de matrícula online diretamente pelo celular ou computador.
            </p>
            <button
              onClick={() => onNavigate('/estudante/matricula')}
              className="w-full py-2.5 bg-white text-indigo-900 hover:bg-indigo-50 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2 shadow-xs"
            >
              <span>Abrir Formulário de Pré-Matrícula</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Recent Pre-Enrollments */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Pré-Matrículas Recentes
              </h3>
              <span className="text-xs font-semibold px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full">
                {pendingPreEnrollments.length} pendentes
              </span>
            </div>

            <div className="space-y-3 text-xs">
              {preEnrollments.map((pre) => (
                <div
                  key={pre.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{pre.studentName}</span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                        pre.status === 'Pendente'
                          ? 'bg-amber-100 text-amber-800'
                          : pre.status === 'Matriculado'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {pre.status}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Interesse: <strong className="text-slate-800">{pre.courseName}</strong> ({pre.preferredShift})
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Fone: {pre.phone} • {pre.email}
                  </p>
                </div>
              ))}
            </div>

            <button
              onClick={() => onNavigate('/secretaria')}
              className="w-full mt-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold transition text-center"
            >
              Gerenciar Pré-Matrículas na Secretaria
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
