import assert from 'node:assert/strict';
import test from 'node:test';
import { withoutLostConnection } from '../e2e/support/lost-connection.ts';

// Recorded on GitHub, where it blocked a release although the lesson opened and worked.
const page = 'http://127.0.0.1:45837/cissp-buddy/';
const listen =
  'http://127.0.0.1:8080/google.firestore.v1.Firestore/Listen/channel?VER=8&database=projects%2Fdemo-cissp-buddy%2Fdatabases%2F(default)&RID=rpc&SID=fLRR&AID=0&CI=0&TYPE=xmlhttp&zx=t&t=1';
const failed = `Console error at ${page}: Failed to load resource: net::ERR_FAILED`;
const recorded = [
  `HTTP 400 for ${listen}`,
  `Console error at ${page}: Failed to load resource: the server responded with a status of 400 (Bad Request)`,
  'The app tried to reach https://www.google.com/images/cleardot.gif?zx=y3ykb2wkqbks',
  failed,
];

// Recorded on GitHub too, from a connection that carries what the learner saves.
const write =
  'http://127.0.0.1:8080/google.firestore.v1.Firestore/Write/channel?VER=8&database=projects%2Fdemo-cissp-buddy%2Fdatabases%2F(default)&SID=4b_W&RID=7483&AID=3&zx=p&t=1';
const recordedWhileSaving = [`HTTP 400 for ${write}`, ...recorded.slice(1)];

test('one connection lost by the test database does not fail a lesson that works', () => {
  assert.deepEqual(withoutLostConnection(recorded), []);
  assert.deepEqual(withoutLostConnection(recordedWhileSaving), []);
  // The test may end before Firebase has tried the network.
  assert.deepEqual(withoutLostConnection(recorded.slice(0, 2)), []);
});

test('every other error still counts', () => {
  const crash = `Uncaught error at ${page}: x is not a function`;
  assert.deepEqual(withoutLostConnection([...recorded, crash]), [crash]);
  assert.deepEqual(withoutLostConnection([...recorded, failed]), [failed]);
  assert.equal(withoutLostConnection([...recorded, ...recorded]).length, 8);
  assert.equal(withoutLostConnection([...recorded, ...recordedWhileSaving]).length, 8);
  for (const alone of [
    failed,
    recorded[1],
    recorded[2],
    `HTTP 403 for ${listen}`,
    `HTTP 403 for ${write}`,
    `HTTP 400 for ${write.replace(/&SID=[^&]+/, '')}`,
    `HTTP 400 for ${write.replace('Write/channel', 'Commit')}`,
    'HTTP 404 for http://127.0.0.1:45837/cissp-buddy/content/missing.json',
  ])
    assert.deepEqual(withoutLostConnection([alone]), [alone]);
});
