/* UniLoad TMA — View Renderers */
(() => {
    'use strict';
    window.TMA = window.TMA || {};

    window.TMA.initViews = function initViews(T) {
        const { tg, state, tr, roleName, esc, fmt, icon, attachAutoAnimate, patchAnimatedList, positionSegThumb, syncSegThumbs } = T;
        const loadInbox = (...a) => T.loadInbox(...a);
        const loadUsers = (...a) => T.loadUsers(...a);
        const reasonText = (...a) => T.reasonText(...a);

    function renderAll() {
        renderHeader();
        renderMain();
        renderTabBar();
        renderBulkBar();
        // Sticky section headers sit right under the search/filter bar.
        requestAnimationFrame(() => {
            const tb = document.getElementById('appTopbar');
            const h = tb && tb.style.display !== 'none' ? tb.offsetHeight : 0;
            document.documentElement.style.setProperty('--topbar-h', `${h}px`);
        });
    }

    function getInitials(name) {
        const clean = (name || '').replace(/\s*\(.*?\)\s*/g, '').trim();
        const parts = clean.split(/[\s.]+/).filter(Boolean);
        if (!parts.length) return 'U';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }

    function getMyAvatarHtml(cls = 'tab-avatar') {
        const tgUser = tg?.initDataUnsafe?.user;
        const photoUrl = tgUser?.photo_url;
        const displayName = (state.user?.teacher_short_name || state.user?.full_name || tgUser?.first_name || 'U').replace(/\s*\(.*?\)\s*/g, '');
        if (photoUrl) {
            return `<img src="${esc(photoUrl)}" class="${cls}" alt="">`;
        }
        return `<span class="${cls}">${esc(getInitials(displayName))}</span>`;
    }

    function renderLangSwitch(cls = '') {
        const cur = state.lang === 'kk' ? 'kk' : 'ru';
        return `
        <div class="seg-lang ${cls}" role="group" aria-label="Language" data-active="${cur}">
            <span class="seg-lang-thumb"></span>
            <button type="button" data-lang="ru" class="${cur === 'ru' ? 'active' : ''}">
                <span class="lang-flag">🇷🇺</span>
                <span class="lang-code">RU</span>
            </button>
            <button type="button" data-lang="kk" class="${cur === 'kk' ? 'active' : ''}">
                <span class="lang-flag">🇰🇿</span>
                <span class="lang-code">KZ</span>
            </button>
        </div>`;
    }

    function renderProfileHero() {
        if (!state.user) return '';
        const tgUser = tg?.initDataUnsafe?.user;
        const rawName = (state.user.teacher_short_name || state.user.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
        const uname = state.user.username || tgUser?.username || '';
        const isAdmin = state.user.role === 'admin';
        const d = state.department || {};
        const editSvg = icon('pencil', 15, '', 2.1);
        return `
        <div class="profile-hero">
            <div class="profile-top">
                ${getMyAvatarHtml('avatar-lg')}
                <div class="profile-meta">
                    <div class="row-between">
                        <div class="profile-name">${esc(rawName)}</div>
                        <button type="button" class="sec-icon-btn profile-edit-btn" data-action="open-my-profile-edit" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>
                    </div>
                    <div class="profile-sub">
                        <span class="pill pill-lec">${esc(roleName(state.user.role, true))}</span>
                        ${uname ? `<span>@${esc(uname)}</span>` : ''}
                        ${state.devCanSwitch ? `<button class="link-btn t-xs" id="identityPill">DEV ▾</button>` : ''}
                    </div>
                </div>
            </div>
            <div class="profile-settings">
                <div class="setting-row">
                    <span class="muted">${esc(tr('lang_lbl'))}</span>
                    ${renderLangSwitch()}
                </div>
                ${isAdmin ? `
                <div class="setting-row" style="cursor:pointer;" data-action="open-dept-sheet">
                    <span class="muted">${esc(tr('dept_lbl'))}</span>
                    <span class="c-accent fw-6 num">${esc(d.academic_year || '2022-2023')} · ${fmt(d.norm_credits || 65)} ${esc(tr('cr'))} ›</span>
                </div>
                <div class="setting-row" style="cursor:pointer;" data-action="open-import-sheet">
                    <span class="muted">${esc(tr('import_row_lbl'))}</span>
                    <span class="c-accent fw-6">${esc(tr('import_row_btn'))} ›</span>
                </div>` : ''}
                <div class="setting-row" style="cursor:pointer;" data-action="logout-me">
                    <span class="muted">${esc(tr('logout_btn'))}</span>
                    <span style="color:var(--err);font-weight:600;">${esc(tr('logout_action'))} ›</span>
                </div>
            </div>
        </div>`;
    }

    function overloadedTeacherMap() {
        const map = new Map();
        (state.teachers || []).forEach((t) => {
            if (!t.is_vacancy && (t.status === 'overload' || t.year > t.target + 0.05)) {
                map.set(t.id, t);
            }
        });
        return map;
    }

    function streamHasIssue(s, overMap) {
        if (s.status !== 'full' || s.has_vacancy) return true;
        return (s.allocations || []).some((a) => overMap.has(a.teacher_id));
    }

    function renderHeader() {
        const topbar = document.getElementById('appTopbar');
        const toolbar = document.getElementById('topToolbar');
        const showToolbar = state.authStatus === 'ok'
            && state.perms.has('view_all')
            && (state.tab === 'streams' || state.tab === 'teachers');
        if (topbar) topbar.style.display = showToolbar ? 'block' : 'none';
        if (toolbar) toolbar.style.display = showToolbar ? 'block' : 'none';
        document.documentElement.style.setProperty('--screen-top-pad', showToolbar ? '0px' : 'var(--safe-top)');
        if (!showToolbar) return;

        const input = document.getElementById('searchInput');
        input.placeholder = state.tab === 'streams' ? tr('search_streams') : tr('search_teachers');
        if (input.value !== state.search) input.value = state.search;
        document.getElementById('searchClear').style.display = state.search ? 'block' : 'none';

        // One compact segmented row per tab — persistent DOM so .seg-thumb glides smoothly.
        const chipsEl = document.getElementById('filterChips');
        const filterBtn = document.getElementById('filterBtn');
        let defs, cur, action;
        if (state.tab === 'streams') {
            const overMap = overloadedTeacherMap();
            const free = state.streams.filter((s) => s.status !== 'full').length;
            const issues = state.streams.filter((s) => streamHasIssue(s, overMap)).length;
            defs = [
                ['all', tr('f_all'), state.streams.length],
                ['issues', tr('f_issues'), issues],
                ['free', tr('f_free'), free],
                ['assigned', tr('f_assigned'), state.streams.length - free],
            ];
            cur = state.streamStatus;
            action = 'stream-status';
            if (filterBtn) {
                filterBtn.style.display = '';
                document.getElementById('filterDot').style.display = (state.streamSem || state.streamSplit) ? 'block' : 'none';
            }
        } else {
            if (filterBtn) filterBtn.style.display = 'none';
            const staff = state.teachers.filter((t) => !t.is_vacancy);
            defs = [
                ['all', tr('tf_all'), state.teachers.length],
                ['staff', tr('tf_staff'), staff.length],
                ['vacancy', tr('tf_vac'), state.teachers.length - staff.length],
                ['imbalance', tr('tf_imb_short'), staff.filter((t) => t.status === 'overload' || t.status === 'underload').length],
            ];
            cur = state.teacherFilter;
            action = 'teacher-filter';
        }

        const segKey = `${state.tab}:${state.lang}`;
        chipsEl.className = 'filter-row';
        const existingSeg = chipsEl.dataset.segKey === segKey ? chipsEl.querySelector('.segmented.filter-seg') : null;
        if (existingSeg) {
            defs.forEach(([k, , cnt]) => {
                const btn = existingSeg.querySelector(`button[data-val="${k}"]`);
                if (!btn) return;
                btn.classList.toggle('active', cur === k);
                const cEl = btn.querySelector('.seg-count');
                if (cEl) cEl.textContent = String(cnt);
            });
            positionSegThumb(existingSeg, false);
        } else {
            chipsEl.dataset.segKey = segKey;
            chipsEl.innerHTML = `
                <div class="segmented filter-seg has-thumb">
                    <span class="seg-thumb" aria-hidden="true"></span>
                    ${defs.map(([k, lbl, cnt]) => `
                        <button type="button" class="${cur === k ? 'active' : ''}" data-action="${action}" data-val="${k}">
                            <span>${esc(lbl)}</span><span class="seg-count num">${cnt}</span>
                        </button>`).join('')}
                </div>`;
            const newSeg = chipsEl.querySelector('.segmented.filter-seg');
            positionSegThumb(newSeg, true);
        }
    }

    function filteredStreams() {
        const q = state.search.toLowerCase().trim();
        const overMap = overloadedTeacherMap();
        return state.streams.filter((s) => {
            if (q) {
                const hay = `${s.discipline} ${s.groups} ${s.allocations.map((a) => `${a.short_name} ${a.code}`).join(' ')}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            if (state.streamStatus === 'issues' && !streamHasIssue(s, overMap)) return false;
            if (state.streamStatus === 'free' && s.status === 'full') return false;
            if (state.streamStatus === 'assigned' && s.status !== 'full') return false;
            if (state.streamSem && String(s.semester) !== String(state.streamSem)) return false;
            if (state.streamSplit && !s.is_split) return false;
            return true;
        });
    }

    // Cascade entrance only when switching primary screen/tab — never on filter toggles
    // or data refreshes, so @formkit/auto-animate and CSS rise-in never fight each other.
    let lastViewKey = '';
    let animateCleanupTimer = 0;
    function viewKey() {
        return `${state.authStatus}|${state.tab}`;
    }
    function playEntrance(el) {
        const kids = el.querySelectorAll('.card, .swipe-card, .kpi-box, .hero-card, .dash-card, .profile-hero, .segmented, .ios-group');
        const n = Math.min(kids.length, 14);
        for (let i = 0; i < kids.length; i++) kids[i].style.setProperty('--i', Math.min(i, n));
        el.classList.remove('animate');
        void el.offsetWidth; // restart CSS animation
        el.classList.add('animate');
        clearTimeout(animateCleanupTimer);
        animateCleanupTimer = setTimeout(() => {
            el.classList.remove('animate');
        }, 520);
    }

    function renderListSkeleton(count = 4, kind = 'stream') {
        if (kind === 'user') {
            return Array.from({ length: count }, () => `
                <div class="sk-panel">
                    <div class="sk-row">
                        <div class="sk-box sk-circle" style="width:36px;height:36px;"></div>
                        <div style="flex:1;min-width:0;">
                            <div class="sk-box sk-line" style="width:54%;height:14px;margin-bottom:6px;"></div>
                            <div class="sk-box sk-line" style="width:36%;height:11px;margin-bottom:0;"></div>
                        </div>
                        <div class="sk-box sk-pill" style="width:54px;height:28px;border-radius:9px;"></div>
                    </div>
                </div>`).join('');
        }
        return Array.from({ length: count }, (_, i) => `
            <div class="sk-panel">
                <div class="sk-row" style="margin-bottom:8px;">
                    <div class="sk-box sk-line" style="width:${64 - (i % 3) * 8}%;height:16px;margin-bottom:0;"></div>
                    <div class="sk-box sk-pill" style="width:46px;"></div>
                </div>
                <div class="sk-box sk-line" style="width:${46 + (i % 2) * 14}%;height:12px;margin-bottom:10px;"></div>
                <div class="sk-row">
                    <div class="sk-box sk-pill" style="width:110px;"></div>
                    <div class="sk-box sk-pill" style="width:68px;"></div>
                </div>
            </div>`).join('');
    }

    function applyListHtml(el, html, keyAttr) {
        const curLists = Array.from(el.querySelectorAll('[data-auto-animate]'));
        if (curLists.length) {
            const tpl = document.createElement('template');
            tpl.innerHTML = html;
            const nextLists = Array.from(tpl.content.querySelectorAll('[data-auto-animate]'));
            const sameShape = nextLists.length === curLists.length &&
                curLists.every((node, i) => node.getAttribute('data-auto-animate') === nextLists[i].getAttribute('data-auto-animate'));
            if (sameShape) {
                const curGuide = el.querySelector('.guide-banner');
                const nextGuide = tpl.content.querySelector('.guide-banner');
                if (curGuide && nextGuide && curGuide.outerHTML !== nextGuide.outerHTML) {
                    curGuide.replaceWith(nextGuide);
                } else if (!curGuide && nextGuide) {
                    el.prepend(nextGuide);
                } else if (curGuide && !nextGuide) {
                    curGuide.remove();
                }
                const curBar = el.querySelector('.section-bar');
                const nextBar = tpl.content.querySelector('.section-bar');
                if (curBar && nextBar && curBar.outerHTML !== nextBar.outerHTML) {
                    curBar.replaceWith(nextBar);
                }
                const curHeads = el.querySelectorAll('.sticky-head');
                const nextHeads = tpl.content.querySelectorAll('.sticky-head');
                if (curHeads.length === nextHeads.length) {
                    curHeads.forEach((h, i) => {
                        if (h.innerHTML !== nextHeads[i].innerHTML) h.innerHTML = nextHeads[i].innerHTML;
                    });
                }
                let ok = true;
                for (let i = 0; i < curLists.length; i++) {
                    if (!patchAnimatedList(curLists[i], nextLists[i], keyAttr)) { ok = false; break; }
                }
                if (ok) return true;
            }
        }
        el.innerHTML = html;
        attachAutoAnimate(el);
        return false;
    }

    function applySegmentedTabHtml(el, html, segKey, bodyId) {
        const curSeg = el.querySelector(`[data-seg-key="${segKey}"]`);
        const curBody = el.querySelector(`#${bodyId}`);
        if (curSeg && curBody) {
            const tpl = document.createElement('template');
            tpl.innerHTML = html;
            const nextSeg = tpl.content.querySelector(`[data-seg-key="${segKey}"]`);
            const nextBody = tpl.content.querySelector(`#${bodyId}`);
            if (nextSeg && nextBody) {
                const curDash = el.querySelector('.dash-card, .profile-hero');
                const nextDash = tpl.content.querySelector('.dash-card, .profile-hero');
                if (curDash && nextDash && curDash.outerHTML !== nextDash.outerHTML) {
                    curDash.replaceWith(nextDash);
                }
                const curBtns = curSeg.querySelectorAll('button');
                const nextBtns = nextSeg.querySelectorAll('button');
                if (curBtns.length === nextBtns.length) {
                    let activeChanged = false;
                    curBtns.forEach((b, i) => {
                        const wasAct = b.classList.contains('active');
                        const willAct = nextBtns[i].classList.contains('active');
                        if (wasAct !== willAct) activeChanged = true;
                        b.classList.toggle('active', willAct);
                        if (b.innerHTML !== nextBtns[i].innerHTML) b.innerHTML = nextBtns[i].innerHTML;
                    });
                    curBody.innerHTML = nextBody.innerHTML;
                    if (activeChanged) {
                        curBody.classList.remove('tab-body-enter');
                        void curBody.offsetWidth;
                        curBody.classList.add('tab-body-enter');
                    }
                    positionSegThumb(curSeg, false);
                    return true;
                }
            }
        }
        el.innerHTML = html;
        syncSegThumbs(el, true);
        return false;
    }

    function renderMain() {
        const scroller = document.getElementById('appScroll');
        const prevScroll = scroller ? scroller.scrollTop : 0;
        const el = document.getElementById('mainScreen');
        if (state.authStatus === 'loading') {
            el.innerHTML = `<div style="padding-top:6px;">${renderListSkeleton(4, 'stream')}</div>`;
            return;
        }
        if (state.authStatus === 'unlinked') { el.innerHTML = renderUnlinkedScreen(); syncSegThumbs(el, true); return; }
        if (state.authStatus !== 'ok') { el.innerHTML = renderDevLoginScreen(); return; }
        let patchedInPlace = false;
        if (!state.perms.has('view_all')) { el.innerHTML = renderTeacherHomeScreen(); }
        else if (state.tab === 'streams') {
            const grouped = state.streamViewMode === 'grouped' && !(state.bulkMode && state.bulkScope === 'streams');
            patchedInPlace = applyListHtml(el, renderStreamsView(), grouped ? 'data-dgk' : 'data-sid');
        }
        else if (state.tab === 'teachers') patchedInPlace = applyListHtml(el, renderTeachersView(), 'data-tid');
        else if (state.tab === 'balance') patchedInPlace = applySegmentedTabHtml(el, renderBalanceView(), 'balance', 'balanceTabBody');
        else patchedInPlace = applySegmentedTabHtml(el, renderHubView(), 'hub', 'hubTabBody');
        if (scroller && prevScroll > 0) scroller.scrollTop = prevScroll;

        const key = viewKey();
        if (key !== lastViewKey) {
            lastViewKey = key;
            if (!patchedInPlace) playEntrance(el);
            else el.classList.remove('animate');
        } else {
            el.classList.remove('animate');
        }
    }

    function renderNextStepGuide(overMap) {
        if (!state.perms.has('assign') || state.bulkMode || state.search.trim()) return '';
        const freeCnt = state.streams.filter((s) => s.status !== 'full').length;
        const overCnt = overMap.size;
        if (!freeCnt && !overCnt) {
            return `
            <div class="guide-banner ok">
                <div class="guide-banner-main">
                    <div class="guide-banner-text c-ok">${esc(tr('guide_all_good'))}</div>
                </div>
            </div>`;
        }
        const parts = [];
        if (freeCnt) parts.push(`${freeCnt} ${tr('guide_free_part')}`);
        if (overCnt) parts.push(`${overCnt} ${tr('guide_over_part')}`);
        const ctaHtml = freeCnt && state.streamStatus !== 'free'
            ? `<button type="button" class="btn btn-primary btn-xs" data-action="stream-status" data-val="free">${esc(tr('guide_btn_free'))}</button>`
            : (overCnt ? `<button type="button" class="btn btn-soft btn-xs" data-action="guide-goto-balance">${esc(tr('guide_btn_balance'))}</button>` : '');
        return `
        <div class="guide-banner">
            <div class="guide-banner-main">
                <div class="guide-banner-eyebrow">
                    <span class="dot ${overCnt ? 'dot-err' : 'dot-warn'}"></span>
                    <span>${esc(tr('guide_title'))}</span>
                </div>
                <div class="guide-banner-text num">${esc(parts.join(' · '))}</div>
            </div>
            ${ctaHtml}
        </div>`;
    }

    function renderStreamsView() {
        const list = filteredStreams();
        const canAssign = state.perms.has('assign');
        const overMap = overloadedTeacherMap();

        const activeTags = [];
        if (state.streamSem) activeTags.push(`${state.streamSem} ${tr('sem')} ×`);
        if (state.streamSplit) activeTags.push(`${tr('f_split')} ×`);
        const tagsHtml = activeTags.map((t) =>
            `<button type="button" class="filter-pill" data-action="clear-stream-filters">${esc(t)}</button>`
        ).join('');

        const plusSvg = icon('plus', 18, '', 2.3);
        const checkSvg = icon('check', 13, '', 2.6);
        const inStreamBulk = state.bulkMode && state.bulkScope === 'streams';
        const isGrouped = state.streamViewMode === 'grouped' && !inStreamBulk;
        const allVisSelected = list.length > 0 && list.every((s) => state.bulkIds.has(s.id));

        const guideHtml = renderNextStepGuide(overMap);

        let topStrip = '';
        if (canAssign && inStreamBulk) {
            const selCnt = state.bulkIds.size;
            topStrip = `<div class="section-bar bulk-bar-top">
                <div class="section-left">
                    <button type="button" class="select-all-btn ${allVisSelected ? 'active' : ''}" data-action="bulk-select-visible" aria-label="${esc(allVisSelected ? tr('bulk_deselect_vis') : tr('bulk_select_vis'))}">
                        <span class="select-all-box">${allVisSelected ? checkSvg : ''}</span>
                        <span class="num t-xs muted"><strong class="c-accent">${selCnt}</strong> / ${list.length}</span>
                    </button>
                </div>
            </div>`;
        } else {
            topStrip = `<div class="section-bar">
                <div class="section-left">
                    <span class="num">${esc(tr('streams_found'))}: <strong>${list.length}</strong></span>
                    ${tagsHtml}
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                    <button type="button" class="view-mode-btn" data-action="toggle-stream-view">
                        ${esc(isGrouped ? tr('view_grouped') : tr('view_flat'))} ▾
                    </button>
                    ${canAssign ? `
                    <button type="button" class="sec-icon-btn" data-action="open-stream-form" aria-label="${esc(tr('add_stream'))}">
                        ${plusSvg}
                    </button>` : ''}
                </div>
            </div>`;
        }

        if (!list.length) {
            return `${guideHtml}${topStrip}<div class="empty-state">${esc(tr('nothing_found'))}</div>`;
        }

        const semOrder = [...new Set(list.map((s) => s.semester))].sort((a, b) => a - b);
        const showGroupHeaders = semOrder.length > 1;
        const trashSvg = icon('trash', 14, '', 2);

        const renderStreamCard = (s, compact = false) => {
            const sel = inStreamBulk && state.bulkIds.has(s.id);
            let allocHtml = '';
            if (!s.allocations.length) {
                allocHtml = `<span class="pill pill-free"><span class="dot dot-err"></span>${esc(tr('unassigned'))} · ${fmt(s.credits)} ${esc(tr('cr'))}</span>${canAssign && !inStreamBulk ? `<span class="assign-cta">+ ${esc(tr('assign_1tap'))}</span>` : ''}`;
            } else {
                const shown = s.allocations.slice(0, 2);
                const hiddenCnt = s.allocations.length - shown.length;
                allocHtml = shown.map((a) => {
                    const overT = overMap.get(a.teacher_id);
                    const chipCls = overT ? 'over' : (a.is_vacancy ? 'vacancy' : '');
                    const dotCls = overT ? 'dot-err' : (a.is_vacancy ? 'dot-warn' : 'dot-ok');
                    return `
                    <span class="teacher-chip ${chipCls}">
                        <span class="dot ${dotCls}"></span>
                        ${esc(a.short_name)}${overT ? ` <span class="num">${overT.percent}%</span>` : (s.is_split || s.status === 'partial' ? ` · <span class="num">${fmt(a.credits)}</span>` : '')}
                    </span>`;
                }).join('');
                if (hiddenCnt > 0) {
                    allocHtml += `<span class="teacher-chip num c-accent">+${hiddenCnt} ${esc(tr('more_teachers'))}</span>`;
                }
                if (s.remaining > 0.05) {
                    allocHtml += `<span class="pill pill-free">+${fmt(s.remaining)} ${esc(tr('free_rem'))}</span>`;
                }
            }
            return `
            <article class="swipe-card ${sel ? 'selected' : ''}" data-sid="${s.id}">
                ${canAssign ? `
                <button type="button" class="swipe-del-btn" data-action="swipe-del-stream" data-id="${s.id}">
                    ${trashSvg}
                    <span>${esc(tr('delete_btn'))}</span>
                </button>` : ''}
                <div class="stream-cell ${canAssign ? 'tap' : ''}" ${canAssign ? 'data-swipeable="1" data-selectable="1" data-scope="streams"' : ''} data-action="open-stream" data-id="${s.id}">
                    <div class="stream-row">
                        ${inStreamBulk ? `<div class="bulk-check">${sel ? checkSvg : ''}</div>` : ''}
                        <div class="stream-body">
                            ${compact ? `
                            <div class="stream-head">
                                <div class="t-md fw-6">${esc(s.groups)}</div>
                                <span class="pill ${s.with_lecture ? 'pill-lec' : 'pill-lab'}">${esc(s.with_lecture ? tr('lec_badge') : tr('lab_badge'))}</span>
                            </div>
                            <div class="meta-line num">
                                <span><strong>${fmt(s.credits)}</strong> ${esc(tr('cr'))} · ${s.hours} ${esc(tr('hr'))}</span>
                                ${s.level >= 1 ? `<span class="pill pill-mag">${esc(tr('mag_badge'))}</span>` : ''}
                            </div>
                            ` : `
                            <div class="stream-head">
                                <div class="stream-title">${esc(s.discipline)}</div>
                                <span class="pill ${s.with_lecture ? 'pill-lec' : 'pill-lab'}">${esc(s.with_lecture ? tr('lec_badge') : tr('lab_badge'))}</span>
                            </div>
                            <div class="stream-groups">${esc(s.groups)}</div>
                            <div class="meta-line num">
                                <span><strong>${fmt(s.credits)}</strong> ${esc(tr('cr'))} · ${s.hours} ${esc(tr('hr'))}</span>
                                ${!showGroupHeaders ? `<span>· ${s.semester} ${esc(tr('sem'))}</span>` : ''}
                                ${s.level >= 1 ? `<span class="pill pill-mag">${esc(tr('mag_badge'))}</span>` : ''}
                            </div>`}
                            <div class="alloc-footer">
                                <div class="alloc-chips">${allocHtml}</div>
                                ${canAssign && !inStreamBulk ? `<span class="ios-chev">›</span>` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            </article>`;
        };

        const renderGroupedSection = (items, sem) => {
            const byDisc = new Map();
            items.forEach((s) => {
                const k = `${sem}:${s.discipline}`;
                if (!byDisc.has(k)) byDisc.set(k, { key: k, discipline: s.discipline, level: s.level, items: [] });
                byDisc.get(k).items.push(s);
            });
            const autoOpen = Boolean(state.search.trim()) || state.streamStatus === 'issues' || state.streamStatus === 'free';
            const chevSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`;
            return Array.from(byDisc.values()).map((g) => {
                const totalCr = g.items.reduce((a, x) => a + x.credits, 0);
                const assignedCr = g.items.reduce((a, x) => a + x.assigned, 0);
                const pct = totalCr ? Math.min(100, Math.round((assignedCr / totalCr) * 100)) : 0;
                const hasFree = g.items.some((x) => x.status !== 'full');
                const hasOver = g.items.some((x) => (x.allocations || []).some((a) => overMap.has(a.teacher_id)));
                const hasVac = g.items.some((x) => x.has_vacancy);
                const dotCls = hasOver ? 'dot-err' : (hasFree || hasVac ? 'dot-warn' : 'dot-ok');
                const barColor = hasOver ? 'var(--err)' : (hasFree ? 'var(--warn)' : 'var(--ok)');
                const isOpen = autoOpen || state.expandedDiscs.has(g.key) || g.items.length === 1;
                return `
                <article class="disc-group ${isOpen ? 'open' : ''}" data-dgk="${esc(g.key)}">
                    <button type="button" class="disc-head" data-action="toggle-disc-group" data-dgk="${esc(g.key)}">
                        <div class="disc-head-body">
                            <div class="disc-title-row">
                                <span class="dot ${dotCls}"></span>
                                <span class="disc-title">${esc(g.discipline)}</span>
                            </div>
                            <div class="disc-meta num">
                                <span>${g.items.length} ${esc(tr('streams_short'))}</span>
                                <span>·</span>
                                <span>${fmt(assignedCr)} / ${fmt(totalCr)} ${esc(tr('cr'))}</span>
                                ${g.level >= 1 ? `<span class="pill pill-mag">${esc(tr('mag_badge'))}</span>` : ''}
                            </div>
                            <div class="disc-mini-bar"><span style="width:${pct}%;background:${barColor};"></span></div>
                        </div>
                        <span class="disc-chev">${chevSvg}</span>
                    </button>
                    <div class="disc-body-wrap">
                        <div class="disc-body-inner">
                            <div class="disc-sub-list">
                                ${g.items.map((s) => `<div class="disc-sub-item">${renderStreamCard(s, true)}</div>`).join('')}
                            </div>
                        </div>
                    </div>
                </article>`;
            }).join('');
        };

        const bodyHtml = showGroupHeaders
            ? semOrder.map((sem) => {
                const items = list.filter((s) => s.semester === sem);
                const animName = isGrouped ? `disc-sem-${sem}` : `streams-sem-${sem}`;
                const inner = isGrouped ? renderGroupedSection(items, sem) : items.map((s) => renderStreamCard(s, false)).join('');
                return `<section class="list-section">
                    <div class="sticky-head"><span>${sem} ${esc(tr('sem'))}</span><span class="num">${items.length}</span></div>
                    <div class="list-items" data-auto-animate="${animName}">${inner}</div>
                </section>`;
            }).join('')
            : `<div class="list-items" data-auto-animate="${isGrouped ? 'disc-flat' : 'streams-flat'}">${isGrouped ? renderGroupedSection(list, semOrder[0] || 1) : list.map((s) => renderStreamCard(s, false)).join('')}</div>`;

        return guideHtml + topStrip + bodyHtml;
    }

    function filteredTeachers() {
        const q = state.search.toLowerCase().trim();
        return state.teachers.filter((t) => {
            if (q && !`${t.short_name} ${t.full_name} ${t.code} ${t.position} ${t.competencies}`.toLowerCase().includes(q)) return false;
            if (state.teacherFilter === 'staff') return !t.is_vacancy;
            if (state.teacherFilter === 'vacancy') return t.is_vacancy;
            if (state.teacherFilter === 'imbalance') return !t.is_vacancy && (t.status === 'overload' || t.status === 'underload');
            if (state.teacherFilter !== 'all') return !t.is_vacancy && t.status === state.teacherFilter;
            return true;
        });
    }

    function renderTeachersView() {
        const canAssign = state.perms.has('assign');
        const list = filteredTeachers();

        const inTeacherBulk = state.bulkMode && state.bulkScope === 'teachers';
        const allVisSelected = list.length > 0 && list.every((t) => state.bulkIds.has(t.id));
        const plusSvg = icon('plus', 18, '', 2.3);
        const checkSvg = icon('check', 13, '', 2.6);
        const topBar = (canAssign && inTeacherBulk)
            ? `<div class="section-bar bulk-bar-top">
                <div class="section-left">
                    <button type="button" class="select-all-btn ${allVisSelected ? 'active' : ''}" data-action="bulk-select-visible" aria-label="${esc(allVisSelected ? tr('bulk_deselect_vis') : tr('bulk_select_vis'))}">
                        <span class="select-all-box">${allVisSelected ? checkSvg : ''}</span>
                        <span class="num t-xs muted"><strong class="c-accent">${state.bulkIds.size}</strong> / ${list.length}</span>
                    </button>
                </div>
            </div>`
            : `<div class="section-bar">
                <span class="num">${esc(tr('teachers_found'))}: <strong>${list.length}</strong></span>
                ${canAssign ? `<button type="button" class="sec-icon-btn" data-action="open-teacher-form" aria-label="${esc(tr('add_teacher'))}">${plusSvg}</button>` : ''}
            </div>`;

        if (!list.length) return topBar + `<div class="empty-state">${esc(tr('nothing_found'))}</div>`;

        const trashSvg = icon('trash', 14, '', 2);

        return topBar + `<div class="list-items" data-auto-animate="teachers">${list.map((t) => {
            const sel = inTeacherBulk && state.bulkIds.has(t.id);
            const color = t.is_vacancy ? 'var(--warn)'
                : (t.status === 'overload' ? 'var(--err)' : (t.status === 'underload' ? 'var(--warn)' : 'var(--ok)'));
            const badgeHtml = t.is_pool
                ? `<span class="pill pill-mag">${esc(tr('pool_badge'))}</span>`
                : (t.is_vacancy
                    ? `<span class="pill pill-vac">${esc(tr('vac_badge'))}</span>`
                    : '');
            return `
            <article class="swipe-card ${sel ? 'selected' : ''}" data-tid="${t.id}">
                ${canAssign ? `
                <button type="button" class="swipe-del-btn" data-action="swipe-del-teacher" data-id="${t.id}">
                    ${trashSvg}
                    <span>${esc(tr('delete_btn'))}</span>
                </button>` : ''}
                <div class="teacher-cell" ${canAssign ? 'data-swipeable="1" data-selectable="1" data-scope="teachers"' : ''} data-action="open-teacher" data-id="${t.id}">
                    <div class="stream-row">
                        ${inTeacherBulk ? `<div class="bulk-check">${sel ? checkSvg : ''}</div>` : ''}
                        <div class="stream-body">
                            <div class="row-start">
                                <div>
                                    <div class="t-md" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                        <span>${esc(t.short_name)}</span>
                                        ${badgeHtml}
                                    </div>
                                    <div class="t-sm muted">${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))}</div>
                                </div>
                                <div style="text-align:right;" class="num">
                                    <span class="t-md fw-7" style="color:${color};">${fmt(t.year)}</span>
                                    <span class="t-xs muted"> / ${fmt(t.target)} ${esc(tr('cr'))}</span>
                                </div>
                            </div>
                            <div class="meter"><span style="width:${Math.min(100, t.percent)}%;background:${color};"></span></div>
                            <div class="row-between t-xs muted num">
                                <span>I: ${fmt(t.sem1)} · II: ${fmt(t.sem2)} ${esc(tr('cr'))}</span>
                                <span class="fw-6" style="color:${color};">${t.percent}% (${t.free >= 0 ? '+' : ''}${fmt(t.free)}) ›</span>
                            </div>
                        </div>
                    </div>
                </div>
            </article>`;
        }).join('')}</div>`;
    }

    function renderBalanceDashboard() {
        const staff = state.teachers.filter((t) => !t.is_vacancy);
        const totalCr = state.streams.reduce((a, s) => a + s.credits, 0);
        const assignedCr = state.streams.reduce(
            (a, s) => a + s.allocations.reduce((x, al) => x + Number(al.credits || 0), 0), 0);
        const pct = totalCr ? Math.min(100, Math.round((assignedCr / totalCr) * 100)) : 0;
        const normCnt = staff.filter((t) => t.status !== 'overload' && t.status !== 'underload').length;
        const imbalanceCnt = staff.filter((t) => t.status === 'overload' || t.status === 'underload').length;
        const vacCnt = state.teachers.filter((t) => t.is_vacancy && !t.is_pool).length;
        const R = 27, C = 2 * Math.PI * R;
        const ringColor = pct >= 95 ? 'var(--ok)' : (pct >= 70 ? 'var(--warn)' : 'var(--err)');
        const title = pct >= 100 ? tr('bal_closed') : tr('bal_assigned_title');
        const sub = `${fmt(assignedCr)} / ${fmt(totalCr)} ${tr('cr')} · ${imbalanceCnt ? `${imbalanceCnt} ${tr('bal_imbalance_sub')}` : tr('bal_balanced_sub')}`;

        return `
        <div class="dash-card">
            <div class="dash-top">
                <div class="dash-ring">
                    <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
                        <circle cx="34" cy="34" r="${R}" class="ring-bg"/>
                        <circle cx="34" cy="34" r="${R}" class="ring-fg" stroke="${ringColor}"
                            stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}"
                            style="--ring-c:${C.toFixed(1)}"/>
                    </svg>
                    <div class="ring-val num">${pct}%</div>
                </div>
                <div class="dash-info">
                    <div class="t-lg">${esc(title)}</div>
                    <div class="t-sm muted num">${esc(sub)}</div>
                </div>
            </div>
            <div class="dash-stats num">
                <button type="button" class="dash-stat" data-action="goto-teachers-filter" data-val="staff">
                    <div class="dash-stat-val">${normCnt}</div>
                    <div class="dash-stat-lbl">${esc(tr('bal_norm'))}</div>
                </button>
                <button type="button" class="dash-stat" data-action="bal-tab" data-val="attn">
                    <div class="dash-stat-val ${imbalanceCnt ? 'c-warn' : ''}">${imbalanceCnt}</div>
                    <div class="dash-stat-lbl">${esc(tr('bal_imbalance'))}</div>
                </button>
                <button type="button" class="dash-stat" data-action="goto-teachers-filter" data-val="vacancy">
                    <div class="dash-stat-val">${vacCnt}</div>
                    <div class="dash-stat-lbl">${esc(tr('bal_vac'))}</div>
                </button>
            </div>
        </div>`;
    }

    function renderBalanceAttention() {
        const bad = state.teachers
            .filter((t) => !t.is_vacancy && (t.status === 'underload' || t.status === 'overload'))
            .sort((a, b) => Math.abs(b.free) - Math.abs(a.free));
        const unassigned = state.streams.filter((s) => s.status === 'free').length;

        const unassignedRow = unassigned ? `
            <div class="card tap row-between" data-action="goto-free-streams">
                <div>
                    <div class="t-md">${esc(tr('bal_unassigned_streams'))}</div>
                    <div class="t-xs muted">${esc(tr('bal_open_list'))}</div>
                </div>
                <span class="pill pill-free num">${unassigned}</span>
            </div>` : '';

        if (!bad.length && !unassigned) {
            return `<div class="empty-state">${esc(tr('bal_empty'))}</div>`;
        }
        const rows = bad.map((t) => {
            const over = t.status === 'overload';
            const color = over ? 'var(--err)' : 'var(--warn)';
            return `
            <div class="card tap" data-action="open-teacher" data-id="${t.id}">
                <div class="row-between">
                    <div class="t-md">${esc(t.short_name)}</div>
                    <span class="t-md fw-7 num" style="color:${color};">${t.free >= 0 ? '+' : ''}${fmt(t.free)} ${esc(tr('cr'))}</span>
                </div>
                <div class="meter"><span style="width:${Math.min(100, t.percent)}%;background:${color};"></span></div>
                <div class="row-between t-xs muted num">
                    <span>${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))}</span>
                    <span style="color:${color};font-weight:600;">${t.percent}% ›</span>
                </div>
            </div>`;
        }).join('');
        return unassignedRow + rows;
    }

    function renderBalanceView() {
        const imbalanceCnt = state.teachers.filter((t) => !t.is_vacancy && (t.status === 'overload' || t.status === 'underload')).length;
        const seg = `
        <div class="segmented has-thumb" data-seg-key="balance">
            <span class="seg-thumb" aria-hidden="true"></span>
            <button class="${state.balTab === 'recs' ? 'active' : ''}" data-action="bal-tab" data-val="recs">
                ${esc(tr('bal_tab_recs'))}${state.suggestions.length ? ` (${state.suggestions.length})` : ''}
            </button>
            <button class="${state.balTab === 'attn' ? 'active' : ''}" data-action="bal-tab" data-val="attn">
                ${esc(tr('bal_tab_attn'))}${imbalanceCnt ? ` (${imbalanceCnt})` : ''}
            </button>
        </div>`;
        const kpi = renderBalanceDashboard() + seg;
        let body = '';
        if (state.balTab === 'attn') {
            body = renderBalanceAttention();
        } else if (!state.suggestions.length) {
            body = `<div class="empty-state">${esc(tr('bal_empty'))}</div>`;
        } else {
            const headerStrip = `
            <div class="section-bar">
                <span class="num">${esc(tr('bal_recs_count'))}: ${state.suggestions.length}</span>
                <button class="link-btn" data-action="apply-all-plan">${esc(tr('bal_apply_all_short'))}</button>
            </div>`;

            const cards = state.suggestions.map((sg, idx) => {
                const s = sg.stream;
                const c = sg.candidate;
                const ft = sg.from_teacher;
                const fromHtml = ft
                    ? `<span class="${ft.status === 'overload' ? 'c-warn' : 'muted'}">${esc(ft.short_name)} (${ft.percent}%)</span> → `
                    : `<span class="c-warn">${esc(tr('unassigned'))}</span> → `;
                const why = (c.reasons || []).map(reasonText).filter(Boolean).join(' · ');
                const candBefore = `${fmt(c.year)} ${esc(tr('cr'))} (${c.percent ?? Math.round((c.year / (c.target || 1)) * 100)}%)`;
                const candAfter = `${fmt(c.after_year ?? (c.year + sg.credits))} ${esc(tr('cr'))} (${c.after_percent ?? Math.round(((c.year + sg.credits) / (c.target || 1)) * 100)}%)`;
                const donorRow = ft ? `
                    <div class="bal-effect-row num">
                        <span class="muted">${esc(ft.short_name)}</span>
                        <span>${fmt(ft.year)} (${ft.percent}%) → <strong class="c-ok">${fmt(ft.after_year ?? (ft.year - sg.credits))} (${ft.after_percent ?? Math.round(((ft.year - sg.credits) / (ft.target || 1)) * 100)}%)</strong></span>
                    </div>` : '';
                return `
                <article class="card">
                    <div class="stream-head">
                        <div class="stream-title">${esc(s.discipline)}</div>
                        <span class="t-xs muted num">${c.score}%</span>
                    </div>
                    <div class="stream-groups">${esc(s.groups)} · ${fmt(sg.credits)} ${esc(tr('cr'))} · ${s.semester} ${esc(tr('sem'))}</div>
                    <div class="t-sm" style="margin:8px 0 4px;">
                        ${fromHtml}<strong>${esc(c.short_name)}</strong>
                        <span class="muted t-xs num">(+${fmt(c.free)})</span>
                    </div>
                    <div class="bal-effect">
                        ${donorRow}
                        <div class="bal-effect-row num">
                            <span class="muted">${esc(c.short_name)}</span>
                            <span>${candBefore} → <strong class="c-accent">${candAfter}</strong></span>
                        </div>
                    </div>
                    ${why ? `<div class="why-line t-xs">${esc(why)}</div>` : ''}
                    <button class="btn btn-soft btn-block" data-action="apply-one-sug" data-idx="${idx}">
                        ${esc(tr('bal_transfer_short'))} ${fmt(sg.credits)} ${esc(tr('cr'))} → ${esc(c.short_name)}
                    </button>
                </article>`;
            }).join('');
            body = headerStrip + cards;
        }

        return `${kpi}<div id="balanceTabBody">${body}</div>`;
    }

    function renderHubView() {
        const isAdmin = state.user.role === 'admin';
        const profileHero = renderProfileHero();
        const seg = isAdmin ? `
            <div class="segmented has-thumb" data-seg-key="hub">
                <span class="seg-thumb" aria-hidden="true"></span>
                <button class="${state.hubTab === 'inbox' ? 'active' : ''}" data-action="hub-tab" data-val="inbox">
                    ${esc(tr('hub_inbox'))}${state.inboxPending ? ` (${state.inboxPending})` : ''}
                </button>
                <button class="${state.hubTab === 'reports' ? 'active' : ''}" data-action="hub-tab" data-val="reports">${esc(tr('hub_reports'))}</button>
                <button class="${state.hubTab === 'access' ? 'active' : ''}" data-action="hub-tab" data-val="access">${esc(tr('hub_access'))}</button>
            </div>` : '';

        const pane = (!isAdmin || state.hubTab === 'reports')
            ? renderReportsPane()
            : (state.hubTab === 'inbox' ? renderInboxPane() : renderAccessPane());
        return `${profileHero}${seg}<div id="hubTabBody">${pane}</div>`;
    }

    function renderReportsPane() {
        const gsheetsUrl = `/api/tma/export/gsheets?dl_token=${encodeURIComponent(state.dlToken)}&lang=${state.lang}`;
        const staffOnly = state.teachers.filter((t) => !t.is_vacancy);
        const isAdmin = state.user?.role === 'admin';
        const docSvg = icon('fileText', 20, 'ios-row-icon', 1.9);
        const tblSvg = icon('table', 20, 'ios-row-icon', 1.9);
        const upSvg = icon('upload', 20, 'ios-row-icon', 1.9);

        return `
        <div class="ios-group-head">${esc(tr('docs_summary_title'))}</div>
        <div class="ios-group">
            ${isAdmin ? `
            <button type="button" class="ios-row" data-action="open-import-sheet">
                ${upSvg}
                <div class="ios-row-body">
                    <div class="ios-row-title">${esc(tr('import_title'))}</div>
                    <div class="ios-row-sub">.xlsx, .csv · авто-создание ППС и потоков</div>
                </div>
                <span class="ios-chev">›</span>
            </button>` : ''}
            <button type="button" class="ios-row" data-action="preview-form3">
                ${docSvg}
                <div class="ios-row-body">
                    <div class="ios-row-title">${esc(tr('open_f3_a4'))}</div>
                    <div class="ios-row-sub">${esc(tr('docs_f3_sub'))}</div>
                </div>
                <span class="ios-chev">›</span>
            </button>
            <button type="button" class="ios-row" data-action="ext-download" data-url="${esc(gsheetsUrl)}" data-fn="uniload_google_sheets.csv">
                ${tblSvg}
                <div class="ios-row-body">
                    <div class="ios-row-title">${esc(tr('exp_gsheets'))}</div>
                    <div class="ios-row-sub">${esc(tr('docs_csv_sub'))}</div>
                </div>
                <span class="ios-chev">›</span>
            </button>
        </div>
        <div class="ios-group-head">
            <span>${esc(tr('f2_list_title'))}</span>
            <span class="num">${staffOnly.length}</span>
        </div>
        <div class="ios-group">
            ${staffOnly.map((t) => `
                <button type="button" class="ios-row" data-action="preview-form2" data-id="${t.id}">
                    <div class="ios-row-body">
                        <div class="ios-row-title">${esc(t.short_name)}</div>
                        <div class="ios-row-sub">${esc(t.position)} · ${t.rate} ${esc(tr('rate_short'))}</div>
                    </div>
                    <span class="ios-chev">›</span>
                </button>`).join('')}
        </div>`;
    }

    function renderInboxPane() {
        if (!state.inboxItems) { loadInbox(); return renderListSkeleton(3, 'stream'); }
        if (!state.inboxItems.length) return `<div class="empty-state">${esc(tr('inbox_empty'))}</div>`;
        return state.inboxItems.map((r) => {
            const isComment = r.request_type === 'comment';
            const isChange = r.request_type === 'request_change';
            let stLbl, pillCls;
            if (isComment) {
                if (r.status === 'read' || r.status === 'approved') {
                    stLbl = tr('comment_status_read');
                    pillCls = 'pill-ok';
                } else if (r.status === 'rejected') {
                    stLbl = tr('status_rejected');
                    pillCls = 'pill-free';
                } else {
                    stLbl = tr('comment_status_new');
                    pillCls = 'pill-vac';
                }
            } else {
                stLbl = r.status === 'approved' ? tr('status_approved')
                    : (r.status === 'rejected' ? tr('status_rejected') : tr('status_pending'));
                pillCls = r.status === 'approved' ? 'pill-ok' : (r.status === 'rejected' ? 'pill-free' : 'pill-vac');
            }

            let changeBadgeHtml = '';
            if (isChange) {
                let actText = tr('req_change_badge');
                if (r.action_kind === 'drop') actText = tr('req_action_drop');
                else if (r.action_kind === 'reduce') actText = `${tr('req_action_reduce')} → ${fmt(r.requested_credits)} ${tr('cr')}`;
                else if (r.action_kind === 'transfer') actText = tr('req_action_transfer');
                changeBadgeHtml = `<div style="margin-top:5px;"><span class="pill pill-lec">${esc(actText)}</span></div>`;
            }

            const tgBtn = r.username ? `
                <a class="btn btn-ghost btn-sm" style="flex:1;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;" href="https://t.me/${esc(r.username)}" target="_blank">
                    ${icon('send', 12, '', 2.1)}
                    <span>${esc(tr('comment_open_tg'))}</span>
                </a>` : '';

            let actionsHtml = '';
            if (r.status === 'pending') {
                if (isChange) {
                    actionsHtml = `
                    <div style="display:flex;gap:8px;margin-top:10px;">
                        <button class="btn btn-primary btn-sm" style="flex:1;" data-action="apply-inbox-req" data-id="${r.id}">${esc(tr('req_apply_btn'))}</button>
                        <button class="btn btn-danger btn-sm" data-action="resolve-req" data-id="${r.id}" data-status="rejected">${esc(tr('req_reject'))}</button>
                    </div>`;
                } else if (isComment) {
                    actionsHtml = `
                    <div style="display:flex;gap:8px;margin-top:10px;">
                        <button class="btn btn-soft btn-sm" style="flex:1;" data-action="resolve-req" data-id="${r.id}" data-status="read">
                            ✓ ${esc(tr('comment_mark_read'))}
                        </button>
                        ${tgBtn}
                    </div>`;
                } else {
                    actionsHtml = `
                    <div style="display:flex;gap:8px;margin-top:10px;">
                        <button class="btn btn-ok btn-sm" style="flex:1;" data-action="resolve-req" data-id="${r.id}" data-status="approved">${esc(tr('req_approve'))}</button>
                        <button class="btn btn-danger btn-sm" style="flex:1;" data-action="resolve-req" data-id="${r.id}" data-status="rejected">${esc(tr('req_reject'))}</button>
                    </div>`;
                }
            } else if (isComment && tgBtn) {
                actionsHtml = `<div style="display:flex;gap:8px;margin-top:10px;">${tgBtn}</div>`;
            }

            return `
            <article class="card">
                <div class="stream-head">
                    <div class="t-md fw-6">
                        ${esc(r.short_name)}
                        ${isComment ? `<span class="t-xs muted" style="font-weight:normal;"> · ${esc(tr('comment_badge'))}</span>` : ''}
                        ${isChange ? `<span class="t-xs c-accent" style="font-weight:600;"> · ${esc(tr('req_change_badge'))}</span>` : ''}
                    </div>
                    <span class="pill ${pillCls}">${esc(stLbl)}</span>
                </div>
                ${r.discipline ? `<div class="t-xs muted" style="margin-top:3px;">${esc(r.discipline)} (${esc(r.groups || '')})</div>` : ''}
                ${changeBadgeHtml}
                ${r.message && r.message !== 'OK' ? `<div class="t-sm" style="margin-top:6px;background:rgba(128,128,136,0.08);padding:8px 10px;border-radius:8px;">${esc(r.message)}</div>` : ''}
                ${actionsHtml}
            </article>`;
        }).join('');
    }

    function renderAccessPane() {
        if (!state.usersList) { loadUsers(); return renderListSkeleton(4, 'user'); }
        const plusSvg = icon('plus', 18, '', 2.3);
        const headBar = `
            <div class="section-bar">
                <div class="section-left">
                    <span class="num">${esc(tr('teachers_found'))}: <strong>${state.usersList.length}</strong></span>
                </div>
                <button type="button" class="sec-icon-btn" data-action="open-user-form" aria-label="${esc(tr('add_user'))}">
                    ${plusSvg}
                </button>
            </div>`;

        const tgSvg = icon('send', 15, '', 2.1);
        const trashSvg = icon('trash', 14, '', 2);

        return headBar + state.usersList.map((u) => {
            const cleanName = (u.teacher_short_name || u.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
            const canDel = u.id !== state.user.id;

            return `
            <article class="swipe-card" data-uid="${u.id}">
                ${canDel ? `
                <button class="swipe-del-btn" data-action="del-user" data-id="${u.id}">
                    ${trashSvg}
                    <span>${esc(tr('delete_btn'))}</span>
                </button>` : ''}
                <div class="user-cell" ${canDel ? 'data-swipeable="1"' : ''}>
                    <div class="avatar-sm">
                        ${esc(getInitials(cleanName))}
                        <span class="avatar-dot ${u.linked ? 'online' : ''}"></span>
                    </div>
                    <div class="user-info">
                        <div class="user-title">${esc(cleanName)}</div>
                        <div class="user-sub">
                            <button type="button" class="role-mini" data-action="pick-user-role" data-uid="${u.id}" data-role="${esc(u.role)}">
                                ${esc(roleName(u.role))}
                            </button>
                            ${u.linked && u.username ? `<span>@${esc(u.username)}</span>` : ''}
                        </div>
                    </div>
                    <div class="user-actions">
                        ${!u.linked ? `
                            <button type="button" class="btn-invite sec-icon-btn" data-action="share-invite" data-link="${esc(u.invite_link)}" data-name="${esc(cleanName)}" aria-label="${esc(tr('share_tg'))}" title="${esc(tr('share_tg'))}">
                                ${tgSvg}
                            </button>
                        ` : (canDel ? `
                            <button class="btn btn-ghost btn-xs" data-action="unlink-user" data-id="${u.id}">${esc(tr('unlink_btn'))}</button>
                        ` : '')}
                    </div>
                </div>
            </article>`;
        }).join('');
    }

    function renderTeacherHomeScreen() {
        const h = state.home;
        const profileHero = renderProfileHero();
        if (!h) return profileHero + `<div class="empty-state">${esc(tr('nothing_found'))}</div>`;
        const t = h.teacher;
        const isOver = t.year > t.target + 0.05;
        const color = isOver ? 'var(--err)' : (t.status === 'underload' ? 'var(--warn)' : 'var(--ok)');
        const excessCr = Math.max(0, Math.round((t.year - t.target) * 10) / 10);

        const overloadBanner = isOver ? `
            <div class="overload-banner">
                <div class="overload-banner-title">${esc(tr('req_overload_banner_title'))} (+${fmt(excessCr)} ${esc(tr('cr'))})</div>
                <div class="overload-banner-desc">${esc(tr('req_overload_banner_desc'))}</div>
            </div>` : '';

        const semWarnHtml = (t.sem1_warn || t.sem2_warn) ? `
            <div style="margin-top:6px;">
                <span class="sem-warn-pill">⚠ ${esc(tr('sem_skew_warn'))} (${t.sem1_warn ? 'I' : ''}${t.sem1_warn && t.sem2_warn ? ', ' : ''}${t.sem2_warn ? 'II' : ''} ${esc(tr('sem'))})</span>
            </div>` : '';

        const courses = h.streams.map((s) => `
            <article class="card">
                <div class="stream-head">
                    <div class="stream-title">${esc(s.discipline)}</div>
                    <span class="pill ${s.with_lecture ? 'pill-lec' : 'pill-lab'}">${esc(s.with_lecture ? tr('lec_badge') : tr('lab_badge'))}</span>
                </div>
                <div class="meta-line">
                    <span class="meta-tag">${esc(s.groups)}</span>
                    <span class="num"><strong>${fmt(s.my_credits)}</strong> ${esc(tr('cr'))} (${s.my_hours} ${esc(tr('hr'))})</span>
                    <span>· ${s.semester} ${esc(tr('sem'))}</span>
                </div>
                <div class="course-footer-row">
                    <span class="t-xs muted">${s.is_split ? `${fmt(s.my_credits)} / ${fmt(s.credits)} ${esc(tr('cr'))}` : ''}</span>
                    <button type="button" class="btn btn-soft btn-xs" data-action="open-request-change" data-id="${s.id}">
                        ${esc(tr('req_change_btn'))}
                    </button>
                </div>
            </article>`).join('');

        const myRequests = (h.requests || []).filter((x) => x.request_type === 'comment' || x.request_type === 'request_change');
        const myRequestsHtml = myRequests.length ? `
            <div class="section-bar" style="margin-top:14px;"><span>${esc(tr('my_notes_title'))}</span></div>
            ${myRequests.slice(0, 8).map((r) => {
                const isRead = r.status === 'read' || r.status === 'approved';
                const isRej = r.status === 'rejected';
                const st = isRej ? tr('status_rejected') : (isRead ? (r.request_type === 'request_change' ? tr('status_approved') : tr('note_status_read')) : tr('note_status_pending'));
                const pillCls = isRej ? 'pill-free' : (isRead ? 'pill-ok' : 'pill-vac');
                let actLbl = '';
                if (r.request_type === 'request_change') {
                    if (r.action_kind === 'drop') actLbl = tr('req_action_drop');
                    else if (r.action_kind === 'reduce') actLbl = `${tr('req_action_reduce')} → ${fmt(r.requested_credits)} ${tr('cr')}`;
                    else if (r.action_kind === 'transfer') actLbl = tr('req_action_transfer');
                }
                return `
                <div class="card" style="padding:10px 12px;margin-bottom:8px;">
                    <div class="row-between" style="margin-bottom:4px;">
                        <span class="t-xs muted">${esc(r.created_at || '')}</span>
                        <span class="pill ${pillCls}">${esc(st)}</span>
                    </div>
                    ${r.discipline ? `<div class="t-xs fw-6" style="margin-bottom:2px;">${esc(r.discipline)}${actLbl ? ` · <span class="c-accent">${esc(actLbl)}</span>` : ''}</div>` : ''}
                    ${r.message && r.message !== 'OK' ? `<div class="t-sm">${esc(r.message)}</div>` : ''}
                </div>`;
            }).join('')}` : '';

        const editSvg = icon('pencil', 15, '', 2.1);
        return profileHero + overloadBanner + `
        <div class="hero-card num">
            <div class="row-between">
                <div class="t-lg">${esc(t.full_name)}</div>
                <span class="pill ${h.confirmed_at ? 'pill-ok' : 'pill-vac'}">${esc(h.confirmed_at ? tr('status_approved') : tr('status_pending'))}</span>
            </div>
            <div class="t-sm muted" style="margin-top:2px;">${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))}</div>
            <div class="meter" style="margin:11px 0 6px;"><span style="width:${Math.min(100, t.percent)}%;background:${color};"></span></div>
            <div class="row-between t-sm">
                <span>I: ${fmt(t.sem1)} · II: ${fmt(t.sem2)} ${esc(tr('cr'))}</span>
                <strong style="color:${color};">${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (${t.hours} ${esc(tr('hr'))})</strong>
            </div>
            ${semWarnHtml}
            <button class="btn ${h.confirmed_at ? 'btn-ghost' : 'btn-ok'} btn-block" style="margin-top:12px;" data-action="confirm-my-load">
                ${esc(h.confirmed_at ? tr('my_confirmed') : tr('my_confirm_btn'))}
            </button>
        </div>
        <div class="card" style="margin-bottom:12px;">
            <div class="row-between" style="margin-bottom:6px;">
                <span class="t-xs fw-7 muted" style="text-transform:uppercase;">${esc(tr('my_profile_title'))}</span>
                <button type="button" class="sec-icon-btn profile-edit-btn" data-action="open-my-profile-edit" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>
            </div>
            <div class="t-md fw-6" style="margin-bottom:2px;">${esc(t.full_name)}</div>
            <div class="t-sm muted" style="margin-bottom:6px;">
                ${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))} (${fmt(t.target)} ${esc(tr('cr'))})
            </div>
            ${t.competencies ? `
                <div class="t-xs muted" style="margin-top:4px;">
                    <span class="fw-6">${esc(tr('lbl_comp'))}:</span> ${esc(t.competencies)}
                </div>` : `
                <div class="t-xs muted" style="margin-top:4px;font-style:italic;">
                    ${esc(tr('comp_empty_hint'))}
                </div>`}
        </div>
        <div style="display:flex;gap:8px;margin-bottom:14px;">
            <button class="btn btn-soft" style="flex:1;" data-action="open-my-profile-edit">${esc(tr('edit_my_profile_btn'))}</button>
            <button class="btn btn-ghost" style="flex:1;" data-action="open-note-sheet">${esc(tr('my_note_btn'))}</button>
            <button class="btn btn-ghost" data-action="preview-form2" data-id="${t.id}">${esc(tr('open_f2_a4'))}</button>
        </div>
        <div class="section-bar"><span>${esc(tr('my_courses'))}: ${h.streams.length}</span></div>
        ${courses || `<div class="empty-state">${esc(tr('teacher_no_streams'))}</div>`}
        ${myRequestsHtml}`;
    }

    function renderUnlinkedScreen() {
        const info = state.unlinkedInfo || {};
        const defName = (info.first_name || info.username || '').trim();
        const roleTab = state.onbTab || 'teacher';
        const mode = state.onbMode || 'clean';

        const keySvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>`;
        const deptSvg = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4"/></svg>`;

        const headerHtml = `
        <div class="onb-header">
            <div class="onb-brand-wrap">
                <div class="onb-brand">UniLoad</div>
                <div class="onb-subtitle">${esc(tr('onb_subtitle'))}</div>
            </div>
            ${renderLangSwitch()}
        </div>
        <div class="segmented" style="margin-bottom:18px;">
            <button type="button" class="${roleTab === 'teacher' ? 'active' : ''}" data-action="onb-tab" data-val="teacher">
                ${esc(tr('onb_role_teacher'))}
            </button>
            <button type="button" class="${roleTab === 'head' ? 'active' : ''}" data-action="onb-tab" data-val="head">
                ${esc(tr('onb_role_head'))}
            </button>
        </div>`;

        if (roleTab === 'teacher') {
            return headerHtml + `
            <div class="card onb-card">
                <div class="onb-card-head">
                    <span class="onb-card-icon">${keySvg}</span>
                    <div>
                        <div class="onb-card-title">${esc(tr('unlinked_title'))}</div>
                        <div class="onb-card-desc">${esc(tr('unlinked_desc'))}</div>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('onb_invite_lbl'))}</label>
                    <input id="inviteCodeInput" class="field-input" placeholder="${esc(tr('invite_ph'))}">
                </div>
                <button type="button" class="btn btn-primary btn-block btn-lg" data-action="redeem-invite">${esc(tr('invite_btn'))}</button>
                <div class="onb-hint">${esc(tr('invite_hint'))}</div>
            </div>`;
        }

        return headerHtml + `
        <div class="card onb-card">
            <div class="onb-card-head">
                <span class="onb-card-icon">${deptSvg}</span>
                <div>
                    <div class="onb-card-title">${esc(tr('setup_box_title'))}</div>
                    <div class="onb-card-desc">${esc(tr('setup_box_desc'))}</div>
                </div>
            </div>
            <div class="form-group">
                <label class="form-lbl">${esc(tr('onb_fio_lbl'))}</label>
                <input id="setupFioInput" class="field-input" value="${esc(defName)}" placeholder="${esc(tr('setup_fio_ph'))}">
            </div>
            <div class="form-group">
                <label class="form-lbl">${esc(tr('onb_dept_lbl'))}</label>
                <input id="setupDeptInput" class="field-input" placeholder="${esc(tr('setup_dept_ph'))}">
            </div>
            <div class="form-group">
                <label class="form-lbl">${esc(tr('onb_mode_lbl'))}</label>
                <div class="onb-mode-grid">
                    <button type="button" class="onb-mode-opt ${mode === 'clean' ? 'active' : ''}" data-action="onb-mode" data-val="clean">
                        <span class="onb-radio"></span>
                        <div class="onb-mode-body">
                            <div class="onb-mode-title">${esc(tr('onb_mode_clean'))}</div>
                            <div class="onb-mode-desc">${esc(tr('onb_mode_clean_sub'))}</div>
                        </div>
                    </button>
                    <button type="button" class="onb-mode-opt ${mode === 'demo' ? 'active' : ''}" data-action="onb-mode" data-val="demo">
                        <span class="onb-radio"></span>
                        <div class="onb-mode-body">
                            <div class="onb-mode-title">${esc(tr('onb_mode_demo'))}</div>
                            <div class="onb-mode-desc">${esc(tr('onb_mode_demo_sub'))}</div>
                        </div>
                    </button>
                </div>
            </div>
            <button type="button" class="btn btn-primary btn-block btn-lg" data-action="setup-workspace">${esc(tr('setup_start_btn'))}</button>
            ${info.setup_available ? `
                <button type="button" class="onb-demo-link" data-action="claim-admin">
                    ${esc(tr('claim_admin_btn'))}
                </button>` : ''}
        </div>`;
    }

    function renderDevLoginScreen() {
        if (!state.devUsers.length) {
            return `<div class="card">Откройте приложение через Telegram.</div>`;
        }
        return `
        <div class="card" style="margin-bottom:12px;">
            <div class="t-lg" style="margin-bottom:4px;">${esc(tr('dev_title'))}</div>
            <div class="t-sm muted">${esc(tr('dev_desc'))}</div>
        </div>` + state.devUsers.map((u) => `
        <div class="card tap row-between" data-action="dev-pick" data-id="${u.id}">
            <div>
                <div class="t-md">${esc(u.full_name)}</div>
                <div class="t-xs muted">${esc(roleName(u.role, true))}</div>
            </div>
            <span class="c-accent fw-6 t-sm">→</span>
        </div>`).join('');
    }

    function renderTabBar() {
        const nav = document.getElementById('bottomTabBar');
        if (state.authStatus !== 'ok' || !state.perms.has('view_all')) {
            nav.style.display = 'none';
            return;
        }
        nav.style.display = 'flex';
        const isAdmin = state.user.role === 'admin';
        const avatarIcon = getMyAvatarHtml('tab-avatar');
        const tabs = isAdmin ? [
            ['streams', tr('tab_streams'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`],
            ['teachers', tr('tab_teachers'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M16 14.5c2.5.3 4.5 1.8 4.5 4.5"/></svg>`],
            ['balance', tr('tab_balance'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`, state.suggestions.length],
            ['hub', tr('tab_hub'), avatarIcon, state.inboxPending],
        ] : [
            ['streams', tr('tab_streams'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`],
            ['teachers', tr('tab_teachers'), `<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5"/></svg>`],
            ['reports', tr('tab_reports'), avatarIcon],
        ];
        nav.innerHTML = tabs.map(([id, lbl, icon, badge]) => `
            <button class="tab-btn ${state.tab === id ? 'active' : ''}" data-action="switch-tab" data-tab="${id}">
                ${icon}
                <span>${esc(lbl)}</span>
                ${badge ? `<span class="tab-badge num">${badge}</span>` : ''}
            </button>`).join('');
    }

    function renderBulkBar() {
        const bar = document.getElementById('bulkActionBar');
        if (!state.bulkMode || !state.bulkScope || !state.bulkIds.size) {
            bar.classList.remove('visible', 'over-sheet');
            delete bar.dataset.scope;
            return;
        }
        const cnt = state.bulkIds.size;
        const isSheetScope = state.bulkScope === 'teacher-streams';
        bar.dataset.scope = state.bulkScope;
        bar.classList.toggle('over-sheet', isSheetScope);

        const trashSvg = icon('trash', 17, '', 2);
        const xSvg = icon('x', 16, '', 2.3);

        let actionBtns = '';
        if (state.bulkScope === 'streams') {
            actionBtns = `
                <button type="button" class="btn btn-primary btn-sm" data-action="open-bulk-sheet">${esc(tr('bulk_assign_btn'))}</button>
                <button type="button" class="bulk-icon-btn danger" data-action="bulk-delete-streams" aria-label="${esc(tr('delete_btn'))}">${trashSvg}</button>`;
        } else if (state.bulkScope === 'teachers') {
            actionBtns = `
                <button type="button" class="bulk-icon-btn danger" data-action="bulk-delete-teachers" aria-label="${esc(tr('delete_btn'))}">${trashSvg}</button>`;
        } else if (state.bulkScope === 'teacher-streams') {
            actionBtns = `
                <button type="button" class="bulk-icon-btn danger" data-action="bulk-unassign-streams" aria-label="${esc(tr('unassign_btn'))}">${trashSvg}</button>`;
        }

        bar.innerHTML = `
            <div class="num t-sm fw-6 bulk-bar-label">
                ${esc(tr('bulk_selected_cnt'))}: <span class="c-accent">${cnt}</span>
            </div>
            <div class="bulk-bar-actions">
                ${actionBtns}
                <button type="button" class="bulk-icon-btn" data-action="cancel-bulk" aria-label="${esc(tr('cancel_btn'))}">${xSvg}</button>
            </div>`;
        bar.classList.add('visible');
    }

        Object.assign(T, {
            renderAll,
            renderHeader,
            renderMain,
            renderTabBar,
            renderBulkBar,
            filteredStreams,
            filteredTeachers,
            getInitials,
            getMyAvatarHtml,
        });
    };
})();
