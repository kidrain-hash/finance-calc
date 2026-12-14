/* =========================================================
   재테크·주식 계산기 — app.js
   외부 라이브러리 없이 동작하는 순수 자바스크립트.
   계산 함수는 아래 calc* 객체에 모아 두었고,
   Node에서도 검증할 수 있도록 module.exports 를 지원합니다.
   ========================================================= */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     숫자·표시 도우미
  --------------------------------------------------------- */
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

  function rate(value, digits) {
    if (!isFinite(value)) return '—';
    var d = typeof digits === 'number' ? digits : 2;
    var sign = value > 0 ? '+' : '';
    return sign + value.toFixed(d) + '%';
  }

  function wonCompact(value) {
    if (!isFinite(value) || value === 0) return '0';
    var abs = Math.abs(value);
    var sign = value < 0 ? '-' : '';
    if (abs >= 100000000) {
      var eok = abs / 100000000;
      return sign + (eok >= 10 ? Math.round(eok) : Math.round(eok * 10) / 10) + '억';
    }
    if (abs >= 10000) {
      return sign + Math.round(abs / 10000).toLocaleString('ko-KR') + '만';
    }
    return sign + Math.round(abs).toLocaleString('ko-KR');
  }

  /* ---------------------------------------------------------
     계산 로직 (DOM과 분리)
  --------------------------------------------------------- */

  /* 1) 물타기 */
  function calcAveraging(input) {
    var oldPrice = toNumber(input.oldPrice);
    var oldQty = Math.floor(toNumber(input.oldQty));
    var addPrice = toNumber(input.addPrice);

    if (!isFinite(oldPrice) || oldPrice < 0) oldPrice = 0;
    if (!isFinite(oldQty) || oldQty < 0) oldQty = 0;

    var addQty;
    var budget = 0;
    var leftover = 0;

    if (input.mode === 'amount') {
      budget = toNumber(input.addAmount);
      if (!isFinite(budget) || budget < 0) budget = 0;
      addQty = (isFinite(addPrice) && addPrice > 0) ? Math.floor(budget / addPrice) : 0;
      leftover = budget - addQty * addPrice;
    } else {
      addQty = Math.floor(toNumber(input.addQty));
      if (!isFinite(addQty) || addQty < 0) addQty = 0;
    }

    var addAmount = addQty * (isFinite(addPrice) ? addPrice : 0);
    var oldCost = oldPrice * oldQty;
    var totalQty = oldQty + addQty;
    var totalCost = oldCost + addAmount;
    var newAvg = totalQty > 0 ? totalCost / totalQty : NaN;
    var delta = isFinite(newAvg) && oldQty > 0 ? newAvg - oldPrice : NaN;
    var deltaRate = (isFinite(delta) && oldPrice > 0) ? (delta / oldPrice) * 100 : NaN;

    var current = toNumber(input.currentPrice);
    var hasCurrent = isFinite(current) && current > 0 && totalQty > 0;
    var marketValue = hasCurrent ? current * totalQty : NaN;
    var profit = hasCurrent ? (current - newAvg) * totalQty : NaN;
    var profitRate = hasCurrent && newAvg > 0 ? ((current - newAvg) / newAvg) * 100 : NaN;
    var oldProfitRate = hasCurrent && oldPrice > 0 ? ((current - oldPrice) / oldPrice) * 100 : NaN;

    return {
      valid: totalQty > 0 && isFinite(newAvg),
      newAvg: newAvg,
      totalQty: totalQty,
      totalCost: totalCost,
      addAmount: addAmount,
      addQty: addQty,
      leftover: leftover,
      budget: budget,
      delta: delta,
      deltaRate: deltaRate,
      current: hasCurrent ? current : null,
      marketValue: marketValue,
      profit: profit,
      profitRate: profitRate,
      oldProfitRate: oldProfitRate
    };
  }

  /* 2) 수익률·세금 */
  var US_DEDUCTION = 2500000;   // 해외주식 기본공제 (연 250만 원)
  var US_TAX_RATE = 0.22;       // 양도세 22% (지방소득세 포함)

  function calcReturns(input) {
    var buy = toNumber(input.buyPrice);
    var sell = toNumber(input.sellPrice);
    var qty = toNumber(input.qty);
    var feeRate = toNumber(input.feeRate);
    var taxRate = toNumber(input.taxRate);

    if (!isFinite(buy) || buy < 0) buy = 0;
    if (!isFinite(sell) || sell < 0) sell = 0;
    if (!isFinite(qty) || qty < 0) qty = 0;
    if (!isFinite(feeRate) || feeRate < 0) feeRate = 0;
    if (!isFinite(taxRate) || taxRate < 0) taxRate = 0;

    var buyAmount = buy * qty;
    var sellAmount = sell * qty;
    var buyFee = buyAmount * feeRate / 100;
    var sellFee = sellAmount * feeRate / 100;
    var totalFee = buyFee + sellFee;
    var gross = sellAmount - buyAmount;

    var tax = 0;
    var taxable = 0;

    if (input.market === 'foreign') {
      taxable = Math.max(0, gross - totalFee - US_DEDUCTION);
      tax = taxable * US_TAX_RATE;
    } else {
      tax = sellAmount * taxRate / 100;
      taxable = sellAmount;
    }

    var net = gross - totalFee - tax;
    var costBasis = buyAmount + buyFee;
    var netRate = costBasis > 0 ? (net / costBasis) * 100 : NaN;
    var grossRate = buyAmount > 0 ? (gross / buyAmount) * 100 : NaN;

    return {
      valid: buyAmount > 0 && sellAmount > 0,
      buyAmount: buyAmount,
      sellAmount: sellAmount,
      buyFee: buyFee,
      sellFee: sellFee,
      totalFee: totalFee,
      gross: gross,
      grossRate: grossRate,
      taxable: taxable,
      tax: tax,
      net: net,
      netRate: netRate
    };
  }

  /* 3) 복리 */
  function calcCompound(input) {
    var initial = toNumber(input.initial);
    var monthly = toNumber(input.monthly);
    var annual = toNumber(input.annualRate);
    var years = Math.floor(toNumber(input.years));

    if (!isFinite(initial) || initial < 0) initial = 0;
    if (!isFinite(monthly) || monthly < 0) monthly = 0;
    if (!isFinite(annual)) annual = 0;
    if (!isFinite(years) || years < 0) years = 0;
    if (years > 60) years = 60;
    if (annual < -99) annual = -99;

    var months = years * 12;
    var monthlyRate = Math.pow(1 + annual / 100, 1 / 12) - 1;

    var balance = initial;
    var series = [{ year: 0, balance: balance, principal: initial }];

    for (var m = 1; m <= months; m++) {
      balance = balance * (1 + monthlyRate) + monthly;
      if (m % 12 === 0) {
        series.push({ year: m / 12, balance: balance, principal: initial + monthly * m });
      }
    }

    var principal = initial + monthly * months;
    var gain = balance - principal;

    return {
      valid: months > 0 && (initial > 0 || monthly > 0),
      final: balance,
      principal: principal,
      gain: gain,
      totalRate: principal > 0 ? (gain / principal) * 100 : NaN,
      multiple: principal > 0 ? balance / principal : NaN,
      years: years,
      months: months,
      series: series
    };
  }

  /* 4) 대출 이자 */
  function calcLoan(input) {
    var principal = toNumber(input.principal);
    var annual = toNumber(input.rate);
    var term = toNumber(input.term);

    if (!isFinite(principal) || principal < 0) principal = 0;
    if (!isFinite(annual) || annual < 0) annual = 0;
    if (!isFinite(term) || term < 0) term = 0;

    var months = input.unit === 'month' ? Math.round(term) : Math.round(term * 12);
    if (months > 1200) months = 1200;

    var i = annual / 100 / 12;
    var firstPayment = 0;
    var lastPayment = 0;
    var totalInterest = 0;
    var monthlyInterest = principal * i;

    if (months <= 0 || principal <= 0) {
      return {
        valid: false, months: months, method: input.method,
        firstPayment: NaN, lastPayment: NaN, totalInterest: NaN,
        totalPayment: NaN, avgPayment: NaN, interestRatio: NaN,
        monthlyInterest: monthlyInterest
      };
    }

    if (input.method === 'principal') {
      var principalPart = principal / months;
      firstPayment = principalPart + principal * i;
      lastPayment = principalPart + principalPart * i;
      totalInterest = principal * i * (months + 1) / 2;
    } else if (input.method === 'bullet') {
      firstPayment = monthlyInterest;
      lastPayment = monthlyInterest; // 마지막 달에 원금을 별도 상환
      totalInterest = monthlyInterest * months;
    } else {
      if (i === 0) {
        firstPayment = principal / months;
      } else {
        var factor = Math.pow(1 + i, months);
        firstPayment = principal * i * factor / (factor - 1);
      }
      lastPayment = firstPayment;
      totalInterest = firstPayment * months - principal;
    }

    var totalPayment = principal + totalInterest;

    return {
      valid: true,
      months: months,
      method: input.method,
      firstPayment: firstPayment,
      lastPayment: lastPayment,
      totalInterest: totalInterest,
      totalPayment: totalPayment,
      avgPayment: totalPayment / months,
      interestRatio: totalPayment > 0 ? (totalInterest / totalPayment) * 100 : NaN,
      monthlyInterest: monthlyInterest
    };
  }

  /* ---------------------------------------------------------
     브라우저 전용 코드
  --------------------------------------------------------- */
  var isBrowser = typeof document !== 'undefined' && typeof window !== 'undefined';

  if (!isBrowser) {
    module.exports = {
      toNumber: toNumber,
      won: won,
      calcAveraging: calcAveraging,
      calcReturns: calcReturns,
      calcCompound: calcCompound,
      calcLoan: calcLoan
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

  function toneOf(value) {
    if (!isFinite(value) || value === 0) return '';
    return value > 0 ? 'pos' : 'neg';
  }

  /* --- 입력값 콤마 포맷 --- */
  function attachFormatting() {
    $$('input.money').forEach(function (input) {
      input.addEventListener('input', function () {
        var digits = input.value.replace(/[^\d]/g, '');
        if (digits.length > 15) digits = digits.slice(0, 15);
        input.value = digits ? Number(digits).toLocaleString('ko-KR') : '';
      });
    });

    $$('input.rate').forEach(function (input) {
      input.addEventListener('input', function (e) {
        var cleaned = input.value.replace(/[^\d.]/g, '');
        var parts = cleaned.split('.');
        if (parts.length > 2) cleaned = parts[0] + '.' + parts.slice(1).join('');
        if (cleaned.indexOf('.') !== -1) {
          var p = cleaned.split('.');
          cleaned = p[0] + '.' + p[1].slice(0, 3);
        }
        if (cleaned !== input.value) input.value = cleaned;
      });
      input.addEventListener('blur', function () {
        var v = toNumber(input.value);
        if (isFinite(v)) input.value = String(v);
      });
    });

    $$('input.num').forEach(function (input) {
      input.addEventListener('input', function () {
        var digits = input.value.replace(/[^\d]/g, '');
        if (digits.length > 10) digits = digits.slice(0, 10);
        var n = digits ? Number(digits) : '';
        if (n !== '' && String(n) !== input.value) input.value = String(n);
        if (n === '') input.value = '';
      });
    });
  }

  /* --- 빠른 금액 버튼 --- */
  function attachChips() {
    $$('.chip[data-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-target'));
        if (!target) return;
        var current = toNumber(target.value);
        if (!isFinite(current)) current = 0;
        var next = current + Number(btn.getAttribute('data-add'));
        if (target.classList.contains('money')) {
          target.value = next.toLocaleString('ko-KR');
        } else {
          target.value = String(next);
        }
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

  /* --- 세그먼트 토글 --- */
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

  /* =========================================================
     1. 물타기
  ========================================================= */
  var avgMode = 'qty';

  function readAveraging() {
    return {
      oldPrice: $('#avg-price').value,
      oldQty: $('#avg-qty').value,
      addPrice: $('#avg-add-price').value,
      mode: avgMode,
      addQty: $('#avg-add-qty').value,
      addAmount: $('#avg-add-amount').value,
      currentPrice: $('#avg-current').value
    };
  }

  function renderAveraging() {
    var r = calcAveraging(readAveraging());

    setText('avg-out-price', r.valid ? won(r.newAvg) : '—');

    if (r.valid && isFinite(r.delta) && r.delta !== 0) {
      var dir = r.delta < 0 ? '▼' : '▲';
      setText('avg-out-delta', dir + ' ' + won(Math.abs(r.delta)) + ' (' + rate(r.deltaRate) + ')');
    } else if (r.valid) {
      setText('avg-out-delta', '평단가 변동 없음');
    } else {
      setText('avg-out-delta', '평단가 변동 —');
    }

    setText('avg-out-qty', r.valid ? number(r.totalQty) + '주' : '—');
    setText('avg-out-cost', r.valid ? won(r.totalCost) : '—');
    setText('avg-out-add', r.valid ? won(r.addAmount) : '—');
    setText('avg-out-addqty', r.valid ? number(r.addQty) + '주' : '—');

    var plBox = $('#avg-pl-box');
    if (r.current) {
      plBox.hidden = false;
      setText('avg-out-value', won(r.marketValue));
      setText('avg-out-pl', (r.profit > 0 ? '+' : r.profit < 0 ? '-' : '') + won(Math.abs(r.profit)), toneOf(r.profit));
      setText('avg-out-rate', rate(r.profitRate), toneOf(r.profitRate));
      setText('avg-out-oldrate', rate(r.oldProfitRate), toneOf(r.oldProfitRate));
    } else {
      plBox.hidden = true;
    }

    var note = '수수료·세금은 반영하지 않은 단순 평균값입니다.';
    if (r.valid && r.leftover > 0) {
      note = '투자금 ' + won(r.budget) + ' 중 ' + won(r.addAmount) + '을 사용했습니다. ' +
             '남은 ' + won(r.leftover) + '은 1주 가격에 못 미쳐 계산에서 제외했습니다.';
    } else if (r.valid && avgMode === 'amount' && r.addQty === 0) {
      note = '투자금이 1주 가격보다 적어 추가 매수 수량이 0주입니다.';
    }
    setText('avg-note', note);

    // 오류 표시
    var addPrice = toNumber($('#avg-add-price').value);
    var addQtyEl = $('#avg-out-addqty');
    if (avgMode === 'amount' && (!isFinite(addPrice) || addPrice <= 0) && toNumber($('#avg-add-amount').value) > 0) {
      addQtyEl.textContent = '단가 필요';
    }
  }

  /* =========================================================
     2. 수익률·세금
  ========================================================= */
  var market = 'domestic';

  function readReturns() {
    return {
      market: market,
      buyPrice: $('#ret-buy').value,
      sellPrice: $('#ret-sell').value,
      qty: $('#ret-qty').value,
      feeRate: $('#ret-fee').value,
      taxRate: $('#ret-tax').value
    };
  }

  function renderReturns() {
    var r = calcReturns(readReturns());

    setText('ret-out-net', r.valid ? won(r.net) : '—');
    setText('ret-out-rate', r.valid ? '실질 수익률 ' + rate(r.netRate) : '실질 수익률 —');

    setText('ret-out-buy', r.valid ? won(r.buyAmount) : '—');
    setText('ret-out-sell', r.valid ? won(r.sellAmount) : '—');
    setText('ret-out-gross', r.valid ? (r.gross > 0 ? '+' : r.gross < 0 ? '-' : '') + won(Math.abs(r.gross)) : '—', toneOf(r.gross));
    setText('ret-out-fee', r.valid ? won(r.totalFee) : '—');
    setText('ret-out-tax', r.valid ? won(r.tax) : '—');

    var label = market === 'foreign' ? '양도세 (22%)' : '거래세';
    setText('ret-tax-label', label);
    setText('ret-hero-label', market === 'foreign' ? '세후 순수익 (양도세 반영)' : '세후 순수익 (거래세 반영)');

    var note = market === 'foreign'
      ? '매매차익에서 수수료와 연 250만 원 기본공제를 뺀 금액에 22%(지방세 포함)를 적용했습니다. 기본공제는 연간 모든 해외주식 손익을 합산해 한 번만 적용되므로, 다른 매매차익이 있다면 실제 세금은 더 커질 수 있습니다.'
      : '국내 주식은 개인 투자자의 양도차익에 양도소득세가 없으며, 매도 시 거래세만 부과됩니다. 거래세율은 코스피 0.15% 기준이니 코스닥·ETF는 증권사 안내를 확인하세요. 수수료율은 매수·매도 각각에 적용했습니다.';

    var noteEl = document.getElementById('ret-note');
    noteEl.textContent = note;
  }

  function applyMarket(next) {
    market = next;
    var isForeign = market === 'foreign';
    $('#ret-tax-field').hidden = isForeign;
    // 시장별 기본 수수료율 (사용자가 직접 수정한 값은 유지하지 않고 기본값으로 안내)
    $('#ret-fee').value = isForeign ? '0.25' : '0.015';
    if (!isForeign) $('#ret-tax').value = '0.15';
    renderReturns();
  }

  /* =========================================================
     3. 복리 + SVG 차트
  ========================================================= */
  function readCompound() {
    return {
      initial: $('#cmp-initial').value,
      monthly: $('#cmp-monthly').value,
      annualRate: $('#cmp-rate').value,
      years: $('#cmp-years').value
    };
  }

  // 차트 눈금용 "보기 좋은" 간격 (1·2·2.5·5·10 × 10^n)
  function niceStep(raw) {
    if (!(raw > 0)) return 1;
    var pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var n = raw / pow;
    var m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * pow;
  }

  function buildChart(series) {
    var container = $('#cmp-chart');
    if (!container) return;

    if (!series || series.length < 2) {
      container.innerHTML = '<p class="hint" style="padding:0">기간을 1년 이상 입력하면 차트가 표시됩니다.</p>';
      return;
    }

    var W = 440, H = 212;
    var padTop = 24, padBottom = 26, padLeft = 40, padRight = 10;
    var chartW = W - padLeft - padRight;
    var chartH = H - padTop - padBottom;

    var max = 0;
    series.forEach(function (p) { if (p.balance > max) max = p.balance; });
    if (!(max > 0)) max = 1;

    var n = series.length;
    var slot = chartW / n;
    var barW = Math.max(2, Math.min(30, slot * 0.62));

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="연도별 자산 성장 막대 차트" preserveAspectRatio="xMidYMid meet">');

    // 가로 눈금선: 금액은 왼쪽 여백에, 최댓값은 마지막 막대 위 값으로 안내
    var tickStep = niceStep(max / 4);
    for (var tv = tickStep; tv <= max * 0.999; tv += tickStep) {
      var gy = padTop + chartH - (tv / max) * chartH;
      svg.push('<line x1="' + padLeft + '" x2="' + W + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" stroke="#e3e8ef" stroke-width="1" stroke-dasharray="3 4"/>');
      svg.push('<text class="axis-text" x="' + (padLeft - 6) + '" y="' + (gy + 3).toFixed(1) + '" text-anchor="end">' + wonCompact(tv) + '</text>');
    }
    svg.push('<text class="axis-text" x="' + (padLeft - 6) + '" y="' + (padTop + chartH + 3).toFixed(1) + '" text-anchor="end">0</text>');
    svg.push('<line x1="' + padLeft + '" x2="' + W + '" y1="' + (padTop + chartH).toFixed(1) + '" y2="' + (padTop + chartH).toFixed(1) + '" stroke="#cdd5e0" stroke-width="1"/>');

    // 연도 눈금: 최대 7~8개만 표시해 겹치지 않게 한다.
    var labelStep = Math.max(1, Math.ceil(n / 7));

    series.forEach(function (p, idx) {
      var h = (p.balance / max) * chartH;
      if (h < 1 && p.balance > 0) h = 1;
      var x = padLeft + slot * idx + (slot - barW) / 2;
      var y = padTop + chartH - h;
      var isLast = idx === n - 1;
      var fill = isLast ? 'url(#barLast)' : 'url(#barFill)';

      svg.push('<g><title>' + p.year + '년: ' + won(p.balance) + ' (원금 ' + won(p.principal) + ')</title>');
      svg.push('<rect class="bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(4, barW / 3).toFixed(1) + '" fill="' + fill + '"/>');
      svg.push('</g>');

      var showLabel = (idx % labelStep === 0) || isLast; 
      if (idx !== 0 && idx !== n - 1 && (n - 1 - idx) < labelStep) showLabel = false;
      if (showLabel) {
        svg.push('<text class="axis-text" x="' + (x + barW / 2).toFixed(1) + '" y="' + (H - 7) + '" text-anchor="middle">' + p.year + '년</text>');
      }
    });

    svg.push('<defs>');
    svg.push('<linearGradient id="barFill" x1="0" y1="0" x2="0" y2="1">');
    svg.push('<stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#0d9488"/>');
    svg.push('</linearGradient>');
    svg.push('<linearGradient id="barLast" x1="0" y1="0" x2="0" y2="1">');
    svg.push('<stop offset="0%" stop-color="#1b4272"/><stop offset="100%" stop-color="#0b1f3a"/>');
    svg.push('</linearGradient>');
    svg.push('</defs>');
    svg.push('</svg>');

    container.innerHTML = svg.join('');
  }

  function renderCompound() {
    var r = calcCompound(readCompound());

    setText('cmp-out-total', r.valid ? won(r.final) : '—');
    setText('cmp-out-mult', r.valid ? '원금의 ' + (isFinite(r.multiple) ? r.multiple.toFixed(2) : '—') + '배' : '원금의 —');
    setText('cmp-out-principal', r.valid ? won(r.principal) : '—');
    setText('cmp-out-gain', r.valid ? won(r.gain) : '—', toneOf(r.gain));
    setText('cmp-out-rate', r.valid ? rate(r.totalRate) : '—', toneOf(r.totalRate));

    buildChart(r.valid ? r.series : null);
  }

  /* =========================================================
     4. 대출
  ========================================================= */
  var loanUnit = 'year';
  var loanMethod = 'equal';

  function readLoan() {
    return {
      principal: $('#loan-principal').value,
      rate: $('#loan-rate').value,
      term: $('#loan-term').value,
      unit: loanUnit,
      method: loanMethod
    };
  }

  var METHOD_HINT = {
    equal: '매월 원금과 이자를 합쳐 같은 금액을 냅니다. 초기 이자 비중이 큽니다.',
    principal: '매월 원금을 같게 나누고 남은 원금에 대한 이자를 더해 냅니다. 납입금이 매월 줄어듭니다.',
    bullet: '매월 이자만 내다가 만기에 원금을 한꺼번에 갚습니다.'
  };

  function renderLoan() {
    var r = calcLoan(readLoan());

    setText('loan-out-payment', r.valid ? won(r.firstPayment) : '—');
    setText('loan-out-interest', r.valid ? won(r.totalInterest) : '—');
    setText('loan-out-total', r.valid ? won(r.totalPayment) : '—');
    setText('loan-out-avg', r.valid ? won(r.avgPayment) : '—');
    setText('loan-out-ratio', r.valid ? r.interestRatio.toFixed(1) + '%' : '—');

    var heroLabel = '월 납입금';
    if (r.method === 'principal') heroLabel = '첫 달 납입금';
    if (r.method === 'bullet') heroLabel = '월 이자 (만기 원금 상환)';
    setText('loan-hero-label', heroLabel);

    var sub = '—';
    if (r.valid) {
      sub = '총 ' + number(r.months) + '회 납입';
      if (r.method === 'principal') {
        sub = '총 ' + number(r.months) + '회 · 마지막 달 ' + won(r.lastPayment);
      } else if (r.method === 'bullet') {
        sub = '총 ' + number(r.months) + '회 이자 + 만기 원금 ' + won(toNumber($('#loan-principal').value));
      }
    }
    setText('loan-out-sub', sub);
    setText('loan-method-hint', METHOD_HINT[r.method]);

    var note = '실제 금융사 조건(인지세, 중도상환수수료, 우대금리)에 따라 달라질 수 있습니다.';
    if (r.method === 'bullet') {
      note = '만기일시 상환은 매월 이자만 내고 마지막 달에 원금 전액을 갚는 구조입니다. 총 상환금액에는 만기 원금이 포함되어 있습니다.';
    } else if (r.method === 'principal') {
      note = '원금균등 상환은 매월 납입금이 조금씩 줄어듭니다. 총 이자는 원리금균등보다 적지만 초기 부담이 큽니다.';
    }
    setText('loan-note', note);
  }

  /* =========================================================
     탭 · 초기화 · 이벤트 연결
  ========================================================= */
  var TAB_NAMES = ['averaging', 'returns', 'compound', 'loan'];
  var defaults = {};

  function activateTab(name, updateHash) {
    if (TAB_NAMES.indexOf(name) === -1) name = 'averaging';
    $$('.tab').forEach(function (tab) {
      var on = tab.getAttribute('data-panel') === name;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
    });
    $$('.panel').forEach(function (panel) {
      var on = panel.id === 'panel-' + name;
      panel.classList.toggle('is-active', on);
      panel.hidden = !on;
    });
    if (updateHash !== false && history.pushState && location.hash !== '#' + name) {
      history.pushState({ tab: name }, '', '#' + name);
    }
    renderAll();
  }

  function renderAll() {
    renderAveraging();
    renderReturns();
    renderCompound();
    renderLoan();
  }

  function captureDefaults() {
    $$('input').forEach(function (input) {
      if (input.id) defaults[input.id] = input.value;
    });
  }

  function resetForm(name) {
    var form = document.getElementById('form-' + name);
    if (!form) return;
    $$('input', form).forEach(function (input) {
      if (input.id && Object.prototype.hasOwnProperty.call(defaults, input.id)) {
        input.value = defaults[input.id];
      }
    });

    if (name === 'averaging') {
      avgMode = 'qty';
      $$('[data-mode]').forEach(function (b) {
        var on = b.getAttribute('data-mode') === 'qty';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $('#avg-qty-field').hidden = false;
      $('#avg-amount-field').hidden = true;
    }

    if (name === 'returns') {
      market = 'domestic';
      $$('[data-market]').forEach(function (b) {
        var on = b.getAttribute('data-market') === 'domestic';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $('#ret-tax-field').hidden = false;
    }

    if (name === 'loan') {
      loanUnit = 'year';
      loanMethod = 'equal';
      $$('[data-term-unit]').forEach(function (b) {
        var on = b.getAttribute('data-term-unit') === 'year';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $$('[data-method]').forEach(function (b) {
        var on = b.getAttribute('data-method') === 'equal';
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $('#loan-term-unit').textContent = '년';
    }

    renderAll();
  }

  function attachEvents() {
    // 탭
    $$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        activateTab(tab.getAttribute('data-panel'));
      });
      tab.addEventListener('keydown', function (e) {
        var i = TAB_NAMES.indexOf(tab.getAttribute('data-panel'));
        var next = -1;
        if (e.key === 'ArrowRight') next = (i + 1) % TAB_NAMES.length;
        if (e.key === 'ArrowLeft') next = (i - 1 + TAB_NAMES.length) % TAB_NAMES.length;
        if (e.key === 'Home') next = 0;
        if (e.key === 'End') next = TAB_NAMES.length - 1;
        if (next >= 0) {
          e.preventDefault();
          activateTab(TAB_NAMES[next]);
          var btn = $('.tab[data-panel="' + TAB_NAMES[next] + '"]');
          if (btn) btn.focus();
        }
      });
    });

    // 상단 바로가기 (같은 페이지 안의 탭 링크만 처리하고, 다른 페이지 링크는 그대로 이동)
    $$('.quick-nav a').forEach(function (link) {
      link.addEventListener('click', function (e) {
        var href = link.getAttribute('href') || '';
        if (href.charAt(0) !== '#') return;
        e.preventDefault();
        var name = href.replace('#', '').replace('panel-', '');
        activateTab(name);
        var main = document.getElementById('main');
        if (main) main.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    // 물타기 모드
    groupToggle('[data-mode]', 'data-mode', function (mode) {
      avgMode = mode;
      $('#avg-qty-field').hidden = mode !== 'qty';
      $('#avg-amount-field').hidden = mode !== 'amount';
      renderAveraging();
    });

    // 시장 선택
    groupToggle('[data-market]', 'data-market', applyMarket);

    // 대출 단위·방식
    groupToggle('[data-term-unit]', 'data-term-unit', function (unit) {
      loanUnit = unit;
      $('#loan-term-unit').textContent = unit === 'year' ? '년' : '개월';
      if (unit === 'month' && toNumber($('#loan-term').value) <= 0) $('#loan-term').value = '360';
      renderLoan();
    });

    groupToggle('[data-method]', 'data-method', function (method) {
      loanMethod = method;
      renderLoan();
    });

    // 초기화
    $$('[data-reset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        resetForm(btn.getAttribute('data-reset'));
      });
    });

    // 실시간 계산
    var map = {
      'form-averaging': renderAveraging,
      'form-returns': renderReturns,
      'form-compound': renderCompound,
      'form-loan': renderLoan
    };

    Object.keys(map).forEach(function (formId) {
      var form = document.getElementById(formId);
      if (!form) return;
      form.addEventListener('input', function (e) {
        if (e.target && e.target.tagName === 'INPUT') map[formId]();
      });
      form.addEventListener('submit', function (e) { e.preventDefault(); });
    });
  }

  /* ---------------------------------------------------------
     시작
  --------------------------------------------------------- */
  function init() {
    captureDefaults();
    attachFormatting();
    attachChips();
    attachEvents();

    var hash = (location.hash || '').replace('#', '').replace('panel-', '');
    activateTab(TAB_NAMES.indexOf(hash) >= 0 ? hash : 'averaging', false);
    renderAll();
  }

  // 브라우저 뒤로/앞으로, 주소 해시 변경으로도 탭이 바뀌게 한다.
  function syncFromLocation() {
    var name = (location.hash || '').replace('#', '').replace('panel-', '');
    if (TAB_NAMES.indexOf(name) >= 0) activateTab(name, false);
  }
  window.addEventListener('popstate', syncFromLocation);
  window.addEventListener('hashchange', syncFromLocation);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
