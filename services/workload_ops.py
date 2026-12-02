"""Workload operations for the mobile app: stream listing, candidate scoring,
split allocations, bulk assignment, overload rebalancing, undo snapshots,
and teacher self-service.

One load item (учебный поток) can be shared by several teachers; each share is a row
in `assignments` with its own assigned_credits. 1 credit = 30 academic hours."""
import re

from database import get_db

HOURS_PER_CREDIT = 30.0
EPS = 1e-6
STEP = 0.5  # smallest credit share when splitting
SPECIAL_CODES = {'ВАК1', 'ВАК2', 'ВАК3', 'ВАК4', 'МАГИСТР', 'САҒАТ'}


class OpError(ValueError):
    """Validation error with a translatable code."""
    def __init__(self, code, **params):
        super().__init__(code)
        self.code = code
        self.params = params


def _is_vacancy(code, flag=0):
    c = (code or '').upper()
    return bool(flag) or c.startswith('ВАК') or c in ('МАГИСТР', 'САҒАТ')


def _is_pool(code):
    return (code or '').upper() in ('МАГИСТР', 'САҒАТ')


def _name(row, lang, base='name'):
    d = dict(row) if not isinstance(row, dict) else row
    return (d.get(f'{base}_kk') if lang == 'kk' and d.get(f'{base}_kk') else d.get(f'{base}_ru')) or d.get(base, '')


# ---------------------------------------------------------------- read models

def teacher_totals(conn):
    """{teacher_id: {'sem1':x,'sem2':y,'year':z}} in a single query."""
    rows = conn.execute("""
        SELECT a.teacher_id, d.semester, SUM(a.assigned_credits) AS cr
        FROM assignments a
        JOIN load_items li ON li.id = a.load_item_id
        JOIN disciplines d ON d.id = li.discipline_id
        GROUP BY a.teacher_id, d.semester
    """).fetchall()
    out = {}
    for r in rows:
        t = out.setdefault(r['teacher_id'], {'sem1': 0.0, 'sem2': 0.0, 'year': 0.0})
        t['sem1' if r['semester'] == 1 else 'sem2'] += r['cr']
        t['year'] += r['cr']
    return out


def list_teachers(lang):
    conn = get_db()
    totals = teacher_totals(conn)
    rows = conn.execute("""
        SELECT id, full_name, short_name, code, position_ru, position_kk, degree_ru, degree_kk, rate,
               target_credits_sem1, target_credits_sem2, target_credits_year, competencies,
               COALESCE(is_vacancy, 0) AS is_vacancy
        FROM teachers WHERE is_active = 1 ORDER BY is_vacancy ASC, short_name ASC
    """).fetchall()
    conn.close()
    out = []
    for r in rows:
        tot = totals.get(r['id'], {'sem1': 0.0, 'sem2': 0.0, 'year': 0.0})
        target = r['target_credits_year'] or r['rate'] * 65.0
        pct = round(tot['year'] / target * 100) if target else 0
        status = 'overload' if tot['year'] > target + 0.05 else ('underload' if pct < 90 else 'normal')
        t_sem1 = r['target_credits_sem1'] or (target / 2.0)
        t_sem2 = r['target_credits_sem2'] or (target / 2.0)
        out.append({
            'id': r['id'],
            'full_name': r['full_name'],
            'short_name': r['short_name'],
            'code': r['code'],
            'is_vacancy': _is_vacancy(r['code'], r['is_vacancy']),
            'is_pool': _is_pool(r['code']),
            'position': (r['position_kk'] if lang == 'kk' and r['position_kk'] else r['position_ru']),
            'position_ru': r['position_ru'] or '',
            'position_kk': r['position_kk'] or '',
            'degree': (r['degree_kk'] if lang == 'kk' and r['degree_kk'] else r['degree_ru']),
            'degree_ru': r['degree_ru'] or '',
            'degree_kk': r['degree_kk'] or '',
            'rate': r['rate'],
            'target_sem1': r['target_credits_sem1'],
            'target_sem2': r['target_credits_sem2'],
            'target': round(target, 1),
            'sem1': round(tot['sem1'], 1),
            'sem2': round(tot['sem2'], 1),
            'sem1_warn': bool(t_sem1 > 0 and tot['sem1'] > t_sem1 * 1.15 + 0.05),
            'sem2_warn': bool(t_sem2 > 0 and tot['sem2'] > t_sem2 * 1.15 + 0.05),
            'year': round(tot['year'], 1),
            'hours': round(tot['year'] * HOURS_PER_CREDIT),
            'free': round(target - tot['year'], 1),
            'percent': pct,
            'status': status,
            'competencies': r['competencies'] or '',
        })
    return out


def _allocations(conn, item_ids=None):
    sql = """SELECT a.load_item_id, a.teacher_id, t.short_name, t.code,
                    COALESCE(t.is_vacancy, 0) AS is_vacancy, a.assigned_credits
             FROM assignments a JOIN teachers t ON t.id = a.teacher_id"""
    params = ()
    if item_ids is not None:
        if not item_ids:
            return {}
        sql += f" WHERE a.load_item_id IN ({','.join('?' * len(item_ids))})"
        params = tuple(item_ids)
    out = {}
    for r in conn.execute(sql + " ORDER BY a.assigned_credits DESC, t.short_name", params):
        out.setdefault(r['load_item_id'], []).append({
            'teacher_id': r['teacher_id'],
            'short_name': r['short_name'],
            'code': r['code'],
            'is_vacancy': _is_vacancy(r['code'], r['is_vacancy']),
            'credits': round(r['assigned_credits'], 2),
        })
    return out


def _stream_dict(r, allocs, lang):
    assigned = round(sum(a['credits'] for a in allocs), 2)
    remaining = round(max(0.0, r['credits'] - assigned), 2)
    return {
        'id': r['id'],
        'discipline_id': r['discipline_id'],
        'discipline': _name(r, lang),
        'discipline_ru': r['name_ru'] or r['name'],
        'discipline_kk': r['name_kk'] or r['name_ru'] or r['name'],
        'semester': r['semester'],
        'level': r['degree_level'],            # 0 bachelor, 1 master, 2 doctorate
        'groups': r['groups'],
        'students': r['student_count'] or 0,
        'subgroups': r['subgroups_count'] or 0,
        'with_lecture': r['has_lecture'] == 1,
        'credits': round(r['credits'], 2),
        'hours': round(r['credits'] * HOURS_PER_CREDIT),
        'allocations': allocs,
        'assigned': assigned,
        'remaining': remaining,
        'has_vacancy': any(a['is_vacancy'] for a in allocs),
        'is_split': len(allocs) > 1,
        'status': 'free' if assigned < EPS else ('partial' if remaining > EPS else 'full'),
    }


_STREAM_SQL = """
    SELECT li.id, li.discipline_id, li.groups, li.student_count, li.subgroups_count,
           li.has_lecture, li.credits, li.degree_level,
           d.name, d.name_ru, d.name_kk, d.semester
    FROM load_items li JOIN disciplines d ON d.id = li.discipline_id
"""


def list_streams(lang, teacher_id=None):
    conn = get_db()
    allocs = _allocations(conn)
    rows = conn.execute(_STREAM_SQL + " ORDER BY d.semester, d.name_ru, li.item_order, li.id").fetchall()
    conn.close()
    out = [_stream_dict(r, allocs.get(r['id'], []), lang) for r in rows]
    if teacher_id is not None:
        out = [s for s in out if any(a['teacher_id'] == teacher_id for a in s['allocations'])]
    return out


def get_stream(conn, item_id, lang):
    r = conn.execute(_STREAM_SQL + " WHERE li.id = ?", (item_id,)).fetchone()
    if not r:
        raise OpError('not_found')
    return _stream_dict(r, _allocations(conn, [item_id]).get(item_id, []), lang)


# ---------------------------------------------------------------- recommendations

_WORD = re.compile(r'[\w]+', re.UNICODE)


def _stems(text):
    tokens = set()
    for w in _WORD.findall((text or '').lower()):
        if len(w) >= 4:
            tokens.add(w[:5])
        elif w in ('икт', 'акт', 'web', 'sql', 'iot', 'сет', 'баз'):
            tokens.add(w)
    return tokens


def score_candidates(stream, teachers, competencies, degrees, extra_load=None, need_override=None):
    """Ranks teachers for a stream. Score 0..100 from three signals:
         capacity 45%  free annual credits vs credits needed
         profile  35%  overlap between discipline name and teacher competencies
         semester 20%  free credits in the stream's semester (keeps semesters balanced)
    Hard rule: master/doctorate streams are never offered to master's students."""
    need = need_override if need_override is not None else (
        stream['remaining'] if stream['remaining'] > EPS else stream['credits']
    )
    disc_text = f"{stream.get('discipline', '')} {stream.get('discipline_ru', '')}"
    disc = _stems(disc_text)
    is_general_it = bool({'инфор', 'цифро', 'компь', 'прогр', 'данных', 'ақпар'} & disc)
    current = {a['teacher_id'] for a in stream['allocations']}
    extra_load = extra_load or {}
    ranked = []

    for t in teachers:
        degree = (degrees.get(t['id']) or '').lower()
        if stream['level'] >= 1 and 'магистрант' in degree:
            continue

        added_raw = extra_load.get(t['id'], 0.0)
        if isinstance(added_raw, dict):
            added_year = float(added_raw.get(1, 0.0)) + float(added_raw.get(2, 0.0))
            added_sem = float(added_raw.get(stream['semester'], 0.0))
        else:
            added_year = float(added_raw)
            added_sem = float(added_raw)

        cur_year = t['year'] + added_year
        free = t['target'] - cur_year
        sem_key, sem_target = ('sem1', t['target_sem1']) if stream['semester'] == 1 else ('sem2', t['target_sem2'])
        sem_norm = sem_target or (t['target'] / 2.0)
        sem_cur = t[sem_key] + added_sem
        sem_free = sem_norm - sem_cur

        cap = max(0.0, min(1.0, free / need)) if need else 0.0
        comp_words = _stems(competencies.get(t['id'], ''))
        overlap = len(disc & comp_words)
        prof = min(1.0, overlap / max(1, min(2, len(disc)))) if overlap else (0.35 if is_general_it and comp_words else 0.0)
        sem = max(0.0, min(1.0, sem_free / need)) if need else 0.0

        score = round(100 * (0.45 * cap + 0.35 * prof + 0.20 * sem))
        if sem_norm > 0 and (sem_cur + need) > sem_norm * 1.15:
            score = max(0, score - 15)

        is_senior = any(k in degree for k in ('к.т.н', 'к.ф.-м', 'т.ғ.к', 'ф.-м.ғ', 'доцент', 'профессор', 'phd', 'доктор'))
        if stream['level'] >= 1:
            score = min(100, score + 10) if is_senior else round(score * 0.65)
        if t.get('is_vacancy'):
            score = round(score * 0.72)  # Prefer real faculty over unfilled vacancies

        reasons = []
        if overlap > 0:
            reasons.append({'code': 'profile'})
        if stream['level'] >= 1 and is_senior:
            reasons.append({'code': 'senior_degree'})
        if free >= need - EPS:
            reasons.append({'code': 'free', 'value': round(free, 1)})
        elif free > 0:
            reasons.append({'code': 'partial_free', 'value': round(free, 1)})
        else:
            reasons.append({'code': 'overload', 'value': round(need - free, 1)})
        if sem_free >= need - EPS:
            reasons.append({'code': 'sem_ok', 'sem': stream['semester']})
        elif sem_free < 0:
            reasons.append({'code': 'sem_busy'})

        cur_pct = round(cur_year / t['target'] * 100) if t['target'] else 0
        after_year = round(cur_year + need, 1)
        after_pct = round(after_year / t['target'] * 100) if t['target'] else 0

        ranked.append({
            'teacher_id': t['id'],
            'short_name': t['short_name'],
            'code': t['code'],
            'position': t['position'],
            'is_vacancy': t.get('is_vacancy', False),
            'is_pool': t.get('is_pool', False),
            'score': max(0, min(99, score)),
            'free': round(free, 1),
            'sem_free': round(sem_free, 1),
            'year': round(cur_year, 1),
            'target': t['target'],
            'percent': cur_pct,
            'after_year': after_year,
            'after_percent': after_pct,
            'already': t['id'] in current,
            'reasons': reasons,
        })
    ranked.sort(key=lambda c: (c['is_vacancy'], -c['score'], -c['free']))
    return ranked


def _teacher_meta(conn):
    comp, deg = {}, {}
    for r in conn.execute("SELECT id, competencies, degree_ru FROM teachers"):
        comp[r['id']] = r['competencies']
        deg[r['id']] = r['degree_ru']
    return comp, deg


def candidates_for(item_id, lang, limit=3):
    conn = get_db()
    stream = get_stream(conn, item_id, lang)
    comp, deg = _teacher_meta(conn)
    conn.close()
    ranked = score_candidates(stream, list_teachers(lang), comp, deg)
    top = [c for c in ranked if not c['already'] and not c['is_vacancy']][:limit]
    if len(top) < limit:
        top += [c for c in ranked if not c['already'] and c not in top][:limit - len(top)]
    return stream, top, ranked


def suggestions(lang):
    """Produces two kinds of concrete 1-tap actions:
      1. kind='allocate'  — assign free/partial streams to best available staff (never >100%)
      2. kind='rebalance' — transfer concrete stream shares off overloaded faculty (>105%)
                            to underloaded real staff with matching competencies (never >100%)."""
    conn = get_db()
    comp, deg = _teacher_meta(conn)
    conn.close()
    teachers = list_teachers(lang)
    t_by_id = {t['id']: t for t in teachers}
    streams = list_streams(lang)
    extra = {}  # {teacher_id: {1: delta_sem1, 2: delta_sem2}}
    plan = []

    def _add_extra(tid, sem, delta):
        bucket = extra.setdefault(tid, {1: 0.0, 2: 0.0})
        bucket[sem] = bucket.get(sem, 0.0) + delta

    def _extra_year(tid):
        b = extra.get(tid)
        return (b.get(1, 0.0) + b.get(2, 0.0)) if b else 0.0

    # 1. Free or partially allocated streams (strict <= 100% cap)
    for s in streams:
        if s['status'] == 'full':
            continue
        need = s['remaining']
        ranked = [
            c for c in score_candidates(s, teachers, comp, deg, extra)
            if not c['already'] and not c['is_vacancy'] and c['free'] >= need - EPS
        ]
        if not ranked:
            continue
        best = ranked[0]
        _add_extra(best['teacher_id'], s['semester'], need)
        plan.append({
            'kind': 'allocate',
            'stream': s,
            'credits': need,
            'from_teacher': None,
            'candidate': best,
        })

    # 2. Concrete overload transfers (real staff only, strict <= 100% cap)
    overloaded = sorted(
        [t for t in teachers if t['status'] == 'overload' and not t['is_vacancy']],
        key=lambda x: x['year'] - x['target'],
        reverse=True,
    )
    real_staff = [t for t in teachers if not t['is_vacancy'] and t['code'] not in SPECIAL_CODES]
    pool_fallback = [t for t in teachers if t.get('is_pool')]

    for ot in overloaded:
        cur_from_year = round(ot['year'] + _extra_year(ot['id']), 1)
        excess = round(cur_from_year - ot['target'], 1)
        if excess < 0.5:
            continue
        held = []
        for s in streams:
            for a in s['allocations']:
                if a['teacher_id'] == ot['id'] and a['credits'] >= 0.5:
                    held.append((abs(a['credits'] - excess), a['credits'], s))
        held.sort(key=lambda x: x[0])

        for _, share_cr, s in held:
            if excess < 0.5:
                break
            # Try full share transfer first; if share_cr > excess + 0.5, try partial split of excess
            transfer_cr = share_cr if share_cr <= excess + 1.0 else round(int(excess * 2) / 2.0, 2)
            if transfer_cr < 0.5:
                continue
            ranked = [
                c for c in score_candidates(s, real_staff, comp, deg, extra, need_override=transfer_cr)
                if c['teacher_id'] != ot['id'] and not c['already'] and c['free'] >= transfer_cr - EPS
            ]
            if not ranked and transfer_cr > 0.5:
                # Try fitting into the best underloaded colleague's free capacity
                candidates_with_free = [
                    c for c in score_candidates(s, real_staff, comp, deg, extra, need_override=0.5)
                    if c['teacher_id'] != ot['id'] and not c['already'] and c['free'] >= 0.5 - EPS
                ]
                if candidates_with_free:
                    best_part = candidates_with_free[0]
                    fit_cr = round(min(transfer_cr, int(best_part['free'] * 2) / 2.0), 2)
                    if fit_cr >= 0.5:
                        transfer_cr = fit_cr
                        ranked = [best_part]
            if not ranked and pool_fallback:
                ranked = [
                    c for c in score_candidates(s, pool_fallback, comp, deg, extra, need_override=transfer_cr)
                    if c['teacher_id'] != ot['id'] and not c['already']
                ]
            if not ranked:
                continue
            best = ranked[0]
            before_from_year = round(ot['year'] + _extra_year(ot['id']), 1)
            before_from_pct = round(before_from_year / ot['target'] * 100) if ot['target'] else 0
            after_from_year = round(before_from_year - transfer_cr, 1)
            after_from_pct = round(after_from_year / ot['target'] * 100) if ot['target'] else 0

            _add_extra(ot['id'], s['semester'], -transfer_cr)
            _add_extra(best['teacher_id'], s['semester'], transfer_cr)
            excess = round(excess - transfer_cr, 1)
            plan.append({
                'kind': 'rebalance',
                'stream': s,
                'credits': transfer_cr,
                'is_partial': transfer_cr < share_cr - EPS,
                'from_teacher': {
                    'teacher_id': ot['id'],
                    'short_name': t_by_id[ot['id']]['short_name'],
                    'status': ot['status'],
                    'year': before_from_year,
                    'target': ot['target'],
                    'percent': before_from_pct,
                    'after_year': after_from_year,
                    'after_percent': after_from_pct,
                },
                'candidate': best,
            })

    return plan[:12]


# ---------------------------------------------------------------- writes

def _snapshot(conn, item_ids):
    allocs = _allocations(conn, list(item_ids))
    return {str(i): [{'teacher_id': a['teacher_id'], 'credits': a['credits']} for a in allocs.get(i, [])]
            for i in item_ids}


def _write_allocations(conn, item_id, allocations):
    item = conn.execute("SELECT id, credits FROM load_items WHERE id = ?", (item_id,)).fetchone()
    if not item:
        raise OpError('not_found')

    merged = {}
    for a in allocations:
        tid = int(a['teacher_id'])
        cr = round(float(a['credits']), 2)
        if cr <= 0:
            raise OpError('bad_credits')
        merged[tid] = round(merged.get(tid, 0.0) + cr, 2)
    total = sum(merged.values())
    if total > item['credits'] + EPS:
        raise OpError('over_capacity', total=round(total, 2), credits=item['credits'])

    teachers = {}
    if merged:
        teachers = {r['id']: r for r in conn.execute(
            f"SELECT id, code, position_ru, position_kk FROM teachers WHERE id IN ({','.join('?' * len(merged))})",
            tuple(merged))}
        if len(teachers) != len(merged):
            raise OpError('teacher_not_found')

    conn.execute("DELETE FROM assignments WHERE load_item_id = ?", (item_id,))
    for tid, cr in merged.items():
        t = teachers[tid]
        conn.execute("""INSERT INTO assignments (load_item_id, teacher_id, assigned_credits, assigned_hours, role, role_ru, role_kk)
                        VALUES (?, ?, ?, ?, ?, ?, ?)""",
                     (item_id, tid, cr, round(cr * HOURS_PER_CREDIT, 1), t['position_ru'], t['position_ru'], t['position_kk']))
    codes = ', '.join(teachers[t]['code'] for t in merged)
    conn.execute("UPDATE load_items SET assigned_teacher_code = ? WHERE id = ?", (codes, item_id))


def set_allocations(item_id, allocations, actor):
    """Replaces all shares of one stream. Empty list = unassign. Returns undo snapshot."""
    conn = get_db()
    try:
        snap = _snapshot(conn, [item_id])
        _write_allocations(conn, item_id, allocations)
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TMA_SET', ?)",
                     (f"{actor}: item {item_id} -> {allocations}",))
        conn.commit()
        return snap
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _teacher_cap_info(conn, teacher_id):
    row = conn.execute(
        "SELECT id, short_name, code, rate, target_credits_year, COALESCE(is_vacancy, 0) AS is_vacancy FROM teachers WHERE id = ?",
        (teacher_id,),
    ).fetchone()
    if not row:
        raise OpError('teacher_not_found')
    target = float(row['target_credits_year'] or (float(row['rate'] or 1.0) * 65.0))
    cur = conn.execute(
        "SELECT COALESCE(SUM(assigned_credits), 0) AS s FROM assignments WHERE teacher_id = ?",
        (teacher_id,),
    ).fetchone()['s']
    return target, round(float(cur), 2), _is_vacancy(row['code'], row['is_vacancy']), row['short_name']


def _floor_half(val):
    return round(int(max(0.0, float(val)) * 2 + 1e-6) / 2.0, 2)


def quick_assign_stream(item_id, teacher_id, actor, replace_teacher_id=None, cap_mode='force'):
    """Smart 1-tap assignment with Bologna credit ceiling check:
      * cap_mode='check': raises OpError('teacher_over_cap', ...) if teacher would exceed 100% norm.
      * cap_mode='fit': assigns only the teacher's remaining free capacity up to 100% (step 0.5).
      * cap_mode='force': assigns regardless of ceiling (records note in audit log)."""
    teacher_id = int(teacher_id)
    conn = get_db()
    try:
        item = conn.execute("SELECT id, credits FROM load_items WHERE id = ?", (item_id,)).fetchone()
        if not item:
            raise OpError('not_found')
        snap = _snapshot(conn, [item_id])
        current = _allocations(conn, [item_id]).get(item_id, [])
        total_cr = round(float(item['credits']), 2)
        assigned = sum(a['credits'] for a in current)
        remaining = round(total_cr - assigned, 2)

        if replace_teacher_id is not None:
            rid = int(replace_teacher_id)
            new_allocs = [
                {'teacher_id': teacher_id if a['teacher_id'] == rid else a['teacher_id'], 'credits': a['credits']}
                for a in current
            ]
        elif remaining > EPS:
            new_allocs = [{'teacher_id': a['teacher_id'], 'credits': a['credits']} for a in current]
            new_allocs.append({'teacher_id': teacher_id, 'credits': remaining})
        elif not current:
            new_allocs = [{'teacher_id': teacher_id, 'credits': total_cr}]
        else:
            existing_ids = [a['teacher_id'] for a in current]
            if teacher_id not in existing_ids:
                existing_ids.append(teacher_id)
            n = len(existing_ids)
            raw_share = total_cr / n
            if raw_share >= 0.5:
                share = round(int(raw_share * 2) / 2.0, 2)
            else:
                share = max(0.05, round(raw_share, 2))
            first_share = round(total_cr - share * (n - 1), 2)
            if first_share <= 0:
                share = round(total_cr / n, 2)
                first_share = round(total_cr - share * (n - 1), 2)
            new_allocs = [
                {'teacher_id': tid, 'credits': first_share if idx == 0 else share}
                for idx, tid in enumerate(existing_ids)
            ]

        old_cr = round(sum(a['credits'] for a in current if a['teacher_id'] == teacher_id), 2)
        new_cr = round(sum(a['credits'] for a in new_allocs if a['teacher_id'] == teacher_id), 2)
        delta_cr = round(new_cr - old_cr, 2)

        over_note = ''
        if delta_cr > EPS and cap_mode in ('check', 'fit'):
            target, cur_year, is_vac, short_name = _teacher_cap_info(conn, teacher_id)
            if not is_vac and target > 0 and cur_year + delta_cr > target + 0.05:
                free = round(max(0.0, target - cur_year), 2)
                fit_cr = _floor_half(min(delta_cr, free))
                if cap_mode == 'check':
                    raise OpError(
                        'teacher_over_cap',
                        teacher_id=teacher_id,
                        teacher_name=short_name,
                        current=round(cur_year, 1),
                        target=round(target, 1),
                        free=round(free, 1),
                        need=round(delta_cr, 1),
                        after_year=round(cur_year + delta_cr, 1),
                        after_percent=round((cur_year + delta_cr) / target * 100),
                        fit_credits=fit_cr,
                        can_fit=fit_cr >= 0.5 - EPS,
                    )
                if fit_cr < 0.5 - EPS:
                    raise OpError('teacher_no_free_cap', teacher_name=short_name, target=round(target, 1))
                # Fit mode: cap teacher_id's share to old_cr + fit_cr, leaving the excess unassigned
                target_share = round(old_cr + fit_cr, 2)
                others = [a for a in new_allocs if a['teacher_id'] != teacher_id]
                new_allocs = others + [{'teacher_id': teacher_id, 'credits': target_share}]
                over_note = f" [fit {fit_cr}cr]"
        elif delta_cr > EPS and cap_mode == 'force':
            target, cur_year, is_vac, _ = _teacher_cap_info(conn, teacher_id)
            if not is_vac and target > 0 and cur_year + delta_cr > target + 0.05:
                over_note = ' [over_cap_force]'

        _write_allocations(conn, item_id, new_allocs)
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TMA_QUICK', ?)",
                     (f"{actor}: item {item_id} -> teacher {teacher_id}{over_note}",))
        conn.commit()
        return snap
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def transfer_share(item_id, from_teacher_id, to_teacher_id, actor, cap_mode='force'):
    """Transfers `from_teacher_id`'s share of `item_id` to `to_teacher_id`."""
    return quick_assign_stream(int(item_id), int(to_teacher_id), actor, replace_teacher_id=int(from_teacher_id), cap_mode=cap_mode)


def bulk_assign(item_ids, teacher_id, actor, mode='smart', cap_mode='force'):
    """Assigns multiple streams in one atomic transaction.
      mode='smart': if stream has remaining > 0 -> fills remaining;
                    else if stream has a vacancy share -> replaces vacancy;
                    else -> assigns full stream to teacher_id.
      mode='replace': assigns full stream credits to teacher_id.
      cap_mode='check'|'fit'|'force': Bologna credit ceiling control."""
    item_ids = [int(i) for i in dict.fromkeys(item_ids)]
    teacher_id = int(teacher_id)
    if not item_ids:
        raise OpError('nothing_selected')
    conn = get_db()
    try:
        snap = _snapshot(conn, item_ids)
        allocs = _allocations(conn, item_ids)
        planned = []
        total_delta = 0.0
        for iid in item_ids:
            item = conn.execute("SELECT credits FROM load_items WHERE id = ?", (iid,)).fetchone()
            if not item:
                raise OpError('not_found')
            current = allocs.get(iid, [])
            remaining = round(item['credits'] - sum(a['credits'] for a in current), 2)
            if mode == 'replace' or len(current) <= 1 and remaining <= EPS:
                new_allocs = [{'teacher_id': teacher_id, 'credits': item['credits']}]
            elif remaining > EPS:
                new_allocs = [{'teacher_id': a['teacher_id'], 'credits': a['credits']} for a in current]
                new_allocs.append({'teacher_id': teacher_id, 'credits': remaining})
            else:
                vac = next((a for a in current if a['is_vacancy']), None)
                if vac:
                    new_allocs = [
                        {'teacher_id': teacher_id if a['teacher_id'] == vac['teacher_id'] else a['teacher_id'], 'credits': a['credits']}
                        for a in current
                    ]
                else:
                    new_allocs = [{'teacher_id': teacher_id, 'credits': item['credits']}]
            old_cr = round(sum(a['credits'] for a in current if a['teacher_id'] == teacher_id), 2)
            new_cr = round(sum(a['credits'] for a in new_allocs if a['teacher_id'] == teacher_id), 2)
            delta = round(new_cr - old_cr, 2)
            total_delta = round(total_delta + delta, 2)
            planned.append((iid, current, new_allocs, old_cr, delta))

        if total_delta > EPS and cap_mode in ('check', 'fit'):
            target, cur_year, is_vac, short_name = _teacher_cap_info(conn, teacher_id)
            if not is_vac and target > 0 and cur_year + total_delta > target + 0.05:
                free = round(max(0.0, target - cur_year), 2)
                fit_cr = _floor_half(min(total_delta, free))
                if cap_mode == 'check':
                    raise OpError(
                        'teacher_over_cap',
                        teacher_id=teacher_id,
                        teacher_name=short_name,
                        current=round(cur_year, 1),
                        target=round(target, 1),
                        free=round(free, 1),
                        need=round(total_delta, 1),
                        after_year=round(cur_year + total_delta, 1),
                        after_percent=round((cur_year + total_delta) / target * 100),
                        fit_credits=fit_cr,
                        can_fit=fit_cr >= 0.5 - EPS,
                    )
                if fit_cr < 0.5 - EPS:
                    raise OpError('teacher_no_free_cap', teacher_name=short_name, target=round(target, 1))
                # Fit mode across selected streams sequentially until free budget is exhausted
                budget = fit_cr
                for iid, current, new_allocs, old_cr, delta in planned:
                    if delta <= EPS:
                        _write_allocations(conn, iid, new_allocs)
                        continue
                    if budget < 0.5 - EPS:
                        continue
                    grant = _floor_half(min(delta, budget))
                    if grant < 0.5 - EPS:
                        continue
                    others = [a for a in new_allocs if a['teacher_id'] != teacher_id]
                    _write_allocations(conn, iid, others + [{'teacher_id': teacher_id, 'credits': round(old_cr + grant, 2)}])
                    budget = round(budget - grant, 2)
                conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TMA_BULK', ?)",
                             (f"{actor}: items {item_ids} -> teacher {teacher_id} [fit {fit_cr}cr]",))
                conn.commit()
                return snap

        for iid, _, new_allocs, _, _ in planned:
            _write_allocations(conn, iid, new_allocs)
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TMA_BULK', ?)",
                     (f"{actor}: items {item_ids} -> teacher {teacher_id}",))
        conn.commit()
        return snap
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def apply_plan(actions, actor):
    """Applies a batch of balancer actions: [{'item_id', 'teacher_id', 'from_teacher_id'?, 'credits'?}]."""
    if not actions:
        raise OpError('nothing_selected')
    conn = get_db()
    try:
        ids = [int(a['item_id']) for a in actions]
        snap = _snapshot(conn, ids)
        for a in actions:
            iid = int(a['item_id'])
            to_tid = int(a['teacher_id'])
            from_tid = a.get('from_teacher_id')
            req_cr = a.get('credits')
            item = conn.execute("SELECT credits FROM load_items WHERE id = ?", (iid,)).fetchone()
            if not item:
                continue
            current = _allocations(conn, [iid]).get(iid, [])
            if from_tid:
                from_tid = int(from_tid)
                new_allocs = []
                transferred = 0.0
                for x in current:
                    if x['teacher_id'] == from_tid:
                        share = float(x['credits'])
                        move_cr = round(float(req_cr), 2) if req_cr is not None else share
                        move_cr = min(share, max(0.5, move_cr))
                        left = round(share - move_cr, 2)
                        if left >= 0.5 - EPS:
                            new_allocs.append({'teacher_id': from_tid, 'credits': left})
                        else:
                            move_cr = share
                        transferred = round(transferred + move_cr, 2)
                    else:
                        new_allocs.append({'teacher_id': x['teacher_id'], 'credits': x['credits']})
                if transferred > EPS:
                    new_allocs.append({'teacher_id': to_tid, 'credits': transferred})
                _write_allocations(conn, iid, new_allocs)
            else:
                remaining = round(item['credits'] - sum(x['credits'] for x in current), 2)
                if remaining > EPS:
                    take = round(min(remaining, float(req_cr)), 2) if req_cr is not None else remaining
                    if take > EPS:
                        new_allocs = [{'teacher_id': x['teacher_id'], 'credits': x['credits']} for x in current]
                        new_allocs.append({'teacher_id': to_tid, 'credits': take})
                        _write_allocations(conn, iid, new_allocs)
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TMA_PLAN', ?)", (f"{actor}: {len(actions)} items",))
        conn.commit()
        return snap
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def restore(snapshot, actor):
    """Undo: writes back allocations captured before a change."""
    conn = get_db()
    try:
        for iid, allocs in snapshot.items():
            _write_allocations(conn, int(iid), allocs)
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TMA_UNDO', ?)", (f"{actor}: {list(snapshot)}",))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


# ---------------------------------------------------------------- teacher self-service

def teacher_home(teacher_id, lang):
    teacher = next((t for t in list_teachers(lang) if t['id'] == teacher_id), None)
    if not teacher:
        raise OpError('not_found')
    streams = list_streams(lang, teacher_id=teacher_id)
    for s in streams:
        s['my_credits'] = round(sum(a['credits'] for a in s['allocations'] if a['teacher_id'] == teacher_id), 2)
        s['my_hours'] = round(s['my_credits'] * HOURS_PER_CREDIT)
    conn = get_db()
    confirmed = conn.execute("""SELECT created_at FROM teacher_requests
                                WHERE teacher_id = ? AND request_type = 'approve_load'
                                ORDER BY id DESC LIMIT 1""", (teacher_id,)).fetchone()
    my_reqs = conn.execute("""SELECT r.id, r.request_type, r.load_item_id, r.action_kind, r.requested_credits,
                                     r.message, r.status, r.created_at,
                                     d.name_ru, d.name_kk, d.name, li.groups
                              FROM teacher_requests r
                              LEFT JOIN load_items li ON li.id = r.load_item_id
                              LEFT JOIN disciplines d ON d.id = li.discipline_id
                              WHERE r.teacher_id = ?
                              ORDER BY r.id DESC LIMIT 20""", (teacher_id,)).fetchall()
    conn.close()
    reqs_out = []
    for r in my_reqs:
        d = dict(r)
        d['discipline'] = _name(d, lang) if d.get('name_ru') else None
        for k in ('name', 'name_ru', 'name_kk'):
            d.pop(k, None)
        reqs_out.append(d)
    return {
        'teacher': teacher,
        'streams': streams,
        'confirmed_at': confirmed['created_at'] if confirmed else None,
        'requests': reqs_out,
    }


def create_request(teacher_id, kind, message, item_id=None, action_kind='', requested_credits=None):
    if kind not in ('approve_load', 'comment', 'request_change'):
        raise OpError('bad_request')
    action_kind = (action_kind or '').strip()
    if kind == 'request_change':
        if action_kind not in ('drop', 'reduce', 'transfer'):
            raise OpError('bad_request')
        if not item_id:
            raise OpError('bad_request')
        if action_kind == 'reduce':
            try:
                requested_credits = round(float(requested_credits), 2)
            except (TypeError, ValueError):
                raise OpError('bad_credits')
            if requested_credits < 0.5 - EPS:
                raise OpError('bad_credits')
        else:
            requested_credits = None
    else:
        action_kind = ''
        requested_credits = None

    message = (message or '').strip()[:1000]
    if kind == 'comment' and not message:
        raise OpError('empty_message')
    conn = get_db()
    conn.execute("""INSERT INTO teacher_requests (teacher_id, request_type, load_item_id, action_kind, requested_credits, message, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?)""",
                 (teacher_id, kind, item_id, action_kind, requested_credits, message or 'OK',
                  'approved' if kind == 'approve_load' else 'pending'))
    conn.commit()
    conn.close()


def list_requests(lang, teacher_id=None):
    conn = get_db()
    sql = """SELECT r.id, r.teacher_id, t.short_name, t.full_name, r.request_type, r.action_kind, r.requested_credits,
                    r.message, r.status, r.created_at,
                    r.load_item_id, d.name_ru, d.name_kk, d.name, li.groups,
                    u.username, u.telegram_id
             FROM teacher_requests r
             JOIN teachers t ON t.id = r.teacher_id
             LEFT JOIN users u ON u.teacher_id = t.id
             LEFT JOIN load_items li ON li.id = r.load_item_id
             LEFT JOIN disciplines d ON d.id = li.discipline_id"""
    params = ()
    if teacher_id is not None:
        sql += " WHERE r.teacher_id = ?"
        params = (teacher_id,)
    rows = conn.execute(sql + " ORDER BY r.id DESC LIMIT 200", params).fetchall()
    conn.close()
    out = []
    for r in rows:
        d = dict(r)
        d['discipline'] = _name(d, lang) if d.get('name_ru') else None
        for k in ('name', 'name_ru', 'name_kk'):
            d.pop(k, None)
        out.append(d)
    return out


def resolve_request(req_id, status):
    if status not in ('approved', 'rejected', 'pending', 'read'):
        raise OpError('bad_request')
    conn = get_db()
    conn.execute("UPDATE teacher_requests SET status = ? WHERE id = ?", (status, req_id))
    conn.commit()
    conn.close()


def apply_teacher_request(req_id, actor):
    """Applies a teacher's structured `request_change` in 1 tap:
      - drop / transfer: removes this teacher's share from load_item_id (credits return to free pool)
      - reduce: reduces this teacher's share to requested_credits (difference returns to free pool)
    Marks the request as approved and returns (undo_snapshot, request_dict)."""
    conn = get_db()
    try:
        req = conn.execute("SELECT * FROM teacher_requests WHERE id = ?", (req_id,)).fetchone()
        if not req:
            raise OpError('not_found')
        req_d = dict(req)
        item_id = req_d.get('load_item_id')
        tid = req_d['teacher_id']
        action_kind = req_d.get('action_kind') or ''
        snap = {}

        if req_d['request_type'] == 'request_change' and item_id:
            snap = _snapshot(conn, [item_id])
            current = _allocations(conn, [item_id]).get(item_id, [])
            if action_kind in ('drop', 'transfer'):
                new_allocs = [
                    {'teacher_id': a['teacher_id'], 'credits': a['credits']}
                    for a in current if a['teacher_id'] != tid
                ]
                _write_allocations(conn, item_id, new_allocs)
            elif action_kind == 'reduce':
                target_cr = round(float(req_d.get('requested_credits') or 0), 2)
                if target_cr < 0.5 - EPS:
                    raise OpError('bad_credits')
                new_allocs = []
                for a in current:
                    if a['teacher_id'] == tid:
                        new_allocs.append({'teacher_id': tid, 'credits': min(a['credits'], target_cr)})
                    else:
                        new_allocs.append({'teacher_id': a['teacher_id'], 'credits': a['credits']})
                _write_allocations(conn, item_id, new_allocs)
            conn.execute(
                "INSERT INTO audit_logs (action, details) VALUES ('TMA_REQ_APPLY', ?)",
                (f"{actor}: req #{req_id} ({action_kind}) item {item_id} teacher {tid}",),
            )

        conn.execute("UPDATE teacher_requests SET status = 'approved' WHERE id = ?", (req_id,))
        conn.commit()
        return snap, req_d
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


# ---------------------------------------------------------------- directory & curriculum CRUD

POSITIONS_BI = {
    'Заведующий кафедрой': ('Заведующий кафедрой', 'Кафедра меңгерушісі'),
    'Кафедра меңгерушісі': ('Заведующий кафедрой', 'Кафедра меңгерушісі'),
    'Профессор': ('Профессор', 'Профессор'),
    'Доцент': ('Доцент', 'Доцент'),
    'Старший преподаватель': ('Старший преподаватель', 'Аға оқытушы'),
    'Аға оқытушы': ('Старший преподаватель', 'Аға оқытушы'),
    'Преподаватель': ('Преподаватель', 'Оқытушы'),
    'Оқытушы': ('Преподаватель', 'Оқытушы'),
    'Ассистент': ('Ассистент', 'Ассистент'),
}

DEGREES_BI = {
    'Магистр': ('Магистр', 'Магистр'),
    'PhD': ('PhD', 'PhD'),
    'к.т.н.': ('к.т.н.', 'т.ғ.к.'),
    'т.ғ.к.': ('к.т.н.', 'т.ғ.к.'),
    'д.т.н.': ('д.т.н.', 'т.ғ.д.'),
    'т.ғ.д.': ('д.т.н.', 'т.ғ.д.'),
    'Без степени': ('Без степени', 'Дәрежесіз'),
    'Дәрежесіз': ('Без степени', 'Дәрежесіз'),
}


def get_department_settings(lang='ru'):
    conn = get_db()
    row = conn.execute("SELECT * FROM departments ORDER BY id LIMIT 1").fetchone()
    conn.close()
    if not row:
        return {
            'name': 'Кафедра',
            'name_ru': 'Высшая школа «Вычислительная техника»',
            'name_kk': '«Есептеу техникасы» жоғары мектебі',
            'head_name': '',
            'academic_year': '2022–2023',
            'norm_credits': 65.0,
        }
    d = dict(row)
    return {
        'id': d['id'],
        'name': d.get('name_kk') if lang == 'kk' and d.get('name_kk') else (d.get('name_ru') or d.get('name')),
        'name_ru': d.get('name_ru') or d.get('name') or '',
        'name_kk': d.get('name_kk') or d.get('name_ru') or '',
        'head_name': d.get('head_name') or '',
        'academic_year': d.get('academic_year') or '2022–2023',
        'norm_credits': float(d.get('norm_credits') or 65.0),
    }


def update_department_settings(data, actor):
    name_ru = (data.get('name_ru') or '').strip() or 'Кафедра'
    name_kk = (data.get('name_kk') or '').strip() or name_ru
    head_name = (data.get('head_name') or '').strip()
    academic_year = (data.get('academic_year') or '2022–2023').strip()
    norm_credits = max(10.0, float(data.get('norm_credits') or 65.0))

    conn = get_db()
    row = conn.execute("SELECT id FROM departments ORDER BY id LIMIT 1").fetchone()
    if row:
        conn.execute("""
            UPDATE departments
            SET name = ?, name_ru = ?, name_kk = ?, head_name = ?, academic_year = ?, norm_credits = ?
            WHERE id = ?
        """, (name_ru, name_ru, name_kk, head_name, academic_year, norm_credits, row['id']))
    else:
        conn.execute("""
            INSERT INTO departments (name, name_ru, name_kk, code, head_name, academic_year, norm_credits)
            VALUES (?, ?, ?, 'DEPT', ?, ?, ?)
        """, (name_ru, name_ru, name_kk, head_name, academic_year, norm_credits))
    conn.execute("INSERT INTO audit_logs (action, details) VALUES ('DEPT_SET', ?)", (f"{actor}: {name_ru}",))
    conn.commit()
    conn.close()


def _make_short_name(full_name):
    parts = [p for p in full_name.replace('.', ' ').split() if p]
    if not parts:
        return full_name
    if len(parts) == 1:
        return parts[0]
    if len(parts[1]) == 1:
        initials = '.'.join(p[0].upper() for p in parts[1:3]) + '.'
        return f"{parts[0]} {initials}"
    initials = '.'.join(p[0].upper() for p in parts[1:3]) + '.'
    return f"{parts[0]} {initials}"


def _unique_code(conn, raw_code, full_name, is_vacancy, exclude_id=None):
    base = (raw_code or '').strip().upper()
    if not base:
        if is_vacancy:
            base = 'ВАК'
        else:
            words = [w for w in re.findall(r'[А-ЯЁӘІҢҒҮҰҚӨҺA-Za-z]+', full_name) if w]
            base = ''.join(w[0].upper() for w in words[:3]) or 'ПРП'
    candidate = base
    n = 1
    while True:
        row = conn.execute(
            "SELECT id FROM teachers WHERE UPPER(code) = UPPER(?) AND id != COALESCE(?, -1)",
            (candidate, exclude_id),
        ).fetchone()
        if not row:
            return candidate
        n += 1
        candidate = f"{base}{n}"


def save_teacher(data, actor, teacher_id=None, is_self=False):
    """Creates or updates a teacher or open vacancy slot; syncs user account & invite code.
    Returns (tid, diffs_dict, is_new_bool).
    """
    from services.tma_auth import new_invite_code

    is_vacancy = 0 if is_self else (1 if data.get('is_vacancy') else 0)
    full_name = (data.get('full_name') or '').strip()
    conn = get_db()
    try:
        dept = conn.execute("SELECT norm_credits FROM departments ORDER BY id LIMIT 1").fetchone()
        base_norm = float(dept['norm_credits']) if dept and dept['norm_credits'] else 65.0

        if not full_name and is_vacancy:
            cnt = conn.execute("SELECT COUNT(*) FROM teachers WHERE COALESCE(is_vacancy, 0) = 1").fetchone()[0] + 1
            full_name = f"Вакансия {cnt}"
        if not full_name:
            raise OpError('empty_name')

        short_name = (data.get('short_name') or '').strip() or (full_name if is_vacancy else _make_short_name(full_name))
        code = _unique_code(conn, data.get('code'), full_name, is_vacancy, exclude_id=teacher_id)

        pos_in = (data.get('position') or 'Старший преподаватель').strip()
        pos_ru, pos_kk = POSITIONS_BI.get(pos_in, (pos_in, data.get('position_kk') or pos_in))
        if is_vacancy and 'вакант' not in pos_ru.lower():
            pos_ru = f"{pos_ru} (вакант)"
            pos_kk = f"{pos_kk} (вакант)"
        elif not is_vacancy:
            pos_ru = pos_ru.replace(' (вакант)', '').strip()
            pos_kk = pos_kk.replace(' (вакант)', '').strip()

        deg_in = (data.get('degree') or 'Магистр').strip()
        deg_ru, deg_kk = DEGREES_BI.get(deg_in, (deg_in, data.get('degree_kk') or deg_in))

        competencies = (data.get('competencies') or '').strip()
        role = data.get('role') if data.get('role') in ('admin', 'teacher', 'viewer') else 'teacher'

        diffs = {}
        if teacher_id:
            existing = conn.execute("SELECT * FROM teachers WHERE id = ?", (teacher_id,)).fetchone()
            if not existing:
                raise OpError('not_found')

            if is_self:
                rate = float(existing['rate'] or 1.0)
                target_year = float(existing['target_credits_year'] or round(rate * base_norm, 1))
                target_sem1 = float(existing['target_credits_sem1'] or round(target_year / 2.0, 1))
                target_sem2 = float(existing['target_credits_sem2'] or round(target_year - target_sem1, 1))
            else:
                rate = max(0.1, min(2.0, float(data.get('rate') or 1.0)))
                target_year = float(data.get('target') or round(rate * base_norm, 1))
                target_sem1 = round(target_year / 2.0, 1)
                target_sem2 = round(target_year - target_sem1, 1)

            if (existing['full_name'] or '').strip() != full_name:
                diffs['full_name'] = (existing['full_name'] or '', full_name)
            old_pos = (existing['position_ru'] or existing['position'] or '').strip()
            if old_pos != pos_ru:
                diffs['position'] = (old_pos, pos_ru)
            old_deg = (existing['degree_ru'] or existing['degree'] or '').strip()
            if old_deg != deg_ru:
                diffs['degree'] = (old_deg, deg_ru)
            old_rate = round(float(existing['rate'] or 1.0), 2)
            new_rate = round(float(rate), 2)
            if abs(old_rate - new_rate) > 0.001:
                diffs['rate'] = (old_rate, new_rate)
            old_tgt = round(float(existing['target_credits_year'] or 0.0), 1)
            new_tgt = round(float(target_year), 1)
            if abs(old_tgt - new_tgt) > 0.05:
                diffs['target'] = (old_tgt, new_tgt)
            old_comp = (existing['competencies'] or '').strip()
            new_comp = competencies.strip()
            if old_comp != new_comp:
                diffs['competencies'] = (old_comp, new_comp)

            conn.execute("""
                UPDATE teachers
                SET full_name = ?, short_name = ?, code = ?, position = ?, position_ru = ?, position_kk = ?,
                    degree = ?, degree_ru = ?, degree_kk = ?, rate = ?,
                    target_credits_sem1 = ?, target_credits_sem2 = ?, target_credits_year = ?,
                    competencies = ?, is_vacancy = ?
                WHERE id = ?
            """, (full_name, short_name, code, pos_ru, pos_ru, pos_kk, deg_ru, deg_ru, deg_kk,
                  rate, target_sem1, target_sem2, target_year, competencies, is_vacancy, teacher_id))
            tid = teacher_id
            is_new = False
        else:
            rate = max(0.1, min(2.0, float(data.get('rate') or 1.0)))
            target_year = float(data.get('target') or round(rate * base_norm, 1))
            target_sem1 = round(target_year / 2.0, 1)
            target_sem2 = round(target_year - target_sem1, 1)

            cur = conn.execute("""
                INSERT INTO teachers (
                    full_name, short_name, code, position, position_ru, position_kk,
                    degree, degree_ru, degree_kk, rate,
                    target_credits_sem1, target_credits_sem2, target_credits_year,
                    competencies, is_vacancy
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (full_name, short_name, code, pos_ru, pos_ru, pos_kk, deg_ru, deg_ru, deg_kk,
                  rate, target_sem1, target_sem2, target_year, competencies, is_vacancy))
            tid = cur.lastrowid
            is_new = True

        # Keep user accounts synced for real people; remove unlinked login if turned into vacancy
        u_row = conn.execute("SELECT id, role FROM users WHERE teacher_id = ?", (tid,)).fetchone()
        if not is_vacancy:
            if u_row:
                new_role = u_row['role'] if is_self else (data.get('role') if data.get('role') in ('admin', 'teacher', 'viewer') else u_row['role'])
                conn.execute("UPDATE users SET full_name = ?, role = ? WHERE id = ?", (short_name, new_role, u_row['id']))
            else:
                conn.execute(
                    "INSERT INTO users (full_name, role, teacher_id, invite_code) VALUES (?, ?, ?, ?)",
                    (short_name, role, tid, new_invite_code()),
                )
        elif u_row and u_row['role'] != 'admin':
            conn.execute("DELETE FROM users WHERE id = ? AND telegram_id IS NULL", (u_row['id'],))

        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TEACHER_SAVE', ?)",
                     (f"{actor}: {short_name} ({code})",))
        conn.commit()
        return tid, diffs, is_new
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def delete_teacher(teacher_id, actor):
    from services.user_service import count_admins
    conn = get_db()
    try:
        t = conn.execute("SELECT id, short_name FROM teachers WHERE id = ?", (teacher_id,)).fetchone()
        if not t:
            raise OpError('not_found')
        admin_u = conn.execute("SELECT id FROM users WHERE teacher_id = ? AND role = 'admin'", (teacher_id,)).fetchone()
        if admin_u and count_admins(conn) <= 1:
            # Detach teacher_id from sole admin instead of deleting the admin account
            conn.execute("UPDATE users SET teacher_id = NULL WHERE id = ?", (admin_u['id'],))
        else:
            conn.execute("DELETE FROM users WHERE teacher_id = ?", (teacher_id,))
        conn.execute("DELETE FROM assignments WHERE teacher_id = ?", (teacher_id,))
        conn.execute("DELETE FROM teachers WHERE id = ?", (teacher_id,))
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TEACHER_DEL', ?)",
                     (f"{actor}: {t['short_name']}",))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def save_stream(data, actor, item_id=None):
    disc_ru = (data.get('discipline_ru') or data.get('discipline') or '').strip()
    if not disc_ru:
        raise OpError('empty_name')
    disc_kk = (data.get('discipline_kk') or '').strip() or disc_ru
    semester = 2 if int(data.get('semester') or 1) == 2 else 1
    credits = max(0.5, round(float(data.get('credits') or 5.0), 2))
    groups = (data.get('groups') or '').strip() or 'ГР-21'
    students = max(1, int(data.get('students') or 25))
    has_lecture = 1 if data.get('with_lecture', True) else 2
    level = int(data.get('level') or 0)

    conn = get_db()
    try:
        if item_id:
            cur_item = conn.execute("SELECT discipline_id FROM load_items WHERE id = ?", (item_id,)).fetchone()
            if not cur_item:
                raise OpError('not_found')
            did = cur_item['discipline_id']
            conn.execute("""
                UPDATE disciplines
                SET name = ?, name_ru = ?, name_kk = ?, semester = ?, degree_level = ?,
                    credits = ?, hours = ?, has_lecture = ?
                WHERE id = ?
            """, (disc_ru, disc_ru, disc_kk, semester, level, credits, credits * HOURS_PER_CREDIT, has_lecture, did))
            conn.execute("""
                UPDATE load_items
                SET groups = ?, student_count = ?, has_lecture = ?, degree_level = ?,
                    credits = ?, academic_hours = ?
                WHERE id = ?
            """, (groups, students, has_lecture, level, credits, credits * HOURS_PER_CREDIT, item_id))
            sid = item_id
        else:
            existing_d = conn.execute(
                "SELECT id FROM disciplines WHERE LOWER(name_ru) = LOWER(?) AND semester = ? AND degree_level = ?",
                (disc_ru, semester, level),
            ).fetchone()
            if existing_d:
                did = existing_d['id']
            else:
                cur_d = conn.execute("""
                    INSERT INTO disciplines (name, name_ru, name_kk, semester, degree_level, credits, hours, has_lecture)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, (disc_ru, disc_ru, disc_kk, semester, level, credits, credits * HOURS_PER_CREDIT, has_lecture))
                did = cur_d.lastrowid
            cur_li = conn.execute("""
                INSERT INTO load_items (discipline_id, groups, student_count, has_lecture, degree_level, credits, academic_hours)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (did, groups, students, has_lecture, level, credits, credits * HOURS_PER_CREDIT))
            sid = cur_li.lastrowid

        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('STREAM_SAVE', ?)",
                     (f"{actor}: {disc_ru} ({groups})",))
        conn.commit()
        return sid
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def delete_stream(item_id, actor):
    conn = get_db()
    try:
        row = conn.execute("SELECT id, discipline_id, groups FROM load_items WHERE id = ?", (item_id,)).fetchone()
        if not row:
            raise OpError('not_found')
        did = row['discipline_id']
        conn.execute("DELETE FROM assignments WHERE load_item_id = ?", (item_id,))
        conn.execute("DELETE FROM load_items WHERE id = ?", (item_id,))
        rem = conn.execute("SELECT COUNT(*) FROM load_items WHERE discipline_id = ?", (did,)).fetchone()[0]
        if rem == 0:
            conn.execute("DELETE FROM disciplines WHERE id = ?", (did,))
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('STREAM_DEL', ?)",
                     (f"{actor}: item {item_id}",))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def bulk_delete_streams(item_ids, actor):
    """Deletes multiple streams and orphaned disciplines in one atomic transaction."""
    ids = [int(i) for i in dict.fromkeys(item_ids or [])]
    if not ids:
        raise OpError('nothing_selected')
    conn = get_db()
    try:
        ph = ','.join('?' for _ in ids)
        rows = conn.execute(f"SELECT id, discipline_id FROM load_items WHERE id IN ({ph})", ids).fetchall()
        if not rows:
            raise OpError('not_found')
        found_ids = [r['id'] for r in rows]
        dids = sorted({r['discipline_id'] for r in rows})
        ph_f = ','.join('?' for _ in found_ids)
        conn.execute(f"DELETE FROM assignments WHERE load_item_id IN ({ph_f})", found_ids)
        conn.execute(f"DELETE FROM load_items WHERE id IN ({ph_f})", found_ids)
        for did in dids:
            rem = conn.execute("SELECT COUNT(*) FROM load_items WHERE discipline_id = ?", (did,)).fetchone()[0]
            if rem == 0:
                conn.execute("DELETE FROM disciplines WHERE id = ?", (did,))
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('STREAM_BULK_DEL', ?)",
                     (f"{actor}: {len(found_ids)} items",))
        conn.commit()
        return len(found_ids)
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def bulk_delete_teachers(teacher_ids, actor):
    """Deletes multiple teachers atomically, preserving sole admin user."""
    from services.user_service import count_admins
    ids = [int(i) for i in dict.fromkeys(teacher_ids or [])]
    if not ids:
        raise OpError('nothing_selected')
    conn = get_db()
    try:
        deleted = 0
        for tid in ids:
            t = conn.execute("SELECT id, short_name FROM teachers WHERE id = ?", (tid,)).fetchone()
            if not t:
                continue
            admin_u = conn.execute(
                "SELECT id FROM users WHERE teacher_id = ? AND role = 'admin'", (tid,)
            ).fetchone()
            if admin_u and count_admins(conn) <= 1:
                conn.execute("UPDATE users SET teacher_id = NULL WHERE id = ?", (admin_u['id'],))
            else:
                conn.execute("DELETE FROM users WHERE teacher_id = ?", (tid,))
            conn.execute("DELETE FROM assignments WHERE teacher_id = ?", (tid,))
            conn.execute("DELETE FROM teachers WHERE id = ?", (tid,))
            deleted += 1
        if deleted == 0:
            raise OpError('not_found')
        conn.execute("INSERT INTO audit_logs (action, details) VALUES ('TEACHER_BULK_DEL', ?)",
                     (f"{actor}: {deleted} teachers",))
        conn.commit()
        return deleted
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def unassign_teacher_streams(teacher_id, item_ids, actor):
    """Removes `teacher_id`'s assignments from one or more streams atomically. Returns undo snapshot."""
    tid = int(teacher_id)
    ids = [int(i) for i in dict.fromkeys(item_ids or [])]
    if not ids:
        raise OpError('nothing_selected')
    conn = get_db()
    try:
        snap = _snapshot(conn, ids)
        ph = ','.join('?' for _ in ids)
        conn.execute(
            f"DELETE FROM assignments WHERE teacher_id = ? AND load_item_id IN ({ph})",
            [tid, *ids],
        )
        conn.execute(
            "INSERT INTO audit_logs (action, details) VALUES ('TEACHER_UNASSIGN', ?)",
            (f"{actor}: teacher {tid} <- {len(ids)} items",),
        )
        conn.commit()
        return snap
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
