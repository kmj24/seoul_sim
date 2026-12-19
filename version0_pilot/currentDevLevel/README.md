# 파일럿 누적 계획 · 20개 작업

[누적 구현 현황](PROGRESS.md) · [재개 위치](STATUS.md) · [실험 계약과 완료 기준](../PROJECT_PLAN.md) · [세션 기록](SESSION_LOG.md) · [기록 양식](../../currentDevLevel/TEMPLATE.md)

L 번호는 작업 순서다. 세션 횟수나 달력 날짜와 분리한다. 예상 기간은 전일 작업량이다. 한 세션에서 여러 항목을 진행하거나 하나를 나눠도 된다.

| 단계 | 작업 | 단계 예상 | 누적 예상 | 학습 노트 | 상태 |
|---|---|---:|---:|---|---|
| [P0 · 실행 루프와 장면 교체](phases/P0.md) | L01 | 1일 | 1일 | [02_THREEJS](../../learning/02_THREEJS.md) | 완료 |
| [P1 · 좌표와 카메라 투영](phases/P1.md) | L02 | 1~2일 | 2~3일 | [01_3D_BASICS](../../learning/01_3D_BASICS.md) | 완료 |
| [P2 · 이동과 3인칭 카메라](phases/P2.md) | L03~L04 | 2일 | 4~5일 | [03_CAMERA](../../learning/03_CAMERA.md) | 완료 |
| [P3 · 물리와 충돌](phases/P3.md) | L05~L06 | 2일 | 6~7일 | [04_PHYSICS](../../learning/04_PHYSICS.md) | 완료 |
| [P4 · 데이터로 가상 도시 만들기](phases/P4.md) | L07~L09 | 2~3일 | 8~10일 | [05_WORLD](../../learning/05_WORLD.md) | 완료 |
| [P5 · 빛과 환경음](phases/P5.md) | L10~L11 | 2~3일 | 10~13일 | [06_ENVIRONMENT](../../learning/06_ENVIRONMENT.md) | 완료 |
| [P6 · 캐릭터와 애니메이션](phases/P6.md) | L12~L13 | 2일 | 12~15일 | [08_ANIMATION](../../learning/08_ANIMATION.md) | 완료 · [추가 실험 L12.5](phases/P6.md#l125) 포함 |
| [P7 · 작은 RPG와 저장](phases/P7.md) | L14~L16 | 2~3일 | 14~18일 | [09_GAME_SYSTEM](../../learning/09_GAME_SYSTEM.md) | 완료 · [검증](SESSION_LOG.md#s020) |
| [P8 · 성능과 월드 스트리밍](phases/P8.md) | L17~L18 | 2일 | 16~20일 | [10_OPTIMIZATION](../../learning/10_OPTIMIZATION.md) | [L17](phases/L17.md)·[L18](phases/L18.md) 완료 |
| [P9 · 통합 플레이와 회고](phases/P9.md) | L19~L20 | 1~2일 | 17~22일 | [10_OPTIMIZATION](../../learning/10_OPTIMIZATION.md) | [L19](phases/L19.md)·[L20](phases/L20.md) 완료 |

P0는 앱 기반, P1~P8은 다시 열 수 있는 실험 장면, P9는 통합 자유 플레이다. 매 세션이 끝날 때 변경한 작업 ID, 실행 명령 및 결과를 기록하고 STATUS.md에서 완료·진행 중·미실행을 구분한다. 실험별 예상값은 실제 성능 기록과 분리한다.
