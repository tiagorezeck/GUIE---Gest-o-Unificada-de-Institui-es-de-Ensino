import React, { useState, useEffect } from 'react';
import { useSchoolStore } from './services/store';
import { Navbar } from './components/navbar/Navbar';
import { AreaHeaderBar } from './components/navbar/AreaHeaderBar';
import { Drawer } from './components/navbar/Drawer';
import { Home } from './components/home/Home';
import { Secretaria } from './components/secretaria/Secretaria';
import { Professores } from './components/professores/Professores';
import { Comercial } from './components/comercial/Comercial';
import { Marketing } from './components/marketing/Marketing';
import { Administration } from './components/adm/Administration';
import { ExternalEnroll } from './components/estudante/ExternalEnroll';
import { PortalAluno } from './components/portais/PortalAluno';
import { PortalFamilia } from './components/portais/PortalFamilia';
import { BilletModal } from './components/shared/BilletModal';
import { ContractModal } from './components/shared/ContractModal';
import { ContractViewModal } from './components/contratos/ContractViewModal';
import { StudentDetailsModal } from './components/shared/StudentDetailsModal';
import { StudentDeclarationModal } from './components/shared/StudentDeclarationModal';
import { EditStudentModal } from './components/shared/EditStudentModal';
import { WhatsAppNotificationModal } from './components/shared/WhatsAppNotificationModal';
import { FinanceiroPage } from './components/financeiro/FinanceiroPage';
import { Configuracoes } from './components/configuracoes/Configuracoes';
import { Student, Billet, Contract } from './types';

export default function App() {
  const store = useSchoolStore();

  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const path = window.location.pathname;
    if (
      [
        '/secretaria',
        '/comercial',
        '/marketing',
        '/professores',
        '/adm',
        '/financeiro',
        '/estudante/matricula',
        '/aluno',
        '/familia',
        '/configuracoes',
      ].includes(path)
    ) {
      return path;
    }
    return '/';
  });


  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [secretariaInitialTab, setSecretariaInitialTab] = useState(0);

  const [activeBillet, setActiveBillet] = useState<Billet | null>(null);
  const [activeContract, setActiveContract] = useState<Contract | null>(null);
  const [selectedStudentForDetails, setSelectedStudentForDetails] = useState<Student | null>(null);
  const [selectedStudentForDeclaration, setSelectedStudentForDeclaration] = useState<Student | null>(null);
  const [selectedStudentForEdit, setSelectedStudentForEdit] = useState<Student | null>(null);
  const [whatsAppData, setWhatsAppData] = useState<{
    recipient?: string;
    phone?: string;
    email?: string;
    message?: string;
  } | null>(null);

  const navigate = (route: string) => {
    setCurrentRoute(route);
    try {
      window.history.pushState({}, '', route);
    } catch {
      // ignore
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

  const handleOpenNewStudentFromHome = () => {
    setSecretariaInitialTab(3);
    navigate('/secretaria');
  };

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

  const currentStudent =
    store.currentUser.role === 'aluno'
      ? store.students.find((s) => s.id === store.currentUser.studentId) || store.students[0]
      : store.students[0];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col text-slate-800">
      <Navbar
        currentUser={store.currentUser}
        notifications={store.notifications}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onSwitchUser={(user) => {
          store.setCurrentUser(user);
          if (user.role === 'aluno') navigate('/aluno');
          else if (user.role === 'familia') navigate('/familia');
          else if (user.role === 'secretaria') navigate('/secretaria');
          else if (user.role === 'comercial') navigate('/comercial');
          else if (user.role === 'marketing') navigate('/marketing');
          else if (user.role === 'professor') navigate('/professores');
          else navigate('/');
        }}
        onResetData={() => store.resetDefaults()}
        onMarkNotificationRead={(id) => store.markNotificationRead(id)}
        onClearNotifications={() => store.clearNotifications()}
        onNavigate={navigate}
      />

      <AreaHeaderBar
        currentRoute={currentRoute}
        onNavigate={navigate}
        currentUser={store.currentUser}
      />

      <Drawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        currentRoute={currentRoute}
        onNavigate={navigate}
        currentUser={store.currentUser}
        schoolInfo={store.schoolInfo}
      />

      <main
        className={`flex-1 w-full mx-auto ${
          currentRoute === '/comercial'
            ? 'max-w-[1920px] px-3 sm:px-4 py-2 flex flex-col h-[calc(100vh-65px)] overflow-hidden'
            : 'max-w-7xl p-4 sm:p-6 lg:p-8'
        }`}
      >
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

        {currentRoute === '/aluno' && currentStudent && (
          <PortalAluno
            student={currentStudent}
            classes={store.classes}
            grades={store.grades}
            attendance={store.attendance}
            billets={store.billets}
            materials={store.studyMaterials}
            announcements={store.announcements}
            documentRequests={store.documentRequests}
            assignments={store.assignments}
            submissions={store.submissions}
            contracts={store.contracts}
            onOpenBillet={(b) => setActiveBillet(b)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onRequestDoc={(stId, stName, docType, notes) =>
              store.createDocumentRequest(stId, stName, docType, notes)
            }
            onSubmitAssignment={(sub) => store.submitAssignment(sub)}
            onOpenContract={(ct) => setActiveContract(ct)}
          />
        )}

        {currentRoute === '/familia' && (
          <PortalFamilia
            parentUser={store.currentUser}
            students={store.students}
            classes={store.classes}
            grades={store.grades}
            attendance={store.attendance}
            billets={store.billets}
            announcements={store.announcements}
            documentRequests={store.documentRequests}
            occurrences={store.occurrences}
            assignments={store.assignments}
            submissions={store.submissions}
            contracts={store.contracts}
            onOpenBillet={(b) => setActiveBillet(b)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onRequestDoc={(stId, stName, docType, notes) =>
              store.createDocumentRequest(stId, stName, docType, notes)
            }
            onOpenContract={(ct) => setActiveContract(ct)}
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
            documentRequests={store.documentRequests}
            notificationLogs={store.notificationLogs}
            contractTemplates={store.contractTemplates}
            representatives={store.schoolRepresentatives}
            onAddStudent={(s) => store.addStudent(s)}
            onUpdateStudent={(id, s) => store.updateStudent(id, s)}
            onDeleteStudent={(id) => store.deleteStudent(id)}
            onAddClass={(c) => store.addClass(c)}
            onUpdateClass={(id, updates) => store.updateClass(id, updates)}
            onDeleteClass={(id) => store.deleteClass(id)}
            onConvertPreEnrollment={(preId, classId) =>
              store.convertPreEnrollmentToStudent(preId, classId)
            }
            onUpdatePreStatus={(id, s) => store.updatePreEnrollmentStatus(id, s)}
            onAddCourse={(c) => store.addCourse(c)}
            onUpdateCourse={(id, updates) => store.updateCourse(id, updates)}
            onDeleteCourse={(id) => store.deleteCourse(id)}
            onAddRoom={(r) => store.addRoom(r)}
            onUpdateRoom={(id, updates) => store.updateRoom(id, updates)}
            onDeleteRoom={(id) => store.deleteRoom(id)}
            onUpdateSchoolInfo={(info) => store.updateSchoolInfo(info)}
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onGenerateDeclaration={(st) => setSelectedStudentForDeclaration(st)}
            onEditStudent={(st) => setSelectedStudentForEdit(st)}
            onNavigateToExternalForm={() => navigate('/estudante/matricula')}
            onUpdateDocStatus={(id, status, notes) =>
              store.updateDocumentRequestStatus(id, status, notes)
            }
            onRequestDoc={(studentId, studentName, docType, notes) =>
              store.createDocumentRequest(studentId, studentName, docType, notes)
            }
            onOpenWhatsApp={(rec, pho, eml, msg) =>
              setWhatsAppData({ recipient: rec, phone: pho, email: eml, message: msg })
            }
            onOpenStudentContract={(st) => {
              const existing = store.contracts.find((c) => c.studentId === st.id);
              if (existing) {
                setActiveContract(existing);
              } else {
                const newCt: Contract = {
                  id: 'ctr-' + Date.now(),
                  contractNumber: `CTR-2026-${Math.floor(1000 + Math.random() * 9000)}`,
                  studentId: st.id,
                  studentName: st.name,
                  studentCpf: st.cpf,
                  courseName: st.courseName,
                  className: st.className,
                  totalAmount: st.monthlyFee * 12,
                  installments: 12,
                  installmentValue: st.monthlyFee,
                  startDate: new Date().toISOString().split('T')[0],
                  endDate: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().split('T')[0],
                  status: 'Pendente',
                };
                store.saveContract(newCt);
                setActiveContract(newCt);
              }
            }}
            onOpenBillet={(b) => setActiveBillet(b)}
            onSaveContract={(c) => store.saveContract(c)}
            initialTab={secretariaInitialTab}
          />
        )}

        {currentRoute === '/comercial' && (
          <Comercial
            leads={store.leads}
            classes={store.classes}
            courses={store.courses}
            students={store.students}
            billets={store.billets}
            contracts={store.contracts}
            currentUser={store.currentUser}
            onAddLead={(l) => store.addLead(l)}
            onUpdateLead={(id, updates) => store.updateLead(id, updates)}
            onUpdateLeadStage={(id, stage) => store.updateLeadStage(id, stage)}
            onAddLeadInteraction={(leadId, it) => store.addLeadInteraction(leadId, it)}
            onConvertLeadToStudent={(leadId, classId) =>
              store.convertLeadToStudent(leadId, classId)
            }
            onOpenWhatsApp={(rec, pho, eml, msg) =>
              setWhatsAppData({ recipient: rec, phone: pho, email: eml, message: msg })
            }
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onOpenBillet={(b) => setActiveBillet(b)}
          />
        )}

        {currentRoute === '/marketing' && (
          <Marketing
            campaigns={store.campaigns}
            courses={store.courses}
            leads={store.leads}
            onAddCampaign={(c) => store.addCampaign(c)}
            onUpdateCampaign={(id, u) => store.updateCampaign(id, u)}
            onSendBulkBroadcast={(channel, targetGroup, msg) => {
              store.sendAutomatedNotification(channel, targetGroup, msg);
            }}
            onNavigateToExternalPortal={() => navigate('/estudante/matricula')}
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
            occurrences={store.occurrences}
            currentUser={store.currentUser}
            subjects={store.subjects}
            assignments={store.assignments}
            submissions={store.submissions}
            onSaveAttendance={(record) => store.saveAttendance(record)}
            onSaveGrade={(g) => store.saveGrade(g)}
            onAddLessonLog={(l) => store.addLessonLog(l)}
            onAddOccurrence={(occ) => store.addOccurrence(occ)}
            onDeleteOccurrence={(id) => store.deleteOccurrence(id)}
            onOpenStudentDetails={(st) => setSelectedStudentForDetails(st)}
            onAddSubject={(s) => store.addSubject(s)}
            onDeleteSubject={(id) => store.deleteSubject(id)}
            onAddAssignment={(a) => store.addAssignment(a)}
            onDeleteAssignment={(id) => store.deleteAssignment(id)}
            onGradeSubmission={(id, score, fb, evalBy) => store.gradeSubmission(id, score, fb, evalBy)}
            onUpdateStudent={(id, updates) => store.updateStudent(id, updates)}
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

        {currentRoute === '/financeiro' && (
          <FinanceiroPage onBackToDashboard={() => navigate('/adm')} />
        )}

        {currentRoute === '/configuracoes' && (
          <Configuracoes onNavigate={navigate} />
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
        <ContractViewModal
          contract={activeContract}
          schoolInfo={store.schoolInfo}
          representatives={store.schoolRepresentatives || []}
          onClose={() => setActiveContract(null)}
          onSignClient={(id, sig, name) => {
            store.signContractClient(id, sig, name);
            setActiveContract((prev) =>
              prev && prev.id === id
                ? {
                    ...prev,
                    signatureDataUrl: sig,
                    signedByName: name,
                    signedAt: new Date().toISOString(),
                    status: prev.schoolSignatureDataUrl ? 'Assinado' : 'Pendente',
                  }
                : prev
            );
          }}
          onSignSchool={(id, sig, name) => {
            store.signContractSchool(id, sig, name);
            setActiveContract((prev) =>
              prev && prev.id === id
                ? {
                    ...prev,
                    schoolSignatureDataUrl: sig,
                    schoolSignedByName: name,
                    schoolSignedAt: new Date().toISOString(),
                    status: prev.signatureDataUrl ? 'Assinado' : 'Pendente',
                  }
                : prev
            );
          }}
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

      {whatsAppData && (
        <WhatsAppNotificationModal
          defaultRecipient={whatsAppData.recipient}
          defaultPhone={whatsAppData.phone}
          defaultEmail={whatsAppData.email}
          presetMessage={whatsAppData.message}
          onClose={() => setWhatsAppData(null)}
          onSend={(channel, recipient, message) => {
            store.sendAutomatedNotification(channel, recipient, message);
          }}
        />
      )}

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
            <span className="text-slate-400">GUIE & Sistema Escolar Integrados</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
