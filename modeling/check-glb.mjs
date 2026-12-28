import { readFileSync, statSync } from 'node:fs'

// Blender에서 내보낸 로컬 파일의 구조만 확인한다. 렌더링 검사는 V2에서 한다.
function inspect(path) {
  if (!path) throw Error('검사할 GLB 경로를 입력하세요.')
  if (statSync(path).size > 64 * 1024 * 1024) throw Error('64 MiB를 초과했습니다.')
  const data = readFileSync(path)
  if (data.length < 20 || data.toString('ascii', 0, 4) !== 'glTF' ||
      data.readUInt32LE(4) !== 2 || data.readUInt32LE(8) !== data.length ||
      data.toString('ascii', 16, 20) !== 'JSON') throw Error('GLB 2.0 헤더를 확인하세요.')
  const end = 20 + data.readUInt32LE(12)
  if (end > data.length) throw Error('JSON 길이가 파일 범위를 넘습니다.')
  const doc = JSON.parse(data.toString('utf8', 20, end))
  const clips = (doc.animations ?? []).map(a => (a.name ?? '').toLowerCase())
  console.log('파일 크기(MiB)', (data.length / 1048576).toFixed(2))
  console.log('메시', doc.meshes?.length ?? 0, '스킨', doc.skins?.length ?? 0)
  console.log('클립', clips.join(', ') || '없음')
  const errors = []
  if (doc.asset?.version !== '2.0' || !doc.meshes?.length) errors.push('glTF 2.0 메시가 필요합니다.')
  if (!doc.skins?.length) errors.push('L09의 스킨과 뼈대 연결을 확인하세요.')
  for (const name of ['idle', 'walk', 'run']) {
    if (clips.filter(c => c === name).length !== 1) errors.push(name + ' 클립이 정확히 하나 필요합니다.')
  }
  for (const item of [...(doc.buffers ?? []), ...(doc.images ?? [])]) {
    if (item.uri != null && !/^data:/i.test(item.uri)) errors.push('외부 참조를 GLB 안에 포함하세요.')
    if (item.mimeType === 'image/ktx2') errors.push('KTX2 대신 PNG 또는 JPEG를 사용하세요.')
  }
  for (const ext of [...(doc.extensionsUsed ?? []), ...(doc.extensionsRequired ?? [])]) {
    if (/draco|meshopt|basisu/i.test(ext)) errors.push('압축을 해제하세요. ' + ext)
  }
  if (errors.length) throw Error([...new Set(errors)].join('\n'))
  console.log('L10 기본 구조 검사 통과. 동작과 발 접촉은 산책 화면에서 확인하세요.')
}

try {
  inspect(process.argv[2])
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
