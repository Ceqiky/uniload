import unittest
import tempfile
import sqlite3
import os
import sys

# Add project root to sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import database
from app import app
from database import get_db, init_db
from seed_data import seed_database
from services.load_service import get_dashboard_summary, get_all_teachers_load, get_teacher_profile
from services.allocator_service import get_recommendations, auto_allocate_remaining
from services.report_service import get_form_3_data, generate_form3_csv

class TestWorkloadSystem(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._orig_db = database.DB_PATH
        cls._tmp = tempfile.NamedTemporaryFile(suffix='.db', delete=False)
        cls._tmp.close()
        database.DB_PATH = cls._tmp.name
        seed_database()
        cls.client = app.test_client()
        app.config['TESTING'] = True

    @classmethod
    def tearDownClass(cls):
        database.DB_PATH = cls._orig_db
        try:
            os.unlink(cls._tmp.name)
        except OSError:
            pass

    def test_database_populated(self):
        conn = get_db()
        c = conn.cursor()
        t_count = c.execute("SELECT COUNT(*) FROM teachers").fetchone()[0]
        d_count = c.execute("SELECT COUNT(*) FROM disciplines").fetchone()[0]
        a_count = c.execute("SELECT COUNT(*) FROM assignments").fetchone()[0]
        conn.close()

        self.assertGreaterEqual(t_count, 20)
        self.assertGreaterEqual(d_count, 50)
        self.assertGreaterEqual(a_count, 100)

    def test_dashboard_summary_service(self):
        summary = get_dashboard_summary()
        self.assertIn('total_teachers', summary)
        self.assertGreater(summary['total_curriculum_credits'], 0)
        self.assertGreater(summary['total_assigned_credits'], 0)
        self.assertGreaterEqual(summary['progress'], 0)
        self.assertLessEqual(summary['progress'], 100)

    def test_teacher_load_calculations(self):
        teachers = get_all_teachers_load()
        self.assertGreater(len(teachers), 0)
        
        # Check specific known teacher from provided data (Береке А.С.)
        bereke = next((t for t in teachers if t['code'] == 'БАС'), None)
        self.assertIsNotNone(bereke)
        self.assertEqual(bereke['rate'], 1.0)
        self.assertEqual(bereke['target_credits_year'], 65.0)
        self.assertAlmostEqual(bereke['actual_year'], 65.0, delta=2.0)

    def test_teacher_profile(self):
        teachers = get_all_teachers_load()
        first_t = teachers[0]
        profile = get_teacher_profile(first_t['id'])
        self.assertIsNotNone(profile)
        self.assertIn('teacher', profile)
        self.assertIn('sem1_items', profile)
        self.assertIn('sem2_items', profile)

    def test_smart_assistant_recommendations(self):
        recs = get_recommendations()
        self.assertIn('unallocated_items', recs)
        self.assertIn('item_recommendations', recs)
        self.assertIn('balancing_suggestions', recs)

    def test_reports_data(self):
        form3 = get_form_3_data()
        self.assertIn('rows', form3)
        self.assertGreater(len(form3['rows']), 15)
        self.assertGreater(form3['tot_year'], 500)

        csv_content = generate_form3_csv()
        self.assertIn("Форма №3", csv_content)
        self.assertIn("БТТУ", csv_content)

    def test_web_routes(self):
        # 1. Dashboard
        r = self.client.get('/')
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"Dashboard", r.data)

        # 2. Teachers list
        r = self.client.get('/teachers')
        self.assertEqual(r.status_code, 200)
        self.assertIn("Преподаватели".encode('utf-8'), r.data)

        # 3. Disciplines
        r = self.client.get('/disciplines')
        self.assertEqual(r.status_code, 200)

        # 4. Distribution
        r = self.client.get('/distribution')
        self.assertEqual(r.status_code, 200)

        # 5. Assistant
        r = self.client.get('/assistant')
        self.assertEqual(r.status_code, 200)

        # 6. Analytics
        r = self.client.get('/analytics')
        self.assertEqual(r.status_code, 200)

        # 7. Reports
        r = self.client.get('/reports')
        self.assertEqual(r.status_code, 200)

        # 8. Form 3 print view
        r = self.client.get('/reports/form3')
        self.assertEqual(r.status_code, 200)

        # 9. Form 3 export CSV
        r = self.client.get('/reports/form3/export-csv')
        self.assertEqual(r.status_code, 200)
        self.assertIn('text/csv', r.headers['Content-Type'])

        # 10. Form 2 print view
        conn = get_db()
        t_id = conn.cursor().execute("SELECT id FROM teachers LIMIT 1").fetchone()[0]
        conn.close()
        r = self.client.get(f'/reports/form2/{t_id}')
        self.assertEqual(r.status_code, 200)
        self.assertIn("Форма №2".encode('utf-8'), r.data)

    def test_bilingual_switching(self):
        try:
            # Default RU
            r = self.client.get('/')
            self.assertEqual(r.status_code, 200)
            self.assertIn("Преподаватели".encode('utf-8'), r.data)

            # Switch to KK
            r = self.client.get('/set-lang/kk', follow_redirects=True)
            self.assertEqual(r.status_code, 200)
            self.assertIn("Оқытушылар".encode('utf-8'), r.data)
            self.assertIn("Оқу жүктемесі".encode('utf-8'), r.data)

            # Teachers list in KK
            r = self.client.get('/teachers')
            self.assertEqual(r.status_code, 200)
            self.assertIn("Қызметі".encode('utf-8'), r.data)
            self.assertIn("Оқытушылар құрамы".encode('utf-8'), r.data)

            # Form 3 in KK
            r = self.client.get('/reports/form3')
            self.assertEqual(r.status_code, 200)
            self.assertIn("№3 Формасы".encode('utf-8'), r.data)
            self.assertIn("Оқытушының аты-жөні".encode('utf-8'), r.data)
        finally:
            # Always switch back to RU
            self.client.get('/set-lang/ru', follow_redirects=True)

if __name__ == '__main__':
    unittest.main()
