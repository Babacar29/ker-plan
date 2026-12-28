import { Suspense } from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Entete } from "@/components/entete";
import { getSession } from "@/lib/auth";
import "./globals.css";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "600", "700"],
});

export const metadata: Metadata = {
  title: "Kër Plan",
  description: "Dessine ta maison, connais son prix, avant de poser la première pierre.",
};

/** Affiche seulement le lien Admin : l'accès, lui, se vérifie dans chaque page. */
async function EnteteSession() {
  const session = await getSession();
  return <Entete admin={session?.user.role === "admin"} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Suspense fallback={<div className="h-14" />}>
          <EnteteSession />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
