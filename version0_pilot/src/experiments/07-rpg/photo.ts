import { MathUtils, type WebGLRenderer } from 'three'
import { applyPose, inspectFrame, preset } from '../04-city/framing'
import { lake } from '../04-city/district'
import type { startWalk } from '../04-city/walkStage'

export type Lens = { pan: number; tilt: number; zoom: number }
export const neutral: Lens = { pan: 0, tilt: 0, zoom: 1 }
export type Frame = ReturnType<typeof inspectFrame> & { panorama: boolean }
type Render = NonNullable<Parameters<ReturnType<typeof startWalk>['setView']>[0]>

export function atLake(x: number, z: number) {
  return x >= lake.left && x <= lake.right && z >= lake.near - 12 && z <= lake.near
}

export function photoView(renderer: WebGLRenderer, lens: Lens, show: (f: Frame) => void,
  capture?: (image: string) => void): Render {
  return (view, world, yaw) => {
    const { scene } = view
    const camera = view.camera.clone()
    const { x, y, z } = world.foot
    const panorama = atLake(x, z) && world.grounded
    if (panorama) {
      applyPose(camera, preset(0, world.district.city.settings))
      camera.aspect = view.camera.aspect
      // 세로형 화면에서도 타워와 수면 사이의 수평 간격을 확보한다.
      if (camera.aspect < 1) {
        camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.aspect))
      }
    } else {
      camera.position.set(x, y + 1.6, z)
      camera.rotation.set(0, MathUtils.degToRad(yaw), 0)
    }
    camera.rotateOnWorldAxis(camera.up, MathUtils.degToRad(-lens.pan))
    camera.rotateX(MathUtils.degToRad(lens.tilt))
    camera.zoom = lens.zoom
    camera.updateProjectionMatrix()
    const fog = scene.fog
    if (fog && 'density' in fog) {
      scene.fog = fog.clone()
      if ('density' in scene.fog) scene.fog.density = 0.0031
    }
    try {
      renderer.render(scene, camera)
      const result = inspectFrame({ ...view, camera }, world.district)
      show({ ...result, panorama })
      // WebGL 버퍼가 비워지기 전에 HUD를 제외한 현재 프레임만 읽는다.
      if (capture) capture(result.both ? renderer.domElement.toDataURL('image/jpeg', 0.88) : '')
    } finally {
      scene.fog = fog
    }
  }
}
