"use client";

import { useSyncedSetting, type SettingSpec } from "@/lib/synced-setting";

import { semesterInfo, type SemesterConfig } from "./semester";
const STORAGE_KEY = "leadership-os-semester";
function getDefaultSemester(): SemesterConfig {
  const now = new Date();
  const month = now.getMonth();

  if (month >= 7 && month <= 11) {
    const year = now.getFullYear();
    return {
      startDate: `${year}-08-25`,
      endDate: `${year}-12-15`,
      examStart: `${year}-12-01`,
      name: `Fall ${year}`,
    };
  } else {
    const year = now.getFullYear();
    return {
      startDate: `${year}-01-15`,
      endDate: `${year}-05-15`,
      examStart: `${year}-05-01`,
      name: `Spring ${year}`,
    };
  }
}

// Term dates follow the account (src/lib/synced-setting.ts). The fallback is
// computed rather than constant — it guesses the current term from today's date —
// so it's resolved once here instead of on every read.
const SEMESTER: SettingSpec<SemesterConfig> = {
  key: STORAGE_KEY,
  fallback: getDefaultSemester(),
  revive: (raw) => {
    const c = raw as Partial<SemesterConfig> | null;
    return c && typeof c.startDate === "string" && typeof c.endDate === "string"
      ? { ...getDefaultSemester(), ...c }
      : null;
  },
};

export function useSemester() {
  const { value: config, setValue: updateSemester } = useSyncedSetting(SEMESTER);

  return { config, updateSemester, getInfo: () => semesterInfo(config) };
}
