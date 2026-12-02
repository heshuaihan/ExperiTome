"""Render the public Markdown protocol template as an editable Word form and an A4 PDF.

Requires Quarto (Pandoc and Typst), python-docx and a Chinese font.
On Ubuntu use fonts-noto-cjk. The template Markdown is the only content input.
"""
import argparse
from datetime import datetime, timezone
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from build_protocol_template import style_docx


TEMPLATES = Path(__file__).resolve().parents[1] / 'templates'
STEM = 'experiprotocol-template'
EPOCH = 946684800  # Stable creation date for otherwise undated generated artifacts.
PRINT_STYLE = '''
#set document(author: "ExperiTome")
#set page(paper: "a4", margin: (x: 19mm, y: 17mm), numbering: "1")
#set text(lang: "zh", size: 10pt, fill: rgb("#183f3c"))
#set par(leading: 4pt, spacing: 7pt)
#show heading.where(level: 2): set text(size: 15pt, fill: rgb("#246d65"))
#set table(stroke: 0.5pt + rgb("#b8ccc7"), inset: (x: 5pt, y: 5pt),
           fill: (_, y) => if y == 0 { rgb("#e4f0ed") })
#show figure.where(kind: table): set block(breakable: true)
'''


def normalized_docx(path, timestamp):
    from docx import Document
    from docx.oxml.ns import qn

    document = Document(path)
    if os.name != 'nt':
        for style in document.styles:
            for fonts in style.element.iter(qn('w:rFonts')):
                if fonts.get(qn('w:eastAsia')) == 'Microsoft YaHei':
                    fonts.set(qn('w:eastAsia'), 'Noto Sans CJK SC')
    properties = document.core_properties
    properties.created = properties.modified = timestamp
    properties.last_modified_by = 'ExperiTome'
    document.save(path)
    # python-docx writes current ZIP member timestamps; fix them independently of local time.
    normalized = path.with_suffix('.tmp')
    with ZipFile(path) as source, ZipFile(normalized, 'w') as output:
        for name in sorted(source.namelist()):
            entry = ZipInfo(name, timestamp.timetuple()[:6])
            entry.compress_type = ZIP_DEFLATED
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, source.read(name))
    normalized.replace(path)


def build(source, output_dir):
    output_dir.mkdir(parents=True, exist_ok=True)
    quarto = shutil.which('quarto')
    if not quarto:
        raise SystemExit('Install Quarto with its bundled Pandoc and Typst tools.')
    pandoc = [quarto, 'pandoc']
    typst = [quarto, 'typst']
    fonts = subprocess.check_output([*typst, 'fonts'], stderr=subprocess.STDOUT, timeout=60).decode('utf-8', 'replace').splitlines()
    cjk = next((name for name in ('Noto Sans CJK SC', 'Noto Sans SC', 'Microsoft YaHei', 'SimSun') if name in fonts), None)
    if not cjk:
        raise SystemExit('Install a Simplified Chinese font, e.g. fonts-noto-cjk on Ubuntu.')
    stamp = datetime.fromtimestamp(EPOCH, timezone.utc).replace(tzinfo=None)
    env = {**os.environ, 'TZ': 'UTC', 'SOURCE_DATE_EPOCH': str(EPOCH)}
    with TemporaryDirectory(prefix='protocol-exports-', dir=output_dir) as tmp:
        work = Path(tmp).resolve()
        word = work / (STEM + '.docx')
        pdf = work / (STEM + '.pdf')
        markdown = source.read_bytes()
        subprocess.run([*pandoc, '--from=markdown', '--to=docx', '--sandbox', '--output', str(word)],
                       input=markdown, cwd=work, env=env, check=True, timeout=90)
        style_docx(word)
        normalized_docx(word, stamp)
        body = subprocess.run([*pandoc, '--from=markdown', '--to=typst', '--sandbox'], input=markdown,
                              cwd=work, env=env, stdout=subprocess.PIPE, check=True, timeout=90).stdout.decode('utf-8').replace('\r\n', '\n')
        for section in ('时间安排', '预期结果与检查'):
            body = body.replace('== ' + section + '\n', '#pagebreak(weak: true)\n== ' + section + '\n')
        style = PRINT_STYLE + f'#set text(font: "{cjk}")\n'
        typeset = work / (STEM + '.typ')
        typeset.write_text(style + body, encoding='utf-8')
        subprocess.run([*typst, 'compile', '--root', str(work), '--creation-timestamp', str(EPOCH), str(typeset), str(pdf)],
                       cwd=work, env=env, check=True, timeout=120)
        if not pdf.is_file() or not pdf.read_bytes().startswith(b'%PDF-'):
            raise RuntimeError('Typst did not render a PDF.')
        for file in (word, pdf):
            file.replace(output_dir / file.name)
    print(f'Generated {STEM}.docx and {STEM}.pdf from {source.name}.')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, default=TEMPLATES / (STEM + '.md'))
    cli.add_argument('--output-dir', type=Path, default=TEMPLATES)
    options = cli.parse_args()
    build(options.source, options.output_dir)
