"""Check rendered local links/anchors and accidental private files before publication."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote, parse_qsl
from functools import lru_cache
import argparse, json, re, sys, posixpath

PUBLIC_PROTOCOL_DOWNLOADS = (
    'templates/experiprotocol-template.md',
    'templates/experiprotocol-template.docx',
    'templates/experiprotocol-template.pdf',
)

class Page(HTMLParser):
    def __init__(self,text):
        super().__init__();self.ids=set();self.refs=[];self.feed(text)
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.add(a['id'])
        for key in ('href','src'):
            if a.get(key):self.refs.append(a[key])

def atlas_route(fragment):
    """Recognize only fragments handled by ExperiAtlas/lib/analysis-link.mjs or its guide."""
    if fragment == 'mapping-guide':
        return True
    pairs = parse_qsl(fragment, keep_blank_values=True)
    fields = dict(pairs)
    if len(pairs) != 3 or set(fields) != {'species', 'target', 'query'}:
        return False
    species = {'worm', 'mouse', 'human'}
    return (fields['species'] in species and fields['target'] in species
            and fields['species'] != fields['target'] and bool(fields['query'].strip())
            and len(fields['query'].encode('utf-16-le')) <= 20_000)

def paper_reader_route(fragment, embedded_ids):
    """A study link selects an embedded dataset, with an optional initial gene."""
    pairs = parse_qsl(fragment, keep_blank_values=True)
    fields = dict(pairs)
    if len(pairs) != len(fields) or set(fields) not in ({'paper'}, {'paper','gene'}):
        return False
    if fields['paper'] not in {'li-2020-oxygen','adler-2020-hippocampus'} or fields['paper'] not in embedded_ids:
        return False
    return 'gene' not in fields or bool(fields['gene'].strip()) and len(fields['gene'].encode('utf-16-le')) <= 512

def main():
    cli=argparse.ArgumentParser();cli.add_argument('site');cli.add_argument('--public',action='store_true');args=cli.parse_args()
    root=Path(args.site).resolve();pages={p.resolve():Page(p.read_text(encoding='utf-8')) for p in root.rglob('*.html')}
    errors=[]
    @lru_cache(maxsize=None)
    def child_names(directory):
        return {child.name for child in directory.iterdir()}
    for p,page in pages.items():
        for ref in page.refs:
            url=urlsplit(ref)
            if url.scheme or url.netloc:continue
            target=(root/unquote(url.path.lstrip('/')) if url.path.startswith('/') else p.parent/unquote(url.path)).resolve() if url.path else p
            if target.is_dir():target=target/'index.html'
            if not target.is_relative_to(root) or not target.exists():
                errors.append({'page':str(p.relative_to(root)),'reference':ref,'error':'missing local target'})
            elif url.fragment and target.suffix=='.html' and not url.fragment.startswith(('tabset-','cb')):
                anchor=unquote(url.fragment)
                client_route = target == root/'atlas/index.html' and atlas_route(url.fragment)
                if target == root/'data/paper-reader.html' and target in pages:
                    client_route = paper_reader_route(url.fragment, pages[target].ids)
                if target in pages and anchor not in pages[target].ids and not client_route:
                    errors.append({'page':str(p.relative_to(root)),'reference':ref,'error':'missing anchor'})
            if url.path and target.is_relative_to(root) and target.exists():
                logical=posixpath.normpath(unquote(url.path).lstrip('/') if url.path.startswith('/') else posixpath.join(p.relative_to(root).parent.as_posix(),unquote(url.path)))
                current=root
                for part in logical.split('/'):
                    if part in ('','.'):continue
                    if part=='..':break
                    if current.is_dir() and part not in child_names(current):
                        errors.append({'page':str(p.relative_to(root)),'reference':ref,'error':'filename case mismatch'})
                        break
                    current=current/part
    if args.public:
        forbidden_ext={'.pdf','.docx','.doc','.pptx','.xlsx'}
        owner_files={'review/readiness.html','review/materials_identity.html','review/index.html','review/publishing.html',
                     'review/launch-checklist.html','sources/archive.html','sources/index.html','maintenance/workspace.html','roadmap.html'}
        owner_terms=('data-owner-tools','data-owner-material','ExperiTome-inbox','MAINT-20261204-01','⟦内部链接⟧')
        release_aliases={'2026-12-03-03-v070-release.html','2026-12-02-05-v060-release.html','2026-12-02-01-v050-release.html'}
        for p in root.rglob('*'):
            rel=p.relative_to(root)
            if p.is_file() and (rel.as_posix() in owner_files or
                                (rel.as_posix().startswith('maintenance/entries/') and p.name not in release_aliases) or
                                p.name in {'owner-tools.js','owner-tools.css','notes.sqlite3','lot_register.csv'}):
                errors.append({'file':rel.as_posix(),'error':'maintainer resource in visitor edition'})
            if p.is_file() and (p.suffix=='.html' or rel.as_posix() in {'search.json','materials/reagent_catalog.csv'}):
                contents=p.read_text(encoding='utf-8')
                if any(term in contents for term in owner_terms):
                    errors.append({'file':rel.as_posix(),'error':'maintainer content in visitor edition'})
            if p.is_file() and ((p.suffix.lower() in forbidden_ext and rel.as_posix() not in PUBLIC_PROTOCOL_DOWNLOADS)
                                or any(x.lower() in ('history','tmp','views','output') for x in rel.parts)):
                errors.append({'file':str(p.relative_to(root)),'error':'unapproved public file'})
            if p.is_file() and p.suffix=='.html':
                text=p.read_text(encoding='utf-8')
                if re.search(r'OneDrive|file:///[A-Z]:|[A-Z]:\\\\',text,re.I):
                    errors.append({'file':str(p.relative_to(root)),'error':'private identifier or local path'})
    print(json.dumps({'html_pages':len(pages),'files':sum(p.is_file() for p in root.rglob('*')),'errors':errors},ensure_ascii=False,indent=2))
    if errors:sys.exit(1)

if __name__=='__main__':main()
