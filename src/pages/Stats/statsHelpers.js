import i18n from "../../i18n";

const RANGE_KEYS = ["day", "week", "month", "year"];
const ORIGIN_KEYS = ["all", "player", "manual"];

export function getMonthNames(t) {
  const months = t("pages.stats.months", { returnObjects: true });
  if (Array.isArray(months) && months.length === 12) return months;
  const locale = String(i18n.language || "").toLowerCase().startsWith("en") ? "en-US" : "es-ES";
  return Array.from({ length: 12 }, (_, month) =>
    new Date(2024, month, 1).toLocaleDateString(locale, { month: "long" }).toUpperCase(),
  );
}

export function getRangesRel(t) {
  return RANGE_KEYS.map((key) => ({
    key,
    label: t(`pages.stats.ranges.${key}.label`),
    desc: t(`pages.stats.ranges.${key}.desc`),
  }));
}

export function getOriginModes(t) {
  return ORIGIN_KEYS.map((id) => ({
    id,
    label: t(`pages.stats.origins.${id}`),
    icon: id,
  }));
}
