import * as THREE from 'three';
import {
  createSteamSpriteTexture,
  createStoneTexture,
  createWatermelonTexture,
  createWetlandGroundTextures,
  createWoodPlankTexture,
} from './textures';

export const WATER_LEVEL = 0.0;
export const WORLD_PLAY_RADIUS = 25.5;

// Key Landmark Coordinates (shared between geometry & mission logic)
export const LANDMARKS = {
  pressurePad: new THREE.Vector3(-9.4, 0.5, -1.2),
  bridgePivot: new THREE.Vector3(-6.7, 1.28, -3.5),
  bridgeEnd: new THREE.Vector3(-2.3, 1.28, -3.5),
  islandCenter: new THREE.Vector3(1.5, 1.28, -3.5),
  islandRadius: 4.5,
  islandLever: new THREE.Vector3(3.3, 1.28, -3.5),
  watermelonStart: new THREE.Vector3(-12.5, 0.85, -14.2),
  sanctuaryBasket: new THREE.Vector3(12.5, 0.52, 13.5),
  hotSpringCenter: new THREE.Vector3(16.2, 0.25, 5.2),
  hotSpringRadius: 4.5,
  pedestals: [
    new THREE.Vector3(13.0, 0.55, -1.4),
    new THREE.Vector3(18.2, 0.55, -0.4),
  ],
  valves: [
    new THREE.Vector3(11.3, 0.56, 5.2),
    new THREE.Vector3(21.1, 0.56, 5.2),
  ],
  picnicFruits: [
    { id: 'fruit_1', kind: 'tangerine', pos: new THREE.Vector3(-14.5, 0.65, 3.0) },
    { id: 'fruit_2', kind: 'mango', pos: new THREE.Vector3(-11.0, 0.65, -11.5) },
    { id: 'fruit_3', kind: 'dragonfruit', pos: new THREE.Vector3(1.4, 1.55, -5.0) },
    { id: 'fruit_4', kind: 'tangerine', pos: new THREE.Vector3(0.4, 0.25, 10.5) },
    { id: 'fruit_5', kind: 'mango', pos: new THREE.Vector3(15.0, 0.65, -9.5) },
    { id: 'fruit_6', kind: 'dragonfruit', pos: new THREE.Vector3(17.5, 0.65, 12.0) },
  ],
};

export function riverCenterX(z: number): number {
  return Math.sin(z * 0.1) * 3.8 + 0.4;
}

export function isInHotSpring(x: number, z: number): boolean {
  const dx = x - LANDMARKS.hotSpringCenter.x;
  const dz = z - LANDMARKS.hotSpringCenter.z;
  return dx * dx + dz * dz < (LANDMARKS.hotSpringRadius - 0.35) ** 2;
}

export function isOnBridgeArea(x: number, z: number, bridgeProgress: number): boolean {
  if (bridgeProgress < 0.72) return false;
  return x >= -7.3 && x <= -2.0 && Math.abs(z - -3.5) <= 1.65;
}

export function isOnIslandPlateau(x: number, z: number): boolean {
  const dx = x - LANDMARKS.islandCenter.x;
  const dz = z - LANDMARKS.islandCenter.z;
  return dx * dx + dz * dz <= LANDMARKS.islandRadius ** 2;
}

export function isOnWestBridgeRamp(x: number, z: number): boolean {
  return x >= -10.8 && x <= -6.6 && Math.abs(z - -3.5) <= 1.75;
}

export function groundHeightAt(x: number, z: number, bridgeProgress = 0): number {
  // Check wooden drawbridge deck first when lowered
  if (isOnBridgeArea(x, z, bridgeProgress)) {
    return 1.3;
  }

  // West approach wooden ramp leading up to bridge
  if (isOnWestBridgeRamp(x, z)) {
    const t = THREE.MathUtils.clamp((x - -10.8) / (-6.8 - -10.8), 0, 1);
    return THREE.MathUtils.lerp(0.46, 1.3, t);
  }

  // Central Citrus Island elevated plateau
  const idX = x - LANDMARKS.islandCenter.x;
  const idZ = z - LANDMARKS.islandCenter.z;
  const islandDist = Math.hypot(idX, idZ);
  if (islandDist < LANDMARKS.islandRadius + 1.2) {
    const plateau = THREE.MathUtils.smoothstep(
      LANDMARKS.islandRadius + 1.15 - islandDist,
      0,
      1.35,
    );
    if (plateau > 0.01) {
      return THREE.MathUtils.lerp(-0.9, 1.28, plateau);
    }
  }

  // Natural Thermal Hot Spring basin
  const hsDist = Math.hypot(x - LANDMARKS.hotSpringCenter.x, z - LANDMARKS.hotSpringCenter.z);
  if (hsDist < LANDMARKS.hotSpringRadius + 1.6) {
    const rim = Math.exp(-Math.pow((hsDist - LANDMARKS.hotSpringRadius) / 0.85, 2)) * 0.34;
    if (hsDist < LANDMARKS.hotSpringRadius - 0.25) {
      const basin = THREE.MathUtils.smoothstep(LANDMARKS.hotSpringRadius - hsDist, 0, 1.3);
      return THREE.MathUtils.lerp(0.55, -0.35, basin);
    }
    return 0.52 + rim;
  }

  // Meandering river valley
  const rc = riverCenterX(z);
  const distFromRiver = Math.abs(x - rc);
  const riverHalfWidth = 4.9 + Math.sin(z * 0.21) * 0.7;

  // Shallow crossing ford around z = 10 for Mission 2 watermelon transport
  const fordFactor = Math.exp(-Math.pow((z - 10.2) / 3.4, 2));
  const riverDepth = THREE.MathUtils.lerp(-1.12, -0.3, fordFactor);

  const bankBlend = THREE.MathUtils.smoothstep(distFromRiver, riverHalfWidth - 1.6, riverHalfWidth + 2.4);
  const baseLand = 0.48 + Math.sin(x * 0.09) * Math.cos(z * 0.08) * 0.16;

  // Distant perimeter hills beyond playable boundary so horizon feels lush & natural
  const radial = Math.hypot(x, z);
  const outerHill =
    radial > WORLD_PLAY_RADIUS + 2
      ? Math.pow((radial - (WORLD_PLAY_RADIUS + 2)) * 0.16, 1.65) *
        (1.2 + Math.sin(x * 0.14) * 0.35 + Math.cos(z * 0.12) * 0.35)
      : 0;

  return THREE.MathUtils.lerp(riverDepth, baseLand, bankBlend) + outerHill;
}

export interface WorldHandles {
  group: THREE.Group;
  waterUniforms: { uTime: { value: number } };
  bridgePivot: THREE.Group;
  pressurePadCap: THREE.Mesh;
  pressurePadRing: THREE.Mesh;
  leverArm: THREE.Group;
  leverBeacon: THREE.Mesh;
  watermelonMesh: THREE.Group;
  basketBeacon: THREE.Mesh;
  rockMeshes: Map<string, THREE.Group>;
  pedestalRings: THREE.Mesh[];
  valveWheels: [THREE.Group, THREE.Group];
  springWaterMesh: THREE.Mesh;
  steamSprites: Array<{ sprite: THREE.Sprite; basePos: THREE.Vector3; phase: number; speed: number }>;
  fruitMeshes: Map<string, THREE.Group>;
  lilyPads: Array<{ mesh: THREE.Group; baseY: number; phase: number }>;
  minigameGroup: THREE.Group;
  update: (dt: number, elapsed: number, springsFilled: boolean) => void;
  dispose: () => void;
}

export function buildWetlandWorld(
  scene: THREE.Scene,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): WorldHandles {
  const group = new THREE.Group();
  scene.add(group);

  const groundTex = createWetlandGroundTextures(maxAnisotropy);
  const woodTex = createWoodPlankTexture(maxAnisotropy);
  const stoneTex = createStoneTexture(maxAnisotropy);
  const melonTex = createWatermelonTexture(maxAnisotropy);
  const steamTex = createSteamSpriteTexture();

  // 1. Sculpted Terrain Mesh (130x130 extending to horizon fog)
  const terrainGeo = new THREE.PlaneGeometry(132, 132, 112, 112);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cSand = new THREE.Color(0x9a8c66);
  const cMud = new THREE.Color(0x524c38);
  const cGrass = new THREE.Color(0x577b3d);
  const cHigh = new THREE.Color(0x416434);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = groundHeightAt(x, z, 0);
    posAttr.setY(i, h);

    if (h < -0.15) {
      cTmp.copy(cMud).lerp(cSand, THREE.MathUtils.clamp((h + 1.1) / 0.95, 0, 1));
    } else if (h < 0.32) {
      cTmp.copy(cSand).lerp(cGrass, THREE.MathUtils.clamp((h + 0.15) / 0.47, 0, 1));
    } else if (h < 1.1) {
      cTmp.copy(cGrass).lerp(cHigh, THREE.MathUtils.clamp((h - 0.32) / 0.85, 0, 1));
    } else {
      cTmp.copy(cHigh);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundTex.map,
    bumpMap: groundTex.bumpMap,
    bumpScale: 0.05,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Animated PBR River Water (extended MeshStandardMaterial via onBeforeCompile)
  const waterUniforms = { uTime: { value: 0 } };
  const waterGeo = new THREE.PlaneGeometry(46, 128, 48, 96);
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x26746f,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: isSoftwareGl ? 0.78 : 0.82,
    envMapIntensity: 1.25,
  });

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float waveA = sin(transformed.x * 0.75 + uTime * 1.8) * 0.032;
        float waveB = cos(transformed.z * 0.55 - uTime * 1.45) * 0.028;
        transformed.y += waveA + waveB;
        `,
      );
  };

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0.4, WATER_LEVEL, 0);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // 3. Hot Spring Mineral Water & Steaming Mist
  const springWaterMat = new THREE.MeshPhysicalMaterial({
    color: 0x3ea8a0,
    emissive: 0x164a46,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    metalness: 0.05,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.84,
  });
  const springWaterMesh = new THREE.Mesh(
    new THREE.CircleGeometry(LANDMARKS.hotSpringRadius - 0.12, 32),
    springWaterMat,
  );
  springWaterMesh.rotation.x = -Math.PI / 2;
  springWaterMesh.position.set(LANDMARKS.hotSpringCenter.x, 0.28, LANDMARKS.hotSpringCenter.z);
  group.add(springWaterMesh);

  // Ring of natural volcanic stones around the hot spring
  const boulderMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0x5c605c,
    roughness: 0.78,
    metalness: 0.05,
  });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    // Leave wide front/west walk-in entry gaps for capybaras
    if (Math.abs(a - Math.PI) < 0.35 || Math.abs(a - Math.PI * 0.5) < 0.32) continue;
    const r = LANDMARKS.hotSpringRadius + 0.15 + (i % 3) * 0.18;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (i % 4) * 0.14, 1), boulderMat);
    rock.scale.set(1.25, 0.68, 1.1);
    const rx = LANDMARKS.hotSpringCenter.x + Math.cos(a) * r;
    const rz = LANDMARKS.hotSpringCenter.z + Math.sin(a) * r;
    rock.position.set(rx, groundHeightAt(rx, rz, 0) + 0.22, rz);
    rock.rotation.y = a * 1.7;
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // Rising thermal steam sprites
  const steamSprites: WorldHandles['steamSprites'] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const dist = 0.6 + (i % 4) * 0.85;
    const sMat = new THREE.SpriteMaterial({
      map: steamTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.25,
    });
    const sp = new THREE.Sprite(sMat);
    const basePos = new THREE.Vector3(
      LANDMARKS.hotSpringCenter.x + Math.cos(a) * dist,
      0.55,
      LANDMARKS.hotSpringCenter.z + Math.sin(a) * dist,
    );
    sp.position.copy(basePos);
    sp.scale.set(1.7, 1.7, 1);
    group.add(sp);
    steamSprites.push({ sprite: sp, basePos, phase: i * 0.72, speed: 0.35 + (i % 3) * 0.1 });
  }

  // 4. Central Island Stone Retaining Wall & Wooden West Ramp
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.82,
    metalness: 0.02,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: 0x5c3e26,
    roughness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9ad46,
    roughness: 0.28,
    metalness: 0.82,
  });

  // West approach wooden ramp from x=-10.8 to x=-6.7
  const rampGroup = new THREE.Group();
  const rampLen = 4.25;
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.22, 3.1), woodMat);
  rampDeck.position.set(-8.75, 0.84, -3.5);
  rampDeck.rotation.z = 0.195;
  rampDeck.castShadow = true;
  rampDeck.receiveShadow = true;
  rampGroup.add(rampDeck);

  // Two stout bridge timber gate posts
  [-1.55, 1.55].forEach((zOff) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 2.6, 10), darkWoodMat);
    post.position.set(-6.75, 1.8, -3.5 + zOff);
    post.castShadow = true;
    rampGroup.add(post);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), brassMat);
    cap.position.set(-6.75, 3.12, -3.5 + zOff);
    rampGroup.add(cap);
  });
  group.add(rampGroup);

  // Drawbridge Pivot (rotates on Z from upright ~1.18 rad down to 0 rad flat!)
  const bridgePivot = new THREE.Group();
  bridgePivot.position.copy(LANDMARKS.bridgePivot);
  const bridgeLength = 4.65;
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(bridgeLength, 0.22, 2.95), woodMat);
  bridgeDeck.position.set(bridgeLength / 2, -0.05, 0);
  bridgeDeck.castShadow = true;
  bridgeDeck.receiveShadow = true;
  bridgePivot.add(bridgeDeck);

  [-1.38, 1.38].forEach((zOff) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(bridgeLength, 0.12, 0.12), darkWoodMat);
    rail.position.set(bridgeLength / 2, 0.52, zOff);
    bridgePivot.add(rail);
    for (let p = 1; p <= 3; p++) {
      const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.11), darkWoodMat);
      stanchion.position.set((bridgeLength / 4) * p, 0.24, zOff);
      bridgePivot.add(stanchion);
    }
  });
  bridgePivot.rotation.z = 1.15;
  group.add(bridgePivot);

  // 5. Mission 1: Stone Pressure Plate & Island Bamboo Lock Lever
  const padBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.32, 1.44, 0.22, 20),
    boulderMat,
  );
  padBase.position.set(LANDMARKS.pressurePad.x, groundHeightAt(LANDMARKS.pressurePad.x, LANDMARKS.pressurePad.z) + 0.08, LANDMARKS.pressurePad.z);
  padBase.receiveShadow = true;
  group.add(padBase);

  const pressurePadCap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.1, 0.16, 20),
    new THREE.MeshStandardMaterial({ color: 0xc29a5b, roughness: 0.65 }),
  );
  pressurePadCap.position.set(padBase.position.x, padBase.position.y + 0.14, padBase.position.z);
  pressurePadCap.castShadow = true;
  pressurePadCap.receiveShadow = true;
  group.add(pressurePadCap);

  const pressurePadRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.18, 0.055, 8, 28),
    new THREE.MeshStandardMaterial({
      color: 0xea7b2a,
      emissive: 0xea7b2a,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    }),
  );
  pressurePadRing.rotation.x = Math.PI / 2;
  pressurePadRing.position.set(padBase.position.x, padBase.position.y + 0.12, padBase.position.z);
  group.add(pressurePadRing);

  // Island Bamboo Lever
  const leverBase = new THREE.Group();
  leverBase.position.set(LANDMARKS.islandLever.x, LANDMARKS.islandLever.y, LANDMARKS.islandLever.z);
  const leverPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.45, 14), boulderMat);
  leverPedestal.position.y = 0.22;
  leverPedestal.castShadow = true;
  leverBase.add(leverPedestal);

  const leverArm = new THREE.Group();
  leverArm.position.y = 0.42;
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x6f9940, roughness: 0.58 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.15, 10), bambooMat);
  stick.position.y = 0.55;
  stick.castShadow = true;
  leverArm.add(stick);

  const leverBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 12),
    new THREE.MeshStandardMaterial({
      color: 0xea7b2a,
      emissive: 0xea7b2a,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    }),
  );
  leverBeacon.position.y = 1.15;
  leverArm.add(leverBeacon);
  leverArm.rotation.z = 0.48;
  leverBase.add(leverArm);
  group.add(leverBase);

  // 6. Mission 2: Giant Watermelon & Sanctuary Woven Basket
  const watermelonMesh = new THREE.Group();
  const melonSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.84, 24, 18),
    new THREE.MeshStandardMaterial({ map: melonTex, roughness: 0.46, metalness: 0.02 }),
  );
  melonSphere.scale.set(1.18, 0.92, 0.96);
  melonSphere.castShadow = true;
  melonSphere.receiveShadow = true;
  watermelonMesh.add(melonSphere);

  const vineStem = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.032, 8, 12, Math.PI * 1.2),
    bambooMat,
  );
  vineStem.position.set(0, 0.82, 0);
  watermelonMesh.add(vineStem);
  watermelonMesh.position.copy(LANDMARKS.watermelonStart);
  group.add(watermelonMesh);

  // Woven Sanctuary Basket at south-east clearing
  const basketGroup = new THREE.Group();
  const by = groundHeightAt(LANDMARKS.sanctuaryBasket.x, LANDMARKS.sanctuaryBasket.z);
  basketGroup.position.set(LANDMARKS.sanctuaryBasket.x, by, LANDMARKS.sanctuaryBasket.z);
  const basketMat = new THREE.MeshStandardMaterial({ color: 0xb6894d, map: woodTex, roughness: 0.88 });
  const basketBody = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.35, 0.72, 20, 1, true), basketMat);
  basketBody.material.side = THREE.DoubleSide;
  basketBody.position.y = 0.36;
  basketBody.castShadow = true;
  basketGroup.add(basketBody);

  const basketFloor = new THREE.Mesh(new THREE.CircleGeometry(1.36, 20), darkWoodMat);
  basketFloor.rotation.x = -Math.PI / 2;
  basketFloor.position.y = 0.06;
  basketGroup.add(basketFloor);

  const basketRim = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.11, 10, 24), basketMat);
  basketRim.rotation.x = Math.PI / 2;
  basketRim.position.y = 0.72;
  basketGroup.add(basketRim);

  const basketBeacon = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.06, 8, 32),
    new THREE.MeshStandardMaterial({
      color: 0x3d9970,
      emissive: 0x3d9970,
      emissiveIntensity: 0.6,
      roughness: 0.35,
    }),
  );
  basketBeacon.rotation.x = Math.PI / 2;
  basketBeacon.position.y = 0.12;
  basketGroup.add(basketBeacon);
  group.add(basketGroup);

  // 7. Mission 3: 2 Pushable Volcanic Rocks, Pedestal Rings & 2 Bamboo Valves
  const rockMeshes = new Map<string, THREE.Group>();
  const volcanicMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0x4b4846,
    roughness: 0.85,
    metalness: 0.06,
  });
  const glowCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x45c4b0,
    emissive: 0x2a9488,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  ['rock_1', 'rock_2'].forEach((id) => {
    const rg = new THREE.Group();
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.76, 1), volcanicMat);
    core.scale.set(1.08, 0.86, 1.05);
    core.position.y = 0.62;
    core.castShadow = true;
    core.receiveShadow = true;
    rg.add(core);

    const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowCrystalMat);
    vein.position.set(0, 1.15, 0);
    rg.add(vein);
    group.add(rg);
    rockMeshes.set(id, rg);
  });

  const pedestalRings: THREE.Mesh[] = LANDMARKS.pedestals.map((p) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.08, 8, 26),
      new THREE.MeshStandardMaterial({
        color: 0xea7b2a,
        emissive: 0xea7b2a,
        emissiveIntensity: 0.45,
        roughness: 0.4,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(p.x, groundHeightAt(p.x, p.z) + 0.08, p.z);
    group.add(ring);
    return ring;
  });

  const valveWheels: THREE.Group[] = [];
  LANDMARKS.valves.forEach((vPos) => {
    const vg = new THREE.Group();
    const vy = groundHeightAt(vPos.x, vPos.z);
    vg.position.set(vPos.x, vy, vPos.z);

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.05, 12), bambooMat);
    pipe.position.y = 0.52;
    pipe.castShadow = true;
    vg.add(pipe);

    const wheelGroup = new THREE.Group();
    wheelGroup.position.y = 1.06;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.055, 8, 18), brassMat);
    rim.rotation.x = Math.PI / 2;
    wheelGroup.add(rim);
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 8), darkWoodMat);
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.y = (s / 4) * Math.PI;
      wheelGroup.add(spoke);
    }
    vg.add(wheelGroup);
    group.add(vg);
    valveWheels.push(wheelGroup);
  });

  // 8. Mission 4: 6 Tropical Fruits (Tangerine, Mango, Dragonfruit)
  const fruitMeshes = new Map<string, THREE.Group>();
  LANDMARKS.picnicFruits.forEach((f) => {
    const fg = new THREE.Group();
    const fy = Math.max(groundHeightAt(f.pos.x, f.pos.z), WATER_LEVEL) + 0.55;
    fg.position.set(f.pos.x, fy, f.pos.z);

    if (f.kind === 'tangerine') {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xf28123, roughness: 0.42 }),
      );
      m.scale.set(1.08, 0.86, 1.08);
      m.castShadow = true;
      fg.add(m);
    } else if (f.kind === 'mango') {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xeeb12b, roughness: 0.4 }),
      );
      m.scale.set(0.86, 1.24, 0.86);
      m.rotation.z = 0.28;
      m.castShadow = true;
      fg.add(m);
    } else {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xd93872, roughness: 0.48 }),
      );
      m.scale.set(0.92, 1.22, 0.92);
      m.castShadow = true;
      fg.add(m);
    }
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 6), bambooMat);
    leaf.position.y = 0.38;
    fg.add(leaf);
    group.add(fg);
    fruitMeshes.set(f.id, fg);
  });

  // 9. Tropical Trees, Instanced Reeds, Rocks, and Floating Lily Pads
  // Composite Tropical Palm & Rainforest Trees
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f533a, roughness: 0.92 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x3b6e35, roughness: 0.78 });
  const treeCoords: Array<[number, number, number]> = [
    [-19, -18, 1.15], [-16, -21, 0.95], [-23, -8, 1.2], [-21, 5, 1.05], [-18, 15, 1.12],
    [-12, 20, 0.92], [-25, 16, 1.25], [12, -20, 1.15], [19, -15, 1.05], [24, -6, 1.22],
    [25, 7, 1.15], [22, 17, 1.08], [16, 22, 0.98], [7, 23, 1.1], [-4, -22, 1.15],
    [-26, -18, 1.28], [27, -18, 1.22], [28, 14, 1.3], [-28, 2, 1.25], [2, -25, 1.18],
    [1.8, -6.2, 0.78], // Iconic palm on central island!
    [-14.5, -16.5, 0.92], // Orchard shade tree
    [19.5, 9.6, 0.88], // Shade palm near hot springs
  ];

  // Add outer ring of horizon palms for lush perimeter
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const dist = 31 + (i % 3) * 6;
    treeCoords.push([Math.cos(a) * dist, Math.sin(a) * dist, 1.15 + (i % 4) * 0.14]);
  }

  treeCoords.forEach(([tx, tz, sc], idx) => {
    const ty = groundHeightAt(tx, tz, 0);
    if (ty < 0.18) return;
    const tree = new THREE.Group();
    tree.position.set(tx, ty - 0.1, tz);
    tree.scale.setScalar(sc);

    // 3-segment gently curved trunk
    let curY = 0;
    let curX = 0;
    const leanDir = (idx % 2 === 0 ? 1 : -1) * 0.12;
    for (let s = 0; s < 3; s++) {
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 - s * 0.045, 0.3 - s * 0.045, 1.65, 8),
        trunkMat,
      );
      seg.position.set(curX + leanDir * s * 0.4, curY + 0.8, 0);
      seg.rotation.z = -leanDir * (0.5 + s * 0.35);
      seg.castShadow = idx < 24;
      tree.add(seg);
      curY += 1.5;
      curX += leanDir * 0.35;
    }

    // Lush radiating crown fronds (7 fronds)
    const crown = new THREE.Group();
    crown.position.set(curX + leanDir * 0.4, curY + 0.2, 0);
    for (let f = 0; f < 7; f++) {
      const a = (f / 7) * Math.PI * 2 + idx * 0.3;
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), frondMat);
      frond.scale.set(2.5, 0.18, 0.72);
      frond.position.set(Math.cos(a) * 1.25, -0.15, Math.sin(a) * 1.25);
      frond.rotation.y = -a;
      frond.rotation.z = -0.34;
      frond.castShadow = idx < 20;
      crown.add(frond);
    }
    tree.add(crown);
    tree.rotation.y = idx * 1.1;
    group.add(tree);
  });

  // Instanced River Reeds (160 clusters)
  const reedGeo = new THREE.CylinderGeometry(0.025, 0.045, 1.35, 5);
  reedGeo.translate(0, 0.675, 0);
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x5c8241, roughness: 0.85 });
  const reedCount = 160;
  const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  const dummy = new THREE.Object3D();
  const rColor = new THREE.Color();
  let placedReeds = 0;
  for (let i = 0; i < 360 && placedReeds < reedCount; i++) {
    const z = ((i * 73.13) % 52) - 26;
    const side = i % 2 === 0 ? -1 : 1;
    const x = riverCenterX(z) + side * (4.1 + ((i * 19.7) % 2.4));
    const y = groundHeightAt(x, z, 0);
    if (y > -0.25 && y < 0.58 && !isOnBridgeArea(x, z, 1) && !isOnWestBridgeRamp(x, z)) {
      dummy.position.set(x, y - 0.05, z);
      dummy.rotation.set((Math.sin(i) * 0.14), i * 0.9, Math.cos(i) * 0.14);
      const s = 0.75 + ((i * 31) % 10) * 0.055;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      reeds.setMatrixAt(placedReeds, dummy.matrix);
      rColor.setHSL(0.26 + (i % 5) * 0.012, 0.36, 0.32 + (i % 4) * 0.03);
      reeds.setColorAt(placedReeds, rColor);
      placedReeds++;
    }
  }
  reeds.count = placedReeds;
  reeds.instanceMatrix.needsUpdate = true;
  if (reeds.instanceColor) reeds.instanceColor.needsUpdate = true;
  reeds.computeBoundingSphere();
  group.add(reeds);

  // Instanced River Stepping & Bank Stones (60)
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 1);
  const rockInstMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.84 });
  const bankRocks = new THREE.InstancedMesh(rockGeo, rockInstMat, 60);
  let placedRocks = 0;
  for (let i = 0; i < 140 && placedRocks < 60; i++) {
    const z = ((i * 41.7) % 48) - 24;
    const side = i % 2 === 0 ? -1 : 1;
    const x = riverCenterX(z) + side * (4.6 + ((i * 13.3) % 4.5));
    const y = groundHeightAt(x, z, 0);
    if (y > -0.1 && y < 0.7 && Math.abs(z - -3.5) > 2.8 && !isInHotSpring(x, z)) {
      dummy.position.set(x, y + 0.12, z);
      dummy.rotation.set(i * 0.4, i * 1.2, i * 0.2);
      const sx = 0.7 + (i % 5) * 0.22;
      const sy = 0.42 + (i % 3) * 0.14;
      dummy.scale.set(sx, sy, sx * 0.9);
      dummy.updateMatrix();
      bankRocks.setMatrixAt(placedRocks, dummy.matrix);
      rColor.setHSL(0.28, 0.06, 0.44 + (i % 4) * 0.04);
      bankRocks.setColorAt(placedRocks, rColor);
      placedRocks++;
    }
  }
  bankRocks.count = placedRocks;
  bankRocks.instanceMatrix.needsUpdate = true;
  if (bankRocks.instanceColor) bankRocks.instanceColor.needsUpdate = true;
  bankRocks.computeBoundingSphere();
  bankRocks.receiveShadow = true;
  group.add(bankRocks);

  // Floating Lily Pads & Pink Lotus Blossoms
  const lilyPads: WorldHandles['lilyPads'] = [];
  const padGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.04, 16, 1, false, 0.25, Math.PI * 1.85);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3b7d42, roughness: 0.62 });
  const lotusMat = new THREE.MeshStandardMaterial({ color: 0xf198b8, roughness: 0.55 });
  for (let i = 0; i < 24; i++) {
    const z = -20 + i * 1.75;
    const x = riverCenterX(z) + Math.sin(i * 2.3) * 2.4;
    if (groundHeightAt(x, z, 0) < -0.15 && Math.hypot(x - LANDMARKS.islandCenter.x, z - LANDMARKS.islandCenter.z) > 5.8) {
      const lg = new THREE.Group();
      const pad = new THREE.Mesh(padGeo, padMat);
      const sc = 0.65 + (i % 4) * 0.2;
      pad.scale.set(sc, 1, sc);
      lg.add(pad);
      if (i % 3 === 0) {
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lotusMat);
          petal.scale.set(1.3, 0.55, 0.7);
          petal.position.set(Math.cos(a) * 0.14, 0.09, Math.sin(a) * 0.14);
          petal.rotation.y = -a;
          lg.add(petal);
        }
      }
      lg.position.set(x, WATER_LEVEL + 0.04, z);
      lg.rotation.y = i * 1.4;
      group.add(lg);
      lilyPads.push({ mesh: lg, baseY: WATER_LEVEL + 0.04, phase: i * 0.85 });
    }
  }

  // Dedicated dynamic container for minigame collectibles/obstacles
  const minigameGroup = new THREE.Group();
  group.add(minigameGroup);

  const update = (dt: number, elapsed: number, springsFilled: boolean) => {
    waterUniforms.uTime.value = elapsed;

    // Gentle lily pad bobbing
    for (let i = 0; i < lilyPads.length; i++) {
      const lp = lilyPads[i];
      lp.mesh.position.y = lp.baseY + Math.sin(elapsed * 1.6 + lp.phase) * 0.025;
      lp.mesh.rotation.z = Math.sin(elapsed * 1.1 + lp.phase) * 0.03;
    }

    // Thermal steam animation (stronger and warmer when Mission 3 is solved)
    const steamBoost = springsFilled ? 1.65 : 1.0;
    for (let i = 0; i < steamSprites.length; i++) {
      const st = steamSprites[i];
      const cycle = ((elapsed * st.speed * steamBoost + st.phase) % 2.6) / 2.6;
      st.sprite.position.y = st.basePos.y + cycle * (springsFilled ? 2.8 : 1.9);
      st.sprite.position.x = st.basePos.x + Math.sin(elapsed * 0.9 + st.phase) * 0.25;
      const scale = 1.1 + cycle * (springsFilled ? 2.1 : 1.4);
      st.sprite.scale.set(scale, scale, 1);
      const mat = st.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * (springsFilled ? 0.36 : 0.2);
    }

    springWaterMat.emissiveIntensity = THREE.MathUtils.damp(
      springWaterMat.emissiveIntensity,
      springsFilled ? 0.55 : 0.22,
      3,
      dt,
    );

    // Gentle hover rotation on uncollected fruits
    fruitMeshes.forEach((fg) => {
      if (fg.visible) {
        fg.rotation.y += dt * 1.3;
      }
    });
  };

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    groundTex.map.dispose();
    groundTex.bumpMap.dispose();
    woodTex.dispose();
    stoneTex.dispose();
    melonTex.dispose();
    steamTex.dispose();
    scene.remove(group);
  };

  return {
    group,
    waterUniforms,
    bridgePivot,
    pressurePadCap,
    pressurePadRing,
    leverArm,
    leverBeacon,
    watermelonMesh,
    basketBeacon,
    rockMeshes,
    pedestalRings,
    valveWheels: [valveWheels[0], valveWheels[1]],
    springWaterMesh,
    steamSprites,
    fruitMeshes,
    lilyPads,
    minigameGroup,
    update,
    dispose,
  };
}
