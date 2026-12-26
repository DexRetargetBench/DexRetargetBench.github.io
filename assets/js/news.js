/* News shown under the overview, newest first; the page shows the latest three.
 *
 * Entry:
 *   { date: "YYYY-MM-DD", text: "One sentence.", text_zh: "一句中文。", link: { href: "...", label: "...", label_zh: "..." } }
 *   // link is optional; text_zh / label_zh are the Chinese copies shown when the page is in Chinese
 *
 * Add only events worth a visit: a public release, methods joining the leaderboard, new robots or physics
 * engines, a paper, a challenge. Suite version details belong in the h2r-bench docs, not here.
 */
window.DRB_NEWS = [
  {
    date: "2026-12-25",
    text: "Wuji Hand 2.2 Glove joins Set 1 as a test version: for trial use only, its parameters may still change, and it does not count for the leaderboard yet.",
    text_zh: "Wuji Hand 2.2 Glove 已加入 Set 1 测试版：仅供试用，参数仍可能调整，暂不计入排行榜。",
    link: { href: "https://github.com/DexRetargetBench/h2r-bench/blob/main/docs/suites/set1.md", label: "Set 1", label_zh: "Set 1" },
  },
  {
    date: "2026-12-25",
    text: "We are delighted to welcome Motphys, a leader in simulation infrastructure for embodied AI, to the ongoing development and day-to-day maintenance of DexRetargetBench.",
    text_zh: "很高兴与具身智能仿真基础设施的领军企业 Motphys 携手，共同推进 DexRetargetBench 的后续开发与日常维护。",
    link: { href: "https://www.motphys.com/en", label: "Motphys", label_zh: "Motphys" },
  },
  {
    date: "2026-12-12",
    text: "Set 3 is out: 10,037 tasks from Dexify's human clips, rebuilt from five datasets.",
    text_zh: "Set 3 发布：10,037 个任务，来自 Dexify 的人手片段，从五个数据集重建。",
    link: { href: "#tasks", label: "Task sets", label_zh: "任务集" },
  },
  {
    date: "2026-12-06",
    text: "DexRetargetBench is public: fifty tasks from five human demonstration datasets, and the leaderboard is open for submissions.",
    text_zh: "DexRetargetBench 已公开：来自五个人类演示数据集的 50 个任务，排行榜开放提交。",
    link: { href: "#get-started", label: "Get started", label_zh: "开始使用" },
  },
];
