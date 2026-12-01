# 6주차 실습 보고서 — PBR과 텍스처 매핑

## 실행 주소

- 실습 1 — 단계별 재질 만들기: [task1.html](https://yeonynywhat.github.io/computerGraphics/week6/task1.html)
- 실습 1 — 텍스처 필터 비교: [filter.html](https://yeonynywhat.github.io/computerGraphics/week6/filter.html)
- 실습 2 — 얼음과 불의 행성 「프로스트번」: [task2.html](https://yeonynywhat.github.io/computerGraphics/week6/task2.html)

---

## 1. 핵심 개념

| 개념 | 한 줄 설명 |
| --- | --- |
| base color | 유전체(나무·돌)는 확산 색, 금속은 반사 색 |
| roughness | 미세면이 얼마나 제각각인가. 낮으면 좁고 강한 하이라이트, 높으면 넓고 흐린 하이라이트 |
| metallic | 0 = 나무·돌·플라스틱·녹, 1 = 깨끗한 금속. 금속은 확산이 없고 반사가 자기 색을 띤다 |
| normal map | 텍셀마다 조명용 법선을 바꾼다. 조명만 바뀌고 실루엣(외곽선)은 그대로 |
| D (GGX) | H 방향을 향한 미세면의 비율 → 하이라이트가 퍼지는 정도 |
| F (Schlick) | 비스듬히 볼수록 반사율이 커짐. 유전체 정면 반사율 ≈ 0.04, 금속은 F0 = base |
| G (Smith-Schlick) | 미세면끼리 가려서 빛·눈에 안 보이는 비율 |
| 에너지 보존 | 반사된 만큼 확산이 줄어든다: 확산 × (1−F)(1−metallic) |

```
f_r = (1−F)(1−m)·c/π  +  D·F·G / (4(N·L)(N·V))
```

---

## 2. 실습 1 — 단계별 재질 만들기

같은 시점에서 비교하기 위해 화면의 **「단계 보기」** 선택으로 TODO 1~5를 하나씩 켤 수 있게 했다. 주소 뒤에 `?stage=3&material=wood_planks`처럼 처음 상태를 지정할 수도 있다.

### 단계별 비교 (녹슨 금속, 같은 시점)

| 0 · 시작 (회색 Phong) | 1 · 색 텍스처 | 2 · +PBR 직접광 |
| --- | --- | --- |
| ![](images/task1_s0.png) | ![](images/task1_s1.png) | ![](images/task1_s2.png) |
| **3 · +ARM 맵** | **4 · +normal 맵** | **5 · +환경 반사 (완성)** |
| ![](images/task1_s3.png) | ![](images/task1_s4.png) | ![](images/task1_s5.png) |

**TODO 1 — 색 텍스처.** 색 이미지는 sRGB로 저장되어 있어 `srgbToLinear()`로 선형화한 뒤 조명을 계산한다. 마지막 출력에서만 다시 sRGB로 바꾼다. 화면에 녹과 페인트 무늬가 생겼지만 아직 Phong이라 전체가 같은 재질처럼 번들거린다.

```glsl
if(uStage>=1) base=srgbToLinear(texture(uColor,vUV).rgb)*(uTint/0.6);
```

**TODO 2 — PBR.** `directPBR()`에 D·F·G를 넣고 Phong을 교체했다. ambient는 `uAmbient × AO × (1−metallic) × base`로 따로 더했다. 이 단계에서는 ARM이 없어 metallic 배율 1이 그대로 쓰이므로 **정육면체 전체가 금속**으로 계산된다. 금속은 확산이 없어서, 환경 반사가 없는 지금은 하이라이트 방향을 빼면 어둡게 보인다(2번 캡처).

**TODO 3 — ARM.** R = AO, G = roughness, B = metallic. ARM은 **수치 데이터**라 sRGB 변환을 하지 않는다. 녹 부분은 metallic ≈ 0, roughness 높음 → 갈색 확산으로 밝아지고, 페인트가 벗겨진 깨끗한 금속 부분만 metallic ≈ 1로 남았다(3번).

**TODO 4 — normal 맵.** 화면 미분 `dFdx/dFdy`로 위치와 UV가 화면에서 어떻게 변하는지 보고 접선 T, B를 만든 뒤 `RGB×2−1`로 복원한 법선을 세계 공간으로 옮겼다(nor_gl 규약). 녹 덩어리의 울퉁불퉁함이 생겼지만 **정육면체의 외곽선은 0~3단계와 똑같다**(4번). normal 맵은 조명 계산에 쓰는 방향만 바꾸고 정점 위치는 바꾸지 않기 때문이다.

```glsl
vec3 T=normalize(dp1*du2.y-dp2*du1.y), B=normalize(-dp1*du2.x+dp2*du1.x);
vec3 nt=texture(uNormal,vUV).rgb*2.0-1.0;  nt.xy*=uNormalStrength;
N=normalize(mat3(T,B,N)*nt);
```

**TODO 5 — 환경 반사.** `reflect(-V,N)` 방향을 파노라마 UV로 바꿔 조회하고, roughness가 클수록 작은 밉맵(흐린 반사)을 쓰게 `lod = rough × 8`로 연결했다. 반사율은 F0(유전체 0.04, 금속 base)와 시선 각도의 Fresnel로 정하고 AO를 곱했다. 깨끗한 금속 부분이 주변 스튜디오를 비추며 밝아졌다(5번).

### 세 재질 비교 (같은 코드, 같은 정육면체)

| 나무 | 돌 | 녹슨 금속 |
| --- | --- | --- |
| ![](images/task1_wood.png) | ![](images/task1_rock.png) | ![](images/task1_s5.png) |

메시와 셰이더는 완전히 같다. 달라 보이는 이유는 **텍스처 세 장(색·normal·ARM)에 저장된 값**이 다르기 때문이다. 나무는 판자 사이 홈이 normal과 AO로 생기고, 돌은 roughness가 높아 하이라이트가 거의 없다.

### 녹과 깨끗한 금속

| ARM 그대로 (녹 = 유전체, 맨 금속 = 금속) | metallic 배율 0 (전부 유전체) |
| --- | --- |
| ![](images/task1_s5.png) | ![](images/task1_metal0.png) |

녹(산화철)은 금속 위에 있어도 **유전체**다. 그래서 ARM의 B(metallic)가 녹 부분에서 0, 맨 금속 부분에서 1이다. metallic을 0으로 만들면 맨 금속 부분도 회색 페인트처럼 확산 색으로 보여, 환경을 비추던 금속 느낌이 사라진다.

### 빛 경로 분리 실험

| 직접광 0 · ambient 0 · 환경 반사 켬 | 직접광 0 · ambient 0 · 환경 반사 끔 |
| --- | --- |
| ![](images/task1_envonly.png) | ![](images/task1_alloff.png) |

직접광과 ambient를 모두 0으로 해도 **환경 반사가 남아** 금속 부분과 가장자리(Fresnel로 반사율이 커지는 곳)가 보인다. 남은 빛 경로는 "환경 이미지 → 표면에서 반사 → 눈"이다. 환경까지 끄면 완전히 검게 된다. 즉 세 항(직접광·ambient·환경)이 서로 독립적으로 더해지고 있음을 확인했다.

### 텍스처 필터 비교 ([filter.html](https://yeonynywhat.github.io/computerGraphics/week6/filter.html))

정육면체에서는 필터 차이가 잘 드러나지 않아, 카메라 쪽으로 기울어진 바닥에 체크무늬(64×64, 40번 반복)를 깐 비교 페이지를 만들었다.

| NEAREST | LINEAR (밉맵 없음) |
| --- | --- |
| ![](images/filter_f_n.png) | ![](images/filter_f_l.png) |
| **밉맵 + 삼선형** | **밉맵 + 비등방성 16x** |
| ![](images/filter_f_t.png) | ![](images/filter_f_a.png) |

- **확대(가까운 곳):** NEAREST는 칸 경계가 날카롭고 계단이 보이며, LINEAR는 이웃 텍셀을 섞어 경계가 부드럽다.
- **축소(먼 곳):** 한 픽셀에 여러 칸이 들어가 NEAREST·LINEAR 모두 무늬가 지글거린다(모아레). 밉맵을 쓰면 미리 줄여 둔 이미지를 써서 지글거림이 사라진다.
- **기울어진 바닥:** 한 픽셀이 바닥에서 덮는 영역이 앞뒤로 길쭉하다. 삼선형은 긴 쪽에 맞춰 작은 밉맵을 골라 **옆 방향까지 흐려져 회색**이 된다. 비등방성 필터는 길쭉한 방향을 따라 여러 번 표본을 뽑아 먼 곳의 줄무늬까지 살린다.

---

## 3. 실습 2 — 얼음과 불의 행성 「프로스트번(Frostburn)」

### 의도

3주차에 만든 얼음 행성과 용암 행성을 **한 행성 안에서 두 원인이 다투는 모습**으로 다시 만들고 싶었다. 별에서 멀어지는 계절에는 극지방부터 서리가 내려오고, 화산이 깨어나면 용암이 퍼져 서리를 녹인다. 완성된 텍스처를 바꿔 끼우는 대신, **위치마다 계산한 마스크**로 같은 돌 표면의 색·roughness·metallic을 바꾼다.

### 행성 설정

| 항목 | 값 |
| --- | --- |
| 기본 재질 | Poly Haven `rock_boulder_dry` (색·nor_gl·ARM), 가로 3번 반복 |
| 메시 | UV 구 (위도 64 × 경도 128) |
| 별 | 원점의 자체 발광 구, 점광원 (거리 제곱 감쇠) |
| 움직임 | 공전(반지름 = 별과의 거리 슬라이더 3~7) + 자전축 기울기 0.4 + 자전 |
| 모델 행렬 | 위치 `uModel`, 법선 `transpose(inverse(uModel))` |
| 카메라 | 「행성 따라가기」(낮 쪽을 가까이) / 「태양계 전체 보기」(별과 궤도) |

![태양계 전체 보기](images/task2_system.png)

### 두 원인과 코드 위치 (`task2.js`)

| | 원인 1 · 별과의 거리 | 원인 2 · 화산 활동 |
| --- | --- | --- |
| 태양계 변수 | **공전 반지름** (슬라이더 = 실제 궤도 반지름) | — (행성 내부 사건) |
| 마스크 함수 | `frostMask()` (63행) | `volcanoMask()` (72행) |
| 쓰는 정보 | 지역 좌표의 위도 `abs(S.y)` + 잡음 + 별빛 방향 `dot(N,L)` | 화산 세 곳까지의 거리 + 잡음 |
| 제어값 0 → 100 | 서리 경계가 극(위도 1.08) → 적도(−0.05)로 내려옴 | 용암이 닿는 반경이 0 → 0.75로 넓어짐 |
| 바뀌는 재질 | 색 → 하얀 얼음, roughness → 0.18(매끈), metallic → 0, 울퉁불퉁함 줄임 | 색 → 검은 현무암, roughness → 0.92(무광), metallic → 0, 틈에서 붉은 발광 |

```glsl
// 원인 1: 멀어질수록 경계가 극에서 적도로
float edge=mix(1.08,-0.05,uDist);
edge+=0.18*(fbm(S*4.0)-0.5);                 // 불규칙한 경계
edge+=0.12*max(dot(Nw,L),0.0)*uDist;         // 햇빛 받는 낮쪽은 서리가 덜 내려옴
return smoothstep(edge-0.06,edge+0.06,lat);

// 원인 2: 가장 가까운 화산까지 거리가 반경 안이면 용암
float reach=uVolcano*0.75*(0.75+0.5*fbm(S*6.0+3.0));
return 1.0-smoothstep(reach-0.08,reach+0.02,d);
```

마스크는 행성에 붙은 **지역 좌표**(`vLocal`)로 계산해 자전해도 같은 자리에 남는다. 조명은 세계 좌표 법선으로 계산해 낮밤은 별 쪽에 고정된다.

### 제어값 0 · 50 · 100

**원인 1 — 별과의 거리** (화산 0으로 고정)

| 0 (가장 가까움) | 50 | 100 (가장 멂) |
| --- | --- | --- |
| ![](images/task2_frost0.png) | ![](images/task2_frost50.png) | ![](images/task2_frost100.png) |

거리가 0이면 서리가 없고, 50이면 극관이 생기고, 100이면 적도 근처까지 얼음이 덮는다. 거리가 늘면 공전 반지름도 늘어 별빛이 감쇠하므로 낮 면도 함께 어두워진다.

**원인 2 — 화산 활동** (거리 30으로 고정)

| 0 | 50 | 100 |
| --- | --- | --- |
| ![](images/task2_vol0.png) | ![](images/task2_vol50.png) | ![](images/task2_vol100.png) |

### 마스크 흑백 보기

| 서리 마스크 | 화산 마스크 |
| --- | --- |
| ![](images/task2_mfrost.png) | ![](images/task2_mvol.png) |

**두 마스크가 독립인지 확인:** 거리 30에서 화산 활동만 0 → 100으로 바꾸고 서리 마스크를 찍었다. 두 캡처의 행성 영역은 **픽셀 단위로 완전히 같았다**. 두 마스크 함수는 서로의 값을 전혀 쓰지 않는다.

| 화산 0일 때 서리 마스크 | 화산 100일 때 서리 마스크 |
| --- | --- |
| ![](images/task2_vol0m.png) | ![](images/task2_vol100m.png) |

### 겹칠 때의 규칙

```glsl
frost = frostRaw * (1.0 - lava);   // 용암이 이긴다
```

뜨거운 용암 위에는 서리가 앉을 수 없다고 보고 **용암이 이기게** 했다. 마스크는 0~1 값이라 경계에서는 두 재질이 비율대로 섞인다. 완성된 텍스처 파일을 바꿔 끼우면 행성 전체가 한 번에 바뀌지만, 마스크는 위치마다 값이 달라 **원인이 닿은 곳만** 바뀌고, 겹치는 곳의 우선순위도 코드로 정할 수 있다.

### 변화 전 · 후 (같은 시점)

| 변화 전 (기본 돌 재질) | 변화 후 (거리 50 · 화산 50) |
| --- | --- |
| ![](images/task2_before.png) | ![](images/task2_after.png) |

### 발광과 bloom

용암 틈의 발광은 픽셀 색에 더하는 값일 뿐이라 **주변 물체를 비추지 않는다**. 빛이 번져 보이게(bloom) 하려면 HDR 화면을 FBO에 먼저 그리고 → 밝은 부분만 걸러 줄인 이미지 → 여러 단계로 흐리게 한 이미지 → 원래 화면에 다시 합치는 중간 이미지들이 필요하다. 이번 과제에서는 bloom을 넣지 않았다.

### 만들면서 고친 것

| 문제 | 원인 | 수정 |
| --- | --- | --- |
| 별이 화면에 안 보임 | 카메라가 행성만 따라가서 별이 뒤에 있음 | 카메라도 공전 각도만큼 같이 돌게 하고, 「태양계 전체 보기」 모드 추가 |
| 별을 화면에 넣으면 행성 대부분이 밤 | 별이 보이는 방향 = 행성의 밤쪽을 보는 방향 | 따라가기 모드는 낮 쪽을 보게 하고, 별은 전체 보기에서 확인 |
| 용암이 주황 덩어리로만 보임 | 발광이 강해 현무암 질감을 덮음 | 굳은 겉은 거의 빛나지 않고 틈만 빛나도록 발광 세기를 낮춤 |
| 서리 마스크가 화산에 따라 바뀌어 보임 | 디버그 화면에 겹침 규칙이 적용된 값을 표시 | 겹침 적용 전 원래 마스크(`frostRaw`)를 표시해 독립성을 확인 |

---

## 4. 자료 출처

`assets/week06/sources.json`에 파일별 출처·라이선스·채널 구성·normal 규약을 기록했다.

| 파일 | 출처 | 라이선스 | 비고 |
| --- | --- | --- | --- |
| `wood_planks_*` | [Poly Haven · wood_planks](https://polyhaven.com/a/wood_planks) | CC0 | ARM, nor_gl |
| `rusty_metal_04_*` | [Poly Haven · rusty_metal_04](https://polyhaven.com/a/rusty_metal_04) | CC0 | ARM, nor_gl |
| `rock_boulder_dry_*` | [Poly Haven · rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) | CC0 | ARM, nor_gl · 실습 2 행성 기본 재질 |
| `studio_small_09_tonemapped.jpg` | [Poly Haven · studio_small_09](https://polyhaven.com/a/studio_small_09) | CC0 | 환경 반사용 LDR 미리보기 |

---

## 5. AI 활용

- Claude에게 TODO 1~5와 실습 2 코드 작성을 요청했다. 결과는 단계마다 화면으로 확인했다.
- 확인하고 고친 부분:
  - 2단계에서 정육면체 전체가 어둡게 나와 오류인지 확인했다. ARM 전에는 metallic 배율 1이 그대로 쓰여 전부 금속으로 계산되기 때문이었다. 3단계에서 ARM을 읽자 녹 부분이 정상적으로 밝아졌다.
  - 정육면체로는 필터 차이가 보이지 않아, 기울어진 바닥 비교 페이지를 따로 만들었다.
  - 실습 2의 서리 디버그 화면이 화산 값에 따라 바뀌는 것을 발견했다. 원래 마스크를 보여 주도록 고친 뒤, 두 마스크가 독립임을 픽셀 비교로 확인했다.
