# DRAKA DJ v1.3 — 음원 출처 · 라이선스 (SOURCES)

DRAKA DJ의 모든 내장 음원은 **합성 오실레이터 비프음 없이 실제 녹음된 음원**만 사용했고,
전부 **CC0 1.0 (Creative Commons Zero · 퍼블릭 도메인 헌정)** 또는 이에 준하는 자유 라이선스입니다.
CC0는 표시 의무가 없지만, 원작자에게 예우를 표하기 위해 아래에 출처를 기록합니다.

- 편집: 모든 파일은 `ffmpeg` 로 트림 · 페이드 · 라우드니스 정규화 후 MP3(128k) 또는 OGG Vorbis(루프 패드, q5)로 인코딩했습니다.
- 내 음악 파일 업로드(MP3/WAV/OGG/M4A)는 브라우저 안에서만 디코딩되며 어디에도 업로드/전송되지 않습니다.
- 라이선스 링크: CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- **v1.1 변경**: 새 원샷 4종(스냅 · 탬버린 · 단체박수 · **헤이!(여)**) 추가, `스크래치` 원샷을 더 깔끔한 턴테이블 스크래치로 교체, 루프 8종 추가(총 12종). 기존 파일은 손대지 않았습니다.
- **v1.2 변경**: **`헤이!(여)`(`pad-hey-f.mp3`)만 교체** — Reitanna `japanese - hey2.wav`(235020) 폐기 → Legnalegna55 `hey hey you`(537816)의 첫 번째 영어 "Hey!"(CC0). 1행 `클랩`(`pad-clap.mp3`)·`단체박수`(`pad-gclap.mp3`)를 포함한 다른 원샷 15개·루프 12개·트랙 4곡은 v1.1/v1.0 파일 그대로(바이트 동일)입니다.
- **v1.3 변경**: **음원 파일 변경 없음**(32개 파일 모두 v1.2와 바이트 동일). 단음 패드 입력 지연을 줄이려 재생 시작 오프셋(offset)만 7개 패드로 조정했습니다(§2 끝, §4).

---

## 1. 덱 내장 트랙 4곡 (`audio/track-*.mp3`)

| 파일 | 곡 · 아티스트 | 장르 | BPM | 길이 | 원본 출처 (OpenGameArt.org) | 라이선스 |
|---|---|---|---|---|---|---|
| `track-funky-house.mp3` | **Funky House** — Of Far Different Nature | 하우스 | 128 | 67.5초 (36마디) | https://opengameart.org/content/funky-house | CC0 |
| `track-oldskool.mp3` | **Oldskool** — Of Far Different Nature | 일렉트로 / 올드스쿨 | 120 | 32.0초 (16마디) | https://opengameart.org/content/oldskool | CC0 |
| `track-funky-disco.mp3` | **Funky Disco Beats to Boogie/Woogie to** — Fupi | 디스코 · 펑크 | 110 | 69.82초 (32마디) | https://opengameart.org/content/funky-disco-beats-to-boogiewoogie-to | CC0 |
| `track-lofi-hiphop.mp3` | **Samurai Champloo Inspired Loop** — omfgdude | 붐뱁 · 로파이 힙합 | 101.16 | 37.97초 (16마디) | https://opengameart.org/content/samurai-champloo-insipired-loop | CC0 |

- 각 곡은 곡의 박자 그리드에 맞춰 **정확히 마디 수에 맞게 잘라** 루프/싱크가 자연스럽게 맞도록 했습니다.
  (예: Oldskool = 32.0초 = 16마디 @120 BPM, Funky House = 67.5초 = 36마디 @128 BPM)
- 라우드니스: −14 LUFS 부근으로 정규화(트림 −1 dBFS 상한), 모노 소스(Lofi Hip-Hop)는 모노 유지.

## 2. 런치패드 단음(원샷) 16개 (`audio/pad-*.mp3`)

모두 Freesound.org 에서 **CC0(퍼블릭 도메인 헌정)** 으로 공개된 실제 녹음 샘플입니다. (건당 페이지에서 라이선스 확인)

| 패드 | 파일 | 샘플 제목 | 원작자 | Freesound | 라이선스 |
|---|---|---|---|---|---|
| 1행 · 킥 | `pad-kick.mp3` | Subby Kick Drum | Mattc90 | https://freesound.org/people/Mattc90/sounds/400707/ | CC0 |
| 1행 · 스네어 | `pad-snare.mp3` | Alexthegr81_Punchy Snare_Evolution_2 | alexthegr81 | https://freesound.org/people/alexthegr81/sounds/221083/ | CC0 |
| 1행 · 클랩 | `pad-clap.mp3` | HandClap14 | bastianpusch | https://freesound.org/people/bastianpusch/sounds/493717/ | CC0 |
| 1행 · 하이햇 | `pad-hat.mp3` | Hi-Hat Closed Hit – Clean | TheEndOfACycle | https://freesound.org/people/TheEndOfACycle/sounds/674296/ | CC0 |
| 2행 · 오픈햇 | `pad-openhat.mp3` | OpenHat | bdu | https://freesound.org/people/bdu/sounds/813/ | CC0 |
| 2행 · 크래시 | `pad-crash.mp3` | Fractanimal Acoustic Drum Kit – Cymbal Ride Crash | johnnydekk | https://freesound.org/people/johnnydekk/sounds/581472/ | CC0 |
| 2행 · 베이스 | `pad-basshit.mp3` | Reker Bass Stabs (첫 스탭 구간) | Stereo Surgeon | https://freesound.org/people/Stereo%20Surgeon/sounds/262349/ | CC0 |
| 2행 · 신스찹 | `pad-stab.mp3` | Funk Synth Stab D♯min | Sadiquecat | https://freesound.org/people/Sadiquecat/sounds/863817/ | CC0 |
| **3행 · 스냅 (신규)** | `pad-snap.mp3` | Clear Finger Snap | Unicornaphobist | https://freesound.org/people/Unicornaphobist/sounds/272174/ | CC0 |
| **3행 · 탬버린 (신규)** | `pad-tamb.mp3` | Headless tambourine 05 | cabled_mess | https://freesound.org/people/cabled_mess/sounds/352295/ | CC0 |
| **3행 · 단체박수 (신규)** | `pad-gclap.mp3` | clapping group unisono (0.795–1.235초, 0.83초 부근의 "짝" 한 박자) | Yuval | https://freesound.org/people/Yuval/sounds/197435/ | CC0 |
| **3행 · 헤이!(여) (v1.2 교체)** | `pad-hey-f.mp3` | hey hey you (첫 번째 영어 "Hey!" 0.074–0.594초 구간) | Legnalegna55 | https://freesound.org/people/Legnalegna55/sounds/537816/ | CC0 |
| 4행 · 에어혼 | `pad-airhorn.mp3` | Industrial Air Horn | mcpable | https://freesound.org/people/mcpable/sounds/131930/ | CC0 |
| 4행 · 스크래치 (**교체** v1.1) | `pad-scratch.mp3` | Scratch 4x.wav (턴테이블 스크래치 스트로크 2개를 이어 붙임) | LiftPizzas | https://freesound.org/people/LiftPizzas/sounds/610676/ | CC0 |
| 4행 · 헤이!(남) | `pad-hey.mp3` | HEY VERY LOW 4 | metrostock99 | https://freesound.org/people/metrostock99/sounds/345083/ | CC0 |
| 4행 · 라이저 | `pad-riser.mp3` | Riser sound effect short | syntheffects | https://freesound.org/people/syntheffects/sounds/685256/ | CC0 |

- 편집: 앞뒤 무음 트림, 피크 −1~−2 dBFS 정규화, 끝부분 페이드아웃.
- **v1.1 스크래치 교체 내역**: `151822`(templeofhades, 3타 Scratch Sample) → `610676`(LiftPizzas, 실제 턴테이블로 긁은 스크래치 4회 중 앞의 두 스트로크). 잡음·꼬리가 적고 "치키" 소리가 또렷하도록 95Hz 고역통과 필터로 럼블을 걷어내고, 두 스트로크(0.105–0.705초, 1.285–1.885초)를 짧은 엣지 페이드로 이어 1.20초 · 피크 −1.0 dBFS 로 정규화했습니다.
- **v1.1 신규 원샷 내역**:
  - `헤이!(여)` — Reitanna의 여성 보이스 "hey" 테이크(235020). 0.045–0.465초 구간, F0 중앙값 ≈ 280–370Hz(여성 음역), 끝 70ms 페이드아웃, 피크 −1 dBFS 목표(결과 −4.4 dBFS, 원본 피크 보존).
  - `스냅` — Clear Finger Snap(272174) 앞 0.38초, 끝 140ms 페이드아웃.
  - `탬버린` — Headless tambourine 05(352295) 0.28초, 끝 70ms 페이드아웃.
  - `단체박수` — Yuval의 여러 명이 함께 치는 clapping group unisono(197435)에서 0.795–1.235초의 한 박자 구간, 90Hz 고역통과, 끝 160ms 페이드아웃, 피크 −1 dBFS.
  - 기존 `헤이!`는 `헤이!(남)`으로 라벨을 바꿔 구분했습니다(파일은 그대로).
- **v1.2 `헤이!(여)` 교체 내역** (`pad-hey-f.mp3`, 0.520초 · 9238B · 피크 −1.3 dBFS):
  - **폐기** — Reitanna `japanese - hey2.wav`(235020): 원래 일본어 인사 녹음("i'm american and very much not fluent in japanese")이라 실제로는 일본어 "네(ね)"에 가까운 **상승 억양**이었습니다. 실측 F0 276→374 Hz(+5반음 상승, 0.18초)라 "으↗에?!"로 들렸고, Whisper STT도 `ja: 'ね!'`로 인식했습니다.
  - **새 샘플** — Legnalegna55 `hey hey you`(537816, CC0): "Hey! Hey, you!" 중 **첫 번째 "Hey!"**(원본 0.074–0.594초)만 잘라 0.52초로 만들었습니다. 앞 2ms 페이드인, 끝 45ms 페이드아웃, 피크 −1.0 dBFS 목표(MP3 인코딩 후 −1.3 dBFS)로 정규화.
  - **검증** — 실측 F0 286→329→290 Hz(여성 음역, 최고점 뒤 하강하는 외침 억양), 앞부분 −60 dBFS 도달 1.3 ms(자연스러운 'h' 어택 포함), 정숙 구간 대비 SNR ≈ 48 dB, Whisper STT `en (0.94): 'Hey!' (p=0.73)`.
  - **검토 후 탈락한 CC0 후보** (다음에 또 취향과 다르면 바로 바꿀 수 있게 기록):
    - owstu 639864 `Female Voc txt_ Hey 2.wav` — 0.68초 롱톤 + 비브라토의 **노래 톤**, F0 290–368 Hz 유지(외침 아닌 가창).
    - pinko2021 568608 `hey.mp3` — 부드러운 속삭임 톤, F0 223→350 Hz **상승 억양**(같은 "으↗에?" 문제).
    - bectec 351611 `Female greetings.wav` — 알토 여성 인사 모음(고립된 "Hey." 2개 포함)이지만 녹음 레벨이 낮고 배경 잡음이 있어 SNR 17–27 dB, 첫 Hey도 253→368 Hz 상승.
    - BlueSiren 377740 `"Hey Eric"` — 0.6초 롱 "Hey" + 리버브, 배경 잡음.
    - lil-lugger 593436 `Hey Sample` — 피치 업 + 디스토션 + 딜레이 가공, STT가 `'GO!'`로 오인.
    - michellelindemann1 685742 `hey mate.wav` — 문장("Hey mate, what ya want from me"), 448705 ellenmentor `hey hey hey yeah` — 리버블 여성 보컬 구호, 349969 GrowingUp `HEY MON_Vocals` — STT `'I know'`, 390533 SVProducties `Trap_Hey` — 남성·중국어 "嘿".
- **v1.2 클랩 롤백 확인 (파일 변경 없음)**:
  - 1행 `클랩` `pad-clap.mp3` 은 v1.0 커밋 `2edd224`·`ab79e50` 과 현재 v1.1/v1.2 파일이 **완전히 동일**합니다 — md5 `240d54e3120ebe458eaf2668740cf244` · 9238바이트. v1.0→v1.1 사이 이 파일의 패드 정의(`trim: 1.18`)·`playPad()` 재생 코드도 동일하므로 롤백할 변경 자체가 없어 **파일을 건드리지 않았습니다**.
  - 3행 `단체박수` `pad-gclap.mp3`(Yuval 197435, md5 `93f11696d6511250dc50059d539b2d71`) 역시 v1.1 그대로 유지합니다.
- **v1.3 단음 패드 재생 offset 재조정 (파일 수정 없음)**: 앞부분 실측(피크 대비 −41 dB 이하 구간만 절단, 컷 지점 −48 dB 이하·파형 단절 <0.002)으로 7개 패드의 offset 을 갱신했습니다 — `heyf` 0 → **0.008초**(바람 어택 16.4 ms 중 −54.8 dB 구간만), `airhorn` 0.020 → **0.036초**(−48.0 dB), `scratch` 0.004 → **0.010초**(−44.5 dB), `hey` 0 → **0.006초**(−50.2 dB), `gclap` 0.014 → **0.015초**(−55.7 dB), `basshit` 0.007 → **0.008초**(−37.1 dB, 타격 직전), `snap` 0.004 유지. 나머지 9개(kick·snare·clap·hat·openhat·crash·stab·tamb·riser)는 앞부분 무음 0–0.1 ms 라 offset 없음. 파일은 v1.2와 바이트 동일합니다.
- **v1.2 단음 패드 입력 지연 최소화 (파일 수정 없이 재생 오프셋)**:
  - 앞부분 무음 실측(PCM 피크 대비 −40 dB 도달 시간): `pad-gclap` 17.2 ms → offset 0.014초, `pad-airhorn` 40.8 ms(그중 −60 dBFS 무음 19.6 ms) → offset 0.020초, `pad-basshit` 8.0 ms → 0.007초, `pad-snap` 2.4 ms → 0.004초, `pad-scratch` 13.6 ms(무음 6.1 ms) → 0.004초. 나머지 11개(클랩 포함)는 0–0.1 ms로 offset 없음.
  - 재생 시 `source.start(when, offset)` 로만 건너뛰므로 MP3 파일은 v1.1과 바이트 동일합니다(새 `pad-hey-f.mp3`만 교체).
  - Chromium AudioWorklet 입력→마스터 출력 실측(pointerdown → −42 dBFS 첫 파형, 3회 중앙값, ms): `heyf` 50.1 → 25.4(−24.7), `airhorn` 52.2 → 32.2(−20.0), `scratch` 31.4 → 27.4(−4.0), `gclap` 26.1 → 12.1(−14.0), `basshit` 17.0 → 10.0(−7.0), `snap` 12.0 → 8.9(−3.1), 나머지 10개(킥·스네어·클랩·하이햇·오픈햇·크래시·신스찹·탬버린·헤이!(남)·라이저)는 8.9–10.1 ms 그대로(리미터·안전단 경유, 무음 없음). 같은 방식으로 v1.1 vs v1.2 비교 측정.
  - 페이지 첫 터치(pointerdown·touchstart·keydown 캡처)에서 AudioContext 를 미리 resume 해 두어, 첫 패드 탭이 suspend 상태의 resume() 늦춤을 기다리지 않게 했습니다.

## 3. 루프 보드 12개 (`audio/loop-*.ogg`)

모두 **120 BPM · 정확히 2마디(4초)/4마디(8초)/8마디(16초)** 길이로 맞춰진 Freesound CC0 루프입니다.
앱에서는 재생 중인 덱 템포(±)에 맞춰 재생 속도가 자동으로 따라갑니다(`템포 싱크`), 다음 마디 경계에 맞춰 합류하고 70ms 페이드아웃으로 종료합니다.

### 3-1. 기존 루프 4개 (v1.0, 변경 없음)

| 패드 | 파일 | 샘플 제목 | 원작자 | 길이 | Freesound | 라이선스 |
|---|---|---|---|---|---|---|
| 드럼 루프 | `loop-drums.ogg` | House loops 010 short version with drums 120 bpm | josefpres | 8.0초 (4마디) | https://freesound.org/people/josefpres/sounds/564372/ | CC0 |
| 킥 루프 | `loop-kick.ogg` | Matt's House Kick Drum 120 BPM | Mattc90 | 8.0초 (4마디) | https://freesound.org/people/Mattc90/sounds/220866/ | CC0 |
| 베이스 루프 | `loop-bass.ogg` | 01 Disco bass loop 120 bpm | josefpres | 4.0초 (2마디) | https://freesound.org/people/josefpres/sounds/483402/ | CC0 |
| 펑크 기타 | `loop-guitar.ogg` | Disco guitar loop 120 bpm | josefpres | 8.0초 (4마디) | https://freesound.org/people/josefpres/sounds/483494/ | CC0 |

### 3-2. v1.1 신규 루프 8개

| 패드 | 파일 | 샘플 제목 | 원작자 | 길이 | Freesound | 라이선스 |
|---|---|---|---|---|---|---|
| 탬버린 | `loop-tamb.ogg` | Tambourine_Loop_120bpm.wav | radiopassiveboy | 8.0초 (4마디) | https://freesound.org/people/radiopassiveboy/sounds/219255/ | CC0 |
| 퍼커션 | `loop-perc.ogg` | [Drumloop] 120 bpm Quiet EDM Perc Loop | waveplaySFX | 8.0초 (4마디) | https://freesound.org/people/waveplaySFX/sounds/545488/ | CC0 |
| 클랩 루프 | `loop-clap.ogg` | [Drumloop] 120 bpm edm clap loop 008 | waveplaySFX | 4.0초 (2마디) | https://freesound.org/people/waveplaySFX/sounds/237202/ | CC0 |
| 브레이크 | `loop-break.ogg` | Breakbeats_120BPM_1.wav | synxwtf | 8.0초 (4마디) | https://freesound.org/people/synxwtf/sounds/615772/ | CC0 |
| 디스코 피아노 | `loop-piano.ogg` | Piano Drum Loop Disco Organic Melodic #002 at 120 bpm | bassimat | 16.0초 (8마디) | https://freesound.org/people/bassimat/sounds/832693/ | CC0 |
| 브라스 리프 | `loop-brass.ogg` | SillyBrass 700.wav | visual | 8.0초 (4마디) | https://freesound.org/people/visual/sounds/321755/ | CC0 |
| 신스 아르프 | `loop-synth.ogg` | Happy Trance - Bass Chord Progression (Arp2) - 120Bpm | elaineaeris | 16.0초 (8마디) | https://freesound.org/people/elaineaeris/sounds/509466/ | CC0 |
| 보컬 루프 | `loop-vox.ogg` | Drk Vox Loop [120bpm] [D Minor] | deadrobotmusic | 8.0초 (4마디) | https://freesound.org/people/deadrobotmusic/sounds/703686/ | CC0 |

- **박자 정렬(위상 보정)**: 원본이 120 BPM 마디의 박자와 어긋나 있던 두 루프는 파일을 이어 붙인 단위로 **원형 회전**시켜 첫 박이 0초에 오도록 맞췄습니다 — `loop-tamb` −0.24초, `loop-brass` −0.42초 회전(길이·루프 이음새는 그대로 유지).
- **길이 보정**: 원본 디코딩 길이가 2ms 모자랐던 `loop-clap`/`loop-piano`는 끝에 무음 패딩을 붙여 정확히 4.000초 / 16.000초가 되도록 했습니다. 앱 내 `decodeAudioData` 결과 12개 모두 4.000 / 8.000 / 16.000초.
- **라우드니스**: 루프별 RMS 목표(−17.5 ~ −22 dBFS)로 정규화하고 `alimiter` 로 피크 −1 dBFS 부근을 넘지 않게 했습니다. 이음새에 2ms 페이드인 · 4ms 페이드아웃.

---

## 4. 기술 메모

- 오디오 엔진: 브라우저 내장 **Web Audio API** (외부 라이브러리 0개).
- **덱 체인**: `AudioBufferSourceNode → 3밴드 EQ(Low/Mid/High) → HP/LP 필터 → 채널 볼륨 → AnalyserNode → 등파워 크로스페이더 → 마스터`.
- **마스터 체인 (v1.3)**:
  - **덱·루프 버스**: `마스터 게인 → DynamicsCompressor 리미터(threshold −2dB · knee 6 · ratio 12 · attack 3ms · release 100ms, 룩어헤드 6.0 ms) → 소프트클립 안전단(WaveShaper 2x oversample, |x|≤0.68 통과·최대 0.88, 2.9 ms) → 최종 합산(sum)`. 루프 보드도 같은 버스를 그대로 씁니다(마디 정렬이라 지연 무관).
  - **단음 패드 직통 버스**: `패드별 캐시 Gain(트림) → padBus → sum` — 리미터·2x 안전단을 **거치지 않습니다**(v1.2 까지 패드 경로에 있던 6.0 + 2.9 = 8.91 ms 우회).
  - **최종단(0.0 ms)**: `sum → zlim(AudioWorklet 제로 레이턴시 리미터: 룩어헤드 없음 · threshold −1dB · knee 4 · ratio 20 · attack 1ms · release 100ms) → finalClip(WaveShaper oversample:'none', 0.0 ms, |x|≤0.68 통과·최대 0.88) → AnalyserNode → destination / MediaRecorder / WAV PCM 탭`. finalClip 은 oversample:'none' 이라 룩어헤드가 0샘플이고, 입력 |x|≥1 까지 모두 0.88(−1.1 dBFS) 이하로 눕혀 **풀 스트레스에서도 0dB 클리핑 0샘플**을 보장합니다. AudioWorklet 모듈을 못 쓰는 환경에선 `sum→finalClip` 직결로 자동 폴백합니다.
  - **스트레스 실측 (v1.3, 덱 2 + 루프 12 + 패드 연타 3.4초, 마스터 100%, 녹음 WAV)**: 피크 **−1.11 dBFS**(28835) · 클리핑 샘플 **0개** · RMS −8.6 dBFS · 크레스트 7.5 dB · 피크 근처(피크 −0.04 dB 이내) 샘플 비율 1.6% — v1.2(피크 −0.84 dBFS · 클리핑 0 · RMS −7.67 dB · 크레스트 6.83 dB)와 비슷한 음량·다이내믹을 유지하면서 0dB 클리핑은 0개입니다. 같은 조건에서 최종단을 WaveShaper 'none' 커브만으로 처리한 비교 실험(베이스라인)은 RMS −3.9 dB·크레스트 2.75 dB·피크 근처 샘플 38%로 납작하게 찌그러져, 실측으로 0 ms 리미터(zlim)를 채택했습니다.
- **단음 패드 입력 지연 실측 (v1.3, Chromium AudioWorklet 프로브, 16개 × 3회 중앙값, ms — 이벤트 디스패치 → 최종 출력 −42 dBFS 첫 파형)**:
  - 기본 패드 10개(킥·스네어·클랩·하이햇·오픈햇·크래시·베이스·신스찹·스냅·탬버린): v1.2 **8.91 ms(중앙값, 8.89–9.95)** → v1.3 **0.02 ms(0–0.27)**.
  - 전체 16개 v1.2 → v1.3: `kick` 8.93→0.05 · `snare` 8.91→0.02 · `clap` 8.91→0.02 · `hat` 8.89→0 · `openhat` 8.89→0 · `crash` 8.93→0.05 · `basshit` 9.95→0.07 · `stab` 8.89→0 · `snap` 8.89→0 · `tamb` 9.16→0.27 · `gclap` 12.13→2.22 · `heyf` 25.42→8.53 · `airhorn` 32.18→7.28 · `scratch` 27.44→12.54 · `hey` 19.18→4.29 · `riser` 10.14→1.25.
  - 같은 값을 `pointerdown`(마우스 합성)·`touchstart`(합성 TouchEvent)·Playwright `touchscreen.tap`(모바일 hasTouch 컨텍스트의 실제 터치 경로, 16개 × 3회 모두 1탭=1발음) 3가지 경로로 측정해 동일하게 나왔습니다(v1.2 는 touchstart 핸들러가 없어 pointerdown으로만 측정).
  - `AudioContext.baseLatency` 10 ms · `outputLatency` 32 ms (헤드리스 Chromium 데스크톱 GPU/오디오 스택 기준). 실제 안드로이드 폰에서는 OS·블루투스/유선 출력 경로의 물리 지연이 보통 20–50 ms 더해지므로, 앱 내부 지연(0.0 ms)과 합쳐도 손가락→귀 체감 지연은 기기 오디오 출력 지연이 지배합니다.
- **v1.2 실험 기록 (참고)**: v1.2 에서 패드만 리미터를 우회해 2x 안전단으로 직결해 보았지만, 풀 스트레스에서 리미터를 안 거친 패드 합이 2x 오버샘플 안전단을 과포화시켜 0dB 클리핑 샘플(71~83개)이 생겨 되돌렸습니다. v1.3 은 그 문제를 0 ms 'none' 커브 + 0 ms AudioWorklet 리미터로 해결했습니다.
- **조그 휠 스크래치 엔진 (v1.1)**: 트랙 로드 직후 **역재생 버퍼**를 미리 만들어 두고, 스크래치 중 손가락 각도 변화(`atan2` delta, 중심 30% 데드존)로 속도를 구한 뒤 **1차 저역통과(관성)**로 부드럽게 따라가게 합니다. 정/역방향이 바뀔 때는 정방향 버퍼 소스와 역방향 버퍼 소스를 12ms 크로스페이드로 교체해 딸깍임이 없고, 놓으면 놓은 순간의 속도에서 원래 재생 속도로 지수(e⁻) 복귀합니다. 소리는 스크래치 전용 버스(28Hz HP → 2.8kHz presence +2.5dB → 6.5kHz air +1.5dB)를 거쳐 덱 EQ 체인으로 들어갑니다. 테두리 22% 바깥은 **피치 벤드**로, 벤드 값은 목표값으로 스프링 보간되고 놓으면 0으로 되돌아옵니다.
- 레벨 미터는 `AnalyserNode.getFloatTimeDomainData()` 의 실제 RMS 실측값(난수 아님).
- 믹스 녹음: `MediaRecorder`(WebM/Opus) + `ScriptProcessorNode`로 받은 원음 PCM을 16비트 WAV로 직접 인코딩. (둘 다 브라우저 안에서 로컬 처리)
- 내장 음원 총 용량: 약 **5.0 MB / 32개 파일** (트랙 4곡 + 원샷 16개 + 루프 12개).
- 전체 파일 검증: `file`/`ffprobe` + Chromium `decodeAudioData` 디코딩 성공 확인 완료(v1.3은 음원 파일 변경 없음 — 원샷 16개 · 루프 12개 · 트랙 4곡 모두 v1.2와 바이트 동일).
