# Seoul Sim

[Blender 모델링 학습 현황과 로드맵](modeling/README.md)

서울 잠실을 배경으로 한 웹 3D 오픈월드 RPG 프로젝트다. [V1](version1/README.md)은 Windows Chrome 로컬 플레이 범위에서 24개 작업을 마쳤다. [D24 최종 검증](version1/currentDevLevel/phases/M3.md#d24)에서 C1~C6을 모두 통과했다.

## V2 · 석촌호수 산책 개발 버전

[개발 계획과 완료 기준](version2/currentDevLevel/ROADMAP.md) · [현재 상태](version2/currentDevLevel/STATUS.md) · [V2 실행 안내](version2/README.md) · [산책 시작](http://127.0.0.1:5175/#walk)

저장소 루트에서 `cd version2`로 이동해 처음 한 번 `npm ci`를 실행하고 `npm run dev`로 시작한다. V2는 전용 포트와 저장 키를 사용하며 V1 진행을 자동으로 불러오지 않는다.

## 그래픽 파일럿 · 석촌호수 남측 100m × 100m

[실험 목표와 구역](graphics_pilot/README.md) · [그래픽 파일럿 실행](http://127.0.0.1:5180/) · [G01 기준 사진과 성능](graphics_pilot/currentDevLevel/G01.md) · [G02 품질 설정](graphics_pilot/currentDevLevel/G02.md) · [G03 재질과 자원 관리](graphics_pilot/currentDevLevel/G03.md) · [G04 UV와 배치](graphics_pilot/currentDevLevel/G04.md) · [G05 포장 PBR](graphics_pilot/currentDevLevel/G05.md) · [G06 HDR 환경광](graphics_pilot/currentDevLevel/G06.md) · [G07 색 관리](graphics_pilot/currentDevLevel/G07.md) · [다음 G08](graphics_pilot/currentDevLevel/STATUS.md#g08) · [G0~G5 개발 계획](graphics_pilot/currentDevLevel/ROADMAP.md) · [재질과 조명 설정표](graphics_pilot/SETTINGS.md)

동호 남측의 같은 구도에서 기존 V2와 개선 화면을 비교한다. 포장과 조명부터 수면 반사, 벚나무, 타워 유리까지 실험하고 성능과 사진을 근거로 V3에 가져갈 항목을 고른다. G02에서 B의 렌더링 배율, 태양 그림자와 장식용 식생을 조정하는 기능을 추가했다. G03부터 공유 자원 패널에서 구역 이동에 따른 재질과 텍스처의 참조 수를 확인할 수 있다. G04에서는 벤치 목재와 철재의 체크무늬, 평지와 6% 경사면의 이음새를 확대해 볼 수 있다. G05의 **포장 근접**에서 기존 포장과 2K 보도블록을 비교하고 노멀, 거칠기, 틈새 음영을 조절할 수 있다. G06의 **회색 구 · 유리 구**로 그늘과 반사 방향을 비교한다. G07에서는 같은 장면에서 기존 출력과 ACES 노출을 비교하고 클릭한 위치의 색을 읽는다. 저장소 루트에서 `cd graphics_pilot` 후 처음 한 번 `npm ci`를 실행하고 `npm run dev`로 시작한다. V2 배포 준비와 별도로 진행한다.

## V1 · 석촌호수 산책

[바로 걷기](http://127.0.0.1:5174/#walk) · [구역 지도](http://127.0.0.1:5174/#map) · [현재 상태](version1/currentDevLevel/STATUS.md) · [V2 이관표](version1/currentDevLevel/ROADMAP.md#v2로-넘긴-것) · [첫 단계 학습 노트](version1/currentDevLevel/phases/M0.md)

저장소 루트에서 아래 명령을 실행한다.

~~~sh
cd version1
npm ci
npm run dev
~~~

WASD로 걷고 Shift를 누르면 달린다. R을 누르면 계속 달린다. Space로 점프하고 드래그로 시선을 돌린다. M은 지도, N은 [소리](version1/currentDevLevel/phases/M0.md#d10) 끄기와 켜기, Esc는 일시정지와 음량 조절이다. 보행 범위는 [동호 한 바퀴와 롯데월드타워 앞](version1/currentDevLevel/phases/M1.md#d14) 550m × 500m다. 위치와 시선은 V1 전용 브라우저 저장소에 남는다. 지도에서 [71.3m 호숫길 안내](version1/currentDevLevel/phases/M0.md#d03)를 켜거나 [6% 모의 경사](version1/currentDevLevel/phases/M0.md#d02)로 전환할 수 있다. 평지의 [금색 전망 지점](version1/currentDevLevel/phases/M0.md#d04)에서 타워를 바라보고 E나 화면 버튼을 누르면 전망을 감상할 수 있다. 감상 중 P로 촬영하고 L로 [산책 앨범](version1/currentDevLevel/phases/M0.md#d08)을 열면 최근 사진 한 장을 볼 수 있다. 출발점 왼쪽에서 E를 눌러 [수달 안내원 다온](version1/currentDevLevel/phases/M0.md#d07)과 대화하고 [찍은 사진을 보여 주거나](version1/currentDevLevel/phases/M0.md#d09) Q로 일지를 연다. [첫 선택 의뢰 ‘호수 너머의 탑’](version1/currentDevLevel/phases/M0.md#d05)을 수락하면 전망 감상과 호숫길 도착에 도전할 수 있다. 타워 앞 안내원 마루의 의뢰와 동호 한 바퀴 의뢰까지 [모두 세 개](version1/currentDevLevel/phases/M2.md#d22)다. 같은 브라우저와 주소로 접속하면 [의뢰 진행과 완료 도장](version1/currentDevLevel/phases/M0.md#d06)을 복원한다. 실측 지면은 후속 범위다.

## V0 · 파일럿 실행

[V0](version0_pilot/README.md)는 정규 작업 20개를 완료했다. 3.85km 정사각형 잠실 지도와 300m 가상 도시의 사진 의뢰를 각각 열 수 있다. [이관 결정](version0_pilot/TRANSFER.md)과 [누적 기록](version0_pilot/currentDevLevel/PROGRESS.md)을 보존한다.

저장소 루트에서 Node.js 24와 npm을 사용한다. 새로 받은 작업 사본에서는 의존성을 먼저 설치한다.

```sh
cd version0_pilot
npm ci
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
```

터미널을 열어 두고 WebGL 2를 지원하는 브라우저에서 [자유 플레이](http://127.0.0.1:4173/#play)를 연다. [잠실 지도](http://127.0.0.1:4173/#00-map)는 석촌역에서 잠실대교 북단까지 3.85km × 3.85km를 관찰하는 화면이다.

### V0 잠실 거리 걷기

[잠실 보행 화면](http://127.0.0.1:4173/#jamsil-walk)에서 석촌호수 남측, 석촌역, 롯데월드타워 앞, 잠실역, 잠실대교 양 끝 중 하나를 선택한다. WASD로 걷고 Shift를 누른 채 이동하면 달린다. 드래그로 시선을 돌리고 휠로 거리를 조절한다. 직접 이동할 때 걷기는 1.6m/s, 달리기는 4m/s다. 두 화면 모두 **항상 달리기**를 켤 수 있다.

OSM 기반 평면 지도에 건물·물가 충돌과 잠실대교 경사로를 추가했다. 교량과 높이는 모형을 기준으로 근사했다. [구현 원리와 범위](version0_pilot/MAP.md)

### V0 자유 플레이에서 한 장의 엽서 받기

1. 광장에서 안내원 하늘을 바라보고 E를 눌러 의뢰를 수락한다.
2. **수변 길로 가기**를 선택하거나 WASD로 호숫가까지 이동한다.
3. C로 촬영 모드를 열고 타워 상단과 수면이 모두 보일 때 Space를 누른다.
4. **타워 길로 돌아오기**를 선택한다. 광장에 도착한 뒤 안내원에게 **사진 보고**를 하면 엽서 1장과 경험치 100을 받는다. 갈 때와 올 때 다른 길을 이용하면 **두 길 왕복**이 표시된다.

[사진 의뢰 실험](http://127.0.0.1:4173/#07-npc)에서는 **호수 전망점**과 **광장으로** 버튼으로 이동을 생략할 수 있다. 실험과 자유 플레이의 진행 기록은 각각 별도 데이터베이스에 저장된다.

안전 위치, 사진, 의뢰 진행과 보상은 브라우저의 IndexedDB에 저장된다. 같은 프로필과 주소로 접속해야 복원된다. 저장 실패 안내가 뜨면 같은 탭에서 계속 플레이할 수 있지만 새로고침하면 최근 변경이 사라질 수 있다. **자유 플레이 새로 시작**이 대기 중이면 다른 탭의 자유 플레이를 닫는다. 삭제가 실패하면 탭에 남은 진행을 유지하고 안내를 표시한다.

### V0 개발과 검증

[파일럿 실행 안내](version0_pilot/README.md) · [누적 구현 현황](version0_pilot/currentDevLevel/PROGRESS.md) · [파일럿 종료 기록](version0_pilot/currentDevLevel/STATUS.md) · [학습 자료](learning/README.md)

L20에서 저장소를 새로 복제해 `npm ci`, 타입 검사, Vite 빌드, Vitest 174건을 통과했다. 그 정적 빌드에서 Windows Chrome Playwright 28건도 모두 통과했다. [세션별 검증 기록](version0_pilot/currentDevLevel/SESSION_LOG.md#s024)에서 실행 환경과 한계를 확인할 수 있다. [12월 21일 수정 기록](version0_pilot/currentDevLevel/SESSION_LOG.md#s026)에 저장·이동 수정, 잠실 보행 실험과 검증 범위를 남겼다.
