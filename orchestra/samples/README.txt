그랜드 오케스트라 v2.2 — 악기 샘플 출처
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

v2.2 신규 5악기
· bassoon   VSCO 2 Woodwinds/Bassoon/sus (지속음, 크로스페이드 루프)
· snare     VSCO 1 Percussion/drums/snare/drum1 — ppp·pp·mp·f·ff 5단계 단발 (MIDI 60~64)
· saxophone FluidR3_GM tenor_sax (지속음, 루프) — gleitz/midi-js-soundfonts
· trombone  FluidR3_GM trombone (지속음, 루프) — 텐어 트롬본 원음역(Bb2~A4)
· celesta   FluidR3_GM celesta (자연 감쇠 단발, 잔향 유지)
  생성 스크립트: tools/build_v22.py

special/ (고무 닭·냄비 뚜껑·트라이앵글)은 v1.2의 병맛 단발 샘플을 그대로 씁니다.

변환 스크립트: tools/build_vsco.py (원본 저장소에서 필요한 음만 내려받아 생성)
