import React, { useState } from 'react';
import {
  Home,
  Users,
  BookOpen,
  CheckCircle,
  XCircle,
  AlertCircle,
  Save,
  PlusCircle,
  Calendar,
  Clock,
  Sparkles,
  FileCheck,
} from 'lucide-react';
import {
  Student,
  ClassItem,
  AttendanceRecord,
  GradeRecord,
  LessonLog,
  Teacher,
  UserProfile,
} from '../../types';

interface Props {
  classes: ClassItem[];
  students: Student[];
  teachers: Teacher[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  lessonLogs: LessonLog[];
  currentUser: UserProfile;
  onSaveAttendance: (record: Omit<AttendanceRecord, 'id'>) => void;
  onSaveGrade: (grade: Omit<GradeRecord, 'id' | 'finalAverage' | 'status'>) => void;
  onAddLessonLog: (log: Omit<LessonLog, 'id'>) => void;
  onOpenStudentDetails: (student: Student) => void;
}

export const Professores: React.FC<Props> = ({
  classes,
  students,
  teachers,
  attendance,
  grades,
  lessonLogs,
  currentUser,
  onSaveAttendance,
  onSaveGrade,
  onAddLessonLog,
  onOpenStudentDetails,
}) => {
  const [activeTab, setActiveTab] = useState<number>(2); // Default to Turmas/Diário
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id || '');
  const [diarySubTab, setDiarySubTab] = useState<'chamada' | 'notas' | 'aulas'>('chamada');

  // Attendance state
  const [attendanceDate, setAttendanceDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  const selectedClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const classStudents = selectedClass
    ? students.filter((s) => selectedClass.enrolledStudentIds.includes(s.id))
    : [];

  // Attendance map: studentId -> 'P' | 'F' | 'FJ'
  const currentAttendanceRecord = attendance.find(
    (a) => a.classId === selectedClass?.id && a.date === attendanceDate
  );

  const [localAttendanceMap, setLocalAttendanceMap] = useState<Record<string, 'P' | 'F' | 'FJ'>>({});

  // Synchronize when date or class changes
  React.useEffect(() => {
    const map: Record<string, 'P' | 'F' | 'FJ'> = {};
    classStudents.forEach((st) => {
      const existing = currentAttendanceRecord?.entries.find((e) => e.studentId === st.id);
      map[st.id] = existing ? existing.status : 'P';
    });
    setLocalAttendanceMap(map);
  }, [selectedClassId, attendanceDate, currentAttendanceRecord]);

  const handleSetStatus = (studentId: string, status: 'P' | 'F' | 'FJ') => {
    setLocalAttendanceMap((prev) => ({ ...prev, [studentId]: status }));
  };

  const handleSaveAttendance = () => {
    if (!selectedClass) return;
    const entries = classStudents.map((st) => ({
      studentId: st.id,
      studentName: st.name,
      status: localAttendanceMap[st.id] || 'P',
    }));

    onSaveAttendance({
      classId: selectedClass.id,
      date: attendanceDate,
      entries,
    });
  };

  // Grade Edit State
  const [editingGradeStudentId, setEditingGradeStudentId] = useState<string | null>(null);
  const [gradeExam1, setGradeExam1] = useState<number>(8);
  const [gradeExam2, setGradeExam2] = useState<number>(8);
  const [gradeActivities, setGradeActivities] = useState<number>(8);
  const [gradeObs, setGradeObs] = useState<string>('');

  const handleStartEditGrade = (st: Student) => {
    const existing = grades.find(
      (g) => g.classId === selectedClass?.id && g.studentId === st.id
    );
    setEditingGradeStudentId(st.id);
    setGradeExam1(existing ? existing.exam1 : 8.0);
    setGradeExam2(existing ? existing.exam2 : 8.0);
    setGradeActivities(existing ? existing.activities : 8.0);
    setGradeObs(existing?.teacherObservations || '');
  };

  const handleSaveGradeForm = (e: React.FormEvent, st: Student) => {
    e.preventDefault();
    if (!selectedClass) return;

    onSaveGrade({
      classId: selectedClass.id,
      studentId: st.id,
      studentName: st.name,
      exam1: gradeExam1,
      exam2: gradeExam2,
      activities: gradeActivities,
      teacherObservations: gradeObs,
    });

    setEditingGradeStudentId(null);
  };

  // New Lesson Log State
  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0]);
  const [logTopic, setLogTopic] = useState('');
  const [logSummary, setLogSummary] = useState('');
  const [logHomework, setLogHomework] = useState('');
  const [showAddLogModal, setShowAddLogModal] = useState(false);

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) return;

    onAddLessonLog({
      classId: selectedClass.id,
      date: logDate,
      topic: logTopic,
      summary: logSummary,
      homework: logHomework,
    });

    setLogTopic('');
    setLogSummary('');
    setLogHomework('');
    setShowAddLogModal(false);
  };

  const classLogs = selectedClass
    ? lessonLogs.filter((l) => l.classId === selectedClass.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Top Tabs: Dashboard, Alunos, Turmas / Diário */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-x-auto">
        <div className="flex border-b border-slate-200 min-w-max">
          {[
            { label: 'Dashboard do Professor', icon: Home, idx: 0 },
            { label: 'Meus Alunos', icon: Users, idx: 1 },
            { label: 'Turmas & Diário de Classe', icon: BookOpen, idx: 2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.idx;
            return (
              <button
                key={tab.label}
                onClick={() => setActiveTab(tab.idx)}
                className={`py-3.5 px-6 flex items-center space-x-2 text-xs font-semibold border-b-2 transition ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 0: DASHBOARD */}
      {activeTab === 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Minhas Turmas</span>
              <p className="text-3xl font-bold text-slate-900 mt-2">{classes.length}</p>
              <p className="text-xs text-indigo-600 mt-1">Turmas ativas sob regência</p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Total de Alunos</span>
              <p className="text-3xl font-bold text-slate-900 mt-2">{students.length}</p>
              <p className="text-xs text-emerald-600 mt-1">Alunos frequentes</p>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200">
              <span className="text-xs font-semibold text-slate-500 uppercase">Aulas Registradas</span>
              <p className="text-3xl font-bold text-slate-900 mt-2">{lessonLogs.length}</p>
              <p className="text-xs text-slate-500 mt-1">Planos de aula cumpridos</p>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Aulas e Diários Pendentes de Preenchimento</h3>
            <p className="text-xs text-slate-500">
              Mantenha a frequência e o conteúdo das suas turmas atualizados para relatórios da coordenação e acompanhamento dos pais.
            </p>
            <div className="space-y-2 text-xs">
              {classes.map((cls) => (
                <div key={cls.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-slate-900">{cls.name}</h4>
                    <p className="text-slate-500">{cls.courseName} • {cls.scheduleDays.join(', ')} ({cls.scheduleTime})</p>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedClassId(cls.id);
                      setActiveTab(2);
                    }}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium text-xs transition"
                  >
                    Abrir Diário
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: MEUS ALUNOS */}
      {activeTab === 1 && (
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200 p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-base font-bold text-slate-900">Quadro de Alunos das Turmas</h3>
              <p className="text-xs text-slate-500">Lista completa com acesso a notas e contatos</p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                <tr>
                  <th className="p-3">Aluno</th>
                  <th className="p-3">Turma</th>
                  <th className="p-3">Contato</th>
                  <th className="p-3">Média Atual</th>
                  <th className="p-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((st) => {
                  const gr = grades.find((g) => g.studentId === st.id);
                  return (
                    <tr key={st.id} className="hover:bg-slate-50">
                      <td className="p-3 font-semibold text-slate-900">{st.name}</td>
                      <td className="p-3 text-slate-600">{st.className}</td>
                      <td className="p-3 text-slate-500">{st.phone}</td>
                      <td className="p-3 font-bold text-indigo-700">
                        {gr ? gr.finalAverage.toFixed(1) : '-'}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => onOpenStudentDetails(st)}
                          className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 rounded font-medium"
                        >
                          Ver Ficha
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TURMAS & DIÁRIO DE CLASSE (ClassPanelTeacher) */}
      {activeTab === 2 && (
        <div className="space-y-6">
          {/* Class Picker Header */}
          <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-slate-400 font-medium block">Turma Selecionada</span>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="font-bold text-base text-slate-900 bg-transparent border-none outline-none cursor-pointer"
                >
                  {classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} - {cls.courseName} ({cls.scheduleDays.join('/')})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center space-x-2 text-xs">
              <span className="text-slate-500">
                Professor(a): <strong>{selectedClass?.teacherName}</strong> • {selectedClass?.room}
              </span>
            </div>
          </div>

          {/* Sub Navigation: Chamada / Lançamento de Notas / Conteúdo da Aula */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
            <div className="flex border-b border-slate-200 bg-slate-50 px-6 text-xs font-semibold">
              <button
                onClick={() => setDiarySubTab('chamada')}
                className={`py-3.5 px-4 border-b-2 transition flex items-center space-x-2 ${
                  diarySubTab === 'chamada'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <CheckCircle className="w-4 h-4" />
                <span>1. Chamada / Lista de Presença</span>
              </button>

              <button
                onClick={() => setDiarySubTab('notas')}
                className={`py-3.5 px-4 border-b-2 transition flex items-center space-x-2 ${
                  diarySubTab === 'notas'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileCheck className="w-4 h-4" />
                <span>2. Lançamento de Notas & Avaliações</span>
              </button>

              <button
                onClick={() => setDiarySubTab('aulas')}
                className={`py-3.5 px-4 border-b-2 transition flex items-center space-x-2 ${
                  diarySubTab === 'aulas'
                    ? 'border-indigo-600 text-indigo-600 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-4 h-4" />
                <span>3. Registro de Conteúdo das Aulas</span>
              </button>
            </div>

            {/* SUB-PANEL 1: CHAMADA */}
            {diarySubTab === 'chamada' && (
              <div className="p-6 space-y-5 text-xs animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div className="flex items-center space-x-3">
                    <label className="font-semibold text-slate-700">Data da Aula:</label>
                    <input
                      type="date"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                      className="border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => {
                        const allP: Record<string, 'P' | 'F' | 'FJ'> = {};
                        classStudents.forEach((st) => (allP[st.id] = 'P'));
                        setLocalAttendanceMap(allP);
                      }}
                      className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-medium"
                    >
                      Todos Presentes (P)
                    </button>
                    <button
                      onClick={handleSaveAttendance}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center space-x-1.5 shadow-xs transition"
                    >
                      <Save className="w-4 h-4" />
                      <span>Salvar Chamada</span>
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                      <tr>
                        <th className="p-3">#</th>
                        <th className="p-3">Aluno</th>
                        <th className="p-3">Status de Presença</th>
                        <th className="p-3 text-right">Ficha</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {classStudents.map((st, i) => {
                        const status = localAttendanceMap[st.id] || 'P';
                        return (
                          <tr key={st.id} className="hover:bg-slate-50 transition">
                            <td className="p-3 text-slate-400 font-mono">{i + 1}</td>
                            <td className="p-3 font-semibold text-slate-900">{st.name}</td>
                            <td className="p-3">
                              <div className="flex items-center space-x-2">
                                <button
                                  type="button"
                                  onClick={() => handleSetStatus(st.id, 'P')}
                                  className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                                    status === 'P'
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  P (Presente)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetStatus(st.id, 'F')}
                                  className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                                    status === 'F'
                                      ? 'bg-rose-600 text-white shadow-xs'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  F (Falta)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetStatus(st.id, 'FJ')}
                                  className={`px-3 py-1 rounded-md text-xs font-bold transition ${
                                    status === 'FJ'
                                      ? 'bg-amber-600 text-white shadow-xs'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                >
                                  FJ (Justificada)
                                </button>
                              </div>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => onOpenStudentDetails(st)}
                                className="text-slate-500 hover:text-indigo-600 font-medium"
                              >
                                Ver Aluno
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-PANEL 2: NOTAS */}
            {diarySubTab === 'notas' && (
              <div className="p-6 space-y-4 text-xs animate-in fade-in">
                <div className="flex justify-between items-center pb-2">
                  <p className="text-slate-500">
                    Cálculo da Média: <strong>(Prova 1 × 0.4) + (Prova 2 × 0.4) + (Atividades × 0.2)</strong>. Média para aprovação direta: <strong>7.0</strong>.
                  </p>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 text-[11px] uppercase font-semibold">
                      <tr>
                        <th className="p-3">Aluno</th>
                        <th className="p-3">Prova 1 (0-10)</th>
                        <th className="p-3">Prova 2 (0-10)</th>
                        <th className="p-3">Atividades (0-10)</th>
                        <th className="p-3">Média Final</th>
                        <th className="p-3">Situação</th>
                        <th className="p-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {classStudents.map((st) => {
                        const grade = grades.find(
                          (g) => g.classId === selectedClass?.id && g.studentId === st.id
                        );
                        const isEditing = editingGradeStudentId === st.id;

                        if (isEditing) {
                          return (
                            <tr key={st.id} className="bg-indigo-50/50">
                              <td className="p-3 font-bold text-indigo-900">{st.name}</td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  max="10"
                                  value={gradeExam1}
                                  onChange={(e) => setGradeExam1(Number(e.target.value))}
                                  className="w-16 border border-slate-300 rounded p-1 bg-white font-bold"
                                />
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  max="10"
                                  value={gradeExam2}
                                  onChange={(e) => setGradeExam2(Number(e.target.value))}
                                  className="w-16 border border-slate-300 rounded p-1 bg-white font-bold"
                                />
                              </td>
                              <td className="p-3">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  max="10"
                                  value={gradeActivities}
                                  onChange={(e) => setGradeActivities(Number(e.target.value))}
                                  className="w-16 border border-slate-300 rounded p-1 bg-white font-bold"
                                />
                              </td>
                              <td className="p-3 font-bold text-slate-900">
                                {((gradeExam1 * 0.4) + (gradeExam2 * 0.4) + (gradeActivities * 0.2)).toFixed(1)}
                              </td>
                              <td className="p-3">
                                <input
                                  type="text"
                                  placeholder="Parecer do professor..."
                                  value={gradeObs}
                                  onChange={(e) => setGradeObs(e.target.value)}
                                  className="w-full border border-slate-300 rounded p-1 bg-white text-xs"
                                />
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex justify-end gap-1">
                                  <button
                                    onClick={(e) => handleSaveGradeForm(e, st)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-medium"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    onClick={() => setEditingGradeStudentId(null)}
                                    className="px-2 py-1 text-slate-600 hover:bg-slate-200 rounded"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={st.id} className="hover:bg-slate-50">
                            <td className="p-3 font-semibold text-slate-900">{st.name}</td>
                            <td className="p-3">{grade ? grade.exam1.toFixed(1) : '-'}</td>
                            <td className="p-3">{grade ? grade.exam2.toFixed(1) : '-'}</td>
                            <td className="p-3">{grade ? grade.activities.toFixed(1) : '-'}</td>
                            <td className="p-3 font-bold text-slate-900">
                              {grade ? grade.finalAverage.toFixed(1) : '-'}
                            </td>
                            <td className="p-3">
                              {grade ? (
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                                    grade.status === 'Aprovado'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : grade.status === 'Recuperação'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {grade.status}
                                </span>
                              ) : (
                                <span className="text-slate-400">Pendente</span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => handleStartEditGrade(st)}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded font-medium"
                              >
                                Lançar Nota
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-PANEL 3: CONTEÚDO DAS AULAS */}
            {diarySubTab === 'aulas' && (
              <div className="p-6 space-y-4 text-xs animate-in fade-in">
                <div className="flex justify-between items-center pb-2">
                  <div>
                    <h4 className="font-bold text-slate-900">Registro de Aulas e Tarefas</h4>
                    <p className="text-slate-500">Histórico de matérias lecionadas e lições de casa</p>
                  </div>
                  <button
                    onClick={() => setShowAddLogModal(true)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-1.5 shadow-xs transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Registrar Aula</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {classLogs.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 border border-slate-200 rounded-xl">
                      Nenhuma aula registrada para esta turma ainda.
                    </div>
                  ) : (
                    classLogs.map((log) => (
                      <div key={log.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-slate-900 text-sm">{log.topic}</h4>
                          <span className="text-slate-500 font-medium">
                            {new Date(log.date).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-slate-700 leading-relaxed">{log.summary}</p>
                        {log.homework && (
                          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                            <strong>Lição de Casa (Homework):</strong> {log.homework}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Add Lesson Log */}
      {showAddLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Registrar Conteúdo de Aula</h3>
              <button onClick={() => setShowAddLogModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleSaveLog} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Data da Aula</label>
                <input
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Tema / Tópico Principal *</label>
                <input
                  type="text"
                  placeholder="Ex: Unit 8 - Conditionals & Vocabulary"
                  value={logTopic}
                  onChange={(e) => setLogTopic(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Resumo do Conteúdo Ministrado *</label>
                <textarea
                  rows={3}
                  placeholder="Descreva as páginas do livro trabalhadas, atividades orais..."
                  value={logSummary}
                  onChange={(e) => setLogSummary(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Lição de Casa (Homework)</label>
                <input
                  type="text"
                  placeholder="Ex: Workbook pág. 40 e 41 exercícios 1 a 3"
                  value={logHomework}
                  onChange={(e) => setLogHomework(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddLogModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold shadow-xs"
                >
                  Salvar Registro no Diário
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
