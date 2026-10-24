import React, { useState } from 'react';
import {
  Home,
  Users,
  BookOpen,
  UserPlus,
  PlusCircle,
  Clock,
  Settings,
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
} from '../../types';
import { SecretariaDashboardTab } from './tabs/SecretariaDashboardTab';
import { StudentsTab } from './tabs/StudentsTab';
import { ClassesTab } from './tabs/ClassesTab';
import { AddStudentTab } from './tabs/AddStudentTab';
import { AddClassTab } from './tabs/AddClassTab';
import { PreEnrollmentsTab } from './tabs/PreEnrollmentsTab';
import { SchoolSettingsTab } from './tabs/SchoolSettingsTab';

interface Props {
  students: Student[];
  classes: ClassItem[];
  courses: Course[];
  teachers: Teacher[];
  rooms: Room[];
  preEnrollments: PreEnrollment[];
  schoolInfo: SchoolInfo;
  billets: Billet[];
  grades: GradeRecord[];
  onAddStudent: (data: Omit<Student, 'id' | 'academicHistory'>) => Student;
  onUpdateStudent: (id: string, updates: Partial<Student>) => void;
  onDeleteStudent: (id: string) => void;
  onAddClass: (classData: Omit<ClassItem, 'id' | 'enrolledStudentIds'>) => ClassItem;
  onDeleteClass: (id: string) => void;
  onConvertPreEnrollment: (preId: string, classId: string) => Student | null;
  onUpdatePreStatus: (id: string, status: PreEnrollment['status']) => void;
  onAddCourse: (c: Omit<Course, 'id'>) => void;
  onDeleteCourse: (id: string) => void;
  onAddRoom: (r: Omit<Room, 'id'>) => void;
  onDeleteRoom: (id: string) => void;
  onUpdateSchoolInfo: (info: Partial<SchoolInfo>) => void;
  onOpenStudentDetails: (student: Student) => void;
  onGenerateDeclaration: (student: Student) => void;
  onEditStudent: (student: Student) => void;
  onNavigateToExternalForm: () => void;
  initialTab?: number;
}

export const Secretaria: React.FC<Props> = ({
  students,
  classes,
  courses,
  teachers,
  rooms,
  preEnrollments,
  schoolInfo,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onAddClass,
  onDeleteClass,
  onConvertPreEnrollment,
  onUpdatePreStatus,
  onAddCourse,
  onDeleteCourse,
  onAddRoom,
  onDeleteRoom,
  onUpdateSchoolInfo,
  onOpenStudentDetails,
  onGenerateDeclaration,
  onEditStudent,
  onNavigateToExternalForm,
  initialTab = 0,
}) => {
  const [activeTab, setActiveTab] = useState<number>(initialTab);

  const tabs = [
    { label: 'Dashboard', icon: Home },
    { label: 'Alunos', icon: Users, badge: students.length },
    { label: 'Turmas', icon: BookOpen, badge: classes.length },
    { label: 'Novo Aluno', icon: UserPlus },
    { label: 'Nova Turma', icon: PlusCircle },
    {
      label: 'Pré-Matrículas',
      icon: Clock,
      badge: preEnrollments.filter((p) => p.status === 'Pendente').length,
      badgeColor: 'bg-amber-500 text-white',
    },
    { label: 'Conf. da Escola', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Sticky Tab Navigation Bar matching Material-UI style */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-x-auto">
        <div className="flex border-b border-slate-200 min-w-max">
          {tabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === idx;
            return (
              <button
                key={tab.label}
                onClick={() => setActiveTab(idx)}
                className={`py-3.5 px-5 flex items-center space-x-2 text-xs font-semibold border-b-2 transition relative whitespace-nowrap ${
                  isActive
                    ? 'border-indigo-600 text-indigo-600 bg-indigo-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-600' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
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

      {/* Tab Panels */}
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
            onOpenStudentDetails={onOpenStudentDetails}
            onGenerateDeclaration={onGenerateDeclaration}
            onEditStudent={onEditStudent}
            onDeleteStudent={onDeleteStudent}
            onAddNewStudent={() => setActiveTab(3)}
          />
        )}

        {activeTab === 2 && (
          <ClassesTab
            classes={classes}
            students={students}
            onAddNewClass={() => setActiveTab(4)}
            onOpenStudentDetails={onOpenStudentDetails}
            onDeleteClass={onDeleteClass}
          />
        )}

        {activeTab === 3 && (
          <AddStudentTab
            courses={courses}
            classes={classes}
            onAddStudent={onAddStudent}
            onSuccess={(newStudent) => {
              setActiveTab(1);
              onOpenStudentDetails(newStudent);
            }}
          />
        )}

        {activeTab === 4 && (
          <AddClassTab
            courses={courses}
            teachers={teachers}
            rooms={rooms}
            onAddClass={onAddClass}
            onSuccess={() => setActiveTab(2)}
          />
        )}

        {activeTab === 5 && (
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
          />
        )}

        {activeTab === 6 && (
          <SchoolSettingsTab
            courses={courses}
            rooms={rooms}
            schoolInfo={schoolInfo}
            onAddCourse={onAddCourse}
            onDeleteCourse={onDeleteCourse}
            onAddRoom={onAddRoom}
            onDeleteRoom={onDeleteRoom}
            onUpdateSchoolInfo={onUpdateSchoolInfo}
          />
        )}
      </div>
    </div>
  );
};
