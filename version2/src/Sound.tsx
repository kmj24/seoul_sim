import { useSyncExternalStore } from 'react'
import { Volume1, Volume2, VolumeX } from 'lucide-react'
import type { WalkSound } from './game/sound'

function useSound(sound: WalkSound) {
  const { volume, muted, failed, unsaved } = useSyncExternalStore(sound.subscribe, sound.snapshot)
  const silent = muted || volume === 0
  return { volume, failed, unsaved, silent, Icon: silent || failed ? VolumeX : volume < 0.5 ? Volume1 : Volume2 }
}

export function SoundButton({ sound, done }: { sound: WalkSound; done: () => void }) {
  const { silent, Icon } = useSound(sound)
  return (
    <button
      className="sound-toggle"
      title={(silent ? '소리 켜기' : '소리 끄기') + ' (N)'}
      aria-label="소리"
      aria-pressed={!silent}
      onClick={() => {
        sound.toggle()
        done()
      }}
    >
      <Icon />
    </button>
  )
}

export function SoundPanel({ sound }: { sound: WalkSound }) {
  const { volume, failed, unsaved, silent, Icon } = useSound(sound)
  const percent = silent ? 0 : Math.round(volume * 100)
  return (
    <div className="sound">
      <button aria-label={silent ? '소리 켜기' : '소리 끄기'} onClick={() => sound.toggle()}>
        <Icon size={18} />
      </button>
      <label>
        <span>
          소리 <b>{silent ? '꺼짐' : percent + '%'}</b>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          aria-label="음량"
          onChange={(e) => sound.set({ volume: Number(e.target.value) / 100, muted: false })}
        />
      </label>
      {unsaved && <p role="status">음량은 이 탭에만 적용됩니다. <button onClick={() => sound.set({})}>음량 다시 저장</button></p>}
      {failed && <p role="status">이 브라우저에서 소리를 켤 수 없어요. 음량을 바꾸면 다시 시도합니다.</p>}
    </div>
  )
}
