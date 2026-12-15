"""Prospectively specified finite-family policy-selection diagnostic, CPU only."""
from pathlib import Path
from fractions import Fraction
from statistics import NormalDist
import argparse,hashlib,json,math,subprocess,sys,traceback
import numpy as np
R=Path(__file__).resolve().parent
P=json.loads((R/'PROTOCOL.json').read_text())

def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,value):p.write_text(json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n')
def draw(scenario,si,rep,split,n):
 rng=np.random.default_rng(np.random.SeedSequence([20261216,si,rep,split]))
 x=rng.integers(0,8,size=n);w=(rng.random(n)<.5).astype(int)
 means=np.array([P['control_sponsored'],P['control_organic']]).T
 effects=np.array([scenario['sponsored_effect'],scenario['organic_effect']]).T
 probabilities=means[x]+w[:,None]*effects[x]
 assert ((probabilities>=0)&(probabilities<=1)).all()
 y=np.column_stack([rng.random(n)<probabilities[:,j] for j in range(2)]).astype(int)
 return x,w,y

def sufficient(x,w,y):
 key=2*x+w
 counts=np.bincount(key,minlength=16).reshape(8,2)
 successes=np.stack([np.bincount(key,weights=y[:,j],minlength=16).reshape(8,2).astype(int) for j in range(2)],axis=2)
 return {'counts':counts.tolist(),'successes':successes.tolist()}

def candidates(train):
 counts=np.array(train['counts']);h=np.array(train['successes']);assert counts.min()>0,'empty training segment/arm'
 numerators=h[:,1,:]*counts[:,0,None]-h[:,0,:]*counts[:,1,None]
 mapping=[]
 for k in range(501):
  chosen=k*numerators[:,0]+(500-k)*numerators[:,1]>=0
  mapping.append(sum((1<<j) for j,b in enumerate(chosen) if b))
 return sorted(set(mapping)|{0}),mapping

def true_value(mask,effects):
 return sum((Fraction(str(v)) for j,v in enumerate(effects) if mask&(1<<j)),Fraction())/8

def evaluate(mask,stats,n):
 h=np.array(stats['successes']);bits=[j for j in range(8) if mask&(1<<j)]
 if not bits:return [0.,0.],[0.,0.]
 total=2*(h[bits,1,:]-h[bits,0,:]).sum(axis=0)
 squares=4*h[bits,:,:].sum(axis=(0,1))
 means=total/n
 variance=np.maximum(0,(squares-total.astype(float)**2/n)/(n-1))
 return means.tolist(),np.sqrt(variance/n).tolist()

def one_case(sc,si,rep,n,stats,masks):
 m=max(1,len(masks)-1);z=NormalDist().inv_cdf(.95);zb=NormalDist().inv_cdf(1-.05/m)
 radius=math.sqrt(8*math.log(m/.05)/n);rows=[]
 for mask in masks:
  means,se=evaluate(mask,stats,n)
  ts=true_value(mask,sc['sponsored_effect']);to=true_value(mask,sc['organic_effect'])
  lower={'plug_in':means[1],'pointwise_normal':means[1]-z*se[1],'bonferroni_normal':means[1]-zb*se[1],'simultaneous_hoeffding':means[1]-radius}
  if mask==0:lower={name:0. for name in lower}
  rows.append({'mask':mask,'exposure':mask.bit_count()/8,'estimated':means,'se':se,'truth':[float(ts),float(to)],'lower_organic':lower,'passes':{name:v>=-.05 for name,v in lower.items()}})
 selected={};summary={}
 for method in ['plug_in','pointwise_normal','bonferroni_normal','simultaneous_hoeffding','oracle']:
  feasible=[row for row in rows if (true_value(row['mask'],sc['organic_effect'])>=Fraction('-0.05') if method=='oracle' else row['passes'][method])]
  def criterion(row):
   value=true_value(row['mask'],sc['sponsored_effect']) if method=='oracle' else row['estimated'][0]
   return -value,row['mask'].bit_count(),row['mask']
  chosen=min(feasible,key=criterion);mask=chosen['mask'];selected[method]=mask
  summary[method]={'selected_violation':chosen['truth'][1]<-.05-1e-12,'baseline_selected':mask==0,'true_sponsored_gain':chosen['truth'][0],'true_organic_change':chosen['truth'][1],'any_invalid_pass':any(row['truth'][1]<-.05-1e-12 for row in feasible),'family_lower_coverage':None if method in ['plug_in','oracle'] else all(row['lower_organic'][method]<=row['truth'][1]+1e-12 for row in rows)}
 for method in summary:summary[method]['signed_oracle_sponsorship_gap']=summary['oracle']['true_sponsored_gain']-summary[method]['true_sponsored_gain']
 return {'id':f's{si}-r{rep:03d}-n{n}','scenario':sc['id'],'scenario_index':si,'replicate':rep,'evaluation_n':n,'nonzero_family_size':m,'sufficient':stats,'policies':rows,'selected':selected,'summary':summary}

def analyze(cases):
 report={'by_scenario_and_n':[]}
 for sc in P['scenarios']:
  for n in P['evaluation_n']:
   cohort=[c for c in cases if c['scenario']==sc['id'] and c['evaluation_n']==n];assert len(cohort)==100
   stats={}
   for method in cohort[0]['summary']:
    stats[method]={}
    for key in cohort[0]['summary'][method]:
     values=[c['summary'][method][key] for c in cohort]
     stats[method][key]=None if values[0] is None else float(np.mean(values))
   report['by_scenario_and_n'].append({'scenario':sc['id'],'n':n,'replicates':100,'methods':stats})
 paired=[]
 for sc in P['scenarios']:
  cohort=[c for c in cases if c['scenario']==sc['id'] and c['evaluation_n']==4096]
  paired.append(np.array([int(c['summary']['simultaneous_hoeffding']['selected_violation'])-int(c['summary']['pointwise_normal']['selected_violation']) for c in cohort]))
 rng=np.random.default_rng(20261217);bootstrap=np.zeros(5000)
 for d in paired:bootstrap+=d[rng.integers(0,100,size=(5000,100))].mean(axis=1)/4
 report['primary']={'n':4096,'difference_selected_violation_rate':float(np.mean(paired)),'ci95':np.quantile(bootstrap,[.025,.975]).tolist(),'scope':'Authored four-model stratified paired replicate bootstrap; no field-data or generalization claim.'}
 return report

def main():
 parser=argparse.ArgumentParser();parser.add_argument('output');args=parser.parse_args();out=R/args.output;out.mkdir(exist_ok=False)
 write(out/'started.json',{'protocol_sha256':digest(R/'PROTOCOL.json'),'runner_sha256':digest(R/'run_study.py'),'head':subprocess.check_output(['git','rev-parse','HEAD'],cwd=R,text=True).strip(),'numpy':np.__version__,'python':sys.version,'state':'running'})
 try:
  cases=[];training=[]
  for si,sc in enumerate(P['scenarios']):
   for rep in range(100):
    tx,tw,ty=draw(sc,si,rep,0,4096);train=sufficient(tx,tw,ty);masks,mapping=candidates(train)
    training.append({'scenario_index':si,'replicate':rep,'sufficient':train,'candidate_masks':masks,'weight_mapping':mapping})
    x,w,y=draw(sc,si,rep,1,32768)
    for n in P['evaluation_n']:cases.append(one_case(sc,si,rep,n,sufficient(x[:n],w[:n],y[:n]),masks))
    if (rep+1)%25==0:print(json.dumps({'completed_training_tasks':si*100+rep+1,'total_training_tasks':400,'evaluation_cases':len(cases)}),flush=True)
  write(out/'training.json',training);write(out/'cases.json',cases);write(out/'summary.json',analyze(cases))
  write(out/'terminal.json',{'complete':True,'training_tasks':400,'evaluation_cases':1200,'protocol_sha256':digest(R/'PROTOCOL.json'),'output_hashes':{name:digest(out/name) for name in ['training.json','cases.json','summary.json']}})
  print('Complete400training/1200evaluation cases; analysis now readable.',flush=True)
 except BaseException:
  (out/'FIRST_FAILURE.txt').write_text(traceback.format_exc());raise
if __name__=='__main__':main()
