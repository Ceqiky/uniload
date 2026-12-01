"""Universal Excel (.xlsx) and CSV workload parser & importer for UniLoad.

Supports importing custom department workload spreadsheets:
  - Auto-detects header rows and column semantics (Russian, Kazakh, English)
  - Parses disciplines, semesters, student groups, credits/hours, lecture/lab types,
    degree levels, and assigned teachers (with optional rate, position, degree)
  - Creates or updates teachers, user accounts with personal Telegram invite codes,
    streams, and allocations.
  - Also provides template CSV generation and workspace reset (clean slate or demo seed).
"""
import csv
import io
import re

from database import get_db
from services.tma_auth import new_invite_code
from services.workload_ops import (
    DEGREES_BI,
    OpError,
    POSITIONS_BI,
    _make_short_name,
    _unique_code,
    get_department_settings,
)


HEADER_ALIASES = {
    'discipline': [
        'наименование дисциплины', 'дисциплина', 'предмет',
        'пәннің атауы', 'пән атауы', 'пән', 'discipline', 'subject', 'course', 'name', 'курс',
    ],
    'groups': [
        'учебный поток / группа', 'учебный поток', 'группа', 'группы', 'поток', 'шифр группы',
        'оқу тобы', 'топ', 'топтар', 'group', 'groups', 'stream', 'специальность',
    ],
    'semester': [
        'семестр', 'сем', 'sem', 'semester', 'кезең',
    ],
    'credits': [
        'кредиты', 'кредит саны', 'кредит', 'кред', 'объем кредитов', 'кредит көлемі', 'ects', 'credits', 'cr',
    ],
    'hours': [
        'академиялық сағаттарда', 'академ. часы', 'академические часы', 'часы', 'всего часов', 'объем часов',
        'сағаттар көлемі', 'сағат', 'hours', 'hr',
    ],
    'kind': [
        'тип занятий', 'вид занятий', 'занятия', 'форма занятий', 'вид нагрузки',
        '1-дәріспен', '2-дәріссіз', '1-с лекцией', '2-без лекции', 'дәріспен', 'с лекцией',
        'сабақ түрі', 'type', 'kind',
    ],
    'level': [
        'ступень', 'уровень', 'деңгей', 'level', 'degree',
        'бакалавриат-0', 'магистратура-1', 'докторантура-2',
    ],
    'students': [
        'кол-во студентов', 'количество студентов', 'студенттер саны', 'студент, магистрант, докторант саны',
        'студенты', 'контингент', 'students',
    ],
    'teacher': [
        'преподаватель', 'фио преподавателя', 'фио ппс', 'фио', 'ппс', 'лектор',
        'оқытушының аты-жөні', 'оқытушы', 'аты-жөні', 'teacher', 'instructor', 'lecturer',
    ],
    'rate': [
        'ставка', 'доля ставки', 'кол-во ставок', 'ставкасы', 'мөлшерлеме', 'rate',
    ],
    'position': [
        'должность', 'лауазымы', 'лауазым', 'position',
    ],
    'degree': [
        'ученая степень', 'учёная степень', 'степень', 'звание', 'ғылыми дәрежесі', 'дәреже',
    ],
    'assigned_credits': [
        'назначено кредитов', 'бекітілген кредит', 'распределено', 'assigned',
    ],
    'total_credits': [
        'кредиттерде', 'в кредитах', 'всего кредитов', 'барлығы кредит', 'барлығы кредиттерде',
        'барлығы', 'всего', 'total',
    ],
}

# Words that indicate a row/cell is a section header, total, date placeholder, or non-teacher text
_NON_TEACHER_WORDS = (
    'семестр', 'сем.', 'бакалавр', 'магистр', 'докторант', 'қорытынды',
    'барлығы', 'итого', 'всего', 'төлеу', 'жылға', 'сағат', 'кредит',
    'форма', 'бтту', 'бекітемін', 'келісілді', 'жүктеме', 'технология',
    'модельдеу', 'жүйелер', 'бағдарламалау', 'ақпарат', 'деректер',
    'қосымша', 'тораптар', 'сәулет', 'тәжірибе', 'комиссия', 'сын-пікір',
    '#ref', 'оқу жылы', 'мектеп',
)

# Exact aliases that are only matched as whole header text (never substring)
_EXACT_ONLY_ALIASES = {'курс', 'сағат', 'часы', 'name', 'total', 'барлығы', 'всего'}


def _split_teachers(raw):
    """Splits multiple teachers or abbreviations separated by comma, slash, or period between codes."""
    s = str(raw or '')
    s = re.sub(r'([А-ЯЁӘҒҚҢӨҰҮҺІA-Z]{2,4})\.\s*([А-ЯЁӘҒҚҢӨҰҮҺІA-Z]{2,4})', r'\1, \2', s)
    return [t.strip() for t in re.split(r'[,/]', s) if t.strip()]


def _is_valid_teacher_candidate(val):
    """Returns True if val looks like a real teacher name, FIO, code (e.g. КГА), or vacancy (ВАК1)."""
    s = re.sub(r'\s+', ' ', str(val or '').strip())
    if not s or len(s) < 2 or len(s) > 60:
        return False
    low = s.lower()
    if any(ch in s for ch in ('_', '"', '«', '»', '=', '#', '(', ')', ':', ';')):
        return False
    if any(w in low for w in _NON_TEACHER_WORDS) and low != 'магистранты':
        return False
    # Vacancy / pool markers
    if re.match(r'^(вак|vak)\s*\d*$', low) or low in ('магистранты', 'почасовик', 'почасовики'):
        return True
    # Reject strings with digits (except vacancy codes handled above)
    if re.search(r'\d', s):
        return False
    # Uppercase 2-5 letter code(s)
    if re.match(r'^[А-ЯЁӘҒҚҢӨҰҮҺІA-Z]{2,5}(\s*[\,\.\/]\s*[А-ЯЁӘҒҚҢӨҰҮҺІA-Z]{2,5})*$', s):
        return True
    # Standard FIO: 2-4 capitalized words
    words = s.split()
    if 2 <= len(words) <= 4 and all(re.match(r'^[А-ЯЁӘҒҚҢӨҰҮҺІA-Z][а-яёәғқңөұүһіa-zА-ЯЁӘҒҚҢӨҰҮҺІA-Z\.\-]*$', w) for w in words):
        return True
    return False


def _parse_teacher_identity(raw_name):
    """Normalizes a teacher name or code into (clean_full_name, short_name, code_hint, is_vacancy, is_pool)."""
    s = re.sub(r'\s+', ' ', str(raw_name or '').strip())
    low = s.lower()

    # Vacancies & pools
    m_vac = re.match(r'^(?:вак|vak)\s*(\d*)$', low)
    if m_vac:
        num = m_vac.group(1)
        code = f'ВАК{num}' if num else 'ВАК'
        label = f'ВАК {num}' if num else 'ВАК'
        return label, label, code, True, False
    if low in ('магистранты', 'почасовик', 'почасовики'):
        cap = s.capitalize()
        return cap, cap, 'МАГ' if 'маг' in low else 'ПОЧ', True, True

    # Pure 2-5 uppercase code (e.g. КГА, БАС)
    if re.match(r'^[А-ЯЁӘҒҚҢӨҰҮҺІA-Z]{2,5}$', s):
        return s, s, s.upper(), False, False

    # Format "Фамилия ИО" (e.g. "Бояров БМ" -> "Бояров Б.М.", code "ББМ")
    m_fio_compact = re.match(r'^([А-ЯЁӘҒҚҢӨҰҮҺІA-Z][а-яёәғқңөұүһіa-z\-]+)\s+([А-ЯЁӘҒҚҢӨҰҮҺІA-Z])\.?\s*([А-ЯЁӘҒҚҢӨҰҮҺІA-Z])\.?$', s)
    if m_fio_compact:
        fam, i1, i2 = m_fio_compact.group(1), m_fio_compact.group(2), m_fio_compact.group(3)
        formatted = f'{fam} {i1}.{i2}.'
        code = f'{fam[0].upper()}{i1.upper()}{i2.upper()}'
        return formatted, formatted, code, False, False

    short = _make_short_name(s)
    words = [w for w in re.findall(r'[А-ЯЁӘІҢҒҮҰҚӨҺA-Za-z]+', s) if w]
    code = ''.join(w[0].upper() for w in words[:3]) or 'ПРП'
    return s, short, code, False, False


def _detect_teacher_column(raw_rows, header_idx, col_map, conn=None):
    """Auto-detects the teacher/instructor column by inspecting cell values in data rows
    when the table header does not explicitly label it.
    """
    if 'teacher' in col_map:
        return col_map.get('teacher')

    start_idx = max(0, header_idx + 1)
    sample_rows = raw_rows[start_idx:start_idx + 60]
    if not sample_rows:
        return None

    known_codes = set()
    if conn:
        try:
            for r in conn.execute("SELECT LOWER(code), LOWER(short_name) FROM teachers WHERE code IS NOT NULL").fetchall():
                if r[0]:
                    known_codes.add(r[0].strip())
                if r[1]:
                    known_codes.add(r[1].strip())
        except Exception:
            pass

    max_cols = max((len(r) for r in sample_rows), default=0)
    best_col = None
    best_score = 0

    for c_idx in range(max_cols):
        if c_idx in col_map.values():
            continue
        matches = 0
        non_empty = 0
        for r in sample_rows:
            if c_idx < len(r) and str(r[c_idx]).strip():
                val = str(r[c_idx]).strip()
                non_empty += 1
                parts = _split_teachers(val)
                if parts and all(_is_valid_teacher_candidate(p) for p in parts):
                    matches += 1
                elif known_codes and any(k == val.lower() for k in known_codes):
                    matches += 1

        if (non_empty >= 2 and matches / non_empty >= 0.45 or non_empty == 1 and matches == 1) and matches > best_score:
            best_score = matches
            best_col = c_idx

    return best_col


def _norm_header(cell):
    s = str(cell or '').strip().lower()
    s = re.sub(r'[\n\r\t]+', ' ', s)
    s = re.sub(r'\s+', ' ', s)
    return s


def _match_columns(header_row, sub_rows=None):
    """Maps canonical field name -> column index from a header row (and optional sub-header rows)."""
    mapping = {}
    normed = [_norm_header(c) for c in header_row]
    sub_normed = []
    if sub_rows:
        for sr in sub_rows:
            sub_normed.append([_norm_header(c) for c in sr])

    def _col_sub_texts(idx):
        texts = []
        for sr in sub_normed:
            if idx < len(sr) and sr[idx]:
                texts.append(sr[idx])
        return texts

    # Pass 1: Look in sub-header rows for specific markers like 'кредиттерде' / 'академиялық сағаттарда'
    if sub_normed:
        for idx in range(max((len(sr) for sr in sub_normed), default=len(normed))):
            subs = _col_sub_texts(idx)
            for st in subs:
                if any(k in st for k in ('кредиттерде', 'в кредитах')):
                    mapping['total_credits'] = idx
                elif any(k in st for k in ('академиялық сағаттарда', 'академ. час', 'в часах')) and 'hours' not in mapping:
                    mapping['hours'] = idx

    # Pass 2: Match main header row in priority order
    for field, aliases in HEADER_ALIASES.items():
        if field in mapping:
            continue
        for idx, col_text in enumerate(normed):
            if not col_text or idx in mapping.values():
                continue
            # Never match 'сағатпен төлеу' (hourly pay section) as academic hours
            if field == 'hours' and 'сағатпен төлеу' in col_text:
                continue
            for alias in aliases:
                if col_text == alias:
                    mapping[field] = idx
                    break
                if alias not in _EXACT_ONLY_ALIASES and len(alias) >= 4 and alias in col_text:
                    # For 'total_credits' avoid matching 'барлығы' if sub-header says hours
                    if field == 'total_credits':
                        subs = _col_sub_texts(idx)
                        if any('сағат' in st or 'час' in st for st in subs):
                            continue
                    mapping[field] = idx
                    break
            if field in mapping:
                break

    # Special case: Individual / Kazakhstan Form 1 sheets where col 0 is '№' and col 1 has empty header ''
    # while col 2 is credits and col 3 is groups
    if 'discipline' not in mapping and len(normed) >= 4:
        if normed[0] in ('№', 'n', 'no', '#') and not normed[1] and ('credits' in mapping or 'groups' in mapping):
            mapping['discipline'] = 1

    return mapping


def _extract_sheets_from_bytes(file_bytes, filename=''):
    """Returns list of dicts [{'name': sheet_name, 'rows': [row, ...]}, ...] from .xlsx or CSV/TSV."""
    fname = (filename or '').lower().strip()
    is_xlsx = fname.endswith('.xlsx') or (len(file_bytes) > 4 and file_bytes[:2] == b'PK')

    if is_xlsx:
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        sheets = []
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            sheet_rows = []
            for r in ws.iter_rows(values_only=True):
                if any(c is not None and str(c).strip() != '' for c in r):
                    sheet_rows.append([c if c is not None else '' for c in r])
            if sheet_rows:
                sheets.append({'name': sheet_name, 'rows': sheet_rows})
        return sheets

    # Decode text for CSV / TSV
    text = None
    for enc in ('utf-8-sig', 'utf-8', 'cp1251', 'latin1'):
        try:
            text = file_bytes.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise OpError('import_bad_encoding')

    sample = text[:4096]
    delimiter = ','
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=',;\t|')
        delimiter = dialect.delimiter
    except Exception:
        if sample.count(';') > sample.count(','):
            delimiter = ';'
        elif sample.count('\t') > sample.count(','):
            delimiter = '\t'

    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    rows = [r for r in reader if any(str(c).strip() for c in r)]
    return [{'name': 'CSV', 'rows': rows}] if rows else []


def _extract_rows_from_bytes(file_bytes, filename=''):
    """Returns flattened list of all non-empty rows across all sheets."""
    sheets = _extract_sheets_from_bytes(file_bytes, filename)
    all_rows = []
    for s in sheets:
        all_rows.extend(s['rows'])
    return all_rows


def _parse_float(val, default=0.0):
    if val is None or val == '':
        return default
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace(',', '.')
    m = re.search(r'[-+]?\d*\.?\d+', s)
    return float(m.group(0)) if m else default


def _parse_semester(val):
    if not val:
        return 1
    s = str(val).strip().lower()
    if '2' in s or 'ii' in s or 'чет' in s or 'весен' in s or 'көктем' in s:
        return 2
    m = re.search(r'(\d+)', s)
    if m:
        num = int(m.group(1))
        return 2 if num % 2 == 0 else 1
    return 1


def _parse_kind(val):
    if val is None or val == '':
        return 1
    s = str(val).strip().lower()
    if s == '2' or s.startswith('2-') or 'дәріссіз' in s or 'без лекции' in s:
        return 0
    if s == '1' or s.startswith('1-') or 'дәріспен' in s or 'с лекцией' in s:
        return 1
    if any(w in s for w in ('лаб', 'практ', 'семин', 'спз', 'зерт', 'lab', 'prac')):
        return 0
    return 1


def _parse_level(val):
    if val is None or val == '':
        return 0
    s = str(val).strip().lower()
    if s == '2' or any(w in s for w in ('докт', 'phd')):
        return 2
    if s == '1' or any(w in s for w in ('маг', 'mag', 'master')):
        return 1
    return 0


def _is_unassigned_teacher(name):
    if not name:
        return True
    s = str(name).strip().lower()
    if s in ('-', '—', 'нет', 'no', 'none', '0', 'null', ''):
        return True
    if any(w in s for w in ('свободно', 'не назнач', 'бос', 'тағайындалмаған', 'unassigned')):
        return True
    return False


def parse_and_import_workload(file_bytes, filename='', replace_existing=False):
    """Parses an Excel (.xlsx) or CSV file and imports streams, teachers, and assignments.

    Returns summary dict:
      {
        'streams_imported': int,
        'teachers_imported': int,
        'assignments_imported': int,
        'total_credits': float,
      }
    """
    if not file_bytes:
        raise OpError('import_empty_file')

    sheets = _extract_sheets_from_bytes(file_bytes, filename)
    if not sheets:
        raise OpError('import_empty_file')

    conn = get_db()
    norm = get_department_settings('ru')['norm_credits'] or 65.0

    try:
        if replace_existing:
            conn.execute("DELETE FROM assignments")
            conn.execute("DELETE FROM teacher_requests")
            conn.execute("DELETE FROM load_items")
            conn.execute("DELETE FROM disciplines")
            # Keep admin users intact, remove non-admin teacher accounts & old teachers
            admin_tids = [
                r['teacher_id'] for r in conn.execute(
                    "SELECT teacher_id FROM users WHERE role = 'admin' AND teacher_id IS NOT NULL"
                ).fetchall()
            ]
            conn.execute("DELETE FROM users WHERE role != 'admin'")
            if admin_tids:
                ph = ','.join('?' for _ in admin_tids)
                conn.execute(f"DELETE FROM teachers WHERE id NOT IN ({ph}) AND COALESCE(is_vacancy, 0) = 0", admin_tids)
            else:
                conn.execute("DELETE FROM teachers WHERE COALESCE(is_vacancy, 0) = 0")

        streams_imported = 0
        teachers_created = 0
        assignments_created = 0
        total_credits = 0.0

        # Pass 0: Analyze all sheets to detect master workload sheets, teacher summary sheets (Form 3),
        # and individual per-teacher duplicate sheets, and build a code -> full_name directory.
        sheet_infos = []
        teacher_code_map = {}  # UPPER(code) -> formatted full name (e.g. 'КГА' -> 'Каменский Г.А.')
        teacher_names_found = []

        for sheet in sheets:
            raw_rows = sheet['rows']
            if not raw_rows:
                continue
            top_text = ' '.join(
                str(c).strip() for r in raw_rows[:12] for c in r if str(c).strip()
            ).lower()
            top_compact = re.sub(r'\s+', '', top_text)

            is_form3 = (
                'форма 3' in sheet['name'].lower()
                or '№3форма' in top_compact
                or 'оқытушыларыныңарасындағы' in top_compact
                or 'распределениеучебнойнагрузкимеждупреподавателями' in top_compact
            )
            is_individual_teacher = (
                not is_form3
                and (
                    'оқытушысы' in top_text
                    or 'оқужүктемесі' in top_compact
                    or 'индивидуальнаянагрузка' in top_compact
                )
                and 'бойыншаоқужүктемесініңесебі' not in top_compact
            )

            # Find best header row within first 15 rows using up to 2 sub-header rows
            col_map = {}
            header_idx = -1
            for idx, row in enumerate(raw_rows[:15]):
                sub_rows = raw_rows[idx + 1:idx + 3]
                candidate = _match_columns(row, sub_rows=sub_rows)
                if len(candidate) > len(col_map) and ('discipline' in candidate or 'teacher' in candidate):
                    col_map = candidate
                    header_idx = idx

            sheet_infos.append({
                'name': sheet['name'],
                'rows': raw_rows,
                'is_form3': is_form3,
                'is_individual': is_individual_teacher,
                'col_map': col_map,
                'header_idx': header_idx,
            })

            # Harvest teacher full names from Form 3 or individual sheet names
            if is_form3:
                t_idx = col_map.get('teacher')
                if t_idx is None:
                    t_idx = _detect_teacher_column(raw_rows, max(0, header_idx), col_map, conn)
                if t_idx is None:
                    t_idx = 1
                start_r = (header_idx + 1) if header_idx >= 0 else 0
                for r in raw_rows[start_r:]:
                    if t_idx < len(r) and str(r[t_idx]).strip():
                        cand_t = str(r[t_idx]).strip()
                        if _is_valid_teacher_candidate(cand_t):
                            full_n, short_n, code_h, is_vac, is_pool = _parse_teacher_identity(cand_t)
                            if code_h and not is_vac:
                                teacher_code_map.setdefault(code_h, full_n)
                            teacher_names_found.append(cand_t)
            elif is_individual_teacher:
                sname = sheet['name'].strip()
                if _is_valid_teacher_candidate(sname):
                    full_n, short_n, code_h, is_vac, is_pool = _parse_teacher_identity(sname)
                    if code_h and not is_vac:
                        teacher_code_map.setdefault(code_h, full_n)

        has_master_sheet = any(
            not info['is_form3'] and not info['is_individual']
            and 'discipline' in info['col_map']
            and ('groups' in info['col_map'] or 'credits' in info['col_map'])
            for info in sheet_infos
        )

        # Pre-register valid teachers from Form 3 directory so unassigned staff/vacancies exist
        for t_raw_dir in teacher_names_found:
            _, is_new_t = _ensure_teacher_and_user(conn, t_raw_dir, norm=norm, code_map=teacher_code_map)
            if is_new_t:
                teachers_created += 1

        last_valid_col_map = None

        for info in sheet_infos:
            sheet_name = info['name']
            raw_rows = info['rows']

            # Skip Form 3 (already harvested) and per-teacher duplicate sheets when master sheet is present
            if info['is_form3']:
                continue
            if has_master_sheet and info['is_individual']:
                continue

            # Infer default semester / level from sheet name (e.g. "2 сем", "Магистратура")
            s_name_lower = sheet_name.lower()
            default_sem = 2 if any(w in s_name_lower for w in ('2 сем', 'сем 2', '2-сем', 'весен', 'spring', 'ii сем')) else 1
            default_level = 1 if any(w in s_name_lower for w in ('маг', 'mag', 'master', 'phd', 'докт')) else 0

            col_map = dict(info['col_map'])
            header_idx = info['header_idx']

            if col_map:
                last_valid_col_map = col_map
                # Skip sub-header rows right below main header if they contain only column sub-labels
                skip_sub = 0
                for sub_r in raw_rows[header_idx + 1:header_idx + 3]:
                    sub_txt = ' '.join(str(c).strip().lower() for c in sub_r if str(c).strip())
                    if any(k in sub_txt for k in ('академиялық сағаттарда', 'кредиттерде', 'педагогикалық тәжірибе')):
                        skip_sub += 1
                    else:
                        break
                data_rows = raw_rows[header_idx + 1 + skip_sub:]
            elif last_valid_col_map and len(raw_rows[0]) >= max(last_valid_col_map.values(), default=0) + 1:
                col_map = dict(last_valid_col_map)
                data_rows = raw_rows
            else:
                sample_len = len(raw_rows[0]) if raw_rows else 0
                if sample_len >= 2:
                    col_map = {'discipline': 0, 'groups': 1}
                    if sample_len >= 3:
                        col_map['credits'] = 2
                    if sample_len >= 4:
                        col_map['semester'] = 3
                    if sample_len >= 5:
                        col_map['teacher'] = 4
                    data_rows = raw_rows
                else:
                    continue

            # Auto-detect unlabelled teacher column by cell patterns
            if 'teacher' not in col_map and header_idx >= 0:
                t_col = _detect_teacher_column(raw_rows, header_idx, col_map, conn)
                if t_col is not None:
                    col_map['teacher'] = t_col

            if 'discipline' not in col_map and 'teacher' not in col_map:
                continue

            def make_get_cell(cmap):
                def _get(row, key, default=''):
                    idx = cmap.get(key)
                    if idx is None or idx >= len(row):
                        return default
                    val = row[idx]
                    return str(val).strip() if val is not None else default
                return _get

            get_cell = make_get_cell(col_map)
            current_sem = default_sem
            current_level = default_level
            last_disc_name = ''

            for row in data_rows:
                # Detect in-table section headers (semesters and degree levels)
                row_str = ' '.join(str(c).strip() for c in row if str(c).strip()).lower()
                non_empty_cnt = len([c for c in row if str(c).strip()])
                if ('семестр' in row_str or 'сем.' in row_str) and non_empty_cnt <= 5:
                    if any(w in row_str for w in ('2 семестр', '2-семестр', 'ii семестр', 'көктем', 'весен', 'spring')):
                        current_sem = 2
                    elif any(w in row_str for w in ('1 семестр', '1-семестр', 'i семестр', 'күз', 'осен', 'autumn', 'fall')):
                        current_sem = 1
                    if 'магистр' in row_str:
                        current_level = 1
                    elif 'докторант' in row_str:
                        current_level = 2
                    elif 'бакалавр' in row_str:
                        current_level = 0
                    continue

                disc_name = get_cell(row, 'discipline')
                teacher_raw = get_cell(row, 'teacher')
                if not teacher_raw and info['is_individual'] and _is_valid_teacher_candidate(sheet_name):
                    teacher_raw = sheet_name

                # Skip summary/total/header artifact rows
                if disc_name and any(w in disc_name.lower() for w in (
                    'итого:', 'итого ', 'всего:', 'барлығы', 'total', 'бтту', 'бекітемін',
                    'оқу жылына', 'қорытынды', 'жылға ', 'бойынша барлығы',
                )):
                    continue

                # Forward-fill discipline for merged cells across multi-stream blocks
                if disc_name:
                    last_disc_name = disc_name
                elif last_disc_name and (get_cell(row, 'groups') or get_cell(row, 'credits') or get_cell(row, 'total_credits')):
                    disc_name = last_disc_name

                # Case 1: Teacher-only directory sheet (no discipline column or empty discipline)
                if not disc_name and teacher_raw and not _is_unassigned_teacher(teacher_raw):
                    for t_name in _split_teachers(teacher_raw):
                        if not _is_valid_teacher_candidate(t_name):
                            continue
                        _, is_new_t = _ensure_teacher_and_user(
                            conn,
                            t_name,
                            rate_val=_parse_float(get_cell(row, 'rate'), 1.0),
                            pos_raw=get_cell(row, 'position'),
                            deg_raw=get_cell(row, 'degree'),
                            norm=norm,
                            code_map=teacher_code_map,
                        )
                        if is_new_t:
                            teachers_created += 1
                    continue

                if not disc_name:
                    continue

                groups = get_cell(row, 'groups') or 'Поток-1'
                sem_val = get_cell(row, 'semester')
                semester = _parse_semester(sem_val) if sem_val else current_sem
                kind = _parse_kind(get_cell(row, 'kind'))
                lvl_val = get_cell(row, 'level')
                level = _parse_level(lvl_val) if lvl_val else current_level
                students = int(_parse_float(get_cell(row, 'students'), 25) or 25)

                credits = _parse_float(get_cell(row, 'credits'), 0.0)
                tot_cr_raw = get_cell(row, 'total_credits')
                has_tot_cr = ('total_credits' in col_map and tot_cr_raw != '')
                tot_cr = _parse_float(tot_cr_raw, 0.0) if has_tot_cr else 0.0
                if has_tot_cr and tot_cr == 0.0 and not teacher_raw:
                    # Skip 0-credit commission/review rows in Form 1
                    continue
                if tot_cr > 0:
                    credits = tot_cr
                hours = _parse_float(get_cell(row, 'hours'), 0.0)
                if credits <= 0 and hours > 0:
                    credits = round(hours / 30.0, 1)
                if credits <= 0:
                    credits = 5.0
                if hours <= 0:
                    hours = round(credits * 30.0, 1)

                # Upsert discipline
                d_row = conn.execute(
                    "SELECT id FROM disciplines WHERE LOWER(COALESCE(name_ru, name)) = LOWER(?) AND semester = ?",
                    (disc_name, semester),
                ).fetchone()
                if d_row:
                    disc_id = d_row['id']
                else:
                    cur = conn.execute(
                        """INSERT INTO disciplines (name, name_ru, name_kk, semester, degree_level, credits, hours, has_lecture)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                        (disc_name, disc_name, disc_name, semester, level, credits, hours, kind),
                    )
                    disc_id = cur.lastrowid

                # Check if identical load_item already exists (e.g. split rows in exported CSV)
                li_row = conn.execute(
                    """SELECT id, credits FROM load_items
                       WHERE discipline_id = ? AND LOWER(groups) = LOWER(?) AND has_lecture = ?""",
                    (disc_id, groups, kind),
                ).fetchone()
                if li_row:
                    item_id = li_row['id']
                else:
                    cur = conn.execute(
                        """INSERT INTO load_items (discipline_id, groups, student_count, has_lecture, degree_level, credits, academic_hours)
                           VALUES (?, ?, ?, ?, ?, ?, ?)""",
                        (disc_id, groups, students, kind, level, credits, hours),
                    )
                    item_id = cur.lastrowid
                    streams_imported += 1
                    total_credits += credits

                # Assign teacher(s) if present (aggregate duplicate codes on the same row, e.g. "БСС, БСС")
                if teacher_raw and not _is_unassigned_teacher(teacher_raw):
                    raw_teachers = [t for t in _split_teachers(teacher_raw) if _is_valid_teacher_candidate(t)]
                    if raw_teachers:
                        share_cr = round(credits / len(raw_teachers), 2)
                        tid_shares = {}
                        for t_item in raw_teachers:
                            tid, is_new_t = _ensure_teacher_and_user(
                                conn,
                                t_item,
                                rate_val=_parse_float(get_cell(row, 'rate'), 1.0),
                                pos_raw=get_cell(row, 'position'),
                                deg_raw=get_cell(row, 'degree'),
                                norm=norm,
                                code_map=teacher_code_map,
                            )
                            if is_new_t:
                                teachers_created += 1
                            tid_shares[tid] = tid_shares.get(tid, 0.0) + share_cr

                        for tid, t_share in tid_shares.items():
                            t_share_r = round(t_share, 1)
                            existing_a = conn.execute(
                                "SELECT id FROM assignments WHERE load_item_id = ? AND teacher_id = ?",
                                (item_id, tid),
                            ).fetchone()
                            if not existing_a:
                                role_ru = 'Лектор и практик' if kind else 'Преподаватель практики'
                                role_kk = 'Дәріскер және практик' if kind else 'Практика оқытушысы'
                                conn.execute(
                                    """INSERT INTO assignments (load_item_id, teacher_id, assigned_credits, assigned_hours, role, role_ru, role_kk, status)
                                       VALUES (?, ?, ?, ?, ?, ?, ?, 'Утверждено')""",
                                    (item_id, tid, t_share_r, round(t_share_r * 30.0, 1), role_ru, role_ru, role_kk),
                                )
                                assignments_created += 1

        if streams_imported == 0 and teachers_created == 0:
            raise OpError('import_no_columns')

        conn.execute(
            "INSERT INTO audit_logs (action, details) VALUES ('IMPORT', ?)",
            (f'streams={streams_imported}, teachers={teachers_created}, assigns={assignments_created}',),
        )
        conn.commit()
    finally:
        conn.close()

    return {
        'streams_imported': streams_imported,
        'teachers_imported': teachers_created,
        'assignments_imported': assignments_created,
        'total_credits': round(total_credits, 1),
    }


def _ensure_teacher_and_user(conn, raw_name, rate_val=1.0, pos_raw='', deg_raw='', norm=65.0, code_map=None):
    """Finds or creates a teacher card and corresponding user account with an invite link."""
    clean_name, short_name, code_hint, is_vacancy, is_pool = _parse_teacher_identity(raw_name)

    # Resolve 2-5 letter code to full name from Form 3 directory if available
    if code_map and code_hint in code_map and clean_name == code_hint:
        resolved = code_map[code_hint]
        clean_name, short_name, _, _, _ = _parse_teacher_identity(resolved)

    row = conn.execute(
        """SELECT id, short_name FROM teachers
           WHERE UPPER(COALESCE(code, '')) = UPPER(?)
              OR LOWER(short_name) = LOWER(?)
              OR LOWER(full_name) = LOWER(?)""",
        (code_hint, short_name, clean_name),
    ).fetchone()
    if row:
        tid = row['id']
        short_name = row['short_name'] or short_name
        is_new = False
    else:
        rate = max(0.1, min(2.0, round(float(rate_val or 1.0), 2)))
        pos_ru, pos_kk = POSITIONS_BI.get(pos_raw, (pos_raw or 'Старший преподаватель', pos_raw or 'Аға оқытушы'))
        deg_ru, deg_kk = DEGREES_BI.get(deg_raw, (deg_raw or 'Магистр', deg_raw or 'Магистр'))
        if is_vacancy:
            pos_ru, pos_kk = ('Вакансия', 'Бос орын') if not is_pool else ('Почасовой фонд', 'Сағаттық қор')
            deg_ru, deg_kk = ('—', '—')
        target = round(rate * norm, 1)

        code = _unique_code(conn, code_hint, clean_name, is_vacancy)

        target_sem1 = round(target / 2.0, 1)
        target_sem2 = round(target - target_sem1, 1)
        cur = conn.execute(
            """INSERT INTO teachers
               (code, full_name, short_name, position, position_ru, position_kk,
                degree, degree_ru, degree_kk, rate, target_credits_sem1, target_credits_sem2, target_credits_year, is_vacancy)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (code, clean_name, short_name, pos_ru, pos_ru, pos_kk, deg_ru, deg_ru, deg_kk,
             rate, target_sem1, target_sem2, target, 1 if is_vacancy else 0),
        )
        tid = cur.lastrowid
        is_new = True

    if not is_vacancy:
        u_row = conn.execute("SELECT id FROM users WHERE teacher_id = ?", (tid,)).fetchone()
        if not u_row:
            conn.execute(
                "INSERT INTO users (full_name, role, teacher_id, invite_code) VALUES (?, 'teacher', ?, ?)",
                (short_name, tid, new_invite_code()),
            )
    return tid, is_new


def generate_import_template_csv():
    """Returns a clean UTF-8 CSV template that any head of department can fill in Excel."""
    output = io.StringIO()
    writer = csv.writer(output, delimiter=',', quoting=csv.QUOTE_MINIMAL)
    writer.writerow([
        "Семестр",
        "Ступень",
        "Наименование дисциплины",
        "Тип занятий",
        "Учебный поток / Группа",
        "Кол-во студентов",
        "Кредиты",
        "Преподаватель",
        "Ставка",
        "Должность",
    ])
    writer.writerow([
        "1 сем", "Бакалавриат", "Алгоритмы и структуры данных", "Лекция",
        "ИС-21, ВТ-21", 50, 5, "Иванов Иван Иванович", 1.0, "Доцент",
    ])
    writer.writerow([
        "1 сем", "Бакалавриат", "Базы данных", "Лекция",
        "ИС-22", 25, 5, "Петрова Анна Сергеевна", 1.0, "Старший преподаватель",
    ])
    writer.writerow([
        "2 сем", "Бакалавриат", "Машинное обучение", "Лекция",
        "ИИ-21", 30, 5, "Свободно (не назначено)", "", "",
    ])
    return output.getvalue()


def reset_department_workspace(mode='empty', caller_user=None):
    """Resets workspace either to a clean empty department ('empty') or demo dataset ('demo').
    Preserves the calling admin's user account and Telegram link so they stay logged in.
    """
    if mode not in ('empty', 'demo'):
        raise OpError('bad_request')

    caller_tg = caller_user.get('telegram_id') if caller_user else None
    caller_name = caller_user.get('full_name') if caller_user else 'Заведующий кафедрой'
    caller_uname = caller_user.get('username') if caller_user else None

    if mode == 'demo':
        from seed_data import seed_database
        from services.user_service import ensure_default_users
        seed_database()
        ensure_default_users()
        if caller_tg:
            conn = get_db()
            admin = conn.execute("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").fetchone()
            if admin:
                conn.execute(
                    "UPDATE users SET telegram_id = ?, username = COALESCE(?, username) WHERE id = ?",
                    (caller_tg, caller_uname, admin['id']),
                )
                conn.commit()
            conn.close()
        return

    # mode == 'empty': clear curriculum and other teachers, keep caller as admin
    conn = get_db()
    try:
        conn.execute("DELETE FROM assignments")
        conn.execute("DELETE FROM teacher_requests")
        conn.execute("DELETE FROM load_items")
        conn.execute("DELETE FROM disciplines")
        conn.execute("DELETE FROM users WHERE role != 'admin'")

        # Keep only the calling admin and standard hourly/vacancy pools
        if caller_user and caller_user.get('id'):
            conn.execute("DELETE FROM users WHERE id != ?", (caller_user['id'],))
            admin_tid = caller_user.get('teacher_id')
            if admin_tid:
                conn.execute("DELETE FROM teachers WHERE id != ?", (admin_tid,))
            else:
                conn.execute("DELETE FROM teachers")
        else:
            conn.execute("DELETE FROM teachers")

        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('RESET_EMPTY', ?)", (caller_name,))
        conn.commit()
    finally:
        conn.close()
