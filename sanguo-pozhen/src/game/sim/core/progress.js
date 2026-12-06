// Versioned battle records & derived unlocks (resilient to corrupted JSON, restricted storage, and file:// origins).
export const SAVE_KEY = 'sanguo-pozhen.save.v1';
const ORDER = 'SABC';
const MAX_HISTORY = 30;

let storageRestricted = false;
let memoryFallback = { v: 1, rec: {}, history: [] };

function safeGetStorage() {
  try {
    if (typeof localStorage === 'undefined') {
      storageRestricted = true;
      return null;
    }
    const raw = localStorage.getItem(SAVE_KEY);
    return raw;
  } catch {
    storageRestricted = true;
    return null;
  }
}

function safeSetStorage(data) {
  memoryFallback = data;
  try {
    if (typeof localStorage === 'undefined') {
      storageRestricted = true;
      return false;
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    storageRestricted = true;
    return false;
  }
}

const load = () => {
  const raw = safeGetStorage();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.v === 1 && parsed.rec && typeof parsed.rec === 'object') {
        const normalized = {
          v: 1,
          rec: parsed.rec,
          history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY) : [],
        };
        memoryFallback = normalized;
        return normalized;
      }
    } catch {
      /* corrupted JSON falls back cleanly to fresh save */
    }
  }
  if (storageRestricted) {
    return memoryFallback;
  }
  return { v: 1, rec: {}, history: [] };
};

const better = (a, b) => ORDER.indexOf(a) < ORDER.indexOf(b);

export const isStorageRestricted = () => storageRestricted;

export function resetProgressMemory() {
  memoryFallback = { v: 1, rec: {}, history: [] };
  storageRestricted = false;
}

/** Recent battle attempt log (wins & defeats, newest first). */
export const history = () => load().history.slice();

/** Aggregate attempt stats (wins, losses, best KOs) for a stage from battle history. */
export function stageAttemptStats(stage) {
  const list = load().history;
  let total = 0;
  let wins = 0;
  let losses = 0;
  let bestKos = 0;
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (stage && item.stage !== stage) continue;
    total++;
    if (item.win) wins++;
    else losses++;
    if ((item.kos || 0) > bestKos) bestKos = item.kos || 0;
  }
  return total > 0 ? { total, wins, losses, bestKos } : null;
}

/** Append one completed official battle attempt (victory OR defeat) into persistent history. */
export function logAttempt(entry) {
  const s = load();
  const normalized = {
    ts: typeof entry.ts === 'number' ? entry.ts : Date.now(),
    mode: entry.mode || 'story',
    stage: entry.stage || 'hulao',
    char: entry.char || 'zhaoyun',
    diff: entry.diff || 'normal',
    win: !!entry.win,
    rank: entry.rank || null,
    time: Math.max(0, Math.round(entry.time || 0)),
    kos: Math.max(0, Math.round(entry.kos || 0)),
    maxCombo: Math.max(0, Math.round(entry.maxCombo || 0)),
    reasonZh: entry.reasonZh || '',
    reasonEn: entry.reasonEn || '',
  };
  s.history = [normalized, ...s.history].slice(0, MAX_HISTORY);
  safeSetStorage(s);
  return normalized;
}

/** The whole record tree { [stage]: { [char]: { [difficulty]: { rank, time, kos } } } }. */
export const records = () => load().rec;

/** Bests over every record matching the given ids (an omitted one = any): { rank, time, kos }, or null when none. */
export function best(stage, char, diff) {
  const R = load().rec;
  let out = null;
  for (const s in R) {
    if (stage && s !== stage) continue;
    for (const c in R[s]) {
      if (char && c !== char) continue;
      for (const d in R[s][c]) {
        if (diff && d !== diff) continue;
        const r = R[s][c][d];
        out = out
          ? {
              rank: better(r.rank, out.rank) ? r.rank : out.rank,
              time: Math.min(out.time, r.time),
              kos: Math.max(out.kos, r.kos),
            }
          : { ...r };
      }
    }
  }
  return out;
}

export const cleared = (stage) => best(stage)?.rank;

const onHard = (R) => Object.values(R).some((s) => Object.values(s).some((c) => c.hard || c.chaos));

export const UNLOCKS = [
  {
    id: 'chaos',
    zh: '修罗难度',
    en: 'Chaos difficulty',
    rule: ['以上级攻克任一战场后解锁', 'Clear any battle on Hard to unlock'],
    open: onHard,
  },
  {
    id: 'lubu',
    zh: '武将「吕布」',
    en: 'Officer Lü Bu',
    rule: ['攻克第一章「虎牢关」后解锁', 'Clear Chapter I · Hulao Gate to unlock'],
    open: (R) => !!R.hulao,
  },
  {
    id: 'hold',
    zh: '试炼「死守」',
    en: 'Trial · Hold the Bridge',
    rule: ['攻克第二章「长坂坡」后解锁', 'Clear Chapter II · Changban to unlock'],
    open: (R) => !!R.changban,
  },
  {
    id: 'gauntlet',
    zh: '试炼「过关斩将」',
    en: 'Trial · The Gauntlet',
    rule: ['攻克第四章「定军山」后解锁', 'Clear Chapter IV · Mount Dingjun to unlock'],
    open: (R) => !!R.dingjun,
  },
];

export function locked(id) {
  const u = UNLOCKS.find((q) => q.id === id);
  return u && !u.open(load().rec) ? u : null;
}

export function record(stage, char, diff, { rank = 'C', time, kos }) {
  const s = load();
  const was = UNLOCKS.filter((u) => u.open(s.rec));
  const first = !s.rec[stage];
  const row = ((s.rec[stage] ||= {})[char] ||= {});
  const prev = row[diff] || null;
  const fresh = {
    rank: !!prev && better(rank, prev.rank),
    time: !!prev && time < prev.time,
    kos: !!prev && kos > prev.kos,
  };
  row[diff] = prev
    ? {
        rank: fresh.rank ? rank : prev.rank,
        time: Math.min(time, prev.time),
        kos: Math.max(kos, prev.kos),
      }
    : { rank, time, kos };
  safeSetStorage(s);
  return { first, prev, fresh, unlocks: UNLOCKS.filter((u) => u.open(s.rec) && !was.includes(u)) };
}
