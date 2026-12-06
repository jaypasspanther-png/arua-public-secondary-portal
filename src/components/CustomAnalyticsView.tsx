import React, { useMemo, useState } from 'react';
import { Download, Printer, Save } from 'lucide-react';
import type {
  ClassroomRecord,
  CustomReport,
  SchoolProfile,
  Teacher,
} from '../types.ts';
import { SchoolCrestMottoBanner } from './SchoolCrest.tsx';

interface CustomAnalyticsViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  classroomRecords: ClassroomRecord[];
  savedReports: CustomReport[];
  onSaveReport: (payload: Partial<CustomReport>) => Promise<CustomReport>;
}

type MetricFocus = CustomReport['metricFocus'];

export const CustomAnalyticsView: React.FC<CustomAnalyticsViewProps> = ({
  profile,
  teachers,
  classroomRecords,
  savedReports,
  onSaveReport,
}) => {
  const allStreams = useMemo(
    () => Array.from(new Set(classroomRecords.map((r) => r.stream))),
    [classroomRecords]
  );
  const allDepts = useMemo(
    () => Array.from(new Set(teachers.map((t) => t.department))),
    [teachers]
  );
  const allYears = useMemo(
    () =>
      Array.from(
        new Set([
          profile.academicYear,
          ...classroomRecords.map((r) => r.academicYear || profile.academicYear),
        ])
      ).sort((a, b) => b - a),
    [classroomRecords, profile.academicYear]
  );

  const [reportTitle, setReportTitle] = useState('Academic Performance & Supervision Audit');
  const [selectedYear, setSelectedYear] = useState<number | 'All'>('All');
  const [selectedTerm, setSelectedTerm] = useState<string>('All');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [selectedStreams, setSelectedStreams] = useState<string[]>(allStreams);
  const [selectedDepts, setSelectedDepts] = useState<string[]>(allDepts);
  const [metricFocus, setMetricFocus] = useState<MetricFocus>('overall');
  const [executiveNotes, setExecutiveNotes] = useState(
    'Cross-stream evaluation comparing instructional observation metrics, syllabus pacing, learner attendance, and examination pass rates.'
  );
  const [saving, setSaving] = useState(false);

  const activeStreams = selectedStreams.length > 0 ? selectedStreams : allStreams;
  const activeDepts = selectedDepts.length > 0 ? selectedDepts : allDepts;

  const toggleStream = (stream: string) => {
    setSelectedStreams((prev) => {
      const base = prev.length > 0 ? prev : allStreams;
      return base.includes(stream)
        ? base.length > 1
          ? base.filter((s) => s !== stream)
          : base
        : [...base, stream];
    });
  };

  const toggleDept = (dept: string) => {
    setSelectedDepts((prev) => {
      const base = prev.length > 0 ? prev : allDepts;
      return base.includes(dept)
        ? base.length > 1
          ? base.filter((d) => d !== dept)
          : base
        : [...base, dept];
    });
  };

  const filteredRecords = useMemo(
    () =>
      classroomRecords.filter((r) => {
        const okStream = activeStreams.length === 0 || activeStreams.includes(r.stream);
        const okDept = activeDepts.length === 0 || activeDepts.includes(r.department);
        const okYear =
          selectedYear === 'All' || (r.academicYear || profile.academicYear) === selectedYear;
        const okTerm =
          selectedTerm === 'All' || (r.termChoice || profile.termChoice) === selectedTerm;
        const okFrom = !dateFrom || r.date >= dateFrom;
        const okTo = !dateTo || r.date <= dateTo;
        return okStream && okDept && okYear && okTerm && okFrom && okTo;
      }),
    [
      classroomRecords,
      activeStreams,
      activeDepts,
      selectedYear,
      selectedTerm,
      dateFrom,
      dateTo,
      profile.academicYear,
      profile.termChoice,
    ]
  );

  const filteredTeachers = useMemo(
    () =>
      teachers.filter((t) => activeDepts.length === 0 || activeDepts.includes(t.department)),
    [teachers, activeDepts]
  );

  const aggregate = useMemo(() => {
    const recCount = filteredRecords.length;
    const meanScore = recCount
      ? (filteredRecords.reduce((s, r) => s + r.meanScore, 0) / recCount).toFixed(1)
      : '0.0';
    const passRate = recCount
      ? (filteredRecords.reduce((s, r) => s + r.passRatePct, 0) / recCount).toFixed(1)
      : '0.0';
    const attendance = recCount
      ? (filteredRecords.reduce((s, r) => s + r.attendancePct, 0) / recCount).toFixed(1)
      : '0.0';
    const syllabus = filteredTeachers.length
      ? (filteredTeachers.reduce((s, t) => s + t.syllabusActualPct, 0) / filteredTeachers.length).toFixed(1)
      : '0.0';
    return { meanScore, passRate, attendance, syllabus };
  }, [filteredRecords, filteredTeachers]);

  const handleSaveSnapshot = async () => {
    setSaving(true);
    try {
      await onSaveReport({
        title: reportTitle,
        academicYear: selectedYear,
        termChoice: selectedTerm,
        dateFrom,
        dateTo,
        streams: activeStreams.length > 0 ? activeStreams : ['All Streams'],
        departments: activeDepts.length > 0 ? activeDepts : ['All Departments'],
        metricFocus,
        executiveNotes,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCsv = () => {
    const headers = [
      'Stream',
      'Subject',
      'Department',
      'Teacher',
      'Assessment',
      'AcademicYear',
      'Term',
      'Date',
      'AttendancePct',
      'MeanScore',
      'PassRatePct',
      'Distinctions',
      'NeedsSupport',
      'DiagnosticNote',
    ];
    const rows = filteredRecords.map((r) => [
      r.stream,
      r.subject,
      r.department,
      r.teacherName,
      r.assessmentType,
      r.academicYear || profile.academicYear,
      r.termChoice || profile.termChoice,
      r.date,
      r.attendancePct,
      r.meanScore,
      r.passRatePct,
      r.distinctionCount,
      r.needsSupportCount,
      `"${r.keyTopicNote.replaceAll('"', '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arua-public-ss-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadSavedReport = (rep: CustomReport) => {
    setReportTitle(rep.title);
    setSelectedYear(rep.academicYear ?? 'All');
    setSelectedTerm(rep.termChoice ?? 'All');
    setDateFrom(rep.dateFrom ?? '');
    setDateTo(rep.dateTo ?? '');
    setSelectedStreams(rep.streams.filter((s) => allStreams.includes(s)).length ? rep.streams : allStreams);
    setSelectedDepts(rep.departments.filter((d) => allDepts.includes(d)).length ? rep.departments : allDepts);
    setMetricFocus(rep.metricFocus);
    setExecutiveNotes(rep.executiveNotes);
  };

  const periodLabel = [
    selectedTerm === 'All' ? 'All Terms' : selectedTerm,
    selectedYear === 'All' ? 'All Years' : String(selectedYear),
    dateFrom || dateTo ? `${dateFrom || '...'} to ${dateTo || '...'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl font-semibold text-school-blue">
            Custom Analytics Report Studio
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Build tailored stream, term, year, and date-range analytics reports with official Arua Public S.S. crest and motto visuals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filteredRecords.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-school-blue text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-school-blue text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            Print Official Report
          </button>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Report Snapshot'}
          </button>
        </div>
      </div>

      {/* Interactive Report Builder Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5 no-print">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              Report Title
            </label>
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-school-blue focus:outline-none focus:border-school-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              Analytics Focus Dimension
            </label>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'overall', label: 'Overall Audit' },
                  { id: 'teaching_vs_learning', label: 'Teaching vs Learning' },
                  { id: 'syllabus_pace', label: 'Syllabus Pace' },
                  { id: 'attendance_impact', label: 'Attendance Impact' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetricFocus(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    metricFocus === opt.id
                      ? 'bg-school-blue text-white'
                      : 'text-slate-600 hover:text-school-blue'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Academic Year, Term Choice & Date Range Filters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              Academic Year
            </label>
            <select
              value={String(selectedYear)}
              onChange={(e) =>
                setSelectedYear(e.target.value === 'All' ? 'All' : Number(e.target.value))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-school-blue"
            >
              <option value="All">All Years</option>
              {allYears.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              Term Choice
            </label>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-school-blue"
            >
              {['All', 'Term I', 'Term II', 'Term III', 'Holiday Remedial'].map((tm) => (
                <option key={tm} value={tm}>
                  {tm === 'All' ? 'All Terms' : tm}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              From Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs text-school-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              To Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs text-school-blue"
            />
          </div>
        </div>

        {(allStreams.length > 0 || allDepts.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <p className="text-xs font-semibold text-school-blue mb-2">Included Class Streams</p>
              <div className="flex flex-wrap gap-1.5">
                {allStreams.length === 0 ? (
                  <span className="text-xs text-slate-500">No classroom streams logged yet.</span>
                ) : (
                  allStreams.map((stream) => {
                    const active = activeStreams.includes(stream);
                    return (
                      <button
                        key={stream}
                        type="button"
                        onClick={() => toggleStream(stream)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-school-blue bg-school-blue text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {stream}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-school-blue mb-2">Included Academic Departments</p>
              <div className="flex flex-wrap gap-1.5">
                {allDepts.length === 0 ? (
                  <span className="text-xs text-slate-500">No departments enrolled yet.</span>
                ) : (
                  allDepts.map((dept) => {
                    const active = activeDepts.includes(dept);
                    return (
                      <button
                        key={dept}
                        type="button"
                        onClick={() => toggleDept(dept)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-school-red bg-school-red text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {dept}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-school-blue mb-1.5">
            Director’s Analytical Commentary
          </label>
          <textarea
            rows={2}
            value={executiveNotes}
            onChange={(e) => setExecutiveNotes(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 focus:outline-none focus:border-school-blue"
          />
        </div>
      </section>

      {/* Printable / Live Report Preview Stamped with Back-End School Crest & Motto */}
      <section className="space-y-6">
        <SchoolCrestMottoBanner
          profile={profile}
          documentTitle={reportTitle}
          documentSubtitle={`Scope: ${periodLabel} · Streams: ${activeStreams.length > 0 ? activeStreams.join(', ') : 'All Streams'}`}
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Filtered Mean Score</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-school-blue tabular-nums">
              {aggregate.meanScore}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Filtered Pass Rate</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-school-red tabular-nums">
              {aggregate.passRate}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Learner Attendance</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-school-blue tabular-nums">
              {aggregate.attendance}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Avg Dept Syllabus Pace</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-school-blue tabular-nums">
              {aggregate.syllabus}%
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-school-blue">
                {metricFocus === 'teaching_vs_learning'
                  ? 'Teacher Observation Score vs. Student Pass Rate'
                  : metricFocus === 'syllabus_pace'
                    ? 'Teacher Syllabus Completion vs. Term Target'
                    : metricFocus === 'attendance_impact'
                      ? 'Classroom Attendance vs. Assessment Pass Rate'
                      : 'Integrated Stream Performance Breakdown'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{executiveNotes}</p>
            </div>
          </div>

          {metricFocus === 'teaching_vs_learning' || metricFocus === 'syllabus_pace' ? (
            filteredTeachers.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Add teachers manually to visualize faculty teaching and syllabus analytics.
              </p>
            ) : (
              <div className="space-y-4">
                {filteredTeachers.map((t) => {
                  const primaryVal =
                    metricFocus === 'teaching_vs_learning' ? t.observationAvg : t.syllabusActualPct;
                  const secondaryVal =
                    metricFocus === 'teaching_vs_learning' ? t.studentPassRate : t.syllabusTargetPct;
                  return (
                    <div key={t.id} className="grid grid-cols-12 items-center gap-4 text-xs">
                      <div className="col-span-4 sm:col-span-3">
                        <p className="font-semibold text-school-blue truncate">{t.name}</p>
                        <p className="text-slate-500 truncate">{t.department}</p>
                      </div>
                      <div className="col-span-6 sm:col-span-7 space-y-1.5">
                        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full bg-school-blue rounded-full" style={{ width: `${primaryVal}%` }} />
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full bg-school-gold-deep rounded-full" style={{ width: `${secondaryVal}%` }} />
                        </div>
                      </div>
                      <div className="col-span-2 text-right font-mono tabular-nums">
                        <span className="font-semibold text-school-blue">{primaryVal}%</span>
                        <span className="text-slate-400"> / </span>
                        <span className="font-semibold text-school-red">{secondaryVal}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredRecords.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No classroom assessments match the selected year, term, or date range.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredRecords.map((r) => {
                const primaryVal =
                  metricFocus === 'attendance_impact' ? r.attendancePct : r.meanScore;
                const secondaryVal = r.passRatePct;
                return (
                  <div key={r.id} className="grid grid-cols-12 items-center gap-4 text-xs">
                    <div className="col-span-4 sm:col-span-3">
                      <p className="font-semibold text-school-blue truncate">
                        {r.stream} · {r.subject}
                      </p>
                      <p className="text-slate-500 truncate">
                        {r.assessmentType} · {r.termChoice || profile.termChoice} {r.academicYear || profile.academicYear}
                      </p>
                    </div>
                    <div className="col-span-6 sm:col-span-7 space-y-1.5">
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-school-blue rounded-full" style={{ width: `${primaryVal}%` }} />
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-school-red rounded-full" style={{ width: `${secondaryVal}%` }} />
                      </div>
                    </div>
                    <div className="col-span-2 text-right font-mono tabular-nums">
                      <span className="font-semibold text-school-blue">{primaryVal}%</span>
                      <span className="text-slate-400"> / </span>
                      <span className="font-semibold text-school-red">{secondaryVal}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Saved Reports Archive */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 no-print">
        <h2 className="text-sm font-semibold text-school-blue mb-4">
          Saved Analytics Report Snapshots
        </h2>
        {savedReports.length === 0 ? (
          <p className="text-xs text-slate-500">
            No custom report snapshots saved yet. Click "Save Report Snapshot" above to archive this configuration.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {savedReports.map((rep) => (
              <div
                key={rep.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-school-blue">{rep.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {rep.termChoice || 'All Terms'} {rep.academicYear || ''} · {rep.streams.join(', ')} · Saved{' '}
                    {new Date(rep.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadSavedReport(rep)}
                  className="px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-school-blue hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Load into Studio
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
