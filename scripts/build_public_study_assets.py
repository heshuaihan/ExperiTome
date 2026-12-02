"""Generate two public mouse hippocampus study assets from the authors' published spreadsheets.

Install openpyxl==3.1.5 and run this script before rendering the site. The normal
build downloads the Excel originals. For offline verification use --source-dir
and, if necessary, --tsumagari-workbook. No prebuilt study extract is an input.
"""

import argparse
import base64
import csv
import gzip
import hashlib
import io
import math
import os
import re
import tempfile
import time
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

from openpyxl import load_workbook


PMC = "https://pmc-oa-opendata.s3.amazonaws.com/"
TSUMAGARI_FILE = "41598_2023_45570_MOESM4_ESM.xlsx"
TSUMAGARI_URL = ("https://static-content.springer.com/esm/art%3A10.1038%2Fs41598-023-45570-w/"
                 "MediaObjects/" + TSUMAGARI_FILE)
# Adler et al., DOI 10.3389/fnagi.2019.00368, Supplementary Data 1 and 2.
# Tsumagari et al., DOI 10.1038/s41598-023-45570-w, Supplementary Table S3.
SOURCES = {
    "Table_1.XLSX": (PMC + "PMC6974521.1/Table_1.XLSX",
                     "875057f79b7f85c667887ee2ce029a77c9608dd7d2a082ccdb0ae2e68e94f4bc"),
    "Table_2.XLSX": (PMC + "PMC6974521.1/Table_2.XLSX",
                     "687e638ff1cf8597f555dfe6c7566d593c801cdc7cced253f0646bf0861e0fed"),
    TSUMAGARI_FILE: (TSUMAGARI_URL,
                     "b501c18e2703f259a850640342612d63466455def6549433463236afc5830b99"),
}
ADLER_SHA256 = "76879b817b17193205dc9f9a484762e4c6911aae3b8c23b45236fcf9e69ec506"
TSUMAGARI_SHA256 = "fbdb4e4893f64d8aec85abea36537fbd3f64f51f4c37bde0534490391559c505"
LI_SHA256 = "55b7cf29d77aa4bb7319f385e279e29701b0ed5fa699ec7e291f7c09c9f13a2c"
LI, ADLER, TSUMAGARI = "li-2020-oxygen", "adler-2020-hippocampus", "tsumagari-2023-hippocampus"
PAGE_STUDIES = {"paper-reader.html": (LI, ADLER), "study-compare.html": (LI, ADLER, TSUMAGARI)}
DATA_SLOT = re.compile(r'(<script type="application/octet-stream" id="([^"]+)">)([^<]*)(</script>)')


def marker(study):
    return f"__EXPERI_PUBLIC_PAPER_{study}__"


def make_page_template(html: str) -> str:
    """Remove every study payload from an offline page when preparing the public source repository."""
    found = []

    def remove_payload(match):
        study = match[2]
        if study == "study-orthology":
            return match[0]
        if study not in (LI, ADLER, TSUMAGARI) or study in found:
            raise ValueError(f"Unexpected or repeated offline paper slot: {study}")
        found.append(study)
        return match[1] + marker(study) + match[4]

    template = DATA_SLOT.sub(remove_payload, html)
    if tuple(found) not in PAGE_STUDIES.values():
        raise ValueError(f"Incomplete paper page: found {found}")
    return template


def render_page(template, filename, compressed):
    """Fill only declared empty paper slots with verified public study tables."""
    expected = PAGE_STUDIES[filename]
    seen = []

    def insert_payload(match):
        study = match[2]
        if study == "study-orthology":
            return match[0]
        if study not in expected or study in seen or match[3] != marker(study):
            raise ValueError(f"{filename}: missing marker, unexpected payload or duplicate slot for {study}")
        seen.append(study)
        return match[1] + base64.b64encode(compressed[study]).decode("ascii") + match[4]

    document = DATA_SLOT.sub(insert_payload, template)
    if tuple(seen) != expected or "__EXPERI_PUBLIC_PAPER_" in document:
        raise ValueError(f"{filename}: incomplete offline study slots")
    return document.encode("utf-8")


def verify(data, expected, label):
    actual = hashlib.sha256(data).hexdigest()
    if actual != expected:
        raise ValueError(f"{label}: SHA-256 {actual} differs from the reviewed {expected}")
    return data


def read_source(name, local_path):
    url, expected = SOURCES[name]
    if local_path is not None:
        return verify(local_path.read_bytes(), expected, name)
    urls = [url]
    if name == TSUMAGARI_FILE:
        urls.append(PMC + "PMC10598061.1/" + TSUMAGARI_FILE)
    for attempt in range(3):
        request = Request(urls[attempt % len(urls)], headers={"User-Agent": "ExperiTome study asset build/0.5"})
        try:
            with urlopen(request, timeout=60) as response:
                data = response.read(8 * 1024 * 1024)
            return verify(data, expected, name)
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def adler(originals):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream, delimiter="\t", lineterminator="\n")
    times = [f"CT{hour}" for hour in range(2, 47, 4)]
    writer.writerow(["source_table", "source_row", "Majority protein IDs", "Gene names", *times])
    for number, expected_rows in ((1, 1426), (2, 1416)):
        workbook = load_workbook(io.BytesIO(originals[f"Table_{number}.XLSX"]), read_only=True, data_only=True)
        try:
            sheet = workbook[f"Supplementary Data {number}"]
            rows = iter(sheet.values)
            for _ in range(7):
                next(rows)
            fields, labels = next(rows), next(rows)
            if (fields[1:4] != ("Majority protein IDs", "Protein names", "Gene names")
                    or fields[5] != "Mean log10 LFQ intensity" or list(labels[5:]) != times):
                raise ValueError(f"{sheet.title}: unexpected identifier or CT columns")
            count = 0
            for source_row, row in enumerate(rows, start=10):
                if not row[1] or not row[3] or any(v is not None and not math.isfinite(v) for v in row[5:]):
                    raise ValueError(f"{sheet.title}: invalid measurement at source row {source_row}")
                writer.writerow([number, source_row, row[1], row[3], *row[5:]])
                count += 1
            if count != expected_rows:
                raise ValueError(f"{sheet.title}: expected {expected_rows} protein groups, found {count}")
        finally:
            workbook.close()
    return verify(stream.getvalue().encode("utf-8"), ADLER_SHA256, "Adler TSV")


def tsumagari(original):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream, delimiter="\t", lineterminator="\n")
    writer.writerow(["gene_id", "gene_symbol", "log2FC", "qvalue", "source_row",
                     "study_name", "species", "omics", "tissue", "contrast", "source_url"])
    workbook = load_workbook(io.BytesIO(original), read_only=True, data_only=True)
    try:
        rows = iter(workbook["Welch's test"].values)
        header = next(rows)
        fields = ["UniProt accession", "Gene name", "Log2(Hipp_24mo/Hipp_3mo)",
                  "Welch's T-test q-value Hipp_24mo_Hipp_3mo"]
        if any(header.count(field) != 1 for field in fields):
            raise ValueError("Table S3: the expected hippocampus test columns are missing or duplicated")
        indices = [header.index(field) for field in fields]
        accessions = set()
        for source_row, row in enumerate(rows, start=2):
            accession, symbol, effect, q = (row[index] for index in indices)
            if not accession or accession in accessions or not math.isfinite(effect) or not 0 <= q <= 1:
                raise ValueError(f"Table S3: invalid accession or measurement at row {source_row}")
            accessions.add(accession)
            writer.writerow([accession, symbol, effect, q, source_row, "Tsumagari et al. (2023)",
                             "mouse", "protein", "hippocampus", "24 months vs 3 months", TSUMAGARI_URL])
        if len(accessions) != 6910:
            raise ValueError(f"Table S3: expected 6910 unique proteins, found {len(accessions)}")
    finally:
        workbook.close()
    return verify(stream.getvalue().encode("utf-8"), TSUMAGARI_SHA256, "Tsumagari TSV")


def write_asset(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    staged = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
            staged = Path(tmp.name)
            tmp.write(data)
        os.replace(staged, path)
    finally:
        if staged is not None:
            staged.unlink(missing_ok=True)


def gzip_table(data):
    # A blank filename, zero timestamp and platform-neutral gzip header also work on Python 3.11/3.12.
    buffer = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=buffer, mtime=0, compresslevel=9) as packed:
        packed.write(data)
    return buffer.getvalue()


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--site", type=Path, default=Path.cwd(), help="Output site root")
    cli.add_argument("--source-dir", type=Path,
                     help="Read the three published Excel files by their original names instead of downloading")
    cli.add_argument("--tsumagari-workbook", type=Path, help="Use a locally cached copy of the original Table S3")
    cli.add_argument("--template-dir", type=Path, default=Path(__file__).resolve().parent / "paper-pages",
                     help="Directory containing the two reviewed paper page .html.in files")
    args = cli.parse_args()
    originals = {}
    for name in SOURCES:
        local = args.source_dir / name if args.source_dir is not None else None
        if name == TSUMAGARI_FILE and args.tsumagari_workbook is not None:
            local = args.tsumagari_workbook
        originals[name] = read_source(name, local)
    tables = [(ADLER, adler(originals), 2842), (TSUMAGARI, tsumagari(originals[TSUMAGARI_FILE]), 6910)]
    paper_dir = args.site / "atlas" / "papers"
    li = (paper_dir / f"{LI}.tsv.gz").read_bytes()
    verify(gzip.decompress(li), LI_SHA256, "Li TSV")
    compressed = {LI: li}
    compressed.update({study: gzip_table(data) for study, data, _ in tables})
    pages = {}
    for filename in PAGE_STUDIES:
        template = (args.template_dir / (filename + ".in")).read_text(encoding="utf-8")
        pages[filename] = render_page(template, filename, compressed)
    for name, data, rows in tables:
        write_asset(paper_dir / f"{name}.tsv.gz", compressed[name])
        if name == TSUMAGARI:
            write_asset(args.site / "data" / "reference-examples" / f"{name}.tsv", data)
        print(f"{name}: {rows} rows; uncompressed SHA-256 {hashlib.sha256(data).hexdigest()}")
    for filename, data in pages.items():
        write_asset(args.site / "data" / filename, data)
        print(f"{filename}: rebuilt from verified study sources")


if __name__ == "__main__":
    main()
