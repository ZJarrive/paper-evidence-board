import { t } from "./locale.js";

// Isolated, invented teaching data. Never merge this collection with a user's library.
export const exampleQuestion = () =>
  t(
    "检索练习和重读的延迟测验成绩有何差异？",
    "How did delayed test scores differ between retrieval practice and rereading?",
  );
export function examples() {
  const rows = [
    {
      id: "lesson-1",
      year: "2023",
      authors: t("教学组 A", "Group A"),
      title: t("一周后的词汇回忆", "Vocabulary recall after a week"),
      objective: t(
        "练习方式会影响一周后的词汇回忆吗？",
        "Does practice type affect recall after a week?",
      ),
      method: t(
        "40 人随机分组，学习 10 个新词。",
        "40 learners randomized to two groups, 10 new words.",
      ),
      finding: t(
        "检索组平均多答对 2 题。",
        "The retrieval group answered two more items correctly on average.",
      ),
      limitation: t(
        "只测量了短期的词汇回忆。",
        "Only short-term vocabulary recall was measured.",
      ),
      tags: t("记忆,词汇", "Memory,Vocabulary"),
      quote: t(
        "在第 7 天的延迟测验中，检索练习组平均答对 8 题，重读组平均答对 6 题，满分为 10 题。",
        "On day 7, mean delayed test scores were 8 out of 10 for retrieval practice and 6 out of 10 for rereading.",
      ),
      location: "p. 4 · " + t("表 1", "Table 1"),
      references: [],
    },
    {
      id: "lesson-2",
      year: "2024",
      authors: t("教学组 B", "Group B"),
      title: t("复习间隔与长期记忆", "Review intervals and long-term memory"),
      objective: t(
        "一周的优势能持续到一个月吗？",
        "Does the one-week advantage persist for a month?",
      ),
      method: t(
        "跟踪 36 人，30 天后测试 10 个词。",
        "36 learners took a 10-word test after 30 days.",
      ),
      finding: t("两组的平均分相同。", "Both groups had the same mean score."),
      limitation: t(
        "未报告两组分数的离散程度。",
        "Score dispersion was not reported.",
      ),
      tags: t("记忆,词汇", "Memory,Vocabulary"),
      quote: t(
        "第 30 天的延迟测验中，检索练习组和重读组的平均成绩均为 7 分，满分为 10 分。",
        "On day 30, retrieval practice and rereading yielded identical mean delayed test scores of 7 out of 10.",
      ),
      location: "p. 6 · § 3.2",
      references: [
        { id: "lesson-1", origin: "manual", location: "p. 9 · [2]" },
      ],
    },
    {
      id: "lesson-3",
      year: "2025",
      authors: t("教学组 C", "Group C"),
      title: t("从术语记忆到概念迁移", "From terms to concept transfer"),
      objective: t(
        "回忆练习能提高概念迁移成绩吗？",
        "Can recall practice help with transfer to new problems?",
      ),
      method: t(
        "24 人完成 5 道新情境应用题。",
        "24 learners answered five novel application questions.",
      ),
      finding: t(
        "应用题的组间均分差为 0.2 分。",
        "The difference in means was 0.2 points.",
      ),
      limitation: t(
        "任务不同，不能与词汇测验直接合并。",
        "Different tasks prevent pooling with vocabulary tests.",
      ),
      tags: t("记忆,迁移", "Memory,Transfer"),
      quote: t(
        "概念迁移的延迟测验满分为 5 分，检索练习组平均成绩为 3.4 分，重读组为 3.2 分。",
        "On the delayed test of concept transfer, mean scores were 3.4 out of 5 for retrieval practice and 3.2 for rereading.",
      ),
      location: "p. 8 · " + t("图 2", "Fig. 2"),
      references: [
        { id: "lesson-2", origin: "manual", location: "p. 12 · [7]" },
      ],
    },
  ];
  return rows.map((p) => ({ ...p, link: "", notes: "", excerpts: [] }));
}
