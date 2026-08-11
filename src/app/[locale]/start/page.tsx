import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LocaleSwitch } from "../../../components/locale-switch";
import { StartExperience } from "../../../components/start-experience";

export default async function StartPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Nav" });
  const start = await getTranslations({ locale, namespace: "Start" });

  return (
    <main className="site-shell experience-shell">
      <header className="topbar">
        <Link className="wordmark" href={`/${locale}`} aria-label="Unready home">
          unready<span className="wordmark-dot">.</span>
        </Link>
        <LocaleSwitch locale={locale} label={t("language")} />
      </header>
      <Link className="back-link" href={`/${locale}`}>← {start("back")}</Link>
      <StartExperience locale={locale} />
    </main>
  );
}
