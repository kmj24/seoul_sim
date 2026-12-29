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

1. [동호 남측 기준 장면](../graphics_pilot/currentDevLevel/STATUS.md)에서 카메라와 조명을 고정하고 기존 화면을 기록한다.
2. [보도블록 실험](../graphics_pilot/SETTINGS.md#paving)에서 UV, 노멀, 거칠기를 하나씩 바꾼다. [Blender 재질 실습](../modeling/08_UV_AND_MATERIALS.md)과 연결해 같은 표면을 비교한다.
3. [G0~G5 계획](../graphics_pilot/currentDevLevel/ROADMAP.md)을 따라 한 번에 한 효과를 시험한다. [측정표](../graphics_pilot/currentDevLevel/ROADMAP.md#measure)와 비교 사진의 경로를 [그래픽 세션 이력](../graphics_pilot/currentDevLevel/SESSION_LOG.md)에 남긴다.
