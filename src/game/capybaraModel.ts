import * as THREE from 'three';
import {
  type AccessoryId,
  type CapyAppearance,
  type HatId,
  COAT_OPTIONS,
} from '../shared/types';
import {
  createContactShadowTexture,
  createHeartSpriteTexture,
  getFurTextures,
} from './textures';

export interface CapybaraRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  hatMount: THREE.Group;
  faceAccessoryMount: THREE.Group;
  neckAccessoryMount: THREE.Group;
  backAccessoryMount: THREE.Group;
  tangerineStackMount: THREE.Group;
  ears: [THREE.Group, THREE.Group];
  eyelids: [THREE.Mesh, THREE.Mesh];
  legs: {
    fl: THREE.Group;
    fr: THREE.Group;
    bl: THREE.Group;
    br: THREE.Group;
  };
  shadowMesh: THREE.Mesh;
  heartSprite: THREE.Sprite;
  furMaterial: THREE.MeshStandardMaterial;
  darkFurMaterial: THREE.MeshStandardMaterial;
  updateAppearance: (appearance: CapyAppearance, maxAnisotropy: number) => void;
  setTangerineStack: (count: number) => void;
  animate: (
    dt: number,
    elapsed: number,
    speed: number,
    swimming: boolean,
    jumping: boolean,
    emoteActive: boolean,
    turnRate: number,
  ) => void;
  dispose: () => void;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedHeartTex: THREE.CanvasTexture | null = null;

function disposeGroupChildren(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}

function buildHatMesh(hat: HatId): THREE.Group | null {
  if (hat === 'none') return null;
  const g = new THREE.Group();

  if (hat === 'tangerine') {
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xea7a22, roughness: 0.45, metalness: 0.02 });
    const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), orangeMat);
    fruit.scale.set(1.08, 0.86, 1.08);
    fruit.position.y = 0.12;
    fruit.castShadow = true;
    g.add(fruit);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b6e2c, roughness: 0.75 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.06, 8), stemMat);
    stem.position.y = 0.27;
    g.add(stem);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4c8f38, roughness: 0.65 });
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), leafMat);
    leaf.scale.set(1.5, 0.22, 0.72);
    leaf.position.set(0.065, 0.27, 0.01);
    leaf.rotation.z = -0.35;
    g.add(leaf);
    return g;
  }

  if (hat === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b93a, roughness: 0.22, metalness: 0.88 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.145, 0.11, 20), goldMat);
    band.position.y = 0.06;
    band.castShadow = true;
    g.add(band);

    const velvet = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0x991f2f, roughness: 0.85 }),
    );
    velvet.scale.set(1, 0.55, 1);
    velvet.position.y = 0.09;
    g.add(velvet);

    const gemColors = [0xd92b4b, 0x2ca58d, 0x3a7bd5, 0xd92b4b, 0x2ca58d];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 4), goldMat);
      prong.position.set(Math.cos(a) * 0.145, 0.15, Math.sin(a) * 0.145);
      g.add(prong);

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.026, 0),
        new THREE.MeshStandardMaterial({ color: gemColors[i], roughness: 0.15, metalness: 0.35 }),
      );
      gem.position.set(Math.cos(a) * 0.16, 0.07, Math.sin(a) * 0.16);
      g.add(gem);
    }
    return g;
  }

  if (hat === 'straw') {
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xd9be7d, roughness: 0.88 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.028, 24), strawMat);
    brim.position.y = 0.03;
    brim.castShadow = true;
    g.add(brim);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.16, 20), strawMat);
    crown.position.y = 0.12;
    crown.castShadow = true;
    g.add(crown);

    const ribbon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.205, 0.04, 20),
      new THREE.MeshStandardMaterial({ color: 0xb83c36, roughness: 0.72 }),
    );
    ribbon.position.y = 0.065;
    g.add(ribbon);
    return g;
  }

  if (hat === 'beret') {
    const woolMat = new THREE.MeshStandardMaterial({ color: 0xb3343b, roughness: 0.9 });
    const disc = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 12), woolMat);
    disc.scale.set(1.15, 0.42, 1.05);
    disc.position.set(-0.02, 0.09, -0.02);
    disc.rotation.z = 0.22;
    disc.castShadow = true;
    g.add(disc);

    const nub = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.06, 8), woolMat);
    nub.position.set(-0.05, 0.18, -0.02);
    nub.rotation.z = 0.22;
    g.add(nub);
    return g;
  }

  if (hat === 'frog') {
    const frogMat = new THREE.MeshStandardMaterial({ color: 0x4f9d54, roughness: 0.8 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), frogMat);
    cap.position.y = -0.02;
    cap.scale.set(1.06, 0.85, 1.12);
    cap.castShadow = true;
    g.add(cap);

    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.35 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x161918, roughness: 0.1 });
    [-0.1, 0.1].forEach((x) => {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), frogMat);
      bump.position.set(x, 0.15, 0.06);
      g.add(bump);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 10), whiteMat);
      eye.position.set(x, 0.155, 0.105);
      g.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), pupilMat);
      pupil.position.set(x, 0.155, 0.138);
      g.add(pupil);
    });
    return g;
  }

  if (hat === 'cowboy') {
    const suedeMat = new THREE.MeshStandardMaterial({ color: 0x7d4c2a, roughness: 0.86 });
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 10, 24), suedeMat);
    brim.rotation.x = Math.PI / 2;
    brim.scale.set(1.05, 1.32, 0.25);
    brim.position.y = 0.04;
    brim.castShadow = true;
    g.add(brim);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.185, 0.2, 16), suedeMat);
    top.position.y = 0.14;
    top.castShadow = true;
    g.add(top);

    const strap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.186, 0.19, 0.042, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.65 }),
    );
    strap.position.y = 0.07;
    g.add(strap);

    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.048, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xd9b148, roughness: 0.25, metalness: 0.85 }),
    );
    buckle.position.set(0, 0.07, 0.19);
    g.add(buckle);
    return g;
  }

  if (hat === 'flower_crown') {
    const vine = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.028, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x417a3b, roughness: 0.82 }),
    );
    vine.rotation.x = Math.PI / 2;
    vine.position.y = 0.055;
    g.add(vine);

    const petalColors = [0xf285a6, 0xf7d054, 0xff9f68, 0xfff5e4, 0xe8749c, 0xf9d866, 0xff9178];
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xe69f24, roughness: 0.6 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const flower = new THREE.Group();
      flower.position.set(Math.cos(a) * 0.18, 0.08, Math.sin(a) * 0.18);
      const pMat = new THREE.MeshStandardMaterial({ color: petalColors[i], roughness: 0.65 });
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), pMat);
        petal.scale.set(1.2, 0.45, 0.85);
        petal.position.set(Math.cos(pa) * 0.026, 0, Math.sin(pa) * 0.026);
        flower.add(petal);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), centerMat);
      center.position.y = 0.01;
      flower.add(center);
      g.add(flower);
    }
    return g;
  }

  if (hat === 'chef') {
    const linenMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.85 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.16, 0.11, 18), linenMat);
    band.position.y = 0.06;
    band.castShadow = true;
    g.add(band);

    const puffs = [
      [0, 0.21, 0, 0.16],
      [0.09, 0.18, 0.06, 0.11],
      [-0.09, 0.18, 0.06, 0.11],
      [0.08, 0.18, -0.07, 0.11],
      [-0.08, 0.18, -0.07, 0.11],
    ];
    puffs.forEach(([x, y, z, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), linenMat);
      puff.position.set(x, y, z);
      puff.castShadow = true;
      g.add(puff);
    });
    return g;
  }

  if (hat === 'pirate') {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.82 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xdab143, roughness: 0.35, metalness: 0.72 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.14, 16), darkMat);
    base.position.y = 0.08;
    base.castShadow = true;
    g.add(base);

    const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.06), darkMat);
    frontFlap.position.set(0, 0.15, 0.14);
    frontFlap.rotation.x = -0.18;
    frontFlap.castShadow = true;
    g.add(frontFlap);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.07), goldMat);
    trim.position.set(0, 0.245, 0.13);
    trim.rotation.x = -0.18;
    g.add(trim);

    const emblem = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.5 }),
    );
    emblem.position.set(0, 0.15, 0.175);
    g.add(emblem);
    return g;
  }

  return null;
}

function buildAccessoryMesh(
  accessory: AccessoryId,
  mounts: { face: THREE.Group; neck: THREE.Group; back: THREE.Group },
) {
  if (accessory === 'none') return;

  if (accessory === 'sunglasses') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.35, metalness: 0.35 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x16242b,
      roughness: 0.08,
      metalness: 0.6,
      clearcoat: 1.0,
    });
    const g = new THREE.Group();
    [-0.125, 0.125].forEach((x) => {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.085, 0.025), frameMat);
      rim.position.set(x, 0.04, 0.22);
      g.add(rim);

      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.062, 0.028), lensMat);
      lens.position.set(x, 0.04, 0.224);
      g.add(lens);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.024, 0.28), frameMat);
      arm.position.set(x > 0 ? 0.195 : -0.195, 0.048, 0.08);
      g.add(arm);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.024), frameMat);
    bridge.position.set(0, 0.052, 0.22);
    g.add(bridge);
    mounts.face.add(g);
    return;
  }

  if (accessory === 'bowtie') {
    const bowMat = new THREE.MeshStandardMaterial({ color: 0xc23142, roughness: 0.68 });
    const g = new THREE.Group();
    const left = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 4), bowMat);
    left.rotation.z = -Math.PI / 2;
    left.position.set(-0.065, -0.05, 0.25);
    g.add(left);

    const right = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 4), bowMat);
    right.rotation.z = Math.PI / 2;
    right.position.set(0.065, -0.05, 0.25);
    g.add(right);

    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), bowMat);
    knot.position.set(0, -0.05, 0.26);
    g.add(knot);
    mounts.neck.add(g);
    return;
  }

  if (accessory === 'scarf') {
    const knitMat = new THREE.MeshStandardMaterial({ color: 0xd46233, roughness: 0.92 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4e4c1, roughness: 0.88 });
    const g = new THREE.Group();
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.062, 10, 22), knitMat);
    wrap.rotation.x = Math.PI / 2.25;
    wrap.position.set(0, 0.02, 0.02);
    wrap.castShadow = true;
    g.add(wrap);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.04), knitMat);
    tail.position.set(0.16, -0.09, 0.18);
    tail.rotation.z = 0.22;
    tail.rotation.x = -0.25;
    g.add(tail);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.035, 0.044), stripeMat);
    stripe.position.set(0.18, -0.15, 0.2);
    stripe.rotation.z = 0.22;
    stripe.rotation.x = -0.25;
    g.add(stripe);
    mounts.neck.add(g);
    return;
  }

  if (accessory === 'lei') {
    const g = new THREE.Group();
    const colors = [0xf28bb0, 0xfff3d9, 0xf7cc4f, 0xff8d68, 0xe8739e];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.7 });
      const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), mat);
      blossom.position.set(Math.sin(a) * 0.25, Math.cos(a) * 0.08 - 0.01, Math.cos(a) * 0.24);
      g.add(blossom);
    }
    mounts.neck.add(g);
    return;
  }

  if (accessory === 'bandana') {
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x2e6f91, roughness: 0.85 });
    const g = new THREE.Group();
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 8, 20), clothMat);
    collar.rotation.x = Math.PI / 2.3;
    collar.position.set(0, 0.02, 0.02);
    g.add(collar);

    const triangle = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.21, 3), clothMat);
    triangle.rotation.x = Math.PI - 0.25;
    triangle.position.set(0, -0.09, 0.24);
    g.add(triangle);
    mounts.neck.add(g);
    return;
  }

  if (accessory === 'backpack') {
    const canvasMat = new THREE.MeshStandardMaterial({ color: 0x456e4d, roughness: 0.88 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x6b4126, roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b348, roughness: 0.28, metalness: 0.8 });
    const g = new THREE.Group();
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.34), canvasMat);
    pack.position.set(0, 0.11, -0.06);
    pack.castShadow = true;
    g.add(pack);

    const bedroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.42, 12),
      new THREE.MeshStandardMaterial({ color: 0xc99c5b, roughness: 0.9 }),
    );
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.23, -0.18);
    g.add(bedroll);

    [-0.1, 0.1].forEach((x) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.025), leatherMat);
      strap.position.set(x, 0.11, 0.115);
      g.add(strap);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.032), brassMat);
      buckle.position.set(x, 0.09, 0.12);
      g.add(buckle);
    });
    mounts.back.add(g);
    return;
  }

  if (accessory === 'ducky') {
    const duckMat = new THREE.MeshStandardMaterial({ color: 0xf4c834, roughness: 0.34, metalness: 0.04 });
    const billMat = new THREE.MeshStandardMaterial({ color: 0xe66f24, roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.12 });
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), duckMat);
    body.scale.set(0.95, 0.78, 1.2);
    body.position.set(0, 0.08, -0.04);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), duckMat);
    head.position.set(0, 0.19, 0.07);
    head.castShadow = true;
    g.add(head);

    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.08), billMat);
    bill.position.set(0, 0.18, 0.16);
    g.add(bill);

    [-0.048, 0.048].forEach((x) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
      eye.position.set(x, 0.21, 0.14);
      g.add(eye);
    });

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.09, 8), duckMat);
    tail.rotation.x = -0.8;
    tail.position.set(0, 0.12, -0.18);
    g.add(tail);

    mounts.back.add(g);
  }
}

export function createCapybaraRig(appearance: CapyAppearance, maxAnisotropy: number): CapybaraRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const coat = COAT_OPTIONS.find((c) => c.id === appearance.coat) ?? COAT_OPTIONS[0];
  const furSet = getFurTextures(coat.baseHex, coat.darkHex, coat.bellyHex, maxAnisotropy);

  const furMaterial = new THREE.MeshStandardMaterial({
    map: furSet.map,
    bumpMap: furSet.bumpMap,
    bumpScale: 0.025,
    roughness: 0.88,
    metalness: 0.0,
  });

  const darkFurMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(coat.darkHex),
    bumpMap: furSet.bumpMap,
    bumpScale: 0.02,
    roughness: 0.82,
    metalness: 0.0,
  });

  const noseMat = new THREE.MeshStandardMaterial({
    color: 0x261d19,
    roughness: 0.28,
    metalness: 0.06,
  });

  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x120e0c,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
  });

  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x2c221c, roughness: 0.62 });

  // 1. Primary Silhouette: Barrel-shaped realistic capybara torso + rounded hindquarters
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 20), furMaterial);
  torso.scale.set(0.92, 0.86, 1.48);
  torso.position.set(0, 0.58, -0.04);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  const rump = new THREE.Mesh(new THREE.SphereGeometry(0.41, 20, 16), furMaterial);
  rump.scale.set(0.95, 0.88, 1.02);
  rump.position.set(0, 0.56, -0.34);
  rump.castShadow = true;
  rump.receiveShadow = true;
  bodyPivot.add(rump);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), furMaterial);
  chest.scale.set(0.92, 0.9, 1.05);
  chest.position.set(0, 0.56, 0.34);
  chest.castShadow = true;
  bodyPivot.add(chest);

  // Thick seamless neck bridge
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.34, 18), furMaterial);
  neck.rotation.x = Math.PI * 0.33;
  neck.position.set(0, 0.72, 0.52);
  neck.castShadow = true;
  bodyPivot.add(neck);

  const neckAccessoryMount = new THREE.Group();
  neckAccessoryMount.position.set(0, 0.69, 0.54);
  bodyPivot.add(neckAccessoryMount);

  const backAccessoryMount = new THREE.Group();
  backAccessoryMount.position.set(0, 0.96, -0.06);
  bodyPivot.add(backAccessoryMount);

  // 2. Secondary Read: Iconic boxy-elongated capybara head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.84, 0.67);
  bodyPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.25, 22, 16), furMaterial);
  cranium.scale.set(0.94, 0.92, 1.18);
  cranium.position.set(0, 0.02, 0.04);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Signature flat-topped rectangular-rounded muzzle
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.25, 0.34), furMaterial);
  snout.position.set(0, -0.02, 0.24);
  snout.castShadow = true;
  headGroup.add(snout);

  const snoutCap = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), furMaterial);
  snoutCap.scale.set(0.96, 0.78, 1.05);
  snoutCap.position.set(0, -0.025, 0.33);
  snoutCap.castShadow = true;
  headGroup.add(snoutCap);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), darkFurMaterial);
  jaw.scale.set(0.95, 0.55, 1.35);
  jaw.position.set(0, -0.145, 0.19);
  headGroup.add(jaw);

  // Wet nose pad & nostrils
  const nosePad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), noseMat);
  nosePad.scale.set(1.38, 0.74, 0.62);
  nosePad.position.set(0, 0.02, 0.45);
  headGroup.add(nosePad);

  [-0.046, 0.046].forEach((x) => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), eyeMat);
    nostril.scale.set(0.8, 1.15, 0.5);
    nostril.position.set(x, 0.026, 0.495);
    headGroup.add(nostril);
  });

  // High-set small rounded ears
  const ears: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  [-1, 1].forEach((side, idx) => {
    const earGroup = ears[idx];
    earGroup.position.set(side * 0.175, 0.195, -0.06);
    earGroup.rotation.z = -side * 0.32;
    earGroup.rotation.y = side * 0.28;

    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), darkFurMaterial);
    outer.scale.set(0.68, 1.08, 0.48);
    outer.castShadow = true;
    earGroup.add(outer);

    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), noseMat);
    inner.scale.set(0.55, 0.9, 0.35);
    inner.position.set(0, -0.006, 0.022);
    earGroup.add(inner);

    headGroup.add(earGroup);
  });

  // High-set calm almond eyes + eyelids
  const eyelids: THREE.Mesh[] = [];
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), eyeMat);
    eye.scale.set(0.75, 0.92, 1.12);
    eye.position.set(side * 0.185, 0.075, 0.14);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), catchlightMat);
    glint.position.set(side * 0.212, 0.09, 0.168);
    headGroup.add(glint);

    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.049, 12, 10), furMaterial);
    lid.scale.set(0.8, 0.08, 1.18);
    lid.position.set(side * 0.185, 0.115, 0.14);
    headGroup.add(lid);
    eyelids.push(lid);
  });

  // Mount points for Hats, Face Accessories, and Minigame Tangerine Stack
  const hatMount = new THREE.Group();
  hatMount.position.set(0, 0.22, 0.03);
  headGroup.add(hatMount);

  const faceAccessoryMount = new THREE.Group();
  faceAccessoryMount.position.set(0, 0.03, 0.08);
  headGroup.add(faceAccessoryMount);

  const tangerineStackMount = new THREE.Group();
  tangerineStackMount.position.set(0, 0.24, 0.15);
  headGroup.add(tangerineStackMount);

  // 3. Articulated Legs (bottom of paws touches y = 0)
  function makeLeg(x: number, z: number, isBack: boolean): THREE.Group {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.42, z);

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(isBack ? 0.115 : 0.1, 0.082, 0.24, 12),
      furMaterial,
    );
    upper.position.y = -0.11;
    upper.castShadow = true;
    legPivot.add(upper);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.18, 12), darkFurMaterial);
    lower.position.y = -0.28;
    lower.castShadow = true;
    legPivot.add(lower);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 8), clawMat);
    paw.scale.set(0.95, 0.52, 1.38);
    paw.position.set(0, -0.38, 0.032);
    paw.castShadow = true;
    legPivot.add(paw);

    bodyPivot.add(legPivot);
    return legPivot;
  }

  const legs = {
    fl: makeLeg(-0.24, 0.34, false),
    fr: makeLeg(0.24, 0.34, false),
    bl: makeLeg(-0.26, -0.34, true),
    br: makeLeg(0.26, -0.34, true),
  };

  // Contact shadow grounding plane
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.95),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  // Floating Heart Emote Sprite
  if (!sharedHeartTex) sharedHeartTex = createHeartSpriteTexture();
  const heartMat = new THREE.SpriteMaterial({
    map: sharedHeartTex,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const heartSprite = new THREE.Sprite(heartMat);
  heartSprite.position.set(0, 1.72, 0.3);
  heartSprite.scale.set(0.52, 0.52, 1);
  root.add(heartSprite);

  let currentStackCount = 0;
  let stackSwayX = 0;
  let stackSwayZ = 0;
  let walkPhase = 0;
  let blinkTimer = 1.8 + Math.random() * 2.5;

  const updateAppearance = (next: CapyAppearance, aniso: number) => {
    const nextCoat = COAT_OPTIONS.find((c) => c.id === next.coat) ?? COAT_OPTIONS[0];
    const nextFur = getFurTextures(nextCoat.baseHex, nextCoat.darkHex, nextCoat.bellyHex, aniso);
    furMaterial.map = nextFur.map;
    furMaterial.bumpMap = nextFur.bumpMap;
    furMaterial.needsUpdate = true;
    darkFurMaterial.color.set(nextCoat.darkHex);
    darkFurMaterial.bumpMap = nextFur.bumpMap;
    darkFurMaterial.needsUpdate = true;

    disposeGroupChildren(hatMount);
    const hatMesh = buildHatMesh(next.hat);
    if (hatMesh) hatMount.add(hatMesh);

    disposeGroupChildren(faceAccessoryMount);
    disposeGroupChildren(neckAccessoryMount);
    disposeGroupChildren(backAccessoryMount);
    buildAccessoryMesh(next.accessory, {
      face: faceAccessoryMount,
      neck: neckAccessoryMount,
      back: backAccessoryMount,
    });
  };

  const setTangerineStack = (count: number) => {
    const clamped = Math.max(0, Math.min(12, Math.floor(count)));
    if (clamped === currentStackCount) return;
    currentStackCount = clamped;
    disposeGroupChildren(tangerineStackMount);

    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf08324, roughness: 0.42 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x458b36, roughness: 0.65 });
    for (let i = 0; i < clamped; i++) {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), orangeMat);
      t.scale.set(1.12, 0.82, 1.12);
      t.position.y = i * 0.19 + 0.08;
      t.castShadow = true;
      tangerineStackMount.add(t);
      if (i === clamped - 1) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), leafMat);
        leaf.scale.set(1.5, 0.25, 0.7);
        leaf.position.set(0.055, i * 0.19 + 0.19, 0);
        tangerineStackMount.add(leaf);
      }
    }
  };

  updateAppearance(appearance, maxAnisotropy);

  const animate = (
    dt: number,
    elapsed: number,
    speed: number,
    swimming: boolean,
    jumping: boolean,
    emoteActive: boolean,
    turnRate: number,
  ) => {
    const moveRatio = Math.min(1, speed / 5.5);
    if (moveRatio > 0.04) {
      walkPhase += dt * (swimming ? 7.5 : 10.5) * (0.45 + moveRatio * 0.65);
    }

    const stride = moveRatio * (swimming ? 0.55 : 0.48);
    const s = Math.sin(walkPhase) * stride;
    legs.fl.rotation.x = s;
    legs.br.rotation.x = s;
    legs.fr.rotation.x = -s;
    legs.bl.rotation.x = -s;

    // Subtle body bob, breathing & swimming buoyancy
    const breath = Math.sin(elapsed * 2.4) * 0.014;
    if (swimming) {
      bodyPivot.position.y = -0.18 + Math.sin(elapsed * 3.8) * 0.035;
      bodyPivot.rotation.z = Math.sin(elapsed * 2.5) * 0.03;
      bodyPivot.rotation.x = -0.06;
      shadowMesh.visible = false;
    } else {
      bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * moveRatio * 0.045 + breath;
      bodyPivot.rotation.z = Math.sin(walkPhase) * moveRatio * 0.035;
      bodyPivot.rotation.x = jumping ? -0.14 : moveRatio * 0.04;
      shadowMesh.visible = true;
      shadowMesh.scale.setScalar(jumping ? 0.78 : 1.0);
    }

    // Head calm nod & ear wiggles
    headGroup.rotation.x = Math.sin(elapsed * 1.9) * 0.035 + (swimming ? 0.16 : 0);
    headGroup.rotation.y = THREE.MathUtils.clamp(turnRate * 0.18, -0.3, 0.3);
    const earWiggle = Math.sin(elapsed * 3.2) * 0.06 + (emoteActive ? Math.sin(elapsed * 16) * 0.15 : 0);
    ears[0].rotation.z = 0.32 + earWiggle;
    ears[1].rotation.z = -0.32 - earWiggle;

    // Realistic gentle eye blink
    blinkTimer -= dt;
    let blinkScale = 0.08;
    if (blinkTimer < 0.14) {
      blinkScale = blinkTimer > 0.07 ? THREE.MathUtils.lerp(0.08, 0.95, (0.14 - blinkTimer) / 0.07) : THREE.MathUtils.lerp(0.95, 0.08, (0.07 - Math.max(0, blinkTimer)) / 0.07);
    }
    if (blinkTimer <= 0) {
      blinkTimer = 2.6 + Math.random() * 3.2;
    }
    eyelids[0].scale.y = blinkScale;
    eyelids[1].scale.y = blinkScale;

    // Physical sway for tangerine stack minigame
    if (currentStackCount > 0) {
      const targetX = THREE.MathUtils.clamp(-turnRate * 0.16, -0.35, 0.35);
      const targetZ = THREE.MathUtils.clamp(-moveRatio * 0.14, -0.25, 0.25);
      stackSwayX = THREE.MathUtils.damp(stackSwayX, targetX, 5.5, dt);
      stackSwayZ = THREE.MathUtils.damp(stackSwayZ, targetZ, 5.5, dt);
      tangerineStackMount.rotation.z = stackSwayX + Math.sin(elapsed * 5.2) * 0.04 * (currentStackCount * 0.2);
      tangerineStackMount.rotation.x = stackSwayZ;
    }

    // Floating heart emote feedback
    const mat = heartSprite.material as THREE.SpriteMaterial;
    if (emoteActive) {
      mat.opacity = THREE.MathUtils.damp(mat.opacity, 0.95, 8, dt);
      heartSprite.position.y = 1.74 + Math.sin(elapsed * 6) * 0.09;
      const pulse = 0.54 + Math.sin(elapsed * 8) * 0.05;
      heartSprite.scale.set(pulse, pulse, 1);
    } else {
      mat.opacity = THREE.MathUtils.damp(mat.opacity, 0, 7, dt);
    }
  };

  const dispose = () => {
    disposeGroupChildren(hatMount);
    disposeGroupChildren(faceAccessoryMount);
    disposeGroupChildren(neckAccessoryMount);
    disposeGroupChildren(backAccessoryMount);
    disposeGroupChildren(tangerineStackMount);
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    heartMat.dispose();
  };

  return {
    root,
    bodyPivot,
    headGroup,
    hatMount,
    faceAccessoryMount,
    neckAccessoryMount,
    backAccessoryMount,
    tangerineStackMount,
    ears,
    eyelids: [eyelids[0], eyelids[1]],
    legs,
    shadowMesh,
    heartSprite,
    furMaterial,
    darkFurMaterial,
    updateAppearance,
    setTangerineStack,
    animate,
    dispose,
  };
}
