import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Player } from './player.js';
import { World } from './world.js';
import { loadFBX, loadOBJ, loadTexture, normalize, applyTexture, bakeProp } from './loaders.js';

// ---------------------------------------------------------------- renderer
const container = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc7ec);
scene.fog = new THREE.Fog(0x8fc7ec, 95, 250);

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
camera.position.set(0, CONFIG.camera.y, CONFIG.camera.z);

function resize() {
  const w = container.clientWidth, h = container.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- lighting
const hemi = new THREE.HemisphereLight(0xdcf0ff, 0x6b6354, 1.45);
scene.add(hemi);
const ambient = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xfff4dc, 2.5);
sun.position.set(-16, 30, 14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 95;
sun.shadow.camera.left = -24;
sun.shadow.camera.right = 24;
sun.shadow.camera.top = 32;
sun.shadow.camera.bottom = -20;
sun.shadow.bias = -0.0014;
scene.add(sun);
scene.add(sun.target);

// ---------------------------------------------------------------- assets
const assets = {};
const ui = {
  loading: document.getElementById('loading'),
  menu: document.getElementById('menu'),
  gameover: document.getElementById('gameover'),
  hud: document.getElementById('hud'),
  loadfill: document.getElementById('loadfill'),
  score: document.getElementById('score'),
  best: document.getElementById('best'),
  coins: document.getElementById('coins'),
  boardTimer: document.getElementById('boardTimer'),
  goScore: document.getElementById('goScore'),
  goCoins: document.getElementById('goCoins'),
  goBest: document.getElementById('goBest')
};

let loaded = 0;
const TOTAL_STEPS = 4;
function step() {
  loaded++;
  ui.loadfill.style.width = Math.round((loaded / TOTAL_STEPS) * 100) + '%';
}

function pickMeshes(root, regex) {
  const out = [];
  root.traverse((n) => { if (n.isMesh && regex.test(n.name)) out.push(n); });
  return out;
}

async function loadAssets() {
  const mainTex = loadTexture('./assets/textures/main.png');
  const trainsTex = loadTexture('./assets/textures/trains.png');

  // ---- real city map: whole level, oriented and looped --------
  assets.lib = {};
  const city = await loadOBJ('./assets/models/citymap.obj');
  const trainRe = /^(train_|default(\s|$))/i;
  const isObstacle = (nm) => trainRe.test(nm) || /^blocker_/i.test(nm);
  const hideRe = /^(jake_|Jake_|Text$|Cube$|Fresh_BoomBox)/i;

  // rotate every mesh onto the game's forward (-Z) axis
  city.traverse((n) => { if (n.isMesh) n.geometry.rotateY(CONFIG.mapRotY); });

  // centre lane: midpoint of the obstacle x-spread
  let obMinX = Infinity, obMaxX = -Infinity, mapMaxZ = -Infinity, mapMinZ = Infinity;
  city.traverse((n) => {
    if (!n.isMesh) return;
    n.geometry.computeBoundingBox();
    const b = n.geometry.boundingBox;
    mapMaxZ = Math.max(mapMaxZ, b.max.z);
    mapMinZ = Math.min(mapMinZ, b.min.z);
    if (isObstacle(n.name)) {
      obMinX = Math.min(obMinX, (b.min.x + b.max.x) / 2);
      obMaxX = Math.max(obMaxX, (b.min.x + b.max.x) / 2);
    }
  });
  const tx = -(obMinX + obMaxX) / 2;          // centre lane -> x = 0
  const tz = 10 - mapMaxZ;                     // near end -> z = +10
  city.traverse((n) => { if (n.isMesh) n.geometry.translate(tx, 0, tz); });
  const mapLen = mapMaxZ - mapMinZ;

  // texture, hide originals, collect obstacle hitboxes
  const obstacles = [];
  city.traverse((n) => {
    if (!n.isMesh) return;
    const train = trainRe.test(n.name);
    n.material = new THREE.MeshStandardMaterial({
      map: train ? trainsTex : mainTex, color: 0xffffff, roughness: 0.82, metalness: 0.08
    });
    n.castShadow = false;
    n.receiveShadow = true;
    if (hideRe.test(n.name)) { n.visible = false; return; }
    if (isObstacle(n.name)) {
      n.geometry.computeBoundingBox();
      const b = n.geometry.boundingBox;
      let type = 'train';
      if (/^blocker_jump/i.test(n.name)) type = 'jump';
      else if (/^blocker_roll/i.test(n.name)) type = 'roll';
      else if (/^blocker_standard/i.test(n.name)) type = 'std';
      obstacles.push({
        type,
        x: (b.min.x + b.max.x) / 2,
        z: (b.min.z + b.max.z) / 2,
        halfZ: (b.max.z - b.min.z) / 2,
        top: b.max.y
      });
    }
  });
  assets.mapModel = city;
  assets.mapInfo = { length: mapLen, obstacles };
  step();

  // ---- player (rigged Jake) -----------------------------------
  const jakeTex = loadTexture('./assets/textures/jake.png');
  const jakeFbx = await loadFBX('./assets/models/jake.fbx');
  // extract the real in-hand coin model for pickups
  const coinSrc = pickMeshes(jakeFbx, /coin_GEO/)[0];
  if (coinSrc) {
    const coin = bakeProp(coinSrc, null, { anchor: 'center', fitSize: 0.85, extraColor: 0xffce3a });
    coin.material.metalness = 0.85;
    coin.material.roughness = 0.3;
    coin.material.emissive = new THREE.Color(0x6a4d00);
    assets.lib.coin = coin;
  } else {
    const coin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.1, 22),
      new THREE.MeshStandardMaterial({ color: 0xffce3a, metalness: 0.85, roughness: 0.3,
        emissive: 0x6a4d00 }));
    coin.rotation.x = Math.PI / 2;
    coin.castShadow = true;
    assets.lib.coin = coin;
  }
  // drop meshes parked far away in the source file
  const drop = [];
  jakeFbx.traverse((n) => {
    if (n.isMesh && (/hide_ingame/i.test(n.name) || /skateboard_GEO/i.test(n.name))) drop.push(n);
  });
  drop.forEach((n) => n.parent && n.parent.remove(n));
  applyTexture(jakeFbx, jakeTex, { cast: true });
  const norm = normalize(jakeFbx, CONFIG.playerHeight, 'y');
  norm.inner.traverse((n) => { if (n.isMesh) n.frustumCulled = false; });
  assets.jake = norm.object;
  step();

  // ---- hoverboard --------------------------------------------
  try {
    const boardObj = await loadOBJ('./assets/models/board.obj');
    const boardTex = loadTexture('./assets/textures/board.png');
    applyTexture(boardObj, boardTex, { color: 0xff7f2a, roughness: 0.5 });
    assets.boardModel = normalize(boardObj, 1.7, 'max').object;
  } catch (e) { console.warn('board load failed', e); }
  step();

  // ---- inspector chaser --------------------------------------
  try {
    const inspObj = await loadOBJ('./assets/models/inspector.obj');
    const enemyTex = loadTexture('./assets/textures/enemies.png');
    applyTexture(inspObj, enemyTex, { color: 0x3b5bbf });
    assets.inspector = normalize(inspObj, 2.05, 'y').object;
  } catch (e) { console.warn('inspector load failed', e); }
  step();
}

// ---------------------------------------------------------------- game objects
let player, world, inspector;
let inspectorBob = 0;

function buildGame() {
  world = new World(scene, assets);

  player = new Player(assets.jake);
  scene.add(player.root);

  // inspector chaser
  inspector = new THREE.Group();
  if (assets.inspector) {
    inspector.add(assets.inspector);
  } else {
    const fallback = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 1.1, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b5bbf })
    );
    fallback.position.y = 1.0;
    inspector.add(fallback);
  }
  inspector.position.set(0, 0, 6.2);
  scene.add(inspector);
}

// ---------------------------------------------------------------- state
const STATE = { LOADING: 0, MENU: 1, PLAY: 2, DYING: 3, OVER: 4 };
let state = STATE.LOADING;
let speed = CONFIG.startSpeed;
let coins = 0;
let best = Number(localStorage.getItem('subwaysurf_best') || 0);
let dyingTimer = 0;

function setOverlay() {
  ui.loading.classList.toggle('hidden', state !== STATE.LOADING);
  ui.menu.classList.toggle('hidden', state !== STATE.MENU);
  ui.gameover.classList.toggle('hidden', state !== STATE.OVER);
  ui.hud.classList.toggle('hidden', state !== STATE.PLAY && state !== STATE.DYING);
}

function startGame() {
  speed = CONFIG.startSpeed;
  coins = 0;
  dyingTimer = 0;
  world.reset();
  player.reset();
  inspector.position.set(0, 0, 6.2);
  state = STATE.PLAY;
  setOverlay();
}

function gameOver() {
  const dist = Math.floor(world.distance);
  if (dist > best) { best = dist; localStorage.setItem('subwaysurf_best', best); }
  ui.goScore.textContent = dist;
  ui.goCoins.textContent = coins;
  ui.goBest.textContent = best;
  state = STATE.OVER;
  setOverlay();
}

// ---------------------------------------------------------------- input
function onKey(e) {
  const k = e.key.toLowerCase();
  if (state === STATE.MENU && (k === 'enter' || k === ' ')) { startGame(); return; }
  if (state === STATE.OVER && (k === 'enter' || k === ' ')) { startGame(); return; }
  if (state !== STATE.PLAY) return;
  if (k === 'arrowleft' || k === 'a') player.moveLeft();
  else if (k === 'arrowright' || k === 'd') player.moveRight();
  else if (k === 'arrowup' || k === 'w' || k === ' ') player.jump();
  else if (k === 'arrowdown' || k === 's') player.roll();
}
window.addEventListener('keydown', onKey);
document.getElementById('playBtn').addEventListener('click', startGame);
document.getElementById('retryBtn').addEventListener('click', startGame);

// ---------------------------------------------------------------- collision
function laneX(l) { return (l - 1) * CONFIG.laneWidth; }

function checkCollisions() {
  const hb = player.hitbox;

  // ---- obstacles (real trains / blockers baked into the level) ----
  if (!player.board) {
    for (const o of world.activeObstacles()) {
      if (Math.abs(o.z) > o.halfZ + 0.5) continue;
      if (Math.abs(player.x - o.x) > 0.95) continue;
      let hit;
      if (o.type === 'roll') hit = player.state !== 'roll';
      else if (o.type === 'jump' || o.type === 'std') hit = hb.bottom < (o.top || 1.4);
      else hit = true;                       // train: must change lane
      if (hit) {
        player.kill();
        state = STATE.DYING;
        dyingTimer = 0;
        break;
      }
    }
  }

  // ---- coins & hoverboards ----
  for (let i = world.items.length - 1; i >= 0; i--) {
    const it = world.items[i];
    const z = it.mesh.position.z;
    if (Math.abs(z) > 1.0) continue;
    if (Math.abs(player.x - it.mesh.position.x) > 1.0) continue;
    if (it.kind === 'board') {
      player.pickBoard();
      world.group.remove(it.mesh);
      world.items.splice(i, 1);
      continue;
    }
    const cy = it.mesh.position.y;
    if (cy >= hb.bottom - 0.6 && cy <= hb.top + 0.6) {
      coins += CONFIG.coinValue;
      world.group.remove(it.mesh);
      world.items.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();

function updateCamera(dt) {
  const tx = player.x * 0.35;
  camera.position.x += (tx - camera.position.x) * Math.min(1, dt * 6);
  const ty = CONFIG.camera.y + player.y * 0.25;
  camera.position.y += (ty - camera.position.y) * Math.min(1, dt * 6);
  camera.lookAt(player.x * 0.4, CONFIG.camera.look + player.y * 0.3, -6);
}

function updateInspector(dt, chase) {
  const tx = player.x * (chase ? 1 : 0.6);
  inspector.position.x += (tx - inspector.position.x) * Math.min(1, dt * 5);
  inspectorBob += dt * 15;
  inspector.position.y = Math.abs(Math.sin(inspectorBob)) * 0.12;
  inspector.rotation.z = Math.sin(inspectorBob) * 0.04;
  if (chase) {
    // lunge toward the player
    inspector.position.z += (0.6 - inspector.position.z) * Math.min(1, dt * 3.5);
  }
}

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (window.__paused) { renderer.render(scene, camera); return; }

  if (state === STATE.PLAY) {
    speed = Math.min(CONFIG.maxSpeed, speed + CONFIG.speedRamp * dt);
    world.update(dt, speed);
    player.update(dt, speed);
    checkCollisions();
    updateCamera(dt);
    updateInspector(dt, false);

    ui.score.textContent = Math.floor(world.distance) + ' m';
    ui.best.textContent = 'Рекорд: ' + best + ' m';
    ui.coins.textContent = coins;
    if (player.board) {
      ui.boardTimer.classList.remove('hidden');
      ui.boardTimer.textContent = 'Ховерборд: ' + player.boardTime.toFixed(1);
    } else {
      ui.boardTimer.classList.add('hidden');
    }
  } else if (state === STATE.DYING) {
    dyingTimer += dt;
    speed = Math.max(0, speed - dt * 60);
    world.update(dt, speed);
    player.update(dt, speed);
    updateCamera(dt);
    updateInspector(dt, true);
    if (dyingTimer > 1.4) gameOver();
  } else {
    // idle spin on menu / gameover
    if (world) world.update(dt, 6);
    if (player && state === STATE.MENU) player.update(dt, 6);
    updateCamera(dt);
  }

  if (assets.jake) {
    sun.target.position.set(player ? player.x : 0, 0, -2);
  }
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- boot
async function boot() {
  resize();
  ui.best.textContent = 'Рекорд: ' + best + ' m';
  try {
    await loadAssets();
  } catch (e) {
    ui.loading.querySelector('.subtitle').textContent = 'Ошибка загрузки: ' + e.message;
    console.error(e);
    return;
  }
  buildGame();
  world.reset();
  player.reset();
  window.__dbg = { camera, renderer, scene, assets, get player() { return player; },
    get world() { return world; }, inspector, THREE };
  state = STATE.MENU;
  setOverlay();
  tick();
}
boot();
