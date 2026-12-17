// SALT Math 관리 페이지: 신청 학생과 참석 예정을 나만 볼 수 있게 보여줘요.
// 배포: 웹 앱 · 다음 사용자 인증 정보로 실행 '나' · 액세스 권한 '나만'. 다른 사람이 볼 수 있게 바꾸지 마세요.
// 시트는 읽기 전용 권한(Sheets API)으로만 읽어요. 시트 ID는 프로젝트 설정 > 스크립트 속성의 SHEET_ID에 넣어요.

var TZ = 'Asia/Seoul';
var FIRST_STUDY = '2027-01-03';

function doGet() {
  // 구글이 '나만'으로 막는 것에 더해, 여는 사람이 이 스크립트의 주인인지 한 번 더 확인해요.
  var owner = Session.getEffectiveUser().getEmail();
  var viewer = Session.getActiveUser().getEmail();
  if (!owner || !viewer || viewer !== owner) {
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">이 페이지를 볼 권한이 없어요.</p>')
      .setTitle('SALT Math');
  }
  var t = HtmlService.createTemplateFromFile('Index');
  t.d = load_();
  return t.evaluate()
    .setTitle('SALT Math 관리')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function load_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  var meta = Sheets.Spreadsheets.get(id, { fields: 'properties.timeZone,spreadsheetUrl,sheets.properties.title' });
  var tz = (meta.properties && meta.properties.timeZone) || TZ;
  var titles = meta.sheets.map(function (s) { return s.properties.title; });
  var q = function (title) { return "'" + title.replace(/'/g, "''") + "'"; };
  var opts = { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' };

  // 시트의 날짜는 시트 시간대의 '벽시계' 시각으로 다뤄요 (serial → ms)
  var wall = function (v) { return typeof v === 'number' ? Math.round((v - 25569) * 86400000) : NaN; };
  var fmt = function (ms, f) { return Utilities.formatDate(new Date(ms), 'UTC', f); };
  var nowWall = Date.parse(Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'HH:mm:ss") + 'Z');
  var today = fmt(nowWall, 'yyyy-MM-dd');
  var isoOf = function (v) {
    if (typeof v === 'number') return fmt(wall(v), 'yyyy-MM-dd');
    var m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
  };

  // 구글폼 응답 탭: 첫 칸이 '타임스탬프'인 탭
  var firsts = Sheets.Spreadsheets.Values.batchGet(id, { ranges: titles.map(function (t) { return q(t) + '!A1'; }) }).valueRanges || [];
  var formTitle = null;
  firsts.forEach(function (vr, i) {
    if (!formTitle && vr.values && String(vr.values[0][0]).trim() === '타임스탬프') formTitle = titles[i];
  });
  var want = [];
  if (titles.indexOf('참석') >= 0) want.push(['att', q('참석') + '!A2:D']);
  if (titles.indexOf('쉬는 날') >= 0) want.push(['off', q('쉬는 날') + '!A2:B']);
  if (formTitle) want.push(['form', q(formTitle) + '!A1:Z']);
  var got = {};
  if (want.length) {
    var res = Sheets.Spreadsheets.Values.batchGet(id, {
      ranges: want.map(function (w) { return w[1]; }),
      valueRenderOption: opts.valueRenderOption, dateTimeRenderOption: opts.dateTimeRenderOption
    }).valueRanges || [];
    want.forEach(function (w, i) { got[w[0]] = (res[i] && res[i].values) || []; });
  }

  // 참석 알리기: 날짜별로 이름·뒷자리 중복 없이
  var byDate = {}, byName = {}, seen = {};
  (got.att || []).forEach(function (v) {
    var name = String(v[1] || '').replace(/\s+/g, '');
    var tail = String(v[2] == null ? '' : v[2]).replace(/\D/g, '');
    var date = isoOf(v[3]);
    if (!name || !date || seen[date + '|' + name + '|' + tail]) return;
    seen[date + '|' + name + '|' + tail] = true;
    (byDate[date] = byDate[date] || []).push(name);
    if (date >= today) (byName[name] = byName[name] || []).push(date);
  });

  // 쉬는 날
  var off = {};
  (got.off || []).forEach(function (v) {
    var d = isoOf(v[0]);
    if (d) off[d] = String(v[1] || '').trim();
  });

  // 다가오는 일요일 6번
  var start = today > FIRST_STUDY ? today : FIRST_STUDY;
  var t = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  var sundays = [], nextSet = false;
  for (var i = 0; i < 49 && sundays.length < 6; i++, t += 86400000) {
    var day = new Date(t);
    if (day.getUTCDay() !== 0) continue;
    var iso = fmt(t, 'yyyy-MM-dd');
    var isOff = off.hasOwnProperty(iso);
    var isNext = !isOff && !nextSet;
    if (isNext) nextSet = true;
    sundays.push({ label: korDate_(iso), names: (byDate[iso] || []).slice().sort(), off: isOff, reason: off[iso] || '', next: isNext });
  }
  var next = sundays.filter(function (s) { return s.next; })[0];

  // 참여 신청
  var students = [], fresh = 0;
  var rows = got.form || [];
  if (rows.length > 1) {
    var heads = rows[0].map(function (h) { return String(h).trim(); });
    var col = function (prefix) {
      for (var j = 0; j < heads.length; j++) if (heads[j].indexOf(prefix) === 0) return j;
      return -1;
    };
    var c = {
      name: col('학생 이름'), school: col('학교'), grade: col('학년'), phone: col('학생 연락처'), parent: col('보호자 연락처'),
      question: col('SALT Math에서 어떤 질문'), wish: col('SALT Math에 바라는'), table: col('SALT Vision Table'),
      career: col('관심 있는 진로'), source: col('SALT Math를 어디서'), friend: col('같이 신청한 친구')
    };
    var get = function (row, k) { var v = c[k] < 0 ? '' : row[c[k]]; return String(v == null ? '' : v).trim(); };
    var phoneOf = function (row, k) {   // 숫자로 저장돼 맨 앞 0이 빠진 번호를 되살려요
      var v = c[k] < 0 ? '' : row[c[k]];
      if (typeof v === 'number') v = '0' + v;
      return String(v == null ? '' : v).trim();
    };
    rows.slice(1).forEach(function (row) {
      var at = wall(row[0]);
      if (isNaN(at)) return;
      var name = get(row, 'name');
      if (!name || name === '테스트') return;
      if (at >= nowWall - 7 * 86400000) fresh++;
      var dates = (byName[name.replace(/\s+/g, '')] || []).slice().sort().map(function (d) { return +d.slice(5, 7) + '/' + +d.slice(8, 10); });
      var fields = [
        ['하고 싶은 질문', get(row, 'question')],
        ['바라는 점 · 궁금한 점', get(row, 'wish')],
        ['참석 예정', dates.join(', ')],
        ['관심 있는 진로', get(row, 'career')],
        ['Vision Table', get(row, 'table')],
        ['알게 된 경로', get(row, 'source')],
        ['같이 신청한 친구', get(row, 'friend')]
      ].filter(function (f) { return f[1]; }).map(function (f) { return { k: f[0], v: f[1] }; });
      var phone = phoneOf(row, 'phone'), parent = phoneOf(row, 'parent');
      students.push({
        time: at,
        name: name,
        meta: [get(row, 'school'), get(row, 'grade')].filter(String).join(' · '),
        at: fmt(at, 'M월 d일 HH:mm'),
        phone: phone, tel: tel_(phone),
        parent: parent, ptel: tel_(parent),
        fields: fields,
        q: (name + ' ' + get(row, 'school') + ' ' + get(row, 'grade')).toLowerCase()
      });
    });
    students.sort(function (a, b) { return b.time - a.time; });
  }

  return {
    updated: fmt(nowWall, 'M월 d일 HH:mm'),
    students: students,
    fresh: fresh,
    sundays: sundays,
    nextLabel: next ? next.label + ' 참석' : '다음 스터디',
    nextCount: next ? next.names.length : 0,
    sheetUrl: meta.spreadsheetUrl || ''
  };
}

// 전화 링크용: 숫자만 남겨요
function tel_(s) {
  var d = String(s || '').replace(/\D/g, '');
  return d.length >= 9 && d.length <= 12 ? d : '';
}

function korDate_(iso) {
  var p = iso.split('-');
  var w = '일월화수목금토'.charAt(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay());
  return (+p[1]) + '월 ' + (+p[2]) + '일(' + w + ')';
}
