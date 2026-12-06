import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  Observation,
  PaceStatus,
  SchoolProfile,
  SchemeStatus,
  Teacher,
} from '../types.ts';
import { TeacherAvatar } from './SchoolCrest.tsx';

interface TeacherMonitoringViewProps {
  profile: SchoolProfile;
  teachers: Teacher[];
  observations: Observation[];
  onLogObservation: (payload: Partial<Observation>) => Promise<void>;
  onUpdateTeacher: (id: string, patch: Partial<Teacher>) => Promise<void>;
  onDeleteTeacher: (id: string) => Promise<void>;
  onOpenAddTeacher: () => void;
  onEditTeacher: (teacher: Teacher) => void;
  onMessageTeacher: (teacherId: string) => void;
  showObservationModal: boolean;
  setShowObservationModal: (open: boolean) => void;
}

export const TeacherMonitoringView: React.FC<TeacherMonitoringViewProps> = ({
  profile,
  teachers,
  observations,
  onLogObservation,
  onUpdateTeacher,
  onDeleteTeacher,
  onOpenAddTeacher,
  onEditTeacher,
  onMessageTeacher,
  showObservationModal,
  setShowObservationModal,
}) => {
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [obsYearFilter, setObsYearFilter] = useState<string>('All');
  const [obsTermFilter, setObsTermFilter] = useState<string>('All');
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [editSyllabus, setEditSyllabus] = useState<number>(80);
  const [editLessonsTaught, setEditLessonsTaught] = useState<number>(20);
  const [editTotalPeriods, setEditTotalPeriods] = useState<number>(40);
  const [editPeriodsCovered, setEditPeriodsCovered] = useState<number>(32);
  const [editSchemeStatus, setEditSchemeStatus] = useState<SchemeStatus>('Up to Date');

  // Dedicated period editor state
  const [periodEditId, setPeriodEditId] = useState<string | null>(null);
  const [periodAllocatedInput, setPeriodAllocatedInput] = useState<number>(40);
  const [periodCoveredInput, setPeriodCoveredInput] = useState<number>(0);

  // Observation modal state
  const [obsTeacherId, setObsTeacherId] = useState(teachers[0]?.id ?? '');
  const [obsStream, setObsStream] = useState(teachers[0]?.classes[0] ?? 'S.1');
  const [obsSubject, setObsSubject] = useState(teachers[0]?.subjects[0] ?? 'Mathematics');
  const [obsYear, setObsYear] = useState(profile.academicYear || 2026);
  const [obsTerm, setObsTerm] = useState(profile.termChoice || 'Term III');
  const [obsWeek, setObsWeek] = useState(profile.currentWeek || 9);
  const [obsDate, setObsDate] = useState(profile.activeDate || new Date().toISOString().slice(0, 10));
  const [obsTopic, setObsTopic] = useState('');
  const [obsPedagogy, setObsPedagogy] = useState(84);
  const [obsEngagement, setObsEngagement] = useState(82);
  const [obsPace, setObsPace] = useState<PaceStatus>('On Track');
  const [obsStrengths, setObsStrengths] = useState('');
  const [obsImprovement, setObsImprovement] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (teachers.length > 0 && !teachers.some((t) => t.id === obsTeacherId)) {
      setObsTeacherId(teachers[0].id);
      setObsStream(teachers[0].classes[0] ?? 'S.1');
      setObsSubject(teachers[0].subjects[0] ?? 'General');
    }
  }, [teachers, obsTeacherId]);

  useEffect(() => {
    if (showObservationModal) {
      setObsYear(profile.academicYear || 2026);
      setObsTerm(profile.termChoice || 'Term III');
      setObsWeek(profile.currentWeek || 9);
      setObsDate(profile.activeDate || new Date().toISOString().slice(0, 10));
    }
  }, [showObservationModal, profile]);

  const departments = useMemo(
    () => ['All', ...Array.from(new Set(teachers.map((t) => t.department)))],
    [teachers]
  );

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      const matchesDept = departmentFilter === 'All' || t.department === departmentFilter;
      const matchesSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.subjects.some((s) => s.toLowerCase().includes(q)) ||
        t.classes.some((c) => c.toLowerCase().includes(q));
      return matchesDept && matchesSearch;
    });
  }, [teachers, search, departmentFilter]);

  const obsYears = useMemo(
    () => [
      'All',
      ...Array.from(new Set(observations.map((o) => String(o.academicYear || profile.academicYear)))),
    ],
    [observations, profile.academicYear]
  );

  const filteredObservations = useMemo(() => {
    return observations.filter((o) => {
      const okYear = obsYearFilter === 'All' || String(o.academicYear || profile.academicYear) === obsYearFilter;
      const okTerm = obsTermFilter === 'All' || (o.termChoice || profile.termChoice) === obsTermFilter;
      return okYear && okTerm;
    });
  }, [observations, obsYearFilter, obsTermFilter, profile.academicYear, profile.termChoice]);

  const openModalForTeacher = (teacher: Teacher) => {
    setObsTeacherId(teacher.id);
    setObsStream(teacher.classes[0] ?? 'S.1');
    setObsSubject(teacher.subjects[0] ?? 'General');
    setShowObservationModal(true);
  };

  const startInlineEdit = (teacher: Teacher) => {
    setEditingTeacherId(teacher.id);
    setEditSyllabus(teacher.syllabusActualPct);
    setEditLessonsTaught(teacher.lessonsTaught);
    setEditTotalPeriods(teacher.totalPeriodsAllocated ?? teacher.lessonsScheduled);
    setEditPeriodsCovered(teacher.periodsCovered ?? teacher.lessonsTaught);
    setEditSchemeStatus(teacher.schemeStatus);
  };

  const saveInlineEdit = async (teacherId: string) => {
    const safeTotal = Math.max(1, Math.round(editTotalPeriods || 1));
    const safeCovered = Math.max(0, Math.round(editPeriodsCovered || 0));
    await onUpdateTeacher(teacherId, {
      syllabusActualPct: editSyllabus,
      lessonsTaught: editLessonsTaught,
      totalPeriodsAllocated: safeTotal,
      periodsCovered: safeCovered,
      schemeStatus: editSchemeStatus,
    });
    setEditingTeacherId(null);
  };

  const periodTotals = useMemo(() => {
    const totalAssigned = teachers.reduce(
      (sum, t) => sum + (t.totalPeriodsAllocated ?? t.lessonsScheduled ?? 0),
      0
    );
    const totalCovered = teachers.reduce(
      (sum, t) => sum + (t.periodsCovered ?? t.lessonsTaught ?? 0),
      0
    );
    const remaining = Math.max(0, totalAssigned - totalCovered);
    const pct = totalAssigned > 0 ? Math.min(100, Math.round((totalCovered / totalAssigned) * 100)) : 0;
    return { totalAssigned, totalCovered, remaining, pct };
  }, [teachers]);

  const startPeriodEdit = (teacher: Teacher) => {
    setPeriodEditId(teacher.id);
    setPeriodAllocatedInput(teacher.totalPeriodsAllocated ?? teacher.lessonsScheduled ?? 40);
    setPeriodCoveredInput(teacher.periodsCovered ?? teacher.lessonsTaught ?? 0);
  };

  const savePeriodEdit = async (teacherId: string) => {
    const safeAllocated = Math.max(1, Math.round(periodAllocatedInput || 1));
    const safeCovered = Math.max(0, Math.round(periodCoveredInput || 0));
    await onUpdateTeacher(teacherId, {
      totalPeriodsAllocated: safeAllocated,
      periodsCovered: safeCovered,
    });
    setPeriodEditId(null);
  };

  const handleIncrementPeriodCovered = async (teacher: Teacher) => {
    const allocated = teacher.totalPeriodsAllocated ?? teacher.lessonsScheduled ?? 40;
    const currentCovered = teacher.periodsCovered ?? teacher.lessonsTaught ?? 0;
    await onUpdateTeacher(teacher.id, {
      totalPeriodsAllocated: allocated,
      periodsCovered: currentCovered + 1,
    });
  };

  const handleObsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsTeacherId) return;
    setSubmitting(true);
    try {
      await onLogObservation({
        teacherId: obsTeacherId,
        classStream: obsStream,
        subject: obsSubject,
        academicYear: obsYear,
        termChoice: obsTerm,
        weekNumber: obsWeek,
        date: obsDate,
        lessonTopic: obsTopic || 'Scheduled Syllabus Lesson',
        pedagogicalScore: obsPedagogy,
        learnerEngagementScore: obsEngagement,
        syllabusPace: obsPace,
        strengths: obsStrengths || 'Clear instructional pacing and board organization.',
        areasForImprovement: obsImprovement || 'Maintain regular learner check-ins.',
      });
      setObsTopic('');
      setObsStrengths('');
      setObsImprovement('');
      setShowObservationModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-school-blue">
            Faculty Directory & Teaching Monitoring
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manually register school teachers, track weekly lesson delivery, syllabus completion, and log classroom observations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onOpenAddTeacher}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-blue hover:bg-school-blue-deep text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Add Teacher Manually
          </button>
          <button
            type="button"
            disabled={teachers.length === 0}
            onClick={() => setShowObservationModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Log Observation
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {departments.map((dept) => (
            <button
              key={dept}
              type="button"
              onClick={() => setDepartmentFilter(dept)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                departmentFilter === dept
                  ? 'bg-white text-school-blue shadow-sm'
                  : 'text-slate-600 hover:text-school-blue'
              }`}
            >
              {dept}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teacher, subject, or stream..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-school-blue placeholder:text-slate-400 focus:outline-none focus:border-school-blue"
          />
        </div>
      </div>

      {/* Teacher Monitoring Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {teachers.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <h2 className="font-display text-lg font-semibold text-school-blue">
              Enter School Teachers Manually
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              Your faculty directory is ready. Add teachers with their subjects, assigned streams, and weekly timetable load to begin monitoring and automated feedback.
            </p>
            <button
              type="button"
              onClick={onOpenAddTeacher}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-school-red hover:bg-school-red-hover text-white text-sm font-medium cursor-pointer"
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
                  <th className="py-3 px-5">Teacher & Department</th>
                  <th className="py-3 px-3">Classes</th>
                  <th className="py-3 px-3 text-right">Lessons Taught</th>
                  <th className="py-3 px-3 text-right">Periods Covered</th>
                  <th className="py-3 px-3 text-right">Syllabus Progress</th>
                  <th className="py-3 px-3 text-right">Obs Score</th>
                  <th className="py-3 px-3">Scheme Status</th>
                  <th className="py-3 px-5 text-right">Supervision Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                      No faculty records match the active filter.
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((t) => {
                    const isEditing = editingTeacherId === t.id;
                    const gap = t.syllabusTargetPct - t.syllabusActualPct;
                    const allocatedPeriods = t.totalPeriodsAllocated ?? t.lessonsScheduled;
                    const coveredPeriods = t.periodsCovered ?? t.lessonsTaught;
                    const periodPct =
                      allocatedPeriods > 0
                        ? Math.min(100, Math.round((coveredPeriods / allocatedPeriods) * 100))
                        : 0;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <TeacherAvatar name={t.name} avatarUrl={t.avatarUrl} />
                            <div>
                              <p className="font-medium text-school-blue">{t.name}</p>
                              <p className="text-xs text-slate-500">
                                {t.title} · {t.subjects.join(', ')}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600">
                          {t.classes.join(' · ')}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              max={t.lessonsScheduled}
                              value={editLessonsTaught}
                              onChange={(e) => setEditLessonsTaught(Number(e.target.value))}
                              className="w-16 px-2 py-1 border border-slate-300 rounded text-right font-mono text-xs"
                            />
                          ) : (
                            <span>
                              {t.lessonsTaught} / {t.lessonsScheduled}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                value={editPeriodsCovered}
                                onChange={(e) => setEditPeriodsCovered(Number(e.target.value))}
                                aria-label="Covered periods fulfilled"
                                className="w-14 px-1.5 py-1 border border-slate-300 rounded text-right font-mono text-xs"
                              />
                              <span className="text-slate-400">/</span>
                              <input
                                type="number"
                                min={1}
                                value={editTotalPeriods}
                                onChange={(e) => setEditTotalPeriods(Number(e.target.value))}
                                aria-label="Total periods to handle"
                                className="w-14 px-1.5 py-1 border border-slate-300 rounded text-right font-mono text-xs"
                              />
                            </div>
                          ) : (
                            <div>
                              <span className="font-semibold text-school-blue">
                                {coveredPeriods}
                              </span>
                              <span className="text-slate-400"> / {allocatedPeriods}</span>
                              <p className="text-[11px] text-slate-500">{periodPct}% fulfilled</p>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editSyllabus}
                              onChange={(e) => setEditSyllabus(Number(e.target.value))}
                              className="w-16 px-2 py-1 border border-slate-300 rounded text-right font-mono text-xs"
                            />
                          ) : (
                            <div>
                              <span className={gap >= 7 ? 'font-semibold text-amber-700' : 'font-semibold text-school-blue'}>
                                {t.syllabusActualPct}%
                              </span>
                              <span className="text-slate-400"> / {t.syllabusTargetPct}%</span>
                              <div className="mt-1 w-24 ml-auto h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${gap >= 7 ? 'bg-amber-600' : 'bg-school-blue'}`}
                                  style={{ width: `${Math.min(100, t.syllabusActualPct)}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs">
                          <span className={t.observationAvg < 75 ? 'font-semibold text-red-700' : 'font-semibold text-school-blue'}>
                            {t.observationAvg}%
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs">
                          {isEditing ? (
                            <select
                              value={editSchemeStatus}
                              onChange={(e) => setEditSchemeStatus(e.target.value as SchemeStatus)}
                              className="px-2 py-1 border border-slate-300 rounded text-xs bg-white"
                            >
                              <option value="Up to Date">Up to Date</option>
                              <option value="Pending Review">Pending Review</option>
                              <option value="Behind">Behind</option>
                            </select>
                          ) : (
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
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => saveInlineEdit(t.id)}
                                  className="px-2.5 py-1 rounded bg-school-blue text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTeacherId(null)}
                                  className="px-2 py-1 rounded text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startInlineEdit(t)}
                                  className="px-2.5 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                                >
                                  Progress
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openModalForTeacher(t)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-school-blue/5 text-school-blue hover:bg-school-blue/10 text-xs font-medium cursor-pointer whitespace-nowrap"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" />
                                  Observe
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditTeacher(t)}
                                  className="p-1.5 rounded-md text-slate-500 hover:text-school-blue hover:bg-slate-100 cursor-pointer"
                                  title={`Edit ${t.name}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMessageTeacher(t.id)}
                                  className="p-1.5 rounded-md text-slate-500 hover:text-school-red hover:bg-slate-100 cursor-pointer"
                                  title={`Message ${t.name}`}
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTeacher(t.id)}
                                  className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  title={`Remove ${t.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Teacher Periods Had, Fulfilled & Missed Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Teacher Periods Had, Fulfilled & Missed
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare total periods assigned (had) for each teacher against periods fulfilled, periods missed, and completion rate.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-school-blue tabular-nums">
            {periodTotals.totalCovered} / {periodTotals.totalAssigned} periods fulfilled ({periodTotals.pct}%)
          </span>
        </div>

        {/* 4-Card Period Allocation KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Total Periods Had (Assigned)</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-school-blue tabular-nums">
              {periodTotals.totalAssigned}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Across {teachers.length} teacher{teachers.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Periods Fulfilled</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {periodTotals.totalCovered}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Delivered in class</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Periods Missed</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-school-red tabular-nums">
              {periodTotals.remaining}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Unfulfilled / missed</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">Overall Period Fulfillment</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-school-blue tabular-nums">
              {periodTotals.pct}%
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Fulfilled vs. periods had</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filteredTeachers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No teachers available to display period fulfillment.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-600">
                    <th className="py-3 px-5">Teacher</th>
                    <th className="py-3 px-3">Subjects & Classes</th>
                    <th className="py-3 px-3 text-right">Periods Had</th>
                    <th className="py-3 px-3 text-right">Periods Fulfilled</th>
                    <th className="py-3 px-3 text-right">Periods Missed</th>
                    <th className="py-3 px-3 text-right">Fulfillment %</th>
                    <th className="py-3 px-5 text-right">Period Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTeachers.map((t) => {
                    const allocated = t.totalPeriodsAllocated ?? t.lessonsScheduled ?? 40;
                    const covered = t.periodsCovered ?? t.lessonsTaught ?? 0;
                    const remaining = Math.max(0, allocated - covered);
                    const pct =
                      allocated > 0 ? Math.min(100, Math.round((covered / allocated) * 100)) : 0;
                    const isPeriodEditing = periodEditId === t.id;

                    return (
                      <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-5">
                          <p className="font-medium text-school-blue">{t.name}</p>
                          <p className="text-xs text-slate-500">{t.department}</p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <p>{t.subjects.join(', ')}</p>
                          <p className="text-slate-400">{t.classes.join(' · ')}</p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-blue">
                          {isPeriodEditing ? (
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={periodAllocatedInput}
                              onChange={(e) => setPeriodAllocatedInput(Number(e.target.value))}
                              className="w-20 px-2 py-1 border border-slate-300 rounded text-right font-mono text-xs"
                            />
                          ) : (
                            allocated
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700">
                          {isPeriodEditing ? (
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={periodCoveredInput}
                              onChange={(e) => setPeriodCoveredInput(Number(e.target.value))}
                              className="w-20 px-2 py-1 border border-emerald-300 rounded text-right font-mono text-xs text-emerald-800"
                            />
                          ) : (
                            covered
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-school-red">
                          {remaining}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                          <span className="font-semibold text-school-blue">{pct}%</span>
                          <div className="mt-1 w-24 ml-auto h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct < 60 ? 'bg-school-red' : pct < 85 ? 'bg-amber-500' : 'bg-emerald-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {isPeriodEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => savePeriodEdit(t.id)}
                                className="px-2.5 py-1 rounded bg-school-blue text-white text-xs font-medium cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setPeriodEditId(null)}
                                className="px-2 py-1 rounded text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleIncrementPeriodCovered(t)}
                                className="px-2.5 py-1 rounded-md border border-emerald-700/30 text-emerald-700 hover:bg-emerald-50 text-xs font-medium cursor-pointer whitespace-nowrap"
                              >
                                +1 Period Covered
                              </button>
                              <button
                                type="button"
                                onClick={() => startPeriodEdit(t)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-school-blue hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                              >
                                Edit Periods
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Classroom Observation Records */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-school-blue">
              Classroom Lesson Observations
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {filteredObservations.length} observations shown
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <select
              value={obsYearFilter}
              onChange={(e) => setObsYearFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-school-blue font-mono"
            >
              {obsYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr === 'All' ? 'All Years' : `Year ${yr}`}
                </option>
              ))}
            </select>
            <select
              value={obsTermFilter}
              onChange={(e) => setObsTermFilter(e.target.value)}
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

        {filteredObservations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No classroom observations match the selected year and term.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredObservations.map((obs) => (
              <article
                key={obs.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {obs.classStream} · {obs.subject} · {obs.termChoice || profile.termChoice} {obs.academicYear || profile.academicYear} · Week {obs.weekNumber} · {obs.date}
                    </p>
                    <h3 className="text-sm font-semibold text-school-blue mt-1">
                      {obs.lessonTopic}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Teacher: <span className="font-medium text-school-blue">{obs.teacherName}</span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-lg font-semibold text-school-blue tabular-nums">
                      {Math.round((obs.pedagogicalScore + obs.learnerEngagementScore) / 2)}%
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        obs.syllabusPace === 'Behind'
                          ? 'text-red-700'
                          : obs.syllabusPace === 'Ahead'
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                      }`}
                    >
                      Pace: {obs.syllabusPace}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500">Pedagogy:</span>{' '}
                    <span className="font-mono font-semibold text-school-blue tabular-nums">
                      {obs.pedagogicalScore}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Learner Engagement:</span>{' '}
                    <span className="font-mono font-semibold text-school-blue tabular-nums">
                      {obs.learnerEngagementScore}%
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1.5 pt-1">
                  <p>
                    <span className="font-semibold text-school-blue">Strengths:</span> {obs.strengths}
                  </p>
                  <p>
                    <span className="font-semibold text-school-red">Next Step:</span> {obs.areasForImprovement}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Log Classroom Observation Modal */}
      {showObservationModal && (
        <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between shrink-0">
              <div>
                <h2 className="font-display text-lg font-semibold">Log Classroom Observation</h2>
                <p className="text-xs text-blue-100">
                  Choose year, term, date, and scores to update teacher supervision metrics.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowObservationModal(false)}
                className="text-xs text-blue-100 hover:text-white px-2 py-1 cursor-pointer"
              >
                Close
              </button>
            </div>

            {teachers.length === 0 ? (
              <div className="p-6 text-center space-y-4">
                <p className="text-sm text-slate-600">
                  Please add at least one teacher manually before logging a classroom observation.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowObservationModal(false);
                    onOpenAddTeacher();
                  }}
                  className="px-4 py-2 rounded-lg bg-school-red text-white text-sm font-medium cursor-pointer"
                >
                  Add Teacher Now
                </button>
              </div>
            ) : (
              <form onSubmit={handleObsSubmit} className="p-6 space-y-4 text-sm overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Teacher</label>
                    <select
                      value={obsTeacherId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setObsTeacherId(nextId);
                        const t = teachers.find((x) => x.id === nextId);
                        if (t) {
                          setObsStream(t.classes[0] ?? 'S.1');
                          setObsSubject(t.subjects[0] ?? 'General');
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-school-blue"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.department})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Class Stream</label>
                    <input
                      type="text"
                      required
                      value={obsStream}
                      onChange={(e) => setObsStream(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                {/* Year, Term, Week, Date Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Year</label>
                    <input
                      type="number"
                      min={2020}
                      max={2040}
                      value={obsYear}
                      onChange={(e) => setObsYear(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Term</label>
                    <select
                      value={obsTerm}
                      onChange={(e) => setObsTerm(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="Term I">Term I</option>
                      <option value="Term II">Term II</option>
                      <option value="Term III">Term III</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Week</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={obsWeek}
                      onChange={(e) => setObsWeek(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      required
                      value={obsDate}
                      onChange={(e) => setObsDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                    <input
                      type="text"
                      required
                      value={obsSubject}
                      onChange={(e) => setObsSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Syllabus Pace</label>
                    <select
                      value={obsPace}
                      onChange={(e) => setObsPace(e.target.value as PaceStatus)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                    >
                      <option value="Ahead">Ahead</option>
                      <option value="On Track">On Track</option>
                      <option value="Behind">Behind</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lesson Topic Observed</label>
                  <input
                    type="text"
                    required
                    value={obsTopic}
                    onChange={(e) => setObsTopic(e.target.value)}
                    placeholder="e.g., Simultaneous Equations & Graphical Solutions"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Pedagogy Score ({obsPedagogy}%)
                    </label>
                    <input
                      type="range"
                      min={40}
                      max={100}
                      value={obsPedagogy}
                      onChange={(e) => setObsPedagogy(Number(e.target.value))}
                      className="w-full accent-school-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Learner Engagement ({obsEngagement}%)
                    </label>
                    <input
                      type="range"
                      min={40}
                      max={100}
                      value={obsEngagement}
                      onChange={(e) => setObsEngagement(Number(e.target.value))}
                      className="w-full accent-school-red"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Observed Strengths</label>
                  <textarea
                    rows={2}
                    value={obsStrengths}
                    onChange={(e) => setObsStrengths(e.target.value)}
                    placeholder="Instructional clarity, board work, learner questioning..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Recommended Improvements</label>
                  <textarea
                    rows={2}
                    value={obsImprovement}
                    onChange={(e) => setObsImprovement(e.target.value)}
                    placeholder="Actionable follow-up steps for the teacher..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowObservationModal(false)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Saving...' : 'Save Observation'}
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
