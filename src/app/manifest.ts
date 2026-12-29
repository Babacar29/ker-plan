import type { MetadataRoute } from "next";

/** Nom et icône quand l'app est ajoutée à l'écran d'accueil d'un téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kër Plan",
    short_name: "Kër Plan",
    lang: "fr",
    start_url: "/",
    display: "browser",
    background_color: "#006a70",
    theme_color: "#006a70",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
