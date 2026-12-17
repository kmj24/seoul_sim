# 파일럿 상태 · V0

**다음 작업은 [P6 / L12 · GLB와 피벗](phases/P6.md#l12)**이다.

| 항목 | 현재 값 |
|---|---|
| 최신 기록 | [S013](SESSION_LOG.md#s013) · 이전 [S012](SESSION_LOG.md#s012) |
| 진척 | 11 / 20개 · 55% · P0~P5 완료, P6~P9 미착수 |
| 실행 | version0_pilot에서 npm run dev · [실험 메뉴](../README.md) · 미리보기 [빛 실험](http://127.0.0.1:4173/#05-environment) · [호수와 음향](http://127.0.0.1:4173/#05-lake) |
| 검증 | Vitest 112개, 타입 검사와 정적 빌드 통과. 내장 브라우저에서 효과 전환, 측정, 확대·복원과 음원 정리 확인 |
| 제약 | 300m 가상 도시와 합성음. Playwright용 Chromium은 macOS Mach 포트 권한으로 실행 불가. L07과 L11의 파일 다운로드 완료는 미확인 |
| 시간 | 실제 투입 시간 미기록 |

1. [S013](SESSION_LOG.md#s013), [P6](phases/P6.md), [모델 노트](../../learning/08_ANIMATION.md)를 읽고 npm test로 기준선을 확인한다.
2. src/systems/Walker.ts와 src/experiments/03-physics/의 계단 및 캡슐 기준을 확인한다. 테스트 캐릭터의 출처와 사용 범위를 문서화한다.
3. src/experiments/06-animation/에서 GLB를 읽고 발 위치·앞 방향·스케일을 별도 부모 그룹에서 맞춘다. 충돌체와 뼈대를 함께 표시한다.
4. 정면·측면·계단 위에서 발 위치를 비교하고 모델을 숨겨도 같은 입력의 이동 거리와 충돌 결과가 일치하는지 측정한다. S014와 학습 노트에 단위·축·오프셋과 결과를 남긴다. 모션 전환은 L13이다.

S008에서 복구한 파일럿과 학습 노트를 사용한다. 디스크에서 누락된 루트 문서와 다른 버전의 사본은 L10 백업에서 이어서 L11 전체 ZIP에 포함한다.

[전체 작업표](README.md) · [파일럿 범위](../PROJECT_PLAN.md)
