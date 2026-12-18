# 파일럿 상태 · V0

**다음 작업은 [P8 L18 구역 생명주기](phases/P8.md#l18)**다.

| 항목 | 현재 값 |
|---|---|
| 최신 기록 | [S021](SESSION_LOG.md#s021) · [L17 실측과 원본](phases/L17.md) · [누적 현황](PROGRESS.md) |
| 진척 | 17 / 20개 · 85% · P0~P7, P8 L17 및 추가 실험 L12.5 완료 |
| 실행 | version0_pilot에서 npm run dev -- --host 127.0.0.1 --port 4173 --strictPort · [부하 시험](http://127.0.0.1:4173/#08-load) |
| 검증 | Vitest 20개 파일 156건, 타입 검사, 빌드, Windows Chrome Playwright 24건 통과 |
| 제약 | SwiftShader 소프트웨어 렌더링 결과다. 실제 GPU와 통합 게임 성능은 별도 확인이 필요하다. |

## S022 시작 순서

1. [P8 계획](phases/P8.md#l18), [측정 원리](../../learning/10_OPTIMIZATION.md)와 [L17 장면](../src/experiments/08-optimization/stage.ts)을 확인한다.
2. 구역 격자, 인접 구역 로딩과 원거리 단순 모델, 공유 자원 해제를 구현한다.
3. 지연 응답과 역순 완료를 재현하고 경계 5회 왕복 전후의 구역·텍스처·충돌체 수를 비교한다.
