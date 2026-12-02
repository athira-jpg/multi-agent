export function buildOrchestratorPrompt(owner: string, repo: string, prNumber: number): string {
  return `Review pull request ${owner}/${repo}#${prNumber}.

Use the GitHub MCP tools to fetch the pull request metadata, changed files, patches, and relevant repository context. Analyze every changed source and test file. For each file, invoke the code-quality-analyzer, test-coverage-analyzer, and refactoring-suggester agents in parallel using the Task tool. Give each agent the file path, patch, relevant source/test context, and PR context. Do not invent findings or line numbers; use changed-file line numbers when available and state uncertainty in the summary.

Combine the three agent results into one ReviewReport matching the required JSON schema exactly. Include one fileReviews entry per analyzed changed file, calculate summary counts and a 0-100 overallScore from observed evidence, and provide prioritized, actionable recommendations. If an individual agent fails, describe the limitation in the affected file summary and produce a valid partial report rather than fabricating results. Include analyzedAt, duration, and agentVersions metadata.`;
}