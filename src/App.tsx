import React, { useState, useEffect } from 'react';
import { useSchoolStore } from './services/store';
import { Navbar } from './components/navbar/Navbar';
import { Drawer } from './components/navbar/Drawer';
import { Home } from './components/home/Home';
import { Secretaria } from './components/secretaria/Secretaria';
import { Professores } from './components/professores/Professores';
import { Administration } from './components/adm/Administration';
import { ExternalEnroll } from './components/estudante/ExternalEnroll';
import { BilletModal } from './components/shared/BilletModal';
import { ContractModal } from './components/shared/ContractModal';
import { StudentDetailsModal } from './components/shared/StudentDetailsModal';
import { StudentDeclarationModal } from './components/shared/StudentDeclarationModal';
import { EditStudentModal } from './components/shared/EditStudentModal';
import { Student, Billet, Contract } from './types';

export default function App() {
  const store = useSchoolStore();

  // Route state initialized from window location or default '/'
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const path = window.location.pathname;
    if (['/secretaria', '/professores', '/adm', '/estudante/matricula'].includes(path)) {
      return path;
    }
    return '/';
  });

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [secretariaInitialTab, setSecretariaInitialTab] = useState(0);

  // Modals state
  const [activeBillet, setActiveBillet] = useState<Billet | null>(null);
  const [activeContract, setActiveContract] = useState<Contract | null>(null);
  const [selectedStudentForDetails, setSelectedStudentForDetails] = useState<Student | null>(null);
  const [selectedStudentForDeclaration, setSelectedStudentForDeclaration] = useState<Student | null>(null);
  const [selectedStudentForEdit, setSelectedStudentForEdit] = useState<Student | null>(null);

  // Sync route with browser history
  const navigate = (route: string) => {
    setCurrentRoute(route);
    try {
      window.history.pushState({}, '', route);
    } catch {
      // ignore in iframe environments if restricted
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(window.location.pathname || '/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Quick action from Home to open New Student tab
  const handleOpenNewStudentFromHome = () => {
    setSecretariaInitialTab(3);
    navigate('/secretaria');
  };

  // Check if we are on the public external student portal
  const isExternalPortal = currentRoute === '/estudante/matricula';

  if (isExternalPortal) {
    return (
      <ExternalEnroll
        courses={store.courses}
        schoolInfo={store.schoolInfo}
        onSubmitEnrollment={(data) => store.addPreEnrollment(data)}
        onBackToSystem={() => navigate('/')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-800">
      {/* Top Navbar */}
      <Navbar
        currentUser={store.currentUser}
        notifications={store.notifications}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onSwitchUser={(user) => store.setCurrentUser(user)}
        onResetData={() => store.resetDefaults()}
        onMarkNotificationRead={(id) => store.markNotificationRead(id)}
        onClearNotifications={() => store.clearNotifications()}
        onNavigate={navigate}
      />

      {/* Responsive Drawer */}
      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        currentRoute={currentRoute}
        onNavigate={navigate}
        currentUser={store.currentUser}
        schoolInfo={store.schoolInfo}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {currentRoute === '/' && (
          <Home
            students={store.students}
            classes={store.classes}
            preEnrollments={store.preEnrollments}
            billets={store.billets}
            currentUser={store.currentUser}
            schoolInfo={store.schoolInfo}
            onNavigate={navigate}
            onOpenNewStudent={handleOpenNewStudentFromHome}
          />
        )}

        {currentRoute === '/secretaria' && (
          <Secretaria
            students={store.students}
            classes={store.classes}
            courses={store.courses}
            teachers={store.teachers}
            rooms={store.rooms}
            preEnrollments={store.preEnrollments}
            schoolInfo={store.schoolInfo}
            billets={store.billets}
            grades={store.grades}
            onAddStudent={(s) => store.addStudent(s)}
            onUpdateStudent={(id, s) => store.updateStudent(id, s)}
            onDeleteStudent={(id) => store.deleteStudent(id)}
            onAddClass={(c) => store.addClass(c)}
            onDeleteClass={(id) => store.deleteClass(id)}
            onConvertPreEnrollment={(preId, classId) =>
              store.convertPreEnrollmentToStudent(preId, classId)
            }
            onUpdatePreStatus={(id, s) => store.updatePreEnrollmentStatus(id, s)}
            onAddCourse={(c) => store.addCourse(c)}
            onDeleteCourse={(id) => store.deleteCourse(id)}
            onAddRoom={(r) => store.addRoom(r)}
            onDeleteRoom={(id) => store.deleteRoom(id)}
            onUpdateSchoolInfo={(info) => store.updateSchoolInfo(info)}
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onEditStudent={(st) => setSelectedStudentForEdit(st)}
            onNavigateToExternalForm={() => navigate('/estudante/matricula')}
            initialTab={secretariaInitialTab}
          />
        )}

        {currentRoute === '/professores' && (
          <Professores
            classes={store.classes}
            students={store.students}
            teachers={store.teachers}
            attendance={store.attendance}
            grades={store.grades}
            lessonLogs={store.lessonLogs}
            currentUser={store.currentUser}
            onSaveAttendance={(record) => store.saveAttendance(record)}
            onSaveGrade={(g) => store.saveGrade(g)}
            onAddLessonLog={(l) => store.addLessonLog(l)}
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
          />
        )}

        {currentRoute === '/adm' && (
          <Administration
            billets={store.billets}
            transactions={store.transactions}
            contracts={store.contracts}
            students={store.students}
            schoolInfo={store.schoolInfo}
            onOpenBillet={(b) => setActiveBillet(b)}
            onOpenContract={(ct) => setActiveContract(ct)}
            onWriteOffBillet={(bId, method, amt) => store.writeOffBillet(bId, method, amt)}
            onAddTransaction={(t) => store.addTransaction(t)}
          />
        )}
      </main>

      {/* Global Modals */}
      {activeBillet && (
        <BilletModal
          billet={activeBillet}
          onClose={() => setActiveBillet(null)}
          onWriteOff={(bId, method, amt) => store.writeOffBillet(bId, method, amt)}
        />
      )}

      {activeContract && (
        <ContractModal
          contract={activeContract}
          schoolInfo={store.schoolInfo}
          onClose={() => setActiveContract(null)}
        />
      )}

      {selectedStudentForDetails && (
        <StudentDetailsModal
          student={selectedStudentForDetails}
          billets={store.billets}
          grades={store.grades}
          schoolInfo={store.schoolInfo}
          onClose={() => setSelectedStudentForDetails(null)}
          onOpenBillet={(b) => setActiveBillet(b)}
          onGenerateDeclaration={(st) => {
            setSelectedStudentForDetails(null);
            setSelectedStudentForDeclaration(st);
          }}
          onEditStudent={(st) => {
            setSelectedStudentForDetails(null);
            setSelectedStudentForEdit(st);
          }}
        />
      )}

      {selectedStudentForDeclaration && (
        <StudentDeclarationModal
          student={selectedStudentForDeclaration}
          schoolInfo={store.schoolInfo}
          onClose={() => setSelectedStudentForDeclaration(null)}
        />
      )}

      {selectedStudentForEdit && (
        <EditStudentModal
          student={selectedStudentForEdit}
          classes={store.classes}
          onClose={() => setSelectedStudentForEdit(null)}
          onSave={(id, updates) => store.updateStudent(id, updates)}
        />
      )}

      {/* System Footer */}
      <footer className="no-print bg-white border-t border-slate-200 py-4 px-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <p>
            <strong>{store.schoolInfo.name}</strong> • CNPJ {store.schoolInfo.cnpj}
          </p>
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/estudante/matricula')}
              className="text-indigo-600 hover:text-indigo-800 font-medium"
            >
              Portal de Matrícula Externa
            </button>
            <span>•</span>
            <span className="text-slate-400">Revisão React Completa</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
