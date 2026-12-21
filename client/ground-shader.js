// Ground splat shaders. Each zone declares only the maps it samples so a
// MeshStandardMaterial program stays under low WebGL texture-unit limits
// even with normal, roughness, environment, and shadow maps bound.

export const GROUND_SAMPLER_BUDGET = 24;
export const GROUND_STANDARD_UNITS = 8;

export const GROUND_SAMPLERS = {
  graveyard: ["uGrave", "uYardPath", "uYardStone", "uYardMoss"],
  crypt: ["uCryptFloor", "uCryptMortar", "uCryptFlagH", "uCryptMortarH", "uCryptFlagAO", "uCryptMortarAO"],
  kit: ["uTownCobble", "uTownDirt", "uTownEarth", "uTownCobbleH", "uTownDirtH", "uTownEarthH", "uTownCobbleAO", "uTownDirtAO", "uTownEarthAO"],
  road: ["uRoadGrass", "uRoadMud", "uRoadBank", "uRoadStone", "uRoadGrassH", "uRoadMudH", "uRoadBankH", "uRoadStoneH", "uRoadWaterN"],
  barrow: ["uBarrowEarth", "uBarrowPath", "uBarrowMoss", "uBarrowStone"],
  mill: ["uMillMud", "uMillMoss", "uMillPlank", "uMillWater", "uMillMudH", "uMillMossH", "uMillPlankH", "uMillWaterN"],
  gallows: ["uMoss", "uGrave", "uMud", "uDirt"],
  "": ["uGrass", "uDirt", "uStone", "uCrypt", "uWood"],
};

export function groundSamplerNames(mode) {
  return GROUND_SAMPLERS[mode] || GROUND_SAMPLERS[""];
}

export function groundSamplerDeclarations(mode) {
  return groundSamplerNames(mode).map((name) => `uniform sampler2D ${name};`).join("\n");
}

export function groundSamplerCount(mode) {
  return groundSamplerNames(mode).length + GROUND_STANDARD_UNITS;
}

export function groundColorFragment(mode) {
  if (mode === "graveyard") return GRAVEYARD_COLOR;
  if (mode === "crypt") return CRYPT_COLOR;
  if (mode === "kit") return TOWN_COLOR;
  if (mode === "road") return ROAD_COLOR;
  if (mode === "barrow") return BARROW_COLOR;
  if (mode === "mill") return MILL_COLOR;
  if (mode === "gallows") return GALLOWS_COLOR;
  return WILD_COLOR;
}

export function groundRoughnessFragment(mode) {
  if (mode === "graveyard") {
    return `#include <roughnessmap_fragment>
float wetPatch = smoothstep(0.32, 0.72, yardNoise(vWorld / 64.0));
roughnessFactor = mix(roughnessFactor, 0.14, wetPatch * 0.9);`;
  }
  if (mode === "road") {
    return `#include <roughnessmap_fragment>
float wetPatch = smoothstep(0.32, 0.72, yardNoise(vWorld / 64.0));
float wetAmt = max(wetPatch, vRiver);
float roadPuddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0));
roughnessFactor = mix(roughnessFactor, 0.08, max(wetAmt, roadPuddle) * 0.9);`;
  }
  if (mode === "barrow") {
    return `#include <roughnessmap_fragment>
float wetPatch = smoothstep(0.32, 0.72, yardNoise(vWorld / 64.0));
float roadPuddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0));
roughnessFactor = mix(roughnessFactor, 0.08, max(wetPatch, roadPuddle) * 0.9);`;
  }
  if (mode === "kit") {
    return `#include <roughnessmap_fragment>
float wetPatch = smoothstep(0.32, 0.72, yardNoise(vWorld / 64.0));
roughnessFactor = mix(roughnessFactor, 0.24, wetPatch * 0.72);`;
  }
  if (mode === "mill") {
    return `#include <roughnessmap_fragment>
float wetPatch = smoothstep(0.32, 0.72, yardNoise(vWorld / 58.0));
float pond = smoothstep(0.28, 0.78, vFlood);
roughnessFactor = mix(roughnessFactor, 0.07, max(wetPatch * 0.72, pond));`;
  }
  return "#include <roughnessmap_fragment>";
}

const GRAVEYARD_COLOR = `vec3 stone = vec3(0.28, 0.28, 0.26);
vec2 yardA = vWorld / 96.0;
vec2 yardB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 206.0);
vec2 yardC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 58.0);
vec3 earth = texture2D(uGrave, yardA).rgb * 0.58
  + texture2D(uGrave, yardB).rgb * 0.28
  + texture2D(uGrave, yardC).rgb * 0.14;
earth *= vec3(1.05, 1.08, 0.96);
vec2 pA = vWorld / 88.0;
vec2 pB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 188.0);
vec3 mud = texture2D(uYardPath, pA).rgb * 0.64 + texture2D(uYardPath, pB).rgb * 0.36;
mud *= vec3(1.18, 1.02, 0.80);
vec2 mA = vWorld / 92.0;
vec3 mossYard = texture2D(uYardMoss, mA).rgb * vec3(0.92, 0.98, 0.82);
vec2 sA = vWorld / 80.0;
vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 172.0);
stone = texture2D(uYardStone, sA).rgb * 0.62 + texture2D(uYardStone, sB).rgb * 0.38;
stone *= vec3(0.96, 0.98, 0.92);
vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 150.0;
float fbm = yardNoise(warp / 22.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
float pathMask = clamp(vBlend.x + (fbm - 0.5) * 1.55, 0.0, 1.0);
float mossT = smoothstep(0.38, 0.62, yardNoise(vWorld / 48.0));
vec3 col = mix(earth, mossYard, mossT * (1.0 - pathMask));
col = mix(col, mud, smoothstep(0.18, 0.82, pathMask));
col = mix(col, stone, smoothstep(0.18, 0.82, vBlend.y));
float flags = smoothstep(0.40, 0.68, pathMask) * smoothstep(0.36, 0.62, yardNoise(vWorld / 36.0));
col = mix(col, stone * vec3(0.78, 0.80, 0.74), flags * 0.55);
col *= mix(vec3(1.0), vec3(0.72, 0.78, 0.84), smoothstep(0.38, 0.72, yardNoise(vWorld / 58.0)) * 0.40);
float puddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) * pathMask;
col = mix(col, col * vec3(0.55, 0.60, 0.64), puddle);
diffuseColor.rgb = col;`;

const CRYPT_COLOR = `vec2 cA = vWorld / 86.0;
vec2 cB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
vec2 cC = mat2(-0.46, 0.89, -0.89, -0.46) * (vWorld / 48.0);
vec3 flag = texture2D(uCryptFloor, cA).rgb * 0.58
  + texture2D(uCryptFloor, cB).rgb * 0.27
  + texture2D(uCryptFloor, cC).rgb * 0.15;
vec3 mortar = texture2D(uCryptMortar, vWorld / 72.0).rgb * 0.62
  + texture2D(uCryptMortar, mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 140.0)).rgb * 0.38;
float fh = texture2D(uCryptFlagH, vWorld / 86.0).r;
float mh = texture2D(uCryptMortarH, vWorld / 72.0).r;
float seam = smoothstep(0.28, 0.62, yardNoise(vWorld / 34.0) + (mh - fh) * 0.55);
vec3 col = mix(flag * vec3(0.96, 0.98, 0.94), mortar * vec3(0.82, 0.84, 0.74), seam * 0.55);
float ao = mix(texture2D(uCryptFlagAO, vWorld / 86.0).r, texture2D(uCryptMortarAO, vWorld / 72.0).r, seam);
col *= mix(0.82, 1.0, ao);
float damp = smoothstep(0.42, 0.74, yardNoise(vWorld / 58.0));
col *= mix(vec3(1.0), vec3(0.72, 0.78, 0.82), damp * 0.42);
vec3 ring = col * vec3(1.08, 1.02, 0.94);
col = mix(col, ring, smoothstep(0.2, 0.75, vBlend.x));
diffuseColor.rgb = col;`;

const TOWN_COLOR = `vec2 cA = vWorld / 78.0;
vec2 cB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
vec2 cC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 48.0);
vec3 cobble = texture2D(uTownCobble, cA).rgb * 0.58
  + texture2D(uTownCobble, cB).rgb * 0.28
  + texture2D(uTownCobble, cC).rgb * 0.14;
cobble *= vec3(0.92, 0.94, 0.90);
vec2 dA = vWorld / 70.0;
vec2 dB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 150.0);
vec3 dirt = texture2D(uTownDirt, dA).rgb * 0.64 + texture2D(uTownDirt, dB).rgb * 0.36;
dirt *= vec3(1.16, 0.98, 0.74);
vec2 eA = vWorld / 74.0;
vec2 eB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 158.0);
vec3 earth = texture2D(uTownEarth, eA).rgb * 0.62 + texture2D(uTownEarth, eB).rgb * 0.38;
earth *= vec3(0.84, 0.88, 0.72);
vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 140.0;
float fbm = yardNoise(warp / 24.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
float dirtMask = clamp(vBlend.x + (fbm - 0.5) * 1.35, 0.0, 1.0);
float cobbleMask = clamp(vBlend.y + (yardNoise(warp / 28.0) - 0.5) * 0.85, 0.0, 1.0);
float earthMask = clamp(vBlend.z + (fbm - 0.5) * 1.25, 0.0, 1.0);
float ch = texture2D(uTownCobbleH, vWorld / 78.0).r;
float dh = texture2D(uTownDirtH, vWorld / 70.0).r;
float eh = texture2D(uTownEarthH, vWorld / 74.0).r;
float dirtT = smoothstep(0.16, 0.84, dirtMask);
float wa = ch + (1.0 - dirtT);
float wb = dh + dirtT;
float hm = max(wa, wb) - 0.18;
dirtT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
vec3 col = mix(cobble, dirt, dirtT);
float earthT = smoothstep(0.14, 0.82, earthMask);
float ea = mix(ch, dh, dirtT) + (1.0 - earthT);
float eb = eh + earthT;
float em = max(ea, eb) - 0.18;
earthT = max(eb - em, 0.0) / max(max(ea - em, 0.0) + max(eb - em, 0.0), 1e-4);
col = mix(col, earth, earthT);
float wear = yardNoise(vec2((-vWorld.x * 0.92 + vWorld.y * 0.38) / 30.0, (vWorld.x * 0.38 + vWorld.y * 0.92) / 140.0));
col = mix(col, col * vec3(0.64, 0.58, 0.50), smoothstep(0.50, 0.72, wear) * dirtT * (1.0 - earthT) * 0.45);
float wet = smoothstep(0.42, 0.74, yardNoise(vWorld / 58.0));
float puddle = wet * dirtT * (1.0 - cobbleMask * 0.55) * (1.0 - earthT * 0.4);
puddle *= smoothstep(0.32, 0.62, 1.0 - dh);
col = mix(col, col * vec3(0.46, 0.52, 0.58), puddle);
col *= mix(vec3(1.0), vec3(0.78, 0.82, 0.88), wet * 0.38);
float ao = mix(texture2D(uTownCobbleAO, vWorld / 78.0).r, texture2D(uTownDirtAO, vWorld / 70.0).r, dirtT);
ao = mix(ao, texture2D(uTownEarthAO, vWorld / 74.0).r, earthT);
col *= mix(0.84, 1.0, ao);
diffuseColor.rgb = col;`;

const ROAD_COLOR = `vec2 gA = vWorld / 92.0;
vec2 gB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 210.0);
vec2 gC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 54.0);
vec2 gD = mat2(0.28, -0.96, 0.96, 0.28) * (vWorld / 147.0);
vec3 meadow = texture2D(uRoadGrass, gA).rgb * 0.58
  + texture2D(uRoadGrass, gB).rgb * 0.28
  + texture2D(uRoadGrass, gC).rgb * 0.14;
meadow = mix(meadow, texture2D(uRoadGrass, gD).rgb, 0.22 + 0.16 * yardNoise(vWorld / 73.0));
float rWide = yardNoise(vWorld / 280.0);
float rMid = yardNoise(mat2(0.66, -0.75, 0.75, 0.66) * (vWorld / 110.0));
meadow *= mix(vec3(0.78, 0.92, 0.70), vec3(0.96, 1.02, 0.78), smoothstep(0.28, 0.72, rWide));
meadow *= 0.96 + (rMid - 0.5) * 0.10;
vec2 mA = vWorld / 84.0;
vec2 mB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 196.0);
vec3 mud = texture2D(uRoadMud, mA).rgb * 0.64 + texture2D(uRoadMud, mB).rgb * 0.36;
float wetMud = yardNoise(vWorld / 64.0);
mud *= mix(vec3(1.18, 0.92, 0.62), vec3(0.78, 0.70, 0.58), smoothstep(0.40, 0.72, wetMud));
float along = vWorld.x * 0.35 + vWorld.y * 0.94;
float across = -vWorld.x * 0.94 + vWorld.y * 0.35;
float rut = yardNoise(vec2(across / 26.0, along / 140.0));
mud = mix(mud, mud * vec3(0.55, 0.50, 0.44), smoothstep(0.42, 0.64, rut) * 0.62);
vec3 ground = meadow;
vec3 path = mud;
vec2 sA = vWorld / 92.0;
vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 210.0);
vec2 sC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 54.0);
vec3 stone = texture2D(uRoadStone, sA).rgb * 0.58
  + texture2D(uRoadStone, sB).rgb * 0.28
  + texture2D(uRoadStone, sC).rgb * 0.14;
stone *= vec3(0.78, 0.80, 0.76);
vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 160.0;
float fbm = yardNoise(warp / 28.0) * 0.52 + yardNoise(warp / 13.0) * 0.30 + yardNoise(warp / 7.0) * 0.18;
float roadMask = clamp(vBlend.x + (fbm - 0.5) * 1.7, 0.0, 1.0);
float gh = texture2D(uRoadGrassH, vWorld / 78.0).r;
float mh = texture2D(uRoadMudH, vWorld / 70.0).r;
float sh = texture2D(uRoadStoneH, vWorld / 64.0).r;
float bh = texture2D(uRoadBankH, vWorld / 74.0).r;
float roadT = smoothstep(0.12, 0.78, roadMask);
float wa = gh + (1.0 - roadT);
float wb = mh + roadT;
float hm = max(wa, wb) - 0.18;
roadT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
vec3 col = mix(ground * vec3(0.92, 0.98, 0.78), path * vec3(1.15, 0.92, 0.68), roadT);
float cobbleT = smoothstep(0.18, 0.82, vBlend.y);
col = mix(col, stone * vec3(0.70, 0.72, 0.68), cobbleT);
vec3 bank = texture2D(uRoadBank, vWorld / 74.0).rgb * vec3(0.58, 0.62, 0.54);
float shore = smoothstep(0.02, 0.55, vRiver + (yardNoise(vWorld / 46.0) - 0.5) * 0.35);
col = mix(col, bank, shore * (1.0 - cobbleT));
float puddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) * roadT * (1.0 - cobbleT) * (1.0 - smoothstep(0.2, 0.6, vRiver));
puddle *= smoothstep(0.35, 0.62, 1.0 - mh);
col = mix(col, col * vec3(0.42, 0.48, 0.52), puddle);
vec3 nA = texture2D(uRoadWaterN, vWorld / 86.0).rgb;
vec3 deep = vec3(0.035, 0.07, 0.08) + vec3(0.03, 0.05, 0.055) * (nA.r - 0.5);
col = mix(col, deep, smoothstep(0.18, 0.72, vRiver));
col *= mix(0.78, 1.0, mix(gh, mh, roadT));
diffuseColor.rgb = col;`;

const BARROW_COLOR = `vec2 hA = vWorld / 94.0;
vec2 hB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 202.0);
vec2 hC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 58.0);
vec3 heath = texture2D(uBarrowEarth, hA).rgb * 0.58
  + texture2D(uBarrowEarth, hB).rgb * 0.28
  + texture2D(uBarrowEarth, hC).rgb * 0.14;
heath *= vec3(0.90, 0.94, 0.82);
vec2 pA = vWorld / 86.0;
vec2 pB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 184.0);
vec3 peat = texture2D(uBarrowPath, pA).rgb * 0.64 + texture2D(uBarrowPath, pB).rgb * 0.36;
peat *= vec3(1.22, 1.02, 0.76);
vec2 mA = vWorld / 90.0;
vec2 mB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 194.0);
vec3 mossMoor = texture2D(uBarrowMoss, mA).rgb * 0.62 + texture2D(uBarrowMoss, mB).rgb * 0.38;
mossMoor *= vec3(0.82, 0.88, 0.72);
vec2 sA = vWorld / 78.0;
vec2 sB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 168.0);
vec2 sC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 48.0);
vec3 stone = texture2D(uBarrowStone, sA).rgb * 0.58
  + texture2D(uBarrowStone, sB).rgb * 0.28
  + texture2D(uBarrowStone, sC).rgb * 0.14;
stone *= vec3(0.88, 0.90, 0.84);
vec3 ground = mix(heath, mossMoor, smoothstep(0.36, 0.64, yardNoise(vWorld / 46.0)));
vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 150.0;
float fbm = yardNoise(warp / 22.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
float roadMask = clamp(vBlend.x + (fbm - 0.5) * 1.55, 0.0, 1.0);
float eh = dot(texture2D(uBarrowEarth, vWorld / 78.0).rgb, vec3(0.30, 0.52, 0.18));
float ph = dot(texture2D(uBarrowPath, vWorld / 70.0).rgb, vec3(0.30, 0.52, 0.18));
float mh = dot(texture2D(uBarrowMoss, vWorld / 74.0).rgb, vec3(0.30, 0.52, 0.18));
float mossT = smoothstep(0.38, 0.62, yardNoise(vWorld / 48.0));
float waM = eh + (1.0 - mossT);
float wbM = mh + mossT;
float hmM = max(waM, wbM) - 0.18;
mossT = max(wbM - hmM, 0.0) / max(max(waM - hmM, 0.0) + max(wbM - hmM, 0.0), 1e-4);
vec3 mossTint = texture2D(uBarrowMoss, vWorld / 74.0).rgb * vec3(0.70, 0.76, 0.62);
vec3 col = mix(ground, mossTint, mossT * (1.0 - roadMask));
float pathT = smoothstep(0.18, 0.82, roadMask);
float wa = mix(eh, mh, mossT) + (1.0 - pathT);
float wb = ph + pathT;
float hm = max(wa, wb) - 0.18;
pathT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
col = mix(col, peat, pathT);
float cobbleT = smoothstep(0.18, 0.82, vBlend.y);
col = mix(col, stone, cobbleT);
float flags = smoothstep(0.40, 0.68, pathT) * smoothstep(0.36, 0.62, yardNoise(vWorld / 36.0)) * (1.0 - cobbleT);
col = mix(col, stone * vec3(0.70, 0.72, 0.68), flags * 0.7);
col *= mix(vec3(1.0), vec3(0.62, 0.68, 0.74), smoothstep(0.38, 0.72, yardNoise(vWorld / 58.0)) * 0.55);
float puddle = smoothstep(0.58, 0.78, yardNoise(vWorld / 54.0)) * pathT * (1.0 - cobbleT);
puddle *= smoothstep(0.35, 0.62, 1.0 - ph);
col = mix(col, col * vec3(0.42, 0.48, 0.52), puddle);
col *= mix(0.84, 1.0, mix(eh, ph, pathT));
diffuseColor.rgb = col;`;

const MILL_COLOR = `vec2 mA = vWorld / 86.0;
vec2 mB = mat2(0.80, -0.60, 0.60, 0.80) * (vWorld / 188.0);
vec2 mC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 54.0);
vec3 mud = texture2D(uMillMud, mA).rgb * 0.58
  + texture2D(uMillMud, mB).rgb * 0.28
  + texture2D(uMillMud, mC).rgb * 0.14;
mud *= vec3(0.78, 0.64, 0.46);
vec2 oA = vWorld / 92.0;
vec2 oB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 176.0);
vec3 moss = texture2D(uMillMoss, oA).rgb * 0.64 + texture2D(uMillMoss, oB).rgb * 0.36;
moss *= vec3(0.52, 0.58, 0.42);
vec2 pA = vWorld / 74.0;
vec2 pB = mat2(0.82, -0.57, 0.57, 0.82) * (vWorld / 156.0);
vec3 plank = texture2D(uMillPlank, pA).rgb * 0.64 + texture2D(uMillPlank, pB).rgb * 0.36;
plank *= vec3(0.92, 0.74, 0.50);
vec2 wA = vWorld / 68.0;
vec3 water = texture2D(uMillWater, wA).rgb * vec3(0.28, 0.42, 0.48);
vec2 warp = vWorld + vec2(yardNoise(vWorld / 70.0) - 0.5, yardNoise(vWorld.yx / 64.0) - 0.5) * 150.0;
float fbm = yardNoise(warp / 22.0) * 0.52 + yardNoise(warp / 11.0) * 0.30 + yardNoise(warp / 6.0) * 0.18;
float pathMask = clamp(vBlend.x + (fbm - 0.5) * 1.45, 0.0, 1.0);
float mossT = smoothstep(0.36, 0.64, yardNoise(vWorld / 48.0)) * (1.0 - pathMask);
float mh = texture2D(uMillMudH, vWorld / 86.0).r;
float oh = texture2D(uMillMossH, vWorld / 92.0).r;
float ph = texture2D(uMillPlankH, vWorld / 74.0).r;
float mossBlend = smoothstep(0.18, 0.82, mossT);
vec3 col = mix(mud, moss, mossBlend);
float pathT = smoothstep(0.16, 0.84, pathMask);
float wa = mix(mh, oh, mossBlend) + (1.0 - pathT);
float wb = ph + pathT;
float hm = max(wa, wb) - 0.18;
pathT = max(wb - hm, 0.0) / max(max(wa - hm, 0.0) + max(wb - hm, 0.0), 1e-4);
col = mix(col, plank, pathT);
float flood = clamp(vFlood + (yardNoise(warp / 28.0) - 0.5) * 0.45, 0.0, 1.0);
float shore = smoothstep(0.04, 0.28, flood);
float pond = smoothstep(0.22, 0.68, flood);
col = mix(col, mud * vec3(0.62, 0.70, 0.68), shore * (1.0 - pond));
vec3 nWater = texture2D(uMillWaterN, vWorld / 68.0).rgb;
vec3 deep = vec3(0.045, 0.095, 0.115) + water * vec3(0.55, 0.78, 0.86) + vec3(0.02, 0.04, 0.045) * (nWater.r - 0.5);
col = mix(col, deep, pond);
float wet = yardNoise(vWorld / 54.0);
col *= mix(vec3(1.0), vec3(0.58, 0.66, 0.72), smoothstep(0.34, 0.74, wet) * 0.52);
float puddle = smoothstep(0.56, 0.78, yardNoise(vWorld / 50.0)) * (1.0 - pathT) * (1.0 - pond);
puddle *= smoothstep(0.30, 0.62, 1.0 - mh);
col = mix(col, col * vec3(0.36, 0.44, 0.50), puddle);
diffuseColor.rgb = col;`;

const GALLOWS_COLOR = `vec2 fA = vWorld / 168.0;
vec2 fB = mat2(0.78, -0.63, 0.63, 0.78) * (vWorld / 390.0);
vec2 fC = mat2(-0.42, 0.91, -0.91, -0.42) * (vWorld / 92.0);
vec3 floorC = texture2D(uMoss, fA).rgb * 0.46
  + texture2D(uGrave, fB).rgb * 0.36
  + texture2D(uMoss, fC).rgb * 0.18;
float gWide = yardNoise(vWorld / 460.0);
float gMid = yardNoise(mat2(0.66, -0.75, 0.75, 0.66) * (vWorld / 170.0));
floorC *= mix(vec3(0.72, 0.82, 0.76), vec3(0.96, 0.9, 0.82), smoothstep(0.28, 0.74, gWide));
floorC *= 0.62 + (gMid - 0.5) * 0.05;
float fLum = dot(floorC, vec3(0.30, 0.52, 0.18));
floorC = mix(vec3(fLum), floorC, 0.42);
vec2 dA = vWorld / 78.0;
vec2 dB = mat2(0.84, -0.54, 0.54, 0.84) * (vWorld / 190.0);
vec3 mud = texture2D(uMud, dA).rgb * 0.62 + texture2D(uDirt, dB).rgb * 0.38;
float mLum = dot(mud, vec3(0.30, 0.52, 0.18));
mud = mix(vec3(mLum), mud, 0.5);
mud *= vec3(1.25, 0.92, 0.62);
float along = vWorld.x * 0.35 + vWorld.y * 0.94;
float across = -vWorld.x * 0.94 + vWorld.y * 0.35;
float rut = yardNoise(vec2(across / 26.0, along / 140.0));
float rutB = yardNoise(vec2(across / 15.0 + 4.0, along / 80.0));
mud = mix(mud, mud * vec3(0.55, 0.5, 0.44), smoothstep(0.42, 0.62, rut) * 0.7);
mud = mix(mud, mud * vec3(0.7, 0.64, 0.55), smoothstep(0.55, 0.75, rutB) * 0.45);
float roadMask = clamp(vBlend.x + (yardNoise(vWorld / 120.0) - 0.5) * 0.55, 0.0, 1.0);
vec3 col = mix(floorC, mud, smoothstep(0.15, 0.85, roadMask));
col = mix(col, mud, smoothstep(0.15, 0.85, vBlend.y));
diffuseColor.rgb = col;`;

const WILD_COLOR = `vec3 grass = texture2D(uGrass, vWorld / 70.0).rgb;
vec2 macroUv = mat2(0.82, -0.57, 0.57, 0.82) * (vWorld / 600.0);
float macro = texture2D(uGrass, macroUv).r;
float shade = (macro - 0.5) * 0.24;
grass *= (1.0 + shade) * mix(vec3(0.94, 0.98, 1.03), vec3(1.04, 1.0, 0.94), macro);
vec3 dirt = texture2D(uDirt, vWorld / 52.0).rgb;
vec3 stone = texture2D(uStone, vWorld / uStoneScale).rgb;
vec3 cryptC = texture2D(uCrypt, vWorld / 46.0).rgb;
vec3 wood = texture2D(uWood, vWorld / 36.0).rgb;
float mottle = texture2D(uGrass, vWorld / 150.0).r;
vec3 col = mix(grass, dirt, smoothstep(0.34, 0.66, mottle) * 0.42);
col = mix(col, dirt, smoothstep(0.15, 0.85, vBlend.x));
col = mix(col, stone, smoothstep(0.15, 0.85, vBlend.y));
col = mix(col, cryptC, smoothstep(0.15, 0.85, vBlend.z));
col = mix(col, wood, smoothstep(0.15, 0.85, vBlend.w));
diffuseColor.rgb = col;`;
