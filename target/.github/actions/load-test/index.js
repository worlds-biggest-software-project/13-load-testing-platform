// @ts-check
'use strict';

const https = require('node:https');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const API_URL = process.env.INPUT_API_URL || '';
const API_TOKEN = process.env.INPUT_API_TOKEN || '';
const SCENARIO_ID = process.env.INPUT_SCENARIO_ID || '';
const THRESHOLD_FILE = process.env.INPUT_THRESHOLD_FILE || '';
const COMMENT_ON_PR = (process.env.INPUT_COMMENT_ON_PR || 'true').toLowerCase() === 'true';

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_REPOSITORY = process.env.GITHUB_REPOSITORY || '';
const GITHUB_EVENT_PATH = process.env.GITHUB_EVENT_PATH || '';

const POLL_INTERVAL_MS = 10_000;
const MAX_POLL_ATTEMPTS = 180;

function request(url, options, body) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const transport = parsedUrl.protocol === 'https:' ? https : http;

    const req = transport.request(parsedUrl, options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const data = Buffer.concat(chunks).toString('utf-8');
        resolve({ statusCode: res.statusCode, headers: res.headers, body: data });
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }

    req.end();
  });
}

function apiRequest(method, endpoint, body) {
  const url = `${API_URL.replace(/\/$/, '')}${endpoint}`;
  const headers = {
    'Authorization': `Bearer ${API_TOKEN}`,
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  return request(url, { method, headers }, body);
}

function loadThresholds() {
  if (!THRESHOLD_FILE) {
    return null;
  }

  const resolved = path.resolve(process.cwd(), THRESHOLD_FILE);
  if (!fs.existsSync(resolved)) {
    console.log(`Threshold file not found: ${resolved}`);
    return null;
  }

  const raw = fs.readFileSync(resolved, 'utf-8');
  return JSON.parse(raw);
}

function checkThresholds(results, thresholds) {
  if (!thresholds) {
    return { passed: true, violations: [] };
  }

  const violations = [];

  if (thresholds.p95_response_time_ms != null && results.p95 != null) {
    if (results.p95 > thresholds.p95_response_time_ms) {
      violations.push(
        `p95 response time ${results.p95}ms exceeds threshold ${thresholds.p95_response_time_ms}ms`
      );
    }
  }

  if (thresholds.p99_response_time_ms != null && results.p99 != null) {
    if (results.p99 > thresholds.p99_response_time_ms) {
      violations.push(
        `p99 response time ${results.p99}ms exceeds threshold ${thresholds.p99_response_time_ms}ms`
      );
    }
  }

  if (thresholds.error_rate_percent != null && results.errorRate != null) {
    if (results.errorRate > thresholds.error_rate_percent) {
      violations.push(
        `Error rate ${results.errorRate}% exceeds threshold ${thresholds.error_rate_percent}%`
      );
    }
  }

  if (thresholds.max_response_time_ms != null && results.max != null) {
    if (results.max > thresholds.max_response_time_ms) {
      violations.push(
        `Max response time ${results.max}ms exceeds threshold ${thresholds.max_response_time_ms}ms`
      );
    }
  }

  return { passed: violations.length === 0, violations };
}

function buildMarkdownComment(run, results, thresholdResult) {
  const status = thresholdResult.passed ? 'Passed' : 'Failed';
  const statusIcon = thresholdResult.passed ? ':white_check_mark:' : ':x:';

  let md = `## ${statusIcon} Load Test Results — ${status}\n\n`;
  md += `**Run ID:** \`${run.id}\`\n`;
  md += `**Scenario:** \`${SCENARIO_ID}\`\n`;
  md += `**Status:** ${run.status}\n\n`;

  if (results && results.summary_metrics) {
    const m = results.summary_metrics;
    md += '### Metrics Summary\n\n';
    md += '| Metric | Value |\n';
    md += '|--------|-------|\n';
    if (m.totalRequests != null) md += `| Total Requests | ${m.totalRequests} |\n`;
    if (m.rps != null) md += `| Requests/sec | ${m.rps.toFixed(2)} |\n`;
    if (m.p50 != null) md += `| p50 Response Time | ${m.p50}ms |\n`;
    if (m.p95 != null) md += `| p95 Response Time | ${m.p95}ms |\n`;
    if (m.p99 != null) md += `| p99 Response Time | ${m.p99}ms |\n`;
    if (m.errorRate != null) md += `| Error Rate | ${m.errorRate}% |\n`;
    md += '\n';
  }

  if (thresholdResult.violations.length > 0) {
    md += '### Threshold Violations\n\n';
    for (const v of thresholdResult.violations) {
      md += `- :warning: ${v}\n`;
    }
    md += '\n';
  }

  return md;
}

async function postPrComment(markdown) {
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY || !GITHUB_EVENT_PATH) {
    console.log('Missing GitHub context; skipping PR comment.');
    return;
  }

  let prNumber;
  try {
    const eventData = JSON.parse(fs.readFileSync(GITHUB_EVENT_PATH, 'utf-8'));
    prNumber = eventData.pull_request?.number ?? eventData.number;
  } catch {
    console.log('Could not read GitHub event data; skipping PR comment.');
    return;
  }

  if (!prNumber) {
    console.log('No PR number found; skipping PR comment.');
    return;
  }

  const url = `https://api.github.com/repos/${GITHUB_REPOSITORY}/issues/${prNumber}/comments`;
  const headers = {
    'Authorization': `token ${GITHUB_TOKEN}`,
    'Content-Type': 'application/json',
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'load-test-action',
  };

  const res = await request(url, { method: 'POST', headers }, JSON.stringify({ body: markdown }));

  if (res.statusCode === 201) {
    console.log('PR comment posted successfully.');
  } else {
    console.log(`Failed to post PR comment: ${res.statusCode} ${res.body}`);
  }
}

async function main() {
  if (!API_URL || !API_TOKEN || !SCENARIO_ID) {
    console.error('Missing required inputs: api-url, api-token, scenario-id');
    process.exit(1);
  }

  console.log(`Triggering load test for scenario ${SCENARIO_ID}...`);

  const triggerRes = await apiRequest('POST', '/api/v1/runs', {
    scenarioId: SCENARIO_ID,
    trigger_type: 'ci',
  });

  if (triggerRes.statusCode !== 201) {
    console.error(`Failed to trigger run: ${triggerRes.statusCode} ${triggerRes.body}`);
    process.exit(1);
  }

  const run = JSON.parse(triggerRes.body);
  console.log(`Run started: ${run.id}`);

  let currentRun = run;
  let attempts = 0;
  while (attempts < MAX_POLL_ATTEMPTS) {
    const terminalStatuses = ['completed', 'failed', 'cancelled', 'error'];
    if (terminalStatuses.includes(currentRun.status)) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    attempts++;

    const pollRes = await apiRequest('GET', `/api/v1/runs/${run.id}`);
    if (pollRes.statusCode !== 200) {
      console.error(`Failed to poll run: ${pollRes.statusCode} ${pollRes.body}`);
      process.exit(1);
    }

    currentRun = JSON.parse(pollRes.body);
    console.log(`Poll ${attempts}: status=${currentRun.status}`);
  }

  if (attempts >= MAX_POLL_ATTEMPTS) {
    console.error('Run timed out waiting for completion.');
    process.exit(1);
  }

  console.log(`Run completed with status: ${currentRun.status}`);

  const thresholds = loadThresholds();
  const metrics = currentRun.summary_metrics || {};
  const thresholdResult = checkThresholds(metrics, thresholds);

  if (thresholdResult.passed) {
    console.log('All thresholds passed.');
  } else {
    console.log('Threshold violations detected:');
    for (const v of thresholdResult.violations) {
      console.log(`  - ${v}`);
    }
  }

  if (COMMENT_ON_PR) {
    const markdown = buildMarkdownComment(currentRun, currentRun, thresholdResult);
    await postPrComment(markdown);
  }

  if (!thresholdResult.passed || currentRun.status === 'failed') {
    process.exit(1);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
