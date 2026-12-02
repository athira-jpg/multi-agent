import * as dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CodeReviewOrchestrator } from './orchestrator.js';
import { formatError } from './utils/error-handler.js';
import { ReportGenerator } from './utils/report-generator.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '..', '.env') });

if (process.platform === 'win32' && !process.env.CLAUDE_CODE_GIT_BASH_PATH) {
  const gitBashCandidates = [
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Git', 'bin', 'bash.exe'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Git', 'bin', 'bash.exe')
  ].filter((candidate): candidate is string => Boolean(candidate));
  const gitBashPath = gitBashCandidates.find(candidate => existsSync(candidate));
  if (gitBashPath) process.env.CLAUDE_CODE_GIT_BASH_PATH = gitBashPath;
}

/**
 * Main entry point for the Claude Multi-Agent Code Review System
 * Usage: npm run dev <owner> <repo> <pr-number>
 */
async function main() {
  const [owner, repo, prStr] = process.argv.slice(2);
  if (!owner || !repo || !prStr) {
    console.error('Usage: npm run dev -- <owner> <repo> <pr-number>');
    process.exitCode = 2;
    return;
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    console.error('Owner and repository must be valid GitHub name segments.');
    process.exitCode = 2;
    return;
  }
  const prNumber = Number(prStr);
  if (!Number.isSafeInteger(prNumber) || prNumber <= 0) {
    console.error('Pull request number must be a positive integer.');
    process.exitCode = 2;
    return;
  }

  const hasAnthropicKey = Boolean(process.env.ANTHROPIC_API_KEY);
  const hasAwsCredentials = Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
  if (!hasAnthropicKey && !hasAwsCredentials) {
    console.error('Authentication is missing. Set ANTHROPIC_API_KEY or both AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.');
    process.exitCode = 2;
    return;
  }
  if (hasAwsCredentials && !hasAnthropicKey && !process.env.AWS_REGION) {
    console.error('AWS_REGION is required when using AWS Bedrock credentials.');
    process.exitCode = 2;
    return;
  }
  if (!process.env.ANTHROPIC_MODEL) {
    console.error('ANTHROPIC_MODEL is required (for example: claude-sonnet-5-5).');
    process.exitCode = 2;
    return;
  }
  console.log(hasAwsCredentials && !hasAnthropicKey
    ? 'Using AWS Bedrock authentication'
    : 'Using Anthropic API authentication');

  try {
    const orchestrator = new CodeReviewOrchestrator();
    const report = await orchestrator.reviewPullRequest(owner, repo, prNumber);
    const generator = new ReportGenerator();
    const outputDirectory = path.resolve(process.cwd(), 'reports');
    const baseName = `${owner}_${repo}_${prNumber}`;
    await mkdir(outputDirectory, { recursive: true });
    await Promise.all([
      writeFile(path.join(outputDirectory, `${baseName}.json`), generator.generateJSONReport(report), 'utf8'),
      writeFile(path.join(outputDirectory, `${baseName}.md`), generator.generateMarkdownReport(report), 'utf8'),
      writeFile(path.join(outputDirectory, `${baseName}.html`), generator.generateHTMLReport(report), 'utf8')
    ]);
    console.log(`Reports saved to ${path.relative(process.cwd(), outputDirectory)} for ${owner}/${repo}#${prNumber}.`);
  } catch (error) {
    console.error(`Review failed: ${formatError(error)}`);
    process.exitCode = 1;
  }
}

main();
