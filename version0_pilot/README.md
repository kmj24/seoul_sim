# V0 · 3D 오픈월드 파일럿

[누적 구현 현황](currentDevLevel/PROGRESS.md) · [재개 지점](currentDevLevel/STATUS.md) · [실험 일정](currentDevLevel/README.md) · [구현 계획](PROJECT_PLAN.md) · [학습 노트](../learning/README.md)

**2026-12-17 · P0~P6, 추가 실험 L12.5 완료** — [잠실 지도 관찰](http://127.0.0.1:4173/#00-map), [가상 도시 보행](http://127.0.0.1:4173/#04-walk), [호수와 음향](http://127.0.0.1:4173/#05-lake)을 각각 실행할 수 있다. 현재 [캐릭터 모델 정렬](http://127.0.0.1:4173/#06-animation), [외부 GLB 교체](http://127.0.0.1:4173/#06-import)와 [모션 전환](http://127.0.0.1:4173/#06-motion)까지 구현했다. 다음은 [P7 L14 NPC와 지도](currentDevLevel/phases/P7.md#l14)다.

기본적인 웹 개발은 익숙하다는 전제에서 시작한다. P0에서 프레임을 소유하는 앱을 세우고 P1~P8 실험을 다시 열 수 있게 구성한 뒤 P9에서 가상 광장부터 호수까지 연결한다.

- `src/engine/`은 렌더러, 시간, 입력과 장면의 생명주기를 관리한다.
- `src/systems/`은 카메라, 물리, 이동, 의뢰, 구역 등 실험과 게임에서 함께 쓰는 기능을 담는다.
- `src/components/`는 실험 메뉴, 설정 패널, HUD를 담당한다.
- `src/experiments/`에는 [단계별 실험 장면](src/experiments/README.md)을 둔다.
- `src/game/`은 독립 시험에서 통과한 기능을 통합한다.
- `public/`에는 공개할 수 있는 에셋, `tests/`에는 거리·물리·저장·자원 회수 검증을 둔다.

## 실행과 실험 메뉴

상단 메뉴로 단계를 옮기면 이전 장면을 해제하고 새 실험을 시작한다. P4의 도시 설정은 새로고침 전까지 공유한다. L09에서 저장한 시점과 도시 설정은 새로고침 뒤 재생성으로 불러올 수 있다. 아래 링크는 미리보기 서버 기준이다. 개발 서버에서는 터미널 주소 뒤에 같은 해시를 붙인다.

| 단계 | 조작과 학습 자료 |
|---|---|
| [P0 잠실 지도](http://127.0.0.1:4173/#00-map) | 기존 기본 주소에서도 열린다. 지점 이동과 낮·밤 전환을 확인한다. |
| [P1 좌표 실험](http://127.0.0.1:4173/#01-basic-scene) | 부모를 90° 돌리거나 화각과 배율을 바꾸고 기록 저장에서 현재 결과를 확인한다. [실측 좌표와 원리](../learning/01_3D_BASICS.md) |
| [P2 이동 실험](http://127.0.0.1:4173/#02-character) | L03~L04 독립 평면에서 WASD로 이동하고 드래그로 회전한다. 휠로 거리를 조절하고 장면 클릭 후 Space로 점프한다. [이동·카메라 원리와 결과](../learning/03_CAMERA.md) |
| [P3 물리 실험](http://127.0.0.1:4173/#03-physics) | L05 점프 버튼 또는 장면 클릭 후 Space로 점프한다. 초속 5m/s에서 중력 9.8과 4.9를 비교한다. [캡슐·접지와 실측 결과](../learning/04_PHYSICS.md) |
| [P3 장애물 보행](http://127.0.0.1:4173/#03-course) | L06 벽·턱·경사로·난간에서 WASD와 드래그로 이동한다. 자동 걷기, 360° 회전, 낙하 실험으로 검증한다. [원리와 측정 기록](../learning/04_PHYSICS.md) |
| [P4 가상 도시](http://127.0.0.1:4173/#04-city) | L07 시드, 일반 건물 수와 높이를 바꾼다. 재생성 일치와 오류 검사를 확인한다. |
| [P4 지면과 동선](http://127.0.0.1:4173/#04-walk) | L08 WASD 이동, 드래그 회전, 휠 확대, Space 점프. 수변 길 → 4배속 → 자동 보행 후 네 방향 측정과 수변 이탈 실험을 비교한다. [원리와 기록](../learning/05_WORLD.md) |
| [P4 반복 소품과 조망](http://127.0.0.1:4173/#04-view) | L09 기준점을 켜고 호수 전경을 저장한다. 광장과 산책로에서 가로수·가로등과 길 방향을 바꾸고 저장한 시점으로 재생성한다. [실험과 측정 결과](../learning/05_WORLD.md#l09) |
| [P5 빛 실험](http://127.0.0.1:4173/#05-environment) | L10 정오·노을·밤의 고정 구도를 비교하고 시간·그림자·타워 거칠기를 바꾼다. 비교 저장 후 새로고침과 복원을 실험한다. [원리와 실험](../learning/06_ENVIRONMENT.md#l10) |
| [P5 호수와 음향](http://127.0.0.1:4173/#05-lake) | L11 물결·반사·안개·그림자를 바꾸고 성능 비교로 세 장을 촬영한다. 소리 켜기 후 청취 위치를 옮긴다. [원리와 실험](../learning/06_ENVIRONMENT.md#l11) |
| [P6 캐릭터와 피벗](http://127.0.0.1:4173/#06-animation) | L12 누리 GLB를 불러와 정면·측면·계단 위에서 발과 뼈대를 검사한다. 이동 비교로 모델 표시 전후 충돌을 측정한다. [모델과 실험](../learning/08_ANIMATION.md#l12) |
| [P6 캐릭터 교체](http://127.0.0.1:4173/#06-import) | L12.5 모아 또는 내장 리소스를 포함한 GLB를 선택한다. 모델 정보에서 동작을 재생하고 설정 관리에서 정렬값을 저장한다. [실습](../learning/08_ANIMATION.md#l125) · [모아 설정](examples/moa.config.json) |
| [P6 모션 전환](http://127.0.0.1:4173/#06-motion) | L13 W·S와 Shift, Space로 수변 트랙을 이동한다. 10m 걷기·달리기와 착지를 측정한다. [실습과 결과](../learning/08_ANIMATION.md#l13) · [모션 GLB](public/models/nuri-motion.glb) |

### P2에서 추적 반응 비교하기

1. 시간 기반을 선택하고 90° 회전 측정을 누른다. 목표 각도와 실제 각도의 차이가 1° 이내가 되는 시간을 확인한다.
2. 이동과 표시에서 표시 제한을 30Hz로 바꾸고 고정 비율과 시간 기반 방식을 비교한다. 아래 표의 120Hz는 모의 입력이다.
3. 추적 거리와 화각을 따로 조절한다. 마우스 고정은 Esc로 해제한다. 지원되지 않는 환경에서는 드래그가 유지된다. 초기화로 시작 상태를 복원한다.

### 설치와 실행

개발 서버는 이 버전 폴더에서 실행한다. 최초 설치 또는 새 작업 사본에서는 `npm ci`를 먼저 실행한다. 기존 작업 폴더는 설치된 상태다.

~~~sh
cd /Users/teemstone/Develop/seoul_sim/version0_pilot
npm run dev -- --host 127.0.0.1
~~~

터미널에 표시된 로컬 주소를 연다. WebGL 2가 필요하다. 테스트 환경은 Node 24.21.0, npm 11.19.0, React 19.3.1, TypeScript 5.9.3, Vite 8.4.4, Three.js 0.187.0이었다. 의존성 버전은 package-lock.json을 기준으로 한다.

| 명령 | 확인하는 범위 |
|---|---|
| `npm run typecheck` | 타입과 테스트 코드 |
| `npm test` | 루프 예약과 중단, 장면 리스너, 투영 좌표, 고정 시간 이동·보간, Rapier 접지·점프, 카메라 가림, 도시 재생성, 경로, 조명, 수면, 음원 종료와 비교 결과 저장, GLB 정렬과 이동 검사 |
| `npm run build` | 타입 검사 후 dist 생성 |
| `npm run preview -- --host 127.0.0.1` | 빌드 결과 로컬 미리보기 |
| `npm run test:e2e` | 빌드 후 Playwright로 장면 교체와 복귀, 좌표·캡처·이동·점프·도시·조명·호수·모델 정렬 확인. 별도 Chromium 환경과 빈 포트 4180 필요 |

Playwright 실행 환경에서는 최초에 `npx playwright install chromium`으로 브라우저를 준비한다. macOS에서 별도 Chromium의 Mach 포트 권한 오류로 시나리오를 실행하지 못한 경우와 내장 브라우저의 수동 확인 결과를 [검증 기록](currentDevLevel/SESSION_LOG.md#s015)에 구분했다.

## P0에서 소스를 읽는 순서

1. [main.tsx](src/main.tsx)에서 렌더러를 생성하고 [MapLab.tsx](src/MapLab.tsx)에서 Lab을 만들고 해제하는 지점을 찾는다. React의 개발용 StrictMode 재마운트에서도 기존 앱을 정리한다.
2. [Lab.ts](src/engine/Lab.ts)의 frame과 replace를 비교한다. 렌더러는 유지하고 장면만 바꾼다. 모니터는 약 250ms 간격과 사용자 동작 때만 새 스냅샷을 받는다.
3. [FrameLoop.ts](src/engine/FrameLoop.ts)의 ticket과 previous가 다음 콜백 중복과 긴 공백을 어떻게 방지하는지 확인한다.
4. [scene.ts](src/engine/scene.ts)의 AbortController와 dispose를 본다. [model.ts](src/engine/model.ts)는 전환 차이를 보여 주는 OSM 기반 관찰 모형을 구성한다. P0 지도에서의 캐릭터 이동은 후속 범위다.

[실험 절차와 결과](../learning/02_THREEJS.md) · [P1 좌표 실험](currentDevLevel/phases/P1.md)

## 잠실과 한강 일대 정사각형 지도

현재 시작 장면은 [3.85km × 3.85km 관찰 모형](MAP.md)이다. 전체 → 수직 보기로 범위를 확인한다. 11개 지점 버튼으로 이동하고 드래그로 지도를 민다. 휠이나 +/−로 확대하고 Shift + 드래그로 회전한다. P2는 평면 이동, P3는 독립된 물리 실험대에서 이동과 충돌을 검사한다. 잠실 지도 보행은 후속 범위다. OSM 가공 지도는 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)으로 제공한다. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
