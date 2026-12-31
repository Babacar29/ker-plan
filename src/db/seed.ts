import { insererCataloguesDepart } from "./catalogues-depart";
import { db } from "./index";
import { users } from "./schema";
import { hashMotDePasse } from "../lib/auth";

async function seed() {
  if (process.env.NODE_ENV === "production") {
    console.error("Refus d'exécuter le seed contre une base de production (NODE_ENV=production).");
    process.exit(1);
  }

  const passwordHash = await hashMotDePasse("motdepasse123");
  const [user] = await db
    .insert(users)
    .values({ email: "test@kerplan.sn", passwordHash })
    .onConflictDoNothing()
    .returning();

  console.log(`Utilisateur de test : test@kerplan.sn / motdepasse123 (id=${user?.id ?? "existant"})`);

  await insererCataloguesDepart();

  console.log("Seed terminé.");
}

seed().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
