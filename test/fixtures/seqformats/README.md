# Sequence format samples

`3730.ab1`, `no_smpl1.ab1` and `pFA-KanMX4.dna` are copied unchanged from the Biopython 1.89 source
(`Tests/Abi/`, `Tests/SnapGene/`), under the Biopython License Agreement / BSD 3-Clause licence
(see https://github.com/biopython/biopython/blob/master/LICENSE.rst).

The `sample.*` files were written by Biopython 1.89 (`Bio.SeqIO.write`) from three random 173-base
sequences (three gaps in the alignment formats). `expect.json` holds what Biopython reads back from
each file (`Bio.SeqIO.parse`): the sequence (gaps removed, upper case) and the Phred qualities where
the format has them. `test/seqformats.test.js` checks seqformats.js against it.
