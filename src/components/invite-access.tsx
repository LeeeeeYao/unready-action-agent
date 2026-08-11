"use client";

import { FormEvent, useState } from "react";

const copy = {
  en: {
    kicker: "Closed beta",
    title: "A small room for first moves.",
    intro: "Unready is being tried with a small group while we improve the action agent. Enter the invitation code you received.",
    label: "Invitation code",
    submit: "Enter Unready",
    loading: "Checking…",
    error: "That code did not work. Check it and try again.",
    switch: "中文",
  },
  "zh-CN": {
    kicker: "小范围试用",
    title: "先在一个小房间里迈出第一步。",
    intro: "Unready 正和一小群人一起打磨行动 Agent。请输入你收到的邀请码。",
    label: "邀请码",
    submit: "进入 Unready",
    loading: "正在确认…",
    error: "邀请码不正确，请检查后重试。",
    switch: "English",
  },
} as const;

export function InviteAccess({ locale }: { locale: "en" | "zh-CN" }) {
  const t = copy[locale];
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(false);
    try {
      const response = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!response.ok) throw new Error("Invite rejected");
      window.location.assign(`/${locale}`);
    } catch {
      setError(true);
      setLoading(false);
    }
  }

  return (
    <main className="site-shell invite-shell">
      <header className="topbar">
        <span className="wordmark">unready<span className="wordmark-dot">.</span></span>
        <a className="locale-link" href={locale === "en" ? "/invite?locale=zh-CN" : "/invite?locale=en"}>{t.switch}</a>
      </header>
      <section className="invite-card">
        <p className="eyebrow">{t.kicker}</p>
        <h1>{t.title}</h1>
        <p className="experience-lede">{t.intro}</p>
        <form className="goal-form" onSubmit={submit}>
          <label className="field field-major">
            <span>{t.label}</span>
            <input value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" autoFocus />
          </label>
          {error ? <p className="form-error" role="alert">{t.error}</p> : null}
          <button className="primary-button" type="submit" disabled={loading}>{loading ? t.loading : t.submit} <span aria-hidden="true">↗</span></button>
        </form>
      </section>
    </main>
  );
}
