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
uniform float normal_depth = 1.85;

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

vec3 sample_flag(vec2 w, float scale) {
	// Keep the slab grid readable. A light second sample only breaks obvious tiling.
	vec2 uv = w / scale;
	vec2 uv_b = rot(w, 0.80, -0.60) / (scale * 2.15);
	return texture(flag_tex, uv).rgb * 0.86 + texture(flag_tex, uv_b).rgb * 0.14;
}

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 w = world_pos.xz;
	float scale = 86.0;
	vec2 uv = w / scale;
	vec3 flag = sample_flag(w, scale);
	// Cool weathered stone so Compatibility lighting does not read as mossy dirt.
	flag *= vec3(0.86, 0.88, 0.90);

	float fh = texture(flag_h, uv).r;
	float mh = texture(mortar_h, w / 72.0).r;
	float joint = 1.0 - smoothstep(0.36, 0.58, fh);
	float wear = smoothstep(0.42, 0.70, fbm(w / 46.0) + (mh - fh) * 0.25);
	vec3 mortar = texture(mortar_tex, w / 72.0).rgb * vec3(0.46, 0.47, 0.45);
	vec3 col = mix(flag, mortar, joint * 0.42 + wear * 0.08);
	col *= mix(1.0, 0.42, joint);

	float ao = mix(texture(flag_ao, uv).r, texture(mortar_ao, w / 72.0).r, joint);
	col *= mix(0.64, 1.0, ao);

	float damp = smoothstep(0.50, 0.80, fbm(w / 58.0));
	col *= mix(vec3(1.0), vec3(0.80, 0.84, 0.88), damp * 0.22);

	ALBEDO = col;
	vec3 nFlag = texture(flag_n, uv).rgb;
	vec3 nMortar = texture(mortar_n, w / 72.0).rgb;
	NORMAL_MAP = mix(nFlag, nMortar, joint * 0.35);
	NORMAL_MAP_DEPTH = normal_depth;
	float rough = mix(texture(flag_r, uv).r, texture(mortar_r, w / 72.0).r, joint);
	rough = mix(rough, 0.34, damp * 0.22);
	ROUGHNESS = clamp(rough, 0.22, 0.96);
	METALLIC = 0.0;
	SPECULAR = mix(0.34, 0.58, damp);
}
