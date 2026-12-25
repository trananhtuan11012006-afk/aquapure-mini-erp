/**
 * Kết nối Supabase (Auth + PostgreSQL Cloud Sync)
 * Chỉ dùng khóa công khai (publishable key), tuyệt đối không dùng service_role ở trình duyệt.
 */
(function () {
  const SUPABASE_URL = "https://cfvqnpohxjdzhcixdncb.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_z3VZ5cta0Ub7-pvIaE4sbQ_IllEaJYc";

  const client = window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;

  async function signIn(email, password) {
    if (!client) throw new Error("Chưa tải được thư viện Supabase (kiểm tra kết nối Internet).");
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.user;
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
  }

  async function getCurrentUser() {
    if (!client) return null;
    const { data } = await client.auth.getUser();
    return data ? data.user : null;
  }

  function getUserRole(user) {
    if (!user) return null;
    return (user.app_metadata && user.app_metadata.dept_role) || null;
  }

  function getUserFullName(user) {
    if (!user) return "";
    return (user.user_metadata && user.user_metadata.full_name) || user.email || "";
  }

  // Tải dữ liệu từ Supabase theo đúng quyền RLS của tài khoản đang đăng nhập
  async function pullAll(role) {
    if (!client) return null;
    const [
      periodsRes,
      productsRes,
      materialsRes,
      bomRes,
      subRes,
      polRes,
    ] = await Promise.all([
      client.from("periods").select("*").order("period_id"),
      client.from("products").select("*").order("volume_ml"),
      client.from("materials").select("*").order("material_id"),
      client.from("bom_standards").select("*"),
      client.from("period_submissions").select("*"),
      client.from("department_policies").select("*"),
    ]);

    const can = (dept) => role === "admin" || role === dept;
    const [salesRes, fcRes, procRes, prodRes, hrRes, finRes] = await Promise.all([
      can("sales") ? client.from("sales_entries").select("*").order("txn_date", { ascending: false }) : Promise.resolve({ data: [] }),
      can("sales") ? client.from("sales_forecasts").select("*") : Promise.resolve({ data: [] }),
      can("procurement") ? client.from("procurement_entries").select("*").order("txn_date", { ascending: false }) : Promise.resolve({ data: [] }),
      can("production") ? client.from("production_logs").select("*").order("txn_date", { ascending: false }) : Promise.resolve({ data: [] }),
      can("hr") ? client.from("hr_timesheets").select("*").order("txn_date", { ascending: false }) : Promise.resolve({ data: [] }),
      can("finance") ? client.from("finance_ledger").select("*").order("txn_date", { ascending: false }) : Promise.resolve({ data: [] }),
    ]);

    const submissions = {};
    (subRes.data || []).forEach((r) => {
      if (!submissions[r.period_id]) submissions[r.period_id] = {};
      submissions[r.period_id][r.dept_key] = r.status;
    });

    const polMap = {};
    (polRes.data || []).forEach((r) => { polMap[r.dept_key] = r.config || {}; });

    const numify = (rows, keys) =>
      (rows || []).map((r) => {
        const copy = Object.assign({}, r);
        keys.forEach((k) => { if (copy[k] !== undefined) copy[k] = Number(copy[k]) || 0; });
        return copy;
      });

    const patch = {
      periods: periodsRes.data || [],
      products: productsRes.data || [],
      materials: materialsRes.data || [],
      bom_standards: numify(bomRes.data, [
        "std_qty_vo", "std_price_vo", "std_qty_nap", "std_price_nap",
        "std_qty_tem", "std_price_tem", "std_qty_thung", "std_price_thung",
        "std_labor_hours", "std_labor_rate", "std_machine_hours",
        "std_var_oh_rate", "std_fixed_oh_rate",
      ]),
      submissions,
      sales_entries: numify(salesRes.data, ["actual_qty", "actual_price", "actual_var_selling_cost"]),
      sales_forecasts: numify(fcRes.data, ["budget_year", "quarter", "forecast_qty", "forecast_price", "forecast_var_selling_rate", "collect_current_pct", "collect_next_pct"]),
      procurement_entries: numify(procRes.data, ["purchased_qty", "actual_unit_price", "inbound_freight_cost", "ending_stock_qty"]),
      production_logs: numify(prodRes.data, ["good_output_qty", "defect_qty", "actual_vo_used", "actual_machine_hours", "ending_fg_qty"]),
      hr_timesheets: numify(hrRes.data, ["actual_labor_hours", "actual_labor_cost", "indirect_salary_cost"]),
      finance_ledger: numify(finRes.data, [
        "mixed_utility_maint_cost", "actual_fixed_oh_total", "fixed_oh_depreciation",
        "actual_fixed_sga_total", "fixed_sga_depreciation", "shared_unavoidable_fixed",
      ]),
    };

    if (polMap.sales) patch.special_orders = polMap.sales;
    if (polMap.procurement) patch.procurement_policies = polMap.procurement;
    if (polMap.production) patch.production_policies = polMap.production;
    if (polMap.hr) patch.hr_plans = polMap.hr;
    if (polMap.finance) patch.finance_assumptions = polMap.finance;

    return patch;
  }

  // Các hàm đồng bộ ghi từng bảng lên Supabase
  async function upsertTable(table, rows, conflictCols) {
    if (!client || !rows || rows.length === 0) return;
    const { error } = await client.from(table).upsert(rows, { onConflict: conflictCols });
    if (error) throw error;
  }

  async function syncBom(bomRows) {
    await upsertTable("bom_standards", bomRows.map((b) => ({
      sku_id: b.sku_id,
      std_qty_vo: b.std_qty_vo,
      std_price_vo: b.std_price_vo,
      std_qty_nap: b.std_qty_nap,
      std_price_nap: b.std_price_nap,
      std_qty_tem: b.std_qty_tem,
      std_price_tem: b.std_price_tem,
      std_qty_thung: b.std_qty_thung,
      std_price_thung: b.std_price_thung,
      std_labor_hours: b.std_labor_hours,
      std_labor_rate: b.std_labor_rate,
      std_machine_hours: b.std_machine_hours,
      std_var_oh_rate: b.std_var_oh_rate,
      std_fixed_oh_rate: b.std_fixed_oh_rate,
    })), "sku_id");
  }

  async function syncPeriodStatus(periodId, status) {
    if (!client) return;
    const { error } = await client.from("periods").update({ status }).eq("period_id", periodId);
    if (error) throw error;
  }

  async function syncSubmission(periodId, deptKey, status) {
    await upsertTable("period_submissions", [{ period_id: periodId, dept_key: deptKey, status }], "period_id,dept_key");
  }

  async function syncPolicy(deptKey, config) {
    await upsertTable("department_policies", [{ dept_key: deptKey, config }], "dept_key");
  }

  async function syncSalesActual(periodId, rows) {
    const clean = rows.filter((r) => r.period_id === periodId).map((r) => ({
      period_id: r.period_id,
      sku_id: r.sku_id,
      actual_qty: r.actual_qty,
      actual_price: r.actual_price,
      actual_var_selling_cost: r.actual_var_selling_cost,
    }));
    await upsertTable("sales_entries", clean, "period_id,sku_id");
  }

  async function syncSalesForecasts(rows) {
    const clean = rows.map((r) => ({
      budget_year: Number(r.budget_year) || 2027,
      quarter: r.quarter,
      sku_id: r.sku_id,
      forecast_qty: r.forecast_qty,
      forecast_price: r.forecast_price,
      forecast_var_selling_rate: r.forecast_var_selling_rate,
      collect_current_pct: r.collect_current_pct,
      collect_next_pct: r.collect_next_pct,
    }));
    await upsertTable("sales_forecasts", clean, "budget_year,quarter,sku_id");
  }

  async function createFiscalYear(year) {
    const y = Number(year);
    const newPeriods = [];
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, "0");
      newPeriods.push({
        period_id: `${y}-T${mm}`,
        year: y,
        quarter: Math.ceil(m / 3),
        month: m,
        label: `Tháng ${mm}/${y}`,
        status: "OPEN",
      });
    }
    await upsertTable("periods", newPeriods, "period_id");
    return newPeriods;
  }

  async function syncProcurementActual(periodId, rows) {
    const clean = rows.filter((r) => r.period_id === periodId).map((r) => ({
      period_id: r.period_id,
      material_id: r.material_id,
      purchased_qty: r.purchased_qty,
      actual_unit_price: r.actual_unit_price,
      inbound_freight_cost: r.inbound_freight_cost,
      ending_stock_qty: r.ending_stock_qty,
    }));
    await upsertTable("procurement_entries", clean, "period_id,material_id");
  }

  async function syncProductionActual(periodId, rows) {
    const clean = rows.filter((r) => r.period_id === periodId).map((r) => ({
      period_id: r.period_id,
      sku_id: r.sku_id,
      good_output_qty: r.good_output_qty,
      defect_qty: r.defect_qty,
      actual_vo_used: r.actual_vo_used,
      actual_machine_hours: r.actual_machine_hours,
      ending_fg_qty: r.ending_fg_qty,
    }));
    await upsertTable("production_logs", clean, "period_id,sku_id");
  }

  async function syncHrActual(periodId, rows) {
    const clean = rows.filter((r) => r.period_id === periodId).map((r) => ({
      period_id: r.period_id,
      sku_id: r.sku_id,
      actual_labor_hours: r.actual_labor_hours,
      actual_labor_cost: r.actual_labor_cost,
      indirect_salary_cost: r.indirect_salary_cost,
    }));
    await upsertTable("hr_timesheets", clean, "period_id,sku_id");
  }

  async function syncFinanceActual(periodId, rows) {
    const clean = rows.filter((r) => r.period_id === periodId).map((r) => ({
      period_id: r.period_id,
      mixed_utility_maint_cost: r.mixed_utility_maint_cost,
      actual_fixed_oh_total: r.actual_fixed_oh_total,
      fixed_oh_depreciation: r.fixed_oh_depreciation,
      actual_fixed_sga_total: r.actual_fixed_sga_total,
      fixed_sga_depreciation: r.fixed_sga_depreciation,
      shared_unavoidable_fixed: r.shared_unavoidable_fixed,
    }));
    await upsertTable("finance_ledger", clean, "period_id");
  }

  // Nạp toàn bộ file JSON (chỉ dùng cho tài khoản admin)
  async function pushFullState(state) {
    if (!client) return;
    // Mở tạm tất cả các kỳ để ghi dữ liệu, sau đó khôi phục trạng thái kỳ
    await upsertTable("periods", state.periods.map((p) => ({
      period_id: p.period_id, year: p.year, quarter: p.quarter, month: p.month, label: p.label, status: "OPEN",
    })), "period_id");

    await syncBom(state.bom_standards || []);
    if (state.sales_entries.length) await upsertTable("sales_entries", state.sales_entries.map((r) => ({
      period_id: r.period_id, sku_id: r.sku_id, actual_qty: r.actual_qty, actual_price: r.actual_price, actual_var_selling_cost: r.actual_var_selling_cost,
    })), "period_id,sku_id");
    if (state.sales_forecasts.length) await syncSalesForecasts(state.sales_forecasts);
    if (state.procurement_entries.length) await upsertTable("procurement_entries", state.procurement_entries.map((r) => ({
      period_id: r.period_id, material_id: r.material_id, purchased_qty: r.purchased_qty, actual_unit_price: r.actual_unit_price, inbound_freight_cost: r.inbound_freight_cost, ending_stock_qty: r.ending_stock_qty,
    })), "period_id,material_id");
    if (state.production_logs.length) await upsertTable("production_logs", state.production_logs.map((r) => ({
      period_id: r.period_id, sku_id: r.sku_id, good_output_qty: r.good_output_qty, defect_qty: r.defect_qty, actual_vo_used: r.actual_vo_used, actual_machine_hours: r.actual_machine_hours, ending_fg_qty: r.ending_fg_qty,
    })), "period_id,sku_id");
    if (state.hr_timesheets.length) await upsertTable("hr_timesheets", state.hr_timesheets.map((r) => ({
      period_id: r.period_id, sku_id: r.sku_id, actual_labor_hours: r.actual_labor_hours, actual_labor_cost: r.actual_labor_cost, indirect_salary_cost: r.indirect_salary_cost,
    })), "period_id,sku_id");
    if (state.finance_ledger.length) await upsertTable("finance_ledger", state.finance_ledger.map((r) => ({
      period_id: r.period_id, mixed_utility_maint_cost: r.mixed_utility_maint_cost, actual_fixed_oh_total: r.actual_fixed_oh_total, fixed_oh_depreciation: r.fixed_oh_depreciation, actual_fixed_sga_total: r.actual_fixed_sga_total, fixed_sga_depreciation: r.fixed_sga_depreciation, shared_unavoidable_fixed: r.shared_unavoidable_fixed,
    })), "period_id");

    await syncPolicy("sales", state.special_orders);
    await syncPolicy("procurement", state.procurement_policies);
    await syncPolicy("production", state.production_policies);
    await syncPolicy("hr", state.hr_plans);
    await syncPolicy("finance", state.finance_assumptions);

    const subRows = [];
    Object.keys(state.submissions || {}).forEach((pid) => {
      Object.keys(state.submissions[pid] || {}).forEach((dk) => {
        subRows.push({ period_id: pid, dept_key: dk, status: state.submissions[pid][dk] });
      });
    });
    if (subRows.length) await upsertTable("period_submissions", subRows, "period_id,dept_key");

    // Khôi phục trạng thái OPEN / CLOSED của từng kỳ
    await upsertTable("periods", state.periods.map((p) => ({
      period_id: p.period_id, year: p.year, quarter: p.quarter, month: p.month, label: p.label, status: p.status,
    })), "period_id");
  }

  async function insertVoucher(table, row) {
    if (!client) throw new Error("Chưa kết nối Supabase.");
    const { data, error } = await client.from(table).insert(row).select().single();
    if (error) throw error;
    return data;
  }

  async function deleteVoucher(table, id) {
    if (!client) throw new Error("Chưa kết nối Supabase.");
    const { error } = await client.from(table).delete().eq("id", id);
    if (error) throw error;
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Cloud = {
    isConfigured: !!client,
    signIn,
    signOut,
    getCurrentUser,
    getUserRole,
    getUserFullName,
    pullAll,
    insertVoucher,
    deleteVoucher,
    syncBom,
    syncPeriodStatus,
    createFiscalYear,
    syncSubmission,
    syncPolicy,
    syncSalesActual,
    syncSalesForecasts,
    syncProcurementActual,
    syncProductionActual,
    syncHrActual,
    syncFinanceActual,
    pushFullState,
  };
})();
