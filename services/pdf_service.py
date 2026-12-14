"""Server-side A4 PDF generator for official university Form №2 and Form №3.
Produces clean, print-ready A4 PDF files without browser URL headers/footers."""
import os
from fpdf import FPDF

from i18n import t
from services.load_service import get_teacher_profile
from services.report_service import get_form_3_data
from services.workload_ops import get_department_settings

_BUNDLED_FONTS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'static', 'fonts'
)

_FONT_CANDIDATES = [
    (
        os.path.join(_BUNDLED_FONTS_DIR, 'DejaVuSerif.ttf'),
        os.path.join(_BUNDLED_FONTS_DIR, 'DejaVuSerif-Bold.ttf'),
    ),
    (
        '/System/Library/Fonts/Supplemental/Times New Roman.ttf',
        '/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf',
    ),
    (
        '/System/Library/Fonts/Supplemental/Arial.ttf',
        '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    ),
    (
        '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    ),
    (
        '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
    ),
    (
        '/system/fonts/NotoSerif-Regular.ttf',
        '/system/fonts/NotoSerif-Bold.ttf',
    ),
    (
        '/system/fonts/Roboto-Regular.ttf',
        '/system/fonts/Roboto-Bold.ttf',
    ),
]


def _fmt_num(val):
    try:
        f = float(val or 0)
        return str(int(f)) if f.is_integer() else f'{f:.1f}'
    except (TypeError, ValueError):
        return str(val or '')


def _make_pdf(orientation='P'):
    pdf = FPDF(orientation=orientation, unit='mm', format='A4')
    pdf.set_auto_page_break(auto=True, margin=12)
    for reg, bold in _FONT_CANDIDATES:
        if os.path.exists(reg) and os.path.exists(bold):
            pdf.add_font('DocSerif', '', reg)
            pdf.add_font('DocSerif', 'B', bold)
            return pdf
    raise RuntimeError('No Unicode TrueType font found on system')


def _draw_row(pdf, widths, texts, aligns, bold=False, fill=False, font_size=8.5, line_h=4.6):
    """Draws a bordered table row with automatic multi-line wrapping and page-break safety."""
    pdf.set_font('DocSerif', 'B' if bold else '', font_size)
    lines_per_cell = []
    max_lines = 1
    for w, txt in zip(widths, texts):
        wrapped = pdf.multi_cell(w - 1.6, line_h, str(txt), dry_run=True, output='LINES')
        if not wrapped:
            wrapped = ['']
        lines_per_cell.append(wrapped)
        if len(wrapped) > max_lines:
            max_lines = len(wrapped)

    row_h = max(line_h + 1.4, max_lines * line_h + 1.2)
    if pdf.get_y() + row_h > pdf.h - pdf.b_margin:
        pdf.add_page()

    x0 = pdf.get_x()
    y0 = pdf.get_y()
    for i, (w, wrapped, align) in enumerate(zip(widths, lines_per_cell, aligns)):
        cx = x0 + sum(widths[:i])
        pdf.rect(cx, y0, w, row_h, style='DF' if fill else 'D')
        block_h = len(wrapped) * line_h
        ty = y0 + (row_h - block_h) / 2.0
        for j, line in enumerate(wrapped):
            pdf.set_xy(cx + 0.8, ty + j * line_h)
            pdf.cell(w - 1.6, line_h, line, border=0, align=align)
    pdf.set_xy(x0, y0 + row_h)


def build_form2_pdf(teacher_id, lang='ru'):
    """Generates A4 Portrait PDF bytes for Form №2 (Individual Teacher Plan)."""
    p = get_teacher_profile(teacher_id)
    if not p:
        return None
    dept = get_department_settings(lang)

    pdf = _make_pdf('P')
    pdf.set_margins(12, 12, 12)
    pdf.add_page()
    usable_w = pdf.w - 24  # 186 mm

    # Top university & form mark
    pdf.set_font('DocSerif', 'B', 10.5)
    pdf.cell(usable_w / 2, 5.5, t('form2_official_header'), align='L')
    pdf.cell(usable_w / 2, 5.5, t('form2_title'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    # Approval / Agreement two-column header
    y_app = pdf.get_y()
    pdf.set_font('DocSerif', 'B', 9)
    pdf.set_xy(12, y_app)
    pdf.cell(88, 4.5, t('approved_by'), new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('DocSerif', '', 8.8)
    pdf.multi_cell(88, 4.2, 'Директор института ____________ Ержанова Ж.К.\n«___» ____________ 2022 ж. / г.')
    y_left_end = pdf.get_y()

    pdf.set_xy(12 + usable_w - 88, y_app)
    pdf.set_font('DocSerif', 'B', 9)
    pdf.cell(88, 4.5, t('agreed_by'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.set_xy(12 + usable_w - 88, y_app + 4.5)
    pdf.set_font('DocSerif', '', 8.8)
    pdf.multi_cell(88, 4.2, 'Специалист УМУ ____________\n«___» ____________ 2022 ж. / г.', align='R')
    pdf.set_y(max(y_left_end, pdf.get_y()) + 3)

    # Department & Teacher Title
    pdf.set_font('DocSerif', 'B', 10.5)
    pdf.cell(usable_w, 5.5, dept['name'], align='C', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('DocSerif', 'B', 12)
    pdf.cell(usable_w, 6.5, p['teacher']['full_name'], align='C', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('DocSerif', 'B', 9.5)
    pdf.cell(usable_w, 5, f"УЧЕБНАЯ НАГРУЗКА НА {dept['academic_year']} УЧЕБНЫЙ ГОД" if lang == 'ru'
             else f"{dept['academic_year']} ОҚУ ЖЫЛЫНА АРНАЛҒАН ОҚУ ЖҮКТЕМЕСІ",
             align='C', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('DocSerif', '', 8.8)
    sub_info = (
        f"{t('position')}: {p['teacher']['position']}   |   "
        f"{t('degree')}: {p['teacher']['degree']}   |   "
        f"{t('rate')}: {p['teacher']['rate']} ({t('target_norm')}: {_fmt_num(p['target_year'])} {t('credits_unit')})"
    )
    pdf.cell(usable_w, 5, sub_info, align='C', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    widths = [8, 64, 13, 35, 12, 19, 15, 10, 10]  # sum = 186 mm
    aligns = ['C', 'L', 'C', 'C', 'C', 'C', 'C', 'C', 'C']
    headers = [
        '№',
        t('course_name'),
        t('credits_unit').capitalize(),
        t('group'),
        'Студ.',
        t('lesson_type_col'),
        t('control_col'),
        t('credits_unit'),
        t('hours'),
    ]

    pdf.set_fill_color(242, 244, 247)
    for sem_title, items, tot_lbl, sem_cr in [
        (t('sem1_daytime'), p['sem1_items'], t('sem1_total_label'), p['sem1_credits']),
        (t('sem2_daytime'), p['sem2_items'], t('sem2_total_label'), p['sem2_credits']),
    ]:
        pdf.set_font('DocSerif', 'B', 9.2)
        pdf.cell(usable_w, 5.5, sem_title.upper(), new_x='LMARGIN', new_y='NEXT')
        _draw_row(pdf, widths, headers, ['C'] * 9, bold=True, fill=True, font_size=8.2, line_h=4.1)

        if items:
            for idx, it in enumerate(items, 1):
                ltype = t('with_lecture') if it['has_lecture'] == 1 else t('without_lecture')
                exam = (
                    t('exam_test') if it['exam_type'] == 1
                    else (t('exam_oral') if it['exam_type'] == 0
                          else (t('exam_diff') if it['exam_type'] == 2 else t('exam_pass')))
                )
                _draw_row(pdf, widths, [
                    idx,
                    it['discipline_name'],
                    _fmt_num(it['course_credits']),
                    it['groups'],
                    it['student_count'] or '',
                    ltype,
                    exam,
                    _fmt_num(it['assigned_credits']),
                    _fmt_num(it['assigned_hours']),
                ], aligns, font_size=8.3, line_h=4.2)
        else:
            _draw_row(pdf, [usable_w], ['—'], ['C'], font_size=8.3, line_h=4.5)

        _draw_row(
            pdf,
            [sum(widths[:7]), widths[7], widths[8]],
            [tot_lbl, _fmt_num(sem_cr), _fmt_num(sem_cr * 30)],
            ['R', 'C', 'C'],
            bold=True,
            fill=True,
            font_size=8.5,
            line_h=4.5,
        )
        pdf.ln(2.5)

    # Annual total row
    pdf.set_fill_color(228, 240, 253)
    _draw_row(
        pdf,
        [sum(widths[:7]), widths[7], widths[8]],
        [t('year_total_label'), _fmt_num(p['total_credits']), _fmt_num(p['total_hours'])],
        ['R', 'C', 'C'],
        bold=True,
        fill=True,
        font_size=9,
        line_h=5,
    )
    pdf.ln(6)

    # Signatures
    if pdf.get_y() + 18 > pdf.h - pdf.b_margin:
        pdf.add_page()
    y_sig = pdf.get_y()
    col_w = usable_w / 3.0
    pdf.set_font('DocSerif', '', 8.8)
    pdf.set_xy(12, y_sig)
    pdf.multi_cell(col_w - 2, 4.3, f"Зав. кафедрой:\n_________ {dept['head_name'] or 'Бапиев И.М.'}")
    pdf.set_xy(12 + col_w, y_sig)
    pdf.multi_cell(col_w - 2, 4.3, f"{t('reviewed_by')}\n_________ {p['teacher']['short_name']}", align='C')
    pdf.set_xy(12 + 2 * col_w, y_sig)
    pdf.multi_cell(col_w, 4.3, "Директор института:\n_________ Ержанова Ж.К.", align='R')

    return bytes(pdf.output())


def build_form3_pdf(lang='ru'):
    """Generates A4 Landscape PDF bytes for Form №3 (Department Summary Sheet)."""
    f3 = get_form_3_data()
    dept = get_department_settings(lang)

    pdf = _make_pdf('L')
    pdf.set_margins(10, 10, 10)
    pdf.add_page()
    usable_w = pdf.w - 20  # 277 mm

    pdf.set_font('DocSerif', 'B', 10.5)
    pdf.cell(usable_w / 2, 5, t('form3_official_header'), align='L')
    pdf.cell(usable_w / 2, 5, t('form3_title'), align='R', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(1)

    pdf.set_font('DocSerif', 'B', 11.5)
    title_txt = (
        f"РАСПРЕДЕЛЕНИЕ УЧЕБНОЙ НАГРУЗКИ КАФЕДРЫ «{dept['name_ru']}» НА {dept['academic_year']} УЧ. ГОД"
        if lang == 'ru'
        else f"«{dept['name_kk']}» КАФЕДРАСЫНЫҢ {dept['academic_year']} ОҚУ ЖЫЛЫНА ЖҮКТЕМЕ БӨЛІНІСІ"
    )
    pdf.cell(usable_w, 6, title_txt, align='C', new_x='LMARGIN', new_y='NEXT')
    pdf.set_font('DocSerif', '', 8.5)
    pdf.cell(usable_w, 4.5, t('form3_official_sub'), align='C', new_x='LMARGIN', new_y='NEXT')
    pdf.ln(2)

    # 15 columns summing to 277 mm
    w = [8, 44, 15, 42, 12, 14, 14, 14, 16, 14, 14, 16, 18, 20, 16]
    aligns = ['C', 'L', 'C', 'L', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'C', 'C']

    # Two-tier header
    pdf.set_fill_color(242, 244, 247)
    pdf.set_font('DocSerif', 'B', 8)
    x0, y0 = pdf.get_x(), pdf.get_y()
    h1, h2 = 5.5, 5.5
    tot_h = h1 + h2

    single_cols = [
        (0, '№'),
        (1, t('fio')),
        (2, t('code')),
        (3, t('position')),
        (4, t('rate')),
        (5, t('norm')),
        (12, t('total_year_cred')),
        (13, t('hours')),
        (14, '±'),
    ]
    for idx, label in single_cols:
        cx = x0 + sum(w[:idx])
        pdf.rect(cx, y0, w[idx], tot_h, style='DF')
        wrapped = pdf.multi_cell(w[idx] - 1, 3.8, label, dry_run=True, output='LINES') or ['']
        ty = y0 + (tot_h - len(wrapped) * 3.8) / 2
        for j, ln in enumerate(wrapped):
            pdf.set_xy(cx + 0.5, ty + j * 3.8)
            pdf.cell(w[idx] - 1, 3.8, ln, align='C')

    # Grouped Semester 1 (cols 6,7,8) and Semester 2 (cols 9,10,11)
    for start_idx, sem_lbl in [(6, 'I семестр'), (9, 'II семестр')]:
        gx = x0 + sum(w[:start_idx])
        gw = sum(w[start_idx:start_idx + 3])
        pdf.rect(gx, y0, gw, h1, style='DF')
        pdf.set_xy(gx, y0 + 0.8)
        pdf.cell(gw, 4, sem_lbl, align='C')
        for offset, sub_lbl in enumerate(['Бак.', 'Маг.', t('view_all')]):
            sx = x0 + sum(w[:start_idx + offset])
            sw = w[start_idx + offset]
            pdf.rect(sx, y0 + h1, sw, h2, style='DF')
            pdf.set_xy(sx, y0 + h1 + 0.8)
            pdf.cell(sw, 4, sub_lbl, align='C')

    pdf.set_xy(x0, y0 + tot_h)

    for r in f3['rows']:
        delta_s = f"+{_fmt_num(r['delta'])}" if r['delta'] > 0 else _fmt_num(r['delta'])
        _draw_row(pdf, w, [
            r['num'],
            r['short_name'],
            r['code'],
            r['position'],
            r['rate'],
            _fmt_num(r['target']),
            _fmt_num(r['sem1_bach']),
            _fmt_num(r['sem1_mast']),
            _fmt_num(r['sem1_total']),
            _fmt_num(r['sem2_bach']),
            _fmt_num(r['sem2_mast']),
            _fmt_num(r['sem2_total']),
            _fmt_num(r['year_total']),
            _fmt_num(r['year_hours']),
            delta_s,
        ], aligns, font_size=8.1, line_h=4.0)

    # Totals footer
    w_tot = [sum(w[:5])] + w[5:]
    a_tot = ['R'] + ['C'] * 10
    _draw_row(pdf, w_tot, [
        t('total_all'),
        '—',
        _fmt_num(f3['tot_sem1_bach']),
        _fmt_num(f3['tot_sem1_mast']),
        _fmt_num(f3['tot_sem1']),
        _fmt_num(f3['tot_sem2_bach']),
        _fmt_num(f3['tot_sem2_mast']),
        _fmt_num(f3['tot_sem2']),
        _fmt_num(f3['tot_year']),
        _fmt_num(f3['tot_hours']),
        '—',
    ], a_tot, bold=True, fill=True, font_size=8.3, line_h=4.4)

    pdf.ln(6)
    if pdf.get_y() + 14 > pdf.h - pdf.b_margin:
        pdf.add_page()
    y_sig = pdf.get_y()
    col_w = usable_w / 3.0
    pdf.set_font('DocSerif', '', 8.8)
    pdf.set_xy(10, y_sig)
    pdf.multi_cell(col_w - 4, 4.3, f"{t('head_signature')}\n«___» ____________ 2022 ж. / г.")
    pdf.set_xy(10 + col_w, y_sig)
    pdf.multi_cell(col_w - 4, 4.3, f"{t('director_signature')}\n«___» ____________ 2022 ж. / г.", align='C')
    pdf.set_xy(10 + 2 * col_w, y_sig)
    pdf.multi_cell(col_w, 4.3, f"{t('methodist_signature')}\n«___» ____________ 2022 ж. / г.", align='R')

    return bytes(pdf.output())
