"""Independent reconstruction from counts and pinned random streams; no runner imports."""
from pathlib import Path
from fractions import Fraction
from statistics import NormalDist
import argparse,hashlib,json,math
import numpy as np
R=Path(__file__).resolve().parent
P=json.loads((R/'PROTOCOL.json').read_text())

def close(a,b):assert abs(a-b)<1e-12,(a,b)
def reconstruct_stats(x,w,y):
 return {'counts':[[int(np.count_nonzero((x==s)&(w==a))) for a in [0,1]] for s in range(8)],'successes':[[[int(np.count_nonzero((x==s)&(w==a)&(y[:,j]==1))) for j in [0,1]] for a in [0,1]] for s in range(8)]}
def draw(sc,si,rep,split,n):
 rng=np.random.default_rng(np.random.SeedSequence([20261216,si,rep,split]));x=rng.integers(0,8,size=n);w=(rng.random(n)<.5).astype(int)
 y=[]
 for base,effect in [('control_sponsored','sponsored_effect'),('control_organic','organic_effect')]:
  prob=np.array(P[base])[x]+w*np.array(sc[effect])[x];y.append(rng.random(n)<prob)
 return x,w,np.stack(y,axis=1).astype(int)
def main():
 parser=argparse.ArgumentParser();parser.add_argument('output');a=parser.parse_args();out=R/a.output
 terminal=json.loads((out/'terminal.json').read_text());assert terminal['complete']
 assert hashlib.sha256((R/'PROTOCOL.json').read_bytes()).hexdigest()==terminal['protocol_sha256']
 for name,h in terminal['output_hashes'].items():assert hashlib.sha256((out/name).read_bytes()).hexdigest()==h
 train=json.loads((out/'training.json').read_text());cases=json.loads((out/'cases.json').read_text());summary=json.loads((out/'summary.json').read_text())
 assert len(train)==400 and len(cases)==1200
 direct_ids=set(sorted((c['id'] for c in cases),key=lambda s:hashlib.sha256(('direct-ips:'+s).encode()).hexdigest())[:32]);by_case={c['id']:c for c in cases};all_summaries={};decision_count=0;direct_count=0
 for si,sc in enumerate(P['scenarios']):
  for rep in range(100):
   record=train[si*100+rep];assert (record['scenario_index'],record['replicate'])==(si,rep)
   tx,tw,ty=draw(sc,si,rep,0,4096);stats=reconstruct_stats(tx,tw,ty);assert stats==record['sufficient']
   tau=[]
   for g in range(8):
    tau.append([Fraction(stats['successes'][g][1][j],stats['counts'][g][1])-Fraction(stats['successes'][g][0][j],stats['counts'][g][0]) for j in range(2)])
   mapping=[sum(1<<g for g in range(8) if k*tau[g][0]+(500-k)*tau[g][1]>=0) for k in range(501)]
   masks=sorted(set(mapping)|{0});assert masks==record['candidate_masks'] and mapping==record['weight_mapping']
   x,w,y=draw(sc,si,rep,1,32768)
   for n in P['evaluation_n']:
    id=f's{si}-r{rep:03d}-n{n}';case=by_case[id];expected_stats=reconstruct_stats(x[:n],w[:n],y[:n]);assert case['sufficient']==expected_stats
    assert case['nonzero_family_size']==max(1,len(masks)-1);rows=case['policies'];assert [row['mask'] for row in rows]==masks
    for row in rows:
     mask=row['mask'];treated=[g for g in range(8) if mask>>g&1]
     truth=[sum((Fraction(str(sc[key][g])) for g in treated),Fraction())/8 for key in ['sponsored_effect','organic_effect']]
     for j in range(2):
      positives=sum(expected_stats['successes'][g][1][j] for g in treated);negatives=sum(expected_stats['successes'][g][0][j] for g in treated)
      total=2*(positives-negatives);square_total=4*(positives+negatives);mean=total/n;se=math.sqrt(max(0,(square_total-total*total/n)/(n-1))/n)
      close(mean,row['estimated'][j]);close(se,row['se'][j]);close(float(truth[j]),row['truth'][j])
      if id in direct_ids:
       decisions=np.array([(mask>>int(g))&1 for g in x[:n]])
       direct=2*decisions*(2*w[:n]-1)*y[:n,j]
       close(float(direct.mean()),mean);close(float(direct.std(ddof=1)/math.sqrt(n)),se);direct_count+=1
     m=max(1,len(masks)-1);norm=NormalDist();mean=row['estimated'][1];se=row['se'][1]
     lowers={'plug_in':mean,'pointwise_normal':mean-norm.inv_cdf(.95)*se,'bonferroni_normal':mean-norm.inv_cdf(1-.05/m)*se,'simultaneous_hoeffding':mean-math.sqrt(8*math.log(m/.05)/n)}
     if mask==0:lowers={k:0. for k in lowers}
     for method,value in lowers.items():close(value,row['lower_organic'][method]);assert row['passes'][method]==(value>=-.05)
    def true_ad(row):return sum((Fraction(str(sc['sponsored_effect'][g])) for g in range(8) if row['mask']>>g&1),Fraction())/8
    def true_organic(row):return sum((Fraction(str(sc['organic_effect'][g])) for g in range(8) if row['mask']>>g&1),Fraction())/8
    for method,chosen_mask in case['selected'].items():
     feasible=[row for row in rows if (true_organic(row)>=Fraction('-.05') if method=='oracle' else row['passes'][method])]
     selected=sorted(feasible,key=lambda row:(-true_ad(row) if method=='oracle' else -row['estimated'][0],row['mask'].bit_count(),row['mask']))[0]
     assert chosen_mask==selected['mask'];s=case['summary'][method]
     assert s['selected_violation']==(selected['truth'][1]<-.05-1e-12)
     assert s['baseline_selected']==(chosen_mask==0)
     close(s['true_sponsored_gain'],selected['truth'][0]);close(s['true_organic_change'],selected['truth'][1]);close(s['signed_oracle_sponsorship_gap'],case['summary']['oracle']['true_sponsored_gain']-s['true_sponsored_gain'])
     assert s['any_invalid_pass']==any(row['truth'][1]<-.05-1e-12 for row in feasible)
     coverage=None if method in ['plug_in','oracle'] else all(row['lower_organic'][method]<=row['truth'][1]+1e-12 for row in rows)
     assert coverage==s['family_lower_coverage'];decision_count+=1
   if (rep+1)%50==0:print(json.dumps({'checked_training_tasks':si*100+rep+1,'total':400}),flush=True)
 for aggregate in summary['by_scenario_and_n']:
  cohort=[c for c in cases if c['scenario']==aggregate['scenario'] and c['evaluation_n']==aggregate['n']];assert len(cohort)==100
  for method,metrics in aggregate['methods'].items():
   for key,value in metrics.items():
    if value is None:assert all(c['summary'][method][key] is None for c in cohort)
    else:close(value,sum(c['summary'][method][key] for c in cohort)/100)
 paired=[]
 for sc in P['scenarios']:
  cohort=sorted([c for c in cases if c['scenario']==sc['id'] and c['evaluation_n']==4096],key=lambda c:c['replicate'])
  paired.append(np.array([int(c['summary']['simultaneous_hoeffding']['selected_violation'])-int(c['summary']['pointwise_normal']['selected_violation']) for c in cohort]))
 rng=np.random.default_rng(20261217);boot=sum(np.mean(d[rng.integers(0,100,size=(5000,100))],axis=1)/4 for d in paired)
 close(summary['primary']['difference_selected_violation_rate'],sum(d.mean() for d in paired)/4)
 for a,b in zip(summary['primary']['ci95'],np.quantile(boot,[.025,.975])):close(a,b)
 report={'passed':True,'training_streams_and_exact_candidate_maps':400,'evaluation_cases':1200,'all_method_decisions':decision_count,'hash_selected_direct_observation_cases':32,'direct_outcome_calculations':direct_count,'all_count_inputs_regenerated':True,'primary_bootstrap_reconstructed':True,'scope':'Independent implementation of same frozen authored model, not external experimental validation or paper field replication.'}
 (out/'independent-validation.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
if __name__=='__main__':main()
