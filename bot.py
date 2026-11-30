#!/usr/bin/env python3
"""
Telegram Bot для информационной системы UniLoad (Оқу жүктемесі).
Предоставляет доступ к Telegram Mini App (TMA), персональной нагрузке и уведомлениям.
"""

import os
import sys
import telebot

# Add root directory to path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

import config
from services.bot_webhook import BOT_COMMANDS, handle_telegram_update

BOT_TOKEN = config.BOT_TOKEN or os.getenv("TELEGRAM_BOT_TOKEN", "YOUR_TELEGRAM_BOT_TOKEN_HERE")
WEB_APP_URL = config.WEB_APP_URL or os.getenv("WEB_APP_URL", "http://127.0.0.1:5001/mobile")

bot = telebot.TeleBot(BOT_TOKEN, parse_mode='HTML') if BOT_TOKEN and BOT_TOKEN != "YOUR_TELEGRAM_BOT_TOKEN_HERE" else None

if bot:
    @bot.message_handler(func=lambda m: True)
    def handle_any(message):
        update = {
            'message': {
                'chat': {'id': message.chat.id},
                'from': {
                    'id': message.from_user.id,
                    'first_name': message.from_user.first_name,
                    'username': message.from_user.username,
                },
                'text': message.text or '',
            }
        }
        handle_telegram_update(update, base_url=WEB_APP_URL.rsplit('/mobile', 1)[0])

def run_bot():
    if not bot:
        print("Telegram bot token not set. Set TELEGRAM_BOT_TOKEN to launch.")
        return
    print(f"Starting UniLoad Telegram Bot (polling)... WebApp URL: {WEB_APP_URL}")
    bot.delete_webhook(drop_pending_updates=False)
    bot.infinity_polling()

if __name__ == '__main__':
    run_bot()
