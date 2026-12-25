'use strict';
/* ---------- WebGL ---------- */
const glc = $('gl'),
  gl = glc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const RASTER = `float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float bayer(){vec2 g=mod(gl_FragCoord.xy,4.);return b2(.5*g)*.25+b2(g);}
vec3 stufen(vec3 k){return floor(clamp(k,0.,1.)*31.+bayer()*.95)/31.;}`;
/* Landschaft, Sprites und Effekte. o verschiebt Sprites in der Bildebene */
const VS = `attribute vec3 p;attribute vec2 t;attribute vec4 c;attribute vec2 o;uniform mat4 V,M;uniform vec3 R;varying vec2 T;varying vec4 C;varying float D;varying vec3 P;
void main(){vec4 w=M*vec4(p,1.);w.xyz+=R*o.x;w.y+=o.y;P=w.xyz;gl_Position=V*w;T=t;C=c;D=gl_Position.w;}`;
/* 32 Stufen je Farbkanal mit feinem Raster, wie bei den 15-Bit-Farben der 32-Bit-Konsolen.
   B = 1 zeichnet echt durchscheinend. L.w > 0 schaltet nachts den Lichtkegel des Spielers ein */
const FS = `precision highp float;uniform sampler2D S;uniform vec4 F,L;uniform vec3 N,H;uniform vec2 G;uniform float B;varying vec2 T;varying vec4 C;varying float D;varying vec3 P;
${RASTER}
void main(){vec4 q=texture2D(S,T);float a=q.a*C.a;if(B>.5){if(a<.02)discard;}else if(q.a<.5)discard;
vec3 k=q.rgb*C.rgb,n=N;if(L.w>0.){vec3 d=P-L.xyz;float l=length(d);d/=l;float s=dot(d,H);n=mix(n,vec3(1.1,1.03,.88),(smoothstep(.8,.97,s)*.85+smoothstep(.95,1.,s)*.25)*smoothstep(75.,8.,l));}
k=mix(k*n,F.rgb,smoothstep(G.x,G.y,D)*F.a);gl_FragColor=B>.5?vec4(k,a):vec4(stufen(k),1.);}`;
/* Autos: Licht je Pixel, dazu eine gemalte Spiegelung von Himmel, Horizont und Boden im Lack.
   c = Normale + Glanz, o = Eigenschatten + Leuchtart */
const CVS = `attribute vec3 p;attribute vec2 t;attribute vec4 c;attribute vec2 o;uniform mat4 V,M;varying vec2 T;varying vec4 C;varying vec2 O;varying vec3 P;varying float D;
void main(){vec4 w=M*vec4(p,1.);P=w.xyz;gl_Position=V*w;T=t;C=vec4(mat3(M[0].xyz,M[1].xyz,M[2].xyz)*c.xyz,c.w);O=o;D=gl_Position.w;}`;
const CFS = `precision highp float;uniform sampler2D S;uniform vec4 F;uniform vec2 G,Z;uniform vec3 E,SD,SC,AC,E0,E1,E2;varying vec2 T;varying vec4 C;varying vec2 O;varying vec3 P;varying float D;
${RASTER}
void main(){vec3 n=normalize(C.xyz),v=normalize(P-E),r=reflect(v,n),x=texture2D(S,T).rgb;
vec3 k=x*(AC*(.72+.34*n.y)+SC*max(dot(n,SD),0.))*O.x;
vec3 e=r.y<0.?mix(E0,E0*1.35,smoothstep(-.5,-.05,r.y)):mix(E1,E2,smoothstep(.02,.6,r.y));
k=mix(k,e,C.w*(.16+.84*pow(1.-max(-dot(v,n),0.),3.))*O.x)+SC*pow(max(dot(r,SD),0.),36.)*C.w*.9;
if(O.y>1.5)k=mix(k,vec3(1.,.97,.82),Z.y);else if(O.y>.5)k=mix(k*1.25+vec3(.12,0.,0.),vec3(1.,.24,.16),Z.x);
gl_FragColor=vec4(stufen(mix(k,F.rgb,smoothstep(G.x,G.y,D)*F.a)),1.);}`;
let U = {},
  prog,
  CU = {},
  carProg;
const FL = 11,
  W3 = [1, 1, 1];
function program(vs, fs, names) {
  const pr = gl.createProgram(),
    u = {};
  for (const [ty, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const s = gl.createShader(ty);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(pr, s);
  }
  ['p', 't', 'c', 'o'].forEach((a, i) => gl.bindAttribLocation(pr, i, a));
  gl.linkProgram(pr);
  for (const n of names) u[n] = gl.getUniformLocation(pr, n);
  return [pr, u];
}
function initGL() {
  [prog, U] = program(VS, FS, ['V', 'M', 'R', 'S', 'F', 'G', 'B', 'N', 'L', 'H']);
  [carProg, CU] = program(CVS, CFS, ['V', 'M', 'S', 'F', 'G', 'Z', 'E', 'SD', 'SC', 'AC', 'E0', 'E1', 'E2']);
  bound = null;
  use(prog, U);
  for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
}
let bound = null;
function use(p, u) {
  if (bound !== u) gl.useProgram(p);
  bound = u;
}
const mesh = (data, usage) => {
  const m = { b: gl.createBuffer(), n: 0 };
  if (data) fill(m, data, usage || gl.STATIC_DRAW);
  return m;
};
let scratch = new Float32Array(FL * 6 * 512);
function fill(m, data, usage) {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  if (usage === gl.DYNAMIC_DRAW) {
    /* jedes Bild derselbe Speicher, damit im Rennen keine Aufräumpausen entstehen */
    if (scratch.length < data.length) scratch = new Float32Array(data.length * 1.5);
    scratch.set(data);
    gl.bufferData(gl.ARRAY_BUFFER, scratch.subarray(0, data.length), usage);
  } else gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage);
  m.n = data.length / FL;
}
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function draw(m, tex, M) {
  if (!m.n) return;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniformMatrix4fv(bound.M, false, M || ID);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, FL * 4, 0);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, FL * 4, 12);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, FL * 4, 20);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, FL * 4, 36);
  gl.drawArrays(gl.TRIANGLES, 0, m.n);
}
function texture(c, repeat, mip) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (c instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, AT, AT, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.NEAREST_MIPMAP_LINEAR : gl.NEAREST);
  for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, w, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
const vtx = (a, x, y, z, u, v, c, al = 1, ox = 0, oy = 0) => a.push(x, y, z, u, v, c[0], c[1], c[2], al, ox, oy);
/* Viereck a b c d, uv = [u0, v0, u1, v1], a = links unten, gegen den Uhrzeigersinn */
function quad(a, A, B, C, D, uv, c, al = 1) {
  const [u0, v0, u1, v1] = uv;
  vtx(a, ...A, u0, v1, c, al);
  vtx(a, ...B, u1, v1, c, al);
  vtx(a, ...C, u1, v0, c, al);
  vtx(a, ...A, u0, v1, c, al);
  vtx(a, ...C, u1, v0, c, al);
  vtx(a, ...D, u0, v0, c, al);
}
function board(a, x, y, z, w, h, uv, c, al = 1) {
  const [u0, v0, u1, v1] = uv,
    W = w / 2;
  for (const [ox, oy, u, v] of [
    [-W, 0, u0, v1],
    [W, 0, u1, v1],
    [W, h, u1, v0],
    [-W, 0, u0, v1],
    [W, h, u1, v0],
    [-W, h, u0, v0],
  ])
    vtx(a, x, y, z, u, v, c, al, ox, oy);
}
function persp(f, asp, n, r) {
  const t = 1 / Math.tan(f / 2);
  return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0];
}
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}
/* Modellmatrix: Gier h, Nick p, Roll r (z = vorwärts, x = links) */
function model(x, y, z, h, p = 0, r = 0) {
  const ch = Math.cos(h),
    sh = Math.sin(h),
    cp = Math.cos(p),
    sp = Math.sin(p),
    cr = Math.cos(r),
    sr = Math.sin(r);
  const X = [ch, 0, -sh],
    Z = [sh * cp, sp, ch * cp],
    Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
  return new Float32Array([
    X[0] * cr + Y[0] * sr,
    X[1] * cr + Y[1] * sr,
    X[2] * cr + Y[2] * sr,
    0,
    Y[0] * cr - X[0] * sr,
    Y[1] * cr - X[1] * sr,
    Y[2] * cr - X[2] * sr,
    0,
    ...Z,
    0,
    x,
    y,
    z,
    1,
  ]);
}

/* ---------- Himmel ----------
   1024 x 256 Pixel, wiederholt sich zweimal rundherum. Zeile 208 ist der Horizont */
const SUN = [0.45, 0.75, 0.48].map(v => v / Math.hypot(0.45, 0.75, 0.48));
function skyTex(st) {
  const W = 1024,
    H = 256,
    x = new Pix(W, H),
    R = rng(st.seed),
    [a, b, d] = st.sky.map(rgb),
    fog = rgb(st.fog),
    bay = (i, j) => (([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(j & 3) * 4 + (i & 3)] + 0.5) / 16 - 0.5) * 9;
  /* Verlauf und Wolken: Dichte aus Rauschen, Licht aus dem Dichteunterschied zur Sonne hin */
  const hi = blend(b, [255, 255, 255], 0.95),
    lo = blend(blend(a, d, 0.55), [150, 150, 170], 0.25),
    cover = st.night ? 9 : (st.wolken ?? 0.06),
    dens = (i, j) => {
      const s = 1 + (208 - j) / 160;
      return (
        fbm(i / W, (j * s) / 210, 5, 5, 3) +
        fbm(i / W, 0.3, 3, 2, 5) * 0.35 -
        cover -
        smooth(90, 20, j) * 0.3 +
        smooth(70, 120, j) * 0.12
      );
    };
  let row = new Float32Array(W);
  for (let j = 0; j < 214; j++) {
    const t = j / 200,
      c = t < 0.55 ? blend(a, b, t / 0.55) : blend(b, d, Math.min(1, (t - 0.55) / 0.4)),
      next = new Float32Array(W);
    for (let i = 0; i < W; i++) {
      let q = c;
      if (!st.night && j > 12) {
        const m = dens(i, j);
        next[i] = m;
        if (m > 0) {
          const l = clamp(0.55 + (m - row[mod(i - 5, W)]) * 5 - m * 0.55, 0, 1);
          q = blend(c, blend(lo, hi, Math.round(l * 6) / 6), clamp(m * 7, 0, 1) * (1 - smooth(150, 205, j) * 0.6));
        }
      }
      const g = bay(i, j) * 0.5;
      x.set(i, j, [q[0] + g, q[1] + g, q[2] + g]);
    }
    if (j % 5 === 0) row = next;
  }
  if (st.night) {
    for (let n = 0; n < 620; n++) {
      const i = R() * W,
        j = R() * 170,
        l = R();
      x.set(i, j, l < 0.12 ? [255, 255, 255] : l < 0.5 ? [160, 176, 232] : [92, 106, 170]);
      if (l < 0.03)
        for (const [p, q] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          x.set(i + p, j + q, [130, 150, 215]);
    }
    /* Nordlicht: Vorhänge, unten hell, nach oben auslaufend */
    for (const [o, y0, c1, c2, k] of [
      [1, 150, [86, 240, 176], [46, 110, 170], 0.75],
      [4, 118, [104, 220, 214], [132, 84, 200], 0.6],
      [7, 92, [80, 210, 160], [70, 70, 170], 0.4],
    ])
      for (let i = 0; i < W; i++) {
        const f = fbm(i / W, 0.1, 3, 3, o),
          y = y0 + f * 34,
          len = 46 + pnoise((i / W) * 90, o, 90) * 16 + f * 20,
          on = smooth(-0.3, 0.2, fbm(i / W, 0.7, 2, 2, o + 2)) * (0.7 + 0.3 * pnoise((i / W) * 160, o + 5, 160));
        for (let q = -5; q < len; q++) {
          const v = q < 0 ? 1 + q / 6 : (1 - q / len) ** 1.6,
            j = (y - q) | 0;
          if (j < 0 || j > 213) continue;
          const e = (j * W + i) * 4,
            c = blend(c1, c2, q / len);
          for (let m = 0; m < 3; m++) x.d[e + m] += c[m] * v * on * k + bay(i, j) * 0.2;
        }
      }
  }
  /* kantiges Profil für Gipfel: gerade Linien zwischen Zufallshöhen */
  const kante = (u, p, o) => {
    const i = Math.floor(u * p);
    return lerp(hash(mod(i, p), o), hash(mod(i + 1, p), o), u * p - i);
  };
  /* Bergketten von hinten nach vorn, seitlich beleuchtet und zum Horizont im Dunst */
  st.hills.forEach((col, l) => {
    const C = rgb(col),
      far = l === 0,
      ridge = u => {
        if (st.sea && !far) return 5;
        if (st.snow && far) return 24 + kante(u, 15, 1) * 46 + kante(u, 41, 2) * 17 + kante(u, 103, 3) * 7;
        if (st.mesa && far) {
          const v = fbm(u, 0.4, 5, 3, 6) * 60 + 34;
          return (20 + fbm(u, 0.1, 20, 2) * 6 + smooth(31, 36, v) * 20 + smooth(47, 52, v) * 24) | 0;
        }
        return (far ? 36 : 17) + fbm(u, 0.3, far ? 5 : 8, 5, 8 + l) * (far ? 26 : 12);
      };
    for (let i = 0; i < W; i++) {
      const u = i / W,
        h = ridge(u),
        slope = ridge(u + 3 / W) - ridge(u - 3 / W),
        y = 212 - h;
      for (let j = Math.floor(y); j < H; j++) {
        const dep = j - y,
          n = fbm(u, j / 256, 24, 3, 11 + l),
          face = clamp(0.5 - slope * (st.snow ? 0.05 : 0.07) + n * (st.sea && !far ? 0.1 : 0.55), 0, 1);
        let q = blend(shade(C, 0.62), shade(C, 1.28), Math.round(face * 6) / 6);
        if (st.mesa && far) q = shade(q, [1.08, 0.94, 1.02, 0.86][(dep / 5 + n) & 3]);
        if (st.snow && far && dep < 9 + kante(u, 170, 5) * 13 + Math.max(0, h - 48) * 0.45)
          q = st.night ? blend([58, 72, 128], [148, 166, 222], face) : blend([142, 164, 212], [255, 255, 255], face);
        const haze = st.sea && !far ? 0.1 : clamp((j - 160) / 52, 0, 1) * 0.72 + (far ? 0.12 : 0),
          g = bay(i, j) * 0.6;
        q = blend(q, fog, haze);
        x.set(i, j, [q[0] + g, q[1] + g, q[2] + g]);
      }
    }
  });
  return texture(x.image, true);
}

/* ---------- Welt einer Etappe ---------- */
let world = null;
const roadT = {},
  TEX = {};
function buildWorld(si) {
  if (world && world.si === si) return world;
  if (world) {
    for (const t of world.tiles) for (const [m] of t.parts) gl.deleteBuffer(m.b);
    gl.deleteTexture(world.sky);
  }
  const st = STAGES[si],
    T = makeTrack(st),
    R = rng(st.seed),
    N = T.N,
    C = 6.5,
    pad = 190;
  const x0 = Math.min(...T.x) - pad,
    z0 = Math.min(...T.z) - pad,
    nx = Math.ceil((Math.max(...T.x) + pad - x0) / C),
    nz = Math.ceil((Math.max(...T.z) + pad - z0) / C);
  const Hh = new Float32Array((nx + 1) * (nz + 1)),
    Dd = new Float32Array(Hh.length);
  /* Streckenpunkte in Kacheln, damit jeder Geländepunkt nur seine Umgebung prüft */
  const B = 60,
    near = new Map();
  for (let i = 0; i < N; i += 2) {
    const k = Math.floor(T.x[i] / B) + ',' + Math.floor(T.z[i] / B);
    if (!near.has(k)) near.set(k, []);
    near.get(k).push(i);
  }
  const around = (x, z, r) => {
    const out = [],
      a = Math.floor(x / B),
      b = Math.floor(z / B);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) out.push(...(near.get(a + i + ',' + (b + j)) || []));
    return out;
  };
  let cell = null,
    pts = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + i * C,
        z = z0 + j * C,
        key = Math.floor(x / B) + ',' + Math.floor(z / B);
      if (key !== cell) {
        cell = key;
        pts = around(x, z, 3);
      }
      let w = 0,
        h = 0,
        m = 1e9,
        best = 0;
      for (const q of pts) {
        const d = (T.x[q] - x) ** 2 + (T.z[q] - z) ** 2,
          g = 1 / (d * d + 1);
        w += g;
        h += g * T.y[q];
        if (d < m) {
          m = d;
          best = q;
        }
      }
      m = Math.sqrt(m);
      h = w ? h / w : 0;
      const n1 = noise(x / 62 + st.seed, z / 62),
        n2 = noise(x / 19, z / 19 + 9);
      let hill = st.amp * smooth(14, 85, m) * (0.42 + n1 * 0.75) + n2 * 2.2 * smooth(10, 24, m);
      if (st.mesa) hill = lerp(hill, Math.round(hill / 9) * 9, 0.75);
      let y = m < HW + 6 ? h - 1.1 : h + smooth(HW + 5, HW + 13, m) * (0.9 + n2 * 0.8) + hill;
      /* Küste: links der Strecke fällt das Land ins Meer ab */
      if (st.sea && m < 1e4) {
        const left = (x - T.x[best]) * Math.cos(T.h[best]) - (z - T.z[best]) * Math.sin(T.h[best]);
        y = lerp(y, st.sea - 5, smooth(17, 38 + n1 * 10, left));
      }
      Hh[j * (nx + 1) + i] = y;
      Dd[j * (nx + 1) + i] = m;
    }
  /* Alles Sichtbare landet nach Ort sortiert in Kacheln, gezeichnet werden nur nahe Kacheln vor der Kamera */
  const TILE = 90,
    tiles = new Map();
  const bin = (kind, x, z) => {
    const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE);
    let t = tiles.get(k);
    if (!t) tiles.set(k, (t = { x: (Math.floor(x / TILE) + 0.5) * TILE, z: (Math.floor(z / TILE) + 0.5) * TILE, raw: {} }));
    return (t.raw[kind] ||= []);
  };
  const hAt = (x, z) => {
    const u = clamp((x - x0) / C, 0, nx - 0.01),
      v = clamp((z - z0) / C, 0, nz - 0.01),
      i = u | 0,
      j = v | 0,
      q = j * (nx + 1) + i;
    return lerp(lerp(Hh[q], Hh[q + 1], u - i), lerp(Hh[q + nx + 1], Hh[q + nx + 2], u - i), v - j);
  };
  /* Boden */
  const g1 = hex(st.ground),
    g2 = hex(st.ground2),
    rk = hex(st.rock);
  /* Je Eckpunkt Licht, Hangfarbe und Schnee, dazwischen verläuft die Farbe weich */
  const done = new Map(),
    HT = (i, j) => Hh[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)];
  const vert = (q, i, j) => {
    let o = done.get(q);
    if (o) return o;
    const x = x0 + i * C,
      z = z0 + j * C,
      y = Hh[q];
    let n = [HT(i - 1, j) - HT(i + 1, j), 2 * C, HT(i, j - 1) - HT(i, j + 1)];
    const l = Math.hypot(...n);
    n = n.map(v => v / l);
    const hollow = clamp((HT(i - 2, j) + HT(i + 2, j) + HT(i, j - 2) + HT(i, j + 2)) / 4 - y, -4, 4) * 0.035,
      li = 0.5 + 0.66 * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) - hollow,
      steep = smooth(0.88, 0.72, n[1] + noise(x / 9, z / 9) * 0.05),
      t = smooth(-0.45, 0.5, noise(x / 28, z / 28 + 40) + noise(x / 9, z / 9 + 5) * 0.35),
      band = st.mesa ? 1 + 0.14 * Math.sin(y * 1.7 + noise(x / 20, z / 20)) * steep : 1,
      sn = st.snow && !st.night ? smooth(44, 60, y + noise(x / 15, z / 15) * 6) : 0,
      col = [0, 1, 2].map(k => lerp(lerp(lerp(g1[k], g2[k], t), rk[k] * band, steep), 0.97, sn) * li * 1.08);
    o = [];
    vtx(o, x, y, z, x / 9, z / 9, col);
    done.set(q, o);
    return o;
  };
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const at0 = j * (nx + 1) + i;
      if (Dd[at0] > 185) continue;
      const cx = x0 + i * C,
        cz = z0 + j * C,
        gv = bin('ground', cx, cz);
      if (st.sea && Math.min(Hh[at0], Hh[at0 + 1], Hh[at0 + nx + 1], Hh[at0 + nx + 2]) < st.sea) {
        quad(
          bin('water', cx, cz),
          [cx, st.sea, cz],
          [cx + C, st.sea, cz],
          [cx + C, st.sea, cz + C],
          [cx, st.sea, cz + C],
          [cx / 26, (cz + C) / 26, (cx + C) / 26, cz / 26],
          W3,
        );
        if (Math.max(Hh[at0], Hh[at0 + 1], Hh[at0 + nx + 1], Hh[at0 + nx + 2]) < st.sea - 1) continue;
      }
      const v = [0, 1, nx + 1, nx + 2].map(k => vert(at0 + k, i + (k % (nx + 1)), j + (k > nx ? 1 : 0)));
      for (const k of [0, 1, 2, 2, 1, 3]) gv.push(...v[k]);
    }
  /* Straße und Bankett */
  const sideP = (i, lat, y) => [T.x[i] - Math.cos(T.h[i]) * lat, T.y[i] + y, T.z[i] + Math.sin(T.h[i]) * lat],
    sk = g1.map((v, k) => lerp(v, g2[k], 0.35) * 0.98);
  for (let i = 0; i < N - 1; i++) {
    const j = i + 1,
      skirt = bin('ground', T.x[i], T.z[i]),
      v0 = (i * T.ds) / 12,
      v1 = v0 + T.ds / 12,
      a = bin(T.surf[i], T.x[i], T.z[i]);
    const sl = (T.y[j] - T.y[i]) / T.ds,
      l = clamp(1 + sl * 0.9, 0.8, 1.15),
      lc = [l, l, l];
    quad(a, sideP(i, -HW, 0), sideP(i, HW, 0), sideP(j, HW, 0), sideP(j, -HW, 0), [0, v1, 1, v0], lc);
    for (const q of [-1, 1])
      for (const [a0, a1, y0, y1, s] of [
        [HW, LIM + 1, 0, 0.28, 1],
        [LIM + 1, LIM + 6, 0.28, -1.2, 0.88],
      ]) {
        const c = sk.map(v => v * s * l);
        quad(
          skirt,
          sideP(i, q * a0, y0),
          sideP(i, q * a1, y1),
          sideP(j, q * a1, y1),
          sideP(j, q * a0, y0),
          [v0 * 1.3, 0, v1 * 1.3, 0.5],
          c,
        );
      }
  }
  /* Objekte am Rand */
  const pv = (x, z) => bin('atlas', x, z),
    far = (x, z, d) => around(x, z, 1).every(i => (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2 >= d * d),
    tone = () => {
      const t = 0.84 + R() * 0.26;
      return [t, t, t];
    };
  const SZ = {
    tanne: [6, 10.5],
    fichte: [5, 11.5],
    birke: [6, 9.5],
    akazie: [9, 6.2],
    kaktus: [2.6, 4],
    busch: [2.8, 1.6],
    fels: [4.4, 2.8],
    schneetanne: [5, 11.5],
    zypresse: [2.6, 9],
    palme: [6.4, 8],
  };
  const put = (n, x, z, k, y) => {
    const [w, h] = SZ[n] || [],
      nm = n === 'fichte' && st.snow && hAt(x, z) > 30 ? 'schneetanne' : n === 'fels' && st.night ? 'schneefels' : n;
    if (st.sea && hAt(x, z) < st.sea + 0.6) return;
    board(pv(x, z), x, (y ?? hAt(x, z)) - 0.15, z, w * k, h * k, SPR[nm], tone());
  };
  for (let i = 0; i < N; i++)
    for (const q of [-1, 1]) {
      const cnt = 1.35 * st.density;
      for (let c = cnt; c > R(); c--) {
        const lat = LIM + 3.5 + R() ** 1.7 * 60,
          x = T.x[i] - Math.cos(T.h[i]) * lat * q + (R() - 0.5) * 4,
          z = T.z[i] + Math.sin(T.h[i]) * lat * q + (R() - 0.5) * 4;
        if (far(x, z, LIM + 2.4)) put(st.trees[(R() * st.trees.length) | 0], x, z, 0.75 + R() * 0.6);
      }
    }
  const spot = (i, lat) => {
    const j = clamp(Math.round(i), 0, N - 1),
      p = sideP(j, lat, 0);
    return [p[0], T.y[j] + 0.1, p[2]];
  };
  /* Dichtes Kleinzeug direkt am Fahrbahnrand gibt Tempogefühl */
  for (let i = 0; i < N; i++)
    for (const q of [-1, 1])
      for (let c = st.rand[1]; c > R(); c--) {
        const lat = HW + 0.9 + R() ** 1.5 * 9,
          j = Math.min(N - 2, i),
          e = R(),
          x = lerp(T.x[j], T.x[j + 1], e) - Math.cos(T.h[j]) * lat * q,
          z = lerp(T.z[j], T.z[j + 1], e) + Math.sin(T.h[j]) * lat * q,
          y = lat < LIM + 2 ? lerp(T.y[j], T.y[j + 1], e) + edgeY(lat) : hAt(x, z),
          k = 0.7 + R() * 0.7;
        if (far(x, z, HW + 0.7) && !(st.sea && y < st.sea + 0.5))
          board(pv(x, z), x, y - 0.05, z, 1.5 * k, 0.8 * k, SPR[st.rand[0]], tone());
      }
  /* Leitplanke, Mauer oder Zaun entlang der Strecke. In Kurven außen, sonst abschnittsweise */
  const rail = SPR[st.bande],
    RH = { leitplanke: 0.85, mauer: 0.8, zaun: 0.95 }[st.bande];
  for (let i = 0; i < N - 1; i++)
    for (const q of [-1, 1]) {
      const bend = [-3, 0, 3].some(d => T.k[clamp(i + d, 0, N - 1)] * q < -0.012),
        seg = hash((i / 14) | 0, q + st.seed) < (st.bande === 'zaun' ? 0.3 : 0.22);
      if (!bend && !seg) continue;
      const l = q * (LIM + 0.35),
        A = sideP(i, l, 0.2),
        B2 = sideP(i + 1, l, 0.2),
        v = pv(A[0], A[2]),
        up = p => [p[0], p[1] + RH, p[2]],
        c = 0.9 + 0.16 * Math.abs(Math.sin(T.h[i]));
      quad(v, A, B2, up(B2), up(A), rail, [c, c, c]);
      if (st.bande === 'mauer') {
        const C2 = sideP(i, l + q * 0.4, 0.2),
          D2 = sideP(i + 1, l + q * 0.4, 0.2);
        quad(v, up(A), up(B2), up(D2), up(C2), [rail[0], rail[1], rail[2], rail[1] + 4 / AT], [1.12, 1.12, 1.1]);
      }
    }
  const crowd = [];
  const fans = (i, q, n) => {
    crowd.push((i + n / 2) * T.ds);
    for (let k = 0; k < n; k++) {
      const p = spot(i + k, q * (LIM + 1.4 + R()));
      board(pv(p[0], p[2]), p[0], p[1] + 0.1, p[2], 5, 1.85, SPR['fans' + 'abc'[(R() * 3) | 0]], W3);
    }
  };
  for (const s of [T.start, T.goal]) {
    fans(s / T.ds - 9, 1, 13);
    fans(s / T.ds - 7, -1, 11);
  }
  for (const n of T.notes) {
    if (n.c === 4) {
      const j = n.i + 6;
      fans(j, 1, 4);
      fans(j, -1, 3);
      continue;
    }
    if (n.c === 5) continue;
    const len = n.e - n.i,
      out = -n.dir;
    if (n.c >= 1)
      for (let k = 1; k < len; k += 3) {
        const p = spot(n.i + k, out * (LIM + 0.7));
        board(pv(p[0], p[2]), ...p, 3, 2.1, SPR[n.dir > 0 ? 'pfeilR' : 'pfeilL'], W3);
      }
    if (n.c >= 2) fans(n.i + (len >> 1), out, 4);
    else if (n.c === 1)
      for (let k = 0; k < 5; k++) {
        const p = spot(n.i + len + k, out * (LIM + 0.4));
        board(pv(p[0], p[2]), ...p, 1.9, 1.2, SPR.ballen, W3);
      }
  }
  for (let k = 0; k < 26; k++) {
    const i = (R() * N) | 0,
      q = R() < 0.5 ? -1 : 1,
      lat = q * (LIM + 6 + R() * 14),
      p = spot(i, lat);
    if (far(p[0], p[2], LIM + 3)) {
      const y = hAt(p[0], p[2]);
      for (let m = 0; m < 1 + R() * 3; m++) {
        const sc = st.animal === 'kamel' ? 1.5 : 1,
          xx = p[0] + m * 2.6,
          zz = p[2] + m * 1.4;
        if (far(xx, zz, LIM + 2) && !(st.sea && hAt(xx, zz) < st.sea + 1))
          board(
            pv(xx, zz),
            xx,
            hAt(xx, zz) - 0.1,
            zz,
            2.6 * sc,
            ({ kuh: 1.75, ziege: 1.95 }[st.animal] || 2.6) * sc,
            SPR[st.animal],
            W3,
          );
      }
    }
  }
  const box = (cx, y, cz, h, w, hh, d, uv, c) => {
    const f = [Math.sin(h), Math.cos(h)],
      r = [-Math.cos(h), Math.sin(h)],
      P = (a, b, yy) => [cx + (r[0] * a * w) / 2 + (f[0] * b * d) / 2, yy, cz + (r[1] * a * w) / 2 + (f[1] * b * d) / 2],
      b = y + hh;
    for (const [p, q, s, t] of [
      [-1, -1, 1, -1],
      [1, 1, -1, 1],
      [1, -1, 1, 1],
      [-1, 1, -1, -1],
    ])
      quad(
        pv(cx, cz),
        P(p, q, y),
        P(s, t, y),
        P(s, t, b),
        P(p, q, b),
        uv,
        c.map(v => v * (p === s ? 0.8 : 1)),
      );
    return P;
  };
  const gate = (s, n) => {
    const p = at(T, s),
      W = LIM + 0.8;
    for (const q of [-1, 1]) {
      const e = at(T, s, q * W);
      box(e.x, p.y - 1, e.z, p.h, 0.5, 7, 0.5, SPR.post, W3);
    }
    box(p.x, p.y + 4.7, p.z, p.h, W * 2 + 0.6, 2.1, 0.5, SPR[n], W3);
  };
  gate(T.start, 'start');
  for (const s of T.cps) gate(s, 'check');
  gate(T.goal, 'ziel');
  if (st.houses)
    for (let k = 0, tr = 0; k < 24 && tr < 500; tr++) {
      const i = (R() * N) | 0,
        q = R() < 0.5 ? -1 : 1,
        p = spot(i, q * (LIM + 9 + R() * 12));
      if (!far(p[0], p[2], LIM + 7) || (st.sea && hAt(p[0], p[2]) < st.sea + 2.5)) continue;
      k++;
      const y = hAt(p[0], p[2]) - 1.2,
        h = T.h[i] + (Math.PI / 2) * (k & 1),
        P = box(p[0], y, p[2], h, 9, 5.4, 7, SPR[st.houses], W3),
        t = y + 5.4,
        e = 1.18;
      quad(pv(p[0], p[2]), P(-e, -e, t - 0.5), P(e, -e, t - 0.5), P(e, 0, t + 2.8), P(-e, 0, t + 2.8), SPR.dach, W3);
      quad(pv(p[0], p[2]), P(e, e, t - 0.5), P(-e, e, t - 0.5), P(-e, 0, t + 2.8), P(e, 0, t + 2.8), SPR.dach, [0.8, 0.8, 0.8]);
      for (const m of [-1, 1]) {
        const w = [SPR[st.houses][0] + 3 / AT, SPR[st.houses][1] + 3 / AT];
        for (const v of [P(m, -1, t), P(m, 1, t), P(m, 0, t + 2.4)]) vtx(pv(p[0], p[2]), ...v, ...w, [0.85, 0.85, 0.85]);
      }
    }
  const list = [...tiles.values()].map(t => ({
    x: t.x,
    z: t.z,
    parts: Object.entries(t.raw).map(([k, a]) => {
      if (SURF[k]) roadT[k + !!st.bright] ||= texture(roadTex(k, !st.bright), true, true);
      return [mesh(a), k];
    }),
  }));
  TEX[st.boden] ||= texture(groundTex(st.boden), true, true);
  world = {
    si,
    crowd,
    st,
    T,
    hAt,
    tiles: list,
    sky: skyTex(st),
    fog: hex(st.fog),
    tint: st.night ? [0.56, 0.62, 0.8] : W3,
    /* Licht und Spiegelfarben für die Autos: Sonne, Himmelslicht, Boden, Horizont, Himmel */
    light: st.night
      ? { SC: [0.3, 0.36, 0.55], AC: [0.5, 0.56, 0.78], E0: [0.1, 0.13, 0.26], E1: hex(st.fog), E2: hex(st.sky[0]) }
      : {
          SC: [0.72, 0.68, 0.58],
          AC: [0.56, 0.58, 0.66],
          E0: hex(st.ground2).map(v => v * 0.5),
          E1: hex(st.sky[2]),
          E2: hex(st.sky[0]),
        },
    fogR: st.density > 2 ? [70, 230] : [100, 250],
  };
  return world;
}
/* Textur zu einer Kachelschicht. Das Wasser wechselt zwischen vier Bildern und glitzert dadurch */
const layerTex = k =>
  k === 'ground'
    ? TEX[world.st.boden]
    : k === 'atlas'
      ? TEX.atlas
      : k === 'water'
        ? TEX.water[(performance.now() / 180) & 3]
        : roadT[k + !!world.st.bright];
