/**
 * Màn hình Nhóm A: Thiết lập Dữ liệu nền dùng chung (Master Data)
 * Gồm: Danh mục Sản phẩm & Vật tư, Bảng Định mức chuẩn, Quản lý Kỳ kế toán
 */
(function () {
  const { Store, Engine } = window.AquaERP;

  function renderMasterCatalog(container) {
    const state = Store.getState();
    container.innerHTML = `
      <div class="callout">
        <strong>Dữ liệu nền dùng chung</strong> là gốc liên kết cho cả 5 phòng ban. Toàn bộ các bảng nhập liệu và 8 báo cáo quản trị đều đối chiếu theo mã sản phẩm và mã vật tư tại đây.
      </div>
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Danh mục Sản phẩm (3 cỡ chai)</h2>
              <p class="card-desc">Các dòng sản phẩm tinh khiết sản xuất tại nhà máy</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Mã sản phẩm</th><th>Tên sản phẩm</th><th class="num">Dung tích (ml)</th></tr>
              </thead>
              <tbody>
                ${state.products.map((p) => `
                  <tr>
                    <td><strong>${p.sku_id}</strong></td>
                    <td>${p.sku_name}</td>
                    <td class="num">${Store.fmtNum(p.volume_ml)} ml</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Danh mục Vật tư đầu vào</h2>
              <p class="card-desc">Mô hình mua ngoài 100% bao bì (vỏ, nắp, tem, thùng) + phôi PET phương án dự phòng</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Mã vật tư</th><th>Tên vật tư</th><th>Đơn vị tính</th></tr>
              </thead>
              <tbody>
                ${state.materials.map((m) => `
                  <tr>
                    <td><strong>${m.material_id}</strong></td>
                    <td>${m.material_name}</td>
                    <td><span class="badge badge-neutral">${m.unit}</span></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderMasterBom(container) {
    const state = Store.getState();
    container.innerHTML = `
      <div class="callout">
        <strong>Định mức kỹ thuật & Chi phí chuẩn</strong> làm cơ sở tính giá thành định mức, lập dự toán năm 2027, đánh giá biến động và tối ưu công suất.
      </div>
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Định mức kỹ thuật & Chi phí chuẩn cho 1 chai thành phẩm</h2>
            <p class="card-desc">Chỉnh sửa trực tiếp và bấm "Lưu định mức chuẩn" — toàn bộ hệ thống sẽ tự tính lại</p>
          </div>
          <button class="btn btn-primary" id="btnSaveBom">Lưu định mức chuẩn</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th class="num">Giá vỏ PET (đ)</th>
                <th class="num">Giá nắp (đ)</th>
                <th class="num">Giá tem (đ)</th>
                <th class="num">Giá thùng (đ)</th>
                <th class="num">ĐM giờ LĐ (h/chai)</th>
                <th class="num">Đơn giá LĐ (đ/h)</th>
                <th class="num">ĐM giờ máy (h/chai)</th>
                <th class="num">BP SXC (đ/h LĐ)</th>
                <th class="num">ĐP SXC (đ/h máy)</th>
                <th class="num">Biến phí SX đv</th>
              </tr>
            </thead>
            <tbody>
              ${state.bom_standards.map((b, idx) => {
                const prod = state.products.find((p) => p.sku_id === b.sku_id);
                const sc = Engine.getStandardUnitCost(state, b.sku_id);
                return `
                  <tr data-idx="${idx}">
                    <td><strong>${b.sku_id}</strong><div class="text-muted">${prod ? prod.sku_name : ""}</div></td>
                    <td><input class="num-input bom-field" data-f="std_price_vo" type="number" step="10" value="${b.std_price_vo}" /></td>
                    <td><input class="num-input bom-field" data-f="std_price_nap" type="number" step="10" value="${b.std_price_nap}" /></td>
                    <td><input class="num-input bom-field" data-f="std_price_tem" type="number" step="10" value="${b.std_price_tem}" /></td>
                    <td><input class="num-input bom-field" data-f="std_price_thung" type="number" step="100" value="${b.std_price_thung}" /></td>
                    <td><input class="num-input bom-field" data-f="std_labor_hours" type="number" step="0.0001" value="${b.std_labor_hours}" /></td>
                    <td><input class="num-input bom-field" data-f="std_labor_rate" type="number" step="1000" value="${b.std_labor_rate}" /></td>
                    <td><input class="num-input bom-field" data-f="std_machine_hours" type="number" step="0.0001" value="${b.std_machine_hours}" /></td>
                    <td><input class="num-input bom-field" data-f="std_var_oh_rate" type="number" step="500" value="${b.std_var_oh_rate}" /></td>
                    <td><input class="num-input bom-field" data-f="std_fixed_oh_rate" type="number" step="1000" value="${b.std_fixed_oh_rate}" /></td>
                    <td class="num"><strong>${Store.fmtVnd(sc.varProd)}</strong></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#btnSaveBom").addEventListener("click", async () => {
      Store.updateState((s) => {
        container.querySelectorAll("tbody tr").forEach((tr) => {
          const idx = Number(tr.dataset.idx);
          tr.querySelectorAll(".bom-field").forEach((inp) => {
            s.bom_standards[idx][inp.dataset.f] = Number(inp.value) || 0;
          });
        });
      });
      try {
        await window.AquaERP.Cloud.syncBom(Store.getState().bom_standards);
        window.AquaERP.App.toast("Đã lưu Bảng Định mức chuẩn lên Supabase!", "success");
      } catch (err) {
        window.AquaERP.App.toast("Lỗi lưu lên Supabase: " + (err.message || err), "error");
      }
      renderMasterBom(container);
    });
  }

  function renderMasterPeriods(container) {
    const state = Store.getState();
    const activeYear = Store.getActiveYear();
    const years = Store.getAvailableYears();
    const nextYear = (years.length ? years[years.length - 1] : 2026) + 1;
    const yearPeriods = state.periods.filter((p) => Number(p.year) === activeYear);

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Quản lý Kỳ kế toán — Năm ${activeYear}</h2>
            <p class="card-desc">Dữ liệu các năm cũ được lưu trữ nguyên vẹn trên Supabase để đối chiếu dài hạn. Bấm mở năm mới để sinh thêm 12 kỳ kế toán.</p>
          </div>
          <div class="flex items-center gap-2">
            <input class="num-input" id="inpNewFiscalYear" type="number" min="2020" max="2050" style="width:100px;" value="${nextYear}" />
            <button class="btn btn-primary" id="btnCreateFiscalYear">+ Mở năm tài chính mới</button>
          </div>
        </div>

        <div class="tabs">
          ${years.map((y) => `<button class="tab-btn ${y === activeYear ? "active" : ""} btn-year-tab" data-year="${y}">Năm ${y}</button>`).join("")}
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã kỳ</th>
                <th>Tên kỳ</th>
                <th>Quý</th>
                <th>Trạng thái</th>
                <th>Tiến độ 5 phòng ban</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${yearPeriods.map((p) => {
                const doneCount = window.AquaERP.DEPARTMENTS.filter((d) => {
                  const st = Store.getDeptSubmissionStatus(p.period_id, d.key);
                  return st === "SUBMITTED" || st === "LOCKED";
                }).length;
                const badge = p.status === "CLOSED"
                  ? `<span class="badge badge-closed">Đã khóa sổ</span>`
                  : `<span class="badge badge-open">Đang mở</span>`;
                return `
                  <tr>
                    <td><strong>${p.period_id}</strong></td>
                    <td>${p.label}</td>
                    <td>Quý ${p.quarter}/${p.year}</td>
                    <td>${badge}</td>
                    <td>${doneCount} / 5 phòng đã nộp</td>
                    <td>
                      <button class="btn btn-sm btn-outline btn-select-period" data-pid="${p.period_id}">
                        ${p.period_id === state.active_period_id ? "Đang chọn" : "Chọn kỳ này"}
                      </button>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll(".btn-year-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const y = Number(btn.dataset.year);
        Store.updateState((s) => {
          const first = s.periods.find((p) => Number(p.year) === y);
          if (first) s.active_period_id = first.period_id;
        });
      });
    });

    container.querySelector("#btnCreateFiscalYear").addEventListener("click", async () => {
      const y = Number(container.querySelector("#inpNewFiscalYear").value);
      if (!y || y < 2020 || y > 2050) return;
      if (years.includes(y)) {
        window.AquaERP.App.toast(`Năm tài chính ${y} đã tồn tại!`, "error");
        return;
      }
      try {
        const created = await window.AquaERP.Cloud.createFiscalYear(y);
        Store.updateState((s) => {
          s.periods = s.periods.concat(created).sort((a, b) => a.period_id.localeCompare(b.period_id));
          s.active_period_id = created[0].period_id;
        });
        window.AquaERP.App.toast(`Đã khởi tạo 12 kỳ kế toán Năm ${y} trên Supabase!`, "success");
      } catch (err) {
        window.AquaERP.App.toast("Lỗi khởi tạo năm mới: " + (err.message || err), "error");
      }
    });

    container.querySelectorAll(".btn-select-period").forEach((btn) => {
      btn.addEventListener("click", () => {
        Store.updateState((s) => { s.active_period_id = btn.dataset.pid; });
        window.AquaERP.App.toast("Đã chuyển kỳ làm việc sang " + btn.dataset.pid, "success");
      });
    });
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Views = window.AquaERP.Views || {};
  window.AquaERP.Views.MasterData = {
    renderMasterCatalog,
    renderMasterBom,
    renderMasterPeriods,
  };
})();
