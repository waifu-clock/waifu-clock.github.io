import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture,
  CatmullRomCurve3, DirectionalLight, DoubleSide, EquirectangularReflectionMapping,
  ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, Path, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight,
  Points, PointsMaterial, Scene, ShadowMaterial, Shape, SphereGeometry, Sprite,
  SpriteMaterial, SRGBColorSpace, Texture, Vector3, WebGLRenderer
} from './vendor/three-0.180.0/three.module.min.js';

const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  return new CanvasTexture(canvas);
}

function glow(stops) {
  return texture(128, (ctx, size) => {
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (const [position, color] of stops) gradient.addColorStop(position, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
}

function studioEnvironment() {
  const map = texture(256, (ctx, size) => {
    ctx.fillStyle = '#252035';
    ctx.fillRect(0, 0, size, size);
    // Warm key, smaller cool rim, and a broad overhead softbox.
    for (const [x, y, radius, color] of [
      [55, 72, 68, '#fff2d6'], [185, 98, 52, '#a697fa'], [117, 24, 54, '#ffbdcb']
    ]) {
      const gradient = ctx.createRadialGradient(x, y, radius * .12, x, y, radius);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(30,24,39,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
    }
  });
  map.mapping = EquirectangularReflectionMapping;
  map.colorSpace = SRGBColorSpace;
  return map;
}

function roundedOutline(path, width, depth, radius) {
  const x = width / 2;
  const z = depth / 2;
  path.moveTo(-x + radius, -z);
  path.lineTo(x - radius, -z);
  path.quadraticCurveTo(x, -z, x, -z + radius);
  path.lineTo(x, z - radius);
  path.quadraticCurveTo(x, z, x - radius, z);
  path.lineTo(-x + radius, z);
  path.quadraticCurveTo(-x, z, -x, z - radius);
  path.lineTo(-x, -z + radius);
  path.quadraticCurveTo(-x, -z, -x + radius, -z);
  return path;
}

function giftPanel(width, depth, height, radius, hollow = false) {
  const bevel = .021;
  const outline = roundedOutline(new Shape(), width - bevel * 2, depth - bevel * 2, radius);
  if (hollow) outline.holes.push(roundedOutline(new Path(), width - .23, depth - .23, radius * .65));
  return new ExtrudeGeometry(outline, {
    depth: height - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 7
  }).rotateX(-Math.PI / 2).translate(0, bevel, 0);
}

function makeBowStrip(points, width) {
  const curve = new CatmullRomCurve3(points.map(point => new Vector3(...point)));
  const side = new Vector3(0, .27, 1).normalize();
  const positions = [];
  const faces = [];
  for (let row = 0; row <= 40; row++) {
    const t = row / 40;
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const across = side.clone().addScaledVector(tangent, -side.dot(tangent)).normalize();
    const normal = tangent.clone().cross(across);
    const breadth = width * (.55 + .45 * Math.sin(Math.PI * t));
    for (let col = 0; col <= 4; col++) {
      const s = col / 4 - .5;
      const vertex = center.clone().addScaledVector(across, s * breadth)
        .addScaledVector(normal, .028 * (1 - 4 * s * s));
      positions.push(vertex.x, vertex.y, vertex.z);
      if (row && col) {
        const i = row * 5 + col;
        faces.push(i - 6, i - 5, i, i - 6, i, i - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function buildGift(scene) {
  const grain = texture(128, (ctx, size) => {
    const pixels = ctx.createImageData(size, size);
    let seed = 16543;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const value = 116 + (seed >>> 28) * 3;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
  });
  const base = new Group();
  const lid = new Group();
  const paper = new MeshPhysicalMaterial({ color: 0xa01c3e, roughness: .48, metalness: .08, clearcoat: .15, bumpMap: grain, bumpScale: .014 });
  const lidPaper = new MeshPhysicalMaterial({ color: 0xb92a4d, roughness: .41, metalness: .10, clearcoat: .19, bumpMap: grain, bumpScale: .011 });
  const lining = new MeshPhysicalMaterial({ color: 0x69152e, roughness: .55 });
  const foil = new MeshPhysicalMaterial({
    color: 0xeab367,
    metalness: .66,
    roughness: .29,
    clearcoat: .24,
    sheen: .6,
    sheenColor: 0xffd68e,
    side: DoubleSide
  });

  function place(parent, geometry, material, x = 0, y = 0, z = 0, castsShadow = true) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castsShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const band = (parent, w, h, d, x, y, z) => place(parent, new BoxGeometry(w, h, d), foil, x, y, z);

  place(base, giftPanel(2.06, 1.72, .14, .08), lining);
  place(base, giftPanel(2.06, 1.72, 1.14, .085, true), [lining, paper], 0, .112);
  for (const side of [-1, 1]) {
    band(base, .32, 1.13, .013, 0, .63, side * .861);
    band(base, .013, 1.13, .32, side * 1.031, .63, 0);
    band(lid, .32, .245, .013, 0, .14, side * .926);
    band(lid, .013, .245, .32, side * 1.096, .14, 0);
  }

  place(lid, giftPanel(2.19, 1.85, .29, .10), lidPaper);
  band(lid, 2.14, .015, .32, 0, .292, 0);
  band(lid, .32, .015, 1.81, 0, .297, 0);
  for (const side of [-1, 1]) {
    place(lid, makeBowStrip([
      [0, .34, 0], [side * .30, .56, -.12], [side * .68, .66, -.13],
      [side * .78, .51, .03], [side * .53, .34, .12], [side * .04, .34, .02]
    ], .29), foil);
    place(lid, makeBowStrip([
      [side * .05, .34, .02], [side * .24, .33, .28], [side * .47, .32, .64],
      [side * .56, .28, .93], [side * .57, .17, 1.02]
    ], .27), foil);
  }
  place(lid, new SphereGeometry(.14, 18, 12), foil, 0, .38, 0).scale.set(1, .66, 1.03);

  const gift = new Group();
  gift.rotation.y = -.12;
  gift.add(base, lid);
  scene.add(gift);
  return { gift, lid };
}

function makeSparkles(scene) {
  const count = 66;
  const data = new Float32Array(count * 3);
  const sparks = [];
  let seed = 8167;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const radius = .38 + random() * 1.02;
    sparks.push([Math.cos(angle) * radius, Math.sin(angle) * radius, .6 + random() * 1.14, random() * .52]);
  }
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(data, 3);
  geometry.setAttribute('position', positions);
  const map = glow([[0, '#fffcdf'], [.21, '#ffd484'], [.46, '#e5a85299'], [1, '#ffb95b00']]);
  const material = new PointsMaterial({
    color: 0xffd582,
    map,
    size: .095,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  return time => {
    const age = time - .8;
    material.opacity = .91 * smooth(age / .34) * (1 - smooth((age - 1.24) / .88));
    for (let i = 0; i < count; i++) {
      const [x, z, height, delay] = sparks[i];
      const p = clamp((age - delay) / 1.74);
      positions.setXYZ(i, x * (.13 + p), .99 + height * p - .35 * p * p, z * (.13 + p));
    }
    positions.needsUpdate = true;
  };
}

function disposeScene(scene) {
  const resources = new Set([scene.environment]);
  scene.traverse(node => {
    if (node.geometry) resources.add(node.geometry);
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      resources.add(material);
      for (const map of [material.map, material.bumpMap, material.alphaMap]) {
        if (map) resources.add(map);
      }
    }
  });
  for (const item of resources) item?.dispose();
}

export function createChristmasGift(stage, onContextLost) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.environment = studioEnvironment();
  scene.environmentIntensity = .69;
  const camera = new PerspectiveCamera(34, 1, .1, 30);
  const { gift, lid } = buildGift(scene);

  scene.add(new HemisphereLight(0xffe5d7, 0x342032, 1.38));
  const key = new DirectionalLight(0xffe5cd, 2.65);
  key.position.set(-3.6, 6, 4.0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: .2, far: 15 });
  key.shadow.radius = 4;
  key.shadow.normalBias = .025;
  key.shadow.bias = -.00015;
  scene.add(key);
  const rim = new DirectionalLight(0xc0a9ff, 1.65);
  rim.position.set(3, 4.5, -4);
  scene.add(rim);
  const interior = new PointLight(0xffc078, 0, 4.0, 2);
  interior.position.set(0, 1.16, 0);
  gift.add(interior);

  const shadow = new Mesh(new PlaneGeometry(13, 13), new ShadowMaterial({ opacity: .19 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -.025;
  shadow.receiveShadow = true;
  scene.add(shadow);
  const contact = new Mesh(new PlaneGeometry(4.0, 3.55), new MeshBasicMaterial({
    map: glow([[0, '#06030bef'], [.4, '#06030bb0'], [1, '#06030b00']]),
    transparent: true,
    opacity: .46,
    depthWrite: false
  }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -.017;
  scene.add(contact);

  const warmLight = glow([[0, '#ffd5a0db'], [.29, '#f8955770'], [1, '#fb7f6200']]);
  const innerGlow = new Sprite(new SpriteMaterial({
    map: warmLight, opacity: 0, transparent: true, blending: AdditiveBlending, depthWrite: false
  }));
  innerGlow.position.set(0, 1.29, 0);
  innerGlow.scale.set(1.68, 1.08, 1);
  gift.add(innerGlow);
  const sparkleAt = makeSparkles(scene);

  const icon = new Image();
  const iconMap = new Texture(icon);
  iconMap.colorSpace = SRGBColorSpace;
  const iconMask = texture(128, (ctx, size) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, 21);
    ctx.fill();
  });
  const reveal = new Sprite(new SpriteMaterial({
    map: iconMap, alphaMap: iconMask, opacity: 0, transparent: true, depthWrite: false
  }));
  reveal.renderOrder = 2;
  scene.add(reveal);

  let pose = 0;
  let frame;
  const duration = 2.65;

  function renderAt(time) {
    pose = time;
    const open = smooth((time - .44) / 1.09);
    const unveil = smooth((time - .91) / .67);
    const angle = .48 + .22 * smooth(time / 2.6);
    const radius = (camera.aspect < 1 ? 7.48 : 6.83) + .43 * open;
    camera.position.set(Math.sin(angle) * radius, 3.35 - .27 * open, Math.cos(angle) * radius);
    camera.lookAt(.19 * open, 1.46 + .08 * open, -.13 * open);

    lid.position.set(.64 * open, 1.24 + 1.39 * open, -.60 * open);
    lid.rotation.set(-.58 * open, -.30 * open, -.39 * open);
    interior.intensity = 13 * open * (1 - .33 * unveil);
    innerGlow.material.opacity = .43 * open * (1 - .38 * unveil);

    reveal.position.set(-.22 * unveil, 1.03 + 1.12 * unveil, .27 + .03 * unveil);
    reveal.scale.setScalar(.52 + .49 * unveil);
    reveal.material.opacity = icon.naturalWidth ? unveil : 0;
    sparkleAt(time);

    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderAt(pose);
  }

  function onIconLoad() {
    iconMap.needsUpdate = true;
    renderAt(pose);
  }

  function open(onComplete) {
    let begin;
    function draw(now) {
      begin ??= now;
      const time = Math.min((now - begin) / 1000, duration);
      renderAt(time);
      if (time < duration) frame = requestAnimationFrame(draw);
      else onComplete();
    }

    frame = requestAnimationFrame(draw);
  }

  const observer = new ResizeObserver(resize);
  icon.addEventListener('load', onIconLoad, { once: true });
  canvas.addEventListener('webglcontextlost', onContextLost, { once: true });
  stage.append(canvas);
  resize();
  stage.dataset.model = '';
  observer.observe(stage);
  icon.src = stage.dataset.icon;

  function dispose() {
    cancelAnimationFrame(frame);
    observer.disconnect();
    icon.removeEventListener('load', onIconLoad);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    disposeScene(scene);
    key.shadow.dispose();
    renderer.dispose();
    canvas.remove();
    delete stage.dataset.model;
  }

  return { open, dispose };
}
