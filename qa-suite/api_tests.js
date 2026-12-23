const http = require('http');

const API_BASE = process.env.API_BASE_URL || 'http://localhost:5005';

function req(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, API_BASE);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const r = http.request({
      method,
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      headers,
    }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: data ? JSON.parse(data) : {} }); }
        catch { resolve({ status: res.statusCode, data }); }
      });
    });
    r.on('error', reject);
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
}

async function runApiTests() {
  const results = [];
  let adminToken = '';
  let studentToken = '';
  let createdEventId = '';
  const uniqueEmail = `qa_${Date.now()}@college.edu`;

  const cases = [
    {
      id: 'TC_API_001', type: 'Authentication Testing', module: 'Auth', role: 'Admin',
      scenario: 'Admin login with valid credentials',
      pre: 'Backend running; admin@college.edu exists',
      steps: 'POST /api/auth/login with valid admin email & password',
      data: 'email: admin@college.edu',
      expected: 'HTTP 200 with JWT token and role=ADMIN',
      fn: async () => {
        const res = await req('POST', '/api/auth/login', { email: 'admin@college.edu', password: 'password123' });
        adminToken = res.data.token || '';
        const ok = res.status === 200 && Boolean(adminToken);
        return { ok, actual: `HTTP ${res.status}, token=${Boolean(adminToken)}` };
      },
    },
    {
      id: 'TC_API_002', type: 'Authentication Testing', module: 'Auth', role: 'Student',
      scenario: 'Student login with valid credentials',
      pre: 'Backend running; student@college.edu exists',
      steps: 'POST /api/auth/login with valid student email & password',
      data: 'email: student@college.edu',
      expected: 'HTTP 200 with JWT token',
      fn: async () => {
        const res = await req('POST', '/api/auth/login', { email: 'student@college.edu', password: 'password123' });
        studentToken = res.data.token || '';
        return { ok: res.status === 200 && Boolean(studentToken), actual: `HTTP ${res.status}, token=${Boolean(studentToken)}` };
      },
    },
    {
      id: 'TC_API_003', type: 'Validation & Negative Testing', module: 'Auth', role: 'Guest',
      scenario: 'Login with invalid credentials',
      pre: 'Backend running',
      steps: 'POST /api/auth/login with wrong password',
      data: 'email: student@college.edu, password: wrong',
      expected: 'HTTP 401 Unauthorized',
      fn: async () => {
        const res = await req('POST', '/api/auth/login', { email: 'student@college.edu', password: 'wrongpassword' });
        return { ok: res.status === 401, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_004', type: 'Functional Testing', module: 'Auth', role: 'Student',
      scenario: 'Register new student account',
      pre: 'Backend running',
      steps: 'POST /api/auth/register with unique email',
      data: `email: ${uniqueEmail}`,
      expected: 'HTTP 200 or 201 with user object',
      fn: async () => {
        const res = await req('POST', '/api/auth/register', {
          name: 'QA Student', email: uniqueEmail, password: 'Password123!',
          department: 'CS', role: 'STUDENT', rollNumber: 'CS999', phone: '9876543210',
        });
        return { ok: res.status === 200 || res.status === 201, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_005', type: 'Database & Persistence Testing', module: 'Events', role: 'Public',
      scenario: 'List all published events',
      pre: 'Backend running',
      steps: 'GET /api/events',
      data: 'N/A',
      expected: 'HTTP 200 with array of events',
      fn: async () => {
        const res = await req('GET', '/api/events');
        return { ok: res.status === 200 && Array.isArray(res.data), actual: `HTTP ${res.status}, count=${Array.isArray(res.data) ? res.data.length : 0}` };
      },
    },
    {
      id: 'TC_API_006', type: 'Role-Based Auth Testing', module: 'Events', role: 'Admin',
      scenario: 'Create new event as Admin',
      pre: 'Authenticated Admin JWT',
      steps: 'POST /api/events with Bearer token',
      data: 'title: QA Summit 2026',
      expected: 'HTTP 200 or 201 with created event ID',
      fn: async () => {
        const res = await req('POST', '/api/events', {
          title: 'QA Summit 2026', host: 'QA Dept', category: 'Tech',
          date: '2026-12-25', location: 'Auditorium', description: 'QA Test Event',
          organizerContact: 'qa@college.edu', capacity: 100,
        }, adminToken);
        createdEventId = res.data._id || res.data.id || '';
        return { ok: (res.status === 200 || res.status === 201) && Boolean(createdEventId), actual: `HTTP ${res.status}, id=${createdEventId}` };
      },
    },
    {
      id: 'TC_API_007', type: 'Validation & Negative Testing', module: 'Events', role: 'Guest',
      scenario: 'Prevent unauthenticated event creation',
      pre: 'No JWT token',
      steps: 'POST /api/events without Authorization header',
      data: 'title: Unauthorized Event',
      expected: 'HTTP 401 Unauthorized',
      fn: async () => {
        const res = await req('POST', '/api/events', { title: 'Unauthorized Event' });
        return { ok: res.status === 401, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_008', type: 'Functional Testing', module: 'Events', role: 'Admin',
      scenario: 'Edit existing event details',
      pre: 'Event created in TC_API_006',
      steps: 'PUT /api/events/:id with updated title',
      data: 'title: QA Summit 2026 Updated',
      expected: 'HTTP 200 OK',
      fn: async () => {
        const res = await req('PUT', `/api/events/${createdEventId}`, { title: 'QA Summit 2026 Updated' }, adminToken);
        return { ok: res.status === 200, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_009', type: 'Functional Testing', module: 'Registration', role: 'Student',
      scenario: 'Student registers for an event',
      pre: 'Event exists; Student authenticated',
      steps: 'POST /api/events/:id/register',
      data: 'userId: 6a1ae2e71cf51b92f2364790',
      expected: 'HTTP 200 OK',
      fn: async () => {
        const res = await req('POST', `/api/events/${createdEventId}/register`, {
          userId: '6a1ae2e71cf51b92f2364790', userName: 'QA Student', userEmail: uniqueEmail,
          userRole: 'STUDENT', rollNumber: 'CS999', phone: '9876543210',
        }, studentToken);
        return { ok: res.status === 200, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_010', type: 'Functional Testing', module: 'Attendance', role: 'Admin',
      scenario: 'Record QR attendance for registered student',
      pre: 'Student registered for event',
      steps: 'POST /api/events/:id/attendance',
      data: 'userId: 6a1ae2e71cf51b92f2364790',
      expected: 'HTTP 200 OK',
      fn: async () => {
        const res = await req('POST', `/api/events/${createdEventId}/attendance`, { userId: '6a1ae2e71cf51b92f2364790' }, adminToken);
        return { ok: res.status === 200, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_011', type: 'Functional Testing', module: 'Profile', role: 'Student',
      scenario: 'Update student profile phone number',
      pre: 'Student authenticated',
      steps: 'PUT /api/auth/profile',
      data: 'phone: 9998887776',
      expected: 'HTTP 200 OK',
      fn: async () => {
        const res = await req('PUT', '/api/auth/profile', { userId: '6a1ae2e71cf51b92f2364790', phone: '9998887776' }, studentToken);
        return { ok: res.status === 200, actual: `HTTP ${res.status}` };
      },
    },
    {
      id: 'TC_API_012', type: 'Functional Testing', module: 'Events', role: 'Admin',
      scenario: 'Delete event entry',
      pre: 'Event exists',
      steps: 'DELETE /api/events/:id',
      data: `id: ${createdEventId}`,
      expected: 'HTTP 200 OK',
      fn: async () => {
        const res = await req('DELETE', `/api/events/${createdEventId}`, undefined, adminToken);
        return { ok: res.status === 200, actual: `HTTP ${res.status}` };
      },
    },
  ];

  for (let i = 0; i < cases.length; i++) {
    const c = cases[i];
    const start = Date.now();
    let status = 'Failed';
    let actual = '';
    let remarks = '';
    try {
      const out = await c.fn();
      status = out.ok ? 'Passed' : 'Failed';
      actual = out.actual;
      remarks = out.ok ? 'Verified against live Express API' : 'Assertion mismatch';
    } catch (err) {
      status = 'Failed';
      actual = err.message;
      remarks = 'Request error';
    }
    results.push({
      serial: i + 1,
      id: c.id,
      type: c.type,
      module: c.module,
      role: c.role,
      scenario: c.scenario,
      preconditions: c.pre,
      steps: c.steps,
      data: c.data,
      expected: c.expected,
      actual,
      status,
      timeMs: Date.now() - start,
      remarks,
    });
  }
  return results;
}

module.exports = { runApiTests };
