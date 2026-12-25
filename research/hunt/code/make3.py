import sys,subprocess,numpy as np,time; from feat3 import feat2; from datetime import datetime,timezone as Z; t=time.time()
name,file,A,B=sys.argv[1:5]; ms=lambda s:int(datetime.fromisoformat(s).replace(tzinfo=Z.utc).timestamp()*1000)
subprocess.run(['node','app.mjs',file,A+'T00:00Z',B+'T00:00Z',f'f/{name}.app'],check=True,stdout=subprocess.DEVNULL); O=np.fromfile(f'f/{name}.app').reshape(-1,20)
T,Sg,P,y0,y1,A5=feat2(file,ms(A),ms(B),warm=40); i=((T-ms(A))//60000).astype(int); k=i<len(O); O=O[i[k]]; assert (O[:,0]==T[k]).all()
nm=[f'app {tf}.{p}.{q}' for q in ('side','strength') for tf in ('M1','M5','M15') for p in ('micro','middle','main')]
for j,x in enumerate(nm): Sg[x]=np.r_[O[:,1+j],np.zeros((~k).sum())]
Sg['app card']=np.r_[O[:,19],np.zeros((~k).sum())]
good=np.isfinite(O).all(1)&np.isfinite(y0)&np.isfinite(y1)&(y0!=0)&(y1!=0); sn,pn=list(Sg),list(P); print(name,len(T),good.sum(),len(sn),len(pn),round(time.time()-t),flush=True)
X=np.empty((len(sn)+len(pn),good.sum()),np.float32)
for r,(q,D) in enumerate([(q,Sg) for q in sn]+[(q,P) for q in pn]): X[r]=np.nan_to_num(np.asarray(D.pop(q),np.float32)[good])
np.save(f'f/{name}.X.npy',X); np.savez(f'f/{name}.meta.npz',T=T[good],y0=y0[good].astype(np.int8),y1=y1[good].astype(np.int8),sn=sn,pn=pn); print(name,X.shape,round(time.time()-t),'s')
