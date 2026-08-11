import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { routing } from "../../i18n/routing";
import { ACCESS_COOKIE_NAME, hasBetaAccessConfiguration, hasValidAccessToken, requiresBetaAccess } from "../../access/token";

type Props = Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>;

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Meta" });
  return { title: t("title"), description: t("description") };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (requiresBetaAccess()) {
    const secret = process.env.UNREADY_ACCESS_SECRET;
    const token = (await cookies()).get(ACCESS_COOKIE_NAME)?.value;
    if (!hasBetaAccessConfiguration() || !await hasValidAccessToken(token, secret)) redirect(`/invite?locale=${locale}`);
  }
  const messages = await getMessages({ locale });

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
