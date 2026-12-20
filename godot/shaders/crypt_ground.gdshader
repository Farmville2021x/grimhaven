shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D flag_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D mortar_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D flag_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D mortar_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D flag_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D mortar_h : filter_linear_mipmap, repeat_enable;
uniform sampler2D flag_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D mortar_r : filter_linear_mipmap, repeat_enable;
uniform sampler2D flag_ao : filter_linear_mipmap, repeat_enable;
uniform sampler2D mortar_ao : filter_linear_mipmap, repeat_enable;
uniform float normal_depth = 1.55;

varying vec3 world_pos;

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

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 w = world_pos.xz;
	vec3 flag = sample_photo(flag_tex, w, 86.0) * vec3(0.96, 0.98, 0.94);
	vec3 mortar = sample_photo(mortar_tex, w, 72.0) * vec3(0.82, 0.84, 0.74);
	float fh = texture(flag_h, w / 86.0).r;
	float mh = texture(mortar_h, w / 72.0).r;
	float seam = smoothstep(0.28, 0.62, fbm(w / 34.0) + (mh - fh) * 0.55);
	vec3 col = mix(flag, mortar, seam * 0.55);
	float ao = mix(texture(flag_ao, w / 86.0).r, texture(mortar_ao, w / 72.0).r, seam);
	col *= mix(0.72, 1.0, ao);
	float damp = smoothstep(0.42, 0.74, fbm(w / 58.0));
	col *= mix(vec3(1.0), vec3(0.72, 0.78, 0.82), damp * 0.42);

	ALBEDO = col;
	vec3 nFlag = texture(flag_n, w / 86.0).rgb;
	vec3 nMortar = texture(mortar_n, w / 72.0).rgb;
	NORMAL_MAP = mix(nFlag, nMortar, seam * 0.55);
	NORMAL_MAP_DEPTH = normal_depth;
	float rough = mix(texture(flag_r, w / 86.0).r, texture(mortar_r, w / 72.0).r, seam);
	rough = mix(rough, 0.18, damp * 0.35);
	ROUGHNESS = clamp(rough, 0.10, 0.96);
	METALLIC = 0.0;
	SPECULAR = mix(0.42, 0.78, damp);
}
