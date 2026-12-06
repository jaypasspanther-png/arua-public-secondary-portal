import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type {
  ClassAttendanceReport,
  ClassLeaderKeySummary,
  PublicSchoolInfo,
  SchoolDatabase,
  SchoolProfile,
} from '../types.ts';
import {
  buildStudentLeaderTransferPacket,
  encodeTransferPacketCode,
} from '../lib/localStore.ts';
import {
  changeDirectorPasskeyFromGateClient,
  changeStudentLeaderPasskeyAuthedClient,
  changeStudentLeaderPasskeyPublicClient,
  claimStudentLeaderPasskeyClient,
  logoutStudentLeaderClient,
  registerStudentLeaderClient,
  setupDirectorPasskeyClient,
  submitStudentLeaderReportClient,
  unlockDirectorPasskeyClient,
  unlockStudentLeaderClient,
  updateSessionContextClient,
} from '../lib/portalClient.ts';
import { SchoolBadgeImage } from './SchoolCrest.tsx';

interface PasskeyGateProps {
  publicInfo: PublicSchoolInfo;
  backendOnline?: boolean;
  onUnlockSuccess: (token: string, updatedDb?: SchoolDatabase) => void;
  onPublicProfileUpdate?: (schoolProfile: SchoolProfile, updatedDb?: SchoolDatabase) => void;
  onDatabaseChange?: (updatedDb: SchoolDatabase) => void;
  onReturnToDashboard?: () => void;
  initialPortalMode?: 'director' | 'student';
}

export const PasskeyGate: React.FC<PasskeyGateProps> = ({
  publicInfo,
  backendOnline = true,
  onUnlockSuccess,
  onPublicProfileUpdate,
  onDatabaseChange,
  onReturnToDashboard,
  initialPortalMode = 'director',
}) => {
  const { schoolProfile, passkeyConfigured, registeredClassKeys = [] } = publicInfo;

  const [portalMode, setPortalMode] = useState<'director' | 'student'>(initialPortalMode);
  const [mode, setMode] = useState<'unlock' | 'change'>('unlock');

  // Front-end Session Context (Academic Year, Term, Date, Time)
  const [sessionYear, setSessionYear] = useState<number>(schoolProfile.academicYear || 2026);
  const [sessionTerm, setSessionTerm] = useState<string>(schoolProfile.termChoice || 'Term III');
  const [sessionDate, setSessionDate] = useState<string>(
    schoolProfile.activeDate || new Date().toISOString().slice(0, 10)
  );
  const [sessionTime, setSessionTime] = useState<string>(
    schoolProfile.activeTime || new Date().toTimeString().slice(0, 5)
  );
  const [contextSavedNotice, setContextSavedNotice] = useState(false);

  useEffect(() => {
    setSessionYear(schoolProfile.academicYear || 2026);
    setSessionTerm(schoolProfile.termChoice || 'Term III');
    setSessionDate(schoolProfile.activeDate || new Date().toISOString().slice(0, 10));
    setSessionTime(schoolProfile.activeTime || new Date().toTimeString().slice(0, 5));
  }, [
    schoolProfile.academicYear,
    schoolProfile.termChoice,
    schoolProfile.activeDate,
    schoolProfile.activeTime,
  ]);

  const [directorName, setDirectorName] = useState('');
  const [passkey, setPasskey] = useState('');
  const [confirmPasskey, setConfirmPasskey] = useState('');
  const [newPasskey, setNewPasskey] = useState('');
  const [confirmNewPasskey, setConfirmNewPasskey] = useState('');
  const [showPasskey, setShowPasskey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Student Leader Per-Class Passkey Unlock state (token strictly kept in React memory)
  const [localRegisteredKeys, setLocalRegisteredKeys] = useState(registeredClassKeys);
  useEffect(() => {
    setLocalRegisteredKeys(registeredClassKeys);
  }, [registeredClassKeys]);

  const [studentAuthView, setStudentAuthView] = useState<
    'register' | 'unlock' | 'changePublic' | 'claim'
  >(() => (registeredClassKeys.length > 0 ? 'unlock' : 'register'));
  const [selectedClassKeyId, setSelectedClassKeyId] = useState<string>(
    registeredClassKeys[0]?.id || ''
  );

  // Self-registration fields (no DOS passkey required)
  const [regAcademicLevel, setRegAcademicLevel] = useState<'O-Level' | 'A-Level'>('O-Level');
  const [regClassLevel, setRegClassLevel] = useState('S.1');
  const [regALevelTrack, setRegALevelTrack] = useState<'Arts' | 'Sciences'>('Sciences');
  const [regStream, setRegStream] = useState('');
  const [regLeaderName, setRegLeaderName] = useState('');
  const [regPasskey, setRegPasskey] = useState('');
  const [regConfirmPasskey, setRegConfirmPasskey] = useState('');

  // Public change passkey fields (before unlocking class form)
  const [pubCurrentKey, setPubCurrentKey] = useState('');
  const [pubNewKey, setPubNewKey] = useState('');
  const [pubConfirmKey, setPubConfirmKey] = useState('');

  // Reset activation code claim fields (optional recovery only)
  const [activationCodeInput, setActivationCodeInput] = useState('');
  const [claimPasskeyInput, setClaimPasskeyInput] = useState('');
  const [claimConfirmInput, setClaimConfirmInput] = useState('');
  const [leaderPasskeyInput, setLeaderPasskeyInput] = useState('');
  const [showLeaderPasskey, setShowLeaderPasskey] = useState(false);
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);
  const [copiedPacket, setCopiedPacket] = useState(false);
  const [leaderSession, setLeaderSession] = useState<{
    token: string;
    classAccess: ClassLeaderKeySummary;
    reports: ClassAttendanceReport[];
  } | null>(null);
  const [leaderKeyMode, setLeaderKeyMode] = useState<'form' | 'changeKey'>('form');
  const [leaderCurrentKey, setLeaderCurrentKey] = useState('');
  const [leaderNewKey, setLeaderNewKey] = useState('');
  const [leaderConfirmNewKey, setLeaderConfirmNewKey] = useState('');

  // Student Leader Class Roll & Enrollment form state (strictly bound to unlocked class)
  const [leaderName, setLeaderName] = useState('');
  const [leaderDate, setLeaderDate] = useState(
    schoolProfile.activeDate || new Date().toISOString().slice(0, 10)
  );
  const [leaderTime, setLeaderTime] = useState(
    schoolProfile.activeTime || new Date().toTimeString().slice(0, 5)
  );
  const [leaderSubject, setLeaderSubject] = useState('');
  const [totalEnrolled, setTotalEnrolled] = useState('');
  const [studentsPresent, setStudentsPresent] = useState('');
  const [studentsAbsent, setStudentsAbsent] = useState('');
  const [absentNamesNote, setAbsentNamesNote] = useState('');
  const [leaderReceipt, setLeaderReceipt] = useState<{
    confirmationId: string;
    report: ClassAttendanceReport;
    academicLevel?: string;
    aLevelTrack?: string;
    className: string;
    totalEnrolled: number;
    studentsPresent: number;
    studentsAbsent: number;
    date: string;
    time: string;
    studentLeaderName: string;
  } | null>(null);

  const persistSessionContext = async (patch: {
    academicYear?: number;
    termChoice?: string;
    activeDate?: string;
    activeTime?: string;
  }) => {
    try {
      const { schoolProfile: nextProfile, db } = await updateSessionContextClient(patch);
      onPublicProfileUpdate?.(nextProfile, db);
      if (patch.activeDate) setLeaderDate(patch.activeDate);
      if (patch.activeTime) setLeaderTime(patch.activeTime);
      setContextSavedNotice(true);
      setTimeout(() => setContextSavedNotice(false), 1800);
    } catch {
      // Non-fatal gateway context error
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (passkey.trim().length < 4) {
      setError('Passkey must be at least 4 characters.');
      return;
    }
    if (passkey.trim() !== confirmPasskey.trim()) {
      setError('Passkey confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const { db, token } = await setupDirectorPasskeyClient(
        passkey.trim(),
        directorName.trim() || undefined
      );
      onUnlockSuccess(token, db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not configure passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!passkey.trim()) {
      setError('Please enter your Director of Studies passkey.');
      return;
    }

    setSubmitting(true);
    try {
      const { db, token } = await unlockDirectorPasskeyClient(passkey.trim());
      onUnlockSuccess(token, db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePasskeyFromGate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleanCurrent = passkey.trim();
    const cleanNew = newPasskey.trim();
    const cleanConfirm = confirmNewPasskey.trim();

    if (!cleanCurrent) {
      setError('Please enter your current Director passkey.');
      return;
    }
    if (cleanNew.length < 4) {
      setError('New passkey must be at least 4 characters long.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setError('New passkey confirmation does not match.');
      return;
    }
    if (cleanNew === cleanCurrent) {
      setError('New passkey must be different from your current passkey.');
      return;
    }

    setSubmitting(true);
    try {
      const { db } = await changeDirectorPasskeyFromGateClient(
        cleanCurrent,
        cleanNew,
        cleanConfirm
      );
      if (db) onDatabaseChange?.(db);
      setPasskey('');
      setNewPasskey('');
      setConfirmNewPasskey('');
      setMode('unlock');
      setSuccessMsg('Director passkey updated. Enter your new passkey to unlock.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const effectiveClassKeyId =
    localRegisteredKeys.some((k) => k.id === selectedClassKeyId)
      ? selectedClassKeyId
      : localRegisteredKeys[0]?.id || '';

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedPortalUrl(true);
      setTimeout(() => setCopiedPortalUrl(false), 2500);
    } catch {
      // Clipboard may be restricted inside some frames
    }
  };

  const primeRollFormForSession = (
    classAccess: ClassLeaderKeySummary,
    reports: ClassAttendanceReport[]
  ) => {
    setLeaderName(classAccess.leaderName || '');
    setLeaderDate(sessionDate || schoolProfile.activeDate || new Date().toISOString().slice(0, 10));
    setLeaderTime(sessionTime || schoolProfile.activeTime || new Date().toTimeString().slice(0, 5));
    setTotalEnrolled(reports[0]?.totalEnrolled ? String(reports[0].totalEnrolled) : '');
    setStudentsPresent('');
    setStudentsAbsent('');
    setLeaderSubject('');
    setAbsentNamesNote('');
  };

  const handleLeaderSelfRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleanSection = regStream.trim();
    if (regAcademicLevel === 'O-Level' && !cleanSection) {
      setError('Please enter your class section manually (e.g., A or B).');
      return;
    }
    if (!regLeaderName.trim()) {
      setError('Please enter your student leader name.');
      return;
    }
    if (regPasskey.trim().length < 4) {
      setError('Your class passkey must be at least 4 characters long.');
      return;
    }
    if (regPasskey.trim() !== regConfirmPasskey.trim()) {
      setError('Passkey confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await registerStudentLeaderClient({
        academicLevel: regAcademicLevel,
        aLevelTrack: regAcademicLevel === 'A-Level' ? regALevelTrack : undefined,
        classLevel: regClassLevel,
        stream: cleanSection,
        leaderName: regLeaderName.trim(),
        passkey: regPasskey.trim(),
        confirmPasskey: regConfirmPasskey.trim(),
      });
      if (data.db) onDatabaseChange?.(data.db);
      setLocalRegisteredKeys(data.registeredClassKeys);
      setSelectedClassKeyId(data.classAccess.id);
      setLeaderSession({
        token: data.token,
        classAccess: data.classAccess,
        reports: data.reports || [],
      });
      primeRollFormForSession(data.classAccess, data.reports || []);
      setRegStream('');
      setRegLeaderName('');
      setRegPasskey('');
      setRegConfirmPasskey('');
      setStudentAuthView('unlock');
      setLeaderKeyMode('form');
      setLeaderReceipt(null);
      setSuccessMsg(
        `Your private passkey is set for ${data.classAccess.className}. Only your class can use this passkey.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to set up your class passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaderClaimPasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!effectiveClassKeyId) {
      setError('Please select your assigned class.');
      return;
    }
    if (!activationCodeInput.trim()) {
      setError('Please enter your one-time Class Activation Code.');
      return;
    }
    if (claimPasskeyInput.trim().length < 4) {
      setError('Your private passkey must be at least 4 characters long.');
      return;
    }
    if (claimPasskeyInput.trim() !== claimConfirmInput.trim()) {
      setError('Private passkey confirmation does not match.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await claimStudentLeaderPasskeyClient({
        classKeyId: effectiveClassKeyId,
        activationCode: activationCodeInput.trim(),
        newPasskey: claimPasskeyInput.trim(),
        confirmPasskey: claimConfirmInput.trim(),
      });
      if (data.db) onDatabaseChange?.(data.db);
      setLeaderSession({
        token: data.token,
        classAccess: data.classAccess,
        reports: data.reports || [],
      });
      primeRollFormForSession(data.classAccess, data.reports || []);
      setActivationCodeInput('');
      setClaimPasskeyInput('');
      setClaimConfirmInput('');
      setStudentAuthView('unlock');
      setLeaderKeyMode('form');
      setLeaderReceipt(null);
      setSuccessMsg(
        `Your private passkey is now set for ${data.classAccess.className}. Only you know this passkey.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to set your private class passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaderUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!effectiveClassKeyId) {
      setError('Please select your assigned class.');
      return;
    }
    if (!leaderPasskeyInput.trim()) {
      setError('Please enter your private class passkey.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await unlockStudentLeaderClient({
        classKeyId: effectiveClassKeyId,
        passkey: leaderPasskeyInput.trim(),
      });
      setLeaderSession({
        token: data.token,
        classAccess: data.classAccess,
        reports: data.reports || [],
      });
      primeRollFormForSession(data.classAccess, data.reports || []);
      setLeaderPasskeyInput('');
      setLeaderKeyMode('form');
      setLeaderReceipt(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid class passkey.';
      if (message.includes('first-time setup')) {
        setStudentAuthView('claim');
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaderPublicChangePasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!effectiveClassKeyId) {
      setError('Please select your class first.');
      return;
    }
    if (!pubCurrentKey.trim()) {
      setError('Please enter your current class passkey.');
      return;
    }
    if (pubNewKey.trim().length < 4) {
      setError('New class passkey must be at least 4 characters long.');
      return;
    }
    if (pubNewKey.trim() !== pubConfirmKey.trim()) {
      setError('New passkey confirmation does not match.');
      return;
    }
    if (pubNewKey.trim() === pubCurrentKey.trim()) {
      setError('New passkey must be different from your current passkey.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await changeStudentLeaderPasskeyPublicClient({
        classKeyId: effectiveClassKeyId,
        currentPasskey: pubCurrentKey.trim(),
        newPasskey: pubNewKey.trim(),
        confirmPasskey: pubConfirmKey.trim(),
      });
      if (data.db) onDatabaseChange?.(data.db);
      setPubCurrentKey('');
      setPubNewKey('');
      setPubConfirmKey('');
      setStudentAuthView('unlock');
      setSuccessMsg(`Passkey updated for ${data.className}. Sign in with your new passkey.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change class passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaderLock = async () => {
    if (leaderSession?.token) {
      await logoutStudentLeaderClient(leaderSession.token);
    }
    setLeaderSession(null);
    setLeaderReceipt(null);
    setLeaderKeyMode('form');
    setError(null);
    setSuccessMsg(null);
  };

  const handleLeaderChangePasskey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaderSession) return;
    setError(null);
    setSuccessMsg(null);
    const cleanCurrent = leaderCurrentKey.trim();
    const cleanNew = leaderNewKey.trim();
    const cleanConfirm = leaderConfirmNewKey.trim();
    if (!cleanCurrent) {
      setError('Please enter your current class passkey.');
      return;
    }
    if (cleanNew.length < 4) {
      setError('New class passkey must be at least 4 characters long.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setError('New passkey confirmation does not match.');
      return;
    }
    if (cleanNew === cleanCurrent) {
      setError('New passkey must be different from your current passkey.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await changeStudentLeaderPasskeyAuthedClient(
        leaderSession.token,
        leaderSession.classAccess.id,
        cleanCurrent,
        cleanNew,
        cleanConfirm
      );
      if (data.db) onDatabaseChange?.(data.db);
      setLeaderSession((prev) => (prev ? { ...prev, token: data.token } : prev));
      setLeaderCurrentKey('');
      setLeaderNewKey('');
      setLeaderConfirmNewKey('');
      setLeaderKeyMode('form');
      setSuccessMsg(`Passkey updated for ${leaderSession.classAccess.className}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change class passkey.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLeaderReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaderSession) return;
    setError(null);
    setSuccessMsg(null);

    const enrolledNum = Math.round(Number(totalEnrolled));
    const presentNum = Math.round(Number(studentsPresent));
    const absentNum = Math.round(Number(studentsAbsent));

    if (!leaderName.trim()) {
      setError('Please enter your student leader name.');
      return;
    }
    if (!Number.isFinite(enrolledNum) || enrolledNum < 1 || enrolledNum > 2000) {
      setError('Total enrollment per class must be between 1 and 2000.');
      return;
    }
    if (!Number.isFinite(presentNum) || presentNum < 0 || !Number.isFinite(absentNum) || absentNum < 0) {
      setError('Present and absent counts must be 0 or greater.');
      return;
    }
    if (presentNum + absentNum > enrolledNum) {
      setError(
        `Students present (${presentNum}) + absent (${absentNum}) cannot exceed class enrollment (${enrolledNum}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await submitStudentLeaderReportClient(
        leaderSession.token,
        leaderSession.classAccess.id,
        {
          totalEnrolled: enrolledNum,
          studentsPresent: presentNum,
          studentsAbsent: absentNum,
          date: leaderDate,
          time: leaderTime,
          academicYear: sessionYear,
          termChoice: sessionTerm,
          subject: leaderSubject.trim() || undefined,
          studentLeaderName: leaderName.trim(),
          absentNamesNote: absentNamesNote.trim() || undefined,
        }
      );
      if (data.db) onDatabaseChange?.(data.db);
      setLeaderSession((prev) =>
        prev ? { ...prev, reports: data.reports || prev.reports } : prev
      );
      setLeaderReceipt(data);
      setLeaderSubject('');
      setAbsentNamesNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit class attendance report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSubmissionFile = (reportsToExport: ClassAttendanceReport[]) => {
    if (!leaderSession || reportsToExport.length === 0) return;
    const packet = buildStudentLeaderTransferPacket(
      {
        ...schoolProfile,
        academicYear: sessionYear,
        termChoice: sessionTerm,
      },
      leaderSession.classAccess,
      reportsToExport
    );
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeClass = leaderSession.classAccess.className.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const stamp = leaderDate || new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `apss-${safeClass}-${stamp}-attendance.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyTransferCode = async (reportsToExport: ClassAttendanceReport[]) => {
    if (!leaderSession || reportsToExport.length === 0) return;
    const packet = buildStudentLeaderTransferPacket(
      {
        ...schoolProfile,
        academicYear: sessionYear,
        termChoice: sessionTerm,
      },
      leaderSession.classAccess,
      reportsToExport
    );
    const code = encodeTransferPacketCode(packet);
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPacket(true);
      setTimeout(() => setCopiedPacket(false), 2500);
    } catch {
      // Clipboard blocked in restricted frames
    }
  };

  const enrolledPreview = Math.max(0, Math.round(Number(totalEnrolled) || 0));
  const presentPreview = Math.max(0, Math.round(Number(studentsPresent) || 0));
  const absentPreview = Math.max(0, Math.round(Number(studentsAbsent) || 0));
  const pctPreview =
    enrolledPreview > 0 ? Math.min(100, Math.round((presentPreview / enrolledPreview) * 100)) : 0;
  const countMismatch = presentPreview + absentPreview > enrolledPreview && enrolledPreview > 0;

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Top School Color Band */}
      <div className="h-2 w-full bg-gradient-to-r from-school-blue via-school-gold to-school-red" />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-sm">
          {/* Left Front-End Institutional Identity Panel */}
          <div className="lg:col-span-5 bg-school-blue text-white p-8 sm:p-9 flex flex-col justify-between gap-8">
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <SchoolBadgeImage size="xl" />
                <div>
                  <p className="text-xs font-semibold tracking-wide text-school-gold">
                    Established {schoolProfile.founded} · West Nile, Uganda
                  </p>
                  <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                    {schoolProfile.name}
                  </h1>
                  <p className="mt-1.5 text-sm font-medium text-school-gold italic font-display">
                    Motto: “{schoolProfile.motto}”
                  </p>
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-white/15 text-sm">
                <div>
                  <p className="text-xs font-semibold text-school-gold">School Vision</p>
                  <p className="mt-1 text-blue-100 leading-relaxed">{schoolProfile.vision}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-school-gold">School Mission</p>
                  <p className="mt-1 text-blue-100 leading-relaxed">{schoolProfile.mission}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-school-gold">Campus Location</p>
                  <p className="mt-1 text-blue-100">
                    {schoolProfile.location} · {schoolProfile.poBox}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/15 space-y-2.5 text-xs text-blue-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="tabular-nums">
                  {sessionTerm} · {sessionYear} ({sessionDate} {sessionTime})
                </span>
                <span>{backendOnline ? 'Node.js Server Storage' : 'Local & File Transfer'}</span>
              </div>
              <div className="rounded-lg bg-white/10 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="w-3.5 h-3.5 text-school-gold shrink-0" />
                  <span className="truncate">
                    Share this portal link with class student leaders & DOS
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPortalLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-school-blue font-semibold hover:bg-blue-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {copiedPortalUrl ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          </div>

          {/* Right Portal Panel: Session Context + Role Gateway */}
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center bg-white space-y-5">
            {/* Academic Year, Term, Date & Time Slot on Front-End Gateway */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-school-blue">
                  <CalendarClock className="w-3.5 h-3.5 text-school-red" />
                  Academic Session, Date & Time
                </span>
                <span className="text-[11px] font-medium text-emerald-700">
                  {contextSavedNotice ? 'Saved' : 'Ready'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label htmlFor="gw-year" className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Academic Year
                  </label>
                  <input
                    id="gw-year"
                    type="number"
                    min={2020}
                    max={2040}
                    value={sessionYear}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 2026;
                      setSessionYear(val);
                      persistSessionContext({ academicYear: val });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-school-blue"
                  />
                </div>
                <div>
                  <label htmlFor="gw-term" className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Term
                  </label>
                  <select
                    id="gw-term"
                    value={sessionTerm}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSessionTerm(val);
                      persistSessionContext({ termChoice: val });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-school-blue"
                  >
                    <option value="Term I">Term I</option>
                    <option value="Term II">Term II</option>
                    <option value="Term III">Term III</option>
                    <option value="Holiday Remedial">Holiday Remedial</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="gw-date" className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Date
                  </label>
                  <input
                    id="gw-date"
                    type="date"
                    value={sessionDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSessionDate(val);
                      persistSessionContext({ activeDate: val });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-school-blue"
                  />
                </div>
                <div>
                  <label htmlFor="gw-time" className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Time
                  </label>
                  <input
                    id="gw-time"
                    type="time"
                    value={sessionTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSessionTime(val);
                      persistSessionContext({ activeTime: val });
                    }}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-school-blue"
                  />
                </div>
              </div>
            </div>

            {/* Segmented Role Switcher: Director of Studies OR Class Student Leader */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setPortalMode('director');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  portalMode === 'director'
                    ? 'bg-white text-school-blue shadow-sm'
                    : 'text-slate-600 hover:text-school-blue'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Director of Studies (DOS)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalMode('student');
                  setError(null);
                  setSuccessMsg(null);
                  setLeaderReceipt(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  portalMode === 'student'
                    ? 'bg-white text-school-blue shadow-sm'
                    : 'text-slate-600 hover:text-school-blue'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Student Leader Portal
              </button>
            </div>

            {portalMode === 'student' ? (
              <div className="space-y-4">
                {!leaderSession ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-school-red inline-flex items-center gap-1.5">
                        {studentAuthView === 'register' ? (
                          <UserPlus className="w-3.5 h-3.5" />
                        ) : studentAuthView === 'claim' || studentAuthView === 'changePublic' ? (
                          <KeyRound className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>Class Student Leader Access (S.1 – S.6)</span>
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-semibold text-school-blue mt-0.5">
                        {studentAuthView === 'register'
                          ? 'Register Your Class & Set Passkey'
                          : studentAuthView === 'changePublic'
                            ? 'Change Your Class Passkey'
                            : studentAuthView === 'claim'
                              ? 'Activate Reset Code & Set Passkey'
                              : 'Sign In to Class Attendance Form'}
                      </h2>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {studentAuthView === 'register'
                          ? 'Enter S.1–S.4 stream manually or select S.5/S.6 Arts or Sciences, and create your own class passkey.'
                          : studentAuthView === 'changePublic'
                            ? 'Verify your current class passkey and update it to a new private passkey.'
                            : studentAuthView === 'claim'
                              ? 'Enter your reset Activation Code and choose a new private passkey.'
                              : 'Select your class and enter your passkey to record enrolled, present, and absent students.'}
                      </p>
                    </div>

                    {/* Student Leader Sub-Mode Switcher */}
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStudentAuthView('register');
                          setError(null);
                          setSuccessMsg(null);
                        }}
                        className={`py-1.5 px-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          studentAuthView === 'register'
                            ? 'bg-white text-school-blue shadow-sm'
                            : 'text-slate-600 hover:text-school-blue'
                        }`}
                      >
                        New Class Setup
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudentAuthView('unlock');
                          setError(null);
                        }}
                        className={`py-1.5 px-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          studentAuthView === 'unlock'
                            ? 'bg-white text-school-blue shadow-sm'
                            : 'text-slate-600 hover:text-school-blue'
                        }`}
                      >
                        Sign In ({localRegisteredKeys.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudentAuthView('changePublic');
                          setError(null);
                          setSuccessMsg(null);
                        }}
                        className={`py-1.5 px-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          studentAuthView === 'changePublic'
                            ? 'bg-white text-school-blue shadow-sm'
                            : 'text-slate-600 hover:text-school-blue'
                        }`}
                      >
                        Change Passkey
                      </button>
                    </div>

                    {successMsg && (
                      <p
                        role="status"
                        className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                      >
                        {successMsg}
                      </p>
                    )}

                    {studentAuthView === 'register' ? (
                      <form onSubmit={handleLeaderSelfRegister} className="space-y-3 text-sm">
                        <div>
                          <span className="block text-xs font-semibold text-school-blue mb-1">
                            Academic Section *
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRegAcademicLevel('O-Level');
                                if (!['S.1', 'S.2', 'S.3', 'S.4'].includes(regClassLevel)) {
                                  setRegClassLevel('S.1');
                                }
                              }}
                              className={`py-1.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                                regAcademicLevel === 'O-Level'
                                  ? 'bg-school-blue border-school-blue text-white'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              O-Level (S.1 – S.4)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRegAcademicLevel('A-Level');
                                if (!['S.5', 'S.6'].includes(regClassLevel)) {
                                  setRegClassLevel('S.5');
                                }
                              }}
                              className={`py-1.5 px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                                regAcademicLevel === 'A-Level'
                                  ? 'bg-school-blue border-school-blue text-white'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              A-Level (S.5 – S.6)
                            </button>
                          </div>
                        </div>

                        {regAcademicLevel === 'O-Level' ? (
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-school-blue mb-1">
                                Class (S.1 – S.4) *
                              </label>
                              <select
                                value={regClassLevel}
                                onChange={(e) => setRegClassLevel(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-school-blue"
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
                                Stream / Section (Manual) *
                              </label>
                              <input
                                type="text"
                                required
                                value={regStream}
                                onChange={(e) => setRegStream(e.target.value)}
                                placeholder="e.g., A, B, East"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="block text-xs font-semibold text-school-blue mb-1">
                                  A-Level Class *
                                </label>
                                <select
                                  value={regClassLevel}
                                  onChange={(e) => setRegClassLevel(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-school-blue"
                                >
                                  <option value="S.5">Senior 5 (S.5)</option>
                                  <option value="S.6">Senior 6 (S.6)</option>
                                </select>
                              </div>
                              <div>
                                <span className="block text-xs font-semibold text-school-blue mb-1">
                                  Stream Track *
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  {(['Arts', 'Sciences'] as const).map((trk) => (
                                    <button
                                      key={trk}
                                      type="button"
                                      onClick={() => setRegALevelTrack(trk)}
                                      className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                                        regALevelTrack === trk
                                          ? 'bg-school-red border-school-red text-white'
                                          : 'bg-white border-slate-200 text-slate-700'
                                      }`}
                                    >
                                      {regClassLevel} {trk}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-school-blue mb-1">
                                Combination / Sub-Stream (Optional)
                              </label>
                              <input
                                type="text"
                                value={regStream}
                                onChange={(e) => setRegStream(e.target.value)}
                                placeholder="Optional (e.g., PCM, HEG)"
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                              />
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-school-blue mb-1">
                            Your Student Leader Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={regLeaderName}
                            onChange={(e) => setRegLeaderName(e.target.value)}
                            placeholder="e.g., Okello Brian (Class Monitor)"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-school-blue mb-1">
                              Create Private Passkey *
                            </label>
                            <div className="relative">
                              <input
                                type={showLeaderPasskey ? 'text' : 'password'}
                                required
                                value={regPasskey}
                                onChange={(e) => setRegPasskey(e.target.value)}
                                placeholder="Min 4 characters"
                                className="w-full pl-3 pr-9 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                              />
                              <button
                                type="button"
                                onClick={() => setShowLeaderPasskey((v) => !v)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-0.5 cursor-pointer"
                                aria-label={showLeaderPasskey ? 'Hide passkey' : 'Show passkey'}
                              >
                                {showLeaderPasskey ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-school-blue mb-1">
                              Confirm Passkey *
                            </label>
                            <input
                              type={showLeaderPasskey ? 'text' : 'password'}
                              required
                              value={regConfirmPasskey}
                              onChange={(e) => setRegConfirmPasskey(e.target.value)}
                              placeholder="Re-enter passkey"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                            />
                          </div>
                        </div>

                        {error && (
                          <p role="alert" className="text-xs font-medium text-school-red">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting
                            ? 'Creating Class Passkey...'
                            : 'Set Class Passkey & Open Attendance Form'}
                        </button>
                      </form>
                    ) : localRegisteredKeys.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3 text-sm">
                        <p className="font-semibold text-school-blue">No Classes Registered Yet</p>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Register your class once on New Class Setup and choose your own passkey—no DOS passkey is needed.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentAuthView('register');
                            setError(null);
                          }}
                          className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs font-semibold cursor-pointer"
                        >
                          Register My Class Now
                        </button>
                      </div>
                    ) : studentAuthView === 'changePublic' ? (
                      <form onSubmit={handleLeaderPublicChangePasskey} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-school-blue mb-1">
                            Select Your Class & Stream
                          </label>
                          <select
                            value={effectiveClassKeyId}
                            onChange={(e) => {
                              setSelectedClassKeyId(e.target.value);
                              setError(null);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-school-blue"
                          >
                            {localRegisteredKeys.map((k) => (
                              <option key={k.id} value={k.id}>
                                {k.className} ({k.academicLevel})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-school-blue mb-1">
                            Current Class Passkey
                          </label>
                          <input
                            type={showLeaderPasskey ? 'text' : 'password'}
                            required
                            value={pubCurrentKey}
                            onChange={(e) => setPubCurrentKey(e.target.value)}
                            placeholder="Enter current class passkey"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-school-blue"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-school-blue mb-1">
                              New Passkey (min 4 chars)
                            </label>
                            <input
                              type={showLeaderPasskey ? 'text' : 'password'}
                              required
                              value={pubNewKey}
                              onChange={(e) => setPubNewKey(e.target.value)}
                              placeholder="New passkey"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-school-blue"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-school-blue mb-1">
                              Confirm New Passkey
                            </label>
                            <input
                              type={showLeaderPasskey ? 'text' : 'password'}
                              required
                              value={pubConfirmKey}
                              onChange={(e) => setPubConfirmKey(e.target.value)}
                              placeholder="Re-enter new passkey"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-school-blue"
                            />
                          </div>
                        </div>

                        {error && (
                          <p role="alert" className="text-xs font-medium text-school-red">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-school-blue hover:bg-school-blue-deep text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? 'Updating Passkey...' : 'Save New Class Passkey'}
                        </button>
                      </form>
                    ) : studentAuthView === 'claim' ? (
                      <form onSubmit={handleLeaderClaimPasskey} className="space-y-3.5">
                        <div>
                          <label
                            htmlFor="ldr-class-select"
                            className="block text-xs font-semibold text-school-blue mb-1.5"
                          >
                            Assigned Class & Section
                          </label>
                          <select
                            id="ldr-class-select"
                            value={effectiveClassKeyId}
                            onChange={(e) => {
                              setSelectedClassKeyId(e.target.value);
                              setError(null);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-school-blue focus:outline-none focus:border-school-blue"
                          >
                            {localRegisteredKeys.map((k) => (
                              <option key={k.id} value={k.id}>
                                {k.className} ({k.academicLevel})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="ldr-activation-code"
                            className="block text-xs font-semibold text-school-blue mb-1.5"
                          >
                            Reset Activation Code
                          </label>
                          <input
                            id="ldr-activation-code"
                            type="text"
                            autoFocus
                            required
                            value={activationCodeInput}
                            onChange={(e) => setActivationCodeInput(e.target.value)}
                            placeholder="e.g., ABCD-EFGH"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono uppercase text-sm text-school-blue focus:outline-none focus:border-school-blue"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="ldr-new-passkey"
                            className="block text-xs font-semibold text-school-blue mb-1.5"
                          >
                            New Private Passkey (min 4 characters)
                          </label>
                          <div className="relative">
                            <input
                              id="ldr-new-passkey"
                              type={showLeaderPasskey ? 'text' : 'password'}
                              required
                              value={claimPasskeyInput}
                              onChange={(e) => setClaimPasskeyInput(e.target.value)}
                              placeholder="Set a passkey only you know"
                              className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLeaderPasskey((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-1 cursor-pointer"
                              aria-label={showLeaderPasskey ? 'Hide passkey' : 'Show passkey'}
                            >
                              {showLeaderPasskey ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="ldr-confirm-passkey"
                            className="block text-xs font-semibold text-school-blue mb-1.5"
                          >
                            Confirm Private Passkey
                          </label>
                          <input
                            id="ldr-confirm-passkey"
                            type={showLeaderPasskey ? 'text' : 'password'}
                            required
                            value={claimConfirmInput}
                            onChange={(e) => setClaimConfirmInput(e.target.value)}
                            placeholder="Re-enter your private passkey"
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                          />
                        </div>

                        {error && (
                          <p role="alert" className="text-xs font-medium text-school-red">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting
                            ? 'Setting Private Passkey...'
                            : 'Save Passkey & Open Class Form'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleLeaderUnlock} className="space-y-4">
                        <div>
                          <label
                            htmlFor="ldr-class-select"
                            className="block text-xs font-semibold text-school-blue mb-1.5"
                          >
                            Your Class & Stream
                          </label>
                          <select
                            id="ldr-class-select"
                            value={effectiveClassKeyId}
                            onChange={(e) => {
                              setSelectedClassKeyId(e.target.value);
                              setError(null);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-school-blue focus:outline-none focus:border-school-blue"
                          >
                            {localRegisteredKeys.map((k) => (
                              <option key={k.id} value={k.id}>
                                {k.className} ({k.academicLevel}
                                {k.passkeyClaimed ? ')' : ' — Reset Pending)'}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="ldr-passkey"
                            className="block text-xs font-semibold text-school-blue mb-1.5"
                          >
                            Your Private Class Passkey
                          </label>
                          <div className="relative">
                            <input
                              id="ldr-passkey"
                              type={showLeaderPasskey ? 'text' : 'password'}
                              autoFocus
                              value={leaderPasskeyInput}
                              onChange={(e) => setLeaderPasskeyInput(e.target.value)}
                              placeholder="Enter your private class passkey"
                              className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLeaderPasskey((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-1 cursor-pointer"
                              aria-label={showLeaderPasskey ? 'Hide class passkey' : 'Show class passkey'}
                            >
                              {showLeaderPasskey ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {error && (
                          <p role="alert" className="text-xs font-medium text-school-red">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? 'Verifying Passkey...' : 'Unlock Class Data Form'}
                        </button>

                        {localRegisteredKeys.some(
                          (k) => k.id === effectiveClassKeyId && !k.passkeyClaimed
                        ) && (
                          <div className="pt-1 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setStudentAuthView('claim');
                                setError(null);
                              }}
                              className="text-xs font-semibold text-school-blue hover:text-school-red cursor-pointer"
                            >
                              Have a reset code? Set a new passkey
                            </button>
                          </div>
                        )}
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Strictly Scoped Class Header */}
                    <div className="rounded-xl border border-school-blue/25 bg-school-blue/5 p-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-school-blue">
                          Scoped Access: {leaderSession.classAccess.className} (
                          {leaderSession.classAccess.academicLevel})
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Leader: {leaderSession.classAccess.leaderName} · {sessionTerm} {sessionYear}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setSuccessMsg(null);
                            setLeaderKeyMode((m) => (m === 'form' ? 'changeKey' : 'form'));
                          }}
                          className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-semibold text-school-blue hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          {leaderKeyMode === 'changeKey' ? 'Back to Form' : 'Change Passkey'}
                        </button>
                        <button
                          type="button"
                          onClick={handleLeaderLock}
                          className="px-2.5 py-1 rounded-md bg-school-red text-white text-[11px] font-semibold hover:bg-school-red-hover cursor-pointer whitespace-nowrap"
                        >
                          Lock Class
                        </button>
                      </div>
                    </div>

                    {successMsg && (
                      <p
                        role="status"
                        className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                      >
                        {successMsg}
                      </p>
                    )}

                    {leaderKeyMode === 'changeKey' ? (
                      <form onSubmit={handleLeaderChangePasskey} className="space-y-3 text-sm">
                        <p className="text-xs font-semibold text-school-blue">
                          Change Passkey for {leaderSession.classAccess.className}
                        </p>
                        <div>
                          <label className="block text-xs font-semibold text-school-blue mb-1">
                            Current Class Passkey
                          </label>
                          <input
                            type={showLeaderPasskey ? 'text' : 'password'}
                            required
                            value={leaderCurrentKey}
                            onChange={(e) => setLeaderCurrentKey(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-school-blue mb-1">
                            New Passkey (min 4 characters)
                          </label>
                          <input
                            type={showLeaderPasskey ? 'text' : 'password'}
                            required
                            value={leaderNewKey}
                            onChange={(e) => setLeaderNewKey(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-school-blue mb-1">
                            Confirm New Passkey
                          </label>
                          <input
                            type={showLeaderPasskey ? 'text' : 'password'}
                            required
                            value={leaderConfirmNewKey}
                            onChange={(e) => setLeaderConfirmNewKey(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs text-school-blue"
                          />
                        </div>
                        {error && (
                          <p role="alert" className="text-xs font-medium text-school-red">
                            {error}
                          </p>
                        )}
                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2 px-4 rounded-lg bg-school-blue hover:bg-school-blue-deep text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? 'Updating...' : 'Save New Class Passkey'}
                        </button>
                      </form>
                    ) : leaderReceipt ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3 text-sm">
                        <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                          <CheckCircle2 className="w-5 h-5" />
                          <span>Sent to Director of Studies Database</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs text-emerald-900 tabular-nums pt-1">
                          <p>
                            <span className="font-semibold">Class & Stream:</span>{' '}
                            {leaderReceipt.className}
                          </p>
                          <p>
                            <span className="font-semibold">Level:</span>{' '}
                            {leaderReceipt.academicLevel || leaderSession.classAccess.academicLevel}
                          </p>
                          <p>
                            <span className="font-semibold">Date & Time:</span>{' '}
                            <span className="font-mono">
                              {leaderReceipt.date} · {leaderReceipt.time}
                            </span>
                          </p>
                          <p>
                            <span className="font-semibold">Total Enrollment:</span>{' '}
                            <span className="font-mono">{leaderReceipt.totalEnrolled}</span>
                          </p>
                          <p className="col-span-2">
                            <span className="font-semibold">Present / Absent:</span>{' '}
                            <span className="font-mono">
                              {leaderReceipt.studentsPresent} present ·{' '}
                              {leaderReceipt.studentsAbsent} absent
                            </span>
                          </p>
                          <p className="col-span-2">
                            <span className="font-semibold">Submitted By:</span>{' '}
                            {leaderReceipt.studentLeaderName}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleDownloadSubmissionFile([leaderReceipt.report])}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-school-blue/30 bg-white text-school-blue text-xs font-semibold hover:bg-blue-50 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download File (.json)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyTransferCode([leaderReceipt.report])}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-emerald-300 bg-white text-emerald-800 text-xs font-semibold hover:bg-emerald-50 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            {copiedPacket ? 'Transfer Code Copied' : 'Copy Transfer Code'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setLeaderReceipt(null)}
                          className="w-full py-2 px-4 rounded-lg bg-school-blue text-white text-xs font-semibold hover:bg-school-blue-deep cursor-pointer"
                        >
                          Submit Another Entry for {leaderSession.classAccess.className}
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleLeaderReportSubmit} className="space-y-3.5 text-sm">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-semibold text-school-blue">
                              1. Class Identity, Date & Time
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {sessionTerm} · {sessionYear}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="block font-semibold text-slate-600 mb-0.5">
                                Verified Class
                              </span>
                              <p className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-school-blue">
                                {leaderSession.classAccess.className}
                              </p>
                            </div>
                            <div>
                              <span className="block font-semibold text-slate-600 mb-0.5">
                                Academic Section
                              </span>
                              <p className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700">
                                {leaderSession.classAccess.academicLevel}
                                {leaderSession.classAccess.aLevelTrack
                                  ? ` · ${leaderSession.classAccess.aLevelTrack}`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label
                                htmlFor="ldr-name"
                                className="block text-xs font-semibold text-school-blue mb-1"
                              >
                                Student Leader *
                              </label>
                              <input
                                id="ldr-name"
                                type="text"
                                required
                                value={leaderName}
                                onChange={(e) => setLeaderName(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-school-blue focus:outline-none focus:border-school-blue"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="ldr-date"
                                className="block text-xs font-semibold text-school-blue mb-1"
                              >
                                Date *
                              </label>
                              <input
                                id="ldr-date"
                                type="date"
                                required
                                value={leaderDate}
                                onChange={(e) => setLeaderDate(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-school-blue"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor="ldr-time"
                                className="block text-xs font-semibold text-school-blue mb-1"
                              >
                                Time *
                              </label>
                              <input
                                id="ldr-time"
                                type="time"
                                required
                                value={leaderTime}
                                onChange={(e) => setLeaderTime(e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-school-blue"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="ldr-subject"
                              className="block text-xs font-semibold text-school-blue mb-1"
                            >
                              Subject / Lesson Period (Optional)
                            </label>
                            <input
                              id="ldr-subject"
                              type="text"
                              value={leaderSubject}
                              onChange={(e) => setLeaderSubject(e.target.value)}
                              placeholder="e.g., Morning Roll Call or Physics"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-school-blue"
                            />
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <span className="text-xs font-semibold text-school-blue">
                              2. Students Enrolled, Present & Absent
                            </span>
                            <span
                              className={`text-xs font-mono tabular-nums font-semibold ${
                                countMismatch ? 'text-school-red' : 'text-emerald-700'
                              }`}
                            >
                              {pctPreview}% present
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-3">
                            <div>
                              <label
                                htmlFor="ldr-enrolled"
                                className="block text-xs font-semibold text-school-blue mb-1"
                              >
                                Enrolled in Class *
                              </label>
                              <input
                                id="ldr-enrolled"
                                type="number"
                                min={1}
                                max={2000}
                                required
                                value={totalEnrolled}
                                onChange={(e) => setTotalEnrolled(e.target.value)}
                                placeholder="e.g., 65"
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-school-blue"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="ldr-present"
                                className="block text-xs font-semibold text-emerald-700 mb-1"
                              >
                                Students Present *
                              </label>
                              <input
                                id="ldr-present"
                                type="number"
                                min={0}
                                max={2000}
                                required
                                value={studentsPresent}
                                onChange={(e) => setStudentsPresent(e.target.value)}
                                placeholder="e.g., 61"
                                className="w-full px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-sm font-mono tabular-nums text-emerald-800"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="ldr-absent"
                                className="block text-xs font-semibold text-school-red mb-1"
                              >
                                Students Absent *
                              </label>
                              <input
                                id="ldr-absent"
                                type="number"
                                min={0}
                                max={2000}
                                required
                                value={studentsAbsent}
                                onChange={(e) => setStudentsAbsent(e.target.value)}
                                placeholder="e.g., 4"
                                className="w-full px-3 py-1.5 rounded-lg border border-red-300 bg-white text-sm font-mono tabular-nums text-school-red"
                              />
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="ldr-absent-note"
                              className="block text-xs font-semibold text-school-blue mb-1"
                            >
                              Absent Students / Notes (Optional)
                            </label>
                            <input
                              id="ldr-absent-note"
                              type="text"
                              value={absentNamesNote}
                              onChange={(e) => setAbsentNamesNote(e.target.value)}
                              placeholder="e.g., Names of absent students or sickbay note"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-school-blue"
                            />
                          </div>
                        </div>

                        {error && (
                          <p role="alert" className="text-xs font-medium text-school-red">
                            {error}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting
                            ? 'Sending to DOS...'
                            : `Submit Attendance to DOS (${leaderSession.classAccess.className})`}
                        </button>
                      </form>
                    )}

                    {/* Class-Scoped History & File Export */}
                    {leaderSession.reports.length > 0 && leaderKeyMode === 'form' && (
                      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-school-blue">
                            Recent Logs · {leaderSession.classAccess.className} Only (
                            {leaderSession.reports.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSubmissionFile(leaderSession.reports)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-school-blue hover:text-school-red cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            Export All (.json)
                          </button>
                        </div>
                        <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto text-xs">
                          {leaderSession.reports.slice(0, 6).map((r) => (
                            <div
                              key={r.id}
                              className="px-4 py-2 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono text-slate-600">
                                  {r.date} {r.time ? `· ${r.time}` : ''}
                                </span>
                                <span className="text-slate-400"> · </span>
                                <span className="font-medium text-school-blue">
                                  {r.subject || 'Daily Roll'}
                                </span>
                              </div>
                              <div className="font-mono tabular-nums">
                                <span className="text-emerald-700 font-semibold">
                                  {r.studentsPresent}P
                                </span>
                                <span className="text-slate-400"> / </span>
                                <span className="text-school-red font-semibold">
                                  {r.studentsAbsent}A
                                </span>
                                <span className="text-slate-500"> ({r.totalEnrolled})</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-school-red">
                    {passkeyConfigured && mode === 'unlock' ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <KeyRound className="w-4 h-4" />
                    )}
                    <span>{schoolProfile.directorTitle}</span>
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-school-blue">
                    {!passkeyConfigured
                      ? 'Create Director Passkey'
                      : mode === 'change'
                        ? 'Change Director Passkey'
                        : 'Enter Director Passkey'}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {!passkeyConfigured
                      ? 'First-time setup: create a private passkey for the Director of Studies database to manage teachers, enrollment, and weekly compilation.'
                      : mode === 'change'
                        ? 'Verify your current passkey and set a new private passkey for the Director of Studies portal.'
                        : 'Access the DOS database for teacher lesson compilation, S.1–S.6 stream enrollment breakdowns, and 5-day weekly reports.'}
                  </p>
                </div>

                {passkeyConfigured ? (
                  mode === 'unlock' ? (
                    <form onSubmit={handleUnlock} className="space-y-4">
                      <div>
                        <label
                          htmlFor="dos-passkey"
                          className="block text-xs font-semibold text-school-blue mb-1.5"
                        >
                          Director Passkey
                        </label>
                        <div className="relative">
                          <input
                            id="dos-passkey"
                            type={showPasskey ? 'text' : 'password'}
                            autoFocus
                            value={passkey}
                            onChange={(e) => setPasskey(e.target.value)}
                            placeholder="Enter your DOS passkey"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPasskey((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-1 cursor-pointer"
                            aria-label={showPasskey ? 'Hide passkey' : 'Show passkey'}
                          >
                            {showPasskey ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {successMsg && (
                        <p
                          role="status"
                          className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2"
                        >
                          {successMsg}
                        </p>
                      )}

                      {error && (
                        <p role="alert" className="text-xs font-medium text-school-red">
                          {error}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {submitting ? 'Verifying Passkey...' : 'Unlock DOS Portal'}
                      </button>

                      <div className="pt-1 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setSuccessMsg(null);
                            setPasskey('');
                            setNewPasskey('');
                            setConfirmNewPasskey('');
                            setMode('change');
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-school-blue hover:text-school-red cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Change Director Passkey
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleChangePasskeyFromGate} className="space-y-4">
                      <div>
                        <label
                          htmlFor="current-passkey-gate"
                          className="block text-xs font-semibold text-school-blue mb-1.5"
                        >
                          Current Passkey
                        </label>
                        <div className="relative">
                          <input
                            id="current-passkey-gate"
                            type={showPasskey ? 'text' : 'password'}
                            autoFocus
                            required
                            value={passkey}
                            onChange={(e) => setPasskey(e.target.value)}
                            placeholder="Enter current passkey"
                            className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPasskey((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-1 cursor-pointer"
                            aria-label={showPasskey ? 'Hide passkeys' : 'Show passkeys'}
                          >
                            {showPasskey ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="new-passkey-gate"
                          className="block text-xs font-semibold text-school-blue mb-1.5"
                        >
                          New Passkey (min 4 characters)
                        </label>
                        <input
                          id="new-passkey-gate"
                          type={showPasskey ? 'text' : 'password'}
                          required
                          value={newPasskey}
                          onChange={(e) => setNewPasskey(e.target.value)}
                          placeholder="Enter new passkey"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="confirm-new-passkey-gate"
                          className="block text-xs font-semibold text-school-blue mb-1.5"
                        >
                          Confirm New Passkey
                        </label>
                        <input
                          id="confirm-new-passkey-gate"
                          type={showPasskey ? 'text' : 'password'}
                          required
                          value={confirmNewPasskey}
                          onChange={(e) => setConfirmNewPasskey(e.target.value)}
                          placeholder="Re-enter new passkey"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                        />
                      </div>

                      {error && (
                        <p role="alert" className="text-xs font-medium text-school-red">
                          {error}
                        </p>
                      )}

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setMode('unlock');
                          }}
                          className="px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex-1 py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submitting ? 'Updating Passkey...' : 'Save New Passkey'}
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <form onSubmit={handleSetup} className="space-y-4">
                    <div>
                      <label
                        htmlFor="dos-name"
                        className="block text-xs font-semibold text-school-blue mb-1.5"
                      >
                        Director of Studies Name
                      </label>
                      <input
                        id="dos-name"
                        type="text"
                        value={directorName}
                        onChange={(e) => setDirectorName(e.target.value)}
                        placeholder="e.g., Mr. Okello Patrick"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="new-passkey"
                        className="block text-xs font-semibold text-school-blue mb-1.5"
                      >
                        Set Private Passkey (min 4 characters)
                      </label>
                      <div className="relative">
                        <input
                          id="new-passkey"
                          type={showPasskey ? 'text' : 'password'}
                          required
                          value={passkey}
                          onChange={(e) => setPasskey(e.target.value)}
                          placeholder="Choose a secure passkey"
                          className="w-full pl-3.5 pr-10 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasskey((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-school-blue p-1 cursor-pointer"
                          aria-label={showPasskey ? 'Hide passkey' : 'Show passkey'}
                        >
                          {showPasskey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="confirm-passkey"
                        className="block text-xs font-semibold text-school-blue mb-1.5"
                      >
                        Confirm Passkey
                      </label>
                      <input
                        id="confirm-passkey"
                        type={showPasskey ? 'text' : 'password'}
                        required
                        value={confirmPasskey}
                        onChange={(e) => setConfirmPasskey(e.target.value)}
                        placeholder="Re-enter passkey"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-school-blue focus:outline-none focus:border-school-blue"
                      />
                    </div>

                    {error && (
                      <p role="alert" className="text-xs font-medium text-school-red">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 px-4 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {submitting ? 'Securing Portal...' : 'Save Passkey & Open Portal'}
                    </button>

                    {onReturnToDashboard && (
                      <button
                        type="button"
                        onClick={onReturnToDashboard}
                        className="w-full py-2 px-4 rounded-lg border border-slate-200 text-xs font-semibold text-school-blue hover:bg-slate-50 cursor-pointer"
                      >
                        Back to Academic Dashboard
                      </button>
                    )}
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
