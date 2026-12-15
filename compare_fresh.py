"""Exact discrete reproduction, with the original checker tolerance for normal LCBs."""
from pathlib import Path
import hashlib,json,sys
R=Path(__file__).resolve().parent
fresh=R/sys.argv[1]
read=lambda p:json.loads(p.read_text())
digest=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
differences=[]
def compare(a,b,path=''):
 assert type(a)==type(b),path
 if isinstance(a,dict):
  assert a.keys()==b.keys(),path
  for k in a:compare(a[k],b[k],path+'/'+k)
 elif isinstance(a,list):
  assert len(a)==len(b),path
  for i,(x,y) in enumerate(zip(a,b)):compare(x,y,path+'/'+str(i))
 elif a!=b:
  # Only the diagnosed normal-quantile calculation may vary across libm builds.
  assert type(a)==float and path.endswith('/lower_organic/bonferroni_normal'),path
  assert abs(a-b)<1e-12,(path,a,b)
  differences.append({'path':path,'absolute_difference':abs(a-b)})
rows=[]
for name in ['training.json','cases.json','summary.json','independent-validation.json']:
 a=R/'first-run'/name;b=fresh/name
 compare(read(a),read(b),name)
 rows.append({'file':name,'byte_equal':a.read_bytes()==b.read_bytes(),'saved_sha256':digest(a),'fresh_sha256':digest(b)})
a=read(R/'first-run/terminal.json');b=read(fresh/'terminal.json')
for base,terminal in [(R/'first-run',a),(fresh,b)]:
 for name,h in terminal['output_hashes'].items():assert digest(base/name)==h
assert {k:v for k,v in a.items() if k!='output_hashes'}=={k:v for k,v in b.items() if k!='output_hashes'}
report={'passed':True,'files':rows,'terminal_hashes_self_consistent':True,'normal_lcb_differences':len(differences),'max_absolute_difference':max((d['absolute_difference'] for d in differences),default=0),'tolerance':1e-12,'scope':'Only Bonferroni normal lower bounds use the original independent checker numerical tolerance. All other values, inputs, decisions and summaries exact. Cross-platform bytes are not claimed identical.'}
(fresh/'comparison.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
