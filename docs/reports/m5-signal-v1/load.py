import glob, os, numpy as np, pandas as pd, pickle
D=os.environ.get('RESEARCH_DIR','../../../.research')  # tools/research-m5.mjs --out
files=sorted(glob.glob(D+'/*.csv'))
df=pd.concat([pd.read_csv(f) for f in files], ignore_index=True)
for c in df.columns:
    if df[c].dtype==np.float64: df[c]=df[c].astype(np.float32)
df['day']=(df.m5//86400000).astype(np.int32)
df.to_pickle('./all.pkl')
print(df.shape, df.memory_usage().sum()/1e9, 'GB', df.day.nunique())
