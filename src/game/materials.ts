import * as THREE from 'three';
import {
  createContactShadowTexture,
  createGraffitiWallTexture,
  createHazardStripeTexture,
  createPlatformTexture,
  createTrackBedTexture,
  createTrainFrontTexture,
  createTrainSideTexture,
} from './textures';

export interface MaterialLibrary {
  trackBed: THREE.MeshStandardMaterial;
  steelRail: THREE.MeshStandardMaterial;
  platform: THREE.MeshStandardMaterial;
  wallMats: THREE.MeshStandardMaterial[];
  gantryMetal: THREE.MeshStandardMaterial;
  buildingMats: THREE.MeshStandardMaterial[];
  buildingWindow: THREE.MeshStandardMaterial;
  coinGold: THREE.MeshStandardMaterial;
  coinInner: THREE.MeshStandardMaterial;
  hazardYellow: THREE.MeshStandardMaterial;
  hazardRed: THREE.MeshStandardMaterial;
  barrierFrame: THREE.MeshStandardMaterial;
  darkRubber: THREE.MeshStandardMaterial;
  trainSchemes: Array<{
    body: THREE.MeshStandardMaterial;
    side: THREE.MeshStandardMaterial;
    front: THREE.MeshStandardMaterial;
    roof: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
  }>;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(maxAnisotropy: number): MaterialLibrary {
  const texturesToDispose: THREE.Texture[] = [];
  const materialsToDispose: THREE.Material[] = [];

  const regTex = <T extends THREE.Texture>(t: T): T => {
    texturesToDispose.push(t);
    return t;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    materialsToDispose.push(m);
    return m;
  };

  const trackTex = regTex(createTrackBedTexture(maxAnisotropy));
  const trackBed = regMat(
    new THREE.MeshStandardMaterial({
      map: trackTex,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const steelRail = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.24,
      metalness: 0.88,
    }),
  );

  const platformTex = regTex(createPlatformTexture(maxAnisotropy));
  const platform = regMat(
    new THREE.MeshStandardMaterial({
      map: platformTex,
      roughness: 0.86,
      metalness: 0.05,
    }),
  );

  const wallMats = [0, 1, 2].map((v) =>
    regMat(
      new THREE.MeshStandardMaterial({
        map: regTex(createGraffitiWallTexture(maxAnisotropy, v)),
        roughness: 0.84,
        metalness: 0.06,
      }),
    ),
  );

  const gantryMetal = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.72,
    }),
  );

  const buildingColors = [0x475569, 0x3b4a5e, 0x52525b, 0x3f4e64];
  const buildingMats = buildingColors.map((color) =>
    regMat(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.78,
        metalness: 0.12,
      }),
    ),
  );

  const buildingWindow = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      roughness: 0.18,
      metalness: 0.85,
    }),
  );

  const coinGold = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.28,
      roughness: 0.2,
      metalness: 0.88,
    }),
  );

  const coinInner = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.75,
    }),
  );

  const hazardYellow = regMat(
    new THREE.MeshStandardMaterial({
      map: regTex(createHazardStripeTexture(maxAnisotropy, '#facc15', '#111827')),
      roughness: 0.45,
      metalness: 0.15,
    }),
  );

  const hazardRed = regMat(
    new THREE.MeshStandardMaterial({
      map: regTex(createHazardStripeTexture(maxAnisotropy, '#ef4444', '#f8fafc')),
      roughness: 0.42,
      metalness: 0.15,
    }),
  );

  const barrierFrame = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.38,
      metalness: 0.65,
    }),
  );

  const darkRubber = regMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );

  const schemeConfigs = [
    { primary: '#e2e8f0', stripe: '#ef4444', bodyHex: 0xdbe2ea, accentHex: 0xef4444 },
    { primary: '#cbd5e1', stripe: '#0ea5e9', bodyHex: 0xcbd5e1, accentHex: 0x0ea5e9 },
    { primary: '#fef3c7', stripe: '#f97316', bodyHex: 0xfde68a, accentHex: 0xf97316 },
    { primary: '#d1fae5', stripe: '#10b981', bodyHex: 0xa7f3d0, accentHex: 0x10b981 },
  ];

  const trainSchemes = schemeConfigs.map((cfg) => ({
    body: regMat(
      new THREE.MeshStandardMaterial({
        color: cfg.bodyHex,
        roughness: 0.36,
        metalness: 0.58,
      }),
    ),
    side: regMat(
      new THREE.MeshStandardMaterial({
        map: regTex(createTrainSideTexture(maxAnisotropy, cfg.primary, cfg.stripe)),
        roughness: 0.34,
        metalness: 0.45,
      }),
    ),
    front: regMat(
      new THREE.MeshStandardMaterial({
        map: regTex(createTrainFrontTexture(maxAnisotropy, cfg.primary, cfg.stripe)),
        roughness: 0.32,
        metalness: 0.48,
      }),
    ),
    roof: regMat(
      new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.68,
        metalness: 0.32,
      }),
    ),
    accent: regMat(
      new THREE.MeshStandardMaterial({
        color: cfg.accentHex,
        roughness: 0.38,
        metalness: 0.25,
      }),
    ),
  }));

  const headlightMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );

  const taillightMat = regMat(
    new THREE.MeshStandardMaterial({
      color: 0xfecaca,
      emissive: 0xef4444,
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const contactShadow = regMat(
    new THREE.MeshBasicMaterial({
      map: regTex(createContactShadowTexture()),
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    }),
  );

  return {
    trackBed,
    steelRail,
    platform,
    wallMats,
    gantryMetal,
    buildingMats,
    buildingWindow,
    coinGold,
    coinInner,
    hazardYellow,
    hazardRed,
    barrierFrame,
    darkRubber,
    trainSchemes,
    headlightMat,
    taillightMat,
    contactShadow,
    dispose: () => {
      texturesToDispose.forEach((t) => t.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}
