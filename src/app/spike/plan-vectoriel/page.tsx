import type { Metadata } from "next";
import { SpikePlanVectoriel } from "@/components/plan-vectoriel/spike-plan-vectoriel";

export const metadata: Metadata = {
  title: "Spike · plan vectoriel openPlan3D",
};

// Spike jetable : tout se passe dans le navigateur, aucune donnée serveur n'est lue ni écrite.
export default function Page() {
  return <SpikePlanVectoriel />;
}
