const { test, describe } = require("node:test");
const assert = require("node:assert");
const buildProfilesMenu = require("../../app/menus/profilesMenu");

// ADR-020 Phase 1c.2: pinned profiles get CommandOrControl+Alt+<slot>
// accelerators in Profiles → Switch to, slotted 1-based by their order in the
// profile list. Unpinned profiles get no accelerator. The builder is pure
// (no Electron imports), so the mapping is unit-testable directly.

function fakeMenus(profiles, activeId = null) {
  return {
    profilesManager: {
      list: () => profiles,
      getActive: () => profiles.find((p) => p.id === activeId) || null,
    },
    addProfile: () => {},
    manageProfiles: () => {},
    switchProfile: () => {},
  };
}

function switchToItems(menu) {
  return menu.submenu.find((i) => i.label === "Switch to").submenu;
}

describe("buildProfilesMenu accelerators", () => {
  test("pinned profiles get 1-based Ctrl+Alt slots in list order", () => {
    const menu = buildProfilesMenu(
      fakeMenus([
        { id: "a", name: "A", pinned: true },
        { id: "b", name: "B", pinned: true },
        { id: "c", name: "C", pinned: true },
      ])
    );
    const items = switchToItems(menu);
    assert.strictEqual(items[0].accelerator, "CommandOrControl+Alt+1");
    assert.strictEqual(items[1].accelerator, "CommandOrControl+Alt+2");
    assert.strictEqual(items[2].accelerator, "CommandOrControl+Alt+3");
  });

  test("unpinned profiles get no accelerator", () => {
    const menu = buildProfilesMenu(
      fakeMenus([
        { id: "a", name: "A", pinned: false },
        { id: "b", name: "B" },
      ])
    );
    for (const item of switchToItems(menu)) {
      assert.strictEqual(item.accelerator, undefined);
    }
  });

  test("slots skip unpinned profiles (pinned order, not list index)", () => {
    const menu = buildProfilesMenu(
      fakeMenus([
        { id: "a", name: "A", pinned: false },
        { id: "b", name: "B", pinned: true },
        { id: "c", name: "C", pinned: false },
        { id: "d", name: "D", pinned: true },
      ])
    );
    const items = switchToItems(menu);
    assert.strictEqual(items[0].accelerator, undefined);
    assert.strictEqual(items[1].accelerator, "CommandOrControl+Alt+1");
    assert.strictEqual(items[2].accelerator, undefined);
    assert.strictEqual(items[3].accelerator, "CommandOrControl+Alt+2");
  });

  test("active profile keeps its radio checkmark alongside an accelerator", () => {
    const menu = buildProfilesMenu(
      fakeMenus([{ id: "a", name: "A", pinned: true }], "a")
    );
    const item = switchToItems(menu)[0];
    assert.strictEqual(item.checked, true);
    assert.strictEqual(item.type, "radio");
    assert.strictEqual(item.accelerator, "CommandOrControl+Alt+1");
  });

  test("empty list renders the disabled placeholder with no accelerator", () => {
    const menu = buildProfilesMenu(fakeMenus([]));
    const items = switchToItems(menu);
    assert.strictEqual(items.length, 1);
    assert.strictEqual(items[0].enabled, false);
    assert.strictEqual(items[0].accelerator, undefined);
  });
});

// Ctrl+Alt+PageDown / PageUp cycle through every profile in list order.
describe("buildProfilesMenu cycle items", () => {
  const PROFILES = [
    { id: "a", name: "A", pinned: true },
    { id: "b", name: "B" },
    { id: "c", name: "C" },
  ];

  // `active` can change after the menu is built, as a switch from the pill would.
  function cycling(profiles, activeId) {
    const state = { activeId, switched: [] };
    const menu = buildProfilesMenu({
      profilesManager: {
        list: () => profiles,
        getActive: () => profiles.find((p) => p.id === state.activeId) || null,
      },
      switchProfile: (id) => {
        state.switched.push(id);
        state.activeId = id;
      },
    });
    const item = (label) => menu.submenu.find((i) => i.label === label);
    return { state, next: item("Next profile"), previous: item("Previous profile") };
  }

  test("Next walks every profile, pinned or not, and wraps to the first", () => {
    const { state, next } = cycling(PROFILES, "a");

    next.click();
    next.click();
    next.click();

    assert.deepStrictEqual(state.switched, ["b", "c", "a"]);
  });

  test("Previous walks backwards and wraps to the last", () => {
    const { state, previous } = cycling(PROFILES, "a");

    previous.click();
    previous.click();
    previous.click();

    assert.deepStrictEqual(state.switched, ["c", "b", "a"]);
  });

  test("the target follows the profile active at click time", () => {
    const { state, next, previous } = cycling(PROFILES, "a");

    state.activeId = "b";
    next.click();
    state.activeId = "b";
    previous.click();

    assert.deepStrictEqual(state.switched, ["c", "a"]);
  });

  for (const profiles of [[], [PROFILES[0]]]) {
    test(`with ${profiles.length} profile(s) both are disabled and do nothing`, () => {
      const { state, next, previous } = cycling(profiles, profiles[0]?.id);

      next.click();
      previous.click();

      assert.strictEqual(next.enabled, false);
      assert.strictEqual(previous.enabled, false);
      assert.deepStrictEqual(state.switched, []);
    });
  }

  for (const [platform, expected] of [
    ["linux", ["CommandOrControl+Alt+PageDown", "CommandOrControl+Alt+PageUp"]],
    ["darwin", [undefined, undefined]],
  ]) {
    test(`accelerators on ${platform}`, (t) => {
      const original = process.platform;
      Object.defineProperty(process, "platform", { value: platform });
      t.after(() => Object.defineProperty(process, "platform", { value: original }));

      const { next, previous } = cycling(PROFILES, "a");

      assert.strictEqual(next.enabled, true);
      assert.deepStrictEqual([next.accelerator, previous.accelerator], expected);
    });
  }
});
