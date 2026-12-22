# 파일럿 상태 · V0

**V0 파일럿의 정규 작업 20개를 모두 마쳤다. 다음은 [이관표](../TRANSFER.md#v1-첫-작업)의 V1 첫 작업이다.**

| 항목 | 현재 값 |
|---|---|
| 최신 기록 | [S026](SESSION_LOG.md#s026) · 12월 21일 저장·이동 수정과 [잠실 보행 실험](http://127.0.0.1:4173/#jamsil-walk) · [누적 현황](PROGRESS.md) |
| 파일럿 완료 | [S024](SESSION_LOG.md#s024) · [L20 재현과 이관 결정](phases/L20.md) |
| 진척 | 20 / 20개 · 100% · P0~P9 및 추가 실험 L12.5 완료 |
| L20 빌드 식별자 | 커밋 `3dbfe6e` · dist 해시 `034057ec51717751` |
| 실행 | version0_pilot에서 npm ci → npm run build → npm run preview -- --host 127.0.0.1 --port 4173 --strictPort · [자유 플레이](http://127.0.0.1:4173/#play) |
| L20 검증 | 깨끗한 설치에서 타입 검사, Vitest 22개 파일 174건, 빌드 통과. 정적 미리보기에서 Windows Chrome Playwright 28건 모두 통과. K1~K6 통과 |
| S026 검증 | 타입 검사·Vitest 25개 파일 189건·빌드 통과. 내장 브라우저로 두 화면의 이동과 자유 플레이 위치 복원 확인. Playwright 30건은 목록 확인만 완료 |
| 제약 | [잠실 보행](../MAP.md)은 평면 충돌과 잠실대교 경사로를 쓴다. 실측 고도·구역 로딩·의뢰 통합은 V1에서 진행한다. |

## V1 시작 순서

1. [이관표](../TRANSFER.md)의 판정과 [L20 미해결 문제](phases/L20.md#미해결-문제)를 확인한다.
2. `version1/`을 독립 Vite 프로젝트로 만들고, "직접 이관" 대상인 루프·렌더러·라우터를 테스트와 함께 옮긴다. 파일럿 경로 import 0건을 검사한다.
3. Walker와 저장 모듈을 "수정 후 이관" 항목에 적힌 수정과 함께 옮기고, V1 세션 기록을 `version1/currentDevLevel/SESSION_LOG.md`에 S001부터 시작한다.
