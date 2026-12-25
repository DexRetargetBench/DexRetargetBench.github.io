/* Bilingual copy for the dynamic parts of the page: every user-visible string that
 * main.js builds in JS lives here, in English and Chinese.
 *
 * Loaded after i18n.js and merged into its dictionary with I18N.add(). If i18n.js is
 * missing, a minimal shim is installed so the page still renders (in English) and
 * I18N.t() keeps working for main.js.
 *
 * Templates use {placeholders}; main.js fills them after I18N.t().
 */
(function () {
  const en = {
    /* Figures on a task set's tab: "v0.4 · 50 tasks · 13.4 min". */
    "stats.tasks": "{n} tasks",
    "stats.minutes": "{min} min",
    "stats.hours": "{h} h",
    "sets.docs": "Build and versions",

    /* Theme toggle. */
    "theme.toWhite": "Switch to white background",
    "theme.toBlack": "Switch to black background",

    /* Human / robot comparison carousel. */
    "compare.humanTitle": "Human demonstration",
    "compare.robotTitle": "Robot rollout",
    "compare.phHuman": "human demonstration · 1:1 video",
    "compare.phRobot": "robot rollout · 1:1 video",
    "compare.example": "Example {i} of {n}",
    "compare.showExample": "show example {i} of {n}",
    "compare.caption":
      "Left, the reference: human hands and object as recorded. " +
      "Right, a robot rollout of the same task in simulation, on the same clock.",
    "compare.playBoth": "Play both",
    "compare.pauseBoth": "Pause both",

    /* Scrub-bar valuetext, shared by the comparison stage and the task viewer. */
    "clock.of": "{a} of {b}",

    /* Leaderboard. */
    "board.method": "Method",
    "board.all": "All",
    "board.split.train": "Train",
    "board.split.test": "Test: unseen objects",
    "board.split.cases": "{n} cases",
    "lb.sets.aria": "Task set",
    "board.selfReported": " · self-reported",
    "board.sortBy": "Sort by {name}",
    "board.noValue": "No value for this set",
    "board.paper": "Paper",
    "board.code": "Code",
    "board.defsIntro": "{name}: {intro} ↑ higher is better, ↓ lower is better.",
    "board.note.seeds": "Mean ± s.d. over the {n} evaluation seeds; tasks weighted equally within a seed.",
    "board.note.sortedBy": "Sorted by {name}.",
    "board.note.sortedByTies": "Sorted by {name}; ties by AUC10-All.",
    "board.note.release": "Result release {release}",
    "board.note.frozen": ", frozen {date}",
    "board.note.releases": "Each entry is taken from its own frozen result release, named under Details.",
    "board.note.selfSim": "Self-reported results from a method's own simulator are not listed.",
    "board.note.selfReportedStar":
      "* Submitters report offline time from their build records. The bench does not re-run training.",
    "board.badge.self": "Self-evaluated",
    "board.badge.bench": "Bench-evaluated",
    "board.badge.reproduced": "Training-reproduced",
    "board.badge.selfTitle":
      "Run by the submitters{date}; the maintainers re-scored the submitted rollouts and checked the protocol",
    "board.badge.benchTitle":
      "The maintainers re-ran the submitted controller{date}, also on unpublished seeds",
    "board.badge.reproducedTitle":
      "The maintainers rebuilt the method from its code and re-ran it{date}; the authors accepted the comparison",
    "board.badge.date": " ({date})",
    "board.partial": "{n}/{total} cases · unranked",
    "board.partialTitle": "Not every case of the suite was evaluated, so the entry is not ranked.",
    "board.dataPrivate": "data not public",
    "board.dataPrivateTitle": "The maintainers checked the submitted rollouts; they are published with the work.",
    "board.details": "Details",
    "board.compareTitle": "Watch the methods' rollouts of each task side by side, with the human demonstration",
    "board.contributor": "Contributor",
    "board.contributorTitle": "Who integrated, trained and submitted the entry",
    "board.contributorAuthors": "Paper authors ({name})",
    "board.role.authors": "The method's authors: its official entry",
    "board.role.bench-team": "Integrated and trained by the bench maintainers",
    "board.role.community": "Integrated and trained by someone other than the method's authors",
    "board.allMetrics": "All metrics (+{n})",
    "board.allMetricsShown": "All metrics",
    "board.allMetricsTitle": "Show every metric of this group",
    "board.keyMetricsTitle": "Show only the key metrics",
    "board.cell.selfReported": "Reported by the submitters; the bench does not re-run training.",
    "board.cell.checkpoint": " Checkpoint hash matched for {v} of {c} cases.",
    "board.empty.pre": "No entries yet. Evaluate your method on {suite} and ",
    "board.empty.submit": "submit it",
    "board.empty.mid": " to be the first. ",
    "board.empty.guide": "Submission guide",
    "board.empty.questions": "Questions",
    "board.group.suite": "Suite {v}",
    "board.group.seeds": "seeds {a}–{b}",
    "board.group.seed": "seed {a}",
    "board.group.protocol": "protocol {id}",

    /* Metric tab names and intros. */
    "board.tabName.success": "Success",
    "board.tabName.tracking": "Object tracking",
    "board.tabName.hand": "Human hand fidelity",
    "board.tabName.action": "Action quality",
    "board.tabName.efficiency": "Efficiency",
    "board.tabIntro.success":
      "whether the task succeeded. SR-Mean and SR-Max also require the robot hands to stay near the human hand; " +
      "SR-Obj-Mean and SR-Obj-Max judge only the objects. Crashes and early terminations are failures.",
    "board.tabIntro.tracking":
      "how closely the objects follow the demonstration. Only AUC10-All counts every rollout. The other metrics " +
      "average successful rollouts only (SR-Obj-Max), so they leave out a method's failures: read them together " +
      "with its success rate.",
    "board.scope.all": "All rollouts, failures included.",
    "board.scope.success": "Successful rollouts only.",
    "board.tabIntro.hand":
      "how far the robot hand is from the demonstrated human hand, under the bench's fingertip and wrist " +
      "correspondence, over rollouts that ran the whole task, successful or not. Context only, not ranked: a " +
      "method may rightly move differently from the human hand.",
    "board.tabIntro.action": "how the robot moves and touches, over rollouts that ran the whole task, successful or not.",
    "board.tabIntro.efficiency": "the cost of turning demonstrations into robot actions.",

    /* Metric column names (by field). */
    "board.col.object_mean_success_rate_pct": "SR-Obj-Mean",
    "board.col.success_rate_pct": "SR-Obj-Max",
    "board.col.mean_success_rate_pct": "SR-Mean",
    "board.col.max_success_rate_pct": "SR-Max",
    "board.col.add_auc_10_all_pct": "AUC10-All",
    "board.col.add_auc_10_success_pct": "AUC10-SR",
    "board.col.human_fingertip_error_cm": "Fingertip vs human",
    "board.col.human_wrist_position_error_cm": "Wrist pos. vs human",
    "board.col.human_wrist_orientation_error_deg": "Wrist rot. vs human",
    "board.col.surface_position_error_cm": "Surface position",
    "board.col.surface_velocity_error_m_s": "Surface velocity",
    "board.col.object_orientation_error_deg": "Orientation",
    "board.col.articulation_joint_error_deg": "Articulation",
    "board.col.hand_keypoint_acceleration_m_s2": "Keypoint accel.",
    "board.col.hand_keypoint_jerk_m_s3": "Keypoint jerk",
    "board.col.wrist_translation_jerk_m_s3": "Wrist transl. jerk",
    "board.col.wrist_rotation_jerk_rad_s3": "Wrist rot. jerk",
    "board.col.finger_joint_jerk_rad_s3": "Finger jerk",
    "board.col.contact_chattering_rate_200ms": "CCR",
    "board.col.contact_force_fluctuation_per_s": "Force fluct.",
    "board.col.contact_coverage_pct": "Coverage",
    "board.col.grip_force_to_weight": "Grip force",
    "board.col.synthesis_time_ratio": "Offline time",
    "board.col.online_control_time_ratio": "Online control time",
    "board.def.online_control_time_ratio":
      "The server measures the wait from observation to command in one episode per case. " +
      "Total wait is divided by total executed task time. Both totals exclude the first control step of each episode. " +
      "Above 1 means the controller cannot keep up with real time on average.",
    "board.timing.coverage": "{n}/{total} cases timed",
    "board.timing.self": "Reported by the authors on their hardware.",
    "board.timing.bench": "Measured by the maintainers on their hardware.",
    "board.timing.cores": "{n} logical CPUs",
    "board.col.hardware": "Hardware",
    "board.col.training_seed": "Training seed",

    /* Metric definitions (by field). */
    "board.def.object_mean_success_rate_pct":
      "Share of rollouts in which every object's errors, each averaged over the task, stay within 2.5 cm (mean " +
      "distance of its surface points) and 15° in orientation and hinge angle. A brief excursion can pass.",
    "board.def.success_rate_pct":
      "Share of rollouts in which, at every frame, every object stays within 5 cm of its reference (mean distance " +
      "of its surface points) and within 30° in orientation and hinge angle.",
    "board.def.mean_success_rate_pct":
      "SR-Obj-Mean, and for each hand, averaged over the task: fingertips within 5 cm of the human fingertips, " +
      "wrist within 10 cm and 45° of the human wrist.",
    "board.def.max_success_rate_pct":
      "SR-Obj-Max, and for each hand at every frame: fingertips within 10 cm of the human fingertips (mean over " +
      "the five), wrist within 20 cm and 90° of the human wrist.",
    "board.def.human_fingertip_error_cm":
      "Mean distance of each robot fingertip from the corresponding human fingertip, over frames and fingertips; " +
      "hands weighted equally.",
    "board.def.human_wrist_position_error_cm": "Mean distance of the robot wrist from the human wrist; hands weighted equally.",
    "board.def.human_wrist_orientation_error_deg":
      "Mean rotation angle between the robot wrist and the human wrist; hands weighted equally.",
    "board.def.add_auc_10_all_pct":
      "How close the objects stay to their reference over the whole task: each frame scores " +
      "1 − d / 10 cm (at least 0), with d the mean surface-point distance; frames after a failure score 0. " +
      "100% is exact tracking.",
    "board.def.add_auc_10_success_pct": "The same score as AUC10-All, without the failed rollouts.",
    "board.def.surface_position_error_cm":
      "Mean distance of object surface points from their reference positions.",
    "board.def.surface_velocity_error_m_s":
      "Mean difference between surface-point velocities and their reference velocities.",
    "board.def.object_orientation_error_deg":
      "Mean rotation angle of each object part relative to its reference.",
    "board.def.articulation_joint_error_deg":
      "Mean hinge-angle error of articulated objects, on tasks with a moving object joint.",
    "board.def.hand_keypoint_acceleration_m_s2": "RMS acceleration of points along the wrist and fingers.",
    "board.def.hand_keypoint_jerk_m_s3": "RMS jerk of the same points.",
    "board.def.wrist_translation_jerk_m_s3": "RMS jerk of the wrist position.",
    "board.def.wrist_rotation_jerk_rad_s3": "RMS jerk of the wrist rotation.",
    "board.def.finger_joint_jerk_rad_s3": "RMS jerk of the finger joint angles.",
    "board.def.contact_chattering_rate_200ms":
      "Contact chattering rate: brief touches and brief losses of contact (33–200 ms) between a finger and the " +
      "object, per finger and second.",
    "board.def.contact_force_fluctuation_per_s":
      "How fast a loaded finger's contact force changes, relative to its mean force. " +
      "Squeezing harder lowers it even if the force varies just as much, so read it with Grip force.",
    "board.def.contact_coverage_pct":
      "Context, not ranked: share of the task with a finger on the object. Read CCR with it.",
    "board.def.grip_force_to_weight":
      "Summed finger force while in contact, over the object's weight; lower is a gentler grip. " +
      "A high grip force lowers Force fluct., so read the two together.",
    "board.def.synthesis_time_ratio":
      "Wall-clock time to build the method's controllers (preparation and training) per second of demonstration. " +
      "Reported by the submitters in their build records, also for bench-evaluated entries: the bench does not " +
      "re-run training.",
    "board.def.hardware":
      "What the build ran on, as the submitters state it; otherwise the GPUs their build records name.",
    "board.def.training_seed": "Seed of the build.",

    /* Task gallery. */
    "gallery.allTasks": "{n} tasks",
    "gallery.someOf": "{n} of {all}",
    "gallery.someOfTasks": "{n} of {all} tasks",
    "gallery.examplesOf": "{n} examples of {all} tasks",
    "gallery.noAttr": "No attribute",

    /* Task viewer. */
    "viewer.play": "Play",
    "viewer.pause": "Pause",
    "viewer.tracing": "Path tracing · {n} samples",
    "viewer.dragScroll": "Drag to rotate · scroll to zoom",
    "viewer.dragPinch": "Drag to rotate · pinch to zoom",
    "viewer.phVideo": "human demonstration · {dur}",
    "viewer.source.aria": "Shown",
    "viewer.source.demo": "Human demonstration",
    "viewer.references": "References",
    "viewer.referencesTitle": "Show the demonstration's hands and objects as translucent references",
    "viewer.rollout.seed": "{method}, seed {seed}: the median of {n} evaluation seeds by AUC10-All ({auc})",
    "viewer.rollout.ended": "stopped at {time} s: {reason}",
    "viewer.rollout.noFrames": "no frame recorded: {reason}",
    "viewer.rollout.hosted": "Rollout videos and 3D data are hosted on Hugging Face",
    "viewer.rollout.unreachable": "This rollout is hosted on Hugging Face, which cannot be reached from this network.",
    "viewer.rollout.link": "Its files",
    "viewer.rollout.noVideo": "This seed ended before its first frame ({reason}), so there is nothing to show.",
    "viewer.rollout.reason.object_deviation": "an object moved too far from its reference",
    "viewer.rollout.reason.initial_collision": "the initial pose was rejected",
    "viewer.compare.aria": "Shown side by side",
    "viewer.compare.max": "Up to {n} at once",
    "viewer.compare.note": "Each method shows the evaluation seed with the median AUC10-All on this task. Rollout videos are hosted on Hugging Face.",
    "viewer.compare.stats": "seed {seed} · AUC10 {auc}",
    "viewer.compare.open3d": "3D",
    "viewer.compare.open3dTitle": "Open this one in 3D",
    "viewer.compare.loading": "Loading…",
    "viewer.pickEmpty": "No task matches",
    "viewer.pickMark": "{method}: SR-Mean {sr} · AUC10 {auc}",
    "viewer.pickNoFrames": "{method}: no frame recorded",

    /* Footer source list. */
    "footer.and": " and ",
    "footer.comma": ", ",

    /* Placeholder links. */
    "misc.linkTodo": "Link to be added",
  };

  const zh = {
    /* 画廊简介下方的任务统计行："每条 2.8–29.6 秒，共 13.4 min"。 */
    "stats.tasks": "{n} 个任务",
    "stats.minutes": "{min} 分钟",
    "stats.hours": "{h} 小时",
    "sets.docs": "构建与版本",

    /* 主题切换。 */
    "theme.toWhite": "切换为白色背景",
    "theme.toBlack": "切换为黑色背景",

    /* 顶部人/机器人对比轮播。 */
    "compare.humanTitle": "人类演示",
    "compare.robotTitle": "机器人推演",
    "compare.phHuman": "人类演示 · 1:1 视频",
    "compare.phRobot": "机器人推演 · 1:1 视频",
    "compare.example": "第 {i} 个示例，共 {n} 个",
    "compare.showExample": "查看第 {i} 个示例（共 {n} 个）",
    "compare.caption":
      "左侧为参考：原始记录的人类手部与物体。右侧为同一任务在仿真中的机器人推演，时间轴一致。",
    "compare.playBoth": "同时播放",
    "compare.pauseBoth": "同时暂停",

    /* 对比区与查看器共用的进度条 valuetext。 */
    "clock.of": "{a}，共 {b}",

    /* 排行榜。 */
    "board.method": "方法",
    "board.all": "全部",
    "board.split.train": "训练集",
    "board.split.test": "测试集：未见过的物体",
    "board.split.cases": "{n} 个案例",
    "lb.sets.aria": "任务集",
    "board.selfReported": " · 自报",
    "board.sortBy": "按 {name} 排序",
    "board.noValue": "该集合无数据",
    "board.paper": "论文",
    "board.code": "代码",
    "board.defsIntro": "{name}：{intro} ↑ 数值越高越好，↓ 数值越低越好。",
    "board.note.seeds": "对 {n} 个评测种子取均值 ± 标准差；同一批内各任务等权。",
    "board.note.sortedBy": "按 {name} 排序。",
    "board.note.sortedByTies": "按 {name} 排序；相同时比较 AUC10-All。",
    "board.note.release": "结果版本 {release}",
    "board.note.frozen": "，冻结于 {date}",
    "board.note.releases": "每个条目取自各自冻结的结果版本，见“详情”。",
    "board.note.selfSim": "来自方法自有仿真器的自报结果不予收录。",
    "board.note.selfReportedStar": "* 离线时间由提交者根据构建记录自报，基准不重新运行训练。",
    "board.badge.self": "自评",
    "board.badge.bench": "基准复评",
    "board.badge.reproduced": "训练复现",
    "board.badge.selfTitle": "由提交者运行{date}；维护者已用提交的 rollout 重新计分并核对协议",
    "board.badge.benchTitle": "由维护者重跑提交的控制器{date}，包括未公开的种子",
    "board.badge.reproducedTitle": "由维护者按方法代码重新构建并重跑{date}；作者已认可对比结果",
    "board.badge.date": "（{date}）",
    "board.partial": "{n}/{total} 个案例 · 不参与排名",
    "board.partialTitle": "未评估套件的全部案例，因此该条目不参与排名。",
    "board.dataPrivate": "数据未公开",
    "board.dataPrivateTitle": "维护者已核验提交的 rollout；数据将随工作一同公开。",
    "board.details": "详情",
    "board.compareTitle": "逐个任务并排观看各方法的 rollout 和人类演示",
    "board.contributor": "贡献者",
    "board.contributorTitle": "接入、训练并提交该条目的人",
    "board.contributorAuthors": "论文原作者（{name}）",
    "board.role.authors": "方法作者：该方法的官方条目",
    "board.role.bench-team": "由基准维护者接入并训练",
    "board.role.community": "由方法作者以外的人接入并训练",
    "board.allMetrics": "全部指标（+{n}）",
    "board.allMetricsShown": "全部指标",
    "board.allMetricsTitle": "显示该组的全部指标",
    "board.keyMetricsTitle": "只显示核心指标",
    "board.cell.selfReported": "由提交者自报；基准不重新运行训练。",
    "board.cell.checkpoint": "其中 {c} 个案例中 {v} 个的检查点哈希校验一致。",
    "board.empty.pre": "尚无条目。在 {suite} 上评测你的方法并",
    "board.empty.submit": "提交",
    "board.empty.mid": "，即可成为第一个。",
    "board.empty.guide": "提交指南",
    "board.empty.questions": "问题咨询",
    "board.group.suite": "套件 {v}",
    "board.group.seeds": "种子 {a}–{b}",
    "board.group.seed": "种子 {a}",
    "board.group.protocol": "协议 {id}",

    /* 指标分组名称与简介。 */
    "board.tabName.success": "成功率",
    "board.tabName.tracking": "物体跟踪",
    "board.tabName.hand": "人手相似度",
    "board.tabName.action": "动作质量",
    "board.tabName.efficiency": "效率",
    "board.tabIntro.success":
      "衡量任务是否成功。SR-Mean 与 SR-Max 还要求机器人手保持在人手附近；SR-Obj-Mean 与 SR-Obj-Max 只评判物体。崩溃与提前终止计为失败。",
    "board.tabIntro.tracking":
      "衡量物体对演示的跟随程度。只有 AUC10-All 统计全部推演；其余指标只在成功（SR-Obj-Max）的推演上取平均，不反映失败的情况，请结合成功率一起看。",
    "board.scope.all": "统计全部推演，包括失败的。",
    "board.scope.success": "仅统计成功的推演。",
    "board.tabIntro.hand":
      "按基准规定的指尖与手腕对应关系，衡量机器人手与演示人手的距离，在跑完整个任务的推演上计算，无论成功与否。" +
      "仅作参考、不参与排名：方法可以合理地采用与人手不同的动作。",
    "board.tabIntro.action": "衡量无论成功与否、跑完整个任务的推演中机器人的运动与接触表现。",
    "board.tabIntro.efficiency": "衡量将演示转化为机器人动作的成本。",

    /* 指标列名（按 field）。 */
    "board.col.object_mean_success_rate_pct": "SR-Obj-Mean",
    "board.col.success_rate_pct": "SR-Obj-Max",
    "board.col.mean_success_rate_pct": "SR-Mean",
    "board.col.max_success_rate_pct": "SR-Max",
    "board.col.add_auc_10_all_pct": "AUC10-All",
    "board.col.add_auc_10_success_pct": "AUC10-SR",
    "board.col.human_fingertip_error_cm": "指尖–人手",
    "board.col.human_wrist_position_error_cm": "手腕位置–人手",
    "board.col.human_wrist_orientation_error_deg": "手腕朝向–人手",
    "board.col.surface_position_error_cm": "表面位置",
    "board.col.surface_velocity_error_m_s": "表面速度",
    "board.col.object_orientation_error_deg": "朝向",
    "board.col.articulation_joint_error_deg": "关节角",
    "board.col.hand_keypoint_acceleration_m_s2": "关键点加速度",
    "board.col.hand_keypoint_jerk_m_s3": "关键点加加速度",
    "board.col.wrist_translation_jerk_m_s3": "手腕平移加加速度",
    "board.col.wrist_rotation_jerk_rad_s3": "手腕旋转加加速度",
    "board.col.finger_joint_jerk_rad_s3": "手指加加速度",
    "board.col.contact_chattering_rate_200ms": "CCR",
    "board.col.contact_force_fluctuation_per_s": "接触力波动",
    "board.col.contact_coverage_pct": "接触覆盖率",
    "board.col.grip_force_to_weight": "握持力",
    "board.col.synthesis_time_ratio": "离线时间",
    "board.col.online_control_time_ratio": "在线控制时间",
    "board.def.online_control_time_ratio":
      "每个案例单独运行一个回合，服务器测量从发出观测到收到下一条命令的等待时间。总等待时间除以实际执行的任务总时长，两者都扣除每个回合的第一步。大于 1 表示平均跟不上实时。",
    "board.timing.coverage": "已计时 {n}/{total} 个案例",
    "board.timing.self": "由作者在自己的机器上测量并自报。",
    "board.timing.bench": "由维护者在复评机器上测量。",
    "board.timing.cores": "{n} 个逻辑核",
    "board.col.hardware": "硬件",
    "board.col.training_seed": "训练种子",

    /* 指标定义（按 field）。 */
    "board.def.object_mean_success_rate_pct":
      "每个物体的各项误差按整个任务取平均后，表面点平均距离在 2.5 cm 以内、朝向与铰链角误差在 15° 以内的推演" +
      "所占的比例。短暂偏离也可能通过。",
    "board.def.success_rate_pct":
      "在每一帧，每个物体与其参考位姿的表面点平均距离均在 5 cm 以内、朝向与铰链角误差均在 30° 以内的推演所占的比例。",
    "board.def.mean_success_rate_pct":
      "满足 SR-Obj-Mean，且每只手按整个任务取平均：指尖距人手指尖 5 cm 以内，手腕距人手手腕 10 cm、45° 以内。",
    "board.def.max_success_rate_pct":
      "满足 SR-Obj-Max，且每只手在每一帧：指尖（五指平均）距人手指尖 10 cm 以内，手腕距人手手腕 20 cm、90° 以内。",
    "board.def.human_fingertip_error_cm": "机器人每个指尖到对应人手指尖的距离，按帧与指尖取平均；双手等权。",
    "board.def.human_wrist_position_error_cm": "机器人手腕到人手手腕的距离均值；双手等权。",
    "board.def.human_wrist_orientation_error_deg": "机器人手腕与人手手腕之间旋转角的均值；双手等权。",
    "board.def.add_auc_10_all_pct":
      "物体在整个任务期间与参考位姿的接近程度：每一帧得分 1 − d / 10 cm（下限为 0），d 为" +
      "表面点平均距离；失败之后的帧记 0 分。100% 表示完全精确的跟踪。",
    "board.def.add_auc_10_success_pct": "算法与 AUC10-All 相同，但不含失败的推演。",
    "board.def.surface_position_error_cm": "物体表面点到其参考位置的距离均值。",
    "board.def.surface_velocity_error_m_s": "表面点速度与其参考速度之差的均值。",
    "board.def.object_orientation_error_deg": "每个物体部件相对其参考朝向的旋转角均值。",
    "board.def.articulation_joint_error_deg": "含运动关节物体任务的铰链角误差均值。",
    "board.def.hand_keypoint_acceleration_m_s2": "手腕与手指各点的加速度均方根。",
    "board.def.hand_keypoint_jerk_m_s3": "同一些点的 jerk（加加速度）均方根。",
    "board.def.wrist_translation_jerk_m_s3": "手腕位置的 jerk（加加速度）均方根。",
    "board.def.wrist_rotation_jerk_rad_s3": "手腕旋转的 jerk（加加速度）均方根。",
    "board.def.finger_joint_jerk_rad_s3": "手指关节角的 jerk（加加速度）均方根。",
    "board.def.contact_chattering_rate_200ms":
      "接触抖动率：手指与物体之间短暂接触与短暂脱离接触（33–200 ms）的频次，按每手指每秒计。",
    "board.def.contact_force_fluctuation_per_s":
      "承载手指的接触力相对其均值的变化速率。即使力的变化幅度相同，握得越紧该值也越低，因此需结合握持力一并解读。",
    "board.def.contact_coverage_pct": "背景指标，不参与排名：任务期间手指接触物体的时长占比。建议与 CCR 一并解读。",
    "board.def.grip_force_to_weight": "接触期间手指合力与物体重量之比，越低表示抓握越轻。握持力大会使接触力波动偏低，因此两者需一并解读。",
    "board.def.synthesis_time_ratio":
      "构建该方法控制器（准备与训练）的墙钟时间，按每秒演示计。由提交者在构建记录中自报，基准复评的" +
      "条目同样如此：基准不重新运行训练。",
    "board.def.hardware": "构建运行的硬件，以提交者所述为准；否则取其构建记录中列出的 GPU。",
    "board.def.training_seed": "构建所用的种子。",

    /* 任务画廊。 */
    "gallery.allTasks": "{n} 个任务",
    "gallery.someOf": "{all} 个中的 {n} 个",
    "gallery.someOfTasks": "共 {all} 个任务，显示 {n} 个",
    "gallery.examplesOf": "共 {all} 个任务，展示 {n} 个示例",
    "gallery.noAttr": "无属性标记",

    /* 任务查看器。 */
    "viewer.play": "播放",
    "viewer.pause": "暂停",
    "viewer.tracing": "路径追踪 · {n} 个采样",
    "viewer.dragScroll": "拖动旋转 · 滚轮缩放",
    "viewer.dragPinch": "拖动旋转 · 双指缩放",
    "viewer.phVideo": "人类演示 · {dur}",
    "viewer.source.aria": "显示内容",
    "viewer.source.demo": "人类演示",
    "viewer.references": "参考",
    "viewer.referencesTitle": "以半透明显示演示中的人手和物体作为参考",
    "viewer.rollout.seed": "{method}，seed {seed}：{n} 个评测 seed 中 AUC10-All 的中位数（{auc}）",
    "viewer.rollout.ended": "在 {time} 秒终止：{reason}",
    "viewer.rollout.noFrames": "没有记录到任何帧：{reason}",
    "viewer.rollout.hosted": "rollout 视频和 3D 数据存放在 Hugging Face",
    "viewer.rollout.unreachable": "这段 rollout 存放在 Hugging Face，当前网络无法访问 huggingface.co。",
    "viewer.rollout.link": "文件地址",
    "viewer.rollout.noVideo": "这个 seed 在第一帧之前就结束了（{reason}），没有可显示的内容。",
    "viewer.rollout.reason.object_deviation": "物体偏离参考过远",
    "viewer.rollout.reason.initial_collision": "初始姿态被拒绝",
    "viewer.compare.aria": "并排显示的内容",
    "viewer.compare.max": "最多同时显示 {n} 个",
    "viewer.compare.note": "每个方法显示的是在这个任务上 AUC10-All 取中位数的评测 seed。rollout 视频存放在 Hugging Face。",
    "viewer.compare.stats": "seed {seed} · AUC10 {auc}",
    "viewer.compare.open3d": "3D",
    "viewer.compare.open3dTitle": "在 3D 中查看",
    "viewer.compare.loading": "加载中…",
    "viewer.pickEmpty": "没有匹配的任务",
    "viewer.pickMark": "{method}：SR-Mean {sr} · AUC10 {auc}",
    "viewer.pickNoFrames": "{method}：没有记录到任何帧",

    /* 页脚数据集列表。 */
    "footer.and": " 和 ",
    "footer.comma": "、",

    /* 占位链接。 */
    "misc.linkTodo": "链接待补充",
  };

  if (window.I18N && typeof window.I18N.add === "function") {
    window.I18N.add({ en, zh });
    return;
  }

  /* i18n.js missing: install a minimal shim so the page still renders in English. */
  window.I18N = {
    dict: { en: { ...en }, zh: { ...zh } },
    lang: "en",
    t(key) {
      return this.dict[this.lang]?.[key] ?? this.dict.en[key] ?? key;
    },
    add({ en: e, zh: z }) {
      Object.assign(this.dict.en, e);
      Object.assign(this.dict.zh, z);
    },
    setLang(lang) {
      if (lang === this.lang) return;
      this.lang = lang;
      document.dispatchEvent(new Event("drb:lang"));
    },
    toggle() {
      this.setLang(this.lang === "en" ? "zh" : "en");
    },
  };
})();
