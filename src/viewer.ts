import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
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
  geometry.setAttribute("cover", new THREE.BufferAttribute(fine.apply(cover, 1), 1));
  // The normal attribute must exist before the first frame, or three.js compiles flat shading.
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xc99a80, roughness: 0.85 });
  const clothed = { value: true };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clothed = clothed;
    shader.uniforms.cloth = { value: token("garment") };
    shader.vertexShader = "attribute float cover;\nvarying float vCover;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCover = cover;");
    shader.fragmentShader = "uniform bool clothed;\nuniform vec3 cloth;\nvarying float vCover;\n" +
      shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\nif (clothed && vCover > 0.0) diffuseColor.rgb = cloth;");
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
