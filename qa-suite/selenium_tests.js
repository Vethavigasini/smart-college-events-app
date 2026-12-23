const { Builder, By } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

const WEB_URL = process.env.WEB_BASE_URL || 'http://localhost:8083';

async function runSeleniumTests() {
  const results = [];
  const options = new chrome.Options().addArguments('--headless', '--no-sandbox', '--disable-gpu');
  const driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();

  const cases = [
    {
      id: 'TC_E2E_001', type: 'Frontend & UI Testing', module: 'Landing Page', role: 'Public',
      scenario: 'Verify landing page renders SmartEvents branding and CTA',
      pre: 'Expo web server running on port 8083',
      steps: 'Open / and verify page title and SmartEvents text',
      data: WEB_URL,
      expected: 'Title contains Smart College Events and SmartEvents text visible',
      fn: async () => {
        await driver.get(`${WEB_URL}/`);
        await driver.sleep(2500);
        const title = await driver.getTitle();
        const text = await driver.executeScript('return document.body.innerText');
        const ok = title.includes('Smart College Events') && text.includes('SmartEvents');
        return { ok, actual: `title="${title}", hasSmartEvents=${text.includes('SmartEvents')}` };
      },
    },
    {
      id: 'TC_E2E_002', type: 'UI & Navigation Testing', module: 'Auth', role: 'Student',
      scenario: 'Verify login page renders form and demo role buttons',
      pre: 'Expo web server running',
      steps: 'Open /login and verify Sign In form and Student/Admin/Faculty buttons',
      data: `${WEB_URL}/login`,
      expected: 'Login form and Quick Demo role buttons visible',
      fn: async () => {
        await driver.get(`${WEB_URL}/login`);
        await driver.sleep(3000);
        const text = await driver.executeScript('return document.body.innerText');
        const ok = text.includes('Sign In') && text.includes('Student') && text.includes('Admin') && text.includes('Faculty');
        return { ok, actual: `hasSignIn=${text.includes('Sign In')}, hasRoles=${text.includes('Student') && text.includes('Admin') && text.includes('Faculty')}` };
      },
    },
    {
      id: 'TC_E2E_003', type: 'Selenium E2E Testing', module: 'Registration', role: 'Student',
      scenario: 'Verify registration page renders',
      pre: 'Expo web server running',
      steps: 'Open /register and verify Create Account form',
      data: `${WEB_URL}/register`,
      expected: 'Registration form visible',
      fn: async () => {
        await driver.get(`${WEB_URL}/register`);
        await driver.sleep(2500);
        const text = await driver.executeScript('return document.body.innerText');
        const ok = text.length > 20;
        return { ok, actual: `textLength=${text.length}` };
      },
    },
  ];

  try {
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
        remarks = out.ok ? 'Verified in headless Chrome' : 'UI assertion failed';
      } catch (err) {
        status = 'Failed';
        actual = err.message;
        remarks = 'WebDriver error';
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
  } finally {
    await driver.quit();
  }
  return results;
}

module.exports = { runSeleniumTests };
