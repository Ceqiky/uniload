#!/usr/bin/env python3
"""
Telegram Bot для информационной системы UniLoad (Оқу жүктемесі).
Предоставляет доступ к Telegram Mini App (TMA), персональной нагрузке и уведомлениям.
"""

import os
import sys
import telebot
from telebot import types

# Add root directory to path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from database import get_db
from services.user_service import get_user_by_telegram_id, ensure_default_users

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "YOUR_TELEGRAM_BOT_TOKEN_HERE")
WEB_APP_URL = os.getenv("WEB_APP_URL", "http://127.0.0.1:5001/mobile")

bot = telebot.TeleBot(BOT_TOKEN, parse_mode='HTML') if BOT_TOKEN != "YOUR_TELEGRAM_BOT_TOKEN_HERE" else None

def get_main_keyboard(web_app_url):
    markup = types.ReplyKeyboardMarkup(resize_keyboard=True)
    web_app = types.WebAppInfo(url=web_app_url)
    btn_app = types.KeyboardButton("📱 Открыть UniLoad (Mini App)", web_app=web_app)
    btn_load = types.KeyboardButton("📊 Моя нагрузка")
    btn_help = types.KeyboardButton("ℹ️ Помощь / Справка")
    markup.row(btn_app)
    markup.row(btn_load, btn_help)
    return markup

if bot:
    @bot.message_handler(commands=['start', 'help'])
    def send_welcome(message):
        ensure_default_users()
        user = get_user_by_telegram_id(message.from_user.id)
        
        user_name = message.from_user.first_name or "Коллега"
        role_label = "Преподаватель"
        if user:
            if user['role'] == 'admin':
                role_label = "👑 Заведующий ВШ (Администратор)"
            elif user['role'] == 'viewer':
                role_label = "👁️ Методист УМО"
            else:
                role_label = f"👨‍🏫 {user['full_name']}"

        text = (
            f"👋 <b>Здравствуйте, {user_name}!</b>\n\n"
            f"Добро пожаловать в систему распределения учебной нагрузки <b>UniLoad</b> "
            f"Высшей школы «Вычислительная техника» (2022-2023 уч. год).\n\n"
            f"Ваш статус: <b>{role_label}</b>\n\n"
            f"Нажмите кнопку ниже, чтобы открыть мобильное приложение прямо в Telegram."
        )
        bot.send_message(message.chat.id, text, reply_markup=get_main_keyboard(WEB_APP_URL))

    @bot.message_handler(func=lambda m: m.text == "📊 Моя нагрузка")
    def show_my_load(message):
        user = get_user_by_telegram_id(message.from_user.id)
        if not user or not user.get('teacher_id'):
            bot.send_message(
                message.chat.id,
                "⚠️ Ваш Telegram ID не привязан к карточке преподавателя.\n"
                "Откройте приложение по кнопке ниже и выберите ваш профиль.",
                reply_markup=get_main_keyboard(WEB_APP_URL)
            )
            return

        conn = get_db()
        c = conn.cursor()
        t = c.execute("SELECT * FROM teachers WHERE id = ?", (user['teacher_id'],)).fetchone()
        assignments = c.execute("""
            SELECT d.name_ru, li.groups, li.credits, li.academic_hours, d.semester
            FROM assignments a
            JOIN load_items li ON a.load_item_id = li.id
            JOIN disciplines d ON li.discipline_id = d.id
            WHERE a.teacher_id = ?
            ORDER BY d.semester, d.name_ru
        """, (user['teacher_id'],)).fetchall()
        conn.close()

        total_credits = sum(a['credits'] for a in assignments)
        norm = t['target_credits_year'] if t else 65.0

        text = (
            f"📋 <b>Персональная нагрузка: {t['short_name'] if t else user['full_name']}</b>\n"
            f"Ставка: <b>{t['rate'] if t else 1.0}</b> | Норма: <b>{norm} кред</b>\n"
            f"Назначено: <b>{total_credits:.1f} кред</b> ({total_credits*30:.0f} часов)\n\n"
            f"<b>Назначенные дисциплины:</b>\n"
        )
        for idx, a in enumerate(assignments, 1):
            text += f"{idx}. {a['name_ru']} ({a['semester']} сем) — {a['groups']} [{a['credits']} кред]\n"

        bot.send_message(message.chat.id, text, reply_markup=get_main_keyboard(WEB_APP_URL))

def run_bot():
    if not bot:
        print("Telegram bot token not set. Set TELEGRAM_BOT_TOKEN to launch.")
        return
    print(f"Starting UniLoad Telegram Bot... WebApp URL: {WEB_APP_URL}")
    bot.infinity_polling()

if __name__ == '__main__':
    run_bot()
