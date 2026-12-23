const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const HEADERS = [
  'Serial Number',
  'Test Case ID',
  'Test Type',
  'Module Name',
  'User Role',
  'Test Scenario',
  'Preconditions',
  'Test Steps',
  'Test Data',
  'Expected Result',
  'Actual Result',
  'Execution Status',
  'Execution Time',
  'Remarks',
];

function buildWorkbook(rows, sheetName = 'Test Results') {
  const wb = XLSX.utils.book_new();
  const total = rows.length;
  const passed = rows.filter((r) => r.status === 'Passed').length;
  const failed = rows.filter((r) => r.status === 'Failed').length;
  const skipped = rows.filter((r) => r.status === 'Skipped').length;
  const passPct = total > 0 ? `${((passed / total) * 100).toFixed(2)}%` : '0.00%';

  const summaryData = [
    ['Smart College Events - QA Execution Summary', ''],
    ['Metric', 'Value'],
    ['Total Test Cases', total],
    ['Passed Test Cases', passed],
    ['Failed Test Cases', failed],
    ['Skipped Test Cases', skipped],
    ['Overall Pass Percentage', passPct],
    ['Generated At', new Date().toISOString()],
  ];
  const summaryWs = XLSX.utils.aoa_to_sheet(summaryData);
  summaryWs['!cols'] = [{ wch: 28 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

  const dataRows = rows.map((r, idx) => [
    idx + 1,
    r.id,
    r.type,
    r.module,
    r.role,
    r.scenario,
    r.preconditions,
    r.steps,
    r.data,
    r.expected,
    r.actual,
    r.status,
    `${r.timeMs} ms`,
    r.remarks,
  ]);
  const ws = XLSX.utils.aoa_to_sheet([HEADERS, ...dataRows]);
  ws['!cols'] = [
    { wch: 14 }, { wch: 14 }, { wch: 26 }, { wch: 16 }, { wch: 12 },
    { wch: 38 }, { wch: 28 }, { wch: 38 }, { wch: 28 }, { wch: 32 },
    { wch: 32 }, { wch: 16 }, { wch: 15 }, { wch: 28 },
  ];
  ws['!autofilter'] = { ref: `A1:N${Math.max(1, dataRows.length + 1)}` };
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return wb;
}

function writeReports(outDir, { apiRows, seleniumRows, loadRows }) {
  fs.mkdirSync(outDir, { recursive: true });
  const allRows = [...apiRows, ...seleniumRows, ...loadRows];
  const passedRows = allRows.filter((r) => r.status === 'Passed');
  const failedRows = allRows.filter((r) => r.status === 'Failed');

  const files = {
    'Automation_Report.xlsx': allRows,
    'Execution_Report.xlsx': allRows,
    'Passed_Test_Cases.xlsx': passedRows,
    'Failed_Test_Cases.xlsx': failedRows,
    'Selenium_Test_Report.xlsx': seleniumRows,
    'API_Test_Report.xlsx': apiRows,
    'Load_Test_Report.xlsx': loadRows,
    'Consolidated_Test_Report.xlsx': allRows,
  };

  for (const [filename, rows] of Object.entries(files)) {
    const wb = buildWorkbook(rows);
    XLSX.writeFile(wb, path.join(outDir, filename));
  }
  return Object.keys(files).map((f) => path.join(outDir, f));
}

module.exports = { writeReports };
