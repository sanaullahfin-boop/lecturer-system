const fs = require('fs');
const { marked } = require('./vendor/marked.umd.js');
let md = fs.readFileSync(require('path').join(__dirname, '..', 'docs', 'USER_GUIDE.md'), 'utf8');
const plain = {
  'Attendance': '**Attendance % = (present + 0.5 × half) ÷ classes counted × 100**',
  'CLO': '**CLO % = marks obtained on mapped assessments ÷ total marks of those assessments × 100**',
  'Total': '**Total % = Σ category marks ÷ Σ marks of categories with marks × 100 + (bonus − negative) ÷ course total × 100**'
};
md = md.replace(/```latex\n([\s\S]*?)```/g, (m, tex) => tex.includes('Attendance') ? plain.Attendance : tex.includes('CLO') ? plain.CLO : plain.Total);
const full = marked.parse(md.replace(/^# .*\n/, ''));
const studentMd = md.match(/## 8\. Student portal guide[\s\S]*?(?=\n## 9\.)/)[0].replace('## 8. Student portal guide (share this with students)', '## Using the student portal');
const student = marked.parse(studentMd);
for (const [file, html] of [['help.html', full], ['student-help.html', student]]) {
  const p = require('path').join(__dirname, '..', file);
  let page = fs.readFileSync(p, 'utf8');
  page = page.replace('__GUIDE_HTML__', html).replace('__STUDENT_GUIDE_HTML__', html);
  // external links open in a new tab
  page = page.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
  fs.writeFileSync(p, page);
}
console.log('help pages built', full.length, student.length);
