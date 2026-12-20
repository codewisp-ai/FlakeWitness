import { label, limit, valid } from './config.js';

const children = {
  testsuites: ['testsuite'],
  testsuite: ['testsuite','testcase','properties','system-out','system-err'],
  testcase: ['failure','error','skipped','system-out','system-err','properties'],
  properties: ['property']
};
const entities = new Map([['amp','&'],['lt','<'],['gt','>'],['quot','"'],['apos',"'"]]);
const xmlChars = /^[\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]*$/u;
const check = ok => valid(ok, 'JUnit XML (malformed or unsupported)');

function decode(text) {
  return text.replace(/&(?:([a-z]+|#\d+|#x[\da-fA-F]+);)?/g, (_, key) => {
    if (entities.has(key)) return entities.get(key);
    check(key?.startsWith('#'));
    const n = key[1] === 'x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
    check(n <= 0x10ffff);
    const char = String.fromCodePoint(n);
    check(xmlChars.test(char));
    return char;
  });
}

// Restricted XML 1.0 grammar. No DTD, external entities, namespaces or recovery.
// A sticky cursor never silently skips text between tags.
function cases(xml) {
  check(xmlChars.test(xml));
  let pos = 0, root = false;
  const rows = [], stack = [];
  function take(re) {
    re.lastIndex = pos;
    const match = re.exec(xml);
    if (match) pos = re.lastIndex;
    return match;
  }
  take(/<\?xml[ \t\r\n]+version[ \t\r\n]*=[ \t\r\n]*(?:"1\.0"|'1\.0')(?:[ \t\r\n]+encoding[ \t\r\n]*=[ \t\r\n]*(?:"[uU][tT][fF]-8"|'[uU][tT][fF]-8'))?(?:[ \t\r\n]+standalone[ \t\r\n]*=[ \t\r\n]*(?:"(?:yes|no)"|'(?:yes|no)'))?[ \t\r\n]*\?>/y);
  while (pos < xml.length) {
    const parent = stack.at(-1);
    if (take(/<!--/y)) {
      const end = xml.indexOf('--',pos);
      check(end >= 0 && xml.startsWith('-->',end));
      pos = end + 3;
      continue;
    }
    if (take(/<!\[CDATA\[/y)) {
      const end = xml.indexOf(']]>',pos);
      check(parent && !Object.hasOwn(children,parent.tag) && end >= 0);
      pos = end + 3;
      continue;
    }
    const text = take(/[^<]+/y);
    if (text) {
      check(!text[0].includes(']]>'));
      if (!parent || Object.hasOwn(children,parent.tag)) check(/^[ \t\n\r]*$/.test(text[0]));
      else decode(text[0]);
      continue;
    }
    const close = take(/<\/([\w.-]+)[ \r\n\t]*>/y);
    if (close) {
      check(stack.pop()?.tag === close[1]);
      continue;
    }
    const tag = take(/<([a-z][\w.-]*)/y)?.[1];
    check(tag && stack.length < 64);
    if (!parent) {
      check(!root && ['testsuite','testsuites'].includes(tag));
      root = true;
    } else {
      check(Object.hasOwn(children,parent.tag) && children[parent.tag].includes(tag));
    }
    const attrs = Object.create(null);
    let end;
    for (;;) {
      const space = take(/[ \r\n\t]+/y);
      end = take(/\/?>/y);
      if (end) break;
      const attr = take(/([a-zA-Z_][\w.-]*)[ \t\r\n]*=[ \t\r\n]*(?:"([^"<]*)"|'([^'<]*)')/y);
      check(space && attr && !Object.hasOwn(attrs,attr[1]));
      attrs[attr[1]] = decode((attr[2] ?? attr[3]).replace(/[\r\n\t]/g,' '));
    }
    const frame = { tag, file: attrs.file || parent?.file };
    if (tag === 'testcase') {
      check(attrs.name);
      frame.row = { name: attrs.name, file: frame.file, classname: attrs.classname };
      rows.push(frame.row);
    }
    if (['failure','error','skipped'].includes(tag)) {
      check(!parent.row.outcome);
      parent.row.outcome = tag;
    }
    if (end[0] !== '/>') stack.push(frame);
  }
  check(root && !stack.length);
  return rows;
}

export function draft(input, target) {
  const bytes = Buffer.from(input);
  valid(bytes.length <= limit, 'file size');
  const xml = new TextDecoder('utf8', { fatal:true, ignoreBOM:true }).decode(bytes);
  const rows = cases(xml.replace(/\r\n?/g,'\n'));
  const matches = rows.filter(row => row.name === target && ['failure','error'].includes(row.outcome));
  if (!matches.length) throw Error('Failing target not found in JUnit report');
  if (matches.length > 1) throw Error('Ambiguous failing target in JUnit report');
  const [hit] = matches;
  valid(hit.classname || hit.file, 'JUnit target (need classname or file)');
  const sequence = [];
  for (const row of rows) {
    if (row === hit) break;
    if (row.outcome === 'skipped') continue;
    if (hit.classname && row.classname !== hit.classname) continue;
    if (hit.file && row.file !== hit.file) continue;
    sequence.push(row.name);
  }
  valid(label(target) && sequence.length <= 64 && sequence.every(label) &&
    !sequence.includes(target) && new Set(sequence).size === sequence.length, 'JUnit selection');
  return { schemaVersion:3, adapter:null, suite:null, target, expectedError:null, sequence, env:null };
}
