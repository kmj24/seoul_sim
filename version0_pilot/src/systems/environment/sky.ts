import * as T from 'three'
import type { Daylight } from './daylight'

// 하늘은 카메라를 중심으로 한 구이다. 태양과 조명이 같은 방향 벡터를 쓴다.
export function makeSky() {
  const uniforms = {
    day: { value: 0 },
    sunDir: { value: new T.Vector3() },
    dusk: { value: 0 },
    night: { value: 0 },
  }
  const mesh = new T.Mesh(
    new T.SphereGeometry(650, 48, 24),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
    varying vec3 direction;
    void main(){
     direction=position;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec3 direction;
    uniform vec3 sunDir;
    uniform float day;
    uniform float dusk,night;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
        mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(direction);
      float h=max(0.,d.y);
      // 화면에 표시할 색을 sRGB로 직접 보간한다.
      vec3 horizon=mix(mix(vec3(.19,.26,.49),vec3(.87,.96,1.),day),vec3(1.,.73,.43),dusk);
      vec3 zenith=mix(mix(vec3(.01,.025,.11),vec3(.21,.54,.95),day),vec3(.29,.19,.54),dusk);
      vec3 sky=mix(horizon,zenith,smoothstep(.02,.61,h));
      float dist=length(d-sunDir);
      vec3 pink=vec3(1.,.34,.38);
      sky=mix(sky,pink,dusk*.65*exp(-38.*pow(abs(h-.26),2.)));
      vec2 p=d.xz/max(.04,h)*vec2(1.9,2.5);
      float clouds=smoothstep(.59,.85,.56*noise(p)+.29*noise(p*2.1)+.15*noise(p*5.));
      sky=mix(sky,mix(vec3(1.),vec3(1.,.55,.38),dusk),clouds*.47*(1.-night)*smoothstep(.02,.21,h));
      sky+=vec3(.48,.38,.19)*exp(-dist*4.8)*dusk;
      sky+=vec3(1.,.82,.45)*(1.-smoothstep(.037,.04,dist))*2.5;
      // 낮에는 별과 달의 색 계산을 완전히 건너뛴다.
      if(night>0.){
      vec2 stars=vec2(atan(d.x,-d.z),asin(d.y))*105.;
      sky+=night*step(.985,hash(floor(stars)))*(1.-smoothstep(.03,.17,length(fract(stars)-.5)));
      float moon=length(d-normalize(vec3(.98,.39,-.56)));
      sky+=night*vec3(.74,.85,1.)*(.25*exp(-moon*17.)+1.-smoothstep(.026,.028,moon));
      }
      // 반사 텍스처에는 선형 색을, 화면에는 sRGB를 기록한다.
      gl_FragColor=sRGBTransferEOTF(vec4(sky,1.));
      #include <colorspace_fragment>

    }`,
    }),
  )
  mesh.renderOrder = -2
  return {
    mesh,
    update(s: Daylight) {
      uniforms.day.value = s.day
      uniforms.sunDir.value.copy(s.direction)
      uniforms.dusk.value = s.dusk
      uniforms.night.value = s.night
    },
  }
}
