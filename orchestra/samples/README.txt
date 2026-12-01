그랜드 오케스트라 v2.4 — 악기 샘플 출처
========================================

이 폴더의 mp3 샘플은 VSCO 2 Community Edition (CC0 1.0) 원본 wav를
게임용으로 트림·정규화·모노 mp3(96kbps, v2.3 이후 5악기는 160kbps)로 변환한 것입니다.

· 원본 라이브러리: VSCO 2: Community Edition
  https://versilian-studios.com/vsco-community/
  https://github.com/sgossner/VSCO-2-CE  (SFZ 브랜치)
· 녹음: Sam Gossner (Versilian Studios), Simon Dalzell (Ivy Audio)
· 샘플 컷: Elan Hickler / Soundemote
· 라이선스: Creative Commons Zero (CC0 1.0) — 저작자 표시 없이 자유 사용 가능
  (예의상 위 출처를 함께 적어 둡니다)

악기별 원본
· violin     Strings/Violin Section/susVib  (현악 섹션, 비브라토)
· cello      Strings/Cello Section/susvib
· contrabass Strings/Solo Contrabass/SusVib
· flute      Woodwinds/Flute/susvib
· oboe       Woodwinds/Oboe/Sus
· clarinet   Woodwinds/Clarinet/susLong
· trumpet    Brass/Trumpet/sus
· horn       Brass/F Horn/sus
· harp       Strings/Harp (KSHarp)
· piano      Keys/Upright Piano (dyn2)
· timpani    Percussion/Timpani (Timpani2~5)

v2.3 고음질 교체 5악기 (v2.2에서 FluidR3_GM·VSCO 1으로 임시 구성했던 5종)
· 바순     Sonatina Symphonic Orchestra — Samples/Bassoon/bassoon-<음>.wav  (지속음, 크로스페이드 루프)
· 트롬본   Sonatina Symphonic Orchestra — Samples/Tenor Trombone/tenor_trombone-<음>.wav
· 첼레스타 Sonatina Symphonic Orchestra — Samples/Celeste/celeste-<음>-hard.flac (자연 감쇠 단발)
· 색소폰   FreePats Tenor Saxophone 2020-07-17 — v3(센) 레이어 FLAC (지속음, 루프)
· 스네어   Philharmonia Orchestra Sound Samples — Percussion/snare drum (mezzo-forte·forte·fortissimo
           with-snares 실제 녹음을 ppp~ff 5단계로 확장)
  생성 스크립트: tools/build_v24_sustain.py  (모노 44.1kHz · 160kbps mp3)

v2.4 — 바순·트롬본 '뿌우거림' 수정
· 원인: 원본 녹음은 2.4~3.0초 길이로 뒤쪽 0.5~0.7초가 무음까지 감쇠하는데, v2.3은 앞부분부터
  그대로 이어 붙여 2.4초마다 음량이 0.001~0.02까지 꺼졌다가 어택(0.14)으로 다시 치솟았다.
  게임의 루프 지점(1.45~3.19s)이 그 구간을 가로질러 긴 음마다 "뿌우- 뿌우-" 울렁였다.
· 수정: 앞 어택(0~0.25s) 뒤 ~ 감쇠 시작 전의 '지속 코어'만 골라, 길이를 기본주파수 주기의
  정수배(위상 정렬)로 맞춰 선형 크로스페이드로 5.2초까지 잇는다. 감쇠 꼬리·무음은 쓰지 않는다.
  samples.js 의 ls·le 도 같은 주기 경계에서 잡아 루프 이음매가 위상·음량 모두 이어진다.
· 검증: 디코드 후 0.2초 RMS 엔벨로프에서 중간 급락(min<max*0.45) 0/25건,
  브라우저 렌더(loopStart/loopEnd) 이음매 점프가 자연 파형 범위(비율 ≤1.04) 0/25건.

  라이선스
  · Sonatina Symphonic Orchestra — CC Sampling Plus 1.0 (Mattias Westlund / Peter Eastman,
    원출처 Philharmonia Orchestra · University of Iowa MIS 등)  https://github.com/peastman/sso
  · FreePats Tenor Saxophone — CC0 1.0 (Versilian Community Sample Library 발췌, roberto@zenvoid.org 편집)
    https://freepats.zenvoid.org/Reed/saxophone.html
  · Philharmonia Orchestra Sound Samples — CC BY-SA 3.0 (Philharmonia Orchestra)
    https://philharmonia.co.uk/resources/sound-samples/

special/ (고무 닭·냄비 뚜껑·트라이앵글)은 v1.2의 병맛 단발 샘플을 그대로 씁니다.

변환 스크립트: tools/build_vsco.py (원본 저장소에서 필요한 음만 내려받아 생성)
