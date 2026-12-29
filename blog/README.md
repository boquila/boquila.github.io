# Writing a post

From the repository root, run `bun blog.js new forest-notes`. The folder name
becomes the URL, so use lowercase letters, digits and hyphens. Edit
`blog/forest-notes/en.md` and put pictures beside it or in a subfolder.

```markdown
---
draft: true
date: 2026-04-14
title: "Listening to the forest"
description: "What we heard during the first hour after sunrise."
cover: canopy.jpg
---

## At dawn

We set up the **recorder** before sunrise.

![A recorder strapped to a tree](photos/recorder.jpg)

[Read the field notes](notes.pdf)
```

The title and description are plain text. The site displays them above the
article, so start sections with `##`. Omit `cover` for a text-only header.
Preview the draft in a Markdown editor. Lists, quotes, tables, fenced code
blocks and links work. Raw HTML is escaped.

Use relative paths for local images and attachments. Use a URL starting with
`/` for another page on the site or `https://` for an external link. Local
files can be JPEG, PNG, GIF, WebP, AVIF, SVG, PDF, MP4, WebM, WAV, MP3 or OGG.
Only referenced files from published articles go into the site. Drafts are
still visible to anyone who can read the repository.

## Translation and publication

Leave `draft: true` while writing. You can hand the English file to an agent
with this instruction.

> Translate this post into zh, de, fr, vi, pt, es, ja and ar. Save each as
> `<language>.md` next to `en.md`. Include only `title` and `description`
> between the YAML delimiters. Translate the body, captions, link labels and
> image alt text. Keep paths, code, identifiers and Markdown formatting intact.
> Leave the English draft flag in place for review.

For example, `es.md` would start like this.

```markdown
---
title: "Escuchar el bosque"
description: "Lo que oímos en la primera hora después del amanecer."
---

## Al amanecer

Instalamos la **grabadora** antes de que saliera el sol.

![Una grabadora sujeta a un árbol](photos/recorder.jpg)

[Leer las notas de campo](notes.pdf)
```

After review, check the date, set `draft: false` in English and run
`bun build.js`. The date controls ordering. Future dates do not delay
publication. The build checks every language and local attachment before
replacing `dist/`. Check the generated article and a translation.

The generator discovers posts automatically and builds the article pages,
blog listings and JSON feeds. The older BoquilaHUB article still uses
`posts.json`, `body.html` and `body.json`. New articles only need Markdown.
