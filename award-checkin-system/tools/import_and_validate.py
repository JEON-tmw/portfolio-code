"""새 좌석배치표(좌석명단·좌석배치도) + 기존 대상자 현황(기관명)으로 운영시트를 만든다.
사용: python3 import_and_validate.py 대상자목록.xlsx 좌석배치도.xlsx 출력.xlsx"""
import sys, re, openpyxl
from openpyxl.styles import Font, PatternFill
master_path, seat_path, out = sys.argv[1:4]
A = openpyxl.load_workbook(master_path); S = openpyxl.load_workbook(seat_path)
cur = A['2026.대상자 현황']; sl = S['좌석명단']; chart = S['좌석배치도']
clean = lambda v: re.sub(r'\s+', ' ', str(v or '')).strip()
key = lambda v: re.sub(r'\s|\(.*?\)', '', str(v or ''))

seat_rows = {r[0]: r for r in sl.iter_rows(min_row=2, values_only=True) if isinstance(r[0], int)}
assert sorted(seat_rows) == list(range(1, 282)), '좌석명단 수여순서 1~281 확인'
org_by_name = {}
for r in cur.iter_rows(min_row=4, values_only=True):
    if isinstance(r[1], int): org_by_name.setdefault(key(r[12]), []).append(clean(r[6]))

# 셀 색: RGB 또는 테마색(+밝기 조정)을 #RRGGBB 로
import colorsys, zipfile
_theme = []
with zipfile.ZipFile(seat_path) as z:
    xml = z.read('xl/theme/theme1.xml').decode('utf8')
    for tag in ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6']:
        m = re.search(r'<a:%s>.*?(?:srgbClr val|lastClr)="([0-9A-Fa-f]{6})"' % tag, xml, re.S)
        _theme.append(m.group(1) if m else 'FFFFFF')
def fill_hex(cell):
    f = cell.fill
    if not f or not f.fill_type: return '#FFFFFF'
    col = f.fgColor
    if col.type == 'rgb' and isinstance(col.rgb, str): return '#' + col.rgb[-6:].upper()
    if col.type == 'theme':
        base = _theme[col.theme]; r, g, b = (int(base[i:i + 2], 16) / 255 for i in (0, 2, 4))
        h, l, s_ = colorsys.rgb_to_hls(r, g, b); t = col.tint or 0
        l = l * (1 + t) if t < 0 else l * (1 - t) + t
        r, g, b = colorsys.hls_to_rgb(h, l, s_)
        return '#%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))
    return '#FFFFFF'

FIXED = {'의원석', '내빈석', '부의장', '의 장'}
layout, seat_at = [], {}
for r in range(1, chart.max_row + 1):
    lab = chart.cell(r, 25).value
    if not (isinstance(lab, str) and re.fullmatch(r'\d+열', lab)): continue
    for c in range(2, 25):
        if c == 13: continue
        cell = chart.cell(r + 1, c); v = cell.value; kind = None
        if isinstance(v, int): kind = 'seat'
        elif v == '예비': kind = 'reserve'
        elif chart.cell(r, c).value in FIXED: kind, cell, v = 'fixed', chart.cell(r, c), chart.cell(r, c).value
        if not kind: continue
        layout.append([lab, c - 1, v if kind == 'seat' else '', kind, '' if kind == 'seat' else v, fill_hex(cell)])
        if kind == 'seat':
            assert v not in seat_at, f'좌석번호 중복 {v}'
            seat_at[v] = (lab, '왼쪽' if c < 13 else '오른쪽', clean(chart.cell(r + 2, c).value))

ALIAS = {'참석자C': '참석자C, 별칭C', '참석자D': '참석자D, 별칭D', '금성관광': '금성관광, 금성관광㈜, 금성관광(주), (주)금성관광'}
rows = []
for o in range(1, 282):
    s = seat_rows[o]
    name = clean(s[4]); team = s[1]; team = f'{team}조' if isinstance(team, int) else str(team)
    dong = clean(s[3]); pre = clean(s[5]).replace('Δ', '△')
    alias = next((v for k, v in ALIAS.items() if name.startswith(k)), '')
    orgs = org_by_name.get(key(name), [''])
    org = orgs[0] if len(orgs) == 1 else ''          # 동명이인은 아래에서 순서로 보정
    if o == 44:
        name = 'SAC(박단장 단장)'; org = '노원구자원봉사센터'
        alias = '서울과학기술대학교, 서울과기대, 건축봉사동아리, 서울과학기술대학교 건축봉사동아리(SAC), SAC, 박단장, 박단장 단장'
    # 좌석: 배치도에서 이 사람 이름이 적힌 번호 칸
    seats = [n for n, (lab, side, nm) in seat_at.items() if key(nm) == key(s[4])]
    if s[6] == '참석':
        # 배치도 칸 번호 = 수여순서(배치도 메모). 열·좌우가 좌석명단과 같은지 확인
        if o in seat_at and seat_at[o][:2] == (s[7], s[8]): seat = o
        else:
            cand = [n for n in seats if seat_at[n][:2] == (s[7], s[8])]
            assert len(cand) == 1, f'{o} {name} 좌석 찾기 실패 {seats}'
            seat = cand[0]
    else:
        assert s[7] in ('미배정', None), f'{o} 불참인데 좌석 있음'
        seat = None
    rows.append(dict(o=o, name=name, div=s[2], team=team, dong=dong, org=org, alias=alias, pre=pre,
                     seat=seat, srow=seat_at[seat][0] if seat else '', side=seat_at[seat][1] if seat else '',
                     st='미도착' if seat else '불참'))

# 동명이인 기관명: 대상자 현황의 같은 이름을 순서대로 대응
cur_rows = [r for r in cur.iter_rows(min_row=4, values_only=True) if isinstance(r[1], int)]
for nm, orgs in org_by_name.items():
    if len(orgs) > 1:
        targets = [r for r in rows if key(r['name']) == nm]
        src = sorted([r for r in cur_rows if key(r[12]) == nm], key=lambda r: r[1])
        for t, sr in zip(targets, src): t['org'] = clean(sr[6])

# 검증
assert len({r['seat'] for r in rows if r['seat']}) == sum(1 for r in rows if r['seat']) == 243
assert sum(1 for r in rows if not r['seat']) == 38
r122, r123, r44, r25 = rows[121], rows[122], rows[43], rows[24]
assert (r122['name'], r122['srow'], r122['side']) == ('홍길동', '8열', '오른쪽'), r122
assert (r123['name'], r123['seat']) == ('김철수', None)
assert r25['div'] == '유관기관' and (r44['srow'], r44['side']) == ('4열', '오른쪽')
for o, st in [(47, '미도착'), (156, '미도착'), (176, '불참'), (185, '불참'), (268, '불참')]:
    assert rows[o - 1]['st'] == st, (o, rows[o - 1])
assert sum(1 for x in layout if x[3] == 'reserve') == 32
missing_org = [r['o'] for r in rows if not r['org'] and r['div'] not in ('지역봉사',)]

wb = openpyxl.Workbook(); ws = wb.active; ws.title = '전체명단'
hdr = ['수여순서', '이름', '부문', '조', '동', '기관명', '검색별칭', '사전응답', '좌석번호', '좌석(열)', '좌석(좌우)', '현장상태', '상태변경시각', '변경자', '현장배정석']
ws.append(hdr)
for r in rows:
    ws.append([r['o'], r['name'], r['div'], r['team'], r['dong'], r['org'], r['alias'], r['pre'], r['seat'], r['srow'], r['side'], r['st'], '', '', ''])
hf = PatternFill('solid', fgColor='1F3A5F')
for c in ws[1]: c.font = Font(bold=True, color='FFFFFF'); c.fill = hf
ws.freeze_panes = 'C2'
for col, w in zip('ABCDEFGHIJKLMNO', [8, 18, 14, 7, 10, 26, 30, 9, 8, 8, 9, 9, 16, 22, 12]): ws.column_dimensions[col].width = w
L = wb.create_sheet('좌석배치'); L.append(['열', '칸', '좌석번호', '종류', '표시', '색'])
for x in layout: L.append(x)
C = wb.create_sheet('설정'); C.append(['접수대 허용 계정(이메일, 한 줄에 하나)']); C.column_dimensions['A'].width = 40
C['C1'] = '시트 소유자 계정은 자동 허용됩니다. 접수대 PC에서 로그인할 구글 계정을 A2부터 적으세요.'
wb.save(out)
from collections import Counter
print('부문별 좌석 색', dict(Counter((r['div'], next(x[5] for x in layout if x[2]==r['seat'])) for r in rows if r['seat'])))
print('OK 281명 / 착석 243 / 불참 38 / 예비석 32 / 홍길동 좌석번호', r122['seat'], '/ 기관명 빈칸(지역봉사 제외)', missing_org)
