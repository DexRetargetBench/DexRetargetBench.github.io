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
    videos: [],
    task: null,
    time: 0,
    playing: false,
    scrubbing: false,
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
    // A finished pair hands over to the next one, as long as no one is holding the scrubber.
    const advance = on && !stage.scrubbing && stage.items.length > 1;
    if (advance && stage.videos.some((video) => video.ended)) stepExample(1);
    else if (follower) runPair(lead, follower, on);
    else if (lead) run(lead, on);
    if (stage.videos[0]) stage.time = stage.videos[0].currentTime;
    else if (on) {
      stage.time += dt;
      if (stage.time >= stage.task.duration) {
        if (advance) stepExample(1);
        else stage.time %= stage.task.duration;
      }
    }
    if (stage.videos[0] || stage.playing) paintClock();
    requestAnimationFrame(tick);
  }

  // One card per compared task: the human demonstration and the robot rollout joined into one
  // diptych (side by side, stacked on phones). The current card plays in the middle; its
  // neighbours stand angled at either side, showing their first frames, and bring themselves
  // forward when clicked.

  function buildSlide(task, index, count) {
    const human = el("div", { class: "frame" });
    const robot = el("div", { class: "frame" });
    const half = (frame, title, note) =>
      el(
        "figure",
        { class: "half" },
        frame,
        el("figcaption", { class: "half-tag" }, title, note ? el("span", { class: "note", text: ` · ${note}` }) : "")
      );
    const node = el(
      "div",
      { class: "slide" },
      el("div", { class: "diptych" }, half(human, "Human demonstration"), half(robot, "Robot rollout", D.robot))
    );
    const clip = (frame, kind, label) =>
      fillFrameWhole(frame, kind, task, label, { poster: mediaUrl(kind, task, "start.jpg") });
    const videos = [
      clip(human, "compare/human", "human demonstration · 1:1 video"),
      clip(robot, "compare/robot", "robot rollout · 1:1 video"),
    ].filter(Boolean);
    // A pair plays through as one (runPair) and then hands over, so neither clip loops on its own.
    for (const video of videos) video.loop = false;
    const label = `Example ${index + 1} of ${count}`;
    const dot = el("button", { class: "dot", type: "button", "aria-label": label });
    dot.addEventListener("click", () => showExample(index));
    const item = { task, node, videos, dot, label };
    node.addEventListener("click", () => {
      if (item !== stage.current) showExample(index);
    });
    node.addEventListener("keydown", (event) => {
      if (item === stage.current || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      showExample(index);
    });
    return item;
  }

  // Where each card stands: 0 in the middle, -1 and 1 at the sides, -2 and 2 out of sight behind
  // them. Offsets wrap around, so the first and last examples are neighbours.
  function placeSlides() {
    const count = stage.items.length;
    const at = stage.items.indexOf(stage.current);
    for (const [index, item] of stage.items.entries()) {
      let offset = (((index - at) % count) + count) % count;
      if (offset > count / 2) offset -= count;
      const pos = Math.max(-2, Math.min(2, offset));
      const side = Math.abs(pos) === 1;
      item.node.dataset.pos = String(pos);
      item.node.inert = pos !== 0 && !side;
      item.node.setAttribute("aria-hidden", String(pos !== 0));
      if (side) {
        item.node.setAttribute("role", "button");
        item.node.setAttribute("tabindex", "0");
        item.node.setAttribute("aria-label", `Show ${item.label.toLowerCase()}`);
        item.node.removeAttribute("aria-hidden");
      } else {
        item.node.setAttribute("role", "group");
        item.node.setAttribute("aria-roledescription", "slide");
        item.node.setAttribute("aria-label", item.label);
        item.node.removeAttribute("tabindex");
      }
      item.dot.setAttribute("aria-current", String(pos === 0));
    }
  }

  function showExample(index) {
    const count = stage.items.length;
    const next = stage.items[(index + count) % count];
    const previous = stage.current;
    if (next === previous) return;

    // The card leaving the middle goes back to its first frame, like the other side cards.
    if (previous) {
      for (const video of previous.videos) {
        video.pause();
        video.playbackRate = 1;
        if (video.readyState > 0) video.currentTime = 0;
      }
    }
    stage.current = next;
    placeSlides();

    stage.videos = next.videos;
    stage.task = next.task;
    stage.time = 0;
    for (const video of next.videos) {
      loadWhole(video);
      if (video.readyState > 0) video.currentTime = 0;
    }
    // Fetch the next pair once this one can play through, so the hand-over does not stall.
    const upcoming = stage.items[(stage.items.indexOf(next) + 1) % count];
    const preload = () => {
      if (stage.current === next) for (const video of upcoming.videos) loadWhole(video);
    };
    const lead = next.videos[0];
    if (!lead || lead.readyState >= 4) preload();
    else lead.addEventListener("canplaythrough", preload, { once: true });

    stage.caption.replaceChildren(
      "Left, the reference: human hands and object as recorded. " +
        "Right, a robot rollout of the same task in simulation, on the same clock.",
      el("span", { class: "marks" }, ...tags(next.task))
    );

    // Real footage autoplays; the placeholder clock keeps whatever state it was in.
    setPlaying(stage.playing || (next.videos.length > 0 && !reducedMotion));
    paintClock();
  }

  const stepExample = (direction) => showExample(stage.items.indexOf(stage.current) + direction);

  const compared = D.comparison.map(([key, id]) => taskOf(D.datasets.find((ds) => ds.key === key), id));
  stage.items = compared.map((task, index) => buildSlide(task, index, compared.length));
  stage.slides.append(...stage.items.map((item) => item.node));
  stage.pager.append(...stage.items.map((item) => item.dot));

  $("#compare-prev").addEventListener("click", () => stepExample(-1));
  $("#compare-next").addEventListener("click", () => stepExample(1));
  $("#compare").addEventListener("keydown", (event) => {
    if (event.target === stage.scrub) return;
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
  stage.scrub.addEventListener("pointerdown", () => (stage.scrubbing = true));
  for (const type of ["pointerup", "pointercancel"]) stage.scrub.addEventListener(type, () => (stage.scrubbing = false));

  new IntersectionObserver(([entry]) => {
    stage.visible = entry.isIntersecting;
  }).observe(stage.carousel);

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
          def: "Wall-clock time to build the method's controllers (preparation and training) per second of demonstration. Reported by the submitters in their build records, also for bench-evaluated entries: the bench does not re-run training." },
        { field: "hardware", name: "Hardware", text: true, def: "What the build ran on, as the submitters state it; otherwise the GPUs their build records name." },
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
        : `Run by the submitters${entry.evaluated ? ` (${entry.evaluated})` : ""}; controller submitted, awaiting the bench re-run`,
    });
    const title = el("div", { class: "method-name" }, name);
    if (entry.reproduced_by)
      title.append(el("span", {
        class: "reproduced",
        text: `reproduced by ${entry.reproduced_by}`,
        title: "Integrated and trained by someone other than the method's authors; not an official result of the method",
      }));
    const meta = el("div", { class: "method-meta" }, badge);
    if (entry.kind) meta.append(el("span", { text: entry.kind }));
    if (entry.links?.code) meta.append(el("a", { href: entry.links.code, rel: "noopener", text: "Code" }));
    return el("th", { scope: "row", class: "method" }, title, meta);
  }

  // Best mean of a ranked column among the entries, compared at the precision shown.
  function bestValue(entries, column) {
    if (!column.better) return null;
    const means = entries.map((entry) => metricValue(entry, column.field)?.mean).filter((m) => m != null);
    if (!means.length) return null;
    return (column.better === "up" ? Math.max : Math.min)(...means).toFixed(column.digits);
  }

  function valueCell(entry, column, best) {
    const value = metricValue(entry, column.field);
    const sorted = board.sort.field === column.field ? "sorted" : "";
    if (column.text) return el("td", { class: `text ${sorted}`.trim(), text: value == null ? "—" : String(value) });
    if (value?.mean == null) {
      return el("td", { class: `none ${sorted}`.trim(), text: "—", title: value?.note || "No value for this set" });
    }
    const shown = value.mean.toFixed(column.digits);
    const cell = el("td", {}, shown);
    if (value.sd != null) cell.append(el("span", { class: "sd", text: ` ± ${value.sd.toFixed(column.digits)}` }));
    if (sorted) cell.classList.add("sorted");
    if (best != null && shown === best && board.group.entries.length > 1) cell.classList.add("best");
    if (!column.better) cell.classList.add("context");
    if (column.selfReported) {
      const b = entry.build;
      cell.append(el("span", { class: "self-reported", text: "*" }));
      cell.title = "Reported by the submitters; the bench does not re-run training." +
        (b ? ` Checkpoint hash matched for ${b.n_checkpoint_verified} of ${b.n_cases} cases.` : "");
    }
    return cell;
  }

  function headCell(column) {
    // Name, then unit and arrow kept together: on one line when the column has room, else under the name.
    const unit = column.unit
      ? el("span", { class: "col-unit", text: column.unit + (column.selfReported ? " · self-reported" : "") })
      : "";
    const dir = column.better
      ? el("span", { class: "col-dir", text: column.better === "up" ? "↑" : "↓", "aria-hidden": "true" })
      : "";
    const label = [el("span", { class: "col-name", text: column.name }), el("span", { class: "col-meta" }, unit, dir)];
    if (!column.better) {
      return el(
        "th",
        { scope: "col", class: column.text ? "text" : "context", title: column.def || null },
        el("span", { class: "col-label" }, ...label)
      );
    }
    const active = board.sort.field === column.field;
    const button = el("button", { type: "button", class: "col-label", title: column.def || `Sort by ${column.name}` }, ...label);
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
    const best = columns.map((column) => bestValue(entries, column));
    const rows = entries.map((entry) =>
      el("tr", {}, methodCell(entry), ...columns.map((column, i) => valueCell(entry, column, best[i])))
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

  /* ---------- News ---------- */

  {
    const news = (window.DRB_NEWS || [])
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3);
    if (news.length) {
      const fmt = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
      $("#news-list").replaceChildren(
        ...news.map((item) => {
          const body = el("p", {}, item.text);
          if (item.link) {
            const external = !item.link.href.startsWith("#");
            body.append(" ", el("a", { class: "more", href: item.link.href, rel: external ? "noopener" : null, text: item.link.label }));
          }
          return el("li", {}, el("time", { dateTime: item.date, text: fmt.format(new Date(`${item.date}T00:00:00Z`)) }), body);
        })
      );
      $("#news").hidden = false;
    }
  }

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
    controls: $("#viewer-controls"),
    transport: $("#viewer-transport"),
    play: $("#viewer-play"),
    scrub: $("#viewer-scrub"),
    clock: $("#viewer-clock"),
    modes: [...document.querySelectorAll("#viewer-mode button")],
    index: 0,
    mode: "3d", // the visitor's choice, kept from task to task
    scene: null, // the open 3D scene
    token: 0, // bumped whenever the frame changes, so a scene that loads late is dropped
  };

  const has3d = (task) => (D.media.web3d || []).includes(`${task.ds.key}/${task.id}`);
  // Path tracing refines a paused view; too slow for phones and tablets, which keep the real-time view.
  const coarsePointer = matchMedia("(pointer: coarse)").matches;

  function clearViewer() {
    viewer.token++;
    viewer.scene?.dispose();
    viewer.scene = null;
  }

  function paintClockAt(time, duration, playing) {
    const fraction = duration ? Math.min(time / duration, 1) : 0;
    viewer.scrub.value = Math.round(fraction * 1000);
    viewer.scrub.style.setProperty("--p", `${fraction * 100}%`);
    viewer.scrub.setAttribute("aria-valuetext", `${seconds(time)} of ${seconds(duration)}`);
    viewer.clock.textContent = `${time.toFixed(1).padStart(4, "0")} / ${seconds(duration)}`;
    viewer.play.setAttribute("aria-pressed", String(playing));
    viewer.play.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  function paintViewerClock() {
    const view = viewer.scene;
    if (view?.meta) paintClockAt(view.time, view.duration, view.playing);
  }

  /* Where the open view is in the demonstration, so switching between 3D and video continues there. */
  function viewerPosition() {
    const view = viewer.scene;
    if (view?.meta) return { time: view.time, playing: view.playing };
    const video = viewer.frame.querySelector("video");
    if (video) return { time: video.currentTime, playing: !video.paused && !video.ended };
    return null;
  }

  function showVideo(task, resume) {
    const video = fillFrameWhole(viewer.frame, "human", task, `human demonstration · ${seconds(task.duration)}`, {
      controls: true,
      autoplay: resume ? resume.playing : true,
    });
    if (!video) return;
    if (resume) video.addEventListener("loadedmetadata", () => (video.currentTime = resume.time), { once: true });
    loadWhole(video);
  }

  /* A translucent trackball in the frame's corner says the scene can be turned. Its rings are the
     scene's equator and two meridians, drawn as the camera sees them, so the ball turns with the view;
     the near half of each ring is solid, the far half faint. Arrows around it point along the drags. */
  const SVG_NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }

  function trackball() {
    const R = 30;
    const svg = svgEl("svg", { viewBox: "-50 -50 100 100", class: "trackball-ball", "aria-hidden": "true" });
    const fill = svgEl("radialGradient", { id: "trackball-fill", cx: "38%", cy: "30%", r: "78%" });
    for (const [offset, color, alpha] of [[0, "#ffffff", 0.97], [0.5, "#eef0f3", 0.92], [0.85, "#cfd4db", 0.94], [1, "#b8bec8", 0.96]]) {
      fill.append(svgEl("stop", { offset, "stop-color": color, "stop-opacity": alpha }));
    }
    // A soft contact shadow under the ball, so it sits in the frame like an object.
    const shade = svgEl("radialGradient", { id: "trackball-shadow" });
    for (const [offset, alpha] of [[0, 0.22], [1, 0]]) {
      shade.append(svgEl("stop", { offset, "stop-color": "#1f1f1d", "stop-opacity": alpha }));
    }
    const defs = svgEl("defs");
    defs.append(fill, shade);
    const back = svgEl("path", { class: "tb-back" });
    const front = svgEl("path", { class: "tb-front" });
    // An arc of radius r from a0 to a1 degrees (counter-clockwise, y up) with a head at both ends.
    const arrow = (a0, a1, r) => {
      const point = (a) => [r * Math.cos((a * Math.PI) / 180), -r * Math.sin((a * Math.PI) / 180)];
      const head = (a, sign) => {
        const [x, y] = point(a);
        const t = (a * Math.PI) / 180;
        const [dx, dy] = [-Math.sin(t) * sign, -Math.cos(t) * sign]; // direction of travel there
        const wing = (turn) => {
          const c = Math.cos(turn), s = Math.sin(turn);
          return [x - 5 * (dx * c - dy * s), y - 5 * (dx * s + dy * c)];
        };
        const [l, rr] = [wing(0.55), wing(-0.55)];
        return `M${l[0].toFixed(2)},${l[1].toFixed(2)}L${x.toFixed(2)},${y.toFixed(2)}L${rr[0].toFixed(2)},${rr[1].toFixed(2)}`;
      };
      const [x0, y0] = point(a0), [x1, y1] = point(a1);
      return `M${x0.toFixed(2)},${y0.toFixed(2)}A${r},${r} 0 0 0 ${x1.toFixed(2)},${y1.toFixed(2)}` + head(a1, 1) + head(a0, -1);
    };
    svg.append(
      defs,
      svgEl("ellipse", { cx: 0, cy: R + 3.5, rx: R * 0.75, ry: 3.2, fill: "url(#trackball-shadow)", class: "tb-shadow" }),
      svgEl("circle", { r: R, class: "tb-sphere", fill: "url(#trackball-fill)" }),
      back,
      front,
      svgEl("ellipse", { cx: -10, cy: -14, rx: 9, ry: 4.2, transform: "rotate(-30 -10 -14)", class: "tb-shine" }),
      svgEl("path", { class: "tb-arrow", d: arrow(232, 308, 41) }), // left and right
      svgEl("path", { class: "tb-arrow", d: arrow(142, 218, 41) }) // up and down
    );
    const caption = el("span", {
      class: "trackball-caption",
      text: coarsePointer ? "Drag to rotate · pinch to zoom" : "Drag to rotate · scroll to zoom",
    });
    const root = el("div", { class: "trackball" }, svg, caption);

    const circles = [
      [[1, 0, 0], [0, 1, 0]], // equator, z up
      [[1, 0, 0], [0, 0, 1]],
      [[0, 1, 0], [0, 0, 1]],
    ];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const update = ({ right, up, back: towards }) => {
      let near = "", far = "";
      for (const [u, v] of circles) {
        let side = null;
        for (let i = 0; i <= 96; i++) {
          const t = (i / 96) * 2 * Math.PI;
          const w = [0, 1, 2].map((k) => u[k] * Math.cos(t) + v[k] * Math.sin(t));
          const xy = `${(dot(w, right) * R).toFixed(2)},${(-dot(w, up) * R).toFixed(2)}`;
          const isNear = dot(w, towards) >= 0;
          if (isNear !== side) {
            // Close the side just left at this point, so the two halves meet without a gap.
            if (side !== null) side ? (near += `L${xy}`) : (far += `L${xy}`);
            isNear ? (near += `M${xy}`) : (far += `M${xy}`);
            side = isNear;
          } else {
            isNear ? (near += `L${xy}`) : (far += `L${xy}`);
          }
        }
      }
      front.setAttribute("d", near);
      back.setAttribute("d", far);
    };
    // The videos' view (azimuth 90°, elevation -30°) until the scene reports its own.
    update({ right: [1, 0, 0], up: [0, 0.5, 0.866], back: [0, -0.866, 0.5] });
    return { root, update };
  }

  /* The demonstration as a 3D scene: drag to turn it, and once it rests a path tracer refines the view
     towards the rendered video's look. The poster stands in while the scene downloads. */
  async function show3d(task, resume) {
    const token = viewer.token;
    const frame = viewer.frame;
    frame.replaceChildren();
    frame.classList.remove("ph", "interacted");
    frame.classList.add("is-3d", "is-loading");
    const stage = el("div", { class: "scene3d" });
    const status = el("span", { class: "scene3d-status", "aria-live": "polite" });
    const ball = trackball();
    frame.append(stage, el("img", { class: "cover", src: mediaUrl("human", task, "jpg"), alt: "" }), ball.root, status);
    stage.addEventListener("pointerdown", () => frame.classList.add("interacted"), { once: true });
    let view;
    try {
      const { Scene3D } = await import("./scene3d.js");
      if (token !== viewer.token) return;
      view = viewer.scene = new Scene3D(stage, { traceAfter: coarsePointer ? null : 600 });
      await view.load(`${D.media.base}/web3d`, `${task.ds.key}/${encodeURIComponent(task.id)}`);
    } catch (error) {
      console.error(error);
      if (token !== viewer.token) return;
      clearViewer(); // no WebGL, or the scene failed: the video instead
      frame.classList.remove("is-3d", "is-loading");
      viewer.transport.hidden = true;
      showVideo(task, resume);
      return;
    }
    if (token !== viewer.token) return;
    frame.classList.remove("is-loading");
    view.onChange(paintViewerClock);
    view.onView(ball.update);
    if (resume) view.seek(resume.time);
    if (resume ? resume.playing : !reducedMotion) view.play();
    paintViewerClock();
    const report = () => {
      if (token !== viewer.token) return;
      status.textContent = view.showingTrace ? `Path tracing · ${Math.floor(view.samples)} samples` : "";
      status.classList.toggle("on", view.showingTrace);
      requestAnimationFrame(report);
    };
    report();
  }

  /* resume, from viewerPosition(), continues at that moment; a newly opened task starts at its beginning. */
  function showInViewer(index, resume = null) {
    const list = gallery.shown;
    viewer.index = (index + list.length) % list.length;
    const task = list[viewer.index];
    clearViewer();
    // The bar shows where the view will start, also while a 3D scene is still loading.
    paintClockAt(resume ? resume.time : 0, task.duration, resume ? resume.playing : !reducedMotion);
    viewer.frame.classList.remove("is-3d", "is-loading");
    const offer3d = has3d(task);
    const use3d = offer3d && viewer.mode === "3d";
    viewer.controls.hidden = !offer3d;
    viewer.transport.hidden = !use3d;
    for (const button of viewer.modes) button.setAttribute("aria-pressed", String(button.dataset.mode === (use3d ? "3d" : "video")));
    if (use3d) show3d(task, resume);
    else showVideo(task, resume);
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
    if (event.target.matches?.("input")) return; // arrows move the scrub bar
    if (event.key === "ArrowLeft") showInViewer(viewer.index - 1);
    if (event.key === "ArrowRight") showInViewer(viewer.index + 1);
  });
  viewer.dialog.addEventListener("click", (event) => {
    if (event.target === viewer.dialog) viewer.dialog.close();
  });
  viewer.dialog.addEventListener("close", () => {
    clearViewer();
    viewer.frame.replaceChildren();
  });
  viewer.play.addEventListener("click", () => {
    const view = viewer.scene;
    if (view?.meta) view.playing ? view.pause() : view.play();
  });
  viewer.scrub.addEventListener("input", () => {
    const view = viewer.scene;
    if (view?.meta) view.seek((viewer.scrub.value / 1000) * view.duration);
  });
  $("#viewer-reset").addEventListener("click", () => viewer.scene?.resetView());
  for (const button of viewer.modes) {
    button.addEventListener("click", () => {
      if (viewer.mode === button.dataset.mode) return;
      const resume = viewerPosition();
      viewer.mode = button.dataset.mode;
      showInViewer(viewer.index, resume);
    });
  }

  /* ---------- Setups table: overview, one dimension, or everything ---------- */

  {
    const table = $("#setups");
    const bar = $("#setups-bar");
    const chips = [...bar.querySelectorAll("button")];
    const heads = [...table.tHead.rows[0].cells].map((th, i) => {
      if (i === 0) return null;
      const button = el("button", { type: "button", "aria-expanded": "false" }, ...th.childNodes);
      th.append(button);
      return button;
    });
    // "" is the overview, "all" the full table, and a column index opens that dimension alone.
    let view = "";
    const show = (next) => {
      view = next;
      table.classList.toggle("is-compact", view !== "all");
      table.classList.toggle("has-open", view !== "" && view !== "all");
      for (const row of table.rows) {
        [...row.cells].forEach((cell, i) => cell.classList.toggle("open", String(i) === view));
      }
      for (const chip of chips) chip.setAttribute("aria-pressed", String(chip.dataset.view === view));
      heads.forEach((button, i) => button?.setAttribute("aria-expanded", String(view === "all" || String(i) === view)));
    };
    for (const chip of chips) chip.addEventListener("click", () => show(chip.dataset.view));
    heads.forEach((button, i) => button?.addEventListener("click", () => show(view === String(i) ? "" : String(i))));
    bar.hidden = false;
    show("");
  }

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
