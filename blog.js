import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function checkSlug(slug) {
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Use a lowercase post slug such as field-notes.");
  }
}

// Keep an unfinished article and its assets out of the public build.
if (import.meta.main) {
  const [, , command, slug] = Bun.argv;
  if (command !== "new") throw new Error("Usage: bun blog.js new <slug>");
  checkSlug(slug);
  const dir = join("blog", slug);
  mkdirSync(dir);
  const date = new Date().toISOString().slice(0, 10);
  writeFileSync(join(dir, "en.md"), `---
draft: true
date: ${date}
title: ""
description: ""
# cover: cover.jpg
---

`);
  console.log(`Created ${dir}/en.md. See blog/README.md for publishing instructions.`);
}

function readArticle(file) {
  const source = readFileSync(file, "utf8").replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  const match = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(source);
  if (!match) throw new Error(`${file}: expected YAML front matter between --- lines`);
  let meta;
  try {
    meta = Bun.YAML.parse(match[1]);
  } catch (error) {
    throw new Error(`${file}: ${error.message}`);
  }
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    throw new Error(`${file}: expected a YAML mapping`);
  }
  return { meta, body: source.slice(match[0].length).trim(), file };
}

// A single copy of each attachment serves every language, including legacy posts.
function attachment(dir, name, assets) {
  name = name.replace(/^\.\//, "");
  if (name.split("/").some(part => !part || part.startsWith(".")) || /[\\:]/.test(name)
      || !/\.(avif|gif|jpe?g|png|svg|webp|pdf|mp4|webm|wav|mp3|ogg)$/i.test(name)) {
    throw new Error(`${dir}: invalid attachment "${name}"`);
  }
  const file = join(dir, name);
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`${dir}: missing attachment "${name}"`);
  }
  assets.add(name);
  return name.split("/").map(encodeURIComponent).join("/");
}

export function coverPath({ slug, cover, assets }) {
  if (cover === undefined) return "";
  const dir = `blog/${slug}`;
  if (typeof cover !== "string" || !/\.(avif|gif|jpe?g|png|svg|webp)$/i.test(cover)) {
    throw new Error(`${dir}: cover must be a local image`);
  }
  return `${dir}/${attachment(dir, cover, assets)}`;
}

export function articleHTML(html, { slug, assets }) {
  const dir = `blog/${slug}`;
  const rewrite = attr => ({
    element(el) {
      const url = el.getAttribute(attr);
      if (!url || /^(?:https?:\/\/|\/|#|mailto:|tel:)/i.test(url)) return;
      const [path] = url.split(/[?#]/);
      const name = attachment(dir, decodeURIComponent(path.replaceAll("&amp;", "&")), assets);
      el.setAttribute(attr, `/${dir}/${name}${url.slice(path.length)}`);
    },
  });
  return new HTMLRewriter().on("img", rewrite("src")).on("a", rewrite("href")).transform(html);
}

function renderMarkdown({ meta, body, file }, lang) {
  const allowed = lang === "en" ? ["title", "description", "date", "draft", "cover"] : ["title", "description"];
  for (const key of Object.keys(meta)) {
    if (!allowed.includes(key)) throw new Error(`${file}: unexpected field "${key}"`);
  }
  for (const key of ["title", "description"]) {
    if (typeof meta[key] !== "string" || !meta[key].trim()) throw new Error(`${file}: missing ${key}`);
  }
  const html = Bun.markdown.html(body, {
    tables: true, strikethrough: true, tasklists: true, noHtmlBlocks: true, noHtmlSpans: true,
  });
  if (!html.trim()) throw new Error(`${file}: missing article body`);
  return { title: meta.title, htmlTitle: Bun.escapeHTML(meta.title), description: meta.description, body: html };
}

export function markdownPosts(langs, legacy) {
  const posts = [];
  for (const entry of readdirSync("blog", { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const slug = entry.name;
    const dir = join("blog", slug);
    const file = join(dir, "en.md");
    if (legacy.some(p => p.slug === slug)) {
      if (existsSync(file)) throw new Error(`${file}: duplicate slug in posts.json`);
      continue;
    }
    checkSlug(slug);
    const english = readArticle(file);
    const { date, draft = false, cover } = english.meta;
    if (typeof draft !== "boolean") throw new Error(`${file}: draft must be true or false`);
    if (draft) continue;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error(`${file}: expected a valid YYYY-MM-DD date`);
    }
    const missing = langs.filter(lang => !existsSync(join(dir, lang + ".md")));
    if (missing.length) throw new Error(`${dir}: missing translations: ${missing.join(", ")}`);
    const i18n = {};
    for (const lang of langs) {
      const article = lang === "en" ? english : readArticle(join(dir, lang + ".md"));
      i18n[lang] = renderMarkdown(article, lang);
    }
    posts.push({ slug, date, cover, i18n });
  }
  return posts;
}
