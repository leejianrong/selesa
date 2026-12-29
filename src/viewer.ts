import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { FIELDS } from "./model/bra.ts";
import type { Drape } from "./model/drape.ts";
import { dress as dressed, empty, LACE } from "./garment.ts";
import { aim, domeProfile, type Nipple, type Vec } from "./model/nipple.ts";
import { DEFAULT_STYLE, STYLES, type StyleName } from "./model/styles.ts";
import { subdivider } from "./model/subdivide.ts";

/** Soft studio: a warm key, warm bounce from below and a cool rim. The default (R1, approved by the owner). */
export const STUDIO: Look = { sky: 0xfff4ea, ground: 0xb08a70, fill: 1.0, key: 2.2, keyColour: 0xffe6cf, keyAt: [1.4, 2.2, 1.8], rim: 0.9, rimColour: 0xdfe9ff, roughness: 0.6, background: null };

export type Look = { sky: number; ground: number; fill: number; key: number; keyColour: number; keyAt: number[]; rim: number; rimColour: number; roughness: number; background: number | null };

export function createViewer(canvas: HTMLCanvasElement, triangles: Uint32Array, cover: Float32Array, base: Float32Array, nipple: number) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const token = (name: string) => new THREE.Color(getComputedStyle(canvas).getPropertyValue(`--color-${name}`).trim());
  scene.background = token("stage");
  const hemisphere = new THREE.HemisphereLight();
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight();
  scene.add(sun);
  const rim = new THREE.DirectionalLight();
  rim.position.set(-1.5, 1.4, -1.8);
  scene.add(rim);

  const fine = subdivider(triangles, cover.length);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(fine.count * 3), 3);
  geometry.setAttribute("position", position);
  geometry.setIndex(new THREE.BufferAttribute(fine.triangles, 1));
  const clothes = new THREE.BufferAttribute(fine.apply(cover, 1), 1);
  geometry.setAttribute("cover", clothes);
  // The bra's distances to its edges (see bra.ts); `wearing` says whether to look.
  const bra = new THREE.BufferAttribute(new Float32Array(fine.count * FIELDS), FIELDS);
  geometry.setAttribute("bra", bra);
  const wearing = { value: false };
  // Where each point is on the unshaped body: artwork laid out on this stays put,
  // and stretches with the breast as fabric would.
  geometry.setAttribute("place", new THREE.BufferAttribute(fine.apply(base.subarray(0, cover.length * 3), 3), 3));
  // The nipple on the unshaped body, to put a single copy of artwork on each cup.
  const middle = { value: new THREE.Vector3().fromArray(base, nipple * 3) };
  const art = {
    artwork: { value: null as THREE.Texture | null },
    printed: { value: false },
    repeated: { value: true },
    /** Width and height of one copy, metres. */
    copy: { value: new THREE.Vector2(0.08, 0.08) },
  };
  let width = 0.08, aspect = 1, wanted = 0;
  const layOut = () => art.copy.value.set(width, width * aspect);
  // The normal attribute must exist before the first frame, or three.js compiles flat shading.
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xd29f7c, roughness: 0.6 });
  function applyLook(from: Look) {
    hemisphere.color.set(from.sky);
    hemisphere.groundColor.set(from.ground);
    hemisphere.intensity = from.fill;
    sun.intensity = from.key;
    sun.color.set(from.keyColour);
    sun.position.set(...(from.keyAt as [number, number, number]));
    rim.intensity = from.rim;
    rim.color.set(from.rimColour);
    material.roughness = from.roughness;
    scene.background = from.background === null ? token("stage") : new THREE.Color(from.background);
  }
  applyLook(STUDIO);
  const clothed = { value: true };
  const braColour = { value: new THREE.Color() };
  const garment = { value: token("garment") };
  const trimColour = { value: new THREE.Color() };
  // The style's band (below, above) and the half width of its straps.
  const soft = STYLES[DEFAULT_STYLE];
  const band = { value: new THREE.Vector2(soft.band.below, soft.band.above) };
  const strap = { value: soft.strap.half };
  // The same sum as `insideBra`, per pixel.
  const inside = `uniform vec2 band;
  uniform float strap;
  float insideBra(vec4 d) {
    return max(d.x, max(min(d.y + band.x, band.y - d.y), min(strap - abs(d.z), d.w)));
  }\n`;
  // The artwork over a fabric colour, at the pixel's place on the body.
  const print = `uniform vec3 middle;
  uniform sampler2D artwork;
  uniform bool printed;
  uniform bool repeated;
  uniform vec2 copy;
  vec3 printOn(vec3 fabric) {
    if (printed) {
      // Repeated, the print wraps round the body; once, it sits on each cup.
      float axis = middle.z - 0.12;
      vec2 uv = repeated
        ? vec2(atan(vPlace.x, vPlace.z - axis) * 0.13, vPlace.y) / copy
        : vec2(vPlace.x - sign(vPlace.x) * abs(middle.x), vPlace.y - middle.y) / copy + 0.5;
      vec4 ink = texture2D(artwork, uv);
      bool on = repeated || (vPlace.z > axis && uv == clamp(uv, 0.0, 1.0));
      if (on) fabric = mix(fabric, ink.rgb, ink.a);
    }
    return fabric;
  }\n`;
  // Where the areolae are and how wide; a radius of zero draws none.
  const areolae = { value: [new THREE.Vector4(), new THREE.Vector4()] };
  const areolaTint = { value: new THREE.Vector3(1, 1, 1) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.areolae = areolae;
    shader.uniforms.areolaTint = areolaTint;
    shader.uniforms.clothed = clothed;
    shader.uniforms.wearing = wearing;
    shader.uniforms.cloth = garment;
    shader.uniforms.braColour = braColour;
    shader.uniforms.trimColour = trimColour;
    shader.uniforms.middle = middle;
    shader.uniforms.band = band;
    shader.uniforms.strap = strap;
    Object.assign(shader.uniforms, art);
    shader.vertexShader = "uniform bool clothed;\nuniform bool wearing;\nattribute float cover;\nattribute vec4 bra;\nattribute vec3 place;\nvarying float vCover;\nvarying vec4 vBra;\nvarying vec3 vPlace;\nvarying vec3 vSkin;\n" + inside +
      shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vCover = cover;
        vBra = bra;
        vPlace = place;
        vSkin = position;
        // The fabric stands a little off the skin, so it has an edge of its own.
        if (clothed && wearing) transformed += objectNormal * 0.0035 * smoothstep(-0.001, 0.003, insideBra(bra));`);
    shader.fragmentShader = "uniform bool clothed;\nuniform bool wearing;\nuniform vec3 cloth;\nuniform vec3 braColour;\nuniform vec3 trimColour;\nvarying float vCover;\nvarying vec4 vBra;\nvarying vec3 vPlace;\nvarying vec3 vSkin;\nuniform vec4 areolae[2];\nuniform vec3 areolaTint;\n" + print + inside +
      shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        // The areola: a soft-edged round tint, never on a clothed body.
        if (!clothed) for (int i = 0; i < 2; i++) {
          float r = areolae[i].w;
          if (r > 0.0) diffuseColor.rgb *= mix(vec3(1.0), areolaTint, 1.0 - smoothstep(r - 0.004, r + 0.002, distance(vSkin, areolae[i].xyz)));
        }
        if (clothed && vCover > 0.0) diffuseColor.rgb = cloth;
        if (clothed && wearing) {
          float d = insideBra(vBra);
          vec3 fabric = printOn(braColour);
          // Trim runs along the edges; a string is narrow enough to be all trim.
          if (d > 0.0) diffuseColor.rgb = d < 0.0028 ? trimColour : fabric;
        }`);
  };
  const body = new THREE.Mesh(geometry, material);
  scene.add(body);
  // Each nipple is a low round dome, its foot a little under the skin.
  const tip = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const domes = [new THREE.Mesh(new THREE.BufferGeometry(), tip), new THREE.Mesh(new THREE.BufferGeometry(), tip)];
  const tips = new THREE.Group();
  tips.add(...domes);
  tips.visible = false;
  scene.add(tips);
  let shaped = ""; // the size the domes are now
  let nipples: Nipple[] | null = null;
  /** Sets the detail on the skin as it now is; it shows only on the unclothed body. */
  function placeNipples() {
    tips.visible = nipples !== null && !clothed.value;
    areolae.value.forEach((areola) => (areola.w = 0));
    if (!tips.visible) return;
    const normals = geometry.getAttribute("normal");
    const { radius, height } = nipples![0];
    if (shaped !== `${radius} ${height}`) {
      shaped = `${radius} ${height}`;
      domes[0].geometry.dispose();
      domes[0].geometry = domes[1].geometry = new THREE.LatheGeometry(domeProfile(radius, height).map(([r, h]) => new THREE.Vector2(r, h)), 32);
    }
    areolaTint.value.fromArray(nipples![0].tint);
    skinTone();
    nipples!.forEach(({ vertex, tilt, areola }, i) => {
      // The first vertices of the fine mesh are the coarse ones, smoothed.
      domes[i].position.fromBufferAttribute(position, vertex);
      const normal: Vec = [normals.getX(vertex), normals.getY(vertex), normals.getZ(vertex)];
      domes[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...aim(normal, tilt)));
      areolae.value[i].set(domes[i].position.x, domes[i].position.y, domes[i].position.z, areola);
    });
  }
  // The nipple is the areola's colour, a shade deeper.
  function skinTone() {
    const { x, y, z } = areolaTint.value;
    tip.color.copy(material.color).multiply(new THREE.Color().setRGB(x * 0.95, y * 0.92, z * 0.92));
  }
  skinTone();
  const cord = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const bows = new THREE.Group();
  scene.add(bows);
  // A bikini is fabric of its own, with the same colour and artwork as a bra.
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, art, { middle, braColour });
    shader.vertexShader = "attribute float lace;\nattribute vec3 place;\nvarying float vLace;\nvarying vec3 vPlace;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vPlace = place;\n vLace = lace;");
    // Lace is as solid as the rest: a paler net with rings, never a window.
    shader.fragmentShader = "uniform vec3 braColour;\nvarying float vLace;\nvarying vec3 vPlace;\n" + print +
      shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = printOn(braColour);
        ${LACE}`);
  };
  const dress = (drape: Drape | null, into: THREE.Group) => dressed(drape, into, cloth, cord);
  const shape = (positions: Float32Array) => {
    fine.apply(positions, 3, position.array as Float32Array);
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
  // A loop's frames, each built the first time round and then only swapped in.
  let frames: ({ position: Float32Array; normal: Float32Array; fabric: THREE.Group } | undefined)[] = [];
  function forget() {
    for (const frame of frames) if (frame) {
      empty(frame.fabric);
      scene.remove(frame.fabric);
    }
    frames = [];
    bows.visible = true;
  }

  type Make = () => { positions: Float32Array; drape: Drape | null };
  const normalOf = () => geometry.getAttribute("normal") as THREE.BufferAttribute;
  function build(index: number, make: Make) {
    if (frames[index]) return;
    const before = [(position.array as Float32Array).slice(), (normalOf().array as Float32Array).slice()];
    const { positions, drape } = make();
    shape(positions);
    const fabric = new THREE.Group();
    dress(drape, fabric);
    fabric.visible = false;
    scene.add(fabric);
    frames[index] = { position: (position.array as Float32Array).slice(), normal: (normalOf().array as Float32Array).slice(), fabric };
    (position.array as Float32Array).set(before[0]);
    (normalOf().array as Float32Array).set(before[1]);
  }

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
  camera.position.set(0, 0.1, 3.6);
  const orbit = new OrbitControls(camera, canvas);
  const render = () => renderer.render(scene, camera);
  orbit.addEventListener("change", render);
  const resize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    render();
  };
  addEventListener("resize", resize);
  resize();

  return {
    setClothed(on: boolean) {
      clothed.value = on;
      placeNipples();
      render();
    },
    /** Lighting; the app uses STUDIO. Review renders try others. */
    setLook(look: Look = STUDIO) {
      applyLook(look);
      render();
    },
    setTone(color: string) {
      material.color.set(color);
      skinTone();
      render();
    },
    /** Adds nipple detail, or takes it away with `null`. Clothing hides it. */
    setNipples(detail: Nipple[] | null) {
      nipples = detail;
      placeNipples();
      render();
    },
    /** Puts a bra on (with what is worn below it), or takes it off with `null`. */
    setBra(worn: { cover: Float32Array; below: Float32Array; colour: string; trim?: string; style?: StyleName; drape?: Drape | null } | null) {
      // What is painted under a bikini's or lingerie's own fabric takes its colour.
      garment.value.copy(worn?.drape ? new THREE.Color(worn.colour) : token("garment"));
      forget();
      dress(worn?.drape ?? null, bows);
      fine.apply(worn?.below ?? cover, 1, clothes.array as Float32Array);
      wearing.value = worn !== null;
      if (worn) {
        fine.apply(worn.cover, FIELDS, bra.array as Float32Array);
        braColour.value.set(worn.colour);
        // Unless a second colour is chosen, the trim is a darker shade of the first.
        if (worn.trim) trimColour.value.set(worn.trim);
        else trimColour.value.copy(braColour.value).multiplyScalar(0.68);
        cord.color.copy(trimColour.value);
        const cut = STYLES[worn.style ?? DEFAULT_STYLE];
        band.value.set(cut.band.below, cut.band.above);
        strap.value = cut.strap.half;
        bra.needsUpdate = true;
      }
      clothes.needsUpdate = true;
      render();
    },
    /** Prints an image on the bra, or takes it off with `null`. */
    async setArtwork(url: string | null) {
      const ask = ++wanted;
      const texture = url === null ? null : await new THREE.TextureLoader().loadAsync(url);
      if (ask !== wanted) return texture?.dispose(); // a newer choice got there first
      art.artwork.value?.dispose();
      if (texture) {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.anisotropy = 4;
        aspect = texture.image.height / texture.image.width;
        layOut();
      }
      art.artwork.value = texture;
      art.printed.value = texture !== null;
      render();
    },
    /** The width of one copy of the artwork in cm, and whether it repeats. */
    setLayout(cm: number, repeat: boolean) {
      width = cm / 100;
      art.repeated.value = repeat;
      layOut();
      render();
    },
    /** Builds a frame of a loop ahead of time, leaving what is on screen. */
    prepare: build,
    /** A prepared frame as plain meshes (base64 float32 and uint32), for offline rendering; `cover` is the painted garment mask. */
    snapshot(index: number) {
      const frame = frames[index]!;
      const b64 = (a: ArrayBufferView) => {
        const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
        let text = "";
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(text);
      };
      const part = (name: string, pos: ArrayBufferView, normal: ArrayBufferView, index: ArrayLike<number>) => ({ name, position: b64(pos), normal: b64(normal), index: b64(Uint32Array.from(index)) });
      const parts = [part("body", frame.position, frame.normal, fine.triangles)];
      for (const mesh of frame.fabric.children as THREE.Mesh[]) {
        const g = mesh.geometry;
        parts.push(part(mesh.material === cloth ? "cloth" : "cord", g.getAttribute("position").array as Float32Array, g.getAttribute("normal").array as Float32Array, g.index!.array));
      }
      return { parts, cover: b64(clothes.array as Float32Array) };
    },
    /** One frame of a loop; `make` is only asked for a frame not built yet. */
    play(index: number, make: Make) {
      build(index, make);
      const frame = frames[index]!;
      (position.array as Float32Array).set(frame.position);
      (normalOf().array as Float32Array).set(frame.normal);
      position.needsUpdate = normalOf().needsUpdate = true;
      for (const other of frames) if (other) other.fabric.visible = other === frame;
      bows.visible = false;
      placeNipples();
      render();
    },
    show(positions: Float32Array) {
      forget();
      shape(positions);
      placeNipples();
      render();
    },
    /** Look at a point from an angle around the body (radians, 0 = front). */
    view(angle: number, height: number, distance: number) {
      orbit.target.set(0, height, 0);
      camera.position.set(Math.sin(angle) * distance, height, Math.cos(angle) * distance);
      orbit.update();
      render();
    },
  };
}
