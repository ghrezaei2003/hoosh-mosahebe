import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CLIP_ALIASES = {
  idle: ['idle', 'breathing', 'standing'],
  greet: ['greet', 'hello', 'wave'],
  talk: ['talk', 'speaking'],
  think: ['think', 'thinking'],
  point: ['point', 'indicate'],
  celebrate: ['celebrate', 'happy']
};

export class DanaAvatar {
  constructor(canvas, fallback) {
    this.canvas = canvas;
    this.fallback = fallback;
    this.mixer = null;
    this.actions = new Map();
    this.current = null;
    this.clock = new THREE.Clock();
    this.ready = false;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.model = null;
    this.resizeObserver = null;
    this.animationFrame = 0;
  }

  async init(modelUrl) {
    if (!modelUrl || !this.canvas) return false;

    try {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
      this.camera.position.set(0, 1.35, 4.1);

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true
      });

      this.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, 1.7)
      );
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;

      this.scene.add(
        new THREE.HemisphereLight(0xffffff, 0x5d4778, 2.0)
      );

      const key = new THREE.DirectionalLight(0xffe6d2, 2.2);
      key.position.set(2, 4, 3);
      this.scene.add(key);

      const fill = new THREE.DirectionalLight(0x9b8cff, 1.0);
      fill.position.set(-3, 2, 1);
      this.scene.add(fill);

      const gltf = await new GLTFLoader().loadAsync(modelUrl);

      this.model = gltf.scene;
      this.scene.add(this.model);

      this.mixer = new THREE.AnimationMixer(this.model);

      for (const clip of gltf.animations || []) {
        const action = this.mixer.clipAction(clip);
        this.actions.set(clip.name.toLowerCase(), action);
      }

      this.resize();

      if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
        this.resizeObserver = new ResizeObserver(this.resize);
        this.resizeObserver.observe(this.canvas.parentElement);
      } else {
        window.addEventListener('resize', this.resize);
      }

      this.ready = true;

      if (this.fallback) this.fallback.hidden = true;
      this.canvas.hidden = false;

      this.play('idle');
      this.animate();

      return true;
    } catch (error) {
      console.info('DANA_MODEL_NOT_READY', error?.message || error);
      this.dispose();

      if (this.canvas) this.canvas.hidden = true;
      if (this.fallback) this.fallback.hidden = false;

      return false;
    }
  }

  resize = () => {
    if (!this.renderer || !this.canvas?.parentElement || !this.camera) return;

    const rect = this.canvas.parentElement.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);

    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  };

  play(kind) {
    if (!this.ready || !this.mixer) return;

    const aliases = CLIP_ALIASES[kind] || [kind];

    const entry = [...this.actions.entries()].find(([name]) =>
      aliases.some(alias => name.includes(alias))
    );

    if (!entry) return;

    const next = entry[1];
    if (this.current === next) return;

    next.reset().fadeIn(0.25).play();

    if (this.current) this.current.fadeOut(0.25);

    this.current = next;
  }

  setExpression(name, influence = 0.45) {
    if (!this.model) return;

    const keys = {
      smile: /smile|happy/i,
      blink: /blink/i,
      concern: /sad|frown|concern/i
    };

    const pattern = keys[name];
    if (!pattern) return;

    this.model.traverse(object => {
      if (
        !object.isMesh ||
        !object.morphTargetDictionary ||
        !object.morphTargetInfluences
      ) return;

      Object.entries(object.morphTargetDictionary).forEach(([key, index]) => {
        if (pattern.test(key)) {
          object.morphTargetInfluences[index] = THREE.MathUtils.clamp(
            influence,
            0,
            1
          );
        }
      });
    });
  }

  animate = () => {
    if (!this.ready) return;

    this.animationFrame = requestAnimationFrame(this.animate);

    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.mixer?.update(delta);
    this.renderer?.render(this.scene, this.camera);
  };

  dispose() {
    this.ready = false;

    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = 0;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.resize);

    this.mixer?.stopAllAction();

    if (this.model) {
      this.mixer?.uncacheRoot(this.model);

      this.model.traverse(object => {
        object.geometry?.dispose();

        const materials = Array.isArray(object.material)
          ? object.material
          : object.material ? [object.material] : [];

        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value?.isTexture) value.dispose();
          }
          material.dispose();
        }
      });
    }

    this.actions.clear();
    this.current = null;
    this.mixer = null;
    this.model = null;

    this.renderer?.dispose();
    this.renderer = null;

    this.scene?.clear();
    this.scene = null;
    this.camera = null;

    if (this.canvas) this.canvas.hidden = true;
    if (this.fallback) this.fallback.hidden = false;
  }
}
