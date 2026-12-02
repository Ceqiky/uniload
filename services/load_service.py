from database import get_db
from i18n import get_current_lang

def get_dashboard_summary():
    conn = get_db()
    c = conn.cursor()

    total_teachers = c.execute("SELECT COUNT(*) FROM teachers").fetchone()[0]
    total_disciplines = c.execute("SELECT COUNT(*) FROM disciplines").fetchone()[0]
    total_load_items = c.execute("SELECT COUNT(*) FROM load_items").fetchone()[0]
    
    # Total curriculum credits
    total_curriculum_credits = c.execute("SELECT COALESCE(SUM(credits), 0) FROM load_items").fetchone()[0]
    total_curriculum_hours = total_curriculum_credits * 30.0

    # Total assigned credits
    total_assigned_credits = c.execute("SELECT COALESCE(SUM(assigned_credits), 0) FROM assignments").fetchone()[0]
    total_assigned_hours = total_assigned_credits * 30.0

    # Assigned percentage
    progress = 0
    if total_curriculum_credits > 0:
        progress = round(min(100.0, (total_assigned_credits / total_curriculum_credits) * 100), 1)

    # Overload / normal / underload counts
    teachers_stats = get_all_teachers_load()
    overloaded = sum(1 for t in teachers_stats if t['status_code'] == 'overload')
    normal = sum(1 for t in teachers_stats if t['status_code'] == 'normal')
    underloaded = sum(1 for t in teachers_stats if t['status_code'] == 'underload')

    # Semester distribution breakdown
    sem1_credits = c.execute("""
        SELECT COALESCE(SUM(a.assigned_credits), 0)
        FROM assignments a
        JOIN load_items li ON a.load_item_id = li.id
        JOIN disciplines d ON li.discipline_id = d.id
        WHERE d.semester = 1
    """).fetchone()[0]

    sem2_credits = c.execute("""
        SELECT COALESCE(SUM(a.assigned_credits), 0)
        FROM assignments a
        JOIN load_items li ON a.load_item_id = li.id
        JOIN disciplines d ON li.discipline_id = d.id
        WHERE d.semester = 2
    """).fetchone()[0]

    bachelor_credits = c.execute("""
        SELECT COALESCE(SUM(a.assigned_credits), 0)
        FROM assignments a
        JOIN load_items li ON a.load_item_id = li.id
        WHERE li.degree_level = 0
    """).fetchone()[0]

    master_credits = c.execute("""
        SELECT COALESCE(SUM(a.assigned_credits), 0)
        FROM assignments a
        JOIN load_items li ON a.load_item_id = li.id
        WHERE li.degree_level = 1
    """).fetchone()[0]

    conn.close()

    return {
        'total_teachers': total_teachers,
        'total_disciplines': total_disciplines,
        'total_load_items': total_load_items,
        'total_curriculum_credits': round(total_curriculum_credits, 1),
        'total_curriculum_hours': round(total_curriculum_hours, 1),
        'total_assigned_credits': round(total_assigned_credits, 1),
        'total_assigned_hours': round(total_assigned_hours, 1),
        'progress': progress,
        'overloaded': overloaded,
        'normal': normal,
        'underloaded': underloaded,
        'sem1_credits': round(sem1_credits, 1),
        'sem2_credits': round(sem2_credits, 1),
        'bachelor_credits': round(bachelor_credits, 1),
        'master_credits': round(master_credits, 1)
    }

def get_all_teachers_load():
    conn = get_db()
    c = conn.cursor()
    lang = get_current_lang()

    teachers = c.execute("""
        SELECT id, full_name, short_name, code, position, position_ru, position_kk,
               degree, degree_ru, degree_kk, rate,
               target_credits_sem1, target_credits_sem2, target_credits_year, competencies
        FROM teachers
        WHERE is_active = 1
        ORDER BY short_name ASC
    """).fetchall()

    results = []
    for t in teachers:
        t_id = t['id']
        
        # Sem 1 actual
        sem1 = c.execute("""
            SELECT COALESCE(SUM(a.assigned_credits), 0)
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ? AND d.semester = 1
        """, (t_id,)).fetchone()[0]

        # Sem 2 actual
        sem2 = c.execute("""
            SELECT COALESCE(SUM(a.assigned_credits), 0)
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ? AND d.semester = 2
        """, (t_id,)).fetchone()[0]

        total_actual = sem1 + sem2
        target_year = t['target_credits_year'] or (t['rate'] * 65.0)

        delta = round(total_actual - target_year, 1)
        percent = 0
        if target_year > 0:
            percent = round((total_actual / target_year) * 100, 1)

        # Status code and label (Bologna credit ceiling: <=100% allowed, >100% is overload)
        if total_actual > target_year + 0.05:
            status_code = 'overload'
            status_label = 'Артық жүктеме' if lang == 'kk' else 'Перегрузка'
            badge_class = 'danger'
        elif percent < 90.0:
            status_code = 'underload'
            status_label = 'Жүктеме жеткіліксіз' if lang == 'kk' else 'Недогрузка'
            badge_class = 'warning'
        else:
            status_code = 'normal'
            status_label = 'Қалыпты' if lang == 'kk' else 'В норме'
            badge_class = 'success'

        target_sem1 = float(t['target_credits_sem1'] or (target_year / 2.0))
        target_sem2 = float(t['target_credits_sem2'] or (target_year / 2.0))
        sem1_overload = target_sem1 > 0 and sem1 > target_sem1 * 1.15 + 0.05
        sem2_overload = target_sem2 > 0 and sem2 > target_sem2 * 1.15 + 0.05

        display_pos = t['position_kk'] if lang == 'kk' and t['position_kk'] else (t['position_ru'] or t['position'])
        display_deg = t['degree_kk'] if lang == 'kk' and t['degree_kk'] else (t['degree_ru'] or t['degree'])

        results.append({
            'id': t['id'],
            'full_name': t['full_name'],
            'short_name': t['short_name'],
            'code': t['code'],
            'position': display_pos,
            'degree': display_deg,
            'rate': t['rate'],
            'target_credits_sem1': t['target_credits_sem1'],
            'target_credits_sem2': t['target_credits_sem2'],
            'target_credits_year': round(target_year, 1),
            'actual_sem1': round(sem1, 1),
            'actual_sem2': round(sem2, 1),
            'actual_year': round(total_actual, 1),
            'actual_hours': round(total_actual * 30.0, 1),
            'delta': delta,
            'percent': percent,
            'status_code': status_code,
            'status_label': status_label,
            'badge_class': badge_class,
            'sem1_overload': sem1_overload,
            'sem2_overload': sem2_overload,
            'competencies': t['competencies']
        })

    conn.close()
    return results

def get_teacher_profile(teacher_id):
    conn = get_db()
    c = conn.cursor()
    lang = get_current_lang()

    teacher = c.execute("""
        SELECT * FROM teachers WHERE id = ?
    """, (teacher_id,)).fetchone()

    if not teacher:
        conn.close()
        return None

    # Load assignments grouped by semester and discipline
    assignments = c.execute("""
        SELECT a.id as assignment_id, a.assigned_credits, a.assigned_hours, a.role, a.role_ru, a.role_kk, a.status,
               li.id as load_item_id, li.groups, li.student_count, li.has_lecture, li.coursework_type,
               li.exam_type, li.degree_level, d.id as discipline_id, d.name as discipline_name,
               d.name_ru, d.name_kk, d.semester, d.credits as course_credits, d.category
        FROM assignments a
        JOIN load_items li ON a.load_item_id = li.id
        JOIN disciplines d ON li.discipline_id = d.id
        WHERE a.teacher_id = ?
        ORDER BY d.semester ASC, d.name ASC
    """, (teacher_id,)).fetchall()

    processed_assignments = []
    for row in assignments:
        item_d = dict(row)
        if lang == 'kk' and item_d.get('name_kk'):
            item_d['discipline_name'] = item_d['name_kk']
        elif lang == 'ru' and item_d.get('name_ru'):
            item_d['discipline_name'] = item_d['name_ru']
        
        if lang == 'kk' and item_d.get('role_kk'):
            item_d['role'] = item_d['role_kk']
        elif lang == 'ru' and item_d.get('role_ru'):
            item_d['role'] = item_d['role_ru']

        processed_assignments.append(item_d)

    sem1_items = [item for item in processed_assignments if item['semester'] == 1]
    sem2_items = [item for item in processed_assignments if item['semester'] == 2]

    sem1_credits = sum(item['assigned_credits'] for item in sem1_items)
    sem2_credits = sum(item['assigned_credits'] for item in sem2_items)
    total_credits = sem1_credits + sem2_credits

    target_year = teacher['target_credits_year'] or (teacher['rate'] * 65.0)
    percent = round((total_credits / target_year * 100), 1) if target_year > 0 else 0

    t_dict = dict(teacher)
    if lang == 'kk':
        t_dict['position'] = t_dict.get('position_kk') or t_dict.get('position')
        t_dict['degree'] = t_dict.get('degree_kk') or t_dict.get('degree')
    else:
        t_dict['position'] = t_dict.get('position_ru') or t_dict.get('position')
        t_dict['degree'] = t_dict.get('degree_ru') or t_dict.get('degree')

    conn.close()

    return {
        'teacher': t_dict,
        'sem1_items': sem1_items,
        'sem2_items': sem2_items,
        'sem1_credits': round(sem1_credits, 1),
        'sem2_credits': round(sem2_credits, 1),
        'total_credits': round(total_credits, 1),
        'total_hours': round(total_credits * 30.0, 1),
        'target_year': round(target_year, 1),
        'percent': percent,
        'delta': round(total_credits - target_year, 1)
    }
