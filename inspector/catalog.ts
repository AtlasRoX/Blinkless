import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadAngels } from '../src/angels';
import { createPowerCabinet } from '../src/power-cabinet';
import { createFlashlight } from '../src/flashlight';
import { weather } from '../src/cinematic';
import { makeWorld } from '../src/world';

/**
 * Every 3D element the game uses, loaded through the same code paths the game
 * uses, so what you inspect here is exactly what ships.
 */

export type Control = { label: string; options: string[]; initial?: number; apply(index: number): void };

export type Loaded = {
  object: THREE.Object3D;
  controls?: Control[];
  /** Camera viewpoints. `Exterior` frames the whole object; others place the camera inside. */
  views?: { name: string; position: [number, number, number]; target: [number, number, number] }[];
  /** Called every frame while the element is on the stage. */
  tick?(dt: number, time: number): void;
};

export type Element = {
  id: string;
  name: string;
  group: 'Characters' | 'Props' | 'Materials' | 'Level' | 'Art';
  /** 2D art: shown in the image viewer instead of the 3D stage. Public path. */
  image?: string;
  /** Where the element comes from, relative to the repository root. */
  source: string[];
  notes: string;
  load(scene: THREE.Scene): Promise<Loaded>;
};

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const textures = new THREE.TextureLoader();

async function pbr(name: string, color: number, roughness: number) {
  const [map, normalMap, roughnessMap] = await Promise.all(
    ['basecolor', 'normal', 'roughness'].map((type) => textures.loadAsync(`/assets/${name}-${type}.webp`)),
  );
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ color, map, normalMap, roughnessMap, roughness, normalScale: new THREE.Vector2(0.85, 0.85) });
  return { material, maps: { map, normalMap, roughnessMap } };
}

/** A material on three swatches: a sphere, a bevelled block and a floor tile. */
function materialElement(id: string, name: string, file: string, materialName: string, color: number, roughness: number, weathering: Parameters<typeof weather>[1], notes: string): Element {
  return {
    id,
    name,
    group: 'Materials',
    source: [`public/assets/${file}-basecolor.webp`, `public/assets/${file}-normal.webp`, `public/assets/${file}-roughness.webp`, 'src/world.ts', 'src/cinematic.ts'],
    notes,
    async load() {
      const { material, maps } = await pbr(file, color, roughness);
      material.name = materialName;
      weather(material, weathering);
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 96, 64), material);
      sphere.position.set(-0.62, 0.42, 0);
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62, 8, 8, 8), material);
      block.position.set(0.3, 0.31, 0.05);
      block.rotation.y = 0.5;
      const tile = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), material);
      tile.rotation.x = -Math.PI / 2;
      tile.position.y = 0.002;
      for (const m of [sphere, block, tile]) {
        m.castShadow = m !== tile;
        m.receiveShadow = true;
        group.add(m);
      }
      const channels: (THREE.Material | null)[] = [
        null,
        new THREE.MeshBasicMaterial({ map: maps.map }),
        new THREE.MeshBasicMaterial({ map: maps.normalMap }),
        new THREE.MeshBasicMaterial({ map: maps.roughnessMap }),
      ];
      return {
        object: group,
        controls: [
          {
            label: 'Channel',
            options: ['Lit', 'Base colour', 'Normal', 'Roughness'],
            apply: (i) => group.children.forEach((m) => ((m as THREE.Mesh).material = channels[i] ?? material)),
          },
          {
            label: 'Tiling',
            options: ['1×', '2×', '4×'],
            apply: (i) => Object.values(maps).forEach((t) => t.repeat.setScalar([1, 2, 4][i])),
          },
        ],
      };
    },
  };
}

export const catalog: Element[] = [
  {
    id: 'angel',
    name: 'Carved angel (the Wakeful)',
    group: 'Characters',
    source: ['public/assets/angel-game.glb', 'assets/source/angel-poses.glb', 'scripts/pose-angel.py', 'src/angels.ts'],
    notes: 'Shared mesh with four authored poses. The game swaps poses only while the statue is unobserved. Weathering adds damp at the base and moss in the folds.',
    async load(scene) {
      const angels = await loadAngels(scene);
      const angel = angels[0];
      angels.slice(1).forEach((a) => a.group.removeFromParent());
      angel.group.removeFromParent();
      angel.group.position.set(0, 0, 0);
      angel.group.rotation.y = 0;
      return {
        object: angel.group,
        controls: [{ label: 'Pose', options: ['Mourning', 'Watching', 'Reaching', 'Lunging'], apply: (i) => angel.setPose(i) }],
      };
    },
  },
  ...(['mourning', 'reaching', 'crawling'] as const).map((pose): Element => ({
    id: `cherub-${pose}`,
    name: `Stone cherub, ${pose}`,
    group: 'Characters',
    source: [`public/assets/cherub-${pose}.glb`, 'assets/source/cherub.kiln.js', 'src/cherubs.ts'],
    notes: 'Authored in Kiln. In game they move only when unseen: each look-away turns them toward you, sometimes changes their pose, and lets crawlers creep closer.',
    async load() {
      const scene = (await gltf.loadAsync(`/assets/cherub-${pose}.glb`)).scene;
      const material = new THREE.MeshStandardMaterial({ name: 'cherub.stone', color: 0xa29d8f, roughness: 0.88 });
      weather(material, { grime: 0.34, dampHeight: 0.5, moss: 0.65 });
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.material = material;
        m.castShadow = m.receiveShadow = true;
      });
      return { object: scene };
    },
  })),
  {
    id: 'pew',
    name: 'Carved oak pew',
    group: 'Props',
    source: ['public/assets/pew-game.glb', 'assets/source/pew.glb', 'scripts/optimize-models.mjs', 'src/world.ts'],
    notes: 'One optimised mesh, drawn as GPU instances throughout the nave.',
    async load() {
      const pew = (await gltf.loadAsync('/assets/pew-game.glb')).scene;
      pew.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = m.receiveShadow = true;
        for (const pm of Array.isArray(m.material) ? m.material : [m.material]) if (!pm.name.startsWith('pew.')) pm.name = `pew.${pm.name || 'oak'}`;
      });
      return { object: pew };
    },
  },
  {
    id: 'cabinet',
    name: 'Sacristy power cabinet',
    group: 'Props',
    source: ['src/power-cabinet.ts'],
    notes: 'Built in code. The objective prop: restoring power lights its indicators and the service lights.',
    async load() {
      const cabinet = createPowerCabinet();
      cabinet.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.castShadow = m.receiveShadow = true;
      });
      return {
        object: cabinet.group,
        controls: [{ label: 'Supply', options: ['Tripped', 'Powered'], apply: (i) => cabinet.setPowered(i === 1) }],
      };
    },
  },
  {
    id: 'flashlight',
    name: 'Player flashlight',
    group: 'Props',
    source: ['src/flashlight.ts'],
    notes: 'Built in code and parented to the camera in game. Shown here raised, off the camera rig.',
    async load() {
      const rig = new THREE.Group();
      const torch = createFlashlight(rig as unknown as THREE.Camera);
      torch.reset(true);
      torch.update(0, true, 0, false, 0);
      torch.group.position.set(0, 0, 0);
      torch.group.rotation.set(0, Math.PI * 0.75, 0);
      torch.group.scale.setScalar(4);
      torch.spill.position.set(0.5, 0.2, 0.5);
      torch.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.castShadow = true;
      });
      const holder = new THREE.Group();
      holder.add(rig);
      rig.position.y = 0.35;
      return { object: holder };
    },
  },
  materialElement('limestone', 'Limestone wall', 'limestone', 'world.stone', 0x99978b, 0.93, { grime: 0.45, dampHeight: 1.15, moss: 0.55 }, 'Walls, columns and arches. Rising damp and moss creep up from the floor.'),
  materialElement('flagstone', 'Flagstone floor', 'floor', 'world.floor', 0x737c7b, 0.7, { grime: 0.38, puddles: 1 }, 'Floor. Weathering pools water in low patches so candlelight has something to catch.'),
  materialElement('oak', 'Dark oak', 'wood', 'world.wood', 0x666057, 0.88, { grime: 0.3 }, 'Pews, doors and furniture.'),
  {
    id: 'chapel',
    name: 'Chapel (full level)',
    group: 'Level',
    source: ['src/world.ts'],
    notes: 'The whole level, built by the game code. Pick a viewpoint to go inside, then fly with WASD (Q/E down/up, Shift faster). Use Level lighting to see it as the game lights it. Click any surface to tune its material.',
    async load() {
      const scene = new THREE.Scene();
      const world = await makeWorld(scene, () => {});
      let powered = true;
      const group = new THREE.Group();
      group.add(...scene.children);
      return {
        object: group,
        tick: (_dt, time) => world.update(time, powered, 0),
        views: [
          { name: 'Nave', position: [0, 1.6, 12], target: [0, 1.6, -13] },
          { name: 'Altar', position: [0, 1.7, -8], target: [0, 1.4, -15] },
          { name: 'Gate', position: [0, 1.6, 9], target: [0, 1.5, 15.2] },
          { name: 'Sacristy', position: [9, 1.6, -5], target: [12.8, 1.4, -7] },
          { name: 'Library', position: [-9.5, 1.6, 5], target: [-12.7, 1, 7] },
          { name: 'Vault', position: [0, 1, 0], target: [0, 9, -0.01] },
        ],
        controls: [{ label: 'Power', options: ['Restored', 'Out'], apply: (i) => (powered = i === 0) }],
      };
    },
  },
];

/** 2D art element for a public image path, e.g. `/assets/banner.png`. */
export function artElement(path: string): Element {
  const file = path.split('/').pop()!;
  return {
    id: `art-${file.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
    name: file,
    group: 'Art',
    image: path,
    source: [`public${path}`],
    notes: 'Tune brightness, contrast, saturation, hue and opacity. The game applies saved values to every <img> showing this file.',
    load: async () => ({ object: new THREE.Group() }),
  };
}
