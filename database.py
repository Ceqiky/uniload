import sqlite3
import os

# UNILOAD_DB lets tests run against a throwaway file instead of the live database.
DB_PATH = os.getenv('UNILOAD_DB') or os.path.join(os.path.dirname(__file__), 'workload.db')

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db(drop=False):
    conn = get_db()
    cursor = conn.cursor()

    if drop:
        cursor.executescript("""
        PRAGMA foreign_keys = OFF;
        DROP TABLE IF EXISTS teacher_requests;
        DROP TABLE IF EXISTS users;
        DROP TABLE IF EXISTS audit_logs;
        DROP TABLE IF EXISTS assignments;
        DROP TABLE IF EXISTS load_items;
        DROP TABLE IF EXISTS disciplines;
        DROP TABLE IF EXISTS teachers;
        DROP TABLE IF EXISTS departments;
        PRAGMA foreign_keys = ON;
        """)

    cursor.executescript("""
    CREATE TABLE IF NOT EXISTS departments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        name_ru TEXT,
        name_kk TEXT,
        code TEXT UNIQUE NOT NULL,
        head_name TEXT,
        faculty TEXT
    );

    CREATE TABLE IF NOT EXISTS teachers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        short_name TEXT NOT NULL,
        code TEXT UNIQUE NOT NULL,
        position TEXT NOT NULL DEFAULT 'Преподаватель',
        position_ru TEXT DEFAULT 'Преподаватель',
        position_kk TEXT DEFAULT 'Оқытушы',
        degree TEXT DEFAULT 'Магистр',
        degree_ru TEXT DEFAULT 'Магистр',
        degree_kk TEXT DEFAULT 'Магистр',
        rate REAL NOT NULL DEFAULT 1.0,
        target_credits_sem1 REAL DEFAULT 32.5,
        target_credits_sem2 REAL DEFAULT 32.5,
        target_credits_year REAL DEFAULT 65.0,
        competencies TEXT DEFAULT '',
        email TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        is_active INTEGER DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS disciplines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT,
        name TEXT NOT NULL,
        name_ru TEXT,
        name_kk TEXT,
        degree_level INTEGER DEFAULT 0, -- 0: бакалавриат, 1: магистратура, 2: докторантура
        semester INTEGER NOT NULL,      -- 1 или 2
        credits REAL NOT NULL,
        hours REAL NOT NULL,
        has_lecture INTEGER DEFAULT 1,  -- 1-с лекцией, 2-без лекции
        study_form INTEGER DEFAULT 1,   -- 1-очное (күндізгі)
        coursework_type INTEGER DEFAULT 0, -- 0: нет, 1: работа, 2: проект
        exam_type INTEGER DEFAULT 1,    -- 0: устно, 1: тест, 2: диф.зачет, 3: зачет
        category TEXT DEFAULT 'Профильные',
        category_ru TEXT DEFAULT 'Профильные',
        category_kk TEXT DEFAULT 'Кәсіптік',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS load_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        discipline_id INTEGER NOT NULL,
        item_order INTEGER DEFAULT 1,
        groups TEXT NOT NULL,
        student_count INTEGER DEFAULT 0,
        groups_count INTEGER DEFAULT 1,
        subgroups_count INTEGER DEFAULT 0,
        has_lecture INTEGER DEFAULT 1,
        study_form INTEGER DEFAULT 1,
        coursework_type INTEGER DEFAULT 0,
        exam_type INTEGER DEFAULT 1,
        degree_level INTEGER DEFAULT 0,
        internship_type INTEGER DEFAULT 0,
        attestation_type INTEGER DEFAULT 0,
        thesis_type INTEGER DEFAULT 0,
        hourly_pay INTEGER DEFAULT 0,
        credits REAL NOT NULL,
        academic_hours REAL DEFAULT 0,
        assigned_teacher_code TEXT DEFAULT '',
        notes TEXT DEFAULT '',
        FOREIGN KEY (discipline_id) REFERENCES disciplines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assignments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        load_item_id INTEGER NOT NULL,
        teacher_id INTEGER NOT NULL,
        assigned_credits REAL NOT NULL,
        assigned_hours REAL NOT NULL,
        role TEXT DEFAULT 'Преподаватель',
        role_ru TEXT DEFAULT 'Преподаватель',
        role_kk TEXT DEFAULT 'Оқытушы',
        academic_year TEXT DEFAULT '2022-2023',
        status TEXT DEFAULT 'Утверждено',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (load_item_id) REFERENCES load_items(id) ON DELETE CASCADE,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_id INTEGER UNIQUE,
        username TEXT,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'teacher', -- 'admin', 'teacher', 'viewer'
        teacher_id INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        teacher_id INTEGER NOT NULL,
        request_type TEXT NOT NULL DEFAULT 'comment', -- 'comment', 'approve_load', 'request_change'
        load_item_id INTEGER,
        message TEXT NOT NULL,
        status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
        FOREIGN KEY (load_item_id) REFERENCES load_items(id) ON DELETE SET NULL
    );
    """)

    conn.commit()
    conn.close()
    migrate()

def migrate():
    """Additive, idempotent schema changes for databases created by older versions."""
    conn = get_db()
    # If users table does not exist yet, initialize schema first
    tables = {r['name'] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if 'users' not in tables:
        conn.close()
        init_db(drop=False)
        conn = get_db()

    u_cols = {r['name'] for r in conn.execute("PRAGMA table_info(users)")}
    if u_cols and 'invite_code' not in u_cols:
        conn.execute("ALTER TABLE users ADD COLUMN invite_code TEXT")
    conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_invite ON users(invite_code)")

    t_cols = {r['name'] for r in conn.execute("PRAGMA table_info(teachers)")}
    if t_cols:
        if 'is_vacancy' not in t_cols:
            conn.execute("ALTER TABLE teachers ADD COLUMN is_vacancy INTEGER DEFAULT 0")
        conn.execute("UPDATE teachers SET is_vacancy = 1 WHERE UPPER(code) LIKE 'ВАК%' OR UPPER(code) IN ('МАГИСТР', 'САҒАТ')")
        # Normalize legacy Excel placeholders into clear position vacancies and department pools
        conn.execute("""
            UPDATE teachers
            SET full_name = 'Вакантная ставка: Старший преподаватель',
                short_name = 'Вакансия (Ст. преп.)',
                position = 'Старший преподаватель (вакант)',
                position_ru = 'Старший преподаватель (вакант)',
                position_kk = 'Аға оқытушы (вакант)',
                is_vacancy = 1
            WHERE code = 'ВАК1' AND short_name IN ('Вакансия 1', 'Вакансия (Ст. преп.)')
        """)
        conn.execute("""
            UPDATE teachers
            SET full_name = 'Вакантная ставка: Доцент',
                short_name = 'Вакансия (Доцент)',
                position = 'Доцент (вакант)',
                position_ru = 'Доцент (вакант)',
                position_kk = 'Доцент (вакант)',
                degree = 'PhD',
                degree_ru = 'PhD',
                degree_kk = 'PhD',
                is_vacancy = 1
            WHERE code = 'ВАК2' AND short_name IN ('Вакансия 2', 'Вакансия (Доцент)')
        """)
        conn.execute("""
            UPDATE teachers
            SET full_name = 'Вакантная ставка: Преподаватель',
                short_name = 'Вакансия (Преподаватель)',
                position = 'Преподаватель (вакант)',
                position_ru = 'Преподаватель (вакант)',
                position_kk = 'Оқытушы (вакант)',
                is_vacancy = 1
            WHERE code = 'ВАК3' AND short_name IN ('Вакансия 3', 'Вакансия (Преподаватель)')
        """)
        conn.execute("""
            UPDATE teachers
            SET full_name = 'Вакантная ставка: Ассистент',
                short_name = 'Вакансия (Ассистент)',
                position = 'Ассистент (вакант)',
                position_ru = 'Ассистент (вакант)',
                position_kk = 'Ассистент (вакант)',
                is_vacancy = 1
            WHERE code = 'ВАК4' AND short_name IN ('Вакансия 4', 'Вакансия (Ассистент)')
        """)
        conn.execute("""
            UPDATE teachers
            SET full_name = 'Фонд практики магистрантов',
                short_name = 'Фонд магистрантов',
                position = 'Пед. практика магистрантов',
                position_ru = 'Пед. практика магистрантов',
                position_kk = 'Магистранттар тәжірибесі',
                is_vacancy = 1
            WHERE code = 'МАГИСТР'
        """)
        conn.execute("""
            UPDATE teachers
            SET full_name = 'Почасовой фонд кафедры',
                short_name = 'Почасовой фонд',
                position = 'Почасовой фонд / совместители',
                position_ru = 'Почасовой фонд / совместители',
                position_kk = 'Сағаттық қор / қоса атқарушылар',
                is_vacancy = 1
            WHERE code = 'САҒАТ'
        """)

    d_cols = {r['name'] for r in conn.execute("PRAGMA table_info(departments)")}
    if d_cols:
        if 'norm_credits' not in d_cols:
            conn.execute("ALTER TABLE departments ADD COLUMN norm_credits REAL DEFAULT 65.0")
        if 'academic_year' not in d_cols:
            conn.execute("ALTER TABLE departments ADD COLUMN academic_year TEXT DEFAULT '2022–2023'")

    tr_cols = {r['name'] for r in conn.execute("PRAGMA table_info(teacher_requests)")}
    if tr_cols:
        if 'action_kind' not in tr_cols:
            conn.execute("ALTER TABLE teacher_requests ADD COLUMN action_kind TEXT DEFAULT ''")
        if 'requested_credits' not in tr_cols:
            conn.execute("ALTER TABLE teacher_requests ADD COLUMN requested_credits REAL")

    conn.commit()
    conn.close()

if __name__ == '__main__':
    init_db()
    print("Database schema initialized with bilingual fields.")
