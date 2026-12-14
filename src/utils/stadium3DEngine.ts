import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { NFLTeam, RoutePoint } from '../types/game';
import stadiumCrowdUrl from '../assets/images/stadium_crowd_stands_1797177000356.jpg';
import grassTurfUrl from '../assets/images/grass_turf_closeup_1797177003046.jpg';
import brandLogoUrl from '../assets/images/football_imperialism_logo_1797259637867.jpg';

let cachedBrandLogoImg: HTMLImageElement | null = null;
const brandLogoListeners: Array<(img: HTMLImageElement) => void> = [];
function getBrandLogoImage(onReady?: (img: HTMLImageElement) => void): HTMLImageElement | null {
  if (cachedBrandLogoImg && cachedBrandLogoImg.complete && cachedBrandLogoImg.naturalWidth > 0) {
    return cachedBrandLogoImg;
  }
  if (onReady) brandLogoListeners.push(onReady);
  if (!cachedBrandLogoImg && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const list = brandLogoListeners.splice(0, brandLogoListeners.length);
      for (const cb of list) cb(img);
    };
    img.src = brandLogoUrl;
    cachedBrandLogoImg = img;
  }
  return null;
}

export type CameraMode3D = 'BEHIND_QB' | 'BROADCAST';

export interface Player3DSnapshot {
  id: string;
  side: 'OFF' | 'DEF';
  role: 'QB' | 'RB' | 'OL' | 'WR1' | 'WR2' | 'TE' | 'DL' | 'LB' | 'DB';
  jersey: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  route?: RoutePoint[];
  routeOriginX: number;
  routeOriginY: number;
  stunTimer: number;
  diveTimer: number;
  jukeTimer: number;
  spinTimer?: number;
  stiffArmTimer?: number;
  catchGraceTimer?: number;
  offDiveTimer?: number;
  slideTimer?: number;
  hitStickTimer?: number;
  swatTimer?: number;
  isUserControlled: boolean;
  receiverKey?: '1' | '2' | '3' | '4';
}

export interface Ball3DSnapshot {
  x: number;
  y: number;
  z: number;
  carrierId: string | null;
  inAir: boolean;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  flightTime: number;
  elapsed: number;
}

export interface Particle3DSnapshot {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface Field3DFrameState {
  phase: 'PRE_SNAP' | 'LIVE' | 'PLAY_OVER' | 'PAT_CHOICE' | 'KICK_METER' | 'GAME_OVER';
  possession: 'PLAYER' | 'OPPONENT';
  losX: number;
  firstDownX: number;
  players: Player3DSnapshot[];
  ball: Ball3DSnapshot;
  particles: Particle3DSnapshot[];
  playerScore: number;
  opponentScore: number;
  quarter: number;
  clockSeconds: number;
  isIntReturn?: boolean;
}

const FIELD_WIDTH = 53.3;
const HALF_FIELD_W = FIELD_WIDTH / 2; // 26.65
const MAX_PARTICLES = 96;
const MAX_SKID_MARKS = 96;
const MAX_ROUTE_RIBBONS = 4;
const MAX_ROUTE_SEGS = 6;

const HUMAN_SKIN_TONES = [
  '#5c3824',
  '#6f442c',
  '#845338',
  '#9c6a4b',
  '#b98562',
  '#d19f7d',
  '#dfba9b',
];

const TURF_PELLET_COLORS = [0x1b211a, 0x263321, 0x3a372c, 0x161916];

// Live NFL Broadcast Camera Lens Grading + Subtle Telephoto Vignette + Micro Film Grain
const BroadcastLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Natural Sunday Night Football exposure + subtle broadcast contrast
      col *= 0.94;
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.16);
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += vec3(0.005, 0.003, -0.003) * smoothstep(0.5, 0.95, lum);
      col += vec3(-0.004, 0.000, 0.006) * (1.0 - smoothstep(0.0, 0.45, lum));

      // Subtle 400mm telephoto broadcast camera optical vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.56;
      col *= clamp(vig, 0.68, 1.0);

      // Ultra-fine live camera sensor grain to eliminate flat CG smoothness
      float grain = (hash12(vUv * 950.0 + fract(uTime * 13.7)) - 0.5) * 0.018;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};

// Pre-allocated scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return isSoft;
  } catch {
    return false;
  }
}

function toWorldX(physX: number): number {
  return physX - 60;
}

function toWorldZ(physY: number): number {
  return physY - HALF_FIELD_W;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#05070c');
  grad.addColorStop(0.32, '#0b1019');
  grad.addColorStop(0.49, '#17202e');
  grad.addColorStop(0.55, '#272f3d');
  grad.addColorStop(0.64, '#11161f');
  grad.addColorStop(1.0, '#06080d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle realistic night cloud wisps illuminated by stadium skyglow
  ctx.fillStyle = 'rgba(195, 205, 222, 0.045)';
  for (let i = 0; i < 48; i++) {
    const cx = (i * 137) % 512;
    const cy = 95 + ((i * 43) % 150);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52 + (i % 38), 10 + (i % 9), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFloodlightGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255, 253, 246, 0.96)');
  grad.addColorStop(0.14, 'rgba(255, 246, 226, 0.62)');
  grad.addColorStop(0.42, 'rgba(210, 224, 245, 0.16)');
  grad.addColorStop(1.0, 'rgba(120, 145, 190, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVolumetricBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255, 250, 236, 0.55)');
  grad.addColorStop(0.28, 'rgba(225, 235, 250, 0.16)');
  grad.addColorStop(0.75, 'rgba(200, 218, 242, 0.04)');
  grad.addColorStop(1.0, 'rgba(200, 218, 242, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(4, 8, 4, 0.62)');
  grad.addColorStop(0.48, 'rgba(4, 8, 4, 0.34)');
  grad.addColorStop(0.82, 'rgba(4, 8, 4, 0.09)');
  grad.addColorStop(1.0, 'rgba(4, 8, 4, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createTurfSkidTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 64);

  // Dark churned soil & bruised grass streak where cleats/pads skidded through turf
  const grad = ctx.createRadialGradient(64, 32, 6, 64, 32, 58);
  grad.addColorStop(0.0, 'rgba(30, 24, 15, 0.72)');
  grad.addColorStop(0.5, 'rgba(34, 31, 18, 0.45)');
  grad.addColorStop(0.82, 'rgba(22, 32, 16, 0.16)');
  grad.addColorStop(1.0, 'rgba(22, 32, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(64, 32, 58, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dual cleat-drag ruts & scattered dark crumb-rubber flecks
  ctx.fillStyle = 'rgba(18, 14, 9, 0.55)';
  ctx.fillRect(14, 21, 96, 4);
  ctx.fillRect(18, 37, 92, 4);
  for (let i = 0; i < 42; i++) {
    const px = 14 + ((i * 37) % 100);
    const py = 14 + ((i * 23) % 36);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 62, 26, 0.48)' : 'rgba(16, 13, 9, 0.62)';
    ctx.fillRect(px, py, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFabricBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  // Athletic mesh micro-perforation & weave bump
  for (let y = 0; y < 128; y += 3) {
    for (let x = 0; x < 128; x += 3) {
      ctx.fillStyle = (x + y) % 6 === 0 ? '#5c5c5c' : '#9c9c9c';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function createHumanFaceTexture(skinHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle realistic facial shadow shading (brow ridge, cheekbones, jaw)
  const faceShade = ctx.createLinearGradient(0, 20, 0, 118);
  faceShade.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  faceShade.addColorStop(0.45, 'rgba(255,255,255,0.06)');
  faceShade.addColorStop(1.0, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = faceShade;
  ctx.fillRect(0, 0, 128, 128);

  // Face front on sphere UV sits around u = 0.25 -> x = 32 (facing +X!)
  const fx = 32;

  // Brows
  ctx.fillStyle = 'rgba(20, 14, 10, 0.72)';
  ctx.fillRect(fx - 13, 46, 9, 2.5);
  ctx.fillRect(fx + 4, 46, 9, 2.5);

  // Eyes (natural sclera + dark irises)
  ctx.fillStyle = '#e8e6e1';
  ctx.fillRect(fx - 12, 52, 7, 3.5);
  ctx.fillRect(fx + 5, 52, 7, 3.5);
  ctx.fillStyle = '#1b1410';
  ctx.fillRect(fx - 10, 52, 3.5, 3.5);
  ctx.fillRect(fx + 7, 52, 3.5, 3.5);

  // Authentic NFL dark eye-black grease strips beneath the eyes!
  ctx.fillStyle = 'rgba(12, 12, 14, 0.78)';
  ctx.fillRect(fx - 13, 58, 9, 3.2);
  ctx.fillRect(fx + 4, 58, 9, 3.2);

  // Subtle nose bridge shadow & mouth line
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(fx - 1.5, 54, 3, 12);
  ctx.fillStyle = 'rgba(40, 18, 14, 0.55)';
  ctx.fillRect(fx - 6, 74, 12, 2.5);

  // Crisp white NFL chinstrap cup wrapping across the chin & jaw!
  ctx.fillStyle = '#e8ece9';
  ctx.beginPath();
  ctx.ellipse(fx, 88, 11, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(fx - 10, 86);
  ctx.lineTo(fx - 26, 72);
  ctx.moveTo(fx + 10, 86);
  ctx.lineTo(fx + 26, 72);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFieldMarkingsOverlayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const W = canvas.width;
  const H = canvas.height;
  const pxPerYardX = W / 100;
  const pxPerYardY = H / FIELD_WIDTH;

  ctx.clearRect(0, 0, W, H);

  // Subtle translucent mowed-direction turf bands so real underlying grass blades show through!
  for (let yd = 0; yd < 100; yd += 5) {
    const isEven = (yd / 5) % 2 === 0;
    ctx.fillStyle = isEven ? 'rgba(10, 24, 8, 0.16)' : 'rgba(215, 235, 195, 0.08)';
    ctx.fillRect(yd * pxPerYardX, 0, 5 * pxPerYardX + 1, H);
  }

  // Subtle realistic middle-of-field foot-traffic & soil patina
  const wearGrad = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.7);
  wearGrad.addColorStop(0, 'rgba(72, 62, 42, 0.0)');
  wearGrad.addColorStop(0.5, 'rgba(72, 62, 42, 0.16)');
  wearGrad.addColorStop(1, 'rgba(72, 62, 42, 0.0)');
  ctx.fillStyle = wearGrad;
  ctx.fillRect(0, H * 0.3, W, H * 0.4);

  // Crisp realistic chalk-white NFL sidelines
  ctx.fillStyle = 'rgba(235, 239, 235, 0.9)';
  ctx.fillRect(0, 0, W, 22);
  ctx.fillRect(0, H - 22, W, 22);

  // Yard lines every 5 yards
  for (let yd = 0; yd <= 100; yd += 5) {
    const x = yd * pxPerYardX;
    const isGoal = yd === 0 || yd === 100;
    const isMid = yd === 50;
    ctx.fillStyle = isGoal ? 'rgba(240, 244, 240, 0.94)' : 'rgba(234, 238, 234, 0.82)';
    const lw = isGoal ? 11 : isMid ? 6 : 3.4;
    ctx.fillRect(x - lw / 2, 20, lw, H - 40);
  }

  // 1-yard hash marks
  ctx.fillStyle = 'rgba(234, 238, 234, 0.78)';
  const topHashY = H * 0.38;
  const botHashY = H * 0.62;
  for (let yd = 1; yd < 100; yd++) {
    if (yd % 5 === 0) continue;
    const x = yd * pxPerYardX;
    ctx.fillRect(x - 1.2, 26, 2.4, 15);
    ctx.fillRect(x - 1.2, H - 41, 2.4, 15);
    ctx.fillRect(x - 1.2, topHashY - 7, 2.4, 14);
    ctx.fillRect(x - 1.2, botHashY - 7, 2.4, 14);
  }

  // Authentic NFL Yard Numbers + Directional Arrows
  ctx.fillStyle = 'rgba(238, 242, 238, 0.86)';
  ctx.font = '800 60px "Barlow Condensed", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let yd = 10; yd <= 90; yd += 10) {
    const displayNum = yd <= 50 ? yd : 100 - yd;
    const x = yd * pxPerYardX;
    const label = `${Math.floor(displayNum / 10)} ${displayNum % 10}`;

    ctx.save();
    ctx.translate(x, H - 9 * pxPerYardY);
    ctx.fillText(label, 0, 0);
    if (yd !== 50) {
      const dir = yd < 50 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(dir * 52, 0);
      ctx.lineTo(dir * 38, -8);
      ctx.lineTo(dir * 38, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(x, 9 * pxPerYardY);
    ctx.rotate(Math.PI);
    ctx.fillText(label, 0, 0);
    if (yd !== 50) {
      const dir = yd < 50 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(dir * 52, 0);
      ctx.lineTo(dir * 38, -8);
      ctx.lineTo(dir * 38, 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createEndzonePaintOverlayTexture(
  team: NFLTeam,
  facingRight: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 1024);

  // Semi-transparent field paint so real photographic Bermuda grass texture shows right through!
  ctx.fillStyle = team.primaryColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = 'rgba(238, 242, 238, 0.92)';
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, canvas.width - 22, canvas.height - 22);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(facingRight ? Math.PI / 2 : -Math.PI / 2);
  ctx.font = '900 130px "Barlow Condensed", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(238, 242, 238, 0.88)';
  ctx.strokeText(team.name.toUpperCase(), 0, 0);
  ctx.fillStyle = team.secondaryColor === team.primaryColor ? '#141820' : team.secondaryColor;
  ctx.globalAlpha = 0.9;
  ctx.fillText(team.name.toUpperCase(), 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMidfieldLogoTexture(team: NFLTeam, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);
  ctx.beginPath();
  ctx.arc(256, 256, 220, 0, Math.PI * 2);
  ctx.fillStyle = team.primaryColor;
  ctx.globalAlpha = 0.7;
  ctx.fill();
  ctx.globalAlpha = 0.86;
  ctx.lineWidth = 18;
  ctx.strokeStyle = team.secondaryColor;
  ctx.stroke();

  ctx.fillStyle = 'rgba(238, 242, 238, 0.92)';
  ctx.font = '900 152px "Barlow Condensed", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.abbr, 256, 262);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createRibbonBoardTexture(playerTeam: NFLTeam, opponentTeam: NFLTeam): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  const drawRibbon = (logoImg: HTMLImageElement | null) => {
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, 1024, 64);

    const segments = [
      { bg: playerTeam.primaryColor, fg: '#F8FAFC', text: `${playerTeam.city.toUpperCase()} ${playerTeam.name.toUpperCase()}`, brand: false },
      { bg: '#0B111B', fg: '#FACC15', text: 'FOOTBALL IMPERIALISM', brand: true },
      { bg: opponentTeam.primaryColor, fg: '#F8FAFC', text: `${opponentTeam.city.toUpperCase()} ${opponentTeam.name.toUpperCase()}`, brand: false },
      { bg: '#0B111B', fg: '#E2E8F0', text: 'FOOTBALL IMPERIALISM', brand: true },
    ];

    const segW = 256;
    ctx.font = '800 20px "Barlow Condensed", "Impact", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      ctx.fillStyle = seg.bg;
      ctx.globalAlpha = seg.brand ? 0.96 : 0.78;
      ctx.fillRect(i * segW + 2, 6, segW - 4, 52);
      ctx.globalAlpha = 1;
      if (seg.brand && logoImg) {
        ctx.drawImage(logoImg, i * segW + 10, 10, 44, 44);
        ctx.fillStyle = seg.fg;
        ctx.fillText(seg.text, i * segW + 148, 33);
      } else {
        ctx.fillStyle = seg.fg;
        ctx.fillText(seg.text, i * segW + segW / 2, 33);
      }
    }
  };

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);

  const existingLogo = getBrandLogoImage((img) => {
    drawRibbon(img);
    tex.needsUpdate = true;
  });
  drawRibbon(existingLogo);
  tex.needsUpdate = true;
  return tex;
}

function createMaddenUserRingTexture(isOffense: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const primary = isOffense ? 'rgba(234, 198, 78, 0.85)' : 'rgba(96, 175, 240, 0.85)';
  const soft = isOffense ? 'rgba(234, 198, 78, 0.12)' : 'rgba(96, 175, 240, 0.12)';

  const grad = ctx.createRadialGradient(128, 128, 42, 128, 128, 108);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.75, soft);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = primary;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const arcs: [number, number][] = [
    [-0.25, 0.95],
    [1.3, 2.55],
    [2.9, 4.15],
    [4.5, 5.65],
  ];
  for (const [a0, a1] of arcs) {
    ctx.beginPath();
    ctx.arc(128, 128, 86, a0, a1);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(232, 128);
  ctx.lineTo(204, 110);
  ctx.lineTo(211, 128);
  ctx.lineTo(204, 146);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFootballTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#62280f';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = 'rgba(24,8,2,0.28)';
  for (let i = 0; i < 900; i++) {
    ctx.fillRect((i * 53) % 256, (i * 29) % 128, 2, 2);
  }

  ctx.fillStyle = '#e8ece9';
  ctx.fillRect(36, 0, 7, 128);
  ctx.fillRect(213, 0, 7, 128);

  ctx.fillStyle = '#eff2ef';
  ctx.fillRect(92, 60, 72, 5);
  for (let x = 98; x <= 158; x += 12) {
    ctx.fillRect(x, 49, 4, 26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createReceiverBadgeTexture(key: '1' | '2' | '3' | '4'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const accent =
    key === '1'
      ? '#dc2626'
      : key === '2'
        ? '#2563eb'
        : key === '3'
          ? '#d97706'
          : '#059669';

  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.arc(64, 66, 40, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fill();

  const bodyGrad = ctx.createLinearGradient(0, 24, 0, 104);
  bodyGrad.addColorStop(0, '#222a38');
  bodyGrad.addColorStop(1, '#090d14');
  ctx.beginPath();
  ctx.arc(64, 64, 38, 0, Math.PI * 2);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 48px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(key, 64, 67);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createJerseyFabricTexture(
  num: number,
  bgColor: string,
  textColor: string,
  accentColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 128);

  // Fine Nike Vapor jersey mesh texture & torso crease shading
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 14; y < 112; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }
  const shadeGrad = ctx.createLinearGradient(0, 0, 0, 128);
  shadeGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
  shadeGrad.addColorStop(0.55, 'rgba(0,0,0,0.0)');
  shadeGrad.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillStyle = '#0e131b';
  ctx.fillRect(0, 116, 256, 12);

  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(0, 11, 5, 105);
  ctx.fillRect(126, 11, 4, 105);
  ctx.fillRect(251, 11, 5, 105);

  ctx.font = '900 62px "Barlow Condensed", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = 'rgba(0,0,0,0.36)';

  ctx.strokeText(String(num), 64, 62);
  ctx.fillStyle = textColor;
  ctx.fillText(String(num), 64, 62);

  ctx.strokeText(String(num), 192, 62);
  ctx.fillText(String(num), 192, 62);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHumanTorsoGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.185, 0.02),
    new THREE.Vector2(0.195, 0.14),
    new THREE.Vector2(0.225, 0.30),
    new THREE.Vector2(0.265, 0.48),
    new THREE.Vector2(0.275, 0.58),
    new THREE.Vector2(0.175, 0.63),
    new THREE.Vector2(0.01, 0.64),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(0.82, 1.0, 1.15);
  geo.computeVertexNormals();
  return geo;
}

function createProFootballGeometry(length: number, radius: number, segments = 20): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = (t - 0.5) * length;
    const s = Math.sin(t * Math.PI);
    const r = Math.max(0.002, radius * Math.pow(s, 0.78));
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createSidelinePersonGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.17, 0.05),
    new THREE.Vector2(0.19, 0.85),
    new THREE.Vector2(0.24, 1.38),
    new THREE.Vector2(0.14, 1.52),
    new THREE.Vector2(0.09, 1.60),
    new THREE.Vector2(0.14, 1.72),
    new THREE.Vector2(0.14, 1.86),
    new THREE.Vector2(0.07, 1.96),
    new THREE.Vector2(0.01, 1.99),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function createScoreboardCanvasTexture(
  playerTeam: NFLTeam,
  opponentTeam: NFLTeam,
  playerScore: number,
  opponentScore: number,
  quarter: number,
  clockSeconds: number
): { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const existingLogo = getBrandLogoImage(() => {
    drawScoreboard(canvas, playerTeam, opponentTeam, playerScore, opponentScore, quarter, clockSeconds);
    tex.needsUpdate = true;
  });
  void existingLogo;
  drawScoreboard(canvas, playerTeam, opponentTeam, playerScore, opponentScore, quarter, clockSeconds);
  tex.needsUpdate = true;
  return { canvas, tex };
}

function drawScoreboard(
  canvas: HTMLCanvasElement,
  playerTeam: NFLTeam,
  opponentTeam: NFLTeam,
  playerScore: number,
  opponentScore: number,
  quarter: number,
  clockSeconds: number
) {
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#06090f';
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 504, 184);

  ctx.fillStyle = playerTeam.primaryColor;
  ctx.fillRect(16, 20, 178, 152);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(playerTeam.abbr, 105, 62);
  ctx.font = '900 72px "JetBrains Mono", monospace';
  ctx.fillText(String(playerScore), 105, 142);

  ctx.fillStyle = opponentTeam.primaryColor;
  ctx.fillRect(318, 20, 178, 152);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 34px "Barlow Condensed", sans-serif';
  ctx.fillText(opponentTeam.abbr, 407, 62);
  ctx.font = '900 72px "JetBrains Mono", monospace';
  ctx.fillText(String(opponentScore), 407, 142);

  const logoImg = getBrandLogoImage();
  if (logoImg) {
    ctx.drawImage(logoImg, 224, 14, 64, 64);
  }

  ctx.fillStyle = '#eab308';
  ctx.font = '900 28px "Barlow Condensed", sans-serif';
  ctx.fillText(quarter <= 4 ? `Q${quarter}` : 'OT', 256, logoImg ? 108 : 72);

  const s = Math.max(0, Math.ceil(clockSeconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  const clk = `${mins}:${rem.toString().padStart(2, '0')}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 34px "JetBrains Mono", monospace';
  ctx.fillText(clk, 256, logoImg ? 156 : 134);
}

interface HumanPlayerRig3D {
  root: THREE.Group;
  bodyRoot: THREE.Group;
  upperBody: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  carriedBall: THREE.Mesh;
  visorMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  userRingMesh: THREE.Mesh;
  auraRing: THREE.Mesh;
  badgeSprite: THREE.Sprite;
  torsoMat: THREE.MeshStandardMaterial;
  shouldersMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshPhysicalMaterial;
  helmetStripeMat: THREE.MeshStandardMaterial;
  userRingMat: THREE.MeshBasicMaterial;
  auraRingMat: THREE.MeshBasicMaterial;
  stridePhase: number;
  facingAngle: number;
  lastSkidX: number;
  lastSkidZ: number;
  lastStyleKey: string;
  numberTex: THREE.CanvasTexture | null;
}

interface RouteRibbon3D {
  mesh: THREE.Mesh;
  posAttr: THREE.BufferAttribute;
  arrowMesh: THREE.Mesh;
}

export class Stadium3DEngine {
  public readonly isSoftwareGl: boolean;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private broadcastPass: ShaderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private playerTeam: NFLTeam;
  private opponentTeam: NFLTeam;
  private cameraMode: CameraMode3D = 'BEHIND_QB';

  private keyLight: THREE.DirectionalLight;
  private stadiumCheerFlashLight: THREE.PointLight;

  private leftEndzoneMat!: THREE.MeshStandardMaterial;
  private rightEndzoneMat!: THREE.MeshStandardMaterial;
  private midfieldLogoMat!: THREE.MeshBasicMaterial;
  private lastPossessionPainted: 'PLAYER' | 'OPPONENT' | null = null;
  private ribbonBoardTex!: THREE.CanvasTexture;

  private scoreboardCanvas!: HTMLCanvasElement;
  private scoreboardTex!: THREE.CanvasTexture;
  private lastScoreboardKey = '';

  private losStrip!: THREE.Mesh;
  private firstDownStrip!: THREE.Mesh;
  private downBoxGroup!: THREE.Group;
  private firstDownChainGroup!: THREE.Group;
  private passTargetOuter!: THREE.Mesh;
  private passTargetInner!: THREE.Mesh;

  private routeRibbons: RouteRibbon3D[] = [];

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private sharedTextures: THREE.Texture[] = [];
  private badgeTextures: Record<'1' | '2' | '3' | '4', THREE.CanvasTexture>;
  private userRingOffTex: THREE.CanvasTexture;
  private userRingDefTex: THREE.CanvasTexture;
  private faceTextures: THREE.CanvasTexture[] = [];
  private fabricBumpTex: THREE.CanvasTexture;
  private contactShadowTex: THREE.CanvasTexture;

  private playerRigs: Map<string, HumanPlayerRig3D> = new Map();
  private rigPool: HumanPlayerRig3D[] = [];

  private flyingBall!: THREE.Mesh;
  private flyingBallShadow!: THREE.Mesh;
  private spiralAngle = 0;

  private particleMesh!: THREE.InstancedMesh;
  private skidMesh!: THREE.InstancedMesh;
  private skidWriteIdx = 0;
  private skidCount = 0;
  private crowdCheerTimer = 0;

  private camPos = new THREE.Vector3(-40, 8.1, 0);
  private camLook = new THREE.Vector3(-10, 1.8, 0);
  private camOrbitAngle = 0;
  private camInitialized = false;
  private lastFrameTime = performance.now();
  private elapsedSec = 0;
  private disposed = false;

  constructor(container: HTMLElement, playerTeam: NFLTeam, opponentTeam: NFLTeam) {
    this.container = container;
    this.playerTeam = playerTeam;
    this.opponentTeam = opponentTeam;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(320, container.clientWidth || 1120);
    const height = Math.max(240, container.clientHeight || 540);

    // 1. Renderer — Broadcast-realistic Filmic tone mapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.76;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Realistic Night Stadium Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06090f);
    this.scene.fog = new THREE.FogExp2(0x0c111a, 0.0022);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.28;
    pmrem.dispose();

    // 3. Camera (48° natural live TV Madden behind-center telephoto feel)
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 360);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // 4. Multi-Source Real Stadium Halide Lighting Rig + Grass Bounce Hemisphere
    const hemi = new THREE.HemisphereLight(0x7c93b2, 0x1b2b18, 0.42);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
    this.keyLight.position.set(16, 48, 26);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 10;
      this.keyLight.shadow.camera.far = 140;
      this.keyLight.shadow.camera.left = -36;
      this.keyLight.shadow.camera.right = 36;
      this.keyLight.shadow.camera.top = 34;
      this.keyLight.shadow.camera.bottom = -34;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x9fb8d8, 0.48);
    rimLight.position.set(-28, 34, -34);
    this.scene.add(rimLight);

    // Subtle stadium celebration strobe pulse on touchdowns
    this.stadiumCheerFlashLight = new THREE.PointLight(0xfff7e6, 0, 140);
    this.stadiumCheerFlashLight.position.set(50, 26, 0);
    this.scene.add(this.stadiumCheerFlashLight);

    // 5. Shared Procedural & Photographic Maps
    this.badgeTextures = {
      '1': createReceiverBadgeTexture('1'),
      '2': createReceiverBadgeTexture('2'),
      '3': createReceiverBadgeTexture('3'),
      '4': createReceiverBadgeTexture('4'),
    };
    this.userRingOffTex = createMaddenUserRingTexture(true);
    this.userRingDefTex = createMaddenUserRingTexture(false);
    this.fabricBumpTex = createFabricBumpTexture();
    this.contactShadowTex = createSoftContactShadowTexture();
    this.faceTextures = HUMAN_SKIN_TONES.map((hex) => createHumanFaceTexture(hex));

    this.sharedTextures.push(
      this.badgeTextures['1'],
      this.badgeTextures['2'],
      this.badgeTextures['3'],
      this.badgeTextures['4'],
      this.userRingOffTex,
      this.userRingDefTex,
      this.fabricBumpTex,
      this.contactShadowTex,
      ...this.faceTextures
    );

    // 6. Build Photorealistic Stadium, Turf, Volumetric Beams, Sidelines & Human Players
    this.buildSkyAndPhotorealisticField();
    this.buildGoalposts();
    this.buildPhotorealisticStadiumBowl();
    this.buildLightTowersAndScoreboards();
    this.buildBroadcastOverlays();
    this.buildBallAndParticles();
    this.buildHumanPlayerRigPool();

    this.updatePossessionPaint('PLAYER');

    // 7. Broadcast Camera Post-Processing Pipeline (GPU only — bypassed cleanly on Software WebGL!)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.09, // subtle floodlight-only halation without washing out field or uniforms
        0.38,
        0.98
      );
      this.composer.addPass(this.bloomPass);

      this.broadcastPass = new ShaderPass(BroadcastLensShader);
      this.composer.addPass(this.broadcastPass);

      this.composer.addPass(new OutputPass());
    }

    // 8. Resize Observer
    this.resizeObserver = new ResizeObserver((entries) => {
      if (this.disposed) return;
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(240, Math.floor(entry.contentRect.height));
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
        if (this.composer) this.composer.setSize(w, h);
        if (this.bloomPass) this.bloomPass.resolution.set(w, h);
      }
    });
    this.resizeObserver.observe(container);
  }

  public setCameraMode(mode: CameraMode3D) {
    this.cameraMode = mode;
    const targetFov = mode === 'BEHIND_QB' ? 48 : 40;
    if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public getCameraMode(): CameraMode3D {
    return this.cameraMode;
  }

  public triggerCrowdCheer(duration = 2.4) {
    this.crowdCheerTimer = Math.max(this.crowdCheerTimer, duration);
  }

  public scheduleNextFrame(cb: (now: number) => void): () => void {
    let cancelled = false;
    let rafId = 0;
    let timerId = 0;

    if (!this.isSoftwareGl) {
      rafId = requestAnimationFrame((now) => {
        if (!cancelled) cb(now);
      });
      return () => {
        cancelled = true;
        cancelAnimationFrame(rafId);
      };
    }

    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      timerId = window.setTimeout(() => {
        if (!cancelled) cb(performance.now());
      }, 65);
      return () => {
        cancelled = true;
        clearTimeout(timerId);
      };
    }
    gl.flush();
    const poll = () => {
      if (cancelled) {
        gl.deleteSync(sync);
        return;
      }
      if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) {
        gl.deleteSync(sync);
        timerId = window.setTimeout(() => {
          if (!cancelled) cb(performance.now());
        }, 45);
      } else {
        timerId = window.setTimeout(poll, 8);
      }
    };
    timerId = window.setTimeout(poll, 0);
    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }

  public pickReceiverAtClientPoint(
    clientX: number,
    clientY: number,
    receivers: Player3DSnapshot[]
  ): '1' | '2' | '3' | '4' | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const clickX = clientX - rect.left;
    const clickY = clientY - rect.top;

    let bestKey: '1' | '2' | '3' | '4' | null = null;
    let bestPxDist = 82;

    for (const r of receivers) {
      if (!r.receiverKey) continue;
      for (const yOffset of [1.25, 2.8]) {
        _v1.set(toWorldX(r.x), yOffset, toWorldZ(r.y));
        _v1.project(this.camera);
        if (_v1.z > 1 || _v1.z < -1) continue;
        const sx = (_v1.x * 0.5 + 0.5) * rect.width;
        const sy = (-_v1.y * 0.5 + 0.5) * rect.height;
        const d = Math.hypot(sx - clickX, sy - clickY);
        if (d < bestPxDist) {
          bestPxDist = d;
          bestKey = r.receiverKey;
        }
      }
    }
    return bestKey;
  }

  private buildSkyAndPhotorealisticField() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const loader = new THREE.TextureLoader();

    // Realistic night sky dome
    const skyTex = createSkyDomeTexture();
    this.sharedTextures.push(skyTex);
    const skyGeo = new THREE.SphereGeometry(240, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));
    this.sharedGeos.push(skyGeo);
    this.sharedMats.push(skyMat);

    // Load Real Photographic Seamless Bermuda Grass Texture!
    const photoGrassTex = loader.load(grassTurfUrl);
    photoGrassTex.colorSpace = THREE.SRGBColorSpace;
    photoGrassTex.wrapS = THREE.RepeatWrapping;
    photoGrassTex.wrapT = THREE.RepeatWrapping;
    photoGrassTex.repeat.set(30, 18);
    photoGrassTex.anisotropy = maxAniso;
    this.sharedTextures.push(photoGrassTex);

    // Entire stadium floor covered in real photographic grass blades (with micro-blade bump!)
    const fullTurfGeo = new THREE.PlaneGeometry(176, 108);
    const fullTurfMat = new THREE.MeshStandardMaterial({
      map: photoGrassTex,
      bumpMap: photoGrassTex,
      bumpScale: 0.16,
      color: 0x6c8269, // rich natural night Bermuda grass tone
      roughness: 0.95,
      metalness: 0.0,
    });
    const fullTurf = new THREE.Mesh(fullTurfGeo, fullTurfMat);
    fullTurf.rotation.x = -Math.PI / 2;
    fullTurf.position.set(0, 0, 0);
    fullTurf.receiveShadow = !this.isSoftwareGl;
    this.scene.add(fullTurf);
    this.sharedGeos.push(fullTurfGeo);
    this.sharedMats.push(fullTurfMat);

    // Transparent chalk-white NFL markings + mowed directional stripe overlay right over the real grass!
    const markingsTex = createFieldMarkingsOverlayTexture(maxAniso);
    this.sharedTextures.push(markingsTex);
    const markingsGeo = new THREE.PlaneGeometry(100, FIELD_WIDTH);
    const markingsMat = new THREE.MeshStandardMaterial({
      map: markingsTex,
      transparent: true,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const markingsMesh = new THREE.Mesh(markingsGeo, markingsMat);
    markingsMesh.rotation.x = -Math.PI / 2;
    markingsMesh.position.set(0, 0.012, 0);
    markingsMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(markingsMesh);
    this.sharedGeos.push(markingsGeo);
    this.sharedMats.push(markingsMat);

    // Semi-transparent Painted Team End Zones (real grass blades peek through!)
    const ezGeo = new THREE.PlaneGeometry(10, FIELD_WIDTH);
    this.leftEndzoneMat = new THREE.MeshStandardMaterial({
      transparent: true,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.rightEndzoneMat = new THREE.MeshStandardMaterial({
      transparent: true,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const leftEz = new THREE.Mesh(ezGeo, this.leftEndzoneMat);
    leftEz.rotation.x = -Math.PI / 2;
    leftEz.position.set(-55, 0.015, 0);
    leftEz.receiveShadow = !this.isSoftwareGl;
    this.scene.add(leftEz);

    const rightEz = new THREE.Mesh(ezGeo, this.rightEndzoneMat);
    rightEz.rotation.x = -Math.PI / 2;
    rightEz.position.set(55, 0.015, 0);
    rightEz.receiveShadow = !this.isSoftwareGl;
    this.scene.add(rightEz);
    this.sharedGeos.push(ezGeo);
    this.sharedMats.push(this.leftEndzoneMat, this.rightEndzoneMat);

    // Midfield emblem painted onto grass
    const logoGeo = new THREE.CircleGeometry(5.6, 40);
    this.midfieldLogoMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const logoMesh = new THREE.Mesh(logoGeo, this.midfieldLogoMat);
    logoMesh.rotation.x = -Math.PI / 2;
    logoMesh.position.set(0, 0.022, 0);
    this.scene.add(logoMesh);
    this.sharedGeos.push(logoGeo);
    this.sharedMats.push(this.midfieldLogoMat);

    // Sideline coaching boxes + yard-line marker foam blocks (10..50..10) + benches + sideline crew!
    const coachBoxGeo = new THREE.PlaneGeometry(50, 0.28);
    const chalkMat = new THREE.MeshBasicMaterial({ color: 0xe2e6e2, transparent: true, opacity: 0.55 });
    const markerGeo = new THREE.BoxGeometry(0.65, 0.55, 0.42);
    const markerMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.6 });
    const benchGeo = new THREE.BoxGeometry(24, 0.55, 1.15);
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x262c36, roughness: 0.65, metalness: 0.45 });
    const coolerGeo = new THREE.CylinderGeometry(0.4, 0.38, 1.05, 12);
    const coolerMat = new THREE.MeshStandardMaterial({ color: 0xd95816, roughness: 0.55 });

    for (const side of [-1, 1]) {
      const cb = new THREE.Mesh(coachBoxGeo, chalkMat);
      cb.rotation.x = -Math.PI / 2;
      cb.position.set(0, 0.015, side * (HALF_FIELD_W + 2.4));
      this.scene.add(cb);

      const bench = new THREE.Mesh(benchGeo, benchMat);
      bench.position.set(0, 0.4, side * (HALF_FIELD_W + 6.4));
      this.scene.add(bench);

      const cooler = new THREE.Mesh(coolerGeo, coolerMat);
      cooler.position.set(14, 0.52, side * (HALF_FIELD_W + 5.8));
      this.scene.add(cooler);

      for (let yd = -40; yd <= 40; yd += 10) {
        const m = new THREE.Mesh(markerGeo, markerMat);
        m.position.set(yd, 0.275, side * (HALF_FIELD_W + 1.35));
        this.scene.add(m);
      }
    }

    // Authentic NFL Sideline Coaches, Photographers & Reserve Players (InstancedMesh)
    const personGeo = createSidelinePersonGeometry();
    const personMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const sidePeople: { x: number; z: number; col: THREE.Color }[] = [];
    const pTeamCol = new THREE.Color(this.playerTeam.primaryColor);
    const oTeamCol = new THREE.Color(this.opponentTeam.primaryColor);
    const darkCoat = new THREE.Color(0x1f252e);
    const mediaVest = new THREE.Color(0x475569);

    for (const side of [-1, 1]) {
      const baseCol = side < 0 ? pTeamCol : oTeamCol;
      for (let x = -28; x <= 28; x += 2.6) {
        sidePeople.push({
          x: x + ((Math.abs(x) * 13) % 10) * 0.08,
          z: side * (HALF_FIELD_W + 4.3 + ((Math.abs(x) * 7) % 10) * 0.14),
          col: Math.abs(Math.round(x)) % 3 === 0 ? darkCoat : baseCol,
        });
      }
      // Photographers / TV camera operators near endzones
      for (const px of [-54, -46, 46, 54]) {
        sidePeople.push({ x: px, z: side * (HALF_FIELD_W + 3.2), col: mediaVest });
      }
    }
    const sideCrewMesh = new THREE.InstancedMesh(personGeo, personMat, sidePeople.length);
    for (let i = 0; i < sidePeople.length; i++) {
      _v1.set(sidePeople[i].x, 0, sidePeople[i].z);
      _quat.identity();
      _scale.set(1, 0.94 + (i % 4) * 0.03, 1);
      _mat4.compose(_v1, _quat, _scale);
      sideCrewMesh.setMatrixAt(i, _mat4);
      sideCrewMesh.setColorAt(i, sidePeople[i].col);
    }
    sideCrewMesh.instanceMatrix.needsUpdate = true;
    if (sideCrewMesh.instanceColor) sideCrewMesh.instanceColor.needsUpdate = true;
    this.scene.add(sideCrewMesh);

    // 8 Matte Safety-Orange End-Zone Pylons
    const pylonGeo = new THREE.BoxGeometry(0.28, 0.88, 0.28);
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0xe65100, roughness: 0.55 });
    const pylonCoords: [number, number][] = [
      [-60, -HALF_FIELD_W],
      [-60, HALF_FIELD_W],
      [-50, -HALF_FIELD_W],
      [-50, HALF_FIELD_W],
      [50, -HALF_FIELD_W],
      [50, HALF_FIELD_W],
      [60, -HALF_FIELD_W],
      [60, HALF_FIELD_W],
    ];
    for (const [px, pz] of pylonCoords) {
      const p = new THREE.Mesh(pylonGeo, pylonMat);
      p.position.set(px, 0.44, pz);
      this.scene.add(p);
    }

    this.sharedGeos.push(coachBoxGeo, markerGeo, benchGeo, coolerGeo, personGeo, pylonGeo);
    this.sharedMats.push(chalkMat, markerMat, benchMat, coolerMat, personMat, pylonMat);
  }

  private buildGoalposts() {
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xe5b822,
      roughness: 0.28,
      metalness: 0.58,
    });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x141922, roughness: 0.78 });
    const ribbonMat = new THREE.MeshBasicMaterial({ color: 0xea580c });
    this.sharedMats.push(postMat, padMat, ribbonMat);

    const baseGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.2, 14);
    const neckGeo = new THREE.CylinderGeometry(0.15, 0.15, 2.2, 12);
    const crossGeo = new THREE.CylinderGeometry(0.14, 0.14, 6.2, 12);
    const uprightGeo = new THREE.CylinderGeometry(0.11, 0.11, 10.2, 12);
    const ribbonGeo = new THREE.BoxGeometry(0.1, 0.8, 0.32);
    this.sharedGeos.push(baseGeo, neckGeo, crossGeo, uprightGeo, ribbonGeo);

    for (const dir of [-1, 1]) {
      const gp = new THREE.Group();
      const xPos = dir * 60.2;

      const base = new THREE.Mesh(baseGeo, padMat);
      base.position.set(xPos + dir * 1.8, 1.6, 0);
      gp.add(base);

      const neck = new THREE.Mesh(neckGeo, postMat);
      neck.rotation.z = Math.PI / 2;
      neck.position.set(xPos + dir * 0.9, 3.33, 0);
      gp.add(neck);

      const cross = new THREE.Mesh(crossGeo, postMat);
      cross.rotation.x = Math.PI / 2;
      cross.position.set(xPos, 3.33, 0);
      gp.add(cross);

      for (const zSign of [-1, 1]) {
        const up = new THREE.Mesh(uprightGeo, postMat);
        up.position.set(xPos, 3.33 + 5.1, zSign * 3.1);
        gp.add(up);

        const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
        ribbon.position.set(xPos, 13.8, zSign * 3.1);
        gp.add(ribbon);
      }

      this.scene.add(gp);
    }
  }

  private buildPhotorealisticStadiumBowl() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const loader = new THREE.TextureLoader();

    // Load Real Night-Game NFL Stadium Grandstands & Packed Crowd Photograph!
    const sideCrowdTex = loader.load(stadiumCrowdUrl);
    sideCrowdTex.colorSpace = THREE.SRGBColorSpace;
    sideCrowdTex.wrapS = THREE.RepeatWrapping;
    sideCrowdTex.wrapT = THREE.ClampToEdgeWrapping;
    sideCrowdTex.repeat.set(2.4, 1);
    sideCrowdTex.anisotropy = maxAniso;

    const endCrowdTex = loader.load(stadiumCrowdUrl);
    endCrowdTex.colorSpace = THREE.SRGBColorSpace;
    endCrowdTex.wrapS = THREE.RepeatWrapping;
    endCrowdTex.wrapT = THREE.ClampToEdgeWrapping;
    endCrowdTex.repeat.set(1.4, 1);
    endCrowdTex.anisotropy = maxAniso;

    this.ribbonBoardTex = createRibbonBoardTexture(this.playerTeam, this.opponentTeam);
    this.sharedTextures.push(sideCrowdTex, endCrowdTex, this.ribbonBoardTex);

    // Photorealistic stadium grandstands material (balanced night exposure so suites glow naturally)
    const sideStandsMat = new THREE.MeshStandardMaterial({
      map: sideCrowdTex,
      color: 0xb8c0cc,
      emissiveMap: sideCrowdTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.22,
      roughness: 0.9,
      metalness: 0.04,
    });
    const endStandsMat = new THREE.MeshStandardMaterial({
      map: endCrowdTex,
      color: 0xb8c0cc,
      emissiveMap: endCrowdTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.20,
      roughness: 0.9,
      metalness: 0.04,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x10141c,
      roughness: 0.7,
      metalness: 0.35,
    });
    const ribbonMat = new THREE.MeshBasicMaterial({ map: this.ribbonBoardTex, color: 0xc2c8d2 });
    this.sharedMats.push(sideStandsMat, endStandsMat, wallMat, ribbonMat);

    // Padded Field-Level Retaining Walls
    const sideWallGeo = new THREE.BoxGeometry(150, 2.2, 1.2);
    const endWallGeo = new THREE.BoxGeometry(1.2, 2.2, 76);
    const sideStandGeo = new THREE.PlaneGeometry(156, 36);
    const endStandGeo = new THREE.PlaneGeometry(88, 32);
    const ribbonGeo = new THREE.PlaneGeometry(148, 1.5);
    this.sharedGeos.push(sideWallGeo, endWallGeo, sideStandGeo, endStandGeo, ribbonGeo);

    for (const s of [-1, 1]) {
      // Sideline retaining wall
      const sw = new THREE.Mesh(sideWallGeo, wallMat);
      sw.position.set(0, 1.1, s * 37.0);
      this.scene.add(sw);

      // Sloped Photorealistic Sideline Stadium Grandstands (packed with real fans, luxury glass suites, & roof trusses!)
      const sideStand = new THREE.Mesh(sideStandGeo, sideStandsMat);
      sideStand.position.set(0, 17.5, s * 49.5);
      sideStand.rotation.y = s > 0 ? Math.PI : 0;
      sideStand.rotation.x = s * 0.44;
      this.scene.add(sideStand);

      // Illuminated field-level team LED ribbon board
      const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbon.position.set(0, 2.35, s * 36.25);
      ribbon.rotation.y = s > 0 ? Math.PI : 0;
      this.scene.add(ribbon);

      // Endzone retaining wall
      const ew = new THREE.Mesh(endWallGeo, wallMat);
      ew.position.set(s * 73.5, 1.1, 0);
      this.scene.add(ew);

      // Sloped Photorealistic End-Zone Stadium Grandstands!
      const endStand = new THREE.Mesh(endStandGeo, endStandsMat);
      endStand.position.set(s * 85.0, 15.8, 0);
      endStand.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      endStand.rotation.order = 'YXZ';
      endStand.rotation.x = -0.44;
      this.scene.add(endStand);
    }

    // Photorealistic Curved Stadium Bowl Corners enclosing the arena seamlessly 360°!
    const cornerGeo = new THREE.CylinderGeometry(24, 15, 34, 14, 1, true, 0, Math.PI / 2);
    const cornerMat = new THREE.MeshStandardMaterial({
      map: endCrowdTex,
      color: 0xb0b8c4,
      emissiveMap: endCrowdTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.18,
      roughness: 0.92,
      side: THREE.BackSide,
    });
    this.sharedGeos.push(cornerGeo);
    this.sharedMats.push(cornerMat);

    const corners: [number, number, number][] = [
      [68, 33, 0],
      [-68, 33, -Math.PI / 2],
      [-68, -33, Math.PI],
      [68, -33, Math.PI / 2],
    ];
    for (const [cx, cz, ry] of corners) {
      const cm = new THREE.Mesh(cornerGeo, cornerMat);
      cm.position.set(cx, 16.5, cz);
      cm.rotation.y = ry;
      this.scene.add(cm);
    }
  }

  private buildLightTowersAndScoreboards() {
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x202630,
      roughness: 0.48,
      metalness: 0.72,
    });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xe6ecf4 });
    const glowTex = createFloodlightGlowTexture();
    const beamTex = createVolumetricBeamTexture();
    this.sharedTextures.push(glowTex, beamTex);

    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.sharedMats.push(towerMat, lampMat, glowMat, beamMat);

    const poleGeo = new THREE.CylinderGeometry(0.6, 1.0, 48, 10);
    const bankGeo = new THREE.BoxGeometry(11.5, 4.2, 1.2);
    const beamGeo = new THREE.CylinderGeometry(2.2, 22, 58, 14, 1, true);
    beamGeo.translate(0, -29, 0); // pivot at top floodlight bank
    this.sharedGeos.push(poleGeo, bankGeo, beamGeo);

    const corners: [number, number][] = [
      [-76, -48],
      [-76, 48],
      [76, -48],
      [76, 48],
    ];
    for (const [cx, cz] of corners) {
      const pole = new THREE.Mesh(poleGeo, towerMat);
      pole.position.set(cx, 24, cz);
      this.scene.add(pole);

      const bank = new THREE.Mesh(bankGeo, lampMat);
      bank.position.set(cx, 46.5, cz);
      bank.lookAt(0, 0, 0);
      this.scene.add(bank);

      const halo = new THREE.Sprite(glowMat);
      halo.position.set(cx * 0.96, 46.5, cz * 0.96);
      halo.scale.set(18, 18, 1);
      this.scene.add(halo);

      // Volumetric halide stadium light cone descending into the night air!
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(cx * 0.96, 46.0, cz * 0.96);
      const dir = new THREE.Vector3(-cx * 0.55, -45, -cz * 0.65).normalize();
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      this.scene.add(beam);
    }

    // Giant Dual-Endzone HD Jumbotron Scoreboards mounted above endzone decks
    const sb = createScoreboardCanvasTexture(
      this.playerTeam,
      this.opponentTeam,
      0,
      0,
      1,
      120
    );
    this.scoreboardCanvas = sb.canvas;
    this.scoreboardTex = sb.tex;
    this.sharedTextures.push(sb.tex);

    const screenGeo = new THREE.PlaneGeometry(36, 13.5);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.scoreboardTex, color: 0xc8ced8 });
    const housingGeo = new THREE.BoxGeometry(2.4, 15.2, 38.4);
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x0d1118,
      roughness: 0.55,
      metalness: 0.5,
    });
    const supportGeo = new THREE.CylinderGeometry(0.75, 0.95, 22, 10);
    this.sharedGeos.push(screenGeo, housingGeo, supportGeo);
    this.sharedMats.push(screenMat, housingMat);

    for (const dir of [-1, 1]) {
      const xPos = dir * 92;
      const housing = new THREE.Mesh(housingGeo, housingMat);
      housing.position.set(xPos, 31, 0);
      this.scene.add(housing);

      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(xPos - dir * 1.28, 31, 0);
      screen.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      this.scene.add(screen);

      for (const zOff of [-13, 13]) {
        const sup = new THREE.Mesh(supportGeo, towerMat);
        sup.position.set(xPos, 15, zOff);
        this.scene.add(sup);
      }
    }
  }

  private buildBroadcastOverlays() {
    // TV Broadcast Blue LOS & Gold First-Down turf lines
    const stripGeo = new THREE.PlaneGeometry(0.34, FIELD_WIDTH);
    const losMat = new THREE.MeshBasicMaterial({
      color: 0x2a7de1,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.losStrip = new THREE.Mesh(stripGeo, losMat);
    this.losStrip.rotation.x = -Math.PI / 2;
    this.losStrip.position.y = 0.032;
    this.scene.add(this.losStrip);

    const fdMat = new THREE.MeshBasicMaterial({
      color: 0xeab308,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.firstDownStrip = new THREE.Mesh(stripGeo, fdMat);
    this.firstDownStrip.rotation.x = -Math.PI / 2;
    this.firstDownStrip.position.y = 0.036;
    this.scene.add(this.firstDownStrip);
    this.sharedGeos.push(stripGeo);
    this.sharedMats.push(losMat, fdMat);

    // Sideline NFL Chain Crew Markers
    const poleGeo = new THREE.CylinderGeometry(0.055, 0.055, 2.7, 8);
    const discGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16);
    discGeo.rotateX(Math.PI / 2);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.35 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe65100, roughness: 0.45 });
    const downBoxMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.55 });
    const boxGeo = new THREE.BoxGeometry(0.16, 0.66, 0.5);
    this.sharedGeos.push(poleGeo, discGeo, boxGeo);
    this.sharedMats.push(poleMat, orangeMat, downBoxMat);

    this.downBoxGroup = new THREE.Group();
    const dbPole = new THREE.Mesh(poleGeo, poleMat);
    dbPole.position.y = 1.35;
    const dbTop = new THREE.Mesh(boxGeo, downBoxMat);
    dbTop.position.y = 2.55;
    this.downBoxGroup.add(dbPole, dbTop);
    this.downBoxGroup.position.set(0, 0, -(HALF_FIELD_W + 1.8));
    this.scene.add(this.downBoxGroup);

    this.firstDownChainGroup = new THREE.Group();
    const fdPole = new THREE.Mesh(poleGeo, poleMat);
    fdPole.position.y = 1.35;
    const fdDisc = new THREE.Mesh(discGeo, orangeMat);
    fdDisc.position.y = 2.6;
    this.firstDownChainGroup.add(fdPole, fdDisc);
    this.firstDownChainGroup.position.set(10, 0, -(HALF_FIELD_W + 1.8));
    this.scene.add(this.firstDownChainGroup);

    // Pass Catch Target Ring on Turf
    const outerRingGeo = new THREE.RingGeometry(0.92, 1.16, 32);
    const innerRingGeo = new THREE.RingGeometry(0.18, 0.32, 24);
    const targetMat = new THREE.MeshBasicMaterial({
      color: 0xeab308,
      transparent: true,
      opacity: 0.74,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.passTargetOuter = new THREE.Mesh(outerRingGeo, targetMat);
    this.passTargetOuter.rotation.x = -Math.PI / 2;
    this.passTargetOuter.position.y = 0.05;
    this.passTargetOuter.visible = false;
    this.scene.add(this.passTargetOuter);

    this.passTargetInner = new THREE.Mesh(innerRingGeo, innerMat);
    this.passTargetInner.rotation.x = -Math.PI / 2;
    this.passTargetInner.position.y = 0.055;
    this.passTargetInner.visible = false;
    this.scene.add(this.passTargetInner);
    this.sharedGeos.push(outerRingGeo, innerRingGeo);
    this.sharedMats.push(targetMat, innerMat);

    // Refined Translucent Pre-Snap Play Art Ribbons on Turf
    const routeColors = [0xdc2626, 0x3b82f6, 0xeab308, 0x10b981];
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.56);
    arrowShape.lineTo(-0.42, -0.35);
    arrowShape.lineTo(0, -0.15);
    arrowShape.lineTo(0.42, -0.35);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    this.sharedGeos.push(arrowGeo);

    for (let i = 0; i < MAX_ROUTE_RIBBONS; i++) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(MAX_ROUTE_SEGS * 6 * 3);
      const posAttr = new THREE.BufferAttribute(positions, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', posAttr);

      const mat = new THREE.MeshBasicMaterial({
        color: routeColors[i],
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);

      const arrowMat = new THREE.MeshBasicMaterial({
        color: routeColors[i],
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
      arrowMesh.visible = false;
      this.scene.add(arrowMesh);

      this.routeRibbons.push({ mesh, posAttr, arrowMesh });
      this.sharedGeos.push(geo);
      this.sharedMats.push(mat, arrowMat);
    }
  }

  private buildBallAndParticles() {
    const ballTex = createFootballTexture();
    this.sharedTextures.push(ballTex);
    const ballGeo = createProFootballGeometry(0.95, 0.28, 20);
    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTex,
      roughness: 0.48,
      metalness: 0.05,
    });
    this.flyingBall = new THREE.Mesh(ballGeo, ballMat);
    this.flyingBall.castShadow = !this.isSoftwareGl;
    this.flyingBall.visible = false;
    this.scene.add(this.flyingBall);

    const bShadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const bShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.flyingBallShadow = new THREE.Mesh(bShadowGeo, bShadowMat);
    this.flyingBallShadow.rotation.x = -Math.PI / 2;
    this.flyingBallShadow.position.y = 0.032;
    this.flyingBallShadow.visible = false;
    this.scene.add(this.flyingBallShadow);

    this.sharedGeos.push(ballGeo, bShadowGeo);
    this.sharedMats.push(ballMat, bShadowMat);

    // Realistic dark crumb-rubber turf pellets & grass blade kick-up
    const pGeo = new THREE.BoxGeometry(0.09, 0.05, 0.07);
    const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.count = 0;
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    this.sharedGeos.push(pGeo);
    this.sharedMats.push(pMat);

    // Persistent 3D Turf Skid Marks / Cleat Gouges left on the grass when players slide or dive!
    const skidTex = createTurfSkidTexture();
    this.sharedTextures.push(skidTex);
    const skidGeo = new THREE.PlaneGeometry(1.35, 0.85);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      map: skidTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, MAX_SKID_MARKS);
    this.skidMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.skidMesh.count = 0;
    this.skidMesh.frustumCulled = false;
    this.scene.add(this.skidMesh);
    this.sharedGeos.push(skidGeo);
    this.sharedMats.push(skidMat);
  }

  private stampTurfSkid(worldX: number, worldZ: number, yawAngle: number, scaleLen = 1.0) {
    _v1.set(worldX, 0.026, worldZ);
    _quat.setFromAxisAngle(_up, yawAngle);
    _scale.set(scaleLen, 1, 0.92 + (this.skidWriteIdx % 3) * 0.12);
    _mat4.compose(_v1, _quat, _scale);
    this.skidMesh.setMatrixAt(this.skidWriteIdx, _mat4);
    this.skidWriteIdx = (this.skidWriteIdx + 1) % MAX_SKID_MARKS;
    this.skidCount = Math.min(MAX_SKID_MARKS, this.skidCount + 1);
    this.skidMesh.count = this.skidCount;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  private buildHumanPlayerRigPool() {
    // Soft radial contact shadow so players sit realistically grounded on the real grass
    const shadowGeo = new THREE.PlaneGeometry(1.9, 1.9);
    const userRingPlaneGeo = new THREE.PlaneGeometry(2.75, 2.75);
    const auraRingGeo = new THREE.RingGeometry(1.28, 1.48, 32);

    const pelvisGeo = new THREE.CylinderGeometry(0.20, 0.21, 0.22, 14);
    pelvisGeo.scale(0.84, 1.0, 1.16);

    const thighGeo = new THREE.CylinderGeometry(0.105, 0.082, 0.44, 12);
    const kneeGeo = new THREE.SphereGeometry(0.082, 10, 8);
    const calfGeo = new THREE.CylinderGeometry(0.075, 0.052, 0.42, 12);
    const sockBandGeo = new THREE.CylinderGeometry(0.068, 0.053, 0.26, 10);
    const cleatGeo = new THREE.CapsuleGeometry(0.065, 0.17, 6, 10);
    cleatGeo.rotateZ(Math.PI / 2);

    const torsoGeo = createHumanTorsoGeometry();
    const padArchGeo = new THREE.CapsuleGeometry(0.14, 0.44, 8, 16);
    padArchGeo.rotateX(Math.PI / 2);
    padArchGeo.scale(1.18, 0.82, 1.0);
    const shoulderCapGeo = new THREE.SphereGeometry(0.135, 12, 10);
    const neckGeo = new THREE.CylinderGeometry(0.075, 0.105, 0.16, 12);

    const bicepGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.30, 10);
    const elbowGeo = new THREE.SphereGeometry(0.056, 8, 8);
    const forearmGeo = new THREE.CylinderGeometry(0.054, 0.042, 0.28, 10);
    const wristTapeGeo = new THREE.CylinderGeometry(0.047, 0.045, 0.06, 10);
    const handGeo = new THREE.SphereGeometry(0.058, 10, 8);
    handGeo.scale(1.15, 0.85, 0.72);

    const faceGeo = new THREE.SphereGeometry(0.15, 16, 14);
    faceGeo.scale(1.06, 1.12, 0.94);
    const helmetGeo = new THREE.SphereGeometry(0.188, 22, 16);
    helmetGeo.scale(1.06, 1.0, 0.98);
    const stripeGeo = new THREE.TorusGeometry(0.19, 0.017, 8, 20, Math.PI * 1.12);
    const visorGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.075, 14, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
    visorGeo.rotateY(Math.PI / 2);
    const maskBarGeo = new THREE.TorusGeometry(0.13, 0.012, 8, 14, Math.PI * 0.7);
    const maskStrutGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.105, 8);

    const carriedBallGeo = createProFootballGeometry(0.62, 0.185, 14);

    this.sharedGeos.push(
      shadowGeo,
      userRingPlaneGeo,
      auraRingGeo,
      pelvisGeo,
      thighGeo,
      kneeGeo,
      calfGeo,
      sockBandGeo,
      cleatGeo,
      torsoGeo,
      padArchGeo,
      shoulderCapGeo,
      neckGeo,
      bicepGeo,
      elbowGeo,
      forearmGeo,
      wristTapeGeo,
      handGeo,
      faceGeo,
      helmetGeo,
      stripeGeo,
      visorGeo,
      maskBarGeo,
      maskStrutGeo,
      carriedBallGeo
    );

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const sockMat = new THREE.MeshStandardMaterial({ color: 0xe6eae5, roughness: 0.88 });
    const cleatMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.45 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0xe4e8e5, roughness: 0.62 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.85 });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x06080e,
      roughness: 0.06,
      metalness: 0.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.2,
      metalness: 0.88,
    });
    const carriedBallMat = new THREE.MeshStandardMaterial({
      color: 0x62280f,
      roughness: 0.48,
    });
    this.sharedMats.push(shadowMat, sockMat, cleatMat, gloveMat, tapeMat, visorMat, maskMat, carriedBallMat);

    for (let i = 0; i < 24; i++) {
      const root = new THREE.Group();
      root.visible = false;

      // Soft radial AO contact shadow under cleats
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.022;
      root.add(shadow);

      // Refined Madden Under-Foot Control Ring + Forward Chevron
      const userRingMat = new THREE.MeshBasicMaterial({
        map: this.userRingOffTex,
        transparent: true,
        depthWrite: false,
      });
      const userRingMesh = new THREE.Mesh(userRingPlaneGeo, userRingMat);
      userRingMesh.rotation.x = -Math.PI / 2;
      userRingMesh.position.y = 0.045;
      userRingMesh.visible = false;
      root.add(userRingMesh);

      const auraRingMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const auraRing = new THREE.Mesh(auraRingGeo, auraRingMat);
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.048;
      auraRing.visible = false;
      root.add(auraRing);

      const bodyRoot = new THREE.Group();
      root.add(bodyRoot);

      // Realistic bump-mapped cloth mesh jersey & pants + realistic skin & detailed face material
      const torsoMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        bumpMap: this.fabricBumpTex,
        bumpScale: 0.032,
        roughness: 0.86,
        metalness: 0.02,
      });
      const shouldersMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        bumpMap: this.fabricBumpTex,
        bumpScale: 0.028,
        roughness: 0.82,
        metalness: 0.03,
      });
      const pantsMat = new THREE.MeshStandardMaterial({
        color: 0xe2e6e2,
        bumpMap: this.fabricBumpTex,
        bumpScale: 0.02,
        roughness: 0.78,
        metalness: 0.04,
      });
      const skinMat = new THREE.MeshStandardMaterial({
        color: HUMAN_SKIN_TONES[i % HUMAN_SKIN_TONES.length],
        roughness: 0.56,
        metalness: 0.02,
      });
      const faceMat = new THREE.MeshStandardMaterial({
        map: this.faceTextures[i % this.faceTextures.length],
        roughness: 0.58,
        metalness: 0.02,
      });
      const helmetMat = new THREE.MeshPhysicalMaterial({
        color: 0x1e40af,
        roughness: 0.14,
        metalness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      const helmetStripeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.28,
        metalness: 0.22,
      });

      const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
      pelvis.position.set(0, 0.97, 0);
      pelvis.castShadow = !this.isSoftwareGl;
      bodyRoot.add(pelvis);

      // LEFT HUMAN LEG
      const leftHip = new THREE.Group();
      leftHip.position.set(0, 0.94, -0.13);
      const thighL = new THREE.Mesh(thighGeo, pantsMat);
      thighL.position.y = -0.22;
      thighL.castShadow = !this.isSoftwareGl;
      leftHip.add(thighL);

      const leftKnee = new THREE.Group();
      leftKnee.position.set(0, -0.44, 0);
      leftKnee.add(new THREE.Mesh(kneeGeo, pantsMat));
      const calfL = new THREE.Mesh(calfGeo, skinMat);
      calfL.position.y = -0.21;
      calfL.castShadow = !this.isSoftwareGl;
      leftKnee.add(calfL);
      const sockL = new THREE.Mesh(sockBandGeo, sockMat);
      sockL.position.y = -0.3;
      leftKnee.add(sockL);
      const cleatL = new THREE.Mesh(cleatGeo, cleatMat);
      cleatL.position.set(0.06, -0.44, 0);
      leftKnee.add(cleatL);
      leftHip.add(leftKnee);
      bodyRoot.add(leftHip);

      // RIGHT HUMAN LEG
      const rightHip = new THREE.Group();
      rightHip.position.set(0, 0.94, 0.13);
      const thighR = new THREE.Mesh(thighGeo, pantsMat);
      thighR.position.y = -0.22;
      thighR.castShadow = !this.isSoftwareGl;
      rightHip.add(thighR);

      const rightKnee = new THREE.Group();
      rightKnee.position.set(0, -0.44, 0);
      rightKnee.add(new THREE.Mesh(kneeGeo, pantsMat));
      const calfR = new THREE.Mesh(calfGeo, skinMat);
      calfR.position.y = -0.21;
      calfR.castShadow = !this.isSoftwareGl;
      rightKnee.add(calfR);
      const sockR = new THREE.Mesh(sockBandGeo, sockMat);
      sockR.position.y = -0.3;
      rightKnee.add(sockR);
      const cleatR = new THREE.Mesh(cleatGeo, cleatMat);
      cleatR.position.set(0.06, -0.44, 0);
      rightKnee.add(cleatR);
      rightHip.add(rightKnee);
      bodyRoot.add(rightHip);

      // UPPER BODY
      const upperBody = new THREE.Group();
      upperBody.position.set(0, 1.04, 0);
      bodyRoot.add(upperBody);

      const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
      torsoMesh.castShadow = !this.isSoftwareGl;
      upperBody.add(torsoMesh);

      const padArch = new THREE.Mesh(padArchGeo, shouldersMat);
      padArch.position.set(0, 0.56, 0);
      padArch.castShadow = !this.isSoftwareGl;
      upperBody.add(padArch);

      const capL = new THREE.Mesh(shoulderCapGeo, shouldersMat);
      capL.position.set(0, 0.54, -0.30);
      upperBody.add(capL);
      const capR = new THREE.Mesh(shoulderCapGeo, shouldersMat);
      capR.position.set(0, 0.54, 0.30);
      upperBody.add(capR);

      const neckMesh = new THREE.Mesh(neckGeo, skinMat);
      neckMesh.position.set(0.01, 0.69, 0);
      upperBody.add(neckMesh);

      // LEFT HUMAN ARM
      const leftShoulder = new THREE.Group();
      leftShoulder.position.set(0, 0.53, -0.33);
      const bicepL = new THREE.Mesh(bicepGeo, skinMat);
      bicepL.position.y = -0.15;
      leftShoulder.add(bicepL);

      const leftElbow = new THREE.Group();
      leftElbow.position.set(0, -0.30, 0);
      leftElbow.add(new THREE.Mesh(elbowGeo, skinMat));
      const forearmL = new THREE.Mesh(forearmGeo, skinMat);
      forearmL.position.y = -0.14;
      leftElbow.add(forearmL);
      const tapeL = new THREE.Mesh(wristTapeGeo, tapeMat);
      tapeL.position.y = -0.25;
      leftElbow.add(tapeL);
      const handL = new THREE.Mesh(handGeo, gloveMat);
      handL.position.y = -0.31;
      leftElbow.add(handL);
      leftShoulder.add(leftElbow);
      upperBody.add(leftShoulder);

      // RIGHT HUMAN ARM
      const rightShoulder = new THREE.Group();
      rightShoulder.position.set(0, 0.53, 0.33);
      const bicepR = new THREE.Mesh(bicepGeo, skinMat);
      bicepR.position.y = -0.15;
      rightShoulder.add(bicepR);

      const rightElbow = new THREE.Group();
      rightElbow.position.set(0, -0.30, 0);
      rightElbow.add(new THREE.Mesh(elbowGeo, skinMat));
      const forearmR = new THREE.Mesh(forearmGeo, skinMat);
      forearmR.position.y = -0.14;
      rightElbow.add(forearmR);
      const tapeR = new THREE.Mesh(wristTapeGeo, tapeMat);
      tapeR.position.y = -0.25;
      rightElbow.add(tapeR);
      const handR = new THREE.Mesh(handGeo, gloveMat);
      handR.position.y = -0.31;
      rightElbow.add(handR);

      const carriedBall = new THREE.Mesh(carriedBallGeo, carriedBallMat);
      carriedBall.position.set(0.06, -0.24, -0.12);
      carriedBall.rotation.y = 0.2;
      carriedBall.visible = false;
      rightElbow.add(carriedBall);
      rightShoulder.add(rightElbow);
      upperBody.add(rightShoulder);

      // DETAILED HUMAN FACE (eyes, eye-black, chinstrap) + GLOSSY CLEARCOAT NFL HELMET
      const faceMesh = new THREE.Mesh(faceGeo, faceMat);
      faceMesh.position.set(0.04, 0.86, 0);
      upperBody.add(faceMesh);

      const helmetMesh = new THREE.Mesh(helmetGeo, helmetMat);
      helmetMesh.position.set(0.01, 0.90, 0);
      helmetMesh.castShadow = !this.isSoftwareGl;
      upperBody.add(helmetMesh);

      const helmetStripeMesh = new THREE.Mesh(stripeGeo, helmetStripeMat);
      helmetStripeMesh.position.set(0.01, 0.90, 0);
      helmetStripeMesh.rotation.z = -0.1;
      upperBody.add(helmetStripeMesh);

      const visorMesh = new THREE.Mesh(visorGeo, visorMat);
      visorMesh.position.set(0.04, 0.885, 0);
      visorMesh.visible = false;
      upperBody.add(visorMesh);

      const maskTop = new THREE.Mesh(maskBarGeo, maskMat);
      maskTop.position.set(0.11, 0.86, 0);
      maskTop.rotation.x = Math.PI / 2;
      maskTop.rotation.z = -Math.PI * 0.35;
      upperBody.add(maskTop);

      const maskBot = new THREE.Mesh(maskBarGeo, maskMat);
      maskBot.position.set(0.105, 0.80, 0);
      maskBot.rotation.x = Math.PI / 2;
      maskBot.rotation.z = -Math.PI * 0.35;
      maskBot.scale.set(0.92, 0.92, 0.92);
      upperBody.add(maskBot);

      const maskCenter = new THREE.Mesh(maskStrutGeo, maskMat);
      maskCenter.position.set(0.24, 0.83, 0);
      upperBody.add(maskCenter);

      // Compact Receiver Prompt Badge [1][2][3][4]
      const badgeMat = new THREE.SpriteMaterial({
        map: this.badgeTextures['1'],
        depthTest: false,
        transparent: true,
      });
      const badgeSprite = new THREE.Sprite(badgeMat);
      badgeSprite.scale.set(1.12, 1.12, 1);
      badgeSprite.position.set(0, 2.82, 0);
      badgeSprite.renderOrder = 20;
      badgeSprite.visible = false;
      root.add(badgeSprite);

      this.scene.add(root);

      this.rigPool.push({
        root,
        bodyRoot,
        upperBody,
        leftHip,
        leftKnee,
        rightHip,
        rightKnee,
        leftShoulder,
        leftElbow,
        rightShoulder,
        rightElbow,
        carriedBall,
        visorMesh,
        shadowMesh: shadow,
        userRingMesh,
        auraRing,
        badgeSprite,
        torsoMat,
        shouldersMat,
        pantsMat,
        skinMat,
        faceMat,
        helmetMat,
        helmetStripeMat,
        userRingMat,
        auraRingMat,
        stridePhase: i * 0.7,
        facingAngle: 0,
        lastSkidX: -999,
        lastSkidZ: -999,
        lastStyleKey: '',
        numberTex: null,
      });
    }
  }

  private updatePossessionPaint(possession: 'PLAYER' | 'OPPONENT') {
    if (this.lastPossessionPainted === possession) return;
    this.lastPossessionPainted = possession;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const offTeam = possession === 'PLAYER' ? this.playerTeam : this.opponentTeam;
    const defTeam = possession === 'PLAYER' ? this.opponentTeam : this.playerTeam;

    if (this.leftEndzoneMat.map) this.leftEndzoneMat.map.dispose();
    if (this.rightEndzoneMat.map) this.rightEndzoneMat.map.dispose();
    if (this.midfieldLogoMat.map) this.midfieldLogoMat.map.dispose();

    this.leftEndzoneMat.map = createEndzonePaintOverlayTexture(offTeam, false, maxAniso);
    this.leftEndzoneMat.needsUpdate = true;

    this.rightEndzoneMat.map = createEndzonePaintOverlayTexture(defTeam, true, maxAniso);
    this.rightEndzoneMat.needsUpdate = true;

    this.midfieldLogoMat.map = createMidfieldLogoTexture(defTeam, maxAniso);
    this.midfieldLogoMat.needsUpdate = true;
  }

  private updateScoreboard(state: Field3DFrameState) {
    const key = `${state.playerScore}-${state.opponentScore}-${state.quarter}-${Math.ceil(state.clockSeconds)}`;
    if (key === this.lastScoreboardKey) return;
    this.lastScoreboardKey = key;
    drawScoreboard(
      this.scoreboardCanvas,
      this.playerTeam,
      this.opponentTeam,
      state.playerScore,
      state.opponentScore,
      state.quarter,
      state.clockSeconds
    );
    this.scoreboardTex.needsUpdate = true;
  }

  private getOrAssignRig(playerId: string): HumanPlayerRig3D | null {
    const existing = this.playerRigs.get(playerId);
    if (existing) return existing;
    const nextIdx = this.playerRigs.size;
    if (nextIdx >= this.rigPool.length) return null;
    const rig = this.rigPool[nextIdx];
    this.playerRigs.set(playerId, rig);
    return rig;
  }

  public renderFrame(state: Field3DFrameState) {
    if (this.disposed) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.elapsedSec += dt;

    this.ribbonBoardTex.offset.x = (this.ribbonBoardTex.offset.x + dt * 0.03) % 1;

    this.updatePossessionPaint(state.possession);
    this.updateScoreboard(state);

    const offTeam = state.possession === 'PLAYER' ? this.playerTeam : this.opponentTeam;
    const defTeam = state.possession === 'PLAYER' ? this.opponentTeam : this.playerTeam;

    // 1. Broadcast LOS & First Down Beams + Sideline Chains (hide during live interception return)
    const losWorldX = toWorldX(state.losX);
    this.losStrip.visible = !state.isIntReturn;
    this.losStrip.position.x = losWorldX;
    this.downBoxGroup.position.x = losWorldX;

    if (state.firstDownX <= 110 && !state.isIntReturn) {
      const fdWorldX = toWorldX(state.firstDownX);
      this.firstDownStrip.visible = true;
      this.firstDownStrip.position.x = fdWorldX;
      this.firstDownChainGroup.visible = true;
      this.firstDownChainGroup.position.x = fdWorldX;
    } else {
      this.firstDownStrip.visible = false;
      this.firstDownChainGroup.visible = false;
    }

    // 2. Refined Pre-Snap Play Art Ribbons on Turf
    let routeSlot = 0;
    const showRoutes = state.phase === 'PRE_SNAP' && state.possession === 'PLAYER';
    if (showRoutes) {
      const halfW = 0.16;
      for (const p of state.players) {
        if (p.side === 'OFF' && p.route && p.route.length > 0 && routeSlot < MAX_ROUTE_RIBBONS) {
          const slot = this.routeRibbons[routeSlot];
          const ptsX: number[] = [toWorldX(p.x)];
          const ptsZ: number[] = [toWorldZ(p.y)];
          for (const wp of p.route) {
            const nx = clamp(p.routeOriginX + wp.dx, 5, 118);
            const ny = clamp(p.routeOriginY + wp.dy, 3, FIELD_WIDTH - 3);
            ptsX.push(toWorldX(nx));
            ptsZ.push(toWorldZ(ny));
          }

          const segCount = Math.min(MAX_ROUTE_SEGS, ptsX.length - 1);
          const arr = slot.posAttr.array as Float32Array;
          let vIdx = 0;

          for (let sIdx = 0; sIdx < segCount; sIdx++) {
            const x0 = ptsX[sIdx];
            const z0 = ptsZ[sIdx];
            const x1 = ptsX[sIdx + 1];
            const z1 = ptsZ[sIdx + 1];
            const dx = x1 - x0;
            const dz = z1 - z0;
            const len = Math.hypot(dx, dz) || 1;
            const px = (-dz / len) * halfW;
            const pz = (dx / len) * halfW;
            const y = 0.06;

            const ax = x0 + px, az = z0 + pz;
            const bx = x0 - px, bz = z0 - pz;
            const cx = x1 + px, cz = z1 + pz;
            const ex = x1 - px, ez = z1 - pz;

            arr[vIdx++] = ax; arr[vIdx++] = y; arr[vIdx++] = az;
            arr[vIdx++] = bx; arr[vIdx++] = y; arr[vIdx++] = bz;
            arr[vIdx++] = cx; arr[vIdx++] = y; arr[vIdx++] = cz;

            arr[vIdx++] = bx; arr[vIdx++] = y; arr[vIdx++] = bz;
            arr[vIdx++] = ex; arr[vIdx++] = y; arr[vIdx++] = ez;
            arr[vIdx++] = cx; arr[vIdx++] = y; arr[vIdx++] = cz;
          }

          slot.posAttr.needsUpdate = true;
          slot.mesh.geometry.setDrawRange(0, segCount * 6);
          slot.mesh.visible = segCount > 0;

          if (segCount > 0) {
            const lastX = ptsX[segCount];
            const lastZ = ptsZ[segCount];
            const prevX = ptsX[segCount - 1];
            const prevZ = ptsZ[segCount - 1];
            slot.arrowMesh.position.set(lastX, 0.068, lastZ);
            slot.arrowMesh.rotation.set(0, Math.atan2(lastX - prevX, lastZ - prevZ) + Math.PI, 0);
            slot.arrowMesh.visible = true;
          } else {
            slot.arrowMesh.visible = false;
          }

          routeSlot++;
        }
      }
    }
    for (let i = routeSlot; i < MAX_ROUTE_RIBBONS; i++) {
      this.routeRibbons[i].mesh.visible = false;
      this.routeRibbons[i].arrowMesh.visible = false;
    }

    // 3. Pass Catch Target Reticle
    if (state.ball.inAir) {
      const tx = toWorldX(state.ball.targetX);
      const tz = toWorldZ(state.ball.targetY);
      this.passTargetOuter.visible = true;
      this.passTargetInner.visible = true;
      this.passTargetOuter.position.set(tx, 0.05, tz);
      this.passTargetInner.position.set(tx, 0.055, tz);
      const pulse = 1 + Math.sin(now * 0.014) * 0.1;
      this.passTargetOuter.scale.set(pulse, pulse, 1);
      this.passTargetInner.scale.set(1.1 - (pulse - 1), 1.1 - (pulse - 1), 1);
    } else {
      this.passTargetOuter.visible = false;
      this.passTargetInner.visible = false;
    }

    // 4. Update Articulated Realistic Human Athletes
    const activeIds = new Set<string>();
    const canShowRecBadges =
      state.possession === 'PLAYER' &&
      (state.phase === 'PRE_SNAP' ||
        (state.phase === 'LIVE' && state.ball.carrierId === 'off_qb' && !state.ball.inAir));

    for (const p of state.players) {
      activeIds.add(p.id);
      const rig = this.getOrAssignRig(p.id);
      if (!rig) continue;

      rig.root.visible = true;
      rig.root.position.set(toWorldX(p.x), 0, toWorldZ(p.y));

      const team = p.side === 'OFF' ? offTeam : defTeam;
      const jerseyBg = p.side === 'OFF' ? team.primaryColor : '#EAECEB';
      const jerseyTxt = p.side === 'OFF' ? team.textColor : team.primaryColor;
      const jerseyTrim = p.side === 'OFF' ? team.secondaryColor : team.primaryColor;
      const pantsCol = p.side === 'OFF' ? '#E2E5E2' : team.primaryColor;
      const styleKey = `${team.id}-${p.side}-${p.jersey}-${p.id}`;

      if (rig.lastStyleKey !== styleKey) {
        rig.lastStyleKey = styleKey;
        if (rig.numberTex) rig.numberTex.dispose();
        rig.numberTex = createJerseyFabricTexture(p.jersey, jerseyBg, jerseyTxt, jerseyTrim);
        rig.torsoMat.map = rig.numberTex;
        rig.torsoMat.color.set('#FFFFFF');
        rig.torsoMat.needsUpdate = true;

        rig.shouldersMat.color.set(jerseyBg);
        rig.pantsMat.color.set(pantsCol);
        rig.helmetMat.color.set(team.primaryColor);
        rig.helmetStripeMat.color.set(team.secondaryColor);

        const h = hashId(`${team.id}-${p.id}-${p.jersey}`);
        const skinIdx = h % HUMAN_SKIN_TONES.length;
        rig.skinMat.color.set(HUMAN_SKIN_TONES[skinIdx]);
        rig.faceMat.map = this.faceTextures[skinIdx];
        rig.faceMat.needsUpdate = true;
        rig.visorMesh.visible = (h % 4 === 0) && p.role !== 'OL';
      }

      const isLineman = p.role === 'OL' || p.role === 'DL';
      const isHeavySkill = p.role === 'TE' || p.role === 'LB';
      const scaleW = isLineman ? 1.24 : isHeavySkill ? 1.07 : 0.96;
      const scaleH = isLineman ? 1.06 : isHeavySkill ? 1.03 : 1.0;
      rig.bodyRoot.scale.set(scaleW, scaleH, scaleW);

      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 0.65) {
        const targetYaw = Math.atan2(-p.vy, p.vx);
        let diff = targetYaw - rig.facingAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rig.facingAngle += diff * Math.min(1, dt * 14);
      } else {
        const restYaw = p.side === 'OFF' ? 0 : Math.PI;
        let diff = restYaw - rig.facingAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rig.facingAngle += diff * Math.min(1, dt * 10);
      }

      const spinActive = (p.spinTimer ?? 0) > 0;
      const spinOffset = spinActive ? ((0.44 - (p.spinTimer ?? 0)) / 0.44) * Math.PI * 2.2 : 0;
      rig.bodyRoot.rotation.y = rig.facingAngle + spinOffset;

      const isSliding = (p.slideTimer ?? 0) > 0;
      const isDiving = (p.offDiveTimer ?? 0) > 0 || p.diveTimer > 0;
      const isPreSnap = state.phase === 'PRE_SNAP';
      const isCarrying = state.ball.carrierId === p.id;

      let targetHipY = 0;
      let targetBodyPitch = 0;
      let targetUpperPitch = 0;
      let lHipZ = 0, rHipZ = 0;
      let lKneeZ = 0, rKneeZ = 0;
      let lShZ = 0, rShZ = 0;
      let lElbZ = 0.45, rElbZ = 0.45;
      let onGroundSkidding = false;

      if (isSliding) {
        // Authentic NFL feet-first figure-4 baseball slide skimming directly across the turf!
        onGroundSkidding = true;
        const slideRem = p.slideTimer ?? 0;
        const slideProg = clamp(1 - slideRem / 0.58, 0, 1);
        const dropEase = clamp(slideProg / 0.22, 0, 1);
        const turfBounce = slideProg > 0.16 && slideProg < 0.42 ? Math.sin(slideProg * 36) * 0.035 : 0;

        targetBodyPitch = 1.18 * dropEase; // lean back onto hip, kicking cleats forward!
        targetHipY = -0.11 * dropEase + turfBounce; // pelvis right on top of the grass blades
        targetUpperPitch = -0.46 * dropEase; // chin & helmet tucked up safely off the turf
        // Left leg straight out in front carving through the grass; right leg tucked in figure-4!
        lHipZ = 0.34;
        lKneeZ = -0.10;
        rHipZ = 0.52;
        rKneeZ = -1.42;
        lShZ = 0.38;
        lElbZ = 1.12;
        rShZ = 0.24;
        rElbZ = 1.65;
      } else if (isDiving) {
        // Realistic 2-phase headfirst dive: airborne lunge -> hard ground impact & belly-skid across grass!
        const isOffDive = (p.offDiveTimer ?? 0) > 0;
        const diveRem = isOffDive ? (p.offDiveTimer ?? 0) : p.diveTimer;
        const diveMax = isOffDive ? 0.52 : 0.50;
        const diveProg = clamp(1 - diveRem / diveMax, 0, 1);

        if (diveProg < 0.38) {
          // Phase 1: Airborne forward lunge
          targetBodyPitch = -1.16;
          targetHipY = 0.32;
          targetUpperPitch = 0.08;
          lHipZ = -0.25; rHipZ = -0.12;
          lKneeZ = -0.32; rKneeZ = -0.22;
          lShZ = 2.4; rShZ = isCarrying ? 1.85 : 2.4;
          lElbZ = 0.2; rElbZ = isCarrying ? 0.85 : 0.2;
        } else {
          // Phase 2: Ground contact & chest/hip belly-skid across the grass!
          onGroundSkidding = true;
          const impactBounce = diveProg < 0.56 ? Math.sin((diveProg - 0.38) * 35) * 0.045 : 0;
          targetBodyPitch = -1.46; // flat parallel along the turf
          targetHipY = 0.08 + impactBounce;
          targetUpperPitch = 0.20; // helmet skimming just above the grass
          lHipZ = -0.04; rHipZ = 0.06;
          lKneeZ = -0.22; rKneeZ = -0.28;
          lShZ = 2.15; rShZ = isCarrying ? 1.55 : 2.15;
          lElbZ = 0.38; rElbZ = isCarrying ? 1.15 : 0.38;
        }
      } else if (speed > 0.55) {
        rig.stridePhase += dt * (5.2 + speed * 1.15);
        const sAmp = clamp(speed / 8.8, 0.28, 0.92);
        const sinP = Math.sin(rig.stridePhase);
        const cosP = Math.cos(rig.stridePhase);

        targetUpperPitch = -0.22 - sAmp * 0.1;
        targetHipY = Math.abs(cosP) * 0.06 - 0.04;

        lHipZ = sinP * sAmp * 0.85;
        rHipZ = -sinP * sAmp * 0.85;

        lKneeZ = -clamp(0.18 + Math.max(0, -cosP) * 1.15 * sAmp, 0.08, 1.35);
        rKneeZ = -clamp(0.18 + Math.max(0, cosP) * 1.15 * sAmp, 0.08, 1.35);

        lShZ = -sinP * sAmp * 0.78;
        rShZ = isCarrying ? 0.35 : sinP * sAmp * 0.78;
        lElbZ = 1.25 + Math.max(0, -sinP) * 0.35;
        rElbZ = isCarrying ? 1.55 : 1.25 + Math.max(0, sinP) * 0.35;
      } else if (isPreSnap) {
        if (isLineman) {
          targetHipY = -0.24;
          targetUpperPitch = -0.62;
          lHipZ = 0.65; rHipZ = 0.35;
          lKneeZ = -0.95; rKneeZ = -0.75;
          lShZ = 0.85; rShZ = 1.1;
          lElbZ = 0.55; rElbZ = 0.25;
        } else if (p.role === 'QB') {
          targetHipY = -0.09;
          targetUpperPitch = -0.18;
          lHipZ = 0.26; rHipZ = 0.16;
          lKneeZ = -0.42; rKneeZ = -0.32;
          lShZ = 0.45; rShZ = 0.45;
          lElbZ = 1.15; rElbZ = 1.15;
        } else {
          targetHipY = -0.12;
          targetUpperPitch = -0.28;
          lHipZ = 0.38; rHipZ = -0.12;
          lKneeZ = -0.52; rKneeZ = -0.25;
          lShZ = 0.25; rShZ = 0.35;
          lElbZ = 0.95; rElbZ = 0.95;
        }
      } else {
        targetHipY = -0.05;
        targetUpperPitch = -0.1;
        lHipZ = 0.14; rHipZ = 0.14;
        lKneeZ = -0.26; rKneeZ = -0.26;
        lShZ = 0.12; rShZ = isCarrying ? 0.35 : 0.12;
        lElbZ = 0.7; rElbZ = isCarrying ? 1.5 : 0.7;
      }

      if (p.role === 'QB' && state.ball.inAir && state.ball.elapsed < 0.34) {
        const tp = state.ball.elapsed / 0.34;
        rShZ = 2.45 - tp * 1.45;
        rElbZ = 0.35 + tp * 0.45;
      }

      if ((p.stiffArmTimer ?? 0) > 0) {
        lShZ = 1.55;
        lElbZ = 0.08;
      } else if ((p.swatTimer ?? 0) > 0) {
        lShZ = 2.6; rShZ = 2.6;
        lElbZ = 0.18; rElbZ = 0.18;
      }

      // Ground-contact interaction: stamp persistent dark turf skid marks & elongate body AO shadow when sliding/skidding!
      if (onGroundSkidding) {
        rig.shadowMesh.scale.set(1.55, 0.92, 1);
        rig.shadowMesh.rotation.z = rig.facingAngle;
        if (speed > 1.1) {
          const wx = rig.root.position.x;
          const wz = rig.root.position.z;
          if (Math.hypot(wx - rig.lastSkidX, wz - rig.lastSkidZ) > 0.52) {
            rig.lastSkidX = wx;
            rig.lastSkidZ = wz;
            this.stampTurfSkid(wx, wz, rig.facingAngle, isSliding ? 1.15 : 1.0);
          }
        }
      } else {
        rig.shadowMesh.scale.set(1, 1, 1);
        rig.lastSkidX = -999;
        rig.lastSkidZ = -999;
      }

      const jRate = 16;
      rig.bodyRoot.position.y = THREE.MathUtils.damp(rig.bodyRoot.position.y, targetHipY, onGroundSkidding ? 18 : 12, dt);
      rig.bodyRoot.rotation.z = THREE.MathUtils.damp(rig.bodyRoot.rotation.z, targetBodyPitch, onGroundSkidding ? 18 : 14, dt);
      rig.upperBody.rotation.z = THREE.MathUtils.damp(rig.upperBody.rotation.z, targetUpperPitch, 14, dt);

      rig.leftHip.rotation.z = THREE.MathUtils.damp(rig.leftHip.rotation.z, lHipZ, jRate, dt);
      rig.rightHip.rotation.z = THREE.MathUtils.damp(rig.rightHip.rotation.z, rHipZ, jRate, dt);
      rig.leftKnee.rotation.z = THREE.MathUtils.damp(rig.leftKnee.rotation.z, lKneeZ, jRate, dt);
      rig.rightKnee.rotation.z = THREE.MathUtils.damp(rig.rightKnee.rotation.z, rKneeZ, jRate, dt);

      rig.leftShoulder.rotation.z = THREE.MathUtils.damp(rig.leftShoulder.rotation.z, lShZ, jRate, dt);
      rig.rightShoulder.rotation.z = THREE.MathUtils.damp(rig.rightShoulder.rotation.z, rShZ, jRate, dt);
      rig.leftElbow.rotation.z = THREE.MathUtils.damp(rig.leftElbow.rotation.z, lElbZ, jRate, dt);
      rig.rightElbow.rotation.z = THREE.MathUtils.damp(rig.rightElbow.rotation.z, rElbZ, jRate, dt);

      rig.bodyRoot.rotation.x = p.stunTimer > 0 ? Math.sin(now * 0.03) * 0.22 : 0;
      rig.carriedBall.visible = isCarrying;

      if (p.isUserControlled) {
        rig.userRingMesh.visible = true;
        const isRunner =
          state.isIntReturn ? p.id === state.ball.carrierId : p.side === 'OFF';
        const targetTex = isRunner ? this.userRingOffTex : this.userRingDefTex;
        if (rig.userRingMat.map !== targetTex) {
          rig.userRingMat.map = targetTex;
          rig.userRingMat.needsUpdate = true;
        }
        rig.userRingMesh.rotation.z = rig.facingAngle;
      } else {
        rig.userRingMesh.visible = false;
      }

      if ((p.catchGraceTimer ?? 0) > 0) {
        rig.auraRing.visible = true;
        rig.auraRingMat.color.setHex(0x10b981);
      } else if (spinActive) {
        rig.auraRing.visible = true;
        rig.auraRingMat.color.setHex(0xa855f7);
      } else if ((p.stiffArmTimer ?? 0) > 0) {
        rig.auraRing.visible = true;
        rig.auraRingMat.color.setHex(0xea580c);
      } else if ((p.hitStickTimer ?? 0) > 0) {
        rig.auraRing.visible = true;
        rig.auraRingMat.color.setHex(0xdc2626);
      } else if (p.jukeTimer > 0) {
        rig.auraRing.visible = true;
        rig.auraRingMat.color.setHex(0xeab308);
      } else {
        rig.auraRing.visible = false;
      }

      if (p.receiverKey && canShowRecBadges) {
        const mat = rig.badgeSprite.material as THREE.SpriteMaterial;
        const targetTex = this.badgeTextures[p.receiverKey];
        if (mat.map !== targetTex) {
          mat.map = targetTex;
          mat.needsUpdate = true;
        }
        rig.badgeSprite.visible = true;
        rig.badgeSprite.position.y = 2.82 + Math.sin(now * 0.006 + p.jersey) * 0.06;
      } else {
        rig.badgeSprite.visible = false;
      }
    }

    this.playerRigs.forEach((rig, id) => {
      if (!activeIds.has(id)) rig.root.visible = false;
    });

    // 5. Spiraling Pro Football in Flight
    if (state.ball.inAir) {
      const bx = toWorldX(state.ball.x);
      const by = Math.max(0.42, state.ball.z * 1.12 + 0.82);
      const bz = toWorldZ(state.ball.y);

      this.flyingBall.visible = true;
      this.flyingBall.position.set(bx, by, bz);

      const t = clamp(state.ball.elapsed / Math.max(0.05, state.ball.flightTime), 0, 1);
      const dx = state.ball.targetX - state.ball.startX;
      const dz = state.ball.targetY - state.ball.startY;
      const horizDist = Math.max(0.5, Math.hypot(dx, dz));
      const slopeY = (1 - 2 * t) * 0.55;
      _v1.set(dx / horizDist, slopeY, dz / horizDist).normalize();
      _v2.set(bx + _v1.x, by + _v1.y, bz + _v1.z);
      this.flyingBall.lookAt(_v2);
      this.flyingBall.rotateY(Math.PI / 2);
      this.spiralAngle += dt * 32;
      this.flyingBall.rotateX(this.spiralAngle);

      this.flyingBallShadow.visible = true;
      this.flyingBallShadow.position.set(bx, 0.032, bz);
      const sScale = clamp(1.1 - state.ball.z * 0.07, 0.45, 1.1);
      this.flyingBallShadow.scale.set(sScale, sScale, 1);
    } else {
      this.flyingBall.visible = false;
      this.flyingBallShadow.visible = false;
    }

    // 6. Realistic Dark Crumb-Rubber Turf Pellets & Grass Blade Kick-Up
    const pCount = Math.min(MAX_PARTICLES, state.particles.length);
    this.particleMesh.count = pCount;
    for (let i = 0; i < pCount; i++) {
      const pt = state.particles[i];
      const lifeRatio = clamp(pt.life / Math.max(0.01, pt.maxLife), 0, 1);
      const height = Math.sin((1 - lifeRatio) * Math.PI) * 1.15 + 0.08;
      _v1.set(toWorldX(pt.x), height, toWorldZ(pt.y));
      _quat.setFromAxisAngle(_up, (1 - lifeRatio) * 9 + i);
      const s = (0.55 + pt.size * 0.14) * lifeRatio;
      _scale.set(s, s, s);
      _mat4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      _color.setHex(TURF_PELLET_COLORS[i % TURF_PELLET_COLORS.length]);
      this.particleMesh.setColorAt(i, _color);
    }
    if (pCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 7. Touchdown Stadium Light Pulse
    if (this.crowdCheerTimer > 0) {
      this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
      this.stadiumCheerFlashLight.intensity = Math.abs(Math.sin(now * 0.016)) * 18;
    } else {
      this.stadiumCheerFlashLight.intensity = 0;
    }

    // 8. Authentic Live TV Broadcast / Madden Camera Tracking (180° whip-turn on Interception Returns!)
    const focusX = toWorldX(state.phase === 'PRE_SNAP' ? state.losX : state.ball.x);
    const focusZ = toWorldZ(state.phase === 'PRE_SNAP' ? HALF_FIELD_W : state.ball.y);
    const focusY = state.ball.inAir ? clamp(state.ball.z * 0.42, 0, 4.0) : 0;

    if (state.phase === 'PRE_SNAP') {
      this.camOrbitAngle = 0;
    } else {
      const targetOrbit = state.isIntReturn ? Math.PI : 0;
      this.camOrbitAngle = THREE.MathUtils.damp(this.camOrbitAngle, targetOrbit, 6.2, dt);
    }

    if (this.cameraMode === 'BEHIND_QB') {
      const isOpenFieldRun =
        state.phase === 'LIVE' &&
        !state.ball.inAir &&
        state.ball.carrierId !== null &&
        (Boolean(state.isIntReturn) || state.ball.carrierId !== 'off_qb');

      const backDist = state.ball.inAir ? 16.8 : isOpenFieldRun ? 13.0 : 14.8;
      const camHeight = state.ball.inAir ? 9.2 + focusY * 0.45 : isOpenFieldRun ? 6.9 : 8.1;
      const lateralFollow = isOpenFieldRun ? 0.68 : 0.48;

      const cosA = Math.cos(this.camOrbitAngle);
      const sinA = Math.sin(this.camOrbitAngle);
      const lookAhead = isOpenFieldRun ? 12.5 : 15.0;

      const desiredX = clamp(focusX - cosA * backDist, -71, 71);
      const desiredZ = clamp(focusZ * lateralFollow + sinA * backDist * 0.65, -24, 24);

      _v1.set(desiredX, camHeight, desiredZ);
      _v2.set(
        clamp(focusX + cosA * lookAhead, -64, 64),
        1.85 + focusY * 0.35,
        clamp(focusZ * 0.76, -21, 21)
      );
    } else {
      const desiredX = clamp(focusX + (state.isIntReturn ? -3.5 : 3.5), -48, 48);
      _v1.set(desiredX, 22.5, 36.5);
      _v2.set(clamp(focusX + (state.isIntReturn ? -3.5 : 3.5), -52, 52), 1.1, clamp(focusZ * 0.25, -8, 8));
    }

    const isSwingingAround = Boolean(state.isIntReturn) && Math.abs(this.camOrbitAngle - Math.PI) > 0.08;
    if (!this.camInitialized) {
      this.camPos.copy(_v1);
      this.camLook.copy(_v2);
      this.camInitialized = true;
    } else {
      const smooth = isSwingingAround ? 8.8 : state.ball.inAir ? 4.4 : 6.0;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _v1.x, smooth, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _v1.y, smooth, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _v1.z, smooth, dt);

      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _v2.x, smooth + 1.5, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _v2.y, smooth + 1.5, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _v2.z, smooth + 1.5, dt);
    }

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    if (!this.isSoftwareGl) {
      this.keyLight.position.set(focusX + 14, 48, 26);
      this.keyLight.target.position.set(focusX, 0, 0);
      this.keyLight.target.updateMatrixWorld();
    }

    // 9. Render via Broadcast Post-Processing Composer on GPU, or Direct Render on Software WebGL
    if (this.composer && !this.isSoftwareGl) {
      if (this.broadcastPass) {
        this.broadcastPass.uniforms.uTime.value = this.elapsedSec;
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();

    for (const rig of this.rigPool) {
      if (rig.numberTex) rig.numberTex.dispose();
      rig.torsoMat.dispose();
      rig.shouldersMat.dispose();
      rig.pantsMat.dispose();
      rig.skinMat.dispose();
      rig.faceMat.dispose();
      rig.helmetMat.dispose();
      rig.helmetStripeMat.dispose();
      rig.userRingMat.dispose();
      rig.auraRingMat.dispose();
      (rig.badgeSprite.material as THREE.Material).dispose();
    }
    this.playerRigs.clear();

    if (this.leftEndzoneMat.map) this.leftEndzoneMat.map.dispose();
    if (this.rightEndzoneMat.map) this.rightEndzoneMat.map.dispose();
    if (this.midfieldLogoMat.map) this.midfieldLogoMat.map.dispose();

    for (const tex of this.sharedTextures) tex.dispose();
    for (const geo of this.sharedGeos) geo.dispose();
    for (const mat of this.sharedMats) mat.dispose();

    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.envRenderTarget.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
