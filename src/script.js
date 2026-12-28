import "./style.css";
import * as dat from "dat.gui";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import firefliesVertexShader from "./shaders/fireflies/vertex.glsl?raw";
import firefliesFragmentShader from "./shaders/fireflies/fragment.glsl?raw";
import portalVertexShader from "./shaders/portal/vertex.glsl?raw";
import portalFragmentShader from "./shaders/portal/fragment.glsl?raw";
import waterVertexShader from "./shaders/water/vertex.glsl?raw";
import waterFragmentShader from "./shaders/water/fragment.glsl?raw";
import leavesVertexShader from "./shaders/leaves/vertex.glsl?raw";
import leavesFragmentShader from "./shaders/leaves/fragment.glsl?raw";
import grassVertexShader from "./shaders/grass/vertex.glsl?raw";
import grassFragmentShader from "./shaders/grass/fragment.glsl?raw";
import Stats from "stats.js";

// console.log(portalVertexShader)
// console.log(portalFragmentShader)

/**
 * Base
 */
// Debug
const gui = new dat.GUI({
  width: 400,
});
gui.closed = true;

const debugObject = {};

// Canvas
const canvas = document.querySelector("canvas.webgl");

// Scene
const scene = new THREE.Scene();

/**
 * Loaders
 */
// Texture loader
const textureLoader = new THREE.TextureLoader();

// Draco loader
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("draco/");

// GLTF loader
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

/**
 * Textures
 */
let gardenMeshes = null;
let grassPlaced = false;
const bakedTexture = textureLoader.load(
  "baked_japanese_garden.jpg",
  placeGrassWhenReady,
);
// const bakedTexture = textureLoader.load('baked_portal_scene.jpg')
bakedTexture.flipY = false;
bakedTexture.encoding = THREE.sRGBEncoding;

/**
 * Materials
 */
// Baked Material
const bakedMaterial = new THREE.MeshBasicMaterial({
  map: bakedTexture,
});

// Procedural grass
const grassCount = 7000;
const grassGeometry = new THREE.BufferGeometry();
const grassVertices = new Float32Array([
  -0.018, 0.0, 0.0, 0.018, 0.0, 0.0, 0.0, 0.38, 0.0,

  0.0, 0.0, -0.018, 0.0, 0.38, 0.0, 0.0, 0.0, 0.018,
]);
grassGeometry.setAttribute(
  "position",
  new THREE.BufferAttribute(grassVertices, 3),
);
grassGeometry.computeVertexNormals();

const grassMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uGrassAmplitude: { value: 0.055 },
  },
  vertexShader: grassVertexShader,
  fragmentShader: grassFragmentShader,
  side: THREE.DoubleSide,
});

const grassMesh = new THREE.InstancedMesh(
  grassGeometry,
  grassMaterial,
  grassCount,
);
const grassMatrix = new THREE.Matrix4();
const grassQuaternion = new THREE.Quaternion();
const grassPosition = new THREE.Vector3();
const grassScale = new THREE.Vector3();
const grassColors = new Float32Array(grassCount * 3);

const placeGrassOnLand = (bakedMesh, waterMesh) => {
  const image = bakedTexture.image;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const texturePixels = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  ).data;
  const raycaster = new THREE.Raycaster();
  const rayOrigin = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const grassRotationAxis = new THREE.Vector3(0, 1, 0);
  bakedMesh.geometry.computeBoundingBox();
  const groundBounds = bakedMesh.geometry.boundingBox
    .clone()
    .applyMatrix4(bakedMesh.matrixWorld);
  let placedGrassCount = 0;
  let attempts = 0;

  while (placedGrassCount < grassCount && attempts < grassCount * 8) {
    attempts++;
    grassPosition.set(
      THREE.MathUtils.randFloat(groundBounds.min.x, groundBounds.max.x),
      -0.03,
      THREE.MathUtils.randFloat(groundBounds.min.z, groundBounds.max.z),
    );

    rayOrigin.set(grassPosition.x, 100, grassPosition.z);
    raycaster.set(rayOrigin, down);
    if (raycaster.intersectObject(waterMesh, false).length > 0) {
      continue;
    }

    const groundHits = raycaster.intersectObject(bakedMesh, false);
    const groundHit = groundHits.find((hit) => {
      if (Math.abs(hit.point.y - grassPosition.y) > 0.25 || !hit.uv) {
        return false;
      }

      const pixelX = THREE.MathUtils.clamp(
        Math.floor(hit.uv.x * canvas.width),
        0,
        canvas.width - 1,
      );
      const pixelY = THREE.MathUtils.clamp(
        Math.floor(hit.uv.y * canvas.height),
        0,
        canvas.height - 1,
      );
      const pixelIndex = (pixelY * canvas.width + pixelX) * 4;
      const red = texturePixels[pixelIndex];
      const green = texturePixels[pixelIndex + 1];
      const blue = texturePixels[pixelIndex + 2];

      return green > 24 && green > red * 1.12 && green > blue * 1.12;
    });

    if (!groundHit) {
      continue;
    }

    grassPosition.y = groundHit.point.y + 0.005;
    grassQuaternion.setFromAxisAngle(
      grassRotationAxis,
      Math.random() * Math.PI,
    );

    const scale = THREE.MathUtils.randFloat(0.55, 1.25);
    grassScale.set(scale, scale * THREE.MathUtils.randFloat(0.75, 1.25), scale);
    grassMatrix.compose(grassPosition, grassQuaternion, grassScale);
    grassMesh.setMatrixAt(placedGrassCount, grassMatrix);

    const green = new THREE.Color().setHSL(
      THREE.MathUtils.randFloat(0.22, 0.31),
      THREE.MathUtils.randFloat(0.48, 0.72),
      THREE.MathUtils.randFloat(0.22, 0.38),
    );
    grassColors[placedGrassCount * 3] = green.r;
    grassColors[placedGrassCount * 3 + 1] = green.g;
    grassColors[placedGrassCount * 3 + 2] = green.b;
    placedGrassCount++;
  }

  grassMesh.count = placedGrassCount;
  grassGeometry.setAttribute(
    "aGrassColor",
    new THREE.InstancedBufferAttribute(grassColors, 3),
  );
  grassMesh.instanceMatrix.needsUpdate = true;
  scene.add(grassMesh);
};

function placeGrassWhenReady() {
  if (grassPlaced || !gardenMeshes || !bakedTexture.image?.naturalWidth) {
    return;
  }

  grassPlaced = true;
  placeGrassOnLand(gardenMeshes.bakedMesh, gardenMeshes.waterMesh);
}

const grassFolder = gui.addFolder("Grass");
grassFolder
  .add(grassMaterial.uniforms.uGrassAmplitude, "value")
  .min(0)
  .max(0.2)
  .step(0.001)
  .name("Grass Wind");
grassFolder.open();

// const customUniforms = {
//     uTime: { value: 0 }
// }
const leaves1Material = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },

    uLeavesAmplitude: { value: 0.1 },
    uLeavesFrequency: { value: new THREE.Vector2(2.0, 1.5) },

    uLeavesSpeed: { value: 0.5 },
    uLeavesTexture: {
      value: bakedTexture,
    },
  },
  vertexShader: leavesVertexShader,
  fragmentShader: leavesFragmentShader,
});

const leaves2Material = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },

    uLeavesAmplitude: { value: 0.1 },
    uLeavesFrequency: { value: new THREE.Vector2(2.0, 1.5) },

    uLeavesSpeed: { value: 0.65 },
    uLeavesTexture: {
      value: bakedTexture,
    },
  },
  vertexShader: leavesVertexShader,
  fragmentShader: leavesFragmentShader,
});

const leavesFolder = gui.addFolder("Tree Leaves");
leavesFolder
  .add(leaves1Material.uniforms.uLeavesAmplitude, "value")
  .min(0)
  .max(1)
  .step(0.001)
  .name("Leaves Amplitude 1");
leavesFolder
  .add(leaves1Material.uniforms.uLeavesFrequency.value, "x")
  .min(0)
  .max(4)
  .step(0.01)
  .name("Leaves FrequencyX 1");
leavesFolder
  .add(leaves1Material.uniforms.uLeavesFrequency.value, "y")
  .min(0)
  .max(4)
  .step(0.01)
  .name("Leaves FrequencyY 1");
leavesFolder
  .add(leaves1Material.uniforms.uLeavesSpeed, "value")
  .min(0)
  .max(4)
  .step(0.01)
  .name("Leaves Speed 1");
leavesFolder
  .add(leaves2Material.uniforms.uLeavesAmplitude, "value")
  .min(0)
  .max(1)
  .step(0.001)
  .name("Leaves Amplitude 2");
leavesFolder
  .add(leaves2Material.uniforms.uLeavesFrequency.value, "x")
  .min(0)
  .max(4)
  .step(0.01)
  .name("Leaves Freq X 2");
leavesFolder
  .add(leaves2Material.uniforms.uLeavesFrequency.value, "y")
  .min(0)
  .max(4)
  .step(0.01)
  .name("Leaves Freq Y 2");
leavesFolder
  .add(leaves2Material.uniforms.uLeavesSpeed, "value")
  .min(0)
  .max(4)
  .step(0.01)
  .name("Leaves Speed 2");
leavesFolder.open();

// Pole light material
const poleLightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffcc });
// const portalLightMaterial = new THREE.MeshBasicMaterial({ color: 0xe6ccff })

// Portal light material
const portalLightMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uColorStart: { value: new THREE.Color(0x00f0ff) },
    uColorEnd: { value: new THREE.Color(0xb400ff) },
  },
  vertexShader: portalVertexShader,
  fragmentShader: portalFragmentShader,
});

debugObject.portalColorStart = "#00f0ff";
debugObject.portalColorEnd = "#b400ff";

const portalColorsFolder = gui.addFolder("Portal Colors");
portalColorsFolder.addColor(debugObject, "portalColorStart").onChange(() => {
  portalLightMaterial.uniforms.uColorStart.value.set(
    debugObject.portalColorStart,
  );
});

portalColorsFolder.addColor(debugObject, "portalColorEnd").onChange(() => {
  portalLightMaterial.uniforms.uColorEnd.value.set(debugObject.portalColorEnd);
});
portalColorsFolder.open();

// *********** Water material **********
debugObject.waterDepthColor = "#003cff";
debugObject.waterSurfaceColor = "#00e1ff";

const waterMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },

    uWavesAmplitude: { value: 0.06 },
    uWavesFrequency: { value: new THREE.Vector2(4.0, 0.5) },
    uBigWavesSpeed: { value: 0.75 },

    uSmallWavesElev: { value: 0.07 },
    uSmallWavesFreq: { value: 3.0 },
    uSmallWavesSpeed: { value: 0.6 },
    uSmallWavesIterations: { value: 2 },

    uDepthColor: { value: new THREE.Color(debugObject.waterDepthColor) },
    uSurfaceColor: { value: new THREE.Color(debugObject.waterSurfaceColor) },
    uColorOffset: { value: 0.25 },
    uColorMultiplier: { value: 2 },
  },
  vertexShader: waterVertexShader,
  fragmentShader: waterFragmentShader,
  // wireframe: true
});

const wavesFolder = gui.addFolder("Waves");
wavesFolder
  .add(waterMaterial.uniforms.uWavesAmplitude, "value")
  .min(0)
  .max(1)
  .step(0.001)
  .name("uWavesAmplitude");
wavesFolder
  .add(waterMaterial.uniforms.uWavesFrequency.value, "x")
  .min(0)
  .max(10)
  .step(0.01)
  .name("uWavesFrequencyX");
wavesFolder
  .add(waterMaterial.uniforms.uWavesFrequency.value, "y")
  .min(0)
  .max(10)
  .step(0.01)
  .name("uWavesFrequencyY");
wavesFolder
  .add(waterMaterial.uniforms.uBigWavesSpeed, "value")
  .min(0)
  .max(4)
  .step(0.01)
  .name("uBigWaveSpeed");
wavesFolder
  .add(waterMaterial.uniforms.uColorOffset, "value")
  .min(0)
  .max(1)
  .step(0.001)
  .name("uColorOffset");
wavesFolder
  .add(waterMaterial.uniforms.uColorMultiplier, "value")
  .min(0)
  .max(4)
  .step(0.001)
  .name("uColorMultiplier");
gui
  .addColor(debugObject, "waterDepthColor")
  .name("waterDepthColor")
  .onChange(() => {
    waterMaterial.uniforms.uDepthColor.value.set(debugObject.waterDepthColor);
  });

gui.addColor(debugObject, "waterSurfaceColor").onChange(() => {
  waterMaterial.uniforms.uSurfaceColor.value.set(debugObject.waterSurfaceColor);
});
wavesFolder.open();

const smallWavesFolder = gui.addFolder("Small Waves");
smallWavesFolder
  .add(waterMaterial.uniforms.uSmallWavesElev, "value")
  .min(0)
  .max(1)
  .step(0.001)
  .name("uSmallWavesElev");
smallWavesFolder
  .add(waterMaterial.uniforms.uSmallWavesFreq, "value")
  .min(0)
  .max(30)
  .step(0.001)
  .name("uSmallWavesFreq");
smallWavesFolder
  .add(waterMaterial.uniforms.uSmallWavesSpeed, "value")
  .min(0)
  .max(4)
  .step(0.001)
  .name("uSmallWavesSpeed");
smallWavesFolder
  .add(waterMaterial.uniforms.uSmallWavesIterations, "value")
  .min(0)
  .max(8)
  .step(1)
  .name("uSmallWavesIterations");
smallWavesFolder.open();

/**
 * Particles
 */

// Texture
const leafTexture = new THREE.TextureLoader().load(
  "./sakura_petal1_offset.png",
);
const fallingPetalMaterial = new THREE.SpriteMaterial({
  color: 0xf4a2c8,
  map: leafTexture,
  transparent: true,
  depthWrite: false,
});

const leafParticles1 = new THREE.Group();
leafParticles1.position.set(-2.52, 2.11, 4);
scene.add(leafParticles1);

const leafParticles2 = new THREE.Group();
leafParticles2.position.set(-3.42, 2.11, -2);
scene.add(leafParticles2);

const fallingPetals = [];
const petalEmitters = [leafParticles1, leafParticles2];
const petalsPerEmitter = 18;

for (const emitter of petalEmitters) {
  for (let i = 0; i < petalsPerEmitter; i++) {
    const petalMaterial = fallingPetalMaterial.clone();
    const petal = new THREE.Sprite(petalMaterial);
    const size = THREE.MathUtils.randFloat(0.12, 0.25);

    petal.scale.set(size, size, 1);
    petal.position.set(
      THREE.MathUtils.randFloatSpread(2.4),
      THREE.MathUtils.randFloat(-0.5, 1.2),
      THREE.MathUtils.randFloatSpread(2.4),
    );
    petalMaterial.rotation = Math.random() * Math.PI * 2;
    emitter.add(petal);

    fallingPetals.push({
      petal,
      material: petalMaterial,
      fallSpeed: THREE.MathUtils.randFloat(0.12, 0.3),
      driftX: THREE.MathUtils.randFloat(-0.12, 0.12),
      driftZ: THREE.MathUtils.randFloat(-0.1, 0.1),
      sway: THREE.MathUtils.randFloat(0.08, 0.22),
      swaySpeed: THREE.MathUtils.randFloat(0.5, 1.4),
      phase: Math.random() * Math.PI * 2,
      rotationSpeed: THREE.MathUtils.randFloat(-1.2, 1.2),
    });
  }
}

const leavesParticleFolder = gui.addFolder("Leaf Particles");
leavesParticleFolder
  .add(leafParticles1.position, "x", -4, 4, 0.01)
  .name("Leaf Particles X");
leavesParticleFolder
  .add(leafParticles1.position, "y", -4, 4, 0.01)
  .name("Leaf Particles Y");
leavesParticleFolder
  .add(leafParticles1.position, "z", -4, 4, 0.01)
  .name("Leaf Particles Z");
// leavesParticleFolder.add(leavesCount, 'value').min(0).max(100).step(1).name('Leaf Quantity')
//     .onChange(redraw)

/**
 * Fireflies
 */
// Geometry
const firefliesGeometry = new THREE.BufferGeometry();
const firefliesCount = 30;
const positionArray = new Float32Array(firefliesCount * 3);
const scaleArray = new Float32Array(firefliesCount);

for (let i = 0; i < firefliesCount; i++) {
  positionArray[i * 3 + 0] = (Math.random() - 0.5) * 10;
  positionArray[i * 3 + 1] = Math.random() * 4;
  positionArray[i * 3 + 2] = (Math.random() - 0.5) * 10;

  scaleArray[i] = Math.random();
}
console.log(scaleArray);

firefliesGeometry.setAttribute(
  "position",
  new THREE.BufferAttribute(positionArray, 3),
);
firefliesGeometry.setAttribute(
  "aScale",
  new THREE.BufferAttribute(scaleArray, 1),
);

// Material
const firefliesMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 },
    uPixelRatio: {
      value: Math.min(window.devicePixelRatio, 2),
    },
    uSize: { value: 250 },
  },
  vertexShader: firefliesVertexShader,
  fragmentShader: firefliesFragmentShader,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const fireflyFolder = gui.addFolder("Fireflies size");
fireflyFolder
  .add(firefliesMaterial.uniforms.uSize, "value")
  .min(0)
  .max(500)
  .step(1)
  .name("firefliesSize");
fireflyFolder.open();

// Points
const fireflies = new THREE.Points(firefliesGeometry, firefliesMaterial);
scene.add(fireflies);

/**
 * Model
 */
gltfLoader.load("japanese_garden5.glb", (gltf) => {
  const bakedMesh = gltf.scene.children.find(
    (child) => child.name === "japaneseGarden",
  );
  const poleLightMesh1 = gltf.scene.children.find(
    (child) => child.name === "lantermsEmission",
  );
  const portalLightMesh = gltf.scene.children.find(
    (child) => child.name === "portalEmission",
  );
  const waterMesh = gltf.scene.children.find((child) => child.name === "water");
  const leavesMesh1 = gltf.scene.children.find(
    (child) => child.name === "leaves1",
  );
  const leavesMesh2 = gltf.scene.children.find(
    (child) => child.name === "leaves2",
  );
  // const bakedMesh = gltf.scene.children.find( (child) => child.name === 'portalMerged' )
  // const poleLightMesh1 = gltf.scene.children.find( (child) => child.name === 'poleLightEmission1' )
  // const poleLightMesh2 = gltf.scene.children.find( (child) => child.name === 'poleLightEmission2' )
  // const portalLightMesh = gltf.scene.children.find( (child) => child.name === 'portalLightEmission' )

  bakedMesh.material = bakedMaterial;
  poleLightMesh1.material = poleLightMaterial;
  // poleLightMesh2.material = poleLightMaterial
  portalLightMesh.material = portalLightMaterial;

  waterMesh.material = waterMaterial;

  leavesMesh1.material = leaves1Material;
  leavesMesh2.material = leaves2Material;

  scene.add(gltf.scene);
  gltf.scene.updateMatrixWorld(true);
  gardenMeshes = { bakedMesh, waterMesh };
  placeGrassWhenReady();
});

/**
 * Sizes
 */
const sizes = {
  width: window.innerWidth,
  height: window.innerHeight,
};

window.addEventListener("resize", () => {
  // Update sizes
  sizes.width = window.innerWidth;
  sizes.height = window.innerHeight;

  // Update camera
  camera.aspect = sizes.width / sizes.height;
  camera.updateProjectionMatrix();

  // Update renderer
  renderer.setSize(sizes.width, sizes.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

/**
 * Camera
 */
// Base camera
const camera = new THREE.PerspectiveCamera(
  45,
  sizes.width / sizes.height,
  0.1,
  100,
);
camera.position.x = 10;
camera.position.y = 4;
camera.position.z = 10;
scene.add(camera);

// Controls
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxDistance = 20;
controls.minDistance = 1;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.49;
// controls.minAzimuthAngle = - Math.PI * 0.58
// controls.maxAzimuthAngle = Math.PI * 0.58

/**
 * Renderer
 */
const renderer = new THREE.WebGLRenderer({
  canvas: canvas,
  antialias: true,
});
renderer.setSize(sizes.width, sizes.height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;

/**
 * Stats
 */
const stats = new Stats();
stats.showPanel(0); // 0: fps, 1: ms, 2: mb, 3+: custom
document.body.appendChild(stats.dom);

/**
 * Animate
 */
const clock = new THREE.Clock();

const tick = () => {
  stats.begin();

  const deltaTime = Math.min(clock.getDelta(), 0.05);
  const elapsedTime = clock.elapsedTime;

  // Update materials
  firefliesMaterial.uniforms.uTime.value = elapsedTime;
  portalLightMaterial.uniforms.uTime.value = elapsedTime;
  waterMaterial.uniforms.uTime.value = elapsedTime;
  leaves1Material.uniforms.uTime.value = elapsedTime;
  leaves2Material.uniforms.uTime.value = elapsedTime;
  grassMaterial.uniforms.uTime.value = elapsedTime;

  for (const fallingPetal of fallingPetals) {
    const {
      petal,
      material,
      fallSpeed,
      driftX,
      driftZ,
      sway,
      swaySpeed,
      phase,
      rotationSpeed,
    } = fallingPetal;
    const wind = Math.sin(elapsedTime * swaySpeed + phase);

    petal.position.x += (driftX + wind * sway) * deltaTime;
    petal.position.y -= fallSpeed * deltaTime;
    petal.position.z +=
      (driftZ + Math.cos(elapsedTime * swaySpeed + phase) * sway) * deltaTime;
    material.rotation += rotationSpeed * deltaTime;

    if (petal.position.y < -1.6) {
      petal.position.set(
        THREE.MathUtils.randFloatSpread(2.4),
        THREE.MathUtils.randFloat(0.8, 1.8),
        THREE.MathUtils.randFloatSpread(2.4),
      );
    }
  }

  // Update controls
  controls.update();

  // Render
  renderer.render(scene, camera);

  // Call tick again on the next frame
  window.requestAnimationFrame(tick);

  stats.end();
};

tick();
