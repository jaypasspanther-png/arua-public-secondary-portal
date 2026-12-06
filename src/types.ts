export type SchemeStatus = 'Up to Date' | 'Pending Review' | 'Behind';
export type PaceStatus = 'Ahead' | 'On Track' | 'Behind';
export type AssessmentSeries = 'BOT' | 'MOT' | 'EOT' | 'Practical';

export interface SchoolProfile {
  name: string;
  shortName: string;
  location: string;
  poBox: string;
  founded: string;
  motto: string;
  vision: string;
  mission: string;
  coreValues: string[];
  academicYear: number;
  termChoice: string;
  termStartDate: string;
  termEndDate: string;
  activeDate: string;
  activeTime?: string;
  currentTerm: string;
  currentWeek: number;
  directorName: string;
  directorTitle: string;
  enrollment: number;
  teachingStaffCount: number;
}

export interface Teacher {
  id: string;
  name: string;
  title: string;
  department: string;
  subjects: string[];
  classes: string[];
  email: string;
  phone: string;
  avatarUrl?: string;
  lessonsScheduled: number;
  lessonsTaught: number;
  totalPeriodsAllocated?: number;
  periodsCovered?: number;
  syllabusTargetPct: number;
  syllabusActualPct: number;
  observationAvg: number;
  studentPassRate: number;
  schemeStatus: SchemeStatus;
  lastObservedDate: string;
}

export interface Observation {
  id: string;
  teacherId: string;
  teacherName: string;
  department: string;
  classStream: string;
  subject: string;
  academicYear: number;
  termChoice: string;
  date: string;
  weekNumber: number;
  lessonTopic: string;
  pedagogicalScore: number;
  learnerEngagementScore: number;
  syllabusPace: PaceStatus;
  strengths: string;
  areasForImprovement: string;
  observedBy: string;
}

export interface ClassroomRecord {
  id: string;
  stream: string;
  subject: string;
  department: string;
  teacherId: string;
  teacherName: string;
  assessmentType: AssessmentSeries;
  academicYear: number;
  termChoice: string;
  date: string;
  enrolledCount: number;
  attendancePct: number;
  meanScore: number;
  passRatePct: number;
  distinctionCount: number;
  needsSupportCount: number;
  keyTopicNote: string;
}

export interface WeeklyDailyBreakdown {
  date: string;
  dayLabel: string;
  observationsCount: number;
  assessmentsCount: number;
  classReportsCount: number;
  studentsPresent: number;
  studentsAbsent: number;
  hasActivity: boolean;
}

export interface WeeklyClassAttendanceSnapshot {
  className: string;
  academicLevel?: string;
  stream: string;
  totalEnrolled: number;
  avgPresent: number;
  avgAbsent: number;
  attendancePct: number;
  reportsCount: number;
}

export interface WeeklyTeacherSnapshot {
  teacherId: string;
  teacherName: string;
  department: string;
  lessonsTaught: number;
  lessonsScheduled: number;
  totalPeriodsAllocated?: number;
  periodsCovered?: number;
  periodsMissed?: number;
  taughtInWeek?: boolean;
  syllabusActualPct: number;
  syllabusTargetPct: number;
  observationAvg: number;
  studentPassRate: number;
  schemeStatus: SchemeStatus;
}

export interface WeeklySummary {
  id: string;
  academicYear: number;
  termChoice: string;
  weekNumber: number;
  weekLabel: string;
  dateRange: string;
  startDate?: string;
  endDate?: string;
  learningDaysCount?: number;
  learningDaysLogged?: number;
  teachersTaughtCount?: number;
  totalTeachersCount?: number;
  totalPeriodsHad?: number;
  totalPeriodsFulfilled?: number;
  totalPeriodsMissed?: number;
  lessonsCompletionPct: number;
  avgSyllabusPct: number;
  observationsConducted: number;
  avgObservationScore: number;
  avgClassPassRate: number;
  studentAttendancePct?: number;
  totalStudentsPresent?: number;
  totalStudentsAbsent?: number;
  dailyBreakdown?: WeeklyDailyBreakdown[];
  classAttendanceSnapshot?: WeeklyClassAttendanceSnapshot[];
  teacherSnapshot?: WeeklyTeacherSnapshot[];
  highlights: string;
  supportPriorities: string;
  directorRemarks: string;
  status: 'Draft' | 'Published';
  compiledAt: string;
}

export interface FeedbackRule {
  id: string;
  name: string;
  metric: 'syllabusGap' | 'observationAvg' | 'studentPassRate' | 'lessonCompletion';
  threshold: number;
  description: string;
  templateMessage: string;
  autoSend: boolean;
  active: boolean;
}

export interface FeedbackDispatch {
  id: string;
  teacherId: string;
  teacherName: string;
  department: string;
  ruleId: string;
  ruleName: string;
  triggerReason: string;
  message: string;
  status: 'Queued' | 'Sent' | 'Acknowledged';
  createdAt: string;
  sentAt?: string;
}

export interface FacultyMessage {
  id: string;
  threadId: string; // teacherId or 'broadcast'
  senderRole: 'dos' | 'teacher';
  senderName: string;
  body: string;
  timestamp: string;
  contextLabel?: string;
  read: boolean;
}

export interface CustomReport {
  id: string;
  title: string;
  academicYear?: number | 'All';
  termChoice?: string;
  dateFrom?: string;
  dateTo?: string;
  streams: string[];
  departments: string[];
  metricFocus: 'overall' | 'teaching_vs_learning' | 'syllabus_pace' | 'attendance_impact';
  executiveNotes: string;
  createdAt: string;
  createdBy: string;
}

export interface ClassEnrollment {
  id: string;
  className: string;
  academicYear: number;
  termChoice: string;
  totalEnrolled: number;
  classTeacher?: string;
}

export interface StudentRecord {
  id: string;
  admissionNo: string;
  fullName: string;
  className: string;
  gender: 'Male' | 'Female';
  guardianPhone?: string;
  academicYear: number;
  termChoice: string;
  submittedBy: 'student' | 'dos';
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late';

export interface StudentAttendanceEntry {
  id: string;
  studentId?: string;
  admissionNo: string;
  studentName: string;
  className: string;
  subject?: string;
  date: string;
  academicYear: number;
  termChoice: string;
  status: AttendanceStatus;
  source: 'student' | 'dos';
  remarks?: string;
  recordedAt: string;
}

export interface ClassAttendanceReport {
  id: string;
  academicLevel?: 'O-Level' | 'A-Level';
  aLevelTrack?: 'Arts' | 'Sciences';
  classLevel: string;
  stream: string;
  className: string;
  totalEnrolled: number;
  studentsPresent: number;
  studentsAbsent: number;
  date: string;
  time?: string;
  academicYear: number;
  termChoice: string;
  subject?: string;
  studentLeaderName: string;
  absentNamesNote?: string;
  submittedBy: 'student_leader' | 'dos';
  submittedAt: string;
}

export interface StudentLeaderTransferPacket {
  format: 'arua-public-portal-submission-v1';
  exportedAt: string;
  schoolName: string;
  academicYear: number;
  termChoice: string;
  classLeader: {
    academicLevel: 'O-Level' | 'A-Level';
    aLevelTrack?: 'Arts' | 'Sciences';
    classLevel: string;
    stream: string;
    className: string;
    leaderName: string;
  };
  enrollment: {
    className: string;
    totalEnrolled: number;
    academicYear: number;
    termChoice: string;
  };
  reports: ClassAttendanceReport[];
}

export interface PasskeyRecord {
  salt: string;
  hash: string;
  updatedAt: string;
}

export interface ClassLeaderAccess {
  id: string;
  academicLevel: 'O-Level' | 'A-Level';
  aLevelTrack?: 'Arts' | 'Sciences';
  classLevel: string;
  stream: string;
  className: string;
  leaderName: string;
  passkeyRecord?: PasskeyRecord;
  activationCodeRecord?: PasskeyRecord;
  passkeyClaimed: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClassLeaderKeySummary {
  id: string;
  academicLevel: 'O-Level' | 'A-Level';
  aLevelTrack?: 'Arts' | 'Sciences';
  classLevel: string;
  stream: string;
  className: string;
  leaderName: string;
  passkeyClaimed: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicClassKeyOption {
  id: string;
  academicLevel: 'O-Level' | 'A-Level';
  aLevelTrack?: 'Arts' | 'Sciences';
  classLevel: string;
  stream: string;
  className: string;
  passkeyClaimed: boolean;
  active: boolean;
}

export interface PublicSchoolInfo {
  schoolProfile: SchoolProfile;
  passkeyConfigured: boolean;
  envOverrideActive: boolean;
  classNames: string[];
  registeredClassKeys: PublicClassKeyOption[];
}

export interface SchoolDatabase {
  schoolProfile: SchoolProfile;
  passkeyRecord?: PasskeyRecord;
  classLeaderKeys?: ClassLeaderAccess[];
  classLeaderKeySummaries?: ClassLeaderKeySummary[];
  teachers: Teacher[];
  observations: Observation[];
  classroomRecords: ClassroomRecord[];
  weeklySummaries: WeeklySummary[];
  feedbackRules: FeedbackRule[];
  feedbackDispatches: FeedbackDispatch[];
  messages: FacultyMessage[];
  customReports: CustomReport[];
  classEnrollments: ClassEnrollment[];
  students: StudentRecord[];
  attendanceEntries: StudentAttendanceEntry[];
  classAttendanceReports: ClassAttendanceReport[];
}



