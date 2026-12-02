// Tiny dependency-free SVG chart helpers shared by both pages.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const fmt = {
    int: n => n.toLocaleString('en-US'),
    money: n => n == null ? '—' : n >= 1e9 ? '$' + (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M' : n >= 1e3 ? '$' + Math.round(n / 1e3) + 'K' : '$' + n,
    compact: n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n),
    r1: n => n == null ? '—' : n.toFixed(1),
    r2: n => n == null ? '—' : n.toFixed(2),
  };

  // ---------- tooltip ----------
  let tip;
  function showTip(html, ev) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'status'); document.body.appendChild(tip); }
    tip.innerHTML = html; tip.style.opacity = 1;
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { if (tip) tip.style.opacity = 0; }
  function bindTip(node, html) {
    node.addEventListener('mousemove', e => showTip(html, e));
    node.addEventListener('mouseleave', hideTip);
  }

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function svgFor(host, w, h) {
    host.innerHTML = '';
    return el('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img' }, host);
  }
  // Bar path with 4px rounded data-end, square at the baseline.
  function hBarPath(x, y, w, h, r = 4) {
    r = Math.min(r, w, h / 2);
    return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  }
  function vBarPath(x, y, w, h, r = 4) {
    r = Math.min(r, h, w / 2);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function niceTicks(max, count = 4) {
    const raw = max / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    const out = []; for (let v = 0; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    if (out[out.length - 1] < max) out.push(+(out[out.length - 1] + step).toFixed(10));
    return out;
  }
  function onResize(host, draw) {
    draw();
    let last = host.clientWidth;
    new ResizeObserver(() => { if (host.clientWidth !== last) { last = host.clientWidth; draw(); } }).observe(host);
  }

  // ---------- horizontal bar ----------
  // data: [{label, value, tip, href, valueText}]
  function hbar(host, data, opt = {}) {
    onResize(host, () => {
      const W = Math.max(host.clientWidth, 280), row = opt.row || 26, labelW = opt.labelW || Math.min(170, W * 0.38);
      const valW = 56, top = 4, H = top + data.length * row + 4;
      const svg = svgFor(host, W, H);
      const max = opt.max || Math.max(...data.map(d => d.value));
      const plotW = W - labelW - valW;
      data.forEach((d, i) => {
        const y = top + i * row, bh = Math.min(16, row - 8), by = y + (row - bh) / 2;
        const g = el('g', { class: 'row' }, svg);
        const lblParent = d.href ? el('a', { href: d.href }, g) : g;
        const t = el('text', { x: labelW - 10, y: y + row / 2 + 4, 'text-anchor': 'end', class: 'lbl' }, lblParent);
        let label = d.label; if (label.length > 26) label = label.slice(0, 25) + '…';
        t.textContent = label;
        const w = Math.max(2, (d.value / max) * plotW);
        el('path', { d: hBarPath(labelW, by, w, bh), class: 'mark' + (d.alt ? ' alt' : '') }, g);
        const v = el('text', { x: labelW + w + 6, y: y + row / 2 + 4 }, g);
        v.textContent = d.valueText ?? (opt.fmt ? opt.fmt(d.value) : d.value);
        const hit = el('rect', { x: 0, y, width: W, height: row, class: 'hit' }, g);
        if (d.href) { hit.style.cursor = 'pointer'; hit.addEventListener('click', () => location.href = d.href); }
        if (d.tip) bindTip(hit, d.tip);
      });
      el('line', { x1: labelW, x2: labelW, y1: 0, y2: H, class: 'baseline' }, svg);
    });
  }

  // ---------- vertical bar ----------
  function vbar(host, data, opt = {}) {
    onResize(host, () => {
      const W = Math.max(host.clientWidth, 280), H = opt.height || 220;
      const m = { t: 10, r: 8, b: 26, l: 38 };
      const svg = svgFor(host, W, H);
      const max = Math.max(...data.map(d => d.value));
      const ticks = niceTicks(max), tmax = ticks[ticks.length - 1];
      const pw = W - m.l - m.r, ph = H - m.t - m.b, slot = pw / data.length;
      const bw = Math.max(3, Math.min(36, slot - 2));
      const Y = v => m.t + ph - (v / tmax) * ph;
      ticks.forEach(t => {
        el('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: t ? 'gridline' : 'baseline' }, svg);
        const tx = el('text', { x: m.l - 6, y: Y(t) + 4, 'text-anchor': 'end' }, svg); tx.textContent = opt.yfmt ? opt.yfmt(t) : t;
      });
      const every = Math.ceil(data.length / Math.floor(pw / 44));
      data.forEach((d, i) => {
        const x = m.l + i * slot + (slot - bw) / 2, h = Math.max(1, (d.value / tmax) * ph);
        el('path', { d: vBarPath(x, Y(0) - h, bw, h), class: 'mark' }, svg);
        if (i % every === 0) { const tx = el('text', { x: x + bw / 2, y: H - 8, 'text-anchor': 'middle' }, svg); tx.textContent = d.label; }
        const hit = el('rect', { x: m.l + i * slot, y: m.t, width: slot, height: ph, class: 'hit' }, svg);
        if (d.tip) bindTip(hit, d.tip);
      });
    });
  }

  // ---------- scatter ----------
  // pts: [{x, y, tip, hl}]
  function scatter(host, pts, opt = {}) {
    onResize(host, () => {
      const W = Math.max(host.clientWidth, 280), H = opt.height || 260;
      const m = { t: 10, r: 12, b: 38, l: 40 };
      const svg = svgFor(host, W, H);
      const [x0, x1] = opt.xDomain, [y0, y1] = opt.yDomain;
      const pw = W - m.l - m.r, ph = H - m.t - m.b;
      const X = v => m.l + ((v - x0) / (x1 - x0)) * pw, Y = v => m.t + ph - ((v - y0) / (y1 - y0)) * ph;
      (opt.yTicks || []).forEach(t => {
        el('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), class: 'gridline' }, svg);
        const tx = el('text', { x: m.l - 6, y: Y(t) + 4, 'text-anchor': 'end' }, svg); tx.textContent = opt.yfmt ? opt.yfmt(t) : t;
      });
      el('line', { x1: m.l, x2: W - m.r, y1: m.t + ph, y2: m.t + ph, class: 'baseline' }, svg);
      (opt.xTicks || []).forEach(t => {
        const tx = el('text', { x: X(t), y: m.t + ph + 16, 'text-anchor': 'middle' }, svg); tx.textContent = opt.xfmt ? opt.xfmt(t) : t;
      });
      const xl = el('text', { x: m.l + pw / 2, y: H - 4, 'text-anchor': 'middle' }, svg); xl.textContent = opt.xLabel || '';
      const yl = el('text', { x: 12, y: m.t + ph / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${m.t + ph / 2})` }, svg); yl.textContent = opt.yLabel || '';
      if (opt.trend) {
        const { a, b } = opt.trend;
        el('path', { d: `M${X(x0)},${Y(a + b * x0)}L${X(x1)},${Y(a + b * x1)}`, class: 'trend' }, svg);
      }
      const r = opt.r || 4;
      pts.filter(p => !p.hl).concat(pts.filter(p => p.hl)).forEach(p => {
        const c = el('circle', { cx: X(p.x), cy: Y(p.y), r: p.hl ? r + 1.5 : r, class: 'dot' + (p.hl ? ' hl' : '') }, svg);
        if (p.tip) { const hit = el('circle', { cx: X(p.x), cy: Y(p.y), r: r + 5, class: 'hit' }, svg); bindTip(hit, p.tip); }
        if (p.href) { c.style.cursor = 'pointer'; }
      });
    });
  }

  function linfit(pts) {
    const n = pts.length, mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    pts.forEach(p => { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; });
    const b = sxy / sxx; return { a: my - b * mx, b, r: sxy / Math.sqrt(sxx * syy) };
  }

  window.Viz = { hbar, vbar, scatter, linfit, fmt, esc, showTip, hideTip };
})();
