import { expect, it } from 'vitest'
import { initialQuest, inventory, quest } from '../src/experiments/07-rpg/quest'
import { atLake } from '../src/experiments/07-rpg/photo'
import { overlook, plaza } from '../src/experiments/04-city/district'

it.each([true, false])('선촬영 %s · 보고 연타에도 보상은 한 번만 지급된다', early => {
  const accept = { type: 'accept' } as const
  const capture = { type: 'capture', image: 'snapshot' } as const
  const first = quest(initialQuest, early ? capture : accept)
  expect(quest(first, { type: 'report' })).toBe(first)
  const ready = quest(first, early ? accept : capture)
  expect(inventory(ready)).toEqual({ postcards: 0, xp: 0 })
  const complete = quest(ready, { type: 'report' })
  expect(inventory(complete)).toEqual({ postcards: 1, xp: 100 })
  expect(quest(complete, { type: 'report' })).toBe(complete)
  expect(quest(complete, { type: 'capture', image: 'next' })).toBe(complete)
})

it('실패한 촬영은 발견 기록을 만들거나 지우지 않는다', () => {
  const failed = { type: 'capture', image: '' } as const
  expect(quest(initialQuest, failed)).toBe(initialQuest)
  const found = quest(initialQuest, { type: 'capture', image: 'snapshot' })
  expect(quest(found, failed)).toBe(found)
})

it('도보로 도착한 수변 길과 전망점에서 전경 카메라를 쓸 수 있다', () => {
  expect(atLake(...plaza)).toBe(false)
  expect(atLake(plaza[0], plaza[1] + 25)).toBe(true)
  expect(atLake(...overlook)).toBe(true)
})
