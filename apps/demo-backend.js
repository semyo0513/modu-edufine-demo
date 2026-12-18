/* 모두의에듀파인 웹 데모 — 구글 앱스 스크립트 서버 대신 쓰는 브라우저 저장소 백엔드
 * - 모든 데이터는 방문자 브라우저의 localStorage 에만 저장됩니다. 어떤 서버로도 보내지 않습니다.
 * - 회원가입·로그인은 데모용 흉내이며 비밀번호는 저장하지 않습니다.
 */
(function () {
  'use strict';
  var NS = 'MODU_DEMO_';

  function load(key, fallback) {
    try {
      var v = localStorage.getItem(NS + key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(NS + key, JSON.stringify(value)); } catch (e) {}
  }
  function nowStr() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
      p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function idStr() { return nowStr().replace(/[-: ]/g, '').replace(/^(\d{8})/, '$1_'); }

  // 예시 학생 (가상의 이름)
  var SAMPLE_NAMES = ['김민준', '이서연', '박도윤', '정서윤', '최시우', '강하은', '조지호', '윤지우',
    '장예준', '임수아', '한주원', '오하린', '서건우', '신지아', '권우진', '황채원',
    '안선우', '송다은', '전유준', '홍예린', '유도현', '고서아', '문시윤', '양지민'];
  function sampleStudents() {
    return SAMPLE_NAMES.map(function (n, i) { return { number: i + 1, name: n, memo: '', excluded: false }; });
  }

  // ── 모두의 자리뽑기 ───────────────────────────
  function seats(action, p) {
    p = p || {};
    switch (action) {
      case 'initSheets': return { ok: true };
      case 'signIn':
      case 'signUp':
        var email = (p.email || 'demo@example.com').trim();
        var user = { id: email, name: p.name || load('seats_name', '데모'), email: email };
        return { ok: true, user: user };
      case 'changeProfile':
        if (p.newName) save('seats_name', p.newName);
        return { ok: true, user: { id: p.accountId, name: p.newName || load('seats_name', '데모'), email: p.accountId } };
      case 'getStudents': return load('seats_students', sampleStudents());
      case 'saveStudents': save('seats_students', p.students || []); return { ok: true };
      case 'getRules': return load('seats_rules', []);
      case 'saveRules': save('seats_rules', p.rules || []); return { ok: true };
      case 'getConfig': return load('seats_config', {});
      case 'saveConfig': save('seats_config', p.config || {}); return { ok: true };
      case 'saveSeating':
        var layout = typeof p.layout === 'string' ? JSON.parse(p.layout) : p.layout;
        var hist = load('seats_history', []);
        hist.unshift({ id: idStr(), date: nowStr(), layout: layout });
        save('seats_history', hist.slice(0, 30));
        return { ok: true };
      case 'getSeatingHistory': return load('seats_history', []);
      case 'getLastSeatingMap':
        var h = load('seats_history', []);
        if (!h.length) return {};
        var seatsArr = (h[0].layout && h[0].layout.seats) ? h[0].layout.seats : (Array.isArray(h[0].layout) ? h[0].layout : []);
        var map = {};
        seatsArr.forEach(function (s) { if (s && s.student) map[s.student.number + ''] = { row: s.row, col: s.col }; });
        return map;
      default: return { ok: false, error: '데모에서는 지원하지 않는 기능입니다: ' + action };
    }
  }

  // ── 모두의툴킷 ────────────────────────────────
  var toolkit = {
    login: function (id) { return { ok: true, name: load('tk_name_' + id, id), token: 'demo' }; },
    signUp: function (id, pw, name) { save('tk_name_' + id, name); return { ok: true }; },
    shortenUrl: function () {
      return { ok: false, msg: '주소 줄이기는 실제 앱(구글 연동)에서만 동작합니다.' };
    }
  };

  // ── 모두의룰렛 ────────────────────────────────
  var roulette = {
    registerUser: function (id, pw, name) {
      save('rl_name_' + id, name);
      return { success: true, message: '데모 가입 완료! 로그인해 주세요. (이 브라우저에만 저장됩니다)' };
    },
    loginUser: function (id) {
      return { success: true, userId: id, userName: load('rl_name_' + id, id) };
    },
    findPassword: function () {
      return { message: '데모에서는 비밀번호를 저장하지 않아 찾기 기능이 없습니다.' };
    },
    saveInputList: function (userId, content) {
      var lists = load('rl_lists', []);
      lists.unshift({ date: nowStr(), content: content });
      save('rl_lists', lists.slice(0, 20));
      return { success: true, message: '명단을 이 브라우저에 저장했습니다.' };
    },
    getSavedLists: function () { return { success: true, data: load('rl_lists', []) }; },
    saveResult: function (payload) {
      var rs = load('rl_results', []);
      rs.unshift({ date: nowStr(), payload: payload });
      save('rl_results', rs.slice(0, 50));
      return { success: true, message: '결과를 이 브라우저에 저장했습니다.' };
    }
  };

  // google.script.run 흉내: withSuccessHandler/withFailureHandler 뒤에 어떤 함수 이름이든 호출 가능
  function makeRun(handlers) {
    var ok = null, fail = null;
    var target = {
      withSuccessHandler: function (cb) { ok = cb; return proxy; },
      withFailureHandler: function (cb) { fail = cb; return proxy; },
      withUserObject: function () { return proxy; }
    };
    var proxy = new Proxy(target, {
      get: function (t, name) {
        if (name in t) return t[name];
        return function () {
          var args = arguments;
          setTimeout(function () {
            try {
              var fn = handlers[name];
              if (!fn) throw new Error('데모에서는 지원하지 않는 기능입니다: ' + String(name));
              var r = fn.apply(null, args);
              if (ok) ok(r);
            } catch (e) { if (fail) fail(e); }
          }, 120);
        };
      }
    });
    return proxy;
  }

  window.DemoBackend = {
    seats: function (action, payload) {
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          try { resolve(seats(action, payload)); } catch (e) { reject(e); }
        }, 120);
      });
    }
  };

  var app = (document.currentScript && document.currentScript.dataset.app) || '';
  var handlers = app === 'toolkit' ? toolkit : app === 'roulette' ? roulette : null;
  if (handlers) {
    window.google = { script: { get run() { return makeRun(handlers); } } };
  }
  // 자리뽑기: 데모 계정으로 바로 들어가 예시 학생 명단을 불러온다
  if (app === 'seats') {
    try {
      if (!localStorage.getItem('MODU_SEATS_SESSION_USER')) {
        localStorage.setItem('MODU_SEATS_SESSION_USER',
          JSON.stringify({ id: 'demo@example.com', name: load('seats_name', '데모'), email: 'demo@example.com' }));
      }
    } catch (e) {}
  }

  // 데모 안내 띠
  document.addEventListener('DOMContentLoaded', function () {
    var bar = document.createElement('div');
    bar.setAttribute('role', 'note');
    bar.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483647;' +
      'background:rgba(15,23,42,.92);color:#fff;font:600 12px/1.4 Pretendard,system-ui,sans-serif;' +
      'padding:8px 14px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.25);display:flex;gap:10px;align-items:center';
    bar.innerHTML = '<span>데모 모드 · 입력한 내용은 이 브라우저에만 저장됩니다</span>' +
      '<a href="../index.html" style="color:#7dd3fc;text-decoration:none">← 데모 홈</a>';
    document.body.appendChild(bar);
  });
})();
