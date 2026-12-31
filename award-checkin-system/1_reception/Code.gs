/**
 * [접수대용] 운영시트 → 확장 프로그램 → Apps Script 에 붙여 넣습니다.
 * 파일: Code.gs(이 파일) + App.html (조회용과 같은 파일)
 * 배포: 웹 앱 / 실행: "웹 앱에 액세스하는 사용자" / 액세스: "Google 계정이 있는 모든 사용자"
 * 서버에서 '설정' 탭에 등록된 계정(+시트 소유자)인지 확인한 뒤에만 읽기·저장을 허용합니다.
 */
const SHEET = '전체명단', LAYOUT = '좌석배치', CONFIG = '설정';
const CODE = { '참석': 'A', '미도착': 'N', '불참': 'X' };
const STATES = ['참석', '미도착', '불참'];
const DIVS = ['감사패', '집행부 유공직원', '유관기관', '지역봉사', '지방자치', '청년도약', '모범구민'];
const COL_ORDER = 1, COL_STATE = 12, NCOL = 15;   // A 수여순서, E 동, L 현장상태, M 변경시각, N 변경자, O 현장배정석(예비석)

function onOpen() {
  SpreadsheetApp.getUi().createMenu('행사 도구')
    .addItem('① 초기 설정 (처음 한 번)', 'setup')
    .addItem('부문별 보기 다시 만들기', 'buildViews')
    .addToUi();
}

/** 처음 한 번: 시트 ID 저장, 현장상태 드롭다운, 부문별 보기 탭 */
function setup() {
  const ss = SpreadsheetApp.getActive();
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  const sh = ss.getSheetByName(SHEET);
  ensureCols_(sh);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATES, true).setAllowInvalid(false).build();
  sh.getRange(2, COL_STATE, sh.getMaxRows() - 1, 1).setDataValidation(rule);
  buildViews();
  SpreadsheetApp.getUi().alert('초기 설정 완료. 이제 [배포 → 새 배포]로 웹 앱을 배포하세요.');
}

/** 부문별 보기 7개 + 현황 (전체명단을 수식으로 보여주므로 직접 고치지 않습니다) */
function buildViews() {
  const ss = SpreadsheetApp.getActive();
  DIVS.forEach(function (d) {
    const name = '보기_' + d.replace('집행부 ', '');
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clear();
    sh.getRange('A1').setFormula('=QUERY(\'' + SHEET + '\'!A:O,"select * where C = \'' + d + '\' order by A",1)');
    sh.setFrozenRows(1);
  });
  const st = ss.getSheetByName('보기_현황') || ss.insertSheet('보기_현황');
  st.clear();
  st.getRange('A1').setValue('부문별 현장상태');
  st.getRange('A2').setFormula('=QUERY(\'' + SHEET + '\'!A:O,"select C, count(A) where A is not null group by C pivot L",1)');
  st.getRange('A12').setValue('조별 현장상태');
  st.getRange('A13').setFormula('=QUERY(\'' + SHEET + '\'!A:O,"select D, count(A) where A is not null group by D pivot L",1)');
}

/** 시트를 손으로 고치면 화면 캐시를 비웁니다 */
function onEdit(e) { try { CacheService.getScriptCache().removeAll(['snap', 'snap_last']); } catch (err) {} }

function doGet(e) {
  const email = email_();
  if (!allowed_(email)) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:sans-serif;padding:32px;line-height:1.6;max-width:560px">' +
      '<h2>접수대 권한이 없는 계정입니다</h2><p>현재 계정: <b>' + (email || '확인 불가') + '</b></p>' +
      '<p>운영시트 <b>설정</b> 탭 A열에 이 계정을 적고, 운영시트를 이 계정과 <b>편집자</b>로 공유한 뒤 새로고침하세요.</p></div>')
      .setTitle('접수대 권한 없음');
  }
  const t = HtmlService.createTemplateFromFile('App');
  t.mode = 'desk';
  t.boot = bootJson_();
  return t.evaluate().setTitle('접수대 · 노원구의회 표창수여식')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function book_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('초기 설정이 필요합니다. 운영시트 메뉴 [행사 도구 → 초기 설정]을 먼저 실행하세요.');
  return SpreadsheetApp.openById(id);
}
function email_() { return (Session.getActiveUser().getEmail() || '').toLowerCase(); }
function allowed_(email) {
  if (!email) return false;
  const cache = CacheService.getScriptCache();
  let list = cache.get('allow');
  if (!list) {
    const ss = book_();
    const sh = ss.getSheetByName(CONFIG);
    const vals = sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues() : [];
    const arr = vals.map(function (r) { return String(r[0]).trim().toLowerCase(); }).filter(String);
    try { arr.push(ss.getOwner().getEmail().toLowerCase()); } catch (err) {}
    list = JSON.stringify(arr);
    cache.put('allow', list, 60);
  }
  return JSON.parse(list).indexOf(email) >= 0;
}
function guard_() { if (!allowed_(email_())) throw new Error('접수대 권한이 없는 계정입니다.'); }
function rosterRow_(r) {   // 접수대는 기관명·사전응답까지
  return [Number(r[0]), String(r[1]).trim(), String(r[2]), String(r[3]), String(r[6] || ''),
          r[8] === '' ? '' : Number(r[8]), String(r[9] || ''), String(r[10] || ''), String(r[4] || ''), String(r[5] || ''), String(r[7] || '')];
}

function ensureCols_(sh) {
  if (sh.getMaxColumns() < NCOL) sh.insertColumnsAfter(sh.getMaxColumns(), NCOL - sh.getMaxColumns());
  if (!sh.getRange(1, NCOL).getValue()) sh.getRange(1, NCOL).setValue('현장배정석').setFontWeight('bold');
}

/** 전체명단을 사람 목록으로 (예비석 계산용) */
function people_(sh) {
  ensureCols_(sh);
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, NCOL).getValues();
  return vals.map(function (r, i) {
    return { row: i + 2, o: Number(r[0]), n: String(r[1]).trim(), d: String(r[2]), g: String(r[3]),
             seat: r[8] === '' ? 0 : Number(r[8]), st: String(r[11]), rs: String(r[14] || '') };
  }).filter(function (p) { return p.o; });
}

/** 좌석이 없는 사람(불참)을 참석 처리하기 전에 예비석 후보를 추천 */
function suggestSeat(order) {
  guard_();
  const sh = book_().getSheetByName(SHEET);
  const people = people_(sh);
  const p = people.filter(function (x) { return x.o === Number(order); })[0];
  if (!p) throw new Error('수여순서 ' + order + '번을 찾을 수 없습니다.');
  const cands = reserveCandidates_(p, people, layout_()).map(function (r) {
    return { id: r.id, label: r.label, kind: r.kind, row: r.row, col: r.col };
  });
  return { o: p.o, cands: cands };
}

/** 현장상태 저장. 시트 기록·확인이 끝난 뒤에만 성공을 돌려줍니다.
 *  좌석이 없는 사람을 참석으로 바꿀 때는 seatId(예비석 ID, 또는 'none')가 필요합니다. */
function setStatus(order, status, seatId) {
  guard_();
  const email = email_();
  if (STATES.indexOf(status) < 0) throw new Error('알 수 없는 상태: ' + status);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('다른 접수대가 저장 중입니다. 잠시 후 다시 눌러 주세요.');
  try {
    const sh = book_().getSheetByName(SHEET);
    const people = people_(sh);
    const p = people.filter(function (x) { return x.o === Number(order); })[0];
    if (!p) throw new Error('수여순서 ' + order + '번을 찾을 수 없습니다.');
    let rs = p.rs;   // 수여순서는 본인 번호 그대로 (사회 카드와 일치)
    if (!p.seat) {
      if (status === '미도착') throw new Error('좌석이 없는 분은 참석 또는 불참으로만 바꿀 수 있습니다.');
      if (status === '참석' && !p.rs && p.st !== '참석') {   // 이미 참석(좌석 없이)이면 그대로
        if (!seatId) throw new Error('예비석을 먼저 선택해 주세요.');
        if (seatId !== 'none') {
          const free = reserveCandidates_(p, people, layout_()).some(function (r) { return r.id === seatId; });
          if (!free) throw new Error('방금 다른 접수대에서 그 예비석을 배정했습니다. 다시 추천을 받아 주세요.');
          rs = seatId;
        } else rs = '';
      }
      if (status === '불참') rs = '';   // 예비석 반납
    }
    const now = new Date();
    sh.getRange(p.row, COL_STATE, 1, 4).setValues([[status, now, email, rs]]);
    SpreadsheetApp.flush();
    if (String(sh.getRange(p.row, COL_STATE).getValue()) !== status) throw new Error('저장 확인 실패');
    CacheService.getScriptCache().removeAll(['snap', 'snap_last']);
    return { ok: true, o: p.o, st: status, rs: rs, at: Utilities.formatDate(now, 'Asia/Seoul', 'HH:mm:ss') };
  } finally {
    lock.releaseLock();
  }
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
