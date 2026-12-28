//! 3.8: the narrator's voices.
//!
//! What the narrator says is spoken beforehand (`scripts/narrator.py`) and comes with Helium, a pack of small sounds for
//! each voice: nothing is made, fetched or sent while Helium runs. The page asks for one line of one voice and gets it as
//! a WAV, which every web view can play, whatever the computer has for playing sound. When a remark may be made, and
//! which, is decided in the page (`web/narrator.js`, `web/src/58-narrator.js`).

use std::io::Cursor;

use rodio::{Decoder, Source};

/// The voices and their packs: 4 bytes, the length of a list; the list, `{id: [from, length, sum]}`; the sounds (Ogg Vorbis).
const PACKS: [(&str, &[u8]); 10] = [
    ("grace", include_bytes!("../narrator/grace.pack")),
    ("ruby", include_bytes!("../narrator/ruby.pack")),
    ("willow", include_bytes!("../narrator/willow.pack")),
    ("florence", include_bytes!("../narrator/florence.pack")),
    ("ivy", include_bytes!("../narrator/ivy.pack")),
    ("violet", include_bytes!("../narrator/violet.pack")),
    ("fable", include_bytes!("../narrator/fable.pack")),
    ("george", include_bytes!("../narrator/george.pack")),
    ("lewis", include_bytes!("../narrator/lewis.pack")),
    ("daniel", include_bytes!("../narrator/daniel.pack")),
];
/// No line is longer than this; a pack that says otherwise is broken.
const MOST_SECONDS: usize = 60;

/// One sound out of a pack, still packed.
fn sound<'a>(pack: &'a [u8], id: &str) -> Option<&'a [u8]> {
    let (n, rest) = pack.split_first_chunk::<4>()?;
    let (list, sounds) = rest.split_at_checked(u32::from_le_bytes(*n) as usize)?;
    let list: serde_json::Value = serde_json::from_slice(list).ok()?;
    let at = |i: usize| list[id][i].as_u64().and_then(|v| usize::try_from(v).ok());
    let from = at(0)?;
    sounds.get(from..from.checked_add(at(1)?)?)
}

/// A line of a voice as a WAV file (mono, 16 bits). An error when there is no such voice or line.
pub fn wav(voice: &str, id: &str) -> Result<Vec<u8>, String> {
    let (_, pack) = PACKS
        .iter()
        .find(|(v, _)| *v == voice)
        .ok_or("There is no such voice.")?;
    let packed = sound(pack, id).ok_or("The narrator does not have that line.")?;
    let heard = Decoder::new(Cursor::new(packed))
        .map_err(|e| format!("The narrator's line could not be read ({e})."))?;
    let (rate, channels) = (
        u32::from(heard.sample_rate()),
        usize::from(u16::from(heard.channels())),
    );
    let samples: Vec<i16> = heard
        .step_by(channels)
        .take(rate as usize * MOST_SECONDS)
        .map(|s| (s.clamp(-1.0, 1.0) * f32::from(i16::MAX)) as i16)
        .collect();
    Ok(as_wav(&samples, rate))
}

fn as_wav(samples: &[i16], rate: u32) -> Vec<u8> {
    let size = (samples.len() * 2) as u32; // at most a minute: far below 4 GB
    let mut out = Vec::with_capacity(44 + samples.len() * 2);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + size).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
    out.extend_from_slice(&rate.to_le_bytes());
    out.extend_from_slice(&(rate * 2).to_le_bytes());
    out.extend_from_slice(b"\x02\0\x10\0data");
    out.extend_from_slice(&size.to_le_bytes());
    for s in samples {
        out.extend_from_slice(&s.to_le_bytes());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(pack: &[u8]) -> Vec<String> {
        let n = u32::from_le_bytes(pack[..4].try_into().unwrap()) as usize;
        let list: serde_json::Value = serde_json::from_slice(&pack[4..4 + n]).unwrap();
        list.as_object().unwrap().keys().cloned().collect()
    }

    #[test]
    fn every_line_of_every_voice_can_be_heard() {
        let first = ids(PACKS[0].1);
        assert!(first.len() > 50);
        for (voice, pack) in PACKS {
            assert_eq!(ids(pack), first, "{voice} has the same lines as the others");
            for id in ids(pack) {
                let w = wav(voice, &id).unwrap();
                let seconds = (w.len() - 44) as f64 / 48_000.0;
                assert!((1.0..20.0).contains(&seconds), "{voice} {id}: {seconds} s");
                let loudest = w[44..]
                    .chunks_exact(2)
                    .map(|b| i16::from_le_bytes([b[0], b[1]]).unsigned_abs())
                    .max();
                assert!(loudest > Some(3_000), "{voice} {id} is silent");
            }
        }
    }

    #[test]
    fn the_wav_says_what_it_holds() {
        let w = wav("grace", "intro-1").unwrap();
        assert_eq!((&w[..4], &w[8..16]), (&b"RIFF"[..], &b"WAVEfmt "[..]));
        let word = |i: usize| u32::from_le_bytes(w[i..i + 4].try_into().unwrap());
        assert_eq!(word(4) as usize, w.len() - 8);
        assert_eq!(word(24), 24_000);
        assert_eq!(word(28), 48_000);
        assert_eq!(word(40) as usize, w.len() - 44);
    }

    #[test]
    fn what_is_not_there_is_an_error_not_a_crash() {
        assert!(wav("nobody", "intro-1").is_err());
        assert!(wav("grace", "").is_err());
        assert!(wav("grace", "../../secret").is_err());
        for bad in [
            &b""[..],
            b"\x01",
            b"\xff\xff\xff\xff{}",
            b"\x02\0\0\0{}",
            b"\x0d\0\0\0{\"a\":[9,9,0]}",
            b"\x0d\0\0\0{\"a\":[0,-1,0]}",
        ] {
            assert!(sound(bad, "a").is_none());
        }
    }
}
