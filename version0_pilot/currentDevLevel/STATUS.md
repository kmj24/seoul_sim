# 파일럿 상태 · V0

**다음 작업은 [P9 L20 재현과 이관 결정](phases/P9.md#l20)**다.

| 항목 | 현재 값 |
|---|---|
| 최신 기록 | [S023](SESSION_LOG.md#s023) · [L19 통합](phases/L19.md) · [누적 현황](PROGRESS.md) |
| 진척 | 19 / 20개 · 95% · P0~P8, P9 L19 및 추가 실험 L12.5 완료 |
| 실행 | version0_pilot에서 npm run dev -- --host 127.0.0.1 --port 4173 --strictPort · [자유 플레이](http://127.0.0.1:4173/#play) |
| 검증 | Vitest 22개 파일 174건, 타입 검사, 빌드 통과. Windows Chrome Playwright 28건 중 27건 통과. phase4 1건은 변경 전 커밋에서도 실패 |
| 제약 | K3은 phase4 수변 이탈 실패 원인을 찾기 전까지 보류다. 자유 플레이는 실험 폴더의 모듈을 직접 가져온다. |

## S024 시작 순서

1. [P9 L20 완료 기준](phases/P9.md#l20)과 [L19 한계](phases/L19.md#한계)를 확인한다.
2. phase4 수변 이탈 E2E 실패 원인을 찾아 K3을 판정한다.
3. 깨끗한 설치(npm ci)와 정적 빌드 미리보기에서 자유 플레이 의뢰를 완료·복원하고, 빌드 식별자와 함께 [이관표](../TRANSFER.md)의 판정을 채운다.
