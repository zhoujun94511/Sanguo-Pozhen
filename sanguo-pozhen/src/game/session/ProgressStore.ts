// Typed ProgressStore wrapping versioned save persistence with single-write-per-session protection.
import {
  SAVE_KEY,
  UNLOCKS,
  best,
  cleared,
  history as rawHistory,
  isStorageRestricted,
  locked,
  logAttempt as rawLogAttempt,
  record as rawRecord,
  records,
  resetProgressMemory,
  stageAttemptStats as rawStageAttemptStats,
} from '../sim/core/progress.js';
import type { BattleResultSummary, CharacterId, DifficultyId, GameMode, StageId } from '../types/contracts';

export interface SaveRecordEntry {
  rank: 'S' | 'A' | 'B' | 'C';
  time: number;
  kos: number;
}

export interface BattleHistoryEntry {
  ts: number;
  mode: GameMode;
  stage: StageId;
  char: CharacterId;
  diff: DifficultyId;
  win: boolean;
  rank: 'S' | 'A' | 'B' | 'C' | null;
  time: number;
  kos: number;
  maxCombo: number;
  reasonZh: string;
  reasonEn: string;
}

export interface StageAttemptStats {
  total: number;
  wins: number;
  losses: number;
  bestKos: number;
}

export class ProgressStore {
  private writtenSessions = new Set<number>();
  private loggedAttemptSessions = new Set<number>();

  getSaveKey(): string {
    return SAVE_KEY;
  }

  isRestricted(): boolean {
    return isStorageRestricted();
  }

  getAllRecords(): Record<string, Record<string, Record<string, SaveRecordEntry>>> {
    return records() as Record<string, Record<string, Record<string, SaveRecordEntry>>>;
  }

  getBest(stage?: StageId, char?: CharacterId, diff?: DifficultyId): SaveRecordEntry | null {
    return best(stage, char, diff) as SaveRecordEntry | null;
  }

  getHistory(): BattleHistoryEntry[] {
    return rawHistory() as BattleHistoryEntry[];
  }

  getStageAttemptStats(stage?: StageId): StageAttemptStats | null {
    return rawStageAttemptStats(stage) as StageAttemptStats | null;
  }

  getClearedRank(stage: StageId): string | undefined {
    return cleared(stage) as string | undefined;
  }

  getLockReason(id: string): { id: string; zh: string; en: string; rule: [string, string] } | null {
    return (locked(id) as { id: string; zh: string; en: string; rule: [string, string] } | null) ?? null;
  }

  isUnlocked(id: string): boolean {
    return !locked(id);
  }

  getUnlockDefinitions() {
    return UNLOCKS;
  }

  /**
   * Persist an official battle attempt (victory OR defeat) into recent battle history AT MOST ONCE per sessionId.
   * Free practice and test-assist sessions are excluded from official battle archives.
   */
  recordAttempt(summary: BattleResultSummary): boolean {
    if (summary.mode === 'free') return false;
    if (this.loggedAttemptSessions.has(summary.sessionId)) return false;
    this.loggedAttemptSessions.add(summary.sessionId);
    rawLogAttempt({
      ts: Date.now(),
      mode: summary.mode,
      stage: summary.stageId,
      char: summary.charId,
      diff: summary.difficulty,
      win: summary.win,
      rank: summary.win ? summary.rank : null,
      time: Math.round(summary.timeSec),
      kos: summary.kos,
      maxCombo: summary.maxCombo,
      reasonZh: summary.reasonZh,
      reasonEn: summary.reasonEn,
    });
    return true;
  }

  /**
   * Persist an eligible official victory AT MOST ONCE per sessionId.
   * Free mode, defeats, and test-assist sessions never write to official clear records.
   */
  recordResult(summary: BattleResultSummary): {
    written: boolean;
    freshRank: boolean;
    freshTime: boolean;
    freshKos: boolean;
    unlocks: Array<{ id: string; zh: string; en: string }>;
  } {
    if (!summary.win || !summary.eligibleForSave || !summary.rank) {
      return { written: false, freshRank: false, freshTime: false, freshKos: false, unlocks: [] };
    }
    if (this.writtenSessions.has(summary.sessionId)) {
      return { written: false, freshRank: false, freshTime: false, freshKos: false, unlocks: [] };
    }
    this.writtenSessions.add(summary.sessionId);
    const res = rawRecord(summary.stageId, summary.charId, summary.difficulty, {
      rank: summary.rank,
      time: Math.round(summary.timeSec),
      kos: summary.kos,
    }) as {
      fresh: { rank: boolean; time: boolean; kos: boolean };
      unlocks: Array<{ id: string; zh: string; en: string }>;
    };
    return {
      written: true,
      freshRank: res.fresh.rank,
      freshTime: res.fresh.time,
      freshKos: res.fresh.kos,
      unlocks: res.unlocks.map((u) => ({ id: u.id, zh: u.zh, en: u.en })),
    };
  }

  resetForTests(): void {
    this.writtenSessions.clear();
    this.loggedAttemptSessions.clear();
    resetProgressMemory();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(SAVE_KEY);
      }
    } catch {
      /* ignore */
    }
  }
}

export const progressStore = new ProgressStore();
