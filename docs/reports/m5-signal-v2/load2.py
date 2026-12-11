# Loads the replay rows (tools/research-m5.mjs CSVs) at the 15-s decision grid and joins the
# candle-history features (cand.pkl) and the NEXT candle's colour. Writes all2.pkl.
import glob, os, sys
import numpy as np, pandas as pd
DIR = sys.argv[1]
fr = []
for f in sorted(glob.glob(os.path.join(DIR, '*.csv'))):
    d = pd.read_csv(f)
    d = d[(d.off >= 60) & (d.off % 15 == 0)]
    fr.append(d)
R = pd.concat(fr, ignore_index=True)
C = pd.read_pickle('cand.pkl')
A = R.merge(C, on=['m5', 'off'], how='inner', suffixes=('', '_b'))
print(len(R), len(C), len(A))
A.to_pickle('all2.pkl')
