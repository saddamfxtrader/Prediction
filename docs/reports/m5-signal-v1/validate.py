import sys, json; sys.path.insert(0,'.')
import lib
from lib import *
spec=json.load(open('./frozen.json'))
PM=np.load('./pm_final.npy'); FT=np.load('./fairt.npy')
lib.FAIR[:]=FT  # score against the app's fair table (the same one the rule uses)
lib.FAIR10[:]=lib.shifted(FT,2)
th=spec['minProb']-0.5; LO,HI=spec['window']
d=np.sign(PM-0.5); em=np.where(d>0,PM-FT,FT-PM); valid=~np.isnan(PM)&(em>=spec['margin']); s=np.abs(PM-0.5)
out={}
for name,mask,hours in [('train',TRAIN,HOURS_TRAIN),('test',~TRAIN,HOURS_TEST)]:
    sel=mask&(OFF>=LO)&(OFF<=HI)&(d!=0); idx=first_fire(valid&sel&(s>=th)); r=evaluate(idx,d,hours,boot=2000)
    days=np.unique(DAY[mask]); per=np.array([np.sum(DAY[idx]==u) for u in days])
    r['zeroDays']=int((per==0).sum()); r['perDayMin']=int(per.min()); r['perDayMax']=int(per.max())
    hr=B.hour.values[idx]; r['perHourMin']=float((np.bincount(hr,minlength=24)/len(days)).min()); r['perHourMax']=float((np.bincount(hr,minlength=24)/len(days)).max())
    # simple rule as its own signal at the same rate/window (first |z| crossing), threshold fixed on train
    out[name]=r
    print(name, {k:(round(v,4) if isinstance(v,float) else v) for k,v in r.items()})
json.dump(out,open('./validation.json','w'),indent=1)
