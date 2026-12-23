const http = require('http');

const API_BASE = process.env.API_BASE_URL || 'http://localhost:5005';

function timedGet(path) {
  return new Promise((resolve) => {
    const start = Date.now();
    const url = new URL(path, API_BASE);
    const r = http.get({ hostname: url.hostname, port: url.port || 80, path: url.pathname }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, ms: Date.now() - start }));
    });
    r.on('error', () => resolve({ status: 0, ms: Date.now() - start }));
  });
}

async function runLoadTests() {
  const results = [];
  const scenarios = [
    { id: 'TC_LOAD_001', concurrency: 10, role: 'Public', scenario: '10 concurrent GET /api/events requests', thresholdMs: 1000 },
    { id: 'TC_LOAD_002', concurrency: 25, role: 'Student', scenario: '25 concurrent GET /api/events requests', thresholdMs: 1500 },
    { id: 'TC_LOAD_003', concurrency: 50, role: 'Admin', scenario: '50 concurrent GET /api/events requests', thresholdMs: 2500 },
  ];

  for (let i = 0; i < scenarios.length; i++) {
    const s = scenarios[i];
    const start = Date.now();
    const responses = await Promise.all(Array.from({ length: s.concurrency }, () => timedGet('/api/events')));
    const totalMs = Date.now() - start;
    const okCount = responses.filter((r) => r.status === 200).length;
    const avgMs = Math.round(responses.reduce((a, b) => a + b.ms, 0) / responses.length);
    const passed = okCount === s.concurrency && avgMs <= s.thresholdMs;

    results.push({
      serial: i + 1,
      id: s.id,
      type: 'API Load & Performance Testing',
      module: 'Events API',
      role: s.role,
      scenario: s.scenario,
      preconditions: 'Backend running on port 5005',
      steps: `Send ${s.concurrency} concurrent GET /api/events requests`,
      data: `concurrency=${s.concurrency}, threshold=${s.thresholdMs}ms`,
      expected: `All ${s.concurrency} return HTTP 200, avg <= ${s.thresholdMs}ms`,
      actual: `${okCount}/${s.concurrency} HTTP 200, avg=${avgMs}ms, total=${totalMs}ms`,
      status: passed ? 'Passed' : 'Failed',
      timeMs: totalMs,
      remarks: passed ? 'Within performance threshold' : 'Performance or status threshold missed',
    });
  }
  return results;
}

module.exports = { runLoadTests };
