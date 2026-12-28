import { randomInt } from "node:crypto";
import { and, asc, count, desc, eq, gte, ilike, isNotNull, isNull, lt, ne, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { formules, journalAdmin, paiements, plansReference, projets, sessions, users, type Formule, type MoyenPaiement } from "@/db/schema";
import { hashMotDePasse } from "./auth";
import { formaterDate, formaterFcfa } from "./format";
import { libelleLimite, MOYENS_PAIEMENT } from "./formules";

/** Opérations de l'espace admin. L'appelant a déjà vérifié le rôle ; chaque écriture laisse une trace au journal. */
export type Admin = { id: number; email: string };

/** Refus à montrer tel quel à l'admin. */
export class ErreurAdmin extends Error {}

export const PAR_PAGE = 30;
const JOUR_MS = 24 * 60 * 60 * 1000;
export const ALERTE_FIN_JOURS = 7;

const trace = (admin: Admin, action: string, detail: string) =>
  db.insert(journalAdmin).values({ adminId: admin.id, adminEmail: admin.email, action, detail });

export async function journaliser(admin: Admin, action: string, detail: string): Promise<void> {
  await trace(admin, action, detail);
}

// Lecture

export async function chiffresCles(maintenant = new Date()) {
  const il_y_a_30j = new Date(maintenant.getTime() - 30 * JOUR_MS);
  const debutMois = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1));
  const debutMoisPrecedent = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() - 1, 1));
  const client = eq(users.role, "client");
  const encaisse = (...periode: Parameters<typeof and>) =>
    db.select({ n: sum(paiements.montantFcfa) }).from(paiements).where(and(isNull(paiements.annuleLe), ...periode));

  const [[clients], [nouveaux], [actifs], [nbProjets], [nouveauxProjets], [mois], [moisPrecedent], [abonnes], [aRelire], finProche] = await Promise.all([
    db.select({ n: count() }).from(users).where(client),
    db.select({ n: count() }).from(users).where(and(client, gte(users.createdAt, il_y_a_30j))),
    db.select({ n: count() }).from(users).where(and(client, gte(users.derniereConnexionLe, il_y_a_30j))),
    db.select({ n: count() }).from(projets),
    db.select({ n: count() }).from(projets).where(gte(projets.createdAt, il_y_a_30j)),
    encaisse(gte(paiements.payeLe, debutMois)),
    encaisse(gte(paiements.payeLe, debutMoisPrecedent), lt(paiements.payeLe, debutMois)),
    db.select({ n: count() }).from(users).where(and(client, isNotNull(users.formuleId), sql`(${users.formuleFinLe} is null or ${users.formuleFinLe} > ${maintenant.toISOString()})`)),
    db.select({ n: count() }).from(plansReference).where(and(eq(plansReference.statut, "brouillon"), isNotNull(plansReference.planVectoriel))),
    db
      .select({ id: users.id, email: users.email, finLe: users.formuleFinLe })
      .from(users)
      .where(and(client, isNotNull(users.formuleId), gte(users.formuleFinLe, maintenant), lt(users.formuleFinLe, new Date(maintenant.getTime() + ALERTE_FIN_JOURS * JOUR_MS))))
      .orderBy(asc(users.formuleFinLe)),
  ]);
  return {
    clients: clients.n,
    nouveauxClients: nouveaux.n,
    clientsActifs: actifs.n,
    projets: nbProjets.n,
    nouveauxProjets: nouveauxProjets.n,
    encaisseMois: Number(mois.n ?? 0),
    encaisseMoisPrecedent: Number(moisPrecedent.n ?? 0),
    abonnes: abonnes.n,
    plansARelire: aRelire.n,
    finProche,
  };
}

const COLONNES_CLIENT = {
  id: users.id,
  email: users.email,
  role: users.role,
  suspenduLe: users.suspenduLe,
  formuleId: users.formuleId,
  formuleFinLe: users.formuleFinLe,
  derniereConnexionLe: users.derniereConnexionLe,
  createdAt: users.createdAt,
};

export async function listerComptes({ recherche = "", page = 1 }: { recherche?: string; page?: number } = {}) {
  const motif = `%${recherche.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const filtre = recherche.trim() ? ilike(users.email, motif) : undefined;
  const [[total], lignes] = await Promise.all([
    db.select({ n: count() }).from(users).where(filtre),
    db
      .select({ ...COLONNES_CLIENT, nbProjets: count(projets.id) })
      .from(users)
      .leftJoin(projets, eq(projets.userId, users.id))
      .where(filtre)
      .groupBy(users.id)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(PAR_PAGE)
      .offset((page - 1) * PAR_PAGE),
  ]);
  return { total: total.n, lignes };
}

export async function obtenirCompte(id: number) {
  if (!Number.isInteger(id)) return null;
  const [[compte], sesProjets, sesPaiements] = await Promise.all([
    db.select(COLONNES_CLIENT).from(users).where(eq(users.id, id)),
    db.select({ id: projets.id, nom: projets.nom, createdAt: projets.createdAt }).from(projets).where(eq(projets.userId, id)).orderBy(desc(projets.createdAt)),
    db.select().from(paiements).where(eq(paiements.userId, id)).orderBy(desc(paiements.payeLe)),
  ]);
  return compte ? { compte, projets: sesProjets, paiements: sesPaiements } : null;
}

export async function listerFormules(): Promise<(Formule & { nbClients: number })[]> {
  const [toutes, parFormule] = await Promise.all([
    db.select().from(formules).orderBy(asc(formules.prixMensuelFcfa), asc(formules.id)),
    db.select({ id: users.formuleId, n: count() }).from(users).where(isNotNull(users.formuleId)).groupBy(users.formuleId),
  ]);
  return toutes.map((f) => ({ ...f, nbClients: parFormule.find((x) => x.id === f.id)?.n ?? 0 }));
}

export async function listerPaiements(page = 1) {
  const [[total], lignes] = await Promise.all([
    db.select({ n: count() }).from(paiements),
    db.select().from(paiements).orderBy(desc(paiements.payeLe), desc(paiements.id)).limit(PAR_PAGE).offset((page - 1) * PAR_PAGE),
  ]);
  return { total: total.n, lignes };
}

export async function listerJournal(page = 1) {
  const [[total], lignes] = await Promise.all([
    db.select({ n: count() }).from(journalAdmin),
    db.select().from(journalAdmin).orderBy(desc(journalAdmin.createdAt), desc(journalAdmin.id)).limit(PAR_PAGE).offset((page - 1) * PAR_PAGE),
  ]);
  return { total: total.n, lignes };
}

// Comptes

async function compteOuRefus(id: number) {
  const [compte] = await db.select(COLONNES_CLIENT).from(users).where(eq(users.id, id));
  if (!compte) throw new ErreurAdmin("Ce compte n'existe plus.");
  return compte;
}

/** Personne n'agit sur son propre compte : il reste ainsi toujours au moins un admin en activité. */
async function autreCompte(admin: Admin, id: number) {
  if (id === admin.id) throw new ErreurAdmin("Tu ne peux pas faire cela sur ton propre compte.");
  return compteOuRefus(id);
}

export async function suspendreCompte(admin: Admin, id: number, suspendre: boolean): Promise<void> {
  const compte = await autreCompte(admin, id);
  await db.batch([
    db.update(users).set({ suspenduLe: suspendre ? new Date() : null }).where(eq(users.id, id)),
    // Suspendre ferme aussi les appareils déjà connectés.
    db.delete(sessions).where(suspendre ? eq(sessions.userId, id) : sql`false`),
    trace(admin, suspendre ? "Compte suspendu" : "Compte réactivé", compte.email),
  ]);
}

export async function changerRole(admin: Admin, id: number, role: "client" | "admin"): Promise<void> {
  const compte = await autreCompte(admin, id);
  await db.batch([
    db.update(users).set({ role }).where(eq(users.id, id)),
    trace(admin, role === "admin" ? "Droits admin donnés" : "Droits admin retirés", compte.email),
  ]);
}

/** Sans caractères qui se confondent à la lecture : il sera dicté ou recopié. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const motDePasseProvisoire = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Renvoie le mot de passe provisoire, à transmettre au client : il n'est gardé nulle part en clair. */
export async function reinitialiserMotDePasse(admin: Admin, id: number): Promise<string> {
  const compte = await autreCompte(admin, id);
  const provisoire = motDePasseProvisoire();
  const passwordHash = await hashMotDePasse(provisoire);
  await db.batch([
    db.update(users).set({ passwordHash }).where(eq(users.id, id)),
    db.delete(sessions).where(eq(sessions.userId, id)),
    trace(admin, "Mot de passe réinitialisé", compte.email),
  ]);
  return provisoire;
}

/** Efface le compte et ses projets. Les paiements restent, pour la comptabilité. */
export async function supprimerCompte(admin: Admin, id: number, confirmation: string): Promise<void> {
  const compte = await autreCompte(admin, id);
  if (confirmation.trim().toLowerCase() !== compte.email.toLowerCase()) throw new ErreurAdmin("L'email recopié ne correspond pas.");
  await db.batch([db.delete(users).where(eq(users.id, id)), trace(admin, "Compte supprimé", compte.email)]);
}

// Formules et paiements

async function formuleOuRefus(id: number): Promise<Formule> {
  const [formule] = await db.select().from(formules).where(eq(formules.id, id));
  if (!formule) throw new ErreurAdmin("Cette formule n'existe plus.");
  return formule;
}

/** Change la formule sans paiement : geste commercial, correction. `null` ramène à la formule par défaut. */
export async function attribuerFormule(admin: Admin, id: number, formuleId: number | null, finLe: Date | null): Promise<void> {
  const compte = await compteOuRefus(id);
  const formule = formuleId === null ? null : await formuleOuRefus(formuleId);
  if (formule && finLe && finLe <= new Date()) throw new ErreurAdmin("La date de fin est déjà passée.");
  await db.batch([
    db.update(users).set({ formuleId, formuleFinLe: formule ? finLe : null }).where(eq(users.id, id)),
    trace(admin, "Formule changée", `${compte.email} : ${formule ? `${formule.nom}, ${finLe ? `jusqu'au ${formaterDate(finLe)}` : "sans date de fin"}` : "formule par défaut"}`),
  ]);
}

export async function enregistrerPaiement(
  admin: Admin,
  id: number,
  p: { formuleId: number; montantFcfa: number; moyen: MoyenPaiement; mois: number; reference: string | null },
): Promise<void> {
  const [compte, formule] = await Promise.all([compteOuRefus(id), formuleOuRefus(p.formuleId)]);
  if (!formule.active && compte.formuleId !== formule.id) throw new ErreurAdmin("Cette formule n'est plus en vente.");
  // Un renouvellement s'ajoute au temps restant ; un changement de formule part d'aujourd'hui.
  // Calculé par la base, pour que deux paiements rapprochés s'additionnent.
  const finLe = sql`case
    when ${users.formuleId} = ${formule.id} and ${users.formuleFinLe} is null then null
    else greatest(now(), case when ${users.formuleId} = ${formule.id} then ${users.formuleFinLe} else now() end) + make_interval(months => ${p.mois}::int)
  end`;
  await db.batch([
    db.insert(paiements).values({ userId: id, clientEmail: compte.email, formuleNom: formule.nom, montantFcfa: p.montantFcfa, moyen: p.moyen, mois: p.mois, reference: p.reference }),
    db.update(users).set({ formuleId: formule.id, formuleFinLe: finLe }).where(eq(users.id, id)),
    trace(admin, "Paiement enregistré", `${compte.email} : ${formaterFcfa(p.montantFcfa)} par ${MOYENS_PAIEMENT[p.moyen]}, ${formule.nom} pour ${p.mois} mois`),
  ]);
}

/** Retire le montant des encaissements. La formule du client ne bouge pas : l'admin la corrige lui-même au besoin. */
export async function annulerPaiement(admin: Admin, id: number): Promise<number | null> {
  const [annule] = await db.update(paiements).set({ annuleLe: new Date() }).where(and(eq(paiements.id, id), isNull(paiements.annuleLe))).returning();
  if (!annule) throw new ErreurAdmin("Ce paiement est déjà annulé.");
  await journaliser(admin, "Paiement annulé", `${annule.clientEmail} : ${formaterFcfa(annule.montantFcfa)} du ${formaterDate(annule.payeLe)}`);
  return annule.userId;
}

export async function enregistrerFormule(
  admin: Admin,
  id: number | null,
  f: { nom: string; prixMensuelFcfa: number; maxProjets: number | null; active: boolean },
): Promise<void> {
  const actuelle = id === null ? null : await formuleOuRefus(id);
  if (actuelle?.parDefaut && !f.active) throw new ErreurAdmin("La formule par défaut reste toujours en vente. Choisis-en une autre par défaut d'abord.");
  const [homonyme] = await db.select({ id: formules.id }).from(formules).where(and(ilike(formules.nom, f.nom.replace(/[\\%_]/g, "\\$&")), id === null ? undefined : ne(formules.id, id)));
  if (homonyme) throw new ErreurAdmin("Une formule porte déjà ce nom.");
  await db.batch([
    id === null ? db.insert(formules).values(f) : db.update(formules).set(f).where(eq(formules.id, id)),
    trace(admin, id === null ? "Formule créée" : "Formule modifiée", `${f.nom} : ${formaterFcfa(f.prixMensuelFcfa)} par mois, ${libelleLimite(f.maxProjets)}${f.active ? "" : ", retirée de la vente"}`),
  ]);
}

export async function choisirFormuleParDefaut(admin: Admin, id: number): Promise<void> {
  const formule = await formuleOuRefus(id);
  if (!formule.active) throw new ErreurAdmin("Remets d'abord cette formule en vente.");
  await db.batch([
    db.update(formules).set({ parDefaut: false }).where(eq(formules.parDefaut, true)),
    db.update(formules).set({ parDefaut: true }).where(eq(formules.id, id)),
    trace(admin, "Formule par défaut changée", formule.nom),
  ]);
}
