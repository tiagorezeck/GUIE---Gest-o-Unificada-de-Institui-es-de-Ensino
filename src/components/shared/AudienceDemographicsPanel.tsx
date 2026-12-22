import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Users, UserCheck, Target, HelpCircle } from 'lucide-react';
import type { Lead, Student } from '../../types';

interface AudienceDemographicsPanelProps {
  students: Student[];
  leads: Lead[];
  title?: string;
  subtitle?: string;
}

type InferredGender = 'Feminino' | 'Masculino' | 'Indefinido';
type InferenceSource = 'parentesco' | 'nome' | 'nenhum';

const FEMALE_KINSHIP_ACCENTED = ['avó', 'mãe', 'mamãe', 'irmã'];
const MALE_KINSHIP_ACCENTED = ['avô', 'irmão'];

const FEMALE_KINSHIP_PLAIN = [
  'mae',
  'mamae',
  'tia',
  'irma',
  'madrasta',
  'madrinha',
  'esposa',
  'sogra',
  'filha',
  'dona',
  'sra',
  'senhora',
  'responsavel mae',
];

const MALE_KINSHIP_PLAIN = [
  'pai',
  'papai',
  'tio',
  'irmao',
  'padrasto',
  'padrinho',
  'marido',
  'sogro',
  'filho',
  'sr',
  'senhor',
  'responsavel pai',
];

const FEMALE_FIRST_NAMES = new Set([
  'adriana', 'agatha', 'alessandra', 'alice', 'aline', 'amanda', 'ana', 'andrea',
  'andreia', 'andressa', 'angelica', 'antonia', 'aparecida', 'barbara', 'beatriz',
  'bianca', 'bruna', 'camila', 'carla', 'carolina', 'caroline', 'catarina', 'cecilia',
  'celia', 'cintia', 'clara', 'clarice', 'claudia', 'cleide', 'cristiane', 'cristina',
  'daiane', 'daniela', 'daniele', 'debora', 'denise', 'diana', 'edna', 'elaine',
  'elena', 'eliane', 'elisangela', 'elisa', 'emanuelle', 'emily', 'erica', 'esther',
  'evelyn', 'fabiana', 'fatima', 'fernanda', 'flavia', 'francisca', 'gabriela',
  'gabrielle', 'geovana', 'giovana', 'gisele', 'gloria', 'grace', 'graziella', 'helena',
  'heloisa', 'ingrid', 'irene', 'isabel', 'isabela', 'isabella', 'isadora', 'ivone',
  'izabel', 'jaqueline', 'jessica', 'joana', 'josefa', 'josiane', 'joyce', 'julia',
  'juliana', 'karen', 'karina', 'katia', 'kelly', 'laiane', 'lara', 'larissa', 'laura',
  'lavinia', 'leticia', 'livia', 'lorena', 'louise', 'luana', 'lucia', 'luciana',
  'lucilene', 'luisa', 'luiza', 'maira', 'manuela', 'marcela', 'marcia', 'margarete',
  'maria', 'mariana', 'marilia', 'marina', 'marlene', 'marta', 'mayara', 'melissa',
  'michele', 'michelle', 'milena', 'mirella', 'monica', 'nadia', 'natalia', 'natasha',
  'nayara', 'neide', 'nicole', 'nilza', 'nina', 'olivia', 'paloma', 'pamela',
  'patricia', 'paula', 'priscila', 'rafaela', 'raissa', 'raquel', 'rebeca', 'regina',
  'renata', 'rita', 'roberta', 'rosa', 'rosana', 'rosangela', 'rose', 'roseli',
  'sabrina', 'samara', 'sandra', 'sara', 'sarah', 'selma', 'sheila', 'silvana',
  'silvia', 'simone', 'sofia', 'solange', 'sonia', 'sophia', 'stefany', 'suelen',
  'sueli', 'suzana', 'tailane', 'taina', 'talia', 'talita', 'tamires', 'tania',
  'tatiana', 'tatiane', 'tereza', 'terezinha', 'thais', 'thayna', 'valeria', 'vanessa',
  'vera', 'veronica', 'victoria', 'vitoria', 'viviane', 'yasmin', 'zilda',
]);

const MALE_FIRST_NAMES = new Set([
  'adrian', 'adriano', 'alan', 'alberto', 'alessandro', 'alex', 'alexandre', 'alfredo',
  'anderson', 'andre', 'antonio', 'arthur', 'artur', 'augusto', 'benjamin', 'bernardo',
  'breno', 'bruno', 'caio', 'carlos', 'cesar', 'christian', 'claudio', 'cleber',
  'cristiano', 'daniel', 'danilo', 'davi', 'david', 'diego', 'diogo', 'douglas',
  'edgar', 'edson', 'eduardo', 'elias', 'eliseu', 'emerson', 'enrico', 'enzo', 'eric',
  'erick', 'ernesto', 'estevao', 'evandro', 'everton', 'fabiano', 'fabio', 'fabricio',
  'felipe', 'fernando', 'filipe', 'flavio', 'francisco', 'frederico', 'gabriel',
  'gael', 'george', 'geraldo', 'gilberto', 'giovani', 'guilherme', 'gustavo', 'heitor',
  'henrique', 'hugo', 'igor', 'isaac', 'isaque', 'ivan', 'jair', 'jean', 'jeferson',
  'jefferson', 'joao', 'joaquim', 'jonas', 'jonatas', 'jonathan', 'jorge', 'jose',
  'josue', 'juan', 'juliano', 'julio', 'junior', 'kaio', 'kaique', 'kleber', 'leandro',
  'leonardo', 'levi', 'lorenzo', 'luan', 'lucas', 'luciano', 'luis', 'luiz', 'marcelo',
  'marcio', 'marco', 'marcos', 'marcus', 'mario', 'mateus', 'matheus', 'mauricio',
  'mauro', 'max', 'miguel', 'moises', 'murilo', 'nathan', 'nelson', 'nicolas', 'nilson',
  'otavio', 'pablo', 'paulo', 'pedro', 'philippe', 'rafael', 'raimundo', 'raul',
  'reginaldo', 'renan', 'renato', 'ricardo', 'roberto', 'robson', 'rodrigo', 'rogerio',
  'romulo', 'ronaldo', 'rubens', 'ryan', 'samuel', 'sandro', 'sebastiao', 'sergio',
  'sidney', 'silvio', 'thiago', 'thomas', 'tiago', 'tomas', 'valdir', 'valter',
  'vanderlei', 'vicente', 'victor', 'vinicius', 'vitor', 'wagner', 'wallace', 'walter',
  'wellington', 'wendell', 'wesley', 'william', 'wilson', 'yuri',
]);

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function hasWholeTerm(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}])${escaped}(?:$|[^\\p{L}])`, 'iu').test(text);
}

function detectKinship(rawText?: string): InferredGender {
  const lower = String(rawText || '').trim().toLowerCase();
  if (!lower) return 'Indefinido';

  // Prioriza termos acentuados para diferenciar avó (F) de avô (M)
  const fAcc = FEMALE_KINSHIP_ACCENTED.some((t) => hasWholeTerm(lower, t));
  const mAcc = MALE_KINSHIP_ACCENTED.some((t) => hasWholeTerm(lower, t));
  if (fAcc && !mAcc) return 'Feminino';
  if (mAcc && !fAcc) return 'Masculino';

  const plain = stripAccents(lower);
  const fPlain = FEMALE_KINSHIP_PLAIN.some((t) => hasWholeTerm(plain, t));
  const mPlain = MALE_KINSHIP_PLAIN.some((t) => hasWholeTerm(plain, t));
  if (fPlain && !mPlain) return 'Feminino';
  if (mPlain && !fPlain) return 'Masculino';

  return 'Indefinido';
}

function detectByFirstName(rawName?: string): InferredGender {
  const clean = stripAccents(String(rawName || '').trim().toLowerCase());
  if (!clean) return 'Indefinido';
  const tokens = clean.split(/[\s,.\-()/]+/).filter(Boolean);
  const skipTitles = new Set(['dr', 'dra', 'sr', 'sra', 'dona', 'prof', 'profa', 'responsavel']);
  const first = tokens.find((t) => !skipTitles.has(t));
  if (!first) return 'Indefinido';
  if (FEMALE_FIRST_NAMES.has(first)) return 'Feminino';
  if (MALE_FIRST_NAMES.has(first)) return 'Masculino';
  return 'Indefinido';
}

function inferLeadGender(lead: Lead): { gender: InferredGender; source: InferenceSource } {
  // 1) Primeiro checa parentesco/responsável explícito
  const fromParentKinship = detectKinship(lead.parentName);
  if (fromParentKinship !== 'Indefinido') {
    return { gender: fromParentKinship, source: 'parentesco' };
  }

  // 2) Checa título explícito no nome do contato (ex.: "Dona Maria", "Sr. Carlos")
  const fromNameKinship = detectKinship(lead.name);
  if (fromNameKinship !== 'Indefinido') {
    return { gender: fromNameKinship, source: 'parentesco' };
  }

  // 3) Checa menção de responsável nas observações
  const fromNotesKinship = detectKinship(lead.notes);
  if (fromNotesKinship !== 'Indefinido') {
    return { gender: fromNotesKinship, source: 'parentesco' };
  }

  // 4) Fallback conservador por primeiro nome (prioriza responsável se existir)
  const fromParentName = detectByFirstName(lead.parentName);
  if (fromParentName !== 'Indefinido') {
    return { gender: fromParentName, source: 'nome' };
  }

  const fromLeadName = detectByFirstName(lead.name);
  if (fromLeadName !== 'Indefinido') {
    return { gender: fromLeadName, source: 'nome' };
  }

  return { gender: 'Indefinido', source: 'nenhum' };
}

function calculateAgeYears(birthDate?: string): number | null {
  if (!birthDate) return null;
  const parsed = new Date(`${birthDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const monthDiff = today.getMonth() - parsed.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

export const AudienceDemographicsPanel: React.FC<AudienceDemographicsPanelProps> = ({
  students,
  leads,
  title = 'Dados Demográficos — Alunos e Leads',
  subtitle = 'Perfil de faixa etária e sexo dos alunos ativos e estimativa de mulheres e homens nos leads pelo responsável.',
}) => {
  const studentStats = useMemo(() => {
    const active = students.filter((s) => s.status === 'Ativo');
    const base = active.length > 0 ? active : [];
    let women = 0;
    let men = 0;
    let other = 0;
    let unspecified = 0;

    const ageBuckets = [
      { label: 'Até 13', min: 0, max: 13, count: 0 },
      { label: '14 a 19', min: 14, max: 19, count: 0 },
      { label: '20 a 29', min: 20, max: 29, count: 0 },
      { label: '30 a 39', min: 30, max: 39, count: 0 },
      { label: '40 a 49', min: 40, max: 49, count: 0 },
      { label: '50 a 59', min: 50, max: 59, count: 0 },
      { label: '60+', min: 60, max: 130, count: 0 },
    ];
    let unknownAge = 0;

    base.forEach((s) => {
      if (s.gender === 'Feminino') women += 1;
      else if (s.gender === 'Masculino') men += 1;
      else if (s.gender === 'Outro') other += 1;
      else unspecified += 1;

      const age = calculateAgeYears(s.birthDate);
      if (age === null) {
        unknownAge += 1;
        return;
      }
      const bucket = ageBuckets.find((b) => age >= b.min && age <= b.max);
      if (bucket) bucket.count += 1;
      else unknownAge += 1;
    });

    const total = Math.max(1, base.length);
    return {
      total: base.length,
      women,
      men,
      other,
      unspecified,
      womenPct: base.length ? Math.round((women / total) * 100) : 0,
      menPct: base.length ? Math.round((men / total) * 100) : 0,
      otherPct: base.length ? Math.round((other / total) * 100) : 0,
      unknownAge,
      ageBuckets: ageBuckets.map((b) => ({
        faixa: b.label,
        quantidade: b.count,
        percentual: base.length ? Math.round((b.count / total) * 100) : 0,
      })),
    };
  }, [students]);

  const leadStats = useMemo(() => {
    const activeLeads = leads.filter((l) => l.statusLead !== 'excluido');
    let women = 0;
    let men = 0;
    let unidentified = 0;
    let viaKinship = 0;
    let viaName = 0;

    activeLeads.forEach((lead) => {
      const res = inferLeadGender(lead);
      if (res.gender === 'Feminino') women += 1;
      else if (res.gender === 'Masculino') men += 1;
      else unidentified += 1;

      if (res.source === 'parentesco') viaKinship += 1;
      else if (res.source === 'nome') viaName += 1;
    });

    const total = Math.max(1, activeLeads.length);
    const identifiedTotal = Math.max(1, women + men);
    return {
      total: activeLeads.length,
      women,
      men,
      unidentified,
      viaKinship,
      viaName,
      womenPct: activeLeads.length ? Math.round((women / total) * 100) : 0,
      menPct: activeLeads.length ? Math.round((men / total) * 100) : 0,
      unidentifiedPct: activeLeads.length ? Math.round((unidentified / total) * 100) : 0,
      womenShareIdentified: women + men > 0 ? Math.round((women / identifiedTotal) * 100) : 0,
      menShareIdentified: women + men > 0 ? Math.round((men / identifiedTotal) * 100) : 0,
    };
  }, [leads]);

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>{title}</span>
          </h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Alunos — Sexo */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Alunos por Sexo</h3>
              <p className="text-xs text-slate-500">{studentStats.total} aluno(s) ativo(s)</p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-[10px] font-bold uppercase text-sky-700">Masculino</p>
              <p className="text-2xl font-black text-sky-900 tabular-nums mt-0.5">{studentStats.men}</p>
              <p className="text-[11px] text-sky-700 tabular-nums">{studentStats.menPct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-fuchsia-50 border border-fuchsia-100">
              <p className="text-[10px] font-bold uppercase text-fuchsia-700">Feminino</p>
              <p className="text-2xl font-black text-fuchsia-900 tabular-nums mt-0.5">{studentStats.women}</p>
              <p className="text-[11px] text-fuchsia-700 tabular-nums">{studentStats.womenPct}%</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex">
              {studentStats.men > 0 && (
                <div className="bg-sky-500 h-full" style={{ width: `${studentStats.menPct}%` }} title={`Masculino: ${studentStats.men}`} />
              )}
              {studentStats.women > 0 && (
                <div className="bg-fuchsia-500 h-full" style={{ width: `${studentStats.womenPct}%` }} title={`Feminino: ${studentStats.women}`} />
              )}
              {studentStats.other > 0 && (
                <div className="bg-indigo-500 h-full" style={{ width: `${studentStats.otherPct}%` }} title={`Outro: ${studentStats.other}`} />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 tabular-nums">
              <span>Outro: <strong className="text-slate-700">{studentStats.other}</strong></span>
              <span>Não inf.: <strong className="text-slate-700">{studentStats.unspecified}</strong></span>
            </div>
          </div>
        </div>

        {/* Alunos — Faixa Etária */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Alunos por Faixa Etária</h3>
              <p className="text-xs text-slate-500">Calculado pela data de nascimento cadastrada.</p>
            </div>
            {studentStats.unknownAge > 0 && (
              <span className="text-[11px] text-amber-700 font-semibold tabular-nums">
                {studentStats.unknownAge} sem data nasc.
              </span>
            )}
          </div>

          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={studentStats.ageBuckets} margin={{ top: 6, right: 6, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="faixa" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#475569' }} />
                <Tooltip formatter={(val: any) => [`${val} aluno(s)`, 'Quantidade']} />
                <Bar dataKey="quantidade" name="Alunos" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 text-center">
            {studentStats.ageBuckets.map((b) => (
              <div key={b.faixa} className="rounded-lg bg-slate-50 border border-slate-100 py-1.5 px-1">
                <p className="text-[10px] font-bold text-slate-500 truncate">{b.faixa}</p>
                <p className="text-xs font-black text-slate-900 tabular-nums">{b.quantidade}</p>
                <p className="text-[10px] text-slate-400 tabular-nums">{b.percentual}%</p>
              </div>
            ))}
          </div>
        </div>

        {/* Leads — Mulheres e Homens pelo Responsável */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Leads — Responsável / Contato</h3>
              <p className="text-xs text-slate-500">
                Identificação por parentesco (pai, mãe, avó, avô, tio, irmã…) e nome.
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-xl bg-fuchsia-50 border border-fuchsia-100">
              <p className="text-[10px] font-bold uppercase text-fuchsia-700">Mulheres</p>
              <p className="text-2xl font-black text-fuchsia-900 tabular-nums mt-0.5">{leadStats.women}</p>
              <p className="text-[11px] text-fuchsia-700 tabular-nums">{leadStats.womenPct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-[10px] font-bold uppercase text-sky-700">Homens</p>
              <p className="text-2xl font-black text-sky-900 tabular-nums mt-0.5">{leadStats.men}</p>
              <p className="text-[11px] text-sky-700 tabular-nums">{leadStats.menPct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase text-slate-500 truncate">Não ident.</p>
              <p className="text-2xl font-black text-slate-700 tabular-nums mt-0.5">{leadStats.unidentified}</p>
              <p className="text-[11px] text-slate-500 tabular-nums">{leadStats.unidentifiedPct}%</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex">
              {leadStats.women > 0 && (
                <div className="bg-fuchsia-500 h-full" style={{ width: `${leadStats.womenPct}%` }} title={`Mulheres: ${leadStats.women}`} />
              )}
              {leadStats.men > 0 && (
                <div className="bg-sky-500 h-full" style={{ width: `${leadStats.menPct}%` }} title={`Homens: ${leadStats.men}`} />
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
              <span>Total leads ativos: <strong className="text-slate-700">{leadStats.total}</strong></span>
              {(leadStats.women + leadStats.men) > 0 && (
                <span>
                  Dos ident.: <strong className="text-fuchsia-700">{leadStats.womenShareIdentified}% M</strong> /{' '}
                  <strong className="text-sky-700">{leadStats.menShareIdentified}% H</strong>
                </span>
              )}
            </div>
            <div className="flex items-start gap-1.5 text-[10px] text-slate-400 pt-1 border-t border-slate-100">
              <HelpCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Detectados: <strong className="text-slate-600">{leadStats.viaKinship}</strong> via responsável/parentesco ·{' '}
                <strong className="text-slate-600">{leadStats.viaName}</strong> via primeiro nome ·{' '}
                <strong className="text-slate-600">{leadStats.unidentified}</strong> sem identificação conclusiva.
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
