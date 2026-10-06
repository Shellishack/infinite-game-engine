import unittest,json,copy
from pathlib import Path
from validate_framework import validate_corpus
class CorpusTests(unittest.TestCase):
    def setUp(self):
        refs=Path(__file__).resolve().parents[1]/'references'
        self.data=json.loads((refs/'review-research/corpus-v1.json').read_text(encoding='utf-8'))
        self.codes={c for g in json.loads((refs/'dimensions.json').read_text(encoding='utf-8'))['groups'].values() for c in g['dimensions']}
    def test_real_dataset_has100_inspected_unique_sources(self):self.assertEqual(len(validate_corpus(self.data,self.codes)),100)
    def test_uninspected_url_list_cannot_count_as_research(self):
        self.data['reviews'][0]['analysis']=''
        with self.assertRaises(ValueError):validate_corpus(self.data,self.codes)
    def test_duplicate_and_copyright_body_rejected(self):
        for mutation in ('url','bodyHash','fullText'):
            data=copy.deepcopy(self.data)
            if mutation=='fullText':data['reviews'][0][mutation]='Article body'
            else:data['reviews'][1][mutation]=data['reviews'][0][mutation]
            with self.assertRaises(ValueError):validate_corpus(data,self.codes)
if __name__=='__main__':unittest.main()
