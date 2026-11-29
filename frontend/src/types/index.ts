export type ScreenKey =
  | "S02"
  | "S03"
  | "S04"
  | "S05"
  | "S06"
  | "S09"
  | "S10"
  | "S11"
  | "S12"
  | "S13"
  | "S14"
  | "S15"
  | "S16"
  | "S17";

export interface NavGroup {
  groupTitle: string;
  items: {
    key: ScreenKey;
    label: string;
    adminOnly?: boolean;
  }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: "1. الرئيسية",
    items: [{ key: "S02", label: "لوحة المتابعة" }],
  },
  {
    groupTitle: "2. الهيكل ورأس المال",
    items: [
      { key: "S03", label: "الشركات" },
      { key: "S04", label: "المشاركون" },
      { key: "S05", label: "رأس المال" },
    ],
  },
  {
    groupTitle: "3. الدورة المالية السنوية",
    items: [
      { key: "S06", label: "الميزانيات" },
      { key: "S09", label: "الأرباح والاستحقاقات" },
      { key: "S12", label: "الأصول والاهتلاك" },
      { key: "S11", label: "السلف بين الشركات" },
      { key: "S13", label: "الزكاة" },
    ],
  },
  {
    groupTitle: "4. التقارير والإدارة",
    items: [
      { key: "S14", label: "التقارير" },
      { key: "S15", label: "سجل التدقيق" },
      { key: "S16", label: "إدارة النظام", adminOnly: true },
    ],
  },
];
