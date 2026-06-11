import fs from 'fs';
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

global.self = global;
const fakeEl = () => ({ style: {}, setAttribute() {}, getContext: () => ({}), appendChild() {} });
global.document = { createElement: fakeEl, createElementNS: fakeEl, body: { appendChild() {} } };
global.window = global;

const text = fs.readFileSync(process.argv[2], 'utf8');
const obj = new OBJLoader().parse(text);

const rows = [];
obj.traverse((n) => {
  if (n.isMesh) {
    const box = new THREE.Box3().setFromObject(n);
    const s = new THREE.Vector3(); box.getSize(s);
    rows.push({
      name: n.name,
      hasUV: !!n.geometry.attributes.uv,
      tris: (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3,
      size: [s.x.toFixed(1), s.y.toFixed(1), s.z.toFixed(1)],
      center: [box.getCenter(new THREE.Vector3()).x.toFixed(1),
               box.getCenter(new THREE.Vector3()).y.toFixed(1),
               box.getCenter(new THREE.Vector3()).z.toFixed(1)]
    });
  }
});
console.log('total meshes:', rows.length);
rows.forEach((r) => console.log(
  `${r.name.padEnd(36)} uv=${r.hasUV?'Y':'N'} tris=${String(r.tris).padStart(6)} size=${r.size.join(',')} c=${r.center.join(',')}`));
