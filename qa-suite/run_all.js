const path = require('path');
const { runApiTests } = require('./api_tests');
const { runLoadTests } = require('./load_tests');
const { runSeleniumTests } = require('./selenium_tests');
const { writeReports } = require('./generate_excel_reports');

(async () => {
  console.log('Running Backend API Tests...');
  const apiRows = await runApiTests();
  console.log(`API Tests: ${apiRows.filter((r) => r.status === 'Passed').length}/${apiRows.length} passed`);

  console.log('Running API Load Tests...');
  const loadRows = await runLoadTests();
  console.log(`Load Tests: ${loadRows.filter((r) => r.status === 'Passed').length}/${loadRows.length} passed`);

  console.log('Running Selenium E2E Tests...');
  const seleniumRows = await runSeleniumTests();
  console.log(`Selenium Tests: ${seleniumRows.filter((r) => r.status === 'Passed').length}/${seleniumRows.length} passed`);

  const outDir = path.resolve(__dirname, '..', 'reports', 'latest');
  const created = writeReports(outDir, { apiRows, seleniumRows, loadRows });
  console.log('Generated Excel reports:', created);
})();
