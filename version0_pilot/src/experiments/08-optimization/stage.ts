import * as T from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { width, height, lots, repeats, sampler, type Condition, type Result } from './benchmark'

export function stage(renderer: T.WebGLRenderer, host: HTMLElement) {
  const scene = new T.Scene()
  scene.background = new T.Color('#dceaf7')
  const camera = new T.OrthographicCamera(-254, 254, 142.875, -142.875, 1, 1200)
  camera.position.set(97, 405, 500)
  camera.lookAt(0, 12, 0)
  const sun = new T.DirectionalLight(0xfff4d8, 2.1)
  sun.position.set(-3, 6, 4)
  scene.add(sun, new T.HemisphereLight(0xf0f8ff, 0xb4c4df, 1.7))
  const base = new T.Mesh(new T.BoxGeometry(406, 3, 256), new T.MeshLambertMaterial({ color: 0x455973 }))
  base.position.y = -1.5
  scene.add(base)
  const geometry = new T.BoxGeometry(7, 1, 7)
  const facade = document.createElement('canvas')
  facade.width = 64
  facade.height = 128
  const ctx = facade.getContext('2d')!
  ctx.fillStyle = '#b6d4df'
  ctx.fillRect(0, 0, 64, 128)
  ctx.fillStyle = '#417491'
  for (let y = 6; y < 120; y += 16) ctx.fillRect(4, y, 56, 9)
  const map = new T.CanvasTexture(facade)
  map.colorSpace = T.SRGBColorSpace
  const uv = geometry.getAttribute('uv')
  for (let i = 8; i < 16; i++) uv.setXY(i, 0, 0)
  const material = new T.MeshLambertMaterial({ map })
  const group = new T.Group()
  scene.add(group)
  const points = lots()
  const canvas = renderer.domElement
  const oldRatio = renderer.getPixelRatio()
  const oldSize = renderer.getSize(new T.Vector2())
  renderer.setPixelRatio(1)
  host.append(canvas)
  let batch: T.InstancedMesh | undefined
  function clear() {
    group.clear()
    batch?.dispose()
    batch = undefined
  }
  function draw() {
    renderer.render(scene, camera)
    const { calls, triangles } = renderer.info.render
    return { calls, triangles }
  }
  function preview({ count, instanced, scale }: Condition) {
    clear()
    renderer.setSize(width * scale, height * scale, false)
    if (instanced) {
      batch = new T.InstancedMesh(geometry, material, count)
      batch.frustumCulled = false
      group.add(batch)
    }
    points.slice(0, count).forEach(({ x, z, h }, i) => {
      const matrix = new T.Matrix4().makeScale(1, h, 1).setPosition(x, h / 2, z)
      if (batch) batch.setMatrixAt(i, matrix)
      else {
        const mesh = new T.Mesh(geometry, material)
        mesh.matrixAutoUpdate = false
        mesh.matrix.copy(matrix)
        mesh.frustumCulled = false
        group.add(mesh)
      }
    })
    return draw()
  }
  let loop: FrameLoop | undefined
  function stop() {
    loop?.stop()
    loop = undefined
  }
  function run(plan: Condition[], progress: (c: Condition, index: number, run: number, left: number, stats: ReturnType<typeof draw>) => void,
    result: (r: Result) => void, done: () => void) {
    stop()
    let index = 0, sample = sampler(), last = -1
    preview(plan[index])
    loop = new FrameLoop((_, now) => {
      const stats = draw()
      const reading = sample(now)
      if (last !== reading.remaining) {
        last = reading.remaining
        progress(plan[index], index, reading.run, last, stats)
      }
      if (!reading.sample) return
      result({ ...plan[index], ...stats, ...reading.sample })
      if (reading.run < repeats) return
      if (++index === plan.length) {
        stop()
        done()
      } else {
        preview(plan[index])
        sample = sampler()
        last = -1
      }
    })
    loop.start()
  }
  return { preview, run, stop, dispose() {
    stop()
    clear()
    geometry.dispose()
    map.dispose()
    material.dispose()
    base.geometry.dispose()
    base.material.dispose()
    canvas.remove()
    renderer.setPixelRatio(oldRatio)
    renderer.setSize(oldSize.x, oldSize.y, false)
  } }
}
