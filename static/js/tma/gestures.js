/* UniLoad TMA — Touch Gestures (Sheet Drag-to-Dismiss, Swipe-Left Delete, Long-Press Multi-Select) */
(() => {
    'use strict';
    window.TMA = window.TMA || {};

    window.TMA.initGestures = function initGestures(T) {
        const { tg, state, haptic, backdropEl, sheetEl, sheetBody } = T;
        const closeSheet = (...a) => T.closeSheet(...a);
        const enterBulkMode = (...a) => T.enterBulkMode(...a);

    // Non-passive touch drag-to-dismiss optimized for 60/120fps on iOS WKWebView (zero reflows)
    (() => {
        const handle = document.getElementById('sheetHandle');
        let startY = 0, startTime = 0, dy = 0, active = false, bodyTracking = false;
        let cachedH = 400, cachedThreshold = 200, cachedFade = 300, rafId = 0, pendingY = 0;

        const renderDragFrame = () => {
            rafId = 0;
            if (!active) return;
            sheetEl.style.transform = `translate3d(0, ${pendingY}px, 0)`;
            backdropEl.style.opacity = String(Math.max(0, 1 - pendingY / cachedFade));
        };

        const applyDrag = (delta) => {
            dy = Math.max(0, delta);
            pendingY = dy;
            if (dy >= cachedThreshold) {
                if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
                active = false;
                bodyTracking = false;
                haptic.tap('light');
                sheetEl.style.transition = '';
                backdropEl.style.transition = '';
                requestAnimationFrame(() => closeSheet({ all: true }));
                return true;
            }
            if (!rafId) rafId = requestAnimationFrame(renderDragFrame);
            return false;
        };

        const beginDrag = (y) => {
            startY = y;
            startTime = Date.now();
            dy = 0;
            pendingY = 0;
            active = true;
            cachedH = sheetEl.offsetHeight || 400;
            cachedThreshold = Math.max(180, Math.round(cachedH * 0.48));
            cachedFade = Math.max(240, cachedH * 0.75);
            sheetEl.style.transition = 'none';
            backdropEl.style.transition = 'none';
        };

        const finishDrag = () => {
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            if (!active) {
                bodyTracking = false;
                return;
            }
            active = false;
            bodyTracking = false;
            const elapsed = Math.max(1, Date.now() - startTime);
            const velocity = dy / elapsed;
            sheetEl.style.transition = '';
            backdropEl.style.transition = '';
            if (dy > 75 || (dy > 32 && velocity > 0.45)) {
                closeSheet({ all: true });
            } else {
                sheetEl.style.transform = '';
                backdropEl.style.opacity = '';
            }
        };

        handle.addEventListener('touchstart', (e) => {
            bodyTracking = false;
            beginDrag(e.touches[0].clientY);
        }, { passive: false });

        handle.addEventListener('touchmove', (e) => {
            if (!active) return;
            e.preventDefault();
            e.stopPropagation();
            applyDrag(e.touches[0].clientY - startY);
        }, { passive: false });

        handle.addEventListener('touchend', finishDrag);
        handle.addEventListener('touchcancel', finishDrag);

        // Body swipe-to-dismiss: never interrupt normal scrolling or horizontal card swipes
        let canPullFromBody = false;
        let bodyStartX = 0;
        const PULL_THRESHOLD = 28;

        sheetBody.addEventListener('touchstart', (e) => {
            bodyStartX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            startTime = Date.now();
            dy = 0;
            const isInteractive = !!e.target.closest('button, [data-action], [data-swipeable="1"], input, a, textarea, .picker-item, .teacher-chip, .stepper, .chip');
            canPullFromBody = (sheetBody.scrollTop <= 1) && !isInteractive;
        }, { passive: true });

        sheetBody.addEventListener('touchmove', (e) => {
            const curX = e.touches[0].clientX;
            const curY = e.touches[0].clientY;
            if (!active) {
                if (!canPullFromBody) return;
                if (sheetBody.scrollTop > 1 || Math.abs(curX - bodyStartX) > 10) {
                    canPullFromBody = false;
                    return;
                }
                const delta = curY - startY;
                if (delta < -6) {
                    canPullFromBody = false;
                    return;
                }
                if (delta > PULL_THRESHOLD) {
                    e.preventDefault();
                    e.stopPropagation();
                    beginDrag(curY);
                }
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            applyDrag(curY - startY);
        }, { passive: false });

        sheetBody.addEventListener('touchend', () => {
            canPullFromBody = false;
            finishDrag();
        });
        sheetBody.addEventListener('touchcancel', () => {
            canPullFromBody = false;
            finishDrag();
        });

        backdropEl.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    })();

    // Unified Gesture Engine: Horizontal Swipe-Left (Delete/Unassign) + Long-Press (450ms Multi-Select)
    // Cancels both swipe and long-press if vertical movement |dy| > 8px so vertical scrolling is never blocked.
    (() => {
        const LONG_PRESS_MS = 450;
        const SCROLL_CANCEL_PX = 8;

        let cell = null, card = null, delBtn = null, sx = 0, sy = 0, dx = 0, base = 0, lock = null, raf = 0, lpTimer = 0, cardW = 320, isFullSwipe = false;

        const clearLp = () => {
            if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; }
        };

        const closeAllSwiped = (exceptCell = null) => {
            document.querySelectorAll('.swipe-card.swiped, .swipe-card.swiping').forEach((c) => {
                const uc = c.querySelector('[data-swipeable="1"]');
                if (uc !== exceptCell) {
                    c.classList.remove('swiped', 'swiping', 'full-swipe');
                    const db = c.querySelector('.swipe-del-btn');
                    if (db) {
                        db.style.transition = '';
                        db.style.width = '';
                    }
                    if (uc) {
                        uc.classList.remove('swiped');
                        uc.style.transition = '';
                        uc.style.transform = '';
                    }
                }
            });
        };

        const triggerLongPress = (targetEl) => {
            if (!targetEl || !state.perms.has('assign')) return;
            const scope = targetEl.dataset.scope;
            const id = Number(targetEl.dataset.id);
            if (!scope || !id) return;
            closeAllSwiped();
            state.lastLongPressAt = Date.now();
            tg?.HapticFeedback?.impactOccurred?.('medium');
            enterBulkMode(scope, id);
        };

        const renderSwipe = () => {
            raf = 0;
            if (!cell) return;
            cell.style.transform = `translate3d(${dx}px, 0, 0)`;
            if (delBtn) {
                delBtn.style.width = `${Math.max(96, Math.abs(dx))}px`;
            }
        };

        const cleanupCellListeners = () => {
            clearLp();
            if (raf) { cancelAnimationFrame(raf); raf = 0; }
            if (cell) {
                cell.removeEventListener('touchmove', onCellTouchMove);
                cell.removeEventListener('touchend', onCellTouchEnd);
                cell.removeEventListener('touchcancel', onCellTouchEnd);
            }
            cell = null;
            card = null;
            delBtn = null;
            lock = null;
        };

        const onCellTouchMove = (e) => {
            if (!cell || !card) return;
            const mx = e.touches[0].clientX - sx;
            const my = e.touches[0].clientY - sy;

            if (Math.abs(my) > SCROLL_CANCEL_PX) {
                clearLp();
                if (!lock) {
                    lock = 'y';
                    cleanupCellListeners();
                    return;
                }
            }
            if (Math.abs(mx) > SCROLL_CANCEL_PX) {
                clearLp();
            }

            if (!cell.hasAttribute('data-swipeable') || state.bulkMode) return;

            if (!lock) {
                if (Math.abs(mx) < 6 && Math.abs(my) < 6) return;
                if (Math.abs(mx) > Math.abs(my) * 1.25 && (mx < 0 || base < 0)) {
                    lock = 'x';
                    clearLp();
                    sx = e.touches[0].clientX;
                    cell.style.transition = 'none';
                    if (delBtn) delBtn.style.transition = 'none';
                    card.classList.add('swiping');
                } else {
                    lock = 'y';
                    cleanupCellListeners();
                    return;
                }
            }
            if (lock !== 'x') return;
            if (e.cancelable) e.preventDefault();
            const fullThreshold = Math.max(150, Math.round(cardW * 0.52));
            dx = Math.max(-cardW, Math.min(0, base + (e.touches[0].clientX - sx)));
            const nowFull = dx <= -fullThreshold;
            if (nowFull !== isFullSwipe) {
                isFullSwipe = nowFull;
                card.classList.toggle('full-swipe', isFullSwipe);
                if (isFullSwipe) tg?.HapticFeedback?.impactOccurred?.('medium');
            }
            if (!raf) raf = requestAnimationFrame(renderSwipe);
        };

        const onCellTouchEnd = () => {
            clearLp();
            if (raf) { cancelAnimationFrame(raf); raf = 0; }
            if (lock === 'x') {
                state.lastSwipeAt = Date.now();
                if (cell && card) {
                    const targetCell = cell;
                    const targetCard = card;
                    const targetDel = delBtn || targetCard.querySelector('.swipe-del-btn');
                    targetCell.style.transition = '';
                    if (targetDel) targetDel.style.transition = '';
                    targetCard.classList.remove('swiping');
                    if (isFullSwipe) {
                        targetCard.dataset.swipeRemoving = '1';
                        targetCard.classList.add('swiped', 'full-swipe');
                        targetCell.style.transition = 'transform 0.20s cubic-bezier(0.32, 0.72, 0, 1)';
                        targetCell.style.transform = 'translate3d(-100%, 0, 0)';
                        if (targetDel) {
                            targetDel.style.transition = 'width 0.18s cubic-bezier(0.32, 0.72, 0, 1)';
                            targetDel.style.width = '100%';
                        }
                        const h = targetCard.offsetHeight;
                        targetCard.style.height = `${h}px`;
                        void targetCard.offsetHeight;
                        setTimeout(() => targetCard.classList.add('collapsing'), 90);
                        isFullSwipe = false;
                        cleanupCellListeners();
                        setTimeout(() => { if (targetDel) targetDel.click(); }, 230);
                        return;
                    }
                    targetCard.classList.remove('full-swipe');
                    if (dx < -34) {
                        targetCell.classList.add('swiped');
                        targetCard.classList.add('swiped');
                        targetCell.style.transform = 'translate3d(-96px, 0, 0)';
                        if (targetDel) targetDel.style.width = '96px';
                    } else {
                        targetCell.classList.remove('swiped');
                        targetCard.classList.remove('swiped');
                        targetCell.style.transform = '';
                        if (targetDel) targetDel.style.width = '';
                    }
                }
            }
            isFullSwipe = false;
            cleanupCellListeners();
        };

        document.addEventListener('touchstart', (e) => {
            const target = e.target.closest('[data-swipeable="1"], [data-selectable="1"]');
            if (!e.target.closest('.swipe-del-btn')) closeAllSwiped(target);
            cleanupCellListeners();
            if (!target || e.target.closest('button')) return;

            cell = target;
            card = target.closest('.swipe-card');
            delBtn = card ? card.querySelector('.swipe-del-btn') : null;
            cardW = card ? (card.offsetWidth || 320) : 320;
            isFullSwipe = false;
            sx = e.touches[0].clientX;
            sy = e.touches[0].clientY;
            base = cell.classList.contains('swiped') ? -96 : 0;
            dx = base;
            lock = null;

            if (target.dataset.selectable === '1' && state.perms.has('assign')) {
                const capturedTarget = target;
                lpTimer = setTimeout(() => {
                    lpTimer = 0;
                    if (lock === 'x' || lock === 'y') return;
                    cleanupCellListeners();
                    triggerLongPress(capturedTarget);
                }, LONG_PRESS_MS);
            }

            if (card) {
                cell.addEventListener('touchmove', onCellTouchMove, { passive: false });
                cell.addEventListener('touchend', onCellTouchEnd, { passive: true });
                cell.addEventListener('touchcancel', onCellTouchEnd, { passive: true });
            }
        }, { passive: true });

        document.addEventListener('contextmenu', (e) => {
            const target = e.target.closest('[data-selectable="1"]');
            if (target && state.perms.has('assign') && !e.target.closest('button')) {
                e.preventDefault();
                cleanupCellListeners();
                triggerLongPress(target);
            }
        });

        T.resetSwipeCard = (cardEl) => {
            if (!cardEl) return;
            delete cardEl.dataset.swipeRemoving;
            cardEl.classList.remove('collapsing', 'swiped', 'swiping', 'full-swipe');
            cardEl.style.height = '';
            const uc = cardEl.querySelector('[data-swipeable="1"]');
            if (uc) {
                uc.classList.remove('swiped');
                uc.style.transition = '';
                uc.style.transform = '';
            }
            const db = cardEl.querySelector('.swipe-del-btn');
            if (db) {
                db.style.transition = '';
                db.style.width = '';
            }
        };
    })();

    };
})();
