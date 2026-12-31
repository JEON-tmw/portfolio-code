/**
 * 예비석 계산 (접수대 프로젝트에 'Reserve.gs'로 추가)
 * 원본 배치도 규칙: 사전 불참이 2명 이상인 조는 조 좌석이 끝난 바로 다음 예비석 최대 2석이 그 조의 예비석.
 * 나머지(동선용·마지막 열 잔여)는 공용 예비석.
 * 좌석은 각 열 오른쪽 끝 → 왼쪽 끝, 앞 열 → 뒤 열 순서로 읽습니다.
 */
function planReserves_(people, layout) {
  var bySeat = {}, absent = {};
  people.forEach(function (p) { if (p.seat) bySeat[p.seat] = p; else absent[p.g] = (absent[p.g] || 0) + 1; });
  var rows = [], cells = {};
  layout.forEach(function (c) { if (!cells[c[0]]) { cells[c[0]] = []; rows.push(c[0]); } cells[c[0]].push(c); });
  rows.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
  var list = [], prev = null, run = 0;
  rows.forEach(function (r) {
    cells[r].slice().sort(function (a, b) { return b[1] - a[1]; }).forEach(function (c) {
      if (c[3] === 'seat') { var p = bySeat[c[2]]; if (p) prev = { g: p.g, d: p.d }; run = 0; }
      else if (c[3] === 'reserve') {
        run++;
        var own = prev && (absent[prev.g] || 0) >= 2 && run <= 2 ? prev : null;
        list.push({ id: r + '-' + c[1], row: r, col: c[1], side: c[1] < 12 ? '왼쪽' : '오른쪽',
                    aisle: c[1] < 12 ? 12 - c[1] : c[1] - 12, g: own ? own.g : '공용', d: own ? own.d : '', seq: list.length });
      }
    });
  });
  return list;
}
function teamNo_(g) { return g === '감사' ? -2 : g === '유공' ? -1 : (parseInt(g, 10) || 99); }

/** 추천 순서: 같은 조 → 같은 부문의 가까운 조 → 공용 → (그래도 없으면) 다른 부문 */
function reserveCandidates_(p, people, layout) {
  var used = {};
  people.forEach(function (x) { if (x.rs && x.o !== p.o) used[x.rs] = true; });
  return planReserves_(people, layout).filter(function (r) { return !used[r.id]; })
    .map(function (r) {
      var score = r.g === p.g ? 0
        : (r.d === p.d ? 100 + Math.abs(teamNo_(r.g) - teamNo_(p.g)) : (r.g === '공용' ? 1000 : 5000));
      r.score = score;
      r.kind = r.g === p.g ? '같은 조 예비석' : r.d === p.d ? '같은 부문(' + r.g + ') 예비석' : r.g === '공용' ? '공용 예비석' : r.g + ' 예비석(다른 부문)';
      r.label = r.row + ' ' + r.side + ' 예비석 · 통로에서 ' + r.aisle + '번째';
      return r;
    })
    .sort(function (a, b) { return a.score - b.score || a.seq - b.seq; });
}
