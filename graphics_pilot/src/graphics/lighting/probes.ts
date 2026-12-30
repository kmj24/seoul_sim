import * as T from 'three'

// 같은 위치와 광원에서 확산 반사와 투과·정반사를 관찰한다. 일반 보행과 성능 측정에서는 숨긴다.
export function probes(scene: T.Scene) {
  const root = new T.Group()
  const radius = 0.36
  const shape = new T.SphereGeometry(radius, 80, 48)
  const gray = new T.Mesh(
    shape,
    new T.MeshStandardMaterial({ color: new T.Color(0.18, 0.18, 0.18), roughness: 1, metalness: 0 }),
  )
  const glass = new T.Mesh(
    shape,
    new T.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.055,
      metalness: 0,
      transmission: 1,
      thickness: radius * 2,
      ior: 1.5,
      attenuationColor: 0xbbf0ed,
      attenuationDistance: 1.2,
    }),
  )
  gray.castShadow = true
  gray.receiveShadow = glass.receiveShadow = true
  const contact = new T.CircleGeometry(radius * 0.7, 48).rotateX(-Math.PI / 2)
  const shade = new T.MeshBasicMaterial({ color: 0x30241f, transparent: true, opacity: 0.23, depthWrite: false })
  for (const ball of [gray, glass]) {
    const x = ball === gray ? -0.46 : 0.46
    ball.position.set(x, radius, 0)
    const shadow = new T.Mesh(contact, shade)
    shadow.position.set(x, 0.005, 0)
    root.add(ball, shadow)
  }
  root.visible = false
  scene.add(root)
  return {
    root,
    tint(dark: boolean) {
      // 흡수량만 늘려서 유리 뒤의 밝은 보도블록에 묻힌 표면 반사를 드러낸다.
      glass.material.attenuationColor.setHex(dark ? 0x567389 : 0xbbf0ed)
      glass.material.attenuationDistance = dark ? 0.19 : 1.2
    },
    frame(camera: T.PerspectiveCamera, x: number, z: number, yaw: number, pitch: number, zoom: number) {
      root.position.set(x, 0.04, z)
      camera.fov = 37
      const eye = new T.Vector3().setFromSphericalCoords(
        zoom * 0.34,
        T.MathUtils.degToRad(80 - Math.max(-10, pitch)),
        T.MathUtils.degToRad(yaw),
      )
      const target = new T.Vector3(x, 0.42, z)
      camera.position.copy(eye).add(target)
      camera.lookAt(target)
    },
  }
}
