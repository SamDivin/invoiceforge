"""Independent exact Fraction oracle; deterministic test vectors, no floating-point money."""
from fractions import Fraction
import json,random
rng=random.Random(221023)
vectors=[]
for _ in range(600):
    unit=rng.randint(1,10**9);qty=rng.randint(1,1000);bps=rng.choice([0,500,750,1800,2500,3000]);tax=round(Fraction(unit*qty*bps,10000));credited=rng.randint(0,qty-1);part=rng.randint(1,qty-credited)
    credit_tax=round(Fraction(tax*(credited+part),qty))-round(Fraction(tax*credited,qty))
    vectors.append(dict(unit=unit,qty=qty,bps=bps,tax=str(tax),credited=credited,part=part,creditTax=str(credit_tax)))
print(json.dumps(vectors))
