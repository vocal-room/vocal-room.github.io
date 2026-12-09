// =====================================================================
// VocalRoom 3D Anime VRM Idol Engine (Three.js + @pixiv/three-vrm 3.6.1)
//  - Self-hosted local ES Module (zero CDN, strict CSP script-src 'self')
//  - Unified VRM 0.x & VRM 1.0 normalized-bone kinematics (verified xzSign)
//  - Real-time singing & speech lip-sync (aa / ih / ou / ee / oh)
//  - 6 rich continuous animation states + 4-bar cheerleading & 4-phrase idol dance
//  - 5 distinct personality drag reactions + SpringBone hair/skirt physics
//  - IndexedDB custom .vrm storage (vr_vrm_models_v1)
// =====================================================================

import * as THREE from '../vendor/vrm/three.module.min.js';
import { GLTFLoader } from '../vendor/vrm/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '../vendor/vrm/three-vrm.module.min.js';

export const VRM_BUILTIN_MODELS = [
  {
    id: 'victoria',
    label: '櫻光 3D（偶像裝）',
    subtitle: 'VRoid CC0 偶像歌姬 · 粉金側馬尾',
    url: '/static/vendor/vrm/Victoria_Rubin.vrm'
  },
  {
    id: 'shiori',
    label: '星織 3D（休閒裝）',
    subtitle: 'VRM 1.0 官方歌姬 · 長髮休閒風',
    url: '/static/vendor/vrm/VRM1_Constraint_Twist_Sample.vrm'
  }
];

// ---------- IndexedDB Custom .vrm Storage (vr_vrm_models_v1) ----------
const VRM_DB_NAME = 'vr_vrm_models_v1';
const VRM_DB_STORE = 'models';
const VRM_DB_VER = 1;

function openVrmDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(VRM_DB_NAME, VRM_DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VRM_DB_STORE)) {
        db.createObjectStore(VRM_DB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function vrmDbSave(name, arrayBuffer) {
  const db = await openVrmDb();
  const cleanName = String(name || '自訂老婆.vrm').replace(/\.vrm$/i, '').trim().slice(0, 28) || '自訂老婆';
  const id = 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const bytes = arrayBuffer instanceof ArrayBuffer
    ? arrayBuffer.slice(0)
    : (arrayBuffer && arrayBuffer.buffer ? arrayBuffer.buffer.slice(arrayBuffer.byteOffset, arrayBuffer.byteOffset + arrayBuffer.byteLength) : new ArrayBuffer(0));
  const rec = {
    id,
    name: cleanName,
    size: bytes.byteLength,
    addedAt: Date.now(),
    bytes
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(VRM_DB_STORE, 'readwrite');
    tx.objectStore(VRM_DB_STORE).put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB save failed'));
  });
  db.close();
  return { id: rec.id, name: rec.name, size: rec.size, addedAt: rec.addedAt };
}

export async function vrmDbList() {
  try {
    const db = await openVrmDb();
    const list = await new Promise((resolve, reject) => {
      const tx = db.transaction(VRM_DB_STORE, 'readonly');
      const req = tx.objectStore(VRM_DB_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list
      .map(r => ({ id: r.id, name: r.name, size: r.size || 0, addedAt: r.addedAt || 0 }))
      .sort((a, b) => b.addedAt - a.addedAt);
  } catch (_) {
    return [];
  }
}

export async function vrmDbLoad(id) {
  try {
    const db = await openVrmDb();
    const rec = await new Promise((resolve, reject) => {
      const tx = db.transaction(VRM_DB_STORE, 'readonly');
      const req = tx.objectStore(VRM_DB_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec && rec.bytes ? rec.bytes : null;
  } catch (_) {
    return null;
  }
}

export async function vrmDbDelete(id) {
  try {
    const db = await openVrmDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(VRM_DB_STORE, 'readwrite');
      tx.objectStore(VRM_DB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch (_) {
    return false;
  }
}

// ---------- Kinematics Helpers ----------
const BONE_NAMES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder',
  'leftUpperArm', 'rightUpperArm',
  'leftLowerArm', 'rightLowerArm',
  'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg',
  'leftLowerLeg', 'rightLowerLeg',
  'leftFoot', 'rightFoot'
];

const EXPR_CANONICAL = [
  'aa', 'ih', 'ou', 'ee', 'oh',
  'happy', 'angry', 'sad', 'relaxed', 'surprised',
  'blink', 'blinkLeft', 'blinkRight'
];

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function expAlpha(speed, dt) {
  return 1 - Math.exp(-speed * dt);
}

// Create target pose map initialized to zero
function makeEmptyPose() {
  const p = {};
  for (let i = 0; i < BONE_NAMES.length; i++) {
    p[BONE_NAMES[i]] = [0, 0, 0];
  }
  return p;
}

function resetPose(p) {
  for (let i = 0; i < BONE_NAMES.length; i++) {
    const arr = p[BONE_NAMES[i]];
    arr[0] = 0;
    arr[1] = 0;
    arr[2] = 0;
  }
}

function setBone(p, name, x, y, z) {
  const arr = p[name];
  if (!arr) return;
  arr[0] = x;
  arr[1] = y;
  arr[2] = z;
}

function addBone(p, name, x, y, z) {
  const arr = p[name];
  if (!arr) return;
  arr[0] += x;
  arr[1] += y;
  arr[2] += z;
}

// ---------- 3D VRM Stage Controller ----------
export function createVrmMascotStage(canvas, opts = {}) {
  const width = Math.max(80, opts.width || 186);
  const height = Math.max(100, opts.height || 230);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'default',
    premultipliedAlpha: true
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, width / height, 0.1, 20);
  camera.position.set(0, 1.0, 3.6);
  camera.lookAt(0, 0.9, 0);

  // Crisp 3-point anime lighting tuned for #0a0b0e OLED dark backdrop
  const keyLight = new THREE.DirectionalLight(0xfff7ee, 1.38);
  keyLight.position.set(1.2, 2.2, 2.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xaab8ff, 0.78);
  rimLight.position.set(-1.5, 1.85, -2.1);
  scene.add(rimLight);

  const hemiLight = new THREE.HemisphereLight(0xf0f4ff, 0x3b3658, 0.78);
  scene.add(hemiLight);

  // Root pivot group so we can apply yaw, vertical hop/sit offset, and drag pendulum tilt cleanly
  const rootPivot = new THREE.Group();
  scene.add(rootPivot);

  const lookAtTarget = new THREE.Object3D();
  lookAtTarget.position.set(0, 1.45, 2.5);
  scene.add(lookAtTarget);

  // Runtime state
  let vrm = null;
  let xzSign = 1; // +1 for VRM 1.0, -1 for VRM 0.x after VRMUtils.rotateVRM0(vrm)
  let modelHeight = 1.6;
  let modelBaseY = 0;
  let headWorldY = 1.4;
  let exprKeyMap = {};
  let loadSeq = 0;
  let disposed = false;
  let modelMeta = { title: '', version: '' };

  // Smoothed pose state (canonical VRM 1.0 axes)
  const curPose = makeEmptyPose();
  const tgtPose = makeEmptyPose();
  const curExpr = {};
  const tgtExpr = {};
  for (let i = 0; i < EXPR_CANONICAL.length; i++) {
    curExpr[EXPR_CANONICAL[i]] = 0;
    tgtExpr[EXPR_CANONICAL[i]] = 0;
  }

  let curRootY = 0;
  let curRootYaw = 0;
  let curRootTiltZ = 0;
  let curRootX = 0;
  let animTime = 0;

  // Natural blink state
  let blinkPhase = 0; // 0=open, 1=closing, 2=hold, 3=opening
  let blinkT = 0;
  let blinkVal = 0;
  let nextBlinkIn = 2.6 + Math.random() * 2.5;
  let doubleBlink = false;

  // Framing helper
  function frameCamera() {
    if (!vrm) return;
    const aspect = camera.aspect || (width / height);
    // Reserve generous headroom (+25%) for high-V cheerleading hands & hops!
    const h = Math.max(1.15, modelHeight);
    const frameH = h * 1.32;
    const centerY = modelBaseY + h * 0.56;
    const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const distV = (frameH * 0.5) / Math.tan(halfFovRad);
    // Ensure raised cheer arms (±0.44m) never clip horizontally on narrow canvases
    const halfHoriFov = Math.atan(Math.tan(halfFovRad) * aspect);
    const distH = 0.50 / Math.max(0.12, Math.tan(halfHoriFov));
    const dist = Math.max(distV, distH) * 1.03;

    camera.position.set(0, centerY + 0.03, dist);
    camera.lookAt(0, centerY, 0);
    camera.updateProjectionMatrix();
  }

  function buildExprLookup(vrmObj) {
    const map = {};
    const em = vrmObj && vrmObj.expressionManager;
    if (!em || !em.expressionMap) return map;
    const keys = Object.keys(em.expressionMap);
    for (let i = 0; i < keys.length; i++) {
      map[keys[i].toLowerCase()] = keys[i];
    }
    return map;
  }

  function applySafeExpr(name, value) {
    if (!vrm || !vrm.expressionManager) return;
    const actualKey = exprKeyMap[name.toLowerCase()];
    if (!actualKey) return;
    try {
      vrm.expressionManager.setValue(actualKey, clamp(value, 0, 1));
    } catch (_) {}
  }

  function disposeCurrentVrm() {
    if (!vrm) return;
    try {
      rootPivot.remove(vrm.scene);
      VRMUtils.deepDispose(vrm.scene);
    } catch (_) {}
    vrm = null;
    exprKeyMap = {};
  }

  async function loadModel(source) {
    const mySeq = ++loadSeq;
    let ab;
    if (typeof source === 'string') {
      const resp = await fetch(source);
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ' loading ' + source);
      ab = await resp.arrayBuffer();
    } else if (source instanceof ArrayBuffer) {
      ab = source;
    } else if (source && source.buffer instanceof ArrayBuffer) {
      ab = source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength);
    } else {
      throw new Error('Unsupported VRM source');
    }

    if (disposed || mySeq !== loadSeq) return null;

    const loader = new GLTFLoader();
    loader.register(parser => new VRMLoaderPlugin(parser));
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(ab, '', resolve, reject);
    });

    if (disposed || mySeq !== loadSeq) {
      try { VRMUtils.deepDispose(gltf.scene); } catch (_) {}
      return null;
    }

    const nextVrm = gltf.userData && gltf.userData.vrm;
    if (!nextVrm || !nextVrm.humanoid) {
      try { VRMUtils.deepDispose(gltf.scene); } catch (_) {}
      throw new Error('File is not a valid VRM humanoid model');
    }

    // Rotate VRM 0.x 180° around Y so both VRM 0.x & VRM 1.0 face +Z camera!
    VRMUtils.rotateVRM0(nextVrm);
    const metaVer = String(nextVrm.meta && nextVrm.meta.metaVersion ? nextVrm.meta.metaVersion : '0');
    const nextXzSign = metaVer === '0' ? -1 : 1;

    // Reset previous model and mount new model
    disposeCurrentVrm();
    vrm = nextVrm;
    xzSign = nextXzSign;
    exprKeyMap = buildExprLookup(vrm);
    modelMeta = {
      title: String((vrm.meta && (vrm.meta.name || vrm.meta.title)) || 'VRM Idol'),
      version: metaVer
    };

    // Disable frustum culling on skinned meshes so high jumps/gestures never pop out
    vrm.scene.traverse(obj => {
      if (obj.isMesh) obj.frustumCulled = false;
    });

    // Put arms into natural relaxed pose BEFORE measuring bounding box
    vrm.humanoid.resetNormalizedPose();
    const lArm = vrm.humanoid.getNormalizedBoneNode('leftUpperArm');
    const rArm = vrm.humanoid.getNormalizedBoneNode('rightUpperArm');
    if (lArm) lArm.rotation.set(0.06 * xzSign, 0, -1.18 * xzSign, 'XYZ');
    if (rArm) rArm.rotation.set(0.06 * xzSign, 0, 1.18 * xzSign, 'XYZ');

    rootPivot.position.set(0, 0, 0);
    rootPivot.rotation.set(0, 0, 0);
    rootPivot.add(vrm.scene);

    vrm.update(0.016);
    vrm.scene.updateMatrixWorld(true);

    // Measure actual bounding box and align feet to y = 0
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const minY = isFinite(box.min.y) ? box.min.y : 0;
    const maxY = isFinite(box.max.y) ? box.max.y : 1.6;
    vrm.scene.position.y -= minY;
    vrm.scene.updateMatrixWorld(true);

    modelBaseY = 0;
    modelHeight = clamp(maxY - minY, 1.0, 2.3);

    const headNode = vrm.humanoid.getNormalizedBoneNode('head');
    if (headNode) {
      const hv = new THREE.Vector3();
      headNode.getWorldPosition(hv);
      headWorldY = hv.y;
    } else {
      headWorldY = modelHeight * 0.86;
    }

    if (vrm.lookAt) {
      vrm.lookAt.target = lookAtTarget;
    }

    // Seed current pose smoothly to natural relaxed idle so there is ZERO T-pose flash!
    resetPose(curPose);
    setBone(curPose, 'leftUpperArm', 0.06, -0.04, -1.18);
    setBone(curPose, 'rightUpperArm', 0.06, 0.04, 1.18);
    setBone(curPose, 'leftLowerArm', 0, -0.22, 0);
    setBone(curPose, 'rightLowerArm', 0, 0.22, 0);
    curRootY = 0;
    curRootYaw = 0;
    curRootTiltZ = 0;
    curRootX = 0;

    frameCamera();
    renderer.render(scene, camera);
    return modelMeta;
  }

  // ---------- Natural Blink Step ----------
  function stepBlink(dt, forceSleepy) {
    if (forceSleepy) {
      blinkVal = lerp(blinkVal, 0.88, clamp(dt * 6, 0, 1));
      return;
    }
    if (blinkPhase === 0) {
      nextBlinkIn -= dt;
      if (nextBlinkIn <= 0) {
        blinkPhase = 1;
        blinkT = 0;
        doubleBlink = Math.random() < 0.20;
      } else {
        blinkVal = Math.max(0, blinkVal - dt * 11);
      }
    } else if (blinkPhase === 1) {
      blinkT += dt;
      blinkVal = clamp(blinkT / 0.072, 0, 1);
      if (blinkT >= 0.072) { blinkPhase = 2; blinkT = 0; }
    } else if (blinkPhase === 2) {
      blinkT += dt;
      blinkVal = 1;
      if (blinkT >= 0.028) { blinkPhase = 3; blinkT = 0; }
    } else if (blinkPhase === 3) {
      blinkT += dt;
      blinkVal = 1 - clamp(blinkT / 0.095, 0, 1);
      if (blinkT >= 0.095) {
        blinkVal = 0;
        if (doubleBlink) {
          doubleBlink = false;
          blinkPhase = 1;
          blinkT = 0;
        } else {
          blinkPhase = 0;
          nextBlinkIn = 3.0 + Math.random() * 2.5;
        }
      }
    }
  }

  // ---------- Singing & Speech Lip-Sync ----------
  function computeLipSync(f, t) {
    tgtExpr.aa = 0;
    tgtExpr.ih = 0;
    tgtExpr.ou = 0;
    tgtExpr.ee = 0;
    tgtExpr.oh = 0;

    const singing = !!(f.playing && f.vocalActive);
    const speaking = (f.speakingT || 0) > 0;

    if (singing) {
      const rmsBoost = clamp((f.rms || 0) * 3.8, 0, 0.45);
      const bp = f.beatPhase || 0;
      // Organic syllable opening modulation
      const syll = 0.52 + 0.34 * Math.sin(t * 6.4 + bp * 0.5) + 0.14 * Math.sin(t * 11.2);
      const energy = clamp((f.highNote ? 0.72 : 0.48) + rmsBoost + syll * 0.34, 0.16, 0.96);

      // Cycle naturally across singing vowels per syllable / musical phrase
      const vCycle = (t * 2.6 + bp * 0.35) % 5;
      if (f.highNote) {
        // High notes favor resonant open 'aa' & 'oh'
        const mixOh = 0.5 + 0.5 * Math.sin(t * 2.4);
        tgtExpr.aa = energy * (0.72 + 0.24 * (1 - mixOh));
        tgtExpr.oh = energy * 0.42 * mixOh;
      } else if (vCycle < 1.5) {
        tgtExpr.aa = energy * 0.82;
        tgtExpr.oh = energy * 0.18;
      } else if (vCycle < 2.4) {
        tgtExpr.oh = energy * 0.72;
        tgtExpr.ou = energy * 0.22;
      } else if (vCycle < 3.3) {
        tgtExpr.ih = energy * 0.62;
        tgtExpr.ee = energy * 0.25;
      } else if (vCycle < 4.2) {
        tgtExpr.ee = energy * 0.65;
        tgtExpr.aa = energy * 0.22;
      } else {
        tgtExpr.ou = energy * 0.58;
        tgtExpr.aa = energy * 0.28;
      }
    } else if (speaking) {
      const env = clamp((f.speakingT || 0) * 2.5, 0, 1);
      const ch = Math.max(0, Math.sin(t * 16.5));
      const idx = Math.floor(t * 5.2) % 4;
      const amp = (0.28 + 0.52 * ch) * env;
      if (idx === 0) tgtExpr.aa = amp;
      else if (idx === 1) tgtExpr.ih = amp * 0.8;
      else if (idx === 2) tgtExpr.ou = amp * 0.75;
      else tgtExpr.ee = amp * 0.75;
    }
  }

  // ---------- 6-State + Multi-Phrase 3D Choreography Solver ----------
  function computeTargetPoseAndExpr(f, dt) {
    resetPose(tgtPose);
    for (let i = 0; i < EXPR_CANONICAL.length; i++) tgtExpr[EXPR_CANONICAL[i]] = 0;

    const st = f.state || 'idle';
    const arch = f.archetype || 'genki';
    const t = animTime;
    const bp = f.beatPhase || (t * Math.PI * 3.33); // 1 beat = 2*PI
    const halfBeat = bp * 0.5;
    const facing = f.facing || 1;

    let tRootY = 0;
    let tRootYaw = 0;
    let tRootTiltZ = 0;
    let tRootX = 0;
    let blendSpeed = 10.5;

    // Base natural relaxed standing A-pose (arms smoothly lowered, slight soft elbow bend)
    setBone(tgtPose, 'leftUpperArm', 0.06, -0.05, -1.20);
    setBone(tgtPose, 'rightUpperArm', 0.06, 0.05, 1.20);
    setBone(tgtPose, 'leftLowerArm', 0, -0.22, 0);
    setBone(tgtPose, 'rightLowerArm', 0, 0.22, 0);

    // Subtle chest breathing on every state
    const breath = Math.sin(t * (f.sleepy ? 1.2 : 2.0));
    setBone(tgtPose, 'chest', breath * 0.022, 0, 0);

    // Determine effective choreography mode
    const isCheer = st === 'cheer';
    const isGuitar = (st === 'sing' || st === 'dance') && !!f.guitarOn;
    const isDance = st === 'dance' || (st === 'sing' && !f.guitarOn);

    if (st === 'idle') {
      blendSpeed = 7.5;
      // Calm, graceful stance — ZERO bobblehead wobble!
      const sway = Math.sin(t * 0.65);
      setBone(tgtPose, 'hips', 0, sway * 0.02, sway * 0.014);
      setBone(tgtPose, 'spine', breath * 0.012, -sway * 0.015, -sway * 0.012);
      setBone(tgtPose, 'leftUpperArm', 0.06, -0.06, -1.20 + breath * 0.025);
      setBone(tgtPose, 'rightUpperArm', 0.06, 0.06, 1.20 - breath * 0.025);
      setBone(tgtPose, 'leftLowerArm', 0, -0.24, 0);
      setBone(tgtPose, 'rightLowerArm', 0, 0.24, 0);

      if (f.sleepy) {
        setBone(tgtPose, 'neck', 0.16, 0, 0.08 * Math.sin(t * 0.9));
        setBone(tgtPose, 'head', 0.20, 0, 0.10 * Math.sin(t * 0.9));
        tgtExpr.relaxed = 0.65;
      }
    } else if (isCheer) {
      // ===== 練唱啦啦隊加油舞 (4-Bar BPM-Synced Routine) =====
      blendSpeed = 14.5;
      const barIdx = Math.floor(bp / (Math.PI * 8)) % 4; // 4 beats per bar -> 4 distinct bars
      const beatSin = Math.sin(bp);
      const beatPos = Math.max(0, beatSin);
      const altSin = Math.sin(halfBeat); // alternates +1 / -1 every beat
      tgtExpr.happy = 0.92;

      if (barIdx === 0) {
        // Bar 0: Alternating high-V arm pumps + bouncy hip step!
        const lUp = altSin >= 0 ? 1 : 0;
        const rUp = altSin < 0 ? 1 : 0;
        setBone(tgtPose, 'leftUpperArm', lUp ? 0.14 : -0.35, lUp ? -0.18 : -0.45, lUp ? 0.92 : -0.95);
        setBone(tgtPose, 'leftLowerArm', 0, lUp ? -0.20 : -0.95, 0);
        setBone(tgtPose, 'rightUpperArm', rUp ? 0.14 : -0.35, rUp ? 0.18 : 0.45, rUp ? -0.92 : 0.95);
        setBone(tgtPose, 'rightLowerArm', 0, rUp ? 0.20 : 0.95, 0);
        setBone(tgtPose, 'hips', 0, altSin * 0.12, altSin * 0.07);
        setBone(tgtPose, 'spine', -0.04, -altSin * 0.06, -altSin * 0.05);
        setBone(tgtPose, 'head', -0.05, altSin * 0.08, -altSin * 0.10);
        // Bouncy knees
        const knee = (1 - beatPos) * 0.22;
        setBone(tgtPose, 'leftUpperLeg', -knee * 0.7 - (lUp ? 0.18 * beatPos : 0), 0, 0.05);
        setBone(tgtPose, 'rightUpperLeg', -knee * 0.7 - (rUp ? 0.18 * beatPos : 0), 0, -0.05);
        setBone(tgtPose, 'leftLowerLeg', knee * 1.4 + (lUp ? 0.25 * beatPos : 0), 0, 0);
        setBone(tgtPose, 'rightLowerLeg', knee * 1.4 + (rUp ? 0.25 * beatPos : 0), 0, 0);
        tRootY = beatPos * 0.08;
      } else if (barIdx === 1) {
        // Bar 1: Double High-V Jump Cheer + ecstatic smile!
        const pump = 0.78 + 0.24 * beatPos;
        setBone(tgtPose, 'leftUpperArm', 0.16, -0.16, pump);
        setBone(tgtPose, 'rightUpperArm', 0.16, 0.16, -pump);
        setBone(tgtPose, 'leftLowerArm', 0, -0.18, 0.12 * beatPos);
        setBone(tgtPose, 'rightLowerArm', 0, 0.18, -0.12 * beatPos);
        setBone(tgtPose, 'spine', -0.08 * beatPos, 0, Math.sin(halfBeat) * 0.06);
        setBone(tgtPose, 'head', -0.09 * beatPos, 0, Math.sin(halfBeat) * 0.10);
        const crouch = Math.max(0, -beatSin) * 0.28;
        setBone(tgtPose, 'leftUpperLeg', -crouch + beatPos * 0.12, 0, 0.07);
        setBone(tgtPose, 'rightUpperLeg', -crouch + beatPos * 0.12, 0, -0.07);
        setBone(tgtPose, 'leftLowerLeg', crouch * 1.8 + beatPos * 0.25, 0, 0);
        setBone(tgtPose, 'rightLowerLeg', crouch * 1.8 + beatPos * 0.25, 0, 0);
        tRootY = beatPos * 0.14 - crouch * 0.08;
      } else if (barIdx === 2) {
        // Bar 2: Side-to-side pom-pom wave arms + playful head tilt!
        const wv = Math.sin(bp);
        setBone(tgtPose, 'leftUpperArm', -0.10, -0.15, 0.45 + wv * 0.42);
        setBone(tgtPose, 'leftLowerArm', 0, -0.45, 0.35 + wv * 0.32);
        setBone(tgtPose, 'rightUpperArm', -0.10, 0.15, -0.45 + wv * 0.42);
        setBone(tgtPose, 'rightLowerArm', 0, 0.45, -0.35 + wv * 0.32);
        setBone(tgtPose, 'hips', 0, wv * 0.10, wv * 0.08);
        setBone(tgtPose, 'spine', 0, -wv * 0.05, wv * 0.08);
        setBone(tgtPose, 'head', -0.03, -wv * 0.10, -wv * 0.16);
        tRootX = wv * 0.05;
        tRootY = Math.abs(Math.cos(bp)) * 0.04;
      } else {
        // Bar 3: Cute victory spin / wink & cheer pose!
        const barProg = (bp % (Math.PI * 8)) / (Math.PI * 8);
        if (barProg < 0.42) {
          // Graceful 360° celebratory spin
          tRootYaw = (barProg / 0.42) * Math.PI * 2;
          setBone(tgtPose, 'leftUpperArm', 0.1, -0.1, 0.55);
          setBone(tgtPose, 'rightUpperArm', 0.1, 0.1, -0.55);
          setBone(tgtPose, 'leftLowerArm', 0, -0.45, 0);
          setBone(tgtPose, 'rightLowerArm', 0, 0.45, 0);
          tRootY = Math.sin((barProg / 0.42) * Math.PI) * 0.09;
        } else {
          // Victory pose: right arm raised high, left hand cute on hip, playful wink!
          setBone(tgtPose, 'rightUpperArm', 0.14, 0.18, -0.96);
          setBone(tgtPose, 'rightLowerArm', 0, 0.25, -0.12);
          setBone(tgtPose, 'leftUpperArm', 0.10, -0.25, -0.82);
          setBone(tgtPose, 'leftLowerArm', 0, -1.15, 0);
          setBone(tgtPose, 'hips', 0, 0.16, 0.06);
          setBone(tgtPose, 'spine', -0.04, -0.08, -0.06);
          setBone(tgtPose, 'head', -0.04, -0.12, 0.14);
          tgtExpr.blinkLeft = 0.95;
          tgtExpr.happy = 0.85;
        }
      }
    } else if (isGuitar) {
      // ===== 吉他譜模式彈唱 (Left Fret + Right BPM Strum + Singing Lip-Sync) =====
      blendSpeed = 13;
      const strum = Math.sin(bp * 2); // crisp 8th-note strum
      const groove = Math.sin(halfBeat);
      // Left arm raised in guitar-neck fretting posture
      setBone(tgtPose, 'leftUpperArm', -0.52, -0.42 + groove * 0.06, -0.62);
      setBone(tgtPose, 'leftLowerArm', 0, -1.25 + groove * 0.08, 0.15);
      // Right arm strumming across guitar body in crisp BPM sync
      setBone(tgtPose, 'rightUpperArm', -0.44 + strum * 0.08, 0.52, 0.86);
      setBone(tgtPose, 'rightLowerArm', 0, 1.05 + strum * 0.30, -0.22 + strum * 0.24);
      setBone(tgtPose, 'rightHand', 0, 0, strum * 0.25);
      // Musical torso & head groove
      setBone(tgtPose, 'hips', 0, -0.18 + groove * 0.06, groove * 0.04);
      setBone(tgtPose, 'spine', 0.04, 0.10, groove * 0.04);
      setBone(tgtPose, 'head', 0.04 + Math.max(0, Math.sin(bp)) * 0.07, 0.10, groove * 0.08);
      tRootY = Math.max(0, Math.sin(bp)) * 0.025;
      if (f.highNote) tgtExpr.happy = 0.72;
    } else if (isDance) {
      // ===== 副歌多段偶像編舞 (4 Distinct Musical Phrases — NEVER Monotonous!) =====
      blendSpeed = 12.5;
      const beatSin = Math.sin(bp);
      const beatPos = Math.max(0, beatSin);
      const halfSin = Math.sin(halfBeat);
      const forcedDance = st === 'dance';

      if (!f.vocalActive && !forcedDance && !f.highNote) {
        // Intro / Interlude: relaxed musical listening groove & rhythmic head nod
        setBone(tgtPose, 'hips', 0, halfSin * 0.08, halfSin * 0.05);
        setBone(tgtPose, 'spine', 0.02, -halfSin * 0.04, halfSin * 0.04);
        setBone(tgtPose, 'head', beatPos * 0.10, halfSin * 0.08, -halfSin * 0.08);
        setBone(tgtPose, 'leftUpperArm', 0.05, -0.08, -1.16 + halfSin * 0.06);
        setBone(tgtPose, 'rightUpperArm', -0.28, 0.25, 0.95);
        setBone(tgtPose, 'rightLowerArm', 0, 0.85 + beatPos * 0.10, 0);
        setBone(tgtPose, 'leftLowerArm', 0, -0.28, 0);
        tRootY = beatPos * 0.02;
        tgtExpr.relaxed = 0.45;
      } else {
        // Active vocal / dance showcase: cycle through 4 distinct 2-bar phrases!
        const phraseIdx = Math.floor(bp / (Math.PI * 8)) % 4;
        if (phraseIdx === 0) {
          // Phrase 0 (verse_sway): Right hand holding mic near chest/mouth, left arm graceful sway
          setBone(tgtPose, 'rightUpperArm', -0.68, 0.36, 0.72);
          setBone(tgtPose, 'rightLowerArm', 0, 1.28, 0.12);
          setBone(tgtPose, 'leftUpperArm', -0.10 + halfSin * 0.14, -0.15, -1.02 + halfSin * 0.24);
          setBone(tgtPose, 'leftLowerArm', 0, -0.45 - beatPos * 0.20, 0);
          setBone(tgtPose, 'hips', 0, halfSin * 0.10, halfSin * 0.06);
          setBone(tgtPose, 'spine', -0.02, -halfSin * 0.06, -halfSin * 0.04);
          setBone(tgtPose, 'head', (f.highNote ? -0.10 : 0.02) + beatPos * 0.04, -halfSin * 0.08, halfSin * 0.10);
          // Alternating subtle foot tap
          setBone(tgtPose, 'leftUpperLeg', -beatPos * 0.12, 0, 0.04);
          setBone(tgtPose, 'leftLowerLeg', beatPos * 0.18, 0, 0);
          tRootY = beatPos * 0.032;
          tgtExpr.happy = f.highNote ? 0.80 : 0.42;
        } else if (phraseIdx === 1) {
          // Phrase 1 (two_step): Lively left/right two-step weight shift + rhythmic forearm swings!
          const step = Math.sin(halfBeat);
          setBone(tgtPose, 'hips', 0, step * 0.14, step * 0.08);
          setBone(tgtPose, 'spine', 0, -step * 0.08, -step * 0.05);
          setBone(tgtPose, 'leftUpperArm', -0.35 + step * 0.25, -0.25, -0.82 + step * 0.22);
          setBone(tgtPose, 'leftLowerArm', 0, -0.85 - step * 0.32, 0);
          setBone(tgtPose, 'rightUpperArm', -0.35 - step * 0.25, 0.25, 0.82 + step * 0.22);
          setBone(tgtPose, 'rightLowerArm', 0, 0.85 - step * 0.32, 0);
          setBone(tgtPose, 'leftUpperLeg', -Math.max(0, step) * 0.32, 0, 0.06);
          setBone(tgtPose, 'leftLowerLeg', Math.max(0, step) * 0.42, 0, 0);
          setBone(tgtPose, 'rightUpperLeg', -Math.max(0, -step) * 0.32, 0, -0.06);
          setBone(tgtPose, 'rightLowerLeg', Math.max(0, -step) * 0.42, 0, 0);
          setBone(tgtPose, 'head', -0.02, -step * 0.10, -step * 0.10);
          tRootX = step * 0.07;
          tRootY = beatPos * 0.048;
          tgtExpr.happy = 0.58;
        } else if (phraseIdx === 2) {
          // Phrase 2 (idol_wave): Double-beat bounce + graceful overhead idol wave + playful wink!
          const wv = Math.sin(bp);
          setBone(tgtPose, 'rightUpperArm', 0.10, 0.18, -0.78 + wv * 0.28);
          setBone(tgtPose, 'rightLowerArm', 0, 0.38, -0.28 + wv * 0.36);
          setBone(tgtPose, 'leftUpperArm', 0.06, -0.26, -0.85);
          setBone(tgtPose, 'leftLowerArm', 0, -1.12, 0);
          setBone(tgtPose, 'hips', 0, -0.10 + halfSin * 0.08, halfSin * 0.07);
          setBone(tgtPose, 'spine', -0.03, 0.06, -halfSin * 0.06);
          setBone(tgtPose, 'head', -0.04, 0.08, 0.12 * Math.sign(halfSin || 1));
          const bounce = Math.abs(Math.sin(bp));
          setBone(tgtPose, 'leftUpperLeg', -(1 - bounce) * 0.14, 0, 0.04);
          setBone(tgtPose, 'rightUpperLeg', -(1 - bounce) * 0.14, 0, -0.04);
          setBone(tgtPose, 'leftLowerLeg', (1 - bounce) * 0.28, 0, 0);
          setBone(tgtPose, 'rightLowerLeg', (1 - bounce) * 0.28, 0, 0);
          tRootY = bounce * 0.055;
          tgtExpr.happy = 0.78;
          if (halfSin > 0.65) tgtExpr.blinkRight = 0.92;
        } else {
          // Phrase 3 (chorus_bloom): High-note reach-to-sky bloom + joyful hip sway + torso turn!
          const bloom = 0.5 + 0.5 * Math.sin(halfBeat);
          const hiBoost = f.highNote ? 0.26 : 0;
          setBone(tgtPose, 'leftUpperArm', -0.18 - bloom * 0.24, -0.22, -0.20 + bloom * 0.85 + hiBoost);
          setBone(tgtPose, 'rightUpperArm', -0.18 - bloom * 0.24, 0.22, 0.20 - bloom * 0.85 - hiBoost);
          setBone(tgtPose, 'leftLowerArm', 0, -0.35 + bloom * 0.18, 0.12 * bloom);
          setBone(tgtPose, 'rightLowerArm', 0, 0.35 - bloom * 0.18, -0.12 * bloom);
          setBone(tgtPose, 'hips', 0, halfSin * 0.15, halfSin * 0.07);
          setBone(tgtPose, 'spine', -0.08 * bloom, -halfSin * 0.08, -halfSin * 0.05);
          setBone(tgtPose, 'head', -0.10 * bloom, halfSin * 0.10, -halfSin * 0.09);
          tRootY = beatPos * (f.highNote ? 0.095 : 0.06);
          tgtExpr.happy = 0.88;
        }
      }
    } else if (st === 'walk' || st === 'walk_to_target') {
      // ===== True 3D Alternating Stride + Opposite Arm Swing + Facing Yaw =====
      blendSpeed = 14;
      const wp = f.walkPhase || (t * 9.5);
      const sw = Math.sin(wp);
      const cw = Math.cos(wp);
      // Turn smoothly toward walking direction
      tRootYaw = facing > 0 ? 0.56 : -0.56;
      setBone(tgtPose, 'hips', 0.04, -sw * 0.10, sw * 0.04);
      setBone(tgtPose, 'spine', 0.04, sw * 0.08, -sw * 0.03);
      // Legs stride
      setBone(tgtPose, 'leftUpperLeg', -sw * 0.52, 0, 0.02);
      setBone(tgtPose, 'rightUpperLeg', sw * 0.52, 0, -0.02);
      setBone(tgtPose, 'leftLowerLeg', Math.max(0, cw) * 0.62 + 0.08, 0, 0);
      setBone(tgtPose, 'rightLowerLeg', Math.max(0, -cw) * 0.62 + 0.08, 0, 0);
      // Opposite arm swing (lowered arms swing forward/back via X rotation!)
      setBone(tgtPose, 'leftUpperArm', sw * 0.42, -0.06, -1.16);
      setBone(tgtPose, 'rightUpperArm', -sw * 0.42, 0.06, 1.16);
      setBone(tgtPose, 'leftLowerArm', 0, -0.32 - Math.max(0, -sw) * 0.25, 0);
      setBone(tgtPose, 'rightLowerArm', 0, 0.32 + Math.max(0, sw) * 0.25, 0);
      tRootY = Math.abs(sw) * 0.045;
      tgtExpr.happy = 0.25;
    } else if (st === 'climb') {
      // ===== Wall-Climbing Alternating Reach & Knee Lift =====
      blendSpeed = 14;
      const cp = f.climbPhase || (t * 8.5);
      const cs = Math.sin(cp);
      tRootYaw = facing > 0 ? 0.42 : -0.42;
      // Alternating overhead arm reach
      setBone(tgtPose, 'leftUpperArm', -0.45 - cs * 0.32, -0.25, 0.42 + cs * 0.55);
      setBone(tgtPose, 'leftLowerArm', 0, -0.75 - Math.max(0, -cs) * 0.55, 0);
      setBone(tgtPose, 'rightUpperArm', -0.45 + cs * 0.32, 0.25, -0.42 + cs * 0.55);
      setBone(tgtPose, 'rightLowerArm', 0, 0.75 + Math.max(0, cs) * 0.55, 0);
      // Opposite knee climbing up
      setBone(tgtPose, 'leftUpperLeg', -0.42 + cs * 0.45, 0, 0.06);
      setBone(tgtPose, 'leftLowerLeg', 0.65 - cs * 0.50, 0, 0);
      setBone(tgtPose, 'rightUpperLeg', -0.42 - cs * 0.45, 0, -0.06);
      setBone(tgtPose, 'rightLowerLeg', 0.65 + cs * 0.50, 0, 0);
      setBone(tgtPose, 'spine', 0.10, cs * 0.10, cs * 0.06);
      setBone(tgtPose, 'head', -0.22, -cs * 0.08, cs * 0.08);
      tgtExpr.angry = 0.35;
      tgtExpr.sad = 0.35;
    } else if (st === 'vault') {
      // ===== Agile Tuck-Jump Vault onto Perch =====
      blendSpeed = 16;
      setBone(tgtPose, 'leftUpperArm', -0.30, -0.20, 0.45);
      setBone(tgtPose, 'rightUpperArm', -0.30, 0.20, -0.45);
      setBone(tgtPose, 'leftUpperLeg', -1.05, 0, 0.06);
      setBone(tgtPose, 'rightUpperLeg', -1.05, 0, -0.06);
      setBone(tgtPose, 'leftLowerLeg', 1.35, 0, 0);
      setBone(tgtPose, 'rightLowerLeg', 1.35, 0, 0);
      setBone(tgtPose, 'spine', 0.16, 0, 0);
      tgtExpr.happy = 0.65;
    } else if (st === 'sit') {
      // ===== True Seated 3D Pose (Thighs ~76° Forward, Knees Bent + Gentle Foot Kicks!) =====
      blendSpeed = 10;
      const kp = f.kickPhase || (t * 3.4);
      const kickL = Math.sin(kp) * 0.24;
      const kickR = Math.sin(kp + 2.4) * 0.24;
      tRootY = -modelHeight * 0.17;
      setBone(tgtPose, 'leftUpperLeg', -1.32, 0, 0.06);
      setBone(tgtPose, 'rightUpperLeg', -1.32, 0, -0.06);
      setBone(tgtPose, 'leftLowerLeg', 1.24 + kickL, 0, 0);
      setBone(tgtPose, 'rightLowerLeg', 1.24 + kickR, 0, 0);
      // Hands resting lightly beside lap/edge
      setBone(tgtPose, 'leftUpperArm', 0.16, -0.15, -1.04);
      setBone(tgtPose, 'rightUpperArm', 0.16, 0.15, 1.04);
      setBone(tgtPose, 'leftLowerArm', 0, -0.35, 0);
      setBone(tgtPose, 'rightLowerArm', 0, 0.35, 0);
      if (f.playing) {
        const sw = Math.sin(halfBeat);
        setBone(tgtPose, 'spine', 0.04, sw * 0.07, sw * 0.08);
        setBone(tgtPose, 'head', -0.02 + Math.max(0, Math.sin(bp)) * 0.06, -sw * 0.08, -sw * 0.10);
        tgtExpr.happy = 0.55;
      } else {
        const sm = Math.sin(t * 0.7);
        if (sm > 0.35 && !f.sleepy) tgtExpr.happy = 0.62;
        if (f.sleepy) {
          setBone(tgtPose, 'head', 0.22, 0, 0.12);
          tgtExpr.relaxed = 0.7;
        }
      }
    } else if (st === 'hurt_sit') {
      // ===== Seated on Floor Rubbing Head/Cheeks + Teary Sad Expression =====
      blendSpeed = 12;
      const rock = Math.sin(t * 6.0);
      tRootY = -modelHeight * 0.20;
      setBone(tgtPose, 'leftUpperLeg', -1.25, 0.18, 0.22);
      setBone(tgtPose, 'rightUpperLeg', -1.25, -0.18, -0.22);
      setBone(tgtPose, 'leftLowerLeg', 0.92, 0, 0);
      setBone(tgtPose, 'rightLowerLeg', 0.92, 0, 0);
      // Both hands raised to rub sore bump / hold cheeks!
      setBone(tgtPose, 'leftUpperArm', -0.78, -0.32, -0.25 + rock * 0.06);
      setBone(tgtPose, 'leftLowerArm', 0, -1.55, 0.18);
      setBone(tgtPose, 'rightUpperArm', -0.78, 0.32, 0.25 + rock * 0.06);
      setBone(tgtPose, 'rightLowerArm', 0, 1.55, -0.18);
      setBone(tgtPose, 'spine', 0.14, 0, rock * 0.08);
      setBone(tgtPose, 'head', 0.16, rock * 0.12, rock * 0.14);
      tgtExpr.sad = 0.95;
      if (arch === 'tsundere') tgtExpr.angry = 0.65;
    } else if (st === 'fall' || st === 'slip_fail') {
      // ===== Startled Falling Pose =====
      blendSpeed = 16;
      const fl = Math.sin(t * 17);
      setBone(tgtPose, 'leftUpperArm', -0.25, -0.20, 0.72 + fl * 0.24);
      setBone(tgtPose, 'rightUpperArm', -0.25, 0.20, -0.72 - fl * 0.24);
      setBone(tgtPose, 'leftLowerArm', 0, -0.45, 0);
      setBone(tgtPose, 'rightLowerArm', 0, 0.45, 0);
      setBone(tgtPose, 'leftUpperLeg', -0.35 + fl * 0.28, 0, 0.10);
      setBone(tgtPose, 'rightUpperLeg', -0.35 - fl * 0.28, 0, -0.10);
      setBone(tgtPose, 'leftLowerLeg', 0.55 + fl * 0.28, 0, 0);
      setBone(tgtPose, 'rightLowerLeg', 0.55 - fl * 0.28, 0, 0);
      tgtExpr.surprised = 0.95;
      if (arch === 'clingy_crybaby') tgtExpr.sad = 0.85;
    } else if (st === 'land') {
      // ===== Crisp Landing Cushion =====
      blendSpeed = 18;
      const env = clamp(1 - (f.stateT || 0) / 0.24, 0, 1);
      tRootY = -env * 0.09;
      setBone(tgtPose, 'leftUpperLeg', -env * 0.42, 0, 0.06);
      setBone(tgtPose, 'rightUpperLeg', -env * 0.42, 0, -0.06);
      setBone(tgtPose, 'leftLowerLeg', env * 0.78, 0, 0);
      setBone(tgtPose, 'rightLowerLeg', env * 0.78, 0, 0);
      setBone(tgtPose, 'leftUpperArm', 0.10, -0.10, -0.92);
      setBone(tgtPose, 'rightUpperArm', 0.10, 0.10, 0.92);
    } else if (st === 'wave') {
      // ===== Warm Welcome Wave =====
      blendSpeed = 12;
      const wv = Math.sin(t * 9.5);
      setBone(tgtPose, 'rightUpperArm', 0.08, 0.18, -0.72);
      setBone(tgtPose, 'rightLowerArm', 0, 0.55, -0.42 + wv * 0.36);
      setBone(tgtPose, 'leftUpperArm', 0.06, -0.08, -1.16);
      setBone(tgtPose, 'leftLowerArm', 0, -0.28, 0);
      setBone(tgtPose, 'spine', -0.02, -0.04, 0.04);
      setBone(tgtPose, 'head', -0.03, 0.04, -0.10 + wv * 0.04);
      tgtExpr.happy = 0.90;
    } else if (st === 'drag') {
      // ===== 5 Distinct Personality Drag Reactions! =====
      blendSpeed = 14;
      const fl = Math.sin(t * 15.5);
      tRootTiltZ = clamp((f.pendAngle || 0) * 0.65, -0.42, 0.42);

      if (arch === 'clingy_crybaby') {
        // 櫻桃: Both arms reaching UP clutching cursor + sad crying eyes + frantic kicks!
        const shiver = Math.sin(t * 32) * 0.05;
        setBone(tgtPose, 'leftUpperArm', -0.35, -0.25, 1.05 + shiver);
        setBone(tgtPose, 'rightUpperArm', -0.35, 0.25, -1.05 - shiver);
        setBone(tgtPose, 'leftLowerArm', 0, -0.55, 0.35);
        setBone(tgtPose, 'rightLowerArm', 0, 0.55, -0.35);
        setBone(tgtPose, 'leftUpperLeg', -0.32 + fl * 0.35, 0, 0.08);
        setBone(tgtPose, 'rightUpperLeg', -0.32 - fl * 0.35, 0, -0.08);
        setBone(tgtPose, 'leftLowerLeg', 0.55 + Math.max(0, fl) * 0.40, 0, 0);
        setBone(tgtPose, 'rightLowerLeg', 0.55 + Math.max(0, -fl) * 0.40, 0, 0);
        setBone(tgtPose, 'head', -0.18, shiver * 1.4, shiver);
        tgtExpr.sad = 1.0;
      } else if (arch === 'tsundere') {
        // 緋月: Crossed/stiff arms + angry glare + haughty head turn!
        setBone(tgtPose, 'leftUpperArm', -0.72, -0.78, -0.76);
        setBone(tgtPose, 'rightUpperArm', -0.72, 0.78, 0.76);
        setBone(tgtPose, 'leftLowerArm', 0, -1.45, 0.20);
        setBone(tgtPose, 'rightLowerArm', 0, 1.45, -0.20);
        setBone(tgtPose, 'leftUpperLeg', -0.08, 0, -0.02);
        setBone(tgtPose, 'rightUpperLeg', -0.08, 0, 0.02);
        setBone(tgtPose, 'leftLowerLeg', 0.16, 0, 0);
        setBone(tgtPose, 'rightLowerLeg', 0.16, 0, 0);
        setBone(tgtPose, 'head', 0.05, 0.24, -0.08);
        tgtExpr.angry = 0.95;
      } else if (arch === 'sleepy') {
        // 夜羽: Limp relaxed arms/legs swaying lazily + sleepy closed eyes!
        const sw = tRootTiltZ * 0.55;
        setBone(tgtPose, 'leftUpperArm', 0.05, 0, -1.28 + sw);
        setBone(tgtPose, 'rightUpperArm', 0.05, 0, 1.28 + sw);
        setBone(tgtPose, 'leftLowerArm', 0, -0.10, 0);
        setBone(tgtPose, 'rightLowerArm', 0, 0.10, 0);
        setBone(tgtPose, 'leftUpperLeg', 0.06, 0, sw * 0.4);
        setBone(tgtPose, 'rightUpperLeg', 0.06, 0, sw * 0.4);
        setBone(tgtPose, 'leftLowerLeg', 0.12, 0, 0);
        setBone(tgtPose, 'rightLowerLeg', 0.12, 0, 0);
        setBone(tgtPose, 'head', 0.20, 0, 0.14 + sw * 0.4);
        tgtExpr.relaxed = 0.75;
      } else if (arch === 'ojousama') {
        // 璃光: Hands modestly pressed down holding skirt + surprised blush!
        setBone(tgtPose, 'leftUpperArm', -0.28, -0.35, -1.04);
        setBone(tgtPose, 'rightUpperArm', -0.28, 0.35, 1.04);
        setBone(tgtPose, 'leftLowerArm', 0, -0.82, 0);
        setBone(tgtPose, 'rightLowerArm', 0, 0.82, 0);
        setBone(tgtPose, 'leftUpperLeg', -0.18, -0.06, -0.05);
        setBone(tgtPose, 'rightUpperLeg', -0.18, 0.06, 0.05);
        setBone(tgtPose, 'leftLowerLeg', 0.45 + fl * 0.08, 0, 0);
        setBone(tgtPose, 'rightLowerLeg', 0.45 - fl * 0.08, 0, 0);
        setBone(tgtPose, 'head', 0.08, 0, -0.10);
        tgtExpr.surprised = 0.85;
      } else {
        // 星音 (genki): Energetic kicking legs + flailing arms!
        setBone(tgtPose, 'leftUpperArm', -0.22 + fl * 0.25, -0.20, 0.35 + fl * 0.42);
        setBone(tgtPose, 'rightUpperArm', -0.22 - fl * 0.25, 0.20, -0.35 + fl * 0.42);
        setBone(tgtPose, 'leftLowerArm', 0, -0.55, 0);
        setBone(tgtPose, 'rightLowerArm', 0, 0.55, 0);
        setBone(tgtPose, 'leftUpperLeg', -0.28 + fl * 0.42, 0, 0.08);
        setBone(tgtPose, 'rightUpperLeg', -0.28 - fl * 0.42, 0, -0.08);
        setBone(tgtPose, 'leftLowerLeg', 0.48 + Math.max(0, fl) * 0.45, 0, 0);
        setBone(tgtPose, 'rightLowerLeg', 0.48 + Math.max(0, -fl) * 0.45, 0, 0);
        tgtExpr.surprised = 0.72;
      }
    }

    // Additive reactions: Head-pat / rubbing / double-click spin / dizzy
    if ((f.petT || 0) > 0 || f.rubbing) {
      tgtExpr.happy = Math.max(tgtExpr.happy, arch === 'tsundere' ? 0.45 : 0.95);
      tgtExpr.sad = 0;
      const petBounce = (f.petT || 0) > 0 ? Math.sin((1 - f.petT / 0.44) * Math.PI) : 0;
      tRootY += petBounce * 0.06;
      addBone(tgtPose, 'head', -0.05 + Math.sin(t * 9) * 0.04, 0, Math.sin(t * 7) * 0.12);
    }

    if ((f.spinT || 0) > 0) {
      const sp = 1 - clamp(f.spinT / 0.52, 0, 1);
      tRootYaw = sp * Math.PI * 2;
      tRootY += Math.sin(sp * Math.PI) * 0.14;
      tgtExpr.happy = Math.max(tgtExpr.happy, 0.90);
    }

    if (f.dizzy) {
      addBone(tgtPose, 'head', Math.sin(t * 7) * 0.12, Math.cos(t * 7) * 0.18, Math.sin(t * 7) * 0.18);
      tgtExpr.surprised = Math.max(tgtExpr.surprised, 0.75);
    }

    // Smooth 3D head + neck + eye lookAt cursor tracking (when calm/singing/sitting)
    const allowGaze = !f.sleepy && st !== 'climb' && st !== 'hurt_sit' && !(st === 'drag' && arch === 'sleepy');
    const gx = allowGaze ? clamp(f.gazeX || 0, -1, 1) : 0;
    const gy = allowGaze ? clamp(f.gazeY || 0, -0.85, 0.85) : 0;
    if (allowGaze && (Math.abs(gx) > 0.005 || Math.abs(gy) > 0.005)) {
      addBone(tgtPose, 'neck', gy * 0.10, gx * 0.14, 0);
      addBone(tgtPose, 'head', gy * 0.14, gx * 0.22, -gx * 0.04);
    }
    lookAtTarget.position.set(gx * 1.6, headWorldY - gy * 0.85, 2.4);

    // Blink + Expressions + Real-Time Lip-Sync
    const sleepyEyes = !!f.sleepy || (st === 'drag' && arch === 'sleepy');
    stepBlink(dt, sleepyEyes);
    if (tgtExpr.blinkLeft < 0.1 && tgtExpr.blinkRight < 0.1) {
      // Avoid clipping eyelashes when smiling wide (happy already curves eyes nicely on VRoid models)
      const maxBlink = tgtExpr.happy > 0.65 ? 0.35 : 1.0;
      tgtExpr.blink = Math.min(blinkVal, maxBlink);
    }
    computeLipSync(f, t);

    // Exponential smoothing into current pose -> write to normalized bones!
    const aPose = expAlpha(blendSpeed, dt);
    const aRoot = expAlpha(11, dt);
    const aExpr = expAlpha(16, dt);

    curRootY = lerp(curRootY, tRootY, aRoot);
    curRootX = lerp(curRootX, tRootX, aRoot);
    curRootTiltZ = lerp(curRootTiltZ, tRootTiltZ, aRoot);

    // Shortest-arc yaw blend (unless actively performing a 360° spin)
    if ((f.spinT || 0) > 0 || (isCheer && Math.floor(bp / (Math.PI * 8)) % 4 === 3 && ((bp % (Math.PI * 8)) / (Math.PI * 8)) < 0.42)) {
      curRootYaw = tRootYaw;
    } else {
      let diff = tRootYaw - curRootYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      curRootYaw += diff * aRoot;
    }

    rootPivot.position.set(curRootX, curRootY, 0);
    rootPivot.rotation.set(0, curRootYaw, curRootTiltZ);

    for (let i = 0; i < BONE_NAMES.length; i++) {
      const bn = BONE_NAMES[i];
      const c = curPose[bn];
      const g = tgtPose[bn];
      c[0] = lerp(c[0], g[0], aPose);
      c[1] = lerp(c[1], g[1], aPose);
      c[2] = lerp(c[2], g[2], aPose);

      const node = vrm.humanoid.getNormalizedBoneNode(bn);
      if (node) {
        node.rotation.set(c[0] * xzSign, c[1], c[2] * xzSign, 'XYZ');
      }
    }

    for (let i = 0; i < EXPR_CANONICAL.length; i++) {
      const en = EXPR_CANONICAL[i];
      curExpr[en] = lerp(curExpr[en], tgtExpr[en], aExpr);
      applySafeExpr(en, curExpr[en]);
    }
  }

  function renderFrame(dt, frameState) {
    if (disposed || !vrm) return;
    const safeDt = clamp(dt || 0.016, 0.001, 0.05);
    animTime += safeDt;
    computeTargetPoseAndExpr(frameState || {}, safeDt);
    vrm.update(safeDt);
    renderer.render(scene, camera);
  }

  function resize(w, h) {
    if (disposed) return;
    const nw = Math.max(80, Math.round(w));
    const nh = Math.max(100, Math.round(h));
    camera.aspect = nw / nh;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(nw, nh, false);
    frameCamera();
    if (vrm) renderer.render(scene, camera);
  }

  function setAccent(hexColor) {
    if (disposed || !hexColor) return;
    try {
      rimLight.color.set(hexColor);
    } catch (_) {}
  }

  function getInfo() {
    return {
      loaded: !!vrm,
      title: modelMeta.title,
      version: modelMeta.version,
      xzSign,
      expressions: Object.keys(exprKeyMap)
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    loadSeq++;
    disposeCurrentVrm();
    try { renderer.dispose(); } catch (_) {}
  }

  return {
    loadModel,
    renderFrame,
    resize,
    setAccent,
    getInfo,
    dispose
  };
}
