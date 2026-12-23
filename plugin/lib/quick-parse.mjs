/**
 * Quick-add natural syntax parser & shared date helpers.
 * Pure JS (zero Node imports) so it runs identically in Node and in the browser.
 *
 * Supported tokens:
 *   Tags:       #标签 / #work
 *   Priority:   !p1 / !1 / !紧急 / !高, !p2 / !2 / !重要, !p3 / !3 / !中, !p4 / !4
 *   Due date:   @今天 / @today, @明天 / @tomorrow, @后天, @下周一..@下周日, @周一..@周日, @YYYY-MM-DD, @MM-DD
 *   List:       +清单名 (matched against existing lists case-insensitively)
 *   Recurrence: ~每天 / ~daily, ~工作日 / ~weekdays, ~每周 / ~weekly, ~每月 / ~monthly
 */

export function getLocalDateStr(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo || dt.getDate() !== d) return null;
  return dt;
}

export function addDaysToDateStr(dateStr, days) {
  const base = parseLocalDate(dateStr) || new Date();
  base.setDate(base.getDate() + days);
  return getLocalDateStr(base);
}

export function getNextWeekdayDateStr(targetDay, nowDate = new Date(), forceNextWeek = false) {
  // targetDay: 0 (Sun) .. 6 (Sat)
  const base = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const current = base.getDay();
  let diff = targetDay - current;
  if (forceNextWeek) {
    // Next calendar week (Mon-Sun)
    const daysToNextMonday = ((8 - current) % 7) || 7;
    const offsetInWeek = targetDay === 0 ? 6 : targetDay - 1;
    diff = daysToNextMonday + offsetInWeek;
  } else if (diff <= 0) {
    diff += 7;
  }
  base.setDate(base.getDate() + diff);
  return getLocalDateStr(base);
}

export function computeNextDueDate(currentDueDate, recurrence, nowDate = new Date()) {
  const todayStr = getLocalDateStr(nowDate);
  const baseStr = currentDueDate && parseLocalDate(currentDueDate) ? currentDueDate : todayStr;
  const base = parseLocalDate(baseStr);
  if (!base) return null;

  if (recurrence === 'daily') {
    base.setDate(base.getDate() + 1);
    return getLocalDateStr(base);
  }
  if (recurrence === 'weekdays') {
    do {
      base.setDate(base.getDate() + 1);
    } while (base.getDay() === 0 || base.getDay() === 6);
    return getLocalDateStr(base);
  }
  if (recurrence === 'weekly') {
    base.setDate(base.getDate() + 7);
    return getLocalDateStr(base);
  }
  if (recurrence === 'monthly') {
    const day = base.getDate();
    base.setDate(1);
    base.setMonth(base.getMonth() + 1);
    const maxDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(day, maxDay));
    return getLocalDateStr(base);
  }
  return null;
}

const WEEKDAY_MAP = {
  '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 0, '天': 0,
};

function parseDateToken(token, nowDate) {
  const lower = token.toLowerCase();
  const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  if (lower === '今天' || lower === 'today') {
    return getLocalDateStr(today);
  }
  if (lower === '明天' || lower === 'tomorrow') {
    today.setDate(today.getDate() + 1);
    return getLocalDateStr(today);
  }
  if (lower === '后天') {
    today.setDate(today.getDate() + 2);
    return getLocalDateStr(today);
  }
  const nextWeekMatch = token.match(/^下(?:周|星期)([一二三四五六日天])$/);
  if (nextWeekMatch) {
    return getNextWeekdayDateStr(WEEKDAY_MAP[nextWeekMatch[1]], today, true);
  }
  const thisWeekMatch = token.match(/^(?:周|星期)([一二三四五六日天])$/);
  if (thisWeekMatch) {
    return getNextWeekdayDateStr(WEEKDAY_MAP[thisWeekMatch[1]], today, false);
  }
  const isoMatch = token.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = String(Number(isoMatch[2])).padStart(2, '0');
    const d = String(Number(isoMatch[3])).padStart(2, '0');
    const candidate = `${y}-${m}-${d}`;
    return parseLocalDate(candidate) ? candidate : null;
  }
  const mdMatch = token.match(/^(\d{1,2})-(\d{1,2})$/);
  if (mdMatch) {
    const y = today.getFullYear();
    const m = String(Number(mdMatch[1])).padStart(2, '0');
    const d = String(Number(mdMatch[2])).padStart(2, '0');
    const candidate = `${y}-${m}-${d}`;
    return parseLocalDate(candidate) ? candidate : null;
  }
  return null;
}

export function parseQuickTask(rawText, lists = [], nowDate = new Date()) {
  const original = String(rawText ?? '').trim();
  const result = {
    title: '',
    tags: [],
    priority: null,
    dueDate: null,
    listId: null,
    recurrence: null,
  };
  if (!original) return result;

  const tagSet = new Set();
  const parts = original.split(/\s+/);
  const kept = [];

  for (const part of parts) {
    if (!part) continue;

    // Priority: !p1 / !1 / !紧急 / !高 ...
    const prioMatch = part.match(/^!(p?[1-4]|紧急|高|重要|中|低)$/i);
    if (prioMatch) {
      const val = prioMatch[1].toLowerCase();
      if (val === 'p1' || val === '1' || val === '紧急' || val === '高') result.priority = 1;
      else if (val === 'p2' || val === '2' || val === '重要') result.priority = 2;
      else if (val === 'p3' || val === '3' || val === '中') result.priority = 3;
      else if (val === 'p4' || val === '4' || val === '低') result.priority = 4;
      continue;
    }

    // Recurrence: ~每天 / ~daily / ~工作日 / ~weekdays / ~每周 / ~weekly / ~每月 / ~monthly
    const recMatch = part.match(/^~(每天|每日|daily|工作日|weekdays|每周|weekly|每月|monthly)$/i);
    if (recMatch) {
      const val = recMatch[1].toLowerCase();
      if (val === '每天' || val === '每日' || val === 'daily') result.recurrence = 'daily';
      else if (val === '工作日' || val === 'weekdays') result.recurrence = 'weekdays';
      else if (val === '每周' || val === 'weekly') result.recurrence = 'weekly';
      else if (val === '每月' || val === 'monthly') result.recurrence = 'monthly';
      continue;
    }

    // Due date: @今天 / @tomorrow / @下周一 / @2026-12-31 / @12-31
    if (part.startsWith('@') && part.length > 1) {
      const parsedDate = parseDateToken(part.slice(1), nowDate);
      if (parsedDate) {
        result.dueDate = parsedDate;
        continue;
      }
    }

    // Tag: #tag
    if (part.startsWith('#') && part.length > 1 && !part.startsWith('##')) {
      const tag = part.slice(1).replace(/[,，。.;；]+$/, '').trim();
      if (tag) {
        tagSet.add(tag);
        continue;
      }
    }

    // List: +listName
    if (part.startsWith('+') && part.length > 1) {
      const query = part.slice(1).toLowerCase();
      if (query === 'inbox' || query === '收集箱') {
        result.listId = 'inbox';
        continue;
      }
      const matched = (lists || []).find(
        (l) => l && (String(l.id).toLowerCase() === query || String(l.name).toLowerCase() === query)
      );
      if (matched) {
        result.listId = matched.id;
        continue;
      }
    }

    kept.push(part);
  }

  result.tags = Array.from(tagSet);
  result.title = kept.join(' ').trim() || original;
  return result;
}
