import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { AssessmentSeries, ClassroomRecord, SchoolProfile, Teacher } from '../types.ts';

interface ClassroomPerformanceViewProps {
  profile: SchoolProfile;
  records: ClassroomRecord[];
  teachers: Teacher[];
  onAddRecord: (payload: Partial<ClassroomRecord>) => Promise<void>;
  onOpenAddTeacher: () => void;
}

export const ClassroomPerformanceView: React.FC<ClassroomPerformanceViewProps> = ({
  profile,
  records,
  teachers,
  onAddRecord,
  onOpenAddTeacher,
}) => {
  const [selectedStream, setSelectedStream] = useState('All Streams');
  const [selectedAssessment, setSelectedAssessment] = useState<'All' | AssessmentSeries>('All');
  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [selectedTerm, setSelectedTerm] = useState<string>('All');
  const [showAddModal, setShowAddModal] = useState(false);

  const [streamInput, setStreamInput] = useState(teachers[0]?.classes[0] ?? 'S.4');
  const [teacherIdInput, setTeacherIdInput] = useState(teachers[0]?.id ?? '');
  const [subjectInput, setSubjectInput] = useState(teachers[0]?.subjects[0] ?? 'Mathematics');
  const [assessmentInput, setAssessmentInput] = useState<AssessmentSeries>('MOT');
  const [yearInput, setYearInput] = useState(profile.academicYear || 2026);
  const [termInput, setTermInput] = useState(profile.termChoice || 'Term III');
  const [dateInput, setDateInput] = useState(profile.activeDate || new Date().toISOString().slice(0, 10));
  const [attendanceInput, setAttendanceInput] = useState(94);
  const [meanScoreInput, setMeanScoreInput] = useState(68);
  const [passRateInput, setPassRateInput] = useState(78);
  const [distinctionsInput, setDistinctionsInput] = useState(18);
  const [supportInput, setSupportInput] = useState(14);
  const [noteInput, setNoteInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (teachers.length > 0 && !teachers.some((t) => t.id === teacherIdInput)) {
      setTeacherIdInput(teachers[0].id);
      setSubjectInput(teachers[0].subjects[0] ?? 'Mathematics');
    }
  }, [teachers, teacherIdInput]);

  useEffect(() => {
    if (showAddModal) {
      setYearInput(profile.academicYear || 2026);
      setTermInput(profile.termChoice || 'Term III');
      setDateInput(profile.activeDate || new Date().toISOString().slice(0, 10));
    }
  }, [showAddModal, profile]);

  const streams = useMemo(
    () => ['All Streams', ...Array.from(new Set(records.map((r) => r.stream)))],
    [records]
  );

  const years = useMemo(
    () => ['All', ...Array.from(new Set(records.map((r) => String(r.academicYear || profile.academicYear))))],
    [records, profile.academicYear]
  );

  const filtered = useMemo(() => {
    return records.filter((r) => {
      const okStream = selectedStream === 'All Streams' || r.stream === selectedStream;
      const okSeries = selectedAssessment === 'All' || r.assessmentType === selectedAssessment;
      const okYear = selectedYear === 'All' || String(r.academicYear || profile.academicYear) === selectedYear;
      const okTerm = selectedTerm === 'All' || (r.termChoice || profile.termChoice) === selectedTerm;
      return okStream && okSeries && okYear && okTerm;
    });
  }, [records, selectedStream, selectedAssessment, selectedYear, selectedTerm, profile.academicYear, profile.termChoice]);

  const metrics = useMemo(() => {
    if (filtered.length === 0) {
      return { avgMean: 0, avgPass: 0, avgAttendance: 0, totalSupport: 0 };
    }
    const avgMean = filtered.reduce((s, r) => s + r.meanScore, 0) / filtered.length;
    const avgPass = filtered.reduce((s, r) => s + r.passRatePct, 0) / filtered.length;
    const avgAttendance = filtered.reduce((s, r) => s + r.attendancePct, 0) / filtered.length;
    const totalSupport = filtered.reduce((s, r) => s + r.needsSupportCount, 0);
    return {
      avgMean: Number(avgMean.toFixed(1)),
      avgPass: Number(avgPass.toFixed(1)),
      avgAttendance: Number(avgAttendance.toFixed(1)),
      totalSupport,
    };
  }, [filtered]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherIdInput) return;
    setSaving(true);
    try {
      await onAddRecord({
        stream: streamInput,
        teacherId: teacherIdInput,
        subject: subjectInput,
        assessmentType: assessmentInput,
        academicYear: yearInput,
        termChoice: termInput,
        date: dateInput,
        attendancePct: attendanceInput,
        meanScore: meanScoreInput,
        passRatePct: passRateInput,
        distinctionCount: distinctionsInput,
        needsSupportCount: supportInput,
        keyTopicNote: noteInput || 'Stream assessment recorded by Director of Studies.',
      });
      setNoteInput('');
      setShowAddModal(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-school-blue">
            Classroom Performance & Learning Tracker
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Inspect stream-level assessment means, pass rates, learner attendance, and diagnostic topic mastery across terms and years.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Record Classroom Assessment
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {streams.map((stream) => (
            <button
              key={stream}
              type="button"
              onClick={() => setSelectedStream(stream)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedStream === stream
                  ? 'bg-white text-school-blue shadow-sm'
                  : 'text-slate-600 hover:text-school-blue'
              }`}
            >
              {stream}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            {['All', 'Term I', 'Term II', 'Term III'].map((tm) => (
              <option key={tm} value={tm}>
                {tm === 'All' ? 'All Terms' : tm}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {(['All', 'BOT', 'MOT', 'EOT', 'Practical'] as const).map((series) => (
              <button
                key={series}
                type="button"
                onClick={() => setSelectedAssessment(series)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedAssessment === series
                    ? 'bg-school-blue text-white'
                    : 'text-slate-600 hover:text-school-blue'
                }`}
              >
                {series}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Average Mean Score</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {metrics.avgMean}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Mean Pass Rate</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-school-red tabular-nums">
            {metrics.avgPass}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Learner Attendance</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-school-blue tabular-nums">
            {metrics.avgAttendance}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Learners Flagged for Remedial</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {metrics.totalSupport}
          </p>
        </div>
      </div>

      {/* Stream & Subject Comparison Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Stream & Subject Performance Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Comparing Mean Assessment Score (Royal Blue) vs. Pass Rate % (Crimson Red) across filtered classrooms
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-school-blue inline-block" />
              Mean Score
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-school-red inline-block" />
              Pass Rate
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No classroom assessment records match the selected stream, term, and year.
          </div>
        ) : (
          <div className="mt-6 overflow-x-auto">
            <div className="min-w-[640px] space-y-3">
              {filtered.map((rec) => (
                <div key={rec.id} className="grid grid-cols-12 items-center gap-4 text-xs">
                  <div className="col-span-4 sm:col-span-3 truncate">
                    <p className="font-semibold text-school-blue truncate">
                      {rec.stream} · {rec.subject}
                    </p>
                    <p className="text-slate-500 truncate">
                      {rec.assessmentType} · {rec.termChoice || profile.termChoice} {rec.academicYear || profile.academicYear}
                    </p>
                  </div>
                  <div className="col-span-6 sm:col-span-7 space-y-1.5">
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-school-blue rounded-full transition-all"
                        style={{ width: `${rec.meanScore}%` }}
                      />
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-school-red rounded-full transition-all"
                        style={{ width: `${rec.passRatePct}%` }}
                      />
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-mono tabular-nums">
                    <p className="font-semibold text-school-blue">{rec.meanScore.toFixed(1)}%</p>
                    <p className="font-semibold text-school-red">{rec.passRatePct}%</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Detailed Classroom Records Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-school-blue">
            Detailed Classroom Assessment Register
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                <th className="py-3 px-5">Class Stream & Subject</th>
                <th className="py-3 px-3">Term & Date</th>
                <th className="py-3 px-3 text-right">Attendance</th>
                <th className="py-3 px-3 text-right">Mean Score</th>
                <th className="py-3 px-3 text-right">Pass Rate</th>
                <th className="py-3 px-3 text-right">Distinctions</th>
                <th className="py-3 px-3 text-right">Remedial</th>
                <th className="py-3 px-5">Diagnostic Topic Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No assessment records available for this selection.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5">
                      <p className="font-medium text-school-blue">
                        {rec.stream} · {rec.subject}
                      </p>
                      <p className="text-xs text-slate-500">
                        {rec.teacherName} · {rec.assessmentType}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 tabular-nums">
                      <p className="font-medium text-school-blue">
                        {rec.termChoice || profile.termChoice} {rec.academicYear || profile.academicYear}
                      </p>
                      <p className="font-mono text-slate-500">{rec.date}</p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      {rec.attendancePct}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-blue">
                      {rec.meanScore.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      <span className={rec.passRatePct < 68 ? 'font-semibold text-red-700' : 'font-semibold text-emerald-700'}>
                        {rec.passRatePct}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                      {rec.distinctionCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-amber-700 font-medium">
                      {rec.needsSupportCount}
                    </td>
                    <td className="py-3 px-5 text-xs text-slate-600 max-w-xs">
                      {rec.keyTopicNote}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Classroom Record Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between shrink-0">
              <h2 className="font-display text-lg font-semibold">Record Classroom Assessment Data</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-xs text-blue-100 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            {teachers.length === 0 ? (
              <div className="p-6 text-center space-y-4">
                <p className="text-sm text-slate-600">
                  Please enter at least one teacher manually before logging classroom performance records.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    onOpenAddTeacher();
                  }}
                  className="px-4 py-2 rounded-lg bg-school-red text-white text-sm font-medium cursor-pointer"
                >
                  Add Teacher Now
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Class Stream</label>
                    <input
                      type="text"
                      required
                      value={streamInput}
                      onChange={(e) => setStreamInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Assessment Series</label>
                    <select
                      value={assessmentInput}
                      onChange={(e) => setAssessmentInput(e.target.value as AssessmentSeries)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="BOT">BOT (Beginning of Term)</option>
                      <option value="MOT">MOT (Mid-Term)</option>
                      <option value="EOT">EOT (End of Term)</option>
                      <option value="Practical">Practical Lab</option>
                    </select>
                  </div>
                </div>

                {/* Academic Year, Term Choice, Assessment Date */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Year</label>
                    <input
                      type="number"
                      min={2020}
                      max={2040}
                      value={yearInput}
                      onChange={(e) => setYearInput(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Term</label>
                    <select
                      value={termInput}
                      onChange={(e) => setTermInput(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="Term I">Term I</option>
                      <option value="Term II">Term II</option>
                      <option value="Term III">Term III</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={dateInput}
                      onChange={(e) => setDateInput(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Teacher</label>
                    <select
                      value={teacherIdInput}
                      onChange={(e) => {
                        const id = e.target.value;
                        setTeacherIdInput(id);
                        const t = teachers.find((x) => x.id === id);
                        if (t) setSubjectInput(t.subjects[0] ?? 'Mathematics');
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                    <input
                      type="text"
                      required
                      value={subjectInput}
                      onChange={(e) => setSubjectInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Attendance %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={attendanceInput}
                      onChange={(e) => setAttendanceInput(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Mean Score %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={meanScoreInput}
                      onChange={(e) => setMeanScoreInput(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Pass Rate %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={passRateInput}
                      onChange={(e) => setPassRateInput(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Distinctions</label>
                    <input
                      type="number"
                      min={0}
                      value={distinctionsInput}
                      onChange={(e) => setDistinctionsInput(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Learners Needing Support</label>
                    <input
                      type="number"
                      min={0}
                      value={supportInput}
                      onChange={(e) => setSupportInput(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Diagnostic Topic Note</label>
                  <textarea
                    rows={2}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Competency strengths and topic gaps observed in this assessment..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save Classroom Record'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
