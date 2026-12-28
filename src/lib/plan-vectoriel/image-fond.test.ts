import { describe, expect, it } from "vitest";
import { importerOpenPlan3D } from "./import-openplan3d";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./exemple-villa";
import { extraireImagesFond, remplacerImagesFond } from "./image-fond";
import type { PlanVectoriel } from "./types";

function planAvecImage(url: string): PlanVectoriel {
  const { plan } = importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D);
  plan.niveaux[0].imageFond!.url = url;
  return plan;
}

describe("images de fond", () => {
  it("extrait une photo et la remplace par son adresse", () => {
    const plan = planAvecImage(`data:image/png;base64,${Buffer.from("abc").toString("base64")}`);
    const { images, avertissements } = extraireImagesFond(plan);
    expect(avertissements).toEqual([]);
    expect(images).toHaveLength(1);
    expect(images[0]).toMatchObject({ indexNiveau: 0, typeMime: "image/png", extension: "png" });
    expect(images[0].contenu.toString()).toBe("abc");
    const publie = remplacerImagesFond(plan, new Map([[0, "https://blob/x.png"]]));
    expect(publie.niveaux[0].imageFond).toMatchObject({ url: "https://blob/x.png", metresParPixel: plan.niveaux[0].imageFond!.metresParPixel });
  });

  it("écarte un SVG avec un avertissement, sans perdre le tracé", () => {
    const plan = planAvecImage("data:image/svg+xml;base64,PHN2Zy8+");
    const { images, avertissements } = extraireImagesFond(plan);
    expect(images).toEqual([]);
    expect(avertissements).toHaveLength(1);
    const publie = remplacerImagesFond(plan, new Map());
    expect(publie.niveaux[0].imageFond).toBeUndefined();
    expect(publie.niveaux[0].murs).toEqual(plan.niveaux[0].murs);
  });
});
