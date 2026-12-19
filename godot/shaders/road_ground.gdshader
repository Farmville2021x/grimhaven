shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D grass_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D mud_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D bank_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D stone_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_n : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_r : filter_linear_mipmap, repeat_enable;
uniform float normal_depth = 1.15;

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

vec2 rot(vec2 p, float c, float s) {
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

vec3 sample_photo(sampler2D tex, vec2 w) {
	vec2 cA = w / 92.0;
	vec2 cB = rot(w, 0.80, -0.60) / 210.0;
	vec2 cC = rot(w, -0.42, 0.91) / 54.0;
	vec2 cD = rot(w, 0.28, -0.96) / 147.0;
	vec3 col = texture(tex, cA).rgb * 0.58
		+ texture(tex, cB).rgb * 0.28
		+ texture(tex, cC).rgb * 0.14;
	col = mix(col, texture(tex, cD).rgb, 0.22 + 0.16 * value_noise(w / 73.0));
	return col;
}

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	tint = COLOR;
}

void fragment() {
	vec2 w = world_pos.xz;
	vec3 grass = sample_photo(grass_tex, w);
	float nWide = value_noise(w / 280.0);
	float nMid = value_noise(rot(w, 0.66, -0.75) / 110.0);
	grass *= mix(vec3(0.78, 0.92, 0.70), vec3(0.96, 1.02, 0.78), smoothstep(0.3, 0.72, nWide));
	grass *= 0.96 + (nMid - 0.5) * 0.10;

	vec2 pA = w / 84.0;
	vec2 pB = rot(w, 0.78, -0.63) / 196.0;
	vec3 mud = texture(mud_tex, pA).rgb * 0.64 + texture(mud_tex, pB).rgb * 0.36;
	float wet = value_noise(w / 64.0);
	mud *= mix(vec3(1.18, 0.92, 0.62), vec3(0.78, 0.70, 0.58), smoothstep(0.40, 0.72, wet));
	float along = w.x * 0.35 + w.y * 0.94;
	float across = -w.x * 0.94 + w.y * 0.35;
	float rut = value_noise(vec2(across / 26.0, along / 140.0));
	mud = mix(mud, mud * vec3(0.55, 0.50, 0.44), smoothstep(0.42, 0.64, rut) * 0.62);

	vec3 stone = sample_photo(stone_tex, w) * vec3(0.78, 0.80, 0.76);
	vec3 bank = sample_photo(bank_tex, w) * vec3(0.62, 0.66, 0.58);

	float pathMask = smoothstep(0.015, 0.08, tint.r - tint.g);
	float stoneMask = smoothstep(0.36, 0.46, tint.g) * (1.0 - smoothstep(0.04, 0.12, abs(tint.r - tint.b)));
	float waterMask = smoothstep(0.06, 0.18, tint.b - tint.r);
	vec2 warped = w + vec2(value_noise(w / 70.0) - 0.5, value_noise(w.yx / 62.0) - 0.5) * 78.0;
	float fbm = value_noise(warped / 46.0) * 0.50 + value_noise(warped / 21.0) * 0.32 + value_noise(warped / 11.0) * 0.18;
	pathMask = clamp(pathMask + (fbm - 0.5) * 0.85, 0.0, 1.0);
	vec3 col = mix(grass, mud, smoothstep(0.08, 0.55, pathMask));
	float flags = smoothstep(0.48, 0.74, pathMask) * smoothstep(0.40, 0.64, value_noise(w / 38.0));
	col = mix(col, stone * vec3(0.70, 0.72, 0.68), flags * 0.42);
	col = mix(col, stone, stoneMask * 0.88);
	col = mix(col, bank, waterMask * 0.35);
	float rip = value_noise(w / 42.0);
	vec3 deep = vec3(0.07, 0.14, 0.18) + vec3(0.04, 0.06, 0.07) * (rip - 0.5);
	col = mix(col, deep, waterMask);
	col *= mix(vec3(1.0), vec3(0.62, 0.68, 0.74), smoothstep(0.32, 0.72, wet) * 0.55);
	col *= 0.90;

	ALBEDO = col;
	NORMAL_MAP = texture(grass_n, w / 92.0).rgb;
	NORMAL_MAP_DEPTH = normal_depth;
	float rough = texture(grass_r, w / 92.0).r;
	ROUGHNESS = mix(rough, 0.12, max(smoothstep(0.32, 0.72, wet), waterMask) * 0.86);
	METALLIC = 0.0;
	SPECULAR = 0.86;
}
