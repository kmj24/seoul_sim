import { MaterialLibrary } from './graphics/materials/library'
import { inspectSharing } from './graphics/materials/probe'
import * as T from 'three'
import { qualityController } from './graphics/renderer/quality'
import { loadAvatar, showAvatar } from './game/avatar'
import { createHost } from './game/hostView'
import { spots, spotIds } from './game/lookout'
import { createLookout, frameTower } from './game/lookoutView'
import { initPhysics } from './systems/physics/physics'
import { constrainCamera, skin } from './systems/Walker'
import { Area } from './world/area'
import { dress, distantTrees } from './world/dressing'
import { landscape } from './world/landscape'
import { fixedSolids, ParkWalker, spawn } from './world/site'
import { duration, length, type Pose, type Variant } from './experiment'

export async function stage(canvas: HTMLCanvasElement, signal: AbortSignal) {
  await initPhysics()
  signal.throwIfAborted()
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.setPixelRatio(1)
  renderer.setSize(1280, 720, false)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.06, 1700)
  const materials = new MaterialLibrary()
  const cleanup: Array<() => void> = []
  function dispose() {
    for (const release of cleanup.reverse()) release()
    const resources = new Set<{ dispose(): void }>()
    scene.traverse((o) => {
      if (o instanceof T.DirectionalLight) resources.add(o)
      if (!(o instanceof T.Mesh)) return
      resources.add(o.geometry)
      for (const m of [o.material].flat()) {
        if (materials.owns(m)) continue
        resources.add(m)
        for (const value of Object.values(m)) if (value instanceof T.Texture) resources.add(value)
      }
    })
    materials.dispose()
    resources.forEach((o) => o.dispose())
    renderer.dispose()
  }
  try {
    const world = new ParkWalker(fixedSolids('flat'), spawn)
    cleanup.push(() => world.dispose())
    const distant = distantTrees(scene, 'flat', materials)
    const sun = new T.DirectionalLight(0xffedd4, 2.05)
    const quality = qualityController(renderer, sun)
    const area = new Area(world, (zone) => {
      const remove = dress(scene, zone, 'flat', materials, quality.onDensity)
      const far = distant.get(zone)
      if (far) far.visible = false
      return () => {
        remove()
        if (far) far.visible = true
      }
    })
    cleanup.push(() => area.dispose())
    await area.load(spawn, signal)
    signal.throwIfAborted()
    const avatar = await loadAvatar(signal)
    cleanup.push(() => {
      scene.remove(avatar.root)
      avatar.dispose()
    })
    signal.throwIfAborted()
    const hosts = [createHost(scene, 'daon'), createHost(scene, 'maru')]
    const lookouts = spotIds.map((id) => createLookout(scene, spots[id]))
    const animate = landscape(scene, 'flat', sun, materials)
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.43, 24),
      new T.MeshBasicMaterial({ color: 0x343743, transparent: true, opacity: 0.25, depthWrite: false }),
    )
    shadow.rotation.x = -Math.PI / 2
    scene.add(avatar.root, shadow)
    let tick = 0
    function reset() {
      avatar.reset()
      tick = 0
    }
    function draw(p: Pose, variant: Variant) {
      const { x, z, yaw, pitch, zoom, time } = p
      quality.apply(variant)
      area.follow(p, 0)
      if (time * 60 < tick) reset()
      while (tick < Math.floor(time * 60)) {
        avatar.step(length / duration / 60, true)
        tick++
      }
      avatar.root.position.set(x, skin + 0.056, z)
      avatar.root.rotation.y = T.MathUtils.degToRad(p.facing)
      shadow.position.set(x, 0.063, z)
      if (p.view) {
        frameTower(camera, 16 / 9)
        camera.rotateY(T.MathUtils.degToRad(yaw))
        camera.rotateX(T.MathUtils.degToRad(-pitch + 5))
        camera.fov = (70 * zoom) / 5.65
      } else {
        camera.fov = 60
        const cam = constrainCamera(world, { x, y: skin, z }, yaw, pitch, zoom, true, zoom, 0)
        camera.position.copy(cam.position)
        camera.position.y = Math.max(0.34, camera.position.y)
        camera.lookAt(x, Math.max(cam.origin.y, camera.position.y - cam.distance * cam.dir.y), z)
        avatar.root.visible = showAvatar(cam.distance, pitch)
      }
      if (p.view) avatar.root.visible = false
      camera.updateProjectionMatrix()
      shadow.visible = !p.view
      for (const host of hosts) host(camera, p, time, false, false)
      for (const drawSpot of lookouts) drawSpot(camera, time, false, p.view)
      animate(time, p)
      renderer.render(scene, camera)
    }
    async function settle(p: Pose) {
      await area.load(p, signal)
      if (!area.settled()) {
        for (let i = 0; i < 300 && !area.settled(); i++) await new Promise((resolve) => setTimeout(resolve, 16))
        if (!area.settled()) throw Error('구역 준비 실패')
      }
      world.start(p)
      reset()
    }
    function data() {
      const { calls, triangles } = renderer.info.render
      return {
        calls,
        triangles,
        ...renderer.info.memory,
        ...area.levels(),
        ...area.counters,
        managed: materials.snapshot(),
      }
    }
    function view() {
      return { eye: camera.position.toArray(), rotation: camera.quaternion.toArray(), fov: camera.fov }
    }
    signal.addEventListener('abort', dispose, { once: true })
    return {
      canvas,
      quality,
      draw,
      settle,
      data,
      view,
      info: renderer.info,
      inspectSharing: () => inspectSharing(renderer),
    }
  } catch (error) {
    dispose()
    throw error
  }
}
export type Stage = Awaited<ReturnType<typeof stage>>
