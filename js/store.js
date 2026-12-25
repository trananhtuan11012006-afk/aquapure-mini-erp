/**
 * AquaPure Việt Nam — Kho dữ liệu cục bộ (LocalStorage) theo đúng Đặc tả Zero-Waste
 * Toàn bộ bảng & cấu trúc bám sát tài liệu dac_ta_du_lieu_va_doi_chieu_ly_thuyet.md
 */
(function () {
  const STORAGE_KEY = "aquapure_mini_erp_v1";

  const DEPARTMENTS = [
    { key: "sales", name: "Phòng Kinh doanh" },
    { key: "procurement", name: "Phòng Mua hàng & Kho" },
    { key: "production", name: "Xưởng Sản xuất & QC" },
    { key: "hr", name: "Phòng Nhân sự" },
    { key: "finance", name: "Phòng Kế toán TC & Kỹ thuật" },
  ];

  function createEmptyState() {
    // Khởi tạo sẵn Dữ liệu nền cơ bản (Danh mục sản phẩm, vật tư, kỳ kế toán) — số liệu tác nghiệp để trống sẵn sàng nhập liệu hoặc nạp file dữ liệu mẫu
    const periods = [
      { period_id: "2026-T01", year: 2026, quarter: 1, month: 1, label: "Tháng 01/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T02", year: 2026, quarter: 1, month: 2, label: "Tháng 02/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T03", year: 2026, quarter: 1, month: 3, label: "Tháng 03/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T04", year: 2026, quarter: 2, month: 4, label: "Tháng 04/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T05", year: 2026, quarter: 2, month: 5, label: "Tháng 05/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T06", year: 2026, quarter: 2, month: 6, label: "Tháng 06/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T07", year: 2026, quarter: 3, month: 7, label: "Tháng 07/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T08", year: 2026, quarter: 3, month: 8, label: "Tháng 08/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T09", year: 2026, quarter: 3, month: 9, label: "Tháng 09/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T10", year: 2026, quarter: 4, month: 10, label: "Tháng 10/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T11", year: 2026, quarter: 4, month: 11, label: "Tháng 11/2026", type: "actual", status: "OPEN" },
      { period_id: "2026-T12", year: 2026, quarter: 4, month: 12, label: "Tháng 12/2026", type: "actual", status: "OPEN" },
    ];

    const products = [
      { sku_id: "SP-350", sku_name: "Nước tinh khiết 350ml", volume_ml: 350 },
      { sku_id: "SP-500", sku_name: "Nước tinh khiết 500ml", volume_ml: 500 },
      { sku_id: "SP-1500", sku_name: "Nước tinh khiết 1.5L", volume_ml: 1500 },
    ];

    const materials = [
      { material_id: "VT-VO", material_name: "Vỏ chai nhựa PET rỗng", unit: "Cái" },
      { material_id: "VT-NAP", material_name: "Nắp chai nhựa", unit: "Cái" },
      { material_id: "VT-TEM", material_name: "Tem nhãn thương hiệu", unit: "Cái" },
      { material_id: "VT-THUNG", material_name: "Thùng carton đóng gói", unit: "Thùng" },
      { material_id: "VT-PHOI", material_name: "Phôi nhựa PET (phương án tự thổi)", unit: "Phôi" },
    ];

    const bom_standards = [
      {
        sku_id: "SP-350",
        std_qty_vo: 1, std_price_vo: 0,
        std_qty_nap: 1, std_price_nap: 0,
        std_qty_tem: 1, std_price_tem: 0,
        std_qty_thung: 1 / 24, std_price_thung: 0,
        std_labor_hours: 0, std_labor_rate: 0,
        std_machine_hours: 0,
        std_var_oh_rate: 0, std_fixed_oh_rate: 0,
      },
      {
        sku_id: "SP-500",
        std_qty_vo: 1, std_price_vo: 0,
        std_qty_nap: 1, std_price_nap: 0,
        std_qty_tem: 1, std_price_tem: 0,
        std_qty_thung: 1 / 24, std_price_thung: 0,
        std_labor_hours: 0, std_labor_rate: 0,
        std_machine_hours: 0,
        std_var_oh_rate: 0, std_fixed_oh_rate: 0,
      },
      {
        sku_id: "SP-1500",
        std_qty_vo: 1, std_price_vo: 0,
        std_qty_nap: 1, std_price_nap: 0,
        std_qty_tem: 1, std_price_tem: 0,
        std_qty_thung: 1 / 12, std_price_thung: 0,
        std_labor_hours: 0, std_labor_rate: 0,
        std_machine_hours: 0,
        std_var_oh_rate: 0, std_fixed_oh_rate: 0,
      },
    ];

    return {
      version: "1.0",
      company_name: "Công ty TNHH Nước tinh khiết AquaPure Việt Nam",
      active_period_id: "2026-T01",
      // A. Dữ liệu nền
      periods,
      products,
      materials,
      bom_standards,

      // Trạng thái nộp liệu từng phòng ban theo kỳ: { [period_id]: { sales: 'DRAFT'|'SUBMITTED'|'LOCKED', ... } }
      submissions: {},

      // B. 5 Phòng ban — Dữ liệu thực tế & kế hoạch (để trống sẵn sàng nhập hoặc nạp JSON)
      // 1. Phòng Kinh doanh
      sales_entries: [],      // { id, period_id, sku_id, actual_qty, actual_price, actual_var_selling_cost }
      sales_forecasts: [],    // { id, quarter (1..4), sku_id, forecast_qty, forecast_price, forecast_var_selling_rate, collect_current_pct, collect_next_pct }
      special_orders: {       // Đơn hàng đặc biệt (OEM)
        sku_id: "SP-500",
        quarter: 4,
        order_qty: 0,
        offer_price: 0,
        extra_label_cost: 0,
        overtime_surcharge: 0,
      },

      // 2. Phòng Mua hàng & Kho
      procurement_entries: [], // { id, period_id, material_id, purchased_qty, actual_unit_price, inbound_freight_cost, ending_stock_qty }
      procurement_policies: {
        target_stock_pct: 10,
        pay_current_pct: 60,
        pay_next_pct: 40,
        bulk_discount_loss_if_drop: 0,
        pet_preform_unit_price: 0,
        avg_bottle_buy_price: 0,
        avg_bottle_freight_per_unit: 0,
      },

      // 3. Xưởng Sản xuất & QC
      production_logs: [],    // { id, period_id, sku_id, good_output_qty, defect_qty, actual_vo_used, actual_machine_hours, ending_fg_qty }
      production_policies: {
        quarterly_max_machine_hours: [0, 0, 0, 0], // Q1..Q4
        fg_target_stock_pct: 15,
        blow_molding_var_power_cost: 0,
        direct_line_avoidable_fixed_350: 0,
      },

      // 4. Phòng Nhân sự
      hr_timesheets: [],      // { id, period_id, sku_id, actual_labor_hours, actual_labor_cost, indirect_salary_cost }
      hr_plans: {
        blow_molding_engineer_salary: 0,
        avoidable_salary_if_drop_350: 0,
      },

      // 5. Kế toán Tài chính & Kỹ thuật
      finance_ledger: [],     // { id, period_id, mixed_utility_maint_cost, actual_fixed_oh_total, fixed_oh_depreciation, actual_fixed_sga_total, fixed_sga_depreciation, shared_unavoidable_fixed }
      finance_assumptions: {
        opening_cash: 0,
        opening_ar: 0,
        opening_ap: 0,
        opening_inventory_nvl: 0,
        opening_inventory_fg: 0,
        opening_fixed_assets_net: 0,
        opening_equity: 0,
        opening_retained_earnings: 0,
        min_cash_balance: 0,
        loan_interest_rate_pct: 12,
        planned_capex: [0, 0, 0, 0],
        planned_dividend: [0, 0, 0, 0],
        invested_capital: 0,
        target_roi_pct: 20,
        new_blow_machine_cost: 0,
        useful_life_years: 5,
        budget_fixed_oh_quarterly: [0, 0, 0, 0],
        budget_fixed_oh_depr_quarterly: [0, 0, 0, 0],
        budget_fixed_sga_quarterly: [0, 0, 0, 0],
        budget_fixed_sga_depr_quarterly: [0, 0, 0, 0],
      },
    };
  }

  let state = loadState();
  const listeners = [];

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw);
      return Object.assign(createEmptyState(), parsed);
    } catch (e) {
      return createEmptyState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Không thể lưu dữ liệu vào trình duyệt:", e);
    }
    listeners.forEach((fn) => fn(state));
  }

  function getState() {
    return state;
  }

  function updateState(mutator) {
    mutator(state);
    saveState();
  }

  function replaceState(newState) {
    state = Object.assign(createEmptyState(), newState);
    saveState();
  }

  function resetState() {
    state = createEmptyState();
    saveState();
  }

  function subscribe(fn) {
    listeners.push(fn);
  }

  function getPeriod(periodId) {
    const pid = periodId || state.active_period_id;
    return state.periods.find((p) => p.period_id === pid) || state.periods[0];
  }

  function getActiveYear() {
    const p = getPeriod(state.active_period_id);
    return p ? Number(p.year) : 2026;
  }

  function getAvailableYears() {
    const set = new Set((state.periods || []).map((p) => Number(p.year)));
    return Array.from(set).sort((a, b) => a - b);
  }

  function getDeptSubmissionStatus(periodId, deptKey) {
    const period = getPeriod(periodId);
    if (period && period.status === "CLOSED") return "LOCKED";
    const map = state.submissions[periodId] || {};
    return map[deptKey] || "DRAFT";
  }

  function setDeptSubmissionStatus(periodId, deptKey, status) {
    updateState((s) => {
      if (!s.submissions[periodId]) s.submissions[periodId] = {};
      s.submissions[periodId][deptKey] = status;
    });
  }

  function uid(prefix) {
    return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 9);
  }

  // Định dạng số tiếng Việt
  function fmtNum(val, digits) {
    if (val === null || val === undefined || isNaN(val)) return "—";
    const d = digits !== undefined ? digits : 0;
    return Number(val).toLocaleString("vi-VN", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function fmtVnd(val) {
    if (val === null || val === undefined || isNaN(val)) return "—";
    return fmtNum(Math.round(val), 0) + " đ";
  }

  function fmtTrieu(val) {
    if (val === null || val === undefined || isNaN(val)) return "—";
    return fmtNum(val / 1e6, 2) + " trđ";
  }

  function fmtPct(val) {
    if (val === null || val === undefined || isNaN(val)) return "—";
    return fmtNum(val, 2) + "%";
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.DEPARTMENTS = DEPARTMENTS;
  window.AquaERP.Store = {
    getState,
    updateState,
    replaceState,
    resetState,
    subscribe,
    getPeriod,
    getActiveYear,
    getAvailableYears,
    getDeptSubmissionStatus,
    setDeptSubmissionStatus,
    uid,
    fmtNum,
    fmtVnd,
    fmtTrieu,
    fmtPct,
  };
})();
