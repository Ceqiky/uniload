"""Telegram Bot webhook endpoint, command handlers (/start, /app, /myload, /status, /help),
and automatic webhook + bot menu registration on cloud startup."""
import hmac
import logging
import os
import threading

from flask import Blueprint, jsonify, request

import config
from database import get_db, migrate
from services import bot_notify
from services.tma_auth import _link
from services.user_service import ensure_default_users, get_user_by_telegram_id
from services.workload_ops import list_requests, list_streams, list_teachers, teacher_home

log = logging.getLogger(__name__)
bot_bp = Blueprint('bot', __name__)

_webhook_registered_url = None
_webhook_lock = threading.Lock()

BOT_COMMANDS = [
    {'command': 'app', 'description': 'Открыть Mini App UniLoad'},
    {'command': 'myload', 'description': 'Моя учебная нагрузка'},
    {'command': 'status', 'description': 'Статус и сводка кафедры'},
    {'command': 'help', 'description': 'Справка по командам'},
]


def _reply_keyboard(base_url=None):
    url = bot_notify.get_webapp_url(base_url)
    row1 = (
        [{'text': '📱 Открыть UniLoad', 'web_app': {'url': url}}]
        if url.startswith('https://') and not url.startswith('https://t.me/')
        else []
    )
    rows = []
    if row1:
        rows.append(row1)
    rows.append([{'text': '📊 Моя нагрузка'}, {'text': '📋 Статус'}])
    rows.append([{'text': 'ℹ️ Справка'}])
    return {'keyboard': rows, 'resize_keyboard': True}


def _send_reply(chat_id, text, base_url=None, inline=True, reply_kb=False):
    payload = {
        'chat_id': int(chat_id),
        'text': text,
        'parse_mode': 'HTML',
        'disable_web_page_preview': True,
    }
    if reply_kb:
        payload['reply_markup'] = _reply_keyboard(base_url)
    elif inline:
        payload['reply_markup'] = bot_notify.webapp_inline_markup('📱 Открыть UniLoad', base_url)
    bot_notify.telegram_api_call('sendMessage', payload)


def _fmt_num(val):
    v = round(float(val or 0), 1)
    return str(int(v)) if v.is_integer() else f'{v:.1f}'


def _role_title(user):
    role = user.get('role')
    if role == 'admin':
        return '👑 Заведующий кафедрой'
    if role == 'viewer':
        return '👁 Методист УМО'
    name = user.get('teacher_short_name') or user.get('full_name') or 'Преподаватель'
    return f'👨‍🏫 {bot_notify._esc(name)}'


def _dept_status_text():
    streams = list_streams('ru')
    teachers = list_teachers('ru')
    reqs = list_requests('ru')

    total_cr = sum(s['credits'] for s in streams)
    assigned_cr = sum(sum(a['credits'] for a in s['allocations']) for s in streams)
    pct = round(assigned_cr / total_cr * 100) if total_cr else 0
    free_cnt = sum(1 for s in streams if s['status'] != 'full')

    staff = [t for t in teachers if not t['is_vacancy']]
    imbalance = sum(1 for t in staff if t['status'] in ('overload', 'underload'))
    vac_cnt = sum(1 for t in teachers if t['is_vacancy'] and not t['is_pool'])
    pending_cnt = sum(1 for r in reqs if r['status'] == 'pending')

    return (
        f"📊 <b>Сводка кафедры</b>\n\n"
        f"• План закрыт: <b>{_fmt_num(assigned_cr)} / {_fmt_num(total_cr)} кред ({pct}%)</b>\n"
        f"• Свободных потоков: <b>{free_cnt}</b>\n"
        f"• Сотрудников с перекосом: <b>{imbalance}</b>\n"
        f"• Открытых вакансий: <b>{vac_cnt}</b>\n"
        f"• Входящих заявок в ожидании: <b>{pending_cnt}</b>"
    )


def _teacher_load_text(teacher_id):
    home = teacher_home(teacher_id, 'ru')
    if not home:
        return "Карточка преподавателя не найдена."
    t = home['teacher']
    confirmed = home.get('confirmed_at')
    status_line = '✅ Нагрузка согласована' if confirmed else '⏳ Ожидает подтверждения'

    deg_str = f" · Степень: <b>{bot_notify._esc(t.get('degree') or '—')}</b>" if t.get('degree') else ""
    comp_str = f"Компетенции: <b>{bot_notify._esc(t.get('competencies') or 'не указаны')}</b>\n"
    lines = [
        f"📊 <b>{bot_notify._esc(t['full_name'])}</b>",
        f"Должность: <b>{bot_notify._esc(t.get('position') or 'Преподаватель')}</b>{deg_str}",
        f"Ставка: <b>{t['rate']} ст.</b> · Норма: <b>{_fmt_num(t['target'])} кред</b>",
        comp_str,
        f"Нагрузка: <b>{_fmt_num(t['year'])} / {_fmt_num(t['target'])} кред ({t['percent']}%)</b>",
        f"I сем: <b>{_fmt_num(t['sem1'])}</b> · II сем: <b>{_fmt_num(t['sem2'])} кред</b>",
        f"Статус: <b>{status_line}</b>\n",
    ]
    streams = home.get('streams') or []
    if not streams:
        lines.append("Назначенных дисциплин пока нет.")
    else:
        lines.append("<b>Дисциплины:</b>")
        for idx, s in enumerate(streams[:15], 1):
            lines.append(
                f"{idx}. {bot_notify._esc(s['discipline'])} "
                f"({s['semester']} сем) — {bot_notify._esc(s['groups'])} "
                f"[<b>{_fmt_num(s['my_credits'])} кред</b>]"
            )
        if len(streams) > 15:
            lines.append(f"<i>… и ещё {len(streams) - 15}</i>")
    return '\n'.join(lines)


def _teacher_status_text(teacher_id):
    home = teacher_home(teacher_id, 'ru')
    if not home:
        return "Карточка преподавателя не найдена."
    t = home['teacher']
    confirmed = home.get('confirmed_at')
    status_line = f"✅ Нагрузка согласована ({confirmed})" if confirmed else "⏳ Ожидает вашего подтверждения"
    lines = [
        f"📋 <b>Статус нагрузки: {bot_notify._esc(t['short_name'])}</b>",
        status_line,
        f"Закрыто: <b>{_fmt_num(t['year'])} / {_fmt_num(t['target'])} кред ({t['percent']}%)</b>",
    ]
    reqs = home.get('requests') or []
    if reqs:
        lines.append("\n<b>Последние обращения:</b>")
        badge = {'approved': '✅ Принято', 'rejected': '❌ Отклонено', 'pending': '⏳ Ожидает'}
        for r in reqs[:5]:
            st = badge.get(r['status'], r['status'])
            msg = bot_notify._esc((r.get('message') or '')[:80])
            lines.append(f"• {st} — {msg}")
    return '\n'.join(lines)


def _parse_command(raw_text):
    text = (raw_text or '').strip()
    if text == '📊 Моя нагрузка':
        return '/myload', ''
    if text == '📋 Статус':
        return '/status', ''
    if text in ('ℹ️ Справка', 'ℹ️ Помощь / Справка'):
        return '/help', ''
    if not text.startswith('/'):
        return '', text
    parts = text.split(None, 1)
    cmd = parts[0].split('@', 1)[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else ''
    return cmd, arg


def _download_telegram_file(file_id):
    if not config.BOT_TOKEN:
        return None
    info = bot_notify.telegram_api_call('getFile', {'file_id': file_id})
    if not info or not info.get('ok') or not info.get('result', {}).get('file_path'):
        return None
    file_path = info['result']['file_path']
    url = f'https://api.telegram.org/file/bot{config.BOT_TOKEN}/{file_path}'
    try:
        import urllib.request
        with urllib.request.urlopen(url, timeout=10) as resp:
            return resp.read()
    except Exception as err:
        log.warning('Failed to download Telegram file %s: %s', file_id, err)
        return None


def handle_telegram_update(update, base_url=None):
    """Process a single Telegram Bot API update dict."""
    if not isinstance(update, dict):
        return
    msg = update.get('message') or update.get('edited_message')
    if not msg or not msg.get('chat'):
        return

    chat_id = msg['chat']['id']
    sender = msg.get('from') or {}
    from_id = sender.get('id') or chat_id
    first_name = bot_notify._esc(sender.get('first_name') or 'Коллега')
    username = sender.get('username') or ''

    migrate()
    ensure_default_users()
    user = get_user_by_telegram_id(from_id)

    # Handle direct Excel (.xlsx) or CSV document upload in the bot chat
    doc = msg.get('document')
    if doc and doc.get('file_id'):
        fname = doc.get('file_name') or 'workload.xlsx'
        if not fname.lower().endswith(('.xlsx', '.csv', '.tsv')):
            _send_reply(
                chat_id,
                "⚠️ Пожалуйста, отправьте файл в формате <b>.xlsx</b> (Excel) или <b>.csv</b>.",
                base_url=base_url,
                inline=True,
            )
            return
        if not user or user.get('role') != 'admin':
            _send_reply(
                chat_id,
                "⚠️ Загружать ведомость нагрузки может только <b>Заведующий кафедрой</b>.\n"
                "Откройте приложение кнопкой ниже и создайте рабочее пространство вашей кафедры.",
                base_url=base_url,
                inline=True,
            )
            return
        file_bytes = _download_telegram_file(doc['file_id'])
        if not file_bytes:
            _send_reply(chat_id, "⚠️ Не удалось скачать файл из Telegram. Попробуйте загрузить его внутри Mini App.", base_url=base_url)
            return
        try:
            from services.import_service import parse_and_import_workload
            caption = (msg.get('caption') or '').lower()
            replace_existing = any(w in caption for w in ('очист', 'замен', ' с нуля', 'clean', 'replace'))
            summary = parse_and_import_workload(file_bytes, filename=fname, replace_existing=replace_existing)
            _send_reply(
                chat_id,
                f"✅ <b>Файл «{bot_notify._esc(fname)}» успешно распознан и загружен!</b>\n\n"
                f"• Добавлено потоков: <b>{summary['streams_imported']}</b> ({summary['total_credits']} кред)\n"
                f"• Создано карточек ППС: <b>{summary['teachers_imported']}</b>\n"
                f"• Распределено назначений: <b>{summary['assignments_imported']}</b>\n\n"
                f"Откройте вкладку <b>«Профиль → Доступ»</b> в приложении, чтобы отправить персональные ссылки преподавателям.",
                base_url=base_url,
                inline=True,
            )
        except Exception as err:
            log.warning('Bot document import failed: %s', err)
            _send_reply(
                chat_id,
                "⚠️ Не удалось распознать колонки файла. Убедитесь, что в таблице есть столбцы «Наименование дисциплины», «Группа», «Кредиты» или «Преподаватель».",
                base_url=base_url,
                inline=True,
            )
        return

    if not msg.get('text'):
        return

    cmd, arg = _parse_command(msg['text'])

    if cmd == '/start':
        linked_now = False
        if arg.startswith('inv_'):
            code = arg[4:].strip()
            conn = get_db()
            try:
                target = conn.execute(
                    "SELECT id FROM users WHERE invite_code = ? AND (telegram_id IS NULL OR telegram_id < 100000)",
                    (code,),
                ).fetchone()
                if target:
                    _link(conn, target['id'], int(from_id), username)
                    linked_now = True
            finally:
                conn.close()
            if linked_now:
                user = get_user_by_telegram_id(from_id)

        if user:
            prefix = "✅ <b>Аккаунт привязан!</b>\n\n" if linked_now else ""
            text = (
                f"{prefix}👋 <b>Здравствуйте, {first_name}!</b>\n\n"
                f"Вы подключены к системе <b>UniLoad</b>.\n"
                f"Ваша роль: <b>{_role_title(user)}</b>\n\n"
                f"Откройте Mini App кнопкой ниже, отправьте сюда Excel (.xlsx/.csv) с вашей нагрузкой или используйте команды /myload, /status, /help."
            )
        else:
            text = (
                f"👋 <b>Здравствуйте, {first_name}!</b>\n\n"
                f"Это бот системы распределения учебной нагрузки <b>UniLoad</b>.\n\n"
                f"• <b>Если вы заведующий кафедрой:</b> откройте приложение ниже и нажмите <i>«Создать кафедру и войти как Заведующий»</i>, чтобы загрузить свой Excel с нагрузкой и пригласить преподавателей.\n"
                f"• <b>Если вы преподаватель:</b> перейдите по персональной ссылке-приглашению от заведующего."
            )
        _send_reply(chat_id, text, base_url=base_url, inline=False, reply_kb=True)
        _send_reply(
            chat_id,
            "📱 Нажмите кнопку ниже, чтобы открыть панель нагрузки прямо внутри Telegram:",
            base_url=base_url,
            inline=True,
        )
        return

    if cmd == '/app':
        _send_reply(
            chat_id,
            "📱 Нажмите кнопку ниже, чтобы открыть <b>UniLoad</b>:",
            base_url=base_url,
            inline=True,
        )
        return

    if cmd == '/myload':
        if user and user.get('teacher_id'):
            text = _teacher_load_text(user['teacher_id'])
        elif user and user.get('role') in ('admin', 'viewer'):
            text = _dept_status_text()
        else:
            text = (
                "⚠️ Ваш Telegram ещё не привязан к карточке преподавателя.\n"
                "Запросите приглашение у заведующего кафедрой и откройте его в Mini App."
            )
        _send_reply(chat_id, text, base_url=base_url, inline=True)
        return

    if cmd == '/status':
        if user and user.get('role') in ('admin', 'viewer'):
            text = _dept_status_text()
        elif user and user.get('teacher_id'):
            text = _teacher_status_text(user['teacher_id'])
        else:
            text = "⚠️ Аккаунт не привязан к кафедре. Откройте приложение или перейдите по приглашению."
        _send_reply(chat_id, text, base_url=base_url, inline=True)
        return

    if cmd == '/help':
        text = (
            "ℹ️ <b>Команды UniLoad</b>\n\n"
            "/app — открыть Mini App в Telegram\n"
            "/myload — ваша персональная нагрузка и дисциплины\n"
            "/status — статус согласования и сводка кафедры\n"
            "/help — список команд\n\n"
            "Все изменения по потокам и заявкам приходят сюда автоматически."
        )
        _send_reply(chat_id, text, base_url=base_url, inline=True)
        return

    _send_reply(
        chat_id,
        "Используйте кнопку <b>«Открыть UniLoad»</b> или команды /myload, /status, /help.",
        base_url=base_url,
        inline=True,
    )


@bot_bp.route('/api/telegram/webhook/<secret>', methods=['POST'])
def telegram_webhook(secret):
    expected = config.webhook_secret()
    if not expected or not hmac.compare_digest(secret, expected):
        return jsonify({'ok': False, 'error': 'forbidden'}), 403

    base_url = config.PUBLIC_BASE_URL
    if not base_url:
        proto = request.headers.get('X-Forwarded-Proto', request.scheme)
        if proto == 'https' and request.host:
            base_url = f'https://{request.host}'

    update = request.get_json(silent=True) or {}
    handle_telegram_update(update, base_url=base_url)
    return jsonify({'ok': True})


def ensure_webhook_registered(base_url=None):
    """Registers Telegram webhook + bot commands once per HTTPS base_url in a background thread."""
    global _webhook_registered_url
    if not config.BOT_TOKEN or os.getenv('UNILOAD_DISABLE_BOT_NOTIFY') == '1':
        return
    url = (base_url or config.PUBLIC_BASE_URL or '').strip().rstrip('/')
    if not url.startswith('https://') or '127.0.0.1' in url or 'localhost' in url:
        return
    secret = config.webhook_secret()
    if not secret:
        return

    with _webhook_lock:
        if _webhook_registered_url == url:
            return
        _webhook_registered_url = url

    if not config.WEB_APP_URL:
        config.WEB_APP_URL = f'{url}/mobile'

    webhook_url = f'{url}/api/telegram/webhook/{secret}'

    def _register():
        res = bot_notify.telegram_api_call('setWebhook', {'url': webhook_url, 'drop_pending_updates': False})
        if res and res.get('ok'):
            log.info('Telegram webhook registered: %s', webhook_url)
        bot_notify.telegram_api_call('setMyCommands', {'commands': BOT_COMMANDS})

    threading.Thread(target=_register, daemon=True).start()
