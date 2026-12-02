import { describe, expect, it, vi } from 'vitest';
import { ErrorCodes, ReviewError, formatError, withRetry, withTimeout } from '../src/utils/error-handler.js';
import { RateLimiter } from '../src/utils/rate-limiter.js';
import { ReportGenerator } from '../src/utils/report-generator.js';
import { applyReviewScores, scoreCodeQuality } from '../src/utils/scoring.js';

describe('error handling utilities', () => {
  it('retries transient failures and returns the successful result', async () => {
    const operation = vi.fn().mockRejectedValueOnce(new Error('temporary')).mockResolvedValue('done');
    await expect(withRetry(operation, 2, 0)).resolves.toBe('done');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('wraps exhausted retries in ReviewError', async () => {
    const error = await withRetry(async () => { throw new Error('failed'); }, 0, 0)
      .catch((failure: unknown) => failure);
    expect(error).toMatchObject({ code: ErrorCodes.RETRY_EXHAUSTED });
    expect(formatError(error)).toContain('Cause: failed');
  });

  it('rejects work that exceeds its timeout', async () => {
    await expect(withTimeout(() => new Promise(resolve => setTimeout(resolve, 30)), 1))
      .rejects.toBeInstanceOf(ReviewError);
  });
});

describe('rate limiter', () => {
  it('tracks request and token boundaries', async () => {
    const limiter = new RateLimiter({ maxRequestsPerMinute: 2, maxTokensPerMinute: 10, maxConcurrent: 2 });
    expect(limiter.canProceed(10)).toBe(true);
    await limiter.acquire(6);
    expect(limiter.getStatus()).toMatchObject({ activeRequests: 1, requestsInWindow: 1, tokensInWindow: 6 });
    expect(limiter.canProceed(5)).toBe(false);
    limiter.release();
    expect(limiter.getStatus().activeRequests).toBe(0);
  });

  it('rejects a request that can never fit the configured token window', async () => {
    const limiter = new RateLimiter({ maxTokensPerMinute: 10 });
    await expect(limiter.acquire(11)).rejects.toThrow(RangeError);
  });

  it('transfers a released concurrent slot to the queued request', async () => {
    const limiter = new RateLimiter({ maxRequestsPerMinute: 10, maxTokensPerMinute: 100, maxConcurrent: 1 });
    await limiter.acquire(1);
    const queued = limiter.acquire(1);
    expect(limiter.getStatus().activeRequests).toBe(1);
    limiter.release();
    await queued;
    expect(limiter.getStatus().activeRequests).toBe(1);
    limiter.release();
    expect(limiter.getStatus().activeRequests).toBe(0);
  });
});

describe('report generator', () => {
  it('renders file-level findings and escapes untrusted HTML text', () => {
    const report = {
      pullRequest: { owner: 'test', repo: 'repo', number: 1 },
      fileReviews: [{
        file: '<img src=x>',
        codeQuality: {
          file: '<img src=x>', overallScore: 90, summary: 'summary',
          issues: [{ line: 7, severity: 'high', category: 'security', description: '<script>alert(1)</script>', suggestion: 'escape input' }]
        },
        testCoverage: { file: 'x', hasTests: false, testFiles: [], untestedPaths: [], coverageEstimate: 0, summary: '' },
        refactorings: { file: 'x', suggestions: [], summary: '' }
      }],
      summary: { totalFiles: 1, overallScore: 90, criticalIssues: 0, highPriorityTests: 0, refactoringOpportunities: 0 },
      recommendations: [],
      metadata: { analyzedAt: new Date().toISOString(), duration: 1, agentVersions: {} }
    } as never;
    const html = new ReportGenerator().generateHTMLReport(report);
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('File Analysis');
  });
});

describe('review score calibration', () => {
  it('scores PR1 fixture findings at 89 when there are no high or critical issues', () => {
    const result = {
      file: 'fixtures/clean-code.ts',
      issues: [
        { line: 81, severity: 'medium', category: 'bug-risk', description: 'No persistence', suggestion: 'Persist the record.' },
        { line: 33, severity: 'medium', category: 'security', description: 'Missing ampersand escaping', suggestion: 'Escape at output.' },
        { line: 75, severity: 'low', category: 'security', description: 'Predictable IDs', suggestion: 'Use a secure ID.' },
        { line: 46, severity: 'low', category: 'bug-risk', description: 'Whitespace accepted', suggestion: 'Trim the input.' },
        { line: 26, severity: 'low', category: 'security', description: 'Permissive validation', suggestion: 'Validate boundaries.' },
        { line: 85, severity: 'info', category: 'style', description: 'Trailing whitespace', suggestion: 'Remove it.' }
      ],
      overallScore: 0,
      summary: 'Fixture review.'
    } as const;

    expect(scoreCodeQuality(result)).toBe(89);
    const report = {
      pullRequest: { owner: 'udacity', repo: 'cd14715-simple-todo-app', number: 1 },
      fileReviews: [{
        file: result.file,
        codeQuality: result,
        testCoverage: { file: result.file, hasTests: false, testFiles: [], untestedPaths: [], coverageEstimate: 0, summary: '' },
        refactorings: { file: result.file, suggestions: [], summary: '' }
      }],
      summary: { totalFiles: 1, overallScore: 70, criticalIssues: 0, highPriorityTests: 0, refactoringOpportunities: 0 },
      recommendations: [],
      metadata: { analyzedAt: new Date().toISOString(), duration: 0, agentVersions: {} }
    } as const;
    const rescored = applyReviewScores(report);
    expect(rescored.fileReviews[0]?.codeQuality.overallScore).toBe(89);
    expect(rescored.summary.overallScore).toBe(89);
  });
});