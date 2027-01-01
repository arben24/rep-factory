/** Kalendertage in Ortszeit, als "JJJJ-MM-TT". */
const pad = (n: number) => String(n).padStart(2, '0');
const format = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const dayKey = (t: number, offsetDays = 0): string => {
  const d = new Date(t);
  return format(new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays, 12));
};

/** Mitternacht am Ende des Tages, der offsetDays nach t liegt. */
export const endOfDay = (t: number, offsetDays = 0): number => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays + 1).getTime();
};

/** Die sieben Tage der Woche von t, beginnend am Montag. */
export const weekDays = (t: number): string[] => {
  const sinceMonday = (new Date(t).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => dayKey(t, i - sinceMonday));
};
