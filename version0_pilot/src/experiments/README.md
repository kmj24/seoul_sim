# 실험 메뉴

[라우터](../main.tsx)는 관찰 지도와 실험 화면 16개, 잠실 보행과 자유 플레이 각 1개 중 한 화면을 연다. 메뉴는 P0~P8과 자유 플레이 10개 항목이다. 한 폴더에서 여러 화면을 관리하며, 화면별 주소와 조작법은 [실행 안내](../../README.md)에 있다.

- [jamsil-walk · 잠실 거리 걷기](../game/JamsilWalk.tsx) · [지도 기준](../../MAP.md)
- [00-map · 잠실 관찰 지도](../../MAP.md)
- [01-basic-scene · 좌표와 카메라 투영](../../currentDevLevel/phases/P1.md)
- [02-character · 이동과 3인칭 카메라](../../currentDevLevel/phases/P2.md)
- [03-physics · 물리와 충돌](../../currentDevLevel/phases/P3.md)
- [04-city · 데이터로 가상 도시 만들기](../../currentDevLevel/phases/P4.md)
- [05-environment · 빛과 환경음](../../currentDevLevel/phases/P5.md)
- [06-animation · 캐릭터와 애니메이션](../../currentDevLevel/phases/P6.md)
- [07-rpg · 작은 RPG와 저장](../../currentDevLevel/phases/P7.md)
- [08-optimization · 성능과 월드 스트리밍](../../currentDevLevel/phases/P8.md)
- [play · P9 자유 플레이](../../currentDevLevel/phases/L19.md) · [통합 코드](../game/FreePlay.tsx)

P6의 `#06-import`와 `#06-motion`에서 외부 GLB를 시험할 수 있다. `#play`는 기본 누리 모델을 사용한다. `#07-npc`의 실험 기록과 `#play`의 진행은 따로 저장된다. [V1 시작 순서](../../currentDevLevel/STATUS.md)
