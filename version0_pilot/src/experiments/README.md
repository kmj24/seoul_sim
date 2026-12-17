# 실험 메뉴

장면 ID와 디렉터리 이름은 일치시킨다. 구현 시 한 번에 하나의 장면만 활성화한다. P0는 앱 기반이며 P9는 `src/game/`에서 통합한다. P1과 P2(L03~L04), P3의 수직 점프(L05)와 장애물 보행(L06)을 구현했다. 03-physics에서 #03-physics와 #03-course를 함께 관리한다. 04-city에서 #04-city의 도시 생성(L07), #04-walk의 보행(L08), #04-view의 조망(L09)을 함께 관리한다. P3와 P4가 src/systems/Walker.ts를 공유한다. P5는 #05-environment에서 노을과 야간(L10)을 비교한다. #05-lake에서 수면 효과를 비교하고 거리별 환경음(L11)을 듣는다. 다음은 P6 GLB와 피벗(L12)이다. [진행 기록](../../currentDevLevel/STATUS.md)을 먼저 확인한다.

- [01-basic-scene · 좌표와 카메라 투영](../../currentDevLevel/phases/P1.md)
- [02-character · 이동과 3인칭 카메라](../../currentDevLevel/phases/P2.md)
- [03-physics · 물리와 충돌](../../currentDevLevel/phases/P3.md)
- [04-city · 데이터로 가상 도시 만들기](../../currentDevLevel/phases/P4.md)
- [05-environment · 빛과 환경음](../../currentDevLevel/phases/P5.md)
- [06-animation · 캐릭터와 애니메이션](../../currentDevLevel/phases/P6.md)
- [07-rpg · 작은 RPG와 저장](../../currentDevLevel/phases/P7.md)
- [08-optimization · 성능과 월드 스트리밍](../../currentDevLevel/phases/P8.md)
