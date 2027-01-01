// Static site generator - run with: bun build.js
// Builds the whole site into dist/ from site/ (templates + text in .json), blog/ and assets.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync, existsSync } from "fs";
import { join, dirname, extname, basename } from "path";
import sharp from "sharp";
import { articleHTML, coverPath, markdownPosts } from "./blog.js";

// Display order used in the language selector.
const LANGS = ["en", "zh", "de", "fr", "vi", "pt", "es", "ja", "ar"];
// Right-to-left languages get dir="rtl" on <html>; everything else stays LTR.
const RTL = new Set(["ar"]);
const PAGES = ["index", "hub", "verse", "lab", "montgomery", "waylon", "pylon", "steelix", "donate", "blog", "merch"];
const SITE = "https://boquila.org";

const read = (p) => readFileSync(p, "utf8");
const json = (p) => JSON.parse(read(p));

// Strict {{key}} replacement: a missing key is a build error, so pages never ship half-filled.
function render(tpl, vars) {
  return tpl.replace(/\{\{([^{}]+)\}\}/g, (_, key) => {
    if (!(key in vars)) throw new Error(`Missing key "${key}"`);
    return vars[key];
  });
}

// Text for a language falls back to English key by key.
function dict(shared, pageStrings, lang) {
  const d = { ...shared.en, ...pageStrings.en };
  if (lang !== "en") Object.assign(d, shared[lang] || {}, pageStrings[lang] || {});
  return d;
}

function validateLocalizedDict(file, strings, errors) {
  const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
  if (!isObject(strings.en)) {
    errors.push(`${file} [en] is missing or is not an object`);
    return;
  }

  const englishKeys = Object.keys(strings.en);
  for (const lang of LANGS) {
    const locale = strings[lang];
    if (!isObject(locale)) {
      errors.push(`${file} [${lang}] is missing or is not an object`);
      continue;
    }

    const localeKeys = Object.keys(locale);
    const missing = englishKeys.filter((key) => !Object.hasOwn(locale, key));
    const unexpected = localeKeys.filter((key) => !Object.hasOwn(strings.en, key));
    if (missing.length) errors.push(`${file} [${lang}] missing keys: ${missing.join(", ")}`);
    if (unexpected.length) errors.push(`${file} [${lang}] keys not present in en: ${unexpected.join(", ")}`);

    for (const key of englishKeys) {
      if (!Object.hasOwn(locale, key)) continue;
      if (typeof locale[key] !== "string" || !locale[key].trim()) {
        errors.push(`${file} [${lang}] ${key} must be a non-empty string`);
      }
    }
  }
}

function validatePostMetadata(posts, errors) {
  const required = ["title", "htmlTitle", "description"];
  for (const post of posts) {
    for (const lang of LANGS) {
      const locale = post.i18n[lang];
      if (!locale || typeof locale !== "object" || Array.isArray(locale)) {
        errors.push(`blog/posts.json [${post.slug}/${lang}] is missing or is not an object`);
        continue;
      }
      const missing = required.filter((key) => typeof locale[key] !== "string" || !locale[key].trim());
      if (missing.length) errors.push(`blog/posts.json [${post.slug}/${lang}] missing keys: ${missing.join(", ")}`);
    }
  }
}

// Path variables for a page rendered at a given depth below the site root.
function pathVars(page, lang, depth) {
  const r = "../".repeat(depth);
  const vars = {
    lang,
    dir: RTL.has(lang) ? "rtl" : "ltr",
    r,
    logoHref: depth >= 2 ? r : "./",
  };
  for (const p of PAGES) vars[`navHref.${p}`] = lang === "en" ? r + p : p;
  const options = LANGS.map((L) => {
    const name = page === "index" ? "" : page;
    let target;
    if (L === lang) target = page === "index" ? "./" : page;
    else if (L === "en") target = r + name;
    else target = r + `${L}/${name}`;
    const selected = L === lang ? " selected" : "";
    return `                            <option value="${target}"${selected}>${L.toUpperCase()}</option>`;
  });
  vars.langSelect = `<select id="lang-select" class="lang-select" onchange="if(this.value) location.href = this.value;">\n${options.join("\n")}\n                        </select>`;
  if (page === "index") vars.ogUrl = lang === "en" ? `${SITE}/` : `${SITE}/${lang}/`;
  if (page === "blog") vars.ogUrl = lang === "en" ? `${SITE}/blog` : `${SITE}/${lang}/blog`;
  return vars;
}

// Single source of truth for post URLs: en at /blog/<slug>/, others at /<lang>/blog/<slug>/.
// Post pages are written to dist + this path, and blog cards link to it, so they can't diverge.
function postPath(lang, slug) {
  return `/${lang === "en" ? "" : lang + "/"}blog/${slug}/`;
}

// Path variables for localized blog posts
function postPathVars(slug, lang) {
  const isEn = lang === "en";
  const up = isEn ? "../../" : "../../../"; // to the site root
  const vars = {
    lang,
    dir: RTL.has(lang) ? "rtl" : "ltr",
    r: up,
    logoHref: "../..",
  };
  for (const p of PAGES) vars[`navHref.${p}`] = "../.." + "/" + p;
  const options = LANGS.map((L) => {
    const target = L === lang ? "./" : postPath(L, slug);
    const selected = L === lang ? " selected" : "";
    return `                            <option value="${target}"${selected}>${L.toUpperCase()}</option>`;
  });
  vars.langSelect = `<select id="lang-select" class="lang-select" onchange="if(this.value) location.href = this.value;">\n${options.join("\n")}\n                        </select>`;
  return vars;
}

const shared = json("site/shared.json");
const pageStringsByPage = new Map(PAGES.map((page) => [page, json(`site/pages/${page}.json`)]));
// Normalize legacy metadata so both formats use the same renderer and feed.
const legacy = json("blog/posts.json").map(({ slug, date, thumbnail, i18n, ...en }) => ({
  slug, date, cover: thumbnail?.replace(`blog/${slug}/`, ""), i18n: { ...i18n, en },
}));
const bodyStringsByPost = new Map(legacy.map((post) => [post.slug, json(`blog/${post.slug}/body.json`)]));
const posts = [...legacy, ...markdownPosts(LANGS, legacy)].sort((a, b) => b.date.localeCompare(a.date));

// Fail before touching dist: English fallback is resilience, not a substitute for localization.
const localizationErrors = [];
validateLocalizedDict("site/shared.json", shared, localizationErrors);
for (const [page, strings] of pageStringsByPage) {
  validateLocalizedDict(`site/pages/${page}.json`, strings, localizationErrors);
}
for (const [slug, strings] of bodyStringsByPost) {
  validateLocalizedDict(`blog/${slug}/body.json`, strings, localizationErrors);
}
validatePostMetadata(posts, localizationErrors);
if (localizationErrors.length) {
  throw new Error(`Localization validation failed:\n- ${localizationErrors.join("\n- ")}`);
}

const headerTpl = read("site/header.html");
const footerTpl = read("site/footer.html");
const postTpl = read("site/pages/post.html");
const cardTpl = read("site/blog-card.html");

// Resolve local media and render articles before replacing the previous build.
for (const post of posts) {
  const dir = `blog/${post.slug}`;
  const strings = bodyStringsByPost.get(post.slug);
  const template = strings && read(`${dir}/body.html`);
  post.assets = new Set();
  post.thumbnail = coverPath(post);
  const cover = post.thumbnail ? `/${Bun.escapeHTML(post.thumbnail)}` : "";
  post.pages = {};
  for (const lang of LANGS) {
    const locale = post.i18n[lang];
    const body = strings ? render(template, dict(shared, strings, lang)) : locale.body;
    const date = new Intl.DateTimeFormat(lang, { dateStyle: "long" }).format(new Date(post.date + "T00:00:00"));
    post.pages[lang] = {
      "post.href": postPath(lang, post.slug),
      "post.title": Bun.escapeHTML(locale.title),
      "post.htmlTitle": locale.htmlTitle,
      "post.description": Bun.escapeHTML(locale.description),
      "post.date": post.date,
      "post.dateFormatted": date,
      "post.cardImage": cover ? `<img class="blog-card-img" src="${cover}" alt="" loading="lazy" decoding="async">` : "",
      "post.cover": cover ? `<img class="blog-article-cover" src="${cover}" alt="${Bun.escapeHTML(locale.title)}">` : "",
      "post.ogImage": SITE + (cover || "/assets/logos/boquila-logo-green.svg"),
      "post.ogUrl": SITE + postPath(lang, post.slug),
      "post.body": articleHTML(body, post),
    };
  }
}

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

for (const page of PAGES) {
  const tpl = read(`site/pages/${page}.html`);
  const pageStrings = pageStringsByPage.get(page);
  for (const lang of LANGS) {
    const depth = lang === "en" ? 0 : 1;
    const vars = { ...dict(shared, pageStrings, lang), ...pathVars(page, lang, depth) };
    if (page === "blog") vars.cards = posts.map(post => render(cardTpl, post.pages[lang])).join("\n");
    vars.header = render(headerTpl, vars);
    vars.footer = render(footerTpl, vars);
    const out = render(tpl, vars);
    const file = depth === 0 ? `dist/${page}.html` : `dist/${lang}/${page}.html`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, out);
  }
}

// Retain the localized JSON feeds alongside the static blog index.
mkdirSync("dist/blog", { recursive: true });
for (const lang of LANGS) {
  const cards = posts.map((p) => {
    const locale = p.i18n[lang];
    return {
      slug: p.slug,
      href: postPath(lang, p.slug),
      title: locale.title,
      description: locale.description,
      date: p.date,
      thumbnail: p.thumbnail,
    };
  });
  const name = lang === "en" ? "posts.json" : `posts.${lang}.json`;
  writeFileSync(`dist/blog/${name}`, JSON.stringify(cards, null, 2) + "\n");
}

for (const post of posts) {
  for (const asset of post.assets) {
    const file = join("blog", post.slug, asset);
    mkdirSync(join("dist", dirname(file)), { recursive: true });
    copyFileSync(file, join("dist", file));
  }
  for (const lang of LANGS) {
    const vars = {
      ...dict(shared, pageStringsByPage.get("blog"), lang),
      ...postPathVars(post.slug, lang),
      ...post.pages[lang],
    };
    vars.header = render(headerTpl, vars);
    vars.footer = render(footerTpl, vars);
    const file = `dist${postPath(lang, post.slug)}index.html`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(postTpl, vars));
  }
}

// Minified CSS and JS (sources stay untouched).
const minifyCss = (css) => css
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/url\([^)]*\)/gi, (m) => m.replace(/\s+/g, ""))
  .replace(/\s+/g, " ")
  .replace(/\s*\{\s*/g, "{")
  .replace(/\s*\}\s*/g, "}")
  .replace(/\s*;\s*/g, ";")
  .replace(/\s*:\s*/g, ":")
  .replace(/\s*,\s*/g, ",")
  .replace(/;\}/g, "}")
  .trim();
const minifyJs = (js) => js
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\/\/.*$/gm, "")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line.length > 0)
  .join("\n");

writeFileSync("dist/styles.css", minifyCss(read("styles.css")));
writeFileSync("dist/main.js", minifyJs(read("main.js")));
writeFileSync("dist/nav.js", minifyJs(read("nav.js")));

// Static files copied as-is (api/ is served untouched).
copyFileSync("CNAME", "dist/CNAME");
const copyDir = (src, dest) => {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    const s = join(src, entry);
    const d = join(dest, entry);
    if (statSync(s).isDirectory()) copyDir(s, d);
    else copyFileSync(s, d);
  }
};
copyDir("api", "dist/api");
// Raster images dropped into assets/ are auto-converted to WebP at build time;
// templates must reference the .webp name. Sources stay untouched.
const MAX_IMAGE_WIDTH = 1024;
const WEBP_INPUT = new Set([".png", ".jpg", ".jpeg"]);
const copyAssets = async (src, dest) => {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    const s = join(src, entry);
    if (statSync(s).isDirectory()) {
      await copyAssets(s, join(dest, entry));
      continue;
    }
    const ext = extname(entry).toLowerCase();
    if (WEBP_INPUT.has(ext) && !entry.startsWith("favicon")) {
      // favicons stay raster (Safari has no webp favicon support) and a hand-tuned
      // .webp sitting next to the source is treated as the authoritative version.
      if (existsSync(join(src, basename(entry, ext) + ".webp"))) continue;
      await sharp(s)
        .resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
        .webp({ quality: 90, alphaQuality: 100 })
        .toFile(join(dest, basename(entry, ext) + ".webp"));
      continue;
    }
    copyFileSync(s, join(dest, entry));
  }
};
await copyAssets("assets", "dist/assets");

console.log(`Built ${PAGES.length * LANGS.length} pages + ${posts.length * LANGS.length} blog post(s) into dist/`);
