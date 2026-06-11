import * as THREE from 'three';
import { CONFIG } from './config.js';

// Rotate a bone by `angle` around `axis` (expressed in the bone's parent space),
// keeping its original rest orientation.
function poseBone(bone, axis, angle) {
  if (!bone) return;
  const delta = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  bone.quaternion.copy(bone.userData.rest).premultiply(delta);
}

const AX = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1)
};

export class Player {
  constructor(model) {
    this.root = new THREE.Group();          // gameplay transform
    this.tilt = new THREE.Group();          // lean / roll spin
    this.model = model;                     // normalized Jake wrapper
    this.model.rotation.y = Math.PI;        // face away from camera (run forward)
    this.tilt.add(this.model);
    this.root.add(this.tilt);

    this.lane = 1;                          // 0,1,2
    this.x = 0;
    this.bump = 0;                          // sideways recoil at edge walls
    this.y = 0;
    this.vy = 0;
    this.onGround = true;
    this.state = 'run';                     // run | jump | roll
    this.rollTime = 0;
    this.runPhase = 0;
    this.alive = true;
    this.board = false;
    this.boardTime = 0;
    this.deathTime = 0;

    this.bones = {};
    this._collectBones();
  }

  _collectBones() {
    const want = [
      'hips_s', 'spine_mid_s', 'chest_s', 'neck_s', 'head_s',
      'L_upperLeg_s', 'L_lowerLeg_s', 'L_ankle_s',
      'R_upperLeg_s', 'R_lowerLeg_s', 'R_ankle_s',
      'L_clavicle_s', 'L_shoulder_s', 'L_elbow_s', 'L_wrist_s',
      'R_clavicle_s', 'R_shoulder_s', 'R_elbow_s', 'R_wrist_s'
    ];
    this.model.traverse((n) => {
      if (n.isBone && want.includes(n.name) && !this.bones[n.name]) {
        n.userData.rest = n.quaternion.clone();
        this.bones[n.name] = n;
      }
    });
  }

  reset() {
    this.lane = 1; this.x = 0; this.bump = 0; this.y = 0; this.vy = 0;
    this.onGround = true; this.state = 'run'; this.rollTime = 0;
    this.alive = true; this.board = false; this.boardTime = 0;
    this.deathTime = 0; this.runPhase = 0;
    this.root.position.set(0, 0, 0);
    this.tilt.rotation.set(0, 0, 0);
  }

  moveLeft() {
    if (!this.alive) return;
    if (this.lane > 0) this.lane--;
    else this.bump = -CONFIG.wallBump;      // slam into the left wall
  }

  moveRight() {
    if (!this.alive) return;
    if (this.lane < 2) this.lane++;
    else this.bump = CONFIG.wallBump;       // slam into the right wall
  }

  jump() {
    if (!this.alive) return;
    if (this.onGround) {
      this.vy = CONFIG.jumpVelocity;
      this.onGround = false;
      this.state = 'jump';
    }
  }

  roll() {
    if (!this.alive) return;
    if (this.onGround) {
      this.state = 'roll';
      this.rollTime = CONFIG.rollDuration;
    } else {
      // fast-fall into a roll
      this.vy = Math.min(this.vy, -CONFIG.jumpVelocity * 0.6);
    }
  }

  pickBoard() { this.board = true; this.boardTime = CONFIG.boardDuration; }

  kill() {
    if (!this.alive) return;
    this.alive = false;
    this.state = 'dead';
    this.board = false;
  }

  // collision box in local space (x lane handled outside)
  get hitbox() {
    let h = 1.7, yOff = 0.85;
    if (this.state === 'roll') { h = 0.9; yOff = 0.45; }
    return { halfW: 0.45, bottom: this.y + yOff - h / 2, top: this.y + yOff + h / 2 };
  }

  update(dt, speed) {
    const targetX = (this.lane - 1) * CONFIG.laneWidth;
    this.x += (targetX - this.x) * Math.min(1, dt * CONFIG.laneLerp);

    // vertical physics
    if (!this.onGround) {
      this.vy += CONFIG.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0; this.onGround = true;
        if (this.state === 'jump') this.state = 'run';
      }
    }

    if (this.state === 'roll') {
      this.rollTime -= dt;
      if (this.rollTime <= 0 && this.onGround) this.state = 'run';
    }

    if (this.board && this.alive) {
      this.boardTime -= dt;
      if (this.boardTime <= 0) this.board = false;
    }

    this.bump += (0 - this.bump) * Math.min(1, dt * 11);
    if (Math.abs(this.bump) < 0.001) this.bump = 0;
    this.root.position.x = this.x + this.bump;
    this.root.position.y = this.y;

    // lean toward movement
    const lean = (targetX - this.x) * 0.18;
    this.tilt.rotation.z += (-lean - this.tilt.rotation.z) * Math.min(1, dt * 12);

    this._animate(dt, speed);
  }

  _animate(dt, speed) {
    const b = this.bones;
    if (this.state === 'dead') { this._poseDead(dt); return; }

    if (this.state === 'roll') {
      this._poseRoll(dt);
      return;
    }
    // ease tilt rotation back from a roll
    this.tilt.rotation.x += (0 - this.tilt.rotation.x) * Math.min(1, dt * 10);

    if (this.state === 'jump') { this._poseJump(); this.runPhase = 0; return; }

    // ---- run cycle ----
    this.runPhase += dt * (6.5 + speed * 0.16);
    const p = this.runPhase;
    const swing = Math.sin(p);
    const A = 0.95;             // leg swing amplitude

    poseBone(b.L_upperLeg_s, AX.x, swing * A);
    poseBone(b.R_upperLeg_s, AX.x, -swing * A);
    // knees bend when the leg travels backward
    poseBone(b.L_lowerLeg_s, AX.x, -Math.max(0, swing) * 1.5 - 0.2);
    poseBone(b.R_lowerLeg_s, AX.x, -Math.max(0, -swing) * 1.5 - 0.2);
    poseBone(b.L_ankle_s, AX.x, 0.2);
    poseBone(b.R_ankle_s, AX.x, 0.2);

    // arms swing opposite to legs
    poseBone(b.L_shoulder_s, AX.x, -swing * 0.7);
    poseBone(b.R_shoulder_s, AX.x, swing * 0.7);
    poseBone(b.L_elbow_s, AX.x, -1.15);
    poseBone(b.R_elbow_s, AX.x, -1.15);

    // torso bob & counter-rotation
    poseBone(b.spine_mid_s, AX.x, 0.12 + Math.abs(swing) * 0.05);
    poseBone(b.chest_s, AX.y, swing * 0.12);
    poseBone(b.head_s, AX.x, -0.12);

    // vertical bob
    const bob = Math.abs(Math.sin(p)) * 0.10;
    this.model.position.y = bob;
  }

  _poseJump() {
    const b = this.bones;
    poseBone(b.L_upperLeg_s, AX.x, 1.1);
    poseBone(b.R_upperLeg_s, AX.x, 0.7);
    poseBone(b.L_lowerLeg_s, AX.x, -1.5);
    poseBone(b.R_lowerLeg_s, AX.x, -1.0);
    poseBone(b.L_shoulder_s, AX.x, -1.6);
    poseBone(b.R_shoulder_s, AX.x, -1.6);
    poseBone(b.L_elbow_s, AX.x, -0.8);
    poseBone(b.R_elbow_s, AX.x, -0.8);
    poseBone(b.spine_mid_s, AX.x, 0.2);
    this.model.position.y = 0;
  }

  _poseRoll(dt) {
    const b = this.bones;
    // tucked ball
    poseBone(b.L_upperLeg_s, AX.x, 1.9);
    poseBone(b.R_upperLeg_s, AX.x, 1.9);
    poseBone(b.L_lowerLeg_s, AX.x, -2.0);
    poseBone(b.R_lowerLeg_s, AX.x, -2.0);
    poseBone(b.L_shoulder_s, AX.x, -2.4);
    poseBone(b.R_shoulder_s, AX.x, -2.4);
    poseBone(b.L_elbow_s, AX.x, -1.6);
    poseBone(b.R_elbow_s, AX.x, -1.6);
    poseBone(b.spine_mid_s, AX.x, 0.8);
    poseBone(b.chest_s, AX.x, 0.6);
    // forward somersault
    const t = 1 - Math.max(0, this.rollTime) / CONFIG.rollDuration;
    this.tilt.rotation.x = -t * Math.PI * 2;
    this.model.position.y = 0;
  }

  _poseDead(dt) {
    this.deathTime += dt;
    const b = this.bones;
    poseBone(b.L_shoulder_s, AX.x, -2.6);
    poseBone(b.R_shoulder_s, AX.x, -2.6);
    poseBone(b.spine_mid_s, AX.x, -0.4);
    poseBone(b.head_s, AX.x, -0.5);
    // stumble backward
    const t = Math.min(1, this.deathTime * 2.2);
    this.tilt.rotation.x += (0.5 - this.tilt.rotation.x) * Math.min(1, dt * 6);
    this.model.position.y = 0;
  }
}
