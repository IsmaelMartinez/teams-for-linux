# Changelog

## [2.36.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.35.0...v2.36.0) (2026-12-12)


### Features

* **#2476:** custom stickers MVP ([#2550](https://github.com/IsmaelMartinez/teams-for-linux/issues/2550)) ([0c31282](https://github.com/IsmaelMartinez/teams-for-linux/commit/0c31282151255d89a1f62e9652a782ac5c80c6c4))
* add discoverable user themes ([#3081](https://github.com/IsmaelMartinez/teams-for-linux/issues/3081)) ([2084629](https://github.com/IsmaelMartinez/teams-for-linux/commit/2084629225fe3a0e3609dc88f44db6193b7485b2))
* add session D-Bus controls and Teams state signals ([#3059](https://github.com/IsmaelMartinez/teams-for-linux/issues/3059)) ([0b63f8d](https://github.com/IsmaelMartinez/teams-for-linux/commit/0b63f8df4614910c25fd15050af1557a9827fcdc))
* **auth:** add auth.allowLoopbackFor for Okta FastPass ([#3295](https://github.com/IsmaelMartinez/teams-for-linux/issues/3295)) ([42548fd](https://github.com/IsmaelMartinez/teams-for-linux/commit/42548fd595261e8fac0eae31de990ec0eecb2b4c))
* **auth:** add auth.basic.hosts to choose which servers receive basic auth credentials ([#3242](https://github.com/IsmaelMartinez/teams-for-linux/issues/3242)) ([f818dbc](https://github.com/IsmaelMartinez/teams-for-linux/commit/f818dbc6e19c74842be02e4ab5e8b26d96b1fde6))
* **auth:** experimental browser backend for phone passkeys on Linux ([#3260](https://github.com/IsmaelMartinez/teams-for-linux/issues/3260)) ([f32a37c](https://github.com/IsmaelMartinez/teams-for-linux/commit/f32a37c5d2caa0c57339abf44f0f521805ba9f9e))
* **auth:** pre-fill Microsoft web sign-in credentials ([#2761](https://github.com/IsmaelMartinez/teams-for-linux/issues/2761)) ([#2798](https://github.com/IsmaelMartinez/teams-for-linux/issues/2798)) ([c7c0b0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/c7c0b0a5076053a8390c17d8ff213566995427d2))
* **ci:** open the Flathub beta bump PR automatically after a pre-release ([#2930](https://github.com/IsmaelMartinez/teams-for-linux/issues/2930)) ([b2029d5](https://github.com/IsmaelMartinez/teams-for-linux/commit/b2029d5c800e40cecf31efad1d3b62256c0f0d05)), closes [#2880](https://github.com/IsmaelMartinez/teams-for-linux/issues/2880)
* **clientCertificate:** add Linux smartcard PIN dialog and secure prompt ([#2659](https://github.com/IsmaelMartinez/teams-for-linux/issues/2659)) ([509ffbd](https://github.com/IsmaelMartinez/teams-for-linux/commit/509ffbd12a315809981572f3f3c82c425cb7ea8e))
* **config:** add platform.disableUrlPreviews to keep pasted links as plain URLs ([#3234](https://github.com/IsmaelMartinez/teams-for-linux/issues/3234)) ([16002bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/16002bf66a0ae7eeb58b8250a6c8846c1d461e88))
* **config:** add shortcuts and storage namespaces, deprecate their flat names ([#2859](https://github.com/IsmaelMartinez/teams-for-linux/issues/2859)) ([15e1b7f](https://github.com/IsmaelMartinez/teams-for-linux/commit/15e1b7f4cc05235b3cecc8c5d846b34307a36a98))
* **config:** add the ten remaining new nested namespaces and deprecate their flat names ([#2897](https://github.com/IsmaelMartinez/teams-for-linux/issues/2897)) ([b5ee296](https://github.com/IsmaelMartinez/teams-for-linux/commit/b5ee2966379dde72a73e8ca82911478bcfd2fc74))
* **config:** add toNestedConfigFile to migrate flat keys to nested ([#2914](https://github.com/IsmaelMartinez/teams-for-linux/issues/2914)) ([2e14be0](https://github.com/IsmaelMartinez/teams-for-linux/commit/2e14be024d186192b8181f637f4e24bfe6e1616d))
* **config:** default followSystemTheme to true ([#2566](https://github.com/IsmaelMartinez/teams-for-linux/issues/2566)) ([21e927e](https://github.com/IsmaelMartinez/teams-for-linux/commit/21e927e6464762b70ffe014bb809fa5bbacb7d5e))
* **config:** generate config docs + schema from a single source ([#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) Phase 1) ([#2604](https://github.com/IsmaelMartinez/teams-for-linux/issues/2604)) ([f56d1c6](https://github.com/IsmaelMartinez/teams-for-linux/commit/f56d1c67230b7173f0d4f3b0a070ec183bf47748))
* **config:** move the last 18 flat options into notifications, idleDetection, network and auth ([#3142](https://github.com/IsmaelMartinez/teams-for-linux/issues/3142)) ([659b81a](https://github.com/IsmaelMartinez/teams-for-linux/commit/659b81aecb5bf22d4c7a1d4a77be6a5364893465)), closes [#3140](https://github.com/IsmaelMartinez/teams-for-linux/issues/3140) [#2842](https://github.com/IsmaelMartinez/teams-for-linux/issues/2842)
* **config:** offer the migrated config from the Settings menu ([#2915](https://github.com/IsmaelMartinez/teams-for-linux/issues/2915)) ([e5ac708](https://github.com/IsmaelMartinez/teams-for-linux/commit/e5ac7085551004e87f507f75e48afdf79bf49237))
* **config:** show deprecated options once at startup and honour nested names from CLI and env ([#3143](https://github.com/IsmaelMartinez/teams-for-linux/issues/3143)) ([f9f7402](https://github.com/IsmaelMartinez/teams-for-linux/commit/f9f7402b3abff0361f457e924e62c8159a981df7))
* **control:** declare the automation contract and generate its reference ([#3275](https://github.com/IsmaelMartinez/teams-for-linux/issues/3275)) ([8a1fe0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/8a1fe0a6709a87f9ba82dc61d69c6a69684122e6))
* copy a chosen app icon into the user icon theme ([#3031](https://github.com/IsmaelMartinez/teams-for-linux/issues/3031)) ([f67da45](https://github.com/IsmaelMartinez/teams-for-linux/commit/f67da4557c54702d2e66bb6a2fc595a270cc9026))
* **dbus:** add ResetStatus to clear forced presence ([#3230](https://github.com/IsmaelMartinez/teams-for-linux/issues/3230)) ([b4d3e1e](https://github.com/IsmaelMartinez/teams-for-linux/commit/b4d3e1e80c828e42ba09fba4ba7b1d561b8b1f5d))
* **dbus:** add SetStatus presence control ([#3178](https://github.com/IsmaelMartinez/teams-for-linux/issues/3178)) ([5ff80b0](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ff80b0b5fefb05e12ea2c9ade8300061d03d837))
* **dbus:** publish call participants and who is speaking ([#3214](https://github.com/IsmaelMartinez/teams-for-linux/issues/3214)) ([cf56d16](https://github.com/IsmaelMartinez/teams-for-linux/commit/cf56d165eacf3828f4cfb47fa72c79e1f104994c))
* **dbus:** support distinct service names for separate instances ([#3094](https://github.com/IsmaelMartinez/teams-for-linux/issues/3094)) ([8ae34ee](https://github.com/IsmaelMartinez/teams-for-linux/commit/8ae34ee53ef8a92adda494950d7b781c2def704d))
* **deeplink:** put the caret in the compose box after an in-page route ([#2991](https://github.com/IsmaelMartinez/teams-for-linux/issues/2991)) ([d4f6c7c](https://github.com/IsmaelMartinez/teams-for-linux/commit/d4f6c7c872877c8f22acf91f8e06d96d617560ca))
* **deps:** upgrade to Electron 44.9.0 and drop the armv7l builds ([#2995](https://github.com/IsmaelMartinez/teams-for-linux/issues/2995)) ([fa5b086](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa5b086ff3566c6b7f43a87e7bcf7be82f91b1e0))
* **docs:** interactive config explorer ([#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) Phase 2) ([#2606](https://github.com/IsmaelMartinez/teams-for-linux/issues/2606)) ([a68875a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a68875a3145b038125494b3a0421e364f7084e0d))
* **download:** save options, policy-block notification, device-switch guard ([#2652](https://github.com/IsmaelMartinez/teams-for-linux/issues/2652)) ([9ebd4ba](https://github.com/IsmaelMartinez/teams-for-linux/commit/9ebd4ba172e3158abdae723c2663dc99ca292e43))
* **downloads:** drive taskbar progress bar during downloads ([#2512](https://github.com/IsmaelMartinez/teams-for-linux/issues/2512)) ([#2514](https://github.com/IsmaelMartinez/teams-for-linux/issues/2514)) ([146a736](https://github.com/IsmaelMartinez/teams-for-linux/commit/146a73623dfbc3ddf6b78644ee754767afa05eb1))
* **downloads:** notify on download completion ([#2512](https://github.com/IsmaelMartinez/teams-for-linux/issues/2512)) ([#2513](https://github.com/IsmaelMartinez/teams-for-linux/issues/2513)) ([a6c89e8](https://github.com/IsmaelMartinez/teams-for-linux/commit/a6c89e822c5bd1d0534cf6c020eb0a6539ec44ad))
* **linux:** background portal integration for Flatpak ([#2815](https://github.com/IsmaelMartinez/teams-for-linux/issues/2815)) ([#2826](https://github.com/IsmaelMartinez/teams-for-linux/issues/2826)) ([fe6d1df](https://github.com/IsmaelMartinez/teams-for-linux/commit/fe6d1df53923f144a0b2388a7a6b05764751b20e))
* **logging:** name slow-link chunk failures and time the initial load ([#3009](https://github.com/IsmaelMartinez/teams-for-linux/issues/3009)) ([207fc55](https://github.com/IsmaelMartinez/teams-for-linux/commit/207fc5530c66fdac6c32477ec4f8bbf5be5bbb54))
* **macos:** Dock presence overlay and Apple Silicon performance switches ([#2653](https://github.com/IsmaelMartinez/teams-for-linux/issues/2653)) ([9b8b8ab](https://github.com/IsmaelMartinez/teams-for-linux/commit/9b8b8ab78b19fefa86a4e2561162dd8e1f45e1aa))
* **media:** add media.microphone.ignoreSystemMute to decouple Teams mute from OS mic mute ([#2695](https://github.com/IsmaelMartinez/teams-for-linux/issues/2695)) ([e4e3fad](https://github.com/IsmaelMartinez/teams-for-linux/commit/e4e3fadb592c5f210b5ff004c3c91d9d50ef2a2b))
* **menu:** add Open config file and Open config folder to Settings ([#2893](https://github.com/IsmaelMartinez/teams-for-linux/issues/2893)) ([92d42e3](https://github.com/IsmaelMartinez/teams-for-linux/commit/92d42e39e2283acb6883485a6715a00e81fda8bb))
* **menus:** add a menu option to choose a custom app icon ([#2895](https://github.com/IsmaelMartinez/teams-for-linux/issues/2895)) ([6c830a5](https://github.com/IsmaelMartinez/teams-for-linux/commit/6c830a5bd13a0417080fcb2c091c89474488cd7c))
* **mqtt:** add configurable media topic names and mute/unmute commands ([#2608](https://github.com/IsmaelMartinez/teams-for-linux/issues/2608)) ([777d5f4](https://github.com/IsmaelMartinez/teams-for-linux/commit/777d5f4850e16ee846a464b67d585a176057ae31))
* **mqtt:** add leave command to hang up the active call ([#3002](https://github.com/IsmaelMartinez/teams-for-linux/issues/3002)) ([1758844](https://github.com/IsmaelMartinez/teams-for-linux/commit/17588444f989e34c4acf2d04daa29022a9afae46))
* **mqtt:** emit camera-state-changed from renderer for MQTT publishing ([#2582](https://github.com/IsmaelMartinez/teams-for-linux/issues/2582)) ([182d559](https://github.com/IsmaelMartinez/teams-for-linux/commit/182d559de29104af74cc3a66d8d62a41b187ac97))
* **mqtt:** make calendar export over MQTT opt-in ([#3277](https://github.com/IsmaelMartinez/teams-for-linux/issues/3277)) ([fbf9c69](https://github.com/IsmaelMartinez/teams-for-linux/commit/fbf9c698b17c720439b0172abaa9ac81d65056b3))
* **mqtt:** meeting-started detection first pass ([#2587](https://github.com/IsmaelMartinez/teams-for-linux/issues/2587)) ([#2757](https://github.com/IsmaelMartinez/teams-for-linux/issues/2757)) ([a0b9d72](https://github.com/IsmaelMartinez/teams-for-linux/commit/a0b9d72090b2c4b18165c17108adc77b4c2c1c2b))
* **mqtt:** publish incoming-call topic for ring/invite events ([#2572](https://github.com/IsmaelMartinez/teams-for-linux/issues/2572)) ([d7cdd06](https://github.com/IsmaelMartinez/teams-for-linux/commit/d7cdd06092dc2fd0345a2e1fdb191eeb5e821eb6))
* **mqtt:** publish microphone state to {topicPrefix}/microphone ([#2497](https://github.com/IsmaelMartinez/teams-for-linux/issues/2497)) ([e8fe6f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/e8fe6f3104d24a14e46d87bb792cfbeab76cc942))
* **mqtt:** publish the ringing call's caller to incoming-call/caller ([#3022](https://github.com/IsmaelMartinez/teams-for-linux/issues/3022)) ([5682444](https://github.com/IsmaelMartinez/teams-for-linux/commit/568244480fe166054bc6005744bf8c2eaf59a932))
* **multi-account:** a notification click switches to the profile that raised it (ADR-020 Phase 2) ([#3218](https://github.com/IsmaelMartinez/teams-for-linux/issues/3218)) ([0284769](https://github.com/IsmaelMartinez/teams-for-linux/commit/02847690d581d22d1a14cae755d27acb5a3c93eb))
* **multi-account:** aggregate unread across profiles into one tray badge (ADR-020 Phase 2) ([#2980](https://github.com/IsmaelMartinez/teams-for-linux/issues/2980)) ([0fa00f0](https://github.com/IsmaelMartinez/teams-for-linux/commit/0fa00f0845a63b5ba306fec57bae1d095abdf8c5))
* **multi-account:** attribute descendants + profile-view window-open policy (ADR-020 Phase 2) ([#2916](https://github.com/IsmaelMartinez/teams-for-linux/issues/2916)) ([d03f02d](https://github.com/IsmaelMartinez/teams-for-linux/commit/d03f02d311860cf86b331ffd2b8e508837d69983))
* **multi-account:** bottom-left profile switcher pill (ADR-020 Phase 1c.2) ([#2661](https://github.com/IsmaelMartinez/teams-for-linux/issues/2661)) ([1cd8f9b](https://github.com/IsmaelMartinez/teams-for-linux/commit/1cd8f9b12c076e7384823eecb1ab20e5e157d423))
* **multi-account:** per-profile notification and sound switches ([#3198](https://github.com/IsmaelMartinez/teams-for-linux/issues/3198)) ([b6ca62e](https://github.com/IsmaelMartinez/teams-for-linux/commit/b6ca62e66ce54eec061ac372b103afdb5b193394))
* **multi-account:** pin profiles + Ctrl+Alt+1…5 switch shortcuts (ADR-020 Phase 1c.2) ([#2787](https://github.com/IsmaelMartinez/teams-for-linux/issues/2787)) ([08f1db6](https://github.com/IsmaelMartinez/teams-for-linux/commit/08f1db68ac9cb2c9b291659ec1fa4e9916b4cef4))
* **multi-account:** sender→profile attribution map (ADR-020 Phase 2 foundation) ([#2865](https://github.com/IsmaelMartinez/teams-for-linux/issues/2865)) ([d750d6d](https://github.com/IsmaelMartinez/teams-for-linux/commit/d750d6d45e296b8001caa99ce8e957611e899599))
* **multi-account:** unread indicators on the switcher pill ([#3130](https://github.com/IsmaelMartinez/teams-for-linux/issues/3130)) ([7adf613](https://github.com/IsmaelMartinez/teams-for-linux/commit/7adf613d054095f5a250336029952a70b3dae12a))
* **notifications:** add electron.clickAction config for window restore ([#2660](https://github.com/IsmaelMartinez/teams-for-linux/issues/2660)) ([6a41a09](https://github.com/IsmaelMartinez/teams-for-linux/commit/6a41a09aedbe5f6bdcb4a46dd9474d9227c8a804))
* **notifications:** add notifications.timeoutType opt-in ([#2521](https://github.com/IsmaelMartinez/teams-for-linux/issues/2521)) ([503a5b9](https://github.com/IsmaelMartinez/teams-for-linux/commit/503a5b9149931cb8b272b7617bf57c2d98369fad))
* **notifications:** size, position, margin and style options for custom toasts ([#3201](https://github.com/IsmaelMartinez/teams-for-linux/issues/3201)) ([13d9249](https://github.com/IsmaelMartinez/teams-for-linux/commit/13d9249dc39fa7ea896bab71d4a3be0b1303d4ef))
* run native wayland by default on deb, rpm and appimage ([#3129](https://github.com/IsmaelMartinez/teams-for-linux/issues/3129)) ([9b6f4eb](https://github.com/IsmaelMartinez/teams-for-linux/commit/9b6f4eb9236865e5de134f8c1bb2a2e90a7c07e4))
* **screen-sharing:** double-click a picker tile to start sharing ([#3036](https://github.com/IsmaelMartinez/teams-for-linux/issues/3036)) ([c68db5f](https://github.com/IsmaelMartinez/teams-for-linux/commit/c68db5f74533be23604d036838ae7a040a2d8ecf))
* **screenSharing:** full-window picker overlay with detail panel ([#2524](https://github.com/IsmaelMartinez/teams-for-linux/issues/2524)) ([#2543](https://github.com/IsmaelMartinez/teams-for-linux/issues/2543)) ([b04ed4c](https://github.com/IsmaelMartinez/teams-for-linux/commit/b04ed4c65318d106475101012e6ce6d2d329a7d9))
* **security:** refuse IPC from untrusted pages and add a navigation lock ([#3274](https://github.com/IsmaelMartinez/teams-for-linux/issues/3274)) ([055f2e9](https://github.com/IsmaelMartinez/teams-for-linux/commit/055f2e922751ee77749b0b8c81b4d6a50ccb545a))
* **tray:** overlay the presence status on the tray icon ([#3102](https://github.com/IsmaelMartinez/teams-for-linux/issues/3102)) ([4affa8b](https://github.com/IsmaelMartinez/teams-for-linux/commit/4affa8bc779a39145dda29b7888f94b7428cf00c))
* **triage-bot:** seed .github/hats.md taxonomy ([#2548](https://github.com/IsmaelMartinez/teams-for-linux/issues/2548)) ([46d1688](https://github.com/IsmaelMartinez/teams-for-linux/commit/46d1688255d9278d084ba165cbcb8496f3a65bd9))
* **webauthn:** log timeout, phase timings and page aborts ([#2785](https://github.com/IsmaelMartinez/teams-for-linux/issues/2785)) ([c82cd33](https://github.com/IsmaelMartinez/teams-for-linux/commit/c82cd33df6d8f8cb94e21a309a515735f045a60e))
* **webauthn:** show a prompt while waiting for a security key touch ([#2779](https://github.com/IsmaelMartinez/teams-for-linux/issues/2779)) ([4d52dc6](https://github.com/IsmaelMartinez/teams-for-linux/commit/4d52dc6da59806d151c20c2d3279eab3cbd541b6))
* **window:** add an integrated title bar with client-side decorations ([#3174](https://github.com/IsmaelMartinez/teams-for-linux/issues/3174)) ([bef9b88](https://github.com/IsmaelMartinez/teams-for-linux/commit/bef9b88bbe6d5343d49f37200debf965a2075042))
* **window:** add minimizeOnClose option ([#2623](https://github.com/IsmaelMartinez/teams-for-linux/issues/2623)) ([70efed0](https://github.com/IsmaelMartinez/teams-for-linux/commit/70efed0f3d440fedf56d2cb12d887945f46ea7d8))


### Bug Fixes

* **#2383:** also setDesktopName so --class reaches X11 + Wayland ([#2569](https://github.com/IsmaelMartinez/teams-for-linux/issues/2569)) ([a048527](https://github.com/IsmaelMartinez/teams-for-linux/commit/a048527bde6f5529ee35ec2f04209e1e0c4f4d75))
* **#2534:** route getDisplayMedia through in-app picker on Wayland ([f38f28e](https://github.com/IsmaelMartinez/teams-for-linux/commit/f38f28ef81d9c33dd4cbf4d838f9ec940205d311)), closes [#2534](https://github.com/IsmaelMartinez/teams-for-linux/issues/2534)
* **auth:** close the hidden sign-in window on every outcome ([#3333](https://github.com/IsmaelMartinez/teams-for-linux/issues/3333)) ([45d4549](https://github.com/IsmaelMartinez/teams-for-linux/commit/45d45495a8a14796b78e06d4444a6a48e426710e))
* **auth:** default keepMsalCacheEncryptionCookie to on ([#2850](https://github.com/IsmaelMartinez/teams-for-linux/issues/2850)) ([cc007bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/cc007bf1548547953f3b85131a6f8f340c519716))
* **auth:** don't divert main-frame navigations through about:blank handler ([#2605](https://github.com/IsmaelMartinez/teams-for-linux/issues/2605)) ([0853c9d](https://github.com/IsmaelMartinez/teams-for-linux/commit/0853c9d80ca875b83ec2582968a9d22b0362583f)), closes [#2591](https://github.com/IsmaelMartinez/teams-for-linux/issues/2591)
* **auth:** forward pre-login-noise auth signals to reauth recovery ([#2688](https://github.com/IsmaelMartinez/teams-for-linux/issues/2688)) ([b62c6d7](https://github.com/IsmaelMartinez/teams-for-linux/commit/b62c6d7cb1dd5116e68c74d1b13ef938d7865a71))
* **auth:** gate in-app reauth recovery behind reauthRecovery.enabled ([#2633](https://github.com/IsmaelMartinez/teams-for-linux/issues/2633)) ([55b185e](https://github.com/IsmaelMartinez/teams-for-linux/commit/55b185e6375d486049592fd63656949773a64789))
* **auth:** gate worker UPR recovery behind reauthRecovery opt-in ([#2629](https://github.com/IsmaelMartinez/teams-for-linux/issues/2629)) ([9fd1873](https://github.com/IsmaelMartinez/teams-for-linux/commit/9fd187369abccbef8c27b5e171eb3c0454520a7d))
* **auth:** intercept login popups to trigger in-app recovery ([#2622](https://github.com/IsmaelMartinez/teams-for-linux/issues/2622)) ([598f9a6](https://github.com/IsmaelMartinez/teams-for-linux/commit/598f9a6cb8bd6c40697c5dafd34b174d0a5a4fc0))
* **auth:** keep msal cookie persistence on when a partial auth block omits it ([#2928](https://github.com/IsmaelMartinez/teams-for-linux/issues/2928)) ([2b4eece](https://github.com/IsmaelMartinez/teams-for-linux/commit/2b4eecef1c8f988c4f17563f8e0e2bcaf7ceba4b))
* **auth:** Keep msal.cache.encryption cookie on restart ([#2780](https://github.com/IsmaelMartinez/teams-for-linux/issues/2780)) ([12ea841](https://github.com/IsmaelMartinez/teams-for-linux/commit/12ea841fdb13c7b51431ffc953d6f02f2056f451))
* **auth:** keep msal.cache.encryption persistent on every profile session ([#3193](https://github.com/IsmaelMartinez/teams-for-linux/issues/3193)) ([fa86cf0](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa86cf029432f9cf457d64891e5b0e2024396780))
* **auth:** load teams again when sign-out lands on microsoft's signed-out page ([#3169](https://github.com/IsmaelMartinez/teams-for-linux/issues/3169)) ([188dd7f](https://github.com/IsmaelMartinez/teams-for-linux/commit/188dd7fc02c38b3814da43471a07b16130c7b9b6))
* **build:** exclude the compiled cbor-extract from the package instead of deleting it after packing ([#3209](https://github.com/IsmaelMartinez/teams-for-linux/issues/3209)) ([2df360e](https://github.com/IsmaelMartinez/teams-for-linux/commit/2df360e6a65a007356d4c5443dc4856e328be215))
* **build:** macOS Build System & architecture ([#2900](https://github.com/IsmaelMartinez/teams-for-linux/issues/2900)) ([9bd0e3a](https://github.com/IsmaelMartinez/teams-for-linux/commit/9bd0e3afb1bc079e5e2d142f123193a04ddbb90d))
* **build:** retry the snap's PipeWire package download on transient errors ([#3328](https://github.com/IsmaelMartinez/teams-for-linux/issues/3328)) ([b1a4381](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1a438113475d254c8a9677b9dda2a3ab02b236f))
* **build:** ship the prebuilt cbor-extract instead of the runner-compiled copy ([#3194](https://github.com/IsmaelMartinez/teams-for-linux/issues/3194)) ([2247335](https://github.com/IsmaelMartinez/teams-for-linux/commit/22473359ddb316c81172d128cf5a628fe931c67f))
* **call:** release the screen-lock blocker when a call ends without a disconnect event ([#3339](https://github.com/IsmaelMartinez/teams-for-linux/issues/3339)) ([9f80a34](https://github.com/IsmaelMartinez/teams-for-linux/commit/9f80a3413722434659d00958c05e71b84452c453))
* cap the window icon so x11 does not drop it ([#3030](https://github.com/IsmaelMartinez/teams-for-linux/issues/3030)) ([e224058](https://github.com/IsmaelMartinez/teams-for-linux/commit/e224058999c275f3c779456ed8cd29ccbb5192b1))
* **certificate:** apply customCACertsFingerprints to every TLS verification ([#2778](https://github.com/IsmaelMartinez/teams-for-linux/issues/2778)) ([0248b63](https://github.com/IsmaelMartinez/teams-for-linux/commit/0248b63c6c8f3e4a39b2ef444992482030a4a559))
* **ci:** bump electron-builder 26.15.3 -&gt; 26.15.7 to fix DOA snap builds ([#2756](https://github.com/IsmaelMartinez/teams-for-linux/issues/2756)) ([cc5bce1](https://github.com/IsmaelMartinez/teams-for-linux/commit/cc5bce1260d6e6ac96da2072ba01d385b8c9d227))
* **ci:** extract Electron binary with system unzip (e2e) ([#2594](https://github.com/IsmaelMartinez/teams-for-linux/issues/2594)) ([a431a2d](https://github.com/IsmaelMartinez/teams-for-linux/commit/a431a2dad6382b61a60cba119988d7d6ec222e18))
* **ci:** install elfutils for the flatpak smoke build ([#2856](https://github.com/IsmaelMartinez/teams-for-linux/issues/2856)) ([e2e125c](https://github.com/IsmaelMartinez/teams-for-linux/commit/e2e125cb3e8326173218c7225484f6f797f07234))
* **ci:** pin electron-builder to 26.8.1 to restore Windows exe build ([#2697](https://github.com/IsmaelMartinez/teams-for-linux/issues/2697)) ([048b2af](https://github.com/IsmaelMartinez/teams-for-linux/commit/048b2af9587fd0b0f8fcb34385a8535b3e6ad1b1))
* **ci:** use honest release-please PR header ([#2648](https://github.com/IsmaelMartinez/teams-for-linux/issues/2648)) ([92b6cad](https://github.com/IsmaelMartinez/teams-for-linux/commit/92b6caded34f361d9b67c6e7ab33604c18236aa3))
* **config:** deep-merge object option defaults and system/user config ([#3014](https://github.com/IsmaelMartinez/teams-for-linux/issues/3014)) ([ab3a853](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab3a853e56b36a1f8eaea94a33841df17bc62ea9))
* **config:** say where to find Show Updated Config in the deprecation warning ([#3217](https://github.com/IsmaelMartinez/teams-for-linux/issues/3217)) ([61edf0d](https://github.com/IsmaelMartinez/teams-for-linux/commit/61edf0d7fdd5269a2f9476c8ddbc728ad4f77d1e))
* **connection:** clear service workers after a main-frame ERR_FAILED ([#3145](https://github.com/IsmaelMartinez/teams-for-linux/issues/3145)) ([40bc953](https://github.com/IsmaelMartinez/teams-for-linux/commit/40bc953f09ea032d5f7268381336eef36f4faf5c))
* **connection:** don't reload when Teams redirects the initial load ([#3154](https://github.com/IsmaelMartinez/teams-for-linux/issues/3154)) ([d988e1b](https://github.com/IsmaelMartinez/teams-for-linux/commit/d988e1b32d9971bb21fedfc9d4fcc55c39896565)), closes [#3152](https://github.com/IsmaelMartinez/teams-for-linux/issues/3152)
* **custom-background:** stop downloading a background list nothing reads ([#3332](https://github.com/IsmaelMartinez/teams-for-linux/issues/3332)) ([7794fad](https://github.com/IsmaelMartinez/teams-for-linux/commit/7794fadc5e2d02014c8642978f8a2eac683ad502))
* **customCSS:** swallow expected executeJavaScript rejections ([#2540](https://github.com/IsmaelMartinez/teams-for-linux/issues/2540)) ([86ee1cd](https://github.com/IsmaelMartinez/teams-for-linux/commit/86ee1cd53f4b95aedf28d1ce6d356cf2f3abf956))
* **deeplink:** keep a running call through the fallback, on any Teams host ([#2988](https://github.com/IsmaelMartinez/teams-for-linux/issues/2988)) ([56e5b14](https://github.com/IsmaelMartinez/teams-for-linux/commit/56e5b1428e43c5ddd40825ea5add94d10150ae78))
* **deeplink:** route /meet/ links in page instead of reloading ([#3267](https://github.com/IsmaelMartinez/teams-for-linux/issues/3267)) ([88034dd](https://github.com/IsmaelMartinez/teams-for-linux/commit/88034dd57cf5c278bccc34b0ad81d2cd9768b6f3))
* **deeplink:** take a document title change as in-page route consumption ([#2985](https://github.com/IsmaelMartinez/teams-for-linux/issues/2985)) ([5adfcf4](https://github.com/IsmaelMartinez/teams-for-linux/commit/5adfcf47365a68737d739e66fc843a729cc45c47))
* **deps:** bump cross-spawn to 7.1.2 for GHSA-ghv9-86vm-4v8m ([#3298](https://github.com/IsmaelMartinez/teams-for-linux/issues/3298)) ([2b60b3a](https://github.com/IsmaelMartinez/teams-for-linux/commit/2b60b3a872ff5d30ffdf77846c0605bb420b070b))
* **deps:** bump docs-site deps to patched versions (Dependabot) ([#2674](https://github.com/IsmaelMartinez/teams-for-linux/issues/2674)) ([89aa8c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/89aa8c131a54ad6586b16356cadd46dd01831f99))
* **deps:** bump electron to 45.3.2 to stop the screen share crash ([#3213](https://github.com/IsmaelMartinez/teams-for-linux/issues/3213)) ([6802c64](https://github.com/IsmaelMartinez/teams-for-linux/commit/6802c64189604031d438d4e4150fd2f22f397fd3))
* **deps:** bump nanoid in docs-site lockfile to clear advisory [#211](https://github.com/IsmaelMartinez/teams-for-linux/issues/211) ([#2827](https://github.com/IsmaelMartinez/teams-for-linux/issues/2827)) ([f3f5a97](https://github.com/IsmaelMartinez/teams-for-linux/commit/f3f5a971665fdd5e5ee0b0347a45670cb7c2dafb))
* **deps:** bump qs and ws in docs-site to resolve security alerts ([#2573](https://github.com/IsmaelMartinez/teams-for-linux/issues/2573)) ([84aefe8](https://github.com/IsmaelMartinez/teams-for-linux/commit/84aefe84e094bbce8a3124650f23d7f77f7ba5bf))
* **deps:** override vulnerable tar, minimatch and websocket-driver ([#3336](https://github.com/IsmaelMartinez/teams-for-linux/issues/3336)) ([b476524](https://github.com/IsmaelMartinez/teams-for-linux/commit/b4765247d55b060cde71a78769f8b09c274bd3dd))
* **deps:** raise docs-site serialize-javascript override to ^7.1.3 ([#3337](https://github.com/IsmaelMartinez/teams-for-linux/issues/3337)) ([0873847](https://github.com/IsmaelMartinez/teams-for-linux/commit/0873847e8c0143c834e2214bffdc7af6d429842e))
* **deps:** refresh docs-site lockfile to clear http-proxy-middleware advisory ([#2823](https://github.com/IsmaelMartinez/teams-for-linux/issues/2823)) ([4c2785f](https://github.com/IsmaelMartinez/teams-for-linux/commit/4c2785fdc14981e8d13822c872068f22eb4f509c))
* **docs-site:** override tinypool to 2.x for GHSA-5gmw-xhrv-c9v3 / GHSA-85c8-ppgw-ccpr ([#3104](https://github.com/IsmaelMartinez/teams-for-linux/issues/3104)) ([1a51275](https://github.com/IsmaelMartinez/teams-for-linux/commit/1a512753007fd29969652a39a66f1392d20d0718))
* **drag-drop:** restore File.path on dropped files for Teams uploads ([#2679](https://github.com/IsmaelMartinez/teams-for-linux/issues/2679)) ([2d6c99c](https://github.com/IsmaelMartinez/teams-for-linux/commit/2d6c99c415cac38d5cf0dc9c3eb937a3eca156cf))
* **flatpak:** keep the background portal from deleting autostart entries ([#2937](https://github.com/IsmaelMartinez/teams-for-linux/issues/2937)) ([dec907b](https://github.com/IsmaelMartinez/teams-for-linux/commit/dec907bf27245be3db8c5e90a25eaa16bacdcb18))
* **frameless:** update no-drag selectors for Teams top-bar restructure ([#2704](https://github.com/IsmaelMartinez/teams-for-linux/issues/2704)) ([b00b633](https://github.com/IsmaelMartinez/teams-for-linux/commit/b00b6336b038cc011beb8335d8e1295d58cbf553))
* **graph:** follow [@odata](https://github.com/odata).nextLink so get-calendar returns every event ([#3207](https://github.com/IsmaelMartinez/teams-for-linux/issues/3207)) ([a208373](https://github.com/IsmaelMartinez/teams-for-linux/commit/a208373506a7d61c8b6cd24a8cbfbab9fb0d1832))
* **idle:** read GNOME's idle time when powerMonitor is stuck on active ([#3279](https://github.com/IsmaelMartinez/teams-for-linux/issues/3279)) ([d3539ee](https://github.com/IsmaelMartinez/teams-for-linux/commit/d3539eeadfecc955aabb39b7e839db27a7d243fd))
* **idle:** stop hard-exiting on SIGINT/SIGTERM so shutdown flushes storage ([#2743](https://github.com/IsmaelMartinez/teams-for-linux/issues/2743)) ([ab7f46c](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab7f46c7eef36477364ea8362cf813ea094812f6))
* **incoming-call:** never pass caller text to the call command as an option ([#3331](https://github.com/IsmaelMartinez/teams-for-linux/issues/3331)) ([57f7f08](https://github.com/IsmaelMartinez/teams-for-linux/commit/57f7f08329e6bdf798b5d864bab8adfc80c4ce0a))
* **intune:** stop waiting on a broker that never answers ([#3255](https://github.com/IsmaelMartinez/teams-for-linux/issues/3255)) ([a98209a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a98209a69043c3093f0257ee5e9834e4489acae8))
* **ipc:** contain errors thrown by IPC event listeners ([#3241](https://github.com/IsmaelMartinez/teams-for-linux/issues/3241)) ([76b032c](https://github.com/IsmaelMartinez/teams-for-linux/commit/76b032cbeee8fce0a34b2cd7838c14625c28086d))
* **ipc:** make a pending once() listener removable through the security wrapper ([#3055](https://github.com/IsmaelMartinez/teams-for-linux/issues/3055)) ([6c91de8](https://github.com/IsmaelMartinez/teams-for-linux/commit/6c91de8b3f4c1babdba9cc02b457eb12829dbbe0))
* **links:** catch openExternal rejection so unknown schemes don't exit the app ([#3049](https://github.com/IsmaelMartinez/teams-for-linux/issues/3049)) ([79afc94](https://github.com/IsmaelMartinez/teams-for-linux/commit/79afc9474f6c4cdf9c3ab0b558d096e94d087eae))
* **links:** limit links opened outside the app to web, mail, phone and Teams schemes ([#3240](https://github.com/IsmaelMartinez/teams-for-linux/issues/3240)) ([2104f88](https://github.com/IsmaelMartinez/teams-for-linux/commit/2104f88a3621bb89c7523549378ed9295dc2a77f))
* **lint:** lint the whole repo and fix the errors it surfaces ([#3015](https://github.com/IsmaelMartinez/teams-for-linux/issues/3015)) ([a5f8811](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5f881169e1d14af428d4e463beb258cdea725e9))
* **logging:** disable electron-log IPC transport by default ([#3340](https://github.com/IsmaelMartinez/teams-for-linux/issues/3340)) ([f603dbe](https://github.com/IsmaelMartinez/teams-for-linux/commit/f603dbe24e517aba5712a18bc6871161c24ff9a9))
* **logging:** down-level pre-login auth-noise from renderer ([#2564](https://github.com/IsmaelMartinez/teams-for-linux/issues/2564)) ([8de3b2d](https://github.com/IsmaelMartinez/teams-for-linux/commit/8de3b2d6a1a4842882dca6c99ec33928ad2309ee)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **logging:** keep config strings, MQTT topics and link URLs out of the logs ([#3249](https://github.com/IsmaelMartinez/teams-for-linux/issues/3249)) ([f16cf32](https://github.com/IsmaelMartinez/teams-for-linux/commit/f16cf328b64ed4a5e9f1c4770300eb53873d54c8))
* **logging:** remove [#2587](https://github.com/IsmaelMartinez/teams-for-linux/issues/2587) debug instrumentation that shipped in 2.15.0 ([#2814](https://github.com/IsmaelMartinez/teams-for-linux/issues/2814)) ([0af4c07](https://github.com/IsmaelMartinez/teams-for-linux/commit/0af4c0704d4ff9ee6ec44ac1698c0c2ac9ae9ed3))
* **logging:** run renderer log fields through full PII sanitizer ([#2562](https://github.com/IsmaelMartinez/teams-for-linux/issues/2562)) ([bff6d22](https://github.com/IsmaelMartinez/teams-for-linux/commit/bff6d22ace2a37195fb3a98ccf5a88d6f2efb98e)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **logging:** stop logging notification text and page DOM ([#2819](https://github.com/IsmaelMartinez/teams-for-linux/issues/2819)) ([2157c4f](https://github.com/IsmaelMartinez/teams-for-linux/commit/2157c4fdca715789be7b504c4a9f5a49438c9f20))
* **macos:** use 256x256 source for the dock icon ([#2563](https://github.com/IsmaelMartinez/teams-for-linux/issues/2563)) ([8f96c66](https://github.com/IsmaelMartinez/teams-for-linux/commit/8f96c6684445c541241de3ad6dd411736af691f8)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **mainAppWindow:** clear every profile partition on startup ([#2868](https://github.com/IsmaelMartinez/teams-for-linux/issues/2868)) ([ba6e029](https://github.com/IsmaelMartinez/teams-for-linux/commit/ba6e029bebe204d34a9a93f91657534cc0164070))
* **media:** give the Document PiP popup a per-launch frame name ([#3111](https://github.com/IsmaelMartinez/teams-for-linux/issues/3111)) ([7bf248c](https://github.com/IsmaelMartinez/teams-for-linux/commit/7bf248c9cc7e54831f770c7836a3fff32c801374))
* **media:** let the user resize and maximize the meeting pop-out ([#3251](https://github.com/IsmaelMartinez/teams-for-linux/issues/3251)) ([907566b](https://github.com/IsmaelMartinez/teams-for-linux/commit/907566b8dece2cb843635c335c275adcdfdd3532))
* **media:** match the PiP popup's sandbox to its opener and keep it on about:blank ([#3254](https://github.com/IsmaelMartinez/teams-for-linux/issues/3254)) ([a5cd536](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5cd536202a3edfdc4fa2f09d94e183ebe52bf9e))
* **media:** restore audio-level mute detection ([#3125](https://github.com/IsmaelMartinez/teams-for-linux/issues/3125)) ([8aeab7c](https://github.com/IsmaelMartinez/teams-for-linux/commit/8aeab7c55ae39d6974603cf7e0cd498c2407c3e7))
* **media:** restore meeting pop-out by replacing Document Picture-in-Picture ([#3107](https://github.com/IsmaelMartinez/teams-for-linux/issues/3107)) ([7dee649](https://github.com/IsmaelMartinez/teams-for-linux/commit/7dee649e3a58b5e0e0d026426abef0f997f796d3)), closes [#3106](https://github.com/IsmaelMartinez/teams-for-linux/issues/3106)
* **menus:** clear every profile partition on Quit (Clear Storage) ([#2864](https://github.com/IsmaelMartinez/teams-for-linux/issues/2864)) ([689c140](https://github.com/IsmaelMartinez/teams-for-linux/commit/689c14026ef445a679af3f21cfda51f5e6a92e3a))
* **menus:** honour clearStorageData when quitting with clear storage ([#2861](https://github.com/IsmaelMartinez/teams-for-linux/issues/2861)) ([210e331](https://github.com/IsmaelMartinez/teams-for-linux/commit/210e331ca2e7298de27457825498f51b0ee563af))
* **menus:** limit hidden-menubar accelerators to profile switching ([#2821](https://github.com/IsmaelMartinez/teams-for-linux/issues/2821)) ([#2824](https://github.com/IsmaelMartinez/teams-for-linux/issues/2824)) ([2a5be99](https://github.com/IsmaelMartinez/teams-for-linux/commit/2a5be994b712ce07860be99a0de84c15ca1eeeb5))
* **mqtt:** recognize phone and call-queue calls as incoming calls ([#3021](https://github.com/IsmaelMartinez/teams-for-linux/issues/3021)) ([a17c77f](https://github.com/IsmaelMartinez/teams-for-linux/commit/a17c77fe379a3f00f3df41d8a744fc151ad06fd0)), closes [#3019](https://github.com/IsmaelMartinez/teams-for-linux/issues/3019)
* **mqtt:** validate commands and published values against the contract ([#3276](https://github.com/IsmaelMartinez/teams-for-linux/issues/3276)) ([91a9c32](https://github.com/IsmaelMartinez/teams-for-linux/commit/91a9c32bbeed072db4d9e2fa1fbde699ec945e64))
* **multi-account:** inject the screen-sharing script into profile views ([#2981](https://github.com/IsmaelMartinez/teams-for-linux/issues/2981)) ([8be6fc0](https://github.com/IsmaelMartinez/teams-for-linux/commit/8be6fc089fd045dfb4235269484a41abd70084d9))
* **multi-account:** keep overlay views sized to the window after maximize/restore ([#3257](https://github.com/IsmaelMartinez/teams-for-linux/issues/3257)) ([a2a0d4c](https://github.com/IsmaelMartinez/teams-for-linux/commit/a2a0d4ce8394fba07821f2f44bb5d53e96e48233))
* **multi-account:** keep profile views attached so switched-to profiles take input ([#3061](https://github.com/IsmaelMartinez/teams-for-linux/issues/3061)) ([a1a5ba3](https://github.com/IsmaelMartinez/teams-for-linux/commit/a1a5ba34b5fcece59c11490909c109f65c219bd0))
* **multi-account:** open external links and Join Meeting in the active profile ([#3262](https://github.com/IsmaelMartinez/teams-for-linux/issues/3262)) ([244ebb1](https://github.com/IsmaelMartinez/teams-for-linux/commit/244ebb1a48fa04711b85fb36776e6d791c95d6be))
* **multi-account:** rebind screen-share handler per profile session ([#2533](https://github.com/IsmaelMartinez/teams-for-linux/issues/2533)) ([f980dfc](https://github.com/IsmaelMartinez/teams-for-linux/commit/f980dfc27dc744f371c79cb6d78f86845bf09ad9)), closes [#2529](https://github.com/IsmaelMartinez/teams-for-linux/issues/2529)
* **multi-account:** refocus the active profile when the window regains focus ([#3065](https://github.com/IsmaelMartinez/teams-for-linux/issues/3065)) ([44579ea](https://github.com/IsmaelMartinez/teams-for-linux/commit/44579eae84056e8a2afefbed3e4078458b82a411))
* **multi-account:** run auth recovery on the profile that lost its session ([#3263](https://github.com/IsmaelMartinez/teams-for-linux/issues/3263)) ([c63494e](https://github.com/IsmaelMartinez/teams-for-linux/commit/c63494e5a86f48c4d4732b750117ed70874d6a4c))
* **multi-account:** window title follows the active profile ([#3069](https://github.com/IsmaelMartinez/teams-for-linux/issues/3069)) ([3324c0e](https://github.com/IsmaelMartinez/teams-for-linux/commit/3324c0edb649bd8fb659a2c38d4f7a1526795fc4))
* name nested CA option in untrusted cert log ([#3307](https://github.com/IsmaelMartinez/teams-for-linux/issues/3307)) ([cb94933](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb949335744799e6648d43bdeee1ecd51afacd4f)), closes [#3305](https://github.com/IsmaelMartinez/teams-for-linux/issues/3305)
* **navigation:** keep back/forward working after Teams top-bar restructure ([#2672](https://github.com/IsmaelMartinez/teams-for-linux/issues/2672)) ([189cc9f](https://github.com/IsmaelMartinez/teams-for-linux/commit/189cc9f5f28327b3fbd7de97dc87643d7d79f773))
* **net:** add timeout to connectivity probes to prevent hang after resume ([#2635](https://github.com/IsmaelMartinez/teams-for-linux/issues/2635)) ([944770c](https://github.com/IsmaelMartinez/teams-for-linux/commit/944770c2055f6b25052212b306055b4bd0510197))
* **network:** bound the connectivity sweep so a hung probe cannot stall startup ([#2816](https://github.com/IsmaelMartinez/teams-for-linux/issues/2816)) ([ace3bb7](https://github.com/IsmaelMartinez/teams-for-linux/commit/ace3bb75dd1b98f6c0173d7142cea6954fec34f7))
* **network:** don't show blank page on network drop, and dont reload on network resume ([#2969](https://github.com/IsmaelMartinez/teams-for-linux/issues/2969)) ([3d91e25](https://github.com/IsmaelMartinez/teams-for-linux/commit/3d91e25441872076c4c170dcb69e99429ce06ae2))
* **network:** treat ERR_TIMED_OUT as recoverable so the retry loop survives ([#2876](https://github.com/IsmaelMartinez/teams-for-linux/issues/2876)) ([21a8ed2](https://github.com/IsmaelMartinez/teams-for-linux/commit/21a8ed297183195a4f01ecbd16427c2e2af827a6)), closes [#2875](https://github.com/IsmaelMartinez/teams-for-linux/issues/2875)
* **notifications:** keep electron notifications alive so clicks from the list still work ([#3126](https://github.com/IsmaelMartinez/teams-for-linux/issues/3126)) ([d41c13e](https://github.com/IsmaelMartinez/teams-for-linux/commit/d41c13efc18a88b4c20f3b19edf06e0b9814ed6b))
* **notifications:** load sender avatars for electron notifications ([#2809](https://github.com/IsmaelMartinez/teams-for-linux/issues/2809)) ([936ffde](https://github.com/IsmaelMartinez/teams-for-linux/commit/936ffde803b65e8aa7900e68bedcbae1ee1ca4cb))
* **notifications:** relay notification clicks so Teams opens the sending chat ([#2903](https://github.com/IsmaelMartinez/teams-for-linux/issues/2903)) ([32097ad](https://github.com/IsmaelMartinez/teams-for-linux/commit/32097ad49afab7ab3d03cd281f0a487e04879940))
* **notifications:** show Teams for Linux as the notification title on Linux ([#2898](https://github.com/IsmaelMartinez/teams-for-linux/issues/2898)) ([e9c8795](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9c87950380f45a76d2de7978be5605524d67eda))
* **notifications:** use options.title for web and custom paths ([#2789](https://github.com/IsmaelMartinez/teams-for-linux/issues/2789)) ([e9b873d](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9b873dcaf6ca52cd8efbc12c5b182a008e286ab))
* **packaging:** declare ALSA and libgbm in the .deb Depends ([#3070](https://github.com/IsmaelMartinez/teams-for-linux/issues/3070)) ([29f6e9b](https://github.com/IsmaelMartinez/teams-for-linux/commit/29f6e9b5f3c479ecd7121b5bbb71ea0d6d494e16))
* **packaging:** recommend fido2-tools in deb and rpm packages ([#2887](https://github.com/IsmaelMartinez/teams-for-linux/issues/2887)) ([00721f4](https://github.com/IsmaelMartinez/teams-for-linux/commit/00721f4814b08d16783c2d39990327aeaeaf7b1b))
* **paste:** restore File.path on pasted files so Teams uploads accept them ([#2790](https://github.com/IsmaelMartinez/teams-for-linux/issues/2790)) ([fcc3191](https://github.com/IsmaelMartinez/teams-for-linux/commit/fcc31915cbf13b8f2d626819859ac8f4f2ed9cc8))
* **preload:** serialize object-shaped unhandled rejections ([#2561](https://github.com/IsmaelMartinez/teams-for-linux/issues/2561)) ([6720768](https://github.com/IsmaelMartinez/teams-for-linux/commit/6720768f1ac57c766eeda8595a177f8b0838259e)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **protocol:** handle web+msteams links from the Teams launcher ([#3162](https://github.com/IsmaelMartinez/teams-for-linux/issues/3162)) ([a85cef4](https://github.com/IsmaelMartinez/teams-for-linux/commit/a85cef4cae29675f2a41922f544bd2a4d1c3ee23))
* publish unread count over LauncherEntry with packaging-aware desktop URI (badge) ([#2970](https://github.com/IsmaelMartinez/teams-for-linux/issues/2970)) ([f79a179](https://github.com/IsmaelMartinez/teams-for-linux/commit/f79a17952f76ecfd3621c8d09254f261f4b1dc81))
* **quit:** let Teams pages unload when quitting during a call ([#3231](https://github.com/IsmaelMartinez/teams-for-linux/issues/3231)) ([a749fc6](https://github.com/IsmaelMartinez/teams-for-linux/commit/a749fc65a3fa62887f2a83fa94d86087764b4078))
* resolve SonarCloud bug and vulnerability findings ([#2766](https://github.com/IsmaelMartinez/teams-for-linux/issues/2766)) ([25009f6](https://github.com/IsmaelMartinez/teams-for-linux/commit/25009f6445b515964eb78434cfcfdabf777ea1cd))
* **screen-sharing:** pass picker source directly to avoid Wayland ID mismatch ([#2755](https://github.com/IsmaelMartinez/teams-for-linux/issues/2755)) ([82d2950](https://github.com/IsmaelMartinez/teams-for-linux/commit/82d295022cff2089281118da1a218d33fd3072e9))
* **screen-sharing:** use the full resolution when screen sharing ([#2935](https://github.com/IsmaelMartinez/teams-for-linux/issues/2935)) ([3f95932](https://github.com/IsmaelMartinez/teams-for-linux/commit/3f959320c1c010ce2adc993a5491523c812d37b6)), closes [#2933](https://github.com/IsmaelMartinez/teams-for-linux/issues/2933)
* **security:** block webview attach and validate sticker import bytes ([#3053](https://github.com/IsmaelMartinez/teams-for-linux/issues/3053)) ([9666718](https://github.com/IsmaelMartinez/teams-for-linux/commit/9666718a578e1171ca69f2174b5b06c2b7126c19))
* **security:** grant device permissions only to Teams, sign-in and app pages ([#3185](https://github.com/IsmaelMartinez/teams-for-linux/issues/3185)) ([14ffd51](https://github.com/IsmaelMartinez/teams-for-linux/commit/14ffd51744bdcde4bf76a9dcff219ff2692b59a3))
* **security:** harden the preload IPC surface and keep credentials out of the renderer ([#3184](https://github.com/IsmaelMartinez/teams-for-linux/issues/3184)) ([cb1b026](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb1b02687c114100af396c53f8f224515977eb7f))
* **security:** recognize MCAS-proxied Teams origins ([#3237](https://github.com/IsmaelMartinez/teams-for-linux/issues/3237)) ([f77a44f](https://github.com/IsmaelMartinez/teams-for-linux/commit/f77a44f90eb824b847fed99d26fbd88d38672ab6))
* **security:** stop leaking ipcRenderer and pin picker IPC to app pages ([#3054](https://github.com/IsmaelMartinez/teams-for-linux/issues/3054)) ([ce6c9d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/ce6c9d42b18e63dd4ac8deed296e0121c1dd591e))
* **snap:** bundle libpipewire so Wayland screen sharing uses PipeWire ([#3181](https://github.com/IsmaelMartinez/teams-for-linux/issues/3181)) ([bdcc638](https://github.com/IsmaelMartinez/teams-for-linux/commit/bdcc63896c1ecb5a8f0961c72843f123f6c21940))
* **snap:** isolate fontconfig cache to prevent square font rendering ([#3103](https://github.com/IsmaelMartinez/teams-for-linux/issues/3103)) ([383766c](https://github.com/IsmaelMartinez/teams-for-linux/commit/383766cad87da4fe163d41e770dc5efaf93048c2))
* **snap:** pin electron-builder to 26.14.0 to restore snap launch ([#2686](https://github.com/IsmaelMartinez/teams-for-linux/issues/2686)) ([b87de0b](https://github.com/IsmaelMartinez/teams-for-linux/commit/b87de0b195896e4dc8712b39ac99bef15112f7e0))
* **snap:** revert core22 -&gt; core24 migration ([#2758](https://github.com/IsmaelMartinez/teams-for-linux/issues/2758)) ([#2906](https://github.com/IsmaelMartinez/teams-for-linux/issues/2906)) ([1353ce1](https://github.com/IsmaelMartinez/teams-for-linux/commit/1353ce1916bfde30a2388766ad0591e6df1193f9))
* **snap:** stop the desktop launcher aborting before Electron starts ([#2948](https://github.com/IsmaelMartinez/teams-for-linux/issues/2948)) ([a089fab](https://github.com/IsmaelMartinez/teams-for-linux/commit/a089fab590870dddd30496cd79489f86db90cabe))
* **sonar:** exclude declarative config schema from duplication checks ([#2793](https://github.com/IsmaelMartinez/teams-for-linux/issues/2793)) ([e54c9d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/e54c9d474504e60799f720fd4c5cd517df527c65))
* **speakingindicator:** move the indicator above the sticker button ([#3211](https://github.com/IsmaelMartinez/teams-for-linux/issues/3211)) ([b1f84e0](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1f84e05217d0c46cccf660ede102c62b593776d))
* **startup:** disable UsePortalAccentColor on Linux so the OS dark theme is followed ([#3071](https://github.com/IsmaelMartinez/teams-for-linux/issues/3071)) ([d308758](https://github.com/IsmaelMartinez/teams-for-linux/commit/d308758590cfe465bdcc6c59b185f127a9db391e)), closes [#3023](https://github.com/IsmaelMartinez/teams-for-linux/issues/3023)
* **stickers:** check every redirect of a URL import and ignore synthetic clicks ([#3329](https://github.com/IsmaelMartinez/teams-for-linux/issues/3329)) ([f5d8b57](https://github.com/IsmaelMartinez/teams-for-linux/commit/f5d8b57edf47a5b2fc50c170d2e94c426cb44439))
* **theme:** revert followSystemTheme default to false ([#2732](https://github.com/IsmaelMartinez/teams-for-linux/issues/2732)) ([ea4999e](https://github.com/IsmaelMartinez/teams-for-linux/commit/ea4999e477d0de39f24f030e972d19fce60f18ae))
* **theme:** stop setting followOsTheme to prevent GraphQL rejection ([#2673](https://github.com/IsmaelMartinez/teams-for-linux/issues/2673)) ([19afd0c](https://github.com/IsmaelMartinez/teams-for-linux/commit/19afd0cd1cf692f59295ec7e28839cb9589c8f4c))
* **tray:** clear badge reliably by widening title observation and fixing update race ([#2643](https://github.com/IsmaelMartinez/teams-for-linux/issues/2643)) ([689d93a](https://github.com/IsmaelMartinez/teams-for-linux/commit/689d93a96314595f0741848b74ac0aaeef609d4b))
* **ui:** point dialog placeholders at teams.cloud.microsoft ([#2797](https://github.com/IsmaelMartinez/teams-for-linux/issues/2797)) ([a6843d3](https://github.com/IsmaelMartinez/teams-for-linux/commit/a6843d3e0324a38afd5dcc0bee7036bbace62f3a))
* **webauthn:** allow extra login origins via auth.webauthn.extraOrigins ([#2945](https://github.com/IsmaelMartinez/teams-for-linux/issues/2945)) ([9056ea5](https://github.com/IsmaelMartinez/teams-for-linux/commit/9056ea5dc126f4295712cfd62d669e5d4612bb7a))
* **webauthn:** ask for a single security key touch ([#2889](https://github.com/IsmaelMartinez/teams-for-linux/issues/2889)) ([7291364](https://github.com/IsmaelMartinez/teams-for-linux/commit/729136435022115aa52193bb39d973b9e123cc1e)), closes [#2922](https://github.com/IsmaelMartinez/teams-for-linux/issues/2922)
* **webauthn:** give reconstructed authenticator responses their real prototypes ([#2890](https://github.com/IsmaelMartinez/teams-for-linux/issues/2890)) ([3119b05](https://github.com/IsmaelMartinez/teams-for-linux/commit/3119b05672aa350dc8b4b1ae310ac6e6e3cc68ab))
* **webauthn:** hide webauthn from the page when no key backend will answer ([#3245](https://github.com/IsmaelMartinez/teams-for-linux/issues/3245)) ([b96ecaa](https://github.com/IsmaelMartinez/teams-for-linux/commit/b96ecaa31b2bf9b130f238e884d08ed924f5afc2))
* **webauthn:** keep native WebAuthn when a security key is plugged in ([#3264](https://github.com/IsmaelMartinez/teams-for-linux/issues/3264)) ([a772f22](https://github.com/IsmaelMartinez/teams-for-linux/commit/a772f2234d8a9d12c6f1e895d9edf0f29697d605))
* **webauthn:** log a hint when a subframe is skipped from the allowlist ([#3052](https://github.com/IsmaelMartinez/teams-for-linux/issues/3052)) ([e9c54ee](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9c54eedcd3b3555fa3b8762f7b9842a5d6e339f))
* **webauthn:** resolve discoverable sign-ins via credential management ([#2917](https://github.com/IsmaelMartinez/teams-for-linux/issues/2917)) ([90102b4](https://github.com/IsmaelMartinez/teams-for-linux/commit/90102b44c61cdb0aa1ed3100125a7d6ec789fcdb))
* **webauthn:** return PublicKeyCredential-compatible responses ([#2878](https://github.com/IsmaelMartinez/teams-for-linux/issues/2878)) ([d9dfbfb](https://github.com/IsmaelMartinez/teams-for-linux/commit/d9dfbfbaa3a4acef24605892368f3feac66c159a))
* **webauthn:** sign the iframe's own origin for relayed ceremonies ([#2828](https://github.com/IsmaelMartinez/teams-for-linux/issues/2828)) ([#2829](https://github.com/IsmaelMartinez/teams-for-linux/issues/2829)) ([e9db7b2](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9db7b2f9cc2dd2430d6f47c56370ba3cf2ae9e8))
* **webauthn:** skip the extraOrigins hint for Teams' own Microsoft frames ([#3341](https://github.com/IsmaelMartinez/teams-for-linux/issues/3341)) ([61de42f](https://github.com/IsmaelMartinez/teams-for-linux/commit/61de42f42cec5f6d2d47f9fecd2e41e9e52a7739)), closes [#3312](https://github.com/IsmaelMartinez/teams-for-linux/issues/3312)
* **webauthn:** survive the FIDO2 PIN landing on an exited child ([#2921](https://github.com/IsmaelMartinez/teams-for-linux/issues/2921)) ([f7f5199](https://github.com/IsmaelMartinez/teams-for-linux/commit/f7f5199ab87087c4a9db602a54ceb72bf347112b))
* **webauthn:** wait for a security key instead of failing when none is plugged in ([#3168](https://github.com/IsmaelMartinez/teams-for-linux/issues/3168)) ([1266c3e](https://github.com/IsmaelMartinez/teams-for-linux/commit/1266c3e155d3cb8dd7c99ff073e1f05bc0dd5d38))
* **window:** enforce a minimum window size to prevent a 1x1 restore ([#3003](https://github.com/IsmaelMartinez/teams-for-linux/issues/3003)) ([d6c858c](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6c858ca9bf1a560abea54ffd540e311f3816a38))
* **window:** show app.title in the window title to tell instances apart ([#3038](https://github.com/IsmaelMartinez/teams-for-linux/issues/3038)) ([7025750](https://github.com/IsmaelMartinez/teams-for-linux/commit/702575094a91a23a16702a5302863c09dde5e216))
* **windows:** match in-app link popups' sandbox to their opener ([#3285](https://github.com/IsmaelMartinez/teams-for-linux/issues/3285)) ([4e712b7](https://github.com/IsmaelMartinez/teams-for-linux/commit/4e712b7d5199620d5283f26e761fde5ae425ffd6))


### Performance

* bound timestamp polling, cache tray base icon, parallelise cache scans ([#2837](https://github.com/IsmaelMartinez/teams-for-linux/issues/2837)) ([d623daf](https://github.com/IsmaelMartinez/teams-for-linux/commit/d623dafadc008a7c257424664c5c5af120769091))
* **deeplink:** route deep links in page instead of reloading ([#2950](https://github.com/IsmaelMartinez/teams-for-linux/issues/2950)) ([543cacb](https://github.com/IsmaelMartinez/teams-for-linux/commit/543cacbc89db9c6b8ff52a62bb08ee5ff5c57cfe))


### Code Improvements

* **config:** aggregate deprecation warnings into one message ([#2858](https://github.com/IsmaelMartinez/teams-for-linux/issues/2858)) ([3992d37](https://github.com/IsmaelMartinez/teams-for-linux/commit/3992d37f5e61d3ab5415b7274a3eadda0ca328c4))
* **config:** remove six deprecated config keys ([#2567](https://github.com/IsmaelMartinez/teams-for-linux/issues/2567)) ([4710fb5](https://github.com/IsmaelMartinez/teams-for-linux/commit/4710fb53436b32b178301e3d2108fc2e66ea0c49))
* **ipc:** remove IPC handlers and page methods that nothing calls ([#3247](https://github.com/IsmaelMartinez/teams-for-linux/issues/3247)) ([8f398f9](https://github.com/IsmaelMartinez/teams-for-linux/commit/8f398f9899e2ed696deb93ae7d5926ccd88da56c))
* **multi-account:** scope custom-background URL per instance; close out Phase 1 audit docs ([#2626](https://github.com/IsmaelMartinez/teams-for-linux/issues/2626)) ([aa1d07d](https://github.com/IsmaelMartinez/teams-for-linux/commit/aa1d07ddd9a1ba58b2dd6ce554e927531ee159f1))
* remove explicit ozone-platform default ([#2506](https://github.com/IsmaelMartinez/teams-for-linux/issues/2506)) ([8bbea01](https://github.com/IsmaelMartinez/teams-for-linux/commit/8bbea0161a80c39c3358913648be6b3ba25bf520))
* **security:** name every Teams and Microsoft host list in one module ([#3273](https://github.com/IsmaelMartinez/teams-for-linux/issues/3273)) ([c3ccc73](https://github.com/IsmaelMartinez/teams-for-linux/commit/c3ccc73f97f75dac5352927a018e413bd14568a1))
* **startup:** check disable-features tokens through a Set ([#3079](https://github.com/IsmaelMartinez/teams-for-linux/issues/3079)) ([afee6b1](https://github.com/IsmaelMartinez/teams-for-linux/commit/afee6b1e3aafc280d9ed9fd6b0512a290c494105))


### Documentation

* add missing commands and CI gotchas to CLAUDE.md ([#2882](https://github.com/IsmaelMartinez/teams-for-linux/issues/2882)) ([c61f0d0](https://github.com/IsmaelMartinez/teams-for-linux/commit/c61f0d007fcae725af2e2ddb95c6d0003bb64c13))
* add privacy and data protection statement ([#2742](https://github.com/IsmaelMartinez/teams-for-linux/issues/2742)) ([189a26d](https://github.com/IsmaelMartinez/teams-for-linux/commit/189a26ddcfa317e150f7069bbb07b21465ff0ba8)), closes [#2741](https://github.com/IsmaelMartinez/teams-for-linux/issues/2741)
* add vylen linux install/remove instruction ([#2559](https://github.com/IsmaelMartinez/teams-for-linux/issues/2559)) ([2f6c976](https://github.com/IsmaelMartinez/teams-for-linux/commit/2f6c97661d1f0b193de1fc425940c8de5b5656b5))
* ADR catch-up, research index retirement and documentation sweep ([#3196](https://github.com/IsmaelMartinez/teams-for-linux/issues/3196)) ([ab01116](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab011161f7f0c31051f3e6a1bcced588b1c11807))
* **adr:** add ADR 028 rejecting OTC pre-fill on third-party IdPs ([#2881](https://github.com/IsmaelMartinez/teams-for-linux/issues/2881)) ([d639b42](https://github.com/IsmaelMartinez/teams-for-linux/commit/d639b42ac6c00b93cec0274f69b71d49f5627ca9)), closes [#2869](https://github.com/IsmaelMartinez/teams-for-linux/issues/2869)
* **adr:** add ADR-028 to the docs sidebar ([#2884](https://github.com/IsmaelMartinez/teams-for-linux/issues/2884)) ([cfe4ce9](https://github.com/IsmaelMartinez/teams-for-linux/commit/cfe4ce992c32d3c114769015d6217ef418f78420)), closes [#2609](https://github.com/IsmaelMartinez/teams-for-linux/issues/2609)
* **adr:** add the unsandboxed popup rule to ADR-035 ([#3244](https://github.com/IsmaelMartinez/teams-for-linux/issues/3244)) ([7ee17b0](https://github.com/IsmaelMartinez/teams-for-linux/commit/7ee17b0193db3dae585d43b2d967a5f7190fd04c))
* **adr:** ADR-025 config option naming convention ([#2836](https://github.com/IsmaelMartinez/teams-for-linux/issues/2836)) ([dcafe0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/dcafe0a91e87e6379f3075713301fc2791fce441))
* **adr:** ADR-026 performance audit outcomes ([#2838](https://github.com/IsmaelMartinez/teams-for-linux/issues/2838)) ([7689e1d](https://github.com/IsmaelMartinez/teams-for-linux/commit/7689e1d5ae4ced8057cf92e8d2e7cfbc0bd5676e))
* **adr:** ADR-029 configuration schema as single source of truth ([#2956](https://github.com/IsmaelMartinez/teams-for-linux/issues/2956)) ([8672658](https://github.com/IsmaelMartinez/teams-for-linux/commit/86726585810e423ca86dc7b900768866ddd7a38a))
* **adr:** ADR-030 Graph API access via the Teams session token ([#2957](https://github.com/IsmaelMartinez/teams-for-linux/issues/2957)) ([92459a7](https://github.com/IsmaelMartinez/teams-for-linux/commit/92459a7ad62991caa6c096532b400d7014440659))
* **adr:** ADR-031 keep the ozone-platform x11 default on Wayland ([#2958](https://github.com/IsmaelMartinez/teams-for-linux/issues/2958)) ([b428cfc](https://github.com/IsmaelMartinez/teams-for-linux/commit/b428cfc31cb6fafd420574693d98b0301b3bf3c3))
* **adr:** ADR-032 opt-in secondary window for calls, supersedes ADR-010 ([#3000](https://github.com/IsmaelMartinez/teams-for-linux/issues/3000)) ([b1259b9](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1259b92a412a594ccc5036dfd4e9c4cabe81770))
* **adr:** fold the FIDO2 touch prompt research into ADR-021 ([#2952](https://github.com/IsmaelMartinez/teams-for-linux/issues/2952)) ([33935ce](https://github.com/IsmaelMartinez/teams-for-linux/commit/33935cedb71ad5c457fa9468b756237222594283))
* **adr:** leave the rename mechanism undecided in ADR-025 ([#2843](https://github.com/IsmaelMartinez/teams-for-linux/issues/2843)) ([9c3fb70](https://github.com/IsmaelMartinez/teams-for-linux/commit/9c3fb7010b814d57584acf4cd33b04b6caa955ad))
* **adr:** mark ADR-018 superseded now the triage bot is retired ([#3191](https://github.com/IsmaelMartinez/teams-for-linux/issues/3191)) ([83e8ead](https://github.com/IsmaelMartinez/teams-for-linux/commit/83e8ead18d9aee4d1e27729cc0125322424b800a))
* **adr:** record why the flat-name removal moved to 2.36.0 ([#3222](https://github.com/IsmaelMartinez/teams-for-linux/issues/3222)) ([ec48f6c](https://github.com/IsmaelMartinez/teams-for-linux/commit/ec48f6c3ba9f1950618fd159321fe207294d8086))
* **adr:** update statuses for ADR-012, 014, 019, 020, 021, 022 and refresh the index ([#2955](https://github.com/IsmaelMartinez/teams-for-linux/issues/2955)) ([3cafab6](https://github.com/IsmaelMartinez/teams-for-linux/commit/3cafab687eccd1cdb7a62ac3f7ef9a213d9f8679))
* align the apt source file name with teamsforlinux.de ([#3177](https://github.com/IsmaelMartinez/teams-for-linux/issues/3177)) ([83cad6e](https://github.com/IsmaelMartinez/teams-for-linux/commit/83cad6e4911084a992a185e5b37d1fe5cb23f25f))
* **appimage:** note that libfuse2 is no longer required from 2.30.0 ([#3186](https://github.com/IsmaelMartinez/teams-for-linux/issues/3186)) ([838a12b](https://github.com/IsmaelMartinez/teams-for-linux/commit/838a12bfd524fbfc656599b50e99c567c9c46c5d))
* **certificate:** document NSS trust store for TLS-inspecting proxies ([#2776](https://github.com/IsmaelMartinez/teams-for-linux/issues/2776)) ([b1e7e67](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1e7e67ef73d55b77cedab11b55945fa5f353b31))
* **config:** config-file validation, generated docs and explorer for [#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) phases 3a/4 ([#2642](https://github.com/IsmaelMartinez/teams-for-linux/issues/2642)) ([576db6b](https://github.com/IsmaelMartinez/teams-for-linux/commit/576db6b20064e0f48eb8a6c47e0ba63e1be9e0a6))
* **config:** phase 0 of config/docs UX initiative ([#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597)) ([#2602](https://github.com/IsmaelMartinez/teams-for-linux/issues/2602)) ([549d7d7](https://github.com/IsmaelMartinez/teams-for-linux/commit/549d7d7c9656bc3741bd03dfa894234d2fa6563d))
* **config:** record [#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) phase 3b plan, migration as optional companion ([#2657](https://github.com/IsmaelMartinez/teams-for-linux/issues/2657)) ([35c487d](https://github.com/IsmaelMartinez/teams-for-linux/commit/35c487da55838e254a88e9eafd8e1a252adf2582))
* correct stale ADR status and upstream claims, add multi-account roadmap entry ([#2923](https://github.com/IsmaelMartinez/teams-for-linux/issues/2923)) ([88e0144](https://github.com/IsmaelMartinez/teams-for-linux/commit/88e0144e9a422a5dd15385b94546efa652493402))
* **dbus:** explain how to write a device bridge on the control API ([#3153](https://github.com/IsmaelMartinez/teams-for-linux/issues/3153)) ([60cd169](https://github.com/IsmaelMartinez/teams-for-linux/commit/60cd169e31cf48728e75d0032ef0e6654a29190b))
* describe versions relative to the release stream instead of hard-coded numbers ([#3199](https://github.com/IsmaelMartinez/teams-for-linux/issues/3199)) ([308b6f4](https://github.com/IsmaelMartinez/teams-for-linux/commit/308b6f4ee860127cdf1b92e7933e6b4c66a1fe82))
* documentation cleanup and HA discovery docs ([#2575](https://github.com/IsmaelMartinez/teams-for-linux/issues/2575)) ([6eca43c](https://github.com/IsmaelMartinez/teams-for-linux/commit/6eca43cfeca0dddf16062340641f6499aab4afdf))
* fix dead Electron accelerator links ([#3228](https://github.com/IsmaelMartinez/teams-for-linux/issues/3228)) ([ca40170](https://github.com/IsmaelMartinez/teams-for-linux/commit/ca4017031150ec99a1cdadd07472b1ce272ddb5e))
* fix debug --logConfig flag and sample config.json ([#3306](https://github.com/IsmaelMartinez/teams-for-linux/issues/3306)) ([0c31d95](https://github.com/IsmaelMartinez/teams-for-linux/commit/0c31d95252443c93e8339c07540a0b0e10729f04))
* **flatpak:** document the TimeoutStopSec workaround for the slow shutdown ([#3223](https://github.com/IsmaelMartinez/teams-for-linux/issues/3223)) ([2b4119a](https://github.com/IsmaelMartinez/teams-for-linux/commit/2b4119a36d0ecf40a133d572b6b55ebe28ce64cb))
* **idle:** document driving the idle state file on Wayland ([#2873](https://github.com/IsmaelMartinez/teams-for-linux/issues/2873)) ([d57d352](https://github.com/IsmaelMartinez/teams-for-linux/commit/d57d352ce5f31eb21e36c27450e6fc431ce07acd)), closes [#2851](https://github.com/IsmaelMartinez/teams-for-linux/issues/2851)
* **install:** document the beta apt/rpm channel for pre-releases ([#2638](https://github.com/IsmaelMartinez/teams-for-linux/issues/2638)) ([d53d0f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/d53d0f3f5de0dcc53b2e6ef4ec33e4fbd89f9343)), closes [#2637](https://github.com/IsmaelMartinez/teams-for-linux/issues/2637)
* link the community headset bridge and fix two shortcut rows ([#3195](https://github.com/IsmaelMartinez/teams-for-linux/issues/3195)) ([156aaa6](https://github.com/IsmaelMartinez/teams-for-linux/commit/156aaa6d27b60b72567e1e6cf7c8a8d3dabf2617))
* move CLAUDE.md to AGENTS.md (ADR-036) ([#3197](https://github.com/IsmaelMartinez/teams-for-linux/issues/3197)) ([c4790c0](https://github.com/IsmaelMartinez/teams-for-linux/commit/c4790c02562dba7136f6dfab54a5ec6234529929))
* move repository install instructions to the dedicated webpage ([#2619](https://github.com/IsmaelMartinez/teams-for-linux/issues/2619)) ([a3543ae](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3543ae810d1abf4d96d055701bf6eaf3def0d70))
* **mqtt:** retire the incoming-call plan now meeting-start detection has shipped ([#2954](https://github.com/IsmaelMartinez/teams-for-linux/issues/2954)) ([0a1e371](https://github.com/IsmaelMartinez/teams-for-linux/commit/0a1e371804506164bc9e80aaa5f0b276f5a7d6cc))
* **multiple-instances:** link a community KDE tray tool for separate instances ([#3020](https://github.com/IsmaelMartinez/teams-for-linux/issues/3020)) ([d8cc871](https://github.com/IsmaelMartinez/teams-for-linux/commit/d8cc87177cfc41ee162cfc1a8922f7fed53d208d))
* **notifications,wayland:** GNOME workaround for [#2411](https://github.com/IsmaelMartinez/teams-for-linux/issues/2411), restore ozone x11 default ([#2547](https://github.com/IsmaelMartinez/teams-for-linux/issues/2547)) ([5ea08c8](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ea08c8ca2082ac731e336dc417a1e01e37290bc))
* **release:** describe the automated Flathub beta bump ([#2989](https://github.com/IsmaelMartinez/teams-for-linux/issues/2989)) ([be313c0](https://github.com/IsmaelMartinez/teams-for-linux/commit/be313c07c211c7144c1ad4e950e9a8b272433c2d))
* research documentation cleanup ([#2769](https://github.com/IsmaelMartinez/teams-for-linux/issues/2769)) ([688695c](https://github.com/IsmaelMartinez/teams-for-linux/commit/688695c0d4ebffa93c5f5b045bb7ddb35d1d7d88))
* **research:** documentation, contributing, and config UX ([#2598](https://github.com/IsmaelMartinez/teams-for-linux/issues/2598)) ([648aa2c](https://github.com/IsmaelMartinez/teams-for-linux/commit/648aa2ce68d2f398c27e257e669d1fdd10528c22))
* **research:** FIDO2 touch-prompt feasibility note ([#2631](https://github.com/IsmaelMartinez/teams-for-linux/issues/2631)) ([#2634](https://github.com/IsmaelMartinez/teams-for-linux/issues/2634)) ([8b6eacb](https://github.com/IsmaelMartinez/teams-for-linux/commit/8b6eacbea71a045eed6b18736de80e640380f5ed))
* **research:** retire the custom stickers external-sources research ([#2953](https://github.com/IsmaelMartinez/teams-for-linux/issues/2953)) ([3041599](https://github.com/IsmaelMartinez/teams-for-linux/commit/30415990cac213ace6b3a82b3a9aee5b91c57d03))
* **research:** smartcard/NSS PIN dialog feasibility for client-cert auth ([#2641](https://github.com/IsmaelMartinez/teams-for-linux/issues/2641)) ([0cbd31a](https://github.com/IsmaelMartinez/teams-for-linux/commit/0cbd31a6b788e6897fa122d4c4db233242f7b9da)), closes [#2639](https://github.com/IsmaelMartinez/teams-for-linux/issues/2639)
* **roadmap:** note in-review download, macOS, and device-switch work ([#2655](https://github.com/IsmaelMartinez/teams-for-linux/issues/2655)) ([966e500](https://github.com/IsmaelMartinez/teams-for-linux/commit/966e500253a4cce1081c355f37873ce654300625))
* **roadmap:** phone passkeys now work through the browser backend ([#3271](https://github.com/IsmaelMartinez/teams-for-linux/issues/3271)) ([26a156d](https://github.com/IsmaelMartinez/teams-for-linux/commit/26a156d756b866df7fa1b22c43becd854c778315))
* **roadmap:** record smartcard PIN dialog under awaiting user feedback ([#2739](https://github.com/IsmaelMartinez/teams-for-linux/issues/2739)) ([8fc2223](https://github.com/IsmaelMartinez/teams-for-linux/commit/8fc2223c10e2f970f7118dc1fab2fcdaf75cdec9))
* **roadmap:** track WebAuthn on Linux and the Flatpak libfido2 bundle ([#3024](https://github.com/IsmaelMartinez/teams-for-linux/issues/3024)) ([d6a427e](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6a427e8a0bdcca167dd9f45301daaab0bc2c653)), closes [#3008](https://github.com/IsmaelMartinez/teams-for-linux/issues/3008)
* **roadmap:** trim to themes, principles, and parked work ([#2539](https://github.com/IsmaelMartinez/teams-for-linux/issues/2539)) ([ca1b894](https://github.com/IsmaelMartinez/teams-for-linux/commit/ca1b894af8e0076a830e733ad7496d5a406b38a0))
* **security:** align the security docs with the code and drop the unused token encryption path ([#3248](https://github.com/IsmaelMartinez/teams-for-linux/issues/3248)) ([cbb439d](https://github.com/IsmaelMartinez/teams-for-linux/commit/cbb439de1e1c9a68df2214488cc47dced3ac01ec))
* **troubleshooting:** add Ubuntu Unity system-tray workaround ([#2680](https://github.com/IsmaelMartinez/teams-for-linux/issues/2680)) ([#2693](https://github.com/IsmaelMartinez/teams-for-linux/issues/2693)) ([bceb5ae](https://github.com/IsmaelMartinez/teams-for-linux/commit/bceb5aecacc051849f5b84d5eba00401a29e0970))
* **troubleshooting:** add XWayland screen sharing issue ([#3088](https://github.com/IsmaelMartinez/teams-for-linux/issues/3088)) ([a3dc2cb](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3dc2cbe1e741c49899f9e55a70ae8e2d8a307b3))
* **troubleshooting:** describe the insert-key prompt on the stuck passkey screen ([#3227](https://github.com/IsmaelMartinez/teams-for-linux/issues/3227)) ([34e8734](https://github.com/IsmaelMartinez/teams-for-linux/commit/34e8734e5668ce081765a5f73dbcb1a4c5e84a70))
* **troubleshooting:** document Google sign-in user-agent workaround ([#2670](https://github.com/IsmaelMartinez/teams-for-linux/issues/2670)) ([5fabd75](https://github.com/IsmaelMartinez/teams-for-linux/commit/5fabd75773f26bd5bd2b5a7bf9f344885e9d2fe6))
* **troubleshooting:** document hardware-observe fix for snap netlink denials ([#3097](https://github.com/IsmaelMartinez/teams-for-linux/issues/3097)) ([d1643b4](https://github.com/IsmaelMartinez/teams-for-linux/commit/d1643b43c74493f45df4b3f95ddc75469476408d)), closes [#3096](https://github.com/IsmaelMartinez/teams-for-linux/issues/3096)
* **troubleshooting:** explain the stuck passkey sign-in screen ([#3109](https://github.com/IsmaelMartinez/teams-for-linux/issues/3109)) ([cb6f53b](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb6f53bad64f9e3015951cbcd76f04488a6fb5a4))
* **troubleshooting:** link browser extensions that open calendar meeting links in the app ([#3268](https://github.com/IsmaelMartinez/teams-for-linux/issues/3268)) ([dd92921](https://github.com/IsmaelMartinez/teams-for-linux/commit/dd92921a9f6d03e217d9107575b4ddb14465de3b))
* **troubleshooting:** note tenants that only accept a passkey or security key ([#3243](https://github.com/IsmaelMartinez/teams-for-linux/issues/3243)) ([3a8b0d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/3a8b0d40b0523dde4031756f777093cdfd9c21a6))
* **troubleshooting:** update fontconfig cache clearing steps ([#3093](https://github.com/IsmaelMartinez/teams-for-linux/issues/3093)) ([2e19058](https://github.com/IsmaelMartinez/teams-for-linux/commit/2e19058a9b9eb517f1ce4a240c9eb82ba2f08b8f))
* update ADR-026 and roadmap for merged portal and perf work ([#2857](https://github.com/IsmaelMartinez/teams-for-linux/issues/2857)) ([a9704bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/a9704bf2ae5918cc0e254622f00c2c25a7938ac9))
* update camera topic and MQTT status to shipped ([#2585](https://github.com/IsmaelMartinez/teams-for-linux/issues/2585)) ([b564e87](https://github.com/IsmaelMartinez/teams-for-linux/commit/b564e875a12567934b21b22cd55d2889a6638c55))


### CI/CD

* bump checkout to Node 24 and make e2e non-blocking for packaging ([#2595](https://github.com/IsmaelMartinez/teams-for-linux/issues/2595)) ([93b560d](https://github.com/IsmaelMartinez/teams-for-linux/commit/93b560d81ae487a1ea7dc138f6ed68a51ee244cd))
* clear the awaiting-feedback label on inline replies from fork PRs ([#2993](https://github.com/IsmaelMartinez/teams-for-linux/issues/2993)) ([d1ed961](https://github.com/IsmaelMartinez/teams-for-linux/commit/d1ed9614297dfa80c7e1735dcb63a5bb743d26e9))
* **docs:** bound the docs build with timeout-minutes ([#2852](https://github.com/IsmaelMartinez/teams-for-linux/issues/2852)) ([d6d4cb9](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6d4cb9938d6e2fec1977fc328f1f470e5bd86c9))
* fail the audit on high advisories in production dependencies ([#3308](https://github.com/IsmaelMartinez/teams-for-linux/issues/3308)) ([8851784](https://github.com/IsmaelMartinez/teams-for-linux/commit/885178479ea1428e13d7bac09f3e554eb7c87e11))
* **flatpak:** fix the smoke build's app module and use Flathub's builder ([#3118](https://github.com/IsmaelMartinez/teams-for-linux/issues/3118)) ([39ac73b](https://github.com/IsmaelMartinez/teams-for-linux/commit/39ac73bb0e8f113fabc8b30aed980fc12ca1166f))
* **flatpak:** smoke build on release tags, document the beta remote ([#2853](https://github.com/IsmaelMartinez/teams-for-linux/issues/2853)) ([ed9a1da](https://github.com/IsmaelMartinez/teams-for-linux/commit/ed9a1da9a763a04f05fb17d5dcb9d7a87131c255))
* gate packaging jobs on e2e_tests ([#2545](https://github.com/IsmaelMartinez/teams-for-linux/issues/2545)) ([a8e687e](https://github.com/IsmaelMartinez/teams-for-linux/commit/a8e687e969bc7e859303e1d0507213b315761ca5))
* group the codeql-action bumps so init, autobuild and analyze move together ([#3313](https://github.com/IsmaelMartinez/teams-for-linux/issues/3313)) ([145da3e](https://github.com/IsmaelMartinez/teams-for-linux/commit/145da3ea0687abd0f5d78d6cb6f5073624584b2d))
* guard release-please PR output against empty step env ([#3017](https://github.com/IsmaelMartinez/teams-for-linux/issues/3017)) ([7de6f20](https://github.com/IsmaelMartinez/teams-for-linux/commit/7de6f203b7144cfd05f609157743e0d290db6f2c))
* **labels:** ignore maintainer replies and cover PRs in awaiting-feedback removal ([#2896](https://github.com/IsmaelMartinez/teams-for-linux/issues/2896)) ([adbc4be](https://github.com/IsmaelMartinez/teams-for-linux/commit/adbc4be3584dd736b47979a1b66a3edee641c458))
* **release-please:** flag draft releases in the created-release comment ([#2700](https://github.com/IsmaelMartinez/teams-for-linux/issues/2700)) ([d0bd972](https://github.com/IsmaelMartinez/teams-for-linux/commit/d0bd9723cf3ff2f8cb4ae4d140a1bfba91266129))
* **release:** attest release artifacts and pin the remaining actions ([#3272](https://github.com/IsmaelMartinez/teams-for-linux/issues/3272)) ([0cbdc5b](https://github.com/IsmaelMartinez/teams-for-linux/commit/0cbdc5b8513c79263ed678143c313cab01c9199c))
* sign the release rpms so RPM 6 installs them ([#3316](https://github.com/IsmaelMartinez/teams-for-linux/issues/3316)) ([8e473c5](https://github.com/IsmaelMartinez/teams-for-linux/commit/8e473c519db46174df5c59276bf5407f03847ce8))
* **snap:** pin arm64 snapcraft below 9.0.0 to fix the snap build ([#2649](https://github.com/IsmaelMartinez/teams-for-linux/issues/2649)) ([df1115b](https://github.com/IsmaelMartinez/teams-for-linux/commit/df1115b836b303024d7237305356889173d91104))
* **snap:** pin snapcraft to 8.x in release workflow ([#2696](https://github.com/IsmaelMartinez/teams-for-linux/issues/2696)) ([f8b577d](https://github.com/IsmaelMartinez/teams-for-linux/commit/f8b577d5ff8bef7c68fce44cbf15c312936e79fc))
* **snap:** set the store credential only on the steps that publish ([#3246](https://github.com/IsmaelMartinez/teams-for-linux/issues/3246)) ([5e2cf1f](https://github.com/IsmaelMartinez/teams-for-linux/commit/5e2cf1ff89e72a0c6bce7b3dd8aac32e8cd46824))
* **stale:** exempt good first issue and help wanted issues from auto-close ([#2960](https://github.com/IsmaelMartinez/teams-for-linux/issues/2960)) ([a81841a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a81841aa0d6f90d05bfb472b5f102c35292262b7))


### Testing

* **preload:** guard modulesRequiringIpc against regression ([#1902](https://github.com/IsmaelMartinez/teams-for-linux/issues/1902)) ([#2546](https://github.com/IsmaelMartinez/teams-for-linux/issues/2546)) ([467e1e4](https://github.com/IsmaelMartinez/teams-for-linux/commit/467e1e45501676826c675b488bf421ce54ea1f41))


### Maintenance

* add osv-scanner configuration ([#2846](https://github.com/IsmaelMartinez/teams-for-linux/issues/2846)) ([a314095](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3140958267d89e454d2986e0e9069028af430d8))
* **config:** move the flat-name removal from 2.32.0 to 2.36.0 ([#3219](https://github.com/IsmaelMartinez/teams-for-linux/issues/3219)) ([f924257](https://github.com/IsmaelMartinez/teams-for-linux/commit/f9242577a5587a27d47e7e4406fbc86ff1a120ec))
* **deps-dev:** bump @humanfs/node from 0.16.7 to 0.16.8 ([#2941](https://github.com/IsmaelMartinez/teams-for-linux/issues/2941)) ([80fc759](https://github.com/IsmaelMartinez/teams-for-linux/commit/80fc75945db56f8652b03df1ca0ee928c84c496f))
* **deps-dev:** bump @playwright/test in the minor-and-patch group ([#2977](https://github.com/IsmaelMartinez/teams-for-linux/issues/2977)) ([23e32d6](https://github.com/IsmaelMartinez/teams-for-linux/commit/23e32d6dc848233fe6182296c224e8c6e1f1e25a))
* **deps-dev:** bump @xmldom/xmldom from 0.8.13 to 0.8.15 ([#2943](https://github.com/IsmaelMartinez/teams-for-linux/issues/2943)) ([2cc788f](https://github.com/IsmaelMartinez/teams-for-linux/commit/2cc788ffc2d4b0f5268ae262ba4a5a976c53bac5))
* **deps-dev:** bump brace-expansion from 1.1.18 to 1.1.21 ([#3040](https://github.com/IsmaelMartinez/teams-for-linux/issues/3040)) ([f6337d0](https://github.com/IsmaelMartinez/teams-for-linux/commit/f6337d0fe14bc11fe6056a0feb1277af7e77c93e))
* **deps-dev:** bump electron ([#3283](https://github.com/IsmaelMartinez/teams-for-linux/issues/3283)) ([df16d52](https://github.com/IsmaelMartinez/teams-for-linux/commit/df16d524656c90fd75bd4e1a87443bfe6861cd77))
* **deps-dev:** bump electron from 41.6.1 to 41.7.1 ([#2583](https://github.com/IsmaelMartinez/teams-for-linux/issues/2583)) ([79e9540](https://github.com/IsmaelMartinez/teams-for-linux/commit/79e9540bf9dd119b37d7412071a88fee072b5f8a))
* **deps-dev:** bump electron from 41.7.1 to 42.3.0 ([#2589](https://github.com/IsmaelMartinez/teams-for-linux/issues/2589)) ([e64ffd2](https://github.com/IsmaelMartinez/teams-for-linux/commit/e64ffd2c290e2c0ad56872eb1534824f193faa0d))
* **deps-dev:** bump electron from 42.5.1 to 42.7.0 ([#2740](https://github.com/IsmaelMartinez/teams-for-linux/issues/2740)) ([9f4ce43](https://github.com/IsmaelMartinez/teams-for-linux/commit/9f4ce43911223ba05a3a52b496d1245c2d2af6ba))
* **deps-dev:** bump electron from 42.9.3 to 43.7.0 ([#2975](https://github.com/IsmaelMartinez/teams-for-linux/issues/2975)) ([7657aa8](https://github.com/IsmaelMartinez/teams-for-linux/commit/7657aa8bf884aede24b3211e1f46277c29f9bd6a)), closes [#2927](https://github.com/IsmaelMartinez/teams-for-linux/issues/2927)
* **deps-dev:** bump electron from 44.9.0 to 44.9.1 ([#3137](https://github.com/IsmaelMartinez/teams-for-linux/issues/3137)) ([4b0e5fc](https://github.com/IsmaelMartinez/teams-for-linux/commit/4b0e5fc895c99e6f2fd96209979b3127947adcb6))
* **deps-dev:** bump electron in the minor-and-patch group ([#2685](https://github.com/IsmaelMartinez/teams-for-linux/issues/2685)) ([2ffeb67](https://github.com/IsmaelMartinez/teams-for-linux/commit/2ffeb675602c7c0df308cbf8e4d0bf3801c4ee61))
* **deps-dev:** bump eslint ([#3170](https://github.com/IsmaelMartinez/teams-for-linux/issues/3170)) ([a1d9a61](https://github.com/IsmaelMartinez/teams-for-linux/commit/a1d9a6196c45cc39ca6f48d90f62008f940dc553))
* **deps-dev:** bump follow-redirects from 1.16.0 to 1.16.1 ([#3122](https://github.com/IsmaelMartinez/teams-for-linux/issues/3122)) ([989086e](https://github.com/IsmaelMartinez/teams-for-linux/commit/989086e008d8a54c36cd79259a72944a9699fb60))
* **deps-dev:** bump follow-redirects from 1.16.1 to 1.16.2 ([#3159](https://github.com/IsmaelMartinez/teams-for-linux/issues/3159)) ([c10b384](https://github.com/IsmaelMartinez/teams-for-linux/commit/c10b3844f7939949f67dc04550131c8de2f363c9))
* **deps-dev:** bump globals ([#3062](https://github.com/IsmaelMartinez/teams-for-linux/issues/3062)) ([12cbfd4](https://github.com/IsmaelMartinez/teams-for-linux/commit/12cbfd4dcaa89980537262253e20a171ff4c7839))
* **deps-dev:** bump http-cache-semantics from 4.2.0 to 4.3.0 ([#3072](https://github.com/IsmaelMartinez/teams-for-linux/issues/3072)) ([3aa453c](https://github.com/IsmaelMartinez/teams-for-linux/commit/3aa453c0583c53266e4f981f456c0902f5ee8b8d))
* **deps-dev:** bump qs from 6.14.2 to 6.15.2 ([#2568](https://github.com/IsmaelMartinez/teams-for-linux/issues/2568)) ([a5c0e89](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5c0e89fb286cf9d5c4c0a98afadca93ebb8ea19))
* **deps-dev:** bump qs from 6.16.0 to 6.17.1 ([#3156](https://github.com/IsmaelMartinez/teams-for-linux/issues/3156)) ([987516b](https://github.com/IsmaelMartinez/teams-for-linux/commit/987516b74852e2cf6dc8efbdc595d0fdc99c84f0))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2612](https://github.com/IsmaelMartinez/teams-for-linux/issues/2612)) ([9a6ddf2](https://github.com/IsmaelMartinez/teams-for-linux/commit/9a6ddf2bad655fd0ceaa323d3551fb508688af85))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2709](https://github.com/IsmaelMartinez/teams-for-linux/issues/2709)) ([57f7f21](https://github.com/IsmaelMartinez/teams-for-linux/commit/57f7f21bce50e111d0d43e9ea4a58905b3b86f5e))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2820](https://github.com/IsmaelMartinez/teams-for-linux/issues/2820)) ([a00ba0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a00ba0a0aad8173706af3819c957a10c5b286a57))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2961](https://github.com/IsmaelMartinez/teams-for-linux/issues/2961)) ([c68dbc9](https://github.com/IsmaelMartinez/teams-for-linux/commit/c68dbc9f885c64c41153580222be992c36717765))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#3100](https://github.com/IsmaelMartinez/teams-for-linux/issues/3100)) ([275fa76](https://github.com/IsmaelMartinez/teams-for-linux/commit/275fa76395cb65457e80d797b223b5dbed8c6a69))
* **deps-dev:** bump the minor-and-patch group with 3 updates ([#2690](https://github.com/IsmaelMartinez/teams-for-linux/issues/2690)) ([0f37503](https://github.com/IsmaelMartinez/teams-for-linux/commit/0f3750334f5e74d5275418bb903ec69e1e0911b7))
* **deps-dev:** bump the minor-and-patch group with 3 updates ([#3250](https://github.com/IsmaelMartinez/teams-for-linux/issues/3250)) ([a9bbc5d](https://github.com/IsmaelMartinez/teams-for-linux/commit/a9bbc5d71df08cbf518ca64cdffd9070c92ae14b))
* **deps-dev:** bump the minor-and-patch group with 3 updates ([#3326](https://github.com/IsmaelMartinez/teams-for-linux/issues/3326)) ([724d939](https://github.com/IsmaelMartinez/teams-for-linux/commit/724d93939d2abe93e7dcdeb45f2e248ffe5c280f))
* **deps-dev:** bump the minor-and-patch group with 4 updates ([#2658](https://github.com/IsmaelMartinez/teams-for-linux/issues/2658)) ([402800a](https://github.com/IsmaelMartinez/teams-for-linux/commit/402800af5013bf3239642c0702bf7c065b04c4b7))
* **deps-dev:** bump tmp from 0.2.5 to 0.2.6 ([#2584](https://github.com/IsmaelMartinez/teams-for-linux/issues/2584)) ([0f3c5ce](https://github.com/IsmaelMartinez/teams-for-linux/commit/0f3c5ce4c1c9293d854f0e66044db493fed59c3a))
* **deps-dev:** bump typescript from 6.0.3 to 7.0.2 in /docs-site ([#2727](https://github.com/IsmaelMartinez/teams-for-linux/issues/2727)) ([b0a9fc5](https://github.com/IsmaelMartinez/teams-for-linux/commit/b0a9fc5983f6469c2d945d00dc09567f9d7a5c62))
* **deps-dev:** bump undici from 6.26.0 to 6.27.0 ([#2675](https://github.com/IsmaelMartinez/teams-for-linux/issues/2675)) ([73a3f2f](https://github.com/IsmaelMartinez/teams-for-linux/commit/73a3f2f1519794ccaca0c0ee1ab81e156d583e00))
* **deps-dev:** bump undici from 6.28.0 to 6.29.0 ([#3039](https://github.com/IsmaelMartinez/teams-for-linux/issues/3039)) ([ba51c8f](https://github.com/IsmaelMartinez/teams-for-linux/commit/ba51c8f7813d6b07550a8a2ca8ff47c3e7156f36))
* **deps-dev:** bump undici from 6.29.0 to 6.29.1 ([#3135](https://github.com/IsmaelMartinez/teams-for-linux/issues/3135)) ([f250e78](https://github.com/IsmaelMartinez/teams-for-linux/commit/f250e786940e22e1807c856cec59690a4755d78f))
* **deps:** bump @easyops-cn/docusaurus-search-local ([#2784](https://github.com/IsmaelMartinez/teams-for-linux/issues/2784)) ([58eafc2](https://github.com/IsmaelMartinez/teams-for-linux/commit/58eafc20f400bab84125b025037aa1955f9c20f2))
* **deps:** bump @homebridge/dbus-native in the minor-and-patch group ([#2574](https://github.com/IsmaelMartinez/teams-for-linux/issues/2574)) ([345dc5e](https://github.com/IsmaelMartinez/teams-for-linux/commit/345dc5e752447799bc26a20bf7bfaf121149396e))
* **deps:** bump @swc/html from 1.15.43 to 1.16.2 in /docs-site ([#2965](https://github.com/IsmaelMartinez/teams-for-linux/issues/2965)) ([072558b](https://github.com/IsmaelMartinez/teams-for-linux/commit/072558b3f615dd4fbed489db3345fd0933e7bfe8))
* **deps:** bump actions/checkout from 4 to 7 ([#2689](https://github.com/IsmaelMartinez/teams-for-linux/issues/2689)) ([1c3d5e9](https://github.com/IsmaelMartinez/teams-for-linux/commit/1c3d5e96a59fee09ba2e0c36172d1fa9d2d31858))
* **deps:** bump actions/checkout from 7.0.0 to 7.0.1 ([#2773](https://github.com/IsmaelMartinez/teams-for-linux/issues/2773)) ([3c9133c](https://github.com/IsmaelMartinez/teams-for-linux/commit/3c9133cf07e75298d40eb327194609150a3c4a1c))
* **deps:** bump actions/deploy-pages from 5.0.0 to 5.0.1 ([#3045](https://github.com/IsmaelMartinez/teams-for-linux/issues/3045)) ([36df800](https://github.com/IsmaelMartinez/teams-for-linux/commit/36df800ced5d9187f79c9935914f0aaf920e6c38))
* **deps:** bump actions/setup-node from 6.3.0 to 6.4.0 ([#2614](https://github.com/IsmaelMartinez/teams-for-linux/issues/2614)) ([b278ef5](https://github.com/IsmaelMartinez/teams-for-linux/commit/b278ef5e686c1aba80d9c77478d188d42ae21a68))
* **deps:** bump actions/setup-node from 6.4.0 to 7.0.0 ([#2772](https://github.com/IsmaelMartinez/teams-for-linux/issues/2772)) ([df25ab1](https://github.com/IsmaelMartinez/teams-for-linux/commit/df25ab12fe57f277c9ead94989cf8b9e7f1f397b))
* **deps:** bump actions/setup-node from 7.0.0 to 7.1.0 ([#3163](https://github.com/IsmaelMartinez/teams-for-linux/issues/3163)) ([f2cfb01](https://github.com/IsmaelMartinez/teams-for-linux/commit/f2cfb01d31091b4b7938a993605ab6d7f6d3477c))
* **deps:** bump actions/stale from 9 to 11 ([#2771](https://github.com/IsmaelMartinez/teams-for-linux/issues/2771)) ([be1eb71](https://github.com/IsmaelMartinez/teams-for-linux/commit/be1eb71a5d07c1c711c6306e9b26f7465c037beb))
* **deps:** bump actions/upload-artifact from 7.0.0 to 7.0.1 ([#2613](https://github.com/IsmaelMartinez/teams-for-linux/issues/2613)) ([ad341ef](https://github.com/IsmaelMartinez/teams-for-linux/commit/ad341ef55477eeafc7c92bc8f211147232f512f4))
* **deps:** bump actions/upload-artifact from 7.0.1 to 7.0.2 ([#3166](https://github.com/IsmaelMartinez/teams-for-linux/issues/3166)) ([d0d0fce](https://github.com/IsmaelMartinez/teams-for-linux/commit/d0d0fce6e28e42568589dee4299ef00481027466))
* **deps:** bump app-builder-lib and electron-builder ([#2750](https://github.com/IsmaelMartinez/teams-for-linux/issues/2750)) ([3cd1fc5](https://github.com/IsmaelMartinez/teams-for-linux/commit/3cd1fc57c17d9584e15b567b8938c5264f71160b))
* **deps:** bump body-parser from 1.20.5 to 1.20.6 in /docs-site ([#2735](https://github.com/IsmaelMartinez/teams-for-linux/issues/2735)) ([3a23323](https://github.com/IsmaelMartinez/teams-for-linux/commit/3a23323bc8c809ab9efbbf856b090a3b25a160b2))
* **deps:** bump body-parser from 1.20.6 to 1.20.9 in /docs-site ([#3139](https://github.com/IsmaelMartinez/teams-for-linux/issues/3139)) ([1908d0b](https://github.com/IsmaelMartinez/teams-for-linux/commit/1908d0b981a853df5ebfadd58c5f7aec8edd2ae5))
* **deps:** bump brace-expansion from 5.0.5 to 5.0.6 in /docs-site ([#2553](https://github.com/IsmaelMartinez/teams-for-linux/issues/2553)) ([b429833](https://github.com/IsmaelMartinez/teams-for-linux/commit/b429833c2664d52f9518c14fb476f78e8a5cb41e))
* **deps:** bump brace-expansion from 5.0.6 to 5.0.7 in /docs-site ([#2733](https://github.com/IsmaelMartinez/teams-for-linux/issues/2733)) ([6ecc9f0](https://github.com/IsmaelMartinez/teams-for-linux/commit/6ecc9f0ae82602319a5fab4a61fa4b90fb113c03))
* **deps:** bump brace-expansion from 5.0.7 to 5.0.8 in /docs-site ([#2749](https://github.com/IsmaelMartinez/teams-for-linux/issues/2749)) ([5aa5f7a](https://github.com/IsmaelMartinez/teams-for-linux/commit/5aa5f7ae17e8e518f5ec41e6349ddc060103ac84))
* **deps:** bump brace-expansion from 5.0.8 to 5.0.9 in /docs-site ([#2802](https://github.com/IsmaelMartinez/teams-for-linux/issues/2802)) ([3d443af](https://github.com/IsmaelMartinez/teams-for-linux/commit/3d443af4a531df03040701248ba8f771730d5683))
* **deps:** bump brace-expansion from 5.0.9 to 5.0.12 in /docs-site ([#3041](https://github.com/IsmaelMartinez/teams-for-linux/issues/3041)) ([ed60305](https://github.com/IsmaelMartinez/teams-for-linux/commit/ed603056943300cd60632a4473390d070cfef53c))
* **deps:** bump browserslist from 4.28.6 to 4.28.8 in /docs-site ([#2940](https://github.com/IsmaelMartinez/teams-for-linux/issues/2940)) ([26c9629](https://github.com/IsmaelMartinez/teams-for-linux/commit/26c9629f0c3bcaf345192c6415f9295a993e3b9f))
* **deps:** bump builder-util-runtime and electron-builder ([#2752](https://github.com/IsmaelMartinez/teams-for-linux/issues/2752)) ([0101626](https://github.com/IsmaelMartinez/teams-for-linux/commit/0101626030a2003a359d221f1f6b6c9ac51dd52d))
* **deps:** bump canonical/setup-lxd ([#3046](https://github.com/IsmaelMartinez/teams-for-linux/issues/3046)) ([cb1e6b2](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb1e6b24c2424a2d00a8078be45a8b585fa5721f))
* **deps:** bump canonical/setup-lxd ([#3165](https://github.com/IsmaelMartinez/teams-for-linux/issues/3165)) ([cb3aaec](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb3aaec4283e2da257deb7a59c579e87574140d9))
* **deps:** bump canonical/setup-lxd ([#3291](https://github.com/IsmaelMartinez/teams-for-linux/issues/3291)) ([178b700](https://github.com/IsmaelMartinez/teams-for-linux/commit/178b70046e5a3f760e0bbfc23320b18253da9817))
* **deps:** bump canonical/setup-lxd action pin ([#2615](https://github.com/IsmaelMartinez/teams-for-linux/issues/2615)) ([cc669d3](https://github.com/IsmaelMartinez/teams-for-linux/commit/cc669d3e0ad02160f1066b4a9580cf944fae0e1a))
* **deps:** bump colord from 2.9.3 to 2.10.0 in /docs-site ([#2966](https://github.com/IsmaelMartinez/teams-for-linux/issues/2966)) ([ce3af97](https://github.com/IsmaelMartinez/teams-for-linux/commit/ce3af97674f2d08f0b3976a9217090692beb1b22))
* **deps:** bump compression from 1.8.1 to 1.8.2 in /docs-site ([#3073](https://github.com/IsmaelMartinez/teams-for-linux/issues/3073)) ([caa6c22](https://github.com/IsmaelMartinez/teams-for-linux/commit/caa6c2288fb85d619557c65e9cc8d6ece11e3441))
* **deps:** bump cross-spawn from 7.0.6 to 7.1.2 in /docs-site ([#3303](https://github.com/IsmaelMartinez/teams-for-linux/issues/3303)) ([4aec1c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/4aec1c138fefc695534a32ffa53ad17a9e7295ae))
* **deps:** bump dompurify from 3.4.0 to 3.4.11 in /docs-site ([#2664](https://github.com/IsmaelMartinez/teams-for-linux/issues/2664)) ([aa57fc1](https://github.com/IsmaelMartinez/teams-for-linux/commit/aa57fc14847c465b9656760648c5c2cc50d1d71a))
* **deps:** bump dompurify from 3.4.11 to 3.4.12 in /docs-site ([#2751](https://github.com/IsmaelMartinez/teams-for-linux/issues/2751)) ([64a92f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/64a92f3266b45f46dde43862c27811056e0d9720))
* **deps:** bump dompurify from 3.4.12 to 3.4.13 in /docs-site ([#2805](https://github.com/IsmaelMartinez/teams-for-linux/issues/2805)) ([690e820](https://github.com/IsmaelMartinez/teams-for-linux/commit/690e820f4078db636ff0124ce8d3ac301e7cd4fc))
* **deps:** bump dompurify from 3.4.13 to 3.4.16 in /docs-site ([#3042](https://github.com/IsmaelMartinez/teams-for-linux/issues/3042)) ([9124865](https://github.com/IsmaelMartinez/teams-for-linux/commit/91248651504fcdbb7469f47a0a933ab9a52dcc86))
* **deps:** bump dompurify from 3.4.16 to 3.4.17 in /docs-site ([#3132](https://github.com/IsmaelMartinez/teams-for-linux/issues/3132)) ([e49bdcf](https://github.com/IsmaelMartinez/teams-for-linux/commit/e49bdcf1ad1bcfa366414b81b99e4c3387fcd158))
* **deps:** bump dompurify from 3.4.17 to 3.5.1 in /docs-site ([#3320](https://github.com/IsmaelMartinez/teams-for-linux/issues/3320)) ([58ac37c](https://github.com/IsmaelMartinez/teams-for-linux/commit/58ac37c70ec764b7a584d43e6978174418513894))
* **deps:** bump electron from 41.5.0 to 41.6.1 ([#2549](https://github.com/IsmaelMartinez/teams-for-linux/issues/2549)) ([5ab8747](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ab8747601ee470a80b66699db3fcc8203b781ae))
* **deps:** bump electron-store from 11.0.2 to 12.0.0 ([#3115](https://github.com/IsmaelMartinez/teams-for-linux/issues/3115)) ([90330af](https://github.com/IsmaelMartinez/teams-for-linux/commit/90330af890687ced4ccd89b385d15d34dde05273))
* **deps:** bump fast-uri and svgo in root and docs-site lockfiles ([#2748](https://github.com/IsmaelMartinez/teams-for-linux/issues/2748)) ([d32b97e](https://github.com/IsmaelMartinez/teams-for-linux/commit/d32b97e0596b74b3fab76dfb797619e2db9706f6))
* **deps:** bump fast-uri from 3.1.4 to 3.1.5 ([#2800](https://github.com/IsmaelMartinez/teams-for-linux/issues/2800)) ([55708f5](https://github.com/IsmaelMartinez/teams-for-linux/commit/55708f54fd1c72f7f59102643c5c31440734639f))
* **deps:** bump fast-uri from 3.1.4 to 3.1.5 in /docs-site ([#2804](https://github.com/IsmaelMartinez/teams-for-linux/issues/2804)) ([46a25e9](https://github.com/IsmaelMartinez/teams-for-linux/commit/46a25e9368b983c3c39e030345a9706c04e6ab0e))
* **deps:** bump fast-uri from 3.1.5 to 3.1.7 ([#2942](https://github.com/IsmaelMartinez/teams-for-linux/issues/2942)) ([dc75562](https://github.com/IsmaelMartinez/teams-for-linux/commit/dc755622d761ca7c6678fe848ddfd67200826ce0))
* **deps:** bump fast-uri from 3.1.8 to 3.1.9 ([#3131](https://github.com/IsmaelMartinez/teams-for-linux/issues/3131)) ([7524a5e](https://github.com/IsmaelMartinez/teams-for-linux/commit/7524a5e904b27b53713dceafaaedb014b3e87dfe))
* **deps:** bump fast-uri from 3.1.8 to 3.1.9 in /docs-site ([#3136](https://github.com/IsmaelMartinez/teams-for-linux/issues/3136)) ([4c8a7f8](https://github.com/IsmaelMartinez/teams-for-linux/commit/4c8a7f8ffc001f41beb7aadcd8528909c6f82d13))
* **deps:** bump fast-uri to 3.1.8 to clear Dependabot alerts ([#3051](https://github.com/IsmaelMartinez/teams-for-linux/issues/3051)) ([677568b](https://github.com/IsmaelMartinez/teams-for-linux/commit/677568b6e3a5d6e9cca67b92c060066fc567458d))
* **deps:** bump follow-redirects from 1.16.0 to 1.16.1 in /docs-site ([#3123](https://github.com/IsmaelMartinez/teams-for-linux/issues/3123)) ([00897f2](https://github.com/IsmaelMartinez/teams-for-linux/commit/00897f21775194215939c66287eaa3ef76c4a862))
* **deps:** bump follow-redirects from 1.16.1 to 1.16.2 in /docs-site ([#3160](https://github.com/IsmaelMartinez/teams-for-linux/issues/3160)) ([fb572a4](https://github.com/IsmaelMartinez/teams-for-linux/commit/fb572a4fbbd0111258910c1b0c6e2032675f1fa4))
* **deps:** bump github/codeql-action from 3 to 4.37.3 ([#2774](https://github.com/IsmaelMartinez/teams-for-linux/issues/2774)) ([c8644f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/c8644f394833f44d1dc2b675f79289279a0f34a8))
* **deps:** bump github/codeql-action from 4.37.3 to 4.37.8 ([#2910](https://github.com/IsmaelMartinez/teams-for-linux/issues/2910)) ([31a9a77](https://github.com/IsmaelMartinez/teams-for-linux/commit/31a9a7796e34b207c297d7481d31f36509f62fea))
* **deps:** bump github/codeql-action from 4.37.8 to 4.37.9 ([#2932](https://github.com/IsmaelMartinez/teams-for-linux/issues/2932)) ([c710b7b](https://github.com/IsmaelMartinez/teams-for-linux/commit/c710b7b3b03d27370c8c803fc0ec86086e8e6fba))
* **deps:** bump github/codeql-action from 4.37.9 to 4.38.2 ([#3047](https://github.com/IsmaelMartinez/teams-for-linux/issues/3047)) ([460a962](https://github.com/IsmaelMartinez/teams-for-linux/commit/460a962657ba42131468a17e4dab0302facfaf41))
* **deps:** bump github/codeql-action from 4.38.2 to 4.39.1 ([#3167](https://github.com/IsmaelMartinez/teams-for-linux/issues/3167)) ([1c222b1](https://github.com/IsmaelMartinez/teams-for-linux/commit/1c222b1f83e899e01e8828f5463e7741deae9e66))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml ([#2908](https://github.com/IsmaelMartinez/teams-for-linux/issues/2908)) ([09d3694](https://github.com/IsmaelMartinez/teams-for-linux/commit/09d3694b9a979034797dc930f481b2e109615bd2))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml ([#3043](https://github.com/IsmaelMartinez/teams-for-linux/issues/3043)) ([ec737c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/ec737c1b5bfb9d12f70b2259551ad57ca4ec763b))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml ([#3292](https://github.com/IsmaelMartinez/teams-for-linux/issues/3292)) ([35806d9](https://github.com/IsmaelMartinez/teams-for-linux/commit/35806d9662d4e09dec21904efc1983a2f31cbb25))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#2909](https://github.com/IsmaelMartinez/teams-for-linux/issues/2909)) ([ad7e611](https://github.com/IsmaelMartinez/teams-for-linux/commit/ad7e611940373839c0af321ee144763485f5928f))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#3044](https://github.com/IsmaelMartinez/teams-for-linux/issues/3044)) ([fa89472](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa89472205246bdd6c309d1a997f5f1a9a01f3a3))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#3164](https://github.com/IsmaelMartinez/teams-for-linux/issues/3164)) ([a38355d](https://github.com/IsmaelMartinez/teams-for-linux/commit/a38355da1b1f53fb3fb500a419f1c53ec6e49a23))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#3318](https://github.com/IsmaelMartinez/teams-for-linux/issues/3318)) ([733037a](https://github.com/IsmaelMartinez/teams-for-linux/commit/733037ad2c18a2cb6e4284ce02098f5da8b0d99c))
* **deps:** bump http-cache-semantics from 4.2.0 to 4.3.0 in /docs-site ([#3077](https://github.com/IsmaelMartinez/teams-for-linux/issues/3077)) ([9cb20f1](https://github.com/IsmaelMartinez/teams-for-linux/commit/9cb20f19098f81bacb757ddbe62e5a2989705f14))
* **deps:** bump http-proxy-middleware in /docs-site ([#3296](https://github.com/IsmaelMartinez/teams-for-linux/issues/3296)) ([90bfad1](https://github.com/IsmaelMartinez/teams-for-linux/commit/90bfad172e052fabed75dc4515a0520511ce390c))
* **deps:** bump image-size from 2.0.2 to 2.0.4 in /docs-site ([#3006](https://github.com/IsmaelMartinez/teams-for-linux/issues/3006)) ([d575b50](https://github.com/IsmaelMartinez/teams-for-linux/commit/d575b500dc560ea0c7437101c366ec5644025f51))
* **deps:** bump ip-address from 10.2.0 to 10.4.0 ([#2788](https://github.com/IsmaelMartinez/teams-for-linux/issues/2788)) ([457b198](https://github.com/IsmaelMartinez/teams-for-linux/commit/457b198362b2d7f5b57d01b2571efab47299acef))
* **deps:** bump ip-address from 10.4.0 to 10.7.2 ([#3029](https://github.com/IsmaelMartinez/teams-for-linux/issues/3029)) ([49ba414](https://github.com/IsmaelMartinez/teams-for-linux/commit/49ba4148bc1f6feebf15a4767d1d152f002316be))
* **deps:** bump ip-address from 10.7.2 to 10.7.5 ([#3134](https://github.com/IsmaelMartinez/teams-for-linux/issues/3134)) ([c935e45](https://github.com/IsmaelMartinez/teams-for-linux/commit/c935e45f519710d106f122c9aa9544355868bd3a))
* **deps:** bump joi from 17.13.4 to 17.13.7 in /docs-site ([#2967](https://github.com/IsmaelMartinez/teams-for-linux/issues/2967)) ([b1105d3](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1105d3447bf27c10a0d2ec9bb42343100182933))
* **deps:** bump joi from 17.13.7 to 17.13.8 in /docs-site ([#3074](https://github.com/IsmaelMartinez/teams-for-linux/issues/3074)) ([b982e1c](https://github.com/IsmaelMartinez/teams-for-linux/commit/b982e1c05979aefd878cd42107e3fbe83bc08006))
* **deps:** bump joi from 17.13.8 to 17.13.9 in /docs-site ([#3179](https://github.com/IsmaelMartinez/teams-for-linux/issues/3179)) ([4e89226](https://github.com/IsmaelMartinez/teams-for-linux/commit/4e8922644976f5857b5323f54a0ed4dd0266e0cc))
* **deps:** bump js-yaml from 3.14.2 to 3.15.0 in /docs-site ([#2725](https://github.com/IsmaelMartinez/teams-for-linux/issues/2725)) ([160569d](https://github.com/IsmaelMartinez/teams-for-linux/commit/160569d0ed1d1ee7e63004462d40e910c80c0346))
* **deps:** bump js-yaml from 4.1.1 to 4.2.0 ([#2665](https://github.com/IsmaelMartinez/teams-for-linux/issues/2665)) ([0a2bb00](https://github.com/IsmaelMartinez/teams-for-linux/commit/0a2bb0069260fea018042fba9ba5a4b3291fddb4))
* **deps:** bump js-yaml from 4.3.0 to 4.3.1 ([#2808](https://github.com/IsmaelMartinez/teams-for-linux/issues/2808)) ([be4ee33](https://github.com/IsmaelMartinez/teams-for-linux/commit/be4ee33bf87065b53756236742d201ef748c669b))
* **deps:** bump js-yaml from 4.3.0 to 4.3.1 in /docs-site ([#2807](https://github.com/IsmaelMartinez/teams-for-linux/issues/2807)) ([8466a9f](https://github.com/IsmaelMartinez/teams-for-linux/commit/8466a9f939bc64a59e3a82b2907e880149cb8337))
* **deps:** bump js-yaml from 4.3.1 to 4.3.2 in both lockfiles ([#2972](https://github.com/IsmaelMartinez/teams-for-linux/issues/2972)) ([7fc8fa4](https://github.com/IsmaelMartinez/teams-for-linux/commit/7fc8fa48aeb67848b99718ccb85a5c96e6e19208))
* **deps:** bump katex and mermaid in /docs-site ([#3224](https://github.com/IsmaelMartinez/teams-for-linux/issues/3224)) ([da7b77c](https://github.com/IsmaelMartinez/teams-for-linux/commit/da7b77cf8db4de802b1a2884815c19979bf2f7b5))
* **deps:** bump launch-editor from 2.13.0 to 2.14.1 in /docs-site ([#2668](https://github.com/IsmaelMartinez/teams-for-linux/issues/2668)) ([ded2e62](https://github.com/IsmaelMartinez/teams-for-linux/commit/ded2e62a78815a816e605dc455f3a4ea7d68b3de))
* **deps:** bump launch-editor from 2.14.1 to 2.14.2 in /docs-site ([#3124](https://github.com/IsmaelMartinez/teams-for-linux/issues/3124)) ([ab894a8](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab894a81cdb6d1cbc8b2f42cc14060a0b79d41b1))
* **deps:** bump mermaid from 11.15.0 to 11.16.1 in /docs-site ([#2806](https://github.com/IsmaelMartinez/teams-for-linux/issues/2806)) ([a5446b5](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5446b58ee755251fca0aa2c4a08e701e0144bd9))
* **deps:** bump minimatch from 10.2.5 to 11.0.5 in /docs-site ([#3190](https://github.com/IsmaelMartinez/teams-for-linux/issues/3190)) ([335b0c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/335b0c14dae10cda9518fddbf5dd3310ebaf6c4a))
* **deps:** bump minimatch from 11.0.5 to 11.0.10 in /docs-site ([#3293](https://github.com/IsmaelMartinez/teams-for-linux/issues/3293)) ([a3ac7ba](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3ac7ba64a9bc7fcd4c36550e23a9c388fa81383))
* **deps:** bump mqtt in the minor-and-patch group ([#2997](https://github.com/IsmaelMartinez/teams-for-linux/issues/2997)) ([a3900bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3900bff1e9b5d6cabd560e6466f37de05a2ee7a))
* **deps:** bump postcss from 8.5.13 to 8.5.23 in /docs-site ([#2753](https://github.com/IsmaelMartinez/teams-for-linux/issues/2753)) ([d283b35](https://github.com/IsmaelMartinez/teams-for-linux/commit/d283b35d2b8c1d7ec2e4e9a7ffd7c137150444e3))
* **deps:** bump postcss-selector-parser in /docs-site ([#3147](https://github.com/IsmaelMartinez/teams-for-linux/issues/3147)) ([8a5a300](https://github.com/IsmaelMartinez/teams-for-linux/commit/8a5a300d84452af5e78b2c32e9140e1c0d47cbe1))
* **deps:** bump proxy-addr from 2.0.7 to 2.0.8 in /docs-site ([#3076](https://github.com/IsmaelMartinez/teams-for-linux/issues/3076)) ([a366d61](https://github.com/IsmaelMartinez/teams-for-linux/commit/a366d613c72651c51d15f69d71c546a12e320f45))
* **deps:** bump qs from 6.16.0 to 6.17.1 in /docs-site ([#3157](https://github.com/IsmaelMartinez/teams-for-linux/issues/3157)) ([a763e38](https://github.com/IsmaelMartinez/teams-for-linux/commit/a763e38cb4f6701d57d1b6755979ef86b0289283))
* **deps:** bump shell-quote from 1.10.0 to 1.12.0 in /docs-site ([#3078](https://github.com/IsmaelMartinez/teams-for-linux/issues/3078)) ([53e3af1](https://github.com/IsmaelMartinez/teams-for-linux/commit/53e3af1d97f8c336a3d0727492d5667461e7e304))
* **deps:** bump shell-quote from 1.8.3 to 1.8.4 in /docs-site ([#2644](https://github.com/IsmaelMartinez/teams-for-linux/issues/2644)) ([921aef0](https://github.com/IsmaelMartinez/teams-for-linux/commit/921aef0c56357b7960ef0c06421abda252225a1d))
* **deps:** bump shell-quote from 1.8.4 to 1.10.0 in /docs-site ([#2736](https://github.com/IsmaelMartinez/teams-for-linux/issues/2736)) ([cd7babe](https://github.com/IsmaelMartinez/teams-for-linux/commit/cd7babedb4fdb05831c8b2e0cc881704d775b61f))
* **deps:** bump source-map-js from 1.2.1 to 1.2.2 in /docs-site ([#3075](https://github.com/IsmaelMartinez/teams-for-linux/issues/3075)) ([64d64c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/64d64c177b1e74db39d1cf590a71b8afd0b4ddf0))
* **deps:** bump svgo from 3.3.4 to 3.3.5 in /docs-site ([#2968](https://github.com/IsmaelMartinez/teams-for-linux/issues/2968)) ([2d4cc77](https://github.com/IsmaelMartinez/teams-for-linux/commit/2d4cc77e719ccfdccdcbf728fc7a149f7600ac34))
* **deps:** bump terser from 5.46.0 to 5.51.4 in /docs-site ([#3302](https://github.com/IsmaelMartinez/teams-for-linux/issues/3302)) ([b0e073c](https://github.com/IsmaelMartinez/teams-for-linux/commit/b0e073cad90bcfadfb13a668f6a0b8ee6dc12816))
* **deps:** bump the codeql-action group with 3 updates ([#3317](https://github.com/IsmaelMartinez/teams-for-linux/issues/3317)) ([3de9793](https://github.com/IsmaelMartinez/teams-for-linux/commit/3de97934d82cc703b102c0bc597b9ea3281a33fe))
* **deps:** bump the minor-and-patch group across 1 directory with 7 updates ([#2726](https://github.com/IsmaelMartinez/teams-for-linux/issues/2726)) ([96e7c10](https://github.com/IsmaelMartinez/teams-for-linux/commit/96e7c10a0235e1d46b42dd3dbcfec73f57b2d382))
* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#2765](https://github.com/IsmaelMartinez/teams-for-linux/issues/2765)) ([f748ecd](https://github.com/IsmaelMartinez/teams-for-linux/commit/f748ecda96c00b1a0d948ffeafd928ef237ae0fb))
* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#2978](https://github.com/IsmaelMartinez/teams-for-linux/issues/2978)) ([9482841](https://github.com/IsmaelMartinez/teams-for-linux/commit/94828411ceec5f1986d65dd32d7c99ef355792a8))
* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#3116](https://github.com/IsmaelMartinez/teams-for-linux/issues/3116)) ([d277244](https://github.com/IsmaelMartinez/teams-for-linux/commit/d277244996885fb833f01c8a8ac5841815f90ae2))
* **deps:** bump the minor-and-patch group in /docs-site with 3 updates ([#2616](https://github.com/IsmaelMartinez/teams-for-linux/issues/2616)) ([d188d2b](https://github.com/IsmaelMartinez/teams-for-linux/commit/d188d2baa0781ed5f881c98256a76a55b4c1f76c))
* **deps:** bump the minor-and-patch group with 2 updates ([#2555](https://github.com/IsmaelMartinez/teams-for-linux/issues/2555)) ([f7dc094](https://github.com/IsmaelMartinez/teams-for-linux/commit/f7dc094f8ff39a9483b2b5b749b415b7a6286aa5))
* **deps:** bump the minor-and-patch group with 2 updates ([#2716](https://github.com/IsmaelMartinez/teams-for-linux/issues/2716)) ([f9f2407](https://github.com/IsmaelMartinez/teams-for-linux/commit/f9f240742ee1e7aa231605c2340dacdaad5d2d86))
* **deps:** bump the minor-and-patch group with 2 updates ([#2723](https://github.com/IsmaelMartinez/teams-for-linux/issues/2723)) ([85fcb9c](https://github.com/IsmaelMartinez/teams-for-linux/commit/85fcb9c423f93b3a98947b93d0c2efa221f3d3da))
* **deps:** bump the minor-and-patch group with 2 updates ([#2925](https://github.com/IsmaelMartinez/teams-for-linux/issues/2925)) ([70a460c](https://github.com/IsmaelMartinez/teams-for-linux/commit/70a460c498d4b0516498b03ef4a0f3160af15150))
* **deps:** bump the minor-and-patch group with 2 updates ([#3026](https://github.com/IsmaelMartinez/teams-for-linux/issues/3026)) ([fac9934](https://github.com/IsmaelMartinez/teams-for-linux/commit/fac9934e8424925ff3c07a7f7c834406c7c24268))
* **deps:** bump the minor-and-patch group with 2 updates ([#3146](https://github.com/IsmaelMartinez/teams-for-linux/issues/3146)) ([8cee421](https://github.com/IsmaelMartinez/teams-for-linux/commit/8cee421b3106210bc8182961e3f868f9e4c09f7b))
* **deps:** bump the minor-and-patch group with 2 updates ([#3319](https://github.com/IsmaelMartinez/teams-for-linux/issues/3319)) ([32dd4fb](https://github.com/IsmaelMartinez/teams-for-linux/commit/32dd4fb418048b00c3a754c890de0db04d52417a))
* **deps:** bump the minor-and-patch group with 3 updates ([#2783](https://github.com/IsmaelMartinez/teams-for-linux/issues/2783)) ([2f619d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/2f619d4b464df67b1fc01a583eea5e74906a56d6))
* **deps:** bump the minor-and-patch group with 3 updates ([#3114](https://github.com/IsmaelMartinez/teams-for-linux/issues/3114)) ([d86551f](https://github.com/IsmaelMartinez/teams-for-linux/commit/d86551f7943df73136941ccdc15bd64d03d46e21))
* **deps:** bump the minor-and-patch group with 3 updates ([#3205](https://github.com/IsmaelMartinez/teams-for-linux/issues/3205)) ([2758e3e](https://github.com/IsmaelMartinez/teams-for-linux/commit/2758e3ea85337c36ca38b796803a03121fcb4911))
* **deps:** bump the minor-and-patch group with 4 updates ([#2630](https://github.com/IsmaelMartinez/teams-for-linux/issues/2630)) ([4502a2b](https://github.com/IsmaelMartinez/teams-for-linux/commit/4502a2ba26b909bff644ec5aa46365a433ca991a))
* **deps:** bump the minor-and-patch group with 4 updates ([#2901](https://github.com/IsmaelMartinez/teams-for-linux/issues/2901)) ([2d99d35](https://github.com/IsmaelMartinez/teams-for-linux/commit/2d99d352c2315163a5da1f917be6dab00f54d1e7))
* **deps:** bump the minor-and-patch group with 6 updates ([#2764](https://github.com/IsmaelMartinez/teams-for-linux/issues/2764)) ([72f2196](https://github.com/IsmaelMartinez/teams-for-linux/commit/72f2196c7907acb5d8c8e38b3ef112b47455ae37))
* **deps:** bump undici from 7.24.1 to 7.28.0 in /docs-site ([#2676](https://github.com/IsmaelMartinez/teams-for-linux/issues/2676)) ([e61fc25](https://github.com/IsmaelMartinez/teams-for-linux/commit/e61fc2510eb29aaa05db8198b042a81ab33141d2))
* **deps:** bump undici from 7.28.0 to 7.29.0 ([#2799](https://github.com/IsmaelMartinez/teams-for-linux/issues/2799)) ([1cea4dd](https://github.com/IsmaelMartinez/teams-for-linux/commit/1cea4ddb116f435268c0596d64816fb4984b89f1))
* **deps:** bump undici from 7.28.0 to 7.29.0 in /docs-site ([#2801](https://github.com/IsmaelMartinez/teams-for-linux/issues/2801)) ([e271012](https://github.com/IsmaelMartinez/teams-for-linux/commit/e27101263499c014493ae606f4916989e2d5b7fb))
* **deps:** bump undici from 7.29.0 to 7.30.0 in /docs-site ([#3028](https://github.com/IsmaelMartinez/teams-for-linux/issues/3028)) ([f0aea9b](https://github.com/IsmaelMartinez/teams-for-linux/commit/f0aea9b8bddce2a0f080599132e01d3970da6a79))
* **deps:** bump undici from 7.30.0 to 7.30.1 in /docs-site ([#3138](https://github.com/IsmaelMartinez/teams-for-linux/issues/3138)) ([761fd62](https://github.com/IsmaelMartinez/teams-for-linux/commit/761fd62247338c5ff1f9173afdcb15002e597927))
* **deps:** bump webpack-dev-middleware in /docs-site ([#3301](https://github.com/IsmaelMartinez/teams-for-linux/issues/3301)) ([07d3ecd](https://github.com/IsmaelMartinez/teams-for-linux/commit/07d3ecd4cfa31b84605a274aa68a973216ad55ed))
* **deps:** bump webpack-dev-server from 5.2.3 to 5.2.4 in /docs-site ([#2554](https://github.com/IsmaelMartinez/teams-for-linux/issues/2554)) ([d1ddbb0](https://github.com/IsmaelMartinez/teams-for-linux/commit/d1ddbb03575c917b191f9663d2011a1faa4ab366))
* **deps:** bump webpack-dev-server from 5.2.4 to 5.2.5 in /docs-site ([#2669](https://github.com/IsmaelMartinez/teams-for-linux/issues/2669)) ([45fdbfa](https://github.com/IsmaelMartinez/teams-for-linux/commit/45fdbfa873dd592c056ddb7d40bcbaafbf8d21e0))
* **deps:** bump webpack-dev-server from 5.2.5 to 5.2.6 in /docs-site ([#2734](https://github.com/IsmaelMartinez/teams-for-linux/issues/2734)) ([f48f49a](https://github.com/IsmaelMartinez/teams-for-linux/commit/f48f49a3ac78c614839e3d2f75fabdf66074da03))
* **deps:** bump websocket-driver from 0.7.4 to 0.7.5 in /docs-site ([#2729](https://github.com/IsmaelMartinez/teams-for-linux/issues/2729)) ([9ab02f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/9ab02f34d2874444185c51dac6062e0caf02b452))
* **deps:** bump ws from 7.5.10 to 7.5.11 in /docs-site ([#2667](https://github.com/IsmaelMartinez/teams-for-linux/issues/2667)) ([2e8b307](https://github.com/IsmaelMartinez/teams-for-linux/commit/2e8b3074395b6258a30ec9ee365fd52df809c9e0))
* **deps:** bump ws from 7.5.11 to 7.5.14 in /docs-site ([#3300](https://github.com/IsmaelMartinez/teams-for-linux/issues/3300)) ([f0b09da](https://github.com/IsmaelMartinez/teams-for-linux/commit/f0b09dac4a8c76d999ff33f9955fad5c8e788d8d))
* **deps:** bump ws from 8.19.0 to 8.20.1 ([#2557](https://github.com/IsmaelMartinez/teams-for-linux/issues/2557)) ([ca9c68a](https://github.com/IsmaelMartinez/teams-for-linux/commit/ca9c68a0de0137f6c7c3602fd28dde8c211706bd))
* **deps:** bump ws from 8.20.1 to 8.21.0 ([#2666](https://github.com/IsmaelMartinez/teams-for-linux/issues/2666)) ([4f292b7](https://github.com/IsmaelMartinez/teams-for-linux/commit/4f292b7baa199172c539ef15395a891d7fa81b9d))
* **deps:** bump ws from 8.21.0 to 8.23.1 ([#3299](https://github.com/IsmaelMartinez/teams-for-linux/issues/3299)) ([f4f8a2d](https://github.com/IsmaelMartinez/teams-for-linux/commit/f4f8a2db7cc2ebcc691d4964923a0f4838e04750))
* **deps:** refresh brace-expansion in the lockfile ([#2847](https://github.com/IsmaelMartinez/teams-for-linux/issues/2847)) ([fe70fb9](https://github.com/IsmaelMartinez/teams-for-linux/commit/fe70fb99e6eddb3bbd5f460da9eb0468d5cbc2e9))
* **deps:** update qs and fast-uri to clear six Dependabot alerts ([#2951](https://github.com/IsmaelMartinez/teams-for-linux/issues/2951)) ([339e13b](https://github.com/IsmaelMartinez/teams-for-linux/commit/339e13bf462d316c8d211d6b2dff9a938faca9c0))
* **github:** add pull request template ([#2544](https://github.com/IsmaelMartinez/teams-for-linux/issues/2544)) ([c7f5bb5](https://github.com/IsmaelMartinez/teams-for-linux/commit/c7f5bb5b5837df41502356995359d33b930d88ef))
* **logging:** demote noisy warns and block MS telemetry beacons ([#2532](https://github.com/IsmaelMartinez/teams-for-linux/issues/2532)) ([84da8c5](https://github.com/IsmaelMartinez/teams-for-linux/commit/84da8c5bf932925fe531f1c2d87480ada4f3fd82))
* **main:** release 2.10.0 ([#2505](https://github.com/IsmaelMartinez/teams-for-linux/issues/2505)) ([2f27d26](https://github.com/IsmaelMartinez/teams-for-linux/commit/2f27d26bb208a41b1abaf6c68a9370787427e5cd))
* **main:** release 2.11.0 ([#2558](https://github.com/IsmaelMartinez/teams-for-linux/issues/2558)) ([b4f1cc9](https://github.com/IsmaelMartinez/teams-for-linux/commit/b4f1cc954479204e77ec85decb6235b4e240e3dd))
* **main:** release 2.11.1 ([#2588](https://github.com/IsmaelMartinez/teams-for-linux/issues/2588)) ([4fd6b6f](https://github.com/IsmaelMartinez/teams-for-linux/commit/4fd6b6f01879db0b2861eef302726ef23306dc41))
* **main:** release 2.12.0 ([#2596](https://github.com/IsmaelMartinez/teams-for-linux/issues/2596)) ([aa21519](https://github.com/IsmaelMartinez/teams-for-linux/commit/aa215191bf11eca0df93beaa259aaa9111b17964))
* **main:** release 2.13.0 ([#2678](https://github.com/IsmaelMartinez/teams-for-linux/issues/2678)) ([56776a6](https://github.com/IsmaelMartinez/teams-for-linux/commit/56776a6a0edfbce9a0e8df681adb2f5d4d660be8))
* **main:** release 2.14.0 ([#2698](https://github.com/IsmaelMartinez/teams-for-linux/issues/2698)) ([3c52bfb](https://github.com/IsmaelMartinez/teams-for-linux/commit/3c52bfb02ca27719b9b527ca06b1c48d610693c7))
* **main:** release 2.14.1 ([#2754](https://github.com/IsmaelMartinez/teams-for-linux/issues/2754)) ([6d5429a](https://github.com/IsmaelMartinez/teams-for-linux/commit/6d5429a917c513074040e36e6f05679e4475dd46))
* **main:** release 2.15.0 ([#2763](https://github.com/IsmaelMartinez/teams-for-linux/issues/2763)) ([67b2097](https://github.com/IsmaelMartinez/teams-for-linux/commit/67b2097004c9f438fe5640b4ff723ed0514439be))
* **main:** release 2.16.0 ([#2803](https://github.com/IsmaelMartinez/teams-for-linux/issues/2803)) ([eb84047](https://github.com/IsmaelMartinez/teams-for-linux/commit/eb840470b32d149c2be0c5281479792494b4ea89))
* **main:** release 2.17.0 ([#2855](https://github.com/IsmaelMartinez/teams-for-linux/issues/2855)) ([40e13fa](https://github.com/IsmaelMartinez/teams-for-linux/commit/40e13fa3cd882b906f7fc8d3ca21eb6118475dde))
* **main:** release 2.17.1 ([#2879](https://github.com/IsmaelMartinez/teams-for-linux/issues/2879)) ([e058122](https://github.com/IsmaelMartinez/teams-for-linux/commit/e058122beafd18dc550835553a61128c8428f180))
* **main:** release 2.18.0 ([#2883](https://github.com/IsmaelMartinez/teams-for-linux/issues/2883)) ([236c3bd](https://github.com/IsmaelMartinez/teams-for-linux/commit/236c3bde024a6e91d58e9e822f322168d2f18331))
* **main:** release 2.18.1 ([#2904](https://github.com/IsmaelMartinez/teams-for-linux/issues/2904)) ([f613cd5](https://github.com/IsmaelMartinez/teams-for-linux/commit/f613cd550316a77dce207ad10af3a5bc6441c135))
* **main:** release 2.19.0 ([#2911](https://github.com/IsmaelMartinez/teams-for-linux/issues/2911)) ([e80b87d](https://github.com/IsmaelMartinez/teams-for-linux/commit/e80b87d47409c07605dd8d87053334e220e0b0b9))
* **main:** release 2.20.0 ([#2929](https://github.com/IsmaelMartinez/teams-for-linux/issues/2929)) ([5e785d9](https://github.com/IsmaelMartinez/teams-for-linux/commit/5e785d9c84f1ac91c51d896ab27edab7eb13618a))
* **main:** release 2.20.1 ([#2949](https://github.com/IsmaelMartinez/teams-for-linux/issues/2949)) ([b849088](https://github.com/IsmaelMartinez/teams-for-linux/commit/b849088da3467ccb331dac0c0b5648643a89c5d0))
* **main:** release 2.21.0 ([#2973](https://github.com/IsmaelMartinez/teams-for-linux/issues/2973)) ([e6a5f0f](https://github.com/IsmaelMartinez/teams-for-linux/commit/e6a5f0f5a6b1a32826ca722d794a81bf2b53ceda))
* **main:** release 2.22.0 ([#2974](https://github.com/IsmaelMartinez/teams-for-linux/issues/2974)) ([88a50c5](https://github.com/IsmaelMartinez/teams-for-linux/commit/88a50c5fd60dc115d371b0be719f682dcaba092e))
* **main:** release 2.23.0 ([#2987](https://github.com/IsmaelMartinez/teams-for-linux/issues/2987)) ([69311c6](https://github.com/IsmaelMartinez/teams-for-linux/commit/69311c610f4a6504aa163ed736a244a50ee5cf1d))
* **main:** release 2.24.0 ([#3010](https://github.com/IsmaelMartinez/teams-for-linux/issues/3010)) ([38d1c43](https://github.com/IsmaelMartinez/teams-for-linux/commit/38d1c4319f7c8ad04125a960ef12b82086d89ec0))
* **main:** release 2.25.0 ([#3056](https://github.com/IsmaelMartinez/teams-for-linux/issues/3056)) ([89882ce](https://github.com/IsmaelMartinez/teams-for-linux/commit/89882ce6ed1a1250589e4a84d7d4876639cdf251))
* **main:** release 2.26.0 ([#3090](https://github.com/IsmaelMartinez/teams-for-linux/issues/3090)) ([3664820](https://github.com/IsmaelMartinez/teams-for-linux/commit/36648206b6a82a26debef1210c7db161de8236bf))
* **main:** release 2.27.0 ([#3110](https://github.com/IsmaelMartinez/teams-for-linux/issues/3110)) ([5bd62bd](https://github.com/IsmaelMartinez/teams-for-linux/commit/5bd62bddefb74aefe772eda6ae41353f6dd1b492))
* **main:** release 2.28.0 ([#3117](https://github.com/IsmaelMartinez/teams-for-linux/issues/3117)) ([3b435f5](https://github.com/IsmaelMartinez/teams-for-linux/commit/3b435f5644fa5dbad1c0fdd0a52bff75a5e66ff5))
* **main:** release 2.29.0 ([#3133](https://github.com/IsmaelMartinez/teams-for-linux/issues/3133)) ([c7a87f5](https://github.com/IsmaelMartinez/teams-for-linux/commit/c7a87f5346238aeb2541cf788c2de065e6597920))
* **main:** release 2.30.0 ([#3158](https://github.com/IsmaelMartinez/teams-for-linux/issues/3158)) ([9e34f4a](https://github.com/IsmaelMartinez/teams-for-linux/commit/9e34f4ac82f3375fc7754ab351112b8eb6215151))
* **main:** release 2.31.0 ([#3189](https://github.com/IsmaelMartinez/teams-for-linux/issues/3189)) ([c738da0](https://github.com/IsmaelMartinez/teams-for-linux/commit/c738da0a8586715a77bf62038f11fccec4d5fd40))
* **main:** release 2.31.1 ([#3208](https://github.com/IsmaelMartinez/teams-for-linux/issues/3208)) ([9b395e2](https://github.com/IsmaelMartinez/teams-for-linux/commit/9b395e2d5ca9122eb564aef3faa10ba775d96ddc))
* **main:** release 2.32.0 ([#3210](https://github.com/IsmaelMartinez/teams-for-linux/issues/3210)) ([cd48efd](https://github.com/IsmaelMartinez/teams-for-linux/commit/cd48efd89aeba615706170b736508f22d9ff6432))
* **main:** release 2.32.1 ([#3220](https://github.com/IsmaelMartinez/teams-for-linux/issues/3220)) ([2a810d2](https://github.com/IsmaelMartinez/teams-for-linux/commit/2a810d21a62c8e579c5bbef837ac16cc7e36519a))
* **main:** release 2.33.0 ([#3221](https://github.com/IsmaelMartinez/teams-for-linux/issues/3221)) ([a6a098a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a6a098a447df700cd088dcbbd0636e7506acd4b9))
* **main:** release 2.33.1 ([#3256](https://github.com/IsmaelMartinez/teams-for-linux/issues/3256)) ([dfb008b](https://github.com/IsmaelMartinez/teams-for-linux/commit/dfb008b7fa9e6e10a2c666517efe146a74adabd4))
* **main:** release 2.34.0 ([#3270](https://github.com/IsmaelMartinez/teams-for-linux/issues/3270)) ([86fae46](https://github.com/IsmaelMartinez/teams-for-linux/commit/86fae46f0eb0416d679ae2af6b474e6f2f84d0c7))
* **main:** release 2.35.0 ([#3323](https://github.com/IsmaelMartinez/teams-for-linux/issues/3323)) ([c070791](https://github.com/IsmaelMartinez/teams-for-linux/commit/c0707914d7b60771adf20d0b2f1232e8ac3ab84b))
* remove redundant code comments that restate the code ([#2728](https://github.com/IsmaelMartinez/teams-for-linux/issues/2728)) ([58b3098](https://github.com/IsmaelMartinez/teams-for-linux/commit/58b30985145de9f27ef62a7f85bd1dc0067195fe))
* remove shipped mqtt-microphone-state-research doc ([#2581](https://github.com/IsmaelMartinez/teams-for-linux/issues/2581)) ([f4c39ed](https://github.com/IsmaelMartinez/teams-for-linux/commit/f4c39edde3f14433fccdc1dfa7cc6b1e30ce75e7))
* remove simili-bot trial files ([#2586](https://github.com/IsmaelMartinez/teams-for-linux/issues/2586)) ([15613cf](https://github.com/IsmaelMartinez/teams-for-linux/commit/15613cf44a97d1e726f9bd6dee31970c4df0aada))
* remove the finished smartcard PIN spike script ([#3200](https://github.com/IsmaelMartinez/teams-for-linux/issues/3200)) ([e630b24](https://github.com/IsmaelMartinez/teams-for-linux/commit/e630b2459908e47f31cfe35d21b2b0ae32b8e635))
* **snap:** migrate base core22 -&gt; core24 via the snapcraft config key ([#2758](https://github.com/IsmaelMartinez/teams-for-linux/issues/2758)) ([e6b8d2e](https://github.com/IsmaelMartinez/teams-for-linux/commit/e6b8d2ed320afe743ad09b01244dc5e1578edbb4))
* **sonar:** clear docker and String.raw findings ([#2818](https://github.com/IsmaelMartinez/teams-for-linux/issues/2818)) ([#2825](https://github.com/IsmaelMartinez/teams-for-linux/issues/2825)) ([b82434b](https://github.com/IsmaelMartinez/teams-for-linux/commit/b82434b01a0118fae2bf901d44495ef11b85151d))
* **sonar:** clear the code-smell tail ([#2813](https://github.com/IsmaelMartinez/teams-for-linux/issues/2813)) ([894dc4e](https://github.com/IsmaelMartinez/teams-for-linux/commit/894dc4e4c556698bae8d3321f1b9b8e885227197))
* stop committing .claude/settings.local.json ([#3280](https://github.com/IsmaelMartinez/teams-for-linux/issues/3280)) ([d635681](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6356814a8ce361f787e8acd725c757eca688b11))
* update CLAUDE.md for ready → release ready label rename ([#2576](https://github.com/IsmaelMartinez/teams-for-linux/issues/2576)) ([62ff340](https://github.com/IsmaelMartinez/teams-for-linux/commit/62ff340c41695fc3fd1e09a5c33463174667c33e))

## [2.35.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.34.0...v2.35.0) (2026-12-11)


### Features

* **control:** declare the automation contract and generate its reference ([#3275](https://github.com/IsmaelMartinez/teams-for-linux/issues/3275)) ([8a1fe0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/8a1fe0a6709a87f9ba82dc61d69c6a69684122e6))
* **mqtt:** make calendar export over MQTT opt-in ([#3277](https://github.com/IsmaelMartinez/teams-for-linux/issues/3277)) ([fbf9c69](https://github.com/IsmaelMartinez/teams-for-linux/commit/fbf9c698b17c720439b0172abaa9ac81d65056b3))
* **security:** refuse IPC from untrusted pages and add a navigation lock ([#3274](https://github.com/IsmaelMartinez/teams-for-linux/issues/3274)) ([055f2e9](https://github.com/IsmaelMartinez/teams-for-linux/commit/055f2e922751ee77749b0b8c81b4d6a50ccb545a))


### Bug Fixes

* **auth:** close the hidden sign-in window on every outcome ([#3333](https://github.com/IsmaelMartinez/teams-for-linux/issues/3333)) ([45d4549](https://github.com/IsmaelMartinez/teams-for-linux/commit/45d45495a8a14796b78e06d4444a6a48e426710e))
* **build:** retry the snap's PipeWire package download on transient errors ([#3328](https://github.com/IsmaelMartinez/teams-for-linux/issues/3328)) ([b1a4381](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1a438113475d254c8a9677b9dda2a3ab02b236f))
* **call:** release the screen-lock blocker when a call ends without a disconnect event ([#3339](https://github.com/IsmaelMartinez/teams-for-linux/issues/3339)) ([9f80a34](https://github.com/IsmaelMartinez/teams-for-linux/commit/9f80a3413722434659d00958c05e71b84452c453))
* **custom-background:** stop downloading a background list nothing reads ([#3332](https://github.com/IsmaelMartinez/teams-for-linux/issues/3332)) ([7794fad](https://github.com/IsmaelMartinez/teams-for-linux/commit/7794fadc5e2d02014c8642978f8a2eac683ad502))
* **deps:** override vulnerable tar, minimatch and websocket-driver ([#3336](https://github.com/IsmaelMartinez/teams-for-linux/issues/3336)) ([b476524](https://github.com/IsmaelMartinez/teams-for-linux/commit/b4765247d55b060cde71a78769f8b09c274bd3dd))
* **deps:** raise docs-site serialize-javascript override to ^7.1.3 ([#3337](https://github.com/IsmaelMartinez/teams-for-linux/issues/3337)) ([0873847](https://github.com/IsmaelMartinez/teams-for-linux/commit/0873847e8c0143c834e2214bffdc7af6d429842e))
* **idle:** read GNOME's idle time when powerMonitor is stuck on active ([#3279](https://github.com/IsmaelMartinez/teams-for-linux/issues/3279)) ([d3539ee](https://github.com/IsmaelMartinez/teams-for-linux/commit/d3539eeadfecc955aabb39b7e839db27a7d243fd))
* **incoming-call:** never pass caller text to the call command as an option ([#3331](https://github.com/IsmaelMartinez/teams-for-linux/issues/3331)) ([57f7f08](https://github.com/IsmaelMartinez/teams-for-linux/commit/57f7f08329e6bdf798b5d864bab8adfc80c4ce0a))
* **logging:** disable electron-log IPC transport by default ([#3340](https://github.com/IsmaelMartinez/teams-for-linux/issues/3340)) ([f603dbe](https://github.com/IsmaelMartinez/teams-for-linux/commit/f603dbe24e517aba5712a18bc6871161c24ff9a9))
* **mqtt:** validate commands and published values against the contract ([#3276](https://github.com/IsmaelMartinez/teams-for-linux/issues/3276)) ([91a9c32](https://github.com/IsmaelMartinez/teams-for-linux/commit/91a9c32bbeed072db4d9e2fa1fbde699ec945e64))
* **multi-account:** run auth recovery on the profile that lost its session ([#3263](https://github.com/IsmaelMartinez/teams-for-linux/issues/3263)) ([c63494e](https://github.com/IsmaelMartinez/teams-for-linux/commit/c63494e5a86f48c4d4732b750117ed70874d6a4c))
* **quit:** let Teams pages unload when quitting during a call ([#3231](https://github.com/IsmaelMartinez/teams-for-linux/issues/3231)) ([a749fc6](https://github.com/IsmaelMartinez/teams-for-linux/commit/a749fc65a3fa62887f2a83fa94d86087764b4078))
* **stickers:** check every redirect of a URL import and ignore synthetic clicks ([#3329](https://github.com/IsmaelMartinez/teams-for-linux/issues/3329)) ([f5d8b57](https://github.com/IsmaelMartinez/teams-for-linux/commit/f5d8b57edf47a5b2fc50c170d2e94c426cb44439))
* **webauthn:** skip the extraOrigins hint for Teams' own Microsoft frames ([#3341](https://github.com/IsmaelMartinez/teams-for-linux/issues/3341)) ([61de42f](https://github.com/IsmaelMartinez/teams-for-linux/commit/61de42f42cec5f6d2d47f9fecd2e41e9e52a7739)), closes [#3312](https://github.com/IsmaelMartinez/teams-for-linux/issues/3312)


### Documentation

* align the apt source file name with teamsforlinux.de ([#3177](https://github.com/IsmaelMartinez/teams-for-linux/issues/3177)) ([83cad6e](https://github.com/IsmaelMartinez/teams-for-linux/commit/83cad6e4911084a992a185e5b37d1fe5cb23f25f))


### Maintenance

* **deps-dev:** bump the minor-and-patch group with 3 updates ([#3326](https://github.com/IsmaelMartinez/teams-for-linux/issues/3326)) ([724d939](https://github.com/IsmaelMartinez/teams-for-linux/commit/724d93939d2abe93e7dcdeb45f2e248ffe5c280f))

### Thanks

Big thanks to @app/dependabot, @FingerlessGlov3s, @frederycomiguel, @gj241, @goul4rt, @jpenberthy, @khaneliman, @ymartineau for contributing to this release.

## [2.34.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.33.1...v2.34.0) (2026-12-05)


### Features

* **auth:** add auth.allowLoopbackFor for Okta FastPass ([#3295](https://github.com/IsmaelMartinez/teams-for-linux/issues/3295)) ([42548fd](https://github.com/IsmaelMartinez/teams-for-linux/commit/42548fd595261e8fac0eae31de990ec0eecb2b4c))
* **auth:** experimental browser backend for phone passkeys on Linux ([#3260](https://github.com/IsmaelMartinez/teams-for-linux/issues/3260)) ([f32a37c](https://github.com/IsmaelMartinez/teams-for-linux/commit/f32a37c5d2caa0c57339abf44f0f521805ba9f9e))
* **dbus:** add ResetStatus to clear forced presence ([#3230](https://github.com/IsmaelMartinez/teams-for-linux/issues/3230)) ([b4d3e1e](https://github.com/IsmaelMartinez/teams-for-linux/commit/b4d3e1e80c828e42ba09fba4ba7b1d561b8b1f5d))


### Bug Fixes

* **deps:** bump cross-spawn to 7.1.2 for GHSA-ghv9-86vm-4v8m ([#3298](https://github.com/IsmaelMartinez/teams-for-linux/issues/3298)) ([2b60b3a](https://github.com/IsmaelMartinez/teams-for-linux/commit/2b60b3a872ff5d30ffdf77846c0605bb420b070b))
* **multi-account:** open external links and Join Meeting in the active profile ([#3262](https://github.com/IsmaelMartinez/teams-for-linux/issues/3262)) ([244ebb1](https://github.com/IsmaelMartinez/teams-for-linux/commit/244ebb1a48fa04711b85fb36776e6d791c95d6be))
* name nested CA option in untrusted cert log ([#3307](https://github.com/IsmaelMartinez/teams-for-linux/issues/3307)) ([cb94933](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb949335744799e6648d43bdeee1ecd51afacd4f)), closes [#3305](https://github.com/IsmaelMartinez/teams-for-linux/issues/3305)
* **windows:** match in-app link popups' sandbox to their opener ([#3285](https://github.com/IsmaelMartinez/teams-for-linux/issues/3285)) ([4e712b7](https://github.com/IsmaelMartinez/teams-for-linux/commit/4e712b7d5199620d5283f26e761fde5ae425ffd6))


### Code Improvements

* **security:** name every Teams and Microsoft host list in one module ([#3273](https://github.com/IsmaelMartinez/teams-for-linux/issues/3273)) ([c3ccc73](https://github.com/IsmaelMartinez/teams-for-linux/commit/c3ccc73f97f75dac5352927a018e413bd14568a1))


### Documentation

* fix debug --logConfig flag and sample config.json ([#3306](https://github.com/IsmaelMartinez/teams-for-linux/issues/3306)) ([0c31d95](https://github.com/IsmaelMartinez/teams-for-linux/commit/0c31d95252443c93e8339c07540a0b0e10729f04))
* **roadmap:** phone passkeys now work through the browser backend ([#3271](https://github.com/IsmaelMartinez/teams-for-linux/issues/3271)) ([26a156d](https://github.com/IsmaelMartinez/teams-for-linux/commit/26a156d756b866df7fa1b22c43becd854c778315))
* **troubleshooting:** link browser extensions that open calendar meeting links in the app ([#3268](https://github.com/IsmaelMartinez/teams-for-linux/issues/3268)) ([dd92921](https://github.com/IsmaelMartinez/teams-for-linux/commit/dd92921a9f6d03e217d9107575b4ddb14465de3b))


### CI/CD

* fail the audit on high advisories in production dependencies ([#3308](https://github.com/IsmaelMartinez/teams-for-linux/issues/3308)) ([8851784](https://github.com/IsmaelMartinez/teams-for-linux/commit/885178479ea1428e13d7bac09f3e554eb7c87e11))
* group the codeql-action bumps so init, autobuild and analyze move together ([#3313](https://github.com/IsmaelMartinez/teams-for-linux/issues/3313)) ([145da3e](https://github.com/IsmaelMartinez/teams-for-linux/commit/145da3ea0687abd0f5d78d6cb6f5073624584b2d))
* **release:** attest release artifacts and pin the remaining actions ([#3272](https://github.com/IsmaelMartinez/teams-for-linux/issues/3272)) ([0cbdc5b](https://github.com/IsmaelMartinez/teams-for-linux/commit/0cbdc5b8513c79263ed678143c313cab01c9199c))
* sign the release rpms so RPM 6 installs them ([#3316](https://github.com/IsmaelMartinez/teams-for-linux/issues/3316)) ([8e473c5](https://github.com/IsmaelMartinez/teams-for-linux/commit/8e473c519db46174df5c59276bf5407f03847ce8))


### Maintenance

* **deps-dev:** bump electron ([#3283](https://github.com/IsmaelMartinez/teams-for-linux/issues/3283)) ([df16d52](https://github.com/IsmaelMartinez/teams-for-linux/commit/df16d524656c90fd75bd4e1a87443bfe6861cd77))
* **deps:** bump canonical/setup-lxd ([#3291](https://github.com/IsmaelMartinez/teams-for-linux/issues/3291)) ([178b700](https://github.com/IsmaelMartinez/teams-for-linux/commit/178b70046e5a3f760e0bbfc23320b18253da9817))
* **deps:** bump cross-spawn from 7.0.6 to 7.1.2 in /docs-site ([#3303](https://github.com/IsmaelMartinez/teams-for-linux/issues/3303)) ([4aec1c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/4aec1c138fefc695534a32ffa53ad17a9e7295ae))
* **deps:** bump dompurify from 3.4.17 to 3.5.1 in /docs-site ([#3320](https://github.com/IsmaelMartinez/teams-for-linux/issues/3320)) ([58ac37c](https://github.com/IsmaelMartinez/teams-for-linux/commit/58ac37c70ec764b7a584d43e6978174418513894))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml ([#3292](https://github.com/IsmaelMartinez/teams-for-linux/issues/3292)) ([35806d9](https://github.com/IsmaelMartinez/teams-for-linux/commit/35806d9662d4e09dec21904efc1983a2f31cbb25))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#3318](https://github.com/IsmaelMartinez/teams-for-linux/issues/3318)) ([733037a](https://github.com/IsmaelMartinez/teams-for-linux/commit/733037ad2c18a2cb6e4284ce02098f5da8b0d99c))
* **deps:** bump http-proxy-middleware in /docs-site ([#3296](https://github.com/IsmaelMartinez/teams-for-linux/issues/3296)) ([90bfad1](https://github.com/IsmaelMartinez/teams-for-linux/commit/90bfad172e052fabed75dc4515a0520511ce390c))
* **deps:** bump minimatch from 11.0.5 to 11.0.10 in /docs-site ([#3293](https://github.com/IsmaelMartinez/teams-for-linux/issues/3293)) ([a3ac7ba](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3ac7ba64a9bc7fcd4c36550e23a9c388fa81383))
* **deps:** bump terser from 5.46.0 to 5.51.4 in /docs-site ([#3302](https://github.com/IsmaelMartinez/teams-for-linux/issues/3302)) ([b0e073c](https://github.com/IsmaelMartinez/teams-for-linux/commit/b0e073cad90bcfadfb13a668f6a0b8ee6dc12816))
* **deps:** bump the codeql-action group with 3 updates ([#3317](https://github.com/IsmaelMartinez/teams-for-linux/issues/3317)) ([3de9793](https://github.com/IsmaelMartinez/teams-for-linux/commit/3de97934d82cc703b102c0bc597b9ea3281a33fe))
* **deps:** bump the minor-and-patch group with 2 updates ([#3319](https://github.com/IsmaelMartinez/teams-for-linux/issues/3319)) ([32dd4fb](https://github.com/IsmaelMartinez/teams-for-linux/commit/32dd4fb418048b00c3a754c890de0db04d52417a))
* **deps:** bump webpack-dev-middleware in /docs-site ([#3301](https://github.com/IsmaelMartinez/teams-for-linux/issues/3301)) ([07d3ecd](https://github.com/IsmaelMartinez/teams-for-linux/commit/07d3ecd4cfa31b84605a274aa68a973216ad55ed))
* **deps:** bump ws from 7.5.11 to 7.5.14 in /docs-site ([#3300](https://github.com/IsmaelMartinez/teams-for-linux/issues/3300)) ([f0b09da](https://github.com/IsmaelMartinez/teams-for-linux/commit/f0b09dac4a8c76d999ff33f9955fad5c8e788d8d))
* **deps:** bump ws from 8.21.0 to 8.23.1 ([#3299](https://github.com/IsmaelMartinez/teams-for-linux/issues/3299)) ([f4f8a2d](https://github.com/IsmaelMartinez/teams-for-linux/commit/f4f8a2db7cc2ebcc691d4964923a0f4838e04750))
* stop committing .claude/settings.local.json ([#3280](https://github.com/IsmaelMartinez/teams-for-linux/issues/3280)) ([d635681](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6356814a8ce361f787e8acd725c757eca688b11))

### Thanks

Big thanks to @Anubhav-2003, @app/dependabot, @catholicon, @jpenberthy, @meowski007, @radouane-tamouss, @veselov, @vitorhmcorreia, @WorkProg, @xPudda for contributing to this release.

## [2.33.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.33.0...v2.33.1) (2026-11-26)


### Bug Fixes

* **deeplink:** route /meet/ links in page instead of reloading ([#3267](https://github.com/IsmaelMartinez/teams-for-linux/issues/3267)) ([88034dd](https://github.com/IsmaelMartinez/teams-for-linux/commit/88034dd57cf5c278bccc34b0ad81d2cd9768b6f3))
* **media:** let the user resize and maximize the meeting pop-out ([#3251](https://github.com/IsmaelMartinez/teams-for-linux/issues/3251)) ([907566b](https://github.com/IsmaelMartinez/teams-for-linux/commit/907566b8dece2cb843635c335c275adcdfdd3532))
* **multi-account:** keep overlay views sized to the window after maximize/restore ([#3257](https://github.com/IsmaelMartinez/teams-for-linux/issues/3257)) ([a2a0d4c](https://github.com/IsmaelMartinez/teams-for-linux/commit/a2a0d4ce8394fba07821f2f44bb5d53e96e48233))
* **webauthn:** keep native WebAuthn when a security key is plugged in ([#3264](https://github.com/IsmaelMartinez/teams-for-linux/issues/3264)) ([a772f22](https://github.com/IsmaelMartinez/teams-for-linux/commit/a772f2234d8a9d12c6f1e895d9edf0f29697d605))


### Documentation

* **troubleshooting:** note tenants that only accept a passkey or security key ([#3243](https://github.com/IsmaelMartinez/teams-for-linux/issues/3243)) ([3a8b0d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/3a8b0d40b0523dde4031756f777093cdfd9c21a6))

### Thanks

Big thanks to @jpenberthy, @starek4, @veselov, @vitorhmcorreia for contributing to this release.

## [2.33.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.32.1...v2.33.0) (2026-11-24)


### Features

* **auth:** add auth.basic.hosts to choose which servers receive basic auth credentials ([#3242](https://github.com/IsmaelMartinez/teams-for-linux/issues/3242)) ([f818dbc](https://github.com/IsmaelMartinez/teams-for-linux/commit/f818dbc6e19c74842be02e4ab5e8b26d96b1fde6))
* **config:** add platform.disableUrlPreviews to keep pasted links as plain URLs ([#3234](https://github.com/IsmaelMartinez/teams-for-linux/issues/3234)) ([16002bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/16002bf66a0ae7eeb58b8250a6c8846c1d461e88))
* **dbus:** publish call participants and who is speaking ([#3214](https://github.com/IsmaelMartinez/teams-for-linux/issues/3214)) ([cf56d16](https://github.com/IsmaelMartinez/teams-for-linux/commit/cf56d165eacf3828f4cfb47fa72c79e1f104994c))


### Bug Fixes

* **intune:** stop waiting on a broker that never answers ([#3255](https://github.com/IsmaelMartinez/teams-for-linux/issues/3255)) ([a98209a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a98209a69043c3093f0257ee5e9834e4489acae8))
* **ipc:** contain errors thrown by IPC event listeners ([#3241](https://github.com/IsmaelMartinez/teams-for-linux/issues/3241)) ([76b032c](https://github.com/IsmaelMartinez/teams-for-linux/commit/76b032cbeee8fce0a34b2cd7838c14625c28086d))
* **links:** limit links opened outside the app to web, mail, phone and Teams schemes ([#3240](https://github.com/IsmaelMartinez/teams-for-linux/issues/3240)) ([2104f88](https://github.com/IsmaelMartinez/teams-for-linux/commit/2104f88a3621bb89c7523549378ed9295dc2a77f))
* **logging:** keep config strings, MQTT topics and link URLs out of the logs ([#3249](https://github.com/IsmaelMartinez/teams-for-linux/issues/3249)) ([f16cf32](https://github.com/IsmaelMartinez/teams-for-linux/commit/f16cf328b64ed4a5e9f1c4770300eb53873d54c8))
* **media:** match the PiP popup's sandbox to its opener and keep it on about:blank ([#3254](https://github.com/IsmaelMartinez/teams-for-linux/issues/3254)) ([a5cd536](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5cd536202a3edfdc4fa2f09d94e183ebe52bf9e))
* **security:** recognize MCAS-proxied Teams origins ([#3237](https://github.com/IsmaelMartinez/teams-for-linux/issues/3237)) ([f77a44f](https://github.com/IsmaelMartinez/teams-for-linux/commit/f77a44f90eb824b847fed99d26fbd88d38672ab6))
* **speakingindicator:** move the indicator above the sticker button ([#3211](https://github.com/IsmaelMartinez/teams-for-linux/issues/3211)) ([b1f84e0](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1f84e05217d0c46cccf660ede102c62b593776d))
* **webauthn:** hide webauthn from the page when no key backend will answer ([#3245](https://github.com/IsmaelMartinez/teams-for-linux/issues/3245)) ([b96ecaa](https://github.com/IsmaelMartinez/teams-for-linux/commit/b96ecaa31b2bf9b130f238e884d08ed924f5afc2))


### Code Improvements

* **ipc:** remove IPC handlers and page methods that nothing calls ([#3247](https://github.com/IsmaelMartinez/teams-for-linux/issues/3247)) ([8f398f9](https://github.com/IsmaelMartinez/teams-for-linux/commit/8f398f9899e2ed696deb93ae7d5926ccd88da56c))


### Documentation

* **adr:** add the unsandboxed popup rule to ADR-035 ([#3244](https://github.com/IsmaelMartinez/teams-for-linux/issues/3244)) ([7ee17b0](https://github.com/IsmaelMartinez/teams-for-linux/commit/7ee17b0193db3dae585d43b2d967a5f7190fd04c))
* **adr:** record why the flat-name removal moved to 2.36.0 ([#3222](https://github.com/IsmaelMartinez/teams-for-linux/issues/3222)) ([ec48f6c](https://github.com/IsmaelMartinez/teams-for-linux/commit/ec48f6c3ba9f1950618fd159321fe207294d8086))
* fix dead Electron accelerator links ([#3228](https://github.com/IsmaelMartinez/teams-for-linux/issues/3228)) ([ca40170](https://github.com/IsmaelMartinez/teams-for-linux/commit/ca4017031150ec99a1cdadd07472b1ce272ddb5e))
* **flatpak:** document the TimeoutStopSec workaround for the slow shutdown ([#3223](https://github.com/IsmaelMartinez/teams-for-linux/issues/3223)) ([2b4119a](https://github.com/IsmaelMartinez/teams-for-linux/commit/2b4119a36d0ecf40a133d572b6b55ebe28ce64cb))
* **security:** align the security docs with the code and drop the unused token encryption path ([#3248](https://github.com/IsmaelMartinez/teams-for-linux/issues/3248)) ([cbb439d](https://github.com/IsmaelMartinez/teams-for-linux/commit/cbb439de1e1c9a68df2214488cc47dced3ac01ec))
* **troubleshooting:** describe the insert-key prompt on the stuck passkey screen ([#3227](https://github.com/IsmaelMartinez/teams-for-linux/issues/3227)) ([34e8734](https://github.com/IsmaelMartinez/teams-for-linux/commit/34e8734e5668ce081765a5f73dbcb1a4c5e84a70))


### CI/CD

* **snap:** set the store credential only on the steps that publish ([#3246](https://github.com/IsmaelMartinez/teams-for-linux/issues/3246)) ([5e2cf1f](https://github.com/IsmaelMartinez/teams-for-linux/commit/5e2cf1ff89e72a0c6bce7b3dd8aac32e8cd46824))


### Maintenance

* **deps-dev:** bump the minor-and-patch group with 3 updates ([#3250](https://github.com/IsmaelMartinez/teams-for-linux/issues/3250)) ([a9bbc5d](https://github.com/IsmaelMartinez/teams-for-linux/commit/a9bbc5d71df08cbf518ca64cdffd9070c92ae14b))
* **deps:** bump katex and mermaid in /docs-site ([#3224](https://github.com/IsmaelMartinez/teams-for-linux/issues/3224)) ([da7b77c](https://github.com/IsmaelMartinez/teams-for-linux/commit/da7b77cf8db4de802b1a2884815c19979bf2f7b5))

### Thanks

Big thanks to @app/dependabot, @estrella159, @farisbasha, @FriedrichVoelker, @KimP0ssible-no, @kougyokugentou, @pedr0vict0r for contributing to this release.

## [2.32.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.32.0...v2.32.1) (2026-11-15)


### Bug Fixes

* **deps:** bump electron to 45.3.2 to stop the screen share crash ([#3213](https://github.com/IsmaelMartinez/teams-for-linux/issues/3213)) ([6802c64](https://github.com/IsmaelMartinez/teams-for-linux/commit/6802c64189604031d438d4e4150fd2f22f397fd3))

### Thanks

Big thanks to @KimP0ssible-no for contributing to this release.

## [2.32.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.31.1...v2.32.0) (2026-11-15)


### Features

* **multi-account:** a notification click switches to the profile that raised it (ADR-020 Phase 2) ([#3218](https://github.com/IsmaelMartinez/teams-for-linux/issues/3218)) ([0284769](https://github.com/IsmaelMartinez/teams-for-linux/commit/02847690d581d22d1a14cae755d27acb5a3c93eb))
* **multi-account:** per-profile notification and sound switches ([#3198](https://github.com/IsmaelMartinez/teams-for-linux/issues/3198)) ([b6ca62e](https://github.com/IsmaelMartinez/teams-for-linux/commit/b6ca62e66ce54eec061ac372b103afdb5b193394))
* **notifications:** size, position, margin and style options for custom toasts ([#3201](https://github.com/IsmaelMartinez/teams-for-linux/issues/3201)) ([13d9249](https://github.com/IsmaelMartinez/teams-for-linux/commit/13d9249dc39fa7ea896bab71d4a3be0b1303d4ef))


### Bug Fixes

* **config:** say where to find Show Updated Config in the deprecation warning ([#3217](https://github.com/IsmaelMartinez/teams-for-linux/issues/3217)) ([61edf0d](https://github.com/IsmaelMartinez/teams-for-linux/commit/61edf0d7fdd5269a2f9476c8ddbc728ad4f77d1e))
* **graph:** follow [@odata](https://github.com/odata).nextLink so get-calendar returns every event ([#3207](https://github.com/IsmaelMartinez/teams-for-linux/issues/3207)) ([a208373](https://github.com/IsmaelMartinez/teams-for-linux/commit/a208373506a7d61c8b6cd24a8cbfbab9fb0d1832))
* **snap:** bundle libpipewire so Wayland screen sharing uses PipeWire ([#3181](https://github.com/IsmaelMartinez/teams-for-linux/issues/3181)) ([bdcc638](https://github.com/IsmaelMartinez/teams-for-linux/commit/bdcc63896c1ecb5a8f0961c72843f123f6c21940))


### Maintenance

* **config:** move the flat-name removal from 2.32.0 to 2.36.0 ([#3219](https://github.com/IsmaelMartinez/teams-for-linux/issues/3219)) ([f924257](https://github.com/IsmaelMartinez/teams-for-linux/commit/f9242577a5587a27d47e7e4406fbc86ff1a120ec))

### Thanks

Big thanks to @frederycomiguel, @jpenberthy, @Trevayne for contributing to this release.

## [2.31.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.31.0...v2.31.1) (2026-11-11)


### Bug Fixes

* **build:** exclude the compiled cbor-extract from the package instead of deleting it after packing ([#3209](https://github.com/IsmaelMartinez/teams-for-linux/issues/3209)) ([2df360e](https://github.com/IsmaelMartinez/teams-for-linux/commit/2df360e6a65a007356d4c5443dc4856e328be215))

## [2.31.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.30.0...v2.31.0) (2026-11-10)


### Features

* **dbus:** add SetStatus presence control ([#3178](https://github.com/IsmaelMartinez/teams-for-linux/issues/3178)) ([5ff80b0](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ff80b0b5fefb05e12ea2c9ade8300061d03d837))
* run native wayland by default on deb, rpm and appimage ([#3129](https://github.com/IsmaelMartinez/teams-for-linux/issues/3129)) ([9b6f4eb](https://github.com/IsmaelMartinez/teams-for-linux/commit/9b6f4eb9236865e5de134f8c1bb2a2e90a7c07e4))


### Bug Fixes

* **auth:** keep msal.cache.encryption persistent on every profile session ([#3193](https://github.com/IsmaelMartinez/teams-for-linux/issues/3193)) ([fa86cf0](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa86cf029432f9cf457d64891e5b0e2024396780))
* **build:** ship the prebuilt cbor-extract instead of the runner-compiled copy ([#3194](https://github.com/IsmaelMartinez/teams-for-linux/issues/3194)) ([2247335](https://github.com/IsmaelMartinez/teams-for-linux/commit/22473359ddb316c81172d128cf5a628fe931c67f))
* **connection:** clear service workers after a main-frame ERR_FAILED ([#3145](https://github.com/IsmaelMartinez/teams-for-linux/issues/3145)) ([40bc953](https://github.com/IsmaelMartinez/teams-for-linux/commit/40bc953f09ea032d5f7268381336eef36f4faf5c))


### Documentation

* ADR catch-up, research index retirement and documentation sweep ([#3196](https://github.com/IsmaelMartinez/teams-for-linux/issues/3196)) ([ab01116](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab011161f7f0c31051f3e6a1bcced588b1c11807))
* **adr:** mark ADR-018 superseded now the triage bot is retired ([#3191](https://github.com/IsmaelMartinez/teams-for-linux/issues/3191)) ([83e8ead](https://github.com/IsmaelMartinez/teams-for-linux/commit/83e8ead18d9aee4d1e27729cc0125322424b800a))
* describe versions relative to the release stream instead of hard-coded numbers ([#3199](https://github.com/IsmaelMartinez/teams-for-linux/issues/3199)) ([308b6f4](https://github.com/IsmaelMartinez/teams-for-linux/commit/308b6f4ee860127cdf1b92e7933e6b4c66a1fe82))
* link the community headset bridge and fix two shortcut rows ([#3195](https://github.com/IsmaelMartinez/teams-for-linux/issues/3195)) ([156aaa6](https://github.com/IsmaelMartinez/teams-for-linux/commit/156aaa6d27b60b72567e1e6cf7c8a8d3dabf2617))
* move CLAUDE.md to AGENTS.md (ADR-036) ([#3197](https://github.com/IsmaelMartinez/teams-for-linux/issues/3197)) ([c4790c0](https://github.com/IsmaelMartinez/teams-for-linux/commit/c4790c02562dba7136f6dfab54a5ec6234529929))


### Maintenance

* **deps:** bump minimatch from 10.2.5 to 11.0.5 in /docs-site ([#3190](https://github.com/IsmaelMartinez/teams-for-linux/issues/3190)) ([335b0c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/335b0c14dae10cda9518fddbf5dd3310ebaf6c4a))
* **deps:** bump the minor-and-patch group with 3 updates ([#3205](https://github.com/IsmaelMartinez/teams-for-linux/issues/3205)) ([2758e3e](https://github.com/IsmaelMartinez/teams-for-linux/commit/2758e3ea85337c36ca38b796803a03121fcb4911))
* remove the finished smartcard PIN spike script ([#3200](https://github.com/IsmaelMartinez/teams-for-linux/issues/3200)) ([e630b24](https://github.com/IsmaelMartinez/teams-for-linux/commit/e630b2459908e47f31cfe35d21b2b0ae32b8e635))

### Thanks

Big thanks to @app/dependabot, @khaneliman, @nikolainyegaard, @smorokin for contributing to this release.

## [2.30.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.29.0...v2.30.0) (2026-11-07)


### Features

* copy a chosen app icon into the user icon theme ([#3031](https://github.com/IsmaelMartinez/teams-for-linux/issues/3031)) ([f67da45](https://github.com/IsmaelMartinez/teams-for-linux/commit/f67da4557c54702d2e66bb6a2fc595a270cc9026))
* **window:** add an integrated title bar with client-side decorations ([#3174](https://github.com/IsmaelMartinez/teams-for-linux/issues/3174)) ([bef9b88](https://github.com/IsmaelMartinez/teams-for-linux/commit/bef9b88bbe6d5343d49f37200debf965a2075042))


### Bug Fixes

* **appimage:** switch to the static AppImage runtime so libfuse2 is no longer required ([#3176](https://github.com/IsmaelMartinez/teams-for-linux/issues/3176)) ([91db9b4](https://github.com/IsmaelMartinez/teams-for-linux/commit/91db9b4ee07143dee7e088d7a45f316e6448b1d3))
* **auth:** load teams again when sign-out lands on microsoft's signed-out page ([#3169](https://github.com/IsmaelMartinez/teams-for-linux/issues/3169)) ([188dd7f](https://github.com/IsmaelMartinez/teams-for-linux/commit/188dd7fc02c38b3814da43471a07b16130c7b9b6))
* **protocol:** handle web+msteams links from the Teams launcher ([#3162](https://github.com/IsmaelMartinez/teams-for-linux/issues/3162)) ([a85cef4](https://github.com/IsmaelMartinez/teams-for-linux/commit/a85cef4cae29675f2a41922f544bd2a4d1c3ee23))
* **security:** grant device permissions only to Teams, sign-in and app pages ([#3185](https://github.com/IsmaelMartinez/teams-for-linux/issues/3185)) ([14ffd51](https://github.com/IsmaelMartinez/teams-for-linux/commit/14ffd51744bdcde4bf76a9dcff219ff2692b59a3))
* **security:** harden the preload IPC surface and keep credentials out of the renderer ([#3184](https://github.com/IsmaelMartinez/teams-for-linux/issues/3184)) ([cb1b026](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb1b02687c114100af396c53f8f224515977eb7f))
* **webauthn:** wait for a security key instead of failing when none is plugged in ([#3168](https://github.com/IsmaelMartinez/teams-for-linux/issues/3168)) ([1266c3e](https://github.com/IsmaelMartinez/teams-for-linux/commit/1266c3e155d3cb8dd7c99ff073e1f05bc0dd5d38))


### Documentation

* **appimage:** note that libfuse2 is no longer required from 2.30.0 ([#3186](https://github.com/IsmaelMartinez/teams-for-linux/issues/3186)) ([838a12b](https://github.com/IsmaelMartinez/teams-for-linux/commit/838a12bfd524fbfc656599b50e99c567c9c46c5d))


### Maintenance

* **deps-dev:** bump eslint ([#3170](https://github.com/IsmaelMartinez/teams-for-linux/issues/3170)) ([a1d9a61](https://github.com/IsmaelMartinez/teams-for-linux/commit/a1d9a6196c45cc39ca6f48d90f62008f940dc553))
* **deps-dev:** bump follow-redirects from 1.16.1 to 1.16.2 ([#3159](https://github.com/IsmaelMartinez/teams-for-linux/issues/3159)) ([c10b384](https://github.com/IsmaelMartinez/teams-for-linux/commit/c10b3844f7939949f67dc04550131c8de2f363c9))
* **deps-dev:** bump qs from 6.16.0 to 6.17.1 ([#3156](https://github.com/IsmaelMartinez/teams-for-linux/issues/3156)) ([987516b](https://github.com/IsmaelMartinez/teams-for-linux/commit/987516b74852e2cf6dc8efbdc595d0fdc99c84f0))
* **deps:** bump actions/setup-node from 7.0.0 to 7.1.0 ([#3163](https://github.com/IsmaelMartinez/teams-for-linux/issues/3163)) ([f2cfb01](https://github.com/IsmaelMartinez/teams-for-linux/commit/f2cfb01d31091b4b7938a993605ab6d7f6d3477c))
* **deps:** bump actions/upload-artifact from 7.0.1 to 7.0.2 ([#3166](https://github.com/IsmaelMartinez/teams-for-linux/issues/3166)) ([d0d0fce](https://github.com/IsmaelMartinez/teams-for-linux/commit/d0d0fce6e28e42568589dee4299ef00481027466))
* **deps:** bump canonical/setup-lxd ([#3165](https://github.com/IsmaelMartinez/teams-for-linux/issues/3165)) ([cb3aaec](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb3aaec4283e2da257deb7a59c579e87574140d9))
* **deps:** bump follow-redirects from 1.16.1 to 1.16.2 in /docs-site ([#3160](https://github.com/IsmaelMartinez/teams-for-linux/issues/3160)) ([fb572a4](https://github.com/IsmaelMartinez/teams-for-linux/commit/fb572a4fbbd0111258910c1b0c6e2032675f1fa4))
* **deps:** bump github/codeql-action from 4.38.2 to 4.39.1 ([#3167](https://github.com/IsmaelMartinez/teams-for-linux/issues/3167)) ([1c222b1](https://github.com/IsmaelMartinez/teams-for-linux/commit/1c222b1f83e899e01e8828f5463e7741deae9e66))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#3164](https://github.com/IsmaelMartinez/teams-for-linux/issues/3164)) ([a38355d](https://github.com/IsmaelMartinez/teams-for-linux/commit/a38355da1b1f53fb3fb500a419f1c53ec6e49a23))
* **deps:** bump joi from 17.13.8 to 17.13.9 in /docs-site ([#3179](https://github.com/IsmaelMartinez/teams-for-linux/issues/3179)) ([4e89226](https://github.com/IsmaelMartinez/teams-for-linux/commit/4e8922644976f5857b5323f54a0ed4dd0266e0cc))
* **deps:** bump qs from 6.16.0 to 6.17.1 in /docs-site ([#3157](https://github.com/IsmaelMartinez/teams-for-linux/issues/3157)) ([a763e38](https://github.com/IsmaelMartinez/teams-for-linux/commit/a763e38cb4f6701d57d1b6755979ef86b0289283))

### Thanks

Big thanks to @app/dependabot, @Atem18, @dssouza-ti, @nikolainyegaard, @siw0o0 for contributing to this release.

## [2.29.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.28.0...v2.29.0) (2026-10-30)


### Features

* **config:** move the last 18 flat options into notifications, idleDetection, network and auth ([#3142](https://github.com/IsmaelMartinez/teams-for-linux/issues/3142)) ([659b81a](https://github.com/IsmaelMartinez/teams-for-linux/commit/659b81aecb5bf22d4c7a1d4a77be6a5364893465)), closes [#3140](https://github.com/IsmaelMartinez/teams-for-linux/issues/3140) [#2842](https://github.com/IsmaelMartinez/teams-for-linux/issues/2842)
* **config:** show deprecated options once at startup and honour nested names from CLI and env ([#3143](https://github.com/IsmaelMartinez/teams-for-linux/issues/3143)) ([f9f7402](https://github.com/IsmaelMartinez/teams-for-linux/commit/f9f7402b3abff0361f457e924e62c8159a981df7))
* **screen-sharing:** double-click a picker tile to start sharing ([#3036](https://github.com/IsmaelMartinez/teams-for-linux/issues/3036)) ([c68db5f](https://github.com/IsmaelMartinez/teams-for-linux/commit/c68db5f74533be23604d036838ae7a040a2d8ecf))


### Bug Fixes

* **connection:** don't reload when Teams redirects the initial load ([#3154](https://github.com/IsmaelMartinez/teams-for-linux/issues/3154)) ([d988e1b](https://github.com/IsmaelMartinez/teams-for-linux/commit/d988e1b32d9971bb21fedfc9d4fcc55c39896565)), closes [#3152](https://github.com/IsmaelMartinez/teams-for-linux/issues/3152)


### Documentation

* **dbus:** explain how to write a device bridge on the control API ([#3153](https://github.com/IsmaelMartinez/teams-for-linux/issues/3153)) ([60cd169](https://github.com/IsmaelMartinez/teams-for-linux/commit/60cd169e31cf48728e75d0032ef0e6654a29190b))


### Maintenance

* **deps-dev:** bump electron from 44.9.0 to 44.9.1 ([#3137](https://github.com/IsmaelMartinez/teams-for-linux/issues/3137)) ([4b0e5fc](https://github.com/IsmaelMartinez/teams-for-linux/commit/4b0e5fc895c99e6f2fd96209979b3127947adcb6))
* **deps-dev:** bump undici from 6.29.0 to 6.29.1 ([#3135](https://github.com/IsmaelMartinez/teams-for-linux/issues/3135)) ([f250e78](https://github.com/IsmaelMartinez/teams-for-linux/commit/f250e786940e22e1807c856cec59690a4755d78f))
* **deps:** bump body-parser from 1.20.6 to 1.20.9 in /docs-site ([#3139](https://github.com/IsmaelMartinez/teams-for-linux/issues/3139)) ([1908d0b](https://github.com/IsmaelMartinez/teams-for-linux/commit/1908d0b981a853df5ebfadd58c5f7aec8edd2ae5))
* **deps:** bump dompurify from 3.4.16 to 3.4.17 in /docs-site ([#3132](https://github.com/IsmaelMartinez/teams-for-linux/issues/3132)) ([e49bdcf](https://github.com/IsmaelMartinez/teams-for-linux/commit/e49bdcf1ad1bcfa366414b81b99e4c3387fcd158))
* **deps:** bump fast-uri from 3.1.8 to 3.1.9 ([#3131](https://github.com/IsmaelMartinez/teams-for-linux/issues/3131)) ([7524a5e](https://github.com/IsmaelMartinez/teams-for-linux/commit/7524a5e904b27b53713dceafaaedb014b3e87dfe))
* **deps:** bump fast-uri from 3.1.8 to 3.1.9 in /docs-site ([#3136](https://github.com/IsmaelMartinez/teams-for-linux/issues/3136)) ([4c8a7f8](https://github.com/IsmaelMartinez/teams-for-linux/commit/4c8a7f8ffc001f41beb7aadcd8528909c6f82d13))
* **deps:** bump ip-address from 10.7.2 to 10.7.5 ([#3134](https://github.com/IsmaelMartinez/teams-for-linux/issues/3134)) ([c935e45](https://github.com/IsmaelMartinez/teams-for-linux/commit/c935e45f519710d106f122c9aa9544355868bd3a))
* **deps:** bump postcss-selector-parser in /docs-site ([#3147](https://github.com/IsmaelMartinez/teams-for-linux/issues/3147)) ([8a5a300](https://github.com/IsmaelMartinez/teams-for-linux/commit/8a5a300d84452af5e78b2c32e9140e1c0d47cbe1))
* **deps:** bump the minor-and-patch group with 2 updates ([#3146](https://github.com/IsmaelMartinez/teams-for-linux/issues/3146)) ([8cee421](https://github.com/IsmaelMartinez/teams-for-linux/commit/8cee421b3106210bc8182961e3f868f9e4c09f7b))
* **deps:** bump undici from 7.30.0 to 7.30.1 in /docs-site ([#3138](https://github.com/IsmaelMartinez/teams-for-linux/issues/3138)) ([761fd62](https://github.com/IsmaelMartinez/teams-for-linux/commit/761fd62247338c5ff1f9173afdcb15002e597927))

### Thanks

Big thanks to @antimatter84, @app/dependabot for contributing to this release.

## [2.28.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.27.0...v2.28.0) (2026-10-25)


### Features

* **multi-account:** unread indicators on the switcher pill ([#3130](https://github.com/IsmaelMartinez/teams-for-linux/issues/3130)) ([7adf613](https://github.com/IsmaelMartinez/teams-for-linux/commit/7adf613d054095f5a250336029952a70b3dae12a))
* **tray:** overlay the presence status on the tray icon ([#3102](https://github.com/IsmaelMartinez/teams-for-linux/issues/3102)) ([4affa8b](https://github.com/IsmaelMartinez/teams-for-linux/commit/4affa8bc779a39145dda29b7888f94b7428cf00c))


### Bug Fixes

* **media:** restore audio-level mute detection ([#3125](https://github.com/IsmaelMartinez/teams-for-linux/issues/3125)) ([8aeab7c](https://github.com/IsmaelMartinez/teams-for-linux/commit/8aeab7c55ae39d6974603cf7e0cd498c2407c3e7))
* **notifications:** keep electron notifications alive so clicks from the list still work ([#3126](https://github.com/IsmaelMartinez/teams-for-linux/issues/3126)) ([d41c13e](https://github.com/IsmaelMartinez/teams-for-linux/commit/d41c13efc18a88b4c20f3b19edf06e0b9814ed6b))
* **notifications:** use options.title for web and custom paths ([#2789](https://github.com/IsmaelMartinez/teams-for-linux/issues/2789)) ([e9b873d](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9b873dcaf6ca52cd8efbc12c5b182a008e286ab))
* **screen-sharing:** use the full resolution when screen sharing ([#2935](https://github.com/IsmaelMartinez/teams-for-linux/issues/2935)) ([3f95932](https://github.com/IsmaelMartinez/teams-for-linux/commit/3f959320c1c010ce2adc993a5491523c812d37b6)), closes [#2933](https://github.com/IsmaelMartinez/teams-for-linux/issues/2933)


### Documentation

* **multiple-instances:** link a community KDE tray tool for separate instances ([#3020](https://github.com/IsmaelMartinez/teams-for-linux/issues/3020)) ([d8cc871](https://github.com/IsmaelMartinez/teams-for-linux/commit/d8cc87177cfc41ee162cfc1a8922f7fed53d208d))


### CI/CD

* **flatpak:** fix the smoke build's app module and use Flathub's builder ([#3118](https://github.com/IsmaelMartinez/teams-for-linux/issues/3118)) ([39ac73b](https://github.com/IsmaelMartinez/teams-for-linux/commit/39ac73bb0e8f113fabc8b30aed980fc12ca1166f))


### Maintenance

* **deps-dev:** bump follow-redirects from 1.16.0 to 1.16.1 ([#3122](https://github.com/IsmaelMartinez/teams-for-linux/issues/3122)) ([989086e](https://github.com/IsmaelMartinez/teams-for-linux/commit/989086e008d8a54c36cd79259a72944a9699fb60))
* **deps:** bump follow-redirects from 1.16.0 to 1.16.1 in /docs-site ([#3123](https://github.com/IsmaelMartinez/teams-for-linux/issues/3123)) ([00897f2](https://github.com/IsmaelMartinez/teams-for-linux/commit/00897f21775194215939c66287eaa3ef76c4a862))
* **deps:** bump launch-editor from 2.14.1 to 2.14.2 in /docs-site ([#3124](https://github.com/IsmaelMartinez/teams-for-linux/issues/3124)) ([ab894a8](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab894a81cdb6d1cbc8b2f42cc14060a0b79d41b1))

### Thanks

Big thanks to @10ax, @app/dependabot, @gj241, @JamesStuder, @jpenberthy, @RobWaterhouse95 for contributing to this release.

## [2.27.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.26.0...v2.27.0) (2026-10-19)


### Features

* **deps:** upgrade to Electron 44.9.0 and drop the armv7l builds ([#2995](https://github.com/IsmaelMartinez/teams-for-linux/issues/2995)) ([fa5b086](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa5b086ff3566c6b7f43a87e7bcf7be82f91b1e0))


### Bug Fixes

* **media:** give the Document PiP popup a per-launch frame name ([#3111](https://github.com/IsmaelMartinez/teams-for-linux/issues/3111)) ([7bf248c](https://github.com/IsmaelMartinez/teams-for-linux/commit/7bf248c9cc7e54831f770c7836a3fff32c801374))


### Documentation

* **troubleshooting:** explain the stuck passkey sign-in screen ([#3109](https://github.com/IsmaelMartinez/teams-for-linux/issues/3109)) ([cb6f53b](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb6f53bad64f9e3015951cbcd76f04488a6fb5a4))


### Maintenance

* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#3116](https://github.com/IsmaelMartinez/teams-for-linux/issues/3116)) ([d277244](https://github.com/IsmaelMartinez/teams-for-linux/commit/d277244996885fb833f01c8a8ac5841815f90ae2))
* **deps:** bump the minor-and-patch group with 3 updates ([#3114](https://github.com/IsmaelMartinez/teams-for-linux/issues/3114)) ([d86551f](https://github.com/IsmaelMartinez/teams-for-linux/commit/d86551f7943df73136941ccdc15bd64d03d46e21))

### Thanks

Big thanks to @app/dependabot for contributing to this release.

## [2.26.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.25.0...v2.26.0) (2026-10-17)


### Features

* **dbus:** support distinct service names for separate instances ([#3094](https://github.com/IsmaelMartinez/teams-for-linux/issues/3094)) ([8ae34ee](https://github.com/IsmaelMartinez/teams-for-linux/commit/8ae34ee53ef8a92adda494950d7b781c2def704d))


### Bug Fixes

* **docs-site:** override tinypool to 2.x for GHSA-5gmw-xhrv-c9v3 / GHSA-85c8-ppgw-ccpr ([#3104](https://github.com/IsmaelMartinez/teams-for-linux/issues/3104)) ([1a51275](https://github.com/IsmaelMartinez/teams-for-linux/commit/1a512753007fd29969652a39a66f1392d20d0718))
* **media:** restore meeting pop-out by replacing Document Picture-in-Picture ([#3107](https://github.com/IsmaelMartinez/teams-for-linux/issues/3107)) ([7dee649](https://github.com/IsmaelMartinez/teams-for-linux/commit/7dee649e3a58b5e0e0d026426abef0f997f796d3)), closes [#3106](https://github.com/IsmaelMartinez/teams-for-linux/issues/3106)
* **snap:** isolate fontconfig cache to prevent square font rendering ([#3103](https://github.com/IsmaelMartinez/teams-for-linux/issues/3103)) ([383766c](https://github.com/IsmaelMartinez/teams-for-linux/commit/383766cad87da4fe163d41e770dc5efaf93048c2))


### Documentation

* **troubleshooting:** document hardware-observe fix for snap netlink denials ([#3097](https://github.com/IsmaelMartinez/teams-for-linux/issues/3097)) ([d1643b4](https://github.com/IsmaelMartinez/teams-for-linux/commit/d1643b43c74493f45df4b3f95ddc75469476408d)), closes [#3096](https://github.com/IsmaelMartinez/teams-for-linux/issues/3096)
* **troubleshooting:** update fontconfig cache clearing steps ([#3093](https://github.com/IsmaelMartinez/teams-for-linux/issues/3093)) ([2e19058](https://github.com/IsmaelMartinez/teams-for-linux/commit/2e19058a9b9eb517f1ce4a240c9eb82ba2f08b8f))


### Maintenance

* **deps-dev:** bump the minor-and-patch group with 2 updates ([#3100](https://github.com/IsmaelMartinez/teams-for-linux/issues/3100)) ([275fa76](https://github.com/IsmaelMartinez/teams-for-linux/commit/275fa76395cb65457e80d797b223b5dbed8c6a69))

### Thanks

Big thanks to @app/dependabot, @FingerlessGlov3s, @HamzaHassanM, @imamAtif, @jochimvd for contributing to this release.

## [2.25.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.24.0...v2.25.0) (2026-10-09)


### Features

* add discoverable user themes ([#3081](https://github.com/IsmaelMartinez/teams-for-linux/issues/3081)) ([2084629](https://github.com/IsmaelMartinez/teams-for-linux/commit/2084629225fe3a0e3609dc88f44db6193b7485b2))
* add session D-Bus controls and Teams state signals ([#3059](https://github.com/IsmaelMartinez/teams-for-linux/issues/3059)) ([0b63f8d](https://github.com/IsmaelMartinez/teams-for-linux/commit/0b63f8df4614910c25fd15050af1557a9827fcdc))
* **multi-account:** aggregate unread across profiles into one tray badge (ADR-020 Phase 2) ([#2980](https://github.com/IsmaelMartinez/teams-for-linux/issues/2980)) ([0fa00f0](https://github.com/IsmaelMartinez/teams-for-linux/commit/0fa00f0845a63b5ba306fec57bae1d095abdf8c5))


### Bug Fixes

* **multi-account:** keep profile views attached so switched-to profiles take input ([#3061](https://github.com/IsmaelMartinez/teams-for-linux/issues/3061)) ([a1a5ba3](https://github.com/IsmaelMartinez/teams-for-linux/commit/a1a5ba34b5fcece59c11490909c109f65c219bd0))
* **multi-account:** refocus the active profile when the window regains focus ([#3065](https://github.com/IsmaelMartinez/teams-for-linux/issues/3065)) ([44579ea](https://github.com/IsmaelMartinez/teams-for-linux/commit/44579eae84056e8a2afefbed3e4078458b82a411))
* **multi-account:** window title follows the active profile ([#3069](https://github.com/IsmaelMartinez/teams-for-linux/issues/3069)) ([3324c0e](https://github.com/IsmaelMartinez/teams-for-linux/commit/3324c0edb649bd8fb659a2c38d4f7a1526795fc4))
* **packaging:** declare ALSA and libgbm in the .deb Depends ([#3070](https://github.com/IsmaelMartinez/teams-for-linux/issues/3070)) ([29f6e9b](https://github.com/IsmaelMartinez/teams-for-linux/commit/29f6e9b5f3c479ecd7121b5bbb71ea0d6d494e16))
* **startup:** disable UsePortalAccentColor on Linux so the OS dark theme is followed ([#3071](https://github.com/IsmaelMartinez/teams-for-linux/issues/3071)) ([d308758](https://github.com/IsmaelMartinez/teams-for-linux/commit/d308758590cfe465bdcc6c59b185f127a9db391e)), closes [#3023](https://github.com/IsmaelMartinez/teams-for-linux/issues/3023)


### Code Improvements

* **startup:** check disable-features tokens through a Set ([#3079](https://github.com/IsmaelMartinez/teams-for-linux/issues/3079)) ([afee6b1](https://github.com/IsmaelMartinez/teams-for-linux/commit/afee6b1e3aafc280d9ed9fd6b0512a290c494105))


### Documentation

* **adr:** ADR-032 opt-in secondary window for calls, supersedes ADR-010 ([#3000](https://github.com/IsmaelMartinez/teams-for-linux/issues/3000)) ([b1259b9](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1259b92a412a594ccc5036dfd4e9c4cabe81770))
* **troubleshooting:** add XWayland screen sharing issue ([#3088](https://github.com/IsmaelMartinez/teams-for-linux/issues/3088)) ([a3dc2cb](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3dc2cbe1e741c49899f9e55a70ae8e2d8a307b3))


### Maintenance

* **deps-dev:** bump globals ([#3062](https://github.com/IsmaelMartinez/teams-for-linux/issues/3062)) ([12cbfd4](https://github.com/IsmaelMartinez/teams-for-linux/commit/12cbfd4dcaa89980537262253e20a171ff4c7839))
* **deps-dev:** bump http-cache-semantics from 4.2.0 to 4.3.0 ([#3072](https://github.com/IsmaelMartinez/teams-for-linux/issues/3072)) ([3aa453c](https://github.com/IsmaelMartinez/teams-for-linux/commit/3aa453c0583c53266e4f981f456c0902f5ee8b8d))
* **deps:** bump compression from 1.8.1 to 1.8.2 in /docs-site ([#3073](https://github.com/IsmaelMartinez/teams-for-linux/issues/3073)) ([caa6c22](https://github.com/IsmaelMartinez/teams-for-linux/commit/caa6c2288fb85d619557c65e9cc8d6ece11e3441))
* **deps:** bump http-cache-semantics from 4.2.0 to 4.3.0 in /docs-site ([#3077](https://github.com/IsmaelMartinez/teams-for-linux/issues/3077)) ([9cb20f1](https://github.com/IsmaelMartinez/teams-for-linux/commit/9cb20f19098f81bacb757ddbe62e5a2989705f14))
* **deps:** bump joi from 17.13.7 to 17.13.8 in /docs-site ([#3074](https://github.com/IsmaelMartinez/teams-for-linux/issues/3074)) ([b982e1c](https://github.com/IsmaelMartinez/teams-for-linux/commit/b982e1c05979aefd878cd42107e3fbe83bc08006))
* **deps:** bump proxy-addr from 2.0.7 to 2.0.8 in /docs-site ([#3076](https://github.com/IsmaelMartinez/teams-for-linux/issues/3076)) ([a366d61](https://github.com/IsmaelMartinez/teams-for-linux/commit/a366d613c72651c51d15f69d71c546a12e320f45))
* **deps:** bump shell-quote from 1.10.0 to 1.12.0 in /docs-site ([#3078](https://github.com/IsmaelMartinez/teams-for-linux/issues/3078)) ([53e3af1](https://github.com/IsmaelMartinez/teams-for-linux/commit/53e3af1d97f8c336a3d0727492d5667461e7e304))
* **deps:** bump source-map-js from 1.2.1 to 1.2.2 in /docs-site ([#3075](https://github.com/IsmaelMartinez/teams-for-linux/issues/3075)) ([64d64c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/64d64c177b1e74db39d1cf590a71b8afd0b4ddf0))

### Thanks

Big thanks to @app/dependabot, @gauner666, @jorge-buggy, @jpenberthy, @mvanhorn, @poietikon for contributing to this release.

## [2.24.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.23.0...v2.24.0) (2026-10-03)


### Features

* **mqtt:** publish the ringing call's caller to incoming-call/caller ([#3022](https://github.com/IsmaelMartinez/teams-for-linux/issues/3022)) ([5682444](https://github.com/IsmaelMartinez/teams-for-linux/commit/568244480fe166054bc6005744bf8c2eaf59a932))


### Bug Fixes

* cap the window icon so x11 does not drop it ([#3030](https://github.com/IsmaelMartinez/teams-for-linux/issues/3030)) ([e224058](https://github.com/IsmaelMartinez/teams-for-linux/commit/e224058999c275f3c779456ed8cd29ccbb5192b1))
* **config:** deep-merge object option defaults and system/user config ([#3014](https://github.com/IsmaelMartinez/teams-for-linux/issues/3014)) ([ab3a853](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab3a853e56b36a1f8eaea94a33841df17bc62ea9))
* **ipc:** make a pending once() listener removable through the security wrapper ([#3055](https://github.com/IsmaelMartinez/teams-for-linux/issues/3055)) ([6c91de8](https://github.com/IsmaelMartinez/teams-for-linux/commit/6c91de8b3f4c1babdba9cc02b457eb12829dbbe0))
* **links:** catch openExternal rejection so unknown schemes don't exit the app ([#3049](https://github.com/IsmaelMartinez/teams-for-linux/issues/3049)) ([79afc94](https://github.com/IsmaelMartinez/teams-for-linux/commit/79afc9474f6c4cdf9c3ab0b558d096e94d087eae))
* **lint:** lint the whole repo and fix the errors it surfaces ([#3015](https://github.com/IsmaelMartinez/teams-for-linux/issues/3015)) ([a5f8811](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5f881169e1d14af428d4e463beb258cdea725e9))
* **mqtt:** recognize phone and call-queue calls as incoming calls ([#3021](https://github.com/IsmaelMartinez/teams-for-linux/issues/3021)) ([a17c77f](https://github.com/IsmaelMartinez/teams-for-linux/commit/a17c77fe379a3f00f3df41d8a744fc151ad06fd0)), closes [#3019](https://github.com/IsmaelMartinez/teams-for-linux/issues/3019)
* **security:** block webview attach and validate sticker import bytes ([#3053](https://github.com/IsmaelMartinez/teams-for-linux/issues/3053)) ([9666718](https://github.com/IsmaelMartinez/teams-for-linux/commit/9666718a578e1171ca69f2174b5b06c2b7126c19))
* **security:** stop leaking ipcRenderer and pin picker IPC to app pages ([#3054](https://github.com/IsmaelMartinez/teams-for-linux/issues/3054)) ([ce6c9d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/ce6c9d42b18e63dd4ac8deed296e0121c1dd591e))
* **webauthn:** log a hint when a subframe is skipped from the allowlist ([#3052](https://github.com/IsmaelMartinez/teams-for-linux/issues/3052)) ([e9c54ee](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9c54eedcd3b3555fa3b8762f7b9842a5d6e339f))
* **window:** enforce a minimum window size to prevent a 1x1 restore ([#3003](https://github.com/IsmaelMartinez/teams-for-linux/issues/3003)) ([d6c858c](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6c858ca9bf1a560abea54ffd540e311f3816a38))
* **window:** show app.title in the window title to tell instances apart ([#3038](https://github.com/IsmaelMartinez/teams-for-linux/issues/3038)) ([7025750](https://github.com/IsmaelMartinez/teams-for-linux/commit/702575094a91a23a16702a5302863c09dde5e216))


### Documentation

* **roadmap:** track WebAuthn on Linux and the Flatpak libfido2 bundle ([#3024](https://github.com/IsmaelMartinez/teams-for-linux/issues/3024)) ([d6a427e](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6a427e8a0bdcca167dd9f45301daaab0bc2c653)), closes [#3008](https://github.com/IsmaelMartinez/teams-for-linux/issues/3008)


### CI/CD

* guard release-please PR output against empty step env ([#3017](https://github.com/IsmaelMartinez/teams-for-linux/issues/3017)) ([7de6f20](https://github.com/IsmaelMartinez/teams-for-linux/commit/7de6f203b7144cfd05f609157743e0d290db6f2c))


### Maintenance

* **deps-dev:** bump brace-expansion from 1.1.18 to 1.1.21 ([#3040](https://github.com/IsmaelMartinez/teams-for-linux/issues/3040)) ([f6337d0](https://github.com/IsmaelMartinez/teams-for-linux/commit/f6337d0fe14bc11fe6056a0feb1277af7e77c93e))
* **deps-dev:** bump undici from 6.28.0 to 6.29.0 ([#3039](https://github.com/IsmaelMartinez/teams-for-linux/issues/3039)) ([ba51c8f](https://github.com/IsmaelMartinez/teams-for-linux/commit/ba51c8f7813d6b07550a8a2ca8ff47c3e7156f36))
* **deps:** bump actions/deploy-pages from 5.0.0 to 5.0.1 ([#3045](https://github.com/IsmaelMartinez/teams-for-linux/issues/3045)) ([36df800](https://github.com/IsmaelMartinez/teams-for-linux/commit/36df800ced5d9187f79c9935914f0aaf920e6c38))
* **deps:** bump brace-expansion from 5.0.9 to 5.0.12 in /docs-site ([#3041](https://github.com/IsmaelMartinez/teams-for-linux/issues/3041)) ([ed60305](https://github.com/IsmaelMartinez/teams-for-linux/commit/ed603056943300cd60632a4473390d070cfef53c))
* **deps:** bump canonical/setup-lxd ([#3046](https://github.com/IsmaelMartinez/teams-for-linux/issues/3046)) ([cb1e6b2](https://github.com/IsmaelMartinez/teams-for-linux/commit/cb1e6b24c2424a2d00a8078be45a8b585fa5721f))
* **deps:** bump dompurify from 3.4.13 to 3.4.16 in /docs-site ([#3042](https://github.com/IsmaelMartinez/teams-for-linux/issues/3042)) ([9124865](https://github.com/IsmaelMartinez/teams-for-linux/commit/91248651504fcdbb7469f47a0a933ab9a52dcc86))
* **deps:** bump fast-uri to 3.1.8 to clear Dependabot alerts ([#3051](https://github.com/IsmaelMartinez/teams-for-linux/issues/3051)) ([677568b](https://github.com/IsmaelMartinez/teams-for-linux/commit/677568b6e3a5d6e9cca67b92c060066fc567458d))
* **deps:** bump github/codeql-action from 4.37.9 to 4.38.2 ([#3047](https://github.com/IsmaelMartinez/teams-for-linux/issues/3047)) ([460a962](https://github.com/IsmaelMartinez/teams-for-linux/commit/460a962657ba42131468a17e4dab0302facfaf41))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable-pr.yml ([#3043](https://github.com/IsmaelMartinez/teams-for-linux/issues/3043)) ([ec737c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/ec737c1b5bfb9d12f70b2259551ad57ca4ec763b))
* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#3044](https://github.com/IsmaelMartinez/teams-for-linux/issues/3044)) ([fa89472](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa89472205246bdd6c309d1a997f5f1a9a01f3a3))
* **deps:** bump ip-address from 10.4.0 to 10.7.2 ([#3029](https://github.com/IsmaelMartinez/teams-for-linux/issues/3029)) ([49ba414](https://github.com/IsmaelMartinez/teams-for-linux/commit/49ba4148bc1f6feebf15a4767d1d152f002316be))
* **deps:** bump the minor-and-patch group with 2 updates ([#3026](https://github.com/IsmaelMartinez/teams-for-linux/issues/3026)) ([fac9934](https://github.com/IsmaelMartinez/teams-for-linux/commit/fac9934e8424925ff3c07a7f7c834406c7c24268))
* **deps:** bump undici from 7.29.0 to 7.30.0 in /docs-site ([#3028](https://github.com/IsmaelMartinez/teams-for-linux/issues/3028)) ([f0aea9b](https://github.com/IsmaelMartinez/teams-for-linux/commit/f0aea9b8bddce2a0f080599132e01d3970da6a79))

### Thanks

Big thanks to @app/dependabot, @jcollie, @nikolainyegaard for contributing to this release.

## [2.23.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.22.0...v2.23.0) (2026-09-26)


### Features

* **deeplink:** put the caret in the compose box after an in-page route ([#2991](https://github.com/IsmaelMartinez/teams-for-linux/issues/2991)) ([d4f6c7c](https://github.com/IsmaelMartinez/teams-for-linux/commit/d4f6c7c872877c8f22acf91f8e06d96d617560ca))
* **logging:** name slow-link chunk failures and time the initial load ([#3009](https://github.com/IsmaelMartinez/teams-for-linux/issues/3009)) ([207fc55](https://github.com/IsmaelMartinez/teams-for-linux/commit/207fc5530c66fdac6c32477ec4f8bbf5be5bbb54))
* **menu:** add Open config file and Open config folder to Settings ([#2893](https://github.com/IsmaelMartinez/teams-for-linux/issues/2893)) ([92d42e3](https://github.com/IsmaelMartinez/teams-for-linux/commit/92d42e39e2283acb6883485a6715a00e81fda8bb))
* **mqtt:** add leave command to hang up the active call ([#3002](https://github.com/IsmaelMartinez/teams-for-linux/issues/3002)) ([1758844](https://github.com/IsmaelMartinez/teams-for-linux/commit/17588444f989e34c4acf2d04daa29022a9afae46))


### Bug Fixes

* **deeplink:** keep a running call through the fallback, on any Teams host ([#2988](https://github.com/IsmaelMartinez/teams-for-linux/issues/2988)) ([56e5b14](https://github.com/IsmaelMartinez/teams-for-linux/commit/56e5b1428e43c5ddd40825ea5add94d10150ae78))
* **notifications:** show Teams for Linux as the notification title on Linux ([#2898](https://github.com/IsmaelMartinez/teams-for-linux/issues/2898)) ([e9c8795](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9c87950380f45a76d2de7978be5605524d67eda))


### Documentation

* **release:** describe the automated Flathub beta bump ([#2989](https://github.com/IsmaelMartinez/teams-for-linux/issues/2989)) ([be313c0](https://github.com/IsmaelMartinez/teams-for-linux/commit/be313c07c211c7144c1ad4e950e9a8b272433c2d))


### CI/CD

* clear the awaiting-feedback label on inline replies from fork PRs ([#2993](https://github.com/IsmaelMartinez/teams-for-linux/issues/2993)) ([d1ed961](https://github.com/IsmaelMartinez/teams-for-linux/commit/d1ed9614297dfa80c7e1735dcb63a5bb743d26e9))


### Maintenance

* **deps:** bump image-size from 2.0.2 to 2.0.4 in /docs-site ([#3006](https://github.com/IsmaelMartinez/teams-for-linux/issues/3006)) ([d575b50](https://github.com/IsmaelMartinez/teams-for-linux/commit/d575b500dc560ea0c7437101c366ec5644025f51))
* **deps:** bump mqtt in the minor-and-patch group ([#2997](https://github.com/IsmaelMartinez/teams-for-linux/issues/2997)) ([a3900bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3900bff1e9b5d6cabd560e6466f37de05a2ee7a))

### Thanks

Big thanks to @app/dependabot, @babs, @DavidVallaLope, @dhananjaypesu, @minigig, @nikolainyegaard for contributing to this release.

## [2.22.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.21.0...v2.22.0) (2026-09-18)


### Features

* **multi-account:** attribute descendants + profile-view window-open policy (ADR-020 Phase 2) ([#2916](https://github.com/IsmaelMartinez/teams-for-linux/issues/2916)) ([d03f02d](https://github.com/IsmaelMartinez/teams-for-linux/commit/d03f02d311860cf86b331ffd2b8e508837d69983))


### Bug Fixes

* **deeplink:** take a document title change as in-page route consumption ([#2985](https://github.com/IsmaelMartinez/teams-for-linux/issues/2985)) ([5adfcf4](https://github.com/IsmaelMartinez/teams-for-linux/commit/5adfcf47365a68737d739e66fc843a729cc45c47))
* **multi-account:** inject the screen-sharing script into profile views ([#2981](https://github.com/IsmaelMartinez/teams-for-linux/issues/2981)) ([8be6fc0](https://github.com/IsmaelMartinez/teams-for-linux/commit/8be6fc089fd045dfb4235269484a41abd70084d9))
* publish unread count over LauncherEntry with packaging-aware desktop URI (badge) ([#2970](https://github.com/IsmaelMartinez/teams-for-linux/issues/2970)) ([f79a179](https://github.com/IsmaelMartinez/teams-for-linux/commit/f79a17952f76ecfd3621c8d09254f261f4b1dc81))


### Maintenance

* **deps-dev:** bump @playwright/test in the minor-and-patch group ([#2977](https://github.com/IsmaelMartinez/teams-for-linux/issues/2977)) ([23e32d6](https://github.com/IsmaelMartinez/teams-for-linux/commit/23e32d6dc848233fe6182296c224e8c6e1f1e25a))
* **deps-dev:** bump electron from 42.9.3 to 43.7.0 ([#2975](https://github.com/IsmaelMartinez/teams-for-linux/issues/2975)) ([7657aa8](https://github.com/IsmaelMartinez/teams-for-linux/commit/7657aa8bf884aede24b3211e1f46277c29f9bd6a)), closes [#2927](https://github.com/IsmaelMartinez/teams-for-linux/issues/2927)
* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#2978](https://github.com/IsmaelMartinez/teams-for-linux/issues/2978)) ([9482841](https://github.com/IsmaelMartinez/teams-for-linux/commit/94828411ceec5f1986d65dd32d7c99ef355792a8))

### Thanks

Big thanks to @app/dependabot, @babs, @jorge-buggy, @jpenberthy for contributing to this release.

## [2.21.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.20.1...v2.21.0) (2026-09-11)


### Features

* **config:** add the ten remaining new nested namespaces and deprecate their flat names ([#2897](https://github.com/IsmaelMartinez/teams-for-linux/issues/2897)) ([b5ee296](https://github.com/IsmaelMartinez/teams-for-linux/commit/b5ee2966379dde72a73e8ca82911478bcfd2fc74))

## [2.20.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.20.0...v2.20.1) (2026-09-11)


### Bug Fixes

* **flatpak:** keep the background portal from deleting autostart entries ([#2937](https://github.com/IsmaelMartinez/teams-for-linux/issues/2937)) ([dec907b](https://github.com/IsmaelMartinez/teams-for-linux/commit/dec907bf27245be3db8c5e90a25eaa16bacdcb18))
* **network:** don't show blank page on network drop, and dont reload on network resume ([#2969](https://github.com/IsmaelMartinez/teams-for-linux/issues/2969)) ([3d91e25](https://github.com/IsmaelMartinez/teams-for-linux/commit/3d91e25441872076c4c170dcb69e99429ce06ae2))


### Performance

* **deeplink:** route deep links in page instead of reloading ([#2950](https://github.com/IsmaelMartinez/teams-for-linux/issues/2950)) ([543cacb](https://github.com/IsmaelMartinez/teams-for-linux/commit/543cacbc89db9c6b8ff52a62bb08ee5ff5c57cfe))


### Documentation

* **adr:** ADR-029 configuration schema as single source of truth ([#2956](https://github.com/IsmaelMartinez/teams-for-linux/issues/2956)) ([8672658](https://github.com/IsmaelMartinez/teams-for-linux/commit/86726585810e423ca86dc7b900768866ddd7a38a))
* **adr:** ADR-030 Graph API access via the Teams session token ([#2957](https://github.com/IsmaelMartinez/teams-for-linux/issues/2957)) ([92459a7](https://github.com/IsmaelMartinez/teams-for-linux/commit/92459a7ad62991caa6c096532b400d7014440659))
* **adr:** ADR-031 keep the ozone-platform x11 default on Wayland ([#2958](https://github.com/IsmaelMartinez/teams-for-linux/issues/2958)) ([b428cfc](https://github.com/IsmaelMartinez/teams-for-linux/commit/b428cfc31cb6fafd420574693d98b0301b3bf3c3))
* **adr:** fold the FIDO2 touch prompt research into ADR-021 ([#2952](https://github.com/IsmaelMartinez/teams-for-linux/issues/2952)) ([33935ce](https://github.com/IsmaelMartinez/teams-for-linux/commit/33935cedb71ad5c457fa9468b756237222594283))
* **adr:** update statuses for ADR-012, 014, 019, 020, 021, 022 and refresh the index ([#2955](https://github.com/IsmaelMartinez/teams-for-linux/issues/2955)) ([3cafab6](https://github.com/IsmaelMartinez/teams-for-linux/commit/3cafab687eccd1cdb7a62ac3f7ef9a213d9f8679))
* **mqtt:** retire the incoming-call plan now meeting-start detection has shipped ([#2954](https://github.com/IsmaelMartinez/teams-for-linux/issues/2954)) ([0a1e371](https://github.com/IsmaelMartinez/teams-for-linux/commit/0a1e371804506164bc9e80aaa5f0b276f5a7d6cc))
* **research:** retire the custom stickers external-sources research ([#2953](https://github.com/IsmaelMartinez/teams-for-linux/issues/2953)) ([3041599](https://github.com/IsmaelMartinez/teams-for-linux/commit/30415990cac213ace6b3a82b3a9aee5b91c57d03))


### CI/CD

* **stale:** exempt good first issue and help wanted issues from auto-close ([#2960](https://github.com/IsmaelMartinez/teams-for-linux/issues/2960)) ([a81841a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a81841aa0d6f90d05bfb472b5f102c35292262b7))


### Maintenance

* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2961](https://github.com/IsmaelMartinez/teams-for-linux/issues/2961)) ([c68dbc9](https://github.com/IsmaelMartinez/teams-for-linux/commit/c68dbc9f885c64c41153580222be992c36717765))
* **deps:** bump @swc/html from 1.15.43 to 1.16.2 in /docs-site ([#2965](https://github.com/IsmaelMartinez/teams-for-linux/issues/2965)) ([072558b](https://github.com/IsmaelMartinez/teams-for-linux/commit/072558b3f615dd4fbed489db3345fd0933e7bfe8))
* **deps:** bump colord from 2.9.3 to 2.10.0 in /docs-site ([#2966](https://github.com/IsmaelMartinez/teams-for-linux/issues/2966)) ([ce3af97](https://github.com/IsmaelMartinez/teams-for-linux/commit/ce3af97674f2d08f0b3976a9217090692beb1b22))
* **deps:** bump joi from 17.13.4 to 17.13.7 in /docs-site ([#2967](https://github.com/IsmaelMartinez/teams-for-linux/issues/2967)) ([b1105d3](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1105d3447bf27c10a0d2ec9bb42343100182933))
* **deps:** bump js-yaml from 4.3.1 to 4.3.2 in both lockfiles ([#2972](https://github.com/IsmaelMartinez/teams-for-linux/issues/2972)) ([7fc8fa4](https://github.com/IsmaelMartinez/teams-for-linux/commit/7fc8fa48aeb67848b99718ccb85a5c96e6e19208))
* **deps:** bump svgo from 3.3.4 to 3.3.5 in /docs-site ([#2968](https://github.com/IsmaelMartinez/teams-for-linux/issues/2968)) ([2d4cc77](https://github.com/IsmaelMartinez/teams-for-linux/commit/2d4cc77e719ccfdccdcbf728fc7a149f7600ac34))
* **deps:** update qs and fast-uri to clear six Dependabot alerts ([#2951](https://github.com/IsmaelMartinez/teams-for-linux/issues/2951)) ([339e13b](https://github.com/IsmaelMartinez/teams-for-linux/commit/339e13bf462d316c8d211d6b2dff9a938faca9c0))

### Thanks

Big thanks to @allmeta, @app/dependabot, @glima for contributing to this release.

## [2.20.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.19.0...v2.20.0) (2026-09-03)


### Features

* **ci:** open the Flathub beta bump PR automatically after a pre-release ([#2930](https://github.com/IsmaelMartinez/teams-for-linux/issues/2930)) ([b2029d5](https://github.com/IsmaelMartinez/teams-for-linux/commit/b2029d5c800e40cecf31efad1d3b62256c0f0d05)), closes [#2880](https://github.com/IsmaelMartinez/teams-for-linux/issues/2880)


### Bug Fixes

* **build:** macOS Build System & architecture ([#2900](https://github.com/IsmaelMartinez/teams-for-linux/issues/2900)) ([9bd0e3a](https://github.com/IsmaelMartinez/teams-for-linux/commit/9bd0e3afb1bc079e5e2d142f123193a04ddbb90d))
* **snap:** stop the desktop launcher aborting before Electron starts ([#2948](https://github.com/IsmaelMartinez/teams-for-linux/issues/2948)) ([a089fab](https://github.com/IsmaelMartinez/teams-for-linux/commit/a089fab590870dddd30496cd79489f86db90cabe))
* **webauthn:** allow extra login origins via auth.webauthn.extraOrigins ([#2945](https://github.com/IsmaelMartinez/teams-for-linux/issues/2945)) ([9056ea5](https://github.com/IsmaelMartinez/teams-for-linux/commit/9056ea5dc126f4295712cfd62d669e5d4612bb7a))


### Maintenance

* **deps-dev:** bump @humanfs/node from 0.16.7 to 0.16.8 ([#2941](https://github.com/IsmaelMartinez/teams-for-linux/issues/2941)) ([80fc759](https://github.com/IsmaelMartinez/teams-for-linux/commit/80fc75945db56f8652b03df1ca0ee928c84c496f))
* **deps-dev:** bump @xmldom/xmldom from 0.8.13 to 0.8.15 ([#2943](https://github.com/IsmaelMartinez/teams-for-linux/issues/2943)) ([2cc788f](https://github.com/IsmaelMartinez/teams-for-linux/commit/2cc788ffc2d4b0f5268ae262ba4a5a976c53bac5))
* **deps:** bump browserslist from 4.28.6 to 4.28.8 in /docs-site ([#2940](https://github.com/IsmaelMartinez/teams-for-linux/issues/2940)) ([26c9629](https://github.com/IsmaelMartinez/teams-for-linux/commit/26c9629f0c3bcaf345192c6415f9295a993e3b9f))
* **deps:** bump fast-uri from 3.1.5 to 3.1.7 ([#2942](https://github.com/IsmaelMartinez/teams-for-linux/issues/2942)) ([dc75562](https://github.com/IsmaelMartinez/teams-for-linux/commit/dc755622d761ca7c6678fe848ddfd67200826ce0))
* **deps:** bump github/codeql-action from 4.37.8 to 4.37.9 ([#2932](https://github.com/IsmaelMartinez/teams-for-linux/issues/2932)) ([c710b7b](https://github.com/IsmaelMartinez/teams-for-linux/commit/c710b7b3b03d27370c8c803fc0ec86086e8e6fba))

### Thanks

Big thanks to @app/dependabot, @iMonZ for contributing to this release.

## [2.19.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.18.1...v2.19.0) (2026-09-01)


### Features

* **config:** add toNestedConfigFile to migrate flat keys to nested ([#2914](https://github.com/IsmaelMartinez/teams-for-linux/issues/2914)) ([2e14be0](https://github.com/IsmaelMartinez/teams-for-linux/commit/2e14be024d186192b8181f637f4e24bfe6e1616d))
* **config:** offer the migrated config from the Settings menu ([#2915](https://github.com/IsmaelMartinez/teams-for-linux/issues/2915)) ([e5ac708](https://github.com/IsmaelMartinez/teams-for-linux/commit/e5ac7085551004e87f507f75e48afdf79bf49237))
* **multi-account:** sender→profile attribution map (ADR-020 Phase 2 foundation) ([#2865](https://github.com/IsmaelMartinez/teams-for-linux/issues/2865)) ([d750d6d](https://github.com/IsmaelMartinez/teams-for-linux/commit/d750d6d45e296b8001caa99ce8e957611e899599))


### Bug Fixes

* **auth:** keep msal cookie persistence on when a partial auth block omits it ([#2928](https://github.com/IsmaelMartinez/teams-for-linux/issues/2928)) ([2b4eece](https://github.com/IsmaelMartinez/teams-for-linux/commit/2b4eecef1c8f988c4f17563f8e0e2bcaf7ceba4b))
* **notifications:** relay notification clicks so Teams opens the sending chat ([#2903](https://github.com/IsmaelMartinez/teams-for-linux/issues/2903)) ([32097ad](https://github.com/IsmaelMartinez/teams-for-linux/commit/32097ad49afab7ab3d03cd281f0a487e04879940))
* **webauthn:** ask for a single security key touch ([#2889](https://github.com/IsmaelMartinez/teams-for-linux/issues/2889)) ([7291364](https://github.com/IsmaelMartinez/teams-for-linux/commit/729136435022115aa52193bb39d973b9e123cc1e)), closes [#2922](https://github.com/IsmaelMartinez/teams-for-linux/issues/2922)
* **webauthn:** resolve discoverable sign-ins via credential management ([#2917](https://github.com/IsmaelMartinez/teams-for-linux/issues/2917)) ([90102b4](https://github.com/IsmaelMartinez/teams-for-linux/commit/90102b44c61cdb0aa1ed3100125a7d6ec789fcdb))
* **webauthn:** survive the FIDO2 PIN landing on an exited child ([#2921](https://github.com/IsmaelMartinez/teams-for-linux/issues/2921)) ([f7f5199](https://github.com/IsmaelMartinez/teams-for-linux/commit/f7f5199ab87087c4a9db602a54ceb72bf347112b))


### Documentation

* correct stale ADR status and upstream claims, add multi-account roadmap entry ([#2923](https://github.com/IsmaelMartinez/teams-for-linux/issues/2923)) ([88e0144](https://github.com/IsmaelMartinez/teams-for-linux/commit/88e0144e9a422a5dd15385b94546efa652493402))


### Maintenance

* **deps:** bump google/osv-scanner-action/.github/workflows/osv-scanner-reusable.yml ([#2909](https://github.com/IsmaelMartinez/teams-for-linux/issues/2909)) ([ad7e611](https://github.com/IsmaelMartinez/teams-for-linux/commit/ad7e611940373839c0af321ee144763485f5928f))
* **deps:** bump the minor-and-patch group with 2 updates ([#2925](https://github.com/IsmaelMartinez/teams-for-linux/issues/2925)) ([70a460c](https://github.com/IsmaelMartinez/teams-for-linux/commit/70a460c498d4b0516498b03ef4a0f3160af15150))

### Thanks

Big thanks to @app/dependabot, @jpenberthy, @nikolainyegaard for contributing to this release.

## [2.18.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.18.0...v2.18.1) (2026-08-25)


### Bug Fixes

* **snap:** revert core22 -&gt; core24 migration ([#2758](https://github.com/IsmaelMartinez/teams-for-linux/issues/2758)) ([#2906](https://github.com/IsmaelMartinez/teams-for-linux/issues/2906)) ([1353ce1](https://github.com/IsmaelMartinez/teams-for-linux/commit/1353ce1916bfde30a2388766ad0591e6df1193f9))

## [2.18.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.17.1...v2.18.0) (2026-08-24)


### Features

* **menus:** add a menu option to choose a custom app icon ([#2895](https://github.com/IsmaelMartinez/teams-for-linux/issues/2895)) ([6c830a5](https://github.com/IsmaelMartinez/teams-for-linux/commit/6c830a5bd13a0417080fcb2c091c89474488cd7c))
* **webauthn:** show a prompt while waiting for a security key touch ([#2779](https://github.com/IsmaelMartinez/teams-for-linux/issues/2779)) ([4d52dc6](https://github.com/IsmaelMartinez/teams-for-linux/commit/4d52dc6da59806d151c20c2d3279eab3cbd541b6))


### Bug Fixes

* **packaging:** recommend fido2-tools in deb and rpm packages ([#2887](https://github.com/IsmaelMartinez/teams-for-linux/issues/2887)) ([00721f4](https://github.com/IsmaelMartinez/teams-for-linux/commit/00721f4814b08d16783c2d39990327aeaeaf7b1b))
* **webauthn:** give reconstructed authenticator responses their real prototypes ([#2890](https://github.com/IsmaelMartinez/teams-for-linux/issues/2890)) ([3119b05](https://github.com/IsmaelMartinez/teams-for-linux/commit/3119b05672aa350dc8b4b1ae310ac6e6e3cc68ab))
* **webauthn:** return PublicKeyCredential-compatible responses ([#2878](https://github.com/IsmaelMartinez/teams-for-linux/issues/2878)) ([d9dfbfb](https://github.com/IsmaelMartinez/teams-for-linux/commit/d9dfbfbaa3a4acef24605892368f3feac66c159a))


### Documentation

* **adr:** add ADR-028 to the docs sidebar ([#2884](https://github.com/IsmaelMartinez/teams-for-linux/issues/2884)) ([cfe4ce9](https://github.com/IsmaelMartinez/teams-for-linux/commit/cfe4ce992c32d3c114769015d6217ef418f78420)), closes [#2609](https://github.com/IsmaelMartinez/teams-for-linux/issues/2609)


### CI/CD

* **labels:** ignore maintainer replies and cover PRs in awaiting-feedback removal ([#2896](https://github.com/IsmaelMartinez/teams-for-linux/issues/2896)) ([adbc4be](https://github.com/IsmaelMartinez/teams-for-linux/commit/adbc4be3584dd736b47979a1b66a3edee641c458))


### Maintenance

* **deps:** bump the minor-and-patch group with 4 updates ([#2901](https://github.com/IsmaelMartinez/teams-for-linux/issues/2901)) ([2d99d35](https://github.com/IsmaelMartinez/teams-for-linux/commit/2d99d352c2315163a5da1f917be6dab00f54d1e7))

### Thanks

Big thanks to @app/dependabot, @divslinger, @nikolainyegaard, @pelazas for contributing to this release.

## [2.17.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.17.0...v2.17.1) (2026-08-20)


### Documentation

* add missing commands and CI gotchas to CLAUDE.md ([#2882](https://github.com/IsmaelMartinez/teams-for-linux/issues/2882)) ([c61f0d0](https://github.com/IsmaelMartinez/teams-for-linux/commit/c61f0d007fcae725af2e2ddb95c6d0003bb64c13))
* **adr:** add ADR 028 rejecting OTC pre-fill on third-party IdPs ([#2881](https://github.com/IsmaelMartinez/teams-for-linux/issues/2881)) ([d639b42](https://github.com/IsmaelMartinez/teams-for-linux/commit/d639b42ac6c00b93cec0274f69b71d49f5627ca9)), closes [#2869](https://github.com/IsmaelMartinez/teams-for-linux/issues/2869)


### Maintenance

* **snap:** migrate base core22 -&gt; core24 via the snapcraft config key ([#2758](https://github.com/IsmaelMartinez/teams-for-linux/issues/2758)) ([e6b8d2e](https://github.com/IsmaelMartinez/teams-for-linux/commit/e6b8d2ed320afe743ad09b01244dc5e1578edbb4))

## [2.17.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.16.0...v2.17.0) (2026-08-19)


### Features

* **config:** add shortcuts and storage namespaces, deprecate their flat names ([#2859](https://github.com/IsmaelMartinez/teams-for-linux/issues/2859)) ([15e1b7f](https://github.com/IsmaelMartinez/teams-for-linux/commit/15e1b7f4cc05235b3cecc8c5d846b34307a36a98))
* **linux:** background portal integration for Flatpak ([#2815](https://github.com/IsmaelMartinez/teams-for-linux/issues/2815)) ([#2826](https://github.com/IsmaelMartinez/teams-for-linux/issues/2826)) ([fe6d1df](https://github.com/IsmaelMartinez/teams-for-linux/commit/fe6d1df53923f144a0b2388a7a6b05764751b20e))


### Bug Fixes

* **ci:** install elfutils for the flatpak smoke build ([#2856](https://github.com/IsmaelMartinez/teams-for-linux/issues/2856)) ([e2e125c](https://github.com/IsmaelMartinez/teams-for-linux/commit/e2e125cb3e8326173218c7225484f6f797f07234))
* **mainAppWindow:** clear every profile partition on startup ([#2868](https://github.com/IsmaelMartinez/teams-for-linux/issues/2868)) ([ba6e029](https://github.com/IsmaelMartinez/teams-for-linux/commit/ba6e029bebe204d34a9a93f91657534cc0164070))
* **menus:** clear every profile partition on Quit (Clear Storage) ([#2864](https://github.com/IsmaelMartinez/teams-for-linux/issues/2864)) ([689c140](https://github.com/IsmaelMartinez/teams-for-linux/commit/689c14026ef445a679af3f21cfda51f5e6a92e3a))
* **menus:** honour clearStorageData when quitting with clear storage ([#2861](https://github.com/IsmaelMartinez/teams-for-linux/issues/2861)) ([210e331](https://github.com/IsmaelMartinez/teams-for-linux/commit/210e331ca2e7298de27457825498f51b0ee563af))
* **network:** treat ERR_TIMED_OUT as recoverable so the retry loop survives ([#2876](https://github.com/IsmaelMartinez/teams-for-linux/issues/2876)) ([21a8ed2](https://github.com/IsmaelMartinez/teams-for-linux/commit/21a8ed297183195a4f01ecbd16427c2e2af827a6)), closes [#2875](https://github.com/IsmaelMartinez/teams-for-linux/issues/2875)
* **screen-sharing:** pass picker source directly to avoid Wayland ID mismatch ([#2755](https://github.com/IsmaelMartinez/teams-for-linux/issues/2755)) ([82d2950](https://github.com/IsmaelMartinez/teams-for-linux/commit/82d295022cff2089281118da1a218d33fd3072e9))


### Performance

* bound timestamp polling, cache tray base icon, parallelise cache scans ([#2837](https://github.com/IsmaelMartinez/teams-for-linux/issues/2837)) ([d623daf](https://github.com/IsmaelMartinez/teams-for-linux/commit/d623dafadc008a7c257424664c5c5af120769091))


### Code Improvements

* **config:** aggregate deprecation warnings into one message ([#2858](https://github.com/IsmaelMartinez/teams-for-linux/issues/2858)) ([3992d37](https://github.com/IsmaelMartinez/teams-for-linux/commit/3992d37f5e61d3ab5415b7274a3eadda0ca328c4))


### Documentation

* **idle:** document driving the idle state file on Wayland ([#2873](https://github.com/IsmaelMartinez/teams-for-linux/issues/2873)) ([d57d352](https://github.com/IsmaelMartinez/teams-for-linux/commit/d57d352ce5f31eb21e36c27450e6fc431ce07acd)), closes [#2851](https://github.com/IsmaelMartinez/teams-for-linux/issues/2851)
* update ADR-026 and roadmap for merged portal and perf work ([#2857](https://github.com/IsmaelMartinez/teams-for-linux/issues/2857)) ([a9704bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/a9704bf2ae5918cc0e254622f00c2c25a7938ac9))

## [2.16.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.15.0...v2.16.0) (2026-08-14)


### Features

* **multi-account:** pin profiles + Ctrl+Alt+1…5 switch shortcuts (ADR-020 Phase 1c.2) ([#2787](https://github.com/IsmaelMartinez/teams-for-linux/issues/2787)) ([08f1db6](https://github.com/IsmaelMartinez/teams-for-linux/commit/08f1db68ac9cb2c9b291659ec1fa4e9916b4cef4))


### Bug Fixes

* **auth:** default keepMsalCacheEncryptionCookie to on ([#2850](https://github.com/IsmaelMartinez/teams-for-linux/issues/2850)) ([cc007bf](https://github.com/IsmaelMartinez/teams-for-linux/commit/cc007bf1548547953f3b85131a6f8f340c519716))
* **deps:** bump nanoid in docs-site lockfile to clear advisory [#211](https://github.com/IsmaelMartinez/teams-for-linux/issues/211) ([#2827](https://github.com/IsmaelMartinez/teams-for-linux/issues/2827)) ([f3f5a97](https://github.com/IsmaelMartinez/teams-for-linux/commit/f3f5a971665fdd5e5ee0b0347a45670cb7c2dafb))
* **deps:** refresh docs-site lockfile to clear http-proxy-middleware advisory ([#2823](https://github.com/IsmaelMartinez/teams-for-linux/issues/2823)) ([4c2785f](https://github.com/IsmaelMartinez/teams-for-linux/commit/4c2785fdc14981e8d13822c872068f22eb4f509c))
* **logging:** remove [#2587](https://github.com/IsmaelMartinez/teams-for-linux/issues/2587) debug instrumentation that shipped in 2.15.0 ([#2814](https://github.com/IsmaelMartinez/teams-for-linux/issues/2814)) ([0af4c07](https://github.com/IsmaelMartinez/teams-for-linux/commit/0af4c0704d4ff9ee6ec44ac1698c0c2ac9ae9ed3))
* **logging:** stop logging notification text and page DOM ([#2819](https://github.com/IsmaelMartinez/teams-for-linux/issues/2819)) ([2157c4f](https://github.com/IsmaelMartinez/teams-for-linux/commit/2157c4fdca715789be7b504c4a9f5a49438c9f20))
* **menus:** limit hidden-menubar accelerators to profile switching ([#2821](https://github.com/IsmaelMartinez/teams-for-linux/issues/2821)) ([#2824](https://github.com/IsmaelMartinez/teams-for-linux/issues/2824)) ([2a5be99](https://github.com/IsmaelMartinez/teams-for-linux/commit/2a5be994b712ce07860be99a0de84c15ca1eeeb5))
* **network:** bound the connectivity sweep so a hung probe cannot stall startup ([#2816](https://github.com/IsmaelMartinez/teams-for-linux/issues/2816)) ([ace3bb7](https://github.com/IsmaelMartinez/teams-for-linux/commit/ace3bb75dd1b98f6c0173d7142cea6954fec34f7))
* **notifications:** load sender avatars for electron notifications ([#2809](https://github.com/IsmaelMartinez/teams-for-linux/issues/2809)) ([936ffde](https://github.com/IsmaelMartinez/teams-for-linux/commit/936ffde803b65e8aa7900e68bedcbae1ee1ca4cb))
* **webauthn:** sign the iframe's own origin for relayed ceremonies ([#2828](https://github.com/IsmaelMartinez/teams-for-linux/issues/2828)) ([#2829](https://github.com/IsmaelMartinez/teams-for-linux/issues/2829)) ([e9db7b2](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9db7b2f9cc2dd2430d6f47c56370ba3cf2ae9e8))


### Documentation

* **adr:** ADR-025 config option naming convention ([#2836](https://github.com/IsmaelMartinez/teams-for-linux/issues/2836)) ([dcafe0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/dcafe0a91e87e6379f3075713301fc2791fce441))
* **adr:** ADR-026 performance audit outcomes ([#2838](https://github.com/IsmaelMartinez/teams-for-linux/issues/2838)) ([7689e1d](https://github.com/IsmaelMartinez/teams-for-linux/commit/7689e1d5ae4ced8057cf92e8d2e7cfbc0bd5676e))
* **adr:** leave the rename mechanism undecided in ADR-025 ([#2843](https://github.com/IsmaelMartinez/teams-for-linux/issues/2843)) ([9c3fb70](https://github.com/IsmaelMartinez/teams-for-linux/commit/9c3fb7010b814d57584acf4cd33b04b6caa955ad))


### CI/CD

* **docs:** bound the docs build with timeout-minutes ([#2852](https://github.com/IsmaelMartinez/teams-for-linux/issues/2852)) ([d6d4cb9](https://github.com/IsmaelMartinez/teams-for-linux/commit/d6d4cb9938d6e2fec1977fc328f1f470e5bd86c9))
* **flatpak:** smoke build on release tags, document the beta remote ([#2853](https://github.com/IsmaelMartinez/teams-for-linux/issues/2853)) ([ed9a1da](https://github.com/IsmaelMartinez/teams-for-linux/commit/ed9a1da9a763a04f05fb17d5dcb9d7a87131c255))


### Maintenance

* add osv-scanner configuration ([#2846](https://github.com/IsmaelMartinez/teams-for-linux/issues/2846)) ([a314095](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3140958267d89e454d2986e0e9069028af430d8))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2820](https://github.com/IsmaelMartinez/teams-for-linux/issues/2820)) ([a00ba0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a00ba0a0aad8173706af3819c957a10c5b286a57))
* **deps:** bump brace-expansion from 5.0.8 to 5.0.9 in /docs-site ([#2802](https://github.com/IsmaelMartinez/teams-for-linux/issues/2802)) ([3d443af](https://github.com/IsmaelMartinez/teams-for-linux/commit/3d443af4a531df03040701248ba8f771730d5683))
* **deps:** bump dompurify from 3.4.12 to 3.4.13 in /docs-site ([#2805](https://github.com/IsmaelMartinez/teams-for-linux/issues/2805)) ([690e820](https://github.com/IsmaelMartinez/teams-for-linux/commit/690e820f4078db636ff0124ce8d3ac301e7cd4fc))
* **deps:** bump fast-uri from 3.1.4 to 3.1.5 ([#2800](https://github.com/IsmaelMartinez/teams-for-linux/issues/2800)) ([55708f5](https://github.com/IsmaelMartinez/teams-for-linux/commit/55708f54fd1c72f7f59102643c5c31440734639f))
* **deps:** bump fast-uri from 3.1.4 to 3.1.5 in /docs-site ([#2804](https://github.com/IsmaelMartinez/teams-for-linux/issues/2804)) ([46a25e9](https://github.com/IsmaelMartinez/teams-for-linux/commit/46a25e9368b983c3c39e030345a9706c04e6ab0e))
* **deps:** bump js-yaml from 4.3.0 to 4.3.1 ([#2808](https://github.com/IsmaelMartinez/teams-for-linux/issues/2808)) ([be4ee33](https://github.com/IsmaelMartinez/teams-for-linux/commit/be4ee33bf87065b53756236742d201ef748c669b))
* **deps:** bump js-yaml from 4.3.0 to 4.3.1 in /docs-site ([#2807](https://github.com/IsmaelMartinez/teams-for-linux/issues/2807)) ([8466a9f](https://github.com/IsmaelMartinez/teams-for-linux/commit/8466a9f939bc64a59e3a82b2907e880149cb8337))
* **deps:** bump mermaid from 11.15.0 to 11.16.1 in /docs-site ([#2806](https://github.com/IsmaelMartinez/teams-for-linux/issues/2806)) ([a5446b5](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5446b58ee755251fca0aa2c4a08e701e0144bd9))
* **deps:** bump undici from 7.28.0 to 7.29.0 ([#2799](https://github.com/IsmaelMartinez/teams-for-linux/issues/2799)) ([1cea4dd](https://github.com/IsmaelMartinez/teams-for-linux/commit/1cea4ddb116f435268c0596d64816fb4984b89f1))
* **deps:** bump undici from 7.28.0 to 7.29.0 in /docs-site ([#2801](https://github.com/IsmaelMartinez/teams-for-linux/issues/2801)) ([e271012](https://github.com/IsmaelMartinez/teams-for-linux/commit/e27101263499c014493ae606f4916989e2d5b7fb))
* **deps:** refresh brace-expansion in the lockfile ([#2847](https://github.com/IsmaelMartinez/teams-for-linux/issues/2847)) ([fe70fb9](https://github.com/IsmaelMartinez/teams-for-linux/commit/fe70fb99e6eddb3bbd5f460da9eb0468d5cbc2e9))
* **sonar:** clear docker and String.raw findings ([#2818](https://github.com/IsmaelMartinez/teams-for-linux/issues/2818)) ([#2825](https://github.com/IsmaelMartinez/teams-for-linux/issues/2825)) ([b82434b](https://github.com/IsmaelMartinez/teams-for-linux/commit/b82434b01a0118fae2bf901d44495ef11b85151d))
* **sonar:** clear the code-smell tail ([#2813](https://github.com/IsmaelMartinez/teams-for-linux/issues/2813)) ([894dc4e](https://github.com/IsmaelMartinez/teams-for-linux/commit/894dc4e4c556698bae8d3321f1b9b8e885227197))

### Thanks

Big thanks to @app/dependabot, @app/repo-butler-app, @jochimvd, @jpenberthy for contributing to this release.

## [2.15.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.14.1...v2.15.0) (2026-08-07)


### Features

* **auth:** pre-fill Microsoft web sign-in credentials ([#2761](https://github.com/IsmaelMartinez/teams-for-linux/issues/2761)) ([#2798](https://github.com/IsmaelMartinez/teams-for-linux/issues/2798)) ([c7c0b0a](https://github.com/IsmaelMartinez/teams-for-linux/commit/c7c0b0a5076053a8390c17d8ff213566995427d2))
* **mqtt:** meeting-started detection first pass ([#2587](https://github.com/IsmaelMartinez/teams-for-linux/issues/2587)) ([#2757](https://github.com/IsmaelMartinez/teams-for-linux/issues/2757)) ([a0b9d72](https://github.com/IsmaelMartinez/teams-for-linux/commit/a0b9d72090b2c4b18165c17108adc77b4c2c1c2b))
* **webauthn:** log timeout, phase timings and page aborts ([#2785](https://github.com/IsmaelMartinez/teams-for-linux/issues/2785)) ([c82cd33](https://github.com/IsmaelMartinez/teams-for-linux/commit/c82cd33df6d8f8cb94e21a309a515735f045a60e))


### Bug Fixes

* **auth:** Keep msal.cache.encryption cookie on restart ([#2780](https://github.com/IsmaelMartinez/teams-for-linux/issues/2780)) ([12ea841](https://github.com/IsmaelMartinez/teams-for-linux/commit/12ea841fdb13c7b51431ffc953d6f02f2056f451))
* **certificate:** apply customCACertsFingerprints to every TLS verification ([#2778](https://github.com/IsmaelMartinez/teams-for-linux/issues/2778)) ([0248b63](https://github.com/IsmaelMartinez/teams-for-linux/commit/0248b63c6c8f3e4a39b2ef444992482030a4a559))
* **paste:** restore File.path on pasted files so Teams uploads accept them ([#2790](https://github.com/IsmaelMartinez/teams-for-linux/issues/2790)) ([fcc3191](https://github.com/IsmaelMartinez/teams-for-linux/commit/fcc31915cbf13b8f2d626819859ac8f4f2ed9cc8))
* resolve SonarCloud bug and vulnerability findings ([#2766](https://github.com/IsmaelMartinez/teams-for-linux/issues/2766)) ([25009f6](https://github.com/IsmaelMartinez/teams-for-linux/commit/25009f6445b515964eb78434cfcfdabf777ea1cd))
* **sonar:** exclude declarative config schema from duplication checks ([#2793](https://github.com/IsmaelMartinez/teams-for-linux/issues/2793)) ([e54c9d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/e54c9d474504e60799f720fd4c5cd517df527c65))
* **ui:** point dialog placeholders at teams.cloud.microsoft ([#2797](https://github.com/IsmaelMartinez/teams-for-linux/issues/2797)) ([a6843d3](https://github.com/IsmaelMartinez/teams-for-linux/commit/a6843d3e0324a38afd5dcc0bee7036bbace62f3a))


### Documentation

* **certificate:** document NSS trust store for TLS-inspecting proxies ([#2776](https://github.com/IsmaelMartinez/teams-for-linux/issues/2776)) ([b1e7e67](https://github.com/IsmaelMartinez/teams-for-linux/commit/b1e7e67ef73d55b77cedab11b55945fa5f353b31))
* research documentation cleanup ([#2769](https://github.com/IsmaelMartinez/teams-for-linux/issues/2769)) ([688695c](https://github.com/IsmaelMartinez/teams-for-linux/commit/688695c0d4ebffa93c5f5b045bb7ddb35d1d7d88))


### Maintenance

* **deps:** bump @easyops-cn/docusaurus-search-local ([#2784](https://github.com/IsmaelMartinez/teams-for-linux/issues/2784)) ([58eafc2](https://github.com/IsmaelMartinez/teams-for-linux/commit/58eafc20f400bab84125b025037aa1955f9c20f2))
* **deps:** bump actions/checkout from 7.0.0 to 7.0.1 ([#2773](https://github.com/IsmaelMartinez/teams-for-linux/issues/2773)) ([3c9133c](https://github.com/IsmaelMartinez/teams-for-linux/commit/3c9133cf07e75298d40eb327194609150a3c4a1c))
* **deps:** bump actions/setup-node from 6.4.0 to 7.0.0 ([#2772](https://github.com/IsmaelMartinez/teams-for-linux/issues/2772)) ([df25ab1](https://github.com/IsmaelMartinez/teams-for-linux/commit/df25ab12fe57f277c9ead94989cf8b9e7f1f397b))
* **deps:** bump actions/stale from 9 to 11 ([#2771](https://github.com/IsmaelMartinez/teams-for-linux/issues/2771)) ([be1eb71](https://github.com/IsmaelMartinez/teams-for-linux/commit/be1eb71a5d07c1c711c6306e9b26f7465c037beb))
* **deps:** bump github/codeql-action from 3 to 4.37.3 ([#2774](https://github.com/IsmaelMartinez/teams-for-linux/issues/2774)) ([c8644f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/c8644f394833f44d1dc2b675f79289279a0f34a8))
* **deps:** bump ip-address from 10.2.0 to 10.4.0 ([#2788](https://github.com/IsmaelMartinez/teams-for-linux/issues/2788)) ([457b198](https://github.com/IsmaelMartinez/teams-for-linux/commit/457b198362b2d7f5b57d01b2571efab47299acef))
* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#2765](https://github.com/IsmaelMartinez/teams-for-linux/issues/2765)) ([f748ecd](https://github.com/IsmaelMartinez/teams-for-linux/commit/f748ecda96c00b1a0d948ffeafd928ef237ae0fb))
* **deps:** bump the minor-and-patch group with 3 updates ([#2783](https://github.com/IsmaelMartinez/teams-for-linux/issues/2783)) ([2f619d4](https://github.com/IsmaelMartinez/teams-for-linux/commit/2f619d4b464df67b1fc01a583eea5e74906a56d6))
* **deps:** bump the minor-and-patch group with 6 updates ([#2764](https://github.com/IsmaelMartinez/teams-for-linux/issues/2764)) ([72f2196](https://github.com/IsmaelMartinez/teams-for-linux/commit/72f2196c7907acb5d8c8e38b3ef112b47455ae37))

### Thanks

Big thanks to @13pass, @app/dependabot, @FriedrichVoelker, @gj241 for contributing to this release.

## [2.14.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.14.0...v2.14.1) (2026-07-27)


### Bug Fixes

* **ci:** bump electron-builder 26.15.3 -&gt; 26.15.7 to fix DOA snap builds ([#2756](https://github.com/IsmaelMartinez/teams-for-linux/issues/2756)) ([cc5bce1](https://github.com/IsmaelMartinez/teams-for-linux/commit/cc5bce1260d6e6ac96da2072ba01d385b8c9d227))
* **idle:** stop hard-exiting on SIGINT/SIGTERM so shutdown flushes storage ([#2743](https://github.com/IsmaelMartinez/teams-for-linux/issues/2743)) ([ab7f46c](https://github.com/IsmaelMartinez/teams-for-linux/commit/ab7f46c7eef36477364ea8362cf813ea094812f6))

## [2.14.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.13.0...v2.14.0) (2026-07-25)


### Features

* **clientCertificate:** add Linux smartcard PIN dialog and secure prompt ([#2659](https://github.com/IsmaelMartinez/teams-for-linux/issues/2659)) ([509ffbd](https://github.com/IsmaelMartinez/teams-for-linux/commit/509ffbd12a315809981572f3f3c82c425cb7ea8e))
* **multi-account:** bottom-left profile switcher pill (ADR-020 Phase 1c.2) ([#2661](https://github.com/IsmaelMartinez/teams-for-linux/issues/2661)) ([1cd8f9b](https://github.com/IsmaelMartinez/teams-for-linux/commit/1cd8f9b12c076e7384823eecb1ab20e5e157d423))


### Bug Fixes

* **frameless:** update no-drag selectors for Teams top-bar restructure ([#2704](https://github.com/IsmaelMartinez/teams-for-linux/issues/2704)) ([b00b633](https://github.com/IsmaelMartinez/teams-for-linux/commit/b00b6336b038cc011beb8335d8e1295d58cbf553))
* **theme:** revert followSystemTheme default to false ([#2732](https://github.com/IsmaelMartinez/teams-for-linux/issues/2732)) ([ea4999e](https://github.com/IsmaelMartinez/teams-for-linux/commit/ea4999e477d0de39f24f030e972d19fce60f18ae))


### Documentation

* add privacy and data protection statement ([#2742](https://github.com/IsmaelMartinez/teams-for-linux/issues/2742)) ([189a26d](https://github.com/IsmaelMartinez/teams-for-linux/commit/189a26ddcfa317e150f7069bbb07b21465ff0ba8)), closes [#2741](https://github.com/IsmaelMartinez/teams-for-linux/issues/2741)
* **roadmap:** record smartcard PIN dialog under awaiting user feedback ([#2739](https://github.com/IsmaelMartinez/teams-for-linux/issues/2739)) ([8fc2223](https://github.com/IsmaelMartinez/teams-for-linux/commit/8fc2223c10e2f970f7118dc1fab2fcdaf75cdec9))


### CI/CD

* **release-please:** flag draft releases in the created-release comment ([#2700](https://github.com/IsmaelMartinez/teams-for-linux/issues/2700)) ([d0bd972](https://github.com/IsmaelMartinez/teams-for-linux/commit/d0bd9723cf3ff2f8cb4ae4d140a1bfba91266129))


### Maintenance

* **deps-dev:** bump electron from 42.5.1 to 42.7.0 ([#2740](https://github.com/IsmaelMartinez/teams-for-linux/issues/2740)) ([9f4ce43](https://github.com/IsmaelMartinez/teams-for-linux/commit/9f4ce43911223ba05a3a52b496d1245c2d2af6ba))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2709](https://github.com/IsmaelMartinez/teams-for-linux/issues/2709)) ([57f7f21](https://github.com/IsmaelMartinez/teams-for-linux/commit/57f7f21bce50e111d0d43e9ea4a58905b3b86f5e))
* **deps-dev:** bump typescript from 6.0.3 to 7.0.2 in /docs-site ([#2727](https://github.com/IsmaelMartinez/teams-for-linux/issues/2727)) ([b0a9fc5](https://github.com/IsmaelMartinez/teams-for-linux/commit/b0a9fc5983f6469c2d945d00dc09567f9d7a5c62))
* **deps:** bump body-parser from 1.20.5 to 1.20.6 in /docs-site ([#2735](https://github.com/IsmaelMartinez/teams-for-linux/issues/2735)) ([3a23323](https://github.com/IsmaelMartinez/teams-for-linux/commit/3a23323bc8c809ab9efbbf856b090a3b25a160b2))
* **deps:** bump brace-expansion from 5.0.6 to 5.0.7 in /docs-site ([#2733](https://github.com/IsmaelMartinez/teams-for-linux/issues/2733)) ([6ecc9f0](https://github.com/IsmaelMartinez/teams-for-linux/commit/6ecc9f0ae82602319a5fab4a61fa4b90fb113c03))
* **deps:** bump fast-uri and svgo in root and docs-site lockfiles ([#2748](https://github.com/IsmaelMartinez/teams-for-linux/issues/2748)) ([d32b97e](https://github.com/IsmaelMartinez/teams-for-linux/commit/d32b97e0596b74b3fab76dfb797619e2db9706f6))
* **deps:** bump js-yaml from 3.14.2 to 3.15.0 in /docs-site ([#2725](https://github.com/IsmaelMartinez/teams-for-linux/issues/2725)) ([160569d](https://github.com/IsmaelMartinez/teams-for-linux/commit/160569d0ed1d1ee7e63004462d40e910c80c0346))
* **deps:** bump shell-quote from 1.8.4 to 1.10.0 in /docs-site ([#2736](https://github.com/IsmaelMartinez/teams-for-linux/issues/2736)) ([cd7babe](https://github.com/IsmaelMartinez/teams-for-linux/commit/cd7babedb4fdb05831c8b2e0cc881704d775b61f))
* **deps:** bump the minor-and-patch group across 1 directory with 7 updates ([#2726](https://github.com/IsmaelMartinez/teams-for-linux/issues/2726)) ([96e7c10](https://github.com/IsmaelMartinez/teams-for-linux/commit/96e7c10a0235e1d46b42dd3dbcfec73f57b2d382))
* **deps:** bump the minor-and-patch group with 2 updates ([#2716](https://github.com/IsmaelMartinez/teams-for-linux/issues/2716)) ([f9f2407](https://github.com/IsmaelMartinez/teams-for-linux/commit/f9f240742ee1e7aa231605c2340dacdaad5d2d86))
* **deps:** bump the minor-and-patch group with 2 updates ([#2723](https://github.com/IsmaelMartinez/teams-for-linux/issues/2723)) ([85fcb9c](https://github.com/IsmaelMartinez/teams-for-linux/commit/85fcb9c423f93b3a98947b93d0c2efa221f3d3da))
* **deps:** bump webpack-dev-server from 5.2.5 to 5.2.6 in /docs-site ([#2734](https://github.com/IsmaelMartinez/teams-for-linux/issues/2734)) ([f48f49a](https://github.com/IsmaelMartinez/teams-for-linux/commit/f48f49a3ac78c614839e3d2f75fabdf66074da03))
* **deps:** bump websocket-driver from 0.7.4 to 0.7.5 in /docs-site ([#2729](https://github.com/IsmaelMartinez/teams-for-linux/issues/2729)) ([9ab02f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/9ab02f34d2874444185c51dac6062e0caf02b452))
* remove redundant code comments that restate the code ([#2728](https://github.com/IsmaelMartinez/teams-for-linux/issues/2728)) ([58b3098](https://github.com/IsmaelMartinez/teams-for-linux/commit/58b30985145de9f27ef62a7f85bd1dc0067195fe))

### Thanks

Big thanks to @app/dependabot, @jayenashar, @jpenberthy for contributing to this release.

## [2.13.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.12.0...v2.13.0) (2026-06-25)


### Features

* **macos:** Dock presence overlay and Apple Silicon performance switches ([#2653](https://github.com/IsmaelMartinez/teams-for-linux/issues/2653)) ([9b8b8ab](https://github.com/IsmaelMartinez/teams-for-linux/commit/9b8b8ab78b19fefa86a4e2561162dd8e1f45e1aa))
* **media:** add media.microphone.ignoreSystemMute to decouple Teams mute from OS mic mute ([#2695](https://github.com/IsmaelMartinez/teams-for-linux/issues/2695)) ([e4e3fad](https://github.com/IsmaelMartinez/teams-for-linux/commit/e4e3fadb592c5f210b5ff004c3c91d9d50ef2a2b))
* **notifications:** add electron.clickAction config for window restore ([#2660](https://github.com/IsmaelMartinez/teams-for-linux/issues/2660)) ([6a41a09](https://github.com/IsmaelMartinez/teams-for-linux/commit/6a41a09aedbe5f6bdcb4a46dd9474d9227c8a804))


### Bug Fixes

* **auth:** forward pre-login-noise auth signals to reauth recovery ([#2688](https://github.com/IsmaelMartinez/teams-for-linux/issues/2688)) ([b62c6d7](https://github.com/IsmaelMartinez/teams-for-linux/commit/b62c6d7cb1dd5116e68c74d1b13ef938d7865a71))
* **ci:** pin electron-builder to 26.8.1 to restore Windows exe build ([#2697](https://github.com/IsmaelMartinez/teams-for-linux/issues/2697)) ([048b2af](https://github.com/IsmaelMartinez/teams-for-linux/commit/048b2af9587fd0b0f8fcb34385a8535b3e6ad1b1))
* **drag-drop:** restore File.path on dropped files for Teams uploads ([#2679](https://github.com/IsmaelMartinez/teams-for-linux/issues/2679)) ([2d6c99c](https://github.com/IsmaelMartinez/teams-for-linux/commit/2d6c99c415cac38d5cf0dc9c3eb937a3eca156cf))
* **snap:** pin electron-builder to 26.14.0 to restore snap launch ([#2686](https://github.com/IsmaelMartinez/teams-for-linux/issues/2686)) ([b87de0b](https://github.com/IsmaelMartinez/teams-for-linux/commit/b87de0b195896e4dc8712b39ac99bef15112f7e0))


### Documentation

* **troubleshooting:** add Ubuntu Unity system-tray workaround ([#2680](https://github.com/IsmaelMartinez/teams-for-linux/issues/2680)) ([#2693](https://github.com/IsmaelMartinez/teams-for-linux/issues/2693)) ([bceb5ae](https://github.com/IsmaelMartinez/teams-for-linux/commit/bceb5aecacc051849f5b84d5eba00401a29e0970))


### CI/CD

* **snap:** pin snapcraft to 8.x in release workflow ([#2696](https://github.com/IsmaelMartinez/teams-for-linux/issues/2696)) ([f8b577d](https://github.com/IsmaelMartinez/teams-for-linux/commit/f8b577d5ff8bef7c68fce44cbf15c312936e79fc))


### Maintenance

* **deps-dev:** bump electron in the minor-and-patch group ([#2685](https://github.com/IsmaelMartinez/teams-for-linux/issues/2685)) ([2ffeb67](https://github.com/IsmaelMartinez/teams-for-linux/commit/2ffeb675602c7c0df308cbf8e4d0bf3801c4ee61))
* **deps-dev:** bump the minor-and-patch group with 3 updates ([#2690](https://github.com/IsmaelMartinez/teams-for-linux/issues/2690)) ([0f37503](https://github.com/IsmaelMartinez/teams-for-linux/commit/0f3750334f5e74d5275418bb903ec69e1e0911b7))
* **deps:** bump actions/checkout from 4 to 7 ([#2689](https://github.com/IsmaelMartinez/teams-for-linux/issues/2689)) ([1c3d5e9](https://github.com/IsmaelMartinez/teams-for-linux/commit/1c3d5e96a59fee09ba2e0c36172d1fa9d2d31858))

### Thanks

Big thanks to @app/dependabot, @jayenashar, @kedzierp for contributing to this release.

## [2.12.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.11.1...v2.12.0) (2026-06-19)


### Features

* **config:** generate config docs + schema from a single source ([#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) Phase 1) ([#2604](https://github.com/IsmaelMartinez/teams-for-linux/issues/2604)) ([f56d1c6](https://github.com/IsmaelMartinez/teams-for-linux/commit/f56d1c67230b7173f0d4f3b0a070ec183bf47748))
* **docs:** interactive config explorer ([#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) Phase 2) ([#2606](https://github.com/IsmaelMartinez/teams-for-linux/issues/2606)) ([a68875a](https://github.com/IsmaelMartinez/teams-for-linux/commit/a68875a3145b038125494b3a0421e364f7084e0d))
* **download:** save options, policy-block notification, device-switch guard ([#2652](https://github.com/IsmaelMartinez/teams-for-linux/issues/2652)) ([9ebd4ba](https://github.com/IsmaelMartinez/teams-for-linux/commit/9ebd4ba172e3158abdae723c2663dc99ca292e43))
* **mqtt:** add configurable media topic names and mute/unmute commands ([#2608](https://github.com/IsmaelMartinez/teams-for-linux/issues/2608)) ([777d5f4](https://github.com/IsmaelMartinez/teams-for-linux/commit/777d5f4850e16ee846a464b67d585a176057ae31))
* **window:** add minimizeOnClose option ([#2623](https://github.com/IsmaelMartinez/teams-for-linux/issues/2623)) ([70efed0](https://github.com/IsmaelMartinez/teams-for-linux/commit/70efed0f3d440fedf56d2cb12d887945f46ea7d8))


### Bug Fixes

* **auth:** don't divert main-frame navigations through about:blank handler ([#2605](https://github.com/IsmaelMartinez/teams-for-linux/issues/2605)) ([0853c9d](https://github.com/IsmaelMartinez/teams-for-linux/commit/0853c9d80ca875b83ec2582968a9d22b0362583f)), closes [#2591](https://github.com/IsmaelMartinez/teams-for-linux/issues/2591)
* **auth:** gate in-app reauth recovery behind reauthRecovery.enabled ([#2633](https://github.com/IsmaelMartinez/teams-for-linux/issues/2633)) ([55b185e](https://github.com/IsmaelMartinez/teams-for-linux/commit/55b185e6375d486049592fd63656949773a64789))
* **auth:** gate worker UPR recovery behind reauthRecovery opt-in ([#2629](https://github.com/IsmaelMartinez/teams-for-linux/issues/2629)) ([9fd1873](https://github.com/IsmaelMartinez/teams-for-linux/commit/9fd187369abccbef8c27b5e171eb3c0454520a7d))
* **auth:** intercept login popups to trigger in-app recovery ([#2622](https://github.com/IsmaelMartinez/teams-for-linux/issues/2622)) ([598f9a6](https://github.com/IsmaelMartinez/teams-for-linux/commit/598f9a6cb8bd6c40697c5dafd34b174d0a5a4fc0))
* **ci:** extract Electron binary with system unzip (e2e) ([#2594](https://github.com/IsmaelMartinez/teams-for-linux/issues/2594)) ([a431a2d](https://github.com/IsmaelMartinez/teams-for-linux/commit/a431a2dad6382b61a60cba119988d7d6ec222e18))
* **ci:** use honest release-please PR header ([#2648](https://github.com/IsmaelMartinez/teams-for-linux/issues/2648)) ([92b6cad](https://github.com/IsmaelMartinez/teams-for-linux/commit/92b6caded34f361d9b67c6e7ab33604c18236aa3))
* **deps:** bump docs-site deps to patched versions (Dependabot) ([#2674](https://github.com/IsmaelMartinez/teams-for-linux/issues/2674)) ([89aa8c1](https://github.com/IsmaelMartinez/teams-for-linux/commit/89aa8c131a54ad6586b16356cadd46dd01831f99))
* **navigation:** keep back/forward working after Teams top-bar restructure ([#2672](https://github.com/IsmaelMartinez/teams-for-linux/issues/2672)) ([189cc9f](https://github.com/IsmaelMartinez/teams-for-linux/commit/189cc9f5f28327b3fbd7de97dc87643d7d79f773))
* **net:** add timeout to connectivity probes to prevent hang after resume ([#2635](https://github.com/IsmaelMartinez/teams-for-linux/issues/2635)) ([944770c](https://github.com/IsmaelMartinez/teams-for-linux/commit/944770c2055f6b25052212b306055b4bd0510197))
* **theme:** stop setting followOsTheme to prevent GraphQL rejection ([#2673](https://github.com/IsmaelMartinez/teams-for-linux/issues/2673)) ([19afd0c](https://github.com/IsmaelMartinez/teams-for-linux/commit/19afd0cd1cf692f59295ec7e28839cb9589c8f4c))
* **tray:** clear badge reliably by widening title observation and fixing update race ([#2643](https://github.com/IsmaelMartinez/teams-for-linux/issues/2643)) ([689d93a](https://github.com/IsmaelMartinez/teams-for-linux/commit/689d93a96314595f0741848b74ac0aaeef609d4b))


### Code Improvements

* **multi-account:** scope custom-background URL per instance; close out Phase 1 audit docs ([#2626](https://github.com/IsmaelMartinez/teams-for-linux/issues/2626)) ([aa1d07d](https://github.com/IsmaelMartinez/teams-for-linux/commit/aa1d07ddd9a1ba58b2dd6ce554e927531ee159f1))


### Documentation

* **config:** config-file validation, generated docs and explorer for [#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) phases 3a/4 ([#2642](https://github.com/IsmaelMartinez/teams-for-linux/issues/2642)) ([576db6b](https://github.com/IsmaelMartinez/teams-for-linux/commit/576db6b20064e0f48eb8a6c47e0ba63e1be9e0a6))
* **config:** phase 0 of config/docs UX initiative ([#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597)) ([#2602](https://github.com/IsmaelMartinez/teams-for-linux/issues/2602)) ([549d7d7](https://github.com/IsmaelMartinez/teams-for-linux/commit/549d7d7c9656bc3741bd03dfa894234d2fa6563d))
* **config:** record [#2597](https://github.com/IsmaelMartinez/teams-for-linux/issues/2597) phase 3b plan, migration as optional companion ([#2657](https://github.com/IsmaelMartinez/teams-for-linux/issues/2657)) ([35c487d](https://github.com/IsmaelMartinez/teams-for-linux/commit/35c487da55838e254a88e9eafd8e1a252adf2582))
* **install:** document the beta apt/rpm channel for pre-releases ([#2638](https://github.com/IsmaelMartinez/teams-for-linux/issues/2638)) ([d53d0f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/d53d0f3f5de0dcc53b2e6ef4ec33e4fbd89f9343)), closes [#2637](https://github.com/IsmaelMartinez/teams-for-linux/issues/2637)
* move repository install instructions to the dedicated webpage ([#2619](https://github.com/IsmaelMartinez/teams-for-linux/issues/2619)) ([a3543ae](https://github.com/IsmaelMartinez/teams-for-linux/commit/a3543ae810d1abf4d96d055701bf6eaf3def0d70))
* **research:** documentation, contributing, and config UX ([#2598](https://github.com/IsmaelMartinez/teams-for-linux/issues/2598)) ([648aa2c](https://github.com/IsmaelMartinez/teams-for-linux/commit/648aa2ce68d2f398c27e257e669d1fdd10528c22))
* **research:** FIDO2 touch-prompt feasibility note ([#2631](https://github.com/IsmaelMartinez/teams-for-linux/issues/2631)) ([#2634](https://github.com/IsmaelMartinez/teams-for-linux/issues/2634)) ([8b6eacb](https://github.com/IsmaelMartinez/teams-for-linux/commit/8b6eacbea71a045eed6b18736de80e640380f5ed))
* **research:** smartcard/NSS PIN dialog feasibility for client-cert auth ([#2641](https://github.com/IsmaelMartinez/teams-for-linux/issues/2641)) ([0cbd31a](https://github.com/IsmaelMartinez/teams-for-linux/commit/0cbd31a6b788e6897fa122d4c4db233242f7b9da)), closes [#2639](https://github.com/IsmaelMartinez/teams-for-linux/issues/2639)
* **roadmap:** note in-review download, macOS, and device-switch work ([#2655](https://github.com/IsmaelMartinez/teams-for-linux/issues/2655)) ([966e500](https://github.com/IsmaelMartinez/teams-for-linux/commit/966e500253a4cce1081c355f37873ce654300625))
* **troubleshooting:** document Google sign-in user-agent workaround ([#2670](https://github.com/IsmaelMartinez/teams-for-linux/issues/2670)) ([5fabd75](https://github.com/IsmaelMartinez/teams-for-linux/commit/5fabd75773f26bd5bd2b5a7bf9f344885e9d2fe6))


### CI/CD

* **snap:** pin arm64 snapcraft below 9.0.0 to fix the snap build ([#2649](https://github.com/IsmaelMartinez/teams-for-linux/issues/2649)) ([df1115b](https://github.com/IsmaelMartinez/teams-for-linux/commit/df1115b836b303024d7237305356889173d91104))


### Maintenance

* **deps-dev:** bump electron from 41.7.1 to 42.3.0 ([#2589](https://github.com/IsmaelMartinez/teams-for-linux/issues/2589)) ([e64ffd2](https://github.com/IsmaelMartinez/teams-for-linux/commit/e64ffd2c290e2c0ad56872eb1534824f193faa0d))
* **deps-dev:** bump the minor-and-patch group with 2 updates ([#2612](https://github.com/IsmaelMartinez/teams-for-linux/issues/2612)) ([9a6ddf2](https://github.com/IsmaelMartinez/teams-for-linux/commit/9a6ddf2bad655fd0ceaa323d3551fb508688af85))
* **deps-dev:** bump the minor-and-patch group with 4 updates ([#2658](https://github.com/IsmaelMartinez/teams-for-linux/issues/2658)) ([402800a](https://github.com/IsmaelMartinez/teams-for-linux/commit/402800af5013bf3239642c0702bf7c065b04c4b7))
* **deps:** bump actions/setup-node from 6.3.0 to 6.4.0 ([#2614](https://github.com/IsmaelMartinez/teams-for-linux/issues/2614)) ([b278ef5](https://github.com/IsmaelMartinez/teams-for-linux/commit/b278ef5e686c1aba80d9c77478d188d42ae21a68))
* **deps:** bump actions/upload-artifact from 7.0.0 to 7.0.1 ([#2613](https://github.com/IsmaelMartinez/teams-for-linux/issues/2613)) ([ad341ef](https://github.com/IsmaelMartinez/teams-for-linux/commit/ad341ef55477eeafc7c92bc8f211147232f512f4))
* **deps:** bump canonical/setup-lxd action pin ([#2615](https://github.com/IsmaelMartinez/teams-for-linux/issues/2615)) ([cc669d3](https://github.com/IsmaelMartinez/teams-for-linux/commit/cc669d3e0ad02160f1066b4a9580cf944fae0e1a))
* **deps:** bump dompurify from 3.4.0 to 3.4.11 in /docs-site ([#2664](https://github.com/IsmaelMartinez/teams-for-linux/issues/2664)) ([aa57fc1](https://github.com/IsmaelMartinez/teams-for-linux/commit/aa57fc14847c465b9656760648c5c2cc50d1d71a))
* **deps:** bump js-yaml from 4.1.1 to 4.2.0 ([#2665](https://github.com/IsmaelMartinez/teams-for-linux/issues/2665)) ([0a2bb00](https://github.com/IsmaelMartinez/teams-for-linux/commit/0a2bb0069260fea018042fba9ba5a4b3291fddb4))
* **deps:** bump launch-editor from 2.13.0 to 2.14.1 in /docs-site ([#2668](https://github.com/IsmaelMartinez/teams-for-linux/issues/2668)) ([ded2e62](https://github.com/IsmaelMartinez/teams-for-linux/commit/ded2e62a78815a816e605dc455f3a4ea7d68b3de))
* **deps:** bump shell-quote from 1.8.3 to 1.8.4 in /docs-site ([#2644](https://github.com/IsmaelMartinez/teams-for-linux/issues/2644)) ([921aef0](https://github.com/IsmaelMartinez/teams-for-linux/commit/921aef0c56357b7960ef0c06421abda252225a1d))
* **deps:** bump the minor-and-patch group in /docs-site with 3 updates ([#2616](https://github.com/IsmaelMartinez/teams-for-linux/issues/2616)) ([d188d2b](https://github.com/IsmaelMartinez/teams-for-linux/commit/d188d2baa0781ed5f881c98256a76a55b4c1f76c))
* **deps:** bump the minor-and-patch group with 4 updates ([#2630](https://github.com/IsmaelMartinez/teams-for-linux/issues/2630)) ([4502a2b](https://github.com/IsmaelMartinez/teams-for-linux/commit/4502a2ba26b909bff644ec5aa46365a433ca991a))
* **deps:** bump webpack-dev-server from 5.2.4 to 5.2.5 in /docs-site ([#2669](https://github.com/IsmaelMartinez/teams-for-linux/issues/2669)) ([45fdbfa](https://github.com/IsmaelMartinez/teams-for-linux/commit/45fdbfa873dd592c056ddb7d40bcbaafbf8d21e0))
* **deps:** bump ws from 7.5.10 to 7.5.11 in /docs-site ([#2667](https://github.com/IsmaelMartinez/teams-for-linux/issues/2667)) ([2e8b307](https://github.com/IsmaelMartinez/teams-for-linux/commit/2e8b3074395b6258a30ec9ee365fd52df809c9e0))
* **deps:** bump ws from 8.20.1 to 8.21.0 ([#2666](https://github.com/IsmaelMartinez/teams-for-linux/issues/2666)) ([4f292b7](https://github.com/IsmaelMartinez/teams-for-linux/commit/4f292b7baa199172c539ef15395a891d7fa81b9d))

### Thanks

Big thanks to @app/dependabot, @geoffdavis, @jayenashar, @jpenberthy, @kedzierp, @nbuechner for contributing to this release.

## [2.11.1](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.11.0...v2.11.1) (2026-05-29)


### CI/CD

* bump checkout to Node 24 and make e2e non-blocking for packaging ([#2595](https://github.com/IsmaelMartinez/teams-for-linux/issues/2595)) ([93b560d](https://github.com/IsmaelMartinez/teams-for-linux/commit/93b560d81ae487a1ea7dc138f6ed68a51ee244cd))

## [2.11.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.10.0...v2.11.0) (2026-05-27)


### Features

* **#2476:** custom stickers MVP ([#2550](https://github.com/IsmaelMartinez/teams-for-linux/issues/2550)) ([0c31282](https://github.com/IsmaelMartinez/teams-for-linux/commit/0c31282151255d89a1f62e9652a782ac5c80c6c4))
* **config:** default followSystemTheme to true ([#2566](https://github.com/IsmaelMartinez/teams-for-linux/issues/2566)) ([21e927e](https://github.com/IsmaelMartinez/teams-for-linux/commit/21e927e6464762b70ffe014bb809fa5bbacb7d5e))
* **mqtt:** emit camera-state-changed from renderer for MQTT publishing ([#2582](https://github.com/IsmaelMartinez/teams-for-linux/issues/2582)) ([182d559](https://github.com/IsmaelMartinez/teams-for-linux/commit/182d559de29104af74cc3a66d8d62a41b187ac97))
* **mqtt:** publish incoming-call topic for ring/invite events ([#2572](https://github.com/IsmaelMartinez/teams-for-linux/issues/2572)) ([d7cdd06](https://github.com/IsmaelMartinez/teams-for-linux/commit/d7cdd06092dc2fd0345a2e1fdb191eeb5e821eb6))
* **mqtt:** publish microphone state to {topicPrefix}/microphone ([#2497](https://github.com/IsmaelMartinez/teams-for-linux/issues/2497)) ([e8fe6f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/e8fe6f3104d24a14e46d87bb792cfbeab76cc942))


### Bug Fixes

* **#2383:** also setDesktopName so --class reaches X11 + Wayland ([#2569](https://github.com/IsmaelMartinez/teams-for-linux/issues/2569)) ([a048527](https://github.com/IsmaelMartinez/teams-for-linux/commit/a048527bde6f5529ee35ec2f04209e1e0c4f4d75))
* **#2534:** route getDisplayMedia through in-app picker on Wayland ([f38f28e](https://github.com/IsmaelMartinez/teams-for-linux/commit/f38f28ef81d9c33dd4cbf4d838f9ec940205d311)), closes [#2534](https://github.com/IsmaelMartinez/teams-for-linux/issues/2534)
* **deps:** bump qs and ws in docs-site to resolve security alerts ([#2573](https://github.com/IsmaelMartinez/teams-for-linux/issues/2573)) ([84aefe8](https://github.com/IsmaelMartinez/teams-for-linux/commit/84aefe84e094bbce8a3124650f23d7f77f7ba5bf))
* **logging:** down-level pre-login auth-noise from renderer ([#2564](https://github.com/IsmaelMartinez/teams-for-linux/issues/2564)) ([8de3b2d](https://github.com/IsmaelMartinez/teams-for-linux/commit/8de3b2d6a1a4842882dca6c99ec33928ad2309ee)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **logging:** run renderer log fields through full PII sanitizer ([#2562](https://github.com/IsmaelMartinez/teams-for-linux/issues/2562)) ([bff6d22](https://github.com/IsmaelMartinez/teams-for-linux/commit/bff6d22ace2a37195fb3a98ccf5a88d6f2efb98e)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **macos:** use 256x256 source for the dock icon ([#2563](https://github.com/IsmaelMartinez/teams-for-linux/issues/2563)) ([8f96c66](https://github.com/IsmaelMartinez/teams-for-linux/commit/8f96c6684445c541241de3ad6dd411736af691f8)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)
* **preload:** serialize object-shaped unhandled rejections ([#2561](https://github.com/IsmaelMartinez/teams-for-linux/issues/2561)) ([6720768](https://github.com/IsmaelMartinez/teams-for-linux/commit/6720768f1ac57c766eeda8595a177f8b0838259e)), closes [#2560](https://github.com/IsmaelMartinez/teams-for-linux/issues/2560)


### Code Improvements

* **config:** remove six deprecated config keys ([#2567](https://github.com/IsmaelMartinez/teams-for-linux/issues/2567)) ([4710fb5](https://github.com/IsmaelMartinez/teams-for-linux/commit/4710fb53436b32b178301e3d2108fc2e66ea0c49))


### Documentation

* add vylen linux install/remove instruction ([#2559](https://github.com/IsmaelMartinez/teams-for-linux/issues/2559)) ([2f6c976](https://github.com/IsmaelMartinez/teams-for-linux/commit/2f6c97661d1f0b193de1fc425940c8de5b5656b5))
* documentation cleanup and HA discovery docs ([#2575](https://github.com/IsmaelMartinez/teams-for-linux/issues/2575)) ([6eca43c](https://github.com/IsmaelMartinez/teams-for-linux/commit/6eca43cfeca0dddf16062340641f6499aab4afdf))
* update camera topic and MQTT status to shipped ([#2585](https://github.com/IsmaelMartinez/teams-for-linux/issues/2585)) ([b564e87](https://github.com/IsmaelMartinez/teams-for-linux/commit/b564e875a12567934b21b22cd55d2889a6638c55))


### Maintenance

* **deps-dev:** bump electron from 41.6.1 to 41.7.1 ([#2583](https://github.com/IsmaelMartinez/teams-for-linux/issues/2583)) ([79e9540](https://github.com/IsmaelMartinez/teams-for-linux/commit/79e9540bf9dd119b37d7412071a88fee072b5f8a))
* **deps-dev:** bump qs from 6.14.2 to 6.15.2 ([#2568](https://github.com/IsmaelMartinez/teams-for-linux/issues/2568)) ([a5c0e89](https://github.com/IsmaelMartinez/teams-for-linux/commit/a5c0e89fb286cf9d5c4c0a98afadca93ebb8ea19))
* **deps-dev:** bump tmp from 0.2.5 to 0.2.6 ([#2584](https://github.com/IsmaelMartinez/teams-for-linux/issues/2584)) ([0f3c5ce](https://github.com/IsmaelMartinez/teams-for-linux/commit/0f3c5ce4c1c9293d854f0e66044db493fed59c3a))
* **deps:** bump @homebridge/dbus-native in the minor-and-patch group ([#2574](https://github.com/IsmaelMartinez/teams-for-linux/issues/2574)) ([345dc5e](https://github.com/IsmaelMartinez/teams-for-linux/commit/345dc5e752447799bc26a20bf7bfaf121149396e))
* remove shipped mqtt-microphone-state-research doc ([#2581](https://github.com/IsmaelMartinez/teams-for-linux/issues/2581)) ([f4c39ed](https://github.com/IsmaelMartinez/teams-for-linux/commit/f4c39edde3f14433fccdc1dfa7cc6b1e30ce75e7))
* remove simili-bot trial files ([#2586](https://github.com/IsmaelMartinez/teams-for-linux/issues/2586)) ([15613cf](https://github.com/IsmaelMartinez/teams-for-linux/commit/15613cf44a97d1e726f9bd6dee31970c4df0aada))
* update CLAUDE.md for ready → release ready label rename ([#2576](https://github.com/IsmaelMartinez/teams-for-linux/issues/2576)) ([62ff340](https://github.com/IsmaelMartinez/teams-for-linux/commit/62ff340c41695fc3fd1e09a5c33463174667c33e))

### Thanks

Big thanks to @app/dependabot, @CelestifyX for contributing to this release.

## [2.10.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.9.0...v2.10.0) (2026-05-19)


### Features

* **downloads:** drive taskbar progress bar during downloads ([#2512](https://github.com/IsmaelMartinez/teams-for-linux/issues/2512)) ([#2514](https://github.com/IsmaelMartinez/teams-for-linux/issues/2514)) ([146a736](https://github.com/IsmaelMartinez/teams-for-linux/commit/146a73623dfbc3ddf6b78644ee754767afa05eb1))
* **downloads:** notify on download completion ([#2512](https://github.com/IsmaelMartinez/teams-for-linux/issues/2512)) ([#2513](https://github.com/IsmaelMartinez/teams-for-linux/issues/2513)) ([a6c89e8](https://github.com/IsmaelMartinez/teams-for-linux/commit/a6c89e822c5bd1d0534cf6c020eb0a6539ec44ad))
* **multi-account:** Manage-profiles dialog with rename + remove ([#2510](https://github.com/IsmaelMartinez/teams-for-linux/issues/2510)) ([23e1e13](https://github.com/IsmaelMartinez/teams-for-linux/commit/23e1e137d3296b163832530a52a17ad3a7c21b28))
* **notifications:** add notifications.timeoutType opt-in ([#2521](https://github.com/IsmaelMartinez/teams-for-linux/issues/2521)) ([503a5b9](https://github.com/IsmaelMartinez/teams-for-linux/commit/503a5b9149931cb8b272b7617bf57c2d98369fad))
* **screenSharing:** full-window picker overlay with detail panel ([#2524](https://github.com/IsmaelMartinez/teams-for-linux/issues/2524)) ([#2543](https://github.com/IsmaelMartinez/teams-for-linux/issues/2543)) ([b04ed4c](https://github.com/IsmaelMartinez/teams-for-linux/commit/b04ed4c65318d106475101012e6ce6d2d329a7d9))
* **triage-bot:** seed .github/hats.md taxonomy ([#2548](https://github.com/IsmaelMartinez/teams-for-linux/issues/2548)) ([46d1688](https://github.com/IsmaelMartinez/teams-for-linux/commit/46d1688255d9278d084ba165cbcb8496f3a65bd9))
* **webauthn:** FIDO2 hardware security key support for Linux ([#802](https://github.com/IsmaelMartinez/teams-for-linux/issues/802)) ([#2357](https://github.com/IsmaelMartinez/teams-for-linux/issues/2357)) ([6c7664f](https://github.com/IsmaelMartinez/teams-for-linux/commit/6c7664fa5fc7a952db2d2111e1bccb45126e24be))


### Bug Fixes

* **auth:** cover MCAS proxy suffix in cookie-domain matching ([#2488](https://github.com/IsmaelMartinez/teams-for-linux/issues/2488)) ([78a1140](https://github.com/IsmaelMartinez/teams-for-linux/commit/78a114066630c1b7abe9709e0d2d899938153ec3))
* **customCSS:** swallow expected executeJavaScript rejections ([#2540](https://github.com/IsmaelMartinez/teams-for-linux/issues/2540)) ([86ee1cd](https://github.com/IsmaelMartinez/teams-for-linux/commit/86ee1cd53f4b95aedf28d1ce6d356cf2f3abf956))
* **deps:** bump transitive mermaid to 11.15.0 (4 medium CVEs) ([#2525](https://github.com/IsmaelMartinez/teams-for-linux/issues/2525)) ([a6e5386](https://github.com/IsmaelMartinez/teams-for-linux/commit/a6e5386204761a31f6274122ca8911527245dd6c))
* **downloads:** disable QUIC to fix concurrent SharePoint downloads ([#2518](https://github.com/IsmaelMartinez/teams-for-linux/issues/2518)) ([#2520](https://github.com/IsmaelMartinez/teams-for-linux/issues/2520)) ([1e78428](https://github.com/IsmaelMartinez/teams-for-linux/commit/1e78428693be182aaabf5df9bccbcd13e962726d))
* **multi-account:** rebind screen-share handler per profile session ([#2533](https://github.com/IsmaelMartinez/teams-for-linux/issues/2533)) ([f980dfc](https://github.com/IsmaelMartinez/teams-for-linux/commit/f980dfc27dc744f371c79cb6d78f86845bf09ad9)), closes [#2529](https://github.com/IsmaelMartinez/teams-for-linux/issues/2529)
* prevent double notification sound and handle dismiss event ([#2411](https://github.com/IsmaelMartinez/teams-for-linux/issues/2411)) ([#2414](https://github.com/IsmaelMartinez/teams-for-linux/issues/2414)) ([50ebefe](https://github.com/IsmaelMartinez/teams-for-linux/commit/50ebefe942cc28e187d953a3c64c183aa77489d1))
* restore --ozone-platform=x11 default in package.json ([#2511](https://github.com/IsmaelMartinez/teams-for-linux/issues/2511)) ([99111fe](https://github.com/IsmaelMartinez/teams-for-linux/commit/99111fe64b24b8dc8b4f484ac60224cc60fe3839))


### Code Improvements

* **dialogs:** use shared createDialogWindow in JoinMeetingDialog ([#2507](https://github.com/IsmaelMartinez/teams-for-linux/issues/2507)) ([065ab86](https://github.com/IsmaelMartinez/teams-for-linux/commit/065ab86aebd015aaf64103019f9a77c971bffbb3))


### Documentation

* **claude:** add homepage convention ([#2519](https://github.com/IsmaelMartinez/teams-for-linux/issues/2519)) ([8cb04f7](https://github.com/IsmaelMartinez/teams-for-linux/commit/8cb04f7dd9cf6fe24243331c3284367430de03b7))
* **notifications,wayland:** GNOME workaround for [#2411](https://github.com/IsmaelMartinez/teams-for-linux/issues/2411), restore ozone x11 default ([#2547](https://github.com/IsmaelMartinez/teams-for-linux/issues/2547)) ([5ea08c8](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ea08c8ca2082ac731e336dc417a1e01e37290bc))
* **roadmap:** capture 2026-05-07 ozone-platform default reset session ([#2509](https://github.com/IsmaelMartinez/teams-for-linux/issues/2509)) ([e1826ef](https://github.com/IsmaelMartinez/teams-for-linux/commit/e1826ef8b371ac43791e24a5601cab33de42b4fa))
* **roadmap:** trim to themes, principles, and parked work ([#2539](https://github.com/IsmaelMartinez/teams-for-linux/issues/2539)) ([ca1b894](https://github.com/IsmaelMartinez/teams-for-linux/commit/ca1b894af8e0076a830e733ad7496d5a406b38a0))


### CI/CD

* gate packaging jobs on e2e_tests ([#2545](https://github.com/IsmaelMartinez/teams-for-linux/issues/2545)) ([a8e687e](https://github.com/IsmaelMartinez/teams-for-linux/commit/a8e687e969bc7e859303e1d0507213b315761ca5))


### Testing

* **preload:** guard modulesRequiringIpc against regression ([#1902](https://github.com/IsmaelMartinez/teams-for-linux/issues/1902)) ([#2546](https://github.com/IsmaelMartinez/teams-for-linux/issues/2546)) ([467e1e4](https://github.com/IsmaelMartinez/teams-for-linux/commit/467e1e45501676826c675b488bf421ce54ea1f41))


### Maintenance

* **deps-dev:** bump @playwright/test in the minor-and-patch group ([#2526](https://github.com/IsmaelMartinez/teams-for-linux/issues/2526)) ([475b3f3](https://github.com/IsmaelMartinez/teams-for-linux/commit/475b3f3819715b9b4be672a2be74dbfdd98ead42))
* **deps:** bump @babel/plugin-transform-modules-systemjs in /docs-site ([#2517](https://github.com/IsmaelMartinez/teams-for-linux/issues/2517)) ([52d49ff](https://github.com/IsmaelMartinez/teams-for-linux/commit/52d49ffc28a07b653f2d3fd751ee984b3789ca7c))
* **deps:** bump brace-expansion from 5.0.5 to 5.0.6 in /docs-site ([#2553](https://github.com/IsmaelMartinez/teams-for-linux/issues/2553)) ([b429833](https://github.com/IsmaelMartinez/teams-for-linux/commit/b429833c2664d52f9518c14fb476f78e8a5cb41e))
* **deps:** bump electron from 41.5.0 to 41.6.1 ([#2549](https://github.com/IsmaelMartinez/teams-for-linux/issues/2549)) ([5ab8747](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ab8747601ee470a80b66699db3fcc8203b781ae))
* **deps:** bump fast-uri from 3.1.0 to 3.1.2 ([#2515](https://github.com/IsmaelMartinez/teams-for-linux/issues/2515)) ([acf4815](https://github.com/IsmaelMartinez/teams-for-linux/commit/acf4815fe4044540f366018f55205555b5d0034f))
* **deps:** bump fast-uri from 3.1.0 to 3.1.2 in /docs-site ([#2516](https://github.com/IsmaelMartinez/teams-for-linux/issues/2516)) ([69ef30c](https://github.com/IsmaelMartinez/teams-for-linux/commit/69ef30cdae94e53ce1da1d8df61fb22bf84d454f))
* **deps:** bump ip-address from 10.1.0 to 10.2.0 ([#2504](https://github.com/IsmaelMartinez/teams-for-linux/issues/2504)) ([c036c09](https://github.com/IsmaelMartinez/teams-for-linux/commit/c036c0976190be3e62a5ad44f06de82b2350c59e))
* **deps:** bump the minor-and-patch group in /docs-site with 2 updates ([#2528](https://github.com/IsmaelMartinez/teams-for-linux/issues/2528)) ([93ae5b7](https://github.com/IsmaelMartinez/teams-for-linux/commit/93ae5b735fbab47dbc053f6d662982ba00c7c463))
* **deps:** bump the minor-and-patch group with 2 updates ([#2555](https://github.com/IsmaelMartinez/teams-for-linux/issues/2555)) ([f7dc094](https://github.com/IsmaelMartinez/teams-for-linux/commit/f7dc094f8ff39a9483b2b5b749b415b7a6286aa5))
* **deps:** bump webpack-dev-server from 5.2.3 to 5.2.4 in /docs-site ([#2554](https://github.com/IsmaelMartinez/teams-for-linux/issues/2554)) ([d1ddbb0](https://github.com/IsmaelMartinez/teams-for-linux/commit/d1ddbb03575c917b191f9663d2011a1faa4ab366))
* **deps:** bump ws from 8.19.0 to 8.20.1 ([#2557](https://github.com/IsmaelMartinez/teams-for-linux/issues/2557)) ([ca9c68a](https://github.com/IsmaelMartinez/teams-for-linux/commit/ca9c68a0de0137f6c7c3602fd28dde8c211706bd))
* **github:** add pull request template ([#2544](https://github.com/IsmaelMartinez/teams-for-linux/issues/2544)) ([c7f5bb5](https://github.com/IsmaelMartinez/teams-for-linux/commit/c7f5bb5b5837df41502356995359d33b930d88ef))
* **logging:** demote noisy warns and block MS telemetry beacons ([#2532](https://github.com/IsmaelMartinez/teams-for-linux/issues/2532)) ([84da8c5](https://github.com/IsmaelMartinez/teams-for-linux/commit/84da8c5bf932925fe531f1c2d87480ada4f3fd82))

### Thanks

Big thanks to @app/dependabot, @jayenashar, @jpenberthy for contributing to this release.

## [2.9.0](https://github.com/IsmaelMartinez/teams-for-linux/compare/v2.8.1...v2.9.0) (2026-05-06)

> **Multi-account is a work-in-progress preview.** The new `multiAccount.enabled` flag (off by default) lets you keep separate Teams sessions in the same window. The Add-profile dialog and the Profiles → Switch-to menu work end-to-end in this release, but the Manage-profiles dialog, the visible top-right switcher pill, and `Ctrl+Shift+1…5` shortcuts are still ahead. Useful to test, but expect rough edges and follow [#2495](https://github.com/IsmaelMartinez/teams-for-linux/issues/2495) for ongoing progress.


### Features

* **config:** allow dismissing startup warnings with "Don't show again" ([#2477](https://github.com/IsmaelMartinez/teams-for-linux/issues/2477)) ([abb7522](https://github.com/IsmaelMartinez/teams-for-linux/commit/abb7522012707853500bbd1a09eebfecef161f1b))
* **media:** allow overriding getUserMedia microphone constraints ([#2462](https://github.com/IsmaelMartinez/teams-for-linux/issues/2462)) ([eaea33f](https://github.com/IsmaelMartinez/teams-for-linux/commit/eaea33f2f1ccd1e9ed2e531379f9bc87080d5f1f))
* **mqtt:** add Home Assistant autodiscovery ([#2464](https://github.com/IsmaelMartinez/teams-for-linux/issues/2464)) ([7b5d7db](https://github.com/IsmaelMartinez/teams-for-linux/commit/7b5d7db2d5b911a72f5bb815d1916f88487562c0))
* **multi-account:** add multiAccount.enabled flag and Intune mutex ([#2450](https://github.com/IsmaelMartinez/teams-for-linux/issues/2450)) ([1fe7324](https://github.com/IsmaelMartinez/teams-for-linux/commit/1fe732485dedada6c3fb727a27e1ecf82b81574a))
* **multi-account:** Add-profile dialog with first-run bootstrap fix ([#2496](https://github.com/IsmaelMartinez/teams-for-linux/issues/2496)) ([bb81514](https://github.com/IsmaelMartinez/teams-for-linux/commit/bb8151432f766fff680c6b7e1e52b5992ad03376))
* **multi-account:** Profiles menu with Switch-to submenu ([#2489](https://github.com/IsmaelMartinez/teams-for-linux/issues/2489)) ([c86e130](https://github.com/IsmaelMartinez/teams-for-linux/commit/c86e13043a9abf7ade27b034ba62e2e1dcc898e1))
* **multi-account:** scaffold profile view lifecycle and Profile 0 bootstrap ([#2483](https://github.com/IsmaelMartinez/teams-for-linux/issues/2483)) ([fbe914a](https://github.com/IsmaelMartinez/teams-for-linux/commit/fbe914aaf5de6725eb51ec45c998480e2e37f506))
* **multi-account:** scaffold ProfilesManager and migrate login state ([#2478](https://github.com/IsmaelMartinez/teams-for-linux/issues/2478)) ([5ee386b](https://github.com/IsmaelMartinez/teams-for-linux/commit/5ee386b02eece30ebc7ce4e5b00285f623f8e458))


### Bug Fixes

* **auth:** scope worker-source AUTH_RECOVERY suppression to active calls ([#2481](https://github.com/IsmaelMartinez/teams-for-linux/issues/2481)) ([87b114b](https://github.com/IsmaelMartinez/teams-for-linux/commit/87b114bfa7a9d76b86ac3786e9e7d7bec7610a38))
* **ci:** correct SHA pin for release-please-action v4.2.0 ([#2470](https://github.com/IsmaelMartinez/teams-for-linux/issues/2470)) ([6b92755](https://github.com/IsmaelMartinez/teams-for-linux/commit/6b9275512d6b3bbd95ab6c0013d89ae291bdc207))
* **power:** bind enableWakeLockOnWindowRestore on the restore listener ([#2482](https://github.com/IsmaelMartinez/teams-for-linux/issues/2482)) ([d5debda](https://github.com/IsmaelMartinez/teams-for-linux/commit/d5debdac4d915a833e7f0204ed0808c5062ea5fc))
* **release:** strip markdown from appdata entries, bump manifest to 2.8.1 ([#2472](https://github.com/IsmaelMartinez/teams-for-linux/issues/2472)) ([c4e1962](https://github.com/IsmaelMartinez/teams-for-linux/commit/c4e1962eda7dedf8cad215b932c3152b0378362c))


### Documentation

* note semver transition and tidy up the homepage ([#2473](https://github.com/IsmaelMartinez/teams-for-linux/issues/2473)) ([afb29ed](https://github.com/IsmaelMartinez/teams-for-linux/commit/afb29ed9478b9a624af7f3b889772b5667dd2011))
* **research:** prune stale research and surface orphaned docs in sidebar ([#2503](https://github.com/IsmaelMartinez/teams-for-linux/issues/2503)) ([e9906db](https://github.com/IsmaelMartinez/teams-for-linux/commit/e9906db2b7891e38a0807154206dd37f5e99183f))


### CI/CD

* **release:** credit external contributors in release-please notes ([#2475](https://github.com/IsmaelMartinez/teams-for-linux/issues/2475)) ([6f05db9](https://github.com/IsmaelMartinez/teams-for-linux/commit/6f05db998c3c847efc1c4eb033b17aaeb772f149))
* **release:** migrate to release-please for automated release management ([#2408](https://github.com/IsmaelMartinez/teams-for-linux/issues/2408)) ([f4df06a](https://github.com/IsmaelMartinez/teams-for-linux/commit/f4df06aa8f691fcb82cf3c38c7ab593bb64e3ae9))


### Maintenance

* auto-merge dependabot PRs (non-major) ([#2485](https://github.com/IsmaelMartinez/teams-for-linux/issues/2485)) ([25eab67](https://github.com/IsmaelMartinez/teams-for-linux/commit/25eab678726a3b6722081295a06fcd81b8a3cbaa))
* **deps-dev:** bump electron in the minor-and-patch group ([#2479](https://github.com/IsmaelMartinez/teams-for-linux/issues/2479)) ([c443dfe](https://github.com/IsmaelMartinez/teams-for-linux/commit/c443dfee834e57e2e44e8dd9887f48a2928aaefa))
* **deps:** bump actions/github-script from 8.0.0 to 9.0.0 ([#2494](https://github.com/IsmaelMartinez/teams-for-linux/issues/2494)) ([eb3db58](https://github.com/IsmaelMartinez/teams-for-linux/commit/eb3db5894c4ee6b12716849c7de5ce872913cd7b))
* **deps:** bump actions/upload-pages-artifact from 4.0.0 to 5.0.0 ([#2492](https://github.com/IsmaelMartinez/teams-for-linux/issues/2492)) ([f7c831b](https://github.com/IsmaelMartinez/teams-for-linux/commit/f7c831ba4cd2a7a5b91ee9bf3f5a1d19f714b7cc))
* **deps:** bump canonical/setup-lxd ([#2490](https://github.com/IsmaelMartinez/teams-for-linux/issues/2490)) ([92cbc13](https://github.com/IsmaelMartinez/teams-for-linux/commit/92cbc13788710edbb5e0adb1170c737cbcbeddf8))
* **deps:** bump dependabot/fetch-metadata from 2 to 3 ([#2493](https://github.com/IsmaelMartinez/teams-for-linux/issues/2493)) ([fa1d870](https://github.com/IsmaelMartinez/teams-for-linux/commit/fa1d8709672e59d52eeb0b518cd33d0a0e0d518b))
* **deps:** bump googleapis/release-please-action from 4.2.0 to 5.0.0 ([#2491](https://github.com/IsmaelMartinez/teams-for-linux/issues/2491)) ([5df49e3](https://github.com/IsmaelMartinez/teams-for-linux/commit/5df49e3bcff7b1b90cfd7bec0ddffdc359559fe9))
* **deps:** bump the minor-and-patch group in /docs-site with 3 updates ([#2501](https://github.com/IsmaelMartinez/teams-for-linux/issues/2501)) ([d850004](https://github.com/IsmaelMartinez/teams-for-linux/commit/d850004b471b4929949bb783139966aeb8b1e61d))
* **deps:** bump the minor-and-patch group with 4 updates ([#2500](https://github.com/IsmaelMartinez/teams-for-linux/issues/2500)) ([b934b50](https://github.com/IsmaelMartinez/teams-for-linux/commit/b934b5093b3762da8f7b0f4f3279ce61b09888e2))
* **security:** bump postcss and uuid to patch GHSA-qx2v-qp2m-jg93 and GHSA-w5hq-g745-h8pq ([#2487](https://github.com/IsmaelMartinez/teams-for-linux/issues/2487)) ([b29fc60](https://github.com/IsmaelMartinez/teams-for-linux/commit/b29fc602e017ace965e08095c36d7844226137aa))
* **simili:** use explicit steps list to enforce similarity-only mode ([#2474](https://github.com/IsmaelMartinez/teams-for-linux/issues/2474)) ([40a1391](https://github.com/IsmaelMartinez/teams-for-linux/commit/40a1391d38a175b789fdf0fb53288a31de802ac6))

### Thanks

Big thanks to @dependabot, @jpenberthy, @MiguelAngelLV, @mvanhorn for contributing to this release.
