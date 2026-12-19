shader_type spatial;
render_mode cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D rough_tex : filter_linear_mipmap, repeat_enable;
uniform float normal_depth = 2.15;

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

vec2 rot(vec2 p, float c, float s) {
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 w = world_pos.xz;
	// Browser kit ground samples the photo cobble at 92 / 210 / 54 world units
	// and rotates the extra taps so the flagstone grid does not stamp a repeat.
	vec2 cA = w / 92.0;
	vec2 cB = rot(w, 0.80, -0.60) / 210.0;
	vec2 cC = rot(w, -0.42, 0.91) / 54.0;
	vec2 cD = rot(w, 0.28, -0.96) / 147.0;
	vec3 cobble = texture(albedo_tex, cA).rgb * 0.58
		+ texture(albedo_tex, cB).rgb * 0.28
		+ texture(albedo_tex, cC).rgb * 0.14;
	float kWide = value_noise(w / 280.0);
	float kMid = value_noise(rot(w, 0.66, -0.75) / 110.0);
	cobble = mix(cobble, texture(albedo_tex, cD).rgb, 0.22 + 0.16 * value_noise(w / 73.0));
	cobble *= mix(vec3(0.86, 0.90, 0.96), vec3(1.04, 0.98, 0.90), smoothstep(0.3, 0.72, kWide));
	cobble *= 0.92 + (kMid - 0.5) * 0.11;
	float gritBreak = value_noise(w / 38.0);
	float stoneShift = value_noise(rot(w, 0.2, -0.98) / 51.0);
	cobble = mix(cobble, cobble * vec3(0.78, 0.74, 0.68), smoothstep(0.55, 0.82, gritBreak) * 0.35);
	cobble *= mix(vec3(0.9, 0.88, 0.84), vec3(1.08, 1.02, 0.94), smoothstep(0.28, 0.74, stoneShift));
	float wet = value_noise(w / 64.0);
	float wetStone = smoothstep(0.4, 0.72, wet);
	cobble *= mix(vec3(1.0), vec3(0.78, 0.82, 0.88), wetStone * 0.45);

	ALBEDO = cobble;
	NORMAL_MAP = texture(normal_tex, cA).rgb;
	NORMAL_MAP_DEPTH = normal_depth;
	float rough = texture(rough_tex, cA).r;
	ROUGHNESS = mix(rough, 0.24, wetStone * 0.72);
	METALLIC = 0.0;
	SPECULAR = 0.55;
}
