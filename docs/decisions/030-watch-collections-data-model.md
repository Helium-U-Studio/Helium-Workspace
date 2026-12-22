# 030: Watch collections keep the flat site list and add groups beside it

## Context
2.9 groups Watch sites into collections (Movies, Music, Study…) shown as a two-row strip. 2.8 stores `settings.prefs.watch` as `{ sites: [{ id, name, url, added }], cap }`, and 2.8's reader rebuilds that object from `sites` and `cap` alone. The data file is schema 8, and a new schema number would make 2.8 open the file read-only.

## Decision
- Keep `sites` as the one flat list of every site, written in collection order, so 2.8 still finds every site.
- Add `groups: [{ id, name, siteIds, safeToShow }]`: a collection owns its sites only by id, and the site objects stay in `sites`. A site belongs to exactly one collection; a hand-edited file where it is in two keeps the first.
- Add `last: { group, site }` (what Watch opens on) and an optional `private` on a site (Stream privacy, decision 031).
- A file without `groups` gets one collection, "Sites", holding every site in order. No schema bump: every field is optional, and a missing one has a defined meaning.
- Limits: 12 collections and 48 sites. The open-tab cap stays separate (6 by default).

## Alternatives considered
- Nesting site objects inside each group: tidier, but 2.8 would see no sites at all, and a site could not move between collections without copying it.
- A collection field on each site: simple, but the order of collections and of sites within them would need separate fields anyway, and an empty collection could not exist.

## Consequences
- Going back to 2.8 keeps the sites (the first 24) and loses the collections, `last` and `private` the next time 2.8 saves. CHANGELOG and DATA.md say so.
- One reader (`cleanWatch`) repairs every shape: unknown ids, duplicates, a missing collection, or no collections at all. It is tested on a 2.8.0-alpha.5 file.
