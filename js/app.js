/**
 * Bộ điều phối chính của ứng dụng Web Mini-ERP AquaPure Việt Nam (Supabase Auth + Cloud Sync)
 */
(function () {
  const { Store, Views, Cloud } = window.AquaERP;

  let currentRoute = "home";
  let currentUser = null;
  let currentRole = null;

  const NAV_GROUPS = [
    {
      title: "Tổng quan",
      items: [{ id: "home", label: "Trang chủ hệ thống", roles: ["admin", "sales", "procurement", "production", "hr", "finance"] }],
    },
    {
      title: "A. Thiết lập dữ liệu nền",
      items: [
        { id: "master_catalog", label: "Danh mục SP & Vật tư", roles: ["admin"] },
        { id: "master_bom", label: "Bảng Định mức chuẩn", roles: ["admin"] },
        { id: "master_periods", label: "Quản lý Kỳ kế toán", roles: ["admin"] },
      ],
    },
    {
      title: "B. 5 Cổng Phòng ban",
      items: [
        { id: "dept_sales", label: "1. Phòng Kinh doanh", roles: ["admin", "sales"] },
        { id: "dept_procurement", label: "2. Phòng Mua hàng & Kho", roles: ["admin", "procurement"] },
        { id: "dept_production", label: "3. Xưởng Sản xuất & QC", roles: ["admin", "production"] },
        { id: "dept_hr", label: "4. Phòng Nhân sự", roles: ["admin", "hr"] },
        { id: "dept_finance", label: "5. Kế toán TC & Kỹ thuật", roles: ["admin", "finance"] },
      ],
    },
    {
      title: "C. Kiểm soát & Khóa sổ",
      items: [{ id: "period_close", label: "Trung tâm Chốt kỳ", roles: ["admin"] }],
    },
    {
      title: "D. Ban Giám đốc (8 QĐ)",
      items: [
        { id: "exec_bctc", label: "BCTC hiện tại", tag: "BCTC", roles: ["admin"] },
        { id: "exec_cvp", label: "Hòa vốn CVP & DOL", tag: "#1", roles: ["admin"] },
        { id: "exec_budget", label: "Dự toán 4 quý & Tiền", tag: "#2", roles: ["admin"] },
        { id: "exec_pricing", label: "Định giá dài hạn ROI", tag: "#3", roles: ["admin"] },
        { id: "exec_variance", label: "Kiểm soát biến động", tag: "#4", roles: ["admin"] },
        { id: "exec_special", label: "Đơn hàng đặc biệt OEM", tag: "#5", roles: ["admin"] },
        { id: "exec_makebuy", label: "Tự thổi vỏ vs Mua ngoài", tag: "#6", roles: ["admin"] },
        { id: "exec_keepdrop", label: "Giữ hay Ngừng 350ml", tag: "#7", roles: ["admin"] },
        { id: "exec_constrained", label: "Giới hạn giờ máy", tag: "#8", roles: ["admin"] },
      ],
    },
  ];

  const ROUTES = {
    home: { title: "Tổng quan hệ thống", sub: "Mini-ERP hướng Kế toán Quản trị — AquaPure Việt Nam", render: Views.Executive.renderHome },
    master_catalog: { title: "Danh mục Sản phẩm & Vật tư", sub: "Tầng 0 — Dữ liệu nền dùng chung", render: Views.MasterData.renderMasterCatalog },
    master_bom: { title: "Bảng Định mức chuẩn", sub: "Định mức lượng/giá vật tư, giờ công, giờ máy & SXC", render: Views.MasterData.renderMasterBom },
    master_periods: { title: "Quản lý Kỳ kế toán", sub: "Danh sách kỳ tháng/quý và trạng thái khóa sổ", render: Views.MasterData.renderMasterPeriods },
    dept_sales: { title: "Cổng Phòng Kinh doanh", sub: "Tầng 1 — Nhập liệu bán hàng thực tế, dự báo 4 quý & đơn OEM", render: Views.Departments.renderSales },
    dept_procurement: { title: "Cổng Phòng Mua hàng & Kho", sub: "Tầng 1 — Nhập mua vật tư, tồn kho & chính sách nhà cung cấp", render: Views.Departments.renderProcurement },
    dept_production: { title: "Cổng Xưởng Sản xuất & QC", sub: "Tầng 1 — Nhật ký sản xuất, hao hụt vỏ & quỹ giờ máy", render: Views.Departments.renderProduction },
    dept_hr: { title: "Cổng Phòng Nhân sự", sub: "Tầng 1 — Chấm công, lương LĐTT, quỹ lương gián tiếp", render: Views.Departments.renderHR },
    dept_finance: { title: "Cổng Kế toán TC & Kỹ thuật", sub: "Tầng 1 — Sổ chi phí thực tế, số dư CĐKT & giả định tài chính", render: Views.Departments.renderFinance },
    period_close: { title: "Trung tâm Chốt kỳ & Kiểm soát", sub: "Tầng 2 — Khóa sổ kỳ kế toán và tổng hợp đa phòng ban", render: Views.PeriodClose.renderPeriodClose },
    exec_bctc: { title: "Báo cáo Tài chính hiện tại (#BCTC)", sub: "Tầng 3 — Tổng hợp tự động từ 5 phòng ban", render: Views.Executive.renderBCTC },
    exec_cvp: { title: "#1. Phân tích Hòa vốn (CVP) & Đòn bẩy hoạt động", sub: "Chương 3 & 4 — Tách CP hỗn hợp, điểm hòa vốn đa SP, SDAT & DOL", render: Views.Executive.renderCVP },
    exec_budget: { title: "#2. Dự toán tổng thể 4 Quý & Cân đối dòng tiền", sub: "Chương 5 — 12 bảng dự toán liên hoàn & kế hoạch vay trả nợ", render: Views.Executive.renderBudget },
    exec_pricing: { title: "#3. Định giá bán dài hạn theo mục tiêu ROI", sub: "Chương 7 — Phương pháp Chi phí trực tiếp & Chi phí toàn bộ", render: Views.Executive.renderPricing },
    exec_variance: { title: "#4. Kiểm soát Biến động & Quy trách nhiệm", sub: "Chương 6 — Đối chiếu Thực tế vs. Định mức theo từng bộ phận", render: Views.Executive.renderVariance },
    exec_special: { title: "#5. Nhận hay Từ chối Đơn hàng đặc biệt (OEM)", sub: "Chương 8 — Phân tích thông tin thích hợp & chi phí cơ hội", render: Views.Executive.renderSpecialOrder },
    exec_makebuy: { title: "#6. Tự đầu tư máy thổi vỏ hay Tiếp tục mua ngoài", sub: "Chương 8 — So sánh chi phí tránh được & điểm sản lượng bàng quan", render: Views.Executive.renderMakeOrBuy },
    exec_keepdrop: { title: "#7. Giữ hay Ngừng kinh doanh dòng 350ml", sub: "Chương 8 — Loại bỏ định phí chung, tính định phí tránh được", render: Views.Executive.renderKeepOrDrop },
    exec_constrained: { title: "#8. Tối ưu sản xuất khi giới hạn giờ máy", sub: "Chương 8 — Xếp hạng ưu tiên theo SDĐP / 1 giờ máy mùa cao điểm", render: Views.Executive.renderConstrained },
  };

  function toast(msg, type) {
    const c = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = "toast " + (type || "");
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function setCloudStatus(text) {
    const el = document.getElementById("cloudStatus");
    if (el) el.textContent = text;
  }

  async function syncFromCloud(showToast) {
    if (!currentRole) return;
    try {
      setCloudStatus("↻ Đang đồng bộ...");
      const patch = await Cloud.pullAll(currentRole);
      if (patch) {
        Store.replaceState(Object.assign({}, Store.getState(), patch));
      }
      setCloudStatus("☁ Đã đồng bộ Supabase");
      if (showToast) toast("Đã tải dữ liệu mới nhất từ Supabase!", "success");
    } catch (err) {
      setCloudStatus("⚠ Lỗi đồng bộ đám mây");
      toast("Lỗi tải dữ liệu từ Supabase: " + (err.message || err), "error");
    }
  }

  function renderSidebar() {
    const nav = document.getElementById("sidebarNav");
    nav.innerHTML = NAV_GROUPS.map((g) => `
      <div class="nav-group">
        <div class="nav-group-title">${g.title}</div>
        ${g.items.map((it) => {
          const allowed = it.roles.includes(currentRole);
          return `
            <button class="nav-item ${currentRoute === it.id ? "active" : ""} ${allowed ? "" : "disabled-role"}"
              data-route="${it.id}" data-allowed="${allowed}">
              <span>${it.label}</span>
              ${it.tag ? `<span class="nav-tag">${it.tag}</span>` : ""}
            </button>
          `;
        }).join("")}
      </div>
    `).join("");

    nav.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.allowed !== "true") {
          toast("Tài khoản phòng ban hiện tại không có quyền mở khu vực này!", "error");
          return;
        }
        navigate(btn.dataset.route);
        document.getElementById("sidebar").classList.remove("open");
      });
    });

    // Chỉ tài khoản Ban Giám đốc (admin) mới được nạp file JSON tổng
    const btnImport = document.getElementById("btnImportJson");
    if (btnImport) btnImport.style.display = currentRole === "admin" ? "" : "none";
  }

  function renderPeriodControl() {
    const state = Store.getState();
    const sel = document.getElementById("globalPeriodSelect");
    const badge = document.getElementById("globalPeriodBadge");
    sel.innerHTML = state.periods.map((p) => `<option value="${p.period_id}" ${p.period_id === state.active_period_id ? "selected" : ""}>${p.label}</option>`).join("");
    const active = Store.getPeriod(state.active_period_id);
    if (active) {
      badge.className = "badge " + (active.status === "CLOSED" ? "badge-closed" : "badge-open");
      badge.textContent = active.status === "CLOSED" ? "Đã khóa sổ" : "Đang mở";
    }
  }

  function renderPage() {
    const route = ROUTES[currentRoute] || ROUTES.home;
    document.getElementById("pageTitle").textContent = route.title;
    document.getElementById("pageSubtitle").textContent = route.sub;
    const main = document.getElementById("mainContent");
    route.render(main);
  }

  function navigate(routeId) {
    currentRoute = routeId;
    renderSidebar();
    renderPage();
  }

  async function enterApp(user) {
    currentUser = user;
    currentRole = Cloud.getUserRole(user) || "sales";
    document.getElementById("authOverlay").style.display = "none";
    document.getElementById("appShell").style.display = "flex";

    const badge = document.getElementById("loggedUserBadge");
    badge.textContent = Cloud.getUserFullName(user) + " (" + user.email + ")";

    currentRoute = currentRole === "admin" ? "home" : "dept_" + currentRole;
    await syncFromCloud(false);
    renderPeriodControl();
    renderSidebar();
    renderPage();
  }

  function showLogin() {
    currentUser = null;
    currentRole = null;
    document.getElementById("authOverlay").style.display = "flex";
    document.getElementById("appShell").style.display = "none";
  }

  async function init() {
    // Nút điền nhanh 6 tài khoản
    document.querySelectorAll(".quick-acc").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("loginEmail").value = btn.dataset.email;
        document.getElementById("loginPassword").value = "AquaPure@2026";
      });
    });

    // Form đăng nhập
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value.trim();
      const pass = document.getElementById("loginPassword").value;
      const errBox = document.getElementById("loginError");
      const btn = document.getElementById("btnLoginSubmit");
      errBox.style.display = "none";
      btn.disabled = true;
      btn.textContent = "Đang đăng nhập...";
      try {
        const user = await Cloud.signIn(email, pass);
        await enterApp(user);
        toast("Đăng nhập thành công: " + Cloud.getUserFullName(user), "success");
      } catch (err) {
        errBox.textContent = "Đăng nhập thất bại: " + (err.message || "Sai email hoặc mật khẩu.");
        errBox.style.display = "block";
      } finally {
        btn.disabled = false;
        btn.textContent = "Đăng nhập hệ thống";
      }
    });

    // Kiểm tra phiên đăng nhập hiện có
    const existing = await Cloud.getCurrentUser();
    if (existing) {
      await enterApp(existing);
    } else {
      showLogin();
    }

    Store.subscribe(() => {
      if (!currentUser) return;
      renderPeriodControl();
      renderPage();
    });

    document.getElementById("globalPeriodSelect").addEventListener("change", (e) => {
      Store.updateState((s) => { s.active_period_id = e.target.value; });
    });

    document.getElementById("btnSyncCloud").addEventListener("click", () => syncFromCloud(true));

    document.getElementById("btnLogout").addEventListener("click", async () => {
      await Cloud.signOut();
      showLogin();
      toast("Đã đăng xuất khỏi hệ thống.", "success");
    });

    document.getElementById("btnToggleSidebar").addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
    });

    // Xuất JSON
    document.getElementById("btnExportJson").addEventListener("click", () => {
      const dataStr = JSON.stringify(Store.getState(), null, 2);
      const blob = new Blob([dataStr], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "AquaPure_MiniERP_Data.json";
      a.click();
      URL.revokeObjectURL(url);
      toast("Đã xuất file AquaPure_MiniERP_Data.json!", "success");
    });

    // Nạp JSON & đẩy thẳng lên Supabase
    const fileInput = document.getElementById("fileImportJson");
    document.getElementById("btnImportJson").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(reader.result);
          Store.replaceState(parsed);
          setCloudStatus("↻ Đang đẩy dữ liệu lên Supabase...");
          await Cloud.pushFullState(Store.getState());
          await syncFromCloud(false);
          toast("Đã nạp file JSON và đồng bộ toàn bộ lên Supabase!", "success");
        } catch (err) {
          toast("Lỗi nạp JSON lên Supabase: " + (err.message || err), "error");
        }
        fileInput.value = "";
      };
      reader.readAsText(file, "utf-8");
    });
  }

  window.AquaERP = window.AquaERP || {};
  window.AquaERP.App = { navigate, toast, syncFromCloud, getRole: () => currentRole };
  document.addEventListener("DOMContentLoaded", init);
})();
