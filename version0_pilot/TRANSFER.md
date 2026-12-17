# 파일럿 → Version 1 이관표

P6 L13까지의 실험 근거는 아래와 같다. V1 이관 여부는 아직 결정하지 않았다. P9에서 통합 결과까지 검토하고 직접 이관·수정 후 이관·새로 구현·제외를 결정한다. 가져갈 모듈은 해당 테스트와 의존성을 함께 확인한다.

| 대상 | 현재 근거와 남은 검증 | V1에서 재확인할 차이 | 판정 |
|---|---|---|---|
| 루프와 장면 정리 | [S003](currentDevLevel/SESSION_LOG.md#s003) 장면 전환과 [S013](currentDevLevel/SESSION_LOG.md#s013) 음원 정리. K1 전체 왕복은 남음 | 실제 지도 비동기 로딩 | 미정 |
| 캐릭터·카메라 | [S005](currentDevLevel/SESSION_LOG.md#s005) K2 모의 거리, [S010](currentDevLevel/SESSION_LOG.md#s010) K3 가상 도시 충돌. [S015](currentDevLevel/SESSION_LOG.md#s015) 모델 표시·숨김 경로 일치 | 캐노피, 계단, 555m 조망 | 미정 |
| 도시 생성 | [S009](currentDevLevel/SESSION_LOG.md#s009) JSON 재생성, [S011](currentDevLevel/SESSION_LOG.md#s011) 시점 복원 | 실측 투영좌표와 수동 수정 레이어 | 미정 |
| 조명·수면·음향 | [S012](currentDevLevel/SESSION_LOG.md#s012) 동일 구도 비교, [S013](currentDevLevel/SESSION_LOG.md#s013) 수면 비용과 음원 수명 | 실제 장소의 시야·반사 해상도와 음원 사용 범위 | 미정 |
| 캐릭터 모션 | [누리](../learning/08_ANIMATION.md#l12) 캡슐 정렬과 [모델 교체·동작 미리보기](currentDevLevel/SESSION_LOG.md#s016) 확인. [S017](currentDevLevel/SESSION_LOG.md#s017) 이동량·접지와 다섯 클립 연결, 10m·착지 비교 | 배포 가능한 모델과 모션, 경사면과 보폭 보정 | 미정 |
| 저장·의뢰 | K4 · 지급 중복 방지 | 실제 장소 ID, 의뢰 3개, 저장소 분리 | 미정 |
| 지역 로딩 | K5 · 부하 및 경계 반복 | 실제 데이터 전송량과 에셋 해제 | 미정 |
| 학습 패널 | K6 · 재현 순서 | 개발용 기능의 공개 빌드 제외 | 미정 |

V1에서 각 항목을 검증한 뒤 V1 세션 번호를 이어 적는다. 파일럿 소스에 대한 상대 import가 남아 있지 않은지 확인한다.
