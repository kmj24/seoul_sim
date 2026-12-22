import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { lake } from '../../systems/city/district'
import type { Daylight } from '../../systems/environment/daylight'

// 반사 카메라는 평면에 고정한다. 작은 파도는 표면에서 반사 영상을 읽는 위치만 흔든다.
const shader = {
  name: 'Lake',
  uniforms: {
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    color: { value: null },
    clock: { value: 0 },
    waves: { value: true },
    mirror: { value: true },
    mist: { value: 0 },
    haze: { value: new T.Color() },
    sun: { value: new T.Vector3() },
    glow: { value: new T.Color() },
  },
  vertexShader: `
 uniform mat4 textureMatrix;
 varying vec4 projected;
 varying vec3 world;
 void main(){
  vec4 local=vec4(position,1.);
  projected=textureMatrix*local;
  world=(modelMatrix*local).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
  fragmentShader: `
 uniform sampler2D tDiffuse;
 uniform bool waves,mirror;
 uniform float clock,mist;
 uniform vec3 color,haze,sun,glow;
 varying vec4 projected;
 varying vec3 world;
 float hash(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
 }
 float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
 }
 void main(){
  vec3 eye=cameraPosition-world;
  float dist=length(eye);
  vec3 v=normalize(eye);
  vec2 slope=vec2(0.);
  if(waves){
   vec2 p=world.xz*vec2(.77,3.6);
   float t=clock;
   float swell=noise(p+vec2(.3,.72)*t);
   float ripple=noise(p*2.8-vec2(.55,1.5)*t);
   slope=vec2(noise(p.yx*1.3+.65*t)*.09,.16*swell+.092*ripple);
  }
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  float facing=clamp(dot(v,n),0.,1.);
  float fresnel=pow(1.-facing,3.);
  vec3 water=color*(.86+.38*fresnel+2.*slope.y);
  if(mirror){
   vec2 uv=projected.xy/projected.w+slope*vec2(.20,.46);
   vec3 reflected=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
   water=mix(water,reflected,.32+.5*fresnel);
  }
  float spec=clamp(dot(reflect(-v,n),sun),0.,1.);
  water+=glow*(.32*pow(spec,100.)+1.45*pow(spec,1800.));
  gl_FragColor=vec4(mix(water,haze,1.-exp(-mist*mist*dist*dist)),1.);
  #include <colorspace_fragment>
 }`,
}

export function makeWater() {
  const shape = new T.PlaneGeometry(lake.right - lake.left, lake.far - lake.near)
  const mesh = new Reflector(shape, { textureWidth: 512, textureHeight: 330, multisample: 0, shader })
  mesh.position.set((lake.left + lake.right) / 2, -0.38, (lake.near + lake.far) / 2)
  mesh.rotation.x = -Math.PI / 2
  const u = (mesh.material as T.ShaderMaterial).uniforms
  const reflect = mesh.onBeforeRender
  mesh.onBeforeRender = (...args) => {
    if (u.mirror.value) reflect.call(mesh, ...args)
  }
  return {
    mesh,
    set(s: Daylight, fog: T.FogExp2, waves: boolean, mirror: boolean) {
      u.waves.value = waves
      u.mirror.value = mirror
      u.color.value.set(0x10264c).lerp(new T.Color(0x168fac), s.day).lerp(new T.Color(0x37568a), s.dusk)
      u.mist.value = fog.density
      u.haze.value.copy(fog.color)
      u.sun.value.copy(s.direction)
      u.glow.value.copy(s.direct).multiplyScalar(s.intensity * 0.66)
    },
    time(seconds: number) {
      u.clock.value = seconds
    },
    dispose() {
      mesh.removeFromParent()
      mesh.dispose()
      shape.dispose()
    },
  }
}
