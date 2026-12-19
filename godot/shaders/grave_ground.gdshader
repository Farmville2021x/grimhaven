shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D earth_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_normal : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D earth_rough : filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D path_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform float normal_depth = 2.15;

varying vec3 world_pos;
varying vec4 vert_color;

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

vec2 rot(vec2 p, float c, float s) {
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vert_color = COLOR;
}

void fragment() {
	vec2 w = world_pos.xz;
	// Same player-scale taps as Town: 92 / 210 / 54 world units, with rotated
	// extra samples so the photo earth does not stamp a repeating grain.
	vec2 cA = w / 92.0;
	vec2 cB = rot(w, 0.80, -0.60) / 210.0;
	vec2 cC = rot(w, -0.42, 0.91) / 54.0;
	vec2 cD = rot(w, 0.28, -0.96) / 147.0;
	vec3 earth = texture(earth_tex, cA).rgb * 0.58
		+ texture(earth_tex, cB).rgb * 0.28
		+ texture(earth_tex, cC).rgb * 0.14;
	earth = mix(earth, texture(earth_tex, cD).rgb, 0.22 + 0.16 * value_noise(w / 73.0));
	float kWide = value_noise(w / 280.0);
	float kMid = value_noise(rot(w, 0.66, -0.75) / 110.0);
	earth *= mix(vec3(0.86, 0.90, 0.96), vec3(1.04, 0.98, 0.90), smoothstep(0.3, 0.72, kWide));
	earth *= 1.08 + (kMid - 0.5) * 0.11;
	vec3 mud = texture(mud_tex, w / 78.0).rgb * 0.64
		+ texture(mud_tex, rot(w, 0.78, -0.63) / 190.0).rgb * 0.36;
	vec3 worn = texture(path_tex, cA).rgb * 0.64
		+ texture(path_tex, rot(w, 0.78, -0.63) / 210.0).rgb * 0.36;
	float wet = value_noise(w / 64.0);
	mud *= mix(vec3(0.78, 0.74, 0.68), vec3(0.62, 0.66, 0.70), smoothstep(0.42, 0.7, wet));
	earth = mix(earth, mud, smoothstep(0.42, 0.74, value_noise(w / 86.0)) * 0.28);
	float path_raw = smoothstep(0.28, 0.40, vert_color.r) * step(vert_color.g, vert_color.r + 0.04);
	float path_mask = clamp(path_raw + (value_noise(w / 54.0) - 0.5) * 0.28, 0.0, 1.0);
	path_mask = smoothstep(0.18, 0.82, path_mask);
	vec3 col = mix(earth, mix(worn, mud, 0.22), path_mask);
	float wetStone = smoothstep(0.4, 0.72, wet);
	col *= mix(vec3(1.0), vec3(0.78, 0.82, 0.88), wetStone * 0.45);

	ALBEDO = col;
	NORMAL_MAP = texture(earth_normal, cA).rgb;
	NORMAL_MAP_DEPTH = normal_depth;
	float rough = texture(earth_rough, cA).r;
	ROUGHNESS = mix(rough, 0.24, wetStone * 0.72);
	METALLIC = 0.0;
	SPECULAR = 0.55;
}
