#!/bin/bash
# 조회 웹앱 부하 테스트 (macOS 터미널에서 실행)
#   사용법: bash load_test.sh "조회용_웹앱_주소(.../exec)" [인원=100] [분=3]
#   1단계: 인원 수만큼 동시에 화면을 엽니다(행사 링크를 단톡방에 뿌린 직후 상황).
#   2단계: 각자 10~15초마다 상태를 확인합니다(실제 조회 화면과 같은 간격).
URL="$1"; N="${2:-100}"; MIN="${3:-3}"
[ -z "$URL" ] && { echo '사용법: bash load_test.sh "https://script.google.com/macros/s/.../exec" 100 3'; exit 1; }
OUT=$(mktemp -d); echo "결과 임시 폴더: $OUT"
echo "1단계: $N명 동시 접속(화면 열기)…"
for i in $(seq "$N"); do
  ( curl -s -L -o /dev/null -w "%{http_code} %{time_total}\n" --max-time 60 "$URL" >> "$OUT/open.txt" ) &
done; wait
echo "2단계: $N명이 ${MIN}분 동안 10~15초마다 확인…"
END=$(( $(date +%s) + MIN*60 ))
for i in $(seq "$N"); do
  ( sleep $(( RANDOM % 10 ))
    while [ "$(date +%s)" -lt "$END" ]; do
      curl -s -L -o /dev/null -w "%{http_code} %{time_total}\n" --max-time 30 "$URL?api=status" >> "$OUT/poll.txt"
      sleep $(( 10 + RANDOM % 6 ))
    done ) &
done; wait
report() {
  sort -k2 -n "$1" | awk -v name="$2" '{c[$1]++; t[NR]=$2; s+=$2} END{
    printf "\n[%s] 요청 %d건\n", name, NR; for(k in c) printf "  HTTP %s: %d건\n", k, c[k];
    printf "  평균 %.2f초 / 중간값 %.2f초 / 95%% %.2f초 / 최대 %.2f초\n", s/NR, t[int(NR*0.5)+1], t[int(NR*0.95)+1], t[NR] }'
}
report "$OUT/open.txt" "화면 열기"
report "$OUT/poll.txt" "상태 확인(10~15초마다)"
echo
echo "판단 기준: HTTP 200이 전부이고, 상태 확인 95%가 3초 이하이면 행사 당일 문제없습니다."
echo "429나 500이 섞이면 결과를 알려주세요(갱신 간격을 늘리는 등 조정합니다)."
