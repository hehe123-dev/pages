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
  let pendingPayment = null; // 收银台待支付订单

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
    $navRight.classList.remove('miniapp-capsule');
    $navRight.removeAttribute('role');
    $navRight.removeAttribute('aria-label');
    $navRight.removeAttribute('tabindex');
    $navRight.onkeydown = null;
    const isTab = ['home', 'reports', 'vas', 'aiChat', 'policy', 'profile'].includes(top.name);
    $tabBar.style.display = isTab ? 'flex' : 'none';
    $navBack.style.display = isTab ? 'none' : 'flex';
    $page.scrollTop = 0;
    $page.innerHTML = '';
    document.querySelector('.phone-frame').classList.toggle('login-frame', top.name === 'login');
    $page.classList.toggle('auth-page', ['login', 'enterpriseAuth', 'esignAuth'].includes(top.name));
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

  // ---------- 收银台支付页 ----------
  // 支付成功后落账：更新余额/会员、写订单、写支付流水、生成电子合同
  function finalizePayment(p) {
    const s = Store.get();
    if ((s.payFlows || []).some(flow => flow.orderId === p.orderId)) return;
    if (p.ownerId && p.ownerId !== s.currentUser.id) throw new Error('账号已切换，请重新登录后查看订单');
    const now = p.paidAt || Date.now();
    if (p.type === 'aic') {
      s.currentUser.aicBalance += p.aic;
      s.currentUser.aicTotalRecharged += p.aic;
      if (!s.currentUser.vipLevel || s.currentUser.vipLevel === 'none') s.currentUser.vipLevel = 'vip';
      s.vipOrders = s.vipOrders || [];
      s.vipOrders.unshift({
        id: p.orderId, kind: 'vip', userId: s.currentUser.id, user: s.currentUser.company,
        planName: p.title, amount: p.amount, aic: p.aic,
        payStatus: 'paid', payMethod: p.methodName, tradeNo: p.tradeNo, createdAt: now, paidAt: now,
      });
      s.contracts.unshift({
        id: p.contractId, orderId: p.orderId, templateId: 'CTPL3', userId: s.currentUser.id,
        user: s.currentUser.company, signedAt: now, sealed: true,
      });
      Store.log('AIC充值', `充值 ${p.amount} 元，到账 ${p.aic} AIC`, s.currentUser.company);
    } else if (p.type === 'svip') {
      const currentExpire = s.currentUser.svipExpireAt > now ? s.currentUser.svipExpireAt : now;
      s.currentUser.svipExpireAt = currentExpire + p.duration * 86400000;
      s.svipOrders = s.svipOrders || [];
      s.svipOrders.unshift({
        id: p.orderId, kind: 'svip', userId: s.currentUser.id, user: s.currentUser.company,
        planName: p.title, amount: p.amount, duration: p.duration, payStatus: 'paid', payMethod: p.methodName,
        tradeNo: p.tradeNo, createdAt: now, paidAt: now, effectiveTo: s.currentUser.svipExpireAt,
      });
      s.contracts.unshift({
        id: p.contractId, orderId: p.orderId, templateId: 'CTPL4', userId: s.currentUser.id,
        user: s.currentUser.company, signedAt: now, sealed: true,
      });
      Store.log('SVIP开通', `购买 ${p.title}，有效期至 ${new Date(s.currentUser.svipExpireAt).toLocaleDateString('zh-CN')}`, s.currentUser.company);
    }
    s.payFlows = s.payFlows || [];
    s.payFlows.unshift({ id: Store.uid('F'), tradeNo: p.tradeNo, orderId: p.orderId, amount: p.amount, method: p.methodName, paidAt: now, source: 'callback' });
    Store.set(s);
  }

  register('pay', () => {
    if (!pendingPayment) { setNav('收银台'); $page.innerHTML = '<div class="empty">订单不存在或已失效</div>'; return; }
    if (pendingPayment.status === 'paid') { renderPaySuccess(); return; }
    if (pendingPayment.status === 'processing') {
      setNav('确认支付结果');
      $page.innerHTML = '<div class="payment-processing"><div class="auth-spinner"></div><h2>正在确认支付结果</h2><p>确认成功后将自动更新权益</p></div>';
      return;
    }
    setNav('收银台');
    const p = pendingPayment;
    const s = Store.get();
    const channels = (s.payChannels || []).filter(c => c.enabled);
    let selected = (channels[0] && channels[0].name) || '';
    const fmtAmt = (n) => Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const renderCheckout = () => {
      $page.innerHTML = `
        <div class="pay-wrap">
          <div class="pay-body">
            <div class="pay-amount-head">
              <div class="pay-amount-label">支付金额（元）</div>
              <div class="pay-amount">¥${fmtAmt(p.amount)}</div>
              <div class="pay-amount-sub">${U.escapeHtml(p.title)}</div>
            </div>
            <div class="card">
              <div class="title">订单信息</div>
              <div class="kv"><div class="k">商品名称</div><div class="v">${U.escapeHtml(p.title)}</div></div>
              <div class="kv"><div class="k">订单编号</div><div class="v">${U.escapeHtml(p.orderId)}</div></div>
              <div class="kv"><div class="k">购买企业</div><div class="v">${U.escapeHtml(s.currentUser.company)}</div></div>
              ${p.type === 'aic'
                ? `<div class="kv"><div class="k">到账AIC</div><div class="v">${p.aic} AIC</div></div>`
                : `<div class="kv"><div class="k">有效期</div><div class="v">${p.duration} 天</div></div>`}
            </div>
            <div class="card">
              <div class="title">选择支付方式</div>
              ${channels.length
                ? channels.map(c => `
                  <div class="pay-channel ${selected === c.name ? 'active' : ''}" data-method="${U.escapeHtml(c.name)}">
                    <span class="pc-name">${U.escapeHtml(c.name)}</span>
                    <span class="pc-radio"></span>
                  </div>
                `).join('')
                : '<div class="empty" style="padding:20px">暂无可用的支付方式</div>'}
            </div>
          </div>
          <div class="pay-bar">
            <div class="pay-bar-total">实付 <span class="price-big">¥${fmtAmt(p.amount)}</span></div>
            <button class="btn" id="payConfirmBtn" style="padding:10px 30px;font-size:14px">确认支付</button>
          </div>
        </div>
      `;
      $page.querySelectorAll('.pay-channel').forEach(el => {
        el.onclick = () => { selected = el.dataset.method; renderCheckout(); };
      });
      document.getElementById('payConfirmBtn').onclick = () => {
        if (!selected) { toast('请选择支付方式'); return; }
        p.ownerId = p.ownerId || s.currentUser.id;
        openModal('<div class="payment-sheet"><p>' + U.escapeHtml(selected) + '</p><h3>企融通</h3><div class="payment-sheet-amount">¥' + fmtAmt(p.amount) + '</div><p>' + U.escapeHtml(p.title) + '</p><button class="btn block" id="providerConfirm">确认付款</button><button class="btn block muted" id="providerCancel">取消支付</button></div>', '支付确认');
        document.getElementById('providerCancel').onclick = () => { closeModal(); toast('已取消支付，可重新付款'); };
        document.getElementById('providerConfirm').onclick = () => {
          if (p.status === 'processing' || p.status === 'paid') return;
          closeModal();
          p.status = 'processing';
          render();
          // 原型模拟第三方支付及后端确认，正式接入由服务端核验支付通知。
          setTimeout(() => {
            try {
              p.tradeNo = 'PAY' + Date.now();
              p.methodName = selected;
              p.paidAt = Date.now();
              p.status = 'paid';
              finalizePayment(p);
            } catch (error) {
              p.status = 'pending';
              toast(error.message || '支付未完成，请重试');
            }
            if (stack[stack.length - 1]?.name === 'pay') render();
          }, 1200);
        };
      };
    };
    renderCheckout();
  });

  function renderPaySuccess() {
    const p = pendingPayment;
    setNav('支付结果');
    const fmtAmt = (n) => Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    $page.innerHTML = `
      <div style="padding:56px 28px;text-align:center">
        <div class="auth-success"><i data-lucide="check"></i></div>
        <h2 style="margin:0 0 8px">支付成功</h2>
        <p style="color:#8895a6;font-size:13px;margin:0">已通过${U.escapeHtml(p.methodName)}完成支付</p>
        <div class="card" style="text-align:left;margin-top:24px">
          <div class="kv"><div class="k">商品</div><div class="v">${U.escapeHtml(p.title)}</div></div>
          <div class="kv"><div class="k">订单号</div><div class="v">${U.escapeHtml(p.orderId)}</div></div>
          <div class="kv"><div class="k">实付金额</div><div class="v price-big">¥${fmtAmt(p.amount)}</div></div>
          <div class="kv"><div class="k">支付方式</div><div class="v">${U.escapeHtml(p.methodName)}</div></div>
        </div>
        <button class="btn block" id="payDoneBtn" style="margin-top:28px">完成</button>
      </div>
    `;
    document.getElementById('payDoneBtn').onclick = () => {
      const target = p.type === 'aic' ? (p.source === 'vip' ? 'vipPlans' : 'aicDetail') : 'svipPlans';
      pendingPayment = null;
      reset('profile');
      go(target);
    };
    if (window.lucide) lucide.createIcons();
  }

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
          <div class="tool-label">服务</div>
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

      ${anns.length > 1 ? '<div class="banner banner-scroll" style="margin-top:16px"><div class="t"><i data-lucide="megaphone" style="width:14px;height:14px;vertical-align:middle"></i> 平台公告</div><div class="banner-ann-wrap"><div class="banner-ann-list">' + anns.map(a => '<div class="banner-ann-item">' + U.escapeHtml(a.content) + '</div>').join('') + '</div></div></div>' : (anns.length === 1 ? '<div class="banner" style="margin-top:16px"><div class="t"><i data-lucide="megaphone" style="width:14px;height:14px;vertical-align:middle"></i> 平台公告</div><div>' + U.escapeHtml(anns[0].title) + '</div></div>' : '')}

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
      const itemH = 22;
      const switchInterval = 3000;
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
          <button class="btn" id="orderBtn"><i data-lucide="zap"></i>立即生成</button>
        </div>
      `;
      $page.querySelectorAll('[data-tier]').forEach(el =>
        el.addEventListener('click', () => { tierIdx = parseInt(el.dataset.tier); render2(); })
      );
      document.getElementById('orderBtn').addEventListener('click', () => {
        const inputs = {};
        r.fields.forEach(f => { inputs[f.key] = (document.getElementById('field_' + f.key)?.value || '').trim(); });
        const missing = r.fields.filter(f => f.required && !inputs[f.key]);
        if (missing.length) { toast('请填写：' + missing.map(f => f.label).join('、')); return; }
        placeReportOrder(r, tierIdx, inputs[r.fields[0].key]);
      });
    };
    render2();
  });

  // 报告购买（直接消耗 AIC）
  function placeReportOrder(r, tierIdx, target) {
    const s = Store.get();
    const tier = r.tiers[tierIdx];
    if (s.currentUser.aicBalance < tier.aic) { toast('AIC余额不足，请先充值', true); return; }
    // 阈值拦截：最低保留金额（元），1 元 = 10 AIC
    const threshold = s.currentUser.aicThreshold || 0;
    if (threshold > 0 && (s.currentUser.aicBalance - tier.aic) / 10 < threshold) {
      toast(`AIC已达保留阈值（${threshold} 元）`, true);
      return;
    }
    const now = Date.now();
    const contractId = Store.uid('CT');
    // 扣减 AIC
    s.currentUser.aicBalance -= tier.aic;
    s.currentUser.aicTotalConsumed += tier.aic;
    // 合同
    const tpl = s.contractTemplates.find(t => t.forType === 'report');
    s.contracts.unshift({ id: contractId, orderId: contractId, templateId: tpl ? tpl.id : null, userId: s.currentUser.id, user: s.currentUser.company, signedAt: now, sealed: true });
    // 印章用一次
    const seal = s.seals[0]; if (seal) { seal.useCount += 1; seal.lastUsedAt = now; }
    // 已购报告
    s.purchasedReports.unshift({ id: Store.uid('PR'), orderId: contractId, reportId: r.id, reportName: `${r.name}(${tier.name})`, target, purchasedAt: now });
    // 报告生成记录
    s.reportRecords.unshift({ id: Store.uid('RR'), reportId: r.id, reportName: `${r.name}(${tier.name})`, userId: s.currentUser.id, user: s.currentUser.company, target, generatedAt: now });
    Store.log('购买报告', `${r.name}(${tier.name}) 消耗 ${tier.aic} AIC`, s.currentUser.company);
    Store.set(s);
    toast(`购买成功！消耗 ${tier.aic} AIC`);
    setTimeout(() => reset('reports'), 600);
  }

  // ---------- 页面：服务 ----------
  register('vas', () => {
    setNav('服务');
    const s = Store.get();
    const isSvip = s.currentUser.svipExpireAt > Date.now();
    $page.innerHTML = `
      <div style="padding:0 12px">
        ${!isSvip ? `<div class="card" style="text-align:center;background:linear-gradient(135deg,#FFF9E6,#FFF3CD);border:1px solid #E6C93F;margin-bottom:12px">
          <div style="display:flex;align-items:center;justify-content:center;gap:6px">
            <i data-lucide="crown" style="width:18px;height:18px;color:#D4AF37"></i>
            <span style="font-size:13px;font-weight:600;color:#8B6914">SVIP 专属服务</span>
          </div>
          <div style="font-size:12px;color:#A68A2E;margin-top:4px">开通 SVIP 尊享版即可免费使用以下全部服务</div>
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
      el.addEventListener('click', () => {
        if (!isSvip) { toast('请先开通 SVIP 尊享版', true); go('svipPlans'); return; }
        go('vasDetail', { id: el.dataset.vid });
      })
    );
  });

  register('vasDetail', ({ id }) => {
    setNav('服务详情');
    const s = Store.get();
    const v = s.vasServices.find(x => x.id === id);
    if (!v) { $page.innerHTML = '<div class="empty">服务不存在</div>'; return; }
    $page.innerHTML = `
      <div class="card">
        <div class="title">${U.escapeHtml(v.name)}</div>
        <div class="desc" style="margin-top:8px">${U.escapeHtml(v.desc)}</div>
        <div class="kv"><div class="k">服务商</div><div class="v">${U.escapeHtml(v.vendor)}</div></div>
        <div class="kv"><div class="k">联系方式</div><div class="v">${U.escapeHtml(v.contact)}</div></div>
      </div>
	    `;
  });

  // ---------- 页面：政策专区 ----------
  register('policy', () => {
    setNav('政策专区', { text: '智能匹配', onClick: () => go('policyMatch') });
    const s = Store.get();
    let region = '全部';
    let cate = '全部';
    const regions = ['全部', '国家级', '湖北省'];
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
      document.getElementById('fRegion').textContent = region === '全部' ? '地区' : region;
      document.getElementById('fRegion').classList.toggle('on', region !== '全部');
      document.getElementById('fCate').textContent = cate === '全部' ? '类型' : cate;
      document.getElementById('fCate').classList.toggle('on', cate !== '全部');
    };

    const openDrawer = (type) => {
      const items = type === 'region' ? regions : cates;
      const cur = type === 'region' ? region : cate;
      const $drawer = document.getElementById('filterDrawer');
      const $backdrop = document.getElementById('filterBackdrop');
      document.getElementById('drawerTitle').textContent = type === 'region' ? '选择地区' : '选择类型';
      $drawer.querySelector('.drawer-body').innerHTML = items.map(item => `
        <div class="drawer-opt ${item === cur ? 'active' : ''}" data-v="${item}">${item}</div>
      `).join('');
      $drawer.querySelector('.drawer-body').onclick = (e) => {
        const opt = e.target.closest('.drawer-opt');
        if (!opt) return;
        if (type === 'region') region = opt.dataset.v;
        else cate = opt.dataset.v;
        closeDrawer();
        draw();
      };
      $drawer.classList.add('show');
      $backdrop.classList.add('show');
    };

    const closeDrawer = () => {
      document.getElementById('filterDrawer').classList.remove('show');
      document.getElementById('filterBackdrop').classList.remove('show');
    };

    $page.innerHTML = `
      <div class="filter-backdrop" id="filterBackdrop"></div>
      <div class="filter-drawer" id="filterDrawer">
        <div class="drawer-head">
          <span class="drawer-title" id="drawerTitle">筛选</span>
          <span class="drawer-close" id="drawerClose">&times;</span>
        </div>
        <div class="drawer-body"></div>
      </div>
      <div class="filter-bar">
        <div class="filter-tag" id="fRegion">地区</div>
        <div class="filter-tag" id="fCate">类型</div>
      </div>
      <div style="padding:0 12px;margin-top:8px" id="pList"></div>
    `;

    document.getElementById('fRegion').onclick = () => openDrawer('region');
    document.getElementById('fCate').onclick = () => openDrawer('cate');
    document.getElementById('filterBackdrop').onclick = closeDrawer;
    document.getElementById('drawerClose').onclick = closeDrawer;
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

      </div>
    `;
    document.getElementById('favBtn').onclick = () => {
      const ss = Store.get();
      const i = ss.policyFavs.indexOf(p.id);
      if (i >= 0) { ss.policyFavs.splice(i, 1); toast('已取消收藏'); }
      else { ss.policyFavs.push(p.id); toast('已收藏'); }
      Store.set(ss);
    };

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
        <div class="profile-avatar">${U.escapeHtml(u.company).charAt(0)}</div>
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
        <div class="list-item" data-go="vipPlans"><div class="body"><div class="t">VIP 基础会员</div><div class="d">充值 AIC，开通 VIP 身份</div></div><div class="arrow">›</div></div>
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
              <div class="d">全部服务免费使用</div>
            </div>
            <div class="arrow">›</div>
          </div>
        `}
      </div>

      <div class="section-head">企业服务</div>
      <div class="card" style="padding:0">
        <div class="list-item" data-go="purchasedReports"><div class="body"><div class="t">我的报告库</div><div class="d">已购报告预览/下载</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="businessIntents"><div class="body"><div class="t">业务意向填报</div><div class="d">提交融资/合作意向</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="invoiceProfiles"><div class="body"><div class="t">发票管理</div><div class="d">抬头管理、AIC/SVIP开票</div></div><div class="arrow">›</div></div>
        <div class="list-item" data-go="policyFavs"><div class="body"><div class="t">政策收藏夹</div><div class="d">${favs} 条已收藏</div></div><div class="arrow">›</div></div>
      </div>

      <div class="section-head">账户</div>
      <div class="card" style="padding:0">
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

  function buyAicPlan(plan, source) {
    signVipContract({ name: plan.name, price: plan.amount, aic: plan.aic, kind: 'vip' }, () => {
      pendingPayment = {
        type: 'aic', source, title: source === 'vip' ? 'VIP · ' + plan.name : plan.name,
        amount: plan.amount, aic: plan.aic, ownerId: Store.get().currentUser.id,
        orderId: Store.uid('VIP'), contractId: Store.uid('CT'), status: 'pending',
      };
      go('pay');
    });
  }

  register('vipPlans', () => {
    setNav('VIP 基础会员');
    const plans = (Store.get().vipPlans || []).filter(plan => plan.status !== 'off');
    $page.innerHTML = '<div class="card"><div class="title">VIP 基础会员</div><p class="desc">充值任一 AIC 套餐即可获得 VIP 身份，AIC 可用于报告和服务消费。</p></div>' +
      plans.map(plan => '<button class="card vip-purchase-plan" data-plan="' + U.escapeHtml(plan.id) + '"><span><strong>' + U.escapeHtml(plan.name) + '</strong><small>到账 ' + plan.aic.toLocaleString() + ' AIC</small></span><b>¥' + plan.amount + '</b></button>').join('');
    $page.querySelectorAll('[data-plan]').forEach(button => {
      button.onclick = () => buyAicPlan(plans.find(plan => plan.id === button.dataset.plan), 'vip');
    });
  });

  // AIC 余额详情
  register('aicDetail', () => {
    setNav('AIC余额');
    const u = Store.get().currentUser;
    const fmtAic = (n) => (n || 0).toLocaleString();
    const rechargeAic = u.aicBalance - (u.aicGiftBalance || 0);
    const giftAic = u.aicGiftBalance || 0;
    const recharges = (Store.get().vipOrders || []).filter(o => o.userId === u.id && o.kind !== 'svip' && o.payStatus === 'paid').sort((a, b) => b.paidAt - a.paidAt);
    const consumptions = (Store.get().aicConsumptions || []).filter(c => c.userId === u.id).sort((a, b) => b.createdAt - a.createdAt);
    const grants = (Store.get().aicGrants || []).filter(g => g.userId === u.id).sort((a, b) => b.grantedAt - a.grantedAt);
    $page.innerHTML = `
      <div style="display:flex;gap:10px;padding:0 12px;margin-top:12px">
        <div class="card" style="flex:1;text-align:center;padding:18px 12px;margin:0">
          <div style="font-size:12px;color:#999;margin-bottom:6px">充值AIC余额</div>
          <div style="font-size:28px;font-weight:700;color:#EA580C">${fmtAic(rechargeAic)}</div>
          <div style="font-size:11px;color:#C2410C;margin-top:2px">AIC</div>
        </div>
        <div class="card" style="flex:1;text-align:center;padding:18px 12px;margin:0">
          <div style="font-size:12px;color:#999;margin-bottom:6px">赠送AIC余额</div>
          <div style="font-size:28px;font-weight:700;color:#388e3c">${fmtAic(giftAic)}</div>
          <div style="font-size:11px;color:#2e7d32;margin-top:2px">AIC</div>
        </div>
      </div>
      <div style="display:flex;gap:10px;padding:0 12px;margin-top:10px">
        <button class="btn block ghost" id="refundBtn" style="flex:1"><i data-lucide="rotate-ccw"></i>退款</button>
        <button class="btn block" id="rechargeBtn" style="flex:1"><i data-lucide="plus-circle"></i>充值</button>
      </div>
      <div class="card" style="margin-top:10px">
        <div class="kv"><div class="k">累计充值</div><div class="v">${fmtAic(u.aicTotalRecharged)} AIC</div></div>
        <div class="kv"><div class="k">累计消耗</div><div class="v">${fmtAic(u.aicTotalConsumed)} AIC</div></div>
        ${u.aicTotalGranted > 0 ? `<div class="kv"><div class="k">累计赠送</div><div class="v">${fmtAic(u.aicTotalGranted)} AIC</div></div>` : ''}
        ${u.aicTotalRefunded > 0 ? `<div class="kv"><div class="k">累计退款</div><div class="v">${fmtAic(u.aicTotalRefunded)} AIC</div></div>` : ''}
      </div>
      <div style="display:flex;background:#fff;border-bottom:1px solid #ececec;margin:10px 0 0">
        <div class="aic-tab active" data-atab="recharge" style="flex:1;text-align:center;padding:12px 0;font-size:13px;color:#666;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">充值明细</div>
        <div class="aic-tab" data-atab="consume" style="flex:1;text-align:center;padding:12px 0;font-size:13px;color:#666;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">消耗明细</div>
        <div class="aic-tab" data-atab="grant" style="flex:1;text-align:center;padding:12px 0;font-size:13px;color:#666;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">赠送明细</div>
      </div>
      <div class="card" style="padding:0;margin-top:0;border-radius:0 0 12px 12px" id="aicDetailList"></div>
    `;
    const renderAicTab = (tab) => {
      const $list = document.getElementById('aicDetailList');
      document.querySelectorAll('.aic-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.atab === tab);
        t.style.color = t.dataset.atab === tab ? '#1976d2' : '#666';
        t.style.borderBottomColor = t.dataset.atab === tab ? '#1976d2' : 'transparent';
        t.style.fontWeight = t.dataset.atab === tab ? '600' : '400';
      });
      if (tab === 'recharge') {
        $list.innerHTML = recharges.length ? recharges.map(r => '<div class="list-item"><div class="body"><div class="t">+' + fmtAic(r.aic) + ' AIC</div><div class="d">' + U.escapeHtml(r.planName) + ' · ' + U.fmtDate(r.paidAt, false) + '</div></div></div>').join('') : '<div class="list-item"><div class="body"><div class="t" style="color:#bbb">暂无充值记录</div></div></div>';
      } else if (tab === 'consume') {
        $list.innerHTML = consumptions.length ? consumptions.map(c => '<div class="list-item"><div class="body"><div class="t">-' + (c.aicCost || 0).toFixed(1) + ' AIC</div><div class="d">' + U.escapeHtml(c.refName || '未知') + ' · ' + (c.tokens ? (c.tokens / 1000).toFixed(1) + 'k tokens' : '') + ' · ' + U.fmtDate(c.createdAt, false) + '</div></div></div>').join('') : '<div class="list-item"><div class="body"><div class="t" style="color:#bbb">暂无消耗记录</div></div></div>';
      } else {
        $list.innerHTML = grants.length ? grants.map(g => '<div class="list-item"><div class="body"><div class="t">+' + (g.amount || 0).toFixed(1) + ' AIC</div><div class="d">' + U.escapeHtml(g.note || '平台赠送') + ' · ' + U.fmtDate(g.grantedAt, false) + '</div></div></div>').join('') : '<div class="list-item"><div class="body"><div class="t" style="color:#bbb">暂无赠送记录</div></div></div>';
      }
    };
    renderAicTab('recharge');
    document.querySelectorAll('.aic-tab').forEach(tab => {
      tab.onclick = () => renderAicTab(tab.dataset.atab);
    });
    document.getElementById('rechargeBtn').onclick = () => {
      const plans = (Store.get().vipPlans || []).filter(p => p.status !== 'off');
      openModal(`
        <div style="display:flex;flex-direction:column;gap:10px">
          ${plans.map(p => `
            <div class="card vip-plan-card" data-pid="${p.id}" style="cursor:pointer;border:1px solid #e8e8e8;padding:14px">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <div>
                  <div style="font-size:14px;font-weight:600;color:#111">${U.escapeHtml(p.name)}</div>
                  <div style="font-size:12px;color:#999;margin-top:2px">${U.escapeHtml(p.desc)}</div>
                </div>
                <div style="text-align:right">
                  <div style="font-size:18px;font-weight:700;color:#EA580C">¥${p.amount}</div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `, '充值套餐');
      document.querySelectorAll('.vip-plan-card').forEach(card => {
        card.onclick = () => {
          const pid = card.dataset.pid;
          const plan = plans.find(p => p.id === pid);
          if (!plan) return;
          closeModal();
          buyAicPlan(plan, 'aic');
        };
      });
    };
    document.getElementById('refundBtn').onclick = () => {
      const s = Store.get();
      const refundable = s.currentUser.aicBalance - (s.currentUser.aicGiftBalance || 0);
      if (refundable <= 0) { toast('暂无可退余额（赠送AIC不可退）', true); return; }
      openModal(`
        <div style="background:#fff8e1;border:1px solid #ffcc80;border-radius:8px;padding:12px;margin-bottom:14px;font-size:12px;color:#8B6914;line-height:1.7">
          <div style="font-weight:600;margin-bottom:4px"><i data-lucide="alert-triangle" style="width:14px;height:14px;vertical-align:middle;margin-right:4px;color:#f57c00"></i>退款声明</div>
          1. 仅充值AIC余额可申请退款，赠送AIC余额不参与退款<br>
          2. 当前可退余额：<b>${fmtAic(refundable)} AIC</b>（充值余额），赠送余额：<b>${fmtAic(s.currentUser.aicGiftBalance || 0)} AIC</b><br>
          3. 退款申请提交后需运营审核，审核通过后按原支付方式退回
        </div>
        <div class="field" style="padding:0"><label>退款金额（AIC）</label><input class="input" type="number" id="refundAmt" placeholder="最多可退 ${fmtAic(refundable)} AIC" /></div>
        <div class="field" style="padding:0"><label>退款原因</label><textarea class="textarea" id="refundReason" placeholder="请描述退款原因" style="min-height:60px"></textarea></div>
        <button class="btn block" id="confirmRefund" style="margin-top:8px"><i data-lucide="check"></i>确认退款</button>
      `, '申请退款');
      document.getElementById('confirmRefund').onclick = () => {
        const amt = parseFloat(document.getElementById('refundAmt').value.trim());
        const reason = document.getElementById('refundReason').value.trim();
        if (!amt || amt <= 0) { toast('请输入有效退款金额'); return; }
        if (amt > refundable) { toast('退款金额超出可退余额（赠送AIC不可退）'); return; }
        const s2 = Store.get();
        // 锁定：按退款金额设置阈值（元），防止退款审批期间继续消耗 AIC
        s2.currentUser.aicThreshold = amt / 10;
        const u2 = s2.users.find(x => x.id === s2.currentUser.id);
        if (u2) u2.aicThreshold = s2.currentUser.aicThreshold;
        s2.refundRequests = s2.refundRequests || [];
        s2.refundRequests.unshift({
          id: Store.uid('RF'), userId: s2.currentUser.id, user: s2.currentUser.company,
          amount: amt, requestedAic: amt, reason: reason || '无', status: 'pending', createdAt: Date.now(),
        });
        Store.log('AIC退款申请', `退款 ${amt} AIC，原因：${reason || '无'}`, s2.currentUser.company);
        Store.set(s2);
        closeModal();
        toast(`退款申请已提交，已锁定 ${amt} AIC，等待审核`);
      };
    };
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
        <div style="font-size:13px;color:#888;margin-top:4px">全部服务免费使用</div>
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
        pendingPayment = {
          type: 'svip',
          ownerId: Store.get().currentUser.id,
          title: planName,
          amount: price,
          duration,
          orderId: Store.uid('SVP'),
          contractId: Store.uid('CT'),
          status: 'pending',
        };
        go('pay');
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
    setNav('企业信息');
    const s = Store.get();
    const u = s.currentUser;
    $page.innerHTML = `
      <div class="card">
        <div class="kv"><div class="k">企业名称</div><div class="v">${U.escapeHtml(u.company)}</div></div>
        <div class="kv"><div class="k">统一社会信用代码</div><div class="v">${U.escapeHtml(u.creditCode)}</div></div>
        <div class="kv"><div class="k">联系人</div><div class="v">${U.escapeHtml(u.contact)}</div></div>
        <div class="kv"><div class="k">手机号</div><div class="v">${U.escapeHtml(u.phone)}</div></div>
      </div>
    `;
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
    setNav('发票管理');
    const s = Store.get();
    const u = s.currentUser;
    const profiles = s.invoiceProfiles.filter(p => p.userId === u.id);
    // 可开票记录：AIC购买 + SVIP订阅（mock数据可能在 vipOrders 中混合存放，运行时 svipOrders 独立存放）
    const allVipOrders = (s.vipOrders || []).filter(o => o.userId === u.id && o.payStatus === 'paid');
    const allSvipOrders = (s.svipOrders || []).filter(o => o.userId === u.id && o.payStatus === 'paid');
    const vipPaid = allVipOrders.filter(o => o.kind !== 'svip');
    const svipPaid = [...allVipOrders.filter(o => o.kind === 'svip'), ...allSvipOrders];
    const invoicedIds = new Set([
      ...s.invoiceRequests.filter(r => r.userId === u.id).map(r => r.orderId),
      ...s.invoices.filter(i => i.userId === u.id).map(i => i.orderId),
    ]);
    const billable = [
      ...vipPaid.filter(o => !invoicedIds.has(o.id)).map(o => ({ ...o, type: 'AIC充值', label: `AIC充值 - ${o.planName}` })),
      ...svipPaid.filter(o => !invoicedIds.has(o.id)).map(o => ({ ...o, type: 'SVIP订阅', label: `SVIP订阅 - ${o.planName}` })),
    ].sort((a, b) => b.createdAt - a.createdAt);
    const reqs = s.invoiceRequests.filter(r => r.userId === u.id);
    const invs = s.invoices.filter(i => i.userId === u.id);
    $page.innerHTML = `
      <div class="section-head" style="margin-top:8px">发票抬头</div>
      <div style="padding:0 12px">
        ${profiles.length ? profiles.map(p => `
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
      <div style="display:flex;background:#fff;border-bottom:1px solid #ececec;margin:10px 0 0">
        <div class="inv-tab active" data-itab="billable" style="flex:1;text-align:center;padding:12px 0;font-size:13px;color:#666;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">可开票</div>
        <div class="inv-tab" data-itab="records" style="flex:1;text-align:center;padding:12px 0;font-size:13px;color:#666;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">开票记录</div>
      </div>
      <div style="padding:0 12px" id="invTabContent"></div>
    `;
    const merged = [
      ...reqs.map(r => ({ ...r, _type: 'req', _time: r.createdAt })),
      ...invs.map(i => ({ ...i, _type: 'inv', _time: i.issuedAt })),
    ].sort((a, b) => b._time - a._time);
    const renderInvTab = (tab) => {
      const $c = document.getElementById('invTabContent');
      document.querySelectorAll('.inv-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.itab === tab);
        t.style.color = t.dataset.itab === tab ? '#1976d2' : '#666';
        t.style.borderBottomColor = t.dataset.itab === tab ? '#1976d2' : 'transparent';
        t.style.fontWeight = t.dataset.itab === tab ? '600' : '400';
      });
      if (tab === 'billable') {
        $c.innerHTML = billable.length ? billable.map(o => '<div class="card" data-bill="' + o.id + '" data-btype="' + o.type + '" style="cursor:pointer"><div style="display:flex;justify-content:space-between;align-items:flex-start"><div class="title">' + U.escapeHtml(o.label) + '</div><span class="tag">' + o.type + '</span></div><div class="kv"><div class="k">金额</div><div class="v price-big">' + U.fmtMoney(o.amount) + '</div></div><div class="kv"><div class="k">交易号</div><div class="v">' + (o.tradeNo || '-') + '</div></div><div class="kv"><div class="k">支付时间</div><div class="v">' + U.fmtDate(o.paidAt) + '</div></div><div style="margin-top:8px;text-align:right"><button class="btn sm" data-inv="' + o.id + '" data-itype="' + o.type + '"><i data-lucide="receipt"></i>申请开票</button></div></div>').join('') : '<div class="empty">暂无可开票记录</div>';
        bindInvButtons();
      } else {
        $c.innerHTML = merged.length ? merged.map(m => '<div class="card"><div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px"><div class="title" style="margin-bottom:0">' + U.escapeHtml(m.title || '') + '</div><span class="tag" style="' + (m._type === 'inv' ? 'background:#e8f5e9;color:#388e3c' : 'background:#fff3e0;color:#f57c00') + '">' + (m._type === 'inv' ? '已开票' : ({ pending: '待审核', approved: '已开票', rejected: '已驳回' })[m.status] || '申请中') + '</span></div>' + (m._type === 'inv' ? '<div class="kv"><div class="k">发票号</div><div class="v">' + U.escapeHtml(m.no || '-') + '</div></div>' : '<div class="kv"><div class="k">交易号</div><div class="v">' + U.escapeHtml(m.orderId || '-') + '</div></div>') + '<div class="kv"><div class="k">金额</div><div class="v price-big">' + U.fmtMoney(m.amount) + '</div></div><div class="kv"><div class="k">时间</div><div class="v">' + U.fmtDate(m._time) + '</div></div>' + (m.note ? '<div class="kv"><div class="k">备注</div><div class="v">' + U.escapeHtml(m.note) + '</div></div>' : '') + (m._type === 'inv' ? '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm ghost" data-mail="' + m.id + '"><i data-lucide="mail"></i>重发邮件</button><button class="btn sm" data-pdf="' + m.id + '"><i data-lucide="download"></i>下载 PDF</button></div>' : '') + '</div>').join('') : '<div class="empty">暂无开票记录</div>';
        bindInvButtons();
      }
    };
    const bindInvButtons = () => {
      document.querySelectorAll('[data-inv]').forEach(b => b.onclick = (e) => {
        e.stopPropagation();
        go('invoiceApply', { transId: b.dataset.inv, transType: b.dataset.itype });
      });
      document.querySelectorAll('[data-mail]').forEach(b => b.onclick = () => toast('已发送至邮箱'));
      document.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => toast('PDF 已开始下载'));
    };
    renderInvTab('billable');
    document.querySelectorAll('.inv-tab').forEach(tab => {
      tab.onclick = () => renderInvTab(tab.dataset.itab);
    });
    $page.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editInvoiceProfile(b.dataset.edit));
    $page.querySelectorAll('[data-default]').forEach(b => b.onclick = () => {
      const ss = Store.get();
      ss.invoiceProfiles.forEach(p => { if (p.userId === ss.currentUser.id) p.isDefault = (p.id === b.dataset.default); });
      Store.set(ss); toast('已设为默认');
    });
  });

  register('invoiceApply', ({ transId, transType }) => {
    setNav('申请开发票');
    const s = Store.get();
    const u = s.currentUser;
    // 查找交易记录（可能在 vipOrders 或 svipOrders 中）
    const pool = transType === 'SVIP订阅'
      ? [...(s.vipOrders || []).filter(o => o.kind === 'svip'), ...(s.svipOrders || [])]
      : (s.vipOrders || []).filter(o => o.kind !== 'svip');
    const txn = pool.find(x => x.id === transId);
    if (!txn) { $page.innerHTML = '<div class="empty">记录不存在</div>'; return; }
    const profiles = s.invoiceProfiles.filter(p => p.userId === u.id);
    let pickedId = (profiles.find(p => p.isDefault) || profiles[0])?.id;
    const draw = () => {
      $page.innerHTML = `
        <div class="card">
          <div class="title">${U.escapeHtml(transType)}</div>
          <div class="kv"><div class="k">套餐</div><div class="v">${U.escapeHtml(txn.planName)}</div></div>
          <div class="kv"><div class="k">交易号</div><div class="v">${txn.tradeNo || txn.id}</div></div>
          <div class="kv"><div class="k">开票金额</div><div class="v price-big">${U.fmtMoney(txn.amount)}</div></div>
          <div class="kv"><div class="k">支付时间</div><div class="v">${U.fmtDate(txn.paidAt)}</div></div>
        </div>
        <div class="section-head">选择发票抬头</div>
        <div style="padding:0 12px">
          ${profiles.map(p => `
            <div class="card" style="border:1px solid ${pickedId === p.id ? '#4a6cf7' : 'transparent'}" data-pid="${p.id}">
              <div class="title">${U.escapeHtml(p.title)} ${p.isDefault ? '<span class="tag green">默认</span>' : ''}</div>
              <div class="kv"><div class="k">税号</div><div class="v">${U.escapeHtml(p.taxNo)}</div></div>
            </div>
          `).join('')}
          ${!profiles.length ? '<div class="empty">请先在「发票管理」添加抬头</div>' : ''}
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
          id: Store.uid('IR'), orderId: txn.id, userId: ss.currentUser.id, user: ss.currentUser.company,
          title: p.title, taxNo: p.taxNo, amount: txn.amount, email, status: 'pending',
          createdAt: Date.now(), note: `${transType} - ${txn.planName}`,
        };
        ss.invoiceRequests.unshift(req);
        Store.log('开票申请', `${transType} ${txn.planName} 金额 ${txn.amount}`, ss.currentUser.company);
        Store.set(ss);
        toast('已提交，等待审核');
        setTimeout(back, 600);
      };
    };
    draw();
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
  // 安全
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
  function enterApp() {
    const state = Store.get();
    reset(state.currentUser.authStatus === 'verified' ? 'home' : 'enterpriseAuth');
  }

  register('login', () => {
    const loginState = Store.get();
    const newDemoAccount = loginState.currentUser.id === 'DEMO_NEW' ? loginState.currentUser : loginState.demoAccounts?.DEMO_NEW;
    const newDemoVerified = newDemoAccount?.authStatus === 'verified';
    setNav('企融通', { text: '关于', onClick: () => openModal('<p>企融通企业服务平台</p><p>可使用两个演示账号体验登录与企业认证。</p>', '关于企融通') });
    $navBack.style.display = 'none';
    $page.innerHTML = `
      <div class="login-screen">
        <div class="login-brand">
          <div class="brand-symbol" aria-hidden="true">企</div>
          <h1>企融通</h1>
          <p>登录后使用企业服务</p>
        </div>
        <div class="sms-heading"><h1>手机号登录</h1><p>使用短信验证码，安全快捷登录</p></div>
        <div class="login-panel">
          <div id="wechatMethod">
            <button class="wechat-login" id="wechatLogin" type="button">微信一键登录</button>
            <button class="login-switch" id="choosePhone" type="button">其他手机号登录</button>
          </div>
          <div id="phoneMethod" hidden>
            <label class="login-field"><span>+86</span><input id="loginPhone" aria-label="手机号" placeholder="请输入手机号" inputmode="tel" maxlength="11" autocomplete="tel"></label>
            <div class="login-field"><input id="loginCode" aria-label="短信验证码" placeholder="请输入验证码" inputmode="numeric" maxlength="6" autocomplete="one-time-code"><button id="sendCode" type="button">获取验证码</button></div>
            <button class="phone-login" id="phoneLogin" type="button">登录</button>
            <button class="login-switch" id="chooseWechat" type="button">使用微信登录</button>
          </div>
        </div>
        <label class="login-consent"><input id="loginConsent" type="checkbox"><span>已阅读并同意<button type="button" id="showTerms">《用户协议》</button>与<button type="button" id="showPrivacy">《隐私政策》</button></span></label>
        <div class="demo-accounts" aria-label="演示账号">
          <div class="demo-accounts-title">演示账号 · 点击体验</div>
          <div class="demo-accounts-grid">
            <button type="button" id="demoVerified" class="demo-account"><strong>已认证账号</strong><span>138 0013 8000</span><small>直接进入首页 ›</small></button>
            <button type="button" id="demoNew" class="demo-account"><strong>${newDemoVerified ? '认证完成 · 待登录' : '未认证账号'}</strong><span>138 0013 8001</span><small>${newDemoVerified ? '点击登录进入系统 ›' : '填写企业信息 ›'}</small></button>
          </div>
        </div>
      </div>`;
    $navRight.classList.add('miniapp-capsule');
    $navRight.textContent = '';
    $navRight.setAttribute('aria-label', '关于企融通');
    $navRight.setAttribute('role', 'button');
    $navRight.tabIndex = 0;
    $navRight.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); $navRight.click(); }
    };
    function switchLoginMethod(phone) {
      document.querySelector('.login-screen').classList.toggle('sms-mode', phone);
      document.getElementById('wechatMethod').hidden = phone;
      document.getElementById('phoneMethod').hidden = !phone;
      if (phone) document.getElementById('loginPhone').focus();
    }
    document.getElementById('choosePhone').onclick = () => switchLoginMethod(true);
    document.getElementById('chooseWechat').onclick = () => switchLoginMethod(false);
    document.getElementById('showTerms').onclick = () => openModal('<p>本服务面向企业用户，登录后需完成企业认证方可使用企业服务。</p><p>当前为交互原型，正式上线时需提供完整用户协议。</p>', '用户协议');
    document.getElementById('showPrivacy').onclick = () => openModal('<p>手机号用于登录验证，企业资料用于企业身份认证。</p><p>当前为交互原型，正式上线时需提供完整隐私政策及授权说明。</p>', '隐私政策');
    let issuedPhone = '';
    document.getElementById('demoVerified').onclick = () => login('demo', 'verified');
    document.getElementById('demoNew').onclick = () => login('demo', 'new');
    function login(method, demoAccount) {
      const s = Store.get();
      if (demoAccount) {
        s.demoAccounts = s.demoAccounts || {};
        if (s.currentUser.id.startsWith('DEMO_')) s.demoAccounts[s.currentUser.id] = { ...s.currentUser };
        const id = demoAccount === 'verified' ? 'DEMO_VERIFIED' : 'DEMO_NEW';
        const account = s.demoAccounts[id] || {
          ...s.currentUser, id, company: '', creditCode: '', contact: '', phone: '', authStatus: 'unverified',
          aicBalance: 0, aicGiftBalance: 0, aicTotalRecharged: 0, aicTotalConsumed: 0,
          aicTotalGranted: 0, aicTotalRefunded: 0, vipLevel: 'none', vipExpireAt: 0, svipExpireAt: 0,
          authMaterials: [], authNote: '', registerAt: Date.now(),
        };
        s.currentUser = { ...account, authStatus: demoAccount === 'verified' ? 'verified' : account.authStatus };
        s.currentUser.loginPhone = demoAccount === 'verified' ? '13800138000' : '13800138001';
        if (!s.currentUser.phone) s.currentUser.phone = s.currentUser.loginPhone;
        if (demoAccount === 'verified') {
          Object.assign(s.currentUser, { company: '武汉企融通演示科技有限公司', creditCode: '91420100MA4K12345X', contact: '张明' });
        } else if (s.currentUser.authStatus !== 'verified') {
          Object.assign(s.currentUser, { company: '', creditCode: '', contact: '', authMaterials: [], authNote: '' });
        }
        s.esignDraft = null;
        s.demoAccounts[id] = { ...s.currentUser };
        const index = s.users.findIndex(user => user.id === id);
        if (index < 0) s.users.push({ ...s.currentUser });
        else s.users[index] = { ...s.currentUser };
      }
      s.isLoggedIn = s.currentUser.authStatus === 'verified';
      s.loginMethod = method;
      if (method === 'phone') s.currentUser.phone = document.getElementById('loginPhone').value.trim();
      Store.set(s);
      enterApp();
    }
    document.getElementById('wechatLogin').onclick = () => {
      if (!document.getElementById('loginConsent').checked) return toast('请先阅读并同意用户协议与隐私政策');
      openModal('<p>允许企融通获取微信身份以完成登录？</p><button class="btn block" id="allowWechat">同意并登录</button>', '微信授权（模拟）');
      document.getElementById('allowWechat').onclick = () => { closeModal(); login('wechat'); };
    };
    document.getElementById('sendCode').onclick = () => {
      if (!/^1[3-9]\d{9}$/.test(document.getElementById('loginPhone').value.trim())) return toast('请输入正确的手机号');
      issuedPhone = document.getElementById('loginPhone').value.trim();
      toast('模拟验证码为 123456');
    };
    document.getElementById('phoneLogin').onclick = () => {
      if (!document.getElementById('loginConsent').checked) return toast('请先阅读并同意用户协议与隐私政策');
      if (!/^1[3-9]\d{9}$/.test(document.getElementById('loginPhone').value.trim())) return toast('请输入正确的手机号');
      if (issuedPhone !== document.getElementById('loginPhone').value.trim() || document.getElementById('loginCode').value !== '123456') return toast('请获取并填写正确验证码');
      login('phone');
    };
  });

  register('enterpriseAuth', () => {
    setNav('企业认证', { text: '返回登录', onClick: () => { const s = Store.get(); s.isLoggedIn = false; Store.set(s); reset('login'); } });
    $navBack.style.display = 'none';
    const s = Store.get();
    const draft = s.esignDraft || {};
    $page.innerHTML = `<div style="padding:24px"><h2>完成企业认证</h2><p style="color:#777">请填写真实企业信息，完成企业身份认证。</p><button type="button" id="fillDemoCompany" style="border:0;background:#e8f2ff;color:#247bdb;padding:9px 13px;border-radius:8px;font-size:12px;cursor:pointer">填入演示企业信息</button><form id="enterpriseForm">${[['company','公司名称'],['creditCode','统一社会信用代码'],['contact','企业联系人'],['phone','联系电话']].map(([key,label]) => `<label style="display:block;margin-top:20px">${label}<input name="${key}" required value="${U.escapeHtml(draft[key] || '')}" placeholder="请输入${label}" style="display:block;box-sizing:border-box;width:100%;padding:14px;margin-top:8px"></label>`).join('')}<button class="btn block" style="margin-top:28px">提交认证</button></form><p style="color:#999;font-size:12px">企业信息仅用于身份核验，认证完成后请重新登录。</p></div>`;
    document.getElementById('fillDemoCompany').onclick = () => {
      const form = document.getElementById('enterpriseForm');
      const demo = { company: '武汉企融通演示科技有限公司', creditCode: '91420100MA4K12345X', contact: '张明', phone: '13800138000' };
      Object.entries(demo).forEach(([key, value]) => { form.elements.namedItem(key).value = value; });
      toast('已填入虚构演示信息');
    };
    document.getElementById('enterpriseForm').onsubmit = (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target));
      Object.keys(data).forEach(key => data[key] = data[key].trim());
      data.creditCode = data.creditCode.toUpperCase();
      if (!data.company || !data.contact) return toast('请完整填写企业名称和联系人');
      if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(data.creditCode)) return toast('请输入18位统一社会信用代码');
      if (!/^1[3-9]\d{9}$/.test(data.phone)) return toast('请输入正确的联系电话');
      const state = Store.get();
      state.esignDraft = data;
      state.currentUser.authStatus = 'pending';
      Store.set(state);
      reset('esignAuth');
    };
  });

  register('esignAuth', () => {
    setNav('企业认证');
    $navBack.style.display = 'none';
    $page.innerHTML = `<div style="padding:80px 28px;text-align:center"><div class="auth-spinner"></div><h2>正在认证</h2><p style="color:#8895a6;font-size:14px;line-height:1.8">正在核验您的企业信息<br>请稍候</p></div>`;
    // 原型模拟后端核验结果，正式接入时由服务端调用认证接口并返回结果。
    setTimeout(() => {
      const top = stack[stack.length - 1];
      if (!top || top.name !== 'esignAuth') return;
      const state = Store.get();
      Object.assign(state.currentUser, state.esignDraft, { authStatus: 'verified' });
      const user = state.users.find(item => item.id === state.currentUser.id);
      if (user) Object.assign(user, state.esignDraft, { authStatus: 'verified' });
      state.esignAuthTime = Date.now();
      state.isLoggedIn = false;
      if (state.currentUser.id.startsWith('DEMO_')) {
        state.demoAccounts = state.demoAccounts || {};
        state.demoAccounts[state.currentUser.id] = { ...state.currentUser };
      }
      reset('login');
      Store.set(state);
      toast('企业认证成功，请重新登录');
    }, 1600);
  });
  // 原型每次打开先展示登录入口，认证状态在登录后检查。
  reset('login');
  // 初始化 Lucide 图标
  if (window.lucide) {
    lucide.createIcons();
  }
})();
