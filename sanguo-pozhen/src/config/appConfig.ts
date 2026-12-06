export const APP_CONFIG = {
  id: 'sanguo-pozhen',
  title: '三国·破阵',
  subtitle: 'Sanguo Pozhen · 轻写实三国 3D 动作游戏',
  /** 离线单文件 HTML 硬上限（十进制字节：15 MB = 15,000,000 B） */
  maxSingleHtmlBytes: 15_000_000,
  saveKey: 'sanguo-pozhen.save.v1',
  diffKey: 'sanguo-pozhen.diff.v1',
  settingsKey: 'sanguo-pozhen.settings.v1',
} as const;
