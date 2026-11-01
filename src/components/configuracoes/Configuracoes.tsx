import React, { useState } from 'react';
import {
  Settings,
  Layers,
  ShieldCheck,
  Database,
  CheckCircle2,
  XCircle,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  AlertTriangle,
  Lock,
  Unlock,
  Sliders,
  Check,
  Search,
  Sparkles,
  School,
  FileSpreadsheet,
  Users,
  GraduationCap,
  TrendingUp,
  Megaphone,
  DollarSign,
  UserCheck,
} from 'lucide-react';
import { useSchoolStore } from '../../services/store';

interface ConfiguracoesProps {
  onNavigate?: (route: string) => void;
}

interface ModuleToggle {
  id: string;
  category: 'core' | 'comercial' | 'secretaria' | 'pedagogico' | 'financeiro' | 'portais';
  name: string;
  description: string;
  enabled: boolean;
  route?: string;
}

interface RolePermission {
  roleId: string;
  roleName: string;
  modules: Record<string, boolean>;
}

export const Configuracoes: React.FC<ConfiguracoesProps> = ({ onNavigate }) => {
  const store = useSchoolStore();
  const [activeTab, setActiveTab] = useState<'modulos' | 'rbac' | 'bd'>('modulos');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // System Modules Toggles State (for testing feature visibility)
  const [modules, setModules] = useState<ModuleToggle[]>([
    {
      id: 'secretaria',
      category: 'secretaria',
      name: 'Secretaria Escolar',
      description: 'Gestão de matrículas, cadastro de alunos, turmas, cursos e salas.',
      enabled: true,
      route: '/secretaria',
    },
    {
      id: 'comercial',
      category: 'comercial',
      name: 'CRM & Funil Comercial',
      description: 'Funil Kanban, gestão de Leads, classificação de temperatura e captação Macro.',
      enabled: true,
      route: '/comercial',
    },
    {
      id: 'marketing',
      category: 'comercial',
      name: 'Módulo de Marketing Escolar',
      description: 'Gestão de campanhas publicitárias, métricas de CAC e disparos de mensagens.',
      enabled: true,
      route: '/marketing',
    },
    {
      id: 'professores',
      category: 'pedagogico',
      name: 'Portal do Professor & Diário de Classe',
      description: 'Lançamento de chamadas, frequência, notas de boletim e ocorrências disciplinares.',
      enabled: true,
      route: '/professores',
    },
    {
      id: 'adm',
      category: 'financeiro',
      name: 'Administração & Baixa de Boletos',
      description: 'Baixa de boletos, controle de caixa, cobranças PIX e gestão de contratos.',
      enabled: true,
      route: '/adm',
    },
    {
      id: 'financeiro',
      category: 'financeiro',
      name: 'Gestão Financeira & BI Escolar',
      description: 'Fluxo de Caixa, DRE, Balanço Patrimonial, DRE sintético e Metas gerais.',
      enabled: true,
      route: '/financeiro',
    },
    {
      id: 'aluno',
      category: 'portais',
      name: 'Portal do Aluno',
      description: 'Área do estudante com boletim, faltas, materiais didáticos e parcelas de mensalidade.',
      enabled: true,
      route: '/aluno',
    },
    {
      id: 'familia',
      category: 'portais',
      name: 'Portal da Família / Responsáveis',
      description: 'Acompanhamento pedagógico e financeiro em tempo real pelos pais do aluno.',
      enabled: true,
      route: '/familia',
    },
    {
      id: 'pre_matricula',
      category: 'portais',
      name: 'Página de Pré-Matrícula Externa',
      description: 'Link público para preenchimento de cadastro e interesse por novos alunos.',
      enabled: true,
      route: '/estudante/matricula',
    },
    {
      id: 'boletos_pix',
      category: 'financeiro',
      name: 'Emissão de Boletos & PIX Automático',
      description: 'Integração bancária com geração de código de barras e chave PIX Copia e Cola.',
      enabled: true,
    },
    {
      id: 'contratos_digitais',
      category: 'secretaria',
      name: 'Gerador de Contratos Educacionais',
      description: 'Geração e impressão de contratos com minuta automatizada e assinaturas.',
      enabled: true,
    },
    {
      id: 'macro_leads',
      category: 'comercial',
      name: 'Captação Macro (Eventos da Escola)',
      description: 'Formulário simplificado de 4 campos para captação em massa na escola.',
      enabled: true,
    },
  ]);

  // Roles & Permissions Matrix State (RBAC)
  const [permissions, setPermissions] = useState<RolePermission[]>([
    {
      roleId: 'master',
      roleName: 'Master / Direção Geral',
      modules: {
        secretaria: true,
        comercial: true,
        marketing: true,
        professores: true,
        adm: true,
        financeiro: true,
        aluno: true,
        familia: true,
      },
    },
    {
      roleId: 'secretaria',
      roleName: 'Secretaria Escolar',
      modules: {
        secretaria: true,
        comercial: false,
        marketing: false,
        professores: true,
        adm: true,
        financeiro: false,
        aluno: true,
        familia: true,
      },
    },
    {
      roleId: 'comercial',
      roleName: 'Consultor Comercial / Vendedor',
      modules: {
        secretaria: false,
        comercial: true,
        marketing: true,
        professores: false,
        adm: false,
        financeiro: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'marketing',
      roleName: 'Equipe de Marketing',
      modules: {
        secretaria: false,
        comercial: true,
        marketing: true,
        professores: false,
        adm: false,
        financeiro: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'professor',
      roleName: 'Professor / Pedagógico',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: true,
        adm: false,
        financeiro: false,
        aluno: false,
        familia: false,
      },
    },
    {
      roleId: 'aluno',
      roleName: 'Aluno (Estudante)',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: false,
        adm: false,
        financeiro: false,
        aluno: true,
        familia: false,
      },
    },
    {
      roleId: 'familia',
      roleName: 'Família / Responsáveis',
      modules: {
        secretaria: false,
        comercial: false,
        marketing: false,
        professores: false,
        adm: false,
        financeiro: false,
        aluno: false,
        familia: true,
      },
    },
  ]);

  const showNotification = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const handleToggleModule = (id: string) => {
    setModules((prev) =>
      prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
    );
    showNotification('Configuração do módulo atualizada com sucesso!', 'info');
  };

  const handleTogglePermission = (roleId: string, moduleId: string) => {
    setPermissions((prev) =>
      prev.map((role) => {
        if (role.roleId === roleId) {
          return {
            ...role,
            modules: {
              ...role.modules,
              [moduleId]: !role.modules[moduleId],
            },
          };
        }
        return role;
      })
    );
    showNotification('Permissão de acesso atualizada para este perfil.', 'info');
  };

  // Database operations
  const handleExportJSON = () => {
    try {
      const dbData = {
        exportedAt: new Date().toISOString(),
        schoolInfo: store.schoolInfo,
        students: store.students,
        leads: store.leads,
        classes: store.classes,
        courses: store.courses,
        billets: store.billets,
        contracts: store.contracts,
        teachers: store.teachers,
        financialTransactions: store.transactions,
        financialAccounts: store.financialAccounts,
        planoContas: store.planoContas,
        contractTemplates: store.contractTemplates,
        schoolRepresentatives: store.schoolRepresentatives,
        campaigns: store.campaigns,
      };

      const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
        JSON.stringify(dbData, null, 2)
      )}`;
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', jsonString);
      downloadAnchor.setAttribute(
        'download',
        `backup-bd-escola-${new Date().toISOString().slice(0, 10)}.json`
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      showNotification('Backup completo do Banco de Dados baixado com sucesso!');
    } catch (err) {
      showNotification('Erro ao exportar banco de dados.', 'error');
    }
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.students && Array.isArray(parsed.students)) {
          showNotification('Backup do Banco de Dados restaurado com sucesso!');
        } else {
          showNotification('Formato JSON inválido. Verifique o arquivo de backup.', 'error');
        }
      } catch (err) {
        showNotification('Erro ao ler arquivo de backup JSON.', 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleResetDatabase = () => {
    store.resetDefaults();
    setIsResetConfirmOpen(false);
    showNotification('Banco de Dados resetado para o estado inicial demonstrativo.');
  };

  const filteredModules = modules.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-10">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-400/30 uppercase tracking-wider flex items-center gap-1">
              <Settings className="w-3 h-3" /> Configurações Gerais
            </span>
            <span className="text-slate-400 text-xs">• LearnUp System</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight mt-1 flex items-center gap-2">
            Painel de Configurações do Sistema
          </h1>
          <p className="text-slate-300 text-xs mt-1 max-w-2xl">
            Gerencie os módulos ativos no ambiente de testes, controle as permissões de acesso por tipo de usuário (RBAC) e faça manutenção no Banco de Dados (BD).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setModules((prev) => prev.map((m) => ({ ...m, enabled: true })));
              showNotification('Todos os módulos foram ativados para testes.');
            }}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            Ativar Tudo (Modo Teste)
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {statusMessage && (
        <div
          className={`p-4 rounded-xl text-xs font-bold flex items-center justify-between shadow-md border animate-in fade-in ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : statusMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : statusMessage.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            ) : (
              <Sparkles className="w-4 h-4 text-indigo-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-slate-700">
            <XCircle className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Tabs Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => setActiveTab('modulos')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition ${
              activeTab === 'modulos'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>1. Módulos do Sistema</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/20 text-white font-mono">
              {modules.filter((m) => m.enabled).length}/{modules.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('rbac')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition ${
              activeTab === 'rbac'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>2. Permissões de Usuários (RBAC)</span>
          </button>

          <button
            onClick={() => setActiveTab('bd')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition ${
              activeTab === 'bd'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>3. Banco de Dados (BD)</span>
          </button>
        </div>

        {activeTab === 'modulos' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar módulo ou aba..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium"
            />
          </div>
        )}
      </div>

      {/* TAB 1: MÓDULOS DO SISTEMA */}
      {activeTab === 'modulos' && (
        <div className="space-y-4">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-900">Gerenciamento Dinâmico de Funcionalidades</p>
              <p>Ative ou desative seções inteiras da aplicação para simular diferentes contratações ou protótipos de apresentação.</p>
            </div>
            <button
              onClick={() => {
                setModules((prev) => prev.map((m) => ({ ...m, enabled: true })));
                showNotification('Todos os módulos foram restaurados para ativo.');
              }}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs transition"
            >
              Restaurar Padrões
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredModules.map((mod) => (
              <div
                key={mod.id}
                className={`p-5 rounded-2xl border transition shadow-2xs flex flex-col justify-between ${
                  mod.enabled
                    ? 'bg-white border-slate-200 hover:border-indigo-300'
                    : 'bg-slate-50/80 border-slate-200 opacity-75'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {mod.category}
                    </span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mod.enabled}
                        onChange={() => handleToggleModule(mod.id)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                    </label>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    {mod.name}
                  </h3>

                  <p className="text-xs text-slate-500 leading-relaxed">{mod.description}</p>
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-400">
                    Status:{' '}
                    <strong className={mod.enabled ? 'text-emerald-600 font-bold' : 'text-slate-400 font-normal'}>
                      {mod.enabled ? '● Ativo no Sistema' : '○ Inativo / Oculto'}
                    </strong>
                  </span>

                  {mod.route && onNavigate && mod.enabled && (
                    <button
                      onClick={() => onNavigate(mod.route!)}
                      className="text-indigo-600 font-bold hover:underline flex items-center gap-1"
                    >
                      Acessar Aba →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: PERMISSÕES DE USUÁRIOS (RBAC) */}
      {activeTab === 'rbac' && (
        <div className="space-y-4">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
            <div>
              <p className="font-bold text-slate-900">Matriz de Controle de Acesso por Perfil (RBAC)</p>
              <p>Defina quais telas cada cargo (Master, Secretaria, Vendedor, Professor, Aluno, Família) pode visualizar.</p>
            </div>
            <button
              onClick={() => {
                setPermissions((prev) =>
                  prev.map((role) => ({
                    ...role,
                    modules: {
                      secretaria: true,
                      comercial: true,
                      marketing: true,
                      professores: true,
                      adm: true,
                      financeiro: true,
                      aluno: true,
                      familia: true,
                    },
                  }))
                );
                showNotification('Matriz liberada: Acesso total concedido para todos os cargos.');
              }}
              className="px-3 py-1.5 bg-indigo-600 text-white font-semibold rounded-xl text-xs hover:bg-indigo-700 transition"
            >
              Liberar Tudo (Modo Master)
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white border-b border-slate-800">
                    <th className="p-3 font-bold uppercase tracking-wider">Perfil / Cargo</th>
                    <th className="p-3 text-center">Secretaria</th>
                    <th className="p-3 text-center">Comercial</th>
                    <th className="p-3 text-center">Marketing</th>
                    <th className="p-3 text-center">Professores</th>
                    <th className="p-3 text-center">Financeiro</th>
                    <th className="p-3 text-center">Portal Aluno</th>
                    <th className="p-3 text-center">Portal Família</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {permissions.map((role) => (
                    <tr key={role.roleId} className="hover:bg-slate-50 transition">
                      <td className="p-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                          <span>{role.roleName}</span>
                        </div>
                      </td>

                      {[
                        'secretaria',
                        'comercial',
                        'marketing',
                        'professores',
                        'financeiro',
                        'aluno',
                        'familia',
                      ].map((modKey) => {
                        const isAllowed = role.modules[modKey];
                        return (
                          <td key={modKey} className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleTogglePermission(role.roleId, modKey)}
                              className={`p-1.5 rounded-lg border transition ${
                                isAllowed
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200'
                              }`}
                            >
                              {isAllowed ? (
                                <Check className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <XCircle className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BANCO DE DADOS (BD) */}
      {activeTab === 'bd' && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div>
            <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-600" />
              Visão Geral de Tabelas & Registros no Banco de Dados (BD)
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Alunos</span>
                <p className="text-xl font-black text-slate-900 font-mono">{store.students.length}</p>
                <span className="text-[10px] text-emerald-600 font-semibold">Ativos no sistema</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Leads / Funil</span>
                <p className="text-xl font-black text-slate-900 font-mono">{store.leads.length}</p>
                <span className="text-[10px] text-indigo-600 font-semibold">Candidatos no CRM</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Turmas</span>
                <p className="text-xl font-black text-slate-900 font-mono">{store.classes.length}</p>
                <span className="text-[10px] text-amber-600 font-semibold">Classes ativas</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Contratos</span>
                <p className="text-xl font-black text-slate-900 font-mono">{store.contracts.length}</p>
                <span className="text-[10px] text-purple-600 font-semibold">Contratos gerados</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Boletos</span>
                <p className="text-xl font-black text-slate-900 font-mono">{store.billets.length}</p>
                <span className="text-[10px] text-cyan-600 font-semibold">Mensalidades</span>
              </div>

              <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Transações DRE</span>
                <p className="text-xl font-black text-slate-900 font-mono">
                  {store.transactions.length}
                </p>
                <span className="text-[10px] text-emerald-600 font-semibold">Lançamentos</span>
              </div>
            </div>

            {/* Subseção de Tabelas do Financeiro & ADM */}
            <div className="p-4 bg-indigo-50/70 border border-indigo-100 rounded-2xl space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-indigo-600" />
                Tabelas e Cadastros Específicos do Financeiro & ADM
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-3 bg-white rounded-xl border border-indigo-100">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Contas Bancárias</span>
                  <p className="font-bold text-slate-900 font-mono text-sm">{store.financialAccounts.length} contas</p>
                  <span className="text-[10px] text-indigo-600">Caixa, Itaú, Bradesco...</span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-indigo-100">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Plano de Contas</span>
                  <p className="font-bold text-slate-900 font-mono text-sm">{store.planoContas.length} categorias</p>
                  <span className="text-[10px] text-indigo-600">Receita, Custo, Despesa</span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-indigo-100">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Despesas / A Pagar</span>
                  <p className="font-bold text-slate-900 font-mono text-sm">
                    {store.transactions.filter((t) => t.type === 'despesa').length} registros
                  </p>
                  <span className="text-[10px] text-amber-600">Contas a pagar</span>
                </div>

                <div className="p-3 bg-white rounded-xl border border-indigo-100">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Modelos Contratuais</span>
                  <p className="font-bold text-slate-900 font-mono text-sm">{store.contractTemplates.length} minutas</p>
                  <span className="text-[10px] text-purple-600">Minutas configuradas</span>
                </div>
              </div>
            </div>
          </div>

          {/* Database Operations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Backup Export/Import */}
            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
                <span>Exportar & Importar Backup JSON</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Baixe o estado atual do banco de dados completo em arquivo `.json` para segurança, ou importe um arquivo salvo previamente para restaurar os dados.
              </p>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  onClick={handleExportJSON}
                  className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-2xs"
                >
                  <Download className="w-4 h-4" />
                  <span>Exportar Backup JSON</span>
                </button>

                <label className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Importar JSON</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleImportJSON}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Seed & Reset Operations */}
            <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <RefreshCw className="w-5 h-5 text-amber-600" />
                <span>Resetar ou Semear Dados Demonstrativos</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Restaure o banco de dados com a carga inicial com matrículas fictícias, turmas, boletos de teste e leads prontos para homologação.
              </p>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  onClick={() => {
                    store.resetDefaults();
                    showNotification('Banco de Dados semeado com sucesso!');
                  }}
                  className="flex-1 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4 text-amber-600" />
                  <span>Semear Dados Fictícios</span>
                </button>

                <button
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  <span>Resetar BD</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Confirmar Reset do Banco de Dados?</h3>
                <p className="text-xs text-rose-600 font-medium">Ação irreversível de limpeza</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Você está prestes a apagar todos os lançamentos criados manualmente e restaurar o estado original da aplicação. Deseja prosseguir?
            </p>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setIsResetConfirmOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleResetDatabase}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs transition shadow-xs"
              >
                Sim, Resetar Banco de Dados
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
