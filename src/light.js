// Shared by every surface: correct sun shadows, and the ground textures from Blender (blender/kit/textures.py).
import * as T from 'three';
export const night = { value:0 }, tide = { value:0 }; // 0 day, 1 night; seconds for the river
// The models carry no surface directions (they are worked out per pixel), and three.js then skips the step that keeps a surface from shading itself. Without it, stripes appear.
const lit = T.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ]', '( directionalShadowMatrix[ i ] * vec4( shadowP + shadowN * directionalLightShadow.shadowNormalBias, 1. ) )');
if (lit === T.ShaderChunk.lights_fragment_begin) console.warn('three.js changed its shadow code: see src/light.js');
export function shadowFix(s, at) { s.fragmentShader = s.fragmentShader.replace('void main() {', '#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\nuniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];\n#endif\nvoid main() {').replace('#include <lights_fragment_begin>', `vec3 shadowP=${at}, shadowN=normalize(cross(dFdx(${at}),dFdy(${at})));\n` + lit); return s; }
// Ground surfaces: uGot turns from 0 to 1 once the pictures are there, so the page never waits for them
const blank = () => { const t = new T.DataTexture(new Uint8Array([155, 155, 155, 255]), 1, 1); t.needsUpdate = true; return t; };
export const ground = { uAs:{ value:blank() }, uAsN:{ value:blank() }, uGr:{ value:blank() }, uGrN:{ value:blank() }, uPv:{ value:blank() }, uPvN:{ value:blank() }, uGot:{ value:0 } };
export async function groundTextures(get) { await Promise.all([['uAs', 'asphalt'], ['uGr', 'grass'], ['uPv', 'paving']].flatMap(([u, f]) => [[u, f], [u + 'N', f + '-relief']]).map(async ([u, f]) => { const t = await get(f); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; ground[u].value = t; })); ground.uGot.value = 1; }
/** GLSL for grounds. Two samples at different sizes and angles hide the repeat; relief fades out before it can shimmer. */
export const GROUND = `uniform sampler2D uAs,uAsN,uGr,uGrN,uPv,uPvN; uniform float uGot; vec3 gSlope; float gRough;
vec3 asph(vec2 p,float near){ vec2 q=mat2(.8,.6,-.6,.8)*p; vec3 a=texture2D(uAs,p/3.).rgb, b=texture2D(uAs,q/11.7).rgb; vec3 n=texture2D(uAsN,p/3.).rgb; gSlope=vec3(n.r-.5,0.,n.g-.5)*near*uGot; gRough=mix(1.,n.b*2.,near*uGot); return mix(vec3(1.),a*mix(vec3(1.),b/.607,.55)/.607,uGot); }
vec3 turf(vec2 p,float near){ vec2 q=mat2(.6,.8,-.8,.6)*p; vec3 a=texture2D(uGr,p/2.4).rgb, b=texture2D(uGr,q/7.9).rgb; vec3 n=texture2D(uGrN,p/2.4).rgb; gSlope=vec3(n.r-.5,0.,n.g-.5)*near*uGot; gRough=1.; return mix(a,b,.4); }
vec3 pave(vec2 p,float near){ vec3 n=texture2D(uPvN,p/2.4).rgb; gSlope=vec3(n.r-.5,0.,n.g-.5)*near*uGot; gRough=mix(1.,n.b*2.,near*uGot); return mix(vec3(1.),texture2D(uPv,p/2.4).rgb/.607,uGot); }
`;
export const SLOPE = '\nnormal=normalize(normal-(viewMatrix*vec4(gSlope,0.)).xyz*1.1);';
