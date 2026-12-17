import { coordinates, type Settings } from './projection'
import type { Reading } from './scene'

export function captureImage(canvas: HTMLCanvasElement, s: Settings, d: Reading) {
  const image = document.createElement('canvas')
  image.width = Math.max(720, d.bufferWidth)
  const h = Math.round((image.width * d.height) / d.width)
  image.height = h + 172
  const ctx = image.getContext('2d')!
  ctx.drawImage(canvas, 0, 0, image.width, h)
  if (d.css) {
    const x = (d.css.x * image.width) / d.width,
      y = (d.css.y * h) / d.height
    ctx.beginPath()
    ctx.arc(x, y, 6, 0, 2 * Math.PI)
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.strokeStyle = '#255cc5'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.fillStyle = '#172746'
  ctx.fillRect(0, h, image.width, 172)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 17px sans-serif'
  const rows = [
    'Seoul Sim  /  01-basic-scene     ' + new Date().toISOString(),
    '부모 ' +
      s.rotation +
      '°    FOV ' +
      s.fov +
      '°    배율 ' +
      s.scale +
      '×    방위 ' +
      s.yaw +
      '°    고도 ' +
      s.pitch +
      '°    ' +
      (s.behind ? '뒤돌기' : '정면') +
      '    호출 ' +
      d.calls,
    '로컬 (' + coordinates(d.local) + ') m     월드 (' + coordinates(d.world) + ') m',
    '카메라 (' +
      coordinates(d.view) +
      ') m     화면 ' +
      (d.css ? d.css.x.toFixed(1) + ', ' + d.css.y.toFixed(1) + ' px' : '숨김'),
    'CSS ' +
      d.width +
      ' × ' +
      d.height +
      '     버퍼 ' +
      d.bufferWidth +
      ' × ' +
      d.bufferHeight +
      '     기기 배율 ' +
      devicePixelRatio +
      '×',
  ]
  rows.forEach((row, i) => ctx.fillText(row, 20, h + 29 + i * 30))
  return {
    url: image.toDataURL(),
    name: 'P1-' + s.rotation + 'deg-' + s.fov + 'fov-' + s.scale + 'x.png',
  }
}
