import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { countSkillLoads } = await import(
  "../src/features/settings/pages/usage-skill-loads.ts"
);

test("counts explicit mentions and model-invoked Skill tool loads", () => {
  const result = countSkillLoads([
    { role: "user", skillMentions: [{ id: "answer-me-with-html" }] },
    { role: "tool", toolName: "Skill", toolStatus: "success", toolArgs: { id: "demo/release-notes" } },
    { role: "tool", toolName: "Skill", toolArgs: { id: "demo/release-notes" } },
    { role: "tool", toolName: "Read", toolArgs: { path: "SKILL.md" } },
    { role: "assistant", content: "done" },
  ]);
  assert.equal(result.total, 3);
  assert.deepEqual(result.bySkill, [
    { id: "demo/release-notes", count: 2 },
    { id: "answer-me-with-html", count: 1 },
  ]);
});

test("skips failed or denied Skill calls and tolerates missing args", () => {
  const result = countSkillLoads([
    { role: "tool", toolName: "Skill", toolStatus: "error", toolArgs: { id: "a/b" } },
    { role: "tool", toolName: "Skill", toolStatus: "denied", toolArgs: { id: "a/b" } },
    { role: "tool", toolName: "Skill", toolStatus: "success" },
    {},
  ]);
  assert.equal(result.total, 1);
  assert.deepEqual(result.bySkill, [{ id: "Skill", count: 1 }]);
});
