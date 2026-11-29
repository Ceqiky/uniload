import re
from database import get_db
from services.load_service import get_all_teachers_load
from i18n import get_current_lang

def get_unallocated_items():
    conn = get_db()
    c = conn.cursor()
    lang = get_current_lang()

    items = c.execute("""
        SELECT li.id, li.discipline_id, li.groups, li.student_count, li.degree_level,
               li.credits, d.name as discipline_name, d.name_ru, d.name_kk, d.semester, d.category,
               COALESCE(SUM(a.assigned_credits), 0) as currently_assigned
        FROM load_items li
        JOIN disciplines d ON li.discipline_id = d.id
        LEFT JOIN assignments a ON li.id = a.load_item_id
        GROUP BY li.id
        HAVING currently_assigned < li.credits
        ORDER BY d.semester ASC, (li.credits - currently_assigned) DESC
    """).fetchall()

    unallocated = []
    for row in items:
        remaining = round(row['credits'] - row['currently_assigned'], 2)
        if remaining > 0.05:
            d_name = row['discipline_name']
            if lang == 'kk' and row['name_kk']:
                d_name = row['name_kk']
            elif lang == 'ru' and row['name_ru']:
                d_name = row['name_ru']

            unallocated.append({
                'load_item_id': row['id'],
                'discipline_id': row['discipline_id'],
                'discipline_name': d_name,
                'semester': row['semester'],
                'groups': row['groups'],
                'student_count': row['student_count'],
                'degree_level': row['degree_level'],
                'total_credits': row['credits'],
                'assigned_credits': row['currently_assigned'],
                'remaining_credits': remaining,
                'remaining_hours': round(remaining * 30.0, 1)
            })

    conn.close()
    return unallocated

def calculate_match_score(teacher, discipline_name, semester, required_credits, degree_level):
    lang = get_current_lang()
    score = 0
    reasons = []

    actual = teacher['actual_year']
    target = teacher['target_credits_year']
    free_capacity = target - actual

    if free_capacity <= 0:
        msg = "Мұғалімде бос жүктеме жоқ (нормадан асқан)" if lang == 'kk' else "У преподавателя нет свободной нагрузки (превышена норма)"
        return -100, [msg]

    if free_capacity >= required_credits:
        score += 35
        msg = f"Бос жүктеме көлемі сәйкес (+{round(free_capacity, 1)} кред)" if lang == 'kk' else f"Резерв ставки достаточен (+{round(free_capacity, 1)} кред)"
        reasons.append(msg)
    else:
        score += 15
        msg = f"Ішінара бос орын бар (+{round(free_capacity, 1)} кред)" if lang == 'kk' else f"Частичный резерв часов (+{round(free_capacity, 1)} кред)"
        reasons.append(msg)

    # Semester balance
    if semester == 1:
        sem_free = teacher['target_credits_sem1'] - teacher['actual_sem1']
    else:
        sem_free = teacher['target_credits_sem2'] - teacher['actual_sem2']

    if sem_free > 0:
        score += 20
        msg = f"{semester}-семестрде жүктеме жеткіліксіз ({round(sem_free, 1)} кред)" if lang == 'kk' else f"В {semester}-м семестре есть дефицит часов ({round(sem_free, 1)} кред)"
        reasons.append(msg)

    # Competencies
    comp_text = (teacher['competencies'] or '').lower()
    disc_text = discipline_name.lower()

    keywords = [w for w in re.split(r'[\s,.;()\-]+', disc_text) if len(w) > 3]
    matches = []
    for kw in keywords:
        if kw in comp_text:
            matches.append(kw)

    if matches:
        score += 30 + (len(matches) * 5)
        msg = f"Сәйкес құзыреттер: {', '.join(matches[:3])}" if lang == 'kk' else f"Совпадение компетенций: {', '.join(matches[:3])}"
        reasons.append(msg)
    else:
        if ('информац' in disc_text or 'ақпарат' in disc_text or 'it' in disc_text):
            score += 15
            msg = "Жалпы IT/АКТ саласы бойынша сәйкес" if lang == 'kk' else "Соответствие профилю информационных технологий"
            reasons.append(msg)

    # Degree
    degree = teacher['degree'] or ''
    is_senior = any(title in degree.lower() for title in ['к.т.н.', 'т.ғ.к.', 'доцент', 'профессор', 'phd', 'доктор'])

    if degree_level == 1:
        if is_senior:
            score += 20
            msg = "Магистратура үшін ғылыми дәрежесі бар" if lang == 'kk' else "Имеет ученую степень для магистратуры"
            reasons.append(msg)
        else:
            score -= 25
            msg = "Магистратураға ғылыми дәреже ұсынылады" if lang == 'kk' else "Для магистратуры рекомендуется наличие ученой степени"
            reasons.append(msg)

    return score, reasons

def get_recommendations():
    lang = get_current_lang()
    teachers = get_all_teachers_load()
    unallocated = get_unallocated_items()

    recommendations = []

    for item in unallocated:
        candidates = []
        for t in teachers:
            score, reasons = calculate_match_score(
                t,
                item['discipline_name'],
                item['semester'],
                item['remaining_credits'],
                item['degree_level']
            )
            if score > 0:
                candidates.append({
                    'teacher_id': t['id'],
                    'teacher_name': t['short_name'],
                    'teacher_code': t['code'],
                    'score': score,
                    'reasons': reasons,
                    'current_actual': t['actual_year'],
                    'target': t['target_credits_year'],
                    'delta': t['delta']
                })

        candidates.sort(key=lambda x: x['score'], reverse=True)

        recommendations.append({
            'item': item,
            'top_candidates': candidates[:3]
        })

    overloaded_teachers = [t for t in teachers if t['status_code'] == 'overload']
    underloaded_teachers = [t for t in teachers if t['status_code'] == 'underload']

    balancing_suggestions = []
    for ot in overloaded_teachers:
        excess = ot['delta']
        for ut in underloaded_teachers:
            deficit = abs(ut['delta'])
            if deficit > 2.0:
                if lang == 'kk':
                    advice = f"«{ot['short_name']}» ({excess:+0.1f} кред) оқытушысынан «{ut['short_name']}» ({ut['delta']:+0.1f} кред) оқытушысына жүктемені аудару ұсынылады."
                else:
                    advice = f"Рекомендуется передать нагрузку от «{ot['short_name']}» ({excess:+0.1f} кред) к преподавателю «{ut['short_name']}» ({ut['delta']:+0.1f} кред)."

                balancing_suggestions.append({
                    'from_teacher': ot['short_name'],
                    'from_teacher_id': ot['id'],
                    'from_excess': excess,
                    'to_teacher': ut['short_name'],
                    'to_teacher_id': ut['id'],
                    'to_deficit': deficit,
                    'suggested_transfer_credits': round(min(excess, deficit), 1),
                    'advice': advice
                })

    return {
        'unallocated_items': unallocated,
        'item_recommendations': recommendations,
        'balancing_suggestions': balancing_suggestions[:10],
        'overloaded_count': len(overloaded_teachers),
        'underloaded_count': len(underloaded_teachers)
    }

def auto_allocate_remaining():
    lang = get_current_lang()
    recs = get_recommendations()
    assigned_count = 0
    total_credits_assigned = 0.0

    conn = get_db()
    c = conn.cursor()

    role_val = 'Оқытушы (авто)' if lang == 'kk' else 'Преподаватель (авто)'
    status_val = 'Бекітілді' if lang == 'kk' else 'Утверждено'

    for rec in recs['item_recommendations']:
        item = rec['item']
        if rec['top_candidates']:
            best = rec['top_candidates'][0]
            teacher_id = best['teacher_id']
            credits_to_assign = item['remaining_credits']

            c.execute("""
                INSERT INTO assignments (load_item_id, teacher_id, assigned_credits, assigned_hours, role, role_ru, role_kk, status)
                VALUES (?, ?, ?, ?, ?, 'Преподаватель (авто)', 'Оқытушы (авто)', ?)
            """, (item['load_item_id'], teacher_id, credits_to_assign, credits_to_assign * 30.0, role_val, status_val))

            assigned_count += 1
            total_credits_assigned += credits_to_assign

    if assigned_count > 0:
        c.execute("""
            INSERT INTO audit_logs (action, details)
            VALUES ('Автоматты бөлу / Автораспределение', ?)
        """, (f"{assigned_count} пән/дисциплин, {total_credits_assigned} кред",))

    conn.commit()
    conn.close()

    return {
        'assigned_count': assigned_count,
        'total_credits': round(total_credits_assigned, 1)
    }
