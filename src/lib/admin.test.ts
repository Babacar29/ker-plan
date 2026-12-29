import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { formules, journalAdmin, paiements, plansReference, projets, users } from "@/db/schema";
import {
  annulerPaiement,
  attribuerFormule,
  changerRole,
  chiffresCles,
  enregistrerFormule,
  enregistrerPaiement,
  ErreurAdmin,
  listerComptes,
  listerFormules,
  obtenirCompte,
  reinitialiserMotDePasse,
  supprimerCompte,
  suspendreCompte,
  type Admin,
} from "./admin";
import { creerSession, hashMotDePasse, obtenirUtilisateurSession, verifierMotDePasse } from "./auth";
import { creerPlanReference, validerPlanReference } from "./banque-plans";
import { EXEMPLE_VILLA_OPENPLAN3D } from "./plan-vectoriel/exemple-villa";
import { importerOpenPlan3D } from "./plan-vectoriel/import-openplan3d";
import { creerProjet, droitsProjets, dupliquerProjet, ErreurProjet, listerProjets, type CreationProjet } from "./projets";

const JOUR = 24 * 60 * 60 * 1000;
const PREFIXE = `admin-test-${Date.now()}`;
const email = (nom: string) => `${PREFIXE}-${nom}@kerplan.test`;
const ids = (r: { lignes: { id: number }[] }) => r.lignes.map((l) => l.id).sort((a, b) => a - b);

let admin: Admin;
let clientA: number;
let clientB: number;
let planId: number;
let formuleId: number;
let projet: CreationProjet;

const journal = async () => (await db.select().from(journalAdmin).where(eq(journalAdmin.adminEmail, admin.email))).map((l) => `${l.action} | ${l.detail}`);
const compte = async (id: number) => (await obtenirCompte(id))!.compte;

beforeAll(async () => {
  const passwordHash = await hashMotDePasse("test-admin-pwd");
  const crees = await db
    .insert(users)
    .values([
      { email: email("chef"), passwordHash, role: "admin" as const },
      { email: email("a"), passwordHash },
      { email: email("b"), passwordHash },
    ])
    .returning();
  admin = { id: crees[0].id, email: crees[0].email };
  [clientA, clientB] = [crees[1].id, crees[2].id];

  await enregistrerFormule(admin, null, { nom: PREFIXE, prixMensuelFcfa: 5000, maxProjets: 1, active: true });
  formuleId = (await listerFormules()).find((f) => f.nom === PREFIXE)!.id;
  planId = (await creerPlanReference({ plan: importerOpenPlan3D(EXEMPLE_VILLA_OPENPLAN3D).plan, avertissements: [] })).id;
  await validerPlanReference(planId);
  projet = { nom: "Maison", surfaceTerrainM2: 300, typeStructure: "parpaing", typeToiture: "dalle_beton", standing: "moyen", modeBriques: "usine", nbNiveaux: null, planReferenceId: planId };
}, 30_000);

afterAll(async () => {
  await db.delete(paiements).where(like(paiements.clientEmail, `${PREFIXE}%`));
  await db.delete(users).where(like(users.email, `${PREFIXE}%`));
  await db.delete(journalAdmin).where(eq(journalAdmin.adminEmail, admin.email));
  await db.delete(formules).where(eq(formules.id, formuleId));
  await db.delete(plansReference).where(inArray(plansReference.id, [planId]));
}, 30_000);

describe("qui voit quoi", () => {
  it("l'admin voit tous les comptes, et seulement ceux de sa recherche", async () => {
    const tous = await listerComptes();
    expect(tous.total).toBeGreaterThanOrEqual(3);
    expect(ids(tous)).toEqual(expect.arrayContaining([admin.id, clientA, clientB]));
    expect(ids(await listerComptes({ recherche: PREFIXE }))).toEqual([admin.id, clientA, clientB].sort((a, b) => a - b));
    const seul = await listerComptes({ recherche: email("a").toUpperCase() });
    expect([ids(seul), seul.total]).toEqual([[clientA], 1]);
  });

  it("une recherche ne prend pas % ni _ pour des jokers", async () => {
    expect((await listerComptes({ recherche: `${PREFIXE}%b` })).lignes).toEqual([]);
    expect((await listerComptes({ recherche: `${PREFIXE}_b` })).lignes).toEqual([]);
  });

  it("un client ne voit que ses projets, et un compte sans projet n'en voit aucun", async () => {
    const p = await creerProjet(projet, clientB);
    expect((await listerProjets(clientB)).map((x) => x.id)).toEqual([p.id]);
    expect(await listerProjets(clientA)).toEqual([]);
    expect((await listerComptes({ recherche: email("b") })).lignes[0].nbProjets).toBe(1);
    expect((await obtenirCompte(clientB))!.projets.map((x) => x.id)).toEqual([p.id]);
    expect((await obtenirCompte(clientA))!.projets).toEqual([]);
  }, 20_000);

  it("la fiche d'un compte inconnu est vide", async () => {
    expect(await obtenirCompte(2_000_000_000)).toBeNull();
    expect(await obtenirCompte(Number.NaN)).toBeNull();
  });
});

describe("comptes", () => {
  it("suspendre coupe les sessions ouvertes, réactiver rouvre la connexion", async () => {
    const { token } = await creerSession(clientA);
    expect(await obtenirUtilisateurSession(token)).toEqual({ id: clientA, email: email("a"), role: "client" });
    await suspendreCompte(admin, clientA, true);
    expect(await obtenirUtilisateurSession(token)).toBeNull();

    // Même une session créée malgré la suspension ne sert à rien.
    const pendant = await creerSession(clientA);
    expect(await obtenirUtilisateurSession(pendant.token)).toBeNull();
    await suspendreCompte(admin, clientA, false);
    expect((await obtenirUtilisateurSession(pendant.token))?.id).toBe(clientA);
  }, 20_000);

  it("l'admin ne peut ni se suspendre, ni se rétrograder, ni se supprimer", async () => {
    await expect(suspendreCompte(admin, admin.id, true)).rejects.toThrow(ErreurAdmin);
    await expect(changerRole(admin, admin.id, "client")).rejects.toThrow(ErreurAdmin);
    await expect(supprimerCompte(admin, admin.id, admin.email)).rejects.toThrow(ErreurAdmin);
    expect(await compte(admin.id)).toMatchObject({ role: "admin", suspenduLe: null });
  });

  it("le mot de passe provisoire remplace l'ancien et déconnecte", async () => {
    const { token } = await creerSession(clientA);
    const provisoire = await reinitialiserMotDePasse(admin, clientA);
    const [{ passwordHash }] = await db.select().from(users).where(eq(users.id, clientA));
    expect(await verifierMotDePasse(provisoire, passwordHash)).toBe(true);
    expect(await verifierMotDePasse("test-admin-pwd", passwordHash)).toBe(false);
    expect(await obtenirUtilisateurSession(token)).toBeNull();
    expect((await journal()).join("\n")).not.toContain(provisoire);
  }, 20_000);
});

describe("formules et paiements", () => {
  it("un renouvellement s'ajoute au temps restant et compte dans les encaissements", async () => {
    const paiement = { formuleId, montantFcfa: 5000, moyen: "wave" as const, mois: 1, reference: null };
    const avant = (await chiffresCles()).encaisseMois;
    await enregistrerPaiement(admin, clientB, paiement);
    const fin1 = (await compte(clientB)).formuleFinLe!;
    expect((fin1.getTime() - Date.now()) / JOUR).toBeGreaterThan(27);
    expect((fin1.getTime() - Date.now()) / JOUR).toBeLessThan(31.1);
    await enregistrerPaiement(admin, clientB, paiement);
    const fin2 = (await compte(clientB)).formuleFinLe!;
    expect((fin2.getTime() - fin1.getTime()) / JOUR).toBeGreaterThan(27);
    expect((await chiffresCles()).encaisseMois - avant).toBe(10_000);

    const [dernier] = (await obtenirCompte(clientB))!.paiements;
    await annulerPaiement(admin, dernier.id);
    expect((await chiffresCles()).encaisseMois - avant).toBe(5000);
    await expect(annulerPaiement(admin, dernier.id)).rejects.toThrow(ErreurAdmin);
  }, 30_000);

  it("la limite de projets bloque la création et la copie, jamais les projets existants", async () => {
    await attribuerFormule(admin, clientB, formuleId, null);
    expect(await droitsProjets(clientB)).toMatchObject({ max: 1, utilises: 1, peutCreer: false });
    await expect(creerProjet(projet, clientB)).rejects.toThrow(ErreurProjet);
    const [existant] = await listerProjets(clientB);
    await expect(dupliquerProjet(existant.id, clientB)).rejects.toThrow(ErreurProjet);
    expect(await listerProjets(clientB)).toHaveLength(1);
    expect((await droitsProjets(admin.id)).max).toBeNull();
  }, 20_000);

  it("une date de fin passée est refusée", async () => {
    await expect(attribuerFormule(admin, clientB, formuleId, new Date(Date.now() - JOUR))).rejects.toThrow(ErreurAdmin);
  });

  it("supprimer un compte demande son email, efface ses projets et garde ses paiements", async () => {
    await expect(supprimerCompte(admin, clientB, "autre@kerplan.test")).rejects.toThrow(ErreurAdmin);
    await supprimerCompte(admin, clientB, email("b"));
    expect(await obtenirCompte(clientB)).toBeNull();
    expect(await db.select().from(projets).where(eq(projets.userId, clientB))).toEqual([]);
    const restes = await db.select().from(paiements).where(eq(paiements.clientEmail, email("b")));
    expect(restes.map((p) => p.userId)).toEqual([null, null]);
    expect(await journal()).toContain(`Compte supprimé | ${email("b")}`);
  }, 20_000);
});
