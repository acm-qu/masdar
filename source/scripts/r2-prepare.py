#!/usr/bin/env python3
"""One-off: stage the old site's R2 bucket for import into the cPanel deployment.

The old MongoDB (titles, types, statuses) is gone, so metadata is rebuilt from the R2 keys
(CODE_YYYY-MM-DD_..._resources.ext) and the folder names inside each zip. Runs locally:

    set -a; . ./.env; set +a          # ACCESS_KEY_ID, SECRET_ACCESS_KEY, R2_LINK (S3 endpoint)
    python3 -I source/scripts/r2-prepare.py <stage-dir>

Writes <stage-dir>/files/<id>/<key> (zips redacted), manifest.json for scripts/import-r2.js,
and redactions.csv. Re-running skips files already downloaded. R2 originals are never modified.
"""
import collections, csv, datetime, hashlib, json, os, re, subprocess, sys, zipfile
import xml.etree.ElementTree as ET

BUCKET = 'qu-edu-content'
STAGE = sys.argv[1]
ENDPOINT = os.environ['R2_LINK'].rstrip('/')
BASE = ENDPOINT if ENDPOINT.endswith('/' + BUCKET) else f'{ENDPOINT}/{BUCKET}'
AUTH = f"user = \"{os.environ['ACCESS_KEY_ID']}:{os.environ['SECRET_ACCESS_KEY']}\"\n"

# First-day uploads (Apr 28-29) have no course in the key: guessed from zip contents and upload order.
GUESS = {
    '1777399713692-dfcec11ff9e51b02.zip': ('PHYS194', 'high'),
    '1777399874004-a35b0a56469ac711.rar': ('PHYS194', 'low'),
    '1777442310090-fe01b91f716b25ef.zip': ('CMPS151', 'high'),
    '1777442398140-93df1de30efd41d8.zip': ('PHYS194', 'high'),
    '1777442505069-7013a155ecaa733b.zip': ('CMPS251', 'low'),
    '1777442648378-68f5473c003200dc.zip': ('CMPE263', 'high'),
    '1777442796282-ed21d6997991430a.zip': ('CMPE263', 'medium'),
    '1777443118041-581771218c787e9a.zip': ('PHYS193', 'medium'),
    '1777443369137-ee6d3f2c7e3b9841.zip': ('PHYS193', 'high'),
    '1777443523503-c41358b19bf6776a.zip': ('PHYS193', 'high'),
    '1777443575920-a4335cb4e0c8bc15.zip': ('ELEC201', 'high'),
    '1777444123267-0545f25a986bef1e.zip': ('HIST121', 'low'),
    '1777444388340-9c8bdad7b87961cd.zip': ('MATH102', 'high'),
    '1777444480635-968f7b0d98792141.zip': ('MATH211', 'medium'),
    '1777484492367-79a4c8eab1f24166.zip': ('MATH101', 'high'),
    '1777484526618-6f2451d3f654cc02.zip': ('MATH102', 'medium'),
    '1777484705671-e354c57b7fabf3ee.zip': ('CHEM101', 'high'),
    '1777484744864-9d379a3757feb80b.zip': ('CHEM101', 'high'),
    '1777484784194-07b82aa65197592d.zip': ('CHEM101', 'medium'),
    '1777484837660-1d3145e2c8eb1996.zip': ('CHEM101', 'medium'),
    '1777485049463-15df288d1f057857.zip': ('CMPS205', 'high'),
    '1777485302152-65dbb71a416eace2.zip': ('PHYS191', 'high'),
    '1777485357589-42e731f3a3cb15a9.zip': ('PHYS191', 'medium'),
    '1777485417672-01fe4922d47cef95.zip': ('PHYS191', 'medium'),
    '1777485797178-8072b9c875222581.zip': ('MATH211', 'medium'),
    '1777485863478-d1a3ba9503ba5791.zip': ('MATH211', 'medium'),
    '1777485892466-14e76042e794eb1f.zip': ('MATH211', 'high'),
    '1777485923260-621accdcba63d05e.zip': ('CMPE263', 'high'),
    '1777485989915-a1c67e13d08d8ab5.zip': ('CMPE263', 'high'),
    '1777486133315-d5fafc102bb2aae6.zip': ('CMPE263', 'high'),
    '1777486163416-5377c4844f131b60.pdf': ('CMPE263', 'low'),
}
SKIP = {'test.docx', 'test.zip'}
# Same size and entry list, different ETag: imported, flagged for moderators.
POSSIBLE_DUPLICATES = {
    '1777443118041-581771218c787e9a.zip', '1777485357589-42e731f3a3cb15a9.zip',
    '1777444480635-968f7b0d98792141.zip', '1777485863478-d1a3ba9503ba5791.zip',
}
# Content is personal (graded attempts, evaluations, named submissions): held pending for review.
PRIVACY_HOLD = {
    '1777442796282-ed21d6997991430a.zip': 'Blackboard "Review Test Submission" printouts (graded attempts)',
    '1777485989915-a1c67e13d08d8ab5.zip': 'Blackboard "Review Test Submission" printouts (graded attempts)',
    'CMPS380_2026-05-27_01-18-26_resources.zip': 'quiz attempt printouts (Respondus)',
    'CMPS307_2026-05-27_01-36-29_resources.zip': 'peer evaluation and personal contribution form',
    'CMPE455_2026-05-27_01-02-23_resources.zip': 'group project report naming students',
    'CMPS323_2026-05-27_00-56-20_resources.zip': "one student's homework submissions",
    'GENG200_2026-05-27_02-08-31_resources.zip': 'homework submission',
    # found by scanning document text (not just entry names) for student ids
    '1777442398140-93df1de30efd41d8.zip': 'lab reports with a student id',
    'CMPS312_2026-05-27_01-47-47_resources.zip': 'assignment sheet with a student id',
    'CMPS350_2026-05-27_00-59-40_resources.zip': 'project report with student ids',
    'CMPS351_2026-05-27_02-24-05_resources.zip': 'homework with a student id',
    'CMPS380_2026-05-27_01-19-35_resources.zip': 'project reports with student ids',
    'DAWA111_2026-06-01_13-50-02_resources.zip': 'research paper with a student id',
    'ENGL203_2026-11-22_13-52-42_resources.pptx': 'presentation with a student id',
    'GENG200_2026-05-27_02-08-56_resources.zip': 'assignment reports with student ids',
    'GENG300_2026-05-27_01-24-48_resources.zip': 'nested archive file named with a student name and id',
    'GENG300_2026-05-27_01-25-21_resources.zip': 'homework files named after a student',
    'GENG300_2026-05-27_01-28-30_resources.zip': 'homework with a student id',
    'MATH231_2026-05-27_02-02-01_resources.zip': 'project report with a student id',
}
# Zip entries: personal photos/screenshots are dropped; student ids and names are cut from paths.
DROP = re.compile(r'(^|/)(\._)?(WhatsApp Image[^/]*|IMG-\d{8}-WA\d+[^/]*|Screenshot[ _]\d{4}-[^/]*)$', re.I)  # ._ = macOS AppleDouble twin
RENAMES = [
    (re.compile(r'[_\s-](?:[A-Za-z]{2})?(?:20\d{7}|\d{7})(?=[._\s/-]|$)'), ''),  # QU student ids
    (re.compile(r'(_GROUP\d+)(?:_[A-Z]+)+(?=[./]|$)'), r'\1'),                    # _GROUP8_NAME_NAME
    (re.compile(r'(_SOL)_[A-Z]+(?=[./]|$)'), r'\1'),                              # _SOL_NAME
]
TYPES = [  # first match wins, against the zip's top folders (or file names)
    ('assignment', r'project|submission|homework|hws?\b|assignment|البحث'),
    ('exam', r'exam|midterm|final|quiz|past|test|اختبار|أسئلة|اسئلة|مراجعة|باستات|revision|review'),
    ('solution', r'solution|answer|key\b|إجابة|اجابة'),
    ('lecture-notes', r'lecture|lecutre|lecure|slide|notes?\b|chapter|textbook|section|سلايدات|ملخص|grammer|worksheet'),
    ('assignment', r'lab|exercise|practice'),
]
DEPT = {
    'CMPS': ('College of Engineering', 'Computer Science & Engineering Department'),
    'CMPE': ('College of Engineering', 'Computer Science & Engineering Department'),
    'ELEC': ('College of Engineering', 'Electrical Engineering Department'),
    'GENG': ('College of Engineering', 'General Engineering Department'),
    'MATH': ('College of Arts and Sciences', 'Mathematics and Statistics Department'),
    'STAT': ('College of Arts and Sciences', 'Mathematics and Statistics Department'),
    'PHYS': ('College of Arts and Sciences', 'Physics and Material Sciences Department'),
    'CHEM': ('College of Arts and Sciences', 'Chemistry & Earth Sciences Department'),
    'ENGL': ('College of Arts and Sciences', 'English Literature and Linguistics Department'),
    'ARAB': ('College of Arts and Sciences', 'Arabic Language Department'),
    'HIST': ('College of Arts and Sciences', 'Humanities Department'),
    'DAWA': ('College of Sharia and Islamic Studies', 'Islamic Culture & Preaching Department'),
    'ECON': ('College of Business and Economics', 'Finance and Economics Department'),
    'MAGT': ('College of Business and Economics', 'Management and Marketing Department'),
}
NAMED = re.compile(r'^([A-Z]{4}\d{3})_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_resources\.\w+$')
NS = {'s': 'http://s3.amazonaws.com/doc/2006-03-01/'}


def curl(*args, url):
    # credentials go through a stdin config so they never appear in argv
    return subprocess.run(['curl', '-sS', '-f', '-m', '900', '-K', '-', '--aws-sigv4', 'aws:amz:auto:s3', *args, url],
                          input=AUTH.encode(), capture_output=True, check=True).stdout


def list_bucket():
    objs, token = [], None
    while True:
        q = 'list-type=2' + (f'&continuation-token={token}' if token else '')
        root = ET.fromstring(curl(url=f'{BASE}?{q}'))
        objs += [dict(key=c.findtext('s:Key', namespaces=NS), size=int(c.findtext('s:Size', namespaces=NS)),
                      modified=c.findtext('s:LastModified', namespaces=NS),
                      etag=c.findtext('s:ETag', namespaces=NS).strip('"')) for c in root.findall('s:Contents', NS)]
        token = root.findtext('s:NextContinuationToken', namespaces=NS)
        if not token:
            return objs


def download(obj, dest):
    if os.path.exists(dest) and os.path.getsize(dest) == obj['size']:
        return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    curl('-o', dest + '.part', url=f"{BASE}/{obj['key']}")
    assert os.path.getsize(dest + '.part') == obj['size'], f"size mismatch {obj['key']}"
    if '-' not in obj['etag']:  # single-part upload: ETag is the md5
        assert hashlib.md5(open(dest + '.part', 'rb').read()).hexdigest() == obj['etag'], f"md5 mismatch {obj['key']}"
    os.replace(dest + '.part', dest)


def redact_name(name):
    for rx, rep in RENAMES:
        name = rx.sub(rep, name)
    return name


def redact_zip(src, dest, log, key):
    """Copies src to dest without dropped entries and with redacted names. Returns entry names."""
    with zipfile.ZipFile(src) as zin:
        plan = [(i, None if DROP.search(i.filename) else redact_name(i.filename)) for i in zin.infolist()]
        if all(new == i.filename for i, new in plan):
            return [i.filename for i in zin.infolist() if not i.is_dir()], False
        tmp = dest + '.part'
        with zipfile.ZipFile(tmp, 'w') as zout:
            for info, new in plan:
                if new is None:
                    log.append((key, info.filename, 'removed'))
                    continue
                # rewriting a legacy-encoded (non-UTF-8 flagged) name would garble it
                assert info.filename.isascii() or info.flag_bits & 0x800, f'non-UTF-8 name in {key}'
                if new != info.filename:
                    log.append((key, info.filename, f'renamed -> {new}'))
                out = zipfile.ZipInfo(new, info.date_time)
                out.compress_type, out.external_attr, out.create_system = info.compress_type, info.external_attr, info.create_system
                zout.writestr(out, zin.read(info))
        with zipfile.ZipFile(tmp) as check:
            assert check.testzip() is None, f'bad rewrite {key}'
            names = [i.filename for i in check.infolist() if not i.is_dir()]
        os.replace(tmp, dest)
        return names, True


def describe(code, names, uploaded):
    folders = [f for f, _ in collections.Counter(n.split('/')[0] for n in names if '/' in n).most_common() if f][:3]
    hay = ' '.join(folders or names[:10]).lower()
    rtype = next((t for t, rx in TYPES if re.search(rx, hay)), 'other')
    label = ' / '.join(folders) if folders else (names[0].rsplit('.', 1)[0] if len(names) == 1 else rtype.replace('-', ' '))
    return rtype, f'{code} {label} ({uploaded:%Y-%m-%d})'[:200]


def main():
    raw, files = os.path.join(STAGE, 'raw'), os.path.join(STAGE, 'files')
    log, resources = [], []
    for obj in list_bucket():
        key = obj['key']
        if key in SKIP:
            log.append((key, '', 'skipped: test file'))
            continue
        m = NAMED.match(key)
        code, confidence = (m[1], 'from-name') if m else GUESS[key]
        rid = hashlib.md5(key.encode()).hexdigest()[:24]
        src, dest = os.path.join(raw, key), os.path.join(files, rid, key)
        download(obj, src)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        names = []
        if key.lower().endswith('.zip'):
            names, changed = redact_zip(src, dest, log, key)
            if not changed and not os.path.exists(dest):
                os.link(src, dest)
        elif not os.path.exists(dest):
            os.link(src, dest)
        uploaded = datetime.datetime.fromisoformat(obj['modified'].replace('Z', '+00:00'))
        rtype, title = describe(code, names or [key], uploaded)
        tags = ['imported-r2']
        if confidence in ('medium', 'low'):
            tags.append('needs-review')
        if confidence == 'low':
            tags.append('low-confidence-course')
        if key in POSSIBLE_DUPLICATES:
            tags.append('possible-duplicate')
        if key in PRIVACY_HOLD:
            tags.append('privacy-review')
            log.append((key, '', f'held pending: privacy-review ({PRIVACY_HOLD[key]})'))
        approved = confidence in ('from-name', 'high') and key not in PRIVACY_HOLD
        resources.append(dict(
            id=rid, courseCode=code, title=title, type=rtype, year=None,
            description=('Imported from the old site. Contents: ' + '; '.join(names[:8]))[:500] if names else 'Imported from the old site.',
            fileUrl=f'/files/{rid}/{key}', fileName=key, fileSize=os.path.getsize(dest),
            uploadDate=uploaded.isoformat(), tags=tags, status='approved' if approved else 'pending',
            r2Key=key, courseConfidence=confidence))
    approved_codes = {r['courseCode'] for r in resources if r['status'] == 'approved'}
    courses = [dict(id=hashlib.md5(f'course:{c}'.encode()).hexdigest()[:24], courseCode=c, courseName=c,
                    college=DEPT[c[:4]][0], department=DEPT[c[:4]][1],
                    status='approved' if c in approved_codes else 'pending')
               for c in sorted({r['courseCode'] for r in resources})]
    json.dump(dict(courses=courses, resources=resources), open(os.path.join(STAGE, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)
    with open(os.path.join(STAGE, 'redactions.csv'), 'w', newline='') as f:
        csv.writer(f).writerows([('file', 'entry', 'action'), *log])
    st = collections.Counter(r['status'] for r in resources)
    print(f"resources {len(resources)} {dict(st)}; courses {len(courses)} "
          f"{dict(collections.Counter(c['status'] for c in courses))}; "
          f"bytes {sum(r['fileSize'] for r in resources)}; log {dict(collections.Counter(a.split(' ')[0] for _, _, a in log))}")


if __name__ == '__main__':
    main()
