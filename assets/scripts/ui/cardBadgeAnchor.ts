// @generated 勿手改 —— 源：data/badge-anchor.json（AU），生成器：tools/gen-badge-anchor/index.js
// 角标是独立 sprite 层，不烧进整卡；prefab 在卡面上层按此锚点挂载

export const BADGE_LAYER = 'badge';

export const BADGE_ANCHOR = { x: 300, y: 8, w: 44, h: 44, origin: "top-left" } as const;
export const BADGE_CARD_SIZE = { w: 360, h: 504 } as const;
export const BADGE_SPRITES = { upgradable: "frames/ui_card_badge_upgradable.png", upgraded: "frames/ui_card_badge_upgraded.png" } as const;
export const BADGE_UPGRADABLE_IDS: readonly string[] = ["strike","quick_slash","sweep","sunder","heavy_slash","defend","iron_wall","brace","steady","sunder_wave","armor_crush","shield_bash","press","venom_edge","toxic_thrust","quick_stab","double_cut","bone_break","execution","war_cry","whetstone","rage_breath","intimidate","toxic_cloud","expose","bulwark_stance","second_wind","feint","war_plan"];
export const BADGE_NOT_UPGRADABLE_IDS: readonly string[] = ["tactics"];
