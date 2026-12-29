import * as T from 'three'
import { MaterialLibrary } from './library'

// 작은 렌더 타깃에서 두 구역을 그린다. 메인 장면과 캐시는 건드리지 않는다.
export async function inspectSharing(renderer: T.WebGLRenderer) {
  const library = new MaterialLibrary()
  const target = new T.WebGLRenderTarget(2, 1)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 2)
  camera.position.z = 1
  const geometry = new T.PlaneGeometry()
  function pixels() {
    const previous = renderer.getRenderTarget()
    const bytes = new Uint8Array(8)
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.readRenderTargetPixels(target, 0, 0, 2, 1, bytes)
      return Array.from(bytes)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  const image = document.createElement('canvas')
  image.width = image.height = 1
  const ctx = image.getContext('2d')!
  ctx.fillStyle = '#00ff00'
  ctx.fillRect(0, 0, 1, 1)
  let loads = 0,
    materialsDisposed = 0,
    texturesDisposed = 0
  const spec = {
    create: () => new T.MeshBasicMaterial(),
    map: async () => {
      loads++
      const texture = await new T.TextureLoader().loadAsync(image.toDataURL())
      texture.addEventListener('dispose', () => texturesDisposed++)
      return texture
    },
  }
  function zone(x: number) {
    const lease = library.acquire(spec)
    const mesh = new T.Mesh(geometry, lease.material)
    mesh.position.x = x
    scene.add(mesh)
    return {
      ...lease,
      remove() {
        scene.remove(mesh)
        lease.release()
      },
    }
  }
  try {
    const left = zone(-0.5),
      right = zone(0.5)
    left.material.addEventListener('dispose', () => materialsDisposed++)
    const fallback = pixels()
    await right.ready
    const both = pixels()
    const shared = left.material === right.material
    left.remove()
    const remaining = pixels()
    const earlyDisposals = materialsDisposed + texturesDisposed
    right.remove()
    const empty = library.snapshot()
    const failure = library.acquire({
      create: () => new T.MeshBasicMaterial({ color: 0xff0000 }),
      map: () => Promise.reject(Error('의도한 이미지 로딩 실패')),
    })
    await failure.ready
    const tile = new T.Mesh(geometry, failure.material)
    tile.position.x = 0.5
    scene.add(tile)
    const failed = library.snapshot().failed
    const afterFailure = pixels()
    return {
      loads,
      shared,
      fallback,
      both,
      remaining,
      earlyDisposals,
      materialsDisposed,
      texturesDisposed,
      empty,
      failed,
      afterFailure,
    }
  } finally {
    library.dispose()
    geometry.dispose()
    target.dispose()
  }
}
