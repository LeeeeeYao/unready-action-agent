import { InviteAccess } from "../../components/invite-access";

export default async function InvitePage({ searchParams }: { searchParams: Promise<{ locale?: string }> }) {
  const { locale } = await searchParams;
  return <InviteAccess locale={locale === "zh-CN" ? "zh-CN" : "en"} />;
}
