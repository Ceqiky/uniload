from database import get_db
from services.tma_auth import invite_link, new_invite_code


def ensure_default_users():
    """Ensures every real (non-vacancy) teacher has a user account and invite code."""
    conn = get_db()
    c = conn.cursor()

    if c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        head = c.execute("SELECT id FROM teachers WHERE code = 'БИМ'").fetchone()
        c.execute("INSERT INTO users (full_name, role, teacher_id) VALUES (?, 'admin', ?)",
                  ('Бояров Б.М.', head['id'] if head else None))
        c.execute("INSERT INTO users (full_name, role) VALUES (?, 'viewer')",
                  ('Ержанова Ж.К.',))
        for t in c.execute("SELECT id, short_name FROM teachers WHERE COALESCE(is_vacancy, 0) = 0 ORDER BY short_name").fetchall():
            if t['id'] == (head['id'] if head else None):
                continue
            c.execute("INSERT INTO users (full_name, role, teacher_id) VALUES (?, 'teacher', ?)",
                      (t['short_name'], t['id']))

    # Clear legacy placeholder telegram IDs & remove meaningless user accounts for unfilled vacancies / hourly pool
    c.execute("UPDATE users SET telegram_id = NULL WHERE telegram_id IS NOT NULL AND telegram_id < 100000")
    c.execute("UPDATE users SET full_name = 'Бапиев И.М.' WHERE full_name LIKE 'Бапиев И.М.%'")
    c.execute("UPDATE users SET full_name = 'Ержанова Ж.К.' WHERE full_name LIKE 'Ержанова Ж.К.%'")
    c.execute("""
        UPDATE teachers SET is_vacancy = 1
        WHERE UPPER(code) LIKE 'ВАК%'
           OR UPPER(code) IN ('МАГИСТР', 'САҒАТ')
           OR short_name IN ('Почасовики', 'Магистранты', 'Почасовой фонд', 'Фонд магистрантов')
           OR full_name IN ('Почасовики', 'Магистранты', 'Почасовая оплата', 'Магистранты кафедры')
    """)
    c.execute("""
        DELETE FROM users
        WHERE full_name IN (
            'Почасовики', 'Магистранты', 'Почасовой фонд', 'Фонд магистрантов',
            'Вакансия 1', 'Вакансия 2', 'Вакансия 3', 'Вакансия 4'
        )
    """)
    c.execute("""
        DELETE FROM users
        WHERE role = 'teacher'
          AND teacher_id IN (SELECT id FROM teachers WHERE COALESCE(is_vacancy, 0) = 1)
    """)
    for row in c.execute("SELECT id FROM users WHERE invite_code IS NULL").fetchall():
        c.execute("UPDATE users SET invite_code = ? WHERE id = ?", (new_invite_code(), row['id']))
    conn.commit()
    conn.close()


def list_users():
    conn = get_db()
    rows = conn.execute("""
        SELECT u.id, u.full_name, u.role, u.username, u.invite_code, u.teacher_id,
               (u.telegram_id IS NOT NULL) AS linked, t.short_name AS teacher_short_name
        FROM users u LEFT JOIN teachers t ON t.id = u.teacher_id
        WHERE COALESCE(t.is_vacancy, 0) = 0
          AND COALESCE(UPPER(t.code), '') NOT IN ('ВАК1', 'ВАК2', 'ВАК3', 'ВАК4', 'МАГИСТР', 'САҒАТ')
          AND u.full_name NOT IN (
              'Почасовики', 'Магистранты', 'Почасовой фонд', 'Фонд магистрантов',
              'Вакансия 1', 'Вакансия 2', 'Вакансия 3', 'Вакансия 4'
          )
        ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'viewer' THEN 1 ELSE 2 END, u.full_name
    """).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d['linked'] = bool(d['linked'])
        d['invite_link'] = invite_link(d.pop('invite_code') or new_invite_code())
        out.append(d)
    return out


def _short_name(full_name):
    parts = [p for p in (full_name or '').strip().split() if p]
    if not parts:
        return 'Преподаватель'
    if len(parts) == 1:
        return parts[0]
    initials = ''.join(f'{p[0]}.' for p in parts[1:] if p)
    return f'{parts[0]} {initials}'


def _ensure_teacher_for_user(conn, full_name):
    """Find an active non-vacancy teacher matching full_name or create a new teacher card."""
    clean = (full_name or '').strip()
    if clean:
        row = conn.execute(
            """SELECT id FROM teachers
               WHERE is_active = 1 AND is_vacancy = 0
                 AND (LOWER(full_name) = LOWER(?) OR LOWER(short_name) = LOWER(?))
               ORDER BY id LIMIT 1""",
            (clean, clean),
        ).fetchone()
        if row:
            return row['id']

    short = _short_name(clean)
    dept = conn.execute("SELECT norm_credits FROM departments ORDER BY id LIMIT 1").fetchone()
    norm = float(dept['norm_credits']) if dept and dept['norm_credits'] else 65.0
    half = round(norm / 2.0, 2)
    # Generate a unique short code
    base = ''.join(ch for ch in short.upper() if ch.isalpha())[:3] or 'ППС'
    code = base
    suffix = 1
    while conn.execute("SELECT 1 FROM teachers WHERE code = ?", (code,)).fetchone():
        suffix += 1
        code = f'{base}{suffix}'

    cur = conn.execute(
        """INSERT INTO teachers (
               full_name, short_name, code,
               position, position_ru, position_kk,
               degree, degree_ru, degree_kk,
               rate, target_credits_sem1, target_credits_sem2, target_credits_year,
               is_vacancy, is_active
           ) VALUES (?, ?, ?, 'Преподаватель', 'Преподаватель', 'Оқытушы',
                     'Магистр', 'Магистр', 'Магистр', 1.0, ?, ?, ?, 0, 1)""",
        (clean or short, short, code, half, half, norm),
    )
    return cur.lastrowid


def ensure_user_teacher_link(user_id):
    """Ensure a teacher-role user has a valid active teacher_id, creating a card if needed."""
    conn = get_db()
    u = conn.execute("SELECT id, full_name, role, teacher_id FROM users WHERE id = ?", (user_id,)).fetchone()
    if not u or u['role'] != 'teacher':
        conn.close()
        return None
    if u['teacher_id']:
        t = conn.execute("SELECT id FROM teachers WHERE id = ? AND is_active = 1", (u['teacher_id'],)).fetchone()
        if t:
            conn.close()
            return t['id']
    tid = _ensure_teacher_for_user(conn, u['full_name'])
    conn.execute("UPDATE users SET teacher_id = ? WHERE id = ?", (tid, user_id))
    conn.commit()
    conn.close()
    return tid


def create_user(full_name, role='viewer', teacher_id=None):
    full_name = (full_name or '').strip()
    if not full_name:
        raise ValueError('empty_name')
    if role not in ('admin', 'teacher', 'viewer'):
        raise ValueError('bad_role')
    conn = get_db()
    if role == 'teacher':
        if teacher_id:
            t = conn.execute("SELECT id FROM teachers WHERE id = ? AND is_active = 1", (teacher_id,)).fetchone()
            teacher_id = t['id'] if t else None
        if not teacher_id:
            teacher_id = _ensure_teacher_for_user(conn, full_name)
    code = new_invite_code()
    cur = conn.execute(
        "INSERT INTO users (full_name, role, teacher_id, invite_code) VALUES (?, ?, ?, ?)",
        (full_name, role, teacher_id, code),
    )
    uid = cur.lastrowid
    conn.execute("INSERT INTO audit_logs (action, details) VALUES ('USER_ADD', ?)", (f'{full_name} ({role})',))
    conn.commit()
    conn.close()
    return uid


def set_role(user_id, role):
    if role not in ('admin', 'teacher', 'viewer'):
        raise ValueError('bad_role')
    conn = get_db()
    if role == 'teacher':
        u = conn.execute("SELECT full_name, teacher_id FROM users WHERE id = ?", (user_id,)).fetchone()
        if u:
            tid = u['teacher_id']
            valid = tid and conn.execute("SELECT 1 FROM teachers WHERE id = ? AND is_active = 1", (tid,)).fetchone()
            if not valid:
                tid = _ensure_teacher_for_user(conn, u['full_name'])
                conn.execute("UPDATE users SET role = ?, teacher_id = ? WHERE id = ?", (role, tid, user_id))
            else:
                conn.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))
    else:
        conn.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))
    conn.execute("INSERT INTO audit_logs (action, details) VALUES ('ROLE', ?)", (f'user {user_id} -> {role}',))
    conn.commit()
    conn.close()


def unlink(user_id):
    """Detaches Telegram and rotates the invite code so the old link stops working."""
    conn = get_db()
    conn.execute("UPDATE users SET telegram_id = NULL, username = NULL, invite_code = ? WHERE id = ?",
                 (new_invite_code(), user_id))
    conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TG_UNLINK', ?)", (f'user {user_id}',))
    conn.commit()
    conn.close()


def delete_user(user_id):
    conn = get_db()
    row = conn.execute("SELECT id, role, full_name FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        conn.close()
        return False
    if row['role'] == 'admin' and count_admins(conn) <= 1:
        conn.close()
        raise ValueError('last_admin')
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.execute("INSERT INTO audit_logs (action, details) VALUES ('USER_DEL', ?)", (row['full_name'],))
    conn.commit()
    conn.close()
    return True


def count_admins(conn=None):
    own = conn is None
    conn = conn or get_db()
    n = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'admin'").fetchone()[0]
    if own:
        conn.close()
    return n


def get_user_by_id(user_id):
    conn = get_db()
    row = conn.execute("""
        SELECT u.*, t.short_name AS teacher_short_name, t.rate, t.target_credits_year
        FROM users u LEFT JOIN teachers t ON t.id = u.teacher_id
        WHERE u.id = ?
    """, (user_id,)).fetchone()
    conn.close()
    return dict(row) if row else None


def get_user_by_telegram_id(telegram_id):
    conn = get_db()
    row = conn.execute("""
        SELECT u.*, t.short_name AS teacher_short_name, t.rate, t.target_credits_year
        FROM users u LEFT JOIN teachers t ON t.id = u.teacher_id
        WHERE u.telegram_id = ?
    """, (telegram_id,)).fetchone()
    conn.close()
    return dict(row) if row else None
