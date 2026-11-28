import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { PowerUpType, RunnerStyle } from './types';

export const LANE_WIDTH = 3.2;
export const LANE_POSITIONS = [-LANE_WIDTH, 0, LANE_WIDTH] as const;
export const TRAIN_HEIGHT = 3.45;
export const TRAIN_WIDTH = 2.42;

export interface RunnerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  hoverboard: THREE.Group;
  jetpack: THREE.Group;
  sneakerGlows: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
  applyStyle: (style: RunnerStyle) => void;
}

export function buildRunnerRig(mats: MaterialLibrary, initialStyle: RunnerStyle): RunnerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const hoodieMat = new THREE.MeshStandardMaterial({
    color: initialStyle.hoodieColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: initialStyle.accentColor,
    roughness: 0.35,
    metalness: 0.25,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: initialStyle.capColor,
    roughness: 0.65,
    metalness: 0.08,
  });
  const boardMat = new THREE.MeshStandardMaterial({
    color: initialStyle.boardColor,
    roughness: 0.25,
    metalness: 0.6,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.82,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c27d,
    roughness: 0.62,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.38,
    metalness: 0.12,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.14,
    metalness: 0.85,
  });
  const sneakerGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0.2,
  });

  // Torso group pivoted at waist (y = 0.88)
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  bodyPivot.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.34), hoodieMat);
  chest.position.set(0, 0.31, 0);
  chest.castShadow = true;
  torso.add(chest);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.12, 0.35), accentMat);
  stripe.position.set(0, 0.36, 0);
  torso.add(stripe);

  // Backpack with spray-can cylinders
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.2), capMat);
  pack.position.set(0, 0.32, 0.25);
  pack.castShadow = true;
  torso.add(pack);

  const canGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10);
  const canL = new THREE.Mesh(canGeo, accentMat);
  canL.position.set(-0.1, 0.44, 0.32);
  const canR = new THREE.Mesh(canGeo, hoodieMat);
  canR.position.set(0.1, 0.44, 0.32);
  torso.add(canL, canR);

  // Jetpack (hidden by default)
  const jetpack = new THREE.Group();
  jetpack.position.set(0, 0.32, 0.31);
  jetpack.visible = false;
  const tankGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.52, 12);
  const tankMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.85,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.9,
    roughness: 0.3,
    metalness: 0.5,
  });
  for (const sx of [-0.14, 0.14]) {
    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.position.set(sx, 0, 0);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 10), nozzleMat);
    nozzle.position.set(sx, -0.32, 0);
    jetpack.add(tank, nozzle);
  }
  torso.add(jetpack);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.68, 0);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  skull.position.set(0, 0.19, 0);
  skull.castShadow = true;
  head.add(skull);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.14), visorMat);
  shades.position.set(0, 0.22, -0.15);
  head.add(shades);

  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.16, 0.41), capMat);
  capCrown.position.set(0, 0.39, 0.01);
  capCrown.castShadow = true;
  head.add(capCrown);

  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.05, 0.22), accentMat);
  capBrim.position.set(0, 0.34, -0.24);
  head.add(capBrim);

  // Arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.37, 0.56, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.18), hoodieMat);
    sleeve.position.set(0, -0.18, 0);
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), skinMat);
    hand.position.set(0, -0.44, 0);
    arm.add(sleeve, hand);
    torso.add(arm);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs
  const sneakerGlows: THREE.Mesh[] = [];
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.88, 0);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.62, 0.23), pantsMat);
    pant.position.set(0, -0.32, 0);
    pant.castShadow = true;

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.34), shoeMat);
    shoe.position.set(0, -0.72, -0.05);
    shoe.castShadow = true;

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.07, 0.36), sneakerGlowMat);
    sole.position.set(0, -0.82, -0.05);
    sneakerGlows.push(sole);

    leg.add(pant, shoe, sole);
    bodyPivot.add(leg);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Hoverboard under feet
  const hoverboard = new THREE.Group();
  hoverboard.position.set(0, 0.14, 0);
  hoverboard.visible = false;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 1.55), boardMat);
  deck.castShadow = true;
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.4,
  });
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.48), railMat);
  railL.position.set(-0.35, 0, 0);
  const railR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.48), railMat);
  railR.position.set(0.35, 0, 0);
  const noseTip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.28), accentMat);
  noseTip.position.set(0, 0.04, -0.84);
  noseTip.rotation.x = 0.24;
  hoverboard.add(deck, railL, railR, noseTip);
  bodyPivot.add(hoverboard);

  // Soft radial contact shadow grounded beneath runner
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), mats.contactShadow);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.025, 0);
  root.add(shadowPlane);

  const applyStyle = (style: RunnerStyle) => {
    hoodieMat.color.setHex(style.hoodieColor);
    accentMat.color.setHex(style.accentColor);
    capMat.color.setHex(style.capColor);
    boardMat.color.setHex(style.boardColor);
  };

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hoverboard,
    jetpack,
    sneakerGlows,
    shadowPlane,
    applyStyle,
  };
}

export interface InspectorRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  drone: THREE.Group;
}

export function buildInspectorRig(mats: MaterialLibrary): InspectorRig {
  const root = new THREE.Group();

  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    roughness: 0.52,
    metalness: 0.1,
  });
  const uniformMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.78,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe0ac69,
    roughness: 0.65,
    metalness: 0.02,
  });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.42), vestMat);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), skinMat);
  head.position.set(0, 1.82, 0);
  head.castShadow = true;
  root.add(head);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.46), uniformMat);
  cap.position.set(0, 2.04, -0.02);
  root.add(cap);

  const makeLimb = (w: number, h: number, d: number, x: number, y: number, mat: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(0, -h / 2, 0);
    m.castShadow = true;
    g.add(m);
    root.add(g);
    return g;
  };

  const leftArm = makeLimb(0.18, 0.56, 0.18, -0.44, 1.54, uniformMat);
  const rightArm = makeLimb(0.18, 0.56, 0.18, 0.44, 1.54, uniformMat);
  const leftLeg = makeLimb(0.24, 0.86, 0.26, -0.18, 0.88, uniformMat);
  const rightLeg = makeLimb(0.24, 0.86, 0.26, 0.18, 0.88, uniformMat);

  // Flashlight in right hand
  const torch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.04, 0.26, 8),
    mats.barrierFrame,
  );
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0, -0.54, -0.14);
  rightArm.add(torch);

  // Hovering security drone beside inspector
  const drone = new THREE.Group();
  drone.position.set(0.95, 1.45, 0.2);
  const droneBody = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mats.gantryMetal);
  const droneEye = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10),
    mats.taillightMat,
  );
  droneEye.rotation.x = Math.PI / 2;
  droneEye.position.set(0, 0, -0.2);
  const rotorRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 16), mats.hazardYellow);
  rotorRing.rotation.x = Math.PI / 2;
  rotorRing.position.set(0, 0.22, 0);
  drone.add(droneBody, droneEye, rotorRing);
  root.add(drone);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.025, 0);
  root.add(shadow);

  return { root, leftArm, rightArm, leftLeg, rightLeg, drone };
}

export function buildTrainCar(
  mats: MaterialLibrary,
  schemeIndex: number,
  hasRamp: boolean,
  length = 14,
): THREE.Group {
  const group = new THREE.Group();
  const scheme = mats.trainSchemes[schemeIndex % mats.trainSchemes.length];

  // Undercarriage chassis & wheel bogies (y = 0..0.52)
  const wheelGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const bz of [-length * 0.34, length * 0.34]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 2.2), mats.darkRubber);
    bogie.position.set(0, 0.34, bz);
    group.add(bogie);
    for (const wx of [-0.95, 0.95]) {
      for (const wz of [-0.65, 0.65]) {
        const wheel = new THREE.Mesh(wheelGeo, mats.steelRail);
        wheel.position.set(wx, 0.26, bz + wz);
        group.add(wheel);
      }
    }
  }

  // Main carriage box (y = 0.5..3.32) -> multi-material faces:
  // [right, left, top, bottom, front(+z toward player), back(-z)]
  const bodyGeo = new THREE.BoxGeometry(TRAIN_WIDTH, 2.82, length);
  const bodyMesh = new THREE.Mesh(bodyGeo, [
    scheme.side,
    scheme.side,
    scheme.roof,
    mats.darkRubber,
    scheme.front,
    scheme.front,
  ]);
  bodyMesh.position.set(0, 1.91, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Beveled top deck surface (y = 3.32..3.45) so roof is crisp & runnable
  const roofDeck = new THREE.Mesh(
    new THREE.BoxGeometry(TRAIN_WIDTH - 0.18, 0.13, length - 0.3),
    scheme.roof,
  );
  roofDeck.position.set(0, 3.385, 0);
  roofDeck.receiveShadow = true;
  group.add(roofDeck);

  // Dual roof HVAC pods
  for (const az of [-length * 0.26, length * 0.26]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.18, 1.8), mats.barrierFrame);
    hvac.position.set(0, 3.52, az);
    group.add(hvac);
  }

  // Front headlights (+Z facing oncoming player)
  for (const lx of [-0.74, 0.74]) {
    const light = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), mats.headlightMat);
    light.rotation.x = Math.PI / 2;
    light.position.set(lx, 1.08, length / 2 + 0.03);
    group.add(light);
  }

  // Optional front boarding ramp (+Z end, slopes from y=0.05 up to y=3.45)
  if (hasRamp) {
    const rampLen = 4.6;
    const rampHeight = TRAIN_HEIGHT;
    const diagLen = Math.hypot(rampLen, rampHeight);
    const angle = Math.atan2(rampHeight, rampLen);

    const rampGroup = new THREE.Group();
    rampGroup.position.set(0, 0, length / 2);

    const deckSlope = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN_WIDTH - 0.1, 0.18, diagLen),
      mats.hazardYellow,
    );
    deckSlope.position.set(0, rampHeight / 2 - 0.05, rampLen / 2);
    deckSlope.rotation.x = angle;
    deckSlope.castShadow = true;
    deckSlope.receiveShadow = true;
    rampGroup.add(deckSlope);

    // Support wedge frame under ramp
    const support = new THREE.Mesh(
      new THREE.BoxGeometry(TRAIN_WIDTH - 0.24, rampHeight * 0.45, rampLen * 0.45),
      mats.gantryMetal,
    );
    support.position.set(0, rampHeight * 0.225, rampLen * 0.24);
    rampGroup.add(support);

    group.add(rampGroup);
  }

  return group;
}

export type ObstacleKind = 'low_barrier' | 'high_arch' | 'tall_barricade';

export function buildObstacle(mats: MaterialLibrary, kind: ObstacleKind): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'low_barrier') {
    // Waist-high sawhorse barrier (1.15m tall -> jump over!)
    for (const sx of [-0.92, 0.92]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.45), mats.barrierFrame);
      leg.position.set(sx, 0.525, 0);
      leg.castShadow = true;
      group.add(leg);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.62), mats.darkRubber);
      foot.position.set(sx, 0.05, 0);
      group.add(foot);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.44, 0.18), mats.hazardYellow);
    beam.position.set(0, 0.92, 0);
    beam.castShadow = true;
    group.add(beam);

    // Top warning beacons
    for (const bx of [-0.88, 0.88]) {
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10), mats.headlightMat);
      beacon.position.set(bx, 1.21, 0);
      group.add(beacon);
    }
  } else if (kind === 'high_arch') {
    // Overhead sign arch (bottom at y=1.12m, top at y=2.55m -> slide/roll under!)
    for (const sx of [-1.06, 1.06]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.55, 0.22), mats.gantryMetal);
      post.position.set(sx, 1.275, 0);
      post.castShadow = true;
      group.add(post);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.36), mats.darkRubber);
      base.position.set(sx, 0.06, 0);
      group.add(base);
    }
    const girder = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.96, 0.28), mats.hazardRed);
    girder.position.set(0, 1.72, 0);
    girder.castShadow = true;
    group.add(girder);

    const upperTrim = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 0.32), mats.gantryMetal);
    upperTrim.position.set(0, 2.31, 0);
    group.add(upperTrim);
  } else {
    // Tall double-stack blockade (2.65m tall -> switch lane!)
    for (const sx of [-0.98, 0.98]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.58, 0.36), mats.gantryMetal);
      post.position.set(sx, 1.29, 0);
      post.castShadow = true;
      group.add(post);
    }
    const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.92, 0.34), mats.hazardYellow);
    lowerPanel.position.set(0, 0.56, 0);
    lowerPanel.castShadow = true;
    const upperPanel = new THREE.Mesh(new THREE.BoxGeometry(2.32, 1.02, 0.3), mats.hazardRed);
    upperPanel.position.set(0, 1.88, 0);
    upperPanel.castShadow = true;
    const baseBlock = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.2, 0.54), mats.darkRubber);
    baseBlock.position.set(0, 0.1, 0);
    group.add(lowerPanel, upperPanel, baseBlock);
  }

  return group;
}

export function buildCoinMesh(mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16), mats.coinGold);
  rim.rotation.x = Math.PI / 2;
  const center = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12), mats.coinInner);
  center.rotation.x = Math.PI / 2;
  g.add(rim, center);
  return g;
}

export function buildPowerupMesh(type: PowerUpType | 'hoverboard'): THREE.Group {
  const g = new THREE.Group();

  const colors: Record<PowerUpType | 'hoverboard', number> = {
    magnet: 0xef4444,
    jetpack: 0xf97316,
    sneakers: 0x22d3ee,
    multiplier: 0xa855f7,
    hoverboard: 0x10b981,
  };

  const mainMat = new THREE.MeshStandardMaterial({
    color: colors[type],
    emissive: colors[type],
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.55,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.78,
  });

  if (type === 'magnet') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.11, 10, 18, Math.PI), mainMat);
    arc.position.y = 0.06;
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.2), trimMat);
    tipL.position.set(-0.34, -0.05, 0);
    const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.2), trimMat);
    tipR.position.set(0.34, -0.05, 0);
    g.add(arc, tipL, tipR);
  } else if (type === 'jetpack') {
    for (const sx of [-0.16, 0.16]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 10), mainMat);
      tank.position.set(sx, 0, 0);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 10), trimMat);
      cap.position.set(sx, 0.38, 0);
      g.add(tank, cap);
    }
  } else if (type === 'sneakers') {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.56), mainMat);
    upper.position.set(0, 0.06, 0);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.62), trimMat);
    sole.position.set(0, -0.12, 0);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.18), trimMat);
    wing.position.set(0, 0.1, 0.08);
    g.add(upper, sole, wing);
  } else if (type === 'multiplier') {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mainMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.055, 8, 20), trimMat);
    g.add(star, ring);
  } else {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.92), mainMat);
    deck.rotation.z = 0.25;
    deck.rotation.y = 0.4;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.86), trimMat);
    stripe.rotation.z = 0.25;
    stripe.rotation.y = 0.4;
    g.add(deck, stripe);
  }

  // Outer glowing halo ring
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.03, 8, 24),
    new THREE.MeshBasicMaterial({ color: colors[type], transparent: true, opacity: 0.55 }),
  );
  g.add(halo);

  return g;
}

export function buildTrackSegment(
  mats: MaterialLibrary,
  length: number,
  variant: number,
): THREE.Group {
  const group = new THREE.Group();

  // Gravel track bed (y = 0)
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(11.0, length), mats.trackBed);
  bed.rotation.x = -Math.PI / 2;
  bed.receiveShadow = true;
  group.add(bed);

  // 6 Continuous steel rails (2 per lane)
  const railGeo = new THREE.BoxGeometry(0.08, 0.1, length);
  for (const laneX of LANE_POSITIONS) {
    for (const offset of [-0.66, 0.66]) {
      const rail = new THREE.Mesh(railGeo, mats.steelRail);
      rail.position.set(laneX + offset, 0.05, 0);
      group.add(rail);
    }
  }

  // Side concrete platforms (x = +-6.9)
  const platGeo = new THREE.BoxGeometry(2.8, 0.82, length);
  for (const side of [-1, 1]) {
    const plat = new THREE.Mesh(platGeo, mats.platform);
    plat.position.set(side * 6.9, 0.41, 0);
    plat.receiveShadow = true;
    group.add(plat);

    // Graffiti retaining wall
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 4.2, length),
      mats.wallMats[(variant + (side > 0 ? 1 : 0)) % mats.wallMats.length],
    );
    wall.position.set(side * 8.6, 2.1, 0);
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Overhead metro catenary gantry arch
  const gantry = new THREE.Group();
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), mats.gantryMetal);
    pillar.position.set(side * 6.0, 3.1, 0);
    pillar.castShadow = true;
    gantry.add(pillar);
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(12.32, 0.28, 0.32), mats.gantryMetal);
  crossbar.position.set(0, 6.05, 0);
  gantry.add(crossbar);

  // Overhead signal lamps on gantry
  for (const lx of LANE_POSITIONS) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.18), mats.headlightMat);
    lamp.position.set(lx, 5.82, 0.12);
    gantry.add(lamp);
  }
  group.add(gantry);

  // Skyline city buildings & urban foliage beyond walls (horizon framing)
  const seed = (variant + 1) * 97;
  for (const side of [-1, 1]) {
    for (let b = 0; b < 2; b++) {
      const bz = (b === 0 ? -length * 0.26 : length * 0.24);
      const bh = 12 + ((seed + b * 17 + (side > 0 ? 5 : 0)) % 14);
      const bw = 6.5 + ((seed + b * 11) % 4);
      const bd = length * 0.44;
      const bx = side * (13.8 + bw * 0.5 + (b % 2) * 1.4);

      const bMat = mats.buildingMats[(variant + b + (side > 0 ? 2 : 0)) % mats.buildingMats.length];
      const building = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      building.position.set(bx, bh / 2 - 0.5, bz);
      group.add(building);

      // Illuminated window strip facing the track
      const winPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, bh * 0.68, bd * 0.68),
        mats.buildingWindow,
      );
      winPanel.position.set(bx - side * (bw / 2 + 0.02), bh * 0.52, bz);
      group.add(winPanel);
    }

    // Outer ground apron so no void ever peeks past walls
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(36, length),
      mats.darkRubber,
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(side * 26, -0.04, 0);
    group.add(apron);
  }

  return group;
}
