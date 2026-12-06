import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, CheckCircle2, ClipboardList, FilePlus2, Printer } from 'lucide-react';
import type {
  ClassAttendanceReport,
  ClassroomRecord,
  Observation,
  SchoolProfile,
  Teacher,
  WeeklySummary,
} from '../types.ts';
import { SchoolCrestMottoBanner } from './SchoolCrest.tsx';

interface WeeklySummariesViewProps {
  profile: SchoolProfile;
  summaries: WeeklySummary[];
  teachers: Teacher[];
  observations: Observation[];
  classroomRecords: ClassroomRecord[];
  classAttendanceReports: ClassAttendanceReport[];
  onCompileWeekly: (payload: {
    academicYear: number;
    termChoice: string;
    weekNumber: number;
    startDate: string;
    endDate: string;
    dateRange: string;
    directorRemarks: string;
    status: 'Draft' | 'Published';
  }) => Promise<WeeklySummary>;
  onUpdateSummary: (id: string, patch: Partial<WeeklySummary>) => Promise<void>;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function computeFiveLearningDates(startIso: string): string[] {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(startIso)
    ? new Date(`${startIso}T12:00:00Z`)
    : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const dates: string[] = [];
  const cursor = new Date(safeDate.getTime());
  while (dates.length < 5) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function getMondayOfDate(iso: string): string {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T12:00:00Z`)
    : new Date();
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const dow = d.getUTCDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export const WeeklySummariesView: React.FC<WeeklySummariesViewProps> = ({
  profile,
  summaries,
  teachers,
  observations,
  classroomRecords,
  classAttendanceReports,
  onCompileWeekly,
  onUpdateSummary,
}) => {
  const [yearFilter, setYearFilter] = useState<string>('All');
  const [termFilter, setTermFilter] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string>(summaries[0]?.id ?? '');
  const [activeDocTab, setActiveDocTab] = useState<'summary' | 'form'>('summary');
  const [remarksDraft, setRemarksDraft] = useState('');
  const [dateRangeDraft, setDateRangeDraft] = useState('');

  const [cycleYear, setCycleYear] = useState(profile.academicYear || 2026);
  const [cycleTerm, setCycleTerm] = useState(profile.termChoice || 'Term III');
  const [cycleWeek, setCycleWeek] = useState(
    summaries.length > 0 ? summaries[0].weekNumber + 1 : profile.currentWeek || 1
  );
  const [cycleStartDate, setCycleStartDate] = useState(() =>
    getMondayOfDate(profile.activeDate || new Date().toISOString().slice(0, 10))
  );
  const [cycleRemarks, setCycleRemarks] = useState('');
  const [compiling, setCompiling] = useState(false);

  const cycleDates = useMemo(() => computeFiveLearningDates(cycleStartDate), [cycleStartDate]);
  const cycleEndDate = cycleDates[cycleDates.length - 1] || cycleStartDate;

  const liveFiveDayPreview = useMemo(() => {
    return cycleDates.map((dt, idx) => {
      const obsCount = observations.filter((o) => o.date === dt).length;
      const assCount = classroomRecords.filter((r) => r.date === dt).length;
      const rolls = classAttendanceReports.filter((r) => r.date === dt);
      const presentSum = rolls.reduce((s, r) => s + r.studentsPresent, 0);
      const absentSum = rolls.reduce((s, r) => s + r.studentsAbsent, 0);
      const d = new Date(`${dt}T12:00:00Z`);
      const dayShort = WEEKDAY_NAMES[d.getUTCDay()] || 'Day';
      const hasActivity = obsCount > 0 || assCount > 0 || rolls.length > 0;
      return {
        date: dt,
        dayLabel: `Day ${idx + 1} (${dayShort})`,
        obsCount,
        assCount,
        rollsCount: rolls.length,
        presentSum,
        absentSum,
        hasActivity,
      };
    });
  }, [cycleDates, observations, classroomRecords, classAttendanceReports]);

  const loggedDaysCount = liveFiveDayPreview.filter((d) => d.hasActivity).length;

  const filteredSummaries = useMemo(() => {
    return summaries.filter((s) => {
      const okYear =
        yearFilter === 'All' || String(s.academicYear || profile.academicYear) === yearFilter;
      const okTerm =
        termFilter === 'All' || (s.termChoice || profile.termChoice) === termFilter;
      return okYear && okTerm;
    });
  }, [summaries, yearFilter, termFilter, profile.academicYear, profile.termChoice]);

  const selected =
    filteredSummaries.find((s) => s.id === selectedId) ?? filteredSummaries[0];

  useEffect(() => {
    if (selected) {
      setRemarksDraft(selected.directorRemarks);
      setDateRangeDraft(selected.dateRange);
    }
  }, [selected?.id, selected?.directorRemarks, selected?.dateRange]);

  const handleGeneratePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setCompiling(true);
    try {
      const created = await onCompileWeekly({
        academicYear: cycleYear,
        termChoice: cycleTerm,
        weekNumber: cycleWeek,
        startDate: cycleDates[0],
        endDate: cycleEndDate,
        dateRange: `${cycleDates[0]} to ${cycleEndDate}`,
        directorRemarks:
          cycleRemarks.trim() ||
          `5-day learning cycle report, supervision form, and summary for Week ${cycleWeek} (${cycleDates[0]} to ${cycleEndDate}).`,
        status: 'Draft',
      });
      setSelectedId(created.id);
      setCycleWeek((w) => w + 1);
      setCycleRemarks('');
    } finally {
      setCompiling(false);
    }
  };

  const selectedTeacherRows = useMemo(() => {
    if (selected?.teacherSnapshot && selected.teacherSnapshot.length > 0) {
      return selected.teacherSnapshot.map((r) => {
        const allocated = r.totalPeriodsAllocated ?? r.lessonsScheduled;
        const covered = r.periodsCovered ?? r.lessonsTaught;
        const missed = r.periodsMissed ?? Math.max(0, allocated - covered);
        const taught = r.taughtInWeek ?? (covered > 0 || r.lessonsTaught > 0);
        return {
          ...r,
          totalPeriodsAllocated: allocated,
          periodsCovered: covered,
          periodsMissed: missed,
          taughtInWeek: taught,
        };
      });
    }
    return teachers.map((t) => {
      const allocated = t.totalPeriodsAllocated ?? t.lessonsScheduled;
      const covered = t.periodsCovered ?? t.lessonsTaught;
      return {
        teacherId: t.id,
        teacherName: t.name,
        department: t.department,
        lessonsTaught: t.lessonsTaught,
        lessonsScheduled: t.lessonsScheduled,
        totalPeriodsAllocated: allocated,
        periodsCovered: covered,
        periodsMissed: Math.max(0, allocated - covered),
        taughtInWeek: covered > 0 || t.lessonsTaught > 0,
        syllabusActualPct: t.syllabusActualPct,
        syllabusTargetPct: t.syllabusTargetPct,
        observationAvg: t.observationAvg,
        studentPassRate: t.studentPassRate,
        schemeStatus: t.schemeStatus,
      };
    });
  }, [selected, teachers]);

  const weeklyTeachingMetrics = useMemo(() => {
    const totalTeachersCount = selected?.totalTeachersCount ?? selectedTeacherRows.length;
    const teachersTaughtCount =
      selected?.teachersTaughtCount ??
      selectedTeacherRows.filter((r) => r.taughtInWeek).length;
    const totalPeriodsHad =
      selected?.totalPeriodsHad ??
      selectedTeacherRows.reduce((s, r) => s + (r.totalPeriodsAllocated ?? r.lessonsScheduled), 0);
    const totalPeriodsFulfilled =
      selected?.totalPeriodsFulfilled ??
      selectedTeacherRows.reduce((s, r) => s + (r.periodsCovered ?? r.lessonsTaught), 0);
    const totalPeriodsMissed =
      selected?.totalPeriodsMissed ?? Math.max(0, totalPeriodsHad - totalPeriodsFulfilled);
    return {
      totalTeachersCount,
      teachersTaughtCount,
      totalPeriodsHad,
      totalPeriodsFulfilled,
      totalPeriodsMissed,
    };
  }, [selected, selectedTeacherRows]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-semibold text-school-blue">
            5-Day Learning Cycle · Report, Form & Summary
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track each 5-day learning cycle and press Generate Report, Form & Summary to produce the complete weekly summary and official supervision form.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {selected && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-school-blue text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Report & Form
            </button>
          )}
        </div>
      </div>

      {/* 5-Day Learning Cycle Generator Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-school-blue text-white shrink-0">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-school-blue">
                5-Day Learning Cycle Generator
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Covers 5 school learning days ({cycleDates[0]} to {cycleEndDate}) ·{' '}
                <span className="font-mono font-semibold text-school-blue tabular-nums">
                  {loggedDaysCount}/5 days
                </span>{' '}
                with recorded activity
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGeneratePackage}
            disabled={compiling}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <FilePlus2 className="w-4 h-4" />
            {compiling ? 'Generating Package...' : 'Generate Report, Form & Summary'}
          </button>
        </div>

        {/* 5-Day Cycle Configuration Inputs */}
        <form onSubmit={handleGeneratePackage} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1">Academic Year</label>
            <input
              type="number"
              min={2020}
              max={2040}
              value={cycleYear}
              onChange={(e) => setCycleYear(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs text-school-blue"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1">Term Choice</label>
            <select
              value={cycleTerm}
              onChange={(e) => setCycleTerm(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-school-blue"
            >
              <option value="Term I">Term I</option>
              <option value="Term II">Term II</option>
              <option value="Term III">Term III</option>
              <option value="Holiday Remedial">Holiday Remedial</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1">Week #</label>
            <input
              type="number"
              min={1}
              max={20}
              value={cycleWeek}
              onChange={(e) => setCycleWeek(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs text-school-blue"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1">
              Day 1 Start Date (5-Day Cycle)
            </label>
            <input
              type="date"
              value={cycleStartDate}
              onChange={(e) => setCycleStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs text-school-blue"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1">
              Director Note (Optional)
            </label>
            <input
              type="text"
              value={cycleRemarks}
              onChange={(e) => setCycleRemarks(e.target.value)}
              placeholder="Optional summary note..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-school-blue"
            />
          </div>
        </form>

        {/* 5 Learning Days Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          {liveFiveDayPreview.map((day) => (
            <div
              key={day.date}
              className={`rounded-lg border p-3 ${
                day.hasActivity
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-school-blue">{day.dayLabel}</span>
                <span
                  className={`text-[11px] font-medium ${
                    day.hasActivity ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {day.hasActivity ? 'Logged' : 'Open'}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">{day.date}</p>
              <p className="mt-2 text-[11px] text-slate-600 tabular-nums">
                {day.rollsCount} roll{day.rollsCount === 1 ? '' : 's'} · {day.obsCount} obs ·{' '}
                {day.assCount} assess
              </p>
            </div>
          ))}
        </div>
      </section>

      {summaries.length === 0 ? (
        <div className="space-y-6">
          <SchoolCrestMottoBanner
            profile={profile}
            documentTitle="5-Day Weekly Report, Form & Summary Studio"
            documentSubtitle={`Prepared by ${profile.directorName} (${profile.directorTitle})`}
            compact
          />
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-school-blue">
              Ready to Generate Your First 5-Day Report, Form & Summary
            </p>
            <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
              Once 5 days of learning are complete (or whenever ready to review the current 5-day window), click “Generate Report, Form & Summary” above to produce the compiled weekly summary, daily 5-day attendance ledger, and printable official supervision form.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Week Selector + Year/Term Filters + Document View Toggle */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 no-print">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {filteredSummaries.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => setSelectedId(ws.id)}
                  className={`px-4 py-2.5 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected?.id === ws.id
                      ? 'border-school-blue bg-school-blue text-white'
                      : 'border-slate-200 bg-white text-school-blue hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold">{ws.weekLabel}</p>
                  <p
                    className={`text-xs mt-0.5 tabular-nums ${
                      selected?.id === ws.id ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {ws.dateRange} · {ws.status}
                  </p>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveDocTab('summary')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    activeDocTab === 'summary'
                      ? 'bg-white text-school-blue shadow-sm'
                      : 'text-slate-600 hover:text-school-blue'
                  }`}
                >
                  Weekly Summary & Report
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDocTab('form')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    activeDocTab === 'form'
                      ? 'bg-white text-school-blue shadow-sm'
                      : 'text-slate-600 hover:text-school-blue'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  Official Weekly Form
                </button>
              </div>

              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-school-blue font-mono"
              >
                <option value="All">All Years</option>
                {Array.from(
                  new Set(summaries.map((s) => String(s.academicYear || profile.academicYear)))
                ).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <select
                value={termFilter}
                onChange={(e) => setTermFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-school-blue"
              >
                {['All', 'Term I', 'Term II', 'Term III'].map((tm) => (
                  <option key={tm} value={tm}>
                    {tm === 'All' ? 'All Terms' : tm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selected && (
            <div className="space-y-6">
              <SchoolCrestMottoBanner
                profile={profile}
                documentTitle={
                  activeDocTab === 'form'
                    ? `Official 5-Day Supervision Form — ${selected.weekLabel}`
                    : `5-Day Weekly Report & Summary — ${selected.weekLabel}`
                }
                documentSubtitle={`5-Day Cycle: ${selected.dateRange} (${
                  selected.learningDaysLogged ?? 5
                }/${selected.learningDaysCount ?? 5} learning days logged) · Prepared by ${
                  profile.directorName
                }`}
                compact
              />

              {activeDocTab === 'summary' ? (
                <>
                  {/* Automated Weekly Teaching & Periods Compilation Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-school-blue/25 bg-school-blue/5 p-4">
                      <p className="text-xs font-medium text-school-blue">
                        Teachers Taught This Week
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold text-school-blue tabular-nums">
                        {weeklyTeachingMetrics.teachersTaughtCount} /{' '}
                        {weeklyTeachingMetrics.totalTeachersCount}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                        {weeklyTeachingMetrics.totalTeachersCount > 0
                          ? `${Math.round(
                              (weeklyTeachingMetrics.teachersTaughtCount /
                                weeklyTeachingMetrics.totalTeachersCount) *
                                100
                            )}% active faculty taught`
                          : 'No teachers registered yet'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-600">
                        Total Periods Had (Week)
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold text-school-blue tabular-nums">
                        {weeklyTeachingMetrics.totalPeriodsHad}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Scheduled periods across faculty
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                      <p className="text-xs font-medium text-emerald-800">
                        Periods Fulfilled
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                        {weeklyTeachingMetrics.totalPeriodsFulfilled}
                      </p>
                      <p className="mt-0.5 text-[11px] text-emerald-700 tabular-nums">
                        {weeklyTeachingMetrics.totalPeriodsHad > 0
                          ? `${Math.round(
                              (weeklyTeachingMetrics.totalPeriodsFulfilled /
                                weeklyTeachingMetrics.totalPeriodsHad) *
                                100
                            )}% fulfillment rate`
                          : '0% fulfillment'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
                      <p className="text-xs font-medium text-school-red">
                        Periods Missed
                      </p>
                      <p className="mt-1 font-mono text-2xl font-bold text-school-red tabular-nums">
                        {weeklyTeachingMetrics.totalPeriodsMissed}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Unfulfilled periods this week
                      </p>
                    </div>
                  </div>

                  {/* 6-Card Tabular KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Lesson Delivery</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-school-blue tabular-nums">
                        {selected.lessonsCompletionPct}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Avg Syllabus</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-school-blue tabular-nums">
                        {selected.avgSyllabusPct}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Observations</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-school-blue tabular-nums">
                        {selected.observationsConducted}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Observation Avg</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-school-blue tabular-nums">
                        {selected.avgObservationScore}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">Class Pass Rate</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-school-red tabular-nums">
                        {selected.avgClassPassRate}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs text-slate-500">5-Day Student Att.</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
                        {selected.studentAttendancePct ?? 0}%
                      </p>
                      {(selected.totalStudentsPresent || selected.totalStudentsAbsent) ? (
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          {selected.totalStudentsPresent ?? 0}P / {selected.totalStudentsAbsent ?? 0}A
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {/* 5-Day Learning Cycle Daily Breakdown Table */}
                  {selected.dailyBreakdown && selected.dailyBreakdown.length > 0 && (
                    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-school-blue">
                            5-Day Learning Cycle Daily Ledger
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Day-by-day summary across the 5 school learning days ({selected.startDate} to{' '}
                            {selected.endDate})
                          </p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-school-blue tabular-nums">
                          {selected.learningDaysLogged ?? 0} / {selected.learningDaysCount ?? 5} Days Active
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                              <th className="py-2.5 px-5">Learning Day</th>
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-3 text-right">Class Rolls</th>
                              <th className="py-2.5 px-3 text-right">Present</th>
                              <th className="py-2.5 px-3 text-right">Absent</th>
                              <th className="py-2.5 px-3 text-right">Observations</th>
                              <th className="py-2.5 px-3 text-right">Assessments</th>
                              <th className="py-2.5 px-5 text-right">Day Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selected.dailyBreakdown.map((d) => (
                              <tr key={d.date}>
                                <td className="py-2.5 px-5 font-medium text-school-blue">{d.dayLabel}</td>
                                <td className="py-2.5 px-3 font-mono text-xs tabular-nums text-slate-600">
                                  {d.date}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                                  {d.classReportsCount}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700">
                                  {d.studentsPresent}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-red">
                                  {d.studentsAbsent}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                                  {d.observationsCount}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                                  {d.assessmentsCount}
                                </td>
                                <td className="py-2.5 px-5 text-right text-xs font-medium">
                                  <span
                                    className={
                                      d.hasActivity ? 'text-emerald-700' : 'text-slate-400'
                                    }
                                  >
                                    {d.hasActivity ? 'Recorded' : 'No Entries'}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}

                  {/* Narrative Report & Official Remarks */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <h3 className="text-sm font-semibold text-school-blue">
                          Instructional & Attendance Highlights
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                          {selected.highlights}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-school-red">
                          Support & Follow-Up Priorities
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                          {selected.supportPriorities}
                        </p>
                      </div>
                    </div>

                    <div className="pt-5 border-t border-slate-100 space-y-4">
                      <div className="no-print">
                        <label className="block text-xs font-semibold text-school-blue mb-1">
                          Reporting Date Window
                        </label>
                        <input
                          type="text"
                          value={dateRangeDraft}
                          onChange={(e) => setDateRangeDraft(e.target.value)}
                          className="w-full sm:w-80 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono text-school-blue"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-sm font-semibold text-school-blue">
                            Director of Studies Official Remarks
                          </label>
                          <span className="text-xs text-slate-500">
                            Status: <strong className="text-school-blue">{selected.status}</strong>
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          value={remarksDraft}
                          onChange={(e) => setRemarksDraft(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:border-school-blue"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-3 no-print">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSummary(selected.id, {
                              directorRemarks: remarksDraft,
                              dateRange: dateRangeDraft,
                            })
                          }
                          className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-school-blue hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Save Dates & Remarks
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSummary(selected.id, {
                              directorRemarks: remarksDraft,
                              dateRange: dateRangeDraft,
                              status: selected.status === 'Published' ? 'Draft' : 'Published',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-school-blue hover:bg-school-blue-deep text-white text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {selected.status === 'Published'
                            ? 'Revert to Draft'
                            : 'Publish Official Summary'}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                /* Official Weekly Supervision Form */
                <div className="space-y-6">
                  {/* Form Header Metadata Grid */}
                  <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
                      <div>
                        <p className="text-slate-500">Academic Year</p>
                        <p className="mt-1 font-mono font-semibold text-school-blue">
                          {selected.academicYear || profile.academicYear}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Term</p>
                        <p className="mt-1 font-semibold text-school-blue">
                          {selected.termChoice || profile.termChoice}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Cycle Week</p>
                        <p className="mt-1 font-mono font-semibold text-school-blue">
                          Week {selected.weekNumber}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">5-Day Window</p>
                        <p className="mt-1 font-mono font-semibold text-school-blue">
                          {selected.dateRange}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Learning Days</p>
                        <p className="mt-1 font-mono font-semibold text-emerald-700">
                          {selected.learningDaysLogged ?? 5} / {selected.learningDaysCount ?? 5} Days
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">Form Status</p>
                        <p className="mt-1 font-semibold text-school-red">{selected.status}</p>
                      </div>
                    </div>
                  </section>

                  {/* Part A: Teacher Weekly Progress Form Table */}
                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-school-blue">
                          Part A · Teacher Weekly Progress Form
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Lesson delivery, syllabus coverage, observation averages, and scheme status
                        </p>
                      </div>
                      <span className="text-xs text-school-red italic font-display font-semibold">
                        “{profile.motto}”
                      </span>
                    </div>
                    {selectedTeacherRows.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No teachers entered in the faculty directory for this form yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                              <th className="py-2.5 px-5">Teacher</th>
                              <th className="py-2.5 px-3">Department</th>
                              <th className="py-2.5 px-3 text-right">Periods Had</th>
                              <th className="py-2.5 px-3 text-right">Periods Fulfilled</th>
                              <th className="py-2.5 px-3 text-right">Periods Missed</th>
                              <th className="py-2.5 px-3">Taught Status</th>
                              <th className="py-2.5 px-3 text-right">Syllabus</th>
                              <th className="py-2.5 px-3 text-right">Obs Score</th>
                              <th className="py-2.5 px-5 text-right">Scheme</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedTeacherRows.map((t) => {
                              const allocated = t.totalPeriodsAllocated ?? t.lessonsScheduled;
                              const covered = t.periodsCovered ?? t.lessonsTaught;
                              const missed = t.periodsMissed ?? Math.max(0, allocated - covered);
                              const pct =
                                allocated > 0
                                  ? Math.min(100, Math.round((covered / allocated) * 100))
                                  : 0;
                              return (
                                <tr key={t.teacherId}>
                                  <td className="py-2.5 px-5 font-medium text-school-blue">
                                    {t.teacherName}
                                  </td>
                                  <td className="py-2.5 px-3 text-xs text-slate-600">{t.department}</td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-blue">
                                    {allocated}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700">
                                    {covered} ({pct}%)
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-red">
                                    {missed}
                                  </td>
                                  <td className="py-2.5 px-3 text-xs font-medium whitespace-nowrap">
                                    <span
                                      className={
                                        t.taughtInWeek ? 'text-emerald-700' : 'text-school-red'
                                      }
                                    >
                                      {t.taughtInWeek ? 'Taught' : 'No Lessons'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                                    {t.syllabusActualPct}% / {t.syllabusTargetPct}%
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                                    {t.observationAvg}%
                                  </td>
                                  <td className="py-2.5 px-5 text-right text-xs font-medium text-slate-700">
                                    {t.schemeStatus}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Part B: Class Enrollment & Attendance Roll Form Table */}
                  <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-school-blue">
                          Part B · Class Enrollment & 5-Day Attendance Form
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Aggregated from Student Leader O-Level & A-Level class rolls across the 5 learning days
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-school-blue tabular-nums">
                        Overall: {selected.studentAttendancePct ?? 0}%
                      </span>
                    </div>
                    {!selected.classAttendanceSnapshot || selected.classAttendanceSnapshot.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No class attendance rolls were logged during this 5-day cycle window.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                              <th className="py-2.5 px-5">Class & Section</th>
                              <th className="py-2.5 px-3">Level</th>
                              <th className="py-2.5 px-3 text-right">Enrollment</th>
                              <th className="py-2.5 px-3 text-right">Avg Present</th>
                              <th className="py-2.5 px-3 text-right">Avg Absent</th>
                              <th className="py-2.5 px-3 text-right">Attendance %</th>
                              <th className="py-2.5 px-5 text-right">Rolls Logged</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selected.classAttendanceSnapshot.map((row) => (
                              <tr key={row.className}>
                                <td className="py-2.5 px-5 font-medium text-school-blue">
                                  {row.className}
                                </td>
                                <td className="py-2.5 px-3 text-xs text-slate-600">
                                  {row.academicLevel || 'Class Roll'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs">
                                  {row.totalEnrolled}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700">
                                  {row.avgPresent}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-red">
                                  {row.avgAbsent}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-blue">
                                  {row.attendancePct}%
                                </td>
                                <td className="py-2.5 px-5 text-right font-mono tabular-nums text-xs text-slate-600">
                                  {row.reportsCount}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Part C: Official Sign-Off & Remarks */}
                  <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                    <div>
                      <h3 className="text-sm font-semibold text-school-blue">
                        Part C · Director of Studies Supervision Sign-Off
                      </h3>
                      <p className="mt-2 text-sm text-slate-700 leading-relaxed">
                        {selected.directorRemarks}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200 text-xs text-slate-600">
                      <div>
                        <p className="border-b border-slate-300 pb-6 font-medium text-school-blue">
                          {profile.directorName}
                        </p>
                        <p className="mt-1.5">{profile.directorTitle}</p>
                      </div>
                      <div>
                        <p className="border-b border-slate-300 pb-6" />
                        <p className="mt-1.5">Headteacher Verification Signature</p>
                      </div>
                      <div>
                        <p className="border-b border-slate-300 pb-6 font-mono tabular-nums">
                          {selected.compiledAt.slice(0, 10)}
                        </p>
                        <p className="mt-1.5">Official Stamp & Date</p>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
