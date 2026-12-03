import { DefaultWitness } from '../types';

const FIRST_NAMES = [
  'Mariana',
  'Rafael',
  'Camila',
  'Eduardo',
  'Juliana',
  'Gustavo',
  'Fernanda',
  'Henrique',
  'Patrícia',
  'Rodrigo',
  'Tatiane',
  'Vinícius',
  'Larissa',
  'Leonardo',
];

const MIDDLE_NAMES = [
  'Almeida',
  'Nogueira',
  'Cardoso',
  'Batista',
  'Ferreira',
  'Ribeiro',
  'Monteiro',
  'Teixeira',
  'Carvalho',
  'Mendes',
];

const LAST_NAMES = [
  'Silva',
  'Oliveira',
  'Pereira',
  'Costa',
  'Souza',
  'Rodrigues',
  'Santos',
  'Martins',
  'Gomes',
  'Barbosa',
];

export function generateValidCpf(): string {
  let digits: number[] = [];
  do {
    digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  } while (digits.every((d) => d === digits[0]));

  const calcDigit = (slice: number[], factorStart: number) => {
    const sum = slice.reduce((acc, num, idx) => acc + num * (factorStart - idx), 0);
    const mod = (sum * 10) % 11;
    return mod === 10 ? 0 : mod;
  };

  const d1 = calcDigit(digits, 10);
  const d2 = calcDigit([...digits, d1], 11);
  const full = [...digits, d1, d2].join('');
  return `${full.slice(0, 3)}.${full.slice(3, 6)}.${full.slice(6, 9)}-${full.slice(9, 11)}`;
}

export function isValidCpf(cpf: string): boolean {
  const clean = String(cpf || '').replace(/\D/g, '');
  if (clean.length !== 11 || /^(\d)\1{10}$/.test(clean)) return false;
  const nums = clean.split('').map(Number);
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) {
      sum += nums[i] * (len + 1 - i);
    }
    const res = (sum * 10) % 11;
    return res === 10 ? 0 : res;
  };
  return calc(9) === nums[9] && calc(10) === nums[10];
}

export function generateRandomRg(): string {
  const p1 = String(10 + Math.floor(Math.random() * 45));
  const p2 = String(100 + Math.floor(Math.random() * 899));
  const p3 = String(100 + Math.floor(Math.random() * 899));
  const dv = Math.floor(Math.random() * 10);
  return `${p1}.${p2}.${p3}-${dv}`;
}

export function generateSignatureSvgDataUrl(seedName: string): string {
  let hash = 0;
  for (let i = 0; i < seedName.length; i++) {
    hash = (hash * 31 + seedName.charCodeAt(i)) % 10000;
  }
  const y1 = 22 + (hash % 28);
  const y2 = 48 - (hash % 24);
  const c1 = 55 + (hash % 45);
  const c2 = 135 + (hash % 55);
  const c3 = 215 + (hash % 50);
  const d = `M 24 ${y1} Q ${c1} ${y2}, 115 ${(y1 + y2) / 2} T ${c2} ${y1 + 6} Q ${c3} ${y2 - 8}, 272 ${y1 - 2} M 38 62 Q 145 56, 252 60`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="80" viewBox="0 0 300 80"><path d="${d}" stroke="#0f172a" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function generateRandomWitnesses(count = 2): DefaultWitness[] {
  const usedNames = new Set<string>();
  const list: DefaultWitness[] = [];

  for (let i = 0; i < count; i++) {
    let fullName = '';
    do {
      const f = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
      const m = MIDDLE_NAMES[Math.floor(Math.random() * MIDDLE_NAMES.length)];
      const l = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
      fullName = `${f} ${m} ${l}`;
    } while (usedNames.has(fullName));
    usedNames.add(fullName);

    list.push({
      id: `wit-${Date.now()}-${i + 1}-${Math.random().toString(36).slice(2, 5)}`,
      name: fullName,
      cpf: generateValidCpf(),
      rg: generateRandomRg(),
      signatureDataUrl: generateSignatureSvgDataUrl(fullName),
      isDefault: true,
      createdAt: new Date().toISOString(),
    });
  }

  return list;
}
