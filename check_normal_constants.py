"""Independent high-precision forward-CDF check of saved normal quantiles."""
from decimal import Decimal,localcontext
from pathlib import Path
import json
R=Path(__file__).resolve().parent
def arctan(x):
 term=x;total=x;k=1
 while True:
  term*=-x*x;add=term/Decimal(2*k+1);total+=add
  if abs(add)<Decimal('1e-95'):return total
  k+=1
with localcontext() as ctx:
 ctx.prec=100
 pi=16*arctan(Decimal(1)/5)-4*arctan(Decimal(1)/239)
 factor=1/(2*pi).sqrt()
 def cdf(z):
  term=z;total=z;k=1
  while True:
   term*=-z*z/(2*k)
   add=term/Decimal(2*k+1);total+=add
   if abs(add)<Decimal('1e-90'):break
   k+=1
  return Decimal('.5')+factor*total
 rows=[]
 for m,values in json.loads((R/'site/data/index.json').read_text())['critical_values'].items():
  for method,z in values.items():
   target=Decimal('.95') if method=='pointwise_normal' else 1-Decimal('.05')/Decimal(m)
   actual=cdf(Decimal.from_float(z));error=abs(actual-target)
   assert error<Decimal('1e-14')
   rows.append({'family_size':int(m),'method':method,'saved_z':z,'cdf_error':str(error),'target':str(target)})
 (R/'normal-constant-forward-check.json').write_text(json.dumps({'passed':True,'decimal_precision':100,'algorithm':'Machin pi, independent Taylor integral of normal density; no statistics.NormalDist import','checks':rows,'max_cdf_error':str(max(Decimal(r['cdf_error']) for r in rows)),'scope':'Saved approximate quantiles only, no new scores/outcomes or scientific file changes.'},indent=2)+'\n')
 print('All',len(rows),'normal constants checked; maxCDFerror',max(Decimal(r['cdf_error']) for r in rows))
