/**
 * Màn hình Nhóm B: 5 Cổng nhập liệu Phòng ban
 * Mỗi phòng ban chỉ nhập đúng bảng chứng từ của mình (tab Thực tế & tab Kế hoạch/Giả định)
 */
(function () {
  const { Store } = window.AquaERP;
  let activeSubTab = "actual";

  function statusBadge(st) {
    if (st === "LOCKED") return `<span class="badge badge-closed">Đã khóa sổ (Chỉ xem)</span>`;
    if (st === "SUBMITTED") return `<span class="badge badge-submitted">Đã gửi duyệt</span>`;
    return `<span class="badge badge-draft">Nháp</span>`;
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
              <button class="btn btn-sm btn-outline" id="btnDeptDraft">Lưu nháp</button>
              <button class="btn btn-sm btn-primary" id="btnDeptSubmit">Gửi duyệt kỳ này</button>
            ` : ""}
          </div>
        </div>

        <div class="tabs">
          <button class="tab-btn ${activeSubTab === "actual" ? "active" : ""}" data-tab="actual">1. Số liệu Thực tế (${period.label})</button>
          <button class="tab-btn ${activeSubTab === "plan" ? "active" : ""}" data-tab="plan">2. Số liệu Kế hoạch & Giả định</button>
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
    let saveFn = null;
    if (activeSubTab === "actual") {
      saveFn = renderActual(body, state, pid, locked);
    } else {
      saveFn = renderPlan(body, state, locked);
    }

    const btnDraft = container.querySelector("#btnDeptDraft");
    const btnSubmit = container.querySelector("#btnDeptSubmit");

    async function persistToCloud(nextStatus) {
      if (saveFn) saveFn();
      Store.setDeptSubmissionStatus(pid, deptKey, nextStatus);
      const st = Store.getState();
      const Cloud = window.AquaERP.Cloud;
      try {
        if (activeSubTab === "actual") {
          if (deptKey === "sales") await Cloud.syncSalesActual(pid, st.sales_entries);
          if (deptKey === "procurement") await Cloud.syncProcurementActual(pid, st.procurement_entries);
          if (deptKey === "production") await Cloud.syncProductionActual(pid, st.production_logs);
          if (deptKey === "hr") await Cloud.syncHrActual(pid, st.hr_timesheets);
          if (deptKey === "finance") await Cloud.syncFinanceActual(pid, st.finance_ledger);
        } else {
          if (deptKey === "sales") {
            await Cloud.syncSalesForecasts(st.sales_forecasts);
            await Cloud.syncPolicy("sales", st.special_orders);
          }
          if (deptKey === "procurement") await Cloud.syncPolicy("procurement", st.procurement_policies);
          if (deptKey === "production") await Cloud.syncPolicy("production", st.production_policies);
          if (deptKey === "hr") await Cloud.syncPolicy("hr", st.hr_plans);
          if (deptKey === "finance") await Cloud.syncPolicy("finance", st.finance_assumptions);
        }
        await Cloud.syncSubmission(pid, deptKey, nextStatus);
        window.AquaERP.App.toast(
          (nextStatus === "SUBMITTED" ? "Đã gửi duyệt & đồng bộ lên Supabase: " : "Đã lưu nháp lên Supabase: ") + deptTitle,
          "success"
        );
      } catch (err) {
        window.AquaERP.App.toast("Lỗi lưu Supabase: " + (err.message || err), "error");
      }
    }

    if (btnDraft) btnDraft.addEventListener("click", () => persistToCloud("DRAFT"));
    if (btnSubmit) btnSubmit.addEventListener("click", () => persistToCloud("SUBMITTED"));
  }

  // ==================== 1. PHÒNG KINH DOANH ====================
  function renderSales(container) {
    renderDeptShell(
      container,
      "sales",
      "1. Phòng Kinh doanh",
      "Nhập sản lượng bán, đơn giá, chi phí bán hàng biến đổi thực tế; dự báo 4 quý & thông tin đơn hàng đặc biệt (OEM).",
      (body, state, pid, locked) => {
        const rows = state.products.map((p) => {
          const ex = state.sales_entries.find((r) => r.period_id === pid && r.sku_id === p.sku_id);
          return {
            sku_id: p.sku_id,
            sku_name: p.sku_name,
            actual_qty: ex ? ex.actual_qty : 0,
            actual_price: ex ? ex.actual_price : 0,
            actual_var_selling_cost: ex ? ex.actual_var_selling_cost : 0,
          };
        });
        body.innerHTML = `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th class="num">Sản lượng bán thực tế (chai)</th>
                  <th class="num">Đơn giá bán thực tế (VNĐ/chai)</th>
                  <th class="num">CP bán hàng biến đổi thực tế (VNĐ)</th>
                  <th class="num">Doanh thu thuần (tự tính)</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r) => `
                  <tr data-sku="${r.sku_id}">
                    <td><strong>${r.sku_id}</strong> — ${r.sku_name}</td>
                    <td><input class="num-input f-qty" type="number" ${locked ? "disabled" : ""} value="${r.actual_qty}" /></td>
                    <td><input class="num-input f-price" type="number" step="50" ${locked ? "disabled" : ""} value="${r.actual_price}" /></td>
                    <td><input class="num-input f-var" type="number" step="10000" ${locked ? "disabled" : ""} value="${r.actual_var_selling_cost}" /></td>
                    <td class="num"><strong>${Store.fmtVnd(r.actual_qty * r.actual_price)}</strong></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.sales_entries = s.sales_entries.filter((r) => r.period_id !== pid);
            body.querySelectorAll("tbody tr").forEach((tr) => {
              const qty = Number(tr.querySelector(".f-qty").value) || 0;
              const price = Number(tr.querySelector(".f-price").value) || 0;
              const vcost = Number(tr.querySelector(".f-var").value) || 0;
              if (qty > 0 || price > 0 || vcost > 0) {
                s.sales_entries.push({
                  id: Store.uid("se"),
                  period_id: pid,
                  sku_id: tr.dataset.sku,
                  actual_qty: qty,
                  actual_price: price,
                  actual_var_selling_cost: vcost,
                });
              }
            });
          });
        };
      },
      (body, state, locked) => {
        const so = state.special_orders;
        const collectCurr = state.sales_forecasts[0] ? state.sales_forecasts[0].collect_current_pct : 60;
        const gridRows = [];
        [1, 2, 3, 4].forEach((q) => {
          state.products.forEach((p) => {
            const ex = state.sales_forecasts.find((f) => Number(f.quarter) === q && f.sku_id === p.sku_id);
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
          <h3 class="card-title mb-3">Bảng Dự báo bán hàng 4 Quý (Năm dự toán)</h3>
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
                  <th>Quý</th>
                  <th>Sản phẩm</th>
                  <th class="num">SL bán dự kiến (chai)</th>
                  <th class="num">Giá bán dự kiến (đ/chai)</th>
                  <th class="num">Biến phí BH & QLDN dự kiến (đ/chai)</th>
                </tr>
              </thead>
              <tbody>
                ${gridRows.map((r) => `
                  <tr data-q="${r.quarter}" data-sku="${r.sku_id}">
                    <td><strong>Quý ${r.quarter}</strong></td>
                    <td>${r.sku_id} — ${r.sku_name}</td>
                    <td><input class="num-input ff-qty" type="number" ${locked ? "disabled" : ""} value="${r.forecast_qty}" /></td>
                    <td><input class="num-input ff-price" type="number" step="50" ${locked ? "disabled" : ""} value="${r.forecast_price}" /></td>
                    <td><input class="num-input ff-var" type="number" step="10" ${locked ? "disabled" : ""} value="${r.forecast_var_selling_rate}" /></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>

          <h3 class="card-title mt-4 mb-3">Bảng Đơn hàng đặc biệt — Gia công nhãn riêng (OEM) (#5)</h3>
          <div class="form-grid">
            <div class="field-group">
              <label>Loại sản phẩm khách đặt</label>
              <select class="select-input w-full" id="soSku" ${locked ? "disabled" : ""}>
                ${state.products.map((p) => `<option value="${p.sku_id}" ${so.sku_id === p.sku_id ? "selected" : ""}>${p.sku_name}</option>`).join("")}
              </select>
            </div>
            <div class="field-group">
              <label>Quý thực hiện</label>
              <select class="select-input w-full" id="soQuarter" ${locked ? "disabled" : ""}>
                ${[1, 2, 3, 4].map((q) => `<option value="${q}" ${Number(so.quarter) === q ? "selected" : ""}>Quý ${q}</option>`).join("")}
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
            const list = [];
            body.querySelectorAll("tbody tr").forEach((tr) => {
              const q = Number(tr.dataset.q);
              const qty = Number(tr.querySelector(".ff-qty").value) || 0;
              const price = Number(tr.querySelector(".ff-price").value) || 0;
              const vr = Number(tr.querySelector(".ff-var").value) || 0;
              if (qty > 0 || price > 0) {
                list.push({
                  id: Store.uid("sf"),
                  quarter: q,
                  sku_id: tr.dataset.sku,
                  forecast_qty: qty,
                  forecast_price: price,
                  forecast_var_selling_rate: vr,
                  collect_current_pct: cc,
                  collect_next_pct: 100 - cc,
                });
              }
            });
            s.sales_forecasts = list;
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
      "Nhập phiếu mua vật tư (vỏ PET, nắp, tem, thùng), đơn giá thực tế, phí vận chuyển nhập kho, tồn kho và chính sách nhà cung cấp.",
      (body, state, pid, locked) => {
        const mats = state.materials.filter((m) => m.material_id !== "VT-PHOI");
        body.innerHTML = `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Vật tư</th>
                  <th class="num">SL nhập mua thực tế</th>
                  <th class="num">Đơn giá mua thực tế (VNĐ)</th>
                  <th class="num">Phí vận chuyển nhập kho (VNĐ)</th>
                  <th class="num">Tồn kho cuối kỳ thực tế</th>
                </tr>
              </thead>
              <tbody>
                ${mats.map((m) => {
                  const ex = state.procurement_entries.find((r) => r.period_id === pid && r.material_id === m.material_id);
                  return `
                    <tr data-mat="${m.material_id}">
                      <td><strong>${m.material_id}</strong> — ${m.material_name} (${m.unit})</td>
                      <td><input class="num-input p-qty" type="number" ${locked ? "disabled" : ""} value="${ex ? ex.purchased_qty : 0}" /></td>
                      <td><input class="num-input p-price" type="number" step="10" ${locked ? "disabled" : ""} value="${ex ? ex.actual_unit_price : 0}" /></td>
                      <td><input class="num-input p-ship" type="number" step="10000" ${locked ? "disabled" : ""} value="${ex ? ex.inbound_freight_cost : 0}" /></td>
                      <td><input class="num-input p-end" type="number" ${locked ? "disabled" : ""} value="${ex ? ex.ending_stock_qty : 0}" /></td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.procurement_entries = s.procurement_entries.filter((r) => r.period_id !== pid);
            body.querySelectorAll("tbody tr").forEach((tr) => {
              const qty = Number(tr.querySelector(".p-qty").value) || 0;
              const price = Number(tr.querySelector(".p-price").value) || 0;
              const ship = Number(tr.querySelector(".p-ship").value) || 0;
              const end = Number(tr.querySelector(".p-end").value) || 0;
              if (qty > 0 || price > 0 || end > 0) {
                s.procurement_entries.push({
                  id: Store.uid("pe"),
                  period_id: pid,
                  material_id: tr.dataset.mat,
                  purchased_qty: qty,
                  actual_unit_price: price,
                  inbound_freight_cost: ship,
                  ending_stock_qty: end,
                });
              }
            });
          });
        };
      },
      (body, state, locked) => {
        const pp = state.procurement_policies;
        body.innerHTML = `
          <div class="form-grid">
            <div class="field-group">
              <label>Tỷ lệ dự trữ NVL cuối kỳ (% nhu cầu SX quý sau)</label>
              <input class="num-input" id="ppStock" type="number" ${locked ? "disabled" : ""} value="${pp.target_stock_pct}" />
            </div>
            <div class="field-group">
              <label>Tỷ lệ trả tiền NCC ngay trong quý (%)</label>
              <input class="num-input" id="ppPay" type="number" ${locked ? "disabled" : ""} value="${pp.pay_current_pct}" />
            </div>
            <div class="field-group">
              <label>Đơn giá mua vỏ PET bình quân (VNĐ/vỏ) (#6)</label>
              <input class="num-input" id="ppBuyVo" type="number" step="10" ${locked ? "disabled" : ""} value="${pp.avg_bottle_buy_price}" />
            </div>
            <div class="field-group">
              <label>Phí vận chuyển vỏ rỗng bình quân (VNĐ/vỏ) (#6)</label>
              <input class="num-input" id="ppFreightVo" type="number" step="5" ${locked ? "disabled" : ""} value="${pp.avg_bottle_freight_per_unit}" />
            </div>
            <div class="field-group">
              <label>Đơn giá phôi nhựa PET dự kiến (VNĐ/phôi) (#6)</label>
              <input class="num-input" id="ppPreform" type="number" step="10" ${locked ? "disabled" : ""} value="${pp.pet_preform_unit_price}" />
            </div>
            <div class="field-group">
              <label>Chiết khấu bị mất nếu ngừng dòng 350ml (VNĐ/năm) (#7)</label>
              <input class="num-input" id="ppDiscLoss" type="number" step="100000" ${locked ? "disabled" : ""} value="${pp.bulk_discount_loss_if_drop}" />
            </div>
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
      "Nhập nhật ký sản xuất (thành phẩm đạt chuẩn, chai móp/lỗi, vỏ xuất dùng, giờ máy chạy thực tế) và công suất giờ máy từng quý.",
      (body, state, pid, locked) => {
        body.innerHTML = `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th class="num">TP đạt chuẩn (chai)</th>
                  <th class="num">Chai móp / lỗi QC</th>
                  <th class="num">Lượng vỏ PET xuất dùng thực tế</th>
                  <th class="num">Số giờ máy chạy thực tế</th>
                  <th class="num">Tồn kho TP cuối kỳ (chai)</th>
                </tr>
              </thead>
              <tbody>
                ${state.products.map((p) => {
                  const ex = state.production_logs.find((r) => r.period_id === pid && r.sku_id === p.sku_id);
                  return `
                    <tr data-sku="${p.sku_id}">
                      <td><strong>${p.sku_id}</strong> — ${p.sku_name}</td>
                      <td><input class="num-input pr-good" type="number" ${locked ? "disabled" : ""} value="${ex ? ex.good_output_qty : 0}" /></td>
                      <td><input class="num-input pr-def" type="number" ${locked ? "disabled" : ""} value="${ex ? ex.defect_qty : 0}" /></td>
                      <td><input class="num-input pr-vo" type="number" ${locked ? "disabled" : ""} value="${ex ? ex.actual_vo_used : 0}" /></td>
                      <td><input class="num-input pr-mh" type="number" step="1" ${locked ? "disabled" : ""} value="${ex ? ex.actual_machine_hours : 0}" /></td>
                      <td><input class="num-input pr-end" type="number" ${locked ? "disabled" : ""} value="${ex ? ex.ending_fg_qty : 0}" /></td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.production_logs = s.production_logs.filter((r) => r.period_id !== pid);
            body.querySelectorAll("tbody tr").forEach((tr) => {
              const good = Number(tr.querySelector(".pr-good").value) || 0;
              const def = Number(tr.querySelector(".pr-def").value) || 0;
              const vo = Number(tr.querySelector(".pr-vo").value) || 0;
              const mh = Number(tr.querySelector(".pr-mh").value) || 0;
              const end = Number(tr.querySelector(".pr-end").value) || 0;
              if (good > 0 || vo > 0 || mh > 0) {
                s.production_logs.push({
                  id: Store.uid("pl"),
                  period_id: pid,
                  sku_id: tr.dataset.sku,
                  good_output_qty: good,
                  defect_qty: def,
                  actual_vo_used: vo,
                  actual_machine_hours: mh,
                  ending_fg_qty: end,
                });
              }
            });
          });
        };
      },
      (body, state, locked) => {
        const pp = state.production_policies;
        body.innerHTML = `
          <div class="form-grid">
            ${[0, 1, 2, 3].map((i) => `
              <div class="field-group">
                <label>Quỹ giờ máy tối đa Quý ${i + 1} (giờ) (#5, #8)</label>
                <input class="num-input pr-maxh" data-q="${i}" type="number" ${locked ? "disabled" : ""} value="${pp.quarterly_max_machine_hours[i] || 0}" />
              </div>
            `).join("")}
            <div class="field-group">
              <label>Tỷ lệ dự trữ TP cuối kỳ (% nhu cầu bán quý sau)</label>
              <input class="num-input" id="prFgPct" type="number" ${locked ? "disabled" : ""} value="${pp.fg_target_stock_pct}" />
            </div>
            <div class="field-group">
              <label>Điện năng biến đổi nếu tự thổi vỏ (VNĐ/vỏ) (#6)</label>
              <input class="num-input" id="prBlowPow" type="number" step="5" ${locked ? "disabled" : ""} value="${pp.blow_molding_var_power_cost}" />
            </div>
            <div class="field-group">
              <label>Định phí trực tiếp riêng chuyền 350ml (VNĐ/năm) (#7)</label>
              <input class="num-input" id="prDirect350" type="number" step="1000000" ${locked ? "disabled" : ""} value="${pp.direct_line_avoidable_fixed_350}" />
            </div>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            const mh = [0, 0, 0, 0];
            body.querySelectorAll(".pr-maxh").forEach((inp) => {
              mh[Number(inp.dataset.q)] = Number(inp.value) || 0;
            });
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
      "Nhập bảng chấm công & tiền lương lao động trực tiếp theo chuyền sản phẩm, quỹ lương gián tiếp và kế hoạch nhân sự.",
      (body, state, pid, locked) => {
        const firstHr = state.hr_timesheets.find((r) => r.period_id === pid);
        const indirectTotal = firstHr ? firstHr.indirect_salary_cost : 0;
        body.innerHTML = `
          <div class="form-grid mb-3">
            <div class="field-group">
              <label>Quỹ lương khối gián tiếp trong kỳ (QC, Quản đốc, Văn phòng, BGĐ — VNĐ)</label>
              <input class="num-input" id="hrIndirect" type="number" step="1000000" ${locked ? "disabled" : ""} value="${indirectTotal}" />
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sản phẩm / Chuyền</th>
                  <th class="num">Giờ lao động trực tiếp thực tế (giờ)</th>
                  <th class="num">Tổng lương LĐTT thực tế (VNĐ)</th>
                  <th class="num">Đơn giá lương thực tế (tự tính)</th>
                </tr>
              </thead>
              <tbody>
                ${state.products.map((p) => {
                  const ex = state.hr_timesheets.find((r) => r.period_id === pid && r.sku_id === p.sku_id);
                  const h = ex ? ex.actual_labor_hours : 0;
                  const c = ex ? ex.actual_labor_cost : 0;
                  return `
                    <tr data-sku="${p.sku_id}">
                      <td><strong>${p.sku_id}</strong> — ${p.sku_name}</td>
                      <td><input class="num-input hr-h" type="number" ${locked ? "disabled" : ""} value="${h}" /></td>
                      <td><input class="num-input hr-c" type="number" step="100000" ${locked ? "disabled" : ""} value="${c}" /></td>
                      <td class="num">${h > 0 ? Store.fmtVnd(c / h) + "/h" : "—"}</td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.hr_timesheets = s.hr_timesheets.filter((r) => r.period_id !== pid);
            const ind = Number(body.querySelector("#hrIndirect").value) || 0;
            let first = true;
            body.querySelectorAll("tbody tr").forEach((tr) => {
              const h = Number(tr.querySelector(".hr-h").value) || 0;
              const c = Number(tr.querySelector(".hr-c").value) || 0;
              if (h > 0 || c > 0 || (first && ind > 0)) {
                s.hr_timesheets.push({
                  id: Store.uid("hr"),
                  period_id: pid,
                  sku_id: tr.dataset.sku,
                  actual_labor_hours: h,
                  actual_labor_cost: c,
                  indirect_salary_cost: first ? ind : 0,
                });
                first = false;
              }
            });
          });
        };
      },
      (body, state, locked) => {
        const hp = state.hr_plans;
        body.innerHTML = `
          <div class="form-grid">
            <div class="field-group">
              <label>Lương kỹ sư vận hành máy thổi vỏ mới (VNĐ/năm) (#6)</label>
              <input class="num-input" id="hpEng" type="number" step="1000000" ${locked ? "disabled" : ""} value="${hp.blow_molding_engineer_salary}" />
            </div>
            <div class="field-group">
              <label>Phần lương cắt giảm / điều chuyển được nếu ngừng dòng 350ml (VNĐ/năm) (#7)</label>
              <input class="num-input" id="hpDrop" type="number" step="1000000" ${locked ? "disabled" : ""} value="${hp.avoidable_salary_if_drop_350}" />
            </div>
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
      "Nhập sổ chi phí thực tế (điện/bảo trì hỗn hợp, định phí tách khấu hao), số dư đầu kỳ Bảng CĐKT và giả định tài chính.",
      (body, state, pid, locked) => {
        const ex = state.finance_ledger.find((r) => r.period_id === pid) || {
          mixed_utility_maint_cost: 0,
          actual_fixed_oh_total: 0,
          fixed_oh_depreciation: 0,
          actual_fixed_sga_total: 0,
          fixed_sga_depreciation: 0,
          shared_unavoidable_fixed: 0,
        };
        body.innerHTML = `
          <div class="form-grid">
            <div class="field-group">
              <label>Tiền điện & bảo trì máy móc (Chi phí hỗn hợp — VNĐ)</label>
              <input class="num-input" id="fnMixed" type="number" step="1000000" ${locked ? "disabled" : ""} value="${ex.mixed_utility_maint_cost}" />
            </div>
            <div class="field-group">
              <label>Tổng định phí SXC thực tế (VNĐ)</label>
              <input class="num-input" id="fnFoh" type="number" step="1000000" ${locked ? "disabled" : ""} value="${ex.actual_fixed_oh_total}" />
            </div>
            <div class="field-group">
              <label>Trong đó: Khấu hao TSCĐ sản xuất (không bằng tiền — VNĐ)</label>
              <input class="num-input" id="fnFohDep" type="number" step="1000000" ${locked ? "disabled" : ""} value="${ex.fixed_oh_depreciation}" />
            </div>
            <div class="field-group">
              <label>Tổng định phí BH & QLDN thực tế (VNĐ)</label>
              <input class="num-input" id="fnFsga" type="number" step="1000000" ${locked ? "disabled" : ""} value="${ex.actual_fixed_sga_total}" />
            </div>
            <div class="field-group">
              <label>Trong đó: Khấu hao khối BH & QLDN (VNĐ)</label>
              <input class="num-input" id="fnFsgaDep" type="number" step="1000000" ${locked ? "disabled" : ""} value="${ex.fixed_sga_depreciation}" />
            </div>
            <div class="field-group">
              <label>Định phí chung phân bổ không tránh được (VNĐ) (#7)</label>
              <input class="num-input" id="fnShared" type="number" step="1000000" ${locked ? "disabled" : ""} value="${ex.shared_unavoidable_fixed}" />
            </div>
          </div>
        `;
        return () => {
          Store.updateState((s) => {
            s.finance_ledger = s.finance_ledger.filter((r) => r.period_id !== pid);
            s.finance_ledger.push({
              id: Store.uid("fl"),
              period_id: pid,
              mixed_utility_maint_cost: Number(body.querySelector("#fnMixed").value) || 0,
              actual_fixed_oh_total: Number(body.querySelector("#fnFoh").value) || 0,
              fixed_oh_depreciation: Number(body.querySelector("#fnFohDep").value) || 0,
              actual_fixed_sga_total: Number(body.querySelector("#fnFsga").value) || 0,
              fixed_sga_depreciation: Number(body.querySelector("#fnFsgaDep").value) || 0,
              shared_unavoidable_fixed: Number(body.querySelector("#fnShared").value) || 0,
            });
          });
        };
      },
      (body, state, locked) => {
        const fa = state.finance_assumptions;
        body.innerHTML = `
          <h3 class="card-title mb-3">Số dư đầu kỳ Bảng CĐKT & Chính sách tiền mặt (#2)</h3>
          <div class="form-grid mb-3">
            <div class="field-group"><label>Tiền mặt đầu kỳ (VNĐ)</label><input class="num-input" id="faCash" type="number" ${locked ? "disabled" : ""} value="${fa.opening_cash}" /></div>
            <div class="field-group"><label>Phải thu KH đầu kỳ (VNĐ)</label><input class="num-input" id="faAr" type="number" ${locked ? "disabled" : ""} value="${fa.opening_ar}" /></div>
            <div class="field-group"><label>Phải trả NCC đầu kỳ (VNĐ)</label><input class="num-input" id="faAp" type="number" ${locked ? "disabled" : ""} value="${fa.opening_ap}" /></div>
            <div class="field-group"><label>Tồn kho NVL đầu kỳ (VNĐ)</label><input class="num-input" id="faNvl" type="number" ${locked ? "disabled" : ""} value="${fa.opening_inventory_nvl}" /></div>
            <div class="field-group"><label>TSCĐ thuần đầu kỳ (VNĐ)</label><input class="num-input" id="faFa" type="number" ${locked ? "disabled" : ""} value="${fa.opening_fixed_assets_net}" /></div>
            <div class="field-group"><label>Vốn góp CSH đầu kỳ (VNĐ)</label><input class="num-input" id="faEq" type="number" ${locked ? "disabled" : ""} value="${fa.opening_equity}" /></div>
            <div class="field-group"><label>LN chưa phân phối đầu kỳ (VNĐ)</label><input class="num-input" id="faRe" type="number" ${locked ? "disabled" : ""} value="${fa.opening_retained_earnings}" /></div>
            <div class="field-group"><label>Tồn quỹ tiền mặt tối thiểu (VNĐ)</label><input class="num-input" id="faMinCash" type="number" ${locked ? "disabled" : ""} value="${fa.min_cash_balance}" /></div>
            <div class="field-group"><label>Lãi suất vay ngắn hạn (%/năm)</label><input class="num-input" id="faRate" type="number" step="0.5" ${locked ? "disabled" : ""} value="${fa.loan_interest_rate_pct}" /></div>
          </div>

          <h3 class="card-title mt-4 mb-3">Mục tiêu Định giá ROI (#3) & Đầu tư máy thổi vỏ (#6)</h3>
          <div class="form-grid">
            <div class="field-group"><label>Tổng vốn đầu tư (VNĐ) (#3)</label><input class="num-input" id="faCap" type="number" ${locked ? "disabled" : ""} value="${fa.invested_capital}" /></div>
            <div class="field-group"><label>Tỷ lệ hoàn vốn mục tiêu ROI (%) (#3)</label><input class="num-input" id="faRoi" type="number" ${locked ? "disabled" : ""} value="${fa.target_roi_pct}" /></div>
            <div class="field-group"><label>Nguyên giá máy thổi vỏ mới (VNĐ) (#6)</label><input class="num-input" id="faBlowCost" type="number" ${locked ? "disabled" : ""} value="${fa.new_blow_machine_cost}" /></div>
            <div class="field-group"><label>Số năm sử dụng máy thổi (#6)</label><input class="num-input" id="faBlowYrs" type="number" ${locked ? "disabled" : ""} value="${fa.useful_life_years}" /></div>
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
