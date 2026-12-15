/* Site data: the task sets, their datasets and tasks, and where media lives.
 *
 * A set lists every task (set 1) or, when it is too large to show, a few examples with the
 * dataset's full task count in `size` and the set's totals in `total` (set 3).
 *
 * Task rows:
 *   [sequence id, attributes, reference duration in seconds]
 * attributes is a string of flags: b = bimanual, m = multi-object,
 * a = articulated object, i = in-hand; a set without `attributes: true` leaves it empty.
 *
 * Media is looked up by convention, relative to media.base:
 *   human/<dataset>/<sequence id>.mp4           every task, 16:9
 *   compare/human/<dataset>/<sequence id>.mp4   the tasks listed in comparison, square
 *   compare/robot/<dataset>/<sequence id>.mp4   the robot rollouts of the same tasks, square
 * each with <sequence id>.jpg, its poster, and <sequence id>.start.jpg, its first frame, and
 *   web3d/<dataset>/<sequence id>/      a task's 3D scene for the viewer (scene.json, data.bin.gz)
 * Which of these files exist is listed in media.js, which tools/sync_media.py generates;
 * anything not listed there is drawn as a placeholder and requests nothing.
 */
window.DRB = {
  media: {
    base: "assets/media",
    human: [],
    "compare/human": [],
    "compare/robot": [],
    web3d: [],
  },

  attributes: [
    { key: "b", name: "Bimanual", hint: "Each hand touches an object",
      name_zh: "双手协作", hint_zh: "每只手各接触一个物体" },
    { key: "m", name: "Multi-object", hint: "Two or more objects are manipulated",
      name_zh: "多物体", hint_zh: "同时操作两个或更多物体" },
    { key: "a", name: "Articulated", hint: "An object joint moves during the task",
      name_zh: "含关节机构", hint_zh: "任务过程中物体的一个关节发生运动" },
    { key: "i", name: "In-hand", hint: "The fingers change how a held object sits in the hand",
      name_zh: "掌内", hint_zh: "手指改变所持物体在掌内的姿态" },
  ],

  robot: "Sharpa Wave",

  // The human / robot comparison at the top: tasks of set 1, one slide per entry, in this order.
  comparison: [
    ["oakink2", "scene_03__A004++seq__30dbe27df1594aeb88dc__2023-04-26-19-57-17__st07"],
    ["arctic", "s07-notebook_use_01"],
    ["taco", "seq_20231005_018"],
    ["dexterhand", "Cuboid_00_16200"],
    ["oakink2", "scene_01__A005++seq__529d7c756240d5a9d5b3__2023-04-24-18-30-05__st06"],
  ],

  sets: [
    {
      key: "set1",
      name: "Set 1",
      title: "50 diverse and challenging tasks",
      title_zh: "50 个多样且有挑战性的任务",
      blurb: "Ten human demonstrations from each of five datasets, chosen to be diverse and challenging yet physically feasible. It has a leaderboard.",
      blurb_zh: "5 个数据集各 10 段人类演示，选取时兼顾多样性、挑战性与物理可行性。设有排行榜。",
      version: "v0.4",
      docs: "https://github.com/DexRetargetBench/h2r-bench/blob/main/docs/suites/set1.md",
      attributes: true,
      // Order follows the paper's teaser figure.
      datasets: [
        {
          key: "arctic",
          name: "ARCTIC",
          blurb: "Articulated objects, opened and operated with two hands",
          blurb_zh: "双手开启并操作的含关节机构物体",
          url: "https://arctic.is.tue.mpg.de/",
          tasks: [
            ["s01-box_use_01", "ba", 29.6],
            ["s07-capsulemachine_use_02", "ba", 25.533],
            ["s01-espressomachine_use_02", "ba", 21.933],
            ["s01-ketchup_use_02", "ba", 25.6],
            ["s06-laptop_use_01_retake", "ba", 23.533],
            ["s04-microwave_use_02", "ba", 27.133],
            ["s01-mixer_use_01", "ba", 21.233],
            ["s07-notebook_use_01", "ba", 23.6],
            ["s10-phone_use_01_retake", "ba", 24.6],
            ["s04-waffleiron_use_02", "ba", 24.633],
          ],
        },
        {
          key: "oakink2",
          name: "OakInk2",
          blurb: "Two objects used together in everyday tasks",
          blurb_zh: "日常任务中协同使用的两个物体",
          url: "https://oakink.net/v2/",
          tasks: [
            ["scene_01__A003++seq__72bb97aefd7eff0c878f__2023-04-16-10-40-36__st00", "bm", 24.567],
            ["scene_03__A004++seq__30dbe27df1594aeb88dc__2023-04-26-19-57-17__st07", "bmi", 7.667],
            ["scene_01__A004++seq__29b5a6c10c68857d1431__2023-04-28-19-00-55__st00", "bm", 19.167],
            ["scene_02__A007++seq__79e821de8b915a202231__2023-04-19-09-48-20__st01", "bm", 5.533],
            ["scene_02__A001++seq__fc88d84bc8391e22a7e1__2023-04-15-19-24-52__st00", "bm", 27.433],
            ["scene_01__A001++seq__b29ee6fc3a226cd716ec__2023-04-27-19-39-19__st00", "bm", 25.0],
            ["scene_01__A001++seq__b29ee6fc3a226cd716ec__2023-04-27-19-39-19__st01", "bm", 15.533],
            ["scene_03__A004++seq__20aed35da30d4b869590__2023-04-22-18-45-27__st00", "bm", 10.8],
            ["scene_01__A005++seq__529d7c756240d5a9d5b3__2023-04-24-18-30-05__st06", "mai", 7.333],
            ["scene_04__A005++seq__5d49e661a8fd8b21f4e1__2023-04-25-20-21-13__st03", "bm", 6.233],
          ],
        },
        {
          key: "taco",
          name: "TACO",
          blurb: "A tool in one hand acting on an object in the other",
          blurb_zh: "一只手持工具作用于另一只手中的物体",
          url: "https://taco2024.github.io/",
          tasks: [
            ["seq_20230930_121", "bm", 6.567],
            ["seq_20231103_190", "bm", 3.467],
            ["seq_20231002_063", "bm", 2.8],
            ["seq_20231005_018", "bmi", 4.267],
            ["seq_20231031_116", "bm", 4.5],
            ["seq_20231103_139", "bm", 4.367],
            ["seq_20231031_174", "bm", 3.967],
            ["seq_20231104_133", "b", 4.833],
            ["seq_20231010_188", "bm", 5.333],
            ["seq_20231020_088", "bm", 3.6],
          ],
        },
        {
          key: "hot3d",
          name: "HOT3D",
          blurb: "Single rigid objects handled with both hands",
          blurb_zh: "双手操作的单一刚体物体",
          url: "https://facebookresearch.github.io/hot3d/",
          tasks: [
            ["P0001_8d136980_seg016", "b", 3.5],
            ["P0001_9b6feab7_seg017", "b", 5.033],
            ["P0001_a9d6c83d_seg017", "b", 5.067],
            ["P0001_b2bcbe28_seg015", "b", 7.3],
            ["P0003_ebdc6ff7_seg001", "b", 13.7],
            ["P0010_086ff32a_seg002", "b", 8.833],
            ["P0011_cd22f5e0_seg006", "b", 7.2],
            ["P0013_a2b36677_seg007", "b", 6.2],
            ["P0018_a74d82ff_seg010", "b", 5.567],
            ["P0018_3271b3c2_seg004", "b", 6.4],
          ],
        },
        {
          key: "dexterhand",
          name: "DexterHand",
          blurb: "One hand reorienting a rigid shape in its fingers",
          blurb_zh: "单手在指间调整刚体物体的朝向",
          url: "https://pku-mocca.github.io/Dextercap-Page/",
          tasks: [
            ["Cuboid_00_16200", "i", 19.967],
            ["Cuboid_01_5880", "i", 19.967],
            ["Cuboid_01_35430", "i", 19.967],
            ["Cuboid_02_4890", "i", 19.967],
            ["Cylinder_00_15030", "i", 19.967],
            ["Plate_00_12810", "i", 19.967],
            ["Plate_00_29910", "i", 19.967],
            ["Prism_00_5640", "i", 19.967],
            ["Ring_00_7440", "i", 19.967],
            ["Ring_00_11700", "i", 19.967],
          ],
        },
      ],
    },
    {
      key: "set3",
      name: "Set 3",
      title: "Dexify's large-scale tasks",
      title_zh: "Dexify 的大规模任务",
      blurb: "The human clips of Dexify, rebuilt from their source datasets, one object per task. A fifth of the objects are held out for testing, and the leaderboard lists train and test separately. A few examples of each dataset are shown.",
      blurb_zh: "Dexify 的人手片段，从各自的源数据集重建，每个任务一个物体。五分之一的物体留作测试，排行榜分别列出训练集和测试集。每个数据集展示几个示例。",
      blurb_link: { href: "https://sanbens.github.io/dexify/", text: "Dexify" },
      version: "set3-v0.1",
      docs: "https://github.com/DexRetargetBench/h2r-bench/blob/main/docs/suites/set3.md",
      total: { tasks: 10037, hours: 9.9 },
      datasets: [
        {
          key: "dexcanvas",
          name: "DexCanvas",
          blurb: "One hand and an everyday object, re-simulated from motion capture",
          blurb_zh: "单手与日常物体，由动作捕捉经物理仿真复现",
          url: "https://huggingface.co/datasets/Dex-GEM/DexCanvas",
          size: 6076,
          tasks: [
            ["dc_dc_powerdrill_traj_00015539", "", 5.333],
            ["dc_dc_bowl_traj_00067740", "", 6.9],
            ["dc_dc_mayonnaisebottle_traj_00069285", "", 5.3],
          ],
        },
        {
          key: "taco",
          name: "TACO",
          blurb: "The tool or the target object of a tool-use clip",
          blurb_zh: "工具使用片段中的工具或目标物体",
          url: "https://taco2024.github.io/",
          size: 2559,
          tasks: [
            ["taco_put_out__spoon__plate_20231024_080__lobj", "", 4.567],
            ["taco_pour_in_some__bowl__kettle_20231031_053__lobj", "", 2.8],
            ["taco_put_out__spatula__bowl_20231024_179__lobj", "", 2.3],
          ],
        },
        {
          key: "hot3d",
          name: "HOT3D",
          blurb: "Everyday objects picked up, moved and put down",
          blurb_zh: "拿起、移动并放下的日常物体",
          url: "https://facebookresearch.github.io/hot3d/",
          size: 645,
          tasks: [
            ["hot3d_P0003_52b7b3ef_seg007", "", 6.433],
            ["hot3d_P0010_5edabbe9_seg011", "", 5.333],
            ["hot3d1_P0011_2255f410_seg008", "", 6.1],
          ],
        },
        {
          key: "oakink2",
          name: "OakInk2",
          blurb: "One object of an everyday task",
          blurb_zh: "日常任务中的一个物体",
          url: "https://oakink.net/v2/",
          size: 565,
          tasks: [
            ["scene_03__A004++seq__751fb66f8f9b436a99b4__2023-04-26-19-49-07__st19__lobj", "", 3.833],
            ["scene_01__A001++seq__6c1ba97ea5706da1a997__2023-04-27-19-18-25__st03", "", 5.2],
            ["scene_01__A003++seq__590d0923c75785cbfb33__2023-04-21-20-39-42__st04__robj", "", 7.3],
          ],
        },
        {
          key: "hrdexdb",
          name: "HRDexDB",
          blurb: "One hand grasping and using everyday objects",
          blurb_zh: "单手抓取并使用日常物体",
          url: "https://huggingface.co/datasets/HRDexDB/HRDexDB",
          size: 192,
          tasks: [
            ["hrh_hrdex_icecream_scoop_4", "", 6.933],
            ["hrh_hrdex_metal_scoop_small_0", "", 7.467],
            ["hrh_hrdex_white_pen_cup_4", "", 7.6],
          ],
        },
      ],
    },
  ],
};
