export const fmt = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString("ar-EG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const fmtDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("ar-EG", { year: "numeric", month: "2-digit", day: "2-digit" });

export const fmtTime = (d: Date | string) =>
  new Date(d).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });

export const fmtDateTime = (d: Date | string) => `${fmtDate(d)} ${fmtTime(d)}`;

export const inputDate = (d: Date | string) => {
  const x = new Date(d);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
};

export const CATEGORIES = [
  "إسبيرات السيارات",
  "إطارات وكفرات",
  "زيوت وشحوم",
  "بطاريات",
  "فلاتر",
  "قطع غيار متنوعة",
  "مستلزمات البنشر",
];

export const EXPENSE_CATEGORIES = ["إيجار", "رواتب", "كهرباء وماء", "عدة وأدوات", "نقل وشحن", "عام"];
