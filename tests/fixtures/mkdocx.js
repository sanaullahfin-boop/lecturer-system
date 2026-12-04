const fs = require('fs');
const { Document, Packer, Paragraph, Table, TableRow, TableCell, HeadingLevel } = require('docx');
const topics = ['Accounting equation', 'Journal entries', 'Ledger posting', 'Trial balance', 'Adjusting entries', 'Worksheet', 'Income statement', 'Balance sheet', 'Closing entries', 'Merchandising', 'Inventory costing', 'Cash and bank reconciliation', 'Receivables', 'Plant assets', 'Depreciation', 'Liabilities', 'Partnerships', 'Corporations', 'Cash flow statement', 'Financial analysis', 'Revision', 'Revision 2', 'Case study'];
const cell = t => new TableCell({ children: [new Paragraph(String(t))] });
const rows = [new TableRow({ children: ['Week', 'Day', 'Topic'].map(cell) })];
let i = 0;
for (let w = 1; w <= 16; w++) {
  if (w === 8) { rows.push(new TableRow({ children: [cell(w), cell(''), cell('Midterm Exam')] })); continue; }
  if (w === 16) { rows.push(new TableRow({ children: [cell(w), cell(''), cell('Final Exam')] })); continue; }
  for (const d of ['Tuesday', 'Thursday']) rows.push(new TableRow({ children: [cell(w), cell(d), cell(topics[i++ % topics.length])] }));
}
const doc = new Document({ sections: [{ children: [new Paragraph({ text: 'ACC101 Principles of Accounting — Course Plan', heading: HeadingLevel.HEADING_1 }), new Paragraph('Spring 2026'), new Table({ rows })] }] });
Packer.toBuffer(doc).then(b => { fs.writeFileSync('plan.docx', b); console.log('docx ok'); });
