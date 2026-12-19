# Seoul Sim

서울 잠실을 배경으로 한 3D 오픈월드 RPG의 웹 파일럿이다. 실제 잠실 지도는 위에서 관찰할 수 있다. 보행과 사진 의뢰는 별도의 300m 가상 도시에서 플레이한다.

**V0 파일럿의 정규 작업 20개를 모두 마쳤다(100%).** [L20 재현과 이관 결정](version0_pilot/currentDevLevel/phases/L20.md)에서 V1으로 가져갈 대상을 [이관표](version0_pilot/TRANSFER.md)에 정했다. 다음은 V1 첫 작업이다.

## 실행

저장소 루트에서 Node.js 24와 npm을 사용한다. 새로 받은 작업 사본에서는 의존성을 먼저 설치한다.

```sh
cd version0_pilot
npm ci
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
```

터미널을 열어 둔 상태에서 [잠실 지도](http://127.0.0.1:4173/#00-map) 또는 [한 장의 엽서](http://127.0.0.1:4173/#07-npc)를 연다. WebGL 2를 지원하는 브라우저가 필요하다.

## 한 장의 엽서

1. 광장에서 안내원 하늘을 바라보고 E를 눌러 의뢰를 수락한다.
2. WASD로 남쪽 수변까지 걷거나 **호수 전망점**을 선택한다.
3. C로 촬영 모드를 열고 타워 상단과 수면이 모두 보일 때 Space를 누른다.
4. **광장으로** 돌아가 안내원에게 사진을 보고하면 촬영한 사진으로 만든 엽서 1장과 경험치 100을 받는다. 수락 전에 찍은 사진도 인정된다.

안전 위치, 사진, 의뢰 진행과 보상은 브라우저의 IndexedDB에 저장된다. 같은 프로필과 주소로 접속해야 복원된다. 저장 실패 안내가 뜨면 같은 탭에서 계속 플레이할 수 있지만 새로고침하면 최근 변경이 사라질 수 있다.

## 개발과 검증

[파일럿 실행 안내](version0_pilot/README.md) · [누적 구현 현황](version0_pilot/currentDevLevel/PROGRESS.md) · [다음 세션](version0_pilot/currentDevLevel/STATUS.md) · [학습 자료](learning/README.md)

L20에서 저장소를 새로 복제해 `npm ci`, 타입 검사, Vite 빌드, Vitest 174건을 통과했다. 그 정적 빌드에서 Windows Chrome Playwright 28건도 모두 통과했다. [세션별 검증 기록](version0_pilot/currentDevLevel/SESSION_LOG.md#s024)에서 실행 환경과 한계를 확인할 수 있다.
