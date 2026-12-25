"""SOL, BNB, XRP: minute candles 2025-01..2026-06 -> <sym>.f64 in the same form as the others"""
import zipfile,glob,numpy as np,pandas as pd
for s in ('SOLUSDT','BNBUSDT','XRPUSDT'):
    L=[]
    for f in sorted(glob.glob(f'z/spot-{s}-*.zip')): z=zipfile.ZipFile(f); a=pd.read_csv(z.open(z.namelist()[0]),header=None).to_numpy(float); t=a[:,0]; a[:,0]=np.where(t>1e14,t/1e3,t); L.append(a[:,[0,1,2,3,4,5,9]])
    a=np.concatenate(L); a=a[np.argsort(a[:,0])]; a.tofile(f'd/{s}.f64'); print(s,len(a),pd.to_datetime(a[0,0],unit='ms'),pd.to_datetime(a[-1,0],unit='ms'))
