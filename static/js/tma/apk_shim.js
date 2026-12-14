/* UniLoad Standalone Android APK Shim — Native WebApp Bridge */
(() => {
    'use strict';

    const bridge = () => window.UniLoadAndroid || null;
    const listeners = {};

    function emit(ev) {
        (listeners[ev] || []).forEach((fn) => {
            try { fn(); } catch (_) {}
        });
    }

    function readDark() {
        const b = bridge();
        if (b && typeof b.isDarkTheme === 'function') {
            try { return !!b.isDarkTheme(); } catch (_) {}
        }
        return !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    }

    function readSafeTop() {
        const b = bridge();
        if (b && typeof b.getSafeAreaTop === 'function') {
            try { return Number(b.getSafeAreaTop()) || 0; } catch (_) {}
        }
        return 0;
    }

    function readSafeBottom() {
        const b = bridge();
        if (b && typeof b.getSafeAreaBottom === 'function') {
            try { return Number(b.getSafeAreaBottom()) || 0; } catch (_) {}
        }
        return 0;
    }

    const webApp = {
        initData: '',
        initDataUnsafe: {},
        platform: 'android',
        version: '8.0',
        isExpanded: true,
        isFullscreen: false,
        get colorScheme() {
            return readDark() ? 'dark' : 'light';
        },
        themeParams: {},
        get safeAreaInset() {
            return { top: readSafeTop(), bottom: readSafeBottom(), left: 0, right: 0 };
        },
        contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 },
        ready() {},
        expand() {},
        disableVerticalSwipes() {},
        setHeaderColor() {},
        setBackgroundColor() {},
        setBottomBarColor() {},
        onEvent(name, cb) {
            if (!listeners[name]) listeners[name] = [];
            listeners[name].push(cb);
        },
        offEvent(name, cb) {
            if (!listeners[name]) return;
            listeners[name] = listeners[name].filter((fn) => fn !== cb);
        },
        HapticFeedback: {
            impactOccurred(style) {
                try { bridge()?.haptic?.(String(style || 'light')); } catch (_) {}
            },
            selectionChanged() {
                try { bridge()?.haptic?.('selection'); } catch (_) {}
            },
            notificationOccurred(type) {
                try { bridge()?.haptic?.(String(type || 'success')); } catch (_) {}
            },
        },
        openLink(url) {
            try { bridge()?.openExternalUrl?.(String(url)); } catch (_) {}
        },
        openTelegramLink(url) {
            try { bridge()?.openExternalUrl?.(String(url)); } catch (_) {}
        },
        downloadFile(opts) {
            if (!opts?.url) return;
            try { bridge()?.downloadFile?.(String(opts.url), String(opts.file_name || 'export')); } catch (_) {}
        },
    };

    window.Telegram = { WebApp: webApp };
    window.__onAndroidThemeChanged = () => emit('themeChanged');
    window.__onAndroidSafeAreaChanged = () => emit('safeAreaChanged');
})();
