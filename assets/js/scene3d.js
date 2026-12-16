/* Interactive 3D playback of a human demonstration, lit like the rendered videos.
 *
 * Scenes come from h2r-bench's export-task-media: scene.json describes meshes, materials, tables, camera
 * and the studio style; data.bin.gz holds the arrays it points into. A method's recorded rollout of the
 * task (export-leaderboard-media) can be shown over it: the robot asset (robot.json, robot.bin.gz) moved
 * by the rollout's track (track.json, track.bin.gz), with the demonstration as translucent references.
 * The studio follows studio() of the Blender render: three soft lights placed relative to the view,
 * a uniform sky, a grey backdrop below that only bounces light, AgX, all composited on white.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array, u32: Uint32Array };

async function fetchGzip(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

/* The video's last step: Blender's AgX on straight (unpremultiplied) colour, then over exact white.
   Tone mapping the premultiplied colour would darken every partly covered edge pixel into an outline.
   AgX comes from a table baked from Blender's own transform (media repo, website/agx_lut.py): three's
   built-in AgX is brighter and less saturated. The table is indexed by log2 over AgX's range. */
const AGX = { size: 33, lowEv: -12.47393, highEv: 4.026069, file: "agx-base-srgb-33.bin.gz" };
const WhiteCompositeShader = {
  uniforms: { tDiffuse: { value: null }, lut: { value: null } },
  defines: { LUT_SIZE: AGX.size.toFixed(1), LOW_EV: AGX.lowEv.toFixed(6), HIGH_EV: AGX.highEv.toFixed(6) },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform highp sampler3D lut;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float a = clamp(c.a, 0.0, 1.0);
      vec3 straight = a > 1e-4 ? c.rgb / a : vec3(0.0);
      vec3 t = clamp((log2(max(straight, vec3(1e-10))) - LOW_EV) / (HIGH_EV - LOW_EV), 0.0, 1.0);
      vec3 shown = texture(lut, (t * (LUT_SIZE - 1.0) + 0.5) / LUT_SIZE).rgb;
      gl_FragColor = vec4(mix(vec3(1.0), shown, a), 1.0);
    }`,
};

/* A gzip file's content, whether or not the server already decoded it (Content-Encoding). */
async function gunzip(buffer) {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buffer;
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

function viewer(buffer) {
  return (entry) => new TYPES[entry.t](buffer, entry.o, entry.n);
}

let agxLut;
function loadAgx(base) {
  agxLut ??= fetchGzip(`${base}/${AGX.file}`).then((buffer) => {
    const tex = new THREE.Data3DTexture(new Uint8Array(buffer), AGX.size, AGX.size, AGX.size);
    tex.format = THREE.RGBAFormat;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    return tex;
  });
  return agxLut;
}

const manoCache = new Map();
function loadMano(base) {
  if (!manoCache.has(base)) {
    manoCache.set(
      base,
      Promise.all([fetch(`${base}/mano.json`).then((r) => r.json()), fetchGzip(`${base}/mano.bin.gz`)]).then(
        ([meta, buffer]) => {
          const view = viewer(buffer);
          const sides = {};
          for (const [side, s] of Object.entries(meta.sides)) {
            sides[side] = { ...s, start: view(s.start), column: view(s.column), weight: view(s.weight), index: view(s.index) };
          }
          return sides;
        }
      )
    );
  }
  return manoCache.get(base);
}

function srgbColor(hex) {
  return new THREE.Color().setRGB(
    ...[0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    THREE.SRGBColorSpace
  );
}

function linearColor(rgb) {
  return new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
}

function surfaceMaterial(spec, textures) {
  const props = { roughness: spec.roughness, metalness: spec.metallic, side: THREE.DoubleSide };
  if (spec.image) {
    props.map = textures.get(spec.image);
    if (spec.srgb) props.color = srgbColor(spec.srgb); // Multiplies the texture, as the Blender tint does.
  } else if (spec.rgba) {
    props.color = new THREE.Color().setRGB(spec.rgba[0], spec.rgba[1], spec.rgba[2], THREE.SRGBColorSpace);
  } else {
    props.color = srgbColor(spec.srgb);
  }
  if (spec.transmission) {
    const glass = new THREE.MeshPhysicalMaterial({ ...props, transmission: spec.transmission, ior: 1.5, thickness: 0.004 });
    // Glass shows what is behind it, the sky included, as in the video; three would instead let the
    // page's white through by lowering the glass's alpha where nothing is behind it.
    glass.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <transmission_fragment>",
        "#include <transmission_fragment>\n\tmaterial.transmissionAlpha = 1.0;"
      );
    };
    return glass;
  }
  return new THREE.MeshStandardMaterial(props);
}

function buildMesh(entry, view) {
  const q = view(entry.position);
  const position = new Float32Array(q.length);
  for (let i = 0; i < q.length; i += 3) {
    for (let k = 0; k < 3; k++) position[i + k] = (q[i + k] / 32767) * entry.half[k] + entry.center[k];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  // Decoded to floats: the path tracer reads attributes as stored, without normalizing integers.
  const decode = (array, scale) => Float32Array.from(array, (x) => Math.max(x / scale, -1));
  geometry.setAttribute("normal", new THREE.BufferAttribute(decode(view(entry.normal), 127), 3));
  if (entry.uv) geometry.setAttribute("uv", new THREE.BufferAttribute(decode(view(entry.uv), 65535), 2));
  geometry.setIndex(new THREE.BufferAttribute(view(entry.index), 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/* One rigid track of a rollout: int16 positions within the track's bounds and int16 wxyz quaternions. */
function rigidTrack(entry, view) {
  const position = view(entry.position), quaternion = view(entry.quaternion);
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  return (f, matrix) => {
    const i = f * 3, j = f * 4;
    p.set(...[0, 1, 2].map((k) => (position[i + k] / 32767) * entry.half[k] + entry.center[k]));
    q.set(quaternion[j + 1], quaternion[j + 2], quaternion[j + 3], quaternion[j]).normalize();
    return matrix.compose(p, q, one);
  };
}

/* A reference layer of the evaluation videos: one translucent colour. */
function ghostMaterial(rgba) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(rgba[0], rgba[1], rgba[2], THREE.SRGBColorSpace),
    roughness: 0.6, metalness: 0, transparent: true, opacity: rgba[3], depthWrite: false, side: THREE.DoubleSide,
  });
}

function setMatrix(matrix, m, o = 0) {
  return matrix.set(m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5], m[o + 6], m[o + 7], m[o + 8], m[o + 9], m[o + 10], m[o + 11], 0, 0, 0, 1);
}

/* One hand: rigid motion R_f, t_f of a shape mean + coef_f · basis, then the shared subdivision stencil. */
class Hand {
  constructor(entry, view, topology, material) {
    this.rigid = view(entry.rigid);
    this.mean = view(entry.mean);
    this.k = entry.components;
    // Basis rows and coefficient columns come as int16, each with its own scale.
    const n = this.mean.length, k = this.k;
    const qBasis = view(entry.basis), qCoef = view(entry.coef);
    this.basis = new Float32Array(qBasis.length);
    for (let j = 0; j < k; j++) {
      const scale = entry.basis_scale[j];
      for (let i = 0; i < n; i++) this.basis[j * n + i] = qBasis[j * n + i] * scale;
    }
    this.coef = new Float32Array(qCoef.length);
    for (let i = 0; i < qCoef.length; i++) this.coef[i] = qCoef[i] * entry.coef_scale[i % k];
    this.topology = topology;
    this.base = new Float32Array(this.mean.length);
    this.local = new Float32Array(this.mean.length);
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(topology.count * 3), 3);
    this.position.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.position);
    geometry.setIndex(new THREE.BufferAttribute(topology.index, 1));
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  setFrame(f) {
    const { mean, basis, k, local, base } = this;
    const n = mean.length;
    local.set(mean);
    const c = this.coef;
    for (let j = 0; j < k; j++) {
      const w = c[f * k + j];
      const row = j * n;
      for (let i = 0; i < n; i++) local[i] += w * basis[row + i];
    }
    const r = this.rigid, o = f * 12;
    for (let i = 0; i < n; i += 3) {
      const x = local[i], y = local[i + 1], z = local[i + 2];
      base[i] = r[o] * x + r[o + 1] * y + r[o + 2] * z + r[o + 9];
      base[i + 1] = r[o + 3] * x + r[o + 4] * y + r[o + 5] * z + r[o + 10];
      base[i + 2] = r[o + 6] * x + r[o + 7] * y + r[o + 8] * z + r[o + 11];
    }
    const { start, column, weight, count } = this.topology;
    const out = this.position.array;
    for (let v = 0; v < count; v++) {
      let x = 0, y = 0, z = 0;
      for (let e = start[v]; e < start[v + 1]; e++) {
        const b = column[e] * 3, w = weight[e];
        x += w * base[b];
        y += w * base[b + 1];
        z += w * base[b + 2];
      }
      out[v * 3] = x;
      out[v * 3 + 1] = y;
      out[v * 3 + 2] = z;
    }
    this.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.computeBoundingSphere();
  }
}

export class Scene3D {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // The composer's multisampled target antialiases.
      alpha: false,
      preserveDrawingBuffer: !!options.preserveDrawingBuffer,
      powerPreference: "high-performance",
    });
    const r = this.renderer;
    r.setPixelRatio(options.pixelRatio ?? Math.min(window.devicePixelRatio, 2));
    r.setClearColor(0x000000, 0); // Transparent: the last pass puts the picture over white by its alpha.
    r.toneMapping = THREE.NoToneMapping; // AgX is applied by the last pass, after ambient occlusion.
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    // PCF with a normal-offset bias: VSM's blur leaves stripes and blocks (acne) on GPUs.
    r.shadowMap.type = options.shadowType === "vsm" ? THREE.VSMShadowMap : THREE.PCFShadowMap;
    r.domElement.classList.add("scene3d-canvas");
    container.append(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.01, 50);
    this.camera.up.set(0, 0, 1);
    this.frame = -1;
    this.mode = "raster";
    this.restedSince = 0;
    this.time = 0;
    this.playing = false;
    this.dirty = true;
    this.listeners = new Set();
    this.viewListeners = new Set();
    this.composer = new EffectComposer(
      r,
      new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: options.samples ?? 4 })
    );
    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
  }

  async load(base, sceneDir) {
    const url = `${base}/${sceneDir}`;
    const [meta, buffer, mano, lut] = await Promise.all([
      fetch(`${url}/scene.json`).then((r) => r.json()),
      fetchGzip(`${url}/data.bin.gz`),
      loadMano(base),
      loadAgx(base),
    ]);
    this.lut = lut;
    this.meta = meta;
    const view = viewer(buffer);
    const style = meta.style;
    const loader = new THREE.TextureLoader();
    const textures = new Map();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    await Promise.all(
      [...new Set(meta.actors.map((a) => a.material.image).filter(Boolean))].map(async (file) => {
        const tex = await loader.loadAsync(`${url}/${file}`);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAniso);
        textures.set(file, tex);
      })
    );

    const geometries = meta.meshes.map((m) => buildMesh(m, view));
    this.motion = meta.motion ? view(meta.motion) : null;
    this.tracks = meta.actors.filter((a) => "track" in a).length;
    this.actors = meta.actors.map((a) => {
      const mesh = new THREE.Mesh(geometries[a.mesh], surfaceMaterial(a.material, textures));
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true;
      if (a.matrix) setMatrix(mesh.matrix, a.matrix);
      this.scene.add(mesh);
      return { mesh, track: a.track };
    });

    // The videos' large area lights spread skin highlights thin; point lights would concentrate them
    // into a pale sheen, so the skin's specular is weakened and broadened here.
    const skin = new THREE.MeshPhysicalMaterial({
      color: srgbColor(style.skin.srgb),
      roughness: this.options.skinRoughness ?? Math.max(style.skin.roughness, 0.6),
      metalness: 0,
      specularIntensity: this.options.skinSpecular ?? 0.5,
    });
    // The path tracer has the real area lights, so it takes the skin as the video does.
    this.skin = { material: skin, raster: { roughness: skin.roughness, specularIntensity: skin.specularIntensity },
                  traced: { roughness: style.skin.roughness, specularIntensity: 1 } };
    this.hands = meta.hands.map((h) => new Hand(h, view, mano[h.side], skin));
    for (const hand of this.hands) this.scene.add(hand.mesh);

    const tabletop = new THREE.MeshStandardMaterial({
      color: srgbColor(style.tabletop.srgb),
      roughness: style.tabletop.roughness,
      metalness: style.tabletop.metallic,
    });
    for (const t of meta.tables) {
      // A cylinder's size is its bounding box (2r, 2r, length); three.js cylinders stand along y, the scene's up is z.
      const geometry = t.shape === "cylinder"
        ? new THREE.CylinderGeometry(t.size[0] / 2, t.size[0] / 2, t.size[2], 128).rotateX(Math.PI / 2)
        : new THREE.BoxGeometry(...t.size);
      const box = new THREE.Mesh(geometry, tabletop);
      box.position.fromArray(t.pos);
      box.quaternion.set(t.rotation[1], t.rotation[2], t.rotation[3], t.rotation[0]);
      box.castShadow = box.receiveShadow = true;
      this.scene.add(box);
    }

    this.buildStudio();
    this.buildPasses();
    this.setInitialView();
    this.setFrame(0);
    if (this.options.interactive !== false) {
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.target.fromArray(meta.camera.lookat);
      this.controls.enableDamping = false; // The view stops the moment the drag does.
      this.controls.addEventListener("change", () => {
        this.placeLights();
        this.dirty = true;
        this.emitView();
      });
      this.controls.addEventListener("start", () => (this.interacting = true));
      this.controls.addEventListener("end", () => (this.interacting = false));
      this.controls.update();
    }
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(this.container);
    this.resize();
    this.renderer.setAnimationLoop(this.loop);
    return this;
  }

  buildStudio() {
    const { meta } = this;
    const style = meta.style;
    const studio = meta.studio;
    this.center = new THREE.Vector3().fromArray(studio.lookat);
    this.lights = style.lights.map((spec) => {
      // Irradiance P / pi / d^2 straight ahead, as a small Blender area light of P watts gives; these discs
      // are large (radius about a quarter of their distance), and a disc of radius r gives d^2 / (r^2 + d^2)
      // of that on its axis.
      const power = spec.power * studio.distance ** 2;
      const d2 = spec.offset.reduce((sum, x) => sum + x * x, 0), r2 = (spec.size / 2) ** 2;
      const light = new THREE.SpotLight(linearColor(spec.color), power * style.watts_to_intensity * (d2 / (r2 + d2)));
      if (this.options.only === "world") light.intensity = 0; // Diagnostics: one source at a time.
      light.decay = 2;
      light.angle = Math.PI / 2.4;
      light.penumbra = 1;
      light.castShadow = true;
      light.shadow.mapSize.set(2048, 2048);
      light.shadow.camera.near = 0.05 * studio.distance;
      light.shadow.camera.far = 6 * studio.distance;
      // Softness grows with the emitter's size, as the disc lights' penumbrae do (VSM only; PCF soft has its own).
      light.shadow.radius = 4 + 10 * spec.size;
      light.shadow.blurSamples = 16;
      light.shadow.bias = this.options.shadowBias ?? -0.0005;
      light.shadow.normalBias = (this.options.normalBias ?? 0.004) * studio.distance;
      light.target.position.copy(this.center);
      this.scene.add(light, light.target);
      return { light, spec };
    });
    this.placeLights();

    // The environment: the sky above, and below it what the subject sees there. In the video that is the
    // tabletop when it is large (it fills most of the view down) and the grey backdrop around a small
    // one; both bounce the lights and the sky back up. Each counts by the share of the lower hemisphere
    // it covers as seen from the subject, a table being approximated by a disc of the same area.
    const sky = linearColor(style.world.color).multiplyScalar(this.options.only === "lights" ? 0 : style.world.strength);
    const bounce = (albedo, z) => {
      const point = new THREE.Vector3(this.center.x, this.center.y, z);
      const irradiance = sky.clone().multiplyScalar(Math.PI);
      for (const { light } of this.lights) {
        const toLight = light.position.clone().sub(point);
        const d2 = toLight.lengthSq();
        irradiance.add(light.color.clone().multiplyScalar((light.intensity * Math.max(0, toLight.z) / Math.sqrt(d2)) / d2));
      }
      return irradiance.multiply(albedo).multiplyScalar((this.options.ground ?? 1) / Math.PI);
    };
    const groundRadiance = bounce(srgbColor(style.surface.srgb), meta.backdrop_z);
    // The path tracer has the tabletop as geometry; its environment holds only the sky and the backdrop.
    this.sky = sky.clone();
    this.backdropRadiance = groundRadiance.clone();
    let covered = 0;
    const tableRadiance = new THREE.Color(0, 0, 0);
    for (const t of meta.tables) {
      const top = t.pos[2] + t.size[2] / 2;
      const h = this.center.z - top;
      if (h <= 0) continue;
      const r = t.shape === "cylinder" ? t.size[0] / 2 : Math.sqrt((t.size[0] * t.size[1]) / Math.PI);
      const share = Math.min(1 - covered, 1 - h / Math.hypot(h, r));
      tableRadiance.add(bounce(srgbColor(style.tabletop.srgb), top).multiplyScalar(share));
      covered += share;
    }
    groundRadiance.multiplyScalar(1 - covered).add(tableRadiance);
    // What refracting glass sees behind it: the sky, drawn only into three's transmission pass. In the
    // picture itself the background stays empty, so it composites as white.
    const domeColor = { value: sky.clone() };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 8),
      new THREE.ShaderMaterial({
        uniforms: { color: domeColor, shown: { value: 0 } },
        vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform vec3 color; uniform float shown; void main() { gl_FragColor = vec4(color * shown, 0.0); }",
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.NoBlending,
      })
    );
    dome.position.copy(this.center);
    dome.renderOrder = -1;
    dome.frustumCulled = false;
    dome.castShadow = dome.receiveShadow = false;
    dome.onBeforeRender = (renderer) => {
      // Shown in any target but the composer's own, that is, in three's transmission pass.
      const target = renderer.getRenderTarget();
      const own = [this.composer.renderTarget1, this.composer.renderTarget2];
      dome.material.uniforms.shown.value = target && !own.includes(target) ? 1 : 0;
      dome.material.uniformsNeedUpdate = true;
    };
    this.scene.add(dome);
    this.dome = dome;

    const env = new THREE.Scene();
    env.background = sky;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: groundRadiance }));
    floor.position.set(this.center.x, this.center.y, meta.backdrop_z);
    env.add(floor);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(env, 0, 0.01, 1000, { position: this.center }).texture;
    pmrem.dispose();
  }

  /* Sky light reaching a point is blocked by what is near it; the videos get that from path tracing,
     here screen-space ambient occlusion (GTAO) approximates it, scaled to the subject's size. */
  buildPasses() {
    const c = this.composer;
    c.addPass(new RenderPass(this.scene, this.camera));
    if (this.options.ao !== false) {
      const d = this.meta.studio.distance;
      this.gtao = new GTAOPass(this.scene, this.camera, 1, 1);
      this.gtao.updateGtaoMaterial({ radius: 0.06 * d, distanceExponent: 1, thickness: 0.02 * d, scale: 1, samples: 16 });
      this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
      this.gtao.blendIntensity = this.options.aoIntensity ?? 1;
      if (this.options.aoOutput) this.gtao.output = GTAOPass.OUTPUT[this.options.aoOutput];
      c.addPass(this.gtao);
    }
    const finish = new ShaderPass(WhiteCompositeShader);
    finish.uniforms.lut.value = this.lut;
    c.addPass(finish);
  }

  /* The lights keep their place relative to the view, as the videos' studio is set for its camera. */
  placeLights() {
    const dist = this.meta.studio.distance;
    // "front" points from the subject back towards the camera, level with the floor.
    const front = this.camera.getWorldDirection(new THREE.Vector3()).negate().setZ(0);
    if (front.lengthSq() < 1e-12) front.set(1, 0, 0);
    front.normalize();
    const side = new THREE.Vector3(-front.y, front.x, 0);
    const up = new THREE.Vector3(0, 0, 1);
    for (const { light, spec } of this.lights) {
      const [s, f, u] = spec.offset;
      light.position
        .copy(this.center)
        .addScaledVector(side, s * dist)
        .addScaledVector(front, f * dist)
        .addScaledVector(up, u * dist);
    }
  }

  setInitialView() {
    const c = this.meta.camera;
    const az = THREE.MathUtils.degToRad(c.azimuth), el = THREE.MathUtils.degToRad(c.elevation);
    const towards = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el));
    this.camera.fov = c.fovy;
    this.camera.position.fromArray(c.lookat).addScaledVector(towards, -c.distance);
    this.camera.lookAt(new THREE.Vector3().fromArray(c.lookat));
    this.camera.updateProjectionMatrix();
    if (this.lights) this.placeLights();
  }

  resetView() {
    this.setInitialView();
    if (this.controls) {
      this.controls.target.fromArray(this.meta.camera.lookat);
      this.controls.update();
    }
    this.dirty = true;
    this.emitView();
  }

  /* The camera's axes in world coordinates (z up): right, up, and back (towards the viewer). */
  cameraBasis() {
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    return { right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]], back: [e[8], e[9], e[10]] };
  }

  /* Calls fn with cameraBasis() now and whenever the view turns. */
  onView(fn) {
    this.viewListeners.add(fn);
    if (this.meta) fn(this.cameraBasis());
    return () => this.viewListeners.delete(fn);
  }

  emitView() {
    if (!this.viewListeners.size) return;
    const basis = this.cameraBasis();
    for (const fn of this.viewListeners) fn(basis);
  }

  get duration() {
    return this.meta.length / this.meta.fps;
  }

  setFrame(f) {
    f = Math.max(0, Math.min(this.meta.length - 1, f | 0));
    if (f === this.frame) return;
    this.frame = f;
    if (this.motion) {
      for (const { mesh, track } of this.actors) {
        if (track === undefined) continue;
        setMatrix(mesh.matrix, this.motion, (f * this.tracks + track) * 12);
        mesh.matrixWorldNeedsUpdate = true;
      }
    }
    for (const hand of this.hands) hand.setFrame(f);
    if (this.rollout) this.placeRollout(f);
    this.dirty = true;
  }

  /* The rollout over the demonstration. track and robot are the parsed track.json and robot.json, with
     their data files; references gives the colours of the object and human hand layers. The robot holds
     its last recorded pose after the rollout ended. */
  async showRollout({ track, trackData, robot, robotData, references }) {
    if (track.source.task_id !== this.meta.source.task_id) throw new Error("The rollout is of another task");
    if (track.robot_identity !== robot.identity) throw new Error("The rollout is of another robot asset");
    const tview = viewer(await gunzip(trackData)), rview = viewer(await gunzip(robotData));
    const geometries = robot.meshes.map((m) => buildMesh(m, rview));
    const bodies = track.bodies.map((entry) => ({ pose: rigidTrack(entry, tview), matrix: new THREE.Matrix4() }));
    const parts = robot.actors.map((a) => {
      const mesh = new THREE.Mesh(geometries[a.mesh], surfaceMaterial(a.material, new Map()));
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      return { mesh, body: a.body, local: setMatrix(new THREE.Matrix4(), a.matrix) };
    });
    // A measured part takes the demonstration's mesh and look; the demonstration's own becomes its reference.
    const objectGhost = ghostMaterial(references.object), handGhost = ghostMaterial(references.human_hand);
    const objects = track.objects.map((entry) => {
      const reference = this.actors[entry.actor].mesh;
      const mesh = new THREE.Mesh(reference.geometry, reference.material);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = mesh.receiveShadow = true;
      this.scene.add(mesh);
      reference.material = objectGhost;
      reference.castShadow = false;
      return { mesh, reference, pose: rigidTrack(entry, tview) };
    });
    for (const hand of this.hands) {
      hand.mesh.material = handGhost;
      hand.mesh.castShadow = false;
    }
    this.rollout = { frames: track.frames, bodies, parts, objects };
    this.placeRollout(Math.max(this.frame, 0));
    this.dirty = true;
  }

  placeRollout(f) {
    const { frames, bodies, parts, objects } = this.rollout;
    const g = Math.min(f, frames - 1);
    for (const body of bodies) body.pose(g, body.matrix);
    for (const part of parts) {
      part.mesh.matrix.multiplyMatrices(bodies[part.body].matrix, part.local);
      part.mesh.matrixWorldNeedsUpdate = true;
    }
    for (const object of objects) {
      object.pose(g, object.mesh.matrix);
      object.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  /* Shows or hides the demonstration's references (its objects and hands) under a rollout. */
  setReferences(shown) {
    if (!this.rollout) return;
    for (const { reference } of this.rollout.objects) reference.visible = shown;
    for (const hand of this.hands) hand.mesh.visible = shown;
    this.dirty = true;
  }

  seek(seconds) {
    this.time = Math.max(0, Math.min(this.duration, seconds));
    this.setFrame(Math.floor(this.time * this.meta.fps));
    this.emit();
  }

  play() {
    if (this.time >= this.duration - 1e-6) this.time = 0;
    this.playing = true;
    this.last = undefined;
    this.emit();
  }

  pause() {
    this.playing = false;
    this.emit();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /* ---------- Path tracing, once the view rests ----------
     The real-time picture approximates what the videos get from Cycles. When nothing moves for a moment,
     a path tracer takes over and refines the same view sample by sample: the videos' disc lights, light
     bouncing between surfaces, glass refracting the sky. Anything that moves the view returns to the
     real-time picture at once. */

  get tracing() {
    return this.mode === "trace";
  }

  async ensureTracer() {
    if (this.tracer) return this.tracer;
    const { WebGLPathTracer, ShapedAreaLight } = await import("three-gpu-pathtracer");
    const pt = new WebGLPathTracer(this.renderer);
    pt.renderToCanvas = false;
    pt.rasterizeScene = false;
    pt.renderDelay = 0;
    pt.fadeDuration = 0;
    pt.minSamples = 1;
    pt.bounces = 8; // As the videos' max_bounces.
    pt.transmissiveBounces = 8;
    pt.filterGlossyFactor = 0.2;
    pt.tiles.set(2, 2);
    // Rays from the camera that hit nothing leave the pixel empty, so it composites as white; rays that
    // went through glass see the sky. That is how Blender renders with a transparent film.
    const material = pt._pathTracer.material;
    const branch = /if \( state\.firstRay \|\| state\.transmissiveRay \) \{\s*gl_FragColor\.rgb \+= sampleBackground\( ray\.direction, rand2\( 2 \) \) \* state\.throughputColor;\s*gl_FragColor\.a = backgroundAlpha;/;
    if (!branch.test(material.fragmentShader)) throw new Error("Path tracer shader changed; update the background patch");
    material.fragmentShader = material.fragmentShader.replace(
      branch,
      `if ( state.firstRay ) {
        gl_FragColor.a = 0.0;
      } else if ( state.transmissiveRay ) {
        gl_FragColor.rgb += sampleBackground( ray.direction, rand2( 2 ) ) * state.throughputColor;`
    );
    material.needsUpdate = true;

    // The videos' studio lights: discs of the given size, P / (pi A) radiance for P watts over area A.
    const { style, studio } = this.meta;
    this.discs = this.lights.map(({ spec }) => {
      const diameter = spec.size * studio.distance;
      const area = Math.PI * (diameter / 2) ** 2;
      const power = spec.power * studio.distance ** 2;
      const disc = new ShapedAreaLight(linearColor(spec.color), (power / (Math.PI * area)) * (this.options.discScale ?? 1), diameter, diameter);
      disc.isCircular = true;
      if (this.options.only === "world") disc.intensity = 0;
      disc.visible = false;
      this.scene.add(disc);
      return disc;
    });

    // Sky above, backdrop below, as an equirectangular map. three's maps put +Y up; the scene's up is +Z.
    const w = 64, h = 32;
    const data = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const theta = ((y + 0.5) / h - 0.5) * Math.PI;
      for (let x = 0; x < w; x++) {
        const phi = ((x + 0.5) / w - 0.5) * 2 * Math.PI;
        const z = Math.cos(theta) * Math.sin(phi);
        const c = z > 0 ? this.sky : this.backdropRadiance;
        data.set([c.r, c.g, c.b, 1], (y * w + x) * 4);
      }
    }
    this.equirect = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    this.equirect.mapping = THREE.EquirectangularReflectionMapping;
    this.equirect.minFilter = this.equirect.magFilter = THREE.LinearFilter;
    this.equirect.needsUpdate = true;

    const show = new THREE.ShaderMaterial(WhiteCompositeShader);
    show.uniforms = THREE.UniformsUtils.clone(WhiteCompositeShader.uniforms);
    show.uniforms.lut.value = this.lut;
    this.traceQuad = new FullScreenQuad(show);
    this.tracer = pt;
    return pt;
  }

  async startTracing() {
    const pt = await this.ensureTracer();
    if (this.disposed || this.mode !== "pending") return; // Closed, or something moved, while it loaded.
    const { scene } = this;
    // Hand the tracer its own scene state, then put the real-time one back.
    const env = scene.environment;
    for (const { light } of this.lights) light.visible = false;
    this.lights.forEach(({ light }, i) => {
      this.discs[i].position.copy(light.position);
      this.discs[i].lookAt(this.center);
      this.discs[i].visible = true;
    });
    this.dome.visible = false;
    Object.assign(this.skin.material, this.skin.traced);
    scene.environment = scene.background = this.equirect;
    pt.setScene(scene, this.camera);
    scene.environment = env;
    scene.background = null;
    Object.assign(this.skin.material, this.skin.raster);
    this.dome.visible = true;
    for (const disc of this.discs) disc.visible = false;
    for (const { light } of this.lights) light.visible = true;
    this.mode = "trace";
  }

  stopTracing() {
    if (this.mode !== "raster") this.mode = "raster";
    this.restedSince = performance.now();
    this.dirty = true;
  }

  get samples() {
    return this.tracing ? this.tracer.samples : 0;
  }

  /* Whether the picture on screen is the path-traced one. */
  get showingTrace() {
    return this.tracing && this.tracer.samples >= (this.options.showAfterSamples ?? 16);
  }

  loop(now) {
    if (this.playing) {
      if (this.last !== undefined) {
        this.time += (now - this.last) / 1000;
        if (this.time >= this.duration) {
          this.time = this.duration;
          this.playing = false;
        }
        this.setFrame(Math.floor(this.time * this.meta.fps));
        this.emit();
      }
      this.last = now;
    }
    if (this.controls) this.controls.update();
    if (this.dirty || this.playing || this.interacting) {
      if (this.mode !== "raster") this.stopTracing();
      this.restedSince = now;
    }
    if (this.dirty) {
      this.dirty = false;
      this.composer.render();
    }
    const traceAfter = this.options.traceAfter ?? 600; // ms of rest; null turns path tracing off
    if (traceAfter !== null && this.mode === "raster" && now - this.restedSince > traceAfter) {
      this.mode = "pending";
      this.startTracing().catch((error) => {
        console.error(error);
        this.options.traceAfter = null;
        this.mode = "raster";
      });
    }
    if (this.tracing && this.tracer.samples < (this.options.maxSamples ?? 1024)) {
      this.tracer.renderSample();
      // The real-time frame stays up until the traced one is complete and past its first, noisiest
      // samples, so the change reads as the picture sharpening rather than flickering.
      if (this.tracer.samples >= (this.options.showAfterSamples ?? 16)) {
        this.traceQuad.material.uniforms.tDiffuse.value = this.tracer.target.texture;
        this.renderer.setRenderTarget(null);
        this.traceQuad.render(this.renderer);
      }
    }
  }

  /* Frees the GPU: a page may hold only a few WebGL contexts, and the viewer makes one per task. */
  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.tracer?.dispose();
    this.scene?.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material ?? [])) {
        m.map?.dispose();
        m.dispose();
      }
    });
    this.scene?.environment?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.listeners.clear();
    this.viewListeners.clear();
  }
}
