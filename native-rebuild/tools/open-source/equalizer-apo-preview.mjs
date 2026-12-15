// Offline feasibility check. No filesystem, registry or device changes.
import assert from 'node:assert/strict';

const captureId = /^\{0\.0\.1\.00000000\}\.\{([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\}$/i;
const include = 'Include: luludesk-mic.txt';
const marker = '# Luludesk microphone preview';

function render(endpoint, db) {
  const match = captureId.exec(endpoint);
  if (!match || match[0] !== endpoint) throw Error('Expected a Windows capture endpoint');
  if (!Number.isInteger(db) || db < 0 || db > 30) throw RangeError('Invalid gain');
  // Equalizer APO 1.4.2 matches the complete GUID token, including braces.
  return [marker, 'Device: {'+match[1]+'}', 'Stage: capture', 'Channel: all',
    'Preamp: '+db+' dB', ''].join('\r\n');
}

// Only append at EOF so selection directives cannot affect subsequent filters.
function preview(original, existingSidecar, endpoint, db) {
  if (existingSidecar !== null || /luludesk-mic\.txt/i.test(original))
    throw Error('Existing file or reference, refusing to overwrite');
  const main = original+'\r\n'+marker+'\r\n'+include+'\r\n';
  const sidecar = render(endpoint, db);
  return {main, sidecar, undo(current, file) {
    if (current !== main || file !== sidecar) throw Error('Configuration changed');
    return {main:original, sidecar:null};
  }};
}

const mic='{0.0.1.00000000}.{12345678-1234-5678-abcd-123456789abc}';
const original='\uFEFF# 音乐\nInclude: music.txt\nDevice: Speakers\nPreamp: -4 dB';
const plan=preview(original,null,mic,6);
assert.ok(plan.main.startsWith(original));
assert.ok(plan.sidecar.includes('Device: {12345678-1234-5678-abcd-123456789abc}\r\nStage: capture\r\nChannel: all\r\nPreamp: 6 dB'));
assert.deepEqual(plan.undo(plan.main,plan.sidecar),{main:original,sidecar:null});
assert.throws(()=>plan.undo(plan.main+'# edit',plan.sidecar));
assert.throws(()=>plan.undo(plan.main,plan.sidecar+'# edit'));
assert.throws(()=>preview(plan.main,null,mic,6));
assert.throws(()=>preview(original,'',mic,6));
assert.throws(()=>render(mic.replace('0.0.1','0.0.0'),6));
assert.throws(()=>render(mic+'\nDevice: all',6));
for(const db of [-1,31,NaN,2.5,'6']) assert.throws(()=>render(mic,db));
console.log('Offline preview passed: capture ID, gain bounds, conflicts and exact rollback.');
