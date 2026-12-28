# Seoul Sim V2 · 석촌호수 산책

[산책 시작](http://127.0.0.1:5175/#walk) · [구역 지도](http://127.0.0.1:5175/#map) · [진행 상황](currentDevLevel/STATUS.md) · [개발 계획](currentDevLevel/ROADMAP.md)

동호 한 바퀴와 롯데월드타워 앞, 안내원 다온과 마루, 의뢰 3개를 포함한 독립 Vite 프로젝트다. D01은 기존 플레이를 유지하고 실행 환경과 저장 공간을 분리하는 단계다. 공개 배포는 아직 진행하지 않았다.

## 개발 서버

저장소 루트에서 실행한다. version2 폴더만 받은 경우 첫 줄을 생략한다. Windows에서 Node.js 26.15.1, npm 11.21.3과 WebGL 2를 지원하는 Chrome으로 검증한다.

~~~sh
cd version2
npm ci
npm run dev
~~~

새로 설치할 때만 npm ci가 필요하다. V2 개발 서버는 127.0.0.1:5175, 빌드 미리보기는 4175, Playwright는 4178을 쓴다. 포트를 이미 사용 중이면 자동으로 다른 주소로 넘어가지 않는다.

| 조작 | 동작 |
|---|---|
| WASD, Shift, R, Space | 이동, 달리기, 계속 달리기, 점프 |
| 드래그, 휠 | 시선과 카메라 거리 조절 |
| E, Q, M | 대화·감상, 의뢰 일지, 지도 |
| P, L | 감상 중 사진 촬영, 앨범 |
| N, H, Esc | 음소거, 조작법, 일시정지 또는 닫기 |

## 저장과 호환성

- V2는 IndexedDB `seoul-sim.v2.lake`에 위치, 의뢰, 도장, 사진을 저장한다. 소리 설정은 localStorage `seoul-sim.v2.sound`에 둔다.
- 개발 서버와 미리보기는 포트가 달라 서로 기록을 공유하지 않는다. V1 기록은 자동으로 가져오지 않는다. 신규 저장소에서도 레코드 형식은 1을 유지한다.
- [구형 저장 예시](tests/old-saves.json)는 호환성 검사에 쓴다. [D04 저장 계약](currentDevLevel/D04.md)에 따라 [D05 파일 이전](currentDevLevel/D05.md)을 구현했다. [V1 내보내기](http://127.0.0.1:5174/export.html)와 [V2 가져오기](http://127.0.0.1:5175/?import)는 각 개발 서버에서 연다. [D06 저장 실패 복구](currentDevLevel/D06.md)부터 V2 DB 버전은 2다. 저장 실패 시 탭을 닫기 전에 Esc에서 진행 기록을 다시 저장한다.

## 검증

| 명령 | 내용 |
|---|---|
| `npm test` | Vitest 단위·통합 검사, 이전 프로젝트 경로 import 검사 |
| `npm run build` | 타입 검사와 프로덕션 빌드 |
| `npm run preview` | [정적 산책 화면](http://127.0.0.1:4175/#walk) |
| `npm run test:e2e` | 빌드 후 설치된 Chrome으로 실제 화면과 저장 분리 확인. 4178 포트 필요 |
| `npm run test:browsers` | 같은 검사를 Chrome, Firefox, WebKit에서 실행. [시험용 브라우저 준비](currentDevLevel/D09.md#재현) 필요 |

## 지도와 에셋

지도는 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)의 BBBike 서울 추출본을 가공했다. [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)을 따른다. [원본 데이터](data/raw)와 [가공 도구](tools/world), 구역 파일과 [누리 모델](public/models/nuri-motion.glb)을 포함한다. 실행할 때 외부 버전의 파일은 필요하지 않다.

V1과 같은 550m × 500m 평지 모형이다. 도로 폭, 다리와 타워 외곽은 추정값이며 실제 길찾기용이 아니다.

## 배포 파일

빌드는 Rapier의 WASM을 별도 파일로 떼고 `public/models`의 GLB를 `.glb.gz`로 압축한다. 모델을 바꿀 때는 원본 GLB만 교체한다. WASM은 서버에서 압축해 보내야 한다. [적용 방식](currentDevLevel/D08.md)

## 초기 로딩 측정

4175 포트를 비우고 `npm run measure:load`를 실행한다. 설치된 Chrome에서 새 컨텍스트 5개로 빈 캐시와 재방문을 각각 측정하고 실행 폴더에 JSON을 남긴다. [D02 기준선과 재현 방법](currentDevLevel/D02.md) · [D07 후보 비교](currentDevLevel/D07.md) · [D08 적용 결과](currentDevLevel/D08.md)

## 로컬 비공개 배포 시험

`npm run test:private`는 임시 HTTPS 서버에서 인증 차단, 루트와 하위 경로, 산책·지도 새로고침, GLB 누락과 복귀를 검사하고 종료한다. Chrome과 OpenSSL이 필요하다. [D03 실행 조건과 결과](currentDevLevel/D03.md)
