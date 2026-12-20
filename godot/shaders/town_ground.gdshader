shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D cobble_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D cobble_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D cobble_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D cobble_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D cobble_ao : filter_linear_mipmap, repeat_enable;
uniform sampler2D dirt_ao : filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_ao : filter_linear_mipmap, repeat_enable;
uniform float normal_depth = 1.45;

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
	return texture(tex, cA).rgb * 0.58 + texture(tex, cB).rgb * 0.28 + texture(tex, cC).rgb * 0.14;
}

float sample_h(sampler2D tex, vec2 w, float scale) {
	return texture(tex, w / scale).r * 0.7 + texture(tex, rot(w, 0.8, -0.6) / (scale * 2.1)).r * 0.3;
}

float height_blend(float ha, float hb, float t) {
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
	vec3 cobble = sample_photo(cobble_tex, w, 78.0) * vec3(0.92, 0.94, 0.90);
	vec3 dirt = sample_photo(dirt_tex, w, 70.0) * vec3(1.16, 0.98, 0.74);
	vec3 earth = sample_photo(earth_tex, w, 74.0) * vec3(0.84, 0.88, 0.72);

	float ch = sample_h(cobble_h, w, 78.0);
	float dh = sample_h(dirt_h, w, 70.0);
	float eh = sample_h(earth_h, w, 74.0);

	vec2 warp = w + vec2(fbm(w / 70.0) - 0.5, fbm(w.yx / 64.0) - 0.5) * 140.0;
	float dirtMask = clamp(tint.r + (fbm(warp / 24.0) - 0.5) * 1.35 + (fbm(warp / 10.0) - 0.5) * 0.55, 0.0, 1.0);
	float cobbleMask = clamp(tint.g + (fbm(warp / 28.0) - 0.5) * 0.85, 0.0, 1.0);
	float earthMask = clamp(tint.b + (fbm(warp / 22.0) - 0.5) * 1.25 + (fbm(warp / 9.0) - 0.5) * 0.5, 0.0, 1.0);

	float dirtT = height_blend(ch, dh, smoothstep(0.16, 0.84, dirtMask));
	vec3 col = mix(cobble, dirt, dirtT);
	float earthT = height_blend(mix(ch, dh, dirtT), eh, smoothstep(0.14, 0.82, earthMask));
	col = mix(col, earth, earthT);

	float wear = fbm(vec2((-w.x * 0.92 + w.y * 0.38) / 30.0, (w.x * 0.38 + w.y * 0.92) / 140.0));
	col = mix(col, col * vec3(0.64, 0.58, 0.50), smoothstep(0.50, 0.72, wear) * dirtT * (1.0 - earthT) * 0.45);

	float wet = smoothstep(0.42, 0.74, fbm(w / 58.0));
	float puddle = wet * dirtT * (1.0 - cobbleMask * 0.55) * (1.0 - earthT * 0.4);
	puddle *= smoothstep(0.32, 0.62, 1.0 - dh);
	col = mix(col, col * vec3(0.46, 0.52, 0.58), puddle);
	col *= mix(vec3(1.0), vec3(0.78, 0.82, 0.88), wet * 0.38);

	float ao = mix(texture(cobble_ao, w / 78.0).r, texture(dirt_ao, w / 70.0).r, dirtT);
	ao = mix(ao, texture(earth_ao, w / 74.0).r, earthT);
	col *= mix(0.84, 1.0, ao);

	ALBEDO = col;
	vec3 nCobble = texture(cobble_n, w / 78.0).rgb;
	vec3 nDirt = texture(dirt_n, w / 70.0).rgb;
	vec3 nEarth = texture(earth_n, w / 74.0).rgb;
	vec3 nrm = mix(nCobble, nDirt, dirtT);
	nrm = mix(nrm, nEarth, earthT);
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = normal_depth;

	float rough = mix(texture(cobble_r, w / 78.0).r, texture(dirt_r, w / 70.0).r, dirtT);
	rough = mix(rough, texture(earth_r, w / 74.0).r, earthT);
	rough = mix(rough, 0.10, puddle);
	ROUGHNESS = clamp(rough, 0.08, 0.95);
	METALLIC = 0.0;
	SPECULAR = mix(0.48, 0.88, max(puddle, wet * 0.45));
}
