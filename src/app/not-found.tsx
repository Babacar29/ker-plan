import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
      <h1 className="text-[28px] font-semibold tracking-tight sm:text-[34px]">Cette page n&apos;existe pas</h1>
      <p className="mt-2 mb-6 text-[17px] text-muted-foreground">Le projet ou le plan a peut-être été supprimé.</p>
      <Button nativeButton={false} render={<Link href="/">Voir tes projets</Link>} />
    </main>
  );
}
