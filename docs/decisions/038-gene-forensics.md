# 038 — A Gene forensics section, and no allele frequencies in it

Date: 2026-12-20. Status: accepted. Version: 3.0.1-alpha.5.

## Context

The Lab could identify an isolate (Sequence ID, the ID key, API strips) and do the arithmetic at
the bench (dilutions, colony counts), but it could do nothing with a sequence beyond reverse
complement, translation, GC and ORFs. The work that sits between those two — where will this
enzyme cut, what primers would amplify this region, which guide RNAs are in here, how alike are
these two reads — had to be done on a website, which means the sequence leaves the computer.

Two other things were asked for at the same time: something from Galaxy, the workflow platform,
and a forensic angle on genes.

## Decision

A fourth Lab section, **Gene forensics**, with five tools: Sequence map, Primers, CRISPR guides,
Align and STR profiles. All five run on `web/genetools.js`, which is pure: no page, no network, no
clock. Nothing a tool in this section does leaves the computer.

Galaxy is offered as **sites to open**, in a group of its own in Lab › Online (the European server,
the annotation server, the US server and the Galaxy Training Network) and two of them in Library ›
Browser. Galaxy is a platform for running pipelines on a cluster; Helium is an offline desktop app.
Pretending to be Galaxy would mean either shipping a bioinformatics toolchain or sending the
user's data to someone else's cluster, and neither belongs in an offline-first app. Opening the
real thing in a tab, signed in and alongside the offline tools, is the honest version.

**No allele frequencies are built in.** The STR tool compares two profiles and says match,
exclusion or inconclusive — that part is arithmetic on the alleles themselves. A random match
probability is not: it is only meaningful against a frequency table for the population being
considered, and the figure moves by orders of magnitude between tables. So the tool takes a
frequency table from the user, names every locus it had to leave out, and shows no figure at all
until it is given one.

The tools are **not validated for casework**, and the STR tool in particular is for teaching and
for organising a comparison, not for reporting. Every pane says what it is looking at and what it
is not: the CRISPR pane says in so many words that a guide unique in the sequence given can still
have off-targets in the genome.

## Alternatives considered

- **A Galaxy-style workflow runner inside Helium**, chaining the existing pure tools with a
  re-runnable saved history. Attractive, and still possible later, but it is a feature in its own
  right and the five tools had to exist before there was anything worth chaining. Not done.
- **Shipping a frequency table** (the published FBI or UK figures). Rejected: a figure computed
  from a table the user did not choose, for a population they did not name, reads as authoritative
  and is not. Naming the source in small print does not fix that.
- **Calling an online primer or guide designer.** Rejected: it would make the section need
  internet, against the app's first principle, and it would send the sequence away.
- **Putting these tools in the existing Forensic Microbiology section.** Rejected: that section is
  about identifying an isolate from what you see and test. Nine tools in one list is also too many
  to scan.

## Consequences

- `web/genetools.js` is checked against Biopython, sequence by sequence, in
  `test/genetools.test.js`: restriction positions (linear and circular, 36 enzymes), melting
  temperatures (nearest neighbour, SantaLucia parameters with the entropy salt correction) and
  global alignment scores all agree to the digit. The fixture and the script that wrote it are in
  `test/fixtures/`.
- Alignment is capped at 2,000 bases a side. The matrix grows with the product of the lengths, so
  2,000 each way is about 20 MB held for the moment it takes; anything longer belongs in BLAST.
- The sequence being worked on is held for the session only, deliberately: it is normally a file in
  the Library or a run in Sequence ID, and a second saved copy would be a copy nobody asked for and
  a schema change to migrate.
- Nothing about the data file changed, so there is no migration. Schema version stays 8.
