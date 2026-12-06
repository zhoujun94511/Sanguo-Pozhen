// Offscreen 3D GLB PortraitRenderer (replaces 20x20 pixel portraits with real smooth 3D busts).
// Uses an isolated Scene + Camera rendered via the shared WebGLRenderer into an offscreen RenderTarget,
// cached per character/NPC identity key so HUD, dialogue, select, records, and result share crisp portraits.
import * as THREE from 'three';
import { OfficerView } from './OfficerView';

export class PortraitRenderer {
  private cache = new Map<string, string>();
  private inflight = new Map<string, Promise<string>>();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30);
  private target: THREE.WebGLRenderTarget | null = null;
  private readBuffer: Uint8Array | null = null;
  private size = 192;
  private disposed = false;

  constructor() {
    const hemi = new THREE.HemisphereLight(0xeef2fa, 0x3b302a, 1.05);
    const key = new THREE.DirectionalLight(0xfff0dc, 1.95);
    key.position.set(1.6, 2.5, 2.8);
    const rim = new THREE.DirectionalLight(0x7ac8ff, 0.95);
    rim.position.set(-2.0, 2.0, -2.0);
    this.scene.add(hemi, key, rim);
  }

  getCached(identityId: string): string | null {
    return this.cache.get(identityId) ?? null;
  }

  async renderPortrait(renderer: THREE.WebGLRenderer, identityId: string): Promise<string> {
    if (this.disposed) return '';
    const existing = this.cache.get(identityId);
    if (existing) return existing;
    const pending = this.inflight.get(identityId);
    if (pending) return pending;

    const job = this.captureInternal(renderer, identityId).finally(() => {
      this.inflight.delete(identityId);
    });
    this.inflight.set(identityId, job);
    return job;
  }

  private async captureInternal(renderer: THREE.WebGLRenderer, identityId: string): Promise<string> {
    if (this.disposed) return '';

    const view = await OfficerView.create(identityId);
    try {
      if (this.disposed) return '';
      if (!this.target) {
        this.target = new THREE.WebGLRenderTarget(this.size, this.size, {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          type: THREE.UnsignedByteType,
        });
        this.readBuffer = new Uint8Array(this.size * this.size * 4);
      }
      view.root.position.set(0, 0, 0);
      view.root.rotation.set(0, 0.18, 0);
      view.stepPreview(0.05, 'idle');
      this.scene.add(view.root);

      // Frame upper chest & face using authoritative scaled body height (immune to long spear/halberd extents!)
      view.root.updateMatrixWorld(true);
      const bodyH = 1.78 * view.recipe.scale;
      const faceY = bodyH * 0.85;
      const dist = bodyH * 0.56;
      this.camera.position.set(0.06, faceY + 0.02, dist);
      this.camera.lookAt(0, faceY - 0.03, 0);
      this.camera.updateMatrixWorld(true);

      const prevTarget = renderer.getRenderTarget();
      const prevClearAlpha = renderer.getClearAlpha();
      const prevClearColor = new THREE.Color();
      renderer.getClearColor(prevClearColor);

      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0x161a24, 1);
      renderer.clear(true, true, true);
      renderer.render(this.scene, this.camera);
      renderer.readRenderTargetPixels(this.target, 0, 0, this.size, this.size, this.readBuffer!);

      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClearColor, prevClearAlpha);

      // Flip Y into 2D canvas and export crisp PNG data URL
      const canvas = document.createElement('canvas');
      canvas.width = this.size;
      canvas.height = this.size;
      const ctx = canvas.getContext('2d');
      if (ctx && this.readBuffer) {
        const imgData = ctx.createImageData(this.size, this.size);
        const rowBytes = this.size * 4;
        for (let y = 0; y < this.size; y++) {
          const srcOff = (this.size - 1 - y) * rowBytes;
          const dstOff = y * rowBytes;
          imgData.data.set(this.readBuffer.subarray(srcOff, srcOff + rowBytes), dstOff);
        }
        ctx.putImageData(imgData, 0, 0);
      }
      const dataUrl = canvas.toDataURL('image/png');
      this.cache.set(identityId, dataUrl);
      return dataUrl;
    } finally {
      view.dispose();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.target?.dispose();
    this.target = null;
    this.readBuffer = null;
    this.inflight.clear();
    this.cache.clear();
  }
}
