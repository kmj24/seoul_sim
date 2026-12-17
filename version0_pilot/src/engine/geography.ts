import raw from './jamsil.json'

export type Pair = [number, number]
export type Rings = Pair[][]
export const map = raw as unknown as {
  bounds: [number, number, number, number]
  places: Pair[]
  buildings: [number, Rings, number][]
  roads: [number, Pair[]][]
  bridge: Pair[]
  railBridge: Pair[]
  olympicBridge: Pair[]
  parks: Rings[]
  water: Rings[]
  trees: [number, number, number][]
  ripples: Pair[]
  unitMeters: number
}

const [left, far, right, near] = map.bounds
export const width = right - left
export const depth = near - far
export const center = { x: (left + right) / 2, z: (far + near) / 2 }
export const widthKm = (width * map.unitMeters) / 1000
export const depthKm = (depth * map.unitMeters) / 1000
const [station, tower, jamsil, north, saenae, mongchon] = map.places
export const spanMeters = Math.hypot(north[0] - station[0], north[1] - station[1]) * map.unitMeters
// 길찾기 좌표가 아닌 관찰 카메라가 바라볼 지점이다.
export const stops = [
  { name: '석촌역', x: station[0], z: station[1], height: 0, zoom: 4.7 },
  { name: '석촌호수', x: -0.45, z: -6.17, height: 0.04, zoom: 3.05 },
  { name: '롯데월드타워', x: tower[0], z: tower[1], height: 5.55, zoom: 3.2 },
  { name: '잠실역', x: jamsil[0], z: jamsil[1], height: 0, zoom: 3.7 },
  { name: '잠실대교 남단', x: -0.62, z: -18.05, height: 0.26, zoom: 3.7 },
  { name: '잠실대교', x: -0.61, z: -25, height: 0.27, zoom: 2.15 },
  { name: '잠실대교 북단', x: north[0], z: north[1], height: 0, zoom: 3.35 },
  { name: '잠실새내역', x: saenae[0], z: saenae[1], height: 0, zoom: 4 },
  { name: '몽촌토성역', x: mongchon[0], z: mongchon[1], height: 0, zoom: 4 },
  { name: '잠실철교', x: 7.29, z: -25.6, height: 0.2, zoom: 2.15 },
  { name: '올림픽대교', x: 14.37, z: -27.8, height: 0.23, zoom: 2.15 },
]
