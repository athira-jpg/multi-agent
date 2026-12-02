import { describe, expect, it } from 'vitest';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  CodeQualityResultSchema,
  RefactoringSuggestionSchema,
  ReviewReportJSONSchema,
  ReviewReportSchema,
  TestCoverageResultSchema
} from '../src/types/index.js';

const validQuality = {
  file: 'src/todo.ts', issues: [], overallScore: 100, summary: 'No issues found.'
};
const validCoverage = {
  file: 'src/todo.ts', hasTests: true, testFiles: ['tests/todo.test.ts'],
  untestedPaths: [], coverageEstimate: 100, summary: 'All reviewed paths have tests.'
};
const validRefactor = { file: 'src/todo.ts', suggestions: [], summary: 'No changes recommended.' };
const validReport = {
  pullRequest: { owner: 'udacity', repo: 'todo', number: 1 },
  fileReviews: [{ file: 'src/todo.ts', codeQuality: validQuality, testCoverage: validCoverage, refactorings: validRefactor }],
  summary: { totalFiles: 1, overallScore: 100, criticalIssues: 0, highPriorityTests: 0, refactoringOpportunities: 0 },
  recommendations: [],
  metadata: { analyzedAt: new Date().toISOString(), duration: 10, agentVersions: {} }
};

describe('analysis schemas', () => {
  it('accept valid results for every specialist schema', () => {
    expect(CodeQualityResultSchema.parse(validQuality)).toEqual(validQuality);
    expect(TestCoverageResultSchema.parse(validCoverage)).toEqual(validCoverage);
    expect(RefactoringSuggestionSchema.parse(validRefactor)).toEqual(validRefactor);
  });

  it('rejects invalid enums, missing fields, and out-of-range scores', () => {
    expect(() => CodeQualityResultSchema.parse({ ...validQuality, overallScore: 101 })).toThrow();
    expect(() => TestCoverageResultSchema.parse({ ...validCoverage, hasTests: 'yes' })).toThrow();
    expect(() => RefactoringSuggestionSchema.parse({ file: 'x', suggestions: [{ type: 'unknown' }] })).toThrow();
  });

  it('accepts empty findings and boundary scores', () => {
    expect(CodeQualityResultSchema.parse({ ...validQuality, overallScore: 0 }).overallScore).toBe(0);
    expect(TestCoverageResultSchema.parse({ ...validCoverage, coverageEstimate: 0, testFiles: [] }).testFiles).toEqual([]);
    expect(RefactoringSuggestionSchema.parse(validRefactor).suggestions).toEqual([]);
  });

  it('exports a JSON schema with the report properties required', () => {
    const schema = zodToJsonSchema(ReviewReportSchema, { $refStrategy: 'root' }) as {
      properties?: Record<string, unknown>;
      required?: string[];
    };
    expect(schema.properties).toHaveProperty('pullRequest');
    expect(schema.required).toContain('fileReviews');
    expect(ReviewReportJSONSchema).toHaveProperty('properties');
    expect(ReviewReportSchema.parse(validReport)).toEqual(validReport);
    expect(() => ReviewReportSchema.parse({ ...validReport, summary: { ...validReport.summary, overallScore: 101 } })).toThrow();
  });
});