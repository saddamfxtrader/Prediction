import lightgbm as lgb,os
D=os.path.dirname(os.path.abspath(__file__)); m=lgb.Booster(model_file=f'{D}/formula.txt').dump_model()
print(m['feature_names'],len(m['tree_info']))
f=lambda x,n:('%.*f'%(n,x)).rstrip('0').rstrip('.').replace('-0.','-.').lstrip('0') or '0'
def f2(x,n):
    s=('%.*f'%(n,x)).rstrip('0').rstrip('.'); s=s if s not in ('-0','') else '0'
    return s.replace('0.','.',1) if s.startswith('0.') else s.replace('-0.','-.',1) if s.startswith('-0.') else s
def lim(x):
    if -1e-6<x<0: return -.001   # 'under 0' and 'up to 0' are not the same
    if 0<=x<1e-6: return 0.
    if .9999<abs(x)<1: return .999 if x>0 else -.999   # all but a price right at the edge
    return x
def t(q):
    if 'leaf_value' in q: return f2(q['leaf_value'],4)
    assert q['decision_type']=='<='; return f"[{q['split_feature']},{f2(lim(q['threshold']),3)},{t(q['left_child'])},{t(q['right_child'])}]"
rows=[t(x['tree_structure']) for x in m['tree_info']]
open('/home/user/Prediction/src/analyzers/trendSureTable.js','w').write("""/*
 * The table behind the chance that a side is right (src/analyzers/trendSure.js): 40 small trees, made by
 * mockups/confirmed-2/tools/learn.py from BTCUSDT candles of 2022, 2024 and January … November 2025. Not written by hand: do not
 * edit it, learn it again.
 * A tree: [which measure, limit, the tree for ≤ limit, the tree above it]; a number: what it adds. Everything added up → 1 ÷ (1 + e^−sum).
 */
export const SURE_TREES = Object.freeze([
"""+'\n'.join('  '+r+',' for r in rows)+"\n]);\n")
