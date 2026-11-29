import csv
import io
import os
from database import get_db
from i18n import get_current_lang

def get_google_sheets_tabular_data():
    """
    Format all workload data into rows ready for Google Sheets / Excel import.
    Returns: headers (list), rows (list of lists)
    """
    lang = get_current_lang()
    conn = get_db()
    c = conn.cursor()

    query = """
    SELECT 
        d.id as discipline_id,
        d.name_ru,
        d.name_kk,
        d.semester,
        d.degree_level,
        li.id as load_item_id,
        li.groups,
        li.student_count,
        li.has_lecture,
        li.credits,
        li.academic_hours,
        t.id as teacher_id,
        t.short_name,
        t.code as teacher_code,
        t.rate,
        t.position_ru,
        t.position_kk,
        a.assigned_credits,
        a.assigned_hours,
        a.status
    FROM load_items li
    JOIN disciplines d ON li.discipline_id = d.id
    LEFT JOIN assignments a ON li.id = a.load_item_id
    LEFT JOIN teachers t ON a.teacher_id = t.id
    ORDER BY d.semester, d.degree_level, d.name, li.has_lecture DESC
    """
    
    records = c.execute(query).fetchall()
    conn.close()

    if lang == 'kk':
        headers = [
            "ID", "Семестр", "Деңгей", "Пәннің атауы", "Сабақ түрі",
            "Оқу тобы", "Студенттер саны", "Кредит көлемі", "Сағаттар көлемі",
            "Оқытушының аты-жөні", "Коды", "Ставкасы", "Лауазымы", "Бекітілген кредит", "Мәртебесі"
        ]
    else:
        headers = [
            "ID", "Семестр", "Ступень", "Наименование дисциплины", "Тип занятий",
            "Учебный поток / Группа", "Кол-во студентов", "Кредиты", "Академ. часы",
            "Преподаватель", "Код", "Ставка", "Должность", "Назначено кредитов", "Статус"
        ]

    rows = []
    for r in records:
        disc_name = r['name_kk'] if (lang == 'kk' and r['name_kk']) else r['name_ru']
        pos = r['position_kk'] if (lang == 'kk' and r['position_kk']) else r['position_ru']
        level_str = "Магистратура" if r['degree_level'] == 1 else "Бакалавриат"
        type_str = "Лекция" if r['has_lecture'] == 1 else "Лаб / Практ"
        teacher_name = r['short_name'] if r['short_name'] else ("Бос (тағайындалмаған)" if lang == 'kk' else "Свободно (не назначено)")

        rows.append([
            r['load_item_id'],
            f"{r['semester']} сем",
            level_str,
            disc_name,
            type_str,
            r['groups'],
            r['student_count'] or 25,
            r['credits'],
            r['academic_hours'],
            teacher_name,
            r['teacher_code'] or "-",
            r['rate'] or "-",
            pos or "-",
            r['assigned_credits'] or 0,
            r['status'] or "Черновик"
        ])

    return headers, rows

def export_google_sheets_csv():
    """Generates UTF-8-SIG CSV string for instant import into Google Sheets or Excel."""
    headers, rows = get_google_sheets_tabular_data()
    output = io.StringIO()
    writer = csv.writer(output, delimiter=',', quoting=csv.QUOTE_MINIMAL)
    
    writer.writerow(headers)
    for row in rows:
        writer.writerow(row)
        
    return output.getvalue()

def sync_to_google_sheet(spreadsheet_key_or_url, credentials_file="credentials.json"):
    """
    Synchronizes the workload database with a live Google Sheet using gspread.
    Returns: dict(success=bool, message=str)
    """
    try:
        import gspread
        if not os.path.exists(credentials_file):
            return {
                "success": False,
                "error": f"Credentials file '{credentials_file}' not found. Download Service Account JSON from Google Cloud Console."
            }

        gc = gspread.service_account(filename=credentials_file)
        sh = gc.open_by_key(spreadsheet_key_or_url) if not spreadsheet_key_or_url.startswith("http") else gc.open_by_url(spreadsheet_key_or_url)
        worksheet = sh.get_worksheet(0)

        headers, rows = get_google_sheets_tabular_data()
        all_data = [headers] + rows

        worksheet.clear()
        worksheet.update('A1', all_data)

        return {
            "success": True,
            "message": f"Successfully synced {len(rows)} rows to Google Sheet '{sh.title}'"
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }
