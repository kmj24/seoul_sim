# 파일럿 상태 · V0

**다음 작업은 [P9 L19 통합과 반복 실행](phases/P9.md#l19)**다.

| 항목 | 현재 값 |
|---|---|
| 최신 기록 | [S022](SESSION_LOG.md#s022) · [L18 실측](phases/L18.md) · [누적 현황](PROGRESS.md) |
| 진척 | 18 / 20개 · 90% · P0~P8 및 추가 실험 L12.5 완료 |
| 실행 | version0_pilot에서 npm run dev -- --host 127.0.0.1 --port 4173 --strictPort · [구역 생명주기](http://127.0.0.1:4173/#08-zones) |
| 검증 | Vitest 21개 파일 169건, 타입 검사, 빌드 통과. Windows Chrome Playwright 25건 중 phase4 1건은 변경 전 커밋에서도 실패 |
| 제약 | L18 왕복은 가려진 내장 브라우저에서 측정해 프레임 간격이 약 1초였다. phase4 수변 이탈 시나리오의 실패 원인은 아직 조사하지 않았다. |

## S023 시작 순서

1. [P9 계획](phases/P9.md#l19)과 [L18 한계](phases/L18.md#한계와-다음-작업)를 확인한다.
2. `systems/Walker.ts`가 `experiments/`의 상수와 타입을 가져오는 의존을 `systems/`로 옮긴 뒤 `src/game/`에서 보행·의뢰·저장·구역 로딩을 합친다.
3. phase4 수변 이탈 E2E가 변경 전 커밋에서도 실패하는 원인을 먼저 확인해 K3 통합 회귀 검사의 기준을 복구한다.
