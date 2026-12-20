shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D earth_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D path_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D path_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D path_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D path_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_ao : filter_linear_mipmap, repeat_enable;
uniform sampler2D path_ao : filter_linear_mipmap, repeat_enable;
uniform float normal_depth = 1.35;

varying vec3 world_pos;
varying vec4 tint;

float hash21(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float value_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
	return value_noise(p) * 0.52 + value_noise(p * 2.13) * 0.30 + value_noise(p * 4.27) * 0.18;
}

vec2 rot(vec2 p, float c, float s) {
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

vec3 sample_photo(sampler2D tex, vec2 w, float scale) {
	vec2 cA = w / scale;
	vec2 cB = rot(w, 0.80, -0.60) / (scale * 2.15);
	vec2 cC = rot(w, -0.42, 0.91) / (scale * 0.62);
	vec3 col = texture(tex, cA).rgb * 0.58 + texture(tex, cB).rgb * 0.28 + texture(tex, cC).rgb * 0.14;
	return col;
}

float sample_h(sampler2D tex, vec2 w, float scale) {
	return texture(tex, w / scale).r * 0.7 + texture(tex, rot(w, 0.8, -0.6) / (scale * 2.1)).r * 0.3;
}

float height_blend(float a, float b, float ha, float hb, float t) {
	float wa = ha + (1.0 - t);
	float wb = hb + t;
	float m = max(wa, wb) - 0.18;
	float aa = max(wa - m, 0.0);
	float bb = max(wb - m, 0.0);
	return bb / max(aa + bb, 1e-4);
}

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	tint = COLOR;
}

void fragment() {
	vec2 w = world_pos.xz;
	vec3 earth = sample_photo(earth_tex, w, 96.0) * vec3(0.92, 0.96, 0.84);
	vec3 path = sample_photo(path_tex, w, 88.0) * vec3(1.12, 0.96, 0.74);
	vec3 moss = sample_photo(moss_tex, w, 92.0) * vec3(0.84, 0.90, 0.74);
	vec3 stone = sample_photo(stone_tex, w, 80.0) * vec3(0.90, 0.92, 0.86);

	float eh = sample_h(earth_h, w, 96.0);
	float ph = sample_h(path_h, w, 88.0);
	float mh = sample_h(moss_h, w, 92.0);
	float sh = sample_h(stone_h, w, 80.0);

	vec2 warp = w + vec2(fbm(w / 70.0) - 0.5, fbm(w.yx / 64.0) - 0.5) * 150.0;
	float pathMask = smoothstep(0.0, 0.22, tint.r - tint.b);
	pathMask = clamp(pathMask + (fbm(warp / 22.0) - 0.5) * 1.55 + (fbm(warp / 9.0) - 0.5) * 0.65, 0.0, 1.0);
	float stoneMask = smoothstep(0.42, 0.58, tint.r) * smoothstep(0.34, 0.52, tint.g);
	float mossMask = smoothstep(0.38, 0.62, fbm(w / 48.0)) * (1.0 - pathMask) * (1.0 - stoneMask);

	float mossT = height_blend(0.46, 0.54, eh, mh, mossMask);
	vec3 col = mix(earth, moss, mossT);
	float pathT = height_blend(0.45, 0.55, mix(eh, mh, mossT), ph, smoothstep(0.18, 0.82, pathMask));
	col = mix(col, path, pathT);
	float cobbleT = height_blend(0.4, 0.6, ph, sh, stoneMask);
	col = mix(col, stone, cobbleT);
	float flags = smoothstep(0.40, 0.68, pathMask) * smoothstep(0.36, 0.62, fbm(w / 36.0)) * (1.0 - stoneMask);
	col = mix(col, stone * vec3(0.70, 0.72, 0.68), flags * height_blend(0.42, 0.58, ph, sh, flags));

	float wet = fbm(w / 58.0);
	col *= mix(vec3(1.0), vec3(0.62, 0.68, 0.74), smoothstep(0.38, 0.72, wet) * 0.55);

	float puddle = smoothstep(0.58, 0.78, fbm(w / 54.0)) * pathT * (1.0 - cobbleT);
	puddle *= smoothstep(0.35, 0.62, 1.0 - ph);
	col = mix(col, col * vec3(0.42, 0.48, 0.52), puddle);

	float ao = mix(texture(earth_ao, w / 96.0).r, texture(path_ao, w / 88.0).r, pathT);
	col *= mix(0.84, 1.0, ao);

	ALBEDO = col;
	vec3 nEarth = texture(earth_n, w / 96.0).rgb;
	vec3 nPath = texture(path_n, w / 88.0).rgb;
	vec3 nMoss = texture(moss_n, w / 92.0).rgb;
	vec3 nStone = texture(stone_n, w / 80.0).rgb;
	vec3 nrm = mix(nEarth, nMoss, mossT);
	nrm = mix(nrm, nPath, pathT);
	nrm = mix(nrm, nStone, max(cobbleT, flags * 0.7));
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = normal_depth;

	float rough = mix(texture(earth_r, w / 96.0).r, texture(moss_r, w / 92.0).r, mossT);
	rough = mix(rough, texture(path_r, w / 88.0).r, pathT);
	rough = mix(rough, texture(stone_r, w / 80.0).r, cobbleT);
	rough = mix(rough, 0.08, puddle);
	ROUGHNESS = clamp(rough, 0.06, 0.95);
	METALLIC = 0.0;
	SPECULAR = mix(0.52, 0.90, max(puddle, smoothstep(0.38, 0.72, wet) * 0.45));
}
