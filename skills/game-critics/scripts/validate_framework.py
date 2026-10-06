"""Validate packaged critique resources, not the truth of subjective judgments."""
import argparse,collections,json,re
from pathlib import Path

def require(condition,message):
    if not condition:raise ValueError(message)

def validate_corpus(data,codes):
    require(data.get('format')=='infinite-games-review-corpus' and data.get('version')==1,'Unknown corpus format')
    reviews=data.get('reviews',[])
    require(len(reviews)>=100 and data.get('sourceCount')==len(reviews),'Need100 inspected, annotated source records')
    require(len({r.get('id') for r in reviews})==len(reviews),'Duplicate source ID')
    require(len({r.get('url','').rstrip('/') for r in reviews})==len(reviews),'Duplicate canonical URL')
    require(len({r.get('bodyHash') for r in reviews})==len(reviews),'Duplicate/missing extracted bodies')
    for r in reviews:
        for key in ('title','outlet','url','accessedAt','genre','reviewContext','readDepth','bodyHash','analysis','dimensions'):
            require(r.get(key),f'{r.get("id")}: missing {key}')
        require(r['url'].startswith('https://'),'Source URL must be HTTPS')
        require(r['readDepth'] in ('selected-passages','full-article'),'Unknown read depth')
        require(len(r['analysis'].split())>=25,'Insufficient analyst note')
        require(re.fullmatch('[0-9a-f]{64}',r['bodyHash']) is not None,'Bad source-body hash')
        require(set(r['dimensions'])<=codes,'Unknown dimension code')
        require(not any(k in r for k in ('paragraphs','html','articleBody','fullText')),'Do not ship article bodies')
    return reviews

def validate(root):
    root=Path(root).resolve();refs=root/'skills/game-critics/references'
    taxonomy=json.loads((refs/'dimensions.json').read_text(encoding='utf-8'))
    require(len(taxonomy['groups'])==4,'Four primary lenses required')
    codes={c for g in taxonomy['groups'].values() for c in g['dimensions']}
    require(len(codes)==24,'Expected24 subdimensions')
    data=json.loads((refs/'review-research/corpus-v1.json').read_text(encoding='utf-8'))
    reviews=validate_corpus(data,codes);ids={r['id'] for r in reviews}
    for group in taxonomy['groups'].values():
        folder=root/'skills'/group['skill']
        for file in ('SKILL.md','references/report-template.md','references/source-patterns.md'):
            path=folder/file;require(path.is_file(),f'Missing {path}')
            text=path.read_text(encoding='utf-8');require(len(text.strip())>100,f'Stub {path}')
            for id in re.findall(r'\bR\d{3}\b',text):require(id in ids,f'Unknown source {id}')
            for destination in re.findall(r'\]\(([^)]+)\)',text):
                if not destination.startswith(('https:','http:','#')):require((path.parent/destination.split('#')[0]).is_file(),f'Broken reference {destination}')
    coverage=json.loads((refs/'review-research/coverage-v1.json').read_text(encoding='utf-8'))
    require(coverage['reviews']==len(reviews),'Coverage count mismatch')
    require(coverage['dimensionCodingCounts']==dict(sorted(collections.Counter(c for r in reviews for c in r['dimensions']).items())),'Dimension counts mismatch')
    print('Valid framework:4 lenses,24 subdimensions,100 unique annotated game reviews; no shipped article bodies.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('engine_root',nargs='?',default=str(Path(__file__).resolve().parents[3]));args=parser.parse_args()
    try:validate(args.engine_root)
    except (ValueError,KeyError,OSError) as error:parser.exit(1,str(error)+'\n')
