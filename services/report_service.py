import csv
import io
from database import get_db
from services.load_service import get_all_teachers_load, get_teacher_profile
from i18n import get_current_lang

def get_form_3_data():
    conn = get_db()
    c = conn.cursor()
    lang = get_current_lang()

    teachers = c.execute("""
        SELECT id, short_name, code, position, position_ru, position_kk,
               degree, degree_ru, degree_kk, rate, target_credits_year
        FROM teachers
        WHERE is_active = 1
        ORDER BY id ASC
    """).fetchall()

    rows = []
    tot_sem1_bach = 0.0
    tot_sem1_mast = 0.0
    tot_sem2_bach = 0.0
    tot_sem2_mast = 0.0
    tot_year = 0.0

    for idx, t in enumerate(teachers, 1):
        t_id = t['id']

        # Sem 1 Bachelor
        s1_b = c.execute("""
            SELECT COALESCE(SUM(a.assigned_credits), 0)
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ? AND d.semester = 1 AND li.degree_level = 0
        """, (t_id,)).fetchone()[0]

        # Sem 1 Master
        s1_m = c.execute("""
            SELECT COALESCE(SUM(a.assigned_credits), 0)
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ? AND d.semester = 1 AND li.degree_level = 1
        """, (t_id,)).fetchone()[0]

        # Sem 2 Bachelor
        s2_b = c.execute("""
            SELECT COALESCE(SUM(a.assigned_credits), 0)
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ? AND d.semester = 2 AND li.degree_level = 0
        """, (t_id,)).fetchone()[0]

        # Sem 2 Master
        s2_m = c.execute("""
            SELECT COALESCE(SUM(a.assigned_credits), 0)
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ? AND d.semester = 2 AND li.degree_level = 1
        """, (t_id,)).fetchone()[0]

        year_sum = s1_b + s1_m + s2_b + s2_m
        tot_sem1_bach += s1_b
        tot_sem1_mast += s1_m
        tot_sem2_bach += s2_b
        tot_sem2_mast += s2_m
        tot_year += year_sum

        pos_str = t['position_kk'] if lang == 'kk' and t['position_kk'] else (t['position_ru'] or t['position'])
        deg_str = t['degree_kk'] if lang == 'kk' and t['degree_kk'] else (t['degree_ru'] or t['degree'])

        rows.append({
            'num': idx,
            'id': t['id'],
            'short_name': t['short_name'],
            'code': t['code'],
            'position': pos_str,
            'degree': deg_str,
            'rate': t['rate'],
            'target': t['target_credits_year'],
            'sem1_bach': round(s1_b, 1),
            'sem1_mast': round(s1_m, 1),
            'sem1_total': round(s1_b + s1_m, 1),
            'sem2_bach': round(s2_b, 1),
            'sem2_mast': round(s2_m, 1),
            'sem2_total': round(s2_b + s2_m, 1),
            'year_total': round(year_sum, 1),
            'year_hours': round(year_sum * 30.0, 1),
            'delta': round(year_sum - t['target_credits_year'], 1)
        })

    conn.close()

    return {
        'rows': rows,
        'tot_sem1_bach': round(tot_sem1_bach, 1),
        'tot_sem1_mast': round(tot_sem1_mast, 1),
        'tot_sem1': round(tot_sem1_bach + tot_sem1_mast, 1),
        'tot_sem2_bach': round(tot_sem2_bach, 1),
        'tot_sem2_mast': round(tot_sem2_mast, 1),
        'tot_sem2': round(tot_sem2_bach + tot_sem2_mast, 1),
        'tot_year': round(tot_year, 1),
        'tot_hours': round(tot_year * 30.0, 1)
    }

def generate_form3_csv():
    data = get_form_3_data()
    lang = get_current_lang()
    output = io.StringIO()
    writer = csv.writer(output)

    if lang == 'kk':
        writer.writerow(["БТТУ", "№3 формасы"])
        writer.writerow(["2022-2023 оқу жылындағы 'Есептеу техникасы' жоғары мектебі оқытушыларының арасындағы оқу жүктемесінің бөлінуі"])
        writer.writerow([])
        writer.writerow([
            "№", "Оқытушының аты-жөні", "Код", "Қызметі", "Ставка", "Жоспар (кред)",
            "I сем. Бакалавриат", "I сем. Магистратура", "I сем. Барлығы",
            "II сем. Бакалавриат", "II сем. Магистратура", "II сем. Барлығы",
            "Жылдық барлығы (кред)", "Жылдық сағат", "Ауытқу"
        ])
    else:
        writer.writerow(["БТТУ", "Форма №3"])
        writer.writerow(["Распределение учебной нагрузки преподавателей высшей школы 'Вычислительная техника' на 2022-2023 учебный год"])
        writer.writerow([])
        writer.writerow([
            "№", "Преподаватель", "Код", "Должность", "Ставка", "План (кред)",
            "I сем. Бакалавриат", "I сем. Магистратура", "I сем. Всего",
            "II сем. Бакалавриат", "II сем. Магистратура", "II сем. Всего",
            "Итого за год (кред)", "Итого часов", "Отклонение"
        ])

    for r in data['rows']:
        writer.writerow([
            r['num'], r['short_name'], r['code'], r['position'], r['rate'], r['target'],
            r['sem1_bach'], r['sem1_mast'], r['sem1_total'],
            r['sem2_bach'], r['sem2_mast'], r['sem2_total'],
            r['year_total'], r['year_hours'], r['delta']
        ])

    total_label = "БАРЛЫҒЫ:" if lang == 'kk' else "ИТОГО:"
    writer.writerow([])
    writer.writerow([
        "", total_label, "", "", "", "",
        data['tot_sem1_bach'], data['tot_sem1_mast'], data['tot_sem1'],
        data['tot_sem2_bach'], data['tot_sem2_mast'], data['tot_sem2'],
        data['tot_year'], data['tot_hours'], ""
    ])

    return output.getvalue()
