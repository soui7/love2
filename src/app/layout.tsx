import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "=LOVE イントロクイズ | イコラブ楽曲チャレンジ",
  description:
    "=LOVE（イコールラブ）の楽曲で遊べるイントロクイズアプリ。Vercel + Stripe課金拡張対応。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body className="min-h-screen bg-gradient-to-br from-rose-50 via-pink-50 to-white text-slate-800 antialiased selection:bg-pink-200">
        {children}
      </body>
    </html>
  );
}
