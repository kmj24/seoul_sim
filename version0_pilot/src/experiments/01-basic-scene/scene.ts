import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { aim, measure, projectPoint, type Settings, type Size } from './projection'

const axes = [
  { name: 'X', color: 0xf05a52, tip: new T.Vector3(3.25, 0.025, 0) },
  { name: 'Y', color: 0x069e7d, tip: new T.Vector3(0, 2.38, 0) },
  { name: 'Z', color: 0x3272ee, tip: new T.Vector3(0, 0.025, 3.1) },
]
function makeAxes() {
  const group = new T.Group()
  for (const { tip, color } of axes) {
    const direction = tip.clone().normalize()
    const paint = new T.MeshBasicMaterial({ color })
    const rod = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, tip.length() - 0.16, 12), paint)
    const head = new T.Mesh(new T.ConeGeometry(0.084, 0.22, 20), paint)
    for (const part of [rod, head]) {
      part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction)
      group.add(part)
    }
    rod.position.copy(direction).multiplyScalar((tip.length() - 0.16) / 2)
    head.position.copy(direction).multiplyScalar(tip.length() - 0.11)
  }
  return group
}

function floor() {
  const ground = new T.Group()
  const base = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshBasicMaterial({ color: 0xe7f0fd }))
  base.rotation.x = -Math.PI / 2
  base.position.y = -0.015
  const grid = new T.GridHelper(56, 56, 0x9bb1d4, 0xb6cbe6)
  const orbit = Array.from({ length: 161 }, (_, i) => {
    const a = (i * Math.PI) / 80
    return new T.Vector3(2 * Math.cos(a), 0.025, 2 * Math.sin(a))
  })
  const path = new T.Line(
    new T.BufferGeometry().setFromPoints(orbit),
    new T.LineDashedMaterial({ color: 0x4769ca, dashSize: 0.11, gapSize: 0.078 }),
  )
  path.computeLineDistances()
  const hub = new T.Mesh(
    new T.CylinderGeometry(0.22, 0.24, 0.11, 48),
    new T.MeshStandardMaterial({ color: 0x3555cd }),
  )
  hub.position.y = 0.055
  const halo = new T.Mesh(
    new T.RingGeometry(0.31, 0.35, 56),
    new T.MeshBasicMaterial({ color: 0x5375df }),
  )
  halo.rotation.x = -Math.PI / 2
  halo.position.y = 0.02
  ground.add(base, grid, path, hub, halo)
  return ground
}

export function makeProjectionScene() {
  const scene = new T.Scene()
  scene.background = new T.Color(0xdbeafe)
  scene.fog = new T.Fog(0xdbeafe, 10, 23)
  const camera = new T.PerspectiveCamera(45, 1, 0.1, 80)
  const parent = new T.Group()
  const cube = new T.Mesh(
    new RoundedBoxGeometry(1.2, 1.2, 1.2, 3, 0.065),
    new T.MeshStandardMaterial({ color: 0xff8927, roughness: 0.41 }),
  )
  cube.position.set(2, 0.6, 0)
  // 와이어프레임에서는 모서리의 둥근 면을 생략하고 한 면의 삼각형 두 개를 보여 준다.
  const structure = new T.Mesh(
    new T.BoxGeometry(1.2, 1.2, 1.2),
    new T.MeshBasicMaterial({ color: 0xce5b09, wireframe: true }),
  )
  cube.add(structure)
  const arm = new T.Mesh(
    new T.CylinderGeometry(0.026, 0.026, 2, 12),
    new T.MeshBasicMaterial({ color: 0x4b61d0 }),
  )
  arm.rotation.z = Math.PI / 2
  arm.position.set(1, 0.09, 0)
  // 부드러운 접지 그림자만 표현한다. 조명용 그림자 버퍼를 별도로 만들지 않는다.
  const shade = new T.Mesh(
    new T.PlaneGeometry(2.2, 2.2),
    new T.ShaderMaterial({
      vertexShader:
        'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:
        'varying vec2 vUv; void main(){vec2 d=abs(vUv-0.5); float r=length(max(d-0.20,0.0)); gl_FragColor=vec4(0.13,0.21,0.39,0.27*(1.0-smoothstep(0.,0.28,r)));}',
      transparent: true,
      depthWrite: false,
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(2.09, 0.012, 0.09)
  parent.add(cube, arm, shade)
  const triad = makeAxes()
  const sun = new T.DirectionalLight(0xfff3d9, 2.65)
  sun.position.set(-3, 7, 4)
  scene.add(floor(), parent, triad, new T.HemisphereLight(0xfafcff, 0xc0cfee, 1.55), sun)

  return {
    draw(renderer: T.WebGLRenderer, settings: Settings, size: Size) {
      parent.rotation.y = T.MathUtils.degToRad(settings.rotation)
      triad.visible = settings.axes
      cube.material.visible = !settings.wire
      structure.visible = settings.wire
      shade.visible = !settings.wire
      aim(camera, settings, size)
      renderer.render(scene, camera)
      const project = (point: T.Vector3) => projectPoint(point, camera, size).css
      return {
        ...measure(cube, camera, size),
        ...size,
        origin: project(new T.Vector3()),
        labels: axes.map(({ name, tip }) => ({
          name,
          point: project(tip.clone().multiplyScalar(1.09)),
        })),
        calls: renderer.info.render.calls,
        bufferWidth: renderer.domElement.width,
        bufferHeight: renderer.domElement.height,
      }
    },
    dispose() {
      const materials = new Set<T.Material>()
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Line) {
          obj.geometry.dispose()
          for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m)
        }
      })
      materials.forEach((m) => m.dispose())
      scene.clear()
    },
  }
}
export type Reading = ReturnType<ReturnType<typeof makeProjectionScene>['draw']>
