/**
 * Thư viện biểu đồ SVG thuần (Zero-dependency, chạy 100% offline)
 */
(function () {
  function fmtShort(v) {
    const abs = Math.abs(v);
    if (abs >= 1e9) return (v / 1e9).toFixed(1) + " tỷ";
    if (abs >= 1e6) return (v / 1e6).toFixed(0) + " tr";
    if (abs >= 1e3) return (v / 1e3).toFixed(0) + "k";
    return String(Math.round(v));
  }

  // 1. Biểu đồ điểm hòa vốn CVP
  function renderCVPChart(cvp) {
    const W = 680, H = 290, padL = 70, padR = 30, padT = 24, padB = 42;
    const maxQ = Math.max(cvp.totalQty * 1.25, cvp.bepQtyTotal * 1.35, 100);
    const avgPrice = cvp.totalRev / cvp.totalQty;
    const avgVar = cvp.totalVar / cvp.totalQty;
    const maxY = Math.max(maxQ * avgPrice, cvp.totalFixed + maxQ * avgVar, 100);

    const sx = (q) => padL + (q / maxQ) * (W - padL - padR);
    const sy = (y) => H - padB - (y / maxY) * (H - padT - padB);

    const x0 = sx(0), xMax = sx(maxQ);
    const yRevMax = sy(maxQ * avgPrice);
    const yFixed = sy(cvp.totalFixed);
    const yCostMax = sy(cvp.totalFixed + maxQ * avgVar);
    const xBep = sx(cvp.bepQtyTotal);
    const yBep = sy(cvp.bepRevTotal);
    const xAct = sx(cvp.totalQty);
    const yAct = sy(cvp.totalRev);

    return `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" fill="#f8fafc" stroke="#e2e8f0" />
        <line x1="${x0}" y1="${yFixed}" x2="${xMax}" y2="${yFixed}" stroke="#94a3b8" stroke-dasharray="5 4" stroke-width="1.5" />
        <line x1="${x0}" y1="${sy(0)}" x2="${xMax}" y2="${yRevMax}" stroke="#0284c7" stroke-width="2.5" />
        <line x1="${x0}" y1="${yFixed}" x2="${xMax}" y2="${yCostMax}" stroke="#dc2626" stroke-width="2.5" />

        <line x1="${xBep}" y1="${yBep}" x2="${xBep}" y2="${sy(0)}" stroke="#16a34a" stroke-dasharray="4 3" stroke-width="1.5" />
        <circle cx="${xBep}" cy="${yBep}" r="5.5" fill="#16a34a" stroke="#fff" stroke-width="2" />
        <text x="${Math.min(xBep + 8, W - 155)}" y="${Math.max(yBep - 8, 36)}" font-size="11.5" font-weight="700" fill="#15803d">
          Hòa vốn: ${fmtShort(cvp.bepRevTotal)}
        </text>

        <circle cx="${xAct}" cy="${yAct}" r="5" fill="#0284c7" stroke="#fff" stroke-width="2" />
        <text x="${Math.max(xAct - 115, padL + 6)}" y="${Math.max(yAct - 10, 36)}" font-size="11" font-weight="600" fill="#0369a1">
          Thực tế: ${fmtShort(cvp.totalRev)}
        </text>

        <text x="${padL - 8}" y="${yFixed + 4}" text-anchor="end" font-size="10.5" fill="#64748b">${fmtShort(cvp.totalFixed)}</text>
        <text x="${padL - 8}" y="${padT + 8}" text-anchor="end" font-size="10.5" fill="#64748b">${fmtShort(maxY)}</text>
        <text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="11.5" fill="#475569">Sản lượng tiêu thụ (chai)</text>

        <g transform="translate(${padL + 10}, ${padT + 14})">
          <rect width="12" height="3" y="-4" fill="#0284c7" /><text x="16" y="0" font-size="11" fill="#0f172a">Doanh thu</text>
          <rect x="92" width="12" height="3" y="-4" fill="#dc2626" /><text x="108" y="0" font-size="11" fill="#0f172a">Tổng chi phí</text>
          <rect x="198" width="12" height="3" y="-4" fill="#94a3b8" /><text x="214" y="0" font-size="11" fill="#0f172a">Định phí</text>
        </g>
      </svg>
    `;
  }

  // 2. Biểu đồ dòng tiền 4 Quý (Thu, Chi, Tồn quỹ cuối quý)
  function renderCashFlowChart(cashBudget, budgetYear) {
    const yr = budgetYear || 2027;
    const W = 680, H = 260, padL = 68, padR = 24, padT = 26, padB = 38;
    const maxVal = Math.max(
      ...cashBudget.flatMap((c) => [c.receipts, c.totalOut, c.endCash]),
      100
    ) * 1.15;
    const groupW = (W - padL - padR) / 4;
    const barW = 28;
    const sy = (v) => H - padB - (Math.max(0, v) / maxVal) * (H - padT - padB);
    const y0 = sy(0);

    let bars = "";
    cashBudget.forEach((c, i) => {
      const gx = padL + i * groupW + groupW / 2;
      const hIn = y0 - sy(c.receipts);
      const hOut = y0 - sy(c.totalOut);
      const hEnd = y0 - sy(c.endCash);
      bars += `
        <rect x="${gx - barW * 1.6}" y="${sy(c.receipts)}" width="${barW}" height="${hIn}" rx="3" fill="#0284c7" />
        <rect x="${gx - barW * 0.5}" y="${sy(c.totalOut)}" width="${barW}" height="${hOut}" rx="3" fill="#f97316" />
        <rect x="${gx + barW * 0.6}" y="${sy(c.endCash)}" width="${barW}" height="${hEnd}" rx="3" fill="#16a34a" />
        <text x="${gx}" y="${H - 12}" text-anchor="middle" font-size="12" font-weight="600" fill="#334155">Q${c.q}/${yr}</text>
        <text x="${gx + barW * 1.1}" y="${sy(c.endCash) - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="#15803d">${fmtShort(c.endCash)}</text>
      `;
    });

    return `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <line x1="${padL}" y1="${y0}" x2="${W - padR}" y2="${y0}" stroke="#cbd5e1" />
        <text x="${padL - 8}" y="${padT + 8}" text-anchor="end" font-size="10.5" fill="#64748b">${fmtShort(maxVal)}</text>
        <text x="${padL - 8}" y="${y0 + 4}" text-anchor="end" font-size="10.5" fill="#64748b">0</text>
        ${bars}
        <g transform="translate(${padL + 8}, 14)">
          <rect width="10" height="10" y="-8" fill="#0284c7" rx="2" /><text x="14" y="0" font-size="11" fill="#0f172a">Tiền thu trong quý</text>
          <rect x="135" width="10" height="10" y="-8" fill="#f97316" rx="2" /><text x="149" y="0" font-size="11" fill="#0f172a">Tổng tiền chi</text>
          <rect x="245" width="10" height="10" y="-8" fill="#16a34a" rx="2" /><text x="259" y="0" font-size="11" fill="#0f172a">Tiền tồn cuối quý</text>
        </g>
      </svg>
    `;
  }

  // 3. Biểu đồ thác nước (Waterfall) Biến động lợi nhuận
  function renderWaterfallChart(v) {
    const W = 720, H = 260, padL = 70, padR = 20, padT = 26, padB = 64;
    const cols = [
      { label: "LN Kế hoạch", val: v.budgetNetProfit, isTotal: true },
      ...v.items.filter((i) => Math.abs(i.profitImpact) > 0.5).map((i) => ({
        label: i.code.replace("Biến động ", ""),
        val: i.profitImpact,
        isTotal: false,
      })),
      { label: "LN Thực tế", val: v.actualProfitReconciled, isTotal: true },
    ];

    let running = 0;
    const barsData = cols.map((c) => {
      if (c.isTotal) {
        const res = { label: c.label, start: 0, end: c.val, val: c.val, isTotal: true };
        running = c.val;
        return res;
      }
      const start = running;
      const end = running + c.val;
      running = end;
      return { label: c.label, start, end, val: c.val, isTotal: false };
    });

    const allY = barsData.flatMap((b) => [b.start, b.end, 0]);
    const minY = Math.min(...allY) * 1.15;
    const maxY = Math.max(...allY, 100) * 1.15;
    const range = maxY - minY || 1;
    const sy = (y) => H - padB - ((y - minY) / range) * (H - padT - padB);
    const colW = (W - padL - padR) / barsData.length;
    const bw = Math.min(44, colW * 0.62);

    let svgBars = `<line x1="${padL}" y1="${sy(0)}" x2="${W - padR}" y2="${sy(0)}" stroke="#94a3b8" stroke-dasharray="3 3" />`;
    barsData.forEach((b, idx) => {
      const cx = padL + idx * colW + colW / 2;
      const top = sy(Math.max(b.start, b.end));
      const bot = sy(Math.min(b.start, b.end));
      const h = Math.max(3, bot - top);
      const fill = b.isTotal ? "#0284c7" : b.val >= 0 ? "#16a34a" : "#dc2626";
      const shortLabel = b.label.length > 14 ? b.label.slice(0, 13) + "…" : b.label;
      svgBars += `
        <rect x="${cx - bw / 2}" y="${top}" width="${bw}" height="${h}" rx="3" fill="${fill}" />
        <text x="${cx}" y="${top - 5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${fill}">${fmtShort(b.val)}</text>
        <text x="${cx}" y="${H - padB + 14}" text-anchor="end" transform="rotate(-28 ${cx} ${H - padB + 14})" font-size="10" fill="#334155">${shortLabel}</text>
      `;
    });

    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svgBars}</svg>`;
  }

  // 4. Biểu đồ giao điểm Tự thổi vỏ vs. Mua ngoài (#6)
  function renderMakeBuyChart(mb) {
    const W = 660, H = 260, padL = 74, padR = 26, padT = 24, padB = 40;
    const maxQ = Math.max(mb.annualQty * 1.4, (mb.indifferenceQty || 0) * 1.4, 1000);
    const maxY = Math.max(maxQ * mb.buyPrice, mb.annualFixedMake + maxQ * mb.varMakePerUnit, 1000);
    const sx = (q) => padL + (q / maxQ) * (W - padL - padR);
    const sy = (y) => H - padB - (y / maxY) * (H - padT - padB);

    let indiffMark = "";
    if (mb.indifferenceQty && mb.indifferenceQty > 0 && mb.indifferenceQty <= maxQ) {
      const ix = sx(mb.indifferenceQty);
      const iy = sy(mb.indifferenceQty * mb.buyPrice);
      indiffMark = `
        <line x1="${ix}" y1="${iy}" x2="${ix}" y2="${sy(0)}" stroke="#16a34a" stroke-dasharray="4 3" />
        <circle cx="${ix}" cy="${iy}" r="5.5" fill="#16a34a" stroke="#fff" stroke-width="2" />
        <text x="${Math.min(ix + 8, W - 180)}" y="${Math.max(iy - 8, 34)}" font-size="11" font-weight="700" fill="#15803d">
          Bàng quan: ${fmtShort(mb.indifferenceQty)} vỏ
        </text>
      `;
    }

    return `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" fill="#f8fafc" stroke="#e2e8f0" />
        <line x1="${sx(0)}" y1="${sy(0)}" x2="${sx(maxQ)}" y2="${sy(maxQ * mb.buyPrice)}" stroke="#f97316" stroke-width="2.5" />
        <line x1="${sx(0)}" y1="${sy(mb.annualFixedMake)}" x2="${sx(maxQ)}" y2="${sy(mb.annualFixedMake + maxQ * mb.varMakePerUnit)}" stroke="#0284c7" stroke-width="2.5" />
        ${indiffMark}
        <line x1="${sx(mb.annualQty)}" y1="${padT}" x2="${sx(mb.annualQty)}" y2="${sy(0)}" stroke="#64748b" stroke-dasharray="3 3" />
        <text x="${sx(mb.annualQty)}" y="${padT + 12}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#334155">Nhu cầu hiện tại</text>
        <text x="${W / 2}" y="${H - 8}" text-anchor="middle" font-size="11.5" fill="#475569">Sản lượng vỏ chai / năm</text>
        <g transform="translate(${padL + 10}, ${H - padB - 10})">
          <rect width="12" height="3" y="-4" fill="#f97316" /><text x="16" y="0" font-size="11" fill="#0f172a">Chi phí mua ngoài (gồm ship)</text>
          <rect x="195" width="12" height="3" y="-4" fill="#0284c7" /><text x="211" y="0" font-size="11" fill="#0f172a">Chi phí tự thổi vỏ</text>
        </g>
      </svg>
    `;
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Charts = {
    renderCVPChart,
    renderCashFlowChart,
    renderWaterfallChart,
    renderMakeBuyChart,
  };
})();
