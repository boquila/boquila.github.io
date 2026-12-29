import { afterAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Exercise the real CLI and build in an isolated site, including the legacy post.
const root = mkdtempSync(join(tmpdir(), "boquila-blog-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const file = name => join(root, name);
const read = name => readFileSync(file(name), "utf8");
const write = (name, value) => writeFileSync(file(name), value);
const run = (script, ...args) => Bun.spawnSync([process.execPath, join(import.meta.dir, script), ...args], { cwd: root });
const build = () => {
  const result = run("build.js");
  if (result.exitCode) throw new Error(result.stderr.toString());
};

test("drafts stay private, incomplete posts preserve dist, and translated posts share media", () => {
  for (const path of ["site", "blog/posts.json", "blog/boquilahub-tui", "CNAME", "styles.css", "main.js", "nav.js"]) {
    cpSync(join(import.meta.dir, path), file(path), { recursive: true });
  }
  for (const path of ["assets", "api"]) mkdirSync(file(path));
  const post = "blog/field-notes";
  expect(run("blog.js", "new", "field-notes").exitCode).toBe(0);
  expect(read(`${post}/en.md`)).toContain("draft: true");
  write(`${post}/spare.jpg`, "unused");
  build();
  expect(existsSync(file(`dist/${post}`))).toBe(false);
  expect(read("dist/blog.html")).not.toContain("field-notes");
  expect(read("dist/es/blog/boquilahub-tui/index.html")).toContain('src="/blog/boquilahub-tui/first.jpg"');

  const article = lang => `---
title: '${lang} & "birds"'
description: '1 < 2'
${lang === "en" ? "date: 2099-01-01\ncover: cover.jpg\n" : ""}---
## ${lang}

![${lang}](<photos/red bird.png>)

| A | B |
|---|---|
| 1 | 2 |

[Boquila](https://boquila.org/) **bold** \`{{demo}}\`

<script>test</script>`;
  write(`${post}/en.md`, article("en").replaceAll("\n", "\r\n"));
  write(`${post}/cover.jpg`, "cover");
  expect(run("blog.js", "new", "field-notes").exitCode).not.toBe(0);
  expect(() => build()).toThrow("missing translations");
  const langs = Object.keys(JSON.parse(read("site/shared.json")));
  for (const lang of langs.filter(l => l !== "en")) write(`${post}/${lang}.md`, article(lang));
  write(`${post}/es.md`, article("es").replace("1 < 2", " "));
  expect(() => build()).toThrow("missing description");
  write(`${post}/es.md`, article("es"));
  expect(() => build()).toThrow("missing attachment");
  expect(read("dist/blog.html")).toContain("boquilahub-tui");
  mkdirSync(file(`${post}/photos`));
  write(`${post}/photos/red bird.png`, "image");
  build();

  for (const lang of langs) {
    const prefix = lang === "en" ? "" : `${lang}/`;
    const html = read(`dist/${prefix}${post}/index.html`);
    expect(html).toContain(`<h2>${lang}</h2>`);
    expect(html).toContain('<table>');
    expect(html).toContain('<strong>bold</strong> <code>{{demo}}</code>');
    expect(html).not.toContain("<script>test</script>");
    expect(html).toContain(`src="/${post}/photos/red%20bird.png" alt="${lang}"`);
    expect(html).toContain(`content="https://boquila.org/${post}/cover.jpg"`);
    expect(read(`dist/${prefix}blog.html`)).toContain(`<h3>${lang} &amp; &quot;birds&quot;</h3>`);
    const feed = read(`dist/blog/posts${lang === "en" ? "" : "." + lang}.json`);
    expect(JSON.parse(feed)[0].href).toBe(`/${prefix}${post}/`);
  }
  expect(read(`dist/${post}/photos/red bird.png`)).toBe("image");
  for (const name of ["en.md", "es.md", "spare.jpg"]) expect(existsSync(file(`dist/${post}/${name}`))).toBe(false);
}, 30000);
