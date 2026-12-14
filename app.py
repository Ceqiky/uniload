from flask import Flask, render_template, request, redirect, url_for, flash, jsonify, Response, session, g
import os
import json
import config
from database import get_db, init_db, migrate
from seed_data import seed_database
from i18n import t, get_current_lang
from routes_tma import tma_bp
from services.bot_webhook import bot_bp, ensure_webhook_registered
from services.load_service import get_dashboard_summary, get_all_teachers_load, get_teacher_profile
from services.allocator_service import get_recommendations, auto_allocate_remaining
from services.pdf_service import build_form2_pdf, build_form3_pdf
from services.report_service import get_form_3_data, generate_form3_csv
from services.user_service import ensure_default_users
from services.gsheets_service import export_google_sheets_csv

app = Flask(__name__)
app.secret_key = config.SECRET_KEY
app.register_blueprint(tma_bp)
app.register_blueprint(bot_bp)

def ensure_database_ready():
    """Ensure database exists and is populated with initial data."""
    try:
        conn = get_db()
        c = conn.cursor()
        c.execute("SELECT count(*) FROM teachers")
        count = c.fetchone()[0]
        conn.close()
        if count == 0:
            seed_database()
    except Exception:
        seed_database()

ensure_database_ready()

if config.PUBLIC_BASE_URL.startswith('https://') and not app.testing:
    ensure_webhook_registered(config.PUBLIC_BASE_URL)


@app.before_request
def before_request():
    if not app.testing and config.BOT_TOKEN:
        base = config.PUBLIC_BASE_URL
        if not base and request.headers.get('X-Forwarded-Proto') == 'https' and request.host:
            base = f'https://{request.host}'
        if base:
            ensure_webhook_registered(base)
    if request.blueprint in ('tma', 'bot'):
        return
    migrate()
    ensure_default_users()
    query_lang = request.args.get('lang')
    if query_lang in ['ru', 'kk']:
        session['lang'] = query_lang
    g.lang = session.get('lang', 'ru')

@app.context_processor
def inject_i18n():
    return dict(t=t, current_lang=get_current_lang())

@app.route('/set-lang/<lang>')
def set_lang(lang):
    if lang in ['ru', 'kk']:
        session['lang'] = lang
    next_url = request.args.get('next')
    if next_url and next_url.startswith('/'):
        return redirect(next_url)
    return redirect(request.referrer or url_for('dashboard'))

# Jinja custom filter for number formatting
@app.template_filter('num')
def num_filter(val):
    try:
        val_f = float(val)
        if val_f.is_integer():
            return int(val_f)
        return f"{val_f:.1f}"
    except (ValueError, TypeError):
        return val

# ----------------- DASHBOARD -----------------
@app.route('/')
def dashboard():
    summary = get_dashboard_summary()
    teachers = get_all_teachers_load()
    
    top_loaded = sorted(teachers, key=lambda x: x['actual_year'], reverse=True)[:5]
    underloaded_list = [t for t in teachers if t['status_code'] == 'underload'][:5]

    conn = get_db()
    c = conn.cursor()
    audit_logs = c.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 5").fetchall()
    conn.close()

    return render_template(
        'index.html',
        summary=summary,
        top_loaded=top_loaded,
        underloaded_list=underloaded_list,
        audit_logs=audit_logs
    )

# ----------------- TEACHERS -----------------
@app.route('/teachers')
def teachers():
    status_filter = request.args.get('status', 'all')
    search_query = request.args.get('q', '').strip().lower()

    teachers_list = get_all_teachers_load()

    if status_filter != 'all':
        teachers_list = [t for t in teachers_list if t['status_code'] == status_filter]

    if search_query:
        teachers_list = [
            t for t in teachers_list
            if search_query in t['full_name'].lower()
            or search_query in t['short_name'].lower()
            or search_query in t['code'].lower()
            or search_query in (t['competencies'] or '').lower()
        ]

    return render_template('teachers.html', teachers=teachers_list, current_filter=status_filter, search_query=search_query)

@app.route('/teachers/add', methods=['POST'])
def add_teacher():
    full_name = request.form.get('full_name', '').strip()
    short_name = request.form.get('short_name', '').strip()
    code = request.form.get('code', '').strip().upper()
    position = request.form.get('position', 'Преподаватель')
    degree = request.form.get('degree', 'Магистр')
    rate = float(request.form.get('rate', 1.0))
    competencies = request.form.get('competencies', '').strip()
    email = request.form.get('email', '').strip()
    phone = request.form.get('phone', '').strip()

    target_year = rate * 65.0
    target_sem1 = round(target_year / 2, 1)
    target_sem2 = round(target_year / 2, 1)

    conn = get_db()
    c = conn.cursor()
    try:
        c.execute("""
            INSERT INTO teachers (full_name, short_name, code, position, position_ru, position_kk, degree, degree_ru, degree_kk, rate, target_credits_sem1, target_credits_sem2, target_credits_year, competencies, email, phone)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (full_name, short_name, code, position, position, position, degree, degree, degree, rate, target_sem1, target_sem2, target_year, competencies, email, phone))
        c.execute("INSERT INTO audit_logs (action, details) VALUES ('Добавление / Қосу', ?)", (f"{short_name} ({code})",))
        conn.commit()
        msg = f"Преподаватель «{short_name}» успешно добавлен!" if g.lang == 'ru' else f"«{short_name}» оқытушысы сәтті қосылды!"
        flash(msg, "success")
    except Exception as e:
        flash(f"Error / Қате: {str(e)}", "danger")
    finally:
        conn.close()

    return redirect(url_for('teachers'))

@app.route('/teachers/edit/<int:id>', methods=['POST'])
def edit_teacher(id):
    full_name = request.form.get('full_name', '').strip()
    short_name = request.form.get('short_name', '').strip()
    code = request.form.get('code', '').strip().upper()
    position = request.form.get('position', 'Преподаватель')
    degree = request.form.get('degree', 'Магистр')
    rate = float(request.form.get('rate', 1.0))
    competencies = request.form.get('competencies', '').strip()
    email = request.form.get('email', '').strip()
    phone = request.form.get('phone', '').strip()

    target_year = rate * 65.0
    target_sem1 = round(target_year / 2, 1)
    target_sem2 = round(target_year / 2, 1)

    conn = get_db()
    c = conn.cursor()
    try:
        c.execute("""
            UPDATE teachers
            SET full_name = ?, short_name = ?, code = ?, position = ?, position_ru = ?, position_kk = ?,
                degree = ?, degree_ru = ?, degree_kk = ?, rate = ?,
                target_credits_sem1 = ?, target_credits_sem2 = ?, target_credits_year = ?,
                competencies = ?, email = ?, phone = ?
            WHERE id = ?
        """, (full_name, short_name, code, position, position, position, degree, degree, degree, rate, target_sem1, target_sem2, target_year, competencies, email, phone, id))
        c.execute("INSERT INTO audit_logs (action, details) VALUES ('Редактирование / Өңдеу', ?)", (f"{short_name}",))
        conn.commit()
        msg = f"Данные преподавателя «{short_name}» успешно обновлены!" if g.lang == 'ru' else f"«{short_name}» деректері жаңартылды!"
        flash(msg, "success")
    except Exception as e:
        flash(f"Error / Қате: {str(e)}", "danger")
    finally:
        conn.close()

    return redirect(url_for('teachers'))

@app.route('/teachers/delete/<int:id>', methods=['POST'])
def delete_teacher(id):
    conn = get_db()
    c = conn.cursor()
    teacher = c.execute("SELECT short_name FROM teachers WHERE id = ?", (id,)).fetchone()
    name = teacher['short_name'] if teacher else str(id)
    c.execute("DELETE FROM assignments WHERE teacher_id = ?", (id,))
    c.execute("DELETE FROM teachers WHERE id = ?", (id,))
    c.execute("INSERT INTO audit_logs (action, details) VALUES ('Удаление / Өшіру', ?)", (f"{name}",))
    conn.commit()
    conn.close()
    msg = f"Преподаватель «{name}» и его назначения удалены." if g.lang == 'ru' else f"«{name}» оқытушысы өшірілді."
    flash(msg, "warning")
    return redirect(url_for('teachers'))

@app.route('/teachers/<int:id>')
def teacher_detail(id):
    profile = get_teacher_profile(id)
    if not profile:
        msg = "Преподаватель не найден!" if g.lang == 'ru' else "Оқытушы табылмады!"
        flash(msg, "danger")
        return redirect(url_for('teachers'))
    return render_template('teacher_detail.html', p=profile)

# ----------------- DISCIPLINES -----------------
@app.route('/disciplines')
def disciplines():
    semester_filter = request.args.get('semester', 'all')
    degree_filter = request.args.get('degree', 'all')
    search_query = request.args.get('q', '').strip().lower()

    conn = get_db()
    c = conn.cursor()

    query = """
        SELECT d.id, d.name, d.name_ru, d.name_kk, d.semester, d.degree_level, d.credits, d.hours, d.has_lecture,
               d.coursework_type, d.exam_type, d.category,
               COUNT(li.id) as streams_count,
               COALESCE(SUM(li.credits), 0) as total_curriculum_credits,
               COALESCE((
                   SELECT SUM(a.assigned_credits)
                   FROM assignments a
                   JOIN load_items li2 ON a.load_item_id = li2.id
                   WHERE li2.discipline_id = d.id
               ), 0) as assigned_credits
        FROM disciplines d
        LEFT JOIN load_items li ON d.id = li.discipline_id
        GROUP BY d.id
        ORDER BY d.semester ASC, d.name ASC
    """
    all_disciplines = [dict(row) for row in c.execute(query).fetchall()]
    conn.close()

    filtered = []
    lang = get_current_lang()

    for d in all_disciplines:
        req = d['total_curriculum_credits']
        ass = d['assigned_credits']
        if req == 0:
            d['status'] = 'empty'
            d['status_label'] = 'Нет нагрузки' if lang == 'ru' else 'Жүктеме жоқ'
            d['badge_class'] = 'secondary'
        elif ass >= req:
            d['status'] = 'full'
            d['status_label'] = 'Полностью распределено' if lang == 'ru' else 'Толық бөлінді'
            d['badge_class'] = 'success'
        elif ass > 0:
            d['status'] = 'partial'
            d['status_label'] = 'Частично распределено' if lang == 'ru' else 'Жартылай бөлінді'
            d['badge_class'] = 'warning'
        else:
            d['status'] = 'none'
            d['status_label'] = 'Не распределено' if lang == 'ru' else 'Бөлінбеген'
            d['badge_class'] = 'danger'

        d['display_name'] = d['name_kk'] if lang == 'kk' and d.get('name_kk') else (d.get('name_ru') or d['name'])

        if semester_filter != 'all' and str(d['semester']) != semester_filter:
            continue
        if degree_filter != 'all' and str(d['degree_level']) != degree_filter:
            continue
        if search_query and search_query not in d['display_name'].lower():
            continue

        filtered.append(d)

    return render_template(
        'disciplines.html',
        disciplines=filtered,
        semester_filter=semester_filter,
        degree_filter=degree_filter,
        search_query=search_query
    )

@app.route('/disciplines/add', methods=['POST'])
def add_discipline():
    name = request.form.get('name', '').strip()
    semester = int(request.form.get('semester', 1))
    degree_level = int(request.form.get('degree_level', 0))
    credits = float(request.form.get('credits', 5.0))
    groups = request.form.get('groups', '').strip()
    student_count = int(request.form.get('student_count', 20))
    has_lecture = int(request.form.get('has_lecture', 1))
    coursework_type = int(request.form.get('coursework_type', 0))
    exam_type = int(request.form.get('exam_type', 1))

    conn = get_db()
    c = conn.cursor()
    c.execute("""
        INSERT INTO disciplines (name, name_ru, name_kk, semester, degree_level, credits, hours, has_lecture, coursework_type, exam_type, category)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Профильные')
    """, (name, name, name, semester, degree_level, credits, credits * 30.0, has_lecture, coursework_type, exam_type))
    disc_id = c.lastrowid

    c.execute("""
        INSERT INTO load_items (discipline_id, groups, student_count, has_lecture, coursework_type, exam_type, degree_level, credits, academic_hours)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (disc_id, groups or 'Группа-1', student_count, has_lecture, coursework_type, exam_type, degree_level, credits, credits * 30.0))

    c.execute("INSERT INTO audit_logs (action, details) VALUES ('Пән / Дисциплина қосу', ?)", (f"«{name}» ({credits} кред)",))
    conn.commit()
    conn.close()

    msg = f"Дисциплина «{name}» успешно добавлена!" if g.lang == 'ru' else f"«{name}» пәні сәтті қосылды!"
    flash(msg, "success")
    return redirect(url_for('disciplines'))

@app.route('/disciplines/delete/<int:id>', methods=['POST'])
def delete_discipline(id):
    conn = get_db()
    c = conn.cursor()
    disc = c.execute("SELECT name FROM disciplines WHERE id = ?", (id,)).fetchone()
    name = disc['name'] if disc else str(id)
    c.execute("DELETE FROM load_items WHERE discipline_id = ?", (id,))
    c.execute("DELETE FROM disciplines WHERE id = ?", (id,))
    c.execute("INSERT INTO audit_logs (action, details) VALUES ('Пән / Дисциплина өшіру', ?)", (f"«{name}»",))
    conn.commit()
    conn.close()
    msg = f"Дисциплина «{name}» удалена." if g.lang == 'ru' else f"«{name}» пәні өшірілді."
    flash(msg, "warning")
    return redirect(url_for('disciplines'))

# ----------------- DISTRIBUTION WORKBENCH -----------------
@app.route('/distribution')
def distribution():
    sem = request.args.get('semester', '1')
    deg = request.args.get('degree', 'all')
    search = request.args.get('q', '').strip().lower()
    lang = get_current_lang()

    conn = get_db()
    c = conn.cursor()

    query = """
        SELECT li.id as load_item_id, li.groups, li.student_count, li.credits,
               li.has_lecture, li.coursework_type, li.exam_type, li.degree_level,
               d.id as discipline_id, d.name as discipline_name, d.name_ru, d.name_kk, d.semester,
               COALESCE((
                   SELECT SUM(a.assigned_credits) FROM assignments a WHERE a.load_item_id = li.id
               ), 0) as assigned_credits
        FROM load_items li
        JOIN disciplines d ON li.discipline_id = d.id
        WHERE 1=1
    """
    params = []
    if sem != 'all':
        query += " AND d.semester = ?"
        params.append(int(sem))
    if deg != 'all':
        query += " AND li.degree_level = ?"
        params.append(int(deg))

    query += " ORDER BY d.semester ASC, d.name ASC, li.groups ASC"

    raw_items = [dict(r) for r in c.execute(query, params).fetchall()]

    for item in raw_items:
        assignments = c.execute("""
            SELECT a.id, a.assigned_credits, a.role, a.role_ru, a.role_kk, t.id as teacher_id, t.short_name, t.code
            FROM assignments a
            JOIN teachers t ON a.teacher_id = t.id
            WHERE a.load_item_id = ?
        """, (item['load_item_id'],)).fetchall()
        
        proc_assigns = []
        for a in assignments:
            ad = dict(a)
            if lang == 'kk' and ad.get('role_kk'):
                ad['role'] = ad['role_kk']
            elif lang == 'ru' and ad.get('role_ru'):
                ad['role'] = ad['role_ru']
            proc_assigns.append(ad)

        item['assignments'] = proc_assigns
        item['remaining_credits'] = round(item['credits'] - item['assigned_credits'], 2)
        item['display_name'] = item['name_kk'] if lang == 'kk' and item.get('name_kk') else (item.get('name_ru') or item['discipline_name'])

    teachers = c.execute("SELECT id, short_name, code, rate, target_credits_year FROM teachers WHERE is_active = 1 ORDER BY short_name ASC").fetchall()
    conn.close()

    if search:
        raw_items = [i for i in raw_items if search in i['display_name'].lower() or search in i['groups'].lower()]

    return render_template(
        'distribution.html',
        items=raw_items,
        teachers=teachers,
        current_sem=sem,
        current_deg=deg,
        search_query=search
    )

@app.route('/distribution/assign', methods=['POST'])
def assign_load():
    load_item_id = int(request.form.get('load_item_id'))
    teacher_id = int(request.form.get('teacher_id'))
    credits = float(request.form.get('credits', 5.0))
    role = request.form.get('role', 'Преподаватель')

    role_ru = 'Преподаватель'
    role_kk = 'Оқытушы'
    if 'Лектор' in role:
        role_ru = 'Лектор'
        role_kk = 'Лектор'
    elif 'Практик' in role:
        role_ru = 'Практик'
        role_kk = 'Практик'
    elif 'Руководитель' in role or 'Жетекші' in role:
        role_ru = 'Руководитель'
        role_kk = 'Жетекші'

    conn = get_db()
    c = conn.cursor()

    status_str = 'Утверждено' if g.lang == 'ru' else 'Бекітілді'
    c.execute("""
        INSERT INTO assignments (load_item_id, teacher_id, assigned_credits, assigned_hours, role, role_ru, role_kk, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (load_item_id, teacher_id, credits, credits * 30.0, role, role_ru, role_kk, status_str))

    t_rec = c.execute("SELECT short_name FROM teachers WHERE id = ?", (teacher_id,)).fetchone()
    c.execute("INSERT INTO audit_logs (action, details) VALUES ('Жүктеме тағайындау / Назначение', ?)",
              (f"«{t_rec['short_name']}» — {credits} кред",))

    conn.commit()
    conn.close()

    msg = f"Нагрузка ({credits} кред) успешно назначена преподавателю «{t_rec['short_name']}»!" if g.lang == 'ru' else f"Жүктеме ({credits} кред) «{t_rec['short_name']}» оқытушысына сәтті бекітілді!"
    flash(msg, "success")
    return redirect(request.referrer or url_for('distribution'))

@app.route('/distribution/remove/<int:id>', methods=['POST'])
def remove_assignment(id):
    conn = get_db()
    c = conn.cursor()
    c.execute("DELETE FROM assignments WHERE id = ?", (id,))
    c.execute("INSERT INTO audit_logs (action, details) VALUES ('Тағайындауды жою / Удаление', ?)", (f"#{id}",))
    conn.commit()
    conn.close()
    msg = "Назначение успешно удалено." if g.lang == 'ru' else "Тағайындау өшірілді."
    flash(msg, "info")
    return redirect(request.referrer or url_for('distribution'))

# ----------------- SMART ASSISTANT -----------------
@app.route('/assistant')
def assistant():
    data = get_recommendations()
    return render_template('assistant.html', data=data)

@app.route('/assistant/auto-allocate', methods=['POST'])
def auto_allocate():
    result = auto_allocate_remaining()
    if result['assigned_count'] > 0:
        if g.lang == 'ru':
            msg = f"Умный помощник автоматически распределил {result['assigned_count']} дисциплин на {result['total_credits']} кредитов!"
        else:
            msg = f"Зияткерлік көмекші {result['assigned_count']} жүктеме бойынша {result['total_credits']} кредитті автоматты түрде бөлді!"
        flash(msg, "success")
    else:
        msg = "Нет нераспределенных дисциплин или свободных преподавателей." if g.lang == 'ru' else "Бөлу үшін бос пәндер немесе сәйкес мұғалімдер табылмады."
        flash(msg, "info")
    return redirect(url_for('assistant'))

# ----------------- ANALYTICS -----------------
@app.route('/analytics')
def analytics():
    summary = get_dashboard_summary()
    teachers = get_all_teachers_load()

    teacher_names = [t['short_name'] for t in teachers]
    teacher_actuals = [t['actual_year'] for t in teachers]
    teacher_targets = [t['target_credits_year'] for t in teachers]
    teacher_status_colors = [
        '#dc3545' if t['status_code'] == 'overload' else ('#ffc107' if t['status_code'] == 'underload' else '#198754')
        for t in teachers
    ]

    return render_template(
        'analytics.html',
        summary=summary,
        teachers=teachers,
        chart_names=json.dumps(teacher_names),
        chart_actuals=json.dumps(teacher_actuals),
        chart_targets=json.dumps(teacher_targets),
        chart_colors=json.dumps(teacher_status_colors)
    )

# ----------------- REPORTS -----------------
@app.route('/reports')
def reports():
    teachers = get_all_teachers_load()
    form3 = get_form_3_data()
    return render_template('reports.html', teachers=teachers, form3=form3)

@app.route('/reports/form3')
def report_form3():
    form3 = get_form_3_data()
    return render_template('report_form3.html', form3=form3)

@app.route('/reports/form3/export-csv')
def export_form3_csv():
    csv_data = generate_form3_csv()
    filename = "forma_3_nagruzka_2022_2023.csv" if g.lang == 'ru' else "forma_3_zhukteme_2022_2023.csv"
    return Response(
        csv_data,
        mimetype="text/csv; charset=utf-8-sig",
        headers={"Content-Disposition": f"attachment;filename={filename}"}
    )

@app.route('/reports/form2/<int:teacher_id>')
def report_form2(teacher_id):
    profile = get_teacher_profile(teacher_id)
    if not profile:
        msg = "Преподаватель не найден!" if g.lang == 'ru' else "Оқытушы табылмады!"
        flash(msg, "danger")
        return redirect(url_for('reports'))
    return render_template('report_form2.html', p=profile)

@app.route('/reports/form3/pdf')
def report_form3_pdf():
    return Response(
        build_form3_pdf(get_current_lang()),
        mimetype='application/pdf',
        headers={'Content-Disposition': 'attachment; filename=forma_3_kafedra.pdf'},
    )

@app.route('/reports/form2/<int:teacher_id>/pdf')
def report_form2_pdf(teacher_id):
    pdf_bytes = build_form2_pdf(teacher_id, get_current_lang())
    if not pdf_bytes:
        return redirect(url_for('reports'))
    return Response(
        pdf_bytes,
        mimetype='application/pdf',
        headers={'Content-Disposition': f'attachment; filename=forma_2_{teacher_id}.pdf'},
    )

# ----------------- MOBILE TELEGRAM MINI APP -----------------
def _tma_asset_version():
    base = os.path.join(app.root_path, 'static')
    mtimes = []
    for rel in (
        'css/tma.css',
        'js/tma/apk_shim.js',
        'js/tma/i18n.js',
        'js/tma/views.js',
        'js/tma/sheets.js',
        'js/tma/gestures.js',
        'js/tma/app.js',
    ):
        p = os.path.join(base, rel)
        if os.path.exists(p):
            mtimes.append(int(os.path.getmtime(p)))
    return max(mtimes) if mtimes else 1

@app.route('/m')
@app.route('/mobile')
@app.route('/tma')
def mobile():
    resp = app.make_response(render_template('mobile.html', asset_v=_tma_asset_version(), is_apk=config.APK_MODE))
    resp.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    return resp

@app.route('/api/gsheets/export')
def api_gsheets_export():
    csv_data = '\ufeff' + export_google_sheets_csv()
    filename = "uniload_curriculum_google_sheets.csv"
    return Response(
        csv_data,
        mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment;filename={filename}"}
    )

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5001)
