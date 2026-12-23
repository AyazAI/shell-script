// A very small WebGL2 renderer for one shell.
import { mouth, turnsFor } from './shell.js';
import { PH, AR, TURNS } from './skin.js';
const VS = `#version 300 es
in vec3 p; in vec3 q; in vec2 uv; uniform mat3 R; uniform vec2 asp; uniform vec3 off; uniform float zoom; out vec3 n; out vec2 v; out vec3 w;
void main(){ vec3 c=R*(p-off)*zoom; w=c; n=R*q; v=uv; float d=1.0/(1.0-c.z*0.16); gl_Position=vec4(c.xy*d*asp,-c.z*0.18,1.0); }`;
const FS = `#version 300 es
precision highp float; in vec3 n; in vec2 v; in vec3 w; uniform sampler2D tex; uniform float bump; uniform vec3 nacre; out vec4 o;
vec2 at(vec2 a){ float t=a.x; float u=t<0.0?fract(t)/3.0:t<${TURNS.toFixed(1)}?t/${TURNS.toFixed(1)}:(${(TURNS - 1).toFixed(1)}+fract(t))/${TURNS.toFixed(1)}; return vec2(clamp(u,0.002,0.998),a.y); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
void main(){ vec3 N=normalize(n); bool back=!gl_FrontFacing; vec3 c=lin(texture(tex,at(v)).rgb);
 vec3 V=normalize(vec3(-w.x*.16,-w.y*.16,1.0));
 if(back){ N=-N; }
 else { float e=dot(texture(tex,at(v)).rgb,vec3(.33)); vec3 dx=dFdx(w),dy=dFdy(w); float hx=dFdx(e),hy=dFdy(e); if(abs(hx)<.35&&abs(hy)<.35){ vec3 r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(hx*r1+hy*r2); float m=max(abs(det),1e-7); vec3 G=g/m*bump; float l=length(G); if(l>.7)G*=.7/l; N=normalize(N-G);} }
 vec3 L=normalize(vec3(-.45,.75,.62)),L2=normalize(vec3(.8,-.1,.45)); float d=max(0.,dot(N,L)),d2=max(0.,dot(N,L2));
 float sky=.5+.5*N.y; vec3 amb=mix(vec3(.34,.20,.17),vec3(.62,.58,.58),sky);
 vec3 H=normalize(L+V); float sp=pow(max(0.,dot(N,H)),46.)*.34; float fr=pow(1.-max(0.,dot(N,V)),4.);
 if(back){ float a=dot(N,V); c=nacre*(.86+.14*cos(vec3(0.,1.7,3.4)+a*7.+w.y*3.)); float deep=smoothstep(0.,.42,v.x); c*=mix(1.,.16,deep); sp*=1.6; }
 vec3 k=c*(amb*.95+vec3(1.12,1.05,.96)*d*1.12+vec3(.95,.55,.45)*d2*.28)+sp+fr*vec3(.95,.70,.62)*.20;
 k=k/(1.+max(0.,max(k.r,max(k.g,k.b))-.82)*.55); o=vec4(pow(k,vec3(1./2.2)),1.); }`;
export function stage(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true }); if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
  const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
  const U = n => gl.getUniformLocation(P, n), vb = gl.createBuffer(), ib = gl.createBuffer(), u = { R: U('R'), asp: U('asp'), off: U('off'), zoom: U('zoom'), bump: U('bump'), nacre: U('nacre') }; let count = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); for (const [n, s, o] of [['p', 3, 0], ['q', 3, 12], ['uv', 2, 24]]) { const a = gl.getAttribLocation(P, n); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, s, gl.FLOAT, false, 32, o); }
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.enable(gl.DEPTH_TEST);
  return { gl,
    skin(s) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, s.w, s.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); },
    // end: the age of the shell in turns (0 = as in the photo, -2 = two turns younger)
    mesh(k, end = 0, hand = 1) { const m = tube(k, end, hand); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.DYNAMIC_DRAW); count = m.i.length; gl.frontFace(hand > 0 ? gl.CCW : gl.CW); return m; },
    draw(R, off, zoom, bump = .02, nacre = [.98, .80, .72]) { const w = canvas.width, h = canvas.height, s = Math.min(w, h); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniformMatrix3fv(u.R, false, R); gl.uniform2f(u.asp, s / w, s / h); gl.uniform3fv(u.off, off); gl.uniform1f(u.zoom, zoom); gl.uniform1f(u.bump, bump); gl.uniform3fv(u.nacre, nacre); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); } };
}
// vertices: position 3, normal 3, turns back from the mouth of the photo, round the tube
export function tube(k, end = 0, hand = 1, per = 64, ar = 56) {
  const T = turnsFor(k.W, .006, 13), rows = Math.ceil(T * per) + 1, V = new Float32Array(rows * (ar + 1) * 8), I = new Uint32Array((rows - 1) * ar * 6), g0 = Math.pow(k.W, end);
  const M = []; for (let j = 0; j <= ar; j++) M.push(mouth(k, j / ar * 2 * Math.PI)); const at = (g, a, m) => { const r = g * Math.max(0, 1 + m[0]); return [r * Math.cos(a), r * Math.sin(a), g * (m[1] - k.T)]; };
  for (let i = 0; i < rows; i++) { const t = -T * (1 - i / (rows - 1)), g = g0 * Math.pow(k.W, t), a = -hand * 2 * Math.PI * (t + end), ln = Math.log(k.W);
    for (let j = 0; j <= ar; j++) { const m = M[j], p = at(g, a, m), m1 = M[(j + 1) % ar], m0 = M[(j - 1 + ar) % ar], dr = Math.max(0, 1 + m1[0]) - Math.max(0, 1 + m0[0]), dz = m1[1] - m0[1], c = Math.cos(a), s = Math.sin(a), S = [dr * c, dr * s, dz], w = -hand * 2 * Math.PI, D = [p[0] * ln - p[1] * w, p[1] * ln + p[0] * w, p[2] * ln];
      let n = [S[1] * D[2] - S[2] * D[1], S[2] * D[0] - S[0] * D[2], S[0] * D[1] - S[1] * D[0]]; const l = (Math.hypot(...n) || 1) * hand; const o = (i * (ar + 1) + j) * 8; V[o] = p[0]; V[o + 1] = p[1]; V[o + 2] = p[2]; V[o + 3] = n[0] / l; V[o + 4] = n[1] / l; V[o + 5] = n[2] / l; V[o + 6] = -(t + end); V[o + 7] = j / ar; } }
  let q = 0; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < ar; j++) { const a = i * (ar + 1) + j, b = a + 1, c = a + ar + 1, d = c + 1; I[q++] = a; I[q++] = b; I[q++] = c; I[q++] = b; I[q++] = d; I[q++] = c; }
  return { v: V, i: I, rows, ar, T };
}
export { PH, AR };
