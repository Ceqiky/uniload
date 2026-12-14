"""Authenticated REST API for the UniLoad Telegram Mini App."""
from functools import wraps
from flask import Blueprint, Response, g, jsonify, render_template, request, session

import config
from database import get_db, migrate
from i18n import get_current_lang
from services.gsheets_service import export_google_sheets_csv
from services.load_service import get_teacher_profile
from services.bot_notify import (
    _esc,
    describe_stream,
    describe_teacher,
    describe_teacher_load,
    format_teacher_diff_lines,
    notify_action,
)
from services.pdf_service import build_form2_pdf, build_form3_pdf
from services.report_service import generate_form3_csv, get_form_3_data
from services.tma_auth import (
    authenticate,
    claim_first_admin,
    create_workspace_admin,
    make_download_token,
    permissions_for,
    redeem_invite_code,
)
from services.import_service import (
    generate_import_template_csv,
    parse_and_import_workload,
    reset_department_workspace,
)
from services.user_service import (
    count_admins,
    create_user,
    delete_user,
    ensure_default_users,
    ensure_user_teacher_link,
    list_users,
    set_role,
    unlink,
)
from services.workload_ops import (
    OpError,
    apply_plan,
    apply_teacher_request,
    bulk_assign,
    bulk_delete_streams,
    bulk_delete_teachers,
    candidates_for,
    create_request,
    delete_stream,
    delete_teacher,
    get_department_settings,
    list_requests,
    list_streams,
    list_teachers,
    quick_assign_stream,
    resolve_request,
    restore,
    save_stream,
    save_teacher,
    set_allocations,
    suggestions,
    teacher_home,
    transfer_share,
    unassign_teacher_streams,
    update_department_settings,
)

tma_bp = Blueprint('tma', __name__, url_prefix='/api/tma')


@tma_bp.before_request
def _before_tma():
    migrate()
    ensure_default_users()
    q_lang = request.args.get('lang')
    if q_lang in ('ru', 'kk'):
        session['lang'] = q_lang
    g.lang = session.get('lang', 'ru')
    g.auth_status, g.auth_payload = authenticate()


@tma_bp.errorhandler(OpError)
def _handle_op_error(err):
    status = 409 if err.code == 'teacher_over_cap' else 400
    return jsonify({'ok': False, 'error': err.code, 'params': err.params}), status


def require_perm(perm=None):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if g.auth_status != 'ok':
                return jsonify({'ok': False, 'error': g.auth_status}), 401
            user = g.auth_payload
            if perm and perm not in permissions_for(user['role']):
                return jsonify({'ok': False, 'error': 'forbidden'}), 403
            return fn(*args, **kwargs)
        return wrapper
    return decorator


def _actor(user):
    return f"{user.get('full_name', 'user')} (#{user['id']})"


def _build_bootstrap(lang):
    if g.auth_status == 'unlinked':
        return {'ok': True, 'auth_status': 'unlinked', 'lang': lang, 'info': g.auth_payload}

    if g.auth_status != 'ok':
        dev_users = []
        if config.DEV_MODE:
            dev_users = [
                {'id': u['id'], 'full_name': u['full_name'], 'role': u['role'], 'teacher_id': u['teacher_id']}
                for u in list_users()
            ]
        return {
            'ok': True,
            'auth_status': 'anonymous',
            'lang': lang,
            'dev_mode': config.DEV_MODE,
            'dev_users': dev_users,
        }

    user = g.auth_payload
    perms = permissions_for(user['role'])
    dl_token = make_download_token(user['id'])
    payload = {
        'ok': True,
        'auth_status': 'ok',
        'lang': lang,
        'user': user,
        'permissions': perms,
        'dl_token': dl_token,
        'department': get_department_settings(lang),
        'dev_can_switch': bool(config.DEV_MODE and user.get('auth_source') == 'dev'),
    }

    if 'view_all' in perms:
        payload['streams'] = list_streams(lang)
        payload['teachers'] = list_teachers(lang)
        payload['suggestions'] = suggestions(lang) if 'assign' in perms else []
        payload['inbox_pending'] = (
            sum(1 for r in list_requests(lang) if r['status'] == 'pending') if 'inbox' in perms else 0
        )
    else:
        if user.get('role') == 'teacher' and not user.get('teacher_id'):
            user['teacher_id'] = ensure_user_teacher_link(user['id'])
        payload['home'] = teacher_home(user['teacher_id'], lang) if user.get('teacher_id') else None

    return payload


@tma_bp.route('/bootstrap')
def bootstrap():
    return jsonify(_build_bootstrap(get_current_lang()))


@tma_bp.route('/lang', methods=['POST'])
def switch_lang():
    data = request.get_json(silent=True) or {}
    lang = data.get('lang', 'ru')
    if lang in ('ru', 'kk'):
        session['lang'] = lang
        g.lang = lang
    return jsonify(_build_bootstrap(g.lang))


@tma_bp.route('/claim-admin', methods=['POST'])
def api_claim_admin():
    user = claim_first_admin()
    if not user:
        return jsonify({'ok': False, 'error': 'admin_already_linked'}), 403
    g.auth_status, g.auth_payload = 'ok', user
    notify_action(
        user,
        f"👑 <b>Аккаунт подключён к UniLoad</b>\nВы вошли как заведующий кафедрой: <b>{_esc(user.get('full_name'))}</b>.\nДоступны /app, /status, /myload.",
        include_admins=False,
    )
    return jsonify(_build_bootstrap(get_current_lang()))


@tma_bp.route('/redeem-invite', methods=['POST'])
def api_redeem_invite():
    data = request.get_json(silent=True) or {}
    user = redeem_invite_code(data.get('code', ''))
    if not user:
        return jsonify({'ok': False, 'error': 'invalid_invite'}), 400
    g.auth_status, g.auth_payload = 'ok', user
    notify_action(
        user,
        f"✅ <b>Приглашение активировано</b>\nПрофиль <b>{_esc(user.get('full_name'))}</b> подключён к UniLoad.",
    )
    return jsonify(_build_bootstrap(get_current_lang()))


@tma_bp.route('/setup-workspace', methods=['POST'])
def api_setup_workspace():
    data = request.get_json(silent=True) or {}
    user = create_workspace_admin(
        full_name=data.get('full_name'),
        dept_name_ru=data.get('dept_name'),
        academic_year=data.get('academic_year'),
        norm_credits=data.get('norm_credits'),
    )
    if not user:
        return jsonify({'ok': False, 'error': 'setup_failed'}), 400
    g.auth_status, g.auth_payload = 'ok', user
    if data.get('clean_slate'):
        reset_department_workspace(mode='empty', caller_user=user)
    notify_action(
        user,
        f"🚀 <b>Кафедра настроена в UniLoad</b>\n"
        f"👤 Заведующий: <b>{_esc(user.get('full_name'))}</b>\n"
        f"Вы можете загрузить Excel/CSV с нагрузкой и отправить персональные ссылки преподавателям.",
        include_admins=False,
    )
    return jsonify(_build_bootstrap(get_current_lang()))


@tma_bp.route('/logout-me', methods=['POST'])
@require_perm()
def api_logout_me():
    user = g.auth_payload
    uid = user.get('id')
    if uid:
        from services.user_service import unlink
        unlink(uid)
    return jsonify({'ok': True, 'authStatus': 'unlinked'})


@tma_bp.route('/profile', methods=['POST'])
@require_perm()
def api_update_my_profile():
    user = g.auth_payload
    data = request.get_json(silent=True) or {}
    tid = user.get('teacher_id')
    full_name = (data.get('full_name') or '').strip()

    if tid:
        saved_id, diffs, _ = save_teacher(data, _actor(user), teacher_id=tid, is_self=(user.get('role') != 'admin'))
        if full_name:
            from services.workload_ops import _make_short_name
            conn = get_db()
            conn.execute("UPDATE users SET full_name = ? WHERE id = ?", (_make_short_name(full_name), user['id']))
            conn.commit()
            conn.close()
        if diffs:
            diff_lines = '\n'.join(format_teacher_diff_lines(diffs))
            t_name = describe_teacher(saved_id)
            notify_action(
                user,
                f"👤 <b>Обновлён личный профиль</b>: {t_name}\n"
                f"📋 <b>Изменения:</b>\n{diff_lines}",
                target_teacher_ids=[saved_id],
            )
    elif full_name:
        conn = get_db()
        old_name = user.get('full_name') or ''
        conn.execute("UPDATE users SET full_name = ? WHERE id = ?", (full_name[:120], user['id']))
        conn.commit()
        conn.close()
        if old_name != full_name:
            notify_action(
                user,
                f"👤 <b>Обновлён профиль</b>: <b>{_esc(old_name)}</b> → <b>{_esc(full_name)}</b>",
            )

    _, g.auth_payload = authenticate()
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/import-workload', methods=['POST'])
@require_perm('assign')
def api_import_workload():
    replace_existing = False
    file_bytes = None
    filename = ''

    if request.files and 'file' in request.files:
        f = request.files['file']
        filename = f.filename or 'upload.xlsx'
        file_bytes = f.read()
        replace_existing = request.form.get('replace') in ('1', 'true', 'True')
    else:
        data = request.get_json(silent=True) or {}
        csv_text = data.get('csv_text') or ''
        filename = data.get('filename') or 'paste.csv'
        file_bytes = csv_text.encode('utf-8')
        replace_existing = bool(data.get('replace'))

    summary = parse_and_import_workload(file_bytes, filename=filename, replace_existing=replace_existing)
    notify_action(
        g.auth_payload,
        f"📥 <b>Импортирована таблица нагрузки</b> ({_esc(filename)})\n"
        f"• Добавлено потоков: <b>{summary['streams_imported']}</b> ({summary['total_credits']} кред)\n"
        f"• Новых преподавателей: <b>{summary['teachers_imported']}</b>\n"
        f"• Назначений: <b>{summary['assignments_imported']}</b>\n"
        f"👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, 'import_summary': summary, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/reset-workspace', methods=['POST'])
@require_perm('assign')
def api_reset_workspace():
    data = request.get_json(silent=True) or {}
    mode = data.get('mode', 'empty')
    reset_department_workspace(mode=mode, caller_user=g.auth_payload)
    _, g.auth_payload = authenticate()
    lbl = 'Чистая кафедра (пустая база)' if mode == 'empty' else 'Демо-нагрузка кафедры'
    notify_action(
        g.auth_payload,
        f"🔄 <b>База нагрузки сброшена</b>: {lbl}\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/export/template-csv')
def api_export_template_csv():
    csv_data = '\ufeff' + generate_import_template_csv()
    return Response(
        csv_data,
        mimetype='text/csv; charset=utf-8',
        headers={'Content-Disposition': 'attachment; filename=uniload_import_template.csv'},
    )


@tma_bp.route('/dev-login', methods=['POST'])
def api_dev_login():
    # Strictly disabled in production OR when real Telegram initData is present
    if not config.DEV_MODE or request.headers.get('X-Telegram-Init-Data'):
        return jsonify({'ok': False, 'error': 'forbidden'}), 403
    data = request.get_json(silent=True) or {}
    uid = data.get('user_id')
    if not uid:
        if config.APK_MODE:
            session['dev_user_id'] = 0
        else:
            session.pop('dev_user_id', None)
        g.auth_status, g.auth_payload = 'anonymous', {'dev_mode': True}
        return jsonify(_build_bootstrap(get_current_lang()))
    session['dev_user_id'] = int(uid)
    g.auth_status, g.auth_payload = authenticate()
    return jsonify(_build_bootstrap(get_current_lang()))


@tma_bp.route('/stream/<int:item_id>/candidates')
@require_perm('view_all')
def api_stream_candidates(item_id):
    lang = get_current_lang()
    stream, top, all_ranked = candidates_for(item_id, lang, limit=3)
    return jsonify({'ok': True, 'stream': stream, 'top': top, 'all': all_ranked})


@tma_bp.route('/assign', methods=['POST'])
@require_perm('assign')
def api_assign():
    data = request.get_json(silent=True) or {}
    item_id = int(data['item_id'])
    teacher_id = int(data['teacher_id'])
    replace_tid = data.get('replace_teacher_id')
    cap_mode = data.get('cap_mode', 'force')
    snap = quick_assign_stream(item_id, teacher_id, _actor(g.auth_payload), replace_tid, cap_mode=cap_mode)
    load_str = describe_teacher_load(teacher_id)
    load_line = f"\n📊 Нагрузка: <b>{load_str}</b>" if load_str else ""
    notify_action(
        g.auth_payload,
        f"📌 <b>Назначение</b>: {describe_teacher(teacher_id)} → {describe_stream(item_id)}{load_line}\n👤 {_esc(_actor(g.auth_payload))}",
        target_teacher_ids=[teacher_id, replace_tid],
    )
    return jsonify({'ok': True, 'undo': snap, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/allocations', methods=['POST'])
@require_perm('assign')
def api_set_allocations():
    data = request.get_json(silent=True) or {}
    item_id = int(data['item_id'])
    allocs = data.get('allocations') or []
    snap = set_allocations(item_id, allocs, _actor(g.auth_payload))
    tids = [int(a['teacher_id']) for a in allocs if a.get('teacher_id')]
    names = ', '.join(describe_teacher(t) for t in tids) if tids else 'Снято'
    notify_action(
        g.auth_payload,
        f"✏️ <b>Распределение потока</b>: {describe_stream(item_id)} → {names}\n👤 {_esc(_actor(g.auth_payload))}",
        target_teacher_ids=tids,
    )
    return jsonify({'ok': True, 'undo': snap, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/bulk-assign', methods=['POST'])
@require_perm('assign')
def api_bulk_assign():
    data = request.get_json(silent=True) or {}
    item_ids = data.get('item_ids') or []
    teacher_id = int(data['teacher_id'])
    mode = data.get('mode', 'smart')
    cap_mode = data.get('cap_mode', 'force')
    snap = bulk_assign(item_ids, teacher_id, _actor(g.auth_payload), mode=mode, cap_mode=cap_mode)
    notify_action(
        g.auth_payload,
        f"📦 <b>Пакетное назначение</b>: {len(item_ids)} поток(ов) → {describe_teacher(teacher_id)}\n👤 {_esc(_actor(g.auth_payload))}",
        target_teacher_ids=[teacher_id],
    )
    return jsonify({'ok': True, 'undo': snap, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/transfer', methods=['POST'])
@require_perm('assign')
def api_transfer():
    data = request.get_json(silent=True) or {}
    item_id = int(data['item_id'])
    from_tid = int(data['from_teacher_id'])
    to_tid = int(data['to_teacher_id'])
    snap = transfer_share(
        item_id,
        from_tid,
        to_tid,
        _actor(g.auth_payload),
    )
    notify_action(
        g.auth_payload,
        f"🔄 <b>Передача нагрузки</b>: {describe_stream(item_id)}\n{describe_teacher(from_tid)} → {describe_teacher(to_tid)}\n👤 {_esc(_actor(g.auth_payload))}",
        target_teacher_ids=[from_tid, to_tid],
    )
    return jsonify({'ok': True, 'undo': snap, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/apply-plan', methods=['POST'])
@require_perm('assign')
def api_apply_plan():
    data = request.get_json(silent=True) or {}
    actions = data.get('actions') or []
    snap = apply_plan(actions, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"⚡ <b>Автобалансировка</b>: применено шагов — {len(actions)}\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, 'undo': snap, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/undo', methods=['POST'])
@require_perm('assign')
def api_undo():
    data = request.get_json(silent=True) or {}
    snap = data.get('snapshot') or {}
    restore(snap, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"↩️ <b>Отмена действия</b>: распределение возвращено назад\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/teacher/<int:teacher_id>')
@require_perm()
def api_teacher_detail(teacher_id):
    user = g.auth_payload
    perms = permissions_for(user['role'])
    if 'view_all' not in perms and user.get('teacher_id') != teacher_id:
        return jsonify({'ok': False, 'error': 'forbidden'}), 403
    data = teacher_home(teacher_id, get_current_lang())
    data['dl_token'] = make_download_token(user['id'])
    return jsonify({'ok': True, **data})


@tma_bp.route('/my/request', methods=['POST'])
@require_perm()
def api_my_request():
    user = g.auth_payload
    tid = user.get('teacher_id')
    if not tid:
        return jsonify({'ok': False, 'error': 'no_teacher_profile'}), 400
    data = request.get_json(silent=True) or {}
    kind = data.get('kind', 'comment')
    msg = (data.get('message') or '').strip()
    item_id = data.get('item_id')
    action_kind = data.get('action_kind', '')
    requested_credits = data.get('requested_credits')
    create_request(tid, kind, msg, item_id, action_kind=action_kind, requested_credits=requested_credits)

    conn = get_db()
    row = conn.execute(
        "SELECT full_name, short_name, position_ru, degree_ru FROM teachers WHERE id = ?", (tid,)
    ).fetchone()
    conn.close()
    t_row = dict(row) if row else {}
    teacher_name = (t_row.get('full_name') or t_row.get('short_name')) if t_row else _actor(user)
    deg_str = f" · {t_row['degree_ru']}" if t_row.get('degree_ru') else ""
    pos_deg = f"{t_row.get('position_ru') or 'Преподаватель'}{deg_str}" if t_row else ""

    if kind == 'approve_load':
        notify_text = (
            f"✅ <b>Нагрузка согласована преподавателем</b>\n"
            f"👤 <b>Преподаватель:</b> {_esc(teacher_name)}\n"
            f"📌 <b>Должность:</b> {_esc(pos_deg)}"
        )
    elif kind == 'request_change':
        act_map = {
            'drop': 'Снять поток с преподавателя',
            'reduce': f'Уменьшить долю до {requested_credits} кред',
            'transfer': 'Передать поток другому преподавателю / в фонд',
        }
        act_lbl = act_map.get(action_kind, action_kind)
        stream_line = f"\n📚 <b>Поток:</b> {describe_stream(item_id)}" if item_id else ""
        note_line = f"\n📝 <b>Причина:</b> «{_esc(msg)}»" if msg else ""
        notify_text = (
            f"🛠 <b>Запрос на корректировку нагрузки</b>\n"
            f"👤 <b>Преподаватель:</b> {_esc(teacher_name)}\n"
            f"⚡ <b>Действие:</b> {_esc(act_lbl)}"
            f"{stream_line}{note_line}"
        )
    else:
        stream_line = f"\n📚 <b>Поток / дисциплина:</b> {describe_stream(item_id)}" if item_id else ""
        notify_text = (
            f"💬 <b>Новое сообщение заведующему кафедрой</b>\n"
            f"👤 <b>Преподаватель:</b> {_esc(teacher_name)}\n"
            f"📌 <b>Должность:</b> {_esc(pos_deg)}"
            f"{stream_line}\n"
            f"📝 <b>Сообщение:</b>\n«{_esc(msg)}»"
        )
    notify_action(user, notify_text, target_teacher_ids=[tid])
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/inbox')
@require_perm('inbox')
def api_inbox():
    return jsonify({'ok': True, 'items': list_requests(get_current_lang())})


@tma_bp.route('/inbox/<int:req_id>/apply', methods=['POST'])
@require_perm('assign')
def api_inbox_apply(req_id):
    snap, req_row = apply_teacher_request(req_id, _actor(g.auth_payload))
    lang = get_current_lang()
    items = list_requests(lang)
    actor_name = g.auth_payload.get('full_name') or 'Заведующий кафедрой'
    stream_line = f"\n📚 {describe_stream(req_row['load_item_id'])}" if req_row.get('load_item_id') else ""
    load_str = describe_teacher_load(req_row['teacher_id'])
    load_line = f"\n📊 Текущая нагрузка: <b>{load_str}</b>" if load_str else ""
    notify_action(
        g.auth_payload,
        f"✅ <b>Корректировка нагрузки применена</b>{stream_line}{load_line}\n👤 {_esc(actor_name)}",
        target_teacher_ids=[req_row['teacher_id']],
        include_admins=False,
    )
    return jsonify({'ok': True, 'undo': snap, 'items': items, **_build_bootstrap(lang)})


@tma_bp.route('/inbox/<int:req_id>', methods=['POST'])
@require_perm('inbox')
def api_inbox_resolve(req_id):
    data = request.get_json(silent=True) or {}
    st = data.get('status', 'read')
    resolve_request(req_id, st)
    items = list_requests(get_current_lang())
    req_row = next((r for r in items if r['id'] == req_id), None)
    
    actor_name = g.auth_payload.get('full_name') or 'Заведующий кафедрой'
    if req_row and req_row.get('request_type') == 'comment':
        if st in ('read', 'approved'):
            notify_text = (
                f"👁 <b>Заведующий ознакомился с вашим сообщением</b>\n"
                f"👤 <b>Заведующий:</b> {_esc(actor_name)}\n"
                f"📝 <b>Ваше сообщение:</b> «{_esc((req_row.get('message') or '')[:200])}»"
            )
        else:
            notify_text = (
                f"📩 <b>Сообщение отклонено заведующим</b>\n"
                f"👤 <b>Заведующий:</b> {_esc(actor_name)}\n"
                f"📝 <b>Ваше сообщение:</b> «{_esc((req_row.get('message') or '')[:200])}»"
            )
    else:
        st_label = '✅ Принята' if st in ('approved', 'read') else '❌ Отклонена'
        msg_snippet = f"\n📝 «{_esc((req_row.get('message') or '')[:120])}»" if req_row and req_row.get('message') else ""
        notify_text = f"📩 <b>Заявка {st_label}</b>{msg_snippet}\n👤 {_esc(actor_name)}"

    notify_action(
        g.auth_payload,
        notify_text,
        target_teacher_ids=[req_row['teacher_id']] if req_row else None,
        include_admins=False,
    )
    return jsonify({'ok': True, 'items': items})


@tma_bp.route('/users')
@require_perm('manage_users')
def api_users():
    return jsonify({'ok': True, 'users': list_users()})


@tma_bp.route('/users', methods=['POST'])
@require_perm('manage_users')
def api_user_create():
    data = request.get_json(silent=True) or {}
    try:
        create_user(data.get('full_name'), data.get('role', 'viewer'), data.get('teacher_id'))
    except ValueError as err:
        return jsonify({'ok': False, 'error': str(err)}), 400
    notify_action(
        g.auth_payload,
        f"🔑 <b>Выдан доступ</b>: {_esc(data.get('full_name'))} ({_esc(data.get('role', 'viewer'))})\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, 'users': list_users()})


@tma_bp.route('/users/<int:uid>/role', methods=['POST'])
@require_perm('manage_users')
def api_user_role(uid):
    data = request.get_json(silent=True) or {}
    new_role = data.get('role', '')
    users = {u['id']: u for u in list_users()}
    target = users.get(uid)
    if not target:
        return jsonify({'ok': False, 'error': 'not_found'}), 404
    if target['role'] == 'admin' and new_role != 'admin' and count_admins() <= 1:
        return jsonify({'ok': False, 'error': 'last_admin'}), 400
    set_role(uid, new_role)
    return jsonify({'ok': True, 'users': list_users()})


@tma_bp.route('/users/<int:uid>/unlink', methods=['POST'])
@require_perm('manage_users')
def api_user_unlink(uid):
    unlink(uid)
    return jsonify({'ok': True, 'users': list_users()})


@tma_bp.route('/users/<int:uid>', methods=['DELETE'])
@require_perm('manage_users')
def api_user_delete(uid):
    try:
        delete_user(uid)
    except ValueError as err:
        return jsonify({'ok': False, 'error': str(err)}), 400
    return jsonify({'ok': True, 'users': list_users()})


@tma_bp.route('/teachers', methods=['POST'])
@tma_bp.route('/teachers/<int:tid>', methods=['POST'])
@require_perm()
def api_teacher_save(tid=None):
    user = g.auth_payload
    actor_name = _actor(user)
    perms = permissions_for(user.get('role'))
    is_admin = 'assign' in perms
    is_self = bool(tid and user.get('role') == 'teacher' and user.get('teacher_id') == tid)

    if not (is_admin or is_self):
        return jsonify({'ok': False, 'error': 'forbidden'}), 403

    data = request.get_json(silent=True) or {}
    saved_id, diffs, is_new = save_teacher(
        data,
        actor_name,
        teacher_id=tid,
        is_self=is_self,
    )
    t_name = describe_teacher(saved_id)

    if is_self:
        lines = [
            f"👤 <b>Преподаватель обновил свой профиль</b>: {t_name}",
            f"👤 Изменил(а): <b>{_esc(actor_name)}</b> (самостоятельно)",
        ]
        if diffs:
            lines.append("📋 <b>Что изменилось:</b>")
            lines.extend(format_teacher_diff_lines(diffs))
        else:
            lines.append("📋 <i>Параметры сохранены без изменений</i>")
        msg = "\n".join(lines)
        notify_action(user, msg, target_teacher_ids=[saved_id], include_admins=True)
    elif is_new:
        lines = [
            f"👥 <b>Добавлен преподаватель/вакансия</b>: {t_name}",
            f"👤 Добавил(а): <b>{_esc(actor_name)}</b>",
        ]
        params = []
        if data.get('position'):
            params.append(f"• Должность: <b>{_esc(data['position'])}</b>")
        if data.get('degree'):
            params.append(f"• Степень: <b>{_esc(data['degree'])}</b>")
        if data.get('rate'):
            params.append(f"• Ставка: <b>{data['rate']} ст.</b>")
        if data.get('competencies'):
            params.append(f"• Компетенции: <b>{_esc(data['competencies'])}</b>")
        if params:
            lines.append("📋 <b>Параметры:</b>")
            lines.extend(params)
        msg = "\n".join(lines)
        notify_action(user, msg, target_teacher_ids=[saved_id], include_admins=True)
    else:
        lines = [
            f"👥 <b>Обновлена карточка ППС</b>: {t_name}",
            f"👤 Изменил(а): <b>{_esc(actor_name)}</b>",
        ]
        if diffs:
            lines.append("📋 <b>Что изменилось:</b>")
            lines.extend(format_teacher_diff_lines(diffs))
        else:
            lines.append("📋 <i>Параметры сохранены без изменений</i>")
        msg = "\n".join(lines)
        notify_action(user, msg, target_teacher_ids=[saved_id], include_admins=True)

    return jsonify({'ok': True, 'teacher_id': saved_id, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/teachers/<int:tid>', methods=['DELETE'])
@require_perm('assign')
def api_teacher_delete(tid):
    name = describe_teacher(tid)
    delete_teacher(tid, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"🗑 <b>Удалена карточка ППС</b>: {name}\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/teachers/bulk-delete', methods=['POST'])
@require_perm('assign')
def api_teachers_bulk_delete():
    data = request.get_json(silent=True) or {}
    teacher_ids = data.get('teacher_ids') or []
    cnt = bulk_delete_teachers(teacher_ids, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"🗑 <b>Массовое удаление ППС</b>: {cnt} карт.\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, 'deleted': cnt, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/teachers/<int:tid>/unassign', methods=['POST'])
@require_perm('assign')
def api_teacher_unassign(tid):
    data = request.get_json(silent=True) or {}
    item_ids = data.get('item_ids') or []
    t_name = describe_teacher(tid)
    snap = unassign_teacher_streams(tid, item_ids, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"↩️ <b>Снята нагрузка</b>: {t_name} ({len(item_ids)} поток.)\n👤 {_esc(_actor(g.auth_payload))}",
        target_teacher_ids=[tid],
    )
    return jsonify({'ok': True, 'undo': snap, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/streams', methods=['POST'])
@tma_bp.route('/streams/<int:iid>', methods=['POST'])
@require_perm('assign')
def api_stream_save(iid=None):
    data = request.get_json(silent=True) or {}
    saved_id = save_stream(data, _actor(g.auth_payload), item_id=iid)
    action_lbl = 'Обновлён поток' if iid else 'Добавлен поток'
    notify_action(
        g.auth_payload,
        f"📚 <b>{action_lbl}</b>: {describe_stream(saved_id)}\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, 'item_id': saved_id, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/streams/<int:iid>', methods=['DELETE'])
@require_perm('assign')
def api_stream_delete(iid):
    desc = describe_stream(iid)
    delete_stream(iid, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"🗑 <b>Удалён поток</b>: {desc}\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/streams/bulk-delete', methods=['POST'])
@require_perm('assign')
def api_streams_bulk_delete():
    data = request.get_json(silent=True) or {}
    item_ids = data.get('item_ids') or []
    cnt = bulk_delete_streams(item_ids, _actor(g.auth_payload))
    notify_action(
        g.auth_payload,
        f"🗑 <b>Массовое удаление потоков</b>: {cnt} шт.\n👤 {_esc(_actor(g.auth_payload))}",
    )
    return jsonify({'ok': True, 'deleted': cnt, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/department', methods=['POST'])
@require_perm('assign')
def api_department_save():
    data = request.get_json(silent=True) or {}
    update_department_settings(data, _actor(g.auth_payload))
    return jsonify({'ok': True, **_build_bootstrap(get_current_lang())})


@tma_bp.route('/reports/form3')
@require_perm('reports')
def api_form3():
    return jsonify({'ok': True, 'form3': get_form_3_data()})


@tma_bp.route('/export/gsheets')
@require_perm('reports')
def api_export_gsheets():
    csv_data = '\ufeff' + export_google_sheets_csv()
    return Response(
        csv_data,
        mimetype='text/csv; charset=utf-8',
        headers={'Content-Disposition': 'attachment; filename=uniload_google_sheets.csv'},
    )


@tma_bp.route('/export/form3-csv')
@require_perm('reports')
def api_export_form3_csv():
    csv_data = '\ufeff' + generate_form3_csv()
    return Response(
        csv_data,
        mimetype='text/csv; charset=utf-8',
        headers={'Content-Disposition': 'attachment; filename=forma_3_uniload.csv'},
    )


@tma_bp.route('/pdf/form3.pdf')
@require_perm('reports')
def api_pdf_form3():
    pdf_bytes = build_form3_pdf(get_current_lang())
    return Response(
        pdf_bytes,
        mimetype='application/pdf',
        headers={'Content-Disposition': 'attachment; filename=forma_3_kafedra.pdf'},
    )


@tma_bp.route('/pdf/form2/<int:teacher_id>.pdf')
@require_perm()
def api_pdf_form2(teacher_id):
    user = g.auth_payload
    perms = permissions_for(user['role'])
    if 'view_all' not in perms and user.get('teacher_id') != teacher_id:
        return jsonify({'ok': False, 'error': 'forbidden'}), 403
    pdf_bytes = build_form2_pdf(teacher_id, get_current_lang())
    if not pdf_bytes:
        return jsonify({'ok': False, 'error': 'not_found'}), 404
    return Response(
        pdf_bytes,
        mimetype='application/pdf',
        headers={'Content-Disposition': f'attachment; filename=forma_2_teacher_{teacher_id}.pdf'},
    )


@tma_bp.route('/sheet/form3')
@require_perm('reports')
def api_sheet_form3():
    html = render_template('report_form3.html', form3=get_form_3_data(), embed=True)
    return jsonify({'ok': True, 'html': html, 'width': 1060})


@tma_bp.route('/sheet/form2/<int:teacher_id>')
@require_perm()
def api_sheet_form2(teacher_id):
    user = g.auth_payload
    perms = permissions_for(user['role'])
    if 'view_all' not in perms and user.get('teacher_id') != teacher_id:
        return jsonify({'ok': False, 'error': 'forbidden'}), 403
    profile = get_teacher_profile(teacher_id)
    if not profile:
        return jsonify({'ok': False, 'error': 'not_found'}), 404
    html = render_template('report_form2.html', p=profile, embed=True)
    return jsonify({'ok': True, 'html': html, 'width': 820})
