// The picture after the scene is drawn: soft dark corners (ambient occlusion), sunlight hanging in the air, film-like tones, and a finer picture whenever nothing moves.
import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const vertexShader = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,1.,1.); }', halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const mat = (fragmentShader, uniforms, more) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest:false, depthWrite:false, ...more });
export function createFilm(renderer, scene, cam, sun, { phone = false } = {}) {
  const size = new T.Vector2(), U = v => ({ value:v }), target = (o = {}) => new T.WebGLRenderTarget(1, 1, { type:T.HalfFloatType, depthBuffer:false, ...o });
  const main = target({ depthBuffer:true, samples:4, depthTexture:new T.DepthTexture(1, 1, T.FloatType) }), fx = target(), soft = target(), done = target(), quad = new FullScreenQuad();
  const lens = { tDepth:U(main.depthTexture), uInv:U(cam.projectionMatrixInverse), uProj:U(cam.projectionMatrix), uPx:U(new T.Vector2()) };
  const look = mat(`uniform highp sampler2D tDepth; uniform highp sampler2DShadow tSun; uniform mat4 uInv,uProj,uWorld,uSunM; uniform vec2 uPx; uniform vec3 uSunD; uniform float uR,uReach,uAir,uSeed; varying vec2 v;
vec3 at(vec2 p){ vec4 q=uInv*vec4(vec3(p,texture2D(tDepth,p).x)*2.-1.,1.); return q.xyz/q.w; }
void main(){ float d=texture2D(tDepth,v).x, n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uSeed), ao=1.; vec3 P=at(v);
 float far=-P.z;
 if(d<1.&&far<420.){ vec3 a=at(v+vec2(uPx.x,0.))-P, b=P-at(v-vec2(uPx.x,0.)), c=at(v+vec2(0.,uPx.y))-P, e=P-at(v-vec2(0.,uPx.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e)); if(dot(N,P)>0.) N=-N;
  float s=0., px=min(uR*uProj[1][1]*.5/far,.16); for(int i=0;i<10;i++){ float r=sqrt((float(i)+n)/10.), t=(float(i)+n)*2.39996+n*6.2832; vec3 D=at(v+vec2(cos(t)*uProj[0][0]/uProj[1][1],sin(t))*r*px)-P; float l=length(D); s+=max(0.,dot(D,N)/(l+1e-4)-.12-far*.0004)*smoothstep(uR*1.6,uR*.4,l); }
  ao=mix(clamp(1.-s*.24,.25,1.),1.,smoothstep(220.,420.,far)); }
 float air=0.; if(uAir>.0){ vec3 A=uWorld[3].xyz, B=(uWorld*vec4(P,1.)).xyz-A; float L=length(B), M=min(L,uReach); vec3 V=B/L; float k=dot(V,uSunD), g=.62, ph=(1.-g*g)/pow(1.+g*g-2.*g*k,1.5)*.25+.12;
  for(int i=0;i<14;i++){ vec4 s=uSunM*vec4(A+V*M*(float(i)+n)/14.,1.); vec3 q=s.xyz/s.w; float in_=step(abs(q.x-.5),.5)*step(abs(q.y-.5),.5)*step(q.z,1.); air+=mix(1.,texture(tSun,vec3(q.xy,min(q.z,1.)-.0006)),in_); }
  air*=ph*(M/uReach)/14.*uAir; }
 gl_FragColor=vec4(ao,air,min(far,6e4),1.); }`, { ...lens, tSun:U(null), uWorld:U(cam.matrixWorld), uSunM:U(sun.shadow.matrix), uSunD:U(new T.Vector3()), uR:U(3), uReach:U(300), uAir:U(0), uSeed:U(0) });
  const blur = mat(`uniform sampler2D t; uniform vec2 uPx; varying vec2 v; void main(){ vec4 c=texture2D(t,v); vec3 s=vec3(c.x,0.,1.)*.05; for(int i=0;i<4;i++) for(int j=0;j<4;j++){ vec4 k=texture2D(t,v+(vec2(i,j)-1.5)*uPx); float w=exp(-abs(k.z-c.z)*6./(1.+c.z*.08)); s+=vec3(k.xy*vec2(w,1.),w); } gl_FragColor=vec4(s.x/max(s.z,1e-3),s.y/16.,c.z,1.); }`, { t:U(fx.texture), uPx:U(new T.Vector2()) });
  // Tones: AgX, the curve film renderers use. Bright glass and lamps roll off to white instead of turning into flat colour.
  const develop = mat(`${T.ShaderChunk.tonemapping_pars_fragment}
uniform sampler2D t,tFx; uniform vec3 uSun; uniform float uFx,uDark,uPart; varying vec2 v;
void main(){ vec3 c=max(texture2D(t,v).rgb,0.), f=texture2D(tFx,v).xyz; if(uFx>.5){ c*=mix(1.,f.x,.85); c+=uSun*f.y; }
 c=AgXToneMapping(c); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); // to screen values
 c=mix(c,c*c*(3.-2.*c),.42); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.16-.1*uDark); // AgX is flat by design: give back contrast and a little colour
 c*=1.-.13*pow(length((v-.5)*vec2(1.05,1.)),2.4)*2.; gl_FragColor=vec4(c,uPart); }`, { t:U(main.texture), tFx:U(soft.texture), uSun:U(new T.Color()), uFx:U(1), uDark:U(0), uPart:U(1), toneMappingExposure:U(1) }, { toneMapped:false, transparent:true, blending:T.NormalBlending });
  const screen = mat(`uniform sampler2D t; uniform vec2 uPx; varying vec2 v; void main(){ vec3 c=texture2D(t,v).rgb, a=texture2D(t,v+vec2(uPx.x,0.)).rgb, b=texture2D(t,v-vec2(uPx.x,0.)).rgb, d=texture2D(t,v+vec2(0.,uPx.y)).rgb, e=texture2D(t,v-vec2(0.,uPx.y)).rgb;
 vec3 lo=min(c,min(min(a,b),min(d,e))), hi=max(c,max(max(a,b),max(d,e))); c=clamp(c+(c*4.-a-b-d-e)*.11,lo-.02,hi+.02); // crisp, never with halos
 gl_FragColor=vec4(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/190.,1.); }`, { t:U(done.texture), uPx:U(new T.Vector2()) }, { toneMapped:false });
  const pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };
  let last = null; const MANY = phone ? 10 : 28, wide = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3();
  function draw({ inside, dark }, i) { const keep = renderer.autoClear; renderer.getDrawingBufferSize(size); if (size.x !== main.width || size.y !== main.height) { main.setSize(size.x, size.y); done.setSize(size.x, size.y); const w = Math.ceil(size.x / 2), h = Math.ceil(size.y / 2); fx.setSize(w, h); soft.setSize(w, h); lens.uPx.value.set(1 / size.x, 1 / size.y); screen.uniforms.uPx.value.copy(lens.uPx.value); blur.uniforms.uPx.value.set(1 / w, 1 / h); }
    renderer.setRenderTarget(main); renderer.render(scene, cam); film.info = { ...renderer.info.render };
    const u = look.uniforms, map = sun.shadow.map?.depthTexture, on = !film.lite && !!map; if (on) { u.tSun.value = map; u.uSunD.value.copy(sun.position).sub(sun.target.position).normalize(); u.uR.value = inside ? .7 : 3.2; u.uReach.value = inside ? 26 : 320; u.uAir.value = (inside ? .16 : .045) * (1 - .8 * dark); u.uSeed.value = i * .618034 % 1; pass(look, fx); pass(blur, soft); }
    const p = develop.uniforms; p.uFx.value = on ? 1 : 0; p.uDark.value = dark; p.uSun.value.copy(sun.color).multiplyScalar(sun.intensity); p.toneMappingExposure.value = inside ? film.exposure.inside : film.exposure.day + (film.exposure.night - film.exposure.day) * dark; p.uPart.value = 1 / (i + 1);
    renderer.autoClear = i === 0; pass(develop, done); renderer.autoClear = keep; pass(screen, null); }
  const film = { lite:false, info:null, exposure:{ inside:1.12, day:1.16, night:1.5 }, get still() { return last ? last.i : 0; }, many:MANY,
    render(o) { if (o.plain) { last = null; renderer.setRenderTarget(null); renderer.render(scene, cam); film.info = { ...renderer.info.render }; return; } // the floor plan stays a clean drawing
      last = { o, i:1 }; draw(o, 0); },
    /** One more look at a scene that stands still: shifted by a fraction of a pixel, from another point of the sun. The average has clean edges and soft shadows. */
    refine() { if (!last || last.i >= MANY || film.lite && last.i >= 8) return false; const i = last.i++, e = cam.projectionMatrix.elements, x = halton(i, 2) - .5, y = halton(i, 3) - .5, a = i * 2.39996, r = Math.sqrt((i % 14 + .5) / 14);
      e[8] += 2 * x / main.width; e[9] += 2 * y / main.height; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); wide.copy(sun.position); const move = !phone && !film.lite;
      if (move) { side.copy(sun.position).sub(sun.target.position); const R = side.length() * (last.o.inside ? .012 : .0075) * r; side.cross(up.set(0, 1, 0)).normalize(); up.copy(sun.position).sub(sun.target.position).cross(side).normalize(); sun.position.addScaledVector(side, Math.cos(a) * R).addScaledVector(up, Math.sin(a) * R); renderer.shadowMap.needsUpdate = true; }
      draw(last.o, i); if (move) sun.position.copy(wide); cam.updateProjectionMatrix(); return true; } };
  return film;
}
