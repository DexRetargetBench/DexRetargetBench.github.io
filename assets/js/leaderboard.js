/* Leaderboard data, written by tools/sync_leaderboard.py once a frozen release exists; until then, the
 * empty group below. One entry in groups per comparison group (suite, robot, condition, backend,
 * scoring protocol, evaluation seeds). Results of different groups are never compared.
 *
 * Entry:
 *   {
 *     name: "Method", links: { paper: "https://...", code: "https://..." },  // either link may be absent
 *     kind: "Per-task RL",                    // short description of the method type
 *     reproduced_by: "Who",                   // only when the entry is not from the method's authors
 *     evaluated_by: "authors" | "bench",      // self-evaluated, or re-run by the maintainers
 *     evaluated: "2027-01-31",                // date of the evaluation shown
 *     training_seed: 42, hardware: "1× L40S",
 *     submission: "https://github.com/DexRetargetBench/h2r-bench/issues/...",
 *     build: {                                // source of the processing time, from the export
 *       reported_by: "authors", gpus: ["NVIDIA L40S"],  // the bench never re-runs training
 *       n_cases: 50, n_recorded: 50, n_checkpoint_verified: 50,
 *     },
 *     results: {                              // "all", then one key per dataset in tasks.js
 *       all: { success_rate_pct: { mean: 0, sd: 0 }, ... },
 *       arctic: { ... },
 *     },
 *   }
 * A metric without a value is null (for example AUC10-SR when no trajectory succeeded); its
 * reason may be given as { mean: null, note: "..." }.
 */
window.DRB_LEADERBOARD = {
  groups: [
    {
      id: "v0.2-sim-mujoco",
      suite: "v0.2",
      suite_id: "197443ec8a2dd6e60f90636c328e353254f37d50a1caf470bc9094ce22fa6e36",
      robot: "vw_free_sharpa_wave",
      robot_label: "Sharpa Wave ×2 on free virtual wrists",
      condition: "sim",
      backend: "MuJoCo",
      seeds: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      protocol_id: null,
      release: null,
      frozen: null,
      entries: [],
    },
  ],
};
