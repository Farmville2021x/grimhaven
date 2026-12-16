// Borderlands-style grade: hard light bands, shadow hatching, and ink.
// Silhouettes and interior creases are drawn after the picture, from depth and normals.

import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const RAMP = makeRamp();

function makeRamp() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 1;
  const g = canvas.getContext("2d");
  ["#8a6854", "#c48458", "#f2c890", "#fff8ec"].forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect(i, 0, 1, 1);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

export function makeToonMaterial({ color = 0xffffff, map = null, normalMap = null, desat = 0.32, hatch = 0.72 } = {}) {
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    normalMap,
    gradientMap: RAMP,
  });
  if (normalMap) mat.normalScale.set(0.65, 0.65);
  mat.emissive = new THREE.Color(0x000000);
  mat.emissiveIntensity = 0;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDesat = { value: desat };
    shader.uniforms.uHatch = { value: hatch };
    shader.fragmentShader = `uniform float uDesat;\nuniform float uHatch;\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
       diffuseColor.rgb = mix(vec3(luma), diffuseColor.rgb, 1.0 - uDesat);
       diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.001)), vec3(0.62));`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      float luma2 = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.04);
      float shade = dot(outgoingLight, vec3(0.299, 0.587, 0.114)) / luma2;
      float h1 = step(0.55, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.22));
      float shadow = smoothstep(0.38, 0.12, shade);
      vec3 shadowFloor = diffuseColor.rgb * 0.78;
      outgoingLight = max(outgoingLight, shadowFloor);
      outgoingLight *= mix(1.0, mix(0.84, 0.96, h1), shadow * uHatch);
      float crease = length(fwidth(normalize(normal)));
      float texInk = length(fwidth(diffuseColor.rgb));
      float ink = smoothstep(0.08, 0.32, crease * 1.35) + smoothstep(0.08, 0.22, texInk * 1.4);
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.04, 0.03, 0.032), clamp(ink, 0.0, 0.85));
      #include <opaque_fragment>
      `,
    );
  };
  return mat;
}

const INK_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    resolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform vec2 resolution;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      vec3 n = texture2D(tNormal, vUv).rgb;
      vec2 px = 2.4 / resolution;
      vec2 wide = 5.2 / resolution;
      float edge = 0.0;
      edge += length(n - texture2D(tNormal, vUv + vec2(px.x, 0.0)).rgb);
      edge += length(n - texture2D(tNormal, vUv - vec2(px.x, 0.0)).rgb);
      edge += length(n - texture2D(tNormal, vUv + vec2(0.0, px.y)).rgb);
      edge += length(n - texture2D(tNormal, vUv - vec2(0.0, px.y)).rgb);
      edge += 0.55 * length(n - texture2D(tNormal, vUv + vec2(wide.x, 0.0)).rgb);
      edge += 0.55 * length(n - texture2D(tNormal, vUv + vec2(0.0, wide.y)).rgb);
      float line = smoothstep(0.42, 1.15, edge);
      gl_FragColor = vec4(mix(color, vec3(0.015, 0.01, 0.012), clamp(line, 0.0, 0.94)), 1.0);
    }
  `,
};

export function createComposer(renderer, scene, camera) {
  const beauty = new THREE.WebGLRenderTarget(1, 1);
  const normals = new THREE.WebGLRenderTarget(1, 1);
  const normalMat = new THREE.MeshNormalMaterial();
  normalMat.fog = false;
  const material = new THREE.ShaderMaterial(INK_SHADER);
  material.toneMapped = false;
  const quad = new FullScreenQuad(material);
  const clear = new THREE.Color();
  const size = new THREE.Vector2();
  return {
    setPixelRatio() {},
    setSize(width, height) {
      beauty.setSize(width, height);
      normals.setSize(width, height);
      material.uniforms.resolution.value.set(width, height);
    },
    render() {
      renderer.getDrawingBufferSize(size);
      if (beauty.width !== size.x || beauty.height !== size.y) {
        this.setSize(size.x, size.y);
      }
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      const shadows = renderer.shadowMap.autoUpdate;

      renderer.setRenderTarget(beauty);
      renderer.setClearColor(clear, alpha);
      renderer.clear();
      renderer.render(scene, camera);

      renderer.shadowMap.autoUpdate = false;
      scene.overrideMaterial = normalMat;
      renderer.setRenderTarget(normals);
      renderer.setClearColor(0x8080ff, 1);
      renderer.clear();
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(null);
      material.uniforms.tDiffuse.value = beauty.texture;
      material.uniforms.tNormal.value = normals.texture;
      quad.render(renderer);
    },
  };
}
