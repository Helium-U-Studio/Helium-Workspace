# 006: Online library: sources, access labels and download rules

Date: 2026-12-16.

## Context
The user wants to search PubMed and other literature from inside the app, download what can be
downloaded for offline reading, and see clearly what is free, what is paid and what is only a
listing. The app is offline-first: network use must be opt-in, labelled, and never required.

## Decision
- Three sources in the first version, each behind its own switch, all behind one master switch
  that is off by default: Europe PMC (which carries PubMed's records and PubMed Central's full
  texts, needs no key, and reports per-link availability), arXiv, and Project Gutenberg through
  the Gutendex catalogue.
- All requests are made by Rust (`online.rs`), not by the page, so the page's content security
  policy stays closed to the network.
- One result shape with an `access` label worked out from what the service reports.
- A file is downloaded only from an https address, up to 200 MB, and kept only if its first
  bytes match the kind it claims. Nothing is done to get round a paywall or a login.
- Paid and listing-only results can be kept as a citation document the user adds notes to.
- "Hot topics" are the newest matches for words the user chooses, cached in the data file.

## Alternatives considered
- **NCBI E-utilities for PubMed directly.** The official PubMed interface, but it needs two
  calls per search, has no per-link availability, and asks for an email and tool name. Europe
  PMC returns PubMed records with availability in one call. Can be added as a fourth source.
- **OpenAlex or Crossref** for wider journal coverage and open-access status. Good next step;
  left out of the first version to keep the number of unverified services small.
- **Fetching from the page with `fetch`.** Would need the content security policy opened to
  several hosts and would put untrusted replies straight into script.
- **A "trending" score for hot topics.** None of the three services offers one without extra
  calls; newest-first is honest about what it is.

## Consequences
- PubMed coverage depends on Europe PMC staying available and free.
- Gutendex is a volunteer-run catalogue; if it disappears, the Gutenberg source needs another
  catalogue (Project Gutenberg's own feeds).
- Reply parsing was written from each service's documentation and third-party descriptions, and
  tested against fixtures and a stand-in server. It has not yet been run against the live
  services from this build machine, which cannot reach them.
- arXiv calls are spaced three seconds apart, as arXiv asks.
