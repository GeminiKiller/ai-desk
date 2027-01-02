// Draws the office with WebGL2: a depth pass for soft corner shadows, a shadow map for the sun that
// falls through the breeze blocks, then the lit scene. There is no 3D library here.

import { INSTANCE_FLOATS } from './world.js';

// Parts from world/parts.blood: the roof only casts shadows, and glass is drawn over the rest.
const PART_ROOF = 1;
const GLASS = new Set([42, 44, 46, 59]);
// The pictures on the screens, which web/screens.js paints: four across and five down. The first
// one in the last row is the page of the calendar.
export const SHOT = { w: 512, h: 320, across: 4, down: 5 };

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aInk;
layout(location=3) in vec3 iX;
layout(location=4) in vec3 iY;
layout(location=5) in vec3 iZ;
layout(location=6) in vec3 iW;
layout(location=7) in vec4 iTint;
uniform mat4 uClip;
uniform float uTime;
out vec3 vPos;
out vec3 vNrm;
out vec3 vLocal;
flat out vec3 vInk;
flat out int vMat;
flat out float vExtra;
void main() {
  vec3 p = iX * aPos.x + iY * aPos.y + iZ * aPos.z + iW;
  vec3 n = iX / max(dot(iX, iX), 1e-9) * aNrm.x + iY / max(dot(iY, iY), 1e-9) * aNrm.y + iZ / max(dot(iZ, iZ), 1e-9) * aNrm.z;
  vMat = int(aInk.a * 255.0 + 0.5);
  if (vMat == 6) {
    float sway = max(p.y - 0.35, 0.0) * 0.022;
    p.x += sin(uTime * 1.1 + p.z * 2.3 + p.y) * sway;
    p.z += cos(uTime * 0.9 + p.x * 2.1) * sway * 0.6;
  }
  vPos = p;
  vNrm = n;
  vLocal = aPos;
  vInk = pow(aInk.rgb, vec3(2.2)) * pow(iTint.rgb, vec3(2.2));
  vExtra = iTint.a;
  gl_Position = uClip * vec4(p, 1.0);
}`;

const DEPTH = `#version 300 es
precision mediump float;
void main() {}`;

const QUAD = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.9999, 1.0);
}`;

const SKY = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uFar, uNear;
out vec4 outColor;
vec3 tone(vec3 x) { x *= 0.86; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = mix(uNear, uFar, smoothstep(-0.05, 1.05, vUv.y + (vUv.x - 0.5) * 0.25));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  outColor = vec4(pow(tone(c), vec3(1.0 / 2.2)) + grain / 200.0, 1.0);
}`;

// Ambient occlusion from the depth buffer: how much of the space just above each point is blocked.
const AO = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uDepth;
uniform mat4 uInv;
uniform mat4 uClip;
out vec4 outColor;
vec3 at(vec2 uv) {
  vec4 p = uInv * vec4(vec3(uv, texture(uDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
void main() {
  float d = texture(uDepth, vUv).r;
  if (d >= 1.0) { outColor = vec4(1.0); return; }
  vec2 px = 1.0 / vec2(textureSize(uDepth, 0));
  vec3 p = at(vUv);
  vec3 r = at(vUv + vec2(px.x, 0.0)) - p, l = p - at(vUv - vec2(px.x, 0.0));
  vec3 u = at(vUv + vec2(0.0, px.y)) - p, b = p - at(vUv - vec2(0.0, px.y));
  vec3 n = normalize(cross(dot(r, r) < dot(l, l) ? r : l, dot(u, u) < dot(b, b) ? u : b));
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0)));
  vec3 s = cross(n, t);
  float hit = 0.0;
  const int N = 14;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + 0.5) / float(N);
    float a = spin + float(i) * 2.3999632;
    float up = sqrt(1.0 - f * 0.92), out_ = sqrt(f * 0.92);
    vec3 dir = t * cos(a) * out_ + s * sin(a) * out_ + n * up;
    float len = mix(0.03, 0.42, f * f * 0.75 + 0.25 * fract(f * 7.0 + spin));
    vec3 q = p + n * 0.008 + dir * len;
    vec4 c = uClip * vec4(q, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    vec3 seen = at(uv);
    vec3 v = seen - p;
    float block = dot(n, v) / (length(v) + 0.02);
    hit += step(length(v), len * 1.9) * clamp(block - 0.06, 0.0, 1.0);
  }
  outColor = vec4(pow(clamp(1.0 - hit / float(N) * 1.55, 0.0, 1.0), 1.15));
}`;

const BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uAo;
uniform sampler2D uDepth;
uniform vec2 uNearFar;
out vec4 outColor;
float line(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
void main() {
  vec2 px = 1.0 / vec2(textureSize(uAo, 0));
  float here = line(texture(uDepth, vUv).r), sum = 0.0, w = 0.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 uv = vUv + vec2(x, y) * px;
    float k = exp(-abs(line(texture(uDepth, uv).r) - here) * 9.0);
    sum += texture(uAo, uv).r * k;
    w += k;
  }
  outColor = vec4(sum / w);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vPos;
in vec3 vNrm;
in vec3 vLocal;
flat in vec3 vInk;
flat in int vMat;
flat in float vExtra;
uniform sampler2DShadow uShadow;
uniform sampler2D uAo;
uniform sampler2D uScreens;
uniform mat4 uLight;
uniform vec3 uEye, uSunDir, uSun, uSky, uGround;
uniform float uLamps, uTime;
uniform vec2 uSize;
uniform vec4 uLampAt[10];
uniform vec3 uLampRgb[10];
uniform float uGlowAt[12];
uniform vec3 uGlowPos[12];
out vec4 outColor;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Stone chips set in cement, each a flat-sided cell with a colour of its own.
vec3 terrazzo(vec2 p, vec3 base, float sharp) {
  vec3 c = base * (0.97 + 0.05 * noise(p * 1.7));
  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 11.0 : 25.0;
    vec2 g = p * size + float(layer) * 17.3, id = floor(g);
    float best = 9.0;
    vec2 cell = id;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = id + vec2(x, y);
      vec2 q = g - o - 0.15 - 0.7 * vec2(hash(o), hash(o + 7.7));
      float a = hash(o + 3.1) * 6.28;
      q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
      float d = max(abs(q.x) * (1.0 + hash(o + 1.7)), max(abs(q.y), abs(q.x + q.y) * 0.8));
      if (d < best) { best = d; cell = o; }
    }
    float r = 0.10 + 0.24 * hash(cell + 9.2);
    float edge = fwidth(best) + 0.01;
    float k = hash(cell + 5.5);
    vec3 chip = k < 0.30 ? vec3(0.055, 0.21, 0.155) : k < 0.50 ? vec3(0.60, 0.13, 0.065) : k < 0.72 ? vec3(0.70, 0.47, 0.13) : k < 0.86 ? vec3(0.10, 0.115, 0.12) : vec3(0.88, 0.85, 0.78);
    c = mix(c, chip, (1.0 - smoothstep(r - edge, r + edge, best)) * sharp * 0.80);
  }
  return c;
}

float sunlight(vec3 p, vec3 n, float ndl) {
  vec3 q = p + n * (0.012 + 0.02 * (1.0 - ndl));
  vec4 c = uLight * vec4(q, 1.0);
  vec3 s = c.xyz * 0.5 + 0.5;
  if (any(lessThan(s, vec3(0.0))) || any(greaterThan(s, vec3(1.0)))) return 1.0;
  s.z -= 0.0007;
  vec2 px = 1.0 / vec2(textureSize(uShadow, 0));
  float sum = 0.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  for (int i = 0; i < 8; i++) {
    float a = turn + float(i) * 2.3999632, r = sqrt((float(i) + 0.5) / 8.0) * 2.4;
    sum += texture(uShadow, vec3(s.xy + vec2(cos(a), sin(a)) * r * px, s.z));
  }
  return sum / 8.0;
}

vec3 tone(vec3 x) { x *= 0.86; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

// One of the painted pictures. uv runs from its lower left corner, and dx and dy say how fast.
vec3 shot(float id, vec2 uv, vec2 dx, vec2 dy) {
  vec2 cell = vec2(mod(id, 4.0), floor(id / 4.0)), q = clamp(uv, 0.004, 0.996), k = vec2(0.25, -0.2);
  return pow(textureGrad(uScreens, (cell + vec2(q.x, 1.0 - q.y)) * vec2(0.25, 0.2), dx * k, dy * k).rgb, vec3(2.2));
}

// A laptop's screen, with a lit badge on the back of its lid.
vec3 screen(vec3 l, vec2 dx, vec2 dy, float extra) {
  float id = floor(extra / 2.0), on = extra - id * 2.0;
  // The lid leans back by 0.3 and its hinge is 0.014 up, as laptop_lid in world/parts.blood has it.
  const float s = 0.29552, c = 0.95534;
  l.y -= 0.014;
  if (l.z * c - l.y * s > 0.0) return vec3(0.75, 0.88, 0.84) * (0.12 + 0.75 * on);
  vec2 size = vec2(-0.316, 0.201 * c);
  return shot(id, vec2((l.x - 0.158) / size.x, (l.y * c + l.z * s - 0.012) / 0.201), dx / size, dy / size) * (0.35 + 0.65 * on);
}

// A flat picture on the wall. Number 14 is the band of moving words: four strips of the last two
// pictures, one after the other.
vec3 panel(vec2 l, vec2 dx, vec2 dy, float extra) {
  float id = floor(extra / 2.0), on = extra - id * 2.0;
  vec2 uv = l + 0.5;
  if (id < 13.5) return shot(id, uv, dx, dy) * (0.35 + 0.65 * on);
  vec2 part = pow(vInk.rg, vec2(1.0 / 2.2));
  float x = fract(part.x + uv.x * part.y + uTime * 0.012) * 4.0, strip = floor(x);
  vec2 q = vec2(0.5 + fract(x) * 0.5, 0.6 + (strip + 1.0 - clamp(uv.y, 0.04, 0.96)) * 0.05);
  vec3 c = pow(textureGrad(uScreens, q, vec2(dx.x * part.y * 2.0, dx.y * 0.05), vec2(dy.x * part.y * 2.0, dy.y * 0.05)).rgb, vec3(2.2));
  return c * 1.5 + vec3(0.004, 0.012, 0.012);
}

void main() {
  vec3 n = normalize(gl_FrontFacing ? vNrm : -vNrm);
  vec3 v = normalize(uEye - vPos);
  float dist = length(uEye - vPos);
  vec3 base = vInk;
  vec2 dx = dFdx(vLocal.xy), dy = dFdy(vLocal.xy);
  float gloss = 0.04, shine = 30.0, wrap = 0.0;
  vec3 glow = vec3(0.0);

  if (vMat == 1) { gloss = 0.35; shine = 70.0; }
  else if (vMat == 2) {
    base = terrazzo(abs(n.y) > 0.5 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y), base, 1.0 - smoothstep(22.0, 60.0, dist) * 0.45);
    // Brass strips between the poured panels.
    vec2 g = abs(fract((vPos.xz + vec2(0.0, 0.5)) / 2.5) - 0.5) * 2.5;
    float strip = min(1.25 - g.x, 1.25 - g.y);
    base = mix(base, vec3(0.50, 0.36, 0.13), (1.0 - smoothstep(0.005, 0.005 + fwidth(strip) * 1.2, strip)) * 0.75 * step(0.5, n.y));
    gloss = 0.22; shine = 90.0;
  }
  else if (vMat == 3) {
    vec3 q = vPos;
    float along = abs(n.x) > 0.7 ? q.z : q.x, across = abs(n.y) > 0.6 ? q.z : q.y;
    float g = noise(vec2(along * 1.6, across * 26.0)) * 0.6 + noise(vec2(along * 5.0, across * 90.0)) * 0.4;
    base *= 0.74 + 0.46 * g;
    gloss = 0.12; shine = 40.0;
  }
  else if (vMat == 5) { base *= 0.92 + 0.14 * noise(vLocal.xy * 160.0 + vLocal.z * 90.0); wrap = 0.18; gloss = 0.0; }
  else if (vMat == 6) { wrap = 0.35; gloss = 0.14; }
  else if (vMat == 8) { wrap = 0.28; gloss = 0.05; shine = 16.0; }
  else if (vMat == 9) {
    vec2 w = abs(n.y) > 0.6 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y);
    vec2 g = w * 46.0;
    float over = mod(floor(g.x) + floor(g.y), 2.0);
    vec2 f = abs(fract(g) - 0.5);
    float fade = 1.0 - smoothstep(9.0, 26.0, dist);
    base *= mix(0.90, 0.70 + 0.42 * (over > 0.5 ? 1.0 - f.y * 1.3 : 1.0 - f.x * 1.3), fade);
    wrap = 0.1; gloss = 0.03;
  }
  else if (vMat == 12) {
    // Floorboards, each with a grain and a shade of its own, laid half over the next.
    vec2 g = vec2(vPos.x / 1.9, vPos.z / 0.17);
    float row = floor(g.y);
    g.x += hash(vec2(row, 3.7));
    float board = floor(g.x), tint = hash(vec2(board, row));
    vec2 f = fract(g), w = fwidth(g) + vec2(0.0015, 0.018);
    float gap = min(smoothstep(0.0, w.x, f.x), smoothstep(0.0, w.y, f.y)) * min(smoothstep(0.0, w.x, 1.0 - f.x), smoothstep(0.0, w.y, 1.0 - f.y));
    float grain = noise(vec2(vPos.x * 2.2 + tint * 40.0, vPos.z * 38.0)) * 0.65 + noise(vec2(vPos.x * 9.0, vPos.z * 120.0 + tint * 9.0)) * 0.35;
    base *= (0.80 + 0.24 * tint) * (0.84 + 0.26 * grain) * mix(0.55, 1.0, gap);
    gloss = 0.16; shine = 60.0;
  }
  else if (vMat == 13) {
    // Bricks in half-steps with pale mortar between them.
    vec2 q = abs(n.y) > 0.6 ? vPos.xz : vec2(abs(n.x) > 0.6 ? vPos.z : vPos.x, vPos.y);
    vec2 g = q / vec2(0.24, 0.08);
    float row = floor(g.y);
    g.x += 0.5 * mod(row, 2.0);
    float tint = hash(vec2(floor(g.x), row) + 0.5);
    vec2 f = abs(fract(g) - 0.5), w = fwidth(g);
    float joint = max(smoothstep(0.462 - w.x, 0.470, f.x), smoothstep(0.40 - w.y, 0.425, f.y));
    joint *= 1.0 - smoothstep(18.0, 60.0, dist) * 0.5;
    base *= 0.66 + 0.62 * tint;
    base = mix(base, base.grb * 0.9, 0.16 * hash(vec2(row, floor(g.x)) + 7.0));
    base = mix(base * (0.88 + 0.22 * noise(q * 60.0)), vec3(0.50, 0.44, 0.38), joint * 0.62);
    gloss = 0.02;
  }
  else if (vMat == 14) {
    // Poured concrete: clouds, small pits, and a joint every two and a half metres.
    vec2 q = abs(n.y) > 0.6 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y);
    base *= 0.76 + 0.26 * noise(q * 0.9) + 0.16 * noise(q * 3.7) + 0.06 * noise(q * 40.0);
    vec2 g = abs(fract(q / 2.5) - 0.5) * 2.5;
    float joint = min(1.25 - g.x, 1.25 - g.y);
    base *= mix(1.0, 0.62, (1.0 - smoothstep(0.004, 0.004 + fwidth(joint) * 1.2, joint)) * step(0.5, n.y));
    gloss = 0.20; shine = 45.0;
  }
  else if (vMat == 15) {
    base *= 0.94 + 0.08 * noise(vPos.xy * 34.0 + vPos.z * 21.0);
    glow = base * (uSun * 0.105 + uSky * 0.16 + vec3(1.0, 0.72, 0.42) * uLamps * 0.42);
    wrap = 0.3; gloss = 0.0;
  }
  else if (vMat == 16) {
    vec2 q = vPos.xz + vec2(0.0, 0.25), g = abs(fract(q / 1.25) - 0.5) * 1.25, w = fwidth(q) * 1.3;
    vec2 near = vec2(0.625) - g;
    float line = max(1.0 - smoothstep(0.006, 0.010 + w.x, near.x), 1.0 - smoothstep(0.006, 0.010 + w.y, near.y));
    float halo = exp(-min(near.x, near.y) * 16.0);
    vec3 tint = mix(vec3(0.10, 0.42, 1.0), vec3(1.0, 0.12, 0.55), smoothstep(-6.5, 6.5, vPos.x * 0.7 + vPos.z));
    glow = tint * (line * 0.26 + halo * 0.04) * step(0.5, n.y);
    gloss = 0.45; shine = 60.0;
  }
  else if (vMat == 4) glow = vInk * (vExtra < 0.0 ? 0.03 : vExtra > 0.0 ? 0.35 + vExtra * 1.9 : 0.25 + uLamps * 3.4);
  else if (vMat == 7) { glow = screen(vLocal, dx, dy, vExtra) * 1.35; base = vec3(0.01); gloss = 0.3; }
  else if (vMat == 11 && vExtra > 32.0) { base = shot(floor(vExtra / 2.0), vLocal.xy + 0.5, dx, dy); gloss = 0.05; }
  else if (vMat == 11) { glow = panel(vLocal.xy, dx, dy, vExtra) * 1.35; base = vec3(0.01); gloss = 0.12; }

  float ao = texture(uAo, gl_FragCoord.xy / uSize).r;
  float ndl = dot(n, uSunDir);
  float lit = clamp((ndl + wrap) / (1.0 + wrap), 0.0, 1.0);
  float sun = lit > 0.0 ? lit * sunlight(vPos, n, max(ndl, 0.0)) : 0.0;

  vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
  // Daylight comes in from the open sides and the breeze blocks, so the middle is a touch darker.
  amb *= 0.80 + 0.20 * smoothstep(0.0, 9.0, length(vPos.xz));
  // Sun on a warm floor throws colour back up.
  amb += uSun * vec3(0.060, 0.045, 0.030) * (0.75 - 0.45 * n.y) * 0.55;
  vec3 light = amb * ao + uSun * sun;
  vec3 h = normalize(uSunDir + v);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 spec = uSun * sun * gloss * pow(max(dot(n, h), 0.0), shine) * 1.6 + uSky * gloss * (0.10 + 1.2 * fres) * ao;

  for (int i = 0; i < 10; i++) {
    if (uLampAt[i].w <= 0.0) continue;
    vec3 to = uLampAt[i].xyz - vPos;
    float d2 = dot(to, to);
    vec3 dir = to * inversesqrt(d2);
    float down = smoothstep(-0.25, 0.75, dir.y);
    float k = uLampAt[i].w * uLamps * down / (0.55 + d2);
    light += uLampRgb[i] * k * clamp((dot(n, dir) + wrap) / (1.0 + wrap), 0.0, 1.0) * mix(1.0, ao, 0.7);
    spec += uLampRgb[i] * k * gloss * pow(max(dot(n, normalize(dir + v)), 0.0), shine);
  }
  // A lit laptop catches the face behind it.
  for (int i = 0; i < 12; i++) {
    if (uGlowAt[i] < 0.02) continue;
    vec3 to = uGlowPos[i] - vPos;
    float d2 = dot(to, to);
    if (d2 > 1.7) continue;
    light += vec3(0.42, 0.80, 0.72) * uGlowAt[i] * (0.05 + 0.10 * uLamps) / (0.10 + d2) * max(dot(n, to * inversesqrt(d2)), 0.0);
  }

  vec3 c = base * light + spec + glow;
  if (vMat == 5) c += base * uSky * fres * 0.5;
  float alpha = 1.0;
  if (vMat == 10) {
    // Clear glass with a frosted band near the floor, brighter where you look along it.
    float frost = 1.0 - smoothstep(0.78, 0.80, vLocal.y);
    vec2 g = fract(vec2(vPos.x + vPos.z, vPos.y) * 9.0) - 0.5;
    frost *= 0.55 + 0.45 * smoothstep(0.34, 0.38, max(abs(g.x), abs(g.y)));
    c = mix(uSky * 0.9 + uSun * sun * 0.10, vInk * (amb + uSun * sun * 0.4) + uLampRgb[0] * uLamps * 0.05, frost);
    alpha = clamp(0.06 + 0.30 * frost + 0.55 * fres, 0.0, 0.8);
  }
  c = pow(tone(c), vec3(1.0 / 2.2));
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(c, alpha);
}`;

// How many lamps the world sends along with each frame.
const LAMPS = 10;

const NO_GLOW = { level: new Float32Array(12), at: new Float32Array(36) };

export class Renderer {
  // `size` is for a picture that is not on the page: that many pixels, both ways.
  constructor(canvas, world, size = 0) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This browser cannot draw 3D (WebGL 2 is off or missing).');
    this.gl = gl;
    this.canvas = canvas;
    this.world = world;
    this.size = size;
    this.detail = matchMedia('(pointer: coarse)').matches ? 0.75 : 1;
    this.slow = 0;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.#setup(); this.lost = false; });
    this.#setup();
  }

  #setup() {
    const gl = this.gl;
    this.main = this.#program(VERT, FRAG);
    this.depth = this.#program(VERT, DEPTH);
    this.sky = this.#program(QUAD, SKY);
    this.aoPass = this.#program(QUAD, AO);
    this.blur = this.#program(QUAD, BLUR);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.verts = gl.createBuffer();
    this.index = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.verts);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 28, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.index);
    this.inst = gl.createBuffer();
    for (let i = 3; i < 8; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    this.empty = gl.createVertexArray();
    this.fetch();

    this.shadowSize = Math.min(this.size || this.detail < 1 ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.shadowTex = this.#depthTexture(this.shadowSize, this.shadowSize, true);
    this.shadowFbo = this.#target(null, this.shadowTex);
    this.w = this.h = 0;

    // Dark until something is painted.
    this.shots = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shots);
    const side = this.size ? [1, 1] : [SHOT.w * SHOT.across, SHOT.h * SHOT.down];
    gl.texStorage2D(gl.TEXTURE_2D, this.size ? 1 : 1 + Math.floor(Math.log2(side[0])), gl.RGBA8, ...side);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, this.size ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp && !this.size) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    this.painted?.();
  }

  // Takes over the shapes, at the start and after the office has got another look.
  fetch() {
    if (this.lost) return;
    const gl = this.gl, mesh = this.world.mesh();
    this.spans = mesh.spans;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.verts);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  // Puts new pictures on the screens: a list of [number, canvas].
  show(pictures) {
    if (this.lost || !pictures.length) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.shots);
    for (const [n, c] of pictures) gl.texSubImage2D(gl.TEXTURE_2D, 0, n % SHOT.across * SHOT.w, Math.floor(n / SHOT.across) * SHOT.h, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  #program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const at = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }

  #depthTexture(w, h, compare) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, compare ? gl.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT32F, w, h);
    const f = compare ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    return t;
  }

  #colorTexture(w, h) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  #target(color, depth) {
    const gl = this.gl, f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    else gl.drawBuffers([gl.NONE]);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return f;
  }

  #resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2) * this.detail;
    const w = this.size || Math.max(2, Math.round(this.canvas.clientWidth * dpr)), h = this.size || Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (w === this.w && h === this.h) return;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    const gl = this.gl;
    for (const t of this.screenTex ?? []) gl.deleteTexture(t);
    for (const f of this.screenFbo ?? []) gl.deleteFramebuffer(f);
    const aw = this.aw = Math.ceil(w / 2), ah = this.ah = Math.ceil(h / 2);
    const depth = this.#depthTexture(aw, ah, false), a = this.#colorTexture(aw, ah), b = this.#colorTexture(aw, ah);
    this.screenTex = [depth, a, b];
    this.screenFbo = [this.#target(null, depth), this.#target(a, null), this.#target(b, null)];
  }

  get aspect() { return this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight); }

  // `what` is shadows for everything that blocks the sun, solid for what you see, or glass.
  #scene(what) {
    const gl = this.gl, counts = this.counts;
    let first = 0;
    for (let part = 0; part < counts.length; part++) {
      const n = counts[part];
      if (n && (GLASS.has(part) ? what === 'glass' : what === 'shadows' || (what === 'solid' && part !== PART_ROOF))) {
        const at = first * INSTANCE_FLOATS * 4;
        gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 64, at);
        gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 64, at + 12);
        gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 64, at + 24);
        gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 64, at + 36);
        gl.vertexAttribPointer(7, 4, gl.FLOAT, false, 64, at + 48);
        gl.drawElementsInstanced(gl.TRIANGLES, this.spans[part * 2 + 1], gl.UNSIGNED_INT, this.spans[part * 2] * 4, n);
      }
      first += n;
    }
  }

  #fullscreen() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  draw(glows) {
    if (this.lost) return;
    const gl = this.gl;
    this.#resize();
    const s = this.world.scene.slice();
    this.counts = this.world.counts.slice();
    const clip = s.subarray(0, 16), light = s.subarray(16, 32), time = s[54], dist = s[55];

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    gl.bufferData(gl.ARRAY_BUFFER, this.world.instances, gl.STREAM_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    gl.useProgram(this.depth.p);
    gl.uniform1f(this.depth.at.uTime, time);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.depth.at.uClip, false, light);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.#scene('shadows');
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.screenFbo[0]);
    gl.viewport(0, 0, this.aw, this.ah);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(this.depth.at.uClip, false, clip);
    this.#scene('solid');

    gl.bindVertexArray(this.empty);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.aoPass.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.screenFbo[1]);
    this.#bind(0, this.screenTex[0], this.aoPass.at.uDepth);
    gl.uniformMatrix4fv(this.aoPass.at.uClip, false, clip);
    gl.uniformMatrix4fv(this.aoPass.at.uInv, false, invert(clip));
    this.#fullscreen();
    gl.useProgram(this.blur.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.screenFbo[2]);
    this.#bind(0, this.screenTex[1], this.blur.at.uAo);
    this.#bind(1, this.screenTex[0], this.blur.at.uDepth);
    gl.uniform2f(this.blur.at.uNearFar, Math.max(0.2, dist * 0.08), dist + 60);
    this.#fullscreen();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.sky.p);
    gl.uniform3fv(this.sky.at.uFar, s.subarray(47, 50));
    gl.uniform3fv(this.sky.at.uNear, s.subarray(50, 53));
    this.#fullscreen();

    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    const m = this.main.at;
    gl.useProgram(this.main.p);
    gl.uniformMatrix4fv(m.uClip, false, clip);
    gl.uniformMatrix4fv(m.uLight, false, light);
    gl.uniform3fv(m.uEye, s.subarray(32, 35));
    gl.uniform3fv(m.uSunDir, s.subarray(35, 38));
    gl.uniform3fv(m.uSun, s.subarray(38, 41));
    gl.uniform3fv(m.uSky, s.subarray(41, 44));
    gl.uniform3fv(m.uGround, s.subarray(44, 47));
    gl.uniform1f(m.uLamps, s[53]);
    gl.uniform1f(m.uTime, time);
    gl.uniform2f(m.uSize, this.w, this.h);
    const at = [], rgb = [];
    for (let i = 0; i < LAMPS; i++) { const k = 56 + i * 7; at.push(...s.subarray(k, k + 4)); rgb.push(...s.subarray(k + 4, k + 7)); }
    gl.uniform4fv(m.uLampAt, at);
    gl.uniform3fv(m.uLampRgb, rgb);
    gl.uniform1fv(m.uGlowAt, glows.level);
    gl.uniform3fv(m.uGlowPos, glows.at);
    this.#bind(0, this.shadowTex, m.uShadow);
    this.#bind(1, this.screenTex[2], m.uAo);
    this.#bind(4, this.shots, m.uScreens);
    this.#scene('solid');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.#scene('glass');
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  // Draws one person and copies the middle of the picture to a small canvas.
  portrait(to, look, backdrop, options) { this.#still(to, (o) => this.world.portrait(look, backdrop, { ...options, ...o })); }

  // The same for one kind of thing or pet, as `still` in web/world.js has them.
  still(to, what, options) { this.#still(to, (o) => this.world.still(what, { ...options, ...o })); }

  #still(to, fill) {
    this.#resize();
    const shape = to.width / to.height, h = Math.min(this.h, this.w / shape), w = h * shape;
    fill({ part: h / this.h, aspect: this.w / this.h });
    this.draw(NO_GLOW);
    // Safari (27.2 on a Mac) now and then stands still for 15 seconds when a WebGL canvas is drawn on
    // another canvas. So the picture is read out first. It comes upside down.
    const gl = this.gl, page = this.page ??= new ImageData(this.w, this.h), flat = this.flat ??= document.createElement('canvas');
    gl.readPixels(0, 0, this.w, this.h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(page.data.buffer));
    if (flat.width !== this.w || flat.height !== this.h) { flat.width = this.w; flat.height = this.h; }
    flat.getContext('2d').putImageData(page, 0, 0);
    const g = to.getContext('2d');
    g.setTransform(1, 0, 0, -1, 0, to.height);
    g.drawImage(flat, (this.w - w) / 2, (this.h - h) / 2, w, h, 0, 0, to.width, to.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Shows one person in `box` itself, so that nothing has to be copied with every picture. The
  // canvas is square, and the style sheet cuts off the sides.
  live(box, look, backdrop, options) {
    this.#resize();
    this.world.portrait(look, backdrop, { ...options, part: 1, aspect: this.w / this.h });
    if (this.canvas.parentNode !== box) box.replaceChildren(this.canvas);
    this.draw(NO_GLOW);
  }

  #bind(unit, tex, at) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(at, unit);
  }

  // Lowers the resolution when the machine cannot keep up, so the office stays smooth.
  pace(ms) {
    this.slow = ms > 30 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 45 && this.detail > 0.5) { this.detail = Math.max(0.5, this.detail - 0.25); this.slow = 0; }
  }
}

function invert(m) {
  const o = new Float32Array(16), a = Array.from(m), inv = [];
  const s = (i, j, k) => a[i] * a[j] * a[k];
  inv[0] = s(5,10,15)-s(5,11,14)-s(9,6,15)+s(9,7,14)+s(13,6,11)-s(13,7,10);
  inv[4] = -s(4,10,15)+s(4,11,14)+s(8,6,15)-s(8,7,14)-s(12,6,11)+s(12,7,10);
  inv[8] = s(4,9,15)-s(4,11,13)-s(8,5,15)+s(8,7,13)+s(12,5,11)-s(12,7,9);
  inv[12] = -s(4,9,14)+s(4,10,13)+s(8,5,14)-s(8,6,13)-s(12,5,10)+s(12,6,9);
  inv[1] = -s(1,10,15)+s(1,11,14)+s(9,2,15)-s(9,3,14)-s(13,2,11)+s(13,3,10);
  inv[5] = s(0,10,15)-s(0,11,14)-s(8,2,15)+s(8,3,14)+s(12,2,11)-s(12,3,10);
  inv[9] = -s(0,9,15)+s(0,11,13)+s(8,1,15)-s(8,3,13)-s(12,1,11)+s(12,3,9);
  inv[13] = s(0,9,14)-s(0,10,13)-s(8,1,14)+s(8,2,13)+s(12,1,10)-s(12,2,9);
  inv[2] = s(1,6,15)-s(1,7,14)-s(5,2,15)+s(5,3,14)+s(13,2,7)-s(13,3,6);
  inv[6] = -s(0,6,15)+s(0,7,14)+s(4,2,15)-s(4,3,14)-s(12,2,7)+s(12,3,6);
  inv[10] = s(0,5,15)-s(0,7,13)-s(4,1,15)+s(4,3,13)+s(12,1,7)-s(12,3,5);
  inv[14] = -s(0,5,14)+s(0,6,13)+s(4,1,14)-s(4,2,13)-s(12,1,6)+s(12,2,5);
  inv[3] = -s(1,6,11)+s(1,7,10)+s(5,2,11)-s(5,3,10)-s(9,2,7)+s(9,3,6);
  inv[7] = s(0,6,11)-s(0,7,10)-s(4,2,11)+s(4,3,10)+s(8,2,7)-s(8,3,6);
  inv[11] = -s(0,5,11)+s(0,7,9)+s(4,1,11)-s(4,3,9)-s(8,1,7)+s(8,3,5);
  inv[15] = s(0,5,10)-s(0,6,9)-s(4,1,10)+s(4,2,9)+s(8,1,6)-s(8,2,5);
  const det = a[0]*inv[0] + a[1]*inv[4] + a[2]*inv[8] + a[3]*inv[12];
  for (let i = 0; i < 16; i++) o[i] = inv[i] / det;
  return o;
}
