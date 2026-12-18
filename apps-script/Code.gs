// SALT Math 신청·참석 관리
// setup   : 처음 한 번 실행하면 참여 신청 구글폼과 관리용 시트를 만들어요.
// upgrade : 새 기능(번호 뒷자리·참석 취소, 쉬는 날, 후기·사진, 메일 알림)을 켤 때 한 번 실행해요.
// 웹 앱으로 배포하면 사이트의 '참석 알리기'와 '쉬는 날·후기·사진'이 이 시트와 연결돼요.

var TZ = 'Asia/Seoul';
var FIRST_STUDY = '2027-01-03'; // 이 날짜 전에는 토요일 명단 메일을 보내지 않아요
var SHEETS = { att: '참석', sum: '날짜별 인원', off: '쉬는 날', story: '후기·사진', log: '기록', glance: '한눈에 보기' };
var FORM_DESCRIPTION =
  '기독교한국침례회 소속 Salt Church가 여는 고등학생 무료 수학 스터디예요. ' +
  '매주 일요일 오후 4시, 야탑역 근처 Salt Church에서 모여요. ' +
  '참여비와 정원 없이 누구나 자유롭게 올 수 있어요.\n\n' +
  '처음 한 번만 신청해 주세요. 오는 날은 사이트의 \'참석 알리기\'로 알려 주면 돼요.';
var QUESTION_TITLE = 'SALT Math에서 어떤 질문을 하고 싶나요?';
var QUESTION_HELP = '막히는 문제, 헷갈리는 개념, 공부 방법 등 무엇이든 괜찮아요.';
var SUM_FORMULA = '=IFERROR(QUERY(\'참석\'!A:D,"select D, count(B) where D is not null group by D order by D label D \'날짜\', count(B) \'인원\'",1),"아직 응답이 없어요")';

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SHEET_ID')) {
    Logger.log('이미 만들어져 있어요.');
    Logger.log('SHEET: https://docs.google.com/spreadsheets/d/' + props.getProperty('SHEET_ID'));
    Logger.log('FORM: ' + props.getProperty('FORM_URL'));
    return;
  }

  var ss = SpreadsheetApp.create('SALT Math 신청·참석 관리');
  var att = ss.getSheets()[0];
  att.setName(SHEETS.att);
  att.appendRow(['제출 시각', '이름', '연락처 뒷자리', '참석 날짜']);
  ss.insertSheet(SHEETS.sum);

  var form = FormApp.create('SALT Math 참여 신청');
  form.setDescription(FORM_DESCRIPTION);
  form.addTextItem().setTitle('학생 이름').setRequired(true);
  form.addTextItem().setTitle('학교').setRequired(true);
  form.addMultipleChoiceItem().setTitle('학년 (2027년 3월 기준)')
    .setChoiceValues(['고1', '고2', '고3']).setRequired(true);
  form.addTextItem().setTitle('학생 연락처').setRequired(true);
  form.addTextItem().setTitle('보호자 연락처').setRequired(true);
  form.addTextItem().setTitle(QUESTION_TITLE).setHelpText(QUESTION_HELP);
  form.addParagraphTextItem().setTitle('SALT Math에 바라는 점이나 궁금한 점');
  form.addMultipleChoiceItem().setTitle('SALT Vision Table(매달 멘토와 저녁)에도 관심 있나요?')
    .setChoiceValues(['관심 있어요', '나중에 생각해 볼게요']);
  form.addTextItem().setTitle('관심 있는 진로 분야');
  form.addCheckboxItem().setTitle('SALT Math를 어디서 알게 됐나요?')
    .setChoiceValues(['당근', '인스타그램', '네이버 블로그·카페', '전단·게시판', '친구·지인', '교회'])
    .showOtherOption(true).setRequired(true);
  form.addTextItem().setTitle('같이 신청한 친구가 있다면 이름');
  form.addMultipleChoiceItem().setTitle('개인정보 수집·이용 동의')
    .setHelpText(
      '수집 목적: SALT Math 참여 안내와 연락\n' +
      '수집 항목: 이름, 학교, 학년, 학생·보호자 연락처\n' +
      '보유 기간: 참여 종료 시까지 (종료 후 바로 파기)\n' +
      '동의를 거부할 수 있지만, 거부하면 신청이 어려워요.'
    )
    .setChoiceValues(['동의합니다']).setRequired(true);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  props.setProperty('SHEET_ID', ss.getId());
  props.setProperty('FORM_URL', form.getPublishedUrl());
  upgrade();
  Logger.log('SHEET: ' + ss.getUrl());
  Logger.log('FORM: ' + form.getPublishedUrl());
}

// 여러 번 실행해도 괜찮아요.
function upgrade() {
  var props = PropertiesService.getScriptProperties();
  var ss = ss_();
  var tz = ss.getSpreadsheetTimeZone();

  // 참석 탭: '연락처 뒷자리' 열 추가, 날짜는 글자로 통일
  var att = ss.getSheetByName(SHEETS.att);
  var head = att.getRange(1, 1, 1, Math.max(att.getLastColumn(), 1)).getValues()[0];
  if (head[2] === '참석 날짜') att.insertColumnBefore(3);
  att.getRange(1, 1, 1, 4).setValues([['제출 시각', '이름', '연락처 뒷자리', '참석 날짜']]).setFontWeight('bold');
  att.getRange('C:D').setNumberFormat('@');
  var n = att.getLastRow() - 1;
  if (n > 0) {
    var dr = att.getRange(2, 4, n, 1);
    dr.setValues(dr.getValues().map(function (v) { return [normDate_(v[0], tz)]; }));
  }
  att.setFrozenRows(1);

  var sum = ss.getSheetByName(SHEETS.sum) || ss.insertSheet(SHEETS.sum);
  sum.getRange('A1').setFormula(SUM_FORMULA);

  // 쉬는 날 탭
  var off = ss.getSheetByName(SHEETS.off);
  if (!off) {
    off = ss.insertSheet(SHEETS.off);
    off.getRange(1, 1, 1, 2).setValues([['날짜', '이유']]).setFontWeight('bold');
    off.getRange('A1').setNote(
      '쉬는 일요일을 한 줄에 하나씩 적어 주세요. 예) 2027-02-07 / 설 연휴\n' +
      '적힌 날은 사이트의 참석 날짜에서 빠지고, 그 주에는 사이트 위쪽에 안내가 떠요.'
    );
    off.getRange('A:A').setNumberFormat('yyyy-mm-dd');
    off.setColumnWidth(1, 120);
    off.setColumnWidth(2, 260);
    off.setFrozenRows(1);
  }

  // 후기·사진 탭
  var st = ss.getSheetByName(SHEETS.story);
  if (!st) {
    st = ss.insertSheet(SHEETS.story);
    st.getRange(1, 1, 1, 5).setValues([['공개', '날짜', '후기 또는 사진 설명', '이름 표기', '사진 링크']]).setFontWeight('bold');
    st.getRange('A1').setNote('공개 칸을 체크한 줄만 사이트에 보여요. 체크를 풀면 사이트에서 내려가요.');
    st.getRange('C1').setNote('후기 글을 적거나, 사진만 올릴 때는 사진 설명을 짧게 적어 주세요.');
    st.getRange('D1').setNote('예) 고2 김○○, 학부모. 비워 두면 이름 없이 보여요.');
    st.getRange('E1').setNote(
      '구글 드라이브에 올린 사진의 링크를 붙여 주세요.\n' +
      '드라이브에서 공유를 "링크가 있는 모든 사용자"로 바꿔야 사이트에 보여요.\n' +
      '얼굴이 나온 사진은 본인과 보호자에게 동의를 받은 것만 올려 주세요.'
    );
    st.getRange('A2:A300').insertCheckboxes();
    st.getRange('B:B').setNumberFormat('yyyy-mm-dd');
    st.setColumnWidth(1, 52);
    st.setColumnWidth(2, 110);
    st.setColumnWidth(3, 420);
    st.setColumnWidth(4, 130);
    st.setColumnWidth(5, 260);
    st.getRange('C:C').setWrap(true);
    st.setFrozenRows(1);
  }

  // 기록 탭
  var lg = ss.getSheetByName(SHEETS.log);
  if (!lg) {
    lg = ss.insertSheet(SHEETS.log);
    lg.getRange(1, 1, 1, 6).setValues([['시각', '동작', '이름', '연락처 뒷자리', '고른 날짜', '결과']]).setFontWeight('bold');
    lg.getRange('C:F').setNumberFormat('@');
    lg.setFrozenRows(1);
  }

  // 알림 받을 메일과 트리거
  // 받는 주소는 프로젝트 설정 > 스크립트 속성의 NOTIFY_EMAIL (여러 개는 쉼표로). 비어 있을 때만 내 구글 메일로 채워요.
  if (!props.getProperty('NOTIFY_EMAIL')) props.setProperty('NOTIFY_EMAIL', Session.getEffectiveUser().getEmail());
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'sendWeeklySummary' || f === 'onFormSubmitNotify') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendWeeklySummary').timeBased()
    .onWeekDay(ScriptApp.WeekDay.SATURDAY).atHour(21).inTimezone(TZ).create();
  ScriptApp.newTrigger('onFormSubmitNotify').forSpreadsheet(ss).onFormSubmit().create();

  CacheService.getScriptCache().remove('config');
  Logger.log('업그레이드 완료. 알림 메일: ' + props.getProperty('NOTIFY_EMAIL'));
}

// 이미 만든 참여 신청 폼의 문구를 지금 코드에 맞게 고쳐요. 여러 번 실행해도 괜찮아요.
function updateForm() {
  var form = form_();
  form.setDescription(FORM_DESCRIPTION);
  form.getItems().forEach(function (it) {
    var t = it.getTitle();
    if (t === '지금 공부하고 있는 과목이나 단원' || t === QUESTION_TITLE) it.setTitle(QUESTION_TITLE).setHelpText(QUESTION_HELP);
  });
  Logger.log('폼 문구를 고쳤어요: ' + form.getPublishedUrl());
}

// 폰에서 보기 좋은 '한눈에 보기' 탭을 만들어요. 이름·학교·학년·신청 날짜·질문만 최신순으로 보여주고,
// 새 신청이 들어오면 저절로 채워져요. 여러 번 실행해도 괜찮아요.
function makeGlanceTab() {
  var ss = ss_();
  var src = ss.getSheets().filter(function (x) { return x.getFormUrl(); })[0];
  var heads = src.getRange(1, 1, 1, src.getLastColumn()).getValues()[0];
  var cols = [['학생 이름', '이름', 70], ['학교', '학교', 90], ['학년 (2027년 3월 기준)', '학년', 44],
    ['타임스탬프', '신청 날짜', 88], [QUESTION_TITLE, '하고 싶은 질문', 260]]
    .map(function (c) { return { at: heads.indexOf(c[0]) + 1, label: c[1], width: c[2] }; })
    .filter(function (c) { return c.at > 0; });
  var nameAt = heads.indexOf('학생 이름') + 1, timeAt = heads.indexOf('타임스탬프') + 1;

  var sh = ss.getSheetByName(SHEETS.glance) || ss.insertSheet(SHEETS.glance, 0);
  sh.clear();
  sh.getRange(1, 1, 1, cols.length).setValues([cols.map(function (c) { return c.label; })])
    .setFontWeight('bold').setBackground('#f1f3f4');
  var lastCol = src.getRange(1, src.getLastColumn()).getA1Notation().replace(/\d+/g, '');
  var range = "'" + src.getName().replace(/'/g, "''") + "'!A2:" + lastCol;
  var q = 'select ' + cols.map(function (c) { return 'Col' + c.at; }).join(', ') +
    ' where Col' + timeAt + ' is not null' + (nameAt > 0 ? ' and Col' + nameAt + " <> '테스트'" : '') +
    ' order by Col' + timeAt + ' desc';
  sh.getRange(2, 1).setFormula('=IFERROR(QUERY({' + range + '},"' + q + '",0),"아직 신청이 없어요")');

  var rows = sh.getMaxRows() - 1;
  cols.forEach(function (c, i) {
    sh.setColumnWidth(i + 1, c.width);
    if (c.label === '신청 날짜') sh.getRange(2, i + 1, rows, 1).setNumberFormat('M/d HH:mm');
  });
  sh.getRange(2, 1, rows, cols.length).setWrap(true).setVerticalAlignment('top');
  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  ss.setActiveSheet(sh);
  ss.moveActiveSheet(1);
  Logger.log('한눈에 보기 탭을 만들었어요: ' + ss.getUrl() + '#gid=' + sh.getSheetId());
}

// 학생 이름이 '테스트'인 참여 신청을 폼 응답과 시트에서 지워요. 테스트한 뒤 정리할 때 실행해요.
function deleteTestSignups() {
  var form = form_();
  var removed = 0;
  form.getResponses().forEach(function (r) {
    var isTest = r.getItemResponses().some(function (ir) {
      return ir.getItem().getTitle() === '학생 이름' && String(ir.getResponse()).trim() === '테스트';
    });
    if (isTest) { form.deleteResponse(r.getId()); removed++; }
  });
  var sh = ss_().getSheets().filter(function (x) { return x.getFormUrl(); })[0];
  var col = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf('학생 이름') + 1;
  var rows = 0;
  for (var row = sh.getLastRow(); row >= 2 && col > 0; row--) {
    if (String(sh.getRange(row, col).getValue()).trim() === '테스트') { sh.deleteRow(row); rows++; }
  }
  Logger.log('테스트 신청을 지웠어요. 폼 응답 ' + removed + '건, 시트 ' + rows + '줄');
}

function form_() {
  var sh = ss_().getSheets().filter(function (x) { return x.getFormUrl(); })[0];
  return FormApp.openByUrl(sh.getFormUrl());
}

// ---------- 웹 앱 ----------

// 사이트가 읽어 가는 정보: 쉬는 날, 공개한 후기·사진
// ?view=stats 로 부르면 위젯용 인원수만 돌려줘요.
function doGet(e) {
  if (e && e.parameter && e.parameter.view === 'stats') return text_(stats_());
  var cache = CacheService.getScriptCache();
  var hit = cache.get('config');
  if (hit) return text_(hit);
  var ss = ss_();
  var tz = ss.getSpreadsheetTimeZone();
  var today = todayISO_();

  var offMap = offMap_(ss);
  var offDates = Object.keys(offMap).filter(function (d) { return d >= today; }).sort().slice(0, 30)
    .map(function (d) { return { date: d, reason: offMap[d] }; });

  var stories = [];
  var st = ss.getSheetByName(SHEETS.story);
  if (st && st.getLastRow() > 1) {
    st.getRange(2, 1, st.getLastRow() - 1, 5).getValues().forEach(function (v) {
      if (v[0] !== true) return;
      var text = String(v[2] || '').trim().slice(0, 600);
      var photo = photoUrl_(v[4]);
      if (!text && !photo) return;
      stories.push({ date: normDate_(v[1], tz), text: text, by: String(v[3] || '').trim().slice(0, 40), photo: photo });
    });
    stories.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    stories = stories.slice(0, 30);
  }

  var out = JSON.stringify({ ok: true, service: 'SALT Math', offDates: offDates, stories: stories });
  cache.put('config', out, 60);
  return text_(out);
}

// 위젯이 읽어 가는 숫자: 이름·연락처 없이 인원수만
// signups: 참여 신청 수('테스트' 제외), newSignups7: 지난 7일 신청 수,
// sundays: 다가오는 일요일 6번의 참석 예정 인원(쉬는 날 표시 포함)
function stats_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('stats');
  if (hit) return hit;
  var ss = ss_();
  var tz = ss.getSpreadsheetTimeZone();
  var today = todayISO_();

  var signups = 0, fresh = 0, since = Date.now() - 7 * 86400000;
  ss.getSheets().forEach(function (sh) {
    if (!sh.getFormUrl() || sh.getLastRow() < 2) return;
    var heads = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var nameCol = heads.indexOf('학생 이름');
    sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues().forEach(function (v) {
      if (!(v[0] instanceof Date)) return;
      if (nameCol >= 0 && String(v[nameCol]).trim() === '테스트') return;
      signups++;
      if (v[0].getTime() >= since) fresh++;
    });
  });

  var seen = {}, count = {};
  readAtt_(ss.getSheetByName(SHEETS.att), tz).forEach(function (r) {
    var k = r.date + '|' + r.name + '|' + r.tail;
    if (!r.date || seen[k]) return;
    seen[k] = true;
    count[r.date] = (count[r.date] || 0) + 1;
  });

  var off = offMap_(ss);
  var start = today > FIRST_STUDY ? today : FIRST_STUDY;
  var t = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  var sundays = [];
  for (var i = 0; i < 49 && sundays.length < 6; i++, t += 86400000) {
    var d = new Date(t);
    if (d.getUTCDay() !== 0) continue;
    var iso = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
    sundays.push({ date: iso, count: count[iso] || 0, off: off.hasOwnProperty(iso), reason: off[iso] || '' });
  }

  var out = JSON.stringify({ ok: true, service: 'SALT Math', today: today, signups: signups, newSignups7: fresh, sundays: sundays, visits: visits_() });
  cache.put('stats', out, 60);
  return out;
}

// ---------- 방문 수 (위젯용) ----------
// GoatCounter 통계 읽기 토큰은 스크립트 속성 GC_TOKEN에만 두고, 위젯에는 합계 숫자만 보내요.
// 토큰이 없거나 읽기에 실패하면 null을 보내고, 위젯은 공개 카운터(최대 4시간 늦음)로 대신 보여 줘요.
var GC_BASE = 'https://saltmath.goatcounter.com/api/v0';
var GC_SINCE = '2026-12-01T00:00:00Z'; // 홈페이지를 연 달부터 '누적'으로 셈

function visits_() {
  var token = PropertiesService.getScriptProperties().getProperty('GC_TOKEN');
  if (!token) return null;
  try {
    var now = Date.now();
    var hour = Math.floor((now - 8 * 86400000) / 3600000) * 3600000;
    var week = gcGet_(token, '/stats/total', { start: Utilities.formatDate(new Date(hour), 'UTC', "yyyy-MM-dd'T'HH:00:00'Z'") });
    var whole = gcGet_(token, '/stats/total', { start: GC_SINCE });
    var today = todayISO_(); // GoatCounter가 내일 날짜(0명)까지 붙여 보내서 오늘까지만 써요
    var days = (week.stats || [])
      .map(function (s) { return { date: String(s.day || ''), count: Number(s.daily) || 0 }; })
      .filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.date <= today; })
      .slice(-7);
    return { total: Number(whole.total) || 0, days: days };
  } catch (err) {
    console.log('방문 수 읽기 실패: ' + (err.gcStatus || '-') + ' ' + (err.gcBody || err.message || err));
    return null;
  }
}

function gcGet_(token, path, params) {
  var qs = Object.keys(params || {}).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  var r = UrlFetchApp.fetch(GC_BASE + path + (qs ? '?' + qs : ''), {
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
    followRedirects: false
  });
  var code = r.getResponseCode();
  if (code !== 200) {
    var e = new Error('GoatCounter ' + code);
    e.gcStatus = code;
    e.gcBody = String(r.getContentText() || '').slice(0, 200);
    throw e;
  }
  return JSON.parse(r.getContentText());
}

// 편집기에서 한 번 실행해 외부 접속 권한을 허용하고, 토큰이 맞는지 확인해요.
function authorize() {
  UrlFetchApp.fetch('https://saltmath.goatcounter.com/', { muteHttpExceptions: true });
  CacheService.getScriptCache().remove('stats');
  var token = PropertiesService.getScriptProperties().getProperty('GC_TOKEN');
  if (!token) { Logger.log('권한 허용 완료. 이제 스크립트 속성에 GC_TOKEN을 넣어 주세요.'); return; }
  var v = visits_();
  Logger.log(v ? '방문 수 읽기 성공: 누적 ' + v.total + '회' : '토큰으로 방문 수를 읽지 못했어요. 토큰을 다시 확인해 주세요.');
}

// 참석 알리기(action=attend)와 취소(action=cancel)
function doPost(e) {
  var p = (e && e.parameter) || {};
  var action = p.action === 'cancel' ? 'cancel' : 'attend';
  var name = String(p.name || '').replace(/\s+/g, '').slice(0, 40);
  var tail = String(p.tail || '').replace(/\D/g, '');
  var dates = uniq_(String(p.dates || '').split(',')
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && isSunday_(s); })).slice(0, 8);
  if (!name || tail.length !== 4 || !dates.length) return json_({ ok: false, error: 'invalid' });

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = ss_();
    var att = ss.getSheetByName(SHEETS.att);
    var mine = readAtt_(att, ss.getSpreadsheetTimeZone())
      .filter(function (r) { return r.name === name && r.tail === tail; });
    var res = { ok: true, action: action };

    if (action === 'attend') {
      var off = offMap_(ss);
      var today = todayISO_();
      var have = {};
      mine.forEach(function (r) { have[r.date] = true; });
      res.added = []; res.already = []; res.off = []; res.past = [];
      dates.forEach(function (d) {
        if (off.hasOwnProperty(d)) res.off.push(d);
        else if (d < today) res.past.push(d);
        else if (have[d]) res.already.push(d);
        else res.added.push(d);
      });
      if (res.added.length) {
        var now = new Date();
        var safe = safe_(name);
        att.getRange(att.getLastRow() + 1, 1, res.added.length, 4)
          .setValues(res.added.map(function (d) { return [now, safe, "'" + tail, d]; })); // ' 를 붙여 0으로 시작해도 글자로 저장
      }
    } else {
      var want = {};
      dates.forEach(function (d) { want[d] = true; });
      var hits = mine.filter(function (r) { return want[r.date]; });
      hits.sort(function (a, b) { return b.row - a.row; }).forEach(function (r) { att.deleteRow(r.row); });
      res.removed = uniq_(hits.map(function (r) { return r.date; })).sort();
    }

    log_(ss, action, name, tail, dates, res);
    return json_(res);
  } finally {
    lock.releaseLock();
  }
}

// ---------- 알림 ----------

// 매주 토요일 밤 9시: 다음 날 참석 명단
function sendWeeklySummary() {
  var d = upcomingSundayISO_();
  if (d < FIRST_STUDY) return;
  sendSummary_(d, '');
}

// 알림 메일이 잘 오는지 볼 때 편집기에서 실행해요. 다가오는 스터디의 명단 메일을 미리 보내요.
function sendTestEmail() {
  var d = upcomingSundayISO_();
  if (d < FIRST_STUDY) d = FIRST_STUDY;
  sendSummary_(d, '[테스트] ');
}

function sendSummary_(d, prefix) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (!to) return;
  var ss = ss_();
  var label = korDate_(d);
  var off = offMap_(ss);

  if (off.hasOwnProperty(d)) {
    notify_(to, prefix + '[SALT Math] ' + label + '은 쉬는 날이에요',
      label + '은 \'쉬는 날\' 탭에 쉬는 날로 적혀 있어요' + (off[d] ? ' (' + off[d] + ')' : '') + '.\n' +
      '사이트에서도 이 날은 참석 날짜에서 빠지고 쉬는 날로 안내되고 있어요.\n\n' +
      '관리 시트: ' + ss.getUrl());
    return;
  }

  var people = readAtt_(ss.getSheetByName(SHEETS.att), ss.getSpreadsheetTimeZone())
    .filter(function (r) { return r.date === d; })
    .map(function (r) { return r.name + ' (' + r.tail + ')'; })
    .sort();
  var fresh = newSignups_(ss, 7);
  var body = label + ' 오후 4시 SALT Math에 오겠다고 알린 학생은 ' + people.length + '명이에요.\n\n' +
    (people.length ? people.map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n') : '아직 알린 학생이 없어요.') +
    '\n\n지난 7일 동안 새로 참여 신청한 학생: ' + fresh + '명' +
    '\n괄호 안은 연락처 뒷자리예요.' +
    '\n\n관리 시트: ' + ss.getUrl();
  notify_(to, prefix + '[SALT Math] ' + label + ' 참석 예정 ' + people.length + '명', body);
}

// 구글폼으로 새 참여 신청이 들어왔을 때
function onFormSubmitNotify(e) {
  var to = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (!e || !e.range || !e.values) return;
  var sheet = e.range.getSheet();
  var heads = sheet.getRange(1, 1, 1, e.values.length).getValues()[0];
  var get = function (title) {
    var i = heads.indexOf(title);
    return i < 0 ? '' : String(e.values[i] || '').trim();
  };
  var name = get('학생 이름') || '이름 없음';

  // 폰 알림: 이름·학교·연락처는 넣지 않고 숫자만 보내요
  CacheService.getScriptCache().remove('stats'); // 위젯도 새 숫자를 바로 받게
  var total = null;
  try { total = JSON.parse(stats_()).signups; } catch (err) { console.log('신청 수 세기 실패: ' + err); }
  push_(name === '테스트' ? 'SALT Math 테스트 신청' : 'SALT Math 새 참여 신청',
    '새 학생이 참여 신청했어요' + (typeof total === 'number' ? ' · 지금까지 ' + total + '명' : ''), adminUrl_(''));

  if (!to) return;
  var meta = [get('학교'), get('학년 (2027년 3월 기준)')].filter(String).join(' ');
  var lines = [];
  for (var i = 1; i < heads.length; i++) {
    var v = String(e.values[i] || '').trim();
    if (v) lines.push('• ' + heads[i] + ': ' + v);
  }
  notify_(to, '[SALT Math] 새 참여 신청 · ' + name + (meta ? ' (' + meta + ')' : ''),
    lines.join('\n') + '\n\n관리 시트: ' + sheet.getParent().getUrl());
}

// 가장 최근 참여 신청의 알림 메일을 다시 보내요. 메일이 안 왔을 때 편집기에서 실행해요.
function resendLastSignup() {
  var sh = ss_().getSheets().filter(function (x) { return x.getFormUrl(); })[0];
  var last = sh.getLastRow();
  if (last < 2) { Logger.log('아직 참여 신청이 없어요.'); return; }
  var values = sh.getRange(last, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  onFormSubmitNotify({ range: sh.getRange(last, 1, 1, values.length), values: values });
  Logger.log('다시 보냈어요: ' + PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL'));
}

// 메일 보내기 (나중에 카카오톡 알림도 여기에 붙일 수 있어요)
function notify_(to, subject, body) {
  MailApp.sendEmail({ to: to, subject: subject, body: body, name: 'SALT Math 알림' });
}

// ---------- 폰 알림 (텔레그램) ----------
// 내가 만든 텔레그램 봇이 나에게만 메시지를 보내요. 봇 토큰은 스크립트 속성 TG_TOKEN에, 받을 대화방은 TG_CHAT에만 둬요.
// 알림에는 숫자와 유입 경로만 담고 이름·연락처 같은 개인정보는 넣지 않아요.
// 누르면 열릴 관리 페이지 주소는 스크립트 속성 ADMIN_URL에 둬요(없으면 버튼 없이 보내요).

function push_(title, message, click) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TG_TOKEN'), chat = props.getProperty('TG_CHAT');
  if (!token || !chat) return false;
  var body = { chat_id: chat, text: title + '\n' + message, disable_web_page_preview: true };
  if (click) body.reply_markup = { inline_keyboard: [[{ text: '관리 페이지 열기', url: click }]] };
  try {
    var r = tg_(token, 'sendMessage', body);
    if (!r.ok) console.log('폰 알림 실패: ' + (r.error_code || '') + ' ' + String(r.description || '').slice(0, 200));
    return !!r.ok;
  } catch (err) {
    console.log('폰 알림 실패: ' + String(err).replace(token, '[토큰]'));
    return false;
  }
}

function tg_(token, method, body) {
  var r = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body || {}), muteHttpExceptions: true
  });
  return JSON.parse(r.getContentText() || '{}');
}

function adminUrl_(query) {
  var u = PropertiesService.getScriptProperties().getProperty('ADMIN_URL');
  return u ? u + query : null;
}

// 5분마다 자동 실행: 누적 방문 수가 늘었으면 몇 명이 어디서 왔는지 폰으로 알려요.
function checkVisits() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('GC_TOKEN');
  if (!token || !props.getProperty('TG_TOKEN') || !props.getProperty('TG_CHAT')) return;
  var total = Number(gcGet_(token, '/stats/total', { start: GC_SINCE }).total) || 0;
  var last = props.getProperty('GC_LAST_TOTAL');
  var refs = gcGet_(token, '/stats/toprefs', { start: GC_SINCE, limit: 30 }).stats || [];
  var now = {};
  refs.forEach(function (s) { var k = refLabel_(s.name); now[k] = (now[k] || 0) + (Number(s.count) || 0); });
  var prev = JSON.parse(props.getProperty('GC_LAST_REFS') || '{}');
  props.setProperty('GC_LAST_TOTAL', String(total));
  props.setProperty('GC_LAST_REFS', JSON.stringify(now));
  if (last === null || total <= Number(last)) return; // 처음엔 기준 숫자만 저장해요

  var parts = Object.keys(now)
    .map(function (k) { return { k: k, d: now[k] - (prev[k] || 0) }; })
    .filter(function (x) { return x.d > 0; })
    .sort(function (a, b) { return b.d - a.d; })
    .map(function (x) { return x.k + ' ' + x.d; });
  var midnight = Utilities.parseDate(todayISO_(), TZ, 'yyyy-MM-dd').getTime();
  var today = Number(gcGet_(token, '/stats/total', { start: Utilities.formatDate(new Date(midnight), 'UTC', "yyyy-MM-dd'T'HH:00:00'Z'") }).total) || 0;
  push_('SALT Math 새 방문 ' + (total - Number(last)) + '명',
    '오늘 ' + today + '명 · 누적 ' + total + '명' + (parts.length ? '\n' + parts.join(' · ') : ''), adminUrl_('?view=visits'));
}

function refLabel_(name) {
  name = String(name || '').trim();
  if (!name || name === '(unknown)') return '직접 방문';
  if (name === 'offline') return '전단지 QR';
  if (name === 'ig') return '인스타그램';
  return name;
}

// 폰 알림 켜기: TG_TOKEN을 넣고 내 봇에게 아무 메시지나 보낸 뒤, 편집기에서 한 번 실행해요.
// 방금 봇에게 말을 건 대화방을 알림 받을 곳으로 저장하고, 5분마다 방문을 확인하는 자동 실행을 켜요.
function setupPush() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TG_TOKEN');
  if (!token) { Logger.log('먼저 스크립트 속성에 TG_TOKEN(봇 토큰)을 넣어 주세요.'); return; }
  var up = tg_(token, 'getUpdates', { allowed_updates: ['message'] });
  if (!up.ok) { Logger.log('봇 토큰이 맞지 않아요: ' + (up.description || '')); return; }
  var chats = (up.result || []).map(function (u) { return u.message && u.message.chat; })
    .filter(function (c) { return c && c.type === 'private'; });
  if (!chats.length) { Logger.log('봇에게 아직 메시지가 없어요. 텔레그램에서 봇에게 아무 말이나 보낸 뒤 다시 실행해 주세요.'); return; }
  props.setProperty('TG_CHAT', String(chats[chats.length - 1].id));
  props.deleteProperty('NTFY_TOPIC');
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'checkVisits') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkVisits').timeBased().everyMinutes(5).create();
  props.deleteProperty('GC_LAST_TOTAL');
  checkVisits(); // 지금 숫자를 기준으로 저장
  Logger.log(push_('SALT Math 알림 연결 완료', '새 신청과 새 방문을 여기로 알려 드릴게요.', adminUrl_('')) ? '연결했어요. 텔레그램을 확인해 주세요.' : '알림을 보내지 못했어요. 로그를 확인해 주세요.');
}

// 폰 알림 시험
function testPush() {
  Logger.log(push_('SALT Math 알림 시험', '폰 알림이 잘 와요.', adminUrl_('')) ? '보냈어요.' : '보내지 못했어요. 로그를 확인해 주세요.');
}

// ---------- 도우미 ----------

function ss_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
}

function readAtt_(att, tz) {
  var n = att.getLastRow() - 1;
  if (n < 1) return [];
  return att.getRange(2, 1, n, 4).getValues().map(function (v, i) {
    var t = String(v[2]).replace(/\D/g, '');
    return {
      row: i + 2,
      name: String(v[1]).replace(/\s+/g, ''),
      tail: t ? ('0000' + t).slice(-4) : '',
      date: normDate_(v[3], tz)
    };
  });
}

function offMap_(ss) {
  var sh = ss.getSheetByName(SHEETS.off);
  var map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  var tz = ss.getSpreadsheetTimeZone();
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (v) {
    var d = normDate_(v[0], tz);
    if (d) map[d] = String(v[1] || '').trim().slice(0, 60);
  });
  return map;
}

function newSignups_(ss, days) {
  var since = Date.now() - days * 86400000;
  var count = 0;
  ss.getSheets().forEach(function (sh) {
    if (!sh.getFormUrl() || sh.getLastRow() < 2) return;
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (v) {
      if (v[0] instanceof Date && v[0].getTime() >= since) count++;
    });
  });
  return count;
}

function log_(ss, action, name, tail, dates, res) {
  var lg = ss.getSheetByName(SHEETS.log);
  if (!lg) return;
  var k = function (a) { return a && a.length ? a.join(', ') : ''; };
  var result = action === 'attend'
    ? ['추가 ' + k(res.added), '이미 ' + k(res.already), '쉬는 날 ' + k(res.off), '지난 날 ' + k(res.past)]
        .filter(function (s) { return !/ $/.test(s); }).join(' / ')
    : (res.removed.length ? '취소 ' + k(res.removed) : '취소할 기록 없음');
  lg.appendRow([new Date(), action === 'attend' ? '참석' : '취소', safe_(name), "'" + tail, dates.join(', '), result]);
}

function photoUrl_(link) {
  var s = String(link || '').trim();
  if (!s) return '';
  var m = s.match(/\/d\/([A-Za-z0-9_-]{20,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
  if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1600';
  return /^https:\/\//.test(s) ? s : '';
}

function normDate_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
}

function isSunday_(iso) {
  var p = iso.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay() === 0;
}

function todayISO_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function upcomingSundayISO_() {
  var now = Date.now();
  for (var i = 0; i < 7; i++) {
    var t = new Date(now + i * 86400000);
    if (Utilities.formatDate(t, TZ, 'u') === '7') return Utilities.formatDate(t, TZ, 'yyyy-MM-dd');
  }
}

function korDate_(iso) {
  var p = iso.split('-');
  var w = '일월화수목금토'.charAt(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay());
  return (+p[1]) + '월 ' + (+p[2]) + '일(' + w + ')';
}

function safe_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function uniq_(a) {
  var seen = {};
  return a.filter(function (x) { return seen[x] ? false : (seen[x] = true); });
}

function json_(o) {
  return text_(JSON.stringify(o));
}

function text_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
