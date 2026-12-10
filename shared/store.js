// 共享数据层：localStorage 持久化 + BroadcastChannel 跨窗口实时同步
// 小程序端与运营后台都引用此文件，通过同源浏览器存储互通数据
(function (global) {
  const KEY = 'miniapp_demo_state_v5';
  const CH = 'miniapp_demo_bus';

  const channel = ('BroadcastChannel' in global) ? new BroadcastChannel(CH) : null;
  const listeners = new Set();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }
  function save(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  // 退款记录演示数据（运营后台发起 → 核对金额 → 原路退回）
  function seedRefundRequests(now) {
    return [
      {
        id: 'RF20261208001',
        userId: 'U10001',
        user: '湖北智科创新科技有限公司',
        phone: '138****8888',
        orderId: 'VO' + (now - 86400000 * 2),
        orderNo: 'VIP20261203001',
        requestedAic: 3000,
        amount: 300,
        balanceBefore: 7000,
        giftBalanceBefore: 0,
        reason: '公司项目方向调整，近期暂无报告需求，申请退还未消耗的充值余额。',
        note: '公司项目方向调整，近期暂无报告需求，申请退还未消耗的充值余额。',
        status: 'approved',
        createdAt: now - 3600000 * 5,
        refundedAic: 3000,
        processedAt: now - 3600000 * 4,
        processedBy: 'finance1（财务专员-李四）',
        processNote: '金额核对无误，已原路退回微信支付。',
        refundTradeNo: 'RF20261208001',
        refundChannel: '原路退回（微信支付）',
      },
      {
        id: 'RF20261207002',
        userId: 'U10002',
        user: '武汉云算科技有限公司',
        phone: '139****6666',
        orderId: 'VO' + (now - 86400000 * 5),
        orderNo: 'VIP20261203002',
        requestedAic: 1200,
        amount: 120,
        balanceBefore: 2693,
        giftBalanceBefore: 0,
        reason: '公司缩减预算，申请退回部分未使用余额，用于其他项目支出。',
        note: '公司缩减预算，申请退回部分未使用余额，用于其他项目支出。',
        status: 'approved',
        createdAt: now - 86400000 - 3600000 * 2,
        refundedAic: 1200,
        processedAt: now - 86400000 - 3600000,
        processedBy: 'finance1（财务专员-李四）',
        processNote: '金额核对无误，已原路退回微信支付。',
        refundTradeNo: 'RF20261207002',
        refundChannel: '原路退回（微信支付）',
      },
      {
        id: 'RF20261206003',
        userId: 'U10003',
        user: '荆楚智造工业互联网公司',
        phone: '137****1234',
        orderId: 'VO' + (now - 86400000 * 8),
        orderNo: 'VIP20261130003',
        requestedAic: 8000,
        amount: 800,
        balanceBefore: 15832,
        giftBalanceBefore: 500,
        reason: '年度预算核减，退回部分充值款用于现金流周转。',
        note: '年度预算核减，退回部分充值款用于现金流周转。',
        status: 'approved',
        createdAt: now - 86400000 * 2 - 3600000 * 3,
        refundedAic: 8000,
        processedAt: now - 86400000 * 2 - 3600000 * 2,
        processedBy: 'admin（系统管理员）',
        processNote: '与用户电话核实后按申请金额原路退回。',
        refundTradeNo: 'RF20261206003',
        refundChannel: '原路退回（微信支付）',
      },
      {
        id: 'RF20261204001',
        userId: 'U10001',
        user: '湖北智科创新科技有限公司',
        phone: '138****8888',
        orderId: 'VIP' + (now - 86400000 * 3),
        orderNo: 'VIP20261128001',
        requestedAic: 2000,
        amount: 200,
        refundedAic: 2000,
        balanceBefore: 9000,
        giftBalanceBefore: 0,
        reason: '账户余额使用完毕，申请退回剩余充值款。',
        note: '账户余额使用完毕，申请退回剩余充值款。',
        status: 'approved',
        createdAt: now - 86400000 * 6,
        processedAt: now - 86400000 * 4,
        processedBy: 'finance1（财务专员-李四）',
        processNote: '金额核对无误，已原路退回微信支付。',
        refundTradeNo: 'RF20261204001',
        refundChannel: '原路退回（微信支付）',
      },
      {
        id: 'RF20261203002',
        userId: 'U10002',
        user: '武汉云算科技有限公司',
        phone: '139****6666',
        orderId: 'VO' + (now - 86400000 * 5),
        orderNo: 'VIP20261126002',
        requestedAic: 800,
        amount: 80,
        refundedAic: 800,
        balanceBefore: 3493,
        giftBalanceBefore: 0,
        reason: '财务重复打款，申请退回多充值的 80 元。',
        note: '财务重复打款，申请退回多充值的 80 元。',
        status: 'approved',
        createdAt: now - 86400000 * 7,
        processedAt: now - 86400000 * 5,
        processedBy: 'finance1（财务专员-李四）',
        processNote: '与用户电话核实确为重复充值，已原路退回。',
        refundTradeNo: 'RF20261203002',
        refundChannel: '原路退回（微信支付）',
      },
      {
        id: 'RF20261130003',
        userId: 'U10002',
        user: '武汉云算科技有限公司',
        phone: '139****6666',
        orderId: 'VO' + (now - 86400000 * 5),
        orderNo: 'VIP20261126002',
        requestedAic: 4500,
        amount: 450,
        balanceBefore: 3493,
        giftBalanceBefore: 0,
        reason: '需要资金周转，申请全额退款。',
        note: '需要资金周转，申请全额退款。',
        status: 'rejected',
        createdAt: now - 86400000 * 9,
        processedAt: now - 86400000 * 8,
        processedBy: 'admin（系统管理员）',
        processNote: '申请金额超过可退余额（3493 AIC），且账户仍有报告服务进行中，已驳回。',
      },
    ];
  }

  // 初始数据
  function seed() {
    const now = Date.now();
    const state = {
      // 登录状态（新增）
      isLoggedIn: true,
      ehbAuthToken: 'mock_token_12345', // 鄂汇办认证token
      ehbAuthTime: now - 86400000 * 3,  // 鄂汇办认证时间
      currentUser: {
        id: 'U10001',
        phone: '138****8888',
        company: '湖北智科创新科技有限公司',
        creditCode: '91420100MA4K****XX',
        contact: '张经理',
        authStatus: 'verified', // unverified / pending / verified / rejected
        authMaterials: [],
        authNote: '',
        registerAt: now - 86400000 * 30,
        // 会员体系（AIC 余额制）：vipLevel 仅用于身份标签
        // none：未充值；vip：曾充值或有余额
        vipLevel: 'vip',
        vipExpireAt: now + 86400000 * 60,
        // SVIP 订阅（服务专属权益，按时长订阅）
        svipExpireAt: 0,
        // AIC 余额体系（1 元 = 10 AIC，一次性消耗）
        aicBalance: 7000,         // 当前可用 AIC（充值+赠送，消耗后扣减）
        aicTotalRecharged: 12000,  // 累计充值 AIC
        aicTotalConsumed: 3000,   // 累计已消耗 AIC（不可退）
        aicTotalRefunded: 2000,   // 累计已退款 AIC
        // 平台赠送 AIC：不可退费、不涉及发票，消耗时优先核销
        aicGiftBalance: 0,     // 当前余额中尚未消耗的赠送部分
        aicTotalGranted: 0,    // 累计赠送 AIC
        aicThreshold: 300,       // AIC 消耗最低保留金额（元），0 表示不限制
        aicThresholdMode: 'amount', // 阈值方式：amount 按金额 / percent 按百分比
        aicThresholdPercent: 0,     // 按百分比时的最低保留比例（%），0 表示不限制
      },
      // 报告库（10 类专业报告 × 3 档：简易版/标准版/专家版）
      reports: [
        {
          id: 'R1', name: '经营分析报告', cate: '企业经营', status: 'on', icon: 'bar-chart-3',
          desc: '盈利能力、偿债能力、运营效率、成长性多维度分析企业经营状况',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'period', label: '分析周期', placeholder: '如：近3年 / 2022-2024', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 2000, eta: '5 分钟', desc: '盈利、偿债、运营效率三大核心指标快速浏览，适合初步了解' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '30 分钟', desc: '全维度经营分析，支持同业横向对比与趋势研判，发现经营短板' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '2 小时', desc: '专家深度剖析经营问题，提供改进策略建议与行业最佳实践参考' },
          ],
        },
        {
          id: 'R2', name: '行业研究报告', cate: '产业洞察', status: 'on', icon: 'line-chart',
          desc: '行业现状、竞争格局、产业链上下游、政策环境与未来趋势研究',
          fields: [
            { key: 'industry', label: '目标行业', placeholder: '如：新能源汽车 / 工业互联网', required: true },
            { key: 'region', label: '研究区域', placeholder: '如：全国 / 湖北 / 武汉', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '5 分钟', desc: '行业基本概况、市场规模与核心竞争参与者快速扫描' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '40 分钟', desc: '产业链上下游全面拆解，竞争格局与政策环境深度分析' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '2 小时', desc: '未来趋势研判与投资机会识别，提供市场进入策略建议' },
          ],
        },
        {
          id: 'R3', name: '知识产权分析报告', cate: '知识产权', status: 'on', icon: 'lightbulb',
          desc: '专利布局、商标资产、软著情况、知识产权价值评估与风险识别',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'iptype', label: '关注 IP 类型', placeholder: '如：发明专利 / 商标 / 软著', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '5 分钟', desc: '企业名下专利、商标、软著数量统计与分布概览' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '30 分钟', desc: '专利布局与技术领域分布分析，附法律状态审查' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '2 小时', desc: '专利价值评估与IP战略规划，含侵权风险预警提示' },
          ],
        },
        {
          id: 'R4', name: '政策解读与申报建议报告', cate: '政策匹配', status: 'on', icon: 'landmark',
          desc: '精准匹配适用政策，深度解读条款细则，给出可落地的申报路径与材料清单',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'topic', label: '关注政策方向', placeholder: '如：高新技术企业认定 / 专精特新', required: true },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '3 分钟', desc: '自动匹配企业可申报的适用政策清单及资格初判' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '20 分钟', desc: '政策条款逐条解读，附完整申报流程与材料清单' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '90 分钟', desc: '深度合规分析与申报策略，提供材料模板与撰写指导' },
          ],
        },
        {
          id: 'R5', name: '法律合规风险报告', cate: '法律风控', status: 'on', icon: 'shield-alert',
          desc: '司法涉诉、行政处罚、经营异常、失信记录全面排查与合规建议',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'scope', label: '排查范围', placeholder: '如：近3年司法 / 全量历史', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '5 分钟', desc: '司法涉诉、行政处罚与经营异常等关键风险快速扫描' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '30 分钟', desc: '风险事件详情梳理，含关联人排查与风险等级评定' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '2 小时', desc: '深度合规审查与整改建议，出具专业法律意见书' },
          ],
        },
        {
          id: 'R6', name: '企业估值报告', cate: '价值评估', status: 'on', icon: 'trending-up',
          desc: '市场法、收益法、成本法多模型估值，输出合理价值区间',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'purpose', label: '估值用途', placeholder: '如：股权融资 / 并购 / 上市', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '8 分钟', desc: '单一估值模型快速测算，附带同业可比公司估值参考' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '45 分钟', desc: '多模型综合估值与敏感性分析，输出合理估值区间' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '3 小时', desc: '深度财务建模，识别价值驱动因素并提供估值提升策略' },
          ],
        },
        {
          id: 'R7', name: '尽职调查报告', cate: '尽调审查', status: 'on', icon: 'search',
          desc: '工商、财务、法律、税务、人事、知识产权六大维度全面尽调',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'purpose', label: '尽调用途', placeholder: '如：投资 / 并购 / 合作', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '10 分钟', desc: '工商信息、财务状况与法律风险三大基础维度概览' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '1 小时', desc: '工商、财务、法律等六维度系统尽调与风险评估' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '4 小时', desc: '深度交叉验证与关联交易穿透分析，附投后管理建议' },
          ],
        },
        {
          id: 'R8', name: '企业招商分析报告', cate: '招商引资', status: 'on', icon: 'briefcase',
          desc: '区域产业匹配、政策定制、落地条件分析，为招商提供决策依据',
          fields: [
            { key: 'region', label: '目标区域', placeholder: '如：武汉东湖高新区', required: true },
            { key: 'industry', label: '招商方向', placeholder: '如：人工智能 / 生物医药', required: true },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '8 分钟', desc: '目标区域产业基础与政策优势快速扫描与评估' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '40 分钟', desc: '精准招商定位与目标企业画像，定制化政策包设计' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '3 小时', desc: '系统性招商方案，含项目可行性论证与落地实施路径' },
          ],
        },
        {
          id: 'R9', name: '全面风险评估报告', cate: '综合风控', status: 'on', icon: 'alert-triangle',
          desc: '战略、市场、财务、运营、合规、信用六大风险全面评估',
          fields: [
            { key: 'target', label: '目标企业', placeholder: '请输入企业全称', required: true },
            { key: 'period', label: '评估周期', placeholder: '如：近12个月', required: false },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '8 分钟', desc: '战略、市场、财务等六大风险维度雷达图与关键风险点' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '45 分钟', desc: '风险量化评分与风险事件清单，综合等级评定' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '3 小时', desc: '深度风险图谱与预警体系构建，提供风险化解策略' },
          ],
        },
        {
          id: 'R10', name: '对标企业深度分析报告', cate: '对标分析', status: 'on', icon: 'users',
          desc: '选定标杆企业，从战略、产品、技术、财务、运营多维度深度对标',
          fields: [
            { key: 'target', label: '本方企业', placeholder: '请输入本方企业全称', required: true },
            { key: 'benchmark', label: '对标企业（最多3家）', placeholder: '多个企业用、分隔', required: true },
          ],
          tiers: [
            { id: 't1', name: '简易版', label: '快览', aic: 3000, eta: '10 分钟', desc: '营收、利润等基础财务指标对标与核心差异点速览' },
            { id: 't2', name: '标准版', label: '详细', aic: 5000, eta: '50 分钟', desc: '战略、产品、技术等多维度对标矩阵与差距量化分析' },
            { id: 't3', name: '专家版', label: '深度+策略', aic: 8000, eta: '3 小时', desc: '深度对标分析，规划学习路径与可执行的超越行动计划' },
          ],
        },
      ],
      // 服务（运营后台可配置预计 token 区间，按实际消耗结算）
      vasServices: [
        { id: 'V1', name: '数据资产服务', desc: '数据确权、存证、价值评估与合规交易撮合', vendor: '链谷数据', contact: '027-8888 0001', status: 'on', estTokenMin: 200000, estTokenMax: 400000 },
        { id: 'V2', name: '数据治理服务', desc: '数据质量管理、元数据治理、数据标准化与合规治理', vendor: '数治云图', contact: '027-8888 0002', status: 'on', estTokenMin: 250000, estTokenMax: 500000 },
        { id: 'V3', name: '数据交易服务', desc: '数据产品交易、数据资产流通与合规交易撮合', vendor: '数融交易', contact: '027-8888 0003', status: 'on', estTokenMin: 300000, estTokenMax: 600000 },
        { id: 'V4', name: '数据金融服务', desc: '数据资产质押融资、数据资产评估与金融产品设计', vendor: '数金科技', contact: '027-8888 0004', status: 'on', estTokenMin: 350000, estTokenMax: 700000 },
        { id: 'V5', name: '大模型数据加工服务', desc: 'AI训练数据清洗、标注、脱敏与结构化处理', vendor: '智源标注', contact: '027-8888 0005', status: 'on', estTokenMin: 200000, estTokenMax: 400000 },
        { id: 'V6', name: '大模型微调服务', desc: '垂直领域大模型微调、参数优化与性能调优', vendor: '智擎算力', contact: '027-8888 0006', status: 'on', estTokenMin: 400000, estTokenMax: 800000 },
        { id: 'V7', name: 'AI智能体研发服务', desc: '垂直领域 AI 智能体定制开发、部署与运维', vendor: '九鼎智能', contact: '027-8888 0007', status: 'on', estTokenMin: 450000, estTokenMax: 900000 },
        { id: 'V8', name: '模数共振服务', desc: '模型与数据协同优化、数据飞轮构建与智能反馈机制', vendor: '共振智联', contact: '027-8888 0008', status: 'on', estTokenMin: 500000, estTokenMax: 1000000 },
      ],
      // AIC 计费配置（运营后台可调）：每 1000 token 折算多少 AIC
      aicConfig: {
        tokenRate: 1,         // 1000 token = 1 AIC（即 1 AIC = 1000 token）
        unitLabel: '1 AIC / 1000 token',
        minBalanceReserve: 0, // 调用前的最低预留余额
      },
      // 服务商
      vendors: [
        { id: 'VD1', name: '链谷数据', scope: '数据资产服务', contact: '陈工 13900000001', status: 'approved' },
        { id: 'VD2', name: '数治云图', scope: '数据治理服务', contact: '李工 13900000002', status: 'approved' },
        { id: 'VD3', name: '数融交易', scope: '数据交易服务', contact: '王工 13900000003', status: 'approved' },
        { id: 'VD4', name: '数金科技', scope: '数据金融服务', contact: '赵工 13900000004', status: 'approved' },
        { id: 'VD5', name: '智源标注', scope: '大模型数据加工服务', contact: '孙工 13900000005', status: 'approved' },
        { id: 'VD6', name: '智擎算力', scope: '大模型微调服务', contact: '周工 13900000006', status: 'approved' },
        { id: 'VD7', name: '九鼎智能', scope: 'AI智能体研发服务', contact: '钱工 13900000007', status: 'approved' },
        { id: 'VD8', name: '共振智联', scope: '模数共振服务', contact: '吴工 13900000008', status: 'approved' },
      ],
      // 订单（小程序使用记录，含报告档位与AIC消耗）
      orders: [
        // 报告订单 - 关联完整合同
        {
          id: 'O' + (now - 86400000 * 10),
          type: 'report',
          refId: 'R1',
          refName: '企业经营分析报告',
          spec: 'aic',
          tierId: 't2',
          tierName: '标准版',
          aicCost: 300,
          amount: 300,
          payStatus: 'paid',
          status: 'completed',
          userId: 'U10001',
          user: '湖北创新科技有限公司',
          createdAt: now - 86400000 * 10,
          paidAt: now - 86400000 * 10 + 60000,
          tradeNo: 'AIC' + (now - 86400000 * 10),
          payMethod: 'AIC 余额',
          contractId: 'CT' + (now - 86400000 * 10),
          invoiceId: null,
          note: '按实际用量结算：300 AIC',
          reportStatus: 'ready',
          reportFile: '企业经营分析报告_武汉某科技公司.pdf',
          target: '武汉某科技公司',
          inputs: { target: '武汉某科技公司', period: '近3年' }
        },
        // 原有订单
        {
          id: 'O' + (now - 1000000), type: 'report', refId: 'R1', refName: '经营分析报告', spec: 'aic',
          tierId: 't2', tierName: '标准版', aicCost: 150, amount: 150,
          payStatus: 'paid', status: 'completed', userId: 'U10001', user: '湖北智科创新',
          createdAt: now - 86400000 * 5, paidAt: now - 86400000 * 5 + 60000,
          tradeNo: 'AIC' + (now - 1000000), payMethod: 'AIC 余额',
          contractId: 'CT' + (now - 1000000), invoiceId: null, note: '按实际用量结算：150 AIC',
          reportStatus: 'ready', reportFile: '经营分析报告_某科技股份有限公司.pdf',
          target: '某科技股份有限公司',
          inputs: { target: '某科技股份有限公司', period: '近3年' },
        },
      ],
      // 服务订单（SVIP权益使用记录）
      vasOrders: [
        { id: 'VO' + (now - 2000000), serviceId: 'V1', serviceName: '知识产权服务', userId: 'U10001', user: '湖北智科创新', progress: 'in_progress', createdAt: now - 86400000 * 3, note: '专利申请代理（SVIP权益）' },
      ],
      // 服务咨询请求（小程序 → 后台）
      vasRequests: [],
      // 后台生成报告记录（运营后台生成后上传）
      generatedReports: [
        { id: 'GR' + (now - 1000000), orderId: 'O' + (now - 1000000), userId: 'U10001', reportId: 'R1', tierId: 't2', title: '经营分析报告（标准版）', target: '某科技股份有限公司', summary: '该企业经营状况良好，盈利能力稳定，运营效率高于行业平均水平。', generatedAt: now - 86400000 * 5 + 600000, generatedBy: 'system' },
      ],
      // 报告生成记录（旧，保留兼容）
      reportRecords: [],
      // 已购报告（可在小程序"我的-报告库"查看）
      purchasedReports: [
        { id: 'PR' + (now - 1000000), orderId: 'O' + (now - 1000000), reportId: 'R1', reportName: '经营分析报告', tierId: 't2', tierName: '标准版', target: '某科技股份有限公司', inputs: { target: '某科技股份有限公司', period: '近3年' }, aicCost: 150, purchasedAt: now - 86400000 * 5, readyAt: now - 86400000 * 5 + 600000, userId: 'U10001', reportStatus: 'ready' },
      ],
      // 电子合同模板
      contractTemplates: [
        { id: 'CTPL3', name: 'AIC充值服务合同模板 v1.0', forType: 'vip', version: '1.0', content: '甲方（购买方）：{{company}}\n乙方（服务方）：企融通\n\n鉴于甲方拟向乙方购买AIC余额充值服务，双方依据《中华人民共和国民法典》及相关法律法规，经友好协商，达成如下协议：\n\n一、服务内容\n1.1 甲方购买套餐：{{product}}，充值金额 {{amount}}，到账 {{aic}}。\n1.2 AIC余额可用于兑换平台各类企业报告及增值服务。\n1.3 充值金额与AIC比例为1:10（1元=10 AIC），实时到账。\n\n二、双方权利与义务\n2.1 甲方保证充值资金来源合法，使用用途合规。\n2.2 乙方保证AIC余额到账及时、数据准确、系统稳定。\n2.3 甲方剩余未消耗的AIC余额可申请退款，已消耗部分不可退。\n\n三、合同生效与终止\n3.1 本合同经甲乙双方电子签章后即时生效。\n3.2 本合同采用电子合同形式，具备完全法律效力，与纸质合同同等有效。\n3.3 甲方AIC余额全部消耗或退款完毕后，本合同自动终止。\n\n四、争议解决\n4.1 因本合同产生的争议，双方应友好协商解决。\n4.2 协商不成的，提交乙方所在地有管辖权的人民法院裁决。\n\n甲方（签章）：{{company}}\n乙方（签章）：企融通 [电子章]\n签署日期：{{date}}\n\n---\n合同编号：{{contractId}}\nCA认证：已通过合规电子认证', updatedAt: now - 86400000 * 30 },
        { id: 'CTPL4', name: 'SVIP增值服务合同模板 v1.0', forType: 'svip', version: '1.0', content: '甲方（购买方）：{{company}}\n乙方（服务方）：企融通\n\n鉴于甲方拟向乙方购买SVIP尊享版会员服务，双方依据《中华人民共和国民法典》及相关法律法规，经友好协商，达成如下协议：\n\n一、服务内容\n1.1 甲方购买套餐：{{product}}，服务费用 {{amount}}，有效期 {{duration}}天。\n1.2 SVIP会员期间，甲方可免费使用乙方平台全部服务（知识产权、数据资产、AI数据加工、AI智能体开发、科创数据治理、大模型部署运维共六大类）。\n\n二、服务期限\n2.1 本服务有效期以甲方购买套餐约定为准（{{duration}}天）。\n2.2 同等级套餐续费可叠加有效期。\n2.3 SVIP到期后相关权益自动终止，甲方可选择续费。\n\n三、双方权利与义务\n3.1 甲方在SVIP有效期内享有对应服务权益。\n3.2 乙方保证服务的稳定可用和服务质量。\n3.3 SVIP与AIC余额相互独立，报告功能继续按AIC消耗。\n\n四、合同生效\n4.1 本合同经甲乙双方电子签章后即时生效。\n4.2 本合同采用电子合同形式，具备完全法律效力，与纸质合同同等有效。\n\n五、争议解决\n5.1 因本合同产生的争议，双方应友好协商解决。\n5.2 协商不成的，提交乙方所在地有管辖权的人民法院裁决。\n\n甲方（签章）：{{company}}\n乙方（签章）：企融通 [电子章]\n签署日期：{{date}}\n\n---\n合同编号：{{contractId}}\nCA认证：已通过合规电子认证', updatedAt: now - 86400000 * 30 },
      ],
      // 已签合同
      contracts: [
        // 旧版本数据（无content字段）- 用于测试兼容性
        { id: 'CT' + (now - 1000000), orderId: 'O' + (now - 1000000), templateId: 'CTPL1', userId: 'U10001', user: '湖北智科创新', signedAt: now - 86400000 * 5 + 30000, sealed: true },

        // AIC充值合同 - 完整示例
        {
          id: 'CT' + (now - 86400000 * 3),
          orderId: 'VIP' + (now - 86400000 * 3),
          templateId: 'CTPL3',
          userId: 'U10001',
          user: '湖北创新科技有限公司',
          content: `甲方（购买方）：湖北创新科技有限公司
乙方（服务方）：企融通

鉴于甲方拟向乙方购买AIC余额充值服务，双方依据《中华人民共和国民法典》及相关法律法规，经友好协商，达成如下协议：

一、服务内容
1.1 甲方购买套餐：1000元AIC，充值金额 ¥1000，到账 10000 AIC。
1.2 AIC余额可用于兑换平台各类企业报告及增值服务。
1.3 充值金额与AIC比例为1:10（1元=10 AIC），实时到账。

二、双方权利与义务
2.1 甲方保证充值资金来源合法，使用用途合规。
2.2 乙方保证AIC余额到账及时、数据准确、系统稳定。
2.3 甲方剩余未消耗的AIC余额可申请退款，已消耗部分不可退。

三、合同生效与终止
3.1 本合同经甲乙双方电子签章后即时生效。
3.2 本合同采用电子合同形式，具备完全法律效力，与纸质合同同等有效。
3.3 甲方AIC余额全部消耗或退款完毕后，本合同自动终止。

四、争议解决
4.1 因本合同产生的争议，双方应友好协商解决。
4.2 协商不成的，提交乙方所在地有管辖权的人民法院裁决。

甲方（签章）：湖北创新科技有限公司
乙方（签章）：企融通 [电子章]
签署日期：${new Date(now - 86400000 * 3).toLocaleDateString('zh-CN')}

---
合同编号：CT${now - 86400000 * 3}
CA认证：已通过合规电子认证`,
          signedAt: now - 86400000 * 3,
          sealed: true,
          sealedAt: now - 86400000 * 3
        },

        // SVIP会员合同 - 完整示例
        {
          id: 'CT' + (now - 86400000 * 7),
          orderId: 'SVP' + (now - 86400000 * 7),
          templateId: 'CTPL4',
          userId: 'U10002',
          user: '武汉智慧数字科技有限公司',
          content: `甲方（购买方）：武汉智慧数字科技有限公司
乙方（服务方）：企融通

鉴于甲方拟向乙方购买SVIP尊享版会员服务，双方依据《中华人民共和国民法典》及相关法律法规，经友好协商，达成如下协议：

一、服务内容
1.1 甲方购买套餐：SVIP 季度版，服务费用 ¥2888，有效期 90天。
1.2 SVIP会员期间，甲方可免费使用乙方平台全部服务（知识产权、数据资产、AI数据加工、AI智能体开发、科创数据治理、大模型部署运维共六大类）。

二、服务期限
2.1 本服务有效期以甲方购买套餐约定为准（90天）。
2.2 同等级套餐续费可叠加有效期。
2.3 SVIP到期后相关权益自动终止，甲方可选择续费。

三、双方权利与义务
3.1 甲方在SVIP有效期内享有对应服务权益。
3.2 乙方保证服务的稳定可用和服务质量。
3.3 SVIP与AIC余额相互独立，报告功能继续按AIC消耗。

四、合同生效
4.1 本合同经甲乙双方电子签章后即时生效。
4.2 本合同采用电子合同形式，具备完全法律效力，与纸质合同同等有效。

五、争议解决
5.1 因本合同产生的争议，双方应友好协商解决。
5.2 协商不成的，提交乙方所在地有管辖权的人民法院裁决。

甲方（签章）：武汉智慧数字科技有限公司
乙方（签章）：企融通 [电子章]
签署日期：${new Date(now - 86400000 * 7).toLocaleDateString('zh-CN')}

---
合同编号：CT${now - 86400000 * 7}
CA认证：已通过合规电子认证`,
          signedAt: now - 86400000 * 7,
          sealed: true,
          sealedAt: now - 86400000 * 7
        },

        // 报告订单合同 - 完整示例
        {
          id: 'CT' + (now - 86400000 * 10),
          orderId: 'O' + (now - 86400000 * 10),
          templateId: 'CTPL1',
          userId: 'U10001',
          user: '湖北创新科技有限公司',
          content: `甲方（购买方）：湖北创新科技有限公司
乙方（服务方）：企融通

鉴于甲方拟向乙方购买企业报告服务，双方依据《中华人民共和国民法典》及相关法律法规，经友好协商，达成如下协议：

一、服务内容
1.1 甲方购买报告：企业经营分析报告
1.2 报告类型：标准版
1.3 服务费用：消耗 300 AIC
1.4 分析对象：武汉某科技公司

二、服务标准
2.1 乙方承诺报告数据来源合法、真实、有效。
2.2 报告生成时间：下单后5分钟内完成。
2.3 报告有效期：永久有效，可随时查看和下载。

三、双方权利与义务
3.1 甲方保证使用报告服务用于合法商业目的。
3.2 乙方保证报告质量符合平台标准。
3.3 报告一经生成，所消耗的AIC不予退还。

四、合同生效
4.1 本合同经甲乙双方电子签章后即时生效。
4.2 本合同采用电子合同形式，具备完全法律效力，与纸质合同同等有效。

五、争议解决
5.1 因本合同产生的争议，双方应友好协商解决。
5.2 协商不成的，提交乙方所在地有管辖权的人民法院裁决。

甲方（签章）：湖北创新科技有限公司
乙方（签章）：企融通 [电子章]
签署日期：${new Date(now - 86400000 * 10).toLocaleDateString('zh-CN')}

---
合同编号：CT${now - 86400000 * 10}
CA认证：已通过合规电子认证`,
          signedAt: now - 86400000 * 10,
          sealed: true,
          sealedAt: now - 86400000 * 10
        }
      ],
      // AIC 充值套餐（固定面额，1 元 = 10 AIC；运营后台可配置）
      vipPlans: [
        { id: 'VP1', name: '100元AIC', amount: 100, aic: 1000, status: 'on', desc: '入门体验：约可获取 1 份基础报告' },
        { id: 'VP2', name: '200元AIC', amount: 200, aic: 2000, status: 'on', desc: '常用套餐：可使用多项报告与查询' },
        { id: 'VP3', name: '500元AIC', amount: 500, aic: 5000, status: 'on', desc: '组合套餐：报告+部分服务' },
        { id: 'VP4', name: '1000元AIC', amount: 1000, aic: 10000, status: 'on', desc: '常规企业用户优选' },
        { id: 'VP5', name: '2000元AIC', amount: 2000, aic: 20000, status: 'on', desc: '团队/项目周期使用推荐' },
        { id: 'VP6', name: '5000元AIC', amount: 5000, aic: 50000, status: 'on', desc: '大额备用：覆盖全部服务种类' },
      ],
      // SVIP 套餐配置（服务专属权益，按时长订阅）
      svipPlans: [
        { id: 'SVP1', name: 'SVIP 月卡', price: 299, duration: 30, status: 'on', desc: '免费使用全部服务 30 天' },
        { id: 'SVP2', name: 'SVIP 季卡', price: 799, duration: 90, status: 'on', desc: '季度畅享全部服务' },
        { id: 'SVP3', name: 'SVIP 年卡', price: 2599, duration: 365, status: 'on', desc: '全年畅享所有服务 + 专属客服' },
      ],
      // VIP 充值订单（AIC 充值流水 + SVIP 订阅订单）
      vipOrders: [
        // AIC 充值订单 - 关联合同CT
        {
          id: 'VIP' + (now - 86400000 * 3),
          kind: 'aic',
          userId: 'U10001',
          user: '湖北创新科技有限公司',
          planName: '1000元AIC',
          amount: 1000,
          aic: 10000,
          payStatus: 'paid',
          payMethod: '微信支付',
          tradeNo: 'WX' + (now - 86400000 * 3),
          createdAt: now - 86400000 * 3,
          paidAt: now - 86400000 * 3 + 120000,
          contractId: 'CT' + (now - 86400000 * 3),
          invoiceId: null
        },
        // SVIP 订阅订单 - 关联合同CT
        {
          id: 'SVP' + (now - 86400000 * 7),
          kind: 'svip',
          userId: 'U10002',
          user: '武汉智慧数字科技有限公司',
          planName: 'SVIP 季度版',
          amount: 2888,
          duration: 90,
          payStatus: 'paid',
          payMethod: '微信支付',
          tradeNo: 'WX' + (now - 86400000 * 7),
          createdAt: now - 86400000 * 7,
          paidAt: now - 86400000 * 7 + 180000,
          contractId: 'CT' + (now - 86400000 * 7),
          effectiveTo: now + 86400000 * 83,
          invoiceId: null
        },
        // 原有订单数据
        { id: 'VO' + (now - 86400000 * 2), kind: 'aic', userId: 'U10001', user: '湖北智科创新科技有限公司', planName: '1000元AIC', amount: 1000, aic: 10000, payStatus: 'paid', payMethod: '微信支付', tradeNo: 'WX' + (now - 86400000 * 2), createdAt: now - 86400000 * 2, paidAt: now - 86400000 * 2 + 120000, invoiceId: null },
        { id: 'VO' + (now - 86400000 * 5), kind: 'aic', userId: 'U10002', user: '武汉云算科技有限公司', planName: '500元AIC', amount: 500, aic: 5000, payStatus: 'paid', payMethod: '微信支付', tradeNo: 'WX' + (now - 86400000 * 5), createdAt: now - 86400000 * 5, paidAt: now - 86400000 * 5 + 90000, invoiceId: null },
        { id: 'VO' + (now - 86400000 * 8), kind: 'aic', userId: 'U10003', user: '荆楚智造工业互联网公司', planName: '2000元AIC', amount: 2000, aic: 20000, payStatus: 'paid', payMethod: '微信支付', tradeNo: 'WX' + (now - 86400000 * 8), createdAt: now - 86400000 * 8, paidAt: now - 86400000 * 8 + 150000, deliveryStatus: 'completed', completedAt: now - 86400000 * 7, invoiceId: null },
        { id: 'VO' + (now - 86400000 * 1), kind: 'aic', userId: 'U10001', user: '湖北智科创新科技有限公司', planName: '200元AIC', amount: 200, aic: 2000, payStatus: 'pending', payMethod: null, tradeNo: null, createdAt: now - 86400000 * 1, paidAt: null, invoiceId: null },
        // SVIP 订阅订单
        { id: 'VO' + (now - 86400000 * 10), kind: 'svip', userId: 'U10003', user: '荆楚智造工业互联网公司', planName: 'SVIP 年卡', amount: 2599, duration: 365, payStatus: 'paid', payMethod: '微信支付', tradeNo: 'WX' + (now - 86400000 * 10), createdAt: now - 86400000 * 10, paidAt: now - 86400000 * 10 + 180000, effectiveTo: now + 86400000 * 355, invoiceId: null },
        { id: 'VO' + (now - 86400000 * 15), kind: 'svip', userId: 'U10002', user: '武汉云算科技有限公司', planName: 'SVIP 季卡', amount: 799, duration: 90, payStatus: 'paid', payMethod: '微信支付', tradeNo: 'WX' + (now - 86400000 * 15), createdAt: now - 86400000 * 15, paidAt: now - 86400000 * 15 + 120000, effectiveTo: now + 86400000 * 75, invoiceId: null },
        { id: 'VO' + (now - 86400000 * 3), kind: 'svip', userId: 'U10001', user: '湖北智科创新科技有限公司', planName: 'SVIP 月卡', amount: 299, duration: 30, payStatus: 'paid', payMethod: '微信支付', tradeNo: 'WX' + (now - 86400000 * 3), createdAt: now - 86400000 * 3, paidAt: now - 86400000 * 3 + 90000, effectiveTo: now + 86400000 * 27, invoiceId: null },
        { id: 'VO' + (now - 3600000), kind: 'svip', userId: 'U10002', user: '武汉云算科技有限公司', planName: 'SVIP 月卡', amount: 299, duration: 30, payStatus: 'pending', payMethod: null, tradeNo: null, createdAt: now - 3600000, paidAt: null, effectiveTo: null, invoiceId: null },
      ],
      // AIC 消耗记录（按 token 实际消耗结算；运营后台用于按日/按人统计）
      aicConsumptions: [
        // 当前小程序用户 U10001 的多日消耗记录（用于按日期统计展示）
        { id: 'AC' + (now - 3600000 * 2), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R1', refName: '企业尽调报告', tokens: 118600, aicCost: 118.6, createdAt: now - 3600000 * 2 },
        { id: 'AC' + (now - 3600000 * 5), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'vas', refId: 'V2', refName: '融资顾问咨询', tokens: 32400, aicCost: 32.4, createdAt: now - 3600000 * 5 },
        { id: 'AC' + (now - 86400000 * 1 - 3600000 * 3), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R2', refName: '产业分析报告', tokens: 75800, aicCost: 75.8, createdAt: now - 86400000 * 1 - 3600000 * 3 },
        { id: 'AC' + (now - 86400000 * 1 - 3600000 * 8), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R3', refName: '经营报告', tokens: 52100, aicCost: 52.1, createdAt: now - 86400000 * 1 - 3600000 * 8 },
        { id: 'AC' + (now - 86400000 * 2 - 3600000 * 4), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'vas', refId: 'V1', refName: '知识产权服务', tokens: 186500, aicCost: 186.5, createdAt: now - 86400000 * 2 - 3600000 * 4 },
        { id: 'AC' + (now - 86400000 * 3 - 3600000 * 2), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R6', refName: '综合评估报告', tokens: 142300, aicCost: 142.3, createdAt: now - 86400000 * 3 - 3600000 * 2 },
        { id: 'AC' + (now - 86400000 * 3 - 3600000 * 7), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R4', refName: '风险预警报告', tokens: 61700, aicCost: 61.7, createdAt: now - 86400000 * 3 - 3600000 * 7 },
        { id: 'AC' + (now - 86400000 * 3 - 3600000 * 10), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'vas', refId: 'V3', refName: '政策申报辅导', tokens: 45900, aicCost: 45.9, createdAt: now - 86400000 * 3 - 3600000 * 10 },
        { id: 'AC' + (now - 86400000 * 5 - 3600000 * 3), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R5', refName: '尽调核查报告', tokens: 98200, aicCost: 98.2, createdAt: now - 86400000 * 5 - 3600000 * 3 },
        { id: 'AC' + (now - 86400000 * 7 - 3600000 * 6), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R2', refName: '产业分析报告', tokens: 71200, aicCost: 71.2, createdAt: now - 86400000 * 7 - 3600000 * 6 },
        { id: 'AC' + (now - 86400000 * 10 - 3600000 * 5), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'vas', refId: 'V4', refName: '税筹合规诊断', tokens: 128700, aicCost: 128.7, createdAt: now - 86400000 * 10 - 3600000 * 5 },
        { id: 'AC' + (now - 86400000 * 14 - 3600000 * 4), userId: 'U10001', user: '湖北智科创新科技有限公司', refType: 'report', refId: 'R1', refName: '企业尽调报告', tokens: 106400, aicCost: 106.4, createdAt: now - 86400000 * 14 - 3600000 * 4 },
        // 其他用户的记录（用于运营后台统计）
        { id: 'AC' + (now - 86400000 * 1), userId: 'U10002', user: '武汉云算科技有限公司', refType: 'report', refId: 'R1', refName: '企业尽调报告', tokens: 102500, aicCost: 102.5, createdAt: now - 86400000 * 1 },
        { id: 'AC' + (now - 86400000 * 1 - 100), userId: 'U10002', user: '武汉云算科技有限公司', refType: 'report', refId: 'R3', refName: '经营报告', tokens: 48200, aicCost: 48.2, createdAt: now - 86400000 * 1 - 60000 },
        { id: 'AC' + (now - 86400000 * 2), userId: 'U10003', user: '荆楚智造工业互联网公司', refType: 'vas', refId: 'V1', refName: '知识产权服务', tokens: 213400, aicCost: 213.4, createdAt: now - 86400000 * 2 },
        { id: 'AC' + (now - 86400000 * 3), userId: 'U10003', user: '荆楚智造工业互联网公司', refType: 'report', refId: 'R6', refName: '综合评估报告', tokens: 134900, aicCost: 134.9, createdAt: now - 86400000 * 3 },
        { id: 'AC' + (now - 86400000 * 4), userId: 'U10003', user: '荆楚智造工业互联网公司', refType: 'report', refId: 'R2', refName: '产业分析报告', tokens: 68500, aicCost: 68.5, createdAt: now - 86400000 * 4 },
      ],
      // 退款记录：由运营后台发起
      refundRequests: seedRefundRequests(now),
      // 平台赠送 AIC 记录：不可退费、不涉及发票
      aicGrants: [
        { id: 'AG' + (now - 86400000 * 6), userId: 'U10003', user: '荆楚智造工业互联网公司', amount: 500, note: '新用户欢迎礼', grantedAt: now - 86400000 * 6, operator: 'admin' },
      ],
      // 印章
      seals: [
        { id: 'SL1', name: '企融通电子章', uploader: '系统', authorized: true, useCount: 1, lastUsedAt: now - 86400000 * 5 },
      ],
      // 发票抬头
      invoiceProfiles: [
        { id: 'IP1', userId: 'U10001', isDefault: true, title: '湖北智科创新科技有限公司', taxNo: '91420100MA4K****XX', address: '武汉市东湖高新区', phone: '027-87654321', bank: '工商银行武汉东湖支行', bankNo: '4000 1234 5678 9012' },
      ],
      // 开票申请
      invoiceRequests: [
        { id: 'IR1', orderId: 'O' + (now - 1000000), userId: 'U10001', user: '138****8888', title: '湖北智科创新科技有限公司', taxNo: '91420100MA4K****XX', amount: 150, status: 'pending', createdAt: now - 86400000 * 2 },
        { id: 'IR2', orderId: 'O' + (now - 2000000), userId: 'U10001', user: '138****8888', title: '湖北智科创新科技有限公司', taxNo: '91420100MA4K****XX', amount: 200, status: 'approved', createdAt: now - 86400000 * 5 },
      ],
      // 已开发票
      invoices: [
        { id: 'IV1', no: 'INV' + (now - 3000000), orderId: 'O' + (now - 2000000), userId: 'U10001', user: '138****8888', title: '湖北智科创新科技有限公司', taxNo: '91420100MA4K****XX', amount: 200, issuedAt: now - 86400000 * 4, source: 'manual', invoiceFile: '发票-湖北智科创新科技-200元.pdf' },
        { id: 'IV2', no: 'INV' + (now - 4000000), orderId: 'O' + (now - 3000000), userId: 'U10001', user: '138****8888', title: '湖北智科创新科技有限公司', taxNo: '91420100MA4K****XX', amount: 500, issuedAt: now - 86400000 * 10, source: 'manual', invoiceFile: '发票-湖北智科创新科技-500元.pdf' },
      ],
      // 发票配置
      invoiceConfig: { defaultTitle: '电子发票', vendor: '诺诺网', vendorApiOk: true },
      // 政策地区（固定字典）
      policyRegions: [
        '国家部委', '湖北省', '武汉', '武汉长江新区', '新洲区',
        '洪山区', '蔡甸区', '汉阳区', '武汉东湖新技术开发区',
        '武汉经济技术开发区（汉南区）', '武昌区', '江岸区', '江夏区',
        '江汉区', '青山区', '武汉东湖生态旅游风景区', '黄陂区',
        '硚口区', '东西湖区',
      ],
      // 政策分类（固定字典）
      policyCates: [
        '低空经济', '碳达峰', '资质认定与奖励', '高增长 / 独角兽', '转型转产',
        '贷款贴息贴保', '中小微企业', '产业联盟', '节能减排', '企业培训',
        '社会组织', '上市 / 并购', '科研立项', '商贸物流', '房租水电补贴',
        '税收优惠', '中介服务', '股权资助', '品牌 / 市场开拓', '消费促进',
        '活动策划', '信息化 / 工业互联网', '稳企稳岗', '传统产业', '创新载体',
        '事前资助', '新基建', '事后资助', '科技成果奖励', '专精特新',
        '产业化', '标准化', '扩产上规模', '大型企业', '招商引资',
        '重大项目', '高新技术企业', '应用示范', '知识产权', '人才认定与资助',
        '新兴产业', '配套资助', '研发中试', '技术改造', '总部企业',
        '产业基金', '创新创业', '研发资助',
      ],
      // 政策库
      policies: [
        { id: 'P1', region: '湖北省', cate: '资质认定与奖励', title: '湖北省高新技术企业认定奖励办法', summary: '对新认定的高新技术企业一次性奖励 30 万元', publishAt: now - 86400000 * 10, status: 'on' },
        { id: 'P2', region: '湖北省', cate: '中小微企业', title: '湖北省"专精特新"中小企业培育实施方案', summary: '入选企业可享技术改造专项支持', publishAt: now - 86400000 * 7, status: 'on' },
        { id: 'P3', region: '国家级', cate: '税收优惠', title: '小微企业所得税减免政策延续', summary: '年应纳税所得额≤300万部分按25%计入应纳税所得额', publishAt: now - 86400000 * 5, status: 'on' },
        { id: 'P4', region: '湖北省', cate: '科技成果奖励', title: '湖北省科技成果转化"赛马"项目申报', summary: '最高 500 万元转化资金支持', publishAt: now - 86400000 * 3, status: 'on' },
        { id: 'P5', region: '国家级', cate: '知识产权', title: '专利转化运用专项行动方案', summary: '推动高校院所存量专利向中小企业转化', publishAt: now - 86400000 * 2, status: 'on' },
        { id: 'P6', region: '湖北省', cate: '贷款贴息贴保', title: '武汉市科技型中小企业贷款贴息申报', summary: '按实际贷款利息的 50% 给予贴息', publishAt: now - 86400000 * 1, status: 'on' },
        { id: 'P7', region: '国家级', cate: '数字化转型', title: '中小企业数字化转型城市试点工作方案', summary: '遴选试点城市给予中央财政定额奖励', publishAt: now - 86400000 * 12, status: 'on' },
        { id: 'P8', region: '湖北省', cate: '人才引进', title: '湖北省"楚才卡"高层次人才服务实施办法', summary: '持卡人可享住房、医疗、子女教育等绿色通道', publishAt: now - 86400000 * 8, status: 'on' },
        { id: 'P9', region: '湖北省', cate: '创新创业', title: '东湖高新区"光谷3551"人才计划申报通知', summary: '入选人才最高可获 1000 万元综合资助', publishAt: now - 86400000 * 6, status: 'on' },
        { id: 'P10', region: '国家级', cate: '融资支持', title: '科技创新再贷款支持政策', summary: '面向科技型中小企业的优惠利率贷款通道', publishAt: now - 86400000 * 4, status: 'on' },
      ],
      // 政策匹配日志
      policyMatchLogs: [],
      // 政策推送任务
      policyPushTasks: [],
      // 政策收藏夹
      policyFavs: [],
      // 公告
      announcements: [
        { id: 'A1', content: '平台上线"产业匹配报告"，限时 8 折。即日起至本月底，购买产业匹配报告享 8 折优惠。', publishAt: now - 86400000 * 1, status: 'on' },
      ],
      // 第三方支付流水（VIP/SVIP 充值产生）
      payFlows: [
        { id: 'F20261204001', tradeNo: 'RF20261204001', orderId: 'RF20261204001', amount: -200, method: '原路退回', paidAt: now - 86400000 * 4, source: 'refund' },
        { id: 'F20261203002', tradeNo: 'RF20261203002', orderId: 'RF20261203002', amount: -80, method: '原路退回', paidAt: now - 86400000 * 5, source: 'refund' },
      ],
      // 对账单
      reconciles: [],
      // 结算单
      settlements: [],
      // 用户列表
      users: [
        { id: 'U10001', phone: '138****8888', company: '湖北智科创新科技有限公司', registerAt: now - 86400000 * 30, authStatus: 'verified', role: 'normal', vipLevel: 'vip', vipExpireAt: 0, svipExpireAt: now + 86400000 * 27, aicBalance: 7000, aicTotalRecharged: 12000, aicTotalConsumed: 3000, aicTotalRefunded: 2000, aicGiftBalance: 0, aicTotalGranted: 0, aicThreshold: 300, aicThresholdMode: 'amount', aicThresholdPercent: 0 },
        { id: 'U10002', phone: '139****6666', company: '武汉云算科技有限公司', registerAt: now - 86400000 * 12, authStatus: 'verified', role: 'normal', vipLevel: 'none', vipExpireAt: 0, svipExpireAt: 0, aicBalance: 2693, aicTotalRecharged: 5000, aicTotalConsumed: 1507, aicTotalRefunded: 800, aicGiftBalance: 0, aicTotalGranted: 0, aicThreshold: 300, aicThresholdMode: 'amount', aicThresholdPercent: 0 },
        { id: 'U10003', phone: '137****1234', company: '荆楚智造工业互联网公司', registerAt: now - 86400000 * 6, authStatus: 'verified', role: 'normal', vipLevel: 'vip', vipExpireAt: 0, svipExpireAt: 0, aicBalance: 15832, aicTotalRecharged: 20000, aicTotalConsumed: 4168, aicTotalRefunded: 0, aicGiftBalance: 500, aicTotalGranted: 500, aicThreshold: 0, aicThresholdMode: 'amount', aicThresholdPercent: 0 },
        // 小程序演示账号（演示场景：余额 5000 AIC，运营后台已设置阈值 3000 AIC）
        { id: 'DEMO_VERIFIED', phone: '13800138000', company: '武汉企融通演示科技有限公司', creditCode: '91420100MA4K12345X', contact: '张明', registerAt: now - 86400000 * 60, authStatus: 'verified', role: 'normal', vipLevel: 'vip', vipExpireAt: now + 86400000 * 90, svipExpireAt: 0, aicBalance: 5000, aicTotalRecharged: 5000, aicTotalConsumed: 0, aicTotalRefunded: 0, aicGiftBalance: 0, aicTotalGranted: 0, aicThreshold: 300, aicThresholdMode: 'amount', aicThresholdPercent: 0, aicMaxBalance: 5000 },
      ],
      // 小程序演示账号（登录页“演示账号”入口使用，保留余额与阈值配置）
      demoAccounts: {
        DEMO_VERIFIED: { id: 'DEMO_VERIFIED', phone: '13800138000', loginPhone: '13800138000', company: '武汉企融通演示科技有限公司', creditCode: '91420100MA4K12345X', contact: '张明', authStatus: 'verified', authMaterials: [], authNote: '', registerAt: now - 86400000 * 60, role: 'normal', vipLevel: 'vip', vipExpireAt: now + 86400000 * 90, svipExpireAt: 0, aicBalance: 5000, aicTotalRecharged: 5000, aicTotalConsumed: 0, aicTotalRefunded: 0, aicGiftBalance: 0, aicTotalGranted: 0, aicThreshold: 300, aicThresholdMode: 'amount', aicThresholdPercent: 0, aicMaxBalance: 5000 },
      },
      // 操作日志
      opLogs: [
        { id: 'LOG1', action: '会员调整', detail: '湖北智科创新科技有限公司 → SVIP', operator: 'admin', at: now - 86400000 * 1 },
      ],
      // 价格配置（演示：限时优惠）
      pricePromos: [],
      // 支付渠道
      payChannels: [
        { id: 'PC1', name: '微信支付', enabled: true, merchant: 'wx_xxx_8801' },
        { id: 'PC3', name: '银联', enabled: false, merchant: '' },
      ],
      // 后台权限角色
      roles: [
        { id: 'role_super_admin', name: '超级管理员', perms: ['*'], desc: '持有全部功能最高权限，无限制' },
        { id: 'role_operator', name: '普通运营', perms: ['dashboard.view', 'reportRecords.view', 'vasServices.view', 'users.view'], desc: '基础运营权限，可管理报告和服务' },
        { id: 'role_finance', name: '财务专员', perms: ['vipOrders.view', 'payFlows.view', 'invoices.view', 'refundRequests.view', 'aicConsumptions.view'], desc: '财务管理权限，处理支付、发票和退款' },
      ],
      // 运营后台账号
      adminAccounts: [
        {
          id: 'ADMIN001',
          username: 'admin',
          password: 'admin123',
          realName: '系统管理员',
          roleId: 'role_super_admin',
          status: 'active',
          phone: '138****0000',
          perms: ['*'],
          createdAt: now - 86400000 * 180,
          lastLoginAt: now - 3600000,
        },
        {
          id: 'ADMIN002',
          username: 'operator1',
          password: 'op123456',
          realName: '运营专员-张三',
          roleId: 'role_operator',
          status: 'active',
          phone: '139****1111',
          perms: [
            'reportRecords.view',
            'users.view',
            'announcements.view',
          ],
          createdAt: now - 86400000 * 90,
          lastLoginAt: now - 86400000 * 2,
        },
        {
          id: 'ADMIN003',
          username: 'finance1',
          password: 'fin123456',
          realName: '财务专员-李四',
          roleId: 'role_finance',
          status: 'active',
          phone: '137****2222',
          perms: [
            'vipOrders.view',
            'payFlows.view',
            'invoices.view',
            'refundRequests.view',
            'aicConsumptions.view',
          ],
          createdAt: now - 86400000 * 60,
          lastLoginAt: now - 86400000 * 1,
        },
      ],
      // 权限点定义（模块级）
      permissions: [
        { id: 'reportRecords.view', name: '报告生成记录', category: '报告与服务' },
        { id: 'vasServices.view', name: '服务管理', category: '报告与服务' },
        { id: 'vipPlans.view', name: 'AIC充值套餐', category: 'VIP余额' },
        { id: 'vipOrders.view', name: 'AIC充值订单', category: 'VIP余额' },
        { id: 'aicGrants.view', name: 'AIC赠送', category: 'VIP余额' },
        { id: 'aicConsumptions.view', name: 'AIC消耗统计', category: 'VIP余额' },
        { id: 'refundRequests.view', name: '退款管理', category: 'VIP余额' },
        { id: 'aicConfig.view', name: 'SVIP管理', category: 'VIP余额' },
        { id: 'payFlows.view', name: '支付流水', category: '订单与财务' },
        { id: 'invoices.view', name: '发票管理', category: '订单与财务' },
        { id: 'signRecords.view', name: '电子合同记录', category: '订单与财务' },
        { id: 'users.view', name: '用户管理', category: '用户与权限' },
        { id: 'announcements.view', name: '公告管理', category: '运营配置' },
        { id: 'businessIntents.view', name: '业务意向管理', category: '运营配置' },
        { id: 'opLogs.view', name: '操作日志', category: '运营配置' },
        { id: 'adminAccounts.view', name: '账号管理', category: '系统管理' },
        { id: 'roles.view', name: '角色管理', category: '系统管理' },
      ],
            // 当前登录的运营账号
      currentAdmin: {
        id: 'ADMIN001',
        username: 'admin',
        realName: '系统管理员',
        roleId: 'role_super_admin',
        perms: ['*'],
      },
      // 业务意向信息
      businessIntents: [
        { id: 'BI001', userId: 'U10001', company: '湖北智科创新科技有限公司', orgName: '武汉科技银行', expireDate: now + 86400000 * 30, amount: 5000000, createdAt: now - 86400000 * 5 },
        { id: 'BI002', userId: 'U10002', company: '武汉云算科技有限公司', orgName: '招商银行武汉分行', expireDate: now + 86400000 * 60, amount: 8000000, createdAt: now - 86400000 * 3 },
        { id: 'BI003', userId: 'U10001', company: '湖北智科创新科技有限公司', orgName: '浦发银行', expireDate: now + 86400000 * 90, amount: 3000000, createdAt: now - 86400000 * 2 },
        { id: 'BI004', userId: 'U10003', company: '荆楚智造工业互联网公司', orgName: '建设银行湖北省分行', expireDate: now + 86400000 * 30, amount: 12000000, createdAt: now - 86400000 },
      ],
      // 通用版本
      version: '1.0.0',
    };
    save(state);
    return state;
  }

  // 让「当前登录用户」与用户列表中的同一条记录指向同一个对象，保证小程序端与运营后台的数据实时一致
  const USER_SYNC_FIELDS = ['aicBalance', 'aicTotalRecharged', 'aicTotalConsumed', 'aicTotalRefunded', 'aicGiftBalance', 'aicTotalGranted', 'vipLevel', 'vipExpireAt', 'svipExpireAt', 'aicThreshold', 'aicThresholdMode', 'aicThresholdPercent', 'aicMaxBalance'];
  function bindCurrentUser() {
    if (!state || !state.currentUser || !Array.isArray(state.users)) return;
    const cur = state.currentUser;
    const u = state.users.find(x => x.id === cur.id);
    if (!u || u === cur) return;
    USER_SYNC_FIELDS.forEach(k => { if (typeof cur[k] !== 'undefined') u[k] = cur[k]; });
    state.currentUser = u;
  }

  let state = load() || seed();
  bindCurrentUser();

  // 兼容已完成初始化的旧演示数据：若退款申请为空，补充一批 mock 数据（仅执行一次）
  if (state && !state.refundMockMigrated) {
    if (!Array.isArray(state.refundRequests) || state.refundRequests.length === 0) {
      state.refundRequests = seedRefundRequests(Date.now());
    }
    state.refundMockMigrated = true;
    save(state);
  }

  // 兼容已初始化的旧演示数据：补齐阈值方式字段（默认按金额）
  if (state && !state.thresholdModeMigrated) {
    const ensureThresholdFields = (u) => {
      if (!u) return;
      if (u.aicThresholdMode !== 'amount' && u.aicThresholdMode !== 'percent') u.aicThresholdMode = 'amount';
      if (typeof u.aicThresholdPercent !== 'number') u.aicThresholdPercent = 0;
    };
    (state.users || []).forEach(ensureThresholdFields);
    ensureThresholdFields(state.currentUser);
    state.thresholdModeMigrated = true;
    save(state);
  }

  // 演示场景数据：小程序演示账号余额 5000 AIC、运营后台阈值为 3000 AIC；经营分析报告简易版消耗 2000 AIC
  if (state && !state.aicDemoScenarioMigrated) {
    const nowTs = Date.now();
    const demoId = 'DEMO_VERIFIED';
    const demoPatch = {
      phone: '13800138000', loginPhone: '13800138000', company: '武汉企融通演示科技有限公司',
      creditCode: '91420100MA4K12345X', contact: '张明', authStatus: 'verified',
      vipLevel: 'vip', vipExpireAt: nowTs + 86400000 * 90, svipExpireAt: 0,
      aicBalance: 5000, aicTotalRecharged: 5000, aicTotalConsumed: 0, aicTotalRefunded: 0,
      aicGiftBalance: 0, aicTotalGranted: 0,
      aicThreshold: 300, aicThresholdMode: 'amount', aicThresholdPercent: 0,
      aicMaxBalance: 5000,
    };
    state.users = state.users || [];
    let ui = state.users.findIndex(u => u.id === demoId);
    if (ui >= 0) {
      Object.assign(state.users[ui], demoPatch);
    } else {
      state.users.push(Object.assign({ id: demoId, registerAt: nowTs - 86400000 * 60, role: 'normal', authMaterials: [], authNote: '' }, demoPatch));
      ui = state.users.length - 1;
    }
    state.demoAccounts = state.demoAccounts || {};
    state.demoAccounts[demoId] = Object.assign({ id: demoId, registerAt: nowTs - 86400000 * 60, role: 'normal', authMaterials: [], authNote: '' }, state.demoAccounts[demoId] || {}, demoPatch);
    if (state.currentUser && state.currentUser.id === demoId) state.currentUser = state.users[ui];
    const rpt = (state.reports || []).find(r => r.id === 'R1');
    if (rpt && rpt.tiers && rpt.tiers[0]) rpt.tiers[0].aic = 2000;
    state.aicDemoScenarioMigrated = true;
    save(state);
  }

  // 演示账号 AIC 余额上限：最高 5000 AIC（超出则不可充值/赠送）
  if (state && !state.aicMaxCapMigrated) {
    const capDemoId = 'DEMO_VERIFIED';
    const demoUser = (state.users || []).find(u => u.id === capDemoId);
    if (demoUser) demoUser.aicMaxBalance = 5000;
    if (state.demoAccounts && state.demoAccounts[capDemoId]) state.demoAccounts[capDemoId].aicMaxBalance = 5000;
    if (state.currentUser && state.currentUser.id === capDemoId) state.currentUser.aicMaxBalance = 5000;
    state.aicMaxCapMigrated = true;
    save(state);
  }

  function get() { return state; }
  function set(updater) {
    const next = (typeof updater === 'function') ? updater(state) : updater;
    state = next;
    bindCurrentUser();
    save(state);
    notify('change', null);
  }
  // 局部更新某一字段路径数组并广播
  function patch(name, payload) {
    save(state);
    notify(name, payload);
  }
  function notify(name, payload) {
    listeners.forEach(fn => { try { fn(name, payload, state); } catch (e) {} });
    if (channel) channel.postMessage({ name, payload });
  }
  function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  if (channel) {
    channel.onmessage = (e) => {
      // 别的窗口写了 localStorage，重新载入再广播本地监听
      state = load() || state;
      bindCurrentUser();
      const { name, payload } = e.data || {};
      listeners.forEach(fn => { try { fn(name, payload, state); } catch (err) {} });
    };
  }
  // 监听同源其他 tab 的 storage 事件作为兜底
  global.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = load() || state;
      bindCurrentUser();
      listeners.forEach(fn => { try { fn('storage', null, state); } catch (err) {} });
    }
  });

  // 工具：生成 id / 写日志
  function uid(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  // 计算用户当前生效的最低保留 AIC：按金额为「元 × 10」，按百分比为「当前余额 × 比例」
  function thresholdReserveAic(user) {
    if (!user) return 0;
    if (user.aicThresholdMode === 'percent') {
      const pct = Math.max(0, Math.min(100, Number(user.aicThresholdPercent) || 0));
      return Math.round((user.aicBalance || 0) * pct / 100 * 100) / 100;
    }
    return Math.max(0, Number(user.aicThreshold) || 0) * 10;
  }
  function log(action, detail, operator = '系统') {
    state.opLogs.unshift({ id: uid('LG'), action, detail, operator, at: Date.now() });
    if (state.opLogs.length > 500) state.opLogs.length = 500;
  }

  // 重置（用于演示）
  function reset() {
    localStorage.removeItem(KEY);
    state = seed();
    bindCurrentUser();
    state.isLoggedIn = false;
    state.ehbAuthToken = '';
    state.ehbAuthTime = 0;
    notify('reset', null);
  }

  global.Store = { get, set, patch, on, uid, log, reset, thresholdReserveAic };
})(window);