import type { CodeQualityResult } from '../types/analysis-results.js';
import type { ReviewReport } from '../types/report-types.js';

const severityPenalty = {
  critical: 30,
  high: 15,
  medium: 4,
  low: 1,
  info: 0
} as const;

export function scoreCodeQuality(result: CodeQualityResult): number {
  const penalty = result.issues.reduce((total, issue) => total + severityPenalty[issue.severity], 0);
  return Math.max(0, 100 - penalty);
}

export function applyReviewScores(report: ReviewReport): ReviewReport {
  const fileReviews = report.fileReviews.map(review => ({
    ...review,
    codeQuality: {
      ...review.codeQuality,
      overallScore: scoreCodeQuality(review.codeQuality)
    }
  }));
  const overallScore = fileReviews.length === 0
    ? 100
    : Math.round(fileReviews.reduce((sum, review) => sum + review.codeQuality.overallScore, 0) / fileReviews.length);

  return {
    ...report,
    fileReviews,
    summary: { ...report.summary, overallScore }
  };
}