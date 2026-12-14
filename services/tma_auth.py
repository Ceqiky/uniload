"""Telegram Mini App authentication & signed download tokens.

Trust model:
  * PROD (TELEGRAM_BOT_TOKEN set): client sends Telegram.WebApp.initData in the
    X-Telegram-Init-Data header on every request. HMAC-SHA256 signature is verified
    using WebAppData + BOT_TOKEN, so telegram_id cannot be forged.
  * DEV (no token yet): initData is parsed when opened inside Telegram; outside
    Telegram (desktop browser preview) a demo profile can be chosen in session.

Account linking:
  1. telegram_id already bound in `users`               -> logged in with their role
  2. start_param 'inv_<code>' matches an unlinked user  -> binds telegram_id & rotates code
  3. no admin bound yet                                 -> one-time first-admin setup offered
  otherwise                                             -> 'unlinked' screen (invite required)
"""
import hashlib
import hmac
import json
import secrets
import time
from urllib.parse import parse_qsl

from flask import request, session

import config
from database import get_db

ROLE_PERMISSIONS = {
    'admin':   {'view_all', 'assign', 'reports', 'manage_users', 'inbox'},
    'viewer':  {'view_all', 'reports'},
    'teacher': {'self'},
}


def permissions_for(role):
    return sorted(ROLE_PERMISSIONS.get(role, set()))


def parse_init_data(raw):
    """Returns {'user': {...}, 'start_param': str|None, 'verified': bool} or None."""
    if not raw:
        return None
    try:
        pairs = dict(parse_qsl(raw, keep_blank_values=True, strict_parsing=True))
    except ValueError:
        return None

    verified = False
    if config.BOT_TOKEN:
        received_hash = pairs.pop('hash', '')
        check_string = '\n'.join(f'{k}={pairs[k]}' for k in sorted(pairs))
        secret = hmac.new(b'WebAppData', config.BOT_TOKEN.encode(), hashlib.sha256).digest()
        expected = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, received_hash):
            return None
        auth_date = int(pairs.get('auth_date', '0') or 0)
        if time.time() - auth_date > config.INIT_DATA_MAX_AGE:
            return None
        verified = True
    elif not config.DEV_MODE:
        return None

    try:
        user = json.loads(pairs.get('user', '{}'))
    except json.JSONDecodeError:
        return None
    if not user.get('id'):
        return None
    start_param = pairs.get('start_param') or request.headers.get('X-Telegram-Start-Param') or None
    return {'user': user, 'start_param': start_param, 'verified': verified}


def _user_row(conn, where, params):
    row = conn.execute(f"""
        SELECT u.id, u.telegram_id, u.username, u.full_name, u.role, u.teacher_id,
               t.short_name AS teacher_short_name, t.code AS teacher_code,
               t.position_ru, t.position_kk, t.rate, t.target_credits_year
        FROM users u LEFT JOIN teachers t ON t.id = u.teacher_id
        WHERE {where}
    """, params).fetchone()
    return dict(row) if row else None


def admin_linked(conn):
    return conn.execute(
        "SELECT 1 FROM users WHERE role = 'admin' AND telegram_id IS NOT NULL AND telegram_id >= 100000"
    ).fetchone() is not None


def authenticate():
    """Resolves caller. Returns (status, payload):
         ('ok', user_dict) | ('unlinked', info) | ('anonymous', info)"""
    init = parse_init_data(request.headers.get('X-Telegram-Init-Data', ''))
    conn = get_db()
    try:
        if init:
            tg = init['user']
            tg_id = int(tg['id'])
            user = _user_row(conn, 'u.telegram_id = ?', (tg_id,))
            if user:
                user['auth_source'] = 'telegram'
                user['verified'] = init['verified']
                return 'ok', user

            sp = init.get('start_param') or ''
            if sp.startswith('inv_'):
                target = conn.execute(
                    "SELECT id FROM users WHERE invite_code = ? AND (telegram_id IS NULL OR telegram_id < 100000)",
                    (sp[4:],)).fetchone()
                if target:
                    _link(conn, target['id'], tg_id, tg.get('username'))
                    user = _user_row(conn, 'u.id = ?', (target['id'],))
                    user['auth_source'] = 'telegram'
                    user['verified'] = init['verified']
                    return 'ok', user

            return 'unlinked', {
                'telegram_id': tg_id,
                'username': tg.get('username', ''),
                'first_name': tg.get('first_name', ''),
                'setup_available': not admin_linked(conn),
            }

        # Signed download token (for external browser openLink exports)
        dl_uid = verify_download_token(request.args.get('dl_token', ''))
        if dl_uid:
            user = _user_row(conn, 'u.id = ?', (dl_uid,))
            if user:
                user['auth_source'] = 'token'
                user['verified'] = True
                return 'ok', user

        if config.DEV_MODE:
            dev_uid = session.get('dev_user_id')
            if dev_uid:
                user = _user_row(conn, 'u.id = ?', (dev_uid,))
                if user:
                    user['auth_source'] = 'dev'
                    user['verified'] = False
                    return 'ok', user
            elif config.APK_MODE and dev_uid is None:
                user = _user_row(conn, "u.role = 'admin' ORDER BY u.id LIMIT 1", ())
                if user:
                    session['dev_user_id'] = user['id']
                    user['auth_source'] = 'dev'
                    user['verified'] = False
                    return 'ok', user

        return 'anonymous', {'dev_mode': config.DEV_MODE}
    finally:
        conn.close()


def _link(conn, user_id, telegram_id, username):
    conn.execute("UPDATE users SET telegram_id = NULL WHERE telegram_id = ? AND id != ?", (telegram_id, user_id))
    conn.execute(
        "UPDATE users SET telegram_id = ?, username = COALESCE(NULLIF(?, ''), username), invite_code = ? WHERE id = ?",
        (telegram_id, username or '', new_invite_code(), user_id),
    )
    conn.execute("INSERT INTO audit_logs (action, details) VALUES (?, ?)",
                 ('TG_LINK', f'user {user_id} <- telegram {telegram_id}'))
    conn.commit()


def claim_first_admin():
    """First-run setup: the first Telegram user may claim admin ONLY while no admin is linked."""
    init = parse_init_data(request.headers.get('X-Telegram-Init-Data', ''))
    if not init:
        return None
    conn = get_db()
    try:
        if admin_linked(conn):
            return None
        admin = conn.execute("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").fetchone()
        if not admin:
            return None
        _link(conn, admin['id'], int(init['user']['id']), init['user'].get('username'))
        user = _user_row(conn, 'u.id = ?', (admin['id'],))
        user['auth_source'] = 'telegram'
        return user
    finally:
        conn.close()


def create_workspace_admin(full_name=None, dept_name_ru=None, academic_year=None, norm_credits=None):
    """Allows a user who discovered the bot via search to set up and configure it as an admin/head of department."""
    init = parse_init_data(request.headers.get('X-Telegram-Init-Data', ''))
    if not init:
        return None
    tg_user = init['user']
    tg_id = int(tg_user['id'])
    tg_uname = tg_user.get('username') or ''
    default_name = f"{tg_user.get('first_name', '')} {tg_user.get('last_name', '')}".strip() or tg_uname or 'Заведующий кафедрой'
    clean_name = (full_name or '').strip() or default_name

    conn = get_db()
    try:
        existing = _user_row(conn, 'u.telegram_id = ?', (tg_id,))
        if existing:
            conn.execute("UPDATE users SET role = 'admin', full_name = ? WHERE id = ?", (clean_name, existing['id']))
            uid = existing['id']
            tid = existing.get('teacher_id')
        else:
            # If no admin is linked yet, bind to the default admin record if available
            unlinked_admin = conn.execute(
                "SELECT id, teacher_id FROM users WHERE role = 'admin' AND (telegram_id IS NULL OR telegram_id < 100000) ORDER BY id LIMIT 1"
            ).fetchone()
            if unlinked_admin and not admin_linked(conn):
                uid = unlinked_admin['id']
                tid = unlinked_admin['teacher_id']
                conn.execute("UPDATE users SET full_name = ? WHERE id = ?", (clean_name, uid))
                _link(conn, uid, tg_id, tg_uname)
            else:
                # Create a dedicated teacher profile card for this head of department
                from services.workload_ops import _make_short_name, _unique_code
                short_name = _make_short_name(clean_name)
                code = _unique_code(conn, '', clean_name, False)
                cur_t = conn.execute(
                    """INSERT INTO teachers
                       (code, full_name, short_name, position, position_ru, position_kk,
                        degree, degree_ru, degree_kk, rate, target_credits_sem1, target_credits_sem2, target_credits_year, is_vacancy)
                       VALUES (?, ?, ?, 'Заведующий кафедрой', 'Заведующий кафедрой', 'Кафедра меңгерушісі',
                               'PhD', 'PhD', 'PhD', 1.0, 32.5, 32.5, 65.0, 0)""",
                    (code, clean_name, short_name),
                )
                tid = cur_t.lastrowid
                cur_u = conn.execute(
                    "INSERT INTO users (full_name, role, teacher_id, telegram_id, username, invite_code) VALUES (?, 'admin', ?, ?, ?, ?)",
                    (short_name, tid, tg_id, tg_uname, new_invite_code()),
                )
                uid = cur_u.lastrowid

        if tid:
            from services.workload_ops import _make_short_name
            sn = _make_short_name(clean_name)
            conn.execute("UPDATE teachers SET full_name = ?, short_name = ? WHERE id = ?", (clean_name, sn, tid))

        if dept_name_ru or academic_year or norm_credits:
            cur_dept = conn.execute("SELECT id, name_ru, name_kk, academic_year, norm_credits FROM departments ORDER BY id LIMIT 1").fetchone()
            if cur_dept:
                d_ru = (dept_name_ru or '').strip() or cur_dept['name_ru']
                d_kk = (dept_name_ru or '').strip() or cur_dept['name_kk']
                yr = (academic_year or '').strip() or cur_dept['academic_year']
                norm = float(norm_credits) if norm_credits else float(cur_dept['norm_credits'] or 65.0)
                conn.execute(
                    "UPDATE departments SET name = ?, name_ru = ?, name_kk = ?, head_name = ?, academic_year = ?, norm_credits = ? WHERE id = ?",
                    (d_ru, d_ru, d_kk, clean_name, yr, norm, cur_dept['id']),
                )
        conn.commit()
        user = _user_row(conn, 'u.id = ?', (uid,))
        user['auth_source'] = 'telegram'
        return user
    finally:
        conn.close()


def redeem_invite_code(code):
    """Allows an unlinked Telegram user to paste their personal invite code or full link manually."""
    init = parse_init_data(request.headers.get('X-Telegram-Init-Data', ''))
    if not init or not code:
        return None
    import re
    clean = code.strip()
    m = re.search(r'(?:startapp=|start=|inv_)([A-Za-z0-9_-]+)', clean)
    if m:
        clean = m.group(1)
    if clean.startswith('inv_'):
        clean = clean[4:]
    clean = clean.split('&')[0].split()[0].strip()
    conn = get_db()
    try:
        target = conn.execute(
            "SELECT id FROM users WHERE invite_code = ? AND (telegram_id IS NULL OR telegram_id < 100000)",
            (clean,),
        ).fetchone()
        if not target:
            return None
        _link(conn, target['id'], int(init['user']['id']), init['user'].get('username'))
        user = _user_row(conn, 'u.id = ?', (target['id'],))
        user['auth_source'] = 'telegram'
        return user
    finally:
        conn.close()


def make_download_token(user_id, ttl=900):
    exp = int(time.time()) + ttl
    msg = f'{int(user_id)}:{exp}'
    sig = hmac.new(config.SECRET_KEY.encode(), msg.encode(), hashlib.sha256).hexdigest()[:24]
    return f'{msg}:{sig}'


def verify_download_token(token):
    if not token or token.count(':') != 2:
        return None
    uid_s, exp_s, sig = token.split(':')
    try:
        uid, exp = int(uid_s), int(exp_s)
    except ValueError:
        return None
    if time.time() > exp:
        return None
    expected = hmac.new(config.SECRET_KEY.encode(), f'{uid}:{exp}'.encode(), hashlib.sha256).hexdigest()[:24]
    if not hmac.compare_digest(expected, sig):
        return None
    return uid


def new_invite_code():
    return secrets.token_urlsafe(9).replace('-', 'x').replace('_', 'y')


def invite_link(code):
    return f'https://t.me/{config.BOT_USERNAME}/{config.APP_SHORT_NAME}?startapp=inv_{code}'
