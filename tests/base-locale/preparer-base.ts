import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";
import { insererCataloguesDepart } from "../../src/db/catalogues-depart";
import { brancherPostgresLocal } from "./neon-local";

/** Une fois par lancement : base vidée, toutes les migrations depuis la première, puis les prix de départ. */
export default async function preparerBase() {
  const { url, fermer } = brancherPostgresLocal();
  try {
    const sql = neon(url);
    await sql`DROP SCHEMA IF EXISTS drizzle CASCADE`;
    await sql`DROP SCHEMA IF EXISTS public CASCADE`;
    await sql`CREATE SCHEMA public`;
    await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
    await insererCataloguesDepart();
  } finally {
    await fermer();
  }
}
