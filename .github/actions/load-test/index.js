const core = require('@actions/core');
const github = require('@actions/github');

async function run() {
  try {
    const apiUrl = core.getInput('api-url', { required: true });
    const apiToken = core.getInput('api-token', { required: true });
    const scenarioId = core.getInput('scenario-id', { required: true });
    const projectId = core.getInput('project-id', { required: true });
    const duration = core.getInput('duration') || '60s';
    const vus = parseInt(core.getInput('vus') || '10', 10);
    const failOnRegression = core.getInput('fail-on-regression') !== 'false';

    core.info(`Starting load test: scenario=${scenarioId}, vus=${vus}, duration=${duration}`);

    const createRes = await fetch(`${apiUrl}/projects/${projectId}/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiToken}`,
      },
      body: JSON.stringify({
        scenarioId,
        durationSeconds: parseDuration(duration),
        targetVus: vus,
      }),
    });

    if (!createRes.ok) {
      throw new Error(`Failed to create run: ${createRes.status}`);
    }

    const { id: runId } = await createRes.json();
    core.info(`Run created: ${runId}`);
    core.setOutput('run-id', runId);

    await pollUntilComplete(apiUrl, apiToken, runId);

    const runRes = await fetch(`${apiUrl}/runs/${runId}`, {
      headers: { 'Authorization': `Bearer ${apiToken}` },
    });
    const runData = await runRes.json();

    const compareRes = await fetch(`${apiUrl}/runs/${runId}/compare`, {
      headers: { 'Authorization': `Bearer ${apiToken}` },
    });
    const comparison = await compareRes.json();

    core.setOutput('status', runData.status);
    core.setOutput('verdict', comparison.overall?.verdict || 'unknown');

    if (github.context.payload.pull_request) {
      await postPRComment(comparison, runId, runData);
    }

    if (failOnRegression && comparison.overall?.verdict === 'regression') {
      core.setFailed('Performance regression detected');
    }
  } catch (error) {
    core.setFailed(error.message);
  }
}

function parseDuration(str) {
  const match = str.match(/^(\d+)(s|m|h)$/);
  if (!match) return 60;
  const [, num, unit] = match;
  const multipliers = { s: 1, m: 60, h: 3600 };
  return parseInt(num) * (multipliers[unit] || 1);
}

async function pollUntilComplete(apiUrl, token, runId) {
  const maxAttempts = 120;
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(`${apiUrl}/runs/${runId}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    const data = await res.json();
    if (['completed', 'failed'].includes(data.status)) return;
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error('Test run timed out');
}

async function postPRComment(comparison, runId, runData) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return;

  const octokit = github.getOctokit(token);
  const { owner, repo } = github.context.repo;
  const prNumber = github.context.payload.pull_request.number;

  const verdict = comparison.overall?.verdict || 'unknown';
  const icon = verdict === 'regression' ? '🔴' : verdict === 'improvement' ? '🟢' : '⚪';

  const body = [
    `## ${icon} Load Test Results`,
    '',
    `**Run ID**: \`${runId}\``,
    `**Status**: ${runData.status}`,
    `**Verdict**: ${verdict}`,
    '',
    '| Metric | Change |',
    '|--------|--------|',
    `| Avg Latency | ${comparison.overall?.avgMsChange || 0}ms |`,
    `| p95 Latency | ${comparison.overall?.p95MsChange || 0}ms |`,
    `| Error Rate | ${comparison.overall?.errorRateChange || 0}% |`,
    `| RPS | ${comparison.overall?.rpsChange || 0} |`,
  ].join('\n');

  await octokit.rest.issues.createComment({
    owner, repo,
    issue_number: prNumber,
    body,
  });
}

run();
