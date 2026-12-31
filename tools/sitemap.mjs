// Rebuilds public/sitemap.xml from git history.
// Run from the repo root after a page's content changes:  node tools/sitemap.mjs
// lastmod = the date of the last commit that touched that page's HTML.
// Unlisted or noindex pages stay out until they are linked.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PAGES = [
  ["/", "public/index.html"],
  ["/world-carnivore-month/", "public/world-carnivore-month/index.html"],
  ["/about/", "public/about/index.html"],
  ["/resources/", "public/resources/index.html"],
  ["/field-guide/", "public/field-guide/index.html"],
  ["/meat-calendar/", "public/meat-calendar/index.html"],
  ["/privacy/", "public/privacy/index.html"],
  ["/terms/", "public/terms/index.html"],
  ["/shop/", "public/shop/index.html"],
  ["/giveaway/", "public/giveaway/index.html"],
  ["/giveaway/rules/", "public/giveaway/rules/index.html"],
];

const date = (file) =>
  execFileSync("git", ["log", "-1", "--format=%cs", "--", file], { encoding: "utf8" }).trim() ||
  new Date().toISOString().slice(0, 10);

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${PAGES.map(([path, file]) => `  <url><loc>https://livecarnivore.org${path}</loc><lastmod>${date(file)}</lastmod></url>`).join("\n")}
</urlset>
`;
writeFileSync("public/sitemap.xml", xml);
console.log(xml);
