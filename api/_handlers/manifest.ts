interface PortalManifestSpec {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  description: string;
  theme_color: string;
}

const PORTAL_SPECS: Record<string, PortalManifestSpec> = {
  ponto: {
    id: '/ponto?app=ponto',
    name: 'Ponto Eletrônico - Time Escolar',
    short_name: 'Ponto Time',
    start_url: '/ponto?app=ponto',
    description: 'Portal de Ponto Eletrônico com GPS da escola, pausas e biometria.',
    theme_color: '#0f172a',
  },
  aluno: {
    id: '/aluno?app=aluno',
    name: 'Portal do Aluno - Sistema Escolar',
    short_name: 'Portal Aluno',
    start_url: '/aluno?app=aluno',
    description: 'Boletim, apostilas e exercícios do Drive, frequência e boletos.',
    theme_color: '#1e1b4b',
  },
  familia: {
    id: '/familia?app=familia',
    name: 'Portal do Responsável - Sistema Escolar',
    short_name: 'Responsável',
    start_url: '/familia?app=familia',
    description: 'Acompanhamento dos alunos, notas, ocorrências e mensalidades.',
    theme_color: '#064e3b',
  },
  professor: {
    id: '/professores?app=professor',
    name: 'Portal do Professor - Pedagógico',
    short_name: 'Professor',
    start_url: '/professores?app=professor',
    description: 'Diário de classe, turmas, chamada, notas, materiais e ponto.',
    theme_color: '#78350f',
  },
  comercial: {
    id: '/comercial?app=comercial',
    name: 'Portal Comercial - CRM Escolar',
    short_name: 'Comercial',
    start_url: '/comercial?app=comercial',
    description: 'Funil Kanban de matrículas, leads, SLA e acompanhamento comercial.',
    theme_color: '#1e3a8a',
  },
  marketing: {
    id: '/marketing?app=marketing',
    name: 'Portal MKT - Campanhas Escolares',
    short_name: 'Marketing',
    start_url: '/marketing?app=marketing',
    description: 'Campanhas de aquisição, CPL/CAC, links UTM e disparos.',
    theme_color: '#581c87',
  },
  financeiro: {
    id: '/adm?app=financeiro',
    name: 'Portal Financeiro - Sistema Escolar',
    short_name: 'Financeiro',
    start_url: '/adm?app=financeiro',
    description: 'Boletos, caixa, fluxo de caixa, DRE e contratos.',
    theme_color: '#065f46',
  },
  sistema: {
    id: '/',
    name: 'Sistema Escolar - LearnUp',
    short_name: 'LearnUp App',
    start_url: '/',
    description: 'Sistema completo de gestão escolar integrado com Google Drive e Sheets.',
    theme_color: '#0f172a',
  },
};

export default async function handler(req: any, res: any) {
  const query = req.query || {};
  const appKey = String(query.app || 'sistema').trim().toLowerCase();
  const schoolParam = String(query.school || '').trim().slice(0, 40);
  const spec = PORTAL_SPECS[appKey] || PORTAL_SPECS.sistema;

  const fullName =
    schoolParam && appKey !== 'sistema'
      ? `${spec.name.split(' - ')[0]} - ${schoolParam}`
      : spec.name;

  const manifest = {
    id: spec.id,
    name: fullName,
    short_name: spec.short_name,
    description: spec.description,
    theme_color: spec.theme_color,
    background_color: '#f8fafc',
    display: 'standalone',
    orientation: 'any',
    scope: '/',
    start_url: spec.start_url,
    lang: 'pt-BR',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  return res.status(200).send(JSON.stringify(manifest, null, 2));
}
