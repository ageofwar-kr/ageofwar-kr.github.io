# DRAKA DJ v1.0 — 음원 출처 · 라이선스 (SOURCES)

DRAKA DJ의 모든 내장 음원은 **합성 오실레이터 비프음 없이 실제 녹음된 음원**만 사용했고,
전부 **CC0 1.0 (Creative Commons Zero · 퍼블릭 도메인 헌정)** 또는 이에 준하는 자유 라이선스입니다.
CC0는 표시 의무가 없지만, 원작자에게 예우를 표하기 위해 아래에 출처를 기록합니다.

- 편집: 모든 파일은 `ffmpeg` 로 트림 · 페이드 · 라우드니스 정규화 후 MP3(128k) 또는 OGG Vorbis(루프 패드)로 인코딩했습니다.
- 내 음악 파일 업로드(MP3/WAV/OGG/M4A)는 브라우저 안에서만 디코딩되며 어디에도 업로드/전송되지 않습니다.
- 라이선스 링크: CC0 1.0 — https://creativecommons.org/publicdomain/zero/1.0/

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

## 2. 런치패드 원샷 12개 (`audio/pad-*.mp3`)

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
| 4행 · 에어혼 | `pad-airhorn.mp3` | Industrial Air Horn | mcpable | https://freesound.org/people/mcpable/sounds/131930/ | CC0 |
| 4행 · 스크래치 | `pad-scratch.mp3` | Scratch Sample | templeofhades | https://freesound.org/people/templeofhades/sounds/151822/ | CC0 |
| 4행 · 헤이! | `pad-hey.mp3` | HEY VERY LOW 4 | metrostock99 | https://freesound.org/people/metrostock99/sounds/345083/ | CC0 |
| 4행 · 라이저 | `pad-riser.mp3` | Riser sound effect short | syntheffects | https://freesound.org/people/syntheffects/sounds/685256/ | CC0 |

- 편집: 앞뒤 무음 트림, 피크 −1~−2 dBFS 정규화, 끝부분 15~150 ms 페이드아웃.

## 3. 런치패드 루프 4개 (`audio/loop-*.ogg`)

모두 **120 BPM · 정확히 2마디 또는 4마디** 길이로 맞춰진 Freesound CC0 루프입니다.
앱에서는 재생 중인 덱 템포(±)에 맞춰 재생 속도가 자동으로 따라갑니다(`템포 싱크`).

| 패드 | 파일 | 샘플 제목 | 원작자 | 길이 | Freesound | 라이선스 |
|---|---|---|---|---|---|---|
| 3행 · 드럼 루프 | `loop-drums.ogg` | House loops 010 short version with drums 120 bpm | josefpres | 8.0초 (4마디) | https://freesound.org/people/josefpres/sounds/564372/ | CC0 |
| 3행 · 킥 루프 | `loop-kick.ogg` | Matt's House Kick Drum 120 BPM | Mattc90 | 8.0초 (4마디) | https://freesound.org/people/Mattc90/sounds/220866/ | CC0 |
| 3행 · 베이스 루프 | `loop-bass.ogg` | 01 Disco bass loop 120 bpm | josefpres | 4.0초 (2마디) | https://freesound.org/people/josefpres/sounds/483402/ | CC0 |
| 3행 · 펑크 기타 | `loop-guitar.ogg` | Disco guitar loop 120 bpm | josefpres | 8.0초 (4마디) | https://freesound.org/people/josefpres/sounds/483494/ | CC0 |

- 이음새(seam)에서 끊김 없이 반복되도록 OGG Vorbis로 인코딩했고, Web Audio 디코딩 길이가 정확히 4.000초 / 8.000초임을 확인했습니다.

---

## 4. 기술 메모

- 오디오 엔진: 브라우저 내장 **Web Audio API** (외부 라이브러리 0개). 덱 = `AudioBufferSourceNode → 3밴드 EQ(Low/Mid/High) → HP/LP 필터 → 채널 볼륨 → AnalyserNode → 등파워 크로스페이더 → 마스터`.
- 레벨 미터는 `AnalyserNode.getFloatTimeDomainData()` 의 실제 RMS 실측값(난수 아님).
- 믹스 녹음: `MediaRecorder`(WebM/Opus) + `ScriptProcessorNode`로 받은 원음 PCM을 16비트 WAV로 직접 인코딩. (둘 다 브라우저 안에서 로컬 처리)
- 내장 음원 총 용량: 약 **3.7 MB** (트랙 4곡 + 패드 16개).
- 전체 파일 검증: `file` 명령 + Chromium `decodeAudioData` 디코딩 성공 확인 완료.
