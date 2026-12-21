shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D mud_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D plank_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D water_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D plank_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D water_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D plank_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D water_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D plank_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D water_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_ao : filter_linear_mipmap, repeat_enable;
uniform sampler2D moss_ao : filter_linear_mipmap, repeat_enable;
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
	return texture(tex, cA).rgb * 0.58 + texture(tex, cB).rgb * 0.28 + texture(tex, cC).rgb * 0.14;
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
	vec3 mud = sample_photo(mud_tex, w, 86.0) * vec3(0.78, 0.64, 0.46);
	vec3 moss = sample_photo(moss_tex, w, 92.0) * vec3(0.52, 0.58, 0.42);
	vec3 plank = sample_photo(plank_tex, w, 74.0) * vec3(0.92, 0.74, 0.50);
	vec3 water = sample_photo(water_tex, w, 68.0) * vec3(0.22, 0.38, 0.46);

	float mh = sample_h(mud_h, w, 86.0);
	float oh = sample_h(moss_h, w, 92.0);
	float ph = sample_h(plank_h, w, 74.0);
	float wh = sample_h(water_h, w, 68.0);

	vec2 warp = w + vec2(fbm(w / 68.0) - 0.5, fbm(w.yx / 62.0) - 0.5) * 150.0;
	float pathMask = smoothstep(0.18, 0.72, tint.r);
	pathMask = clamp(pathMask + (fbm(warp / 22.0) - 0.5) * 1.35, 0.0, 1.0);
	float mossMask = smoothstep(0.28, 0.70, tint.g) * (1.0 - pathMask);
	float flood = clamp(tint.b + (fbm(warp / 28.0) - 0.5) * 0.55, 0.0, 1.0);

	float mossT = height_blend(0.46, 0.54, mh, oh, mossMask);
	vec3 col = mix(mud, moss, mossT);
	float pathT = height_blend(0.45, 0.55, mix(mh, oh, mossT), ph, smoothstep(0.16, 0.84, pathMask));
	col = mix(col, plank, pathT);

	float shore = smoothstep(0.04, 0.28, flood);
	float pond = smoothstep(0.22, 0.68, flood);
	col = mix(col, mud * vec3(0.62, 0.70, 0.68), shore * (1.0 - pond));
	vec3 deep = vec3(0.045, 0.095, 0.115) + water * vec3(0.55, 0.78, 0.86);
	col = mix(col, deep, pond);

	float wet = fbm(w / 54.0);
	col *= mix(vec3(1.0), vec3(0.58, 0.66, 0.72), smoothstep(0.34, 0.74, wet) * 0.55);
	float puddle = smoothstep(0.56, 0.78, fbm(w / 50.0)) * (1.0 - pathT) * (1.0 - pond);
	puddle *= smoothstep(0.30, 0.62, 1.0 - mh);
	col = mix(col, col * vec3(0.36, 0.44, 0.50), puddle);

	float ao = mix(texture(mud_ao, w / 86.0).r, texture(moss_ao, w / 92.0).r, mossT);
	col *= mix(0.80, 1.0, ao);

	ALBEDO = col;
	vec3 nMud = texture(mud_n, w / 86.0).rgb;
	vec3 nMoss = texture(moss_n, w / 92.0).rgb;
	vec3 nPlank = texture(plank_n, w / 74.0).rgb;
	vec3 nWater = texture(water_n, w / 68.0).rgb;
	vec3 nrm = mix(nMud, nMoss, mossT);
	nrm = mix(nrm, nPlank, pathT);
	nrm = mix(nrm, nWater, pond);
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = mix(normal_depth, 0.55, pond);

	float rough = mix(texture(mud_r, w / 86.0).r, texture(moss_r, w / 92.0).r, mossT);
	rough = mix(rough, texture(plank_r, w / 74.0).r, pathT);
	rough = mix(rough, texture(water_r, w / 68.0).r, pond);
	rough = mix(rough, 0.06, max(puddle, pond));
	ROUGHNESS = clamp(rough, 0.05, 0.95);
	METALLIC = 0.0;
	SPECULAR = mix(0.48, 0.94, max(puddle, pond));
}
