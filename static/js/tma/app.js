/* UniLoad TMA — Application Core, State, API & Event Wiring */
(() => {
    'use strict';

    const TMA = (window.TMA = window.TMA || {});
    const DICT = TMA.DICT || { ru: {}, kk: {} };

    const tg = window.Telegram?.WebApp;
    const INIT_DATA = tg?.initData || '';
    const START_PARAM = tg?.initDataUnsafe?.start_param
        || new URLSearchParams(location.search).get('tgWebAppStartParam')
        || '';

    const ICONS = {
        trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
        pencil: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><path d="M15 5l4 4"/>',
        chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
        chevronRight: '<polyline points="9 18 15 12 9 6"/>',
        x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
        check: '<polyline points="20 6 9 17 4 12"/>',
        plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
        filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
        fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
        table: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="9" y1="10" x2="9" y2="20"/>',
        upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
        copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        send: '<path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z"/>',
    };
    function icon(name, size = 18, cls = '', stroke = 2) {
        const body = ICONS[name];
        if (!body) return '';
        const c = cls ? ` class="${cls}"` : '';
        return `<svg${c} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
    }

    function syncTheme() {
        const root = document.documentElement;
        const dark = tg?.colorScheme ? tg.colorScheme === 'dark'
            : window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        root.dataset.theme = dark ? 'dark' : 'light';
        const tp = tg?.themeParams || {};
        const map = {
            bg_color: '--tg-theme-bg-color',
            secondary_bg_color: '--tg-theme-secondary-bg-color',
            section_bg_color: '--tg-theme-section-bg-color',
            text_color: '--tg-theme-text-color',
            hint_color: '--tg-theme-hint-color',
            button_color: '--tg-theme-button-color',
            button_text_color: '--tg-theme-button-text-color',
            section_separator_color: '--tg-theme-section-separator-color',
            destructive_text_color: '--tg-theme-destructive-text-color',
        };
        Object.keys(map).forEach((k) => {
            if (tp[k]) root.style.setProperty(map[k], tp[k]);
        });
        try {
            tg?.setHeaderColor?.('secondary_bg_color');
            tg?.setBackgroundColor?.('secondary_bg_color');
            tg?.setBottomBarColor?.('secondary_bg_color');
            window.UniLoadAndroid?.setDarkTheme?.(dark);
        } catch (_) {}
    }
    function syncSafeArea() {
        const root = document.documentElement;
        const sa = tg?.safeAreaInset || {};
        const csa = tg?.contentSafeAreaInset || {};
        const topSa = Number(sa.top) || 0;
        const topCsa = Number(csa.top) || 0;
        const botSa = Number(sa.bottom) || 0;
        let totalTop = topSa + topCsa;
        if (tg?.isFullscreen && totalTop < 88) {
            totalTop = Math.max(totalTop, 88);
        }
        if (totalTop > 0) {
            root.style.setProperty('--safe-top', `${totalTop}px`);
        }
        if (botSa > 0) {
            root.style.setProperty('--safe-bottom', `${Math.max(14, botSa)}px`);
        }
        root.classList.toggle('tg-fullscreen', Boolean(tg?.isFullscreen || totalTop >= 54));
    }

    if (tg) {
        tg.ready();
        tg.expand();
        tg.disableVerticalSwipes?.();
        tg.onEvent?.('themeChanged', syncTheme);
        tg.onEvent?.('safeAreaChanged', syncSafeArea);
        tg.onEvent?.('contentSafeAreaChanged', syncSafeArea);
        tg.onEvent?.('fullscreenChanged', syncSafeArea);
        tg.onEvent?.('viewportChanged', syncSafeArea);
    }
    syncTheme();
    syncSafeArea();

    const haptic = {
        tap: (s = 'light') => { try { tg?.HapticFeedback?.impactOccurred(s); } catch (_) {} },
        select: () => { try { tg?.HapticFeedback?.selectionChanged(); } catch (_) {} },
        ok: () => { try { tg?.HapticFeedback?.notificationOccurred('success'); } catch (_) {} },
        err: () => { try { tg?.HapticFeedback?.notificationOccurred('error'); } catch (_) {} },
    };


    const state = {
        lang: document.documentElement.lang === 'kk' ? 'kk' : 'ru',
        authStatus: 'loading',
        user: null,
        department: { norm_credits: 65, academic_year: '2022–2023', name_ru: '', name_kk: '' },
        perms: new Set(),
        dlToken: '',
        devCanSwitch: false,
        devUsers: [],
        unlinkedInfo: null,
        onbTab: 'teacher',
        onbMode: 'clean',
        streams: [],
        teachers: [],
        suggestions: [],
        inboxPending: 0,
        inboxItems: null,
        usersList: null,
        home: null,
        tab: 'streams',
        hubTab: 'reports',
        streamFilter: 'all',
        streamStatus: 'all',
        streamSem: '',
        streamSplit: false,
        expandedDiscs: new Set(),
        balTab: 'recs',
        a4Zoom: 1,
        teacherFilter: 'all',
        search: '',
        bulkMode: false,
        bulkScope: null,
        bulkIds: new Set(),
        sheetOpen: false,
        sheetCtx: null,
        sheetStack: [],
        savedAppScroll: null,
        a4Open: false,
        a4PdfUrl: '',
        a4PdfName: '',
        a4RefWidth: 820,
        lastUndo: null,
        toastTimer: null,
    };

    const tr = (k) => DICT[state.lang]?.[k] || DICT.ru[k] || k;
    const roleName = (r, full = false) => {
        if (r === 'admin') return tr(full ? 'role_admin_full' : 'role_admin');
        if (r === 'viewer') return tr(full ? 'role_viewer_full' : 'role_viewer');
        return tr(full ? 'role_teacher_full' : 'role_teacher');
    };
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
    const fmt = (n) => {
        const v = Math.round(Number(n || 0) * 10) / 10;
        return Number.isInteger(v) ? String(v) : v.toFixed(1);
    };

    async function api(path, opts = {}) {
        const headers = { ...(opts.headers || {}) };
        if (INIT_DATA) headers['X-Telegram-Init-Data'] = INIT_DATA;
        if (START_PARAM) headers['X-Telegram-Start-Param'] = START_PARAM;
        if (opts.body && typeof opts.body !== 'string') {
            headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(opts.body);
        }
        const res = await fetch(path, { ...opts, headers });
        const data = await res.json().catch(() => ({ ok: false, error: 'network' }));
        if (!res.ok || data.ok === false) {
            const err = new Error(data.error || 'error');
            err.code = data.error;
            err.params = data.params || {};
            err.status = res.status;
            throw err;
        }
        return data;
    }

    function applyBootstrap(data) {
        state.lang = data.lang || state.lang;
        document.documentElement.lang = state.lang;
        state.authStatus = data.auth_status;
        if (data.auth_status === 'ok') {
            state.user = data.user;
            state.department = data.department || state.department;
            state.perms = new Set(data.permissions || []);
            state.dlToken = data.dl_token || '';
            state.devCanSwitch = !!data.dev_can_switch;
            state.streams = data.streams || [];
            state.teachers = data.teachers || [];
            state.suggestions = data.suggestions || [];
            state.inboxPending = data.inbox_pending || 0;
            state.home = data.home || null;
            if (state.user.role === 'viewer' && (state.tab === 'balance' || state.tab === 'hub')) {
                state.tab = 'reports';
            }
        } else if (data.auth_status === 'unlinked') {
            state.unlinkedInfo = data.info;
        } else {
            state.devUsers = data.dev_users || [];
        }
        renderAll();
    }


    const _autoAnimCtrls = new WeakMap();
    function attachAutoAnimate(root) {
        if (!root || typeof window.autoAnimate !== 'function') return;
        const targets = root.matches && root.matches('[data-auto-animate]')
            ? [root]
            : root.querySelectorAll('[data-auto-animate]');
        targets.forEach((el) => {
            if (_autoAnimCtrls.has(el)) return;
            try {
                const ctrl = window.autoAnimate(el, { duration: 220, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
                _autoAnimCtrls.set(el, ctrl || null);
            } catch (_) {
                _autoAnimCtrls.set(el, null);
            }
        });
    }
    window.addEventListener('tma:autoanimate-ready', () => {
        attachAutoAnimate(document);
    });

    function positionSegThumb(seg, instant = false) {
        if (!seg) return;
        const active = seg.querySelector('button.active');
        if (!active) return;
        let thumb = seg.querySelector(':scope > .seg-thumb');
        let created = false;
        if (!thumb) {
            thumb = document.createElement('span');
            thumb.className = 'seg-thumb';
            thumb.setAttribute('aria-hidden', 'true');
            seg.insertBefore(thumb, seg.firstChild);
            seg.classList.add('has-thumb');
            created = true;
        }
        const apply = (noAnim) => {
            const w = active.offsetWidth;
            const x = active.offsetLeft;
            if (!w) return false;
            if (noAnim) thumb.style.transition = 'none';
            thumb.style.width = `${w}px`;
            thumb.style.transform = `translate3d(${x}px, 0, 0)`;
            if (noAnim) {
                void thumb.offsetHeight;
                thumb.style.transition = '';
            }
            return true;
        };
        const noAnim = instant || created;
        if (!apply(noAnim)) {
            requestAnimationFrame(() => apply(noAnim));
        }
    }

    function syncSegThumbs(root = document, instant = false) {
        if (!root) return;
        root.querySelectorAll('.segmented').forEach((seg) => positionSegThumb(seg, instant));
    }

    window.addEventListener('resize', () => {
        requestAnimationFrame(() => syncSegThumbs(document, true));
    });

    function patchAnimatedList(curList, nextList, keyAttr) {
        if (!curList || !nextList) return false;
        attachAutoAnimate(curList);
        const curMap = new Map();
        Array.from(curList.children).forEach((child) => {
            const k = child.getAttribute(keyAttr);
            if (k) curMap.set(k, child);
        });
        const nextChildren = Array.from(nextList.children);
        const nextKeys = new Set(nextChildren.map((c) => c.getAttribute(keyAttr)).filter(Boolean));
        if (nextKeys.size !== nextChildren.length) return false;

        let hadSwipeCollapsed = false;
        curMap.forEach((node, k) => {
            if (!nextKeys.has(k) && node.dataset.swipeRemoving === '1') {
                hadSwipeCollapsed = true;
            }
        });
        const ctrl = hadSwipeCollapsed ? _autoAnimCtrls.get(curList) : null;
        if (ctrl?.disable) ctrl.disable();

        // Remove cards no longer present
        curMap.forEach((node, k) => {
            if (!nextKeys.has(k)) node.remove();
        });

        // Insert/reorder/update remaining cards in-place
        nextChildren.forEach((incoming, idx) => {
            const k = incoming.getAttribute(keyAttr);
            const existing = curMap.get(k);
            const refNode = curList.children[idx] || null;
            if (existing) {
                if (existing.dataset.swipeRemoving === '1') return;
                if (existing.className !== incoming.className) existing.className = incoming.className;
                if (existing.innerHTML !== incoming.innerHTML) existing.innerHTML = incoming.innerHTML;
                if (existing !== refNode) curList.insertBefore(existing, refNode);
            } else {
                curList.insertBefore(incoming, refNode);
            }
        });

        if (ctrl?.enable) {
            requestAnimationFrame(() => ctrl.enable());
        }
        return true;
    }

    function syncBulkSelectionDom(scope, changedIds = null) {
        const root = scope === 'teacher-streams'
            ? document.getElementById('sheetBody')
            : document.getElementById('mainScreen');
        if (!root) return false;
        const idAttr = scope === 'teachers' ? 'data-tid' : 'data-sid';

        const checkSvg = icon('check', 13, '', 2.6);
        const updateCard = (card) => {
            const cid = Number(card.getAttribute(idAttr));
            const sel = state.bulkIds.has(cid);
            card.classList.toggle('selected', sel);
            const chk = card.querySelector('.bulk-check');
            if (chk) chk.innerHTML = sel ? checkSvg : '';
        };

        if (changedIds && changedIds.length) {
            changedIds.forEach((cid) => {
                const card = root.querySelector(`.swipe-card[${idAttr}="${cid}"]`);
                if (card) updateCard(card);
            });
        } else {
            root.querySelectorAll(`.swipe-card[${idAttr}]`).forEach(updateCard);
        }

        const selBtn = root.querySelector('.bulk-bar-top .select-all-btn');
        if (selBtn) {
            const cards = root.querySelectorAll(`.swipe-card[${idAttr}]`);
            let allSel = cards.length > 0;
            cards.forEach((c) => {
                if (!state.bulkIds.has(Number(c.getAttribute(idAttr)))) allSel = false;
            });
            selBtn.classList.toggle('active', allSel);
            selBtn.setAttribute('aria-label', allSel ? tr('bulk_deselect_vis') : tr('bulk_select_vis'));
            const box = selBtn.querySelector('.select-all-box');
            if (box) box.innerHTML = allSel ? checkSvg : '';
            const cntEl = selBtn.querySelector('.c-accent');
            if (cntEl) cntEl.textContent = String(state.bulkIds.size);
        }

        const bar = document.getElementById('bulkActionBar');
        if (bar && bar.classList.contains('visible') && bar.dataset.scope === scope) {
            const barCnt = bar.querySelector('.bulk-bar-label .c-accent');
            if (barCnt) barCnt.textContent = String(state.bulkIds.size);
        } else {
            renderBulkBar();
        }
        return true;
    }

    function enterBulkMode(scope, id) {
        if (!state.perms.has('assign') || !scope || !id) return;
        const numId = Number(id);
        if (!numId) return;
        const alreadyInScope = state.bulkMode && state.bulkScope === scope;
        if (!alreadyInScope) {
            state.bulkMode = true;
            state.bulkScope = scope;
            state.bulkIds.clear();
            state.bulkIds.add(numId);
        } else if (state.bulkIds.has(numId)) {
            state.bulkIds.delete(numId);
            if (!state.bulkIds.size) {
                state.bulkMode = false;
                state.bulkScope = null;
            }
        } else {
            state.bulkIds.add(numId);
        }
        if (alreadyInScope && state.bulkMode) {
            syncBulkSelectionDom(scope, [numId]);
            return;
        }
        syncBottomDock();
        if (scope === 'teacher-streams') {
            renderSheet();
            renderBulkBar();
        } else {
            renderAll();
        }
    }

    function exitBulkMode(rerender = true) {
        if (!state.bulkMode && !state.bulkScope && !state.bulkIds.size) return;
        const prevScope = state.bulkScope;
        state.bulkMode = false;
        state.bulkScope = null;
        state.bulkIds.clear();
        syncBottomDock();
        if (!rerender) {
            renderBulkBar();
            return;
        }
        if (prevScope === 'teacher-streams' && state.sheetOpen) {
            renderSheet();
            renderBulkBar();
        } else {
            renderAll();
        }
    }


    function showToast(msg, undoSnap = null) {
        state.lastUndo = undoSnap;
        const el = document.getElementById('toastPill');
        el.innerHTML = `<span>${esc(msg)}</span>${undoSnap ? `<button class="toast-undo" data-action="undo">${esc(tr('undo'))}</button>` : ''}`;
        el.classList.add('show');
        clearTimeout(state.toastTimer);
        state.toastTimer = setTimeout(() => el.classList.remove('show'), undoSnap ? 6000 : 2500);
    }

    async function loadInbox() {
        const d = await api('/api/tma/inbox');
        state.inboxItems = d.items || [];
        renderMain();
    }

    async function loadUsers() {
        const d = await api('/api/tma/users');
        state.usersList = d.users || [];
        renderMain();
    }

    function downloadExternal(url, filename) {
        const abs = new URL(url, location.origin).href;
        if (window.UniLoadAndroid?.downloadFile) {
            try { window.UniLoadAndroid.downloadFile(abs, filename || 'export'); return; } catch (_) {}
        }
        if (tg?.downloadFile && INIT_DATA) {
            try { tg.downloadFile({ url: abs, file_name: filename }); return; } catch (_) {}
        }
        if (tg?.openLink && INIT_DATA) tg.openLink(abs);
        else {
            const a = document.createElement('a');
            a.href = abs;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
    }


    const T = {
        tg,
        INIT_DATA,
        START_PARAM,
        haptic,
        DICT,
        state,
        tr,
        roleName,
        esc,
        fmt,
        ICONS,
        icon,
        api,
        applyBootstrap,
        enterBulkMode,
        exitBulkMode,
        attachAutoAnimate,
        patchAnimatedList,
        positionSegThumb,
        syncSegThumbs,
        showToast,
        loadInbox,
        loadUsers,
        downloadExternal,
    };

    TMA.initViews(T);
    TMA.initSheets(T);
    TMA.initGestures(T);

    const {
        renderAll,
        renderHeader,
        syncBottomDock,
        renderMain,
        renderTabBar,
        renderBulkBar,
        filteredStreams,
        filteredTeachers,
        backdropEl,
        sheetEl,
        sheetBody,
        showIosConfirm,
        showOverCapDialog,
        updateSplitDom,
        renderDiscPickerBody,
        resetSwipeCard,
        openSheet,
        closeSheet,
        refreshActiveSheet,
        openA4Preview,
        closeA4Preview,
        renderSheetCandidatesHtml,
        renderSheet,
    } = T;

    document.addEventListener('click', async (e) => {
        const langBtn = e.target.closest('[data-lang]');
        if (langBtn) {
            const targetLang = langBtn.dataset.lang;
            if (targetLang === state.lang) return;
            haptic.select();
            document.querySelectorAll('.seg-lang').forEach((seg) => {
                seg.setAttribute('data-active', targetLang);
                seg.querySelectorAll('button').forEach((b) => {
                    b.classList.toggle('active', b.dataset.lang === targetLang);
                });
            });
            state.lang = targetLang;
            try { localStorage.setItem('uniload_lang', targetLang); } catch (_) {}
            setTimeout(async () => {
                try {
                    const d = await api('/api/tma/lang', { method: 'POST', body: { lang: targetLang } });
                    state.inboxItems = null;
                    applyBootstrap(d);
                } catch (_) {
                    renderAll();
                }
            }, 180);
            return;
        }

        if (e.target === backdropEl) { closeSheet({ all: true }); return; }

        if (e.target.closest('#identityPill') && state.devCanSwitch) {
            haptic.tap();
            const d = await api('/api/tma/dev-login', { method: 'POST', body: { user_id: 0 } });
            applyBootstrap(d);
            return;
        }

        const actEl = e.target.closest('[data-action]');
        if (!actEl) return;
        const act = actEl.dataset.action;

        try {
            if (act === 'switch-tab') {
                haptic.select();
                exitBulkMode(false);
                state.tab = actEl.dataset.tab;
                state.search = '';
                renderAll();
                document.getElementById('appScroll')?.scrollTo({ top: 0 });
            } else if (act === 'stream-status') {
                haptic.select();
                state.streamStatus = actEl.dataset.val;
                renderAll();
            } else if (act === 'open-filter-sheet') {
                haptic.tap();
                openSheet({ type: 'stream-filters' });
            } else if (act === 'set-stream-sem') {
                haptic.select();
                state.streamSem = actEl.dataset.val;
                renderAll();
                renderSheet();
            } else if (act === 'set-stream-split') {
                haptic.select();
                state.streamSplit = actEl.dataset.val === '1';
                renderAll();
                renderSheet();
            } else if (act === 'clear-stream-filters') {
                haptic.select();
                state.streamSem = '';
                state.streamSplit = false;
                renderAll();
                if (state.sheetOpen && state.sheetCtx?.type === 'stream-filters') renderSheet();
            } else if (act === 'close-sheet') {
                haptic.tap();
                closeSheet();
            } else if (act === 'stream-filter') {
                haptic.select();
                state.streamStatus = actEl.dataset.val;
                renderAll();
            } else if (act === 'teacher-filter') {
                haptic.select();
                state.teacherFilter = actEl.dataset.val;
                renderAll();
            } else if (act === 'toggle-bulk' || act === 'cancel-bulk') {
                haptic.tap();
                exitBulkMode();
            } else if (act === 'bulk-select-visible') {
                haptic.select();
                let visIds = [];
                if (state.bulkScope === 'teachers') {
                    visIds = filteredTeachers().map((t) => t.id);
                } else if (state.bulkScope === 'teacher-streams' && state.sheetCtx?.type === 'teacher') {
                    visIds = (state.sheetCtx.streams || []).map((s) => s.id);
                } else {
                    visIds = filteredStreams().map((s) => s.id);
                }
                const allSel = visIds.length > 0 && visIds.every((id) => state.bulkIds.has(id));
                visIds.forEach((id) => { if (allSel) state.bulkIds.delete(id); else state.bulkIds.add(id); });
                if (!state.bulkIds.size) {
                    exitBulkMode();
                } else {
                    syncBulkSelectionDom(state.bulkScope);
                }
            } else if (act === 'swipe-del-stream') {
                haptic.tap('medium');
                const d = await api(`/api/tma/streams/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'bulk-delete-streams') {
                const ids = [...state.bulkIds];
                if (!ids.length) return;
                const ok = await showIosConfirm(
                    state.lang === 'kk'
                        ? `Таңдалған ${ids.length} ағынды өшіруге сенімдісіз бе?`
                        : `Вы уверены, что хотите удалить выбранные потоки (${ids.length})?`,
                    `${tr('delete_btn')} (${ids.length})`
                );
                if (!ok) return;
                haptic.tap('medium');
                const d = await api('/api/tma/streams/bulk-delete', { method: 'POST', body: { item_ids: ids } });
                haptic.ok();
                exitBulkMode(false);
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'bulk-delete-teachers') {
                const ids = [...state.bulkIds];
                if (!ids.length) return;
                const ok = await showIosConfirm(
                    state.lang === 'kk'
                        ? `Таңдалған ${ids.length} оқытушыны өшіруге сенімдісіз бе?`
                        : `Вы уверены, что хотите удалить выбранных преподавателей (${ids.length})?`,
                    `${tr('delete_btn')} (${ids.length})`
                );
                if (!ok) return;
                haptic.tap('medium');
                const d = await api('/api/tma/teachers/bulk-delete', { method: 'POST', body: { teacher_ids: ids } });
                haptic.ok();
                state.usersList = null;
                exitBulkMode(false);
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'bulk-unassign-streams') {
                const ids = [...state.bulkIds];
                const tid = state.sheetCtx?.type === 'teacher' ? state.sheetCtx.teacher?.id : null;
                if (!ids.length || !tid) return;
                const ok = await showIosConfirm(
                    state.lang === 'kk'
                        ? `Оқытушыдан ${ids.length} пәнді шешуге сенімдісіз бе?`
                        : `Вы уверены, что хотите снять выбранные предметы (${ids.length})?`,
                    `${tr('unassign_btn')} (${ids.length})`
                );
                if (!ok) return;
                haptic.tap('medium');
                const d = await api(`/api/tma/teachers/${tid}/unassign`, { method: 'POST', body: { item_ids: ids } });
                haptic.ok();
                exitBulkMode(false);
                applyBootstrap(d);
                await refreshActiveSheet();
                showToast(tr('unassigned_ok'), d.undo);
            } else if (act === 'open-stream') {
                if (state.lastLongPressAt && Date.now() - state.lastLongPressAt < 450) return;
                if (state.lastSwipeAt && Date.now() - state.lastSwipeAt < 350) return;
                if (actEl.classList.contains('swiped')) {
                    actEl.classList.remove('swiped');
                    actEl.closest('.swipe-card')?.classList.remove('swiped');
                    actEl.style.transform = '';
                    return;
                }
                const id = Number(actEl.dataset.id);
                if (state.bulkMode && state.bulkScope === 'streams') {
                    haptic.select();
                    enterBulkMode('streams', id);
                    return;
                }
                if (!state.perms.has('assign')) return;
                haptic.tap();
                const sLocal = state.streams.find((x) => x.id === id);
                if (sLocal) {
                    openSheet({
                        type: 'stream',
                        mode: 'quick',
                        stream: sLocal,
                        top: [],
                        all: [],
                        loadingCandidates: true,
                        replaceTid: null,
                        rows: sLocal.allocations.map((a) => ({ ...a })),
                        q: '',
                    });
                } else {
                    openSheet({ type: 'loading', kind: 'stream' });
                }
                try {
                    const d = await api(`/api/tma/stream/${id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'stream' && state.sheetCtx.stream?.id === id) {
                        state.sheetCtx.stream = d.stream;
                        state.sheetCtx.top = d.top;
                        state.sheetCtx.all = d.all;
                        state.sheetCtx.loadingCandidates = false;
                        if (!state.sheetCtx.rows.length) state.sheetCtx.rows = d.stream.allocations.map((a) => ({ ...a }));
                        renderSheet();
                    } else if (state.sheetOpen && state.sheetCtx?.type === 'loading') {
                        openSheet({
                            type: 'stream',
                            mode: 'quick',
                            stream: d.stream,
                            top: d.top,
                            all: d.all,
                            replaceTid: null,
                            rows: d.stream.allocations.map((a) => ({ ...a })),
                            q: '',
                        }, { replace: true });
                    }
                } catch (err) {
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') closeSheet();
                    throw err;
                }
            } else if (act === 'open-stream-form') {
                haptic.tap();
                openSheet({
                    type: 'stream-form',
                    form: { id: null, discipline_ru: '', discipline_kk: '', groups: '', students: 25, credits: 5, semester: 1, with_lecture: true, level: 0, customDisc: false },
                });
            } else if (act === 'open-stream-form-for-disc') {
                haptic.tap();
                const sample = state.streams.find((x) => x.id === Number(actEl.dataset.sid));
                openSheet({
                    type: 'stream-form',
                    form: {
                        id: null,
                        discipline_ru: sample ? (sample.discipline_ru || sample.discipline) : '',
                        discipline_kk: sample ? (sample.discipline_kk || sample.discipline) : '',
                        groups: '',
                        students: 25,
                        credits: sample ? sample.credits : 5,
                        semester: sample ? sample.semester : 1,
                        with_lecture: sample ? Boolean(sample.with_lecture) : true,
                        level: sample ? Number(sample.level || 0) : 0,
                        customDisc: false,
                    },
                });
            } else if (act === 'open-disc-picker') {
                haptic.tap();
                const f = state.sheetCtx?.form;
                if (f) {
                    f.discipline_ru = document.getElementById('sfDiscRu')?.value ?? f.discipline_ru;
                    f.discipline_kk = document.getElementById('sfDiscKk')?.value ?? f.discipline_kk;
                    f.groups = document.getElementById('sfGroups')?.value ?? f.groups;
                    f.students = Number(document.getElementById('sfStudents')?.value) || f.students;
                    f.credits = Number(document.getElementById('sfCredits')?.value) || f.credits;
                }
                openSheet({
                    type: 'disc-picker',
                    q: '',
                    current: f?.discipline_ru || '',
                });
            } else if (act === 'disc-picker-select') {
                haptic.select();
                const sample = state.streams.find((x) => x.id === Number(actEl.dataset.sid));
                const parent = state.sheetStack[state.sheetStack.length - 1]?.ctx;
                if (sample && parent?.type === 'stream-form' && parent.form) {
                    const pf = parent.form;
                    pf.discipline_ru = sample.discipline_ru || sample.discipline;
                    pf.discipline_kk = sample.discipline_kk || sample.discipline;
                    pf.credits = sample.credits || pf.credits;
                    pf.semester = sample.semester;
                    pf.with_lecture = Boolean(sample.with_lecture);
                    pf.level = Number(sample.level || 0);
                    pf.customDisc = false;
                }
                closeSheet();
            } else if (act === 'disc-picker-new') {
                haptic.tap();
                const q = (document.getElementById('discPickerSearch')?.value || state.sheetCtx?.q || '').trim();
                const parent = state.sheetStack[state.sheetStack.length - 1]?.ctx;
                if (parent?.type === 'stream-form' && parent.form) {
                    const pf = parent.form;
                    if (q) {
                        pf.discipline_ru = q;
                        pf.discipline_kk = '';
                    }
                    pf.customDisc = true;
                }
                closeSheet();
            } else if (act === 'edit-current-stream') {
                haptic.tap();
                const s = state.sheetCtx.stream;
                openSheet({
                    type: 'stream-form',
                    form: {
                        id: s.id,
                        discipline_ru: s.discipline_ru || s.discipline,
                        discipline_kk: s.discipline_kk || s.discipline,
                        groups: s.groups,
                        students: s.students || 25,
                        credits: s.credits,
                        semester: s.semester,
                        with_lecture: s.with_lecture,
                        level: s.level,
                        customDisc: true,
                    },
                });
            } else if (act === 'sf-pick') {
                haptic.select();
                const f = state.sheetCtx.form;
                f.discipline_ru = document.getElementById('sfDiscRu')?.value ?? f.discipline_ru;
                f.discipline_kk = document.getElementById('sfDiscKk')?.value ?? f.discipline_kk;
                f.groups = document.getElementById('sfGroups')?.value ?? f.groups;
                f.students = Number(document.getElementById('sfStudents')?.value) || f.students;
                f.credits = Number(document.getElementById('sfCredits')?.value) || f.credits;
                const fld = actEl.dataset.field;
                if (fld === 'semester') f.semester = Number(actEl.dataset.val) || 1;
                else if (fld === 'with_lecture') f.with_lecture = actEl.dataset.val === '1';
                else if (fld === 'level') f.level = Number(actEl.dataset.val) || 0;
                renderSheet();
            } else if (act === 'save-stream-form') {
                haptic.tap('medium');
                const f = state.sheetCtx.form;
                const discRu = (document.getElementById('sfDiscRu')?.value ?? f.discipline_ru ?? '').trim();
                const discKk = (document.getElementById('sfDiscKk')?.value ?? f.discipline_kk ?? '').trim();
                if (!discRu) {
                    haptic.err();
                    showToast(tr('disc_pick_ph'));
                    return;
                }
                const payload = {
                    discipline_ru: discRu,
                    discipline_kk: discKk,
                    groups: document.getElementById('sfGroups')?.value ?? f.groups ?? '',
                    students: Number(document.getElementById('sfStudents')?.value) || 25,
                    credits: Number(document.getElementById('sfCredits')?.value) || 5,
                    semester: Number(f.semester) || 1,
                    with_lecture: Boolean(f.with_lecture),
                    level: Number(f.level) || 0,
                };
                const url = f.id ? `/api/tma/streams/${f.id}` : '/api/tma/streams';
                const d = await api(url, { method: 'POST', body: payload });
                haptic.ok();
                const poppedToParent = closeSheet();
                applyBootstrap(d);
                if (poppedToParent) refreshActiveSheet();
                showToast(tr('saved'));
            } else if (act === 'del-stream') {
                if (actEl.dataset.armed !== '1') {
                    haptic.select();
                    state.sheetCtx.confirmDel = true;
                    renderSheet();
                    return;
                }
                haptic.tap('medium');
                const d = await api(`/api/tma/streams/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                closeSheet({ all: true });
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'open-teacher-form') {
                haptic.tap();
                const norm = state.department.norm_credits || 65;
                openSheet({
                    type: 'teacher-form',
                    hire: false,
                    form: {
                        id: null, full_name: '', position_ru: 'Старший преподаватель', degree_ru: 'Магистр',
                        rate: 1.0, target: norm, competencies: '', is_vacancy: false, role: 'teacher',
                    },
                });
            } else if (act === 'edit-teacher' || act === 'hire-vacancy') {
                haptic.tap();
                const hire = act === 'hire-vacancy';
                const t = state.teachers.find((x) => x.id === Number(actEl.dataset.id));
                if (!t) return;
                openSheet({
                    type: 'teacher-form',
                    hire,
                    confirmDel: false,
                    form: {
                        id: t.id,
                        full_name: hire ? '' : t.full_name,
                        position_ru: t.position_ru || t.position,
                        degree_ru: t.degree_ru || t.degree,
                        rate: t.rate,
                        target: t.target,
                        competencies: t.competencies || '',
                        is_vacancy: hire ? false : t.is_vacancy,
                        role: 'teacher',
                    },
                });
            } else if (act === 'open-my-profile-edit') {
                haptic.tap();
                const myTid = state.user?.teacher_id;
                const t = state.home?.teacher || (myTid ? state.teachers.find((x) => x.id === Number(myTid)) : null);
                if (t) {
                    const isSelfMode = state.user?.role !== 'admin';
                    openSheet({
                        type: 'teacher-form',
                        hire: false,
                        isSelf: isSelfMode,
                        confirmDel: false,
                        form: {
                            id: t.id,
                            full_name: t.full_name,
                            position_ru: t.position_ru || t.position,
                            degree_ru: t.degree_ru || t.degree,
                            rate: t.rate,
                            target: t.target,
                            competencies: t.competencies || '',
                            is_vacancy: false,
                            role: state.user?.role || 'teacher',
                        },
                    });
                } else {
                    openSheet({
                        type: 'user-profile-form',
                        full_name: state.user?.full_name || '',
                    });
                }
            } else if (act === 'save-user-profile') {
                haptic.tap('medium');
                const fn = document.getElementById('upFullName')?.value || '';
                const d = await api('/api/tma/profile', { method: 'POST', body: { full_name: fn } });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('profile_saved'));
            } else if (act === 'set-import-mode') {
                haptic.select();
                const mode = actEl.dataset.mode;
                state.importReplace = (mode === 'replace');
                const seg = actEl.closest('.segmented');
                document.querySelectorAll('.import-mode-seg button').forEach((b) => {
                    b.classList.toggle('active', b.dataset.mode === mode);
                });
                if (seg) positionSegThumb(seg, false);
                const hintEl = document.getElementById('importModeHint');
                if (hintEl) {
                    hintEl.textContent = tr(state.importReplace ? 'import_mode_replace_desc' : 'import_mode_append_desc');
                    hintEl.style.color = state.importReplace ? 'var(--err)' : 'var(--muted)';
                }
            } else if (act === 'open-import-sheet') {
                haptic.tap();
                openSheet({ type: 'import-sheet' });
            } else if (act === 'trigger-import-file') {
                haptic.tap();
                const fileInput = document.getElementById('importFileInput');
                if (fileInput) {
                    fileInput.onchange = async () => {
                        const file = fileInput.files?.[0];
                        if (!file) return;
                        const replace = Boolean(state.importReplace);
                        if (replace) {
                            const conf = window.confirm(tr('reset_confirm_empty'));
                            if (!conf) {
                                fileInput.value = '';
                                return;
                            }
                        }
                        const dropzone = document.querySelector('.import-dropzone');
                        if (dropzone) {
                            dropzone.classList.add('loading');
                            const titleEl = dropzone.querySelector('.import-dropzone-title');
                            if (titleEl) titleEl.textContent = tr('import_uploading');
                        }
                        const fd = new FormData();
                        fd.append('file', file);
                        fd.append('replace', replace ? '1' : '0');
                        try {
                            const headers = {};
                            if (INIT_DATA) headers['X-Telegram-Init-Data'] = INIT_DATA;
                            if (START_PARAM) headers['X-Telegram-Start-Param'] = START_PARAM;
                            const resp = await fetch(`/api/tma/import-workload?lang=${state.lang}`, {
                                method: 'POST',
                                headers,
                                body: fd,
                            });
                            const d = await resp.json();
                            if (!resp.ok || !d.ok) {
                                haptic.err();
                                showToast(tr('err_generic'));
                                if (dropzone) {
                                    dropzone.classList.remove('loading');
                                    const titleEl = dropzone.querySelector('.import-dropzone-title');
                                    if (titleEl) titleEl.textContent = tr('import_drop_title');
                                }
                                return;
                            }
                            haptic.ok();
                            state.usersList = null;
                            closeSheet();
                            applyBootstrap(d);
                            const sum = d.import_summary || {};
                            showToast(`${tr('import_done')}: ${sum.streams_imported || 0} / ${sum.teachers_imported || 0}`);
                        } catch (_) {
                            haptic.err();
                            showToast(tr('err_generic'));
                            if (dropzone) {
                                dropzone.classList.remove('loading');
                                const titleEl = dropzone.querySelector('.import-dropzone-title');
                                if (titleEl) titleEl.textContent = tr('import_drop_title');
                            }
                        }
                    };
                    fileInput.click();
                }
            } else if (act === 'submit-import-paste') {
                haptic.tap('medium');
                const text = document.getElementById('importPasteText')?.value || '';
                const replace = Boolean(state.importReplace);
                if (!text.trim()) {
                    showToast(tr('err_generic'));
                    return;
                }
                if (replace) {
                    const conf = window.confirm(tr('reset_confirm_empty'));
                    if (!conf) return;
                }
                const d = await api('/api/tma/import-workload', {
                    method: 'POST',
                    body: { csv_text: text, replace, filename: 'paste.csv' },
                });
                haptic.ok();
                state.usersList = null;
                closeSheet();
                applyBootstrap(d);
                const sum = d.import_summary || {};
                showToast(`${tr('import_done')}: ${sum.streams_imported || 0} / ${sum.teachers_imported || 0}`);
            } else if (act === 'reset-workspace') {
                const mode = actEl.dataset.mode || 'empty';
                const msg = tr(mode === 'empty' ? 'reset_confirm_empty' : 'reset_confirm_demo');
                if (!window.confirm(msg)) return;
                haptic.tap('medium');
                const d = await api('/api/tma/reset-workspace', { method: 'POST', body: { mode } });
                haptic.ok();
                state.usersList = null;
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'));
            } else if (act === 'tf-vac-toggle') {
                haptic.select();
                const f = state.sheetCtx.form;
                f.full_name = document.getElementById('tfFullName')?.value || '';
                f.target = Number(document.getElementById('tfTarget')?.value) || f.target;
                f.competencies = document.getElementById('tfComp')?.value ?? f.competencies;
                f.is_vacancy = actEl.dataset.vac === '1';
                renderSheet();
            } else if (act === 'tf-pick') {
                haptic.select();
                const f = state.sheetCtx.form;
                f.full_name = document.getElementById('tfFullName')?.value ?? f.full_name;
                f.target = Number(document.getElementById('tfTarget')?.value) || f.target;
                f.competencies = document.getElementById('tfComp')?.value ?? f.competencies;
                const fld = actEl.dataset.field;
                if (fld === 'rate') {
                    const r = Number(actEl.dataset.val) || 1.0;
                    const norm = Number(actEl.dataset.norm) || (state.department.norm_credits || 65);
                    f.rate = r;
                    f.target = Math.round(r * norm * 10) / 10;
                } else {
                    f[fld] = actEl.dataset.val;
                }
                renderSheet();
            } else if (act === 'save-teacher-form') {
                haptic.tap('medium');
                const ctx = state.sheetCtx;
                const f = ctx.form;
                const fnVal = document.getElementById('tfFullName')?.value ?? f.full_name;
                const targetVal = document.getElementById('tfTarget')?.value;
                const compVal = document.getElementById('tfComp')?.value ?? f.competencies;
                const payload = {
                    full_name: fnVal ? fnVal.trim() : f.full_name,
                    position: f.position_ru || 'Преподаватель',
                    degree: f.degree_ru || 'Магистр',
                    rate: Number(f.rate) || 1.0,
                    target: targetVal !== undefined && targetVal !== '' ? (Number(targetVal) || 65) : (Number(f.target) || 65),
                    competencies: compVal ? compVal.trim() : (f.competencies || ''),
                    is_vacancy: f.is_vacancy,
                    role: f.role || 'teacher',
                };
                const url = f.id ? `/api/tma/teachers/${f.id}` : '/api/tma/teachers';
                const d = await api(url, { method: 'POST', body: payload });
                haptic.ok();
                const wasSelf = ctx.isSelf;
                const poppedToParent = closeSheet();
                applyBootstrap(d);
                if (poppedToParent) refreshActiveSheet();
                showToast(tr(wasSelf ? 'profile_saved' : 'saved'));
            } else if (act === 'logout-me') {
                const confirmed = window.confirm(tr('logout_confirm_desc'));
                if (!confirmed) return;
                haptic.tap('medium');
                try {
                    await api('/api/tma/logout-me', { method: 'POST' });
                } catch (e) {
                    // proceed even if offline
                }
                haptic.ok();
                closeSheet({ all: true });
                state.authStatus = 'unlinked';
                state.user = null;
                state.perms = new Set();
                renderAll();
            } else if (act === 'del-teacher') {
                if (actEl.dataset.armed !== '1') {
                    haptic.select();
                    state.sheetCtx.confirmDel = true;
                    renderSheet();
                    return;
                }
                haptic.tap('medium');
                const d = await api(`/api/tma/teachers/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                closeSheet({ all: true });
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'pick-user-role') {
                haptic.tap();
                const uid = Number(actEl.dataset.uid);
                const u = (state.usersList || []).find((x) => x.id === uid);
                if (u) openSheet({ type: 'role-picker', user: u });
            } else if (act === 'set-user-role') {
                haptic.select();
                const uid = Number(actEl.dataset.uid);
                const role = actEl.dataset.role;
                try {
                    const d = await api(`/api/tma/users/${uid}/role`, {
                        method: 'POST',
                        body: { role },
                    });
                    state.usersList = d.users;
                    closeSheet();
                    renderMain();
                    showToast(tr('saved'));
                } catch (err) {
                    haptic.err();
                    showToast(err.code === 'last_admin' ? tr('err_last_admin') : tr('err_generic'));
                }
            } else if (act === 'open-user-form') {
                haptic.tap();
                openSheet({ type: 'user-form', form: { full_name: '', role: 'viewer', teacher_id: null } });
            } else if (act === 'uf-pick-role') {
                haptic.select();
                const uf = state.sheetCtx.form;
                uf.full_name = document.getElementById('ufName')?.value ?? uf.full_name;
                uf.role = actEl.dataset.val;
                renderSheet();
            } else if (act === 'uf-pick-teacher') {
                haptic.select();
                const uf = state.sheetCtx.form;
                uf.full_name = document.getElementById('ufName')?.value ?? uf.full_name;
                uf.teacher_id = actEl.dataset.tid ? Number(actEl.dataset.tid) : null;
                if (uf.teacher_id && !uf.full_name.trim()) {
                    const t = (state.teachers || []).find((x) => x.id === uf.teacher_id);
                    if (t) uf.full_name = t.full_name;
                }
                renderSheet();
            } else if (act === 'save-user-form') {
                haptic.tap('medium');
                const uf = state.sheetCtx.form || {};
                const fullName = document.getElementById('ufName')?.value || uf.full_name || '';
                const role = uf.role || 'viewer';
                const tid = role === 'teacher' ? (uf.teacher_id || null) : null;
                const d = await api('/api/tma/users', {
                    method: 'POST',
                    body: { full_name: fullName, role, teacher_id: tid },
                });
                haptic.ok();
                state.usersList = d.users;
                closeSheet();
                renderMain();
                showToast(tr('saved'));
            } else if (act === 'del-user') {
                haptic.tap('medium');
                const d = await api(`/api/tma/users/${actEl.dataset.id}`, { method: 'DELETE' });
                state.usersList = d.users;
                renderMain();
                showToast(tr('deleted'));
            } else if (act === 'open-dept-sheet') {
                haptic.tap();
                openSheet({ type: 'dept-form' });
            } else if (act === 'save-dept-form') {
                haptic.tap('medium');
                const d = await api('/api/tma/department', {
                    method: 'POST',
                    body: {
                        name_ru: document.getElementById('dfNameRu').value,
                        name_kk: document.getElementById('dfNameKk').value,
                        academic_year: document.getElementById('dfYear').value,
                        norm_credits: Number(document.getElementById('dfNorm').value) || 65,
                    },
                });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'));
            } else if (act === 'sheet-mode') {
                haptic.select();
                state.sheetCtx.mode = actEl.dataset.mode;
                if (state.sheetCtx.mode === 'split' && !state.sheetCtx.rows.length && state.sheetCtx.top[0]) {
                    const top0 = state.sheetCtx.top[0];
                    state.sheetCtx.rows = [{ teacher_id: top0.teacher_id, short_name: top0.short_name, credits: state.sheetCtx.stream.credits }];
                }
                renderSheet();
            } else if (act === 'pick-replace-target') {
                if (e.target.dataset.action === 'remove-one-share') return;
                haptic.select();
                const clickedTid = Number(actEl.dataset.tid);
                state.sheetCtx.replaceTid = state.sheetCtx.replaceTid === clickedTid ? null : clickedTid;
                renderSheet();
            } else if (act === 'remove-one-share') {
                e.stopPropagation();
                haptic.tap('medium');
                const tid = Number(actEl.dataset.tid);
                const s = state.sheetCtx.stream;
                const next = s.allocations.filter((a) => a.teacher_id !== tid);
                if (actEl.tagName === 'BUTTON') {
                    actEl.className = 'btn btn-ghost btn-sm';
                    actEl.dataset.action = 'quick-assign';
                    actEl.textContent = tr('add_to_stream');
                    actEl.disabled = true;
                }
                try {
                    const d = await api('/api/tma/allocations', { method: 'POST', body: { item_id: s.id, allocations: next } });
                    haptic.ok();
                    applyBootstrap(d);
                    const cands = await api(`/api/tma/stream/${s.id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'stream') {
                        state.sheetCtx.stream = cands.stream;
                        if (state.sheetCtx.top) {
                            const byId = new Map((cands.all || []).map((c) => [c.teacher_id, c]));
                            state.sheetCtx.top = state.sheetCtx.top.map((old) => byId.get(old.teacher_id) || old);
                        } else {
                            state.sheetCtx.top = cands.top;
                        }
                        state.sheetCtx.all = cands.all;
                        state.sheetCtx.rows = cands.stream.allocations.map((a) => ({ ...a }));
                        state.sheetCtx.replaceTid = null;
                        renderSheet();
                    }
                } catch (err) {
                    if (actEl.tagName === 'BUTTON') {
                        actEl.disabled = false;
                        actEl.className = 'btn btn-ok btn-sm';
                        actEl.dataset.action = 'remove-one-share';
                        actEl.textContent = tr('in_stream');
                    }
                    showToast(err.message || tr('error'));
                }
            } else if (act === 'clear-stream') {
                haptic.tap('medium');
                const sid = state.sheetCtx.stream.id;
                const d = await api('/api/tma/allocations', {
                    method: 'POST',
                    body: { item_id: sid, allocations: [] },
                });
                haptic.ok();
                applyBootstrap(d);
                const cands = await api(`/api/tma/stream/${sid}/candidates`);
                if (state.sheetOpen && state.sheetCtx?.type === 'stream') {
                    state.sheetCtx.stream = cands.stream;
                    state.sheetCtx.top = cands.top;
                    state.sheetCtx.all = cands.all;
                    state.sheetCtx.rows = [];
                    state.sheetCtx.replaceTid = null;
                    renderSheet();
                }
                showToast(tr('saved'), d.undo);
            } else if (act === 'quick-assign') {
                haptic.tap('medium');
                const tid = Number(actEl.dataset.tid);
                const s = state.sheetCtx.stream;
                const body = { item_id: s.id, teacher_id: tid, cap_mode: 'check' };
                if (state.sheetCtx.replaceTid) {
                    body.replace_teacher_id = state.sheetCtx.replaceTid;
                }
                const origCls = actEl.className;
                const origTxt = actEl.textContent;
                if (actEl.tagName === 'BUTTON') {
                    actEl.className = 'btn btn-ok btn-sm';
                    actEl.dataset.action = 'remove-one-share';
                    actEl.textContent = tr('in_stream');
                    actEl.disabled = true;
                }
                const restoreBtn = () => {
                    if (actEl.tagName === 'BUTTON') {
                        actEl.disabled = false;
                        actEl.className = origCls;
                        actEl.dataset.action = 'quick-assign';
                        actEl.textContent = origTxt;
                    }
                };
                try {
                    let d;
                    try {
                        d = await api('/api/tma/assign', { method: 'POST', body });
                    } catch (err) {
                        if (err.code === 'teacher_over_cap') {
                            haptic.err();
                            const choice = await showOverCapDialog(err.params);
                            if (!choice) {
                                restoreBtn();
                                return;
                            }
                            d = await api('/api/tma/assign', { method: 'POST', body: { ...body, cap_mode: choice } });
                        } else {
                            throw err;
                        }
                    }
                    haptic.ok();
                    applyBootstrap(d);
                    const cands = await api(`/api/tma/stream/${s.id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'stream') {
                        state.sheetCtx.stream = cands.stream;
                        if (state.sheetCtx.top) {
                            const byId = new Map((cands.all || []).map((c) => [c.teacher_id, c]));
                            state.sheetCtx.top = state.sheetCtx.top.map((old) => byId.get(old.teacher_id) || old);
                        } else {
                            state.sheetCtx.top = cands.top;
                        }
                        state.sheetCtx.all = cands.all;
                        state.sheetCtx.rows = cands.stream.allocations.map((a) => ({ ...a }));
                        state.sheetCtx.replaceTid = null;
                        renderSheet();
                    }
                    showToast(tr('saved'), d.undo);
                } catch (err) {
                    restoreBtn();
                    if (err.code === 'teacher_no_free_cap') showToast(tr('err_no_free_cap'));
                    else showToast(err.message || tr('err_generic'));
                }
            } else if (act === 'split-step') {
                haptic.select();
                const row = state.sheetCtx.rows[Number(actEl.dataset.idx)];
                row.credits = Math.max(0.5, Math.round((Number(row.credits) + Number(actEl.dataset.delta)) * 2) / 2);
                if (!updateSplitDom(state.sheetCtx)) renderSheet();
            } else if (act === 'split-fit-row') {
                haptic.select();
                const idx = Number(actEl.dataset.idx);
                const row = state.sheetCtx.rows[idx];
                const s = state.sheetCtx.stream;
                const tObj = state.teachers.find((x) => x.id === Number(row.teacher_id));
                if (row && tObj && !tObj.is_vacancy) {
                    const origShare = (s.allocations || []).find((a) => a.teacher_id === tObj.id)?.credits || 0;
                    const baseWithout = Math.max(0, tObj.year - origShare);
                    const maxForTeacher = Math.max(0.5, Math.floor(Math.max(0, tObj.target - baseWithout) * 2 + 1e-6) / 2);
                    const othersInStream = state.sheetCtx.rows.reduce((acc, r, i) => (i === idx ? acc : acc + Number(r.credits || 0)), 0);
                    const maxInStream = Math.max(0.5, Math.round((s.credits - othersInStream) * 2) / 2);
                    row.credits = Math.max(0.5, Math.min(maxForTeacher, maxInStream));
                    if (!updateSplitDom(state.sheetCtx)) renderSheet();
                }
            } else if (act === 'split-rm') {
                haptic.tap();
                state.sheetCtx.rows.splice(Number(actEl.dataset.idx), 1);
                renderSheet();
            } else if (act === 'split-add-btn') {
                haptic.select();
                const tid = Number(actEl.dataset.tid);
                const t = state.teachers.find((x) => x.id === tid);
                if (t) {
                    const used = state.sheetCtx.rows.reduce((a, r) => a + Number(r.credits), 0);
                    let rem = Math.max(0.5, Math.round((state.sheetCtx.stream.credits - used) * 10) / 10);
                    if (!t.is_vacancy && t.free >= 0.5 && rem > t.free) {
                        rem = Math.max(0.5, Math.floor(t.free * 2 + 1e-6) / 2);
                    }
                    state.sheetCtx.rows.push({ teacher_id: t.id, short_name: t.short_name, credits: rem });
                    renderSheet();
                }
            } else if (act === 'split-preset') {
                haptic.select();
                const n = Number(actEl.dataset.parts);
                const total = state.sheetCtx.stream.credits;
                while (state.sheetCtx.rows.length < n) {
                    const taken = new Set(state.sheetCtx.rows.map((r) => r.teacher_id));
                    const cand = (state.sheetCtx.all || []).find((c) => !taken.has(c.teacher_id));
                    if (!cand) break;
                    state.sheetCtx.rows.push({ teacher_id: cand.teacher_id, short_name: cand.short_name, credits: 0.5 });
                }
                state.sheetCtx.rows = state.sheetCtx.rows.slice(0, n);
                const share = Math.floor((total / state.sheetCtx.rows.length) * 2) / 2;
                state.sheetCtx.rows.forEach((r, idx) => {
                    r.credits = idx === 0 ? Math.round((total - share * (state.sheetCtx.rows.length - 1)) * 10) / 10 : share;
                });
                renderSheet();
            } else if (act === 'split-fill') {
                haptic.select();
                const rows = state.sheetCtx.rows;
                if (rows.length) {
                    const others = rows.slice(0, -1).reduce((a, r) => a + Number(r.credits), 0);
                    rows[rows.length - 1].credits = Math.max(0.5, Math.round((state.sheetCtx.stream.credits - others) * 10) / 10);
                    if (!updateSplitDom(state.sheetCtx)) renderSheet();
                }
            } else if (act === 'split-save') {
                haptic.tap('medium');
                const d = await api('/api/tma/allocations', {
                    method: 'POST',
                    body: { item_id: state.sheetCtx.stream.id, allocations: state.sheetCtx.rows },
                });
                haptic.ok();
                const poppedToParent = closeSheet();
                applyBootstrap(d);
                if (poppedToParent) refreshActiveSheet();
                showToast(tr('saved'), d.undo);
            } else if (act === 'open-bulk-sheet') {
                haptic.tap();
                openSheet({ type: 'bulk' });
            } else if (act === 'exec-bulk') {
                haptic.tap('medium');
                const body = { item_ids: [...state.bulkIds], teacher_id: Number(actEl.dataset.tid), mode: 'smart', cap_mode: 'check' };
                let d;
                try {
                    d = await api('/api/tma/bulk-assign', { method: 'POST', body });
                } catch (err) {
                    if (err.code === 'teacher_over_cap') {
                        haptic.err();
                        const choice = await showOverCapDialog(err.params);
                        if (!choice) return;
                        d = await api('/api/tma/bulk-assign', { method: 'POST', body: { ...body, cap_mode: choice } });
                    } else {
                        throw err;
                    }
                }
                haptic.ok();
                exitBulkMode(false);
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'), d.undo);
            } else if (act === 'open-teacher') {
                if (state.lastLongPressAt && Date.now() - state.lastLongPressAt < 450) return;
                if (state.lastSwipeAt && Date.now() - state.lastSwipeAt < 350) return;
                if (actEl.classList.contains('swiped')) {
                    actEl.classList.remove('swiped');
                    actEl.closest('.swipe-card')?.classList.remove('swiped');
                    actEl.style.transform = '';
                    return;
                }
                const tid = Number(actEl.dataset.id);
                if (state.bulkMode && state.bulkScope === 'teachers') {
                    haptic.select();
                    enterBulkMode('teachers', tid);
                    return;
                }
                haptic.tap();
                const tPreview = state.teachers.find((x) => x.id === tid);
                openSheet({
                    type: 'loading',
                    kind: 'teacher',
                    title: tPreview?.full_name || tPreview?.short_name || '',
                    subtitle: tPreview ? `${tPreview.position}${tPreview.degree ? ` · ${tPreview.degree}` : ''} · ${tPreview.rate} ${tr('rate_short')}` : '',
                });
                try {
                    const d = await api(`/api/tma/teacher/${tid}`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') {
                        openSheet({ type: 'teacher', teacher: d.teacher, streams: d.streams }, { replace: true });
                    }
                } catch (err) {
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') closeSheet();
                    throw err;
                }
            } else if (act === 'swipe-del-teacher') {
                haptic.tap('medium');
                const d = await api(`/api/tma/teachers/${actEl.dataset.id}`, { method: 'DELETE' });
                haptic.ok();
                state.usersList = null;
                applyBootstrap(d);
                showToast(tr('deleted'));
            } else if (act === 'swipe-unassign-stream') {
                haptic.tap('medium');
                const sid = Number(actEl.dataset.id);
                const tid = Number(actEl.dataset.tid || state.sheetCtx?.teacher?.id);
                if (!sid || !tid) return;
                const d = await api(`/api/tma/teachers/${tid}/unassign`, { method: 'POST', body: { item_ids: [sid] } });
                haptic.ok();
                applyBootstrap(d);
                await refreshActiveSheet();
                showToast(tr('unassigned_ok'), d.undo);
            } else if (act === 'jump-stream') {
                if (state.lastLongPressAt && Date.now() - state.lastLongPressAt < 450) return;
                if (state.lastSwipeAt && Date.now() - state.lastSwipeAt < 350) return;
                if (actEl.classList.contains('swiped')) {
                    actEl.classList.remove('swiped');
                    actEl.closest('.swipe-card')?.classList.remove('swiped');
                    actEl.style.transform = '';
                    return;
                }
                const id = Number(actEl.dataset.id);
                if (state.bulkMode && state.bulkScope === 'teacher-streams') {
                    haptic.select();
                    enterBulkMode('teacher-streams', id);
                    return;
                }
                haptic.tap();
                const sLocal = state.streams.find((x) => x.id === id);
                const fromTid = Number(actEl.dataset.tid) || null;
                if (sLocal) {
                    const hasFrom = fromTid && sLocal.allocations.some((a) => a.teacher_id === fromTid);
                    openSheet({
                        type: 'stream',
                        mode: 'quick',
                        stream: sLocal,
                        top: [],
                        all: [],
                        loadingCandidates: true,
                        replaceTid: hasFrom ? fromTid : (sLocal.allocations[0]?.teacher_id || null),
                        rows: sLocal.allocations.map((a) => ({ ...a })),
                        q: '',
                    });
                } else {
                    const sPreview = (state.sheetCtx?.streams || []).find((x) => x.id === id);
                    openSheet({
                        type: 'loading',
                        kind: 'stream',
                        title: sPreview?.discipline || '',
                        subtitle: sPreview ? `${sPreview.groups} · ${sPreview.semester} ${tr('sem')}` : '',
                    });
                }
                try {
                    const d = await api(`/api/tma/stream/${id}/candidates`);
                    if (state.sheetOpen && state.sheetCtx?.type === 'stream' && state.sheetCtx.stream?.id === id) {
                        state.sheetCtx.stream = d.stream;
                        state.sheetCtx.top = d.top;
                        state.sheetCtx.all = d.all;
                        state.sheetCtx.loadingCandidates = false;
                        if (!state.sheetCtx.replaceTid) state.sheetCtx.replaceTid = d.stream.allocations[0]?.teacher_id || null;
                        if (!state.sheetCtx.rows.length) state.sheetCtx.rows = d.stream.allocations.map((a) => ({ ...a }));
                        renderSheet();
                    } else if (state.sheetOpen && state.sheetCtx?.type === 'loading') {
                        openSheet({
                            type: 'stream',
                            mode: 'quick',
                            stream: d.stream,
                            top: d.top,
                            all: d.all,
                            replaceTid: d.stream.allocations[0]?.teacher_id || null,
                            rows: d.stream.allocations.map((a) => ({ ...a })),
                            q: '',
                        }, { replace: true });
                    }
                } catch (err) {
                    if (state.sheetOpen && state.sheetCtx?.type === 'loading') closeSheet();
                    throw err;
                }
            } else if (act === 'preview-form2') {
                haptic.tap();
                const tid = Number(actEl.dataset.id);
                const tObj = state.teachers.find((t) => t.id === tid);
                const title = tObj ? `${tObj.short_name} · Форма №2` : 'Индивидуальный план';
                const pdfUrl = `/api/tma/pdf/form2/${tid}.pdf?dl_token=${encodeURIComponent(state.dlToken)}&lang=${state.lang}`;
                await openA4Preview(`/api/tma/sheet/form2/${tid}`, pdfUrl, `forma_2_${tid}.pdf`, title);
            } else if (act === 'preview-form3') {
                haptic.tap();
                const pdfUrl = `/api/tma/pdf/form3.pdf?dl_token=${encodeURIComponent(state.dlToken)}&lang=${state.lang}`;
                await openA4Preview('/api/tma/sheet/form3', pdfUrl, 'forma_3_kafedra.pdf', 'Сводная Форма №3');
            } else if (act === 'close-a4') {
                haptic.tap();
                closeA4Preview();
            } else if (act === 'share-a4-pdf' || act === 'download-a4-pdf') {
                haptic.tap('medium');
                const fullUrl = location.origin + state.a4PdfUrl;
                if (window.UniLoadAndroid?.shareFile) {
                    window.UniLoadAndroid.shareFile(fullUrl, state.a4PdfName || 'report.pdf');
                } else if (navigator.share && navigator.canShare) {
                    navigator.share({
                        title: document.getElementById('a4Title')?.textContent || state.a4PdfName,
                        url: fullUrl,
                    }).catch(() => downloadExternal(state.a4PdfUrl, state.a4PdfName));
                } else if (tg?.openLink) {
                    tg.openLink(fullUrl);
                } else {
                    downloadExternal(state.a4PdfUrl, state.a4PdfName);
                }
            } else if (act === 'apply-one-sug') {
                haptic.tap('medium');
                const sg = state.suggestions[Number(actEl.dataset.idx)];
                const action = {
                    item_id: sg.stream.id,
                    teacher_id: sg.candidate.teacher_id,
                    from_teacher_id: sg.from_teacher?.teacher_id || null,
                    credits: sg.credits,
                };
                const d = await api('/api/tma/apply-plan', { method: 'POST', body: { actions: [action] } });
                haptic.ok();
                applyBootstrap(d);
                showToast(tr('saved'), d.undo);
            } else if (act === 'apply-all-plan') {
                haptic.tap('medium');
                const actions = state.suggestions.map((sg) => ({
                    item_id: sg.stream.id,
                    teacher_id: sg.candidate.teacher_id,
                    from_teacher_id: sg.from_teacher?.teacher_id || null,
                    credits: sg.credits,
                }));
                const d = await api('/api/tma/apply-plan', { method: 'POST', body: { actions } });
                haptic.ok();
                applyBootstrap(d);
                showToast(tr('saved'), d.undo);
            } else if (act === 'undo' && state.lastUndo) {
                haptic.tap('medium');
                const snap = state.lastUndo;
                state.lastUndo = null;
                const d = await api('/api/tma/undo', { method: 'POST', body: { snapshot: snap } });
                applyBootstrap(d);
                showToast(tr('undone'));
            } else if (act === 'hub-tab') {
                haptic.select();
                state.hubTab = actEl.dataset.val;
                renderMain();
            } else if (act === 'bal-tab') {
                haptic.select();
                state.balTab = actEl.dataset.val;
                renderMain();
            } else if (act === 'goto-free-streams') {
                haptic.select();
                state.tab = 'streams';
                state.streamStatus = 'free';
                state.streamSem = '';
                state.streamSplit = false;
                state.search = '';
                renderAll();
                document.getElementById('appScroll')?.scrollTo({ top: 0 });
            } else if (act === 'goto-teachers-filter') {
                haptic.select();
                state.tab = 'teachers';
                state.teacherFilter = actEl.dataset.val || 'all';
                state.search = '';
                renderAll();
                document.getElementById('appScroll')?.scrollTo({ top: 0 });
            } else if (act === 'open-pick-streams') {
                haptic.tap();
                const tid = Number(actEl.dataset.id);
                const t = state.teachers.find((x) => x.id === tid) || state.sheetCtx?.teacher;
                if (t) {
                    openSheet({ type: 'pick-streams-for-teacher', teacherId: tid, teacher: t });
                }
            } else if (act === 'assign-picked-stream') {
                haptic.tap('medium');
                const sid = Number(actEl.dataset.sid);
                const tid = Number(actEl.dataset.tid);
                const replaceTid = actEl.dataset.replaceTid ? Number(actEl.dataset.replaceTid) : null;
                const body = { item_id: sid, teacher_id: tid, cap_mode: 'check' };
                if (replaceTid) body.replace_teacher_id = replaceTid;
                let d;
                try {
                    d = await api('/api/tma/assign', { method: 'POST', body });
                } catch (err) {
                    if (err.code === 'teacher_over_cap') {
                        haptic.err();
                        const choice = await showOverCapDialog(err.params);
                        if (!choice) return;
                        d = await api('/api/tma/assign', { method: 'POST', body: { ...body, cap_mode: choice } });
                    } else {
                        throw err;
                    }
                }
                haptic.ok();
                applyBootstrap(d);
                renderSheet();
                // Keep parent teacher sheet on stack fresh when user goes Back
                const parentEntry = state.sheetStack[state.sheetStack.length - 1];
                if (parentEntry?.ctx?.type === 'teacher' && parentEntry.ctx.teacher?.id === tid) {
                    api(`/api/tma/teacher/${tid}`).then((td) => {
                        parentEntry.ctx = { ...parentEntry.ctx, teacher: td.teacher, streams: td.streams };
                    }).catch(() => {});
                }
                showToast(tr('saved'), d.undo);
            } else if (act === 'toggle-disc-group') {
                haptic.select();
                const dgk = actEl.dataset.dgk;
                const card = actEl.closest('.disc-group');
                if (dgk && card) {
                    const willOpen = !card.classList.contains('open');
                    card.classList.toggle('open', willOpen);
                    if (willOpen) state.expandedDiscs.add(dgk);
                    else state.expandedDiscs.delete(dgk);
                }
            } else if (act === 'apply-inbox-req') {
                haptic.tap('medium');
                const d = await api(`/api/tma/inbox/${actEl.dataset.id}/apply`, { method: 'POST' });
                haptic.ok();
                state.inboxItems = d.items;
                applyBootstrap(d);
                showToast(tr('req_applied_toast'), d.undo);
            } else if (act === 'resolve-req') {
                haptic.tap('medium');
                const d = await api(`/api/tma/inbox/${actEl.dataset.id}`, {
                    method: 'POST',
                    body: { status: actEl.dataset.status },
                });
                state.inboxItems = d.items;
                state.inboxPending = d.items.filter((x) => x.status === 'pending').length;
                renderAll();
            } else if (act === 'copy-invite') {
                haptic.ok();
                await navigator.clipboard?.writeText(actEl.dataset.link);
                showToast(tr('copied'));
            } else if (act === 'copy-all-invites') {
                haptic.ok();
                const list = (state.usersList || []).filter((u) => !u.linked && u.invite_link);
                const text = list.map((u) => {
                    const nm = (u.teacher_short_name || u.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
                    return `${nm}: ${u.invite_link}`;
                }).join('\n');
                if (text) {
                    await navigator.clipboard?.writeText(text);
                    showToast(tr('all_invites_copied'));
                } else {
                    showToast(tr('copied'));
                }
            } else if (act === 'share-invite') {
                haptic.tap();
                const text = `Ссылка входа в UniLoad (${actEl.dataset.name}):`;
                const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(actEl.dataset.link)}&text=${encodeURIComponent(text)}`;
                if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl);
                else window.open(shareUrl, '_blank');
            } else if (act === 'unlink-user') {
                haptic.tap('medium');
                const d = await api(`/api/tma/users/${actEl.dataset.id}/unlink`, { method: 'POST' });
                state.usersList = d.users;
                renderMain();
            } else if (act === 'confirm-my-load') {
                haptic.ok();
                const d = await api('/api/tma/my/request', {
                    method: 'POST',
                    body: { kind: 'approve_load', message: tr('my_confirmed') },
                });
                applyBootstrap(d);
                showToast(tr('my_confirmed'));
            } else if (act === 'open-note-sheet') {
                haptic.tap();
                openSheet({ type: 'note' });
            } else if (act === 'submit-note') {
                const msg = document.getElementById('teacherNoteText')?.value || '';
                const d = await api('/api/tma/my/request', { method: 'POST', body: { kind: 'comment', message: msg } });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('saved'));
            } else if (act === 'open-request-change') {
                haptic.tap();
                const sid = Number(actEl.dataset.id);
                const s = (state.home?.streams || []).find((x) => x.id === sid);
                const t = state.home?.teacher;
                if (!s || !t) return;
                const myCr = Number(s.my_credits || 0);
                const excess = Math.max(0, t.year - t.target);
                let defKind = 'drop';
                let defCr = Math.max(0.5, Math.round((myCr - 0.5) * 2) / 2);
                if (excess > 0.05 && excess < myCr - 0.45) {
                    defKind = 'reduce';
                    defCr = Math.max(0.5, Math.floor((myCr - excess) * 2 + 1e-6) / 2);
                }
                openSheet({
                    type: 'request-change',
                    stream: s,
                    teacher: t,
                    action_kind: defKind,
                    requested_credits: defCr,
                    reason: excess > 0.05 ? tr('req_chip_over') : '',
                });
            } else if (act === 'req-change-kind') {
                haptic.select();
                if (state.sheetCtx?.type === 'request-change') {
                    state.sheetCtx.reason = document.getElementById('reqChangeReason')?.value ?? state.sheetCtx.reason;
                    state.sheetCtx.action_kind = actEl.dataset.val;
                    renderSheet();
                }
            } else if (act === 'req-change-step') {
                haptic.select();
                if (state.sheetCtx?.type === 'request-change') {
                    state.sheetCtx.reason = document.getElementById('reqChangeReason')?.value ?? state.sheetCtx.reason;
                    const maxR = Math.max(0.5, Math.round((Number(state.sheetCtx.stream.my_credits) - 0.5) * 2) / 2);
                    const nextV = Math.round((Number(state.sheetCtx.requested_credits || maxR) + Number(actEl.dataset.delta)) * 2) / 2;
                    state.sheetCtx.requested_credits = Math.min(maxR, Math.max(0.5, nextV));
                    renderSheet();
                }
            } else if (act === 'req-reason-chip') {
                haptic.select();
                const ta = document.getElementById('reqChangeReason');
                if (ta) {
                    ta.value = actEl.dataset.val;
                    if (state.sheetCtx) state.sheetCtx.reason = ta.value;
                }
            } else if (act === 'submit-request-change') {
                const ctx = state.sheetCtx;
                if (!ctx || ctx.type !== 'request-change') return;
                const reason = (document.getElementById('reqChangeReason')?.value || '').trim();
                const payload = {
                    kind: 'request_change',
                    item_id: ctx.stream.id,
                    action_kind: ctx.action_kind || 'drop',
                    requested_credits: ctx.action_kind === 'reduce' ? ctx.requested_credits : null,
                    message: reason,
                };
                const d = await api('/api/tma/my/request', { method: 'POST', body: payload });
                haptic.ok();
                closeSheet();
                applyBootstrap(d);
                showToast(tr('req_sent_toast'));
            } else if (act === 'onb-tab') {
                haptic.select();
                state.onbTab = actEl.dataset.val;
                renderMain();
            } else if (act === 'onb-mode') {
                haptic.select();
                state.onbMode = actEl.dataset.val;
                renderMain();
            } else if (act === 'redeem-invite') {
                const code = (document.getElementById('inviteCodeInput')?.value || '').trim();
                if (!code) {
                    haptic.err();
                    showToast(tr('err_invalid_invite'));
                    return;
                }
                const d = await api('/api/tma/redeem-invite', { method: 'POST', body: { code } });
                haptic.ok();
                applyBootstrap(d);
            } else if (act === 'claim-admin') {
                const d = await api('/api/tma/claim-admin', { method: 'POST' });
                haptic.ok();
                applyBootstrap(d);
            } else if (act === 'setup-workspace') {
                const fullName = document.getElementById('setupFioInput')?.value || '';
                const deptName = document.getElementById('setupDeptInput')?.value || '';
                const cleanCheck = document.getElementById('setupCleanCheck');
                const cleanSlate = cleanCheck ? Boolean(cleanCheck.checked) : (state.onbMode === 'clean');
                const d = await api('/api/tma/setup-workspace', {
                    method: 'POST',
                    body: { full_name: fullName, dept_name: deptName, clean_slate: cleanSlate },
                });
                haptic.ok();
                applyBootstrap(d);
                if (cleanSlate) {
                    openSheet({ type: 'import-sheet' });
                }
            } else if (act === 'dev-pick') {
                haptic.tap();
                const d = await api('/api/tma/dev-login', { method: 'POST', body: { user_id: Number(actEl.dataset.id) } });
                closeSheet();
                applyBootstrap(d);
            } else if (act === 'ext-download') {
                haptic.tap();
                downloadExternal(actEl.dataset.url, actEl.dataset.fn || 'export.csv');
            }
        } catch (err) {
            haptic.err();
            if (act?.startsWith('swipe-')) {
                resetSwipeCard?.(actEl.closest('.swipe-card'));
            }
            if (err.code === 'over_capacity') showToast(tr('err_over'));
            else if (err.code === 'teacher_no_free_cap') showToast(tr('err_no_free_cap'));
            else if (err.code === 'last_admin') showToast(tr('err_last_admin'));
            else if (err.code === 'invalid_invite') showToast(tr('err_invalid_invite'));
            else showToast(tr('err_generic'));
        }
    });

    document.addEventListener('input', (e) => {
        if (e.target.id === 'searchInput') {
            state.search = e.target.value;
            document.getElementById('searchClear').style.display = state.search ? 'inline-flex' : 'none';
            renderMain();
        } else if (e.target.dataset.action === 'sheet-search' && state.sheetCtx) {
            state.sheetCtx.q = e.target.value;
            const box = document.getElementById('sheetAllTeachersList');
            if (box) {
                box.innerHTML = renderSheetCandidatesHtml(state.sheetCtx);
            }
        } else if (e.target.dataset.action === 'disc-picker-search' && state.sheetCtx?.type === 'disc-picker') {
            state.sheetCtx.q = e.target.value;
            const box = document.getElementById('discPickerBody');
            if (box) {
                box.innerHTML = renderDiscPickerBody(e.target.value, state.sheetCtx.current || '');
            }
        } else if (e.target.dataset.action === 'split-input' && state.sheetCtx) {
            const idx = Number(e.target.dataset.idx);
            state.sheetCtx.rows[idx].credits = Math.max(0.5, Number(e.target.value) || 0.5);
            updateSplitDom(state.sheetCtx);
        } else if (e.target.dataset.action === 'req-change-input' && state.sheetCtx?.type === 'request-change') {
            const maxR = Math.max(0.5, Math.round((Number(state.sheetCtx.stream.my_credits) - 0.5) * 2) / 2);
            state.sheetCtx.requested_credits = Math.min(maxR, Math.max(0.5, Number(e.target.value) || 0.5));
        }
    });

    document.getElementById('searchClear')?.addEventListener('click', () => {
        state.search = '';
        document.getElementById('searchInput').value = '';
        document.getElementById('searchClear').style.display = 'none';
        renderMain();
    });

    // Virtual Keyboard Handling
    (() => {
        let baseHeight = Math.max(window.innerHeight || 0, window.visualViewport?.height || 0);
        const isTextField = (el) => el && (
            (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes(el.type))
            || el.tagName === 'TEXTAREA'
        );
        const updateKb = () => {
            const vvH = window.visualViewport?.height || window.innerHeight;
            if (vvH > baseHeight) baseHeight = vvH;
            const shrunk = baseHeight - vvH > 110;
            document.documentElement.classList.toggle('kb-open', shrunk || isTextField(document.activeElement));
        };
        document.addEventListener('focusin', (e) => {
            if (isTextField(e.target)) document.documentElement.classList.add('kb-open');
        });
        document.addEventListener('focusout', () => setTimeout(updateKb, 90));
        window.visualViewport?.addEventListener('resize', updateKb);
        window.addEventListener('resize', updateKb);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.id === 'searchInput') {
                e.preventDefault();
                e.target.blur();
            }
        });
        document.getElementById('appScroll')?.addEventListener('touchmove', () => {
            const s = document.getElementById('searchInput');
            if (s && document.activeElement === s) s.blur();
        }, { passive: true });
    })();


    window.__tmaHandleBack = () => {
        if (state.a4Open) {
            closeA4Preview();
            return true;
        }
        if (state.sheetOpen) {
            closeSheet();
            return true;
        }
        if (state.bulkMode) {
            exitBulkMode(true);
            return true;
        }
        if (state.search) {
            state.search = '';
            const inp = document.getElementById('searchInput');
            if (inp) inp.value = '';
            const clr = document.getElementById('searchClear');
            if (clr) clr.style.display = 'none';
            renderMain();
            return true;
        }
        if (state.authStatus === 'ok' && state.perms.has('view_all') && state.tab !== 'streams') {
            state.tab = 'streams';
            renderAll();
            document.getElementById('appScroll')?.scrollTo({ top: 0 });
            return true;
        }
        return false;
    };

    api('/api/tma/bootstrap').then(applyBootstrap).catch(() => {
        document.getElementById('mainScreen').innerHTML = `<div class="empty-state">Ошибка подключения</div>`;
    });
})();
