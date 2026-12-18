// SALT Math 관리 페이지: 신청 학생·참석 예정(신청)과 홈페이지 방문 기록(방문)을 나만 볼 수 있게 보여줘요.
// 배포: 웹 앱 · 다음 사용자 인증 정보로 실행 '나' · 액세스 권한 '나만'. 다른 사람이 볼 수 있게 바꾸지 마세요.
// 시트는 읽기 전용 권한(Sheets API)으로만 읽어요. 시트 ID는 프로젝트 설정 > 스크립트 속성의 SHEET_ID에 넣어요.
// 방문 기록은 GoatCounter API(통계 읽기 전용 토큰)로 읽어요. 토큰은 스크립트 속성 GC_TOKEN에만 저장되고 브라우저로는 나가지 않아요.

var TZ = 'Asia/Seoul';
var FIRST_STUDY = '2027-01-03';
var GC_BASE = 'https://saltmath.goatcounter.com/api/v0';
var GC_SINCE = '2026-12-01T00:00:00Z';   // 홈페이지를 연 달부터 '전체'로 셈

function isOwner_() {
  // 구글이 '나만'으로 막는 것에 더해, 여는 사람이 이 스크립트의 주인인지 한 번 더 확인해요.
  var owner = Session.getEffectiveUser().getEmail();
  var viewer = Session.getActiveUser().getEmail();
  return !!owner && !!viewer && viewer === owner;
}

function doGet(e) {
  if (!isOwner_()) {
    return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:24px">이 페이지를 볼 권한이 없어요.</p>')
      .setTitle('SALT Math');
  }
  var visits = !!(e && e.parameter && e.parameter.view === 'visits');
  var t = HtmlService.createTemplateFromFile(visits ? 'Visits' : 'Index');
  t.u = ScriptApp.getService().getUrl();
  if (visits) t.v = visits_(); else t.d = load_();
  return t.evaluate()
    .setTitle(visits ? 'SALT Math 방문' : 'SALT Math 관리')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ---------- 방문 기록 (GoatCounter) ----------

function visits_() {
  var token = PropertiesService.getScriptProperties().getProperty('GC_TOKEN');
  if (!token) return { needToken: true };
  var cache = CacheService.getScriptCache();
  var hit = cache.get('gc_visits');
  if (hit) return JSON.parse(hit);
  var v;
  try {
    v = gcLoad_(token);
  } catch (err) {
    if (err.gcStatus === 401 || err.gcStatus === 403) return { needToken: true, bad: true };
    return { error: true };
  }
  cache.put('gc_visits', JSON.stringify(v), 300);   // 5분 동안은 다시 묻지 않아요
  return v;
}

// 페이지의 토큰 입력칸에서 불러요. 주인만, 통계를 실제로 읽을 수 있는 토큰만 저장해요.
function saveToken(token) {
  if (!isOwner_()) throw new Error('권한이 없어요.');
  token = String(token || '').trim();
  if (!/^[\x21-\x7e]{10,300}$/.test(token)) return { ok: false, msg: '토큰 형식이 맞지 않아요. 복사한 값을 다시 확인해 주세요.' };
  try {
    gcGet_(token, '/me');   // 토큰이 맞는지만 확인 (응답 내용은 쓰지도 남기지도 않아요)
  } catch (err) {
    // 원인을 실행 기록에 남겨요 (토큰은 남기지 않아요)
    console.log('saveToken 확인 실패: status=' + (err.gcStatus || '-') + ' body=' + (err.gcBody || '') +
      ' error=' + String(err && err.message || err).replace(/Bearer\s+\S+/g, 'Bearer ***').slice(0, 300));
    var msg = err.gcStatus === 401 ? '토큰이 맞지 않아요.'
      : err.gcStatus === 403 ? '이 토큰에는 통계 읽기 권한이 없어요.'
      : '확인하지 못했어요 (' + (err.gcStatus ? '응답 ' + err.gcStatus : '연결 오류') + '). 잠시 뒤 다시 해 주세요.';
    return { ok: false, msg: msg };
  }
  PropertiesService.getScriptProperties().setProperty('GC_TOKEN', token);
  CacheService.getScriptCache().remove('gc_visits');
  try { gcProbe_(token); } catch (e) { console.log('probe 실패: ' + e); }
  return { ok: true };
}

// 편집기에서 실행: 저장된 토큰으로 통계 API가 어떻게 답하는지 실행 기록에 남겨요 (숫자·경로만, 토큰은 남기지 않아요)
function gcCheck() {
  var token = PropertiesService.getScriptProperties().getProperty('GC_TOKEN');
  if (!token) { console.log('저장된 토큰이 없어요'); return; }
  gcProbe_(token);
}

function gcProbe_(token) {
  var now = Date.now();
  var tries = [
    ['/stats/total', {}],
    ['/stats/total', { start: hourIso_(now - 7 * 86400000) }],
    ['/stats/total', { start: hourIso_(now - 7 * 86400000), end: hourIso_(now) }],
    ['/stats/total', { start: GC_SINCE.slice(0, 10) }],
    ['/stats/hits', {}],
    ['/stats/toprefs', {}],
    ['/stats/sizes', {}]
  ];
  tries.forEach(function (t) {
    var qs = Object.keys(t[1]).map(function (k) { return k + '=' + encodeURIComponent(t[1][k]); }).join('&');
    var r = UrlFetchApp.fetch(GC_BASE + t[0] + (qs ? '?' + qs : ''), {
      headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true, followRedirects: false
    });
    console.log(t[0] + (qs ? '?' + qs : '') + ' -> ' + r.getResponseCode() + ' ' + String(r.getContentText()).slice(0, 160));
  });
}

// 처음 한 번: 편집기에서 이 함수를 실행해 '외부 서비스 연결' 권한을 승인해요. GoatCounter 첫 화면만 열어 봐요.
function authorize() {
  var code = UrlFetchApp.fetch('https://saltmath.goatcounter.com/', { muteHttpExceptions: true, followRedirects: false }).getResponseCode();
  console.log('GoatCounter 연결 확인: ' + code);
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

function hourIso_(ms) {
  return Utilities.formatDate(new Date(Math.floor(ms / 3600000) * 3600000), 'UTC', "yyyy-MM-dd'T'HH:00:00'Z'");
}

function gcLoad_(token) {
  var now = Date.now();
  var firstErr = null, okCount = 0;
  var get = function (path, params, empty) {   // 한 구역이 실패해도 나머지는 보여 줘요
    try { var r = gcGet_(token, path, params); okCount++; return r; }
    catch (err) {
      if (err.gcStatus === 401 || err.gcStatus === 403) throw err;
      console.log('gcLoad ' + path + ' 실패: ' + (err.gcStatus || '-') + ' ' + (err.gcBody || err.message || err));
      firstErr = firstErr || err;
      return empty;
    }
  };
  var tot = get('/stats/total', { start: hourIso_(now - 30 * 86400000) }, { stats: [] });
  var whole = get('/stats/total', { start: GC_SINCE }, { total: 0 });
  var refs = get('/stats/toprefs', { start: GC_SINCE, limit: 8 }, { stats: [] });
  var sizes = get('/stats/sizes', { start: GC_SINCE, limit: 6 }, { stats: [] });
  var hits = get('/stats/hits', { start: GC_SINCE, limit: 8 }, { hits: [] });
  if (!okCount && firstErr) throw firstErr;

  // 날짜별 (최근 30일, 첫 방문 전의 빈 날은 빼되 최소 7일은 보여 줘요)
  var todayKey = Utilities.formatDate(new Date(now), TZ, 'yyyy-MM-dd'); // GoatCounter가 내일 날짜(0명)까지 붙여 보내서 오늘까지만 써요
  var days = (tot.stats || []).map(function (s) { return { day: String(s.day || ''), n: Number(s.daily) || 0 }; })
    .filter(function (d) { return d.day <= todayKey; }).slice(-30);
  var first = 0;
  while (first < days.length - 7 && days[first].n === 0) first++;
  days = days.slice(first);
  var max = days.reduce(function (m, d) { return Math.max(m, d.n); }, 0);
  var sum = function (arr) { return arr.reduce(function (a, d) { return a + d.n; }, 0); };
  days.forEach(function (d, i) {
    var p = d.day.split('-');
    d.label = p.length === 3 ? (+p[1]) + '/' + (+p[2]) : d.day;
    d.h = max ? Math.max(2, Math.round(d.n / max * 100)) : 2;
    d.tick = i === 0 || i === days.length - 1 || (days.length - 1 - i) % 7 === 0;
  });

  var bars = function (list, nameOf) {
    var top = list.reduce(function (m, s) { return Math.max(m, Number(s.count) || 0); }, 0);
    return list.map(function (s) {
      var n = Number(s.count) || 0;
      return { name: nameOf(s), n: n, w: top ? Math.max(3, Math.round(n / top * 100)) : 3 };
    });
  };

  return {
    updated: Utilities.formatDate(new Date(now), TZ, 'M월 d일 HH:mm'),
    today: days.length ? days[days.length - 1].n : 0,
    week: sum(days.slice(-7)),
    month: sum(days),
    all: Number(whole.total) || 0,
    days: days,
    max: max,
    refs: bars(refs.stats || [], refName_),
    sizes: bars(sizes.stats || [], sizeName_),
    pages: bars(hits.hits || [], function (h) { return /^\/(salt-math\/?)?$/.test(String(h.path || '')) ? '홈 (첫 화면)' : String(h.path || ''); })
  };
}

function refName_(s) {
  var name = String(s.name || '').trim();
  if (!name || name === '(unknown)') return '직접 방문 (주소 입력·즐겨찾기)';
  if (name === 'offline') return '전단지 QR (offline)';
  if (name === 'ig') return '인스타그램 (ig)';
  return name;
}

function sizeName_(s) {
  var byId = { phone: '휴대폰', largephone: '큰 휴대폰', tablet: '태블릿', desktop: '컴퓨터', desktophd: '큰 모니터', unknown: '알 수 없음' };
  if (byId[String(s.id || '').toLowerCase()]) return byId[String(s.id).toLowerCase()];
  var name = String(s.name || s.id || '');
  if (/larger than HD/i.test(name)) return '큰 모니터';
  if (/Computer monitors/i.test(name)) return '컴퓨터';
  if (/Tablets/i.test(name)) return '태블릿·작은 노트북';
  if (/Large phones/i.test(name)) return '큰 휴대폰·작은 태블릿';
  if (/Phone/i.test(name)) return '휴대폰';
  return name && name !== '(unknown)' ? name : '알 수 없음';
}

// ---------- 신청 ----------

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
