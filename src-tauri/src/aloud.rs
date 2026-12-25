//! 3.7.1: the voice of Read aloud on Windows.
//!
//! The web view's own `speechSynthesis` plays through Windows' older speech engine, straight to the sound card and past
//! Helium: on some computers it sounded hollow, as if in a large room. Here the newer engine (Windows.Media.SpeechSynthesis)
//! makes each sentence into a WAV, and the page plays it like any other sound: once, and through the same output as the music.
//!
//! Everything is made on this computer; no text leaves it. Only installed voices are offered. On macOS and Linux
//! `voices` is empty, and the page keeps to the web view's voices.

use serde::Serialize;

/// The longest piece that is made at once, in characters. The page sends sentences of at most 220 (speak.js).
const MOST_CHARS: usize = 2_000;
/// How fast Windows may be asked to speak.
const RATES: std::ops::RangeInclusive<f64> = 0.5..=3.0;

/// An installed voice.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Voice {
    pub id: String,
    pub name: String,
    pub lang: String,
    pub default: bool,
}

/// What is asked for, put right: no control characters, a rate Windows takes. An error when there is nothing to say.
#[cfg_attr(not(windows), allow(dead_code))]
fn cleaned(text: &str, rate: f64) -> Result<(String, f64), String> {
    if text.chars().count() > MOST_CHARS {
        return Err("That is too long to read in one piece.".into());
    }
    let text: String = text
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let text = text.trim().to_string();
    if text.is_empty() {
        return Err("There is nothing to read.".into());
    }
    let rate = if rate.is_finite() {
        rate.clamp(*RATES.start(), *RATES.end())
    } else {
        1.0
    };
    Ok((text, rate))
}

/// The voices installed on this computer; empty where Helium does not make the speech itself.
pub fn voices() -> Vec<Voice> {
    #[cfg(windows)]
    {
        win::voices().unwrap_or_else(|e| {
            eprintln!("read aloud, voices: {e}");
            Vec::new()
        })
    }
    #[cfg(not(windows))]
    Vec::new()
}

/// A piece of text as a WAV file. Blocks while it is made (some milliseconds to a few hundred): call it off the page's thread.
#[cfg_attr(not(windows), allow(unused_variables))]
pub fn wav(text: &str, voice: &str, rate: f64) -> Result<Vec<u8>, String> {
    let (text, rate) = cleaned(text, rate)?;
    #[cfg(windows)]
    {
        win::wav(&text, voice, rate).map_err(|e| {
            eprintln!("read aloud: {e}");
            "Windows could not make the speech.".to_string()
        })
    }
    #[cfg(not(windows))]
    Err("Read aloud uses the web view's voices here.".into())
}

#[cfg(windows)]
mod win {
    use super::Voice;
    use windows::core::{Result, HSTRING};
    use windows::Media::SpeechSynthesis::{
        SpeechAppendedSilence, SpeechPunctuationSilence, SpeechSynthesizer,
    };
    use windows::Storage::Streams::DataReader;

    pub fn voices() -> Result<Vec<Voice>> {
        let first = SpeechSynthesizer::DefaultVoice()
            .and_then(|v| v.Id())
            .map(|s| s.to_string())
            .unwrap_or_default();
        let mut out = Vec::new();
        for v in SpeechSynthesizer::AllVoices()? {
            let id = v.Id()?.to_string();
            out.push(Voice {
                default: id == first,
                name: v.DisplayName()?.to_string(),
                lang: v.Language()?.to_string(),
                id,
            });
        }
        Ok(out)
    }

    pub fn wav(text: &str, voice: &str, rate: f64) -> Result<Vec<u8>> {
        let s = SpeechSynthesizer::new()?;
        for v in SpeechSynthesizer::AllVoices()? {
            if v.Id()?.to_string() == voice {
                s.SetVoice(&v)?;
                break;
            }
        }
        let o = s.Options()?;
        o.SetSpeakingRate(rate)?;
        // the pieces follow each other: a short breath between them, not Windows' long silence. Older Windows 10 has no such choice
        let _ = o.SetAppendedSilence(SpeechAppendedSilence::Min);
        let _ = o.SetPunctuationSilence(SpeechPunctuationSilence::Default);
        let stream = s
            .SynthesizeTextToStreamAsync(&HSTRING::from(text))?
            .join()?;
        let size = u32::try_from(stream.Size()?).unwrap_or(u32::MAX);
        let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
        let got = reader.LoadAsync(size)?.join()?;
        let mut out = vec![0u8; got as usize];
        reader.ReadBytes(&mut out)?;
        reader.Close()?;
        stream.Close()?;
        s.Close()?;
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_is_said_is_put_right() {
        assert_eq!(
            cleaned("  Hello\u{0}\nthere ", 1.0).unwrap(),
            ("Hello  there".to_string(), 1.0)
        );
        assert_eq!(cleaned("a", 99.0).unwrap().1, 3.0);
        assert_eq!(cleaned("a", 0.0).unwrap().1, 0.5);
        assert_eq!(cleaned("a", f64::NAN).unwrap().1, 1.0);
        assert!(cleaned(" \n\t", 1.0).is_err());
        assert!(cleaned(&"x".repeat(MOST_CHARS + 1), 1.0).is_err());
        assert!(cleaned(&"é".repeat(MOST_CHARS), 1.0).is_ok());
    }

    #[test]
    #[cfg(not(windows))]
    fn elsewhere_the_web_view_speaks() {
        assert!(voices().is_empty());
        assert!(wav("Hello", "", 1.0).is_err());
    }
}
