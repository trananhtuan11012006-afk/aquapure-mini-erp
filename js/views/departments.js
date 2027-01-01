/**
 * Màn hình Nhóm B: 5 Cổng nhập liệu Phòng ban
 * Mô hình Chứng từ gốc theo ngày (Transaction-First):
 * - Tab 1: Sổ chứng từ gốc phát sinh hàng ngày -> Hệ thống tự động cộng dồn lên tổng kỳ
 * - Tab 2: Số liệu Kế hoạch 2027 & Giả định nghiệp vụ
 */
(function () {
  const { Store } = window.AquaERP;
  let activeSubTab = "actual";

  function statusBadge(st) {
    if (st === "LOCKED") return `<span class="badge badge-closed">Đã khóa sổ (Chỉ xem)</span>`;
    if (st === "SUBMITTED") return `<span class="badge badge-submitted">Đã gửi duyệt</span>`;
    return `<span class="badge badge-draft">Nháp</span>`;
  }

  function defaultDateForPeriod(period) {
    const m = String(period.month || 1).padStart(2, "0");
    return `${period.year || 2026}-${m}-15`;
  }

  function fmtDateVi(iso) {
    if (!iso) return "—";
    const p = String(iso).slice(0, 10).split("-");
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
  }

  function renderDeptShell(container, deptKey, deptTitle, desc, renderActual, renderPlan) {
    const state = Store.getState();
    const pid = state.active_period_id;
    const period = Store.getPeriod(pid);
    const subStatus = Store.getDeptSubmissionStatus(pid, deptKey);
    const locked = period.status === "CLOSED";

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${deptTitle} — ${period.label}</h2>
            <p class="card-desc">${desc}</p>
          </div>
          <div class="flex items-center gap-2">
            ${statusBadge(subStatus)}
            ${!locked ? `
              ${activeSubTab === "plan" ? `<button class="btn btn-sm btn-outline" id="btnDeptDraft">Lưu kế hoạch</button>` : ""}
              <button class="btn btn-sm btn-primary" id="btnDeptSubmit">Gửi duyệt kỳ này</button>
            ` : ""}
          </div>
        </div>

        <div class="tabs">
          <button class="tab-btn ${activeSubTab === "actual" ? "active" : ""}" data-tab="actual">1. Sổ Chứng từ Gốc theo ngày (${period.label})</button>
          <button class="tab-btn ${activeSubTab === "plan" ? "active" : ""}" data-tab="plan">2. Kế hoạch 2027 & Giả định</button>
        </div>

        <div id="deptTabBody"></div>
      </div>
    `;

    container.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeSubTab = btn.dataset.tab;
        renderDeptShell(container, deptKey, deptTitle, desc, renderActual, renderPlan);
      });
    });

    const body = container.querySelector("#deptTabBody");
    let savePlanFn = null;
    if (activeSubTab === "actual") {
      renderActual(body, state, pid, period, locked);
      bindJumpOpen(body);
    } else {
      savePlanFn = renderPlan(body, state, locked);
    }

    const btnDraft = container.querySelector("#btnDeptDraft");
    const btnSubmit = container.querySelector("#btnDeptSubmit");

    async function persistPlan(nextStatus) {
      if (savePlanFn) savePlanFn();
      const st = Store.getState();
      const Cloud = window.AquaERP.Cloud;
      try {
        if (activeSubTab === "plan") {
          if (deptKey === "sales") {
            await Cloud.syncSalesForecasts(st.sales_forecasts);
            await Cloud.syncPolicy("sales", st.special_orders);
          }
          if (deptKey === "procurement") await Cloud.syncPolicy("procurement", st.procurement_policies);
          if (deptKey === "production") await Cloud.syncPolicy("production", st.production_policies);
          if (deptKey === "hr") await Cloud.syncPolicy("hr", st.hr_plans);
          if (deptKey === "finance") await Cloud.syncPolicy("finance", st.finance_assumptions);
        }
        if (nextStatus) {
          Store.setDeptSubmissionStatus(pid, deptKey, nextStatus);
          await Cloud.syncSubmission(pid, deptKey, nextStatus);
        }
        window.AquaERP.App.toast(
          nextStatus === "SUBMITTED"
            ? `Đã gửi duyệt kỳ ${period.label} (${deptTitle}) lên Supabase!`
            : `Đã lưu kế hoạch ${deptTitle} lên Supabase!`,
          "success"
        );
      } catch (err) {
        window.AquaERP.App.toast("Lỗi đồng bộ Supabase: " + (err.message || err), "error");
      }
    }

    if (btnDraft) btnDraft.addEventListener("click", () => persistPlan(null));
    if (btnSubmit) btnSubmit.addEventListener("click", () => persistPlan("SUBMITTED"));
  }

  function lockedBanner(state, period, docName) {
    const openP = (state.periods || []).find((p) => p.status === "OPEN");
    return `
      <div class="callout callout-warn flex items-center justify-between" style="flex-wrap:wrap;gap:10px;">
        <span>Kỳ <strong>${period.label}</strong> đã khóa sổ nên tạm ẩn ô nhập ${docName} mới (chỉ xem lịch sử).</span>
        ${openP ? `<button type="button" class="btn btn-sm btn-primary btn-jump-open" data-pid="${openP.period_id}">Chuyển sang ${openP.label} (Đang mở) để nhập liệu</button>` : ""}
      </div>
    `;
  }

  function bindJumpOpen(body) {
    const btn = body.querySelector(".btn-jump-open");
    if (btn) {
      btn.addEventListener("click", () => {
        Store.updateState((s) => { s.active_period_id = btn.dataset.pid; });
      });
    }
  }

  // Helper thêm/xóa chứng từ lên Supabase và cập nhật Store
  async function addVoucherAndRefresh(table, stateKey, row, label) {
    try {
      const inserted = await window.AquaERP.Cloud.insertVoucher(table, row);
      Store.updateState((s) => { s[stateKey].unshift(inserted); });
      window.AquaERP.App.toast(`Đã ghi nhận ${label} lên Supabase!`, "success");
    } catch (err) {
      window.AquaERP.App.toast("Lỗi ghi nhận chứng từ: " + (err.message || err), "error");
    }
  }

  async function deleteVoucherAndRefresh(table, stateKey, id) {
    if (!confirm("Xóa chứng từ gốc này khỏi sổ?")) return;
    try {
      await window.AquaERP.Cloud.deleteVoucher(table, id);
      Store.updateState((s) => { s[stateKey] = s[stateKey].filter((r) => r.id !== id); });
      window.AquaERP.App.toast("Đã xóa chứng từ khỏi Supabase.", "success");
    } catch (err) {
      window.AquaERP.App.toast("Lỗi xóa chứng từ: " + (err.message || err), "error");
    }
  }

  // ==================== 1. PHÒNG KINH DOANH ====================
  function renderSales(container) {
    renderDeptShell(
      container,
      "sales",
      "1. Phòng Kinh doanh",
      "Ghi nhận từng phiếu bán hàng phát sinh theo ngày — hệ thống tự động cộng dồn lên doanh thu & sản lượng kỳ.",
      (body, state, pid, period, locked) => {
        const list = state.sales_entries
          .filter((r) => r.period_id === pid)
          .sort((a, b) => String(b.txn_date || "").localeCompare(String(a.txn_date || "")));
        const totQty = list.reduce((a, r) => a + (Number(r.actual_qty) || 0), 0);
        const totRev = list.reduce((a, r) => a + (Number(r.actual_qty) || 0) * (Number(r.actual_price) || 0), 0);
        const totVar = list.reduce((a, r) => a + (Number(r.actual_var_selling_cost) || 0), 0);

        body.innerHTML = `
          <div class="grid-4 mb-3">
            <div class="kpi-card"><div class="kpi-label">Số phiếu bán hàng (${period.label})</div><div class="kpi-value kpi-primary">${list.length} phiếu</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng sản lượng tự cộng dồn</div><div class="kpi-value">${Store.fmtNum(totQty)} chai</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng doanh thu kỳ</div><div class="kpi-value kpi-good">${Store.fmtTrieu(totRev)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng CP bán hàng biến đổi</div><div class="kpi-value">${Store.fmtTrieu(totVar)}</div></div>
          </div>

          ${!locked ? `
            <div class="whatif-panel">
              <strong>+ Ghi nhận Phiếu bán hàng mới (${period.label})</strong>
              <form id="frmAddSales" class="form-grid mt-2">
                <div class="field-group"><label>Ngày bán</label><input class="text-input" id="nsDate" type="date" required value="${defaultDateForPeriod(period)}" /></div>
                <div class="field-group"><label>Số chứng từ</label><input class="text-input" id="nsDoc" required placeholder="VD: BH-2612-04" value="BH-${period.period_id.slice(2,4)}${period.period_id.slice(6)}-0${list.length + 1}" /></div>
                <div class="field-group"><label>Khách hàng / Đại lý</label><input class="text-input" id="nsNote" required placeholder="VD: Đại lý Minh Anh" /></div>
                <div class="field-group">
                  <label>Sản phẩm</label>
                  <select class="select-input w-full" id="nsSku">
                    ${state.products.map((p) => `<option value="${p.sku_id}">${p.sku_id} — ${p.sku_name}</option>`).join("")}
                  </select>
                </div>
                <div class="field-group"><label>Sản lượng bán (chai)</label><input class="num-input" id="nsQty" type="number" min="1" required placeholder="50000" /></div>
                <div class="field-group"><label>Đơn giá bán (VNĐ/chai)</label><input class="num-input" id="nsPrice" type="number" min="1" step="50" required value="3250" /></div>
                <div class="field-group"><label>CP ship & hoa hồng (VNĐ)</label><input class="num-input" id="nsVar" type="number" min="0" step="10000" value="0" /></div>
                <div class="field-group" style="display:flex;align-items:flex-end;"><button class="btn btn-primary w-full" type="submit">+ Thêm phiếu bán</button></div>
              </form>
            </div>
          ` : lockedBanner(state, period, "phiếu bán hàng")}

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Số phiếu</th>
                  <th>Khách hàng / Kênh bán</th>
                  <th>Sản phẩm</th>
                  <th class="num">SL bán (chai)</th>
                  <th class="num">Đơn giá</th>
                  <th class="num">Doanh thu</th>
                  <th class="num">CP bán biến đổi</th>
                  ${!locked ? `<th></th>` : ""}
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `<tr><td colspan="${locked ? 8 : 9}" class="text-muted" style="text-align:center;padding:20px;">Chưa có phiếu bán hàng nào trong ${period.label}.</td></tr>` :
                  list.map((r) => `
                    <tr>
                      <td>${fmtDateVi(r.txn_date)}</td>
                      <td><strong>${r.doc_no || "—"}</strong></td>
                      <td>${r.note || "—"}</td>
                      <td><span class="badge badge-neutral">${r.sku_id}</span></td>
                      <td class="num">${Store.fmtNum(r.actual_qty)}</td>
                      <td class="num">${Store.fmtVnd(r.actual_price)}</td>
                      <td class="num"><strong>${Store.fmtTrieu(r.actual_qty * r.actual_price)}</strong></td>
                      <td class="num">${Store.fmtTrieu(r.actual_var_selling_cost)}</td>
                      ${!locked ? `<td><button class="btn btn-sm btn-outline btn-del-row" data-id="${r.id}">Xóa</button></td>` : ""}
                    </tr>
                  `).join("")}
              </tbody>
            </table>
          </div>
        `;

        const frm = body.querySelector("#frmAddSales");
        if (frm) {
          frm.addEventListener("submit", async (e) => {
            e.preventDefault();
            await addVoucherAndRefresh("sales_entries", "sales_entries", {
              period_id: pid,
              sku_id: body.querySelector("#nsSku").value,
              txn_date: body.querySelector("#nsDate").value,
              doc_no: body.querySelector("#nsDoc").value.trim(),
              note: body.querySelector("#nsNote").value.trim(),
              actual_qty: Number(body.querySelector("#nsQty").value) || 0,
              actual_price: Number(body.querySelector("#nsPrice").value) || 0,
              actual_var_selling_cost: Number(body.querySelector("#nsVar").value) || 0,
            }, "phiếu bán hàng");
          });
        }
        body.querySelectorAll(".btn-del-row").forEach((b) => {
          b.addEventListener("click", () => deleteVoucherAndRefresh("sales_entries", "sales_entries", b.dataset.id));
        });
      },
      (body, state, locked) => {
        const budgetYear = Store.getActiveYear() + 1;
        const so = state.special_orders;
        const yearFc = state.sales_forecasts.filter((f) => (Number(f.budget_year) || 2027) === budgetYear);
        const collectCurr = yearFc[0] ? yearFc[0].collect_current_pct : 60;
        const gridRows = [];
        [1, 2, 3, 4].forEach((q) => {
          state.products.forEach((p) => {
            const ex = yearFc.find((f) => Number(f.quarter) === q && f.sku_id === p.sku_id);
            gridRows.push({
              quarter: q,
              sku_id: p.sku_id,
              sku_name: p.sku_name,
              forecast_qty: ex ? ex.forecast_qty : 0,
              forecast_price: ex ? ex.forecast_price : 0,
              forecast_var_selling_rate: ex ? ex.forecast_var_selling_rate : 0,
            });
          });
        });

        body.innerHTML = `
          <h3 class="card-title mb-3">Dự báo bán hàng 4 Quý — Năm ${budgetYear}</h3>
          <div class="form-grid mb-3">
            <div class="field-group">
              <label>Tỷ lệ thu tiền ngay trong quý (%)</label>
              <input class="num-input" id="fCollectCurr" type="number" min="0" max="100" ${locked ? "disabled" : ""} value="${collectCurr}" />
            </div>
            <div class="field-group">
              <label>Tỷ lệ thu tiền ở quý sau (% — tự tính)</label>
              <input class="num-input" disabled value="${100 - collectCurr}" />
            </div>
          </div>
          <div class="table-wrap mb-3">
            <table>
              <thead>
                <tr>
                  <th>Quý (${budgetYear})</th>
                  <th>Sản phẩm</th>
                  <th class="num">SL bán dự kiến (chai)</th>
                  <th class="num">Giá bán dự kiến (đ/chai)</th>
                  <th class="num">Biến phí BH & QLDN dự kiến (đ/chai)</th>
                </tr>
              </thead>
              <tbody>
                ${gridRows.map((r) => `
                  <tr data-q="${r.quarter}" data-sku="${r.sku_id}">
                    <td><strong>Quý ${r.quarter}/${budgetYear}</strong></td>
                    <td>${r.sku_id} — ${r.sku_name}</td>
                    <td><input class="num-input ff-qty" type="number" ${locked ? "disabled" : ""} value="${r.forecast_qty}" /></td>
                    <td><input class="num-input ff-price" type="number" step="50" ${locked ? "disabled" : ""} value="${r.forecast_price}" /></td>
                    <td><input class="num-input ff-var" type="number" step="10" ${locked ? "disabled" : ""} value="${r.forecast_var_selling_rate}" /></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>

          <h3 class="card-title mt-4 mb-3">Đơn hàng gia công nhãn riêng (OEM)</h3>
          <div class="form-grid">
            <div class="field-group">
              <label>Loại sản phẩm khách đặt</label>
              <select class="select-input w-full" id="soSku" ${locked ? "disabled" : ""}>
                ${state.products.map((p) => `<option value="${p.sku_id}" ${so.sku_id === p.sku_id ? "selected" : ""}>${p.sku_name}</option>`).join("")}
              </select>
            </div>
            <div class="field-group">
              <label>Quý thực hiện (${budgetYear})</label>
              <select class="select-input w-full" id="soQuarter" ${locked ? "disabled" : ""}>
                ${[1, 2, 3, 4].map((q) => `<option value="${q}" ${Number(so.quarter) === q ? "selected" : ""}>Quý ${q}/${budgetYear}</option>`).join("")}
              </select>
            </div>
            <div class="field-group">
              <label>Số lượng đặt hàng (chai)</label>
              <input class="num-input" id="soQty" type="number" ${locked ? "disabled" : ""} value="${so.order_qty}" />
            </div>
            <div class="field-group">
              <label>Giá bán khách đề nghị (VNĐ/chai)</label>
              <input class="num-input" id="soPrice" type="number" step="50" ${locked ? "disabled" : ""} value="${so.offer_price}" />
            </div>
            <div class="field-group">
              <label>Chi phí in tem nhãn riêng (VNĐ/đơn)</label>
              <input class="num-input" id="soLabel" type="number" step="100000" ${locked ? "disabled" : ""} value="${so.extra_label_cost}" />
            </div>
          </div>
        `;

        return () => {
          Store.updateState((s) => {
            const cc = Number(body.querySelector("#fCollectCurr").value) || 60;
            const others = s.sales_forecasts.filter((f) => (Number(f.budget_year) || 2027) !== budgetYear);
            const list = [];
            body.querySelectorAll("tbody tr").forEach((tr) => {
              const q = Number(tr.dataset.q);
              const qty = Number(tr.querySelector(".ff-qty").value) || 0;
              const price = Number(tr.querySelector(".ff-price").value) || 0;
              const vr = Number(tr.querySelector(".ff-var").value) || 0;
              if (qty > 0 || price > 0) {
                list.push({
                  budget_year: budgetYear, quarter: q, sku_id: tr.dataset.sku,
                  forecast_qty: qty, forecast_price: price, forecast_var_selling_rate: vr,
                  collect_current_pct: cc, collect_next_pct: 100 - cc,
                });
              }
            });
            s.sales_forecasts = others.concat(list);
            s.special_orders = {
              sku_id: body.querySelector("#soSku").value,
              quarter: Number(body.querySelector("#soQuarter").value) || 4,
              order_qty: Number(body.querySelector("#soQty").value) || 0,
              offer_price: Number(body.querySelector("#soPrice").value) || 0,
              extra_label_cost: Number(body.querySelector("#soLabel").value) || 0,
              overtime_surcharge: 0,
            };
          });
        };
      }
    );
  }

  // ==================== 2. PHÒNG MUA HÀNG & KHO ====================
  function renderProcurement(container) {
    renderDeptShell(
      container,
      "procurement",
      "2. Phòng Mua hàng & Kho",
      "Ghi nhận từng phiếu nhập kho vật tư theo ngày — hệ thống tự tính đơn giá bình quân gia quyền & chi phí vận chuyển kỳ.",
      (body, state, pid, period, locked) => {
        const list = state.procurement_entries
          .filter((r) => r.period_id === pid)
          .sort((a, b) => String(b.txn_date || "").localeCompare(String(a.txn_date || "")));
        const totVal = list.reduce((a, r) => a + (Number(r.purchased_qty) || 0) * (Number(r.actual_unit_price) || 0), 0);
        const totShip = list.reduce((a, r) => a + (Number(r.inbound_freight_cost) || 0), 0);
        const mats = state.materials.filter((m) => m.material_id !== "VT-PHOI");

        body.innerHTML = `
          <div class="grid-3 mb-3">
            <div class="kpi-card"><div class="kpi-label">Số phiếu nhập kho (${period.label})</div><div class="kpi-value kpi-primary">${list.length} phiếu</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng giá trị vật tư nhập</div><div class="kpi-value">${Store.fmtTrieu(totVal)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng phí vận chuyển nhập kho</div><div class="kpi-value">${Store.fmtTrieu(totShip)}</div></div>
          </div>

          ${!locked ? `
            <div class="whatif-panel">
              <strong>+ Ghi nhận Phiếu nhập kho vật tư mới (${period.label})</strong>
              <form id="frmAddProc" class="form-grid mt-2">
                <div class="field-group"><label>Ngày nhập</label><input class="text-input" id="npDate" type="date" required value="${defaultDateForPeriod(period)}" /></div>
                <div class="field-group"><label>Số phiếu nhập</label><input class="text-input" id="npDoc" required value="NK-${period.period_id.slice(2,4)}${period.period_id.slice(6)}-0${list.length + 1}" /></div>
                <div class="field-group"><label>Nhà cung cấp / Ghi chú</label><input class="text-input" id="npNote" required placeholder="VD: Nhựa PET Đông Á" /></div>
                <div class="field-group">
                  <label>Vật tư</label>
                  <select class="select-input w-full" id="npMat">
                    ${mats.map((m) => `<option value="${m.material_id}">${m.material_id} — ${m.material_name}</option>`).join("")}
                  </select>
                </div>
                <div class="field-group"><label>SL nhập mua</label><input class="num-input" id="npQty" type="number" min="1" required placeholder="100000" /></div>
                <div class="field-group"><label>Đơn giá mua (VNĐ)</label><input class="num-input" id="npPrice" type="number" min="1" step="10" required value="550" /></div>
                <div class="field-group"><label>Phí ship nhập kho (VNĐ)</label><input class="num-input" id="npShip" type="number" min="0" step="10000" value="0" /></div>
                <div class="field-group" style="display:flex;align-items:flex-end;"><button class="btn btn-primary w-full" type="submit">+ Thêm phiếu nhập</button></div>
              </form>
            </div>
          ` : lockedBanner(state, period, "phiếu nhập kho")}

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Số phiếu</th>
                  <th>Nhà cung cấp / Diễn giải</th>
                  <th>Vật tư</th>
                  <th class="num">SL nhập</th>
                  <th class="num">Đơn giá</th>
                  <th class="num">Thành tiền</th>
                  <th class="num">Phí ship</th>
                  ${!locked ? `<th></th>` : ""}
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `<tr><td colspan="${locked ? 8 : 9}" class="text-muted" style="text-align:center;padding:20px;">Chưa có phiếu nhập kho trong ${period.label}.</td></tr>` :
                  list.map((r) => `
                    <tr>
                      <td>${fmtDateVi(r.txn_date)}</td>
                      <td><strong>${r.doc_no || "—"}</strong></td>
                      <td>${r.note || "—"}</td>
                      <td><span class="badge badge-neutral">${r.material_id}</span></td>
                      <td class="num">${Store.fmtNum(r.purchased_qty)}</td>
                      <td class="num">${Store.fmtVnd(r.actual_unit_price)}</td>
                      <td class="num"><strong>${Store.fmtTrieu(r.purchased_qty * r.actual_unit_price)}</strong></td>
                      <td class="num">${Store.fmtTrieu(r.inbound_freight_cost)}</td>
                      ${!locked ? `<td><button class="btn btn-sm btn-outline btn-del-row" data-id="${r.id}">Xóa</button></td>` : ""}
                    </tr>
                  `).join("")}
              </tbody>
            </table>
          </div>
        `;

        const frm = body.querySelector("#frmAddProc");
        if (frm) {
          frm.addEventListener("submit", async (e) => {
            e.preventDefault();
            await addVoucherAndRefresh("procurement_entries", "procurement_entries", {
              period_id: pid,
              material_id: body.querySelector("#npMat").value,
              txn_date: body.querySelector("#npDate").value,
              doc_no: body.querySelector("#npDoc").value.trim(),
              note: body.querySelector("#npNote").value.trim(),
              purchased_qty: Number(body.querySelector("#npQty").value) || 0,
              actual_unit_price: Number(body.querySelector("#npPrice").value) || 0,
              inbound_freight_cost: Number(body.querySelector("#npShip").value) || 0,
              ending_stock_qty: 0,
            }, "phiếu nhập kho");
          });
        }
        body.querySelectorAll(".btn-del-row").forEach((b) => {
          b.addEventListener("click", () => deleteVoucherAndRefresh("procurement_entries", "procurement_entries", b.dataset.id));
        });
      },
      (body, state, locked) => {
        const pp = state.procurement_policies;
        body.innerHTML = `
          <div class="form-grid">
            <div class="field-group"><label>Tỷ lệ dự trữ NVL cuối kỳ (% nhu cầu SX quý sau)</label><input class="num-input" id="ppStock" type="number" ${locked ? "disabled" : ""} value="${pp.target_stock_pct}" /></div>
            <div class="field-group"><label>Tỷ lệ trả tiền NCC ngay trong quý (%)</label><input class="num-input" id="ppPay" type="number" ${locked ? "disabled" : ""} value="${pp.pay_current_pct}" /></div>
            <div class="field-group"><label>Đơn giá mua vỏ PET bình quân (VNĐ/vỏ)</label><input class="num-input" id="ppBuyVo" type="number" step="10" ${locked ? "disabled" : ""} value="${pp.avg_bottle_buy_price}" /></div>
            <div class="field-group"><label>Phí vận chuyển vỏ rỗng bình quân (VNĐ/vỏ)</label><input class="num-input" id="ppFreightVo" type="number" step="5" ${locked ? "disabled" : ""} value="${pp.avg_bottle_freight_per_unit}" /></div>
            <div class="field-group"><label>Đơn giá phôi nhựa PET dự kiến (VNĐ/phôi)</label><input class="num-input" id="ppPreform" type="number" step="10" ${locked ? "disabled" : ""} value="${pp.pet_preform_unit_price}" /></div>
            <div class="field-group"><label>Chiết khấu bị mất nếu ngừng dòng 350ml (VNĐ/năm)</label><input class="num-input" id="ppDiscLoss" type="number" step="100000" ${locked ? "disabled" : ""} value="${pp.bulk_discount_loss_if_drop}" /></div>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            const pc = Number(body.querySelector("#ppPay").value) || 60;
            s.procurement_policies = {
              target_stock_pct: Number(body.querySelector("#ppStock").value) || 10,
              pay_current_pct: pc,
              pay_next_pct: 100 - pc,
              avg_bottle_buy_price: Number(body.querySelector("#ppBuyVo").value) || 0,
              avg_bottle_freight_per_unit: Number(body.querySelector("#ppFreightVo").value) || 0,
              pet_preform_unit_price: Number(body.querySelector("#ppPreform").value) || 0,
              bulk_discount_loss_if_drop: Number(body.querySelector("#ppDiscLoss").value) || 0,
            };
          });
        };
      }
    );
  }

  // ==================== 3. XƯỞNG SẢN XUẤT & QC ====================
  function renderProduction(container) {
    renderDeptShell(
      container,
      "production",
      "3. Xưởng Sản xuất & QC",
      "Ghi nhận từng lô / ca sản xuất theo ngày (thành phẩm đạt, chai móp/lỗi, vỏ xuất dùng, giờ máy) — tự cộng dồn lên kỳ.",
      (body, state, pid, period, locked) => {
        const list = state.production_logs
          .filter((r) => r.period_id === pid)
          .sort((a, b) => String(b.txn_date || "").localeCompare(String(a.txn_date || "")));
        const totGood = list.reduce((a, r) => a + (Number(r.good_output_qty) || 0), 0);
        const totDef = list.reduce((a, r) => a + (Number(r.defect_qty) || 0), 0);
        const totMh = list.reduce((a, r) => a + (Number(r.actual_machine_hours) || 0), 0);

        body.innerHTML = `
          <div class="grid-4 mb-3">
            <div class="kpi-card"><div class="kpi-label">Số lô / ca sản xuất</div><div class="kpi-value kpi-primary">${list.length} lô</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng TP đạt chuẩn</div><div class="kpi-value kpi-good">${Store.fmtNum(totGood)} chai</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng chai móp / lỗi QC</div><div class="kpi-value kpi-bad">${Store.fmtNum(totDef)} chai</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng giờ máy thực tế</div><div class="kpi-value">${Store.fmtNum(totMh, 1)} giờ</div></div>
          </div>

          ${!locked ? `
            <div class="whatif-panel">
              <strong>+ Ghi nhận Phiếu lô / ca sản xuất mới (${period.label})</strong>
              <form id="frmAddProd" class="form-grid mt-2">
                <div class="field-group"><label>Ngày sản xuất</label><input class="text-input" id="nprDate" type="date" required value="${defaultDateForPeriod(period)}" /></div>
                <div class="field-group"><label>Mã lô / Phiếu ca</label><input class="text-input" id="nprDoc" required value="SX-${period.period_id.slice(2,4)}${period.period_id.slice(6)}-0${list.length + 1}" /></div>
                <div class="field-group"><label>Ca / Ghi chú QC</label><input class="text-input" id="nprNote" required placeholder="VD: Ca 1 - Dây chuyền chiết rót A" /></div>
                <div class="field-group">
                  <label>Sản phẩm</label>
                  <select class="select-input w-full" id="nprSku">
                    ${state.products.map((p) => `<option value="${p.sku_id}">${p.sku_id} — ${p.sku_name}</option>`).join("")}
                  </select>
                </div>
                <div class="field-group"><label>TP đạt chuẩn (chai)</label><input class="num-input" id="nprGood" type="number" min="1" required placeholder="50000" /></div>
                <div class="field-group"><label>Chai móp / lỗi QC</label><input class="num-input" id="nprDef" type="number" min="0" value="0" /></div>
                <div class="field-group"><label>Vỏ PET xuất dùng</label><input class="num-input" id="nprVo" type="number" min="1" required placeholder="51500" /></div>
                <div class="field-group"><label>Giờ máy chạy thực tế</label><input class="num-input" id="nprMh" type="number" min="0.1" step="0.5" required placeholder="25" /></div>
                <div class="field-group" style="display:flex;align-items:flex-end;"><button class="btn btn-primary w-full" type="submit">+ Thêm phiếu SX</button></div>
              </form>
            </div>
          ` : lockedBanner(state, period, "phiếu sản xuất")}

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Mã lô</th>
                  <th>Ca / Diễn giải</th>
                  <th>Sản phẩm</th>
                  <th class="num">TP đạt chuẩn</th>
                  <th class="num">Chai lỗi QC</th>
                  <th class="num">Vỏ xuất dùng</th>
                  <th class="num">Giờ máy</th>
                  ${!locked ? `<th></th>` : ""}
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `<tr><td colspan="${locked ? 8 : 9}" class="text-muted" style="text-align:center;padding:20px;">Chưa có phiếu sản xuất trong ${period.label}.</td></tr>` :
                  list.map((r) => `
                    <tr>
                      <td>${fmtDateVi(r.txn_date)}</td>
                      <td><strong>${r.doc_no || "—"}</strong></td>
                      <td>${r.note || "—"}</td>
                      <td><span class="badge badge-neutral">${r.sku_id}</span></td>
                      <td class="num"><strong>${Store.fmtNum(r.good_output_qty)}</strong></td>
                      <td class="num kpi-bad">${Store.fmtNum(r.defect_qty)}</td>
                      <td class="num">${Store.fmtNum(r.actual_vo_used)}</td>
                      <td class="num">${Store.fmtNum(r.actual_machine_hours, 1)} h</td>
                      ${!locked ? `<td><button class="btn btn-sm btn-outline btn-del-row" data-id="${r.id}">Xóa</button></td>` : ""}
                    </tr>
                  `).join("")}
              </tbody>
            </table>
          </div>
        `;

        const frm = body.querySelector("#frmAddProd");
        if (frm) {
          frm.addEventListener("submit", async (e) => {
            e.preventDefault();
            await addVoucherAndRefresh("production_logs", "production_logs", {
              period_id: pid,
              sku_id: body.querySelector("#nprSku").value,
              txn_date: body.querySelector("#nprDate").value,
              doc_no: body.querySelector("#nprDoc").value.trim(),
              note: body.querySelector("#nprNote").value.trim(),
              good_output_qty: Number(body.querySelector("#nprGood").value) || 0,
              defect_qty: Number(body.querySelector("#nprDef").value) || 0,
              actual_vo_used: Number(body.querySelector("#nprVo").value) || 0,
              actual_machine_hours: Number(body.querySelector("#nprMh").value) || 0,
              ending_fg_qty: 0,
            }, "phiếu sản xuất");
          });
        }
        body.querySelectorAll(".btn-del-row").forEach((b) => {
          b.addEventListener("click", () => deleteVoucherAndRefresh("production_logs", "production_logs", b.dataset.id));
        });
      },
      (body, state, locked) => {
        const pp = state.production_policies;
        body.innerHTML = `
          <div class="form-grid">
            ${[0, 1, 2, 3].map((i) => `
              <div class="field-group">
                <label>Quỹ giờ máy tối đa Quý ${i + 1}/2027 (giờ)</label>
                <input class="num-input pr-maxh" data-q="${i}" type="number" ${locked ? "disabled" : ""} value="${pp.quarterly_max_machine_hours[i] || 0}" />
              </div>
            `).join("")}
            <div class="field-group"><label>Tỷ lệ dự trữ TP cuối kỳ (% nhu cầu bán quý sau)</label><input class="num-input" id="prFgPct" type="number" ${locked ? "disabled" : ""} value="${pp.fg_target_stock_pct}" /></div>
            <div class="field-group"><label>Điện năng biến đổi nếu tự thổi vỏ (VNĐ/vỏ)</label><input class="num-input" id="prBlowPow" type="number" step="5" ${locked ? "disabled" : ""} value="${pp.blow_molding_var_power_cost}" /></div>
            <div class="field-group"><label>Định phí trực tiếp riêng chuyền 350ml (VNĐ/năm)</label><input class="num-input" id="prDirect350" type="number" step="1000000" ${locked ? "disabled" : ""} value="${pp.direct_line_avoidable_fixed_350}" /></div>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            const mh = [0, 0, 0, 0];
            body.querySelectorAll(".pr-maxh").forEach((inp) => { mh[Number(inp.dataset.q)] = Number(inp.value) || 0; });
            s.production_policies = {
              quarterly_max_machine_hours: mh,
              fg_target_stock_pct: Number(body.querySelector("#prFgPct").value) || 15,
              blow_molding_var_power_cost: Number(body.querySelector("#prBlowPow").value) || 0,
              direct_line_avoidable_fixed_350: Number(body.querySelector("#prDirect350").value) || 0,
            };
          });
        };
      }
    );
  }

  // ==================== 4. PHÒNG NHÂN SỰ ====================
  function renderHR(container) {
    renderDeptShell(
      container,
      "hr",
      "4. Phòng Nhân sự",
      "Ghi nhận phiếu chấm công & bảng lương theo từng tuần/đợt — hệ thống tự cộng dồn tổng giờ công và quỹ lương tháng.",
      (body, state, pid, period, locked) => {
        const list = state.hr_timesheets
          .filter((r) => r.period_id === pid)
          .sort((a, b) => String(b.txn_date || "").localeCompare(String(a.txn_date || "")));
        const totH = list.reduce((a, r) => a + (Number(r.actual_labor_hours) || 0), 0);
        const totDirect = list.reduce((a, r) => a + (Number(r.actual_labor_cost) || 0), 0);
        const totInd = list.reduce((a, r) => a + (Number(r.indirect_salary_cost) || 0), 0);

        body.innerHTML = `
          <div class="grid-4 mb-3">
            <div class="kpi-card"><div class="kpi-label">Số phiếu chấm công</div><div class="kpi-value kpi-primary">${list.length} phiếu</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng giờ LĐTT thực tế</div><div class="kpi-value">${Store.fmtNum(totH, 1)} giờ</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng lương LĐTT</div><div class="kpi-value">${Store.fmtTrieu(totDirect)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng quỹ lương gián tiếp</div><div class="kpi-value">${Store.fmtTrieu(totInd)}</div></div>
          </div>

          ${!locked ? `
            <div class="whatif-panel">
              <strong>+ Ghi nhận Phiếu chấm công / Đợt lương mới (${period.label})</strong>
              <form id="frmAddHr" class="form-grid mt-2">
                <div class="field-group"><label>Ngày chốt công</label><input class="text-input" id="nhDate" type="date" required value="${defaultDateForPeriod(period)}" /></div>
                <div class="field-group"><label>Số phiếu</label><input class="text-input" id="nhDoc" required value="CC-${period.period_id.slice(2,4)}${period.period_id.slice(6)}-0${list.length + 1}" /></div>
                <div class="field-group"><label>Đợt chấm công / Ghi chú</label><input class="text-input" id="nhNote" required placeholder="VD: Chấm công tuần 1" /></div>
                <div class="field-group">
                  <label>Chuyền sản phẩm</label>
                  <select class="select-input w-full" id="nhSku">
                    ${state.products.map((p) => `<option value="${p.sku_id}">${p.sku_id} — ${p.sku_name}</option>`).join("")}
                  </select>
                </div>
                <div class="field-group"><label>Giờ LĐTT thực tế</label><input class="num-input" id="nhH" type="number" min="0" step="1" required value="0" /></div>
                <div class="field-group"><label>Lương LĐTT thực tế (VNĐ)</label><input class="num-input" id="nhDirect" type="number" min="0" step="100000" required value="0" /></div>
                <div class="field-group"><label>Lương gián tiếp (nếu có — VNĐ)</label><input class="num-input" id="nhInd" type="number" min="0" step="1000000" value="0" /></div>
                <div class="field-group" style="display:flex;align-items:flex-end;"><button class="btn btn-primary w-full" type="submit">+ Thêm phiếu công</button></div>
              </form>
            </div>
          ` : lockedBanner(state, period, "phiếu chấm công")}

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Số phiếu</th>
                  <th>Đợt chấm công / Diễn giải</th>
                  <th>Chuyền</th>
                  <th class="num">Giờ LĐTT</th>
                  <th class="num">Lương LĐTT</th>
                  <th class="num">Lương gián tiếp</th>
                  ${!locked ? `<th></th>` : ""}
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `<tr><td colspan="${locked ? 7 : 8}" class="text-muted" style="text-align:center;padding:20px;">Chưa có phiếu chấm công trong ${period.label}.</td></tr>` :
                  list.map((r) => `
                    <tr>
                      <td>${fmtDateVi(r.txn_date)}</td>
                      <td><strong>${r.doc_no || "—"}</strong></td>
                      <td>${r.note || "—"}</td>
                      <td><span class="badge badge-neutral">${r.sku_id}</span></td>
                      <td class="num">${Store.fmtNum(r.actual_labor_hours, 1)} h</td>
                      <td class="num"><strong>${Store.fmtTrieu(r.actual_labor_cost)}</strong></td>
                      <td class="num">${Store.fmtTrieu(r.indirect_salary_cost)}</td>
                      ${!locked ? `<td><button class="btn btn-sm btn-outline btn-del-row" data-id="${r.id}">Xóa</button></td>` : ""}
                    </tr>
                  `).join("")}
              </tbody>
            </table>
          </div>
        `;

        const frm = body.querySelector("#frmAddHr");
        if (frm) {
          frm.addEventListener("submit", async (e) => {
            e.preventDefault();
            await addVoucherAndRefresh("hr_timesheets", "hr_timesheets", {
              period_id: pid,
              sku_id: body.querySelector("#nhSku").value,
              txn_date: body.querySelector("#nhDate").value,
              doc_no: body.querySelector("#nhDoc").value.trim(),
              note: body.querySelector("#nhNote").value.trim(),
              actual_labor_hours: Number(body.querySelector("#nhH").value) || 0,
              actual_labor_cost: Number(body.querySelector("#nhDirect").value) || 0,
              indirect_salary_cost: Number(body.querySelector("#nhInd").value) || 0,
            }, "phiếu chấm công");
          });
        }
        body.querySelectorAll(".btn-del-row").forEach((b) => {
          b.addEventListener("click", () => deleteVoucherAndRefresh("hr_timesheets", "hr_timesheets", b.dataset.id));
        });
      },
      (body, state, locked) => {
        const hp = state.hr_plans;
        body.innerHTML = `
          <div class="form-grid">
            <div class="field-group"><label>Lương kỹ sư vận hành máy thổi vỏ mới (VNĐ/năm)</label><input class="num-input" id="hpEng" type="number" step="1000000" ${locked ? "disabled" : ""} value="${hp.blow_molding_engineer_salary}" /></div>
            <div class="field-group"><label>Phần lương cắt giảm / điều chuyển được nếu ngừng dòng 350ml (VNĐ/năm)</label><input class="num-input" id="hpDrop" type="number" step="1000000" ${locked ? "disabled" : ""} value="${hp.avoidable_salary_if_drop_350}" /></div>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.hr_plans = {
              blow_molding_engineer_salary: Number(body.querySelector("#hpEng").value) || 0,
              avoidable_salary_if_drop_350: Number(body.querySelector("#hpDrop").value) || 0,
            };
          });
        };
      }
    );
  }

  // ==================== 5. KẾ TOÁN TÀI CHÍNH & KỸ THUẬT ====================
  function renderFinance(container) {
    renderDeptShell(
      container,
      "finance",
      "5. Phòng Kế toán TC & Kỹ thuật",
      "Ghi nhận từng hóa đơn điện, bảo trì, khấu hao & chi phí vận hành theo ngày — hệ thống tự phân loại & cộng dồn lên kỳ.",
      (body, state, pid, period, locked) => {
        const list = state.finance_ledger
          .filter((r) => r.period_id === pid)
          .sort((a, b) => String(b.txn_date || "").localeCompare(String(a.txn_date || "")));
        const totMixed = list.reduce((a, r) => a + (Number(r.mixed_utility_maint_cost) || 0), 0);
        const totFoh = list.reduce((a, r) => a + (Number(r.actual_fixed_oh_total) || 0), 0);
        const totFsga = list.reduce((a, r) => a + (Number(r.actual_fixed_sga_total) || 0), 0);

        const typeLabel = {
          mixed_utility: "Điện & Bảo trì (Hỗn hợp)",
          fixed_oh_cash: "ĐP Sản xuất chung (Bằng tiền)",
          fixed_oh_depr: "Khấu hao TSCĐ Sản xuất",
          fixed_sga: "ĐP Bán hàng & QLDN",
        };

        body.innerHTML = `
          <div class="grid-4 mb-3">
            <div class="kpi-card"><div class="kpi-label">Số chứng từ chi phí</div><div class="kpi-value kpi-primary">${list.length} hóa đơn</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng điện & bảo trì (Hỗn hợp)</div><div class="kpi-value">${Store.fmtTrieu(totMixed)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng ĐP Sản xuất chung</div><div class="kpi-value">${Store.fmtTrieu(totFoh)}</div></div>
            <div class="kpi-card"><div class="kpi-label">Tổng ĐP Bán hàng & QLDN</div><div class="kpi-value">${Store.fmtTrieu(totFsga)}</div></div>
          </div>

          ${!locked ? `
            <div class="whatif-panel">
              <strong>+ Ghi nhận Chứng từ chi phí / Hóa đơn mới (${period.label})</strong>
              <form id="frmAddFin" class="form-grid mt-2">
                <div class="field-group"><label>Ngày hóa đơn</label><input class="text-input" id="nfDate" type="date" required value="${defaultDateForPeriod(period)}" /></div>
                <div class="field-group"><label>Số chứng từ</label><input class="text-input" id="nfDoc" required value="CP-${period.period_id.slice(2,4)}${period.period_id.slice(6)}-0${list.length + 1}" /></div>
                <div class="field-group">
                  <label>Loại chi phí</label>
                  <select class="select-input w-full" id="nfType">
                    <option value="mixed_utility">Điện & Bảo trì máy móc (Chi phí hỗn hợp)</option>
                    <option value="fixed_oh_cash">Định phí SXC bằng tiền (Thuê xưởng, bảo vệ...)</option>
                    <option value="fixed_oh_depr">Khấu hao TSCĐ sản xuất (Không bằng tiền)</option>
                    <option value="fixed_sga">Định phí Bán hàng & Quản lý doanh nghiệp</option>
                  </select>
                </div>
                <div class="field-group"><label>Diễn giải chứng từ</label><input class="text-input" id="nfNote" required placeholder="VD: Hóa đơn điện EVN đợt 2" /></div>
                <div class="field-group"><label>Số tiền phát sinh (VNĐ)</label><input class="num-input" id="nfAmt" type="number" min="1" step="100000" required placeholder="50000000" /></div>
                <div class="field-group" style="display:flex;align-items:flex-end;"><button class="btn btn-primary w-full" type="submit">+ Thêm chứng từ chi phí</button></div>
              </form>
            </div>
          ` : lockedBanner(state, period, "chứng từ chi phí")}

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Số CT</th>
                  <th>Nhóm chi phí</th>
                  <th>Diễn giải</th>
                  <th class="num">Điện & Bảo trì</th>
                  <th class="num">ĐP SXC (gồm KH)</th>
                  <th class="num">ĐP BH & QLDN</th>
                  ${!locked ? `<th></th>` : ""}
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `<tr><td colspan="${locked ? 7 : 8}" class="text-muted" style="text-align:center;padding:20px;">Chưa có chứng từ chi phí trong ${period.label}.</td></tr>` :
                  list.map((r) => `
                    <tr>
                      <td>${fmtDateVi(r.txn_date)}</td>
                      <td><strong>${r.doc_no || "—"}</strong></td>
                      <td><span class="badge badge-neutral">${typeLabel[r.cost_type] || r.cost_type}</span></td>
                      <td>${r.note || "—"}</td>
                      <td class="num">${r.mixed_utility_maint_cost ? Store.fmtTrieu(r.mixed_utility_maint_cost) : "—"}</td>
                      <td class="num">${r.actual_fixed_oh_total ? Store.fmtTrieu(r.actual_fixed_oh_total) : "—"}</td>
                      <td class="num">${r.actual_fixed_sga_total ? Store.fmtTrieu(r.actual_fixed_sga_total) : "—"}</td>
                      ${!locked ? `<td><button class="btn btn-sm btn-outline btn-del-row" data-id="${r.id}">Xóa</button></td>` : ""}
                    </tr>
                  `).join("")}
              </tbody>
            </table>
          </div>
        `;

        const frm = body.querySelector("#frmAddFin");
        if (frm) {
          frm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const t = body.querySelector("#nfType").value;
            const amt = Number(body.querySelector("#nfAmt").value) || 0;
            const row = {
              period_id: pid,
              txn_date: body.querySelector("#nfDate").value,
              doc_no: body.querySelector("#nfDoc").value.trim(),
              cost_type: t,
              note: body.querySelector("#nfNote").value.trim(),
              mixed_utility_maint_cost: t === "mixed_utility" ? amt : 0,
              actual_fixed_oh_total: (t === "fixed_oh_cash" || t === "fixed_oh_depr") ? amt : 0,
              fixed_oh_depreciation: t === "fixed_oh_depr" ? amt : 0,
              actual_fixed_sga_total: t === "fixed_sga" ? amt : 0,
              fixed_sga_depreciation: 0,
              shared_unavoidable_fixed: 0,
            };
            await addVoucherAndRefresh("finance_ledger", "finance_ledger", row, "chứng từ chi phí");
          });
        }
        body.querySelectorAll(".btn-del-row").forEach((b) => {
          b.addEventListener("click", () => deleteVoucherAndRefresh("finance_ledger", "finance_ledger", b.dataset.id));
        });
      },
      (body, state, locked) => {
        const fa = state.finance_assumptions;
        body.innerHTML = `
          <h3 class="card-title mb-3">Số dư đầu năm 2027 (chuyển từ cuối năm 2026) & Chính sách tiền mặt</h3>
          <div class="form-grid mb-3">
            <div class="field-group"><label>Tiền mặt đầu năm 2027 (VNĐ)</label><input class="num-input" id="faCash" type="number" ${locked ? "disabled" : ""} value="${fa.opening_cash}" /></div>
            <div class="field-group"><label>Phải thu KH đầu năm 2027 (VNĐ)</label><input class="num-input" id="faAr" type="number" ${locked ? "disabled" : ""} value="${fa.opening_ar}" /></div>
            <div class="field-group"><label>Phải trả NCC đầu năm 2027 (VNĐ)</label><input class="num-input" id="faAp" type="number" ${locked ? "disabled" : ""} value="${fa.opening_ap}" /></div>
            <div class="field-group"><label>Tồn kho NVL đầu năm 2027 (VNĐ)</label><input class="num-input" id="faNvl" type="number" ${locked ? "disabled" : ""} value="${fa.opening_inventory_nvl}" /></div>
            <div class="field-group"><label>TSCĐ thuần đầu năm 2027 (VNĐ)</label><input class="num-input" id="faFa" type="number" ${locked ? "disabled" : ""} value="${fa.opening_fixed_assets_net}" /></div>
            <div class="field-group"><label>Vốn góp CSH đầu năm 2027 (VNĐ)</label><input class="num-input" id="faEq" type="number" ${locked ? "disabled" : ""} value="${fa.opening_equity}" /></div>
            <div class="field-group"><label>LN chưa phân phối đầu năm 2027 (VNĐ)</label><input class="num-input" id="faRe" type="number" ${locked ? "disabled" : ""} value="${fa.opening_retained_earnings}" /></div>
            <div class="field-group"><label>Tồn quỹ tiền mặt tối thiểu (VNĐ)</label><input class="num-input" id="faMinCash" type="number" ${locked ? "disabled" : ""} value="${fa.min_cash_balance}" /></div>
            <div class="field-group"><label>Lãi suất vay ngắn hạn (%/năm)</label><input class="num-input" id="faRate" type="number" step="0.5" ${locked ? "disabled" : ""} value="${fa.loan_interest_rate_pct}" /></div>
          </div>

          <h3 class="card-title mt-4 mb-3">Mục tiêu Định giá ROI & Đầu tư máy thổi vỏ</h3>
          <div class="form-grid">
            <div class="field-group"><label>Tổng vốn đầu tư (VNĐ)</label><input class="num-input" id="faCap" type="number" ${locked ? "disabled" : ""} value="${fa.invested_capital}" /></div>
            <div class="field-group"><label>Tỷ lệ hoàn vốn mục tiêu ROI (%)</label><input class="num-input" id="faRoi" type="number" ${locked ? "disabled" : ""} value="${fa.target_roi_pct}" /></div>
            <div class="field-group"><label>Nguyên giá máy thổi vỏ mới (VNĐ)</label><input class="num-input" id="faBlowCost" type="number" ${locked ? "disabled" : ""} value="${fa.new_blow_machine_cost}" /></div>
            <div class="field-group"><label>Số năm sử dụng máy thổi</label><input class="num-input" id="faBlowYrs" type="number" ${locked ? "disabled" : ""} value="${fa.useful_life_years}" /></div>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.finance_assumptions = Object.assign({}, s.finance_assumptions, {
              opening_cash: Number(body.querySelector("#faCash").value) || 0,
              opening_ar: Number(body.querySelector("#faAr").value) || 0,
              opening_ap: Number(body.querySelector("#faAp").value) || 0,
              opening_inventory_nvl: Number(body.querySelector("#faNvl").value) || 0,
              opening_fixed_assets_net: Number(body.querySelector("#faFa").value) || 0,
              opening_equity: Number(body.querySelector("#faEq").value) || 0,
              opening_retained_earnings: Number(body.querySelector("#faRe").value) || 0,
              min_cash_balance: Number(body.querySelector("#faMinCash").value) || 0,
              loan_interest_rate_pct: Number(body.querySelector("#faRate").value) || 12,
              invested_capital: Number(body.querySelector("#faCap").value) || 0,
              target_roi_pct: Number(body.querySelector("#faRoi").value) || 20,
              new_blow_machine_cost: Number(body.querySelector("#faBlowCost").value) || 0,
              useful_life_years: Number(body.querySelector("#faBlowYrs").value) || 5,
            });
          });
        };
      }
    );
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Views = window.AquaERP.Views || {};
  window.AquaERP.Views.Departments = {
    renderSales,
    renderProcurement,
    renderProduction,
    renderHR,
    renderFinance,
  };
})();
