/* UniLoad TMA — Bottom Sheets, BackButton Stack, A4 Preview & iOS Confirm */
(() => {
    'use strict';
    window.TMA = window.TMA || {};

    window.TMA.initSheets = function initSheets(T) {
        const { tg, state, tr, roleName, esc, fmt, api, icon, attachAutoAnimate, patchAnimatedList, positionSegThumb, syncSegThumbs } = T;
        const exitBulkMode = (...a) => T.exitBulkMode(...a);
        const syncBottomDock = () => T.syncBottomDock?.();

    function showIosConfirm(message, confirmLabel) {
        return new Promise((resolve) => {
            let el = document.getElementById('iosConfirmBackdrop');
            if (!el) {
                el = document.createElement('div');
                el.id = 'iosConfirmBackdrop';
                el.className = 'ios-confirm-backdrop';
                document.body.appendChild(el);
            }
            el.innerHTML = `
                <div class="ios-confirm-card" role="alertdialog" aria-modal="true">
                    <div class="ios-confirm-text">${esc(message)}</div>
                    <div class="ios-confirm-actions">
                        <button type="button" class="ios-confirm-del" data-ios-confirm="1">${esc(confirmLabel)}</button>
                        <button type="button" class="ios-confirm-cancel" data-ios-confirm="0">${esc(tr('cancel_btn'))}</button>
                    </div>
                </div>`;
            const finish = (ok) => {
                el.classList.remove('open');
                el.removeEventListener('click', onClick);
                resolve(ok);
            };
            const onClick = (ev) => {
                const btn = ev.target.closest('[data-ios-confirm]');
                if (btn) {
                    ev.stopPropagation();
                    finish(btn.dataset.iosConfirm === '1');
                } else if (ev.target === el) {
                    finish(false);
                }
            };
            el.addEventListener('click', onClick);
            requestAnimationFrame(() => el.classList.add('open'));
        });
    }


    function showOverCapDialog(params = {}) {
        return new Promise((resolve) => {
            let el = document.getElementById('iosConfirmBackdrop');
            if (!el) {
                el = document.createElement('div');
                el.id = 'iosConfirmBackdrop';
                el.className = 'ios-confirm-backdrop';
                document.body.appendChild(el);
            }
            const name = params.teacher_name || '';
            const cur = fmt(params.current);
            const tgt = fmt(params.target);
            const after = fmt(params.after_year);
            const afterPct = params.after_percent || 0;
            const fitCr = fmt(params.fit_credits || 0);
            const msg = state.lang === 'kk'
                ? `${name}: ${cur}/${tgt} кред. Толық тағайындасаңыз ${after}/${tgt} кред (${afterPct}%) болады — нормадан асады.`
                : `${name}: сейчас ${cur}/${tgt} кред. Полное назначение даст ${after}/${tgt} кред (${afterPct}%) — переизбыток сверх нормы.`;

            el.innerHTML = `
                <div class="ios-confirm-card" role="alertdialog" aria-modal="true">
                    <div class="t-md fw-7" style="margin-bottom:6px;">${esc(tr('over_cap_title'))}</div>
                    <div class="ios-confirm-text" style="margin-bottom:14px;">${esc(msg)}</div>
                    <div class="ios-confirm-actions">
                        ${params.can_fit ? `
                            <button type="button" class="ios-confirm-primary" data-overcap="fit">
                                ${esc(tr('over_cap_fit_btn'))} (+${esc(fitCr)} ${esc(tr('cr'))})
                            </button>` : ''}
                        <button type="button" class="ios-confirm-del" data-overcap="force">
                            ${esc(tr('over_cap_force_btn'))} (${afterPct}%)
                        </button>
                        <button type="button" class="ios-confirm-cancel" data-overcap="cancel">
                            ${esc(tr('cancel_btn'))}
                        </button>
                    </div>
                </div>`;
            const finish = (choice) => {
                el.classList.remove('open');
                el.removeEventListener('click', onClick);
                resolve(choice);
            };
            const onClick = (ev) => {
                const btn = ev.target.closest('[data-overcap]');
                if (btn) {
                    ev.stopPropagation();
                    const v = btn.dataset.overcap;
                    finish(v === 'cancel' ? null : v);
                } else if (ev.target === el) {
                    finish(null);
                }
            };
            el.addEventListener('click', onClick);
            requestAnimationFrame(() => el.classList.add('open'));
        });
    }


    // --------------------------------------------------------- Bottom Sheet & Telegram BackButton
    const backdropEl = document.getElementById('sheetBackdrop');
    const sheetEl = document.getElementById('bottomSheet');
    const sheetBody = document.getElementById('sheetBody');
    const a4ModalEl = document.getElementById('a4Modal');

    function captureAppScroll() {
        if (state.savedAppScroll === null) {
            const scroller = document.getElementById('appScroll');
            state.savedAppScroll = scroller ? scroller.scrollTop : 0;
        }
    }

    function restoreAppScrollIfIdle() {
        if (state.a4Open || state.sheetOpen || state.savedAppScroll === null) return;
        const targetScroll = state.savedAppScroll;
        state.savedAppScroll = null;
        const scroller = document.getElementById('appScroll');
        if (!scroller) return;
        if (scroller.scrollTop !== targetScroll) scroller.scrollTop = targetScroll;
        requestAnimationFrame(() => {
            if (!state.a4Open && !state.sheetOpen && scroller.scrollTop !== targetScroll) {
                scroller.scrollTop = targetScroll;
            }
        });
    }

    function syncBackBtn() {
        if (!tg?.BackButton) return;
        if (state.a4Open || state.sheetOpen || state.sheetStack.length > 0) tg.BackButton.show();
        else tg.BackButton.hide();
    }

    function closeTopOverlay() {
        if (state.a4Open) {
            closeA4Preview();
            return true;
        }
        if (state.sheetOpen) {
            closeSheet();
            return true;
        }
        return false;
    }

    tg?.BackButton?.onClick(() => {
        closeTopOverlay();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && (state.a4Open || state.sheetOpen)) {
            e.preventDefault();
            closeTopOverlay();
        }
    });

    function playSheetTransition(dir) {
        if (!sheetBody || !dir) return;
        sheetBody.classList.remove('slide-push', 'slide-pop', 'slide-reveal');
        void sheetBody.offsetWidth;
        sheetBody.classList.add(`slide-${dir}`);
        clearTimeout(sheetBody._slideTimer);
        sheetBody._slideTimer = setTimeout(() => {
            sheetBody.classList.remove('slide-push', 'slide-pop', 'slide-reveal');
        }, 320);
    }

    function syncSheetFootClass() {
        if (!sheetBody) return;
        sheetBody.classList.toggle('has-sticky-foot', Boolean(sheetBody.querySelector('.sheet-sticky-foot')));
    }

    function openSheet(ctx, opts = {}) {
        tg?.disableVerticalSwipes?.();
        const wasOpen = state.sheetOpen;
        const prevType = state.sheetCtx?.type;
        if (!wasOpen && !state.a4Open) {
            captureAppScroll();
        }
        let pushed = false;
        if (wasOpen && state.sheetCtx && !opts.replace) {
            state.sheetStack.push({
                ctx: state.sheetCtx,
                scrollTop: sheetBody ? sheetBody.scrollTop : 0,
            });
            pushed = true;
        }
        state.sheetCtx = ctx;
        state.sheetOpen = true;
        if (sheetBody) sheetBody.scrollTop = 0;
        _doRenderSheet(ctx);
        syncSheetFootClass();
        if (sheetBody) {
            sheetBody.querySelectorAll('.segmented:not(.has-thumb)').forEach((s) => positionSegThumb(s, true));
            sheetBody.scrollTop = 0;
        }
        if (pushed) {
            playSheetTransition('push');
        } else if (wasOpen && opts.replace && prevType === 'loading' && ctx.type !== 'loading') {
            playSheetTransition('reveal');
        }
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        backdropEl.style.transition = '';
        backdropEl.style.opacity = '';
        if (!wasOpen) {
            requestAnimationFrame(() => {
                if (!state.sheetOpen) return;
                backdropEl.classList.add('open');
                sheetEl.classList.add('open');
            });
        } else {
            backdropEl.classList.add('open');
            sheetEl.classList.add('open');
        }
        syncBackBtn();
        syncBottomDock();
    }

    function closeSheet(opts = {}) {
        if (state.bulkScope === 'teacher-streams') exitBulkMode(false);
        if (!opts.all && state.sheetStack.length > 0) {
            const prev = state.sheetStack.pop();
            state.sheetCtx = prev.ctx;
            state.sheetOpen = true;
            sheetEl.style.transition = '';
            sheetEl.style.transform = '';
            backdropEl.style.transition = '';
            backdropEl.style.opacity = '';
            _doRenderSheet(prev.ctx);
            syncSheetFootClass();
            if (sheetBody) {
                sheetBody.querySelectorAll('.segmented:not(.has-thumb)').forEach((s) => positionSegThumb(s, true));
                sheetBody.scrollTop = prev.scrollTop || 0;
            }
            playSheetTransition('pop');
            backdropEl.classList.add('open');
            sheetEl.classList.add('open');
            syncBackBtn();
            syncBottomDock();
            return true;
        }
        state.sheetStack = [];
        state.sheetOpen = false;
        state.sheetCtx = null;
        if (sheetBody) {
            clearTimeout(sheetBody._slideTimer);
            sheetBody.classList.remove('slide-push', 'slide-pop', 'slide-reveal', 'has-sticky-foot');
        }
        sheetEl.style.transition = '';
        sheetEl.style.transform = '';
        backdropEl.style.transition = '';
        backdropEl.style.opacity = '';
        backdropEl.classList.remove('open');
        sheetEl.classList.remove('open');
        syncBackBtn();
        syncBottomDock();
        restoreAppScrollIfIdle();
        return false;
    }

    async function refreshActiveSheet() {
        if (!state.sheetOpen || !state.sheetCtx) return;
        const ctx = state.sheetCtx;
        try {
            if (ctx.type === 'teacher' && ctx.teacher?.id) {
                const d = await api(`/api/tma/teacher/${ctx.teacher.id}`);
                if (state.sheetOpen && state.sheetCtx?.type === 'teacher' && state.sheetCtx.teacher?.id === ctx.teacher.id) {
                    state.sheetCtx = { ...state.sheetCtx, teacher: d.teacher, streams: d.streams };
                    renderSheet();
                }
            } else if (ctx.type === 'stream' && ctx.stream?.id) {
                const d = await api(`/api/tma/stream/${ctx.stream.id}/candidates`);
                if (state.sheetOpen && state.sheetCtx?.type === 'stream' && state.sheetCtx.stream?.id === ctx.stream.id) {
                    state.sheetCtx = {
                        ...state.sheetCtx,
                        stream: d.stream,
                        top: d.top,
                        all: d.all,
                        rows: d.stream.allocations.map((a) => ({ ...a })),
                    };
                    renderSheet();
                }
            } else if (ctx.type === 'pick-streams-for-teacher') {
                renderSheet();
            }
        } catch (e) {
            // ignore transient refresh failure
        }
    }


    // --------------------------------------------------------- In-App A4 Sheet Viewer
    function fitA4InModal() {
        if (!state.a4Open) return;
        const vp = document.getElementById('a4Viewport');
        const stage = document.getElementById('a4Stage');
        const paper = stage?.querySelector('.a4-paper');
        if (!vp || !stage || !paper) return;
        const avail = vp.clientWidth - 20;
        const base = Math.min(1, avail / state.a4RefWidth);
        const sc = base * (state.a4Zoom || 1);
        paper.style.transformOrigin = 'top left';
        paper.style.transform = `scale(${sc})`;
        stage.style.width = `${Math.round(state.a4RefWidth * sc)}px`;
        stage.style.height = `${Math.ceil(paper.offsetHeight * sc)}px`;
        stage.style.margin = '0 auto';
    }
    window.addEventListener('resize', fitA4InModal);

    // Pinch-to-zoom for the A4 sheet (passive listeners: native scroll is never blocked).
    (() => {
        const vp = document.getElementById('a4Viewport');
        if (!vp) return;
        let d0 = 0, z0 = 1, raf = 0;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        vp.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) { d0 = dist(e.touches); z0 = state.a4Zoom || 1; }
        }, { passive: true });
        vp.addEventListener('touchmove', (e) => {
            if (e.touches.length !== 2 || !d0) return;
            state.a4Zoom = Math.max(1, Math.min(4, z0 * dist(e.touches) / d0));
            if (!raf) raf = requestAnimationFrame(() => { raf = 0; fitA4InModal(); });
        }, { passive: true });
        vp.addEventListener('touchend', (e) => { if (e.touches.length < 2) d0 = 0; }, { passive: true });
        vp.addEventListener('dblclick', () => {
            state.a4Zoom = (state.a4Zoom || 1) > 1.05 ? 1 : 2;
            fitA4InModal();
        });
    })();

    async function openA4Preview(sheetApiUrl, pdfUrl, pdfName, titleText) {
        const d = await api(sheetApiUrl);
        if (!state.sheetOpen && !state.a4Open) captureAppScroll();
        state.a4Open = true;
        state.a4Zoom = 1;
        state.a4PdfUrl = pdfUrl;
        state.a4PdfName = pdfName;
        state.a4RefWidth = d.width || 820;
        const titleEl = document.getElementById('a4Title');
        if (titleEl) titleEl.textContent = titleText || (pdfName.includes('forma_3') ? 'Форма №3' : 'Форма №2');
        document.getElementById('a4Stage').innerHTML = d.html;
        a4ModalEl.classList.add('open');
        requestAnimationFrame(fitA4InModal);
        syncBackBtn();
        syncBottomDock();
    }

    function closeA4Preview() {
        state.a4Open = false;
        a4ModalEl.classList.remove('open');
        document.getElementById('a4Stage').innerHTML = '';
        syncBackBtn();
        syncBottomDock();
        restoreAppScrollIfIdle();
    }

    function reasonText(r) {
        if (r.code === 'profile') return tr('r_profile');
        if (r.code === 'senior_degree') return tr('r_senior');
        if (r.code === 'free') return `+${fmt(r.value)} ${tr('cr')}`;
        if (r.code === 'partial_free') return `+${fmt(r.value)} ${tr('cr')}`;
        if (r.code === 'overload') return `${tr('r_overload')} +${fmt(r.value)}`;
        if (r.code === 'sem_ok') return `${r.sem} ${tr('r_sem_ok')}`;
        if (r.code === 'sem_busy') return tr('r_sem_busy');
        return '';
    }

    function renderSheetCandidatesHtml(ctx) {
        const s = ctx.stream;
        const q = (ctx.q || '').toLowerCase().trim();
        const assignedIds = new Set((s?.allocations || []).map((a) => a.teacher_id));
        const replaceTarget = (s?.allocations || []).find((a) => a.teacher_id === ctx.replaceTid);
        const staffActionLabel = replaceTarget ? tr('replace_btn') : ((s?.allocations || []).length ? tr('add_to_stream') : tr('assign_1tap'));
        const vacActionLabel = replaceTarget ? tr('replace_btn') : ((s?.allocations || []).length ? tr('add_to_stream') : tr('assign_vac_btn'));

        const staffRest = (ctx.all || [])
            .filter((c) => !c.is_vacancy)
            .slice()
            .sort((a, b) => a.short_name.localeCompare(b.short_name, 'ru'))
            .filter((c) => !q || `${c.short_name} ${c.code} ${c.position}`.toLowerCase().includes(q));

        const vacRest = (ctx.all || [])
            .filter((c) => c.is_vacancy)
            .slice()
            .sort((a, b) => (Number(!!a.is_pool) - Number(!!b.is_pool)) || a.short_name.localeCompare(b.short_name, 'ru'))
            .filter((c) => !q || `${c.short_name} ${c.code} ${c.position}`.toLowerCase().includes(q));

        const staffHtml = staffRest.map((c) => {
            const inStream = assignedIds.has(c.teacher_id);
            const willOver = !inStream && c.target > 0 && Number(c.after_year) > Number(c.target) + 0.05;
            const hasRoom = !inStream && !willOver && Number(c.free) > 0;
            const capCls = willOver ? 'c-err fw-6' : (hasRoom ? 'c-ok' : 'muted');
            return `
            <div class="cand-row" style="padding:8px 11px;">
                <div style="min-width:0;flex:1;">
                    <div class="t-md">${esc(c.short_name)} <span class="${capCls} t-xs num">(${fmt(c.year)}/${fmt(c.target)} ${esc(tr('cr'))})</span></div>
                </div>
                ${inStream
                    ? `<button class="btn btn-ok btn-sm" data-action="remove-one-share" data-tid="${c.teacher_id}">${esc(tr('in_stream'))}</button>`
                    : `<button class="btn btn-ghost btn-sm" data-action="quick-assign" data-tid="${c.teacher_id}">${esc(staffActionLabel)}</button>`}
            </div>`;
        }).join('');

        const vacHtml = vacRest.length ? `
            <div class="t-xs fw-7 muted" style="margin:14px 0 7px;">${esc(tr('vac_section_title'))}</div>
            ${vacRest.map((c) => {
                const inStream = assignedIds.has(c.teacher_id);
                const badge = c.is_pool
                    ? `<span class="pill pill-mag">${esc(tr('pool_badge'))}</span>`
                    : `<span class="pill pill-vac">${esc(tr('vac_badge'))}</span>`;
                return `
                <div class="cand-row" style="padding:8px 11px;">
                    <div style="min-width:0;flex:1;">
                        <div class="t-md" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span>${esc(c.short_name)}</span>
                            ${badge}
                        </div>
                        <div class="t-xs muted num" style="margin-top:2px;">${esc(c.position)} · ${fmt(c.year)}/${fmt(c.target)} ${esc(tr('cr'))}</div>
                    </div>
                    ${inStream
                        ? `<button class="btn btn-ok btn-sm" data-action="remove-one-share" data-tid="${c.teacher_id}">${esc(tr('in_stream'))}</button>`
                        : `<button class="btn btn-ghost btn-sm" data-action="quick-assign" data-tid="${c.teacher_id}">${esc(vacActionLabel)}</button>`}
                </div>`;
            }).join('')}` : '';

        return (staffHtml || `<div class="empty-state" style="padding:12px 0;">${esc(tr('nothing_found'))}</div>`) + vacHtml;
    }

    function sheetHeader(title, rightHtml = '', subtitleHtml = '') {
        return `
            <div class="sheet-sticky-head">
                <div class="sheet-title-row">
                    <div class="sheet-title-left">
                        <div class="t-lg" style="min-width:0;">${esc(title)}</div>
                    </div>
                    ${rightHtml}
                </div>
                ${subtitleHtml ? `<div class="sheet-sticky-sub num">${subtitleHtml}</div>` : ''}
            </div>`;
    }

    function _doRenderSheet(ctx) {
        if (!ctx) return;

        if (ctx.type === 'loading') {
            const titleHtml = ctx.title
                ? `<div class="t-lg" style="min-width:0;">${esc(ctx.title)}</div>`
                : `<div class="sk-box sk-line" style="width:58%;height:20px;margin-bottom:0;"></div>`;
            const subHtml = ctx.subtitle
                ? `<div class="sheet-sticky-sub num">${esc(ctx.subtitle)}</div>`
                : `<div class="sheet-sticky-sub"><div class="sk-box sk-line" style="width:46%;height:12px;margin:2px 0 0;"></div></div>`;
            const head = `
                <div class="sheet-sticky-head">
                    <div class="sheet-title-row">
                        <div class="sheet-title-left">
                            ${titleHtml}
                        </div>
                    </div>
                    ${subHtml}
                </div>`;

            if (ctx.kind === 'teacher') {
                sheetBody.innerHTML = head + `
                    <div class="kpi-grid">
                        <div class="sk-box" style="height:56px;border-radius:var(--radius-md);"></div>
                        <div class="sk-box" style="height:56px;border-radius:var(--radius-md);"></div>
                        <div class="sk-box" style="height:56px;border-radius:var(--radius-md);"></div>
                    </div>
                    <div class="sk-box" style="height:42px;border-radius:12px;margin-bottom:12px;"></div>
                    ${Array.from({ length: 4 }, (_, i) => `
                        <div class="sk-cand">
                            <div style="flex:1;min-width:0;">
                                <div class="sk-box sk-line" style="width:${68 - (i % 2) * 14}%;height:14px;margin-bottom:6px;"></div>
                                <div class="sk-box sk-line" style="width:44%;height:11px;margin-bottom:0;"></div>
                            </div>
                            <div class="sk-box sk-pill" style="width:52px;"></div>
                        </div>`).join('')}`;
                return;
            }

            if (ctx.kind === 'stream') {
                sheetBody.innerHTML = head + `
                    <div class="sk-box sk-seg"></div>
                    <div class="sk-box sk-line" style="width:34%;height:11px;margin-bottom:8px;"></div>
                    ${Array.from({ length: 3 }, (_, i) => `
                        <div class="sk-cand">
                            <div class="sk-box sk-circle" style="width:38px;height:38px;"></div>
                            <div style="flex:1;min-width:0;">
                                <div class="sk-box sk-line" style="width:${56 + (i % 2) * 14}%;height:14px;margin-bottom:6px;"></div>
                                <div class="sk-box sk-line" style="width:70%;height:11px;margin-bottom:0;"></div>
                            </div>
                            <div class="sk-box sk-pill" style="width:74px;height:32px;border-radius:10px;"></div>
                        </div>`).join('')}`;
                return;
            }

            sheetBody.innerHTML = head + `
                <div class="sk-box sk-card" style="height:64px;"></div>
                <div class="sk-box sk-card" style="height:64px;"></div>
                <div class="sk-box sk-card" style="height:64px;"></div>`;
            return;
        }

        if (ctx.type === 'stream') {
            const s = ctx.stream;
            const editSvg = icon('pencil', 15, '', 2.1);
            const editBtnHtml = `<button type="button" class="sec-icon-btn profile-edit-btn" data-action="edit-current-stream" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>`;
            const subHtml = `${esc(s.groups)} · <strong>${fmt(s.credits)} ${esc(tr('cr'))} (${s.hours} ${esc(tr('hr'))})</strong> · ${s.semester} ${esc(tr('sem'))}`;
            const headHtml = `<div id="streamSheetHead" class="sheet-sticky-head">
                <div class="sheet-title-row">
                    <div class="sheet-title-left">
                        <div class="t-lg" style="min-width:0;">${esc(s.discipline)}</div>
                    </div>
                    ${editBtnHtml}
                </div>
                <div class="sheet-sticky-sub num">${subHtml}</div>
            </div>`;

            let modeBodyHtml = '';
            if (ctx.mode === 'split') {
                const used = ctx.rows.reduce((a, r) => a + Number(r.credits || 0), 0);
                const over = used > s.credits + 0.01;
                const pct = Math.min(100, Math.round((used / s.credits) * 100));
                const takenIds = new Set(ctx.rows.map((r) => Number(r.teacher_id)));
                const availStaff = state.teachers.filter((t) => !t.is_vacancy && !takenIds.has(t.id));
                const availVac = state.teachers.filter((t) => t.is_vacancy && !takenIds.has(t.id));
                const tMap = new Map(state.teachers.map((t) => [t.id, t]));
                const origMap = new Map((s.allocations || []).map((a) => [a.teacher_id, a.credits]));

                modeBodyHtml = `
                    <div class="row-between t-sm fw-6 num">
                        <span>${esc(tr('split_bar'))}</span>
                        <span id="splitUsedLbl" class="${over ? 'c-err' : 'c-ok'}">${fmt(used)} ${esc(tr('split_of'))} ${fmt(s.credits)} ${esc(tr('cr'))}</span>
                    </div>
                    <div class="meter" style="margin-bottom:10px;"><span id="splitMeterFill" style="width:${pct}%;background:${over ? 'var(--err)' : 'var(--accent)'};"></span></div>
                    <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;">
                        <button class="chip" data-action="split-preset" data-parts="2">${esc(tr('split_preset_2'))}</button>
                        <button class="chip" data-action="split-preset" data-parts="3">${esc(tr('split_preset_3'))}</button>
                        <button class="chip" data-action="split-fill">${esc(tr('split_fill'))}</button>
                    </div>
                    ${ctx.rows.map((r, i) => {
                        const tObj = tMap.get(Number(r.teacher_id));
                        const baseWithoutStream = tObj ? Math.max(0, tObj.year - (origMap.get(Number(r.teacher_id)) || 0)) : 0;
                        const afterYear = baseWithoutStream + Number(r.credits || 0);
                        const willOver = tObj && !tObj.is_vacancy && tObj.target > 0 && afterYear > tObj.target + 0.05;
                        return `
                        <div class="split-row" data-split-row="${i}">
                            <div style="min-width:0;flex:1;">
                                <div class="t-md" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.short_name)}</div>
                                <div class="t-xs num ${willOver ? 'c-err fw-6' : 'muted'}" data-split-meta="${i}">
                                    ${Math.round(r.credits * 30)} ${esc(tr('hr'))}${tObj && !tObj.is_vacancy ? ` · ${fmt(afterYear)}/${fmt(tObj.target)} ${esc(tr('cr'))}` : ''}
                                </div>
                            </div>
                            ${tObj && !tObj.is_vacancy ? `<button type="button" class="btn btn-ghost btn-xs" data-action="split-fit-row" data-idx="${i}" title="${esc(tr('split_fit_norm'))}">${esc(tr('split_fit_norm'))}</button>` : ''}
                            <div class="stepper num">
                                <button data-action="split-step" data-idx="${i}" data-delta="-0.5">−</button>
                                <input type="number" step="0.5" min="0.5" max="${s.credits}" value="${r.credits}" data-action="split-input" data-idx="${i}">
                                <button data-action="split-step" data-idx="${i}" data-delta="0.5">+</button>
                            </div>
                            <button class="btn btn-danger btn-xs" data-action="split-rm" data-idx="${i}">✕</button>
                        </div>`;
                    }).join('')}
                    ${availStaff.length ? `
                        <div class="form-lbl" style="margin-top:8px;">${esc(tr('split_add'))}</div>
                        <div class="picker-list" style="margin-bottom:10px;">
                            ${availStaff.map((t) => `
                                <button type="button" class="picker-item" data-action="split-add-btn" data-tid="${t.id}">
                                    <span>${esc(t.short_name)}</span>
                                    <span class="t-xs ${t.free < 0.5 ? 'c-err' : 'muted'} num">${fmt(t.year)}/${fmt(t.target)} ${esc(tr('cr'))}</span>
                                </button>`).join('')}
                        </div>` : ''}
                    ${availVac.length ? `
                        <div class="form-lbl" style="margin-top:6px;">${esc(tr('vac_section_title'))}</div>
                        <div class="picker-list" style="margin-bottom:12px;">
                            ${availVac.map((t) => `
                                <button type="button" class="picker-item" data-action="split-add-btn" data-tid="${t.id}">
                                    <span>${esc(t.short_name)}</span>
                                    <span class="t-xs muted num">${fmt(t.year)}/${fmt(t.target)} ${esc(tr('cr'))}</span>
                                </button>`).join('')}
                        </div>` : ''}
                    <div class="sheet-sticky-foot">
                        <button id="splitSaveBtn" class="btn btn-primary btn-block" ${over ? 'disabled style="opacity:0.45;"' : ''} data-action="split-save">
                            ${esc(tr('split_save'))}
                        </button>
                    </div>`;
            } else {
                const assignedIds = new Set(s.allocations.map((a) => a.teacher_id));
                const replaceTarget = s.allocations.find((a) => a.teacher_id === ctx.replaceTid);
                const actionLabel = replaceTarget ? tr('replace_btn') : (s.allocations.length ? tr('add_to_stream') : tr('assign_1tap'));

                const allocBar = s.allocations.length ? `
                    <div id="sheetAllocBar" class="card" style="background:var(--bg);">
                        <div class="alloc-bar-head">
                            <span class="t-xs fw-7 muted" style="text-transform:uppercase;">${esc(tr('current_alloc'))} (${s.allocations.length})</span>
                            <button class="link-btn c-err t-xs" data-action="clear-stream">${esc(tr('clear_all'))}</button>
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                            ${s.allocations.map((a) => `
                                <span class="teacher-chip ${ctx.replaceTid === a.teacher_id ? 'vacancy' : ''}" data-action="pick-replace-target" data-tid="${a.teacher_id}" style="cursor:pointer;">
                                    ${esc(a.short_name)} · ${fmt(a.credits)} ${esc(tr('cr'))}
                                    <strong data-action="remove-one-share" data-tid="${a.teacher_id}" class="c-err chip-del-hit">✕</strong>
                                </span>`).join('')}
                        </div>
                        ${replaceTarget ? `<div class="t-xs muted" style="margin-top:6px;">${esc(tr('replace_who'))} <strong>${esc(replaceTarget.short_name)}</strong></div>` : ''}
                    </div>` : '';

                const topHtml = (ctx.top || []).filter((c) => !c.is_vacancy).map((c) => {
                    const cls = c.score >= 75 ? '' : (c.score >= 50 ? 'mid' : 'low');
                    const inStream = assignedIds.has(c.teacher_id);
                    return `
                    <div class="cand-row">
                        <div class="score-ring ${cls} num">${c.score}%</div>
                        <div style="flex:1;min-width:0;">
                            <div class="t-md">${esc(c.short_name)}</div>
                            <div class="t-xs muted num">${c.reasons.map(reasonText).filter(Boolean).join(' · ')}</div>
                        </div>
                        ${inStream
                            ? `<button class="btn btn-ok btn-sm" data-action="remove-one-share" data-tid="${c.teacher_id}">${esc(tr('in_stream'))}</button>`
                            : `<button class="btn btn-primary btn-sm" data-action="quick-assign" data-tid="${c.teacher_id}">${esc(actionLabel)}</button>`}
                    </div>`;
                }).join('');

                const candSkeletonHtml = `
                    <div class="t-xs fw-7 muted" style="margin-bottom:7px;">${esc(tr('top3_title'))}</div>
                    ${Array.from({ length: 3 }, (_, i) => `
                        <div class="sk-cand">
                            <div class="sk-box sk-circle" style="width:38px;height:38px;"></div>
                            <div style="flex:1;min-width:0;">
                                <div class="sk-box sk-line" style="width:${54 + (i % 2) * 14}%;height:14px;margin-bottom:6px;"></div>
                                <div class="sk-box sk-line" style="width:68%;height:11px;margin-bottom:0;"></div>
                            </div>
                            <div class="sk-box sk-pill" style="width:74px;height:32px;border-radius:10px;"></div>
                        </div>`).join('')}`;

                modeBodyHtml = ctx.loadingCandidates
                    ? `${allocBar}${candSkeletonHtml}`
                    : `
                        ${allocBar}
                        ${topHtml ? `<div class="t-xs fw-7 muted" style="margin-bottom:7px;">${esc(tr('top3_title'))}</div>${topHtml}` : ''}
                        <div class="t-xs fw-7 muted" style="margin:12px 0 7px;">${esc(tr('all_teachers'))}</div>
                        <input class="field-input" style="margin-bottom:8px;" placeholder="${esc(tr('search_teachers'))}" value="${esc(ctx.q || '')}" data-action="sheet-search">
                        <div id="sheetAllTeachersList">
                            ${renderSheetCandidatesHtml(ctx)}
                        </div>`;
            }

            const activeMode = ctx.mode === 'split' ? 'split' : 'quick';
            const existingSeg = sheetBody.querySelector(`[data-seg-key="stream-mode"][data-stream-id="${s.id}"]`);
            const existingBody = sheetBody.querySelector('#streamModeBody');
            if (existingSeg && existingBody) {
                const curHead = sheetBody.querySelector('#streamSheetHead');
                if (curHead) {
                    const tpl = document.createElement('template');
                    tpl.innerHTML = headHtml;
                    const nextHead = tpl.content.firstElementChild;
                    if (nextHead && curHead.innerHTML !== nextHead.innerHTML) curHead.innerHTML = nextHead.innerHTML;
                }
                existingSeg.querySelectorAll('button[data-mode]').forEach((b) => {
                    b.classList.toggle('active', b.dataset.mode === activeMode);
                });
                existingBody.innerHTML = modeBodyHtml;
                syncSheetFootClass();
                positionSegThumb(existingSeg, false);
                return;
            }

            sheetBody.innerHTML = headHtml + `
                <div class="segmented has-thumb" data-seg-key="stream-mode" data-stream-id="${s.id}">
                    <span class="seg-thumb" aria-hidden="true"></span>
                    <button class="${activeMode === 'quick' ? 'active' : ''}" data-action="sheet-mode" data-mode="quick">${esc(tr('mode_quick'))}</button>
                    <button class="${activeMode === 'split' ? 'active' : ''}" data-action="sheet-mode" data-mode="split">${esc(tr('mode_split'))}</button>
                </div>
                <div id="streamModeBody">${modeBodyHtml}</div>`;
            positionSegThumb(sheetBody.querySelector('[data-seg-key="stream-mode"]'), true);
            return;
        }

        if (ctx.type === 'teacher') {
            const t = ctx.teacher;
            const canEdit = state.perms.has('assign');
            const inPopupBulk = canEdit && state.bulkMode && state.bulkScope === 'teacher-streams';
            const editSvg = icon('pencil', 15, '', 2.1);
            const unassignSvg = icon('x', 14, '', 2.2);
            const checkSvg = icon('check', 13, '', 2.6);
            const editBtn = canEdit ? `<button type="button" class="sec-icon-btn profile-edit-btn" data-action="edit-teacher" data-id="${t.id}" aria-label="${esc(tr('edit_btn'))}" title="${esc(tr('edit_btn'))}">${editSvg}</button>` : '';
            const subTxt = `${esc(t.position)}${t.degree ? ` · ${esc(t.degree)}` : ''} · ${t.rate} ${esc(tr('rate_short'))}`;

            const renderTeacherStreamCard = (s) => {
                const sel = inPopupBulk && state.bulkIds.has(s.id);
                return `
                <article class="swipe-card sheet-swipe-card ${sel ? 'selected' : ''}" data-sid="${s.id}">
                    ${canEdit ? `
                    <button type="button" class="swipe-del-btn" data-action="swipe-unassign-stream" data-id="${s.id}" data-tid="${t.id}">
                        ${unassignSvg}
                        <span>${esc(tr('unassign_btn'))}</span>
                    </button>` : ''}
                    <div class="teacher-stream-cell" ${canEdit ? `data-swipeable="1" data-selectable="1" data-scope="teacher-streams" data-action="jump-stream" data-id="${s.id}" data-tid="${t.id}" style="cursor:pointer;"` : ''}>
                        ${inPopupBulk ? `<div class="bulk-check">${sel ? checkSvg : ''}</div>` : ''}
                        <div style="min-width:0;flex:1;">
                            <div class="t-md">${esc(s.discipline)}</div>
                            <div class="t-xs muted">${esc(s.groups)}</div>
                        </div>
                        <span class="pill pill-lec num">${fmt(s.my_credits)} ${esc(tr('cr'))}</span>
                    </div>
                </article>`;
            };

            const sem1Items = ctx.streams.filter((s) => s.semester === 1);
            const sem2Items = ctx.streams.filter((s) => s.semester !== 1);
            const hasBothSem = sem1Items.length > 0 && sem2Items.length > 0;
            const streamsSectionHtml = !ctx.streams.length
                ? `<div class="empty-state" style="padding:18px 0;">${esc(tr('teacher_no_streams'))}</div>`
                : (hasBothSem
                    ? `
                        <div class="sem-divider-title"><span>${esc(tr('f_sem1_full'))}</span><span class="num">${fmt(t.sem1)} ${esc(tr('cr'))}</span></div>
                        <div class="list-items" data-auto-animate="teacher-streams-1" data-teacher-id="${t.id}" data-bulk="${inPopupBulk ? '1' : '0'}">${sem1Items.map(renderTeacherStreamCard).join('')}</div>
                        <div class="sem-divider-title"><span>${esc(tr('f_sem2_full'))}</span><span class="num">${fmt(t.sem2)} ${esc(tr('cr'))}</span></div>
                        <div class="list-items" data-auto-animate="teacher-streams-2" data-teacher-id="${t.id}" data-bulk="${inPopupBulk ? '1' : '0'}" style="${inPopupBulk ? 'padding-bottom:68px;' : ''}">${sem2Items.map(renderTeacherStreamCard).join('')}</div>`
                    : `
                        <div class="sem-divider-title"><span>${ctx.streams[0].semester === 1 ? esc(tr('f_sem1_full')) : esc(tr('f_sem2_full'))}</span><span class="num">${fmt(ctx.streams[0].semester === 1 ? t.sem1 : t.sem2)} ${esc(tr('cr'))}</span></div>
                        <div class="list-items" data-auto-animate="teacher-streams" data-teacher-id="${t.id}" data-bulk="${inPopupBulk ? '1' : '0'}" style="${inPopupBulk ? 'padding-bottom:68px;' : ''}">${ctx.streams.map(renderTeacherStreamCard).join('')}</div>`);

            const html = `
                ${sheetHeader(t.full_name, editBtn, subTxt)}
                ${canEdit && t.is_vacancy && !t.is_pool ? `
                    <button class="btn btn-ok btn-block" style="margin-bottom:10px;" data-action="hire-vacancy" data-id="${t.id}">
                        ${esc(tr('hire_on_vac_btn'))}
                    </button>` : ''}
                <div class="kpi-grid num">
                    <div class="kpi-box"><div class="kpi-val">${fmt(t.sem1)}</div><div class="kpi-lbl">I ${esc(tr('sem'))}</div></div>
                    <div class="kpi-box"><div class="kpi-val">${fmt(t.sem2)}</div><div class="kpi-lbl">II ${esc(tr('sem'))}</div></div>
                    <div class="kpi-box"><div class="kpi-val">${fmt(t.year)}/${fmt(t.target)}</div><div class="kpi-lbl">${t.percent}%</div></div>
                </div>
                ${canEdit && !t.is_vacancy && t.free >= 0.5 ? `
                    <button class="btn btn-soft btn-block" style="margin-bottom:8px;" data-action="open-pick-streams" data-id="${t.id}">
                        ${esc(tr('pick_load_btn'))} (+${fmt(t.free)} ${esc(tr('cr'))})
                    </button>` : ''}
                <button class="btn btn-ghost btn-block" style="margin-bottom:12px;" data-action="preview-form2" data-id="${t.id}">
                    ${esc(tr('open_f2_a4'))}
                </button>
                ${inPopupBulk ? (() => {
                    const allPopSel = ctx.streams.length > 0 && ctx.streams.every((s) => state.bulkIds.has(s.id));
                    return `<div class="section-bar bulk-bar-top" style="margin-bottom:8px;">
                        <button type="button" class="select-all-btn ${allPopSel ? 'active' : ''}" data-action="bulk-select-visible" aria-label="${esc(allPopSel ? tr('bulk_deselect_vis') : tr('bulk_select_vis'))}">
                            <span class="select-all-box">${allPopSel ? checkSvg : ''}</span>
                            <span class="num t-xs muted"><strong class="c-accent">${state.bulkIds.size}</strong> / ${ctx.streams.length}</span>
                        </button>
                    </div>`;
                })() : ''}
                ${streamsSectionHtml}`;

            const curLists = Array.from(sheetBody.querySelectorAll(`[data-teacher-id="${t.id}"][data-bulk="${inPopupBulk ? '1' : '0'}"]`));
            if (curLists.length) {
                const tpl = document.createElement('template');
                tpl.innerHTML = html;
                const nextLists = Array.from(tpl.content.querySelectorAll(`[data-teacher-id="${t.id}"][data-bulk="${inPopupBulk ? '1' : '0'}"]`));
                const sameShape = nextLists.length === curLists.length
                    && curLists.every((n, i) => n.getAttribute('data-auto-animate') === nextLists[i].getAttribute('data-auto-animate'));
                if (sameShape) {
                    const curHead = sheetBody.querySelector('.sheet-sticky-head');
                    const nextHead = tpl.content.querySelector('.sheet-sticky-head');
                    if (curHead && nextHead && curHead.innerHTML !== nextHead.innerHTML) curHead.innerHTML = nextHead.innerHTML;
                    const curKpi = sheetBody.querySelector('.kpi-grid');
                    const nextKpi = tpl.content.querySelector('.kpi-grid');
                    if (curKpi && nextKpi && curKpi.innerHTML !== nextKpi.innerHTML) curKpi.innerHTML = nextKpi.innerHTML;
                    const curBar = sheetBody.querySelector('.bulk-bar-top');
                    const nextBar = tpl.content.querySelector('.bulk-bar-top');
                    if (curBar && nextBar && curBar.outerHTML !== nextBar.outerHTML) curBar.replaceWith(nextBar);
                    let ok = true;
                    for (let i = 0; i < curLists.length; i++) {
                        if (!patchAnimatedList(curLists[i], nextLists[i], 'data-sid')) { ok = false; break; }
                    }
                    if (ok) return;
                }
            }
            sheetBody.innerHTML = html;
            attachAutoAnimate(sheetBody);
            return;
        }

        if (ctx.type === 'teacher-form') {
            const f = ctx.form;
            const isSelf = Boolean(ctx.isSelf || state.user?.teacher_id === f.id || (state.user?.id && f.user_id && state.user.id === f.user_id));
            const norm = state.department.norm_credits || 65;
            const positions = ['Профессор', 'Доцент', 'Старший преподаватель', 'Преподаватель', 'Ассистент', 'Заведующий кафедрой'];
            const degrees = ['Магистр', 'PhD', 'к.т.н.', 'д.т.н.', 'Без степени'];
            const activePos = positions.find((p) => (f.position_ru || '').includes(p)) || positions[3];
            const activeDeg = degrees.find((d) => (f.degree_ru || '').includes(d)) || degrees[0];
            const title = isSelf ? tr('my_profile_edit_title') : (ctx.hire ? tr('t_form_hire') : (f.id ? tr('t_form_edit') : tr('t_form_new')));
            const subHint = isSelf ? esc(tr('my_profile_hint')) : '';

            sheetBody.innerHTML = `
                ${sheetHeader(title, '', subHint)}
                ${!ctx.hire && !isSelf ? `
                <div class="segmented" style="margin-bottom:12px;">
                    <button type="button" class="${!f.is_vacancy ? 'active' : ''}" data-action="tf-vac-toggle" data-vac="0">${esc(tr('t_type_staff'))}</button>
                    <button type="button" class="${f.is_vacancy ? 'active' : ''}" data-action="tf-vac-toggle" data-vac="1">${esc(tr('t_type_vac'))}</button>
                </div>` : ''}
                <div class="form-section-card">
                    <div class="form-group">
                        <label class="form-lbl">${esc(f.is_vacancy ? tr('lbl_vac_name') : tr('lbl_fio'))}</label>
                        <input id="tfFullName" class="field-input" value="${esc(f.full_name)}" placeholder="${esc(f.is_vacancy ? tr('ph_vac_name') : tr('ph_fio'))}">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_pos'))}</label>
                        <div class="choice-pills">
                            ${positions.map((p) => `
                                <button type="button" class="choice-pill ${activePos === p ? 'active' : ''}" data-action="tf-pick" data-field="position_ru" data-val="${esc(p)}">${esc(p)}</button>`).join('')}
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_deg'))}</label>
                        <div class="choice-pills">
                            ${degrees.map((d) => `
                                <button type="button" class="choice-pill ${activeDeg === d ? 'active' : ''}" data-action="tf-pick" data-field="degree_ru" data-val="${esc(d)}">${esc(d)}</button>`).join('')}
                        </div>
                    </div>
                </div>
                <div class="form-section-card">
                    ${isSelf ? `
                    <div class="row-between t-sm" style="margin-bottom:4px;">
                        <span class="muted">${esc(tr('lbl_rate'))} / ${esc(tr('my_norm'))}</span>
                        <strong class="num">${f.rate} ${esc(tr('rate_short'))} · ${f.target} ${esc(tr('cr'))}</strong>
                    </div>
                    <div class="t-xs muted" style="margin-bottom:10px;">${esc(tr('rate_fixed_hint'))}</div>
                    ` : `
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_rate'))}</label>
                        <div class="choice-pills num">
                            ${[0.25, 0.5, 0.75, 1.0, 1.25, 1.5].map((r) => `
                                <button type="button" class="choice-pill ${Number(f.rate) === r ? 'active' : ''}" data-action="tf-pick" data-field="rate" data-val="${r}" data-norm="${norm}">${r}</button>`).join('')}
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_target'))}</label>
                        <input id="tfTarget" type="number" step="0.5" class="field-input num" value="${f.target}">
                    </div>
                    `}
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_comp'))}</label>
                        <textarea id="tfComp" class="field-input" rows="2" placeholder="${esc(tr('ph_comp'))}" style="resize:vertical;">${esc(f.competencies || '')}</textarea>
                    </div>
                    ${!isSelf && !f.is_vacancy ? `
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_role'))}</label>
                        <div class="segmented compact">
                            ${['teacher', 'viewer', 'admin'].map((r) => `
                                <button type="button" class="${(f.role || 'teacher') === r ? 'active' : ''}" data-action="tf-pick" data-field="role" data-val="${r}">${esc(roleName(r))}</button>`).join('')}
                        </div>
                    </div>` : ''}
                </div>
                ${f.id && !ctx.hire && !isSelf ? `
                    <button class="btn btn-danger btn-block" style="margin-bottom:8px;" data-action="del-teacher" data-id="${f.id}" data-armed="${ctx.confirmDel ? '1' : '0'}">
                        ${esc(ctx.confirmDel ? tr('confirm_del_btn') : tr('delete_btn'))}
                    </button>` : ''}
                ${isSelf ? `
                    <button type="button" class="btn btn-ghost btn-block" style="margin-bottom:8px;color:var(--err);" data-action="logout-me">
                        ${esc(tr('logout_btn'))}
                    </button>` : ''}
                <div class="sheet-sticky-foot">
                    <button class="btn btn-primary btn-block" data-action="save-teacher-form">${esc(tr('save_btn'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'stream-form') {
            const f = ctx.form;
            const manualMode = Boolean(f.id || f.customDisc);
            const discDisplay = state.lang === 'kk'
                ? (f.discipline_kk || f.discipline_ru || '')
                : (f.discipline_ru || f.discipline_kk || '');
            const discFieldHtml = !manualMode ? `
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_disc'))}</label>
                        <button type="button" class="ios-select-btn" data-action="open-disc-picker">
                            <span class="ios-select-val ${discDisplay ? '' : 'placeholder'}">${esc(discDisplay || tr('disc_pick_ph'))}</span>
                            ${icon('chevronRight', 17, 'muted', 2.2)}
                        </button>
                        ${discDisplay ? `<div class="disc-match-hint"><span class="dot dot-ok"></span><span>${esc(tr('disc_match_existing'))}</span></div>` : ''}
                    </div>` : `
                    <div class="form-group">
                        <div class="row-between" style="margin-bottom:5px;">
                            <label class="form-lbl" style="margin-bottom:0;">${esc(tr('lbl_disc_ru'))}</label>
                            ${!f.id ? `<button type="button" class="link-btn t-xs" data-action="open-disc-picker">${esc(tr('disc_pick_from_list'))}</button>` : ''}
                        </div>
                        <input id="sfDiscRu" class="field-input" value="${esc(f.discipline_ru)}" placeholder="Компьютерные сети">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_disc_kk'))}</label>
                        <input id="sfDiscKk" class="field-input" value="${esc(f.discipline_kk)}" placeholder="Компьютерлік желілер">
                    </div>`;

            sheetBody.innerHTML = `
                ${sheetHeader(f.id ? tr('s_form_edit') : tr('s_form_new'))}
                <div class="form-section-card">
                    ${discFieldHtml}
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_groups'))}</label>
                        <input id="sfGroups" class="field-input" value="${esc(f.groups)}" placeholder="ВТ-21, ИС-21">
                    </div>
                </div>
                <div class="form-section-card">
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label class="form-lbl">${esc(tr('lbl_credits'))}</label>
                            <input id="sfCredits" type="number" step="0.5" min="0.5" class="field-input num" value="${f.credits}">
                        </div>
                        <div class="form-group">
                            <label class="form-lbl">${esc(tr('lbl_students'))}</label>
                            <input id="sfStudents" type="number" class="field-input num" value="${f.students}">
                        </div>
                    </div>
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label class="form-lbl">${esc(tr('lbl_sem'))}</label>
                            <div class="segmented compact">
                                <button type="button" class="${Number(f.semester) === 1 ? 'active' : ''}" data-action="sf-pick" data-field="semester" data-val="1">1 ${esc(tr('sem'))}</button>
                                <button type="button" class="${Number(f.semester) === 2 ? 'active' : ''}" data-action="sf-pick" data-field="semester" data-val="2">2 ${esc(tr('sem'))}</button>
                            </div>
                        </div>
                        <div class="form-group">
                            <label class="form-lbl">${esc(tr('lbl_level'))}</label>
                            <div class="segmented compact">
                                <button type="button" class="${Number(f.level) === 0 ? 'active' : ''}" data-action="sf-pick" data-field="level" data-val="0">${esc(tr('lvl_bach_short'))}</button>
                                <button type="button" class="${Number(f.level) >= 1 ? 'active' : ''}" data-action="sf-pick" data-field="level" data-val="1">${esc(tr('lvl_mag_short'))}</button>
                            </div>
                        </div>
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_kind'))}</label>
                        <div class="segmented compact">
                            <button type="button" class="${f.with_lecture ? 'active' : ''}" data-action="sf-pick" data-field="with_lecture" data-val="1">${esc(tr('lec_badge'))}</button>
                            <button type="button" class="${!f.with_lecture ? 'active' : ''}" data-action="sf-pick" data-field="with_lecture" data-val="0">${esc(tr('lab_badge'))}</button>
                        </div>
                    </div>
                </div>
                ${f.id ? `
                    <button class="btn btn-danger btn-block" style="margin-bottom:8px;" data-action="del-stream" data-id="${f.id}" data-armed="${ctx.confirmDel ? '1' : '0'}">
                        ${esc(ctx.confirmDel ? tr('confirm_del_btn') : tr('delete_btn'))}
                    </button>` : ''}
                <div class="sheet-sticky-foot">
                    <button class="btn btn-primary btn-block" data-action="save-stream-form">${esc(tr('save_btn'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'disc-picker') {
            sheetBody.innerHTML = `
                <div class="sheet-sticky-head">
                    <div class="sheet-title-row">
                        <div class="sheet-title-left">
                            <div class="t-lg" style="min-width:0;">${esc(tr('disc_pick_existing'))}</div>
                        </div>
                    </div>
                    <input id="discPickerSearch" class="field-input" style="margin-top:8px;" placeholder="${esc(tr('disc_search_ph'))}" value="${esc(ctx.q || '')}" data-action="disc-picker-search">
                </div>
                <div id="discPickerBody">${renderDiscPickerBody(ctx.q || '', ctx.current || '')}</div>`;
            return;
        }

        if (ctx.type === 'role-picker') {
            const u = ctx.user;
            const cleanName = (u.teacher_short_name || u.full_name || '').replace(/\s*\(.*?\)\s*/g, '');
            const roles = ['teacher', 'viewer', 'admin'];
            sheetBody.innerHTML = `
                ${sheetHeader(cleanName)}
                <div class="t-xs muted" style="margin-bottom:12px;">${esc(tr('lbl_role'))}</div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                    ${roles.map((r) => `
                        <button type="button" class="btn ${u.role === r ? 'btn-primary' : 'btn-ghost'} btn-block" style="justify-content:space-between;" data-action="set-user-role" data-uid="${u.id}" data-role="${r}">
                            <span>${esc(roleName(r, true))}</span>
                            ${u.role === r ? '<span>✓</span>' : ''}
                        </button>`).join('')}
                </div>`;
            return;
        }

        if (ctx.type === 'user-form') {
            const uf = ctx.form || (ctx.form = { full_name: '', role: 'viewer', teacher_id: null });
            const staffList = (state.teachers || []).filter((t) => !t.is_vacancy);
            sheetBody.innerHTML = `
                ${sheetHeader(tr('u_form_new'))}
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_fio'))}</label>
                    <input id="ufName" class="field-input" value="${esc(uf.full_name)}" placeholder="${esc(tr('ph_fio'))}">
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_role'))}</label>
                    <div class="segmented compact">
                        ${['viewer', 'teacher', 'admin'].map((r) => `
                            <button type="button" class="${uf.role === r ? 'active' : ''}" data-action="uf-pick-role" data-val="${r}">${esc(roleName(r))}</button>`).join('')}
                    </div>
                </div>
                ${uf.role === 'teacher' ? `
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_link_teacher'))}</label>
                    <div class="picker-list">
                        <button type="button" class="picker-item ${!uf.teacher_id ? 'active' : ''}" data-action="uf-pick-teacher" data-tid="">
                            <span>${esc(tr('link_teacher_auto'))}</span>
                            ${!uf.teacher_id ? '<span>✓</span>' : ''}
                        </button>
                        ${staffList.map((t) => `
                            <button type="button" class="picker-item ${uf.teacher_id === t.id ? 'active' : ''}" data-action="uf-pick-teacher" data-tid="${t.id}">
                                <span>${esc(t.full_name)}</span>
                                ${uf.teacher_id === t.id ? '<span>✓</span>' : ''}
                            </button>`).join('')}
                    </div>
                </div>` : ''}
                <div class="sheet-sticky-foot">
                    <button class="btn btn-primary btn-block" data-action="save-user-form">${esc(tr('save_btn'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'dept-form') {
            const d = state.department;
            sheetBody.innerHTML = `
                ${sheetHeader(tr('dept_title'))}
                <div class="form-section-card">
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_dept_ru'))}</label>
                        <input id="dfNameRu" class="field-input" value="${esc(d.name_ru)}">
                    </div>
                    <div class="form-group">
                        <label class="form-lbl">${esc(tr('lbl_dept_kk'))}</label>
                        <input id="dfNameKk" class="field-input" value="${esc(d.name_kk)}">
                    </div>
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label class="form-lbl">${esc(tr('lbl_acad_year'))}</label>
                            <input id="dfYear" class="field-input num" value="${esc(d.academic_year)}">
                        </div>
                        <div class="form-group">
                            <label class="form-lbl">${esc(tr('lbl_base_norm'))}</label>
                            <input id="dfNorm" type="number" step="1" class="field-input num" value="${d.norm_credits}">
                        </div>
                    </div>
                </div>
                <div class="sheet-sticky-foot">
                    <button class="btn btn-primary btn-block" data-action="save-dept-form">${esc(tr('save_btn'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'user-profile-form') {
            const fn = ctx.full_name || '';
            sheetBody.innerHTML = `
                ${sheetHeader(tr('my_profile_edit_title'))}
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('lbl_fio'))}</label>
                    <input id="upFullName" class="field-input" value="${esc(fn)}" placeholder="${esc(tr('ph_fio'))}">
                </div>
                <button class="btn btn-primary btn-block" data-action="save-user-profile">${esc(tr('save_btn'))}</button>`;
            return;
        }

        if (ctx.type === 'import-sheet') {
            state.importReplace = false;
            const tplUrl = `/api/tma/export/template-csv?dl_token=${encodeURIComponent(state.dlToken)}`;
            const uploadCloudSvg = icon('upload', 24, '', 2);
            const downloadSvg = icon('download', 14, '', 2);

            sheetBody.innerHTML = `
                ${sheetHeader(tr('import_title'), '', esc(tr('import_desc')))}
                <div class="import-sheet-wrap">
                    <div class="segmented import-mode-seg" role="group">
                        <button type="button" class="active" data-action="set-import-mode" data-mode="append">
                            ${esc(tr('import_mode_append'))}
                        </button>
                        <button type="button" class="" data-action="set-import-mode" data-mode="replace">
                            ${esc(tr('import_mode_replace'))}
                        </button>
                    </div>
                    <div id="importModeHint" class="import-mode-hint">${esc(tr('import_mode_append_desc'))}</div>

                    <input type="file" id="importFileInput" accept=".xlsx,.xls,.csv,.tsv" style="display:none;">
                    <button type="button" class="import-dropzone" data-action="trigger-import-file">
                        <div class="import-dropzone-icon">${uploadCloudSvg}</div>
                        <div class="import-dropzone-title">${esc(tr('import_drop_title'))}</div>
                        <div class="import-dropzone-sub">${esc(tr('import_drop_sub'))}</div>
                    </button>

                    <button type="button" class="import-tpl-btn" data-action="ext-download" data-url="${esc(tplUrl)}" data-fn="uniload_import_template.csv">
                        ${downloadSvg}
                        <span>${esc(tr('import_template_action'))}</span>
                    </button>

                    <details class="import-details">
                        <summary class="import-details-sum">${esc(tr('import_paste_toggle'))}</summary>
                        <div class="import-details-body">
                            <textarea id="importPasteText" rows="3" class="field-input" placeholder="${esc(tr('import_paste_ph'))}"></textarea>
                            <button type="button" class="btn btn-ghost btn-block btn-sm" style="margin-top:8px;" data-action="submit-import-paste">
                                ${esc(tr('import_run_btn'))}
                            </button>
                        </div>
                    </details>

                    <div class="import-dev-footer">
                        <span class="muted t-xs">${esc(tr('import_dev_tools'))}</span>
                        <div class="import-dev-actions">
                            <button type="button" class="link-btn t-xs" data-action="reset-workspace" data-mode="demo">${esc(tr('reset_demo_btn'))}</button>
                            <span class="muted" style="opacity:0.4;">•</span>
                            <button type="button" class="link-btn t-xs" style="color:var(--err);" data-action="reset-workspace" data-mode="empty">${esc(tr('reset_empty_btn'))}</button>
                        </div>
                    </div>
                </div>`;
            return;
        }

        if (ctx.type === 'bulk') {
            const selected = state.streams.filter((s) => state.bulkIds.has(s.id));
            const sumCr = selected.reduce((a, s) => a + s.credits, 0);
            const staffSorted = state.teachers.filter((t) => !t.is_vacancy).sort((a, b) => b.free - a.free);
            const vacSorted = state.teachers.filter((t) => t.is_vacancy).sort((a, b) => (Number(!!a.is_pool) - Number(!!b.is_pool)) || (b.free - a.free));
            sheetBody.innerHTML = `
                ${sheetHeader(`${tr('bulk_assign_btn')} (${selected.length})`)}
                <div class="t-sm muted num" style="margin-bottom:12px;">Σ <strong>${fmt(sumCr)} ${esc(tr('cr'))}</strong> (${Math.round(sumCr * 30)} ${esc(tr('hr'))})</div>
                <div class="t-xs fw-7 muted" style="margin-bottom:7px;">${esc(tr('all_teachers'))}</div>
                ${staffSorted.map((t) => `
                    <div class="cand-row">
                        <div>
                            <div class="t-md">${esc(t.short_name)}</div>
                            <div class="t-xs muted num">${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (${t.free >= 0 ? '+' : ''}${fmt(t.free)} ${esc(tr('free_rem'))})</div>
                        </div>
                        <button class="btn btn-primary btn-sm" data-action="exec-bulk" data-tid="${t.id}">${esc(tr('assign_1tap'))}</button>
                    </div>`).join('')}
                ${vacSorted.length ? `
                    <div class="t-xs fw-7 muted" style="margin:14px 0 7px;">${esc(tr('vac_section_title'))}</div>
                    ${vacSorted.map((t) => `
                        <div class="cand-row">
                            <div>
                                <div class="t-md" style="display:flex;align-items:center;gap:6px;">
                                    <span>${esc(t.short_name)}</span>
                                    <span class="pill ${t.is_pool ? 'pill-mag' : 'pill-vac'}">${esc(t.is_pool ? tr('pool_badge') : tr('vac_badge'))}</span>
                                </div>
                                <div class="t-xs muted num">${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (${t.free >= 0 ? '+' : ''}${fmt(t.free)} ${esc(tr('free_rem'))})</div>
                            </div>
                            <button class="btn btn-ghost btn-sm" data-action="exec-bulk" data-tid="${t.id}">${esc(tr('assign_vac_btn'))}</button>
                        </div>`).join('')}` : ''}`;
            return;
        }

        if (ctx.type === 'stream-filters') {
            sheetBody.innerHTML = `
                ${sheetHeader(tr('filters_title'))}
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('filter_sem_lbl'))}</label>
                    <div class="segmented" style="margin-bottom:4px;">
                        <button type="button" class="${state.streamSem === '' ? 'active' : ''}" data-action="set-stream-sem" data-val="">${esc(tr('f_all'))}</button>
                        <button type="button" class="${state.streamSem === '1' ? 'active' : ''}" data-action="set-stream-sem" data-val="1">${esc(tr('f_sem1_full'))}</button>
                        <button type="button" class="${state.streamSem === '2' ? 'active' : ''}" data-action="set-stream-sem" data-val="2">${esc(tr('f_sem2_full'))}</button>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('filter_comp_lbl'))}</label>
                    <div class="segmented" style="margin-bottom:4px;">
                        <button type="button" class="${!state.streamSplit ? 'active' : ''}" data-action="set-stream-split" data-val="0">${esc(tr('filter_any'))}</button>
                        <button type="button" class="${state.streamSplit ? 'active' : ''}" data-action="set-stream-split" data-val="1">${esc(tr('filter_split_only'))}</button>
                    </div>
                </div>
                <div style="display:flex;gap:8px;margin-top:14px;">
                    <button type="button" class="btn btn-ghost" style="flex:1;" data-action="clear-stream-filters">${esc(tr('filter_reset'))}</button>
                    <button type="button" class="btn btn-primary" style="flex:1;" data-action="close-sheet">${esc(tr('filter_done'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'note') {
            sheetBody.innerHTML = `
                ${sheetHeader(tr('my_note_btn'))}
                <textarea id="teacherNoteText" rows="4" class="field-input" placeholder="${esc(tr('my_note_ph'))}" style="margin-bottom:10px;"></textarea>
                <button class="btn btn-primary btn-block" data-action="submit-note">${esc(tr('my_send'))}</button>`;
            return;
        }

        if (ctx.type === 'request-change') {
            const s = ctx.stream;
            const t = ctx.teacher;
            const actKind = ctx.action_kind || 'drop';
            const myCr = Number(s.my_credits || 0);
            const maxReduce = Math.max(0.5, Math.round((myCr - 0.5) * 2) / 2);
            const reqCr = Math.min(maxReduce, Math.max(0.5, Number(ctx.requested_credits || maxReduce)));
            ctx.requested_credits = reqCr;
            const delta = actKind === 'reduce' ? (reqCr - myCr) : -myCr;
            const afterYear = Math.max(0, Math.round((t.year + delta) * 10) / 10);
            const afterPct = t.target ? Math.round((afterYear / t.target) * 100) : 0;
            const afterColor = afterYear > t.target + 0.05 ? 'var(--err)' : 'var(--ok)';
            const canReduce = myCr >= 1.0;

            sheetBody.innerHTML = `
                ${sheetHeader(tr('req_change_title'))}
                <div class="card" style="background:var(--bg);padding:10px 12px;margin-bottom:12px;">
                    <div class="t-md fw-6">${esc(s.discipline)}</div>
                    <div class="t-xs muted num" style="margin-top:2px;">
                        ${esc(s.groups)} · <strong>${fmt(myCr)} ${esc(tr('cr'))}</strong> (${s.my_hours} ${esc(tr('hr'))}) · ${s.semester} ${esc(tr('sem'))}
                    </div>
                </div>
                <div class="segmented" style="margin-bottom:12px;">
                    <button type="button" class="${actKind === 'drop' ? 'active' : ''}" data-action="req-change-kind" data-val="drop">${esc(tr('req_action_drop'))}</button>
                    ${canReduce ? `<button type="button" class="${actKind === 'reduce' ? 'active' : ''}" data-action="req-change-kind" data-val="reduce">${esc(tr('req_action_reduce'))}</button>` : ''}
                    <button type="button" class="${actKind === 'transfer' ? 'active' : ''}" data-action="req-change-kind" data-val="transfer">${esc(tr('req_action_transfer'))}</button>
                </div>
                ${actKind === 'reduce' && canReduce ? `
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('req_new_share'))}</label>
                    <div class="row-between" style="background:var(--bg);border:0.5px solid var(--sep);border-radius:12px;padding:10px 12px;">
                        <span class="t-sm muted num">${Math.round(reqCr * 30)} ${esc(tr('hr'))}</span>
                        <div class="stepper num">
                            <button type="button" data-action="req-change-step" data-delta="-0.5">−</button>
                            <input id="reqChangeCredits" type="number" step="0.5" min="0.5" max="${maxReduce}" value="${reqCr}" data-action="req-change-input">
                            <button type="button" data-action="req-change-step" data-delta="0.5">+</button>
                        </div>
                    </div>
                </div>` : ''}
                <div class="card" style="background:var(--bg);padding:9px 12px;margin-bottom:12px;">
                    <div class="row-between t-xs num">
                        <span class="muted">${esc(tr('req_after_load'))}</span>
                        <strong style="color:${afterColor};">${fmt(t.year)} → ${fmt(afterYear)} / ${fmt(t.target)} ${esc(tr('cr'))} (${afterPct}%)</strong>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-lbl">${esc(tr('req_reason_lbl'))}</label>
                    <div class="chips" style="margin:0 0 8px;">
                        <button type="button" class="chip" data-action="req-reason-chip" data-val="${esc(tr('req_chip_over'))}">${esc(tr('req_chip_over'))}</button>
                        <button type="button" class="chip" data-action="req-reason-chip" data-val="${esc(tr('req_chip_sched'))}">${esc(tr('req_chip_sched'))}</button>
                        <button type="button" class="chip" data-action="req-reason-chip" data-val="${esc(tr('req_chip_prof'))}">${esc(tr('req_chip_prof'))}</button>
                    </div>
                    <textarea id="reqChangeReason" rows="2" class="field-input" placeholder="${esc(tr('req_reason_ph'))}">${esc(ctx.reason || '')}</textarea>
                </div>
                <div class="sheet-sticky-foot">
                    <button type="button" class="btn btn-primary btn-block" data-action="submit-request-change">${esc(tr('my_send'))}</button>
                </div>`;
            return;
        }

        if (ctx.type === 'pick-streams-for-teacher') {
            const t = state.teachers.find((x) => x.id === ctx.teacherId) || ctx.teacher;
            if (!t) return;
            const freeCap = Math.max(0, Number(t.free || 0));
            const avail = (state.streams || []).filter((s) => {
                const alreadyIn = (s.allocations || []).some((a) => a.teacher_id === t.id);
                if (alreadyIn) return false;
                return s.status !== 'full' || s.has_vacancy;
            });
            const streamNeed = (s) => {
                if (s.remaining > 0.05) return s.remaining;
                const vac = (s.allocations || []).find((a) => a.is_vacancy);
                return vac ? vac.credits : s.credits;
            };
            const fits = avail.filter((s) => streamNeed(s) <= freeCap + 0.05).sort((a, b) => streamNeed(b) - streamNeed(a));
            const others = avail.filter((s) => streamNeed(s) > freeCap + 0.05).sort((a, b) => streamNeed(a) - streamNeed(b));

            const renderPickRow = (s) => {
                const need = streamNeed(s);
                const vac = s.remaining <= 0.05 ? (s.allocations || []).find((a) => a.is_vacancy) : null;
                return `
                <div class="cand-row">
                    <div style="min-width:0;flex:1;">
                        <div class="t-md">${esc(s.discipline)}</div>
                        <div class="t-xs muted num">
                            ${esc(s.groups)} · ${s.semester} ${esc(tr('sem'))} · <strong>${fmt(need)} ${esc(tr('cr'))}</strong>
                            ${vac ? ` · <span class="c-warn">${esc(tr('vac_badge'))}</span>` : ''}
                        </div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" data-action="assign-picked-stream" data-sid="${s.id}" data-tid="${t.id}" data-replace-tid="${vac ? vac.teacher_id : ''}">
                        ${esc(tr('assign_1tap'))}
                    </button>
                </div>`;
            };

            const sub = `${esc(t.short_name)} · ${fmt(t.year)} / ${fmt(t.target)} ${esc(tr('cr'))} (+${fmt(freeCap)} ${esc(tr('free_rem'))})`;
            sheetBody.innerHTML = `
                ${sheetHeader(tr('pick_load_title'), '', sub)}
                ${!avail.length ? `<div class="empty-state">${esc(tr('pick_load_empty'))}</div>` : `
                    ${fits.length ? `<div class="sem-divider-title"><span>${esc(tr('pick_load_fits'))}</span><span class="num">${fits.length}</span></div>${fits.map(renderPickRow).join('')}` : ''}
                    ${others.length ? `<div class="sem-divider-title"><span>${esc(tr('pick_load_other'))}</span><span class="num">${others.length}</span></div>${others.map(renderPickRow).join('')}` : ''}
                `}`;
        }
    }

    function renderDiscPickerBody(rawQuery = '', currentDisc = '') {
        const q = (rawQuery || '').trim();
        const lower = q.toLowerCase();
        const curLower = (currentDisc || '').trim().toLowerCase();
        const groups = new Map();
        (state.streams || []).forEach((s) => {
            const key = (s.discipline_ru || s.discipline || '').trim().toLowerCase();
            if (!key) return;
            if (!groups.has(key)) {
                groups.set(key, {
                    key,
                    sample: s,
                    count: 0,
                    sems: new Set(),
                });
            }
            const g = groups.get(key);
            g.count += 1;
            if (s.semester) g.sems.add(s.semester);
        });

        const matches = Array.from(groups.values())
            .filter((g) => !lower || `${g.sample.discipline_ru || ''} ${g.sample.discipline_kk || ''} ${g.sample.discipline || ''}`.toLowerCase().includes(lower))
            .sort((a, b) => {
                const an = state.lang === 'kk' ? (a.sample.discipline_kk || a.sample.discipline_ru || '') : (a.sample.discipline_ru || a.sample.discipline || '');
                const bn = state.lang === 'kk' ? (b.sample.discipline_kk || b.sample.discipline_ru || '') : (b.sample.discipline_ru || b.sample.discipline || '');
                return an.localeCompare(bn, state.lang === 'kk' ? 'kk' : 'ru');
            });

        const createLabel = q ? `${tr('disc_create_new')}: «${q}»` : tr('disc_create_new');
        const createBtn = `
            <button type="button" class="disc-picker-create" data-action="disc-picker-new">
                <span style="min-width:0;flex:1;">${esc(createLabel)}</span>
                ${icon('chevronRight', 16, '', 2.3)}
            </button>`;

        if (!matches.length) {
            return createBtn + (q ? '' : `<div class="empty-state" style="padding:18px 0;">${esc(tr('nothing_found'))}</div>`);
        }

        const listHtml = `
            <div class="disc-picker-list">
                ${matches.map((g) => {
                    const s = g.sample;
                    const display = state.lang === 'kk'
                        ? (s.discipline_kk || s.discipline_ru || s.discipline)
                        : (s.discipline_ru || s.discipline);
                    const semsArr = Array.from(g.sems).sort((a, b) => a - b);
                    const semTxt = semsArr.length ? `${semsArr.join(', ')} ${tr('sem')}` : '';
                    const isSelected = Boolean(curLower && g.key === curLower);
                    return `
                    <button type="button" class="disc-picker-row" data-action="disc-picker-select" data-sid="${s.id}">
                        <div style="min-width:0;flex:1;">
                            <div class="disc-picker-name">${esc(display)}</div>
                            <div class="disc-picker-meta num">${esc(semTxt)}${semTxt ? ' · ' : ''}${g.count} ${esc(tr('streams_short'))}</div>
                        </div>
                        ${isSelected ? icon('check', 16, 'c-accent', 2.6) : ''}
                    </button>`;
                }).join('')}
            </div>`;
        return createBtn + listHtml;
    }

    function updateSplitDom(ctx) {
        if (!ctx || ctx.type !== 'stream' || ctx.mode !== 'split') return false;
        const s = ctx.stream;
        const used = ctx.rows.reduce((a, r) => a + Number(r.credits || 0), 0);
        const over = used > s.credits + 0.01;
        const pct = Math.min(100, Math.round((used / s.credits) * 100));
        const usedLbl = document.getElementById('splitUsedLbl');
        const fill = document.getElementById('splitMeterFill');
        const saveBtn = document.getElementById('splitSaveBtn');
        if (!usedLbl || !fill || !saveBtn) return false;
        usedLbl.className = over ? 'c-err' : 'c-ok';
        usedLbl.textContent = `${fmt(used)} ${tr('split_of')} ${fmt(s.credits)} ${tr('cr')}`;
        fill.style.width = `${pct}%`;
        fill.style.background = over ? 'var(--err)' : 'var(--accent)';
        saveBtn.disabled = over;
        saveBtn.style.opacity = over ? '0.45' : '';

        const tMap = new Map(state.teachers.map((t) => [t.id, t]));
        const origMap = new Map((s.allocations || []).map((a) => [a.teacher_id, a.credits]));
        ctx.rows.forEach((r, i) => {
            const rowEl = sheetBody.querySelector(`[data-split-row="${i}"]`);
            if (!rowEl) return;
            const inp = rowEl.querySelector('input[data-action="split-input"]');
            if (inp && document.activeElement !== inp) inp.value = String(r.credits);
            const meta = rowEl.querySelector(`[data-split-meta="${i}"]`);
            if (meta) {
                const tObj = tMap.get(Number(r.teacher_id));
                const baseWithout = tObj ? Math.max(0, tObj.year - (origMap.get(Number(r.teacher_id)) || 0)) : 0;
                const afterYear = baseWithout + Number(r.credits || 0);
                const willOver = tObj && !tObj.is_vacancy && tObj.target > 0 && afterYear > tObj.target + 0.05;
                meta.className = `t-xs num ${willOver ? 'c-err fw-6' : 'muted'}`;
                meta.textContent = `${Math.round(r.credits * 30)} ${tr('hr')}${tObj && !tObj.is_vacancy ? ` · ${fmt(afterYear)}/${fmt(tObj.target)} ${tr('cr')}` : ''}`;
            }
        });
        return true;
    }

    function renderSheet() {
        const ctx = state.sheetCtx;
        if (!ctx) return;
        const prevScroll = sheetBody ? sheetBody.scrollTop : 0;
        const allocBefore = sheetBody?.querySelector('#sheetAllocBar');
        const hBefore = allocBefore ? allocBefore.offsetHeight : 0;

        _doRenderSheet(ctx);
        syncSheetFootClass();

        if (sheetBody) {
            sheetBody.querySelectorAll('.segmented:not(.has-thumb)').forEach((s) => positionSegThumb(s, true));
            if (prevScroll > 5) {
                const allocAfter = sheetBody.querySelector('#sheetAllocBar');
                const hAfter = allocAfter ? allocAfter.offsetHeight : 0;
                const delta = hAfter - hBefore;
                sheetBody.scrollTop = Math.max(0, prevScroll + delta);
            } else {
                sheetBody.scrollTop = 0;
            }
        }
    }

        Object.assign(T, {
            backdropEl,
            sheetEl,
            sheetBody,
            a4ModalEl,
            showIosConfirm,
            showOverCapDialog,
            updateSplitDom,
            renderDiscPickerBody,
            captureAppScroll,
            restoreAppScrollIfIdle,
            syncBackBtn,
            closeTopOverlay,
            openSheet,
            closeSheet,
            refreshActiveSheet,
            fitA4InModal,
            openA4Preview,
            closeA4Preview,
            reasonText,
            renderSheetCandidatesHtml,
            renderSheet,
        });
    };
})();
