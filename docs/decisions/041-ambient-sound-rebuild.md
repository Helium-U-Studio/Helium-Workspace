# 041 — The ambient sounds are layered, stereo and never clipped

Date: 2026-12-20. Status: accepted. Version: 3.0.1-alpha.6. Supersedes nothing; builds on 2.8c item 17.

## Context

The ambient mixer made its own sound, offline, with no files to download — that part was right and
is kept. What it made sounded bad, and the reason was three separate faults rather than one.

1. **Everything was hard-clipped.** `clamp()` squared off any sample past ±1. That is distortion:
   it adds harmonics the sound never had, and it is why the noises sounded harsh and brittle.
2. **One six-second mono loop per sound.** Noise alone can loop unnoticed, but rain drops and fire
   crackles are *events*, and the same pattern of events every six seconds is the one thing the ear
   cannot stop hearing. Mono made it worse: identical signal in both ears sounds flat and oddly
   located inside the head rather than around you.
3. **The ingredients were too plain.** Rain was noise bursts with no body, so each drop was a dry
   tick. Waves were a sine wave on a gain, and a sine rises and falls symmetrically, which no wave
   does — it sounded like a siren. Wind was a single slow modulation, so the gusts were regular.

A fourth thing was wrong in the player rather than the sound: unticking a sound did not stop it
(see Consequences).

## Decision

**Nothing clips.** `normalize(a, peak)` scales a buffer so its loudest sample sits at the peak,
keeping the shape. `softLimit(a, peak)` scales *only* if it would clip and otherwise leaves the
signal alone — used for bursts, where the difference between a quiet drop and a loud crackle is the
point and normalising them to a common peak would throw it away.

**Layers, stereo, and lengths that share no factors.** Each sound is two or three looping stereo
layers, each channel made from a different seed. The lengths are 13, 15, 17, 19 and 21 seconds, so
a sound built from a 13 s bed and a 17 s drop layer does not repeat as a whole for 221 seconds, and
with a third layer it is far longer than anyone listens in one sitting. Each layer also starts
1.7 seconds further into itself than the last, so two sounds switched on together do not begin in
step.

**Beds are generated at 24 kHz**, not the device rate. Everything in them is well below 12 kHz, so
the top octave would be silence occupying memory. White noise is the exception — it *is* the top
octave — so it is made at the device's own rate.

**Better ingredients.** Rain: a hiss, a body underneath, and drops that ring at a pitch of their
own, randomised per drop. Wind: a bandpass moved by two modulations at 0.037 and 0.061 Hz, rates
that never fall into step, plus a quieter whistle on its own pair. Waves: a `swell` curve — a slow
gather, a quicker break, every wave a different length and height — played into a gain as a buffer,
so the shape is heard rather than approximated; foam on the break follows a second swell. Fire: a
bed, a quiet mid hiss, and crackles of varying size that ring.

## Alternatives considered

- **Shipping recordings.** Rejected: it is the one thing this feature exists not to do. Good field
  recordings are large, licensed, and would have to be downloaded — against offline-first and
  against local-only.
- **Longer loops only.** Would have fixed the repetition and none of the rest. The clipping and the
  sine swell were audible on their own.
- **Convolution reverb for space.** Rejected for now: it needs an impulse response, which is either
  another generated buffer to get right or a file to ship, and decorrelated stereo already gives
  most of the width.
- **Generating at the device rate throughout.** Rejected on memory: a 13-second stereo bed at
  48 kHz is 5 MB, and a sound has two or three of them.

## Consequences

- `web/ambient.js` gains `normalize`, `softLimit` and `swell`, and `bursts` gains `ring` and
  `spread` options whose defaults leave its old behaviour alone. Twelve unit tests cover them,
  including one that asserts no layer a sound is built from ever clips — it looks for runs of
  samples held flat at the peak, which is what a clipped peak is.
- Memory per sound while it plays: brown and pink 2.4 MB, white 4.8 MB (it is made at the device
  rate), wind 5.9 MB, rain and fire 8.2 MB, waves 9.0 MB — about **41 MB with all seven on**, and
  under 15 MB for the one to three anyone actually uses. It is freed when a sound is switched off.
  The swell curves are **mono**: a control signal is one number over time, and a second channel
  would be about 6 MB of Waves for nothing.
- `scripts/ambient-preview.mjs` renders the sounds to .wav without the app. It re-implements the
  filters, so **it must be kept in step with the graph in 68-ambient.js** — its header says so.
- The stale-mix bug is fixed in the same version: nothing may hold on to the object `ambMix()`
  returns, because that call replaces the saved mix with a freshly cleaned copy. Every handler on
  the Widgets card now asks for the mix when it runs. Switching the last sound off also stops the
  mixer and releases the audio device, instead of leaving it running silently.
- Nothing about the data file changed: the saved mix is the same shape. Schema stays 8.
