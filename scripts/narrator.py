#!/usr/bin/env python3
"""Speaks the narrator's lines (web/narrator.js) and packs them into src-tauri/narrator/<voice>.pack.

Only needed when a line or a voice changes; neither the models nor this script are part of Helium.

  python3 -m venv nar && nar/bin/pip install kokoro-onnx==0.7.0 sherpa-onnx==2.0.4 soundfile
  (from github.com/thewh1teagle/kokoro-onnx/releases, model-files-v1.0: kokoro-v1.0.onnx and voices-v1.0.bin)
  (from github.com/k2-fsa/sherpa-onnx/releases, tts-models: sherpa-onnx-pocket-tts-2026-01-26, for Ivy and Violet;
   asr-models: sherpa-onnx-whisper-base.en, which listens to what they said)
  nar/bin/python scripts/narrator.py --model kokoro-v1.0.onnx --voices voices-v1.0.bin --pocket DIR --ears DIR [voice ...]

The voices are those of Kokoro-82M (Apache 2.0), as they are or two of them mixed. Ivy and Violet are spoken by Pocket TTS
(Kyutai, CC BY 4.0), which takes the sound of the voice from a sentence that Kokoro said: no recording of a person is used.
Pocket TTS draws its rhythm by chance and can slip on a word, so each of its lines is listened to and said again if it did.
A line whose words did not change keeps the sound it has.
A pack: 4 bytes, the length of the list (little endian); the list, JSON {id: [from, length, sum of the words]}; then the
sounds one after another, each an Ogg Vorbis file, mono, 24 kHz. ffmpeg makes them.
"""
import argparse, difflib, json, pathlib, re, struct, subprocess, sys
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'src-tauri' / 'narrator'
# voice of Helium -> the voices of Kokoro in it, the English it speaks, how fast, and whether Pocket TTS says the lines
WHO = {'grace': ({'af_heart': 1}, 'en-us', .93, False), 'ruby': ({'af_bella': 1}, 'en-us', .92, False),
       'willow': ({'af_nicole': 1}, 'en-us', 1.0, False), 'florence': ({'af_heart': .65, 'bf_emma': .35}, 'en-gb', .92, False),
       'ivy': ({'af_heart': 1}, 'en-us', .93, True), 'violet': ({'af_heart': .65, 'bf_emma': .35}, 'en-gb', .92, True),
       'fable': ({'bm_fable': 1}, 'en-gb', .94, False), 'george': ({'bm_george': 1}, 'en-gb', .92, False),
       'lewis': ({'bm_lewis': 1}, 'en-gb', .95, False), 'daniel': ({'bm_daniel': 1}, 'en-gb', .94, False)}
SAMPLE = ('It was a quiet sort of morning, and the kettle, as so often, had opinions of its own. '
          'Nobody asked for them. They were, however, rather good.')
TRIES = 8     # how often a line is said again before the best one is taken
LEAD = 'Right. '  # Pocket TTS swallows a short first word ("A", "And"), so it says this before the line, and it is cut off
LOUD = -20.0  # dBFS on average while speaking, so that all voices are as loud as each other
PEAK = .89
EDGE = .03    # seconds of silence left at each end


def lines():
    js = "const N=require('./web/narrator.js');console.log(JSON.stringify(N.all.map(l=>[l.id,l.text,N.sum(l.text)])))"
    return json.loads(subprocess.run(['node', '-e', js], cwd=ROOT, check=True, capture_output=True).stdout)


def read(path):
    if not path.exists():
        return {}
    b = path.read_bytes(); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n]); at = 4 + n
    return {k: (s, b[at + a:at + a + m]) for k, (a, m, s) in head.items()}


def tidy(x, rate):
    """Silence cut from both ends, the same loudness for every line, soft edges."""
    x = np.asarray(x, dtype=np.float64); loud = np.flatnonzero(np.abs(x) > .01)
    if not len(loud):
        sys.exit('a line came out silent')
    pad = int(EDGE * rate); x = x[max(0, loud[0] - pad):loud[-1] + pad]
    speech = x[np.abs(x) > .02]; x = x * (10 ** (LOUD / 20) / np.sqrt((speech ** 2).mean()))
    top = np.abs(x).max(); x = x * min(1, PEAK / top); k = np.linspace(0, 1, min(pad, len(x) // 2)); x[:len(k)] *= k; x[-len(k):] *= k[::-1]
    return x


def ogg(x, rate):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact',
                        '-c:a', 'libvorbis', '-q:a', '3', '-ar', '24000', '-f', 'ogg', '-'], input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    return p.stdout


def words(t):
    return re.sub(r"[^a-z ]", ' ', t.lower().replace("'", '').replace('10', 'ten').replace('81', 'eighty one')
                  .replace('theatre', 'theater').replace('travelled', 'traveled').replace('whether', 'weather')).split()


def wrong(text, heard):
    a, b = words(text), words(heard)
    return sum(max(q - p, k - j) for t, p, q, j, k in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if t != 'equal')


def after_lead(x, rate):
    """The sound after the first word: cut in the middle of the first real pause. None when there is none."""
    step = rate // 100; loud = np.array([np.sqrt((x[i:i + step] ** 2).mean()) for i in range(0, len(x) - step, step)]) > .012 * np.abs(x).max() / .5
    on = np.flatnonzero(loud)
    if not len(on):
        return None
    i = on[0]
    while i < min(len(loud), on[0] + 150):  # the word and its pause are over within a second and a half
        if not loud[i]:
            n = i
            while n < len(loud) and not loud[n]:
                n += 1
            if n - i >= 9:
                return x[(n - 4) * step:]
            i = n
        i += 1
    return None


class Pocket:
    """Says lines in the voice of a sample, and listens to itself."""
    def __init__(self, where, ears, sample, rate):
        import sherpa_onnx as s
        d, e = f'{where}/', f'{ears}/base.en-'
        self.tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(num_threads=1, pocket=s.OfflineTtsPocketModelConfig(
            lm_flow=d + 'lm_flow.onnx', lm_main=d + 'lm_main.onnx', encoder=d + 'encoder.onnx', decoder=d + 'decoder.onnx',
            text_conditioner=d + 'text_conditioner.onnx', vocab_json=d + 'vocab.json', token_scores_json=d + 'token_scores.json'))))
        self.ears = s.OfflineRecognizer.from_whisper(encoder=e + 'encoder.int8.onnx', decoder=e + 'decoder.int8.onnx', tokens=e + 'tokens.txt', num_threads=1, language='en')
        self.how = s.GenerationConfig(); self.how.reference_audio, self.how.reference_sample_rate, self.how.num_steps = sample, rate, 8

    def say(self, text):
        best = None
        for _ in range(TRIES):
            a = self.tts.generate(LEAD + text, self.how); x = after_lead(np.array(a.samples, dtype=np.float32), a.sample_rate)
            if x is None:
                continue
            t = self.ears.create_stream(); t.accept_waveform(a.sample_rate, x); self.ears.decode_stream(t)
            slow = len(x) / a.sample_rate / len(text)  # a pause that went on, or a line cut short
            bad = wrong(text, t.result.text) + (2 if not .045 < slow < .11 else 0)
            if best is None or bad < best[0]:
                best = (bad, x, a.sample_rate, t.result.text)
            if not bad:
                break
        if best is None:
            sys.exit(f'no pause after the first word: {text}')
        if best[0]:
            print('  listen to this one:', best[0], '|', text, '|', best[3].strip(), flush=True)
        return best[1], best[2]


def main():
    a = argparse.ArgumentParser(); a.add_argument('--model', required=True); a.add_argument('--voices', required=True); a.add_argument('--pocket'); a.add_argument('--ears'); a.add_argument('who', nargs='*')
    a = a.parse_args()
    from kokoro_onnx import Kokoro
    k = Kokoro(a.model, a.voices); all_voices = np.load(a.voices); want = lines(); OUT.mkdir(parents=True, exist_ok=True)
    for who in a.who or WHO:
        mix, english, speed, freer = WHO[who]; voice = sum(all_voices[v] * share for v, share in mix.items()).astype(np.float32)
        kokoro = lambda text: k.create(text, voice=voice, speed=speed, lang=english)
        say = kokoro
        if freer:
            x, rate = kokoro(SAMPLE); say = Pocket(a.pocket, a.ears, np.asarray(x / np.abs(x).max() * .8, dtype=np.float32), rate).say
        path = OUT / f'{who}.pack'; had = read(path); got = {}
        for i, text, total in want:
            if i in had and had[i][0] == total:
                got[i] = had[i]; continue
            x, rate = say(text); got[i] = (total, ogg(tidy(x, rate), rate))
        head, body = {}, b''
        for i, (total, b) in got.items():
            head[i] = [len(body), len(b), total]; body += b
        h = json.dumps(head, separators=(',', ':')).encode(); path.write_bytes(struct.pack('<I', len(h)) + h + body)
        print(who, len(got), 'lines', round(len(body) / 1e6, 2), 'MB', flush=True)


if __name__ == '__main__':
    main()
