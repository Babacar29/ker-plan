const URL_PAR_DEFAUT = "postgresql://postgres:postgres@127.0.0.1:5439/kerplan_test";
const HOTES_LOCAUX = ["127.0.0.1", "localhost", "[::1]"];

/**
 * Adresse de la base de test. DATABASE_URL n'est jamais lue : les tests vident la
 * base, ils ne doivent toucher ni la base de développement ni celle de production.
 */
export function urlBaseDeTest(valeur = process.env.TEST_DATABASE_URL): string {
  const url = new URL(valeur || URL_PAR_DEFAUT);
  // Un paramètre comme ?host= peut remplacer l'hôte vérifié ici.
  if (!HOTES_LOCAUX.includes(url.hostname) || url.search) {
    throw new Error("TEST_DATABASE_URL doit viser une base locale, sans paramètre : les tests l'effacent.");
  }
  if (!url.pathname.endsWith("_test")) {
    throw new Error("Le nom de la base de test doit finir par « _test » : les tests l'effacent.");
  }
  return url.href;
}
