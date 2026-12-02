import hashlib
import hmac
import json
import os
import sys
import tempfile
import time
import unittest
from urllib.parse import urlencode

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import config
import database
from app import app
from database import get_db
from seed_data import seed_database
from services.user_service import ensure_default_users


TEST_BOT_TOKEN = '123456789:AAExampleSecretBotTokenForHmacTests'


def sign_init_data(user_dict, bot_token=TEST_BOT_TOKEN, auth_date=None, start_param=None):
    params = {
        'auth_date': str(int(time.time()) if auth_date is None else auth_date),
        'query_id': 'AAHdF6IQAAAAAN0XohDhrOrc',
        'user': json.dumps(user_dict, ensure_ascii=False, separators=(',', ':')),
    }
    if start_param:
        params['start_param'] = start_param
    check_string = '\n'.join(f'{k}={params[k]}' for k in sorted(params))
    secret = hmac.new(b'WebAppData', bot_token.encode(), hashlib.sha256).digest()
    params['hash'] = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
    return urlencode(params)


class TestTMAAndRBAC(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._orig_db = database.DB_PATH
        cls._orig_token = config.BOT_TOKEN
        cls._orig_dev = config.DEV_MODE

        cls._tmp = tempfile.NamedTemporaryFile(suffix='.db', delete=False)
        cls._tmp.close()
        database.DB_PATH = cls._tmp.name
        config.BOT_TOKEN = TEST_BOT_TOKEN
        config.DEV_MODE = False

        seed_database()
        database.migrate()
        ensure_default_users()

        app.config['TESTING'] = True
        cls.client = app.test_client()

    @classmethod
    def tearDownClass(cls):
        database.DB_PATH = cls._orig_db
        config.BOT_TOKEN = cls._orig_token
        config.DEV_MODE = cls._orig_dev
        try:
            os.unlink(cls._tmp.name)
        except OSError:
            pass

    def test_01_mobile_shell_renders(self):
        r = self.client.get('/mobile')
        self.assertEqual(r.status_code, 200)
        self.assertIn(b'UniLoad', r.data)
        for mod in (b'i18n.js', b'views.js', b'sheets.js', b'gestures.js', b'app.js'):
            self.assertIn(b'/static/js/tma/' + mod, r.data)

    def test_02_forged_or_expired_initdata_rejected(self):
        # Forged signature -> treated as anonymous, 401 on protected endpoint
        bad = sign_init_data({'id': 900001, 'first_name': 'Eve'}, bot_token='wrong_token')
        r = self.client.get('/api/tma/bootstrap', headers={'X-Telegram-Init-Data': bad})
        self.assertEqual(r.get_json()['auth_status'], 'anonymous')

        # Expired initData -> rejected
        old = sign_init_data({'id': 900001, 'first_name': 'Eve'}, auth_date=int(time.time()) - 999999)
        r = self.client.get('/api/tma/bootstrap', headers={'X-Telegram-Init-Data': old})
        self.assertEqual(r.get_json()['auth_status'], 'anonymous')

    def test_03_first_admin_claim_only_once(self):
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head', 'username': 'head_vt'})}
        # Before claim -> unlinked with setup_available=True
        r = self.client.get('/api/tma/bootstrap', headers=admin_hdr)
        body = r.get_json()
        self.assertEqual(body['auth_status'], 'unlinked')
        self.assertTrue(body['info']['setup_available'])

        # First claim succeeds
        r = self.client.post('/api/tma/claim-admin', headers=admin_hdr)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.get_json()['user']['role'], 'admin')

        # Second stranger CANNOT claim admin anymore!
        stranger_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700999, 'first_name': 'Stranger'})}
        r = self.client.post('/api/tma/claim-admin', headers=stranger_hdr)
        self.assertEqual(r.status_code, 403)

    def test_04_streams_unique_and_split_bulk_undo(self):
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}
        boot = self.client.get('/api/tma/bootstrap', headers=admin_hdr).get_json()
        self.assertEqual(boot['auth_status'], 'ok')
        streams = boot['streams']
        # Must equal distinct load_items count (113), no LEFT JOIN duplicates!
        ids = [s['id'] for s in streams]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(ids), 113)
        self.assertGreater(len(boot['suggestions']), 0)

        target_stream = streams[0]
        t1, t2 = boot['teachers'][0]['id'], boot['teachers'][1]['id']
        half = round(target_stream['credits'] / 2, 1)
        rest = round(target_stream['credits'] - half, 1)

        # Split stream across 2 co-teachers
        r = self.client.post(
            '/api/tma/allocations',
            headers=admin_hdr,
            json={'item_id': target_stream['id'], 'allocations': [
                {'teacher_id': t1, 'credits': half},
                {'teacher_id': t2, 'credits': rest},
            ]},
        )
        self.assertEqual(r.status_code, 200)
        res = r.get_json()
        updated = next(s for s in res['streams'] if s['id'] == target_stream['id'])
        self.assertEqual(len(updated['allocations']), 2)

        # Over-capacity split must fail with 400 over_capacity
        bad_r = self.client.post(
            '/api/tma/allocations',
            headers=admin_hdr,
            json={'item_id': target_stream['id'], 'allocations': [
                {'teacher_id': t1, 'credits': target_stream['credits'] + 5},
            ]},
        )
        self.assertEqual(bad_r.status_code, 400)
        self.assertEqual(bad_r.get_json()['error'], 'over_capacity')

        # Undo restores previous allocations
        u = self.client.post('/api/tma/undo', headers=admin_hdr, json={'snapshot': res['undo']})
        self.assertEqual(u.status_code, 200)
        restored = next(s for s in u.get_json()['streams'] if s['id'] == target_stream['id'])
        self.assertEqual(len(restored['allocations']), len(target_stream['allocations']))

        # Bulk assign 3 streams + undo
        bulk_ids = [streams[1]['id'], streams[2]['id'], streams[3]['id']]
        b = self.client.post(
            '/api/tma/bulk-assign',
            headers=admin_hdr,
            json={'item_ids': bulk_ids, 'teacher_id': t1, 'mode': 'replace'},
        )
        self.assertEqual(b.status_code, 200)
        self.client.post('/api/tma/undo', headers=admin_hdr, json={'snapshot': b.get_json()['undo']})

    def test_05_invite_linking_and_strict_teacher_rbac(self):
        # Fetch teacher invite code from DB
        conn = get_db()
        t_user = conn.execute("SELECT id, invite_code, teacher_id FROM users WHERE role = 'teacher' LIMIT 1").fetchone()
        conn.close()

        teacher_hdr = {
            'X-Telegram-Init-Data': sign_init_data(
                {'id': 800111, 'first_name': 'Teacher', 'username': 'bereke_t'},
                start_param=f"inv_{t_user['invite_code']}",
            )
        }
        boot = self.client.get('/api/tma/bootstrap', headers=teacher_hdr).get_json()
        self.assertEqual(boot['auth_status'], 'ok')
        self.assertEqual(boot['user']['role'], 'teacher')
        self.assertIn('home', boot)
        self.assertNotIn('streams', boot)  # Teacher never gets department management feed!

        # Replay of used invite code by another Telegram account must NOT link!
        attacker_hdr = {
            'X-Telegram-Init-Data': sign_init_data(
                {'id': 800222, 'first_name': 'Attacker'},
                start_param=f"inv_{t_user['invite_code']}",
            )
        }
        att_boot = self.client.get('/api/tma/bootstrap', headers=attacker_hdr).get_json()
        self.assertEqual(att_boot['auth_status'], 'unlinked')

        # Teacher CANNOT assign, split, bulk-assign, or manage users (403 Forbidden)
        for ep, payload in [
            ('/api/tma/assign', {'item_id': 1, 'teacher_id': 1}),
            ('/api/tma/allocations', {'item_id': 1, 'allocations': []}),
            ('/api/tma/bulk-assign', {'item_ids': [1], 'teacher_id': 1}),
        ]:
            resp = self.client.post(ep, headers=teacher_hdr, json=payload)
            self.assertEqual(resp.status_code, 403)
        self.assertEqual(self.client.get('/api/tma/users', headers=teacher_hdr).status_code, 403)

        # Teacher CAN confirm own load & submit note
        ok_req = self.client.post(
            '/api/tma/my/request',
            headers=teacher_hdr,
            json={'kind': 'approve_load', 'message': 'Подтверждаю'},
        )
        self.assertEqual(ok_req.status_code, 200)

    def test_06_viewer_reports_and_bilingual_switch(self):
        conn = get_db()
        v_user = conn.execute("SELECT invite_code FROM users WHERE role = 'viewer' LIMIT 1").fetchone()
        conn.close()

        viewer_hdr = {
            'X-Telegram-Init-Data': sign_init_data(
                {'id': 800333, 'first_name': 'Methodist'},
                start_param=f"inv_{v_user['invite_code']}",
            )
        }
        boot = self.client.get('/api/tma/bootstrap', headers=viewer_hdr).get_json()
        self.assertEqual(boot['user']['role'], 'viewer')
        self.assertIn('streams', boot)

        # Viewer cannot modify load
        self.assertEqual(
            self.client.post('/api/tma/assign', headers=viewer_hdr, json={'item_id': 1, 'teacher_id': 1}).status_code,
            403,
        )

        # Signed download token works without headers (for external Safari CSV & PDF exports)
        dl = boot['dl_token']
        csv_r = self.client.get(f'/api/tma/export/gsheets?dl_token={dl}')
        self.assertEqual(csv_r.status_code, 200)
        self.assertIn('text/csv', csv_r.headers['Content-Type'])

        pdf3 = self.client.get(f'/api/tma/pdf/form3.pdf?dl_token={dl}')
        self.assertEqual(pdf3.status_code, 200)
        self.assertEqual(pdf3.headers['Content-Type'], 'application/pdf')
        self.assertTrue(pdf3.data.startswith(b'%PDF'))

        pdf2 = self.client.get(f'/api/tma/pdf/form2/1.pdf?dl_token={dl}')
        self.assertEqual(pdf2.status_code, 200)
        self.assertTrue(pdf2.data.startswith(b'%PDF'))

        sh3 = self.client.get('/api/tma/sheet/form3', headers=viewer_hdr).get_json()
        self.assertTrue(sh3['ok'])
        self.assertIn('a4-paper', sh3['html'])

        # Instant language switch RU -> KK
        kk = self.client.post('/api/tma/lang', headers=viewer_hdr, json={'lang': 'kk'}).get_json()
        self.assertEqual(kk['lang'], 'kk')
        self.client.post('/api/tma/lang', headers=viewer_hdr, json={'lang': 'ru'})

    def test_07_dynamic_crud_teachers_vacancies_streams_roles(self):
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}

        # 1. Create a new stream
        s_res = self.client.post('/api/tma/streams', headers=admin_hdr, json={
            'discipline_ru': 'Машинное обучение',
            'discipline_kk': 'Машиналық оқыту',
            'groups': 'ИИ-24',
            'students': 28,
            'credits': 6.0,
            'semester': 1,
            'with_lecture': True,
            'level': 1,
        }).get_json()
        self.assertTrue(s_res['ok'])
        new_item_id = s_res['item_id']

        # 2. Create an open vacancy & assign the new stream to it
        v_res = self.client.post('/api/tma/teachers', headers=admin_hdr, json={
            'full_name': 'Вакансия ML',
            'position': 'Доцент',
            'degree': 'PhD',
            'rate': 1.0,
            'target': 65,
            'competencies': 'Машинное обучение, Python',
            'is_vacancy': True,
        }).get_json()
        self.assertTrue(v_res['ok'])
        vac_tid = v_res['teacher_id']

        self.client.post('/api/tma/assign', headers=admin_hdr, json={
            'item_id': new_item_id,
            'teacher_id': vac_tid,
        })

        # 3. Hire a real person onto that vacancy -> keeps stream assignment & creates user invite!
        hire_res = self.client.post(f'/api/tma/teachers/{vac_tid}', headers=admin_hdr, json={
            'full_name': 'Ахметов Серик Канатович',
            'position': 'Доцент',
            'degree': 'PhD',
            'rate': 1.0,
            'target': 65,
            'competencies': 'Машинное обучение, Python',
            'is_vacancy': False,
            'role': 'teacher',
        }).get_json()
        hired_t = next(t for t in hire_res['teachers'] if t['id'] == vac_tid)
        self.assertFalse(hired_t['is_vacancy'])
        self.assertEqual(hired_t['short_name'], 'Ахметов С.К.')
        self.assertEqual(hired_t['year'], 6.0)

        users_list = self.client.get('/api/tma/users', headers=admin_hdr).get_json()['users']
        hired_u = next((u for u in users_list if u['teacher_id'] == vac_tid), None)
        self.assertIsNotNone(hired_u)
        self.assertIn('startapp=inv_', hired_u['invite_link'])

        # 4. Change hired user's role to viewer & back to teacher; sole admin cannot be demoted
        r_role = self.client.post(f"/api/tma/users/{hired_u['id']}/role", headers=admin_hdr, json={'role': 'viewer'})
        self.assertEqual(r_role.status_code, 200)
        sole_admin = next(u for u in users_list if u['role'] == 'admin')
        demote_sole = self.client.post(f"/api/tma/users/{sole_admin['id']}/role", headers=admin_hdr, json={'role': 'teacher'})
        self.assertEqual(demote_sole.status_code, 400)

        # 5. Delete teacher & stream cleanly
        del_t = self.client.delete(f'/api/tma/teachers/{vac_tid}', headers=admin_hdr).get_json()
        self.assertTrue(del_t['ok'])
        freed_stream = next(s for s in del_t['streams'] if s['id'] == new_item_id)
        self.assertEqual(freed_stream['status'], 'free')

        del_s = self.client.delete(f'/api/tma/streams/{new_item_id}', headers=admin_hdr).get_json()
        self.assertTrue(del_s['ok'])

    def test_08_invite_route_and_auto_teacher_card(self):
        # /m route used by BotFather direct link must return 200
        m_resp = self.client.get('/m?tgWebAppStartParam=inv_test123')
        self.assertEqual(m_resp.status_code, 200)

        # Creating a teacher-role user without teacher_id auto-creates a teacher card
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}
        u_res = self.client.post('/api/tma/users', headers=admin_hdr, json={
            'full_name': 'Урал Серик',
            'role': 'teacher',
        }).get_json()
        self.assertTrue(u_res['ok'])
        created = next(u for u in u_res['users'] if u['full_name'] == 'Урал Серик')
        self.assertIsNotNone(created['teacher_id'])

        # Redeem invite via start_param and verify bootstrap returns home (not None)
        code = created['invite_link'].split('inv_')[-1]
        t_hdr = {
            'X-Telegram-Init-Data': sign_init_data(
                {'id': 900111, 'first_name': 'Ural'},
                start_param=f'inv_{code}',
            )
        }
        boot = self.client.get('/api/tma/bootstrap', headers=t_hdr).get_json()
        self.assertEqual(boot['auth_status'], 'ok')
        self.assertIsNotNone(boot['home'])
        self.assertEqual(boot['home']['teacher']['full_name'], 'Урал Серик')

    def test_09_bot_chat_notifications_on_actions(self):
        from unittest.mock import patch
        sent = []

        def fake_send(chat_id, text):
            sent.append((chat_id, text))

        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}
        with patch('services.bot_notify.send_telegram_message', side_effect=fake_send):
            # Clear stream 1 first, then assign 2 teachers sequentially via 1-tap /api/tma/assign
            self.client.post('/api/tma/allocations', headers=admin_hdr, json={'item_id': 1, 'allocations': []})
            r1 = self.client.post('/api/tma/assign', headers=admin_hdr, json={'item_id': 1, 'teacher_id': 2}).get_json()
            self.assertTrue(r1['ok'])
            s1 = next(s for s in r1['streams'] if s['id'] == 1)
            self.assertEqual(len(s1['allocations']), 1)

            r2 = self.client.post('/api/tma/assign', headers=admin_hdr, json={'item_id': 1, 'teacher_id': 3}).get_json()
            self.assertTrue(r2['ok'])
            s2 = next(s for s in r2['streams'] if s['id'] == 1)
            self.assertEqual(len(s2['allocations']), 2)
            self.assertAlmostEqual(sum(a['credits'] for a in s2['allocations']), s2['credits'])
        self.assertTrue(any(cid == 700001 and 'Назначение' in txt for cid, txt in sent))

    def test_10_telegram_bot_webhook_commands(self):
        from unittest.mock import patch
        calls = []

        def fake_api(method, payload, timeout=6):
            calls.append((method, payload))
            return {'ok': True}

        # Wrong secret -> 403
        bad = self.client.post('/api/telegram/webhook/wrongsecret', json={'message': {}})
        self.assertEqual(bad.status_code, 403)

        secret = config.webhook_secret()
        # Claim admin via /api/tma/claim-admin first so tg_id 700001 is admin
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}
        self.client.post('/api/tma/claim-admin', headers=admin_hdr)

        with patch('services.bot_notify.telegram_api_call', side_effect=fake_api):
            for cmd, expect_substr in [
                ('/start', 'UniLoad'),
                ('/app', 'UniLoad'),
                ('/myload', 'Бояров'),
                ('/status', 'Сводка кафедры'),
                ('/help', 'Команды UniLoad'),
            ]:
                calls.clear()
                r = self.client.post(f'/api/telegram/webhook/{secret}', json={
                    'message': {
                        'chat': {'id': 700001},
                        'from': {'id': 700001, 'first_name': 'Head'},
                        'text': cmd,
                    }
                })
                self.assertEqual(r.status_code, 200)
                self.assertTrue(
                    any(m == 'sendMessage' and expect_substr in p.get('text', '') for m, p in calls),
                    f"Command {cmd} missing expected '{expect_substr}' in {calls}",
                )

            # /start inv_<code> links unlinked user cleanly
            users_list = self.client.get('/api/tma/users', headers=admin_hdr).get_json()['users']
            unlinked = next(u for u in users_list if not u['linked'])
            inv_code = unlinked['invite_link'].split('inv_')[-1]
            calls.clear()
            r_inv = self.client.post(f'/api/telegram/webhook/{secret}', json={
                'message': {
                    'chat': {'id': 8800123},
                    'from': {'id': 8800123, 'first_name': 'Tester', 'username': 'tester_pps'},
                    'text': f'/start inv_{inv_code}',
                }
            })
            self.assertEqual(r_inv.status_code, 200)
            self.assertTrue(any(m == 'sendMessage' and 'Аккаунт привязан' in p.get('text', '') for m, p in calls))
            users_after = self.client.get('/api/tma/users', headers=admin_hdr).get_json()['users']
            now_linked = next(u for u in users_after if u['id'] == unlinked['id'])
            self.assertTrue(now_linked['linked'])

    def test_11_teacher_card_detailed_notifications_and_self_profile_edit(self):
        from unittest.mock import patch
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}
        self.client.post('/api/tma/claim-admin', headers=admin_hdr)

        # 1. Admin edits teacher card -> detailed Telegram notification with diffs
        sent = []

        def fake_send(chat_id, text):
            sent.append((chat_id, text))

        with patch('services.bot_notify.send_telegram_message', side_effect=fake_send):
            r = self.client.post('/api/tma/teachers/2', headers=admin_hdr, json={
                'full_name': 'Бояров Артем Владимирович',
                'position': 'Доцент',
                'degree': 'к.т.н.',
                'rate': 0.75,
                'target': 48.8,
                'competencies': 'Алгоритмы, C++',
            }).get_json()
            self.assertTrue(r['ok'])

        # Verify detailed diff notification was dispatched
        self.assertTrue(len(sent) > 0)
        notify_text = sent[0][1]
        self.assertIn('Обновлена карточка ППС', notify_text)
        self.assertIn('Что изменилось', notify_text)
        self.assertIn('Должность:', notify_text)
        self.assertIn('Доцент', notify_text)
        self.assertIn('Ставка:', notify_text)
        self.assertIn('0.75 ст.', notify_text)
        self.assertIn('Компетенции:', notify_text)
        self.assertIn('Алгоритмы, C++', notify_text)

        # 2. Link a Telegram user to teacher #2 so they act as that teacher
        conn = get_db()
        u2 = conn.execute("SELECT id FROM users WHERE teacher_id = 2").fetchone()
        if not u2:
            cur = conn.execute("INSERT INTO users (full_name, role, teacher_id) VALUES ('Бояров А.В.', 'teacher', 2)")
            uid2 = cur.lastrowid
        else:
            uid2 = u2['id']
        conn.execute("UPDATE users SET telegram_id = 700002, role = 'teacher' WHERE id = ?", (uid2,))
        conn.commit()
        conn.close()

        teacher_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700002, 'first_name': 'Artem'})}

        # Teacher views their profile via bootstrap
        boot = self.client.get('/api/tma/bootstrap', headers=teacher_hdr).get_json()
        self.assertEqual(boot['auth_status'], 'ok')
        self.assertIsNotNone(boot['home'])
        self.assertEqual(boot['home']['teacher']['position_ru'], 'Доцент')

        # Teacher self-edits their profile (degree & competencies)
        sent.clear()
        with patch('services.bot_notify.send_telegram_message', side_effect=fake_send):
            self_res = self.client.post('/api/tma/teachers/2', headers=teacher_hdr, json={
                'full_name': 'Бояров Артем Владимирович',
                'position': 'Доцент',
                'degree': 'PhD',
                'rate': 1.5,  # Attempting to change rate should be ignored in is_self mode
                'competencies': 'Python, Машинное обучение, C++',
            }).get_json()
            self.assertTrue(self_res['ok'])
            self.assertEqual(self_res['home']['teacher']['degree_ru'], 'PhD')
            self.assertEqual(self_res['home']['teacher']['rate'], 0.75)  # rate was preserved!

        # Verify admin received notification of teacher self-edit
        admin_notified = any(cid == 700001 and 'Преподаватель обновил свой профиль' in txt for cid, txt in sent)
        self.assertTrue(admin_notified)
        self_notify = next(txt for cid, txt in sent if 'Преподаватель обновил свой профиль' in txt)
        self.assertIn('Учёная степень:', self_notify)
        self.assertIn('PhD', self_notify)
        self.assertIn('Компетенции:', self_notify)
        self.assertIn('Машинное обучение', self_notify)

        # 3. Teacher attempts to edit ANOTHER teacher's profile -> 403 Forbidden
        forbidden_res = self.client.post('/api/tma/teachers/3', headers=teacher_hdr, json={
            'full_name': 'Каменский Г.А.',
        })
        self.assertEqual(forbidden_res.status_code, 403)

    def test_12_teacher_comment_notification_and_inbox_read(self):
        from unittest.mock import patch
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700001, 'first_name': 'Head'})}
        teacher_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700002, 'first_name': 'Artem'})}

        sent = []
        def fake_send(cid, txt):
            sent.append((cid, txt))

        # Teacher sends a comment to the head of department
        with patch('services.bot_notify.send_telegram_message', side_effect=fake_send):
            r = self.client.post('/api/tma/my/request', headers=teacher_hdr, json={
                'kind': 'comment',
                'message': 'Прошу перенести занятия во вторник на первую пару.',
            })
            self.assertEqual(r.status_code, 200)

        # 1. Verify admin (700001) received detailed message
        admin_notes = [txt for cid, txt in sent if cid == 700001 and 'Новое сообщение заведующему' in txt]
        self.assertTrue(len(admin_notes) > 0)
        self.assertIn('Бояров Артем Владимирович', admin_notes[0])
        self.assertIn('Прошу перенести занятия', admin_notes[0])

        # 2. Verify teacher (700002) also received confirmation
        teacher_notes = [txt for cid, txt in sent if cid == 700002 and 'Новое сообщение заведующему' in txt]
        self.assertTrue(len(teacher_notes) > 0)

        # 3. Admin views inbox
        inbox_res = self.client.get('/api/tma/inbox', headers=admin_hdr).get_json()
        self.assertTrue(inbox_res['ok'])
        items = inbox_res['items']
        comment_item = next(i for i in items if i['request_type'] == 'comment' and 'перенести занятия' in i['message'])
        self.assertEqual(comment_item['status'], 'pending')

        # 4. Admin marks comment as read (not approve / reject!)
        sent.clear()
        with patch('services.bot_notify.send_telegram_message', side_effect=fake_send):
            resolve_res = self.client.post(f'/api/tma/inbox/{comment_item["id"]}', headers=admin_hdr, json={
                'status': 'read',
            }).get_json()
            self.assertTrue(resolve_res['ok'])

        # Verify teacher received notification that head of department read the message
        teacher_read_notes = [txt for cid, txt in sent if cid == 700002 and 'ознакомился с вашим сообщением' in txt]
        self.assertTrue(len(teacher_read_notes) > 0)
        self.assertIn('перенести занятия', teacher_read_notes[0])

    def test_13_excel_csv_import_and_workspace_onboarding(self):
        import io
        import openpyxl

        # 1. A new user who found the bot via search sets up their own department workspace
        new_head_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700555, 'first_name': 'Saken', 'username': 'saken_head'})}
        setup_res = self.client.post('/api/tma/setup-workspace', headers=new_head_hdr, json={
            'full_name': 'Сакенов Сакен Сакенович',
            'dept_name': 'Кафедра искусственного интеллекта',
            'clean_slate': False,
        }).get_json()
        self.assertTrue(setup_res['ok'])
        self.assertEqual(setup_res['auth_status'], 'ok')
        self.assertEqual(setup_res['user']['role'], 'admin')
        self.assertEqual(setup_res['department']['name_ru'], 'Кафедра искусственного интеллекта')

        # 2. Head edits their own profile via /api/tma/profile
        prof_res = self.client.post('/api/tma/profile', headers=new_head_hdr, json={
            'full_name': 'Сакенов Сакен Болатович',
            'position': 'Заведующий кафедрой',
            'degree': 'PhD',
            'rate': 1.0,
            'competencies': 'Deep Learning, NLP',
        }).get_json()
        self.assertTrue(prof_res['ok'])
        self.assertIn('Сакенов', prof_res['user']['full_name'])

        # 3. Test Excel (.xlsx) upload and parsing
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = 'Нагрузка'
        ws.append(['Семестр', 'Наименование дисциплины', 'Тип занятий', 'Учебный поток / Группа', 'Кол-во студентов', 'Кредиты', 'Преподаватель', 'Ставка', 'Должность'])
        ws.append(['1 сем', 'Нейронные сети и глубокое обучение', 'Лекция', 'ИИ-24-1', 32, 6, 'Ахметова Алия Сериковна', 1.0, 'Доцент'])
        ws.append(['2 сем', 'Компьютерное зрение', 'Лекция', 'ИИ-24-2', 28, 5, 'Свободно (не назначено)', '', ''])

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        imp_res = self.client.post(
            '/api/tma/import-workload',
            headers=new_head_hdr,
            data={'file': (buf, 'custom_load.xlsx'), 'replace': '0'},
            content_type='multipart/form-data',
        ).get_json()
        self.assertTrue(imp_res['ok'])
        summary = imp_res['import_summary']
        self.assertEqual(summary['streams_imported'], 2)
        self.assertGreaterEqual(summary['teachers_imported'], 1)
        self.assertEqual(summary['assignments_imported'], 1)

        # Verify the newly imported teacher has an invite link in /api/tma/users
        users_res = self.client.get('/api/tma/users', headers=new_head_hdr).get_json()
        aliya_user = next((u for u in users_res['users'] if 'Ахметова' in (u['full_name'] or '')), None)
        self.assertIsNotNone(aliya_user)
        self.assertIn('inv_', aliya_user['invite_link'])

        # 4. Multi-sheet Excel import: test that ALL pages/sheets in workbook are imported
        wb_multi = openpyxl.Workbook()
        ws1 = wb_multi.active
        ws1.title = '1 сем Бакалавриат'
        ws1.append(['Наименование дисциплины', 'Группа', 'Кредиты', 'Преподаватель'])
        ws1.append(['Анализ данных', 'ИИ-21', 5, 'Мусин Канат Б.'])

        ws2 = wb_multi.create_sheet(title='2 сем Магистратура')
        ws2.append(['Наименование дисциплины', 'Группа', 'Кредиты', 'Преподаватель'])
        ws2.append(['Машинное обучение в робототехнике', 'МИИ-11', 6, 'Сериков Болат Т.'])

        buf_multi = io.BytesIO()
        wb_multi.save(buf_multi)
        buf_multi.seek(0)

        multi_res = self.client.post(
            '/api/tma/import-workload',
            headers=new_head_hdr,
            data={'file': (buf_multi, 'multi_sheet_load.xlsx'), 'replace': '0'},
            content_type='multipart/form-data',
        ).get_json()
        self.assertTrue(multi_res['ok'])
        m_summary = multi_res['import_summary']
        self.assertEqual(m_summary['streams_imported'], 2)
        self.assertGreaterEqual(m_summary['teachers_imported'], 2)

    def test_14_logout_me_and_smart_csv_parsing(self):
        # 1. Test logout-me endpoint: user unlinks themselves
        hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 880011, 'first_name': 'TestUser', 'username': 'test_logout'})}
        setup_res = self.client.post('/api/tma/setup-workspace', headers=hdr, json={
            'full_name': 'Выходящий Пользователь',
            'dept_name': 'Временная кафедра',
            'clean_slate': False,
        }).get_json()
        self.assertEqual(setup_res['auth_status'], 'ok')

        logout_res = self.client.post('/api/tma/logout-me', headers=hdr).get_json()
        self.assertTrue(logout_res['ok'])
        self.assertEqual(logout_res['authStatus'], 'unlinked')

        # Next check should be unlinked
        boot_res = self.client.get('/api/tma/bootstrap', headers=hdr).get_json()
        self.assertEqual(boot_res['auth_status'], 'unlinked')

        # 2. Test smart parsing of full university workload file (source_load_data.csv)
        with open('data/source_load_data.csv', 'rb') as f:
            csv_bytes = f.read()

        from services.import_service import parse_and_import_workload
        res = parse_and_import_workload(csv_bytes, filename='source_load_data.csv', replace_existing=False)
        self.assertGreaterEqual(res['streams_imported'], 100)
        self.assertGreaterEqual(res['assignments_imported'], 100)
        conn = get_db()
        total_teachers = conn.execute("SELECT COUNT(*) FROM teachers").fetchone()[0]
        conn.close()
        self.assertGreaterEqual(total_teachers, 20)

    def test_15_form1_form3_individual_sheets_dedup(self):
        import io
        import openpyxl
        from services.import_service import parse_and_import_workload

        wb = openpyxl.Workbook()
        # Sheet 1: Master Form 1
        ws1 = wb.active
        ws1.title = 'Форма1 2022г.'
        ws1.append(['БТТУ'])
        ws1.append(['2022-2023 оқу жылына бойынша оқу жүктемесінің есебі'])
        ws1.append([
            '№', 'Пән атауы', 'Кредит саны', 'Топ', 'Студент саны',
            '1-дәріспен, 2-дәріссіз', 'Курстық (1-жұмыс, 2-жоба)',
            'Барлығы', None, '',
        ])
        ws1.append([None, None, None, None, None, None, None, 'академиялық сағаттарда', 'кредиттерде', None])
        ws1.append([None, None, None, None, None, '1 семестр күндізгі бөлім (бакалавриат)', None, None, None, None])
        ws1.append([1, 'Компьютерлік модельдеу', 5, 'ИС-21', 19, 1, 0, 0, 5, 'КГА'])
        ws1.append([2, 'Ақпараттық қауіпсіздік', 5, 'ИС-43', 20, 2, 0, 0, 10, 'БСС, БСС'])
        ws1.append([3, 'Аттестаттау комиссиясы', 12, 'ИС-41', 20, None, None, 0, 0, None])

        # Sheet 2: Form 3 teacher summary with blank teacher header + artifact rows
        ws3 = wb.create_sheet('Форма 3')
        ws3.append(['БТТУ'])
        ws3.append(['№3 формасы'])
        ws3.append(['"___" ________________20__ж.'])
        ws3.append(['№', '  ', 'Кредит саны'])
        ws3.append(['I сем. БАКАЛАВРИАТ'])
        ws3.append([1, 'Каменский ГА', 5])
        ws3.append([2, 'Береке СС', 10])
        ws3.append([None, 'ЖЫЛЫНА БАРЛЫҒЫ', 15])

        # Sheet 3: Individual per-teacher duplicate sheet (should be skipped since master exists)
        ws_ind = wb.create_sheet('Каменский ГА')
        ws_ind.append(['БТТУ'])
        ws_ind.append(['оқытушысы Г.А. Каменскийдің О Қ У  Ж Ү К Т Е М Е С І'])
        ws_ind.append(['№', '  ', 'Кредит саны', 'Топ', 'Курстық (1-жұмыс, 2-жоба)'])
        ws_ind.append([1, 'Компьютерлік модельдеу', 5, 'ИС-21', 0])

        buf = io.BytesIO()
        wb.save(buf)
        res = parse_and_import_workload(buf.getvalue(), filename='form1_form3.xlsx', replace_existing=True)
        self.assertEqual(res['streams_imported'], 2)
        self.assertEqual(res['total_credits'], 15.0)

        conn = get_db()
        discs = [r['name'] for r in conn.execute('SELECT name FROM disciplines').fetchall()]
        self.assertNotIn('0', discs)
        self.assertIn('Компьютерлік модельдеу', discs)
        self.assertIn('Ақпараттық қауіпсіздік', discs)

        teachers = {r['code']: r for r in conn.execute('SELECT id, code, short_name FROM teachers').fetchall()}
        self.assertIn('КГА', teachers)
        self.assertEqual(teachers['КГА']['short_name'], 'Каменский Г.А.')
        self.assertIn('БСС', teachers)
        self.assertEqual(teachers['БСС']['short_name'], 'Береке С.С.')
        # Ensure no artifact teachers
        for t in teachers.values():
            self.assertNotIn('20__ж', t['short_name'])
            self.assertNotIn('БАКАЛАВРИАТ', t['short_name'])
            self.assertNotIn('Компьютерлік', t['short_name'])

        # Duplicate БСС, БСС on same row should aggregate to 10.0 credits
        bss_cr = conn.execute(
            'SELECT COALESCE(SUM(assigned_credits), 0) FROM assignments WHERE teacher_id = ?',
            (teachers['БСС']['id'],),
        ).fetchone()[0]
        self.assertEqual(bss_cr, 10.0)
        conn.close()

    def test_16_bologna_credit_cap_and_teacher_change_requests(self):
        # Reset to demo workspace with a linked admin for clean Bologna tests
        admin_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700099, 'first_name': 'BolognaHead'})}
        self.client.post(
            '/api/tma/setup-workspace',
            headers=admin_hdr,
            json={'full_name': 'Декан Б.Б.', 'dept_name': 'ВТ', 'clean_slate': True},
        )
        # Create a real teacher with target = 10.0 credits
        rt = self.client.post(
            '/api/tma/teachers',
            headers=admin_hdr,
            json={'full_name': 'Тестов Иван Петрович', 'position': 'Преподаватель', 'rate': 0.25, 'target': 10.0},
        ).get_json()
        self.assertTrue(rt['ok'])
        tid = rt['teacher_id']

        # Create two streams: 8.0 cr and 5.0 cr
        s1 = self.client.post(
            '/api/tma/streams',
            headers=admin_hdr,
            json={'discipline_ru': 'Алгоритмы', 'groups': 'ВТ-11', 'credits': 8.0, 'semester': 1},
        ).get_json()['item_id']
        s2 = self.client.post(
            '/api/tma/streams',
            headers=admin_hdr,
            json={'discipline_ru': 'Базы данных', 'groups': 'ВТ-12', 'credits': 5.0, 'semester': 2},
        ).get_json()['item_id']

        # 1. Assign 8.0 cr -> fits (8/10 = 80%, underload)
        r1 = self.client.post(
            '/api/tma/assign',
            headers=admin_hdr,
            json={'item_id': s1, 'teacher_id': tid, 'cap_mode': 'check'},
        )
        self.assertEqual(r1.status_code, 200)

        # 2. Assign 5.0 cr with cap_mode='check' -> 409 teacher_over_cap (8+5=13 > 10, fit_credits=2.0)
        r2 = self.client.post(
            '/api/tma/assign',
            headers=admin_hdr,
            json={'item_id': s2, 'teacher_id': tid, 'cap_mode': 'check'},
        )
        self.assertEqual(r2.status_code, 409)
        body2 = r2.get_json()
        self.assertEqual(body2['error'], 'teacher_over_cap')
        self.assertTrue(body2['params']['can_fit'])
        self.assertEqual(body2['params']['fit_credits'], 2.0)

        # 3. Assign with cap_mode='fit' -> takes only 2.0 cr (total = 10.0 / 10.0 = 100%, normal), 3.0 cr remains free
        r3 = self.client.post(
            '/api/tma/assign',
            headers=admin_hdr,
            json={'item_id': s2, 'teacher_id': tid, 'cap_mode': 'fit'},
        )
        self.assertEqual(r3.status_code, 200)
        d3 = r3.get_json()
        t_row = next(t for t in d3['teachers'] if t['id'] == tid)
        self.assertEqual(t_row['year'], 10.0)
        self.assertEqual(t_row['status'], 'normal')
        s2_row = next(s for s in d3['streams'] if s['id'] == s2)
        self.assertEqual(s2_row['assigned'], 2.0)
        self.assertEqual(s2_row['remaining'], 3.0)

        # 4. Force overload to 10.5 cr (>100% even though <105%) -> must be 'overload'!
        r_over = self.client.post(
            '/api/tma/allocations',
            headers=admin_hdr,
            json={'item_id': s2, 'allocations': [{'teacher_id': tid, 'credits': 2.5}]},
        )
        self.assertEqual(r_over.status_code, 200)
        t_over = next(t for t in r_over.get_json()['teachers'] if t['id'] == tid)
        self.assertEqual(t_over['year'], 10.5)
        self.assertEqual(t_over['status'], 'overload')

        # 5. Teacher links via invite and submits structured request_change (reduce s1 from 8.0 -> 6.0)
        conn = get_db()
        inv = conn.execute("SELECT invite_code FROM users WHERE teacher_id = ?", (tid,)).fetchone()['invite_code']
        conn.close()
        t_hdr = {'X-Telegram-Init-Data': sign_init_data({'id': 700199, 'first_name': 'Иван'})}
        self.client.post('/api/tma/redeem-invite', headers=t_hdr, json={'code': inv})

        req_res = self.client.post(
            '/api/tma/my/request',
            headers=t_hdr,
            json={
                'kind': 'request_change',
                'item_id': s1,
                'action_kind': 'reduce',
                'requested_credits': 6.0,
                'message': 'Превышение нормы',
            },
        )
        self.assertEqual(req_res.status_code, 200)

        # 6. Admin sees request in inbox and applies in 1 tap
        inbox = self.client.get('/api/tma/inbox', headers=admin_hdr).get_json()['items']
        chg = next(r for r in inbox if r['request_type'] == 'request_change' and r['load_item_id'] == s1)
        self.assertEqual(chg['action_kind'], 'reduce')
        self.assertEqual(chg['requested_credits'], 6.0)

        app_res = self.client.post(f"/api/tma/inbox/{chg['id']}/apply", headers=admin_hdr)
        self.assertEqual(app_res.status_code, 200)
        app_data = app_res.get_json()
        t_after = next(t for t in app_data['teachers'] if t['id'] == tid)
        self.assertEqual(t_after['year'], 8.5)  # 6.0 + 2.5
        s1_after = next(s for s in app_data['streams'] if s['id'] == s1)
        self.assertEqual(s1_after['assigned'], 6.0)
        self.assertEqual(s1_after['remaining'], 2.0)

        # Undo restores previous 8.0 cr share on s1
        u_res = self.client.post('/api/tma/undo', headers=admin_hdr, json={'snapshot': app_data['undo']})
        self.assertEqual(u_res.status_code, 200)
        s1_restored = next(s for s in u_res.get_json()['streams'] if s['id'] == s1)
        self.assertEqual(s1_restored['assigned'], 8.0)


if __name__ == '__main__':
    unittest.main()

