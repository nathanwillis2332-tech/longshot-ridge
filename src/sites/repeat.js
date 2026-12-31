// Breaks the repeat of the wall and street pictures without reading them more often. A picture of brickwork is a few square metres, so its blotches used to stand in rows on every large wall.
// Courses: every course of bricks, stones or setts takes its place in the picture from another course, cut into lengths of one picture that begin somewhere else in each course; the cuts lie in the joints, whose
// places in the pictures are measured (tools/tests/world/joints.py). Render and mud have no joints: there the picture is pulled a little this way and that, so that no two repeats look alike or stand in line.
const J = { brick: [.0059, .0557, .1055, .1553, .2051, .2588, .3027, .3701, .4258, .4795, .5312, .5850, .6406, .6865, .7402, .7939, .8457, .9014, .9551], stone: [.0098, .0898, .1865, .2812, .3896, .4980, .5791, .6660, .7510, .8359, .9248], cobble: [.0020, .1055, .2031, .3027, .4004, .5000, .5977, .6992, .7969, .9004], mud: [.0996, .2207, .3516, .4824, .6113, .7363, .8633, .9844] };
/** GLSL: rpCourse_<name>(u) for each of the pictures named. */
export const courses = (...names) => 'float rpH(highp vec2 p) { highp vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n' + names.map((k) => { const L = J[k], n = L.length; return /* glsl */`
      const float RP_${k}[${n + 1}] = float[${n + 1}](${[...L, 1 + L[0]].map((v) => v.toFixed(4)).join(', ')});
      highp vec2 rpCourse_${k}(highp vec2 u) {
        highp float f = floor(u.y - RP_${k}[0]), y = u.y - f; int i = clamp(int((y - RP_${k}[0]) * ${n}.0), 0, ${n - 1}); if (y >= RP_${k}[i + 1] && i < ${n - 1}) i++; else if (y < RP_${k}[i] && i > 0) i--;
        highp float r = f * ${n}.0 + float(i), c = floor(u.x + rpH(vec2(r, 7.0))); int j = int(rpH(vec2(r + 31.0, c)) * ${(n - .001).toFixed(3)}); float t = clamp((y - RP_${k}[i]) / (RP_${k}[i + 1] - RP_${k}[i]), 0.0, 1.0);
        return vec2(u.x + rpH(vec2(c + 57.0, r)), mix(RP_${k}[j], RP_${k}[j + 1], t)); }`; }).join('');
