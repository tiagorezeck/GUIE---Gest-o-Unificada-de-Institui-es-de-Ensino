import React, { useState } from 'react';
import { Course, ClassItem, Student } from '../../../types';
import {
  User,
  MapPin,
  Users,
  CreditCard,
  CheckCircle,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
} from 'lucide-react';

interface Props {
  courses: Course[];
  classes: ClassItem[];
  onAddStudent: (data: Omit<Student, 'id' | 'academicHistory'>) => Student;
  onSuccess: (newStudent: Student) => void;
}

export const AddStudentTab: React.FC<Props> = ({
  courses,
  classes,
  onAddStudent,
  onSuccess,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Personal
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [birthDate, setBirthDate] = useState('2005-01-01');
  const [gender, setGender] = useState<'Masculino' | 'Feminino' | 'Outro'>('Feminino');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Step 2: Address
  const [zip, setZip] = useState('01310-100');
  const [street, setStreet] = useState('Avenida Paulista');
  const [number, setNumber] = useState('1000');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('Bela Vista');
  const [city, setCity] = useState('São Paulo');
  const [state, setState] = useState('SP');
  const [loadingCep, setLoadingCep] = useState(false);

  // Step 3: Parent
  const [parentName, setParentName] = useState('');
  const [parentCpf, setParentCpf] = useState('');
  const [relationship, setRelationship] = useState('Mãe');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [isSelfResponsible, setIsSelfResponsible] = useState(false);

  // Step 4: Enrollment
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [dueDay, setDueDay] = useState(10);
  const [notes, setNotes] = useState('');

  const currentCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];
  const eligibleClasses = classes.filter((c) => c.courseId === currentCourse?.id);

  // Handle self responsible
  const handleToggleSelfResponsible = (checked: boolean) => {
    setIsSelfResponsible(checked);
    if (checked) {
      setParentName(name + ' (Próprio)');
      setParentCpf(cpf);
      setRelationship('Próprio');
      setParentPhone(phone);
      setParentEmail(email);
    } else {
      setParentName('');
      setParentCpf('');
      setRelationship('Mãe');
      setParentPhone('');
      setParentEmail('');
    }
  };

  // Quick ViaCEP lookup
  const handleSearchCep = async () => {
    const cleanZip = zip.replace(/\D/g, '');
    if (cleanZip.length === 8) {
      setLoadingCep(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanZip}/json/`);
        const data = await res.json();
        if (!data.erro) {
          setStreet(data.logradouro || street);
          setNeighborhood(data.bairro || neighborhood);
          setCity(data.localidade || city);
          setState(data.uf || state);
        }
      } catch (e) {
        console.error('Error fetching CEP', e);
      } finally {
        setLoadingCep(false);
      }
    }
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();

    const chosenClass = eligibleClasses.find((c) => c.id === selectedClassId) || eligibleClasses[0] || classes[0];

    const student = onAddStudent({
      name,
      cpf: cpf || '000.000.000-00',
      rg: rg || '00.000.000-0',
      birthDate,
      gender,
      email,
      phone,
      address: {
        street,
        number,
        complement,
        neighborhood,
        city,
        state,
        zip,
      },
      parent: {
        name: parentName || name,
        cpf: parentCpf || cpf,
        relationship,
        phone: parentPhone || phone,
        email: parentEmail || email,
        isFinancialResponsible: true,
      },
      classId: chosenClass.id,
      className: chosenClass.name,
      courseId: currentCourse.id,
      courseName: currentCourse.name,
      enrollmentDate: new Date().toISOString().split('T')[0],
      monthlyFee: currentCourse.monthlyFee,
      dueDay,
      status: 'Ativo',
      notes,
      documents: [
        {
          id: 'doc-' + Date.now(),
          name: 'Ficha de Matrícula Inicial',
          type: 'Digital',
          uploadDate: new Date().toISOString().split('T')[0],
          status: 'Entregue',
        },
      ],
    });

    onSuccess(student);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Wizard Header */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
        <h2 className="text-xl font-bold text-slate-900">
          Formulário de Matrícula de Aluno
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Preencha os dados em 4 etapas rápidas para gerar cadastro, contrato e carnê de mensalidades automaticamente.
        </p>

        {/* Stepper Progress */}
        <div className="grid grid-cols-4 gap-2 mt-6">
          {[
            { num: 1, label: '1. Pessoais', icon: User },
            { num: 2, label: '2. Endereço', icon: MapPin },
            { num: 3, label: '3. Responsável', icon: Users },
            { num: 4, label: '4. Matrícula', icon: CreditCard },
          ].map((s) => {
            const Icon = s.icon;
            const isCurrent = step === s.num;
            const isPast = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num as any)}
                className={`py-3 px-2 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition ${
                  isCurrent
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : isPast
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Form Card */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-slate-200">
        {/* STEP 1: DADOS PESSOAIS */}
        {step === 1 && (
          <div className="space-y-4 text-xs animate-in fade-in">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b">
              Etapa 1: Dados Pessoais do Aluno
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Nome Completo do Aluno *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Gabriel Moreira da Silva"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Data de Nascimento *
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CPF *</label>
                <input
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">RG</label>
                <input
                  type="text"
                  placeholder="00.000.000-0"
                  value={rg}
                  onChange={(e) => setRg(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Sexo / Gênero</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="Feminino">Feminino</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">E-mail *</label>
                <input
                  type="email"
                  placeholder="aluno@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Celular / WhatsApp *</label>
                <input
                  type="tel"
                  placeholder="(11) 98888-7777"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="button"
                disabled={!name || !phone}
                onClick={() => setStep(2)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-semibold flex items-center space-x-2 transition"
              >
                <span>Avançar para Endereço</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: ENDEREÇO */}
        {step === 2 && (
          <div className="space-y-4 text-xs animate-in fade-in">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b">
              Etapa 2: Endereço Residencial
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CEP</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={zip}
                    onChange={(e) => setZip(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleSearchCep}
                    className="px-3 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 text-slate-700 flex items-center justify-center transition"
                    title="Buscar CEP"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Rua / Logradouro</label>
                <input
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Número</label>
                <input
                  type="text"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Complemento</label>
                <input
                  type="text"
                  placeholder="Apto, Bloco..."
                  value={complement}
                  onChange={(e) => setComplement(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Bairro</label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Cidade / UF</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-3/4 border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-1/4 border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 uppercase text-center"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-2 transition"
              >
                <span>Avançar para Responsável</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: RESPONSÁVEL LEGAL / FINANCEIRO */}
        {step === 3 && (
          <div className="space-y-4 text-xs animate-in fade-in">
            <div className="flex items-center justify-between pb-2 border-b">
              <h3 className="font-bold text-sm text-slate-900">
                Etapa 3: Responsável Legal e Financeiro
              </h3>
              <label className="flex items-center space-x-2 text-indigo-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSelfResponsible}
                  onChange={(e) => handleToggleSelfResponsible(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Aluno é o próprio responsável financeiro (+18)</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Nome do Responsável
                </label>
                <input
                  type="text"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Grau de Parentesco
                </label>
                <select
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="Mãe">Mãe</option>
                  <option value="Pai">Pai</option>
                  <option value="Cônjuge">Cônjuge</option>
                  <option value="Próprio">Próprio / Autônomo</option>
                  <option value="Outro Responsável Legal">Outro Responsável Legal</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CPF do Responsável</label>
                <input
                  type="text"
                  value={parentCpf}
                  onChange={(e) => setParentCpf(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Telefone do Responsável</label>
                <input
                  type="text"
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">E-mail do Responsável</label>
                <input
                  type="email"
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-2 transition"
              >
                <span>Avançar para Matrícula</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: MATRÍCULA E PLANO */}
        {step === 4 && (
          <form onSubmit={handleFinish} className="space-y-4 text-xs animate-in fade-in">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b">
              Etapa 4: Escolha do Curso, Turma e Condições
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Curso Desejado *</label>
                <select
                  value={selectedCourseId}
                  onChange={(e) => {
                    setSelectedCourseId(e.target.value);
                    setSelectedClassId('');
                  }}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {courses.map((co) => (
                    <option key={co.id} value={co.id}>
                      {co.name} (R$ {co.monthlyFee.toFixed(2)}/mês)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Turma Disponível *</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  required
                >
                  <option value="">Selecione uma turma...</option>
                  {eligibleClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} - {cls.scheduleDays.join('/')} {cls.scheduleTime} ({cls.enrolledStudentIds.length}/{cls.maxCapacity} vagas)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-indigo-50/60 p-4 rounded-xl border border-indigo-100">
              <div>
                <span className="text-slate-500 block mb-1">Mensalidade Fixada:</span>
                <span className="text-xl font-bold text-indigo-900">
                  R$ {currentCourse ? currentCourse.monthlyFee.toFixed(2) : '0.00'} / mês
                </span>
                <p className="text-[11px] text-slate-500 mt-1">
                  12 parcelas automáticas geradas no carnê financeiro.
                </p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Melhor Dia de Vencimento
                </label>
                <select
                  value={dueDay}
                  onChange={(e) => setDueDay(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value={5}>Dia 05 de cada mês</option>
                  <option value={10}>Dia 10 de cada mês</option>
                  <option value={15}>Dia 15 de cada mês</option>
                  <option value={20}>Dia 20 de cada mês</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Observações Especiais ou Restrições
              </label>
              <textarea
                rows={2}
                placeholder="Ex: Aluno fez teste de nivelamento, foco em conversação..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-between pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold flex items-center space-x-2 shadow-md transition"
              >
                <CheckCircle className="w-4 h-4" />
                <span>Efetivar Matrícula e Gerar Contrato</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
