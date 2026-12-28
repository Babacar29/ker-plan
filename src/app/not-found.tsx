import Link from "next/link";
import { Panneau } from "@/components/panneau";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <Panneau titre="Cette page n'existe pas">
      <p className="text-[17px]">Le projet ou le plan a peut-être été supprimé.</p>
      <Button size="lg" nativeButton={false} render={<Link href="/">Voir tes maisons</Link>} />
    </Panneau>
  );
}
