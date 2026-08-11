import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Unready",
  description: "Start before you're ready.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
