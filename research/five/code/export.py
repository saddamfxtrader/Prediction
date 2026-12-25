"""a LightGBM text model -> src/analyzers/fiveModel.js, small: export.py <model.txt> <out.js> [bar strong]"""
import sys,json,base64,numpy as np,lightgbm as lgb
names=json.load(open('all/names.json')); m=lgb.Booster(model_file=sys.argv[1]); D=m.dump_model(); assert D['max_feature_idx']+1==len(names)
trees=[]; cuts={}
def walk(n,o):
    if 'leaf_value' in n: return [n['leaf_value']]
    assert n['decision_type']=='<=' and n['missing_type'] in ('None',),(n['decision_type'],n['missing_type'])
    return [n['split_feature'],n['threshold'],walk(n['left_child'],o),walk(n['right_child'],o)]
for t in D['tree_info']: trees.append(walk(t['tree_structure'],0))
def cutsof(n):
    if len(n)==4: cuts.setdefault(n[0],set()).add(n[1]); cutsof(n[2]); cutsof(n[3])
for t in trees: cutsof(t)
used=sorted(cuts); C={f:sorted(cuts[f]) for f in used}; assert max(len(v) for v in C.values())<256 and len(used)<255
leaf=[]
def leaves(n): 
    if len(n)==1: leaf.append(n[0])
    else: leaves(n[2]); leaves(n[3])
for t in trees: leaves(t)
scale=max(map(abs,leaf))/32767; out=bytearray()
# each tree in the order a reader meets it: a split is [measure + 1, cut], a leaf is [0, high byte, low byte]
def put(n):
    if len(n)==1: v=int(round(n[0]/scale)); out.extend([0,(v>>8)&255,v&255])
    else: out.extend([used.index(n[0])+1,C[n[0]].index(n[1])]); put(n[2]); put(n[3])
for t in trees: put(t)
b=base64.b64encode(bytes(out)).decode(); short=lambda v: repr(float(np.format_float_positional(v,precision=9,unique=False,fractional=False,trim='-'))) if v else '0'
L=['/*',' * The five-minute model (src/analyzers/five.js), made by research/five/code/export.py out of what was learned; not written by hand.',f' * {len(trees)} trees, {len(leaf)} leaves, {len(used)} of the {len(names)} measures of src/analyzers/fiveMeasures.js.',' * cuts: for each measure used, its name and the values it is compared with. trees: base64 of the trees one after another, each in the order it is read:',' * a split is [place of its measure in cuts + 1, place of the value], then what follows when the measure is not over the value, then the other side;',' * a leaf is [0, high byte, low byte] of a signed number, in units of `unit`.',' */','export const FIVE_MODEL = Object.freeze({',f'  count: {len(trees)},',f'  unit: {scale!r},','  cuts: ['] 
for f in used: L.append(f"    [{json.dumps(names[f][0])}, [{', '.join(short(v) for v in C[f])}]],")
L.append('  ],'); L.append('  trees: ['); L+= [f"    '{b[i:i+180]}'," for i in range(0,len(b),180)]; L+=["  ].join(''),",'});','']
open(sys.argv[2],'w').write('\n'.join(L)); print(len(trees),'trees',len(leaf),'leaves',len(used),'measures',len('\n'.join(L)),'bytes; not used:',[a for i,(a,_) in enumerate(names) if i not in used])
