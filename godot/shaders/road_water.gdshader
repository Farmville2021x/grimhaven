shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx, blend_mix, depth_draw_always;

uniform sampler2D water_n : hint_normal, filter_linear_mipmap, repeat_enable;

varying vec3 world_pos;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 w = world_pos.xz;
	float t = TIME;
	vec2 uv_a = w / 70.0 + vec2(t * 0.025, t * 0.016);
	vec2 uv_b = vec2(w.y, -w.x) / 118.0 + vec2(-t * 0.018, t * 0.021);
	vec3 n_a = texture(water_n, uv_a).rgb;
	vec3 n_b = texture(water_n, uv_b).rgb;
	NORMAL_MAP = normalize(vec3(n_a.xy + n_b.xy - 1.0, 1.0));
	NORMAL_MAP_DEPTH = 1.6;
	float fres = pow(1.0 - clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0), 3.0);
	vec3 deep = vec3(0.025, 0.055, 0.06);
	vec3 sky = vec3(0.18, 0.24, 0.28);
	ALBEDO = mix(deep, sky, fres * 0.65);
	ROUGHNESS = 0.05;
	METALLIC = 0.02;
	SPECULAR = 0.9;
	ALPHA = 0.92;
}
