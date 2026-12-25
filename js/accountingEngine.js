/**
 * Bộ máy tính toán Kế toán Quản trị (Accounting Engine)
 * Bám sát 100% tài liệu dac_ta_cong_thuc_tinh_toan.md (EM 4736)
 */
(function () {
  function sum(arr, fn) {
    return arr.reduce((acc, x) => acc + (Number(fn ? fn(x) : x) || 0), 0);
  }

  function safeDiv(a, b) {
    if (!b || !isFinite(b)) return 0;
    return a / b;
  }

  // Lấy định mức chuẩn của 1 SKU
  function getBom(state, skuId) {
    return state.bom_standards.find((b) => b.sku_id === skuId) || {
      sku_id: skuId,
      std_qty_vo: 1, std_price_vo: 0,
      std_qty_nap: 1, std_price_nap: 0,
      std_qty_tem: 1, std_price_tem: 0,
      std_qty_thung: 1 / 24, std_price_thung: 0,
      std_labor_hours: 0, std_labor_rate: 0,
      std_machine_hours: 0,
      std_var_oh_rate: 0, std_fixed_oh_rate: 0,
    };
  }

  // Tính chi phí sản xuất định mức 1 chai (Zđv) & biến phí SX định mức
  function getStandardUnitCost(state, skuId) {
    const b = getBom(state, skuId);
    const mat =
      b.std_qty_vo * b.std_price_vo +
      b.std_qty_nap * b.std_price_nap +
      b.std_qty_tem * b.std_price_tem +
      b.std_qty_thung * b.std_price_thung;
    const labor = b.std_labor_hours * b.std_labor_rate;
    const varOh = b.std_labor_hours * b.std_var_oh_rate;
    const fixedOh = b.std_machine_hours * b.std_fixed_oh_rate;
    return {
      mat,
      labor,
      varOh,
      fixedOh,
      varProd: mat + labor + varOh,
      fullProd: mat + labor + varOh + fixedOh,
    };
  }

  // Tách chi phí hỗn hợp (Chương 3): Cực đại – Cực tiểu & Bình phương bé nhất
  function separateMixedCost(state, method) {
    // Gom các kỳ có cả số giờ máy thực tế > 0 và tổng chi phí điện & bảo trì > 0 (cộng dồn nhiều chứng từ/tháng)
    const points = [];
    state.periods.forEach((p) => {
      const logs = state.production_logs.filter((l) => l.period_id === p.period_id);
      const finRows = state.finance_ledger.filter((f) => f.period_id === p.period_id);
      const x = sum(logs, (l) => l.actual_machine_hours);
      const y = sum(finRows, (f) => f.mixed_utility_maint_cost);
      if (x > 0 && y > 0) {
        points.push({ period_id: p.period_id, label: p.label, x, y });
      }
    });

    if (points.length < 2) {
      return {
        hasData: false,
        method: method || "least_squares",
        points,
        b: 0,
        a: 0,
        note: "Cần ít nhất 2 kỳ có số liệu giờ máy (Sản xuất) và tiền điện & bảo trì (Kế toán TC) để tách chi phí hỗn hợp.",
      };
    }

    let b = 0;
    let a = 0;
    const usedMethod = method === "high_low" ? "high_low" : "least_squares";

    if (usedMethod === "high_low") {
      let minPt = points[0];
      let maxPt = points[0];
      points.forEach((pt) => {
        if (pt.x < minPt.x) minPt = pt;
        if (pt.x > maxPt.x) maxPt = pt;
      });
      b = safeDiv(maxPt.y - minPt.y, maxPt.x - minPt.x);
      a = maxPt.y - b * maxPt.x;
    } else {
      const n = points.length;
      const sumX = sum(points, (p) => p.x);
      const sumY = sum(points, (p) => p.y);
      const sumX2 = sum(points, (p) => p.x * p.x);
      const sumXY = sum(points, (p) => p.x * p.y);
      const denom = n * sumX2 - sumX * sumX;
      b = safeDiv(n * sumXY - sumX * sumY, denom);
      a = safeDiv(sumY - b * sumX, n);
    }

    return {
      hasData: true,
      method: usedMethod,
      points,
      b: Math.max(0, b),
      a: Math.max(0, a),
      note: "",
    };
  }

  // Lọc danh sách period_id theo phạm vi (1 tháng, 1 quý, hoặc cả năm của năm đang chọn)
  function resolvePeriodIds(state, scope, year) {
    const activePeriod = state.periods.find((p) => p.period_id === state.active_period_id) || state.periods[0];
    const targetYear = Number(year) || (activePeriod ? Number(activePeriod.year) : 2026);
    const yearPeriods = state.periods.filter((p) => Number(p.year) === targetYear);

    if (!scope || scope === "year") {
      return yearPeriods.map((p) => p.period_id);
    }
    if (scope.startsWith("Q")) {
      const q = Number(scope.slice(1));
      return yearPeriods.filter((p) => Number(p.quarter) === q).map((p) => p.period_id);
    }
    return [scope];
  }

  function getForecastsForYear(state, budgetYear) {
    const y = Number(budgetYear) || (window.AquaERP.Store.getActiveYear() + 1);
    return (state.sales_forecasts || []).filter((f) => (Number(f.budget_year) || 2027) === y);
  }

  // #BCTC: Báo cáo tài chính & Báo cáo theo Số dư đảm phí
  function computeBCTC(state, scope, year) {
    const pids = resolvePeriodIds(state, scope, year);
    const sales = state.sales_entries.filter((r) => pids.includes(r.period_id));
    const procs = state.procurement_entries.filter((r) => pids.includes(r.period_id));
    const prods = state.production_logs.filter((r) => pids.includes(r.period_id));
    const hrs = state.hr_timesheets.filter((r) => pids.includes(r.period_id));
    const fins = state.finance_ledger.filter((r) => pids.includes(r.period_id));

    const hasData = sales.length > 0 || prods.length > 0 || fins.length > 0;
    const mixed = separateMixedCost(state, "least_squares");
    const totalMachineHours = sum(prods, (r) => r.actual_machine_hours);

    // Đơn giá mua thực tế bình quân vỏ chai (gồm phí ship)
    const voProcs = procs.filter((p) => p.material_id === "VT-VO");
    const voQty = sum(voProcs, (p) => p.purchased_qty);
    const voTotalCost = sum(voProcs, (p) => p.purchased_qty * p.actual_unit_price + (p.inbound_freight_cost || 0));
    const avgVoActualPrice = voQty > 0 ? voTotalCost / voQty : 0;

    const bySku = state.products.map((prod) => {
      const sRows = sales.filter((r) => r.sku_id === prod.sku_id);
      const pRows = prods.filter((r) => r.sku_id === prod.sku_id);
      const hRows = hrs.filter((r) => r.sku_id === prod.sku_id);
      const b = getBom(state, prod.sku_id);

      const qtySold = sum(sRows, (r) => r.actual_qty);
      const revenue = sum(sRows, (r) => r.actual_qty * r.actual_price);
      const avgPrice = safeDiv(revenue, qtySold);
      const varSelling = sum(sRows, (r) => r.actual_var_selling_cost);

      const qtyGood = sum(pRows, (r) => r.good_output_qty);
      const voUsed = sum(pRows, (r) => r.actual_vo_used);
      const machHours = sum(pRows, (r) => r.actual_machine_hours);

      // Chi phí vật tư thực tế (vỏ tính theo giá thực tế nếu có, phụ liệu còn lại theo định mức chuẩn)
      const voUnitPrice = avgVoActualPrice > 0 ? avgVoActualPrice : b.std_price_vo;
      const otherMatPerUnit =
        b.std_qty_nap * b.std_price_nap +
        b.std_qty_tem * b.std_price_tem +
        b.std_qty_thung * b.std_price_thung;
      const matCost = voUsed * voUnitPrice + qtyGood * otherMatPerUnit;
      const laborCost = sum(hRows, (r) => r.actual_labor_cost);
      const varOhCost = mixed.hasData
        ? machHours * mixed.b
        : sum(hRows, (r) => r.actual_labor_hours) * b.std_var_oh_rate;

      // Quy đổi biến phí sản xuất về sản lượng tiêu thụ
      const varProdPerUnit = qtyGood > 0
        ? (matCost + laborCost + varOhCost) / qtyGood
        : getStandardUnitCost(state, prod.sku_id).varProd;
      const varSellingPerUnit = safeDiv(varSelling, qtySold);
      const totalVarUnit = varProdPerUnit + varSellingPerUnit;
      const totalVarCost = qtySold * totalVarUnit;
      const cm = revenue - totalVarCost;
      const cmUnit = avgPrice - totalVarUnit;

      return {
        sku_id: prod.sku_id,
        sku_name: prod.sku_name,
        qtySold,
        qtyGood,
        revenue,
        avgPrice,
        varProdPerUnit,
        varSellingPerUnit,
        totalVarUnit,
        totalVarCost,
        cm,
        cmUnit,
        cmRatio: safeDiv(cm, revenue) * 100,
        matCost,
        laborCost,
        varOhCost,
        varSelling,
        machHours,
      };
    });

    const totalRevenue = sum(bySku, (x) => x.revenue);
    const totalQtySold = sum(bySku, (x) => x.qtySold);
    const totalVarCost = sum(bySku, (x) => x.totalVarCost);
    const totalCM = totalRevenue - totalVarCost;

    const fixedOh = sum(fins, (f) => f.actual_fixed_oh_total);
    const fixedSga = sum(fins, (f) => f.actual_fixed_sga_total);
    const indirectSalary = sum(hrs, (h) => h.indirect_salary_cost);
    const distinctMonths = new Set(fins.map((f) => f.period_id)).size || pids.length;
    const mixedFixed = mixed.hasData ? mixed.a * distinctMonths : sum(fins, (f) => f.mixed_utility_maint_cost);
    const totalFixedCost = fixedOh + fixedSga + indirectSalary + mixedFixed;
    const operatingProfit = totalCM - totalFixedCost;

    const cogs = sum(bySku, (x) => x.qtySold * x.varProdPerUnit) + fixedOh + mixedFixed;
    const grossProfit = totalRevenue - cogs;
    const totalSga = sum(bySku, (x) => x.varSelling) + fixedSga + indirectSalary;

    return {
      hasData,
      periodCount: fins.length || pids.length,
      totalQtySold,
      totalRevenue,
      totalVarCost,
      totalCM,
      cmRatio: safeDiv(totalCM, totalRevenue) * 100,
      fixedOh,
      fixedSga,
      indirectSalary,
      mixedFixed,
      totalFixedCost,
      operatingProfit,
      cogs,
      grossProfit,
      totalSga,
      totalMachineHours,
      bySku,
    };
  }

  // #1: Phân tích Hòa vốn (CVP) đa sản phẩm, Thời gian hòa vốn, LN mục tiêu, SDAT, DOL
  function computeCVP(state, opts) {
    const o = Object.assign(
      {
        scope: "year",
        mixedMethod: "least_squares",
        targetProfit: 0,
        priceDeltaPct: 0,
        varCostDeltaPct: 0,
        fixedCostDeltaPct: 0,
      },
      opts || {}
    );

    const bctc = computeBCTC(state, o.scope);
    const mixed = separateMixedCost(state, o.mixedMethod);
    const daysInScope = o.scope === "year" ? 365 : o.scope.startsWith("Q") ? 90 : 30;

    if (!bctc.hasData || bctc.totalQtySold <= 0) {
      return { hasData: false, mixed };
    }

    const totalFixed = bctc.totalFixedCost * (1 + o.fixedCostDeltaPct / 100);
    const skuRows = bctc.bySku.map((r) => {
      const price = r.avgPrice * (1 + o.priceDeltaPct / 100);
      const varUnit = r.totalVarUnit * (1 + o.varCostDeltaPct / 100);
      const cmUnit = price - varUnit;
      const rev = r.qtySold * price;
      const cm = r.qtySold * cmUnit;
      const qtyShare = safeDiv(r.qtySold, bctc.totalQtySold);
      const revShare = safeDiv(rev, sum(bctc.bySku, (k) => k.qtySold * k.avgPrice * (1 + o.priceDeltaPct / 100)));
      return {
        sku_id: r.sku_id,
        sku_name: r.sku_name,
        qtySold: r.qtySold,
        price,
        varUnit,
        cmUnit,
        cmRatio: safeDiv(cmUnit, price) * 100,
        rev,
        cm,
        qtySharePct: qtyShare * 100,
        revSharePct: revShare * 100,
      };
    });

    const totalRev = sum(skuRows, (r) => r.rev);
    const totalVar = sum(skuRows, (r) => r.qtySold * r.varUnit);
    const totalCM = totalRev - totalVar;
    const profit = totalCM - totalFixed;
    const avgCMUnit = safeDiv(totalCM, bctc.totalQtySold);
    const avgCMRatio = safeDiv(totalCM, totalRev);

    const bepQtyTotal = avgCMUnit > 0 ? totalFixed / avgCMUnit : 0;
    const bepRevTotal = avgCMRatio > 0 ? totalFixed / avgCMRatio : 0;
    const bepDays = bctc.totalQtySold > 0 ? (bepQtyTotal / bctc.totalQtySold) * daysInScope : 0;

    const targetQty = avgCMUnit > 0 ? (totalFixed + o.targetProfit) / avgCMUnit : 0;
    const targetRev = avgCMRatio > 0 ? (totalFixed + o.targetProfit) / avgCMRatio : 0;

    const marginOfSafety = totalRev - bepRevTotal;
    const marginOfSafetyPct = safeDiv(marginOfSafety, totalRev) * 100;
    const dol = profit > 0 ? totalCM / profit : null;

    const skuWithBep = skuRows.map((r) => {
      const bepQty = bepQtyTotal * (r.qtySharePct / 100);
      return Object.assign({}, r, {
        bepQty,
        bepRev: bepQty * r.price,
      });
    });

    return {
      hasData: true,
      mixed,
      daysInScope,
      totalQty: bctc.totalQtySold,
      totalRev,
      totalVar,
      totalCM,
      totalFixed,
      profit,
      avgCMUnit,
      avgCMRatioPct: avgCMRatio * 100,
      bepQtyTotal,
      bepRevTotal,
      bepDays,
      targetProfit: o.targetProfit,
      targetQty,
      targetRev,
      marginOfSafety,
      marginOfSafetyPct,
      dol,
      skus: skuWithBep,
    };
  }

  // #2: Dự toán tổng thể 4 Quý & Cân đối dòng tiền (lập cho Năm đang xem + 1)
  function computeMasterBudget(state, overrides) {
    const budgetYear = (overrides && overrides.budgetYear) || (window.AquaERP.Store.getActiveYear() + 1);
    const forecasts = getForecastsForYear(state, budgetYear);
    if (!forecasts || forecasts.length === 0) {
      return { hasData: false, budgetYear };
    }

    const fa = state.finance_assumptions;
    const pp = state.procurement_policies;
    const prodPol = state.production_policies;

    const collectCurr = overrides && overrides.collectCurrentPct !== undefined
      ? overrides.collectCurrentPct / 100
      : (forecasts[0].collect_current_pct || 60) / 100;
    const collectNext = 1 - collectCurr;
    const payCurr = (pp.pay_current_pct || 60) / 100;
    const payNext = 1 - payCurr;
    const minCash = overrides && overrides.minCash !== undefined ? overrides.minCash : (fa.min_cash_balance || 0);
    const annualRate = overrides && overrides.interestRatePct !== undefined
      ? overrides.interestRatePct
      : (fa.loan_interest_rate_pct || 12);
    const qRate = annualRate / 100 / 4;

    const fgPct = (prodPol.fg_target_stock_pct || 15) / 100;
    const nvlPct = (pp.target_stock_pct || 10) / 100;

    // Tổng hợp theo 4 quý
    const quarters = [1, 2, 3, 4].map((q) => {
      const rows = forecasts.filter((f) => Number(f.quarter) === q);
      const salesQty = sum(rows, (r) => r.forecast_qty);
      const salesRev = sum(rows, (r) => r.forecast_qty * r.forecast_price);
      const varSga = sum(rows, (r) => r.forecast_qty * (r.forecast_var_selling_rate || 0));
      // Tính định mức trung bình có trọng số cho quý
      let stdMatUnit = 0, stdLaborHours = 0, stdLaborCost = 0, stdVarOh = 0, stdFullUnit = 0;
      rows.forEach((r) => {
        const sc = getStandardUnitCost(state, r.sku_id);
        const b = getBom(state, r.sku_id);
        stdMatUnit += r.forecast_qty * sc.mat;
        stdLaborHours += r.forecast_qty * b.std_labor_hours;
        stdLaborCost += r.forecast_qty * sc.labor;
        stdVarOh += r.forecast_qty * sc.varOh;
        stdFullUnit += r.forecast_qty * sc.fullProd;
      });
      return {
        q,
        salesQty,
        salesRev,
        varSga,
        avgMatPerUnit: safeDiv(stdMatUnit, salesQty),
        avgLaborHoursPerUnit: safeDiv(stdLaborHours, salesQty),
        avgLaborCostPerUnit: safeDiv(stdLaborCost, salesQty),
        avgVarOhPerUnit: safeDiv(stdVarOh, salesQty),
        avgFullProdPerUnit: safeDiv(stdFullUnit, salesQty),
      };
    });

    // Bảng 1B: Phải thu khách hàng
    const cashReceipts = [];
    let prevRev = 0;
    quarters.forEach((qd, idx) => {
      const fromPrev = idx === 0 ? (fa.opening_ar || 0) : prevRev * collectNext;
      const fromCurr = qd.salesRev * collectCurr;
      cashReceipts.push({ q: qd.q, fromPrev, fromCurr, total: fromPrev + fromCurr });
      prevRev = qd.salesRev;
    });
    const endingAR = quarters[3].salesRev * collectNext;

    // Bảng 2: Dự toán Sản xuất (tồn đầu kỳ Q1 lấy từ tồn cuối tháng 12 năm liền trước)
    const prevDecPid = `${budgetYear - 1}-T12`;
    const lastLogs = state.production_logs.filter((l) => l.period_id === prevDecPid);
    const openFgQty = sum(lastLogs, (l) => l.ending_fg_qty) || Math.round(quarters[0].salesQty * fgPct);
    const prodBudget = [];
    let prevEndFg = openFgQty;
    quarters.forEach((qd, idx) => {
      const nextSales = idx < 3 ? quarters[idx + 1].salesQty : quarters[0].salesQty;
      const endFg = Math.round(nextSales * fgPct);
      const begFg = prevEndFg;
      const prodQty = Math.max(0, qd.salesQty + endFg - begFg);
      prodBudget.push({ q: qd.q, salesQty: qd.salesQty, endFg, begFg, prodQty });
      prevEndFg = endFg;
    });

    // Bảng 3: Dự toán NVLTT (tính theo giá trị & số lượng vỏ tương đương)
    const matBudget = [];
    let prevEndNvlVal = fa.opening_inventory_nvl || Math.round(prodBudget[0].prodQty * quarters[0].avgMatPerUnit * nvlPct);
    quarters.forEach((qd, idx) => {
      const matNeedCost = prodBudget[idx].prodQty * qd.avgMatPerUnit;
      const nextNeedCost = idx < 3
        ? prodBudget[idx + 1].prodQty * quarters[idx + 1].avgMatPerUnit
        : prodBudget[0].prodQty * quarters[0].avgMatPerUnit;
      const endNvlVal = nextNeedCost * nvlPct;
      const begNvlVal = prevEndNvlVal;
      const purchaseCost = Math.max(0, matNeedCost + endNvlVal - begNvlVal);
      matBudget.push({ q: qd.q, matNeedCost, endNvlVal, begNvlVal, purchaseCost });
      prevEndNvlVal = endNvlVal;
    });
    const endingNvlVal = matBudget[3].endNvlVal;

    // Bảng 4: Dự toán Phải trả nhà cung cấp
    const cashPayables = [];
    let prevPurch = 0;
    matBudget.forEach((mb, idx) => {
      const fromPrev = idx === 0 ? (fa.opening_ap || 0) : prevPurch * payNext;
      const fromCurr = mb.purchaseCost * payCurr;
      cashPayables.push({ q: mb.q, fromPrev, fromCurr, total: fromPrev + fromCurr });
      prevPurch = mb.purchaseCost;
    });
    const endingAP = matBudget[3].purchaseCost * payNext;

    // Bảng 5: Dự toán Nhân công trực tiếp
    const laborBudget = quarters.map((qd, idx) => ({
      q: qd.q,
      prodQty: prodBudget[idx].prodQty,
      hours: prodBudget[idx].prodQty * qd.avgLaborHoursPerUnit,
      cost: prodBudget[idx].prodQty * qd.avgLaborCostPerUnit,
    }));

    // Bảng 6: Dự toán Chi phí Sản xuất chung
    const ohBudget = quarters.map((qd, idx) => {
      const varOh = prodBudget[idx].prodQty * qd.avgVarOhPerUnit;
      const fixedOh = Number(fa.budget_fixed_oh_quarterly[idx]) || 0;
      const depr = Number(fa.budget_fixed_oh_depr_quarterly[idx]) || 0;
      const totalOh = varOh + fixedOh;
      const cashOh = Math.max(0, totalOh - depr);
      return { q: qd.q, varOh, fixedOh, totalOh, depr, cashOh };
    });

    // Bảng 7 & 8: Tồn kho TP cuối kỳ & GVHB
    const totalProdQtyYear = sum(prodBudget, (x) => x.prodQty);
    const totalProdCostYear =
      sum(matBudget, (x) => x.matNeedCost) +
      sum(laborBudget, (x) => x.cost) +
      sum(ohBudget, (x) => x.totalOh);
    const unitProdCostBudget = safeDiv(totalProdCostYear, totalProdQtyYear);

    const fgInventoryBudget = prodBudget.map((pb) => ({
      q: pb.q,
      endFgQty: pb.endFg,
      unitCost: unitProdCostBudget,
      endFgVal: pb.endFg * unitProdCostBudget,
    }));

    const cogsBudget = quarters.map((qd) => ({
      q: qd.q,
      salesQty: qd.salesQty,
      unitCost: unitProdCostBudget,
      cogs: qd.salesQty * unitProdCostBudget,
    }));

    // Bảng 9: Dự toán CP Bán hàng & QLDN
    const sgaBudget = quarters.map((qd, idx) => {
      const fixedSga = Number(fa.budget_fixed_sga_quarterly[idx]) || 0;
      const depr = Number(fa.budget_fixed_sga_depr_quarterly[idx]) || 0;
      const totalSga = qd.varSga + fixedSga;
      return { q: qd.q, varSga: qd.varSga, fixedSga, totalSga, depr, cashSga: Math.max(0, totalSga - depr) };
    });

    // Bảng 10: Dự toán Tiền mặt (tự động tính vay & trả gốc + lãi)
    const cashBudget = [];
    let begCash = fa.opening_cash || 0;
    let loanBalance = 0;
    let loanAgeQuarters = 0;
    let totalInterestYear = 0;

    for (let i = 0; i < 4; i++) {
      const receipts = cashReceipts[i].total;
      const available = begCash + receipts;
      const capex = Number(fa.planned_capex[i]) || 0;
      const dividend = Number(fa.planned_dividend[i]) || 0;
      const totalOut =
        cashPayables[i].total +
        laborBudget[i].cost +
        ohBudget[i].cashOh +
        sgaBudget[i].cashSga +
        capex +
        dividend;
      const surplusDeficit = available - totalOut;

      let borrow = 0;
      let repayPrincipal = 0;
      let payInterest = 0;

      if (loanBalance > 0) loanAgeQuarters += 1;

      if (surplusDeficit < minCash) {
        borrow = minCash - surplusDeficit;
        loanBalance += borrow;
        if (loanAgeQuarters === 0) loanAgeQuarters = 1;
      } else if (loanBalance > 0) {
        const interestDue = loanBalance * qRate * loanAgeQuarters;
        const maxRepayable = surplusDeficit - minCash;
        if (maxRepayable >= loanBalance + interestDue) {
          repayPrincipal = loanBalance;
          payInterest = interestDue;
          loanBalance = 0;
          loanAgeQuarters = 0;
        }
      }

      totalInterestYear += payInterest;
      const endCash = surplusDeficit + borrow - repayPrincipal - payInterest;

      cashBudget.push({
        q: i + 1,
        begCash,
        receipts,
        available,
        payMat: cashPayables[i].total,
        payLabor: laborBudget[i].cost,
        payOh: ohBudget[i].cashOh,
        paySga: sgaBudget[i].cashSga,
        capex,
        dividend,
        totalOut,
        surplusDeficit,
        borrow,
        repayPrincipal,
        payInterest,
        endCash,
        loanEnd: loanBalance,
      });
      begCash = endCash;
    }

    // Bảng 11: Dự toán Báo cáo KQKD cả năm
    const yearRev = sum(quarters, (x) => x.salesRev);
    const yearCogs = sum(cogsBudget, (x) => x.cogs);
    const yearGross = yearRev - yearCogs;
    const yearSga = sum(sgaBudget, (x) => x.totalSga);
    const yearNetProfit = yearGross - yearSga - totalInterestYear;

    // Bảng 12: Dự toán Bảng Cân đối Kế toán cuối năm
    const totalCapex = sum(fa.planned_capex);
    const totalDepr = sum(ohBudget, (x) => x.depr) + sum(sgaBudget, (x) => x.depr);
    const totalDiv = sum(fa.planned_dividend);

    const endCashYear = cashBudget[3].endCash;
    const endFgValYear = fgInventoryBudget[3].endFgVal;
    const endFixedNet = (fa.opening_fixed_assets_net || 0) + totalCapex - totalDepr;
    const totalAssetsEnd = endCashYear + endingAR + endingNvlVal + endFgValYear + endFixedNet;

    const endLoan = cashBudget[3].loanEnd;
    const endRetained = (fa.opening_retained_earnings || 0) + yearNetProfit - totalDiv;
    const totalLiabEquityEnd = endingAP + endLoan + (fa.opening_equity || 0) + endRetained;

    return {
      hasData: true,
      budgetYear,
      quarters,
      cashReceipts,
      prodBudget,
      matBudget,
      cashPayables,
      laborBudget,
      ohBudget,
      fgInventoryBudget,
      cogsBudget,
      sgaBudget,
      cashBudget,
      incomeStatement: {
        yearRev,
        yearCogs,
        yearGross,
        yearSga,
        totalInterestYear,
        yearNetProfit,
      },
      balanceSheet: {
        endCashYear,
        endingAR,
        endingNvlVal,
        endFgValYear,
        endFixedNet,
        totalAssetsEnd,
        endingAP,
        endLoan,
        equity: fa.opening_equity || 0,
        endRetained,
        totalLiabEquityEnd,
        diff: totalAssetsEnd - totalLiabEquityEnd,
      },
    };
  }

  // #3: Định giá bán dài hạn theo mục tiêu ROI (2 phương pháp: Trực tiếp & Toàn bộ)
  function computePricing(state, opts) {
    const fa = state.finance_assumptions;
    const roiPct = opts && opts.roiPct !== undefined ? opts.roiPct : (fa.target_roi_pct || 20);
    const volScale = opts && opts.volScalePct !== undefined ? 1 + opts.volScalePct / 100 : 1;

    const budgetYear = (opts && opts.budgetYear) || (window.AquaERP.Store.getActiveYear() + 1);
    const forecasts = getForecastsForYear(state, budgetYear);
    if (!forecasts || forecasts.length === 0) return { hasData: false, budgetYear };

    const totalFixedOhYear = sum(fa.budget_fixed_oh_quarterly);
    const totalFixedSgaYear = sum(fa.budget_fixed_sga_quarterly);
    const totalFixedYear = totalFixedOhYear + totalFixedSgaYear;
    const targetReturnTotal = (fa.invested_capital || 0) * (roiPct / 100);

    const totalForecastQty = sum(forecasts, (f) => f.forecast_qty) * volScale;
    if (totalForecastQty <= 0) return { hasData: false };

    const rows = state.products.map((prod) => {
      const fRows = forecasts.filter((f) => f.sku_id === prod.sku_id);
      const qty = sum(fRows, (f) => f.forecast_qty) * volScale;
      const share = safeDiv(qty, totalForecastQty);
      const sc = getStandardUnitCost(state, prod.sku_id);
      const varSgaUnit = fRows.length > 0 ? fRows[0].forecast_var_selling_rate || 0 : 0;

      // Phân bổ định phí & vốn đầu tư theo tỷ trọng sản lượng
      const allocFixedOh = totalFixedOhYear * share;
      const allocFixedSga = totalFixedSgaYear * share;
      const allocReturn = targetReturnTotal * share;

      const fixedOhUnit = safeDiv(allocFixedOh, qty);
      const fixedSgaUnit = safeDiv(allocFixedSga, qty);

      // PP 1: Chi phí trực tiếp
      const baseDirect = sc.varProd + varSgaUnit;
      const markupDirectPct = safeDiv(allocReturn + allocFixedOh + allocFixedSga, qty * baseDirect) * 100;
      const priceDirect = baseDirect * (1 + markupDirectPct / 100);

      // PP 2: Chi phí toàn bộ
      const baseFull = sc.varProd + fixedOhUnit;
      const totalSgaSku = qty * varSgaUnit + allocFixedSga;
      const markupFullPct = safeDiv(allocReturn + totalSgaSku, qty * baseFull) * 100;
      const priceFull = baseFull * (1 + markupFullPct / 100);

      const floorPrice = baseDirect;
      const breakevenPrice = baseDirect + fixedOhUnit + fixedSgaUnit;

      return {
        sku_id: prod.sku_id,
        sku_name: prod.sku_name,
        qty,
        baseDirect,
        markupDirectPct,
        priceDirect,
        baseFull,
        markupFullPct,
        priceFull,
        floorPrice,
        breakevenPrice,
        targetPrice: priceDirect,
      };
    });

    return {
      hasData: true,
      roiPct,
      investedCapital: fa.invested_capital || 0,
      targetReturnTotal,
      totalFixedYear,
      rows,
    };
  }

  // #4: Kiểm soát biến động & Quy trách nhiệm bộ phận (Chương 6)
  function computeVariances(state, scope, salesMethod) {
    const pids = resolvePeriodIds(state, scope);
    const sales = state.sales_entries.filter((r) => pids.includes(r.period_id));
    const procs = state.procurement_entries.filter((r) => pids.includes(r.period_id));
    const prods = state.production_logs.filter((r) => pids.includes(r.period_id));
    const hrs = state.hr_timesheets.filter((r) => pids.includes(r.period_id));
    const fins = state.finance_ledger.filter((r) => pids.includes(r.period_id));

    if (prods.length === 0 && sales.length === 0) return { hasData: false };

    // 1. Biến động NVLTT (tập trung vào Vỏ chai PET - chiếm tỷ trọng lớn nhất)
    const voProcs = procs.filter((p) => p.material_id === "VT-VO");
    const voPurchasedQty = sum(voProcs, (p) => p.purchased_qty);
    const voActualPrice = voPurchasedQty > 0
      ? sum(voProcs, (p) => p.purchased_qty * p.actual_unit_price) / voPurchasedQty
      : 0;

    let actualVoUsed = 0, stdVoQty = 0, stdVoPriceWeighted = 0;
    let actualLaborHours = 0, actualLaborCost = 0, stdLaborHours = 0, stdLaborRateWeighted = 0;
    let stdMachHours = 0, stdVarOhRateWeighted = 0, stdFixedOhRateWeighted = 0;

    state.products.forEach((prod) => {
      const b = getBom(state, prod.sku_id);
      const pRows = prods.filter((r) => r.sku_id === prod.sku_id);
      const hRows = hrs.filter((r) => r.sku_id === prod.sku_id);
      const goodQty = sum(pRows, (r) => r.good_output_qty);

      actualVoUsed += sum(pRows, (r) => r.actual_vo_used);
      stdVoQty += goodQty * b.std_qty_vo;
      stdVoPriceWeighted += goodQty * b.std_qty_vo * b.std_price_vo;

      actualLaborHours += sum(hRows, (r) => r.actual_labor_hours);
      actualLaborCost += sum(hRows, (r) => r.actual_labor_cost);
      stdLaborHours += goodQty * b.std_labor_hours;
      stdLaborRateWeighted += goodQty * b.std_labor_hours * b.std_labor_rate;

      stdMachHours += goodQty * b.std_machine_hours;
      stdVarOhRateWeighted += goodQty * b.std_labor_hours * b.std_var_oh_rate;
      stdFixedOhRateWeighted += goodQty * b.std_machine_hours * b.std_fixed_oh_rate;
    });

    const stdVoPrice = safeDiv(stdVoPriceWeighted, stdVoQty);
    const stdLaborRate = safeDiv(stdLaborRateWeighted, stdLaborHours);
    const stdVarOhRate = safeDiv(stdVarOhRateWeighted, stdLaborHours);
    const stdFixedOhRate = safeDiv(stdFixedOhRateWeighted, stdMachHours);

    const mpv = (voActualPrice - stdVoPrice) * actualVoUsed; // < 0 tốt
    const mqv = (actualVoUsed - stdVoQty) * stdVoPrice;      // < 0 tốt

    const actualLaborRate = safeDiv(actualLaborCost, actualLaborHours);
    const lrv = (actualLaborRate - stdLaborRate) * actualLaborHours; // < 0 tốt
    const lev = (actualLaborHours - stdLaborHours) * stdLaborRate;   // < 0 tốt

    // 3. Biến động Biến phí SXC
    const mixed = separateMixedCost(state, "least_squares");
    const actualMachHours = sum(prods, (r) => r.actual_machine_hours);
    const actualVarOh = mixed.hasData ? actualMachHours * mixed.b : sum(fins, (f) => f.mixed_utility_maint_cost) * 0.4;
    const actualVarOhRate = safeDiv(actualVarOh, actualLaborHours);
    const vosv = (actualVarOhRate - stdVarOhRate) * actualLaborHours;
    const voev = (actualLaborHours - stdLaborHours) * stdVarOhRate;

    // 4. Biến động Định phí SXC
    const actualFixedOh = sum(fins, (f) => f.actual_fixed_oh_total);
    const distinctFinMonths = new Set(fins.map((f) => f.period_id)).size;
    const monthRatio = distinctFinMonths / 12;
    const budgetFixedOh = sum(state.finance_assumptions.budget_fixed_oh_quarterly) * (monthRatio || 1);
    const allocatedFixedOh = stdMachHours * stdFixedOhRate;
    const fohSpend = actualFixedOh - budgetFixedOh;
    const fohVol = budgetFixedOh - allocatedFixedOh;

    // 5. Biến động tiêu thụ (so sánh thực tế với kế hoạch chia theo tỷ lệ kỳ)
    let salesPriceVar = 0;
    let salesVolVar = 0;
    let plannedProfit = 0;

    state.products.forEach((prod) => {
      const sRows = sales.filter((r) => r.sku_id === prod.sku_id);
      const actQty = sum(sRows, (r) => r.actual_qty);
      const actRev = sum(sRows, (r) => r.actual_qty * r.actual_price);
      const actPrice = safeDiv(actRev, actQty);

      const fRows = state.sales_forecasts.filter((f) => f.sku_id === prod.sku_id);
      const planQtyYear = sum(fRows, (f) => f.forecast_qty);
      const planQty = planQtyYear * (monthRatio || 1 / 12);
      const planPrice = fRows.length > 0 ? fRows[0].forecast_price : actPrice;
      const sc = getStandardUnitCost(state, prod.sku_id);
      const planVarSga = fRows.length > 0 ? fRows[0].forecast_var_selling_rate || 0 : 0;

      const planCMUnit = planPrice - (sc.varProd + planVarSga);
      const planGrossUnit = planPrice - sc.fullProd;

      salesPriceVar += (actPrice - planPrice) * actQty;
      salesVolVar += (actQty - planQty) * (salesMethod === "full" ? planGrossUnit : planCMUnit);
      plannedProfit += planQty * planCMUnit;
    });

    const totalBudgetFixedAll =
      (sum(state.finance_assumptions.budget_fixed_oh_quarterly) +
        sum(state.finance_assumptions.budget_fixed_sga_quarterly)) *
      (monthRatio || 1 / 12);
    const budgetNetProfit = plannedProfit - totalBudgetFixedAll;

    // Chuyển toàn bộ biến động về tác động lên Lợi nhuận (+ là tăng LN / Tốt, - là giảm LN / Xấu)
    const items = [
      { code: "Biến động giá bán", dept: "Phòng Kinh doanh", raw: salesPriceVar, profitImpact: salesPriceVar, type: "sales" },
      { code: "Biến động khối lượng tiêu thụ", dept: "Phòng Kinh doanh", raw: salesVolVar, profitImpact: salesVolVar, type: "sales" },
      { code: "Biến động giá vật tư (Vỏ PET)", dept: "Phòng Mua hàng & Kho", raw: mpv, profitImpact: -mpv, type: "cost" },
      { code: "Biến động lượng tiêu hao vật tư", dept: "Xưởng Sản xuất & QC", raw: mqv, profitImpact: -mqv, type: "cost" },
      { code: "Biến động giá nhân công", dept: "Phòng Nhân sự", raw: lrv, profitImpact: -lrv, type: "cost" },
      { code: "Biến động năng suất lao động", dept: "Xưởng Sản xuất / Nhân sự", raw: lev, profitImpact: -lev, type: "cost" },
      { code: "Biến động chi tiêu biến phí SXC", dept: "Kế toán TC & Kỹ thuật", raw: vosv, profitImpact: -vosv, type: "cost" },
      { code: "Biến động hiệu suất biến phí SXC", dept: "Xưởng Sản xuất", raw: voev, profitImpact: -voev, type: "cost" },
      { code: "Biến động chi tiêu định phí SXC", dept: "Kế toán TC & Quản lý xưởng", raw: fohSpend, profitImpact: -fohSpend, type: "cost" },
      { code: "Biến động khối lượng định phí SXC", dept: "Ban Giám đốc / Kế hoạch SX", raw: fohVol, profitImpact: -fohVol, type: "cost" },
    ];

    const totalImpact = sum(items, (x) => x.profitImpact);
    const actualProfitReconciled = budgetNetProfit + totalImpact;

    return {
      hasData: true,
      salesMethod: salesMethod || "direct",
      budgetNetProfit,
      actualProfitReconciled,
      totalImpact,
      items,
      details: {
        voActualPrice, stdVoPrice, actualVoUsed, stdVoQty,
        actualLaborRate, stdLaborRate, actualLaborHours, stdLaborHours,
      },
    };
  }

  // #5: Nhận hay Từ chối Đơn hàng đặc biệt (OEM)
  function computeSpecialOrder(state, overrides) {
    const so = Object.assign({}, state.special_orders, overrides || {});
    if (!so.order_qty || !so.offer_price) return { hasData: false };

    const qIdx = Math.max(0, Math.min(3, (Number(so.quarter) || 4) - 1));
    const maxHours = Number(state.production_policies.quarterly_max_machine_hours[qIdx]) || 0;

    // Tính giờ máy đang dùng cho đơn hàng thường của quý đó
    const budgetYear = window.AquaERP.Store.getActiveYear() + 1;
    const qForecasts = getForecastsForYear(state, budgetYear).filter((f) => Number(f.quarter) === qIdx + 1);
    const usedHours = sum(qForecasts, (f) => f.forecast_qty * getBom(state, f.sku_id).std_machine_hours);
    const idleHours = Math.max(0, maxHours - usedHours);

    const b = getBom(state, so.sku_id);
    const sc = getStandardUnitCost(state, so.sku_id);
    const neededHours = so.order_qty * b.std_machine_hours;
    const shortageHours = Math.max(0, neededHours - idleHours);

    // Tính chi phí cơ hội nếu thiếu giờ máy (cắt giảm sản phẩm có SDĐP/giờ thấp nhất)
    let minCmPerHour = Infinity;
    qForecasts.forEach((f) => {
      const fSc = getStandardUnitCost(state, f.sku_id);
      const fB = getBom(state, f.sku_id);
      const cmUnit = f.forecast_price - (fSc.varProd + (f.forecast_var_selling_rate || 0));
      const cmPerH = safeDiv(cmUnit, fB.std_machine_hours);
      if (cmPerH > 0 && cmPerH < minCmPerHour) minCmPerHour = cmPerH;
    });
    if (!isFinite(minCmPerHour)) minCmPerHour = 0;

    const opportunityCost = shortageHours * minCmPerHour;
    const incrementalRev = so.order_qty * so.offer_price;
    const incrementalVarCost = so.order_qty * sc.varProd + (Number(so.extra_label_cost) || 0) + (Number(so.overtime_surcharge) || 0);
    const netProfitImpact = incrementalRev - incrementalVarCost - opportunityCost;

    return {
      hasData: true,
      so,
      maxHours,
      usedHours,
      idleHours,
      neededHours,
      shortageHours,
      hasIdleCapacity: shortageHours === 0,
      minCmPerHour,
      incrementalRev,
      incrementalVarCost,
      opportunityCost,
      netProfitImpact,
      recommendAccept: netProfitImpact > 0,
    };
  }

  // #6: Tự đầu tư máy thổi vỏ hay Tiếp tục mua ngoài
  function computeMakeOrBuy(state, overrides) {
    const pp = state.procurement_policies;
    const prodPol = state.production_policies;
    const hrp = state.hr_plans;
    const fa = state.finance_assumptions;

    const defaultAnnualVol = sum(state.sales_forecasts, (f) => f.forecast_qty) || sum(state.sales_entries, (s) => s.actual_qty);
    const annualQty = overrides && overrides.annualQty !== undefined ? overrides.annualQty : defaultAnnualVol;
    const preformPrice = overrides && overrides.preformPrice !== undefined ? overrides.preformPrice : (pp.pet_preform_unit_price || 0);
    const buyPrice = (pp.avg_bottle_buy_price || 0) + (pp.avg_bottle_freight_per_unit || 0);

    if (!annualQty || !buyPrice) return { hasData: false };

    const powerPerUnit = prodPol.blow_molding_var_power_cost || 0;
    const varMakePerUnit = preformPrice + powerPerUnit;
    const annualDepr = safeDiv(fa.new_blow_machine_cost || 0, fa.useful_life_years || 5);
    const engineerSalary = hrp.blow_molding_engineer_salary || 0;
    const annualFixedMake = annualDepr + engineerSalary;

    const totalBuyCost = annualQty * buyPrice;
    const totalMakeCost = annualQty * varMakePerUnit + annualFixedMake;
    const savingsIfMake = totalBuyCost - totalMakeCost;
    const unitDiff = buyPrice - varMakePerUnit;
    const indifferenceQty = unitDiff > 0 ? annualFixedMake / unitDiff : null;

    return {
      hasData: true,
      annualQty,
      buyBasePrice: pp.avg_bottle_buy_price || 0,
      buyFreight: pp.avg_bottle_freight_per_unit || 0,
      buyPrice,
      preformPrice,
      powerPerUnit,
      varMakePerUnit,
      annualDepr,
      engineerSalary,
      annualFixedMake,
      totalBuyCost,
      totalMakeCost,
      savingsIfMake,
      indifferenceQty,
      recommendMake: savingsIfMake > 0,
    };
  }

  // #7: Giữ hay Ngừng kinh doanh dòng sản phẩm 350ml
  function computeKeepOrDrop(state, overrides) {
    const bctc = computeBCTC(state, "year");
    const row350 = bctc.bySku.find((r) => r.sku_id === "SP-350");
    if (!bctc.hasData || !row350 || row350.qtySold <= 0) return { hasData: false };

    const includeDiscountLoss = overrides && overrides.includeDiscountLoss !== undefined
      ? overrides.includeDiscountLoss
      : true;

    const lostCM = row350.cm;
    const directLineFixed = state.production_policies.direct_line_avoidable_fixed_350 || 0;
    const avoidableSalary = state.hr_plans.avoidable_salary_if_drop_350 || 0;
    const totalAvoidableFixed = directLineFixed + avoidableSalary;
    const discountLoss = includeDiscountLoss ? (state.procurement_policies.bulk_discount_loss_if_drop || 0) : 0;

    // Định phí chung phân bổ (không tránh được) lấy từ sổ chi phí
    const unavoidableShared = sum(state.finance_ledger, (f) => f.shared_unavoidable_fixed) * 0.25;
    const reportedSegmentProfit = lostCM - totalAvoidableFixed - unavoidableShared;

    // Chênh lệch lợi nhuận nếu NGỪNG
    const profitChangeIfDrop = totalAvoidableFixed - lostCM - discountLoss;

    return {
      hasData: true,
      revenue350: row350.revenue,
      varCost350: row350.totalVarCost,
      lostCM,
      directLineFixed,
      avoidableSalary,
      totalAvoidableFixed,
      unavoidableShared,
      reportedSegmentProfit,
      discountLoss,
      includeDiscountLoss,
      profitChangeIfDrop,
      recommendKeep: profitChangeIfDrop < 0,
    };
  }

  // #8: Tối ưu sản xuất khi giới hạn giờ máy (Mùa cao điểm - Q2 hoặc Q3)
  function computeConstrainedResource(state, overrides) {
    const q = overrides && overrides.quarter ? Number(overrides.quarter) : 2;
    const budgetYear = window.AquaERP.Store.getActiveYear() + 1;
    const qForecasts = getForecastsForYear(state, budgetYear).filter((f) => Number(f.quarter) === q);
    if (qForecasts.length === 0) return { hasData: false, budgetYear };

    const defaultMaxH = Number(state.production_policies.quarterly_max_machine_hours[q - 1]) || 0;
    const maxHours = overrides && overrides.maxHours !== undefined ? overrides.maxHours : defaultMaxH;

    const ranked = qForecasts.map((f) => {
      const prod = state.products.find((p) => p.sku_id === f.sku_id) || { sku_name: f.sku_id };
      const b = getBom(state, f.sku_id);
      const sc = getStandardUnitCost(state, f.sku_id);
      const varUnit = sc.varProd + (f.forecast_var_selling_rate || 0);
      const cmUnit = f.forecast_price - varUnit;
      const cmPerHour = safeDiv(cmUnit, b.std_machine_hours);
      const maxDemandHours = f.forecast_qty * b.std_machine_hours;
      return {
        sku_id: f.sku_id,
        sku_name: prod.sku_name,
        demandQty: f.forecast_qty,
        price: f.forecast_price,
        varUnit,
        cmUnit,
        hoursPerUnit: b.std_machine_hours,
        cmPerHour,
        maxDemandHours,
      };
    }).sort((a, b) => b.cmPerHour - a.cmPerHour);

    let remainingHours = maxHours;
    const allocation = ranked.map((r, idx) => {
      const maxPossibleQty = r.hoursPerUnit > 0 ? Math.floor(remainingHours / r.hoursPerUnit) : 0;
      const allocatedQty = Math.min(r.demandQty, maxPossibleQty);
      const usedHours = allocatedQty * r.hoursPerUnit;
      remainingHours = Math.max(0, remainingHours - usedHours);
      const totalCM = allocatedQty * r.cmUnit;
      return Object.assign({}, r, {
        rank: idx + 1,
        allocatedQty,
        unmetQty: Math.max(0, r.demandQty - allocatedQty),
        usedHours,
        totalCM,
      });
    });

    const totalDemandHours = sum(ranked, (r) => r.maxDemandHours);
    const totalUsedHours = sum(allocation, (a) => a.usedHours);
    const totalMaxCM = sum(allocation, (a) => a.totalCM);

    return {
      hasData: true,
      quarter: q,
      maxHours,
      totalDemandHours,
      isConstrained: totalDemandHours > maxHours,
      totalUsedHours,
      remainingHours,
      totalMaxCM,
      allocation,
    };
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Engine = {
    getBom,
    getStandardUnitCost,
    separateMixedCost,
    computeBCTC,
    computeCVP,
    computeMasterBudget,
    computePricing,
    computeVariances,
    computeSpecialOrder,
    computeMakeOrBuy,
    computeKeepOrDrop,
    computeConstrainedResource,
  };
})();
