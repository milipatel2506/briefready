import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: turn a project request into a brief",
  description:
    "Paste a project request. BriefReady separates what the client confirmed from unclear wording and missing decisions, quotes the original request, and drafts a brief, a checklist and questions for the client.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
