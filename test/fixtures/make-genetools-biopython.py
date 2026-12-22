# Reference values from Biopython for the JS gene tools, as a test fixture.
import json, random, sys
from Bio.Seq import Seq
from Bio import Restriction
from Bio.SeqUtils import MeltingTemp as mt
from Bio import Align
random.seed(11)
rnd = lambda n, gc=0.5: ''.join(random.choice('GC' if random.random() < gc else 'AT') for _ in range(n))
out = {'tm': [], 'sites': [], 'align': []}
# Tm: k = CT/4 with CT = 500 nM  ->  dnac1 = dnac2 = 250 nM; salt correction SantaLucia 1998 (5)
for n in (8, 12, 17, 20, 25, 30, 40):
    for g in (0.2, 0.4, 0.5, 0.65, 0.8):
        s = rnd(n, g)
        if 'N' in s: continue
        out['tm'].append({'seq': s, 'tm': round(mt.Tm_NN(s, nn_table=mt.DNA_NN3, dnac1=250, dnac2=250, Na=50, saltcorr=5), 4)})
# restriction: positions Biopython reports (1-based, first base after the cut)
names = sys.argv[2].split(',')
batch = Restriction.RestrictionBatch([getattr(Restriction, n) for n in names if hasattr(Restriction, n)])
for n in (300, 800):
    s = rnd(n)
    res = batch.search(Seq(s), linear=True)
    out['sites'].append({'seq': s, 'cuts': {e.__name__: sorted(v) for e, v in res.items() if v}})
# a circular one too
s = rnd(600)
res = batch.search(Seq(s), linear=False)
out['sites'].append({'seq': s, 'circular': True, 'cuts': {e.__name__: sorted(v) for e, v in res.items() if v}})
# global alignment scores, same scoring as the JS
aligner = Align.PairwiseAligner(mode='global', match_score=2, mismatch_score=-1,
                                open_gap_score=-2, extend_gap_score=-2,
                                )
for _ in range(12):
    a = rnd(random.randint(20, 90))
    b = list(a)
    for _ in range(random.randint(1, 6)):
        i = random.randrange(len(b))
        if random.random() < 0.5: b[i] = random.choice('ACGT')
        elif random.random() < 0.5: b.insert(i, random.choice('ACGT'))
        else: del b[i]
    b = ''.join(b)
    out['align'].append({'a': a, 'b': b, 'score': int(aligner.score(a, b))})
json.dump(out, open(sys.argv[1], 'w'))
print({k: len(v) for k, v in out.items()})
