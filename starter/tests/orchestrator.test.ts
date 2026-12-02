import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }));
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: mockQuery }));

import { CodeReviewOrchestrator } from '../src/orchestrator.js';

const report = {
  pullRequest: { owner: 'octocat', repo: 'Hello-World', number: 1 },
  fileReviews: [],
  summary: { totalFiles: 0, overallScore: 100, criticalIssues: 0, highPriorityTests: 0, refactoringOpportunities: 0 },
  recommendations: [],
  metadata: { analyzedAt: new Date().toISOString(), duration: 0, agentVersions: {} }
};

describe('CodeReviewOrchestrator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ANTHROPIC_MODEL = 'test-model';
  });

  it('registers all subagents and validates structured results', async () => {
    mockQuery.mockReturnValue((async function* () {
      yield { type: 'result', subtype: 'success', structured_output: report };
    })());

    const result = await new CodeReviewOrchestrator({ cwd: process.cwd() })
      .reviewPullRequest('octocat', 'Hello-World', 1);

    expect(result.pullRequest).toEqual(report.pullRequest);
    expect(result.metadata.duration).toBeGreaterThanOrEqual(0);
    const config = mockQuery.mock.calls[0]?.[0]?.options;
    expect(config.permissionMode).toBe('dontAsk');
    expect(config.allowedTools).toContain('Task');
    expect(config.allowedTools).toContain('mcp__eslint__*');
    expect(config.allowedTools).not.toContain('WebSearch');
    expect(Object.keys(config.agents)).toEqual([
      'code-quality-analyzer', 'test-coverage-analyzer', 'refactoring-suggester'
    ]);
  });

  it('rejects output that does not match ReviewReportSchema', async () => {
    mockQuery.mockReturnValue((async function* () {
      yield { type: 'result', subtype: 'success', structured_output: { invalid: true } };
    })());
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1))
      .rejects.toMatchObject({ code: 'STRUCTURED_OUTPUT_FAILED' });
  });

  it('reports an SDK execution failure clearly', async () => {
    mockQuery.mockReturnValue((async function* () {
      yield { type: 'result', subtype: 'error_during_execution', errors: ['connection failed'] };
    })());
    await expect(new CodeReviewOrchestrator().reviewPullRequest('octocat', 'Hello-World', 1))
      .rejects.toMatchObject({ code: 'AGENT_FAILED' });
  });
});