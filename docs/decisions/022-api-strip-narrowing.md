# 022: An API strip can narrow Sequence ID's results, but never to nothing

## Context
2.7 test 3 let an API strip's apiweb identification be scored with the sequence and the genus typing (decision in CHANGELOG 2.7.0-alpha.3). It only re-ranked: a strip that clearly said *Escherichia coli* still left every other genus BLAST had matched in the list, which is noise when the strip is trusted.

## Decision
A run gained `apiNarrow` (Sequence ID › Biotyping › "Narrow the results to this strip"). When it is on and the strip's apiweb identification names at least one genus, `rank` keeps only candidates of those genera, and `rankSpecies` keeps only species of them. If none of them is among the candidates, nothing is removed and a conflict line says the strip and the sequence disagree. `rank` also returns the unnarrowed list as `all`.

## Alternatives considered
- Narrowing by default: a misread strip or a mixed culture would then hide the right answer with no sign.
- Weighting the strip higher instead: ranks the right genus first but still shows a long list; the user asked to narrow.
- Dropping candidates even when nothing matches: that can leave an empty result, which says nothing about why.

## Consequences
- The switch is off until it is turned on for that run, and it is saved with the run.
- With a mixed culture (the strip and the sequence disagreeing on genus) the list stays wide and the run says why, which is the honest answer.
