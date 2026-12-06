import type { ClassAttendanceReport, ClassEnrollment } from '../types.ts';

export type SeniorLevelKey = 'S.1' | 'S.2' | 'S.3' | 'S.4' | 'S.5' | 'S.6';

export const SENIOR_LEVELS: {
  level: SeniorLevelKey;
  label: string;
  section: 'O-Level' | 'A-Level';
}[] = [
  { level: 'S.1', label: 'Senior 1', section: 'O-Level' },
  { level: 'S.2', label: 'Senior 2', section: 'O-Level' },
  { level: 'S.3', label: 'Senior 3', section: 'O-Level' },
  { level: 'S.4', label: 'Senior 4', section: 'O-Level' },
  { level: 'S.5', label: 'Senior 5', section: 'A-Level' },
  { level: 'S.6', label: 'Senior 6', section: 'A-Level' },
];

export interface StreamEnrollmentItem {
  className: string;
  streamLabel: string;
  aLevelTrack?: 'Arts' | 'Sciences';
  totalEnrolled: number;
  latestPresent?: number;
  latestAbsent?: number;
  latestDate?: string;
}

export interface ClassLevelEnrollmentRollup {
  level: SeniorLevelKey;
  label: string;
  section: 'O-Level' | 'A-Level';
  streams: StreamEnrollmentItem[];
  totalEnrolled: number;
  artsTotal?: number;
  sciencesTotal?: number;
}

export function inferSeniorLevel(rawClassName: string, explicitLevel?: string): SeniorLevelKey | null {
  const source = `${explicitLevel || ''} ${rawClassName || ''}`.trim();
  const match = source.match(/\bs(?:enior)?[\s.]*([1-6])\b/i);
  if (match && match[1]) {
    return `S.${match[1]}` as SeniorLevelKey;
  }
  return null;
}

export function inferStreamLabel(className: string, level: SeniorLevelKey): string {
  const stripped = className
    .replace(new RegExp(`^s(?:enior)?[\\s.]*${level.slice(2)}\\b[\\s.:-]*`, 'i'), '')
    .trim();
  return stripped || 'Main';
}

export function computeEnrollmentRollupByLevel(
  classEnrollments: ClassEnrollment[],
  classAttendanceReports: ClassAttendanceReport[]
): {
  levels: ClassLevelEnrollmentRollup[];
  grandTotalEnrolled: number;
  unclassifiedStreams: StreamEnrollmentItem[];
} {
  const streamMap = new Map<
    string,
    {
      level: SeniorLevelKey | null;
      className: string;
      streamLabel: string;
      aLevelTrack?: 'Arts' | 'Sciences';
      totalEnrolled: number;
      latestPresent?: number;
      latestAbsent?: number;
      latestDate?: string;
    }
  >();

  for (const ce of classEnrollments) {
    const key = ce.className.trim().toLowerCase();
    if (!key) continue;
    const level = inferSeniorLevel(ce.className);
    const streamLabel = level ? inferStreamLabel(ce.className, level) : ce.className;
    const track =
      level === 'S.5' || level === 'S.6'
        ? /\barts\b/i.test(ce.className)
          ? 'Arts'
          : /\bsciences?\b/i.test(ce.className)
            ? 'Sciences'
            : undefined
        : undefined;
    streamMap.set(key, {
      level,
      className: ce.className.trim(),
      streamLabel,
      aLevelTrack: track,
      totalEnrolled: Math.max(0, Number(ce.totalEnrolled) || 0),
    });
  }

  for (const rep of classAttendanceReports) {
    const key = rep.className.trim().toLowerCase();
    if (!key) continue;
    const level = inferSeniorLevel(rep.className, rep.classLevel);
    const streamLabel =
      rep.stream?.trim() || (level ? inferStreamLabel(rep.className, level) : rep.className);
    const track =
      rep.aLevelTrack ||
      (level === 'S.5' || level === 'S.6'
        ? /\barts\b/i.test(rep.className)
          ? 'Arts'
          : /\bsciences?\b/i.test(rep.className)
            ? 'Sciences'
            : undefined
        : undefined);

    const existing = streamMap.get(key);
    const repEnrolled = Math.max(0, Number(rep.totalEnrolled) || 0);
    if (!existing) {
      streamMap.set(key, {
        level,
        className: rep.className.trim(),
        streamLabel,
        aLevelTrack: track,
        totalEnrolled: repEnrolled,
        latestPresent: rep.studentsPresent,
        latestAbsent: rep.studentsAbsent,
        latestDate: rep.date,
      });
    } else {
      existing.totalEnrolled = Math.max(existing.totalEnrolled, repEnrolled);
      if (!existing.aLevelTrack && track) existing.aLevelTrack = track;
      if (!existing.latestDate || rep.date >= existing.latestDate) {
        existing.latestDate = rep.date;
        existing.latestPresent = rep.studentsPresent;
        existing.latestAbsent = rep.studentsAbsent;
      }
    }
  }

  const allItems = Array.from(streamMap.values());
  const unclassifiedStreams: StreamEnrollmentItem[] = [];

  const levels: ClassLevelEnrollmentRollup[] = SENIOR_LEVELS.map(({ level, label, section }) => {
    const streams = allItems
      .filter((item) => item.level === level)
      .map(({ level: _l, ...rest }) => rest)
      .sort((a, b) => a.className.localeCompare(b.className));

    const totalEnrolled = streams.reduce((sum, s) => sum + s.totalEnrolled, 0);
    const artsTotal =
      section === 'A-Level'
        ? streams
            .filter((s) => s.aLevelTrack === 'Arts' || /\barts\b/i.test(s.className))
            .reduce((sum, s) => sum + s.totalEnrolled, 0)
        : undefined;
    const sciencesTotal =
      section === 'A-Level'
        ? streams
            .filter((s) => s.aLevelTrack === 'Sciences' || /\bsciences?\b/i.test(s.className))
            .reduce((sum, s) => sum + s.totalEnrolled, 0)
        : undefined;

    return {
      level,
      label,
      section,
      streams,
      totalEnrolled,
      artsTotal,
      sciencesTotal,
    };
  });

  for (const item of allItems) {
    if (!item.level) {
      const { level: _l, ...rest } = item;
      unclassifiedStreams.push(rest);
    }
  }

  const grandTotalEnrolled =
    levels.reduce((sum, l) => sum + l.totalEnrolled, 0) +
    unclassifiedStreams.reduce((sum, s) => sum + s.totalEnrolled, 0);

  return {
    levels,
    grandTotalEnrolled,
    unclassifiedStreams,
  };
}
