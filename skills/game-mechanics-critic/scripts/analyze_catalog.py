"""Calculate nominal recipe rates from JSON; never estimates enjoyment or live throughput."""
import argparse,hashlib,json,math
from fractions import Fraction
from pathlib import Path

def number(value,name,positive=False):
    if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or positive and value<=0:
        raise ValueError(f'{name}: expected a finite '+('positive ' if positive else '')+'number')
    return Fraction(str(value))

def analyze(catalog):
    machines=catalog.get('machines')
    if not isinstance(machines,dict) or not machines:raise ValueError('Catalog needs a nonempty machines object')
    rates={};exact={}
    for id,spec in machines.items():
        if not isinstance(spec,dict):raise ValueError(f'{id}: invalid machine')
        period=number(spec.get('period'),id+'.period',True)
        io={}
        for role in ('input','output'):
            items=spec.get(role,{})
            if not isinstance(items,dict):raise ValueError(f'{id}.{role}: expected quantities object')
            io[role]={item:number(q,f'{id}.{role}.{item}',True)/period for item,q in items.items()}
        power=number(spec.get('power',0),id+'.power')
        exact[id]=io
        rates[id]={'cycleSeconds':float(period),'nominalInputPerSecond':{k:float(v) for k,v in io['input'].items()},'nominalOutputPerSecond':{k:float(v) for k,v in io['output'].items()},'powerDemand':max(0,float(power)),'powerCapacity':max(0,-float(power))}
    pairs=[]
    for producer,p in exact.items():
        for consumer,c in exact.items():
            if producer==consumer:continue
            for item,output in p['output'].items():
                if item in c['input']:
                    ratio=c['input'][item]/output
                    pairs.append({'producer':producer,'consumer':consumer,'item':item,'producerCapacityNeededPerConsumer':float(ratio),'wholeProducersPerSingleConsumer':math.ceil(ratio)})
    return {'method':'source-calculated nominal capacity, not measured output or an engagement score','catalogHash':hashlib.sha256(json.dumps(catalog,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest(),'machines':rates,'feedRatios':pairs,'assumptions':['Cycles run continuously at nominal period; initial stock, downtime and batches are not included.','Actual routing, supported placement, power, raw-deposit availability and multi-input constraints may prevent these rates.','A generator fuel input rate only applies during its actual active duty cycle; standby rules require separate observation.','Ratio results are local theoretical feed requirements, not a complete buildable factory plan.']}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('catalog');parser.add_argument('--output');args=parser.parse_args()
    try:
        result=analyze(json.loads(Path(args.catalog).read_text(encoding='utf-8-sig')));text=json.dumps(result,indent=2,allow_nan=False)+'\n'
        if args.output:Path(args.output).write_text(text,encoding='utf-8')
        else:print(text,end='')
    except (ValueError,TypeError,OSError) as error:parser.exit(1,str(error)+'\n')
