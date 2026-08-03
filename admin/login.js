// 运营后台登录逻辑
(function () {
  const $form = document.getElementById('loginForm');
  const $username = document.getElementById('username');
  const $password = document.getElementById('password');
  const $errorMsg = document.getElementById('errorMsg');

  // 显示错误信息
  function showError(msg) {
    $errorMsg.textContent = msg;
    $errorMsg.classList.add('show');
    setTimeout(() => {
      $errorMsg.classList.remove('show');
    }, 3000);
  }

  // 检查是否已登录
  function checkLogin() {
    try {
      const session = localStorage.getItem('admin_session');
      if (session) {
        const data = JSON.parse(session);
        // 验证会话有效性（24小时）
        if (data.loginAt && Date.now() - data.loginAt < 86400000) {
          // 已登录，跳转到后台首页
          window.location.href = 'index.html';
          return true;
        } else {
          // 会话过期
          localStorage.removeItem('admin_session');
        }
      }
    } catch (e) {
      localStorage.removeItem('admin_session');
    }
    return false;
  }

  // 登录处理
  function handleLogin(e) {
    e.preventDefault();

    const username = $username.value.trim();
    const password = $password.value.trim();

    if (!username || !password) {
      showError('请输入用户名和密码');
      return;
    }

    // 从 Store 获取账号数据
    const state = Store.get();
    const adminAccounts = state.adminAccounts || [];

    // 查找匹配的账号
    const account = adminAccounts.find(acc => acc.username === username);

    if (!account) {
      showError('用户名或密码错误');
      return;
    }

    // 验证密码
    if (account.password !== password) {
      showError('用户名或密码错误');
      return;
    }

    // 验证账号状态
    if (account.status !== 'active') {
      showError('该账号已被停用，请联系管理员');
      return;
    }

    // 登录成功
    const loginTime = Date.now();

    // 更新最后登录时间
    account.lastLoginAt = loginTime;

    // 更新 currentAdmin
    state.currentAdmin = {
      id: account.id,
      username: account.username,
      realName: account.realName,
      roleId: account.roleId,
      perms: account.perms || [],
    };

    Store.set(state);

    // 保存登录会话（包含完整账号信息）
    const sessionData = {
      adminId: account.id,
      username: account.username,
      realName: account.realName,
      roleId: account.roleId,
      perms: account.perms || [],
      loginAt: loginTime,
    };
    localStorage.setItem('admin_session', JSON.stringify(sessionData));

    // 记录操作日志
    Store.log('登录系统', `${account.realName}（${account.username}）`, account.username);

    // 跳转到后台首页
    window.location.href = 'index.html';
  }

  // 测试账号快速填充
  function setupTestAccounts() {
    document.querySelectorAll('.test-account-item').forEach(item => {
      item.addEventListener('click', () => {
        const username = item.dataset.username;
        const password = item.dataset.password;
        $username.value = username;
        $password.value = password;
        $username.focus();
      });
    });
  }

  // 初始化
  if (!checkLogin()) {
    $form.addEventListener('submit', handleLogin);
    setupTestAccounts();
    // 自动聚焦用户名输入框
    $username.focus();
  }
})();
