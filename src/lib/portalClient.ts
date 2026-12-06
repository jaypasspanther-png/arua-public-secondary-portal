import type {
  AttendanceStatus,
  ClassAttendanceReport,
  ClassEnrollment,
  ClassLeaderKeySummary,
  ClassroomRecord,
  CustomReport,
  FacultyMessage,
  FeedbackDispatch,
  FeedbackRule,
  Observation,
  PublicClassKeyOption,
  PublicSchoolInfo,
  SchoolDatabase,
  SchoolProfile,
  StudentRecord,
  Teacher,
  WeeklySummary,
} from '../types.ts';
import {
  acknowledgeFeedbackDispatchLocal,
  addClassReportLocal,
  addClassroomRecordLocal,
  addStudentLocal,
  changeDirectorPasskeyLocal,
  changeStudentLeaderPasskeyLocal,
  changeStudentLeaderPasskeyPublicLocal,
  claimStudentLeaderPasskeyLocal,
  compileWeeklySummaryLocal,
  createClassLeaderKeyLocal,
  deleteAttendanceLocal,
  deleteClassLeaderKeyLocal,
  deleteClassReportLocal,
  deleteStudentLocal,
  deleteTeacherLocal,
  getPublicSchoolInfo,
  importStudentLeaderSubmissionsLocal,
  loadLocalDatabase,
  logObservationLocal,
  markAttendanceLocal,
  markThreadReadLocal,
  registerStudentLeaderLocal,
  runFeedbackScanLocal,
  saveClassEnrollmentLocal,
  saveCustomReportLocal,
  saveLocalDatabase,
  saveTeacherLocal,
  sendFeedbackDispatchLocal,
  sendMessageLocal,
  setupDirectorPasskeyLocal,
  submitStudentLeaderReportLocal,
  unlockDirectorPasskeyLocal,
  unlockStudentLeaderLocal,
  updateClassLeaderKeyLocal,
  updateFeedbackRuleLocal,
  updateSchoolProfileLocal,
  updateSessionContextLocal,
  updateWeeklySummaryLocal,
} from './localStore.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

let backendOnline = false;

export function isExpressBackendOnline(): boolean {
  return backendOnline;
}

class NetworkUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkUnavailableError';
  }
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token && !options.token.startsWith('local-')) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    throw new NetworkUnavailableError(
      err instanceof Error ? err.message : 'Unable to reach Node.js backend.'
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new NetworkUnavailableError(`Non-JSON response (${res.status}) from ${path}`);
  }

  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchPublicSchoolInfo(): Promise<{
  publicInfo: PublicSchoolInfo;
  backendOnline: boolean;
}> {
  try {
    const info = await apiRequest<PublicSchoolInfo>('/api/public/school');
    backendOnline = true;
    return { publicInfo: info, backendOnline: true };
  } catch (err) {
    if (err instanceof NetworkUnavailableError) {
      backendOnline = false;
      const localDb = loadLocalDatabase();
      return { publicInfo: getPublicSchoolInfo(localDb), backendOnline: false };
    }
    backendOnline = false;
    const localDb = loadLocalDatabase();
    return { publicInfo: getPublicSchoolInfo(localDb), backendOnline: false };
  }
}

export async function updateSessionContextClient(patch: {
  academicYear?: number;
  termChoice?: string;
  activeDate?: string;
  activeTime?: string;
}): Promise<{ schoolProfile: SchoolProfile; db?: SchoolDatabase }> {
  if (backendOnline) {
    try {
      const res = await apiRequest<{ schoolProfile: SchoolProfile }>(
        '/api/public/session-context',
        { method: 'PUT', body: patch }
      );
      return { schoolProfile: res.schoolProfile };
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  const { db, schoolProfile } = updateSessionContextLocal(patch);
  return { schoolProfile, db };
}

export async function setupDirectorPasskeyClient(
  passkey: string,
  directorName?: string
): Promise<{ token: string; db: SchoolDatabase }> {
  if (backendOnline) {
    try {
      const res = await apiRequest<{ token: string }>('/api/auth/setup', {
        method: 'POST',
        body: { passkey, directorName },
      });
      const db = await fetchDosBootstrapClient(res.token);
      return { token: res.token, db };
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  return setupDirectorPasskeyLocal(passkey, directorName);
}

export async function unlockDirectorPasskeyClient(
  passkey: string
): Promise<{ token: string; db: SchoolDatabase }> {
  if (backendOnline) {
    try {
      const res = await apiRequest<{ token: string }>('/api/auth/unlock', {
        method: 'POST',
        body: { passkey },
      });
      const db = await fetchDosBootstrapClient(res.token);
      return { token: res.token, db };
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  return unlockDirectorPasskeyLocal(passkey);
}

export async function changeDirectorPasskeyFromGateClient(
  currentPasskey: string,
  newPasskey: string,
  confirmPasskey: string
): Promise<{ db?: SchoolDatabase }> {
  if (backendOnline) {
    try {
      const auth = await apiRequest<{ token: string }>('/api/auth/unlock', {
        method: 'POST',
        body: { passkey: currentPasskey },
      });
      await apiRequest<{ ok: boolean; token: string }>('/api/auth/change-passkey', {
        method: 'POST',
        token: auth.token,
        body: { currentPasskey, newPasskey, confirmPasskey },
      });
      return {};
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  const { db } = await changeDirectorPasskeyLocal(currentPasskey, newPasskey, confirmPasskey);
  return { db };
}

export async function changeDirectorPasskeyAuthedClient(
  token: string,
  currentPasskey: string,
  newPasskey: string,
  confirmPasskey: string
): Promise<{ token: string; db?: SchoolDatabase }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ ok: boolean; token: string }>('/api/auth/change-passkey', {
      method: 'POST',
      token,
      body: { currentPasskey, newPasskey, confirmPasskey },
    });
    return { token: res.token };
  }
  const { db, token: nextToken } = await changeDirectorPasskeyLocal(
    currentPasskey,
    newPasskey,
    confirmPasskey
  );
  return { token: nextToken, db };
}

export async function logoutDirectorClient(token: string): Promise<void> {
  if (backendOnline && token && !token.startsWith('local-')) {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', token });
    } catch {
      // Ignore logout network issues
    }
  }
}

export async function fetchDosBootstrapClient(token: string): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    const db = await apiRequest<SchoolDatabase>('/api/bootstrap', { token });
    saveLocalDatabase(db);
    return db;
  }
  return loadLocalDatabase();
}

// --- Student Leader Client Operations ---

export async function registerStudentLeaderClient(body: {
  academicLevel?: string;
  aLevelTrack?: string;
  classLevel?: string;
  stream?: string;
  leaderName?: string;
  passkey?: string;
  confirmPasskey?: string;
}): Promise<{
  token: string;
  classAccess: ClassLeaderKeySummary;
  reports: ClassAttendanceReport[];
  registeredClassKeys: PublicClassKeyOption[];
  db?: SchoolDatabase;
}> {
  if (backendOnline) {
    try {
      const res = await apiRequest<{
        token: string;
        classAccess: ClassLeaderKeySummary;
        reports: ClassAttendanceReport[];
        registeredClassKeys: PublicClassKeyOption[];
      }>('/api/student-leader/register', { method: 'POST', body });
      return res;
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  return registerStudentLeaderLocal(body);
}

export async function claimStudentLeaderPasskeyClient(body: {
  classKeyId?: string;
  activationCode?: string;
  newPasskey?: string;
  confirmPasskey?: string;
}): Promise<{
  token: string;
  classAccess: ClassLeaderKeySummary;
  reports: ClassAttendanceReport[];
  db?: SchoolDatabase;
}> {
  if (backendOnline) {
    try {
      return await apiRequest<{
        token: string;
        classAccess: ClassLeaderKeySummary;
        reports: ClassAttendanceReport[];
      }>('/api/student-leader/claim-passkey', { method: 'POST', body });
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  return claimStudentLeaderPasskeyLocal(body);
}

export async function unlockStudentLeaderClient(body: {
  classKeyId: string;
  passkey: string;
}): Promise<{
  token: string;
  classAccess: ClassLeaderKeySummary;
  reports: ClassAttendanceReport[];
}> {
  if (backendOnline) {
    try {
      return await apiRequest<{
        token: string;
        classAccess: ClassLeaderKeySummary;
        reports: ClassAttendanceReport[];
      }>('/api/student-leader/unlock', { method: 'POST', body });
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  return unlockStudentLeaderLocal(body);
}

export async function changeStudentLeaderPasskeyPublicClient(body: {
  classKeyId: string;
  currentPasskey: string;
  newPasskey: string;
  confirmPasskey: string;
}): Promise<{ className: string; db?: SchoolDatabase }> {
  if (backendOnline) {
    try {
      return await apiRequest<{ ok: boolean; className: string }>(
        '/api/student-leader/change-passkey-public',
        { method: 'POST', body }
      );
    } catch (err) {
      if (!(err instanceof NetworkUnavailableError)) throw err;
      backendOnline = false;
    }
  }
  const res = await changeStudentLeaderPasskeyPublicLocal(
    body.classKeyId,
    body.currentPasskey,
    body.newPasskey,
    body.confirmPasskey
  );
  return { className: res.className, db: res.db };
}

export async function changeStudentLeaderPasskeyAuthedClient(
  token: string,
  classKeyId: string,
  currentPasskey: string,
  newPasskey: string,
  confirmPasskey: string
): Promise<{ token: string; db?: SchoolDatabase }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ ok: boolean; token: string }>(
      '/api/student-leader/change-passkey',
      {
        method: 'POST',
        token,
        body: { currentPasskey, newPasskey, confirmPasskey },
      }
    );
    return { token: res.token };
  }
  return changeStudentLeaderPasskeyLocal(classKeyId, currentPasskey, newPasskey, confirmPasskey);
}

export async function logoutStudentLeaderClient(token: string): Promise<void> {
  if (backendOnline && token && !token.startsWith('local-')) {
    try {
      await apiRequest('/api/student-leader/logout', { method: 'POST', token });
    } catch {
      // Ignore logout network errors
    }
  }
}

export async function submitStudentLeaderReportClient(
  token: string,
  classKeyId: string,
  body: {
    totalEnrolled: number;
    studentsPresent: number;
    studentsAbsent: number;
    date: string;
    time?: string;
    academicYear?: number;
    termChoice?: string;
    subject?: string;
    studentLeaderName?: string;
    absentNamesNote?: string;
  }
): Promise<{
  confirmationId: string;
  report: ClassAttendanceReport;
  academicLevel: string;
  aLevelTrack?: string;
  className: string;
  totalEnrolled: number;
  studentsPresent: number;
  studentsAbsent: number;
  date: string;
  time: string;
  studentLeaderName: string;
  reports: ClassAttendanceReport[];
  db?: SchoolDatabase;
}> {
  if (backendOnline && !token.startsWith('local-')) {
    return apiRequest('/api/student-leader/class-attendance-report', {
      method: 'POST',
      token,
      body: { ...body, classKeyId },
    });
  }
  const res = submitStudentLeaderReportLocal(classKeyId, body);
  return res;
}

// --- DOS Protected CRUD Mutations ---

export async function updateSchoolProfileClient(
  token: string,
  currentDb: SchoolDatabase,
  patch: Partial<SchoolProfile>
): Promise<{ db: SchoolDatabase; updated: SchoolProfile }> {
  if (backendOnline && !token.startsWith('local-')) {
    const updated = await apiRequest<SchoolProfile>('/api/school-profile', {
      method: 'PUT',
      token,
      body: patch,
    });
    return { db: { ...currentDb, schoolProfile: updated }, updated };
  }
  return updateSchoolProfileLocal(currentDb, patch);
}

export async function saveTeacherClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<Teacher>,
  editingId?: string
): Promise<{ db: SchoolDatabase; teacher: Teacher }> {
  if (backendOnline && !token.startsWith('local-')) {
    if (editingId) {
      await apiRequest<{ teacher: Teacher }>(`/api/teachers/${editingId}`, {
        method: 'PATCH',
        token,
        body: payload,
      });
    } else {
      await apiRequest<{ teacher: Teacher }>('/api/teachers', {
        method: 'POST',
        token,
        body: payload,
      });
    }
    const db = await fetchDosBootstrapClient(token);
    const saved =
      db.teachers.find((t) => (editingId ? t.id === editingId : t.name === payload.name)) ||
      db.teachers[db.teachers.length - 1];
    return { db, teacher: saved };
  }
  const res = saveTeacherLocal(currentDb, payload, editingId);
  return { db: res.db, teacher: res.teacher };
}

export async function deleteTeacherClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest(`/api/teachers/${id}`, { method: 'DELETE', token });
    return fetchDosBootstrapClient(token);
  }
  return deleteTeacherLocal(currentDb, id);
}

export async function logObservationClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<Observation>
): Promise<{ db: SchoolDatabase; autoGeneratedCount: number }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ autoGenerated: FeedbackDispatch[] }>('/api/observations', {
      method: 'POST',
      token,
      body: payload,
    });
    const db = await fetchDosBootstrapClient(token);
    return { db, autoGeneratedCount: res.autoGenerated?.length || 0 };
  }
  const res = logObservationLocal(currentDb, payload);
  return { db: res.db, autoGeneratedCount: res.autoGenerated.length };
}

export async function addClassroomRecordClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<ClassroomRecord>
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest('/api/classroom-records', {
      method: 'POST',
      token,
      body: payload,
    });
    return fetchDosBootstrapClient(token);
  }
  return addClassroomRecordLocal(currentDb, payload).db;
}

export async function compileWeeklySummaryClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: {
    academicYear: number;
    termChoice: string;
    weekNumber: number;
    startDate: string;
    endDate: string;
    dateRange: string;
    directorRemarks: string;
    status: 'Draft' | 'Published';
  }
): Promise<{ db: SchoolDatabase; summary: WeeklySummary }> {
  if (backendOnline && !token.startsWith('local-')) {
    const summary = await apiRequest<WeeklySummary>('/api/weekly-summaries/compile', {
      method: 'POST',
      token,
      body: payload,
    });
    const db = await fetchDosBootstrapClient(token);
    return { db, summary };
  }
  return compileWeeklySummaryLocal(currentDb, payload);
}

export async function updateWeeklySummaryClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string,
  patch: Partial<WeeklySummary>
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest(`/api/weekly-summaries/${id}`, {
      method: 'PATCH',
      token,
      body: patch,
    });
    return fetchDosBootstrapClient(token);
  }
  return updateWeeklySummaryLocal(currentDb, id, patch);
}

export async function runFeedbackScanClient(
  token: string,
  currentDb: SchoolDatabase
): Promise<{ db: SchoolDatabase; generatedCount: number }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{
      generated: FeedbackDispatch[];
      dispatches: FeedbackDispatch[];
      messages: FacultyMessage[];
    }>('/api/feedback/scan', { method: 'POST', token });
    return {
      db: { ...currentDb, feedbackDispatches: res.dispatches, messages: res.messages },
      generatedCount: res.generated.length,
    };
  }
  return runFeedbackScanLocal(currentDb);
}

export async function updateFeedbackRuleClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string,
  patch: Partial<FeedbackRule>
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    const updated = await apiRequest<FeedbackRule>(`/api/feedback/rules/${id}`, {
      method: 'PATCH',
      token,
      body: patch,
    });
    return {
      ...currentDb,
      feedbackRules: currentDb.feedbackRules.map((r) => (r.id === id ? updated : r)),
    };
  }
  return updateFeedbackRuleLocal(currentDb, id, patch);
}

export async function sendFeedbackDispatchClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string,
  message?: string
): Promise<{ db: SchoolDatabase; teacherName: string }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ dispatch: FeedbackDispatch; message: FacultyMessage }>(
      `/api/feedback/dispatches/${id}/send`,
      { method: 'POST', token, body: { message } }
    );
    return {
      db: {
        ...currentDb,
        feedbackDispatches: currentDb.feedbackDispatches.map((f) =>
          f.id === id ? res.dispatch : f
        ),
        messages: [...currentDb.messages, res.message],
      },
      teacherName: res.dispatch.teacherName,
    };
  }
  return sendFeedbackDispatchLocal(currentDb, id, message);
}

export async function acknowledgeFeedbackDispatchClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    const updated = await apiRequest<FeedbackDispatch>(
      `/api/feedback/dispatches/${id}/acknowledge`,
      { method: 'PATCH', token }
    );
    return {
      ...currentDb,
      feedbackDispatches: currentDb.feedbackDispatches.map((f) => (f.id === id ? updated : f)),
    };
  }
  return acknowledgeFeedbackDispatchLocal(currentDb, id);
}

export async function sendMessageClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: {
    threadId: string;
    body: string;
    contextLabel?: string;
    senderRole?: 'dos' | 'teacher';
    senderName?: string;
  }
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    const msg = await apiRequest<FacultyMessage>('/api/messages', {
      method: 'POST',
      token,
      body: payload,
    });
    return { ...currentDb, messages: [...currentDb.messages, msg] };
  }
  return sendMessageLocal(currentDb, payload);
}

export async function markThreadReadClient(
  token: string,
  currentDb: SchoolDatabase,
  threadId: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest(`/api/messages/thread/${threadId}/read`, { method: 'POST', token });
    return {
      ...currentDb,
      messages: currentDb.messages.map((m) =>
        m.threadId === threadId ? { ...m, read: true } : m
      ),
    };
  }
  return markThreadReadLocal(currentDb, threadId);
}

export async function saveCustomReportClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<CustomReport>
): Promise<{ db: SchoolDatabase; report: CustomReport }> {
  if (backendOnline && !token.startsWith('local-')) {
    const report = await apiRequest<CustomReport>('/api/reports', {
      method: 'POST',
      token,
      body: payload,
    });
    return {
      db: { ...currentDb, customReports: [report, ...currentDb.customReports] },
      report,
    };
  }
  return saveCustomReportLocal(currentDb, payload);
}

export async function saveClassEnrollmentClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<ClassEnrollment>
): Promise<{ db: SchoolDatabase; saved: ClassEnrollment }> {
  if (backendOnline && !token.startsWith('local-')) {
    const saved = await apiRequest<ClassEnrollment>('/api/class-enrollments', {
      method: 'PUT',
      token,
      body: payload,
    });
    const db = await fetchDosBootstrapClient(token);
    return { db, saved };
  }
  return saveClassEnrollmentLocal(currentDb, payload);
}

export async function addStudentClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<StudentRecord>
): Promise<{ db: SchoolDatabase; student: StudentRecord }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ student: StudentRecord }>('/api/students', {
      method: 'POST',
      token,
      body: payload,
    });
    const db = await fetchDosBootstrapClient(token);
    return { db, student: res.student };
  }
  return addStudentLocal(currentDb, payload);
}

export async function deleteStudentClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest(`/api/students/${id}`, { method: 'DELETE', token });
    return fetchDosBootstrapClient(token);
  }
  return deleteStudentLocal(currentDb, id);
}

export async function markAttendanceClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: {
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
  }
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest('/api/attendance', { method: 'POST', token, body: payload });
    return fetchDosBootstrapClient(token);
  }
  return markAttendanceLocal(currentDb, payload);
}

export async function deleteAttendanceClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest(`/api/attendance/${id}`, { method: 'DELETE', token });
    return fetchDosBootstrapClient(token);
  }
  return deleteAttendanceLocal(currentDb, id);
}

export async function addClassReportClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: Partial<ClassAttendanceReport>
): Promise<{ db: SchoolDatabase; report: ClassAttendanceReport }> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ report: ClassAttendanceReport }>(
      '/api/class-attendance-reports',
      { method: 'POST', token, body: payload }
    );
    const db = await fetchDosBootstrapClient(token);
    return { db, report: res.report };
  }
  return addClassReportLocal(currentDb, payload);
}

export async function importStudentLeaderSubmissionsClient(
  token: string,
  currentDb: SchoolDatabase,
  reports: Partial<ClassAttendanceReport>[]
): Promise<{
  db: SchoolDatabase;
  importedCount: number;
  skippedCount: number;
  updatedClasses: string[];
}> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{
      importedCount: number;
      skippedCount: number;
      updatedClasses: string[];
      classAttendanceReports: ClassAttendanceReport[];
      classEnrollments: ClassEnrollment[];
    }>('/api/class-attendance-reports/import', {
      method: 'POST',
      token,
      body: { reports },
    });
    return {
      db: {
        ...currentDb,
        classAttendanceReports: res.classAttendanceReports,
        classEnrollments: res.classEnrollments,
      },
      importedCount: res.importedCount,
      skippedCount: res.skippedCount,
      updatedClasses: res.updatedClasses,
    };
  }
  return importStudentLeaderSubmissionsLocal(currentDb, reports);
}

export async function deleteClassReportClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    await apiRequest(`/api/class-attendance-reports/${id}`, { method: 'DELETE', token });
    return fetchDosBootstrapClient(token);
  }
  return deleteClassReportLocal(currentDb, id);
}

export async function createClassLeaderKeyClient(
  token: string,
  currentDb: SchoolDatabase,
  payload: {
    academicLevel: 'O-Level' | 'A-Level';
    aLevelTrack?: 'Arts' | 'Sciences';
    classLevel: string;
    stream: string;
    leaderName: string;
  }
): Promise<{
  db: SchoolDatabase;
  keySummary: ClassLeaderKeySummary;
  oneTimeActivationCode: string;
}> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{
      keySummary: ClassLeaderKeySummary;
      classLeaderKeySummaries: ClassLeaderKeySummary[];
      oneTimeActivationCode: string;
    }>('/api/class-leader-keys', { method: 'POST', token, body: payload });
    return {
      db: { ...currentDb, classLeaderKeySummaries: res.classLeaderKeySummaries },
      keySummary: res.keySummary,
      oneTimeActivationCode: res.oneTimeActivationCode,
    };
  }
  return createClassLeaderKeyLocal(currentDb, payload);
}

export async function updateClassLeaderKeyClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string,
  patch: { leaderName?: string; active?: boolean; resetPasskey?: boolean }
): Promise<{
  db: SchoolDatabase;
  keySummary: ClassLeaderKeySummary;
  oneTimeActivationCode?: string;
}> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{
      keySummary: ClassLeaderKeySummary;
      classLeaderKeySummaries: ClassLeaderKeySummary[];
      oneTimeActivationCode?: string;
    }>(`/api/class-leader-keys/${id}`, { method: 'PATCH', token, body: patch });
    return {
      db: { ...currentDb, classLeaderKeySummaries: res.classLeaderKeySummaries },
      keySummary: res.keySummary,
      oneTimeActivationCode: res.oneTimeActivationCode,
    };
  }
  return updateClassLeaderKeyLocal(currentDb, id, patch);
}

export async function deleteClassLeaderKeyClient(
  token: string,
  currentDb: SchoolDatabase,
  id: string
): Promise<SchoolDatabase> {
  if (backendOnline && !token.startsWith('local-')) {
    const res = await apiRequest<{ classLeaderKeySummaries: ClassLeaderKeySummary[] }>(
      `/api/class-leader-keys/${id}`,
      { method: 'DELETE', token }
    );
    return { ...currentDb, classLeaderKeySummaries: res.classLeaderKeySummaries };
  }
  return deleteClassLeaderKeyLocal(currentDb, id);
}
