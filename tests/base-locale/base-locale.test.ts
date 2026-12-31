import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { urlBaseDeTest } from "./url";

describe("adresse de la base de test", () => {
  it("accepte une base locale dont le nom finit par _test", () => {
    expect(urlBaseDeTest("postgresql://u:p@localhost:5432/kerplan_test")).toContain("localhost");
    expect(urlBaseDeTest("")).toContain("127.0.0.1");
  });

  it.each([
    "postgresql://u:p@base.example.com/kerplan_test",
    "postgresql://u:p@localhost.example.com/kerplan_test",
    "postgresql://u:p@127.0.0.1/kerplan_test?host=base.example.com",
    "postgresql://u:p@127.0.0.1/kerplan",
  ])("refuse %s", (url) => {
    expect(() => urlBaseDeTest(url)).toThrow("les tests l'effacent");
  });
});

describe("base locale à la place de Neon", () => {
  it("l'application est branchée sur la base de test", async () => {
    const { rows } = await db.execute(sql`select current_database() as nom`);
    expect(String(rows[0].nom)).toMatch(/_test$/);
  });

  it("un lot dont une requête échoue n'écrit rien", async () => {
    const compte = { email: "base-locale-lot@kerplan.test", passwordHash: "x" };
    await expect(db.batch([db.insert(users).values(compte), db.insert(users).values(compte)])).rejects.toThrow();
    expect(await db.select().from(users).where(eq(users.email, compte.email))).toEqual([]);
  });

  it("refuse deux instructions dans une requête, comme Neon", async () => {
    await expect(db.execute(sql.raw("select 1; select 2"))).rejects.toThrow();
  });
});
