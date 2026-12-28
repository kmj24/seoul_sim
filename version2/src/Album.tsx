import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Camera, Check, Download, Images, MapPin, RefreshCw, RotateCcw } from 'lucide-react'
import type { Photo, WalkAlbum } from './game/album'
import { photoLines, photoTalk } from './game/host'

function useAlbum(album: WalkAlbum) {
  const state = useSyncExternalStore(album.subscribe, album.snapshot)
  useEffect(() => {
    void album.load()
  }, [album])
  return state
}

// Blob 주소는 사진이 바뀌거나 창이 닫힐 때 반환한다.
function usePhotoUrl(photo: Photo | null) {
  const [url, setUrl] = useState('')
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    if (!photo) return
    const src = URL.createObjectURL(photo.blob)
    setUrl(src)
    setBroken(false)
    return () => URL.revokeObjectURL(src)
  }, [photo])
  return { url, broken, fail: () => setBroken(true) }
}
const photoAlt = '산책하며 찍은 롯데월드타워'

const conflictNote = '다른 탭에서 사진을 변경했습니다. 앨범에서 새 사진을 다운로드한 뒤 새로고침하세요.'
const messages = {
  idle: '앨범을 열고 있어요.',
  loading: '사진을 불러오고 있어요.',
  ready: '',
  capturing: '사진을 만들고 있어요.',
  saving: '앨범에 저장하고 있어요.',
  saved: '앨범에 저장했어요. 다시 촬영하면 사진이 교체돼요.',
  temporary: '저장 실패 · 새 사진은 현재 탭에서만 볼 수 있어요.',
  readError: '저장된 사진을 불러올 수 없어요.',
  captureError: '촬영에 실패했어요. 다시 시도해 주세요.',
}

type Props = { album: WalkAlbum; close: () => void }

export function PhotoControls({ album, close, open }: { open: () => void } & Props) {
  const { status, photo, conflict } = useAlbum(album)
  useEffect(() => {
    function shutter(event: KeyboardEvent) {
      if (event.code !== 'KeyP' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      event.preventDefault()
      void album.shoot()
    }
    window.addEventListener('keydown', shutter)
    return () => window.removeEventListener('keydown', shutter)
  }, [album])
  return (
    <div className="photo-controls">
      <div className="photo-feedback" role="status">
        {status === 'saved' && <Check size={16} />}
        {conflict ? conflictNote : messages[status] ||
          (photo ? '다시 촬영하면 이전 사진을 교체해요.' : '최근 사진 한 장을 앨범에 보관해요.')}
      </div>
      <div className="shutter-row">
        <button className="shoot" disabled={album.busy} onClick={() => void album.shoot()}>
          <Camera size={19} /> {photo ? '다시 촬영' : '사진 촬영'} <kbd>P</kbd>
        </button>
        <button onClick={open} title="산책 앨범 (L)">
          <Images size={18} /> 앨범
        </button>
        <button className="return-walk" onClick={close} aria-label="산책으로 돌아가기">
          <RotateCcw size={17} /> 산책으로
        </button>
      </div>
    </div>
  )
}

export function AlbumPanel({
  album,
  close,
  fromView,
  children,
}: Props & { fromView: boolean; children: ReactNode }) {
  const { status, photo, conflict } = useAlbum(album)
  const { url, broken, fail } = usePhotoUrl(photo)

  return (
    <>
      <h2 id="dialog-title">
        <Images size={23} />
        산책 앨범
      </h2>
      {photo && !broken ? (
        <figure>
          {url && <img src={url} alt={photoAlt} onError={fail} />}
          <figcaption>
            <div>
              <strong>
                <MapPin size={16} /> 석촌호수 동호 · 롯데월드타워
              </strong>
              <time dateTime={new Date(photo.takenAt).toISOString()}>
                {new Date(photo.takenAt).toLocaleString('ko-KR')} · {photo.width} × {photo.height}
              </time>
            </div>
            {url && (
              <a
                className="download"
                href={url}
                download={'seokchon-' + photo.takenAt + '.jpg'}
                aria-label="사진 다운로드"
                title="사진 다운로드"
              >
                <Download size={20} />
              </a>
            )}
          </figcaption>
          {children}
        </figure>
      ) : (
        <div className="empty-photo">
          <Camera size={34} />
          <strong>
            {broken || status === 'readError'
              ? '사진을 열 수 없어요'
              : album.busy || status === 'idle'
                ? '사진을 준비하고 있어요'
                : '첫 사진을 남겨 보세요'}
          </strong>
          {!album.busy && status !== 'idle' && (
            <p>
              {fromView
                ? '전망으로 돌아가 사진 촬영을 눌러 보세요.'
                : '금색 원에서 타워를 감상한 뒤 사진을 찍어 보세요.'}
            </p>
          )}
        </div>
      )}
      <div className="album-note" role="status">
        {conflict ? conflictNote : messages[status] || '최근 사진 한 장만 남아요. 다시 촬영하면 이전 사진을 교체해요.'}
      </div>
      {status === 'temporary' && !conflict && (
        <button className="reset" onClick={() => void album.retry()}>
          <RefreshCw size={16} />
          저장 다시 시도
        </button>
      )}
      {status === 'readError' && (
        <button className="reset" onClick={() => void album.load()}>
          <RefreshCw size={16} />
          다시 불러오기
        </button>
      )}
      <button className="continue" onClick={close}>
        {fromView ? '전망으로 돌아가기' : '산책 계속하기'}
      </button>
    </>
  )
}

// 다온과 같은 사진을 본다. 세션의 앨범을 그대로 구독하므로 사진을 복사하거나 새로 저장하지 않는다.
export function PhotoTalk({ album, back }: { album: WalkAlbum; back: () => void }) {
  const { status, photo, conflict } = useAlbum(album)
  const { url, broken, fail } = usePhotoUrl(photo)
  const talk = photoTalk(status, !!photo, broken)
  const visible = photo && url && !broken
  return (
    <div className={visible ? 'shared-photo' : ''}>
      {visible && (
        <figure>
          <img src={url} alt={photoAlt} onError={fail} />
          <figcaption>
            <time dateTime={new Date(photo.takenAt).toISOString()}>
              {new Date(photo.takenAt).toLocaleString('ko-KR')}
            </time>
          </figcaption>
        </figure>
      )}
      <div>
        <p id="host-line" role="status">
          {conflict ? conflictNote : photoLines[talk]}
        </p>
        <div className="reply">
          <button className="reset" onClick={back}>
            대화로 돌아가기
          </button>
          {talk === 'temporary' && !conflict && (
            <button className="continue" onClick={() => void album.retry()}>
              <RefreshCw size={16} /> 저장 다시 시도
            </button>
          )}
          {status === 'readError' && (
            <button className="continue" onClick={() => void album.load()}>
              <RefreshCw size={16} /> 다시 불러오기
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
