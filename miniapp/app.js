// 小程序端 SPA：路由 + 各页面渲染 + 跨端交互
(function () {
  const $page = document.getElementById('page');
  const $navTitle = document.getElementById('navTitle');
  const $navBack = document.getElementById('navBack');
  const $navRight = document.getElementById('navRight');
  const $tabBar = document.getElementById('tabBar');
  const $toast = document.getElementById('toast');
  const $modalMask = document.getElementById('modalMask');
  const $modal = document.getElementById('modal');

  // 状态栏时间
  function tickClock() {
    const d = new Date();
    document.getElementById('sb-time').textContent =
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  tickClock(); setInterval(tickClock, 30000);

  // 路由
  const routes = {};
  const stack = [];
  function register(name, fn) { routes[name] = fn; }
  function go(name, params) {
    if (!routes[name]) { toast('页面不存在'); return; }
    stack.push({ name, params: params || {} });
    render();
  }
  function back() {
    if (stack.length <= 1) return;
    stack.pop();
    render();
  }
  function reset(name, params) {
    stack.length = 0;
    stack.push({ name, params: params || {} });
    render();
  }
  function render() {
    const top = stack[stack.length - 1];
    if (!top) return;
    $navRight.textContent = '';
    $navRight.onclick = null;
    const isTab = ['home', 'reports', 'vas', 'aiChat', 'policy', 'profile'].includes(top.name);
    $tabBar.style.display = isTab ? 'flex' : 'none';
    $navBack.style.display = isTab ? 'none' : 'flex';
    $page.scrollTop = 0;
    $page.innerHTML = '';
    routes[top.name](top.params);
    [...$tabBar.children].forEach(t => {
      t.classList.toggle('active', t.dataset.tab === top.name);
    });
    // 重新初始化 Lucide 图标
    if (window.lucide) {
      setTimeout(() => lucide.createIcons(), 0);
    }
  }
  $navBack.onclick = back;
  $tabBar.addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (!t) return;
    reset(t.dataset.tab);
  });

  function setNav(title, right) {
    $navTitle.textContent = title;
    if (right) {
      $navRight.textContent = right.text;
      $navRight.onclick = right.onClick;
    } else {
      $navRight.textContent = '';
      $navRight.onclick = null;
    }
  }

  // Toast
  let toastTimer = null;
  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 1600);
  }
  // Modal（底部弹层）
  function openModal(html, title) {
    $modal.innerHTML = (title ? `<h3>${U.escapeHtml(title)}</h3>` : '') + html;
    $modalMask.classList.add('show');
  }
  function closeModal() { $modalMask.classList.remove('show'); }

  // VIP/SVIP 电子合同签署
  function signVipContract(plan, onSigned) {
    const s = Store.get();
    const tplId = plan.kind === 'svip' ? 'CTPL4' : 'CTPL3';
    const tpl = s.contractTemplates.find(t => t.id === tplId);
    const company = s.currentUser.company;
    const now = new Date();
    const dateStr = now.toLocaleDateString('zh-CN');
    const cid = Store.uid('CT');
    const amount = plan.kind === 'svip' ? `¥${plan.price}` : `¥${plan.price}（到账 ${plan.aic + (plan.bonus || 0)} AIC）`;
    const product = plan.name;
    const content = (tpl?.content || '')
      .replace(/\{\{company\}\}/g, company)
      .replace(/\{\{product\}\}/g, product)
      .replace(/\{\{amount\}\}/g, plan.price)
      .replace(/\{\{aic\}\}/g, plan.aic + (plan.bonus || 0))
      .replace(/\{\{duration\}\}/g, plan.duration || '/')
      .replace(/\{\{date\}\}/g, dateStr)
      .replace(/\{\{contractId\}\}/g, cid);
    let agreed = false;
    const renderContractModal = () => {
      openModal(`
        <pre style="white-space:pre-wrap;font-size:12px;color:#333;line-height:1.7;max-height:50vh;overflow-y:auto;margin-bottom:16px;background:#f8f9fa;padding:12px;border-radius:8px">${U.escapeHtml(content)}</pre>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;cursor:pointer" id="agreeCheck">
          <span style="width:20px;height:20px;border-radius:4px;border:2px solid ${agreed ? '#1976d2' : '#ccc'};background:${agreed ? '#1976d2' : '#fff'};display:flex;align-items:center;justify-content:center;transition:all .15s" id="agreeBox">
            ${agreed ? '<i data-lucide="check" style="width:14px;height:14px;color:#fff"></i>' : ''}
          </span>
          <span style="font-size:13px;color:#555">我已阅读并同意《${U.escapeHtml(tpl?.name || '电子合同')}》</span>
        </div>
        <button class="btn block" id="confirmSign" style="${agreed ? '' : 'opacity:0.5;pointer-events:none'}background:linear-gradient(135deg,#1976d2,#1565c0);color:#fff;border:none;padding:12px;font-size:14px">
          <i data-lucide="pen-tool"></i> 确认签署并支付
        </button>
      `, '电子合同签署');
      document.getElementById('agreeCheck').onclick = () => { agreed = !agreed; renderContractModal(); };
      document.getElementById('confirmSign').onclick = () => {
        if (!agreed) { toast('请先阅读并同意合同条款'); return; }
        closeModal();
        if (onSigned) onSigned();
      };
      if (window.lucide) setTimeout(() => lucide.createIcons(), 0);
    };
    renderContractModal();
  }
  $modalMask.addEventListener('click', (e) => {
    if (e.target === $modalMask) closeModal();
  });

  // 数据订阅：广播变化时按需刷新
  Store.on((evt) => { render(); });

  // ---------- 首页 ----------
  register('home', () => {
    setNav('企融通平台');
    const s = Store.get();
    const anns = s.announcements.filter(a => a.status === 'on').sort((a, b) => b.publishAt - a.publishAt);
    const colors = ['#1976d2','#388e3c','#f57c00','#7b1fa2','#c62828','#00796b','#f9a825','#5d4037','#455a64','#ad1457'];

    $page.innerHTML = `
      <div class="hero-banner">
        <div class="hero-decoration">
          <div class="deco-circle c1"></div>
          <div class="deco-circle c2"></div>
          <div class="deco-circle c3"></div>
        </div>
        <div class="hero-content">
          <div class="hero-title">企融通</div>
          <div class="hero-subtitle">科技金融 · 智享融资</div>
          <div class="hero-desc">AI赋能企业科创服务，让政策、技术、资本精准对接</div>
        </div>
      </div>

      <div class="home-search-wrap">
        <div class="home-search-tabs">
          <div class="home-search-tab active" data-stype="enterprise">企业</div>
          <div class="home-search-tab" data-stype="patent">专利</div>
          <div class="home-search-tab" data-stype="talent">人才</div>
          <div class="home-search-tab" data-stype="investment">投融资</div>
        </div>
        <div class="search-bar">
          <i data-lucide="search" style="width:16px;height:16px;color:#888"></i>
          <input id="homeSearch" placeholder="搜索企业名称 / 统一社会信用代码" />
        </div>
      </div>

      <div class="quick-tools">
        <div class="tool-item" data-go="reports">
          <div class="tool-icon blue"><i data-lucide="file-text"></i></div>
          <div class="tool-label">企业报告</div>
        </div>
        <div class="tool-item" data-go="vas">
          <div class="tool-icon green"><i data-lucide="wrench"></i></div>
          <div class="tool-label">增值服务</div>
        </div>
        <div class="tool-item" data-go="policy">
          <div class="tool-icon orange"><i data-lucide="landmark"></i></div>
          <div class="tool-label">政策专区</div>
        </div>
        <div class="tool-item" data-go="aiChat">
          <div class="tool-icon purple"><i data-lucide="bot"></i></div>
          <div class="tool-label">AI助手</div>
        </div>
      </div>

      ${anns.length > 1 ? '<div class="banner banner-scroll" style="margin-top:16px"><div class="t"><i data-lucide="megaphone" style="width:14px;height:14px;vertical-align:middle"></i> 平台公告</div><div class="banner-ann-wrap"><div class="banner-ann-list">' + anns.map(a => '<div class="banner-ann-item">' + U.escapeHtml(a.title) + '</div>').join('') + '</div></div></div>' : (anns.length === 1 ? '<div class="banner" style="margin-top:16px"><div class="t"><i data-lucide="megaphone" style="width:14px;height:14px;vertical-align:middle"></i> 平台公告</div><div>' + U.escapeHtml(anns[0].title) + '</div></div>' : '')}

      <div class="section-head">最新政策 <span class="more" data-go="policy">全部 &rsaquo;</span></div>
      <div style="padding:0 12px">
        ${s.policies.map((p, idx, arr) => '<div class="plc-item" data-pid="' + p.id + '"><div class="plc-dot-line"><div class="plc-dot' + (idx === 0 ? ' active' : '') + '"></div>' + (idx < arr.length - 1 ? '<div class="plc-line"></div>' : '') + '</div><div class="plc-card" data-pid="' + p.id + '"><div class="plc-card-title double-line-ellipsis">' + U.escapeHtml(p.title) + '</div><div class="plc-card-meta"><span class="tag">' + p.region + '</span><span class="tag gray">' + p.cate + '</span><span class="plc-card-date">' + U.fmtDate(p.publishAt, false) + '</span></div></div></div>').join('')}
      </div>

      <div class="section-head"><span><i data-lucide="flame" style="width:15px;height:15px;color:#e53935;vertical-align:middle;margin-right:2px"></i>热门报告</span> <span class="more" data-go="reports">全部 &rsaquo;</span></div>
      <div style="padding:0 12px">
        ${s.reports.filter(r => r.status === 'on').slice(0, 3).map(r => {
          const c = colors[s.reports.indexOf(r) % colors.length];
          return '<div class="rpt-card" data-rid="' + r.id + '"><div class="rpt-top"><span class="rpt-avatar" style="background:' + c + '"><i data-lucide="' + (r.icon || 'file-text') + '" style="width:20px;height:20px;color:#fff"></i></span><div class="rpt-name-box"><p class="rpt-name p-ellipsis">' + U.escapeHtml(r.name) + '</p><p class="rpt-tags p-ellipsis"><span>' + U.escapeHtml(r.cate) + '</span></p></div></div><div class="rpt-body"><p class="rpt-desc p-ellipsis-2">' + U.escapeHtml(r.desc) + '</p></div></div>';
        }).join('')}
      </div>
      <div style="height:30px"></div>
    `;

    // 多条公告自动滚动
    const $bannerList = $page.querySelector('.banner-ann-list');
    if ($bannerList) {
      const items = $bannerList.querySelectorAll('.banner-ann-item');
      let idx = 0;
      const itemH = 20;
      const switchInterval = 3000;
      $bannerList.style.transition = 'transform 0.4s ease-in-out';
      setInterval(() => {
        idx = (idx + 1) % items.length;
        $bannerList.style.transform = `translateY(-${idx * itemH}px)`;
      }, switchInterval);
    }

    // 事件绑定
    $page.querySelectorAll('[data-go]').forEach(el =>
      el.addEventListener('click', () => reset(el.dataset.go))
    );
    $page.querySelectorAll('[data-rid]').forEach(el =>
      el.addEventListener('click', () => go('reportDetail', { id: el.dataset.rid }))
    );
    $page.querySelectorAll('[data-pid]').forEach(el =>
      el.addEventListener('click', () => go('policyDetail', { id: el.dataset.pid }))
    );

    // 工具项点击
    $page.querySelectorAll('.tool-item').forEach(el => {
      const target = el.dataset.go;
      el.onclick = () => {
        if (['reports', 'vas', 'policy', 'profile'].includes(target)) reset(target);
        else go(target);
      };
    });

    // 搜索类型切换
    let currentSearchType = 'enterprise';
    const searchConfig = {
      enterprise: { placeholder: '搜索企业名称 / 统一社会信用代码', route: 'enterpriseQuery' },
      patent: { placeholder: '搜索专利名称 / 专利号 / 申请人', route: 'patentQuery' },
      talent: { placeholder: '搜索人才姓名 / 领域 / 所属机构', route: 'talentQuery' },
      investment: { placeholder: '搜索投融资事件 / 企业 / 投资方', route: 'investmentQuery' }
    };
    const $hs = document.getElementById('homeSearch');
    $page.querySelectorAll('.home-search-tab').forEach(tab => {
      tab.onclick = () => {
        $page.querySelectorAll('.home-search-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentSearchType = tab.dataset.stype;
        if ($hs) $hs.placeholder = searchConfig[currentSearchType].placeholder;
      };
    });
    if ($hs) {
      $hs.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && $hs.value.trim()) {
          const cfg = searchConfig[currentSearchType];
          if (cfg.route === 'enterpriseQuery') {
            go('enterpriseQuery', { q: $hs.value.trim() });
          } else {
            toast('「' + $hs.value.trim() + '」搜索功能即将上线');
          }
        }
      });
    }

    if (window.lucide) lucide.createIcons();
    if (typeof setPageBadge === 'function') setPageBadge('home');
  });

  // ---------- 页面：报告库 ----------
  register('reports', () => {
    setNav('AI 大模型报告库');
    const s = Store.get();
    const colors = ['#1976d2','#388e3c','#f57c00','#7b1fa2','#c62828','#00796b','#f9a825','#5d4037','#455a64','#ad1457'];
    $page.innerHTML = `
      <div class="search-bar"><i data-lucide="search" style="width:16px;height:16px;color:#888"></i><input id="rSearch" placeholder="搜索报告名称" /></div>
      <div style="padding:0 12px" id="rList">
        ${s.reports.filter(r => r.status === 'on').map(r => {
          const c = colors[s.reports.indexOf(r) % colors.length];
          return '<div class="rpt-card" data-rid="' + r.id + '"><div class="rpt-top"><div class="rpt-cover-thumb" style="background:linear-gradient(135deg,' + c + ',' + c + 'cc)"><i data-lucide="' + (r.icon || 'file-text') + '" style="width:22px;height:22px;color:#fff"></i></div><div class="rpt-name-box"><p class="rpt-name p-ellipsis">' + U.escapeHtml(r.name) + '</p><p class="rpt-tags p-ellipsis"><span>' + U.escapeHtml(r.cate) + '</span></p><p class="rpt-desc p-ellipsis-2">' + U.escapeHtml(r.desc) + '</p></div></div></div>';
        }).join('')}
      </div>
    `;
    $page.querySelectorAll('[data-rid]').forEach(el =>
      el.addEventListener('click', () => go('reportDetail', { id: el.dataset.rid }))
    );
    const $s = document.getElementById('rSearch');
    if ($s) {
      $s.addEventListener('input', U.debounce(() => {
        const q = $s.value.trim().toLowerCase();
        const list = Store.get().reports.filter(r => r.status === 'on' && (!q || r.name.toLowerCase().includes(q) || r.desc.toLowerCase().includes(q)));
        const $list = document.getElementById('rList');
        $list.innerHTML = list.length ? list.map(r => {
          const c = colors[list.indexOf(r) % colors.length];
          return '<div class="rpt-card" data-rid="' + r.id + '"><div class="rpt-top"><div class="rpt-cover-thumb" style="background:linear-gradient(135deg,' + c + ',' + c + 'cc)"><i data-lucide="' + (r.icon || 'file-text') + '" style="width:22px;height:22px;color:#fff"></i></div><div class="rpt-name-box"><p class="rpt-name p-ellipsis">' + U.escapeHtml(r.name) + '</p><p class="rpt-tags p-ellipsis"><span>' + U.escapeHtml(r.cate) + '</span></p><p class="rpt-desc p-ellipsis-2">' + U.escapeHtml(r.desc) + '</p></div></div></div>';
        }).join('') : '<div class="empty" style="text-align:center;padding:40px;color:#999">未找到匹配报告</div>';
        $list.querySelectorAll('[data-rid]').forEach(el =>
          el.addEventListener('click', () => go('reportDetail', { id: el.dataset.rid }))
        );
      }, 200));
    }
  });

  register('reportDetail', ({ id }) => {
    setNav('报告详情');
    const r = Store.get().reports.find(x => x.id === id);
    if (!r) { $page.innerHTML = '<div class="empty">报告不存在</div>'; return; }
    let tierIdx = 1;
    const render2 = () => {
      const tier = r.tiers[tierIdx];
      $page.innerHTML = `
        <div class="card">
          <div class="title">${U.escapeHtml(r.name)}</div>
          <div class="desc" style="margin-top:8px">${U.escapeHtml(r.desc)}</div>
        </div>
        <div class="card">
          <div class="title">选择版本</div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
            ${r.tiers.map((t, i) => '<div class="rpt-card-tier' + (i === tierIdx ? ' selected' : '') + '" data-tier="' + i + '" style="padding:12px;border-radius:8px;background:#f7f8ff;cursor:pointer;border:1px solid ' + (i === tierIdx ? '#1976d2' : 'transparent') + ';margin-bottom:8px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><div class="rpt-card-tier-name" style="font-size:14px;font-weight:600;color:#111">' + t.name + '</div><div class="rpt-card-tier-desc" style="font-size:12px;color:#1976d2;font-weight:500">' + t.label + '</div></div><div style="font-size:12px;color:#666;line-height:1.5">' + t.desc + '</div></div>').join('')}
          </div>
        </div>
        <div class="card">
          <div class="title">分析对象</div>
          ${r.fields.map(f => '<input class="input" id="field_' + f.key + '" placeholder="' + f.placeholder + '" style="margin-top:8px;width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:13px" />').join('')}
        </div>
        <div class="bottom-bar">
          <div style="flex:1"></div>
          <button class="btn" id="orderBtn"><i data-lucide="shopping-cart"></i>立即下单</button>
        </div>
      `;
      $page.querySelectorAll('[data-tier]').forEach(el =>
        el.addEventListener('click', () => { tierIdx = parseInt(el.dataset.tier); render2(); })
      );
      document.getElementById('orderBtn').addEventListener('click', () => {
        const target = (document.getElementById('field_target') || {}).value || '';
        if (!target.trim()) { toast('请填写必填信息'); return; }
        placeReportOrder(r, tierIdx, target.trim());
      });
    };
    render2();
  });

  // 下单
  function placeReportOrder(r, tierIdx, target) {
    const s = Store.get();
    const tier = r.tiers[tierIdx];
    const orderId = Store.uid('O');
    const contractId = Store.uid('CT');
    const tradeNo = 'WX' + Date.now();
    const now = Date.now();
    const order = {
      id: orderId, type: 'report', refId: r.id, refName: `${r.name}(${tier.name})`, spec: tier.name, tierIdx,
      amount: tier.aic, payStatus: 'unpaid', status: 'pending',
      userId: s.currentUser.id, user: s.currentUser.company,
      target, createdAt: now, paidAt: null,
      tradeNo, payMethod: 'AIC支付', contractId, invoiceId: null, note: '',
    };
    s.orders.unshift(order);
    Store.log('用户下单', `订单 ${orderId} - ${order.refName}`, s.currentUser.company);
    Store.set(s);
    go('payOrder', { id: orderId });
  }

  // 支付页
  register('payOrder', ({ id }) => {
    setNav('订单支付');
    const o = Store.get().orders.find(x => x.id === id);
    if (!o) { $page.innerHTML = '<div class="empty">订单不存在</div>'; return; }
    $page.innerHTML = `
      <div class="card">
        <div class="title">${U.escapeHtml(o.refName)}</div>
        <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
        <div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(o.target || '-')}</div></div>
        <div class="kv"><div class="k">应付AIC</div><div class="v price-big">${o.amount} AIC</div></div>
        <div class="kv"><div class="k">支付方式</div><div class="v">AIC支付</div></div>
      </div>
      <div class="card">
        <div class="title">📄 电子合同</div>
        <div class="desc" style="margin-top:8px">本订单将自动绑定《报告购买电子合同》。下单支付即视为同意合同条款。</div>
        <button class="btn ghost sm" id="viewCt" style="margin-top:8px"><i data-lucide="file-text"></i>查看合同</button>
      </div>
      <div style="padding:16px">
        <button class="btn block" id="payBtn"><i data-lucide="credit-card"></i>确认支付 ${o.amount} AIC</button>
      </div>
    `;
    document.getElementById('viewCt').onclick = () => {
      const tpl = Store.get().contractTemplates.find(t => t.forType === 'report');
      const content = (tpl?.content || '').replace('{{company}}', o.user).replace('{{product}}', o.refName);
      openModal(`<pre style="white-space:pre-wrap;font-size:12px;color:#333;line-height:1.7">${U.escapeHtml(content)}</pre>
        <button class="btn block" onclick="document.getElementById('modalMask').classList.remove('show')"><i data-lucide="book-open"></i>我已阅读</button>`, '电子合同预览');
    };
    document.getElementById('payBtn').onclick = () => {
      // 模拟支付成功 + 自动签章 + 报告生成
      const s = Store.get();
      const idx = s.orders.findIndex(x => x.id === id);
      if (idx < 0) return;
      const now = Date.now();
      s.orders[idx].payStatus = 'paid';
      s.orders[idx].status = 'completed';
      s.orders[idx].paidAt = now;
      // 支付流水
      s.payFlows.unshift({ id: Store.uid('F'), tradeNo: s.orders[idx].tradeNo, orderId: id, amount: s.orders[idx].amount, method: '微信支付', paidAt: now, source: 'callback' });
      // 合同
      const tpl = s.contractTemplates.find(t => t.forType === 'report');
      s.contracts.unshift({ id: s.orders[idx].contractId, orderId: id, templateId: tpl ? tpl.id : null, userId: s.currentUser.id, user: s.currentUser.company, signedAt: now, sealed: true });
      // 印章用一次
      const seal = s.seals[0]; if (seal) { seal.useCount += 1; seal.lastUsedAt = now; }
      // 已购报告
      s.purchasedReports.unshift({ id: Store.uid('PR'), orderId: id, reportId: s.orders[idx].refId, reportName: s.orders[idx].refName, target: s.orders[idx].target, purchasedAt: now });
      // 报告生成记录
      s.reportRecords.unshift({ id: Store.uid('RR'), reportId: s.orders[idx].refId, reportName: s.orders[idx].refName, userId: s.currentUser.id, user: s.currentUser.company, target: s.orders[idx].target, generatedAt: now });
      Store.log('支付成功', `订单 ${id} 已支付 ${U.fmtMoney(s.orders[idx].amount)}`, s.currentUser.company);
      Store.set(s);
      toast('支付成功');
      setTimeout(() => reset('orders'), 800);
    };
  });

  // ---------- 页面：增值服务 ----------
  register('vas', () => {
    setNav('第三方增值服务');
    const s = Store.get();
    const isSvip = s.currentUser.svipExpireAt > Date.now();
    $page.innerHTML = `
      <div style="padding:0 12px">
        ${!isSvip ? `<div class="card" style="text-align:center;background:linear-gradient(135deg,#FFF9E6,#FFF3CD);border:1px solid #E6C93F;margin-bottom:12px">
          <div style="display:flex;align-items:center;justify-content:center;gap:6px">
            <i data-lucide="crown" style="width:18px;height:18px;color:#D4AF37"></i>
            <span style="font-size:13px;font-weight:600;color:#8B6914">SVIP 专属服务</span>
          </div>
          <div style="font-size:12px;color:#A68A2E;margin-top:4px">开通 SVIP 尊享版即可免费使用以下全部增值服务</div>
          <button class="btn sm" id="goSvip" style="margin-top:8px;background:linear-gradient(135deg,#D4AF37,#F4E4C1);color:#1A0F2E;border:none">立即开通</button>
        </div>` : ''}
        ${s.vasServices.filter(v => v.status === 'on').map(v => `
          <div class="card" data-vid="${v.id}">
            <div class="title">${U.escapeHtml(v.name)}${isSvip ? ' <span class="tag green" style="font-size:11px">SVIP免费</span>' : ' <span class="tag" style="font-size:11px;background:#D4AF37;color:#fff"><i data-lucide="crown" style="width:10px;height:10px;vertical-align:middle"></i> SVIP专属</span>'}</div>
            <div class="desc" style="margin-top:6px">${U.escapeHtml(v.desc)}</div>
          </div>
        `).join('')}
      </div>
    `;
    const goSvipBtn = document.getElementById('goSvip');
    if (goSvipBtn) goSvipBtn.onclick = () => go('svipPlans');
    $page.querySelectorAll('[data-vid]').forEach(el =>
      el.addEventListener('click', () => go('vasDetail', { id: el.dataset.vid }))
    );
  });

  register('vasDetail', ({ id }) => {
    setNav('服务详情');
    const v = Store.get().vasServices.find(x => x.id === id);
    if (!v) { $page.innerHTML = '<div class="empty">服务不存在</div>'; return; }
    $page.innerHTML = `
      <div class="card">
        <div class="title">${U.escapeHtml(v.name)}</div>
        <div class="desc" style="margin-top:8px">${U.escapeHtml(v.desc)}</div>
        <div class="kv"><div class="k">服务商</div><div class="v">${U.escapeHtml(v.vendor)}</div></div>
        <div class="kv"><div class="k">联系方式</div><div class="v">${U.escapeHtml(v.contact)}</div></div>
      </div>
      <div class="card">
        <div class="title">提交咨询/订购需求</div>
        <div style="margin-top:8px"><textarea class="textarea" id="reqDesc" placeholder="描述你的需求，我们会尽快联系你" style="width:100%;min-height:80px;padding:10px;border:1px solid #ddd;border-radius:8px;font-size:13px;resize:vertical"></textarea></div>
      </div>
      <div class="bottom-bar">
        <button class="btn ghost" id="askBtn" style="flex:1"><i data-lucide="help-circle"></i>提交咨询</button>
        <button class="btn" id="buyBtn" style="flex:1"><i data-lucide="shopping-bag"></i>立即订购</button>
      </div>
    `;
    document.getElementById('askBtn').onclick = () => {
      const desc = document.getElementById('reqDesc').value.trim() || '希望了解更多服务信息';
      const s = Store.get();
      s.vasRequests.unshift({
        id: Store.uid('VR'), serviceId: v.id, serviceName: v.name,
        userId: s.currentUser.id, user: s.currentUser.company,
        desc, status: 'pending', createdAt: Date.now(),
      });
      Store.log('用户咨询', `${v.name}：${desc}`, s.currentUser.company);
      Store.set(s);
      toast('咨询已提交，运营会尽快联系');
      setTimeout(back, 600);
    };
    document.getElementById('buyBtn').onclick = () => {
      const s = Store.get();
      const orderId = Store.uid('VO');
      const order = {
        id: orderId, serviceId: v.id, serviceName: v.name,
        userId: s.currentUser.id, user: s.currentUser.company,
        estTokenMin: v.estTokenMin, estTokenMax: v.estTokenMax,
        progress: 'pending', createdAt: Date.now(),
        note: document.getElementById('reqDesc').value.trim(),
      };
      s.vasOrders.unshift(order);
      Store.log('用户订购', `服务订单 ${orderId} - ${v.name}`, s.currentUser.company);
      Store.set(s);
      toast('订购成功，等待对接');
      setTimeout(() => reset('orders'), 600);
    };
  });

  // ---------- 页面：政策专区 ----------
  register('policy', () => {
    setNav('政策专区', { text: '智能匹配', onClick: () => go('policyMatch') });
    const s = Store.get();
    let region = '全部';
    let cate = '全部';
    const regions = ['全部', '全国', '湖北'];
    const cates = ['全部', ...Array.from(new Set(s.policies.map(p => p.cate)))];

    const draw = () => {
      const list = s.policies.filter(p => p.status === 'on'
        && (region === '全部' || p.region === region)
        && (cate === '全部' || p.cate === cate));
      const $l = document.getElementById('pList');
      $l.innerHTML = list.length ? list.map(p => `
        <div class="policy-row" data-pid="${p.id}">
          <div class="pt">${U.escapeHtml(p.title)}</div>
          <div class="ps">${U.escapeHtml(p.summary)}</div>
          <div class="pm"><span class="tag">${p.region}</span><span class="tag gray">${p.cate}</span><span class="tag orange">${U.fmtDate(p.publishAt, false)}</span></div>
        </div>
      `).join('') : '<div class="empty">暂无符合条件的政策</div>';
      $l.querySelectorAll('[data-pid]').forEach(el =>
        el.addEventListener('click', () => go('policyDetail', { id: el.dataset.pid }))
      );
    };

    $page.innerHTML = `
      <div class="scroll-x" id="rgs">${regions.map(r => `<div class="chip ${r === '全部' ? 'active' : ''}" data-r="${r}">${r}</div>`).join('')}</div>
      <div class="scroll-x" id="cts">${cates.map(c => `<div class="chip ${c === '全部' ? 'active' : ''}" data-c="${c}">${c}</div>`).join('')}</div>
      <div style="padding:0 12px;margin-top:8px" id="pList"></div>
    `;
    document.getElementById('rgs').addEventListener('click', (e) => {
      const c = e.target.closest('.chip'); if (!c) return;
      region = c.dataset.r;
      [...e.currentTarget.children].forEach(x => x.classList.toggle('active', x.dataset.r === region));
      draw();
    });
    document.getElementById('cts').addEventListener('click', (e) => {
      const c = e.target.closest('.chip'); if (!c) return;
      cate = c.dataset.c;
      [...e.currentTarget.children].forEach(x => x.classList.toggle('active', x.dataset.c === cate));
      draw();
    });
    draw();
  });

  register('policyDetail', ({ id }) => {
    setNav('政策详情');
    const p = Store.get().policies.find(x => x.id === id);
    if (!p) { $page.innerHTML = '<div class="empty">政策不存在</div>'; return; }
    const s = Store.get();
    const fav = s.policyFavs.includes(p.id);
    $page.innerHTML = `
      <div class="card">
        <div class="title">${U.escapeHtml(p.title)}</div>
        <div style="margin-top:8px"><span class="tag">${p.region}</span><span class="tag gray">${p.cate}</span><span class="tag orange">${U.fmtDate(p.publishAt, false)}</span></div>
        <div class="desc" style="margin-top:14px;line-height:1.8">${U.escapeHtml(p.summary)}

  申报条件示例：
  · 在湖北省境内注册的独立法人企业
  · 上一年度营业收入不超过 2 亿元
  · 近两年无重大违法违规记录

  申报材料：营业执照、近三年审计报告、专项申报书

  申报时间：常年受理，每季度集中评审一次</div>
      </div>
      <div class="bottom-bar">
        <button class="btn ${fav ? 'muted' : 'ghost'}" id="favBtn" style="flex:1"><i data-lucide="${fav ? 'star' : 'star'}"></i>${fav ? '已收藏' : '收藏政策'}</button>
        <button class="btn" id="applyBtn" style="flex:1"><i data-lucide="message-square"></i>在线咨询</button>
      </div>
    `;
    document.getElementById('favBtn').onclick = () => {
      const ss = Store.get();
      const i = ss.policyFavs.indexOf(p.id);
      if (i >= 0) { ss.policyFavs.splice(i, 1); toast('已取消收藏'); }
      else { ss.policyFavs.push(p.id); toast('已收藏'); }
      Store.set(ss);
    };
    document.getElementById('applyBtn').onclick = () => toast('客服将在 1 个工作日内联系您');
  });

  register('policyMatch', () => {
    setNav('企业政策匹配');
    const s = Store.get();
    $page.innerHTML = `
      <div class="card">
        <div class="title">企业画像</div>
        <div class="kv"><div class="k">企业名称</div><div class="v">${U.escapeHtml(s.currentUser.company)}</div></div>
        <div class="kv"><div class="k">认证状态</div><div class="v">${s.currentUser.authStatus === 'verified' ? '<span class="tag green">已认证</span>' : '<span class="tag orange">未认证</span>'}</div></div>
      </div>
      <div style="padding:16px"><button class="btn block" id="matchBtn"><i data-lucide="sparkles"></i>开始 AI 匹配</button></div>
      <div id="matchResult" style="padding:0 12px"></div>
    `;
    document.getElementById('matchBtn').onclick = () => {
      const ss = Store.get();
      ss.policyMatchLogs.unshift({
        id: Store.uid('PML'), userId: ss.currentUser.id, user: ss.currentUser.company,
        matchedCount: ss.policies.length, at: Date.now(),
      });
      Store.log('政策匹配', `${ss.currentUser.company} 触发 AI 匹配`, ss.currentUser.company);
      Store.set(ss);
      const matches = ss.policies.map(p => ({
        ...p, score: Math.round(60 + Math.random() * 35),
      })).sort((a, b) => b.score - a.score);
      const $r = document.getElementById('matchResult');
      $r.innerHTML = `
        <div class="section-head" style="margin-left:0">匹配到 ${matches.length} 项政策</div>
        ${matches.map(m => `
          <div class="policy-row" data-pid="${m.id}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div style="flex:1"><div class="pt">${U.escapeHtml(m.title)}</div>
              <div class="ps">${U.escapeHtml(m.summary)}</div></div>
              <div style="text-align:center"><div style="font-size:18px;color:#1ba258;font-weight:700">${m.score}</div><div style="font-size:10px;color:#999">匹配度</div></div>
            </div>
            <div class="pm"><span class="tag">${m.region}</span><span class="tag gray">${m.cate}</span></div>
          </div>
        `).join('')}
      `;
      $r.querySelectorAll('[data-pid]').forEach(el =>
        el.addEventListener('click', () => go('policyDetail', { id: el.dataset.pid }))
      );
      toast('AI 匹配完成');
    };
  });

  // ---------- 页面：AI 智能问答 ----------
  register('aiChat', () => {
    setNav('AI 智能助手');
    const chatHistory = [];

    const renderChat = () => {
      const $chatBox = document.getElementById('chatBox');
      $chatBox.innerHTML = chatHistory.map(msg => `
        <div class="chat-msg ${msg.role}">
          <div class="msg-avatar">${msg.role === 'user' ? '👤' : '🤖'}</div>
          <div class="msg-content">
            <div class="msg-text">${U.escapeHtml(msg.text)}</div>
            <div class="msg-time">${U.fmtDate(msg.time)}</div>
          </div>
        </div>
      `).join('');
      $chatBox.scrollTop = $chatBox.scrollHeight;
    };

    const sendMessage = () => {
      const $input = document.getElementById('chatInput');
      const text = $input.value.trim();
      if (!text) return;

      // 用户消息
      chatHistory.push({ role: 'user', text, time: Date.now() });
      $input.value = '';
      renderChat();

      // 模拟 AI 回复
      setTimeout(() => {
        let reply = '';
        if (text.includes('政策') || text.includes('补贴')) {
          reply = '根据您的企业情况，推荐以下政策：\n\n1. 湖北省科技型中小企业研发费用加计扣除\n2. 武汉市高新技术企业认定补贴\n3. 科技金融专项贷款\n\n您可以前往"政策专区"查看详情并申请。';
        } else if (text.includes('融资') || text.includes('贷款')) {
          reply = '企融通提供以下融资服务：\n\n· 科技贷：最高500万，利率优惠\n· 知识产权质押贷款\n· 政府担保基金\n\n建议先完成企业认证，我们会根据您的情况推荐最合适的融资方案。';
        } else if (text.includes('报告') || text.includes('尽调')) {
          reply = '我们提供7类AI大模型报告：\n\n· 企业尽调报告 - 全方位企业画像\n· 产业分析报告 - 行业趋势洞察\n· 经营风险报告 - 风险预警\n\n点击"报告"栏目查看详情并下单。';
        } else if (text.includes('认证') || text.includes('审核')) {
          reply = '企业认证流程：\n\n1. 进入"我的" → "企业信息"\n2. 上传营业执照和法人身份证\n3. 提交审核（1-3个工作日）\n\n认证后可享受更多服务和优惠政策。';
        } else {
          reply = '您好！我是企融通AI助手。\n\n我可以帮您：\n✓ 推荐适合的政策和补贴\n✓ 提供融资方案咨询\n✓ 解答报告和服务问题\n✓ 协助完成企业认证\n\n请问有什么可以帮您？';
        }

        chatHistory.push({ role: 'ai', text: reply, time: Date.now() });
        renderChat();
      }, 800);
    };

    $page.innerHTML = `
      <div class="ai-chat-container">
        <div class="chat-header">
          <div class="chat-header-info">
            <div class="chat-avatar">🤖</div>
            <div>
              <div class="chat-name">AI 智能助手</div>
              <div class="chat-status">在线</div>
            </div>
          </div>
        </div>

        <div class="chat-box" id="chatBox">
          <div class="chat-welcome">
            <div class="welcome-icon">👋</div>
            <div class="welcome-title">您好！我是企融通 AI 助手</div>
            <div class="welcome-desc">我可以帮您解答以下问题：</div>
            <div class="welcome-tags">
              <span class="tag" data-q="有哪些适合科技企业的政策？">政策咨询</span>
              <span class="tag" data-q="如何申请科技贷款？">融资方案</span>
              <span class="tag" data-q="企业尽调报告包含什么内容？">报告推荐</span>
              <span class="tag" data-q="企业认证需要什么材料？">认证指引</span>
            </div>
          </div>
        </div>

        <div class="chat-input-bar">
          <input class="chat-input" id="chatInput" placeholder="输入您的问题..." />
          <button class="btn" id="sendBtn"><i data-lucide="send"></i>发送</button>
        </div>
      </div>
    `;

    document.getElementById('sendBtn').onclick = sendMessage;
    document.getElementById('chatInput').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') sendMessage();
    });

    // 快捷问题
    $page.querySelectorAll('.welcome-tags .tag').forEach(tag => {
      tag.onclick = () => {
        document.getElementById('chatInput').value = tag.dataset.q;
        sendMessage();
      };
    });

    // 初始化图标
    if (window.lucide) {
      setTimeout(() => lucide.createIcons(), 0);
    }
  });

  // ---------- 页面：企业信息查询 ----------
  register('enterpriseQuery', ({ q }) => {
    setNav('企业信息查询');
    $page.innerHTML = `
      <div class="search-bar"><span>🔎</span><input id="eq" placeholder="输入企业名称 / 统一社会信用代码" value="${U.escapeHtml(q || '')}"/></div>
      <div style="padding:16px"><button class="btn block" id="qBtn"><i data-lucide="search"></i>立即查询</button></div>
      <div id="qResult" style="padding:0 12px"></div>
    `;
    const doQuery = () => {
      const query = document.getElementById('eq').value.trim();
      if (!query) { toast('请输入企业名称'); return; }
      const $r = document.getElementById('qResult');
      $r.innerHTML = `
        <div class="card">
          <div class="title">${U.escapeHtml(query)}</div>
          <div class="kv"><div class="k">统一社会信用代码</div><div class="v">9142**********${Math.floor(Math.random() * 1000)}</div></div>
          <div class="kv"><div class="k">法定代表人</div><div class="v">张某某</div></div>
          <div class="kv"><div class="k">注册资本</div><div class="v">${(Math.random() * 5000).toFixed(0)} 万元</div></div>
          <div class="kv"><div class="k">成立日期</div><div class="v">2018-03-12</div></div>
          <div class="kv"><div class="k">登记状态</div><div class="v"><span class="tag green">在营</span></div></div>
          <div class="kv"><div class="k">所属行业</div><div class="v">软件和信息技术服务业</div></div>
        </div>
        <div style="padding:0 12px"><div class="desc" style="font-size:12px;color:#999">数据来源：国家企业信用信息公示系统（演示）</div></div>
      `;
    };
    document.getElementById('qBtn').onclick = doQuery;
    document.getElementById('eq').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') doQuery();
    });
    // 如果有传入查询词，自动查询
    if (q) {
      setTimeout(doQuery, 100);
    }
  });

  // ---------- 页面：我的（profile） ----------
  register('profile', () => {
    setNav('我的');
    const s = Store.get();
    const u = s.currentUser;
    const favs = s.policyFavs.length;
    const isSvip = u.svipExpireAt > Date.now();
    const isVip = u.vipLevel === 'vip' && !isSvip;
    const fmtAic = (n) => (n || 0).toLocaleString();
    $page.innerHTML = `
      <div class="profile-head" id="profileHeadCard" style="cursor:pointer">
        <div class="name">
          ${U.escapeHtml(u.company)}
          ${isSvip ? '<span class="tag" style="background:linear-gradient(135deg,#D4AF37,#F4E4C1);color:#1A0F2E;font-size:11px;padding:2px 8px;margin-left:6px;font-weight:700"><i data-lucide="crown" style="width:10px;height:10px;vertical-align:middle"></i> SVIP</span>' : ''}
          ${isVip ? '<span class="tag" style="background:linear-gradient(135deg,#F97316,#EA580C);color:#FFF;font-size:11px;padding:2px 8px;margin-left:6px;font-weight:600"><i data-lucide="gem" style="width:10px;height:10px;vertical-align:middle"></i> VIP</span>' : ''}
        </div>
        <div class="sub">手机号 ${U.escapeHtml(u.phone)}</div>
        <div class="badge">${u.authStatus === 'verified' ? '✓ 已认证' : u.authStatus === 'pending' ? '审核中' : u.authStatus === 'rejected' ? '已驳回' : '未认证'}</div>
        <i data-lucide="chevron-right" style="position:absolute;right:16px;top:50%;transform:translateY(-50%);width:20px;height:20px;color:#999"></i>
      </div>
      <div class="section-head">会员管理</div>
      <div class="card" style="padding:0">
        <div class="list-item" data-go="aicDetail">
          <div class="body"><div class="t">AIC余额</div><div class="d">${fmtAic(u.aicBalance)} AIC</div></div>
          <div class="arrow">›</div>
        </div>
        ${isSvip ? `
          <div class="list-item" data-go="svipPlans">
            <div class="body">
              <div class="t" style="display:flex;align-items:center;gap:6px"><i data-lucide="crown" style="width:16px;height:16px;color:#D4AF37"></i>SVIP 尊享版</div>
              <div class="d">到期时间：${U.fmtDate(u.svipExpireAt, false)}</div>
            </div>
            <div class="arrow">›</div>
          </div>
        ` : `
          <div class="list-item" data-go="svipPlans">
            <div class="body">
              <div class="t" style="display:flex;align-items:center;gap:6px"><i data-lucide="crown" style="width:16px;height:16px;color:#D4AF37"></i>开通 SVIP 尊享版</div>
              <div class="d">全部增值服务免费使用</div>
            </div>
            <div class="arrow">›</div>
          </div>
        `}
        <div class="list-item" data-go="aicGrants">
          <div class="body"><div class="t">AIC赠送记录</div><div class="d">运营后台赠送明细</div></div>
          <div class="arrow">›</div>
        </div>
      </div>

      <div class="section-head">企业服务</div>
      <div class="card" style="padding:0">
        <div class="list-item" data-go="purchasedReports"><div class="body"><div class="t">我的报告库</div><div class="d">已购报告预览/下载</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="businessIntents"><div class="body"><div class="t">业务意向填报</div><div class="d">提交融资/合作意向</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="invoiceProfiles"><div class="body"><div class="t">发票管理</div><div class="d">抬头管理、开票申请、开票记录</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="policyFavs"><div class="body"><div class="t">政策收藏夹</div><div class="d">${favs} 条已收藏</div></div><div class="arrow">›</div></div>
      </div>

      <div class="section-head">账户</div>
      <div class="card" style="padding:0">
        <div class="list-item" data-go="security"><div class="body"><div class="t">账号安全</div><div class="d">手机号、密码、微信授权</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="about"><div class="body"><div class="t">关于 / 帮助</div><div class="d">版本、协议、客服联系</div></div><div class="arrow">›</div></div>
      </div>

      <div style="padding:12px">
        <button class="btn block muted" id="logoutBtn" style="padding:12px;font-size:14px">退出登录</button>
      </div>

      <div style="height:30px"></div>
    `;
    const profileHeadCard = document.getElementById('profileHeadCard');
    if (profileHeadCard) profileHeadCard.onclick = () => go('enterpriseInfo');
    $page.querySelectorAll('[data-go]').forEach(el =>
      el.addEventListener('click', () => go(el.dataset.go))
    );
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        const s = Store.get();
        s.isLoggedIn = false;
        s.ehbAuthToken = '';
        s.ehbAuthTime = 0;
        Store.set(s);
        toast('已退出登录');
        setTimeout(() => reset('login'), 600);
      };
    }
  });

  // AIC 余额详情
  register('aicDetail', () => {
    setNav('AIC余额');
    const u = Store.get().currentUser;
    const fmtAic = (n) => (n || 0).toLocaleString();
    $page.innerHTML = `
      <div class="card" style="text-align:center;padding:24px">
        <div style="font-size:13px;color:#999;margin-bottom:8px">AIC 余额</div>
        <div style="font-size:36px;font-weight:700;color:#EA580C">${fmtAic(u.aicBalance)}</div>
        <div style="font-size:13px;color:#C2410C;margin-top:4px">AIC</div>
      </div>
      <div class="card">
        <div class="kv"><div class="k">累计充值</div><div class="v">${fmtAic(u.aicTotalRecharged)} AIC</div></div>
        <div class="kv"><div class="k">累计消耗</div><div class="v">${fmtAic(u.aicTotalConsumed)} AIC</div></div>
        <div class="kv"><div class="k">赠送余额</div><div class="v">${fmtAic(u.aicGiftBalance || 0)} AIC</div></div>
        ${u.aicTotalGranted > 0 ? `<div class="kv"><div class="k">累计赠送</div><div class="v">${fmtAic(u.aicTotalGranted)} AIC</div></div>` : ''}
      </div>
      <div style="padding:0 12px">
        <div class="section-head">充值套餐</div>
        ${(Store.get().vipPlans || []).filter(p => p.status !== 'off').map(p => `
          <div class="card vip-plan-card" data-pid="${p.id}" style="cursor:pointer;border:1px solid #e8e8e8;padding:14px;margin-bottom:8px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div>
                <div style="font-size:14px;font-weight:600;color:#111">${p.name}</div>
                <div style="font-size:12px;color:#999;margin-top:2px">${p.desc}</div>
              </div>
              <div style="text-align:right">
                <div style="font-size:18px;font-weight:700;color:#EA580C">¥${p.amount}</div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    $page.querySelectorAll('.vip-plan-card').forEach(card => {
      card.onclick = () => {
        const pid = card.dataset.pid;
        const plan = (Store.get().vipPlans || []).find(p => p.id === pid);
        if (!plan) return;
        signVipContract({
          name: plan.name,
          price: plan.amount,
          aic: plan.aic,
          kind: 'vip',
        }, () => {
          const s = Store.get();
          const now = Date.now();
          const contractId = Store.uid('CT');
          const orderId = Store.uid('VIP');
          const tradeNo = 'WX' + now;
          s.currentUser.aicBalance += plan.aic;
          s.currentUser.aicTotalRecharged += plan.aic;
          if (!s.currentUser.vipLevel || s.currentUser.vipLevel === 'none') s.currentUser.vipLevel = 'vip';
          s.vipOrders = s.vipOrders || [];
          s.vipOrders.unshift({
            id: orderId, kind: 'vip', userId: s.currentUser.id, user: s.currentUser.company,
            planName: plan.name, amount: plan.amount, aic: plan.aic,
            payStatus: 'paid', payMethod: '微信支付', tradeNo, createdAt: now, paidAt: now,
          });
          s.payFlows.unshift({ id: Store.uid('F'), tradeNo, orderId, amount: plan.amount, method: '微信支付', paidAt: now, source: 'callback' });
          s.contracts.unshift({
            id: contractId, orderId, templateId: 'CTPL3', userId: s.currentUser.id,
            user: s.currentUser.company, signedAt: now, sealed: true,
          });
          Store.log('AIC充值', `充值 ${plan.amount} 元，到账 ${plan.aic} AIC`, s.currentUser.company);
          Store.set(s);
          toast(`充值成功！到账 ${plan.aic} AIC`);
          setTimeout(() => reset('aicDetail'), 600);
        });
      };
    });
    if (window.lucide) lucide.createIcons();
  });

  // SVIP 会员方案
  register('svipPlans', () => {
    setNav('SVIP 尊享版');
    const u = Store.get().currentUser;
    const isSvip = u.svipExpireAt > Date.now();
    $page.innerHTML = `
      <div class="card" style="text-align:center;padding:20px">
        <i data-lucide="crown" style="width:40px;height:40px;color:#D4AF37"></i>
        <div style="font-size:18px;font-weight:700;color:#111;margin-top:8px">SVIP 尊享版</div>
        <div style="font-size:13px;color:#888;margin-top:4px">全部增值服务免费使用</div>
        ${isSvip ? `<div style="margin-top:12px;font-size:14px;color:#D4AF37;font-weight:600">到期时间：${U.fmtDate(u.svipExpireAt, false)}</div>` : ''}
      </div>
      <div style="padding:0 12px">
        <div class="card svip-plan-card" data-name="SVIP 月卡" data-price="299" data-duration="30" style="border:1px solid #D4AF37;text-align:center;cursor:pointer">
          <div style="font-size:13px;color:#888;margin-bottom:4px">月卡</div>
          <div style="font-size:24px;font-weight:700;color:#111">¥299</div>
          <div style="font-size:12px;color:#999;margin-top:2px">30天有效</div>
        </div>
        <div class="card svip-plan-card" data-name="SVIP 季卡" data-price="799" data-duration="90" style="border:1px solid #D4AF37;text-align:center;cursor:pointer">
          <div style="font-size:13px;color:#888;margin-bottom:4px">季卡 <span class="tag orange">推荐</span></div>
          <div style="font-size:24px;font-weight:700;color:#111">¥799</div>
          <div style="font-size:12px;color:#999;margin-top:2px">90天有效 · 省 ¥98</div>
        </div>
        <div class="card svip-plan-card" data-name="SVIP 年卡" data-price="2599" data-duration="365" style="border:1px solid #D4AF37;text-align:center;cursor:pointer">
          <div style="font-size:13px;color:#888;margin-bottom:4px">年卡</div>
          <div style="font-size:24px;font-weight:700;color:#111">¥2,599</div>
          <div style="font-size:12px;color:#999;margin-top:2px">365天有效 · 省 ¥989</div>
        </div>
      </div>
    `;
    const handleBuy = (planName, price, duration) => {
      signVipContract({ name: planName, price, duration, kind: 'svip' }, () => {
        const s = Store.get();
        const now = Date.now();
        const contractId = Store.uid('CT');
        const orderId = Store.uid('SVP');
        const tradeNo = 'WX' + now;
        const currentExpire = s.currentUser.svipExpireAt > now ? s.currentUser.svipExpireAt : now;
        s.currentUser.svipExpireAt = currentExpire + duration * 86400000;
        s.svipOrders = s.svipOrders || [];
        s.svipOrders.unshift({
          id: orderId, kind: 'svip', userId: s.currentUser.id, user: s.currentUser.company,
          planName, amount: price, duration, payStatus: 'paid', payMethod: '微信支付',
          tradeNo, createdAt: now, paidAt: now, effectiveTo: s.currentUser.svipExpireAt,
        });
        s.payFlows.unshift({ id: Store.uid('F'), tradeNo, orderId, amount: price, method: '微信支付', paidAt: now, source: 'callback' });
        s.contracts.unshift({
          id: contractId, orderId, templateId: 'CTPL4', userId: s.currentUser.id,
          user: s.currentUser.company, signedAt: now, sealed: true,
        });
        Store.log('SVIP开通', `购买 ${planName}，有效期至 ${new Date(s.currentUser.svipExpireAt).toLocaleDateString('zh-CN')}`, s.currentUser.company);
        Store.set(s);
        toast(`恭喜！${planName} 已开通`);
        setTimeout(() => reset('svipPlans'), 600);
      });
    };
    $page.querySelectorAll('.svip-plan-card').forEach(card => {
      card.onclick = () => {
        const { name, price, duration } = card.dataset;
        handleBuy(name, parseInt(price), parseInt(duration));
      };
    });
    if (window.lucide) lucide.createIcons();
  });

  register('enterpriseInfo', () => {
    setNav('企业信息', { text: '编辑', onClick: () => editEnterprise() });
    const s = Store.get();
    const u = s.currentUser;
    $page.innerHTML = `
      <div class="card">
        <div class="kv"><div class="k">企业名称</div><div class="v">${U.escapeHtml(u.company)}</div></div>
        <div class="kv"><div class="k">统一社会信用代码</div><div class="v">${U.escapeHtml(u.creditCode)}</div></div>
        <div class="kv"><div class="k">联系人</div><div class="v">${U.escapeHtml(u.contact)}</div></div>
        <div class="kv"><div class="k">手机号</div><div class="v">${U.escapeHtml(u.phone)}</div></div>
      </div>
      <div class="card">
        <div class="title">认证状态</div>
        <div style="margin-top:10px">${u.authStatus === 'verified' ? '<span class="tag green">已认证</span>' : u.authStatus === 'pending' ? '<span class="tag orange">审核中</span>' : u.authStatus === 'rejected' ? '<span class="tag red">已驳回</span>' : '<span class="tag gray">未认证</span>'}</div>
        ${u.authStatus === 'rejected' && u.authNote ? `<div class="desc" style="margin-top:8px">驳回原因：${U.escapeHtml(u.authNote)}</div>` : ''}
        <div class="title" style="margin-top:14px">资质文件</div>
        <div style="margin-top:8px;font-size:13px;color:#555">${u.authMaterials.length ? u.authMaterials.map(f => '📎 ' + U.escapeHtml(f)).join('<br>') : '<span style="color:#aaa">尚未上传</span>'}</div>
        ${u.authStatus !== 'verified' ? `<button class="btn block" id="submitAuth" style="margin-top:14px"><i data-lucide="${u.authStatus === 'pending' ? 'x-circle' : 'check-circle'}"></i>${u.authStatus === 'pending' ? '撤销审核' : '提交认证'}</button>` : ''}
      </div>
    `;
    const sb = document.getElementById('submitAuth');
    if (sb) sb.onclick = () => {
      const ss = Store.get();
      if (ss.currentUser.authStatus === 'pending') {
        ss.currentUser.authStatus = 'unverified';
        ss.users.find(x => x.id === ss.currentUser.id).authStatus = 'unverified';
        Store.log('撤销认证', `${ss.currentUser.company} 撤销认证申请`, ss.currentUser.company);
        Store.set(ss); toast('已撤销'); return;
      }
      ss.currentUser.authStatus = 'pending';
      ss.currentUser.authMaterials = ['营业执照.pdf', '法人身份证.pdf'];
      const u2 = ss.users.find(x => x.id === ss.currentUser.id);
      if (u2) u2.authStatus = 'pending';
      Store.log('提交认证', `${ss.currentUser.company} 提交企业认证`, ss.currentUser.company);
      Store.set(ss);
      toast('已提交认证，等待审核');
    };
  });

  function editEnterprise() {
    const u = Store.get().currentUser;
    openModal(`
      <div class="field" style="padding:0"><label>企业名称</label><input class="input" id="ec" value="${U.escapeHtml(u.company)}"/></div>
      <div class="field" style="padding:0"><label>联系人</label><input class="input" id="ek" value="${U.escapeHtml(u.contact)}"/></div>
      <div class="field" style="padding:0"><label>手机号</label><input class="input" id="ep" value="${U.escapeHtml(u.phone)}"/></div>
      <button class="btn block" id="saveE"><i data-lucide="save"></i>保存</button>
    `, '编辑企业信息');
    document.getElementById('saveE').onclick = () => {
      const ss = Store.get();
      ss.currentUser.company = document.getElementById('ec').value.trim() || ss.currentUser.company;
      ss.currentUser.contact = document.getElementById('ek').value.trim() || ss.currentUser.contact;
      ss.currentUser.phone = document.getElementById('ep').value.trim() || ss.currentUser.phone;
      const u2 = ss.users.find(x => x.id === ss.currentUser.id);
      if (u2) { u2.company = ss.currentUser.company; u2.phone = ss.currentUser.phone; }
      Store.set(ss);
      closeModal();
      toast('已保存');
    };
  }

  // 订单中心
  register('orders', () => {
    setNav('订单中心');
    const s = Store.get();
    const orders = s.orders.filter(o => o.userId === s.currentUser.id);
    const vasOrders = s.vasOrders.filter(o => o.userId === s.currentUser.id);
    let tab = 'report';
    const draw = () => {
      const $l = document.getElementById('oList');
      const list = tab === 'report' ? orders : vasOrders;
      if (!list.length) { $l.innerHTML = '<div class="empty">暂无订单</div>'; return; }
      if (tab === 'report') {
        $l.innerHTML = list.map(o => `
          <div class="card" data-oid="${o.id}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div class="title" style="flex:1">${U.escapeHtml(o.refName)}</div>
              ${o.payStatus === 'paid' && o.status === 'completed' ? '<span class="tag green">已完成</span>' :
                o.payStatus === 'unpaid' && o.status !== 'cancelled' ? '<span class="tag orange">待支付</span>' :
                o.status === 'cancelled' ? '<span class="tag gray">已取消</span>' : '<span class="tag">' + o.status + '</span>'}
            </div>
            <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
            <div class="kv"><div class="k">金额</div><div class="v price-big">${U.fmtMoney(o.amount)}</div></div>
            <div class="kv"><div class="k">下单时间</div><div class="v">${U.fmtDate(o.createdAt)}</div></div>
            ${o.payStatus === 'unpaid' && o.status !== 'cancelled' ? `<div style="margin-top:8px;display:flex;gap:8px;justify-content:flex-end"><button class="btn sm muted" data-cancel="${o.id}"><i data-lucide="x"></i>取消</button><button class="btn sm" data-pay="${o.id}"><i data-lucide="credit-card"></i>去支付</button></div>` : ''}
            ${o.payStatus === 'paid' && !o.invoiceId ? `<div style="margin-top:8px;text-align:right"><button class="btn sm ghost" data-invoice="${o.id}"><i data-lucide="receipt"></i>申请发票</button></div>` : ''}
          </div>
        `).join('');
      } else {
        $l.innerHTML = list.map(o => `
          <div class="card">
            <div class="title">${U.escapeHtml(o.serviceName)}</div>
            <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
            <div class="kv"><div class="k">金额</div><div class="v">${U.fmtMoney(o.amount)}</div></div>
            <div class="kv"><div class="k">服务进度</div><div class="v">${({ pending: '待处理', in_progress: '进行中', completed: '已完成', closed: '已关闭' })[o.progress] || o.progress}</div></div>
            <div class="kv"><div class="k">需求说明</div><div class="v">${U.escapeHtml(o.note || '-')}</div></div>
          </div>
        `).join('');
      }
      $l.querySelectorAll('[data-oid]').forEach(el =>
        el.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') return; go('orderDetail', { id: el.dataset.oid }); })
      );
      $l.querySelectorAll('[data-pay]').forEach(b => b.onclick = (e) => { e.stopPropagation(); go('payOrder', { id: b.dataset.pay }); });
      $l.querySelectorAll('[data-cancel]').forEach(b => b.onclick = (e) => {
        e.stopPropagation();
        const ss = Store.get();
        const o = ss.orders.find(x => x.id === b.dataset.cancel);
        if (o) { o.status = 'cancelled'; Store.log('用户取消订单', o.id, ss.currentUser.company); Store.set(ss); toast('已取消'); }
      });
      $l.querySelectorAll('[data-invoice]').forEach(b => b.onclick = (e) => { e.stopPropagation(); go('invoiceApply', { orderId: b.dataset.invoice }); });
    };
    $page.innerHTML = `
      <div class="scroll-x" id="oTabs">
        <div class="chip active" data-t="report">报告订单 (${orders.length})</div>
        <div class="chip" data-t="vas">服务订单 (${vasOrders.length})</div>
      </div>
      <div style="padding:0 12px;margin-top:8px" id="oList"></div>
    `;
    document.getElementById('oTabs').addEventListener('click', (e) => {
      const c = e.target.closest('.chip'); if (!c) return;
      tab = c.dataset.t;
      [...e.currentTarget.children].forEach(x => x.classList.toggle('active', x.dataset.t === tab));
      draw();
    });
    draw();
  });

  register('orderDetail', ({ id }) => {
    setNav('订单详情');
    const s = Store.get();
    const o = s.orders.find(x => x.id === id);
    if (!o) { $page.innerHTML = '<div class="empty">订单不存在</div>'; return; }
    const ct = s.contracts.find(c => c.orderId === id);
    const inv = s.invoices.find(i => i.orderId === id);
    const tplCt = s.contractTemplates.find(t => t.id === ct?.templateId);
    $page.innerHTML = `
      <div class="card">
        <div class="title">${U.escapeHtml(o.refName)}</div>
        <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
        <div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(o.target || '-')}</div></div>
        <div class="kv"><div class="k">金额</div><div class="v price-big">${U.fmtMoney(o.amount)}</div></div>
        <div class="kv"><div class="k">支付状态</div><div class="v">${o.payStatus === 'paid' ? '<span class="tag green">已支付</span>' : '<span class="tag orange">未支付</span>'}</div></div>
        <div class="kv"><div class="k">订单状态</div><div class="v">${o.status}</div></div>
        <div class="kv"><div class="k">下单时间</div><div class="v">${U.fmtDate(o.createdAt)}</div></div>
        ${o.paidAt ? `<div class="kv"><div class="k">支付时间</div><div class="v">${U.fmtDate(o.paidAt)}</div></div>` : ''}
        ${o.tradeNo ? `<div class="kv"><div class="k">交易号</div><div class="v">${o.tradeNo}</div></div>` : ''}
      </div>
      ${ct ? `
      <div class="card">
        <div class="title">📄 电子合同</div>
        <div class="kv"><div class="k">合同号</div><div class="v">${ct.id}</div></div>
        <div class="kv"><div class="k">签署时间</div><div class="v">${U.fmtDate(ct.signedAt)}</div></div>
        <div class="kv"><div class="k">是否盖章</div><div class="v">${ct.sealed ? '<span class="tag green">已盖章</span>' : '<span class="tag orange">未盖章</span>'}</div></div>
        <button class="btn ghost sm" id="viewCt2" style="margin-top:8px"><i data-lucide="file-text"></i>查看合同</button>
      </div>` : ''}
      ${inv ? `
      <div class="card">
        <div class="title">🧾 发票信息</div>
        <div class="kv"><div class="k">发票抬头</div><div class="v">${U.escapeHtml(inv.title)}</div></div>
        <div class="kv"><div class="k">发票号</div><div class="v">${inv.no}</div></div>
        <div class="kv"><div class="k">开票时间</div><div class="v">${U.fmtDate(inv.issuedAt)}</div></div>
      </div>` : (o.payStatus === 'paid' ? `<div style="padding:16px"><button class="btn block" id="askInv"><i data-lucide="receipt"></i>申请开发票</button></div>` : '')}
    `;
    const v = document.getElementById('viewCt2');
    if (v) v.onclick = () => {
      const content = (tplCt?.content || '').replace('{{company}}', o.user).replace('{{product}}', o.refName);
      openModal(`<pre style="white-space:pre-wrap;font-size:12px;color:#333;line-height:1.7">${U.escapeHtml(content)}

----- 已电子签章 -----
甲方：${o.user}
乙方：企融通 [电子章]
时间：${U.fmtDate(ct.signedAt)}</pre>
      <button class="btn block" onclick="document.getElementById('modalMask').classList.remove('show')"><i data-lucide="x"></i>关闭</button>`, '电子合同');
    };
    const ai = document.getElementById('askInv'); if (ai) ai.onclick = () => go('invoiceApply', { orderId: o.id });
  });

  // 已购报告
  register('purchasedReports', () => {
    setNav('我的报告库');
    const s = Store.get();
    const list = s.purchasedReports;
    $page.innerHTML = list.length ? `<div style="padding:12px">
      ${list.map(p => `
        <div class="card">
          <div class="title">${U.escapeHtml(p.reportName)}</div>
          <div class="kv"><div class="k">分析对象</div><div class="v">${U.escapeHtml(p.target || '-')}</div></div>
          <div class="kv"><div class="k">购买时间</div><div class="v">${U.fmtDate(p.purchasedAt)}</div></div>
          <div style="margin-top:10px;display:flex;gap:8px">
            <button class="btn ghost sm" data-pre="${p.id}"><i data-lucide="eye"></i>在线预览</button>
            <button class="btn sm" data-dl="${p.id}"><i data-lucide="download"></i>下载 PDF</button>
          </div>
        </div>
      `).join('')}
    </div>` : '<div class="empty">暂无已购报告</div>';
    $page.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => {
      const r = list.find(x => x.id === b.dataset.pre);
      openModal(`<div style="font-size:13px;line-height:1.8;color:#333">
        <h3 style="margin:0 0 10px">${U.escapeHtml(r.reportName)}</h3>
        <div><strong>分析对象</strong>：${U.escapeHtml(r.target)}</div>
        <p>本报告基于公开工商数据、司法数据、招投标数据、舆情数据，由 AI 大模型综合分析输出。</p>
        <p>一、企业概览：注册资本充足，经营状态正常。</p>
        <p>二、经营状况：营业收入近三年保持稳定增长，利润率高于行业均值。</p>
        <p>三、风险评估：暂未发现重大涉诉/经营异常风险。</p>
        <p>...（完整内容见 PDF 下载）</p>
      </div>`, '报告预览');
    });
    $page.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => toast('PDF 已开始下载（演示）'));
  });

  // 政策收藏
  register('policyFavs', () => {
    setNav('政策收藏夹');
    const s = Store.get();
    const list = s.policies.filter(p => s.policyFavs.includes(p.id));
    $page.innerHTML = list.length ? `<div style="padding:12px">
      ${list.map(p => `
        <div class="policy-row" data-pid="${p.id}">
          <div class="pt">${U.escapeHtml(p.title)}</div>
          <div class="ps">${U.escapeHtml(p.summary)}</div>
          <div class="pm"><span class="tag">${p.region}</span><span class="tag gray">${p.cate}</span></div>
        </div>
      `).join('')}
    </div>` : '<div class="empty">暂无收藏的政策</div>';
    $page.querySelectorAll('[data-pid]').forEach(el => el.onclick = () => go('policyDetail', { id: el.dataset.pid }));
  });

  // 发票
  register('invoiceProfiles', () => {
    setNav('发票管理', { text: '+ 抬头', onClick: () => editInvoiceProfile() });
    const s = Store.get();
    const list = s.invoiceProfiles.filter(p => p.userId === s.currentUser.id);
    $page.innerHTML = `
      <div class="section-head" style="margin-top:8px">发票抬头</div>
      <div style="padding:0 12px">
        ${list.length ? list.map(p => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div class="title">${U.escapeHtml(p.title)} ${p.isDefault ? '<span class="tag green">默认</span>' : ''}</div>
              <button class="btn sm muted" data-edit="${p.id}">编辑</button>
            </div>
            <div class="kv"><div class="k">税号</div><div class="v">${U.escapeHtml(p.taxNo)}</div></div>
            <div class="kv"><div class="k">地址电话</div><div class="v">${U.escapeHtml(p.address)} ${U.escapeHtml(p.phone)}</div></div>
            <div class="kv"><div class="k">开户行</div><div class="v">${U.escapeHtml(p.bank)} ${U.escapeHtml(p.bankNo)}</div></div>
            ${!p.isDefault ? `<div style="margin-top:8px;text-align:right"><button class="btn sm ghost" data-default="${p.id}"><i data-lucide="check"></i>设为默认</button></div>` : ''}
          </div>
        `).join('') : '<div class="empty">尚未添加抬头</div>'}
      </div>
      <div class="section-head">开票申请记录</div>
      <div style="padding:0 12px" id="invList"></div>
      <div class="section-head">已开票记录</div>
      <div style="padding:0 12px" id="invDoneList"></div>
    `;
    const reqs = s.invoiceRequests.filter(r => r.userId === s.currentUser.id);
    const invs = s.invoices.filter(i => i.userId === s.currentUser.id);
    document.getElementById('invList').innerHTML = reqs.length ? reqs.map(r => `
      <div class="card">
        <div class="kv"><div class="k">订单</div><div class="v">${r.orderId}</div></div>
        <div class="kv"><div class="k">抬头</div><div class="v">${U.escapeHtml(r.title)}</div></div>
        <div class="kv"><div class="k">金额</div><div class="v">${U.fmtMoney(r.amount)}</div></div>
        <div class="kv"><div class="k">状态</div><div class="v">${({ pending: '<span class="tag orange">待审核</span>', approved: '<span class="tag green">已开票</span>', rejected: '<span class="tag red">已驳回</span>' })[r.status]}</div></div>
        ${r.note ? `<div class="kv"><div class="k">备注</div><div class="v">${U.escapeHtml(r.note)}</div></div>` : ''}
      </div>
    `).join('') : '<div class="empty">暂无申请</div>';
    document.getElementById('invDoneList').innerHTML = invs.length ? invs.map(i => `
      <div class="card">
        <div class="kv"><div class="k">发票号</div><div class="v">${i.no}</div></div>
        <div class="kv"><div class="k">抬头</div><div class="v">${U.escapeHtml(i.title)}</div></div>
        <div class="kv"><div class="k">金额</div><div class="v">${U.fmtMoney(i.amount)}</div></div>
        <div class="kv"><div class="k">开票时间</div><div class="v">${U.fmtDate(i.issuedAt)}</div></div>
        <div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm ghost" data-mail="${i.id}"><i data-lucide="mail"></i>重发邮件</button><button class="btn sm" data-pdf="${i.id}"><i data-lucide="download"></i>下载 PDF</button></div>
      </div>
    `).join('') : '<div class="empty">暂无发票</div>';
    $page.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editInvoiceProfile(b.dataset.edit));
    $page.querySelectorAll('[data-default]').forEach(b => b.onclick = () => {
      const ss = Store.get();
      ss.invoiceProfiles.forEach(p => { if (p.userId === ss.currentUser.id) p.isDefault = (p.id === b.dataset.default); });
      Store.set(ss); toast('已设为默认');
    });
    $page.querySelectorAll('[data-mail]').forEach(b => b.onclick = () => toast('已发送至邮箱'));
    $page.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => toast('PDF 已开始下载'));
  });

  function editInvoiceProfile(id) {
    const s = Store.get();
    const p = id ? s.invoiceProfiles.find(x => x.id === id) : { id: '', userId: s.currentUser.id, isDefault: false, title: '', taxNo: '', address: '', phone: '', bank: '', bankNo: '' };
    openModal(`
      <div class="field" style="padding:0"><label>发票抬头</label><input class="input" id="ipt" value="${U.escapeHtml(p.title)}"/></div>
      <div class="field" style="padding:0"><label>纳税人识别号</label><input class="input" id="ipx" value="${U.escapeHtml(p.taxNo)}"/></div>
      <div class="field" style="padding:0"><label>地址</label><input class="input" id="ipa" value="${U.escapeHtml(p.address)}"/></div>
      <div class="field" style="padding:0"><label>电话</label><input class="input" id="ipp" value="${U.escapeHtml(p.phone)}"/></div>
      <div class="field" style="padding:0"><label>开户行</label><input class="input" id="ipb" value="${U.escapeHtml(p.bank)}"/></div>
      <div class="field" style="padding:0"><label>账号</label><input class="input" id="ipn" value="${U.escapeHtml(p.bankNo)}"/></div>
      <button class="btn block" id="saveIp"><i data-lucide="save"></i>保存</button>
    `, id ? '编辑抬头' : '新增抬头');
    document.getElementById('saveIp').onclick = () => {
      const title = document.getElementById('ipt').value.trim();
      const taxNo = document.getElementById('ipx').value.trim();
      if (!title || !taxNo) { toast('抬头和税号必填'); return; }
      const ss = Store.get();
      if (id) {
        const t = ss.invoiceProfiles.find(x => x.id === id);
        Object.assign(t, { title, taxNo, address: document.getElementById('ipa').value.trim(), phone: document.getElementById('ipp').value.trim(), bank: document.getElementById('ipb').value.trim(), bankNo: document.getElementById('ipn').value.trim() });
      } else {
        const np = { id: Store.uid('IP'), userId: ss.currentUser.id, isDefault: ss.invoiceProfiles.filter(x => x.userId === ss.currentUser.id).length === 0, title, taxNo, address: document.getElementById('ipa').value.trim(), phone: document.getElementById('ipp').value.trim(), bank: document.getElementById('ipb').value.trim(), bankNo: document.getElementById('ipn').value.trim() };
        ss.invoiceProfiles.push(np);
      }
      Store.set(ss); closeModal(); toast('已保存');
    };
  }

  register('invoiceApply', ({ orderId }) => {
    setNav('申请开发票');
    const s = Store.get();
    const o = s.orders.find(x => x.id === orderId);
    if (!o) { $page.innerHTML = '<div class="empty">订单不存在</div>'; return; }
    const profiles = s.invoiceProfiles.filter(p => p.userId === s.currentUser.id);
    let pickedId = (profiles.find(p => p.isDefault) || profiles[0])?.id;
    const draw = () => {
      $page.innerHTML = `
        <div class="card">
          <div class="kv"><div class="k">订单号</div><div class="v">${o.id}</div></div>
          <div class="kv"><div class="k">商品</div><div class="v">${U.escapeHtml(o.refName)}</div></div>
          <div class="kv"><div class="k">开票金额</div><div class="v price-big">${U.fmtMoney(o.amount)}</div></div>
        </div>
        <div class="section-head">选择发票抬头</div>
        <div style="padding:0 12px">
          ${profiles.map(p => `
            <div class="card" style="border:1px solid ${pickedId === p.id ? '#4a6cf7' : 'transparent'}" data-pid="${p.id}">
              <div class="title">${U.escapeHtml(p.title)} ${p.isDefault ? '<span class="tag green">默认</span>' : ''}</div>
              <div class="kv"><div class="k">税号</div><div class="v">${U.escapeHtml(p.taxNo)}</div></div>
            </div>
          `).join('')}
          ${!profiles.length ? '<div class="empty">请先在「我的-发票管理」添加抬头</div>' : ''}
        </div>
        <div class="field"><label>接收邮箱</label><input class="input" id="iemail" placeholder="邮箱（接收电子发票）" /></div>
        <div class="bottom-bar"><button class="btn block" id="submitInv"><i data-lucide="send"></i>提交申请</button></div>
      `;
      $page.querySelectorAll('[data-pid]').forEach(c => c.onclick = () => { pickedId = c.dataset.pid; draw(); });
      document.getElementById('submitInv').onclick = () => {
        if (!pickedId) { toast('请选择抬头'); return; }
        const email = document.getElementById('iemail').value.trim();
        if (!email) { toast('请填写邮箱'); return; }
        const ss = Store.get();
        const p = ss.invoiceProfiles.find(x => x.id === pickedId);
        const req = {
          id: Store.uid('IR'), orderId: o.id, userId: ss.currentUser.id, user: ss.currentUser.company,
          title: p.title, taxNo: p.taxNo, amount: o.amount, email, status: 'pending',
          createdAt: Date.now(), note: '',
        };
        ss.invoiceRequests.unshift(req);
        Store.log('开票申请', `订单 ${o.id} 申请开票`, ss.currentUser.company);
        Store.set(ss);
        toast('已提交，等待审核');
        setTimeout(back, 600);
      };
    };
    draw();
  });

  // 安全
  register('security', () => {
    setNav('账号安全');
    const u = Store.get().currentUser;
    $page.innerHTML = `
      <div class="card" style="padding:0">
        <div class="list-item"><div class="body"><div class="t">手机号</div><div class="d">${U.escapeHtml(u.phone)}</div></div><div class="arrow">›</div></div>
        <div class="list-item"><div class="body"><div class="t">登录密码</div><div class="d">建议每 90 天更换一次</div></div><div class="arrow">›</div></div>
        <div class="list-item"><div class="body"><div class="t">微信授权</div><div class="d">已绑定微信</div></div><div class="arrow">›</div></div>
      </div>
    `;
    $page.querySelectorAll('.list-item').forEach(el => el.onclick = () => toast('演示项'));
  });

  register('about', () => {
    setNav('关于 / 帮助');
    const s = Store.get();
    $page.innerHTML = `
      <div class="card">
        <div class="title">企融通小程序</div>
        <div class="kv"><div class="k">版本</div><div class="v">v${s.version}</div></div>
        <div class="kv"><div class="k">客服电话</div><div class="v">400-888-0000</div></div>
        <div class="kv"><div class="k">客服邮箱</div><div class="v">support@qrt-service.cn</div></div>
      </div>
      <div class="card" style="padding:0">
        <div class="list-item"><div class="body"><div class="t">用户协议</div></div><div class="arrow">›</div></div>
        <div class="list-item"><div class="body"><div class="t">隐私政策</div></div><div class="arrow">›</div></div>
        <div class="list-item"><div class="body"><div class="t">常见问题</div></div><div class="arrow">›</div></div>
        <div class="list-item" id="resetBtn" style="color:#f56c6c"><div class="body"><div class="t" style="color:#f56c6c">重置演示数据</div><div class="d">清空所有演示数据</div></div><div class="arrow">›</div></div>
      </div>
    `;
    document.getElementById('resetBtn').onclick = () => {
      if (!confirm('确定重置所有演示数据？')) return;
      Store.reset(); toast('已重置'); setTimeout(() => reset('home'), 400);
    };
    $page.querySelectorAll('.list-item:not(#resetBtn)').forEach(el => el.onclick = () => toast('演示项'));
  });

  // ---------- 页面：AIC赠送记录 ----------
  register('aicGrants', () => {
    setNav('AIC赠送记录');
    const s = Store.get();
    const grants = (s.aicGrants || []).filter(g => g.userId === s.currentUser.id);
    $page.innerHTML = `
      <div class="card" style="text-align:center;padding:20px">
        <div style="font-size:13px;color:#999">累计获赠 AIC</div>
        <div style="font-size:32px;font-weight:700;color:#f57c00;margin-top:4px">${grants.reduce((sum, g) => sum + (g.amount || 0), 0).toFixed(1)}</div>
      </div>
      <div class="section-head">赠送明细</div>
      <div class="card" style="padding:0">
        ${grants.length ? grants.sort((a, b) => b.grantedAt - a.grantedAt).map(g => `
          <div class="list-item">
            <div class="body">
              <div class="t">+${(g.amount || 0).toFixed(1)} AIC</div>
              <div class="d">${g.note || '平台赠送'} · ${U.fmtDate(g.grantedAt, false)}</div>
            </div>
          </div>
        `).join('') : '<div class="list-item"><div class="body"><div class="t" style="color:#bbb">暂无赠送记录</div></div></div>'}
      </div>
    `;
  });

  // ---------- 页面：业务意向填报 ----------
  register('businessIntents', () => {
    setNav('业务意向填报');
    const render = () => {
      $page.innerHTML = `
        <div class="section-head">新增意向</div>
        <div class="card">
          <div class="field"><label>银行名称</label><input class="input" id="biOrg" placeholder="如：招商银行武汉分行"/></div>
          <div class="field"><label>到期金额（万元）</label><input class="input" type="number" id="biAmt" placeholder="如：500"/></div>
          <div class="field"><label>到期日</label><input class="input" type="date" id="biExpire"/></div>
          <button class="btn block" id="biSubmit" style="background:#1976d2;color:#fff;border:none;padding:12px;font-size:14px;margin-top:8px">提交意向</button>
        </div>
      `;
      document.getElementById('biSubmit').onclick = () => {
        const orgName = (document.getElementById('biOrg').value || '').trim();
        const amtVal = parseFloat((document.getElementById('biAmt').value || '').trim());
        const expireDate = (document.getElementById('biExpire').value || '').trim();
        if (!orgName) { toast('请输入银行名称'); return; }
        const ss = Store.get();
        ss.businessIntents = ss.businessIntents || [];
        ss.businessIntents.unshift({
          id: Store.uid('BI'),
          userId: ss.currentUser.id,
          company: ss.currentUser.company,
          orgName,
          amount: isNaN(amtVal) ? 0 : Math.round(amtVal * 10000),
          expireDate: expireDate ? new Date(expireDate).getTime() : null,
          createdAt: Date.now(),
        });
        Store.log('业务意向填报', `${orgName}${amtVal > 0 ? ' ' + amtVal + '万元' : ''}`, ss.currentUser.company);
        Store.set(ss);
        toast('提交成功');
        render();
      };
    };
    render();
  });

  // ==================== 登录页 ====================
  register('login', () => {
    setNav('企业认证');
    $tabBar.style.display = 'none';
    $page.innerHTML = `
      <div style="padding:24px 20px">
        <div style="text-align:center;margin-bottom:28px">
          <div style="font-size:22px;font-weight:700;color:#111;margin-bottom:6px">企业认证</div>
          <div style="font-size:13px;color:#888">请填写企业信息，前往鄂汇办完成认证</div>
        </div>
        <div class="field" style="margin-bottom:14px">
          <label style="display:block;font-size:13px;color:#555;margin-bottom:6px;font-weight:500">企业名称</label>
          <input id="lgCompany" class="input" placeholder="请输入企业全称" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:14px;outline:none" />
        </div>
        <div class="field" style="margin-bottom:14px">
          <label style="display:block;font-size:13px;color:#555;margin-bottom:6px;font-weight:500">统一社会信用代码</label>
          <input id="lgCreditCode" class="input" placeholder="请输入18位统一社会信用代码" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:14px;outline:none" maxlength="18" />
        </div>
        <div class="field" style="margin-bottom:14px">
          <label style="display:block;font-size:13px;color:#555;margin-bottom:6px;font-weight:500">企业联系人</label>
          <input id="lgContact" class="input" placeholder="请输入联系人姓名" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:14px;outline:none" />
        </div>
        <div class="field" style="margin-bottom:24px">
          <label style="display:block;font-size:13px;color:#555;margin-bottom:6px;font-weight:500">联系电话</label>
          <input id="lgPhone" class="input" placeholder="请输入联系人手机号" style="width:100%;padding:12px;border:1px solid #ddd;border-radius:8px;font-size:14px;outline:none" maxlength="11" />
        </div>
        <button class="btn block" id="ehbAuthBtn" style="padding:14px;font-size:15px;border-radius:8px"><i data-lucide="shield-check"></i>前往鄂汇办认证</button>
        <div style="text-align:center;margin-top:18px;font-size:11px;color:#bbb">
          点击即表示同意 <span style="color:#1976d2">《用户服务协议》</span> 和 <span style="color:#1976d2">《隐私政策》</span>
        </div>
      </div>
    `;

    document.getElementById('ehbAuthBtn').onclick = () => {
      const company = document.getElementById('lgCompany').value.trim();
      const creditCode = document.getElementById('lgCreditCode').value.trim();
      const contact = document.getElementById('lgContact').value.trim();
      const phone = document.getElementById('lgPhone').value.trim();

      if (!company) { toast('请输入企业名称'); return; }
      if (!creditCode || creditCode.length < 15) { toast('请输入正确的统一社会信用代码'); return; }
      if (!contact) { toast('请输入企业联系人'); return; }
      if (!phone || phone.length < 11) { toast('请输入正确的联系电话'); return; }

      const s = Store.get();
      const now = Date.now();

      // 模拟鄂汇办认证跳转
      openModal(`
        <div style="text-align:center;padding:20px 0">
          <div style="font-size:48px;margin-bottom:16px">🏛️</div>
          <div style="font-size:16px;font-weight:600;color:#111;margin-bottom:8px">鄂汇办企业认证</div>
          <div style="font-size:13px;color:#666;margin-bottom:20px">
            正在验证企业信息...<br><br>
            ${U.escapeHtml(company)}<br>
            ${U.escapeHtml(creditCode)}
          </div>
          <div style="font-size:12px;color:#999;margin-bottom:16px">
            认证机构：湖北省政务服务网 · 鄂汇办<br>
            数据来源：湖北省市场监督管理局
          </div>
          <button class="btn block" id="confirmEhb" style="padding:12px">
            <i data-lucide="check-circle"></i>确认认证
          </button>
        </div>
      `, '鄂汇办认证');

      document.getElementById('confirmEhb').onclick = () => {
        closeModal();
        // 保存企业信息并完成认证
        s.currentUser.company = company;
        s.currentUser.creditCode = creditCode;
        s.currentUser.contact = contact;
        s.currentUser.phone = phone;
        s.currentUser.authStatus = 'verified';
        s.currentUser.registerAt = now;
        s.isLoggedIn = true;
        s.ehbAuthToken = 'EHB_' + now + '_' + Math.random().toString(36).slice(2);
        s.ehbAuthTime = now;

        // 同步到 users 列表
        const u2 = s.users.find(x => x.id === s.currentUser.id);
        if (u2) {
          u2.company = company;
          u2.contact = contact;
          u2.phone = phone;
          u2.authStatus = 'verified';
        }
        Store.log('企业认证', `${company} 通过鄂汇办完成企业认证`, company);
        Store.set(s);
        toast('认证成功，欢迎使用企融通！');
        setTimeout(() => reset('home'), 600);
      };
    };

    if (window.lucide) lucide.createIcons();
  });

  // 启动
  const initState = Store.get();
  if (initState.isLoggedIn) {
    reset('home');
  } else {
    reset('login');
  }

  // 初始化 Lucide 图标
  if (window.lucide) {
    lucide.createIcons();
  }
})();
