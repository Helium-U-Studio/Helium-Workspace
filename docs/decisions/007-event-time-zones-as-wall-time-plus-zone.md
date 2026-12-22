# 007. An event's time zone is stored as clock time plus a zone name

## Context
Events were local clock strings with no zone. Stage 2 asks for a time zone per event, correct
through clock changes, without breaking existing data or the offline rule.

## Decision
An event may carry `tz` (IANA name). `start`, `end`, `until` and `exceptions` are then clock
times and dates in that zone. Occurrences are converted to real moments in one place,
`Recur.occurrences()`, using the system's `Intl` zone rules. Events without `tz` float, exactly
as before. Schema version 8 marks the change so older builds open such files read-only.

## Alternatives considered
- Store UTC instants: breaks "09:00 every Monday in New York" across clock changes, and would
  have required rewriting every existing event.
- Ship a zone database (chrono-tz in Rust): correct, but adds about 1 MB and a second source of
  truth beside the one the webview already has.
- Give every event the computer's zone on migration: changes the meaning of existing events
  for people who travel, without being asked.

## Consequences
- Zone rules are as current as the operating system's.
- All-day items have no zone. Imported `.ics` events are still stored as local times.
- Lists that print the stored string (search results, Markdown export) show the zone's own clock time.
