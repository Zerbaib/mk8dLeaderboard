// Private messages of the bot: the optional ones are off by default, turned on and off with /dm (fake Discord client)
require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/db');
const { bot } = require('../src/discord/bot');
const { dm, notifyPending, notifyOvertaken } = require('../src/discord/review');
const { afterApproval, afterRejection } = require('../src/discord/approval');
const { handleCommand, COMMANDS } = require('../src/discord/commands');

let sent = []; // { id, title } of every private message
const closed = new Set(); // users whose DMs are closed
bot.ready = true;
bot.client = { users: { fetch: async (id) => ({ send: async (m) => {
  if (closed.has(id)) throw new Error('Cannot send messages to this user');
  sent.push({ id, title: m.embeds[0].data.title });
} }) } };
test.beforeEach(() => { sent = []; });

// Runs a command and returns the text of its reply (always visible to its author only)
async function run(commandName, userId, options = {}) {
  let reply;
  await handleCommand({ commandName, user: { id: userId, username: `user${userId}` },
    options: { getString: (k) => options[k] ?? null }, reply: async (m) => { reply = m; } });
  assert.ok(reply.flags, 'the reply is ephemeral');
  return reply.embeds[0].data.description;
}
const sub = (id) => ({ id: 1, discord_id: id, player_name: 'Bob', country: 'FR', track_id: 'mario-kart-stadium', cc: 150,
  time_ms: 98000, reject_reason: 'No proof' });
const settle = () => new Promise((resolve) => { setImmediate(resolve); });

test('/dm is registered', () => assert.ok(COMMANDS.some((c) => c.name === 'dm')));

test('no optional message by default', async () => {
  assert.equal(await notifyPending(sub('1')), false);
  afterRejection(sub('1'));
  notifyOvertaken(sub('9'), { rank: 1, tiedWith: [], passed: [{ discord_id: '1', time_ms: 99000, oldRank: 1, newRank: 2 }] });
  await settle();
  assert.deepEqual(sent, []);
  assert.match(await run('dm', '1'), /\*\*off\*\*/);
});

test('/dm on sends the optional messages, /dm off stops them', async () => {
  assert.match(await run('dm', '2', { mode: 'on' }), /\*\*on\*\*/);
  assert.match(await run('dm', '2'), /\*\*on\*\*/);
  await notifyPending(sub('2'));
  afterRejection(sub('2'));
  notifyOvertaken(sub('9'), { rank: 1, tiedWith: [], passed: [{ discord_id: '2', time_ms: 99000, oldRank: 1, newRank: 2 }] });
  await settle();
  assert.equal(sent.length, 4); // the first message of /dm, then the three optional ones
  assert.ok(sent.every((m) => m.id === '2'));
  await run('dm', '2', { mode: 'off' });
  sent = [];
  assert.equal(await notifyPending(sub('2')), false);
  assert.deepEqual(sent, []);
});

test('/dm on tells when the DMs are closed', async () => {
  closed.add('3');
  assert.match(await run('dm', '3', { mode: 'on' }), /can't write to you/);
});

test('/verif shows the code in the reply by default, by DM when turned on', async () => {
  assert.match(await run('verif', '4'), /\d{6}/);
  assert.deepEqual(sent, []);
  store.setDm('5', true);
  assert.doesNotMatch(await run('verif', '5'), /# `\d{6}`/);
  assert.equal(sent.length, 1);
});

test('always sent: time approved, and what goes through dm() (winning code, private leaderboard)', async () => {
  afterApproval({ sub: sub('1'), ranking: null, activity: null });
  await settle();
  assert.deepEqual(sent, [{ id: '1', title: '✅ Time approved' }]);
  assert.equal(await dm('1', 'code'), true);
  assert.equal(sent.length, 2);
});

test('deleting the account forgets the setting', () => {
  require('../src/modules/events'); // creates the contest tables
  store.setDm('6', true);
  store.deleteAccount('6');
  assert.equal(store.wantsDm('6'), false);
});
