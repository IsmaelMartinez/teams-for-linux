const { describe, it } = require("node:test");
const assert = require("node:assert");
const CustomBackground = require("../../app/customBackground");

function createService(overrides = {}) {
	const service = new CustomBackground(
		{},
		{
			isCustomBackgroundEnabled: true,
			customBGServiceBaseUrl: "https://bg.example.test/base/",
			...overrides,
		},
	);
	service.initializeCustomBGServiceURL();
	return service;
}

describe("CustomBackground", () => {
	it("no longer downloads or stores a remote background list", () => {
		const service = createService();
		for (const name of [
			"initialize",
			"downloadCustomBGServiceRemoteConfig",
			"onCustomBGServiceConfigDownloadSuccess",
			"onCustomBGServiceConfigDownloadFailure",
		]) {
			assert.strictEqual(service[name], undefined, `${name} should be gone`);
		}
	});

	it("still redirects Teams v2 background image requests to the service", () => {
		const service = createService();
		const result = service.beforeRequestHandlerRedirectUrl({
			url: "https://statics.teams.cdn.office.net/evergreen-assets/backgroundimages/a.jpg",
		});
		assert.deepStrictEqual(result, {
			redirectURL: "https://bg.example.test/base/a.jpg",
		});
	});

	it("does not redirect when the feature is disabled", () => {
		const service = createService({ isCustomBackgroundEnabled: false });
		const result = service.beforeRequestHandlerRedirectUrl({
			url: "https://statics.teams.cdn.office.net/evergreen-assets/backgroundimages/a.jpg",
		});
		assert.strictEqual(result, undefined);
	});
});
