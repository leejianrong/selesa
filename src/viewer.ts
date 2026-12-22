import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function createViewer(canvas: HTMLCanvasElement, triangles: Uint32Array, vertexCount: number) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9e6e2);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b625c, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(1.5, 2, 2);
  scene.add(sun);

  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
  geometry.setAttribute("position", position);
  geometry.setIndex(new THREE.BufferAttribute(triangles, 1));
  // The normal attribute must exist before the first frame, or three.js compiles flat shading.
  geometry.computeVertexNormals();
  const body = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xc99a80, roughness: 0.85 }));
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
    show(positions: Float32Array) {
      position.array.set(positions);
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
