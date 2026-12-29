# Seoul Sim 개발 기록 안내

[V0 파일럿](../version0_pilot/README.md)은 P9 L20까지 완료했다. [12월 21일 보완](../version0_pilot/currentDevLevel/SESSION_LOG.md#s026) 결과를 포함해 [이관표](../version0_pilot/TRANSFER.md)에 V1으로 가져갈 기능과 수정 사항을 정리했다. [V1 M0](../version1/currentDevLevel/phases/M0.md)에서 석촌호수 산책 구역, 모의 경사, 호숫길 코스 안내, 전망 감상, 첫 선택 의뢰, 진행·도장 저장, 안내원 다온의 대화, 전망 사진 앨범과 호숫가 소리를 구현했다. [D24 최종 검증](../version1/currentDevLevel/phases/M3.md#d24)에서 V1 완료 기준 여섯 가지를 모두 통과했다.

| 찾는 내용 | 먼저 읽을 문서 |
|---|---|
| V2 개발 버전 | [실행 안내](../version2/README.md) · [현재 상태](../version2/currentDevLevel/STATUS.md) · [개발 계획](../version2/currentDevLevel/ROADMAP.md) |
| 그래픽 파일럿 | [시작 위치](../graphics_pilot/currentDevLevel/STATUS.md) · [27개 실험](../graphics_pilot/currentDevLevel/ROADMAP.md) · [설정표](../graphics_pilot/SETTINGS.md) |
| V1 독립 실행 및 실험 | [실행 안내](../version1/README.md) · [V1 누적 기록](../version1/currentDevLevel/README.md) |
| 파일럿에서 만든 기능과 실험 결과 | [파일럿 누적 현황](../version0_pilot/currentDevLevel/PROGRESS.md) |
| 다음 작업을 바로 시작할 때 | [활성 버전](STATUS.md) → [V2 다음 작업](../version2/currentDevLevel/STATUS.md) |
| 단계별 목표와 예상 기간 | [P0~P9 일정](../version0_pilot/currentDevLevel/README.md) |
| 실제 변경 이력과 검증 | [V2](../version2/currentDevLevel/SESSION_LOG.md) · [그래픽 파일럿](../graphics_pilot/currentDevLevel/SESSION_LOG.md) · [V1](../version1/currentDevLevel/SESSION_LOG.md) · [V0](../version0_pilot/currentDevLevel/SESSION_LOG.md) |
| 구현 원리와 직접 해 볼 실험 | [학습 노트](../learning/README.md) |
| 버전 전환과 기록 방법 | [전환 이력](SESSION_LOG.md) · [세션 양식](TEMPLATE.md) |

V0는 단계 P와 작업 L, V1·V2는 단계 M과 작업 D를 쓴다. 그래픽 파일럿은 단계 G0~G5와 작업 G01~G27을 본편에서 분리해 집계한다. S는 각 파일에서 별도로 매기는 세션 번호다. 문서 정리만으로도 세션 번호가 늘 수 있다. 진행 상태는 각 프로젝트의 `currentDevLevel/`에 기록하고 활성 버전이 바뀔 때 최상위 상태와 전환 이력을 갱신한다.
