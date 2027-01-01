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
      title: "D. Không gian Ban Giám đốc",
      items: [
        { id: "exec_bctc", label: "Báo cáo Tài chính", roles: ["admin"] },
        { id: "exec_cvp", label: "Hòa vốn CVP & Đòn bẩy", roles: ["admin"] },
        { id: "exec_budget", label: "Dự toán 2027 & Dòng tiền", roles: ["admin"] },
        { id: "exec_pricing", label: "Định giá bán dài hạn", roles: ["admin"] },
        { id: "exec_variance", label: "Kiểm soát biến động", roles: ["admin"] },
        { id: "exec_special", label: "Đơn hàng gia công (OEM)", roles: ["admin"] },
        { id: "exec_makebuy", label: "Tự thổi vỏ vs Mua ngoài", roles: ["admin"] },
        { id: "exec_keepdrop", label: "Giữ hay Ngừng dòng 350ml", roles: ["admin"] },
        { id: "exec_constrained", label: "Tối ưu giờ máy cao điểm", roles: ["admin"] },
      ],
    },
  ];

  const ROUTES = {
    home: { title: "Tổng quan hệ thống", sub: "Nhà máy nước uống đóng chai AquaPure Việt Nam", render: Views.Executive.renderHome },
    master_catalog: { title: "Danh mục Sản phẩm & Vật tư", sub: "Dữ liệu danh mục chuẩn dùng chung toàn doanh nghiệp", render: Views.MasterData.renderMasterCatalog },
    master_bom: { title: "Định mức kỹ thuật & Chi phí chuẩn", sub: "Định mức vật tư, nhân công, giờ máy & chi phí sản xuất chung", render: Views.MasterData.renderMasterBom },
    master_periods: { title: "Quản lý Kỳ kế toán", sub: "Theo dõi trạng thái mở và khóa sổ các kỳ trong năm 2026", render: Views.MasterData.renderMasterPeriods },
    dept_sales: { title: "Phòng Kinh doanh", sub: "Ghi nhận bán hàng thực tế, kế hoạch tiêu thụ 2027 & đơn hàng OEM", render: Views.Departments.renderSales },
    dept_procurement: { title: "Phòng Mua hàng & Kho", sub: "Ghi nhận nhập mua vật tư, tồn kho & chính sách nhà cung cấp", render: Views.Departments.renderProcurement },
    dept_production: { title: "Xưởng Sản xuất & QC", sub: "Nhật ký sản xuất, kiểm soát hao hụt vỏ & công suất giờ máy", render: Views.Departments.renderProduction },
    dept_hr: { title: "Phòng Nhân sự", sub: "Chấm công, tiền lương trực tiếp & quỹ lương khối gián tiếp", render: Views.Departments.renderHR },
    dept_finance: { title: "Phòng Kế toán TC & Kỹ thuật", sub: "Sổ chi phí thực tế, số dư đầu năm 2027 & giả định tài chính", render: Views.Departments.renderFinance },
    period_close: { title: "Trung tâm Chốt kỳ & Kiểm soát", sub: "Kiểm tra tiến độ nộp liệu 5 phòng ban và khóa sổ kỳ kế toán", render: Views.PeriodClose.renderPeriodClose },
    exec_bctc: { title: "Báo cáo Tài chính hiện tại", sub: "Tổng hợp tự động từ số liệu thực tế năm 2026 của 5 phòng ban", render: Views.Executive.renderBCTC },
    exec_cvp: { title: "Phân tích Hòa vốn (CVP) & Đòn bẩy hoạt động", sub: "Tách chi phí hỗn hợp, điểm hòa vốn đa sản phẩm, số dư an toàn & DOL", render: Views.Executive.renderCVP },
    exec_budget: { title: "Dự toán Năm 2027 & Cân đối Dòng tiền", sub: "Kế hoạch 4 quý năm 2027 lập từ số dư cuối năm 2026 và dự báo 5 phòng ban", render: Views.Executive.renderBudget },
    exec_pricing: { title: "Định giá bán dài hạn theo mục tiêu ROI", sub: "Xác định giá sàn, giá hòa vốn và giá bán mục tiêu theo 2 phương pháp", render: Views.Executive.renderPricing },
    exec_variance: { title: "Kiểm soát Biến động & Trách nhiệm Bộ phận", sub: "Đối chiếu kết quả thực tế năm 2026 so với định mức chuẩn", render: Views.Executive.renderVariance },
    exec_special: { title: "Đánh giá Đơn hàng gia công nhãn riêng (OEM)", sub: "Phân tích công suất nhàn rỗi, biến phí thích hợp & chi phí cơ hội", render: Views.Executive.renderSpecialOrder },
    exec_makebuy: { title: "Tự đầu tư máy thổi vỏ hay Tiếp tục mua ngoài", sub: "So sánh tổng chi phí thích hợp hằng năm & sản lượng bàng quan", render: Views.Executive.renderMakeOrBuy },
    exec_keepdrop: { title: "Giữ hay Ngừng kinh doanh dòng chai 350ml", sub: "Phân tích số dư đảm phí, định phí tránh được và chiết khấu mua hàng", render: Views.Executive.renderKeepOrDrop },
    exec_constrained: { title: "Tối ưu Sản xuất khi Giới hạn Giờ máy", sub: "Xếp hạng ưu tiên theo số dư đảm phí trên 1 giờ máy mùa cao điểm 2027", render: Views.Executive.renderConstrained },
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
        const cur = Store.getState();
        const merged = Object.assign({}, cur, patch);
        // Nếu kỳ đang chọn đã khóa sổ, tự động ưu tiên chọn kỳ đang mở gần nhất để thấy ngay ô nhập liệu
        const curPeriod = (merged.periods || []).find((p) => p.period_id === merged.active_period_id);
        if (!curPeriod || curPeriod.status === "CLOSED") {
          const openPeriod = (merged.periods || []).find((p) => p.status === "OPEN");
          if (openPeriod) merged.active_period_id = openPeriod.period_id;
        }
        Store.replaceState(merged);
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
    const activeYear = Store.getActiveYear();
    const years = Store.getAvailableYears();
    const yearSel = document.getElementById("globalYearSelect");
    const sel = document.getElementById("globalPeriodSelect");
    const badge = document.getElementById("globalPeriodBadge");

    if (yearSel) {
      yearSel.innerHTML = years.map((y) => `<option value="${y}" ${y === activeYear ? "selected" : ""}>Năm ${y}</option>`).join("");
    }
    const yearPeriods = state.periods.filter((p) => Number(p.year) === activeYear);
    sel.innerHTML = yearPeriods.map((p) => `<option value="${p.period_id}" ${p.period_id === state.active_period_id ? "selected" : ""}>${p.label}</option>`).join("");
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

    document.getElementById("globalYearSelect").addEventListener("change", (e) => {
      const y = Number(e.target.value);
      Store.updateState((s) => {
        const firstOfYear = s.periods.find((p) => Number(p.year) === y);
        if (firstOfYear) s.active_period_id = firstOfYear.period_id;
      });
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
