# FE 개발자를 위한 3D 실험 노트

[파일럿 누적 구현 현황](../version0_pilot/currentDevLevel/PROGRESS.md) · [실험 기록 양식](EXPERIMENT.md) · [용어집](GLOSSARY.md) · [파일럿 일정](../version0_pilot/currentDevLevel/README.md)

번호는 주제별 색인이다. 구현은 P0부터 진행하며 필요할 때 해당 노트를 연다. 실측 표에 실행 조건을 함께 기록한다. 모의 입력과 실제 기기 결과를 구분한다.

- [01 · 로컬 좌표에서 화면까지](01_3D_BASICS.md) · [P1 실험](../version0_pilot/currentDevLevel/phases/P1.md)
- [02 · 시간과 장면 소유권](02_THREEJS.md) · [P0 실험](../version0_pilot/currentDevLevel/phases/P0.md)
- [03 · 카메라와 이동 벡터](03_CAMERA.md) · [P2 실험](../version0_pilot/currentDevLevel/phases/P2.md)
- [04 · 물리와 충돌체](04_PHYSICS.md) · [P3 실험](../version0_pilot/currentDevLevel/phases/P3.md)
- [05 · 가상 월드와 재생성](05_WORLD.md) · [P4 실험](../version0_pilot/currentDevLevel/phases/P4.md)
- [06 · 조명과 재질, 수면과 환경음](06_ENVIRONMENT.md) · [P5 실험](../version0_pilot/currentDevLevel/phases/P5.md)
- [07 · 실측 좌표로 넘어가기](07_GIS.md) · [파일럿 지도와 축척](../version0_pilot/MAP.md) · [V1 M1 지도 작업](../version1/currentDevLevel/phases/M1.md#d12)
- [08 · 모델과 애니메이션](08_ANIMATION.md) · [L12 누리와 피벗](08_ANIMATION.md#l12) · [L12.5 외부 캐릭터 교체](08_ANIMATION.md#l125) · [L13 모션 전환](08_ANIMATION.md#l13) · [P6 실험](../version0_pilot/currentDevLevel/phases/P6.md)
- [09 · 퀘스트와 저장의 경계](09_GAME_SYSTEM.md) · [P7 실험](../version0_pilot/currentDevLevel/phases/P7.md)
- [10 · 렌더링 병목 찾기](10_OPTIMIZATION.md) · [P8 실험](../version0_pilot/currentDevLevel/phases/P8.md)

## 그래픽 파일럿 학습 경로

1. [G01 기준 장면](../graphics_pilot/currentDevLevel/G01.md)에서 세 시점을 비교한다. [실행 방법과 조작 키](../graphics_pilot/README.md)를 확인한다.
2. [G02 품질 설정](../graphics_pilot/currentDevLevel/G02.md)에서 배율, 그림자, 식생을 하나씩 바꾼 뒤 A로 돌아온다. 구도가 같아도 출력 해상도가 달라질 수 있다.
3. [G03 공유 자원](../graphics_pilot/currentDevLevel/G03.md)을 펼쳐 보고 출발점 → 코스 끝 → 출발점으로 이동한다. 재질 5개가 유지되는 동안 참조 수만 13 → 12 → 13으로 변하는 이유를 [구역 제거 테스트](../graphics_pilot/tests/materials.test.ts)에서 확인한다.
4. [G04 UV와 배치](../graphics_pilot/currentDevLevel/G04.md)에서 벤치를 확대해 가로 2.6m 판자에 10cm짜리 무늬가 26칸 들어가는지 본다. 평지와 6% 경사를 번갈아 보고 경계에서 UV가 이어지는 이유를 [분할 테스트](../graphics_pilot/tests/uv.test.ts)로 확인한다.
5. [G05 보도블록 실험](../graphics_pilot/currentDevLevel/G05.md)에서 같은 이미지로 Lambert와 Standard를 비교한다. 포장 근접에서 노멀, 거칠기, 틈새 음영을 바꾸고 [맵 설정](../graphics_pilot/SETTINGS.md#paving)과 공유 자원 수를 확인한다. [Blender 재질 실습](../modeling/08_UV_AND_MATERIALS.md)과 연결해 같은 표면을 비교한다.
6. [G06 HDR 환경광](../graphics_pilot/currentDevLevel/G06.md)에서 PBR 포장을 고정하고 기존 조명, HDR 추가, HDR 균형을 비교한다. 짙은 유리에서 환경 방향을 180° 돌리고 어떤 빛이 고정되는지 본다. [테스트](../graphics_pilot/tests/daylight.test.ts)로 늦은 응답과 초기화를 확인한다.
7. [G07 색 관리](../graphics_pilot/currentDevLevel/G07.md)에서 하늘과 회색 구를 클릭해 기존 출력과 ACES 노출별 색을 비교한다. [검사 코드](../graphics_pilot/src/graphics/renderer/colorProbe.ts)에서 PNG와 WebGL의 행 방향을 어떻게 맞추는지 확인한다.
8. [G0~G5 계획](../graphics_pilot/currentDevLevel/ROADMAP.md)을 따라 한 번에 한 효과를 시험한다. [측정표](../graphics_pilot/currentDevLevel/ROADMAP.md#measure)와 비교 사진의 경로를 [그래픽 세션 이력](../graphics_pilot/currentDevLevel/SESSION_LOG.md)에 남긴다.
