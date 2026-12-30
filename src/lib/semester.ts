export interface SemesterConfig {
  startDate: string;
  endDate: string;
  examStart: string;
  name: string;
}

// Count calendar days, including the entire last day and weeks crossing DST.
const number = (key: string) => Date.parse(key + "T00:00:00Z") / 86400000;
export function semesterInfo(config: SemesterConfig, now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  const first = number(config.startDate),
    last = number(config.endDate),
    exam = number(config.examStart);
  const totalWeeks = Math.max(1, Math.ceil((last - first + 1) / 7));
  const phase = today < first ? "before" : today > last ? "after" : "active";
  return {
    name: config.name,
    phase,
    totalWeeks,
    weekNumber: Math.max(0, Math.min(totalWeeks, Math.floor((today - first) / 7) + 1)),
    daysUntilStart: Math.max(0, first - today),
    daysUntilEnd: Math.max(0, last - today),
    isExamPeriod: phase === "active" && exam >= first && today >= exam,
  };
}
