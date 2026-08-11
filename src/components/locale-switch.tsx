import Link from "next/link";

export function LocaleSwitch({ locale, label }: { locale: string; label: string }) {
  const target = locale === "zh-CN" ? "en" : "zh-CN";
  return <Link className="locale-link" href={`/${target}`}>{label}</Link>;
}
