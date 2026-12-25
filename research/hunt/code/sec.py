"""a month of second candles -> d/<sym>-<month>.npy: [6, seconds] float32 (offset price o,h,l,c in USD·, volume, takers' buys) + trades; seconds without a trade keep the last price"""
import sys,zipfile,numpy as np,pandas as pd; from datetime import datetime,timezone as Z; sym,m=sys.argv[1:3]
y,mo=map(int,m.split('-')); t0=int(datetime(y,mo,1,tzinfo=Z.utc).timestamp()); t1=int(datetime(y+mo//12,mo%12+1,1,tzinfo=Z.utc).timestamp()); n=t1-t0
z=zipfile.ZipFile(f'z/s-{sym}-1s-{m}.zip'); a=pd.read_csv(z.open(z.namelist()[0]),header=None,usecols=[0,1,2,3,4,5,8,9]).to_numpy(np.float64); t=a[:,0]; t=t/1e6 if t[0]>1e14 else t/1e3; i=(np.floor(t)-t0).astype(int); k=(i>=0)&(i<n); i,a=i[k],a[k]
o=np.zeros((7,n),np.float32); seen=np.zeros(n,bool); seen[i]=True; f=np.where(seen,np.arange(n),0); np.maximum.accumulate(f,out=f); c=np.zeros(n); c[i]=a[:,4]; c=c[f]; c[c==0]=a[0,1]
for r,q in ((0,1),(1,2),(2,3)): x=c.copy(); x[i]=a[:,q]; o[r]=x
o[3]=c; o[4,i]=a[:,5]; o[5,i]=a[:,7]; o[6,i]=a[:,6]; np.save(f'd/{sym}-{m}.npy',o); print(sym,m,n,'missing',int((~seen).sum()))
