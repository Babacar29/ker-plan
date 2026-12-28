import { and, eq, isNull } from "drizzle-orm";
import { db } from "./index";
import { users } from "./schema";

/** Donne les droits admin au premier compte : `pnpm admin:promouvoir <email>`. Les suivants se nomment dans l'espace admin. */
async function promouvoir(email: string | undefined) {
  if (!email) throw new Error("Usage : pnpm admin:promouvoir <email>");
  const [compte] = await db.update(users).set({ role: "admin" }).where(and(eq(users.email, email), isNull(users.suspenduLe))).returning({ id: users.id });
  if (!compte) throw new Error("Aucun compte actif avec cet email. Crée-le d'abord sur la page d'inscription.");
  console.log(`${email} est maintenant admin.`);
}

promouvoir(process.argv[2]).then(() => process.exit(0), (e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
