"""Telegram Bot API helpers and asynchronous chat notifications for UniLoad."""
import html
import json
import logging
import os
import re
import threading
import urllib.error
import urllib.request

import config
from database import get_db

log = logging.getLogger(__name__)


def _esc(val):
    return html.escape(str(val or ''), quote=False)


def telegram_api_call(method, payload, timeout=6):
    """Calls Telegram Bot API method safely. Returns parsed JSON dict or None."""
    token = config.BOT_TOKEN
    if not token or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return None
    url = f'https://api.telegram.org/bot{token}/{method}'
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as err:
        try:
            err_body = err.read().decode('utf-8')
            log.warning('Telegram API %s HTTP %s: %s', method, err.code, err_body)
        except Exception:
            log.warning('Telegram API %s HTTP %s', method, err.code)
        return None
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as err:
        log.warning('Telegram API %s failed: %s', method, err)
        return None


def get_webapp_url(fallback_base=None):
    url = (config.WEB_APP_URL or '').strip()
    if url.startswith('https://'):
        return url
    if fallback_base and str(fallback_base).startswith('https://'):
        return f"{str(fallback_base).rstrip('/')}/mobile"
    return f'https://t.me/{config.BOT_USERNAME}/{config.APP_SHORT_NAME}'


def webapp_inline_markup(label='📱 Открыть UniLoad', fallback_base=None):
    url = get_webapp_url(fallback_base)
    if url.startswith('https://t.me/'):
        btn = {'text': label, 'url': url}
    else:
        btn = {'text': label, 'web_app': {'url': url}}
    return {'inline_keyboard': [[btn]]}


def _post_send_message(chat_id, text, reply_markup=None):
    token = config.BOT_TOKEN
    if not token or not chat_id or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return
    payload = {
        'chat_id': int(chat_id),
        'text': text,
        'parse_mode': 'HTML',
        'disable_web_page_preview': True,
    }
    if reply_markup is not None:
        payload['reply_markup'] = reply_markup
    elif (config.WEB_APP_URL or '').startswith('https://'):
        payload['reply_markup'] = webapp_inline_markup()
    res = telegram_api_call('sendMessage', payload, timeout=5)
    if not res or not res.get('ok'):
        # Fallback without HTML formatting to ensure message delivery if HTML tags failed
        plain_text = re.sub(r'<[^>]+>', '', text)
        plain_payload = {
            'chat_id': int(chat_id),
            'text': html.unescape(plain_text),
            'disable_web_page_preview': True,
        }
        telegram_api_call('sendMessage', plain_payload, timeout=5)


def send_telegram_message(chat_id, text):
    if not config.BOT_TOKEN or not chat_id or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return
    threading.Thread(target=_post_send_message, args=(chat_id, text), daemon=True).start()


def describe_stream(item_id):
    conn = get_db()
    row = conn.execute(
        """SELECT COALESCE(d.name_ru, d.name) AS disc, li.groups
           FROM load_items li
           JOIN disciplines d ON d.id = li.discipline_id
           WHERE li.id = ?""",
        (item_id,),
    ).fetchone()
    conn.close()
    if not row:
        return f'Поток #{item_id}'
    return f"«{_esc(row['disc'])}» ({_esc(row['groups'])})"


def describe_teacher(teacher_id):
    conn = get_db()
    row = conn.execute("SELECT short_name, full_name FROM teachers WHERE id = ?", (teacher_id,)).fetchone()
    conn.close()
    if not row:
        return f'ППС #{teacher_id}'
    return _esc(row['short_name'] or row['full_name'])


def describe_teacher_load(teacher_id):
    if not teacher_id:
        return ''
    conn = get_db()
    t = conn.execute("SELECT rate, target_credits_year FROM teachers WHERE id = ?", (teacher_id,)).fetchone()
    row = conn.execute("SELECT COALESCE(SUM(assigned_credits), 0) AS cr FROM assignments WHERE teacher_id = ?", (teacher_id,)).fetchone()
    conn.close()
    if not t:
        return ''
    cur = round(float(row['cr'] or 0), 1)
    target = round(float(t['target_credits_year'] or (t['rate'] or 1.0) * 65.0), 1)
    cur_s = int(cur) if cur.is_integer() else f'{cur:.1f}'
    tgt_s = int(target) if target.is_integer() else f'{target:.1f}'
    return f'{cur_s} / {tgt_s} кред'


def format_teacher_diff_lines(diffs):
    """Formats a dict of {field: (old, new)} into human-readable Telegram HTML bullet points."""
    lines = []
    field_labels = {
        'full_name': 'ФИО',
        'position': 'Должность',
        'degree': 'Учёная степень',
        'rate': 'Ставка',
        'target': 'План',
        'competencies': 'Компетенции',
    }
    for field, (old_val, new_val) in (diffs or {}).items():
        lbl = field_labels.get(field, field)
        if field == 'rate':
            o_str = f"{old_val} ст."
            n_str = f"{new_val} ст."
        elif field == 'target':
            o_str = f"{old_val} кред"
            n_str = f"{new_val} кред"
        else:
            o_str = _esc(old_val) if old_val else '—'
            n_str = _esc(new_val) if new_val else '—'
        lines.append(f"• {lbl}: <b>{o_str}</b> → <b>{n_str}</b>")
    return lines


def notify_action(actor_user, text, target_teacher_ids=None, include_admins=True):
    """Send an action log message to the actor, admins, and affected teachers in Telegram bot chat."""
    if not config.BOT_TOKEN or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return

    chat_ids = set()
    if actor_user and actor_user.get('telegram_id'):
        chat_ids.add(int(actor_user['telegram_id']))

    # Also capture Telegram caller ID from active Flask request initData (e.g. testing in Mini App)
    try:
        from flask import has_request_context, request
        if has_request_context():
            from services.tma_auth import parse_init_data
            init = parse_init_data(request.headers.get('X-Telegram-Init-Data', ''))
            if init and init.get('user', {}).get('id'):
                chat_ids.add(int(init['user']['id']))
    except Exception:
        pass

    conn = get_db()
    if include_admins:
        for row in conn.execute("SELECT telegram_id FROM users WHERE role = 'admin' AND telegram_id IS NOT NULL"):
            chat_ids.add(int(row['telegram_id']))

    tids = [int(t) for t in (target_teacher_ids or []) if t]
    if tids:
        placeholders = ','.join('?' for _ in tids)
        for row in conn.execute(
            f"SELECT telegram_id FROM users WHERE teacher_id IN ({placeholders}) AND telegram_id IS NOT NULL",
            tids,
        ):
            chat_ids.add(int(row['telegram_id']))
    conn.close()

    for cid in chat_ids:
        send_telegram_message(cid, text)
