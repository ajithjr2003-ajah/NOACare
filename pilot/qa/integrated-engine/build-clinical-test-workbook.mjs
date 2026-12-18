import { readFile, writeFile } from 'node:fs/promises';
import { Workbook, SpreadsheetFile } from '@oai/artifact-tool';

const [input, output, previewPath] = process.argv.slice(2);
const cases = JSON.parse(await readFile(input, 'utf8'));
const workbook = Workbook.create();
const sheet = workbook.worksheets.add('Expected clinical cases');
sheet.showGridLines = false;
const fontName = 'Helvetica Neue';
sheet.getRange(`B2:I${cases.length + 7}`).format.font = { name: fontName, size: 10, color: '#233B50' };
sheet.getRange('A:A').format.columnWidth = 2.83203125;
sheet.getRange('A2').values = [['x']];
sheet.getRange('B2').values = [['NOACare label-derived clinical test cases']];
sheet.getRange('B2').format.font = { name: fontName, size: 14, bold: true, color: '#233B50' };
sheet.getRange('B2:I2').format.borders = { bottom: { style: 'thin', color: '#B4CBD6' } };
sheet.getRange('B3').values = [['Expected clinical cases']];
sheet.getRange('B5').values = [['Expected results were derived from product labels. External clinical reviewer approval remains pending.']];
sheet.getRange('B5').format.font.italic = true;
sheet.getRange('B7:I7').values = [[
  'Case ID', 'Product', 'Synthetic scenario', 'Expected clinical result', 'Observed software result',
  'Label location', 'Primary label', 'Clinical sign-off'
]];
sheet.getRange('B7:I7').format.fill = '#233B50';
sheet.getRange('B7:I7').format.font = { name: fontName, size: 10, bold: true, color: '#FFFFFF' };
const end = cases.length + 7;
sheet.getRange(`B8:I${end}`).values = cases.map(row => [...row.slice(0, 6), '', 'Pending independent review']);
for (const [i, row] of cases.entries()) {
  sheet.getRange(`H${i + 8}`).formulas = [[`=HYPERLINK("${row[6]}","Open label")`]];
}
sheet.getRange(`H8:H${end}`).format.font = { name: fontName, size: 10, underline: 'single', color: '#336B87' };
for (const [col, width] of Object.entries({ B: 13, C: 20, D: 48, E: 51, F: 41, G: 29, H: 14, I: 25 })) {
  sheet.getRange(`${col}:${col}`).format.columnWidth = width;
}
sheet.getRange(`B7:I${end}`).format.wrapText = true;
sheet.getRange(`B7:I${end}`).format.verticalAlignment = 'center';
sheet.getRange('B7:I7').format.horizontalAlignment = 'center';
sheet.getRange(`B8:I${end}`).format.rowHeight = 42;
sheet.freezePanes.freezeRows(7);
workbook.recalculate();
const file = await SpreadsheetFile.exportXlsx(workbook);
await file.save(output);
if (previewPath) {
  const preview = await workbook.render({ sheetName: sheet.name, range: 'A1:I12', scale: 0.7, format: 'png' });
  await writeFile(previewPath, new Uint8Array(await preview.arrayBuffer()));
}
