import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveAssetFile } from '../scripts/lib/paths.mjs';
import {
  parseSvgMetadata,
  findDuplicateSvgIds,
  readSvgMetadata,
  SvgParseError,
  validateSvgDocument,
} from '../scripts/lib/svg.mjs';

function throwsSvgError(code) {
  return (error) => {
    assert.ok(error instanceof SvgParseError, `expected SvgParseError, got ${error}`);
    assert.equal(error.code, code);
    return true;
  };
}

test('reads provider SVG metadata from the checked-in profile assets', () => {
  const card = readSvgMetadata(resolveAssetFile('profile-card-1-dark.svg'));
  assert.equal(card.width, 284);
  assert.equal(card.height, 316);
  assert.equal(card.viewBox, '0 0 284 316');
  assert.deepEqual(card.viewBoxValues, [0, 0, 284, 316]);
  assert.equal(card.role, 'img');
  assert.equal(card.ariaLabel, 'CANVASFLOW');

  const hero = readSvgMetadata(resolveAssetFile('profile-hero.svg'));
  assert.equal(hero.width, 900);
  assert.equal(hero.height, 310);
  assert.equal(hero.ariaLabel, 'Yuka Wi GitHub Profile Hero');

  const contact = readSvgMetadata(resolveAssetFile('profile-contact.svg'));
  assert.equal(contact.width, 900);
  assert.equal(contact.height, 128);
  assert.equal(contact.ariaLabel, 'Contact Yuka Wi');
});

test('parses single-quoted attributes, px lengths, and XML entities', () => {
  const metadata = parseSvgMetadata(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox='0, 0, 10, 20' width='10px' height='20' role='img' aria-label='A &amp; B &#x21; &#x110000;'></svg>`,
  );

  assert.equal(metadata.width, 10);
  assert.equal(metadata.height, 20);
  assert.equal(metadata.viewBox, '0, 0, 10, 20');
  assert.deepEqual(metadata.viewBoxValues, [0, 0, 10, 20]);
  assert.equal(metadata.role, 'img');
  assert.equal(metadata.ariaLabel, 'A & B ! &#x110000;');
});

test('rejects malformed or incomplete SVG documents', () => {
  assert.throws(() => parseSvgMetadata(''), throwsSvgError('ERR_INVALID_SVG'));
  assert.throws(() => parseSvgMetadata('<div></div>'), throwsSvgError('ERR_INVALID_SVG'));
  assert.throws(
    () => parseSvgMetadata('<svg width="10" height="10"></svg>'),
    throwsSvgError('ERR_INVALID_SVG'),
  );
  assert.throws(
    () => parseSvgMetadata('<svg viewBox="0 0 10" width="10" height="10"></svg>'),
    throwsSvgError('ERR_INVALID_SVG'),
  );
  assert.throws(
    () => parseSvgMetadata('<svg viewBox="0 0 0 10" width="10" height="10"></svg>'),
    throwsSvgError('ERR_INVALID_SVG'),
  );
  assert.throws(
    () => parseSvgMetadata('<svg viewBox="0 0 10 10" width="0" height="10"></svg>'),
    throwsSvgError('ERR_INVALID_SVG'),
  );
  assert.throws(
    () => parseSvgMetadata('<svg viewBox="0 0 10 10" width="100%" height="10"></svg>'),
    throwsSvgError('ERR_INVALID_SVG'),
  );
  assert.throws(
    () => parseSvgMetadata('<svg viewBox="0 0 10 10" width="wide" height="10"></svg>'),
    throwsSvgError('ERR_INVALID_SVG'),
  );
});

test('readSvgMetadata reports invalid paths and unreadable files', () => {
  assert.throws(() => readSvgMetadata(''), throwsSvgError('ERR_INVALID_SVG_PATH'));
  assert.throws(() => readSvgMetadata(42), throwsSvgError('ERR_INVALID_SVG_PATH'));
  assert.throws(
    () => readSvgMetadata(resolveAssetFile('tests/__missing__.svg')),
    throwsSvgError('ERR_SVG_READ'),
  );
});

test('findDuplicateSvgIds reports repeated ids deterministically', () => {
  assert.deepEqual(
    findDuplicateSvgIds('<svg><g id="a"/><g id="b"/><rect id="a"/><clipPath id="b"/></svg>'),
    [
      { id: 'a', count: 2, elements: ['g', 'rect'] },
      { id: 'b', count: 2, elements: ['g', 'clipPath'] },
    ],
  );
  assert.deepEqual(findDuplicateSvgIds('<svg><g id="a"/></svg>'), []);
  assert.deepEqual(findDuplicateSvgIds(''), []);
});

test('validateSvgDocument rejects duplicate ids, multiple roots, and leading content', () => {
  const rootOpen = '<svg viewBox="0 0 10 10" width="10" height="10" role="img" aria-label="A">';

  assert.throws(
    () => validateSvgDocument(`${rootOpen}<g id="dup"/><rect id="dup"/></svg>`),
    throwsSvgError('ERR_SVG_DUPLICATE_ID'),
  );
  assert.throws(
    () => validateSvgDocument(`note ${rootOpen}</svg>`),
    throwsSvgError('ERR_INVALID_SVG'),
  );
  assert.throws(
    () => validateSvgDocument(`${rootOpen}</svg><svg></svg>`),
    throwsSvgError('ERR_INVALID_SVG'),
  );
});
