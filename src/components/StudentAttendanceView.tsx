import React, { useMemo, useState } from 'react';
import {
  CheckCheck,
  ClipboardCheck,
  Copy,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type {
  AttendanceStatus,
  ClassAttendanceReport,
  ClassEnrollment,
  ClassLeaderKeySummary,
  SchoolProfile,
  StudentAttendanceEntry,
  StudentRecord,
} from '../types.ts';
import { computeEnrollmentRollupByLevel } from '../lib/enrollmentRollup.ts';
import { parseStudentLeaderTransferInput } from '../lib/localStore.ts';

interface StudentAttendanceViewProps {
  profile: SchoolProfile;
  classEnrollments: ClassEnrollment[];
  students: StudentRecord[];
  attendanceEntries: StudentAttendanceEntry[];
  classAttendanceReports: ClassAttendanceReport[];
  classLeaderKeys: ClassLeaderKeySummary[];
  onSaveClassEnrollment: (payload: Partial<ClassEnrollment>) => Promise<void>;
  onAddStudent: (payload: Partial<StudentRecord>) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onMarkAttendance: (payload: {
    entries?: Array<{
      studentId?: string;
      admissionNo?: string;
      studentName?: string;
      className?: string;
      subject?: string;
      date?: string;
      academicYear?: number;
      termChoice?: string;
      status: AttendanceStatus;
    }>;
    studentId?: string;
    admissionNo?: string;
    studentName?: string;
    className?: string;
    subject?: string;
    date?: string;
    academicYear?: number;
    termChoice?: string;
    status?: AttendanceStatus;
  }) => Promise<void>;
  onDeleteAttendance: (id: string) => Promise<void>;
  onAddClassReport: (payload: Partial<ClassAttendanceReport>) => Promise<void>;
  onImportStudentLeaderFiles: (
    reports: Partial<ClassAttendanceReport>[]
  ) => Promise<{ importedCount: number; skippedCount: number; updatedClasses: string[] }>;
  onDeleteClassReport: (id: string) => Promise<void>;
  onCreateClassLeaderKey: (payload: {
    academicLevel: 'O-Level' | 'A-Level';
    aLevelTrack?: 'Arts' | 'Sciences';
    classLevel: string;
    stream: string;
    leaderName: string;
  }) => Promise<{ keySummary: ClassLeaderKeySummary; oneTimeActivationCode: string }>;
  onUpdateClassLeaderKey: (
    id: string,
    patch: { leaderName?: string; active?: boolean; resetPasskey?: boolean }
  ) => Promise<{ keySummary: ClassLeaderKeySummary; oneTimeActivationCode?: string }>;
  onDeleteClassLeaderKey: (id: string) => Promise<void>;
}

export const StudentAttendanceView: React.FC<StudentAttendanceViewProps> = ({
  profile,
  classEnrollments,
  students,
  attendanceEntries,
  classAttendanceReports,
  classLeaderKeys,
  onSaveClassEnrollment,
  onAddStudent,
  onDeleteStudent,
  onMarkAttendance,
  onDeleteAttendance,
  onAddClassReport,
  onImportStudentLeaderFiles,
  onDeleteClassReport,
  onCreateClassLeaderKey,
  onUpdateClassLeaderKey,
  onDeleteClassLeaderKey,
}) => {
  const [selectedClass, setSelectedClass] = useState<string>('All Classes');
  const [selectedDate, setSelectedDate] = useState<string>(
    profile.activeDate || new Date().toISOString().slice(0, 10)
  );
  const [selectedYear, setSelectedYear] = useState<string>(String(profile.academicYear));
  const [selectedTerm, setSelectedTerm] = useState<string>(profile.termChoice);
  const [statusFilter, setStatusFilter] = useState<'All' | AttendanceStatus | 'Unmarked'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal: Set / Edit Class Enrollment
  const [showEnrollmentModal, setShowEnrollmentModal] = useState(false);
  const [clsNameInput, setClsNameInput] = useState('');
  const [clsTotalInput, setClsTotalInput] = useState(60);
  const [clsTeacherInput, setClsTeacherInput] = useState('');
  const [clsEditingId, setClsEditingId] = useState<string | undefined>(undefined);
  const [savingClass, setSavingClass] = useState(false);

  // Modal: Record Class Roll (O-Level Manual Section or A-Level Arts/Sciences, Enrollment, Present, Absent)
  const [showClassReportModal, setShowClassReportModal] = useState(false);
  const [repAcademicLevel, setRepAcademicLevel] = useState<'O-Level' | 'A-Level'>('O-Level');
  const [repClassLevel, setRepClassLevel] = useState('S.1');
  const [repALevelTrack, setRepALevelTrack] = useState<'Arts' | 'Sciences'>('Sciences');
  const [repStream, setRepStream] = useState('');
  const [repEnrolled, setRepEnrolled] = useState(60);
  const [repPresent, setRepPresent] = useState(56);
  const [repAbsent, setRepAbsent] = useState(4);
  const [repSubject, setRepSubject] = useState('');
  const [repLeaderName, setRepLeaderName] = useState('');
  const [repAbsentNote, setRepAbsentNote] = useState('');
  const [repError, setRepError] = useState<string | null>(null);
  const [savingReport, setSavingReport] = useState(false);

  // Modal: Add Student Manually
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [stuNameInput, setStuNameInput] = useState('');
  const [stuAdmInput, setStuAdmInput] = useState('');
  const [stuClassInput, setStuClassInput] = useState(
    classEnrollments[0]?.className || 'S.1'
  );
  const [stuGenderInput, setStuGenderInput] = useState<'Male' | 'Female'>('Male');
  const [stuPhoneInput, setStuPhoneInput] = useState('');
  const [stuInitialStatus, setStuInitialStatus] = useState<AttendanceStatus>('Present');
  const [savingStudent, setSavingStudent] = useState(false);

  // Modal: Authorize Class Student Leader Slot (DOS gets one-time setup code; leader sets passkey privately)
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [keyAcademicLevel, setKeyAcademicLevel] = useState<'O-Level' | 'A-Level'>('O-Level');
  const [keyClassLevel, setKeyClassLevel] = useState('S.1');
  const [keyALevelTrack, setKeyALevelTrack] = useState<'Arts' | 'Sciences'>('Sciences');
  const [keyStream, setKeyStream] = useState('');
  const [keyLeaderName, setKeyLeaderName] = useState('');
  const [issuedCodeInfo, setIssuedCodeInfo] = useState<{
    className: string;
    leaderName: string;
    code: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState(false);

  // Modal: Update Leader / Reset Setup Code (DOS never sets or sees the passkey)
  const [rotateTargetKey, setRotateTargetKey] = useState<ClassLeaderKeySummary | null>(null);
  const [rotateLeaderName, setRotateLeaderName] = useState('');
  const [resetActivationCode, setResetActivationCode] = useState<string | null>(null);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [savingRotate, setSavingRotate] = useState(false);

  // Modal: Import Student Leader Submission File (.json / APSS1 code)
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFileNames, setImportFileNames] = useState<string[]>([]);
  const [parsedImportReports, setParsedImportReports] = useState<Partial<ClassAttendanceReport>[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importingFiles, setImportingFiles] = useState(false);

  const enrollmentRollup = useMemo(
    () => computeEnrollmentRollupByLevel(classEnrollments, classAttendanceReports),
    [classEnrollments, classAttendanceReports]
  );

  const classList = useMemo(() => {
    const names = new Set<string>(classEnrollments.map((c) => c.className));
    for (const s of students) names.add(s.className);
    for (const e of attendanceEntries) names.add(e.className);
    for (const r of classAttendanceReports) names.add(r.className);
    return Array.from(names);
  }, [classEnrollments, students, attendanceEntries, classAttendanceReports]);

  const years = useMemo(() => {
    const set = new Set<string>([String(profile.academicYear)]);
    for (const s of students) set.add(String(s.academicYear || profile.academicYear));
    for (const e of attendanceEntries) set.add(String(e.academicYear || profile.academicYear));
    for (const r of classAttendanceReports) set.add(String(r.academicYear || profile.academicYear));
    return ['All', ...Array.from(set)];
  }, [students, attendanceEntries, classAttendanceReports, profile.academicYear]);

  const terms = useMemo(() => {
    const set = new Set<string>(['Term I', 'Term II', 'Term III', profile.termChoice]);
    return ['All', ...Array.from(set)];
  }, [profile.termChoice]);

  const dateEntries = useMemo(() => {
    return attendanceEntries.filter((e) => {
      const okDate = !selectedDate || e.date === selectedDate;
      const okYear = selectedYear === 'All' || String(e.academicYear || profile.academicYear) === selectedYear;
      const okTerm = selectedTerm === 'All' || (e.termChoice || profile.termChoice) === selectedTerm;
      return okDate && okYear && okTerm;
    });
  }, [attendanceEntries, selectedDate, selectedYear, selectedTerm, profile.academicYear, profile.termChoice]);

  const dateReports = useMemo(() => {
    return classAttendanceReports.filter((r) => {
      const okDate = !selectedDate || r.date === selectedDate;
      const okYear = selectedYear === 'All' || String(r.academicYear || profile.academicYear) === selectedYear;
      const okTerm = selectedTerm === 'All' || (r.termChoice || profile.termChoice) === selectedTerm;
      return okDate && okYear && okTerm;
    });
  }, [classAttendanceReports, selectedDate, selectedYear, selectedTerm, profile.academicYear, profile.termChoice]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateReports.filter((r) => {
      const okClass = selectedClass === 'All Classes' || r.className.toLowerCase() === selectedClass.toLowerCase();
      const okSearch =
        !q ||
        r.className.toLowerCase().includes(q) ||
        r.classLevel.toLowerCase().includes(q) ||
        r.stream.toLowerCase().includes(q) ||
        r.studentLeaderName.toLowerCase().includes(q) ||
        (r.subject || '').toLowerCase().includes(q) ||
        (r.absentNamesNote || '').toLowerCase().includes(q);
      return okClass && okSearch;
    });
  }, [dateReports, selectedClass, searchQuery]);

  const classSummaryRows = useMemo(() => {
    return classList.map((className) => {
      const enrollmentRec = classEnrollments.find(
        (c) => c.className.toLowerCase() === className.toLowerCase()
      );
      const classStudents = students.filter(
        (s) =>
          s.className.toLowerCase() === className.toLowerCase() &&
          (selectedYear === 'All' || String(s.academicYear || profile.academicYear) === selectedYear) &&
          (selectedTerm === 'All' || (s.termChoice || profile.termChoice) === selectedTerm)
      );
      const entriesForClass = dateEntries.filter(
        (e) => e.className.toLowerCase() === className.toLowerCase()
      );
      const latestLeaderReport = dateReports.find(
        (r) => r.className.toLowerCase() === className.toLowerCase()
      );

      // Deduplicate per student on selected date (latest entry wins)
      const latestByStudent = new Map<string, StudentAttendanceEntry>();
      for (const entry of entriesForClass) {
        const key = entry.studentId || entry.studentName.toLowerCase();
        if (!latestByStudent.has(key)) {
          latestByStudent.set(key, entry);
        }
      }

      const uniqueEntries = Array.from(latestByStudent.values());
      const entryPresent = uniqueEntries.filter((e) => e.status === 'Present').length;
      const lateCount = uniqueEntries.filter((e) => e.status === 'Late').length;
      const entryAbsent = uniqueEntries.filter((e) => e.status === 'Absent').length;

      const configuredEnrolled = enrollmentRec?.totalEnrolled ?? 0;
      const effectiveEnrollment = Math.max(
        configuredEnrolled,
        latestLeaderReport?.totalEnrolled ?? 0,
        classStudents.length,
        uniqueEntries.length
      );
      const presentCount = latestLeaderReport ? latestLeaderReport.studentsPresent : entryPresent;
      const absentCount = latestLeaderReport ? latestLeaderReport.studentsAbsent : entryAbsent;
      const attendingCount = latestLeaderReport ? presentCount : presentCount + lateCount;
      const unrecordedCount = Math.max(
        0,
        effectiveEnrollment - (attendingCount + absentCount)
      );
      const attendancePct =
        effectiveEnrollment > 0
          ? Math.min(100, Math.round((attendingCount / effectiveEnrollment) * 100))
          : 0;

      return {
        id: enrollmentRec?.id,
        className,
        classTeacher: enrollmentRec?.classTeacher,
        configuredEnrolled,
        effectiveEnrollment,
        registeredCount: classStudents.length,
        presentCount,
        lateCount,
        absentCount,
        unrecordedCount,
        attendancePct,
        leaderReport: latestLeaderReport,
      };
    });
  }, [
    classList,
    classEnrollments,
    students,
    dateEntries,
    dateReports,
    selectedYear,
    selectedTerm,
    profile.academicYear,
    profile.termChoice,
  ]);

  const filteredClassSummary = useMemo(() => {
    if (selectedClass === 'All Classes') return classSummaryRows;
    return classSummaryRows.filter((row) => row.className === selectedClass);
  }, [classSummaryRows, selectedClass]);

  const kpis = useMemo(() => {
    const totalEnrolled = filteredClassSummary.reduce((acc, r) => acc + r.effectiveEnrollment, 0);
    const totalPresent = filteredClassSummary.reduce((acc, r) => acc + r.presentCount, 0);
    const totalLate = filteredClassSummary.reduce((acc, r) => acc + r.lateCount, 0);
    const totalExplicitAbsent = filteredClassSummary.reduce((acc, r) => acc + r.absentCount, 0);
    const attending = totalPresent + totalLate;
    const rate = totalEnrolled > 0 ? ((attending / totalEnrolled) * 100).toFixed(1) : '0.0';
    return {
      totalEnrolled,
      totalPresent,
      totalLate,
      totalExplicitAbsent,
      rate,
    };
  }, [filteredClassSummary]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        const okClass = selectedClass === 'All Classes' || s.className === selectedClass;
        const okYear = selectedYear === 'All' || String(s.academicYear || profile.academicYear) === selectedYear;
        const okTerm = selectedTerm === 'All' || (s.termChoice || profile.termChoice) === selectedTerm;
        const okSearch =
          !q ||
          s.fullName.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q);
        return okClass && okYear && okTerm && okSearch;
      })
      .map((student) => {
        const entry = dateEntries.find(
          (e) =>
            e.studentId === student.id ||
            (e.studentName.toLowerCase() === student.fullName.toLowerCase() &&
              e.className.toLowerCase() === student.className.toLowerCase())
        );
        return { student, entry };
      })
      .filter(({ entry }) => {
        if (statusFilter === 'All') return true;
        if (statusFilter === 'Unmarked') return !entry;
        return entry?.status === statusFilter;
      });
  }, [
    students,
    dateEntries,
    selectedClass,
    selectedYear,
    selectedTerm,
    searchQuery,
    statusFilter,
    profile.academicYear,
    profile.termChoice,
  ]);

  const openEditClassModal = (row?: {
    id?: string;
    className: string;
    configuredEnrolled: number;
    classTeacher?: string;
  }) => {
    if (row) {
      setClsEditingId(row.id);
      setClsNameInput(row.className);
      setClsTotalInput(row.configuredEnrolled);
      setClsTeacherInput(row.classTeacher || '');
    } else {
      setClsEditingId(undefined);
      setClsNameInput('');
      setClsTotalInput(60);
      setClsTeacherInput('');
    }
    setShowEnrollmentModal(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsNameInput.trim()) return;
    setSavingClass(true);
    try {
      await onSaveClassEnrollment({
        id: clsEditingId,
        className: clsNameInput.trim(),
        totalEnrolled: clsTotalInput,
        classTeacher: clsTeacherInput.trim() || undefined,
        academicYear: selectedYear === 'All' ? profile.academicYear : Number(selectedYear),
        termChoice: selectedTerm === 'All' ? profile.termChoice : selectedTerm,
      });
      setShowEnrollmentModal(false);
    } finally {
      setSavingClass(false);
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stuNameInput.trim() || !stuClassInput.trim()) return;
    setSavingStudent(true);
    try {
      await onAddStudent({
        fullName: stuNameInput.trim(),
        admissionNo: stuAdmInput.trim() || undefined,
        className: stuClassInput.trim(),
        gender: stuGenderInput,
        guardianPhone: stuPhoneInput.trim() || undefined,
        academicYear: selectedYear === 'All' ? profile.academicYear : Number(selectedYear),
        termChoice: selectedTerm === 'All' ? profile.termChoice : selectedTerm,
      });
      await onMarkAttendance({
        studentName: stuNameInput.trim(),
        admissionNo: stuAdmInput.trim() || undefined,
        className: stuClassInput.trim(),
        date: selectedDate || profile.activeDate,
        academicYear: selectedYear === 'All' ? profile.academicYear : Number(selectedYear),
        termChoice: selectedTerm === 'All' ? profile.termChoice : selectedTerm,
        status: stuInitialStatus,
      });
      setStuNameInput('');
      setStuAdmInput('');
      setStuPhoneInput('');
      setShowStudentModal(false);
    } finally {
      setSavingStudent(false);
    }
  };

  const handleSaveClassReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setRepError(null);
    const cleanSection = repStream.trim();
    if (!repClassLevel.trim()) {
      setRepError('Class selection is required.');
      return;
    }
    if (repAcademicLevel === 'O-Level' && !cleanSection) {
      setRepError('Please enter the class section manually.');
      return;
    }
    if (repPresent + repAbsent > repEnrolled) {
      setRepError(`Present (${repPresent}) + Absent (${repAbsent}) cannot exceed Total Enrolled (${repEnrolled}).`);
      return;
    }
    setSavingReport(true);
    try {
      await onAddClassReport({
        academicLevel: repAcademicLevel,
        aLevelTrack: repAcademicLevel === 'A-Level' ? repALevelTrack : undefined,
        classLevel: repClassLevel.trim(),
        stream: cleanSection,
        totalEnrolled: repEnrolled,
        studentsPresent: repPresent,
        studentsAbsent: repAbsent,
        date: selectedDate || profile.activeDate,
        academicYear: selectedYear === 'All' ? profile.academicYear : Number(selectedYear),
        termChoice: selectedTerm === 'All' ? profile.termChoice : selectedTerm,
        subject: repSubject.trim() || undefined,
        studentLeaderName: repLeaderName.trim() || profile.directorName,
        absentNamesNote: repAbsentNote.trim() || undefined,
      });
      setRepSubject('');
      setRepLeaderName('');
      setRepAbsentNote('');
      setShowClassReportModal(false);
    } finally {
      setSavingReport(false);
    }
  };

  const handleMarkAllVisiblePresent = async () => {
    if (filteredStudents.length === 0) return;
    const targetDate = selectedDate || profile.activeDate;
    await onMarkAttendance({
      entries: filteredStudents.map(({ student }) => ({
        studentId: student.id,
        date: targetDate,
        academicYear: selectedYear === 'All' ? profile.academicYear : Number(selectedYear),
        termChoice: selectedTerm === 'All' ? profile.termChoice : selectedTerm,
        status: 'Present',
      })),
    });
  };

  const openIssueKeyModal = () => {
    setKeyError(null);
    setKeyAcademicLevel('O-Level');
    setKeyClassLevel('S.1');
    setKeyALevelTrack('Sciences');
    setKeyStream('');
    setKeyLeaderName('');
    setIssuedCodeInfo(null);
    setCopiedCode(false);
    setShowKeyModal(true);
  };

  const handleCopyCode = async (codeText: string) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Clipboard blocked in non-HTTPS iframe; code remains visibly selectable
    }
  };

  const handleIssueClassKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyError(null);
    const cleanSection = keyStream.trim();
    if (keyAcademicLevel === 'O-Level' && !cleanSection) {
      setKeyError('Please enter the class section manually (e.g., A or B).');
      return;
    }
    if (!keyLeaderName.trim()) {
      setKeyError('Please enter the class student leader name.');
      return;
    }
    setSavingKey(true);
    try {
      const result = await onCreateClassLeaderKey({
        academicLevel: keyAcademicLevel,
        aLevelTrack: keyAcademicLevel === 'A-Level' ? keyALevelTrack : undefined,
        classLevel: keyClassLevel,
        stream: cleanSection,
        leaderName: keyLeaderName.trim(),
      });
      setIssuedCodeInfo({
        className: result.keySummary.className,
        leaderName: result.keySummary.leaderName,
        code: result.oneTimeActivationCode,
      });
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Unable to authorize class slot.');
    } finally {
      setSavingKey(false);
    }
  };

  const openRotateKeyModal = (keySummary: ClassLeaderKeySummary) => {
    setRotateTargetKey(keySummary);
    setRotateLeaderName(keySummary.leaderName);
    setResetActivationCode(null);
    setCopiedCode(false);
    setRotateError(null);
  };

  const handleSaveLeaderProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rotateTargetKey) return;
    setRotateError(null);
    const cleanLeader = rotateLeaderName.trim();
    if (!cleanLeader) {
      setRotateError('Student leader name cannot be empty.');
      return;
    }
    setSavingRotate(true);
    try {
      await onUpdateClassLeaderKey(rotateTargetKey.id, {
        leaderName: cleanLeader,
      });
      setRotateTargetKey(null);
    } catch (err) {
      setRotateError(err instanceof Error ? err.message : 'Unable to update student leader.');
    } finally {
      setSavingRotate(false);
    }
  };

  const handleResetClassSetupCode = async () => {
    if (!rotateTargetKey) return;
    setRotateError(null);
    setSavingRotate(true);
    try {
      const res = await onUpdateClassLeaderKey(rotateTargetKey.id, {
        leaderName: rotateLeaderName.trim() || rotateTargetKey.leaderName,
        resetPasskey: true,
      });
      setResetActivationCode(res.oneTimeActivationCode || null);
    } catch (err) {
      setRotateError(err instanceof Error ? err.message : 'Unable to reset setup code.');
    } finally {
      setSavingRotate(false);
    }
  };

  const openImportModal = () => {
    setImportText('');
    setImportFileNames([]);
    setParsedImportReports([]);
    setImportError(null);
    setImportSuccess(null);
    setShowImportModal(true);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccess(null);
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const collected: Partial<ClassAttendanceReport>[] = [];
      const names: string[] = [];
      for (const file of files) {
        const text = await file.text();
        const items = parseStudentLeaderTransferInput(text);
        collected.push(...items);
        names.push(file.name);
      }
      setParsedImportReports(collected);
      setImportFileNames(names);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Failed to read student leader submission file.'
      );
      setParsedImportReports([]);
      setImportFileNames([]);
    }
  };

  const handleConfirmImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportSuccess(null);

    let reportsToImport = [...parsedImportReports];
    if (importText.trim()) {
      try {
        const pasted = parseStudentLeaderTransferInput(importText);
        reportsToImport = [...reportsToImport, ...pasted];
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Invalid submission JSON or code.');
        return;
      }
    }

    if (reportsToImport.length === 0) {
      setImportError('Select one or more .json submission files or paste an APSS1 transfer code.');
      return;
    }

    setImportingFiles(true);
    try {
      const res = await onImportStudentLeaderFiles(reportsToImport);
      setImportSuccess(
        `Imported ${res.importedCount} student leader submission${res.importedCount === 1 ? '' : 's'} across ${res.updatedClasses.join(', ')}${res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''}.`
      );
      setImportText('');
      setParsedImportReports([]);
      setImportFileNames([]);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to import submissions.');
    } finally {
      setImportingFiles(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-school-blue">
            Student Attendance & Class Enrollment
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Monitor students attending classes, review student leader class reports, and track total enrollment with present and absent counts per class.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openEditClassModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-school-blue/25 bg-white hover:bg-slate-50 text-school-blue text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Set Class Enrollment
          </button>
          <button
            type="button"
            onClick={openImportModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-school-blue bg-white hover:bg-slate-50 text-school-blue text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import Leader File (.json)
          </button>
          <button
            type="button"
            onClick={() => {
              setRepError(null);
              setShowClassReportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4" />
            Record Class Roll
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
            Date:
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-school-blue"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              setSelectedDate((prev) =>
                prev ? '' : profile.activeDate || new Date().toISOString().slice(0, 10)
              )
            }
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
              !selectedDate
                ? 'bg-school-blue border-school-blue text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:text-school-blue'
            }`}
          >
            {selectedDate ? 'Show All Dates' : 'All Dates Active'}
          </button>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-school-blue"
          >
            <option value="All Classes">All Classes</option>
            {classList.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-school-blue"
          >
            {years.map((yr) => (
              <option key={yr} value={yr}>
                {yr === 'All' ? 'All Years' : `Year ${yr}`}
              </option>
            ))}
          </select>
          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-school-blue"
          >
            {terms.map((tm) => (
              <option key={tm} value={tm}>
                {tm === 'All' ? 'All Terms' : tm}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or Adm No..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-school-blue focus:outline-none focus:border-school-blue"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['All', 'Present', 'Absent', 'Late', 'Unmarked'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-school-blue shadow-sm'
                    : 'text-slate-600 hover:text-school-blue'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Enrollment ({selectedClass})</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {kpis.totalEnrolled}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {filteredClassSummary.length} class stream{filteredClassSummary.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Present in Class</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {kpis.totalPresent}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            +{kpis.totalLate} late arrivals
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Absent Students</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-school-red tabular-nums">
            {kpis.totalExplicitAbsent}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            For {selectedDate || 'All Dates'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Class Attendance Rate</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {kpis.rate}%
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Attending vs. total enrolled
          </p>
        </div>
      </div>

      {/* Per-Stream & Entire Class Level Enrollment Totals (Senior 1 – Senior 6) */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Class & Stream Enrollment Totals (Senior 1 – Senior 6)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Students enrolled per individual stream and combined totals for Entire Senior 1 through Entire Senior 6
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-school-blue text-white text-xs font-semibold tabular-nums shrink-0">
            <span>Whole School Enrolled:</span>
            <span className="font-mono text-sm text-school-gold">
              {enrollmentRollup.grandTotalEnrolled}
            </span>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {enrollmentRollup.levels.map((lvl) => (
            <div
              key={lvl.level}
              className="rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-school-blue">
                      {lvl.label} ({lvl.level})
                    </p>
                    <p className="text-[11px] text-slate-500">{lvl.section}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-medium text-slate-500">
                      Entire {lvl.label}
                    </p>
                    <p className="font-mono text-lg font-bold text-school-blue tabular-nums">
                      {lvl.totalEnrolled}
                    </p>
                  </div>
                </div>

                {lvl.section === 'A-Level' && (
                  <div className="px-4 py-2 bg-school-blue/5 border-b border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium">
                      {lvl.label} Arts:{' '}
                      <strong className="font-mono text-school-blue tabular-nums">
                        {lvl.artsTotal ?? 0}
                      </strong>
                    </span>
                    <span className="text-slate-700 font-medium">
                      {lvl.label} Sciences:{' '}
                      <strong className="font-mono text-school-red tabular-nums">
                        {lvl.sciencesTotal ?? 0}
                      </strong>
                    </span>
                  </div>
                )}

                <div className="p-4 space-y-2">
                  {lvl.streams.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">
                      No {lvl.label} streams recorded yet.
                    </p>
                  ) : (
                    lvl.streams.map((st) => (
                      <div
                        key={st.className}
                        className="flex items-center justify-between gap-2 text-xs bg-white rounded-lg border border-slate-200/80 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-school-blue truncate">{st.className}</p>
                          {st.latestDate && (
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              Latest ({st.latestDate}): {st.latestPresent ?? 0}P / {st.latestAbsent ?? 0}A
                            </p>
                          )}
                        </div>
                        <span className="font-mono font-semibold text-school-blue tabular-nums shrink-0">
                          {st.totalEnrolled}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Entire {lvl.label} ({lvl.streams.length} stream{lvl.streams.length === 1 ? '' : 's'})
                </span>
                <span className="font-mono font-bold text-school-red tabular-nums">
                  {lvl.totalEnrolled} students
                </span>
              </div>
            </div>
          ))}
        </div>

        {enrollmentRollup.unclassifiedStreams.length > 0 && (
          <div className="px-5 pb-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold text-school-blue mb-2">
                Other Classes / Custom Streams
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {enrollmentRollup.unclassifiedStreams.map((st) => (
                  <div
                    key={st.className}
                    className="flex items-center justify-between bg-white border border-slate-200 rounded-md px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-school-blue">{st.className}</span>
                    <span className="font-mono font-semibold tabular-nums">{st.totalEnrolled}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Total Enrollment & Attendance Per Class Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Total Enrollment & Attendance Breakdown Per Class
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Official enrollment per stream compared against present and absent students on {selectedDate || 'selected dates'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openEditClassModal()}
            className="text-xs font-medium text-school-red hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Add / Edit Class
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                <th className="py-3 px-5">Class / Stream</th>
                <th className="py-3 px-3 text-right">Total Enrolled</th>
                <th className="py-3 px-3 text-right">Profiles</th>
                <th className="py-3 px-3 text-right">Present</th>
                <th className="py-3 px-3 text-right">Absent</th>
                <th className="py-3 px-3 text-right">Late</th>
                <th className="py-3 px-3 text-right">Attendance %</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredClassSummary.map((row) => (
                <tr key={row.className} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-5">
                    <p className="font-semibold text-school-blue">{row.className}</p>
                    <p className="text-xs text-slate-500">
                      {row.leaderReport
                        ? `Leader roll by ${row.leaderReport.studentLeaderName}`
                        : row.classTeacher
                          ? `Class Teacher: ${row.classTeacher}`
                          : 'Official stream register'}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-school-blue">
                    {row.effectiveEnrollment}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                    {row.registeredCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                    {row.presentCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-school-red">
                    {row.absentCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-medium text-amber-700">
                    {row.lateCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-blue">
                    {row.attendancePct}%
                  </td>
                  <td className="py-3 px-5 text-right space-x-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEditClassModal(row)}
                      className="text-xs font-medium text-school-blue hover:underline cursor-pointer"
                    >
                      Edit Enrollment
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedClass(row.className)}
                      className="text-xs font-medium text-school-red hover:underline cursor-pointer"
                    >
                      Filter Roster
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Student Leader Class Roll & Enrollment Reports */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Student Leader Class & Stream Roll Reports
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Class, stream (section), total enrollment, students present, and students absent submitted by student leaders or DOS office
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRepError(null);
              setShowClassReportModal(true);
            }}
            className="text-xs font-medium text-school-red hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            + Record Class Roll
          </button>
        </div>

        {filteredReports.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No student leader class reports recorded for {selectedDate || 'selected filters'} yet.
            Student leaders can submit class & stream attendance from the front Student Data Form.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                  <th className="py-3 px-5">Date & Time</th>
                  <th className="py-3 px-3">Class</th>
                  <th className="py-3 px-3">Stream (Section)</th>
                  <th className="py-3 px-3 text-right">Enrollment</th>
                  <th className="py-3 px-3 text-right">Present</th>
                  <th className="py-3 px-3 text-right">Absent</th>
                  <th className="py-3 px-3 text-right">Rate</th>
                  <th className="py-3 px-3">Leader & Subject</th>
                  <th className="py-3 px-3">Absent Notes</th>
                  <th className="py-3 px-5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredReports.map((rep) => {
                  const pct =
                    rep.totalEnrolled > 0
                      ? Math.min(100, Math.round((rep.studentsPresent / rep.totalEnrolled) * 100))
                      : 0;
                  return (
                    <tr key={rep.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        <p>{rep.date}</p>
                        <p className="text-[11px] text-slate-500">{rep.time || '08:00'}</p>
                      </td>
                      <td className="py-3 px-3 font-semibold text-school-blue whitespace-nowrap">
                        <p>{rep.classLevel}</p>
                        {rep.academicLevel && (
                          <p className="text-[11px] font-normal text-slate-500">{rep.academicLevel}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {rep.stream}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-school-blue">
                        {rep.totalEnrolled}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {rep.studentsPresent}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-school-red">
                        {rep.studentsAbsent}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-blue">
                        {pct}%
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <p className="font-medium text-school-blue">{rep.studentLeaderName}</p>
                        <p className="text-slate-500">
                          {rep.subject || 'Daily Class Roll'} ·{' '}
                          {rep.submittedBy === 'student_leader' ? 'Student Leader' : 'DOS Office'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-xs truncate">
                        {rep.absentNamesNote || '—'}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteClassReport(rep.id)}
                          className="inline-flex items-center p-1 text-slate-400 hover:text-school-red cursor-pointer"
                          aria-label={`Delete class report for ${rep.className}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Class Student Leader Passkeys & Isolated Access */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-school-blue/10 text-school-blue shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-school-blue">
                Class Student Leader Private Passkeys & Isolated Access
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Student leaders set their own private class passkeys independently on the Student Data Form without needing the DOS passkey. Their passkeys stay hidden from the DOS.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openIssueKeyModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-school-blue hover:bg-school-blue-deep text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Pre-Authorize Class (Optional)
          </button>
        </div>

        {classLeaderKeys.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-school-blue">
              No Classes Registered by Student Leaders Yet
            </p>
            <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
              Student leaders can go directly to the front Student Data Form to register their class and set their own private passkey without requiring the DOS passkey. You can also optionally pre-authorize a class slot here.
            </p>
            <button
              type="button"
              onClick={openIssueKeyModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs font-semibold cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Authorize First Class Leader
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                  <th className="py-3 px-5">Class & Section</th>
                  <th className="py-3 px-3">Academic Level</th>
                  <th className="py-3 px-3">Student Leader</th>
                  <th className="py-3 px-3">Leader Passkey Status</th>
                  <th className="py-3 px-3">Access</th>
                  <th className="py-3 px-5 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classLeaderKeys.map((k) => (
                  <tr key={k.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5 font-semibold text-school-blue whitespace-nowrap">
                      {k.className}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {k.academicLevel}
                      {k.aLevelTrack ? ` · ${k.aLevelTrack}` : ''}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-800">
                      {k.leaderName}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      <span className={k.passkeyClaimed ? 'text-emerald-700' : 'text-amber-700'}>
                        {k.passkeyClaimed
                          ? 'Private Passkey Set (Hidden from DOS)'
                          : 'Awaiting Leader Setup'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      <span className={k.active ? 'text-school-blue' : 'text-slate-500'}>
                        {k.active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => openRotateKeyModal(k)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-school-blue hover:bg-slate-100 cursor-pointer"
                      >
                        Reset / Leader
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateClassLeaderKey(k.id, { active: !k.active })}
                        className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {k.active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteClassLeaderKey(k.id)}
                        className="inline-flex items-center p-1 text-slate-400 hover:text-school-red cursor-pointer align-middle"
                        aria-label={`Delete class authorization for ${k.className}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Student Roster & Daily Present / Absent Register */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Student Register & Daily Class Roll
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              DOS office student roster and daily roll register (student leaders upload class totals from the front Student Data Form)
            </p>
          </div>
          {filteredStudents.length > 0 && (
            <button
              type="button"
              onClick={handleMarkAllVisiblePresent}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700/30 text-emerald-700 hover:bg-emerald-50 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark Visible Present
            </button>
          )}
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-school-blue">
              No Individual Roster Students Recorded for This Filter
            </p>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Student leaders submit class totals via the front Student Data Form; you can also add specific learners to the DOS roster manually here if needed.
            </p>
            <button
              type="button"
              onClick={() => setShowStudentModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs font-semibold cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add First Student
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                  <th className="py-3 px-5">Student & Admission No.</th>
                  <th className="py-3 px-3">Class & Gender</th>
                  <th className="py-3 px-3">Entry Source</th>
                  <th className="py-3 px-3">Attendance ({selectedDate || 'Latest'})</th>
                  <th className="py-3 px-5 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map(({ student, entry }) => (
                  <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-school-blue">{student.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {student.admissionNo}
                        {student.guardianPhone ? ` · ${student.guardianPhone}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700">
                      <p className="font-medium text-school-blue">{student.className}</p>
                      <p className="text-slate-500">
                        {student.gender} · {student.termChoice} {student.academicYear}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {entry?.source === 'student' || student.submittedBy === 'student'
                        ? 'Student self-entry'
                        : 'DOS office entry'}
                      {entry?.subject ? ` · ${entry.subject}` : ''}
                    </td>
                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100">
                        {(['Present', 'Absent', 'Late'] as const).map((status) => {
                          const active = entry?.status === status;
                          return (
                            <button
                              key={status}
                              type="button"
                              onClick={() =>
                                onMarkAttendance({
                                  studentId: student.id,
                                  date: selectedDate || profile.activeDate,
                                  academicYear:
                                    selectedYear === 'All'
                                      ? profile.academicYear
                                      : Number(selectedYear),
                                  termChoice:
                                    selectedTerm === 'All' ? profile.termChoice : selectedTerm,
                                  status,
                                })
                              }
                              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                active
                                  ? status === 'Present'
                                    ? 'bg-emerald-700 text-white'
                                    : status === 'Absent'
                                      ? 'bg-school-red text-white'
                                      : 'bg-amber-600 text-white'
                                  : 'text-slate-600 hover:text-school-blue'
                              }`}
                            >
                              {status}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right space-x-2">
                      {entry && (
                        <button
                          type="button"
                          onClick={() => onDeleteAttendance(entry.id)}
                          className="text-xs text-slate-500 hover:text-school-blue cursor-pointer"
                          title="Clear attendance mark for this date"
                        >
                          Clear Mark
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteStudent(student.id)}
                        className="inline-flex items-center p-1 text-slate-400 hover:text-school-red cursor-pointer"
                        aria-label={`Remove ${student.fullName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: Set Total Enrollment Per Class */}
      {showEnrollmentModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {clsEditingId ? `Edit Enrollment · ${clsNameInput}` : 'Set Class Total Enrollment'}
              </h2>
              <button
                type="button"
                onClick={() => setShowEnrollmentModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Class / Stream Name *
                </label>
                <input
                  type="text"
                  required
                  value={clsNameInput}
                  onChange={(e) => setClsNameInput(e.target.value)}
                  placeholder="e.g., S.1 A or S.5 Sciences"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Total Enrolled Students *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={clsTotalInput}
                  onChange={(e) => setClsTotalInput(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Class Teacher (Optional)
                </label>
                <input
                  type="text"
                  value={clsTeacherInput}
                  onChange={(e) => setClsTeacherInput(e.target.value)}
                  placeholder="e.g., Ms. Auma Grace"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEnrollmentModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingClass ? 'Saving...' : 'Save Class Enrollment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Manual Student Registration */}
      {showStudentModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Add Student to Class Roster</h2>
              <button
                type="button"
                onClick={() => setShowStudentModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Student Full Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={stuNameInput}
                  onChange={(e) => setStuNameInput(e.target.value)}
                  placeholder="e.g., Candiru Rebecca"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Admission No.
                  </label>
                  <input
                    type="text"
                    value={stuAdmInput}
                    onChange={(e) => setStuAdmInput(e.target.value)}
                    placeholder="Auto if blank"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Gender
                  </label>
                  <select
                    value={stuGenderInput}
                    onChange={(e) => setStuGenderInput(e.target.value as 'Male' | 'Female')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Class / Stream *
                  </label>
                  <input
                    type="text"
                    required
                    list="apss-class-list"
                    value={stuClassInput}
                    onChange={(e) => setStuClassInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                  <datalist id="apss-class-list">
                    {classList.map((cls) => (
                      <option key={cls} value={cls} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Attendance Status ({selectedDate})
                  </label>
                  <select
                    value={stuInitialStatus}
                    onChange={(e) => setStuInitialStatus(e.target.value as AttendanceStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="Present">Present</option>
                    <option value="Absent">Absent</option>
                    <option value="Late">Late</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Guardian Phone (Optional)
                </label>
                <input
                  type="text"
                  value={stuPhoneInput}
                  onChange={(e) => setStuPhoneInput(e.target.value)}
                  placeholder="e.g., +256 772 000000"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowStudentModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingStudent ? 'Saving...' : 'Save Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Class & Stream Roll */}
      {showClassReportModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Record Class & Stream Roll</h2>
              <button
                type="button"
                onClick={() => setShowClassReportModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveClassReport} className="p-6 space-y-4 text-sm">
              <div>
                <span className="block text-xs font-semibold text-school-blue mb-1">
                  Academic Level *
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRepAcademicLevel('O-Level');
                      if (!['S.1', 'S.2', 'S.3', 'S.4'].includes(repClassLevel)) {
                        setRepClassLevel('S.1');
                      }
                    }}
                    className={`py-1.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      repAcademicLevel === 'O-Level'
                        ? 'bg-school-blue border-school-blue text-white'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    O-Level (S.1 – S.4)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRepAcademicLevel('A-Level');
                      if (!['S.5', 'S.6'].includes(repClassLevel)) {
                        setRepClassLevel('S.5');
                      }
                    }}
                    className={`py-1.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      repAcademicLevel === 'A-Level'
                        ? 'bg-school-blue border-school-blue text-white'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    A-Level (S.5 – S.6)
                  </button>
                </div>
              </div>

              {repAcademicLevel === 'O-Level' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-school-blue mb-1">
                      Class (O-Level) *
                    </label>
                    <select
                      value={repClassLevel}
                      onChange={(e) => setRepClassLevel(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      {['S.1', 'S.2', 'S.3', 'S.4'].map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-school-blue mb-1">
                      Class Section (Manual) *
                    </label>
                    <input
                      type="text"
                      required
                      value={repStream}
                      onChange={(e) => setRepStream(e.target.value)}
                      placeholder="Enter section manually (e.g., A)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-school-blue mb-1">
                        Class (A-Level) *
                      </label>
                      <select
                        value={repClassLevel}
                        onChange={(e) => setRepClassLevel(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="S.5">S.5</option>
                        <option value="S.6">S.6</option>
                      </select>
                    </div>
                    <div>
                      <span className="block text-xs font-semibold text-school-blue mb-1">
                        A-Level Track *
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['Arts', 'Sciences'] as const).map((trk) => (
                          <button
                            key={trk}
                            type="button"
                            onClick={() => setRepALevelTrack(trk)}
                            className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                              repALevelTrack === trk
                                ? 'bg-school-red border-school-red text-white'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {trk}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-school-blue mb-1">
                      Section / Combination (Optional Manual)
                    </label>
                    <input
                      type="text"
                      value={repStream}
                      onChange={(e) => setRepStream(e.target.value)}
                      placeholder="Optional (e.g., PCM, HEG, or Section A)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Enrollment *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    required
                    value={repEnrolled}
                    onChange={(e) => setRepEnrolled(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-emerald-700 mb-1">
                    Present *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    required
                    value={repPresent}
                    onChange={(e) => setRepPresent(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-300 font-mono text-emerald-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-school-red mb-1">
                    Absent *
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={2000}
                    required
                    value={repAbsent}
                    onChange={(e) => setRepAbsent(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-red-300 font-mono text-school-red"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Student Leader / Recorder
                  </label>
                  <input
                    type="text"
                    value={repLeaderName}
                    onChange={(e) => setRepLeaderName(e.target.value)}
                    placeholder="e.g., Class Prefect"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Subject (Optional)
                  </label>
                  <input
                    type="text"
                    value={repSubject}
                    onChange={(e) => setRepSubject(e.target.value)}
                    placeholder="e.g., Morning Roll"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Absent Students / Notes
                </label>
                <input
                  type="text"
                  value={repAbsentNote}
                  onChange={(e) => setRepAbsentNote(e.target.value)}
                  placeholder="Optional list or remarks"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              {repError && (
                <p role="alert" className="text-xs font-medium text-school-red">
                  {repError}
                </p>
              )}
              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowClassReportModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReport}
                  className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                >
                  {savingReport ? 'Saving...' : 'Save Class Roll'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Authorize Class Student Leader Slot */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {issuedCodeInfo ? 'Class Setup Code Ready' : 'Authorize Class Student Leader'}
              </h2>
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            {issuedCodeInfo ? (
              <div className="p-6 space-y-4 text-sm">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Give this one-time Activation Code to <strong className="text-school-blue">{issuedCodeInfo.leaderName}</strong> for{' '}
                  <strong className="text-school-blue">{issuedCodeInfo.className}</strong>. They will use it once on the Student Data Form to create their own private passkey (unknown to the DOS).
                </p>
                <div className="rounded-xl border border-school-blue/25 bg-slate-50 p-4 text-center space-y-2">
                  <p className="text-[11px] font-semibold text-slate-500">
                    One-Time Class Activation Code
                  </p>
                  <p className="font-mono text-2xl font-bold tracking-wider text-school-blue select-all">
                    {issuedCodeInfo.code}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(issuedCodeInfo.code)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-school-blue hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedCode ? 'Code Copied' : 'Copy Code'}
                  </button>
                </div>
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  This code is shown once and expires automatically as soon as the student leader sets their private passkey.
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowKeyModal(false)}
                    className="px-4 py-2 rounded-lg bg-school-blue text-white text-xs font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleIssueClassKey} className="p-6 space-y-4 text-sm">
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
                  For leader privacy, you do not enter a passkey here. The system generates a one-time Activation Code so the student leader sets their own private passkey without DOS knowledge.
                </p>

                <div>
                  <span className="block text-xs font-semibold text-school-blue mb-1">
                    Academic Level *
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setKeyAcademicLevel('O-Level');
                        if (!['S.1', 'S.2', 'S.3', 'S.4'].includes(keyClassLevel)) {
                          setKeyClassLevel('S.1');
                        }
                      }}
                      className={`py-1.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        keyAcademicLevel === 'O-Level'
                          ? 'bg-school-blue border-school-blue text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      O-Level (S.1 – S.4)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setKeyAcademicLevel('A-Level');
                        if (!['S.5', 'S.6'].includes(keyClassLevel)) {
                          setKeyClassLevel('S.5');
                        }
                      }}
                      className={`py-1.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        keyAcademicLevel === 'A-Level'
                          ? 'bg-school-blue border-school-blue text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      A-Level (S.5 – S.6)
                    </button>
                  </div>
                </div>

                {keyAcademicLevel === 'O-Level' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-school-blue mb-1">
                        Class (O-Level) *
                      </label>
                      <select
                        value={keyClassLevel}
                        onChange={(e) => setKeyClassLevel(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                      >
                        {['S.1', 'S.2', 'S.3', 'S.4'].map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-school-blue mb-1">
                        Class Section (Manual) *
                      </label>
                      <input
                        type="text"
                        required
                        value={keyStream}
                        onChange={(e) => setKeyStream(e.target.value)}
                        placeholder="e.g., A or B"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-school-blue mb-1">
                          Class (A-Level) *
                        </label>
                        <select
                          value={keyClassLevel}
                          onChange={(e) => setKeyClassLevel(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                        >
                          <option value="S.5">S.5</option>
                          <option value="S.6">S.6</option>
                        </select>
                      </div>
                      <div>
                        <span className="block text-xs font-semibold text-school-blue mb-1">
                          A-Level Track *
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(['Arts', 'Sciences'] as const).map((trk) => (
                            <button
                              key={trk}
                              type="button"
                              onClick={() => setKeyALevelTrack(trk)}
                              className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                                keyALevelTrack === trk
                                  ? 'bg-school-red border-school-red text-white'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              {trk}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-school-blue mb-1">
                        Section / Combination (Optional Manual)
                      </label>
                      <input
                        type="text"
                        value={keyStream}
                        onChange={(e) => setKeyStream(e.target.value)}
                        placeholder="Optional (e.g., PCM, HEG, or Section A)"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Class Student Leader Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={keyLeaderName}
                    onChange={(e) => setKeyLeaderName(e.target.value)}
                    placeholder="e.g., Okello Brian (S.1 A Prefect)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                {keyError && (
                  <p role="alert" className="text-xs font-medium text-school-red">
                    {keyError}
                  </p>
                )}

                <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowKeyModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingKey}
                    className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                  >
                    {savingKey ? 'Authorizing...' : 'Generate One-Time Setup Code'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Update Leader or Issue Fresh One-Time Setup Code */}
      {rotateTargetKey && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {rotateTargetKey.className} · Leader Access
              </h2>
              <button
                type="button"
                onClick={() => setRotateTargetKey(null)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            {resetActivationCode ? (
              <div className="p-6 space-y-4 text-sm">
                <p className="text-xs text-slate-600 leading-relaxed">
                  The previous passkey for <strong className="text-school-blue">{rotateTargetKey.className}</strong> has been cleared. Give this one-time Activation Code to{' '}
                  <strong className="text-school-blue">{rotateLeaderName || rotateTargetKey.leaderName}</strong> so they can set a new private passkey without DOS knowledge.
                </p>
                <div className="rounded-xl border border-school-blue/25 bg-slate-50 p-4 text-center space-y-2">
                  <p className="text-[11px] font-semibold text-slate-500">
                    New One-Time Activation Code
                  </p>
                  <p className="font-mono text-2xl font-bold tracking-wider text-school-blue select-all">
                    {resetActivationCode}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(resetActivationCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-school-blue hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedCode ? 'Code Copied' : 'Copy Code'}
                  </button>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setRotateTargetKey(null)}
                    className="px-4 py-2 rounded-lg bg-school-blue text-white text-xs font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveLeaderProfile} className="p-6 space-y-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Assigned Student Leader Name
                  </label>
                  <input
                    type="text"
                    required
                    value={rotateLeaderName}
                    onChange={(e) => setRotateLeaderName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-school-blue">
                    Student Leader Forgot Passkey or New Leader Appointed?
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Generate a new one-time Activation Code so the student leader can choose a brand-new private passkey on their own.
                  </p>
                  <button
                    type="button"
                    disabled={savingRotate}
                    onClick={handleResetClassSetupCode}
                    className="px-3 py-1.5 rounded-lg bg-school-blue hover:bg-school-blue-deep text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingRotate ? 'Generating...' : 'Reset & Issue New Activation Code'}
                  </button>
                </div>

                {rotateError && (
                  <p role="alert" className="text-xs font-medium text-school-red">
                    {rotateError}
                  </p>
                )}

                <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setRotateTargetKey(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingRotate}
                    className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                  >
                    {savingRotate ? 'Saving...' : 'Save Leader Name'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Import Student Leader Submission Files (.json / APSS1 Transfer Code) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold">
                  Import Student Leader Submissions
                </h2>
                <p className="text-xs text-blue-100">
                  Upload .json submission files or paste an APSS1 transfer packet code from class student leaders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleConfirmImport} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1.5">
                  Select Student Leader File(s) (.json)
                </label>
                <input
                  type="file"
                  accept=".json,application/json,.txt"
                  multiple
                  onChange={handleImportFileChange}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-school-blue file:text-white hover:file:bg-school-blue-deep cursor-pointer"
                />
                {importFileNames.length > 0 && (
                  <p className="mt-1.5 text-xs text-emerald-700 font-medium">
                    Loaded {parsedImportReports.length} class roll record
                    {parsedImportReports.length === 1 ? '' : 's'} from{' '}
                    {importFileNames.join(', ')}.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Or Paste APSS1 Transfer Code / JSON Packet
                </label>
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste APSS1:... transfer code or exported JSON contents here..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs text-school-blue"
                />
              </div>

              {importError && (
                <p role="alert" className="text-xs font-medium text-school-red">
                  {importError}
                </p>
              )}

              {importSuccess && (
                <p
                  role="status"
                  className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                >
                  {importSuccess}
                </p>
              )}

              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={importingFiles}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {importingFiles ? 'Importing...' : 'Import to DOS Database'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
