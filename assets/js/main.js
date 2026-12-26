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

  const tasks = D.sets.flatMap((set) =>
    set.datasets.flatMap((ds) => {
      ds.set = set;
      return ds.tasks.map(([id, flags, duration]) => ({ id, flags, duration, ds, set }));
    })
  );
  const tasksOf = (set) => tasks.filter((task) => task.set === set);
  // Every dataset once, for the footer's sources, in the order the sets first name them.
  const sources = [...new Map(D.sets.flatMap((set) => set.datasets).map((ds) => [ds.key, ds])).values()];
  const taskOf = (ds, id) => tasks.find((t) => t.ds === ds && t.id === id);

  /* ---------- i18n helpers ----------
   * i18n.js + i18n-data.js supply window.I18N; every string below goes through t().
   * i18n-data.js installs a fallback I18N when i18n.js is missing, so these calls
   * keep working (in English) even then. Templates use {placeholders}. */
  const lang = () => (window.I18N && window.I18N.lang) || "en";
  const isZh = () => lang() === "zh";
  function t(key, vars) {
    const I = window.I18N;
    let s = I && typeof I.t === "function" ? I.t(key) : key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  }
  /* Translated pickers over the data files (tasks.js / news.js / leaderboard.js). */
  const attrName = (a) => (isZh() && a.name_zh ? a.name_zh : a.name);
  const attrHint = (a) => (isZh() && a.hint_zh ? a.hint_zh : a.hint);
  const dsBlurb = (ds) => (isZh() && ds.blurb_zh ? ds.blurb_zh : ds.blurb);
  const setTitle = (set) => (isZh() && set.title_zh ? set.title_zh : set.title);
  const setBlurb = (set) => (isZh() && set.blurb_zh ? set.blurb_zh : set.blurb);
  // The set a leaderboard group was evaluated on, named the way the task section names it.
  const setOfSuite = (suite) => D.sets.find((set) => set.version === suite);
  const suiteLabel = (suite) => {
    const set = setOfSuite(suite);
    return set ? `${set.name} · ${suite}` : t("board.group.suite", { v: suite });
  };
  /* Dictionary lookups with the data file's English as the fallback (also covers a
   * missing key when no I18N dictionary is loaded at all). */
  const dictOr = (key, fb) => {
    const s = t(key);
    return s === key ? fb : s;
  };
  const colName = (c) => dictOr(`board.col.${c.field}`, c.name);
  const colDef = (c) => dictOr(`board.def.${c.field}`, c.def);
  const colScope = (c) => (c.scope ? t(`board.scope.${c.scope}`) : "");
  const colHint = (c) => [colScope(c), colDef(c)].filter(Boolean).join(" ");
  const tabName = (tab) => dictOr(`board.tabName.${tab.key}`, tab.name);
  const tabIntro = (tab) => dictOr(`board.tabIntro.${tab.key}`, tab.intro);
  const groupRobotLabel = (g) => (isZh() && g.robot_label_zh ? g.robot_label_zh : g.robot_label);

  // OakInk2 ids are 70+ characters; keep the parts that tell sequences apart.
  function shortId(task) {
    if (task.ds.key !== "oakink2") return task.id;
    const m = task.id.match(/^(scene_\d+)__.*?seq__([0-9a-f]{8}).*__(st\d+)(?:__[lr]obj)?$/);
    return m ? `${m[1]} · ${m[2]} · ${m[3]}` : task.id;
  }

  const seconds = (s) => `${s.toFixed(1)} s`;

  /* ---------- Task set figures: counted from tasks.js, or the totals of a set shown by examples ---------- */

  const fmtInt = (n) => n.toLocaleString("en-US");
  function setStats(set) {
    if (set.total) {
      return [set.version, t("stats.tasks", { n: fmtInt(set.total.tasks) }), t("stats.hours", { h: set.total.hours.toFixed(1) })];
    }
    const own = tasksOf(set);
    const seconds = own.reduce((sum, task) => sum + task.duration, 0);
    return [set.version, t("stats.tasks", { n: own.length }), t("stats.minutes", { min: (seconds / 60).toFixed(1) })];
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
      .map((a) => el("span", { class: "tag" }, mark(a.key), attrName(a)));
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
    themeButton.setAttribute("aria-label", t(dark ? "theme.toWhite" : "theme.toBlack"));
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
    stage.scrub.setAttribute("aria-valuetext", t("clock.of", { a: seconds(stage.time), b: seconds(duration) }));
    stage.clock.textContent = `${stage.time.toFixed(1).padStart(4, "0")} / ${seconds(duration)}`;
  }

  function setPlaying(playing) {
    stage.playing = playing;
    stage.play.setAttribute("aria-pressed", String(playing));
    stage.play.setAttribute("aria-label", playing ? t("compare.pauseBoth") : t("compare.playBoth"));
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
    const humanCap = el("figcaption", { class: "half-tag" });
    const robotCap = el("figcaption", { class: "half-tag" });
    const node = el(
      "div",
      { class: "slide" },
      el("div", { class: "diptych" }, el("figure", { class: "half" }, human, humanCap), el("figure", { class: "half" }, robot, robotCap))
    );
    const clip = (frame, kind, labelKey) =>
      fillFrameWhole(frame, kind, task, t(labelKey), { poster: mediaUrl(kind, task, "start.jpg") });
    const videos = [
      clip(human, "compare/human", "compare.phHuman"),
      clip(robot, "compare/robot", "compare.phRobot"),
    ].filter(Boolean);
    // A pair plays through as one (runPair) and then hands over, so neither clip loops on its own.
    for (const video of videos) video.loop = false;
    const label = t("compare.example", { i: index + 1, n: count });
    const dot = el("button", { class: "dot", type: "button", "aria-label": label });
    dot.addEventListener("click", () => showExample(index));
    const item = {
      task, node, videos, dot, label, humanCap, robotCap,
      // Placeholder labels, when the clips are missing; refreshed on a language change.
      phHumanEl: human.querySelector(".ph-label"),
      phRobotEl: robot.querySelector(".ph-label"),
    };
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

  /* The two figcaption titles and the main caption are language-dependent; painting them
   * separately lets a language switch update the text without rebuilding the slides
   * (which would lose video state). */
  function paintSlideCaptions() {
    for (const item of stage.items) {
      item.humanCap.replaceChildren(t("compare.humanTitle"));
      item.robotCap.replaceChildren(t("compare.robotTitle"), el("span", { class: "note", text: ` · ${D.robot}` }));
    }
  }

  /* Re-label the slides after a language switch: example labels, dot and side-slide
   * aria-labels, figcaption titles, and placeholder labels. */
  function labelCompare() {
    const count = stage.items.length;
    for (const [index, item] of stage.items.entries()) {
      item.label = t("compare.example", { i: index + 1, n: count });
      item.dot.setAttribute("aria-label", item.label);
      if (item.phHumanEl) item.phHumanEl.textContent = t("compare.phHuman");
      if (item.phRobotEl) item.phRobotEl.textContent = t("compare.phRobot");
    }
    paintSlideCaptions();
    paintCompareCaption();
    placeSlides();
  }

  function paintCompareCaption() {
    if (!stage.current) return;
    stage.caption.replaceChildren(
      t("compare.caption"),
      el("span", { class: "marks" }, ...tags(stage.current.task))
    );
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
        item.node.setAttribute("aria-label", t("compare.showExample", { i: index + 1, n: count }));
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

    paintCompareCaption();

    // Real footage autoplays; the placeholder clock keeps whatever state it was in.
    setPlaying(stage.playing || (next.videos.length > 0 && !reducedMotion));
    paintClock();
  }

  const stepExample = (direction) => showExample(stage.items.indexOf(stage.current) + direction);

  const compared = D.comparison.map(([key, id]) => taskOf(D.sets[0].datasets.find((ds) => ds.key === key), id));
  stage.items = compared.map((task, index) => buildSlide(task, index, compared.length));
  stage.slides.append(...stage.items.map((item) => item.node));
  stage.pager.append(...stage.items.map((item) => item.dot));
  paintSlideCaptions();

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
  // scope says which rollouts a metric averages, where the metrics of a group differ: "all" or "success".
  const BOARD_TABS = [
    {
      key: "success",
      name: "Success",
      intro: "whether the task succeeded. SR-Mean and SR-Max also require the robot hands to stay near the human hand; SR-Obj-Mean and SR-Obj-Max judge only the objects. Crashes and early terminations are failures.",
      columns: [
        { field: "mean_success_rate_pct", core: true, name: "SR-Mean", unit: "%", better: "up", digits: 1,
          def: "SR-Obj-Mean, and for each hand, averaged over the task: fingertips within 5 cm of the human fingertips, wrist within 10 cm and 45° of the human wrist." },
        { field: "max_success_rate_pct", core: true, name: "SR-Max", unit: "%", better: "up", digits: 1,
          def: "SR-Obj-Max, and for each hand at every frame: fingertips within 10 cm of the human fingertips (mean over the five), wrist within 20 cm and 90° of the human wrist." },
        { field: "object_mean_success_rate_pct", core: true, name: "SR-Obj-Mean", unit: "%", better: "up", digits: 1,
          def: "Share of rollouts in which every object's errors, each averaged over the task, stay within 2.5 cm (mean distance of its surface points) and 15° in orientation and hinge angle. A brief excursion can pass." },
        { field: "success_rate_pct", core: true, name: "SR-Obj-Max", unit: "%", better: "up", digits: 1,
          def: "Share of rollouts in which, at every frame, every object stays within 5 cm of its reference (mean distance of its surface points) and within 30° in orientation and hinge angle." },
      ],
    },
    {
      key: "tracking",
      name: "Object tracking",
      intro: "how closely the objects follow the demonstration. Only AUC10-All counts every rollout. The other metrics average successful rollouts only (SR-Obj-Max), so they leave out a method's failures: read them together with its success rate.",
      columns: [
        { field: "add_auc_10_all_pct", core: true, name: "AUC10-All", unit: "%", better: "up", digits: 1, scope: "all",
          def: "How close the objects stay to their reference over the whole task: each frame scores 1 − d / 10 cm (at least 0), with d the mean surface-point distance; frames after a failure score 0. 100% is exact tracking." },
        { field: "add_auc_10_success_pct", core: true, name: "AUC10-SR", unit: "%", better: "up", digits: 1, scope: "success",
          def: "The same score as AUC10-All, without the failed rollouts." },
        { field: "surface_position_error_cm", core: true, name: "Surface position", unit: "cm", better: "down", digits: 2, scope: "success",
          def: "Mean distance of object surface points from their reference positions." },
        { field: "surface_velocity_error_m_s", name: "Surface velocity", unit: "m/s", better: "down", digits: 3, scope: "success",
          def: "Mean difference between surface-point velocities and their reference velocities." },
        { field: "object_orientation_error_deg", core: true, name: "Orientation", unit: "°", better: "down", digits: 1, scope: "success",
          def: "Mean rotation angle of each object part relative to its reference." },
        { field: "articulation_joint_error_deg", name: "Articulation", unit: "°", better: "down", digits: 1, scope: "success",
          def: "Mean hinge-angle error of articulated objects, on tasks with a moving object joint." },
      ],
    },
    {
      key: "action",
      name: "Action quality",
      intro: "how the robot moves and touches, over rollouts that ran the whole task, successful or not.",
      columns: [
        { field: "hand_keypoint_acceleration_m_s2", core: true, name: "Keypoint accel.", unit: "m/s²", better: "down", digits: 2,
          def: "RMS acceleration of points along the wrist and fingers." },
        { field: "hand_keypoint_jerk_m_s3", core: true, name: "Keypoint jerk", unit: "m/s³", better: "down", digits: 1,
          def: "RMS jerk of the same points." },
        { field: "wrist_translation_jerk_m_s3", name: "Wrist transl. jerk", unit: "m/s³", better: "down", digits: 1,
          def: "RMS jerk of the wrist position." },
        { field: "wrist_rotation_jerk_rad_s3", name: "Wrist rot. jerk", unit: "rad/s³", better: "down", digits: 1,
          def: "RMS jerk of the wrist rotation." },
        { field: "finger_joint_jerk_rad_s3", name: "Finger jerk", unit: "rad/s³", better: "down", digits: 1,
          def: "RMS jerk of the finger joint angles." },
        { field: "contact_chattering_rate_200ms", core: true, name: "CCR", unit: "1/(finger·s)", better: "down", digits: 3,
          def: "Contact chattering rate: brief touches and brief losses of contact (33–200 ms) between a finger and the object, per finger and second." },
        { field: "contact_force_fluctuation_per_s", core: true, name: "Force fluct.", unit: "1/s", better: "down", digits: 2,
          def: "How fast a loaded finger's contact force changes, relative to its mean force. Squeezing harder lowers it even if the force varies just as much, so read it with Grip force." },
        { field: "contact_coverage_pct", name: "Coverage", unit: "%", digits: 1,
          def: "Context, not ranked: share of the task with a finger on the object. Read CCR with it." },
        { field: "grip_force_to_weight", core: true, name: "Grip force", unit: "× weight", better: "down", digits: 2,
          def: "Summed finger force while in contact, over the object's weight; lower is a gentler grip. A high grip force lowers Force fluct., so read the two together." },
      ],
    },
    {
      key: "efficiency",
      name: "Efficiency",
      intro: "the cost of turning demonstrations into robot actions.",
      columns: [
        { field: "synthesis_time_ratio", core: true, name: "Offline time", unit: "× demo", better: "down", digits: 1,
          selfReported: true,
          def: "Wall-clock time to build the method's controllers (preparation and training) per second of demonstration. Reported by the submitters in their build records, also for bench-evaluated entries: the bench does not re-run training." },
        { field: "online_control_time_ratio", set: "set1", core: true, name: "Online control time",
          unit: "× task", better: "down", digits: 2,
          def: "Server wait per executed task second in one episode per case. Both totals exclude the first step of each episode. Above 1 is slower than real time on average." },
        { field: "hardware", core: true, name: "Hardware", text: true, def: "What the build ran on, as the submitters state it; otherwise the GPUs their build records name." },
        { field: "training_seed", core: true, name: "Training seed", text: true, def: "Seed of the build." },
      ],
    },
    {
      key: "hand",
      name: "Human hand fidelity",
      intro: "how far the robot hand is from the demonstrated human hand, under the bench's fingertip and wrist correspondence, over rollouts that ran the whole task, successful or not. Context only, not ranked: a method may rightly move differently from the human hand.",
      columns: [
        { field: "human_fingertip_error_cm", core: true, name: "Fingertip vs human", unit: "cm", digits: 2,
          def: "Mean distance of each robot fingertip from the corresponding human fingertip, over frames and fingertips; hands weighted equally." },
        { field: "human_wrist_position_error_cm", core: true, name: "Wrist pos. vs human", unit: "cm", digits: 2,
          def: "Mean distance of the robot wrist from the human wrist; hands weighted equally." },
        { field: "human_wrist_orientation_error_deg", core: true, name: "Wrist rot. vs human", unit: "°", digits: 1,
          def: "Mean rotation angle between the robot wrist and the human wrist; hands weighted equally." },
      ],
    },
  ];

  const L = window.DRB_LEADERBOARD;
  // Task sets with results, in page order; a set has one group per robot, and with a train/test split one per
  // part (train first).
  const boardSuites = [...new Set(L.groups.map((g) => g.suite))];
  const groupsOf = (suite) => L.groups.filter((g) => g.suite === suite);
  const SUBMIT_URL = "https://github.com/DexRetargetBench/h2r-bench/blob/main/docs/evaluation/leaderboard.md";
  const ISSUES_URL = "https://github.com/DexRetargetBench/h2r-bench/issues";
  // AUC10-All orders the table until a column is picked, and entries equal in a picked column.
  const DEFAULT_SORT = { field: "add_auc_10_all_pct", better: "up", desc: true };
  const board = {
    tables: $("#board-tables"),
    suite: boardSuites[0],
    groups: groupsOf(boardSuites[0]),
    tab: BOARD_TABS[0],
    dataset: "all",
    sort: { ...DEFAULT_SORT },
    full: false, // all metrics of the tab, or only its key ones
  };
  // The columns shown: a tab's key metrics, or all of them once expanded.
  const availableColumns = (tab) => tab.columns.filter((c) => !c.set || c.set === setOfSuite(board.suite)?.key);
  const shownColumns = (tab) => availableColumns(tab).filter((c) => board.full || c.core);
  const allColumns = BOARD_TABS.flatMap((tab) => tab.columns);

  function metricValue(entry, field) {
    if (field === "hardware") return entry.hardware ?? (entry.build?.gpus?.length ? entry.build.gpus.join(", ") : null);
    if (field === "training_seed") return entry[field] ?? null;
    return entry.results?.[board.dataset]?.[field] ?? null;
  }

  function sortedEntries(group) {
    const { field, desc } = board.sort;
    const mean = (entry) => metricValue(entry, field)?.mean;
    return [...group.entries].sort((a, b) => {
      // Entries missing cases are not ranked: listed after the others.
      if ((a.ranked === false) !== (b.ranked === false)) return (a.ranked === false) - (b.ranked === false);
      const x = mean(a);
      const y = mean(b);
      if ((x == null) !== (y == null)) return (x == null) - (y == null); // missing values last
      if (x != null && x !== y) return desc ? y - x : x - y;
      const auc = (entry) => metricValue(entry, DEFAULT_SORT.field)?.mean ?? -1;
      return auc(b) - auc(a);
    });
  }

  function timingDetails(entry) {
    const info = entry.online;
    const coverage = t("board.timing.coverage", { n: info?.n_timed ?? 0, total: info?.n_cases ?? entry.n_cases });
    if (!info?.n_timed) return el("span", { text: coverage });
    const source = t(["bench", "reproduced"].includes(entry.tier) ? "board.timing.bench" : "board.timing.self");
    const cores = info.cpu_count && t("board.timing.cores", { n: info.cpu_count });
    const hardware = [info.cpu, cores, ...(info.gpus || [])].filter(Boolean).join(" · ");
    const note = isZh() && entry.timing_note_zh ? entry.timing_note_zh : entry.timing_note;
    return el("details", {}, el("summary", { text: coverage }), source, el("div", { text: hardware }), note || "");
  }

  function methodCell(entry, group) {
    const { project, paper } = entry.links || {};
    const name = project || paper
      ? el("a", { href: project || paper, rel: "noopener", text: entry.name })
      : el("span", { text: entry.name });
    const tier = ["self", "bench", "reproduced"].includes(entry.tier) ? entry.tier : "self";
    const badge = el("span", {
      class: `badge ${tier}`,
      text: t(`board.badge.${tier}`),
      title: t(`board.badge.${tier}Title`, {
        date: entry.evaluated ? t("board.badge.date", { date: entry.evaluated }) : "",
      }),
    });
    const title = el("div", { class: "method-name" }, name);
    const meta = el("div", { class: "method-meta" }, badge);
    if (entry.ranked === false)
      meta.append(el("span", {
        class: "badge partial",
        text: t("board.partial", { n: entry.n_cases, total: group.n_cases ?? "?" }),
        title: t("board.partialTitle"),
      }));
    if (entry.data_public === false)
      meta.append(el("span", { class: "badge private", text: t("board.dataPrivate"), title: t("board.dataPrivateTitle") }));
    // On narrow screens the contributor column is hidden and its name shown here instead.
    if (entry.contributor?.name) meta.append(el("span", { class: "contributor-inline", text: contributorName(entry.contributor) }));
    if (entry.kind) meta.append(el("span", { text: entry.kind }));
    const links = [
      project && paper && el("a", { href: paper, rel: "noopener", text: t("board.paper") }),
      entry.links?.code && el("a", { href: entry.links.code, rel: "noopener", text: t("board.code") }),
      entry.submission && el("a", { href: entry.submission, rel: "noopener", text: t("board.details"), title: releaseText(entry) }),
    ].filter(Boolean);
    if (links.length) meta.append(el("span", { class: "method-links" }, ...links));
    if (shownColumns(board.tab).some((c) => c.field === "online_control_time_ratio"))
      meta.append(timingDetails(entry));
    return el("th", { scope: "row", class: "method" }, title, meta);
  }

  // An official entry says that it comes from the method's authors; the name stays on one line.
  function contributorName(c) {
    return c.role === "authors" ? t("board.contributorAuthors", { name: c.name.replaceAll(" ", "\u00a0") }) : c.name;
  }

  function contributorCell(entry) {
    const c = entry.contributor || {};
    return el("td", { class: "text contributor", text: c.name ? contributorName(c) : "—", title: c.role ? t(`board.role.${c.role}`) : null });
  }

  // Best mean of a ranked column among the entries, compared at the precision shown.
  function bestValue(entries, column) {
    if (!column.better) return null;
    const means = entries
      .filter((entry) => entry.ranked !== false)
      .map((entry) => metricValue(entry, column.field)?.mean)
      .filter((m) => m != null);
    if (!means.length) return null;
    return (column.better === "up" ? Math.max : Math.min)(...means).toFixed(column.digits);
  }

  function valueCell(entry, column, best, group) {
    const value = metricValue(entry, column.field);
    const sorted = board.sort.field === column.field ? "sorted" : "";
    if (column.text) return el("td", { class: `text ${sorted}`.trim(), text: value == null ? "—" : String(value) });
    if (value?.mean == null) {
      return el("td", { class: `none ${sorted}`.trim(), text: "—", title: value?.note || t("board.noValue") });
    }
    const shown = value.mean.toFixed(column.digits);
    const cell = el("td", {}, shown);
    if (value.sd != null) cell.append(el("span", { class: "sd", text: ` ± ${value.sd.toFixed(column.digits)}` }));
    if (sorted) cell.classList.add("sorted");
    if (best != null && shown === best && entry.ranked !== false && group.entries.length > 1)
      cell.classList.add("best");
    if (!column.better) cell.classList.add("context");
    if (column.selfReported) {
      const b = entry.build;
      cell.append(el("span", { class: "self-reported", text: "*" }));
      cell.title = t("board.cell.selfReported") +
        (b ? t("board.cell.checkpoint", { v: b.n_checkpoint_verified, c: b.n_cases }) : "");
    }
    return cell;
  }

  function headCell(column) {
    // Name, then unit and arrow kept together: on one line when the column has room, else under the name.
    const unit = column.unit
      ? el("span", { class: "col-unit", text: column.unit + (column.selfReported ? t("board.selfReported") : "") })
      : "";
    const dir = column.better
      ? el("span", { class: "col-dir", text: column.better === "up" ? "↑" : "↓", "aria-hidden": "true" })
      : "";
    const label = [el("span", { class: "col-name", text: colName(column) }), el("span", { class: "col-meta" }, unit, dir)];
    if (!column.better) {
      return el(
        "th",
        { scope: "col", class: column.text ? "text" : "context", title: colDef(column) || null },
        el("span", { class: "col-label" }, ...label)
      );
    }
    const active = board.sort.field === column.field;
    const button = el("button", { type: "button", class: "col-label", title: colHint(column) || t("board.sortBy", { name: colName(column) }) }, ...label);
    button.addEventListener("click", () => {
      // First click puts the best values on top; a second click reverses.
      const desc = active ? !board.sort.desc : column.better === "up";
      board.sort = { field: column.field, better: column.better, desc };
      renderBoard();
    });
    const sortState = active ? (board.sort.desc ? "descending" : "ascending") : null;
    return el("th", { scope: "col", class: active ? "sorted" : null, "aria-sort": sortState }, button);
  }

  function renderTable(group, columns) {
    const table = el("table", { class: "board", "aria-labelledby": "leaderboard-title" });
    table.append(el("thead", {}, el("tr", {}, el("th", { scope: "col", class: "method" }, t("board.method")),
      el("th", { scope: "col", class: "text contributor", title: t("board.contributorTitle") }, t("board.contributor")),
      ...columns.map(headCell))));
    const entries = sortedEntries(group);
    const best = columns.map((column) => bestValue(entries, column));
    const rows = entries.map((entry) =>
      el("tr", {}, methodCell(entry, group), contributorCell(entry),
        ...columns.map((column, i) => valueCell(entry, column, best[i], group)))
    );
    if (!rows.length) {
      rows.push(
        el(
          "tr",
          { class: "board-empty" },
          el(
            "td",
            { colSpan: columns.length + 2 },
            el(
              "div",
              { class: "board-empty-msg" },
            t("board.empty.pre", { suite: suiteLabel(group.suite) }),
            el("a", { href: "#get-started", text: t("board.empty.submit") }),
            t("board.empty.mid"),
            el("a", { href: SUBMIT_URL, rel: "noopener", text: t("board.empty.guide") }),
            " · ",
            el("a", { href: ISSUES_URL, rel: "noopener", text: t("board.empty.questions") })
            )
          )
        )
      );
    }
    table.append(el("tbody", {}, ...rows));
    const parts = [];
    // The robots of a set and the train and test cases of a split set are separate tables, each with its own heading.
    const several = new Set(board.groups.map((g) => g.robot)).size > 1;
    const heading = [several && groupRobotLabel(group), group.split && t(`board.split.${group.split}`)].filter(Boolean);
    if (heading.length)
      parts.push(el("h3", { class: "board-split" }, heading.join(" · "),
        el("span", { class: "board-split-count", text: t("board.split.cases", { n: fmtInt(group.n_cases ?? 0) }) })));
    parts.push(el("div", { class: "board-scroll" }, table));
    return parts;
  }

  // Each entry comes from its own frozen result release.
  function releaseText(entry) {
    return entry.release
      ? t("board.note.release", { release: entry.release }) + (entry.frozen ? t("board.note.frozen", { date: entry.frozen }) : "")
      : null;
  }

  function renderBoard() {
    const columns = shownColumns(board.tab);
    board.tables.replaceChildren(...board.groups.flatMap((group) => renderTable(group, columns)));

    const g = board.groups[0];
    const sortColumn = allColumns.find((c) => c.field === board.sort.field);
    const note = [
      t("board.note.seeds", { n: g.seeds.length }),
      t(sortColumn.field === DEFAULT_SORT.field ? "board.note.sortedBy" : "board.note.sortedByTies", { name: colName(sortColumn) }),
      t("board.note.releases"),
      t("board.note.selfSim"),
      // Explains the asterisk of self-reported columns, whose tooltip phones cannot show.
      columns.some((c) => c.selfReported) ? t("board.note.selfReportedStar") : "",
    ];
    $("#board-note").textContent = note.filter(Boolean).join(" ");
    // The set's rollouts, compared task by task, open from here.
    $("#board-compare").hidden = !D.rollouts?.sets?.[board.suite];
    $("#board-compare").title = t("board.compareTitle");
    const hidden = availableColumns(board.tab).filter((c) => !c.core).length;
    // .seg sets display, which would override the hidden attribute.
    $("#board-full").style.display = hidden === 0 ? "none" : "";
    fullButton.setAttribute("aria-pressed", String(board.full));
    fullButton.textContent = board.full ? t("board.allMetricsShown") : t("board.allMetrics", { n: hidden });
    fullButton.title = board.full ? t("board.keyMetricsTitle") : t("board.allMetricsTitle");
    renderDefs();
  }

  function renderDefs() {
    const tab = board.tab;
    $("#board-defs-intro").textContent = t("board.defsIntro", { name: tabName(tab), intro: tabIntro(tab) });
    $("#board-defs").replaceChildren(
      ...availableColumns(tab).flatMap((column) => {
        const dir = column.better ? (column.better === "up" ? " ↑" : " ↓") : "";
        return [
          el("dt", {}, colName(column) + dir, column.unit ? el("span", { class: "col-unit", text: column.unit }) : ""),
          el("dd", {}, column.scope ? el("strong", { text: colScope(column) }) : "", " ", colDef(column)),
        ];
      })
    );
  }

  /* Builds the segment buttons once and returns a refresher that re-labels them after a
   * language switch (the buttons themselves, and their listeners, stay put). */
  function segment(container, items, isOn, onPick, nameOf) {
    const buttons = items.map((item) => {
      const button = el("button", { class: "seg-btn", type: "button", text: nameOf(item) });
      button.addEventListener("click", () => {
        onPick(item);
        for (const [b, it] of buttons) b.setAttribute("aria-pressed", String(isOn(it)));
        renderBoard();
      });
      return [button, item];
    });
    for (const [b, it] of buttons) b.setAttribute("aria-pressed", String(isOn(it)));
    container.replaceChildren(...buttons.map(([b]) => b));
    return () => {
      for (const [b, it] of buttons) b.textContent = nameOf(it);
    };
  }

  function renderGroupLine() {
    const g = board.groups[0];
    const seeds =
      g.seeds.length > 1
        ? t("board.group.seeds", { a: g.seeds[0], b: g.seeds[g.seeds.length - 1] })
        : t("board.group.seed", { a: g.seeds[0] });
    // With several robots, each table's heading names its robot.
    const shared = (value) => new Set(board.groups.map(value)).size === 1;
    const parts = [suiteLabel(g.suite), shared((x) => x.robot) && groupRobotLabel(g), g.condition, g.backend, seeds];
    if (g.protocol_id && shared((x) => x.protocol_id))
      parts.push(t("board.group.protocol", { id: g.protocol_id.slice(0, 8) }));
    $("#board-group").textContent = parts.filter(Boolean).join(" · ");
  }

  const fullButton = el("button", { class: "seg-btn", type: "button" });
  fullButton.addEventListener("click", () => {
    board.full = !board.full;
    renderBoard();
  });
  $("#board-full").replaceChildren(fullButton);

  const refreshMetricTabs = segment(
    $("#board-metrics"),
    BOARD_TABS,
    (tab) => tab === board.tab,
    (tab) => (board.tab = tab),
    (tab) => tabName(tab)
  );
  // The dataset tabs follow the selected task set; switching sets rebuilds them.
  let refreshDatasetTabs;
  function datasetTabs() {
    const datasets = [{ key: "all", name: "All" }, ...(setOfSuite(board.suite) || D.sets[0]).datasets];
    if (!datasets.some((ds) => ds.key === board.dataset)) board.dataset = "all";
    refreshDatasetTabs = segment(
      $("#board-datasets"),
      datasets,
      (ds) => ds.key === board.dataset,
      (ds) => (board.dataset = ds.key),
      (ds) => (ds.key === "all" ? t("board.all") : ds.name)
    );
  }
  datasetTabs();
  const setName = (suite) => setOfSuite(suite)?.name ?? suite;
  const refreshSetTabs = segment(
    $("#board-sets"),
    boardSuites,
    (suite) => suite === board.suite,
    (suite) => {
      board.suite = suite;
      board.groups = groupsOf(suite);
      if (board.sort.field === "online_control_time_ratio" && setOfSuite(suite)?.key !== "set1")
        board.sort = { ...DEFAULT_SORT };
      datasetTabs();
      renderGroupLine();
    },
    (suite) => setName(suite)
  );
  // A single task set needs no switch (.seg sets display, which would override the hidden attribute).
  if (boardSuites.length < 2) $("#board-sets").style.display = "none";
  renderGroupLine();
  renderBoard();

  /* ---------- News ---------- */

  function renderNews() {
    const news = (window.DRB_NEWS || [])
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 3);
    if (!news.length) return;
    const fmt = new Intl.DateTimeFormat(isZh() ? "zh-CN" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    $("#news-list").replaceChildren(
      ...news.map((item) => {
        const body = el("p", {}, isZh() && item.text_zh ? item.text_zh : item.text);
        if (item.link) {
          const external = !item.link.href.startsWith("#");
          const label = isZh() && item.link.label_zh ? item.link.label_zh : item.link.label;
          body.append(" ", el("a", { class: "more", href: item.link.href, rel: external ? "noopener" : null, text: label }));
        }
        return el("li", {}, el("time", { dateTime: item.date, text: fmt.format(new Date(`${item.date}T00:00:00Z`)) }), body);
      })
    );
    $("#news").hidden = false;
  }
  renderNews();

  /* ---------- Task gallery ---------- */

  const gallery = {
    tabs: $("#task-sets"),
    intro: $("#set-intro"),
    set: D.sets[0],
    setTabs: [],
    filters: $("#task-filters"),
    groups: $("#task-groups"),
    count: $("#task-count"),
    empty: $("#task-empty"),
    active: new Set(),
    cards: new Map(),
    chips: [],
    shown: tasksOf(D.sets[0]),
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

  function marksLabel(task) {
    return (
      D.attributes
        .filter((a) => task.flags.includes(a.key))
        .map((a) => attrName(a))
        .join(", ") || t("gallery.noAttr")
    );
  }

  function buildCard(task) {
    const marks = task.set.attributes
      ? el(
          "span",
          { class: "card-marks", role: "img", "aria-label": marksLabel(task) },
          ...D.attributes.map((a) => mark(a.key, task.flags.includes(a.key)))
        )
      : el("span");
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
        marks,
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

  for (const set of D.sets) {
    const title = el("span", { class: "set-title" });
    const stats = el("span", { class: "set-stats" });
    const tab = el("button", { class: "set-tab", type: "button" }, el("strong", { text: set.name }), title, stats);
    tab.addEventListener("click", () => {
      if (gallery.set === set) return;
      gallery.set = set;
      gallery.active.clear();
      for (const { chip } of gallery.chips) chip.setAttribute("aria-pressed", "false");
      paintSets();
      applyFilters();
    });
    gallery.setTabs.push({ set, tab, title, stats });
    gallery.tabs.append(tab);
  }

  /* The set tabs, the active set's introduction and its attribute counts; re-painted on a language switch. */
  function paintSets() {
    for (const { set, tab, title, stats } of gallery.setTabs) {
      tab.setAttribute("aria-pressed", String(set === gallery.set));
      title.textContent = setTitle(set);
      stats.textContent = setStats(set).join(" · ");
    }
    const set = gallery.set;
    const blurb = setBlurb(set);
    const link = set.blurb_link;
    const at = link ? blurb.indexOf(link.text) : -1;
    gallery.intro.replaceChildren(
      ...(at < 0
        ? [blurb]
        : [blurb.slice(0, at), el("a", { href: link.href, rel: "noopener", text: link.text }), blurb.slice(at + link.text.length)]),
      " ",
      el("a", { class: "more", href: set.docs, rel: "noopener", text: t("sets.docs") })
    );
    gallery.filters.hidden = !set.attributes;
    for (const { attribute, count } of gallery.chips) {
      count.textContent = String(tasksOf(set).filter((task) => task.flags.includes(attribute.key)).length);
    }
  }

  for (const attribute of D.attributes) {
    const nameNode = document.createTextNode(attrName(attribute));
    const count = el("span", { class: "n" });
    const chip = el(
      "button",
      { class: "chip", type: "button", "aria-pressed": "false", title: attrHint(attribute) },
      mark(attribute.key),
      nameNode,
      count
    );
    chip.addEventListener("click", () => {
      const on = !gallery.active.has(attribute.key);
      if (on) gallery.active.add(attribute.key);
      else gallery.active.delete(attribute.key);
      chip.setAttribute("aria-pressed", String(on));
      applyFilters();
    });
    gallery.chips.push({ attribute, chip, nameNode, count });
    gallery.filters.append(chip);
  }

  for (const ds of D.sets.flatMap((set) => set.datasets)) {
    const grid = el("div", { class: "grid" });
    const count = el("span", { class: "n" });
    const blurbEl = el("p", { text: dsBlurb(ds) });
    for (const task of tasks.filter((t) => t.ds === ds)) {
      const card = buildCard(task);
      gallery.cards.set(task, card);
      grid.append(card);
    }
    const group = el(
      "section",
      { class: "group", "aria-labelledby": `group-${ds.set.key}-${ds.key}` },
      el(
        "div",
        { class: "group-head" },
        el("h3", { id: `group-${ds.set.key}-${ds.key}`, text: ds.name }),
        blurbEl,
        count
      ),
      grid
    );
    ds.group = group;
    ds.count = count;
    ds.blurbEl = blurbEl;
    gallery.groups.append(group);
  }

  /* The count texts depend only on the filter state, so they are painted separately and
   * re-painted on a language switch without touching card visibility. */
  function paintGalleryCounts() {
    const matches = (task) => [...gallery.active].every((key) => task.flags.includes(key));
    const set = gallery.set;
    for (const ds of set.datasets) {
      const all = tasks.filter((t) => t.ds === ds);
      const n = all.filter(matches).length;
      ds.count.textContent = ds.size
        ? t("gallery.examplesOf", { n, all: fmtInt(ds.size) })
        : n === all.length
          ? t("gallery.allTasks", { n })
          : t("gallery.someOf", { n, all: all.length });
    }
    const n = gallery.shown.length;
    const all = tasksOf(set).length;
    gallery.count.textContent = set.total
      ? t("gallery.examplesOf", { n, all: fmtInt(set.total.tasks) })
      : n === all
        ? t("gallery.allTasks", { n })
        : t("gallery.someOfTasks", { n, all });
  }

  function applyFilters() {
    const wanted = [...gallery.active];
    const matches = (task) => task.set === gallery.set && wanted.every((key) => task.flags.includes(key));
    gallery.shown = tasks.filter(matches);
    for (const [task, card] of gallery.cards) card.hidden = !matches(task);
    for (const ds of D.sets.flatMap((set) => set.datasets)) {
      ds.group.hidden = !tasks.some((task) => task.ds === ds && matches(task));
    }
    paintGalleryCounts();
    gallery.empty.hidden = gallery.shown.length > 0;
  }
  paintSets();
  applyFilters();

  /* ---------- Task viewer ---------- */

  const viewer = {
    dialog: $("#viewer"),
    frame: $("#viewer-frame"),
    grid: $("#viewer-grid"),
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
    rollouts: $("#viewer-rollouts"),
    sources: $("#viewer-source"),
    refs: $("#viewer-refs"),
    rolloutText: $("#viewer-rollout"),
    list: [], // the tasks the viewer steps through
    index: 0,
    mode: null, // "3d", "video" or "compare": the visitor's choice, kept from task to task (null: comparison if offered, else 3D)
    source: null, // the method whose rollout is shown, or null for the demonstration; kept from task to task
    compare: null, // what the comparison shows (DEMO and methods), kept from task to task; null: the demonstration and the top 3
    relabel: [], // re-labels the comparison's panes after a language switch
    blobs: new Map(), // the open task's fetched videos, by address: switching panes on and off fetches nothing twice
    references: true, // under a rollout in 3D, the demonstration's hands and objects as translucent references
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
    viewer.scrub.setAttribute("aria-valuetext", t("clock.of", { a: seconds(time), b: seconds(duration) }));
    viewer.clock.textContent = `${time.toFixed(1).padStart(4, "0")} / ${seconds(duration)}`;
    viewer.play.setAttribute("aria-pressed", String(playing));
    viewer.play.setAttribute("aria-label", playing ? t("viewer.pause") : t("viewer.play"));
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

  /* ---------- Rollouts: methods' recorded rollouts of a set's tasks (rollouts.js) ----------
     The videos and 3D tracks are hosted on Hugging Face, at each address of rollouts.js (huggingface.co, then a
     mirror). A request goes first to the address that answered last; if that has not answered within
     HEAD_START_MS, or fails, the next one is tried as well, and the first to answer is used. A download that
     breaks off is retried from the next address. Large files come from Hugging Face's CDN, also through the
     mirror; from some networks its first connection takes several seconds, or a download breaks off. */
  const R = D.rollouts;
  const HEAD_START_MS = 4000;
  const ANSWER_TIMEOUT_MS = 30000; // for an address to answer (its headers); the download itself is not bounded
  let hostIndex = 0;

  function answer(path) {
    return new Promise((resolve, reject) => {
      const n = R.hosts.length;
      const started = new Set();
      const controllers = [];
      const timers = [];
      let failed = 0;
      let done = false;
      const start = (k) => {
        if (done || k >= n || started.has(k)) return;
        started.add(k);
        const i = (hostIndex + k) % n;
        const controller = new AbortController();
        controllers.push(controller);
        const timeout = setTimeout(() => controller.abort(), ANSWER_TIMEOUT_MS);
        timers.push(timeout, setTimeout(() => start(k + 1), HEAD_START_MS));
        fetch(`${R.hosts[i]}/${path}`, { signal: controller.signal })
          .then((response) => {
            clearTimeout(timeout);
            if (!response.ok) throw new Error(`${response.status} ${path}`);
            if (done) return;
            done = true;
            hostIndex = i;
            timers.forEach(clearTimeout);
            for (const other of controllers) if (other !== controller) other.abort();
            resolve(response);
          })
          .catch((error) => {
            clearTimeout(timeout);
            if (done) return;
            if (++failed === n) reject(error);
            else start(k + 1);
          });
      };
      start(0);
    });
  }

  /* A rollout file read as "blob", "arrayBuffer" or "json". */
  async function fetchRollout(path, as) {
    let failure;
    for (let attempt = 0; attempt < R.hosts.length; attempt++) {
      const response = await answer(path); // rejects once no address answers
      try {
        return await response[as]();
      } catch (error) {
        failure = error;
        hostIndex = (hostIndex + 1) % R.hosts.length;
      }
    }
    throw failure;
  }

  const robotAssets = new Map();
  function robotAsset(name) {
    if (!robotAssets.has(name)) {
      const base = `${D.media.base}/web3d/robots/${name}`;
      robotAssets.set(name, Promise.all([
        fetch(`${base}/robot.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText)))),
        fetch(`${base}/robot.bin.gz`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText)))),
      ]).catch((error) => {
        robotAssets.delete(name);
        throw error;
      }));
    }
    return robotAssets.get(name);
  }

  // The leaderboard's name of a method on a suite.
  function methodName(suite, method) {
    for (const group of L.groups) {
      if (group.suite !== suite) continue;
      const entry = group.entries.find((e) => e.method === method);
      if (entry) return entry.name;
    }
    return method;
  }

  /* The methods with a rollout of this task: { method, name, path, entry, set } in rollouts.js order. */
  function rolloutsOf(task) {
    const set = R?.sets?.[task.set.version];
    if (!set) return [];
    const key = `${task.ds.key}/${task.id}`;
    return Object.entries(set.methods)
      .filter(([, m]) => m.cases[key])
      .map(([method, m]) => ({ method, name: methodName(task.set.version, method), entry: m.cases[key], set,
                               path: `${m.path}/${task.ds.key}/${encodeURIComponent(task.id)}` }));
  }

  const yes = (value) => (value == null ? "–" : value >= 50 ? "✓" : "✗");

  /* The line under a rollout: which seed is shown and why, how it went, and where the files are. */
  function rolloutLine(rollout) {
    const e = rollout.entry;
    const parts = [
      t("viewer.rollout.seed", { method: rollout.name, seed: e.seed, n: e.seeds, auc: (e.auc ?? 0).toFixed(1) }),
      ["SR-Mean", "SR-Obj-Mean", "SR-Max", "SR-Obj-Max"].map((label) => `${label} ${yes(e.success[label])}`).join("  "),
    ];
    if (!e.video) parts.push(t("viewer.rollout.noFrames", { reason: endReason(e.reason) }));
    else if (e.end && !e.end.complete)
      parts.push(t("viewer.rollout.ended", { time: e.end.time_s.toFixed(1), reason: endReason(e.end.reason) }));
    parts.push(t("viewer.rollout.hosted"));
    return parts.join(" · ");
  }

  function endReason(reason) {
    const key = `viewer.rollout.reason.${reason}`;
    const text = t(key);
    return text === key ? reason ?? "" : text;
  }

  /* In a frame: why a rollout cannot be shown, with the address of its files. */
  function unavailableLabel(frame, rollout, key = "viewer.rollout.unreachable") {
    frame.replaceChildren();
    frame.classList.remove("is-3d", "is-loading");
    frame.classList.add("ph");
    // One line of text in the label's grid cell, so the link stays with the sentence.
    const text = el("span", {}, t(key, { reason: endReason(rollout.entry.reason) }));
    if (key === "viewer.rollout.unreachable")
      text.append(" ", el("a", { href: `${R.dataset}/tree/main/${rollout.path}`, rel: "noopener", text: t("viewer.rollout.link") }));
    frame.append(el("span", { class: "ph-label" }, text));
  }

  function rolloutUnavailable(frame, rollout, key) {
    unavailableLabel(frame, rollout, key);
    viewer.transport.hidden = true;
    viewer.refs.hidden = true;
  }

  /* A video of the open task as a blob address, fetched once while the task stays open. */
  function blobUrl(key, fetchIt) {
    if (!viewer.blobs.has(key)) {
      const promise = fetchIt().then((blob) => URL.createObjectURL(blob));
      promise.catch(() => viewer.blobs.delete(key));
      viewer.blobs.set(key, promise);
    }
    return viewer.blobs.get(key);
  }

  function dropBlobs() {
    for (const promise of viewer.blobs.values()) promise.then(URL.revokeObjectURL, () => {});
    viewer.blobs.clear();
  }

  /* ---------- Comparison: the demonstration and methods' rollouts of one task, side by side ----------
     Every video is rendered from the task's camera on the task's clock, so one transport drives them all:
     a clock of its own plays, pauses and seeks the videos and pulls back any that drift. A rollout that
     stopped early holds its last frame; one that has no frame says why. */
  const DEMO = "demo";
  const MAX_PANES = 6;

  // A suite's methods in the leaderboard's current order (its sort and dataset).
  function boardOrder(suite) {
    return [...new Set(groupsOf(suite).flatMap(sortedEntries).map((entry) => entry.method))];
  }

  function byBoard(task, rollouts) {
    const order = boardOrder(task.set.version);
    const rank = (r) => (order.includes(r.method) ? order.indexOf(r.method) : order.length);
    return [...rollouts].sort((a, b) => rank(a) - rank(b));
  }

  // The demonstration and the first methods of the leaderboard that have rollouts of the suite.
  function defaultCompare(suite) {
    const methods = R?.sets?.[suite]?.methods || {};
    return [DEMO, ...boardOrder(suite).filter((m) => methods[m]).slice(0, 3)];
  }

  /* The comparison's clock, with the interface of a 3D scene that the viewer's transport drives. */
  function compareClock(duration) {
    const videos = []; // [video, onTime(time, end)]
    let raf = 0;
    let last = null;
    let change = () => {};
    const sync = (hard) => {
      for (const [video, onTime] of videos) {
        if (video.readyState < 1) continue;
        const end = Math.max(video.duration - 0.001, 0);
        const target = Math.min(clock.time, end);
        const running = clock.playing && clock.time < end;
        // While playing, the videos run on their own and are pulled back only if they drift.
        if (Math.abs(video.currentTime - target) > (hard || !running ? 0.02 : 0.15)) video.currentTime = target;
        if (running && video.paused) video.play().catch(() => {});
        if (!running && !video.paused) video.pause();
        onTime?.(clock.time, end);
      }
    };
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (!clock.playing) return;
      if (last != null) clock.time += Math.min((now - last) / 1000, 0.1);
      last = now;
      const wrapped = clock.time >= duration;
      if (wrapped) clock.time = 0; // loops, as the single views do
      sync(wrapped);
      change();
    };
    const clock = {
      meta: true,
      time: 0,
      duration,
      playing: false,
      add(video, onTime) {
        videos.push([video, onTime]);
        video.addEventListener("loadedmetadata", () => sync(true));
      },
      play() {
        clock.playing = true;
        last = null;
        sync(true);
        change();
      },
      pause() {
        clock.playing = false;
        sync(true);
        change();
      },
      seek(time) {
        clock.time = Math.max(0, Math.min(time, duration));
        sync(true);
        change();
      },
      onChange(fn) {
        change = fn;
      },
      setReferences() {},
      resetView() {},
      dispose() {
        cancelAnimationFrame(raf);
        for (const [video] of videos) video.pause();
      },
    };
    raf = requestAnimationFrame(tick);
    return clock;
  }

  /* One pane: a frame, and under it the name, the shown seed and how it went, and a way into 3D. */
  function comparePane(task, rollout, clock, token) {
    const frame = el("div", { class: "frame" });
    const name = el("span", { class: "pane-name" });
    const stats = el("span", { class: "pane-stats" });
    const caption = el("figcaption", { class: "pane-cap" }, name, stats);
    const pane = el("figure", { class: "pane" }, frame, caption);
    const offer3d = has3d(task) && (!rollout || rollout.entry.track);
    let open3d = null;
    if (offer3d) {
      open3d = el("button", { type: "button", class: "link-button pane-3d" });
      open3d.addEventListener("click", () => {
        const resume = viewerPosition();
        viewer.mode = "3d";
        viewer.source = rollout ? rollout.method : null;
        showInViewer(viewer.index, resume);
      });
      caption.append(open3d);
    }
    const stop = rollout?.entry.end && !rollout.entry.end.complete ? el("span", { class: "pane-stop" }) : null;
    const label = () => {
      if (open3d) {
        open3d.textContent = t("viewer.compare.open3d");
        open3d.title = t("viewer.compare.open3dTitle");
      }
      if (!rollout) {
        name.textContent = t("viewer.source.demo");
        stats.textContent = seconds(task.duration);
        return;
      }
      const e = rollout.entry;
      name.textContent = rollout.name;
      stats.textContent = [
        t("viewer.compare.stats", { seed: e.seed, auc: (e.auc ?? 0).toFixed(1) }),
        ...["SR-Mean", "SR-Obj-Mean"].map((key) => `${key} ${yes(e.success[key])}`),
      ].join(" · ");
      pane.title = rolloutLine(rollout);
      if (stop) stop.textContent = t("viewer.rollout.ended", { time: e.end.time_s.toFixed(1), reason: endReason(e.end.reason) });
    };
    label();
    viewer.relabel.push(label);

    if (rollout && !rollout.entry.video) {
      unavailableLabel(frame, rollout, "viewer.rollout.noVideo");
      return pane;
    }
    const video = el("video", { muted: true, playsInline: true, preload: "auto" });
    frame.classList.add("is-loading");
    frame.append(video, el("span", { class: "pane-loading", text: t("viewer.compare.loading") }));
    if (stop) frame.append(stop);
    const url = rollout
      ? blobUrl(rollout.path, () => fetchRollout(`${rollout.path}/video.mp4`, "blob"))
      : blobUrl(mediaUrl("human", task, "mp4"), () =>
          fetch(mediaUrl("human", task, "mp4")).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.statusText)))));
    url.then(
      (src) => {
        if (token !== viewer.token) return;
        video.src = src;
        video.addEventListener("loadeddata", () => frame.classList.remove("is-loading"), { once: true });
      },
      (error) => {
        console.error(error);
        if (token !== viewer.token) return;
        rollout ? unavailableLabel(frame, rollout) : frame.replaceChildren();
      }
    );
    clock.add(video, stop ? (time, end) => stop.classList.toggle("on", time >= end - 0.05) : null);
    return pane;
  }

  function showCompare(task, rollouts, resume) {
    const token = viewer.token;
    const keys = viewer.compare;
    const shown = [
      ...(keys.includes(DEMO) ? [null] : []),
      ...byBoard(task, rollouts).filter((r) => keys.includes(r.method)),
    ];
    const clock = (viewer.scene = compareClock(task.duration));
    viewer.relabel = [];
    const n = shown.length;
    const cols = n <= 3 ? n : n === 4 ? 2 : 3;
    viewer.grid.style.setProperty("--cols-narrow", Math.min(n, 2));
    viewer.grid.style.setProperty("--rows", Math.ceil(n / cols));
    viewer.grid.style.setProperty("--cols", cols);
    viewer.grid.replaceChildren(...shown.map((rollout) => comparePane(task, rollout, clock, token)));
    clock.onChange(paintViewerClock);
    if (resume) clock.seek(resume.time);
    if (resume ? resume.playing : !reducedMotion) clock.play();
    paintViewerClock();
  }

  function showRolloutVideo(task, rollout, resume) {
    const frame = viewer.frame;
    const token = viewer.token;
    frame.replaceChildren();
    frame.classList.remove("ph");
    if (!rollout.entry.video) return rolloutUnavailable(frame, rollout, "viewer.rollout.noVideo");
    const video = el("video", { controls: true, muted: true, loop: true, playsInline: true,
                                autoplay: resume ? resume.playing : true });
    frame.append(video);
    fetchRollout(`${rollout.path}/video.mp4`, "blob")
      .then((blob) => {
        if (token !== viewer.token) return;
        if (resume) video.addEventListener("loadedmetadata", () => (video.currentTime = resume.time), { once: true });
        video.src = URL.createObjectURL(blob);
      })
      .catch((error) => {
        console.error(error);
        if (token === viewer.token) rolloutUnavailable(frame, rollout);
      });
  }

  /* The rollout over the open 3D scene. */
  async function addRollout(view, rollout) {
    const [track, trackData, [robot, robotData]] = await Promise.all([
      fetchRollout(`${rollout.path}/track.json`, "json"),
      fetchRollout(`${rollout.path}/track.bin.gz`, "arrayBuffer"),
      robotAsset(rollout.set.robot),
    ]);
    await view.showRollout({ track, trackData, robot, robotData, references: rollout.set.references });
    view.setReferences(viewer.references);
  }

  function showVideo(task, resume) {
    const video = fillFrameWhole(viewer.frame, "human", task, t("viewer.phVideo", { dur: seconds(task.duration) }), {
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
      text: t(coarsePointer ? "viewer.dragPinch" : "viewer.dragScroll"),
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
  async function show3d(task, resume, rollout = null) {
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
      if (rollout) {
        try {
          await addRollout(view, rollout);
        } catch (error) {
          console.error(error);
          if (token !== viewer.token) return;
          clearViewer();
          rolloutUnavailable(frame, rollout);
          return;
        }
      }
    } catch (error) {
      console.error(error);
      if (token !== viewer.token) return;
      clearViewer(); // no WebGL, or the scene failed: the video instead
      frame.classList.remove("is-3d", "is-loading");
      viewer.transport.hidden = true;
      rollout ? showRolloutVideo(task, rollout, resume) : showVideo(task, resume);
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
      status.textContent = view.showingTrace ? t("viewer.tracing", { n: Math.floor(view.samples) }) : "";
      status.classList.toggle("on", view.showingTrace);
      requestAnimationFrame(report);
    };
    report();
  }

  /* What the viewer shows of a task: the methods with rollouts, the view (the visitor's choice where the
     task offers it), and in a single view the rollout shown, if any. */
  function viewOf(task) {
    const rollouts = rolloutsOf(task);
    let mode = viewer.mode ?? (rollouts.length ? "compare" : "3d");
    if (mode === "compare" && !rollouts.length) mode = "3d";
    const rollout = mode === "compare" ? null : rollouts.find((r) => r.method === viewer.source) ?? null;
    const offer3d = has3d(task) && (!rollout || rollout.entry.track);
    if (mode === "3d" && !offer3d) mode = "video";
    return { rollouts, mode, rollout, offer3d };
  }

  /* resume, from viewerPosition(), continues at that moment; a newly opened task starts at its beginning. */
  function showInViewer(index, resume = null) {
    const list = viewer.list;
    const previous = list[viewer.index];
    viewer.index = (index + list.length) % list.length;
    const task = list[viewer.index];
    clearViewer();
    closePicker();
    if (task !== previous) dropBlobs();
    // The bar shows where the view will start, also while a 3D scene is still loading.
    paintClockAt(resume ? resume.time : 0, task.duration, resume ? resume.playing : !reducedMotion);
    viewer.frame.classList.remove("is-3d", "is-loading", "ph");
    const { rollouts, mode, rollout, offer3d } = viewOf(task);
    if (mode === "compare" && !viewer.compare) viewer.compare = defaultCompare(task.set.version);
    const compare = mode === "compare";
    viewer.dialog.classList.toggle("is-compare", compare);
    viewer.frame.hidden = compare;
    viewer.grid.hidden = !compare;
    viewer.grid.replaceChildren();
    if (!compare) viewer.frame.replaceChildren();
    viewer.controls.hidden = !offer3d && !rollouts.length;
    viewer.transport.hidden = mode === "video";
    $("#viewer-reset").hidden = compare;
    for (const button of viewer.modes) {
      const offered = { "3d": offer3d, video: true, compare: rollouts.length > 0 }[button.dataset.mode];
      button.hidden = !offered;
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    }
    renderSources(task, rollouts, rollout, mode);
    if (compare) showCompare(task, rollouts, resume);
    else if (mode === "3d") show3d(task, resume, rollout);
    else if (rollout) showRolloutVideo(task, rollout, resume);
    else showVideo(task, resume);
    viewer.dataset.textContent = D.sets.length > 1 ? `${task.set.name} · ${task.ds.name}` : task.ds.name;
    viewer.id.textContent = task.id;
    viewer.id.title = task.id;
    viewer.tags.replaceChildren(...tags(task));
    viewer.pos.textContent = `${viewer.index + 1} / ${list.length}`;
    if (viewer.dialog.open) writeHash();
  }

  /* For tasks with rollouts: in a single view the demonstration / method switch, in the comparison the
     toggles of what is shown side by side; then the line about what is shown. */
  function renderSources(task, rollouts, rollout, mode) {
    viewer.rollouts.hidden = !rollouts.length;
    if (!rollouts.length) return;
    const compare = mode === "compare";
    const items = [{ method: null, name: t("viewer.source.demo") }, ...byBoard(task, rollouts)];
    const keyOf = (item) => item.method ?? DEMO;
    const full = compare && items.filter((item) => viewer.compare.includes(keyOf(item))).length >= MAX_PANES;
    viewer.sources.setAttribute("aria-label", t(compare ? "viewer.compare.aria" : "viewer.source.aria"));
    viewer.sources.classList.toggle("is-multi", compare);
    viewer.sources.replaceChildren(...items.map((item) => {
      const on = compare ? viewer.compare.includes(keyOf(item)) : item.method === (rollout?.method ?? null);
      const button = el("button", { class: "seg-btn", type: "button", text: item.name, "aria-pressed": String(on) });
      if (compare && full && !on) {
        button.disabled = true;
        button.title = t("viewer.compare.max", { n: MAX_PANES });
      }
      button.addEventListener("click", () => {
        const resume = viewerPosition();
        if (compare) {
          const key = keyOf(item);
          if (on && viewer.compare.length <= 1) return; // something stays shown
          viewer.compare = on ? viewer.compare.filter((k) => k !== key) : [...viewer.compare, key];
        } else {
          if (on) return;
          viewer.source = item.method;
        }
        showInViewer(viewer.index, resume);
      });
      return button;
    }));
    viewer.refs.hidden = !(rollout && mode === "3d");
    viewer.refs.textContent = t("viewer.references");
    viewer.refs.title = t("viewer.referencesTitle");
    viewer.refs.setAttribute("aria-pressed", String(viewer.references));
    viewer.rolloutText.hidden = !compare && !rollout;
    viewer.rolloutText.textContent = compare ? t("viewer.compare.note") : rollout ? rolloutLine(rollout) : "";
  }

  function openViewer(task) {
    viewer.list = gallery.shown;
    showInViewer(viewer.list.indexOf(task));
    openDialog();
  }

  /* From the leaderboard: the set's tasks with rollouts (of the dataset it shows), compared one by one,
     starting with the demonstration and the leaderboard's first three methods. */
  function openCompare(suite) {
    const set = setOfSuite(suite);
    if (!set) return;
    viewer.list = tasksOf(set).filter((task) =>
      (board.dataset === "all" || task.ds.key === board.dataset) && rolloutsOf(task).length);
    if (!viewer.list.length) return;
    viewer.mode = "compare";
    viewer.compare = defaultCompare(suite);
    viewer.index = -1; // a new task: its videos are fetched
    showInViewer(0);
    openDialog();
  }
  $("#board-compare").addEventListener("click", () => openCompare(board.suite));

  function openDialog() {
    viewer.dialog.showModal();
    writeHash();
  }

  /* ---------- The open task in the address: #task/<suite>/<dataset>/<id>?view=<view>&show=<a,b> ---------- */
  function writeHash() {
    const task = viewer.list[viewer.index];
    if (!task) return;
    const { mode } = viewOf(task);
    const show = mode === "compare" ? viewer.compare : viewer.source ? [viewer.source] : [];
    const query = `view=${mode}` + (show.length ? `&show=${show.map(encodeURIComponent).join(",")}` : "");
    history.replaceState(null, "", `#task/${task.set.version}/${task.ds.key}/${encodeURIComponent(task.id)}?${query}`);
  }

  function clearHash() {
    if (location.hash.startsWith("#task/")) history.replaceState(null, "", location.pathname + location.search);
  }

  function openFromHash() {
    const match = location.hash.match(/^#task\/([^/]+)\/([^/]+)\/([^?]+)(?:\?(.*))?$/);
    const set = match && setOfSuite(decodeURIComponent(match[1]));
    if (!set) return;
    const id = decodeURIComponent(match[3]);
    const task = tasksOf(set).find((one) => one.ds.key === match[2] && one.id === id);
    if (!task) return;
    const query = new URLSearchParams(match[4] || "");
    const view = query.get("view");
    const methods = R?.sets?.[set.version]?.methods || {};
    const show = (query.get("show") || "").split(",").filter((key) => key === DEMO || methods[key]);
    if (["3d", "video", "compare"].includes(view)) viewer.mode = view;
    if (view === "compare" && show.length) viewer.compare = [...new Set(show)].slice(0, MAX_PANES);
    else if (view !== "compare" && show[0] && show[0] !== DEMO) viewer.source = show[0];
    viewer.list = tasksOf(set);
    viewer.index = -1;
    showInViewer(viewer.list.indexOf(task));
    openDialog();
  }

  /* ---------- Task picker: the viewer's tasks by dataset, with the compared methods' results ---------- */
  const picker = {
    root: $("#viewer-picker"),
    list: $("#viewer-picker-list"),
    search: $("#viewer-search"),
    button: $("#viewer-pick"),
  };

  // The methods whose results the picker shows: those compared, in the leaderboard's order.
  function pickerMethods(task) {
    const set = R?.sets?.[task.set.version];
    if (!set) return [];
    const keys = viewer.compare ?? defaultCompare(task.set.version);
    const order = boardOrder(task.set.version);
    const rank = (method) => (order.includes(method) ? order.indexOf(method) : order.length);
    return keys
      .filter((method) => set.methods[method])
      .sort((a, b) => rank(a) - rank(b))
      .map((method) => ({ name: methodName(task.set.version, method), cases: set.methods[method].cases }));
  }

  function renderPicker() {
    const list = viewer.list;
    const methods = pickerMethods(list[viewer.index]);
    picker.list.style.setProperty("--m", methods.length);
    const rows = [];
    if (methods.length)
      rows.push(el("div", { class: "pick-head", "aria-hidden": "true" }, el("span"), el("span"),
        ...methods.map((m) => el("span", { class: "pick-col", text: m.name, title: m.name }))));
    let group = null;
    list.forEach((task, i) => {
      const label = D.sets.length > 1 ? `${task.set.name} · ${task.ds.name}` : task.ds.name;
      if (label !== group) {
        group = label;
        rows.push(el("div", { class: "pick-group", text: label }));
      }
      const key = `${task.ds.key}/${task.id}`;
      const marks = methods.map((m) => {
        const e = m.cases[key];
        if (!e) return el("span", { class: "pick-mark", text: "–" });
        const sr = yes(e.success["SR-Mean"]);
        const auc = (e.auc ?? 0).toFixed(1);
        return el("span", {
          class: `pick-mark ${sr === "✓" ? "ok" : "no"}`,
          text: `${sr} ${auc}`,
          title: e.video ? t("viewer.pickMark", { method: m.name, sr, auc }) : t("viewer.pickNoFrames", { method: m.name }),
        });
      });
      const row = el("button", {
        type: "button", class: "pick-row", role: "option", "aria-selected": String(i === viewer.index),
        "data-search": `${task.id} ${task.ds.name}`.toLowerCase(),
      }, el("code", { text: task.id, title: task.id }), el("span", { class: "pick-dur", text: seconds(task.duration) }), ...marks);
      row.addEventListener("click", () => showInViewer(i));
      rows.push(row);
    });
    rows.push(el("p", { class: "pick-empty", text: t("viewer.pickEmpty") }));
    picker.list.replaceChildren(...rows);
    filterPicker();
  }

  function filterPicker() {
    const query = picker.search.value.trim().toLowerCase();
    let header = null;
    let inGroup = 0;
    let total = 0;
    const closeGroup = () => header && (header.hidden = inGroup === 0);
    for (const node of picker.list.children) {
      if (node.classList.contains("pick-group")) {
        closeGroup();
        header = node;
        inGroup = 0;
      } else if (node.classList.contains("pick-row")) {
        const on = !query || node.dataset.search.includes(query);
        node.hidden = !on;
        inGroup += on;
        total += on;
      }
    }
    closeGroup();
    picker.list.querySelector(".pick-empty").hidden = total > 0;
  }

  const visibleRows = () => [...picker.list.querySelectorAll(".pick-row:not([hidden])")];

  function openPicker() {
    // Just above the task line, over the frames.
    const meta = viewer.dialog.querySelector(".viewer-meta");
    picker.root.style.bottom = `${meta.offsetParent.clientHeight - meta.offsetTop + 8}px`;
    picker.root.style.maxHeight = `${Math.min(560, Math.max(meta.offsetTop - 16, 220))}px`;
    picker.search.value = "";
    renderPicker();
    picker.root.hidden = false;
    picker.button.setAttribute("aria-expanded", "true");
    picker.list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
    if (!coarsePointer) picker.search.focus();
  }

  function closePicker() {
    if (picker.root.hidden) return;
    picker.root.hidden = true;
    picker.button.setAttribute("aria-expanded", "false");
  }

  picker.button.addEventListener("click", () => (picker.root.hidden ? openPicker() : closePicker()));
  picker.search.addEventListener("input", filterPicker);
  picker.root.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target === picker.search) {
      visibleRows()[0]?.click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const rows = visibleRows();
    const at = rows.indexOf(document.activeElement);
    const next = event.key === "ArrowDown" ? Math.min(at + 1, rows.length - 1) : at - 1;
    (next < 0 ? picker.search : rows[next])?.focus();
  });
  // Escape and a click elsewhere close the picker, not the viewer.
  viewer.dialog.addEventListener("cancel", (event) => {
    if (picker.root.hidden) return;
    event.preventDefault();
    closePicker();
    picker.button.focus();
  });
  viewer.dialog.addEventListener("pointerdown", (event) => {
    if (!picker.root.hidden && !picker.root.contains(event.target) && !picker.button.contains(event.target)) closePicker();
  });

  $("#viewer-prev").addEventListener("click", () => showInViewer(viewer.index - 1));
  $("#viewer-next").addEventListener("click", () => showInViewer(viewer.index + 1));
  $("#viewer-close").addEventListener("click", () => viewer.dialog.close());
  viewer.dialog.addEventListener("keydown", (event) => {
    if (event.target.matches?.("input") || picker.root.contains(event.target)) return; // arrows move the scrub bar
    if (event.key === "ArrowLeft") showInViewer(viewer.index - 1);
    if (event.key === "ArrowRight") showInViewer(viewer.index + 1);
  });
  viewer.dialog.addEventListener("click", (event) => {
    if (event.target === viewer.dialog) viewer.dialog.close();
  });
  viewer.dialog.addEventListener("close", () => {
    clearViewer();
    viewer.frame.replaceChildren();
    viewer.grid.replaceChildren();
    dropBlobs();
    closePicker();
    clearHash();
    viewer.index = -1; // reopening fetches again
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
  viewer.refs.addEventListener("click", () => {
    viewer.references = !viewer.references;
    viewer.refs.setAttribute("aria-pressed", String(viewer.references));
    viewer.scene?.setReferences(viewer.references);
  });
  for (const button of viewer.modes) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      const resume = viewerPosition();
      viewer.mode = button.dataset.mode;
      showInViewer(viewer.index, resume);
    });
  }

  /* Labels only: a language switch re-labels the open viewer without touching playback
   * or the scene. The path-tracing status line and the clock refresh on their own next
   * frame / paint, as their loops read t() each time. */
  function refreshViewer() {
    if (!viewer.dialog.open) return;
    const task = viewer.list[viewer.index];
    if (task) {
      viewer.tags.replaceChildren(...tags(task));
      const { rollouts, mode, rollout } = viewOf(task);
      // A 3D view that fell back to video has no references to toggle.
      renderSources(task, rollouts, rollout, mode === "3d" && !viewer.frame.classList.contains("is-3d") ? "video" : mode);
      for (const label of viewer.relabel) label();
      if (!picker.root.hidden) renderPicker();
      for (const node of viewer.grid.querySelectorAll(".pane-loading")) node.textContent = t("viewer.compare.loading");
      const ph = viewer.frame.querySelector(".ph-label");
      if (ph) ph.textContent = t("viewer.phVideo", { dur: seconds(task.duration) });
    }
    const ballCap = viewer.frame.querySelector(".trackball-caption");
    if (ballCap) ballCap.textContent = t(coarsePointer ? "viewer.dragPinch" : "viewer.dragScroll");
    if (viewer.scene?.meta) paintViewerClock();
    else {
      // Video view: re-label the transport with the values the open video already has.
      const video = viewer.frame.querySelector("video");
      if (video) {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : task?.duration ?? 0;
        paintClockAt(video.currentTime || 0, duration, !video.paused && !video.ended);
      }
    }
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

  const todoLinks = [...document.querySelectorAll("a[data-todo]")];
  function labelTodoLinks() {
    for (const link of todoLinks) link.title = t("misc.linkTodo");
  }
  for (const link of todoLinks) {
    link.setAttribute("aria-disabled", "true");
    link.addEventListener("click", (event) => event.preventDefault());
  }
  labelTodoLinks();

  function renderFooterSources() {
    $("#footer-sources").replaceChildren(
      ...sources.flatMap((ds, i) => [
        i === 0 ? "" : i === sources.length - 1 ? t("footer.and") : t("footer.comma"),
        el("a", { href: ds.url, text: ds.name, rel: "noopener" }),
      ])
    );
  }
  renderFooterSources();

  /* ---------- Language switch ----------
   * Re-render every dynamic region in the new language. The state (active metric tab,
   * dataset filter, table sort, selected chips, carousel position, playback, the open
   * viewer) lives in module-level objects and survives. Rebuilt parts (table, tab
   * buttons' text) rebind their own listeners on rebuild; parts that stay in place are
   * only re-labelled, so no listener is ever bound twice. */
  function refreshGallery() {
    for (const { attribute, chip, nameNode } of gallery.chips) {
      nameNode.textContent = attrName(attribute);
      chip.title = attrHint(attribute);
    }
    for (const [task, card] of gallery.cards) {
      card.querySelector(".card-marks")?.setAttribute("aria-label", marksLabel(task));
    }
    for (const ds of D.sets.flatMap((set) => set.datasets)) ds.blurbEl.textContent = dsBlurb(ds);
    paintSets();
    paintGalleryCounts();
  }

  function onLangChange() {
    labelThemeButton();
    renderNews();
    labelCompare(); // slide labels and captions; playback is not touched
    setPlaying(stage.playing); // refresh the play/pause aria-label
    paintClock();
    refreshMetricTabs();
    refreshSetTabs();
    refreshDatasetTabs();
    renderGroupLine();
    renderBoard(); // header, rows, note, defs; tab/sort state kept in `board`
    refreshGallery();
    labelTodoLinks();
    renderFooterSources();
    refreshViewer();
  }
  document.addEventListener("drb:lang", onLangChange);
  openFromHash();
})();
