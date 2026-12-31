/**
 * [행사장 조회용] script.google.com 에서 '새 프로젝트'로 만들어 붙여 넣습니다. (운영시트와 별도 프로젝트)
 * 파일: Code.gs(이 파일) + App.html
 * 배포: 웹 앱 / 실행: "나" / 액세스: "모든 사용자"  → 로그인 없이 열리고, 쓰기 기능이 없습니다.
 * 응답에는 이름·수여순서·부문·조·현장상태·좌석 정보만 담깁니다. (기관명·사전응답·생년월일·연락처·주소 제외)
 */
const SHEET_ID = '<SPREADSHEET_ID>';   // 운영시트 ID
const SHEET = '전체명단', LAYOUT = '좌석배치';
const CODE = { '참석': 'A', '미도착': 'N', '불참': 'X' };

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.api === 'status') {   // 부하 테스트·점검용 JSON
    return ContentService.createTextOutput(JSON.stringify(getStatus(p.v || ''))).setMimeType(ContentService.MimeType.JSON);
  }
  const t = HtmlService.createTemplateFromFile('App');
  t.mode = 'view';
  t.boot = bootJson_();
  return t.evaluate().setTitle('참석·좌석 안내 · 노원구의회 표창수여식')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function book_() { return SpreadsheetApp.openById(SHEET_ID); }
function guard_() {}
function rosterRow_(r) {
  return [Number(r[0]), String(r[1]).trim(), String(r[2]), String(r[3]), String(r[6] || ''),
          r[8] === '' ? '' : Number(r[8]), String(r[9] || ''), String(r[10] || ''), String(r[4] || '')];
}

function hash_(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'HH:mm:ss'); }

/** 3초 캐시 스냅샷: 많은 사람이 동시에 열어도 시트는 3초에 한 번 정도만 읽습니다 */
function snap_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('snap');
  if (c) return JSON.parse(c);
  // 캐시가 비는 순간 여러 요청이 한꺼번에 시트를 읽지 않도록: 한 요청만 읽고, 나머지는 직전 값(최대 60초)을 받음
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(0)) {
    const stale = cache.get('snap_last');
    if (stale) return JSON.parse(stale);
    lock.waitLock(10000);
  }
  try {
    const again = cache.get('snap');
    if (again) return JSON.parse(again);
    return readSnap_(cache);
  } finally { lock.releaseLock(); }
}
function readSnap_(cache) {
  const sh = book_().getSheetByName(SHEET);
  const n = sh.getLastRow() - 1;
  const w = Math.min(15, sh.getMaxColumns());
  const vals = n > 0 ? sh.getRange(2, 1, n, w).getValues() : [];
  const rows = vals.filter(function (r) { return r[0] !== '' && r[0] !== null && String(r[1]).trim(); })
    .sort(function (a, b) { return Number(a[0]) - Number(b[0]); });
  const roster = rows.map(rosterRow_);
  const status = rows.map(function (r) { return CODE[String(r[11]).trim()] || 'N'; }).join('');
  const extra = {};   // 현장 배정: 수여순서 → [예비석 ID]
  rows.forEach(function (r) { const rs = String(r[14] || ''); if (rs) extra[Number(r[0])] = [rs]; });
  const rj = JSON.stringify(roster);
  const s = { rv: hash_(rj), sv: hash_(status + JSON.stringify(extra)), status: status, extra: extra };
  cache.put('roster_' + s.rv, rj, 600);
  const sj = JSON.stringify(s);
  cache.put('snap', sj, 3);
  cache.put('snap_last', sj, 60);
  return s;
}

function layout_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('layout');
  if (c) return JSON.parse(c);
  const sh = book_().getSheetByName(LAYOUT);
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().map(function (r) {
    return [String(r[0]), Number(r[1]), r[2] === '' ? '' : Number(r[2]), String(r[3]), String(r[4] || ''), String(r[5]).toUpperCase()];
  });
  cache.put('layout', JSON.stringify(vals), 3600);
  return vals;
}

/** 처음 열 때 한 번: 명단 + 배치도 + 상태 */
function getBoot() {
  guard_();
  const cache = CacheService.getScriptCache();
  let s = snap_();
  let rj = cache.get('roster_' + s.rv);
  if (!rj) { cache.remove('snap'); s = snap_(); rj = cache.get('roster_' + s.rv); }
  if (!rj) throw new Error('명단을 불러오지 못했습니다. 잠시 후 새로고침하세요.');
  return { roster: JSON.parse(rj), layout: layout_(), rv: s.rv, sv: s.sv, status: s.status, extra: s.extra, now: now_() };
}

/** 첫 화면에 명단·배치도를 함께 담아 보내기(접속 순간 요청 수를 절반으로) */
function bootJson_() {
  try { return JSON.stringify(getBoot()).replace(/</g, '\\u003c'); } catch (e) { return 'null'; }
}

/** 주기 갱신: 상태가 그대로면 아주 작은 응답만 보냄 */
function getStatus(sv) {
  guard_();
  const s = snap_();
  if (sv && sv === s.sv) return { same: true, rv: s.rv, now: now_() };
  return { rv: s.rv, sv: s.sv, status: s.status, extra: s.extra, now: now_() };
}



function clearCache() {
  CacheService.getScriptCache().removeAll(['layout', 'snap', 'snap_last']);
}