const DEFAULT_DB_URL = "https://dakproelite-default-rtdb.firebaseio.com";
const DEFAULT_BASE_URL = "https://marketplace.acheteur.dakproelite.com";

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatLastMod(rawDate) {
  const num = Number(rawDate);
  const date = Number.isFinite(num) && num > 0 ? new Date(num) : new Date(rawDate || Date.now());
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString().split("T")[0];
  }
  return date.toISOString().split("T")[0];
}

export default async function handler(req, res) {
  try {
    const dbBase = (process.env.FIREBASE_DATABASE_URL || DEFAULT_DB_URL).replace(/\/+$/, "");
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    const proto = req.headers["x-forwarded-proto"] || "https";
    const siteOrigin = process.env.SITE_URL
      ? process.env.SITE_URL.replace(/\/+$/, "")
      : (host ? `${proto}://${host}` : DEFAULT_BASE_URL);

    const response = await fetch(`${dbBase}/dakpro_elite_medias/publications.json`);
    const data = response.ok ? await response.json() : null;

    const entries = [];
    const today = new Date().toISOString().split("T")[0];

    entries.push({
      loc: `${siteOrigin}/catalogue-medias.html`,
      lastmod: today,
      changefreq: "daily",
      priority: "0.9"
    });

    if (data && typeof data === "object") {
      Object.entries(data).forEach(([id, item]) => {
        if (!item || typeof item !== "object") return;
        if (item.actif === false || item.statut === "masque" || item.statut === "en_attente") return;

        const safeId = encodeURIComponent(String(item.id || id).trim());
        if (!safeId) return;

        entries.push({
          loc: `${siteOrigin}/media/${safeId}`,
          lastmod: formatLastMod(item.updatedAt || item.createdAt),
          changefreq: "weekly",
          priority: item.type === "produit_publicitaire" ? "0.8" : "0.7"
        });
      });
    }

    const urlsXml = entries
      .map(
        (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${escapeXml(entry.lastmod)}</lastmod>
    <changefreq>${escapeXml(entry.changefreq)}</changefreq>
    <priority>${escapeXml(entry.priority)}</priority>
  </url>`
      )
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>`;

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    return res.status(200).send(xml);
  } catch (error) {
    const fallbackXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(`${DEFAULT_BASE_URL}/catalogue-medias.html`)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
</urlset>`;

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    return res.status(200).send(fallbackXml);
  }
}


