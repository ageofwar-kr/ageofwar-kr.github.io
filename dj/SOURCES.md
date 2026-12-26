# DRAKA DJ v1.1 — 음원 출처 · 라이선스 (SOURCES)

DRAKA DJ의 모든 내장 음원은 **합성 오실레이터 비프음 없이 실제 녹음된 음원**만 사용했고,
전부 **CC0 1.0 (Creative Commons Zero · 퍼블릭 도메인 헌정)** 또는 이에 준하는 자유 라이선스입니다.
CC0는 표시 의무가 없지만, 원작자에게 예우를 표하기 위해 아래에 출처를 기록합니다.

- 편집: 모든 파일은 `ffmpeg` 로 트림 · 페이드 · 라우드니스 정규화 후 MP3(128k) 또는 OGG Vorbis(루프 패드, q5)로 인코딩했습니다.
- 내 음악 파일 업로드(MP3/WAV/OGG/M4A)는 브라우저 안에서만 디코딩되며 어디에도 업로드/전송되지 않습니다.
- 라이선스 링크: CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/
- **v1.1 변경**: 새 원샷 4종(스냅 · 탬버린 · 단체박수 · **헤이!(여)**) 추가, `스크래치` 원샷을 더 깔끔한 턴테이블 스크래치로 교체, 루프 8종 추가(총 12종). 기존 파일은 손대지 않았습니다.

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
| **3행 · 헤이!(여) (신규)** | `pad-hey-f.mp3` | japanese - hey2.wav (여성 보이스 "헤이!" 테이크) | Reitanna | https://freesound.org/people/Reitanna/sounds/235020/ | CC0 |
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
- **마스터 체인 (v1.1)**: `마스터 게인 → DynamicsCompressor 리미터(threshold −2dB · knee 6 · ratio 12 · attack 3ms · release 100ms) → 소프트클립 안전단(WaveShaper 2x oversample, |x|≤0.68 통과·최대 0.88) → AnalyserNode → destination / MediaRecorder / WAV PCM 탭`. 리미터와 안전단은 destination 뿐 아니라 녹음 탭(WebM·WAV) 직전에도 같은 출력을 흘려보내므로, 덱 2개 + 루프 12개 + 패드 연타를 동시에 터뜨려도 0dB 클리핑이 생기지 않습니다(실측: 스트레스 WAV 피크 약 −0.8 dBFS, 클리핑 샘플 0개).
- **조그 휠 스크래치 엔진 (v1.1)**: 트랙 로드 직후 **역재생 버퍼**를 미리 만들어 두고, 스크래치 중 손가락 각도 변화(`atan2` delta, 중심 30% 데드존)로 속도를 구한 뒤 **1차 저역통과(관성)**로 부드럽게 따라가게 합니다. 정/역방향이 바뀔 때는 정방향 버퍼 소스와 역방향 버퍼 소스를 12ms 크로스페이드로 교체해 딸깍임이 없고, 놓으면 놓은 순간의 속도에서 원래 재생 속도로 지수(e⁻) 복귀합니다. 소리는 스크래치 전용 버스(28Hz HP → 2.8kHz presence +2.5dB → 6.5kHz air +1.5dB)를 거쳐 덱 EQ 체인으로 들어갑니다. 테두리 22% 바깥은 **피치 벤드**로, 벤드 값은 목표값으로 스프링 보간되고 놓으면 0으로 되돌아옵니다.
- 레벨 미터는 `AnalyserNode.getFloatTimeDomainData()` 의 실제 RMS 실측값(난수 아님).
- 믹스 녹음: `MediaRecorder`(WebM/Opus) + `ScriptProcessorNode`로 받은 원음 PCM을 16비트 WAV로 직접 인코딩. (둘 다 브라우저 안에서 로컬 처리)
- 내장 음원 총 용량: 약 **5.0 MB / 32개 파일** (트랙 4곡 + 원샷 16개 + 루프 12개).
- 전체 파일 검증: `file`/`ffprobe` + Chromium `decodeAudioData` 디코딩 성공 확인 완료(v1.1 신규 원샷 5개 · 신규 루프 8개 포함).
