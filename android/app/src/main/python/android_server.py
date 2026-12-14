"""Embedded localhost Flask server launcher for the UniLoad Android APK."""
import logging
import os
import threading

_lock = threading.Lock()
_server = None
_port = None


def start_server(db_path: str) -> int:
    """Initializes the SQLite database and starts the threaded Flask server on 127.0.0.1.
    Safe to call multiple times; subsequent calls return the already-bound port."""
    global _server, _port
    with _lock:
        if _port is not None:
            return _port

        # Ensure parent directory for persistent SQLite DB exists
        db_dir = os.path.dirname(db_path)
        if db_dir:
            os.makedirs(db_dir, exist_ok=True)

        # Configure environment BEFORE importing config / database / app
        os.environ['UNILOAD_DB'] = db_path
        os.environ['UNILOAD_DEV'] = '1'
        os.environ['UNILOAD_APK'] = '1'
        os.environ['TELEGRAM_BOT_TOKEN'] = ''
        os.environ['PUBLIC_BASE_URL'] = ''
        os.environ['WEB_APP_URL'] = ''

        # Quiet down werkzeug per-request logging on Android
        logging.getLogger('werkzeug').setLevel(logging.WARNING)

        from werkzeug.serving import make_server
        import app as uniload_app

        # Bind port 0 so Android assigns a guaranteed-free localhost port
        srv = make_server('127.0.0.1', 0, uniload_app.app, threaded=True)
        port = int(srv.server_port)

        t = threading.Thread(target=srv.serve_forever, name='UniLoadFlask', daemon=True)
        t.start()

        _server = srv
        _port = port
        return _port
