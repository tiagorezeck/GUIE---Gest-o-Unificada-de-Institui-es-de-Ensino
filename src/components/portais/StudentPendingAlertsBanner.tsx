import React, { useMemo } from 'react';
import { AlertCircle, AlertTriangle, ArrowRight } from 'lucide-react';
import type {
  AttendanceRecord,
  ClassItem,
  CourseAssignment,
  GradeRecord,
  SchoolInfo,
  Student,
  StudentSubmission,
} from '../../types';
import { buildStudentPersonalPendingItems } from '../../utils/pedagogicalComplianceEngine';

interface StudentPendingAlertsBannerProps {
  student: Student;
  classes: ClassItem[];
  schoolInfo?: SchoolInfo;
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  assignments: CourseAssignment[];
  submissions: StudentSubmission[];
  heading?: string;
  onNavigate: (target: 'exercicios' | 'presenca' | 'boletim') => void;
}

export const StudentPendingAlertsBanner: React.FC<StudentPendingAlertsBannerProps> = ({
  student,
  classes,
  schoolInfo,
  attendance,
  grades,
  assignments,
  submissions,
  heading = 'Seus avisos pedagógicos',
  onNavigate,
}) => {
  const items = useMemo(
    () =>
      buildStudentPersonalPendingItems({
        student,
        classes,
        schoolInfo,
        attendance,
        grades,
        assignments,
        submissions,
      }),
    [student, classes, schoolInfo, attendance, grades, assignments, submissions]
  );

  if (items.length === 0) return null;

  const criticalCount = items.filter((i) => i.severity === 'critico').length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
          {criticalCount > 0 ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>
            {heading} <span className="tabular-nums text-slate-600">({items.length})</span>
          </span>
        </div>
        {criticalCount > 0 && (
          <span className="text-[11px] font-semibold text-rose-700 tabular-nums">
            {criticalCount} urgente(s)
          </span>
        )}
      </div>

      <div className="divide-y divide-slate-100">
        {items.slice(0, 5).map((item) => (
          <div
            key={item.id}
            className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-xs font-semibold ${
                    item.severity === 'critico' ? 'text-rose-700' : 'text-amber-700'
                  }`}
                >
                  {item.title}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">{item.description}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(item.targetTab)}
              className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap self-start sm:self-center"
            >
              <span>{item.actionLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
