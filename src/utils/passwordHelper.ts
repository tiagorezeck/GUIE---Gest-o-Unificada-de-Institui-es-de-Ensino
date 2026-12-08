import { Colaborador, UserAccount, UserProfile } from '../types';

/**
 * Gera uma senha forte aleatória usando Web Crypto API (crypto.getRandomValues).
 * Evita caracteres visualmente ambíguos (0/O, 1/l/I).
 */
export function generateStrongPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*';
  const all = upper + lower + digits + symbols;

  const pick = (charset: string): string => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return charset[arr[0] % charset.length];
  };

  const chars: string[] = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < Math.max(8, length)) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle with CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export async function compressSquareAvatarFile(file: File, size = 256): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem (PNG, JPG ou WEBP).');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.readAsDataURL(file);
  });
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Falha ao processar a imagem.'));
        return;
      }
      const minSide = Math.min(img.width, img.height);
      const sx = Math.max(0, (img.width - minSide) / 2);
      const sy = Math.max(0, (img.height - minSide) / 2);
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => reject(new Error('Arquivo de imagem inválido ou corrompido.'));
    img.src = dataUrl;
  });
}

export function mapColaboradorRoleToAuthRole(
  colabRole: Colaborador['role']
): UserProfile['role'] {
  switch (colabRole) {
    case 'master':
      return 'master';
    case 'socio':
      return 'socio';
    case 'diretor':
      return 'diretor';
    case 'secretaria':
    case 'financeiro':
      return 'secretaria';
    case 'comercial':
      return 'comercial';
    case 'marketing':
      return 'marketing';
    case 'professor':
    case 'coordenador':
      return 'professor';
    case 'instrutor':
      return 'instrutor';
    case 'limpeza':
    case 'operacional':
      return 'limpeza';
    case 'freelancer':
      return 'freelancer';
    default:
      return 'secretaria';
  }
}

export function defaultDepartmentForRole(
  role: UserProfile['role']
): Colaborador['department'] {
  switch (role) {
    case 'socio':
    case 'diretor':
    case 'master':
      return 'Direção';
    case 'professor':
    case 'instrutor':
      return 'Pedagógico';
    case 'comercial':
      return 'Comercial';
    case 'marketing':
      return 'Marketing';
    case 'secretaria':
      return 'Secretaria';
    case 'limpeza':
      return 'Operacional & Manutenção';
    default:
      return 'Geral';
  }
}

export function defaultJobTitleForRole(role: UserProfile['role']): string {
  switch (role) {
    case 'socio':
      return 'Sócio(a)';
    case 'diretor':
      return 'Diretor(a)';
    case 'secretaria':
      return 'Secretaria Escolar';
    case 'comercial':
      return 'Consultor(a) Comercial';
    case 'marketing':
      return 'Analista de Marketing';
    case 'professor':
      return 'Professor(a)';
    case 'instrutor':
      return 'Instrutor(a)';
    case 'limpeza':
      return 'Auxiliar de Limpeza';
    case 'freelancer':
      return 'Freelancer';
    default:
      return 'Colaborador(a)';
  }
}

export function normalizeNameLooseClient(name: string): string {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function buildColaboradorPayloadFromPending(
  acc: UserAccount,
  chosenRole: UserProfile['role']
): Omit<Colaborador, 'id'> {
  const pending = acc.pendingColaboradorData || {};
  const colabRole: Colaborador['role'] =
    chosenRole === 'aluno' || chosenRole === 'familia' ? 'secretaria' : chosenRole;
  const rawSec = Array.isArray(acc.secondaryRoles) && acc.secondaryRoles.length > 0
    ? acc.secondaryRoles
    : Array.isArray(pending.secondaryRoles)
    ? pending.secondaryRoles
    : [];
  const secondaryRoles: Colaborador['role'][] = rawSec.filter(
    (r): r is Exclude<UserProfile['role'], 'aluno' | 'familia' | 'master'> =>
      r !== chosenRole && r !== 'aluno' && r !== 'familia' && r !== 'master'
  );
  const allRoles: Colaborador['role'][] = [colabRole, ...secondaryRoles];
  const isSocio = allRoles.includes('socio');
  const primaryTitle = pending.jobTitle || defaultJobTitleForRole(chosenRole);
  const primaryDept = pending.department || defaultDepartmentForRole(chosenRole);
  const primaryContract =
    pending.contractType ||
    (chosenRole === 'socio' ? 'PJ' : chosenRole === 'freelancer' ? 'Freelancer' : 'CLT');

  const funcoes: NonNullable<Colaborador['funcoes']> = allRoles.map((r, idx) => ({
    id: `fn-${r}-${idx}-${Date.now().toString(36)}`,
    role: r,
    title: idx === 0 ? primaryTitle : defaultJobTitleForRole(mapColaboradorRoleToAuthRole(r)),
    department: idx === 0 ? primaryDept : defaultDepartmentForRole(mapColaboradorRoleToAuthRole(r)),
    contractType:
      idx === 0
        ? primaryContract
        : r === 'professor' || r === 'instrutor'
        ? 'Horista'
        : r === 'freelancer'
        ? 'Freelancer'
        : r === 'socio' || r === 'diretor'
        ? 'PJ'
        : 'CLT',
    remunerationType:
      r === 'socio'
        ? 'pro_labore'
        : r === 'professor' || r === 'instrutor'
        ? 'hora'
        : r === 'freelancer'
        ? 'diaria'
        : r === 'comercial' && idx > 0
        ? 'comissao'
        : 'mensal',
    amount: 0,
  }));

  return {
    name: acc.name,
    email: acc.email || '',
    phone: acc.phone || '',
    cpf: pending.cpf || '',
    rg: pending.rg || undefined,
    birthDate: pending.birthDate || undefined,
    role: colabRole,
    secondaryRoles: secondaryRoles.length > 0 ? secondaryRoles : undefined,
    funcoes,
    pontoEnabled: !isSocio,
    jobTitle: funcoes.map((f) => f.title).join(' • '),
    department: primaryDept,
    contractType: primaryContract,
    hireDate: new Date().toISOString().split('T')[0],
    status: 'Ativo',
    avatar: acc.avatar || undefined,
    userProfileId: acc.id,
    paymentDay: '5º dia útil',
    pixKey: pending.pixKey || undefined,
    bankInfo: pending.bankInfo || undefined,
    signatureDataUrl: pending.signatureDataUrl || undefined,
    signatureEnabled: Boolean(pending.signatureDataUrl),
    notes: pending.notes || acc.accessNotes || undefined,
  };
}

export function buildCredentialsWhatsappMessage(params: {
  schoolName: string;
  userName: string;
  password?: string;
  mode: 'with_password' | 'first_access';
  appOrigin?: string;
}): string {
  const origin =
    params.appOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  if (params.mode === 'first_access') {
    return (
      `Olá, ${params.userName}! Seu acesso ao sistema da ${params.schoolName} foi liberado para primeiro acesso.\n\n` +
      `🔗 Link: ${origin}\n` +
      `👤 Usuário (seu nome): ${params.userName}\n\n` +
      `Na tela de login, clique em "1º Acesso / Definir Senha", digite seu nome exato acima e escolha sua senha. Depois é só aguardar minha aprovação!`
    );
  }
  return (
    `Olá, ${params.userName}! Seguem seus dados de acesso ao sistema da ${params.schoolName}:\n\n` +
    `🔗 Link: ${origin}\n` +
    `👤 Usuário (seu nome): ${params.userName}\n` +
    `🔑 Senha: ${params.password || ''}\n\n` +
    `Você pode entrar usando seu nome e a senha acima.`
  );
}
