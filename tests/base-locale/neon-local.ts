import net from "node:net";
import { neonConfig, Pool } from "@neondatabase/serverless";
import { urlBaseDeTest } from "./url";

/** Le client Postgres de Neon parle à travers un WebSocket ; ici, il passe par une simple connexion TCP. */
class SocketLocal extends EventTarget {
  binaryType = "arraybuffer";
  readyState = 0;
  private tcp: net.Socket;

  constructor(adresse: string) {
    super();
    const { hostname, port } = new URL(adresse);
    this.tcp = net.connect(Number(port), hostname.replace(/^\[|\]$/g, ""));
    this.tcp.on("connect", () => {
      this.readyState = 1;
      this.dispatchEvent(new Event("open"));
    });
    this.tcp.on("data", (d) => this.dispatchEvent(new MessageEvent("message", { data: new Uint8Array(d).buffer })));
    this.tcp.on("error", (e) => this.dispatchEvent(Object.assign(new Event("error"), { message: e.message })));
    this.tcp.on("close", () => {
      this.readyState = 3;
      this.dispatchEvent(new Event("close"));
    });
  }

  send(donnees: Uint8Array | ArrayBuffer) {
    this.tcp.write(donnees instanceof ArrayBuffer ? new Uint8Array(donnees) : donnees);
  }

  close() {
    this.readyState = 2;
    this.tcp.end();
  }
}

type Requete = { query: string; params?: unknown[] };
type Resultat = { command: string; rowCount: number | null; rows: unknown[]; fields: { name: string; dataTypeID: number }[] };
type Executeur = { query: (config: object) => Promise<Resultat> };

// Valeurs en texte brut et requêtes préparées, comme le service HTTP de Neon.
async function executer(client: Executeur, { query, params }: Requete): Promise<Resultat> {
  const r = await client.query({
    text: query,
    values: params ?? [],
    rowMode: "array",
    queryMode: "extended",
    types: { getTypeParser: () => (v: unknown) => v },
  });
  return { command: r.command, rowCount: r.rowCount, rows: r.rows, fields: r.fields.map(({ name, dataTypeID }) => ({ name, dataTypeID })) };
}

/** Remplace le service HTTP de Neon par le Postgres local : le code de l'application reste inchangé. */
export function brancherPostgresLocal() {
  const url = urlBaseDeTest();
  process.env.DATABASE_URL = url;

  neonConfig.webSocketConstructor = SocketLocal;
  neonConfig.wsProxy = (hote, port) => `${hote}:${port}/`;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineConnect = false;
  neonConfig.pipelineTLS = false;

  const pool = new Pool({ connectionString: url, max: 4 });
  // Une connexion au repos coupée par le serveur ne doit pas faire tomber les tests.
  pool.on("error", () => {});

  neonConfig.fetchFunction = async (_adresse: string, init: { body: string }) => {
    const corps = JSON.parse(init.body) as Requete | { queries: Requete[] };
    let client;
    try {
      client = await pool.connect();
    } catch (cause) {
      throw new Error("Base de test injoignable. Lance « pnpm db:test:up ».", { cause });
    }
    try {
      if (!("queries" in corps)) return Response.json(await executer(client, corps));
      // Un lot est une transaction : tout passe, ou rien.
      await client.query("BEGIN");
      const results: Resultat[] = [];
      for (const q of corps.queries) results.push(await executer(client, q));
      await client.query("COMMIT");
      return Response.json({ results });
    } catch (e) {
      if ("queries" in corps) await client.query("ROLLBACK");
      const erreur = e as Error;
      return Response.json({ ...erreur, message: erreur.message }, { status: 400 });
    } finally {
      client.release();
    }
  };

  return { url, fermer: () => pool.end() };
}
