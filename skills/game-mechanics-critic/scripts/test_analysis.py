import unittest
from analyze_catalog import analyze
class CapacityTests(unittest.TestCase):
    def test_nominal_starvation_ratio_and_units(self):
        result=analyze({'machines':{'drill':{'period':3,'output':{'ore':1},'power':1},'furnace':{'period':4,'input':{'ore':2},'output':{'iron':1},'power':1}}})
        self.assertEqual(result['machines']['furnace']['nominalOutputPerSecond']['iron'],.25)
        self.assertEqual(result['feedRatios'][0]['producerCapacityNeededPerConsumer'],1.5)
        self.assertEqual(result['feedRatios'][0]['wholeProducersPerSingleConsumer'],2)
        self.assertNotIn('observedOutput',result)
    def test_invalid_capacity_data_is_rejected(self):
        for field,value in [('period',0),('period',float('inf')),('period',True),('input',{'ore':-1}),('output',{'ore':float('nan')})]:
            spec={'period':1,'input':{},'output':{'ore':1}};spec[field]=value
            with self.assertRaises(ValueError):analyze({'machines':{'invalid':spec}})
    def test_power_supply_is_not_consumption_or_play_evidence(self):
        result=analyze({'machines':{'generator':{'period':15,'input':{'coal':1},'output':{},'power':-8}}})
        self.assertEqual(result['machines']['generator']['powerCapacity'],8)
        self.assertEqual(result['machines']['generator']['powerDemand'],0)
        self.assertEqual(result['feedRatios'],[])
if __name__=='__main__':unittest.main()
