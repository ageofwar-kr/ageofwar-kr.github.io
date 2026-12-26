# 🎛️ DRAKA DJ v1.3 — 드카게임즈 (Draka Games)

2덱 클럽 턴테이블 + 중앙 믹서 + 4×4 단음 런치패드 + 루프 보드 + 마스터 리미터 + 리믹스 녹음까지 한 화면에 담은 웹 DJ 게임.

- 라이브: https://ageofwar-kr.github.io/dj/
- 외부 라이브러리 0개 (순수 HTML/CSS/JS + Web Audio API + AudioWorklet 1개)

## 기능
- **듀얼 덱 (Deck A / Deck B)**: 회전 조그 휠, 실시간 파형 + 탭/드래그 시크, Play/Pause, CUE(+SET), SYNC(템포 + 박자 위상), LOOP(4박/8박), PITCH ±16%, 내장 트랙 4곡 + 📁 내 MP3·WAV·OGG·M4A 업로드(자동 BPM 추정 + 수동 수정)
- **조그 휠 스크래치 · 피치 벤드 (v1.1 개선)**: 안쪽 드래그 = 각도(`atan2`) 기반 바이닐 스크래치 — 손을 대는 순간 판을 잡고, 중심 30% 데드존으로 급발진을 막고, 관성(저역통과) 스무딩과 **역재생 버퍼 + 12ms 크로스페이드**로 딸깍임 없이 긁힙니다. 놓으면 관성으로 부드럽게 원래 속도로 복귀. 테두리(바깥 22%) 드래그 = 피치 벤드(스프링 복귀). 잡은 모드에 따라 테두리 글로우·힌트가 바뀝니다
- **중앙 믹서**: 등파워(Equal-Power) 크로스페이더, 덱 A/B 볼륨 페이더, 실제 AnalyserNode 레벨 미터(A/B/MASTER), ⚙️ EQ(HIGH/MID/LOW ±12dB) · FILTER(LP↔HP) · 마스터 볼륨 패널
- **마스터 리미터 · 최종 소프트 클리퍼 (v1.3)**: 덱·루프는 `DynamicsCompressorNode`(threshold −2dB · knee 6 · ratio 12 · attack 3ms · release 100ms) + 2x 오버샘플 안전단 → 최종 합산(sum); 단음 패드는 리미터를 건너뛰고 전용 `padBus` 로 합류. 최종단은 **0.0ms AudioWorklet 리미터(zlim, 룩어헤드 없음)** + **`WaveShaper` oversample `'none'` 소프트 클리퍼(천장 0.88 = −1.11 dBFS)** → 덱 2 + 루프 12 + 패드 연타 풀 스트레스에서도 **피크 −1.11 dBFS · 0dB 클리핑 0샘플**(녹음 WAV·WebM 동일 적용)
- **런치패드 — 단음 패드 4×4 (v1.3 초저지연)**: 16칸 전부 원샷(킥·스네어·클랩·하이햇·오픈햇·크래시·베이스·신스찹·스냅·탬버린·단체박수·헤이!(여)·에어혼·스크래치·헤이!(남)·라이저), 16스텝 패턴 녹음·반복 재생.
  - 터치는 **`touchstart` (`{passive:false}`) 직접 바인딩**(`e.preventDefault()`로 호환 마우스 이벤트 차단), 마우스·펜은 `pointerdown`(`pointerType !== 'touch'`) — 터치 1탭/마우스 1클릭 = 정확히 1발음(더블 트리거 0)
  - **초경량 `playPad`**: 패드별 Gain·Buffer·offset 캐시(보이스)로 `BufferSource` 하나만 만들어 즉시 `start(0, offset)`, 눌림 클래스 `.hit` 는 오디오 start 직후 같은 턴에 토글(rAF 대기 없음)
  - **리미터·2x 안전단 우회 직통 버스**(내부 지연 0.0ms → 기본 패드 10개 실측 8.91ms → **0.02ms**), 앞부분 무음 offset 7종(`heyf` 8ms·`airhorn` 36ms·`scratch` 10ms·`hey` 6ms·`gclap` 15ms·`basshit` 8ms·`snap` 4ms), 첫 제스처에서 1샘플 무음 버퍼 워밍업
- **루프 보드 12 (v1.1 분리)**: `단음 패드 / 루프` 전환 탭(세로 폰은 하단 `루프` 탭). 120 BPM 정확한 마디 길이 루프 12종 — 드럼 루프 · 킥 루프 · 베이스 루프 · 펑크 기타 + 탬버린 · 퍼커션 · 클랩 루프 · 브레이크 · 디스코 피아노 · 브라스 리프 · 신스 아르프 · 보컬 루프. 다음 마디 경계에 맞춰 합류, 덱 템포 자동 싱크 (루프는 마디 정렬이라 기존 리미터 버스 유지)
- **녹음**: 상단 ● 버튼으로 섞는 전체 믹스 녹음 → 미리듣기 + **WAV / 원본(WebM)** 다운로드 (`draka-dj-v1.3-…`)
- **반응형**: 데스크톱 3열+하단 런치패드 / 가로 폰 4열 한 화면 / 세로 폰 탭 전환(Deck A · Deck B · 런치패드 · 루프 · 믹서)

## v1.3 변경 (2026-12-27)
- **단음 패드 16개 초저지연 직통 출력**: 패드 전용 버스(`padBus`, 이득 = 패드 볼륨 × 마스터 볼륨)가 리미터(룩어헤드 6.0ms)와 2x 오버샘플 안전단(2.9ms)을 건너뛰어 최종 합산 `sum` 으로 직행합니다. 최종단은 룩어헤드 0.0ms `AudioWorklet` 리미터(`draka-zlim`: threshold −1dB · knee 4 · ratio 20 · attack 1ms · release 100ms) → `WaveShaper` oversample `'none'` 소프트 클리퍼(0.68→0.88 상한) → Analyser/destination/녹음 탭. 내부 지연 0.0ms 이며, 같은 조건에서 WaveShaper 커브만 쓴 베이스라인(RMS −3.9 dB·크레스트 2.75 dB·피크 근처 샘플 38%)보다 0ms 리미터 포함이 훨씬 깨끗해 실측으로 채택했습니다. AudioWorklet 미지원 환경은 `sum→finalClip` 직결로 자동 폴백(그래도 클리핑 0샘플).
- **입력 지연 실측 (Chromium AudioWorklet 프로브, 이벤트→최종 출력 −42 dBFS 첫 파형, 16개 × 3회 중앙값)**: 기본 패드 10개 **8.91ms → 0.02ms(0–0.27ms)**, 전체 16개 — `kick` 8.93→0.05 · `snare` 8.91→0.02 · `clap` 8.91→0.02 · `hat` 8.89→0 · `openhat` 8.89→0 · `crash` 8.93→0.05 · `basshit` 9.95→0.07 · `stab` 8.89→0 · `snap` 8.89→0 · `tamb` 9.16→0.27 · `gclap` 12.13→2.22 · `heyf` 25.42→8.53 · `airhorn` 32.18→7.28 · `scratch` 27.44→12.54 · `hey` 19.18→4.29 · `riser` 10.14→1.25. `pointerdown`·`touchstart`·실제 `touchscreen.tap` 3경로 모두 동일.
- **모바일 터치 입력**: 16개 원샷 패드에 `touchstart` (`{passive:false}`) 직접 바인딩 + `e.preventDefault()`, `pointerdown` 은 `pointerType !== 'touch'` 만 처리 → 터치·마우스 모두 정확히 1발음(더블 트리거 0, 테스트로 검증). `playPad` 는 패드별 캐시 보이스(Gain→padBus)로 `BufferSource` 생성·`start(0, offset)` 만 수행(타격당 GainNode 0개), `.hit` 눌림 클래스는 오디오 start 직후 같은 턴에 토글.
- **앞부분 무음 offset 재조정(파일 변경 없음)**: `heyf` 0→0.008초, `airhorn` 0.020→0.036초, `scratch` 0.004→0.010초, `hey` 0→0.006초, `gclap` 0.014→0.015초, `basshit` 0.007→0.008초, `snap` 0.004 유지 — 피크 대비 −37~−56 dB 이하의 들리지 않는 구간만 잘랐습니다.
- **첫 제스처 워밍업**: 첫 `pointerdown`/`touchstart`/`keydown` 캡처에서 `AudioContext.resume()` + 1샘플 무음 버퍼를 패드·마스터 경로 양쪽에 재생.
- **스트레스 녹음 검증(v1.3)**: 덱 2 + 루프 12 + 패드 연타(3.4초) · 마스터 100% → WAV 피크 **−1.11 dBFS** · 클리핑 **0샘플** · RMS −8.6 dBFS · 크레스트 7.5 dB (v1.2: 피크 −0.84 dBFS · 클리핑 0 · RMS −7.67 dB · 크레스트 6.83 dB).
- 버전 표기·녹음 파일명 prefix `draka-dj-v1.3-…` 갱신. 음원 파일은 v1.2와 바이트 동일(변경 없음).

## 음원
전부 CC0 실제 녹음 음원입니다 → [`SOURCES.md`](SOURCES.md) (트랙 4 + 원샷 16 + 루프 12 = 32개, 약 5.0MB)
