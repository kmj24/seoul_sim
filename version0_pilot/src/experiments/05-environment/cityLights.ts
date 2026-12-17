import * as T from 'three'
import type { District } from '../04-city/district'
import type { streets } from '../04-city/streets'

// 유리 외벽 상자를 찾아 표면 바로 앞에 창을 배치한다. 높이가 바뀌어도 층수는 같다.
function litWindows(view: ReturnType<typeof streets>, scale: number) {
  const matrices: T.Matrix4[] = [],
    colors: T.Color[] = []
  const matrix = new T.Matrix4()
  for (const model of [view.model, view.tower!]) {
    const tower = model === view.tower
    for (let i = 0; i < model.mesh.count; i++) {
      model.mesh.getMatrixAt(i, matrix)
      const [w, h, d, x, y, z] = [0, 5, 10, 12, 13, 14].map((j) => matrix.elements[j])
      if (Math.min(w, d) < 9 || h < 4 * scale) continue
      const rows = Math.round(h / (4 * scale))
      for (const alongX of [false, true])
        for (const side of [-1, 1]) {
          const len = alongX ? w : d
          const columns = Math.max(3, Math.round(len / 3))
          for (let row = 0; row < rows; row++)
            for (let col = 0; col < columns; col++) {
              const key = row * 977 + col * 313 + i * 197 + side * 17 + (alongX ? 41 : 0)
              if (Math.abs(Math.sin(key * 12.23)) > (tower ? 0.81 : 0.55)) continue
              const t = len * ((col + 0.5) / columns - 0.5)
              const cx = x + (alongX ? t : side * (w / 2 + 0.02)),
                cy = y - h / 2 + (row + 0.6) * 4 * scale,
                cz = z + (alongX ? side * (d / 2 + 0.02) : t)
              const a = (len / columns) * 0.64
              matrices.push(
                new T.Matrix4()
                  .makeScale(alongX ? a : 0.025, 1.52 * scale, alongX ? 0.025 : a)
                  .setPosition(cx, cy, cz),
              )
              colors.push(
                new T.Color(tower ? (key % 3 ? 0x78ceff : 0xffecce) : key % 4 ? 0xffbc59 : 0xb1dcff),
              )
            }
        }
    }
  }
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    matrices.length,
  )
  matrices.forEach((m, i) => {
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, colors[i])
  })
  return mesh
}

// 같은 평면을 전구 앞의 빛 번짐과 지면의 둥근 빛에 사용한다. 각 빛의 밝기는 중심에서 멀어질수록 줄어든다.
function glow(points: District['props'], billboard: boolean) {
  const shader = new T.ShaderMaterial({
    uniforms: { power: { value: 0 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
   varying vec2 vUv;
   void main(){
    vUv=uv;
    vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
    gl_Position=projectionMatrix*${billboard ? '(center+vec4(position.xy,0.,0.))' : 'modelViewMatrix*instanceMatrix*vec4(position,1.)'};
   }`,
    fragmentShader: `
   varying vec2 vUv;
   uniform float power;
   void main(){
     float r=length(vUv-.5)*2.;
     float a=pow(max(0.,1.-r),${billboard ? '3.5' : '2.0'});
     gl_FragColor=vec4(1.,.58,.18,power*a);
   }`,
  })
  const size = billboard ? 4.4 : 8.4
  const geometry = new T.PlaneGeometry(size, size)
  if (!billboard) geometry.rotateX(-Math.PI / 2)
  const mesh = new T.InstancedMesh(geometry, shader, points.length)
  points.forEach(({ x, z }, i) =>
    mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(x, billboard ? 4.98 : 0.051, z)),
  )
  return mesh
}

export function makeCityLights(view: ReturnType<typeof streets>, district: District) {
  const lamps = district.props.filter((p) => p.kind === 'lamp')
  const windows = litWindows(view, district.city.settings.heightScale)
  const halo = glow(lamps, true),
    pools = glow(lamps, false)
  // 실제 점광원은 광장과 산책로 네 곳만 쓴다. 매번 새로 만들지 않고 세기만 갱신한다.
  const points = [
    [-28, 60],
    [-28, 42],
    [-37, 91],
    [-17, 91],
  ].map(([x, z]) => {
    const closest = lamps.reduce((a, b) =>
      Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b,
    )
    const lamp = new T.PointLight(0xffb553, 0, 13, 2)
    lamp.position.set(closest.x, 4.4, closest.z)
    return lamp
  })
  view.scene.add(windows, halo, pools, ...points)
  view.bulbs.material.emissive.set(0xffb247)
  return {
    points,
    windows,
    halo,
    pools,
    update(brightness: number) {
      view.bulbs.material.emissiveIntensity = brightness * 4.5
      for (const light of points) light.intensity = brightness * 55
      windows.visible = pools.visible = halo.visible = brightness > 0
      windows.material.opacity = brightness * 0.92
      halo.material.uniforms.power.value = brightness * 1.22
      pools.material.uniforms.power.value = brightness * 0.52
    },
  }
}
