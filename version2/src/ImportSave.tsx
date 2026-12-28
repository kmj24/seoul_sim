import { useState } from 'react'
import { FileUp, Footprints } from 'lucide-react'
import { apply, preview, type Choice, type Preview } from './game/importSave'
import { findQuest, type Active } from './game/quest'
import { isPhoto } from './game/album'
import type { Checkpoint } from './game/save'
import type { SoundSettings } from './game/sound'
import './import.css'

const labels = { point: '위치', quest: '진행 의뢰', photo: '사진', sound: '소리' }
const issues: Record<string, string> = { ...labels, stamp: '알 수 없는 도장', stamps: '도장 목록', duplicate: '중복 도장' }
const point = (p?: Checkpoint) => p ? [p.x, p.z, p.yaw].map(n => n.toFixed(2)).join(' · ') : '없음'
const quest = (q: Active | null) => q ? findQuest(q.id)?.title + ' · 표식 ' + (q.next + 1) : '없음'
const photo = (p: unknown) => isPhoto(p) ? '1장 · ' + new Date(p.takenAt).toLocaleString('ko-KR') : '0장'
function sound(value: unknown) {
  const s = value as SoundSettings
  return s && Number.isFinite(s.volume) ? Math.round(s.volume * 100) + '%' + (s.muted ? ' · 음소거' : '') : '없음'
}
const titles = (ids: readonly string[]) => ids.map(id => findQuest(id)?.title).join(', ') || '없음'

export default function ImportSave() {
  const [data, setData] = useState<Preview>()
  const [choice, choose] = useState<Choice>({ point: false, quest: false, photo: false, sound: false })
  const [message, report] = useState('')
  const [busy, lock] = useState(false)
  async function select(file: File) {
    lock(true)
    setData(undefined)
    report('파일과 산책 구역을 확인하고 있어요.')
    try {
      const next = await preview(file)
      setData(next)
      choose(next.defaults)
      report('')
    } catch (e) {
      report(e instanceof Error && /용량|형식/.test(e.message) ? e.message : '파일이나 저장소를 읽지 못했습니다. 산책 기록 JSON 파일인지 확인하세요.')
    } finally { lock(false) }
  }
  async function save(p: Preview) {
    lock(true)
    try {
      report(await apply(p, choice) ? '기록을 가져왔습니다.' : '산책 기록은 저장했지만 소리 설정을 적용하지 못했습니다.')
      setData(undefined)
    } catch {
      setData(undefined)
      report('저장에 실패했거나 기존 기록이 바뀌었습니다. 파일을 다시 선택하세요.')
    } finally { lock(false) }
  }
  const file = data?.incoming
  const rows = data && file && {
    point: [point(data.oldPoint), point(file.point)],
    quest: [quest(data.old.active), quest(file.journal.active)],
    photo: [photo(data.oldPhoto), photo(file.photoCandidate)],
    sound: [sound(data.sound), sound(file.sound)],
  }
  const enabled = data && (data.added.length > 0 || Object.values(choice).some(Boolean))
  return <section className="transfer">
    <header><Footprints size={20}/> SEOUL SIM · V2</header>
    <h1>산책 기록 가져오기</h1>
    <p>다른 산책 탭을 닫고 V1에서 내보낸 JSON 파일을 선택하세요. 사진과 기록은 이 브라우저에서만 처리합니다.</p>
    <label className="pick"><FileUp size={20}/>기록 파일 선택
      <input type="file" accept=".json,application/json" disabled={busy} onChange={e => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void select(f)
      }}/>
    </label>
    <div role="status">{message}</div>
    {data && rows && file && <>
      <h2>가져올 항목</h2>
      <p>체크한 항목에 파일 값을 적용합니다. 기존 값이 있으면 기본으로 유지합니다.</p>
      {file.issues.length > 0 && <p className="notice">제외한 항목 · {file.issues.map(k => issues[k]).join(', ')}</p>}
      {(Object.keys(rows) as (keyof Choice)[]).map(key => <label className="compare" key={key}>
        <input type="checkbox" aria-label={labels[key]} disabled={busy || !data.changed[key]} checked={choice[key]}
          onChange={e => choose({...choice, [key]: e.target.checked})}/>
        <span><strong>{labels[key]} {data.changed[key] && !data.defaults[key] && '· 충돌'}</strong>
          <small>기존　{rows[key][0]}</small><small>파일　{rows[key][1]}</small></span>
      </label>)}
      <h2>도장 {data.old.done.length}개 → {data.done.length}개</h2>
      <p>기존 · {titles(data.old.done)}<br/>파일 · {titles(file.journal.done)}<br/>자동 추가 · {titles(data.added)}</p>
      <p>완료 도장이 있는 의뢰는 진행 목록에서 빠집니다.</p>
      {!enabled && <p className="notice">새로 적용할 항목이 없습니다.</p>}
      <footer>
        <button disabled={busy} onClick={() => { setData(undefined); report('취소했습니다. 기존 기록을 유지합니다.') }}>취소</button>
        <button disabled={!enabled || busy} onClick={() => save(data)}>선택 적용</button>
      </footer>
    </>}
    {!busy && <a href="./#walk">산책으로 돌아가기</a>}
  </section>
}
