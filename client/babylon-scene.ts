import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { engineAttribution } from '../src/engine-attribution.js';

export function createGameScene(engine: ConstructorParameters<typeof Scene>[0]) {
  const scene = new Scene(engine);
  scene.metadata = { engineAttribution };
  return scene;
}

export class BabylonScene {
  readonly engine: Engine;
  readonly scene: Scene;
  #disposed = false;

  constructor(canvas: HTMLCanvasElement, antialias: boolean, options?: ConstructorParameters<typeof Engine>[2]) {
    this.engine = new Engine(canvas, antialias, options);
    try {
      this.scene = createGameScene(this.engine);
    } catch (error) {
      this.engine.dispose();
      throw error;
    }
  }

  start(frame: () => void = () => this.scene.render()) {
    if (this.#disposed) throw new Error('Cannot start a disposed Babylon scene');
    this.stop();
    this.engine.runRenderLoop(frame);
  }

  stop() {
    this.engine.stopRenderLoop();
  }

  dispose() {
    if (this.#disposed) return;
    this.#disposed = true;
    this.stop();
    try {
      this.scene.dispose();
    } finally {
      this.engine.dispose();
    }
  }
}
