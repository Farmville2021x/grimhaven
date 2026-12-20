shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D grass_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D bank_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D bank_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D water_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D bank_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D bank_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_ao : filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_ao : filter_linear_mipmap, repeat_enable;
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
	vec3 grass = sample_photo(grass_tex, w, 78.0) * vec3(0.92, 0.98, 0.78);
	vec3 mud = sample_photo(mud_tex, w, 70.0) * vec3(1.15, 0.92, 0.68);
	vec3 stone = sample_photo(stone_tex, w, 64.0) * vec3(0.86, 0.88, 0.82);
	vec3 bank = sample_photo(bank_tex, w, 74.0) * vec3(0.78, 0.82, 0.70);

	float gh = sample_h(grass_h, w, 78.0);
	float mh = sample_h(mud_h, w, 70.0);
	float sh = sample_h(stone_h, w, 64.0);
	float bh = sample_h(bank_h, w, 74.0);

	vec2 warp = w + vec2(fbm(w / 70.0) - 0.5, fbm(w.yx / 64.0) - 0.5) * 160.0;
	float pathMask = smoothstep(0.0, 0.22, tint.r - tint.g);
	pathMask = clamp(pathMask + (fbm(warp / 28.0) - 0.5) * 1.35 + (fbm(warp / 13.0) - 0.5) * 0.45, 0.0, 1.0);
	float stoneMask = smoothstep(0.34, 0.48, tint.g) * (1.0 - smoothstep(0.05, 0.14, abs(tint.r - tint.b)));
	float waterMask = smoothstep(0.02, 0.28, tint.b - tint.r + (fbm(w / 52.0) - 0.5) * 0.22);

	float roadT = height_blend(0.45, 0.55, gh, mh, smoothstep(0.18, 0.82, pathMask));
	vec3 col = mix(grass, mud, roadT);
	float cobbleT = height_blend(0.4, 0.6, mh, sh, stoneMask);
	col = mix(col, stone, cobbleT);
	float shore = smoothstep(0.02, 0.55, waterMask + (fbm(w / 46.0) - 0.5) * 0.35);
	col = mix(col, bank, height_blend(0.42, 0.58, mh, bh, shore) * (1.0 - stoneMask));

	float rut = fbm(vec2((-w.x * 0.94 + w.y * 0.35) / 28.0, (w.x * 0.35 + w.y * 0.94) / 150.0));
	col = mix(col, col * vec3(0.62, 0.56, 0.48), smoothstep(0.48, 0.70, rut) * roadT * 0.55);

	float puddle = smoothstep(0.58, 0.78, fbm(w / 54.0)) * roadT * (1.0 - stoneMask) * (1.0 - waterMask);
	puddle *= smoothstep(0.35, 0.62, 1.0 - mh);
	col = mix(col, col * vec3(0.42, 0.48, 0.52), puddle);

	float t = TIME;
	vec2 flowA = w / 86.0 + vec2(t * 0.018, t * 0.011);
	vec2 flowB = rot(w, 0.74, -0.67) / 140.0 + vec2(-t * 0.012, t * 0.016);
	vec3 nA = texture(water_n, flowA).rgb;
	vec3 nB = texture(water_n, flowB).rgb;
	vec3 waterN = normalize(nA + nB - 1.0);
	vec3 deep = vec3(0.08, 0.14, 0.16);
	deep += vec3(0.03, 0.05, 0.055) * (nA.r - 0.5);
	float fres = pow(1.0 - clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0), 3.0);
	deep = mix(deep, vec3(0.16, 0.22, 0.26), fres * 0.55);
	float water = smoothstep(0.18, 0.72, waterMask);
	col = mix(col, mix(bank * vec3(0.45, 0.42, 0.36), deep, 0.55), water);

	float ao = mix(texture(grass_ao, w / 78.0).r, texture(mud_ao, w / 70.0).r, roadT);
	col *= mix(0.86, 1.0, ao);

	ALBEDO = col;
	vec3 nGrass = texture(grass_n, w / 78.0).rgb;
	vec3 nMud = texture(mud_n, w / 70.0).rgb;
	vec3 nStone = texture(stone_n, w / 64.0).rgb;
	vec3 nBank = texture(bank_n, w / 74.0).rgb;
	vec3 nrm = mix(nGrass, nMud, roadT);
	nrm = mix(nrm, nStone, cobbleT);
	nrm = mix(nrm, nBank, shore * (1.0 - water));
	nrm = mix(nrm, waterN, water);
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = normal_depth;

	float rough = mix(texture(grass_r, w / 78.0).r, texture(mud_r, w / 70.0).r, roadT);
	rough = mix(rough, texture(stone_r, w / 64.0).r, cobbleT);
	rough = mix(rough, texture(bank_r, w / 74.0).r, shore);
	rough = mix(rough, 0.08, puddle);
	rough = mix(rough, 0.06, water);
	ROUGHNESS = clamp(rough, 0.06, 0.95);
	METALLIC = 0.0;
	SPECULAR = mix(0.55, 0.92, max(puddle, water));
}
