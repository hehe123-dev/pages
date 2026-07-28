// 运营后台 SPA
(function () {
  // 登录检查
  function checkLogin() {
    try {
      const session = localStorage.getItem('admin_session');
      if (!session) {
        window.location.href = 'login.html';
        return false;
      }

      const data = JSON.parse(session);

      // 验证会话有效性（24小时）
      if (!data.loginAt || Date.now() - data.loginAt > 86400000) {
        localStorage.removeItem('admin_session');
        window.location.href = 'login.html';
        return false;
      }

      // 从 Store 恢复 currentAdmin
      const s = Store.get();
      if (!s.currentAdmin || s.currentAdmin.id !== data.adminId) {
        // 从会话数据恢复
        s.currentAdmin = {
          id: data.adminId,
          username: data.username,
          realName: data.realName,
          roleId: data.roleId,
          perms: data.perms || [],
        };
        Store.set(s);
      }

      return true;
    } catch (e) {
      console.error('登录检查失败:', e);
      localStorage.removeItem('admin_session');
      window.location.href = 'login.html';
      return false;
    }
  }

  // 执行登录检查
  if (!checkLogin()) {
    return; // 未登录，已跳转
  }

  const $menu = document.getElementById('menu');
  const $crumb = document.getElementById('crumb');
  const $content = document.getElementById('content');
  const $toast = document.getElementById('toast');

  // 档位说明展开/收起
  window.toggleTier = function(el) {
    const parts = el.dataset.tier.split(':');
    const desc = document.getElementById('tdesc-' + parts[0] + '-' + parts[1]);
    const arrow = el.querySelector('.tier-arrow');
    if (desc) {
      desc.classList.toggle('open');
      if (arrow) arrow.style.transform = desc.classList.contains('open') ? 'rotate(180deg)' : '';
    }
  };
  const $modalMask = document.getElementById('modalMask');
  const $modal = document.getElementById('modal');
  const $modalT = document.getElementById('modalT');
  const $modalB = document.getElementById('modalB');
  const $modalF = document.getElementById('modalF');
  const $modalX = document.getElementById('modalX');

  // Toast
  let toastTimer = null;
  function toast(msg, isError = false) {
    $toast.textContent = msg;
    $toast.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 2000);
  }

  // Modal
  function openModal(title, bodyHtml, footerHtml) {
    $modalT.textContent = title;
    $modalB.innerHTML = bodyHtml;
    $modalF.innerHTML = footerHtml || '';
    $modal.className = bodyHtml.includes('class="modal') && bodyHtml.includes('lg') ? 'modal lg' : 'modal';
    $modalMask.classList.add('show');
    // 初始化模态框中的 Lucide 图标
    if (window.lucide) {
      setTimeout(() => lucide.createIcons(), 0);
    }
  }
  function closeModal() { $modalMask.classList.remove('show'); }
  $modalX.onclick = closeModal;
  $modalMask.addEventListener('click', (e) => { if (e.target === $modalMask) closeModal(); });

  // 权限检查函数
  function hasPermission(permId) {
    const s = Store.get();
    const admin = s.currentAdmin || {};
    if (!admin.perms) return false;
    if (admin.perms.includes('*')) return true;
    return admin.perms.includes(permId);
  }

  // 路由权限映射表
  const routePermissions = {
    'dashboard': 'dashboard.view',
    'reports': 'reports.view',
    'reportRecords': 'reportRecords.view',
    'vasServices': 'vasServices.view',
    'vipPlans': 'vipPlans.view',
    'vipOrders': 'vipOrders.view',
    'aicGrants': 'aicGrants.view',
    'aicConsumptions': 'aicConsumptions.view',
    'refundRequests': 'refundRequests.view',
    'aicConfig': 'aicConfig.view',
    'orders': 'orders.view',
    'payFlows': 'payFlows.view',
    'invoices': 'invoices.view',
    'signRecords': 'signRecords.view',
    'users': 'users.view',
    'announcements': 'announcements.view',
    'businessIntents': 'businessIntents.view',
    'opLogs': 'opLogs.view',
    'adminAccounts': 'adminAccounts.view',
  };

  // 路由
  const routes = {};
  let current = 'dashboard';
  function register(name, fn) { routes[name] = fn; }

  // ============ 通用表格工具：搜索 / 筛选 / 分页 ============
  // 用法：
  //   const view = TableView.mount({
  //     mountId: 'usersView',
  //     source: () => Store.get().users,
  //     search: { placeholder: '搜索企业/手机号', fields: (u) => [u.company, u.phone, u.id] },
  //     filters: [{ id: 'authStatus', label: '认证状态', options: [{v:'verified',l:'已认证'}, ...] }],
  //     defaultPageSize: 10,
  //     columns: [{ th: '企业名称' }, ...],
  //     row: (u) => `<tr>...</tr>`,
  //     empty: '暂无数据',
  //     afterDraw: (rows, container) => {}, // 绑定行事件
  //   });
  const TableView = (() => {
    let seq = 0;
    function mount(cfg) {
      const id = 'tv' + (++seq);
      const state = { q: '', filters: {}, page: 1, size: cfg.defaultPageSize || 10 };
      (cfg.filters || []).forEach(f => { state.filters[f.id] = f.default || ''; });
      const mountEl = document.getElementById(cfg.mountId);
      if (!mountEl) return null;

      const filterHtml = (cfg.filters || []).map(f => `
        <select class="select" data-tv-filter="${f.id}">
          <option value="">${f.label}</option>
          ${f.options.map(o => `<option value="${U.escapeHtml(o.v)}">${U.escapeHtml(o.l)}</option>`).join('')}
        </select>
      `).join('');
      const searchHtml = cfg.search ? `<input class="input" data-tv-search placeholder="${U.escapeHtml(cfg.search.placeholder || '搜索')}" />` : '';
      const extraHtml = cfg.extraToolbar || '';
      const colCount = (cfg.columns || []).length || 1;
      const thead = (cfg.columns || []).map(c => `<th${c.width ? ' style="width:' + c.width + '"' : ''}${c.style ? ' style="' + c.style + '"' : ''}>${c.th}</th>`).join('');

      mountEl.innerHTML = `
        <div class="toolbar" data-tv-toolbar>
          ${searchHtml}
          ${filterHtml}
          ${extraHtml ? '<div class="grow"></div>' + extraHtml : '<div class="grow"></div>'}
        </div>
        <table class="tbl">
          <thead><tr>${thead}</tr></thead>
          <tbody data-tv-body></tbody>
        </table>
        <div class="pager" data-tv-pager></div>
      `;

      const $body = mountEl.querySelector('[data-tv-body]');
      const $pager = mountEl.querySelector('[data-tv-pager]');
      const $search = mountEl.querySelector('[data-tv-search]');

      function currentFiltered() {
        let list = (cfg.source() || []).slice();
        if (cfg.presort) list = cfg.presort(list);
        // 搜索
        if (cfg.search && state.q) {
          const q = state.q.toLowerCase();
          list = list.filter(it => {
            const fields = cfg.search.fields(it) || [];
            return fields.some(v => v != null && String(v).toLowerCase().includes(q));
          });
        }
        // 筛选
        (cfg.filters || []).forEach(f => {
          const val = state.filters[f.id];
          if (val === '' || val == null) return;
          if (f.predicate) list = list.filter(it => f.predicate(it, val));
          else list = list.filter(it => String(it[f.id]) === String(val));
        });
        return list;
      }

      function draw() {
        const list = currentFiltered();
        const total = list.length;
        const totalPages = Math.max(1, Math.ceil(total / state.size));
        if (state.page > totalPages) state.page = totalPages;
        const start = (state.page - 1) * state.size;
        const pageRows = list.slice(start, start + state.size);

        if (pageRows.length) {
          $body.innerHTML = pageRows.map(cfg.row).join('');
        } else {
          $body.innerHTML = `<tr class="empty-row"><td colspan="${colCount}">${cfg.empty || '暂无数据'}</td></tr>`;
        }

        const startIdx = total === 0 ? 0 : start + 1;
        const endIdx = Math.min(start + state.size, total);
        $pager.innerHTML = `
          <span class="info">共 ${total} 条 · 显示 ${startIdx}-${endIdx}</span>
          <select class="pg-size" data-tv-size>
            ${[10, 20, 50, 100].map(n => `<option value="${n}"${state.size === n ? ' selected' : ''}>${n} / 页</option>`).join('')}
          </select>
          <button class="pg-btn" data-tv-prev ${state.page <= 1 ? 'disabled' : ''}>上一页</button>
          <span>第 <input class="pg-input" data-tv-jump value="${state.page}" /> / ${totalPages} 页</span>
          <button class="pg-btn" data-tv-next ${state.page >= totalPages ? 'disabled' : ''}>下一页</button>
        `;

        $pager.querySelector('[data-tv-size]').onchange = (e) => {
          state.size = Number(e.target.value) || 10;
          state.page = 1;
          draw();
        };
        $pager.querySelector('[data-tv-prev]').onclick = () => { if (state.page > 1) { state.page--; draw(); } };
        $pager.querySelector('[data-tv-next]').onclick = () => { if (state.page < totalPages) { state.page++; draw(); } };
        const $jump = $pager.querySelector('[data-tv-jump]');
        const jumpTo = () => {
          const v = parseInt($jump.value, 10);
          if (!isNaN(v) && v >= 1 && v <= totalPages) { state.page = v; draw(); }
          else { $jump.value = state.page; }
        };
        $jump.onkeydown = (e) => { if (e.key === 'Enter') jumpTo(); };
        $jump.onblur = jumpTo;

        if (window.lucide) setTimeout(() => lucide.createIcons(), 0);
        if (cfg.afterDraw) cfg.afterDraw(pageRows, mountEl);
      }

      if ($search) {
        $search.oninput = U.debounce(() => { state.q = $search.value.trim(); state.page = 1; draw(); }, 200);
      }
      mountEl.querySelectorAll('[data-tv-filter]').forEach(sel => {
        sel.onchange = () => { state.filters[sel.dataset.tvFilter] = sel.value; state.page = 1; draw(); };
      });

      draw();
      return { refresh: draw, state, id };
    }
    return { mount };
  })();

  // 数据看板分页状态
  var dashRechargePage = 1;
  var dashConsumePage = 1;
  var DASH_PAGE_SIZE = 5;
  var DASH_RECHARGE_PAGE_SIZE = 3;

  function go(name) {
    if (!routes[name]) return;
    // 检查权限
    const requiredPerm = routePermissions[name];
    if (requiredPerm && !hasPermission(requiredPerm)) {
      $content.innerHTML = '<div class="card" style="text-align:center;padding:60px;"><i data-lucide="lock" style="width:48px;height:48px;color:#f57c00;margin-bottom:16px;"></i><h3 style="margin:0;color:#666;">无权访问此页面</h3><p style="color:#999;margin-top:8px;">您没有访问此功能模块的权限</p></div>';
      if (window.lucide) setTimeout(() => lucide.createIcons(), 0);
      return;
    }
    current = name;
    renderMenu();
    $content.scrollTop = 0;
    $content.innerHTML = '';
    routes[name]();
    // 重新初始化 Lucide 图标
    if (window.lucide) {
      setTimeout(() => lucide.createIcons(), 0);
    }
  }

  // 数据看板分页渲染
  function renderDashTables() {
    var s = Store.get();
    var vipOrders = (s.vipOrders || []).filter(function(o) { return o.kind !== 'svip'; });
    var consumes = s.aicConsumptions || [];

    // 充值表格
    var rechargeTotal = Math.max(1, Math.ceil(vipOrders.length / DASH_RECHARGE_PAGE_SIZE));
    if (dashRechargePage > rechargeTotal) dashRechargePage = rechargeTotal;
    var rechargeSlice = vipOrders.slice((dashRechargePage - 1) * DASH_RECHARGE_PAGE_SIZE, dashRechargePage * DASH_RECHARGE_PAGE_SIZE);
    var rechargeBody = document.getElementById('dashRechargeBody');
    if (rechargeBody) {
      rechargeBody.innerHTML = rechargeSlice.length
        ? rechargeSlice.map(function(o) { return '<tr><td>' + o.id + '</td><td>' + U.escapeHtml(o.user) + '</td><td>' + U.fmtMoney(o.amount) + '</td><td><span class="tag green">+' + (o.aic || o.amount).toFixed(1) + ' AIC</span></td><td>' + U.fmtDate(o.createdAt) + '</td></tr>'; }).join('')
        : '<tr class="empty-row"><td colspan="5">暂无充值订单</td></tr>';
    }
    var rechargePager = document.getElementById('dashRechargePager');
    if (rechargePager) {
      rechargePager.innerHTML = rechargeTotal <= 1 ? ''
        : '<button class="btn sm ghost" data-pgr="r-prev"' + (dashRechargePage <= 1 ? ' disabled' : '') + '>上一页</button>' +
          '<span class="pgr-info">第 ' + dashRechargePage + '/' + rechargeTotal + ' 页</span>' +
          '<button class="btn sm ghost" data-pgr="r-next"' + (dashRechargePage >= rechargeTotal ? ' disabled' : '') + '>下一页</button>';
    }

    // 消耗表格
    var consumeTotal = Math.max(1, Math.ceil(consumes.length / DASH_PAGE_SIZE));
    if (dashConsumePage > consumeTotal) dashConsumePage = consumeTotal;
    var consumeSlice = consumes.slice((dashConsumePage - 1) * DASH_PAGE_SIZE, dashConsumePage * DASH_PAGE_SIZE);
    var consumeBody = document.getElementById('dashConsumeBody');
    if (consumeBody) {
      consumeBody.innerHTML = consumeSlice.length
        ? consumeSlice.map(function(c) { return '<tr><td>' + U.escapeHtml(c.user || '') + '</td><td>' + U.escapeHtml(c.refName || '') + '</td><td>' + (c.tokens || 0).toLocaleString() + '</td><td><span class="tag orange">-' + (c.aicCost || 0).toFixed(1) + '</span></td><td>' + U.fmtDate(c.createdAt) + '</td></tr>'; }).join('')
        : '<tr class="empty-row"><td colspan="5">暂无消耗记录</td></tr>';
    }
    var consumePager = document.getElementById('dashConsumePager');
    if (consumePager) {
      consumePager.innerHTML = consumeTotal <= 1 ? ''
        : '<button class="btn sm ghost" data-pgr="c-prev"' + (dashConsumePage <= 1 ? ' disabled' : '') + '>上一页</button>' +
          '<span class="pgr-info">第 ' + dashConsumePage + '/' + consumeTotal + ' 页</span>' +
          '<button class="btn sm ghost" data-pgr="c-next"' + (dashConsumePage >= consumeTotal ? ' disabled' : '') + '>下一页</button>';
    }
  }

  // 菜单
  const menuDef = [
    { grp: '概览', items: [{ id: 'dashboard', ico: 'bar-chart-3', label: '数据看板', badge: 0 }] },
    { grp: '报告与服务', items: [
      { id: 'reports', ico: 'file-text', label: '报告库管理', badge: 0 },
      { id: 'reportRecords', ico: 'file-check', label: '报告生成中心', badge: 0 },
      { id: 'vasServices', ico: 'wrench', label: '增值服务管理', badge: 0 },
    ]},
    { grp: 'VIP 余额（AIC）', items: [
      { id: 'vipPlans', ico: 'wallet', label: 'AIC 充值套餐', badge: 0 },
      { id: 'vipOrders', ico: 'credit-card', label: 'AIC 充值订单', badge: 0 },
      { id: 'aicGrants', ico: 'gift', label: 'AIC 赠送', badge: 0 },
      { id: 'aicConsumptions', ico: 'activity', label: 'AIC 消耗统计', badge: 0 },
      { id: 'refundRequests', ico: 'undo-2', label: '退款申请', badge: 0 },
      { id: 'aicConfig', ico: 'settings-2', label: '计费配置', badge: 0 },
    ]},
    { grp: '订单与财务', items: [
      { id: 'orders', ico: 'shopping-cart', label: '订单管理', badge: 0 },
      { id: 'payFlows', ico: 'credit-card', label: '支付流水', badge: 0 },
      { id: 'invoices', ico: 'receipt', label: '发票管理', badge: 0 },
      { id: 'signRecords', ico: 'file-text', label: '电子合同记录', badge: 0 },
    ]},
    { grp: '用户与权限', items: [
      { id: 'users', ico: 'users', label: '用户管理', badge: 0 },
    ]},
    { grp: '运营配置', items: [
      { id: 'announcements', ico: 'megaphone', label: '公告管理', badge: 0 },
      { id: 'businessIntents', ico: 'trending-up', label: '业务意向管理', badge: 0 },
      { id: 'opLogs', ico: 'list', label: '操作日志', badge: 0 },
    ]},
    { grp: '系统管理', items: [
      { id: 'adminAccounts', ico: 'shield', label: '账号管理', badge: 0 },
    ]},
  ];

  function renderMenu() {
    const s = Store.get();
    // 计算 badge
    const pendingInv = s.invoiceRequests.filter(r => r.status === 'pending').length;
    const pendingRefunds = (s.refundRequests || []).filter(r => r.status === 'pending').length;
    menuDef.find(g => g.grp === '订单与财务')?.items.find(i => i.id === 'invoices') && (menuDef.find(g => g.grp === '订单与财务').items.find(i => i.id === 'invoices').badge = pendingInv);
    menuDef.find(g => g.grp === 'VIP 余额（AIC）')?.items.find(i => i.id === 'refundRequests') && (menuDef.find(g => g.grp === 'VIP 余额（AIC）').items.find(i => i.id === 'refundRequests').badge = pendingRefunds);

    // 根据权限过滤菜单
    const filteredMenuDef = menuDef.map(g => ({
      ...g,
      items: g.items.filter(it => {
        const perm = routePermissions[it.id];
        return !perm || hasPermission(perm);
      })
    })).filter(g => g.items.length > 0);

    $menu.innerHTML = filteredMenuDef.map(g => `
      <div class="menu-grp">${g.grp}</div>
      ${g.items.map(it => `
        <div class="menu-item ${current === it.id ? 'active' : ''}" data-go="${it.id}">
          <i data-lucide="${it.ico}"></i><span>${it.label}</span>
          ${it.badge ? `<span class="badge">${it.badge}</span>` : ''}
        </div>
      `).join('')}
    `).join('');

    // 初始化 Lucide 图标
    if (window.lucide) {
      lucide.createIcons();
    }
    $menu.querySelectorAll('[data-go]').forEach(el =>
      el.addEventListener('click', () => go(el.dataset.go))
    );
  }

  // 订阅数据变化
  Store.on(() => { if (routes[current]) routes[current](); renderMenu(); updateAdminInfo(); });

  // 更新当前登录账号信息显示
  function updateAdminInfo() {
    const s = Store.get();
    const admin = s.currentAdmin || { realName: 'admin', roleId: 'role_super_admin' };
    const roleName = admin.roleId === 'role_super_admin' ? '超管' : '运营';
    document.getElementById('adminName').textContent = `${admin.realName || admin.username} (${roleName})`;
  }

  // 重置
  document.getElementById('resetBtn').onclick = () => {
    if (!confirm('确定重置所有演示数据？')) return;
    Store.reset(); toast('已重置'); setTimeout(() => go('dashboard'), 300);
  };

  // 退出登录
  const $logoutBtn = document.getElementById('logoutBtn');
  if ($logoutBtn) {
    $logoutBtn.addEventListener('click', function(e) {
      e.preventDefault();
      e.stopPropagation();
      if (!confirm('确定要退出登录吗？')) return;

      try {
        const s = Store.get();
        const admin = s.currentAdmin || {};
        Store.log('退出登录', `${admin.realName || admin.username || ''}`, admin.username || '未知');
      } catch (err) {
        // 日志记录失败不影响退出
      }

      localStorage.removeItem('admin_session');
      window.location.href = 'login.html';
    });
  }

  // ---------- 页面：数据看板 ----------
  register('dashboard', () => {
    $crumb.innerHTML = '<b>数据看板</b>';
    const s = Store.get();
    const totalOrders = s.orders.length;
    const vipOrders = s.vipOrders || [];
    const aicRecharge = vipOrders.filter(o => o.payStatus === 'paid').reduce((sum, o) => sum + (o.amount || 0), 0);
    const aicGranted = vipOrders.filter(o => o.payStatus === 'paid').reduce((sum, o) => sum + (o.aic || o.amount || 0), 0);
    const totalUsers = s.users.length;
    const verifiedUsers = s.users.filter(u => u.authStatus === 'verified').length;
    const vipUsers = s.users.filter(u => (u.aicBalance || 0) > 0 || (u.aicTotalRecharged || 0) > 0).length;
    const totalBalance = s.users.reduce((sum, u) => sum + (u.aicBalance || 0), 0);
    const totalConsumed = s.users.reduce((sum, u) => sum + (u.aicTotalConsumed || 0), 0);
    const totalReports = (s.generatedReports || []).length;
    const pendingInv = s.invoiceRequests.filter(r => r.status === 'pending').length;
    const pendingRefunds = (s.refundRequests || []).filter(r => r.status === 'pending').length;
    const consumes = s.aicConsumptions || [];
    // 今日消耗
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const todayConsumed = consumes.filter(c => c.createdAt >= todayStart.getTime()).reduce((s, c) => s + (c.aicCost || 0), 0);
    $content.innerHTML = `
      <div class="page-head"><h1>数据看板</h1></div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">AIC 充值总额</div><div class="v green">${U.fmtMoney(aicRecharge)}</div></div>
        <div class="stat-card"><div class="l">累计发放 AIC</div><div class="v">${aicGranted.toFixed(1)}</div></div>
        <div class="stat-card"><div class="l">用户在册 AIC 余额</div><div class="v blue">${totalBalance.toFixed(1)}</div></div>
        <div class="stat-card"><div class="l">累计已消耗 AIC</div><div class="v orange">${totalConsumed.toFixed(1)}</div></div>
      </div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">今日消耗 AIC</div><div class="v orange">${todayConsumed.toFixed(1)}</div></div>
        <div class="stat-card"><div class="l">VIP 余额用户</div><div class="v">${vipUsers}</div></div>
        <div class="stat-card"><div class="l">退款申请</div><div class="v ${pendingRefunds ? 'orange' : ''}">${pendingRefunds}</div></div>
        <div class="stat-card"><div class="l">报告订单</div><div class="v">${totalOrders}</div></div>
      </div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">注册用户</div><div class="v blue">${totalUsers}</div></div>
        <div class="stat-card"><div class="l">已认证用户</div><div class="v">${verifiedUsers}</div></div>
        <div class="stat-card"><div class="l">待处理发票</div><div class="v orange">${pendingInv}</div></div>
      </div>
      <div class="row">
        <div class="card-block">
          <h3>最近 14 日 AIC 充值</h3>
          <div style="position:relative;height:260px"><canvas id="dashRechargeChart"></canvas></div>
        </div>
        <div class="card-block">
          <h3>最近 14 日 AIC 消耗</h3>
          <div style="position:relative;height:260px"><canvas id="dashConsumeChart"></canvas></div>
        </div>
      </div>
      <div class="row">
        <div class="card-block">
          <h3>最近 AIC 充值</h3>
          <table class="tbl">
            <thead><tr><th>订单号</th><th>用户</th><th>面额</th><th>到账 AIC</th><th>时间</th></tr></thead>
            <tbody id="dashRechargeBody"></tbody>
          </table>
          <div class="tbl-pager" id="dashRechargePager"></div>
        </div>
        <div class="card-block">
          <h3>最近 AIC 消耗</h3>
          <table class="tbl">
            <thead><tr><th>用户</th><th>项目</th><th>token</th><th>AIC</th><th>时间</th></tr></thead>
            <tbody id="dashConsumeBody"></tbody>
          </table>
          <div class="tbl-pager" id="dashConsumePager"></div>
        </div>
      </div>
    `;

    // 近 14 日按天聚合数据(充值金额 / 到账 AIC / 消耗 AIC)
    const todayZero = new Date(); todayZero.setHours(0, 0, 0, 0);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const t = todayZero.getTime() - i * 86400000;
      const d = new Date(t);
      days.push({ ts: t, label: `${d.getMonth() + 1}/${d.getDate()}`, rechargeAmount: 0, rechargeAic: 0, consumeAic: 0, consumeCount: 0 });
    }
    const idxByTs = Object.fromEntries(days.map((d, i) => [d.ts, i]));
    vipOrders.filter(o => o.payStatus === 'paid' && o.paidAt).forEach(o => {
      const d = new Date(o.paidAt); d.setHours(0, 0, 0, 0);
      const i = idxByTs[d.getTime()];
      if (i != null) {
        days[i].rechargeAmount += o.amount || 0;
        days[i].rechargeAic += o.aic || o.amount || 0;
      }
    });
    consumes.forEach(c => {
      const d = new Date(c.createdAt); d.setHours(0, 0, 0, 0);
      const i = idxByTs[d.getTime()];
      if (i != null) {
        days[i].consumeAic += c.aicCost || 0;
        days[i].consumeCount += 1;
      }
    });

    const rechargeCanvas = document.getElementById('dashRechargeChart');
    if (rechargeCanvas && typeof Chart !== 'undefined') {
      if (rechargeCanvas._chart) rechargeCanvas._chart.destroy();
      rechargeCanvas._chart = new Chart(rechargeCanvas, {
        type: 'line',
        data: {
          labels: days.map(d => d.label),
          datasets: [
            {
              label: '充值金额（元）',
              data: days.map(d => Number(d.rechargeAmount.toFixed(2))),
              borderColor: 'rgba(27, 162, 88, 1)',
              backgroundColor: 'rgba(27, 162, 88, 0.15)',
              fill: true,
              tension: 0.3,
              pointRadius: 3,
              pointBackgroundColor: 'rgba(27, 162, 88, 1)',
              yAxisID: 'y',
            },
            {
              label: '到账 AIC',
              data: days.map(d => Number(d.rechargeAic.toFixed(2))),
              borderColor: 'rgba(74, 108, 247, 1)',
              backgroundColor: 'rgba(74, 108, 247, 0.10)',
              fill: false,
              tension: 0.3,
              pointRadius: 3,
              pointBackgroundColor: 'rgba(74, 108, 247, 1)',
              borderDash: [4, 4],
              yAxisID: 'y1',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'top' } },
          scales: {
            y: { beginAtZero: true, position: 'left', title: { display: true, text: '金额（元）' }, grid: { color: 'rgba(0,0,0,0.05)' } },
            y1: { beginAtZero: true, position: 'right', title: { display: true, text: 'AIC' }, grid: { drawOnChartArea: false } },
          },
        },
      });
    }

    const consumeCanvas = document.getElementById('dashConsumeChart');
    if (consumeCanvas && typeof Chart !== 'undefined') {
      if (consumeCanvas._chart) consumeCanvas._chart.destroy();
      consumeCanvas._chart = new Chart(consumeCanvas, {
        type: 'line',
        data: {
          labels: days.map(d => d.label),
          datasets: [
            {
              label: '消耗 AIC',
              data: days.map(d => Number(d.consumeAic.toFixed(2))),
              borderColor: 'rgba(230, 81, 0, 1)',
              backgroundColor: 'rgba(255, 152, 0, 0.18)',
              fill: true,
              tension: 0.3,
              pointRadius: 3,
              pointBackgroundColor: 'rgba(230, 81, 0, 1)',
              yAxisID: 'y',
            },
            {
              label: '调用次数',
              data: days.map(d => d.consumeCount),
              borderColor: 'rgba(25, 118, 210, 1)',
              backgroundColor: 'rgba(25, 118, 210, 0.10)',
              fill: false,
              tension: 0.3,
              pointRadius: 3,
              pointBackgroundColor: 'rgba(25, 118, 210, 1)',
              borderDash: [4, 4],
              yAxisID: 'y1',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'top' } },
          scales: {
            y: { beginAtZero: true, position: 'left', title: { display: true, text: 'AIC' }, grid: { color: 'rgba(0,0,0,0.05)' } },
            y1: { beginAtZero: true, position: 'right', title: { display: true, text: '次数' }, grid: { drawOnChartArea: false }, ticks: { precision: 0 } },
          },
        },
      });
    }

    // 分页表格渲染
    renderDashTables();

    // 分页按钮事件（事件委托）
    var pagerHandler = function(e) {
      var btn = e.target.closest('[data-pgr]');
      if (!btn || btn.disabled) return;
      var action = btn.getAttribute('data-pgr');
      if (action === 'r-prev') { dashRechargePage--; }
      else if (action === 'r-next') { dashRechargePage++; }
      else if (action === 'c-prev') { dashConsumePage--; }
      else if (action === 'c-next') { dashConsumePage++; }
      renderDashTables();
    };
    var rp = document.getElementById('dashRechargePager');
    var cp = document.getElementById('dashConsumePager');
    if (rp) { rp.removeEventListener('click', pagerHandler); rp.addEventListener('click', pagerHandler); }
    if (cp) { cp.removeEventListener('click', pagerHandler); cp.addEventListener('click', pagerHandler); }
  });

  // ---------- 页面：报告库管理 ----------
  register('reports', () => {
    $crumb.innerHTML = '<b>报告库管理</b>';
    const s = Store.get();
    const canAdd = hasPermission('reports.add');
    const canEdit = hasPermission('reports.edit');
    const canDelete = hasPermission('reports.delete');
    const canToggle = hasPermission('reports.toggle');
    const hasOp = (canEdit || canToggle || canDelete);
    const cates = Array.from(new Set(s.reports.map(r => r.cate).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head"><h1>报告库管理</h1>${canAdd ? '<button class="btn" id="addR"><i data-lucide="plus"></i>新增报告</button>' : ''}</div>
      <div class="card-block" style="margin-bottom:12px;background:#fff8e1;border:1px solid #ffe0b2">
        <div style="display:flex;gap:8px;align-items:center;color:#bf360c;font-size:13px"><i data-lucide="layers"></i> 报告库提供 ${s.reports.length} 类专业报告 × 3 档（简易版 / 标准版 / 专家版），按量消耗 AIC，运营可调整档位参考上限。</div>
      </div>
      <div id="reportsView"></div>
    `;
    if (canAdd) document.getElementById('addR').onclick = () => editReport();
    TableView.mount({
      mountId: 'reportsView',
      source: () => Store.get().reports,
      search: { placeholder: '搜索报告名称/描述', fields: (r) => [r.name, r.desc, r.cate] },
      filters: [
        { id: 'status', label: '状态', options: [{ v: 'on', l: '上架' }, { v: 'off', l: '下架' }] },
        { id: 'cate', label: '分类', options: cates.map(c => ({ v: c, l: c })) },
      ],
      columns: [
        { th: '报告名称' }, { th: '分类' }, { th: '必要信息' }, { th: '档位 / 参考上限（AIC）' }, { th: '状态' },
        ...(hasOp ? [{ th: '操作' }] : []),
      ],
      row: (r) => `
        <tr>
          <td><b>${U.escapeHtml(r.name)}</b><br><span style="font-size:12px;color:#888">${U.escapeHtml(r.desc)}</span></td>
          <td>${U.escapeHtml(r.cate)}</td>
          <td>${(r.fields || []).map(f => `<span class="tag" style="background:#eef;color:#1976d2;margin:2px">${U.escapeHtml(f.label)}${f.required ? ' *' : ''}</span>`).join('') || '<span style="color:#bbb">-</span>'}</td>
          <td>${(r.tiers || []).map(t => `
            <div class="tier-row" data-tier="${r.id}:${t.id}" onclick="toggleTier(this)" style="font-size:12px;color:#555;line-height:1.6;cursor:pointer;padding:2px 0">
              <span class="tag ${t.id === 't1' ? 'green' : t.id === 't2' ? 'orange' : 'red'}" style="margin-right:4px">${U.escapeHtml(t.name)}</span>
              上限 <b style="color:#e65100">${t.aic} AIC</b> · ${U.escapeHtml(t.eta)}
              <i data-lucide="chevron-down" class="tier-arrow" style="width:12px;height:12px;vertical-align:middle;margin-left:2px;transition:transform 0.2s"></i>
            </div>
            <div class="tier-desc" id="tdesc-${r.id}-${t.id}">${U.escapeHtml(t.desc || '暂无说明')}</div>`).join('')}</td>
          <td>${r.status === 'on' ? '<span class="tag green">上架</span>' : '<span class="tag gray">下架</span>'}</td>
          ${hasOp ? `<td><div class="actions">
            ${canEdit ? `<button class="btn sm muted" data-edit="${r.id}"><i data-lucide="pencil"></i>编辑</button>
            <button class="btn sm muted" data-tiers="${r.id}"><i data-lucide="layers"></i>档位</button>` : ''}
            ${canToggle ? `<button class="btn sm ${r.status === 'on' ? 'muted' : 'success'}" data-toggle="${r.id}"><i data-lucide="${r.status === 'on' ? 'eye-off' : 'eye'}"></i>${r.status === 'on' ? '下架' : '上架'}</button>` : ''}
            ${canDelete ? `<button class="btn sm danger" data-del="${r.id}"><i data-lucide="trash-2"></i>删除</button>` : ''}
          </div></td>` : ''}
        </tr>
      `,
      empty: '未找到符合条件的报告',
      afterDraw: (_, root) => {
        if (canEdit) {
          root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editReport(b.dataset.edit));
          root.querySelectorAll('[data-tiers]').forEach(b => b.onclick = () => editReportTiers(b.dataset.tiers));
        }
        if (canToggle) {
          root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
            const ss = Store.get();
            const r = ss.reports.find(x => x.id === b.dataset.toggle);
            if (r) { r.status = r.status === 'on' ? 'off' : 'on'; Store.log('切换报告状态', `${r.name} ${r.status}`, 'admin'); Store.set(ss); toast('已更新'); go('reports'); }
          });
        }
        if (canDelete) {
          root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
            const id = b.dataset.del;
            const ss = Store.get();
            const r = ss.reports.find(x => x.id === id);
            if (!r) return;
            openModal('确认删除', `<p>确定要删除报告「${U.escapeHtml(r.name)}」吗？此操作不可恢复。</p>`,
              `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDel">确认删除</button>`);
            document.getElementById('confirmDel').onclick = () => {
              ss.reports = ss.reports.filter(x => x.id !== id);
              Store.log('删除报告', r.name, 'admin');
              Store.set(ss); closeModal(); toast('已删除'); go('reports');
            };
          });
        }
      },
    });
  });

  function editReport(id) {
    const s = Store.get();
    const r = id ? s.reports.find(x => x.id === id) : { id: '', name: '', cate: '企业报告', desc: '', icon: 'file-text', status: 'on', fields: [], tiers: [] };
    openModal(id ? '编辑报告' : '新增报告', `
      <div class="row">
        <div class="field"><label>报告名称</label><input class="input" id="rn" value="${U.escapeHtml(r.name)}"/></div>
        <div class="field"><label>分类</label><input class="input" id="rc" value="${U.escapeHtml(r.cate)}"/></div>
        <div class="field"><label>图标 (lucide 名)</label><input class="input" id="ri" value="${U.escapeHtml(r.icon || 'file-text')}"/></div>
      </div>
      <div class="field"><label>描述</label><textarea class="textarea" id="rd">${U.escapeHtml(r.desc)}</textarea></div>
      <div style="font-size:12px;color:#888;line-height:1.6">档位与必填信息：${id ? '请使用列表里的"档位"按钮单独编辑' : '保存后请前往"档位"按钮配置档位与必填字段'}</div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveR">保存</button>`);
    document.getElementById('saveR').onclick = () => {
      const name = document.getElementById('rn').value.trim();
      const desc = document.getElementById('rd').value.trim();
      if (!name || !desc) { toast('名称和描述必填', true); return; }
      const ss = Store.get();
      if (id) {
        const t = ss.reports.find(x => x.id === id);
        Object.assign(t, { name, cate: document.getElementById('rc').value.trim(), icon: document.getElementById('ri').value.trim() || 'file-text', desc });
        Store.log('编辑报告', name, 'admin');
      } else {
        ss.reports.push({
          id: Store.uid('R'), name,
          cate: document.getElementById('rc').value.trim(),
          icon: document.getElementById('ri').value.trim() || 'file-text',
          desc, status: 'on',
          fields: [{ key: 'target', label: '目标对象', placeholder: '请输入', required: true }],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 50, eta: '5 分钟', desc: '核心指标快速概览，适合初步了解目标对象基本情况' },
            { id: 't2', name: '标准版', label: '详细', aic: 150, eta: '30 分钟', desc: '全维度详细分析，支持多角度对比与趋势研判' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 400, eta: '2 小时', desc: '专家深度剖析，提供改进策略建议与行业最佳实践' },
          ],
        });
        Store.log('新增报告', name, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  function editReportTiers(id) {
    const ss = Store.get();
    const r = ss.reports.find(x => x.id === id);
    if (!r) return;
    const tiers = r.tiers || [];
    openModal(`${r.name} - 档位与必填信息`, `
      <h4 style="margin:0 0 8px;color:#333">档位（AIC 为按量消耗上限参考值）</h4>
      ${tiers.map(t => `
        <div class="card-block" style="margin-bottom:8px">
          <div class="row">
            <div class="field"><label>档位 (${t.id})</label><input class="input" data-t="${t.id}" data-k="name" value="${U.escapeHtml(t.name)}"/></div>
            <div class="field"><label>标签</label><input class="input" data-t="${t.id}" data-k="label" value="${U.escapeHtml(t.label)}"/></div>
            <div class="field"><label>AIC 上限</label><input class="input" type="number" data-t="${t.id}" data-k="aic" value="${t.aic}"/></div>
            <div class="field"><label>预计 ETA</label><input class="input" data-t="${t.id}" data-k="eta" value="${U.escapeHtml(t.eta)}"/></div>
          </div>
          <div class="field"><label>说明</label><textarea class="textarea" data-t="${t.id}" data-k="desc">${U.escapeHtml(t.desc || '')}</textarea></div>
        </div>
      `).join('') || '<div style="color:#888">暂未配置档位</div>'}

      <h4 style="margin:14px 0 8px;color:#333">必填 / 选填字段</h4>
      <table class="tbl">
        <thead><tr><th>字段 key</th><th>标签</th><th>placeholder</th><th>必填</th></tr></thead>
        <tbody>
          ${(r.fields || []).map((f, idx) => `
            <tr>
              <td>${U.escapeHtml(f.key)}</td>
              <td><input class="input" data-f="${idx}" data-k="label" value="${U.escapeHtml(f.label)}"/></td>
              <td><input class="input" data-f="${idx}" data-k="placeholder" value="${U.escapeHtml(f.placeholder || '')}"/></td>
              <td><input type="checkbox" data-f="${idx}" data-k="required" ${f.required ? 'checked' : ''}/></td>
            </tr>
          `).join('') || '<tr class="empty-row"><td colspan="4">暂无字段</td></tr>'}
        </tbody>
      </table>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveTiers">保存</button>`);
    document.getElementById('saveTiers').onclick = () => {
      const ss2 = Store.get();
      const r2 = ss2.reports.find(x => x.id === id);
      // 应用档位
      $modalB.querySelectorAll('[data-t]').forEach(inp => {
        const tid = inp.dataset.t;
        const key = inp.dataset.k;
        const tier = r2.tiers.find(x => x.id === tid);
        if (!tier) return;
        if (key === 'aic') tier[key] = +inp.value;
        else tier[key] = inp.value.trim();
      });
      // 应用字段
      $modalB.querySelectorAll('[data-f]').forEach(inp => {
        const fi = parseInt(inp.dataset.f, 10);
        const key = inp.dataset.k;
        const f = r2.fields[fi];
        if (!f) return;
        if (key === 'required') f.required = inp.checked;
        else f[key] = inp.value.trim();
      });
      Store.log('编辑报告档位', r2.name, 'admin');
      Store.set(ss2); closeModal(); toast('已保存');
    };
  }

  function editVasService(id) {
    const s = Store.get();
    const v = id ? s.vasServices.find(x => x.id === id) : { id: '', name: '', desc: '', vendor: '', contact: '', status: 'on' };
    openModal(id ? '编辑服务' : '新增服务', `
      <div class="field"><label>服务名称</label><input class="input" id="vn" value="${U.escapeHtml(v.name)}"/></div>
      <div class="field"><label>描述</label><textarea class="textarea" id="vd">${U.escapeHtml(v.desc)}</textarea></div>
      <div class="row">
        <div class="field"><label>服务商</label><input class="input" id="vv" value="${U.escapeHtml(v.vendor)}"/></div>
        <div class="field"><label>联系方式</label><input class="input" id="vc" value="${U.escapeHtml(v.contact)}"/></div>
      </div>
      <div class="field"><label>权益方式</label><div style="padding:8px 0;color:#5d4037;font-size:13px"><i data-lucide="crown" style="width:16px;height:16px;vertical-align:middle"></i> SVIP 会员免费</div></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveV">保存</button>`);
    document.getElementById('saveV').onclick = () => {
      const name = document.getElementById('vn').value.trim();
      const desc = document.getElementById('vd').value.trim();
      if (!name || !desc) { toast('名称和描述必填', true); return; }
      const ss = Store.get();
      if (id) {
        const t = ss.vasServices.find(x => x.id === id);
        Object.assign(t, { name, desc, vendor: document.getElementById('vv').value.trim(), contact: document.getElementById('vc').value.trim() });
        Store.log('编辑服务', name, 'admin');
      } else {
        ss.vasServices.push({ id: Store.uid('V'), name, desc, vendor: document.getElementById('vv').value.trim(), contact: document.getElementById('vc').value.trim(), status: 'on' });
        Store.log('新增服务', name, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  function editUser(id) {
    const s = Store.get();
    const u = s.users.find(x => x.id === id);
    if (!u) return;
    const expireDate = u.vipExpireAt ? new Date(u.vipExpireAt).toISOString().slice(0, 10) : '';
    openModal('编辑用户', `
      <div class="field"><label>企业名称</label><input class="input" id="uc" value="${U.escapeHtml(u.company)}"/></div>
      <div class="field"><label>手机号</label><input class="input" id="up" value="${U.escapeHtml(u.phone)}"/></div>
      <div class="row">
        <div class="field"><label>会员等级</label><select class="select" id="uvl">
          <option value="none" ${(!u.vipLevel || u.vipLevel === 'none') ? 'selected' : ''}>普通用户</option>
          <option value="vip" ${u.vipLevel === 'vip' ? 'selected' : ''}>VIP</option>
          <option value="svip" ${u.vipLevel === 'svip' ? 'selected' : ''}>SVIP</option>
        </select></div>
        <div class="field"><label>VIP 到期日</label><input class="input" type="date" id="uve" value="${expireDate}"/></div>
      </div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveU">保存</button>`);
    document.getElementById('saveU').onclick = () => {
      const ss = Store.get();
      const t = ss.users.find(x => x.id === id);
      if (t) {
        t.company = document.getElementById('uc').value.trim() || t.company;
        t.phone = document.getElementById('up').value.trim() || t.phone;
        const lv = document.getElementById('uvl').value;
        const ed = document.getElementById('uve').value;
        t.vipLevel = lv;
        t.vipExpireAt = lv === 'none' ? 0 : (ed ? new Date(ed + 'T23:59:59').getTime() : 0);
        if (t.id === ss.currentUser.id) {
          ss.currentUser.company = t.company;
          ss.currentUser.phone = t.phone;
          ss.currentUser.vipLevel = t.vipLevel;
          ss.currentUser.vipExpireAt = t.vipExpireAt;
        }
        Store.log('编辑用户', `${t.company} 等级=${t.vipLevel}`, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  // ---------- 页面：报告生成中心 ----------
  register('reportRecords', () => {
    $crumb.innerHTML = '<b>报告生成中心</b>';
    $content.innerHTML = `
      <div class="page-head"><h1>报告生成中心</h1></div>
      <div id="reportRecPendingView"></div>
      <div class="card-block" style="margin-top:16px">
        <h3>已生成报告记录</h3>
        <div id="reportRecDoneView"></div>
      </div>
    `;

    const bindGenBtns = (root) => {
      root.querySelectorAll('[data-gen]').forEach(b => b.onclick = () => openGen(b.dataset.gen));
      root.querySelectorAll('[data-preview]').forEach(b => b.onclick = () => openPreview(b.dataset.preview));
    };
    const openPreview = (orderId) => {
      const ss = Store.get();
      const gr = (ss.generatedReports || []).find(g => g.orderId === orderId);
      if (!gr) return;
      openModal('报告预览', `
        <div style="font-size:13px;line-height:1.8;color:#333">
          <h3 style="margin:0 0 8px">${U.escapeHtml(gr.title)}</h3>
          <div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(gr.target || '-')}</div></div>
          <div class="kv"><div class="k">生成时间</div><div class="v">${U.fmtDate(gr.generatedAt)}</div></div>
          <div style="margin-top:12px;padding:12px;background:#f9fafb;border-radius:6px">${U.escapeHtml(gr.summary)}</div>
        </div>
      `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
    };
    const openGen = (oid) => {
      const ss = Store.get();
      const o = ss.orders.find(x => x.id === oid);
      if (!o) return;
      openModal('生成报告', `
        <div class="field"><label>订单号</label><input class="input" value="${o.id}" disabled /></div>
        <div class="field"><label>报告名称</label><input class="input" id="grTitle" value="${U.escapeHtml(o.refName)}" /></div>
        <div class="field"><label>分析对象</label><input class="input" id="grTarget" value="${U.escapeHtml(o.target || '')}" /></div>
        <div class="field"><label>报告内容摘要</label><textarea class="textarea" id="grSummary" placeholder="输入报告摘要或分析结论……"></textarea></div>
      `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn success" id="saveGR">确认生成并上传</button>`);
      document.getElementById('saveGR').onclick = () => {
        const title = document.getElementById('grTitle').value.trim();
        const target = document.getElementById('grTarget').value.trim();
        const summary = document.getElementById('grSummary').value.trim();
        if (!title || !summary) { toast('报告名称和摘要必填', true); return; }
        const st = Store.get();
        if (!st.generatedReports) st.generatedReports = [];
        const gr = { id: Store.uid('GR'), orderId: o.id, userId: o.userId, title, target, summary, generatedAt: Date.now(), generatedBy: 'admin' };
        st.generatedReports.unshift(gr);
        const order = st.orders.find(x => x.id === o.id);
        if (order) { order.reportStatus = 'ready'; order.reportFile = title + '.pdf'; }
        const pr = st.purchasedReports.find(p => p.orderId === o.id);
        if (pr) pr.reportStatus = 'ready';
        Store.log('生成报告', `${title} - ${o.user}`, 'admin');
        Store.set(st); closeModal(); toast('报告已生成并推送至用户');
        go('reportRecords');
      };
    };

    TableView.mount({
      mountId: 'reportRecPendingView',
      source: () => Store.get().orders.filter(o => o.type === 'report' && o.payStatus === 'paid'),
      search: { placeholder: '搜索订单号/用户/报告', fields: (o) => [o.id, o.user, o.refName, o.target] },
      filters: [
        { id: 'reportStatus', label: '报告状态', options: [
          { v: 'ready', l: '已生成' },
          { v: 'pending', l: '待生成' },
        ], predicate: (o, v) => {
          const gr = (Store.get().generatedReports || []).find(g => g.orderId === o.id);
          const isReady = o.reportStatus === 'ready' || gr != null;
          return v === 'ready' ? isReady : !isReady;
        }},
      ],
      columns: [
        { th: '订单号' }, { th: '报告名称' }, { th: '用户' }, { th: '分析对象' }, { th: '支付时间' }, { th: '报告状态' }, { th: '操作' },
      ],
      row: (o) => {
        const gr = (Store.get().generatedReports || []).find(g => g.orderId === o.id);
        const isReady = o.reportStatus === 'ready' || gr != null;
        return `
          <tr>
            <td>${o.id}</td>
            <td>${U.escapeHtml(o.refName)}</td>
            <td>${U.escapeHtml(o.user)}</td>
            <td>${U.escapeHtml(o.target || '-')}</td>
            <td>${U.fmtDate(o.paidAt)}</td>
            <td>${isReady ? '<span class="tag green">已生成</span>' : '<span class="tag orange">待生成</span>'}</td>
            <td class="actions">
              ${isReady
                ? `<button class="btn sm muted" data-preview="${o.id}"><i data-lucide="eye"></i>查看</button>`
                : `<button class="btn sm success" data-gen="${o.id}"><i data-lucide="file-plus"></i>生成报告</button>`
              }
            </td>
          </tr>
        `;
      },
      empty: '暂无待生成报告',
      afterDraw: (_, root) => bindGenBtns(root),
    });

    TableView.mount({
      mountId: 'reportRecDoneView',
      source: () => (Store.get().generatedReports || []),
      search: { placeholder: '搜索标题/订单号/对象', fields: (g) => [g.id, g.orderId, g.title, g.target] },
      columns: [{ th: '报告ID' }, { th: '订单号' }, { th: '标题' }, { th: '对象' }, { th: '生成时间' }],
      row: (g) => `
        <tr>
          <td>${g.id}</td>
          <td>${g.orderId}</td>
          <td>${U.escapeHtml(g.title)}</td>
          <td>${U.escapeHtml(g.target || '-')}</td>
          <td>${U.fmtDate(g.generatedAt)}</td>
        </tr>
      `,
      empty: '暂无生成记录',
    });
  });

  // ---------- 页面：订单管理 ----------
  register('orders', () => {
    $crumb.innerHTML = '<b>订单管理</b>';
    $content.innerHTML = `
      <div class="page-head"><h1>报告订单管理</h1></div>
      <div id="ordersView"></div>
    `;
    TableView.mount({
      mountId: 'ordersView',
      source: () => Store.get().orders,
      search: { placeholder: '搜索订单号/用户/报告', fields: (o) => [o.id, o.user, o.refName, o.target] },
      filters: [
        { id: 'status', label: '订单状态', options: [
          { v: 'completed', l: '已完成' },
          { v: 'generating', l: '报告生成中' },
          { v: 'cancelled', l: '已取消' },
        ], predicate: (o, v) => {
          if (v === 'completed') return o.status === 'completed' && o.reportStatus === 'ready';
          if (v === 'generating') return o.reportStatus === 'generating';
          if (v === 'cancelled') return o.status === 'cancelled';
          return true;
        }},
      ],
      extraToolbar: `<button class="btn ghost" data-tv-export><i data-lucide="download"></i>导出 Excel</button>`,
      columns: [
        { th: '订单号' }, { th: '用户' }, { th: '报告' }, { th: '分析对象' }, { th: '权益方式' }, { th: '报告状态' }, { th: '下单时间' }, { th: '操作' },
      ],
      row: (o) => `
        <tr>
          <td>${o.id}</td>
          <td>${U.escapeHtml(o.user)}</td>
          <td>${U.escapeHtml(o.refName)}</td>
          <td>${U.escapeHtml(o.target || '-')}</td>
          <td><span class="tag" style="background:#fff3e0;color:#e65100">VIP 免费</span></td>
          <td>${o.reportStatus === 'ready' ? '<span class="tag green">已生成</span>' : o.reportStatus === 'generating' ? '<span class="tag orange">生成中</span>' : '<span class="tag gray">' + (o.status || '-') + '</span>'}</td>
          <td>${U.fmtDate(o.createdAt)}</td>
          <td class="actions"><button class="btn sm muted" data-view="${o.id}">详情</button></td>
        </tr>
      `,
      empty: '未找到符合条件的订单',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => viewOrder(b.dataset.view));
        const exp = root.querySelector('[data-tv-export]');
        if (exp) exp.onclick = () => toast('导出功能（演示）');
      },
    });
  });

  function viewOrder(id) {
    const s = Store.get();
    const o = s.orders.find(x => x.id === id);
    if (!o) return;
    const ct = s.contracts.find(c => c.orderId === id);
    openModal('订单详情', `
      <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
      <div class="kv"><div class="k">用户</div><div class="v">${U.escapeHtml(o.user)} (${o.userId})</div></div>
      <div class="kv"><div class="k">报告</div><div class="v">${U.escapeHtml(o.refName)}</div></div>
      <div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(o.target || '-')}</div></div>
      <div class="kv"><div class="k">权益方式</div><div class="v">VIP 会员免费</div></div>
      <div class="kv"><div class="k">报告状态</div><div class="v">${o.reportStatus === 'ready' ? '<span class="tag green">已生成</span>' : '<span class="tag orange">生成中</span>'}</div></div>
      <div class="kv"><div class="k">下单时间</div><div class="v">${U.fmtDate(o.createdAt)}</div></div>
      ${o.paidAt ? `<div class="kv"><div class="k">生效时间</div><div class="v">${U.fmtDate(o.paidAt)}</div></div>` : ''}
      ${o.tradeNo ? `<div class="kv"><div class="k">凭证号</div><div class="v">${o.tradeNo}</div></div>` : ''}
      ${ct ? `<div class="kv"><div class="k">电子合同</div><div class="v">${ct.id} · ${U.fmtDate(ct.signedAt)} ${ct.sealed ? '<span class="tag green">已签署</span>' : '<span class="tag gray">未签署</span>'}</div></div>` : ''}
      ${o.note ? `<div class="kv"><div class="k">备注</div><div class="v">${U.escapeHtml(o.note)}</div></div>` : ''}
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
  }

  // ---------- 页面：增值服务管理 ----------
  register('vasServices', () => {
    $crumb.innerHTML = '<b>增值服务管理</b>';
    const s = Store.get();
    const vendors = Array.from(new Set(s.vasServices.map(v => v.vendor).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head"><h1>增值服务管理</h1><button class="btn" id="addVas"><i data-lucide="plus"></i>新增服务</button></div>
      <div class="card-block" style="margin-bottom:12px;background:#fbf6ec;border:1px solid #d7ccc8">
        <div style="display:flex;gap:8px;align-items:center;color:#5d4037;font-size:13px"><i data-lucide="crown"></i> 第三方增值服务已全面接入 SVIP 会员权益，用户升级 SVIP 后可无限免费订购。</div>
      </div>
      <div id="vasView"></div>
    `;
    document.getElementById('addVas').onclick = () => editVasService();
    TableView.mount({
      mountId: 'vasView',
      source: () => Store.get().vasServices,
      search: { placeholder: '搜索服务名称/描述/服务商', fields: (v) => [v.name, v.desc, v.vendor] },
      filters: [
        { id: 'status', label: '状态', options: [{ v: 'on', l: '上架' }, { v: 'off', l: '下架' }] },
        { id: 'vendor', label: '服务商', options: vendors.map(x => ({ v: x, l: x })) },
      ],
      columns: [{ th: '服务名称' }, { th: '服务商' }, { th: '权益方式' }, { th: '状态' }, { th: '操作' }],
      row: (v) => `
        <tr>
          <td><b>${U.escapeHtml(v.name)}</b><br><span style="font-size:12px;color:#888">${U.escapeHtml(v.desc)}</span></td>
          <td>${U.escapeHtml(v.vendor)}</td>
          <td><span class="tag" style="background:#fbf6ec;color:#5d4037">SVIP 免费</span></td>
          <td>${v.status === 'on' ? '<span class="tag green">上架</span>' : '<span class="tag gray">下架</span>'}</td>
          <td class="actions">
            <button class="btn sm muted" data-edit="${v.id}"><i data-lucide="pencil"></i>编辑</button>
            <button class="btn sm ${v.status === 'on' ? 'muted' : 'success'}" data-toggle="${v.id}"><i data-lucide="${v.status === 'on' ? 'eye-off' : 'eye'}"></i>${v.status === 'on' ? '下架' : '上架'}</button>
            <button class="btn sm danger" data-del="${v.id}"><i data-lucide="trash-2"></i>删除</button>
          </td>
        </tr>
      `,
      empty: '未找到符合条件的服务',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editVasService(b.dataset.edit));
        root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const v = ss.vasServices.find(x => x.id === b.dataset.toggle);
          if (v) { v.status = v.status === 'on' ? 'off' : 'on'; Store.log('切换服务状态', v.name, 'admin'); Store.set(ss); toast('已更新'); go('vasServices'); }
        });
        root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const id = b.dataset.del;
          const ss = Store.get();
          const v = ss.vasServices.find(x => x.id === id);
          if (!v) return;
          openModal('确认删除', `<p>确定要删除服务「${U.escapeHtml(v.name)}」吗？</p>`,
            `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDel">确认删除</button>`);
          document.getElementById('confirmDel').onclick = () => {
            ss.vasServices = ss.vasServices.filter(x => x.id !== id);
            Store.log('删除服务', v.name, 'admin');
            Store.set(ss); closeModal(); toast('已删除'); go('vasServices');
          };
        });
      },
    });
  });


  // ---------- 页面：发票管理 ----------
  register('invoices', () => {
    $crumb.innerHTML = '<b>发票管理</b>';
    const s = Store.get();
    let tab = 'requests';
    const mountRequests = () => {
      TableView.mount({
        mountId: 'invContent',
        source: () => Store.get().invoiceRequests,
        search: { placeholder: '搜索申请ID/订单号/用户/抬头', fields: (r) => [r.id, r.orderId, r.user, r.title] },
        filters: [
          { id: 'status', label: '状态', options: [
            { v: 'pending', l: '待审核' },
            { v: 'approved', l: '已开票' },
            { v: 'rejected', l: '已驳回' },
          ]},
        ],
        columns: [{ th: '申请ID' }, { th: '订单号' }, { th: '用户' }, { th: '抬头' }, { th: '金额' }, { th: '状态' }, { th: '申请时间' }, { th: '操作' }],
        row: (r) => `
          <tr>
            <td>${r.id}</td>
            <td>${r.orderId}</td>
            <td>${U.escapeHtml(r.user)}</td>
            <td>${U.escapeHtml(r.title)}</td>
            <td>${U.fmtMoney(r.amount)}</td>
            <td>${({ pending: '<span class="tag orange">待审核</span>', approved: '<span class="tag green">已开票</span>', rejected: '<span class="tag red">已驳回</span>' })[r.status]}</td>
            <td>${U.fmtDate(r.createdAt)}</td>
            <td class="actions">${r.status === 'pending' ? `<button class="btn sm success" data-approve="${r.id}">开票</button><button class="btn sm danger" data-reject="${r.id}">驳回</button>` : '-'}</td>
          </tr>
        `,
        empty: '暂无申请',
        afterDraw: (_, root) => {
          root.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => { approveInvoice(b.dataset.approve); go('invoices'); });
          root.querySelectorAll('[data-reject]').forEach(b => b.onclick = () => {
            const rid = b.dataset.reject;
            openModal('驳回开票申请', `<div class="field"><label>驳回原因</label><textarea class="textarea" id="rejectInvNote" placeholder="请填写驳回原因"></textarea></div>`,
              `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmRejectInv">确认驳回</button>`);
            document.getElementById('confirmRejectInv').onclick = () => {
              const note = document.getElementById('rejectInvNote').value.trim() || '信息不符，请联系客服';
              const ss = Store.get();
              const r = ss.invoiceRequests.find(x => x.id === rid);
              if (r) { r.status = 'rejected'; r.note = note; Store.log('驳回开票', `${r.id} - ${note}`, 'admin'); Store.set(ss); closeModal(); toast('已驳回'); go('invoices'); }
            };
          });
        },
      });
    };
    const mountIssued = () => {
      TableView.mount({
        mountId: 'invContent',
        source: () => Store.get().invoices,
        search: { placeholder: '搜索发票号/订单号/用户/抬头', fields: (i) => [i.no, i.orderId, i.user, i.title] },
        columns: [{ th: '发票号' }, { th: '订单号' }, { th: '用户' }, { th: '抬头' }, { th: '金额' }, { th: '开票时间' }, { th: '操作' }],
        row: (i) => `
          <tr>
            <td>${i.no}</td>
            <td>${i.orderId}</td>
            <td>${U.escapeHtml(i.user)}</td>
            <td>${U.escapeHtml(i.title)}</td>
            <td>${U.fmtMoney(i.amount)}</td>
            <td>${U.fmtDate(i.issuedAt)}</td>
            <td class="actions"><button class="btn sm muted">重发</button></td>
          </tr>
        `,
        empty: '暂无开票记录',
      });
    };
    const draw = () => {
      document.getElementById('invContent').innerHTML = '';
      if (tab === 'requests') mountRequests(); else mountIssued();
    };
    $content.innerHTML = `
      <div class="page-head"><h1>发票管理</h1></div>
      <div class="tabs">
        <div class="t active" data-t="requests">开票申请</div>
        <div class="t" data-t="issued">已开票记录</div>
      </div>
      <div id="invContent"></div>
    `;
    $content.querySelector('.tabs').addEventListener('click', (e) => {
      const t = e.target.closest('.t'); if (!t) return;
      tab = t.dataset.t;
      [...e.currentTarget.children].forEach(x => x.classList.toggle('active', x.dataset.t === tab));
      draw();
    });
    draw();
  });

  function approveInvoice(id) {
    const s = Store.get();
    const req = s.invoiceRequests.find(x => x.id === id);
    if (!req || req.status !== 'pending') return;
    req.status = 'approved';
    const invoiceNo = 'INV' + Date.now();
    const now = Date.now();
    s.invoices.push({
      id: Store.uid('IV'), no: invoiceNo, orderId: req.orderId,
      userId: req.userId, user: req.user, title: req.title, taxNo: req.taxNo,
      amount: req.amount, issuedAt: now, source: req.source || 'order',
    });
    if (req.source === 'vip') {
      const vo = (s.vipOrders || []).find(x => x.id === req.orderId);
      if (vo) vo.invoiceId = invoiceNo;
    } else {
      const o = s.orders.find(x => x.id === req.orderId);
      if (o) o.invoiceId = invoiceNo;
    }
    Store.log('开具发票', `${invoiceNo} - ${req.user}`, 'admin');
    Store.set(s);
    toast('发票已开具');
  }

  // ---------- 页面:用户管理 ----------
  register('users', () => {
    $crumb.innerHTML = '<b>用户管理</b>';
    const s = Store.get();
    const now = Date.now();
    const canEdit = hasPermission('users.edit');
    const canDelete = hasPermission('users.delete');
    const canVipAdjust = hasPermission('users.vipAdjust');
    const canAicGrant = hasPermission('users.aicGrant');
    const hasMember = (u) => {
      const lv = u.vipLevel || 'none';
      const exp = u.vipExpireAt || 0;
      return u.authStatus === 'verified' && lv !== 'none' && exp > now;
    };
    const vipBadge = (u) => {
      if (!hasMember(u)) return '-';
      const lv = u.vipLevel || 'none';
      const txt = lv === 'svip' ? 'SVIP' : 'VIP';
      const cls = lv === 'svip' ? 'orange' : 'green';
      return `<span class="tag ${cls}">${txt}</span><br><span style="font-size:11px;color:#999">至 ${U.fmtDate(u.vipExpireAt, false)}</span>`;
    };
    const aicDisplay = (u) => {
      if (!hasMember(u)) return '-';
      return `${(u.aicBalance || 0).toFixed(1)}${(u.aicGiftBalance || 0) > 0 ? '<br><span style="font-size:11px;color:#f57c00">含赠送 ' + (u.aicGiftBalance || 0).toFixed(1) + '</span>' : ''}`;
    };
    const hasOp = (canEdit || canVipAdjust || canAicGrant || canDelete);
    $content.innerHTML = `
      <div class="page-head"><h1>用户管理</h1></div>
      <div id="usersView"></div>
    `;
    TableView.mount({
      mountId: 'usersView',
      source: () => Store.get().users,
      search: { placeholder: '搜索用户ID/企业/手机号', fields: (u) => [u.id, u.company, u.phone] },
      filters: [
        { id: 'authStatus', label: '认证状态', options: [
          { v: 'verified', l: '已认证' },
          { v: 'pending', l: '审核中' },
          { v: 'rejected', l: '已驳回' },
          { v: 'unverified', l: '未认证' },
        ]},
        { id: 'vipTier', label: '会员等级', options: [
          { v: 'svip', l: 'SVIP' },
          { v: 'vip', l: 'VIP' },
          { v: 'none', l: '普通' },
        ], predicate: (u, v) => {
          const lv = u.vipLevel || 'none';
          const active = u.vipExpireAt && u.vipExpireAt > Date.now();
          if (v === 'none') return !active || lv === 'none';
          return active && lv === v;
        }},
      ],
      columns: [
        { th: '用户ID' }, { th: '企业名称' }, { th: '手机号' }, { th: '认证状态' },
        { th: '会员等级' }, { th: 'AIC 余额' }, { th: '订单数' }, { th: '注册时间' },
        ...(hasOp ? [{ th: '操作' }] : []),
      ],
      row: (u) => `
        <tr>
          <td>${u.id}</td>
          <td>${U.escapeHtml(u.company)}</td>
          <td>${U.escapeHtml(u.phone)}</td>
          <td>${({ verified: '<span class="tag green">已认证</span>', pending: '<span class="tag orange">审核中</span>', rejected: '<span class="tag red">已驳回</span>', unverified: '<span class="tag gray">未认证</span>' })[u.authStatus]}</td>
          <td>${vipBadge(u)}</td>
          <td>${aicDisplay(u)}</td>
          <td>${u.orderCount || 0}</td>
          <td>${U.fmtDate(u.registerAt)}</td>
          ${hasOp ? `<td class="actions">
            <button class="btn sm muted" data-view="${u.id}"><i data-lucide="eye"></i>查看</button>
            ${canEdit ? `<button class="btn sm muted" data-edit="${u.id}"><i data-lucide="pencil"></i>编辑</button>` : ''}
            ${canVipAdjust ? `<button class="btn sm" data-vip="${u.id}"><i data-lucide="crown"></i>会员调整</button>` : ''}
            ${canAicGrant ? `<button class="btn sm" data-gift="${u.id}"><i data-lucide="gift"></i>赠送 AIC</button>` : ''}
            ${canDelete ? `<button class="btn sm danger" data-del="${u.id}"><i data-lucide="trash-2"></i>删除</button>` : ''}
          </td>` : ''}
        </tr>
      `,
      empty: '未找到符合条件的用户',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const u = ss.users.find(x => x.id === b.dataset.view);
          const lv = u.vipLevel || 'none';
          const expired = !u.vipExpireAt || u.vipExpireAt <= Date.now();
          const hasMembership = u.authStatus === 'verified' && !(lv === 'none' || expired);
          openModal('用户详情', `
            <div class="kv"><div class="k">用户ID</div><div class="v">${u.id}</div></div>
            <div class="kv"><div class="k">企业名称</div><div class="v">${U.escapeHtml(u.company)}</div></div>
            <div class="kv"><div class="k">手机号</div><div class="v">${U.escapeHtml(u.phone)}</div></div>
            <div class="kv"><div class="k">认证状态</div><div class="v">${u.authStatus}</div></div>
            ${hasMembership ? `
            <div class="kv"><div class="k">会员等级</div><div class="v">${lv === 'svip' ? 'SVIP' : 'VIP'}</div></div>
            <div class="kv"><div class="k">会员到期</div><div class="v">${U.fmtDate(u.vipExpireAt, false)}</div></div>
            <div class="kv"><div class="k">AIC 余额</div><div class="v">${(u.aicBalance || 0).toFixed(1)}</div></div>
            <div class="kv"><div class="k">其中赠送（不可退）</div><div class="v">${(u.aicGiftBalance || 0).toFixed(1)}</div></div>
            <div class="kv"><div class="k">累计赠送</div><div class="v">${(u.aicTotalGranted || 0).toFixed(1)}</div></div>
            ` : ''}
            <div class="kv"><div class="k">订单数</div><div class="v">${u.orderCount || 0}</div></div>
            <div class="kv"><div class="k">注册时间</div><div class="v">${U.fmtDate(u.registerAt)}</div></div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
        });
        if (canEdit) root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editUser(b.dataset.edit));
        if (canVipAdjust) root.querySelectorAll('[data-vip]').forEach(b => b.onclick = () => adjustUserVip(b.dataset.vip));
        if (canAicGrant) root.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => grantAic(b.dataset.gift));
        if (canDelete) {
          root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
            const id = b.dataset.del;
            const ss = Store.get();
            const u = ss.users.find(x => x.id === id);
            if (!u) return;
            openModal('确认删除', `<p>确定要删除用户「${U.escapeHtml(u.company)}」吗？此操作不可恢复。</p>`,
              `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDel">确认删除</button>`);
            document.getElementById('confirmDel').onclick = () => {
              ss.users = ss.users.filter(x => x.id !== id);
              Store.log('删除用户', u.company, 'admin');
              Store.set(ss); closeModal(); toast('已删除');
              go('users');
            };
          });
        }
      },
    });
  });

  // 手动调整用户会员（无需走充值流程，运营特批）
  function adjustUserVip(id) {
    const s = Store.get();
    const u = s.users.find(x => x.id === id);
    if (!u) return;
    const expireDate = u.vipExpireAt ? new Date(u.vipExpireAt).toISOString().slice(0, 10) : '';
    openModal('会员调整 - ' + (u.company || ''), `
      <div class="field"><label>当前等级</label><div style="padding:6px 0;color:#666">${u.vipLevel === 'svip' ? 'SVIP' : u.vipLevel === 'vip' ? 'VIP' : '普通用户'} ${u.vipExpireAt ? '（至 ' + U.fmtDate(u.vipExpireAt, false) + '）' : ''}</div></div>
      <div class="field"><label>调整为</label><select class="select" id="adjLv">
        <option value="none" ${(!u.vipLevel || u.vipLevel === 'none') ? 'selected' : ''}>普通用户</option>
        <option value="vip" ${u.vipLevel === 'vip' ? 'selected' : ''}>VIP</option>
        <option value="svip" ${u.vipLevel === 'svip' ? 'selected' : ''}>SVIP</option>
      </select></div>
      <div class="field"><label>有效期至</label><input class="input" type="date" id="adjExp" value="${expireDate}"/></div>
      <div class="field"><label>备注（可选）</label><input class="input" id="adjNote" placeholder="赠送/补发/特批等"/></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveAdj">保存</button>`);
    document.getElementById('saveAdj').onclick = () => {
      const lv = document.getElementById('adjLv').value;
      const ed = document.getElementById('adjExp').value;
      const note = document.getElementById('adjNote').value.trim();
      const ss = Store.get();
      const t = ss.users.find(x => x.id === id);
      if (t) {
        t.vipLevel = lv;
        t.vipExpireAt = lv === 'none' ? 0 : (ed ? new Date(ed + 'T23:59:59').getTime() : 0);
        if (t.id === ss.currentUser.id) {
          ss.currentUser.vipLevel = t.vipLevel;
          ss.currentUser.vipExpireAt = t.vipExpireAt;
        }
        Store.log('会员调整', `${t.company} → ${lv}${note ? '（' + note + '）' : ''}`, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  // 平台赠送 AIC（不可退费、不涉及发票）
  function grantAic(id) {
    const s = Store.get();
    const u = s.users.find(x => x.id === id);
    if (!u) return;
    openModal('赠送 AIC - ' + (u.company || ''), `
      <div class="field"><label>当前余额</label><div style="padding:6px 0;color:#666">${(u.aicBalance || 0).toFixed(1)} AIC（其中赠送 ${(u.aicGiftBalance || 0).toFixed(1)}）</div></div>
      <div class="field"><label>赠送数量（AIC）</label><input class="input" type="number" min="1" step="1" id="gAmt" placeholder="如：500"/></div>
      <div class="field"><label>备注（可选）</label><input class="input" id="gNote" placeholder="如：新用户欢迎礼、客诉补偿等"/></div>
      <div style="font-size:12px;color:#f57c00;margin-top:4px"><i data-lucide="info" style="width:16px;height:16px;vertical-align:middle"></i> 赠送的 AIC 不可退费，不涉及发票</div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveGrant">确认赠送</button>`);
    document.getElementById('saveGrant').onclick = () => {
      const amount = parseFloat(document.getElementById('gAmt').value);
      const note = document.getElementById('gNote').value.trim();
      if (!amount || amount <= 0) { toast('请输入有效的赠送数量', true); return; }
      const ss = Store.get();
      const t = ss.users.find(x => x.id === id);
      if (t) {
        t.aicBalance = Math.round(((t.aicBalance || 0) + amount) * 10) / 10;
        t.aicGiftBalance = Math.round(((t.aicGiftBalance || 0) + amount) * 10) / 10;
        t.aicTotalGranted = Math.round(((t.aicTotalGranted || 0) + amount) * 10) / 10;
        if (t.id === ss.currentUser.id) {
          ss.currentUser.aicBalance = t.aicBalance;
          ss.currentUser.aicGiftBalance = t.aicGiftBalance;
          ss.currentUser.aicTotalGranted = t.aicTotalGranted;
        }
        ss.aicGrants = ss.aicGrants || [];
        ss.aicGrants.unshift({ id: Store.uid('AG'), userId: t.id, user: t.company, amount, note, grantedAt: Date.now(), operator: 'admin' });
        Store.log('赠送AIC', `${t.company} 赠送 ${amount} AIC${note ? '（' + note + '）' : ''}`, 'admin');
      }
      Store.set(ss); closeModal(); toast('赠送成功');
    };
  }

  // ---------- 页面：支付流水 ----------
  register('payFlows', () => {
    $crumb.innerHTML = '<b>支付流水</b>';
    const s = Store.get();
    const methods = Array.from(new Set(s.payFlows.map(f => f.method).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head"><h1>支付流水</h1><button class="btn" id="addManual"><i data-lucide="plus"></i>手动补录</button></div>
      <div id="payFlowsView"></div>
    `;
    TableView.mount({
      mountId: 'payFlowsView',
      source: () => Store.get().payFlows,
      search: { placeholder: '搜索流水ID/交易号/订单号', fields: (f) => [f.id, f.tradeNo, f.orderId] },
      filters: [
        { id: 'source', label: '来源', options: [{ v: 'callback', l: '回调' }, { v: 'manual', l: '手动' }] },
        { id: 'method', label: '支付方式', options: methods.map(m => ({ v: m, l: m })) },
      ],
      columns: [{ th: '流水ID' }, { th: '交易号' }, { th: '订单号' }, { th: '金额' }, { th: '支付方式' }, { th: '支付时间' }, { th: '来源' }],
      row: (f) => `
        <tr>
          <td>${f.id}</td>
          <td>${f.tradeNo}</td>
          <td>${f.orderId}</td>
          <td>${U.fmtMoney(f.amount)}</td>
          <td>${U.escapeHtml(f.method)}</td>
          <td>${U.fmtDate(f.paidAt)}</td>
          <td>${f.source === 'callback' ? '<span class="tag green">回调</span>' : '<span class="tag orange">手动</span>'}</td>
        </tr>
      `,
      empty: '暂无流水',
    });
    document.getElementById('addManual').onclick = () => {
      openModal('手动补录支付流水', `
        <div class="field"><label>订单号</label><input class="input" id="mfOrder" placeholder="关联的订单号"/></div>
        <div class="field"><label>交易号</label><input class="input" id="mfTrade" placeholder="银行流水号/转账凭证号"/></div>
        <div class="row">
          <div class="field"><label>金额</label><input class="input" type="number" id="mfAmount" placeholder="0.00"/></div>
          <div class="field"><label>支付方式</label><select class="select" id="mfMethod"><option>银行转账</option><option>线下汇款</option><option>支票</option></select></div>
        </div>
      `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveMF">确认补录</button>`);
      document.getElementById('saveMF').onclick = () => {
        const orderId = document.getElementById('mfOrder').value.trim();
        const tradeNo = document.getElementById('mfTrade').value.trim();
        const amount = +document.getElementById('mfAmount').value;
        if (!orderId || !tradeNo || !amount) { toast('请填写完整信息', true); return; }
        const ss = Store.get();
        ss.payFlows.unshift({
          id: Store.uid('F'), tradeNo, orderId, amount,
          method: document.getElementById('mfMethod').value, paidAt: Date.now(), source: 'manual'
        });
        const o = ss.orders.find(x => x.id === orderId);
        if (o && o.payStatus === 'unpaid') { o.payStatus = 'paid'; o.paidAt = Date.now(); o.status = 'completed'; o.tradeNo = tradeNo; }
        Store.log('手动补录流水', `${orderId} ¥${amount}`, 'admin');
        Store.set(ss); closeModal(); toast('补录成功'); go('payFlows');
      };
    };
  });

  // ---------- 页面：电子合同记录 ----------
  register('signRecords', () => {
    $crumb.innerHTML = '<b>电子合同记录</b>';
    const s = Store.get();
    $content.innerHTML = `
      <div class="page-head">
        <h1>电子合同记录</h1>
        <div style="font-size:13px;color:#666;margin-top:4px">用户在小程序下单时签署的电子合同记录</div>
      </div>
      <div id="signRecordsView"></div>
    `;

    TableView.mount({
      mountId: 'signRecordsView',
      source: () => Store.get().contracts,
      search: { placeholder: '搜索合同号/订单号/企业名称', fields: (c) => [c.id, c.orderId, c.user] },
      filters: [
        { id: 'sealed', label: '签署状态', options: [{ v: 'true', l: '已签署' }, { v: 'false', l: '未签署' }], predicate: (c, v) => String(!!c.sealed) === v }
      ],
      columns: [
        { th: '合同号' },
        { th: '关联订单' },
        { th: '签署企业' },
        { th: '签署时间' },
        { th: '签署状态' },
        { th: '操作' }
      ],
      row: (c) => `
        <tr>
          <td style="font-family:monospace;font-size:12px">${c.id}</td>
          <td><a href="#" onclick="event.preventDefault()" style="color:#1976d2;text-decoration:none" data-order="${c.orderId}">${c.orderId}</a></td>
          <td>${U.escapeHtml(c.user)}</td>
          <td>${U.fmtDate(c.signedAt)}</td>
          <td>${c.sealed ? '<span class="tag green"><i data-lucide="check-circle" style="width:12px;height:12px;vertical-align:middle"></i> 已签署</span>' : '<span class="tag gray"><i data-lucide="circle" style="width:12px;height:12px;vertical-align:middle"></i> 未签署</span>'}</td>
          <td class="actions">
            <button class="btn sm muted" data-view="${c.id}"><i data-lucide="eye"></i>查看详情</button>
          </td>
        </tr>
      `,
      empty: '<div style="text-align:center;padding:60px 20px;color:#999"><i data-lucide="file-text" style="width:48px;height:48px;opacity:0.3;margin-bottom:12px"></i><br>暂无电子合同记录<br><span style="font-size:12px;margin-top:8px;display:inline-block">用户在小程序下单时签署电子合同后将显示在这里</span></div>',
      afterDraw: (_, root) => {
        // 查看详情按钮
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
          const ct = Store.get().contracts.find(x => x.id === b.dataset.view);
          if (!ct) return;
          const order = Store.get().orders.find(o => o.id === ct.orderId);
          const vipOrder = Store.get().vipOrders.find(o => o.contractId === ct.id);
          const relatedOrder = order || vipOrder;

          openModal('电子合同详情', `
            <div style="max-height:70vh;overflow-y:auto">
              <div style="background:#f8f9fa;padding:14px;border-radius:8px;margin-bottom:16px">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                  <i data-lucide="file-signature" style="width:20px;height:20px;color:#1976d2"></i>
                  <span style="font-size:15px;font-weight:600;color:#333">电子合同信息</span>
                </div>
                <div class="kv"><div class="k">合同编号</div><div class="v" style="font-family:monospace">${ct.id}</div></div>
                <div class="kv"><div class="k">签署企业</div><div class="v">${U.escapeHtml(ct.user)}</div></div>
                <div class="kv"><div class="k">签署时间</div><div class="v">${U.fmtDate(ct.signedAt)}</div></div>
                <div class="kv"><div class="k">签署状态</div><div class="v">${ct.sealed ? '<span class="tag green">已签署</span>' : '<span class="tag gray">未签署</span>'}</div></div>
                ${ct.sealed && ct.sealedAt ? `<div class="kv"><div class="k">签署时间</div><div class="v">${U.fmtDate(ct.sealedAt)}</div></div>` : ''}
              </div>

              ${ct.content ? `
                <div style="background:#f8f9fa;padding:14px;border-radius:8px;margin-bottom:16px">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
                    <div style="display:flex;align-items:center;gap:8px">
                      <i data-lucide="file-text" style="width:20px;height:20px;color:#1976d2"></i>
                      <span style="font-size:15px;font-weight:600;color:#333">合同正文</span>
                    </div>
                    <span style="font-size:11px;color:#666">用户已签署并确认</span>
                  </div>
                  <div style="background:#fff;border:1px solid #e0e0e0;border-radius:6px;padding:16px;max-height:400px;overflow-y:auto">
                    <pre style="white-space:pre-wrap;font-size:12px;color:#333;line-height:1.8;margin:0;font-family:'Courier New',monospace">${U.escapeHtml(ct.content)}</pre>
                  </div>
                  <div style="margin-top:12px;padding:10px;background:#e8f5e9;border-radius:6px;border-left:3px solid #4caf50;font-size:11px;color:#2e7d32">
                    <i data-lucide="check-circle" style="width:14px;height:14px;vertical-align:middle"></i>
                    <strong>电子合同已签署</strong> - 此合同已由用户在小程序端阅读并确认签署，具有法律效力
                  </div>
                </div>
              ` : `
                <div style="background:#fff3cd;padding:12px;border-radius:6px;border-left:4px solid #ffc107;font-size:12px;color:#856404;margin-bottom:16px">
                  <i data-lucide="alert-triangle" style="width:14px;height:14px;vertical-align:middle"></i>
                  合同正文未保存（旧版本数据）
                </div>
              `}

              ${relatedOrder ? `
                <div style="background:#f8f9fa;padding:14px;border-radius:8px;margin-bottom:16px">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                    <i data-lucide="shopping-cart" style="width:20px;height:20px;color:#1976d2"></i>
                    <span style="font-size:15px;font-weight:600;color:#333">关联订单信息</span>
                  </div>
                  <div class="kv"><div class="k">订单号</div><div class="v">${relatedOrder.id}</div></div>
                  ${relatedOrder.refName ? `<div class="kv"><div class="k">订单内容</div><div class="v">${U.escapeHtml(relatedOrder.refName || relatedOrder.planName)}</div></div>` : ''}
                  ${relatedOrder.target ? `<div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(relatedOrder.target)}</div></div>` : ''}
                  <div class="kv"><div class="k">订单金额</div><div class="v">${U.fmtMoney(relatedOrder.amount)}</div></div>
                  ${relatedOrder.createdAt ? `<div class="kv"><div class="k">下单时间</div><div class="v">${U.fmtDate(relatedOrder.createdAt)}</div></div>` : ''}
                </div>
              ` : ''}

              <div style="background:#e3f2fd;padding:12px;border-radius:6px;border-left:4px solid #2196f3;font-size:12px;color:#1565c0">
                <i data-lucide="info" style="width:14px;height:14px;vertical-align:middle"></i>
                <strong>法律效力说明</strong>：本电子合同依据《中华人民共和国电子签名法》签署，与纸质合同具有同等法律效力。
              </div>
            </div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
        });

        // 订单号点击事件
        root.querySelectorAll('[data-order]').forEach(a => a.onclick = () => {
          const orderId = a.dataset.order;
          viewOrder(orderId);
        });
      },
    });
  });

  // ---------- 页面：公告管理 ----------
  register('announcements', () => {
    $crumb.innerHTML = '<b>公告管理</b>';
    $content.innerHTML = `
      <div class="page-head"><h1>公告管理</h1><button class="btn" id="addAnn"><i data-lucide="megaphone"></i>发布公告</button></div>
      <div id="annView"></div>
    `;
    document.getElementById('addAnn').onclick = () => editAnnouncement();
    TableView.mount({
      mountId: 'annView',
      source: () => Store.get().announcements,
      search: { placeholder: '搜索标题/内容', fields: (a) => [a.title, a.content] },
      filters: [{ id: 'status', label: '状态', options: [{ v: 'on', l: '展示中' }, { v: 'off', l: '已下线' }] }],
      columns: [{ th: '标题' }, { th: '内容' }, { th: '发布时间' }, { th: '状态' }, { th: '操作' }],
      row: (a) => `
        <tr>
          <td><b>${U.escapeHtml(a.title)}</b></td>
          <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis">${U.escapeHtml(a.content)}</td>
          <td>${U.fmtDate(a.publishAt)}</td>
          <td>${a.status === 'on' ? '<span class="tag green">展示中</span>' : '<span class="tag gray">已下线</span>'}</td>
          <td class="actions">
            <button class="btn sm muted" data-edit="${a.id}"><i data-lucide="pencil"></i>编辑</button>
            <button class="btn sm ${a.status === 'on' ? 'danger' : 'success'}" data-toggle="${a.id}"><i data-lucide="${a.status === 'on' ? 'eye-off' : 'eye'}"></i>${a.status === 'on' ? '下线' : '发布'}</button>
            <button class="btn sm danger" data-del="${a.id}"><i data-lucide="trash-2"></i>删除</button>
          </td>
        </tr>
      `,
      empty: '暂无公告',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editAnnouncement(b.dataset.edit));
        root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const a = ss.announcements.find(x => x.id === b.dataset.toggle);
          if (a) { a.status = a.status === 'on' ? 'off' : 'on'; Store.log('切换公告状态', a.title, 'admin'); Store.set(ss); toast('已更新'); go('announcements'); }
        });
        root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const id = b.dataset.del;
          const ss = Store.get();
          const a = ss.announcements.find(x => x.id === id);
          if (!a) return;
          openModal('确认删除', `<p>确定要删除公告「${U.escapeHtml(a.title)}」吗？</p>`,
            `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDel">确认删除</button>`);
          document.getElementById('confirmDel').onclick = () => {
            ss.announcements = ss.announcements.filter(x => x.id !== id);
            Store.log('删除公告', a.title, 'admin');
            Store.set(ss); closeModal(); toast('已删除'); go('announcements');
          };
        });
      },
    });
  });

  function editAnnouncement(id) {
    const s = Store.get();
    const a = id ? s.announcements.find(x => x.id === id) : { id: '', title: '', content: '', publishAt: Date.now(), status: 'on' };
    openModal(id ? '编辑公告' : '发布公告', `
      <div class="field"><label>标题</label><input class="input" id="at" value="${U.escapeHtml(a.title)}"/></div>
      <div class="field"><label>内容</label><textarea class="textarea" id="ac">${U.escapeHtml(a.content)}</textarea></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveAnn">保存</button>`);
    document.getElementById('saveAnn').onclick = () => {
      const title = document.getElementById('at').value.trim();
      const content = document.getElementById('ac').value.trim();
      if (!title || !content) { toast('标题和内容必填', true); return; }
      const ss = Store.get();
      if (id) {
        const t = ss.announcements.find(x => x.id === id);
        Object.assign(t, { title, content });
        Store.log('编辑公告', title, 'admin');
      } else {
        ss.announcements.unshift({ id: Store.uid('A'), title, content, publishAt: Date.now(), status: 'on' });
        Store.log('发布公告', title, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  // ---------- 页面：AIC 充值套餐 ----------
  register('vipPlans', () => {
    $crumb.innerHTML = '<b>AIC 充值套餐</b>';
    $content.innerHTML = `
      <div class="page-head"><h1>AIC 充值套餐</h1><button class="btn" id="addPlan"><i data-lucide="plus"></i>新增面额</button></div>
      <div class="card-block" style="margin-bottom:12px">
        <div style="font-size:13px;color:#555;line-height:1.7">
          · 充值面额（1 元 = 10 AIC），用户在小程序"个人中心 → VIP 余额中心 → 充值"选购；<br>
          · AIC 一次性消耗，按底层 token 实际用量结算；<br>
          · 剩余 AIC 可发起退款，由运营审核后原路退回。
        </div>
      </div>
      <div id="vipPlansView"></div>
    `;
    document.getElementById('addPlan').onclick = () => editVipPlan();
    TableView.mount({
      mountId: 'vipPlansView',
      source: () => Store.get().vipPlans || [],
      search: { placeholder: '搜索面额名称/说明', fields: (p) => [p.name, p.desc] },
      filters: [{ id: 'status', label: '状态', options: [{ v: 'on', l: '上架' }, { v: 'off', l: '下架' }] }],
      columns: [{ th: '面额名称' }, { th: '价格' }, { th: '到账 AIC' }, { th: '说明' }, { th: '状态' }, { th: '操作' }],
      row: (p) => `
        <tr>
          <td><b>${U.escapeHtml(p.name)}</b></td>
          <td>${U.fmtMoney(p.amount)}</td>
          <td><span class="tag green">+${p.aic} AIC</span></td>
          <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#888">${U.escapeHtml(p.desc || '')}</td>
          <td>${p.status === 'on' ? '<span class="tag green">上架</span>' : '<span class="tag gray">下架</span>'}</td>
          <td class="actions">
            <button class="btn sm muted" data-edit="${p.id}"><i data-lucide="pencil"></i>编辑</button>
            <button class="btn sm ${p.status === 'on' ? 'muted' : 'success'}" data-toggle="${p.id}"><i data-lucide="${p.status === 'on' ? 'eye-off' : 'eye'}"></i>${p.status === 'on' ? '下架' : '上架'}</button>
            <button class="btn sm danger" data-del="${p.id}"><i data-lucide="trash-2"></i>删除</button>
          </td>
        </tr>
      `,
      empty: '暂无面额',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editVipPlan(b.dataset.edit));
        root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const p = (ss.vipPlans || []).find(x => x.id === b.dataset.toggle);
          if (p) { p.status = p.status === 'on' ? 'off' : 'on'; Store.log('切换面额状态', `${p.name} ${p.status}`, 'admin'); Store.set(ss); toast('已更新'); go('vipPlans'); }
        });
        root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const id = b.dataset.del;
          const ss = Store.get();
          const p = (ss.vipPlans || []).find(x => x.id === id);
          if (!p) return;
          openModal('确认删除', `<p>确定要删除面额「${U.escapeHtml(p.name)}」吗？</p>`,
            `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDelP">确认删除</button>`);
          document.getElementById('confirmDelP').onclick = () => {
            ss.vipPlans = (ss.vipPlans || []).filter(x => x.id !== id);
            Store.log('删除面额', p.name, 'admin');
            Store.set(ss); closeModal(); toast('已删除'); go('vipPlans');
          };
        });
      },
    });
  });

  function editVipPlan(id) {
    const s = Store.get();
    const p = id ? (s.vipPlans || []).find(x => x.id === id) : { id: '', name: '', amount: 100, aic: 100, status: 'on', desc: '' };
    openModal(id ? '编辑面额' : '新增面额', `
      <div class="field"><label>面额名称</label><input class="input" id="pn" value="${U.escapeHtml(p.name)}" placeholder="如：100元AIC"/></div>
      <div class="row">
        <div class="field"><label>支付金额（元）</label><input class="input" type="number" id="pp" value="${p.amount}"/></div>
        <div class="field"><label>到账 AIC</label><input class="input" type="number" id="paic" value="${p.aic}"/></div>
      </div>
      <div class="field"><label>说明</label><textarea class="textarea" id="pds">${U.escapeHtml(p.desc || '')}</textarea></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="savePlan">保存</button>`);
    document.getElementById('savePlan').onclick = () => {
      const name = document.getElementById('pn').value.trim();
      const amount = +document.getElementById('pp').value;
      const aic = +document.getElementById('paic').value;
      if (!name || !amount || !aic) { toast('请填写完整信息', true); return; }
      const ss = Store.get();
      if (!ss.vipPlans) ss.vipPlans = [];
      if (id) {
        const t = ss.vipPlans.find(x => x.id === id);
        Object.assign(t, { name, amount, aic, desc: document.getElementById('pds').value.trim() });
        Store.log('编辑面额', name, 'admin');
      } else {
        ss.vipPlans.push({ id: Store.uid('VP'), name, amount, aic, status: 'on', desc: document.getElementById('pds').value.trim() });
        Store.log('新增面额', name, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  // ---------- 页面：AIC 充值订单 ----------
  register('vipOrders', () => {
    $crumb.innerHTML = '<b>AIC 充值订单</b>';
    const s = Store.get();
    const list = (s.vipOrders || []).filter(o => o.kind !== 'svip');
    const total = list.filter(o => o.payStatus === 'paid').reduce((sum, o) => sum + (o.amount || 0), 0);
    const totalAic = list.filter(o => o.payStatus === 'paid').reduce((sum, o) => sum + (o.aic || o.amount || 0), 0);
    $content.innerHTML = `
      <div class="page-head"><h1>充值订单</h1></div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">AIC 充值订单</div><div class="v">${list.length}</div></div>
        <div class="stat-card"><div class="l">AIC 充值金额</div><div class="v green">${U.fmtMoney(total)}</div></div>
        <div class="stat-card"><div class="l">已发放 AIC</div><div class="v blue">${totalAic.toFixed(1)}</div></div>
      </div>
      <div id="vipOrdersView"></div>
    `;
    TableView.mount({
      mountId: 'vipOrdersView',
      source: () => (Store.get().vipOrders || []).filter(o => o.kind !== 'svip'),
      search: { placeholder: '搜索订单号/用户/项目', fields: (o) => [o.id, o.user, o.planName, o.tradeNo] },
      filters: [
        { id: 'payStatus', label: '支付状态', options: [
          { v: 'paid', l: '已支付' },
          { v: 'pending', l: '待支付' },
        ]},
      ],
      extraToolbar: `<button class="btn ghost" data-tv-export><i data-lucide="download"></i>导出 Excel</button>`,
      columns: [{ th: '订单号' }, { th: '用户' }, { th: '项目' }, { th: '金额' }, { th: '到账' }, { th: '下单时间' }, { th: '状态' }, { th: '操作' }],
      row: (o) => {
        return `
        <tr>
          <td>${o.id}</td>
          <td>${U.escapeHtml(o.user)}</td>
          <td>${U.escapeHtml(o.planName || '-')}</td>
          <td>${U.fmtMoney(o.amount)}</td>
          <td>+${(o.aic || o.amount).toFixed(1)} AIC</td>
          <td>${U.fmtDate(o.createdAt)}</td>
          <td>${o.payStatus === 'paid' ? '<span class="tag green">已支付</span>' : '<span class="tag orange">待支付</span>'}</td>
          <td class="actions"><button class="btn sm muted" data-view="${o.id}">详情</button>${o.invoiceId ? '' : `<button class="btn sm" data-iv="${o.id}">补开发票</button>`}</td>
        </tr>
      `;},
      empty: '未找到符合条件的订单',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const o = (ss.vipOrders || []).find(x => x.id === b.dataset.view);
          if (!o) return;
          openModal('订单详情', `
            <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
            <div class="kv"><div class="k">用户</div><div class="v">${U.escapeHtml(o.user)} (${o.userId})</div></div>
            <div class="kv"><div class="k">项目</div><div class="v">${U.escapeHtml(o.planName || '-')}</div></div>
            <div class="kv"><div class="k">金额</div><div class="v">${U.fmtMoney(o.amount)}</div></div>
            <div class="kv"><div class="k">到账 AIC</div><div class="v">${(o.aic || o.amount).toFixed(1)}</div></div>
            <div class="kv"><div class="k">交易号</div><div class="v">${o.tradeNo || '-'}</div></div>
            <div class="kv"><div class="k">支付方式</div><div class="v">${U.escapeHtml(o.payMethod || '-')}</div></div>
            <div class="kv"><div class="k">下单时间</div><div class="v">${U.fmtDate(o.createdAt)}</div></div>
            <div class="kv"><div class="k">支付时间</div><div class="v">${o.paidAt ? U.fmtDate(o.paidAt) : '-'}</div></div>
            <div class="kv"><div class="k">发票</div><div class="v">${o.invoiceId ? '<span class="tag green">已开具 ' + o.invoiceId + '</span>' : '<span class="tag gray">未开具</span>'}</div></div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
        });
        root.querySelectorAll('[data-iv]').forEach(b => b.onclick = () => { issueVipInvoice(b.dataset.iv); go('vipOrders'); });
        const exp = root.querySelector('[data-tv-export]');
        if (exp) exp.onclick = () => toast('导出功能（演示）');
      },
    });
  });

  function issueVipInvoice(id) {
    const ss = Store.get();
    const o = (ss.vipOrders || []).find(x => x.id === id);
    if (!o) return;
    const profile = ss.invoiceProfiles.find(p => p.userId === o.userId && p.isDefault) || ss.invoiceProfiles.find(p => p.userId === o.userId);
    if (!profile) { toast('该用户尚未添加发票抬头', true); return; }
    const invoiceNo = 'INV' + Date.now();
    const now = Date.now();
    ss.invoices.push({
      id: Store.uid('IV'), no: invoiceNo, orderId: o.id,
      userId: o.userId, user: o.user, title: profile.title, taxNo: profile.taxNo,
      amount: o.amount, issuedAt: now, source: 'aic',
    });
    o.invoiceId = invoiceNo;
    Store.log('补开发票', `${invoiceNo} - ${o.user}`, 'admin');
    Store.set(ss);
    toast('发票已补开');
  }

  // ---------- 页面：AIC 赠送 ----------
  register('aicGrants', () => {
    $crumb.innerHTML = '<b>AIC 赠送</b>';
    const s = Store.get();
    const list = s.aicGrants || [];
    const totalGranted = list.reduce((sum, g) => sum + (g.amount || 0), 0);
    $content.innerHTML = `
      <div class="page-head"><h1>AIC 赠送</h1><button class="btn" id="goUsers"><i data-lucide="gift"></i>去用户管理赠送</button></div>
      <div class="card-block" style="margin-bottom:12px">
        <div style="font-size:13px;color:#555;line-height:1.7">
          · 平台可在"用户管理"页对指定用户赠送 AIC，用于新用户欢迎礼、客诉补偿等场景；<br>
          · 赠送的 AIC <b style="color:#f57c00">不可退费、不涉及发票</b>，消耗时优先核销赠送部分；<br>
          · 此页面仅展示历史赠送流水。
        </div>
      </div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">赠送笔数</div><div class="v">${list.length}</div></div>
        <div class="stat-card"><div class="l">累计赠送 AIC</div><div class="v orange">${totalGranted.toFixed(1)}</div></div>
      </div>
      <div id="aicGrantsView"></div>
    `;
    document.getElementById('goUsers').onclick = () => go('users');
    TableView.mount({
      mountId: 'aicGrantsView',
      source: () => Store.get().aicGrants || [],
      search: { placeholder: '搜索记录号/用户/备注', fields: (g) => [g.id, g.user, g.note, g.operator] },
      columns: [{ th: '记录号' }, { th: '用户' }, { th: '赠送数量' }, { th: '备注' }, { th: '操作人' }, { th: '时间' }],
      row: (g) => `
        <tr>
          <td>${g.id}</td>
          <td>${U.escapeHtml(g.user)}</td>
          <td><span class="tag orange">+${(g.amount || 0).toFixed(1)} AIC</span></td>
          <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#888">${U.escapeHtml(g.note || '-')}</td>
          <td>${U.escapeHtml(g.operator || '-')}</td>
          <td>${U.fmtDate(g.grantedAt)}</td>
        </tr>
      `,
      empty: '暂无赠送记录',
    });
  });

  // ---------- 页面：AIC 消耗统计 ----------
  register('aicConsumptions', () => {
    $crumb.innerHTML = '<b>AIC 消耗统计</b>';
    const s = Store.get();
    const list = s.aicConsumptions || [];
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const todayList = list.filter(c => c.createdAt >= todayStart.getTime());
    const todayAic = todayList.reduce((sum, c) => sum + (c.aicCost || 0), 0);
    const todayTokens = todayList.reduce((sum, c) => sum + (c.tokens || 0), 0);

    // 按用户聚合（用于"每个用户的 AIC 日消耗量 + VIP 余额"）
    const userAgg = {};
    list.forEach(c => {
      if (!userAgg[c.userId]) userAgg[c.userId] = { userId: c.userId, user: c.user, totalAic: 0, totalTokens: 0, todayAic: 0, todayTokens: 0, count: 0 };
      const a = userAgg[c.userId];
      a.totalAic += c.aicCost || 0;
      a.totalTokens += c.tokens || 0;
      a.count += 1;
      if (c.createdAt >= todayStart.getTime()) {
        a.todayAic += c.aicCost || 0;
        a.todayTokens += c.tokens || 0;
      }
    });
    const userRows = Object.values(userAgg).sort((a, b) => b.todayAic - a.todayAic);

    // 按日聚合
    const dayAgg = {};
    list.forEach(c => {
      const d = new Date(c.createdAt); d.setHours(0,0,0,0);
      const k = d.getTime();
      if (!dayAgg[k]) dayAgg[k] = { day: k, aic: 0, tokens: 0, count: 0 };
      dayAgg[k].aic += c.aicCost || 0;
      dayAgg[k].tokens += c.tokens || 0;
      dayAgg[k].count += 1;
    });
    const dayRows = Object.values(dayAgg).sort((a, b) => b.day - a.day).slice(0, 14);

    // 近 14 日趋势数据（按时间正序，补齐没有消耗的日子）
    const trendDays = [];
    const todayZero = new Date(); todayZero.setHours(0,0,0,0);
    for (let i = 13; i >= 0; i--) {
      const t = todayZero.getTime() - i * 86400000;
      const row = dayAgg[t] || { day: t, aic: 0, tokens: 0, count: 0 };
      const d = new Date(t);
      trendDays.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, aic: row.aic, tokens: row.tokens, count: row.count });
    }

    $content.innerHTML = `
      <div class="page-head"><h1>AIC 消耗统计</h1></div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">今日消耗 AIC</div><div class="v orange">${todayAic.toFixed(1)}</div></div>
        <div class="stat-card"><div class="l">今日消耗 token</div><div class="v">${todayTokens.toLocaleString()}</div></div>
        <div class="stat-card"><div class="l">今日调用次数</div><div class="v blue">${todayList.length}</div></div>
        <div class="stat-card"><div class="l">累计调用次数</div><div class="v">${list.length}</div></div>
      </div>

      <div class="card-block" style="margin-bottom:12px">
        <h3>近 14 日 AIC 消耗趋势</h3>
        <div style="position:relative;height:280px">
          <canvas id="aicTrendChart"></canvas>
        </div>
      </div>

      <div class="row">
        <div class="card-block">
          <h3>每用户 AIC 日消耗 + VIP 余额</h3>
          <table class="tbl">
            <thead><tr><th>用户</th><th>VIP 余额</th><th>累计充值</th><th>今日消耗</th><th>累计消耗</th><th>调用</th><th>操作</th></tr></thead>
            <tbody>
              ${userRows.map(r => {
                const u = s.users.find(x => x.id === r.userId) || {};
                const lv = u.vipLevel || 'none';
                const exp = u.vipExpireAt || 0;
                const hasMembership = u.authStatus === 'verified' && !(lv === 'none' || exp <= Date.now());
                const balanceDisplay = hasMembership ? `<span class="tag ${(u.aicBalance || 0) > 0 ? 'green' : 'gray'}">${(u.aicBalance || 0).toFixed(1)} AIC</span>` : '-';
                return `
                  <tr>
                    <td>${U.escapeHtml(r.user || '')}<br><span style="font-size:11px;color:#999">${r.userId}</span></td>
                    <td>${balanceDisplay}</td>
                    <td>${(u.aicTotalRecharged || 0).toFixed(1)}</td>
                    <td><span class="tag orange">${r.todayAic.toFixed(1)} AIC</span><br><span style="font-size:11px;color:#999">${r.todayTokens.toLocaleString()} token</span></td>
                    <td>${r.totalAic.toFixed(1)} AIC</td>
                    <td>${r.count}</td>
                    <td><button class="btn sm muted" data-detail="${r.userId}">明细</button></td>
                  </tr>
                `;
              }).join('') || '<tr class="empty-row"><td colspan="7">暂无消耗记录</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-block">
          <h3>近 14 日总消耗</h3>
          <table class="tbl">
            <thead><tr><th>日期</th><th>AIC</th><th>token</th><th>次数</th></tr></thead>
            <tbody>
              ${dayRows.map(d => `
                <tr>
                  <td>${U.fmtDate(d.day, false)}</td>
                  <td><span class="tag orange">${d.aic.toFixed(1)}</span></td>
                  <td>${d.tokens.toLocaleString()}</td>
                  <td>${d.count}</td>
                </tr>
              `).join('') || '<tr class="empty-row"><td colspan="4">暂无</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card-block" style="margin-top:12px">
        <h3>AIC 消耗明细</h3>
        <div id="aicConsDetailView"></div>
      </div>
    `;
    TableView.mount({
      mountId: 'aicConsDetailView',
      source: () => (Store.get().aicConsumptions || []).slice().sort((a, b) => b.createdAt - a.createdAt),
      search: { placeholder: '搜索用户/项目', fields: (c) => [c.user, c.refName, c.userId] },
      filters: [
        { id: 'refType', label: '类型', options: [
          { v: 'report', l: '报告' },
          { v: 'vas', l: '服务' },
        ]},
      ],
      columns: [{ th: '用户' }, { th: '项目' }, { th: '类型' }, { th: 'token' }, { th: 'AIC' }, { th: '时间' }],
      row: (c) => `
        <tr>
          <td>${U.escapeHtml(c.user || '')}</td>
          <td>${U.escapeHtml(c.refName || '')}</td>
          <td>${c.refType === 'report' ? '<span class="tag green">报告</span>' : '<span class="tag orange">服务</span>'}</td>
          <td>${(c.tokens || 0).toLocaleString()}</td>
          <td><span class="tag orange">-${(c.aicCost || 0).toFixed(1)}</span></td>
          <td>${U.fmtDate(c.createdAt)}</td>
        </tr>
      `,
      empty: '暂无记录',
    });
    // 渲染近 14 日 AIC 消耗趋势图
    const trendCanvas = document.getElementById('aicTrendChart');
    if (trendCanvas && typeof Chart !== 'undefined') {
      if (trendCanvas._chart) trendCanvas._chart.destroy();
      trendCanvas._chart = new Chart(trendCanvas, {
        type: 'bar',
        data: {
          labels: trendDays.map(d => d.label),
          datasets: [
            {
              type: 'bar',
              label: 'AIC 消耗',
              data: trendDays.map(d => Number(d.aic.toFixed(2))),
              backgroundColor: 'rgba(255, 152, 0, 0.75)',
              borderColor: 'rgba(230, 81, 0, 1)',
              borderWidth: 1,
              borderRadius: 4,
              yAxisID: 'y',
            },
            {
              type: 'line',
              label: '调用次数',
              data: trendDays.map(d => d.count),
              borderColor: 'rgba(25, 118, 210, 1)',
              backgroundColor: 'rgba(25, 118, 210, 0.15)',
              tension: 0.3,
              pointRadius: 3,
              pointBackgroundColor: 'rgba(25, 118, 210, 1)',
              yAxisID: 'y1',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top' },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const idx = ctx.dataIndex;
                  const d = trendDays[idx];
                  if (ctx.dataset.label === 'AIC 消耗') return `AIC: ${d.aic.toFixed(1)} · Token: ${d.tokens.toLocaleString()}`;
                  return `调用次数: ${d.count}`;
                },
              },
            },
          },
          scales: {
            y: {
              beginAtZero: true,
              position: 'left',
              title: { display: true, text: 'AIC' },
              grid: { color: 'rgba(0,0,0,0.05)' },
            },
            y1: {
              beginAtZero: true,
              position: 'right',
              title: { display: true, text: '次数' },
              grid: { drawOnChartArea: false },
              ticks: { precision: 0 },
            },
          },
        },
      });
    }

    $content.querySelectorAll('[data-detail]').forEach(b => b.onclick = () => {
      const uid = b.dataset.detail;
      const items = list.filter(c => c.userId === uid).slice(0, 80);
      openModal(`用户消耗明细 - ${userAgg[uid]?.user || uid}`, `
        <table class="tbl">
          <thead><tr><th>项目</th><th>类型</th><th>token</th><th>AIC</th><th>时间</th></tr></thead>
          <tbody>
            ${items.map(c => `
              <tr>
                <td>${U.escapeHtml(c.refName || '')}</td>
                <td>${c.refType === 'report' ? '报告' : '服务'}</td>
                <td>${(c.tokens || 0).toLocaleString()}</td>
                <td>-${(c.aicCost || 0).toFixed(1)} AIC</td>
                <td>${U.fmtDate(c.createdAt)}</td>
              </tr>
            `).join('') || '<tr class="empty-row"><td colspan="5">暂无</td></tr>'}
          </tbody>
        </table>
      `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
    });
  });

  // ---------- 页面：退款申请 ----------
  register('refundRequests', () => {
    $crumb.innerHTML = '<b>退款申请</b>';
    const s = Store.get();
    const list = s.refundRequests || [];
    const pending = list.filter(r => r.status === 'pending');
    const approved = list.filter(r => r.status === 'approved');
    const rejected = list.filter(r => r.status === 'rejected');
    const totalRefunded = approved.reduce((sum, r) => sum + (r.refundedAic || r.requestedAic || 0), 0);

    $content.innerHTML = `
      <div class="page-head"><h1>退款申请</h1></div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">待审核</div><div class="v orange">${pending.length}</div></div>
        <div class="stat-card"><div class="l">已通过</div><div class="v green">${approved.length}</div></div>
        <div class="stat-card"><div class="l">已驳回</div><div class="v">${rejected.length}</div></div>
        <div class="stat-card"><div class="l">已退金额</div><div class="v green">${U.fmtMoney(totalRefunded)}</div></div>
      </div>
      <div class="card-block" style="margin-bottom:12px">
        <div style="font-size:13px;color:#555;line-height:1.7">
          · 用户基于剩余 AIC 余额发起退款（1 AIC = ¥1）；<br>
          · 通过后系统自动扣减用户 AIC 余额并记录退款流水；<br>
          · 已消耗 AIC 不可退款。
        </div>
      </div>
      <div id="refundView"></div>
    `;
    TableView.mount({
      mountId: 'refundView',
      source: () => Store.get().refundRequests || [],
      search: { placeholder: '搜索申请号/用户/原因', fields: (r) => [r.id, r.user, r.userId, r.note] },
      filters: [{ id: 'status', label: '状态', options: [
        { v: 'pending', l: '待审核' },
        { v: 'approved', l: '已退款' },
        { v: 'rejected', l: '已驳回' },
      ]}],
      columns: [{ th: '申请号' }, { th: '用户' }, { th: '申请 AIC' }, { th: '折算金额' }, { th: '申请原因' }, { th: '申请时间' }, { th: '状态' }, { th: '操作' }],
      row: (r) => `
        <tr>
          <td>${r.id}</td>
          <td>${U.escapeHtml(r.user || '')}<br><span style="font-size:11px;color:#999">${r.userId}</span></td>
          <td>${(r.requestedAic || 0).toFixed(1)}</td>
          <td>${U.fmtMoney(r.requestedAic || 0)}</td>
          <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#666">${U.escapeHtml(r.note || '-')}</td>
          <td>${U.fmtDate(r.createdAt)}</td>
          <td>${r.status === 'pending' ? '<span class="tag orange">待审核</span>' : r.status === 'approved' ? '<span class="tag green">已退款</span>' : '<span class="tag red">已驳回</span>'}</td>
          <td class="actions">
            ${r.status === 'pending' ? `
              <button class="btn sm success" data-approve="${r.id}"><i data-lucide="check"></i>通过</button>
              <button class="btn sm danger" data-reject="${r.id}"><i data-lucide="x"></i>驳回</button>
            ` : `<button class="btn sm muted" data-view="${r.id}">详情</button>`}
          </td>
        </tr>
      `,
      empty: '暂无退款申请',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => processRefund(b.dataset.approve, 'approved'));
        root.querySelectorAll('[data-reject]').forEach(b => b.onclick = () => processRefund(b.dataset.reject, 'rejected'));
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
          const r = (Store.get().refundRequests || []).find(x => x.id === b.dataset.view);
          if (!r) return;
          const uNow = (Store.get().users || []).find(x => x.id === r.userId);
          const curBalance = uNow ? (uNow.aicBalance || 0).toFixed(1) : '-';
          const curGift = uNow ? (uNow.aicGiftBalance || 0).toFixed(1) : '-';
          const curRefundable = uNow ? Math.max(0, (uNow.aicBalance || 0) - (uNow.aicGiftBalance || 0)).toFixed(1) : '-';
          openModal('退款详情', `
            <div class="kv"><div class="k">申请号</div><div class="v">${r.id}</div></div>
            <div class="kv"><div class="k">用户</div><div class="v">${U.escapeHtml(r.user)} (${r.userId})</div></div>
            <div class="kv"><div class="k">申请 AIC</div><div class="v">${(r.requestedAic || 0).toFixed(1)}</div></div>
            <div class="kv"><div class="k">折算金额</div><div class="v">${U.fmtMoney(r.requestedAic || 0)}</div></div>
            <div class="kv"><div class="k">申请时余额</div><div class="v">${(r.balanceBefore || 0).toFixed(1)} AIC</div></div>
            <div class="kv"><div class="k">其中赠送（不可退）</div><div class="v">${(r.giftBalanceBefore || 0).toFixed(1)} AIC</div></div>
            ${r.status === 'pending' && uNow ? '<div class="kv" style="background:#fff8e1;padding:6px 8px;border-radius:4px;margin:4px 0"><div class="k" style="font-weight:600">当前余额</div><div class="v" style="font-weight:600">' + curBalance + ' AIC（可退 ' + curRefundable + ' AIC）</div></div>' : ''}
            <div class="kv"><div class="k">用户备注</div><div class="v">${U.escapeHtml(r.note || '-')}</div></div>
            <div class="kv"><div class="k">状态</div><div class="v">${r.status === 'pending' ? '<span class="tag orange">待审核</span>' : r.status === 'approved' ? '<span class="tag green">已退款</span>' : '<span class="tag red">已驳回</span>'}</div></div>
            <div class="kv"><div class="k">处理人</div><div class="v">${U.escapeHtml(r.processedBy || '-')}</div></div>
            <div class="kv"><div class="k">处理时间</div><div class="v">${r.processedAt ? U.fmtDate(r.processedAt) : '-'}</div></div>
            <div class="kv"><div class="k">运营备注</div><div class="v">${U.escapeHtml(r.processNote || '-')}</div></div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
        });
      },
    });
  });

  function processRefund(id, action) {
    const ss = Store.get();
    const r = (ss.refundRequests || []).find(x => x.id === id);
    if (!r || r.status !== 'pending') return;
    const isApprove = action === 'approved';
    const uForRefund = ss.users.find(x => x.id === r.userId);
    const refundableNow = uForRefund ? Math.max(0, (uForRefund.aicBalance || 0) - (uForRefund.aicGiftBalance || 0)) : (r.balanceBefore || 0);
    openModal(isApprove ? '通过退款申请' : '驳回退款申请', `
      <div class="kv"><div class="k">用户</div><div class="v">${U.escapeHtml(r.user)}</div></div>
      <div class="kv"><div class="k">申请退款</div><div class="v">${(r.requestedAic || 0).toFixed(1)} AIC（${U.fmtMoney(r.requestedAic || 0)}）</div></div>
      <div class="kv"><div class="k">当前可退余额</div><div class="v">${refundableNow.toFixed(1)} AIC（已扣除赠送部分）</div></div>
      ${isApprove ? `
        <div class="field"><label>实际退款 AIC（可调整）</label>
          <input class="input" id="rAmt" type="number" min="0.1" step="0.1" max="${refundableNow}" value="${Math.min(r.requestedAic || 0, refundableNow).toFixed(1)}" />
        </div>
      ` : ''}
      <div class="field"><label>${isApprove ? '处理备注' : '驳回原因'}</label>
        <textarea class="textarea" id="rNote" placeholder="${isApprove ? '如：已原路退回' : '如：余额不足、记录有误等'}"></textarea>
      </div>
    `, `
      <button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button>
      <button class="btn ${isApprove ? 'success' : 'danger'}" id="confirmR">确认${isApprove ? '退款' : '驳回'}</button>
    `);
    document.getElementById('confirmR').onclick = () => {
      const ss2 = Store.get();
      const r2 = (ss2.refundRequests || []).find(x => x.id === id);
      if (!r2) { closeModal(); return; }
      const u = ss2.users.find(x => x.id === r2.userId);
      const note = (document.getElementById('rNote').value || '').trim();
      r2.status = action;
      r2.processedAt = Date.now();
      r2.processedBy = 'admin';
      r2.processNote = note;
      if (isApprove) {
        const amt = parseFloat(document.getElementById('rAmt').value) || 0;
        if (amt <= 0) { toast('退款金额无效', true); return; }
        const refundable = u ? Math.max(0, (u.aicBalance || 0) - (u.aicGiftBalance || 0)) : 0;
        if (u && refundable < amt) { toast('可退余额不足（已扣除赠送部分），无法退款', true); return; }
        r2.refundedAic = amt;
        if (u) {
          u.aicBalance = Math.round(((u.aicBalance || 0) - amt) * 10) / 10;
          u.aicTotalRefunded = Math.round(((u.aicTotalRefunded || 0) + amt) * 10) / 10;
        }
        // 同步 currentUser
        if (ss2.currentUser.id === r2.userId) {
          ss2.currentUser.aicBalance = u.aicBalance;
          ss2.currentUser.aicTotalRefunded = u.aicTotalRefunded;
        }
        // 退款流水
        ss2.payFlows.unshift({
          id: Store.uid('F'), tradeNo: 'RF' + Date.now(),
          orderId: r2.id, amount: -amt, method: '原路退回',
          paidAt: Date.now(), source: 'refund',
        });
        Store.log('退款审批通过', `${r2.user} 退款 ${amt.toFixed(1)} AIC`, 'admin');
        toast('已退款');
      } else {
        Store.log('退款驳回', `${r2.user} - ${note}`, 'admin');
        toast('已驳回');
      }
      Store.set(ss2);
      closeModal();
    };
  }

  // ---------- 页面：计费配置 ----------
  register('aicConfig', () => {
    $crumb.innerHTML = '<b>AIC 计费配置</b>';
    const s = Store.get();
    const cfg = s.aicConfig || { tokenRate: 1 };
    const svipPlans = s.svipPlans || [];

    $content.innerHTML = `
      <div class="page-head"><h1>AIC 计费配置</h1></div>
      <div class="card-block" style="margin-bottom:12px">
        <h3>换算率</h3>
        <div class="row">
          <div class="field"><label>每 1000 token = ? AIC</label><input class="input" type="number" step="0.1" id="cfgRate" value="${cfg.tokenRate}"/></div>
          <div class="field"><label>充值面额映射</label><div style="padding:8px 0;color:#666">1 元 = 1 AIC（固定）</div></div>
          <div class="field"><label>&nbsp;</label><button class="btn" id="saveCfg"><i data-lucide="save"></i>保存配置</button></div>
        </div>
      </div>

      <div class="card-block">
        <h3>SVIP 套餐（第三方增值服务订阅）</h3>
        <table class="tbl">
          <thead><tr><th>名称</th><th>价格</th><th>时长（天）</th><th>说明</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            ${svipPlans.map(p => `
              <tr>
                <td><b>${U.escapeHtml(p.name)}</b></td>
                <td>${U.fmtMoney(p.price)}</td>
                <td>${p.duration}</td>
                <td style="color:#888">${U.escapeHtml(p.desc || '')}</td>
                <td>${p.status === 'on' ? '<span class="tag green">上架</span>' : '<span class="tag gray">下架</span>'}</td>
                <td class="actions">
                  <button class="btn sm muted" data-svip="${p.id}"><i data-lucide="pencil"></i>编辑</button>
                  <button class="btn sm ${p.status === 'on' ? 'muted' : 'success'}" data-svtoggle="${p.id}">${p.status === 'on' ? '下架' : '上架'}</button>
                </td>
              </tr>
            `).join('') || '<tr class="empty-row"><td colspan="6">暂无套餐</td></tr>'}
          </tbody>
        </table>
        <div style="margin-top:8px"><button class="btn" id="addSvip"><i data-lucide="plus"></i>新增 SVIP 套餐</button></div>
      </div>
    `;
    document.getElementById('saveCfg').onclick = () => {
      const ss = Store.get();
      ss.aicConfig = ss.aicConfig || {};
      ss.aicConfig.tokenRate = parseFloat(document.getElementById('cfgRate').value) || 1;
      Store.log('修改计费配置', `tokenRate=${ss.aicConfig.tokenRate}`, 'admin');
      Store.set(ss);
      toast('已保存');
    };
    $content.querySelectorAll('[data-svip]').forEach(b => b.onclick = () => editSvipPlan(b.dataset.svip));
    $content.querySelectorAll('[data-svtoggle]').forEach(b => b.onclick = () => {
      const ss = Store.get();
      const p = (ss.svipPlans || []).find(x => x.id === b.dataset.svtoggle);
      if (p) { p.status = p.status === 'on' ? 'off' : 'on'; Store.set(ss); toast('已更新'); }
    });
    document.getElementById('addSvip').onclick = () => editSvipPlan();
  });

  function editSvipPlan(id) {
    const ss = Store.get();
    ss.svipPlans = ss.svipPlans || [];
    const p = id ? ss.svipPlans.find(x => x.id === id) : { id: '', name: '', price: 299, duration: 30, status: 'on', desc: '' };
    openModal(id ? '编辑 SVIP 套餐' : '新增 SVIP 套餐', `
      <div class="field"><label>名称</label><input class="input" id="sn" value="${U.escapeHtml(p.name)}" placeholder="如：SVIP 月卡"/></div>
      <div class="row">
        <div class="field"><label>价格（元）</label><input class="input" type="number" id="sp" value="${p.price}"/></div>
        <div class="field"><label>时长（天）</label><input class="input" type="number" id="sd" value="${p.duration}"/></div>
      </div>
      <div class="field"><label>说明</label><textarea class="textarea" id="sds">${U.escapeHtml(p.desc || '')}</textarea></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveSvip">保存</button>`);
    document.getElementById('saveSvip').onclick = () => {
      const name = document.getElementById('sn').value.trim();
      const price = +document.getElementById('sp').value;
      const duration = +document.getElementById('sd').value;
      if (!name || !price || !duration) { toast('请填写完整', true); return; }
      const ss2 = Store.get();
      ss2.svipPlans = ss2.svipPlans || [];
      if (id) {
        const t = ss2.svipPlans.find(x => x.id === id);
        Object.assign(t, { name, price, duration, desc: document.getElementById('sds').value.trim() });
        Store.log('编辑 SVIP 套餐', name, 'admin');
      } else {
        ss2.svipPlans.push({ id: Store.uid('SVP'), name, price, duration, status: 'on', desc: document.getElementById('sds').value.trim() });
        Store.log('新增 SVIP 套餐', name, 'admin');
      }
      Store.set(ss2); closeModal(); toast('已保存');
    };
  }

  register('opLogs', () => {
    $crumb.innerHTML = '<b>操作日志</b>';
    const s = Store.get();
    const actions = Array.from(new Set((s.opLogs || []).map(l => l.action).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head"><h1>操作日志</h1></div>
      <div id="opLogsView"></div>
    `;
    TableView.mount({
      mountId: 'opLogsView',
      source: () => Store.get().opLogs || [],
      search: { placeholder: '搜索操作/详情/操作人', fields: (l) => [l.id, l.action, l.detail, l.operator] },
      filters: [{ id: 'action', label: '操作类型', options: actions.map(a => ({ v: a, l: a })) }],
      columns: [{ th: '日志ID' }, { th: '操作' }, { th: '详情' }, { th: '操作人' }, { th: '时间' }],
      row: (l) => `
        <tr>
          <td>${l.id}</td>
          <td>${U.escapeHtml(l.action)}</td>
          <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.escapeHtml(l.detail)}</td>
          <td>${U.escapeHtml(l.operator)}</td>
          <td>${U.fmtDate(l.at)}</td>
        </tr>
      `,
      empty: '暂无日志',
    });
  });

  register('businessIntents', () => {
    $crumb.innerHTML = '<b>业务意向管理</b>';
    const s = Store.get();
    const intents = s.businessIntents || [];
    const orgs = Array.from(new Set(intents.map(i => i.orgName).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head">
        <h1>业务意向管理</h1>
        <div style="font-size:13px;color:#666">共 ${intents.length} 条意向信息</div>
      </div>
      <div id="intentsView"></div>
    `;
    TableView.mount({
      mountId: 'intentsView',
      source: () => (Store.get().businessIntents || []).slice().sort((a, b) => {
        const ae = a.expireDate ? new Date(a.expireDate).getTime() : Infinity;
        const be = b.expireDate ? new Date(b.expireDate).getTime() : Infinity;
        return ae - be;
      }),
      search: { placeholder: '搜索企业/合作机构', fields: (i) => [i.company, i.orgName] },
      filters: [
        { id: 'orgName', label: '合作机构', options: orgs.map(o => ({ v: o, l: o })) },
        { id: 'expireBucket', label: '到期时间', options: [
          { v: 'overdue', l: '已过期' },
          { v: 'thisMonth', l: '本月到期' },
          { v: 'next3', l: '未来 3 个月' },
          { v: 'later', l: '3 个月后' },
          { v: 'none', l: '未指定日期' },
        ], predicate: (i, v) => {
          const now = Date.now();
          const t = i.expireDate ? new Date(i.expireDate).getTime() : null;
          if (v === 'none') return !t;
          if (!t) return false;
          const days = (t - now) / 86400000;
          if (v === 'overdue') return days < 0;
          if (v === 'thisMonth') { const d = new Date(t), n = new Date(); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && days >= 0; }
          if (v === 'next3') return days >= 0 && days <= 90;
          if (v === 'later') return days > 90;
          return true;
        }},
      ],
      columns: [{ th: '企业名称' }, { th: '合作机构' }, { th: '资金规模' }, { th: '到期日期' }, { th: '提交时间' }],
      row: (item) => `
        <tr>
          <td>${U.escapeHtml(item.company || '-')}</td>
          <td>${U.escapeHtml(item.orgName || '-')}</td>
          <td>${item.amount > 0 ? '<span class="tag blue">' + (item.amount / 10000).toFixed(2) + ' 万元</span>' : '-'}</td>
          <td>${item.expireDate ? new Date(item.expireDate).toLocaleDateString('zh-CN') : '<span style="color:#bbb">未指定</span>'}</td>
          <td>${U.fmtDate(item.createdAt)}</td>
        </tr>
      `,
      empty: '暂无业务意向信息',
    });
  });

  // ---------- 页面：账号管理 ----------
  register('adminAccounts', () => {
    $crumb.innerHTML = '<b>账号管理</b>';
    const s = Store.get();
    const accounts = s.adminAccounts || [];
    const currentAdmin = s.currentAdmin || {};
    const isSuperAdmin = currentAdmin.roleId === 'role_super_admin' || (currentAdmin.perms && currentAdmin.perms.includes('*'));

    if (!isSuperAdmin) {
      $content.innerHTML = '<div class="card" style="text-align:center;padding:60px;"><i data-lucide="shield-alert" style="width:48px;height:48px;color:#f57c00;margin-bottom:16px;"></i><h3 style="margin:0;color:#666;">无权访问此页面</h3><p style="color:#999;margin-top:8px;">仅超级管理员可管理运营账号</p></div>';
      return;
    }

    $content.innerHTML = `
      <div class="page-head">
        <h1>运营账号管理</h1>
        <button class="btn" id="addAccount"><i data-lucide="user-plus"></i>新增账号</button>
      </div>
      <div class="card-block" style="margin-bottom:12px;background:#e8f5e9;border:1px solid #c8e6c9">
        <div style="font-size:13px;color:#2e7d32;line-height:1.7">
          <i data-lucide="info" style="width:16px;height:16px;vertical-align:middle;"></i>
          <b>权限说明：</b><br>
          · 超级管理员：持有平台全部功能最高权限，无功能限制<br>
          · 普通运营账号：由超级管理员配置精细化权限，仅可访问被授权的功能模块
        </div>
      </div>
      <div id="adminAccountsView"></div>
    `;
    document.getElementById('addAccount').onclick = () => editAdminAccount();
    TableView.mount({
      mountId: 'adminAccountsView',
      source: () => Store.get().adminAccounts || [],
      search: { placeholder: '搜索账号ID/用户名/姓名/电话', fields: (a) => [a.id, a.username, a.realName, a.phone] },
      filters: [
        { id: 'roleId', label: '角色', options: [
          { v: 'role_super_admin', l: '超级管理员' },
          { v: 'role_operator', l: '普通运营' },
        ]},
        { id: 'status', label: '状态', options: [
          { v: 'active', l: '启用' },
          { v: 'inactive', l: '停用' },
        ]},
      ],
      columns: [{ th: '账号ID' }, { th: '用户名' }, { th: '真实姓名' }, { th: '角色' }, { th: '联系电话' }, { th: '状态' }, { th: '创建时间' }, { th: '最近登录' }, { th: '操作' }],
      row: (acc) => `
        <tr>
          <td>${acc.id}</td>
          <td><b>${U.escapeHtml(acc.username)}</b></td>
          <td>${U.escapeHtml(acc.realName)}</td>
          <td>${acc.roleId === 'role_super_admin' ? '<span class="tag red">超级管理员</span>' : '<span class="tag blue">普通运营</span>'}</td>
          <td>${U.escapeHtml(acc.phone || '-')}</td>
          <td>${acc.status === 'active' ? '<span class="tag green">启用</span>' : '<span class="tag gray">停用</span>'}</td>
          <td>${U.fmtDate(acc.createdAt)}</td>
          <td>${acc.lastLoginAt ? U.fmtDate(acc.lastLoginAt) : '-'}</td>
          <td class="actions">
            ${acc.id !== currentAdmin.id ? `
              <button class="btn sm muted" data-edit="${acc.id}"><i data-lucide="pencil"></i>编辑</button>
              ${acc.roleId !== 'role_super_admin' ? `<button class="btn sm" data-perms="${acc.id}"><i data-lucide="key"></i>配置权限</button>` : ''}
              <button class="btn sm ${acc.status === 'active' ? 'danger' : 'success'}" data-toggle="${acc.id}">${acc.status === 'active' ? '停用' : '启用'}</button>
              <button class="btn sm danger" data-del="${acc.id}"><i data-lucide="trash-2"></i>删除</button>
            ` : '<span style="color:#999;">当前账号</span>'}
          </td>
        </tr>
      `,
      empty: '暂无账号',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editAdminAccount(b.dataset.edit));
        root.querySelectorAll('[data-perms]').forEach(b => b.onclick = () => configPermissions(b.dataset.perms));
        root.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const acc = (ss.adminAccounts || []).find(x => x.id === b.dataset.toggle);
          if (acc) {
            acc.status = acc.status === 'active' ? 'inactive' : 'active';
            Store.log('切换账号状态', `${acc.username} ${acc.status}`, currentAdmin.username);
            Store.set(ss);
            toast(acc.status === 'active' ? '已启用' : '已停用');
            go('adminAccounts');
          }
        });
        root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const id = b.dataset.del;
          const ss = Store.get();
          const acc = (ss.adminAccounts || []).find(x => x.id === id);
          if (!acc) return;
          if (acc.roleId === 'role_super_admin') {
            toast('无法删除超级管理员账号', true);
            return;
          }
          openModal('确认删除', `<p>确定要删除账号「${U.escapeHtml(acc.username)}（${U.escapeHtml(acc.realName)}）」吗？此操作不可恢复。</p>`,
            `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDelAcc">确认删除</button>`);
          document.getElementById('confirmDelAcc').onclick = () => {
            ss.adminAccounts = ss.adminAccounts.filter(x => x.id !== id);
            Store.log('删除运营账号', acc.username, currentAdmin.username);
            Store.set(ss);
            closeModal();
            toast('已删除');
            go('adminAccounts');
          };
        });
      },
    });
  });

  function editAdminAccount(id) {
    const s = Store.get();
    const acc = id ? (s.adminAccounts || []).find(x => x.id === id) : {
      id: '', username: '', password: '', realName: '', roleId: 'role_operator',
      status: 'active', phone: '', perms: [], createdAt: Date.now(), lastLoginAt: null
    };
    const isEdit = !!id;
    openModal(isEdit ? '编辑账号' : '新增账号', `
      <div class="field"><label>用户名</label><input class="input" id="accUser" value="${U.escapeHtml(acc.username)}" ${isEdit ? 'disabled' : ''} placeholder="英文字母+数字"/></div>
      ${!isEdit ? `<div class="field"><label>初始密码</label><input class="input" type="password" id="accPwd" placeholder="至少6位"/></div>` : ''}
      <div class="field"><label>真实姓名</label><input class="input" id="accName" value="${U.escapeHtml(acc.realName)}" placeholder="如：张三"/></div>
      <div class="row">
        <div class="field"><label>角色</label><select class="select" id="accRole" ${acc.roleId === 'role_super_admin' ? 'disabled' : ''}>
          <option value="role_super_admin" ${acc.roleId === 'role_super_admin' ? 'selected' : ''}>超级管理员</option>
          <option value="role_operator" ${acc.roleId === 'role_operator' ? 'selected' : ''}>普通运营</option>
        </select></div>
        <div class="field"><label>联系电话</label><input class="input" id="accPhone" value="${U.escapeHtml(acc.phone || '')}" placeholder="如：138****0000"/></div>
      </div>
      ${acc.roleId === 'role_super_admin' ? '<div style="font-size:12px;color:#f57c00;margin-top:-8px;"><i data-lucide="alert-circle" style="width:14px;height:14px;vertical-align:middle;"></i> 超级管理员角色不可修改</div>' : ''}
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveAcc">保存</button>`);

    document.getElementById('saveAcc').onclick = () => {
      const username = isEdit ? acc.username : document.getElementById('accUser').value.trim();
      const password = isEdit ? acc.password : document.getElementById('accPwd').value.trim();
      const realName = document.getElementById('accName').value.trim();
      const roleId = acc.roleId === 'role_super_admin' ? 'role_super_admin' : document.getElementById('accRole').value;
      const phone = document.getElementById('accPhone').value.trim();

      if (!username || !realName) {
        toast('用户名和真实姓名必填', true);
        return;
      }
      if (!isEdit && (!password || password.length < 6)) {
        toast('密码至少6位', true);
        return;
      }

      const ss = Store.get();
      if (!ss.adminAccounts) ss.adminAccounts = [];

      if (isEdit) {
        const t = ss.adminAccounts.find(x => x.id === id);
        Object.assign(t, { realName, roleId, phone });
        Store.log('编辑账号', username, ss.currentAdmin.username);
      } else {
        // 检查用户名重复
        if (ss.adminAccounts.find(x => x.username === username)) {
          toast('用户名已存在', true);
          return;
        }
        ss.adminAccounts.push({
          id: Store.uid('ADMIN'),
          username,
          password,
          realName,
          roleId,
          status: 'active',
          phone,
          perms: roleId === 'role_super_admin' ? ['*'] : [],
          createdAt: Date.now(),
          lastLoginAt: null,
        });
        Store.log('新增账号', username, ss.currentAdmin.username);
      }
      Store.set(ss);
      closeModal();
      toast('已保存');
    };
  }

  function configPermissions(id) {
    const s = Store.get();
    const acc = (s.adminAccounts || []).find(x => x.id === id);
    if (!acc) return;
    if (acc.roleId === 'role_super_admin') {
      toast('超级管理员无需配置权限', true);
      return;
    }

    const allPerms = s.permissions || [];
    const userPerms = acc.perms || [];
    const categories = [...new Set(allPerms.map(p => p.category))];

    openModal(`配置权限 - ${acc.username}（${acc.realName}）`, `
      <div style="max-height:500px;overflow-y:auto;">
        ${categories.map(cat => {
          const permsInCat = allPerms.filter(p => p.category === cat);
          return `
            <div class="card-block" style="margin-bottom:12px;">
              <h4 style="margin:0 0 8px;color:#333;font-size:14px;">
                <input type="checkbox" class="cat-check" data-cat="${U.escapeHtml(cat)}" ${permsInCat.every(p => userPerms.includes(p.id)) ? 'checked' : ''} style="margin-right:8px;"/>
                ${U.escapeHtml(cat)}
              </h4>
              <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
                ${permsInCat.map(p => `
                  <label style="display:flex;align-items:center;font-size:13px;color:#555;">
                    <input type="checkbox" class="perm-check" data-cat="${U.escapeHtml(cat)}" data-perm="${p.id}" ${userPerms.includes(p.id) ? 'checked' : ''} style="margin-right:6px;"/>
                    ${U.escapeHtml(p.name)}
                  </label>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="savePerms">保存权限</button>`);

    // 分类全选/取消全选
    document.querySelectorAll('.cat-check').forEach(cb => {
      cb.addEventListener('change', (e) => {
        const cat = e.target.dataset.cat;
        const checked = e.target.checked;
        document.querySelectorAll(`.perm-check[data-cat="${cat}"]`).forEach(p => p.checked = checked);
      });
    });

    // 单个权限勾选时更新分类checkbox状态
    document.querySelectorAll('.perm-check').forEach(cb => {
      cb.addEventListener('change', (e) => {
        const cat = e.target.dataset.cat;
        const allInCat = document.querySelectorAll(`.perm-check[data-cat="${cat}"]`);
        const checkedCount = [...allInCat].filter(p => p.checked).length;
        const catCheckbox = document.querySelector(`.cat-check[data-cat="${cat}"]`);
        if (catCheckbox) {
          catCheckbox.checked = checkedCount === allInCat.length;
          catCheckbox.indeterminate = checkedCount > 0 && checkedCount < allInCat.length;
        }
      });
    });

    document.getElementById('savePerms').onclick = () => {
      const ss = Store.get();
      const t = ss.adminAccounts.find(x => x.id === id);
      if (t) {
        const selected = [...document.querySelectorAll('.perm-check:checked')].map(cb => cb.dataset.perm);
        t.perms = selected;
        Store.log('配置权限', `${t.username} 共 ${selected.length} 项`, ss.currentAdmin.username);
        Store.set(ss);
        closeModal();
        toast('权限已保存');
      }
    };
  }

  // 启动
  renderMenu();
  updateAdminInfo();
  go('dashboard');

  // 初始化 Lucide 图标（带重试确保 CDN 已加载）
  function initLucide(retries) {
    if (window.lucide) {
      lucide.createIcons();
    } else if (retries > 0) {
      setTimeout(() => initLucide(retries - 1), 200);
    }
  }
  initLucide(10);
})();

