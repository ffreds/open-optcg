# Card text and art

Card images and the printed text itself belong to Bandai, so they are never
committed to this repository or published in its npm packages. They are a
**build input**: a build carries them inlined, serves the images beside the page,
or ships without them.

The hosted page at <https://daavoo.github.io/open-optcg/> is built with both.
Any other build gets them from the same fetch, on the machine that builds it.

## The hosted page

`.github/workflows/pages.yml` fetches every card's art and printed text from
Bandai's card list on each deploy, caches the download between runs so a new set
only fetches its own cards, and builds the page with `--external-art` and
`--with-text`. `--external-art` serves the WebP images as static files under
`/art/` and inlines only the card-number → URL map, so a visitor downloads the
cards their screen actually shows and the browser caches each one. The printed
text pack is inlined. Nothing of Bandai's is committed.

If Bandai cannot be reached and no cached pack is available, the workflow
builds the page without the cards: it draws the card faces and carries no
printed text, rather than blocking the deploy.

## From a checkout

`pnpm assets:download` writes the pack into `open-optcg-assets/`
(`--output=<dir>` for another folder), and a rerun fetches only what is
missing. The tests that quote printed text, the hosted page's CI build and the
System-1 research read that folder. Point a build at it:

```sh
pnpm web:build --with-art=open-optcg-assets/art --with-text=open-optcg-assets/printed-text.json
```

`--set=<code>` fetches one set, and `--text-only` skips the images.

A build made without `--with-art` and `--with-text` draws the card faces and
carries no printed text. It is a development artifact, not a page to play.

## The pack layout

`--with-art` reads a folder of images and `--with-text` reads a
`printed-text.json`; the two together are the pack:

```
open-optcg-assets/
  printed-text.json
  art/
    OP17-042.webp
    ST31-001.png
    card-back.png       # optional: replaces a surface, see art-anchors.md
    ...
```

Files are matched by name; folder nesting does not matter. Card images are
named by card number. Images named after a surface in
[art anchors](art-anchors.md), such as `mat-self.jpg` or `card-back.png`,
replace that surface. Anything else is ignored. Recognised image formats:
AVIF, GIF, JPEG, PNG, SVG, WebP.

`printed-text.json`:

```json
{
  "version": 1,
  "source": "where the text was read from, for the reader",
  "cards": {
    "OP17-042": {
      "name": "...",
      "effect": "[On Play] ...",
      "trigger": "[Trigger] ..."
    }
  }
}
```

`effect` and `trigger` are the two printed fields as Bandai's list prints them,
with `"-"` or `""` where a card prints nothing. `name` is informational. Cards
the engine does not know are ignored.

## For contributors

The same file is the repository's printed-text cache,
`packages/cards/printed-text.json`, which is gitignored. `pnpm reference:fetch`
then `pnpm reference:audit` write it from the fetched card list pages, in the
same pass that derives each card's committed `rules` block and stamps its text
hash. Tests that quote printed text load the cache and skip when a checkout has
none. The weekly `Reference text check` workflow fetches the pages, re-runs the
audit, fails if the committed rules no longer match, and runs the suite with the
text on disk.

What may and may not be committed to the repository or published in npm
packages:

- **Fine:** card numbers, stats, colours, types, attributes, names, the derived
  `rules` block, the text hash, the mechanics code, the tests, and a short
  quotation of a clause in a code comment explaining an implementation.
- **Never committed:** printed text as data, any card image, or any artefact
  that contains either. The default `pnpm web:build` (`dist/open-optcg.html`)
  ships without them. The GitHub Pages deploy fetches the cards in CI and
  serves the WebP images as static files beside the page (`--external-art`)
  with the text inlined (`--with-text`).

`--with-art` and `--with-text` can also build a self-contained personal copy
that needs no files beside it:

```sh
pnpm web:build --with-art --with-text
pnpm web:build --with-art --external-art --with-text
pnpm web:build --with-text=../somewhere/printed-text.json
pnpm web:build --with-art=../somewhere/art
```

Add `--external-art` to copy the images into `dist/art/` and load them on
demand rather than base64-inlining them into the HTML, or
`--external-art=<base-url>` (e.g. `../art`) to reference an existing directory
or CDN without copying.

Both flags search the same two places, because the two download commands write
to two different ones and either is a reasonable thing to have on hand.

Bare, `--with-text` reads whichever pack it finds first:
`packages/cards/printed-text.json`, the gitignored cache the audit writes, or
`open-optcg-assets/printed-text.json`, what `pnpm assets:download` writes by
default. With a path it reads any pack file, or a folder holding one.

Bare, `--with-art` takes the **union** of `local-art/`, what
`pnpm art:download` fills, and `open-optcg-assets/art/`, what
`pnpm assets:download` fills -- `local-art/` winning where both hold a card.
The union rather than the first hit, because the two folders age separately: a
deck imported since your last `art:download --all` has its faces in the newer
one only, and taking just one folder silently draws that deck's Leader as a
blank. With a path it reads one folder, its images and per-set subfolders, and
nothing else.

Either flag failing to find anything fails the build and names the commands
that write one, rather than quietly producing an artefact with the thing you
asked for missing.

The build itself never fetches from the network; it only reads what is already
on disk.

Every card record is generated. A card a community deck plays outside the
imported sets is read from Bandai's page in the audit's community pass. The one
exception is the sealed promo Leader, which Bandai lists nowhere and which keeps
a hand-written record.
