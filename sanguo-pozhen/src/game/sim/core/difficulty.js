// Difficulty tiers (Easy, Normal, Hard, Chaos) with versioned storage key.
import { locked } from './progress.js';

export const DIFFS = [
  {
    id: 'easy',
    zh: '容易',
    en: 'Easy',
    line: ['新兵亦可横扫千军', 'Even a recruit can sweep a thousand.'],
    bars: [1, 1, 1],
    gruntHp: 1,
    officerHp: 0.6,
    dmg: 0.5,
    windup: 50,
    strikers: 1,
    gap: 1.4,
    grace: 1.6,
    armor: false,
    heal: 1.5,
    rankBonus: 0,
    rankMax: 'A',
  },
  {
    id: 'normal',
    zh: '普通',
    en: 'Normal',
    line: ['沙场本色', 'The battlefield as it is.'],
    bars: [2, 2, 2],
    gruntHp: 1,
    officerHp: 1,
    dmg: 1,
    windup: 40,
    strikers: 2,
    gap: 1,
    grace: 1,
    armor: false,
    heal: 1,
    rankBonus: 0,
    rankMax: 'S',
  },
  {
    id: 'hard',
    zh: '困难',
    en: 'Hard',
    line: ['敌将凶猛，须善用闪避', 'Fierce officers. Read the wind-up and dodge.'],
    bars: [4, 3, 3],
    gruntHp: 1,
    officerHp: 1.4,
    dmg: 1.5,
    windup: 35,
    strikers: 2,
    gap: 0.8,
    grace: 0.6,
    armor: false,
    heal: 0.7,
    rankBonus: 1,
    rankMax: 'S',
  },
  {
    id: 'chaos',
    zh: '修罗',
    en: 'Chaos',
    line: ['一骑当千，九死一生', 'One against a thousand. Few come back.'],
    bars: [5, 5, 5],
    gruntHp: 1.3,
    officerHp: 2,
    dmg: 2.2,
    windup: 30,
    strikers: 3,
    gap: 0.6,
    grace: 0.3,
    armor: true,
    heal: 0.4,
    rankBonus: 2,
    rankMax: 'S',
  },
];

const KEY = 'sanguo-pozhen.diff.v1';
const get = (k) => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
  } catch {
    return null;
  }
};

export const unlocked = (d) => !locked(d.id);
let cur = DIFFS.find((d) => d.id === get(KEY) && unlocked(d)) || DIFFS[1];

export const difficulty = () => cur;
export function setDifficulty(d) {
  cur = typeof d === 'string' ? DIFFS.find((x) => x.id === d) || DIFFS[1] : d;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, cur.id);
  } catch {
    /* restricted storage */
  }
}
