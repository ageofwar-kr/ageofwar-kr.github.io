그랜드 오케스트라 v1.6 — 악기 샘플 출처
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
· flute      (v1.6 교체) FluidR3_GM 사운드폰트 flute — 반음 단위 A3~D#6, RMS 균등화
             (이전 VSCO2 Woodwinds/Flute/susvib 는 고음이 유난히 크고 얇아 리코더처럼 들려 교체)
· oboe       Woodwinds/Oboe/Sus
· clarinet   Woodwinds/Clarinet/susLong
· trumpet    Brass/Trumpet/sus
· horn       Brass/F Horn/sus
· harp       (v1.6 교체) FluidR3_GM 사운드폰트 orchestral_harp — 반음 단위 C3~C6
             (이전 VSCO2 KSHarp 는 짧고 딱딱한 플럭이라 장난감 기타처럼 들려 교체)
· piano      Keys/Upright Piano (dyn2)
· timpani    Percussion/Timpani (Timpani2~5)

special/ (고무 닭·냄비 뚜껑·트라이앵글)은 v1.2의 병맛 단발 샘플을 그대로 씁니다.

변환 스크립트: tools/build_vsco.py (현악·관악·타악), tools/build_fl_hp.py (플루트·하프 v1.6)
사운드폰트 출처: https://gleitz.github.io/midi-js-soundfonts/ (FluidR3_GM, 무료 배포)
