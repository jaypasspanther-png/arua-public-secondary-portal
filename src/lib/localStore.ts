import { createDemoDatabase } from '../data/demoSchoolData.ts';
import type {
  AttendanceStatus,
  ClassAttendanceReport,
  ClassEnrollment,
  ClassLeaderAccess,
  ClassLeaderKeySummary,
  ClassroomRecord,
  CustomReport,
  FacultyMessage,
  FeedbackDispatch,
  FeedbackRule,
  Observation,
  PasskeyRecord,
  PublicClassKeyOption,
  PublicSchoolInfo,
  SchoolDatabase,
  SchoolProfile,
  StudentAttendanceEntry,
  StudentLeaderTransferPacket,
  StudentRecord,
  Teacher,
  WeeklyClassAttendanceSnapshot,
  WeeklyDailyBreakdown,
  WeeklySummary,
  WeeklyTeacherSnapshot,
} from '../types.ts';

const STORAGE_KEY = 'arua_public_portal_db_v2';

function randomHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function digestSha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const encoded = new TextEncoder().encode(input);
    const buffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback for restricted non-secure contexts
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashSecret(secret: string): Promise<PasskeyRecord> {
  const salt = randomHex(16);
  const hash = await digestSha256Hex(`${salt}:${secret}`);
  return {
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
}

async function verifySecret(secret: string, record?: PasskeyRecord): Promise<boolean> {
  if (!record || !record.salt || !record.hash) return false;
  const derived = await digestSha256Hex(`${record.salt}:${secret}`);
  return constantTimeEquals(derived, record.hash);
}

function normalizeActivationCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, '');
}

function generateActivationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function toClassLeaderSummary(rec: ClassLeaderAccess): ClassLeaderKeySummary {
  return {
    id: rec.id,
    academicLevel: rec.academicLevel,
    aLevelTrack: rec.aLevelTrack,
    classLevel: rec.classLevel,
    stream: rec.stream,
    className: rec.className,
    leaderName: rec.leaderName,
    passkeyClaimed: Boolean(rec.passkeyClaimed && rec.passkeyRecord),
    active: rec.active,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

export function toPublicClassKeyOption(rec: ClassLeaderAccess): PublicClassKeyOption {
  return {
    id: rec.id,
    academicLevel: rec.academicLevel,
    aLevelTrack: rec.aLevelTrack,
    classLevel: rec.classLevel,
    stream: rec.stream,
    className: rec.className,
    passkeyClaimed: Boolean(rec.passkeyClaimed && rec.passkeyRecord),
    active: rec.active,
  };
}

function syncSummaries(db: SchoolDatabase): SchoolDatabase {
  const keys = Array.isArray(db.classLeaderKeys) ? db.classLeaderKeys : [];
  db.classLeaderKeys = keys;
  db.classLeaderKeySummaries = keys.map(toClassLeaderSummary);
  return db;
}

export function loadLocalDatabase(): SchoolDatabase {
  const demo = createDemoDatabase();
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      saveLocalDatabase(demo);
      return demo;
    }
    const parsed = JSON.parse(raw) as Partial<SchoolDatabase>;
    const merged: SchoolDatabase = {
      ...demo,
      ...parsed,
      schoolProfile: {
        ...demo.schoolProfile,
        ...(parsed.schoolProfile || {}),
        academicYear: Number(parsed.schoolProfile?.academicYear) || demo.schoolProfile.academicYear,
        termChoice: parsed.schoolProfile?.termChoice || demo.schoolProfile.termChoice,
        termStartDate: parsed.schoolProfile?.termStartDate || demo.schoolProfile.termStartDate,
        termEndDate: parsed.schoolProfile?.termEndDate || demo.schoolProfile.termEndDate,
        activeDate: parsed.schoolProfile?.activeDate || demo.schoolProfile.activeDate,
        activeTime: parsed.schoolProfile?.activeTime || demo.schoolProfile.activeTime || '08:00',
      },
      teachers: Array.isArray(parsed.teachers) ? parsed.teachers : demo.teachers,
      observations: Array.isArray(parsed.observations) ? parsed.observations : demo.observations,
      classroomRecords: Array.isArray(parsed.classroomRecords) ? parsed.classroomRecords : demo.classroomRecords,
      weeklySummaries: Array.isArray(parsed.weeklySummaries) ? parsed.weeklySummaries : demo.weeklySummaries,
      feedbackRules: Array.isArray(parsed.feedbackRules) && parsed.feedbackRules.length > 0
        ? parsed.feedbackRules
        : demo.feedbackRules,
      feedbackDispatches: Array.isArray(parsed.feedbackDispatches) ? parsed.feedbackDispatches : demo.feedbackDispatches,
      messages: Array.isArray(parsed.messages) ? parsed.messages : demo.messages,
      customReports: Array.isArray(parsed.customReports) ? parsed.customReports : demo.customReports,
      classEnrollments: Array.isArray(parsed.classEnrollments) ? parsed.classEnrollments : demo.classEnrollments,
      students: Array.isArray(parsed.students) ? parsed.students : [],
      attendanceEntries: Array.isArray(parsed.attendanceEntries) ? parsed.attendanceEntries : [],
      classAttendanceReports: Array.isArray(parsed.classAttendanceReports)
        ? parsed.classAttendanceReports
        : demo.classAttendanceReports,
      classLeaderKeys: Array.isArray(parsed.classLeaderKeys)
        ? parsed.classLeaderKeys.map((k) => ({
            ...k,
            passkeyClaimed: typeof k.passkeyClaimed === 'boolean' ? k.passkeyClaimed : Boolean(k.passkeyRecord),
          }))
        : [],
    };
    merged.schoolProfile.teachingStaffCount = merged.teachers.length;
    return syncSummaries(merged);
  } catch {
    return syncSummaries(demo);
  }
}

export function saveLocalDatabase(db: SchoolDatabase): SchoolDatabase {
  const synced = syncSummaries(db);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(synced));
  } catch {
    // Ignore storage quota errors in private/restricted browsers
  }
  return synced;
}

export function resetToDemoDatabase(): SchoolDatabase {
  const demo = syncSummaries(createDemoDatabase());
  saveLocalDatabase(demo);
  return demo;
}

export function getPublicSchoolInfo(db: SchoolDatabase): PublicSchoolInfo {
  const activeKeys = (db.classLeaderKeys || []).filter((k) => k.active);
  return {
    schoolProfile: db.schoolProfile,
    passkeyConfigured: Boolean(db.passkeyRecord),
    envOverrideActive: false,
    classNames: db.classEnrollments.map((c) => c.className),
    registeredClassKeys: activeKeys.map(toPublicClassKeyOption),
  };
}

export function updateSessionContextLocal(patch: {
  academicYear?: number;
  termChoice?: string;
  activeDate?: string;
  activeTime?: string;
}): { db: SchoolDatabase; schoolProfile: SchoolProfile } {
  const db = loadLocalDatabase();
  const nextYear = Math.max(
    2020,
    Math.min(2040, Math.round(Number(patch.academicYear) || db.schoolProfile.academicYear))
  );
  const nextTerm =
    typeof patch.termChoice === 'string' && patch.termChoice.trim()
      ? patch.termChoice.trim().slice(0, 40)
      : db.schoolProfile.termChoice;
  const nextDate =
    typeof patch.activeDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(patch.activeDate.trim())
      ? patch.activeDate.trim()
      : db.schoolProfile.activeDate;
  const nextTime =
    typeof patch.activeTime === 'string' && /^\d{2}:\d{2}$/.test(patch.activeTime.trim())
      ? patch.activeTime.trim()
      : db.schoolProfile.activeTime || '08:00';

  const updatedProfile: SchoolProfile = {
    ...db.schoolProfile,
    academicYear: nextYear,
    termChoice: nextTerm,
    activeDate: nextDate,
    activeTime: nextTime,
    currentTerm: `${nextTerm} · ${nextYear}`,
  };
  const nextDb = saveLocalDatabase({ ...db, schoolProfile: updatedProfile });
  return { db: nextDb, schoolProfile: updatedProfile };
}

function normalizeClassSpec(input: {
  academicLevel?: string;
  aLevelTrack?: string;
  classLevel?: string;
  stream?: string;
}): {
  error?: string;
  academicLevel?: 'O-Level' | 'A-Level';
  aLevelTrack?: 'Arts' | 'Sciences';
  classLevel?: string;
  stream?: string;
  className?: string;
} {
  const classLevel = typeof input.classLevel === 'string' ? input.classLevel.trim().slice(0, 30) : '';
  if (!classLevel) {
    return { error: 'Class selection is required.' };
  }
  const isALevel = input.academicLevel === 'A-Level' || /^s\.?\s*[56]\b/i.test(classLevel);
  const academicLevel: 'O-Level' | 'A-Level' = isALevel ? 'A-Level' : 'O-Level';
  const rawTrack = typeof input.aLevelTrack === 'string' ? input.aLevelTrack.trim() : '';
  const aLevelTrack: 'Arts' | 'Sciences' | undefined = isALevel
    ? rawTrack === 'Arts'
      ? 'Arts'
      : rawTrack === 'Sciences'
        ? 'Sciences'
        : undefined
    : undefined;

  if (isALevel && !aLevelTrack) {
    return { error: 'Please select Arts or Sciences for A-Level (S.5 / S.6).' };
  }
  const rawStream = typeof input.stream === 'string' ? input.stream.trim().slice(0, 40) : '';
  if (!isALevel && !rawStream) {
    return { error: 'Please enter the class section manually (e.g., A or B).' };
  }
  const stream = isALevel
    ? rawStream && rawStream.toLowerCase() !== aLevelTrack!.toLowerCase()
      ? `${aLevelTrack} · ${rawStream}`
      : aLevelTrack!
    : rawStream;
  return {
    academicLevel,
    aLevelTrack,
    classLevel,
    stream,
    className: `${classLevel} ${stream}`,
  };
}

function getClassScopedReports(db: SchoolDatabase, className: string): ClassAttendanceReport[] {
  const target = className.toLowerCase();
  return (db.classAttendanceReports || []).filter((r) => r.className.toLowerCase() === target);
}

function formatRuleMessage(template: string, teacher: Teacher, currentWeek: number): string {
  const gap = Math.max(0, teacher.syllabusTargetPct - teacher.syllabusActualPct);
  const completion =
    teacher.lessonsScheduled > 0
      ? Math.round((teacher.lessonsTaught / teacher.lessonsScheduled) * 100)
      : 100;
  return template
    .replaceAll('{actual}', String(teacher.syllabusActualPct))
    .replaceAll('{target}', String(teacher.syllabusTargetPct))
    .replaceAll('{gap}', String(gap))
    .replaceAll('{week}', String(currentWeek))
    .replaceAll('{obsScore}', String(teacher.observationAvg))
    .replaceAll('{passRate}', String(teacher.studentPassRate))
    .replaceAll('{taught}', String(teacher.lessonsTaught))
    .replaceAll('{scheduled}', String(teacher.lessonsScheduled))
    .replaceAll('{completion}', String(completion));
}

function evaluateAutomatedFeedbackForTeacher(
  db: SchoolDatabase,
  teacher: Teacher
): FeedbackDispatch[] {
  const created: FeedbackDispatch[] = [];
  const completion =
    teacher.lessonsScheduled > 0
      ? Math.round((teacher.lessonsTaught / teacher.lessonsScheduled) * 100)
      : 100;
  const gap = teacher.syllabusTargetPct - teacher.syllabusActualPct;

  for (const rule of db.feedbackRules) {
    if (!rule.active) continue;

    let triggered = false;
    let triggerReason = '';

    if (rule.metric === 'syllabusGap' && gap >= rule.threshold) {
      triggered = true;
      triggerReason = `Syllabus at ${teacher.syllabusActualPct}% vs ${teacher.syllabusTargetPct}% target (-${gap}% gap)`;
    } else if (rule.metric === 'observationAvg' && teacher.observationAvg < rule.threshold) {
      triggered = true;
      triggerReason = `Observation average ${teacher.observationAvg}% (threshold < ${rule.threshold}%)`;
    } else if (rule.metric === 'studentPassRate' && teacher.studentPassRate < rule.threshold) {
      triggered = true;
      triggerReason = `Student pass rate at ${teacher.studentPassRate}% (threshold < ${rule.threshold}%)`;
    } else if (rule.metric === 'lessonCompletion' && completion < rule.threshold) {
      triggered = true;
      triggerReason = `Lesson delivery at ${completion}% (${teacher.lessonsTaught}/${teacher.lessonsScheduled} lessons)`;
    }

    if (!triggered) continue;

    const alreadyPendingOrRecent = db.feedbackDispatches.some(
      (f) => f.teacherId === teacher.id && f.ruleId === rule.id && f.status !== 'Acknowledged'
    );
    if (alreadyPendingOrRecent) continue;

    const now = new Date().toISOString();
    const message = formatRuleMessage(rule.templateMessage, teacher, db.schoolProfile.currentWeek);
    const dispatch: FeedbackDispatch = {
      id: `fb-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      teacherId: teacher.id,
      teacherName: teacher.name,
      department: teacher.department,
      ruleId: rule.id,
      ruleName: rule.name,
      triggerReason,
      message,
      status: rule.autoSend ? 'Sent' : 'Queued',
      createdAt: now,
      sentAt: rule.autoSend ? now : undefined,
    };

    db.feedbackDispatches.unshift(dispatch);
    created.push(dispatch);

    if (rule.autoSend) {
      db.messages.push({
        id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        threadId: teacher.id,
        senderRole: 'dos',
        senderName: `${db.schoolProfile.directorName} (DOS)`,
        body: message,
        timestamp: now,
        contextLabel: `Automated Feedback · ${rule.name}`,
        read: true,
      });
    }
  }

  return created;
}

// --- Director Passkey Local Auth ---

export async function setupDirectorPasskeyLocal(
  passkey: string,
  directorName?: string
): Promise<{ db: SchoolDatabase; token: string }> {
  const db = loadLocalDatabase();
  if (db.passkeyRecord) {
    throw new Error('Director passkey is already configured. Please unlock using your passkey.');
  }
  const clean = passkey.trim();
  if (clean.length < 4) {
    throw new Error('Passkey must be at least 4 characters long.');
  }
  db.passkeyRecord = await hashSecret(clean);
  if (directorName?.trim()) {
    db.schoolProfile.directorName = directorName.trim();
  }
  saveLocalDatabase(db);
  return { db, token: `local-dos-${randomHex(12)}` };
}

export async function unlockDirectorPasskeyLocal(
  passkey: string
): Promise<{ db: SchoolDatabase; token: string }> {
  const db = loadLocalDatabase();
  const clean = passkey.trim();
  if (!clean) {
    throw new Error('Please enter the Director of Studies passkey.');
  }
  const ok = await verifySecret(clean, db.passkeyRecord);
  if (!ok) {
    throw new Error('Invalid Director passkey. Please verify and try again.');
  }
  return { db, token: `local-dos-${randomHex(12)}` };
}

export async function changeDirectorPasskeyLocal(
  currentPasskey: string,
  newPasskey: string,
  confirmPasskey: string
): Promise<{ db: SchoolDatabase; token: string }> {
  const db = loadLocalDatabase();
  const cleanCurrent = currentPasskey.trim();
  const cleanNew = newPasskey.trim();
  const cleanConfirm = confirmPasskey.trim();

  if (db.passkeyRecord) {
    const valid = await verifySecret(cleanCurrent, db.passkeyRecord);
    if (!valid) {
      throw new Error('Current passkey is incorrect.');
    }
  }
  if (cleanNew.length < 4) {
    throw new Error('New passkey must be at least 4 characters long.');
  }
  if (cleanNew !== cleanConfirm) {
    throw new Error('New passkey confirmation does not match.');
  }
  if (db.passkeyRecord && cleanNew === cleanCurrent) {
    throw new Error('New passkey must be different from your current passkey.');
  }

  db.passkeyRecord = await hashSecret(cleanNew);
  saveLocalDatabase(db);
  return { db, token: `local-dos-${randomHex(12)}` };
}

// --- Student Leader Per-Class Local Auth & Reports ---

export async function registerStudentLeaderLocal(body: {
  academicLevel?: string;
  aLevelTrack?: string;
  classLevel?: string;
  stream?: string;
  leaderName?: string;
  passkey?: string;
  confirmPasskey?: string;
}): Promise<{
  db: SchoolDatabase;
  token: string;
  classAccess: ClassLeaderKeySummary;
  reports: ClassAttendanceReport[];
  registeredClassKeys: PublicClassKeyOption[];
}> {
  const db = loadLocalDatabase();
  const spec = normalizeClassSpec(body);
  if (spec.error || !spec.academicLevel || !spec.classLevel || !spec.stream || !spec.className) {
    throw new Error(spec.error || 'Valid class and section are required.');
  }
  const leaderName = typeof body.leaderName === 'string' ? body.leaderName.trim().slice(0, 100) : '';
  if (!leaderName) {
    throw new Error('Please enter your student leader name.');
  }
  const cleanPasskey = typeof body.passkey === 'string' ? body.passkey.trim() : '';
  if (cleanPasskey.length < 4) {
    throw new Error('Your class passkey must be at least 4 characters long.');
  }
  if (typeof body.confirmPasskey === 'string' && body.confirmPasskey.trim() !== cleanPasskey) {
    throw new Error('Passkey confirmation does not match.');
  }

  const keys = db.classLeaderKeys || [];
  const existing = keys.find((k) => k.className.toLowerCase() === spec.className!.toLowerCase());
  if (existing) {
    throw new Error(
      `A private passkey is already set for ${existing.className}. Switch to "Sign In" to unlock it.`
    );
  }

  const now = new Date().toISOString();
  const record: ClassLeaderAccess = {
    id: `clk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    academicLevel: spec.academicLevel,
    aLevelTrack: spec.aLevelTrack,
    classLevel: spec.classLevel,
    stream: spec.stream,
    className: spec.className,
    leaderName,
    passkeyRecord: await hashSecret(cleanPasskey),
    passkeyClaimed: true,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  db.classLeaderKeys = [record, ...keys];
  saveLocalDatabase(db);

  return {
    db,
    token: `local-ldr-${record.id}-${randomHex(8)}`,
    classAccess: toClassLeaderSummary(record),
    reports: getClassScopedReports(db, record.className),
    registeredClassKeys: db.classLeaderKeys.filter((k) => k.active).map(toPublicClassKeyOption),
  };
}

export async function claimStudentLeaderPasskeyLocal(body: {
  classKeyId?: string;
  activationCode?: string;
  newPasskey?: string;
  confirmPasskey?: string;
}): Promise<{
  db: SchoolDatabase;
  token: string;
  classAccess: ClassLeaderKeySummary;
  reports: ClassAttendanceReport[];
}> {
  const db = loadLocalDatabase();
  const keys = db.classLeaderKeys || [];
  const targetKey = keys.find((k) => k.id === body.classKeyId);
  if (!targetKey) {
    throw new Error('Selected class slot was not found.');
  }
  if (!targetKey.active) {
    throw new Error(`Access for ${targetKey.className} is currently paused by the Director of Studies.`);
  }
  if (targetKey.passkeyClaimed && targetKey.passkeyRecord) {
    throw new Error(
      `A private passkey has already been set for ${targetKey.className}. Sign in with your passkey.`
    );
  }
  const normalizedCode = typeof body.activationCode === 'string' ? normalizeActivationCode(body.activationCode) : '';
  const validCode = await verifySecret(normalizedCode, targetKey.activationCodeRecord);
  if (!normalizedCode || !validCode) {
    throw new Error(`Invalid Class Activation Code for ${targetKey.className}.`);
  }
  const cleanNew = typeof body.newPasskey === 'string' ? body.newPasskey.trim() : '';
  if (cleanNew.length < 4) {
    throw new Error('Your private passkey must be at least 4 characters long.');
  }
  if (typeof body.confirmPasskey === 'string' && body.confirmPasskey.trim() !== cleanNew) {
    throw new Error('Passkey confirmation does not match.');
  }

  targetKey.passkeyRecord = await hashSecret(cleanNew);
  targetKey.passkeyClaimed = true;
  targetKey.activationCodeRecord = undefined;
  targetKey.updatedAt = targetKey.passkeyRecord.updatedAt;
  saveLocalDatabase(db);

  return {
    db,
    token: `local-ldr-${targetKey.id}-${randomHex(8)}`,
    classAccess: toClassLeaderSummary(targetKey),
    reports: getClassScopedReports(db, targetKey.className),
  };
}

export async function unlockStudentLeaderLocal(body: {
  classKeyId: string;
  passkey: string;
}): Promise<{
  db: SchoolDatabase;
  token: string;
  classAccess: ClassLeaderKeySummary;
  reports: ClassAttendanceReport[];
}> {
  const db = loadLocalDatabase();
  const targetKey = (db.classLeaderKeys || []).find((k) => k.id === body.classKeyId);
  if (!targetKey) {
    throw new Error('Selected class profile was not found.');
  }
  if (!targetKey.active) {
    throw new Error(`Access for ${targetKey.className} is currently paused by the Director of Studies.`);
  }
  if (!targetKey.passkeyClaimed || !targetKey.passkeyRecord) {
    throw new Error(
      `${targetKey.className} requires first-time setup. Use your Class Activation Code to set your own private passkey.`
    );
  }
  const ok = await verifySecret(body.passkey.trim(), targetKey.passkeyRecord);
  if (!ok) {
    throw new Error(`Invalid passkey for ${targetKey.className}.`);
  }
  return {
    db,
    token: `local-ldr-${targetKey.id}-${randomHex(8)}`,
    classAccess: toClassLeaderSummary(targetKey),
    reports: getClassScopedReports(db, targetKey.className),
  };
}

export async function changeStudentLeaderPasskeyLocal(
  classKeyId: string,
  currentPasskey: string,
  newPasskey: string,
  confirmPasskey: string
): Promise<{ db: SchoolDatabase; token: string }> {
  const db = loadLocalDatabase();
  const targetKey = (db.classLeaderKeys || []).find((k) => k.id === classKeyId);
  if (!targetKey || !targetKey.passkeyRecord) {
    throw new Error('Class passkey session not found.');
  }
  const ok = await verifySecret(currentPasskey.trim(), targetKey.passkeyRecord);
  if (!ok) {
    throw new Error('Current class passkey is incorrect.');
  }
  const cleanNew = newPasskey.trim();
  if (cleanNew.length < 4) {
    throw new Error('New class passkey must be at least 4 characters long.');
  }
  if (confirmPasskey.trim() !== cleanNew) {
    throw new Error('New passkey confirmation does not match.');
  }
  if (cleanNew === currentPasskey.trim()) {
    throw new Error('New passkey must be different from your current passkey.');
  }

  targetKey.passkeyRecord = await hashSecret(cleanNew);
  targetKey.passkeyClaimed = true;
  targetKey.activationCodeRecord = undefined;
  targetKey.updatedAt = targetKey.passkeyRecord.updatedAt;
  saveLocalDatabase(db);

  return {
    db,
    token: `local-ldr-${targetKey.id}-${randomHex(8)}`,
  };
}

export async function changeStudentLeaderPasskeyPublicLocal(
  classKeyId: string,
  currentPasskey: string,
  newPasskey: string,
  confirmPasskey: string
): Promise<{ db: SchoolDatabase; className: string }> {
  const db = loadLocalDatabase();
  const targetKey = (db.classLeaderKeys || []).find((k) => k.id === classKeyId);
  if (!targetKey || !targetKey.passkeyRecord) {
    throw new Error('Selected class passkey profile was not found.');
  }
  const cleanCurrent = currentPasskey.trim();
  const ok = await verifySecret(cleanCurrent, targetKey.passkeyRecord);
  if (!cleanCurrent || !ok) {
    throw new Error(`Current passkey for ${targetKey.className} is incorrect.`);
  }
  const cleanNew = newPasskey.trim();
  if (cleanNew.length < 4) {
    throw new Error('New class passkey must be at least 4 characters long.');
  }
  if (confirmPasskey.trim() !== cleanNew) {
    throw new Error('New passkey confirmation does not match.');
  }
  if (cleanNew === cleanCurrent) {
    throw new Error('New passkey must be different from your current passkey.');
  }

  targetKey.passkeyRecord = await hashSecret(cleanNew);
  targetKey.passkeyClaimed = true;
  targetKey.activationCodeRecord = undefined;
  targetKey.updatedAt = targetKey.passkeyRecord.updatedAt;
  saveLocalDatabase(db);
  return { db, className: targetKey.className };
}

export function submitStudentLeaderReportLocal(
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
): {
  db: SchoolDatabase;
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
} {
  const db = loadLocalDatabase();
  const keyRecord = (db.classLeaderKeys || []).find((k) => k.id === classKeyId);
  if (!keyRecord || !keyRecord.active) {
    throw new Error('Valid class student leader passkey session required.');
  }

  const totalEnrolled = Math.round(Number(body.totalEnrolled));
  const studentsPresent = Math.round(Number(body.studentsPresent));
  const studentsAbsent = Math.round(Number(body.studentsAbsent));

  if (
    !Number.isFinite(totalEnrolled) ||
    !Number.isFinite(studentsPresent) ||
    !Number.isFinite(studentsAbsent) ||
    totalEnrolled < 1 ||
    totalEnrolled > 2000 ||
    studentsPresent < 0 ||
    studentsAbsent < 0
  ) {
    throw new Error('Please enter valid enrollment, present, and absent student counts.');
  }
  if (studentsPresent + studentsAbsent > totalEnrolled) {
    throw new Error(
      `Present (${studentsPresent}) + Absent (${studentsAbsent}) cannot exceed total enrollment (${totalEnrolled}).`
    );
  }

  const studentLeaderName = body.studentLeaderName?.trim().slice(0, 100) || keyRecord.leaderName;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
    ? body.date.trim()
    : db.schoolProfile.activeDate || new Date().toISOString().slice(0, 10);
  const time =
    typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time.trim())
      ? body.time.trim()
      : db.schoolProfile.activeTime || new Date().toTimeString().slice(0, 5);
  const subject = body.subject?.trim().slice(0, 80) || 'Daily Class Roll';
  const absentNamesNote = body.absentNamesNote?.trim().slice(0, 300) || '';
  const year = Number(body.academicYear) || db.schoolProfile.academicYear;
  const term = body.termChoice?.trim().slice(0, 40) || db.schoolProfile.termChoice;

  let classEnrollment = db.classEnrollments.find(
    (c) => c.className.toLowerCase() === keyRecord.className.toLowerCase()
  );
  if (classEnrollment) {
    classEnrollment.totalEnrolled = totalEnrolled;
    classEnrollment.academicYear = year;
    classEnrollment.termChoice = term;
  } else {
    classEnrollment = {
      id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      className: keyRecord.className,
      academicYear: year,
      termChoice: term,
      totalEnrolled,
    };
    db.classEnrollments.push(classEnrollment);
  }

  const now = new Date().toISOString();
  let report = db.classAttendanceReports.find(
    (r) =>
      r.className.toLowerCase() === keyRecord.className.toLowerCase() &&
      r.date === date &&
      (r.subject || 'Daily Class Roll').toLowerCase() === subject.toLowerCase()
  );

  if (report) {
    report.academicLevel = keyRecord.academicLevel;
    report.aLevelTrack = keyRecord.aLevelTrack;
    report.classLevel = keyRecord.classLevel;
    report.stream = keyRecord.stream;
    report.totalEnrolled = totalEnrolled;
    report.studentsPresent = studentsPresent;
    report.studentsAbsent = studentsAbsent;
    report.time = time;
    report.academicYear = year;
    report.termChoice = term;
    report.studentLeaderName = studentLeaderName;
    report.absentNamesNote = absentNamesNote || undefined;
    report.submittedBy = 'student_leader';
    report.submittedAt = now;
  } else {
    report = {
      id: `car-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      academicLevel: keyRecord.academicLevel,
      aLevelTrack: keyRecord.aLevelTrack,
      classLevel: keyRecord.classLevel,
      stream: keyRecord.stream,
      className: keyRecord.className,
      totalEnrolled,
      studentsPresent,
      studentsAbsent,
      date,
      time,
      academicYear: year,
      termChoice: term,
      subject,
      studentLeaderName,
      absentNamesNote: absentNamesNote || undefined,
      submittedBy: 'student_leader',
      submittedAt: now,
    };
    db.classAttendanceReports.unshift(report);
  }

  saveLocalDatabase(db);
  return {
    db,
    confirmationId: report.id,
    report,
    academicLevel: report.academicLevel || keyRecord.academicLevel,
    aLevelTrack: report.aLevelTrack,
    className: report.className,
    totalEnrolled: report.totalEnrolled,
    studentsPresent: report.studentsPresent,
    studentsAbsent: report.studentsAbsent,
    date: report.date,
    time: report.time || time,
    studentLeaderName: report.studentLeaderName,
    reports: getClassScopedReports(db, keyRecord.className),
  };
}

export function buildStudentLeaderTransferPacket(
  schoolProfile: SchoolProfile,
  classAccess: ClassLeaderKeySummary,
  reports: ClassAttendanceReport[]
): StudentLeaderTransferPacket {
  const latestEnrolled = reports[0]?.totalEnrolled ?? 0;
  return {
    format: 'arua-public-portal-submission-v1',
    exportedAt: new Date().toISOString(),
    schoolName: schoolProfile.name,
    academicYear: schoolProfile.academicYear,
    termChoice: schoolProfile.termChoice,
    classLeader: {
      academicLevel: classAccess.academicLevel,
      aLevelTrack: classAccess.aLevelTrack,
      classLevel: classAccess.classLevel,
      stream: classAccess.stream,
      className: classAccess.className,
      leaderName: classAccess.leaderName,
    },
    enrollment: {
      className: classAccess.className,
      totalEnrolled: latestEnrolled,
      academicYear: schoolProfile.academicYear,
      termChoice: schoolProfile.termChoice,
    },
    reports,
  };
}

export function encodeTransferPacketCode(packet: StudentLeaderTransferPacket): string {
  const json = JSON.stringify(packet);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `APSS1:${btoa(bin)}`;
}

export function parseStudentLeaderTransferInput(rawText: string): Partial<ClassAttendanceReport>[] {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Submission file or transfer code is empty.');
  }

  let jsonText = trimmed;
  if (trimmed.startsWith('APSS1:')) {
    try {
      const b64 = trimmed.slice(6).trim();
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      jsonText = new TextDecoder().decode(bytes);
    } catch {
      throw new Error('Invalid APSS1 transfer packet code.');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse JSON submission file. Please check the file format.');
  }

  if (Array.isArray(parsed)) {
    return parsed as Partial<ClassAttendanceReport>[];
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Partial<StudentLeaderTransferPacket> & Partial<ClassAttendanceReport>;
    if (Array.isArray(obj.reports)) {
      return obj.reports;
    }
    if (obj.classLevel && obj.totalEnrolled !== undefined) {
      return [obj];
    }
  }
  throw new Error('File does not contain valid student leader attendance submissions.');
}

export function importStudentLeaderSubmissionsLocal(
  current: SchoolDatabase,
  rawItems: Partial<ClassAttendanceReport>[]
): {
  db: SchoolDatabase;
  importedCount: number;
  skippedCount: number;
  updatedClasses: string[];
} {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('No student leader class submission records were found.');
  }

  const nextReports = [...(current.classAttendanceReports || [])];
  const nextEnrollments = [...current.classEnrollments];
  let importedCount = 0;
  let skippedCount = 0;
  const updatedClasses = new Set<string>();
  const now = new Date().toISOString();

  for (const item of rawItems.slice(0, 200)) {
    if (!item || typeof item !== 'object') {
      skippedCount += 1;
      continue;
    }
    const spec = normalizeClassSpec({
      academicLevel: item.academicLevel,
      aLevelTrack: item.aLevelTrack,
      classLevel: item.classLevel,
      stream: item.stream,
    });
    if (spec.error || !spec.academicLevel || !spec.classLevel || !spec.stream || !spec.className) {
      skippedCount += 1;
      continue;
    }
    const totalEnrolled = Math.round(Number(item.totalEnrolled));
    const studentsPresent = Math.round(Number(item.studentsPresent));
    const studentsAbsent = Math.round(Number(item.studentsAbsent));
    if (
      !Number.isFinite(totalEnrolled) ||
      !Number.isFinite(studentsPresent) ||
      !Number.isFinite(studentsAbsent) ||
      totalEnrolled < 1 ||
      totalEnrolled > 2000 ||
      studentsPresent < 0 ||
      studentsAbsent < 0 ||
      studentsPresent + studentsAbsent > totalEnrolled
    ) {
      skippedCount += 1;
      continue;
    }

    const date =
      typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date.trim())
        ? item.date.trim()
        : current.schoolProfile.activeDate;
    const time =
      typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time.trim())
        ? item.time.trim()
        : current.schoolProfile.activeTime || '08:00';
    const academicYear = Number(item.academicYear) || current.schoolProfile.academicYear;
    const termChoice =
      typeof item.termChoice === 'string' && item.termChoice.trim()
        ? item.termChoice.trim().slice(0, 40)
        : current.schoolProfile.termChoice;
    const subject =
      typeof item.subject === 'string' && item.subject.trim()
        ? item.subject.trim().slice(0, 80)
        : 'Daily Class Roll';
    const studentLeaderName =
      typeof item.studentLeaderName === 'string' && item.studentLeaderName.trim()
        ? item.studentLeaderName.trim().slice(0, 100)
        : 'Class Student Leader';
    const absentNamesNote =
      typeof item.absentNamesNote === 'string' ? item.absentNamesNote.trim().slice(0, 300) : undefined;

    const existingEnrollIdx = nextEnrollments.findIndex(
      (c) => c.className.toLowerCase() === spec.className!.toLowerCase()
    );
    if (existingEnrollIdx >= 0) {
      nextEnrollments[existingEnrollIdx] = {
        ...nextEnrollments[existingEnrollIdx],
        totalEnrolled,
        academicYear,
        termChoice,
      };
    } else {
      nextEnrollments.push({
        id: `cls-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        className: spec.className,
        academicYear,
        termChoice,
        totalEnrolled,
      });
    }

    const existingRepIdx = nextReports.findIndex(
      (r) =>
        r.className.toLowerCase() === spec.className!.toLowerCase() &&
        r.date === date &&
        (r.subject || 'Daily Class Roll').toLowerCase() === subject.toLowerCase()
    );
    const mergedReport: ClassAttendanceReport = {
      id:
        existingRepIdx >= 0
          ? nextReports[existingRepIdx].id
          : `car-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      academicLevel: spec.academicLevel,
      aLevelTrack: spec.aLevelTrack,
      classLevel: spec.classLevel,
      stream: spec.stream,
      className: spec.className,
      totalEnrolled,
      studentsPresent,
      studentsAbsent,
      date,
      time,
      academicYear,
      termChoice,
      subject,
      studentLeaderName,
      absentNamesNote,
      submittedBy: 'student_leader',
      submittedAt: now,
    };

    if (existingRepIdx >= 0) {
      nextReports[existingRepIdx] = mergedReport;
    } else {
      nextReports.unshift(mergedReport);
    }

    importedCount += 1;
    updatedClasses.add(spec.className);
  }

  if (importedCount === 0) {
    throw new Error('All records in the uploaded submission packet failed validation.');
  }

  const nextDb = saveLocalDatabase({
    ...current,
    classAttendanceReports: nextReports,
    classEnrollments: nextEnrollments,
  });

  return {
    db: nextDb,
    importedCount,
    skippedCount,
    updatedClasses: Array.from(updatedClasses),
  };
}

// --- DOS Workspace Mutations ---

export function updateSchoolProfileLocal(
  current: SchoolDatabase,
  patch: Partial<SchoolProfile>
): { db: SchoolDatabase; updated: SchoolProfile } {
  const nextYear = Number(patch.academicYear) || current.schoolProfile.academicYear || 2026;
  const nextTerm =
    typeof patch.termChoice === 'string' && patch.termChoice.trim()
      ? patch.termChoice.trim()
      : current.schoolProfile.termChoice || 'Term III';
  const nextWeek = Number(patch.currentWeek) || current.schoolProfile.currentWeek || 1;
  const updated: SchoolProfile = {
    ...current.schoolProfile,
    ...patch,
    academicYear: nextYear,
    termChoice: nextTerm,
    currentWeek: Math.max(1, Math.min(20, nextWeek)),
    currentTerm: `${nextTerm} · ${nextYear}`,
  };
  const nextDb = saveLocalDatabase({ ...current, schoolProfile: updated });
  return { db: nextDb, updated };
}

export function saveTeacherLocal(
  current: SchoolDatabase,
  payload: Partial<Teacher>,
  editingId?: string
): { db: SchoolDatabase; teacher: Teacher; autoGenerated: FeedbackDispatch[] } {
  const nextDb: SchoolDatabase = {
    ...current,
    teachers: [...current.teachers],
    feedbackDispatches: [...current.feedbackDispatches],
    messages: [...current.messages],
    schoolProfile: { ...current.schoolProfile },
  };

  if (editingId) {
    const existing = nextDb.teachers.find((t) => t.id === editingId);
    if (!existing) throw new Error('Teacher not found.');
    const updates = { ...payload };
    if (updates.totalPeriodsAllocated !== undefined) {
      updates.totalPeriodsAllocated = Math.max(1, Math.round(Number(updates.totalPeriodsAllocated) || 1));
    }
    if (updates.periodsCovered !== undefined) {
      updates.periodsCovered = Math.max(0, Math.round(Number(updates.periodsCovered) || 0));
    }
    const updatedTeacher: Teacher = { ...existing, ...updates };
    nextDb.teachers = nextDb.teachers.map((t) => (t.id === editingId ? updatedTeacher : t));
    const autoGenerated = evaluateAutomatedFeedbackForTeacher(nextDb, updatedTeacher);
    saveLocalDatabase(nextDb);
    return { db: nextDb, teacher: updatedTeacher, autoGenerated };
  }

  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  if (!name) throw new Error('Teacher full name is required.');
  const subjects = Array.isArray(payload.subjects)
    ? payload.subjects.map((s) => String(s).trim()).filter(Boolean)
    : ['General Studies'];
  const classes = Array.isArray(payload.classes)
    ? payload.classes.map((c) => String(c).trim()).filter(Boolean)
    : ['S.1'];

  const teacher: Teacher = {
    id: `t-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name,
    title: String(payload.title || 'Subject Teacher').trim(),
    department: String(payload.department || 'Sciences').trim(),
    subjects: subjects.length > 0 ? subjects : ['General Studies'],
    classes: classes.length > 0 ? classes : ['S.1'],
    email: String(payload.email || '').trim(),
    phone: String(payload.phone || '').trim(),
    lessonsScheduled: Math.max(1, Number(payload.lessonsScheduled) || 20),
    lessonsTaught: Math.max(0, Number(payload.lessonsTaught ?? payload.lessonsScheduled ?? 20)),
    totalPeriodsAllocated: Math.max(
      1,
      Math.round(Number(payload.totalPeriodsAllocated ?? payload.lessonsScheduled) || 40)
    ),
    periodsCovered: Math.max(
      0,
      Math.round(Number(payload.periodsCovered ?? payload.lessonsTaught) || 0)
    ),
    syllabusTargetPct: Math.max(1, Math.min(100, Number(payload.syllabusTargetPct) || 82)),
    syllabusActualPct: Math.max(0, Math.min(100, Number(payload.syllabusActualPct) ?? 80)),
    observationAvg: Math.max(0, Math.min(100, Number(payload.observationAvg) || 85)),
    studentPassRate: Math.max(0, Math.min(100, Number(payload.studentPassRate) || 80)),
    schemeStatus: payload.schemeStatus || 'Up to Date',
    lastObservedDate: String(payload.lastObservedDate || 'Not yet observed'),
  };

  nextDb.teachers.push(teacher);
  nextDb.schoolProfile.teachingStaffCount = nextDb.teachers.length;
  const autoGenerated = evaluateAutomatedFeedbackForTeacher(nextDb, teacher);
  saveLocalDatabase(nextDb);
  return { db: nextDb, teacher, autoGenerated };
}

export function deleteTeacherLocal(current: SchoolDatabase, id: string): SchoolDatabase {
  const nextDb: SchoolDatabase = {
    ...current,
    teachers: current.teachers.filter((t) => t.id !== id),
    observations: current.observations.filter((o) => o.teacherId !== id),
    classroomRecords: current.classroomRecords.filter((r) => r.teacherId !== id),
    feedbackDispatches: current.feedbackDispatches.filter((f) => f.teacherId !== id),
    messages: current.messages.filter((m) => m.threadId !== id),
    schoolProfile: {
      ...current.schoolProfile,
      teachingStaffCount: current.teachers.filter((t) => t.id !== id).length,
    },
  };
  return saveLocalDatabase(nextDb);
}

export function logObservationLocal(
  current: SchoolDatabase,
  payload: Partial<Observation>
): { db: SchoolDatabase; observation: Observation; autoGenerated: FeedbackDispatch[] } {
  const teacher = current.teachers.find((t) => t.id === payload.teacherId);
  if (!teacher) throw new Error('Please add and select a teacher first.');

  const pedagogicalScore = Math.max(0, Math.min(100, Number(payload.pedagogicalScore) || 80));
  const learnerEngagementScore = Math.max(0, Math.min(100, Number(payload.learnerEngagementScore) || 80));

  const newObs: Observation = {
    id: `obs-${Date.now()}`,
    teacherId: teacher.id,
    teacherName: teacher.name,
    department: teacher.department,
    classStream: String(payload.classStream || teacher.classes[0] || 'S.1'),
    subject: String(payload.subject || teacher.subjects[0] || 'General'),
    academicYear: Number(payload.academicYear) || current.schoolProfile.academicYear,
    termChoice: String(payload.termChoice || current.schoolProfile.termChoice),
    date: String(payload.date || current.schoolProfile.activeDate || new Date().toISOString().slice(0, 10)),
    weekNumber: Number(payload.weekNumber) || current.schoolProfile.currentWeek,
    lessonTopic: String(payload.lessonTopic || 'Scheduled Syllabus Lesson'),
    pedagogicalScore,
    learnerEngagementScore,
    syllabusPace: payload.syllabusPace || 'On Track',
    strengths: String(payload.strengths || 'Clear instructional delivery.'),
    areasForImprovement: String(payload.areasForImprovement || 'Continue regular learner checks.'),
    observedBy: current.schoolProfile.directorName,
  };

  const nextObs = [newObs, ...current.observations];
  const teacherObs = nextObs.filter((o) => o.teacherId === teacher.id);
  const avg = Math.round(
    teacherObs.reduce((acc, o) => acc + (o.pedagogicalScore + o.learnerEngagementScore) / 2, 0) /
      teacherObs.length
  );
  const updatedTeacher: Teacher = {
    ...teacher,
    observationAvg: avg,
    lastObservedDate: newObs.date,
  };

  const nextDb: SchoolDatabase = {
    ...current,
    observations: nextObs,
    teachers: current.teachers.map((t) => (t.id === teacher.id ? updatedTeacher : t)),
    feedbackDispatches: [...current.feedbackDispatches],
    messages: [...current.messages],
  };

  const autoGenerated = evaluateAutomatedFeedbackForTeacher(nextDb, updatedTeacher);
  saveLocalDatabase(nextDb);
  return { db: nextDb, observation: newObs, autoGenerated };
}

export function addClassroomRecordLocal(
  current: SchoolDatabase,
  payload: Partial<ClassroomRecord>
): { db: SchoolDatabase; record: ClassroomRecord; autoGenerated: FeedbackDispatch[] } {
  const teacher = current.teachers.find((t) => t.id === payload.teacherId);
  if (!teacher) throw new Error('Please select a teacher for this classroom assessment.');

  const record: ClassroomRecord = {
    id: `cr-${Date.now()}`,
    stream: String(payload.stream || teacher.classes[0] || 'S.1'),
    subject: String(payload.subject || teacher.subjects[0]),
    department: teacher.department,
    teacherId: teacher.id,
    teacherName: teacher.name,
    assessmentType: payload.assessmentType || 'MOT',
    academicYear: Number(payload.academicYear) || current.schoolProfile.academicYear,
    termChoice: String(payload.termChoice || current.schoolProfile.termChoice),
    date: String(payload.date || current.schoolProfile.activeDate || new Date().toISOString().slice(0, 10)),
    enrolledCount: Number(payload.enrolledCount) || 65,
    attendancePct: Math.max(0, Math.min(100, Number(payload.attendancePct) || 92)),
    meanScore: Math.max(0, Math.min(100, Number(payload.meanScore) || 68)),
    passRatePct: Math.max(0, Math.min(100, Number(payload.passRatePct) || 75)),
    distinctionCount: Number(payload.distinctionCount) || 0,
    needsSupportCount: Number(payload.needsSupportCount) || 0,
    keyTopicNote: String(payload.keyTopicNote || 'Assessment completed and logged.'),
  };

  const nextRecords = [record, ...current.classroomRecords];
  const teacherRecords = nextRecords.filter((r) => r.teacherId === teacher.id);
  const updatedTeacher: Teacher = {
    ...teacher,
    studentPassRate: Math.round(
      teacherRecords.reduce((acc, r) => acc + r.passRatePct, 0) / teacherRecords.length
    ),
  };

  const nextDb: SchoolDatabase = {
    ...current,
    classroomRecords: nextRecords,
    teachers: current.teachers.map((t) => (t.id === teacher.id ? updatedTeacher : t)),
    feedbackDispatches: [...current.feedbackDispatches],
    messages: [...current.messages],
  };
  const autoGenerated = evaluateAutomatedFeedbackForTeacher(nextDb, updatedTeacher);
  saveLocalDatabase(nextDb);
  return { db: nextDb, record, autoGenerated };
}

export function compileWeeklySummaryLocal(
  current: SchoolDatabase,
  payload: {
    academicYear?: number;
    termChoice?: string;
    weekNumber?: number;
    startDate?: string;
    endDate?: string;
    dateRange?: string;
    directorRemarks?: string;
    status?: 'Draft' | 'Published';
  }
): { db: SchoolDatabase; summary: WeeklySummary } {
  const yr = Number(payload.academicYear) || current.schoolProfile.academicYear;
  const term = String(payload.termChoice || current.schoolProfile.termChoice);
  const wk = Number(payload.weekNumber) || current.schoolProfile.currentWeek;

  const parseIso = (iso?: string): Date | null => {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const d = new Date(`${iso}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const formatIso = (d: Date): string => d.toISOString().slice(0, 10);
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const learningDates: string[] = [];
  const parsedStart = parseIso(payload.startDate);
  const parsedEnd = parseIso(payload.endDate);

  if (parsedStart) {
    const cursor = new Date(parsedStart.getTime());
    while (learningDates.length < 5) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) learningDates.push(formatIso(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  } else if (parsedEnd) {
    const cursor = new Date(parsedEnd.getTime());
    while (learningDates.length < 5) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) learningDates.unshift(formatIso(cursor));
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
  } else {
    const anchor = parseIso(current.schoolProfile.activeDate) || new Date();
    const cursor = new Date(anchor.getTime());
    while (learningDates.length < 5) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) learningDates.unshift(formatIso(cursor));
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
  }

  const cycleStartDate = learningDates[0];
  const cycleEndDate = learningDates[learningDates.length - 1];
  const learningDateSet = new Set(learningDates);

  const totalScheduled = current.teachers.reduce((s, t) => s + t.lessonsScheduled, 0);
  const totalTaught = current.teachers.reduce((s, t) => s + t.lessonsTaught, 0);
  const lessonsCompletionPct =
    totalScheduled > 0 ? Number(((totalTaught / totalScheduled) * 100).toFixed(1)) : 0;
  const avgSyllabusPct =
    current.teachers.length > 0
      ? Number(
          (current.teachers.reduce((s, t) => s + t.syllabusActualPct, 0) / current.teachers.length).toFixed(1)
        )
      : 0;
  const avgObservationScore =
    current.teachers.length > 0
      ? Number(
          (current.teachers.reduce((s, t) => s + t.observationAvg, 0) / current.teachers.length).toFixed(1)
        )
      : 0;

  const windowRecords = current.classroomRecords.filter((r) => learningDateSet.has(r.date));
  const relevantRecords =
    windowRecords.length > 0
      ? windowRecords
      : current.classroomRecords.filter(
          (r) => (!r.academicYear || r.academicYear === yr) && (!r.termChoice || r.termChoice === term)
        );
  const recordsToAverage = relevantRecords.length > 0 ? relevantRecords : current.classroomRecords;
  const avgClassPassRate =
    recordsToAverage.length > 0
      ? Number(
          (
            recordsToAverage.reduce((s, r) => s + r.passRatePct, 0) / recordsToAverage.length
          ).toFixed(1)
        )
      : 0;

  const windowObservations = current.observations.filter((o) => learningDateSet.has(o.date));
  const weekObs =
    windowObservations.length > 0
      ? windowObservations
      : current.observations.filter(
          (o) =>
            o.weekNumber === wk &&
            (!o.academicYear || o.academicYear === yr) &&
            (!o.termChoice || o.termChoice === term)
        );

  const windowClassReports = current.classAttendanceReports.filter((r) => learningDateSet.has(r.date));
  const reportsForSummary =
    windowClassReports.length > 0
      ? windowClassReports
      : current.classAttendanceReports.filter(
          (r) => (!r.academicYear || r.academicYear === yr) && (!r.termChoice || r.termChoice === term)
        );

  const dailyBreakdown: WeeklyDailyBreakdown[] = learningDates.map((dt, index) => {
    const obsCount = current.observations.filter((o) => o.date === dt).length;
    const assCount = current.classroomRecords.filter((r) => r.date === dt).length;
    const dayReports = current.classAttendanceReports.filter((r) => r.date === dt);
    const presentSum = dayReports.reduce((s, r) => s + r.studentsPresent, 0);
    const absentSum = dayReports.reduce((s, r) => s + r.studentsAbsent, 0);
    const dObj = new Date(`${dt}T12:00:00Z`);
    const dayName = weekdayNames[dObj.getUTCDay()] || 'Day';
    return {
      date: dt,
      dayLabel: `Day ${index + 1} (${dayName})`,
      observationsCount: obsCount,
      assessmentsCount: assCount,
      classReportsCount: dayReports.length,
      studentsPresent: presentSum,
      studentsAbsent: absentSum,
      hasActivity: obsCount > 0 || assCount > 0 || dayReports.length > 0,
    };
  });

  const learningDaysLogged = dailyBreakdown.filter((d) => d.hasActivity).length;
  const totalStudentsPresent = reportsForSummary.reduce((s, r) => s + r.studentsPresent, 0);
  const totalStudentsAbsent = reportsForSummary.reduce((s, r) => s + r.studentsAbsent, 0);
  const totalStudentEnrolledSum = reportsForSummary.reduce((s, r) => s + r.totalEnrolled, 0);
  const studentAttendancePct =
    totalStudentEnrolledSum > 0
      ? Number(((totalStudentsPresent / totalStudentEnrolledSum) * 100).toFixed(1))
      : 0;

  const byClass = new Map<string, ClassAttendanceReport[]>();
  for (const rep of reportsForSummary) {
    const arr = byClass.get(rep.className) || [];
    arr.push(rep);
    byClass.set(rep.className, arr);
  }
  const classAttendanceSnapshot: WeeklyClassAttendanceSnapshot[] = Array.from(byClass.entries()).map(
    ([className, list]) => {
      const latest = list[0];
      const avgPresent = Math.round(list.reduce((s, r) => s + r.studentsPresent, 0) / list.length);
      const avgAbsent = Math.round(list.reduce((s, r) => s + r.studentsAbsent, 0) / list.length);
      const totalEnrolled = Math.max(...list.map((r) => r.totalEnrolled));
      const pct = totalEnrolled > 0 ? Math.min(100, Math.round((avgPresent / totalEnrolled) * 100)) : 0;
      return {
        className,
        academicLevel: latest.academicLevel,
        stream: latest.stream,
        totalEnrolled,
        avgPresent,
        avgAbsent,
        attendancePct: pct,
        reportsCount: list.length,
      };
    }
  );

  const teacherSnapshot: WeeklyTeacherSnapshot[] = current.teachers.map((t) => {
    const allocated = t.totalPeriodsAllocated ?? t.lessonsScheduled;
    const covered = t.periodsCovered ?? t.lessonsTaught;
    const missed = Math.max(0, allocated - covered);
    const hasObsInWindow = weekObs.some((o) => o.teacherId === t.id);
    const taughtInWeek = covered > 0 || t.lessonsTaught > 0 || hasObsInWindow;
    return {
      teacherId: t.id,
      teacherName: t.name,
      department: t.department,
      lessonsTaught: t.lessonsTaught,
      lessonsScheduled: t.lessonsScheduled,
      totalPeriodsAllocated: allocated,
      periodsCovered: covered,
      periodsMissed: missed,
      taughtInWeek,
      syllabusActualPct: t.syllabusActualPct,
      syllabusTargetPct: t.syllabusTargetPct,
      observationAvg: t.observationAvg,
      studentPassRate: t.studentPassRate,
      schemeStatus: t.schemeStatus,
    };
  });

  const teachersTaughtCount = teacherSnapshot.filter((t) => t.taughtInWeek).length;
  const totalTeachersCount = teacherSnapshot.length;
  const totalPeriodsHad = teacherSnapshot.reduce(
    (sum, t) => sum + (t.totalPeriodsAllocated ?? t.lessonsScheduled),
    0
  );
  const totalPeriodsFulfilled = teacherSnapshot.reduce(
    (sum, t) => sum + (t.periodsCovered ?? t.lessonsTaught),
    0
  );
  const totalPeriodsMissed = teacherSnapshot.reduce(
    (sum, t) => sum + (t.periodsMissed ?? 0),
    0
  );

  const topTeachers = [...current.teachers]
    .sort((a, b) => b.observationAvg - a.observationAvg)
    .slice(0, 2)
    .map((t) => `${t.name} (${t.department}, ${t.observationAvg}% obs)`)
    .join(' and ');

  const laggingTeachers = current.teachers
    .filter((t) => t.syllabusTargetPct - t.syllabusActualPct >= 7 || t.studentPassRate < 68)
    .map((t) => `${t.name} (${t.subjects[0]}, ${t.syllabusActualPct}% syllabus / ${t.studentPassRate}% pass)`)
    .join('; ');

  const attendanceHighlight =
    reportsForSummary.length > 0
      ? ` Across ${reportsForSummary.length} class roll submissions over the 5-day learning cycle, mean student attendance was ${studentAttendancePct}% (${totalStudentsPresent} present, ${totalStudentsAbsent} absent).`
      : '';

  const periodHighlight =
    totalTeachersCount > 0
      ? ` ${teachersTaughtCount} of ${totalTeachersCount} teachers taught (${totalPeriodsFulfilled} of ${totalPeriodsHad} periods fulfilled, ${totalPeriodsMissed} missed).`
      : '';

  const lowAttendanceClasses = classAttendanceSnapshot
    .filter((c) => c.attendancePct < 80)
    .map((c) => `${c.className} (${c.attendancePct}% attendance)`)
    .join('; ');

  const summary: WeeklySummary = {
    id: `ws-${Date.now()}`,
    academicYear: yr,
    termChoice: term,
    weekNumber: wk,
    weekLabel: `${term} · ${yr} · Week ${wk} (5 Learning Days)`,
    dateRange: payload.dateRange || `${cycleStartDate} to ${cycleEndDate}`,
    startDate: cycleStartDate,
    endDate: cycleEndDate,
    learningDaysCount: 5,
    learningDaysLogged,
    teachersTaughtCount,
    totalTeachersCount,
    totalPeriodsHad,
    totalPeriodsFulfilled,
    totalPeriodsMissed,
    lessonsCompletionPct,
    avgSyllabusPct,
    observationsConducted: weekObs.length || current.observations.length,
    avgObservationScore,
    avgClassPassRate,
    studentAttendancePct,
    totalStudentsPresent,
    totalStudentsAbsent,
    dailyBreakdown,
    classAttendanceSnapshot,
    teacherSnapshot,
    highlights: topTeachers
      ? `5-Day Cycle Highlights (${learningDaysLogged}/5 learning days logged): Strongest instructional delivery recorded by ${topTeachers}.${periodHighlight}${attendanceHighlight}`
      : `5-Day Learning Cycle (${learningDaysLogged}/5 learning days logged):${periodHighlight}${attendanceHighlight || ' Add teachers, observations, or class attendance reports to populate comparative highlights.'}`,
    supportPriorities:
      [laggingTeachers, lowAttendanceClasses ? `Low class attendance follow-up: ${lowAttendanceClasses}` : '']
        .filter(Boolean)
        .join(' | ') || 'All monitored teachers and classes are within target supervision thresholds.',
    directorRemarks:
      payload.directorRemarks ||
      'Heads of Department to verify weekly remedial rosters, class attendance logs, and strict scheme-of-work adherence for the next 5-day learning cycle.',
    status: payload.status || 'Draft',
    compiledAt: new Date().toISOString(),
  };

  const nextDb = saveLocalDatabase({
    ...current,
    weeklySummaries: [summary, ...current.weeklySummaries],
  });
  return { db: nextDb, summary };
}

export function updateWeeklySummaryLocal(
  current: SchoolDatabase,
  id: string,
  patch: Partial<WeeklySummary>
): SchoolDatabase {
  const nextDb: SchoolDatabase = {
    ...current,
    weeklySummaries: current.weeklySummaries.map((w) => (w.id === id ? { ...w, ...patch } : w)),
  };
  return saveLocalDatabase(nextDb);
}

export function runFeedbackScanLocal(
  current: SchoolDatabase
): { db: SchoolDatabase; generatedCount: number } {
  const nextDb: SchoolDatabase = {
    ...current,
    feedbackDispatches: [...current.feedbackDispatches],
    messages: [...current.messages],
  };
  let generatedCount = 0;
  for (const teacher of nextDb.teachers) {
    generatedCount += evaluateAutomatedFeedbackForTeacher(nextDb, teacher).length;
  }
  saveLocalDatabase(nextDb);
  return { db: nextDb, generatedCount };
}

export function updateFeedbackRuleLocal(
  current: SchoolDatabase,
  id: string,
  patch: Partial<FeedbackRule>
): SchoolDatabase {
  const nextDb: SchoolDatabase = {
    ...current,
    feedbackRules: current.feedbackRules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
  };
  return saveLocalDatabase(nextDb);
}

export function sendFeedbackDispatchLocal(
  current: SchoolDatabase,
  id: string,
  message?: string
): { db: SchoolDatabase; teacherName: string } {
  const existing = current.feedbackDispatches.find((f) => f.id === id);
  if (!existing) throw new Error('Feedback item not found.');
  const now = new Date().toISOString();
  const body = message?.trim() || existing.message;
  const updated: FeedbackDispatch = {
    ...existing,
    message: body,
    status: 'Sent',
    sentAt: now,
  };
  const newMessage: FacultyMessage = {
    id: `msg-${Date.now()}`,
    threadId: updated.teacherId,
    senderRole: 'dos',
    senderName: `${current.schoolProfile.directorName} (DOS)`,
    body,
    timestamp: now,
    contextLabel: `Automated Feedback · ${updated.ruleName}`,
    read: true,
  };
  const nextDb = saveLocalDatabase({
    ...current,
    feedbackDispatches: current.feedbackDispatches.map((f) => (f.id === id ? updated : f)),
    messages: [...current.messages, newMessage],
  });
  return { db: nextDb, teacherName: updated.teacherName };
}

export function acknowledgeFeedbackDispatchLocal(
  current: SchoolDatabase,
  id: string
): SchoolDatabase {
  return saveLocalDatabase({
    ...current,
    feedbackDispatches: current.feedbackDispatches.map((f) =>
      f.id === id ? { ...f, status: 'Acknowledged' } : f
    ),
  });
}

export function sendMessageLocal(
  current: SchoolDatabase,
  payload: {
    threadId: string;
    body: string;
    contextLabel?: string;
    senderRole?: 'dos' | 'teacher';
    senderName?: string;
  }
): SchoolDatabase {
  const msg: FacultyMessage = {
    id: `msg-${Date.now()}`,
    threadId: payload.threadId,
    senderRole: payload.senderRole || 'dos',
    senderName: payload.senderName || `${current.schoolProfile.directorName} (DOS)`,
    body: payload.body.trim(),
    timestamp: new Date().toISOString(),
    contextLabel: payload.contextLabel || undefined,
    read: true,
  };
  return saveLocalDatabase({
    ...current,
    messages: [...current.messages, msg],
  });
}

export function markThreadReadLocal(current: SchoolDatabase, threadId: string): SchoolDatabase {
  return saveLocalDatabase({
    ...current,
    messages: current.messages.map((m) => (m.threadId === threadId ? { ...m, read: true } : m)),
  });
}

export function saveCustomReportLocal(
  current: SchoolDatabase,
  payload: Partial<CustomReport>
): { db: SchoolDatabase; report: CustomReport } {
  const report: CustomReport = {
    id: `rep-${Date.now()}`,
    title: String(payload.title || 'Custom Academic Analytics Report'),
    academicYear: payload.academicYear ?? current.schoolProfile.academicYear,
    termChoice: payload.termChoice ?? current.schoolProfile.termChoice,
    dateFrom: payload.dateFrom || '',
    dateTo: payload.dateTo || '',
    streams:
      Array.isArray(payload.streams) && payload.streams.length > 0 ? payload.streams : ['All Streams'],
    departments:
      Array.isArray(payload.departments) && payload.departments.length > 0
        ? payload.departments
        : ['All Departments'],
    metricFocus: payload.metricFocus || 'overall',
    executiveNotes: String(
      payload.executiveNotes || 'Generated from Director of Studies analytics workspace.'
    ),
    createdAt: new Date().toISOString(),
    createdBy: current.schoolProfile.directorName,
  };
  const nextDb = saveLocalDatabase({
    ...current,
    customReports: [report, ...current.customReports],
  });
  return { db: nextDb, report };
}

export function saveClassEnrollmentLocal(
  current: SchoolDatabase,
  payload: Partial<ClassEnrollment>
): { db: SchoolDatabase; saved: ClassEnrollment } {
  const className = typeof payload.className === 'string' ? payload.className.trim() : '';
  if (!className) throw new Error('Class name is required.');
  const academicYear = Number(payload.academicYear) || current.schoolProfile.academicYear;
  const termChoice = payload.termChoice?.trim() || current.schoolProfile.termChoice;
  const totalEnrolled = Math.max(0, Math.round(Number(payload.totalEnrolled) || 0));
  const classTeacher = payload.classTeacher?.trim() || undefined;

  const existingIdx = current.classEnrollments.findIndex(
    (c) =>
      (payload.id && c.id === payload.id) ||
      c.className.toLowerCase() === className.toLowerCase()
  );

  const saved: ClassEnrollment =
    existingIdx >= 0
      ? {
          ...current.classEnrollments[existingIdx],
          className,
          academicYear,
          termChoice,
          totalEnrolled,
          classTeacher,
        }
      : {
          id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          className,
          academicYear,
          termChoice,
          totalEnrolled,
          classTeacher,
        };

  const nextEnrollments =
    existingIdx >= 0
      ? current.classEnrollments.map((c, idx) => (idx === existingIdx ? saved : c))
      : [...current.classEnrollments, saved];

  const nextDb = saveLocalDatabase({ ...current, classEnrollments: nextEnrollments });
  return { db: nextDb, saved };
}

export function addStudentLocal(
  current: SchoolDatabase,
  payload: Partial<StudentRecord>
): { db: SchoolDatabase; student: StudentRecord } {
  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
  const className = typeof payload.className === 'string' ? payload.className.trim() : '';
  if (!fullName || !className) throw new Error('Student full name and class are required.');

  const academicYear = Number(payload.academicYear) || current.schoolProfile.academicYear;
  const termChoice = payload.termChoice?.trim() || current.schoolProfile.termChoice;
  const rawAdm = typeof payload.admissionNo === 'string' ? payload.admissionNo.trim().toUpperCase() : '';
  const admissionNo =
    rawAdm || `APSS-${academicYear}-${String(current.students.length + 1).padStart(3, '0')}`;

  const student: StudentRecord = {
    id: `stu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    admissionNo,
    fullName,
    className,
    gender: payload.gender === 'Female' ? 'Female' : 'Male',
    guardianPhone: payload.guardianPhone?.trim() || '',
    academicYear,
    termChoice,
    submittedBy: 'dos',
    createdAt: new Date().toISOString(),
  };

  const nextEnrollments = [...current.classEnrollments];
  if (!nextEnrollments.some((c) => c.className.toLowerCase() === className.toLowerCase())) {
    nextEnrollments.push({
      id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      className,
      academicYear,
      termChoice,
      totalEnrolled: 1,
    });
  }

  const nextDb = saveLocalDatabase({
    ...current,
    students: [student, ...current.students],
    classEnrollments: nextEnrollments,
  });
  return { db: nextDb, student };
}

export function deleteStudentLocal(current: SchoolDatabase, id: string): SchoolDatabase {
  return saveLocalDatabase({
    ...current,
    students: current.students.filter((s) => s.id !== id),
    attendanceEntries: current.attendanceEntries.filter((e) => e.studentId !== id),
  });
}

export function markAttendanceLocal(
  current: SchoolDatabase,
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
      remarks?: string;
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
    remarks?: string;
  }
): SchoolDatabase {
  const items = Array.isArray(payload.entries) ? payload.entries : [payload];
  const now = new Date().toISOString();
  const nextEntries = [...current.attendanceEntries];

  for (const item of items) {
    const student = item.studentId ? current.students.find((s) => s.id === item.studentId) : undefined;
    const studentName = student?.fullName || (typeof item.studentName === 'string' ? item.studentName.trim() : '');
    const className = student?.className || (typeof item.className === 'string' ? item.className.trim() : '');
    if (!studentName || !className) continue;

    const date = item.date?.trim() || current.schoolProfile.activeDate || now.slice(0, 10);
    const subject = item.subject?.trim() || 'Daily Class Roll';
    const status: AttendanceStatus =
      item.status === 'Absent' || item.status === 'Late' ? item.status : 'Present';
    const academicYear = Number(item.academicYear) || current.schoolProfile.academicYear;
    const termChoice = item.termChoice?.trim() || current.schoolProfile.termChoice;

    const existingIdx = nextEntries.findIndex(
      (e) =>
        ((student && e.studentId === student.id) ||
          (!student &&
            e.studentName.toLowerCase() === studentName.toLowerCase() &&
            e.className.toLowerCase() === className.toLowerCase())) &&
        e.date === date &&
        (e.subject || 'Daily Class Roll').toLowerCase() === subject.toLowerCase()
    );

    if (existingIdx >= 0) {
      nextEntries[existingIdx] = {
        ...nextEntries[existingIdx],
        status,
        academicYear,
        termChoice,
        remarks: item.remarks || nextEntries[existingIdx].remarks,
        source: 'dos',
        recordedAt: now,
      };
    } else {
      const entry: StudentAttendanceEntry = {
        id: `att-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        studentId: student?.id,
        admissionNo: student?.admissionNo || item.admissionNo || 'ROLL',
        studentName,
        className,
        subject,
        date,
        academicYear,
        termChoice,
        status,
        source: 'dos',
        remarks: item.remarks || undefined,
        recordedAt: now,
      };
      nextEntries.unshift(entry);
    }
  }

  return saveLocalDatabase({ ...current, attendanceEntries: nextEntries });
}

export function deleteAttendanceLocal(current: SchoolDatabase, id: string): SchoolDatabase {
  return saveLocalDatabase({
    ...current,
    attendanceEntries: current.attendanceEntries.filter((e) => e.id !== id),
  });
}

export function addClassReportLocal(
  current: SchoolDatabase,
  body: Partial<ClassAttendanceReport>
): { db: SchoolDatabase; report: ClassAttendanceReport } {
  const spec = normalizeClassSpec({
    academicLevel: body.academicLevel,
    aLevelTrack: body.aLevelTrack,
    classLevel: body.classLevel,
    stream: body.stream,
  });
  if (spec.error || !spec.academicLevel || !spec.classLevel || !spec.stream || !spec.className) {
    throw new Error(spec.error || 'Class specification is required.');
  }

  const totalEnrolled = Math.max(1, Math.round(Number(body.totalEnrolled) || 0));
  const studentsPresent = Math.max(0, Math.round(Number(body.studentsPresent) || 0));
  const studentsAbsent = Math.max(0, Math.round(Number(body.studentsAbsent) || 0));
  if (studentsPresent + studentsAbsent > totalEnrolled) {
    throw new Error(
      `Present (${studentsPresent}) + Absent (${studentsAbsent}) cannot exceed Total Enrolled (${totalEnrolled}).`
    );
  }

  const academicYear = Number(body.academicYear) || current.schoolProfile.academicYear;
  const termChoice = body.termChoice?.trim() || current.schoolProfile.termChoice;
  const nextEnrollments = [...current.classEnrollments];
  const existingIdx = nextEnrollments.findIndex(
    (c) => c.className.toLowerCase() === spec.className!.toLowerCase()
  );
  if (existingIdx >= 0) {
    nextEnrollments[existingIdx] = { ...nextEnrollments[existingIdx], totalEnrolled };
  } else {
    nextEnrollments.push({
      id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      className: spec.className,
      academicYear,
      termChoice,
      totalEnrolled,
    });
  }

  const report: ClassAttendanceReport = {
    id: `car-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    academicLevel: spec.academicLevel,
    aLevelTrack: spec.aLevelTrack,
    classLevel: spec.classLevel,
    stream: spec.stream,
    className: spec.className,
    totalEnrolled,
    studentsPresent,
    studentsAbsent,
    date: body.date?.trim() || current.schoolProfile.activeDate,
    time:
      typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time.trim())
        ? body.time.trim()
        : current.schoolProfile.activeTime || new Date().toTimeString().slice(0, 5),
    academicYear,
    termChoice,
    subject: body.subject?.trim() || 'Daily Class Roll',
    studentLeaderName: body.studentLeaderName?.trim() || current.schoolProfile.directorName,
    absentNamesNote: typeof body.absentNamesNote === 'string' ? body.absentNamesNote.trim() : undefined,
    submittedBy: 'dos',
    submittedAt: new Date().toISOString(),
  };

  const nextDb = saveLocalDatabase({
    ...current,
    classAttendanceReports: [report, ...(current.classAttendanceReports || [])],
    classEnrollments: nextEnrollments,
  });
  return { db: nextDb, report };
}

export function deleteClassReportLocal(current: SchoolDatabase, id: string): SchoolDatabase {
  return saveLocalDatabase({
    ...current,
    classAttendanceReports: (current.classAttendanceReports || []).filter((r) => r.id !== id),
  });
}

export async function createClassLeaderKeyLocal(
  current: SchoolDatabase,
  body: {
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
  const spec = normalizeClassSpec(body);
  if (spec.error || !spec.academicLevel || !spec.classLevel || !spec.stream || !spec.className) {
    throw new Error(spec.error || 'Valid class specification is required.');
  }
  const leaderName = body.leaderName.trim().slice(0, 100);
  if (!leaderName) throw new Error('Student leader name is required.');

  const keys = current.classLeaderKeys || [];
  if (keys.some((k) => k.className.toLowerCase() === spec.className!.toLowerCase())) {
    throw new Error(
      `A student leader slot is already configured for ${spec.className}. Use Reset Setup Code if needed.`
    );
  }

  const now = new Date().toISOString();
  const oneTimeActivationCode = generateActivationCode();
  const record: ClassLeaderAccess = {
    id: `clk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    academicLevel: spec.academicLevel,
    aLevelTrack: spec.aLevelTrack,
    classLevel: spec.classLevel,
    stream: spec.stream,
    className: spec.className,
    leaderName,
    passkeyRecord: undefined,
    activationCodeRecord: await hashSecret(normalizeActivationCode(oneTimeActivationCode)),
    passkeyClaimed: false,
    active: true,
    createdAt: now,
    updatedAt: now,
  };

  const nextDb = saveLocalDatabase({
    ...current,
    classLeaderKeys: [record, ...keys],
  });
  return {
    db: nextDb,
    keySummary: toClassLeaderSummary(record),
    oneTimeActivationCode,
  };
}

export async function updateClassLeaderKeyLocal(
  current: SchoolDatabase,
  id: string,
  patch: { leaderName?: string; active?: boolean; resetPasskey?: boolean }
): Promise<{
  db: SchoolDatabase;
  keySummary: ClassLeaderKeySummary;
  oneTimeActivationCode?: string;
}> {
  const keys = current.classLeaderKeys || [];
  const existing = keys.find((k) => k.id === id);
  if (!existing) throw new Error('Class student leader slot not found.');

  let oneTimeActivationCode: string | undefined;
  const updated: ClassLeaderAccess = { ...existing };
  if (typeof patch.leaderName === 'string' && patch.leaderName.trim()) {
    updated.leaderName = patch.leaderName.trim().slice(0, 100);
  }
  if (typeof patch.active === 'boolean') {
    updated.active = patch.active;
  }
  if (patch.resetPasskey === true) {
    oneTimeActivationCode = generateActivationCode();
    updated.passkeyRecord = undefined;
    updated.passkeyClaimed = false;
    updated.activationCodeRecord = await hashSecret(normalizeActivationCode(oneTimeActivationCode));
  }
  updated.updatedAt = new Date().toISOString();

  const nextDb = saveLocalDatabase({
    ...current,
    classLeaderKeys: keys.map((k) => (k.id === id ? updated : k)),
  });
  return {
    db: nextDb,
    keySummary: toClassLeaderSummary(updated),
    oneTimeActivationCode,
  };
}

export function deleteClassLeaderKeyLocal(current: SchoolDatabase, id: string): SchoolDatabase {
  return saveLocalDatabase({
    ...current,
    classLeaderKeys: (current.classLeaderKeys || []).filter((k) => k.id !== id),
  });
}
