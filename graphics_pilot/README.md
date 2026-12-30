# Seoul Sim · 그래픽 파일럿

[G01 측정 결과와 사진](currentDevLevel/G01.md) · [G02 품질 비교와 결과](currentDevLevel/G02.md) · [G03 공유 자원 실험](currentDevLevel/G03.md) · [G04 UV와 배치](currentDevLevel/G04.md) · [G05 보도블록 PBR](currentDevLevel/G05.md) · [G06 HDR 환경광](currentDevLevel/G06.md) · [G07 색 관리](currentDevLevel/G07.md) · [다음 작업 G08](currentDevLevel/STATUS.md#g08) · [27개 작업과 완료 기준](currentDevLevel/ROADMAP.md) · [재질·조명 설정표](SETTINGS.md) · [실험 이력](currentDevLevel/SESSION_LOG.md)

**목표는 석촌호수 남측 100m × 100m에서 현실적인 풍경과 약간 단순화한 캐릭터가 어울리는지 확인하는 것이다.** 같은 위치에서 기존 V2 화면과 개선 화면을 바꿔 보면서 효과와 성능 비용을 함께 기록한다.

2026-12-30에 **G1 G07 색 관리**를 완료했다. **PBR + HDR 적용**을 누른 뒤 B 안에서 **기존 출력**과 **ACES**를 전환한다. 장면을 클릭하면 고정한 화면 위치의 sRGB 색을 확인할 수 있다. [노출 비교와 PNG 검증](currentDevLevel/G07.md)을 참고한다.

**PBR 적용 → 회색 구 · 유리 구**를 선택하고 **기존 조명 → HDR 추가 → HDR 균형**으로 바꾼다. 반구광을 줄인 효과와 유리 반사를 확인할 수 있다. [환경맵 출처와 측정](currentDevLevel/G06.md)을 참고한다.

**포장 근접**을 누르고 Lambert → Standard → PBR 적용 순서로 바꿔 본다. 화면 아래에서 색상·노멀·거칠기·틈새 음영·이방성 필터를 조절할 수 있다. B 벤치 재질에서 목재·철재 분리와 체크무늬를 선택하고, 확대 화면에서 경사 경계를 확인할 수 있다. 품질 설정 아래의 공유 자원에서 현재 재질·텍스처 수와 참조 수를 볼 수 있다. A는 G01 기준으로 유지하고 B에서는 렌더링 배율, 태양 그림자와 장식용 식생을 바꿀 수 있다. [V2의 다음 작업](../version2/currentDevLevel/STATUS.md)은 M4 D15 배포 리허설로 유지한다. 그래픽 실험은 V2 공개 조건과 별도로 집계하며 [서호 확장](../version2/currentDevLevel/D13.md)과도 분리한다. V3에는 G27에서 검증한 항목을 이관 후보로 제안한다.

## 실행하기

저장소 루트에서 Node.js 24와 npm으로 실행한다. 설치가 끝나면 [그래픽 파일럿](http://127.0.0.1:5180/)을 연다. V2 서버가 꺼져 있어도 동작한다.

~~~sh
cd graphics_pilot
npm ci
npm run dev
~~~

| 조작 | 동작 |
|---|---|
| 1 / 2 / 3 | 출발점, 호수 전망, 코스 끝의 시점과 시간 복원 |
| A / B | 카메라와 시간은 그대로 두고 원본과 비교 모드 전환 |
| 드래그 / 휠 / R | 시선 회전, 거리나 전망 화각 조절, 현 시점 초기화 |
| Low / Medium / High | B 품질 선택. 배율·그림자·식생을 개별 조절해도 B로 전환한다. |
| B 색 관리 | 기존 출력과 ACES를 전환한다. ACES에서는 노출 0.9·1.0·1.1·1.2를 선택할 수 있다. |
| PBR + HDR 적용 | B에 G05 보도블록과 G06 HDR 균형을 설정한다. 톤 매핑과 품질은 유지한다. |
| 정지 화면 클릭 | 같은 화면 위치의 sRGB 색상 코드를 읽는다. 색상 코드를 누르거나 동선을 재생하면 해제된다. |
| B 환경광 | 기존 조명, HDR 추가, HDR 균형을 선택한다. 강도·반구광·방향을 따로 바꿀 수 있다. |
| 회색 구 · 유리 구 | 출발점에서 반사와 그늘을 검사한다. 짙은 유리로 바꾸거나 드래그로 관찰한다. 동선 재생과 1·2·3은 검사 화면을 닫는다. |
| B 산책로 포장 | Lambert와 Standard는 기존 그림을 사용한다. PBR 적용은 2K 보도블록과 물성 맵을 함께 켠다. |
| 포장 근접 | 출발점 포장을 낮게 관찰한다. 동선 재생 중에는 진행 방향을 본다. 다시 누르거나 1·2·3으로 해제한다. 성능 측정은 항상 기본 카메라를 쓴다. |
| B 벤치 재질 | 기본, 목재·철재 분리, 체크무늬 중 하나를 고르면 B로 전환한다. |
| 벤치 확대 · 경사 확인 | 평지, 6% 경사 시작·끝에서 같은 벤치를 관찰한다. 드래그로 회전하고 휠로 확대한다. Esc로 닫는다. |
| 기준값 복원 | 시점과 재생 시간을 유지한 채 B 품질, 톤 매핑, 노출, 색상 선택, 환경광, 유리 농도, 벤치, 포장을 초기화하고 추가 맵을 반납한다. |
| 공유 자원 | 1 → 3 → 1에서 기본 재질 참조는 13 → 12 → 13, 분리·체크무늬는 19 → 18 → 19다. |
| P 또는 사진 저장 | 현재 버퍼 크기로 조작 패널이 빠진 PNG 다운로드 |
| 동선 재생 | 71.3m 구간을 30초 동안 재생한다. 도중에 중지하거나 다른 시점으로 이동할 수 있다. |
| 성능 측정 | 세 장면 확인, 세 번의 성능 측정과 다섯 번의 왕복 후 표와 JSON을 제공한다. 약 2분 동안 탭을 열어 둔다. |

설정은 이 탭에서만 유지하며 새로고침하면 초기화한다. [한 항목씩 바꿔 보기](currentDevLevel/G02.md)에서 실험 방법과 측정 조건을 확인한다.

### 저장된 결과 확인하기

[G06 비교 사진과 측정 절차](currentDevLevel/G06.md#measure)는 같은 PBR 포장 위에서 조명만 바꾼 세 시점과 구 사진을 제공한다.

[G04 측정표와 검산 절차](currentDevLevel/G04.md#measure)에서 재질별 비용, 품질 전환, 구역 5회 왕복과 로딩 시간을 확인한다. [G03 측정표](currentDevLevel/G03.md#metrics)와 비교할 수 있다. 새 사진과 성능 기록이 필요할 때만 아래 절차를 진행한다.

### 기록을 다시 만들기

1. 이 폴더에서 `npm test`와 `npm run build`로 확인한다. `npm run preview`는 [4180 정적 화면](http://127.0.0.1:4180/)을 제공한다.
2. 사진과 로딩 기록까지 남기려면 `npm run record`를 실행한다. 터미널에 출력된 4181 전용 주소를 새 브라우저 프로필에서 한 번 연다. 로컬 서버에만 쓰는 일회성 주소다. 최초 진입 후 자동 새로고침으로 재방문을 기록하고 전체 검사를 시작한다.
3. 결과 창이 나타나면 `measurements/` 아래에 생긴 실행 폴더를 확인한다. `node tools/verify.mjs measurements/실행폴더명`으로 G01의 PNG 쌍과 원시 수치를 검산한다. 터미널에서 Ctrl+C로 기록 서버를 종료한다. 다시 측정할 때는 새로 실행한다.
4. G02와 G03은 `npm run record -- --quality`로 실행한다. G03의 `node tools/verify-resources.mjs measurements/실행폴더명`은 G02 품질 검산도 포함한다. G02 당시의 기록만 확인하려면 `node tools/verify-quality.mjs measurements/실행폴더명`을 사용한다.
5. G04는 `npm run record -- --uv`로 실행한다. 확대 사진 3장과 `uv.json`이 추가되며, B는 Medium과 체크무늬를 적용한다. `node tools/verify-uv.mjs measurements/실행폴더명`으로 검산한다.
6. G05는 `npm run record -- --pbr`로 실행한다. [포장 11종과 기준 구도 비교](currentDevLevel/G05.md#measure)는 `pbr.json`에 기록한다. 동선은 Medium과 PBR로 측정하고 `node tools/verify-pbr.mjs measurements/실행폴더명`으로 검산한다.
7. G06은 `npm run record -- --hdr`로 실행한다. `hdr.json`과 환경광 비교 12장을 기록한다. 동선은 Medium, PBR, HDR 균형으로 측정한다. `node tools/verify-hdr.mjs measurements/실행폴더명`으로 검산한다.
8. G07은 `npm run record -- --color`로 실행한다. `color.json`과 4시점 × 5가지 출력의 PNG 20장을 추가한다. 동선에는 Medium, PBR, HDR 균형, ACES 1.0을 사용한다. `node tools/verify-color.mjs measurements/실행폴더명`으로 검산한다.
9. 일반 dev와 preview 화면은 파일을 자동으로 기록하지 않는다. G01은 고정 구도와 정해진 동선에 집중한다. 자유 보행, 대화·의뢰 진행, 저장은 본편에서 확인한다.

## 무엇이 달라져야 하는가

| 관찰 위치 | 현재 V2의 표현 | 파일럿에서 확인할 차이 |
|---|---|---|
| 다온 옆 출발점 | 단색 잔디와 다면체 잎, 단색 벤치 | 나뭇잎 사이로 빛이 들고 벤치 다리와 발이 땅에 닿아 보인다. 대화 중에도 얼굴과 글자가 잘 보인다. |
| 남측 산책로 | 캔버스에 그린 벽돌이 구간마다 반복된다 | 빛을 옆에서 비추면 줄눈이 드러나고 멀어져도 무늬가 깜빡이지 않는다. |
| 금색 전망 지점 | 단색 수면 위에 가느다란 도형이 움직인다 | 시선에 따라 하늘과 타워 반사가 달라진다. 잔물결이 반사를 흩뜨리고 사진에도 같은 장면이 담긴다. |
| 호수 건너 타워 | 창문 패턴과 밝은 세로 띠 | 하늘이 유리면에 비치고 꼭대기와 세로선은 역광에서도 구분된다. |

## 실험 구역과 설계

- [V2 격자](../version2/src/world/zones.ts)에서 X와 Z가 각각 −50m 이상 50m 미만인 네 칸 `2,8`, `3,8`, `2,9`, `3,9`를 우선 사용한다. 이 경계는 **상세 작업 범위**다. 호수와 원경, 타워는 프레임에 남겨 반사와 시야를 비교한다.
- [출발점](../version2/src/world/site.ts)에서 [남측 전망](../version2/src/game/lookout.ts)을 거쳐 [호숫길](../version2/src/game/course.ts) 끝까지 걷는다. 타워 입구처럼 구역 밖의 근접 표현은 별도 고정 카메라에서 표본만 확인한다.
- **A**는 V2 기준 장면, **B**는 변경 장면이다. 전환할 때 카메라, 위치, 시뮬레이션 시각과 난수 시드를 유지한다. 렌더링 배율을 실험할 때는 A와 B 각각의 실제 버퍼 크기를 기록하고, 재질만 비교할 때는 해상도를 맞춘다. 여러 효과가 누적되면 직전 채택본과 후보 효과 하나도 따로 비교한다.
- 파일럿 자체에서 빌드하고 실행하도록 한다. V2 폴더를 직접 import하지 않는다. 기준 커밋과 복제한 데이터의 출처를 남긴다. 저장은 기본적으로 메모리를 사용하고 복원 실험에서만 별도 저장 키를 쓴다.

## 현재 구현과 확장 계획

| 경로와 확장 후보 | 책임 | 처음 필요한 작업 |
|---|---|---|
| `src/graphics/renderer/` | 품질 옵션, 한 프레임 그리기, 후처리와 사진 출력 | G01~G02, G25 |
| `src/graphics/assets/` | 캔버스와 비동기 텍스처의 공유·반환 | G03 |
| `src/graphics/materials/` | 잔디·포장·유리 등 재질 정의 | G03~G05 |
| `src/graphics/lighting/` | 태양 방향, 환경맵, 그림자 | G06~G09 |
| `src/graphics/shaders/` | 물결, 지면 혼합, 나뭇잎 흔들림 | G12, G14, G20 |
| `public/textures/`, `public/environments/`, `public/models/` | 배포 가능한 재질·HDR·모델 | 자료 확보 시 |
| `tests/`, `currentDevLevel/` | 자동 검사, 비교 사진 경로, 수치와 판정 | G01부터 |

현재 진입점은 [main.ts](src/main.ts)다. [시점과 경로](src/experiment.ts), [장면 구성](src/stage.ts), [측정](src/measure.ts)을 분리했다. [품질 설정](src/graphics/renderer/quality.ts)과 [설정 패널](src/graphics/renderer/controls.ts)을 G02에 추가했다. G03의 [재질 라이브러리](src/graphics/materials/library.ts)와 [텍스처 관리](src/graphics/assets/textures.ts)는 구역 소품, 고정 지형과 타워에서 사용한다. 캐릭터 GLB는 [기존 로더](src/game/avatar.ts)가 관리한다.

## 기준 코드와 자료

- Seoul Sim V2 커밋 `551de52`의 지형·건물·나무, 카메라 충돌, 누리 모델과 모션, 안내원·전망 표시, 호숫길 데이터와 빌드 플러그인을 이 폴더에 복제했다. 캐릭터에 동작 초기화를 추가했고 안내원 이름은 대화 코드와 분리했다.
- 지도는 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)의 BBBike 서울 추출본을 가공한 자료다. [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)을 따른다. [원본](../version2/data/raw)과 [가공 도구](../version2/tools/world)는 출처 확인용이다. 실행용 [데이터](src/world/east)와 [누리 모델](public/models/nuri-motion.glb)은 독립적으로 포함한다.

## 학습 순서

[조명과 재질 기초](../learning/06_ENVIRONMENT.md) → [Blender에서 UV와 재질 다루기](../modeling/08_UV_AND_MATERIALS.md) → [GLB 내보내기](../modeling/10_GLB_AND_SEOUL_SIM.md) → [렌더링 병목 찾기](../learning/10_OPTIMIZATION.md). 첫 실험은 기존 포장면을 사용하므로 새 모델을 만들기 전에 시작할 수 있다.
