import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BAND, FIELDS, STRAP } from "./model/bra.ts";
import { subdivider } from "./model/subdivide.ts";

export function createViewer(canvas: HTMLCanvasElement, triangles: Uint32Array, cover: Float32Array) {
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
  // The normal attribute must exist before the first frame, or three.js compiles flat shading.
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xc99a80, roughness: 0.85 });
  const clothed = { value: true };
  const braColour = { value: new THREE.Color() };
  // The same sum as `insideBra`, per pixel.
  const inside = `float insideBra(vec4 d) {
    return max(d.x, max(min(d.y + ${BAND.below}, ${BAND.above} - d.y), min(${STRAP} - abs(d.z), d.w)));
  }\n`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clothed = clothed;
    shader.uniforms.wearing = wearing;
    shader.uniforms.cloth = { value: token("garment") };
    shader.uniforms.braColour = braColour;
    shader.vertexShader = "uniform bool clothed;\nuniform bool wearing;\nattribute float cover;\nattribute vec4 bra;\nvarying float vCover;\nvarying vec4 vBra;\n" + inside +
      shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        vCover = cover;
        vBra = bra;
        // The fabric stands a little off the skin, so it has an edge of its own.
        if (clothed && wearing) transformed += objectNormal * 0.0035 * smoothstep(-0.001, 0.003, insideBra(bra));`);
    shader.fragmentShader = "uniform bool clothed;\nuniform bool wearing;\nuniform vec3 cloth;\nuniform vec3 braColour;\nvarying float vCover;\nvarying vec4 vBra;\n" + inside +
      shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        if (clothed && vCover > 0.0) diffuseColor.rgb = cloth;
        if (clothed && wearing) {
          float d = insideBra(vBra);
          // A darker trim runs along the edges.
          if (d > 0.0) diffuseColor.rgb = braColour * (d < 0.0028 ? 0.68 : 1.0);
        }`);
  };
  const body = new THREE.Mesh(geometry, material);
  scene.add(body);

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
    setBra(worn: { cover: Float32Array; below: Float32Array; colour: string } | null) {
      fine.apply(worn?.below ?? cover, 1, clothes.array as Float32Array);
      wearing.value = worn !== null;
      if (worn) {
        fine.apply(worn.cover, FIELDS, bra.array as Float32Array);
        braColour.value.set(worn.colour);
        bra.needsUpdate = true;
      }
      clothes.needsUpdate = true;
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
