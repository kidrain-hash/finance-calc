/* =========================================================
   재테크 계산기 — tools.js
   연말정산·절세 페이지(pension.html / tax-card.html /
   hometown-tax.html) 전용 계산기. 외부 라이브러리 없음.
   계산 함수는 calc* 에 모아 두었고 Node에서도 검증할 수 있습니다.
   ========================================================= */
(function () {
  'use strict';

  var WON = '₩';

  function toNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    var raw = String(value == null ? '' : value).replace(/[^\d.\-]/g, '');
    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') return NaN;
    var n = parseFloat(raw);
    return isFinite(n) ? n : NaN;
  }

  function won(value) {
    if (!isFinite(value)) return '—';
    var n = Math.round(value);
    return (n < 0 ? '-' + WON : WON) + Math.abs(n).toLocaleString('ko-KR');
  }

  function number(value, digits) {
    if (!isFinite(value)) return '—';
    var d = typeof digits === 'number' ? digits : 0;
    return value.toLocaleString('ko-KR', {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function pct(value, digits) {
    if (!isFinite(value)) return '—';
    var d = typeof digits === 'number' ? digits : 1;
    return value.toFixed(d) + '%';
  }

  /* ---------------------------------------------------------
     1) 연금저축·IRP 세액공제
     - 공제대상: 연금저축 600만 원 + IRP 포함 합산 900만 원
     - 공제율: 총급여 5,500만 원 이하 16.5%, 초과 13.2%
       (지방소득세 포함 비율. 12%/15% + 지방소득세 10%)
  --------------------------------------------------------- */
  var PENSION_LIMIT = 6000000;
  var PENSION_TOTAL_LIMIT = 9000000;
  var SALARY_PIVOT = 55000000;

  function calcPension(input) {
    var salary = toNumber(input.salary);
    var pension = toNumber(input.pension);
    var irp = toNumber(input.irp);

    if (!isFinite(salary) || salary < 0) salary = 0;
    if (!isFinite(pension) || pension < 0) pension = 0;
    if (!isFinite(irp) || irp < 0) irp = 0;

    var rate = salary > 0 && salary <= SALARY_PIVOT ? 16.5 : 13.2;
    var highRate = salary > 0 && salary <= SALARY_PIVOT;

    // 연금저축은 600만 원까지, 남은 자리는 IRP가 채운다(합산 900만 원).
    var pensionDeduct = Math.min(pension, PENSION_LIMIT);
    var irpDeduct = Math.min(irp, Math.max(0, PENSION_TOTAL_LIMIT - pensionDeduct));
    var base = pensionDeduct + irpDeduct;

    var credit = base * rate / 100;
    var contributed = pension + irp;
    var over = Math.max(0, contributed - base);
    var remaining = Math.max(0, PENSION_TOTAL_LIMIT - base);
    var extraCredit = remaining * rate / 100;

    return {
      salary: salary,
      rate: rate,
      highRate: highRate,
      pension: pension,
      irp: irp,
      pensionDeduct: pensionDeduct,
      irpDeduct: irpDeduct,
      base: base,
      credit: credit,
      contributed: contributed,
      over: over,
      remaining: remaining,
      extraCredit: extraCredit,
      effectiveRate: contributed > 0 ? (credit / contributed) * 100 : NaN
    };
  }

  /* ---------------------------------------------------------
     2) 신용카드 등 소득공제 (조세특례제한법 제126조의2)
     - 최저사용금액 = 총급여의 25%, 초과분에 사용처별 공제율
       전통시장 40% / 대중교통 40% / 체크·현금영수증 30% /
       신용카드 15% (문화체육 30%, 총급여 7천만 원 이하만)
     - 기본한도 300만 원(총급여 7천만 원 초과 250만 원)
     - 기본한도를 넘으면 전통시장·대중교통(·문화체육)분을
       추가로 공제(총급여 7천만 원 이하 300만 원 / 초과 200만 원)
  --------------------------------------------------------- */
  function calcCard(input) {
    var salary = toNumber(input.salary);
    var credit = toNumber(input.credit);
    var debit = toNumber(input.debit);
    var market = toNumber(input.market);
    var transit = toNumber(input.transit);
    var culture = toNumber(input.culture);

    if (!isFinite(salary) || salary < 0) salary = 0;
    if (!isFinite(credit) || credit < 0) credit = 0;
    if (!isFinite(debit) || debit < 0) debit = 0;
    if (!isFinite(market) || market < 0) market = 0;
    if (!isFinite(transit) || transit < 0) transit = 0;
    if (!isFinite(culture) || culture < 0) culture = 0;

    var under70 = salary <= 70000000;
    if (!under70) culture = 0; // 문화체육 사용분은 총급여 7천만 원 이하만 인정

    var threshold = salary * 0.25;
    var total = credit + debit + market + transit + culture;
    var excess = Math.max(0, total - threshold);

    // 최저사용금액(25%)은 공제율이 낮은 사용처부터 채워진다.
    // → 초과분은 공제율이 높은 사용처부터 인정된다.
    var buckets = [
      { key: 'market', amount: market, rate: 0.40 },
      { key: 'transit', amount: transit, rate: 0.40 },
      { key: 'culture', amount: culture, rate: 0.30 },
      { key: 'debit', amount: debit, rate: 0.30 },
      { key: 'credit', amount: credit, rate: 0.15 }
    ];

    var left = excess;
    var byKey = { market: 0, transit: 0, culture: 0, debit: 0, credit: 0 };
    var calculated = 0;
    buckets.forEach(function (b) {
      var used = Math.min(left, b.amount);
      if (used > 0) {
        left -= used;
        byKey[b.key] = used * b.rate;
        calculated += used * b.rate;
      }
    });

    var baseLimit = under70 ? 3000000 : 2500000;
    var addLimit = under70 ? 3000000 : 2000000;
    var basic = Math.min(calculated, baseLimit);
    var over = Math.max(0, calculated - baseLimit);
    var highRatePart = byKey.market + byKey.transit + byKey.culture;
    var extra = Math.min(over, highRatePart, addLimit);
    var deduction = basic + extra;

    var creditAllocated = byKey.credit + 0; // 신용카드 사용분 공제 상당액

    return {
      valid: salary > 0,
      salary: salary,
      under70: under70,
      threshold: threshold,
      total: total,
      excess: excess,
      credit: credit,
      debit: debit,
      market: market,
      transit: transit,
      culture: culture,
      calculated: calculated,
      baseLimit: baseLimit,
      addLimit: addLimit,
      basic: basic,
      over: over,
      extra: extra,
      deduction: deduction,
      byKey: byKey,
      creditPart: creditAllocated,
      // 최저사용금액까지 남은 금액(이 금액까지는 공제 대상 아님)
      toThreshold: Math.max(0, threshold - total)
    };
  }

  /* ---------------------------------------------------------
     3) 고향사랑기부금 세액공제
     - 10만 원 이하 100%
     - 10만 원 초과 20만 원 이하 44% (2026년 기부분부터)
     - 20만 원 초과 16.5% (특별재난지역 33%)
     - 답례품(기부 포인트)은 기부금의 30% 한도
  --------------------------------------------------------- */
  var HOMETOWN_MAX = 20000000;

  function calcHometown(input) {
    var amount = toNumber(input.amount);
    if (!isFinite(amount) || amount < 0) amount = 0;
    if (amount > HOMETOWN_MAX) amount = HOMETOWN_MAX;

    var disaster = !!input.disaster;
    var first = Math.min(amount, 100000);
    var second = Math.min(Math.max(amount - 100000, 0), 100000) * 0.44;
    var third = Math.max(amount - 200000, 0) * (disaster ? 0.33 : 0.165);
    var credit = first + second + third;
    var gift = amount * 0.30;
    var net = amount - credit - gift;

    return {
      amount: amount,
      disaster: disaster,
      first: first,
      second: second,
      third: third,
      credit: credit,
      gift: gift,
      net: net,
      creditRate: amount > 0 ? (credit / amount) * 100 : NaN,
      capped: toNumber(input.amount) > HOMETOWN_MAX
    };
  }

  /* ---------------------------------------------------------
     브라우저 코드
  --------------------------------------------------------- */
  var isBrowser = typeof document !== 'undefined' && typeof window !== 'undefined';

  if (!isBrowser) {
    module.exports = {
      toNumber: toNumber,
      won: won,
      calcPension: calcPension,
      calcCard: calcCard,
      calcHometown: calcHometown
    };
    return;
  }

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function setText(id, text, tone) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.classList.remove('pos', 'neg');
    if (tone) el.classList.add(tone);
  }

  function value(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }

  function toneOf(v) {
    if (!isFinite(v) || v === 0) return '';
    return v > 0 ? 'pos' : 'neg';
  }

  /* 입력값 콤마·숫자 정리 */
  function attachFormatting() {
    $$('input.money').forEach(function (input) {
      input.addEventListener('input', function () {
        var digits = input.value.replace(/[^\d]/g, '');
        if (digits.length > 15) digits = digits.slice(0, 15);
        input.value = digits ? Number(digits).toLocaleString('ko-KR') : '';
      });
    });

    $$('input.num').forEach(function (input) {
      input.addEventListener('input', function () {
        var digits = input.value.replace(/[^\d]/g, '');
        if (digits.length > 10) digits = digits.slice(0, 10);
        input.value = digits ? String(Number(digits)) : '';
      });
    });
  }

  /* 빠른 금액 버튼 */
  function attachChips() {
    $$('.chip[data-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-target'));
        if (!target) return;
        var current = toNumber(target.value);
        if (!isFinite(current)) current = 0;
        var next = current + Number(btn.getAttribute('data-add'));
        target.value = next.toLocaleString('ko-KR');
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.focus();
      });
    });

    $$('.chip[data-set]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-target'));
        if (!target) return;
        target.value = btn.getAttribute('data-set');
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.focus();
      });
    });

    $$('.chip[data-clear]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-clear'));
        if (!target) return;
        target.value = '';
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.focus();
      });
    });
  }

  function groupToggle(selector, attr, onChange) {
    var buttons = $$(selector);
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        buttons.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        onChange(btn.getAttribute(attr));
      });
    });
  }

  /* ---------------- 연금저축·IRP ---------------- */
  function renderPension() {
    var r = calcPension({ salary: value('pen-salary'), pension: value('pen-pension'), irp: value('pen-irp') });

    setText('pen-out-credit', r.credit > 0 ? won(r.credit) : '—');
    setText('pen-out-badge', r.credit > 0 ? '공제율 ' + pct(r.rate) + ' 적용' : '납입액을 입력하세요');
    setText('pen-out-rate', pct(r.rate));
    setText('pen-out-base', won(r.base));
    setText('pen-out-contrib', won(r.contributed));
    setText('pen-out-over', r.over > 0 ? won(r.over) : '없음', r.over > 0 ? 'neg' : '');
    setText('pen-out-remaining', won(r.remaining));
    setText('pen-out-extra', r.remaining > 0 ? won(r.extraCredit) : '한도 소진');

    var note = '총급여 5,500만 원 이하이므로 16.5%가 적용됩니다.';
    if (!r.highRate && r.salary > 0) {
      note = '총급여가 5,500만 원을 넘어 13.2%가 적용됩니다.';
    }
    if (r.salary === 0) {
      note = '총급여를 입력하면 적용 공제율이 정해집니다. 기본값은 13.2%(5,500만 원 초과)입니다.';
    } else if (r.over > 0) {
      note += ' 한도를 넘은 ' + won(r.over) + '은 세액공제 대상이 아니지만, 나중에 연금으로 받을 때 연금소득세가 면제됩니다.';
    }
    setText('pen-note', note);

    // 예시 표 강조(총급여 구간)
    var row = document.getElementById('pen-example-row');
    if (row) {
      row.textContent = r.highRate ? '5,500만 원 이하' : '5,500만 원 초과';
    }
  }

  /* ---------------- 카드 공제 ---------------- */
  var marginalRate = 16.5;

  function renderCard() {
    var r = calcCard({
      salary: value('card-salary'),
      credit: value('card-credit'),
      debit: value('card-debit'),
      market: value('card-market'),
      transit: value('card-transit'),
      culture: value('card-culture')
    });

    var saving = r.deduction * marginalRate / 100;

    setText('card-out-deduction', r.valid && r.deduction > 0 ? won(r.deduction) : '—');
    setText('card-out-saving', r.deduction > 0 ? '예상 절세액 약 ' + won(saving) : '예상 절세액 —');
    setText('card-out-threshold', won(r.threshold));
    setText('card-out-total', won(r.total));
    setText('card-out-excess', r.excess > 0 ? won(r.excess) : '없음');
    setText('card-out-basic', won(r.basic));
    setText('card-out-extra', r.extra > 0 ? won(r.extra) : '없음');
    setText('card-out-limit', won(r.baseLimit) + ' + ' + won(r.addLimit) + ' 추가');
    setText('card-out-tothreshold', r.toThreshold > 0 ? won(r.toThreshold) : '이미 넘었습니다');

    var rateNote = r.under70
      ? '총급여 7천만 원 이하: 기본한도 300만 원 + 추가한도 300만 원'
      : '총급여 7천만 원 초과: 기본한도 250만 원 + 추가한도 200만 원';
    setText('card-note', rateNote + ' 기준입니다. 소득공제는 세금이 아니라 과세표준을 줄여 주는 금액이라, 실제로 돌려받는 세금은 한계세율(' +
      pct(marginalRate) + ')을 곱한 금액에 가깝습니다.');
  }

  /* ---------------- 고향사랑기부 ---------------- */
  var disasterMode = false;

  function renderHometown() {
    var r = calcHometown({ amount: value('home-amount'), disaster: disasterMode });

    setText('home-out-credit', r.credit > 0 ? won(r.credit) : '—');
    setText('home-out-badge', r.amount > 0 ? '기부금의 ' + pct(r.creditRate) + ' 환급' : '기부 금액을 입력하세요');
    setText('home-out-amount', won(r.amount));
    setText('home-out-first', won(r.first));
    setText('home-out-second', won(r.second));
    setText('home-out-third', won(r.third));
    setText('home-out-gift', won(r.gift));
    setText('home-out-net', (r.net < 0 ? '+' : '') + won(Math.abs(r.net)), r.net <= 0 ? 'neg' : '');
    setText('home-out-netlabel', r.net <= 0 ? '실제로는 오히려 이득' : '내가 실제로 부담하는 금액');

    var note = r.disaster
      ? '특별재난지역 지자체(선포일부터 3개월 내 기부) 기준으로 20만 원 초과분에 33%를 적용했습니다.'
      : '우리 지역이 아닌 일반 지자체 기준입니다. 답례품은 지자체가 기부금의 30% 이내에서 기부 포인트로 지급합니다.';
    if (r.capped) note += ' 1인당 연간 한도는 2,000만 원이라 그 금액까지만 계산했습니다.';
    setText('home-note', note);
  }

  function captureDefaults() {
    window.__defaults = {};
    $$('input').forEach(function (input) {
      if (input.id) window.__defaults[input.id] = input.value;
    });
    $$('select').forEach(function (select) {
      if (select.id) window.__defaults[select.id] = select.value;
    });
  }

  function resetForm(name) {
    var form = document.getElementById('form-' + name);
    if (!form) return;
    $$('input, select', form).forEach(function (field) {
      if (field.id && Object.prototype.hasOwnProperty.call(window.__defaults, field.id)) {
        field.value = window.__defaults[field.id];
      }
    });
    if (name === 'card') {
      var sel = document.getElementById('card-mrate');
      if (sel) marginalRate = toNumber(sel.value);
    }
    if (name === 'hometown') {
      disasterMode = false;
      $$('[data-disaster]').forEach(function (b) {
        var on = b.getAttribute('data-disaster') === 'no';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    render();
  }

  function render() {
    if (document.getElementById('form-pension')) renderPension();
    if (document.getElementById('form-card')) renderCard();
    if (document.getElementById('form-hometown')) renderHometown();
  }

  function init() {
    captureDefaults();
    attachFormatting();
    attachChips();

    var select = document.getElementById('card-mrate');
    if (select) {
      select.addEventListener('change', function () {
        marginalRate = toNumber(select.value);
        renderCard();
      });
    }

    groupToggle('[data-disaster]', 'data-disaster', function (mode) {
      disasterMode = mode === 'yes';
      renderHometown();
    });

    $$('[data-reset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        resetForm(btn.getAttribute('data-reset'));
      });
    });

    $$('form[data-tool]').forEach(function (form) {
      form.addEventListener('input', function (e) {
        if (e.target && e.target.tagName === 'INPUT') render();
      });
      form.addEventListener('submit', function (e) { e.preventDefault(); });
    });

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
