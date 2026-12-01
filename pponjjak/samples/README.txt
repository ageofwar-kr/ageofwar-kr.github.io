뽕짝연주단 v1.0 — 악기 샘플 출처 (모두 실제 녹음 · 44.1kHz mp3)

전자오르간 · 아코디언 · 일렉트릭 기타 · 베이스 기타 · 스트링스 · 하모니카 · 해금
    MusyngKite 사운드폰트 (gleitz/midi-js-soundfonts) — 실제 악기 녹음을 음별로 잘라 둔 mp3
    (해금은 민속 바이올린 'fiddle' 음색을 사용)
태평소 — 오보에 실제 녹음(MusyngKite). 태평소와 가장 가까운 더블리드 숌 계열 음색.
색소폰 · 트럼펫 · 트롬본 · 클라리넷 · 플루트 · 피아노 · 합창(추임새)
    그랜드 오케스트라에서 검증한 실제 오케스트라 녹음
    (FreePats Tenor Saxophone CC0 1.0 · VSCO 2 CE CC0 1.0 · Philharmonia CC BY-SA 3.0 · MusyngKite)
드럼(킥·스네어·톰) · 심벌 · 탬버린 · 카우벨 · 콩가 · 고고벨 · 공 · 베이스드럼
    VSCO 2 Community Edition (CC0 1.0) — Versilian Studios / Sam Gossner, Simon Dalzell
    https://github.com/sgossner/VSCO-2-CE
박수 — Wikimedia Commons "Clapping hurray (cropped)" (CC BY-SA)
캐스터네츠 — Wikimedia Commons "Castañuelas" (CC BY-SA)
국악 타악기(꽹과리·장구·북) — VSCO 2 CE의 금속 타악(고고벨·공)과 에스닉 콩고/베이스드럼 녹음을
    꽹과리·장구·북의 타격 음색에 맞춰 매핑했다. (실제 국악기 단독 녹음은 공개 라이선스로
    구하기 어려워, 같은 계열의 실제 타악 녹음을 사용하고 음높이·길이를 다듬었다)

루프 지점(ls·le)
    지속 악기는 지속 코어 안에서 파형 주기 정수배 길이의 루프 구간을 찾아 samples.js에 기록했다.
    감쇠 꼬리·무음은 루프에 들어가지 않으므로 긴 음에서도 '뿌우거림'이 생기지 않는다.
    (분석: pponjjak-build/analyze_loops.py · 타악기 빌드: build_perc.py)
