import React, { useEffect, useState } from 'react';
import type { SchoolProfile } from '../types.ts';

interface AcademicCalendarModalProps {
  open: boolean;
  profile: SchoolProfile;
  onClose: () => void;
  onSave: (patch: Partial<SchoolProfile>) => Promise<void>;
}

const TERM_CHOICES = ['Term I', 'Term II', 'Term III', 'Holiday Remedial'];

export const AcademicCalendarModal: React.FC<AcademicCalendarModalProps> = ({
  open,
  profile,
  onClose,
  onSave,
}) => {
  const [academicYear, setAcademicYear] = useState(profile.academicYear || 2026);
  const [termChoice, setTermChoice] = useState(profile.termChoice || 'Term III');
  const [customTerm, setCustomTerm] = useState('');
  const [currentWeek, setCurrentWeek] = useState(profile.currentWeek || 9);
  const [activeDate, setActiveDate] = useState(
    profile.activeDate || new Date().toISOString().slice(0, 10)
  );
  const [activeTime, setActiveTime] = useState(
    profile.activeTime || new Date().toTimeString().slice(0, 5)
  );
  const [termStartDate, setTermStartDate] = useState(profile.termStartDate || '2026-09-14');
  const [termEndDate, setTermEndDate] = useState(profile.termEndDate || '2026-12-04');
  const [directorName, setDirectorName] = useState(profile.directorName || 'Director of Studies');
  const [enrollment, setEnrollment] = useState(profile.enrollment ?? 0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAcademicYear(profile.academicYear || 2026);
    if (TERM_CHOICES.includes(profile.termChoice)) {
      setTermChoice(profile.termChoice);
      setCustomTerm('');
    } else {
      setTermChoice('Custom');
      setCustomTerm(profile.termChoice || '');
    }
    setCurrentWeek(profile.currentWeek || 1);
    setActiveDate(profile.activeDate || new Date().toISOString().slice(0, 10));
    setActiveTime(profile.activeTime || new Date().toTimeString().slice(0, 5));
    setTermStartDate(profile.termStartDate || '');
    setTermEndDate(profile.termEndDate || '');
    setDirectorName(profile.directorName || 'Director of Studies');
    setEnrollment(profile.enrollment ?? 0);
  }, [open, profile]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTerm =
      termChoice === 'Custom' ? customTerm.trim() || 'Term I' : termChoice;
    setSaving(true);
    try {
      await onSave({
        academicYear,
        termChoice: resolvedTerm,
        currentWeek,
        activeDate,
        activeTime,
        termStartDate,
        termEndDate,
        directorName: directorName.trim() || profile.directorName,
        enrollment,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-school-blue-deep/50 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 overflow-hidden shadow-xl">
        <div className="px-6 py-4 bg-school-blue text-white flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold">
              Academic Year, Term & Dates
            </h2>
            <p className="text-xs text-blue-100">
              Update the active school year, term choice, week number, and term calendar dates.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Academic Year
              </label>
              <input
                type="number"
                min={2020}
                max={2040}
                required
                value={academicYear}
                onChange={(e) => setAcademicYear(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-school-blue"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Active Week Number
              </label>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={currentWeek}
                onChange={(e) => setCurrentWeek(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-school-blue"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-school-blue mb-1.5">
              Term of Choice
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {[...TERM_CHOICES, 'Custom'].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setTermChoice(opt)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    termChoice === opt
                      ? 'bg-school-blue text-white border-school-blue'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
            {termChoice === 'Custom' && (
              <input
                type="text"
                required
                value={customTerm}
                onChange={(e) => setCustomTerm(e.target.value)}
                placeholder="Enter custom term label (e.g., Special Mock Term)"
                className="mt-2 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Active Date
              </label>
              <input
                type="date"
                required
                value={activeDate}
                onChange={(e) => setActiveDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Active Time
              </label>
              <input
                type="time"
                required
                value={activeTime}
                onChange={(e) => setActiveTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Term Start Date
              </label>
              <input
                type="date"
                value={termStartDate}
                onChange={(e) => setTermStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Term End Date
              </label>
              <input
                type="date"
                value={termEndDate}
                onChange={(e) => setTermEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Director of Studies Name
              </label>
              <input
                type="text"
                value={directorName}
                onChange={(e) => setDirectorName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-school-blue mb-1">
                Student Enrollment
              </label>
              <input
                type="number"
                min={0}
                value={enrollment}
                onChange={(e) => setEnrollment(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-3 border-t border-slate-100">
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
              {saving ? 'Updating...' : 'Apply Term & Dates'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
