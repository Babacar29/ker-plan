import { describe, expect, it } from "vitest";
import { formuleEffective } from "./formules";

const GRATUITE = { id: 1, parDefaut: true };
const PRO = { id: 2, parDefaut: false };
const MAINTENANT = new Date("2026-12-28T12:00:00Z");
const formule = (formuleId: number | null, fin: string | null) =>
  formuleEffective({ formuleId, formuleFinLe: fin ? new Date(fin) : null }, [GRATUITE, PRO], MAINTENANT);

describe("formuleEffective", () => {
  it("garde la formule du client tant qu'elle court", () => {
    expect(formule(2, "2026-12-29T00:00:00Z")).toBe(PRO);
    expect(formule(2, null)).toBe(PRO);
  });

  it("revient à la formule par défaut sans abonnement, ou une fois terminé", () => {
    expect(formule(null, null)).toBe(GRATUITE);
    expect(formule(2, "2026-12-28T11:59:59Z")).toBe(GRATUITE);
  });
});
