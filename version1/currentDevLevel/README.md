# V1 누적 개발 기록

[재개 위치](STATUS.md) · [완료 기준과 V2 이관](ROADMAP.md) · [세션 기록](SESSION_LOG.md) · [실행과 조작](../README.md)

M은 단계, D는 작업 순서, S는 이 버전에서 누적하는 세션 번호다. 실제 작업 날짜는 세션 이력에 따로 기록한다. D01부터 이 폴더를 기준으로 작업한다.

| 단계 | 작업 | 상태 | 확인 근거 |
|---|---|---|---|
| M0 | D01 독립 앱, 동호 남측 네 칸, 이동·충돌과 저장 | 구현 완료 | [실험](phases/M0.md) · [S001](SESSION_LOG.md#s001) |
| M0 | D02 지형 고도 자료와 보행로 연결 검증 | 검증 완료 · 실측 지면 보류 | [실험](phases/M0.md#d02) · [S002](SESSION_LOG.md#s002) |
| M0 | D03 호숫길 코스 안내와 완주 | 구현 완료 | [실험](phases/M0.md#d03) · [S003](SESSION_LOG.md#s003) |
| M0 | D04 전망 지점 상호작용 | 구현 완료 | [실험](phases/M0.md#d04) · [S004](SESSION_LOG.md#s004) |
| M0 | D05 첫 선택 의뢰 · 호수 너머의 탑 | 구현 완료 | [실험](phases/M0.md#d05) · [S005](SESSION_LOG.md#s005) |
| M0 | D06 의뢰 진행과 완료 도장 저장·복원 | 구현 완료 | [실험](phases/M0.md#d06) · [S006](SESSION_LOG.md#s006) |
| M0 | D07 산책 안내원 NPC와 대화 | 구현 완료 | [실험](phases/M0.md#d07) · [S007](SESSION_LOG.md#s007) |
| M0 | D08 전망 사진 촬영과 산책 앨범 | 구현 완료 | [실험](phases/M0.md#d08) · [S008](SESSION_LOG.md#s008) |
| M0 | D09 다온에게 전망 사진 보여주기 | 구현 완료 | [실험](phases/M0.md#d09) · [S010](SESSION_LOG.md#s010) |
| M0 | D10 호숫가 소리와 음량 설정 | 구현 완료 | [실험](phases/M0.md#d10) · [S011](SESSION_LOG.md#s011) |
| M0 | D11 V1 완료 기준과 남은 작업표 | 완료 | [작업표](ROADMAP.md) · [S012](SESSION_LOG.md#s012) |
| M1 | D12 동호와 타워 앞 지도 데이터 | 완료 | [실험](phases/M1.md#d12) · [S013](SESSION_LOG.md#s013) |
| M1 | D13 닫힌 호수의 물가 판정 | 완료 | [실험](phases/M1.md#d13) · [S014](SESSION_LOG.md#s014) |
| M1 | D14 걸을 때 구역 불러오기와 반환 | 완료 | [실험](phases/M1.md#d14) · [S015](SESSION_LOG.md#s015) |
| M1 | D15 넓어진 지도와 미니맵 | 완료 | [실험](phases/M1.md#d15) · [S016](SESSION_LOG.md#s016) |
| M1 | D16 호숫가 풍경 채우기 | 완료 | [실험](phases/M1.md#d16) · [S017](SESSION_LOG.md#s017) |
| M1 | D17 동호 한 바퀴 코스 | 완료 | [실험](phases/M1.md#d17) · [S018](SESSION_LOG.md#s018) |
| M1 | D18 롯데월드타워 앞 | 완료 | [실험](phases/M1.md#d18) · [S019](SESSION_LOG.md#s019) |
| M2 | D19 여러 의뢰를 다루는 구조 | 완료 | [실험](phases/M2.md#d19) · [S020](SESSION_LOG.md#s020) |
| M2 | D20 두 번째 안내원 | 완료 | [실험](phases/M2.md#d20) · [S021](SESSION_LOG.md#s021) |
| M2 | D21 두 번째 의뢰 | 완료 | [실험](phases/M2.md#d21) · [S022](SESSION_LOG.md#s022) |
| M2 | D22 세 번째 의뢰 | 완료 | [실험](phases/M2.md#d22) · [S023](SESSION_LOG.md#s023) |
| M3 | D23 처음부터 끝까지 플레이 점검 | 직접 확인 완료 | [실험](phases/M3.md#d23) · [S024](SESSION_LOG.md#s024) |
| M3 | D24 깨끗한 설치와 V1 완료 판정 | 완료 | [C1~C6](phases/M3.md#d24) · [S025](SESSION_LOG.md#s025) |

V1은 24개 작업을 완료했다. [V2 이관표](ROADMAP.md#v2로-넘긴-것)를 참고한다.

새 세션은 STATUS와 직전 S 기록을 읽고 시작한다. 종료할 때 검증한 환경, 명령, 결과와 미실행 항목을 SESSION_LOG에 추가하고 이 표와 STATUS를 갱신한다. V0 정규 작업 20개는 V1 진척률에 더하지 않는다.
