/**
 * Skill-load counting for the usage page, from data already on UiMessage.
 *
 * Two durable traces exist:
 * - explicit invocation: the user's `skillMentions` (the skill body was
 *   expanded into the prompt before sending);
 * - model-invoked load: a `Skill` tool row whose args carry the skill `id`
 *   (see SKILL_TOOL_NAME in the agent runtime).
 * Failed or denied Skill calls never loaded a document, so they are skipped.
 * Skills baked into the system prompt with no mention and no tool call leave
 * no trace and cannot be counted.
 */
export type SkillLoadMessage = {
  role?: string;
  toolName?: string;
  toolStatus?: string;
  toolArgs?: unknown;
  skillMentions?: Array<{ id: string }>;
};

export type SkillLoadCount = { id: string; count: number };

export function countSkillLoads(
  messages: readonly SkillLoadMessage[],
): { total: number; bySkill: SkillLoadCount[] } {
  const counts = new Map<string, number>();
  const bump = (id: string) => {
    const key = id.trim();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  };
  for (const message of messages) {
    for (const mention of message.skillMentions ?? []) bump(mention.id);
    if (
      message.role === "tool" &&
      message.toolName === "Skill" &&
      message.toolStatus !== "error" &&
      message.toolStatus !== "denied"
    ) {
      const args = message.toolArgs;
      const id =
        args && typeof args === "object" && "id" in args
          ? (args as { id?: unknown }).id
          : undefined;
      bump(typeof id === "string" && id ? id : "Skill");
    }
  }
  const bySkill = [...counts.entries()]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  return { total: bySkill.reduce((sum, row) => sum + row.count, 0), bySkill };
}
