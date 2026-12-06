import React, { useEffect, useState } from 'react';
import type { SchemeStatus, Teacher } from '../types.ts';

interface TeacherModalProps {
  open: boolean;
  initialTeacher?: Teacher | null;
  onClose: () => void;
  onSave: (payload: Partial<Teacher>, editingId?: string) => Promise<void>;
}

const DEPARTMENTS = [
  'Mathematics',
  'Sciences',
  'Languages',
  'Humanities',
  'ICT & Vocational',
  'Business & Entrepreneurship',
];

export const TeacherModal: React.FC<TeacherModalProps> = ({
  open,
  initialTeacher,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('Subject Teacher');
  const [department, setDepartment] = useState('Sciences');
  const [subjectsText, setSubjectsText] = useState('');
  const [classesText, setClassesText] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [lessonsScheduled, setLessonsScheduled] = useState(20);
  const [lessonsTaught, setLessonsTaught] = useState(20);
  const [totalPeriodsAllocated, setTotalPeriodsAllocated] = useState(40);
  const [periodsCovered, setPeriodsCovered] = useState(32);
  const [syllabusTargetPct, setSyllabusTargetPct] = useState(82);
  const [syllabusActualPct, setSyllabusActualPct] = useState(80);
  const [schemeStatus, setSchemeStatus] = useState<SchemeStatus>('Up to Date');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialTeacher) {
      setName(initialTeacher.name);
      setTitle(initialTeacher.title);
      setDepartment(initialTeacher.department);
      setSubjectsText(initialTeacher.subjects.join(', '));
      setClassesText(initialTeacher.classes.join(', '));
      setEmail(initialTeacher.email);
      setPhone(initialTeacher.phone);
      setLessonsScheduled(initialTeacher.lessonsScheduled);
      setLessonsTaught(initialTeacher.lessonsTaught);
      setTotalPeriodsAllocated(
        initialTeacher.totalPeriodsAllocated ?? initialTeacher.lessonsScheduled
      );
      setPeriodsCovered(initialTeacher.periodsCovered ?? initialTeacher.lessonsTaught);
      setSyllabusTargetPct(initialTeacher.syllabusTargetPct);
      setSyllabusActualPct(initialTeacher.syllabusActualPct);
      setSchemeStatus(initialTeacher.schemeStatus);
    } else {
      setName('');
      setTitle('Subject Teacher');
      setDepartment('Mathematics');
      setSubjectsText('');
      setClassesText('');
      setEmail('');
      setPhone('');
      setLessonsScheduled(20);
      setLessonsTaught(20);
      setTotalPeriodsAllocated(40);
      setPeriodsCovered(32);
      setSyllabusTargetPct(82);
      setSyllabusActualPct(80);
      setSchemeStatus('Up to Date');
    }
    setError(null);
  }, [open, initialTeacher]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Teacher full name is required.');
      return;
    }
    const subjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const classes = classesText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          title: title.trim() || 'Subject Teacher',
          department,
          subjects: subjects.length > 0 ? subjects : ['General Studies'],
          classes: classes.length > 0 ? classes : ['S.1'],
          email: email.trim(),
          phone: phone.trim(),
          lessonsScheduled,
          lessonsTaught,
          totalPeriodsAllocated,
          periodsCovered,
          syllabusTargetPct,
          syllabusActualPct,
          schemeStatus,
        },
        initialTeacher?.id
      );
      onClose();
    } catch {
      setError('Could not save teacher record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-display text-lg font-semibold">
              {initialTeacher ? 'Edit Teacher Record' : 'Add Teacher Manually'}
            </h2>
            <p className="text-xs text-blue-100">
              Enter faculty details and instructional load for Arua Public Secondary School.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-blue-100 hover:text-white px-2 py-1 cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Mr. Adrapi Samuel"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Role / Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Head of Department / Teacher"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-school-blue"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Scheme of Work Status
              </label>
              <select
                value={schemeStatus}
                onChange={(e) => setSchemeStatus(e.target.value as SchemeStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-school-blue"
              >
                <option value="Up to Date">Up to Date</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Behind">Behind</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Subjects Taught (comma-separated)
              </label>
              <input
                type="text"
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                placeholder="e.g., Physics, Mathematics"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Assigned Classes / Streams
              </label>
              <input
                type="text"
                value={classesText}
                onChange={(e) => setClassesText(e.target.value)}
                placeholder="e.g., S.3 A, S.5 Sciences"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@aruapublic.ac.ug"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 ..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-school-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Lessons/Wk</label>
              <input
                type="number"
                min={1}
                value={lessonsScheduled}
                onChange={(e) => setLessonsScheduled(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Taught</label>
              <input
                type="number"
                min={0}
                value={lessonsTaught}
                onChange={(e) => setLessonsTaught(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target %</label>
              <input
                type="number"
                min={1}
                max={100}
                value={syllabusTargetPct}
                onChange={(e) => setSyllabusTargetPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Actual %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={syllabusActualPct}
                onChange={(e) => setSyllabusActualPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-school-blue">
                Teacher Period Allocation & Fulfillment
              </span>
              <span className="font-mono text-xs tabular-nums text-slate-600">
                Remaining: {Math.max(0, totalPeriodsAllocated - periodsCovered)} ·{' '}
                {totalPeriodsAllocated > 0
                  ? Math.min(100, Math.round((periodsCovered / totalPeriodsAllocated) * 100))
                  : 0}
                % covered
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Periods to Handle *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={totalPeriodsAllocated}
                  onChange={(e) => setTotalPeriodsAllocated(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-emerald-700 mb-1">
                  Covered Periods Fulfilled *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={periodsCovered}
                  onChange={(e) => setPeriodsCovered(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-mono text-emerald-800"
                />
              </div>
            </div>
          </div>

          {error && <p className="text-xs font-medium text-school-red">{error}</p>}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-school-red hover:bg-school-red-hover text-white font-medium cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : initialTeacher ? 'Update Teacher' : 'Save Teacher'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
