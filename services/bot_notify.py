"""Lightweight asynchronous Telegram Bot API notifications for UniLoad actions."""
import html
import json
import os
import threading
import urllib.error
import urllib.request

import config
from database import get_db


def _esc(val):
    return html.escape(str(val or ''), quote=False)


def _post_send_message(chat_id, text):
    token = config.BOT_TOKEN
    if not token or not chat_id or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return
    url = f'https://api.telegram.org/bot{token}/sendMessage'
    payload = json.dumps({
        'chat_id': int(chat_id),
        'text': text,
        'parse_mode': 'HTML',
        'disable_web_page_preview': True,
    }).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=payload,
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            resp.read()
    except (urllib.error.URLError, TimeoutError, ValueError):
        # Never crash or slow down Mini App requests if a user hasn't started the bot
        pass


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


def notify_action(actor_user, text, target_teacher_ids=None, include_admins=True):
    """Send an action log message to the actor, admins, and affected teachers in Telegram bot chat."""
    if not config.BOT_TOKEN or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return

    chat_ids = set()
    if actor_user and actor_user.get('telegram_id'):
        chat_ids.add(int(actor_user['telegram_id']))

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
