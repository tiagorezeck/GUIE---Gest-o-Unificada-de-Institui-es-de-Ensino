import React, { useState, useEffect, useMemo } from 'react';
import {
  Course,
  ClassItem,
  Student,
  PreEnrollment,
  SchoolInfo,
  ContractTemplate,
  SchoolRepresentative,
  Contract,
  DefaultWitness,
  Colaborador,
  UserAccount,
  StudentCourseEnrollment,
  CourseStudyMode,
  CoursePackage,
} from '../../../types';
import {
  maskCPF,
  maskCpfOrCnpj,
  maskRG,
  maskPhone,
  maskCEP,
  maskUF,
  normalizeEmail,
  STANDARD_PLACEHOLDERS,
} from '../../../utils/masks';
import { fetchAddressByCep } from '../../../utils/cep';
import { StudentPhotoModal } from '../../estudante/StudentPhotoModal';
import { DigitalSignaturePad } from '../../shared/DigitalSignaturePad';
import {
  formatBRL,
  formatDateBRL,
  calculateInstallmentEndDate,
  calculateInstallmentScheduleDates,
  getEnrollmentFeeStatusInfo,
  buildDataReplacementMap,
  renderContractFromTemplate,
} from '../../../utils/contractEngine';
import {
  getEligibleConsultores,
  getEligibleSchoolRepresentatives,
  normalizeCourseEnrollmentStatuses,
  summarizeContractedCourses,
} from '../../../utils/staffHelpers';
import { sortClassesByWeekday, formatShortScheduleDays } from '../../../utils/classSorting';
import { INITIAL_CONTRACT_TEMPLATES, INITIAL_SCHOOL_INFO } from '../../../services/mockData';
import { useResolvedMediaUrl } from '../../../services/offlineStorage';
import { previewNextContractNumber, previewNextEnrollmentNumber } from '../../../services/store';
import {
  User,
  MapPin,
  Users,
  CreditCard,
  CheckCircle,
  ArrowRight,
  ArrowLeft,
  Search,
  Sparkles,
  Camera,
  Upload,
  QrCode,
  FileText,
  PenTool,
  ShieldCheck,
  Building2,
  Link as LinkIcon,
  Shuffle,
  Hash,
  FileCheck2,
  Clock,
  AlertTriangle,
  Award,
  Plus,
  Trash2,
  Lock,
  Layers,
  CalendarClock,
  Package,
  Percent,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  computeDiscountFromPrice,
  computePriceFromDiscount,
  resolvePackageSummary,
  roundCurrency,
} from '../../../utils/pricingHelpers';

interface Props {
  courses: Course[];
  coursePackages?: CoursePackage[];
  classes: ClassItem[];
  students?: Student[];
  contracts?: Contract[];
  schoolInfo?: SchoolInfo;
  contractTemplates?: ContractTemplate[];
  representatives?: SchoolRepresentative[];
  colaboradores?: Colaborador[];
  userAccounts?: UserAccount[];
  defaultWitnesses?: DefaultWitness[];
  onRandomizeWitnesses?: () => DefaultWitness[];
  initialPreEnrollment?: PreEnrollment | null;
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
  onSuccess: (newStudent: Student) => void;
  onSaveContract?: (contract: Contract) => void;
  onClearPreEnrollment?: () => void;
}

export const AddStudentTab: React.FC<Props> = ({
  courses,
  coursePackages = [],
  classes,
  students = [],
  contracts = [],
  schoolInfo,
  contractTemplates = [],
  representatives = [],
  colaboradores = [],
  userAccounts = [],
  defaultWitnesses = [],
  onRandomizeWitnesses,
  initialPreEnrollment,
  onAddStudent,
  onSuccess,
  onSaveContract,
  onClearPreEnrollment,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Contrato já assinado manualmente (legado / empresa já iniciada)
  const [alreadySignedContract, setAlreadySignedContract] = useState(false);
  const [manualEnrollmentNumber, setManualEnrollmentNumber] = useState('');
  const [manualContractNumber, setManualContractNumber] = useState('');
  const [generateBilletsForLegacy, setGenerateBilletsForLegacy] = useState(false);

  // Photo
  const [photoUrl, setPhotoUrl] = useState('');
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoModalTab, setPhotoModalTab] = useState<'webcam' | 'upload' | 'qrcode' | 'url'>('webcam');

  // Step 1: Personal
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [birthDate, setBirthDate] = useState('2005-01-01');
  const [gender, setGender] = useState<'Masculino' | 'Feminino' | 'Outro'>('Feminino');
  const [profession, setProfession] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Step 2: Address
  const [zip, setZip] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [loadingCep, setLoadingCep] = useState(false);
  const [cepAutoResolved, setCepAutoResolved] = useState(false);
  const [manualAddressEdit, setManualAddressEdit] = useState(true);
  const [cepMessage, setCepMessage] = useState<string | null>(null);
  const lastCepFetchedRef = React.useRef<string>('');
  const addressNumberInputRef = React.useRef<HTMLInputElement>(null);

  // Step 3: Parent
  const [parentName, setParentName] = useState('');
  const [parentCpf, setParentCpf] = useState('');
  const [parentRg, setParentRg] = useState('');
  const [parentProfession, setParentProfession] = useState('');
  const [parentBirthDate, setParentBirthDate] = useState('');
  const [relationship, setRelationship] = useState('Mãe');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [isSelfResponsible, setIsSelfResponsible] = useState(false);

  // Step 4: Enrollment, Multi-Course & Ficha de Matrícula Conditions
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id || '');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [enrolledCourses, setEnrolledCourses] = useState<StudentCourseEnrollment[]>(() => {
    const firstCourse = courses[0];
    if (!firstCourse) return [];
    const firstCls = classes.find((c) => c.courseId === firstCourse.id) || classes[0];
    const months = Math.max(1, Number(firstCourse.durationMonths || 12));
    const fee = Number(firstCourse.monthlyFee || 0);
    return [
      {
        id: 'enr-init-1',
        courseId: firstCourse.id,
        courseName: firstCourse.name,
        classId: firstCls?.id || '',
        className: firstCls?.name || '',
        initialModule: firstCourse.modules?.[0] || '',
        currentModule: firstCourse.modules?.[0] || '',
        mode: 'simultaneo',
        sequenceOrder: 1,
        status: 'Em andamento',
        scheduleDays: firstCls?.scheduleDays || [],
        scheduleTime: firstCls?.scheduleTime || '',
        room: firstCls?.room || '',
        durationMonths: months,
        monthlyFee: fee,
        totalCourseAmount: Number((months * fee).toFixed(2)),
        isPrimary: true,
      },
    ];
  });
  const [courseStudyMode, setCourseStudyMode] = useState<CourseStudyMode>('simultaneo');
  const [showAddCourseBox, setShowAddCourseBox] = useState(false);
  const [newCourseId, setNewCourseId] = useState(courses[0]?.id || '');
  const [newClassId, setNewClassId] = useState('');
  const [newInitialModule, setNewInitialModule] = useState('');
  const [newCourseMonths, setNewCourseMonths] = useState<number>(
    Math.max(1, Number(courses[0]?.durationMonths || 12))
  );
  const [newCourseFee, setNewCourseFee] = useState<number>(Number(courses[0]?.monthlyFee || 0));

  const [dueDay, setDueDay] = useState(10);
  const [enrollmentDate, setEnrollmentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [enrollmentFee, setEnrollmentFee] = useState(150);
  const [enrollmentDueDate, setEnrollmentDueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [enrollmentPaymentStatus, setEnrollmentPaymentStatus] = useState<'Pago' | 'Agendado'>('Agendado');
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [entryPaymentDate, setEntryPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [materialFee, setMaterialFee] = useState(0);
  const [workbooksCount, setWorkbooksCount] = useState(4);
  const [materialPaymentMethod, setMaterialPaymentMethod] = useState('Isento');
  const [materialInstallments, setMaterialInstallments] = useState(0);
  const [notes, setNotes] = useState('');

  // Pacote e Calculadora Bidirecional de Preço / Desconto
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [packageName, setPackageName] = useState('');
  const [customInstallmentsOverride, setCustomInstallmentsOverride] = useState<number | null>(null);
  const [baseInstallmentPrice, setBaseInstallmentPrice] = useState<number>(() =>
    roundCurrency(courses[0]?.monthlyFee || 0)
  );
  const [negotiatedInstallmentPrice, setNegotiatedInstallmentPrice] = useState<number>(() =>
    roundCurrency(courses[0]?.monthlyFee || 0)
  );
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>('');
  const [hasManualPriceEdit, setHasManualPriceEdit] = useState<boolean>(false);

  // Staff: Consultor (sempre em branco por padrão; apenas Comercial ou Diretor) & Representante (padrão Diretor; Diretor, Comercial ou Secretária)
  const consultorOptions = useMemo(
    () =>
      getEligibleConsultores({
        colaboradores,
        userAccounts,
        representatives,
        schoolInfo,
      }),
    [colaboradores, userAccounts, representatives, schoolInfo]
  );

  const representativePool = useMemo(
    () =>
      getEligibleSchoolRepresentatives({
        colaboradores,
        userAccounts,
        representatives,
        schoolInfo,
      }),
    [colaboradores, userAccounts, representatives, schoolInfo]
  );

  const [sellerName, setSellerName] = useState<string>('');
  const [schoolRepresentativeName, setSchoolRepresentativeName] = useState<string>(
    () => representativePool.defaultName || ''
  );

  useEffect(() => {
    if (!schoolRepresentativeName && representativePool.defaultName) {
      setSchoolRepresentativeName(representativePool.defaultName);
    }
  }, [representativePool.defaultName, schoolRepresentativeName]);

  // Step 5: Contract & Signatures
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('');
  const [schoolSignatureDataUrl, setSchoolSignatureDataUrl] = useState<string>('');
  const [witness1Id, setWitness1Id] = useState<string>(() => defaultWitnesses[0]?.id || '');
  const [witness2Id, setWitness2Id] = useState<string>(() => defaultWitnesses[1]?.id || '');
  const nextAutoEnrollmentPreview = useMemo(
    () => previewNextEnrollmentNumber(schoolInfo, students),
    [schoolInfo, students]
  );
  const [contractNumber] = useState(() =>
    schoolInfo?.contractSeqNext && schoolInfo.contractSeqNext > 0
      ? previewNextContractNumber(schoolInfo, contracts)
      : `CTR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
  );

  // Mirror student data to guardian whenever isSelfResponsible (+18) is active
  useEffect(() => {
    if (!isSelfResponsible) return;
    setParentName(name);
    setParentCpf(cpf);
    setParentBirthDate(birthDate);
    setRelationship('Próprio');
    setParentPhone(phone);
    setParentEmail(email);
  }, [isSelfResponsible, name, cpf, birthDate, phone, email]);

  // Ensure initial course is seeded if courses load after mount
  useEffect(() => {
    if (enrolledCourses.length === 0 && courses.length > 0) {
      const firstCourse = courses[0];
      const firstCls = classes.find((c) => c.courseId === firstCourse.id) || classes[0];
      const months = Math.max(1, Number(firstCourse.durationMonths || 12));
      const fee = Number(firstCourse.monthlyFee || 0);
      setSelectedCourseId(firstCourse.id);
      if (firstCls) setSelectedClassId(firstCls.id);
      setEnrolledCourses([
        {
          id: `enr-${Date.now()}`,
          courseId: firstCourse.id,
          courseName: firstCourse.name,
          classId: firstCls?.id || '',
          className: firstCls?.name || '',
          initialModule: firstCourse.modules?.[0] || '',
          currentModule: firstCourse.modules?.[0] || '',
          mode: courseStudyMode,
          sequenceOrder: 1,
          status: 'Em andamento',
          scheduleDays: firstCls?.scheduleDays || [],
          scheduleTime: firstCls?.scheduleTime || '',
          room: firstCls?.room || '',
          durationMonths: months,
          monthlyFee: fee,
          totalCourseAmount: Number((months * fee).toFixed(2)),
          isPrimary: true,
        },
      ]);
    }
  }, [courses, classes, enrolledCourses.length, courseStudyMode]);

  // Pre-fill from initialPreEnrollment
  useEffect(() => {
    if (initialPreEnrollment) {
      setName(initialPreEnrollment.studentName || '');
      setEmail(initialPreEnrollment.email || '');
      setPhone(maskPhone(initialPreEnrollment.phone || ''));
      if (initialPreEnrollment.birthDate) setBirthDate(initialPreEnrollment.birthDate);
      if (initialPreEnrollment.cpf) setCpf(maskCPF(initialPreEnrollment.cpf));
      if (initialPreEnrollment.comments) setNotes(`Pré-matrícula: ${initialPreEnrollment.comments}`);

      // Match course
      const matchedCourse = courses.find(
        (c) => c.name.toLowerCase() === initialPreEnrollment.courseName?.toLowerCase() || c.id === initialPreEnrollment.courseId
      );
      if (matchedCourse) {
        setSelectedCourseId(matchedCourse.id);
        const matchingClass = classes.find((cls) => cls.courseId === matchedCourse.id);
        if (matchingClass) setSelectedClassId(matchingClass.id);
        const months = Math.max(1, Number(matchedCourse.durationMonths || 12));
        const fee = Number(matchedCourse.monthlyFee || 0);
        setEnrolledCourses([
          {
            id: `enr-pre-${Date.now()}`,
            courseId: matchedCourse.id,
            courseName: matchedCourse.name,
            classId: matchingClass?.id || '',
            className: matchingClass?.name || '',
            initialModule: matchedCourse.modules?.[0] || '',
            currentModule: matchedCourse.modules?.[0] || '',
            mode: 'simultaneo',
            sequenceOrder: 1,
            status: 'Em andamento',
            scheduleDays: matchingClass?.scheduleDays || [],
            scheduleTime: matchingClass?.scheduleTime || '',
            room: matchingClass?.room || '',
            durationMonths: months,
            monthlyFee: fee,
            totalCourseAmount: Number((months * fee).toFixed(2)),
            isPrimary: true,
          },
        ]);
      }
    }
  }, [initialPreEnrollment, courses, classes]);

  const normalizedEnrolledCourses = useMemo(
    () => normalizeCourseEnrollmentStatuses(enrolledCourses),
    [enrolledCourses]
  );

  const courseSummary = useMemo(
    () => summarizeContractedCourses(normalizedEnrolledCourses),
    [normalizedEnrolledCourses]
  );

  const primaryEnrollment = useMemo(
    () =>
      normalizedEnrolledCourses.find((ec) => ec.status === 'Em andamento' && ec.isPrimary) ||
      normalizedEnrolledCourses.find((ec) => ec.status === 'Em andamento') ||
      normalizedEnrolledCourses[0],
    [normalizedEnrolledCourses]
  );

  const currentCourse =
    courses.find((c) => c.id === (primaryEnrollment?.courseId || selectedCourseId)) || courses[0];
  const chosenClass =
    classes.find((c) => c.id === (primaryEnrollment?.classId || selectedClassId)) ||
    classes.find((c) => c.courseId === currentCourse?.id) ||
    classes[0];

  const selectedRepOpt =
    representativePool.options.find((r) => r.name === schoolRepresentativeName) ||
    representativePool.options[0];
  const repName =
    schoolRepresentativeName ||
    selectedRepOpt?.name ||
    schoolInfo?.directorName ||
    '';

  const activeTemplate = useMemo(
    () => contractTemplates.find((t) => t.isDefault) || contractTemplates[0] || INITIAL_CONTRACT_TEMPLATES[0],
    [contractTemplates]
  );
  const effectiveSchoolInfo = schoolInfo || INITIAL_SCHOOL_INFO;
  const resolvedLogoUrl = useResolvedMediaUrl(effectiveSchoolInfo.logoUrl);

  const selectedWitnesses = useMemo(() => {
    const w1 = defaultWitnesses.find((w) => w.id === witness1Id) || defaultWitnesses[0];
    const w2 =
      defaultWitnesses.find((w) => w.id === witness2Id && w.id !== w1?.id) ||
      defaultWitnesses.find((w) => w.id !== w1?.id);
    return [w1, w2].filter(Boolean) as DefaultWitness[];
  }, [defaultWitnesses, witness1Id, witness2Id]);

  const enrollmentStatusInfo = useMemo(
    () =>
      getEnrollmentFeeStatusInfo({
        enrollmentPaymentStatus,
        enrollmentDueDate,
        enrollmentDate,
      }),
    [enrollmentPaymentStatus, enrollmentDueDate, enrollmentDate]
  );

  const courseCatalogInstallments = useMemo(() => {
    if (normalizedEnrolledCourses.length > 0) {
      return Math.max(1, courseSummary.totalDurationMonths);
    }
    return Math.max(1, Number(currentCourse?.durationMonths || 12));
  }, [normalizedEnrolledCourses.length, courseSummary.totalDurationMonths, currentCourse?.durationMonths]);

  const effectiveInstallments = useMemo(() => {
    if (customInstallmentsOverride !== null && customInstallmentsOverride > 0) {
      return Math.max(1, Math.min(72, Math.round(customInstallmentsOverride)));
    }
    return courseCatalogInstallments;
  }, [customInstallmentsOverride, courseCatalogInstallments]);

  const catalogMonthlySuggestion = useMemo(() => {
    if (normalizedEnrolledCourses.length > 1) {
      return effectiveInstallments > 0
        ? roundCurrency(courseSummary.totalTuitionAmount / effectiveInstallments)
        : 0;
    }
    if (normalizedEnrolledCourses.length === 1) {
      return roundCurrency(normalizedEnrolledCourses[0].monthlyFee || currentCourse?.monthlyFee || 0);
    }
    return roundCurrency(currentCourse?.monthlyFee || 0);
  }, [
    normalizedEnrolledCourses,
    courseSummary.totalTuitionAmount,
    effectiveInstallments,
    currentCourse?.monthlyFee,
  ]);

  useEffect(() => {
    if (!hasManualPriceEdit && !selectedPackageId) {
      setBaseInstallmentPrice(catalogMonthlySuggestion);
      setNegotiatedInstallmentPrice(catalogMonthlySuggestion);
      setDiscountPercent(0);
    }
  }, [catalogMonthlySuggestion, hasManualPriceEdit, selectedPackageId]);

  const effectiveInstallmentValue = useMemo(
    () => Math.max(0, roundCurrency(negotiatedInstallmentPrice)),
    [negotiatedInstallmentPrice]
  );

  const effectiveDiscountAmount = useMemo(
    () =>
      baseInstallmentPrice > effectiveInstallmentValue
        ? roundCurrency(baseInstallmentPrice - effectiveInstallmentValue)
        : 0,
    [baseInstallmentPrice, effectiveInstallmentValue]
  );

  const installmentSchedule = useMemo(() => {
    const startIso = entryPaymentDate || enrollmentDate || new Date().toISOString().split('T')[0];
    const clampedDueDay = Math.max(1, Math.min(31, Number(dueDay || 10)));
    return calculateInstallmentScheduleDates(startIso, effectiveInstallments, clampedDueDay);
  }, [entryPaymentDate, enrollmentDate, effectiveInstallments, dueDay]);

  const { renderedContractHtml, contractStartDate, contractEndDate, contractTotalAmount } = useMemo(() => {
    const startIso = entryPaymentDate || enrollmentDate || new Date().toISOString().split('T')[0];
    const clampedDueDay = Math.max(1, Math.min(31, Number(dueDay || 10)));
    const endIso =
      calculateInstallmentEndDate(startIso, effectiveInstallments) ||
      new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().split('T')[0];
    const coursesSubtotal = roundCurrency(effectiveInstallmentValue * effectiveInstallments);
    const totalAmt = Number(
      (coursesSubtotal + Math.max(0, Number(enrollmentFee || 0)) + Math.max(0, Number(materialFee || 0))).toFixed(2)
    );
    const targetClass = chosenClass || classes[0];

    const effectiveRespName = isSelfResponsible ? name || 'Contratante' : parentName || name || 'Contratante';
    const effectiveRespCpf = isSelfResponsible ? cpf || '000.000.000-00' : parentCpf || cpf || '000.000.000-00';

    const draftStudent: Student = {
      id: 'draft-student',
      enrollmentNumber: alreadySignedContract
        ? manualEnrollmentNumber.trim() || nextAutoEnrollmentPreview
        : nextAutoEnrollmentPreview,
      name: name || 'Aluno(a) em Cadastro',
      cpf: cpf || '000.000.000-00',
      rg: rg || '',
      birthDate,
      gender,
      profession: profession || 'Estudante',
      email,
      phone,
      address: {
        street,
        number,
        complement,
        neighborhood,
        city,
        state,
        zip,
      },
      parent: {
        name: effectiveRespName,
        cpf: effectiveRespCpf,
        rg: (isSelfResponsible ? rg : parentRg).trim() || undefined,
        profession: (isSelfResponsible ? profession : parentProfession).trim() || undefined,
        birthDate: (isSelfResponsible ? birthDate : parentBirthDate) || undefined,
        relationship: isSelfResponsible ? 'Próprio' : relationship,
        phone: (isSelfResponsible ? phone : parentPhone) || phone,
        email: (isSelfResponsible ? email : parentEmail) || email,
        isFinancialResponsible: !isSelfResponsible && !!parentName.trim(),
        isSelfResponsible,
      },
      classId: primaryEnrollment?.classId || targetClass?.id || '',
      className: primaryEnrollment?.className || targetClass?.name || 'Turma Regular',
      courseId: primaryEnrollment?.courseId || currentCourse?.id || '',
      courseName: primaryEnrollment?.courseName || currentCourse?.name || 'Curso Regular',
      currentModule: primaryEnrollment?.currentModule || primaryEnrollment?.initialModule || undefined,
      customScheduleDays: primaryEnrollment?.scheduleDays || targetClass?.scheduleDays,
      customScheduleTime: primaryEnrollment?.scheduleTime || targetClass?.scheduleTime,
      customRoom: primaryEnrollment?.room || targetClass?.room,
      enrolledCourses: normalizedEnrolledCourses,
      enrollmentDate: enrollmentDate || startIso,
      enrollmentFee: Number(enrollmentFee || 0),
      enrollmentDueDate: enrollmentDueDate || enrollmentDate || startIso,
      enrollmentPaymentStatus,
      materialFee: Math.max(0, Number(materialFee || 0)),
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
      baseMonthlyFee: baseInstallmentPrice > 0 ? baseInstallmentPrice : undefined,
      discountPercent: discountPercent > 0 ? discountPercent : undefined,
      discountReason: discountReason.trim() || undefined,
      monthlyFee: effectiveInstallmentValue,
      packageId: selectedPackageId || undefined,
      packageName: packageName.trim() || undefined,
      packageDurationMonths: effectiveInstallments,
      dueDay: clampedDueDay,
      status: 'Ativo',
      documents: [],
      academicHistory: [],
    };

    const dataMap = {
      schoolInfo: effectiveSchoolInfo,
      resolvedLogoUrl,
      student: draftStudent,
      classItem: targetClass,
      course: currentCourse,
      contractNumber,
      totalAmount: totalAmt,
      courseAmount: coursesSubtotal,
      enrollmentFee,
      enrollmentDueDate: enrollmentDueDate || startIso,
      enrollmentDate: startIso,
      installments: effectiveInstallments,
      installmentValue: effectiveInstallmentValue,
      dueDay: clampedDueDay,
      startDate: startIso,
      endDate: endIso,
      sellerName: sellerName.trim(),
      representative: selectedRepOpt?.representativeRef,
      schoolRepresentativeName: repName,
      contractedCourses: normalizedEnrolledCourses,
      courseDeliveryMode: courseSummary.deliveryMode,
      customCourseName: courseSummary.combinedCourseNames || currentCourse?.name,
      customClassName: courseSummary.combinedActiveClassNames || targetClass?.name,
      packageId: selectedPackageId || undefined,
      packageName: packageName.trim() || undefined,
      originalInstallmentValue: baseInstallmentPrice > 0 ? baseInstallmentPrice : undefined,
      discountPercent: discountPercent > 0 ? discountPercent : undefined,
      discountAmount: effectiveDiscountAmount > 0 ? effectiveDiscountAmount : undefined,
      discountReason: discountReason.trim() || undefined,
      studentProfession: profession || 'Estudante',
      paymentMethod,
      entryPaymentDate,
      administrativeFee: 0,
      punctualityDiscountPercent: 10,
      materialFee: Math.max(0, Number(materialFee || 0)),
      workbooksCount,
      materialPaymentMethod,
      materialInstallments,
    };

    const replacementMap = buildDataReplacementMap(dataMap);
    return {
      renderedContractHtml: renderContractFromTemplate(activeTemplate, replacementMap, dataMap),
      contractStartDate: startIso,
      contractEndDate: endIso,
      contractTotalAmount: totalAmt,
    };
  }, [
    effectiveSchoolInfo,
    activeTemplate,
    chosenClass,
    classes,
    currentCourse,
    contractNumber,
    name,
    cpf,
    rg,
    birthDate,
    gender,
    profession,
    email,
    phone,
    street,
    number,
    complement,
    neighborhood,
    city,
    state,
    zip,
    parentName,
    parentCpf,
    parentRg,
    parentProfession,
    parentBirthDate,
    relationship,
    parentPhone,
    parentEmail,
    isSelfResponsible,
    dueDay,
    enrollmentDate,
    enrollmentFee,
    enrollmentDueDate,
    enrollmentPaymentStatus,
    paymentMethod,
    entryPaymentDate,
    materialFee,
    workbooksCount,
    materialPaymentMethod,
    materialInstallments,
    sellerName,
    selectedRepOpt,
    repName,
    resolvedLogoUrl,
    alreadySignedContract,
    manualEnrollmentNumber,
    nextAutoEnrollmentPreview,
    normalizedEnrolledCourses,
    courseSummary,
    primaryEnrollment,
    effectiveInstallments,
    effectiveInstallmentValue,
    baseInstallmentPrice,
    discountPercent,
    effectiveDiscountAmount,
    discountReason,
    selectedPackageId,
    packageName,
  ]);

  // Handle self responsible
  const handleToggleSelfResponsible = (checked: boolean) => {
    setIsSelfResponsible(checked);
    if (checked) {
      setParentName(name);
      setParentCpf(cpf);
      setParentRg(rg);
      setParentProfession(profession);
      setParentBirthDate(birthDate);
      setRelationship('Próprio');
      setParentPhone(phone);
      setParentEmail(email);
    } else {
      setParentName('');
      setParentCpf('');
      setParentRg('');
      setParentProfession('');
      setParentBirthDate('');
      setRelationship('Mãe');
      setParentPhone('');
      setParentEmail('');
    }
  };

  // Multi-course handlers
  const handleChangeAllCourseModes = (nextMode: CourseStudyMode) => {
    setCourseStudyMode(nextMode);
    setEnrolledCourses((prev) =>
      normalizeCourseEnrollmentStatuses(
        prev.map((item, idx) => ({
          ...item,
          mode: nextMode,
          status:
            nextMode === 'simultaneo'
              ? item.status === 'Concluído'
                ? 'Concluído'
                : 'Em andamento'
              : idx === 0
              ? 'Em andamento'
              : 'Aguardando',
        }))
      )
    );
  };

  const handleUpdateCourseItem = (idx: number, patch: Partial<StudentCourseEnrollment>) => {
    setEnrolledCourses((prev) =>
      normalizeCourseEnrollmentStatuses(
        prev.map((item, i) => {
          if (i !== idx) return item;
          const updated = { ...item, ...patch };
          const months = Math.max(1, Number(updated.durationMonths || 12));
          const fee = Math.max(0, Number(updated.monthlyFee || 0));
          updated.totalCourseAmount = Number((months * fee).toFixed(2));
          return updated;
        })
      )
    );
  };

  const handleOpenAddCourseBox = () => {
    const unused = courses.find((c) => !normalizedEnrolledCourses.some((e) => e.courseId === c.id)) || courses[0];
    if (unused) {
      const cls = classes.find((c) => c.courseId === unused.id);
      setNewCourseId(unused.id);
      setNewClassId(cls?.id || '');
      setNewInitialModule(unused.modules?.[0] || '');
      setNewCourseMonths(Math.max(1, Number(unused.durationMonths || 12)));
      setNewCourseFee(Number(unused.monthlyFee || 0));
    }
    setShowAddCourseBox(true);
  };

  const handleConfirmAddCourse = () => {
    const courseObj = courses.find((c) => c.id === newCourseId) || courses[0];
    if (!courseObj) {
      toast.error('Cadastre pelo menos um curso em Configurações da Escola.');
      return;
    }
    const clsObj = classes.find((c) => c.id === newClassId) || classes.find((c) => c.courseId === courseObj.id);
    const months = Math.max(1, Number(newCourseMonths || courseObj.durationMonths || 12));
    const fee = Math.max(0, Number(newCourseFee ?? courseObj.monthlyFee ?? 0));
    const entry: StudentCourseEnrollment = {
      id: `enr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      courseId: courseObj.id,
      courseName: courseObj.name,
      classId: clsObj?.id || '',
      className: clsObj?.name || '',
      initialModule: newInitialModule || courseObj.modules?.[0] || '',
      currentModule: newInitialModule || courseObj.modules?.[0] || '',
      mode: courseStudyMode,
      sequenceOrder: normalizedEnrolledCourses.length + 1,
      status: courseStudyMode === 'simultaneo' ? 'Em andamento' : 'Aguardando',
      scheduleDays: clsObj?.scheduleDays || [],
      scheduleTime: clsObj?.scheduleTime || '',
      room: clsObj?.room || '',
      durationMonths: months,
      monthlyFee: fee,
      totalCourseAmount: Number((months * fee).toFixed(2)),
      isPrimary: normalizedEnrolledCourses.length === 0,
    };
    setEnrolledCourses((prev) => normalizeCourseEnrollmentStatuses([...prev, entry]));
    setShowAddCourseBox(false);
    toast.success(`Curso "${courseObj.name}" adicionado à matrícula!`);
  };

  const handleRemoveCourseItem = (idx: number) => {
    if (normalizedEnrolledCourses.length <= 1) {
      toast.info('O aluno precisa ter pelo menos 1 curso vinculado.');
      return;
    }
    setEnrolledCourses((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((c) => c.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return normalizeCourseEnrollmentStatuses(next);
    });
  };

  // Aplicar Pacote de Cursos (ex: Aluno Nota 10 -> Informática + ADM com 24 meses e mensalidade do pacote)
  const handleSelectPackage = (pkgId: string) => {
    if (!pkgId) {
      setSelectedPackageId('');
      setPackageName('');
      setCustomInstallmentsOverride(null);
      setHasManualPriceEdit(false);
      return;
    }
    const pkg = coursePackages.find((p) => p.id === pkgId);
    if (!pkg) return;
    const summary = resolvePackageSummary(pkg, courses);
    const pkgMode: CourseStudyMode = pkg.deliveryMode || 'simultaneo';
    const nextCourses: StudentCourseEnrollment[] = pkg.items.map((item, idx) => {
      const catCourse = courses.find((c) => c.id === item.courseId);
      const matchedCls = classes.find(
        (cl) => cl.courseId === item.courseId || (catCourse && cl.courseId === catCourse.id)
      );
      const months = Math.max(1, Number(item.durationMonths || catCourse?.durationMonths || 12));
      const fee = Math.max(0, Number(item.monthlyFee ?? catCourse?.monthlyFee ?? 0));
      return {
        id: `enr-pkg-${Date.now()}-${idx}`,
        courseId: item.courseId,
        courseName: item.courseName || catCourse?.name || 'Curso',
        classId: matchedCls?.id || '',
        className: matchedCls?.name || '',
        initialModule: catCourse?.modules?.[0] || '',
        currentModule: catCourse?.modules?.[0] || '',
        mode: pkgMode,
        sequenceOrder: idx + 1,
        status: pkgMode === 'simultaneo' || idx === 0 ? 'Em andamento' : 'Aguardando',
        scheduleDays: matchedCls?.scheduleDays || [],
        scheduleTime: matchedCls?.scheduleTime || '',
        room: matchedCls?.room || '',
        durationMonths: months,
        monthlyFee: fee,
        totalCourseAmount: Number((months * fee).toFixed(2)),
        isPrimary: idx === 0,
      };
    });
    setSelectedPackageId(pkg.id);
    setPackageName(pkg.name);
    setCourseStudyMode(pkgMode);
    setEnrolledCourses(normalizeCourseEnrollmentStatuses(nextCourses));
    setCustomInstallmentsOverride(summary.effectiveMonths);
    setBaseInstallmentPrice(summary.effectiveMonthlyFee);
    setNegotiatedInstallmentPrice(summary.effectiveMonthlyFee);
    setDiscountPercent(0);
    setHasManualPriceEdit(true);
    toast.success(
      `Pacote "${pkg.name}" aplicado: ${summary.effectiveMonths} meses • ${formatBRL(summary.effectiveMonthlyFee)}/mês. Selecione as turmas de cada curso.`
    );
  };

  // Calculadora bidirecional de preço e desconto comercial
  const handleBasePriceChange = (val: number) => {
    const safeBase = Math.max(0, roundCurrency(val));
    setHasManualPriceEdit(true);
    setBaseInstallmentPrice(safeBase);
    if (discountPercent > 0) {
      const calc = computePriceFromDiscount(safeBase, discountPercent);
      setNegotiatedInstallmentPrice(calc.negotiatedPrice);
    } else {
      setNegotiatedInstallmentPrice(safeBase);
    }
  };

  const handleNegotiatedPriceChange = (val: number) => {
    const safePrice = Math.max(0, roundCurrency(val));
    setHasManualPriceEdit(true);
    const effectiveBase = baseInstallmentPrice > 0 ? baseInstallmentPrice : safePrice;
    if (baseInstallmentPrice <= 0 && safePrice > 0) {
      setBaseInstallmentPrice(safePrice);
    }
    const calc = computeDiscountFromPrice(effectiveBase, safePrice);
    setNegotiatedInstallmentPrice(calc.negotiatedPrice);
    setDiscountPercent(calc.discountPercent);
  };

  const handleDiscountPercentChange = (pct: number) => {
    const safePct = Math.max(0, Math.min(100, Number(pct || 0)));
    setHasManualPriceEdit(true);
    const effectiveBase = baseInstallmentPrice > 0 ? baseInstallmentPrice : negotiatedInstallmentPrice;
    if (baseInstallmentPrice <= 0 && effectiveBase > 0) {
      setBaseInstallmentPrice(effectiveBase);
    }
    const calc = computePriceFromDiscount(effectiveBase, safePct);
    setDiscountPercent(calc.discountPercent);
    setNegotiatedInstallmentPrice(calc.negotiatedPrice);
  };

  // Quick ViaCEP lookup (auto & manual)
  const handleSearchCep = async (rawCepVal?: string, isAuto = false) => {
    const cleanZip = (rawCepVal ?? zip).replace(/\D/g, '');
    if (cleanZip.length !== 8) {
      if (!isAuto) toast.error('Informe os 8 dígitos do CEP para buscar.');
      return;
    }
    if (isAuto && lastCepFetchedRef.current === cleanZip) return;
    lastCepFetchedRef.current = cleanZip;

    setLoadingCep(true);
    setCepMessage(null);
    const res = await fetchAddressByCep(cleanZip);
    setLoadingCep(false);

    if (res.found) {
      setZip(res.cep);
      if (res.street) setStreet(res.street);
      if (res.neighborhood) setNeighborhood(res.neighborhood);
      if (res.city) setCity(res.city);
      if (res.state) setState(res.state);
      if (res.complement && !complement) setComplement(res.complement);

      const hasFullStreet = Boolean(res.street && res.city && res.state);
      setCepAutoResolved(true);
      setManualAddressEdit(!hasFullStreet);
      setCepMessage(
        hasFullStreet
          ? 'Endereço preenchido pelo CEP! Informe apenas Número e Complemento (ou edite manualmente se precisar).'
          : 'CEP geral localizado. Complete Rua/Bairro manualmente e informe Número.'
      );
      setTimeout(() => {
        addressNumberInputRef.current?.focus();
      }, 60);
    } else {
      setCepAutoResolved(false);
      setManualAddressEdit(true);
      setCepMessage(res.error || 'CEP não encontrado. Preencha manualmente.');
      if (!isAuto) {
        toast.warning(res.error || 'CEP não encontrado. Preencha manualmente.');
      }
    }
  };

  const handleZipInputChange = (val: string) => {
    const masked = maskCEP(val);
    setZip(masked);
    const digits = masked.replace(/\D/g, '');
    if (digits.length === 8) {
      void handleSearchCep(masked, true);
    } else {
      lastCepFetchedRef.current = '';
      if (cepAutoResolved) {
        setCepAutoResolved(false);
        setManualAddressEdit(true);
        setCepMessage(null);
      }
    }
  };

  const handleFinishWithContract = () => {
    const targetClass = chosenClass || classes[0];
    if (!name.trim() || !phone.trim()) {
      toast.error('Preencha pelo menos o nome completo e o telefone do aluno.');
      setStep(1);
      return;
    }
    if (normalizedEnrolledCourses.length === 0 && (!targetClass || !currentCourse)) {
      toast.error('Adicione pelo menos um curso e turma antes de concluir a matrícula.');
      setStep(4);
      return;
    }
    if (alreadySignedContract) {
      if (!manualEnrollmentNumber.trim()) {
        toast.error('Informe o Número da Matrícula já existente deste aluno.');
        return;
      }
      if (!manualContractNumber.trim()) {
        toast.error('Informe o Número do Contrato já assinado manualmente.');
        return;
      }
    }

    const clampedDueDay = Math.max(1, Math.min(31, Number(dueDay || 10)));
    const effectiveContractNumber = alreadySignedContract
      ? manualContractNumber.trim()
      : contractNumber;

    const effectiveRespName = isSelfResponsible ? name.trim() : parentName.trim() || name.trim();
    const effectiveRespCpf = isSelfResponsible ? cpf.trim() : (parentCpf || cpf).trim();
    const combinedCourseName =
      courseSummary.combinedCourseNames || currentCourse?.name || 'Curso Regular';
    const combinedClassName =
      courseSummary.combinedActiveClassNames || targetClass?.name || 'Turma Regular';

    // 1. Create Student
    const student = onAddStudent(
      {
        enrollmentNumber: alreadySignedContract ? manualEnrollmentNumber.trim() : undefined,
        name: name.trim(),
        cpf: cpf.trim(),
        rg: rg.trim(),
        birthDate,
        gender,
        profession: profession || undefined,
        email,
        phone,
        photoUrl: photoUrl || undefined,
        address: {
          street,
          number,
          complement,
          neighborhood,
          city,
          state,
          zip,
        },
        parent: {
          name: effectiveRespName,
          cpf: effectiveRespCpf,
          rg: (isSelfResponsible ? rg : parentRg).trim() || undefined,
          profession: (isSelfResponsible ? profession : parentProfession).trim() || undefined,
          birthDate: (isSelfResponsible ? birthDate : parentBirthDate) || undefined,
          relationship: isSelfResponsible ? 'Próprio' : relationship,
          phone: (isSelfResponsible ? phone : parentPhone) || phone,
          email: (isSelfResponsible ? email : parentEmail) || email,
          isFinancialResponsible: !isSelfResponsible && !!parentName.trim(),
          isSelfResponsible,
        },
        classId: primaryEnrollment?.classId || targetClass?.id || '',
        className: primaryEnrollment?.className || targetClass?.name || 'Turma Regular',
        courseId: primaryEnrollment?.courseId || currentCourse?.id || '',
        courseName: primaryEnrollment?.courseName || currentCourse?.name || 'Curso Regular',
        currentModule: primaryEnrollment?.currentModule || primaryEnrollment?.initialModule || undefined,
        customScheduleDays: primaryEnrollment?.scheduleDays || targetClass?.scheduleDays,
        customScheduleTime: primaryEnrollment?.scheduleTime || targetClass?.scheduleTime,
        customRoom: primaryEnrollment?.room || targetClass?.room,
        enrolledCourses: normalizedEnrolledCourses,
        enrollmentDate: enrollmentDate || contractStartDate,
        enrollmentFee: Number(enrollmentFee || 0),
        enrollmentDueDate: enrollmentDueDate || enrollmentDate || contractStartDate,
        enrollmentPaymentStatus,
        enrollmentPaidDate:
          enrollmentPaymentStatus === 'Pago'
            ? new Date().toISOString().split('T')[0]
            : undefined,
        materialFee: Math.max(0, Number(materialFee || 0)),
        workbooksCount,
        materialPaymentMethod,
        materialInstallments,
        baseMonthlyFee: baseInstallmentPrice > 0 ? baseInstallmentPrice : undefined,
        discountPercent: discountPercent > 0 ? discountPercent : undefined,
        discountReason: discountReason.trim() || undefined,
        monthlyFee: effectiveInstallmentValue,
        packageId: selectedPackageId || undefined,
        packageName: packageName.trim() || undefined,
        packageDurationMonths: effectiveInstallments,
        dueDay: clampedDueDay,
        status: 'Ativo',
        notes,
        documents: [
          {
            id: 'doc-' + Date.now(),
            name: alreadySignedContract
              ? `Contrato Assinado Manualmente (#${effectiveContractNumber})`
              : `Contrato de Prestação de Serviços Educacionais (#${effectiveContractNumber})`,
            type: alreadySignedContract ? 'Físico / Legado' : 'Digital',
            uploadDate: alreadySignedContract ? entryPaymentDate || contractStartDate : contractStartDate,
            status: 'Entregue',
          },
        ],
      },
      {
        skipAutoContract: Boolean(onSaveContract),
        skipAutoBillets: alreadySignedContract ? !generateBilletsForLegacy : false,
        installments: effectiveInstallments,
        installmentValueOverride: effectiveInstallmentValue,
        originalInstallmentValue: baseInstallmentPrice > 0 ? baseInstallmentPrice : undefined,
        discountPercent: discountPercent > 0 ? discountPercent : undefined,
        discountAmount: effectiveDiscountAmount > 0 ? effectiveDiscountAmount : undefined,
        discountReason: discountReason.trim() || undefined,
        packageId: selectedPackageId || undefined,
        packageName: packageName.trim() || undefined,
        enrollmentFee: Number(enrollmentFee || 0),
        enrollmentPaymentStatus,
        materialFee: Math.max(0, Number(materialFee || 0)),
        workbooksCount,
        materialPaymentMethod,
        materialInstallments,
        entryPaymentDate: entryPaymentDate || contractStartDate,
        paymentMethod,
        sellerName: sellerName.trim(),
        schoolRepresentativeName: repName,
        contractedCourses: normalizedEnrolledCourses,
        totalAmountOverride: contractTotalAmount,
      }
    );

    // 2. Save Official Single Contract
    if (onSaveContract) {
      if (alreadySignedContract) {
        const manualContract: Contract = {
          id: 'ctr-' + Date.now(),
          contractNumber: effectiveContractNumber,
          studentId: student.id,
          studentName: student.name,
          studentCpf: student.cpf,
          responsibleName: effectiveRespName,
          responsibleCpf: effectiveRespCpf,
          courseName: combinedCourseName,
          className: combinedClassName,
          packageId: selectedPackageId || undefined,
          packageName: packageName.trim() || undefined,
          contractedCourses: normalizedEnrolledCourses,
          courseDeliveryMode: courseSummary.deliveryMode,
          sellerName: sellerName.trim(),
          schoolRepresentativeName: repName,
          totalAmount: contractTotalAmount,
          originalInstallmentValue: baseInstallmentPrice > 0 ? baseInstallmentPrice : undefined,
          discountPercent: discountPercent > 0 ? discountPercent : undefined,
          discountAmount: effectiveDiscountAmount > 0 ? effectiveDiscountAmount : undefined,
          discountReason: discountReason.trim() || undefined,
          enrollmentFee,
          enrollmentDueDate: enrollmentDueDate || enrollmentDate || contractStartDate,
          enrollmentPaymentStatus,
          installments: effectiveInstallments,
          installmentValue: effectiveInstallmentValue,
          dueDay: clampedDueDay,
          studentProfession: profession || 'Estudante',
          paymentMethod,
          entryPaymentDate,
          administrativeFee: 0,
          punctualityDiscountPercent: 10,
          materialFee: Math.max(0, Number(materialFee || 0)),
          workbooksCount,
          materialPaymentMethod,
          materialInstallments,
          startDate: entryPaymentDate || contractStartDate,
          endDate: contractEndDate,
          status: 'Assinado',
          manualSigned: true,
          isLockedSigned: false,
          renderedText: undefined,
          signedByName: effectiveRespName,
          signedAt: entryPaymentDate || contractStartDate,
          notes: notes
            ? `${notes} • Contrato físico já assinado manualmente.`
            : 'Contrato físico já assinado manualmente (dispensa geração de modelo no sistema).',
          createdAt: new Date().toISOString(),
          createdBy: 'Secretaria / Legado',
        };
        onSaveContract(manualContract);
      } else {
        const isSigned = !!signatureDataUrl;
        const contractData: Contract = {
          id: 'ctr-' + Date.now(),
          contractNumber: effectiveContractNumber,
          studentId: student.id,
          studentName: student.name,
          studentCpf: student.cpf,
          responsibleName: effectiveRespName,
          responsibleCpf: effectiveRespCpf,
          courseName: combinedCourseName,
          className: combinedClassName,
          packageId: selectedPackageId || undefined,
          packageName: packageName.trim() || undefined,
          contractedCourses: normalizedEnrolledCourses,
          courseDeliveryMode: courseSummary.deliveryMode,
          sellerName: sellerName.trim(),
          schoolRepresentativeName: repName,
          totalAmount: contractTotalAmount,
          originalInstallmentValue: baseInstallmentPrice > 0 ? baseInstallmentPrice : undefined,
          discountPercent: discountPercent > 0 ? discountPercent : undefined,
          discountAmount: effectiveDiscountAmount > 0 ? effectiveDiscountAmount : undefined,
          discountReason: discountReason.trim() || undefined,
          enrollmentFee,
          enrollmentDueDate: enrollmentDueDate || enrollmentDate || contractStartDate,
          enrollmentPaymentStatus,
          installments: effectiveInstallments,
          installmentValue: effectiveInstallmentValue,
          dueDay: clampedDueDay,
          studentProfession: profession || 'Estudante',
          paymentMethod,
          entryPaymentDate,
          administrativeFee: 0,
          punctualityDiscountPercent: 10,
          materialFee: Math.max(0, Number(materialFee || 0)),
          workbooksCount,
          materialPaymentMethod,
          materialInstallments,
          startDate: contractStartDate,
          endDate: contractEndDate,
          status: isSigned ? 'Assinado' : 'Pendente',
          templateId: activeTemplate.id,
          templateVersion: activeTemplate.version,
          documentVersion: 1,
          renderedText: isSigned ? renderedContractHtml : undefined,
          signatureDataUrl: signatureDataUrl || undefined,
          signedByName: isSigned ? effectiveRespName : undefined,
          signedAt: signatureDataUrl ? new Date().toISOString() : undefined,
          schoolSignatureDataUrl: schoolSignatureDataUrl || undefined,
          schoolSignedByName: schoolSignatureDataUrl ? repName : undefined,
          schoolSignedAt: schoolSignatureDataUrl ? new Date().toISOString() : undefined,
          selectedWitnessIds: selectedWitnesses.map((w) => w.id),
          witnessSnapshots: selectedWitnesses.map((w) => ({
            id: w.id,
            name: w.name,
            cpf: w.cpf,
            signatureDataUrl: w.signatureDataUrl,
          })),
          createdAt: new Date().toISOString(),
          createdBy: 'Secretaria / Matrícula',
        };

        onSaveContract(contractData);
      }
    }

    if (onClearPreEnrollment) {
      onClearPreEnrollment();
    }

    toast.success(
      alreadySignedContract
        ? `Aluno ${student.name} (Matrícula ${student.enrollmentNumber}) cadastrado com contrato nº ${effectiveContractNumber} marcado como assinado!`
        : `Matrícula ${student.enrollmentNumber} de ${student.name} concluída com sucesso e contrato gerado!`
    );
    onSuccess(student);
  };

  return (
    <div className="w-full space-y-6">
      {/* Banner if converting pre-enrollment */}
      {initialPreEnrollment && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-emerald-600 text-white rounded-xl">
              <Sparkles className="w-5 h-5" />
            </span>
            <div>
              <p className="font-bold text-emerald-950 text-sm">
                Efetivação de Pré-Matrícula Online
              </p>
              <p className="text-xs text-emerald-800">
                Os dados de <strong>{initialPreEnrollment.studentName}</strong> foram pré-carregados automaticamente. Revise, tire a foto e assine o contrato.
              </p>
            </div>
          </div>
          {onClearPreEnrollment && (
            <button
              onClick={onClearPreEnrollment}
              className="text-xs text-emerald-700 hover:text-emerald-900 font-semibold underline"
            >
              Limpar dados
            </button>
          )}
        </div>
      )}

      {/* Wizard Header */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200">
        <h2 className="text-xl font-bold text-slate-900">
          Formulário de Matrícula de Aluno
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Cadastre dados pessoais, tire a foto do aluno, configure curso e assine o contrato digitalmente.
        </p>

        {/* Stepper Progress (4 or 5 Steps depending on alreadySignedContract) */}
        <div
          className={`grid grid-cols-2 ${
            alreadySignedContract ? 'md:grid-cols-4' : 'md:grid-cols-5'
          } gap-2.5 mt-5`}
        >
          {[
            { num: 1, label: '1. Pessoais & Foto', icon: User },
            { num: 2, label: '2. Endereço', icon: MapPin },
            { num: 3, label: '3. Responsável', icon: Users },
            {
              num: 4,
              label: alreadySignedContract ? '4. Matrícula & Finalizar' : '4. Matrícula',
              icon: CreditCard,
            },
            ...(!alreadySignedContract
              ? [{ num: 5, label: '5. Contrato & Assinatura', icon: PenTool }]
              : []),
          ].map((s) => {
            const Icon = s.icon;
            const isCurrent = step === s.num;
            const isPast = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num as any)}
                className={`py-3 px-2 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 transition ${
                  isCurrent
                    ? 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-500/30'
                    : isPast
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Form Card */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xs border border-slate-200">
        {/* STEP 1: DADOS PESSOAIS & FOTO */}
        {step === 1 && (
          <div className="space-y-6 text-xs animate-in fade-in">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b">
              Etapa 1: Dados Pessoais, Matrícula e Foto do Aluno
            </h3>

            {/* BLOCO: CONTRATO JÁ ASSINADO MANUALMENTE & NÚMERO DE MATRÍCULA */}
            <div
              className={`p-4 rounded-2xl border transition ${
                alreadySignedContract
                  ? 'bg-emerald-50/70 border-emerald-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-start sm:items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={alreadySignedContract}
                    onChange={(e) => {
                      setAlreadySignedContract(e.target.checked);
                    }}
                    className="mt-0.5 sm:mt-0 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <div>
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-emerald-600" />
                      Contrato já assinado manualmente (aluno legado / matrícula já existente)
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {alreadySignedContract
                        ? 'Modo legado ativo: informe o nº de matrícula e o nº do contrato assinado. O sistema não abrirá a tela de contrato digital.'
                        : 'Aluno novo: deixe desmarcado para gerar a matrícula na sequência automática e seguir até a assinatura do contrato.'}
                    </p>
                  </div>
                </label>

                {!alreadySignedContract && (
                  <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl flex items-center gap-2 shrink-0">
                    <Hash className="w-3.5 h-3.5 text-indigo-600" />
                    <div className="text-[11px]">
                      <span className="text-slate-400">Próx. Matrícula Automática: </span>
                      <strong className="font-mono text-indigo-700">{nextAutoEnrollmentPreview}</strong>
                    </div>
                  </div>
                )}
              </div>

              {alreadySignedContract && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 pt-3 border-t border-emerald-200">
                  <div>
                    <label className="block font-bold text-emerald-950 mb-1">
                      Número da Matrícula (Já Existente) *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: 0145 ou MAT-0145"
                      value={manualEnrollmentNumber}
                      onChange={(e) => setManualEnrollmentNumber(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-emerald-950 mb-1">
                      Número do Contrato Já Assinado *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: CTR-2025-0145 ou 0145"
                      value={manualContractNumber}
                      onChange={(e) => setManualContractNumber(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* FOTO DO ALUNO CARD */}
            <div className="p-5 bg-gradient-to-r from-indigo-50 via-slate-50 to-indigo-50/40 rounded-2xl border border-indigo-100 flex flex-col sm:flex-row items-center gap-5">
              <div className="relative group shrink-0">
                <div className="w-28 h-28 rounded-full border-4 border-white shadow-md overflow-hidden bg-slate-200 flex items-center justify-center">
                  {photoUrl ? (
                    <img src={photoUrl} alt="Foto do Aluno" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-10 h-10 text-slate-400 group-hover:scale-110 transition duration-200" />
                  )}
                </div>
                {photoUrl && (
                  <span className="absolute bottom-1 right-1 p-1 bg-emerald-600 text-white rounded-full shadow-xs">
                    <CheckCircle className="w-4 h-4" />
                  </span>
                )}
              </div>

              <div className="space-y-2 text-center sm:text-left flex-1">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h4 className="font-bold text-slate-900 text-sm">Foto de Identificação do Aluno</h4>
                  {photoUrl ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Foto Anexada
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                      Recomendado
                    </span>
                  )}
                </div>
                <p className="text-slate-600 text-xs">
                  Abra a webcam ao vivo do computador, use a câmera do celular/tablet, selecione um arquivo ou informe uma URL.
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('webcam');
                      setShowPhotoModal(true);
                    }}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Tirar Foto (Webcam ao Vivo)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('url');
                      setShowPhotoModal(true);
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <LinkIcon className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Usar URL / Link</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('upload');
                      setShowPhotoModal(true);
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-500" />
                    <span>Upload Arquivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoModalTab('qrcode');
                      setShowPhotoModal(true);
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Celular (QR)</span>
                  </button>

                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="text-xs text-rose-600 hover:underline px-2"
                    >
                      Remover foto
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Nome Completo do Aluno *
                </label>
                <input
                  type="text"
                  placeholder="Ex: Gabriel Moreira da Silva"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Data de Nascimento *
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CPF do Aluno *</label>
                <input
                  type="text"
                  placeholder="000.000.000-00"
                  value={cpf}
                  onChange={(e) => setCpf(maskCPF(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">RG</label>
                <input
                  type="text"
                  placeholder="00.000.000-0"
                  value={rg}
                  onChange={(e) => setRg(maskRG(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Sexo / Gênero</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as any)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="Feminino">Feminino</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Profissão (Ficha de Matrícula)</label>
                <input
                  type="text"
                  placeholder="Ex: Estudante, Auxiliar Administrativo..."
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">E-mail</label>
                <input
                  type="email"
                  placeholder={STANDARD_PLACEHOLDERS.email}
                  value={email}
                  onChange={(e) => setEmail(normalizeEmail(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Contato / WhatsApp *</label>
                <input
                  type="tel"
                  placeholder={STANDARD_PLACEHOLDERS.phone}
                  value={phone}
                  onChange={(e) => setPhone(maskPhone(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="button"
                disabled={!name || !phone}
                onClick={() => setStep(2)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-semibold flex items-center space-x-2 transition"
              >
                <span>Avançar para Endereço</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: ENDEREÇO */}
        {step === 2 && (
          <div className="space-y-4 text-xs animate-in fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
              <h3 className="font-bold text-sm text-slate-900">
                Etapa 2: Endereço Residencial (Busca por CEP)
              </h3>
              {cepAutoResolved && (
                <button
                  type="button"
                  onClick={() => setManualAddressEdit((prev) => !prev)}
                  className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 rounded-lg font-bold text-[11px] transition"
                >
                  {manualAddressEdit
                    ? 'Fixar endereço do CEP'
                    : 'Não é esse endereço? Editar manualmente'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CEP</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={STANDARD_PLACEHOLDERS.cep}
                    value={zip}
                    onChange={(e) => handleZipInputChange(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => handleSearchCep(zip, false)}
                    disabled={loadingCep}
                    className="px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg text-white flex items-center justify-center gap-1 font-bold transition"
                    title="Buscar CEP"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {cepAutoResolved && !manualAddressEdit ? (
                <div className="sm:col-span-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                      Localizado pelo CEP {zip}
                    </span>
                    <p className="font-bold text-slate-900">
                      {street || 'Logradouro geral'} — {neighborhood || 'Centro'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {city} - {state}
                    </p>
                  </div>
                  <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                </div>
              ) : (
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Rua / Logradouro</label>
                  <input
                    type="text"
                    placeholder="Ex: Rua das Flores"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              )}
            </div>

            {cepMessage && (
              <p className="text-[11px] font-medium text-indigo-900 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-1.5">
                {cepMessage}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Número *</label>
                <input
                  ref={addressNumberInputRef}
                  type="text"
                  placeholder="Ex: 120"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">Complemento</label>
                <input
                  type="text"
                  placeholder="Apto, Casa, Bloco..."
                  value={complement}
                  onChange={(e) => setComplement(e.target.value)}
                  className="w-full border border-indigo-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {manualAddressEdit && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Bairro</label>
                    <input
                      type="text"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Cidade / UF</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-3/4 border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
                        required
                      />
                      <input
                        type="text"
                        maxLength={2}
                        placeholder={STANDARD_PLACEHOLDERS.uf}
                        value={state}
                        onChange={(e) => setState(maskUF(e.target.value))}
                        className="w-1/4 border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 uppercase text-center font-bold"
                        required
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-2 transition"
              >
                <span>Avançar para Responsável</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: RESPONSÁVEL LEGAL / FINANCEIRO */}
        {step === 3 && (
          <div className="space-y-4 text-xs animate-in fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
              <h3 className="font-bold text-sm text-slate-900">
                Etapa 3: Responsável Legal e Financeiro
              </h3>
              <label className="flex items-center space-x-2 text-indigo-700 font-bold cursor-pointer bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200">
                <input
                  type="checkbox"
                  checked={isSelfResponsible}
                  onChange={(e) => handleToggleSelfResponsible(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>O aluno é o próprio responsável (+18)</span>
              </label>
            </div>

            {isSelfResponsible && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 text-emerald-900">
                <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-[11px]">
                  <strong>Responsável próprio (+18) ativo:</strong> Os campos de responsável separado ficam invalidados e o sistema utiliza automaticamente os dados do próprio aluno (<strong>{name || 'Aluno'}</strong> • CPF <strong>{cpf || '—'}</strong>) como contratante legal e financeiro.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Nome do Responsável
                </label>
                <input
                  type="text"
                  value={isSelfResponsible ? name : parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                  required={!isSelfResponsible}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Grau de Parentesco
                </label>
                <select
                  value={isSelfResponsible ? 'Próprio' : relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white'
                  }`}
                >
                  <option value="Mãe">Mãe</option>
                  <option value="Pai">Pai</option>
                  <option value="Cônjuge">Cônjuge</option>
                  <option value="Próprio">Próprio / Autônomo (+18)</option>
                  <option value="Outro Responsável Legal">Outro Responsável Legal</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">CPF / CNPJ do Responsável</label>
                <input
                  type="text"
                  placeholder={STANDARD_PLACEHOLDERS.cpf}
                  value={isSelfResponsible ? cpf : parentCpf}
                  onChange={(e) => setParentCpf(maskCpfOrCnpj(e.target.value))}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">RG do Responsável</label>
                <input
                  type="text"
                  placeholder={STANDARD_PLACEHOLDERS.rg}
                  value={isSelfResponsible ? rg : parentRg}
                  onChange={(e) => setParentRg(maskRG(e.target.value))}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Data de Nasc. Responsável
                </label>
                <input
                  type="date"
                  value={isSelfResponsible ? birthDate : parentBirthDate}
                  onChange={(e) => setParentBirthDate(e.target.value)}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : 'bg-white'
                  }`}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Profissão do Responsável</label>
                <input
                  type="text"
                  placeholder="Ex: Autônomo, Comerciante, Professor..."
                  value={isSelfResponsible ? profession : parentProfession}
                  onChange={(e) => setParentProfession(e.target.value)}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Contato do Responsável</label>
                <input
                  type="tel"
                  placeholder={STANDARD_PLACEHOLDERS.phone}
                  value={isSelfResponsible ? phone : parentPhone}
                  onChange={(e) => setParentPhone(maskPhone(e.target.value))}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 font-mono ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">E-mail do Responsável</label>
                <input
                  type="email"
                  placeholder={STANDARD_PLACEHOLDERS.email}
                  value={isSelfResponsible ? email : parentEmail}
                  onChange={(e) => setParentEmail(normalizeEmail(e.target.value))}
                  disabled={isSelfResponsible}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500 ${
                    isSelfResponsible ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''
                  }`}
                />
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold flex items-center space-x-2 transition"
              >
                <span>Avançar para Matrícula</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: ESCOLHA DO(S) CURSO(S), TURMA(S) E CONDIÇÕES */}
        {step === 4 && (
          <div className="space-y-4 text-xs animate-in fade-in">
            <h3 className="font-bold text-sm text-slate-900 pb-2 border-b">
              Etapa 4: Cursos, Turmas, Horários e Condições
            </h3>

            {/* Multi-course selector & mode */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <span>Cursos &amp; Turmas Contratados ({normalizedEnrolledCourses.length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Inclua um ou mais cursos (ex: ADM + Informática). Todos somam tempo e valor no contrato automaticamente.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {coursePackages.length > 0 && (
                    <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1">
                      <Package className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <select
                        value={selectedPackageId}
                        onChange={(e) => handleSelectPackage(e.target.value)}
                        className="bg-transparent text-[11px] font-bold text-emerald-900 outline-none"
                        title="Aplicar Pacote de Cursos cadastrado"
                      >
                        <option value="">Aplicar Pacote (Opcional)...</option>
                        {coursePackages
                          .filter((p) => p.active !== false)
                          .map((pkg) => {
                            const sum = resolvePackageSummary(pkg, courses);
                            return (
                              <option key={pkg.id} value={pkg.id}>
                                {pkg.name} ({sum.effectiveMonths}m • {formatBRL(sum.effectiveMonthlyFee)}/mês)
                              </option>
                            );
                          })}
                      </select>
                    </div>
                  )}

                  <div className="inline-flex p-0.5 bg-white border border-slate-300 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleChangeAllCourseModes('simultaneo')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                        courseStudyMode === 'simultaneo'
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Simultâneos (ao mesmo tempo)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeAllCourseModes('sequencial')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                        courseStudyMode === 'sequencial'
                          ? 'bg-indigo-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Sequenciais (um após o outro)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenAddCourseBox}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-2xs transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar Curso</span>
                  </button>
                </div>
              </div>

              {packageName && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-950">
                  <span className="flex items-center gap-1.5 font-bold">
                    <Package className="w-4 h-4 text-emerald-600" />
                    Pacote Ativo: {packageName} ({effectiveInstallments} meses no contrato)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectPackage('')}
                    className="text-[11px] font-semibold text-emerald-800 hover:text-rose-600 underline"
                  >
                    Desvincular pacote
                  </button>
                </div>
              )}

              {showAddCourseBox && (
                <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-950">Adicionar Curso na Matrícula</span>
                    <button
                      type="button"
                      onClick={() => setShowAddCourseBox(false)}
                      className="text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Curso *</label>
                      <select
                        value={newCourseId}
                        onChange={(e) => {
                          const c = courses.find((cr) => cr.id === e.target.value);
                          setNewCourseId(e.target.value);
                          const cls = classes.find((cl) => cl.courseId === e.target.value);
                          setNewClassId(cls?.id || '');
                          setNewInitialModule(c?.modules?.[0] || '');
                          setNewCourseMonths(Math.max(1, Number(c?.durationMonths || 12)));
                          setNewCourseFee(Number(c?.monthlyFee || 0));
                        }}
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {courses.map((co) => (
                          <option key={co.id} value={co.id}>
                            {co.name} ({co.durationMonths}m • R$ {co.monthlyFee.toFixed(2)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Turma *</label>
                      <select
                        value={newClassId}
                        onChange={(e) => setNewClassId(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">Selecione a turma...</option>
                        {sortClassesByWeekday(
                          classes.filter((cl) => !newCourseId || cl.courseId === newCourseId)
                        ).map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {formatShortScheduleDays(cls)} • {cls.scheduleTime} • {cls.name} ({cls.enrolledStudentIds.length}/{cls.maxCapacity})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Módulo Inicial</label>
                      <select
                        value={newInitialModule}
                        onChange={(e) => setNewInitialModule(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">Padrão / 1º Módulo</option>
                        {(courses.find((cr) => cr.id === newCourseId)?.modules || []).map((mod) => (
                          <option key={mod} value={mod}>
                            {mod}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Meses / Duração</label>
                      <input
                        type="number"
                        min={1}
                        value={newCourseMonths}
                        onChange={(e) => setNewCourseMonths(Math.max(1, Number(e.target.value || 1)))}
                        className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Mensalidade (R$)</label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={newCourseFee}
                          onChange={(e) => setNewCourseFee(Math.max(0, Number(e.target.value || 0)))}
                          className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold"
                        />
                        <button
                          type="button"
                          onClick={handleConfirmAddCourse}
                          className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shrink-0"
                        >
                          Incluir
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {normalizedEnrolledCourses.map((ec, idx) => {
                  const courseObj = courses.find((c) => c.id === ec.courseId);
                  const eligibleForCard = sortClassesByWeekday(
                    classes.filter((cl) => !ec.courseId || cl.courseId === ec.courseId)
                  );
                  return (
                    <div
                      key={ec.id}
                      className={`p-3.5 rounded-xl border bg-white space-y-2.5 ${
                        ec.status === 'Em andamento' ? 'border-indigo-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold text-[10px]">
                            #{idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 text-xs">{ec.courseName}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              ec.status === 'Em andamento'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ec.mode === 'sequencial' && ec.status === 'Em andamento'
                              ? 'Turma Vigente (Em andamento)'
                              : ec.mode === 'sequencial'
                              ? 'Aguardando conclusão do anterior'
                              : 'Em andamento (Simultâneo)'}
                          </span>
                        </div>
                        {normalizedEnrolledCourses.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCourseItem(idx)}
                            className="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Curso *</label>
                          <select
                            value={ec.courseId || ''}
                            onChange={(e) => {
                              const nextCourse = courses.find((cr) => cr.id === e.target.value);
                              const nextCls = classes.find((cl) => cl.courseId === e.target.value);
                              handleUpdateCourseItem(idx, {
                                courseId: e.target.value,
                                courseName: nextCourse?.name || '',
                                classId: nextCls?.id || '',
                                className: nextCls?.name || '',
                                initialModule: nextCourse?.modules?.[0] || '',
                                currentModule: nextCourse?.modules?.[0] || '',
                                scheduleDays: nextCls?.scheduleDays || [],
                                scheduleTime: nextCls?.scheduleTime || '',
                                room: nextCls?.room || '',
                                durationMonths: Math.max(1, Number(nextCourse?.durationMonths || 12)),
                                monthlyFee: Number(nextCourse?.monthlyFee || 0),
                              });
                            }}
                            className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            {courses.map((co) => (
                              <option key={co.id} value={co.id}>
                                {co.name} ({co.durationMonths}m • R$ {co.monthlyFee.toFixed(2)}/mês)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Turma *</label>
                          <select
                            value={ec.classId || ''}
                            onChange={(e) => {
                              const nextCls = classes.find((cl) => cl.id === e.target.value);
                              handleUpdateCourseItem(idx, {
                                classId: nextCls?.id || '',
                                className: nextCls?.name || '',
                                scheduleDays: nextCls?.scheduleDays || [],
                                scheduleTime: nextCls?.scheduleTime || '',
                                room: nextCls?.room || '',
                              });
                            }}
                            className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">Selecione uma turma...</option>
                            {eligibleForCard.map((cls) => (
                              <option key={cls.id} value={cls.id}>
                                {cls.name} — {cls.scheduleDays.join('/')} {cls.scheduleTime} ({cls.enrolledStudentIds.length}/{cls.maxCapacity} vagas)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block font-medium text-slate-700 mb-1">Módulo Inicial</label>
                          <select
                            value={ec.initialModule || ''}
                            onChange={(e) =>
                              handleUpdateCourseItem(idx, {
                                initialModule: e.target.value,
                                currentModule: e.target.value,
                              })
                            }
                            className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="">Módulo padrão</option>
                            {(courseObj?.modules || []).map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex flex-col justify-center">
                          <span className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                            <CalendarClock className="w-3 h-3 text-indigo-600" /> Dias e Horário
                          </span>
                          <span className="font-semibold text-slate-900 text-[11px] mt-0.5">
                            {(ec.scheduleDays || []).length > 0 ? ec.scheduleDays!.join(', ') : 'A definir'} •{' '}
                            {ec.scheduleTime || 'Horário da turma'}
                          </span>
                          {ec.room && (
                            <span className="text-[10px] text-slate-500">Sala: {ec.room}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {normalizedEnrolledCourses.length > 1 && (
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-950">
                  <span>
                    <strong>Cursos contratados:</strong> {courseSummary.combinedCourseNames}
                  </span>
                  <span className="font-mono font-bold">
                    Soma: {courseSummary.totalDurationMonths} meses • Valor cursos:{' '}
                    {formatBRL(courseSummary.totalTuitionAmount)}
                  </span>
                </div>
              )}
            </div>

            {/* Bloco 1: Matrícula separada das parcelas */}
            <div
              className={`p-4 rounded-xl border space-y-2.5 ${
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
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Matrícula Paga</span>
                  </span>
                ) : enrollmentStatusInfo.isOverdue ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Pendente (Prazo Agendado Vencido)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Agendada para {formatDateBRL(enrollmentDueDate) || '—'}</span>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Data da Matrícula</label>
                  <input
                    type="date"
                    value={enrollmentDate}
                    onChange={(e) => setEnrollmentDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Valor da Matrícula (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={enrollmentFee}
                    onChange={(e) => setEnrollmentFee(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Data de Vencimento
                  </label>
                  <input
                    type="date"
                    value={enrollmentDueDate}
                    onChange={(e) => setEnrollmentDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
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
            </div>

            {/* Bloco 2: Parcelas, Negociação Bidirecional & Condições */}
            <div className="bg-indigo-50/60 p-4 rounded-xl border border-indigo-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Percent className="w-4 h-4 text-indigo-600" />
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">
                    Valores, Descontos &amp; Parcelas do Contrato
                  </h4>
                </div>
                {effectiveDiscountAmount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Desconto: {discountPercent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% (-{formatBRL(effectiveDiscountAmount)}/mês)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Valor Tabela (R$/mês)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={baseInstallmentPrice}
                    onChange={(e) => handleBasePriceChange(Number(e.target.value || 0))}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Desconto (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={discountPercent}
                    onChange={(e) => handleDiscountPercentChange(Number(e.target.value || 0))}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold text-emerald-700 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-indigo-950 mb-1">
                    Valor Final Parcela (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={negotiatedInstallmentPrice}
                    onChange={(e) => handleNegotiatedPriceChange(Number(e.target.value || 0))}
                    className="w-full border-2 border-indigo-400 rounded-lg p-2 bg-white font-mono font-extrabold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Qtd. Parcelas (Meses)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={72}
                    value={effectiveInstallments}
                    onChange={(e) => {
                      const nextM = Math.max(1, Math.min(72, Math.round(Number(e.target.value || 1))));
                      setCustomInstallmentsOverride(nextM);
                    }}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Dia Vencimento (1 a 31)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={dueDay}
                    onChange={(e) =>
                      setDueDay(Math.max(1, Math.min(31, Number(e.target.value || 1))))
                    }
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Motivo / Campanha de Oferta (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Campanha Oferta Junho, Convênio Empresa..."
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <span className="text-slate-600 font-medium block mb-1">
                    Resumo Financeiro do Contrato ({effectiveInstallments}x)
                  </span>
                  <div className="w-full border border-indigo-200 bg-white rounded-lg p-2 font-mono text-indigo-900 space-y-0.5">
                    <div className="font-bold">
                      Total: {formatBRL(contractTotalAmount)}
                    </div>
                    <div className="text-[10px] text-slate-600">
                      Matrícula: {formatBRL(enrollmentFee || 0)} • Curso: {formatBRL(roundCurrency(effectiveInstallmentValue * effectiveInstallments))} • Material: {formatBRL(materialFee || 0)}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-slate-600 font-medium block mb-1">
                    Data de Término do Contrato ({effectiveInstallments}x)
                  </span>
                  <div className="w-full border border-indigo-200 bg-white rounded-lg p-2 font-mono font-bold text-indigo-900">
                    {formatDateBRL(contractEndDate) || '—'}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-indigo-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-950">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    <strong>1ª Parcela (mês seguinte):</strong>{' '}
                    <span className="font-mono font-bold">
                      {formatDateBRL(installmentSchedule.firstInstallmentDueDate) || '—'}
                    </span>
                  </span>
                  <span>
                    <strong>Última Parcela:</strong>{' '}
                    <span className="font-mono font-bold">
                      {formatDateBRL(installmentSchedule.lastInstallmentDueDate) || '—'}
                    </span>
                  </span>
                </div>
                <span className="flex items-center gap-1 text-slate-700 font-semibold">
                  <Award className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Certificado liberado somente após o pagamento da última parcela.</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Forma de Pagamento</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="PIX">PIX</option>
                  <option value="Boleto">Boleto</option>
                  <option value="Cartão de Crédito">Cartão de Crédito</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Data Entrada (Parcelas)</label>
                <input
                  type="date"
                  value={entryPaymentDate}
                  onChange={(e) => setEntryPaymentDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Valor Material (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={materialFee}
                  onChange={(e) => setMaterialFee(Math.max(0, Number(e.target.value || 0)))}
                  className="w-full border border-indigo-300 bg-indigo-50/40 rounded-lg p-2 font-mono font-bold text-indigo-900 tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Qtd. Apostilas</label>
                <input
                  type="number"
                  min={0}
                  value={workbooksCount}
                  onChange={(e) => setWorkbooksCount(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Pgto Material</label>
                <select
                  value={materialPaymentMethod}
                  onChange={(e) => setMaterialPaymentMethod(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Isento">Isento</option>
                  <option value="PIX">PIX</option>
                  <option value="Cartão">Cartão</option>
                  <option value="Boleto">Boleto</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Parcelas Material</label>
                <input
                  type="number"
                  min={0}
                  value={materialInstallments}
                  onChange={(e) => setMaterialInstallments(Number(e.target.value))}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white font-mono font-bold tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Consultor & Representante Autorizado (cadastrados) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Consultor / Vendedor Responsável
                </label>
                <select
                  value={sellerName}
                  onChange={(e) => setSellerName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">— Em branco (não atribuído) —</option>
                  {consultorOptions.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.roleLabel})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  Padrão em branco. Lista apenas cadastros Comercial ou Diretor.
                </p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Representante Autorizado da Escola
                </label>
                <select
                  value={repName}
                  onChange={(e) => setSchoolRepresentativeName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {representativePool.options.length === 0 && (
                    <option value="">Nenhum Diretor/Comercial/Secretária cadastrado</option>
                  )}
                  {representativePool.options.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name} ({r.roleLabel})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  Padrão: Diretor cadastrado (permite Diretor, Comercial ou Secretária).
                </p>
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Observações Especiais ou Restrições
              </label>
              <textarea
                rows={2}
                placeholder="Ex: Aluno fez teste de nivelamento, foco em conversação..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Legacy Signed Contract Confirmation / Manual Fields Sync in Step 4 */}
            <div
              className={`p-4 rounded-xl border ${
                alreadySignedContract
                  ? 'bg-emerald-50/70 border-emerald-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                  <input
                    type="checkbox"
                    checked={alreadySignedContract}
                    onChange={(e) => setAlreadySignedContract(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Contrato já assinado manualmente (não abrir contrato do sistema)</span>
                </label>

                {!alreadySignedContract ? (
                  <span className="text-[11px] font-mono text-indigo-700 font-semibold">
                    Matrícula Automática: {nextAutoEnrollmentPreview}
                  </span>
                ) : (
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-emerald-900">
                    <input
                      type="checkbox"
                      checked={generateBilletsForLegacy}
                      onChange={(e) => setGenerateBilletsForLegacy(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Gerar parcelas/boletos automáticos no financeiro</span>
                  </label>
                )}
              </div>

              {alreadySignedContract && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-3 border-t border-emerald-200">
                  <div>
                    <label className="block font-bold text-emerald-950 mb-1">
                      Número da Matrícula *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: 0145 ou MAT-0145"
                      value={manualEnrollmentNumber}
                      onChange={(e) => setManualEnrollmentNumber(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-lg p-2 font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-emerald-950 mb-1">
                      Número do Contrato Assinado *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: CTR-2025-0145"
                      value={manualContractNumber}
                      onChange={(e) => setManualContractNumber(e.target.value)}
                      className="w-full bg-white border border-emerald-300 rounded-lg p-2 font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>
              {alreadySignedContract ? (
                <button
                  type="button"
                  onClick={handleFinishWithContract}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center space-x-2 shadow-md transition"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Finalizar Cadastro (Contrato Já Assinado)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center space-x-2 shadow-md transition"
                >
                  <span>Avançar para Contrato e Assinatura Digital</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: CONTRATO E ASSINATURA DIGITAL */}
        {step === 5 && (
          <div className="space-y-6 text-xs animate-in fade-in">
            <div className="pb-3 border-b flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  Etapa 5: Contrato e Assinatura Digital
                </h3>
                <p className="text-slate-500 text-xs">
                  Revise o documento oficial gerado e colete a assinatura na tela agora.
                </p>
              </div>
              <span className="px-3 py-1 bg-indigo-50 text-indigo-700 font-mono font-bold rounded-lg border border-indigo-200">
                {contractNumber}
              </span>
            </div>

            {/* Contract Summary Box */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Aluno</span>
                <span className="font-bold text-slate-800 truncate block">{name}</span>
                <span className="text-[11px] text-slate-500 font-mono">{cpf}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Contratante</span>
                <span className="font-bold text-slate-800 truncate block">
                  {isSelfResponsible ? name : parentName || name}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {isSelfResponsible ? cpf : parentCpf || cpf}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Curso(s) &amp; Turma(s)</span>
                <span className="font-bold text-indigo-900 block truncate">
                  {courseSummary.combinedCourseNames || currentCourse?.name || 'Curso Regular'}
                </span>
                <span className="text-[11px] text-slate-600 truncate block">
                  {courseSummary.combinedActiveClassNames || (chosenClass ? chosenClass.name : 'Turma Regular')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Condição Comercial</span>
                <span className="font-bold text-emerald-700 block text-sm tabular-nums">
                  {effectiveInstallments}x de {formatBRL(effectiveInstallmentValue)}
                </span>
                <span className="text-[10px] text-slate-500 tabular-nums">
                  Venc. dia {dueDay} • {paymentMethod} • Total {formatBRL(contractTotalAmount)}
                </span>
              </div>
            </div>

            {/* Document Preview Box (Official Ficha de Matrícula + All 12 Clauses) */}
            <div className="border border-slate-300 rounded-xl p-5 bg-white max-h-[420px] overflow-y-auto shadow-inner text-slate-800 text-xs leading-relaxed">
              <div dangerouslySetInnerHTML={{ __html: renderedContractHtml }} />
            </div>

            {/* Signature Area */}
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Client Signature */}
                <div className="p-4 border-2 border-dashed border-indigo-200 rounded-2xl bg-indigo-50/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <PenTool className="w-3.5 h-3.5 text-indigo-600" />
                        Assinatura do Contratante / Aluno
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {isSelfResponsible ? name : parentName || name} (CPF{' '}
                        {isSelfResponsible ? cpf : parentCpf || cpf})
                      </p>
                    </div>
                    {signatureDataUrl ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                        <CheckCircle className="w-3 h-3" /> Assinado
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        Pendente
                      </span>
                    )}
                  </div>

                  {signatureDataUrl ? (
                    <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col items-center">
                      <img src={signatureDataUrl} alt="Assinatura Contratante" className="h-16 object-contain" />
                      <button
                        type="button"
                        onClick={() => setSignatureDataUrl('')}
                        className="text-[11px] text-rose-600 hover:underline mt-1 font-medium"
                      >
                        Assinar novamente
                      </button>
                    </div>
                  ) : (
                    <div className="bg-white p-2 rounded-xl border border-slate-200">
                      <DigitalSignaturePad
                        signeeName={parentName || name}
                        onConfirm={(dataUrl) => {
                          setSignatureDataUrl(dataUrl);
                          toast.success('Assinatura do contratante registrada!');
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* School Representative Signature */}
                <div className="p-4 border border-slate-200 rounded-2xl bg-slate-50/70 space-y-3 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                        Assinatura da Instituição de Ensino
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Representante
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {repName} • CNPJ {schoolInfo?.cnpj || '00.000.000/0001-00'}
                    </p>
                  </div>

                  {schoolSignatureDataUrl ? (
                    <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col items-center">
                      <img src={schoolSignatureDataUrl} alt="Assinatura Escola" className="h-16 object-contain" />
                      <button
                        type="button"
                        onClick={() => setSchoolSignatureDataUrl('')}
                        className="text-[11px] text-rose-600 hover:underline mt-1 font-medium"
                      >
                        Trocar assinatura
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          // Standard institutional digital signature
                          const canvas = document.createElement('canvas');
                          canvas.width = 300;
                          canvas.height = 80;
                          const ctx = canvas.getContext('2d');
                          if (ctx) {
                            ctx.font = 'italic bold 20px "Brush Script MT", cursive, sans-serif';
                            ctx.fillStyle = '#1e3a8a';
                            ctx.fillText(repName, 20, 45);
                            setSchoolSignatureDataUrl(canvas.toDataURL('image/png'));
                            toast.success('Selo e assinatura da escola aplicados!');
                          }
                        }}
                        className="w-full py-2.5 px-3 bg-white hover:bg-indigo-50 border border-indigo-300 text-indigo-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-xs transition"
                      >
                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                        <span>Aplicar Assinatura Digital da Escola</span>
                      </button>
                      <p className="text-[10px] text-slate-400 text-center">
                        Validação eletrônica com timestamp e certificado da unidade.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* 2 Witness Slots near footer (CPF + Signature from Witness Database) */}
              <div className="border border-slate-300 rounded-2xl p-4 bg-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 uppercase text-[11px] tracking-wider flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-indigo-600" />
                    Testemunhas do Contrato (2 Campos com CPF • Banco de Testemunhas)
                  </span>
                  {onRandomizeWitnesses && (
                    <button
                      type="button"
                      onClick={() => {
                        const generated = onRandomizeWitnesses();
                        if (generated[0]) setWitness1Id(generated[0].id);
                        if (generated[1]) setWitness2Id(generated[1].id);
                        toast.success('2 testemunhas preenchidas automaticamente!');
                      }}
                      className="text-[11px] font-bold text-indigo-700 hover:underline flex items-center gap-1"
                    >
                      <Shuffle className="w-3.5 h-3.5" /> Sortear 2 Testemunhas
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: 'Testemunha 1', id: witness1Id, onChange: setWitness1Id, snap: selectedWitnesses[0] },
                    { label: 'Testemunha 2', id: witness2Id, onChange: setWitness2Id, snap: selectedWitnesses[1] },
                  ].map((slot) => (
                    <div key={slot.label} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-500">{slot.label}</label>
                      {defaultWitnesses.length > 0 && (
                        <select
                          value={slot.id}
                          onChange={(e) => slot.onChange(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          {defaultWitnesses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} • CPF: {w.cpf}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="h-10 border-b border-slate-400 flex items-end pb-1">
                        {slot.snap?.signatureDataUrl ? (
                          <img src={slot.snap.signatureDataUrl} alt={`Assinatura ${slot.label}`} className="h-9 object-contain" />
                        ) : null}
                      </div>
                      <div className="text-[11px]">
                        Nome: <strong>{slot.snap?.name || '________________________________'}</strong>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums">
                        CPF: <strong>{slot.snap?.cpf || '__________________'}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Step 5 Action Footer */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl font-medium flex items-center space-x-1.5 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>

              <button
                type="button"
                onClick={handleFinishWithContract}
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center space-x-2 shadow-lg hover:shadow-xl transition text-sm"
              >
                <CheckCircle className="w-5 h-5" />
                <span>Finalizar Matrícula e Emitir Contrato Assinado</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Student Photo Modal */}
      {showPhotoModal && (
        <StudentPhotoModal
          currentPhoto={photoUrl}
          initialTab={photoModalTab}
          onSavePhoto={(newPhoto) => {
            setPhotoUrl(newPhoto);
            setShowPhotoModal(false);
          }}
          onClose={() => setShowPhotoModal(false)}
        />
      )}
    </div>
  );
};
