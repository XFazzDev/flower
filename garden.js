// All dimensions are in bouquet space. +Z faces the viewer, +Y is up.
import * as T from './vendor/three.module.min.js';

const { sin, cos, PI, pow } = Math;
const TAU = 2 * PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
const smooth = T.MathUtils.smoothstep;
const mix = T.MathUtils.lerp;
const random = T.MathUtils.seededRandom;
random(527);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(20, 1, 1, 60);
camera.position.z = 28;
const bouquet = new T.Group();
scene.add(bouquet);
const flowers = [];
const sphere = new T.SphereGeometry(1, 12, 8);
const stem = new T.MeshPhongMaterial({ color: 0x255040, specular: 0x574527 });
const gold = new T.MeshPhongMaterial({ color: 0xffb743, emissive: 0xb6550c, shininess: 22 });
const silk = new T.MeshPhongMaterial({ color: 0xffdda0, emissive: 0x8a3206 });
const wine = new T.MeshPhongMaterial({ color: 0x9b0227, specular: 0xfa8a43, side: T.DoubleSide });
scene.add(new T.HemisphereLight(0xfff3de, 0xff8166, 1.4));
const sun = new T.DirectionalLight(0xffe7ba, 2.4);
sun.position.set(-4, 6, 4);
scene.add(sun);

function mesh(parent, geo, material) {
  const object = new T.Mesh(geo, material);
  parent.add(object);
  return object;
}

function bead(parent, pos, material, x, y = x, z = x) {
  const object = mesh(parent, sphere, material);
  object.position.copy(pos);
  object.scale.set(x, y, z);
  return object;
}

function curve(parent, points, radius, material) {
  const path = new T.CatmullRomCurve3(points);
  mesh(parent, new T.TubeGeometry(path, 16, radius, 6), material);
  return path;
}

// Painted in petal coordinates so veins, spots and the gilt edge follow the folds.
const vertexShader = `
  varying vec2 st;
  varying vec3 N;
  void main() {
    st = uv;
    N = normalMatrix * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;
const petal = new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader,
  fragmentShader: `
    varying vec2 st;
    varying vec3 N;
    float hash(vec2 p) {return fract(sin(dot(p,vec2(89.1,37.7)))*4252.13);}
    void main() {
      vec3 n = normalize(N);
      if(n.z<0.) n=-n;
      float u=st.x, v=st.y*2.-1., edge=abs(v);
      float light=dot(n,normalize(vec3(-.5,.85,.65)));
      float rim=pow(1.-n.z,3.);
      float vein=v*(1.+.15*sin(u*4.))+.03*sin(9.*u+v*5.);
      float lines=pow(.5+.5*cos(vein*65.),7.)+.5*pow(.5+.5*sin(vein*127.),4.);
      float ridge=exp(-abs(v)*24.);
      float lit=clamp(.13+.56*light+.16*u+.05*lines-.24*edge*edge,0.,1.);
      vec3 color=mix(vec3(.20,.001,.042),vec3(.97,.019,.11),lit);
      color+=vec3(.35,.167,.12)*(rim+.6*ridge+pow(max(light,0.),9.));
      color=mix(vec3(.33,.008,.025),color,smoothstep(.04,.45,u));
      color+=vec3(.86,.34,.04)*exp(-u*8.)*(.56+ridge+.67*lines);
      vec2 cell=vec2(u*21.,v*6.);
      float seed=hash(floor(cell));
      float freckle=length((fract(cell)-vec2(.35+.3*seed,.5))*vec2(.66,1.4));
      color*=1.-.76*(1.-smoothstep(.07,.16,freckle))*step(.58,seed)*(1.-smoothstep(.28,.57,u))*smoothstep(.08,.22,u);
      float border=smoothstep(.936,1.,edge);
      color+=vec3(.66,.33,.11)*border*(.6+u);
      color+=vec3(.35,.20,.06)*pow(u,6.);
      color+=.048*(hash(gl_FragCoord.xy)-.5);
      gl_FragColor=vec4(color,1.);
    }`,
});
const leaf = new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader,
  fragmentShader: `
    varying vec2 st;
    varying vec3 N;
    void main(){
      float v=abs(2.*st.y-1.);
      vec3 n=normalize(N);
      float light=.22+.78*abs(dot(n,normalize(vec3(-.52,.75,.26))));
      vec3 c=mix(vec3(.006,.063,.07),vec3(.25,.52,.355),light*light);
      c+=vec3(.32,.25,.07)*(exp(-v*30.)+pow(v,15.))*.63;
      c*=.84+.1*sin(v*56.)+.06*sin(v*122.);
      gl_FragColor=vec4(c,1.);
    }`,
});

// Integrate the tangent along the midrib. Petals unfold from a narrow bud
// into a trumpet with a recurved tip, retaining their length throughout.
function blade(geo, open, width, curl, isLeaf = false) {
  const { widthSegments: rows, heightSegments: cols } = geo.parameters;
  const pos = geo.attributes.position;
  let y = 0,
    z = 0;
  for (let i = 0; i <= rows; i++) {
    const u = i / rows,
      s = sin(PI * u);
    const closed = 0.53 * cos(PI * u);
    const spread = 0.22 + 1.27 * smooth(u, 0, 0.52) + curl * pow(u, 3);
    const angle = mix(closed, spread, open);
    if (i) {
      y += sin(angle) / rows;
      z += cos(angle) / rows;
    }
    const w = width * pow(s, isLeaf ? 0.92 : 0.72) * (0.77 + 0.4 * u) * (0.46 + 0.54 * open) + 0.002;
    for (let j = 0; j <= cols; j++) {
      const v = (j / cols) * 2 - 1;
      const wave = sin(21 * u + 2 * v) + 0.47 * sin(39 * u - v);
      const cup = w * (0.29 * v * v + 0.07 * Math.abs(v) + 0.09 * v * u + 0.083 * wave * v ** 4);
      pos.setXYZ(i + j * (rows + 1), w * v, y - cup * cos(angle), z + cup * sin(angle));
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function lily(x, y, z, size, tilt, turn, roll, delay, bud = false) {
  const center = V(x, y, z);
  const root = V(x * 0.08, -4.45, z * 0.11);
  const neck = V(0, 0, 1).applyEuler(new T.Euler(-tilt, turn, roll));
  curve(
    bouquet,
    [root, V(0, -3.36, 0), V(0.64 * x, -1.6, z * 0.72), center.clone().addScaledVector(neck, -0.42), center],
    0.043,
    stem,
  );
  const head = new T.Group();
  bouquet.add(head);
  head.position.copy(center);
  head.scale.setScalar(size);
  const layers = [];
  for (let k = 0; k < 2; k++) {
    const geo = new T.PlaneGeometry(1, 1, 36, 14);
    layers.push(geo);
    for (let i = 0; i < 3; i++) {
      const part = mesh(head, geo, petal);
      part.rotation.z = (i * TAU) / 3 + (k * PI) / 3 + random() * 0.08;
      part.position.z = k * 0.038;
      part.scale.setScalar(1 - 0.09 * k + 0.12 * random());
    }
  }
  const pollen = new T.Group();
  head.add(pollen);
  if (!bud) {
    for (let i = 0; i < 7; i++) {
      const a = (TAU * i) / 6 + 0.28;
      const r = i === 6 ? 0 : 0.17 + 0.18 * random();
      const tip = V(cos(a) * r, sin(a) * r, 0.56 + random() * 0.19);
      curve(pollen, [V(0, 0, 0), V(tip.x * 0.4, tip.y * 0.4, 0.41), tip], 0.009, silk);
      const anther = bead(pollen, tip, gold, 0.054, 0.019, 0.018);
      anther.rotation.set(0.35, -0.38, a + 1.2 + random() * 0.7);
    }
  }
  flowers.push((t) => {
    const open = bud ? 0.08 : smooth(t, delay, delay + 3.6);
    head.rotation.set(
      -tilt - 0.5 * (1 - open) + 0.035 * sin(t * 0.87 + y),
      turn + 0.04 * cos(t * 0.91 + x),
      roll + 0.042 * sin(t * 0.76 + x),
    );
    pollen.scale.setScalar(smooth(open, 0.2, 0.96));
    for (let k = 0; k < 2; k++) {
      const geo = layers[k];
      if (geo.userData.open === open) continue;
      blade(geo, pow(open, 1 + k * 0.42), 0.214 + k * 0.049, 0.92 - k * 0.48);
      geo.userData.open = open;
    }
  });
}

// Farthest stems first. Distinct head angles reveal the throat and pollen.
lily(-2.19, 2.01, -1.05, 1.05, 0.95, -0.7, 0.25, 0, true);
lily(2.67, 1.87, -1.25, 0.96, 1.04, 0.6, 0.2, 0, true);
lily(-0.74, 1.94, -0.83, 1.8, 0.61, -0.48, 0.33, -1.7);
lily(1.12, 1.62, -0.65, 1.96, 0.65, 0.4, -0.28, -1.2);
lily(-2.04, 0.13, 0.14, 1.86, 0.39, -0.62, -0.48, 0.2);
lily(2.1, -0.45, 0.32, 1.82, 0.16, 0.68, 0.2, 0.84);
lily(-0.34, -0.27, 1.68, 2.25, 0.24, -0.12, 0.18, 1.8);

for (const sign of [-1, 1]) {
  for (let i = 0; i < 10; i++) {
    const bladeGeo = blade(
      new T.PlaneGeometry(1, 1, 24, 8),
      1,
      0.08 + random() * 0.045,
      0.45 + random(),
      true,
    );
    const part = mesh(bouquet, bladeGeo, leaf);
    part.position.set(sign * 0.08, -3.1 + i * 0.29, random() - 0.85);
    const yaw = sign * (0.15 + random() * 0.55);
    const tilt = 0.3 + random() * 0.65;
    const roll = sign * (0.12 + random() * 1.03);
    part.rotation.set(-tilt, yaw, -roll, 'ZXY');
    part.scale.setScalar(3.15 + random() * 1.5);
  }
}

// Small sprays of golden buds tucked behind the main blossoms.
const buds = [];
for (const [x, y, z] of [
  [-3.77, 0.62, -1],
  [-1.75, 3.27, -1.7],
  [0.48, 3.97, -1.8],
  [3.63, 1.04, -1.1],
  [3.35, -1.98, 0.5],
  [-3.45, -1.4, 0.25],
  [0.61, 0.78, 0.12],
]) {
  const branch = curve(
    bouquet,
    [V(0, -3.4, 0), V(x * 0.42, y * 0.18 - 1.32, z), V(x * 0.88, y - 0.5, z), V(x, y, z)],
    0.016,
    stem,
  );
  for (let i = 0; i < 6; i++) {
    const base = branch.getPoint(0.54 + i * 0.082);
    const tip = base
      .clone()
      .add(V((i % 2 ? 1 : -1) * (0.13 + 0.4 * random()), 0.26 + random() * 0.42, 0.3 * random()));
    const fork = curve(
      bouquet,
      [
        base,
        base
          .clone()
          .lerp(tip, 0.52)
          .add(V(0, -0.07, 0)),
        tip,
      ],
      0.009,
      stem,
    );
    for (let j = 0; j < 4; j++) {
      const point = fork.getPoint(0.46 + 0.18 * j);
      buds.push(point);
    }
  }
}
const pollenDots = new T.InstancedMesh(sphere, silk, buds.length);
buds.forEach((p, i) => {
  const s = 0.012 + 0.045 * random();
  pollenDots.setMatrixAt(i, new T.Matrix4().makeScale(s, s * 1.3, s).setPosition(p));
});
bouquet.add(pollenDots);

// Satin bow at the binding point, edged in gold thread.
for (const sign of [-1, 1]) {
  const loop = [
    [0, -3.42, 0.2],
    [0.62, -3.11, 0.42],
    [1.04, -3.15, 0.46],
    [0.84, -3.49, 0.42],
    [0, -3.42, 0.22],
  ];
  const tail = [
    [0, -3.41, 0.25],
    [0.34, -3.75, 0.31],
    [0.8, -4, 0.4],
    [1.35, -4.1, 0.07],
    [1.75, -3.95, -0.2],
  ];
  for (const path of [loop, tail]) {
    const spline = new T.CatmullRomCurve3(path.map(([x, y, z]) => V(sign * x, y + sign * x * 0.09, z)));
    const ribbon = new T.PlaneGeometry(1, 1, 40, 1);
    for (const side of [0, 1]) {
      const outline = [];
      for (let i = 0; i <= 40; i++) {
        const u = i / 40,
          p = spline.getPoint(u),
          dir = spline.getTangent(u);
        const angle = u * 5 + side * PI;
        const w = 0.08 + 0.055 * sin(PI * u);
        p.addScaledVector(V(-dir.y, dir.x, 0), w * cos(angle));
        p.z += w * sin(angle);
        outline.push(p);
        ribbon.attributes.position.setXYZ(i + 41 * side, p.x, p.y, p.z);
      }
      curve(bouquet, outline, 0.006, gold);
    }
    ribbon.computeVertexNormals();
    mesh(bouquet, ribbon, wine);
  }
}
bead(bouquet, V(0, -3.42, 0.42), wine, 0.19, 0.14, 0.12);
bead(bouquet, V(0, -3.42, 0.53), gold, 0.071);

// Paint a single translucent wing, then mirror it at the thorax.
function wingTexture() {
  const surface = document.createElement('canvas');
  surface.width = 384;
  surface.height = 512;
  const ctx = surface.getContext('2d');
  const wing = new Path2D(
    'M9 230 Q99 85 310 20 C410 0 363 187 247 238 Q362 338 202 391 L194 470 L166 412 Q19 450 9 230',
  );
  const gradient = ctx.createRadialGradient(10, 227, 5, 15, 230, 365);
  for (const [stop, color] of [
    [0, '#091426'],
    [0.2, '#286be0'],
    [0.46, '#57f5ff'],
    [0.7, '#2473fb'],
    [0.87, '#161c68'],
    [1, '#0b0a21'],
  ]) {
    gradient.addColorStop(stop, color);
  }
  ctx.fillStyle = gradient;
  ctx.fill(wing);
  ctx.save();
  ctx.clip(wing);
  ctx.lineWidth = 46;
  ctx.strokeStyle = '#060e30';
  ctx.stroke(wing);
  const veins = [
    [87, 64],
    [225, 61],
    [325, 44],
    [374, 97],
    [362, 152],
    [328, 211],
    [258, 236],
    [320, 300],
    [290, 359],
    [195, 440],
    [137, 425],
    [83, 420],
    [38, 374],
  ];
  for (const [x, y] of veins) {
    ctx.beginPath();
    ctx.moveTo(7, 237);
    ctx.quadraticCurveTo(x * 0.75, 200 + (y - 200) * 0.4, x, y);
    ctx.strokeStyle = '#071443aa';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.fillStyle = '#e0fcff';
  for (const [x, y] of [
    [324, 37],
    [343, 64],
    [342, 99],
    [332, 127],
    [318, 153],
    [302, 175],
    [283, 197],
    [262, 216],
    [260, 275],
    [265, 302],
    [256, 332],
    [232, 357],
    [204, 371],
    [161, 384],
    [131, 388],
    [97, 380],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 6, 10, 0.4, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 2700; i++) {
    ctx.globalAlpha = random() * 0.7;
    ctx.fillRect(random() * 380, random() * 450, 2, 2);
  }
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#acfbff';
  ctx.stroke(wing);
  const texture = new T.CanvasTexture(surface);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

const butterfly = new T.Group();
scene.add(butterfly);
const wingMaterial = new T.MeshBasicMaterial({ map: wingTexture(), side: T.DoubleSide, alphaTest: 0.38 });
const wings = [];
const midnight = new T.MeshPhongMaterial({ color: 0x10153a, specular: 0x3ccaff });
bead(butterfly, V(0, 0, 0), midnight, 0.046, 0.24, 0.045);
bead(butterfly, V(0, 0.19, 0), midnight, 0.061);
for (const sign of [-1, 1]) {
  const geometry = new T.PlaneGeometry(0.73, 1, 12, 10);
  geometry.translate(0.36, -0.04, 0);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setZ(i, 0.18 * positions.getX(i) ** 2 + 0.13 * positions.getY(i) ** 2);
  }
  const wing = mesh(butterfly, geometry, wingMaterial);
  wing.scale.x = sign;
  wings.push(wing);
  const tip = V(sign * 0.19, 0.43, 0.02);
  curve(butterfly, [V(0, 0.18, 0), V(sign * 0.08, 0.35, 0), tip], 0.008, midnight);
  bead(butterfly, tip, silk, 0.016);
}

// Each point has a sharp core, a soft aureole and an optional four-ray glint.
const orbitCount = 460,
  trailCount = 48,
  burstCount = 95;
const count = orbitCount + trailCount + burstCount;
const particles = new T.BufferGeometry();
const coords = new T.BufferAttribute(new Float32Array(count * 3), 3);
const lights = new T.BufferAttribute(new Float32Array(count * 2), 2);
particles.setAttribute('position', coords);
particles.setAttribute('light', lights);
const glow = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  uniforms: { resolution: { value: 1 } },
  vertexShader: `
    uniform float resolution;
    attribute vec2 light;
    varying float intensity;
    varying float flare;
    void main() {
      vec4 p=modelViewMatrix*vec4(position,1.);
      intensity=light.x;
      flare=step(.22,light.y);
      gl_PointSize=max(1.,light.y*resolution*28./(-p.z));
      gl_Position=projectionMatrix*p;
    }`,
  fragmentShader: `
    varying float intensity;
    varying float flare;
    void main() {
      vec2 p=abs(gl_PointCoord-.5)*2.;
      float d=length(p);
      float ray=flare*max(0.,1.-d)*exp(-46.*min(p.x,p.y));
      float a=exp(-d*5.)+.75*ray+.65*exp(-d*d*125.);
      gl_FragColor=vec4(mix(vec3(1.,.44,.12),vec3(1.,.94,.76),min(1.,a)),a*intensity);
    }`,
});
const dust = new T.Points(particles, glow);
dust.frustumCulled = false;
scene.add(dust);
const seeds = Array.from({ length: count }, () => random());
const burst = V(0, 0, 4);
let burstTime = -10;
function flight(p, t) {
  const a = t * 0.42 + 0.2 * sin(t * 0.87) - 0.04;
  p.set(
    3.46 * cos(a) + 0.22 * sin(t * 1.5),
    0.78 + 2.22 * sin(a) + 0.36 * sin(t * 1.74),
    2.9 + 0.72 * cos(a + 0.6),
  );
}

function animateLights(t) {
  const pos = V();
  for (let i = 0; i < orbitCount; i++) {
    const s = seeds[i];
    const u = (i / orbitCount + t * 0.038) % 1;
    const a = u * TAU * 1.55 + t * 0.27;
    const r = 1.34 + 2.96 * sin(u * 2.37) + 0.17 * sin(i * 17.2);
    const x = cos(a) * r,
      y = -3.68 + u * 7.8 + 0.37 * sin(2 * a) + 0.4 * (s - 0.5);
    coords.setXYZ(i, x, y, sin(a) * r);
    const twinkle = 0.68 + 0.47 * cos(s * 55 + t * 2.7);
    lights.setXY(i, twinkle * sin(PI * u), i % 37 === 0 ? 0.42 : 0.06 + s * 0.15);
  }
  for (let j = 0; j < trailCount; j++) {
    const u = j / trailCount,
      i = orbitCount + j;
    flight(pos, t - u * 1.22);
    coords.setXYZ(i, pos.x + u * 0.46 * sin(i), pos.y + u * (seeds[i] - 0.9), pos.z - 0.17);
    lights.setXY(i, 1 - u, j % 9 === 0 ? 0.32 : 0.15);
  }
  const age = smooth(t - burstTime, 0, 2.4);
  for (let j = 0; j < burstCount; j++) {
    const i = orbitCount + trailCount + j,
      a = (TAU * j) / burstCount;
    const r = (1 - (1 - age) ** 4) * (1.17 + seeds[i] * 0.09);
    const x = sin(a) ** 3,
      y = (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16;
    coords.setXYZ(i, burst.x + r * x, burst.y + r * y + age * 0.72, burst.z + age * seeds[i]);
    lights.setXY(i, 1.65 * (1 - age * age), j % 8 === 0 ? 0.52 : 0.21);
  }
  coords.needsUpdate = lights.needsUpdate = true;
}

function animateButterfly(t) {
  flight(butterfly.position, t);
  butterfly.rotation.set(
    0.15 + 0.26 * sin(t * 1.22),
    0.36 * sin(t * 0.7),
    1.05 * sin(t * 0.42) + 0.22 * sin(t * 2.2),
  );
  const angle = 0.64 + 0.59 * sin(t * 17 + 1.2 * sin(t * 3));
  wings[0].rotation.y = angle;
  wings[1].rotation.y = -angle;
}

export function start(canvas, reduced) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const target = new T.Vector2();
  const pointer = new T.Vector2();
  let elapsed = reduced ? 8 : 0;
  let previous = 0;
  let running = true;
  let maxPixels = 1200;

  function draw() {
    const t = elapsed;
    bouquet.rotation.y = 0.115 * sin(t * 0.43) + pointer.x * 0.33;
    bouquet.rotation.x = 0.036 * sin(t * 0.65) - pointer.y * 0.115;
    bouquet.position.y = 0.06 * sin(t * 1.16);
    for (const update of flowers) update(t);
    animateButterfly(t);
    animateLights(t);
    renderer.render(scene, camera);
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h || !running) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, maxPixels / w));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.zoom = Math.min(1, camera.aspect);
    camera.updateProjectionMatrix();
    glow.uniforms.resolution.value = (canvas.height * camera.zoom) / 10;
    draw();
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  if (reduced) return;

  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    target.set(
      (2 * (event.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (event.clientY - rect.top)) / rect.height,
    );
  }
  function sparkle(event) {
    aim(event);
    const scale = ((camera.position.z - 4) * Math.tan((camera.fov * PI) / 360)) / camera.zoom;
    burst.set(target.x * scale * camera.aspect, target.y * scale, 4);
    burstTime = elapsed;
  }
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('pointerdown', sparkle);
  canvas.addEventListener('pointerleave', () => target.set(0, 0));

  // Reduce fill rate on slower GPUs without changing the speed of the scene.
  let frames = 0,
    since = 0;
  function animate(now) {
    if (!running) return;
    const dt = previous ? (now - previous) / 1000 : 0;
    previous = now;
    elapsed += dt;
    pointer.lerp(target, 1 - Math.exp(-dt * 5));
    frames++;
    since += dt;
    if (since > 2) {
      if (frames / since < 25 && canvas.width > 600) {
        maxPixels = Math.max(600, canvas.width * 0.75);
        resize();
      }
      frames = since = 0;
    }
    draw();
    requestAnimationFrame(animate);
  }
  document.addEventListener('visibilitychange', () => {
    previous = 0;
  });
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      running = false;
      observer.disconnect();
      renderer.dispose();
    },
    { once: true },
  );
  requestAnimationFrame(animate);
}
