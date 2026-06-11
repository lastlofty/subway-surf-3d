import * as THREE from 'three';
import { CONFIG } from './config.js';

const laneX = (l) => (l - 1) * CONFIG.laneWidth;

// The whole real Subway Surfers level is used as the track: two copies of it
// run end-to-end and recycle, so the run is endless. The level's own baked-in
// trains and blockers act as the obstacles (a guaranteed-passable layout).
// Coins and hoverboards are spawned dynamically on clear lanes.
export class World {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.info = assets.mapInfo;
    this.len = this.info.length;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.copies = [];
    for (let i = 0; i < 2; i++) {
      const c = assets.mapModel.clone();
      this.group.add(c);
      this.copies.push(c);
    }
    this.items = [];          // coins + hoverboards
    this.distance = 0;
    this.frontier = 0;
  }

  reset() {
    this.distance = 0;
    this.copies[0].position.z = 0;
    this.copies[1].position.z = -this.len;
    for (const it of this.items) this.group.remove(it.mesh);
    this.items.length = 0;
    this.frontier = -28;
    while (this.frontier > -CONFIG.coinSpawnAhead) this._spawnItems();
  }

  // obstacles whose world-z is near the player this frame
  activeObstacles() {
    const list = [];
    for (const c of this.copies) {
      const oz = c.position.z;
      for (const o of this.info.obstacles) {
        const z = oz + o.z;
        if (z > -70 && z < 32) {
          list.push({ type: o.type, x: o.x, z, halfZ: o.halfZ, top: o.top });
        }
      }
    }
    return list;
  }

  _laneBlockedAt(lane, z) {
    const lx = laneX(lane);
    for (const c of this.copies) {
      for (const o of this.info.obstacles) {
        const wz = c.position.z + o.z;
        if (Math.abs(wz - z) < o.halfZ + 4.5 && Math.abs(o.x - lx) < 1.25) return true;
      }
    }
    return false;
  }

  _spawnItems() {
    this.frontier -= 9 + Math.random() * 10;
    const z = this.frontier;
    const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
    let lane = -1;
    for (const l of lanes) {
      if (!this._laneBlockedAt(l, z)) { lane = l; break; }
    }
    if (lane < 0) return;

    if (Math.random() < 0.05 && this.assets.boardModel) {
      // hoverboard pickup
      const holder = new THREE.Group();
      const board = this.assets.boardModel.clone();
      board.position.y = 0.55;
      holder.add(board);
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.8, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: 0.25 }));
      glow.position.y = 0.7;
      holder.add(glow);
      holder.position.set(laneX(lane), 0, z);
      this.group.add(holder);
      this.items.push({ mesh: holder, kind: 'board' });
      return;
    }

    // a run of coins
    const n = 4 + ((Math.random() * 4) | 0);
    const arc = Math.random() < 0.28;
    for (let i = 0; i < n; i++) {
      const holder = new THREE.Group();
      holder.add(this.assets.lib.coin.clone());
      const cy = arc ? 0.8 + Math.sin((i / (n - 1)) * Math.PI) * 1.9 : 0.95;
      holder.position.set(laneX(lane), cy, z - i * 1.7);
      this.group.add(holder);
      this.items.push({ mesh: holder, kind: 'coin' });
    }
  }

  update(dt, speed) {
    const move = speed * dt;
    this.distance += move;
    this.frontier += move;

    for (const c of this.copies) {
      c.position.z += move;
      if (c.position.z + 10 - this.len > CONFIG.camera.z + CONFIG.recycleBehind) {
        c.position.z -= 2 * this.len;
      }
    }
    for (const it of this.items) {
      it.mesh.position.z += move;
      if (it.kind === 'coin') {
        it.mesh.children[0].rotation.y += dt * 5;
      } else {
        it.mesh.rotation.y += dt * 2.4;
        it.mesh.position.y = Math.sin(performance.now() * 0.003) * 0.12;
      }
    }
    this.items = this.items.filter((it) => {
      if (it.mesh.position.z > CONFIG.camera.z + CONFIG.recycleBehind) {
        this.group.remove(it.mesh);
        return false;
      }
      return true;
    });
    while (this.frontier > -CONFIG.coinSpawnAhead) this._spawnItems();
  }
}
