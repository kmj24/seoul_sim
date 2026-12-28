# L10 · GLB 변환 및 Seoul Sim 적용

[학습 로드맵](README.md) · [이전 실습 · L09 리깅과 애니메이션](09_RIG_AND_MOTION.md) · [V2 실행 안내](../version2/README.md)

**예상 시간 60~90분** · **결과물** `modeling/exports/seoul-walker.glb`

L09 캐릭터를 하나의 GLB로 내보내고 석촌호수 산책 화면에서 걷고 달려 본다. Blender에서 편집할 원본, 내보낸 파일, 게임이 읽는 복사본을 분리한다. 기존 `nuri-motion.glb`는 그대로 보관한다.

## 1. 내보내기 전 장면 정리

1. `modeling/practice/L09_Rig_and_Motion.blend`를 열어 **Ctrl + Shift + S**로 `modeling/practice/L10_Export.blend`에 저장한다.
2. Rig를 선택하고 Action Editor에서 `idle`, `walk`, `run`을 하나씩 재생한다. 세 동작 모두 방패 아이콘이 켜져 있는지 확인한다. 같은 이름 뒤에 `.001`이 붙었다면 사용할 동작의 이름을 정리한다.
3. L09의 재생 범위는 반복 미리보기용이었다. 내보낼 때는 **종료 키까지** 포함한다. 24fps에서 idle은 1~49, walk는 1~25, run은 1~17이다. 마지막으로 idle의 1프레임을 표시한다.
4. Object Mode에서 `Body_Guide`와 연습용 물체를 숨긴다. **Rig, 캐릭터 몸체와 옷, 손과 신발, 머리와 모든 얼굴·헤어 부품**을 선택한다. 부모만 선택하면 자식 메시가 빠질 수 있다. 얼굴 Mirror의 기준인 Head는 포함한다. 카메라와 조명은 제외한다.
5. 소매와 다리의 Armature 모디파이어가 Rig를 가리키는지 확인한다. **Armature를 직접 Apply하지 않는다.** 뼈대나 원점을 옮기지 말고 저장한다.

## 2. Blender에서 GLB 내보내기

**File → Export → glTF 2.0**을 열고 파일명을 `seoul-walker.glb`로 지정한다. 아래 항목은 Blender 버전에 따라 위치나 이름이 조금 다를 수 있다.

| 항목 | 설정 | 확인할 이유 |
| --- | --- | --- |
| Format | glTF Binary (.glb) | 메시, 뼈대, 동작과 이미지를 한 파일에 담는다. |
| Include | Selected Objects 켜기 | 숨긴 마네킹과 테스트용 물체를 제외한다. |
| Transform | +Y Up 켜기 | Blender의 Z축 높이를 게임의 Y축 높이로 변환한다. 별도로 90° 돌리지 않는다. |
| Mesh | UVs, Normals 켜기 | 옷의 UV와 표면의 빛 반사를 유지한다. |
| Apply Modifiers | L09 구성에서 켜기 | Mirror와 Bevel 결과를 반영한다. 별도 표정용 Shape Keys를 추가했다면 적용 전에 복사본에서 보존 여부를 확인한다. |
| Materials | Export, 이미지 PNG 또는 JPEG | 외부 이미지 경로와 KTX2를 피한다. |
| Skinning | 켜기 | 뼈와 메시의 연결을 보존한다. |
| Animation | 켜기, Animation Mode는 Actions | 세 Action을 각각 클립으로 내보낸다. |
| Limit to Playback Range | 끄기 | 마지막에 봤던 run 범위로 긴 동작이 잘리는 것을 막는다. |
| Sampling | 가능한 경우 매 프레임 샘플링, 간격 1 | 관절이 중간 프레임에서 어떻게 움직이는지 비교하기 쉽다. |
| Compression | Draco, Meshopt 모두 끄기 | V2의 기본 캐릭터 로더가 지원하지 않는다. |

저장 위치를 `modeling/exports/`로 정하고 **Export glTF 2.0**을 누른다. [V2 파일 검사 코드](../version2/src/systems/animation/character.ts)는 크기 64 MiB 이하의 GLB 2.0을 받으며 외부 참조와 지원하지 않는 압축 형식을 거부한다.

## 3. 게임에 넣기 전에 검사하기

PowerShell에서 프로젝트 루트로 이동한다. 첫 명령은 기존 누리로 도구를 시험하고 두 번째는 직접 만든 캐릭터를 검사한다.

> 이 PC에서 `No active Node.js version`이 나오면 아래 줄을 먼저 실행한다. 현재 PowerShell 창에서만 설치된 Node.js 26.15.1을 우선 사용한다.
>
> ~~~powershell
> $env:Path = "$HOME\AppData\Local\Author Software\nvm\installs\v26.15.1;$env:Path"
> ~~~

~~~powershell
Set-Location C:\develop\seoul_sim
node modeling/check-glb.mjs version2/public/models/nuri-motion.glb
node modeling/check-glb.mjs modeling/exports/seoul-walker.glb
~~~

[검사 도구](check-glb.mjs)는 헤더, 용량, 메시와 스킨 유무, 세 기본 클립의 이름과 중복, 외부 참조 및 일부 압축 형식을 확인한다. 스킨과 기본 클립 세 개는 이번 실습의 기준이다. 구조 검사만으로 실제 변형이나 렌더링 품질까지 판정할 수는 없다.

- **클립이 하나만 보이면** Action Editor의 세 동작이 저장됐는지 확인하고 내보내기 모드를 Actions로 바꾼다. 실제 출력 이름이 `Rig|walk`라면 V2의 `walk`와 일치하지 않는다.
- **스킨이 0이면** 내보낼 때 Rig와 소매·바지를 함께 선택했는지, Armature 모디파이어가 남아 있는지 확인한다.
- **용량이 크면** 불필요한 마네킹과 중복 메시부터 제외한다. 다음으로 이미지 해상도와 Bevel의 Segments를 줄여 비교한다.

저장한 뒤 새 Blender 장면에서 **File → Import → glTF 2.0**으로 결과물을 다시 열어 본다. 얼굴, 머리카락, 양쪽 신발과 재질을 확인한다. 다시 가져온 장면으로 L09 원본을 덮어쓰지 않는다.

## 4. V2에 테스트용 모델 연결하기

먼저 [아바타 로더](../version2/src/game/avatar.ts)의 기존 상태를 확인한다. 파일을 복사할 때 대상이 이미 있다면 같은 실습의 이전 버전인지 확인하고 교체한다.

~~~powershell
Copy-Item -LiteralPath .\modeling\exports\seoul-walker.glb -Destination .\version2\public\models\seoul-walker.glb -Confirm
~~~

`version2/src/game/avatar.ts`의 `loadAvatar` 안에서 **두 곳만** 바꾼다. 첫 번째는 실제 요청 경로, 두 번째는 로더에 전달할 파일명이다. 요청 경로 끝의 `.gz`는 그대로 둔다. 개발 서버와 빌드가 원본 GLB를 압축해 보낸다. 중간의 오류 처리와 나머지 함수는 유지한다.

~~~ts
const response = await fetch(import.meta.env.BASE_URL + 'models/seoul-walker.glb.gz', { signal })
if (!response.ok) throw Error('캐릭터 모델을 읽을 수 없습니다.')
const character = await decodeCharacter(await unpack(await response.arrayBuffer()), 'seoul-walker.glb')
~~~

다음 명령으로 V2를 실행한다. 이미 같은 서버가 실행 중이면 새로 시작할 필요 없이 페이지를 새로 고친다.

~~~powershell
Set-Location C:\develop\seoul_sim\version2
if (-not (Test-Path .\node_modules)) { npm ci }
npm run dev
~~~

[석촌호수 산책 열기](http://127.0.0.1:5175/#walk) · [게임에서 읽는 GLB 경로](http://127.0.0.1:5175/models/seoul-walker.glb.gz)

## 5. 산책 화면에서 동작 검증하기

| 조작 | 확인할 내용 |
| --- | --- |
| 입력 없이 대기 | idle이 이어지고 발이 지면 위에서 들썩이지 않는다. |
| W로 직진 후 정지 | walk가 시작되고 정지하면 idle로 돌아온다. |
| Shift + W | run으로 전환되고 보폭이 이동 속도와 어울린다. |
| A, D로 방향 전환 | 캐릭터가 이동 방향을 향하고 몸이 옆으로 미끄러지지 않는다. |
| 드래그와 휠 | 앞뒤에서 얼굴, 소매, 신발을 확인한다. 가까이서 사라지면 먼저 카메라를 뒤로 뺀다. |
| Space | 점프와 착지 중 자세를 확인한다. L09에는 jump와 land가 없어 기준 자세가 섞일 수 있다. |

### 증상별로 한 번에 한 값만 바꾸기

- **모델이 안 보인다** — 브라우저 개발자 도구의 Network에서 `seoul-walker.glb.gz` 요청을 확인한다. 404 또는 HTML 응답이라면 복사 경로와 이름부터 고친다.
- **뒤로 걷는다** — [정렬 코드](../version2/src/systems/animation/pivot.ts)의 기본 회전은 180°다. 아바타 로더의 기존 호출을 `actor.apply({ ...defaults, model: true, turn: 0 })`으로 바꿔 비교한다.
- **발이 계속 뜨거나 파묻힌다** — 기본 설정은 모델 전체 높이를 보행 캡슐에 맞추고 가장 낮은 지점을 발바닥으로 본다. 불필요한 메시가 없다면 위 호출에 `lift: 1`로 1cm 올리거나 `lift: -1`로 1cm 내린다. 크기는 `size: 100`이 기본이며 `size: 95`는 기본의 95%다.
- **특정 프레임에서만 발이 뜬다** — 전체 높이를 바꾸기 전에 L09의 hips와 foot 키를 수정한다. [동작 코드](../version2/src/systems/animation/motion.ts)의 보폭과 발 접촉 시점은 누리 기준이므로 새 모델에서 보이는 차이를 기록한다.
- **전환할 때 자세가 굳는다** — 출력 클립 이름부터 다시 확인한다. V2는 이름을 소문자로 바꾼 뒤 [동작 슬롯](../version2/src/systems/animation/profile.ts)과 일치하는 클립을 찾는다.

## 6. 결과 기록과 원복

| 기록 항목 | 실습 결과 |
| --- | --- |
| GLB 파일명과 용량 | |
| 감지된 클립 이름 | |
| 최종 size / turn / lift | |
| 발 접촉과 동작 전환 | |
| 다음에 고칠 부분 | |

기존 누리로 돌아가려면 `avatar.ts`에서 바꾼 두 파일명의 `seoul-walker`를 `nuri-motion`으로 되돌리고, 정렬 호출도 원래의 `actor.apply({ ...defaults, model: true })`로 복원한다. 새로 고침 후 누리가 보이는지 확인한다. 실습 결과는 `modeling/exports/`에 남는다.

## 완료 체크리스트

- [ ] L09 원본을 보존하고 L10 편집본과 GLB를 따로 저장했다.
- [ ] 검사 도구에서 스킨과 idle, walk, run을 확인했다.
- [ ] 산책 화면에 직접 만든 캐릭터가 표시되고 정지·걷기·달리기가 전환된다.
- [ ] 방향과 발 접촉을 확인하고 최종 설정 및 남은 문제를 기록했다.
- [ ] 기존 누리 파일을 보존했고 두 모델을 전환하는 방법을 안다.

[로드맵으로 돌아가 L10 완료 표시하기](README.md)
