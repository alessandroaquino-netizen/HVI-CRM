import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as XLSX from 'xlsx';
import { parseNotes, docxXmlToText, matchOwner, weekStart, dropsInWeek, carryOver, DEFAULT_EMAILS } from '../src/agenda/notes.js';

const md = `## **Weekly**
### **Summary**
Shopify theme transfer and system updates aligned Q1 operational goals, with data security priorities established
### Decisions
## **Aligned**
  - **Flexible supplier terms** The system will be updated to accommodate flexible payment terms per supplier.
### **Next steps**
  - \\[Alessandro Aquino\\] Add a CEO rocks section: to the CEO dashboard alongside the team rocks.
  - \\[High Voltage Industries\\] Share the KPI document: with Alessandro.
  - \\[Alessandro Aquino\\] Add a CEO rocks section: to the CEO dashboard alongside the team rocks.
  - Kuerstine: Finish the SEO keywords
### **Details**
**Something**: a long paragraph that must not become a to-do or a takeaway at all, never.`;
const r = parseNotes(md);
assert.equal(r.actions.length, 3);
assert.deepEqual(r.actions[0], { owner: 'Alessandro Aquino', title: 'Add a CEO rocks section', detail: 'to the CEO dashboard alongside the team rocks.' });
assert.equal(r.actions[2].owner, 'Kuerstine'); assert.equal(r.actions[2].title, 'Finish the SEO keywords');
assert.equal(r.takeaways.length, 1); assert.match(r.takeaways[0], /flexible payment terms/i);
assert.deepEqual(parseNotes('just a chat without any list').actions, []);

const xml = '<w:body><w:p><w:r><w:t>Next steps</w:t></w:r></w:p><w:p w:x="1"><w:r><w:t xml:space="preserve">[Aira] Send the </w:t></w:r><w:r><w:t>list &amp; plan</w:t></w:r></w:p></w:body>';
assert.equal(docxXmlToText(xml), 'Next steps\n[Aira] Send the list & plan');
// the browser reads .docx (a zip) with the CFB reader that ships with xlsx
const CFB = XLSX.CFB || XLSX.default?.CFB; assert.ok(CFB, 'CFB available');
const zip = CFB.utils.cfb_new(); CFB.utils.cfb_add(zip, '/word/document.xml', Buffer.from(xml));
const back = CFB.read(CFB.write(zip, { fileType: 'zip', type: 'buffer' }), { type: 'buffer' });
assert.equal(docxXmlToText(Buffer.from(CFB.find(back, '/word/document.xml').content).toString('utf8')).split('\n').length, 2);
if (process.argv[2]) { const c = CFB.read(fs.readFileSync(process.argv[2]), { type: 'buffer' }); const n = parseNotes(docxXmlToText(Buffer.from(CFB.find(c, '/word/document.xml').content).toString('utf8'))); console.log('real file:', n.actions.length, 'actions,', n.takeaways.length, 'takeaways', n.actions.slice(0, 2)); }

const users = [{ email: 'a@x', full_name: 'Alessandro Aquino' }, { email: 'b@x', full_name: 'Aira Viray' }];
assert.equal(matchOwner('Aira', users).email, 'b@x'); assert.equal(matchOwner('High Voltage Industries', users), null);
assert.equal(weekStart('2026-12-18'), '2026-12-14');
assert.equal(dropsInWeek([{ drop_date: '2026-12-18' }, { drop_date: '2026-12-25' }], '2026-12-15').length, 1);
assert.equal(carryOver({ sections: { drop_next: 'Hoodie' } }).drop_this, 'Hoodie');
assert.equal(carryOver(null).email.mon, DEFAULT_EMAILS.mon);
console.log('meeting agenda: all checks passed');
