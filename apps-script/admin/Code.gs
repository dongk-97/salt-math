// SALT Math 관리 페이지: 신청 학생과 참석 예정을 나만 볼 수 있게 보여줘요.
// 배포: 웹 앱 · 다음 사용자 인증 정보로 실행 '나' · 액세스 권한 '나만'. 다른 사람이 볼 수 있게 바꾸지 마세요.
// 시트 ID는 프로젝트 설정 > 스크립트 속성의 SHEET_ID에 넣어요(코드에 적지 않아요).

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
  var ss = SpreadsheetApp.openById(id);
  var tz = ss.getSpreadsheetTimeZone();
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');

  // 참석 알리기: 날짜별로 이름·뒷자리 중복 없이
  var byDate = {}, byName = {};
  var att = ss.getSheetByName('참석');
  if (att && att.getLastRow() > 1) {
    var seen = {};
    att.getRange(2, 1, att.getLastRow() - 1, 4).getValues().forEach(function (v) {
      var name = String(v[1]).replace(/\s+/g, '');
      var tail = String(v[2]).replace(/\D/g, '');
      var date = normDate_(v[3], tz);
      if (!name || !date || seen[date + '|' + name + '|' + tail]) return;
      seen[date + '|' + name + '|' + tail] = true;
      (byDate[date] = byDate[date] || []).push(name);
      if (date >= today) (byName[name] = byName[name] || []).push(date);
    });
  }

  // 쉬는 날
  var off = {};
  var offSh = ss.getSheetByName('쉬는 날');
  if (offSh && offSh.getLastRow() > 1) {
    offSh.getRange(2, 1, offSh.getLastRow() - 1, 2).getValues().forEach(function (v) {
      var d = normDate_(v[0], tz);
      if (d) off[d] = String(v[1] || '').trim();
    });
  }

  // 다가오는 일요일 6번
  var start = today > FIRST_STUDY ? today : FIRST_STUDY;
  var t = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  var sundays = [], nextSet = false;
  for (var i = 0; i < 49 && sundays.length < 6; i++, t += 86400000) {
    var day = new Date(t);
    if (day.getUTCDay() !== 0) continue;
    var iso = Utilities.formatDate(day, 'UTC', 'yyyy-MM-dd');
    var isOff = off.hasOwnProperty(iso);
    var names = (byDate[iso] || []).slice().sort();
    var isNext = !isOff && !nextSet;
    if (isNext) nextSet = true;
    sundays.push({ label: korDate_(iso), names: names, off: isOff, reason: off[iso] || '', next: isNext });
  }
  var next = sundays.filter(function (s) { return s.next; })[0];

  // 참여 신청(구글폼 응답 탭: 첫 칸이 '타임스탬프'인 탭)
  var students = [], fresh = 0, since = Date.now() - 7 * 86400000;
  var form = ss.getSheets().filter(function (s) {
    return s.getLastColumn() > 0 && String(s.getRange(1, 1).getValue()).trim() === '타임스탬프';
  })[0];
  if (form && form.getLastRow() > 1) {
    var vals = form.getDataRange().getValues();
    var heads = vals[0].map(function (h) { return String(h).trim(); });
    var col = function (prefix) {
      for (var j = 0; j < heads.length; j++) if (heads[j].indexOf(prefix) === 0) return j;
      return -1;
    };
    var c = {
      name: col('학생 이름'), school: col('학교'), grade: col('학년'), phone: col('학생 연락처'), parent: col('보호자 연락처'),
      question: col('SALT Math에서 어떤 질문'), wish: col('SALT Math에 바라는'), table: col('SALT Vision Table'),
      career: col('관심 있는 진로'), source: col('SALT Math를 어디서'), friend: col('같이 신청한 친구')
    };
    var get = function (row, k) { return c[k] < 0 ? '' : String(row[c[k]] == null ? '' : row[c[k]]).trim(); };
    vals.slice(1).forEach(function (row) {
      var at = row[0];
      if (!(at instanceof Date)) return;
      var name = get(row, 'name');
      if (!name || name === '테스트') return;
      if (at.getTime() >= since) fresh++;
      var key = name.replace(/\s+/g, '');
      var dates = (byName[key] || []).slice().sort().map(function (d) { return +d.slice(5, 7) + '/' + +d.slice(8, 10); });
      var fields = [
        ['하고 싶은 질문', get(row, 'question')],
        ['바라는 점 · 궁금한 점', get(row, 'wish')],
        ['참석 예정', dates.join(', ')],
        ['관심 있는 진로', get(row, 'career')],
        ['Vision Table', get(row, 'table')],
        ['알게 된 경로', get(row, 'source')],
        ['같이 신청한 친구', get(row, 'friend')]
      ].filter(function (f) { return f[1]; }).map(function (f) { return { k: f[0], v: f[1] }; });
      var phone = get(row, 'phone'), parent = get(row, 'parent');
      students.push({
        time: at.getTime(),
        name: name,
        meta: [get(row, 'school'), get(row, 'grade')].filter(String).join(' · '),
        at: Utilities.formatDate(at, TZ, 'M월 d일 HH:mm'),
        phone: phone, tel: tel_(phone),
        parent: parent, ptel: tel_(parent),
        fields: fields,
        q: (name + ' ' + get(row, 'school') + ' ' + get(row, 'grade')).toLowerCase()
      });
    });
    students.sort(function (a, b) { return b.time - a.time; });
  }

  return {
    updated: Utilities.formatDate(new Date(), TZ, 'M월 d일 HH:mm'),
    students: students,
    fresh: fresh,
    sundays: sundays,
    nextLabel: next ? next.label + ' 참석' : '다음 스터디',
    nextCount: next ? next.names.length : 0,
    sheetUrl: ss.getUrl()
  };
}

// 전화 링크용: 숫자만 남겨요
function tel_(s) {
  var d = String(s || '').replace(/\D/g, '');
  return d.length >= 9 && d.length <= 12 ? d : '';
}

function normDate_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var m = String(v || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : '';
}

function korDate_(iso) {
  var p = iso.split('-');
  var w = '일월화수목금토'.charAt(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay());
  return (+p[1]) + '월 ' + (+p[2]) + '일(' + w + ')';
}
