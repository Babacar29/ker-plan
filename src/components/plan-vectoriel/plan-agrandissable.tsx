"use client";

import { useState, type ReactNode } from "react";
import { PleinEcran } from "@/components/plein-ecran";
import type { PlanVectoriel } from "@/lib/plan-vectoriel/types";
import { VisionneusePlan, type Vue } from "./visionneuse-plan";

/** Le plan dans la page, avec un bouton plein écran. `volet` s'affiche à côté du plan en plein écran. */
export function PlanAgrandissable({
  plan,
  vueInitiale,
  fondInitial,
  titre,
  detail,
  volet,
  ouvertAuDepart = false,
}: {
  plan: PlanVectoriel;
  vueInitiale?: Vue;
  fondInitial?: boolean;
  titre: string;
  detail?: string;
  volet?: ReactNode;
  ouvertAuDepart?: boolean;
}) {
  const [ouvert, setOuvert] = useState(ouvertAuDepart);

  function fermer() {
    setOuvert(false);
    // Sans le paramètre qui l'a ouvert, recharger la page ne rouvre pas le plein écran.
    if (ouvertAuDepart) window.history.replaceState(null, "", window.location.pathname);
  }

  return (
    <>
      {/* Une seule vue 3D à la fois : celle de la page s'efface derrière le plein écran. */}
      {ouvert ? (
        <div className="h-[380px] sm:h-[600px] sm:max-h-[80dvh]" />
      ) : (
        <VisionneusePlan plan={plan} vueInitiale={vueInitiale} fondInitial={fondInitial} onPleinEcran={() => setOuvert(true)} />
      )}
      <PleinEcran ouvert={ouvert} onFermer={fermer} titre={titre} detail={detail}>
        {volet ? (
          <div className="h-full overflow-y-auto lg:grid lg:grid-cols-[1fr_420px] lg:overflow-hidden">
            <div className="h-[60dvh] lg:h-full lg:min-h-0">
              <VisionneusePlan plan={plan} vueInitiale={vueInitiale} fondInitial={fondInitial} remplir />
            </div>
            <aside className="border-t border-border p-5 lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">{volet}</aside>
          </div>
        ) : (
          <VisionneusePlan plan={plan} vueInitiale={vueInitiale} fondInitial={fondInitial} remplir />
        )}
      </PleinEcran>
    </>
  );
}
