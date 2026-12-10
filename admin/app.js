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
    'reportRecords': 'reportRecords.view',
    'vasServices': 'vasServices.view',
    'vipPlans': 'vipPlans.view',
    'vipOrders': 'vipOrders.view',
    'aicGrants': 'aicGrants.view',
    'aicConsumptions': 'aicConsumptions.view',
    'refundRequests': 'refundRequests.view',
    'aicConfig': 'aicConfig.view',
    'payFlows': 'payFlows.view',
    'invoices': 'invoices.view',
    'signRecords': 'signRecords.view',
    'users': 'users.view',
    'announcements': 'announcements.view',
    'businessIntents': 'businessIntents.view',
    'opLogs': 'opLogs.view',
    'adminAccounts': 'adminAccounts.view',
    'roles': 'roles.view',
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
        <div class="tbl-wrap">
          <table class="tbl">
            <thead><tr>${thead}</tr></thead>
            <tbody data-tv-body></tbody>
          </table>
        </div>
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
      $content.innerHTML = '<div class="card" style="text-align:center;padding:60px;"><i data-lucide="lock" style="width:16px;height:16px;color:#f57c00;margin-bottom:16px;"></i><h3 style="margin:0;color:#666;">无权访问此页面</h3><p style="color:#999;margin-top:8px;">您没有访问此功能模块的权限</p></div>';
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
        ? consumeSlice.map(function(c) { return '<tr><td>' + U.escapeHtml(c.user || '') + '</td><td>' + U.escapeHtml(c.refName || '') + '</td><td><span class="tag orange">-' + (c.aicCost || 0).toFixed(1) + '</span></td><td>' + U.fmtDate(c.createdAt) + '</td></tr>'; }).join('')
        : '<tr class="empty-row"><td colspan="4">暂无消耗记录</td></tr>';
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
      { id: 'reportRecords', ico: 'file-check', label: '报告生成记录', badge: 0 },
      { id: 'vasServices', ico: 'wrench', label: '服务管理', badge: 0 },
    ]},
    { grp: 'VIP 余额（AIC）', items: [
      { id: 'vipPlans', ico: 'wallet', label: 'AIC 充值套餐', badge: 0 },
      { id: 'vipOrders', ico: 'credit-card', label: 'AIC 充值订单', badge: 0 },
      { id: 'aicGrants', ico: 'gift', label: 'AIC 赠送', badge: 0 },
      { id: 'aicConsumptions', ico: 'activity', label: 'AIC 消耗统计', badge: 0 },
      { id: 'refundRequests', ico: 'undo-2', label: '退款管理', badge: 0 },
      { id: 'aicConfig', ico: 'crown', label: 'SVIP管理', badge: 0 },
    ]},
    { grp: '订单与财务', items: [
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
      { id: 'roles', ico: 'key', label: '角色管理', badge: 0 },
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
        <div class="stat-card"><div class="l">待处理退款</div><div class="v ${pendingRefunds ? 'orange' : ''}">${pendingRefunds}</div></div>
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
            <thead><tr><th>用户</th><th>项目</th><th>AIC</th><th>时间</th></tr></thead>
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
      days.push({ ts: t, label: `${d.getMonth() + 1}/${d.getDate()}`, rechargeAmount: 0, rechargeAic: 0, consumeAic: 0 });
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
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'top' } },
          scales: {
            y: { beginAtZero: true, position: 'left', title: { display: true, text: 'AIC' }, grid: { color: 'rgba(0,0,0,0.05)' } },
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
    const expireDate = u.svipExpireAt ? new Date(u.svipExpireAt).toISOString().slice(0, 10) : '';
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

  // ---------- 页面：报告生成记录 ----------
  register('reportRecords', () => {
    $crumb.innerHTML = '<b>报告生成记录</b>';
    $content.innerHTML = `
      <div class="page-head"><h1>报告生成记录</h1></div>
      <div id="reportRecView"></div>
    `;

    TableView.mount({
      mountId: 'reportRecView',
      source: () => (Store.get().generatedReports || []),
      search: { placeholder: '搜索用户/报告名称/分析对象', fields: (r) => {
        const s = Store.get();
        const u = s.users.find(x => x.id === r.userId);
        return [u ? u.realName || u.phone : '', r.title, r.target];
      }},
      columns: [
        { th: '用户名称' }, { th: '报告名称' }, { th: '分析对象' }, { th: '生成时间' }, { th: '操作' },
      ],
      row: (r) => {
        const s = Store.get();
        const u = s.users.find(x => x.id === r.userId);
        return `
        <tr>
          <td>${U.escapeHtml(u ? (u.realName || u.phone) : '-')}</td>
          <td><b>${U.escapeHtml(r.title)}</b></td>
          <td>${U.escapeHtml(r.target || '-')}</td>
          <td>${U.fmtDate(r.generatedAt)}</td>
          <td><button class="btn sm" data-view-report="${r.id}">查看详情</button></td>
        </tr>
      `;},
      empty: '暂无报告生成记录',
      afterDraw: () => {
        document.querySelectorAll('[data-view-report]').forEach(btn => {
          btn.onclick = () => {
            const s = Store.get();
            const r = s.generatedReports.find(x => x.id === btn.dataset.viewReport);
            if (!r) return;
            const u = s.users.find(x => x.id === r.userId);
            openModal('报告详情', `
              <div class="kv"><div class="k">报告名称</div><div class="v">${U.escapeHtml(r.title)}</div></div>
              <div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(r.target || '-')}</div></div>
              <div class="kv"><div class="k">所属用户</div><div class="v">${U.escapeHtml(u ? (u.realName || u.phone) : '-')}</div></div>
              <div class="kv"><div class="k">报告摘要</div><div class="v">${U.escapeHtml(r.summary || '-')}</div></div>
              <div class="kv"><div class="k">生成时间</div><div class="v">${U.fmtDate(r.generatedAt)}</div></div>
              <div class="kv"><div class="k">生成方式</div><div class="v">${U.escapeHtml(r.generatedBy || '-')}</div></div>
            `);
          };
        });
      },
    });
  });

  // ---------- 页面：服务管理 ----------
  register('vasServices', () => {
    $crumb.innerHTML = '<b>服务管理</b>';
    const s = Store.get();
    const vendors = Array.from(new Set(s.vasServices.map(v => v.vendor).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head"><h1>服务管理</h1><button class="btn" id="addVas"><i data-lucide="plus"></i>新增服务</button></div>
      <div class="card-block" style="margin-bottom:12px;background:#fbf6ec;border:1px solid #d7ccc8">
        <div style="display:flex;gap:8px;align-items:center;color:#5d4037;font-size:13px"><i data-lucide="crown"></i> 服务已全面接入 SVIP 会员权益，用户升级 SVIP 后可无限免费订购。</div>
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
          root.querySelectorAll('[data-approve]').forEach(b => b.onclick = () => {
            const rid = b.dataset.approve;
            const ss = Store.get();
            const req = ss.invoiceRequests.find(x => x.id === rid);
            if (!req) return;
            const mockEmail = 'finance@' + (req.title || 'company').replace(/[（）()]/g, '').substring(0, 6) + '.com';
            const autoNo = 'INV' + Date.now();
            openModal('开具发票', `
              <div class="kv"><div class="k">申请编号</div><div class="v">${req.id}</div></div>
              <div class="kv"><div class="k">开票抬头</div><div class="v">${U.escapeHtml(req.title)}</div></div>
              <div class="kv"><div class="k">开票金额</div><div class="v">${U.fmtMoney(req.amount)}</div></div>
              <div class="field" style="margin-top:12px"><label>发票编号</label><input class="input" id="apInvNo" value="${autoNo}"/></div>
              <div class="field"><label>上传发票文件</label><input type="file" class="input" id="apInvFile" accept=".pdf,.jpg,.png,.ofd" style="padding:8px"/></div>
              <div style="font-size:11px;color:#999;margin:-4px 0 8px">支持 PDF、OFD、JPG、PNG 格式</div>
              <div class="field"><label>发送到邮箱</label><input class="input" id="apInvEmail" placeholder="请输入用户邮箱" value="${mockEmail}"/></div>
            `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="confirmApprove">确认开票并发送</button>`);
            document.getElementById('confirmApprove').onclick = () => {
              const invNo = document.getElementById('apInvNo').value.trim();
              const fileInput = document.getElementById('apInvFile');
              const email = document.getElementById('apInvEmail').value.trim();
              const fileName = fileInput.files && fileInput.files[0] ? fileInput.files[0].name : '';
              if (!invNo) { toast('请输入发票编号', true); return; }
              if (!fileName) { toast('请选择发票文件', true); return; }
              if (!email) { toast('请输入邮箱地址', true); return; }
              const s2 = Store.get();
              const r2 = s2.invoiceRequests.find(x => x.id === rid);
              if (r2) {
                r2.status = 'approved';
                s2.invoices.push({
                  id: Store.uid('IV'), no: invNo, orderId: r2.orderId,
                  userId: r2.userId, user: r2.user, title: r2.title, taxNo: r2.taxNo,
                  amount: r2.amount, issuedAt: Date.now(), source: 'manual',
                  invoiceFile: fileName, recipientEmail: email,
                });
                const o = s2.orders.find(x => x.id === r2.orderId);
                if (o) o.invoiceId = invNo;
                Store.log('开具发票', `${invNo} - ${r2.title} - 已发送至 ${email}`, 'admin');
                Store.set(s2);
              }
              closeModal(); toast('发票已开具，已发送至 ' + email);
            };
          });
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
        columns: [{ th: '发票号' }, { th: '订单号' }, { th: '用户' }, { th: '抬头' }, { th: '金额' }, { th: '开票时间' }, { th: '发票文件' }, { th: '操作' }],
        row: (i) => `
          <tr>
            <td>${i.no}</td>
            <td>${i.orderId}</td>
            <td>${U.escapeHtml(i.user)}</td>
            <td>${U.escapeHtml(i.title)}</td>
            <td>${U.fmtMoney(i.amount)}</td>
            <td>${U.fmtDate(i.issuedAt)}</td>
            <td>${i.invoiceFile ? '<span class="tag green">' + U.escapeHtml(i.invoiceFile) + '</span>' : '<span class="tag gray">未上传</span>'}</td>
            <td class="actions">${i.invoiceFile ? '<button class="btn sm muted" data-reup="' + i.id + '">重新上传</button>' : '<button class="btn sm" data-upload="' + i.id + '">上传发票</button>'}</td>
          </tr>
        `,
        empty: '暂无开票记录',
        afterDraw: (_, root) => {
          root.querySelectorAll('[data-upload], [data-reup]').forEach(b => {
            b.onclick = () => {
              const invId = b.dataset.upload || b.dataset.reup;
              const isReup = !!b.dataset.reup;
              const inv = Store.get().invoices.find(x => x.id === invId) || {};
              const mockEmail = 'finance@' + (inv.title || 'company').replace(/[（）()]/g, '').substring(0, 6) + '.com';
              openModal(isReup ? '重新上传发票' : '上传发票', `
                <div class="field"><label>选择发票文件</label>
                  <input type="file" class="input" id="invFileInput" accept=".pdf,.jpg,.png,.ofd" style="padding:8px"/>
                </div>
                <div style="font-size:11px;color:#999;margin:-4px 0 8px">支持 PDF、OFD、JPG、PNG 格式</div>
                <div class="field"><label>发送到邮箱</label>
                  <input class="input" id="invEmail" placeholder="请输入用户邮箱" value="${isReup ? (inv.recipientEmail || mockEmail) : mockEmail}"/>
                </div>
                <div style="font-size:11px;color:#999;margin:-4px 0 8px">上传后将自动发送发票到该邮箱</div>
              `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveInvFile">上传并发送</button>`);
              document.getElementById('saveInvFile').onclick = () => {
                const fileInput = document.getElementById('invFileInput');
                const email = document.getElementById('invEmail').value.trim();
                const fileName = fileInput.files && fileInput.files[0] ? fileInput.files[0].name : '';
                if (!fileName) { toast('请选择发票文件', true); return; }
                if (!email) { toast('请输入邮箱地址', true); return; }
                const ss = Store.get();
                const inv2 = ss.invoices.find(x => x.id === invId);
                if (inv2) { inv2.invoiceFile = fileName; inv2.recipientEmail = email; Store.set(ss); closeModal(); toast('发票已上传，已发送至 ' + email); }
              };
            };
          });
        },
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

  // ---------- 页面:用户管理 ----------
  register('users', () => {
    $crumb.innerHTML = '<b>用户管理</b>';
    const s = Store.get();
    const now = Date.now();
    const canAicGrant = hasPermission('users.view');
    const vipBadge = (u) => {
      const isSvip = u.svipExpireAt && u.svipExpireAt > Date.now();
      const isVip = u.vipLevel === 'vip';
      if (isSvip) return `<span class="tag" style="background:linear-gradient(135deg,#D4AF37,#F4E4C1);color:#1A0F2E">SVIP</span><br><span style="font-size:11px;color:#999">至 ${U.fmtDate(u.svipExpireAt, false)}</span>`;
      if (isVip) return '<span class="tag green">VIP</span>';
      return '<span class="tag gray">普通用户</span>';
    };
    const fmtYuan = (aic) => {
      const y = (aic || 0) / 10;
      return Number.isInteger(y) ? y : y.toFixed(1);
    };
    const aicDisplay = (u) => {
      const isMember = u.authStatus === 'verified' && (u.vipLevel === 'vip' || (u.svipExpireAt && u.svipExpireAt > Date.now()));
      if (!isMember) return '-';
      return `${(u.aicBalance || 0)} AIC（${fmtYuan(u.aicBalance || 0)} 元）${(u.aicGiftBalance || 0) > 0 ? '<br><span style="font-size:11px;color:#f57c00">含赠送 ' + (u.aicGiftBalance || 0) + ' AIC</span>' : ''}`;
    };
    const thresholdText = (u) => {
      if ((u.aicThresholdMode || 'amount') === 'percent') {
        const pct = Math.max(0, Math.min(100, Number(u.aicThresholdPercent) || 0));
        if (pct <= 0) return '不限制';
        return `${pct}%（保留 ${Store.thresholdReserveAic(u)} AIC）`;
      }
      const amt = Number(u.aicThreshold) || 0;
      return amt > 0 ? `${amt * 10} AIC（${amt} 元）` : '不限制';
    };
    const hasOp = canAicGrant;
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
        ]},
        { id: 'vipTier', label: '会员等级', options: [
          { v: 'svip', l: 'SVIP' },
          { v: 'vip', l: 'VIP' },
          { v: 'none', l: '普通用户' },
        ], predicate: (u, v) => {
          const isSvip = u.svipExpireAt && u.svipExpireAt > Date.now();
          const isVip = u.vipLevel === 'vip';
          if (v === 'svip') return isSvip;
          if (v === 'vip') return isVip && !isSvip;
          return !isVip && !isSvip;
        }},
      ],
      columns: [
        { th: '用户ID' }, { th: '企业名称' }, { th: '手机号' }, { th: '认证状态' },
        { th: '会员等级' }, { th: 'AIC 余额' }, { th: 'AIC阈值' }, { th: '注册时间' },
        ...(hasOp ? [{ th: '操作' }] : []),
      ],
      row: (u) => `
        <tr>
          <td>${u.id}</td>
          <td>${U.escapeHtml(u.company)}</td>
          <td>${U.escapeHtml(u.phone)}</td>
          <td><span class="tag green">已认证</span></td>
          <td>${vipBadge(u)}</td>
          <td>${aicDisplay(u)}</td>
          <td>${thresholdText(u)}</td>
          <td>${U.fmtDate(u.registerAt)}</td>
          ${canAicGrant ? `<td class="actions">
            <button class="btn sm muted" data-view="${u.id}"><i data-lucide="eye"></i>查看</button>
            <button class="btn sm" data-gift="${u.id}"><i data-lucide="gift"></i>赠送 AIC</button>
            <button class="btn sm" data-threshold="${u.id}"><i data-lucide="sliders-horizontal"></i>阈值</button>
          </td>` : '<td class="actions"><button class="btn sm muted" data-view="${u.id}"><i data-lucide="eye"></i>查看</button></td>'}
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
            <div class="kv"><div class="k">认证状态</div><div class="v"><span class="tag green">已认证</span></div></div>
            ${hasMembership ? `
            <div class="kv"><div class="k">会员等级</div><div class="v">${lv === 'svip' ? 'SVIP' : 'VIP'}</div></div>
            ${u.svipExpireAt && u.svipExpireAt > Date.now() ? `<div class="kv"><div class="k">SVIP到期</div><div class="v">${U.fmtDate(u.svipExpireAt, false)}</div></div>` : ''}
            <div class="kv"><div class="k">AIC 余额</div><div class="v">${(u.aicBalance || 0)} AIC（${fmtYuan(u.aicBalance || 0)} 元）</div></div>
            <div class="kv"><div class="k">AIC 消耗阈值</div><div class="v">${thresholdText(u)}</div></div>
            <div class="kv"><div class="k">其中赠送（不可退）</div><div class="v">${(u.aicGiftBalance || 0).toFixed(1)}</div></div>
            <div class="kv"><div class="k">累计赠送</div><div class="v">${(u.aicTotalGranted || 0).toFixed(1)}</div></div>
            ${u.aicMaxBalance > 0 ? `<div class="kv"><div class="k">AIC 余额上限</div><div class="v">${Number(u.aicMaxBalance).toLocaleString()} AIC</div></div>` : ''}
            ` : ''}
            <div class="kv"><div class="k">注册时间</div><div class="v">${U.fmtDate(u.registerAt)}</div></div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
        });
        if (canAicGrant) {
          root.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => grantAic(b.dataset.gift));
          root.querySelectorAll('[data-threshold]').forEach(b => b.onclick = () => setAicThreshold(b.dataset.threshold));
        }
      },
    });
  });

  // 手动调整用户会员（无需走充值流程，运营特批）
  function adjustUserVip(id) {
    const s = Store.get();
    const u = s.users.find(x => x.id === id);
    if (!u) return;
    const expireDate = u.svipExpireAt ? new Date(u.svipExpireAt).toISOString().slice(0, 10) : '';
    openModal('会员调整 - ' + (u.company || ''), `
      <div class="field"><label>当前等级</label><div style="padding:6px 0;color:#666">${u.svipExpireAt && u.svipExpireAt > Date.now() ? 'SVIP（至 ' + U.fmtDate(u.svipExpireAt, false) + '）' : u.vipLevel === 'vip' ? 'VIP（永久有效）' : '普通用户'}</div></div>
      <div class="field"><label>调整为</label><select class="select" id="adjLv">
        <option value="none" ${(!u.vipLevel || u.vipLevel === 'none') ? 'selected' : ''}>普通用户</option>
        <option value="vip" ${u.vipLevel === 'vip' && !(u.svipExpireAt && u.svipExpireAt > Date.now()) ? 'selected' : ''}>VIP（永久有效）</option>
        <option value="svip" ${u.vipLevel === 'vip' && u.svipExpireAt && u.svipExpireAt > Date.now() ? 'selected' : ''}>SVIP（需先有VIP）</option>
      </select></div>
      <div class="field"><label>SVIP有效期至</label><input class="input" type="date" id="adjExp" value="${expireDate}"/><div style="font-size:11px;color:#999;margin-top:4px">仅SVIP需要设置有效期，VIP为永久有效</div></div>
      <div class="field"><label>备注（可选）</label><input class="input" id="adjNote" placeholder="赠送/补发/特批等"/></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveAdj">保存</button>`);
    document.getElementById('saveAdj').onclick = () => {
      const lv = document.getElementById('adjLv').value;
      const ed = document.getElementById('adjExp').value;
      const note = document.getElementById('adjNote').value.trim();
      const ss = Store.get();
      const t = ss.users.find(x => x.id === id);
      if (t) {
        t.vipLevel = lv === 'none' ? 'none' : 'vip';
        t.svipExpireAt = lv === 'svip' ? (ed ? new Date(ed + 'T23:59:59').getTime() : 0) : 0;
        if (t.id === ss.currentUser.id) {
          ss.currentUser.vipLevel = t.vipLevel;
          ss.currentUser.svipExpireAt = t.svipExpireAt;
        }
        Store.log('会员调整', `${t.company} → ${lv}${note ? '（' + note + '）' : ''}`, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  // 设置用户 AIC 消耗最低保留阈值（支持按金额 / 按百分比，两种配置并存）
  function setAicThreshold(id) {
    const s = Store.get();
    const u = s.users.find(x => x.id === id);
    if (!u) return;
    const balanceYuan = ((u.aicBalance || 0) / 10).toFixed(2);
    const mode = u.aicThresholdMode === 'percent' ? 'percent' : 'amount';
    const amount = Number(u.aicThreshold) || 0;
    const percent = Number(u.aicThresholdPercent) || 0;
    openModal('设置 AIC 阈值 - ' + (u.company || ''), `
      <div class="field"><label>当前余额</label><div style="padding:6px 0;color:#666">${balanceYuan} 元（${(u.aicBalance || 0).toFixed(1)} AIC）</div></div>
      <div class="field" style="margin-bottom:12px">
        <label>阈值方式</label>
        <div class="tabs" id="thModeTabs" style="margin-bottom:0">
          <div class="t ${mode === 'amount' ? 'active' : ''}" data-mode="amount">按金额</div>
          <div class="t ${mode === 'percent' ? 'active' : ''}" data-mode="percent">按百分比</div>
        </div>
      </div>
      <div class="field" data-pane="amount" style="display:${mode === 'amount' ? 'block' : 'none'}">
        <label>最低保留阈值（元）</label>
        <input class="input" type="number" min="0" step="0.01" id="thVal" value="${amount > 0 ? amount : ''}" placeholder="如：50（0 表示不限制）"/>
        <div style="font-size:12px;color:#999;margin-top:4px">用户消耗 AIC 后余额（元）不得低于该阈值；设为 0 表示不限制</div>
      </div>
      <div class="field" data-pane="percent" style="display:${mode === 'percent' ? 'block' : 'none'}">
        <label>最低保留比例（%）</label>
        <input class="input" type="number" min="0" max="100" step="0.01" id="thPctVal" value="${percent > 0 ? percent : ''}" placeholder="如：20（0 表示不限制）"/>
        <div style="font-size:12px;color:#999;margin-top:4px">用户消耗 AIC 后余额不得低于当前余额的该比例；设为 0 表示不限制</div>
      </div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveThreshold">保存</button>`);
    let selectedMode = mode;
    const $tabs = document.getElementById('thModeTabs');
    $tabs.addEventListener('click', (e) => {
      const t = e.target.closest('.t');
      if (!t) return;
      selectedMode = t.dataset.mode;
      $tabs.querySelectorAll('.t').forEach(x => x.classList.toggle('active', x === t));
      document.querySelectorAll('#modalB [data-pane]').forEach(p => {
        p.style.display = p.dataset.pane === selectedMode ? 'block' : 'none';
      });
    });
    document.getElementById('saveThreshold').onclick = () => {
      const amtVal = parseFloat(document.getElementById('thVal').value);
      const newAmount = isNaN(amtVal) || amtVal < 0 ? 0 : Math.round(amtVal * 100) / 100;
      const pctVal = parseFloat(document.getElementById('thPctVal').value);
      const newPercent = isNaN(pctVal) || pctVal < 0 ? 0 : Math.min(100, Math.round(pctVal * 100) / 100);
      const ss = Store.get();
      const t = ss.users.find(x => x.id === id);
      if (t) {
        t.aicThreshold = newAmount;
        t.aicThresholdPercent = newPercent;
        t.aicThresholdMode = selectedMode;
        if (t.id === ss.currentUser.id) {
          ss.currentUser.aicThreshold = newAmount;
          ss.currentUser.aicThresholdPercent = newPercent;
          ss.currentUser.aicThresholdMode = selectedMode;
        }
        const summary = selectedMode === 'percent'
          ? (newPercent > 0 ? `保留比例 ${newPercent}%（${Store.thresholdReserveAic(t)} AIC）` : '不限制')
          : `阈值 ${newAmount > 0 ? newAmount + ' 元' : '不限制'}`;
        Store.log('设置AIC阈值', `${t.company} ${summary}`, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存，按' + (selectedMode === 'percent' ? '百分比' : '金额') + '生效');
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
        const cap = Number(t.aicMaxBalance) || 0;
        if (cap > 0 && (t.aicBalance || 0) + amount > cap) {
          toast('超出该用户 AIC 余额上限（' + cap.toLocaleString() + ' AIC）', true);
          return;
        }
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

	  // AIC 赠送页面的赠送弹窗（可选择用户）
	  function grantAicSelect() {
	    const s = Store.get();
	    const eligibleUsers = s.users.filter(u => u.authStatus === 'verified');
	    if (eligibleUsers.length === 0) { toast('暂无可赠送的用户', true); return; }
	    const userOptions = eligibleUsers.map(u =>
	      `<option value="${u.id}">${U.escapeHtml(u.company)} (${u.id}) - ${(u.aicBalance || 0).toFixed(1)} AIC</option>`
	    ).join('');
	    openModal('赠送 AIC', `
	      <div class="field"><label>选择用户</label><select class="input" id="gUser">${userOptions}</select></div>
	      <div class="field"><label>赠送数量（AIC）</label><input class="input" type="number" min="1" step="1" id="gAmt" placeholder="如：500"/></div>
	      <div class="field"><label>备注（可选）</label><input class="input" id="gNote" placeholder="如：新用户欢迎礼、客诉补偿等"/></div>
	      <div style="font-size:12px;color:#f57c00;margin-top:4px"><i data-lucide="info" style="width:16px;height:16px;vertical-align:middle"></i> 赠送的 AIC 不可退费，不涉及发票</div>
	    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveGrant">确认赠送</button>`);
	    document.getElementById('saveGrant').onclick = () => {
	      const userId = document.getElementById('gUser').value;
	      const amount = parseFloat(document.getElementById('gAmt').value);
	      const note = document.getElementById('gNote').value.trim();
	      if (!userId) { toast('请选择用户', true); return; }
	      if (!amount || amount <= 0) { toast('请输入有效的赠送数量', true); return; }
	      const ss = Store.get();
	      const t = ss.users.find(x => x.id === userId);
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
	      go('aicGrants');
	    };
	  }

  // ---------- 页面：支付流水 ----------
  register('payFlows', () => {
    $crumb.innerHTML = '<b>支付流水</b>';
    const s = Store.get();
    const methods = Array.from(new Set(s.payFlows.map(f => f.method).filter(Boolean)));
    $content.innerHTML = `
      <div class="page-head"><h1>支付流水</h1></div>
      <div id="payFlowsView"></div>
    `;
    TableView.mount({
      mountId: 'payFlowsView',
      source: () => Store.get().payFlows,
      search: { placeholder: '搜索流水ID/订单号', fields: (f) => [f.id, f.orderId] },
      filters: [
        { id: 'method', label: '支付方式', options: methods.map(m => ({ v: m, l: m })) },
      ],
      columns: [{ th: '流水ID' }, { th: '订单号' }, { th: '金额' }, { th: '支付方式' }, { th: '支付时间' }],
      row: (f) => `
        <tr>
          <td>${f.id}</td>
          <td>${f.orderId}</td>
          <td>${U.fmtMoney(f.amount)}</td>
          <td>${U.escapeHtml(f.method)}</td>
          <td>${U.fmtDate(f.paidAt)}</td>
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
          <td>${c.sealed ? '<span class="tag green"><i data-lucide="check-circle" style="width:16px;height:16px;vertical-align:middle"></i> 已签署</span>' : '<span class="tag gray"><i data-lucide="circle" style="width:16px;height:16px;vertical-align:middle"></i> 未签署</span>'}</td>
          <td class="actions">
            <button class="btn sm muted" data-view="${c.id}"><i data-lucide="eye"></i>查看详情</button>
          </td>
        </tr>
      `,
      empty: '<div style="text-align:center;padding:60px 20px;color:#999"><i data-lucide="file-text" style="width:16px;height:16px;opacity:0.3;margin-bottom:12px"></i><br>暂无电子合同记录<br><span style="font-size:12px;margin-top:8px;display:inline-block">用户在小程序下单时签署电子合同后将显示在这里</span></div>',
      afterDraw: (_, root) => {
        // 查看详情按钮
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
          const ct = Store.get().contracts.find(x => x.id === b.dataset.view);
          if (!ct) return;
          const relatedOrder = Store.get().vipOrders.find(o => o.contractId === ct.id);

          openModal('电子合同详情', `
            <div style="max-height:70vh;overflow-y:auto">
              <div style="background:#f8f9fa;padding:14px;border-radius:8px;margin-bottom:16px">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                  <i data-lucide="file-signature" style="width:16px;height:16px;color:#1976d2"></i>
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
                      <i data-lucide="file-text" style="width:16px;height:16px;color:#1976d2"></i>
                      <span style="font-size:15px;font-weight:600;color:#333">合同正文</span>
                    </div>
                    <span style="font-size:11px;color:#666">用户已签署并确认</span>
                  </div>
                  <div style="background:#fff;border:1px solid #e0e0e0;border-radius:6px;padding:16px;max-height:400px;overflow-y:auto">
                    <pre style="white-space:pre-wrap;font-size:12px;color:#333;line-height:1.8;margin:0;font-family:'Courier New',monospace">${U.escapeHtml(ct.content)}</pre>
                  </div>
                  <div style="margin-top:12px;padding:10px;background:#e8f5e9;border-radius:6px;border-left:3px solid #4caf50;font-size:11px;color:#2e7d32">
                    <i data-lucide="check-circle" style="width:16px;height:16px;vertical-align:middle"></i>
                    <strong>电子合同已签署</strong> - 此合同已由用户在小程序端阅读并确认签署，具有法律效力
                  </div>
                </div>
              ` : `
                <div style="background:#fff3cd;padding:12px;border-radius:6px;border-left:4px solid #ffc107;font-size:12px;color:#856404;margin-bottom:16px">
                  <i data-lucide="alert-triangle" style="width:16px;height:16px;vertical-align:middle"></i>
                  合同正文未保存（旧版本数据）
                </div>
              `}

              ${relatedOrder ? `
                <div style="background:#f8f9fa;padding:14px;border-radius:8px;margin-bottom:16px">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
                    <i data-lucide="shopping-cart" style="width:16px;height:16px;color:#1976d2"></i>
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
                <i data-lucide="info" style="width:16px;height:16px;vertical-align:middle"></i>
                <strong>法律效力说明</strong>：本电子合同依据《中华人民共和国电子签名法》签署，与纸质合同具有同等法律效力。
              </div>
            </div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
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
      search: { placeholder: '搜索内容', fields: (a) => [a.content] },
      columns: [{ th: '内容' }, { th: '发布时间' }, { th: '操作' }],
      row: (a) => `
        <tr>
          <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis">${U.escapeHtml(a.content)}</td>
          <td>${U.fmtDate(a.publishAt)}</td>
          <td class="actions">
            <button class="btn sm muted" data-edit="${a.id}"><i data-lucide="pencil"></i>编辑</button>
            <button class="btn sm danger" data-del="${a.id}"><i data-lucide="trash-2"></i>删除</button>
          </td>
        </tr>
      `,
      empty: '暂无公告',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editAnnouncement(b.dataset.edit));
        root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const id = b.dataset.del;
          const ss = Store.get();
          const a = ss.announcements.find(x => x.id === id);
          if (!a) return;
          openModal('确认删除', `<p>确定要删除该公告吗？</p>`,
            `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDel">确认删除</button>`);
          document.getElementById('confirmDel').onclick = () => {
            ss.announcements = ss.announcements.filter(x => x.id !== id);
            Store.log('删除公告', a.content.slice(0, 30), 'admin');
            Store.set(ss); closeModal(); toast('已删除'); go('announcements');
          };
        });
      },
    });
  });

  function editAnnouncement(id) {
    const s = Store.get();
    const a = id ? s.announcements.find(x => x.id === id) : { id: '', content: '', publishAt: Date.now(), status: 'on' };
    openModal(id ? '编辑公告' : '发布公告', `
      <div class="field"><label>内容</label><textarea class="textarea" id="ac" style="min-height:120px">${U.escapeHtml(a.content)}</textarea></div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveAnn">保存</button>`);
    document.getElementById('saveAnn').onclick = () => {
      const content = document.getElementById('ac').value.trim();
      if (!content) { toast('内容不能为空', true); return; }
      const ss = Store.get();
      if (id) {
        const t = ss.announcements.find(x => x.id === id);
        Object.assign(t, { content });
        Store.log('编辑公告', content.slice(0, 20), 'admin');
      } else {
        ss.announcements.unshift({ id: Store.uid('A'), content, publishAt: Date.now(), status: 'on' });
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
          · AIC 一次性消耗，按实际用量结算；<br>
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
  let vipOrdersTable = null;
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
    vipOrdersTable = TableView.mount({
      mountId: 'vipOrdersView',
      source: () => (Store.get().vipOrders || []).filter(o => o.kind !== 'svip'),
      search: { placeholder: '搜索订单号/用户/项目', fields: (o) => [o.id, o.user, o.planName, o.tradeNo] },
      filters: [
        { id: 'payStatus', label: '支付状态', options: [
          { v: 'paid', l: '已支付' },
          { v: 'pending', l: '待支付' },
        ]},
      ],
      columns: [{ th: '订单号' }, { th: '用户' }, { th: '项目' }, { th: '金额' }, { th: '到账' }, { th: '下单时间' }, { th: '状态' }, { th: '发票状态' }, { th: '操作' }],
      row: (o) => {
        const refundedAic = (Store.get().refundRequests || [])
          .filter(r => r.status === 'approved' && (r.orderId === o.id || r.orderNo === o.id))
          .reduce((sum, r) => sum + (r.refundedAic || r.requestedAic || 0), 0);
        return `
        <tr>
          <td>${o.id}</td>
          <td>${U.escapeHtml(o.user)}</td>
          <td>${U.escapeHtml(o.planName || '-')}</td>
          <td>${U.fmtMoney(o.amount)}</td>
          <td>+${(o.aic || o.amount).toFixed(1)} AIC</td>
          <td>${U.fmtDate(o.createdAt)}</td>
          <td>${o.payStatus !== 'paid' ? '<span class="tag orange">待支付</span>' : (o.deliveryStatus === 'completed' ? '<span class="tag green">已完结</span>' : '<span class="tag blue">交付中</span>')}${refundedAic > 0 ? '<div style="margin-top:4px"><span class="tag orange">已退 ' + refundedAic.toFixed(1) + ' AIC</span></div>' : ''}</td>
          <td>${o.invoiceId ? '<span class="tag green">已开票</span>' : '<span class="tag gray">未开票</span>'}</td>
          <td class="actions">
            <button class="btn sm muted" data-view="${o.id}">详情</button>
            ${o.payStatus === 'paid' && o.deliveryStatus !== 'completed' ? `<button class="btn sm muted" data-status="${o.id}">更改状态</button>` : ''}
            ${o.payStatus === 'paid' && o.deliveryStatus !== 'completed' ? `<button class="btn sm success" data-refund="${o.id}">退款</button>` : ''}
          </td>
        </tr>
      `;},
      empty: '未找到符合条件的订单',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {
          const ss = Store.get();
          const o = (ss.vipOrders || []).find(x => x.id === b.dataset.view);
          if (!o) return;
          const refundedAic = (ss.refundRequests || [])
            .filter(r => r.status === 'approved' && (r.orderId === o.id || r.orderNo === o.id))
            .reduce((sum, r) => sum + (r.refundedAic || r.requestedAic || 0), 0);
          const statusTag = o.payStatus !== 'paid'
            ? '<span class="tag orange">待支付</span>'
            : (o.deliveryStatus === 'completed' ? '<span class="tag green">已完结</span>' : '<span class="tag blue">交付中</span>');
          openModal('订单详情', `
            <div style="background:#f8f9fa;border-radius:12px;padding:18px 20px">
              <div style="display:flex;align-items:flex-start;justify-content:space-between">
                <div>
                  <div style="font-size:12px;color:#999;margin-bottom:6px">订单金额</div>
                  <div style="font-size:26px;font-weight:700;color:#111;line-height:1.2">${U.fmtMoney(o.amount)}</div>
                </div>
                <div style="text-align:right">
                  <div style="font-size:12px;color:#999;margin-bottom:6px">订单状态</div>
                  <div>${statusTag}</div>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;margin-top:14px;font-size:12px;color:#999">
                <span>订单号 ${o.id}</span>
                <span>下单 ${U.fmtDate(o.createdAt)}</span>
              </div>
            </div>

            <div class="detail-section-title">用户与项目</div>
            <div class="kv"><div class="k">用户</div><div class="v" style="font-weight:600">${U.escapeHtml(o.user)}<span style="font-weight:400;color:#999">（${o.userId}）</span></div></div>
            <div class="kv"><div class="k">充值项目</div><div class="v">${U.escapeHtml(o.planName || '-')}</div></div>
            <div class="kv"><div class="k">到账 AIC</div><div class="v" style="font-weight:600;color:#059669">+${(o.aic || o.amount).toFixed(1)} AIC</div></div>
            ${refundedAic > 0 ? `<div class="kv"><div class="k">已退 AIC</div><div class="v" style="color:#D97706">-${refundedAic.toFixed(1)} AIC</div></div>` : ''}

            <div class="detail-section-title">支付信息</div>
            <div class="kv"><div class="k">支付方式</div><div class="v">${U.escapeHtml(o.payMethod || '-')}</div></div>
            <div class="kv"><div class="k">交易号</div><div class="v" style="font-family:ui-monospace,Consolas,monospace;font-size:13px">${o.tradeNo || '-'}</div></div>
            <div class="kv"><div class="k">支付时间</div><div class="v">${o.paidAt ? U.fmtDate(o.paidAt) : '-'}</div></div>
            ${o.deliveryStatus === 'completed' && o.completedAt ? `<div class="kv"><div class="k">完结时间</div><div class="v">${U.fmtDate(o.completedAt)}</div></div>` : ''}

            <div class="detail-section-title">发票</div>
            <div class="kv"><div class="k">开票状态</div><div class="v">${o.invoiceId ? '<span class="tag green">已开具 ' + o.invoiceId + '</span>' : '<span class="tag gray">未开具</span>'}</div></div>
          `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
        });
        root.querySelectorAll('[data-status]').forEach(b => b.onclick = () => changeOrderStatus(b.dataset.status));
        root.querySelectorAll('[data-refund]').forEach(b => b.onclick = () => createRefund(b.dataset.refund));
      },
    });
  });

  // 更改订单状态：支付完成后订单为「交付中」，点击后直接更改为「已完结」
  function changeOrderStatus(id) {
    const s = Store.get();
    const o = (s.vipOrders || []).find(x => x.id === id);
    if (!o || o.payStatus !== 'paid' || o.deliveryStatus === 'completed') return;
    if (!confirm('确认将订单 ' + o.id + ' 标记为已完结？')) return;
    const ss = Store.get();
    const order = (ss.vipOrders || []).find(x => x.id === id);
    if (!order) return;
    order.deliveryStatus = 'completed';
    order.completedAt = Date.now();
    Store.log('订单状态变更', `${order.id} 交付中 → 已完结`, 'admin');
    Store.set(ss);
    toast('订单已完结');
    if (vipOrdersTable) vipOrdersTable.refresh();
  }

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
      <div class="page-head"><h1>AIC 赠送</h1><button class="btn" id="goUsers"><i data-lucide="gift"></i>赠送</button></div>
      <div class="card-block" style="margin-bottom:12px">
        <div style="font-size:13px;color:#555;line-height:1.7">
          · 平台可对指定用户赠送 AIC，用于新用户欢迎礼、客诉补偿等场景；<br>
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
    document.getElementById('goUsers').onclick = () => grantAicSelect();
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
    const list = (s.aicConsumptions || []).filter(c => c.refType !== 'vas');
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const todayList = list.filter(c => c.createdAt >= todayStart.getTime());
    const todayAic = todayList.reduce((sum, c) => sum + (c.aicCost || 0), 0);

    // 按用户聚合（用于"每个用户的 AIC 日消耗量 + VIP 余额"）
    const userAgg = {};
    list.forEach(c => {
      if (!userAgg[c.userId]) userAgg[c.userId] = { userId: c.userId, user: c.user, totalAic: 0, todayAic: 0 };
      const a = userAgg[c.userId];
      a.totalAic += c.aicCost || 0;
      if (c.createdAt >= todayStart.getTime()) {
        a.todayAic += c.aicCost || 0;
      }
    });
    const userRows = Object.values(userAgg).sort((a, b) => b.todayAic - a.todayAic);

    // 按日聚合
    const dayAgg = {};
    list.forEach(c => {
      const d = new Date(c.createdAt); d.setHours(0,0,0,0);
      const k = d.getTime();
      if (!dayAgg[k]) dayAgg[k] = { day: k, aic: 0 };
      dayAgg[k].aic += c.aicCost || 0;
    });
    const dayRows = Object.values(dayAgg).sort((a, b) => b.day - a.day).slice(0, 14);

    // 近 14 日趋势数据（按时间正序，补齐没有消耗的日子）
    const trendDays = [];
    const todayZero = new Date(); todayZero.setHours(0,0,0,0);
    for (let i = 13; i >= 0; i--) {
      const t = todayZero.getTime() - i * 86400000;
      const row = dayAgg[t] || { day: t, aic: 0 };
      const d = new Date(t);
      trendDays.push({ label: `${d.getMonth() + 1}/${d.getDate()}`, aic: row.aic });
    }

    $content.innerHTML = `
      <div class="page-head"><h1>AIC 消耗统计</h1></div>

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
            <thead><tr><th>用户</th><th>VIP 余额</th><th>累计充值</th><th>今日消耗</th><th>累计消耗</th><th>操作</th></tr></thead>
            <tbody>
              ${userRows.map(r => {
                const u = s.users.find(x => x.id === r.userId) || {};
                const lv = u.vipLevel || 'none';
                const hasMembership = u.authStatus === 'verified' && lv !== 'none';
                const balanceDisplay = hasMembership ? `<span class="tag ${(u.aicBalance || 0) > 0 ? 'green' : 'gray'}">${(u.aicBalance || 0).toFixed(1)} AIC</span>` : '-';
                return `
                  <tr>
                    <td>${U.escapeHtml(r.user || '')}<br><span style="font-size:11px;color:#999">${r.userId}</span></td>
                    <td>${balanceDisplay}</td>
                    <td>${(u.aicTotalRecharged || 0).toFixed(1)}</td>
                    <td><span class="tag orange">${r.todayAic.toFixed(1)} AIC</span></td>
                    <td>${r.totalAic.toFixed(1)} AIC</td>
                    <td><button class="btn sm muted" data-detail="${r.userId}">明细</button></td>
                  </tr>
                `;
              }).join('') || '<tr class="empty-row"><td colspan="6">暂无消耗记录</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="card-block">
          <h3>近 14 日总消耗</h3>
          <table class="tbl">
            <thead><tr><th>日期</th><th>AIC</th></tr></thead>
            <tbody>
              ${dayRows.map(d => `
                <tr>
                  <td>${U.fmtDate(d.day, false)}</td>
                  <td><span class="tag orange">${d.aic.toFixed(1)}</span></td>
                </tr>
              `).join('') || '<tr class="empty-row"><td colspan="2">暂无</td></tr>'}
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
      source: () => (Store.get().aicConsumptions || []).filter(c => c.refType !== 'vas').sort((a, b) => b.createdAt - a.createdAt),
      search: { placeholder: '搜索用户/项目', fields: (c) => [c.user, c.refName, c.userId] },
      columns: [{ th: '用户' }, { th: '项目' }, { th: 'AIC' }, { th: '时间' }],
      row: (c) => `
        <tr>
          <td>${U.escapeHtml(c.user || '')}</td>
          <td>${U.escapeHtml(c.refName || '')}</td>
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
                  const d = trendDays[ctx.dataIndex];
                  return `AIC: ${d.aic.toFixed(1)}`;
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
          },
        },
      });
    }

    $content.querySelectorAll('[data-detail]').forEach(b => b.onclick = () => {
      const uid = b.dataset.detail;
      const items = list.filter(c => c.userId === uid).slice(0, 80);
      openModal(`用户消耗明细 - ${userAgg[uid]?.user || uid}`, `
        <table class="tbl">
          <thead><tr><th>项目</th><th>类型</th><th>AIC</th><th>时间</th></tr></thead>
          <tbody>
            ${items.map(c => `
              <tr>
                <td>${U.escapeHtml(c.refName || '')}</td>
                <td>${c.refType === 'report' ? '报告' : '服务'}</td>
                <td>-${(c.aicCost || 0).toFixed(1)} AIC</td>
                <td>${U.fmtDate(c.createdAt)}</td>
              </tr>
            `).join('') || '<tr class="empty-row"><td colspan="4">暂无</td></tr>'}
          </tbody>
        </table>
      `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">关闭</button>`);
    });
  });

  // ---------- 页面：退款管理 ----------
  register('refundRequests', () => {
    $crumb.innerHTML = '<b>退款管理</b>';
    const s = Store.get();
    const list = s.refundRequests || [];
    const pending = list.filter(r => r.status === 'pending');
    const approved = list.filter(r => r.status === 'approved');
    const rejected = list.filter(r => r.status === 'rejected');
    const totalRefunded = approved.reduce((sum, r) => sum + (r.refundedAic || r.requestedAic || 0), 0);
    const pendingAmount = pending.reduce((sum, r) => sum + (r.requestedAic || 0), 0);

    $content.innerHTML = `
      <div class="page-head"><h1>退款管理</h1></div>
      <div class="stat-row">
        <div class="stat-card"><div class="l">待处理</div><div class="v orange">${pending.length}</div><div style="font-size:12px;color:#999;margin-top:4px">待确认 ${U.fmtMoney(pendingAmount / 10)}</div></div>
        <div class="stat-card"><div class="l">已退款</div><div class="v green">${approved.length}</div><div style="font-size:12px;color:#999;margin-top:4px">已完成原路退回</div></div>
        <div class="stat-card"><div class="l">已驳回</div><div class="v">${rejected.length}</div><div style="font-size:12px;color:#999;margin-top:4px">含金额或资格不符</div></div>
        <div class="stat-card"><div class="l">已退金额</div><div class="v green">${U.fmtMoney(totalRefunded / 10)}</div><div style="font-size:12px;color:#999;margin-top:4px">累计退回</div></div>
      </div>
      <div class="card-block" style="margin-bottom:12px">
        <div style="font-size:13px;color:#555;line-height:1.7">
          · 退款在「AIC 充值订单」页面针对已支付订单发起，退款成功后在此生成退款记录；<br>
          · 单笔订单可退额度 = 订单到账 AIC − 本单已退 AIC，且不超过用户当前可退余额（充值余额扣除赠送部分）；<br>
          · 退款按原支付渠道退回（1 AIC = ¥0.1），赠送 AIC 不可退，已消耗 AIC 不可退。
        </div>
      </div>
      <div id="refundView"></div>
    `;
    TableView.mount({
      mountId: 'refundView',
      source: () => Store.get().refundRequests || [],
      search: { placeholder: '搜索退款单号/用户/订单号/原因', fields: (r) => [r.id, r.user, r.userId, r.orderNo, r.orderId, r.note, r.reason] },
      filters: [{ id: 'status', label: '状态', options: [
        { v: 'pending', l: '待处理' },
        { v: 'approved', l: '已退款' },
        { v: 'rejected', l: '已驳回' },
      ]}],
      columns: [{ th: '退款单号' }, { th: '用户' }, { th: '关联订单' }, { th: '退款 AIC' }, { th: '折算金额' }, { th: '退款原因' }, { th: '退款时间' }, { th: '状态' }],
      row: (r) => `
        <tr>
          <td>${r.id}</td>
          <td>${U.escapeHtml(r.user || '')}<br><span style="font-size:11px;color:#999">${r.userId}</span></td>
          <td><span style="font-size:12px;color:#666">${U.escapeHtml(r.orderNo || r.orderId || '-')}</span></td>
          <td>${(r.requestedAic || 0).toFixed(1)}</td>
          <td>${U.fmtMoney((r.requestedAic || 0) / 10)}</td>
          <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#666" title="${U.escapeHtml(r.note || r.reason || '')}">${U.escapeHtml(r.note || r.reason || '-')}</td>
          <td>${U.fmtDate(r.processedAt || r.createdAt)}</td>
          <td>${r.status === 'pending' ? '<span class="tag orange">待处理</span>' : r.status === 'approved' ? '<span class="tag green">已退款</span>' : '<span class="tag red">已驳回</span>'}</td>
        </tr>
      `,
      empty: '暂无退款记录',
    });
  });

  // 运营后台发起退款：针对已支付的充值订单退款，金额由运营输入
  function createRefund(preOrderId) {
    const s = Store.get();
    const fmtAic = (v) => Number(v || 0).toLocaleString('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const order = (s.vipOrders || []).find(o => o.id === preOrderId);
    if (!order || order.kind === 'svip' || order.payStatus !== 'paid') {
      toast('该订单不可退款', true); return;
    }
    if (order.deliveryStatus === 'completed') {
      toast('订单已完结，不可退款', true); return;
    }
    // 订单维度已退 AIC（取已通过的退款记录）
    const orderRefunded = (state, orderId) => (state.refundRequests || [])
      .filter(r => r.status === 'approved' && (r.orderId === orderId || r.orderNo === orderId))
      .reduce((sum, r) => sum + (r.refundedAic || r.requestedAic || 0), 0);
    openModal('发起退款', `
      <div style="background:#f8f9fa;border-radius:10px;padding:12px 14px;margin-bottom:22px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <span style="font-size:12px;color:#999">退款订单</span>
          <span style="font-size:12px;color:#666">${U.escapeHtml(order.id)}</span>
        </div>
        <div style="margin-bottom:10px"><div style="font-size:12px;color:#999;margin-bottom:3px">订单用户</div><div style="font-size:13px;color:#333" id="rfUser">-</div></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 16px">
          <div><div style="font-size:12px;color:#999;margin-bottom:3px">订单金额 / 到账</div><div style="font-size:13px;color:#333" id="rfOrderAmt">-</div></div>
          <div><div style="font-size:12px;color:#999;margin-bottom:3px">本单已退</div><div style="font-size:13px;color:#333" id="rfOrderRefunded">-</div></div>
          <div><div style="font-size:12px;color:#999;margin-bottom:3px">本单可退额度</div><div style="font-size:13px;color:#333;font-weight:600" id="rfOrderLeft">-</div></div>
          <div><div style="font-size:12px;color:#999;margin-bottom:3px">用户当前可退余额</div><div style="font-size:13px;color:#333" id="rfUserLeft">-</div></div>
        </div>
      </div>

      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="width:22px;height:22px;border-radius:50%;background:#e8f0ff;color:#2878ff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">1</span>
        <span style="font-size:14px;font-weight:600;color:#333">填写退款金额</span>
      </div>
      <div style="border:1.5px solid #2878ff;background:#f5f9ff;border-radius:10px;padding:14px 16px">
        <div style="display:flex;align-items:center">
          <span style="font-size:13px;font-weight:600;color:#333">退款金额</span>
          <span style="color:#e5484d;margin-left:2px">*</span>
          <button type="button" id="rfFillAll" style="margin-left:auto;border:none;background:none;color:#2878ff;font-size:12px;cursor:pointer;padding:0">全额退款</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-top:8px">
          <input class="input" id="rfAmt" type="number" min="0.01" step="0.01" placeholder="请输入退款金额" style="flex:1;height:44px;font-size:20px;font-weight:600;border-color:#2878ff" />
          <span style="font-size:18px;color:#333;font-weight:600">¥</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:12px">
          <span style="color:#666">折合 <b id="rfAic" style="color:#059669;font-size:14px">0.0 AIC</b></span>
          <span style="color:#999" id="rfMaxHint">最多可退 ¥0.00</span>
        </div>
      </div>
      <div style="font-size:12px;color:#999;line-height:1.6;margin:8px 0 22px">1 AIC = ¥0.1，退款金额（元）不得超过本单可退额度与用户可退余额的较小值，退款按原支付渠道退回。</div>

      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="width:22px;height:22px;border-radius:50%;background:#e8f0ff;color:#2878ff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">2</span>
        <span style="font-size:14px;font-weight:600;color:#333">退款原因</span>
        <span style="font-size:12px;color:#999">选填</span>
      </div>
      <div class="field" style="margin-bottom:0">
        <textarea class="textarea" id="rfReason" placeholder="如：客户申请退回该订单未消耗部分" style="min-height:66px"></textarea>
      </div>
    `, `
      <button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button>
      <button class="btn success" id="confirmNewRefund">确认退款</button>
    `);

    const $amt = document.getElementById('rfAmt');
    const readState = () => {
      const st = Store.get();
      const o = (st.vipOrders || []).find(x => x.id === preOrderId);
      const u = o ? (st.users || []).find(x => x.id === o.userId) : null;
      const credited = o ? (o.aic || (o.amount || 0) * 10) : 0;
      const refunded = o ? orderRefunded(st, o.id) : 0;
      const orderLeft = Math.max(0, credited - refunded);
      const userLeft = u ? Math.max(0, (u.aicBalance || 0) - (u.aicGiftBalance || 0)) : 0;
      return { st, o, u, credited, refunded, orderLeft, userLeft, maxRefund: Math.min(orderLeft, userLeft) };
    };
    const refresh = () => {
      const { o, u, credited, refunded, orderLeft, userLeft, maxRefund } = readState();
      if (!o) return;
      document.getElementById('rfUser').textContent = `${o.user}（${o.userId}）`;
      document.getElementById('rfOrderAmt').innerHTML = `${U.fmtMoney(o.amount)} / ${fmtAic(credited)} AIC`;
      document.getElementById('rfOrderRefunded').textContent = `${fmtAic(refunded)} AIC`;
      document.getElementById('rfOrderLeft').innerHTML = `${fmtAic(orderLeft)} AIC <span style="color:#999">（${U.fmtMoney(orderLeft / 10)}）</span>`;
      document.getElementById('rfUserLeft').innerHTML = `${fmtAic(userLeft)} AIC <span style="color:#999">（余额 ${u ? fmtAic(u.aicBalance) : '0.0'}，含赠送 ${u ? fmtAic(u.aicGiftBalance) : '0.0'} 不可退）</span>`;
      $amt.max = Math.floor(maxRefund / 10 * 100) / 100;
      $amt.placeholder = '请输入退款金额';
      document.getElementById('rfMaxHint').textContent = '最多可退 ' + U.fmtMoney(maxRefund / 10) + '（' + fmtAic(maxRefund) + ' AIC）';
    };
    const syncAic = () => { document.getElementById('rfAic').textContent = fmtAic((parseFloat($amt.value) || 0) * 10) + ' AIC'; };
    $amt.addEventListener('input', syncAic);
    document.getElementById('rfFillAll').onclick = () => {
      const { maxRefund } = readState();
      $amt.value = maxRefund > 0 ? (maxRefund / 10).toFixed(2) : '';
      syncAic();
    };
    refresh();
    syncAic();

    document.getElementById('confirmNewRefund').onclick = () => {
      const { st: ss, o, u, maxRefund } = readState();
      const amtYuan = Math.round((parseFloat($amt.value) || 0) * 100) / 100;
      const amt = Math.round(amtYuan * 10 * 10) / 10;
      const reason = (document.getElementById('rfReason').value || '').trim();
      if (!o || !u) { toast('订单信息异常', true); return; }
      if (amtYuan <= 0) { toast('请输入有效的退款金额', true); return; }
      if (maxRefund <= 0) { toast('该订单当前无可退额度', true); return; }
      if (amt > maxRefund + 0.001) { toast('退款金额超出可退范围（最多可退 ' + U.fmtMoney(maxRefund / 10) + '）', true); return; }
      const balanceBefore = u.aicBalance || 0;
      const giftBefore = u.aicGiftBalance || 0;
      const refundId = Store.uid('RF');
      const tradeNo = 'RF' + Date.now();
      u.aicBalance = Math.round((balanceBefore - amt) * 10) / 10;
      u.aicTotalRefunded = Math.round(((u.aicTotalRefunded || 0) + amt) * 10) / 10;
      if (ss.currentUser.id === u.id) {
        ss.currentUser.aicBalance = u.aicBalance;
        ss.currentUser.aicTotalRefunded = u.aicTotalRefunded;
      }
      ss.refundRequests = ss.refundRequests || [];
      ss.refundRequests.unshift({
        id: refundId,
        userId: u.id, user: u.company, phone: u.phone,
        orderId: o.id, orderNo: o.id,
        requestedAic: amt, amount: amtYuan, refundedAic: amt,
        balanceBefore, giftBalanceBefore: giftBefore,
        reason: reason || '运营后台按订单发起退款', note: reason || '运营后台按订单发起退款',
        status: 'approved',
        createdAt: Date.now(), processedAt: Date.now(),
        processedBy: (ss.currentAdmin && (ss.currentAdmin.realName || ss.currentAdmin.username)) || 'admin',
        processNote: reason || '运营后台按订单发起退款，已原路退回',
        refundTradeNo: tradeNo,
        refundChannel: '原路退回（' + (o.payMethod || '微信支付') + '）',
      });
      ss.payFlows = ss.payFlows || [];
      ss.payFlows.unshift({
        id: Store.uid('F'), tradeNo, orderId: refundId,
        amount: -amtYuan, method: '原路退回', paidAt: Date.now(), source: 'refund',
      });
      Store.log('后台发起退款', `订单 ${o.id} 退款 ${U.fmtMoney(amtYuan)}（${amt.toFixed(1)} AIC）- ${u.company}`, 'admin');
      Store.set(ss);
      closeModal();
      toast('退款成功');
      // 原地刷新订单列表，不跳转页面
      if (vipOrdersTable) vipOrdersTable.refresh();
    };
  }

  // ---------- 页面：SVIP管理 ----------
  register('aicConfig', () => {
    $crumb.innerHTML = '<b>SVIP管理</b>';
    const s = Store.get();
    const svipPlans = s.svipPlans || [];

    $content.innerHTML = `
      <div class="page-head"><h1>SVIP管理</h1><button class="btn" id="addSvip"><i data-lucide="plus"></i>新增 SVIP 套餐</button></div>

      <div class="card-block">
        <h3>SVIP 套餐（服务订阅）</h3>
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
      </div>
    `;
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
      search: { placeholder: '搜索企业/银行名称', fields: (i) => [i.company, i.orgName] },
      filters: [
        { id: 'orgName', label: '银行名称', options: orgs.map(o => ({ v: o, l: o })) },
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
      columns: [{ th: '企业名称' }, { th: '银行名称' }, { th: '到期金额' }, { th: '到期日' }, { th: '提交时间' }],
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
      $content.innerHTML = '<div class="card" style="text-align:center;padding:60px;"><i data-lucide="shield-alert" style="width:16px;height:16px;color:#f57c00;margin-bottom:16px;"></i><h3 style="margin:0;color:#666;">无权访问此页面</h3><p style="color:#999;margin-top:8px;">仅超级管理员可管理运营账号</p></div>';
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
              <button class="btn sm ${acc.status === 'active' ? 'danger' : 'success'}" data-toggle="${acc.id}">${acc.status === 'active' ? '停用' : '启用'}</button>
              <button class="btn sm danger" data-del="${acc.id}"><i data-lucide="trash-2"></i>删除</button>
            ` : '<span style="color:#999;">当前账号</span>'}
          </td>
        </tr>
      `,
      empty: '暂无账号',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editAdminAccount(b.dataset.edit));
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
          ${(s.roles || []).map(r => `<option value="${r.id}" ${acc.roleId === r.id ? 'selected' : ''}>${U.escapeHtml(r.name)}</option>`).join('')}
        </select></div>
        <div class="field"><label>联系电话</label><input class="input" id="accPhone" value="${U.escapeHtml(acc.phone || '')}" placeholder="如：138****0000"/></div>
      </div>
      ${acc.roleId === 'role_super_admin' ? '<div style="font-size:12px;color:#f57c00;margin-top:-8px;"><i data-lucide="alert-circle" style="width:16px;height:16px;vertical-align:middle;"></i> 超级管理员角色不可修改</div>' : ''}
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
          perms: (() => { const rl = (ss.roles || []).find(r => r.id === roleId); return rl ? rl.perms : []; })(),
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


  // ---------- 页面：角色管理 ----------
  register('roles', () => {
    $crumb.innerHTML = '<b>角色管理</b>';
    $content.innerHTML = `
      <div class="page-head"><h1>角色管理</h1><button class="btn" id="addRole"><i data-lucide="plus"></i>新增角色</button></div>
      <div class="card-block" style="margin-bottom:12px;background:#e3f2fd;border:1px solid #bbdefb">
        <div style="font-size:13px;color:#1565c0;line-height:1.7">
          <i data-lucide="info" style="width:16px;height:16px;vertical-align:middle;"></i>
          角色定义了可访问的功能模块。创建运营账号时选择角色即可自动获得对应权限。
        </div>
      </div>
      <div id="rolesView"></div>
    `;
    document.getElementById('addRole').onclick = () => editRole();
    TableView.mount({
      mountId: 'rolesView',
      source: () => Store.get().roles || [],
      search: { placeholder: '搜索角色名称/描述', fields: (r) => [r.name, r.desc] },
      columns: [{ th: '角色名称' }, { th: '描述' }, { th: '权限数量' }, { th: '操作' }],
      row: (r) => `
        <tr>
          <td><b>${U.escapeHtml(r.name)}</b></td>
          <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis">${U.escapeHtml(r.desc || '-')}</td>
          <td>${r.perms && r.perms[0] === '*' ? '<span class="tag red">全部</span>' : (r.perms || []).length + ' 个模块'}</td>
          <td class="actions">
            <button class="btn sm muted" data-edit="${r.id}"><i data-lucide="pencil"></i>编辑</button>
            ${r.id !== 'role_super_admin' ? `<button class="btn sm danger" data-del="${r.id}"><i data-lucide="trash-2"></i>删除</button>` : ''}
          </td>
        </tr>
      `,
      empty: '暂无角色',
      afterDraw: (_, root) => {
        root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editRole(b.dataset.edit));
        root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
          const id = b.dataset.del;
          const ss = Store.get();
          const r = (ss.roles || []).find(x => x.id === id);
          if (!r) return;
          const usedBy = (ss.adminAccounts || []).filter(a => a.roleId === id).map(a => a.username).join(', ');
          openModal('确认删除', `<p>确定要删除角色「${U.escapeHtml(r.name)}」吗？</p>${usedBy ? '<p style="color:#f57c00;font-size:12px">该角色当前被以下账号使用：' + usedBy + '</p>' : ''}`,
            `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn danger" id="confirmDel">确认删除</button>`);
          document.getElementById('confirmDel').onclick = () => {
            ss.roles = ss.roles.filter(x => x.id !== id);
            Store.log('删除角色', r.name, 'admin');
            Store.set(ss); closeModal(); toast('已删除'); go('roles');
          };
        });
      },
    });
  });

  function editRole(id) {
    const s = Store.get();
    const r = id ? (s.roles || []).find(x => x.id === id) : { id: '', name: '', desc: '', perms: [] };
    const isSuperAdmin = r.id === 'role_super_admin';
    const allPerms = s.permissions || [];
    const categories = [...new Set(allPerms.map(p => p.category))];
    openModal(id ? '编辑角色' : '新增角色', `
      <div class="field"><label>角色名称</label><input class="input" id="rlName" value="${U.escapeHtml(r.name)}" ${isSuperAdmin ? 'disabled' : ''} placeholder="如：内容运营"/></div>
      <div class="field"><label>描述</label><input class="input" id="rlDesc" value="${U.escapeHtml(r.desc || '')}" placeholder="简要描述角色职责"/></div>
      <div style="margin-top:12px"><label style="font-weight:600;font-size:14px;color:#333">模块权限</label></div>
      ${isSuperAdmin ? '<div style="color:#f57c00;font-size:13px;margin-top:4px"><i data-lucide="alert-circle" style="width:16px;height:16px;vertical-align:middle"></i> 超级管理员拥有全部权限，不可修改</div>' : `
        <div style="max-height:400px;overflow-y:auto;margin-top:8px">
          ${categories.map(cat => {
            const permsInCat = allPerms.filter(p => p.category === cat);
            const modulePerm = permsInCat[0];
            if (!modulePerm) return '';
            const checked = (r.perms || []).includes(modulePerm.id);
            return `
              <label style="display:flex;align-items:center;font-size:14px;color:#333;padding:10px 14px;margin-bottom:4px;background:#f8f9fa;border-radius:6px;cursor:pointer;">
                <input type="checkbox" class="perm-check" data-perm="${modulePerm.id}" ${checked ? 'checked' : ''} style="margin-right:10px;width:16px;height:16px;"/>
                <span style="font-weight:500">${U.escapeHtml(cat)}</span>
              </label>
            `;
          }).join('')}
        </div>
      `}
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="saveRole">保存</button>`);
    document.getElementById('saveRole').onclick = () => {
      const name = document.getElementById('rlName').value.trim();
      if (!name) { toast('角色名称必填', true); return; }
      const ss = Store.get();
      if (!ss.roles) ss.roles = [];
      const perms = isSuperAdmin ? ['*'] : [...document.querySelectorAll('.perm-check:checked')].map(cb => cb.dataset.perm);
      if (id) {
        const t = ss.roles.find(x => x.id === id);
        Object.assign(t, { name, desc: document.getElementById('rlDesc').value.trim(), perms });
        Store.log('编辑角色', name, 'admin');
      } else {
        ss.roles.push({ id: Store.uid('ROLE'), name, desc: document.getElementById('rlDesc').value.trim(), perms });
        Store.log('新增角色', name, 'admin');
      }
      Store.set(ss); closeModal(); toast('已保存');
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
          const modulePerm = permsInCat[0];
          if (!modulePerm) return '';
          return `
            <label style="display:flex;align-items:center;font-size:14px;color:#333;padding:10px 14px;margin-bottom:4px;background:#f8f9fa;border-radius:6px;cursor:pointer;">
              <input type="checkbox" class="perm-check" data-perm="${modulePerm.id}" ${userPerms.includes(modulePerm.id) ? 'checked' : ''} style="margin-right:10px;width:16px;height:16px;"/>
              <span style="font-weight:500">${U.escapeHtml(cat)}</span>
            </label>
          `;
        }).join('')}
      </div>
    `, `<button class="btn muted" onclick="document.getElementById('modalMask').classList.remove('show')">取消</button><button class="btn" id="savePerms">保存权限</button>`);

    // No need for category-level toggle logic anymore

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

