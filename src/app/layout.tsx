import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Gabarito } from "next/font/google";
import { Menu } from "@/components/menu";
import { getSession } from "@/lib/auth";
import "./globals.css";

const police = Gabarito({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Kër Plan",
  description: "Dessine ta maison, connais son prix, avant de poser la première pierre.",
};

/** Barre du navigateur sur téléphone. */
export const viewport: Viewport = { themeColor: "#006a70" };

/** Affiche seulement le lien Admin : l'accès, lui, se vérifie dans chaque page. */
async function MenuSession() {
  const session = await getSession();
  return <Menu admin={session?.user.role === "admin"} />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${police.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Suspense>
          <MenuSession />
        </Suspense>
        <div className="flex flex-1 flex-col pb-(--bas) pl-(--cote)">{children}</div>
      </body>
    </html>
  );
}
