import { useEffect, useRef, useState } from 'react'
import {
  Box,
  Check,
  Download,
  FileJson,
  FileUp,
  FolderOpen,
  Info,
  Play,
  Square,
  X,
} from 'lucide-react'
import { decodeCharacter, discard, maxFile, maxConfig, type CharacterInfo } from '../../systems/animation/character'
import { defaults, type Options } from '../../systems/animation/pivot'
import { decode, encode, storageKey, slots, slotKeys, type Mapping } from '../../systems/animation/profile'
import type { start } from './stage'
import './importer.css'

type Stage = ReturnType<typeof start>
type LibraryProps = {
  lab: React.RefObject<Stage | null>
  host: React.RefObject<HTMLDivElement | null>
  info: CharacterInfo
  running: boolean
  clip: number
  options: Options
  set: (o: Options) => void
  change: (info: CharacterInfo) => void
  loading: (flag: boolean) => void
}
export function Library({
  lab,
  host,
  info,
  running,
  clip,
  options,
  set,
  change,
  loading,
}: LibraryProps) {
  const picker = useRef<HTMLInputElement>(null),
    json = useRef<HTMLInputElement>(null)
  const inspector = useRef<HTMLDialogElement>(null),
    settings = useRef<HTMLDialogElement>(null)
  const [drag, highlight] = useState(false)
  const [busy, block] = useState(false)
  const [message, notify] = useState('')
  const [feedback, say] = useState('')
  const [mapping, map] = useState<Mapping>({})
  const [draft, edit] = useState('')
  const [tab, select] = useState<'clips' | 'joints'>('joints')
  const request = useRef<AbortController | null>(null)
  const disabled = busy || running
  const key = storageKey(info)
  useEffect(() => () => request.current?.abort(), [])
  function apply(text: string) {
    const value = decode(text, info, options)
    lab.current?.preview(-1)
    map(value.mapping)
    set(value.options)
    edit(encode(info, value.options, value.mapping))
    notify('현재 모델에 설정을 적용했습니다.')
    settings.current?.close()
  }
  async function receive(source: File | 'moa' | 'nuri') {
    if (running) return
    const file = typeof source === 'string' ? null : source
    const name = file?.name ?? source + '.glb'
    const config = /\.json$/i.test(name)
    request.current?.abort()
    const abort = new AbortController()
    request.current = abort
    block(true)
    loading(true)
    notify('')
    say('')
    try {
      if (config && file) {
        if (file.size > maxConfig) throw Error('설정은 64KB 이하의 JSON 파일을 선택하세요.')
        const text = await file.text()
        if (!abort.signal.aborted) apply(text)
        return
      }
      if (!/\.glb$/i.test(name))
        throw Error('GLB 파일이나 이 실험에서 저장한 JSON 파일을 선택하세요.')
      if (file && file.size > maxFile) throw Error('64MB 이하의 GLB를 선택하세요.')
      let data: ArrayBuffer
      if (file) data = await file.arrayBuffer()
      else {
        const response = await fetch(import.meta.env.BASE_URL + 'models/' + name, {
          signal: abort.signal,
        })
        if (!response.ok) throw Error('예제 모델을 읽지 못했습니다.')
        data = await response.arrayBuffer()
      }
      if (abort.signal.aborted) return
      const next = await decodeCharacter(data, name)
      if (abort.signal.aborted || !lab.current) {
        discard(next.model)
        return
      }
      lab.current.replace(next)
      change(next.info)
      set(defaults)
      map({})
      notify('높이와 발 위치를 맞췄습니다. 앞 방향을 확인하세요.')
    } catch (e) {
      if (!abort.signal.aborted) {
        const msg = e instanceof Error ? e.message : '파일을 읽을 수 없습니다.'
        if (settings.current?.open) say(msg)
        else notify(msg)
      }
    } finally {
      if (!abort.signal.aborted) {
        block(false)
        loading(false)
      }
    }
  }
  function files(list: FileList) {
    if (disabled) return
    if (list.length !== 1) {
      notify('GLB 또는 설정 JSON을 한 번에 하나씩 놓아 주세요.')
      return
    }
    void receive(list[0])
  }
  useEffect(() => {
    const target = host.current
    if (!target) return
    function over(e: DragEvent) {
      e.preventDefault()
      highlight(true)
    }
    function leave() {
      highlight(false)
    }
    function replace(e: DragEvent) {
      e.preventDefault()
      leave()
      if (e.dataTransfer) files(e.dataTransfer.files)
    }
    target.addEventListener('dragover', over)
    target.addEventListener('dragleave', leave)
    target.addEventListener('drop', replace)
    return () => {
      target.removeEventListener('dragover', over)
      target.removeEventListener('dragleave', leave)
      target.removeEventListener('drop', replace)
    }
  })
  function drop(e: React.DragEvent) {
    e.preventDefault()
    highlight(false)
    files(e.dataTransfer.files)
  }
  function openProfile() {
    edit(encode(info, options, mapping))
    say('')
    settings.current?.showModal()
  }
  function useDraft(text: string | null) {
    try {
      if (!text) throw Error('이 모델에 저장한 설정이 없습니다.')
      apply(text)
    } catch (e) {
      say(e instanceof Error ? e.message : '설정을 확인하세요.')
    }
  }
  const text = encode(info, options, mapping)
  const name = info.filename
  function selectFile(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (file) void receive(file)
  }
  return (
    <>
      <section className="glb-library" aria-label="파일과 예제">
        <input
          ref={picker}
          hidden
          type="file"
          accept=".glb,model/gltf-binary,.json"
          aria-label="GLB 파일 선택"
          onChange={(e) => selectFile(e.currentTarget)}
        />
        <button
          type="button"
          className={'glb-drop' + (drag ? ' dragging' : '')}
          disabled={disabled}
          onDragOver={(e) => {
            e.preventDefault()
            highlight(true)
          }}
          onDragLeave={() => highlight(false)}
          onDrop={drop}
          onClick={() => picker.current?.click()}
        >
          <FileUp />
          <span>
            <b>GLB 가져오기</b>
            <small>여기에 놓거나 파일 선택 · 최대 64MB</small>
          </span>
        </button>
        <div className="glb-tools">
          <div>
            {(['nuri', 'moa'] as const).map((item, i) => (
              <button key={item} disabled={disabled} onClick={() => receive(item)}>
                <Box />
                {i ? '모아' : '누리'}
              </button>
            ))}
          </div>
          <div>
            <button
              disabled={disabled}
              onClick={() => {
                select(info.clips.length ? 'clips' : 'joints')
                inspector.current?.showModal()
              }}
            >
              <Info />
              모델 정보
            </button>
            <button disabled={disabled} onClick={openProfile}>
              <FileJson />
              설정 관리
            </button>
          </div>
        </div>
      </section>
      <div className="glb-line" aria-live="polite">
        <strong title={name}>{name}</strong>
        <span>
          {info.vertices.toLocaleString('ko-KR')} 정점 · {info.triangles.toLocaleString('ko-KR')}{' '}
          삼각형 · 관절 {info.joints.length}개 · 동작 {info.clips.length}개
        </span>
        {clip >= 0 && (
          <button className="glb-stop" onClick={() => lab.current?.preview(-1)}>
            <Square />
            {info.clips[clip]?.name} 정지
          </button>
        )}
      </div>
      <p className="glb-note" role="status">
        {busy
          ? '파일을 읽고 있습니다…'
          : message ||
            '파일은 이 기기에서만 처리합니다. 모아를 선택하면 동작 두 개를 미리 볼 수 있습니다.'}
      </p>
      <dialog ref={inspector} className="glb-dialog" aria-label="모델 정보">
        <article>
          <div className="phase">
            MODEL · {(info.bytes / 1024).toFixed(1)} KB
            <button aria-label="모델 정보 닫기" onClick={() => inspector.current?.close()}>
              <X />
            </button>
          </div>
          <h2>{name}</h2>
          <p>
            정점 {info.vertices.toLocaleString('ko-KR')}개 · 삼각형{' '}
            {info.triangles.toLocaleString('ko-KR')}개
          </p>
          <div className="glb-tabs">
            <button aria-pressed={tab === 'joints'} onClick={() => select('joints')}>
              관절 계층 ({info.joints.length})
            </button>
            <button aria-pressed={tab === 'clips'} onClick={() => select('clips')}>
              내장 동작 ({info.clips.length})
            </button>
          </div>
          {tab === 'joints' ? (
            <div className="glb-tree">
              {info.joints.length ? (
                info.joints.map(({ depth, name }, i) => (
                  <div key={i} style={{ paddingLeft: Math.min(depth, 15) * 14 + 8 }}>
                    <small>{i + 1}</small>
                    {depth ? '└ ' : ''}
                    {name}
                  </div>
                ))
              ) : (
                <p>뼈대가 없는 모델입니다. 메시와 캡슐은 그대로 비교할 수 있습니다.</p>
              )}
            </div>
          ) : info.clips.length ? (
            <>
              <div className="glb-list">
                {info.clips.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      set({ ...options, model: true })
                      lab.current?.preview(i)
                      inspector.current?.close()
                    }}
                  >
                    <Play />
                    <b>{c.name}</b>
                    <small>{c.seconds.toFixed(2)}초</small>
                  </button>
                ))}
              </div>
              <p>
                동작을 선택하면 반복 재생합니다. 연결을 브라우저에 저장한 후 L13에서 같은 GLB를 열면
                자동으로 전환됩니다.
              </p>
              <div className="glb-map">
                {slotKeys.map((slot) => (
                  <label key={slot}>
                    {slots[slot]}
                    <select
                      value={mapping[slot] ?? ''}
                      onChange={(e) =>
                        map({
                          ...mapping,
                          [slot]: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                    >
                      <option value="">미지정</option>
                      {info.clips.map((c, i) => (
                        <option value={i} key={i}>
                          {i + 1} · {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </>
          ) : (
            <p>내장 동작이 없습니다. 예제 모아에서 재생을 실험해 보세요.</p>
          )}
        </article>
      </dialog>
      <dialog ref={settings} className="glb-dialog" aria-label="캐릭터 설정">
        <article>
          <div className="phase">
            PROFILE · JSON
            <button aria-label="설정 닫기" onClick={() => settings.current?.close()}>
              <X />
            </button>
          </div>
          <h2>{name}</h2>
          <p>현재 정렬과 동작 연결만 저장합니다. 같은 GLB를 다시 연 다음 설정을 불러오세요.</p>
          <div className="glb-buttons">
            <button
              disabled={busy}
              onClick={() => {
                try {
                  localStorage.setItem(key, text)
                  say('현재 설정을 이 브라우저에 저장했습니다.')
                } catch {
                  say('브라우저 저장소를 사용할 수 없습니다. JSON으로 내보내세요.')
                }
              }}
            >
              <Check />
              브라우저 저장
            </button>
            <button
              disabled={busy}
              onClick={() => {
                try {
                  useDraft(localStorage.getItem(key))
                } catch {
                  say('저장소를 읽지 못했습니다.')
                }
              }}
            >
              저장본 복원
            </button>
            <a
              download={name.replace(/\.glb$/i, '') + '.config.json'}
              href={'data:application/json;charset=utf-8,' + encodeURIComponent(text)}
            >
              <Download />
              JSON 내보내기
            </a>
            <button disabled={busy} onClick={() => json.current?.click()}>
              <FolderOpen />
              JSON 불러오기
            </button>
            <input
              hidden
              type="file"
              ref={json}
              accept=".json,application/json"
              aria-label="JSON 파일 선택"
              onChange={(e) => selectFile(e.currentTarget)}
            />
          </div>
          <details>
            <summary>JSON 복사 또는 붙여넣기</summary>
            <textarea
              aria-label="설정 JSON"
              maxLength={maxConfig}
              spellCheck={false}
              value={draft}
              onChange={(e) => edit(e.target.value)}
            />
            <button className="glb-apply" disabled={busy} onClick={() => useDraft(draft)}>
              입력한 JSON 적용
            </button>
          </details>
          <p role="status">{feedback}</p>
        </article>
      </dialog>
    </>
  )
}
