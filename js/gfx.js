'use strict';
/* ---------- WebGL ---------- */
const glc = $('gl'),
  gl = glc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const VS = `attribute vec3 p;attribute vec2 t;attribute vec4 c;attribute vec2 o;uniform mat4 V,M;uniform vec3 R;varying vec2 T;varying vec4 C;varying float D;
void main(){vec4 w=M*vec4(p,1.);w.xyz+=R*o.x;w.y+=o.y;gl_Position=V*w;T=t;C=c;D=gl_Position.w;}`;
/* Farbstufen mit 4x4-Bayer-Dithering ergeben den Pixel-Look, Transparenz läuft ebenfalls übers Raster */
const FS = `precision highp float;uniform sampler2D S;uniform vec4 F;uniform vec2 G;varying vec2 T;varying vec4 C;varying float D;
float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
void main(){vec4 q=texture2D(S,T);vec2 g=mod(gl_FragCoord.xy,4.);float b=b2(.5*g)*.25+b2(g);
if(q.a<.5||C.a<=b)discard;vec3 k=q.rgb*C.rgb;k=mix(k,F.rgb,smoothstep(G.x,G.y,D)*F.a);gl_FragColor=vec4(floor(k*14.+b*.9+.05)/14.,1.);}`;
let U = {},
  prog;
const FL = 11;
function initGL() {
  prog = gl.createProgram();
  for (const [ty, src] of [
    [gl.VERTEX_SHADER, VS],
    [gl.FRAGMENT_SHADER, FS],
  ]) {
    const s = gl.createShader(ty);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  ['p', 't', 'c', 'o'].forEach((a, i) => gl.bindAttribLocation(prog, i, a));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  for (const u of ['V', 'M', 'R', 'S', 'F', 'G']) U[u] = gl.getUniformLocation(prog, u);
  for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
}
const mesh = (data, usage) => {
  const m = { b: gl.createBuffer(), n: 0 };
  if (data) fill(m, data, usage || gl.STATIC_DRAW);
  return m;
};
function fill(m, data, usage) {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage);
  m.n = data.length / FL;
}
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function draw(m, tex, M) {
  if (!m.n) return;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniformMatrix4fv(U.M, false, M || ID);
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
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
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

/* ---------- Texturen, alle per Code gemalt ---------- */
const W3 = [1, 1, 1];
function noiseTex(n, fn) {
  const c = canvas(n, n),
    x = c.getContext('2d'),
    d = x.createImageData(n, n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [r, g, b] = fn(i, j);
      d.data.set([r, g, b, 255], (j * n + i) * 4);
    }
  x.putImageData(d, 0, 0);
  return c;
}
function roadTex(kind, dark) {
  const R = rng(kind.length * 7 + 3),
    base = {
      schotter: dark ? [146, 122, 92] : [214, 172, 116],
      asphalt: [92, 92, 104],
      matsch: [104, 78, 54],
      schnee: [206, 217, 242],
      eis: [142, 186, 222],
    }[kind];
  return noiseTex(64, (i, j) => {
    let l = 1 + (R() - 0.5) * (kind === 'asphalt' ? 0.1 : 0.16);
    const m = Math.abs(i - 31.5),
      rut = Math.abs(m - 9);
    if (kind !== 'asphalt') {
      if (rut < 3.5) l *= 0.86;
      if (R() < 0.035) l *= 1.25;
      if (R() < 0.03) l *= 0.7;
      if (m > 28 + R() * 3) l *= 0.84;
      if (kind === 'matsch' && Math.sin(i * 0.4 + Math.sin((j * TAU) / 64) * 2) > 0.72) return [122, 118, 122];
    } else {
      if (m > 28 && m < 30) return [226, 222, 210];
      if (m < 1 && j < 32) return [226, 222, 210];
      if (rut < 3) l *= 0.9;
    }
    return base.map(v => clamp(v * l, 0, 255));
  });
}
const SPR = {};
let atlas;
function makeAtlas() {
  atlas = canvas(512, 512);
  const x = atlas.getContext('2d'),
    R = rng(99);
  let ax = 0,
    ay = 0,
    rowH = 0;
  const put = (name, w, h, fn) => {
    if (ax + w + 2 > 512) {
      ax = 0;
      ay += rowH + 2;
      rowH = 0;
    }
    x.save();
    x.translate(ax, ay);
    fn(x, w, h);
    x.restore();
    SPR[name] = [(ax + 0.05) / 512, (ay + 0.05) / 512, (ax + w - 0.05) / 512, (ay + h - 0.05) / 512];
    ax += w + 2;
    rowH = Math.max(rowH, h);
  };
  const dot = (X, c, i, j, w = 1, h = 1) => {
    X.fillStyle = c;
    X.fillRect(i, j, w, h);
  };
  const conifer = (pal, snow) => (X, w, h) => {
    dot(X, '#4a3324', w / 2 - 2, h - 10, 4, 10);
    dot(X, '#35241b', w / 2, h - 10, 2, 10);
    for (let j = 2; j < h - 7; j++) {
      const t = j / (h - 7),
        lay = (t * 6) % 1,
        r = Math.max(1, (w / 2 - 1) * t * (0.5 + 0.5 * lay)) + R() * 2;
      for (let i = -Math.floor(r); i <= r; i++) {
        const sh = i / r + lay * 0.9 - 0.4 + (R() - 0.5) * 0.7;
        dot(X, snow && lay < 0.3 && R() < 0.6 ? '#eef2f8' : pal[sh < -0.35 ? 0 : sh < 0.3 ? 1 : sh < 0.8 ? 2 : 3], w / 2 + i, j);
      }
    }
  };
  const blob = (X, cx, cy, rx, ry, pal) => {
    for (let j = -ry; j <= ry; j++)
      for (let i = -rx; i <= rx; i++) {
        const d = (i * i) / rx / rx + (j * j) / ry / ry;
        if (d < 1 - R() * 0.3) {
          const s = (i / rx + j / ry) * 0.7 + (R() - 0.5) * 0.8;
          dot(X, pal[s < -0.35 ? 0 : s < 0.25 ? 1 : 2], cx + i, cy + j);
        }
      }
  };
  put('white', 4, 4, X => dot(X, '#fff', -1, -1, 6, 6));
  put('tanne', 48, 84, conifer(['#4e8a4a', '#33703f', '#235636', '#183f2c']));
  put('fichte', 40, 92, conifer(['#3f7d58', '#2a6148', '#1d4a3b', '#13352e']));
  put('schneetanne', 40, 92, conifer(['#4a8064', '#2f6450', '#1f4d42', '#153833'], 1));
  put('zypresse', 18, 72, (X, w, h) => {
    dot(X, '#4a3324', 8, h - 6, 3, 6);
    for (let j = 1; j < h - 4; j++) {
      const r = Math.min(8, 1 + Math.sin(Math.min(1, j / (h * 0.62)) * 1.57) * 7) * (j > h - 14 ? (h - j) / 14 : 1);
      for (let i = -r | 0; i <= r; i++) {
        const v = i / 8 + (R() - 0.5) * 0.9;
        dot(X, v < -0.35 ? '#5f8a4a' : v < 0.25 ? '#3c6a3c' : '#254a30', w / 2 + i, j);
      }
    }
  });
  put('palme', 56, 70, X => {
    for (let j = 16; j < 70; j++) dot(X, j % 5 ? '#9a7450' : '#6f5036', (27 + Math.sin(j * 0.045) * 4) | 0, j, 4, 1);
    for (let f = 0; f < 9; f++) {
      const a = (f / 8) * Math.PI;
      for (let t = 0; t < 25; t++) {
        const px = 30 + Math.cos(a) * t,
          py = 15 - Math.sin(a) * t * 0.55 + (t * t) / 42;
        for (let q = 0; q < 5 - t / 7; q++) dot(X, q < 1 ? '#a8c45a' : q < 3 ? '#5f9a44' : '#35683a', px, py + q, 2, 1);
      }
    }
  });
  put('birke', 48, 76, (X, w, h) => {
    for (let j = 26; j < h; j++) {
      dot(X, '#e9e6da', 22, j, 4, 1);
      dot(X, '#b9b6aa', 25, j);
      if (R() < 0.25) dot(X, '#3b3634', (22 + R() * 3) | 0, j, 2, 1);
    }
    blob(X, 24, 22, 20, 21, ['#b8cf5a', '#8fb043', '#64862f']);
    blob(X, 15, 38, 11, 9, ['#b8cf5a', '#8fb043', '#64862f']);
  });
  put('akazie', 72, 50, (X, w, h) => {
    for (let j = 14; j < h; j++) dot(X, '#6b4a30', (34 + Math.sin(j * 0.12) * 3) | 0, j, 4, 1);
    for (let i = 0; i < 12; i++) {
      dot(X, '#6b4a30', 35 - i, 26 - i, 3, 2);
      dot(X, '#543823', 37 + i, 24 - i, 3, 2);
    }
    blob(X, 36, 10, 34, 9, ['#a3ab4c', '#7d8a38', '#59692c']);
  });
  put('kaktus', 30, 46, (X, w, h) => {
    const st = (i, j, ww, hh) => {
      for (let a = 0; a < ww; a++)
        for (let b = 0; b < hh; b++) dot(X, a % 3 === 1 ? '#7fb060' : a > ww * 0.6 ? '#2f6b42' : '#4c8f4e', i + a, j + b);
    };
    st(12, 2, 7, 44);
    st(2, 14, 5, 14);
    st(2, 25, 11, 5);
    st(23, 9, 5, 16);
    st(18, 22, 10, 5);
    dot(X, '#ff7aa8', 13, 0, 4, 2);
  });
  put('busch', 32, 18, X => blob(X, 16, 11, 15, 10, ['#93a552', '#6f8540', '#4d6131']));
  put('fels', 44, 28, X => {
    for (let j = 0; j < 28; j++)
      for (let i = 0; i < 44; i++) {
        const t = noise(i * 0.2, 3) * 5 + Math.abs(i - 22) * 0.9 - 3;
        if (j > t) {
          const s = noise(i * 0.22, j * 0.3) + (i - 22) / 26;
          dot(X, s < -0.35 ? '#c9b8a4' : s < 0.15 ? '#9d8b7c' : s < 0.6 ? '#75675f' : '#544a4a', i, j);
        }
      }
  });
  const shirts = ['#e2482d', '#f3c13a', '#3e7bd6', '#f2f0e6', '#38a169', '#b04ab8', '#ff8a3c', '#2b2b3a'],
    skins = ['#f0c39c', '#d99f73', '#8f5e3f'];
  const person = (X, i, j, arm) => {
    const s = shirts[(R() * 8) | 0],
      k = skins[(R() * 3) | 0];
    dot(X, ['#3a2a22', '#c98d3c', '#1f1a20', '#e2482d'][(R() * 4) | 0], i + 2, j, 4, 2);
    dot(X, k, i + 2, j + 2, 4, 3);
    dot(X, s, i + 1, j + 5, 6, 7);
    dot(X, k, i, j + (arm ? 0 : 6), 1, 6);
    dot(X, k, i + 7, j + (arm ? 0 : 6), 1, 6);
    dot(X, ['#2d3b5e', '#4b4038', '#1f1a20'][(R() * 3) | 0], i + 2, j + 12, 4, 8);
  };
  for (const q of ['a', 'b', 'c'])
    put('fans' + q, 72, 26, X => {
      for (let i = 0; i < 7; i++) if (R() < 0.9) person(X, 1 + i * 10 + R() * 2, 1 + R() * 3, R() < 0.5);
      if (q === 'b') {
        dot(X, '#c9c2b0', 34, 0, 1, 24);
        dot(X, '#e2482d', 35, 0, 12, 3);
        dot(X, '#f3c13a', 35, 3, 12, 3);
      }
    });
  const pix = (X, rows, pal) =>
    rows.forEach((r, j) =>
      [...r].forEach((ch, i) => {
        if (pal[ch]) dot(X, pal[ch], i, j);
      }),
    );
  put('kuh', 24, 16, X =>
    pix(
      X,
      [
        '...................h..h.',
        '...................wbbw.',
        '..................wwwwbe',
        '.bbwwwwbbbwwwwbbbwwwwwp.',
        '.bbbwwbbbbbwwwbbbbwwbpp.',
        'bbbbwwwbbbwwwwwbbbbw....',
        'b.bwwwwwwwwwwwwwbbb.....',
        'b.wwwbbwwwwbbbwwwbw.....',
        'b.wwbbbbwwwbbbwwwww.....',
        '..wwwbbwwwwwbwwwwww.....',
        '..ww.pppw....ww.ww......',
        '..ww..ww.....ww.ww......',
        '..ww..ww.....ww.ww......',
        '..ww..ww.....ww.ww......',
        '..bb..bb.....bb.bb......',
      ],
      { b: '#5a3526', w: '#f4efe4', p: '#eaa79c', h: '#d8ccb0', e: '#1b1420' },
    ),
  );
  put('hirsch', 22, 24, X =>
    pix(
      X,
      [
        '..............t..t.t..',
        '............t.t..t.t..',
        '............tttt.ttt..',
        '...............ttt....',
        '...............bbbe...',
        '..............bbbbbbn.',
        '..............bbb.....',
        '..bbbbbbbbbbbbbbb.....',
        '.wbbbbbbbbbbbbbbb.....',
        '.wbbbbbbbbbbbbbb......',
        '..bbbbbbbbbbbbbb......',
        '..bbbdddddddbbb.......',
        '..bb.dd....bbd........',
        '..bb..d....bb.d.......',
        '..bb..d....bb.d.......',
        '..b...d....b..d.......',
        '..b...d....b..d.......',
        '..b...d....b..d.......',
      ],
      { b: '#8a5633', d: '#5f3a25', t: '#cbb088', w: '#f4efe4', e: '#1b1420', n: '#1b1420' },
    ),
  );
  put('kamel', 28, 24, X =>
    pix(
      X,
      [
        '........................bb..',
        '.......................bbbeb',
        '......bb......bb.......bbbbb',
        '.....bbbb....bbbb......bb...',
        '....bbbbbb..bbbbbb.....bb...',
        '...bbbbbbbbbbbbbbbb...bbb...',
        '..bbbbbbbbbbbbbbbbbbbbbb....',
        '.bbbbbbbbbbbbbbbbbbbbbb.....',
        '.b.bbbbbbbbbbbbbbbbbbb......',
        '.b.bbbbbbbbbbbbbbbb.........',
        '.b.bbdddddddddddbbb.........',
        '...bb.dd......dd.bb.........',
        '...bb.dd......dd.bb.........',
        '...bb..d......d..bb.........',
        '...bb..d......d..bb.........',
        '...bb..d......d..bb.........',
        '...bb..d......d..bb.........',
        '...bbb.dd.....dd.bbb........',
      ],
      { b: '#c99a5b', d: '#9a6f3f', e: '#1b1420' },
    ),
  );
  put('ziege', 20, 15, X =>
    pix(
      X,
      [
        '...............h.h..',
        '...............hh...',
        '..............wwww..',
        '..............wewww.',
        '.w............www...',
        'wwwwwwwwwwwwwwww.b..',
        '.wwwwwwwwwwwwwww....',
        '.wwwwwgwwwwwwww.....',
        '.wwwwggwwwwwwww.....',
        '.wwwwwwwwwwwwg......',
        '.ww.ww....ww.w......',
        '.g..g.....g..g......',
        '.g..g.....g..g......',
        '.g..g.....g..g......',
      ],
      { w: '#ece4d2', g: '#a89880', h: '#6f5a44', e: '#1b1420', b: '#c9b89a' },
    ),
  );
  for (const [n, d] of [
    ['pfeilR', 1],
    ['pfeilL', -1],
  ])
    put(n, 32, 22, X => {
      dot(X, '#5a4a3c', 5, 14, 3, 8);
      dot(X, '#5a4a3c', 24, 14, 3, 8);
      dot(X, '#e2482d', 0, 0, 32, 16);
      dot(X, '#fff6df', 1, 1, 30, 14);
      for (let q = 0; q < 3; q++)
        for (let j = 0; j < 12; j++) {
          const o = j < 6 ? j : 11 - j;
          dot(X, '#e2482d', d > 0 ? 3 + q * 9 + o : 25 - q * 9 - o, 2 + j, 4, 1);
        }
    });
  put('ballen', 24, 16, X => {
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 24; i++) dot(X, ['#e6c25a', '#cfa540', '#b1852f'][Math.min(2, (R() * 2 + j / 14) | 0)], i, j);
    dot(X, '#e2482d', 7, 0, 2, 16);
    dot(X, '#e2482d', 16, 0, 2, 16);
  });
  const banner = (n, s, bg, fg) =>
    put(n, 128, 16, X => {
      dot(X, bg, 0, 0, 128, 16);
      dot(X, fg, 0, 0, 128, 1);
      dot(X, fg, 0, 15, 128, 1);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          dot(X, (i + j) % 2 ? '#fff' : '#1b1420', i * 4, j * 4, 4, 4);
          dot(X, (i + j) % 2 ? '#fff' : '#1b1420', 112 + i * 4, j * 4, 4, 4);
        }
      text(X, s, 64, 5, 1, fg, 0.5, null);
    });
  banner('start', 'Start', '#e2482d', '#fff6df');
  banner('ziel', 'Ziel', '#e2482d', '#fff6df');
  banner('check', 'Checkpoint', '#f3c13a', '#3a1d1a');
  put('post', 8, 32, X => {
    for (let j = 0; j < 8; j++) dot(X, j % 2 ? '#e2482d' : '#fff6df', 0, j * 4, 8, 4);
  });
  put('haus', 48, 24, X => {
    dot(X, '#efe6d2', 0, 0, 48, 13);
    dot(X, '#8a5a38', 0, 13, 48, 11);
    for (let i = 0; i < 48; i += 4) dot(X, '#6f4529', i, 13, 1, 11);
    for (const i of [5, 19, 33]) {
      dot(X, '#4a2f20', i, 2, 10, 8);
      dot(X, '#8fc4dc', i + 2, 3, 6, 6);
      dot(X, '#4a2f20', i + 5, 3, 1, 6);
      dot(X, '#d8433a', i, 10, 10, 2);
    }
    dot(X, '#3f2618', 20, 15, 8, 9);
  });
  put('villa', 48, 24, X => {
    dot(X, '#f6f0e2', 0, 0, 48, 24);
    dot(X, '#dccfb4', 0, 20, 48, 4);
    for (const i of [6, 20, 34])
      for (const j of [2, 12]) {
        if (i === 20 && j === 12) continue;
        dot(X, '#2f7fb4', i - 2, j, 12, 7);
        dot(X, '#3a4a5c', i + 1, j, 6, 7);
      }
    dot(X, '#2f7fb4', 20, 12, 8, 12);
    dot(X, '#d85a9a', 0, 17, 5, 5);
  });
  put('dach', 32, 16, X => {
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 32; i++) dot(X, (i + (j >> 2) * 2) % 4 === 0 || j % 4 === 3 ? '#6d2f28' : '#a4483a', i, j);
  });
  put('zaun', 32, 12, X => {
    for (const i of [2, 18]) dot(X, '#6b4a30', i, 0, 3, 12);
    dot(X, '#94694a', 0, 2, 32, 2);
    dot(X, '#94694a', 0, 7, 32, 2);
  });
  put('staub', 8, 8, X => {
    blob(X, 4, 4, 4, 4, ['#fff', '#fff', '#e8e8e8']);
  });
}

/* ---------- Autos ---------- */
const PX = 24,
  CARS = [
    {
      name: 'Komet 4x4',
      info: 'Viel Grip, gutmütig',
      hatch: 0,
      acc: 12.6,
      vmax: 55,
      grip: 1.12,
      turn: 1,
      col: ['#f4f0e4', '#2747a8', '#ff8a2c', '#a9a596'],
      nr: 7,
    },
    {
      name: 'Luchs Turbo',
      info: 'Schnell, dreht gern ein',
      hatch: 1,
      acc: 13.6,
      vmax: 57.5,
      grip: 0.92,
      turn: 1.06,
      col: ['#c62f2b', '#f3c13a', '#fff6df', '#8a1d22'],
      nr: 3,
    },
  ];
const RIVAL_COLS = [
  ['#1fa3a8', '#f3c13a', '#fff', '#136c70'],
  ['#f3c13a', '#1b1420', '#d5382c', '#bd8c1d'],
  ['#3a9b62', '#fff', '#f3c13a', '#256a45'],
  ['#8b46b8', '#fff', '#ff9a3c', '#5e2c80'],
  ['#ff7f32', '#fff', '#2f62c4', '#b9501a'],
  ['#e9e9ee', '#2f62c4', '#d5382c', '#a4a6b4'],
  ['#3a3a48', '#ff7f32', '#fff', '#22222c'],
];
const ZL = 2.1,
  XW = 0.88,
  YH = 1.45;
/* Halbbreite/Höhen-Profil in Metern, Bemalung per Planarprojektion */
function carShape(hatch) {
  return hatch
    ? { hood: 0.74, ws: 0.8, belt: 0.93, rf: 0.12, rr: -1.35, cr: -1.92, tail: 0.9, roof: 1.4 }
    : { hood: 0.72, ws: 0.72, belt: 0.9, rf: 0.02, rr: -1.0, cr: -1.62, tail: 0.93, roof: 1.33 };
}
const UVS = z => (z + ZL) * PX,
  TW = 256,
  TH = 128;
function carTex(car, col, nr) {
  const c = canvas(TW, TH),
    x = c.getContext('2d'),
    s = carShape(car.hatch),
    [b, a1, a2, sh] = col,
    G = '#22222e',
    gl2 = '#4b6680';
  const rect = (cc, i, j, w, h) => {
    x.fillStyle = cc;
    x.fillRect(Math.round(i), Math.round(j), Math.round(w), Math.round(h));
  };
  const poly = (cc, pts) => {
    const ys = pts.map(p => p[1]);
    x.fillStyle = cc;
    for (let j = Math.floor(Math.min(...ys)); j < Math.max(...ys); j++) {
      const xs = [];
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length],
          y = j + 0.5;
        if (p[1] > y !== q[1] > y) xs.push(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
      });
      xs.sort((m, n) => m - n);
      if (xs.length > 1) x.fillRect(Math.round(xs[0]), j, Math.round(xs[1] - xs[0]), 1);
    }
  };
  const Y = y => (YH - y) * PX,
    SW = ZL * 2 * PX;
  for (const [oy, flip] of [
    [0, 0],
    [36, 1],
  ]) {
    /* Seiten: 0 = Front rechts, 1 = gespiegelt */
    const F = z => (flip ? SW - UVS(z) : UVS(z));
    x.save();
    x.translate(0, oy);
    rect(b, 0, 0, 102, 35);
    rect(sh, 0, Y(0.42), 102, 14);
    poly(a1, [
      [F(2.1), Y(0.62)],
      [F(-2.1), Y(0.86)],
      [F(-2.1), Y(0.66)],
      [F(2.1), Y(0.5)],
    ]);
    poly(a2, [
      [F(2.1), Y(0.5)],
      [F(-2.1), Y(0.66)],
      [F(-2.1), Y(0.58)],
      [F(2.1), Y(0.45)],
    ]);
    poly(G, [
      [F(s.ws - 0.1), Y(s.belt)],
      [F(s.rf), Y(s.roof - 0.07)],
      [F(s.rr), Y(s.roof - 0.07)],
      [F(s.cr + 0.12), Y(s.belt)],
    ]);
    poly(gl2, [
      [F(s.ws - 0.22), Y(s.belt + 0.05)],
      [F(s.rf), Y(s.roof - 0.12)],
      [F(s.rf - 0.28), Y(s.roof - 0.12)],
      [F(s.ws - 0.7), Y(s.belt + 0.05)],
    ]);
    rect(b, F(-0.62) - 1, Y(s.roof), 3, Y(s.belt) - Y(s.roof));
    rect(sh, F(-0.62), Y(s.belt), 1, 14);
    rect(sh, F(0.62), Y(s.belt), 1, 14);
    for (const z of [1.3, -1.28]) {
      x.fillStyle = '#17141d';
      x.beginPath();
      for (let j = 0; j < 11; j++) {
        const r = Math.sqrt(100 - (10 - j) ** 2);
        x.fillRect(Math.round(F(z) - r), Math.round(Y(0.33)) - 10 + j, Math.round(r * 2), 1);
      }
      x.fillRect(Math.round(F(z) - 10), Math.round(Y(0.33)), 20, 10);
    }
    rect('#fff', F(-0.02) - 7, Y(0.86), 14, 11);
    text(x, nr, F(-0.02) + 0.5, Y(0.86) + 2, 1, '#1b1420', 0.5, null);
    rect('#ffb03a', flip ? 0 : 99, Y(0.62), 3, 2);
    rect('#d5241f', flip ? 99 : 0, Y(0.8), 3, 3);
    x.restore();
  }
  /* Dach/Haube: v = Länge, Heck oben */
  x.save();
  x.translate(106, 0);
  const Z = z => (z + ZL) * PX;
  rect(b, 0, 0, 44, 102);
  rect(a1, 14, 0, 5, 102);
  rect(a2, 25, 0, 5, 102);
  rect(G, 3, Z(s.rf), 38, Z(s.ws) - Z(s.rf));
  rect(gl2, 7, Z(s.rf) + 4, 12, 4);
  rect(G, 5, Z(s.cr), 34, Z(s.rr) - Z(s.cr));
  rect(gl2, 9, Z(s.cr) + 3, 14, 3);
  rect(sh, 0, Z(s.ws), 44, 1);
  rect(G, 9, Z(1.2), 9, 5);
  rect(G, 26, Z(1.2), 9, 5);
  rect(sh, 17, Z(-0.3), 10, 6);
  rect('#fff', 15, Z(-0.85), 14, 10);
  text(x, nr, 22.5, Z(-0.85) + 2, 1, '#1b1420', 0.5, null);
  x.restore();
  /* Heck und Front */
  x.save();
  x.translate(154, 0);
  rect(b, 0, 0, 44, 35);
  rect(G, 6, Y(s.roof - 0.08), 32, Y(s.tail + 0.02) - Y(s.roof - 0.08));
  rect(gl2, 9, Y(s.roof - 0.12), 9, 3);
  rect(a1, 0, Y(0.62), 44, 3);
  rect(sh, 0, Y(0.46), 44, 12);
  rect('#1b1420', 0, Y(0.3), 44, 5);
  rect('#d5241f', 1, Y(0.84), 10, 5);
  rect('#d5241f', 33, Y(0.84), 10, 5);
  rect('#ffb03a', 1, Y(0.84), 3, 5);
  rect('#ffb03a', 40, Y(0.84), 3, 5);
  rect('#fff', 15, Y(0.8), 14, 5);
  rect('#1b1420', 17, Y(0.8) + 2, 10, 1);
  rect('#b9b9c4', 34, Y(0.28), 4, 3);
  x.restore();
  x.save();
  x.translate(154, 36);
  rect(b, 0, 0, 44, 35);
  rect(G, 4, Y(s.roof - 0.06), 36, Y(s.belt) - Y(s.roof - 0.06));
  rect('#1b1420', 11, Y(0.68), 22, 5);
  rect('#fff3b8', 1, Y(0.7), 9, 6);
  rect('#fff3b8', 34, Y(0.7), 9, 6);
  rect(sh, 0, Y(0.42), 44, 12);
  for (const i of [3, 13, 24, 34]) {
    rect('#fff3b8', i, Y(0.46), 7, 6);
    rect('#c9b98a', i, Y(0.46) + 5, 7, 1);
  }
  x.restore();
  rect('#1d1a22', 200, 0, 24, 24);
  rect('#e8d28a', 206, 6, 12, 12);
  rect('#8d7434', 211, 6, 2, 12);
  rect('#8d7434', 206, 11, 12, 2);
  rect('#1d1a22', 211, 11, 2, 2);
  rect('#1d1a22', 226, 0, 12, 24);
  rect('#35313d', 226, 0, 12, 3);
  rect('#35313d', 226, 12, 12, 3);
  rect(a1, 240, 0, 12, 24);
  rect(b, 240, 0, 12, 6);
  return texture(c, false);
}
function carMesh(hatch) {
  const a = [],
    s = carShape(hatch),
    R = XW * 0.8,
    g = v => [v, v, v];
  const side = (p, x1) => [x1 < 0 ? UVS(p[0]) / TW : (ZL * 2 * PX - UVS(p[0])) / TW, ((YH - p[1]) * PX + (x1 < 0 ? 0 : 36)) / TH];
  const top = p => [(106 + 22 - (p[0] / XW) * 21.5) / TW, clamp((p[2] + ZL) * PX, 0.5, 101) / TH];
  const end = (p, f) => [(154 + 22 + (((f ? 1 : -1) * p[0]) / XW) * 21.5) / TW, ((YH - p[1]) * PX + (f ? 36 : 0)) / TH];
  const face = (pts, uvf, c) => {
    for (const i of [0, 1, 2, 0, 2, 3]) vtx(a, ...pts[i], ...uvf(pts[i]), c);
  };
  /* Unterkörper-Kontur [z, y] vorn nach hinten */
  const lo = [
    [ZL, 0.22],
    [ZL, s.hood - 0.08],
    [ZL - 0.15, s.hood],
    [s.ws, s.belt],
    [s.cr, s.tail + (hatch ? 0.02 : 0)],
    [-ZL + 0.05, s.tail],
    [-ZL, 0.28],
  ];
  for (const q of [-1, 1]) {
    const X = q * XW;
    for (let i = 1; i < lo.length - 1; i++) {
      const A = lo[i],
        B = lo[i + 1];
      face(
        [
          [X, 0.2, A[0]],
          [X, 0.2, B[0]],
          [X, B[1], B[0]],
          [X, A[1], A[0]],
        ],
        p => side([p[2], p[1]], q),
        g(0.86),
      );
    }
    face(
      [
        [X, s.belt, s.ws],
        [X * 0.8, s.roof, s.rf],
        [X * 0.8, s.roof, s.rr],
        [X, s.tail, s.cr],
      ],
      p => side([p[2], p[1]], q),
      g(0.92),
    );
  }
  const strip = (A, B, w1, w2, uvf, c) =>
    face(
      [
        [-w1, A[1], A[0]],
        [w1, A[1], A[0]],
        [w2, B[1], B[0]],
        [-w2, B[1], B[0]],
      ],
      uvf,
      c,
    );
  strip(lo[0], lo[1], XW, XW, p => end(p, 1), g(0.95));
  strip(lo[1], lo[2], XW, XW, p => end(p, 1), g(1));
  strip(lo[2], lo[3], XW, XW, top, g(1.08));
  strip([s.ws, s.belt], [s.rf, s.roof], XW, R, top, g(1.02));
  strip([s.rf, s.roof], [s.rr, s.roof], R, R, top, g(1.14));
  strip([s.rr, s.roof], [s.cr, s.tail], R, XW, p => end(p, 0), g(0.95));
  strip([s.cr, s.tail], [-ZL + 0.05, s.tail], XW, XW, top, g(1.08));
  strip([-ZL + 0.05, s.tail], [-ZL, 0.28], XW, XW, p => end(p, 0), g(0.9));
  /* Spoiler */
  const W = hatch ? 0.72 : 0.84,
    zy = hatch ? [-1.3, 1.45, -1.62, 1.5] : [-1.72, 1.2, -2.12, 1.25],
    sp = () => [246 / TW, 14 / TH],
    bk = () => [246 / TW, 3 / TH];
  face(
    [
      [-W, zy[1], zy[0]],
      [W, zy[1], zy[0]],
      [W, zy[3], zy[2]],
      [-W, zy[3], zy[2]],
    ],
    sp,
    g(1.1),
  );
  face(
    [
      [-W, zy[3], zy[2]],
      [W, zy[3], zy[2]],
      [W, zy[3] - 0.09, zy[2]],
      [-W, zy[3] - 0.09, zy[2]],
    ],
    bk,
    g(0.95),
  );
  for (const q of [-W + 0.05, W - 0.05])
    face(
      [
        [q, zy[1] + 0.02, zy[0]],
        [q, zy[3], zy[2]],
        [q, s.tail - 0.02, zy[2] + 0.1],
        [q, s.tail - 0.02, zy[0]],
      ],
      bk,
      g(0.8),
    );
  for (const q of [-1, 1]) {
    const X = q * (XW + 0.1);
    face(
      [
        [X, 0.98, 0.62],
        [q * XW * 0.95, 0.98, 0.62],
        [q * XW * 0.95, 0.86, 0.62],
        [X, 0.86, 0.62],
      ],
      bk,
      g(0.8),
    );
  } /* Spiegel */
  for (const q of [-1, 1])
    for (const z of [-1.75, 0.85])
      face(
        [
          [q * 0.5, 0.26, z],
          [q * 0.9, 0.26, z],
          [q * 0.9, 0.02, z - 0.05],
          [q * 0.5, 0.02, z - 0.05],
        ],
        () => [243 / TW, 14 / TH],
        g(0.7),
      ); /* Schmutzfänger */
  return mesh(a);
}
function wheelMesh() {
  const a = [],
    n = 10,
    r = 0.33,
    w = 0.13;
  for (let i = 0; i < n; i++) {
    const p = (i / n) * TAU,
      q = ((i + 1) / n) * TAU,
      P = [Math.cos(p) * r, Math.sin(p) * r],
      Q = [Math.cos(q) * r, Math.sin(q) * r];
    for (const X of [-w, w])
      for (const [y, z] of [[0, 0], P, Q]) vtx(a, X, y, z, (212 + (z / r) * 12) / TW, (12 - (y / r) * 12) / TH, W3);
    const l = 0.8 + 0.3 * Math.max(0, Math.sin(p));
    quad(
      a,
      [-w, ...P],
      [w, ...P],
      [w, ...Q],
      [-w, ...Q],
      [226 / TW, ((i % 2) * 12) / TH, 238 / TW, ((i % 2) * 12) / TH + 12 / TH],
      [l, l, l],
    );
  }
  return mesh(a);
}

/* ---------- Himmel ---------- */
function skyTex(st) {
  const W = 512,
    H = 128,
    c = canvas(W, H),
    x = c.getContext('2d'),
    [a, b, d] = st.sky.map(hex),
    mix = (p, q, t) => p.map((v, i) => lerp(v, q[i], t)),
    css = v => `rgb(${v.map(q => (q * 255) | 0)})`,
    R = rng(st.seed);
  const per = (i, s, o) => {
    let v = 0;
    for (let k = 1; k < 7; k++) v += Math.sin((i / W) * TAU * (k * s + (k > 3 ? 3 : 1)) + s * 7 + k * o) / k;
    return v;
  };
  for (let j = 0; j < H; j++) {
    const t = (Math.floor(j / 6) * 6) / 100;
    x.fillStyle = css(t < 0.55 ? mix(a, b, t / 0.55) : mix(b, d, Math.min(1, (t - 0.55) / 0.42)));
    x.fillRect(0, j, W, 1);
  }
  if (st.night) {
    for (let n = 0; n < 170; n++) {
      x.fillStyle = R() < 0.3 ? '#ffffff' : '#8f9fd8';
      x.fillRect((R() * W) | 0, (R() * 78) | 0, 1, 1);
    }
    /* Nordlicht: zwei Vorhänge, unten hell und nach oben ausgefranst */
    for (const [o, y0, c1, c2] of [
      [0, 64, '#37b58c', '#23706f'],
      [3, 50, '#4aa59c', '#4c3c8c'],
    ])
      for (let i = 0; i < W; i++) {
        const w = per(i, 2, o + 1) * 5,
          len = 12 + Math.abs(per(i, 9, o)) * 9;
        if (per(i, 1, o + 2) < -0.5) continue;
        for (let j = 0; j < len; j++) {
          if ((i + j * 2) % 4 < (j / len) * 4) continue;
          x.fillStyle = j < len * 0.4 ? c1 : c2;
          x.fillRect(i, (y0 + w - j) | 0, 1, 1);
        }
      }
  }
  for (let n = 0; n < (st.night ? 0 : 15); n++) {
    const cx = R() * W,
      cy = 12 + R() * 58,
      s = 0.5 + cy / 70;
    for (let k = 0; k < 9; k++) {
      const w = (8 + R() * 22) * s,
        o = (R() - 0.5) * 46 * s,
        h = 2 + R() * 4 * s;
      for (const wx of [-W, 0, W]) {
        x.fillStyle = '#ffffff';
        x.fillRect((cx + o - w / 2 + wx) | 0, (cy - h) | 0, w | 0, (h + 2) | 0);
        x.fillStyle = css(mix(b, [1, 1, 1], 0.55));
        x.fillRect((cx + o - w / 2 + 2 + wx) | 0, (cy + 1) | 0, w | 0, 2);
      }
    }
  }
  st.hills.forEach((col, l) => {
    const C = hex(col);
    for (let i = 0; i < W; i++) {
      const step = st.mesa && !l ? 4 : 1,
        hh = l
          ? st.sea
            ? 3
            : 9 + per(i, 3, 2.1) * 3
          : st.snow
            ? 28 + per(i, 5, 1.3) * 9 + Math.abs(per(i, 11, 3)) * 5
            : 17 + per(i, 2, 1.3) * 6,
        y = 106 - Math.round(hh / step) * step;
      for (let j = Math.floor(y); j < H; j++) {
        const sn = st.snow && !l && j - y < 9 + per(i, 17, 1) * 4;
        x.fillStyle = sn
          ? per(i + 3, 5, 1.3) > per(i, 5, 1.3)
            ? st.night
              ? '#8c9bd0'
              : '#f4f6fc'
            : st.night
              ? '#6c7ab4'
              : '#c4d0ea'
          : css(mix(C, hex(st.fog), st.sea && l ? 0.15 : clamp((j - 84) / 30, 0, 1) * 0.8));
        x.fillRect(i, j, 1, 1);
      }
    }
  });
  return texture(c, true);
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
  /* Boden: flach schattierte Dreiecke */
  const g1 = hex(st.ground),
    g2 = hex(st.ground2),
    rk = hex(st.rock);
  const sun = [0.45, 0.75, 0.48];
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
      for (const tri of [
        [0, 1, 2],
        [2, 1, 3],
      ]) {
        const p = tri.map(q => {
          const a = i + (q & 1),
            b = j + (q >> 1);
          return [x0 + a * C, Hh[b * (nx + 1) + a], z0 + b * C];
        });
        const e = p[1].map((v, k) => v - p[0][k]),
          f = p[2].map((v, k) => v - p[0][k]);
        let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1);
        n = n.map(v => v / l);
        const li = 0.52 + 0.55 * Math.max(0, n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2]),
          steep = smooth(0.86, 0.7, n[1]),
          t = smooth(-0.4, 0.5, noise(p[0][0] / 28, p[0][2] / 28 + 40));
        const sn = st.snow && !st.night ? smooth(46, 62, p[0][1] + noise(p[0][0] / 15, p[0][2] / 15) * 5) : 0,
          col = [0, 1, 2].map(k => lerp(lerp(lerp(g1[k], g2[k], t), rk[k], steep), 0.97, sn) * li * 1.12);
        for (const q of p) {
          vtx(gv, q[0], q[1], q[2], q[0] / 9, q[2] / 9, col);
        }
      }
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
          [v0 * 1.3, 0, v1 * 1.3, 0.4],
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
      nm = n === 'fichte' && st.snow && hAt(x, z) > 30 ? 'schneetanne' : n;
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
        const w = [(SPR[st.houses][0] * 512 + 2) / 512, (SPR[st.houses][1] * 512 + 1) / 512];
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
  world = {
    si,
    crowd,
    st,
    T,
    hAt,
    tiles: list,
    sky: skyTex(st),
    fog: hex(st.fog),
    fogR: st.density > 2 ? [70, 230] : [100, 250],
  };
  return world;
}
/* Textur zu einer Kachelschicht. Das Wasser wechselt zwischen zwei Bildern und glitzert dadurch */
const layerTex = k =>
  k === 'ground'
    ? TEX.ground
    : k === 'atlas'
      ? TEX.atlas
      : k === 'water'
        ? TEX.water[(performance.now() / 420) & 1]
        : roadT[k + !!world.st.bright];
