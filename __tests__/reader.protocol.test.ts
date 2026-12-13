import { chunkString, parseFromWeb, toWebScript } from '../src/reader/protocol';
import { READER_HTML } from '../src/reader/generated/readerHtml';

const { buildHtml, buildModule } = require('../scripts/build-reader.js');

test('parseFromWeb accepts valid messages and rejects malformed or unknown ones', () => {
  expect(parseFromWeb('{"type":"ready"}')).toEqual({ type: 'ready' });
  expect(parseFromWeb('{"type":"relocated","cfi":"c","percentage":0.5,"href":"a","atEnd":false,"locationsReady":true}')).toMatchObject({ percentage: 0.5 });
  expect(parseFromWeb('{"type":"relocated","cfi":"c"}')).toBeNull();
  expect(parseFromWeb('{"type":"selected","cfi":"c"}')).toBeNull();
  expect(parseFromWeb('{"type":"toc","items":"x"}')).toBeNull();
  expect(parseFromWeb('{"type":"evil"}')).toBeNull();
  expect(parseFromWeb('not json')).toBeNull();
  expect(parseFromWeb('null')).toBeNull();
});

test('toWebScript embeds data as a JSON literal so quotes cannot break out of the script', () => {
  const nasty = { type: 'goto' as const, target: `');alert(1);//"` };
  const script = toWebScript(nasty);
  expect(script.startsWith('window.__rn(')).toBe(true);
  const arg = script.slice('window.__rn('.length, script.lastIndexOf(');true;'));
  expect(JSON.parse(arg)).toEqual(nasty);
});

test('chunkString splits and rejoins losslessly', () => {
  const s = 'abcdefghij';
  expect(chunkString(s, 4)).toEqual(['abcd', 'efgh', 'ij']);
  expect(chunkString(s, 4).join('')).toBe(s);
  expect(chunkString('', 4)).toEqual([]);
});

test('committed reader HTML is up to date with reader/reader.js and the bundled libraries', () => {
  expect(buildModule()).toBe(`${require('fs').readFileSync(require('path').join(__dirname, '../src/reader/generated/readerHtml.ts'), 'utf8')}`);
  expect(READER_HTML).toBe(buildHtml());
  expect(READER_HTML).toContain('window.__rn');
  expect(READER_HTML).toContain('ePub');
  expect(READER_HTML).not.toMatch(/https?:\/\/[^"'\s]*\.js/); // no remote script URLs
});
