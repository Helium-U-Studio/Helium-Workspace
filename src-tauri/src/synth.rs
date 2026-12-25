//! Cozy music, generated sample by sample. No audio files: every station is maths.
//!
//! Each station is a small synthesiser: noise beds (rain wash, wind, fire rumble), one-shot
//! "voices" (piano notes, drum hits, raindrops, bird chirps, crackles) and a sequencer that
//! decides when to start them. Everything runs on the audio thread, so nothing else in the app
//! can make it stutter, and rain/fire/forest are generated live, so they never loop or repeat.

use std::f32::consts::PI;

pub const STATIONS: &[(&str, &str, &str)] = &[
    (
        "lofi",
        "Lo-fi beats",
        "Warm keys, soft drums, vinyl crackle",
    ),
    (
        "lofi-night",
        "Late-night lo-fi",
        "Slower, minor-key and dreamy",
    ),
    (
        "lofi-rain",
        "Lo-fi & rain",
        "The beats, with rain on the window",
    ),
    (
        "lofi-cafe",
        "Jazz caf\u{e9} lo-fi",
        "Walking bass, brushed drums, a quiet caf\u{e9} around you",
    ),
    (
        "lofi-coast",
        "Seaside lo-fi",
        "Fingerpicked guitar, a slow beat, waves coming in",
    ),
    (
        "lofi-hiphop",
        "Lo-fi hip hop",
        "Dusty boom-bap drums, chopped keys, a deep bass",
    ),
    ("rain", "Rain on the window", "Drops tapping on the glass"),
    (
        "storm",
        "Heavy rain & thunder",
        "A downpour with distant thunder",
    ),
    (
        "forest",
        "Forest",
        "Birdsong, rustling leaves, a little stream",
    ),
    (
        "night-forest",
        "Night forest",
        "Owls calling to each other, crickets, wind in the trees",
    ),
    ("wind", "Wind", "A soft wind with slow gusts"),
    ("fire", "Fireplace", "A crackling fire"),
];

// ---------------------------------------------------------------- building blocks

/// Small fast random number generator (xorshift64*). Quality is plenty for audio.
#[derive(Clone)]
pub struct Rng(u64);
impl Rng {
    pub fn new(seed: u64) -> Self {
        Rng(seed.max(1).wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)
    }
    #[inline]
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
    /// 0..1
    #[inline]
    pub fn f(&mut self) -> f32 {
        (self.next() >> 40) as f32 / (1u64 << 24) as f32
    }
    #[inline]
    pub fn range(&mut self, a: f32, b: f32) -> f32 {
        a + (b - a) * self.f()
    }
    /// -1..1
    #[inline]
    pub fn white(&mut self) -> f32 {
        self.f() * 2.0 - 1.0
    }
    /// Seconds until the next random event when events happen `rate` times a second on average
    #[inline]
    fn exp_wait(&mut self, rate: f32) -> f64 {
        (-(1.0 - self.f()).max(1e-7).ln() / rate) as f64
    }
}

/// Standard "RBJ cookbook" two-pole filter.
#[derive(Clone, Copy, Default)]
pub struct Biquad {
    b0: f32,
    b1: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    x1: f32,
    x2: f32,
    y1: f32,
    y2: f32,
}
impl Biquad {
    fn make(b0: f32, b1: f32, b2: f32, a0: f32, a1: f32, a2: f32) -> Self {
        Biquad {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
            ..Default::default()
        }
    }
    pub fn lowpass(sr: f32, f: f32, q: f32) -> Self {
        let w = 2.0 * PI * f.min(sr * 0.45) / sr;
        let (s, c) = w.sin_cos();
        let a = s / (2.0 * q);
        Self::make(
            (1.0 - c) / 2.0,
            1.0 - c,
            (1.0 - c) / 2.0,
            1.0 + a,
            -2.0 * c,
            1.0 - a,
        )
    }
    pub fn highpass(sr: f32, f: f32, q: f32) -> Self {
        let w = 2.0 * PI * f.min(sr * 0.45) / sr;
        let (s, c) = w.sin_cos();
        let a = s / (2.0 * q);
        Self::make(
            (1.0 + c) / 2.0,
            -(1.0 + c),
            (1.0 + c) / 2.0,
            1.0 + a,
            -2.0 * c,
            1.0 - a,
        )
    }
    /// Band-pass with 0 dB gain at the centre
    pub fn bandpass(sr: f32, f: f32, q: f32) -> Self {
        let w = 2.0 * PI * f.min(sr * 0.45) / sr;
        let (s, c) = w.sin_cos();
        let a = s / (2.0 * q);
        Self::make(a, 0.0, -a, 1.0 + a, -2.0 * c, 1.0 - a)
    }
    #[inline]
    pub fn run(&mut self, x: f32) -> f32 {
        let y = self.b0 * x + self.b1 * self.x1 + self.b2 * self.x2
            - self.a1 * self.y1
            - self.a2 * self.y2;
        self.x2 = self.x1;
        self.x1 = x;
        self.y2 = self.y1;
        // flush tiny values so filters never slow down on denormal numbers
        self.y1 = if y.abs() < 1e-20 { 0.0 } else { y };
        self.y1
    }
}

/// Pink noise (Paul Kellet's filter): softer and more natural than white noise.
#[derive(Clone, Copy, Default)]
struct Pink([f32; 7]);
impl Pink {
    #[inline]
    fn run(&mut self, w: f32) -> f32 {
        let b = &mut self.0;
        b[0] = 0.99886 * b[0] + w * 0.0555179;
        b[1] = 0.99332 * b[1] + w * 0.0750759;
        b[2] = 0.96900 * b[2] + w * 0.153_852;
        b[3] = 0.86650 * b[3] + w * 0.3104856;
        b[4] = 0.55000 * b[4] + w * 0.5329522;
        b[5] = -0.7616 * b[5] - w * 0.0168980;
        let out = b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362;
        b[6] = w * 0.115926;
        out * 0.11
    }
}

/// Brown noise: deep and rumbly.
#[derive(Clone, Copy, Default)]
struct Brown(f32);
impl Brown {
    #[inline]
    fn run(&mut self, w: f32) -> f32 {
        self.0 = (self.0 + 0.02 * w) / 1.02;
        self.0 * 3.5
    }
}

/// Slow sine for gusts and swells
#[derive(Clone, Copy)]
struct Lfo {
    ph: f32,
    inc: f32,
}
impl Lfo {
    fn new(sr: f32, hz: f32, phase: f32) -> Self {
        Lfo {
            ph: phase,
            inc: 2.0 * PI * hz / sr,
        }
    }
    #[inline]
    fn run(&mut self) -> f32 {
        self.ph += self.inc;
        if self.ph > 2.0 * PI {
            self.ph -= 2.0 * PI;
        }
        self.ph.sin()
    }
}

/// A noise bed: noise source, a couple of filters, a level and an optional slow swell.
#[derive(Clone)]
struct Bed {
    kind: Noise,
    src: (Pink, Brown),
    filters: Vec<Biquad>,
    gain: f32,
    lfo: Option<(Lfo, f32)>,
}
#[derive(Clone, Copy, PartialEq)]
enum Noise {
    White,
    Pink,
    Brown,
}
impl Bed {
    fn new(kind: Noise, gain: f32, filters: Vec<Biquad>) -> Self {
        Bed {
            kind,
            src: (Pink::default(), Brown::default()),
            filters,
            gain,
            lfo: None,
        }
    }
    fn swell(mut self, lfo: Lfo, depth: f32) -> Self {
        self.lfo = Some((lfo, depth));
        self
    }
    #[inline]
    fn run(&mut self, rng: &mut Rng) -> f32 {
        let w = rng.white();
        let mut x = match self.kind {
            Noise::White => w,
            Noise::Pink => self.src.0.run(w),
            Noise::Brown => self.src.1.run(w),
        };
        for f in &mut self.filters {
            x = f.run(x);
        }
        let g = match &mut self.lfo {
            Some((l, d)) => (self.gain + *d * l.run()).max(0.0),
            None => self.gain,
        };
        x * g
    }
}

// ---------------------------------------------------------------- one-shot voices

#[derive(Clone, Copy, PartialEq)]
enum Bus {
    Music,
    Dry,
}

#[derive(Clone, Copy)]
enum Shape {
    /// soft electric piano: sine plus a quiet octave triangle, slight tape wobble
    Key {
        ph1: f32,
        ph2: f32,
        inc: f32,
    },
    Bass {
        ph: f32,
        inc: f32,
    },
    /// sine whose pitch drops fast
    Kick {
        ph: f32,
        f: f32,
        f_end: f32,
        drop: f32,
    },
    /// filtered noise burst: drums, raindrops, crackles
    Burst {
        filt: Biquad,
    },
    /// bird chirp: pitch glides from one note to another
    Chirp {
        ph: f32,
        f: f32,
        glide: f32,
    },
    /// an owl's hoot: a round, breathy note that sinks a little. It has its own rise and fall, so
    /// the voice around it does not decay (`Voice::even`). `tremble`: how much it shakes at first
    Hoot {
        ph: f32,
        f: f32,
        glide: f32,
        breath: Biquad,
        tremble: f32,
    },
    /// low rumble
    Thunder {
        filt: Biquad,
        brown: Brown,
    },
    /// a plucked nylon string: six partials, the higher ones dying away first
    Pluck {
        ph: [f32; 6],
        inc: [f32; 6],
        amp: [f32; 6],
        fall: [f32; 6],
    },
    /// alarm bell: three inharmonic partials, like a struck chime
    Bell {
        ph: [f32; 3],
        inc: [f32; 3],
    },
}

#[derive(Clone, Copy)]
struct Voice {
    shape: Shape,
    bus: Bus,
    delay: u32, // samples before it starts
    age: u32,
    attack: u32,
    life: u32,
    peak: f32,
    sustain_mix: f32, // keys: how much of the fast decay remains
    e_fast: f32,
    c_fast: f32,
    e_long: f32,
    c_long: f32,
    pan_l: f32,
    pan_r: f32,
}

impl Voice {
    // one value per part of the sound; a builder would only move the same eight names around
    #[allow(clippy::too_many_arguments)]
    fn new(
        sr: f32,
        shape: Shape,
        bus: Bus,
        delay_s: f32,
        attack_s: f32,
        life_s: f32,
        peak: f32,
        pan: f32,
    ) -> Self {
        let life = (life_s * sr).max(1.0) as u32;
        // exponential decay to -80 dB over the voice's life (like Web Audio's exponential ramp to 0.0001)
        let c_long = (-9.21 / (life_s * sr).max(1.0)).exp();
        let p = (pan.clamp(-1.0, 1.0) + 1.0) * PI / 4.0;
        Voice {
            shape,
            bus,
            delay: (delay_s.max(0.0) * sr) as u32,
            age: 0,
            attack: (attack_s * sr) as u32,
            life,
            peak,
            sustain_mix: 1.0,
            e_fast: 1.0,
            c_fast: 1.0,
            e_long: 1.0,
            c_long,
            pan_l: p.cos(),
            pan_r: p.sin(),
        }
    }
    /// keys and bass: quick drop to `rest` of the level, then a long fade
    fn two_stage(mut self, sr: f32, rest: f32, fast_s: f32) -> Self {
        self.sustain_mix = rest;
        self.c_fast = (-1.0 / (fast_s * sr)).exp();
        self
    }
    /// no decay of its own: the shape does it
    fn even(mut self) -> Self {
        self.c_long = 1.0;
        self
    }
    /// Returns (left, right, finished)
    #[inline]
    fn run(&mut self, rng: &mut Rng, sr: f32) -> (f32, f32, bool) {
        if self.delay > 0 {
            self.delay -= 1;
            return (0.0, 0.0, false);
        }
        let env = if self.age < self.attack {
            self.peak * self.age as f32 / self.attack as f32
        } else {
            let e = self.peak
                * (self.sustain_mix + (1.0 - self.sustain_mix) * self.e_fast)
                * self.e_long;
            self.e_fast *= self.c_fast;
            self.e_long *= self.c_long;
            e
        };
        let s = match &mut self.shape {
            Shape::Key { ph1, ph2, inc } => {
                *ph1 += *inc;
                *ph2 += *inc * 2.0;
                if *ph1 > 2.0 * PI {
                    *ph1 -= 2.0 * PI;
                }
                if *ph2 > 2.0 * PI {
                    *ph2 -= 2.0 * PI;
                }
                let tri = 1.0 - 2.0 * ((*ph2 / PI) - 1.0).abs();
                ph1.sin() + 0.1 * tri
            }
            Shape::Bass { ph, inc } => {
                *ph += *inc;
                if *ph > 2.0 * PI {
                    *ph -= 2.0 * PI;
                }
                ph.sin()
            }
            Shape::Kick { ph, f, f_end, drop } => {
                *f = *f_end + (*f - *f_end) * *drop;
                *ph += 2.0 * PI * *f / sr;
                if *ph > 2.0 * PI {
                    *ph -= 2.0 * PI;
                }
                ph.sin()
            }
            Shape::Burst { filt } => filt.run(rng.white()),
            Shape::Chirp { ph, f, glide } => {
                *f *= *glide;
                *ph += 2.0 * PI * *f / sr;
                if *ph > 2.0 * PI {
                    *ph -= 2.0 * PI;
                }
                ph.sin()
            }
            Shape::Hoot {
                ph,
                f,
                glide,
                breath,
                tremble,
            } => {
                *f *= *glide;
                *ph += 2.0 * PI * *f / sr;
                if *ph > 2.0 * PI {
                    *ph -= 2.0 * PI;
                }
                let (at, secs) = (self.age as f32 / self.life as f32, self.age as f32 / sr);
                let swell = (at * 6.0).min(1.0) * ((1.0 - at) * 3.2).min(1.0);
                let shake = 1.0
                    - *tremble * (1.0 - at).powi(2) * (0.5 + 0.5 * (secs * 2.0 * PI * 13.0).cos());
                let tone = ph.sin() + 0.13 * (2.0 * *ph).sin() + 0.04 * (3.0 * *ph).sin();
                (tone + 0.16 * breath.run(rng.white()))
                    * swell
                    * swell
                    * (3.0 - 2.0 * swell)
                    * shake
            }
            Shape::Thunder { filt, brown } => filt.run(brown.run(rng.white())),
            Shape::Pluck { ph, inc, amp, fall } => {
                let mut out = 0.0;
                for k in 0..6 {
                    ph[k] += inc[k];
                    if ph[k] > 2.0 * PI {
                        ph[k] -= 2.0 * PI;
                    }
                    out += ph[k].sin() * amp[k];
                    amp[k] *= fall[k];
                }
                out
            }
            Shape::Bell { ph, inc } => {
                let mut out = 0.0;
                for (k, g) in [1.0f32, 0.42, 0.18].iter().enumerate() {
                    ph[k] += inc[k];
                    if ph[k] > 2.0 * PI {
                        ph[k] -= 2.0 * PI;
                    }
                    out += ph[k].sin() * g;
                }
                out
            }
        };
        self.age += 1;
        let v = s * env;
        (v * self.pan_l, v * self.pan_r, self.age >= self.life)
    }
}

fn mtof(m: f32) -> f32 {
    440.0 * 2f32.powf((m - 69.0) / 12.0)
}

// ---------------------------------------------------------------- lo-fi

struct LofiCfg {
    bpm: f32,
    progs: [[(f32, [f32; 4]); 4]; 2],
    melody: [f32; 6],
    tone: f32,
    hats: f32,
    swing: f32,
    snare: f32,
    snare_gain: f32,
    key_len: f32,
    band: Band,
}

/// Who plays
#[derive(Clone, Copy, PartialEq)]
enum Band {
    /// electric piano and a soft drum kit
    Keys,
    /// a small jazz trio: a bass note on every beat that walks to the next chord, a ride cymbal
    /// and brushes instead of the hats, chords played off the beat
    Trio,
    /// a guitar picked with the fingers, a shaker and a slow, quiet beat
    Guitar,
    /// a hip hop beat: heavy kick and snare that lean back, a deep bass that goes with the kick,
    /// and chords cut into short pieces as if they came from an old record
    Beat,
}

const DAY: LofiCfg = LofiCfg {
    bpm: 72.0,
    // Dm9 G13 Cmaj9 Am9 / Fmaj9 Em7 Dm9 G7sus
    progs: [
        [
            (38.0, [53.0, 60.0, 64.0, 69.0]),
            (43.0, [53.0, 59.0, 64.0, 69.0]),
            (36.0, [52.0, 59.0, 62.0, 67.0]),
            (45.0, [60.0, 64.0, 67.0, 71.0]),
        ],
        [
            (41.0, [57.0, 60.0, 64.0, 67.0]),
            (40.0, [55.0, 59.0, 62.0, 64.0]),
            (38.0, [53.0, 60.0, 64.0, 69.0]),
            (43.0, [53.0, 60.0, 62.0, 67.0]),
        ],
    ],
    melody: [72.0, 74.0, 76.0, 79.0, 81.0, 84.0],
    tone: 3000.0,
    hats: 1.0,
    swing: 0.2,
    snare: 1700.0,
    snare_gain: 0.22,
    key_len: 7.5,
    band: Band::Keys,
};

const NIGHT: LofiCfg = LofiCfg {
    bpm: 62.0,
    // Am9 Fmaj9 Dm9 E7b9 / Am9 Em7 Fmaj7 E7sus
    progs: [
        [
            (45.0, [60.0, 64.0, 67.0, 71.0]),
            (41.0, [57.0, 60.0, 64.0, 67.0]),
            (38.0, [53.0, 60.0, 64.0, 69.0]),
            (40.0, [56.0, 62.0, 65.0, 71.0]),
        ],
        [
            (45.0, [60.0, 64.0, 67.0, 71.0]),
            (40.0, [55.0, 59.0, 62.0, 67.0]),
            (41.0, [57.0, 60.0, 64.0, 69.0]),
            (40.0, [57.0, 59.0, 62.0, 69.0]),
        ],
    ],
    melody: [69.0, 72.0, 74.0, 76.0, 79.0, 81.0],
    tone: 1900.0,
    hats: 0.45,
    swing: 0.24,
    snare: 2600.0,
    snare_gain: 0.15,
    key_len: 8.0,
    band: Band::Keys,
};

const CAFE: LofiCfg = LofiCfg {
    bpm: 86.0,
    // Cm9 F13 Bbmaj9 Gm9 / Ebmaj9 D7b9 Cm9 F7sus
    progs: [
        [
            (36.0, [51.0, 58.0, 62.0, 67.0]),
            (41.0, [51.0, 57.0, 62.0, 67.0]),
            (34.0, [50.0, 57.0, 60.0, 65.0]),
            (43.0, [53.0, 58.0, 62.0, 69.0]),
        ],
        [
            (39.0, [55.0, 58.0, 62.0, 65.0]),
            (38.0, [54.0, 60.0, 63.0, 69.0]),
            (36.0, [51.0, 58.0, 62.0, 67.0]),
            (41.0, [51.0, 58.0, 60.0, 67.0]),
        ],
    ],
    melody: [70.0, 72.0, 74.0, 77.0, 79.0, 82.0],
    tone: 3600.0,
    hats: 1.0,
    swing: 0.34,
    snare: 2400.0,
    snare_gain: 0.1,
    key_len: 2.6,
    band: Band::Trio,
};

const COAST: LofiCfg = LofiCfg {
    bpm: 70.0,
    // Gmaj9 F#m7 Em9 Dmaj9 / Bm9 Em9 Gmaj7 A7sus
    progs: [
        [
            (43.0, [59.0, 62.0, 66.0, 69.0]),
            (42.0, [57.0, 61.0, 64.0, 66.0]),
            (40.0, [55.0, 62.0, 66.0, 71.0]),
            (38.0, [57.0, 61.0, 64.0, 66.0]),
        ],
        [
            (47.0, [57.0, 61.0, 62.0, 66.0]),
            (40.0, [55.0, 62.0, 66.0, 71.0]),
            (43.0, [59.0, 62.0, 66.0, 71.0]),
            (45.0, [55.0, 59.0, 62.0, 64.0]),
        ],
    ],
    melody: [74.0, 76.0, 78.0, 81.0, 83.0, 86.0],
    tone: 4200.0,
    hats: 0.6,
    swing: 0.16,
    snare: 1900.0,
    snare_gain: 0.13,
    key_len: 5.0,
    band: Band::Guitar,
};

const HIPHOP: LofiCfg = LofiCfg {
    bpm: 82.0,
    // Abmaj9 G7#5 Cm9 Bb13 / Fm9 Gm7 Abmaj9 G7b9
    progs: [
        [
            (44.0, [60.0, 63.0, 67.0, 70.0]),
            (43.0, [59.0, 63.0, 65.0, 69.0]),
            (36.0, [58.0, 62.0, 63.0, 67.0]),
            (46.0, [56.0, 62.0, 67.0, 72.0]),
        ],
        [
            (41.0, [56.0, 60.0, 63.0, 67.0]),
            (43.0, [58.0, 62.0, 65.0, 70.0]),
            (44.0, [60.0, 63.0, 67.0, 70.0]),
            (43.0, [59.0, 62.0, 65.0, 68.0]),
        ],
    ],
    melody: [72.0, 75.0, 77.0, 79.0, 82.0, 84.0],
    tone: 3300.0,
    hats: 1.0,
    swing: 0.30,
    snare: 1500.0,
    snare_gain: 0.30,
    key_len: 1.5,
    band: Band::Beat,
};

struct Lofi {
    cfg: &'static LofiCfg,
    eighth: f64, // seconds
    next_step: f64,
    step: u64,
    note: i32,
}

// ---------------------------------------------------------------- rain

/// Rain on a window: a soft pink-noise wash plus thousands of tiny noise "taps" a second.
/// No tones anywhere: real rain is all impacts.
struct Rain {
    heavy: bool,
    level: f32,
    wash: [Bed; 2],
    room: Bed,
    next: [f64; 3], // fine drops, medium drops, close taps on the glass
}
impl Rain {
    fn new(sr: f32, heavy: bool, level: f32, now: f64, rng: &mut Rng) -> Self {
        let wash = || {
            Bed::new(
                Noise::Pink,
                if heavy { 0.5 } else { 0.3 },
                vec![
                    Biquad::highpass(sr, 350.0, 0.7),
                    Biquad::lowpass(sr, 6500.0, 0.7),
                ],
            )
        };
        Rain {
            heavy,
            level,
            wash: [wash(), wash()],
            room: Bed::new(
                Noise::Brown,
                if heavy { 0.2 } else { 0.08 },
                vec![Biquad::lowpass(sr, 260.0, 0.7)],
            ),
            next: [
                now + rng.exp_wait(100.0),
                now + rng.exp_wait(10.0),
                now + rng.exp_wait(1.0),
            ],
        }
    }
    fn rates(&self) -> [f32; 3] {
        if self.heavy {
            [1800.0, 200.0, 10.0]
        } else {
            [650.0, 60.0, 4.0]
        }
    }
}

// ---------------------------------------------------------------- stations

enum Kind {
    Lofi,
    Rain,
    Storm {
        quiet: f64,
        next_check: f64,
    },
    Forest {
        next_check: f64,
    },
    /// owls that answer each other, over crickets
    Night {
        next_call: f64,
        crickets: [f64; 3],
    },
    Wind,
    Fire {
        next_check: f64,
    },
    /// the alarm chime (not listed with the stations)
    Alarm {
        next: f64,
    },
}

pub struct Station {
    sr: f32,
    rng: Rng,
    t: f64, // seconds since start
    dt: f64,
    kind: Kind,
    beds: Vec<Bed>,
    lofi: Option<Lofi>,
    rain: Option<Rain>,
    voices: Vec<Voice>,
    tone: [Biquad; 2],
    gain: f32,
    level: f32, // evens out loudness between stations
    gain_target: f32,
    gain_step: f32,
}

impl Station {
    pub fn new(id: &str, sample_rate: u32, seed: u64) -> Option<Self> {
        let sr = sample_rate as f32;
        let mut rng = Rng::new(seed);
        let mut beds = Vec::new();
        let mut lofi = None;
        let mut rain = None;
        let mut tone_hz = 20000.0;
        let kind = match id {
            "lofi" | "lofi-night" | "lofi-rain" | "lofi-cafe" | "lofi-coast" | "lofi-hiphop" => {
                let cfg: &'static LofiCfg = match id {
                    "lofi-night" => &NIGHT,
                    "lofi-cafe" => &CAFE,
                    "lofi-coast" => &COAST,
                    "lofi-hiphop" => &HIPHOP,
                    _ => &DAY,
                };
                tone_hz = cfg.tone;
                lofi = Some(Lofi {
                    cfg,
                    eighth: 60.0 / cfg.bpm as f64 / 2.0,
                    next_step: 0.1,
                    step: 0,
                    note: 4,
                });
                if id == "lofi-rain" {
                    rain = Some(Rain::new(sr, false, 0.75, 0.0, &mut rng));
                }
                if cfg.band == Band::Guitar {
                    // waves: each comes in low, breaks, and draws back over the sand a moment later
                    beds.push(
                        Bed::new(
                            Noise::Pink,
                            0.030,
                            vec![
                                Biquad::highpass(sr, 170.0, 0.7),
                                Biquad::lowpass(sr, 1500.0, 0.7),
                            ],
                        )
                        .swell(Lfo::new(sr, 0.083, 4.7), 0.060),
                    );
                    beds.push(
                        Bed::new(Noise::White, 0.0, vec![Biquad::bandpass(sr, 2600.0, 0.5)])
                            .swell(Lfo::new(sr, 0.083, 4.0), 0.026),
                    );
                    beds.push(
                        Bed::new(Noise::Pink, 0.010, vec![Biquad::bandpass(sr, 800.0, 0.5)])
                            .swell(Lfo::new(sr, 0.052, 1.0), 0.028),
                    );
                }
                if cfg.band == Band::Beat {
                    // the record under it all: hardly there, and it breathes with the turning
                    beds.push(
                        Bed::new(
                            Noise::Pink,
                            0.007,
                            vec![
                                Biquad::highpass(sr, 500.0, 0.7),
                                Biquad::lowpass(sr, 3200.0, 0.7),
                            ],
                        )
                        .swell(Lfo::new(sr, 0.55, 0.0), 0.002),
                    );
                }
                if cfg.band == Band::Trio {
                    // the room: low voices nobody can make out, coming and going
                    beds.push(
                        Bed::new(Noise::Pink, 0.03, vec![Biquad::bandpass(sr, 420.0, 0.8)])
                            .swell(Lfo::new(sr, 0.11, 0.0), 0.014),
                    );
                    beds.push(
                        Bed::new(Noise::Pink, 0.012, vec![Biquad::bandpass(sr, 1100.0, 1.2)])
                            .swell(Lfo::new(sr, 0.37, 2.1), 0.009),
                    );
                }
                Kind::Lofi
            }
            "rain" => {
                rain = Some(Rain::new(sr, false, 1.0, 0.0, &mut rng));
                Kind::Rain
            }
            "storm" => {
                rain = Some(Rain::new(sr, true, 1.0, 0.0, &mut rng));
                Kind::Storm {
                    quiet: 0.0,
                    next_check: 1.0,
                }
            }
            "wind" => {
                beds.push(
                    Bed::new(Noise::Brown, 0.28, vec![Biquad::lowpass(sr, 480.0, 0.7)])
                        .swell(Lfo::new(sr, 0.06, 0.0), 0.14),
                );
                beds.push(
                    Bed::new(Noise::White, 0.045, vec![Biquad::bandpass(sr, 650.0, 0.45)])
                        .swell(Lfo::new(sr, 0.09, 1.3), 0.03),
                );
                Kind::Wind
            }
            "forest" => {
                beds.push(
                    Bed::new(Noise::Pink, 0.05, vec![Biquad::bandpass(sr, 1900.0, 0.4)])
                        .swell(Lfo::new(sr, 0.07, 0.0), 0.035),
                );
                beds.push(Bed::new(
                    Noise::White,
                    0.03,
                    vec![Biquad::bandpass(sr, 1100.0, 0.7)],
                ));
                beds.push(
                    Bed::new(Noise::Brown, 0.12, vec![Biquad::bandpass(sr, 420.0, 0.9)])
                        .swell(Lfo::new(sr, 0.6, 0.5), 0.04),
                );
                Kind::Forest { next_check: 0.3 }
            }
            "night-forest" => {
                // wind high in the trees, leaves close by, and the dark, still air under them
                beds.push(
                    Bed::new(Noise::Brown, 0.20, vec![Biquad::lowpass(sr, 360.0, 0.7)])
                        .swell(Lfo::new(sr, 0.045, 0.0), 0.12),
                );
                beds.push(
                    Bed::new(Noise::Pink, 0.022, vec![Biquad::bandpass(sr, 1500.0, 0.45)])
                        .swell(Lfo::new(sr, 0.061, 1.4), 0.017),
                );
                Kind::Night {
                    next_call: 2.2,
                    crickets: [0.4, 0.7, 1.1],
                }
            }
            "alarm" => Kind::Alarm { next: 0.15 },
            "fire" => {
                beds.push(Bed::new(
                    Noise::Brown,
                    0.45,
                    vec![Biquad::lowpass(sr, 380.0, 0.7)],
                ));
                beds.push(Bed::new(
                    Noise::White,
                    0.012,
                    vec![Biquad::bandpass(sr, 900.0, 0.5)],
                ));
                Kind::Fire { next_check: 0.05 }
            }
            _ => return None,
        };
        Some(Station {
            sr,
            rng,
            t: 0.0,
            dt: 1.0 / sr as f64,
            kind,
            beds,
            lofi,
            rain,
            voices: Vec::with_capacity(64),
            tone: [Biquad::lowpass(sr, tone_hz, 0.707); 2],
            gain: 0.0,
            level: match id {
                "lofi" => 1.6,
                "lofi-night" => 1.8,
                "lofi-rain" => 1.3,
                "lofi-cafe" => 1.7,
                "lofi-coast" => 1.7,
                "lofi-hiphop" => 1.25,
                "night-forest" => 1.5,
                "rain" => 1.5,
                "storm" => 0.9,
                "forest" => 1.6,
                "fire" => 0.8,
                _ => 1.0,
            },
            gain_target: 1.0,
            gain_step: 1.0 / (if id == "alarm" { 0.05 } else { 1.5 } * sr), // 1.5 s fade in (the alarm starts at once)
        })
    }

    /// Start fading out; `finished()` turns true once silent
    pub fn fade_out(&mut self, secs: f32) {
        self.gain_target = 0.0;
        self.gain_step = self.gain.max(0.01) / (secs * self.sr);
    }
    pub fn finished(&self) -> bool {
        self.gain_target == 0.0 && self.gain <= 0.0
    }
    #[cfg(test)]
    pub fn active_voices(&self) -> usize {
        self.voices.len()
    }

    fn add(&mut self, v: Voice) {
        if self.voices.len() < 400 {
            self.voices.push(v);
        }
    }

    // ----- instruments
    fn key(&mut self, delay: f32, midi: f32, dur: f32, vel: f32) {
        let wobble = (self.t as f32 * 2.0 * PI * 0.35).sin() * 7.0 + self.rng.range(-4.0, 4.0);
        let f = mtof(midi) * 2f32.powf(wobble / 1200.0);
        let sr = self.sr;
        let v = Voice::new(
            sr,
            Shape::Key {
                ph1: 0.0,
                ph2: 0.0,
                inc: 2.0 * PI * f / sr,
            },
            Bus::Music,
            delay,
            0.012,
            dur,
            vel * 0.85,
            self.rng.range(-0.25, 0.25),
        )
        .two_stage(sr, 0.3, 0.18);
        self.add(v);
    }
    /// A string plucked a little way from its middle. `vel` is how hard
    fn pluck(&mut self, delay: f32, midi: f32, dur: f32, vel: f32) {
        let sr = self.sr;
        let f = mtof(midi) * 2f32.powf(self.rng.range(-3.0, 3.0) / 1200.0);
        let (mut inc, mut amp, mut fall) = ([0.0; 6], [0.0; 6], [1.0; 6]);
        for k in 0..6 {
            let n = (k + 1) as f32;
            inc[k] = 2.0 * PI * f * n * (1.0 + 0.00012 * n * n).sqrt() / sr;
            // where it is plucked decides which partials sound; a harder pluck is brighter
            amp[k] = (n * PI * 0.31).sin().abs() / n.powf(1.55 - vel * 2.0);
            fall[k] = (-(0.35 + 0.9 * k as f32) * (f / 220.0).sqrt() / sr).exp();
        }
        let pan = self.rng.range(-0.3, 0.3);
        self.add(Voice::new(
            sr,
            Shape::Pluck {
                ph: [0.0; 6],
                inc,
                amp,
                fall,
            },
            Bus::Music,
            delay,
            0.003,
            dur,
            vel,
            pan,
        ));
        // the finger leaving the string
        self.burst(
            Bus::Music,
            delay,
            0.018,
            vel * 0.16,
            Biquad::bandpass(sr, 1400.0, 0.9),
            pan,
        );
    }
    fn bass(&mut self, delay: f32, midi: f32, dur: f32) {
        let sr = self.sr;
        let v = Voice::new(
            sr,
            Shape::Bass {
                ph: 0.0,
                inc: 2.0 * PI * mtof(midi) / sr,
            },
            Bus::Music,
            delay,
            0.02,
            dur,
            0.32 * 0.85,
            0.0,
        )
        .two_stage(sr, 0.37, 0.12);
        self.add(v);
    }
    fn kick(&mut self, delay: f32) {
        let sr = self.sr;
        let drop = (-1.0 / (0.04 * sr)).exp();
        self.add(Voice::new(
            sr,
            Shape::Kick {
                ph: 0.0,
                f: 115.0,
                f_end: 42.0,
                drop,
            },
            Bus::Music,
            delay,
            0.001,
            0.34,
            0.55 * 0.7,
            0.0,
        ));
    }
    #[allow(clippy::too_many_arguments)]
    fn burst(&mut self, bus: Bus, delay: f32, dur: f32, gain: f32, filt: Biquad, pan: f32) {
        let sr = self.sr;
        self.add(Voice::new(
            sr,
            Shape::Burst { filt },
            bus,
            delay,
            0.0005,
            dur,
            gain,
            pan,
        ));
    }

    // ----- sequencers
    fn lofi_step(&mut self) {
        let Some(lf) = self.lofi.as_mut() else { return };
        let cfg = lf.cfg;
        let i = lf.step;
        lf.step += 1;
        let eighth = lf.eighth as f32;
        let s = (i % 8) as u32;
        let b = (i / 8) as usize;
        let (root, chord) = cfg.progs[(b / 4) % 2][b % 4];
        let st = if s % 2 == 1 { eighth * cfg.swing } else { 0.0 };
        let sr = self.sr;
        let mut melody_note = None;
        let r = &mut self.rng;
        let (r1, r2, r3, r4, r5) = (r.f(), r.f(), r.f(), r.f(), r.f());
        if cfg.band == Band::Guitar {
            return self.guitar_step(cfg, b, s, st, eighth, root, &chord, [r1, r2, r3, r4]);
        }
        if cfg.band == Band::Beat {
            return self.beat_step(cfg, b, s, eighth, root, &chord, [r1, r2, r3, r4]);
        }
        if cfg.band == Band::Trio {
            let next_root = cfg.progs[((b + 1) / 4) % 2][(b + 1) % 4].0;
            return self.trio_step(
                cfg,
                s,
                st,
                eighth,
                root,
                next_root,
                &chord,
                [r1, r2, r3, r4],
            );
        }
        if s.is_multiple_of(2) && r4 < 0.2 {
            let Some(lf) = self.lofi.as_mut() else { return };
            lf.note = (lf.note + (self.rng.range(-2.0, 2.0)).round() as i32)
                .clamp(0, cfg.melody.len() as i32 - 1);
            melody_note = Some(cfg.melody[lf.note as usize]);
        }
        if s == 0 {
            for (k, m) in chord.iter().enumerate() {
                self.key(k as f32 * 0.022, *m, eighth * cfg.key_len, 0.075);
            }
            self.bass(0.0, root, eighth * 3.0);
        }
        if s == 4 && r1 < 0.6 {
            for (k, m) in chord[1..].iter().enumerate() {
                self.key(k as f32 * 0.03, *m, eighth * 3.5, 0.045);
            }
        }
        if s == 5 {
            self.bass(st, root + if r2 < 0.5 { 7.0 } else { 12.0 }, eighth * 2.0);
        }
        if s == 0 || s == 3 || (s == 5 && r3 < 0.35) {
            self.kick(st);
        }
        if s == 2 || s == 6 {
            self.burst(
                Bus::Music,
                0.0,
                0.18,
                cfg.snare_gain * 0.7,
                Biquad::bandpass(sr, cfg.snare, 0.8),
                0.05,
            );
            self.burst(
                Bus::Music,
                0.0,
                0.08,
                0.12 * 0.7,
                Biquad::lowpass(sr, 400.0, 0.7),
                0.0,
            );
        }
        let (hd, hg) = if s % 2 == 1 {
            (0.03, 0.028)
        } else {
            (0.045, 0.04)
        };
        self.burst(
            Bus::Music,
            st,
            hd,
            hg * cfg.hats * 0.7,
            Biquad::highpass(sr, 8000.0, 0.7),
            0.2,
        );
        if let Some(m) = melody_note {
            self.key(st, m, eighth * 4.0, 0.05);
        }
        // the odd soft, muffled vinyl pop (no constant hiss)
        if r5 < 0.08 {
            let d = self.rng.range(0.0, eighth);
            let (dur, g, f) = (
                self.rng.range(0.002, 0.004),
                self.rng.range(0.006, 0.015),
                self.rng.range(900.0, 2200.0),
            );
            let pan = self.rng.range(-0.6, 0.6);
            self.burst(Bus::Dry, d, dur, g, Biquad::bandpass(sr, f, 0.7), pan);
        }
    }

    /// One eighth note of the guitar (`Band::Guitar`): the thumb on one and three, the fingers
    /// walking over the chord between them. `b` is the bar; the rest as in `trio_step`.
    #[allow(clippy::too_many_arguments)]
    fn guitar_step(
        &mut self,
        cfg: &'static LofiCfg,
        b: usize,
        s: u32,
        st: f32,
        eighth: f32,
        root: f32,
        chord: &[f32; 4],
        r: [f32; 4],
    ) {
        let sr = self.sr;
        let late = st + self.rng.range(0.0, 0.014); // no two notes quite in time
                                                    // two ways to pick a bar, turn about; None: that string rests
        const PICK: [[Option<usize>; 8]; 2] = [
            [
                Some(2),
                Some(1),
                Some(3),
                Some(2),
                None,
                Some(1),
                Some(3),
                Some(1),
            ],
            [
                Some(3),
                None,
                Some(2),
                Some(1),
                Some(3),
                Some(2),
                None,
                Some(2),
            ],
        ];
        if s == 0 {
            self.bass(0.0, root, eighth * 3.2);
            self.pluck(0.0, root + 12.0, eighth * 6.0, 0.10);
            if b.is_multiple_of(4) {
                // the first bar of a line starts with the whole chord, drawn across the strings
                for (k, m) in chord.iter().enumerate() {
                    self.pluck(
                        0.03 + k as f32 * 0.034,
                        *m,
                        eighth * cfg.key_len * 1.6,
                        0.065,
                    );
                }
            }
        }
        if s == 4 {
            self.pluck(late, root + 19.0, eighth * 4.0, 0.075);
            self.bass(0.0, root + if r[0] < 0.4 { 7.0 } else { 0.0 }, eighth * 2.4);
        }
        if let Some(k) = PICK[b % 2][s as usize] {
            if !(s == 0 && b.is_multiple_of(4)) && r[1] < 0.9 {
                let vel = 0.062 + 0.02 * r[2] + if s.is_multiple_of(4) { 0.012 } else { 0.0 };
                self.pluck(late, chord[k], eighth * cfg.key_len, vel);
            }
        }
        // a line above it, now and then
        if r[3] < 0.17 && s != 0 {
            let Some(lf) = self.lofi.as_mut() else { return };
            lf.note = (lf.note + self.rng.range(-2.2, 2.2).round() as i32)
                .clamp(0, cfg.melody.len() as i32 - 1);
            let m = cfg.melody[lf.note as usize];
            self.pluck(late, m, eighth * 5.0, 0.07);
        }
        if s == 0 || (s == 5 && r[2] < 0.45) {
            self.kick(st);
        }
        if s == 2 || s == 6 {
            let f = Biquad::bandpass(sr, cfg.snare, 0.9);
            self.burst(Bus::Music, 0.012, 0.13, cfg.snare_gain, f, 0.08);
        }
        let loud = if s % 2 == 1 { 0.034 } else { 0.018 };
        let shaker = Biquad::bandpass(sr, 6200.0, 0.8);
        self.burst(Bus::Music, st, 0.06, loud * cfg.hats, shaker, -0.25);
    }

    /// One eighth note of the hip hop beat (`Band::Beat`). It is counted in sixteenths, and every
    /// second one of those comes late: that is what makes it lean back. `b` is the bar.
    #[allow(clippy::too_many_arguments)]
    fn beat_step(
        &mut self,
        cfg: &'static LofiCfg,
        b: usize,
        s: u32,
        eighth: f32,
        root: f32,
        chord: &[f32; 4],
        r: [f32; 4],
    ) {
        // where things fall in a bar of sixteen; the second row is played in every other bar
        const KICK: [&[u32]; 2] = [&[0, 7, 10], &[0, 3, 10, 15]];
        const CHOP: [&[(u32, f32)]; 2] = [
            &[(0, 2.4), (3, 0.9), (6, 1.6), (11, 2.2)], // when, and for how many eighths
            &[(0, 1.4), (4, 1.0), (7, 2.6), (14, 0.9)],
        ];
        let sr = self.sr;
        let odd = b % 2;
        let quiet = b % 8 == 7; // the last bar before it starts again leaves some room
        for half in 0..2u32 {
            let at = s * 2 + half;
            let delay = half as f32 * eighth * 0.5 * (1.0 + cfg.swing);
            if KICK[odd].contains(&at) && !(quiet && at > 8) {
                self.kick(delay);
                self.burst(
                    Bus::Music,
                    delay,
                    0.02,
                    0.10,
                    Biquad::lowpass(sr, 900.0, 0.7),
                    0.0,
                ); // the beater
                let note = match at {
                    10 => root + if r[0] < 0.5 { 7.0 } else { 0.0 },
                    15 => root + 2.0,
                    _ => root,
                };
                self.bass(delay, note, eighth * if at == 0 { 3.0 } else { 1.7 });
            }
            for &(when, long) in CHOP[odd] {
                if when != at || (quiet && at > 4) {
                    continue;
                }
                let vel = if at == 0 { 0.080 } else { 0.058 };
                for (k, m) in chord.iter().enumerate() {
                    // the later pieces come from the top of the chord, as if the record was cut there
                    if at > 5 && k == 0 {
                        continue;
                    }
                    self.key(
                        delay + k as f32 * 0.006,
                        *m,
                        eighth * long * cfg.key_len,
                        vel,
                    );
                }
            }
            // hats: all the eighths, now and then a sixteenth between them
            let soft = [0.040, 0.020][half as usize];
            if half == 0 || r[1] < 0.22 {
                let f = Biquad::highpass(sr, 7200.0, 0.7);
                let open = if at == 14 && odd == 1 { 0.16 } else { 0.035 };
                self.burst(Bus::Music, delay, open, soft * cfg.hats, f, 0.22);
            }
        }
        if s == 2 || s == 6 {
            // a snare a hair late: its body, its wires, and the room
            let late = 0.014;
            let f = Biquad::bandpass(sr, cfg.snare, 0.7);
            self.burst(Bus::Music, late, 0.17, cfg.snare_gain * 0.8, f, 0.03);
            self.burst(
                Bus::Music,
                late,
                0.09,
                0.24,
                Biquad::bandpass(sr, 210.0, 1.2),
                0.0,
            );
            let room = Biquad::bandpass(sr, 900.0, 0.5);
            self.burst(Bus::Music, late + 0.035, 0.34, 0.035, room, -0.3);
        }
        if s == 7 && r[2] < 0.35 {
            let f = Biquad::bandpass(sr, cfg.snare * 1.3, 0.9);
            self.burst(Bus::Music, eighth * 0.62, 0.06, 0.05, f, -0.1); // a ghost of it
        }
        // a few notes over the second half of a line, always from the same five
        if b % 4 >= 2 && s % 2 == 1 && r[3] < 0.42 && !quiet {
            let step = self.rng.range(-1.6, 1.6).round() as i32;
            let Some(lf) = self.lofi.as_mut() else { return };
            lf.note = (lf.note + step).clamp(0, cfg.melody.len() as i32 - 1);
            let m = cfg.melody[lf.note as usize];
            self.key(eighth * cfg.swing * 0.5, m, eighth * 3.4, 0.052);
        }
        if self.rng.f() < 0.30 {
            let (d, dur, g, f, pan) = (
                self.rng.range(0.0, eighth),
                self.rng.range(0.001, 0.003),
                self.rng.range(0.008, 0.022),
                self.rng.range(1200.0, 3400.0),
                self.rng.range(-0.7, 0.7),
            );
            self.burst(Bus::Dry, d, dur, g, Biquad::bandpass(sr, f, 0.8), pan);
        }
    }

    /// One eighth note of the jazz trio (`Band::Trio`). `s` is its place in the bar, `st` how
    /// late the swing makes it, `r` four random numbers for this step.
    #[allow(clippy::too_many_arguments)]
    fn trio_step(
        &mut self,
        cfg: &'static LofiCfg,
        s: u32,
        st: f32,
        eighth: f32,
        root: f32,
        next_root: f32,
        chord: &[f32; 4],
        r: [f32; 4],
    ) {
        let sr = self.sr;
        // bass: root, a chord note, the fifth, then a half step from where it is going
        if s.is_multiple_of(2) {
            let third = chord[0] - 12.0 * ((chord[0] - root) / 12.0).floor();
            let note = match s {
                0 => root,
                2 => third,
                4 => root + 7.0,
                _ => next_root + if r[0] < 0.5 { 1.0 } else { -1.0 },
            };
            self.bass(0.0, note, eighth * 1.9);
        }
        // piano: short chords, on the beat in one bar out of three, pushed off it in the others
        let stab = match s {
            0 => r[1] < 0.35,
            1 => r[1] < 0.5,
            3 | 5 => r[1] < 0.3,
            6 => r[1] < 0.18,
            _ => false,
        };
        if stab {
            for (k, m) in chord.iter().enumerate() {
                self.key(st + k as f32 * 0.008, *m, eighth * cfg.key_len, 0.055);
            }
        }
        // ride cymbal: one, two-and, three, four-and
        if matches!(s, 0 | 2 | 3 | 4 | 6 | 7) {
            let loud = if s.is_multiple_of(4) { 0.022 } else { 0.03 };
            self.burst(
                Bus::Music,
                st,
                0.16,
                loud * cfg.hats,
                Biquad::bandpass(sr, 7200.0, 0.9),
                0.3,
            );
        }
        // brushes: a soft sweep across the bar, and a tap on two and four
        if s.is_multiple_of(4) {
            self.burst(
                Bus::Music,
                0.0,
                eighth * 2.6,
                0.02,
                Biquad::bandpass(sr, 3200.0, 0.5),
                -0.2,
            );
        }
        if s == 2 || s == 6 {
            self.burst(
                Bus::Music,
                0.0,
                0.12,
                cfg.snare_gain * 0.7,
                Biquad::bandpass(sr, cfg.snare, 0.7),
                -0.1,
            );
        }
        if s == 0 || (s == 5 && r[2] < 0.25) {
            self.kick(st);
        }
        // the piano's right hand
        if r[3] < 0.22 {
            let Some(lf) = self.lofi.as_mut() else { return };
            lf.note = (lf.note + self.rng.range(-2.4, 2.4).round() as i32)
                .clamp(0, cfg.melody.len() as i32 - 1);
            let m = cfg.melody[lf.note as usize];
            self.key(st, m, eighth * 2.2, 0.045);
        }
        // now and then, a cup on its saucer
        if r[2] > 0.985 {
            let (f, pan) = (self.rng.range(4200.0, 6400.0), self.rng.range(-0.8, 0.8));
            for (at, g) in [(0.0, 0.05), (0.07, 0.03)] {
                self.burst(Bus::Dry, at, 0.05, g, Biquad::bandpass(sr, f, 30.0), pan);
            }
        }
    }

    fn rain_events(&mut self) {
        let Some(rain) = self.rain.as_ref() else {
            return;
        };
        let rates = rain.rates();
        let level = rain.level;
        let sr = self.sr;
        for (class, rate) in rates.iter().enumerate() {
            while self.rain.as_ref().is_some_and(|r| r.next[class] <= self.t) {
                let wait = self.rng.exp_wait(*rate);
                if let Some(r) = self.rain.as_mut() {
                    r.next[class] += wait;
                }
                let r = &mut self.rng;
                // mostly tiny drops, the odd big one (heavy-tailed sizes, like real rain)
                let size = (0.05 * r.f().max(1e-4).powf(-1.0 / 1.7)).min(1.0);
                let pan = r.range(-0.9, 0.9);
                let (f, q, tau, amp) = match class {
                    0 => (
                        r.range(2500.0, 7000.0),
                        r.range(1.0, 2.0),
                        r.range(0.0004, 0.0012),
                        size * 0.9,
                    ),
                    1 => (
                        r.range(900.0, 3500.0),
                        r.range(1.5, 4.0),
                        r.range(0.0015, 0.004),
                        size * 1.4,
                    ),
                    _ => (
                        r.range(1500.0, 3000.0),
                        r.range(4.0, 7.0),
                        r.range(0.005, 0.012),
                        r.range(0.25, 0.5),
                    ),
                };
                // life = time to fall 80 dB with this time constant
                let life = tau * 9.21;
                self.burst(
                    Bus::Dry,
                    0.0,
                    life,
                    amp * level,
                    Biquad::bandpass(sr, f, q),
                    pan,
                );
            }
        }
    }

    fn thunder(&mut self) {
        let n = 3 + (self.rng.f() * 3.0) as usize;
        let size = self.rng.range(0.5, 1.0);
        let sr = self.sr;
        let mut at = 0.0;
        for k in 0..n {
            let dur = self.rng.range(2.5, 5.5);
            let att = self.rng.range(0.15, 0.6);
            let peak = size * self.rng.range(0.6, 1.0) / ((k + 1) as f32).powf(0.3);
            let filt = Biquad::lowpass(sr, self.rng.range(90.0, 220.0), 0.7);
            let pan = self.rng.range(-0.3, 0.3);
            self.add(Voice::new(
                sr,
                Shape::Thunder {
                    filt,
                    brown: Brown::default(),
                },
                Bus::Dry,
                at,
                att,
                dur,
                peak,
                pan,
            ));
            at += self.rng.range(0.25, 0.9);
        }
    }

    fn bird(&mut self) {
        let sr = self.sr;
        let pan = self.rng.range(-0.85, 0.85);
        let level = self.rng.range(0.4, 1.0);
        let kind = self.rng.f();
        let mut notes: Vec<(f32, f32, f32, f32)> = Vec::new(); // (start, f0, f1, dur)
        if kind < 0.45 {
            let n = 2 + (self.rng.f() * 4.0) as usize;
            let f = self.rng.range(3000.0, 5200.0);
            let up = self.rng.f() < 0.5;
            let mut t = 0.0;
            for _ in 0..n {
                let span = self.rng.range(600.0, 1600.0);
                notes.push((
                    t,
                    f,
                    if up { f + span } else { f - span },
                    self.rng.range(0.05, 0.08),
                ));
                t += self.rng.range(0.07, 0.12);
            }
        } else if kind < 0.75 {
            let f = self.rng.range(1800.0, 2900.0);
            let gap = self.rng.range(0.3, 0.45);
            let (a, b, c, d, e) = (
                self.rng.range(1.05, 1.2),
                self.rng.range(0.18, 0.3),
                self.rng.range(0.8, 0.95),
                self.rng.range(0.75, 0.9),
                self.rng.range(0.2, 0.35),
            );
            notes.push((0.0, f, f * a, b));
            notes.push((gap, f * c, f * d, e));
        } else {
            let n = 8 + (self.rng.f() * 7.0) as usize;
            let f = self.rng.range(4000.0, 6000.0);
            for i in 0..n {
                notes.push((i as f32 * 0.032, f, f * 0.85, 0.025));
            }
        }
        for (st, f0, f1, dur) in notes {
            let glide = (f1 / f0).powf(1.0 / (dur * sr));
            let att = (dur / 4.0).min(0.01);
            self.add(Voice::new(
                sr,
                Shape::Chirp {
                    ph: 0.0,
                    f: f0,
                    glide,
                },
                Bus::Dry,
                st,
                att,
                dur,
                0.09 * level,
                pan,
            ));
        }
    }

    /// One hoot, and the wood giving it back three times, each softer and from further round
    #[allow(clippy::too_many_arguments)]
    fn hoot(&mut self, delay: f32, f0: f32, f1: f32, dur: f32, gain: f32, pan: f32, tremble: f32) {
        const BACK: [(f32, f32, f32); 4] = [
            (0.0, 1.0, 1.0),
            (0.21, 0.20, -0.5),
            (0.43, 0.11, 0.7),
            (0.74, 0.055, -0.9),
        ];
        let sr = self.sr;
        for (late, soft, side) in BACK {
            let shape = Shape::Hoot {
                ph: 0.0,
                f: f0,
                glide: (f1 / f0).powf(1.0 / (dur * sr)),
                breath: Biquad::bandpass(sr, f0 * 1.05, 6.0),
                tremble,
            };
            let to = if late > 0.0 { side } else { pan };
            let v = Voice::new(sr, shape, Bus::Dry, delay + late, 0.0, dur, gain * soft, to);
            self.add(v.even());
        }
    }
    /// A tawny owl calls, and often another answers from further off. Returns how long it takes
    fn owls(&mut self) -> f64 {
        let side = if self.rng.f() < 0.5 { -1.0 } else { 1.0 };
        let (f, near) = (self.rng.range(690.0, 790.0), self.rng.range(0.085, 0.13));
        let pan = side * self.rng.range(0.25, 0.6);
        // "hooo", a silence, a short "hu", and the long one that starts shaking and grows still
        let rest = self.rng.range(1.5, 2.6);
        self.hoot(0.0, f * 1.02, f * 0.97, 0.85, near, pan, 0.0);
        self.hoot(0.95 + rest, f * 0.95, f * 0.94, 0.16, near * 0.6, pan, 0.0);
        self.hoot(1.45 + rest, f, f * 0.95, 1.5, near * 1.05, pan, 0.85);
        let mut end = 3.0 + rest;
        if self.rng.f() < 0.6 {
            let (other, far) = (-side * self.rng.range(0.5, 0.9), near * 0.5);
            if self.rng.f() < 0.5 {
                // the sharp "ke-wick" of the other one
                let g = self.rng.range(1050.0, 1200.0);
                self.hoot(end + 0.7, g, g * 1.25, 0.13, far * 0.7, other, 0.0);
                self.hoot(end + 0.92, g * 1.2, g * 1.75, 0.24, far * 0.8, other, 0.0);
                end += 1.4;
            } else {
                // or a bigger, lower owl, a long way off
                let g = self.rng.range(330.0, 390.0);
                for (at, long) in [(0.8, 0.5), (1.55, 0.22), (1.95, 0.7)] {
                    self.hoot(end + at, g, g * 0.94, long, far * 1.2, other, 0.0);
                }
                end += 2.8;
            }
        }
        end as f64
    }
    /// One chirp of cricket `k`: three or four short strokes of its wings
    fn cricket(&mut self, k: usize) {
        let sr = self.sr;
        let (f, pan, gain) = [
            (4150.0, -0.75, 0.011),
            (4480.0, 0.6, 0.009),
            (3900.0, 0.15, 0.005),
        ][k];
        let strokes = if self.rng.f() < 0.3 { 4 } else { 3 };
        let g = gain * self.rng.range(0.75, 1.0);
        for i in 0..strokes {
            let shape = Shape::Chirp {
                ph: 0.0,
                f,
                glide: 0.985f32.powf(1.0 / (0.022 * sr)),
            };
            let at = i as f32 * 0.036;
            self.add(Voice::new(sr, shape, Bus::Dry, at, 0.006, 0.045, g, pan));
        }
    }

    fn schedule(&mut self) {
        if let Some(lf) = &self.lofi {
            if self.t >= lf.next_step {
                let e = lf.eighth;
                if let Some(l) = self.lofi.as_mut() {
                    l.next_step += e;
                }
                self.lofi_step();
            }
        }
        if self.rain.is_some() {
            self.rain_events();
        }
        let t = self.t;
        match &mut self.kind {
            Kind::Storm { quiet, next_check } if t >= *next_check => {
                *next_check += 1.0;
                *quiet += 1.0;
                let q = *quiet;
                if q > 12.0 && self.rng.f() < 1.0 / 22.0 {
                    if let Kind::Storm { quiet, .. } = &mut self.kind {
                        *quiet = 0.0;
                    }
                    self.thunder();
                }
            }
            Kind::Forest { next_check } if t >= *next_check => {
                *next_check += 0.25;
                if self.rng.f() < 0.11 {
                    let d = self.rng.range(0.0, 0.25);
                    let before = self.voices.len();
                    self.bird();
                    for v in &mut self.voices[before..] {
                        v.delay += (d * self.sr) as u32;
                    }
                }
            }
            Kind::Night {
                next_call,
                crickets,
            } => {
                let owl = t >= *next_call;
                let mut sings = [false; 3];
                for (k, at) in crickets.iter_mut().enumerate() {
                    if t >= *at {
                        // they stop together for a while now and then, and start again one by one
                        let still = self.rng.f() < 0.03;
                        *at += if still {
                            self.rng.range(4.0, 9.0)
                        } else {
                            [0.62, 0.81, 1.07][k] * self.rng.range(0.94, 1.08)
                        } as f64;
                        sings[k] = true;
                    }
                }
                for (k, _) in sings.iter().enumerate().filter(|(_, on)| **on) {
                    self.cricket(k);
                }
                if owl {
                    let wait = self.owls() + self.rng.range(7.0, 19.0) as f64;
                    if let Kind::Night { next_call, .. } = &mut self.kind {
                        *next_call = t + wait;
                    }
                }
            }
            Kind::Fire { next_check } if t >= *next_check => {
                *next_check += 0.04;
                let r = self.rng.f();
                let sr = self.sr;
                if r < 0.16 {
                    let (d, dur, g, f, p) = (
                        self.rng.range(0.0, 0.04),
                        self.rng.range(0.004, 0.012),
                        self.rng.range(0.05, 0.22),
                        self.rng.range(1500.0, 4500.0),
                        self.rng.range(-0.7, 0.7),
                    );
                    self.burst(Bus::Dry, d, dur, g, Biquad::bandpass(sr, f, 1.5), p);
                } else if r < 0.172 {
                    let (dur, g, f, p) = (
                        self.rng.range(0.02, 0.05),
                        self.rng.range(0.25, 0.4),
                        self.rng.range(700.0, 1600.0),
                        self.rng.range(-0.5, 0.5),
                    );
                    self.burst(Bus::Dry, 0.0, dur, g, Biquad::bandpass(sr, f, 1.0), p);
                }
            }
            Kind::Alarm { next } if t >= *next => {
                // ding-ding-dong every 2.4 s, starting soft and growing louder over the first 30 s
                *next += 2.4;
                let loud = 0.35 + 0.65 * ((t / 30.0).min(1.0) as f32);
                let sr = self.sr;
                for (i, midi) in [88.0f32, 84.0, 79.0].iter().enumerate() {
                    let f = mtof(*midi);
                    let inc = [
                        2.0 * PI * f / sr,
                        2.0 * PI * f * 2.76 / sr,
                        2.0 * PI * f * 5.40 / sr,
                    ];
                    let pan = [-0.15, 0.15, 0.0][i];
                    self.add(Voice::new(
                        sr,
                        Shape::Bell { ph: [0.0; 3], inc },
                        Bus::Dry,
                        i as f32 * 0.32,
                        0.004,
                        1.9,
                        0.30 * loud,
                        pan,
                    ));
                }
            }
            _ => {}
        }
    }

    /// Next stereo frame
    #[inline]
    pub fn frame(&mut self) -> (f32, f32) {
        self.schedule();
        let (mut ml, mut mr, mut dl, mut dr) = (0.0f32, 0.0f32, 0.0f32, 0.0f32);
        let sr = self.sr;
        let mut i = 0;
        while i < self.voices.len() {
            let (l, r, done) = self.voices[i].run(&mut self.rng, sr);
            if self.voices[i].bus == Bus::Music {
                ml += l;
                mr += r;
            } else {
                dl += l;
                dr += r;
            }
            if done {
                self.voices.swap_remove(i);
            } else {
                i += 1;
            }
        }
        for b in &mut self.beds {
            let x = b.run(&mut self.rng);
            dl += x;
            dr += x;
        }
        if let Some(rain) = &mut self.rain {
            let lvl = rain.level;
            let room = rain.room.run(&mut self.rng);
            dl += (rain.wash[0].run(&mut self.rng) + room) * lvl;
            dr += (rain.wash[1].run(&mut self.rng) + room) * lvl;
        }
        let l = self.tone[0].run(ml) + dl;
        let r = self.tone[1].run(mr) + dr;
        // fade in / out
        if self.gain < self.gain_target {
            self.gain = (self.gain + self.gain_step).min(self.gain_target);
        } else if self.gain > self.gain_target {
            self.gain = (self.gain - self.gain_step).max(self.gain_target);
        }
        self.t += self.dt;
        let g = self.gain * self.level;
        (soft_clip(l * g), soft_clip(r * g))
    }
}

/// Leaves normal levels untouched and rounds off rare peaks instead of letting them crackle
#[inline]
fn soft_clip(x: f32) -> f32 {
    let a = x.abs();
    if a <= 0.6 {
        x
    } else {
        let over = (a - 0.6) / 0.4;
        x.signum() * (0.6 + 0.4 * over / (1.0 + over * over).sqrt())
    }
}

// ---------------------------------------------------------------- tests

#[cfg(test)]
mod tests {
    use super::*;

    fn render(id: &str, secs: f32) -> (Vec<f32>, Vec<f32>) {
        let sr = 48000;
        let mut st = Station::new(id, sr, 42).unwrap();
        let n = (secs * sr as f32) as usize;
        let (mut l, mut r) = (Vec::with_capacity(n), Vec::with_capacity(n));
        for _ in 0..n {
            let (a, b) = st.frame();
            l.push(a);
            r.push(b);
        }
        (l, r)
    }
    fn rms(x: &[f32]) -> f32 {
        (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt()
    }

    #[test]
    fn every_station_makes_clean_sound() {
        for (id, _, _) in STATIONS {
            let (l, r) = render(id, 12.0);
            let tail = &l[48000 * 3..]; // after the fade-in
            let level = rms(tail);
            let peak = l.iter().chain(r.iter()).fold(0.0f32, |m, v| m.max(v.abs()));
            assert!(
                l.iter().chain(r.iter()).all(|v| v.is_finite()),
                "{id}: not a number in output"
            );
            assert!(level > 0.01, "{id}: too quiet ({level})");
            assert!(peak <= 1.0, "{id}: clips ({peak})");
            println!("{id:12} level {level:.3}  peak {peak:.3}");
        }
    }

    /// The stations of music sit at about the same loudness, so changing station never jumps
    #[test]
    fn lofi_stations_are_equally_loud() {
        let loud: Vec<(&str, f32)> = STATIONS
            .iter()
            .filter(|(id, _, _)| id.starts_with("lofi"))
            .map(|(id, _, _)| (*id, rms(&render(id, 30.0).0[48000 * 3..])))
            .collect();
        let mid = loud.iter().map(|(_, v)| v).sum::<f32>() / loud.len() as f32;
        for (id, v) in &loud {
            assert!(
                (0.6..1.6).contains(&(v / mid)),
                "{id}: {v:.3}, mean {mid:.3}"
            );
        }
    }

    #[test]
    fn fade_out_finishes() {
        let mut st = Station::new("lofi", 48000, 1).unwrap();
        for _ in 0..48000 {
            st.frame();
        }
        st.fade_out(0.5);
        let mut n = 0;
        while !st.finished() {
            st.frame();
            n += 1;
            assert!(n < 48000, "fade-out never finished");
        }
    }

    #[test]
    fn alarm_rings_clean_and_grows() {
        let (l, _) = render("alarm", 34.0);
        let rms = |a: &[f32]| (a.iter().map(|x| x * x).sum::<f32>() / a.len() as f32).sqrt();
        let early = rms(&l[..48000 * 5]);
        let late = rms(&l[48000 * 29..]);
        let peak = l.iter().fold(0.0f32, |m, x| m.max(x.abs()));
        assert!(early > 0.005, "alarm is silent ({early})");
        assert!(
            late > early * 1.5,
            "alarm doesn't grow louder ({early} -> {late})"
        );
        assert!(
            peak < 0.98 && l.iter().all(|x| x.is_finite()),
            "alarm clips ({peak})"
        );
    }

    #[test]
    fn voices_do_not_pile_up() {
        for id in [
            "lofi-rain",
            "lofi-cafe",
            "lofi-coast",
            "lofi-hiphop",
            "storm",
            "fire",
            "forest",
            "night-forest",
        ] {
            let mut st = Station::new(id, 48000, 7).unwrap();
            let mut most = 0;
            for _ in 0..(48000 * 40) {
                st.frame();
                most = most.max(st.active_voices());
            }
            assert!(most < 120, "{id}: {most} voices at once");
            println!("{id:10} at most {most} voices at once");
        }
    }

    /// The night forest: an owl is heard in the first seconds, its note is a clear one where a
    /// tawny owl's is, and it is quiet again between the calls
    #[test]
    fn owls_call_in_the_night_forest() {
        let (l, r) = render("night-forest", 14.0);
        let x: Vec<f32> = l.iter().zip(&r).map(|(a, b)| a + b).collect();
        let near = |from: f32, f0: f64, f1: f64| {
            // the strongest tone between f0 and f1 in a third of a second, against all of the sound
            let a = &x[(from * 48000.0) as usize..][..16000];
            let (mut best, mut at) = (0.0f64, 0.0f64);
            let mut f = f0;
            while f < f1 {
                let w = 2.0 * std::f64::consts::PI * f / 48000.0;
                let (mut re, mut im) = (0.0, 0.0);
                for (i, s) in a.iter().enumerate() {
                    re += *s as f64 * (w * i as f64).cos();
                    im += *s as f64 * (w * i as f64).sin();
                }
                let p = (re * re + im * im).sqrt() * 2.0 / a.len() as f64;
                if p > best {
                    (best, at) = (p, f);
                }
                f += 3.0;
            }
            (best, at)
        };
        let (call, f) = near(2.45, 600.0, 900.0);
        let (still, _) = near(1.2, 600.0, 900.0);
        println!("owl: {call:.4} at {f:.0} Hz, before it {still:.4}");
        assert!((660.0..820.0).contains(&f), "an owl at {f} Hz");
        assert!(
            call > still * 6.0,
            "the owl is lost in the wind: {call} and {still}"
        );
    }

    /// Rain must be noisy and impulsive (drops), not tonal: no narrow spectral peaks.
    #[test]
    fn rain_is_noise_not_tones() {
        let (l, _) = render("rain", 8.0);
        let x = &l[48000 * 2..];
        // kurtosis > 3 means "spiky" (impacts), like real rain; steady noise is 3
        let m = x.iter().sum::<f32>() / x.len() as f32;
        let v = x.iter().map(|a| (a - m).powi(2)).sum::<f32>() / x.len() as f32;
        let k = x.iter().map(|a| (a - m).powi(4)).sum::<f32>() / x.len() as f32 / (v * v);
        // tonal check: energy in the strongest 50 Hz band vs the average band, 500 Hz - 8 kHz
        let n = 4096;
        let mut bands = vec![0f64; 160];
        let mut frames = 0;
        for chunk in x.chunks_exact(n).take(40) {
            frames += 1;
            for (bi, band) in bands.iter_mut().enumerate() {
                let f = 500.0 + bi as f64 * 47.0;
                let w = 2.0 * std::f64::consts::PI * f / 48000.0;
                let (mut re, mut im) = (0.0, 0.0);
                for (i, s) in chunk.iter().enumerate() {
                    let hann = 0.5 - 0.5 * (2.0 * std::f64::consts::PI * i as f64 / n as f64).cos();
                    re += *s as f64 * hann * (w * i as f64).cos();
                    im += *s as f64 * hann * (w * i as f64).sin();
                }
                *band += re * re + im * im;
            }
        }
        let mut peak_db = 0.0f64;
        for i in 6..bands.len() - 6 {
            let around: f64 = (i - 6..=i + 6)
                .filter(|&j| j != i)
                .map(|j| bands[j])
                .sum::<f64>()
                / 12.0;
            peak_db = peak_db.max(10.0 * (bands[i] / around).log10());
        }
        println!("rain: kurtosis {k:.1}, biggest narrow peak {peak_db:.1} dB above its neighbours ({frames} frames)");
        assert!(k > 3.5, "rain should be made of impacts (kurtosis {k})");
        assert!(
            peak_db < 3.0,
            "rain should not have tones ({peak_db:.1} dB peak)"
        );
    }

    /// Writes a 30-second preview of every station as WAV, for listening. Run with --ignored.
    #[test]
    #[ignore]
    fn render_previews() {
        let dir = std::env::var("PREVIEW_DIR").unwrap_or_else(|_| "/tmp/previews".into());
        std::fs::create_dir_all(&dir).unwrap();
        for (id, _, _) in STATIONS {
            let (l, r) = render(id, 30.0);
            let mut pcm = Vec::with_capacity(l.len() * 4);
            for (a, b) in l.iter().zip(r.iter()) {
                pcm.extend_from_slice(&((a * 0.6 * 32767.0) as i16).to_le_bytes());
                pcm.extend_from_slice(&((b * 0.6 * 32767.0) as i16).to_le_bytes());
            }
            let mut w = Vec::new();
            w.extend_from_slice(b"RIFF");
            w.extend_from_slice(&(36 + pcm.len() as u32).to_le_bytes());
            w.extend_from_slice(b"WAVEfmt ");
            w.extend_from_slice(&16u32.to_le_bytes());
            w.extend_from_slice(&1u16.to_le_bytes());
            w.extend_from_slice(&2u16.to_le_bytes());
            w.extend_from_slice(&48000u32.to_le_bytes());
            w.extend_from_slice(&(48000u32 * 4).to_le_bytes());
            w.extend_from_slice(&4u16.to_le_bytes());
            w.extend_from_slice(&16u16.to_le_bytes());
            w.extend_from_slice(b"data");
            w.extend_from_slice(&(pcm.len() as u32).to_le_bytes());
            w.extend_from_slice(&pcm);
            std::fs::write(format!("{dir}/{id}.wav"), w).unwrap();
        }
    }
}
