import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createInitialDatabase } from './server/seedData.ts';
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
  Observation,
  PasskeyRecord,
  PublicClassKeyOption,
  SchoolDatabase,
  StudentAttendanceEntry,
  StudentRecord,
  Teacher,
  WeeklyClassAttendanceSnapshot,
  WeeklyDailyBreakdown,
  WeeklySummary,
  WeeklyTeacherSnapshot,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'school-db.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const revokedTokens = new Set<string>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(req: express.Request, bucket: string): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 25) {
    return false;
  }
  entry.count += 1;
  return true;
}

function normalizeActivationCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]+/g, '');
}

function generateActivationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function hashPasskey(passkey: string): PasskeyRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passkey, salt, 64).toString('hex');
  return {
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
}

function verifyPasskeyAgainstRecord(passkey: string, record: PasskeyRecord): boolean {
  const derived = crypto.scryptSync(passkey, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyDirectorPasskey(passkey: string, db: SchoolDatabase): boolean {
  if (db.passkeyRecord) {
    return verifyPasskeyAgainstRecord(passkey, db.passkeyRecord);
  }
  const envPasskey = (process.env.DIRECTOR_PASSKEY || '').trim();
  if (envPasskey.length > 0) {
    const a = crypto.createHash('sha256').update(passkey).digest();
    const b = crypto.createHash('sha256').update(envPasskey).digest();
    return crypto.timingSafeEqual(a, b);
  }
  return false;
}

function getPasskeyVersion(db: SchoolDatabase): string {
  return db.passkeyRecord?.updatedAt || 'env';
}

function issueSessionToken(db: SchoolDatabase): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'dos',
      pv: getPasskeyVersion(db),
      jti: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string, db: SchoolDatabase): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      pv?: string;
      exp?: number;
    };
    return (
      decoded.role === 'dos' &&
      decoded.pv === getPasskeyVersion(db) &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function issueStudentLeaderToken(keyRecord: ClassLeaderAccess): string {
  if (!keyRecord.passkeyRecord) {
    throw new Error('Cannot issue token before student leader passkey is configured.');
  }
  const payload = Buffer.from(
    JSON.stringify({
      role: 'student_leader',
      keyId: keyRecord.id,
      className: keyRecord.className,
      pv: keyRecord.passkeyRecord.updatedAt,
      jti: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStudentLeaderToken(token: string, db: SchoolDatabase): ClassLeaderAccess | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      role?: string;
      keyId?: string;
      className?: string;
      pv?: string;
      exp?: number;
    };
    if (
      decoded.role !== 'student_leader' ||
      !decoded.keyId ||
      !decoded.className ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now()
    ) {
      return null;
    }
    const keys = db.classLeaderKeys || [];
    const found = keys.find((k) => k.id === decoded.keyId);
    if (!found || !found.active || !found.passkeyClaimed || !found.passkeyRecord) return null;
    if (found.className.toLowerCase() !== decoded.className.toLowerCase()) return null;
    if (decoded.pv !== found.passkeyRecord.updatedAt) return null;
    return found;
  } catch {
    return null;
  }
}

function toClassLeaderSummary(rec: ClassLeaderAccess): ClassLeaderKeySummary {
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

function toPublicClassKeyOption(rec: ClassLeaderAccess): PublicClassKeyOption {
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

function getClassScopedReports(db: SchoolDatabase, className: string): ClassAttendanceReport[] {
  const target = className.toLowerCase();
  return (db.classAttendanceReports || []).filter((r) => r.className.toLowerCase() === target);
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
  const isALevel =
    input.academicLevel === 'A-Level' || /^s\.?\s*[56]\b/i.test(classLevel);
  const academicLevel: 'O-Level' | 'A-Level' = isALevel ? 'A-Level' : 'O-Level';
  const rawTrack = typeof input.aLevelTrack === 'string' ? input.aLevelTrack.trim() : '';
  const aLevelTrack: 'Arts' | 'Sciences' | undefined = isALevel
    ? rawTrack === 'Arts'
      ? 'Arts'
      : rawTrack === 'Sciences'
        ? 'Sciences'
        : undefined
    : undefined;
  const rawStream = typeof input.stream === 'string' ? input.stream.trim().slice(0, 50) : '';

  if (isALevel && !aLevelTrack) {
    return { error: 'Please select Arts or Sciences for A-Level (S.5 / S.6).' };
  }
  if (!isALevel && !rawStream) {
    return { error: 'Please enter the class section manually.' };
  }

  const stream = isALevel
    ? rawStream && rawStream.toLowerCase() !== aLevelTrack!.toLowerCase()
      ? `${aLevelTrack} · ${rawStream}`
      : aLevelTrack!
    : rawStream;
  const className = `${classLevel} ${stream}`;
  return { academicLevel, aLevelTrack, classLevel, stream, className };
}

function requireDirectorAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const db = loadDatabase();
  if (!verifySessionToken(token, db)) {
    res.status(401).json({ error: 'Director passkey verification required.' });
    return;
  }
  next();
}

function loadDatabase(): SchoolDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as SchoolDatabase;
    const initial = createInitialDatabase();
    const defaults = initial.schoolProfile;
    parsed.schoolProfile = {
      ...defaults,
      ...parsed.schoolProfile,
      academicYear: Number(parsed.schoolProfile?.academicYear) || defaults.academicYear,
      termChoice: parsed.schoolProfile?.termChoice || defaults.termChoice,
      termStartDate: parsed.schoolProfile?.termStartDate || defaults.termStartDate,
      termEndDate: parsed.schoolProfile?.termEndDate || defaults.termEndDate,
      activeDate: parsed.schoolProfile?.activeDate || defaults.activeDate,
    };
    if (!Array.isArray(parsed.classEnrollments)) {
      parsed.classEnrollments = initial.classEnrollments;
    }
    if (!Array.isArray(parsed.students)) {
      parsed.students = [];
    }
    if (!Array.isArray(parsed.attendanceEntries)) {
      parsed.attendanceEntries = [];
    }
    if (!Array.isArray(parsed.classAttendanceReports)) {
      parsed.classAttendanceReports = [];
    }
    if (!Array.isArray(parsed.classLeaderKeys)) {
      parsed.classLeaderKeys = [];
    } else {
      parsed.classLeaderKeys = parsed.classLeaderKeys.map((k) => ({
        ...k,
        passkeyClaimed:
          typeof k.passkeyClaimed === 'boolean' ? k.passkeyClaimed : Boolean(k.passkeyRecord),
      }));
    }
    if (Array.isArray(parsed.teachers)) {
      parsed.teachers = parsed.teachers.map((t) => ({
        ...t,
        totalPeriodsAllocated:
          typeof t.totalPeriodsAllocated === 'number' && t.totalPeriodsAllocated > 0
            ? t.totalPeriodsAllocated
            : t.lessonsScheduled,
        periodsCovered:
          typeof t.periodsCovered === 'number' && t.periodsCovered >= 0
            ? t.periodsCovered
            : t.lessonsTaught,
      }));
    }
    return parsed;
  } catch {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

function saveDatabase(db: SchoolDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
}

function sanitizeDbForClient(
  db: SchoolDatabase
): Omit<SchoolDatabase, 'passkeyRecord' | 'classLeaderKeys'> {
  const { passkeyRecord: _ignored, classLeaderKeys, ...safeDb } = db;
  return {
    ...safeDb,
    classLeaderKeySummaries: (classLeaderKeys || []).map(toClassLeaderSummary),
  };
}

function formatRuleMessage(
  template: string,
  teacher: Teacher,
  currentWeek: number
): string {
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

async function startServer() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '4mb' }));

  // Public school identity + passkey configuration check (zero sensitive data)
  app.get('/api/public/school', (_req, res) => {
    const db = loadDatabase();
    const envOverrideActive = (process.env.DIRECTOR_PASSKEY || '').trim().length > 0;
    const activeKeys = (db.classLeaderKeys || []).filter((k) => k.active);
    res.json({
      schoolProfile: db.schoolProfile,
      passkeyConfigured: envOverrideActive || Boolean(db.passkeyRecord),
      envOverrideActive,
      classNames: db.classEnrollments.map((c) => c.className),
      registeredClassKeys: activeKeys.map(toPublicClassKeyOption),
    });
  });

  // Update active Academic Year, Term, Date, and Time from the front-end portal gateway
  app.put('/api/public/session-context', (req, res) => {
    const db = loadDatabase();
    const body = req.body as {
      academicYear?: number;
      termChoice?: string;
      activeDate?: string;
      activeTime?: string;
    };
    const nextYear = Number(body.academicYear) || db.schoolProfile.academicYear;
    const clampedYear = Math.max(2020, Math.min(2040, Math.round(nextYear)));
    const nextTerm =
      typeof body.termChoice === 'string' && body.termChoice.trim()
        ? body.termChoice.trim().slice(0, 40)
        : db.schoolProfile.termChoice;
    const nextDate =
      typeof body.activeDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.activeDate.trim())
        ? body.activeDate.trim()
        : db.schoolProfile.activeDate;
    const nextTime =
      typeof body.activeTime === 'string' && /^\d{2}:\d{2}$/.test(body.activeTime.trim())
        ? body.activeTime.trim()
        : db.schoolProfile.activeTime || '08:00';

    db.schoolProfile = {
      ...db.schoolProfile,
      academicYear: clampedYear,
      termChoice: nextTerm,
      activeDate: nextDate,
      activeTime: nextTime,
      currentTerm: `${nextTerm} · ${clampedYear}`,
    };
    saveDatabase(db);
    res.json({ schoolProfile: db.schoolProfile });
  });

  // Legacy unauthenticated public check-in endpoints are locked down to require per-class passkey authentication
  app.post('/api/public/student-checkin', (_req, res) => {
    res.status(401).json({
      error: 'Student leader class passkey verification is required to submit attendance.',
    });
  });

  app.post('/api/public/class-attendance-report', (_req, res) => {
    res.status(401).json({
      error: 'Class leader passkey verification is required to submit class attendance.',
    });
  });

  // Student Leader Self-Registration (no DOS passkey or DOS code required; locks class once claimed)
  app.post('/api/student-leader/register', (req, res) => {
    if (!checkAuthRateLimit(req, 'student-register')) {
      res.status(429).json({ error: 'Too many registration attempts. Please wait a few minutes and try again.' });
      return;
    }
    const db = loadDatabase();
    const body = req.body as {
      academicLevel?: string;
      aLevelTrack?: string;
      classLevel?: string;
      stream?: string;
      leaderName?: string;
      passkey?: string;
      confirmPasskey?: string;
    };

    const spec = normalizeClassSpec(body);
    if (spec.error || !spec.academicLevel || !spec.classLevel || !spec.stream || !spec.className) {
      res.status(400).json({ error: spec.error || 'Valid class and section are required.' });
      return;
    }

    const leaderName =
      typeof body.leaderName === 'string' && body.leaderName.trim()
        ? body.leaderName.trim().slice(0, 100)
        : '';
    if (!leaderName) {
      res.status(400).json({ error: 'Please enter your student leader name.' });
      return;
    }

    const cleanPasskey = typeof body.passkey === 'string' ? body.passkey.trim() : '';
    if (cleanPasskey.length < 4) {
      res.status(400).json({ error: 'Your class passkey must be at least 4 characters long.' });
      return;
    }
    if (typeof body.confirmPasskey === 'string' && body.confirmPasskey.trim() !== cleanPasskey) {
      res.status(400).json({ error: 'Passkey confirmation does not match.' });
      return;
    }

    const keys = db.classLeaderKeys || [];
    const existing = keys.find(
      (k) => k.className.toLowerCase() === spec.className!.toLowerCase()
    );
    if (existing) {
      res.status(409).json({
        error: `A private passkey is already set for ${existing.className}. Switch to "Sign In with Class Passkey" to unlock it.`,
      });
      return;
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
      passkeyRecord: hashPasskey(cleanPasskey),
      passkeyClaimed: true,
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    db.classLeaderKeys = [record, ...keys];
    saveDatabase(db);

    const token = issueStudentLeaderToken(record);
    res.status(201).json({
      token,
      classAccess: toClassLeaderSummary(record),
      reports: getClassScopedReports(db, record.className),
      registeredClassKeys: db.classLeaderKeys.filter((k) => k.active).map(toPublicClassKeyOption),
    });
  });

  // Student Leader First-Time Private Passkey Claim (for DOS reset codes)
  app.post('/api/student-leader/claim-passkey', (req, res) => {
    if (!checkAuthRateLimit(req, 'student-claim')) {
      res.status(429).json({ error: 'Too many setup attempts. Please wait a few minutes and try again.' });
      return;
    }
    const db = loadDatabase();
    const { classKeyId, className, activationCode, newPasskey, confirmPasskey } = req.body as {
      classKeyId?: string;
      className?: string;
      activationCode?: string;
      newPasskey?: string;
      confirmPasskey?: string;
    };

    const keys = db.classLeaderKeys || [];
    const targetKey = classKeyId
      ? keys.find((k) => k.id === classKeyId)
      : className
        ? keys.find((k) => k.className.toLowerCase() === className.trim().toLowerCase())
        : undefined;

    if (!targetKey) {
      res.status(404).json({ error: 'Selected class slot was not found.' });
      return;
    }
    if (!targetKey.active) {
      res.status(403).json({
        error: `Access for ${targetKey.className} is currently paused by the Director of Studies.`,
      });
      return;
    }
    if (targetKey.passkeyClaimed && targetKey.passkeyRecord) {
      res.status(409).json({
        error: `A private passkey has already been set for ${targetKey.className}. Sign in with your passkey, or ask the DOS for a reset code if forgotten.`,
      });
      return;
    }
    if (!targetKey.activationCodeRecord) {
      res.status(409).json({
        error: `No active setup code is available for ${targetKey.className}. Ask the DOS to issue a reset setup code.`,
      });
      return;
    }

    const normalizedCode = typeof activationCode === 'string' ? normalizeActivationCode(activationCode) : '';
    if (!normalizedCode || !verifyPasskeyAgainstRecord(normalizedCode, targetKey.activationCodeRecord)) {
      res.status(401).json({
        error: `Invalid Class Activation Code for ${targetKey.className}. Check the code given by the DOS.`,
      });
      return;
    }

    const cleanNew = typeof newPasskey === 'string' ? newPasskey.trim() : '';
    if (cleanNew.length < 4) {
      res.status(400).json({ error: 'Your private passkey must be at least 4 characters long.' });
      return;
    }
    if (typeof confirmPasskey === 'string' && confirmPasskey.trim() !== cleanNew) {
      res.status(400).json({ error: 'Passkey confirmation does not match.' });
      return;
    }

    targetKey.passkeyRecord = hashPasskey(cleanNew);
    targetKey.passkeyClaimed = true;
    targetKey.activationCodeRecord = undefined;
    targetKey.updatedAt = targetKey.passkeyRecord.updatedAt;
    saveDatabase(db);

    const token = issueStudentLeaderToken(targetKey);
    res.status(201).json({
      token,
      classAccess: toClassLeaderSummary(targetKey),
      reports: getClassScopedReports(db, targetKey.className),
    });
  });

  // Student Leader Per-Class Passkey Unlock (strictly scoped to one class only)
  app.post('/api/student-leader/unlock', (req, res) => {
    if (!checkAuthRateLimit(req, 'student-unlock')) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
      return;
    }
    const db = loadDatabase();
    const { classKeyId, className, passkey } = req.body as {
      classKeyId?: string;
      className?: string;
      passkey?: string;
    };
    const cleanPasskey = typeof passkey === 'string' ? passkey.trim() : '';
    if (!cleanPasskey) {
      res.status(400).json({ error: 'Please enter your private class passkey.' });
      return;
    }

    const keys = db.classLeaderKeys || [];
    const targetKey = classKeyId
      ? keys.find((k) => k.id === classKeyId)
      : className
        ? keys.find((k) => k.className.toLowerCase() === className.trim().toLowerCase())
        : undefined;

    if (!targetKey) {
      res.status(404).json({ error: 'Selected class profile was not found.' });
      return;
    }
    if (!targetKey.active) {
      res.status(403).json({
        error: `Access for ${targetKey.className} is currently paused by the Director of Studies.`,
      });
      return;
    }
    if (!targetKey.passkeyClaimed || !targetKey.passkeyRecord) {
      res.status(403).json({
        error: `${targetKey.className} requires first-time setup. Use your Class Activation Code to set your own private passkey.`,
      });
      return;
    }
    if (!verifyPasskeyAgainstRecord(cleanPasskey, targetKey.passkeyRecord)) {
      res.status(401).json({ error: `Invalid passkey for ${targetKey.className}.` });
      return;
    }

    const token = issueStudentLeaderToken(targetKey);
    res.json({
      token,
      classAccess: toClassLeaderSummary(targetKey),
      reports: getClassScopedReports(db, targetKey.className),
    });
  });

  app.post('/api/student-leader/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) revokedTokens.add(token);
    res.json({ ok: true });
  });

  app.get('/api/student-leader/reports', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const db = loadDatabase();
    const keyRecord = verifyStudentLeaderToken(token, db);
    if (!keyRecord) {
      res.status(401).json({ error: 'Valid class student leader passkey session required.' });
      return;
    }
    const requestedClass = typeof req.query.className === 'string' ? req.query.className.trim() : '';
    if (requestedClass && requestedClass.toLowerCase() !== keyRecord.className.toLowerCase()) {
      res.status(403).json({
        error: `Access denied: your passkey only allows viewing ${keyRecord.className}.`,
      });
      return;
    }
    res.json({
      classAccess: toClassLeaderSummary(keyRecord),
      reports: getClassScopedReports(db, keyRecord.className),
    });
  });

  app.post('/api/student-leader/class-attendance-report', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const db = loadDatabase();
    const keyRecord = verifyStudentLeaderToken(token, db);
    if (!keyRecord) {
      res.status(401).json({ error: 'Valid class student leader passkey session required.' });
      return;
    }

    const body = req.body as {
      classKeyId?: string;
      className?: string;
      classLevel?: string;
      totalEnrolled?: number;
      studentsPresent?: number;
      studentsAbsent?: number;
      date?: string;
      time?: string;
      academicYear?: number;
      termChoice?: string;
      subject?: string;
      studentLeaderName?: string;
      absentNamesNote?: string;
    };

    if (
      (typeof body.classKeyId === 'string' && body.classKeyId && body.classKeyId !== keyRecord.id) ||
      (typeof body.className === 'string' &&
        body.className.trim() &&
        body.className.trim().toLowerCase() !== keyRecord.className.toLowerCase()) ||
      (typeof body.classLevel === 'string' &&
        body.classLevel.trim() &&
        body.classLevel.trim().toLowerCase() !== keyRecord.classLevel.toLowerCase())
    ) {
      res.status(403).json({
        error: `Access denied: this passkey can only submit attendance for ${keyRecord.className}.`,
      });
      return;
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
      res.status(400).json({ error: 'Please enter valid enrollment, present, and absent student counts.' });
      return;
    }

    if (studentsPresent + studentsAbsent > totalEnrolled) {
      res.status(400).json({
        error: `Present (${studentsPresent}) + Absent (${studentsAbsent}) cannot exceed total enrollment (${totalEnrolled}).`,
      });
      return;
    }

    const studentLeaderName =
      typeof body.studentLeaderName === 'string' && body.studentLeaderName.trim()
        ? body.studentLeaderName.trim().slice(0, 100)
        : keyRecord.leaderName;
    const date =
      typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
        ? body.date.trim()
        : db.schoolProfile.activeDate || new Date().toISOString().slice(0, 10);
    const time =
      typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time.trim())
        ? body.time.trim()
        : db.schoolProfile.activeTime || new Date().toTimeString().slice(0, 5);
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 80)
        : 'Daily Class Roll';
    const absentNamesNote =
      typeof body.absentNamesNote === 'string' ? body.absentNamesNote.trim().slice(0, 300) : '';
    const year = Number(body.academicYear) || db.schoolProfile.academicYear;
    const term =
      typeof body.termChoice === 'string' && body.termChoice.trim()
        ? body.termChoice.trim().slice(0, 40)
        : db.schoolProfile.termChoice;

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

    saveDatabase(db);
    res.status(201).json({
      ok: true,
      confirmationId: report.id,
      report,
      academicLevel: report.academicLevel,
      aLevelTrack: report.aLevelTrack,
      className: report.className,
      totalEnrolled: report.totalEnrolled,
      studentsPresent: report.studentsPresent,
      studentsAbsent: report.studentsAbsent,
      date: report.date,
      time: report.time,
      studentLeaderName: report.studentLeaderName,
      reports: getClassScopedReports(db, keyRecord.className),
    });
  });

  // Public Student Leader Passkey Change directly from front gateway (verifies current class passkey)
  app.post('/api/student-leader/change-passkey-public', (req, res) => {
    if (!checkAuthRateLimit(req, 'student-change-public')) {
      res.status(429).json({ error: 'Too many passkey update attempts. Please wait a few minutes.' });
      return;
    }
    const db = loadDatabase();
    const { classKeyId, currentPasskey, newPasskey, confirmPasskey } = req.body as {
      classKeyId?: string;
      currentPasskey?: string;
      newPasskey?: string;
      confirmPasskey?: string;
    };
    const keys = db.classLeaderKeys || [];
    const targetKey = keys.find((k) => k.id === classKeyId);
    if (!targetKey || !targetKey.passkeyRecord) {
      res.status(404).json({ error: 'Selected class passkey profile was not found.' });
      return;
    }
    const cleanCurrent = typeof currentPasskey === 'string' ? currentPasskey.trim() : '';
    if (!cleanCurrent || !verifyPasskeyAgainstRecord(cleanCurrent, targetKey.passkeyRecord)) {
      res.status(401).json({ error: `Current passkey for ${targetKey.className} is incorrect.` });
      return;
    }
    const cleanNew = typeof newPasskey === 'string' ? newPasskey.trim() : '';
    if (cleanNew.length < 4) {
      res.status(400).json({ error: 'New class passkey must be at least 4 characters long.' });
      return;
    }
    if (typeof confirmPasskey === 'string' && confirmPasskey.trim() !== cleanNew) {
      res.status(400).json({ error: 'New passkey confirmation does not match.' });
      return;
    }
    if (cleanNew === cleanCurrent) {
      res.status(400).json({ error: 'New passkey must be different from your current passkey.' });
      return;
    }

    targetKey.passkeyRecord = hashPasskey(cleanNew);
    targetKey.passkeyClaimed = true;
    targetKey.activationCodeRecord = undefined;
    targetKey.updatedAt = targetKey.passkeyRecord.updatedAt;
    saveDatabase(db);
    res.json({ ok: true, className: targetKey.className });
  });

  app.post('/api/student-leader/change-passkey', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const db = loadDatabase();
    const keyRecord = verifyStudentLeaderToken(token, db);
    if (!keyRecord) {
      res.status(401).json({ error: 'Valid class student leader passkey session required.' });
      return;
    }

    const { currentPasskey, newPasskey, confirmPasskey } = req.body as {
      currentPasskey?: string;
      newPasskey?: string;
      confirmPasskey?: string;
    };
    const cleanCurrent = typeof currentPasskey === 'string' ? currentPasskey.trim() : '';
    if (!keyRecord.passkeyRecord || !cleanCurrent || !verifyPasskeyAgainstRecord(cleanCurrent, keyRecord.passkeyRecord)) {
      res.status(401).json({ error: 'Current class passkey is incorrect.' });
      return;
    }
    const cleanNew = typeof newPasskey === 'string' ? newPasskey.trim() : '';
    if (cleanNew.length < 4) {
      res.status(400).json({ error: 'New class passkey must be at least 4 characters long.' });
      return;
    }
    if (typeof confirmPasskey === 'string' && confirmPasskey.trim() !== cleanNew) {
      res.status(400).json({ error: 'New passkey confirmation does not match.' });
      return;
    }
    if (cleanNew === cleanCurrent) {
      res.status(400).json({ error: 'New passkey must be different from your current passkey.' });
      return;
    }

    revokedTokens.add(token);
    keyRecord.passkeyRecord = hashPasskey(cleanNew);
    keyRecord.passkeyClaimed = true;
    keyRecord.activationCodeRecord = undefined;
    keyRecord.updatedAt = keyRecord.passkeyRecord.updatedAt;
    saveDatabase(db);
    const nextToken = issueStudentLeaderToken(keyRecord);
    res.json({ ok: true, token: nextToken });
  });

  // First-run passkey claim (atomically locks once claimed or if env passkey exists)
  app.post('/api/auth/setup', (req, res) => {
    const db = loadDatabase();
    const envOverrideActive = (process.env.DIRECTOR_PASSKEY || '').trim().length > 0;
    if (envOverrideActive || db.passkeyRecord) {
      res.status(409).json({ error: 'Director passkey is already configured. Please unlock using your passkey.' });
      return;
    }
    const { passkey, directorName } = req.body as { passkey?: string; directorName?: string };
    const cleanPasskey = typeof passkey === 'string' ? passkey.trim() : '';
    if (cleanPasskey.length < 4) {
      res.status(400).json({ error: 'Passkey must be at least 4 characters long.' });
      return;
    }

    db.passkeyRecord = hashPasskey(cleanPasskey);
    if (typeof directorName === 'string' && directorName.trim()) {
      db.schoolProfile.directorName = directorName.trim();
    }
    saveDatabase(db);

    const token = issueSessionToken(db);
    res.status(201).json({ token, directorName: db.schoolProfile.directorName });
  });

  // Unlock portal with Director Passkey
  app.post('/api/auth/unlock', (req, res) => {
    if (!checkAuthRateLimit(req, 'dos-unlock')) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
      return;
    }
    const db = loadDatabase();
    const { passkey } = req.body as { passkey?: string };
    const cleanPasskey = typeof passkey === 'string' ? passkey.trim() : '';
    if (!cleanPasskey) {
      res.status(400).json({ error: 'Please enter the Director of Studies passkey.' });
      return;
    }
    if (!verifyDirectorPasskey(cleanPasskey, db)) {
      res.status(401).json({ error: 'Invalid Director passkey. Please verify and try again.' });
      return;
    }
    const token = issueSessionToken(db);
    res.json({ token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) revokedTokens.add(token);
    res.json({ ok: true });
  });

  // Protected Director of Studies routes (student leader routes enforce their own per-class token verification)
  app.use('/api', (req, res, next) => {
    if (
      req.path.startsWith('/public/') ||
      req.path.startsWith('/auth/setup') ||
      req.path.startsWith('/auth/unlock') ||
      req.path.startsWith('/auth/logout') ||
      req.path.startsWith('/student-leader/')
    ) {
      next();
      return;
    }
    requireDirectorAuth(req, res, next);
  });

  app.post('/api/auth/change-passkey', (req, res) => {
    const db = loadDatabase();
    const { currentPasskey, newPasskey, confirmPasskey } = req.body as {
      currentPasskey?: string;
      newPasskey?: string;
      confirmPasskey?: string;
    };
    const cleanCurrent = typeof currentPasskey === 'string' ? currentPasskey.trim() : '';
    if (!cleanCurrent || !verifyDirectorPasskey(cleanCurrent, db)) {
      res.status(401).json({ error: 'Current passkey is incorrect.' });
      return;
    }
    const cleanNew = typeof newPasskey === 'string' ? newPasskey.trim() : '';
    if (cleanNew.length < 4) {
      res.status(400).json({ error: 'New passkey must be at least 4 characters long.' });
      return;
    }
    if (typeof confirmPasskey === 'string' && confirmPasskey.trim() !== cleanNew) {
      res.status(400).json({ error: 'New passkey confirmation does not match.' });
      return;
    }
    if (cleanNew === cleanCurrent) {
      res.status(400).json({ error: 'New passkey must be different from your current passkey.' });
      return;
    }

    const oldHeader = req.headers.authorization || '';
    const oldToken = oldHeader.startsWith('Bearer ') ? oldHeader.slice(7).trim() : '';
    if (oldToken) revokedTokens.add(oldToken);

    db.passkeyRecord = hashPasskey(cleanNew);
    saveDatabase(db);
    const token = issueSessionToken(db);
    res.json({ ok: true, token });
  });

  app.get('/api/bootstrap', (_req, res) => {
    const db = loadDatabase();
    res.json(sanitizeDbForClient(db));
  });

  app.put('/api/school-profile', (req, res) => {
    const db = loadDatabase();
    const updates = req.body as Partial<SchoolDatabase['schoolProfile']>;
    const nextYear = Number(updates.academicYear) || db.schoolProfile.academicYear || 2026;
    const nextTerm =
      typeof updates.termChoice === 'string' && updates.termChoice.trim()
        ? updates.termChoice.trim()
        : db.schoolProfile.termChoice || 'Term III';
    const nextWeek = Number(updates.currentWeek) || db.schoolProfile.currentWeek || 1;
    db.schoolProfile = {
      ...db.schoolProfile,
      ...updates,
      academicYear: nextYear,
      termChoice: nextTerm,
      currentWeek: Math.max(1, Math.min(20, nextWeek)),
      currentTerm: `${nextTerm} · ${nextYear}`,
    };
    saveDatabase(db);
    res.json(db.schoolProfile);
  });

  // Manual Teacher Entry & Management
  app.post('/api/teachers', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as Partial<Teacher>;
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Teacher full name is required.' });
      return;
    }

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
      lessonsTaught: Math.max(
        0,
        Number(payload.lessonsTaught ?? payload.lessonsScheduled ?? 20)
      ),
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

    db.teachers.push(teacher);
    db.schoolProfile.teachingStaffCount = db.teachers.length;
    const autoGenerated = evaluateAutomatedFeedbackForTeacher(db, teacher);
    saveDatabase(db);
    res.status(201).json({ teacher, teachingStaffCount: db.teachers.length, autoGenerated });
  });

  app.patch('/api/teachers/:id', (req, res) => {
    const db = loadDatabase();
    const teacher = db.teachers.find((t) => t.id === req.params.id);
    if (!teacher) {
      res.status(404).json({ error: 'Teacher not found.' });
      return;
    }
    const { id: _ignoreId, ...updates } = req.body as Partial<Teacher>;
    if (updates.totalPeriodsAllocated !== undefined) {
      updates.totalPeriodsAllocated = Math.max(
        1,
        Math.round(Number(updates.totalPeriodsAllocated) || 1)
      );
    }
    if (updates.periodsCovered !== undefined) {
      updates.periodsCovered = Math.max(0, Math.round(Number(updates.periodsCovered) || 0));
    }
    Object.assign(teacher, updates);
    const autoGenerated = evaluateAutomatedFeedbackForTeacher(db, teacher);
    saveDatabase(db);
    res.json({ teacher, autoGenerated });
  });

  app.delete('/api/teachers/:id', (req, res) => {
    const db = loadDatabase();
    const exists = db.teachers.some((t) => t.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Teacher not found.' });
      return;
    }
    db.teachers = db.teachers.filter((t) => t.id !== req.params.id);
    db.observations = db.observations.filter((o) => o.teacherId !== req.params.id);
    db.classroomRecords = db.classroomRecords.filter((r) => r.teacherId !== req.params.id);
    db.feedbackDispatches = db.feedbackDispatches.filter((f) => f.teacherId !== req.params.id);
    db.messages = db.messages.filter((m) => m.threadId !== req.params.id);
    db.schoolProfile.teachingStaffCount = db.teachers.length;
    saveDatabase(db);
    res.json({ ok: true, teachingStaffCount: db.teachers.length });
  });

  app.post('/api/observations', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as Partial<Observation>;
    const teacher = db.teachers.find((t) => t.id === payload.teacherId);
    if (!teacher) {
      res.status(400).json({ error: 'Please add and select a teacher first.' });
      return;
    }

    const pedagogicalScore = Math.max(0, Math.min(100, Number(payload.pedagogicalScore) || 80));
    const learnerEngagementScore = Math.max(
      0,
      Math.min(100, Number(payload.learnerEngagementScore) || 80)
    );

    const newObs: Observation = {
      id: `obs-${Date.now()}`,
      teacherId: teacher.id,
      teacherName: teacher.name,
      department: teacher.department,
      classStream: String(payload.classStream || teacher.classes[0] || 'S.1'),
      subject: String(payload.subject || teacher.subjects[0] || 'General'),
      academicYear: Number(payload.academicYear) || db.schoolProfile.academicYear,
      termChoice: String(payload.termChoice || db.schoolProfile.termChoice),
      date: String(payload.date || db.schoolProfile.activeDate || new Date().toISOString().slice(0, 10)),
      weekNumber: Number(payload.weekNumber) || db.schoolProfile.currentWeek,
      lessonTopic: String(payload.lessonTopic || 'Scheduled Syllabus Lesson'),
      pedagogicalScore,
      learnerEngagementScore,
      syllabusPace: payload.syllabusPace || 'On Track',
      strengths: String(payload.strengths || 'Clear instructional delivery.'),
      areasForImprovement: String(payload.areasForImprovement || 'Continue regular learner checks.'),
      observedBy: db.schoolProfile.directorName,
    };

    db.observations.unshift(newObs);

    const teacherObs = db.observations.filter((o) => o.teacherId === teacher.id);
    const avg = Math.round(
      teacherObs.reduce((acc, o) => acc + (o.pedagogicalScore + o.learnerEngagementScore) / 2, 0) /
        teacherObs.length
    );
    teacher.observationAvg = avg;
    teacher.lastObservedDate = newObs.date;

    const autoGenerated = evaluateAutomatedFeedbackForTeacher(db, teacher);
    saveDatabase(db);

    res.status(201).json({ observation: newObs, teacher, autoGenerated });
  });

  app.post('/api/classroom-records', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as Partial<ClassroomRecord>;
    const teacher = db.teachers.find((t) => t.id === payload.teacherId);
    if (!teacher) {
      res.status(400).json({ error: 'Please select a teacher for this classroom assessment.' });
      return;
    }

    const record: ClassroomRecord = {
      id: `cr-${Date.now()}`,
      stream: String(payload.stream || teacher.classes[0] || 'S.1'),
      subject: String(payload.subject || teacher.subjects[0]),
      department: teacher.department,
      teacherId: teacher.id,
      teacherName: teacher.name,
      assessmentType: payload.assessmentType || 'MOT',
      academicYear: Number(payload.academicYear) || db.schoolProfile.academicYear,
      termChoice: String(payload.termChoice || db.schoolProfile.termChoice),
      date: String(payload.date || db.schoolProfile.activeDate || new Date().toISOString().slice(0, 10)),
      enrolledCount: Number(payload.enrolledCount) || 65,
      attendancePct: Math.max(0, Math.min(100, Number(payload.attendancePct) || 92)),
      meanScore: Math.max(0, Math.min(100, Number(payload.meanScore) || 68)),
      passRatePct: Math.max(0, Math.min(100, Number(payload.passRatePct) || 75)),
      distinctionCount: Number(payload.distinctionCount) || 0,
      needsSupportCount: Number(payload.needsSupportCount) || 0,
      keyTopicNote: String(payload.keyTopicNote || 'Assessment completed and logged.'),
    };

    db.classroomRecords.unshift(record);

    const teacherRecords = db.classroomRecords.filter((r) => r.teacherId === teacher.id);
    teacher.studentPassRate = Math.round(
      teacherRecords.reduce((acc, r) => acc + r.passRatePct, 0) / teacherRecords.length
    );

    const autoGenerated = evaluateAutomatedFeedbackForTeacher(db, teacher);
    saveDatabase(db);
    res.status(201).json({ record, teacher, autoGenerated });
  });

  app.post('/api/weekly-summaries/compile', (req, res) => {
    const db = loadDatabase();
    const {
      academicYear,
      termChoice,
      weekNumber,
      startDate,
      endDate,
      dateRange,
      directorRemarks,
      status,
    } = req.body as {
      academicYear?: number;
      termChoice?: string;
      weekNumber?: number;
      startDate?: string;
      endDate?: string;
      dateRange?: string;
      directorRemarks?: string;
      status?: 'Draft' | 'Published';
    };

    const yr = Number(academicYear) || db.schoolProfile.academicYear;
    const term = String(termChoice || db.schoolProfile.termChoice);
    const wk = Number(weekNumber) || db.schoolProfile.currentWeek;

    // Build exact 5-day learning cycle window (5 school weekdays: Day 1..Day 5)
    const parseIso = (iso?: string): Date | null => {
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
      const d = new Date(`${iso}T12:00:00Z`);
      return Number.isNaN(d.getTime()) ? null : d;
    };
    const formatIso = (d: Date): string => d.toISOString().slice(0, 10);
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const learningDates: string[] = [];
    const parsedStart = parseIso(startDate);
    const parsedEnd = parseIso(endDate);

    if (parsedStart) {
      const cursor = new Date(parsedStart.getTime());
      while (learningDates.length < 5) {
        const day = cursor.getUTCDay();
        if (day !== 0 && day !== 6) {
          learningDates.push(formatIso(cursor));
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    } else if (parsedEnd) {
      const cursor = new Date(parsedEnd.getTime());
      while (learningDates.length < 5) {
        const day = cursor.getUTCDay();
        if (day !== 0 && day !== 6) {
          learningDates.unshift(formatIso(cursor));
        }
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      }
    } else {
      const anchor = parseIso(db.schoolProfile.activeDate) || new Date();
      const cursor = new Date(anchor.getTime());
      while (learningDates.length < 5) {
        const day = cursor.getUTCDay();
        if (day !== 0 && day !== 6) {
          learningDates.unshift(formatIso(cursor));
        }
        cursor.setUTCDate(cursor.getUTCDate() - 1);
      }
    }

    const cycleStartDate = learningDates[0];
    const cycleEndDate = learningDates[learningDates.length - 1];
    const learningDateSet = new Set(learningDates);

    const totalScheduled = db.teachers.reduce((s, t) => s + t.lessonsScheduled, 0);
    const totalTaught = db.teachers.reduce((s, t) => s + t.lessonsTaught, 0);
    const lessonsCompletionPct =
      totalScheduled > 0 ? Number(((totalTaught / totalScheduled) * 100).toFixed(1)) : 0;
    const avgSyllabusPct =
      db.teachers.length > 0
        ? Number(
            (db.teachers.reduce((s, t) => s + t.syllabusActualPct, 0) / db.teachers.length).toFixed(1)
          )
        : 0;
    const avgObservationScore =
      db.teachers.length > 0
        ? Number(
            (db.teachers.reduce((s, t) => s + t.observationAvg, 0) / db.teachers.length).toFixed(1)
          )
        : 0;

    const windowRecords = db.classroomRecords.filter((r) => learningDateSet.has(r.date));
    const relevantRecords =
      windowRecords.length > 0
        ? windowRecords
        : db.classroomRecords.filter(
            (r) => (!r.academicYear || r.academicYear === yr) && (!r.termChoice || r.termChoice === term)
          );
    const recordsToAverage = relevantRecords.length > 0 ? relevantRecords : db.classroomRecords;
    const avgClassPassRate =
      recordsToAverage.length > 0
        ? Number(
            (
              recordsToAverage.reduce((s, r) => s + r.passRatePct, 0) /
              recordsToAverage.length
            ).toFixed(1)
          )
        : 0;

    const windowObservations = db.observations.filter((o) => learningDateSet.has(o.date));
    const weekObs =
      windowObservations.length > 0
        ? windowObservations
        : db.observations.filter(
            (o) =>
              o.weekNumber === wk &&
              (!o.academicYear || o.academicYear === yr) &&
              (!o.termChoice || o.termChoice === term)
          );

    const windowClassReports = db.classAttendanceReports.filter((r) => learningDateSet.has(r.date));
    const reportsForSummary =
      windowClassReports.length > 0
        ? windowClassReports
        : db.classAttendanceReports.filter(
            (r) => (!r.academicYear || r.academicYear === yr) && (!r.termChoice || r.termChoice === term)
          );

    const dailyBreakdown: WeeklyDailyBreakdown[] = learningDates.map((dt, index) => {
      const obsCount = db.observations.filter((o) => o.date === dt).length;
      const assCount = db.classroomRecords.filter((r) => r.date === dt).length;
      const dayReports = db.classAttendanceReports.filter((r) => r.date === dt);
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

    // Group class attendance snapshot by className across the 5-day cycle
    const byClass = new Map<string, ClassAttendanceReport[]>();
    for (const rep of reportsForSummary) {
      const key = rep.className;
      const arr = byClass.get(key) || [];
      arr.push(rep);
      byClass.set(key, arr);
    }
    const classAttendanceSnapshot: WeeklyClassAttendanceSnapshot[] = Array.from(byClass.entries()).map(
      ([className, list]) => {
        const latest = list[0];
        const avgPresent = Math.round(
          list.reduce((s, r) => s + r.studentsPresent, 0) / list.length
        );
        const avgAbsent = Math.round(
          list.reduce((s, r) => s + r.studentsAbsent, 0) / list.length
        );
        const totalEnrolled = Math.max(...list.map((r) => r.totalEnrolled));
        const pct =
          totalEnrolled > 0 ? Math.min(100, Math.round((avgPresent / totalEnrolled) * 100)) : 0;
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

    const teacherSnapshot: WeeklyTeacherSnapshot[] = db.teachers.map((t) => {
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

    const topTeachers = [...db.teachers]
      .sort((a, b) => b.observationAvg - a.observationAvg)
      .slice(0, 2)
      .map((t) => `${t.name} (${t.department}, ${t.observationAvg}% obs)`)
      .join(' and ');

    const laggingTeachers = db.teachers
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

    const computedRange = dateRange || `${cycleStartDate} to ${cycleEndDate}`;

    const summary: WeeklySummary = {
      id: `ws-${Date.now()}`,
      academicYear: yr,
      termChoice: term,
      weekNumber: wk,
      weekLabel: `${term} · ${yr} · Week ${wk} (5 Learning Days)`,
      dateRange: computedRange,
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
      observationsConducted: weekObs.length || db.observations.length,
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
          .join(' | ') ||
        'All monitored teachers and classes are within target supervision thresholds.',
      directorRemarks:
        directorRemarks ||
        'Heads of Department to verify weekly remedial rosters, class attendance logs, and strict scheme-of-work adherence for the next 5-day learning cycle.',
      status: status || 'Draft',
      compiledAt: new Date().toISOString(),
    };

    db.weeklySummaries.unshift(summary);
    saveDatabase(db);
    res.status(201).json(summary);
  });

  app.patch('/api/weekly-summaries/:id', (req, res) => {
    const db = loadDatabase();
    const summary = db.weeklySummaries.find((w) => w.id === req.params.id);
    if (!summary) {
      res.status(404).json({ error: 'Weekly summary not found.' });
      return;
    }
    Object.assign(summary, req.body);
    saveDatabase(db);
    res.json(summary);
  });

  app.post('/api/feedback/scan', (_req, res) => {
    const db = loadDatabase();
    const generated: FeedbackDispatch[] = [];
    for (const teacher of db.teachers) {
      generated.push(...evaluateAutomatedFeedbackForTeacher(db, teacher));
    }
    saveDatabase(db);
    res.json({ generated, dispatches: db.feedbackDispatches, messages: db.messages });
  });

  app.patch('/api/feedback/rules/:id', (req, res) => {
    const db = loadDatabase();
    const rule = db.feedbackRules.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Rule not found.' });
      return;
    }
    Object.assign(rule, req.body);
    saveDatabase(db);
    res.json(rule);
  });

  app.post('/api/feedback/dispatches/:id/send', (req, res) => {
    const db = loadDatabase();
    const dispatch = db.feedbackDispatches.find((f) => f.id === req.params.id);
    if (!dispatch) {
      res.status(404).json({ error: 'Feedback item not found.' });
      return;
    }
    if (typeof req.body?.message === 'string' && req.body.message.trim()) {
      dispatch.message = req.body.message.trim();
    }
    const now = new Date().toISOString();
    dispatch.status = 'Sent';
    dispatch.sentAt = now;

    const newMessage: FacultyMessage = {
      id: `msg-${Date.now()}`,
      threadId: dispatch.teacherId,
      senderRole: 'dos',
      senderName: `${db.schoolProfile.directorName} (DOS)`,
      body: dispatch.message,
      timestamp: now,
      contextLabel: `Automated Feedback · ${dispatch.ruleName}`,
      read: true,
    };
    db.messages.push(newMessage);
    saveDatabase(db);
    res.json({ dispatch, message: newMessage });
  });

  app.patch('/api/feedback/dispatches/:id/acknowledge', (req, res) => {
    const db = loadDatabase();
    const dispatch = db.feedbackDispatches.find((f) => f.id === req.params.id);
    if (!dispatch) {
      res.status(404).json({ error: 'Feedback item not found.' });
      return;
    }
    dispatch.status = 'Acknowledged';
    saveDatabase(db);
    res.json(dispatch);
  });

  app.post('/api/messages', (req, res) => {
    const db = loadDatabase();
    const { threadId, body, contextLabel, senderRole, senderName } = req.body as Partial<FacultyMessage>;
    if (!threadId || !body?.trim()) {
      res.status(400).json({ error: 'Recipient and message body are required.' });
      return;
    }

    const msg: FacultyMessage = {
      id: `msg-${Date.now()}`,
      threadId,
      senderRole: senderRole || 'dos',
      senderName: senderName || `${db.schoolProfile.directorName} (DOS)`,
      body: body.trim(),
      timestamp: new Date().toISOString(),
      contextLabel: contextLabel || undefined,
      read: true,
    };
    db.messages.push(msg);
    saveDatabase(db);
    res.status(201).json(msg);
  });

  app.post('/api/messages/thread/:threadId/read', (req, res) => {
    const db = loadDatabase();
    for (const m of db.messages) {
      if (m.threadId === req.params.threadId) {
        m.read = true;
      }
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/reports', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as Partial<CustomReport>;
    const report: CustomReport = {
      id: `rep-${Date.now()}`,
      title: String(payload.title || 'Custom Academic Analytics Report'),
      academicYear: payload.academicYear ?? db.schoolProfile.academicYear,
      termChoice: payload.termChoice ?? db.schoolProfile.termChoice,
      dateFrom: payload.dateFrom || '',
      dateTo: payload.dateTo || '',
      streams:
        Array.isArray(payload.streams) && payload.streams.length > 0
          ? payload.streams
          : ['All Streams'],
      departments:
        Array.isArray(payload.departments) && payload.departments.length > 0
          ? payload.departments
          : ['All Departments'],
      metricFocus: payload.metricFocus || 'overall',
      executiveNotes: String(
        payload.executiveNotes || 'Generated from Director of Studies analytics workspace.'
      ),
      createdAt: new Date().toISOString(),
      createdBy: db.schoolProfile.directorName,
    };
    db.customReports.unshift(report);
    saveDatabase(db);
    res.status(201).json(report);
  });

  // Class Enrollment Management (Total Enrollment per Class)
  app.put('/api/class-enrollments', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as Partial<ClassEnrollment>;
    const className = typeof payload.className === 'string' ? payload.className.trim() : '';
    if (!className) {
      res.status(400).json({ error: 'Class name is required.' });
      return;
    }
    const academicYear = Number(payload.academicYear) || db.schoolProfile.academicYear;
    const termChoice =
      typeof payload.termChoice === 'string' && payload.termChoice.trim()
        ? payload.termChoice.trim()
        : db.schoolProfile.termChoice;
    const totalEnrolled = Math.max(0, Math.round(Number(payload.totalEnrolled) || 0));
    const classTeacher = typeof payload.classTeacher === 'string' ? payload.classTeacher.trim() : '';

    let record = payload.id
      ? db.classEnrollments.find((c) => c.id === payload.id)
      : db.classEnrollments.find((c) => c.className.toLowerCase() === className.toLowerCase());

    if (record) {
      record.className = className;
      record.academicYear = academicYear;
      record.termChoice = termChoice;
      record.totalEnrolled = totalEnrolled;
      record.classTeacher = classTeacher || undefined;
    } else {
      record = {
        id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        className,
        academicYear,
        termChoice,
        totalEnrolled,
        classTeacher: classTeacher || undefined,
      };
      db.classEnrollments.push(record);
    }

    saveDatabase(db);
    res.json(record);
  });

  app.delete('/api/class-enrollments/:id', (req, res) => {
    const db = loadDatabase();
    db.classEnrollments = db.classEnrollments.filter((c) => c.id !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Student Roster Entry (DOS Manual Registration)
  app.post('/api/students', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as Partial<StudentRecord>;
    const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : '';
    const className = typeof payload.className === 'string' ? payload.className.trim() : '';
    if (!fullName || !className) {
      res.status(400).json({ error: 'Student full name and class are required.' });
      return;
    }

    const academicYear = Number(payload.academicYear) || db.schoolProfile.academicYear;
    const termChoice =
      typeof payload.termChoice === 'string' && payload.termChoice.trim()
        ? payload.termChoice.trim()
        : db.schoolProfile.termChoice;
    const rawAdm = typeof payload.admissionNo === 'string' ? payload.admissionNo.trim().toUpperCase() : '';
    const admissionNo =
      rawAdm || `APSS-${academicYear}-${String(db.students.length + 1).padStart(3, '0')}`;

    const student: StudentRecord = {
      id: `stu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      admissionNo,
      fullName,
      className,
      gender: payload.gender === 'Female' ? 'Female' : 'Male',
      guardianPhone: typeof payload.guardianPhone === 'string' ? payload.guardianPhone.trim() : '',
      academicYear,
      termChoice,
      submittedBy: 'dos',
      createdAt: new Date().toISOString(),
    };

    db.students.unshift(student);
    if (!db.classEnrollments.some((c) => c.className.toLowerCase() === className.toLowerCase())) {
      db.classEnrollments.push({
        id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        className,
        academicYear,
        termChoice,
        totalEnrolled: 1,
      });
    }
    saveDatabase(db);
    res.status(201).json({ student, classEnrollments: db.classEnrollments });
  });

  app.delete('/api/students/:id', (req, res) => {
    const db = loadDatabase();
    db.students = db.students.filter((s) => s.id !== req.params.id);
    db.attendanceEntries = db.attendanceEntries.filter((e) => e.studentId !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Student Attendance Monitoring (Single or Batch Roll Call)
  app.post('/api/attendance', (req, res) => {
    const db = loadDatabase();
    const payload = req.body as {
      entries?: Array<{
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
    };

    const items = Array.isArray(payload.entries) ? payload.entries : [payload];
    const now = new Date().toISOString();
    const updatedEntries: StudentAttendanceEntry[] = [];

    for (const item of items) {
      const student = item.studentId ? db.students.find((s) => s.id === item.studentId) : undefined;
      const studentName = student?.fullName || (typeof item.studentName === 'string' ? item.studentName.trim() : '');
      const className = student?.className || (typeof item.className === 'string' ? item.className.trim() : '');
      if (!studentName || !className) continue;

      const date =
        typeof item.date === 'string' && item.date.trim()
          ? item.date.trim()
          : db.schoolProfile.activeDate || now.slice(0, 10);
      const subject =
        typeof item.subject === 'string' && item.subject.trim()
          ? item.subject.trim()
          : 'Daily Class Roll';
      const status: AttendanceStatus =
        item.status === 'Absent' || item.status === 'Late' ? item.status : 'Present';
      const academicYear = Number(item.academicYear) || db.schoolProfile.academicYear;
      const termChoice =
        typeof item.termChoice === 'string' && item.termChoice.trim()
          ? item.termChoice.trim()
          : db.schoolProfile.termChoice;

      const existing = db.attendanceEntries.find(
        (e) =>
          ((student && e.studentId === student.id) ||
            (!student &&
              e.studentName.toLowerCase() === studentName.toLowerCase() &&
              e.className.toLowerCase() === className.toLowerCase())) &&
          e.date === date &&
          (e.subject || 'Daily Class Roll').toLowerCase() === subject.toLowerCase()
      );

      if (existing) {
        existing.status = status;
        existing.academicYear = academicYear;
        existing.termChoice = termChoice;
        existing.remarks = item.remarks || existing.remarks;
        existing.source = 'dos';
        existing.recordedAt = now;
        updatedEntries.push(existing);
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
        db.attendanceEntries.unshift(entry);
        updatedEntries.push(entry);
      }
    }

    saveDatabase(db);
    res.status(201).json({ updatedEntries, attendanceEntries: db.attendanceEntries });
  });

  app.delete('/api/attendance/:id', (req, res) => {
    const db = loadDatabase();
    db.attendanceEntries = db.attendanceEntries.filter((e) => e.id !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Director Class Roll & Enrollment Reports (Protected)
  app.post('/api/class-attendance-reports', (req, res) => {
    const db = loadDatabase();
    const body = req.body as Partial<ClassAttendanceReport>;
    const classLevel = typeof body.classLevel === 'string' ? body.classLevel.trim() : '';
    const isALevel =
      body.academicLevel === 'A-Level' ||
      /^s\.?\s*[56]\b/i.test(classLevel);
    const academicLevel: 'O-Level' | 'A-Level' = isALevel ? 'A-Level' : 'O-Level';
    const rawTrack = typeof body.aLevelTrack === 'string' ? body.aLevelTrack.trim() : '';
    const aLevelTrack: 'Arts' | 'Sciences' | undefined = isALevel
      ? rawTrack === 'Arts'
        ? 'Arts'
        : rawTrack === 'Sciences'
          ? 'Sciences'
          : undefined
      : undefined;

    const rawStream = typeof body.stream === 'string' ? body.stream.trim() : '';
    if (!classLevel) {
      res.status(400).json({ error: 'Class is required.' });
      return;
    }
    if (isALevel && !aLevelTrack) {
      res.status(400).json({ error: 'Please select Arts or Sciences for A-Level (S.5 / S.6).' });
      return;
    }
    if (!isALevel && !rawStream) {
      res.status(400).json({ error: 'Please enter the class section manually.' });
      return;
    }

    const stream = isALevel
      ? rawStream && rawStream.toLowerCase() !== aLevelTrack!.toLowerCase()
        ? `${aLevelTrack} · ${rawStream}`
        : aLevelTrack!
      : rawStream;
    const className = `${classLevel} ${stream}`;

    const totalEnrolled = Math.max(1, Math.round(Number(body.totalEnrolled) || 0));
    const studentsPresent = Math.max(0, Math.round(Number(body.studentsPresent) || 0));
    const studentsAbsent = Math.max(0, Math.round(Number(body.studentsAbsent) || 0));
    if (studentsPresent + studentsAbsent > totalEnrolled) {
      res.status(400).json({
        error: `Present (${studentsPresent}) + Absent (${studentsAbsent}) cannot exceed Total Enrolled (${totalEnrolled}).`,
      });
      return;
    }

    const date =
      typeof body.date === 'string' && body.date.trim()
        ? body.date.trim()
        : db.schoolProfile.activeDate;
    const time =
      typeof body.time === 'string' && /^\d{2}:\d{2}$/.test(body.time.trim())
        ? body.time.trim()
        : db.schoolProfile.activeTime || new Date().toTimeString().slice(0, 5);
    const academicYear = Number(body.academicYear) || db.schoolProfile.academicYear;
    const termChoice =
      typeof body.termChoice === 'string' && body.termChoice.trim()
        ? body.termChoice.trim()
        : db.schoolProfile.termChoice;
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim()
        : 'Daily Class Roll';
    const studentLeaderName =
      typeof body.studentLeaderName === 'string' && body.studentLeaderName.trim()
        ? body.studentLeaderName.trim()
        : db.schoolProfile.directorName;

    let classEnrollment = db.classEnrollments.find(
      (c) => c.className.toLowerCase() === className.toLowerCase()
    );
    if (classEnrollment) {
      classEnrollment.totalEnrolled = totalEnrolled;
    } else {
      classEnrollment = {
        id: `cls-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        className,
        academicYear,
        termChoice,
        totalEnrolled,
      };
      db.classEnrollments.push(classEnrollment);
    }

    const report: ClassAttendanceReport = {
      id: `car-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      academicLevel,
      aLevelTrack,
      classLevel,
      stream,
      className,
      totalEnrolled,
      studentsPresent,
      studentsAbsent,
      date,
      time,
      academicYear,
      termChoice,
      subject,
      studentLeaderName,
      absentNamesNote: typeof body.absentNamesNote === 'string' ? body.absentNamesNote.trim() : undefined,
      submittedBy: 'dos',
      submittedAt: new Date().toISOString(),
    };
    db.classAttendanceReports.unshift(report);
    saveDatabase(db);
    res.status(201).json({ report, classEnrollments: db.classEnrollments });
  });

  // Import Student Leader Submission Packet(s) (.json files transferred to DOS)
  app.post('/api/class-attendance-reports/import', (req, res) => {
    const db = loadDatabase();
    const rawItems = Array.isArray(req.body?.reports) ? req.body.reports : [];
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'No valid student leader class submission records were found in the file.' });
      return;
    }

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
          : db.schoolProfile.activeDate;
      const time =
        typeof item.time === 'string' && /^\d{2}:\d{2}$/.test(item.time.trim())
          ? item.time.trim()
          : db.schoolProfile.activeTime || '08:00';
      const academicYear = Number(item.academicYear) || db.schoolProfile.academicYear;
      const termChoice =
        typeof item.termChoice === 'string' && item.termChoice.trim()
          ? item.termChoice.trim().slice(0, 40)
          : db.schoolProfile.termChoice;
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

      const existingEnroll = db.classEnrollments.find(
        (c) => c.className.toLowerCase() === spec.className!.toLowerCase()
      );
      if (existingEnroll) {
        existingEnroll.totalEnrolled = totalEnrolled;
        existingEnroll.academicYear = academicYear;
        existingEnroll.termChoice = termChoice;
      } else {
        db.classEnrollments.push({
          id: `cls-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          className: spec.className,
          academicYear,
          termChoice,
          totalEnrolled,
        });
      }

      const existingRep = db.classAttendanceReports.find(
        (r) =>
          r.className.toLowerCase() === spec.className!.toLowerCase() &&
          r.date === date &&
          (r.subject || 'Daily Class Roll').toLowerCase() === subject.toLowerCase()
      );
      if (existingRep) {
        existingRep.totalEnrolled = totalEnrolled;
        existingRep.studentsPresent = studentsPresent;
        existingRep.studentsAbsent = studentsAbsent;
        existingRep.time = time;
        existingRep.academicYear = academicYear;
        existingRep.termChoice = termChoice;
        existingRep.studentLeaderName = studentLeaderName;
        existingRep.absentNamesNote = absentNamesNote;
        existingRep.submittedBy = 'student_leader';
        existingRep.submittedAt = now;
      } else {
        db.classAttendanceReports.unshift({
          id: `car-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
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
        });
      }
      importedCount += 1;
      updatedClasses.add(spec.className);
    }

    if (importedCount === 0) {
      res.status(400).json({ error: 'All records in the uploaded submission packet failed validation.' });
      return;
    }

    saveDatabase(db);
    res.status(201).json({
      importedCount,
      skippedCount,
      updatedClasses: Array.from(updatedClasses),
      classAttendanceReports: db.classAttendanceReports,
      classEnrollments: db.classEnrollments,
    });
  });

  app.delete('/api/class-attendance-reports/:id', (req, res) => {
    const db = loadDatabase();
    db.classAttendanceReports = db.classAttendanceReports.filter((r) => r.id !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Director Class Leader Slot Authorization (DOS issues one-time setup code; student leader sets own passkey privately)
  app.post('/api/class-leader-keys', (req, res) => {
    const db = loadDatabase();
    const body = req.body as {
      academicLevel?: string;
      aLevelTrack?: string;
      classLevel?: string;
      stream?: string;
      leaderName?: string;
    };

    const spec = normalizeClassSpec(body);
    if (spec.error || !spec.academicLevel || !spec.classLevel || !spec.stream || !spec.className) {
      res.status(400).json({ error: spec.error || 'Valid class specification is required.' });
      return;
    }

    const leaderName =
      typeof body.leaderName === 'string' && body.leaderName.trim()
        ? body.leaderName.trim().slice(0, 100)
        : '';

    if (!leaderName) {
      res.status(400).json({ error: 'Student leader name is required.' });
      return;
    }

    const keys = db.classLeaderKeys || [];
    if (keys.some((k) => k.className.toLowerCase() === spec.className!.toLowerCase())) {
      res.status(409).json({
        error: `A student leader slot is already configured for ${spec.className}. Use Reset Setup Code if the student leader needs to set a new private passkey.`,
      });
      return;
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
      activationCodeRecord: hashPasskey(normalizeActivationCode(oneTimeActivationCode)),
      passkeyClaimed: false,
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    db.classLeaderKeys = [record, ...keys];
    saveDatabase(db);
    res.status(201).json({
      keySummary: toClassLeaderSummary(record),
      classLeaderKeySummaries: db.classLeaderKeys.map(toClassLeaderSummary),
      oneTimeActivationCode,
    });
  });

  app.patch('/api/class-leader-keys/:id', (req, res) => {
    const db = loadDatabase();
    const keys = db.classLeaderKeys || [];
    const record = keys.find((k) => k.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Class student leader slot not found.' });
      return;
    }

    const body = req.body as {
      leaderName?: string;
      active?: boolean;
      resetPasskey?: boolean;
    };

    if (typeof body.leaderName === 'string' && body.leaderName.trim()) {
      record.leaderName = body.leaderName.trim().slice(0, 100);
    }
    if (typeof body.active === 'boolean') {
      record.active = body.active;
    }

    let oneTimeActivationCode: string | undefined;
    if (body.resetPasskey === true) {
      oneTimeActivationCode = generateActivationCode();
      record.passkeyRecord = undefined;
      record.passkeyClaimed = false;
      record.activationCodeRecord = hashPasskey(normalizeActivationCode(oneTimeActivationCode));
      record.updatedAt = new Date().toISOString();
    } else {
      record.updatedAt = new Date().toISOString();
    }

    saveDatabase(db);
    res.json({
      keySummary: toClassLeaderSummary(record),
      classLeaderKeySummaries: keys.map(toClassLeaderSummary),
      oneTimeActivationCode,
    });
  });

  app.delete('/api/class-leader-keys/:id', (req, res) => {
    const db = loadDatabase();
    const keys = db.classLeaderKeys || [];
    db.classLeaderKeys = keys.filter((k) => k.id !== req.params.id);
    saveDatabase(db);
    res.json({
      ok: true,
      classLeaderKeySummaries: db.classLeaderKeys.map(toClassLeaderSummary),
    });
  });

  app.get('/arua-public-secondary-portal.zip', (_req, res) => {
    const candidates = [
      path.join(__dirname, 'exports', 'arua-public-secondary-portal.zip'),
      path.join(__dirname, 'public', 'arua-public-secondary-portal.zip'),
    ];
    const zipPath = candidates.find((p) => fs.existsSync(p));
    if (!zipPath) {
      res.status(404).json({ error: 'Archive not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.download(zipPath, 'arua-public-secondary-portal.zip');
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Arua Public S.S. DOS Portal listening on http://0.0.0.0:${port}`);
  });
}

startServer();
