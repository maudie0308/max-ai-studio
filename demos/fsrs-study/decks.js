/* ==========================================================================
 * 忆轨 FSRS v1.0 — 内置 5 大高频考学/外语/面试精选牌组（共 55 张高质量实卡）
 * 涵盖：考研政治、考公行测与申论、考研/雅思同义替换、数学/物理 KaTeX 公式、后端面试八股
 * ========================================================================== */
(function (global) {
  'use strict';

  const BUILTIN_DECKS = [
    {
      id: 'deck-math-physics',
      name: '数学/物理核心公式卡',
      subtitle: 'KaTeX 离线公式渲染 · 微积分/线代/概率/电磁',
      category: '理工公式',
      color: '#4f46e5',
      icon: '∑'
    },
    {
      id: 'deck-kaoyan-politics',
      name: '考研政治高频核心考点',
      subtitle: '马原/毛中特/史纲/思修 · 原生挖空背诵',
      category: '考研政治',
      color: '#dc2626',
      icon: '政'
    },
    {
      id: 'deck-gongkao',
      name: '考公行测常识与申论金句',
      subtitle: '资料分析速算/法律常识/申论高分规范词',
      category: '考公国省考',
      color: '#d97706',
      icon: '公'
    },
    {
      id: 'deck-ielts-vocab',
      name: '考研/雅思核心高频同义替换',
      subtitle: 'Band 8 学术词汇 · 真题语境挖空例句',
      category: '外语词汇',
      color: '#059669',
      icon: 'En'
    },
    {
      id: 'deck-dev-interview',
      name: '程序员 SQL/Python/后端八股',
      subtitle: 'MySQL/Redis/网络/并发/Python 面试核心',
      category: '技术面试',
      color: '#0284c7',
      icon: '</>'
    }
  ];

  const BUILTIN_CARDS = [
    /* ===================== 1. 数学/物理核心公式卡（11张） ===================== */
    {
      id: 'mp-01',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['高等数学', '微积分', '必考'],
      front:
        '### 牛顿—莱布尼茨公式与分部积分法\n\n' +
        '1. 若 $F(x)$ 是连续函数 $f(x)$ 在 $[a,b]$ 上的一个原函数，则定积分满足：\n' +
        '$$\\int_a^b f(x)\\,dx = {{c1::$F(b) - F(a)$::微积分基本定理}}$$\n' +
        '2. 设 $u(x), v(x)$ 具有连续导数，分部积分公式为：\n' +
        '$$\\int u\\,dv = {{c2::$uv - \\int v\\,du$::反对幂指三选 u}}$$',
      back:
        '**核心口诀（选 $u$ 优先级）**：**反**三角 > **对**数 > **幂**函数 > **指**数 > **三**角函数（越靠后越容易凑进 $dv$）。\n\n' +
        '**典型计算示例**：求 $\\int_0^1 x e^x\\,dx$\n' +
        '$$\\int_0^1 x\\,d(e^x) = \\Big[x e^x\\Big]_0^1 - \\int_0^1 e^x\\,dx = e - (e - 1) = 1$$\n' +
        '> 表格积分法可在一行内快速求解 $\\int x^n e^{ax}\\,dx$ 或 $\\int x^n \\sin(ax)\\,dx$。'
    },
    {
      id: 'mp-02',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['高等数学', '泰勒展开', '极限'],
      front:
        '### 考研高数 4 大高频麦克劳林展开（$x \\to 0$）\n\n' +
        '- $e^x = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + o(x^3)$\n' +
        '- $\\sin x = {{c1::$x - \\frac{x^3}{6} + \\frac{x^5}{120} + o(x^5)$::奇次幂交错}}$\n' +
        '- $\\cos x = 1 - \\frac{x^2}{2} + \\frac{x^4}{24} + o(x^4)$\n' +
        '- $\\ln(1+x) = {{c2::$x - \\frac{x^2}{2} + \\frac{x^3}{3} - o(x^3)$::无阶乘交错}}$',
      back:
        '**展开阶数原则（上下同阶 / 加减抵消）**：\n' +
        '- 乘除因子保留至最低非零阶；\n' +
        '- 加减运算展开至**系数不再抵消**的那一阶。\n\n' +
        '补充常用：$\\tan x = x + \\frac{x^3}{3} + o(x^3)$，$\\arctan x = x - \\frac{x^3}{3} + o(x^3)$，$(1+x)^\\alpha = 1 + \\alpha x + \\frac{\\alpha(\\alpha-1)}{2}x^2 + o(x^2)$。'
    },
    {
      id: 'mp-03',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['高等数学', '高斯积分', '重积分'],
      front:
        '### 经典高斯积分（极坐标变换必背）\n\n' +
        '求反常积分 $I = \\int_{-\\infty}^{+\\infty} e^{-x^2}\\,dx$ 的精确值：\n' +
        '$$I = {{c1::$\\sqrt{\\pi}$::先平方再转极坐标}}$$\n' +
        '由此可得半轴积分 $\\int_0^{+\\infty} e^{-x^2}\\,dx = {{c2::$\\frac{\\sqrt{\\pi}}{2}$::偶函数对称性}}$。',
      back:
        '**极坐标推导核心步骤**：\n' +
        '$$I^2 = \\iint_{\\mathbb{R}^2} e^{-(x^2+y^2)}\\,dx\\,dy = \\int_0^{2\\pi} d\\theta \\int_0^{+\\infty} e^{-r^2} r\\,dr = 2\\pi \\cdot \\frac{1}{2} = \\pi$$\n' +
        '因为 $I > 0$，故 $I = \\sqrt{\\pi}$。这也是正态分布归一化系数 $\\frac{1}{\\sqrt{2\\pi}\\sigma}$ 的数学来源。'
    },
    {
      id: 'mp-04',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['线性代数', '特征值', '矩阵'],
      front:
        '### 矩阵特征值与迹、行列式的两大恒等式\n\n' +
        '设 $n$ 阶方阵 $A$ 的特征值为 $\\lambda_1, \\lambda_2, \\dots, \\lambda_n$，则：\n' +
        '1. 特征值之和等于矩阵的迹：$\\sum_{i=1}^n \\lambda_i = {{c1::$\\operatorname{tr}(A) = \\sum_{i=1}^n a_{ii}$::主对角线之和}}$\n' +
        '2. 特征值之积等于行列式：$\\prod_{i=1}^n \\lambda_i = {{c2::$|A|$::矩阵行列式}}$',
      back:
        '**高频推论（选择题秒杀）**：\n' +
        '- 矩阵 $A$ 可逆 $\\iff |A| \\neq 0 \\iff$ **$0$ 不是 $A$ 的特征值**；\n' +
        '- 若 $A$ 为实对称矩阵，则不同特征值对应的特征向量**必正交**，且 $A$ 必可用正交矩阵对角化：$Q^T A Q = \\Lambda$；\n' +
        '- 若 $\\lambda$ 是 $A$ 的特征值，则 $f(\\lambda)$ 是矩阵多项式 $f(A)$ 的特征值。'
    },
    {
      id: 'mp-05',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['概率论', '贝叶斯定理', '统计'],
      front:
        '### 全概率公式与贝叶斯（Bayes）定理\n\n' +
        '设 $B_1, B_2, \\dots, B_n$ 为样本空间的一个完备事件组且 $P(B_i) > 0$，则由果溯因的后验概率为：\n' +
        '$$P(B_k \\mid A) = {{c1::$\\frac{P(B_k)P(A \\mid B_k)}{\\sum_{i=1}^n P(B_i)P(A \\mid B_i)}$::分子为联合概率，分母为全概率 P(A)}}$$',
      back:
        '**记忆心法**：\n' +
        '- **全概率**：由因推果（已知各原因发生的概率，求结果 $A$ 的总概率）；\n' +
        '- **贝叶斯**：由果溯因（已知结果 $A$ 已经发生，反推它来自第 $k$ 个原因 $B_k$ 的概率）。\n\n' +
        '在机器学习朴素贝叶斯分类、医学检测假阳性率计算中均直接应用此公式。'
    },
    {
      id: 'mp-06',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['概率论', '正态分布', '数理统计'],
      front:
        '### 正态分布 $X \\sim N(\\mu, \\sigma^2)$ 密度函数与标准化\n\n' +
        '概率密度函数：\n' +
        '$$f(x) = {{c1::$\\frac{1}{\\sqrt{2\\pi}\\sigma} \\exp\\!\\left(-\\frac{(x-\\mu)^2}{2\\sigma^2}\\right)$::高斯钟形曲线}}$$\n' +
        '标准化变换 $Z = {{c2::$\\frac{X - \\mu}{\\sigma}$::均值为0方差为1}} \\sim N(0, 1)$。',
      back:
        '**$3\\sigma$ 黄金经验法则**：\n' +
        '- $P(|X-\\mu| \\le \\sigma) \\approx 68.27\\%$\n' +
        '- $P(|X-\\mu| \\le 2\\sigma) \\approx 95.45\\%$\n' +
        '- $P(|X-\\mu| \\le 3\\sigma) \\approx 99.73\\%$\n\n' +
        '独立正态分布的可加性：若 $X \\sim N(\\mu_1, \\sigma_1^2)$ 与 $Y \\sim N(\\mu_2, \\sigma_2^2)$ 独立，则 $aX + bY \\sim N(a\\mu_1+b\\mu_2,\\, a^2\\sigma_1^2 + b^2\\sigma_2^2)$。'
    },
    {
      id: 'mp-07',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['大学物理', '电磁学', '麦克斯韦'],
      front:
        '### 麦克斯韦方程组（微分形式）核心四式\n\n' +
        '1. 高斯电场定律：$\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}$\n' +
        '2. 高斯磁场定律（无磁单极子）：$\\nabla \\cdot \\mathbf{B} = {{c1::$0$::磁感线永远闭合}}$\n' +
        '3. 法拉第电磁感应定律：$\\nabla \\times \\mathbf{E} = {{c2::$-\\frac{\\partial \\mathbf{B}}{\\partial t}$::变化磁场生旋涡电场}}$\n' +
        '4. 安培—麦克斯韦定律：$\\nabla \\times \\mathbf{B} = \\mu_0 \\mathbf{J} + \\mu_0 \\varepsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t}$',
      back:
        '**位移电流项 $\\varepsilon_0 \\frac{\\partial \\mathbf{E}}{\\partial t}$ 的伟大意义**：\n' +
        '麦克斯韦引入位移电流，使电磁方程在真空中可直接推导出波动方程，预言电磁波传播速度为：\n' +
        '$$c = \\frac{1}{\\sqrt{\\mu_0 \\varepsilon_0}} \\approx 2.998 \\times 10^8\\ \\text{m/s}$$'
    },
    {
      id: 'mp-08',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['大学物理', '热力学', '熵增'],
      front:
        '### 热力学第一定律与克劳修斯熵定义\n\n' +
        '1. 能量守恒（热力学第一定律微分式）：$dQ = {{c1::$dU + P\\,dV$::内能增量加对外做功}}$\n' +
        '2. 熵变与热力学第二定律（克劳修斯不等式）：\n' +
        '$$dS \\ge {{c2::$\\frac{\\delta Q}{T}$::可逆取等号，不可逆严格大于}}$$',
      back:
        '**孤立系统熵增原理**：当系统绝热且无外界交换热量（$\\delta Q = 0$）时，必有 $dS \\ge 0$。\n\n' +
        '玻尔兹曼统计熵公式：$S = k_B \\ln \\Omega$（其中 $\\Omega$ 为微观状态数，$k_B = 1.38 \\times 10^{-23}\\ \\text{J/K}$），揭示了熵本质上是系统无序度的度量。'
    },
    {
      id: 'mp-09',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['复变函数', '信号处理', '傅里叶'],
      front:
        '### 欧拉公式与连续傅里叶变换\n\n' +
        '1. 欧拉公式：$e^{i\\theta} = {{c1::$\\cos\\theta + i\\sin\\theta$::当 θ=π 得 e^{iπ}+1=0}}$\n' +
        '2. 连续时间信号 $f(t)$ 的傅里叶变换：\n' +
        '$$F(\\omega) = \\int_{-\\infty}^{+\\infty} f(t)\\, {{c2::$e^{-i\\omega t}$::核函数}} \\,dt$$',
      back:
        '**核心性质速记**：\n' +
        '- **时域卷积 = 频域相乘**：$\\mathcal{F}\\{f * g\\} = F(\\omega)G(\\omega)$；\n' +
        '- **帕塞瓦尔（Parseval）能量守恒**：$\\int_{-\\infty}^{\\infty} |f(t)|^2 dt = \\frac{1}{2\\pi}\\int_{-\\infty}^{\\infty} |F(\\omega)|^2 d\\omega$；\n' +
        '- 时域压缩 $\\iff$ 频域展宽（不确定性原理的数学体现）。'
    },
    {
      id: 'mp-10',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['大学物理', '量子力学', '近代物理'],
      front:
        '### 德布罗意物质波与海森堡不确定性原理\n\n' +
        '1. 粒子的德布罗意波长与动量关系：$\\lambda = {{c1::$\\frac{h}{p}$::普朗克常量除以动量}}$\n' +
        '2. 位置与动量的海森堡不确定性关系：\n' +
        '$$\\Delta x \\cdot \\Delta p_x \\ge {{c2::$\\frac{\\hbar}{2}$::约化普朗克常量的一半}}$$',
      back:
        '其中约化普朗克常量 $\\hbar = \\frac{h}{2\\pi} \\approx 1.055 \\times 10^{-34}\\ \\text{J}\\cdot\\text{s}$。\n\n' +
        '一维定态薛定谔方程：\n' +
        '$$-\\frac{\\hbar^2}{2m}\\frac{d^2\\psi}{dx^2} + V(x)\\psi(x) = E\\psi(x)$$'
    },
    {
      id: 'mp-11',
      deckId: 'deck-math-physics',
      type: '挖空公式卡',
      tags: ['高等数学', '微分中值定理'],
      front:
        '### 拉格朗日中值定理（Lagrange Mean Value Theorem）\n\n' +
        '若函数 $f(x)$ 在闭区间 $[a, b]$ 上连续，在开区间 $(a, b)$ 内可导，则至少存在一点 $\\xi \\in (a, b)$，使得：\n' +
        '$$f(b) - f(a) = {{c1::$f\'(\\xi)(b - a)$::割线斜率等于切线斜率}}$$',
      back:
        '**三大中值定理递进关系**：\n' +
        '- **罗尔定理**（特殊情形 $f(a)=f(b)$） $\\to$ **拉格朗日中值定理**（构造辅助函数消除差值） $\\to$ **柯西中值定理**（双函数形式 $\\frac{f(b)-f(a)}{g(b)-g(a)} = \\frac{f\'(\\xi)}{g\'(\\xi)}$，是洛必达法则的证明基石）。'
    },

    /* ===================== 2. 考研政治高频核心考点（11张） ===================== */
    {
      id: 'pol-01',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['马原', '辩证法', '高频分析题'],
      front:
        '### 唯物辩证法的实质与核心\n\n' +
        '{{c1::对立统一规律::三大规律之首}} 是唯物辩证法体系的实质和核心，它揭示了事物普遍联系的根本内容和永恒发展的内在动力。\n\n' +
        '矛盾的两种基本属性是 {{c2::同一性}} 和 {{c3::斗争性}}，其中 **同一性是有条件的、相对的**，斗争性是无条件的、绝对的。',
      back:
        '**考研分析题万能采分点**：\n' +
        '1. **同一性**指矛盾双方相互依存、相互贯通（在一定条件下相互转化）；\n' +
        '2. **斗争性**指矛盾双方相互排斥、相互分离的性质和趋势；\n' +
        '3. 方法论要求：坚持“两点论”与“重点论”相统一，在**对立中把握统一，在统一中把握对立**，具体问题具体分析（马克思主义的活的灵魂）。'
    },
    {
      id: 'pol-02',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['马原', '政治经济学', '计算必考'],
      front:
        '### 马克思政治经济学：剩余价值率与资本有机构成\n\n' +
        '1. 资本划分为不变资本 $c$（生产资料）和可变资本 $v$（劳动力），剩余价值率公式为：\n' +
        '$$m\' = {{c1::$\\frac{m}{v}$::准确反映剥削程度}} = \\frac{\\text{剩余劳动时间}}{\\text{必要劳动时间}}$$\n' +
        '2. 资本的有机构成是指由资本的 {{c2::技术构成}} 决定并反映其变化的资本 {{c3::价值构成}}，通常表示为 $c:v$。',
      back:
        '**极易混淆考点对比**：\n' +
        '- **不变资本 $c$** vs **可变资本 $v$**：区分依据是资本在**剩余价值生产**中的不同作用（$v$ 才是剩余价值的唯一源泉）；\n' +
        '- **固定资本** vs **流动资本**：区分依据是生产资本的**价值周转方式**不同；\n' +
        '- 绝对剩余价值靠**延长工作日 / 提高劳动强度**；相对剩余价值靠**全社会劳动生产率提高**缩短必要劳动时间。'
    },
    {
      id: 'pol-03',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['马原', '认识论', '分析题'],
      front:
        '### 实践与认识的辩证关系及认识的两次飞跃\n\n' +
        '1. 实践是认识的 **来源、动力、目的**，并且是检验认识真理性的 {{c1::唯一标准}}。\n' +
        '2. 认识过程的第一次飞跃是从 **感性认识** 上升到 **理性认识**；第二次飞跃（更重要的一次飞跃）是从 {{c2::理性认识回到实践}}。',
      back:
        '**为什么第二次飞跃更为重要？**\n' +
        '1. 认识世界的目的是为了**改造世界**，只有回到实践才能实现认识的目的；\n' +
        '2. 理性认识只有回到实践中接受检验，才能得到**证实、修正和发展**。\n\n' +
        '真理的绝对性与相对性相统一：任何真理都是客观内容与主观形式的统一。'
    },
    {
      id: 'pol-04',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['马原', '唯物史观'],
      front:
        '### 社会基本矛盾与历史发展的根本动力\n\n' +
        '人类社会发展的两对基本矛盾：\n' +
        '1. {{c1::生产力与生产关系}} 的矛盾（最基本、最活跃的是生产力）；\n' +
        '2. {{c2::经济基础与上层建筑}} 的矛盾。\n\n' +
        '人民群众是历史的创造者，群众路线的核心内容是“一切为了群众，一切依靠群众，{{c3::从群众中来，到群众中去}}”。',
      back:
        '**易错单选题陷阱排查**：\n' +
        '- 生产资料所有制关系是生产关系中**最基本、起决定作用**的方面；\n' +
        '- 在上层建筑中，**政治上层建筑**居于主导地位，**国家政权**是核心；\n' +
        '- 社会基本矛盾是社会发展的**根本动力**，阶级斗争是阶级社会发展的**直接动力**，改革是社会主义社会发展的**直接动力**。'
    },
    {
      id: 'pol-05',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['毛中特', '新民主主义革命'],
      front:
        '### 新民主主义革命总路线与“三大法宝”\n\n' +
        '1. 总路线：**无产阶级领导的**，人民大众的，反对帝国主义、封建主义和 {{c1::官僚资本主义}} 的革命。\n' +
        '2. 区分新、旧民主主义革命的根本标志是 {{c2::革命的领导权}} 掌握在无产阶级还是资产阶级手中。\n' +
        '3. 战胜敌人的三大法宝：{{c3::统一战线、武装斗争、党的建设}}。',
      back:
        '**毛中特高频对应记忆**：\n' +
        '- 新民主主义革命的**基本问题（中心问题）**：农民问题（领导权是核心问题）；\n' +
        '- 统一战线中**最基本的联盟**：工农联盟（主体）；\n' +
        '- 党的三大优良作风：**理论联系实际、密切联系群众、批评与自我批评**。'
    },
    {
      id: 'pol-06',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['史纲', '重大会议', '多选高频'],
      front:
        '### 中国近代史两大关键转折会议\n\n' +
        '1. 1935 年 1 月 **{{c1::遵义会议}}** 集中解决了当时具有决定意义的 **军事问题和组织问题**，开始确立以毛泽东为主要代表的马克思主义正确路线在党中央的领导地位，是党的历史上一个生死攸关的转折点。\n' +
        '2. 1978 年 12 月 **{{c2::党的十一届三中全会}}** 作出把全党工作重点转移到社会主义现代化建设上来和实行改革开放的历史性决策。',
      back:
        '**史纲常见会议干扰项辨析**：\n' +
        '- **八七会议（1927）**：确定土地革命和武装反抗国民党反动派总方针（“政权是由枪杆子中取得的”）；\n' +
        '- **古田会议（1929）**：确立思想建党、政治建军原则；\n' +
        '- **瓦窑堡会议（1935.12）**：解决了党的**政治路线**问题，确立抗日民族统一战线策略方针（注意遵义会议来不及解决政治路线和思想路线问题！）。'
    },
    {
      id: 'pol-07',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['新思想', '中国式现代化'],
      front:
        '### 中国式现代化的五大鲜明中国特色\n\n' +
        '中国式现代化是：\n' +
        '1. {{c1::人口规模巨大}} 的现代化；\n' +
        '2. {{c2::全体人民共同富裕}} 的现代化；\n' +
        '3. 物质文明和精神文明相协调的现代化；\n' +
        '4. {{c3::人与自然和谐共生}} 的现代化；\n' +
        '5. 走和平发展道路的现代化。',
      back:
        '**核心定位背诵**：\n' +
        '- **本质要求首条**：坚持中国共产党领导，坚持中国特色社会主义；\n' +
        '- **首要任务**：高质量发展是全面建设社会主义现代化国家的首要任务；\n' +
        '- **基础性、战略性支撑**：教育、科技、人才。'
    },
    {
      id: 'pol-08',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['新思想', '高质量发展', '新质生产力'],
      front:
        '### 新质生产力的核心特征与形成路径\n\n' +
        '新质生产力是 **创新** 起主导作用，摆脱传统经济增长方式、生产力发展路径，具有 **{{c1::高科技、高效能、高质量}}** 特征，符合新发展理念的先进生产力质态。\n\n' +
        '它以 **{{c2::全要素生产率大幅提升}}** 为核心标志，特点是创新，关键在质优，本质是先进生产力。',
      back:
        '**三大催生来源（多选题必背）**：\n' +
        '1. **技术革命性突破**；\n' +
        '2. **生产要素创新性配置**；\n' +
        '3. **产业深度转型升级**。\n\n' +
        '方法论：因地制宜发展新质生产力，防止一哄而上、泡沫化，也不要搞一种模式。'
    },
    {
      id: 'pol-09',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['史纲', '土地政策', '横向对比'],
      front:
        '### 党在不同历史时期的土地政策演变\n\n' +
        '- 土地革命时期（1927–1937）：打土豪、分田地，废除封建剥削土地制度；\n' +
        '- 抗日战争时期（1937–1945）：**{{c1::减租减息}}**（地主减租减息、农民交租交息）；\n' +
        '- 解放战争时期（1946–1949）：《五四指示》到《中国土地法大纲》，实行 **{{c2::耕者有其田}}**；\n' +
        '- 建国初期《中华人民共和国土地改革法》（1950）：保存 **{{c3::富农经济}}**，政治上中立富农。',
      back:
        '**高频考点提醒**：\n' +
        '- 抗战时期实行减租减息是为了巩固**抗日民族统一战线**，团结开明地主共同抗日；\n' +
        '- 1950 年《土地改革法》与解放战争时期《中国土地法大纲》最大区别：由“征收富农多余土地财产”调整为**保存富农经济**，有利于迅速恢复国民经济。'
    },
    {
      id: 'pol-10',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['思修法基', '价值观', '法治'],
      front:
        '### 社会主义核心价值观三层面与全面依法治国总目标\n\n' +
        '1. 三个层面：国家层面（富强、民主、文明、和谐）；社会层面（{{c1::自由、平等、公正、法治}}）；公民层面（爱国、敬业、诚信、友善）。\n' +
        '2. 全面依法治国的总目标是：建设 **中国特色社会主义法治体系**、建设 **{{c2::社会主义法治国家}}**。',
      back:
        '**思修法基高频关键词**：\n' +
        '- 走中国特色社会主义法治道路的核心要义：**坚持党的领导**、坚持中国特色社会主义制度、贯彻中国特色社会主义法治理论；\n' +
        '- **全面依法治国最广泛、最深厚的基础**是人民，推进全面依法治国的**根本目的**是依法保障人民权益；\n' +
        '- **宪法**是国家的根本法，具有最高法律效力。'
    },
    {
      id: 'pol-11',
      deckId: 'deck-kaoyan-politics',
      type: '挖空考点卡',
      tags: ['新思想', '全过程人民民主'],
      front:
        '### 全过程人民民主的本质属性与“三个最”\n\n' +
        '人民民主是社会主义的生命。全过程人民民主是社会主义民主政治的 **{{c1::本质属性}}**，是 **{{c2::最广泛、最真实、最管用}}** 的社会主义民主。',
      back:
        '**制度载体速记**：\n' +
        '- **根本政治制度**：人民代表大会制度；\n' +
        '- **基本政治制度**：中国共产党领导的多党合作和政治协商制度、民族区域自治制度、基层群众自治制度；\n' +
        '- 协商民主是实践全过程人民民主的重要形式。'
    },

    /* ===================== 3. 考公行测常识与申论金句（11张） ===================== */
    {
      id: 'gk-01',
      deckId: 'deck-gongkao',
      type: '挖空公式卡',
      tags: ['行测', '资料分析', '速算必背'],
      front:
        '### 行测资料分析：两期比重差与平均数增长率\n\n' +
        '设部分现期量 $A$（增长率 $a$），总体现期量 $B$（增长率 $b$）：\n' +
        '1. **两期比重变化量**：\n' +
        '$$\\Delta P = {{c1::$\\frac{A}{B} \\cdot \\frac{a - b}{1 + a}$::先判升降：a>b上升，再看小于|a-b|}}$$\n' +
        '2. **平均数增长率**：\n' +
        '$$r_{\\text{均}} = {{c2::$\\frac{a - b}{1 + b}$::分子为部分增速减总体增速}}$$',
      back:
        '**考场 5 秒秒杀技巧**：\n' +
        '- 若题目问“占总体的比重较上年上升/下降多少个百分点”：\n' +
        '  1. 先比 $a$ 和 $b$：$a > b$ 则上升，$a < b$ 则下降（直接排除一半选项）；\n' +
        '  2. 因为 $\\frac{A}{B} < 1$ 且当 $a > 0$ 时 $1+a > 1$，结果绝对值通常**严格小于 $|a - b|$**，往往无需精算直接锁定唯一选项！'
    },
    {
      id: 'gk-02',
      deckId: 'deck-gongkao',
      type: '挖空公式卡',
      tags: ['行测', '资料分析', '间隔增长率'],
      front:
        '### 资料分析高频：间隔增长率与百化分表\n\n' +
        '1. 连续两期增长率分别为 $r_1, r_2$，则间隔增长率：\n' +
        '$$R = {{c1::$r_1 + r_2 + r_1 \\cdot r_2$::两年复合增长率}}$$\n' +
        '2. 核心百化分速记：$\\frac{1}{7} \\approx {{c2::14.3\\%}}$，$\\frac{1}{8} = 12.5\\%$，$\\frac{1}{9} \\approx 11.1\\%$，$\\frac{1}{11} \\approx {{c3::9.1\\%}}$，$\\frac{1}{12} \\approx 8.3\\%$。',
      back:
        '**增长量速算口诀（百化分法）**：\n' +
        '- 若增长率 $r \\approx \\frac{1}{n}$，则增长量 $\\Delta \\approx \\frac{\\text{现期量}}{n + 1}$；\n' +
        '- 若下降率 $r \\approx -\\frac{1}{n}$，则减少量 $\\Delta \\approx \\frac{\\text{现期量}}{n - 1}$。\n\n' +
        '记住“**增长加 1，减少减 1**”，大幅节省列式时间！'
    },
    {
      id: 'gk-03',
      deckId: 'deck-gongkao',
      type: '挖空考点卡',
      tags: ['行测常识', '行政法', '高频'],
      front:
        '### 《行政处罚法》简易程序与听证时限\n\n' +
        '1. 当场作出行政处罚（简易程序）的罚款上限：对公民处 **{{c1::200 元}}** 以下、对法人或其他组织处 **{{c2::3000 元}}** 以下罚款或者警告。\n' +
        '2. 当事人要求听证的，应当在行政机关告知后 **{{c3::5 日}}** 内提出；行政机关应当在举行听证的 **7 日** 前通知时间地点。',
      back:
        '**新《行政处罚法》必考更新点**：\n' +
        '- 违法行为在 **2 年** 内未被发现的不再给予行政处罚；涉及公民生命健康安全、金融安全且有危害后果的，追责期限延长至 **5 年**；\n' +
        '- 行政处罚**不停止执行**为原则；听证由**非本案调查人员**主持，当事人不承担行政机关组织听证的费用。'
    },
    {
      id: 'gk-04',
      deckId: 'deck-gongkao',
      type: '挖空考点卡',
      tags: ['行测常识', '民法典', '法律'],
      front:
        '### 《民法典》民事行为能力与诉讼时效\n\n' +
        '1. 限制民事行为能力人的年龄界限为 **{{c1::8 周岁以上}}** 的未成年人（不满 8 周岁为无民事行为能力人）。\n' +
        '2. 普通诉讼时效期间为 **{{c2::3 年}}**，自权利人知道或者应当知道权利受到损害以及义务人之日起计算；最长权利保护期限为 **20 年**。',
      back:
        '**常考例外情形**：\n' +
        '- **16 周岁以上**的未成年人，以自己的劳动收入为主要生活来源的，**视为完全民事行为能力人**；\n' +
        '- 不适用诉讼时效的请求权：请求停止侵害、排除妨碍、消除危险；不动产物权和登记的动产物权的权利人请求返还财产；请求支付抚养费、赡养费或者扶养费。'
    },
    {
      id: 'gk-05',
      deckId: 'deck-gongkao',
      type: '挖空考点卡',
      tags: ['行测常识', '地理文化', '二十四节气'],
      front:
        '### 二十四节气歌与反映物候/降水的节气分类\n\n' +
        '“春雨惊春清谷天，夏满芒夏暑相连。秋处露秋寒霜降，冬雪雪冬小大寒。”\n\n' +
        '- 反映**物候现象**的节气：惊蛰、清明、{{c1::小满、芒种}}；\n' +
        '- 反映**降水现象**的节气：雨水、谷雨、白露、寒露、霜降、{{c2::小雪、大雪}}。',
      back:
        '**四类精准分类（常识选择题常考）**：\n' +
        '- **季节**：立春、立夏、立秋、立冬；\n' +
        '- **天文/昼夜**：春分、秋分（全球昼夜平分）、夏至（北半球昼最长）、冬至（北半球昼最短）；\n' +
        '- **气温**：小暑、大暑、处暑（出暑，暑气止）、小寒、大寒。\n\n' +
        '二十四节气依据的是**太阳在黄道上的位置（阳历）**，而非阴历！'
    },
    {
      id: 'gk-06',
      deckId: 'deck-gongkao',
      type: '挖空考点卡',
      tags: ['行测常识', '公文写作'],
      front:
        '### 党政机关公文：上行文、下行文与平行文高频辨析\n\n' +
        '- 向上级机关请求指示、批准，用 **{{c1::请示}}**（须严格遵循“一文一事”，不得多头主送）；\n' +
        '- 向上级机关汇报工作、反映情况、回复询问，用 **{{c2::报告}}**（不得夹带请示事项）；\n' +
        '- 不相隶属机关之间商洽工作、询问和答复问题，用 **{{c3::函}}**（典型平行文）。',
      back:
        '**高频易错辨析**：\n' +
        '- **批复** vs **回复**：批复是答复下级机关请示事项的**下行文**；\n' +
        '- **公告** vs **通告**：公告适用于向**国内外**宣布重要事项或法定事项；通告适用于在**一定范围内**公布应当遵守或者周知的事项；\n' +
        '- 紧急程度标注：公文紧急程度分为“特急”“加急”，电报分为“特提”“特急”“加急”“平急”。'
    },
    {
      id: 'gk-07',
      deckId: 'deck-gongkao',
      type: '挖空金句卡',
      tags: ['申论', '基层治理', '高分金句'],
      front:
        '### 申论高分金句：基层治理与数字赋能\n\n' +
        '基层治理既要用好数字技术的 **“{{c1::绣花功夫}}”** 提升精细化水平，又要守住为民服务的 **“{{c2::烟火温度}}”**，避免陷入“指尖上的形式主义”，真正打通服务群众的 **“最后一公里”**。',
      back:
        '**申论大作文对策段模板（“技治 + 人治 + 法治”三维展开）**：\n' +
        '1. **精准赋能减负**：打通跨部门数据壁垒，实现“数据多跑路、群众少跑腿”；\n' +
        '2. **下沉资源强基**：推动人财物向社区一线倾斜，明确权责清单；\n' +
        '3. **多元共治提效**：健全党建引领下的居民议事协商机制，变“政府独奏”为“社会合唱”。'
    },
    {
      id: 'gk-08',
      deckId: 'deck-gongkao',
      type: '挖空金句卡',
      tags: ['申论', '乡村振兴', '产业'],
      front:
        '### 申论高分金句：乡村振兴与县域经济\n\n' +
        '乡村振兴不是“涂脂抹粉”的盆景工程，而要坚持 **{{c1::产业振兴}}** 为重中之重，做好 **“土特产”** 文章，推动一二三产深度融合，让乡村既留得住 **“{{c2::绿水青山}}”** 的乡愁，又鼓得起农民增收致富的 **“钱袋子”**。',
      back:
        '**申论规范词积累（概括题直接得分词）**：\n' +
        '- 延伸农业产业链、提升产品附加值、打造区域公用品牌；\n' +
        '- 完善联农带农利益联结机制、发展新型农村集体经济；\n' +
        '- 培育“新农人”与乡村工匠、推动城乡基本公共服务均等化。'
    },
    {
      id: 'gk-09',
      deckId: 'deck-gongkao',
      type: '挖空金句卡',
      tags: ['申论', '文化自信', '守正创新'],
      front:
        '### 申论高分金句：传统文化活化与文旅融合\n\n' +
        '推动中华优秀传统文化创造性转化、创新性发展，必须坚持 **{{c1::守正不守旧、尊古不复古}}**，把文化基因融入现代生活场景，以文塑旅、以旅彰文，让沉睡的文物 **“活起来”**，让城市烟火气与文化软实力交相辉映。',
      back:
        '**高频金句与典故引用**：\n' +
        '- “求木之长者，必固其根本；欲流之远者，必浚其泉源。”\n' +
        '- 避免“千城一面”“过度商业化”，注重深挖在地文化 IP、打造沉浸式体验新业态。'
    },
    {
      id: 'gk-10',
      deckId: 'deck-gongkao',
      type: '挖空金句卡',
      tags: ['申论', '营商环境', '经济发展'],
      front:
        '### 申论高分金句：优化营商环境与有为政府\n\n' +
        '水深则鱼悦，城强则贾兴。优化营商环境要处理好 **“{{c1::有效市场}}”** 与 **“{{c2::有为政府}}”** 的关系，做到 **“无事不扰、有求必应”**，以法治化、透明化、可预期的制度环境激发经营主体内生动力。',
      back:
        '**申论常见规范表述**：\n' +
        '- 破除隐性壁垒、落实公平竞争审查制度；\n' +
        '- 推行“一网通办”“免申即享”“包容审慎监管”；\n' +
        '- 政策供给从“给优惠”转向“给机会、优生态”。'
    },
    {
      id: 'gk-11',
      deckId: 'deck-gongkao',
      type: '挖空考点卡',
      tags: ['行测常识', '宏观经济', '货币政策'],
      front:
        '### 宏观调控：扩张性财政政策 vs 扩张性货币政策\n\n' +
        '当经济面临通货紧缩、需求不足时，应采取“双松”政策：\n' +
        '- **积极财政政策**：{{c1::减税降费}}、增加政府转移支付、增发国债扩大基建投资；\n' +
        '- **宽松货币政策**：央行 **{{c2::降低法定存款准备金率（降准）}}**、下调政策利率（降息）、在公开市场 **{{c3::买入}}** 有价证券（投放流动性）。',
      back:
        '**极易搞反的方向题口诀**：\n' +
        '- 央行在公开市场 **买入** 债券 = 钱流向市场 = **扩张（放水）**；\n' +
        '- 央行 **卖出** 债券 = 收回市场的钱 = **紧缩（抽水）**。\n\n' +
        '注意区分职能部门：**财政部**管税、债、预算支出；**中国人民银行（央行）**管利率、存款准备金率、再贴现率、公开市场操作。'
    },

    /* ===================== 4. 考研/雅思核心高频同义替换（11张） ===================== */
    {
      id: 'en-01',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '高频替换'],
      front:
        '### alleviate / mitigate（缓解、减轻）\n\n' +
        '**语境例句**：Targeted green subsidies can substantially **{{c1::mitigate::v. 减轻、缓和}}** the financial burden on rural households during the energy transition.\n\n' +
        '同义替换普通词 *reduce / ease*：`mitigate` · `alleviate` · `assuage` · `cushion`',
      back:
        '- **音标**：/ˈmɪt.ɪ.ɡeɪt/ · /əˈliː.vi.eɪt/\n' +
        '- **高频搭配**：`mitigate climate risks`（缓和气候风险）、`alleviate traffic congestion / poverty`（缓解拥堵/贫困）\n' +
        '- **例句译文**：定向绿色补贴能够在能源转型期显著减轻农村家庭的经济负担。\n' +
        '- **精细区分**：`alleviate` 偏重缓解痛苦、贫困、压力；`mitigate` 偏重降低风险、损害或灾害的严重程度。'
    },
    {
      id: 'en-02',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思阅读', '考研英语', '高频替换'],
      front:
        '### exacerbate（使恶化、加剧）\n\n' +
        '**语境例句**：Unregulated urban sprawl has **{{c1::exacerbated::v. 使加剧/恶化}}** regional water shortages and biodiversity loss.\n\n' +
        '同义替换普通词 *make worse*：`exacerbate` · `aggravate` · `compound` · `intensify`',
      back:
        '- **音标**：/ɪɡˈzæs.ə.beɪt/\n' +
        '- **高频搭配**：`exacerbate inequality`（加剧不平等）、`exacerbate the crisis`（使危机雪上加霜）\n' +
        '- **例句译文**：无序的城市蔓延加剧了区域水资源短缺和生物多样性丧失。\n' +
        '- **反义记忆**：`mitigate / alleviate`（缓和） $\\leftrightarrow$ `exacerbate / aggravate`（加剧）。'
    },
    {
      id: 'en-03',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '形容词'],
      front:
        '### ubiquitous（无处不在的、普遍存在的）\n\n' +
        '**语境例句**：Algorithmic recommendations have become **{{c1::ubiquitous::adj. 无处不在的}}** in contemporary digital consumption.\n\n' +
        '同义替换普通词 *everywhere / very common*：`ubiquitous` · `pervasive` · `omnipresent` · `prevalent`',
      back:
        '- **音标**：/juːˈbɪk.wɪ.təs/\n' +
        '- **词根拆解**：`ubique`（拉丁语 everywhere）+ `-ous`（形容词后缀）\n' +
        '- **例句译文**：算法推荐在当代数字消费中已变得无处不在。\n' +
        '- **写作升级**：把 “Smartphones are everywhere” 替换为 “Smartphones have achieved near-ubiquity across all demographics”。'
    },
    {
      id: 'en-04',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '学术动词'],
      front:
        '### substantiate（证实、用证据支持）\n\n' +
        '**语境例句**：Longitudinal clinical trials were conducted to **{{c1::substantiate::v. 证实、佐证}}** the hypothesis that spaced retrieval enhances long-term retention.\n\n' +
        '同义替换普通词 *prove / support*：`substantiate` · `corroborate` · `validate` · `bolster`',
      back:
        '- **音标**：/səbˈstæn.ʃi.eɪt/\n' +
        '- **高频搭配**：`substantiate a claim / argument`（证实某个论断）、`unsubstantiated rumor`（未经证实的谣言）\n' +
        '- **例句译文**：研究人员开展了纵向临床试验，以证实间隔提取能够增强长期记忆保持率这一假设。\n' +
        '- **阅读同义考点**：题干中的 `provide evidence for` 原文常替换为 `substantiate / corroborate`。'
    },
    {
      id: 'en-05',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '高分形容词'],
      front:
        '### indispensable（不可或缺的、至关重要的）\n\n' +
        '**语境例句**：Critical thinking remains an **{{c1::indispensable::adj. 不可或缺的}}** competence even as generative tools automate routine drafting.\n\n' +
        '同义替换普通词 *very important*：`indispensable` · `pivotal` · `paramount` · `imperative`',
      back:
        '- **音标**：/ˌɪn.dɪˈspen.sə.bəl/\n' +
        '- **词根记忆**：`in-`（不）+ `dispense`（省去、免除）+ `-able` = 不能省去的\n' +
        '- **例句译文**：即便生成式工具将常规起草工作自动化，批判性思维依然是一项不可或缺的能力。\n' +
        '- **搭配提示**：`be indispensable to / for sth.`（对……不可或缺）。'
    },
    {
      id: 'en-06',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思阅读', '考研英语', '名词'],
      front:
        '### discrepancy（差异、不一致、出入）\n\n' +
        '**语境例句**：Auditors flagged a glaring **{{c1::discrepancy::n. 差异/出入}}** between reported inventory figures and physical warehouse counts.\n\n' +
        '同义替换普通词 *difference*：`discrepancy` · `divergence` · `disparity` · `incongruity`',
      back:
        '- **音标**：/dɪˈskrep.ən.si/\n' +
        '- **精准辨析**：\n' +
        '  - `discrepancy`：本应一致的两组数据/说法却出现出入；\n' +
        '  - `disparity`：常指不公平的差距（如 `wealth / income disparity` 贫富差距）；\n' +
        '  - `divergence`：强调观点、路径或趋势的分叉背离。'
    },
    {
      id: 'en-07',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '名词'],
      front:
        '### catalyst（催化剂、促成变革的关键因素）\n\n' +
        '**语境例句**：Open-source collaboration has acted as a powerful **{{c1::catalyst::n. 催化剂/推动力}}** for rapid breakthroughs in scientific computing.\n\n' +
        '同义替换普通词 *cause / driver*：`catalyst` · `impetus` · `spur` · `trigger`',
      back:
        '- **音标**：/ˈkæt.əl.ɪst/\n' +
        '- **高频搭配**：`serve / act as a catalyst for change`（成为变革的催化剂）\n' +
        '- **例句译文**：开源协作已成为推动科学计算领域快速突破的强大催化剂。\n' +
        '- **连带词汇**：`impetus`（/ˈɪm.pɪ.təs/ 推动力，`give fresh impetus to...` 给……注入新动力）。'
    },
    {
      id: 'en-08',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '形容词'],
      front:
        '### resilient（有韧性的、能迅速恢复的）\n\n' +
        '**语境例句**：Diversified supply chains prove far more **{{c1::resilient::adj. 有韧性的}}** when confronted with geopolitical disruptions.\n\n' +
        '同义替换普通词 *strong / adaptable*：`resilient` · `robust` · `adaptable` · `buoyant`',
      back:
        '- **音标**：/rɪˈzɪl.jənt/\n' +
        '- **词根拆解**：`re-`（回）+ `sil`（跳，同 `salient`）= 压下去能弹回来 $\\to$ 有韧性\n' +
        '- **例句译文**：多元化的供应链在面对地缘政治冲击时表现出强得多的韧性。\n' +
        '- **名词形式**：`resilience`（`economic / psychological resilience` 经济/心理韧性）。'
    },
    {
      id: 'en-09',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思阅读', '考研英语', '形容词'],
      front:
        '### unprecedented（史无前例的、空前的）\n\n' +
        '**语境例句**：Advances in battery chemistry have accelerated renewable adoption at an **{{c1::unprecedented::adj. 空前的}}** pace.\n\n' +
        '同义替换普通词 *never seen before*：`unprecedented` · `unparalleled` · `unrivaled` · `groundbreaking`',
      back:
        '- **音标**：/ʌnˈpres.ɪ.den.tɪd/\n' +
        '- **词族拓展**：`precede`（先于） $\\to$ `precedent`（先例，`set a precedent` 开创先例） $\\to$ `unprecedented`（史无前例的）\n' +
        '- **例句译文**：电池化学领域的进步以前所未有的速度推动了可再生能源的普及。'
    },
    {
      id: 'en-10',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思写作', '考研英语', '形容词'],
      front:
        '### pragmatic（务实的、注重实效的）\n\n' +
        '**语境例句**：Policymakers need a **{{c1::pragmatic::adj. 务实的}}** roadmap that balances ambitious carbon targets with industrial competitiveness.\n\n' +
        '同义替换普通词 *practical / realistic*：`pragmatic` · `feasible` · `viable` · `down-to-earth`',
      back:
        '- **音标**：/præɡˈmæt.ɪk/\n' +
        '- **反义对照**：`pragmatic`（务实的） $\\leftrightarrow$ `idealistic / dogmatic`（理想主义的/教条的）\n' +
        '- **例句译文**：政策制定者需要一份务实的路线图，在宏大的减碳目标与产业竞争力之间取得平衡。\n' +
        '- **写作高分短语**：`a commercially viable solution`（商业上可行的方案）。'
    },
    {
      id: 'en-11',
      deckId: 'deck-ielts-vocab',
      type: '双语挖空卡',
      tags: ['雅思阅读', '考研英语', '学术动词'],
      front:
        '### undermine（暗中削弱、破坏根基）\n\n' +
        '**语境例句**：Chronic sleep deprivation can quietly **{{c1::undermine::v. 逐步削弱}}** hippocampal memory consolidation and executive decision-making.\n\n' +
        '同义替换普通词 *weaken / harm*：`undermine` · `erode` · `jeopardize` · `impair`',
      back:
        '- **音标**：/ˌʌn.dəˈmaɪn/\n' +
        '- **画面记忆**：`under`（下面）+ `mine`（挖矿/埋雷）= 从根基底下挖空 $\\to$ 逐渐削弱\n' +
        '- **例句译文**：长期睡眠不足会悄然削弱海马体的记忆巩固能力与执行决策力。\n' +
        '- **高频搭配**：`undermine public trust`（削弱公众信任）、`erode purchasing power`（侵蚀购买力）。'
    },

    /* ===================== 5. 程序员 SQL/Python/后端高频面试八股（11张） ===================== */
    {
      id: 'dev-01',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['MySQL', '索引', '高频面试'],
      front:
        '### MySQL InnoDB 聚簇索引、回表与覆盖索引\n\n' +
        '1. InnoDB 主键索引的叶子节点直接存储 **{{c1::整行数据记录}}**，而普通二级索引的叶子节点只存储 **{{c2::主键值}}**。\n' +
        '2. 当通过二级索引查询非索引列时，需再回到主键 B+ 树查一次，这称为 **回表**；避免回表的核心手段是使用 **{{c3::覆盖索引（Covering Index）}}**。',
      back:
        '**联合索引最左前缀原则示例**：\n' +
        '```sql\n' +
        '-- 假设存在联合索引 KEY idx_abc (a, b, c)\n' +
        'SELECT a, b, c FROM orders WHERE a = 10 AND b > 5;\n' +
        '-- a, b 命中索引，且查询列全部在索引中 -> Extra: Using index（覆盖索引，0 次回表）\n' +
        '```\n' +
        '**为什么不用 B 树而用 B+ 树？**\n' +
        '1. 非叶子节点只存 Key，单页（16KB）扇出极高，3 层 B+ 树即可支撑千万级数据（仅 2–3 次磁盘 I/O）；\n' +
        '2. 叶子节点通过双向链表串联，**范围查询与排序极快**。'
    },
    {
      id: 'dev-02',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['MySQL', 'MVCC', '事务隔离'],
      front:
        '### InnoDB MVCC 实现原理与 RR 隔离级别\n\n' +
        'MVCC（多版本并发控制）依赖三大核心组件：\n' +
        '1. 每行记录的隐藏字段：`trx_id`（最近修改事务 ID）与 `roll_pointer`；\n' +
        '2. **{{c1::Undo Log 版本链}}**（保存历史快照）；\n' +
        '3. **{{c2::ReadView（一致性视图）}}**。\n\n' +
        'RC（读已提交）每次 `SELECT` 都会生成新 ReadView；RR（可重复读）仅在 **{{c3::事务第一次快照读时}}** 生成一次 ReadView。',
      back:
        '**InnoDB 在 RR 级别如何基本解决幻读？**\n' +
        '- **快照读（普通 SELECT）**：通过复用同一个 ReadView 的 MVCC 解决；\n' +
        '- **当前读（`SELECT ... FOR UPDATE` / `UPDATE` / `DELETE`）**：通过 **临键锁（Next-Key Lock = Record Lock + Gap Lock）** 锁定区间防止其他事务插入新行。'
    },
    {
      id: 'dev-03',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['SQL', '窗口函数', '手撕代码'],
      front:
        '### SQL 窗口函数排序三兄弟对比\n\n' +
        '对于分数 `[100, 100, 95]` 进行降序排名：\n' +
        '- `ROW_NUMBER()` 返回：`{{c1::1, 2, 3}}`（严格递增不重复）\n' +
        '- `RANK()` 返回：`{{c2::1, 1, 3}}`（并列跳号）\n' +
        '- `DENSE_RANK()` 返回：`{{c3::1, 1, 2}}`（并列不跳号）',
      back:
        '**高频面试题：求每个部门薪资排名前 3 的员工**\n' +
        '```sql\n' +
        'WITH ranked AS (\n' +
        '  SELECT dept_id, emp_name, salary,\n' +
        '         DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) AS rk\n' +
        '  FROM employees\n' +
        ')\n' +
        'SELECT dept_id, emp_name, salary\n' +
        'FROM ranked\n' +
        'WHERE rk <= 3;\n' +
        '```\n' +
        '> 面试易错：`WHERE` 执行顺序早于窗口函数，因此必须用 CTE 或子查询包裹后再过滤 `rk <= 3`！'
    },
    {
      id: 'dev-04',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['Redis', '缓存架构', '高并发'],
      front:
        '### Redis 缓存穿透、击穿、雪崩与应对方案\n\n' +
        '- **缓存穿透**（查根本不存在的 Key，直击 DB）：用 **{{c1::布隆过滤器}}** + 缓存空对象（短 TTL）；\n' +
        '- **缓存击穿**（单个热点 Key 瞬间过期，海量并发压垮 DB）：用 **{{c2::互斥锁 / 逻辑过期异步重建}}**；\n' +
        '- **缓存雪崩**（大量 Key 同时过期或 Redis 宕机）：**{{c3::TTL 加随机抖动}}** + 多级缓存 + 熔断降级 + 集群高可用。',
      back:
        '**Redis 持久化 RDB vs AOF 速记**：\n' +
        '- **RDB**：定时二进制快照（`bgsave` fork 写时复制 COW），文件紧凑、恢复快，但可能丢最后一次快照后的数据；\n' +
        '- **AOF**：追加写命令日志（`everysec` 最多丢 1 秒），数据更安全，配合重写（rewrite）压缩体积；\n' +
        '- Redis 4.0+ 生产标配：**混合持久化**（AOF 文件头部存 RDB 快照 + 尾部存增量 AOF 命令）。'
    },
    {
      id: 'dev-05',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['Python', '并发', 'GIL'],
      front:
        '### Python GIL（全局解释器锁）与并发选型\n\n' +
        '在标准 CPython 中，GIL 保证了同一时刻只有 **{{c1::一个线程}}** 执行 Python 字节码（用于保护引用计数内存管理）。\n\n' +
        '- **CPU 密集型**任务绕过 GIL：使用 **{{c2::multiprocessing 多进程}}** / C 扩展 / Python 3.13+ Free-Threaded 模式；\n' +
        '- **I/O 密集型**高并发任务：使用 **{{c3::asyncio 协程}}** 或线程池（网络/磁盘 I/O 等待时自动释放 GIL）。',
      back:
        '**Python `asyncio` 并发请求示例**：\n' +
        '```python\n' +
        'import asyncio\n\n' +
        'async def fetch_all(tasks):\n' +
        '    # 并发调度多个协程，单线程无锁切换，开销远低于 OS 线程\n' +
        '    return await asyncio.gather(*tasks, return_exceptions=True)\n' +
        '```\n' +
        '**面试加分点**：NumPy、PyTorch 底层在进入 C/C++ 矩阵运算前会主动 `Py_BEGIN_ALLOW_THREADS` 释放 GIL。'
    },
    {
      id: 'dev-06',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['Python', '底层机制', '装饰器'],
      front:
        '### Python 闭包、装饰器与深浅拷贝\n\n' +
        '1. 编写保留原函数 `__name__` 和 `__doc__` 的标准装饰器时，内层 wrapper 必须加上 **{{c1::`@functools.wraps(func)`}}**。\n' +
        '2. `copy.copy()`（浅拷贝）只复制最外层容器，嵌套可变对象仍共享引用；**{{c2::`copy.deepcopy()`}}** 递归复制所有层级并利用 `memo` 字典防止循环引用死循环。',
      back:
        '**经典默认可变参数陷阱（几乎必考）**：\n' +
        '```python\n' +
        '# 错误写法：默认列表在函数定义时只创建一次！\n' +
        'def bad_append(x, items=[]):\n' +
        '    items.append(x)\n' +
        '    return items\n\n' +
        '# 正确写法：使用 None 作为哨兵值\n' +
        'def good_append(x, items=None):\n' +
        '    items = [] if items is None else items\n' +
        '    items.append(x)\n' +
        '    return items\n' +
        '```'
    },
    {
      id: 'dev-07',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['计算机网络', 'TCP', '高频面试'],
      front:
        '### TCP 四次挥手与 `TIME_WAIT` 的 2MSL 作用\n\n' +
        '主动关闭连接的一方在发送最后一个 `ACK` 后进入 **{{c1::`TIME_WAIT`}}** 状态，等待时长为 **{{c2::2MSL}}**（两倍最大报文段生存时间）。\n\n' +
        '核心原因有两个：① 保证最后一个 `ACK` 丢失时能重传响应对端重发的 `FIN`；② 让本次连接产生的所有迟到旧报文在网络中 **{{c3::彻底消逝}}**，不污染后续复用端口的新连接。',
      back:
        '**为什么握手 3 次、挥手需要 4 次？**\n' +
        '- 握手时服务端可把 `SYN` 和 `ACK` 合并在一个报文中发送；\n' +
        '- 挥手时 TCP 是**全双工**的，被动关闭方收到 `FIN` 后先回 `ACK` 表示“知道你不发了”，等自己剩余数据发完后再单独发送 `FIN`，因此多出 1 次。\n\n' +
        '线上大量 `TIME_WAIT` 处理：开启连接池长连接（Keep-Alive）、合理调整 `net.ipv4.tcp_tw_reuse`。'
    },
    {
      id: 'dev-08',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['计算机网络', 'HTTPS', 'HTTP/2'],
      front:
        '### HTTPS 混合加密与 HTTP/2 核心演进\n\n' +
        '1. HTTPS（TLS 握手）先用 **{{c1::非对称加密（RSA/ECDHE）}}** 安全协商会话密钥（并用 CA 数字证书防中间人攻击），后续业务通信全部采用高速的 **{{c2::对称加密（AES-GCM/ChaCha20）}}**。\n' +
        '2. HTTP/2 引入二进制分帧与 **{{c3::多路复用（Multiplexing）}}**，解决了 HTTP/1.1 应用层的队头阻塞（HOL Blocking）。',
      back:
        '**演进脉络速览**：\n' +
        '- **HTTP/1.1**：长连接 Keep-Alive，但同连接内请求严格串行（应用层队头阻塞）；\n' +
        '- **HTTP/2**：头部 HPACK 压缩 + 单 TCP 连接并发多流，但丢包时仍受 **TCP 传输层队头阻塞**；\n' +
        '- **HTTP/3（QUIC）**：基于 **UDP** 实现流级独立重传与 0-RTT/1-RTT 建连，彻底消除 TCP 队头阻塞。'
    },
    {
      id: 'dev-09',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['分布式系统', '幂等性', '高可用'],
      front:
        '### 分布式接口幂等性的 4 种工程落地模式\n\n' +
        '所谓幂等性，是指同一请求执行一次与重试多次产生的结果完全一致：\n' +
        '1. 数据库 **{{c1::唯一索引（Unique Key）}}** 防重复插入（如订单号 + 流水号）；\n' +
        '2. **{{c2::Token 令牌机制}}**（下单前领 Token，消费时 Redis Lua 原子校验并删除）；\n' +
        '3. 状态机乐观锁：`UPDATE orders SET status=2 WHERE id=? AND {{c3::status=1}}`；\n' +
        '4. 分布式锁 + 去重表（防并发瞬时重复提交）。',
      back:
        '**Redis 分布式锁安全释放 Lua 脚本（防误删他人锁）**：\n' +
        '```lua\n' +
        'if redis.call("get", KEYS[1]) == ARGV[1] then\n' +
        '  return redis.call("del", KEYS[1])\n' +
        'else\n' +
        '  return 0\n' +
        'end\n' +
        '```\n' +
        '> 务必同时满足：**原子加锁**（`SET key val NX PX ttl`）+ **唯一请求标识 Value** + **看门狗续期** + **Lua 原子解锁**。'
    },
    {
      id: 'dev-10',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['消息队列', 'Kafka', '系统设计'],
      front:
        '### Kafka 百万级高吞吐的 4 大底层设计\n\n' +
        '1. **{{c1::磁盘顺序写}}**（Append-Only 日志分段，性能接近内存随机写）；\n' +
        '2. **{{c2::零拷贝（Zero-Copy / `sendfile`）}}**，数据直接从内核 PageCache 发往网卡 Socket 缓冲区，免去用户态拷贝；\n' +
        '3. 批量压缩发送（Producer Batch + LZ4/Zstd）；\n' +
        '4. **{{c3::Partition 分区并行}}** 水平扩展读写吞吐。',
      back:
        '**Kafka 如何保证消息不丢失？**\n' +
        '- **生产端**：`acks = all (-1)` + `retries > 0` + 开启幂等性 `enable.idempotence = true`；\n' +
        '- **Broker 端**：`replication.factor >= 3` 且 `min.insync.replicas >= 2`；\n' +
        '- **消费端**：关闭自动提交偏移量，业务逻辑成功落库后再 **手动提交 Offset**（配合消费幂等）。'
    },
    {
      id: 'dev-11',
      deckId: 'deck-dev-interview',
      type: '代码八股卡',
      tags: ['算法与数据结构', '一致性哈希'],
      front:
        '### 一致性哈希（Consistent Hashing）与虚拟节点\n\n' +
        '将节点与数据 Key 映射到 $0 \\sim 2^{32}-1$ 的哈希环上，数据顺时针落在最近的节点上。\n\n' +
        '- 扩容或宕机一台节点时，仅影响环上 **{{c1::相邻一小段区间}}** 的数据迁移，避免传统 `hash(key) % N` 引发的全局缓存失效；\n' +
        '- 引入 **{{c2::虚拟节点（Virtual Nodes）}}** 的核心目的是解决节点较少时的 **{{c3::数据倾斜（负载不均）}}** 问题。',
      back:
        '**工程应用场景**：\n' +
        '- 分布式缓存集群路由（Memcached、Redis Cluster 哈希槽 16384 变体）；\n' +
        '- 负载均衡器会话保持（Nginx `hash $remote_addr consistent`）；\n' +
        '- 分布式存储分片（Dynamo、Cassandra）。'
    }
  ];

  global.YIGUI_SEED = {
    BUILTIN_DECKS: BUILTIN_DECKS,
    BUILTIN_CARDS: BUILTIN_CARDS
  };
})(window);
