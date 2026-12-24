import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { FIELDS, type Point } from "./model/bra.ts";
import type { hipTies } from "./model/clothing.ts";
import { DEFAULT_STYLE, STYLES, type StyleName } from "./model/styles.ts";
import { subdivider } from "./model/subdivide.ts";

export function createViewer(canvas: HTMLCanvasElement, triangles: Uint32Array, cover: Float32Array, base: Float32Array, nipple: number) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const token = (name: string) => new THREE.Color(getComputedStyle(canvas).getPropertyValue(`--color-${name}`).trim());
  scene.background = token("stage");
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b625c, 1.25));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(1.8, 1.8, 1.3);
  scene.add(sun);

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
  const material = new THREE.MeshStandardMaterial({ color: 0xc99a80, roughness: 0.85 });
  const clothed = { value: true };
  const braColour = { value: new THREE.Color() };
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
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clothed = clothed;
    shader.uniforms.wearing = wearing;
    shader.uniforms.cloth = { value: token("garment") };
    shader.uniforms.braColour = braColour;
    shader.uniforms.trimColour = trimColour;
    shader.uniforms.middle = middle;
    shader.uniforms.band = band;
    shader.uniforms.strap = strap;
    Object.assign(shader.uniforms, art);
    shader.vertexShader = "uniform bool clothed;\nuniform bool wearing;\nattribute float cover;\nattribute vec4 bra;\nattribute vec3 place;\nvarying float vCover;\nvarying vec4 vBra;\nvarying vec3 vPlace;\n" + inside +
      shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vCover = cover;
        vBra = bra;
        vPlace = place;
        // The fabric stands a little off the skin, so it has an edge of its own.
        if (clothed && wearing) transformed += objectNormal * 0.0035 * smoothstep(-0.001, 0.003, insideBra(bra));`);
    shader.fragmentShader = "uniform bool clothed;\nuniform bool wearing;\nuniform vec3 cloth;\nuniform vec3 braColour;\nuniform vec3 trimColour;\nvarying float vCover;\nvarying vec4 vBra;\nvarying vec3 vPlace;\nuniform vec3 middle;\nuniform sampler2D artwork;\nuniform bool printed;\nuniform bool repeated;\nuniform vec2 copy;\n" + inside +
      shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        if (clothed && vCover > 0.0) diffuseColor.rgb = cloth;
        if (clothed && wearing) {
          float d = insideBra(vBra);
          vec3 fabric = braColour;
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
          // Trim runs along the edges; a string is narrow enough to be all trim.
          if (d > 0.0) diffuseColor.rgb = d < 0.0028 ? trimColour : fabric;
        }`);
  };
  const body = new THREE.Mesh(geometry, material);
  scene.add(body);
  const cord = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const bows = new THREE.Group();
  scene.add(bows);
  /** A bow with two hanging ends where each hip string ties. */
  function tieBows(ties: ReturnType<typeof hipTies>, strings: Point[][]) {
    for (const mesh of bows.children as THREE.Mesh[]) mesh.geometry.dispose();
    bows.clear();
    // Straight from one point to the next, as a string under tension runs.
    for (const line of strings) {
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < line.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...line[i - 1]), new THREE.Vector3(...line[i])));
      bows.add(new THREE.Mesh(new THREE.TubeGeometry(path, 200, 0.0024, 6), cord));
    }
    for (const { at, out } of ties) {
      const out3 = new THREE.Vector3(...out);
      const along = new THREE.Vector3(out[2], 0, -out[0]); // level, along the skin
      const up = new THREE.Vector3(0, 1, 0);
      const knot = new THREE.Vector3(...at).addScaledVector(out3, 0.006);
      const point = (a: number, h: number, o = 0) => knot.clone().addScaledVector(along, a).addScaledVector(up, h).addScaledVector(out3, o);
      const cords = [
        ...[-1, 1].map((s) => new THREE.CatmullRomCurve3(
          [point(0, 0), point(s * 0.013, 0.012, 0.002), point(s * 0.028, 0.006, 0.003), point(s * 0.022, -0.008, 0.002), point(0, 0)])),
        ...[-1, 1].map((s) => new THREE.CatmullRomCurve3(
          [point(0, 0), point(s * 0.008, -0.025, 0.006), point(s * 0.011, -0.055, 0.009), point(s * 0.017, -0.09 - s * 0.008, 0.01)])),
      ];
      for (const curve of cords) bows.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0026, 6), cord));
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), cord);
      bead.position.copy(knot);
      bows.add(bead);
    }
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
      render();
    },
    setTone(color: string) {
      material.color.set(color);
      render();
    },
    /** Puts a bra on (with what is worn below it), or takes it off with `null`. */
    setBra(worn: { cover: Float32Array; below: Float32Array; colour: string; trim?: string; style?: StyleName; ties?: ReturnType<typeof hipTies>; strings?: Point[][] } | null) {
      tieBows(worn?.ties ?? [], worn?.strings ?? []);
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
    show(positions: Float32Array) {
      fine.apply(positions, 3, position.array as Float32Array);
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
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
