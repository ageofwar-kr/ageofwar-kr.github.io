그랜드 오케스트라 v2.3 — 악기 샘플 출처
========================================

이 폴더의 mp3 샘플은 VSCO 2 Community Edition (CC0 1.0) 원본 wav를
게임용으로 트림·정규화·모노 96kbps mp3로 변환한 것입니다.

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
  생성 스크립트: tools/build_v23_hq.py  (모노 44.1kHz · 160kbps mp3)

  라이선스
  · Sonatina Symphonic Orchestra — CC Sampling Plus 1.0 (Mattias Westlund / Peter Eastman,
    원출처 Philharmonia Orchestra · University of Iowa MIS 등)  https://github.com/peastman/sso
  · FreePats Tenor Saxophone — CC0 1.0 (Versilian Community Sample Library 발췌, roberto@zenvoid.org 편집)
    https://freepats.zenvoid.org/Reed/saxophone.html
  · Philharmonia Orchestra Sound Samples — CC BY-SA 3.0 (Philharmonia Orchestra)
    https://philharmonia.co.uk/resources/sound-samples/

special/ (고무 닭·냄비 뚜껑·트라이앵글)은 v1.2의 병맛 단발 샘플을 그대로 씁니다.

변환 스크립트: tools/build_vsco.py (원본 저장소에서 필요한 음만 내려받아 생성)
