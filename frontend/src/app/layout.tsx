import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LexGuard — Counsel Workbench",
  description: "Contract review, redline negotiation, and obligation intelligence.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-[#F6F5F1] text-[#18181B] h-screen overflow-hidden selection:bg-amber-200/70 selection:text-[#18181B]">
        {children}
      </body>
    </html>
  );
}
