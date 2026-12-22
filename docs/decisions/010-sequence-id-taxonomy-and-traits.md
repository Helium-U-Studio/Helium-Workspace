# 010: Sequence ID gets taxonomy per run from E-utilities, and traits from a built-in table

Date: 17 Dec 2026. Status: accepted (defaults chosen while the owner was away; to confirm).

## Context
The Sequence ID tool needs the lineage of each BLAST hit (for the common-ancestry check) and
typical traits of each genus (for the typing checklist). The owner's write-up named NCBI's
taxonomy files (about 57 MB) and BacDive.

## Decision
- Lineages: one NCBI E-utilities `efetch db=taxonomy` request per run for the hits' taxon ids
  (up to 100), kept with the run so a saved run works offline. No 57 MB download.
- Traits: a built-in table of common bacterial genera with typical Gram stain, shape,
  arrangement, oxygen use, motility, catalase, oxidase, spores, acid-fastness, lactose use,
  pigment and intrinsic resistance. "Variable" where species differ.
- "Common ancestry" means the lowest common ancestor of the near-top hits (bit score within 2 %
  of the best), not a phylogenetic placement.
- Ticked traits re-rank candidates; they never remove a candidate.

## Alternatives considered
- Download NCBI's taxonomy dump once: works fully offline but costs 57 MB and a parser for two
  large files; worth it later if runs need to work with no internet at all.
- BacDive for traits: much richer, but its API needs an account and per-strain data would need
  aggregating to genus level. Could be an optional source later.
- Phylogenetic placement: needs a reference tree and alignment; out of scope for now.

## Consequences
A run needs internet twice (BLAST and taxonomy) and nothing after. The trait table can be wrong
for unusual species; results say "typical traits; exceptions exist". A microbiologist
should check the table.
