import * as T from 'three'
import type { Walk } from '../04-city/routes'
import { advance, residents, select, type Person } from './people'

function model(scene: T.Scene, p: Person) {
  const root = new T.Group()
  function part(geometry: T.BufferGeometry, color: string, y: number) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }))
    mesh.position.y = y
    mesh.castShadow = true
    root.add(mesh)
    return mesh
  }
  part(new T.CapsuleGeometry(0.3, 0.44), p.color, 1)
  part(new T.SphereGeometry(0.25), '#ffcfaa', 1.56)
  part(new T.SphereGeometry(0.27, 24, 12, 0, Math.PI * 2, 0, 1.45), p.color, 1.58)
  const legs = [-1, 1].map(side => {
    const eye = part(new T.SphereGeometry(0.026), '#183354', 1.56)
    eye.position.set(side * 0.09, 1.56, 0.23)
    const leg = part(new T.CapsuleGeometry(0.105, 0.48).translate(0, -0.24, 0), '#234266', 0.63)
    leg.position.x = side * 0.14
    return leg
  })
  const marker = part(new T.OctahedronGeometry(0.18), p.color, 2.15)
  scene.add(root)
  return (person: Person, selected: boolean) => {
    root.position.set(person.x, 0, person.z)
    root.rotation.y = person.yaw
    legs[0].rotation.x = Math.sin(person.distance * 5) * 0.5
    legs[1].rotation.x = -legs[0].rotation.x
    marker.material.color.set(selected ? '#ffb300' : p.color)
    marker.scale.setScalar(selected ? 1.4 : 1)
  }
}

export function neighborhood(scene: T.Scene, world: Walk, show: (people: Person[], target?: Person) => void, talk: (p: Person) => void) {
  let people = residents()
  const models = people.map(p => model(scene, p))
  let heading = 0
  return {
    reset() { people = residents() },
    update(seconds: number, yaw: number, report: boolean) {
      heading = yaw
      people.forEach(p => advance(p, Math.min(seconds, 8 / 60)))
      const target = select(world, yaw, people)
      people.forEach((p, i) => models[i](p, p === target))
      if (report) show(people.map(p => ({ ...p })), target)
    },
    interact() {
      const p = select(world, heading, people)
      if (p) talk(p)
    },
  }
}
