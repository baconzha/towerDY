// 场景流程（CD-01）：只做跳转白名单，不写规则；UI 订阅 state:scene 重绘

import { stateBus } from './events';

export type SceneName = 'Boot' | 'Home' | 'Map' | 'Battle' | 'Result';

const FLOW: Record<SceneName, readonly SceneName[]> = {
  Boot: ['Home'],
  Home: ['Map', 'Result'],
  Map: ['Battle', 'Result', 'Home'],
  Battle: ['Map', 'Result'],
  Result: ['Home', 'Map'],
};

export class SceneFlow {
  private current: SceneName = 'Boot';

  get scene(): SceneName {
    return this.current;
  }

  canGo(next: SceneName): boolean {
    return FLOW[this.current].indexOf(next) >= 0;
  }

  // 非法跳转直接抛错，避免"切场景不闪白"这条验收被悄悄绕过
  go(next: SceneName): void {
    if (!this.canGo(next)) throw new Error(`非法场景跳转: ${this.current} -> ${next}`);
    this.current = next;
    stateBus.emit('state:scene', { scene: next });
  }

  reset(): void {
    this.current = 'Boot';
  }
}

export const sceneFlow = new SceneFlow();
