import json,tempfile,unittest
from pathlib import Path
from validate_report import validate

class WholeReportTests(unittest.TestCase):
    def fixture(self):
        # Portable schema fixture; it is not a playtest or part of the source corpus.
        data={'format':'infinite-games-critique','version':1,'game':'Schema fixture','buildIdentity':'fixture','method':'evidence-only','environment':{'fixture':True},'coverage':{},'unassessed':['All actual play'],'evidencePaths':[],'dimensions':[{'dimension':name,'judgment':'unassessed','rationale':'Schema fixture','evidence':[]} for name in ['aesthetics','interaction','terrain','ui-feedback']],'strengths':[],'findings':[],'verdict':{'provisional':True,'summary':'Schema fixture only'},'reviewScope':'whole-game'}
        for name in ['mechanics','storytelling','player-experience']:
            data['dimensions'].append({'dimension':name,'judgment':'unassessed','rationale':'Validation fixture, not played','evidence':[]})
        data['mechanicsNumbers']=[{'name':'Observed throughput','value':None,'unit':'items/sec','method':'unassessed','evidence':[],'window':'no fixture play','assumptions':[],'reason':'Validation fixture only'}]
        data['templateFeedback']={'useful':[],'friction':[],'nextRevision':'No-change validation fixture'}
        return data
    def run_case(self,data):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'critic.md').write_text('This is a schema validation fixture, not a real playtest report. '*4,encoding='utf-8');(root/'findings.json').write_text(json.dumps(data),encoding='utf-8');return validate(root)
    def test_honest_unassessed_quantities_are_allowed(self):self.run_case(self.fixture())
    def test_source_calculation_needs_formula(self):
        data=self.fixture();data['mechanicsNumbers'][0].update(value=.25,method='source-calculated',evidence=['source catalog'],window='catalog period')
        with self.assertRaises(ValueError):self.run_case(data)
    def test_measured_values_need_evidence_and_cannot_be_booleans(self):
        for value in [True,float('nan'),.25]:
            data=self.fixture();data['mechanicsNumbers'][0].update(value=value,method='measured')
            with self.assertRaises(ValueError):self.run_case(data)
    def test_whole_game_scope_cannot_omit_storytelling(self):
        data=self.fixture();data['dimensions']=[d for d in data['dimensions'] if d['dimension']!='storytelling']
        with self.assertRaises(ValueError):self.run_case(data)

if __name__=='__main__':unittest.main()
