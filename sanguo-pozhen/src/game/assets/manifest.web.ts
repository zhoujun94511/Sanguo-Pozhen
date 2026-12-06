// Ordinary Web build asset source table (same-origin local-url relative paths emitted by Vite).
import type { AssetId, AssetSource, WeaponGlbId } from '../types/contracts';
import liubeiUrl from '../../assets/models/hero_liubei.glb?url';
import guanyuUrl from '../../assets/models/hero_guanyu.glb?url';
import zhangfeiUrl from '../../assets/models/hero_zhangfei.glb?url';
import zhaoyunUrl from '../../assets/models/hero_zhaoyun.glb?url';
import zhugeUrl from '../../assets/models/hero_zhuge.glb?url';
import lubuUrl from '../../assets/models/boss_lubu.glb?url';
import minionUrl from '../../assets/models/minion_base.glb?url';
import wpnLiubeiUrl from '../../assets/weapons/weapon_liubei.glb?url';
import wpnGuanyuUrl from '../../assets/weapons/weapon_guanyu.glb?url';
import wpnZhangfeiUrl from '../../assets/weapons/weapon_zhangfei.glb?url';
import wpnZhaoyunUrl from '../../assets/weapons/weapon_zhaoyun.glb?url';
import wpnZhugeUrl from '../../assets/weapons/weapon_zhuge.glb?url';
import wpnLubuUrl from '../../assets/weapons/weapon_lubu.glb?url';
import wpnHuangzhongUrl from '../../assets/weapons/weapon_huangzhong.glb?url';
import wpnHuangzhongQuiverUrl from '../../assets/weapons/weapon_huangzhong02.glb?url';
import wpnShieldMinionUrl from '../../assets/weapons/weapon_shield_minion.glb?url';

export const BUILD_CHANNEL = 'web' as const;

export const ASSET_SOURCES: Record<AssetId, AssetSource> = {
  char_liubei: { kind: 'local-url', path: liubeiUrl, byteLength: 1686824 },
  char_guanyu: { kind: 'local-url', path: guanyuUrl, byteLength: 1725236 },
  char_zhangfei: { kind: 'local-url', path: zhangfeiUrl, byteLength: 1768136 },
  char_zhaoyun: { kind: 'local-url', path: zhaoyunUrl, byteLength: 1680780 },
  char_zhuge: { kind: 'local-url', path: zhugeUrl, byteLength: 1492600 },
  char_lubu: { kind: 'local-url', path: lubuUrl, byteLength: 2026392 },
  char_minion: { kind: 'local-url', path: minionUrl, byteLength: 421488 },
};

export const WEAPON_GLB_SOURCES: Record<WeaponGlbId, AssetSource> = {
  weapon_liubei: { kind: 'local-url', path: wpnLiubeiUrl, byteLength: 104448 },
  weapon_guanyu: { kind: 'local-url', path: wpnGuanyuUrl, byteLength: 254976 },
  weapon_zhangfei: { kind: 'local-url', path: wpnZhangfeiUrl, byteLength: 134144 },
  weapon_zhaoyun: { kind: 'local-url', path: wpnZhaoyunUrl, byteLength: 183296 },
  weapon_zhuge: { kind: 'local-url', path: wpnZhugeUrl, byteLength: 130048 },
  weapon_lubu: { kind: 'local-url', path: wpnLubuUrl, byteLength: 185344 },
  weapon_huangzhong: { kind: 'local-url', path: wpnHuangzhongUrl, byteLength: 168960 },
  weapon_huangzhong02: { kind: 'local-url', path: wpnHuangzhongQuiverUrl, byteLength: 120832 },
  weapon_shield_minion: { kind: 'local-url', path: wpnShieldMinionUrl, byteLength: 117760 },
};
