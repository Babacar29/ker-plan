import type { Formule, MoyenPaiement } from "@/db/schema";

export const MOYENS_PAIEMENT: Record<MoyenPaiement, string> = {
  wave: "Wave",
  orange_money: "Orange Money",
  especes: "Espèces",
  virement: "Virement",
  autre: "Autre",
};

/** Celle du client tant qu'elle court, sinon la formule par défaut. */
export function formuleEffective<F extends Pick<Formule, "id" | "parDefaut">>(
  client: { formuleId: number | null; formuleFinLe: Date | null },
  formules: F[],
  maintenant = new Date(),
): F | null {
  const enCours = client.formuleFinLe === null || client.formuleFinLe > maintenant;
  const choisie = enCours ? formules.find((f) => f.id === client.formuleId) : undefined;
  return choisie ?? formules.find((f) => f.parDefaut) ?? null;
}

export const libelleLimite = (maxProjets: number | null) =>
  maxProjets === null ? "projets illimités" : `${maxProjets} projet${maxProjets > 1 ? "s" : ""} maximum`;
