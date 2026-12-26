import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface FireworksController {
  launchBurstAtScreen: (clientX: number, clientY: number) => void;
  launchRandom: (big?: boolean) => void;
  triggerFinale: () => void;
  releaseLantern: (count?: number) => void;
}

interface FireworksSceneProps {
  onControllerReady?: (controller: FireworksController | null) => void;
  onFireworkBurst?: (pan: number, intensity: number) => void;
  intensity?: 'calm' | 'celebration' | 'finale';
  reducedMotion?: boolean;
}

type BurstType = 'peony' | 'chrysanthemum' | 'willow' | 'ring' | 'crown' | 'starburst';

interface ColorPalette {
  primary: number;
  secondary: number;
  flash: number;
}

const PALETTES: ColorPalette[] = [
  { primary: 0xffd76a, secondary: 0xfff5d6, flash: 0xffe49c }, // Champagne Gold
  { primary: 0xff547d, secondary: 0xffd0a6, flash: 0xff8ea8 }, // Rose Crimson & Peach
  { primary: 0x4cc9f0, secondary: 0xe6f9ff, flash: 0x8ae0ff }, // Sapphire Ice
  { primary: 0xc084fc, secondary: 0xfde047, flash: 0xdcb8ff }, // Amethyst & Gold
  { primary: 0x34e89e, secondary: 0xfef3c7, flash: 0x8ff7cc }, // Emerald & Ivory
  { primary: 0xff9f43, secondary: 0xfff0b3, flash: 0xffc685 }, // Molten Amber
];

const MAX_PARTICLES = 4800;
const TRAIL_SEGMENTS = MAX_PARTICLES;
const MAX_FLASHES = 24;
const MAX_LANTERNS = 36;
const WATER_Y = -11.5;

const _tempColor = new THREE.Color();
const _tempColor2 = new THREE.Color();
const _tempVec = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createGlowTexture(innerStop = 'rgba(255,255,255,1)', midStop = 'rgba(255,244,210,0.45)'): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerStop);
  grad.addColorStop(0.22, midStop);
  grad.addColorStop(0.55, 'rgba(255,230,180,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCitySilhouetteTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Subtle layered silhouettes of a waterfront skyline
  let x = 0;
  while (x < w) {
    const bw = 18 + Math.random() * 44;
    const bh = 28 + Math.random() * 145 * (0.45 + 0.55 * Math.sin((x / w) * Math.PI));
    const y = h - bh;

    ctx.fillStyle = 'rgba(4, 7, 16, 0.96)';
    ctx.fillRect(x, y, bw + 1, bh);

    // Subtle roof spire or step
    if (Math.random() > 0.65) {
      const sw = bw * 0.45;
      ctx.fillRect(x + (bw - sw) * 0.5, y - 14, sw, 14);
      if (Math.random() > 0.6) {
        ctx.fillRect(x + bw * 0.5 - 1, y - 34, 2, 20);
      }
    }

    // Tiny warm/cool lit building windows
    const rows = Math.floor((bh - 12) / 9);
    const cols = Math.floor((bw - 8) / 7);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (Math.random() > 0.62) {
          const isWarm = Math.random() > 0.25;
          ctx.fillStyle = isWarm
            ? `rgba(255, ${205 + Math.floor(Math.random() * 40)}, ${135 + Math.floor(Math.random() * 45)}, ${0.22 + Math.random() * 0.45})`
            : `rgba(170, 215, 255, ${0.18 + Math.random() * 0.35})`;
          ctx.fillRect(x + 4 + c * 7, y + 6 + r * 9, 3, 4);
        }
      }
    }
    x += bw + Math.random() * 8;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function FireworksScene({
  onControllerReady,
  onFireworkBurst,
  intensity = 'celebration',
  reducedMotion = false,
}: FireworksSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onBurstRef = useRef(onFireworkBurst);
  const intensityRef = useRef(intensity);
  const reducedMotionRef = useRef(reducedMotion);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    onBurstRef.current = onFireworkBurst;
  }, [onFireworkBurst]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060b1c, 0.0055);

    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.5,
      450
    );
    camera.position.set(0, 2.5, 42);
    camera.lookAt(0, 8, -12);

    // Subtle pointer parallax target
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    // --- 1. Night Sky Dome ---
    const skyGeo = new THREE.SphereGeometry(220, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uFlash: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFlash;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          float horizonBand = exp(-pow((dir.y + 0.04) * 5.2, 2.0));
          vec3 zenith = vec3(0.006, 0.011, 0.032);
          vec3 midSky = vec3(0.018, 0.032, 0.088);
          vec3 horizonGlow = vec3(0.068, 0.078, 0.165);
          vec3 col = mix(horizonGlow, midSky, smoothstep(0.42, 0.65, h));
          col = mix(col, zenith, smoothstep(0.62, 0.96, h));
          // Subtle warm golden city bounce on the horizon
          col += vec3(0.11, 0.07, 0.03) * horizonBand * 0.65;
          // Faint atmospheric aurora / stardust tint
          float wave = sin(dir.x * 3.2 + uTime * 0.08) * 0.5 + 0.5;
          col += vec3(0.012, 0.025, 0.055) * wave * smoothstep(0.48, 0.85, h) * 0.5;
          // Brief ambient flash when fireworks detonate
          col += vec3(0.09, 0.075, 0.055) * uFlash;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // --- 2. Multi-Layered 3D Twinkling Starfield ---
    const starCount = 2200;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const starPhase = new Float32Array(starCount);

    const starPalette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xfff1cf),
      new THREE.Color(0xcde6ff),
      new THREE.Color(0xffe0b2),
    ];

    for (let i = 0; i < starCount; i += 1) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.04 + v * 0.96); // keep above horizon
      const r = 135 + Math.random() * 55;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) - 6;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 18;

      const c = starPalette[i % starPalette.length];
      starCol[i * 3] = c.r;
      starCol[i * 3 + 1] = c.g;
      starCol[i * 3 + 2] = c.b;

      starSize[i] = Math.random() > 0.94 ? 3.8 + Math.random() * 3.0 : 1.1 + Math.random() * 2.1;
      starPhase[i] = Math.random() * Math.PI * 2;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));

    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          float twinkle = 0.62 + 0.38 * sin(uTime * (1.2 + fract(aPhase) * 2.2) + aPhase * 6.2831);
          vAlpha = twinkle;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (1.0 + 0.25 * twinkle);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.0, d);
          glow = pow(glow, 1.8);
          gl_FragColor = vec4(vColor, glow * vAlpha);
        }
      `,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // --- 3. Drifting Golden Ambient Dust ---
    const dustCount = 240;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSpeed = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i += 1) {
      dustPos[i * 3] = (Math.random() - 0.5) * 90;
      dustPos[i * 3 + 1] = WATER_Y + Math.random() * 44;
      dustPos[i * 3 + 2] = -36 + Math.random() * 58;
      dustSpeed[i] = 0.35 + Math.random() * 0.7;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const glowTex = createGlowTexture('rgba(255,252,235,1)', 'rgba(255,216,120,0.45)');
    const dustMat = new THREE.PointsMaterial({
      size: 0.75,
      map: glowTex,
      color: 0xffe4a1,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // --- 4. Distant Waterfront City Skyline ---
    const skylineTex = createCitySilhouetteTexture();
    skylineTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const skylineGeo = new THREE.PlaneGeometry(170, 26);
    const skylineMat = new THREE.MeshBasicMaterial({
      map: skylineTex,
      transparent: true,
      depthWrite: false,
    });
    const skyline = new THREE.Mesh(skylineGeo, skylineMat);
    skyline.position.set(0, WATER_Y + 11.2, -56);
    scene.add(skyline);

    // --- 5. Calm Reflective Midnight Water Plane ---
    const waterGeo = new THREE.PlaneGeometry(240, 120, 1, 1);
    const waterMat = new THREE.ShaderMaterial({
      transparent: false,
      uniforms: {
        uTime: { value: 0 },
        uGlowPos: { value: new THREE.Vector3(0, 18, -20) },
        uGlowColor: { value: new THREE.Color(0xf2c85b) },
        uGlowStrength: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uGlowPos;
        uniform vec3 uGlowColor;
        uniform float uGlowStrength;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vec3 col = mix(vec3(0.012, 0.02, 0.048), vec3(0.004, 0.007, 0.018), smoothstep(0.0, 0.85, 1.0 - vUv.y));
          // Ripples catching faint city shimmer
          float r1 = sin(vWorldPos.x * 0.45 + uTime * 1.1) * cos(vWorldPos.z * 0.9 - uTime * 0.7);
          float r2 = sin(vWorldPos.x * 1.3 - uTime * 0.85 + vWorldPos.z * 0.6);
          float shimmer = (r1 * 0.5 + r2 * 0.5) * 0.5 + 0.5;
          float horizonBand = smoothstep(0.45, 0.98, vUv.y);
          col += vec3(0.075, 0.06, 0.036) * horizonBand * (0.28 + 0.32 * shimmer);
          // Dynamic burst reflection pool on water
          float dx = (vWorldPos.x - uGlowPos.x) * 0.055;
          float dz = (vWorldPos.z - uGlowPos.z) * 0.035;
          float pool = exp(-(dx * dx * 2.2 + dz * dz * 1.4));
          col += uGlowColor * pool * uGlowStrength * (0.42 + 0.45 * shimmer);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, WATER_Y, -10);
    scene.add(water);

    // --- 6. Pooled 3D Fireworks Particle + Streak Trail System ---
    const pPositions = new Float32Array(MAX_PARTICLES * 3);
    const pColors = new Float32Array(MAX_PARTICLES * 3);
    const pSizes = new Float32Array(MAX_PARTICLES);
    const pAlphas = new Float32Array(MAX_PARTICLES);

    const pGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(pPositions, 3);
    const colAttr = new THREE.BufferAttribute(pColors, 3);
    const sizeAttr = new THREE.BufferAttribute(pSizes, 1);
    const alphaAttr = new THREE.BufferAttribute(pAlphas, 1);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    sizeAttr.setUsage(THREE.DynamicDrawUsage);
    alphaAttr.setUsage(THREE.DynamicDrawUsage);

    pGeo.setAttribute('position', posAttr);
    pGeo.setAttribute('aColor', colAttr);
    pGeo.setAttribute('aSize', sizeAttr);
    pGeo.setAttribute('aAlpha', alphaAttr);

    const pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float distScale = 240.0 / max(8.0, -mvPosition.z);
          gl_PointSize = max(0.0, aSize * uPixelRatio * distScale * 0.24);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.005) discard;
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float core = exp(-d * d * 24.0);
          float halo = smoothstep(0.5, 0.0, d);
          vec3 finalCol = vColor * (0.95 + core * 1.1);
          gl_FragColor = vec4(finalCol, (halo * 0.55 + core * 0.7) * vAlpha);
        }
      `,
    });
    const fireworkPoints = new THREE.Points(pGeo, pMat);
    fireworkPoints.frustumCulled = false;
    scene.add(fireworkPoints);

    // Streak Trail Lines for authentic photographic long-exposure trails
    const trailPos = new Float32Array(TRAIL_SEGMENTS * 2 * 3);
    const trailCol = new Float32Array(TRAIL_SEGMENTS * 2 * 3);
    const trailGeo = new THREE.BufferGeometry();
    const tPosAttr = new THREE.BufferAttribute(trailPos, 3);
    const tColAttr = new THREE.BufferAttribute(trailCol, 3);
    tPosAttr.setUsage(THREE.DynamicDrawUsage);
    tColAttr.setUsage(THREE.DynamicDrawUsage);
    trailGeo.setAttribute('position', tPosAttr);
    trailGeo.setAttribute('color', tColAttr);

    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailLines = new THREE.LineSegments(trailGeo, trailMat);
    trailLines.frustumCulled = false;
    scene.add(trailLines);

    // Particle pool state
    const pActive = new Uint8Array(MAX_PARTICLES);
    const pVelX = new Float32Array(MAX_PARTICLES);
    const pVelY = new Float32Array(MAX_PARTICLES);
    const pVelZ = new Float32Array(MAX_PARTICLES);
    const pPrevX = new Float32Array(MAX_PARTICLES);
    const pPrevY = new Float32Array(MAX_PARTICLES);
    const pPrevZ = new Float32Array(MAX_PARTICLES);
    const pLife = new Float32Array(MAX_PARTICLES);
    const pMaxLife = new Float32Array(MAX_PARTICLES);
    const pDrag = new Float32Array(MAX_PARTICLES);
    const pGravity = new Float32Array(MAX_PARTICLES);
    const pBaseSize = new Float32Array(MAX_PARTICLES);
    const pSparkle = new Float32Array(MAX_PARTICLES);
    const pTrailLen = new Float32Array(MAX_PARTICLES);
    const pR1 = new Float32Array(MAX_PARTICLES);
    const pG1 = new Float32Array(MAX_PARTICLES);
    const pB1 = new Float32Array(MAX_PARTICLES);
    const pR2 = new Float32Array(MAX_PARTICLES);
    const pG2 = new Float32Array(MAX_PARTICLES);
    const pB2 = new Float32Array(MAX_PARTICLES);
    let pCursor = 0;

    function spawnParticle(
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      life: number,
      size: number,
      drag: number,
      gravity: number,
      colorHex1: number,
      colorHex2: number,
      sparkle: number,
      trailLen: number
    ) {
      const idx = pCursor;
      pCursor = (pCursor + 1) % MAX_PARTICLES;

      _tempColor.setHex(colorHex1);
      _tempColor2.setHex(colorHex2);

      pActive[idx] = 1;
      const i3 = idx * 3;
      pPositions[i3] = x;
      pPositions[i3 + 1] = y;
      pPositions[i3 + 2] = z;
      pPrevX[idx] = x;
      pPrevY[idx] = y;
      pPrevZ[idx] = z;
      pVelX[idx] = vx;
      pVelY[idx] = vy;
      pVelZ[idx] = vz;
      pLife[idx] = 0;
      pMaxLife[idx] = life;
      pBaseSize[idx] = size;
      pDrag[idx] = drag;
      pGravity[idx] = gravity;
      pSparkle[idx] = sparkle;
      pTrailLen[idx] = trailLen;
      pR1[idx] = _tempColor.r;
      pG1[idx] = _tempColor.g;
      pB1[idx] = _tempColor.b;
      pR2[idx] = _tempColor2.r;
      pG2[idx] = _tempColor2.g;
      pB2[idx] = _tempColor2.b;
      pAlphas[idx] = 1;
      pSizes[idx] = size;
    }

    // Burst Flash Sprites
    const flashGroup = new THREE.Group();
    scene.add(flashGroup);
    const flashes: Array<{ sprite: THREE.Sprite; life: number; maxLife: number; baseScale: number }> = [];
    for (let i = 0; i < MAX_FLASHES; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      flashGroup.add(sprite);
      flashes.push({ sprite, life: 0, maxLife: 0.4, baseScale: 16 });
    }
    let flashCursor = 0;
    let skyFlashStrength = 0;

    function spawnFlash(x: number, y: number, z: number, colorHex: number, scale: number) {
      const f = flashes[flashCursor];
      flashCursor = (flashCursor + 1) % MAX_FLASHES;
      f.sprite.position.set(x, y, z);
      (f.sprite.material as THREE.SpriteMaterial).color.setHex(colorHex);
      (f.sprite.material as THREE.SpriteMaterial).opacity = 0.85;
      f.sprite.scale.set(scale, scale, 1);
      f.sprite.visible = true;
      f.life = 0;
      f.maxLife = 0.42;
      f.baseScale = scale;

      skyFlashStrength = Math.min(1, skyFlashStrength + 0.55);
      waterMat.uniforms.uGlowPos.value.set(x, y, z);
      waterMat.uniforms.uGlowColor.value.setHex(colorHex);
      waterMat.uniforms.uGlowStrength.value = Math.min(1.2, waterMat.uniforms.uGlowStrength.value + 0.75);
    }

    // Rising Rocket Shells
    interface Rocket {
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      targetY: number;
      palette: ColorPalette;
      type: BurstType;
      scale: number;
      age: number;
      maxAge: number;
    }
    const rockets: Rocket[] = [];

    function detonate(x: number, y: number, z: number, palette: ColorPalette, type: BurstType, scale: number) {
      spawnFlash(x, y, z, palette.flash, 18 * scale);

      const pan = THREE.MathUtils.clamp(x / 32, -0.85, 0.85);
      onBurstRef.current?.(pan, scale);

      if (type === 'peony') {
        const count = Math.floor(145 * scale);
        for (let i = 0; i < count; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = (10 + Math.random() * 5.2) * scale;
          spawnParticle(
            x,
            y,
            z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed,
            1.45 + Math.random() * 0.75,
            2.5 + Math.random() * 1.4,
            0.962,
            4.8,
            palette.primary,
            palette.secondary,
            Math.random() > 0.5 ? 1 : 0.25,
            0.095
          );
        }
      } else if (type === 'chrysanthemum') {
        const count = Math.floor(175 * scale);
        for (let i = 0; i < count; i += 1) {
          const u = (i + 0.5) / count;
          const phi = Math.acos(1 - 2 * u);
          const theta = Math.PI * (1 + Math.sqrt(5)) * i + Math.random() * 0.14;
          const speed = (12.5 + Math.random() * 2.8) * scale;
          spawnParticle(
            x,
            y,
            z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed,
            1.9 + Math.random() * 0.7,
            2.2 + Math.random() * 1.2,
            0.955,
            5.6,
            palette.primary,
            palette.secondary,
            0.35,
            0.165
          );
        }
      } else if (type === 'willow') {
        const count = Math.floor(135 * scale);
        for (let i = 0; i < count; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = (7.2 + Math.random() * 6.0) * scale;
          spawnParticle(
            x,
            y,
            z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed + 1.8,
            Math.sin(phi) * Math.sin(theta) * speed,
            2.65 + Math.random() * 1.15,
            2.3 + Math.random() * 1.3,
            0.952,
            6.2,
            0xffd97d,
            0xc8841c,
            0.9,
            0.22
          );
        }
      } else if (type === 'ring') {
        // Tilted 3D Saturn ring
        _tempVec.set((Math.random() - 0.5) * 0.8, 1, (Math.random() - 0.5) * 0.8).normalize();
        _quat.setFromUnitVectors(_up, _tempVec);
        const ringCount = Math.floor(96 * scale);
        for (let i = 0; i < ringCount; i += 1) {
          const a = (i / ringCount) * Math.PI * 2;
          _tempVec.set(Math.cos(a), (Math.random() - 0.5) * 0.08, Math.sin(a)).applyQuaternion(_quat);
          const speed = (13.5 + Math.random() * 1.4) * scale;
          spawnParticle(
            x,
            y,
            z,
            _tempVec.x * speed,
            _tempVec.y * speed,
            _tempVec.z * speed,
            1.65 + Math.random() * 0.45,
            2.8 + Math.random() * 1.0,
            0.96,
            4.2,
            palette.primary,
            palette.secondary,
            0.6,
            0.13
          );
        }
        // Inner pearl core
        for (let i = 0; i < 48; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = (4.5 + Math.random() * 2.5) * scale;
          spawnParticle(
            x,
            y,
            z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed,
            1.3 + Math.random() * 0.5,
            2.6,
            0.958,
            4.5,
            0xfff4d4,
            palette.secondary,
            1.0,
            0.09
          );
        }
      } else if (type === 'crown') {
        const outer = Math.floor(110 * scale);
        const inner = Math.floor(65 * scale);
        for (let i = 0; i < outer; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = (14.2 + Math.random() * 1.6) * scale;
          spawnParticle(
            x,
            y,
            z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed,
            1.85 + Math.random() * 0.5,
            2.7,
            0.958,
            4.9,
            0xffe394,
            0xffffff,
            0.85,
            0.14
          );
        }
        for (let i = 0; i < inner; i += 1) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const speed = (7.2 + Math.random() * 1.4) * scale;
          spawnParticle(
            x,
            y,
            z,
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed,
            1.5 + Math.random() * 0.4,
            2.9,
            0.96,
            4.6,
            palette.primary,
            palette.secondary,
            0.35,
            0.1
          );
        }
      } else {
        // starburst (5-point or 8-point star)
        const rays = Math.random() > 0.5 ? 5 : 8;
        const perRay = Math.floor(20 * scale);
        for (let r = 0; r < rays; r += 1) {
          const angle = (r / rays) * Math.PI * 2;
          for (let j = 1; j <= perRay; j += 1) {
            const frac = j / perRay;
            const speed = (4 + frac * 11.5) * scale;
            const jitter = (Math.random() - 0.5) * 0.65;
            spawnParticle(
              x,
              y,
              z,
              Math.cos(angle) * speed + jitter,
              Math.sin(angle) * speed + jitter,
              (Math.random() - 0.5) * 3.5,
              1.65 + Math.random() * 0.45,
              2.6 + (1 - frac) * 1.1,
              0.96,
              4.2,
              palette.primary,
              palette.secondary,
              0.7,
              0.12
            );
          }
        }
      }
    }

    function launchRocket(targetX: number, targetY: number, targetZ: number, big = false) {
      const types: BurstType[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'crown', 'starburst'];
      const type = types[Math.floor(Math.random() * types.length)];
      const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
      const startX = targetX + (Math.random() - 0.5) * 5;
      const startY = WATER_Y + 0.5;
      const startZ = targetZ;
      const flightTime = 0.9 + Math.random() * 0.35;
      const g = 9.5;
      const vy = (targetY - startY + 0.5 * g * flightTime * flightTime) / flightTime;
      const vx = (targetX - startX) / flightTime;
      const vz = (targetZ - startZ) / flightTime;

      rockets.push({
        x: startX,
        y: startY,
        z: startZ,
        vx,
        vy,
        vz,
        targetY,
        palette,
        type,
        scale: big ? 1.28 : 0.88 + Math.random() * 0.34,
        age: 0,
        maxAge: flightTime,
      });
    }

    // --- 7. Wishing Sky Lanterns ---
    const lanternGroup = new THREE.Group();
    scene.add(lanternGroup);
    const lanternBodyGeo = new THREE.CylinderGeometry(0.46, 0.3, 0.92, 12, 1, false);
    const lanternRimGeo = new THREE.TorusGeometry(0.3, 0.03, 6, 12);
    interface Lantern {
      group: THREE.Group;
      vy: number;
      swayPhase: number;
      swayAmp: number;
      baseX: number;
      life: number;
      maxLife: number;
    }
    const lanterns: Lantern[] = [];

    function releaseLantern(count = 1) {
      for (let i = 0; i < count; i += 1) {
        if (lanterns.length >= MAX_LANTERNS) {
          const old = lanterns.shift();
          if (old) {
            lanternGroup.remove(old.group);
          }
        }
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xffcf70 : 0xffae42,
          transparent: true,
          opacity: 0.92,
        });
        const body = new THREE.Mesh(lanternBodyGeo, bodyMat);
        g.add(body);

        const rimMat = new THREE.MeshBasicMaterial({ color: 0x3b2208 });
        const rim = new THREE.Mesh(lanternRimGeo, rimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = -0.45;
        g.add(rim);

        const haloMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffc864,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const halo = new THREE.Sprite(haloMat);
        halo.scale.set(3.4, 3.4, 1);
        g.add(halo);

        const baseX = (Math.random() - 0.5) * 34;
        const baseZ = -26 + Math.random() * 24;
        g.position.set(baseX, WATER_Y + 2 + i * 1.2, baseZ);
        lanternGroup.add(g);

        lanterns.push({
          group: g,
          vy: 1.55 + Math.random() * 0.9,
          swayPhase: Math.random() * Math.PI * 2,
          swayAmp: 0.8 + Math.random() * 1.1,
          baseX,
          life: 0,
          maxLife: 28 + Math.random() * 10,
        });
      }
    }

    // Seed a couple distant lanterns for poetic warmth
    releaseLantern(4);

    // Trigger initial welcoming pair of bursts so frame 1 is dazzling
    detonate(-13, 14, -22, PALETTES[0], 'crown', 1.12);
    detonate(14, 16, -25, PALETTES[2], 'ring', 1.05);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const burstPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 22);
    const hitPoint = new THREE.Vector3();

    function launchBurstAtScreen(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(burstPlane, hitPoint)) {
        const clampedX = THREE.MathUtils.clamp(hitPoint.x, -34, 34);
        const clampedY = THREE.MathUtils.clamp(hitPoint.y, 1, 28);
        const z = -26 + Math.random() * 12;
        const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
        const types: BurstType[] = ['peony', 'chrysanthemum', 'willow', 'ring', 'crown', 'starburst'];
        const type = types[Math.floor(Math.random() * types.length)];
        detonate(clampedX, clampedY, z, palette, type, 1.08);
      }
    }

    function launchRandom(big = false) {
      const tx = (Math.random() - 0.5) * 44;
      const ty = 7 + Math.random() * 16;
      const tz = -30 + Math.random() * 16;
      launchRocket(tx, ty, tz, big);
    }

    const finaleTimers: number[] = [];
    function triggerFinale() {
      const salvos = 10;
      for (let i = 0; i < salvos; i += 1) {
        const tid = window.setTimeout(() => {
          const x = (i % 2 === 0 ? -1 : 1) * (4 + Math.random() * 18);
          const y = 9 + Math.random() * 15;
          const z = -28 + Math.random() * 12;
          const palette = PALETTES[i % PALETTES.length];
          const type: BurstType = i === salvos - 1 ? 'crown' : (['willow', 'ring', 'chrysanthemum', 'crown', 'peony'] as BurstType[])[i % 5];
          detonate(x, y, z, palette, type, i === salvos - 1 ? 1.45 : 1.15);
          if (i >= salvos - 3) {
            detonate(-x * 0.7, y + 3, z - 4, PALETTES[(i + 2) % PALETTES.length], 'starburst', 1.1);
          }
        }, i * 320);
        finaleTimers.push(tid);
      }
    }

    const controller: FireworksController = {
      launchBurstAtScreen,
      launchRandom,
      triggerFinale,
      releaseLantern,
    };
    onControllerReady?.(controller);

    // Subtle pointer move parallax
    const handlePointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointerTarget.x = (e.clientX / w - 0.5) * 2;
      pointerTarget.y = (e.clientY / h - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(pr);
      starMat.uniforms.uPixelRatio.value = pr;
      pMat.uniforms.uPixelRatio.value = pr;
    };
    window.addEventListener('resize', handleResize);

    // Pre-compile shaders on real GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let launchCooldown = 0.6;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (sync) {
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function stepScene(dt: number) {
      elapsed += dt;
      const rm = reducedMotionRef.current;

      // Damped camera breathing & pointer parallax
      const damp = 1 - Math.exp(-3.2 * dt);
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * damp;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * damp;
      camera.position.x = Math.sin(elapsed * 0.14) * (rm ? 0.2 : 1.4) + pointerCurrent.x * (rm ? 0.4 : 2.8);
      camera.position.y = 2.5 + Math.cos(elapsed * 0.11) * (rm ? 0.1 : 0.6) - pointerCurrent.y * (rm ? 0.25 : 1.4);
      camera.lookAt(0, 8.2, -14);

      skyMat.uniforms.uTime.value = elapsed;
      skyFlashStrength = Math.max(0, skyFlashStrength - dt * 1.4);
      skyMat.uniforms.uFlash.value = skyFlashStrength;
      starMat.uniforms.uTime.value = elapsed;
      waterMat.uniforms.uTime.value = elapsed;
      waterMat.uniforms.uGlowStrength.value = Math.max(0, waterMat.uniforms.uGlowStrength.value - dt * 1.15);

      // Ambient sky dust drift
      const dAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      const dArr = dAttr.array as Float32Array;
      for (let i = 0; i < dustCount; i += 1) {
        dArr[i * 3 + 1] += dustSpeed[i] * dt * (rm ? 0.25 : 0.6);
        dArr[i * 3] += Math.sin(elapsed * 0.4 + i) * dt * 0.25;
        if (dArr[i * 3 + 1] > 36) {
          dArr[i * 3 + 1] = WATER_Y + 0.5;
          dArr[i * 3] = (Math.random() - 0.5) * 90;
        }
      }
      dAttr.needsUpdate = true;

      // Auto-launch rockets based on current intensity mode
      launchCooldown -= dt;
      if (launchCooldown <= 0) {
        const mode = intensityRef.current;
        if (mode === 'finale') {
          launchRandom(true);
          launchRandom(false);
          launchCooldown = rm ? 1.8 : 0.58 + Math.random() * 0.42;
        } else if (mode === 'celebration') {
          launchRandom(Math.random() > 0.72);
          launchCooldown = rm ? 2.4 : 0.95 + Math.random() * 0.75;
        } else {
          launchRandom(false);
          launchCooldown = rm ? 3.2 : 1.7 + Math.random() * 1.1;
        }
      }

      // Update rockets
      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.age += dt;
        r.vy -= 9.5 * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.z += r.vz * dt;

        // Rising rocket ember trail
        if (Math.random() > 0.15) {
          spawnParticle(
            r.x + (Math.random() - 0.5) * 0.2,
            r.y,
            r.z + (Math.random() - 0.5) * 0.2,
            (Math.random() - 0.5) * 1.1,
            -1.5 - Math.random() * 1.2,
            (Math.random() - 0.5) * 1.1,
            0.38 + Math.random() * 0.22,
            1.7,
            0.94,
            2.2,
            0xffe3a0,
            0xb8761a,
            0.4,
            0.05
          );
        }

        if (r.age >= r.maxAge || r.vy <= 1.2) {
          detonate(r.x, r.y, r.z, r.palette, r.type, r.scale);
          rockets.splice(i, 1);
        }
      }

      // Update firework sparks & trails
      for (let i = 0; i < MAX_PARTICLES; i += 1) {
        if (!pActive[i]) continue;
        pLife[i] += dt;
        const ratio = pLife[i] / pMaxLife[i];
        if (ratio >= 1) {
          pActive[i] = 0;
          pAlphas[i] = 0;
          pSizes[i] = 0;
          const t6 = i * 6;
          trailPos[t6] = trailPos[t6 + 1] = trailPos[t6 + 2] = 0;
          trailPos[t6 + 3] = trailPos[t6 + 4] = trailPos[t6 + 5] = 0;
          continue;
        }

        const i3 = i * 3;
        const px = pPositions[i3];
        const py = pPositions[i3 + 1];
        const pz = pPositions[i3 + 2];
        pPrevX[i] = px;
        pPrevY[i] = py;
        pPrevZ[i] = pz;

        const dragFactor = Math.pow(pDrag[i], dt * 60);
        pVelX[i] *= dragFactor;
        pVelY[i] = pVelY[i] * dragFactor - pGravity[i] * dt;
        pVelZ[i] *= dragFactor;

        const nx = px + pVelX[i] * dt;
        const ny = py + pVelY[i] * dt;
        const nz = pz + pVelZ[i] * dt;
        pPositions[i3] = nx;
        pPositions[i3 + 1] = ny;
        pPositions[i3 + 2] = nz;

        // Color transition from primary to secondary over life
        const cr = pR1[i] + (pR2[i] - pR1[i]) * ratio;
        const cg = pG1[i] + (pG2[i] - pG1[i]) * ratio;
        const cb = pB1[i] + (pB2[i] - pB1[i]) * ratio;
        pColors[i3] = cr;
        pColors[i3 + 1] = cg;
        pColors[i3 + 2] = cb;

        // Fade out with subtle strobe sparkle
        let alpha = Math.pow(1 - ratio, 1.35);
        if (pSparkle[i] > 0.5 && ratio > 0.45) {
          alpha *= 0.45 + 0.55 * Math.sin(elapsed * 32 + i * 7.13);
        }
        pAlphas[i] = alpha;
        pSizes[i] = pBaseSize[i] * (1 - ratio * 0.55);

        // Velocity-aligned streak trail
        const tLen = pTrailLen[i];
        const t6 = i * 6;
        trailPos[t6] = nx;
        trailPos[t6 + 1] = ny;
        trailPos[t6 + 2] = nz;
        trailPos[t6 + 3] = nx - pVelX[i] * tLen;
        trailPos[t6 + 4] = ny - pVelY[i] * tLen;
        trailPos[t6 + 5] = nz - pVelZ[i] * tLen;

        trailCol[t6] = cr * alpha * 0.9;
        trailCol[t6 + 1] = cg * alpha * 0.9;
        trailCol[t6 + 2] = cb * alpha * 0.9;
        trailCol[t6 + 3] = cr * alpha * 0.04;
        trailCol[t6 + 4] = cg * alpha * 0.04;
        trailCol[t6 + 5] = cb * alpha * 0.04;
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      tPosAttr.needsUpdate = true;
      tColAttr.needsUpdate = true;

      // Update flash sprites
      for (let i = 0; i < MAX_FLASHES; i += 1) {
        const f = flashes[i];
        if (!f.sprite.visible) continue;
        f.life += dt;
        const r = f.life / f.maxLife;
        if (r >= 1) {
          f.sprite.visible = false;
          continue;
        }
        const s = f.baseScale * (0.85 + r * 0.65);
        f.sprite.scale.set(s, s, 1);
        (f.sprite.material as THREE.SpriteMaterial).opacity = Math.pow(1 - r, 2.2) * 0.85;
      }

      // Update floating wishing lanterns
      for (let i = lanterns.length - 1; i >= 0; i -= 1) {
        const l = lanterns[i];
        l.life += dt;
        l.group.position.y += l.vy * dt;
        l.group.position.x = l.baseX + Math.sin(elapsed * 0.65 + l.swayPhase) * l.swayAmp;
        l.group.rotation.z = Math.sin(elapsed * 0.8 + l.swayPhase) * 0.06;
        if (l.life >= l.maxLife || l.group.position.y > 46) {
          lanternGroup.remove(l.group);
          lanterns.splice(i, 1);
        }
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      stepScene(dt);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      finaleTimers.forEach((tid) => clearTimeout(tid));
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      onControllerReady?.(null);

      skyGeo.dispose();
      skyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      glowTex.dispose();
      skylineTex.dispose();
      skylineGeo.dispose();
      skylineMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      lanternBodyGeo.dispose();
      lanternRimGeo.dispose();
      flashes.forEach((f) => f.sprite.material.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onControllerReady]);

  if (webglFallback) {
    return (
      <div
        className="fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 50% 25%, #16224a 0%, #070d20 55%, #02040a 100%)',
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 z-0 select-none"
      aria-hidden="true"
    />
  );
}
