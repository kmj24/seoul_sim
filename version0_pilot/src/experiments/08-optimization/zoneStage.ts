import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { FrameLoop } from '../../engine/FrameLoop'
import { width, height } from './benchmark'
import { bounds, cell, columns, delay, left, locate, lotsOf, plan, Pool, position, rows, top, trip, ZoneManager,
  type Latency, type Level, type Lot, type Point, type ZoneId } from './zones'

export type Snapshot = {
  near: number; far: number; loading: number; zoneTextures: number; shared: number
  textures: number; geometries: number; colliders: number; calls: number
  requests: number; loaded: number; stale: number; released: number; failed: number; revived: number
}
export type Trip = { latency: Latency; legSeconds: number; before: Snapshot; after: Snapshot; peak: Snapshot; crossings: number; seconds: number; passed: boolean }
export const compared = ['near', 'far', 'zoneTextures', 'shared', 'textures', 'geometries', 'colliders'] as const

type Near = { kind: 'near'; mesh: T.InstancedMesh; tile: T.Mesh<T.PlaneGeometry, T.MeshLambertMaterial>; colliders: R.Collider[] }
type Far = { kind: 'far'; mesh: T.Mesh }
type Payload = Near | Far

function facade() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#b6d4df'
  ctx.fillRect(0, 0, 64, 128)
  ctx.fillStyle = '#417491'
  for (let y = 6; y < 120; y += 16) ctx.fillRect(4, y, 56, 9)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}
// 구역마다 하나씩 만드는 바닥 표지다. 공유하지 않으므로 구역과 함께 해제되어야 한다.
function label(zone: ZoneId) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e3edf6'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#7d93ad'
  ctx.font = '600 15px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(zone, 32, 38)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Rapier WASM이 준비된 뒤 호출한다. 생성이 동기라서 StrictMode 재마운트와 엇갈리지 않는다.
export function zoneStage(renderer: T.WebGLRenderer, host: HTMLElement, publish: (s: Snapshot) => void) {
  const world = new R.World({ x: 0, y: -9.8, z: 0 })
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
  const lines: number[] = []
  for (let c = 0; c <= columns; c++) lines.push(left + c * cell, 0.2, top, left + c * cell, 0.2, -top)
  for (let r = 0; r <= rows; r++) lines.push(left, 0.2, top + r * cell, -left, 0.2, top + r * cell)
  const grid = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lines, 3)),
    new T.LineBasicMaterial({ color: 0x9fb4cc }))
  const marker = new T.Mesh(new T.ConeGeometry(5, 16, 16), new T.MeshLambertMaterial({ color: 0xe4513b }))
  marker.rotation.x = Math.PI
  scene.add(base, grid, marker)
  const group = new T.Group()
  scene.add(group)

  const pool = new Pool()
  let zoneTextures = 0
  const box = () => {
    const geometry = new T.BoxGeometry(7, 1, 7)
    const uv = geometry.getAttribute('uv')
    for (let i = 8; i < 16; i++) uv.setXY(i, 0, 0)
    return geometry
  }
  function build(zone: ZoneId, level: Level, data: Lot[]): Payload {
    const { x, z, size } = bounds(zone)
    if (level === 'far') {
      const geometry = pool.acquire('far-box', () => new T.BoxGeometry(1, 1, 1))
      const material = pool.acquire('far-material', () => new T.MeshLambertMaterial({ color: 0xaab8c8 }))
      const h = data.reduce((sum, lot) => sum + lot.h, 0) / data.length
      const mesh = new T.Mesh(geometry, material)
      mesh.scale.set(size - 8, h, size - 8)
      mesh.position.set(x, h / 2, z)
      group.add(mesh)
      return { kind: 'far', mesh }
    }
    const geometry = pool.acquire('box', box)
    const map = pool.acquire('facade', facade)
    const material = pool.acquire('facade-material', () => new T.MeshLambertMaterial({ map }))
    const mesh = new T.InstancedMesh(geometry, material, data.length)
    mesh.frustumCulled = false
    const colliders = data.map((lot, i) => {
      mesh.setMatrixAt(i, new T.Matrix4().makeScale(1, lot.h, 1).setPosition(lot.x, lot.h / 2, lot.z))
      return world.createCollider(R.ColliderDesc.cuboid(3.5, lot.h / 2, 3.5).setTranslation(lot.x, lot.h / 2, lot.z))
    })
    const tile = new T.Mesh(new T.PlaneGeometry(size - 2, size - 2), new T.MeshLambertMaterial({ map: label(zone) }))
    zoneTextures++
    tile.rotation.x = -Math.PI / 2
    tile.position.set(x, 0.1, z)
    group.add(mesh, tile)
    return { kind: 'near', mesh, tile, colliders }
  }
  function release(_zone: ZoneId, _level: Level, payload: Payload) {
    group.remove(payload.mesh)
    if (payload.kind === 'far') {
      pool.release('far-box')
      pool.release('far-material')
      return
    }
    group.remove(payload.tile)
    payload.mesh.dispose()
    payload.tile.geometry.dispose()
    payload.tile.material.map!.dispose()
    payload.tile.material.dispose()
    zoneTextures--
    for (const collider of payload.colliders) world.removeCollider(collider, false)
    pool.release('box')
    pool.release('facade-material')
    pool.release('facade')
  }

  let latency: Latency = 'reverse'
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let dirty = true
  const zones = new ZoneManager<Lot[], Payload>({
    fetch: (zone, _level, index, count) => new Promise(resolve => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        resolve(lotsOf(zone))
      }, delay(latency, index, count))
      timers.add(timer)
    }),
    build,
    release,
  }, () => { dirty = true })

  const canvas = renderer.domElement
  const oldRatio = renderer.getPixelRatio()
  const oldSize = renderer.getSize(new T.Vector2())
  renderer.setPixelRatio(1)
  renderer.setSize(width, height, false)
  host.append(canvas)

  let focus: Point = { ...trip.from }
  let here = ''
  function move(point: Point) {
    focus = point
    marker.position.set(point.x, 24, point.z)
    const { column, row } = locate(point)
    if (here === column + ',' + row) return
    here = column + ',' + row
    if (phase === 'moving') crossings++
    zones.update(plan(point))
  }
  function snapshot(): Snapshot {
    const { geometries, textures } = renderer.info.memory
    return { ...zones.levels(), loading: zones.loading, zoneTextures, shared: pool.size, textures, geometries,
      colliders: world.colliders.len(), calls: renderer.info.render.calls, ...zones.counters }
  }
  function draw() {
    renderer.render(scene, camera)
    dirty = false
  }

  // 지도를 클릭하면 관찰 위치를 그 지점으로 옮긴다.
  const ray = new T.Raycaster()
  const ground = new T.Plane(new T.Vector3(0, 1, 0), 0)
  const events = new AbortController()
  canvas.addEventListener('click', e => {
    if (phase !== 'idle') return
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2), camera)
    const hit = ray.ray.intersectPlane(ground, new T.Vector3())
    if (hit && Math.abs(hit.x) < -left && Math.abs(hit.z) < -top) move({ x: hit.x, z: hit.z })
  }, { signal: events.signal })

  let phase: 'idle' | 'warm' | 'moving' | 'cool' = 'idle'
  let started = 0, traveled = 0, legSeconds = 2, crossings = 0, seconds = 0
  let before: Snapshot | undefined, peak: Snapshot | undefined
  let finish: ((t: Trip) => void) | undefined
  let lastPublish = 0
  const loop = new FrameLoop((_, now) => {
    if (phase === 'warm' && zones.settled()) {
      draw()
      before = snapshot()
      peak = { ...before }
      phase = 'moving'
      started = now
      traveled = 0
      crossings = 0
    } else if (phase === 'moving') {
      // 프레임 수와 무관하게 실제 시간으로 위치를 정한다. 느린 기기에서도 요청 간격이 같다.
      // 프레임 사이에 경계를 넘었다 돌아와도 놓치지 않게 경로를 0.02초 간격으로 따라간다.
      const target = (now - started) / 1000
      let at = position(traveled, legSeconds)
      while (traveled < target && !at.done) {
        traveled = Math.min(target, traveled + 0.02)
        at = position(traveled, legSeconds)
        move(at.point)
      }
      if (at.done) {
        phase = 'cool'
        seconds = (now - started) / 1000
      }
    } else if (phase === 'cool' && zones.settled()) {
      draw()
      const after = snapshot()
      phase = 'idle'
      const passed = compared.every(key => before![key] === after[key]) && after.revived === 0 && after.loading === 0
      finish?.({ latency, legSeconds, before: before!, after, peak: peak!, crossings, seconds, passed })
    }
    if (dirty || phase !== 'idle') draw()
    if (peak && phase !== 'idle') {
      const current = snapshot()
      for (const key of Object.keys(peak) as (keyof Snapshot)[]) peak[key] = Math.max(peak[key], current[key])
    }
    if (now - lastPublish >= 250 || phase === 'idle' && dirty) {
      lastPublish = now
      publish(snapshot())
    }
  })
  move(focus)
  loop.start()

  return {
    setLatency(mode: Latency) {
      latency = mode
    },
    // 출발점의 구역이 모두 준비된 뒤 기준값을 기록하고 경계를 5회 왕복한다.
    run(seconds: number, done: (t: Trip) => void) {
      legSeconds = seconds
      finish = done
      move({ ...trip.from })
      phase = 'warm'
    },
    cancel() {
      phase = 'idle'
      finish = undefined
      before = peak = undefined
    },
    home() {
      move({ ...trip.from })
    },
    get focus() {
      return focus
    },
    dispose() {
      loop.stop()
      events.abort()
      timers.forEach(clearTimeout)
      zones.dispose()
      for (const object of [base, grid, marker]) {
        object.geometry.dispose()
        ;(object.material as T.Material).dispose()
      }
      world.free()
      canvas.remove()
      renderer.setPixelRatio(oldRatio)
      renderer.setSize(oldSize.x, oldSize.y, false)
    },
  }
}
export type ZoneStage = ReturnType<typeof zoneStage>
