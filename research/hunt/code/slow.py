"""futures minutes, premium, open interest, order book -> d/slow.npz, each with the time (s) from which on it is known"""
import zipfile,glob,numpy as np,pandas as pd
def rd(f,**k): z=zipfile.ZipFile(f); return pd.read_csv(z.open(z.namelist()[0]),**k)
def kl(p): 
    L=[]
    for f in sorted(glob.glob(p)):
        a=rd(f,header=None,low_memory=False); a=a[pd.to_numeric(a[0],errors='coerce').notna()].astype(float).to_numpy(); L.append(a)
    a=np.concatenate(L); t=a[:,0]; t=np.where(t>1e14,t/1e6,t/1e3); return t,a
t,a=kl('z/fut-*202[3456]-*.zip'); tp,p=kl('z/prem-*202[3456]-*.zip'); fut=np.c_[t+61,a[:,4],a[:,5],a[:,9],a[:,8]]; prem=np.c_[tp+61,p[:,4],p[:,2],p[:,3]]
M=[]
for f in sorted(glob.glob('z/met-*.zip')): M.append(rd(f))
m=pd.concat(M); tm=pd.to_datetime(m['create_time']).astype('datetime64[s]').astype('int64').to_numpy(); met=np.c_[tm+60,m.iloc[:,2:].apply(pd.to_numeric,errors='coerce').to_numpy()]; met=met[np.argsort(met[:,0])]
K=[]
for f in sorted(glob.glob('z/book-*.zip')):
    b=rd(f); b['t']=pd.to_datetime(b['timestamp']).astype('datetime64[s]').astype('int64'); K.append(b.pivot_table(index='t',columns='percentage',values='notional',aggfunc='last'))
b=pd.concat(K); b=b.reindex(columns=sorted(b.columns)); print(list(b.columns)); print(b.notna().mean().round(2).to_dict()); bk=np.c_[b.index.to_numpy()+5,b.to_numpy()]
np.savez('d/slow.npz',fut=fut,prem=prem,met=met,book=bk,cols=np.array(b.columns,float)); print(fut.shape,prem.shape,met.shape,bk.shape)
