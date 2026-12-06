import React from 'react';
import {
  ArrowUpRight,
  BookOpenCheck,
  KeyRound,
  MessageSquare,
  ShieldAlert,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import type {
  ClassAttendanceReport,
  ClassEnrollment,
  ClassroomRecord,
  FeedbackDispatch,
  Observation,
  SchoolProfile,
  StudentAttendanceEntry,
  StudentRecord,
  Teacher,
  WeeklySummary,
} from '../types.ts';
import { computeEnrollmentRollupByLevel } from '../lib/enrollmentRollup.ts';
import { SchoolBadgeImage, TeacherAvatar } from './SchoolCrest.tsx';

export type WorkspaceTab =
  | 'overview'
  | 'monitoring'
  | 'classrooms'
  | 'attendance'
  | 'weekly'
  | 'feedback'
  | 'messaging'
  | 'analytics';

interface OverviewPortalProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  observations: Observation[];
  classroomRecords: ClassroomRecord[];
  classEnrollments: ClassEnrollment[];
  students: StudentRecord[];
  attendanceEntries: StudentAttendanceEntry[];
  classAttendanceReports: ClassAttendanceReport[];
  feedbackDispatches: FeedbackDispatch[];
  latestSummary?: WeeklySummary;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenObservationModal: () => void;
  onOpenAddTeacherModal: () => void;
  onOpenCalendarModal: () => void;
  onOpenPasskeyModal: () => void;
  onMessageTeacher: (teacherId: string) => void;
}

export const OverviewPortal: React.FC<OverviewPortalProps> = ({
  profile,
  teachers,
  observations,
  classroomRecords,
  classEnrollments,
  students,
  attendanceEntries,
  classAttendanceReports,
  feedbackDispatches,
  latestSummary,
  onNavigate,
  onOpenObservationModal,
  onOpenAddTeacherModal,
  onOpenCalendarModal,
  onOpenPasskeyModal,
  onMessageTeacher,
}) => {
  const totalScheduled = teachers.reduce((acc, t) => acc + t.lessonsScheduled, 0);
  const totalTaught = teachers.reduce((acc, t) => acc + t.lessonsTaught, 0);
  const totalAllocatedPeriods = teachers.reduce(
    (acc, t) => acc + (t.totalPeriodsAllocated ?? t.lessonsScheduled),
    0
  );
  const totalCoveredPeriods = teachers.reduce(
    (acc, t) => acc + (t.periodsCovered ?? t.lessonsTaught),
    0
  );
  const lessonCompletion =
    totalScheduled > 0 ? ((totalTaught / totalScheduled) * 100).toFixed(1) : '0.0';
  const avgSyllabus =
    teachers.length > 0
      ? (teachers.reduce((acc, t) => acc + t.syllabusActualPct, 0) / teachers.length).toFixed(1)
      : '0.0';
  const avgObs =
    teachers.length > 0
      ? (teachers.reduce((acc, t) => acc + t.observationAvg, 0) / teachers.length).toFixed(1)
      : '0.0';
  const avgPass =
    classroomRecords.length > 0
      ? (
          classroomRecords.reduce((acc, r) => acc + r.passRatePct, 0) / classroomRecords.length
        ).toFixed(1)
      : '0.0';

  const queuedFeedbackCount = feedbackDispatches.filter((f) => f.status === 'Queued').length;
  const attentionTeachers = teachers.filter(
    (t) => t.syllabusTargetPct - t.syllabusActualPct >= 7 || t.studentPassRate < 68 || t.observationAvg < 75
  );

  // Combine latest Student Leader Class Roll reports + individual attendance entries for activeDate
  const activeReportsByClass = new Map<string, ClassAttendanceReport>();
  for (const rep of classAttendanceReports) {
    if (rep.date === profile.activeDate) {
      const key = rep.className.toLowerCase();
      if (!activeReportsByClass.has(key)) {
        activeReportsByClass.set(key, rep);
      }
    }
  }
  const activeEntries = attendanceEntries.filter(
    (e) => e.date === profile.activeDate && !activeReportsByClass.has(e.className.toLowerCase())
  );
  const activePresentCount =
    Array.from(activeReportsByClass.values()).reduce((sum, r) => sum + r.studentsPresent, 0) +
    activeEntries.filter((e) => e.status === 'Present').length;
  const activeAbsentCount =
    Array.from(activeReportsByClass.values()).reduce((sum, r) => sum + r.studentsAbsent, 0) +
    activeEntries.filter((e) => e.status === 'Absent').length;
  const enrollmentRollup = computeEnrollmentRollupByLevel(
    classEnrollments,
    classAttendanceReports
  );
  const totalEnrolledStudents = Math.max(
    enrollmentRollup.grandTotalEnrolled,
    students.length
  );

  return (
    <div className="space-y-8">
      {/* Front-End School Identity Showcase */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="h-2 bg-gradient-to-r from-school-blue via-school-gold to-school-red" />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <SchoolBadgeImage size="lg" />
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="font-semibold text-school-red">{profile.location}</span>
                  <span aria-hidden="true">·</span>
                  <span>Est. {profile.founded}</span>
                  <span aria-hidden="true">·</span>
                  <span>{profile.poBox}</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-school-blue tracking-tight">
                  {profile.name}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {profile.directorTitle} — {profile.directorName}. Centralized supervision of classroom
                  instruction, learner assessment outcomes, weekly faculty progress, and automated coaching feedback.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                  <span className="font-semibold text-school-blue">Official Motto:</span>
                  <span className="italic font-semibold text-school-red">“{profile.motto}”</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-school-blue tabular-nums">
                    {profile.termChoice} · {profile.academicYear} (Week {profile.currentWeek})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Date: {profile.activeDate}
                    {profile.activeTime ? ` · ${profile.activeTime}` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenAddTeacherModal}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add Teacher Manually
              </button>
              <button
                type="button"
                onClick={onOpenCalendarModal}
                className="px-4 py-2 rounded-lg border border-school-blue/25 bg-white hover:bg-slate-50 text-school-blue text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Change Year, Term & Dates
              </button>
              <button
                type="button"
                onClick={onOpenObservationModal}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Log Classroom Observation
              </button>
              <button
                type="button"
                onClick={onOpenPasskeyModal}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-school-blue text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Change Passkey
              </button>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="text-xs font-semibold text-school-blue">School Vision</p>
              <p className="mt-1 text-slate-600 leading-relaxed">{profile.vision}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-school-blue">School Mission</p>
              <p className="mt-1 text-slate-600 leading-relaxed">{profile.mission}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-school-blue">Core Values</p>
              <p className="mt-1 text-slate-600 leading-relaxed">
                {profile.coreValues.join(' · ')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Tabular Supervision KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Lesson & Period Fulfillment</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {lessonCompletion}%
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {totalCoveredPeriods} of {totalAllocatedPeriods} periods covered ({totalTaught}/{totalScheduled} wk)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Mean Syllabus Coverage</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {avgSyllabus}%
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            Term III Week {profile.currentWeek} benchmark: 82.0%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Classroom Observation Avg</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {avgObs}%
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {observations.length} formal evaluations logged
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Student Assessment Pass Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-school-red tabular-nums">
            {avgPass}%
          </p>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {queuedFeedbackCount} automated feedback drafts queued
          </p>
        </div>
      </section>

      {/* Main Supervision Matrix & Priority Interventions */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-school-blue">
                Faculty Teaching & Learner Outcome Matrix
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live correlation of teacher syllabus pace, pedagogy observation, and stream pass rate
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="inline-flex items-center gap-1 text-xs font-medium text-school-red hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Teachers
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {teachers.length === 0 ? (
            <div className="p-10 text-center space-y-4">
              <p className="text-sm font-semibold text-school-blue">
                No Teachers Entered Yet
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                Add Arua Public Secondary School teachers manually to begin tracking lesson delivery,
                classroom observations, student assessment results, and direct messaging.
              </p>
              <button
                type="button"
                onClick={onOpenAddTeacherModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add First Teacher
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-5">Faculty Member</th>
                    <th className="py-2.5 px-3 text-right">Syllabus</th>
                    <th className="py-2.5 px-3 text-right">Obs Avg</th>
                    <th className="py-2.5 px-3 text-right">Pass Rate</th>
                    <th className="py-2.5 px-3">Scheme</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {teachers.map((t) => {
                    const syllabusGap = t.syllabusTargetPct - t.syllabusActualPct;
                    const needsReview = syllabusGap >= 7 || t.studentPassRate < 68 || t.observationAvg < 75;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-5">
                          <div className="flex items-center gap-3">
                            <TeacherAvatar name={t.name} avatarUrl={t.avatarUrl} size="sm" />
                            <div className="min-w-0">
                              <p className="font-medium text-school-blue truncate">{t.name}</p>
                              <p className="text-xs text-slate-500 truncate">
                                {t.department} · {t.subjects[0]}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                          <span className={syllabusGap >= 7 ? 'font-semibold text-amber-700' : 'text-slate-700'}>
                            {t.syllabusActualPct}%
                          </span>
                          <span className="text-slate-400"> / {t.syllabusTargetPct}%</span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-medium text-school-blue">
                          {t.observationAvg}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                          <span className={t.studentPassRate < 68 ? 'font-semibold text-red-700' : 'font-medium text-emerald-700'}>
                            {t.studentPassRate}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs">
                          <span
                            className={
                              t.schemeStatus === 'Up to Date'
                                ? 'text-emerald-700 font-medium'
                                : t.schemeStatus === 'Pending Review'
                                  ? 'text-amber-700 font-medium'
                                  : 'text-red-700 font-medium'
                            }
                          >
                            {t.schemeStatus}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => onMessageTeacher(t.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              needsReview
                                ? 'bg-school-red/10 text-school-red hover:bg-school-red/15'
                                : 'text-slate-600 hover:text-school-blue hover:bg-slate-100'
                            }`}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Message
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Column: Intervention Alerts & Latest Weekly Summary */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-school-red" />
                <h3 className="text-sm font-semibold text-school-blue">Supervision Attention List</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('feedback')}
                className="text-xs font-medium text-school-red hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Feedback Engine
              </button>
            </div>

            {attentionTeachers.length === 0 ? (
              <p className="py-6 text-xs text-slate-500">
                {teachers.length === 0
                  ? 'Supervision alerts will appear automatically once teachers and observations are logged.'
                  : 'All monitored teachers are currently meeting syllabus and classroom pass-rate targets.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 mt-1">
                {attentionTeachers.map((t) => (
                  <li key={t.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-school-blue">{t.name}</p>
                      <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                        {t.subjects[0]} · Syllabus {t.syllabusActualPct}% · Pass {t.studentPassRate}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('feedback')}
                      className="text-xs font-medium text-school-red hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Review
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 text-school-blue" />
                <h3 className="text-sm font-semibold text-school-blue">Weekly Progress Summary</h3>
              </div>
              {latestSummary && (
                <span className="text-xs text-slate-500 tabular-nums">{latestSummary.weekLabel}</span>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-600 leading-relaxed">
              {latestSummary
                ? latestSummary.highlights
                : 'Compile your first weekly progress summary once faculty teaching logs and observations are recorded.'}
            </p>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {latestSummary ? `Status: ${latestSummary.status}` : 'Ready to compile'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('weekly')}
                className="inline-flex items-center gap-1 text-xs font-medium text-school-blue hover:text-school-red whitespace-nowrap shrink-0 cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Open Weekly Reports
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-school-blue">
                Student Enrollment & Class Attendance
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {profile.activeDate}
                {profile.activeTime ? ` · ${profile.activeTime}` : ''}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="font-mono text-lg font-semibold text-school-blue tabular-nums">
                  {totalEnrolledStudents}
                </p>
                <p className="text-xs text-slate-500">Enrolled</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                  {activePresentCount}
                </p>
                <p className="text-xs text-slate-500">Present</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-school-red tabular-nums">
                  {activeAbsentCount}
                </p>
                <p className="text-xs text-slate-500">Absent</p>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-center">
              {enrollmentRollup.levels.map((lvl) => (
                <div
                  key={lvl.level}
                  className="rounded-md bg-slate-50 border border-slate-200/70 px-2 py-1.5"
                >
                  <p className="text-[11px] font-semibold text-school-blue">{lvl.level}</p>
                  <p className="font-mono text-xs font-bold text-slate-800 tabular-nums">
                    {lvl.totalEnrolled}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500 tabular-nums">
                {classAttendanceReports.length} class roll{classAttendanceReports.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center gap-1 text-xs font-medium text-school-red hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Monitor Attendance
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
