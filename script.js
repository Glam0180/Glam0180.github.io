// ══════════════════════════════════════════════
//  CUSTOM CURSOR
// ══════════════════════════════════════════════
const cursorEl = document.getElementById('cursor');
document.addEventListener('mousemove', e => {
  cursorEl.style.left = e.clientX + 'px';
  cursorEl.style.top  = e.clientY + 'px';
});
document.querySelectorAll('li, .work-item, button, a').forEach(el => {
  el.addEventListener('mouseenter', () => cursorEl.classList.add('big'));
  el.addEventListener('mouseleave', () => cursorEl.classList.remove('big'));
});

// ══════════════════════════════════════════════
//  CONSTANTS
// ══════════════════════════════════════════════
const BALL_COUNT    = 38;
const SCALE         = 0.01;       // physics px → Three.js units
const CENTER_FORCE  = 0.00028;    // gravity toward center
const DAMPING       = 0.985;      // velocity damping per frame
const REPULSE_R     = 120;        // mouse repulsion radius (px)
const REPULSE_F     = 0.032;      // mouse repulsion force
const MAX_SPEED     = 18;         // clamp velocity (px/frame)

// ══════════════════════════════════════════════
//  SETUP
// ══════════════════════════════════════════════
const heroSection = document.getElementById('hero');
const container   = document.getElementById('threeContainer');
let W = heroSection.offsetWidth;
let H = heroSection.offsetHeight;

// ══════════════════════════════════════════════
//  THREE.JS
// ══════════════════════════════════════════════
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.outputEncoding     = THREE.sRGBEncoding;
renderer.toneMapping        = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled  = true;
renderer.shadowMap.type     = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene  = new THREE.Scene();
scene.background = new THREE.Color(0x080c14);

// Subtle fog for depth
scene.fog = new THREE.FogExp2(0x080c14, 0.022);

const camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 200);
camera.position.set(0, 0, 12);

// ── Environment map ───────────────────────────
const pmrem  = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
scene.environment = envTex;

// ── Lights ────────────────────────────────────
scene.add(new THREE.AmbientLight(0xffffff, 0.25));

const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(6, 10, 8);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 0.5;
key.shadow.camera.far  = 50;
scene.add(key);

const fill = new THREE.DirectionalLight(0x8090ff, 0.6);
fill.position.set(-8, 3, 5);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffffff, 0.4);
rim.position.set(0, -6, -4);
scene.add(rim);

// Center soft glow
const centerGlow = new THREE.PointLight(0x2244aa, 1.8, 12);
centerGlow.position.set(0, 0, 2);
scene.add(centerGlow);

// ── Materials — match reference image ─────────
// Matte white/light grey
const matWhiteMatte = new THREE.MeshStandardMaterial({
  color: 0xd8d8d8, metalness: 0.0, roughness: 0.85,
  envMapIntensity: 0.4
});
// Matte mid grey
const matGreyMatte = new THREE.MeshStandardMaterial({
  color: 0x888888, metalness: 0.0, roughness: 0.80,
  envMapIntensity: 0.3
});
// Glossy black
const matBlackGlossy = new THREE.MeshStandardMaterial({
  color: 0x080808, metalness: 0.4, roughness: 0.10,
  envMapIntensity: 2.5
});
// Glossy deep blue
const matBlueGlossy = new THREE.MeshStandardMaterial({
  color: 0x1a2aee, metalness: 0.3, roughness: 0.08,
  envMapIntensity: 2.8
});
// Matte dark charcoal
const matDarkMatte = new THREE.MeshStandardMaterial({
  color: 0x1a1a1a, metalness: 0.0, roughness: 0.90,
  envMapIntensity: 0.2
});
// Soft white pearl
const matPearl = new THREE.MeshStandardMaterial({
  color: 0xf0eeee, metalness: 0.1, roughness: 0.35,
  envMapIntensity: 1.2
});

const MATERIALS = [
  matWhiteMatte, matWhiteMatte,  // more white
  matGreyMatte,  matGreyMatte,
  matBlackGlossy,matBlackGlossy, // more black
  matBlueGlossy, matBlueGlossy,
  matDarkMatte,
  matPearl,
];

// High-res sphere
const sphereGeo = new THREE.SphereGeometry(1, 64, 64);

// ══════════════════════════════════════════════
//  SIMPLE PHYSICS (no Matter.js — custom center gravity)
// ══════════════════════════════════════════════
// Each ball: { x, y, vx, vy, r, mesh }
const balls = [];

function physToScene(px, py) {
  return {
    x:  (px - W * 0.5) * SCALE,
    y: -(py - H * 0.5) * SCALE,
  };
}

function createBall() {
  // Spawn randomly around center with initial velocity
  const angle  = Math.random() * Math.PI * 2;
  const dist   = 60 + Math.random() * Math.min(W, H) * 0.35;
  const x      = W * 0.5 + Math.cos(angle) * dist;
  const y      = H * 0.5 + Math.sin(angle) * dist;
  const r      = 22 + Math.random() * 32;
  // Initial tangential velocity (orbiting feel)
  const speed  = 1.5 + Math.random() * 2.0;
  const vx     = -Math.sin(angle) * speed * (Math.random() > 0.5 ? 1 : -1);
  const vy     =  Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1);

  const mat  = MATERIALS[Math.floor(Math.random() * MATERIALS.length)].clone();
  const mesh = new THREE.Mesh(sphereGeo, mat);
  mesh.castShadow    = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(r * SCALE);

  // Random z offset for depth
  const zOffset = (Math.random() - 0.5) * 3.5;
  mesh.position.z = zOffset;

  scene.add(mesh);
  balls.push({ x, y, vx, vy, r, mesh, zOffset });
}

for (let i = 0; i < BALL_COUNT; i++) createBall();

// Idle rotation per ball
const rotSpeeds = balls.map(() => ({
  x: (Math.random() - 0.5) * 0.012,
  y: (Math.random() - 0.5) * 0.018,
  z: (Math.random() - 0.5) * 0.008,
}));

// ══════════════════════════════════════════════
//  MOUSE
// ══════════════════════════════════════════════
let mx = -9999, my = -9999, isOverHero = false;

document.addEventListener('mousemove', e => {
  const rect = heroSection.getBoundingClientRect();
  mx = e.clientX - rect.left;
  my = e.clientY - rect.top;
  isOverHero = (
    e.clientX >= rect.left && e.clientX <= rect.right &&
    e.clientY >= rect.top  && e.clientY <= rect.bottom
  );
});

// Click: big push
heroSection.addEventListener('click', e => {
  const rect = heroSection.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  balls.forEach(b => {
    const dx   = b.x - cx;
    const dy   = b.y - cy;
    const dist = Math.sqrt(dx*dx + dy*dy);
    if (dist < 180 && dist > 0.1) {
      const f = (1 - dist / 180) * 14;
      b.vx += (dx / dist) * f;
      b.vy += (dy / dist) * f - 3;
    }
  });
});

// ══════════════════════════════════════════════
//  COLLISION RESPONSE (circles)
// ══════════════════════════════════════════════
function resolveCollisions() {
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      const dx   = b.x - a.x;
      const dy   = b.y - a.y;
      const dist = Math.sqrt(dx*dx + dy*dy);
      const minD = a.r + b.r;
      if (dist < minD && dist > 0.01) {
        // Separate
        const overlap = (minD - dist) * 0.5;
        const nx = dx / dist, ny = dy / dist;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        // Exchange velocity along normal (elastic)
        const dvx = a.vx - b.vx;
        const dvy = a.vy - b.vy;
        const dot  = dvx * nx + dvy * ny;
        if (dot > 0) {
          const restitution = 0.55;
          const impulse = dot * restitution;
          a.vx -= nx * impulse;
          a.vy -= ny * impulse;
          b.vx += nx * impulse;
          b.vy += ny * impulse;
        }
      }
    }
  }
}

// ══════════════════════════════════════════════
//  LOOP
// ══════════════════════════════════════════════
const cx0 = () => W * 0.5;
const cy0 = () => H * 0.5;

let fc = 0;
function loop() {
  requestAnimationFrame(loop);
  fc++;

  // Physics step
  balls.forEach((b, i) => {
    // Center gravity
    const dx = cx0() - b.x;
    const dy = cy0() - b.y;
    const dist = Math.sqrt(dx*dx + dy*dy) || 1;
    // Force stronger when far, weaker when very close (prevent singularity)
    const f = CENTER_FORCE * Math.min(dist, 300);
    b.vx += (dx / dist) * f;
    b.vy += (dy / dist) * f;

    // Mouse repulsion
    if (isOverHero) {
      const mdx  = b.x - mx;
      const mdy  = b.y - my;
      const mdist = Math.sqrt(mdx*mdx + mdy*mdy);
      const minR  = REPULSE_R + b.r;
      if (mdist < minR && mdist > 0.5) {
        const mf = (1 - mdist / minR) * REPULSE_F;
        b.vx += (mdx / mdist) * mf * 60;
        b.vy += (mdy / mdist) * mf * 60;
      }
    }

    // Damping
    b.vx *= DAMPING;
    b.vy *= DAMPING;

    // Speed cap
    const speed = Math.sqrt(b.vx*b.vx + b.vy*b.vy);
    if (speed > MAX_SPEED) {
      b.vx = (b.vx / speed) * MAX_SPEED;
      b.vy = (b.vy / speed) * MAX_SPEED;
    }

    b.x += b.vx;
    b.y += b.vy;

    // Sync Three.js mesh
    const { x, y } = physToScene(b.x, b.y);
    b.mesh.position.x = x;
    b.mesh.position.y = y;
    b.mesh.position.z = b.zOffset;

    // Idle rotation
    b.mesh.rotation.x += rotSpeeds[i].x;
    b.mesh.rotation.y += rotSpeeds[i].y;
    b.mesh.rotation.z += rotSpeeds[i].z;
  });

  resolveCollisions();

  // Pulse center glow
  centerGlow.intensity = 1.4 + 0.6 * Math.sin(fc * 0.018);

  renderer.render(scene, camera);
}
loop();

// ══════════════════════════════════════════════
//  RESIZE
// ══════════════════════════════════════════════
window.addEventListener('resize', () => {
  W = heroSection.offsetWidth;
  H = heroSection.offsetHeight;
  renderer.setSize(W, H);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
});
