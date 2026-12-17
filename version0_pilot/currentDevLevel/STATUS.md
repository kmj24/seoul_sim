# 파일럿 상태 · V0

**다음 작업은 [P7 / L14 · NPC와 지도](phases/P7.md#l14)**다.

| 항목 | 현재 값 |
|---|---|
| 최신 기록 | [S017 모션 전환](SESSION_LOG.md#s017) · 이전 [S016](SESSION_LOG.md#s016) · [누적 현황](PROGRESS.md) |
| 진척 | 13 / 20개 · 65% · P0~P6 및 추가 실험 L12.5 완료, P7~P9 미착수 |
| 실행 | version0_pilot에서 npm run dev · [실험 메뉴](../README.md) · [모션 전환](http://127.0.0.1:4173/#06-motion) · [도시 보행](http://127.0.0.1:4173/#04-walk) |
| 검증 | Vitest 16개 파일 138개, 타입 검사와 빌드 통과. 브라우저에서 7개 측정 조건과 모아 설정 복원, 장면 왕복 확인 |
| 제약 | L13은 독립 평지 트랙이며 누리만 발 오차를 측정한다. 독립 Chromium의 macOS Mach 포트 권한 문제로 E2E 16건 미실행. 세부 미검증 범위는 누적 현황 참조 |
| 시간 | 실제 투입 시간 미기록 |

## S018 시작 순서

1. [S017](SESSION_LOG.md#s017), [P7](phases/P7.md#l14), [게임 시스템 노트](../../learning/09_GAME_SYSTEM.md)를 읽고 version0_pilot에서 npm test로 기준선을 확인한다.
2. [P4 도시](../src/experiments/04-city/district.ts), [동선](../src/experiments/04-city/routes.ts), [보행](../src/experiments/04-city/WalkLab.tsx), [구도](../src/experiments/04-city/framing.ts)를 살핀다. 300m 가상 도시의 m 단위 좌표를 사용한다.
3. 안내원 1명과 경유점을 걷는 시민 2명을 준비한다. [L13 동작](../src/experiments/06-animation/motion.ts)의 Animator를 활용할 때는 도시의 수평 변위와 접지를 전달한다. 직선 트랙과 평지 전용 보정은 분리한다.
4. E 대화의 거리·시야·대상 선택을 검사한다. 둘이 겹쳐도 한 명만 선택되는지, 벽 뒤 인물을 배제하는지, 북쪽 이동이 미니맵 상단과 일치하는지 확인한다. 사진 의뢰는 L15, 저장 실패와 재접속은 L16에서 다룬다.

[전체 작업표](README.md) · [파일럿 범위](../PROJECT_PLAN.md) · [지도 축척](../MAP.md)
