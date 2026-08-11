import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LocaleSwitch } from "../../components/locale-switch";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Home" });
  const nav = await getTranslations({ locale, namespace: "Nav" });

  return (
    <main className="site-shell landing-shell">
      <header className="topbar">
        <Link className="wordmark" href={`/${locale}`} aria-label="Unready home">
          unready<span className="wordmark-dot">.</span>
        </Link>
        <LocaleSwitch locale={locale} label={nav("language")} />
      </header>

      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow">{t("eyebrow")}</p>
          <h1>
            <span>{t("headlineA")}</span>
            <em>{t("headlineB")}</em>
          </h1>
          <p className="hero-intro">{t("intro")}</p>
          <Link className="primary-link" href={`/${locale}/start`}>
            {t("primary")} <span aria-hidden="true">↗</span>
          </Link>
          <p className="quiet-note">{t("note")}</p>
        </div>

        <aside className="arrival-ticket" aria-label={t("ticketLabel")}>
          <p className="ticket-kicker">{t("ticketLabel")}</p>
          <ol>
            <li>{t("ticketOne")}</li>
            <li>{t("ticketTwo")}</li>
            <li>{t("ticketThree")}</li>
          </ol>
          <div className="ticket-stamp">GO<br />ANYWAY</div>
        </aside>
      </section>

      <section className="route-section" aria-labelledby="route-title">
        <p className="section-kicker" id="route-title">{t("stepsLabel")}</p>
        <div className="route-line" aria-hidden="true" />
        <div className="route-grid">
          {[
            ["01", t("stepOneTitle"), t("stepOneText")],
            ["02", t("stepTwoTitle"), t("stepTwoText")],
            ["03", t("stepThreeTitle"), t("stepThreeText")],
          ].map(([number, title, text]) => (
            <article className="route-step" key={number}>
              <span>{number}</span>
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="landing-footer">{t("footer")}</footer>
    </main>
  );
}
