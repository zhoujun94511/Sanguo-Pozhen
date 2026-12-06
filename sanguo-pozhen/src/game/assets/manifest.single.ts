// Single-file offline build asset source table (inlined data URLs decoded directly to ArrayBuffer, zero network fetch).
import type { AssetId, AssetSource, WeaponGlbId } from '../types/contracts';
import liubeiData from '../../assets/models/hero_liubei.glb?inline';
import guanyuData from '../../assets/models/hero_guanyu.glb?inline';
import zhangfeiData from '../../assets/models/hero_zhangfei.glb?inline';
import zhaoyunData from '../../assets/models/hero_zhaoyun.glb?inline';
import zhugeData from '../../assets/models/hero_zhuge.glb?inline';
import lubuData from '../../assets/models/boss_lubu.glb?inline';
import minionData from '../../assets/models/minion_base.glb?inline';
import wpnLiubeiData from '../../assets/weapons/weapon_liubei.glb?inline';
import wpnGuanyuData from '../../assets/weapons/weapon_guanyu.glb?inline';
import wpnZhangfeiData from '../../assets/weapons/weapon_zhangfei.glb?inline';
import wpnZhaoyunData from '../../assets/weapons/weapon_zhaoyun.glb?inline';
import wpnZhugeData from '../../assets/weapons/weapon_zhuge.glb?inline';
import wpnLubuData from '../../assets/weapons/weapon_lubu.glb?inline';
import wpnHuangzhongData from '../../assets/weapons/weapon_huangzhong.glb?inline';
import wpnHuangzhongQuiverData from '../../assets/weapons/weapon_huangzhong02.glb?inline';
import wpnShieldMinionData from '../../assets/weapons/weapon_shield_minion.glb?inline';

export const BUILD_CHANNEL = 'single' as const;

function decodeDataUrlToBuffer(dataUrl: string): ArrayBuffer {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) {
    throw new Error('Invalid inline GLB data URL');
  }
  const b64 = dataUrl.slice(comma + 1);
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }
  const buf = Buffer.from(b64, 'base64');
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function inlineSource(dataUrl: string, byteLength: number): AssetSource {
  return {
    kind: 'inline',
    byteLength,
    readBytes: async () => decodeDataUrlToBuffer(dataUrl),
  };
}

export const ASSET_SOURCES: Record<AssetId, AssetSource> = {
  char_liubei: inlineSource(liubeiData, 1686824),
  char_guanyu: inlineSource(guanyuData, 1725236),
  char_zhangfei: inlineSource(zhangfeiData, 1768136),
  char_zhaoyun: inlineSource(zhaoyunData, 1680780),
  char_zhuge: inlineSource(zhugeData, 1492600),
  char_lubu: inlineSource(lubuData, 2026392),
  char_minion: inlineSource(minionData, 421488),
};

export const WEAPON_GLB_SOURCES: Record<WeaponGlbId, AssetSource> = {
  weapon_liubei: inlineSource(wpnLiubeiData, 104448),
  weapon_guanyu: inlineSource(wpnGuanyuData, 254976),
  weapon_zhangfei: inlineSource(wpnZhangfeiData, 134144),
  weapon_zhaoyun: inlineSource(wpnZhaoyunData, 183296),
  weapon_zhuge: inlineSource(wpnZhugeData, 130048),
  weapon_lubu: inlineSource(wpnLubuData, 185344),
  weapon_huangzhong: inlineSource(wpnHuangzhongData, 168960),
  weapon_huangzhong02: inlineSource(wpnHuangzhongQuiverData, 120832),
  weapon_shield_minion: inlineSource(wpnShieldMinionData, 117760),
};
