import type { SchoolDatabase } from '../types.ts';

export function createDemoDatabase(): SchoolDatabase {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const currentYear = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  return {
    schoolProfile: {
      name: 'Arua Public Secondary School',
      shortName: 'Arua Public S.S.',
      location: 'Arua Public Cell, Bazaar Ward, Arua Hill Division, Arua City, Uganda',
      poBox: 'P.O. Box 159, Arua, West Nile',
      founded: '1966',
      motto: 'Determined to Succeed',
      vision: 'To be a model school nurturing competent citizens for prosperity.',
      mission: 'To develop learners Intellectually, Physically, Morally, and Spiritually.',
      coreValues: ['Academic Excellence', 'Discipline', 'Integrity', 'Respect', 'Determination'],
      academicYear: currentYear,
      termChoice: 'Term I',
      termStartDate: '',
      termEndDate: '',
      activeDate: todayIso,
      activeTime: `${hh}:${mm}`,
      currentTerm: `Term I · ${currentYear}`,
      currentWeek: 1,
      directorName: 'Director of Studies',
      directorTitle: 'Office of the Director of Studies (DOS)',
      enrollment: 0,
      teachingStaffCount: 0,
    },
    teachers: [],
    observations: [],
    classroomRecords: [],
    weeklySummaries: [],
    feedbackRules: [
      {
        id: 'rule-1',
        name: 'Syllabus Coverage Lag Alert',
        metric: 'syllabusGap',
        threshold: 7,
        description: 'Triggers when a teacher’s syllabus completion trails the term target by 7% or more.',
        templateMessage:
          'Academic Supervision Notice: Your current syllabus coverage ({actual}%) is {gap}% behind the Week {week} target ({target}%). Please submit a two-week recovery pacing plan and priority topics to the DOS office by Friday.',
        autoSend: false,
        active: true,
      },
      {
        id: 'rule-2',
        name: 'Pedagogical Observation Support',
        metric: 'observationAvg',
        threshold: 75,
        description: 'Triggers when average classroom observation score falls below 75%.',
        templateMessage:
          'Instructional Coaching Follow-Up: Following your recent classroom observation (average {obsScore}%), let us schedule a 20-minute coaching check-in on lesson pacing, pre-staged teaching aids, and learner engagement strategies.',
        autoSend: false,
        active: true,
      },
      {
        id: 'rule-3',
        name: 'Classroom Pass Rate Intervention',
        metric: 'studentPassRate',
        threshold: 68,
        description: 'Triggers when a teacher’s average class assessment pass rate drops below 68%.',
        templateMessage:
          'Learner Performance Intervention: Recent assessment data shows a {passRate}% pass rate in your classes. Kindly compile a list of learners needing targeted remedial clinics and share diagnostic topic gaps with your Head of Department.',
        autoSend: true,
        active: true,
      },
      {
        id: 'rule-4',
        name: 'Lesson Delivery Consistency',
        metric: 'lessonCompletion',
        threshold: 85,
        description: 'Triggers when scheduled lessons taught falls below 85% for the cycle.',
        templateMessage:
          'Timetable Adherence Reminder: {taught} of {scheduled} scheduled lessons ({completion}%) were logged this cycle. Please coordinate make-up slots with the timetable master for any missed periods.',
        autoSend: false,
        active: true,
      },
    ],
    feedbackDispatches: [],
    messages: [],
    customReports: [],
    classEnrollments: [],
    students: [],
    attendanceEntries: [],
    classAttendanceReports: [],
    classLeaderKeys: [],
    classLeaderKeySummaries: [],
  };
}
