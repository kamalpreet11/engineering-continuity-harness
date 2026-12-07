// Conventional Commits check, used by the commit-msg git hook.

export const COMMIT_TYPES = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"];

const SUBJECT_RE = new RegExp(`^(${COMMIT_TYPES.join("|")})(\\([^)]+\\))?(!)?: .+`);
const BYPASS_RE = /^(merge |revert "|fixup!|squash!|amend!)/i;

// Returns { reason } when the message breaks the rule, or null when it is fine.
export function checkCommitMessage(message) {
  const text = (message || "").trim();
  if (!text) return { reason: "empty commit message" };
  const subject = text.split("\n")[0].trim();
  if (BYPASS_RE.test(subject)) return null;
  if (!SUBJECT_RE.test(subject)) {
    return { reason: `subject must follow Conventional Commits, "<type>(<scope>): summary" with type one of ${COMMIT_TYPES.join(", ")}. Got: "${subject}"` };
  }
  if (subject.length > 72) return { reason: `subject is ${subject.length} characters; keep it to 72 and put detail in the body` };
  return null;
}
