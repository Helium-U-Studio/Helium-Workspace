# 057: Statistics and graphs are written in Helium

Date: 2026-12-24 (3.5.0)

## Context
Sheets had four kinds of chart and no statistics. The owner wants the graphs and tests of daily lab work without another program.
Everything has to work offline, and the answers have to be right.

## Decision
- `stats.js`, `plot.js`, `analyse.js` and `plate.js` are Helium's own, without packages. They are pure and tested in Node.
- Every test is compared with R 4.3 on fixed numbers kept in the repository, with the script that made them.
- Results are worked out from the cells each time and never stored.
- Each answer is a sentence first, then numbers, then what the test assumes and what was left out.
- What is too large to be exact is estimated, and says so.

## Alternatives considered
- A chart library (Plotly 3.5 MB, ECharts 1 MB): most of it is not needed, and brackets, replicates and lettered figures would still
  have to be written.
- A statistics package from npm: the small ones have no Tukey, Dunnett, Games-Howell or Shapiro-Wilk, or are not kept up.
- R inside Helium: 49 MB and work on safety. It comes in 3.6.0 for what is not covered here, beside this and not instead of it.

## Consequences
- About 2,000 lines of mathematics to look after. A change must pass the comparison with R.
- R has thousands of methods; this has the common ones. The guide says so.
