import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

const texLoader = new THREE.TextureLoader();

export function loadTexture(url) {
  const t = texLoader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = true;
  t.channel = 0;
  return t;
}

export function loadFBX(url) {
  return new Promise((res, rej) => new FBXLoader().load(url, res, undefined, rej));
}

export function loadOBJ(url) {
  return new Promise((res, rej) => new OBJLoader().load(url, res, undefined, rej));
}

// Scale an object so its largest dimension equals `targetSize`, then place it
// so its base sits at y=0 and it is centered on x/z. Returns {object, size}.
export function normalize(obj, targetSize, axis = 'y') {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  const ref = axis === 'y' ? size.y : axis === 'x' ? size.x : Math.max(size.x, size.y, size.z);
  const scale = targetSize / (ref || 1);

  const wrap = new THREE.Group();
  obj.scale.setScalar(scale);
  // recenter after scaling
  const box2 = new THREE.Box3().setFromObject(obj);
  const c = new THREE.Vector3();
  box2.getCenter(c);
  obj.position.x -= c.x;
  obj.position.z -= c.z;
  obj.position.y -= box2.min.y;
  wrap.add(obj);
  const finalSize = new THREE.Vector3();
  new THREE.Box3().setFromObject(wrap).getSize(finalSize);
  return { object: wrap, inner: obj, size: finalSize };
}

// Extract one mesh from a loaded OBJ scene and bake it into a clean,
// reusable prefab: rotated to the game's axes and re-anchored to the origin.
// `rotY` rotates around Y (the source map runs along X, the game along Z).
// `anchor`: 'base' puts the model's bottom at y=0; 'center' centers it.
// Returns a fresh Mesh (clone it per spawn).
export function bakeProp(srcMesh, texture, { rotY = 0, anchor = 'base', extraColor, fitSize } = {}) {
  const geo = srcMesh.geometry.clone();
  if (rotY) geo.rotateY(rotY);
  geo.computeBoundingBox();
  let b = geo.boundingBox;
  if (fitSize) {
    const sz = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) || 1;
    geo.scale(fitSize / sz, fitSize / sz, fitSize / sz);
    geo.computeBoundingBox();
    b = geo.boundingBox;
  }
  const cx = (b.min.x + b.max.x) / 2;
  const cz = (b.min.z + b.max.z) / 2;
  const ty = anchor === 'keepY' ? 0
    : anchor === 'center' ? -(b.min.y + b.max.y) / 2
    : -b.min.y;
  geo.translate(-cx, ty, -cz);
  geo.computeBoundingBox();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: texture || null,
    color: texture ? 0xffffff : (extraColor || 0xb9c0d0),
    roughness: 0.82, metalness: 0.08
  }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const size = new THREE.Vector3();
  b.getSize(size); // pre-translate size is the same magnitude
  mesh.userData.size = new THREE.Vector3(
    b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  return mesh;
}

export function applyTexture(root, texture, opts = {}) {
  root.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = opts.cast !== false;
      n.receiveShadow = !!opts.receive;
      n.material = new THREE.MeshStandardMaterial({
        map: texture || null,
        color: texture ? 0xffffff : (opts.color || 0xcccccc),
        roughness: opts.roughness ?? 0.85,
        metalness: opts.metalness ?? 0.05,
        skinning: !!n.isSkinnedMesh
      });
    }
  });
}
