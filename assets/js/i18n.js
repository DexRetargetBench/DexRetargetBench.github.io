/* DexRetargetBench — bilingual (EN/ZH) switching core.
 *
 * Loaded at the end of <body>, before i18n-data.js and main.js.
 * The English original of every static string is captured from the DOM
 * (innerHTML / attribute values) on first switch, so dict.zh only needs
 * the Chinese entries; dict.en stays available for extra dictionaries
 * merged later through I18N.add() (i18n-data.js).
 *
 * window.I18N = { dict, lang, t, add, setLang, toggle }
 */
(function () {
  "use strict";

  var STORAGE_KEY = "drb-lang";

  var dict = { en: {}, zh: {} };

  var lang = "en";
  try {
    lang = localStorage.getItem(STORAGE_KEY) === "zh" ? "zh" : "en";
  } catch (err) {}
  document.documentElement.lang = lang;

  // element -> { html: original innerHTML, attrs: { attrName: original value } }
  var originals = new WeakMap();
  var titleOriginal = null;
  var descMeta = document.querySelector('meta[name="description"]');
  var descOriginal = descMeta ? descMeta.getAttribute("content") : null;

  var toggleBtn = document.getElementById("lang-toggle");

  function record(el) {
    var rec = originals.get(el);
    if (!rec) {
      rec = { html: el.innerHTML, attrs: {} };
      originals.set(el, rec);
    }
    return rec;
  }

  function zhValue(key) {
    var value = dict.zh[key];
    return typeof value === "string" && value !== "" ? value : null;
  }

  function t(key) {
    if (lang === "zh") {
      var zh = zhValue(key);
      if (zh !== null) return zh;
    }
    var en = dict.en[key];
    if (typeof en === "string" && en !== "") return en;
    return key;
  }

  function apply() {
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var rec = record(el);
      var zh = zhValue(el.getAttribute("data-i18n"));
      el.innerHTML = lang === "zh" && zh !== null ? zh : rec.html;
    });

    ["aria-label", "title", "alt", "placeholder"].forEach(function (attr) {
      var marker = "data-i18n-" + attr;
      document.querySelectorAll("[" + marker + "]").forEach(function (el) {
        var rec = record(el);
        if (!(attr in rec.attrs)) rec.attrs[attr] = el.getAttribute(attr) || "";
        var zh = zhValue(el.getAttribute(marker));
        el.setAttribute(attr, lang === "zh" && zh !== null ? zh : rec.attrs[attr]);
      });
    });

    if (titleOriginal === null) titleOriginal = document.title;
    var zhTitle = zhValue("meta.title");
    document.title = lang === "zh" && zhTitle !== null ? zhTitle : titleOriginal;

    if (descMeta) {
      var zhDesc = zhValue("meta.desc");
      var desc = lang === "zh" && zhDesc !== null ? zhDesc : descOriginal;
      if (desc !== null) descMeta.setAttribute("content", desc);
    }

    updateToggle();
  }

  function updateToggle() {
    if (!toggleBtn) return;
    // Shows where it leads: current language / target language.
    toggleBtn.textContent = lang === "zh" ? "中 / EN" : "EN / 中";
    toggleBtn.setAttribute("aria-label", lang === "zh" ? "切换为英文" : "Switch to Chinese");
  }

  function setLang(next) {
    lang = next === "zh" ? "zh" : "en";
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (err) {}
    document.documentElement.lang = lang;
    apply();
    document.dispatchEvent(new Event("drb:lang"));
  }

  function toggle() {
    setLang(lang === "zh" ? "en" : "zh");
  }

  function add(extra) {
    if (!extra) return;
    if (extra.en) Object.assign(dict.en, extra.en);
    if (extra.zh) Object.assign(dict.zh, extra.zh);
  }

  if (toggleBtn) toggleBtn.addEventListener("click", toggle);

  window.I18N = {
    dict: dict,
    get lang() {
      return lang;
    },
    t: t,
    add: add,
    setLang: setLang,
    toggle: toggle,
  };

  // ---------- Static copy, Chinese (zh) ----------

  dict.zh = {
    /* Meta */
    "meta.title": "DexRetargetBench：面向灵巧手-物体交互的基于物理的人到机器人重定向",
    "meta.desc":
      "DexRetargetBench 是一个面向灵巧手-物体交互的基于物理的人到机器人重定向基准：任务集来自 7 个人类演示数据集，并在仿真中评分。",

    /* Navigation */
    "nav.skip": "跳转到内容",
    "nav.aria": "页面章节",
    "nav.overview": "概览",
    "nav.benchmark": "基准",
    "nav.leaderboard": "排行榜",
    "nav.tasks": "任务",
    "nav.getstarted": "快速上手",
    "nav.people": "团队",

    /* Hero */
    "hero.affiliations": "所属机构",
    "hero.subtitle": "面向灵巧手-物体交互的基于物理的人到机器人重定向基准",
    "hero.code": "代码",
    "hero.docs": "文档",
    "hero.submit": "提交",

    /* Compare (coverflow) */
    "compare.title": "给定一段人类灵巧手-物体演示，你的方法能否让机器人手以同样的方式驱动物体？",
    "compare.carousel": "人类演示与机器人推演，共五个示例",
    "compare.play": "同时播放",
    "compare.scrub": "演示中的位置",
    "compare.prev": "上一个示例",
    "compare.next": "下一个示例",

    /* News */
    "news.title": "动态",

    /* Why */
    "why.title": "为什么需要统一的基准",
    "why.body1":
      "基于物理（仿真）的重定向能把人类灵巧手-物体演示转化为在物理世界中成立的机器人交互，是一条有望规模化产出灵巧操作数据的途径。然而，该领域每种方法都在各自选定的演示片段上评估，物体质量与摩擦系数由自己设定，使用各自的机器人手与驱动方式、各自的物理引擎和各自的成功判据。这些数值无法直接横向比较。",
    "why.claim": "DexRetargetBench 统一了以上所有环节，让结果的差异真正反映方法的差异。",
    "setups.title": "已有方法的评估方式",
    "setups.note":
      '整理自各方法的论文（重定向主实验）与开源代码。<span class="own">自定义取值</span>为作者自行设定、未注明出处。欢迎通过 <a href="https://github.com/DexRetargetBench/h2r-bench/issues" rel="noopener">GitHub Issues</a> 指正。',
    "setups.show": "显示",
    "setups.view.overview": "概览",
    "setups.view.demos": "演示数据",
    "setups.view.obj": "物体物理",
    "setups.view.hand": "机器人手",
    "setups.view.handphys": "手部物理",
    "setups.view.engine": "物理引擎",
    "setups.view.criterion": "成功判据",
    "setups.view.all": "全部细节",
    "setups.th.method": "方法",
    "setups.th.demos": "演示数据",
    "setups.th.obj": "物体物理",
    "setups.th.hand": "机器人手",
    "setups.th.handphys": "手部物理",
    "setups.th.engine": "物理引擎",
    "setups.th.criterion": "成功判据",
    "setups.after":
      "即便某篇论文重新运行了其他方法，也是在其自有的物理引擎、自有的机器人手或自有的成功判据下进行。",

    /* Setups table — ManipTrans */
    "setups.maniptrans.demos.short": "约 80 个 OakInk2 片段；列表未公开",
    "setups.maniptrans.demos.full":
      '约 80 个 OakInk2 验证序列，时长 4–20 s；列表未公开<span class="speed">回放：原始速度</span>',
    "setups.maniptrans.obj.short": '<span class="own">200 kg/m³</span>，摩擦系数 2.0',
    "setups.maniptrans.obj.full":
      '<span class="own">自定义取值：</span>密度 200 kg/m³，质量上限 0.5 kg；摩擦系数 2.0',
    "setups.maniptrans.hand.short": "Inspire，单手或双手",
    "setups.maniptrans.hand.full": "Inspire（12 自由度模型），单手或双手，力驱动的浮动腕部",
    "setups.maniptrans.hphys.short": '<span class="own">自定义增益</span>，摩擦系数 4.0',
    "setups.maniptrans.hphys.full":
      "<span class=\"own\">自定义取值：</span>PD 增益、腕部力缩放；连杆质量与 Unitree 的 H1 Inspire 模型一致；摩擦系数 4.0",
    "setups.maniptrans.engine.short": "PhysX（Isaac Gym）",
    "setups.maniptrans.engine.full": "PhysX（Isaac Gym）",
    "setups.maniptrans.crit.short": "全程偏差不超过 5.8 cm 或 87°",
    "setups.maniptrans.crit.full":
      "全程逐帧偏差均不超过 5.8 cm / 87°（物体）或 5.7–8.6 cm（指尖）",

    /* Setups table — DexMachina */
    "setups.dexmachina.demos.short": '7 个 ARCTIC 片段<span class="pace">2× 速度</span>',
    "setups.dexmachina.demos.full":
      '7 个 ARCTIC 片段，100–300 帧<span class="speed">回放：<b>ARCTIC 以 2× 速度播放</b></span>',
    "setups.dexmachina.obj.short": '<span class="own">自定义部件质量</span>，默认摩擦系数',
    "setups.dexmachina.obj.full":
      "<span class=\"own\">自定义取值：</span>逐部件质量、关节阻尼 0.1；摩擦系数取 Genesis 默认值",
    "setups.dexmachina.hand.short": "4 种不同的手，双手",
    "setups.dexmachina.hand.full": "Inspire、Allegro、XHand、Schunk；双手，浮动腕部",
    "setups.dexmachina.hphys.short": '<span class="own">自定义调优增益</span>',
    "setups.dexmachina.hphys.full":
      "<span class=\"own\">自定义取值：</span>调优的 PD 增益与力限；连杆质量与摩擦系数取 Genesis 默认值",
    "setups.dexmachina.engine.short": "Genesis",
    "setups.dexmachina.engine.full": "Genesis",
    "setups.dexmachina.crit.short": "位姿误差评分；无成功率",
    "setups.dexmachina.crit.full": "按物体部件计算 ADD-AUC；无阈值化的成功率",

    /* Setups table — SPIDER */
    "setups.spider.demos.short": '每次比较使用不同集合<span class="pace">最高 2× 速度</span>',
    "setups.spider.demos.full":
      '每次比较使用不同集合：16 个 OakInk2 单手抓取、7 个 ARCTIC 200 帧片段、7 个 OakInk2 + 3 个 GigaHands<span class="speed">回放：<b>ARCTIC 以 2× 速度</b>（在 DexMachina 的环境中）、<b>GigaHands 以 1.67× 速度</b>；OakInk2 为原始速度</span>',
    "setups.spider.obj.short": '复制自各基线，或 <span class="own">1000 kg/m³</span>',
    "setups.spider.obj.full":
      '对应比较中取自 ManipTrans 与 DexMachina；在其 MuJoCo 场景中为<span class="own">自定义取值</span>（密度 1000 kg/m³），摩擦系数为 1.0',
    "setups.spider.hand.short": "Inspire，或 5 种不同的手",
    "setups.spider.hand.full":
      "对比 RL 基线时使用 Inspire（12 自由度模型），对比运动学重定向时使用五种手；浮动腕部",
    "setups.spider.hphys.short": '复制自各基线，或<span class="own">自定义增益</span>',
    "setups.spider.hphys.full":
      '对应比较中取自 ManipTrans 与 DexMachina；在其 MuJoCo 场景中为<span class="own">自定义取值</span>（PD 增益、armature）',
    "setups.spider.engine.short": "三种引擎，各对应一个基线",
    "setups.spider.engine.full":
      "使用各被比较方法的引擎：PhysX（Isaac Gym）、Genesis、MuJoCo Warp",
    "setups.spider.crit.short": "位姿误差评分",
    "setups.spider.crit.full": "10 cm 以内的 ADD-AUC",

    /* Setups table — ConTrack */
    "setups.contrack.demos.short": "来自 3 个数据集的 13 个片段",
    "setups.contrack.demos.full":
      '来自 GRAB、ARCTIC、DexterHand 的 13 个片段，时长 2–10 s<span class="speed">回放：原始速度</span>',
    "setups.contrack.obj.short": '<span class="own">200 kg/m³</span>，摩擦系数 2.0',
    "setups.contrack.obj.full":
      "<span class=\"own\">自定义取值：</span>所有物体密度 200 kg/m³；摩擦系数 2.0",
    "setups.contrack.hand.short": "安装在机械臂上的 XHand",
    "setups.contrack.hand.full": "安装在 xArm7 机械臂上的 XHand",
    "setups.contrack.hphys.short":
      '厂商模型，<span class="own">自定义增益</span>，摩擦系数 2.0',
    "setups.contrack.hphys.full":
      '厂商 xArm7 与 XHand 模型；<span class="own">自定义</span> PD 增益与力矩限。摩擦系数 2.0',
    "setups.contrack.engine.short": "PhysX（Isaac Sim）",
    "setups.contrack.engine.full": "PhysX（Isaac Sim）",
    "setups.contrack.crit.short": "物体漂移达 10 cm 之前的完成进度",
    "setups.contrack.crit.full":
      "以物体偏差达 10 cm 或 1 rad 为止的进度；仅对 1 个片段报告成功率",

    /* Setups table — CHORD */
    "setups.chord.demos.short": '比较中使用 60 个片段<span class="pace">0.5× 速度</span>',
    "setups.chord.demos.full":
      '来自 HOT3D、OakInk2、ARCTIC、TACO 的 1,831 个片段，其中 60 个用于基线比较<span class="speed">回放：<b>所有数据集均以 0.5× 速度播放</b></span>',
    "setups.chord.obj.short": '<span class="own">每个 0.3 kg</span>，默认摩擦系数',
    "setups.chord.obj.full":
      "<span class=\"own\">自定义取值：</span>每个刚体 0.3 kg；ARCTIC 部件来自 ArtiGrasp；摩擦系数取 PhysX 默认值",
    "setups.chord.hand.short": "两只 Sharpa Wave",
    "setups.chord.hand.full": "两只 Sharpa Wave，由力和力矩驱动的浮动腕部",
    "setups.chord.hphys.short":
      '厂商模型，<span class="own">自定义增益</span>，摩擦系数 2.0',
    "setups.chord.hphys.full":
      '厂商 Sharpa Wave 模型；<span class="own">自定义</span> PD 增益与腕部增益。摩擦系数 2.0',
    "setups.chord.engine.short": "PhysX（Isaac Sim）",
    "setups.chord.engine.full": "PhysX（Isaac Sim）",
    "setups.chord.crit.short": "误差小于 15 cm 和 40°",
    "setups.chord.crit.full":
      "位置误差小于 15 cm、旋转误差小于 40°；该比较采用 AUC 及引自其他论文的成功率",

    /* Setups table — FlashCHORD */
    "setups.flashchord.demos.short": '与 CHORD 相同<span class="pace">0.5× 速度</span>',
    "setups.flashchord.demos.full":
      '运动输入与 CHORD 相同<span class="speed">回放：<b>所有数据集均以 0.5× 速度播放</b></span>',
    "setups.flashchord.obj.short": "与 CHORD 相同，每个 0.3 kg；摩擦系数 1.0",
    "setups.flashchord.obj.full":
      "刚体 0.3 kg，ARCTIC 部件来自 ArtiGrasp，与 CHORD 相同；摩擦系数 1.0",
    "setups.flashchord.hand.short": "两只 Sharpa Wave",
    "setups.flashchord.hand.full": "两只 Sharpa Wave，腕部由关节 PD 驱动",
    "setups.flashchord.hphys.short":
      '厂商模型，<span class="own">自定义增益</span>，摩擦系数 1.0',
    "setups.flashchord.hphys.full":
      '厂商 Sharpa Wave 模型；<span class="own">自定义</span> PD 增益与力矩限。摩擦系数 1.0',
    "setups.flashchord.engine.short": "MuJoCo Warp",
    "setups.flashchord.engine.full": "MuJoCo Warp（经由 Newton）",
    "setups.flashchord.crit.short": "全程偏差不超过 10 cm 或 0.5 rad",
    "setups.flashchord.crit.full":
      "全程逐帧偏差均不超过 10 cm / 0.5 rad（物体）或 15 cm（腕部）",

    /* Setups table — ReGrind */
    "setups.regrind.demos.short": '2 段演示<span class="pace">0.59× 速度</span>',
    "setups.regrind.demos.full":
      '2 个任务，各 1 段演示：ARCTIC 剪刀与自制螺丝刀<span class="speed">回放：<b>ARCTIC 片段拉伸至 0.59× 速度</b>；螺丝刀为原始速度</span>',
    "setups.regrind.obj.short": '<span class="own">自定义物体</span>，摩擦系数 ≈1.0',
    "setups.regrind.obj.full":
      "<span class=\"own\">自定义取值：</span>自定义物体资产（质量、剪刀关节）；摩擦系数约 1.0",
    "setups.regrind.hand.short": "一只 LEAP 或 WUJI 手",
    "setups.regrind.hand.full": "一只 LEAP（物体按比例放大）或 WUJI 手",
    "setups.regrind.hphys.short": '<span class="own">自定义增益</span>，摩擦系数 ≈1.0',
    "setups.regrind.hphys.full":
      "<span class=\"own\">自定义取值：</span>LEAP 增益、WUJI 厂商增益放大 ×400、腕部增益；摩擦系数约 1.0",
    "setups.regrind.engine.short": "PhysX（Isaac Sim）",
    "setups.regrind.engine.full": "PhysX（Isaac Sim）",
    "setups.regrind.crit.short": "任务完成：抬起、开合、旋转",
    "setups.regrind.crit.full":
      "任务事件：抬起并开合剪刀；将螺丝刀旋转一整圈",

    /* Setups table — FlashDexRetarget */
    "setups.flashdexretarget.demos.short": "来自 3 个数据集的 50 个片段",
    "setups.flashdexretarget.demos.full":
      '来自 TACO、OakInk2、HOT3D 的 50 段动作<span class="speed">回放：原始速度</span>',
    "setups.flashdexretarget.obj.short": '<span class="own">800 kg/m³</span>，摩擦系数 2.0',
    "setups.flashdexretarget.obj.full":
      "<span class=\"own\">自定义取值：</span>密度 800 kg/m³，质量截断至 0.05–0.5 kg；摩擦系数 2.0",
    "setups.flashdexretarget.hand.short": "XHand 或 Sharpa Wave，双手",
    "setups.flashdexretarget.hand.full": "XHand 或 Sharpa Wave，双手",
    "setups.flashdexretarget.hphys.short": "增益取自 DexMachina 或厂商",
    "setups.flashdexretarget.hphys.full":
      "XHand 模型与增益取自 DexMachina，Sharpa Wave 取自厂商；摩擦系数 2.0",
    "setups.flashdexretarget.engine.short": "PhysX（Isaac Sim）",
    "setups.flashdexretarget.engine.full": "PhysX（Isaac Sim）",
    "setups.flashdexretarget.crit.short": "3 cm 和 30° 以内，或 10 cm 和 0.5 rad 以内",
    "setups.flashdexretarget.crit.full":
      "物体 3 cm / 30°，含或不含手部项；或 10 cm / 0.5 rad",

    /* Setups table — DexRetargetBench (ours) */
    "setups.bench.demos.short": "50 段与 10,037 段的任务集",
    "setups.bench.demos.full":
      'Set 1：来自 ARCTIC、OakInk2、HOT3D、TACO、DexterHand 的 50 个序列；Set 3：来自 DexCanvas、TACO、HOT3D、OakInk2、HRDexDB 的 10,037 个片段<span class="speed">回放：原始速度</span>',
    "setups.bench.obj.short": "按任务固定",
    "setups.bench.obj.full": "在每个任务中固定，对所有方法一致",
    "setups.bench.hand.short": "两只 Sharpa Wave",
    "setups.bench.hand.full": "两只 Sharpa Wave，自由腕部，对所有方法一致",
    "setups.bench.hphys.short": "厂商模型",
    "setups.bench.hphys.full": "厂商 Sharpa Wave 模型，对所有方法一致",
    "setups.bench.engine.short": "MuJoCo / MJWarp",
    "setups.bench.engine.full":
      'MuJoCo / MJWarp，对所有方法一致，通过 <a href="https://github.com/unilabsim/unisim" rel="noopener">UniSim</a> 接入',
    "setups.bench.crit.short": "统一的逐帧判据",
    "setups.bench.crit.full": "对所有方法一致的逐帧成功判据",

    /* Vision */
    "vision.label": "我们的目标",
    "vision.text":
      "为基于物理的灵巧重定向提供共同的基准：每个新方法都与此前的方法公平比较——相同的任务、相同的物理，无需重新实现基线，也无需重新对齐实验设置。",
    "vision.sub": "把更少的时间花在复现他人的结果上，把更多的时间用于推动领域前进。",

    /* Scope */
    "scope.title": "它衡量什么",
    "scope.sub":
      "把重定向视为数据合成：将每段人类演示转化为在物理世界中复现它的机器人动作。",
    "scope.f1.title": "任意方法",
    "scope.f1.body":
      "优化、规划、逐任务强化学习或任何其他方法。方法可以提前获取每个任务并对其进行训练。",
    "scope.f2.title": "在全新推演中评判",
    "scope.f2.body":
      "你的控制器在基准的物理上以闭环运行，且只发送关节目标：不允许重置、不施加额外力、不直接设定物体状态。物体必须复现演示中的运动。",
    "scope.f3.title": "不是泛化性测试",
    "scope.f3.body":
      "这里没有留出任务，也不要求零样本泛化。拟合每段演示本身就是目的：产出的是机器人数据，而非通用策略。",

    /* Leaderboard (static parts only) */
    "lb.title": "排行榜",
    "board.compare": "对比 rollout",
    "lb.sub": "每种方法均在基准的物理上以闭环运行各自的控制器。",
    "lb.metrics.aria": "指标组",
    "lb.datasets.aria": "数据集",
    "lb.defs.title": "指标",
    "lb.defs.more":
      '完整定义：<a href="https://github.com/DexRetargetBench/h2r-bench/blob/main/docs/evaluation/metrics.md" rel="noopener">docs/evaluation/metrics.md</a>',

    /* Tasks (static parts only) */
    "tasks.title": "任务集",
    "tasks.sub": "每段人类演示即一个任务，对所有方法都相同。",
    "tasks.sets.aria": "任务集",
    "tasks.filter.aria": "按交互属性筛选",
    "tasks.empty": "没有任何任务同时具备所有选中的属性。",

    /* Get started */
    "start.title": "快速上手",
    "start.sub":
      '以下内容均见于 <a href="https://github.com/DexRetargetBench/h2r-bench" rel="noopener">h2r-bench</a> 仓库。',
    "start.s1.title": "安装并运行 quickstart",
    "start.s1.body": "在仓库自带的示例任务上运行示例控制器进行评估。",
    "start.s1.link": "快速上手",
    "start.s2.title": "接入你的方法",
    "start.s2.body":
      '在基准的引擎上训练或规划，推荐通过 <a href="https://github.com/unilabsim/unisim" rel="noopener">UniSim</a> 接入。随后复制示例控制器，填入初始位姿与后续关节目标。',
    "start.s2.link": "接入指南",
    "start.s3.title": "提交",
    "start.s3.body":
      "评估一个任务集的全部任务，用一条命令打包结果，然后发起一次排行榜提交。你的条目先标记为 <em>self-evaluated（自评）</em>；提供控制器镜像并经维护者复跑后变为 <em>bench-evaluated（基准复评）</em>，再提供构建代码则可达到 <em>training-reproduced（训练复现）</em>。也欢迎复现其他作者的方法，并会予以标注。",
    "start.s3.link": "提交指南",

    /* How it works */
    "how.title": "工作原理",
    "how.flow.aria":
      "基准向你的方法提供任务。你的方法在基准的物理引擎上、于自己的仓库中构建控制器。控制器与基准的物理服务器交换关节目标与观测，物理服务器记录推演轨迹并为其评分，用于排行榜。",
    "how.side.bench": "基准侧",
    "how.side.your": "你的侧",
    "flow.b1.title": "任务",
    "flow.b1.span": "演示数据、机器人与物理模型，密封不公开",
    "flow.l1": "任务文件",
    "flow.y1.title": "你的方法",
    "flow.y1.span":
      "在你自己的仓库中进行参考实现、训练与规划，通过 UniSim 使用基准的引擎",
    "flow.b2.title": "物理服务器",
    "flow.b2.span": "基准的引擎，由基准步进驱动",
    "flow.l2.targets": "关节目标",
    "flow.l2.obs": "观测",
    "flow.y2.title": "控制器",
    "flow.y2.span": "一个逐步响应的小进程",
    "flow.b3.title": "评分",
    "flow.b3.span": "基准自行记录的推演轨迹，从三个维度评分，汇入排行榜",

    /* People */
    "people.title": "团队",
    "people.sub":
      '本基准在积极维护并不断扩展。欢迎通过 <a href="https://github.com/DexRetargetBench/h2r-bench/issues" rel="noopener">GitHub Issues</a> 或邮件（<span class="nowrap">Mingrui Yu（<a href="mailto:mingrui@berkeley.edu">mingrui@berkeley.edu</a>）</span>）提出建议与需求。',
    "people.maintainers": "维护者",
    "people.contributors": "贡献者",
    "people.involved": "参与贡献",
    "people.f1.title": "提交你的方法",
    "people.f1.body": "在一个任务集上评估你的方法，并发起一次排行榜提交。",
    "people.f1.link": "提交指南",
    "people.f2.title": "提议演示数据",
    "people.f2.body": "建议任务集应覆盖的交互或数据集，并帮助将其转化为任务。",
    "people.f3.title": "添加机器人手或物理引擎",
    "people.f3.body": "接入新的手、机械臂或物理后端；引擎通过 UniSim 接入。",
    "people.f4.title": "报告问题",
    "people.f4.body":
      "任务、评估流程或本页面中任何看起来有误的地方，包括已有方法对比表。",
    "people.f4.link": "提交 issue",

    /* Footer (the source list itself is rendered by news.js/main.js) */
    "footer.from": "演示数据来自",

    /* Viewer dialog (static controls only) */
    "viewer.play": "播放",
    "viewer.scrub": "演示中的位置",
    "viewer.reset": "重置视图",
    "viewer.mode.aria": "视图",
    "viewer.mode.3d": "3D",
    "viewer.mode.video": "视频",
    "viewer.mode.compare": "对比",
    "viewer.pick": "跳转到任务",
    "viewer.search": "搜索任务",
    "viewer.prev": "上一个任务",
    "viewer.next": "下一个任务",
    "viewer.close": "关闭",
  };

  // Apply the saved language (English is a no-op, but captures nothing yet).
  apply();
})();
