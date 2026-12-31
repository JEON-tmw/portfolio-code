# Portfolio Code Archive

개인 프로젝트의 프로그램 소스 보관용 저장소입니다. (2026-12 백업)

## 1. award-checkin-system — 2026 노원구의회 표창수여식 접수·좌석 안내 시스템
Google Sheets + Apps Script 웹앱. 행사 당일(2026-12-08) 접수대 PC 2대 + 스태프 약 20명 모바일 조회로 운영.

| 폴더/파일 | 내용 |
|---|---|
| `1_reception/` | 접수대용 웹앱 (참석 처리, 예비석 배정) — `Code.gs`, `Reserve.gs`, `App.html` |
| `2_lookup/` | 스태프 조회용 웹앱 — `Code.gs`, `App.html` |
| `apps-script-final/` | 행사 직전 최종 배포본 (Apps Script 프로젝트 "조회용 테이블" 내보내기) |
| `tools/import_and_validate.py` | 명단 가져오기·검증 스크립트 |
| `tools/load_test.sh` | 웹앱 동시 접속 부하 테스트 |
| `배포안내.md` | 배포 절차·현장 점검 체크리스트 |
| `font-license.txt` | Pretendard 폰트 라이선스 (OFL) |

> 개인정보 보호를 위해 참석자 실명과 스프레드시트 ID는 가명/플레이스홀더로 바꿨습니다.
> 실행하려면 `<SPREADSHEET_ID>`를 본인 시트 ID로 바꾸고 Apps Script에 붙여 넣어 웹앱으로 배포하세요.

## 2. christmas-card-tree — 크리스마스 카드 트리
단일 HTML 페이지. `index.html`을 브라우저로 열면 바로 실행됩니다.
