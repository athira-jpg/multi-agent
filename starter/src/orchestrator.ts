import { query } from '@anthropic-ai/claude-agent-sdk';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { codeQualityAnalyzer, refactoringSuggester, testCoverageAnalyzer } from './agents/index.js';
import { createMcpServersConfig } from './config/mcp.config.js';
import { buildOrchestratorPrompt } from './prompts/index.js';
import { ErrorCodes, ReviewError, withRetry, withTimeout } from './utils/error-handler.js';
import { RateLimiter, type RateLimiterConfig, withRateLimit } from './utils/rate-limiter.js';
import { applyReviewScores } from './utils/scoring.js';
import { ReviewReportSchema, type ReviewReport } from './types/report-types.js';

/**
 * Orchestrator configuration options
 */
export interface OrchestratorOptions {
  model?: string;
  cwd?: string;
  maxTurns?: number;
  timeoutMs?: number;
  rateLimits?: Partial<RateLimiterConfig>;
}

/**
 * Main Code Review Orchestrator
 * Coordinates subagents to analyze pull requests and generate comprehensive reports
 */
export class CodeReviewOrchestrator {
  private readonly options: Required<OrchestratorOptions>;
  private readonly rateLimiter: RateLimiter;

  constructor(options: OrchestratorOptions = {}) {
    this.options = {
      model: options.model ?? process.env.ANTHROPIC_MODEL ?? '',
      cwd: options.cwd ?? process.env.PROJECT_ROOT ?? process.cwd(),
      maxTurns: options.maxTurns ?? 30,
      timeoutMs: options.timeoutMs ?? 10 * 60 * 1000,
      rateLimits: options.rateLimits ?? {}
    };
    this.rateLimiter = new RateLimiter(this.options.rateLimits);
  }

  /**
   * Review a pull request using parallel subagent analysis
   * @param owner - Repository owner
   * @param repo - Repository name
   * @param prNumber - Pull request number
   * @returns Complete review report
   */
  async reviewPullRequest(
    owner: string,
    repo: string,
    prNumber: number
  ): Promise<ReviewReport> {
    if (!this.options.model) {
      throw new ReviewError('ANTHROPIC_MODEL is required to run a review.', ErrorCodes.INVALID_CONFIG);
    }

    const schema = zodToJsonSchema(ReviewReportSchema, { $refStrategy: 'root' }) as Record<string, unknown>;
    const startedAt = Date.now();
    const prompt = buildOrchestratorPrompt(owner, repo, prNumber);

    const runQuery = () => withRateLimit(this.rateLimiter, () => withTimeout(async () => {
      let finalResult: unknown;
      for await (const message of query({
        prompt,
        options: {
          model: this.options.model,
          cwd: this.options.cwd,
          stderr: data => process.stderr.write(data),
          maxTurns: this.options.maxTurns,
          permissionMode: 'bypassPermissions',
          settingSources: ['project'],
          strictMcpConfig: true,
          mcpServers: createMcpServersConfig(),
          agents: {
            'code-quality-analyzer': codeQualityAnalyzer,
            'test-coverage-analyzer': testCoverageAnalyzer,
            'refactoring-suggester': refactoringSuggester
          },
          allowedTools: [
            'Task', 'Read', 'Glob', 'Grep', 'Skill', 'WebSearch',
            'mcp__github__get_pull_request', 'mcp__github__get_pull_request_files',
            'mcp__github__get_file_contents', 'mcp__github__search_code',
            'mcp__eslint__lint_file'
          ],
          outputFormat: { type: 'json_schema', schema }
        }
      })) {
        if (message.type === 'result') {
          if (message.subtype !== 'success') {
            throw new ReviewError(
              'The review agent did not complete successfully.',
              ErrorCodes.AGENT_FAILED,
              { errors: 'errors' in message ? message.errors : [] }
            );
          }
          finalResult = message.structured_output;
        }
      }

      const validated = ReviewReportSchema.safeParse(finalResult);
      if (!validated.success) {
        throw new ReviewError(
          'The review result did not match the required report schema.',
          ErrorCodes.STRUCTURED_OUTPUT_FAILED,
          { issues: validated.error.issues }
        );
      }
      return validated.data;
    }, this.options.timeoutMs));

    try {
      const report = applyReviewScores(await withRetry(runQuery, 2, 1000));
      return {
        ...report,
        metadata: {
          ...report.metadata,
          duration: Date.now() - startedAt,
          agentVersions: {
            ...report.metadata.agentVersions,
            orchestrator: 'claude-agent-sdk'
          }
        }
      };
    } catch (error) {
      if (error instanceof ReviewError) throw error;
      throw new ReviewError('Pull request review failed.', ErrorCodes.AGENT_FAILED, {
        cause: error instanceof Error ? error.message : String(error)
      });
    }
  }
}

export { CodeReviewOrchestrator as Orchestrator };
