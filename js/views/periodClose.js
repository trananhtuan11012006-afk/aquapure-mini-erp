/**
 * Màn hình Nhóm C: Trung tâm Chốt kỳ & Kiểm soát dữ liệu (Period Close)
 */
(function () {
  const { Store, DEPARTMENTS } = window.AquaERP;

  function countDeptRows(state, pid, deptKey) {
    if (deptKey === "sales") return state.sales_entries.filter((r) => r.period_id === pid).length;
    if (deptKey === "procurement") return state.procurement_entries.filter((r) => r.period_id === pid).length;
    if (deptKey === "production") return state.production_logs.filter((r) => r.period_id === pid).length;
    if (deptKey === "hr") return state.hr_timesheets.filter((r) => r.period_id === pid).length;
    if (deptKey === "finance") return state.finance_ledger.filter((r) => r.period_id === pid).length;
    return 0;
  }

  function renderPeriodClose(container) {
    const state = Store.getState();
    const pid = state.active_period_id;
    const period = Store.getPeriod(pid);
    const isClosed = period.status === "CLOSED";

    const checks = DEPARTMENTS.map((d) => {
      const status = Store.getDeptSubmissionStatus(pid, d.key);
      const rows = countDeptRows(state, pid, d.key);
      return { key: d.key, name: d.name, status, rows };
    });

    const warnings = [];
    checks.forEach((c) => {
      if (c.rows === 0) warnings.push(`${c.name} chưa nhập dữ liệu thực tế cho kỳ ${period.label}.`);
      if (c.status === "DRAFT") warnings.push(`${c.name} đang ở trạng thái Nháp (chưa bấm Gửi duyệt).`);
    });

    const allSubmitted = checks.every((c) => c.status === "SUBMITTED" || c.status === "LOCKED");

    container.innerHTML = `
      <div class="callout">
        <strong>Trung tâm Chốt kỳ & Kiểm soát dữ liệu</strong> đảm bảo cả 5 phòng ban đã nộp đủ chứng từ của kỳ <strong>${period.label}</strong> trước khi khóa sổ và tổng hợp lên Không gian Ban Giám đốc.
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Bảng kiểm tra tiến độ 5 Phòng ban — ${period.label}</h2>
            <p class="card-desc">Trạng thái kỳ hiện tại: ${isClosed ? "<strong>Đã khóa sổ</strong>" : "<strong>Đang mở</strong>"}</p>
          </div>
          <div class="flex gap-2">
            ${!isClosed ? `
              <button class="btn btn-outline" id="btnSubmitAllQuick">Đánh dấu 5 phòng đã nộp (Demo)</button>
              <button class="btn btn-success" id="btnClosePeriod" ${allSubmitted ? "" : "disabled"}>Chốt kỳ & Tổng hợp báo cáo</button>
            ` : `
              <button class="btn btn-outline" id="btnReopenPeriod">Mở lại kỳ (Chế độ Demo)</button>
            `}
          </div>
        </div>

        <div class="table-wrap mb-3">
          <table>
            <thead>
              <tr>
                <th>Phòng ban</th>
                <th class="num">Số dòng chứng từ đã nhập</th>
                <th>Trạng thái nộp liệu</th>
                <th>Thao tác nhanh</th>
              </tr>
            </thead>
            <tbody>
              ${checks.map((c) => {
                const badge = c.status === "LOCKED"
                  ? `<span class="badge badge-closed">Đã khóa sổ</span>`
                  : c.status === "SUBMITTED"
                  ? `<span class="badge badge-submitted">Đã gửi duyệt</span>`
                  : `<span class="badge badge-draft">Nháp</span>`;
                return `
                  <tr>
                    <td><strong>${c.name}</strong></td>
                    <td class="num">${c.rows} dòng</td>
                    <td>${badge}</td>
                    <td><button class="btn btn-sm btn-outline btn-goto-dept" data-route="dept_${c.key}">Mở cổng nhập liệu</button></td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>

        ${warnings.length > 0 && !isClosed ? `
          <div class="callout callout-warn">
            <strong>Cảnh báo kiểm soát dữ liệu (${warnings.length}):</strong>
            <ul style="margin:6px 0 0 18px;padding:0;">
              ${warnings.map((w) => `<li>${w}</li>`).join("")}
            </ul>
          </div>
        ` : `
          <div class="callout callout-good">
            <strong>Sẵn sàng chốt sổ!</strong> Toàn bộ 5 phòng ban đã hoàn tất kiểm tra và nộp dữ liệu cho kỳ ${period.label}.
          </div>
        `}
      </div>
    `;

    container.querySelectorAll(".btn-goto-dept").forEach((btn) => {
      btn.addEventListener("click", () => window.AquaERP.App.navigate(btn.dataset.route));
    });

    const btnQuick = container.querySelector("#btnSubmitAllQuick");
    if (btnQuick) {
      btnQuick.addEventListener("click", async () => {
        Store.updateState((s) => {
          if (!s.submissions[pid]) s.submissions[pid] = {};
          DEPARTMENTS.forEach((d) => { s.submissions[pid][d.key] = "SUBMITTED"; });
        });
        try {
          await Promise.all(DEPARTMENTS.map((d) => window.AquaERP.Cloud.syncSubmission(pid, d.key, "SUBMITTED")));
          window.AquaERP.App.toast("Đã đánh dấu cả 5 phòng ban đã gửi duyệt lên Supabase!", "success");
        } catch (err) {
          window.AquaERP.App.toast("Lỗi đồng bộ Supabase: " + (err.message || err), "error");
        }
      });
    }

    const btnClose = container.querySelector("#btnClosePeriod");
    if (btnClose) {
      btnClose.addEventListener("click", async () => {
        Store.updateState((s) => {
          const p = s.periods.find((x) => x.period_id === pid);
          if (p) p.status = "CLOSED";
        });
        try {
          await window.AquaERP.Cloud.syncPeriodStatus(pid, "CLOSED");
          window.AquaERP.App.toast(`Đã chốt sổ kỳ ${period.label} trên Supabase và khóa chỉnh sửa!`, "success");
        } catch (err) {
          window.AquaERP.App.toast("Lỗi chốt sổ trên Supabase: " + (err.message || err), "error");
        }
      });
    }

    const btnReopen = container.querySelector("#btnReopenPeriod");
    if (btnReopen) {
      btnReopen.addEventListener("click", async () => {
        Store.updateState((s) => {
          const p = s.periods.find((x) => x.period_id === pid);
          if (p) p.status = "OPEN";
        });
        try {
          await window.AquaERP.Cloud.syncPeriodStatus(pid, "OPEN");
          window.AquaERP.App.toast(`Đã mở lại kỳ ${period.label} trên Supabase.`, "success");
        } catch (err) {
          window.AquaERP.App.toast("Lỗi mở lại kỳ trên Supabase: " + (err.message || err), "error");
        }
      });
    }
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.Views = window.AquaERP.Views || {};
  window.AquaERP.Views.PeriodClose = { renderPeriodClose };
})();
