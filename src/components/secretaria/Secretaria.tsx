import React, { useEffect, useState } from 'react';
import {
  Home,
  Users,
  BookOpen,
  UserPlus,
  PlusCircle,
  Clock,
  Settings,
  FileText,
  Calendar,
} from 'lucide-react';
import {
  Student,
  ClassItem,
  Course,
  Teacher,
  Room,
  PreEnrollment,
  SchoolInfo,
  Billet,
  GradeRecord,
  DocumentRequest,
  NotificationLog,
  Contract,
  ContractTemplate,
  SchoolRepresentative,
  DefaultWitness,
  Colaborador,
  UserAccount,
  StudentCourseEnrollment,
  CoursePackage,
} from '../../types';
import { SecretariaDashboardTab } from './tabs/SecretariaDashboardTab';
import { StudentsTab } from './tabs/StudentsTab';
import { ClassesTab } from './tabs/ClassesTab';
import { AddStudentTab } from './tabs/AddStudentTab';
import { AddClassTab } from './tabs/AddClassTab';
import { PreEnrollmentsTab } from './tabs/PreEnrollmentsTab';
import { SchoolSettingsTab } from './tabs/SchoolSettingsTab';
import { SecretariaDigitalTab } from './tabs/SecretariaDigitalTab';
import { HorariosCalendarioView } from '../calendar/HorariosCalendarioView';

interface Props {
  students: Student[];
  classes: ClassItem[];
  courses: Course[];
  coursePackages?: CoursePackage[];
  teachers: Teacher[];
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  rooms: Room[];
  preEnrollments: PreEnrollment[];
  schoolInfo: SchoolInfo;
  billets: Billet[];
  grades: GradeRecord[];
  documentRequests: DocumentRequest[];
  notificationLogs?: NotificationLog[];
  contracts?: Contract[];
  contractTemplates?: ContractTemplate[];
  representatives?: SchoolRepresentative[];
  defaultWitnesses?: DefaultWitness[];
  onRandomizeWitnesses?: () => DefaultWitness[];
  onAddStudent: (
    data: Omit<Student, 'id' | 'academicHistory'>,
    options?: {
      skipAutoContract?: boolean;
      skipAutoBillets?: boolean;
      installments?: number;
      installmentValueOverride?: number;
      originalInstallmentValue?: number;
      discountPercent?: number;
      discountAmount?: number;
      discountReason?: string;
      packageId?: string;
      packageName?: string;
      enrollmentFee?: number;
      enrollmentPaymentStatus?: 'Pago' | 'Agendado';
      materialFee?: number;
      workbooksCount?: number;
      materialPaymentMethod?: string;
      materialInstallments?: number;
      entryPaymentDate?: string;
      paymentMethod?: string;
      sellerName?: string;
      schoolRepresentativeName?: string;
      contractedCourses?: StudentCourseEnrollment[];
      totalAmountOverride?: number;
    }
  ) => Student;
  onUpdateStudent: (id: string, updates: Partial<Student>) => void;
  onDeleteStudent: (id: string) => void;
  onAddClass: (classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>) => ClassItem;
  onUpdateClass?: (id: string, updates: Partial<ClassItem>) => void;
  onDeleteClass: (id: string) => void;
  onConvertPreEnrollment: (preId: string, classId: string) => Student | null;
  onUpdatePreStatus: (id: string, status: PreEnrollment['status']) => void;
  onAddCourse: (c: Omit<Course, 'id'>) => void;
  onUpdateCourse?: (id: string, updates: Partial<Course>) => void;
  onDeleteCourse: (id: string) => void;
  onAddCoursePackage?: (pkg: Omit<CoursePackage, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateCoursePackage?: (id: string, updates: Partial<CoursePackage>) => void;
  onDeleteCoursePackage?: (id: string) => void;
  onAddRoom: (r: Omit<Room, 'id'>) => void;
  onUpdateRoom?: (id: string, updates: Partial<Room>) => void;
  onDeleteRoom: (id: string) => void;
  onUpdateSchoolInfo: (info: Partial<SchoolInfo>) => void;
  onOpenStudentDetails: (student: Student) => void;
  onGenerateDeclaration: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onTransferStudent?: (student: Student) => void;
  onSuspendStudent?: (student: Student) => void;
  onCancelStudent?: (student: Student) => void;
  onNavigateToExternalForm: () => void;
  onUpdateDocStatus: (id: string, status: DocumentRequest['status'], notes?: string) => void;
  onRequestDoc: (studentId: string, studentName: string, docType: string, notes?: string) => void;
  onOpenWhatsApp: (defaultRecipient?: string, defaultPhone?: string, defaultEmail?: string, presetMessage?: string) => void;
  onOpenStudentContract?: (student: Student) => void;
  onOpenBillet?: (billet: Billet) => void;
  onSaveContract?: (contract: Contract) => void;
  initialTab?: number;
  tabSyncNonce?: number;
}

export const Secretaria: React.FC<Props> = ({
  students,
  classes,
  courses,
  coursePackages = [],
  teachers,
  colaboradores = [],
  userAccounts = [],
  rooms,
  preEnrollments,
  schoolInfo,
  billets,
  grades,
  documentRequests,
  notificationLogs = [],
  contracts = [],
  contractTemplates = [],
  representatives = [],
  defaultWitnesses = [],
  onRandomizeWitnesses,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onAddClass,
  onUpdateClass,
  onDeleteClass,
  onConvertPreEnrollment,
  onUpdatePreStatus,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onAddCoursePackage,
  onUpdateCoursePackage,
  onDeleteCoursePackage,
  onAddRoom,
  onUpdateRoom,
  onDeleteRoom,
  onUpdateSchoolInfo,
  onOpenStudentDetails,
  onGenerateDeclaration,
  onEditStudent,
  onTransferStudent,
  onSuspendStudent,
  onCancelStudent,
  onNavigateToExternalForm,
  onUpdateDocStatus,
  onRequestDoc,
  onOpenWhatsApp,
  onOpenStudentContract,
  onOpenBillet,
  onSaveContract,
  initialTab = 0,
  tabSyncNonce = 0,
}) => {
  const [activeTab, setActiveTab] = useState<number>(initialTab);
  const [preEnrollmentForEnrollment, setPreEnrollmentForEnrollment] = useState<PreEnrollment | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, tabSyncNonce]);

  const tabs = [
    { label: 'Dashboard', icon: Home },
    { label: 'Alunos', icon: Users, badge: students.length },
    { label: 'Turmas', icon: BookOpen, badge: classes.length },
    {
      label: 'Pré-Matrículas',
      icon: Clock,
      badge: preEnrollments.filter((p) => p.status === 'Pendente').length,
      badgeColor: 'bg-amber-500 text-white',
    },
    { label: 'Novo Aluno', icon: UserPlus },
    { label: 'Nova Turma', icon: PlusCircle },
    { label: 'Horários e Calendário', icon: Calendar },
    {
      label: 'Secretaria Digital',
      icon: FileText,
      badge: documentRequests.filter((d) => d.status === 'Pendente').length,
      badgeColor: 'bg-blue-500 text-white',
    },
    { label: 'Conf. da Escola', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      <div className="sticky top-[65px] z-20 bg-white/95 backdrop-blur-sm rounded-2xl shadow-sm border border-slate-200 overflow-x-auto subtle-scrollbar print:hidden">
        <div className="flex flex-nowrap items-stretch border-b border-slate-200 w-full min-w-max xl:min-w-0">
          {tabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === idx;
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => setActiveTab(idx)}
                className={`py-2.5 px-2.5 xl:px-2 2xl:px-3 xl:flex-auto flex items-center justify-center gap-1.5 text-[11px] 2xl:text-xs font-semibold border-b-2 transition relative whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0 ${isActive ? 'text-indigo-600' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-bold shrink-0 ${
                      tab.badgeColor || 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="animate-in fade-in duration-200">
        {activeTab === 0 && (
          <SecretariaDashboardTab
            students={students}
            classes={classes}
            courses={courses}
            rooms={rooms}
            preEnrollments={preEnrollments}
            onGoToTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === 1 && (
          <StudentsTab
            students={students}
            classes={classes}
            billets={billets}
            contracts={contracts}
            schoolInfo={schoolInfo}
            onUpdateSchoolInfo={onUpdateSchoolInfo}
            onOpenStudentDetails={onOpenStudentDetails}
            onGenerateDeclaration={onGenerateDeclaration}
            onEditStudent={onEditStudent}
            onTransferStudent={onTransferStudent}
            onSuspendStudent={onSuspendStudent}
            onCancelStudent={onCancelStudent}
            onDeleteStudent={onDeleteStudent}
            onAddNewStudent={() => {
              setPreEnrollmentForEnrollment(null);
              setActiveTab(4);
            }}
            onOpenStudentContract={onOpenStudentContract}
            onUpdateStudent={onUpdateStudent}
            onOpenBillet={onOpenBillet}
          />
        )}

        {activeTab === 2 && (
          <ClassesTab
            classes={classes}
            students={students}
            courses={courses}
            teachers={teachers}
            colaboradores={colaboradores}
            rooms={rooms}
            schoolInfo={schoolInfo}
            onAddNewClass={() => setActiveTab(5)}
            onOpenStudentDetails={onOpenStudentDetails}
            onTransferStudent={onTransferStudent}
            onDeleteClass={onDeleteClass}
            onUpdateClass={onUpdateClass}
          />
        )}

        {activeTab === 3 && (
          <PreEnrollmentsTab
            preEnrollments={preEnrollments}
            classes={classes}
            onConvert={(preId, classId) => {
              const res = onConvertPreEnrollment(preId, classId);
              if (res) onOpenStudentDetails(res);
              return res;
            }}
            onUpdateStatus={onUpdatePreStatus}
            onNavigateToExternalForm={onNavigateToExternalForm}
            onStartEnrollment={(item) => {
              setPreEnrollmentForEnrollment(item);
              setActiveTab(4);
            }}
          />
        )}

        {activeTab === 4 && (
          <AddStudentTab
            courses={courses}
            coursePackages={coursePackages}
            classes={classes}
            students={students}
            contracts={contracts}
            schoolInfo={schoolInfo}
            contractTemplates={contractTemplates}
            representatives={representatives}
            colaboradores={colaboradores}
            userAccounts={userAccounts}
            defaultWitnesses={defaultWitnesses}
            onRandomizeWitnesses={onRandomizeWitnesses}
            initialPreEnrollment={preEnrollmentForEnrollment}
            onAddStudent={onAddStudent}
            onSuccess={(newStudent) => {
              setActiveTab(1);
              setPreEnrollmentForEnrollment(null);
              onOpenStudentDetails(newStudent);
            }}
            onSaveContract={onSaveContract}
            onClearPreEnrollment={() => setPreEnrollmentForEnrollment(null)}
          />
        )}

        {activeTab === 5 && (
          <AddClassTab
            courses={courses}
            teachers={teachers}
            colaboradores={colaboradores}
            rooms={rooms}
            onAddClass={onAddClass}
            onSuccess={() => setActiveTab(2)}
          />
        )}

        {activeTab === 6 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50/60 p-4 rounded-2xl border border-indigo-200/70">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-indigo-600" />
                  <span>Calendário e Grade Horária de Turmas & Eventos</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Controle da distribuição de salas, horários das turmas fixadas e agendamento de reuniões, avaliações e eventos
                </p>
              </div>
            </div>

            <HorariosCalendarioView onNavigateToClass={() => setActiveTab(2)} />
          </div>
        )}

        {activeTab === 7 && (
          <SecretariaDigitalTab
            documentRequests={documentRequests}
            students={students}
            billets={billets}
            contracts={contracts}
            notificationLogs={notificationLogs}
            onUpdateStatus={onUpdateDocStatus}
            onRequestDoc={onRequestDoc}
            onOpenWhatsApp={onOpenWhatsApp}
          />
        )}

        {activeTab === 8 && (
          <SchoolSettingsTab
            courses={courses}
            coursePackages={coursePackages}
            rooms={rooms}
            schoolInfo={schoolInfo}
            onAddCourse={onAddCourse}
            onUpdateCourse={onUpdateCourse || (() => {})}
            onDeleteCourse={onDeleteCourse}
            onAddCoursePackage={onAddCoursePackage}
            onUpdateCoursePackage={onUpdateCoursePackage}
            onDeleteCoursePackage={onDeleteCoursePackage}
            onAddRoom={onAddRoom}
            onUpdateRoom={onUpdateRoom || (() => {})}
            onDeleteRoom={onDeleteRoom}
            onUpdateSchoolInfo={onUpdateSchoolInfo}
          />
        )}
      </div>
    </div>
  );
};
