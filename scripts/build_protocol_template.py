"""Build the Word, Markdown and print editions of the canonical module template.

Run with Python (python-docx), Pandoc and headless LibreOffice on PATH.
The --check path uses only the Python standard library.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys

TEMPLATES = Path(__file__).resolve().parents[1] / 'templates'
SOURCE = TEMPLATES / 'protocol-template.qmd'
RECORD = TEMPLATES / 'protocol-downloads.json'
STEM = 'experiprotocol-template'
FORMATS = ('md', 'docx', 'pdf')


def fingerprint(path):
    data = path.read_bytes()
    if path.suffix in {'.py', '.qmd', '.md'}:
        data = data.replace(b'\r\n', b'\n')
    return hashlib.sha256(data).hexdigest()


def download_markdown():
    _, header, body = SOURCE.read_text(encoding='utf-8').split('---', 2)
    title = re.search(r'^download_title: "([^"]+)"$', header, re.M)[1]
    standard = re.search(r'^standard_version: "([^"]+)"$', header, re.M)[1]
    body = re.sub(r'<!--.*?-->', '', body, flags=re.S)
    body = re.sub(r'^:::(?: \{[^}]+\})?\s*$', '', body, flags=re.M)
    body = re.sub(r'\[(\d+)\]\{\.step-number\}', r'\1.', body)
    body = re.sub(r'\n{3,}', '\n\n', body)
    return f'# {title}\n\nExperiProtocol　STD-PROT-001 v{standard}\n\n{body.strip()}\n'


def style_docx(path):
    from docx import Document
    from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_ROW_HEIGHT_RULE
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Mm, Pt, RGBColor

    doc = Document(path)
    section = doc.sections[0]
    section.page_width, section.page_height = Mm(210), Mm(297)
    section.left_margin = section.right_margin = Mm(19)
    section.top_margin, section.bottom_margin = Mm(17), Mm(17)
    section.footer_distance = Mm(8)
    ink, accent = RGBColor.from_string('183F3C'), RGBColor.from_string('246D65')

    def font(style, size, color):
        style.font.name, style.font.size, style.font.color.rgb = 'Arial', Pt(size), color
        style.element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'), 'Microsoft YaHei')

    def put(element, tag, **attributes):
        child = OxmlElement('w:' + tag)
        for key, value in attributes.items():
            child.set(qn('w:' + key), str(value))
        element.append(child)
        return child

    for name in ['Normal', 'Body Text', 'First Paragraph', 'Compact']:
        style = doc.styles[name]
        font(style, 10.5, ink)
        style.paragraph_format.space_after = Pt(4)
        style.paragraph_format.line_spacing = 1.15
    for level, size in [(1, 23), (2, 15), (3, 11)]:
        style = doc.styles[f'Heading {level}']
        font(style, size, accent if level == 2 else ink)
        style.font.bold = True
        style.paragraph_format.space_before, style.paragraph_format.space_after = Pt(8), Pt(4)
        style.paragraph_format.keep_with_next = True

    for p in doc.paragraphs:
        if p.style.name == 'Heading 2' and p.text in {'时间安排', '预期结果与检查'}:
            p.paragraph_format.page_break_before = True
        elif p.text.startswith('ExperiProtocol'):
            for run in p.runs:
                run.font.size, run.font.color.rgb = Pt(10), accent

    for table in doc.tables:
        columns = len(table.columns)
        widths = {2: (81, 91), 3: (39, 70, 63), 4: (44, 41, 44, 43)}[columns]
        table.autofit = False
        for column, width in zip(table.columns, widths):
            column.width = Mm(width)
        props = table._tbl.tblPr
        borders = put(props, 'tblBorders')
        for key in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
            put(borders, key, val='single', sz=4, color='B8CCC7')
        margins = put(props, 'tblCellMar')
        for side, value in [('top', 54), ('bottom', 54), ('left', 88), ('right', 88)]:
            put(margins, side, w=value, type='dxa')
        for i, row in enumerate(table.rows):
            text_on_row = any(c.text.strip() for c in row.cells)
            row.height = Mm(8 if i == 0 else 9 if text_on_row else 15)
            row.height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
            tr = row._tr.get_or_add_trPr()
            put(tr, 'cantSplit')
            if i == 0:
                put(tr, 'tblHeader', val=1)
            for cell, width in zip(row.cells, widths):
                cell.width = Mm(width)
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                if i == 0:
                    put(cell._tc.get_or_add_tcPr(), 'shd', fill='E4F0ED')
                for p in cell.paragraphs:
                    p.paragraph_format.space_after = Pt(0)
                    p.paragraph_format.line_spacing = 1.12
                    for run in p.runs:
                        run.font.size = Pt(10)
                        run.font.bold = i == 0

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    footer.add_run('ExperiProtocol　　')
    put(footer._p, 'fldSimple', instr='PAGE')
    doc.core_properties.title = doc.paragraphs[0].text
    doc.core_properties.author = 'ExperiTome'
    doc.save(path)


def check():
    try:
        record = json.loads(RECORD.read_text(encoding='utf-8'))
        return (record['source_sha256'] == fingerprint(SOURCE)
                and record['generator_sha256'] == fingerprint(Path(__file__))
                and all(record['files'][f'{STEM}.{ext}'] == fingerprint(TEMPLATES / f'{STEM}.{ext}')
                        for ext in FORMATS))
    except (OSError, KeyError, ValueError):
        return False


def build():
    office = shutil.which('soffice.com' if sys.platform == 'win32' else 'soffice')
    if not office:
        raise RuntimeError('Headless LibreOffice (soffice) is required to generate the PDF.')
    scratch = TEMPLATES.parent / 'tmp'
    scratch.mkdir(exist_ok=True)
    with TemporaryDirectory(prefix='experiprotocol-', dir=scratch) as folder:
        work = Path(folder)
        md, docx, pdf = (work / f'{STEM}.{ext}' for ext in FORMATS)
        md.write_text(download_markdown(), encoding='utf-8', newline='\n')
        subprocess.run(['pandoc', str(md), '-f', 'markdown', '-t', 'docx', '-o', str(docx)], check=True)
        style_docx(docx)
        subprocess.run([office, '-env:UserInstallation=' + (work / 'lo-profile').as_uri(),
                        '--headless', '--norestore', '--nodefault', '--nofirststartwizard',
                        '--convert-to', 'pdf', '--outdir', str(work), str(docx)], check=True, timeout=120)
        if not pdf.is_file() or not pdf.read_bytes().startswith(b'%PDF-'):
            raise RuntimeError('LibreOffice did not produce the print edition.')
        files = {p.name: fingerprint(p) for p in (md, docx, pdf)}
        for p in (md, docx, pdf):
            shutil.copyfile(p, TEMPLATES / p.name)
        record = {'source_sha256': fingerprint(SOURCE), 'generator_sha256': fingerprint(Path(__file__)),
                  'files': files}
        RECORD.write_text(json.dumps(record, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    if cli.parse_args().check:
        if not check():
            sys.exit('Protocol downloads are missing or stale. Run scripts/build_protocol_template.py.')
        print('Protocol download fingerprints verified (Markdown, Word, PDF).')
    elif not check():
        build()
