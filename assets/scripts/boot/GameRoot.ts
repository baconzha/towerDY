// 工程入口（Cocos 3.8 组件，只在引擎内运行，不参与 node 单测）
// 职责：竖屏 720×1280、安装 __TW 探针、每帧递增 tick、切后台暂停
// 说明：Cocos Creator 不可用环境下本文件未做引擎内验证（见 B1 阻塞点）

import { _decorator, Component, Game, game, ResolutionPolicy, view } from 'cc';
import { DATA_VERSION } from '../data/index';
import { sceneFlow } from '../core/flow';
import { installProbe, setProbePaused, setProbeScene, tickProbe } from '../core/probe';

const { ccclass } = _decorator;

@ccclass('GameRoot')
export class GameRoot extends Component {
  private paused = false;

  onLoad(): void {
    // 竖屏 720×1280：宽度固定，保证 720 宽下卡牌描述 2 行不溢出
    view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_WIDTH);
    setProbeScene(sceneFlow.scene);
    installProbe(() => null, DATA_VERSION);
    game.on(Game.EVENT_HIDE, this.handleHide, this);
    game.on(Game.EVENT_SHOW, this.handleShow, this);
  }

  onDestroy(): void {
    game.off(Game.EVENT_HIDE, this.handleHide, this);
    game.off(Game.EVENT_SHOW, this.handleShow, this);
  }

  update(): void {
    if (!this.paused) tickProbe();
  }

  private handleHide(): void {
    this.paused = true;
    setProbePaused(true);
  }

  private handleShow(): void {
    this.paused = false;
    setProbePaused(false);
  }
}
