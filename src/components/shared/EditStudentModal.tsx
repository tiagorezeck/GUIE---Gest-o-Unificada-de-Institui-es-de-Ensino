import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Student, ClassItem, Course, Contract, SchoolInfo, Billet } from '../../types';
import {
  X,
  Save,
  Camera,
  Upload,
  QrCode,
  CheckCircle,
  Link as LinkIcon,
  Plus,
  Layers,
  BookOpen,
  User,
  MapPin,
  Users,
  CalendarClock,
  FileText,
  Search,
  Loader2,
  Edit3,
  Lock,
  GitBranch,
  RotateCcw,
  Calculator,
  Sparkles,
  AlertTriangle,
  Clock,
  Award,
} from 'lucide-react';
import { toast } from 'sonner';
import { StudentPhotoModal } from '../estudante/StudentPhotoModal';
import { ResolvedImage } from './ResolvedImage';
import { attachPatchTargetToQueuedMedia } from '../../services/offlineStorage';
import { formatShortScheduleDays, sortClassesByWeekday } from '../../utils/classSorting';
import {
  maskCEP,
  maskCPF,
  maskCpfOrCnpj,
  maskPhone,
  maskRG,
  maskUF,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../utils/masks';
import { fetchAddressByCep } from '../../utils/cep';
import {
  calculateInstallmentEndDate,
  calculateInstallmentScheduleDates,
  formatDateBRL,
  getCertificateReleaseStatus,
  getEnrollmentFeeStatusInfo,
} from '../../utils/contractEngine';

const WEEKDAYS_OPTIONS = [
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
  'Domingo',
];

interface Props {
  student: Student | null;
  classes: ClassItem[];
  courses?: Course[];
  contracts?: Contract[];
  billets?: Billet[];
  schoolInfo?: SchoolInfo;
  onClose: () => void;
  onSave: (id: string, updates: Partial<Student>) => void;
  onUpdateClass?: (classId: string, updates: Partial<ClassItem>) => void;
  onUpdateContract?: (contractId: string, updates: Partial<Contract>) => void;
  onCreateContractVersion?: (contractId: string, createdBy?: string) => Contract | undefined;
  onCreateContractForStudent?: (student: Student) => Contract | undefined;
  onAddModuleToCourse?: (
    courseIdOrName: string,
    moduleName: string
  ) => { course: Course; added: boolean } | null;
}

type EditTab = 'pessoal' | 'endereco' | 'responsaveis' | 'turma_horarios' | 'contratual';

export const EditStudentModal: React.FC<Props> = ({
  student,
  classes,
  courses = [],
  contracts = [],
  billets = [],
  onClose,
  onSave,
  onUpdateClass,
  onUpdateContract,
  onCreateContractVersion,
  onCreateContractForStudent,
  onAddModuleToCourse,
}) => {
  if (!student) return null;

  const [activeTab, setActiveTab] = useState<EditTab>('pessoal');

  // --- Dados Pessoais ---
  const [name, setName] = useState(student.name || '');
  const [enrollmentNumber, setEnrollmentNumber] = useState(student.enrollmentNumber || '');
  const [cpf, setCpf] = useState(maskCPF(student.cpf || ''));
  const [rg, setRg] = useState(maskRG(student.rg || ''));
  const [birthDate, setBirthDate] = useState(student.birthDate || '2005-01-01');
  const [gender, setGender] = useState<Student['gender']>(student.gender || 'Feminino');
  const [profession, setProfession] = useState(student.profession || '');
  const [email, setEmail] = useState(normalizeEmail(student.email || ''));
  const [phone, setPhone] = useState(maskPhone(student.phone || ''));
  const [status, setStatus] = useState<Student['status']>(student.status);
  const [notes, setNotes] = useState(student.notes || '');
  const [photoUrl, setPhotoUrl] = useState(student.photoUrl || '');

  // --- Endereço & CEP ---
  const [zip, setZip] = useState(maskCEP(student.address?.zip || ''));
  const [street, setStreet] = useState(student.address?.street || '');
  const [number, setNumber] = useState(student.address?.number || '');
  const [complement, setComplement] = useState(student.address?.complement || '');
  const [neighborhood, setNeighborhood] = useState(student.address?.neighborhood || '');
  const [city, setCity] = useState(student.address?.city || '');
  const [stateUf, setStateUf] = useState(maskUF(student.address?.state || ''));
  const [loadingCep, setLoadingCep] = useState(false);
  const [cepAutoResolved, setCepAutoResolved] = useState(false);
  const [manualAddressEdit, setManualAddressEdit] = useState(true);
  const [cepStatusMessage, setCepStatusMessage] = useState<string | null>(null);
  const lastFetchedCepRef = useRef<string>('');
  const numberInputRef = useRef<HTMLInputElement>(null);

  // --- Responsáveis ---
  const [parentName, setParentName] = useState(student.parent?.name || '');
  const [parentCpf, setParentCpf] = useState(maskCpfOrCnpj(student.parent?.cpf || ''));
  const [parentBirthDate, setParentBirthDate] = useState(student.parent?.birthDate || '');
  const [parentRelationship, setParentRelationship] = useState(
    student.parent?.relationship || 'Mãe'
  );
  const [parentPhone, setParentPhone] = useState(maskPhone(student.parent?.phone || ''));
  const [parentEmail, setParentEmail] = useState(normalizeEmail(student.parent?.email || ''));
  const [isFinancialResponsible, setIsFinancialResponsible] = useState(
    Boolean(student.parent?.isFinancialResponsible)
  );
  const [isSelfResponsible, setIsSelfResponsible] = useState(
    !student.parent?.isFinancialResponsible ||
      student.parent?.relationship === 'Próprio'
  );

  // --- Turma, Curso & Horários ---
  const [classId, setClassId] = useState(student.classId || '');
  const [individualCourseName, setIndividualCourseName] = useState(
    student.individualCourseName || student.courseName || ''
  );
  const [currentModule, setCurrentModule] = useState(student.currentModule || '');
  const [customCourseMode, setCustomCourseMode] = useState(false);
  const [showAddModuleBox, setShowAddModuleBox] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');

  const initialClassObj = useMemo(
    () => classes.find((c) => c.id === student.classId),
    [classes, student.classId]
  );
  const [useCustomSchedule, setUseCustomSchedule] = useState(
    Boolean(
      (student.customScheduleDays && student.customScheduleDays.length > 0) ||
        student.customScheduleTime ||
        student.customRoom
    )
  );
  const [scheduleDays, setScheduleDays] = useState<string[]>(
    student.customScheduleDays && student.customScheduleDays.length > 0
      ? student.customScheduleDays
      : initialClassObj?.scheduleDays || []
  );
  const [scheduleTime, setScheduleTime] = useState(
    student.customScheduleTime || initialClassObj?.scheduleTime || ''
  );
  const [scheduleRoom, setScheduleRoom] = useState(
    student.customRoom || initialClassObj?.room || ''
  );
  const [alsoUpdateClassSchedule, setAlsoUpdateClassSchedule] = useState(false);

  const studentContracts = useMemo(
    () => contracts.filter((c) => c.studentId === student.id),
    [contracts, student.id]
  );
  const [selectedContractId, setSelectedContractId] = useState<string>(
    studentContracts[0]?.id || ''
  );

  const selectedContract = useMemo(
    () =>
      studentContracts.find((c) => c.id === selectedContractId) ||
      studentContracts[0] ||
      null,
    [studentContracts, selectedContractId]
  );

  const isContractImmutable = Boolean(
    selectedContract && selectedContract.isLockedSigned && !selectedContract.manualSigned
  );

  // --- Dados da Matrícula (separados das parcelas mensais) ---
  const studentBillets = useMemo(
    () => billets.filter((b) => b.studentId === student.id),
    [billets, student.id]
  );

  const [enrollmentDate, setEnrollmentDate] = useState(
    (student.enrollmentDate || '').split('T')[0] || new Date().toISOString().split('T')[0]
  );
  const [enrollmentFee, setEnrollmentFee] = useState<number>(
    Number(student.enrollmentFee ?? selectedContract?.enrollmentFee ?? 0)
  );
  const [enrollmentDueDate, setEnrollmentDueDate] = useState(
    (student.enrollmentDueDate || selectedContract?.enrollmentDueDate || student.enrollmentDate || '').split('T')[0] || ''
  );
  const [enrollmentPaymentStatus, setEnrollmentPaymentStatus] = useState<'Pago' | 'Agendado'>(() =>
    getEnrollmentFeeStatusInfo({
      enrollmentPaymentStatus:
        student.enrollmentPaymentStatus || selectedContract?.enrollmentPaymentStatus,
      enrollmentDueDate:
        student.enrollmentDueDate || selectedContract?.enrollmentDueDate || student.enrollmentDate,
      enrollmentDate: student.enrollmentDate,
      studentBillets,
    }).rawStatus
  );
  const [monthlyFee, setMonthlyFee] = useState<number>(
    Number(student.monthlyFee || selectedContract?.installmentValue || 0)
  );
  const [dueDay, setDueDay] = useState<number>(
    Math.max(1, Math.min(31, Number(selectedContract?.dueDay || student.dueDay || 10)))
  );

  const enrollmentStatusInfo = useMemo(
    () =>
      getEnrollmentFeeStatusInfo({
        enrollmentPaymentStatus,
        enrollmentDueDate,
        enrollmentDate,
        studentBillets,
      }),
    [enrollmentPaymentStatus, enrollmentDueDate, enrollmentDate, studentBillets]
  );

  const [ctrNumber, setCtrNumber] = useState(selectedContract?.contractNumber || '');
  const [ctrStatus, setCtrStatus] = useState<Contract['status']>(
    selectedContract?.status || 'Pendente'
  );
  const [ctrResponsibleName, setCtrResponsibleName] = useState(
    selectedContract?.responsibleName || ''
  );
  const [ctrResponsibleCpf, setCtrResponsibleCpf] = useState(
    maskCpfOrCnpj(selectedContract?.responsibleCpf || '')
  );
  const [ctrStartDate, setCtrStartDate] = useState(
    (selectedContract?.entryPaymentDate || selectedContract?.startDate || '').split('T')[0] || ''
  );
  const [ctrInstallments, setCtrInstallments] = useState<number>(
    Number(selectedContract?.installments || 12)
  );
  const [ctrInstallmentValue, setCtrInstallmentValue] = useState<number>(
    Number(selectedContract?.installmentValue || student.monthlyFee || 0)
  );
  const [ctrTotalAmount, setCtrTotalAmount] = useState<number>(
    Number(selectedContract?.totalAmount || 0)
  );
  const [ctrDueDay, setCtrDueDay] = useState<number>(
    Math.max(1, Math.min(31, Number(selectedContract?.dueDay || student.dueDay || 10)))
  );
  const [ctrPaymentMethod, setCtrPaymentMethod] = useState(
    selectedContract?.paymentMethod || 'PIX'
  );
  const [ctrEntryPaymentDate, setCtrEntryPaymentDate] = useState(
    (selectedContract?.entryPaymentDate || selectedContract?.startDate || '').split('T')[0] || ''
  );
  const [ctrEndDate, setCtrEndDate] = useState(() => {
    const existingEnd = (selectedContract?.endDate || '').split('T')[0] || '';
    if (existingEnd) return existingEnd;
    const baseDate =
      (selectedContract?.entryPaymentDate || selectedContract?.startDate || '').split('T')[0] || '';
    return calculateInstallmentEndDate(baseDate, Number(selectedContract?.installments || 12));
  });
  const [ctrAdminFee, setCtrAdminFee] = useState<number>(
    Number(selectedContract?.administrativeFee || 0)
  );
  const [ctrPunctualityDiscount, setCtrPunctualityDiscount] = useState<number>(
    Number(selectedContract?.punctualityDiscountPercent ?? 10)
  );
  const [ctrWorkbooksCount, setCtrWorkbooksCount] = useState<number>(
    Number(selectedContract?.workbooksCount ?? 4)
  );
  const [ctrMaterialPaymentMethod, setCtrMaterialPaymentMethod] = useState(
    selectedContract?.materialPaymentMethod || 'Isento'
  );
  const [ctrMaterialInstallments, setCtrMaterialInstallments] = useState<number>(
    Number(selectedContract?.materialInstallments ?? 0)
  );
  const [ctrSellerName, setCtrSellerName] = useState(selectedContract?.sellerName || '');
  const [ctrSchoolRepName, setCtrSchoolRepName] = useState(
    selectedContract?.schoolRepresentativeName || ''
  );
  const [ctrNotes, setCtrNotes] = useState(selectedContract?.notes || '');

  const calculatedCtrEndDate = useMemo(
    () =>
      calculateInstallmentEndDate(
        ctrEntryPaymentDate || ctrStartDate,
        ctrInstallments
      ),
    [ctrEntryPaymentDate, ctrStartDate, ctrInstallments]
  );

  const installmentSchedule = useMemo(
    () =>
      calculateInstallmentScheduleDates(
        ctrEntryPaymentDate || ctrStartDate || enrollmentDate,
        ctrInstallments,
        ctrDueDay
      ),
    [ctrEntryPaymentDate, ctrStartDate, enrollmentDate, ctrInstallments, ctrDueDay]
  );

  const certificateRelease = useMemo(
    () => getCertificateReleaseStatus(student.id, billets, selectedContract),
    [student.id, billets, selectedContract]
  );

  // Sincroniza campos quando o usuário troca de contrato no seletor
  useEffect(() => {
    if (!selectedContract) return;
    const nextDue = Math.max(1, Math.min(31, Number(selectedContract.dueDay || dueDay || 10)));
    const nextInst = Number(selectedContract.installments || 12);
    const nextStart = (selectedContract.entryPaymentDate || selectedContract.startDate || '').split('T')[0] || '';
    const nextEntry = (selectedContract.entryPaymentDate || selectedContract.startDate || '').split('T')[0] || '';
    const nextEnd =
      (selectedContract.endDate || '').split('T')[0] ||
      calculateInstallmentEndDate(nextEntry || nextStart, nextInst);

    setCtrNumber(selectedContract.contractNumber || '');
    setCtrStatus(selectedContract.status || 'Pendente');
    setCtrResponsibleName(selectedContract.responsibleName || '');
    setCtrResponsibleCpf(maskCpfOrCnpj(selectedContract.responsibleCpf || ''));
    setCtrStartDate(nextStart);
    setCtrEndDate(nextEnd);
    setEnrollmentFee(Number(selectedContract.enrollmentFee ?? student.enrollmentFee ?? 0));
    if (selectedContract.enrollmentDueDate) {
      setEnrollmentDueDate(selectedContract.enrollmentDueDate.split('T')[0]);
    }
    if (selectedContract.enrollmentPaymentStatus) {
      setEnrollmentPaymentStatus(selectedContract.enrollmentPaymentStatus);
    }
    setCtrInstallments(nextInst);
    setCtrInstallmentValue(Number(selectedContract.installmentValue || 0));
    setCtrTotalAmount(Number(selectedContract.totalAmount || 0));
    setCtrDueDay(nextDue);
    setDueDay(nextDue);
    setCtrPaymentMethod(selectedContract.paymentMethod || 'PIX');
    setCtrEntryPaymentDate(nextEntry);
    setCtrAdminFee(Number(selectedContract.administrativeFee || 0));
    setCtrPunctualityDiscount(Number(selectedContract.punctualityDiscountPercent ?? 10));
    setCtrWorkbooksCount(Number(selectedContract.workbooksCount ?? 4));
    setCtrMaterialPaymentMethod(selectedContract.materialPaymentMethod || 'Isento');
    setCtrMaterialInstallments(Number(selectedContract.materialInstallments ?? 0));
    setCtrSellerName(selectedContract.sellerName || '');
    setCtrSchoolRepName(selectedContract.schoolRepresentativeName || '');
    setCtrNotes(selectedContract.notes || '');
  }, [selectedContract?.id]);

  // Photo modal state
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTab, setPhotoModalTab] = useState<'webcam' | 'upload' | 'qrcode' | 'url'>('webcam');

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId),
    [classes, classId]
  );

  // Atualiza horários padrão mostrados se não estiver em modo personalizado ao trocar de turma
  const handleSelectClass = (newClassId: string) => {
    setClassId(newClassId);
    const nextCls = classes.find((c) => c.id === newClassId);
    if (nextCls && !useCustomSchedule) {
      setScheduleDays(nextCls.scheduleDays || []);
      setScheduleTime(nextCls.scheduleTime || '');
      setScheduleRoom(nextCls.room || '');
    }
  };

  const effectiveCourseName = (individualCourseName || selectedClass?.courseName || '').trim();

  const registeredCourseOptions = useMemo(() => {
    const map = new Map<string, string>();
    const addUnique = (raw?: string) => {
      const clean = String(raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!map.has(key)) map.set(key, clean);
    };
    courses.forEach((c) => addUnique(c.name));
    classes.forEach((c) => addUnique(c.courseName));
    addUnique(student.individualCourseName);
    addUnique(student.courseName);
    addUnique(individualCourseName);
    return Array.from(map.values());
  }, [courses, classes, student.individualCourseName, student.courseName, individualCourseName]);

  const matchedCourse = useMemo(() => {
    const norm = effectiveCourseName.toLowerCase();
    if (norm) {
      const byName = courses.find((c) => (c.name || '').trim().toLowerCase() === norm);
      if (byName) return byName;
    }
    if (selectedClass?.courseId) {
      return courses.find((c) => c.id === selectedClass.courseId);
    }
    return undefined;
  }, [courses, effectiveCourseName, selectedClass]);

  const courseModules = useMemo(() => {
    const raw = matchedCourse?.modules || [];
    const seen = new Set<string>();
    const list: string[] = [];
    raw.forEach((m) => {
      const clean = String(m || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        list.push(clean);
      }
    });
    return list;
  }, [matchedCourse]);

  const isCurrentModuleRegistered = useMemo(() => {
    const clean = currentModule.trim().toLowerCase();
    if (!clean) return true;
    return courseModules.some((m) => m.toLowerCase() === clean);
  }, [currentModule, courseModules]);

  const handleQuickAddModule = (moduleToAdd?: string) => {
    const targetCourse = matchedCourse?.name || effectiveCourseName;
    if (!targetCourse) {
      toast.error('Selecione ou informe primeiro o curso do aluno para cadastrar o módulo.');
      return;
    }
    const cleanMod = String(moduleToAdd ?? newModuleName).trim();
    if (!cleanMod) {
      toast.error('Digite o nome do módulo antes de cadastrar.');
      return;
    }
    if (onAddModuleToCourse) {
      const res = onAddModuleToCourse(matchedCourse?.id || targetCourse, cleanMod);
      if (res) {
        if (!individualCourseName.trim()) {
          setIndividualCourseName(res.course.name);
        }
        setCurrentModule(cleanMod);
        setNewModuleName('');
        setShowAddModuleBox(false);
        if (res.added) {
          toast.success(
            `Módulo "${cleanMod}" cadastrado no curso "${res.course.name}" e já disponível para todos os alunos!`
          );
        } else {
          toast.info(
            `Módulo "${cleanMod}" já estava cadastrado em "${res.course.name}" e foi selecionado.`
          );
        }
      }
    } else {
      setCurrentModule(cleanMod);
      setNewModuleName('');
      setShowAddModuleBox(false);
    }
  };

  // --- Busca CEP Automática & Manual ---
  const handleLookupCep = async (rawCepValue?: string, isAuto = false) => {
    const targetCep = rawCepValue ?? zip;
    const cleanZip = targetCep.replace(/\D/g, '');
    if (cleanZip.length !== 8) {
      if (!isAuto) toast.error('Informe um CEP completo com 8 dígitos.');
      return;
    }
    if (isAuto && lastFetchedCepRef.current === cleanZip) return;
    lastFetchedCepRef.current = cleanZip;

    setLoadingCep(true);
    setCepStatusMessage(null);
    const result = await fetchAddressByCep(cleanZip);
    setLoadingCep(false);

    if (result.found) {
      setZip(result.cep);
      if (result.street) setStreet(result.street);
      if (result.neighborhood) setNeighborhood(result.neighborhood);
      if (result.city) setCity(result.city);
      if (result.state) setStateUf(result.state);
      if (result.complement && !complement) setComplement(result.complement);

      const hasFullStreet = Boolean(result.street && result.city && result.state);
      setCepAutoResolved(true);
      setManualAddressEdit(!hasFullStreet);
      setCepStatusMessage(
        hasFullStreet
          ? 'Endereço localizado pelo CEP. Preencha apenas Número e Complemento (ou clique em editar manualmente).'
          : 'CEP geral da cidade encontrado. Complete a Rua/Bairro manualmente e informe Número.'
      );
      setTimeout(() => {
        numberInputRef.current?.focus();
      }, 60);
    } else {
      setCepAutoResolved(false);
      setManualAddressEdit(true);
      setCepStatusMessage(
        result.error || 'CEP não localizado. Preencha ou edite o endereço manualmente.'
      );
      if (!isAuto) {
        toast.warning(result.error || 'CEP não encontrado. Edite o endereço manualmente.');
      }
    }
  };

  const handleZipChange = (rawVal: string) => {
    const masked = maskCEP(rawVal);
    setZip(masked);
    const digits = masked.replace(/\D/g, '');
    if (digits.length === 8) {
      void handleLookupCep(masked, true);
    } else {
      lastFetchedCepRef.current = '';
      if (cepAutoResolved) {
        setCepAutoResolved(false);
        setManualAddressEdit(true);
        setCepStatusMessage(null);
      }
    }
  };

  const handleToggleSelfResponsible = (checked: boolean) => {
    setIsSelfResponsible(checked);
    if (checked) {
      setIsFinancialResponsible(false);
      setParentName(`${name.trim() || student.name} (Próprio)`);
      setParentCpf(cpf);
      setParentBirthDate(birthDate);
      setParentRelationship('Próprio');
      setParentPhone(phone);
      setParentEmail(email);
    } else {
      setIsFinancialResponsible(true);
      if (parentRelationship === 'Próprio') setParentRelationship('Mãe');
    }
  };

  const toggleScheduleDay = (day: string) => {
    setUseCustomSchedule(true);
    setScheduleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleRestoreClassSchedule = () => {
    setUseCustomSchedule(false);
    setAlsoUpdateClassSchedule(false);
    setScheduleDays(selectedClass?.scheduleDays || []);
    setScheduleTime(selectedClass?.scheduleTime || '');
    setScheduleRoom(selectedClass?.room || '');
    toast.info('Horário restaurado para o padrão da turma selecionada.');
  };

  const handleRecalcContractTotal = () => {
    const nextTotal =
      Number(enrollmentFee || 0) +
      Number(ctrInstallments || 0) * Number(ctrInstallmentValue || 0);
    setCtrTotalAmount(Number(nextTotal.toFixed(2)));
  };

  const syncEndDateFromInputs = (
    nextEntry: string,
    nextStart: string,
    nextInstallments: number
  ) => {
    const computed = calculateInstallmentEndDate(
      nextEntry || nextStart,
      nextInstallments
    );
    if (computed) {
      setCtrEndDate(computed);
    }
  };

  const handleCreateContractNow = () => {
    if (!onCreateContractForStudent) return;
    const effectiveDue = Math.max(1, Math.min(31, Number(dueDay || 10)));
    const draftStudent: Student = {
      ...student,
      name: name.trim() || student.name,
      cpf: cpf.trim() || student.cpf,
      rg: rg.trim(),
      birthDate,
      gender,
      profession: profession.trim() || undefined,
      email: normalizeEmail(email),
      phone: maskPhone(phone),
      classId,
      className: selectedClass ? selectedClass.name : student.className,
      courseId: selectedClass ? selectedClass.courseId : matchedCourse?.id || student.courseId,
      courseName: selectedClass ? selectedClass.courseName : matchedCourse?.name || student.courseName,
      individualCourseName:
        individualCourseName.trim() || (selectedClass ? selectedClass.courseName : student.courseName),
      enrollmentNumber: enrollmentNumber.trim() || student.enrollmentNumber,
      enrollmentDate,
      enrollmentFee: Math.max(0, Number(enrollmentFee || 0)),
      enrollmentDueDate: enrollmentDueDate || undefined,
      enrollmentPaymentStatus,
      enrollmentPaidDate:
        enrollmentPaymentStatus === 'Pago'
          ? student.enrollmentPaidDate || new Date().toISOString().split('T')[0]
          : undefined,
      monthlyFee: Number(monthlyFee || 0),
      dueDay: effectiveDue,
      address: {
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim() || undefined,
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: maskUF(stateUf),
        zip: maskCEP(zip),
      },
      parent: {
        name: parentName.trim() || name.trim(),
        cpf: parentCpf.trim() || cpf.trim(),
        birthDate: parentBirthDate || undefined,
        relationship: parentRelationship,
        phone: maskPhone(parentPhone) || maskPhone(phone),
        email: normalizeEmail(parentEmail) || normalizeEmail(email),
        isFinancialResponsible: isFinancialResponsible && !isSelfResponsible,
      },
    };
    const created = onCreateContractForStudent(draftStudent);
    if (created) {
      setSelectedContractId(created.id);
      toast.success(`Contrato ${created.contractNumber} criado para o aluno!`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCourseName =
      individualCourseName.trim() || (selectedClass ? selectedClass.courseName : student.courseName);

    const normalizedStudentEmail = normalizeEmail(email);
    const normalizedParentEmail = normalizeEmail(parentEmail);

    const orderedCustomDays = WEEKDAYS_OPTIONS.filter((d) => scheduleDays.includes(d));
    const effectiveDueDay = Math.max(
      1,
      Math.min(31, Number((selectedContract ? ctrDueDay : dueDay) || 10))
    );
    const effectiveMonthlyFee = Math.max(
      0,
      Number((selectedContract ? ctrInstallmentValue : monthlyFee) || 0)
    );
    const effectiveEnrollmentFee = Math.max(0, Number(enrollmentFee || 0));

    const updates: Partial<Student> = {
      name: name.trim(),
      enrollmentNumber: enrollmentNumber.trim() || undefined,
      cpf: maskCPF(cpf),
      rg: maskRG(rg),
      birthDate,
      gender,
      profession: profession.trim() || undefined,
      email: normalizedStudentEmail,
      phone: maskPhone(phone),
      photoUrl: photoUrl || undefined,
      status,
      enrollmentDate,
      enrollmentFee: effectiveEnrollmentFee,
      enrollmentDueDate: enrollmentDueDate || undefined,
      enrollmentPaymentStatus,
      enrollmentPaidDate:
        enrollmentPaymentStatus === 'Pago'
          ? student.enrollmentPaidDate || new Date().toISOString().split('T')[0]
          : undefined,
      monthlyFee: effectiveMonthlyFee,
      dueDay: effectiveDueDay,
      classId,
      className: selectedClass ? selectedClass.name : student.className,
      courseId: selectedClass ? selectedClass.courseId : matchedCourse?.id || student.courseId,
      courseName: selectedClass
        ? selectedClass.courseName
        : matchedCourse?.name || student.courseName,
      individualCourseName: chosenCourseName,
      currentModule: currentModule.trim(),
      customScheduleDays: useCustomSchedule ? orderedCustomDays : undefined,
      customScheduleTime: useCustomSchedule ? scheduleTime.trim() || undefined : undefined,
      customRoom: useCustomSchedule ? scheduleRoom.trim() || undefined : undefined,
      address: {
        street: street.trim(),
        number: number.trim(),
        complement: complement.trim() || undefined,
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: maskUF(stateUf),
        zip: maskCEP(zip),
      },
      parent: {
        name: parentName.trim() || (isSelfResponsible ? `${name.trim()} (Próprio)` : ''),
        cpf: parentCpf.trim(),
        birthDate: parentBirthDate || undefined,
        relationship: parentRelationship,
        phone: maskPhone(parentPhone),
        email: normalizedParentEmail,
        isFinancialResponsible: isFinancialResponsible && !isSelfResponsible,
      },
      notes: notes.trim(),
    };

    onSave(student.id, updates);

    if (alsoUpdateClassSchedule && selectedClass && onUpdateClass) {
      onUpdateClass(selectedClass.id, {
        scheduleDays: orderedCustomDays.length > 0 ? orderedCustomDays : selectedClass.scheduleDays,
        scheduleTime: scheduleTime.trim() || selectedClass.scheduleTime,
        room: scheduleRoom.trim() || selectedClass.room,
      });
    }

    if (selectedContract && !isContractImmutable && onUpdateContract) {
      try {
        const effectiveEntryDate = ctrEntryPaymentDate || ctrStartDate || selectedContract.startDate;
        const effectiveEndDate = ctrEndDate || calculatedCtrEndDate || selectedContract.endDate;
        onUpdateContract(selectedContract.id, {
          contractNumber: ctrNumber.trim() || selectedContract.contractNumber,
          status: ctrStatus,
          studentName: name.trim(),
          studentCpf: maskCPF(cpf),
          studentProfession: profession.trim() || undefined,
          responsibleName:
            ctrResponsibleName.trim() ||
            (isFinancialResponsible && !isSelfResponsible ? parentName.trim() : name.trim()),
          responsibleCpf:
            ctrResponsibleCpf.trim() ||
            (isFinancialResponsible && !isSelfResponsible ? parentCpf.trim() : maskCPF(cpf)),
          courseName: chosenCourseName,
          className: selectedClass ? selectedClass.name : selectedContract.className,
          startDate: effectiveEntryDate,
          endDate: effectiveEndDate,
          enrollmentFee: effectiveEnrollmentFee,
          enrollmentDueDate: enrollmentDueDate || undefined,
          enrollmentPaymentStatus,
          installments: Math.max(1, Number(ctrInstallments || 1)),
          installmentValue: Math.max(0, Number(ctrInstallmentValue || 0)),
          totalAmount: Math.max(0, Number(ctrTotalAmount || 0)),
          dueDay: effectiveDueDay,
          paymentMethod: ctrPaymentMethod.trim() || 'PIX',
          entryPaymentDate: effectiveEntryDate || undefined,
          administrativeFee: Math.max(0, Number(ctrAdminFee || 0)),
          punctualityDiscountPercent: Math.max(0, Number(ctrPunctualityDiscount ?? 10)),
          workbooksCount: Math.max(0, Number(ctrWorkbooksCount ?? 0)),
          materialPaymentMethod: ctrMaterialPaymentMethod.trim() || 'Isento',
          materialInstallments: Math.max(0, Number(ctrMaterialInstallments ?? 0)),
          sellerName: ctrSellerName.trim() || undefined,
          schoolRepresentativeName: ctrSchoolRepName.trim() || undefined,
          notes: ctrNotes.trim() || undefined,
        });
      } catch (err: any) {
        toast.warning(err?.message || 'Dados do aluno salvos; contrato bloqueado mantido.');
      }
    }

    if (photoUrl && photoUrl.startsWith('offline-media://')) {
      void attachPatchTargetToQueuedMedia(photoUrl, {
        collection: 'students',
        recordId: student.id,
        field: 'photoUrl',
      });
    }

    toast.success(`Cadastro completo de ${name.trim()} atualizado!`);
    onClose();
  };

  const tabItems: { id: EditTab; label: string; icon: React.ReactNode }[] = [
    { id: 'pessoal', label: 'Dados Pessoais', icon: <User className="w-3.5 h-3.5" /> },
    { id: 'endereco', label: 'Endereço & CEP', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'responsaveis', label: 'Responsáveis', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'turma_horarios', label: 'Turma & Horários', icon: <CalendarClock className="w-3.5 h-3.5" /> },
    { id: 'contratual', label: 'Contratual & Fin.', icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
        <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center space-x-3 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-700 border border-slate-600 shrink-0">
                {photoUrl ? (
                  <ResolvedImage src={photoUrl} alt={student.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-300">
                    <Camera className="w-4 h-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-sm sm:text-base truncate">Editar Ficha Completa: {student.name}</h3>
                <p className="text-[11px] text-slate-300 truncate">
                  {enrollmentNumber ? `Matrícula ${enrollmentNumber} • ` : ''}
                  {selectedClass?.name || student.className || 'Sem turma'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-2 gap-1 overflow-x-auto shrink-0">
            {tabItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2.5 text-xs font-semibold rounded-t-xl border border-b-0 flex items-center gap-1.5 whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-indigo-700 border-slate-200 shadow-2xs'
                      : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 space-y-5 text-xs overflow-y-auto flex-1">
              {/* TAB 1: DADOS PESSOAIS */}
              {activeTab === 'pessoal' && (
                <div className="space-y-4 animate-in fade-in">
                  {/* Foto */}
                  <div className="p-4 bg-gradient-to-r from-indigo-50 via-slate-50 to-indigo-50/40 rounded-2xl border border-indigo-100 flex flex-col sm:flex-row items-center gap-4">
                    <div className="relative group shrink-0">
                      <div className="w-20 h-20 rounded-full border-4 border-white shadow-md overflow-hidden bg-slate-200 flex items-center justify-center">
                        {photoUrl ? (
                          <ResolvedImage src={photoUrl} alt="Foto do Aluno" className="w-full h-full object-cover" />
                        ) : (
                          <Camera className="w-8 h-8 text-slate-400" />
                        )}
                      </div>
                      {photoUrl && (
                        <span className="absolute bottom-0 right-0 p-1 bg-emerald-600 text-white rounded-full shadow-xs">
                          <CheckCircle className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 text-center sm:text-left flex-1">
                      <h4 className="font-bold text-slate-900 text-sm">Foto de Identificação do Aluno</h4>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('webcam');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Webcam</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('upload');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <Upload className="w-3.5 h-3.5 text-slate-500" />
                          <span>Arquivo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('qrcode');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Celular (QR)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoModalTab('url');
                            setShowPhotoModal(true);
                          }}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <LinkIcon className="w-3.5 h-3.5 text-indigo-600" />
                          <span>URL</span>
                        </button>
                        {photoUrl && (
                          <button
                            type="button"
                            onClick={() => setPhotoUrl('')}
                            className="text-xs text-rose-600 hover:underline px-1.5"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
                    <div className="md:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Nome Completo *</label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                        required
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nº da Matrícula</label>
                      <input
                        type="text"
                        placeholder="Ex: 2026001"
                        value={enrollmentNumber}
                        onChange={(e) => setEnrollmentNumber(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Situação / Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as Student['status'])}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                      >
                        <option value="Ativo">Ativo</option>
                        <option value="Suspenso">Suspenso (Falta de Pagamento)</option>
                        <option value="Inativo">Inativo</option>
                        <option value="Trancado">Trancado</option>
                        <option value="Concluído">Concluído</option>
                        <option value="Cancelado">Cancelado</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">CPF</label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.cpf}
                        value={cpf}
                        onChange={(e) => setCpf(maskCPF(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">RG</label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.rg}
                        value={rg}
                        onChange={(e) => setRg(maskRG(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Data de Nascimento</label>
                      <input
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Gênero</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as Student['gender'])}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      >
                        <option value="Feminino">Feminino</option>
                        <option value="Masculino">Masculino</option>
                        <option value="Outro">Outro</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">E-mail</label>
                      <input
                        type="email"
                        placeholder={STANDARD_PLACEHOLDERS.email}
                        value={email}
                        onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contato / WhatsApp</label>
                      <input
                        type="tel"
                        placeholder={STANDARD_PLACEHOLDERS.phone}
                        value={phone}
                        onChange={(e) => setPhone(maskPhone(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Profissão</label>
                      <input
                        type="text"
                        placeholder="Ex: Estudante, Técnico..."
                        value={profession}
                        onChange={(e) => setProfession(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Observações da Secretaria</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: ENDEREÇO & BUSCA POR CEP */}
              {activeTab === 'endereco' && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-indigo-950 text-sm flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-indigo-600" />
                          <span>Busca Automática por CEP</span>
                        </h4>
                        <p className="text-[11px] text-indigo-800">
                          Digite os 8 dígitos do CEP para preencher rua, bairro e cidade automaticamente. Se não for o endereço desejado, clique em editar manualmente.
                        </p>
                      </div>
                      {cepAutoResolved && (
                        <button
                          type="button"
                          onClick={() => setManualAddressEdit((prev) => !prev)}
                          className="px-3 py-1.5 bg-white hover:bg-indigo-100 border border-indigo-300 text-indigo-800 rounded-lg font-bold text-[11px] flex items-center gap-1.5 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>
                            {manualAddressEdit
                              ? 'Fixar endereço do CEP'
                              : 'Não é esse endereço? Editar manualmente'}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">CEP</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder={STANDARD_PLACEHOLDERS.cep}
                            value={zip}
                            onChange={(e) => handleZipChange(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono bg-white font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => handleLookupCep(zip, false)}
                            disabled={loadingCep}
                            className="px-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 shrink-0 transition"
                            title="Consultar CEP"
                          >
                            {loadingCep ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Search className="w-4 h-4" />
                            )}
                            <span>Buscar</span>
                          </button>
                        </div>
                      </div>

                      {cepAutoResolved && !manualAddressEdit && (
                        <div className="sm:col-span-2 bg-white border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase text-emerald-700 tracking-wide block">
                              Localizado via CEP {zip}
                            </span>
                            <p className="font-bold text-slate-900 truncate">
                              {street || 'Logradouro geral'} — {neighborhood || 'Centro'}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              {city} - {stateUf}
                            </p>
                          </div>
                          <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                        </div>
                      )}
                    </div>

                    {cepStatusMessage && (
                      <p className="text-[11px] font-medium text-indigo-900 bg-white/80 border border-indigo-100 rounded-lg px-3 py-1.5">
                        {cepStatusMessage}
                      </p>
                    )}
                  </div>

                  {/* Número e Complemento sempre em destaque para edição rápida após CEP */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Número *</label>
                      <input
                        ref={numberInputRef}
                        type="text"
                        placeholder="Ex: 120, S/N..."
                        value={number}
                        onChange={(e) => setNumber(e.target.value)}
                        className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Complemento</label>
                      <input
                        type="text"
                        placeholder="Casa 2, Apto 301, Bloco B..."
                        value={complement}
                        onChange={(e) => setComplement(e.target.value)}
                        className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      />
                    </div>
                  </div>

                  {/* Demais campos (editáveis manualmente se não travados pelo CEP ou quando o usuário clicar em editar manualmente) */}
                  {manualAddressEdit && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 animate-in fade-in">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Logradouro / Rua / Avenida
                        </label>
                        <input
                          type="text"
                          value={street}
                          onChange={(e) => setStreet(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Bairro</label>
                        <input
                          type="text"
                          value={neighborhood}
                          onChange={(e) => setNeighborhood(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Cidade</label>
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">UF</label>
                          <input
                            type="text"
                            maxLength={2}
                            placeholder={STANDARD_PLACEHOLDERS.uf}
                            value={stateUf}
                            onChange={(e) => setStateUf(maskUF(e.target.value))}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 uppercase text-center font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: RESPONSÁVEIS */}
              {activeTab === 'responsaveis' && (
                <div className="space-y-4 animate-in fade-in">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">
                        Responsável Legal & Financeiro
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Utilizado nos boletos, declarações, portal do responsável e contratos escolares.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 text-indigo-700 font-semibold cursor-pointer bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200">
                      <input
                        type="checkbox"
                        checked={isSelfResponsible}
                        onChange={(e) => handleToggleSelfResponsible(e.target.checked)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Aluno é o próprio responsável (+18)</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Nome Completo do Responsável
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Maria Aparecida da Silva"
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Grau de Parentesco
                      </label>
                      <select
                        value={parentRelationship}
                        onChange={(e) => setParentRelationship(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      >
                        <option value="Mãe">Mãe</option>
                        <option value="Pai">Pai</option>
                        <option value="Avó/Avô">Avó / Avô</option>
                        <option value="Tio/Tia">Tio / Tia</option>
                        <option value="Cônjuge">Cônjuge</option>
                        <option value="Próprio">Próprio / Autônomo</option>
                        <option value="Outro Responsável Legal">Outro Responsável Legal</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        CPF / CNPJ do Responsável
                      </label>
                      <input
                        type="text"
                        placeholder={STANDARD_PLACEHOLDERS.cpf}
                        value={parentCpf}
                        onChange={(e) => setParentCpf(maskCpfOrCnpj(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Data de Nasc. Responsável
                      </label>
                      <input
                        type="date"
                        value={parentBirthDate}
                        onChange={(e) => setParentBirthDate(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Contato / WhatsApp
                      </label>
                      <input
                        type="tel"
                        placeholder={STANDARD_PLACEHOLDERS.phone}
                        value={parentPhone}
                        onChange={(e) => setParentPhone(maskPhone(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        E-mail do Responsável
                      </label>
                      <input
                        type="email"
                        placeholder={STANDARD_PLACEHOLDERS.email}
                        value={parentEmail}
                        onChange={(e) => setParentEmail(normalizeEmail(e.target.value))}
                        className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFinancialResponsible && !isSelfResponsible}
                      disabled={isSelfResponsible}
                      onChange={(e) => setIsFinancialResponsible(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="font-medium text-slate-700">
                      Este responsável é o contratante financeiro titular (aparecerá como Contratante nos documentos e boletos)
                    </span>
                  </label>
                </div>
              )}

              {/* TAB 4: TURMAS, CURSO & HORÁRIOS */}
              {activeTab === 'turma_horarios' && (
                <div className="space-y-4 animate-in fade-in">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Turma Atual</label>
                    <select
                      value={classId}
                      onChange={(e) => handleSelectClass(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-semibold"
                    >
                      {sortClassesByWeekday(classes).map((c) => {
                        const daysLabel = formatShortScheduleDays(c);
                        return (
                          <option key={c.id} value={c.id}>
                            {daysLabel ? `${daysLabel} • ` : ''}
                            {c.scheduleTime ? `${c.scheduleTime} • ` : ''}
                            {c.name} ({c.courseName}) — {(c.enrolledStudentIds || []).length}/{c.maxCapacity} vagas
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Curso e Módulo */}
                  <div className="bg-indigo-50/50 p-3.5 rounded-xl border border-indigo-100 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-indigo-950 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Curso do Aluno (Cadastrados)</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setCustomCourseMode((prev) => !prev)}
                            className="text-[11px] font-semibold text-indigo-600 hover:underline"
                          >
                            {customCourseMode ? 'Selecionar da lista' : 'Digitar outro'}
                          </button>
                        </div>
                        {customCourseMode ? (
                          <input
                            type="text"
                            placeholder="Digite o nome do curso..."
                            value={individualCourseName}
                            onChange={(e) => setIndividualCourseName(e.target.value)}
                            className="w-full border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-bold text-indigo-900"
                          />
                        ) : (
                          <select
                            value={individualCourseName}
                            onChange={(e) => setIndividualCourseName(e.target.value)}
                            className="w-full border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-bold text-indigo-900"
                          >
                            <option value="">Selecione um curso cadastrado...</option>
                            {registeredCourseOptions.map((courseOption) => {
                              const courseObj = courses.find(
                                (c) => (c.name || '').trim().toLowerCase() === courseOption.toLowerCase()
                              );
                              const modCount = (courseObj?.modules || []).length;
                              return (
                                <option key={courseOption} value={courseOption}>
                                  {courseOption}
                                  {courseObj
                                    ? ` (${modCount} ${modCount === 1 ? 'módulo' : 'módulos'})`
                                    : ' (via turma/legado)'}
                                </option>
                              );
                            })}
                          </select>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-indigo-950 flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Módulo Atual do Aluno</span>
                          </label>
                          {matchedCourse && (
                            <span className="text-[10px] font-semibold text-indigo-700">
                              {courseModules.length}{' '}
                              {courseModules.length === 1 ? 'módulo no curso' : 'módulos no curso'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={currentModule}
                            onChange={(e) => setCurrentModule(e.target.value)}
                            className="flex-1 min-w-0 border border-indigo-200 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-medium text-slate-800"
                          >
                            <option value="">
                              {courseModules.length > 0
                                ? 'Selecione um módulo do curso...'
                                : 'Nenhum módulo cadastrado ainda — clique em +'}
                            </option>
                            {courseModules.map((modItem) => (
                              <option key={modItem} value={modItem}>
                                {modItem}
                              </option>
                            ))}
                            {currentModule.trim() && !isCurrentModuleRegistered && (
                              <option value={currentModule}>
                                {currentModule} (ainda não salvo no curso)
                              </option>
                            )}
                          </select>

                          <button
                            type="button"
                            onClick={() => setShowAddModuleBox((prev) => !prev)}
                            title="Cadastrar novo módulo neste curso"
                            className="px-3 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center gap-1 shrink-0 shadow-2xs transition"
                          >
                            <Plus className="w-4 h-4" />
                            <span className="hidden sm:inline">Módulo</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {currentModule.trim() && !isCurrentModuleRegistered && effectiveCourseName && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900">
                        <span>
                          O módulo <strong>"{currentModule}"</strong> ainda não está salvo na lista do curso{' '}
                          <strong>{matchedCourse?.name || effectiveCourseName}</strong>.
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickAddModule(currentModule)}
                          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-bold flex items-center gap-1 transition"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Salvar no curso agora</span>
                        </button>
                      </div>
                    )}

                    {showAddModuleBox && (
                      <div className="bg-white border border-indigo-200 rounded-xl p-3 space-y-2 shadow-2xs animate-in fade-in">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-indigo-950">
                            Novo módulo para o curso:{' '}
                            <span className="text-indigo-600">
                              {matchedCourse?.name || effectiveCourseName || 'Selecione um curso acima'}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAddModuleBox(false)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            autoFocus
                            placeholder="Ex: Corel Draw, Excel Avançado, Módulo 2..."
                            value={newModuleName}
                            onChange={(e) => setNewModuleName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleQuickAddModule();
                              }
                            }}
                            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => handleQuickAddModule()}
                            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 transition shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Cadastrar e Selecionar</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Grade de Horários & Dias */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <CalendarClock className="w-4 h-4 text-indigo-600" />
                          <span>Dias e Horários das Aulas</span>
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Turma padrão: <strong>{selectedClass?.scheduleDays?.join(', ') || '—'}</strong> •{' '}
                          <strong>{selectedClass?.scheduleTime || '—'}</strong> • Sala:{' '}
                          <strong>{selectedClass?.room || '—'}</strong>
                        </p>
                      </div>
                      {useCustomSchedule && (
                        <button
                          type="button"
                          onClick={handleRestoreClassSchedule}
                          className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Usar padrão da turma</span>
                        </button>
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        Dias de Aula ({useCustomSchedule ? 'Personalizado' : 'Padrão da Turma'})
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS_OPTIONS.map((day) => {
                          const active = scheduleDays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              onClick={() => toggleScheduleDay(day)}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                                active
                                  ? 'bg-indigo-600 text-white border-indigo-600'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Horário (Início - Término)
                        </label>
                        <input
                          type="text"
                          placeholder={STANDARD_PLACEHOLDERS.scheduleTime}
                          value={scheduleTime}
                          onChange={(e) => {
                            setUseCustomSchedule(true);
                            setScheduleTime(e.target.value);
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Sala / Laboratório</label>
                        <input
                          type="text"
                          placeholder="Ex: Sala 02, Laboratório 4..."
                          value={scheduleRoom}
                          onChange={(e) => {
                            setUseCustomSchedule(true);
                            setScheduleRoom(e.target.value);
                          }}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                    </div>

                    {selectedClass && onUpdateClass && useCustomSchedule && (
                      <label className="flex items-center gap-2 pt-1 text-[11px] text-indigo-900 font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={alsoUpdateClassSchedule}
                          onChange={(e) => setAlsoUpdateClassSchedule(e.target.checked)}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>
                          Aplicar esses dias/horário/sala também no cadastro da turma{' '}
                          <strong>{selectedClass.name}</strong>
                        </span>
                      </label>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: DADOS CONTRATUAIS & FINANCEIROS */}
              {activeTab === 'contratual' && (
                <div className="space-y-4 animate-in fade-in">
                  {/* Bloco 1: Matrícula (separada das parcelas mensais) */}
                  <div
                    className={`p-4 border rounded-xl space-y-3 ${
                      enrollmentStatusInfo.isOverdue
                        ? 'bg-rose-50/70 border-rose-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                        Matrícula
                      </h4>
                      {enrollmentStatusInfo.effectiveStatus === 'Pago' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Matrícula Paga</span>
                        </span>
                      ) : enrollmentStatusInfo.isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Pendente (Prazo Agendado Vencido)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Agendada para {formatDateBRL(enrollmentDueDate) || '—'}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5 items-end">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Data da Matrícula
                        </label>
                        <input
                          type="date"
                          value={enrollmentDate}
                          onChange={(e) => setEnrollmentDate(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Valor da Matrícula (R$)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={enrollmentFee}
                          onChange={(e) => setEnrollmentFee(Number(e.target.value))}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Data de Vencimento
                        </label>
                        <input
                          type="date"
                          value={enrollmentDueDate}
                          onChange={(e) => setEnrollmentDueDate(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Situação da Matrícula
                        </label>
                        <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-300 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setEnrollmentPaymentStatus('Pago')}
                            className={`py-1.5 px-2 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition ${
                              enrollmentPaymentStatus === 'Pago'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Pago</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEnrollmentPaymentStatus('Agendado')}
                            className={`py-1.5 px-2 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition ${
                              enrollmentPaymentStatus === 'Agendado'
                                ? enrollmentStatusInfo.isOverdue
                                  ? 'bg-rose-600 text-white shadow-2xs'
                                  : 'bg-amber-500 text-white shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Agendado</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {enrollmentStatusInfo.isOverdue && (
                      <p className="text-[11px] font-semibold text-rose-800 bg-rose-100/80 border border-rose-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          O vencimento agendado ({formatDateBRL(enrollmentDueDate)}) já passou — o sistema aponta esta matrícula automaticamente como <strong>Pendente</strong>.
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Contrato Vinculado */}
                  {studentContracts.length === 0 ? (
                    <div className="space-y-3">
                      <div className="p-4 bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Mensalidade / Valor da Parcela (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={monthlyFee}
                            onChange={(e) => setMonthlyFee(Number(e.target.value))}
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Dia de Vencimento (Boleto 1 a 31)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={31}
                            value={dueDay}
                            onChange={(e) =>
                              setDueDay(Math.max(1, Math.min(31, Number(e.target.value || 1))))
                            }
                            className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                          />
                        </div>
                      </div>
                      <div className="p-5 bg-amber-50/70 border border-amber-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="font-bold text-amber-950 text-sm">
                            Nenhum contrato vinculado a este aluno
                          </h4>
                          <p className="text-[11px] text-amber-800 mt-0.5">
                            Você pode gerar o contrato padrão agora para preencher e ajustar cláusulas, valores e prazos.
                          </p>
                        </div>
                        {onCreateContractForStudent && (
                          <button
                            type="button"
                            onClick={handleCreateContractNow}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Gerar Contrato Agora</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-white border border-slate-200 rounded-2xl space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-indigo-600" />
                            <span>Informações Contratuais</span>
                          </h4>
                          {studentContracts.length > 1 && (
                            <p className="text-[11px] text-slate-500">
                              Selecione qual contrato deseja visualizar ou editar:
                            </p>
                          )}
                        </div>
                        {studentContracts.length > 1 && (
                          <select
                            value={selectedContract?.id || ''}
                            onChange={(e) => setSelectedContractId(e.target.value)}
                            className="border border-slate-300 rounded-lg px-3 py-1.5 font-semibold text-xs bg-white"
                          >
                            {studentContracts.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.contractNumber} ({c.status})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {isContractImmutable && selectedContract && (
                        <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-2 text-amber-950">
                            <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-bold text-xs">
                                Contrato assinado eletronicamente (GUIE SIGN) — documento protegido
                              </p>
                              <p className="text-[11px] text-amber-800">
                                Para alterar cláusulas/valores sem invalidar a assinatura original, gere uma nova versão editável.
                              </p>
                            </div>
                          </div>
                          {onCreateContractVersion && (
                            <button
                              type="button"
                              onClick={() => {
                                const cloned = onCreateContractVersion(
                                  selectedContract.id,
                                  'Secretaria'
                                );
                                if (cloned) {
                                  setSelectedContractId(cloned.id);
                                  toast.success(
                                    `Nova versão ${cloned.contractNumber} criada e liberada para edição!`
                                  );
                                }
                              }}
                              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shrink-0 transition"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              <span>Criar Nova Versão Editável</span>
                            </button>
                          )}
                        </div>
                      )}

                      <fieldset disabled={isContractImmutable} className="space-y-3.5 disabled:opacity-70">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Nº do Contrato
                            </label>
                            <input
                              type="text"
                              value={ctrNumber}
                              onChange={(e) => setCtrNumber(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">Status</label>
                            <select
                              value={ctrStatus}
                              onChange={(e) => setCtrStatus(e.target.value as Contract['status'])}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                            >
                              <option value="Pendente">Pendente</option>
                              <option value="Assinado">Assinado</option>
                              <option value="Rascunho">Rascunho</option>
                              <option value="Cancelado">Cancelado</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Data de Início
                            </label>
                            <input
                              type="date"
                              value={ctrStartDate}
                              onChange={(e) => {
                                const nextStart = e.target.value;
                                setCtrStartDate(nextStart);
                                setCtrEntryPaymentDate(nextStart);
                                syncEndDateFromInputs(nextStart, nextStart, ctrInstallments);
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Data de Término
                            </label>
                            <input
                              type="date"
                              value={ctrEndDate || calculatedCtrEndDate}
                              onChange={(e) => setCtrEndDate(e.target.value)}
                              title="Calculado automaticamente com base na data de entrada/início e quantidade de parcelas (ex.: 02/01/2026 + 24x = 02/01/2028)"
                              className="w-full border border-indigo-200 bg-indigo-50/60 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold text-indigo-900"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block font-semibold text-slate-700 mb-1">
                              Contratante / Responsável no Contrato
                            </label>
                            <input
                              type="text"
                              value={ctrResponsibleName}
                              onChange={(e) => setCtrResponsibleName(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              CPF / CNPJ Contratante
                            </label>
                            <input
                              type="text"
                              placeholder={STANDARD_PLACEHOLDERS.cpf}
                              value={ctrResponsibleCpf}
                              onChange={(e) => setCtrResponsibleCpf(maskCpfOrCnpj(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Dia Vencimento (Boleto)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={31}
                              value={ctrDueDay}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(31, Number(e.target.value || 1)));
                                setCtrDueDay(val);
                                setDueDay(val);
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Parcelas
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={ctrInstallments}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(60, Number(e.target.value || 1)));
                                setCtrInstallments(val);
                                syncEndDateFromInputs(
                                  ctrEntryPaymentDate,
                                  ctrStartDate,
                                  val
                                );
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Parcela
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrInstallmentValue}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setCtrInstallmentValue(val);
                                setMonthlyFee(val);
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Valor Total (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrTotalAmount}
                              onChange={(e) => setCtrTotalAmount(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleRecalcContractTotal}
                            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 rounded-lg font-semibold flex items-center justify-center gap-1 text-[11px] transition"
                            title="Recalcular Total (Matrícula + Parcelas × Valor)"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            <span>Recalcular</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Forma Pagamento
                            </label>
                            <select
                              value={ctrPaymentMethod}
                              onChange={(e) => setCtrPaymentMethod(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                            >
                              <option value="PIX">PIX</option>
                              <option value="Boleto">Boleto Bancário</option>
                              <option value="Cartão de Crédito">Cartão de Crédito</option>
                              <option value="Cartão de Débito">Cartão de Débito</option>
                              <option value="Dinheiro">Dinheiro</option>
                              <option value="Transferência">Transferência</option>
                            </select>
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Data de Entrada
                            </label>
                            <input
                              type="date"
                              value={ctrEntryPaymentDate || ctrStartDate}
                              onChange={(e) => {
                                const nextEntry = e.target.value;
                                setCtrEntryPaymentDate(nextEntry);
                                setCtrStartDate(nextEntry);
                                syncEndDateFromInputs(
                                  nextEntry,
                                  nextEntry,
                                  ctrInstallments
                                );
                              }}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Término das Parcelas ({ctrInstallments}ª)
                            </label>
                            <input
                              type="date"
                              readOnly
                              value={installmentSchedule.lastInstallmentDueDate || ctrEndDate || calculatedCtrEndDate}
                              title="Data de vencimento da última parcela (1ª parcela no mês seguinte à entrada; boletos podem fechar no mês de término do contrato)"
                              className="w-full border border-slate-300 bg-slate-50 rounded-lg p-2 outline-none font-mono font-semibold text-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Desc. Pontualidade (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={ctrPunctualityDiscount}
                              onChange={(e) => setCtrPunctualityDiscount(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-indigo-950">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                              <span>
                                <strong>1ª Parcela (mês seguinte):</strong>{' '}
                                <span className="font-mono font-bold">
                                  {formatDateBRL(installmentSchedule.firstInstallmentDueDate) || '—'}
                                </span>
                              </span>
                              <span>
                                <strong>Última Parcela ({ctrInstallments}ª • dia {ctrDueDay}):</strong>{' '}
                                <span className="font-mono font-bold">
                                  {formatDateBRL(installmentSchedule.lastInstallmentDueDate) || '—'}
                                </span>
                              </span>
                              <span>
                                <strong>Fim do Contrato:</strong>{' '}
                                <span className="font-mono font-bold">
                                  {formatDateBRL(ctrEndDate || calculatedCtrEndDate) || '—'}
                                </span>
                              </span>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-indigo-200/70">
                            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                              <Award className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                              <span>
                                Entrega do certificado liberada somente após o pagamento da última parcela.
                              </span>
                            </span>
                            {certificateRelease.hasBillets && (
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                  certificateRelease.canRelease
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                                }`}
                              >
                                {certificateRelease.canRelease
                                  ? `Parcelas quitadas (${certificateRelease.paidCount}/${certificateRelease.totalInstallments}) • Certificado Liberado`
                                  : `Aguardando quitação (${certificateRelease.paidCount}/${certificateRelease.totalInstallments} pagas)`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Taxa Adm. Boleto (R$)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={ctrAdminFee}
                              onChange={(e) => setCtrAdminFee(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Qtd. Apostilas
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={ctrWorkbooksCount}
                              onChange={(e) => setCtrWorkbooksCount(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Pgto. Material
                            </label>
                            <input
                              type="text"
                              value={ctrMaterialPaymentMethod}
                              onChange={(e) => setCtrMaterialPaymentMethod(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Parcelas Material
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={ctrMaterialInstallments}
                              onChange={(e) => setCtrMaterialInstallments(Number(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Consultor / Vendedor Responsável
                            </label>
                            <input
                              type="text"
                              value={ctrSellerName}
                              onChange={(e) => setCtrSellerName(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Representante Autorizado da Escola
                            </label>
                            <input
                              type="text"
                              value={ctrSchoolRepName}
                              onChange={(e) => setCtrSchoolRepName(e.target.value)}
                              className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Observações do Contrato
                          </label>
                          <textarea
                            rows={2}
                            value={ctrNotes}
                            onChange={(e) => setCtrNotes(e.target.value)}
                            className="w-full border border-slate-300 rounded-lg p-2 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </fieldset>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0">
              <div className="flex flex-wrap gap-1.5">
                {tabItems.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition ${
                      activeTab === tab.id
                        ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                        : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-200/70 rounded-xl font-medium transition text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl flex items-center space-x-1.5 transition shadow-sm text-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Todas Alterações</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {showPhotoModal && (
        <StudentPhotoModal
          currentPhoto={photoUrl}
          initialTab={photoModalTab}
          onSavePhoto={(newPhoto) => setPhotoUrl(newPhoto)}
          onClose={() => setShowPhotoModal(false)}
        />
      )}
    </>
  );
};
