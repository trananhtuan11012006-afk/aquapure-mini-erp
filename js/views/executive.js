/**
 * Màn hình Nhóm D: Không gian Ban Giám đốc (Trang chủ + #BCTC + 8 Báo cáo & Quyết định #1-#8)
 */
(function () {
  const { Store, Engine, Charts } = window.AquaERP;

  // Trạng thái tương tác cục bộ (What-if)
  const uiState = {
    bctcScope: "year",
    cvpMethod: "least_squares",
    cvpTargetProfit: 0,
    cvpPriceDelta: 0,
    cvpVarDelta: 0,
    cvpFixedDelta: 0,
    budgetTab: "cash",
    budgetCollectCurr: 60,
    pricingRoi: 20,
    pricingVolDelta: 0,
    varScope: "year",
    varSalesMethod: "direct",
    soQtyOverride: null,
    soPriceOverride: null,
    mbQtyOverride: null,
    mbPreformOverride: null,
    kdIncludeDiscount: true,
    crQuarter: 2,
    crMaxHoursOverride: null,
  };

  function lineageBar(depts) {
    return `
      <div class="lineage-bar">
        <strong>Nguồn dữ liệu ghép tự động (ERP):</strong>
        ${depts.map((d) => `<span class="lineage-pill">${d}</span>`).join("")}
      </div>
    `;
  }

  function emptyBox(title, hint) {
    return `
      <div class="empty-state">
        <h3>${title}</h3>
        <p>${hint}</p>
        <div class="flex items-center gap-2" style="justify-content:center;">
          <button class="btn btn-primary btn-sm" onclick="window.AquaERP.App.navigate('dept_sales')">Nhập liệu tại 5 Phòng ban</button>
          <button class="btn btn-outline btn-sm" onclick="document.getElementById('fileImportJson').click()">Nạp bộ dữ liệu mẫu (JSON)</button>
        </div>
      </div>
    `;
  }

  // ==================== TRANG CHỦ TỔNG QUAN ====================
  function renderHome(container) {
    const state = Store.getState();
    const activeYear = Store.getActiveYear();
    const budgetYear = activeYear + 1;
    const yearPeriods = state.periods.filter((p) => Number(p.year) === activeYear);
    const yearPids = new Set(yearPeriods.map((p) => p.period_id));
    const bctc = Engine.computeBCTC(state, "year", activeYear);
    const closedCount = yearPeriods.filter((p) => p.status === "CLOSED").length;
    const totalEntries =
      state.sales_entries.filter((r) => yearPids.has(r.period_id)).length +
      state.procurement_entries.filter((r) => yearPids.has(r.period_id)).length +
      state.production_logs.filter((r) => yearPids.has(r.period_id)).length +
      state.hr_timesheets.filter((r) => yearPids.has(r.period_id)).length +
      state.finance_ledger.filter((r) => yearPids.has(r.period_id)).length;

    container.innerHTML = `
      <div class="callout">
        <strong>Hệ thống Quản trị Nội bộ AquaPure Việt Nam</strong> — Đang xem dữ liệu <strong>Năm tài chính ${activeYear}</strong> (Dự toán cho <strong>Năm ${budgetYear}</strong>). Chọn Năm khác ở góc trên hoặc vào <em>Quản lý Kỳ kế toán</em> để mở năm mới.
      </div>

      <div class="grid-4 mb-3">
        <div class="kpi-card">
          <div class="kpi-label">Kỳ kế toán năm ${activeYear} đã khóa sổ</div>
          <div class="kpi-value kpi-primary">${closedCount} / ${yearPeriods.length}</div>
          <div class="kpi-sub">Chu kỳ 12 tháng năm ${activeYear}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Tổng chứng từ gốc năm ${activeYear}</div>
          <div class="kpi-value">${Store.fmtNum(totalEntries)}</div>
          <div class="kpi-sub">${totalEntries === 0 ? "Chưa có chứng từ — sẵn sàng nhập liệu" : "Đã đồng bộ trên Supabase"}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Doanh thu năm ${activeYear} (Thực tế)</div>
          <div class="kpi-value">${bctc.hasData ? Store.fmtTrieu(bctc.totalRevenue) : "0 trđ"}</div>
          <div class="kpi-sub">${bctc.hasData ? Store.fmtNum(bctc.totalQtySold) + " chai tiêu thụ" : "Chưa có số liệu bán hàng"}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Lợi nhuận HĐ SXKD năm ${activeYear}</div>
          <div class="kpi-value ${bctc.operatingProfit >= 0 ? "kpi-good" : "kpi-bad"}">${bctc.hasData ? Store.fmtTrieu(bctc.operatingProfit) : "0 trđ"}</div>
          <div class="kpi-sub">${bctc.hasData ? "Tỷ lệ số dư đảm phí: " + Store.fmtPct(bctc.cmRatio) : "Chờ dữ liệu 5 phòng ban"}</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h2 class="card-title">Luồng vận hành hệ thống</h2>
          <ol style="margin:10px 0 0 18px;padding:0;line-height:1.8;">
            <li><strong>Dữ liệu nền:</strong> Quản lý danh mục sản phẩm, vật tư và định mức kỹ thuật chuẩn.</li>
            <li><strong>Nhập liệu phòng ban:</strong> 5 phòng ban nhập chứng từ thực tế năm 2026 & kế hoạch năm 2027.</li>
            <li><strong>Chốt kỳ kế toán:</strong> Kiểm tra tiến độ nộp liệu và khóa sổ từng kỳ.</li>
            <li><strong>Báo cáo & Điều hành:</strong> Theo dõi kết quả kinh doanh, dự toán 2027 và mô phỏng quyết định.</li>
          </ol>
        </div>

        <div class="card">
          <h2 class="card-title">Truy cập nhanh báo cáo điều hành</h2>
          <div class="grid-2 mt-2">
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_cvp')">Hòa vốn CVP & Đòn bẩy</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_budget')">Dự toán 2027 & Dòng tiền</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_pricing')">Định giá bán dài hạn</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_variance')">Kiểm soát biến động</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_special')">Đơn hàng gia công (OEM)</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_makebuy')">Tự thổi vỏ vs Mua ngoài</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_keepdrop')">Giữ hay Ngừng 350ml</button>
            <button class="btn btn-outline" onclick="window.AquaERP.App.navigate('exec_constrained')">Tối ưu giờ máy cao điểm</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== #BCTC ====================
  function renderBCTC(container) {
    const state = Store.getState();
    const activeYear = Store.getActiveYear();
    const res = Engine.computeBCTC(state, uiState.bctcScope, activeYear);

    container.innerHTML = `
      ${lineageBar(["Phòng Kinh doanh", "Phòng Mua hàng & Kho", "Xưởng Sản xuất & QC", "Phòng Nhân sự", "Phòng Kế toán TC"])}
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Báo cáo Kết quả Kinh doanh — Năm ${activeYear}</h2>
            <p class="card-desc">Tổng hợp theo số dư đảm phí và cơ cấu đóng góp từng dòng sản phẩm</p>
          </div>
          <select class="select-input" id="selBctcScope">
            <option value="year" ${uiState.bctcScope === "year" ? "selected" : ""}>Cả năm ${activeYear}</option>
            <option value="Q1" ${uiState.bctcScope === "Q1" ? "selected" : ""}>Quý 1/${activeYear}</option>
            <option value="Q2" ${uiState.bctcScope === "Q2" ? "selected" : ""}>Quý 2/${activeYear}</option>
            <option value="Q3" ${uiState.bctcScope === "Q3" ? "selected" : ""}>Quý 3/${activeYear}</option>
            <option value="Q4" ${uiState.bctcScope === "Q4" ? "selected" : ""}>Quý 4/${activeYear}</option>
          </select>
        </div>

        ${!res.hasData ? emptyBox("Chưa có dữ liệu thực tế cho phạm vi đã chọn", "Hãy nhập số liệu tại 5 Cổng phòng ban hoặc nạp file bộ dữ liệu mẫu JSON.") : `
          <div class="grid-4 mb-3">
            <div class="kpi-card"><div class="kpi-label">Doanh thu thuần</div><div class="kpi-value kpi-primary">${Store.fmtTrieu(res.totalRevenue)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng biến phí</div><div class="kpi-value">${Store.fmtTrieu(res.totalVarCost)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng số dư đảm phí</div><div class="kpi-value">${Store.fmtTrieu(res.totalCM)}</div><div class="kpi-sub">Tỷ lệ SDĐP: ${Store.fmtPct(res.cmRatio)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Lợi nhuận HĐ SXKD</div><div class="kpi-value ${res.operatingProfit >= 0 ? "kpi-good" : "kpi-bad"}">${Store.fmtTrieu(res.operatingProfit)}</div></div>
          </div>

          <div class="grid-2">
            <div>
              <h3 class="card-title mb-3">1. Báo cáo theo Số dư đảm phí (Kế toán Quản trị)</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Chỉ tiêu</th><th class="num">Giá trị (VNĐ)</th><th class="num">% Doanh thu</th></tr></thead>
                  <tbody>
                    <tr><td>Doanh thu thuần</td><td class="num">${Store.fmtVnd(res.totalRevenue)}</td><td class="num">100,00%</td></tr>
                    <tr><td>Trừ: Tổng biến phí (SX & Bán hàng)</td><td class="num">${Store.fmtVnd(res.totalVarCost)}</td><td class="num">${Store.fmtPct((res.totalVarCost / res.totalRevenue) * 100)}</td></tr>
                    <tr class="row-highlight"><td>Số dư đảm phí (Lợi nhuận góp)</td><td class="num">${Store.fmtVnd(res.totalCM)}</td><td class="num">${Store.fmtPct(res.cmRatio)}</td></tr>
                    <tr><td>Trừ: Tổng định phí (SXC, BH, QLDN, lương gián tiếp, ĐP điện)</td><td class="num">${Store.fmtVnd(res.totalFixedCost)}</td><td class="num">${Store.fmtPct((res.totalFixedCost / res.totalRevenue) * 100)}</td></tr>
                    <tr class="row-total"><td>Lợi nhuận từ hoạt động SXKD</td><td class="num">${Store.fmtVnd(res.operatingProfit)}</td><td class="num">${Store.fmtPct((res.operatingProfit / res.totalRevenue) * 100)}</td></tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 class="card-title mb-3">2. Chi tiết theo từng cỡ chai</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Sản phẩm</th><th class="num">SL bán</th><th class="num">Doanh thu</th><th class="num">SDĐP</th><th class="num">Tỷ lệ SDĐP</th></tr></thead>
                  <tbody>
                    ${res.bySku.map((r) => `
                      <tr>
                        <td><strong>${r.sku_id}</strong></td>
                        <td class="num">${Store.fmtNum(r.qtySold)}</td>
                        <td class="num">${Store.fmtTrieu(r.revenue)}</td>
                        <td class="num">${Store.fmtTrieu(r.cm)}</td>
                        <td class="num">${Store.fmtPct(r.cmRatio)}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `}
      </div>
    `;

    container.querySelector("#selBctcScope").addEventListener("change", (e) => {
      uiState.bctcScope = e.target.value;
      renderBCTC(container);
    });
  }

  // ==================== #1. CVP & ĐÒN BẨY HOẠT ĐỘNG ====================
  function renderCVP(container) {
    const state = Store.getState();
    const res = Engine.computeCVP(state, {
      scope: "year",
      mixedMethod: uiState.cvpMethod,
      targetProfit: uiState.cvpTargetProfit,
      priceDeltaPct: uiState.cvpPriceDelta,
      varCostDeltaPct: uiState.cvpVarDelta,
      fixedCostDeltaPct: uiState.cvpFixedDelta,
    });

    container.innerHTML = `
      ${lineageBar(["Dữ liệu nền", "Kinh doanh", "Mua hàng", "Sản xuất", "Nhân sự", "Kế toán TC"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa đủ dữ liệu để phân tích Hòa vốn (CVP)", "Cần có dữ liệu bán hàng và chi phí thực tế từ 5 phòng ban.")}</div>` : `
        <div class="whatif-panel">
          <div class="flex justify-between items-center" style="flex-wrap:wrap;gap:10px;">
            <strong>Mô phỏng độ nhạy & Tách chi phí hỗn hợp</strong>
            <div class="flex items-center gap-2">
              <label style="font-size:12px;">PP tách CP hỗn hợp:</label>
              <select class="select-input" id="selCvpMethod">
                <option value="least_squares" ${uiState.cvpMethod === "least_squares" ? "selected" : ""}>Bình phương bé nhất</option>
                <option value="high_low" ${uiState.cvpMethod === "high_low" ? "selected" : ""}>Cực đại – Cực tiểu</option>
              </select>
              <label style="font-size:12px;">LN mục tiêu (triệu đ):</label>
              <input class="num-input" style="width:110px;" id="inpTargetProfit" type="number" step="500" value="${Math.round(uiState.cvpTargetProfit / 1e6)}" />
            </div>
          </div>
          <div class="slider-row">
            <div class="slider-item">
              <label><span>Thay đổi Giá bán</span><span>${uiState.cvpPriceDelta > 0 ? "+" : ""}${uiState.cvpPriceDelta}%</span></label>
              <input type="range" id="slPrice" min="-20" max="20" step="1" value="${uiState.cvpPriceDelta}" />
            </div>
            <div class="slider-item">
              <label><span>Thay đổi Biến phí (giá vỏ...)</span><span>${uiState.cvpVarDelta > 0 ? "+" : ""}${uiState.cvpVarDelta}%</span></label>
              <input type="range" id="slVar" min="-20" max="20" step="1" value="${uiState.cvpVarDelta}" />
            </div>
            <div class="slider-item">
              <label><span>Thay đổi Tổng định phí</span><span>${uiState.cvpFixedDelta > 0 ? "+" : ""}${uiState.cvpFixedDelta}%</span></label>
              <input type="range" id="slFixed" min="-20" max="20" step="1" value="${uiState.cvpFixedDelta}" />
            </div>
          </div>
        </div>

        <div class="grid-4 mb-3">
          <div class="kpi-card">
            <div class="kpi-label">Sản lượng & Doanh thu hòa vốn</div>
            <div class="kpi-value kpi-primary">${Store.fmtNum(Math.round(res.bepQtyTotal))} chai</div>
            <div class="kpi-sub">DTHV: ${Store.fmtTrieu(res.bepRevTotal)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Thời gian hòa vốn (TGHV)</div>
            <div class="kpi-value">${Store.fmtNum(res.bepDays, 1)} ngày</div>
            <div class="kpi-sub">Trên tổng ${res.daysInScope} ngày</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Số dư an toàn (SDAT)</div>
            <div class="kpi-value ${res.marginOfSafety >= 0 ? "kpi-good" : "kpi-bad"}">${Store.fmtTrieu(res.marginOfSafety)}</div>
            <div class="kpi-sub">Tỷ lệ SDAT: ${Store.fmtPct(res.marginOfSafetyPct)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Đòn bẩy hoạt động (DOL)</div>
            <div class="kpi-value">${res.dol ? Store.fmtNum(res.dol, 2) + " lần" : "—"}</div>
            <div class="kpi-sub">${res.dol ? "DT đổi 1% → LN đổi " + Store.fmtNum(res.dol, 2) + "%" : "DN đang hòa vốn/lỗ"}</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">Biểu đồ Điểm hòa vốn toàn nhà máy</h3>
            <div class="chart-box">${Charts.renderCVPChart(res)}</div>
            ${res.mixed.hasData ? `
              <div class="callout" style="margin-top:10px;margin-bottom:0;">
                <strong>Phương trình chi phí hỗn hợp (điện & bảo trì):</strong>
                <code>y = ${Store.fmtNum(res.mixed.b, 0)} × x + ${Store.fmtVnd(res.mixed.a)}/tháng</code>
                (từ ${res.mixed.points.length} kỳ quan sát).
              </div>
            ` : ""}
          </div>

          <div class="card">
            <h3 class="card-title mb-3">Phân bổ hòa vốn đa sản phẩm & Lợi nhuận mục tiêu</h3>
            <div class="table-wrap mb-3">
              <table>
                <thead>
                  <tr><th>Sản phẩm</th><th class="num">Tỷ trọng SL</th><th class="num">SDĐP đv</th><th class="num">SL hòa vốn</th><th class="num">DT hòa vốn</th></tr>
                </thead>
                <tbody>
                  ${res.skus.map((s) => `
                    <tr>
                      <td><strong>${s.sku_id}</strong></td>
                      <td class="num">${Store.fmtPct(s.qtySharePct)}</td>
                      <td class="num">${Store.fmtVnd(s.cmUnit)}</td>
                      <td class="num">${Store.fmtNum(Math.round(s.bepQty))}</td>
                      <td class="num">${Store.fmtTrieu(s.bepRev)}</td>
                    </tr>
                  `).join("")}
                  <tr class="row-total">
                    <td>Toàn nhà máy</td>
                    <td class="num">100%</td>
                    <td class="num">${Store.fmtVnd(res.avgCMUnit)}</td>
                    <td class="num">${Store.fmtNum(Math.round(res.bepQtyTotal))}</td>
                    <td class="num">${Store.fmtTrieu(res.bepRevTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            ${uiState.cvpTargetProfit > 0 ? `
              <div class="callout callout-good">
                Để đạt <strong>Lợi nhuận mục tiêu ${Store.fmtTrieu(uiState.cvpTargetProfit)}</strong>: cần bán <strong>${Store.fmtNum(Math.round(res.targetQty))} chai</strong> (Doanh thu: <strong>${Store.fmtTrieu(res.targetRev)}</strong>).
              </div>
            ` : ""}
            <p class="text-muted"><em>Lưu ý giả định CVP: Giá bán & biến phí đơn vị tuyến tính trong phạm vi phù hợp; cơ cấu bán không đổi; sản lượng SX bằng sản lượng tiêu thụ.</em></p>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#selCvpMethod").addEventListener("change", (e) => { uiState.cvpMethod = e.target.value; renderCVP(container); });
      container.querySelector("#inpTargetProfit").addEventListener("change", (e) => { uiState.cvpTargetProfit = (Number(e.target.value) || 0) * 1e6; renderCVP(container); });
      container.querySelector("#slPrice").addEventListener("input", (e) => { uiState.cvpPriceDelta = Number(e.target.value); renderCVP(container); });
      container.querySelector("#slVar").addEventListener("input", (e) => { uiState.cvpVarDelta = Number(e.target.value); renderCVP(container); });
      container.querySelector("#slFixed").addEventListener("input", (e) => { uiState.cvpFixedDelta = Number(e.target.value); renderCVP(container); });
    }
  }

  // ==================== #2. DỰ TOÁN TỔNG THỂ 4 QUÝ & DÒNG TIỀN ====================
  function renderBudget(container) {
    const state = Store.getState();
    const activeYear = Store.getActiveYear();
    const budgetYear = activeYear + 1;
    const res = Engine.computeMasterBudget(state, { budgetYear, collectCurrentPct: uiState.budgetCollectCurr });

    container.innerHTML = `
      ${lineageBar(["Dữ liệu nền", "Kinh doanh", "Sản xuất", "Mua hàng", "Nhân sự", "Kế toán TC"])}
      ${!res.hasData ? `<div class="card">${emptyBox(`Chưa có dữ liệu Dự báo bán hàng cho Năm ${budgetYear}`, `Vào Phòng Kinh doanh → Tab 2 (Kế hoạch) để nhập Dự báo 4 quý năm ${budgetYear}.`)}</div>` : `
        <div class="callout">
          <strong>Kỳ dự toán: Năm ${budgetYear} (Quý 1 – Quý 4/${budgetYear}).</strong> Số liệu được lập tự động dựa trên số dư tồn kho & công nợ cuối năm ${activeYear} chuyển sang, kết hợp với Dự báo bán hàng năm ${budgetYear} và Định mức chuẩn của 5 phòng ban.
        </div>

        <div class="whatif-panel">
          <div class="slider-row">
            <div class="slider-item">
              <label><span>Mô phỏng % Thu tiền khách hàng ngay trong quý</span><span>${uiState.budgetCollectCurr}%</span></label>
              <input type="range" id="slCollect" min="30" max="100" step="5" value="${uiState.budgetCollectCurr}" />
            </div>
          </div>
        </div>

        <div class="card">
          <div class="tabs">
            <button class="tab-btn ${uiState.budgetTab === "cash" ? "active" : ""}" data-bt="cash">Dự toán Tiền mặt ${budgetYear}</button>
            <button class="tab-btn ${uiState.budgetTab === "ops" ? "active" : ""}" data-bt="ops">Dự toán Vận hành ${budgetYear} (Tiêu thụ, SX, Vật tư, Lương, SXC)</button>
            <button class="tab-btn ${uiState.budgetTab === "fs" ? "active" : ""}" data-bt="fs">Báo cáo Tài chính Dự toán ${budgetYear}</button>
          </div>
          <div id="budgetTabContent"></div>
        </div>
      `}
    `;

    if (!res.hasData) return;

    container.querySelector("#slCollect").addEventListener("input", (e) => {
      uiState.budgetCollectCurr = Number(e.target.value);
      renderBudget(container);
    });
    container.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.budgetTab = btn.dataset.bt;
        renderBudget(container);
      });
    });

    const box = container.querySelector("#budgetTabContent");
    if (uiState.budgetTab === "cash") {
      const totalBorrow = res.cashBudget.reduce((a, c) => a + c.borrow, 0);
      box.innerHTML = `
        <div class="chart-box mb-3">${Charts.renderCashFlowChart(res.cashBudget, budgetYear)}</div>
        ${totalBorrow > 0 ? `<div class="callout callout-warn"><strong>Cảnh báo dòng tiền năm ${budgetYear}:</strong> Hệ thống phát hiện quý có tồn quỹ dưới mức tối thiểu và tự động đề xuất vay ngắn hạn tổng cộng <strong>${Store.fmtTrieu(totalBorrow)}</strong>.</div>` : `<div class="callout callout-good">Dòng tiền 4 quý năm ${budgetYear} an toàn, không cần vay bổ sung.</div>`}
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Chỉ tiêu dòng tiền (triệu VNĐ)</th><th class="num">Quý 1/${budgetYear}</th><th class="num">Quý 2/${budgetYear}</th><th class="num">Quý 3/${budgetYear}</th><th class="num">Quý 4/${budgetYear}</th></tr>
            </thead>
            <tbody>
              <tr><td>Tiền tồn đầu quý (Q1 chuyển từ cuối năm ${activeYear})</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.begCash)}</td>`).join("")}</tr>
              <tr><td>Tiền thu từ khách hàng</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.receipts)}</td>`).join("")}</tr>
              <tr class="row-highlight"><td>Tổng tiền sẵn có trong quý</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.available)}</td>`).join("")}</tr>
              <tr><td>Chi trả nhà cung cấp vật tư</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.payMat)}</td>`).join("")}</tr>
              <tr><td>Chi lương nhân công trực tiếp</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.payLabor)}</td>`).join("")}</tr>
              <tr><td>Chi sản xuất chung bằng tiền (đã loại khấu hao)</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.payOh)}</td>`).join("")}</tr>
              <tr><td>Chi bán hàng & quản lý bằng tiền</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.paySga)}</td>`).join("")}</tr>
              <tr><td>Chi mua máy móc thiết bị & Cổ tức</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.capex + c.dividend)}</td>`).join("")}</tr>
              <tr class="row-highlight"><td>Tổng tiền chi trong quý</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.totalOut)}</td>`).join("")}</tr>
              <tr><td>Cân đối thu chi trước tài trợ</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.surplusDeficit)}</td>`).join("")}</tr>
              <tr><td>Vay ngắn hạn đầu quý</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.borrow)}</td>`).join("")}</tr>
              <tr><td>Trả nợ gốc & Lãi vay</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.repayPrincipal + c.payInterest)}</td>`).join("")}</tr>
              <tr class="row-total"><td>Tiền tồn cuối quý</td>${res.cashBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.endCash)}</td>`).join("")}</tr>
            </tbody>
          </table>
        </div>
      `;
    } else if (uiState.budgetTab === "ops") {
      box.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Chỉ tiêu dự toán bộ phận</th><th class="num">Quý 1/${budgetYear}</th><th class="num">Quý 2/${budgetYear}</th><th class="num">Quý 3/${budgetYear}</th><th class="num">Quý 4/${budgetYear}</th></tr>
            </thead>
            <tbody>
              <tr><td>Sản lượng tiêu thụ dự kiến (chai)</td>${res.quarters.map((q) => `<td class="num">${Store.fmtNum(q.salesQty)}</td>`).join("")}</tr>
              <tr><td>Doanh thu tiêu thụ dự toán</td>${res.quarters.map((q) => `<td class="num">${Store.fmtTrieu(q.salesRev)}</td>`).join("")}</tr>
              <tr><td>Sản lượng cần sản xuất (chai)</td>${res.prodBudget.map((p) => `<td class="num">${Store.fmtNum(p.prodQty)}</td>`).join("")}</tr>
              <tr><td>Chi phí mua vật tư dự kiến</td>${res.matBudget.map((m) => `<td class="num">${Store.fmtTrieu(m.purchaseCost)}</td>`).join("")}</tr>
              <tr><td>Chi phí nhân công trực tiếp</td>${res.laborBudget.map((l) => `<td class="num">${Store.fmtTrieu(l.cost)}</td>`).join("")}</tr>
              <tr><td>Tổng chi phí sản xuất chung</td>${res.ohBudget.map((o) => `<td class="num">${Store.fmtTrieu(o.totalOh)}</td>`).join("")}</tr>
              <tr><td>Giá trị thành phẩm tồn cuối quý</td>${res.fgInventoryBudget.map((f) => `<td class="num">${Store.fmtTrieu(f.endFgVal)}</td>`).join("")}</tr>
              <tr><td>Giá vốn hàng bán dự kiến</td>${res.cogsBudget.map((c) => `<td class="num">${Store.fmtTrieu(c.cogs)}</td>`).join("")}</tr>
              <tr><td>Tổng chi phí bán hàng & quản lý</td>${res.sgaBudget.map((s) => `<td class="num">${Store.fmtTrieu(s.totalSga)}</td>`).join("")}</tr>
            </tbody>
          </table>
        </div>
      `;
    } else {
      const is = res.incomeStatement;
      const bs = res.balanceSheet;
      box.innerHTML = `
        <div class="grid-2">
          <div>
            <h3 class="card-title mb-3">Báo cáo KQKD Dự toán — Cả năm ${budgetYear}</h3>
            <div class="table-wrap">
              <table>
                <tbody>
                  <tr><td>Doanh thu dự toán</td><td class="num">${Store.fmtTrieu(is.yearRev)}</td></tr>
                  <tr><td>Giá vốn hàng bán</td><td class="num">${Store.fmtTrieu(is.yearCogs)}</td></tr>
                  <tr class="row-highlight"><td>Lợi nhuận gộp</td><td class="num">${Store.fmtTrieu(is.yearGross)}</td></tr>
                  <tr><td>Chi phí Bán hàng & Quản lý</td><td class="num">${Store.fmtTrieu(is.yearSga)}</td></tr>
                  <tr><td>Chi phí lãi vay</td><td class="num">${Store.fmtTrieu(is.totalInterestYear)}</td></tr>
                  <tr class="row-total"><td>Lợi nhuận thuần từ HĐ SXKD</td><td class="num">${Store.fmtTrieu(is.yearNetProfit)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h3 class="card-title mb-3">Bảng Cân đối Kế toán Dự toán — Cuối năm ${budgetYear}</h3>
            <div class="table-wrap">
              <table>
                <tbody>
                  <tr><td>Tiền mặt cuối năm</td><td class="num">${Store.fmtTrieu(bs.endCashYear)}</td></tr>
                  <tr><td>Phải thu khách hàng cuối năm</td><td class="num">${Store.fmtTrieu(bs.endingAR)}</td></tr>
                  <tr><td>Tồn kho NVL + Thành phẩm</td><td class="num">${Store.fmtTrieu(bs.endingNvlVal + bs.endFgValYear)}</td></tr>
                  <tr><td>TSCĐ thuần cuối năm</td><td class="num">${Store.fmtTrieu(bs.endFixedNet)}</td></tr>
                  <tr class="row-highlight"><td>Tổng Tài sản dự toán</td><td class="num">${Store.fmtTrieu(bs.totalAssetsEnd)}</td></tr>
                  <tr><td>Phải trả NCC + Vay ngắn hạn cuối năm</td><td class="num">${Store.fmtTrieu(bs.endingAP + bs.endLoan)}</td></tr>
                  <tr><td>Vốn góp CSH + LN chưa phân phối</td><td class="num">${Store.fmtTrieu(bs.equity + bs.endRetained)}</td></tr>
                  <tr class="row-total"><td>Tổng Nguồn vốn dự toán</td><td class="num">${Store.fmtTrieu(bs.totalLiabEquityEnd)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }
  }

  // ==================== #3. ĐỊNH GIÁ BÁN DÀI HẠN ROI ====================
  function renderPricing(container) {
    const state = Store.getState();
    const res = Engine.computePricing(state, {
      roiPct: uiState.pricingRoi,
      volScalePct: uiState.pricingVolDelta,
    });

    container.innerHTML = `
      ${lineageBar(["Dữ liệu nền", "Kinh doanh", "Mua hàng", "Sản xuất", "Nhân sự", "Kế toán TC"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa đủ dữ liệu định giá dài hạn", "Cần có Định mức chuẩn, Dự báo bán hàng và Vốn đầu tư mục tiêu ROI.")}</div>` : `
        <div class="whatif-panel">
          <div class="slider-row">
            <div class="slider-item">
              <label><span>Tỷ lệ hoàn vốn mục tiêu (ROI)</span><span>${uiState.pricingRoi}%</span></label>
              <input type="range" id="slRoi" min="5" max="40" step="1" value="${uiState.pricingRoi}" />
            </div>
            <div class="slider-item">
              <label><span>Điều chỉnh sản lượng dự kiến</span><span>${uiState.pricingVolDelta > 0 ? "+" : ""}${uiState.pricingVolDelta}%</span></label>
              <input type="range" id="slPVol" min="-30" max="30" step="5" value="${uiState.pricingVolDelta}" />
            </div>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title mb-3">Khung giá bán 3 mốc & So sánh 2 phương pháp định giá</h2>
          <p class="card-desc mb-3">Vốn đầu tư: <strong>${Store.fmtTrieu(res.investedCapital)}</strong> · Lợi nhuận ROI mong muốn: <strong>${Store.fmtTrieu(res.targetReturnTotal)}</strong> (Hai phương pháp luôn cho cùng mức Giá bán mục tiêu)</p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th class="num">CP nền (PP Trực tiếp)</th>
                  <th class="num">% Tăng thêm (Trực tiếp)</th>
                  <th class="num">CP nền (PP Toàn bộ)</th>
                  <th class="num">% Tăng thêm (Toàn bộ)</th>
                  <th class="num">Giá sàn (Biến phí)</th>
                  <th class="num">Giá hòa vốn</th>
                  <th class="num">Giá mục tiêu ROI</th>
                </tr>
              </thead>
              <tbody>
                ${res.rows.map((r) => `
                  <tr>
                    <td><strong>${r.sku_id}</strong> — ${r.sku_name}</td>
                    <td class="num">${Store.fmtVnd(r.baseDirect)}</td>
                    <td class="num">${Store.fmtPct(r.markupDirectPct)}</td>
                    <td class="num">${Store.fmtVnd(r.baseFull)}</td>
                    <td class="num">${Store.fmtPct(r.markupFullPct)}</td>
                    <td class="num"><span class="badge badge-bad">${Store.fmtVnd(r.floorPrice)}</span></td>
                    <td class="num"><span class="badge badge-draft">${Store.fmtVnd(r.breakevenPrice)}</span></td>
                    <td class="num"><span class="badge badge-good">${Store.fmtVnd(r.targetPrice)}</span></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#slRoi").addEventListener("input", (e) => { uiState.pricingRoi = Number(e.target.value); renderPricing(container); });
      container.querySelector("#slPVol").addEventListener("input", (e) => { uiState.pricingVolDelta = Number(e.target.value); renderPricing(container); });
    }
  }

  // ==================== #4. KIỂM SOÁT BIẾN ĐỘNG ====================
  function renderVariance(container) {
    const state = Store.getState();
    const res = Engine.computeVariances(state, uiState.varScope, uiState.varSalesMethod);

    container.innerHTML = `
      ${lineageBar(["Bảng Định mức chuẩn", "Kinh doanh", "Mua hàng", "Sản xuất & QC", "Nhân sự", "Kế toán TC"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa có dữ liệu thực tế để phân tích biến động", "Cần có dữ liệu Thực tế của 5 phòng ban và Bảng Định mức chuẩn.")}</div>` : `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Báo cáo Kiểm soát Biến động & Trách nhiệm Bộ phận — Năm 2026</h2>
              <p class="card-desc">Chi phí thực tế thấp hơn định mức là Tốt (T); cao hơn định mức là Không tốt (X)</p>
            </div>
            <div class="flex gap-2">
              <select class="select-input" id="selVarMethod">
                <option value="direct" ${uiState.varSalesMethod === "direct" ? "selected" : ""}>KL tiêu thụ: PP Trực tiếp</option>
                <option value="full" ${uiState.varSalesMethod === "full" ? "selected" : ""}>KL tiêu thụ: PP Đầy đủ</option>
              </select>
            </div>
          </div>

          <div class="chart-box mb-3">${Charts.renderWaterfallChart(res)}</div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Khoản mục biến động</th>
                  <th>Bộ phận chịu trách nhiệm</th>
                  <th class="num">Giá trị biến động</th>
                  <th class="num">Tác động lên Lợi nhuận</th>
                  <th>Đánh giá</th>
                </tr>
              </thead>
              <tbody>
                ${res.items.map((it) => {
                  const isGood = it.profitImpact >= 0;
                  return `
                    <tr>
                      <td><strong>${it.code}</strong></td>
                      <td>${it.dept}</td>
                      <td class="num">${Store.fmtTrieu(it.raw)}</td>
                      <td class="num ${isGood ? "kpi-good" : "kpi-bad"}"><strong>${it.profitImpact >= 0 ? "+" : ""}${Store.fmtTrieu(it.profitImpact)}</strong></td>
                      <td><span class="badge ${isGood ? "badge-good" : "badge-bad"}">${isGood ? "Tốt (T)" : "Không tốt (X)"}</span></td>
                    </tr>
                  `;
                }).join("")}
                <tr class="row-total">
                  <td colspan="3">Tổng hợp chênh lệch (Lợi nhuận thực tế so với Kế hoạch)</td>
                  <td class="num ${res.totalImpact >= 0 ? "kpi-good" : "kpi-bad"}">${res.totalImpact >= 0 ? "+" : ""}${Store.fmtTrieu(res.totalImpact)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#selVarMethod").addEventListener("change", (e) => {
        uiState.varSalesMethod = e.target.value;
        renderVariance(container);
      });
    }
  }

  // ==================== #5. ĐƠN HÀNG ĐẶC BIỆT (OEM) ====================
  function renderSpecialOrder(container) {
    const state = Store.getState();
    const baseSo = state.special_orders;
    const overrides = {};
    if (uiState.soQtyOverride !== null) overrides.order_qty = uiState.soQtyOverride;
    if (uiState.soPriceOverride !== null) overrides.offer_price = uiState.soPriceOverride;
    const res = Engine.computeSpecialOrder(state, overrides);

    container.innerHTML = `
      ${lineageBar(["Kinh doanh (Đơn OEM)", "Sản xuất (Giờ máy rảnh)", "Mua hàng (Biến phí NVL)", "Kế toán TC (Loại ĐP chìm)"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa có thông tin Đơn hàng đặc biệt (OEM)", "Vào Phòng Kinh doanh → Tab 2 (Kế hoạch) nhập số lượng và giá khách đề nghị.")}</div>` : `
        <div class="decision-banner ${res.recommendAccept ? "accept" : "reject"}">
          <div>
            <div class="text-muted">Khuyến nghị cho Ban Giám đốc</div>
            <div class="decision-verdict">${res.recommendAccept ? "NÊN CHẤP NHẬN ĐƠN HÀNG OEM" : "NÊN TỪ CHỐI ĐƠN HÀNG OEM"}</div>
          </div>
          <div style="text-align:right;">
            <div class="text-muted">Lợi nhuận tăng thêm</div>
            <div class="decision-verdict">${res.netProfitImpact >= 0 ? "+" : ""}${Store.fmtTrieu(res.netProfitImpact)}</div>
          </div>
        </div>

        <div class="whatif-panel">
          <div class="slider-row">
            <div class="slider-item">
              <label><span>Số lượng đặt OEM (chai)</span><span>${Store.fmtNum(res.so.order_qty)}</span></label>
              <input type="range" id="slSoQty" min="50000" max="1500000" step="50000" value="${res.so.order_qty}" />
            </div>
            <div class="slider-item">
              <label><span>Giá khách đề nghị (VNĐ/chai)</span><span>${Store.fmtVnd(res.so.offer_price)}</span></label>
              <input type="range" id="slSoPrice" min="1500" max="5000" step="50" value="${res.so.offer_price}" />
            </div>
          </div>
        </div>

        <div class="card">
          <div class="callout ${res.hasIdleCapacity ? "callout-good" : "callout-warn"}">
            <strong>Kiểm tra công suất Quý ${res.so.quarter}:</strong>
            Giờ máy trống = <strong>${Store.fmtNum(res.idleHours, 1)}h</strong> | Đơn OEM cần = <strong>${Store.fmtNum(res.neededHours, 1)}h</strong> →
            ${res.hasIdleCapacity ? "Đủ năng lực nhàn rỗi (Chi phí cơ hội = 0)." : `Thiếu <strong>${Store.fmtNum(res.shortageHours, 1)}h</strong> → Bắt buộc tính Chi phí cơ hội (${Store.fmtTrieu(res.opportunityCost)})!`}
          </div>
          <div class="table-wrap">
            <table>
              <tbody>
                <tr><td>Doanh thu tăng thêm (${Store.fmtNum(res.so.order_qty)} chai × ${Store.fmtVnd(res.so.offer_price)})</td><td class="num">${Store.fmtTrieu(res.incrementalRev)}</td></tr>
                <tr><td>Trừ: Biến phí thích hợp (SX + Phí in tem riêng)</td><td class="num">−${Store.fmtTrieu(res.incrementalVarCost)}</td></tr>
                <tr><td>Trừ: Chi phí cơ hội (do thiếu công suất, nếu có)</td><td class="num">−${Store.fmtTrieu(res.opportunityCost)}</td></tr>
                <tr><td class="strike">Định phí SXC hiện hữu (Chi phí chìm — Tự động loại bỏ)</td><td class="num strike">0 trđ</td></tr>
                <tr class="row-total"><td>Lợi nhuận tăng thêm ròng</td><td class="num">${res.netProfitImpact >= 0 ? "+" : ""}${Store.fmtTrieu(res.netProfitImpact)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#slSoQty").addEventListener("input", (e) => { uiState.soQtyOverride = Number(e.target.value); renderSpecialOrder(container); });
      container.querySelector("#slSoPrice").addEventListener("input", (e) => { uiState.soPriceOverride = Number(e.target.value); renderSpecialOrder(container); });
    }
  }

  // ==================== #6. TỰ THỔI VỎ HAY MUA NGOÀI ====================
  function renderMakeOrBuy(container) {
    const state = Store.getState();
    const overrides = {};
    if (uiState.mbQtyOverride !== null) overrides.annualQty = uiState.mbQtyOverride;
    if (uiState.mbPreformOverride !== null) overrides.preformPrice = uiState.mbPreformOverride;
    const res = Engine.computeMakeOrBuy(state, overrides);

    container.innerHTML = `
      ${lineageBar(["Mua hàng (Giá vỏ + Ship + Phôi PET)", "Sản xuất (Sản lượng + Điện)", "Nhân sự (Kỹ sư)", "Kế toán TC (Khấu hao máy thổi)"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa đủ dữ liệu bài toán Tự thổi vỏ vs. Mua ngoài", "Cần nhập giá mua vỏ, phí ship, giá phôi PET (Mua hàng) và giá máy thổi (Kế toán TC).")}</div>` : `
        <div class="decision-banner ${res.recommendMake ? "accept" : "reject"}">
          <div>
            <div class="text-muted">Khuyến nghị đầu tư dây chuyền thổi vỏ</div>
            <div class="decision-verdict">${res.recommendMake ? "NÊN ĐẦU TƯ TỰ THỔI VỎ CHAI" : "NÊN TIẾP TỤC MUA NGOÀI 100% VỎ"}</div>
          </div>
          <div style="text-align:right;">
            <div class="text-muted">Chênh lệch chi phí / năm</div>
            <div class="decision-verdict">${res.savingsIfMake >= 0 ? "Tiết kiệm " : "Đắt hơn "}${Store.fmtTrieu(Math.abs(res.savingsIfMake))}</div>
          </div>
        </div>

        <div class="whatif-panel">
          <div class="slider-row">
            <div class="slider-item">
              <label><span>Sản lượng vỏ cần / năm</span><span>${Store.fmtNum(res.annualQty)} vỏ</span></label>
              <input type="range" id="slMbQty" min="2000000" max="20000000" step="500000" value="${res.annualQty}" />
            </div>
            <div class="slider-item">
              <label><span>Giá phôi nhựa PET (VNĐ/phôi)</span><span>${Store.fmtVnd(res.preformPrice)}</span></label>
              <input type="range" id="slMbPref" min="250" max="800" step="10" value="${res.preformPrice}" />
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3 class="card-title">Biểu đồ điểm sản lượng bàng quan</h3>
            <div class="chart-box">${Charts.renderMakeBuyChart(res)}</div>
            <div class="callout" style="margin-bottom:0;">
              <strong>Sản lượng bàng quan:</strong> ${res.indifferenceQty ? Store.fmtNum(Math.round(res.indifferenceQty)) + " vỏ/năm" : "Không có giao điểm"}.
            </div>
          </div>
          <div class="card">
            <h3 class="card-title mb-3">Bảng so sánh chi phí thích hợp (1 năm)</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Khoản mục</th><th class="num">Mua ngoài</th><th class="num">Tự thổi vỏ</th></tr></thead>
                <tbody>
                  <tr><td>Giá mua vỏ rỗng (${Store.fmtVnd(res.buyBasePrice)}/vỏ) + Ship (${Store.fmtVnd(res.buyFreight)}/vỏ)</td><td class="num">${Store.fmtTrieu(res.totalBuyCost)}</td><td class="num">0 trđ</td></tr>
                  <tr><td>Phôi PET (${Store.fmtVnd(res.preformPrice)}) + Điện máy thổi (${Store.fmtVnd(res.powerPerUnit)})</td><td class="num">0 trđ</td><td class="num">${Store.fmtTrieu(res.annualQty * res.varMakePerUnit)}</td></tr>
                  <tr><td>Khấu hao máy thổi mới + Lương kỹ sư vận hành</td><td class="num">0 trđ</td><td class="num">${Store.fmtTrieu(res.annualFixedMake)}</td></tr>
                  <tr class="row-total"><td>Tổng chi phí thích hợp / năm</td><td class="num">${Store.fmtTrieu(res.totalBuyCost)}</td><td class="num">${Store.fmtTrieu(res.totalMakeCost)}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#slMbQty").addEventListener("input", (e) => { uiState.mbQtyOverride = Number(e.target.value); renderMakeOrBuy(container); });
      container.querySelector("#slMbPref").addEventListener("input", (e) => { uiState.mbPreformOverride = Number(e.target.value); renderMakeOrBuy(container); });
    }
  }

  // ==================== #7. GIỮ HAY NGỪNG DÒNG 350ML ====================
  function renderKeepOrDrop(container) {
    const state = Store.getState();
    const res = Engine.computeKeepOrDrop(state, { includeDiscountLoss: uiState.kdIncludeDiscount });

    container.innerHTML = `
      ${lineageBar(["Kinh doanh", "Mua hàng (Mất chiết khấu)", "Sản xuất (ĐP chuyền)", "Nhân sự (Lương tránh được)", "Kế toán TC (Loại ĐP chung)"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa có dữ liệu kinh doanh của dòng 350ml", "Cần có dữ liệu thực tế của sản phẩm SP-350 từ 5 phòng ban.")}</div>` : `
        <div class="decision-banner ${res.recommendKeep ? "accept" : "reject"}">
          <div>
            <div class="text-muted">Khuyến nghị đối với dòng chai 350ml</div>
            <div class="decision-verdict">${res.recommendKeep ? "NÊN TIẾP TỤC KINH DOANH DÒNG 350ml" : "CÂN NHẮC NGỪNG DÒNG 350ml"}</div>
          </div>
          <div style="text-align:right;">
            <div class="text-muted">Tác động lợi nhuận nếu NGỪNG</div>
            <div class="decision-verdict">${res.profitChangeIfDrop >= 0 ? "+" : ""}${Store.fmtTrieu(res.profitChangeIfDrop)}</div>
          </div>
        </div>

        <div class="card">
          <div class="flex items-center gap-2 mb-3">
            <input type="checkbox" id="chkKdDisc" ${uiState.kdIncludeDiscount ? "checked" : ""} />
            <label for="chkKdDisc" style="font-weight:600;cursor:pointer;">Tính thêm rủi ro mất chiết khấu mua vỏ chai từ Phòng Mua hàng (${Store.fmtTrieu(state.procurement_policies.bulk_discount_loss_if_drop || 0)}/năm)</label>
          </div>
          <div class="callout callout-warn">
            <strong>Bẫy kế toán thường gặp:</strong> Trên báo cáo phân bổ đầy đủ, dòng 350ml trông có vẻ lãi/lỗ <strong>${Store.fmtTrieu(res.reportedSegmentProfit)}</strong> do gánh định phí chung phân bổ (<strong>${Store.fmtTrieu(res.unavoidableShared)}</strong>). Tuy nhiên định phí chung này <em>không biến mất</em> nếu ngừng bán!
          </div>
          <div class="table-wrap">
            <table>
              <tbody>
                <tr><td>Số dư đảm phí bị mất đi nếu ngừng 350ml (Doanh thu ${Store.fmtTrieu(res.revenue350)} − Biến phí ${Store.fmtTrieu(res.varCost350)})</td><td class="num kpi-bad">−${Store.fmtTrieu(res.lostCM)}</td></tr>
                <tr><td>Cộng: Định phí trực tiếp chuyền 350ml tránh được (Sản xuất)</td><td class="num kpi-good">+${Store.fmtTrieu(res.directLineFixed)}</td></tr>
                <tr><td>Cộng: Lương nhân sự cắt/điều chuyển được (Nhân sự)</td><td class="num kpi-good">+${Store.fmtTrieu(res.avoidableSalary)}</td></tr>
                <tr><td>Trừ: Chiết khấu mua vỏ bị mất (Mua hàng)</td><td class="num kpi-bad">−${Store.fmtTrieu(res.discountLoss)}</td></tr>
                <tr><td class="strike">Định phí chung phân bổ (Không tránh được — Tự động loại bỏ)</td><td class="num strike">0 trđ</td></tr>
                <tr class="row-total"><td>Chênh lệch Lợi nhuận toàn công ty nếu NGỪNG 350ml</td><td class="num ${res.profitChangeIfDrop >= 0 ? "kpi-good" : "kpi-bad"}">${res.profitChangeIfDrop >= 0 ? "+" : ""}${Store.fmtTrieu(res.profitChangeIfDrop)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#chkKdDisc").addEventListener("change", (e) => {
        uiState.kdIncludeDiscount = e.target.checked;
        renderKeepOrDrop(container);
      });
    }
  }

  // ==================== #8. GIỚI HẠN GIỜ MÁY ====================
  function renderConstrained(container) {
    const state = Store.getState();
    const overrides = { quarter: uiState.crQuarter };
    if (uiState.crMaxHoursOverride !== null) overrides.maxHours = uiState.crMaxHoursOverride;
    const res = Engine.computeConstrainedResource(state, overrides);

    container.innerHTML = `
      ${lineageBar(["Dữ liệu nền (BOM)", "Kinh doanh (Nhu cầu tối đa)", "Sản xuất (Quỹ giờ máy)", "Mua hàng & Nhân sự & KTTC (SDĐP)"])}
      ${!res.hasData ? `<div class="card">${emptyBox("Chưa có dữ liệu Dự báo mùa cao điểm", "Cần nhập Dự báo bán hàng (Kinh doanh) và Quỹ giờ máy tối đa (Sản xuất).")}</div>` : `
        <div class="whatif-panel">
          <div class="slider-row">
            <div class="field-group">
              <label>Chọn quý cao điểm</label>
              <select class="select-input w-full" id="selCrQ">
                <option value="2" ${uiState.crQuarter === 2 ? "selected" : ""}>Quý 2 (Đầu mùa nóng)</option>
                <option value="3" ${uiState.crQuarter === 3 ? "selected" : ""}>Quý 3 (Đỉnh mùa nóng)</option>
              </select>
            </div>
            <div class="slider-item">
              <label><span>Tổng quỹ giờ máy khả dụng</span><span>${Store.fmtNum(res.maxHours)} giờ</span></label>
              <input type="range" id="slCrH" min="800" max="3500" step="50" value="${res.maxHours}" />
            </div>
          </div>
        </div>

        <div class="card">
          <div class="callout ${res.isConstrained ? "callout-warn" : "callout-good"}">
            Nhu cầu thị trường Quý ${res.quarter} cần <strong>${Store.fmtNum(res.totalDemandHours, 1)} giờ máy</strong>, quỹ khả dụng là <strong>${Store.fmtNum(res.maxHours)} giờ máy</strong> →
            ${res.isConstrained ? "<strong>Đang bị giới hạn công suất!</strong> Hệ thống đã xếp hạng ưu tiên theo <em>SDĐP / 1 giờ máy</em>." : "Đủ công suất đáp ứng 100% nhu cầu thị trường."}
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Thứ tự ưu tiên</th>
                  <th>Sản phẩm</th>
                  <th class="num">SDĐP đơn vị</th>
                  <th class="num">ĐM giờ máy/chai</th>
                  <th class="num">SDĐP / 1 giờ máy</th>
                  <th class="num">Nhu cầu tối đa</th>
                  <th class="num">Lệnh SX tối ưu</th>
                  <th class="num">Giờ máy phân bổ</th>
                  <th class="num">Tổng SDĐP đạt được</th>
                </tr>
              </thead>
              <tbody>
                ${res.allocation.map((a) => `
                  <tr>
                    <td><span class="badge badge-submitted">Ưu tiên #${a.rank}</span></td>
                    <td><strong>${a.sku_id}</strong> — ${a.sku_name}</td>
                    <td class="num">${Store.fmtVnd(a.cmUnit)}</td>
                    <td class="num">${Store.fmtNum(a.hoursPerUnit, 5)}</td>
                    <td class="num"><strong>${Store.fmtVnd(a.cmPerHour)}/h</strong></td>
                    <td class="num">${Store.fmtNum(a.demandQty)}</td>
                    <td class="num"><strong class="kpi-primary">${Store.fmtNum(a.allocatedQty)}</strong></td>
                    <td class="num">${Store.fmtNum(a.usedHours, 1)} h</td>
                    <td class="num">${Store.fmtTrieu(a.totalCM)}</td>
                  </tr>
                `).join("")}
                <tr class="row-total">
                  <td colspan="7">Tổng cộng Lệnh sản xuất tối ưu Quý ${res.quarter}</td>
                  <td class="num">${Store.fmtNum(res.totalUsedHours, 1)} / ${Store.fmtNum(res.maxHours)} h</td>
                  <td class="num kpi-good">${Store.fmtTrieu(res.totalMaxCM)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      `}
    `;

    if (res.hasData) {
      container.querySelector("#selCrQ").addEventListener("change", (e) => {
        uiState.crQuarter = Number(e.target.value);
        uiState.crMaxHoursOverride = null;
        renderConstrained(container);
      });
      container.querySelector("#slCrH").addEventListener("input", (e) => {
        uiState.crMaxHoursOverride = Number(e.target.value);
        renderConstrained(container);
      });
    }
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Views = window.AquaERP.Views || {};
  window.AquaERP.Views.Executive = {
    renderHome,
    renderBCTC,
    renderCVP,
    renderBudget,
    renderPricing,
    renderVariance,
    renderSpecialOrder,
    renderMakeOrBuy,
    renderKeepOrDrop,
    renderConstrained,
  };
})();
