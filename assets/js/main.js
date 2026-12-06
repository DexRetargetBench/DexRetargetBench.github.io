(() => {
  "use strict";

  const D = window.DRB;
  const $ = (sel) => document.querySelector(sel);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = matchMedia("(hover: hover)").matches;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value == null) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key in node && !key.startsWith("aria")) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  }

  const tasks = D.datasets.flatMap((ds) =>
    ds.tasks.map(([id, flags, duration]) => ({ id, flags, duration, ds }))
  );
  const taskOf = (ds, id) => tasks.find((t) => t.ds === ds && t.id === id);

  // OakInk2 ids are 70+ characters; keep the parts that tell sequences apart.
  function shortId(task) {
    if (task.ds.key !== "oakink2") return task.id;
    const m = task.id.match(/^(scene_\d+)__.*?seq__([0-9a-f]{8}).*__(st\d+)$/);
    return m ? `${m[1]} · ${m[2]} · ${m[3]}` : task.id;
  }

  const seconds = (s) => `${s.toFixed(1)} s`;

  /* ---------- Task figures, counted from tasks.js ---------- */

  const totalSeconds = tasks.reduce((sum, t) => sum + t.duration, 0);
  const minutes = `${(totalSeconds / 60).toFixed(1)} min`;
  {
    const durations = tasks.map((t) => t.duration);
    const range = `${Math.min(...durations).toFixed(1)}–${Math.max(...durations).toFixed(1)} s each`;
    $("#task-stats").textContent = `${range}, ${minutes} in total`;
  }

  function mediaUrl(kind, task, ext) {
    return `${D.media.base}/${kind}/${task.ds.key}/${encodeURIComponent(task.id)}.${ext}`;
  }

  function mark(key, on = true) {
    return el("span", { class: on ? "mark" : "mark off", "data-attr": key });
  }

  function tags(task) {
    return D.attributes
      .filter((a) => task.flags.includes(a.key))
      .map((a) => el("span", { class: "tag" }, mark(a.key), a.name));
  }

  /* Put a video in a frame, or a labelled placeholder while the file does not exist yet. */
  function fillFrame(frame, kind, task, label, videoProps = {}) {
    frame.replaceChildren();
    const have = D.media[kind];
    const ready = Array.isArray(have) ? have.includes(`${task.ds.key}/${task.id}`) : Boolean(have);
    frame.classList.toggle("ph", !ready);
    if (!ready) {
      if (label) frame.append(el("span", { class: "ph-label", text: label }));
      return null;
    }
    const video = el("video", {
      src: mediaUrl(kind, task, "mp4"),
      poster: mediaUrl(kind, task, "jpg"),
      muted: true,
      loop: true,
      playsInline: true,
      preload: "none",
      ...videoProps,
    });
    frame.append(video);
    return video;
  }

  /* A clip with a scrub bar is fetched whole and played from memory: it can then jump anywhere at
     once, also on hosts that do not serve byte ranges (python3 -m http.server), where a streamed
     video cannot seek at all. The frame holds the address in data-src until loadWhole fetches it. */
  function fillFrameWhole(frame, kind, task, label, videoProps = {}) {
    const video = fillFrame(frame, kind, task, label, { ...videoProps, src: null });
    if (video) video.dataset.src = mediaUrl(kind, task, "mp4");
    return video;
  }

  function loadWhole(video) {
    const url = video.dataset.src;
    if (!url) return;
    delete video.dataset.src;
    fetch(url)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(response.statusText))))
      .then((blob) => (video.src = URL.createObjectURL(blob)))
      .catch(() => (video.src = url)); // opened from disk, where fetch is refused: play the file directly
  }

  /* ---------- Theme ---------- */

  const themeButton = $("#theme-toggle");

  function labelThemeButton() {
    const dark = document.documentElement.dataset.theme === "dark";
    themeButton.setAttribute("aria-label", `Switch to ${dark ? "white" : "black"} background`);
  }

  themeButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("drb-theme", next);
    } catch (e) {
      /* private mode: the choice lasts for this page view only */
    }
    labelThemeButton();
  });
  labelThemeButton();

  /* ---------- Human / robot comparison ---------- */

  const stage = {
    carousel: $("#compare-carousel"),
    slides: $("#compare-slides"),
    pager: $("#compare-pager"),
    caption: $("#compare-caption"),
    play: $("#compare-play"),
    scrub: $("#compare-scrub"),
    clock: $("#compare-clock"),
    items: [],
    current: null,
    animations: [],
    videos: [],
    task: null,
    time: 0,
    playing: false,
    visible: true,
  };

  // Both panes share one clock. With videos the human one leads and the robot one is
  // held to it; without them a timer over the reference duration keeps the controls live.
  const stageDuration = () => {
    const lead = stage.videos[0];
    return lead && Number.isFinite(lead.duration) && lead.duration > 0 ? lead.duration : stage.task.duration;
  };

  function paintClock() {
    const duration = stageDuration();
    const fraction = duration ? Math.min(stage.time / duration, 1) : 0;
    stage.scrub.value = Math.round(fraction * 1000);
    stage.scrub.style.setProperty("--p", `${fraction * 100}%`);
    stage.scrub.setAttribute("aria-valuetext", `${seconds(stage.time)} of ${seconds(duration)}`);
    stage.clock.textContent = `${stage.time.toFixed(1).padStart(4, "0")} / ${seconds(duration)}`;
  }

  function setPlaying(playing) {
    stage.playing = playing;
    stage.play.setAttribute("aria-pressed", String(playing));
    stage.play.setAttribute("aria-label", playing ? "Pause both" : "Play both");
  }

  function seek(time) {
    stage.time = time;
    for (const video of stage.videos) video.currentTime = time;
    paintClock();
  }

  function run(video, on) {
    if (!on) {
      if (!video.paused) video.pause();
    } else if (video.paused || video.ended) {
      video.play().catch(() => {});
    }
  }

  // The two clips show the same instants frame for frame, so they are played as one: they start
  // only when both can, wrap together, and stop on the same frame. While they run, the follower's
  // speed is trimmed to stay within a fraction of a frame of the lead.
  const FRAME = 1 / 30;
  function runPair(lead, follower, on) {
    const pair = [lead, follower];
    if (pair.some((video) => video.ended)) for (const video of pair) video.currentTime = 0;
    const settled = pair.every((video) => video.readyState >= 3 && !video.seeking);
    // A clip with no data yet is still asked to play: that starts its download, and it cannot
    // advance until it has frames. The one that is ready waits for it.
    for (const video of pair) run(video, on && (settled || video.readyState < 3));
    const drift = follower.currentTime - lead.currentTime;
    if (on && settled) {
      if (Math.abs(drift) > 8 * FRAME) follower.currentTime = lead.currentTime;
      else follower.playbackRate = Math.abs(drift) < FRAME / 8 ? 1 : Math.min(1.25, Math.max(0.8, 1 - 3 * drift));
    } else if (!pair.some((video) => video.seeking) && Math.abs(drift) > 1e-3) {
      follower.currentTime = lead.currentTime;
    }
  }

  let lastFrame = performance.now();
  function tick(now) {
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;
    const [lead, follower] = stage.videos;
    const on = stage.playing && stage.visible;
    if (follower) runPair(lead, follower, on);
    else if (lead) run(lead, on);
    if (lead) stage.time = lead.currentTime;
    else if (on) stage.time = (stage.time + dt) % stage.task.duration;
    if (lead || stage.playing) paintClock();
    requestAnimationFrame(tick);
  }

  // One slide per compared task: human on the left, robot on the right. Until a pair plays, each
  // pane shows its clip's first frame, so the two start from the same moment and view.
  const SLIDE_GAP = 16;

  function buildSlide(task, index, count) {
    const human = el("div", { class: "frame" });
    const robot = el("div", { class: "frame" });
    const pane = (frame, title, note) =>
      el(
        "figure",
        { class: "pane" },
        frame,
        el("figcaption", {}, el("span", { class: "pane-tag", text: title }), el("span", { text: note }))
      );
    const node = el(
      "div",
      { class: "pair slide", role: "group", "aria-roledescription": "slide", "aria-label": `Example ${index + 1} of ${count}` },
      pane(human, "Human demonstration", "reference"),
      pane(robot, "Robot rollout", `${D.robot} · simulated`)
    );
    const clip = (frame, kind, label) =>
      fillFrameWhole(frame, kind, task, label, { poster: mediaUrl(kind, task, "start.jpg") });
    const videos = [
      clip(human, "human", "human demonstration · 16:9 video"),
      clip(robot, "robot", "robot rollout · 16:9 video"),
    ].filter(Boolean);
    // A pair wraps as one (runPair), so neither clip loops on its own.
    if (videos.length === 2) for (const video of videos) video.loop = false;
    const dot = el("button", { class: "dot", type: "button", "aria-label": `Example ${index + 1} of ${count}` });
    dot.addEventListener("click", () => showExample(index));
    return { task, node, videos, dot };
  }

  // direction: 1 brings the new slide in from the right, -1 from the left, 0 swaps without motion.
  function showExample(index, direction) {
    const count = stage.items.length;
    const next = stage.items[(index + count) % count];
    const previous = stage.current;
    if (next === previous) return;
    if (direction === undefined) {
      direction = previous ? Math.sign(stage.items.indexOf(next) - stage.items.indexOf(previous)) : 0;
    }

    for (const animation of stage.animations) animation.cancel();
    stage.animations = [];
    if (previous) for (const video of previous.videos) video.pause();
    for (const item of stage.items) {
      item.node.classList.remove("is-leaving");
      item.node.classList.toggle("is-current", item === next);
      item.node.inert = item !== next;
      item.dot.setAttribute("aria-current", String(item === next));
    }

    if (previous && direction && !reducedMotion) {
      const offset = (sign) => `translateX(calc(${sign * 100}% + ${sign * SLIDE_GAP}px))`;
      const timing = { duration: 460, easing: "cubic-bezier(0.22, 0.7, 0.2, 1)" };
      previous.node.classList.add("is-leaving");
      const leave = previous.node.animate([{ transform: "none" }, { transform: offset(-direction) }], timing);
      const enter = next.node.animate([{ transform: offset(direction) }, { transform: "none" }], timing);
      leave.onfinish = () => previous.node.classList.remove("is-leaving");
      stage.animations = [leave, enter];
    }

    stage.current = next;
    stage.videos = next.videos;
    stage.task = next.task;
    stage.time = 0;
    for (const video of next.videos) {
      loadWhole(video);
      video.currentTime = 0;
    }
    stage.caption.replaceChildren(
      "Left, the reference: human hands and object as recorded. " +
        "Right, a robot rollout of the same task in simulation, on the same clock.",
      el("span", { class: "marks" }, ...tags(next.task))
    );

    // Real footage autoplays; the placeholder clock keeps whatever state it was in.
    setPlaying(stage.playing || (next.videos.length > 0 && !reducedMotion));
    paintClock();
  }

  const stepExample = (direction) => showExample(stage.items.indexOf(stage.current) + direction, direction);

  const compared = D.comparison.map(([key, id]) => taskOf(D.datasets.find((ds) => ds.key === key), id));
  stage.items = compared.map((task, index) => buildSlide(task, index, compared.length));
  stage.slides.append(...stage.items.map((item) => item.node));
  stage.pager.append(...stage.items.map((item) => item.dot));

  $("#compare-prev").addEventListener("click", () => stepExample(-1));
  $("#compare-next").addEventListener("click", () => stepExample(1));
  stage.carousel.addEventListener("keydown", (event) => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    stepExample(direction);
  });

  // Touch: a mostly horizontal drag of 40px or more turns the page.
  let swipeStart = null;
  stage.slides.addEventListener("pointerdown", (event) => {
    swipeStart = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
  });
  stage.slides.addEventListener("pointercancel", () => (swipeStart = null));
  stage.slides.addEventListener("pointerup", (event) => {
    if (!swipeStart) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) stepExample(dx < 0 ? 1 : -1);
  });

  stage.play.addEventListener("click", () => setPlaying(!stage.playing));
  stage.scrub.addEventListener("input", () => seek((stage.scrub.value / 1000) * stageDuration()));

  new IntersectionObserver(([entry]) => {
    stage.visible = entry.isIntersecting;
  }).observe(stage.slides);

  showExample(0);
  requestAnimationFrame(tick);

  /* ---------- Leaderboard ---------- */

  // Columns per metric group. field matches the bench's summary fields (reporting.METRIC_GROUPS);
  // better is "up" or "down"; a context metric has no direction and is not sortable.
  const BOARD_TABS = [
    {
      key: "tracking",
      name: "Tracking accuracy",
      intro: "whether the objects follow the demonstration.",
      columns: [
        { field: "success_rate_pct", name: "SR", unit: "%", better: "up", digits: 1,
          def: "Success rate: share of rollouts in which, at every frame, every object stays within 5 cm of its reference (mean distance of its surface points) and within 30° in orientation and hinge angle. Crashes and early terminations are failures." },
        { field: "add_auc_10_all_pct", name: "AUC10-All", unit: "%", better: "up", digits: 1,
          def: "How close the objects stay to their reference over the whole task, over all rollouts: each frame scores 1 − d / 10 cm (at least 0), with d the mean surface-point distance; frames after a failure score 0. 100% is exact tracking." },
        { field: "add_auc_10_success_pct", name: "AUC10-SR", unit: "%", better: "up", digits: 1,
          def: "AUC10 over successful rollouts only." },
        { field: "surface_position_error_cm", name: "Surface position", unit: "cm", better: "down", digits: 2,
          def: "Mean distance of object surface points from their reference positions; successful rollouts." },
        { field: "surface_velocity_error_m_s", name: "Surface velocity", unit: "m/s", better: "down", digits: 3,
          def: "Mean difference between surface-point velocities and their reference velocities; successful rollouts." },
        { field: "object_orientation_error_deg", name: "Orientation", unit: "°", better: "down", digits: 1,
          def: "Mean rotation angle of each object part relative to its reference; successful rollouts." },
        { field: "articulation_joint_error_deg", name: "Articulation", unit: "°", better: "down", digits: 1,
          def: "Mean hinge-angle error of articulated objects; successful rollouts of tasks with a moving object joint." },
      ],
    },
    {
      key: "action",
      name: "Action quality",
      intro: "how the robot moves and touches, over rollouts that ran the whole task, successful or not.",
      columns: [
        { field: "hand_keypoint_acceleration_m_s2", name: "Keypoint accel.", unit: "m/s²", better: "down", digits: 2,
          def: "RMS acceleration of points along the wrist and fingers." },
        { field: "hand_keypoint_jerk_m_s3", name: "Keypoint jerk", unit: "m/s³", better: "down", digits: 1,
          def: "RMS jerk of the same points." },
        { field: "wrist_translation_jerk_m_s3", name: "Wrist transl. jerk", unit: "m/s³", better: "down", digits: 1,
          def: "RMS jerk of the wrist position." },
        { field: "wrist_rotation_jerk_rad_s3", name: "Wrist rot. jerk", unit: "rad/s³", better: "down", digits: 1,
          def: "RMS jerk of the wrist rotation." },
        { field: "finger_joint_jerk_rad_s3", name: "Finger jerk", unit: "rad/s³", better: "down", digits: 1,
          def: "RMS jerk of the finger joint angles." },
        { field: "contact_chattering_rate_200ms", name: "CCR", unit: "1/(finger·s)", better: "down", digits: 3,
          def: "Contact chattering rate: brief touches and brief losses of contact (33–200 ms) between a finger and the object, per finger and second." },
        { field: "contact_force_fluctuation_per_s", name: "Force fluct.", unit: "1/s", better: "down", digits: 2,
          def: "How fast a loaded finger's contact force changes, relative to its mean force." },
        { field: "contact_coverage_pct", name: "Coverage", unit: "%", digits: 1,
          def: "Context, not ranked: share of the task with a finger on the object. Read CCR with it." },
        { field: "grip_force_to_weight", name: "Grip force", unit: "× weight", digits: 2,
          def: "Context, not ranked: summed finger force while in contact, over the object's weight. Read force fluctuation with it." },
      ],
    },
    {
      key: "efficiency",
      name: "Efficiency",
      intro: "the cost of turning demonstrations into robot actions.",
      columns: [
        { field: "synthesis_time_ratio", name: "Processing time", unit: "× demo", better: "down", digits: 1,
          selfReported: true,
          def: "Wall-clock time to build the method's controllers (preparation and training) per second of demonstration. Reported by the authors in their build records, also for bench-evaluated entries: the bench does not re-run training." },
        { field: "hardware", name: "Hardware", text: true, def: "What the build ran on, as the authors state it; otherwise the GPUs their build records name." },
        { field: "training_seed", name: "Training seed", text: true, def: "Seed of the build." },
      ],
    },
  ];

  const L = window.DRB_LEADERBOARD;
  const SUBMIT_URL = "https://github.com/DexRetargetBench/h2r-bench/blob/main/docs/evaluation/leaderboard.md";
  const ISSUES_URL = "https://github.com/DexRetargetBench/h2r-bench/issues";
  const board = {
    table: $("#board"),
    group: L.groups[0],
    tab: BOARD_TABS[0],
    dataset: "all",
    sort: { field: "success_rate_pct", better: "up", desc: true },
  };
  const allColumns = BOARD_TABS.flatMap((tab) => tab.columns);

  function metricValue(entry, field) {
    if (field === "hardware") return entry.hardware ?? (entry.build?.gpus?.length ? entry.build.gpus.join(", ") : null);
    if (field === "training_seed") return entry[field] ?? null;
    return entry.results?.[board.dataset]?.[field] ?? null;
  }

  function sortedEntries() {
    const { field, desc } = board.sort;
    const mean = (entry) => metricValue(entry, field)?.mean;
    return [...board.group.entries].sort((a, b) => {
      const x = mean(a);
      const y = mean(b);
      if (x == null || y == null) return (x == null) - (y == null); // missing values last
      return desc ? y - x : x - y;
    });
  }

  function methodCell(entry) {
    const name = entry.links?.paper
      ? el("a", { href: entry.links.paper, rel: "noopener", text: entry.name })
      : el("span", { text: entry.name });
    const bench = entry.evaluated_by === "bench";
    const badge = el("span", {
      class: bench ? "badge" : "badge self",
      text: bench ? "Bench-evaluated" : "Self-evaluated",
      title: bench
        ? `Re-run by the maintainers with the submitted controller${entry.evaluated ? `, ${entry.evaluated}` : ""}`
        : `Run by the authors${entry.evaluated ? ` (${entry.evaluated})` : ""}; controller submitted, awaiting the bench re-run`,
    });
    const meta = el("div", { class: "method-meta" }, badge);
    if (entry.kind) meta.append(el("span", { text: entry.kind }));
    if (entry.links?.code) meta.append(el("a", { href: entry.links.code, rel: "noopener", text: "Code" }));
    return el("th", { scope: "row", class: "method" }, el("div", { class: "method-name" }, name), meta);
  }

  function valueCell(entry, column) {
    const value = metricValue(entry, column.field);
    if (column.text) return el("td", { class: "text", text: value == null ? "—" : String(value) });
    if (value?.mean == null) {
      return el("td", { class: "none", text: "—", title: value?.note || "No value for this set" });
    }
    const cell = el("td", {}, value.mean.toFixed(column.digits));
    if (value.sd != null) cell.append(el("span", { class: "sd", text: ` ± ${value.sd.toFixed(column.digits)}` }));
    if (!column.better) cell.classList.add("context");
    if (column.selfReported) {
      const b = entry.build;
      cell.append(el("span", { class: "self-reported", text: "*" }));
      cell.title = "Reported by the authors; the bench does not re-run training." +
        (b ? ` Checkpoint hash matched for ${b.n_checkpoint_verified} of ${b.n_cases} cases.` : "");
    }
    return cell;
  }

  function headCell(column) {
    const label = [
      el("span", { class: "col-name", text: column.name }),
      column.unit ? el("span", { class: "col-unit", text: column.unit + (column.selfReported ? " · self-reported" : "") }) : "",
    ];
    if (!column.better) {
      return el("th", { scope: "col", class: column.text ? "text" : "context", title: column.def || null }, ...label);
    }
    const active = board.sort.field === column.field;
    const button = el(
      "button",
      { type: "button", title: column.def || `Sort by ${column.name}` },
      ...label,
      el("span", { class: "col-dir", text: column.better === "up" ? "↑" : "↓", "aria-hidden": "true" })
    );
    button.addEventListener("click", () => {
      // First click puts the best values on top; a second click reverses.
      const desc = active ? !board.sort.desc : column.better === "up";
      board.sort = { field: column.field, better: column.better, desc };
      renderBoard();
    });
    const sortState = active ? (board.sort.desc ? "descending" : "ascending") : null;
    return el("th", { scope: "col", class: active ? "sorted" : null, "aria-sort": sortState }, button);
  }

  function renderBoard() {
    const columns = board.tab.columns;
    board.table.tHead.replaceChildren(
      el("tr", {}, el("th", { scope: "col", class: "method" }, "Method"), ...columns.map(headCell))
    );
    const entries = sortedEntries();
    const rows = entries.map((entry) =>
      el("tr", {}, methodCell(entry), ...columns.map((column) => valueCell(entry, column)))
    );
    if (!rows.length) {
      rows.push(
        el(
          "tr",
          { class: "board-empty" },
          el(
            "td",
            { colSpan: columns.length + 1 },
            el(
              "div",
              { class: "board-empty-msg" },
            `No entries yet. Evaluate your method on suite ${board.group.suite} and `,
            el("a", { href: "#get-started", text: "submit it" }),
            " to be the first. ",
            el("a", { href: SUBMIT_URL, rel: "noopener", text: "Submission guide" }),
            " · ",
            el("a", { href: ISSUES_URL, rel: "noopener", text: "Questions" })
            )
          )
        )
      );
    }
    board.table.tBodies[0].replaceChildren(...rows);

    const g = board.group;
    const sortColumn = allColumns.find((c) => c.field === board.sort.field);
    const note = [
      `Mean ± s.d. over the ${g.seeds.length} evaluation seeds; tasks weighted equally within a seed.`,
      `Sorted by ${sortColumn.name}.`,
      g.release ? `Result release ${g.release}${g.frozen ? `, frozen ${g.frozen}` : ""}.` : "",
      "Self-reported results from a method's own simulator are not listed.",
    ];
    $("#board-note").textContent = note.filter(Boolean).join(" ");
    renderDefs();
  }

  function renderDefs() {
    const tab = board.tab;
    $("#board-defs-intro").textContent = `${tab.name}: ${tab.intro} ↑ higher is better, ↓ lower is better.`;
    $("#board-defs").replaceChildren(
      ...tab.columns.flatMap((column) => {
        const dir = column.better ? (column.better === "up" ? " ↑" : " ↓") : "";
        return [
          el("dt", {}, column.name + dir, column.unit ? el("span", { class: "col-unit", text: column.unit }) : ""),
          el("dd", { text: column.def }),
        ];
      })
    );
  }

  function segment(container, items, isOn, onPick) {
    const buttons = items.map((item) => {
      const button = el("button", { class: "seg-btn", type: "button", text: item.name });
      button.addEventListener("click", () => {
        onPick(item);
        for (const [b, it] of buttons) b.setAttribute("aria-pressed", String(isOn(it)));
        renderBoard();
      });
      return [button, item];
    });
    for (const [b, it] of buttons) b.setAttribute("aria-pressed", String(isOn(it)));
    container.replaceChildren(...buttons.map(([b]) => b));
  }

  function renderGroupLine() {
    const g = board.group;
    const seeds = g.seeds.length > 1 ? `seeds ${g.seeds[0]}–${g.seeds[g.seeds.length - 1]}` : `seed ${g.seeds[0]}`;
    const parts = [`Suite ${g.suite}`, g.robot_label, g.condition, g.backend, seeds];
    if (g.protocol_id) parts.push(`protocol ${g.protocol_id.slice(0, 8)}`);
    $("#board-group").textContent = parts.join(" · ");
  }

  segment($("#board-metrics"), BOARD_TABS, (tab) => tab === board.tab, (tab) => (board.tab = tab));
  segment(
    $("#board-datasets"),
    [{ key: "all", name: "All" }, ...D.datasets],
    (ds) => ds.key === board.dataset,
    (ds) => (board.dataset = ds.key)
  );
  renderGroupLine();
  renderBoard();

  /* ---------- Task gallery ---------- */

  const gallery = {
    filters: $("#task-filters"),
    groups: $("#task-groups"),
    count: $("#task-count"),
    empty: $("#task-empty"),
    active: new Set(),
    cards: new Map(),
    shown: tasks,
  };

  // On touch screens there is no hover, so cards play while they are mostly on screen.
  const inView = canHover
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries) {
            if (isIntersecting) target.play().catch(() => {});
            else target.pause();
          }
        },
        { threshold: 0.6 }
      );

  function buildCard(task) {
    const frame = el("span", { class: "frame" });
    const video = fillFrame(frame, "human", task, "", { poster: "" });
    if (video) {
      // A paused video shows the frame it stopped on, never its poster again, so the poster is an
      // image of its own that covers the video whenever it is not playing.
      frame.append(el("img", { class: "cover", src: mediaUrl("human", task, "jpg"), alt: "", loading: "lazy", decoding: "async" }));
      video.addEventListener("playing", () => frame.classList.add("is-playing"));
      video.addEventListener("pause", () => frame.classList.remove("is-playing"));
    }
    const card = el(
      "button",
      { class: "card", type: "button", title: `${task.ds.name} · ${task.id}` },
      frame,
      el("code", { class: "card-id", text: shortId(task) }),
      el(
        "span",
        { class: "card-row" },
        el(
          "span",
          {
            class: "card-marks",
            role: "img",
            "aria-label":
              D.attributes
                .filter((a) => task.flags.includes(a.key))
                .map((a) => a.name)
                .join(", ") || "No attribute",
          },
          ...D.attributes.map((a) => mark(a.key, task.flags.includes(a.key)))
        ),
        el("span", { class: "card-dur", text: seconds(task.duration) })
      )
    );
    const stop = () => {
      if (!video) return;
      video.pause();
      video.currentTime = 0;
    };
    card.addEventListener("click", () => {
      stop(); // the viewer takes over; the pointer never "leaves" a card that a dialog covers
      openViewer(task);
    });
    if (video && inView) inView.observe(video);
    if (video && canHover && !reducedMotion) {
      const start = () => video.play().catch(() => {});
      card.addEventListener("pointerenter", start);
      // Keyboard focus plays the clip; focus handed back when the viewer closes does not.
      card.addEventListener("focus", () => card.matches(":focus-visible") && start());
      card.addEventListener("pointerleave", stop);
      card.addEventListener("blur", stop);
    }
    return card;
  }

  for (const attribute of D.attributes) {
    const total = tasks.filter((t) => t.flags.includes(attribute.key)).length;
    const chip = el(
      "button",
      { class: "chip", type: "button", "aria-pressed": "false", title: attribute.hint },
      mark(attribute.key),
      attribute.name,
      el("span", { class: "n", text: String(total) })
    );
    chip.addEventListener("click", () => {
      const on = !gallery.active.has(attribute.key);
      if (on) gallery.active.add(attribute.key);
      else gallery.active.delete(attribute.key);
      chip.setAttribute("aria-pressed", String(on));
      applyFilters();
    });
    gallery.filters.append(chip);
  }

  for (const ds of D.datasets) {
    const grid = el("div", { class: "grid" });
    const count = el("span", { class: "n" });
    for (const task of tasks.filter((t) => t.ds === ds)) {
      const card = buildCard(task);
      gallery.cards.set(task, card);
      grid.append(card);
    }
    const group = el(
      "section",
      { class: "group", "aria-labelledby": `group-${ds.key}` },
      el(
        "div",
        { class: "group-head" },
        el("h3", { id: `group-${ds.key}`, text: ds.name }),
        el("p", { text: ds.blurb }),
        count
      ),
      grid
    );
    ds.group = group;
    ds.count = count;
    gallery.groups.append(group);
  }

  function applyFilters() {
    const wanted = [...gallery.active];
    const matches = (task) => wanted.every((key) => task.flags.includes(key));
    gallery.shown = tasks.filter(matches);
    for (const [task, card] of gallery.cards) card.hidden = !matches(task);
    for (const ds of D.datasets) {
      const all = tasks.filter((t) => t.ds === ds);
      const n = all.filter(matches).length;
      ds.group.hidden = n === 0;
      ds.count.textContent = n === all.length ? `${n} tasks` : `${n} of ${all.length}`;
    }
    const n = gallery.shown.length;
    gallery.count.textContent = n === tasks.length ? `${n} tasks` : `${n} of ${tasks.length} tasks`;
    gallery.empty.hidden = n > 0;
  }
  applyFilters();

  /* ---------- Task viewer ---------- */

  const viewer = {
    dialog: $("#viewer"),
    frame: $("#viewer-frame"),
    dataset: $("#viewer-dataset"),
    id: $("#viewer-id"),
    tags: $("#viewer-tags"),
    pos: $("#viewer-pos"),
    index: 0,
  };

  function showInViewer(index) {
    const list = gallery.shown;
    viewer.index = (index + list.length) % list.length;
    const task = list[viewer.index];
    const video = fillFrameWhole(viewer.frame, "human", task, `human demonstration · ${seconds(task.duration)}`, {
      controls: true,
      autoplay: true,
    });
    if (video) loadWhole(video);
    viewer.dataset.textContent = task.ds.name;
    viewer.id.textContent = task.id;
    viewer.id.title = task.id;
    viewer.tags.replaceChildren(...tags(task));
    viewer.pos.textContent = `${viewer.index + 1} / ${list.length}`;
  }

  function openViewer(task) {
    showInViewer(gallery.shown.indexOf(task));
    viewer.dialog.showModal();
  }

  $("#viewer-prev").addEventListener("click", () => showInViewer(viewer.index - 1));
  $("#viewer-next").addEventListener("click", () => showInViewer(viewer.index + 1));
  $("#viewer-close").addEventListener("click", () => viewer.dialog.close());
  viewer.dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") showInViewer(viewer.index - 1);
    if (event.key === "ArrowRight") showInViewer(viewer.index + 1);
  });
  viewer.dialog.addEventListener("click", (event) => {
    if (event.target === viewer.dialog) viewer.dialog.close();
  });
  viewer.dialog.addEventListener("close", () => viewer.frame.replaceChildren());

  /* ---------- Small things ---------- */

  for (const link of document.querySelectorAll("a[data-todo]")) {
    link.setAttribute("aria-disabled", "true");
    link.title = "Link to be added";
    link.addEventListener("click", (event) => event.preventDefault());
  }

  $("#footer-sources").append(
    ...D.datasets.flatMap((ds, i) => [
      i === 0 ? "" : i === D.datasets.length - 1 ? " and " : ", ",
      el("a", { href: ds.url, text: ds.name, rel: "noopener" }),
    ])
  );
})();
