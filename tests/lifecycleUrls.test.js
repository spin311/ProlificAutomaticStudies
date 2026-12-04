// Install and update behaviour of the background script (chrome|firefox/dist/background.js):
// the uninstall survey address and the welcome tab.
// Run: node --test tests/*.test.js
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createChrome, createStorage, loadScripts, dist, startClock, advance } = require("./support/sandbox");

const WELCOME_URL = "https://svitspindler.com/prolific-studies-notifier?welcome=1";
const BUILDS = { chrome: "Prolific Studies Notifier", firefox: "Prolific Studies Notifier Firefox" };
const CHROME_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";
const EDGE_UA = `${CHROME_UA} Edg/131.0.0.0`;
const FIREFOX_UA = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
const MANIFEST_VERSION = { chrome: require("../chrome/manifest.json").version, firefox: require("../firefox/manifest.json").version };

for (const [build, extensionName] of Object.entries(BUILDS)) {
    describe(`${build} lifecycle urls`, () => {
        function load({ local = {}, sync = {}, userAgent = build === "firefox" ? FIREFOX_UA : CHROME_UA, language = "en-US" } = {}) {
            const storage = createStorage({ local, sync });
            const { chrome, calls } = createChrome({ storage });
            chrome.i18n.getUILanguage = () => language;
            chrome.runtime.getManifest = () => ({ version: MANIFEST_VERSION[build] });
            calls.order = [];
            const setUninstallURL = chrome.runtime.setUninstallURL;
            chrome.runtime.setUninstallURL = async (url) => {
                calls.order.push("setUninstallURL");
                return setUninstallURL(url);
            };
            const createTab = chrome.tabs.create;
            chrome.tabs.create = async (props) => {
                calls.order.push("tabs.create");
                return createTab(props);
            };
            const quietConsole = { ...console, error: (...args) => calls.errors.push(args) };
            class FakeAudio {
                load() {}
                async play() {}
            }
            const sandbox = loadScripts([dist(build, "background.js")], {
                chrome,
                globals: { Audio: FakeAudio, navigator: { userAgent } },
                consoleOverride: quietConsole,
            });
            return { chrome, calls, storage, sandbox };
        }

        const install = async (t, env) => {
            const done = env.chrome.runtime.onInstalled.fire({ reason: "install" });
            await advance(t, 2000);
            await done;
        };

        test("builds the uninstall address with the parameters in a fixed order", () => {
            const { sandbox } = load();
            assert.equal(
                sandbox.buildUninstallUrl({ extension: extensionName, version: "4.3.0", browser: "chrome", lang: "zh-CN", installed: "2026-12-04" }),
                `https://svitspindler.com/uninstall?extension=${extensionName.replaceAll(" ", "+")}&v=4.3.0&browser=chrome&lang=zh-CN&installed=2026-12-04`
            );
        });

        test("leaves installed out of the address when it is unknown", () => {
            const { sandbox } = load();
            const url = sandbox.buildUninstallUrl({ extension: extensionName, version: "4.3.0", browser: "chrome", lang: "en-US" });
            assert.ok(!url.includes("installed"), url);
        });

        test("keeps language tags such as pt-BR intact", () => {
            const { sandbox } = load();
            const url = new URL(sandbox.buildUninstallUrl({ extension: extensionName, version: "4.3.0", browser: "chrome", lang: "pt-BR" }));
            assert.equal(url.searchParams.get("lang"), "pt-BR");
        });

        test("detects Edge from the user agent, Chrome otherwise, and Firefox for the Firefox build", () => {
            const { sandbox } = load();
            assert.equal(sandbox.detectBrowser(EDGE_UA, false), "edge");
            assert.equal(sandbox.detectBrowser(CHROME_UA, false), "chrome");
            assert.equal(sandbox.detectBrowser(CHROME_UA, true), "firefox");
            assert.equal(sandbox.detectBrowser(EDGE_UA, true), "firefox");
        });

        test("gives today's date in UTC", () => {
            const { sandbox } = load();
            assert.equal(sandbox.todayUtc(new Date("2026-12-04T23:30:00-05:00")), "2026-12-05");
        });

        test("on install sets the uninstall address before opening the welcome tab and saves the install date", async (t) => {
            startClock(t);
            const env = load({ language: "pt-BR" });

            await install(t, env);

            assert.deepEqual(env.calls.order, ["setUninstallURL", "tabs.create"]);
            assert.deepEqual(env.calls.createdTabs, [{ url: WELCOME_URL, active: true }]);
            const installedOn = env.storage.local.data.installedOn;
            assert.match(installedOn, /^\d{4}-\d{2}-\d{2}$/);
            const url = new URL(env.calls.uninstallUrls[0]);
            assert.equal(url.searchParams.get("extension"), extensionName);
            assert.equal(url.searchParams.get("v"), MANIFEST_VERSION[build]);
            assert.equal(url.searchParams.get("browser"), build);
            // Firefox's manifest declares no data collection, so it sends neither language nor install date.
            assert.equal(url.searchParams.get("lang"), build === "chrome" ? "pt-BR" : null);
            assert.equal(url.searchParams.get("installed"), build === "chrome" ? installedOn : null);
        });

        test("reports edge when the Chrome build runs in Edge", async (t) => {
            if (build !== "chrome") return;
            startClock(t);
            const env = load({ userAgent: EDGE_UA });

            await install(t, env);

            assert.equal(new URL(env.calls.uninstallUrls[0]).searchParams.get("browser"), "edge");
        });

        test("on update sets the address with the saved install date and opens no tab", async () => {
            const env = load({ local: { installedOn: "2026-12-01" } });

            await env.chrome.runtime.onInstalled.fire({ reason: "update" });

            assert.equal(env.calls.uninstallUrls.length, 1);
            assert.equal(new URL(env.calls.uninstallUrls[0]).searchParams.get("installed"), build === "chrome" ? "2026-12-01" : null);
            assert.deepEqual(env.calls.createdTabs, []);
        });

        test("on startup sets the address again, with the saved install date on Chrome only, and opens no tab", async () => {
            const env = load({ local: { installedOn: "2026-12-01" }, language: "sl" });

            await env.chrome.runtime.onStartup.fire();

            assert.equal(env.calls.uninstallUrls.length, 1);
            const url = new URL(env.calls.uninstallUrls[0]);
            assert.equal(url.searchParams.get("extension"), extensionName);
            assert.equal(url.searchParams.get("browser"), build);
            assert.equal(url.searchParams.get("installed"), build === "chrome" ? "2026-12-01" : null);
            assert.equal(url.searchParams.get("lang"), build === "chrome" ? "sl" : null);
            assert.deepEqual(env.calls.createdTabs, []);
        });

        test("on startup without a saved install date leaves installed out", async () => {
            const env = load();

            await env.chrome.runtime.onStartup.fire();

            assert.equal(env.calls.uninstallUrls.length, 1);
            assert.ok(!env.calls.uninstallUrls[0].includes("installed"), env.calls.uninstallUrls[0]);
        });

        test("a failing setUninstallURL on startup is logged and the rest of startup still runs", async () => {
            const env = load({ sync: { openProlific: true } });
            env.chrome.runtime.setUninstallURL = async () => {
                throw new Error("not supported");
            };

            await env.chrome.runtime.onStartup.fire();

            assert.ok(env.calls.errors.length > 0);
            assert.deepEqual(env.calls.createdTabs, [{ url: "https://app.prolific.com/", active: false }]);
        });

        test("the address never carries lang or installed on Firefox", async () => {
            if (build !== "firefox") return;
            const env = load({ local: { installedOn: "2026-12-01" }, language: "sl" });

            await env.chrome.runtime.onInstalled.fire({ reason: "update" });

            assert.equal(env.calls.uninstallUrls[0], `https://svitspindler.com/uninstall?extension=Prolific+Studies+Notifier+Firefox&v=${MANIFEST_VERSION.firefox}&browser=firefox`);
        });

        test("on update without a saved install date leaves installed out", async () => {
            const env = load();

            await env.chrome.runtime.onInstalled.fire({ reason: "update" });

            assert.equal(env.calls.uninstallUrls.length, 1);
            assert.ok(!env.calls.uninstallUrls[0].includes("installed"), env.calls.uninstallUrls[0]);
            assert.ok(!env.calls.uninstallUrls[0].includes("undefined"));
        });

        test("a failing welcome tab does not undo the uninstall address or the defaults", async (t) => {
            startClock(t);
            const env = load();
            env.chrome.tabs.create = async () => {
                throw new Error("tab refused");
            };

            await install(t, env);

            assert.equal(env.calls.uninstallUrls.length, 1);
            assert.equal(env.storage.sync.data.audioActive, true);
            assert.ok(env.calls.errors.length > 0);
        });

        test("a failing install-date write still sets the address without installed and opens the welcome tab", async (t) => {
            startClock(t);
            const env = load();
            const setLocal = env.storage.local.set;
            env.storage.local.set = async (items) => {
                if ("installedOn" in items) throw new Error("storage full");
                return setLocal(items);
            };

            await install(t, env);

            assert.equal(env.calls.uninstallUrls.length, 1);
            assert.ok(!env.calls.uninstallUrls[0].includes("installed"), env.calls.uninstallUrls[0]);
            assert.deepEqual(env.calls.createdTabs, [{ url: WELCOME_URL, active: true }]);
            assert.ok(env.calls.errors.length > 0);
        });

        test("a failing setUninstallURL still opens the welcome tab and sets the defaults", async (t) => {
            startClock(t);
            const env = load();
            env.chrome.runtime.setUninstallURL = async () => {
                throw new Error("not supported");
            };

            await install(t, env);

            assert.deepEqual(env.calls.createdTabs, [{ url: WELCOME_URL, active: true }]);
            assert.equal(env.storage.sync.data.audioActive, true);
            assert.ok(env.calls.errors.length > 0);
        });

        test("a failing setUninstallURL on update still badges the extension and fills settings", async () => {
            const env = load();
            env.chrome.runtime.setUninstallURL = async () => {
                throw new Error("not supported");
            };

            await env.chrome.runtime.onInstalled.fire({ reason: "update" });

            assert.equal(env.storage.local.data.fastMode, false);
            assert.ok(env.calls.errors.length > 0);
        });
    });
}

for (const build of Object.keys(BUILDS)) {
    describe(`${build} donate links`, () => {
        const read = (...parts) => fs.readFileSync(path.join(__dirname, "..", build, ...parts), "utf8");

        test("the header button and the footer link carry their place", () => {
            const html = read("prod", "popup", "popup.html");
            assert.match(html, /<a href="https:\/\/svitspindler\.com\/donate\?src=ProlificAutomaticStudies-popup"\s+id="sponsorButton"/);
            assert.match(html, /<a href="https:\/\/svitspindler\.com\/donate\?src=ProlificAutomaticStudies-footer"[^>]*id="donateText"/);
        });

        test("the milestone card opens the donate page and has no GitHub tooltip", () => {
            const html = read("prod", "popup", "popup.html");
            assert.match(read("prod", "dist", "popup.js"), /"https:\/\/svitspindler\.com\/donate\?src=ProlificAutomaticStudies-milestone"/);
            assert.doesNotMatch(html, /id="sponsorStart"[^>]*title=/);
        });

        test("the support buttons say Donate, not Sponsor", () => {
            const html = read("prod", "popup", "popup.html");
            assert.match(html, /id="sponsorButton"[^>]*title="Donate once or monthly\. From \$5 a month, your name goes in the README\.">\s*<span class="icon icon-heart sponsor-heart" aria-hidden="true"><\/span> Donate\s*<\/a>/);
            assert.match(html, /<p>Free and built in my spare time\. Donations keep it working when Prolific changes\.<\/p>/);
            assert.match(html, /id="sponsorStart"[^>]*><span class="icon icon-heart" aria-hidden="true"><\/span> Donate from \$2<\/button>/);
            assert.doesNotMatch(html, /Sponsor/);
        });

        test("no GitHub Sponsors link is left in the popup", () => {
            for (const file of [["prod", "popup", "popup.html"], ["prod", "dist", "popup.js"], ["dist", "popup.js"], ["src", "popup.ts"]]) {
                assert.ok(!read(...file).includes("github.com/sponsors"), file.join("/"));
            }
        });
    });
}
