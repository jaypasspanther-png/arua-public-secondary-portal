import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BotMessageSquare,
  CalendarDays,
  ClipboardList,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquare,
  School,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AttendanceStatus,
  ClassAttendanceReport,
  ClassEnrollment,
  ClassLeaderKeySummary,
  ClassroomRecord,
  CustomReport,
  FeedbackRule,
  Observation,
  PublicSchoolInfo,
  SchoolDatabase,
  SchoolProfile,
  StudentRecord,
  Teacher,
  WeeklySummary,
} from './types.ts';
import { getPublicSchoolInfo, loadLocalDatabase } from './lib/localStore.ts';
import {
  acknowledgeFeedbackDispatchClient,
  addClassReportClient,
  addClassroomRecordClient,
  addStudentClient,
  changeDirectorPasskeyAuthedClient,
  compileWeeklySummaryClient,
  createClassLeaderKeyClient,
  deleteAttendanceClient,
  deleteClassLeaderKeyClient,
  deleteClassReportClient,
  deleteStudentClient,
  deleteTeacherClient,
  fetchPublicSchoolInfo,
  importStudentLeaderSubmissionsClient,
  logObservationClient,
  logoutDirectorClient,
  markAttendanceClient,
  markThreadReadClient,
  runFeedbackScanClient,
  saveClassEnrollmentClient,
  saveCustomReportClient,
  saveTeacherClient,
  sendFeedbackDispatchClient,
  sendMessageClient,
  updateClassLeaderKeyClient,
  updateFeedbackRuleClient,
  updateSchoolProfileClient,
  updateWeeklySummaryClient,
} from './lib/portalClient.ts';
import { SchoolBadgeImage, SchoolCrestSvg } from './components/SchoolCrest.tsx';
import { PasskeyGate } from './components/PasskeyGate.tsx';
import { TeacherModal } from './components/TeacherModal.tsx';
import { AcademicCalendarModal } from './components/AcademicCalendarModal.tsx';
import { OverviewPortal, type WorkspaceTab } from './components/OverviewPortal.tsx';
import { TeacherMonitoringView } from './components/TeacherMonitoringView.tsx';
import { ClassroomPerformanceView } from './components/ClassroomPerformanceView.tsx';
import { StudentAttendanceView } from './components/StudentAttendanceView.tsx';
import { WeeklySummariesView } from './components/WeeklySummariesView.tsx';
import { AutomatedFeedbackView } from './components/AutomatedFeedbackView.tsx';
import { FacultyMessagingView } from './components/FacultyMessagingView.tsx';
import { CustomAnalyticsView } from './components/CustomAnalyticsView.tsx';

const NAV_ITEMS: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'School Overview', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Teacher Monitoring', icon: ClipboardList },
  { id: 'classrooms', label: 'Classroom Performance', icon: School },
  { id: 'attendance', label: 'Student Attendance', icon: UserCheck },
  { id: 'weekly', label: 'Weekly Summaries', icon: FileSpreadsheet },
  { id: 'feedback', label: 'Automated Feedback', icon: BotMessageSquare },
  { id: 'messaging', label: 'Faculty Messaging', icon: MessageSquare },
  { id: 'analytics', label: 'Custom Analytics', icon: BarChart3 },
];

export default function App() {
  const [db, setDb] = useState<SchoolDatabase>(() => loadLocalDatabase());
  const [publicInfo, setPublicInfo] = useState<PublicSchoolInfo>(() =>
    getPublicSchoolInfo(loadLocalDatabase())
  );
  const [backendOnline, setBackendOnline] = useState<boolean>(false);
  const [dosToken, setDosToken] = useState<string>('');
  const [isLocked, setIsLocked] = useState(true);
  const [gatePortalMode, setGatePortalMode] = useState<'director' | 'student'>('director');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [activeThreadId, setActiveThreadId] = useState<string>('broadcast');
  const [showObservationModal, setShowObservationModal] = useState(false);
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [showPasskeyModal, setShowPasskeyModal] = useState(false);
  const [currentPasskeyInput, setCurrentPasskeyInput] = useState('');
  const [newPasskeyInput, setNewPasskeyInput] = useState('');
  const [confirmPasskeyInput, setConfirmPasskeyInput] = useState('');
  const [showPasskeyChars, setShowPasskeyChars] = useState(false);
  const [passkeySubmitting, setPasskeySubmitting] = useState(false);
  const [passkeyMsg, setPasskeyMsg] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  const refreshPublicInfo = useCallback(async () => {
    const res = await fetchPublicSchoolInfo();
    setPublicInfo(res.publicInfo);
    setBackendOnline(res.backendOnline);
    setDb((prev) => ({
      ...prev,
      schoolProfile: res.publicInfo.schoolProfile,
    }));
  }, []);

  useEffect(() => {
    void refreshPublicInfo();
  }, [refreshPublicInfo]);

  const applyNextDb = useCallback((nextDb: SchoolDatabase) => {
    setDb(nextDb);
    setPublicInfo(getPublicSchoolInfo(nextDb));
  }, []);

  const handleUnlockSuccess = (token: string, updatedDb?: SchoolDatabase) => {
    setDosToken(token);
    if (updatedDb) {
      applyNextDb(updatedDb);
    } else {
      applyNextDb(loadLocalDatabase());
    }
    setIsLocked(false);
  };

  const handleLockPortal = (mode: 'director' | 'student' = 'director') => {
    void logoutDirectorClient(dosToken);
    setDosToken('');
    setGatePortalMode(mode);
    setIsLocked(true);
    setMobileMenuOpen(false);
    void refreshPublicInfo();
  };

  const handleUpdateSchoolProfile = async (patch: Partial<SchoolProfile>) => {
    const { db: nextDb, updated } = await updateSchoolProfileClient(dosToken, db, patch);
    applyNextDb(nextDb);
    notify(
      `Active calendar updated to ${updated.termChoice} · ${updated.academicYear} (Week ${updated.currentWeek}).`
    );
  };

  const handleSaveTeacher = async (payload: Partial<Teacher>, editingId?: string) => {
    const { db: nextDb, teacher } = await saveTeacherClient(dosToken, db, payload, editingId);
    applyNextDb(nextDb);
    notify(editingId ? `Updated ${teacher.name}.` : `Added ${teacher.name} to faculty directory.`);
  };

  const handleDeleteTeacher = async (id: string) => {
    const nextDb = await deleteTeacherClient(dosToken, db, id);
    applyNextDb(nextDb);
    if (activeThreadId === id) setActiveThreadId('broadcast');
    notify('Teacher removed from directory.');
  };

  const handleLogObservation = async (payload: Partial<Observation>) => {
    const { db: nextDb, autoGeneratedCount } = await logObservationClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify(
      autoGeneratedCount > 0
        ? `Observation saved. ${autoGeneratedCount} automated feedback item generated.`
        : 'Classroom observation saved.'
    );
  };

  const handleUpdateTeacher = async (id: string, patch: Partial<Teacher>) => {
    const { db: nextDb } = await saveTeacherClient(dosToken, db, patch, id);
    applyNextDb(nextDb);
    notify('Teacher instructional progress updated.');
  };

  const handleAddClassroomRecord = async (payload: Partial<ClassroomRecord>) => {
    const nextDb = await addClassroomRecordClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify('Classroom assessment record saved.');
  };

  const handleCompileWeekly = async (payload: {
    academicYear: number;
    termChoice: string;
    weekNumber: number;
    startDate: string;
    endDate: string;
    dateRange: string;
    directorRemarks: string;
    status: 'Draft' | 'Published';
  }): Promise<WeeklySummary> => {
    const { db: nextDb, summary } = await compileWeeklySummaryClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify(`${summary.weekLabel} report, form & summary generated.`);
    return summary;
  };

  const handleUpdateWeekly = async (id: string, patch: Partial<WeeklySummary>) => {
    const nextDb = await updateWeeklySummaryClient(dosToken, db, id, patch);
    applyNextDb(nextDb);
    notify('Weekly summary updated.');
  };

  const handleRunFeedbackScan = async (): Promise<number> => {
    const { db: nextDb, generatedCount } = await runFeedbackScanClient(dosToken, db);
    applyNextDb(nextDb);
    return generatedCount;
  };

  const handleUpdateRule = async (id: string, patch: Partial<FeedbackRule>) => {
    const nextDb = await updateFeedbackRuleClient(dosToken, db, id, patch);
    applyNextDb(nextDb);
  };

  const handleSendDispatch = async (id: string, message?: string) => {
    const { db: nextDb, teacherName } = await sendFeedbackDispatchClient(dosToken, db, id, message);
    applyNextDb(nextDb);
    notify(`Feedback dispatched to ${teacherName}.`);
  };

  const handleAcknowledgeDispatch = async (id: string) => {
    const nextDb = await acknowledgeFeedbackDispatchClient(dosToken, db, id);
    applyNextDb(nextDb);
  };

  const handleSendMessage = async (payload: {
    threadId: string;
    body: string;
    contextLabel?: string;
    senderRole?: 'dos' | 'teacher';
    senderName?: string;
  }) => {
    if (!payload.threadId || !payload.body.trim()) return;
    const nextDb = await sendMessageClient(dosToken, db, payload);
    applyNextDb(nextDb);
  };

  const handleMarkThreadRead = useCallback(
    async (threadId: string) => {
      const nextDb = await markThreadReadClient(dosToken, db, threadId);
      setDb(nextDb);
    },
    [dosToken, db]
  );

  const handleSaveReport = async (payload: Partial<CustomReport>): Promise<CustomReport> => {
    const { db: nextDb, report } = await saveCustomReportClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify('Custom analytics report snapshot saved.');
    return report;
  };

  const handleSaveClassEnrollment = async (payload: Partial<ClassEnrollment>) => {
    const { db: nextDb, saved } = await saveClassEnrollmentClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify(`Enrollment saved for ${saved.className}.`);
  };

  const handleAddStudent = async (payload: Partial<StudentRecord>) => {
    const { db: nextDb, student } = await addStudentClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify(`Student ${student.fullName} added to ${student.className}.`);
  };

  const handleDeleteStudent = async (id: string) => {
    const nextDb = await deleteStudentClient(dosToken, db, id);
    applyNextDb(nextDb);
    notify('Student removed from roster.');
  };

  const handleMarkAttendance = async (payload: {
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
  }) => {
    const nextDb = await markAttendanceClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify(
      Array.isArray(payload.entries)
        ? `Updated attendance for ${payload.entries.length} students.`
        : 'Student attendance recorded.'
    );
  };

  const handleDeleteAttendance = async (id: string) => {
    const nextDb = await deleteAttendanceClient(dosToken, db, id);
    applyNextDb(nextDb);
  };

  const handleAddClassReport = async (payload: Partial<ClassAttendanceReport>) => {
    const { db: nextDb, report } = await addClassReportClient(dosToken, db, payload);
    applyNextDb(nextDb);
    notify(`Class roll saved for ${report.className}.`);
  };

  const handleImportStudentLeaderFiles = async (
    reports: Partial<ClassAttendanceReport>[]
  ): Promise<{ importedCount: number; skippedCount: number; updatedClasses: string[] }> => {
    const res = await importStudentLeaderSubmissionsClient(dosToken, db, reports);
    applyNextDb(res.db);
    notify(
      `Imported ${res.importedCount} student leader submission${res.importedCount === 1 ? '' : 's'}.`
    );
    return {
      importedCount: res.importedCount,
      skippedCount: res.skippedCount,
      updatedClasses: res.updatedClasses,
    };
  };

  const handleDeleteClassReport = async (id: string) => {
    const nextDb = await deleteClassReportClient(dosToken, db, id);
    applyNextDb(nextDb);
    notify('Class attendance report removed.');
  };

  const handleCreateClassLeaderKey = async (payload: {
    academicLevel: 'O-Level' | 'A-Level';
    aLevelTrack?: 'Arts' | 'Sciences';
    classLevel: string;
    stream: string;
    leaderName: string;
  }): Promise<{ keySummary: ClassLeaderKeySummary; oneTimeActivationCode: string }> => {
    const { db: nextDb, keySummary, oneTimeActivationCode } = await createClassLeaderKeyClient(
      dosToken,
      db,
      payload
    );
    applyNextDb(nextDb);
    notify(`Authorized ${keySummary.className} with one-time setup code.`);
    return { keySummary, oneTimeActivationCode };
  };

  const handleUpdateClassLeaderKey = async (
    id: string,
    patch: { leaderName?: string; active?: boolean; resetPasskey?: boolean }
  ): Promise<{ keySummary: ClassLeaderKeySummary; oneTimeActivationCode?: string }> => {
    const { db: nextDb, keySummary, oneTimeActivationCode } = await updateClassLeaderKeyClient(
      dosToken,
      db,
      id,
      patch
    );
    applyNextDb(nextDb);
    notify(
      patch.resetPasskey
        ? `Issued new one-time setup code for ${keySummary.className}.`
        : `Updated class access settings for ${keySummary.className}.`
    );
    return { keySummary, oneTimeActivationCode };
  };

  const handleDeleteClassLeaderKey = async (id: string) => {
    const nextDb = await deleteClassLeaderKeyClient(dosToken, db, id);
    applyNextDb(nextDb);
    notify('Class student leader passkey removed.');
  };

  const openPasskeyModal = () => {
    setCurrentPasskeyInput('');
    setNewPasskeyInput('');
    setConfirmPasskeyInput('');
    setShowPasskeyChars(false);
    setPasskeyMsg(null);
    setShowPasskeyModal(true);
  };

  const handleChangePasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasskeyMsg(null);
    const cleanCurrent = currentPasskeyInput.trim();
    const cleanNew = newPasskeyInput.trim();
    const cleanConfirm = confirmPasskeyInput.trim();

    if (cleanNew.length < 4) {
      setPasskeyMsg('New passkey must be at least 4 characters long.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPasskeyMsg('New passkey confirmation does not match.');
      return;
    }
    if (publicInfo.passkeyConfigured && cleanNew === cleanCurrent) {
      setPasskeyMsg('New passkey must be different from your current passkey.');
      return;
    }

    setPasskeySubmitting(true);
    try {
      const { token: nextToken, db: nextDb } = await changeDirectorPasskeyAuthedClient(
        dosToken,
        cleanCurrent,
        cleanNew,
        cleanConfirm
      );
      setDosToken(nextToken);
      if (nextDb) {
        applyNextDb(nextDb);
      } else {
        void refreshPublicInfo();
      }
      setCurrentPasskeyInput('');
      setNewPasskeyInput('');
      setConfirmPasskeyInput('');
      setShowPasskeyModal(false);
      notify('Director passkey updated.');
    } catch (err) {
      setPasskeyMsg(err instanceof Error ? err.message : 'Could not update passkey.');
    } finally {
      setPasskeySubmitting(false);
    }
  };

  const openMessagingForTeacher = (teacherId: string) => {
    setActiveThreadId(teacherId);
    setActiveTab('messaging');
  };

  const openObservationModal = () => {
    setActiveTab('monitoring');
    setShowObservationModal(true);
  };

  const openAddTeacherModal = () => {
    setEditingTeacher(null);
    setShowTeacherModal(true);
  };

  const openEditTeacherModal = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setShowTeacherModal(true);
  };

  if (isLocked) {
    return (
      <PasskeyGate
        publicInfo={publicInfo}
        backendOnline={backendOnline}
        initialPortalMode={gatePortalMode}
        onUnlockSuccess={handleUnlockSuccess}
        onPublicProfileUpdate={(schoolProfile, updatedDb) => {
          setPublicInfo((prev) => ({
            ...(updatedDb ? getPublicSchoolInfo(updatedDb) : prev),
            schoolProfile,
          }));
          if (updatedDb) {
            setDb(updatedDb);
          } else {
            setDb((prev) => ({ ...prev, schoolProfile }));
          }
        }}
        onDatabaseChange={(nextDb) => applyNextDb(nextDb)}
      />
    );
  }

  const unreadMessagesCount = db.messages.filter((m) => !m.read).length;
  const queuedFeedbackCount = db.feedbackDispatches.filter((f) => f.status === 'Queued').length;
  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'School Overview';

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-school-blue-deep/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Persistent Official Royal Blue School Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[264px] shrink-0 bg-school-blue text-white flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Official School Lockup + Editable Term/Year trigger */}
          <div className="px-5 py-5 border-b border-white/15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SchoolBadgeImage size="sm" />
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-white truncate">
                  {db.schoolProfile.shortName}
                </p>
                <button
                  type="button"
                  onClick={() => setShowCalendarModal(true)}
                  className="inline-flex items-center gap-1 text-xs text-school-gold hover:underline truncate cursor-pointer"
                  title="Change Academic Year, Term & Dates"
                >
                  <CalendarDays className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {db.schoolProfile.termChoice} · {db.schoolProfile.academicYear}
                  </span>
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-blue-100 hover:text-white p-1 cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 overflow-y-auto flex-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const count =
                item.id === 'messaging'
                  ? unreadMessagesCount
                  : item.id === 'feedback'
                    ? queuedFeedbackCount
                    : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-school-red text-white'
                      : 'text-blue-100 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {count > 0 && (
                    <span className="font-mono text-xs tabular-nums text-school-gold shrink-0">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Back-End Crest, Motto & Security Controls */}
        <div className="p-4 border-t border-white/15 bg-school-blue-deep/80 space-y-3">
          <div className="flex items-center gap-3">
            <SchoolCrestSvg className="w-10 h-10 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-display italic text-school-gold truncate">
                “{db.schoolProfile.motto}”
              </p>
              <p className="text-xs text-blue-100 truncate mt-0.5 tabular-nums">
                Week {db.schoolProfile.currentWeek} · {db.schoolProfile.activeDate}
                {db.schoolProfile.activeTime ? ` · ${db.schoolProfile.activeTime}` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={openPasskeyModal}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Change Passkey
            </button>
            <button
              type="button"
              onClick={() => handleLockPortal('director')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-school-red/90 hover:bg-school-red text-xs text-white cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock Portal
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 Primary Action on right */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-school-blue hover:bg-slate-50 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-school-blue whitespace-nowrap shrink-0">
                {db.schoolProfile.name}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate hidden sm:inline">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openAddTeacherModal}
              className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add Teacher
            </button>
          </div>
        </header>

        {/* Active Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewPortal
              profile={db.schoolProfile}
              teachers={db.teachers}
              observations={db.observations}
              classroomRecords={db.classroomRecords}
              classEnrollments={db.classEnrollments}
              students={db.students}
              attendanceEntries={db.attendanceEntries}
              classAttendanceReports={db.classAttendanceReports || []}
              feedbackDispatches={db.feedbackDispatches}
              latestSummary={db.weeklySummaries[0]}
              onNavigate={setActiveTab}
              onOpenObservationModal={openObservationModal}
              onOpenAddTeacherModal={openAddTeacherModal}
              onOpenCalendarModal={() => setShowCalendarModal(true)}
              onOpenPasskeyModal={openPasskeyModal}
              onMessageTeacher={openMessagingForTeacher}
            />
          )}

          {activeTab === 'monitoring' && (
            <TeacherMonitoringView
              profile={db.schoolProfile}
              teachers={db.teachers}
              observations={db.observations}
              onLogObservation={handleLogObservation}
              onUpdateTeacher={handleUpdateTeacher}
              onDeleteTeacher={handleDeleteTeacher}
              onOpenAddTeacher={openAddTeacherModal}
              onEditTeacher={openEditTeacherModal}
              onMessageTeacher={openMessagingForTeacher}
              showObservationModal={showObservationModal}
              setShowObservationModal={setShowObservationModal}
            />
          )}

          {activeTab === 'classrooms' && (
            <ClassroomPerformanceView
              profile={db.schoolProfile}
              records={db.classroomRecords}
              teachers={db.teachers}
              onAddRecord={handleAddClassroomRecord}
              onOpenAddTeacher={openAddTeacherModal}
            />
          )}

          {activeTab === 'attendance' && (
            <StudentAttendanceView
              profile={db.schoolProfile}
              classEnrollments={db.classEnrollments}
              students={db.students}
              attendanceEntries={db.attendanceEntries}
              classAttendanceReports={db.classAttendanceReports || []}
              classLeaderKeys={db.classLeaderKeySummaries || []}
              onSaveClassEnrollment={handleSaveClassEnrollment}
              onAddStudent={handleAddStudent}
              onDeleteStudent={handleDeleteStudent}
              onMarkAttendance={handleMarkAttendance}
              onDeleteAttendance={handleDeleteAttendance}
              onAddClassReport={handleAddClassReport}
              onImportStudentLeaderFiles={handleImportStudentLeaderFiles}
              onDeleteClassReport={handleDeleteClassReport}
              onCreateClassLeaderKey={handleCreateClassLeaderKey}
              onUpdateClassLeaderKey={handleUpdateClassLeaderKey}
              onDeleteClassLeaderKey={handleDeleteClassLeaderKey}
            />
          )}

          {activeTab === 'weekly' && (
            <WeeklySummariesView
              profile={db.schoolProfile}
              summaries={db.weeklySummaries}
              teachers={db.teachers}
              observations={db.observations}
              classroomRecords={db.classroomRecords}
              classAttendanceReports={db.classAttendanceReports || []}
              onCompileWeekly={handleCompileWeekly}
              onUpdateSummary={handleUpdateWeekly}
            />
          )}

          {activeTab === 'feedback' && (
            <AutomatedFeedbackView
              rules={db.feedbackRules}
              dispatches={db.feedbackDispatches}
              onRunScan={handleRunFeedbackScan}
              onUpdateRule={handleUpdateRule}
              onSendDispatch={handleSendDispatch}
              onAcknowledgeDispatch={handleAcknowledgeDispatch}
            />
          )}

          {activeTab === 'messaging' && (
            <FacultyMessagingView
              profile={db.schoolProfile}
              teachers={db.teachers}
              messages={db.messages}
              activeThreadId={activeThreadId}
              onSelectThread={setActiveThreadId}
              onSendMessage={handleSendMessage}
              onMarkThreadRead={handleMarkThreadRead}
            />
          )}

          {activeTab === 'analytics' && (
            <CustomAnalyticsView
              profile={db.schoolProfile}
              teachers={db.teachers}
              classroomRecords={db.classroomRecords}
              savedReports={db.customReports}
              onSaveReport={handleSaveReport}
            />
          )}
        </main>
      </div>

      {/* Academic Year, Term Choice & Dates Modal */}
      <AcademicCalendarModal
        open={showCalendarModal}
        profile={db.schoolProfile}
        onClose={() => setShowCalendarModal(false)}
        onSave={handleUpdateSchoolProfile}
      />

      {/* Manual Teacher Entry / Edit Modal */}
      <TeacherModal
        open={showTeacherModal}
        initialTeacher={editingTeacher}
        onClose={() => {
          setShowTeacherModal(false);
          setEditingTeacher(null);
        }}
        onSave={handleSaveTeacher}
      />

      {/* Change Director Passkey Modal */}
      {showPasskeyModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {db.passkeyRecord ? 'Change Director Passkey' : 'Set Director Passkey'}
              </h2>
              <button
                type="button"
                onClick={() => setShowPasskeyModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleChangePasskey} className="p-6 space-y-4 text-sm">
              {(publicInfo.passkeyConfigured || db.passkeyRecord) && (
                <div>
                  <label className="block text-xs font-semibold text-school-blue mb-1">
                    Current Passkey
                  </label>
                  <div className="relative">
                    <input
                      type={showPasskeyChars ? 'text' : 'password'}
                      required
                      autoFocus
                      value={currentPasskeyInput}
                      onChange={(e) => setCurrentPasskeyInput(e.target.value)}
                      placeholder="Enter current passkey"
                      className="w-full pl-3 pr-10 py-2 rounded-lg border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasskeyChars((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-1 cursor-pointer"
                      aria-label={showPasskeyChars ? 'Hide passkeys' : 'Show passkeys'}
                    >
                      {showPasskeyChars ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  New Passkey (min 4 characters)
                </label>
                <input
                  type={showPasskeyChars ? 'text' : 'password'}
                  required
                  value={newPasskeyInput}
                  onChange={(e) => setNewPasskeyInput(e.target.value)}
                  placeholder="Enter new passkey"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-school-blue mb-1">
                  Confirm New Passkey
                </label>
                <input
                  type={showPasskeyChars ? 'text' : 'password'}
                  required
                  value={confirmPasskeyInput}
                  onChange={(e) => setConfirmPasskeyInput(e.target.value)}
                  placeholder="Re-enter new passkey"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              {passkeyMsg && <p role="alert" className="text-xs text-school-red font-medium">{passkeyMsg}</p>}
              <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPasskeyModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passkeySubmitting}
                  className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                >
                  {passkeySubmitting ? 'Saving...' : 'Save New Passkey'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transient Confirmation Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-school-blue text-white px-4 py-3 text-sm font-medium shadow-lg border border-school-gold/60"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
