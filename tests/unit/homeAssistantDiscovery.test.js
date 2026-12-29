'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const HomeAssistantDiscovery = require('../../app/mqtt/homeAssistantDiscovery');
const { shared } = require('../../app/control/contract');
const golden = require('./homeAssistantDiscovery.golden.json');

const { buildDiscoveryEntities } = HomeAssistantDiscovery;

// The golden file holds what the class published before the entity list was
// extracted into a pure function: three configs, topics and payloads in order.
describe('Home Assistant discovery entities', () => {
	for (const [name, { mqtt, published }] of Object.entries(golden)) {
		it(`lists exactly what was published before the refactor: ${name}`, () => {
			const entities = buildDiscoveryEntities(mqtt);
			assert.deepEqual(entities.map(({ topic, config }) => ({ topic, payload: config })),
				published.map(({ topic, payload }) => ({ topic, payload })));
		});

		it(`publishes that list with retain: ${name}`, async () => {
			const calls = [];
			const client = { isConnected: false, on() {}, publish: async (...args) => { calls.push(args); } };
			await new HomeAssistantDiscovery(client, { mqtt }).publishDiscovery();
			assert.deepEqual(calls, published.map(({ topic, payload, options }) => [topic, payload, options]));
		});
	}

	it('leaves the buttons and status select out without a command topic', () => {
		const withoutCommand = golden.defaultsWithoutCommandTopic.mqtt;
		const withoutEntities = buildDiscoveryEntities(withoutCommand);
		assert.deepEqual(withoutEntities.filter(({ component }) => component === 'button'), []);
		assert.deepEqual(withoutEntities.filter(({ component }) => component === 'select'), []);

		const withCommand = buildDiscoveryEntities(golden.defaultsWithCommandTopic.mqtt);
		assert.equal(withCommand.filter(({ component }) => component === 'button').length, 8);
		const select = withCommand.find(({ component }) => component === 'select');
		assert.ok(select);
		assert.equal(select.config.state_topic, 'teams/status');
		assert.equal(select.config.command_topic, 'teams/command');
		assert.deepEqual(select.config.options, shared.presence.settable);
		assert.match(select.config.value_template, /else 'None'/);
	});
});
