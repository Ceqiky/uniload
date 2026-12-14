"""Runtime configuration. Everything is read from environment variables so the same
code runs locally, in tests and on a server without edits."""
import hashlib
import os

# Bot token from @BotFather. When set, Telegram initData is verified cryptographically
# and nobody can impersonate another user. When empty, the app runs in DEV mode.
BOT_TOKEN = os.getenv('TELEGRAM_BOT_TOKEN', '').strip()

# Used to build personal invite links: https://t.me/<BOT_USERNAME>/<APP_SHORT_NAME>?startapp=inv_xxx
BOT_USERNAME = os.getenv('BOT_USERNAME', 'uniload_coursovaya_bot')
APP_SHORT_NAME = os.getenv('APP_SHORT_NAME', 'app')

# Public HTTPS base URL (Render sets RENDER_EXTERNAL_URL automatically)
PUBLIC_BASE_URL = (os.getenv('PUBLIC_BASE_URL') or os.getenv('RENDER_EXTERNAL_URL') or '').strip().rstrip('/')
WEB_APP_URL = (os.getenv('WEB_APP_URL') or (f'{PUBLIC_BASE_URL}/mobile' if PUBLIC_BASE_URL else '')).strip()


def webhook_secret():
    """Stable unguessable URL suffix derived from BOT_TOKEN at call time."""
    return hashlib.sha256(f'uniload-wh:{BOT_TOKEN}'.encode()).hexdigest()[:24] if BOT_TOKEN else ''

# DEV mode: allows opening /mobile in a normal browser and picking a user (for demos
# and the coursework defence). Defaults to ON only when no bot token is configured.
DEV_MODE = os.getenv('UNILOAD_DEV', '1' if not BOT_TOKEN else '0') == '1'

# APK mode: embedded offline Android build. Uses local assets, auto-signs in as admin
# on first launch (with role switching still available), and bridges native Android APIs.
APK_MODE = os.getenv('UNILOAD_APK', '0') == '1'

# initData older than this is rejected (replay protection), seconds.
INIT_DATA_MAX_AGE = int(os.getenv('INIT_DATA_MAX_AGE', str(24 * 3600)))

SECRET_KEY = os.getenv('SECRET_KEY', 'bttu-load-distribution-secret-key-2023')
