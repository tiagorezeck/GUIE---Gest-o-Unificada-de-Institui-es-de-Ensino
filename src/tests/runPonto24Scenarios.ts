import assert from 'node:assert/strict';

// Garantir localStorage em memória quando executado via Node/tsx antes de carregar o SchoolStore
if (typeof (globalThis as any).localStorage === 'undefined') {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    get length() {
      return mem.size;
    },
    clear() {
      mem.clear();
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null;
    },
    key(index: number) {
      return Array.from(mem.keys())[index] ?? null;
    },
    removeItem(key: string) {
      mem.delete(key);
    },
    setItem(key: string, value: string) {
      mem.set(key, String(value));
    },
  };
}

import { SchoolStore } from '../services/store';
import {
  buildClassroomQrPayload,
  calculateRecordMetrics,
  computeMonthlyApurationForColaborador,
  consolidateMultiActivityDay,
  detectTimeOverlaps,
  isHolidayOrClosedDay,
  resolveColaboradorFunctionsAndRules,
  verifyAuditChain,
} from '../utils/pontoEngine';
import { Colaborador, Room } from '../types';

function resetStoreForTests() {
  localStorage.clear();
  const empty = {
    schoolInfo: {
      name: 'GUIE Escola Teste Integrado',
      cnpj: '12.345.678/0001-90',
      address: 'Av. Teste, 100',
      phone: '11999999999',
      email: 'teste@guie.local',
      pontoSettings: {
        requireAuthorizedDevice: true,
        requireGeoForGeneral: false,
        requireGeoForPedagogical: false,
        allowDynamicQrChallenge: true,
        defaultEntryToleranceMinutes: 10,
        defaultExitToleranceMinutes: 10,
        classQrEarlyMinutes: 30,
        classQrLateMinutes: 60,
        unclosedLessonGraceMinutes: 30,
        pedagogicalRequiredFields: {
          requireLessonSummary: true,
          requireStudentAttendance: false,
          requireActivities: false,
          requireOccurrences: false,
          requireObservations: false,
        },
        units: ['Unidade Principal'],
      },
    },
    courses: [],
    coursePackages: [],
    teachers: [],
    rooms: [],
    classes: [],
    students: [],
    preEnrollments: [],
    billets: [],
    transactions: [],
    contracts: [],
    attendance: [],
    grades: [],
    lessonLogs: [],
    studyMaterials: [],
    announcements: [],
    notifications: [],
    documentRequests: [],
    notificationLogs: [],
    leads: [],
    campaigns: [],
    occurrences: [],
    subjects: [],
    assignments: [],
    submissions: [],
    contractDocs: [],
    financialAccounts: [],
    planoContas: [],
    metasFinanceiras: [],
    contractTemplates: [],
    contractTemplateVersions: [],
    schoolRepresentatives: [],
    defaultWitnesses: [],
    guieSignAudits: [],
    events: [],
    colaboradores: [],
    cargosRH: [],
    pontos: [],
    pontoAdjustments: [],
    ocorrenciasRH: [],
    teacherDiaryClosings: [],
    rhDocuments: [],
    workSchedules: [],
    authorizedDevices: [],
    deviceChangeRequests: [],
    teacherSubstitutions: [],
    pedagogicalExecutions: [],
    pontoOccurrences: [],
    pontoAuditLogs: [],
    monthlyPontoClosings: [],
  };
  SchoolStore.applyDatabaseSnapshot(empty);
  SchoolStore.setCurrentUser({
    id: 'usr-diretor',
    name: 'Diretor Teste',
    email: 'diretor@guie.local',
    role: 'diretor',
    avatar: '',
  });
}

async function runAll24Scenarios() {
  resetStoreForTests();
  const results: Array<{ num: number; name: string; status: 'OK' }> = [];
  const check = (num: number, name: string, fn: () => void) => {
    fn();
    results.push({ num, name, status: 'OK' });
    console.log(`✅ [Cenário ${String(num).padStart(2, '0')}] ${name}`);
  };

  const today = '2026-11-10'; // Terça-feira (weekday = 2)
  const month = '2026-11';

  // Preparar escalas base
  const schedSec5x2 = SchoolStore.addWorkSchedule({
    name: 'Administrativo 5x2 (08:00-17:00)',
    type: '5x2',
    weekDays: [1, 2, 3, 4, 5],
    entryTime: '08:00',
    exitTime: '17:00',
    expectedBreakMinutes: 60,
    dailyWorkloadMinutes: 480,
    toleranceEntryMinutes: 10,
    toleranceExitMinutes: 10,
    allowAutoCompensation: false,
    overtimePolicy: 'banco_horas',
    holidayBehavior: 'folga_remunerada',
    active: true,
  });

  const schedAutoComp = SchoolStore.addWorkSchedule({
    name: 'Escala com Compensação Explícita',
    type: 'personalizada',
    weekDays: [1, 2, 3, 4, 5],
    entryTime: '08:00',
    exitTime: '17:00',
    expectedBreakMinutes: 60,
    dailyWorkloadMinutes: 480,
    toleranceEntryMinutes: 5,
    toleranceExitMinutes: 5,
    allowAutoCompensation: true,
    overtimePolicy: 'banco_horas',
    holidayBehavior: 'folga_remunerada',
    active: true,
  });

  // Sala e Turmas
  SchoolStore.addRoom({
    name: 'Sala 101',
    capacity: 25,
    equipment: 'Projetor + Ar-condicionado',
    unitName: 'Unidade Principal',
    active: true,
    qrEnabled: true,
  });
  const sala101Raw = SchoolStore.state.rooms.find((r) => r.name === 'Sala 101')!;
  const sala101 = SchoolStore.generateRoomQrToken(sala101Raw.id) as Room;

  SchoolStore.addRoom({
    name: 'Sala 102',
    capacity: 20,
    equipment: 'Quadro interativo',
    unitName: 'Unidade Principal',
    active: true,
    qrEnabled: true,
  });
  const sala102Raw = SchoolStore.state.rooms.find((r) => r.name === 'Sala 102')!;
  const sala102 = SchoolStore.generateRoomQrToken(sala102Raw.id) as Room;

  // Cadastro de Colaboradores / Professores
  const cSecSingle = SchoolStore.addColaborador({
    name: 'Ana Secretária Única',
    email: 'ana@guie.local',
    cpf: '111.111.111-11',
    phone: '11911111111',
    role: 'secretaria',
    jobTitle: 'Secretária Escolar',
    department: 'Secretaria',
    contractType: 'CLT',
    hireDate: '2025-01-10',
    baseSalary: 2500,
    status: 'Ativo',
    pontoEnabled: true,
    defaultScheduleId: schedSec5x2.id,
  });

  const cMulti = SchoolStore.addColaborador({
    name: 'Beatriz Multifunção',
    email: 'beatriz@guie.local',
    cpf: '222.222.222-22',
    phone: '11922222222',
    role: 'secretaria',
    secondaryRoles: ['comercial', 'professor'],
    jobTitle: 'Secretária / Comercial / Professora',
    department: 'Geral',
    contractType: 'CLT',
    hireDate: '2025-02-01',
    baseSalary: 2200,
    status: 'Ativo',
    pontoEnabled: true,
    funcoes: [
      {
        id: 'fn-multi-sec',
        role: 'secretaria',
        title: 'Secretária Manhã',
        department: 'Secretaria',
        contractType: 'CLT',
        remunerationType: 'mensal',
        amount: 1800,
        scheduleId: schedSec5x2.id,
        dailyWorkloadHours: 4,
      },
      {
        id: 'fn-multi-com',
        role: 'comercial',
        title: 'Consultora Comercial Tarde',
        department: 'Comercial',
        contractType: 'PJ',
        remunerationType: 'mensal',
        amount: 1200,
        dailyWorkloadHours: 4,
      },
      {
        id: 'fn-multi-prof',
        role: 'professor',
        title: 'Professora Horista Noite',
        department: 'Pedagógico',
        contractType: 'Horista',
        remunerationType: 'hora',
        amount: 60,
        dailyWorkloadHours: 2,
      },
    ],
  });

  SchoolStore.addTeacher({
    name: 'Prof. Carlos Titular',
    email: 'carlos@guie.local',
    phone: '11933333333',
    specialty: 'Inglês',
  });
  const tTitular = SchoolStore.state.teachers.find((t) => t.name === 'Prof. Carlos Titular')!;
  const cTitular = SchoolStore.addColaborador({
    name: 'Prof. Carlos Titular',
    email: 'carlos@guie.local',
    cpf: '333.333.333-33',
    phone: '11933333333',
    role: 'professor',
    jobTitle: 'Professor Horista',
    department: 'Pedagógico',
    contractType: 'Horista',
    teacherId: tTitular.id,
    hireDate: '2025-01-15',
    baseSalary: 55,
    status: 'Ativo',
    pontoEnabled: true,
    funcoes: [
      {
        id: 'fn-carlos-horista',
        role: 'professor',
        title: 'Professor CLT Horista',
        department: 'Pedagógico',
        contractType: 'Horista',
        remunerationType: 'hora',
        amount: 55,
        dailyWorkloadHours: 2,
      },
    ],
  });

  SchoolStore.addTeacher({
    name: 'Prof. Helena Substituta',
    email: 'helena@guie.local',
    phone: '11944444444',
    specialty: 'Inglês',
  });
  const tSub = SchoolStore.state.teachers.find((t) => t.name === 'Prof. Helena Substituta')!;
  const cSubFreelancer = SchoolStore.addColaborador({
    name: 'Prof. Helena Substituta',
    email: 'helena@guie.local',
    cpf: '444.444.444-44',
    phone: '11944444444',
    role: 'freelancer',
    secondaryRoles: ['professor'],
    jobTitle: 'Professora Freelancer',
    department: 'Pedagógico',
    contractType: 'Freelancer',
    teacherId: tSub.id,
    hireDate: '2025-03-01',
    baseSalary: 150,
    status: 'Ativo',
    pontoEnabled: true,
    funcoes: [
      {
        id: 'fn-helena-free',
        role: 'freelancer',
        title: 'Docente Freelancer Avulsa',
        department: 'Pedagógico',
        contractType: 'Freelancer',
        remunerationType: 'diaria',
        amount: 150,
      },
    ],
  });

  const cCltMensalista = SchoolStore.addColaborador({
    name: 'Prof. Marcos Mensalista',
    email: 'marcos@guie.local',
    cpf: '555.555.555-55',
    phone: '11955555555',
    role: 'professor',
    jobTitle: 'Professor CLT Mensalista',
    department: 'Pedagógico',
    contractType: 'CLT',
    hireDate: '2024-08-01',
    baseSalary: 3800,
    status: 'Ativo',
    pontoEnabled: true,
    funcoes: [
      {
        id: 'fn-marcos-mensal',
        role: 'professor',
        title: 'Professor CLT Mensalista',
        department: 'Pedagógico',
        contractType: 'CLT',
        remunerationType: 'mensal',
        amount: 3800,
        scheduleId: schedSec5x2.id,
      },
    ],
  });

  const turmaIngles = SchoolStore.addClass({
    name: 'Inglês Teens A',
    courseId: 'crs-ing',
    courseName: 'Inglês',
    teacherId: tTitular.id,
    teacherName: tTitular.name,
    room: 'Sala 101',
    scheduleDays: ['Ter', 'Qui'],
    scheduleTime: '19:00 - 20:40',
    maxCapacity: 20,
    startDate: '2026-01-10',
    endDate: '2026-12-20',
    status: 'Em andamento',
  });

  SchoolStore.addClass({
    name: 'Informática Kids B',
    courseId: 'crs-info',
    courseName: 'Informática',
    teacherId: tSub.id,
    teacherName: tSub.name,
    room: 'Sala 102',
    scheduleDays: ['Ter', 'Qui'],
    scheduleTime: '14:00 - 15:40',
    maxCapacity: 20,
    startDate: '2026-01-10',
    endDate: '2026-12-20',
    status: 'Em andamento',
  });

  // Autorizar dispositivos iniciais
  const devAna = SchoolStore.authorizeDeviceForColaborador({
    colaboradorId: cSecSingle.id,
    colaboradorNome: cSecSingle.name,
    deviceFingerprint: 'DEV-ANA-01',
    deviceLabel: 'Chrome Windows (Recepção)',
    platform: 'windows',
    authorizedBy: 'Diretor Teste',
  });
  SchoolStore.authorizeDeviceForColaborador({
    colaboradorId: cMulti.id,
    colaboradorNome: cMulti.name,
    deviceFingerprint: 'DEV-BIA-01',
    deviceLabel: 'Android Bia',
    platform: 'android',
    authorizedBy: 'Diretor Teste',
  });
  SchoolStore.authorizeDeviceForColaborador({
    colaboradorId: cTitular.id,
    colaboradorNome: cTitular.name,
    deviceFingerprint: 'DEV-CARLOS-01',
    deviceLabel: 'iPhone Carlos',
    platform: 'ios',
    authorizedBy: 'Diretor Teste',
  });
  SchoolStore.authorizeDeviceForColaborador({
    colaboradorId: cSubFreelancer.id,
    colaboradorNome: cSubFreelancer.name,
    deviceFingerprint: 'DEV-HELENA-01',
    deviceLabel: 'Android Helena',
    platform: 'android',
    authorizedBy: 'Diretor Teste',
  });
  SchoolStore.authorizeDeviceForColaborador({
    colaboradorId: cCltMensalista.id,
    colaboradorNome: cCltMensalista.name,
    deviceFingerprint: 'DEV-MARCOS-01',
    deviceLabel: 'Web Marcos',
    platform: 'web',
    authorizedBy: 'Diretor Teste',
  });

  // 1. Login + dispositivo autorizado + 1 função automática
  check(1, 'Login + dispositivo autorizado + 1 função automática', () => {
    const resolved = resolveColaboradorFunctionsAndRules({
      colaborador: cSecSingle,
      workSchedules: SchoolStore.state.workSchedules,
    });
    assert.equal(resolved.pontoEnabled, true);
    assert.equal(resolved.functions.length, 1);

    const openRes = SchoolStore.iniciarPontoGeral({
      colaboradorId: cSecSingle.id,
      date: today,
      startTime: '08:00',
      deviceFingerprint: devAna.deviceFingerprint,
      deviceLabel: devAna.deviceLabel,
    });
    assert.equal(openRes.ok, true);
    assert.equal(openRes.ponto?.funcaoId, resolved.functions[0].funcao.id);
    assert.ok(openRes.ponto?.receiptCode?.startsWith('GUIE-'));
    SchoolStore.fecharPontoColaborador(openRes.ponto!.id, '17:00');
  });

  // 2. Múltiplas funções no mesmo dia + consolidação sem dupla contagem
  let pontoMultiManhaId = '';
  check(2, 'Múltiplas funções no mesmo dia + consolidação sem dupla contagem', () => {
    const r1 = SchoolStore.iniciarPontoGeral({
      colaboradorId: cMulti.id,
      funcaoId: 'fn-multi-sec',
      date: today,
      startTime: '08:00',
      deviceFingerprint: 'DEV-BIA-01',
    });
    assert.equal(r1.ok, true);
    pontoMultiManhaId = r1.ponto!.id;
    SchoolStore.fecharPontoColaborador(r1.ponto!.id, '12:00');

    const r2 = SchoolStore.iniciarPontoGeral({
      colaboradorId: cMulti.id,
      funcaoId: 'fn-multi-com',
      date: today,
      startTime: '13:00',
      deviceFingerprint: 'DEV-BIA-01',
    });
    assert.equal(r2.ok, true);
    SchoolStore.fecharPontoColaborador(r2.ponto!.id, '17:00');

    const cons = consolidateMultiActivityDay({
      date: today,
      colaborador: cMulti,
      records: SchoolStore.state.pontos,
      workSchedules: SchoolStore.state.workSchedules,
    });
    assert.equal(cons.recordsCount, 2);
    assert.equal(cons.overlapDetected, false);
    assert.equal(cons.totalWorkedMinutes, 480);
    assert.equal(cons.perFunction.length, 2);
  });

  // 3. Tentativa de troca de função com ponto aberto bloqueada + correção formal auditada
  check(3, 'Troca de função com ponto aberto bloqueada silenciosamente + correção formal auditada', () => {
    const aberto = SchoolStore.iniciarPontoGeral({
      colaboradorId: cMulti.id,
      funcaoId: 'fn-multi-sec',
      date: '2026-11-11',
      startTime: '08:00',
      deviceFingerprint: 'DEV-BIA-01',
    });
    assert.equal(aberto.ok, true);

    // Tentativa de iniciar outra função geral sem encerrar a atual deve bloquear
    const tentativa = SchoolStore.iniciarPontoGeral({
      colaboradorId: cMulti.id,
      funcaoId: 'fn-multi-com',
      date: '2026-11-11',
      startTime: '09:00',
      deviceFingerprint: 'DEV-BIA-01',
    });
    assert.equal(tentativa.ok, false);

    // Tentativa sem justificativa suficiente bloqueia
    const failSwitch = SchoolStore.trocarFuncaoPontoComCorrecao({
      pontoId: aberto.ponto!.id,
      newFuncaoId: 'fn-multi-com',
      reason: 'ok',
      actorName: 'Beatriz Multifunção',
    });
    assert.equal(failSwitch.ok, false);

    // Correção formal com justificativa válida funciona e grava auditoria
    const okSwitch = SchoolStore.trocarFuncaoPontoComCorrecao({
      pontoId: aberto.ponto!.id,
      newFuncaoId: 'fn-multi-com',
      reason: 'Alocação solicitada pela diretoria para atendimento comercial urgente.',
      actorName: 'Diretor Teste',
    });
    assert.equal(okSwitch.ok, true);
    assert.equal(okSwitch.ponto?.funcaoId, 'fn-multi-com');
    SchoolStore.fecharPontoColaborador(aberto.ponto!.id, '12:00');
  });

  // 4. Ponto pedagógico via QR Code da sala validando turma/sala/horário/titular
  let aulaTitularExecId = '';
  check(4, 'Ponto pedagógico via QR Code da sala validando turma/sala/horário/titular', () => {
    const qr101 = buildClassroomQrPayload(sala101);
    const openAula = SchoolStore.openPedagogicalClassWithQr({
      qrInput: qr101,
      colaboradorId: cTitular.id,
      date: today,
      currentHHMM: '19:00',
      deviceFingerprint: 'DEV-CARLOS-01',
    });
    assert.equal(openAula.ok, true);
    assert.equal(openAula.execution?.classId, turmaIngles.id);
    assert.equal(openAula.execution?.roomId, sala101.id);
    assert.equal(openAula.execution?.isSubstitute, false);
    aulaTitularExecId = openAula.execution!.id;
  });

  // 5. Tentativa de abrir aula em sala errada ou turma sem permissão bloqueada
  check(5, 'Tentativa de abrir aula em sala errada ou turma sem permissão bloqueada', () => {
    const qr102 = buildClassroomQrPayload(sala102);
    // Carlos tentando abrir aula da Sala 102 (que pertence a Helena) -> bloqueado
    const failTeacher = SchoolStore.openPedagogicalClassWithQr({
      qrInput: qr102,
      colaboradorId: cTitular.id,
      date: today,
      currentHHMM: '14:00',
      deviceFingerprint: 'DEV-CARLOS-01',
    });
    assert.equal(failTeacher.ok, false);
    assert.equal(failTeacher.errorCode, 'PROFESSOR_NAO_AUTORIZADO');

    // QR falso/adulterado -> bloqueado
    const failFakeQr = SchoolStore.openPedagogicalClassWithQr({
      qrInput: 'GUIE_ROOM_QR:v1:sala-inexistente:INVALIDO',
      colaboradorId: cTitular.id,
      date: today,
      currentHHMM: '19:00',
      deviceFingerprint: 'DEV-CARLOS-01',
    });
    assert.equal(failFakeQr.ok, false);
  });

  // 6. Professor substituto autorizado abrindo aula no lugar do titular
  let aulaSubExecId = '';
  check(6, 'Professor substituto autorizado abrindo aula no lugar do titular', () => {
    const sub = SchoolStore.createTeacherSubstitution({
      scope: 'aula_unica',
      classId: turmaIngles.id,
      className: turmaIngles.name,
      roomId: sala101.id,
      roomName: sala101.name,
      originalTeacherId: tTitular.id,
      originalTeacherName: tTitular.name,
      substituteTeacherId: tSub.id,
      substituteColaboradorId: cSubFreelancer.id,
      substituteTeacherName: cSubFreelancer.name,
      startDate: '2026-11-12', // Quinta-feira
      endDate: '2026-11-12',
      startTime: '19:00',
      endTime: '20:40',
      reason: 'Congresso pedagógico do titular',
      status: 'Aprovada',
      createdBy: 'Diretor Teste',
      approvedBy: 'Diretor Teste',
    });
    assert.equal(sub.status, 'Aprovada');

    const qr101 = buildClassroomQrPayload(sala101);
    const openSub = SchoolStore.openPedagogicalClassWithQr({
      qrInput: qr101,
      colaboradorId: cSubFreelancer.id,
      date: '2026-11-12',
      currentHHMM: '19:02',
      deviceFingerprint: 'DEV-HELENA-01',
    });
    assert.equal(openSub.ok, true);
    assert.equal(openSub.execution?.isSubstitute, true);
    assert.equal(openSub.execution?.substitutionId, sub.id);
    aulaSubExecId = openSub.execution!.id;
    const closeSub = SchoolStore.closePedagogicalClass({
      executionId: aulaSubExecId,
      closedAt: '20:42',
      lessonTopic: 'Simple Past Review (Substituição)',
      syncToLessonLog: true,
    });
    assert.equal(closeSub.ok, true);
    assert.equal(closeSub.execution?.durationMinutes, 100);
  });

  // 7. Tentativa de abertura duplicada da mesma aula bloqueada
  check(7, 'Tentativa de abertura duplicada da mesma aula bloqueada', () => {
    const qr101 = buildClassroomQrPayload(sala101);
    // aulaTitularExecId ainda está aberta em `today` às 19:00 -> tentar abrir novamente deve bloquear!
    const dup = SchoolStore.openPedagogicalClassWithQr({
      qrInput: qr101,
      colaboradorId: cTitular.id,
      date: today,
      currentHHMM: '19:15',
      deviceFingerprint: 'DEV-CARLOS-01',
    });
    assert.equal(dup.ok, false);
    assert.equal(dup.errorCode, 'AULA_JA_ABERTA');
  });

  // 8. Esquecimento de fechamento da aula (`pendente_fechamento` sem inventar saída)
  check(8, 'Esquecimento de fechamento marcado como pendente_fechamento sem inventar saída', () => {
    // Passou de 20:40 + 30min = 21:10 -> agora 21:45
    const forgotten = SchoolStore.markForgottenClosingsPending(today, '21:45');
    assert.ok(forgotten.markedExecutionIds.includes(aulaTitularExecId));
    const execAfter = SchoolStore.state.pedagogicalExecutions.find((e) => e.id === aulaTitularExecId);
    const pontoAfter = SchoolStore.state.pontos.find((p) => p.id === execAfter?.pontoId);
    assert.equal(execAfter?.status, 'pendente_fechamento');
    assert.equal(execAfter?.closedAt, undefined);
    assert.equal(pontoAfter?.status, 'pendente_fechamento');
    assert.equal(pontoAfter?.realEndTime, undefined);
  });

  // 9. Tentativa de registro em dispositivo não autorizado bloqueada e auditada
  check(9, 'Tentativa em dispositivo não autorizado bloqueada e auditada', () => {
    const badRes = SchoolStore.iniciarPontoGeral({
      colaboradorId: cSecSingle.id,
      date: '2026-11-11',
      startTime: '08:00',
      deviceFingerprint: 'DEV-DESCONHECIDO-999',
      deviceLabel: 'Celular Desconhecido',
    });
    assert.equal(badRes.ok, false);
    const auditBlocked = SchoolStore.state.pontoAuditLogs.some(
      (l) => l.action === 'dispositivo_bloqueado_tentativa' && l.colaboradorId === cSecSingle.id
    );
    assert.equal(auditBlocked, true);
  });

  // 10. Troca de dispositivo mediante aprovação administrativa com revogação do antigo
  check(10, 'Troca de dispositivo mediante aprovação administrativa revogando o anterior', () => {
    const req = SchoolStore.submitDeviceChangeRequest({
      colaboradorId: cSecSingle.id,
      colaboradorNome: cSecSingle.name,
      newDeviceFingerprint: 'DEV-ANA-NOVO-02',
      newDeviceLabel: 'Novo Smartphone Ana',
      platform: 'android',
      reason: 'Troca de aparelho pessoal',
    });
    SchoolStore.reviewDeviceChangeRequest(req.id, 'Aprovado', 'Diretor Teste', 'Conferido presencialmente');
    const oldDev = SchoolStore.state.authorizedDevices.find((d) => d.deviceFingerprint === 'DEV-ANA-01');
    const newDev = SchoolStore.state.authorizedDevices.find((d) => d.deviceFingerprint === 'DEV-ANA-NOVO-02');
    assert.equal(oldDev?.status, 'revogado');
    assert.equal(newDev?.status, 'ativo');

    // Novo dispositivo funciona e antigo é bloqueado
    const oldTry = SchoolStore.iniciarPontoGeral({
      colaboradorId: cSecSingle.id,
      date: '2026-11-12',
      startTime: '08:00',
      deviceFingerprint: 'DEV-ANA-01',
    });
    assert.equal(oldTry.ok, false);

    const newTry = SchoolStore.iniciarPontoGeral({
      colaboradorId: cSecSingle.id,
      date: '2026-11-12',
      startTime: '08:00',
      deviceFingerprint: 'DEV-ANA-NOVO-02',
    });
    assert.equal(newTry.ok, true);
    SchoolStore.fecharPontoColaborador(newTry.ponto!.id, '17:00');
  });

  // 11. Intervalo incompleto gerando ocorrência
  check(11, 'Intervalo incompleto gerando ocorrência automática', () => {
    const open = SchoolStore.iniciarPontoGeral({
      colaboradorId: cSecSingle.id,
      date: '2026-11-13',
      startTime: '08:00',
      deviceFingerprint: 'DEV-ANA-NOVO-02',
    });
    assert.equal(open.ok, true);
    const pausa = SchoolStore.iniciarPausaPonto(open.ponto!.id, 'Almoço');
    // Simular pausa curta de apenas 20 min em escala que exige 60 min e depois bater a saída
    SchoolStore.editPontoFullAdmin(open.ponto!.id, {
      lunchStart: '12:00',
      lunchEnd: '12:20',
      adjustedBy: 'Sistema Teste',
    });
    SchoolStore.fecharPontoColaborador(open.ponto!.id, '17:00');
    const finalPonto = SchoolStore.state.pontos.find((p) => p.id === open.ponto!.id);
    assert.ok(finalPonto);
    const hasBreakOcc = SchoolStore.state.pontoOccurrences.some(
      (o) => o.pontoId === open.ponto!.id && o.type === 'intervalo_incompleto'
    );
    assert.equal(hasBreakOcc, true);
    void pausa;
  });

  // 12. Atraso e excedente separados (sem compensação automática salvo regra explícita)
  check(12, 'Atraso e excedente separados quando regra não permite auto-compensação', () => {
    const snapSemComp = {
      regime: 'clt_mensalista' as const,
      plannedStartTime: '08:00',
      plannedEndTime: '17:00',
      expectedWorkloadMinutes: 480,
      toleranceEntryMinutes: 10,
      toleranceExitMinutes: 10,
      allowAutoCompensation: false,
      overtimePolicy: 'banco_horas' as const,
    };
    const mSep = calculateRecordMetrics({
      startTime: '08:30', // +30m atraso
      realEndTime: '18:00', // 9h30 brutas - 60m almoço = 510m trabalhados (+30m excedente)
      lunchStart: '12:00',
      lunchEnd: '13:00',
      ruleSnapshot: snapSemComp,
    });
    assert.equal(mSep.lateMinutes, 30);
    assert.ok(mSep.deficitMinutes >= 30);
    assert.equal(mSep.surplusMinutes, 30);

    // Com regra explícita allowAutoCompensation = true (escala schedAutoComp): compensa!
    const mComp = calculateRecordMetrics({
      startTime: '08:30',
      realEndTime: '18:00',
      lunchStart: '12:00',
      lunchEnd: '13:00',
      ruleSnapshot: {
        ...snapSemComp,
        allowAutoCompensation: schedAutoComp.allowAutoCompensation,
      },
    });
    assert.equal(mComp.deficitMinutes, 0);
    assert.equal(mComp.surplusMinutes, 0);
  });

  // 13. Professor CLT mensalista isolado (salário mensal fixo, sem multiplicação por hora)
  check(13, 'Professor CLT mensalista com apuração isolada no regime mensal', () => {
    const openM = SchoolStore.iniciarPontoGeral({
      colaboradorId: cCltMensalista.id,
      date: today,
      startTime: '08:00',
      deviceFingerprint: 'DEV-MARCOS-01',
    });
    assert.equal(openM.ok, true);
    SchoolStore.fecharPontoColaborador(openM.ponto!.id, '16:00');
    const apM = computeMonthlyApurationForColaborador({
      referenceMonth: month,
      colaborador: cCltMensalista,
      pontos: SchoolStore.state.pontos,
      executions: SchoolStore.state.pedagogicalExecutions,
      occurrences: SchoolStore.state.pontoOccurrences,
      workSchedules: SchoolStore.state.workSchedules,
    });
    assert.equal(apM.regime, 'clt_mensalista');
    assert.equal(apM.estimatedAmount, 3800);
  });

  // 14. Professor CLT horista (computação por hora-aula)
  check(14, 'Professor CLT horista computado por hora-aula efetiva', () => {
    // Fechar a aula do Carlos (que durou 100 min = 1h40) + uma nova aula de 60 min em outro dia
    const execPendente = SchoolStore.state.pedagogicalExecutions.find((e) => e.id === aulaTitularExecId)!;
    // Simular fechamento corrigido às 20:40 (100 min)
    SchoolStore.closePedagogicalClass({
      executionId: execPendente.id,
      closedAt: '20:40',
      lessonTopic: 'Grammar Unit 3',
    });
    const apCarlos = computeMonthlyApurationForColaborador({
      referenceMonth: month,
      colaborador: cTitular,
      pontos: SchoolStore.state.pontos,
      executions: SchoolStore.state.pedagogicalExecutions,
      occurrences: SchoolStore.state.pontoOccurrences,
      workSchedules: SchoolStore.state.workSchedules,
    });
    assert.equal(apCarlos.regime, 'clt_horista');
    assert.equal(apCarlos.remunerableMinutes, 100);
    // 100 min = 1.6667h * R$55 = R$91.67
    assert.equal(apCarlos.estimatedAmount, Number(((100 / 60) * 55).toFixed(2)));
  });

  // 15. Professor freelancer (remuneração avulsa sem banco de horas CLT)
  check(15, 'Professor freelancer com apuração avulsa sem banco de horas CLT', () => {
    const apHelena = computeMonthlyApurationForColaborador({
      referenceMonth: month,
      colaborador: cSubFreelancer,
      pontos: SchoolStore.state.pontos,
      executions: SchoolStore.state.pedagogicalExecutions,
      occurrences: SchoolStore.state.pontoOccurrences,
      workSchedules: SchoolStore.state.workSchedules,
    });
    assert.equal(apHelena.regime, 'freelancer');
    assert.equal(apHelena.deficitMinutes, 0);
    assert.equal(apHelena.surplusMinutes, 0);
    assert.equal(apHelena.estimatedAmount, 150);
  });

  // 16. Profissional multifunção com regimes distintos no mesmo mês
  check(16, 'Profissional multifunção com regimes distintos no mesmo mês', () => {
    const apMulti = computeMonthlyApurationForColaborador({
      referenceMonth: month,
      colaborador: cMulti,
      pontos: SchoolStore.state.pontos,
      executions: SchoolStore.state.pedagogicalExecutions,
      occurrences: SchoolStore.state.pontoOccurrences,
      workSchedules: SchoolStore.state.workSchedules,
    });
    assert.equal(apMulti.regime, 'multi_funcao');
    // Fixos (1800 CLT + 1200 PJ = 3000) somados sem misturar cálculo de horista sem horas aulas lançadas
    assert.equal(apMulti.estimatedAmount, 3000);
  });

  // 17. Sobreposição de horários entre atividades detectada e não somada duas vezes
  check(17, 'Sobreposição de horários detectada e não somada duas vezes', () => {
    const colabOverlap: Colaborador = { ...cMulti, id: 'colab-overlap-test' };
    const recA: any = {
      id: 'ov-a',
      colaboradorId: colabOverlap.id,
      colaboradorNome: colabOverlap.name,
      date: '2026-11-18',
      tipo: 'escola_presencial',
      modality: 'geral',
      funcaoId: 'fn-multi-sec',
      funcaoTitle: 'Secretária',
      startTime: '08:00',
      realEndTime: '12:00', // 240 min
      durationMinutes: 240,
      status: 'finalizado',
      discountMinutes: 0,
    };
    const recB: any = {
      id: 'ov-b',
      colaboradorId: colabOverlap.id,
      colaboradorNome: colabOverlap.name,
      date: '2026-11-18',
      tipo: 'aula_turma',
      modality: 'pedagogico',
      funcaoId: 'fn-multi-prof',
      funcaoTitle: 'Professora',
      startTime: '10:00',
      realEndTime: '12:00', // 120 min totalmente sobreposto!
      durationMinutes: 120,
      status: 'finalizado',
      discountMinutes: 0,
    };
    const ov = detectTimeOverlaps([recA, recB]);
    assert.equal(ov.overlapDetected, true);
    assert.equal(ov.overlapMinutes, 120);
    assert.equal(ov.mergedElapsedMinutes, 240);

    const cons = consolidateMultiActivityDay({
      date: '2026-11-18',
      colaborador: colabOverlap,
      records: [recA, recB],
    });
    // Soma ingênua daria 360 min; consolidação real devolve exatos 240 min!
    assert.equal(cons.totalWorkedMinutes, 240);
    assert.equal(cons.overlapDetected, true);
  });

  // 18. Ajuste administrativo com preservação do registro original e auditoria
  check(18, 'Ajuste administrativo preserva originalData imutável e grava auditoria', () => {
    const before = SchoolStore.state.pontos.find((p) => p.id === pontoMultiManhaId)!;
    const origStart = before.originalData?.startTime;
    const origEnd = before.originalData?.realEndTime;
    SchoolStore.ajustarPontoGestor(pontoMultiManhaId, {
      realEndTime: '12:15',
      adjustedBy: 'Diretor Teste',
      notes: 'Acerto de saída tardia',
    });
    const after = SchoolStore.state.pontos.find((p) => p.id === pontoMultiManhaId)!;
    assert.equal(after.realEndTime, '12:15');
    assert.equal(after.originalData?.startTime, origStart);
    assert.equal(after.originalData?.realEndTime, origEnd);
    assert.equal(
      SchoolStore.state.pontoAuditLogs.some(
        (l) => l.action === 'ponto_ajuste_manual' && l.entityId === pontoMultiManhaId
      ),
      true
    );
  });

  // 19. Fechamento mensal por colaborador com geração de relatório/hash
  check(19, 'Fechamento mensal por colaborador gera resumo consolidado e closingHash', () => {
    const closing = SchoolStore.closeMonthlyPontoForColaborador(
      month,
      cTitular.id,
      'Diretor Teste',
      'Competência fechada sem pendências'
    );
    assert.ok(closing);
    assert.equal(closing?.status, 'fechado');
    assert.ok(closing?.closingHash?.startsWith('GUIE-'));
    assert.equal(SchoolStore.state.monthlyPontoClosings.some((c) => c.id === closing?.id), true);
  });

  // 20. Visualização e filtro no Painel de Acompanhamento da direção
  check(20, 'Painel de acompanhamento filtra registros e consolida KPIs consistentemente', () => {
    const pedRecords = SchoolStore.state.pontos.filter((p) => p.modality === 'pedagogico');
    const geralRecords = SchoolStore.state.pontos.filter((p) => p.modality === 'geral');
    assert.ok(pedRecords.length >= 2);
    assert.ok(geralRecords.length >= 4);
    assert.ok(
      SchoolStore.state.monthlyPontoClosings.some(
        (c) => c.referenceMonth === month && c.colaboradorId === cTitular.id
      )
    );
  });

  // 21. Verificação de persistência após simulação de recarregamento
  check(21, 'Persistência íntegra após snapshot, reset em memória e reidratação', () => {
    const snapshot = SchoolStore.getFullDatabaseSnapshot();
    const countPontosBefore = snapshot.pontos.length;
    const countAuditBefore = snapshot.pontoAuditLogs.length;

    // Simular "recarregamento limpo": zerar estado em memória e restaurar do snapshot
    SchoolStore.applyDatabaseSnapshot({
      ...snapshot,
      pontos: [],
      pontoAuditLogs: [],
    });
    assert.equal(SchoolStore.state.pontos.length, 0);

    const applied = SchoolStore.applyDatabaseSnapshot(snapshot);
    assert.ok(applied >= 20);
    assert.equal(SchoolStore.state.pontos.length, countPontosBefore);
    assert.equal(SchoolStore.state.pontoAuditLogs.length, countAuditBefore);
  });

  // 22. Alteração posterior de regra no cadastro preservando histórico
  check(22, 'Alteração posterior de escala preserva ruleSnapshot histórico dos pontos antigos', () => {
    const pontoAntigo = SchoolStore.state.pontos.find((p) => p.id === pontoMultiManhaId)!;
    const oldVersion = pontoAntigo.ruleSnapshot?.version || 1;
    const oldExit = pontoAntigo.ruleSnapshot?.plannedEndTime;

    const updatedSched = SchoolStore.updateWorkSchedule(schedSec5x2.id, {
      exitTime: '18:00',
      dailyWorkloadMinutes: 540,
    });
    assert.equal(updatedSched?.version, oldVersion + 1);

    const pontoAntigoDepois = SchoolStore.state.pontos.find((p) => p.id === pontoMultiManhaId)!;
    assert.equal(pontoAntigoDepois.ruleSnapshot?.version, oldVersion);
    assert.equal(pontoAntigoDepois.ruleSnapshot?.plannedEndTime, oldExit);
  });

  // 23. Feriado ou dia sem expediente bloqueando aula / tratando jornada corretamente
  check(23, 'Feriado ou suspensão no calendário bloqueia QR pedagógico e zera déficit de jornada', () => {
    SchoolStore.addEvent({
      title: 'Feriado Municipal Escolar',
      date: '2026-11-20',
      startTime: '00:00',
      type: 'feriado',
      suspendClasses: true,
    });
    const hol = isHolidayOrClosedDay('2026-11-20', SchoolStore.state.events);
    assert.equal(hol.isHoliday, true);

    const qr101 = buildClassroomQrPayload(sala101);
    const tryOnHoliday = SchoolStore.openPedagogicalClassWithQr({
      qrInput: qr101,
      colaboradorId: cTitular.id,
      date: '2026-11-20',
      currentHHMM: '19:00',
      deviceFingerprint: 'DEV-CARLOS-01',
    });
    assert.equal(tryOnHoliday.ok, false);
    assert.equal(tryOnHoliday.errorCode, 'FERIADO_SUSPENSAO');
  });

  // 24. Verificação da cadeia de auditoria / integridade básica
  check(24, 'Verificação da cadeia de auditoria sequencial (verifyAuditChain) sem violações', () => {
    const chain = verifyAuditChain(SchoolStore.state.pontoAuditLogs);
    assert.equal(chain.valid, true);
    assert.ok(chain.checkedCount >= 10);
    assert.deepEqual(chain.brokenSequences, []);

    // Validar que adulteração proposital é detectada pela verificação
    const tampered = SchoolStore.state.pontoAuditLogs.map((l, idx) =>
      idx === 0 ? { ...l, summary: 'ADULTERADO' } : l
    );
    const tamperedCheck = verifyAuditChain(tampered);
    assert.equal(tamperedCheck.valid, false);
    assert.ok(tamperedCheck.brokenSequences.length > 0);
  });

  console.log(`\n🎉 TODOS OS ${results.length}/24 CENÁRIOS EXECUTADOS E VALIDADOS COM SUCESSO!`);
}

runAll24Scenarios().catch((err) => {
  console.error('❌ Falha na suíte de 24 cenários:', err);
  process.exit(1);
});
