# Sequence ID and typing (design, 17 Dec 2026)

Library › Sequence ID. Identify a bacterium from a DNA or RNA sequence (NCBI BLAST), from
ticked observations (Gram stain, shape, colonies, tests), or both. A research and teaching aid,
not a clinical diagnostic; the screen says so.

## Requirements

User stories and acceptance criteria (Given / When / Then):

| # | Tier | Story | Acceptance |
|---|---|---|---|
| 1 | Must | Pick DNA or RNA, attach or paste a FASTA file, run a search | Given a FASTA with one or more sequences, when I attach it, then I see each sequence's name and length and can pick one; RNA has U turned into T before searching; a file with no valid sequence says why |
| 2 | Must | Common-ancestry check **on**: one best answer by common ancestry | Given a finished search, then the result names the deepest rank shared by all near-top hits (bit score within 2 % of the best), e.g. "genus Staphylococcus", and lists the species the hits could not separate |
| 3 | Must | Common-ancestry check **off**: the normal BLAST list | Then I see every hit with % identity, query cover, e-value and bit score, sortable, and can export it as CSV |
| 4 | Must | Typing checklist: tick methods and give their evidence | Methods: Genotyping (the sequence), Phenotyping, Morphotyping, Serotyping, Biotyping, Resistotyping. Unticked methods are ignored. Each ticked method shows tick-options, not free text (except antigen names) |
| 5 | Must | Combined result | Then a ranked "possibly" list: confidence label, the score from each method, which ticks matched, did not match or had no data. A conflict (Gram-positive ticked, best sequence match Gram-negative) is flagged, not hidden |
| 6 | Must | Traits only (no sequence) | Then candidates come from the built-in trait table and are ranked by the ticks alone |
| 7 | Must | Needs internet, clearly | Before the first search the app says the sequence is sent to NCBI. Offline, the search says so and nothing else breaks; saved runs open offline |
| 8 | Should | Runs are kept | Each run (inputs, status, results) is saved and can be reopened, renamed and deleted. A search that was waiting when the app closed carries on next time while NCBI keeps it (about a day) |
| 9 | Should | Polite to NCBI | At most one request to BLAST every 10 s and at most one status check per search per minute (NCBI's rules) |
| 10 | Could | Serotyping and biotyping scored | Lancefield group is scored for streptococci; biovars are recorded but not scored (no data source chosen yet) |

Non-functional: one sequence of up to 10,000 bases per run; at most 20 sequences listed from a
file; at most 100 hits kept; at most 50 saved runs. Typing in the checklist and scoring are
instant (< 50 ms); the BLAST search itself takes from under a minute to several minutes at NCBI.

Edge cases: empty or malformed FASTA, letters outside the DNA alphabet, RNA marked as DNA (U in
the sequence: offered to convert), sequence too long, no hits, NCBI busy (status UNKNOWN or
FAILED), going offline mid-search, the search expiring at NCBI, taxonomy not found for a hit,
genera with no trait data, methods that disagree.

## Design

```mermaid
flowchart LR
  UI[39-seqid.js: Library tab] -->|pure| S[seqid.js: FASTA, LCA, scoring]
  UI -->|pure data| T[traits.js: genus trait table]
  UI -->|invoke| R[seqid.rs]
  R -->|https, 10 s apart| B[(NCBI BLAST URL API)]
  R -->|https| E[(NCBI E-utilities taxonomy)]
  UI -->|save| D[(data file: seqRuns)]
```

```mermaid
sequenceDiagram
  participant U as Page
  participant R as seqid.rs
  participant N as NCBI
  U->>R: seq_blast_put(seq, database)
  R->>N: CMD=Put PROGRAM=blastn MEGABLAST=on QUERY DATABASE HITLIST_SIZE=100
  N-->>R: RID, RTOE
  R-->>U: { rid, rtoe }  (saved in the run)
  Note over U: wait RTOE seconds, then once a minute
  U->>R: seq_blast_status(rid)
  R->>N: CMD=Get FORMAT_OBJECT=SearchInfo RID
  N-->>R: Status=WAITING | READY | FAILED | UNKNOWN
  U->>R: seq_blast_result(rid)
  R->>N: CMD=Get FORMAT_TYPE=JSON2_S RID
  R-->>U: { queryLen, hits: [{ accession, title, taxid, sciname, identity, cover, evalue, bits }] }
  U->>R: seq_taxonomy(taxids)
  R->>N: efetch db=taxonomy id=… (up to 100)
  R-->>U: { taxid: [{ rank, name, taxid }…] }
  Note over U: LCA and scoring in seqid.js; the run is saved with its results
```

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Scoring: traits only
  Draft --> Submitting: genotyping ticked
  Submitting --> Waiting: RID
  Submitting --> Failed: offline or refused
  Waiting --> Waiting: Status=WAITING (check again in 60 s)
  Waiting --> Fetching: Status=READY
  Waiting --> Failed: FAILED or UNKNOWN (expired)
  Fetching --> Scoring
  Scoring --> Done
  Failed --> Submitting: Try again
  Done --> Scoring: ticks changed (no new search)
```

Data (`seqRuns`, optional top-level key, no schema change):
`{ id, name, created, kind "dna"|"rna", fastaName, seqName, seq, database, lca (bool), methods: { geno, pheno, morpho, sero, bio, resisto }, ticks: { key: value }, apiStrip, apiNarrow, status, rid, rtoe, submitted, lastPoll, error, result: { queryLen, hits, lineages, at } }`.

Scoring (seqid.js, pure):
- Candidates are genera. With a search, each hit's genus comes from its lineage (rank "genus"), else the first word of its name. Without one, every genus in the trait table.
- Sequence score per genus: the best hit's identity × query cover (0 to 1).
- Trait score per method: +1 for each tick that matches the genus's typical value, −1 for each that contradicts it, 0 where the table has no value or says "variable"; divided by the number of ticks (−1 to 1), then mapped to 0 to 1. Counting the no-data ticks keeps a genus the table says little about from tying with one that matches everything. Resistotyping divides only by the ticks that told something (intrinsic resistance).
- Combined: weighted mean over the ticked methods; default weights sequence 0.6, phenotype 0.2, morphotype 0.12, serotype 0.05, resistotype 0.03 (acquired resistance varies from strain to strain, so it counts little). Weights are settings.
- Confidence: High when the best combined score is ≥ 0.85, at least 0.05 above the next, and no conflict; Medium ≥ 0.65; otherwise Low.
- Conflict: the sequence's best genus contradicts a ticked Gram stain, shape or oxygen value.
- Resistotyping (2.7.0-alpha.6) has three groups of ticks. **Antibiotics** and **identification discs** score only intrinsic resistance: each genus's `r` list is built by rule from EUCAST's expected resistant phenotypes and CLSI M100 appendix B (Gram-positives resistant to polymyxins and aztreonam; Gram-negatives to vancomycin and daptomycin; Enterobacterales and the non-fermenters to clindamycin, linezolid and fusidic acid; aerobes and facultative anaerobes to metronidazole; anaerobes to aminoglycosides), plus a per-genus list for the rest. A tick of R on an intrinsically resistant genus scores +1, S scores −1, and anything else is a note. **Detergents, bile and dyes** are scored against each genus's usual growth (`TOLERANCE` in traits.js) both ways, so "inhibited" counts as much as "grows". Optochin, novobiocin and the four other species-level agents are kept as notes.
- Narrowing (2.7.0-alpha.6): with `apiNarrow` and an API strip whose apiweb identification names genera, `rank` and `rankSpecies` keep only those genera. If none of them is among the candidates nothing is removed and a conflict line says so, so a misread strip cannot hide the answer; `rank` also returns the full list as `all`.
- LCA: hits with bit score ≥ 98 % of the best; the deepest rank whose name is the same in all their lineages.

Decisions (see decisions/010): taxonomy by E-utilities per run, not the 57 MB taxonomy download;
a built-in genus trait table (typical textbook values; "variable" where genera differ) instead of
BacDive, which needs an account; default database the 16S rRNA type-strain collection, with the
general nucleotide collection (`core_nt`) as the other choice.

Risks: NCBI's JSON2 reply was not fetched from here (the build machine cannot reach NCBI), so the
parser follows the documented shape and is tested against a stand-in; the 16S database name has
two spellings in circulation (`rRNA_typestrains/16S_ribosomal_RNA`, and
`rRNA_typestrains/prokaryotic_16S_ribosomal_RNA` reported working remotely), so the second is
tried if the first is refused. The trait table is genus-level and typical: exceptions exist.

## What the ranking does not know (3.0.1)

### A genus with no entry in the trait table (item 1, built)
`traits.js` holds 41 genera, a teaching-lab subset. When BLAST returns a genus that is not among
them, `methodScore` has nothing to compare the bench ticks against and returns `null` for every
method, so that genus is ranked on its sequence score alone. Before 3.0.1 nothing said so.

`rank()` now returns `missing`: the genera among the kept candidates (and the common-ancestry
genus, when the search has one) that `table.GENERA` has no entry for. `renderSeqId`'s results
section draws one line naming them, naming the typing methods whose ticks could not be used, and
saying the ranking rests on the sequence alone. With no bench method ticked the line still shows,
because it explains why only the sequence counted.

Covered by `test/seqid.test.js` ("rank: names the genera missing from the trait table", which uses
*Chryseobacterium*) and by the in-app Sequence ID check, which renames the stand-in server's
organism through `heliumDiagnostics.seqRename` and asserts the line appears and goes again.

### Groups 16S cannot separate (item 2, built)
`UNRESOLVED_16S` in `web/seqid.js` holds four groups, each with the species or genera in it and a
`by` naming what can decide. `unresolved16S(entries)` returns the groups that the species *in
contention* fall inside, where in contention means `parts.geno > 0` — the species whose best hit is
within `SEQ_SPECIES_WINDOW` (2% of identity × cover) of the best hit of all, which is already the
band a 16S sequence cannot resolve. At least two distinct members must be in that band, and only the
top 8 entries are considered, so a long tail cannot drag in an unrelated group.

`rankSpecies` returns them as `unresolved`, each with the sentence to show (`note`). The species
block draws them as warnings (`.seq-unresolved`), and the top species' confidence is capped at
Medium while a group is flagged and the API strip has given nothing — with a strip, the strip
decides and High stands.

**Review needed:** the list is short on purpose. A wrong entry is worse than a missing one, because
it tells the user to doubt a correct answer. The code carries a `REVIEW:` comment saying so.

Covered by `test/seqid.test.js` ("rankSpecies: says when 16S cannot separate the top species":
Escherichia/Shigella, the strip overriding the cap, a single member, the *B. cereus* group, an
unaffected pair of *Pseudomonas*, and both edges of the window) and by the in-app Sequence ID check.

### Quality control on the read (item 3, built)
`cleanSeq` checks the letters and the length cap and nothing else, so before 3.0.1 a 200-base read,
a read a tenth ambiguous, or one with its primers attached all passed and produced confident
results. `qcSequence(seq)` in `web/seqid.js` now returns `{ length, ambiguous, ambiguousFrac,
warnings, primers, trimmed, trimFrom, trimTo }`, computed with no UI so it unit-tests directly.

- **Length.** Under `QC_SHORT` (400) a warning; nothing between 400 and `QC_FULL` (1,200) or above.
- **Ambiguity.** Every base that is not A, C, G or T counts, not only N. Over `QC_AMBIG_MAX` (2%) a
  warning carrying the count and the percentage.
- **Primers.** `findPrimers` searches the first and last `QC_PRIMER_WINDOW` (60) bases for each of
  `PRIMERS_16S` and its reverse complement, allowing `QC_PRIMER_MISMATCH` (2) wrong positions.
  Matching is IUPAC-aware in both directions (`iupacMismatches`): the primer's own M, Y, N and the
  read's own ambiguity both count as agreement where any base satisfies both. The best match at each
  end is returned — fewest mismatches first, then nearest the end. A primer-like run in the middle of
  a read is not touched.

Nothing blocks a search and nothing is trimmed on its own. The run page draws each warning
(`.seq-qc`) and, when a primer is found, a `#seq-trim` button saying how many bases would go. Pressing
it moves the original to `run.untrimmed` and offers Undo in the toast; `#seq-untrim` puts it back.

`PRIMERS_16S` carries a `REVIEW:` comment: these are the standard published sequences, and they
should be checked against the department's own primers before the trim is trusted.

Covered by `test/seqid.test.js` ("qcSequence: length, ambiguous bases, and primers still attached"
and "findPrimers: 27F at the start, 1492R reverse-complemented at the end, mismatches, trimming" —
including both boundaries, every IUPAC letter, two mismatches allowed and three refused, and a
primer in the middle being left alone) and by the in-app check "Sequence ID quality control (3.0.1)".

### The trait table is editable and shareable (item 7, built)
The 41 built-in genera stay in `web/traits.js` as `BUILT_IN`. The user's entries live in
`settings.prefs.traitTable` (`state.settings.traitTable` in the page) as
`{ version, genera: { Name: entry } }`, and are merged over the built-ins at read time:

- `cleanEntry(raw)` keeps only the keys in `TRAIT_KEYS` and, for each, only the values `OPTIONS`
  allows — one value, an array of them, or `'var'`. `r` keeps only names in `RESISTANCE_KEYS`. An
  antibiotic written as a key of its own (`vancomycin: 'R'`) is dropped, because `methodScore` reads
  intrinsic resistance from `r` and such a key would silently do nothing.
- `cleanTable(raw, { dropEmpty })` keeps only names matching `GENUS_NAME_RE` and caps the table at
  `MAX_USER_GENERA` (500). A genus with no traits yet is kept — the editor adds a genus and fills it
  in afterwards — except on import, which passes `dropEmpty` so junk from a file does not arrive as
  an empty entry.
- `mergedGenera(user)` is `{ ...BUILT_IN, ...user }`: a user entry replaces a built-in **whole**, so
  no old value survives underneath it. `tableWith(user)` returns the object `rank()` and
  `methodScore()` take as `table`, and `renderSeqId` passes `seqTable()` so every run uses it.
- `originOf(name, user)` returns `built-in`, `overridden`, `added` or `unknown`; the editor marks
  each row with it.

The editor is **Lab › Forensic Microbiology › Trait table** (`renderTraitTable`, `renderTraitEditor`,
`traitRow` in `web/src/39-seqid.js`). Export writes the user's entries only, as JSON with a `helium:
'trait-table'` marker and the table version. Import parses, cleans, then shows how many genera the
file holds, how many would replace the user's own and how many would change a built-in, and keeps
nothing until that is accepted. Files over 2 MB are refused outright.

Covered by `test/seqid.test.js` ("trait table: cleaning, merging, origin, and a user genus scoring
like a built-in one" — cleaning, the empty-entry rule, whole-entry override, origins, identical
scoring to a built-in, the missing-genus line going away, the export/import round trip, and the cap)
and by the in-app check "Lab trait table (3.0.1)".

### Chimera check (item 4, built)
`chimStart` splits the read at its midpoint and submits each half as its own BLAST, against the
database the run **chose** — not `r.database`, which `seqStart` overwrites with whatever name NCBI
fell back to and which `blast_put` then refuses. Both halves are advanced by `seqTick` under the same
rate rules as a normal run (`GAP` 10 s between requests, `POLL_GAP`/`seqPollMs` 60 s between checks of
one search), so the check costs a few minutes and says so before it starts. `chimFinish` compares the
top genus of each half by bit score:

- different genera → flagged: the read may be chimeric or the culture mixed, with the advice to
  re-streak for single colonies;
- the same genus → reported as *not* ruling a chimera out (two strains of one genus look the same);
- one half with no match → the halves cannot be compared, and it says which half.

It needs `CHIM_MIN_BASES` (600) so each half is worth searching, and the result lives on the run
(`r.chim`) so leaving the page does not lose it.

### A second marker gene (item 6, built)
There is no NCBI database for *rpoB*, *gyrB* or *tuf*, so `MARKER_DB` is the general database and this
is a workflow rather than a database switch. A run may carry one marker (`r.marker`) with a label from
`MARKER_GENES`, driven by the same tick loop. `markerVerdict` reports the marker's own best species
and whether its genus agrees with the 16S genus; a clash is drawn as a warning. **The two markers are
not combined into one score.** Weights for that would need calibrating against isolates with a known
answer (item 9), and the panel says so on screen rather than inventing them.

### Calibration harness (item 9's measuring end, built; the data is still blocked)
`test/calibration.test.js` reads `test/fixtures/calibration.json` (`{ helium: 'seqid-calibration',
version, cases: [] }`) and reports genus and species top-1 and top-3 accuracy plus the cases missed.
Each case gives the known genus (and species where known), the BLAST hits and lineages, and the bench
ticks. With no cases it logs that no claim about accuracy is founded and passes, so it never blocks
the suite; a second test runs two made-up cases to prove the harness measures what it claims. It
asserts **no threshold**: a threshold set before the data exists would be a number chosen to pass.
