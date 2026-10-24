import React from 'react';
import {
  X,
  Home,
  Users,
  GraduationCap,
  Building,
  School,
  FileSignature,
  DollarSign,
  UserPlus,
  BookOpen,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { UserProfile, SchoolInfo } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentRoute: string;
  onNavigate: (route: string) => void;
  currentUser: UserProfile;
  schoolInfo: SchoolInfo;
}

export const Drawer: React.FC<Props> = ({
  isOpen,
  onClose,
  currentRoute,
  onNavigate,
  currentUser,
  schoolInfo,
}) => {
  if (!isOpen) return null;

  const navItems = [
    {
      label: 'Home / Início',
      route: '/',
      icon: Home,
      desc: 'Visão geral & resumo do dia',
      roles: ['master', 'secretaria', 'professor', 'aluno'],
    },
    {
      label: 'Secretaria Escolar',
      route: '/secretaria',
      icon: Users,
      desc: 'Alunos, turmas, matrículas & configurações',
      roles: ['master', 'secretaria'],
    },
    {
      label: 'Portal dos Professores',
      route: '/professores',
      icon: GraduationCap,
      desc: 'Diário de classe, chamada & notas',
      roles: ['master', 'professor'],
    },
    {
      label: 'Administração & ADM',
      route: '/adm',
      icon: Building,
      desc: 'Financeiro, contratos & baixa de boletos',
      roles: ['master'],
    },
    {
      label: 'Pré-Matrícula Externa (Portal Público)',
      route: '/estudante/matricula',
      icon: ExternalLink,
      desc: 'Formulário de inscrição para novos estudantes',
      roles: ['master', 'secretaria', 'professor', 'aluno'],
    },
  ];

  const filteredItems = navItems.filter((item) =>
    item.roles.includes(currentUser.role)
  );

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
      />

      {/* Drawer content */}
      <div className="relative w-80 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
        {/* Header */}
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow">
              <School className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="font-bold text-base tracking-tight leading-tight">
                Sistema Escolar
              </h2>
              <p className="text-[11px] text-indigo-300">Gestão Educacional</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current User Snapshot */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center space-x-3">
          <img
            src={currentUser.avatar}
            alt={currentUser.name}
            className="w-9 h-9 rounded-full object-cover border border-slate-300"
          />
          <div className="overflow-hidden">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {currentUser.name}
            </p>
            <p className="text-[11px] text-slate-500 capitalize">
              Perfil: {currentUser.role}
            </p>
          </div>
        </div>

        {/* Menu list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 block mb-2">
            Módulos Principais
          </span>

          {filteredItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentRoute === item.route;
            return (
              <button
                key={item.route}
                onClick={() => {
                  onNavigate(item.route);
                  onClose();
                }}
                className={`w-full text-left p-3 rounded-xl flex items-start space-x-3.5 transition group ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-900 font-semibold border border-indigo-100 shadow-xs'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold block leading-tight">
                    {item.label}
                  </span>
                  <span className="text-[11px] text-slate-400 font-normal block mt-0.5">
                    {item.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-semibold text-slate-700">{schoolInfo.name}</p>
          <p className="text-[11px] text-slate-400">
            {schoolInfo.city} - {schoolInfo.state} • {schoolInfo.phone}
          </p>
          <p className="text-[10px] text-slate-400 pt-1">
            Revisão React v19 • Inspirado em resendegu/sistema-escolar-react
          </p>
        </div>
      </div>
    </div>
  );
};
