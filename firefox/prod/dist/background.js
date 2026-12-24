"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
const AUDIO_ACTIVE = "audioActive";
const SHOW_NOTIFICATION = "showNotification";
const OPEN_PROLIFIC = "openProlific";
const AUDIO = "audio";
const VOLUME = "volume";
const COUNTER = "counter";
const FOCUS_PROLIFIC = "focusProlific";
const CURRENT_STUDIES = "currentStudies";
const REFRESH_RATE = 'refreshRate';
const ACTIVE_TAB = "activeTab";
const ICON_URL = 'imgs/logo.png';
const TITLE = 'Prolific Automatic Studies';
const MESSAGE = 'A new study is available on Prolific!';
const USE_OLD = "useOld";
const PROLIFIC_TITLE = "prolificTitle";
const TRACK_IDS = "trackIds";
const STUDY_HISTORY_LEN = "studyHistoryLen";
const SORT_STUDIES = 'sortStudies';
const FAST_MODE_ENABLED_KEY = "fastMode";
const FAST_MODE_INTERVAL_KEY = "fastModeInterval";
const FAST_MODE_PAUSED_NOTIFICATION_ID = "fast-mode-paused";
// Set on notifications that don't know their study. Given an empty id, the browser
// makes one up, and a click would open it as if it were a study.
const UNNAMED_STUDY_NOTIFICATION_PREFIX = "unnamed-study-";
// The last one sums up the rest: a full Studies page used to bring one per study.
const MAX_NOTIFICATIONS_AT_ONCE = 4;
const PROLIFIC_STUDIES_URL = "https://app.prolific.com/studies";
// Pages that only list studies, so reloading them cannot lose anything.
const PROLIFIC_STUDIES_LIST_PATHS = ["/", "/studies", "/studies/"];
void initialize();
browser.runtime.onMessage.addListener(handleMessages);
function getNotificationUrl(notificationId) {
    const isStudyId = notificationId !== FAST_MODE_PAUSED_NOTIFICATION_ID
        && !notificationId.startsWith(UNNAMED_STUDY_NOTIFICATION_PREFIX);
    return isStudyId ? `${PROLIFIC_STUDIES_URL}/${notificationId}` : PROLIFIC_STUDIES_URL;
}
browser.notifications.onClicked.addListener((notificationId) => {
    void browser.tabs.create({ url: getNotificationUrl(notificationId), active: true });
    void browser.notifications.clear(notificationId);
});
(_a = browser.notifications.onButtonClicked) === null || _a === void 0 ? void 0 : _a.addListener((notificationId, buttonIndex) => {
    if (buttonIndex === 0) {
        void browser.tabs.create({ url: getNotificationUrl(notificationId), active: true });
    }
    void browser.notifications.clear(notificationId);
});
const WELCOME_URL = "https://svitspindler.com/prolific-studies-notifier?welcome=1";
const UNINSTALL_BASE_URL = "https://svitspindler.com/uninstall";
const EXTENSION_NAME = "Prolific Studies Notifier Firefox";
const INSTALLED_ON_KEY = "installedOn";
function detectBrowser(userAgent, isFirefoxBuild) {
    if (isFirefoxBuild)
        return "firefox";
    return userAgent.includes("Edg/") ? "edge" : "chrome";
}
// Query order is fixed; `installed` is left out when unknown (updates from before it was saved).
function buildUninstallUrl(p) {
    const params = new URLSearchParams({ extension: p.extension, v: p.version, browser: p.browser });
    if (p.lang)
        params.set("lang", p.lang);
    if (p.installed)
        params.set("installed", p.installed);
    return `${UNINSTALL_BASE_URL}?${params.toString()}`;
}
function todayUtc(now) {
    return now.toISOString().slice(0, 10);
}
// Never throws: a browser that refuses the address must not stop the other install steps.
function setUninstallPage() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            // Firefox: browser settings and usage data would need opt-in consent
            // (data_collection_permissions is "none"), so no lang and no install date.
            const url = buildUninstallUrl({
                extension: EXTENSION_NAME,
                version: browser.runtime.getManifest().version,
                browser: detectBrowser(navigator.userAgent, true),
            });
            yield browser.runtime.setUninstallURL(url);
        }
        catch (error) {
            console.error("Could not set the uninstall page", error);
        }
    });
}
function openWelcomeTab() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield browser.tabs.create({ url: WELCOME_URL, active: true });
        }
        catch (error) {
            console.error("Could not open the welcome page", error);
        }
    });
}
browser.runtime.onInstalled.addListener((_a) => __awaiter(void 0, [_a], void 0, function* ({ reason }) {
    if (reason === "install") {
        // Settings sync, so a second computer can find the user's own already there.
        yield fillMissingSettings();
        yield fillMissingIn(browser.storage.local, { [CURRENT_STUDIES]: [] });
        try {
            yield browser.storage.local.set({ [INSTALLED_ON_KEY]: todayUtc(new Date()) });
        }
        catch (error) {
            console.error("Could not save the install date", error);
        }
        yield setUninstallPage();
        yield new Promise(resolve => setTimeout(resolve, 1000));
        yield openWelcomeTab();
    }
    else if (reason === "update") {
        yield setUninstallPage();
        yield moveSyncedStudiesToLocal();
        yield browser.storage.sync.set({ [REFRESH_RATE]: 0 });
        yield fillMissingSettings();
        yield browser.browserAction.setBadgeText({ text: "New" });
    }
    // Tabs that were already open may not run the new version until reloaded.
    if (reason === "install" || reason === "update") {
        yield reloadProlificStudiesTabs();
    }
}));
// Before 3.5.0 the Studies list was kept in storage.sync. A list still there moves
// to storage.local once, but never replaces the one kept there since: copying it
// over on every update emptied the popup's list after each update.
// Never throws: the update must still reload the Studies tabs.
function moveSyncedStudiesToLocal() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const synced = yield browser.storage.sync.get(CURRENT_STUDIES);
            const syncedStudies = synced[CURRENT_STUDIES];
            if (syncedStudies === undefined)
                return;
            const local = yield browser.storage.local.get(CURRENT_STUDIES);
            if (!Array.isArray(local[CURRENT_STUDIES]) && Array.isArray(syncedStudies)) {
                yield browser.storage.local.set({ [CURRENT_STUDIES]: syncedStudies });
            }
            yield browser.storage.sync.remove(CURRENT_STUDIES);
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not move the synced Studies list", error);
        }
    });
}
function reloadProlificStudiesTabs() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const tabs = yield browser.tabs.query({ url: "https://app.prolific.com/*" });
            const studiesTabs = tabs.filter((tab) => tab.id !== undefined && isProlificStudiesList(tab.url));
            yield Promise.all(studiesTabs.map((tab) => browser.tabs.reload(tab.id)));
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not reload Prolific tabs", error);
        }
    });
}
function isProlificStudiesList(url) {
    if (!url)
        return false;
    try {
        return PROLIFIC_STUDIES_LIST_PATHS.includes(new URL(url).pathname);
    }
    catch (_a) {
        return false;
    }
}
browser.runtime.onStartup.addListener(() => __awaiter(void 0, void 0, void 0, function* () {
    // Firefox keeps the uninstall address only for the session.
    yield setUninstallPage();
    if (yield getValueFromStorageBg(OPEN_PROLIFIC, false)) {
        yield browser.tabs.create({ url: "https://app.prolific.com/", active: false });
    }
}));
function getValueFromStorageBg(key, defaultValue) {
    return __awaiter(this, void 0, void 0, function* () {
        const result = yield browser.storage.sync.get(key);
        return result[key] !== undefined ? result[key] : defaultValue;
    });
}
// One listener per background: choosing Tab title again (or the startup setup plus a
// popup click) must not add a second one, or every new study alerts twice.
function setupTitleAlert() {
    if (!browser.tabs.onUpdated.hasListener(onProlificTabUpdated)) {
        browser.tabs.onUpdated.addListener(onProlificTabUpdated);
    }
}
function onProlificTabUpdated(_tabId, _changeInfo, tab) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        // Prolific rewrites "(N) Prolific" in place, and that update carries only the new
        // title, never changeInfo.status. So check the loaded tab, not this update's status.
        if (!((_a = tab.url) === null || _a === void 0 ? void 0 : _a.includes('https://app.prolific.com/')) || !tab.title || tab.status !== 'complete')
            return;
        const previousTitle = yield getValueFromStorageBg(PROLIFIC_TITLE, 'Prolific');
        const newTitle = tab.title.trim();
        // Most updates (favicon, audio, ...) keep the title: skip them without a sync write.
        if (newTitle === previousTitle)
            return;
        yield browser.storage.sync.set({ [PROLIFIC_TITLE]: newTitle });
        const useOld = yield getValueFromStorageBg(USE_OLD, false);
        if (!useOld || newTitle === 'Prolific')
            return;
        const previousNumber = getNumberFromTitle(previousTitle);
        const currentNumber = getNumberFromTitle(newTitle);
        if (currentNumber <= previousNumber)
            return;
        const settings = yield browser.storage.sync.get([
            FOCUS_PROLIFIC,
            SHOW_NOTIFICATION,
            AUDIO_ACTIVE,
            AUDIO,
            VOLUME
        ]);
        if ((_b = settings[SHOW_NOTIFICATION]) !== null && _b !== void 0 ? _b : true)
            sendNotification();
        const alert = playAlertAndFocus(settings);
        yield updateCounterAndBadge(currentNumber - previousNumber);
        yield alert;
    });
}
function getNumberFromTitle(title) {
    const match = title.match(/\((\d+)\)/);
    return match ? parseInt(match[1]) : 0;
}
function focusProlific() {
    return __awaiter(this, void 0, void 0, function* () {
        const tabs = yield browser.tabs.query({ url: "*://app.prolific.com/*" });
        if (tabs.length > 0) {
            yield browser.tabs.update(tabs[0].id, { active: true });
        }
        else {
            yield browser.tabs.create({ url: "https://app.prolific.com/", active: true });
        }
    });
}
function handlePlaySound() {
    return __awaiter(this, arguments, void 0, function* (audio = null, volume = null) {
        var _a, _b;
        const settings = yield browser.storage.sync.get([AUDIO, VOLUME]);
        audio = (_a = audio !== null && audio !== void 0 ? audio : settings[AUDIO]) !== null && _a !== void 0 ? _a : 'alert1.mp3';
        volume = volume !== null && volume !== void 0 ? volume : (((_b = settings[VOLUME]) !== null && _b !== void 0 ? _b : 100) / 100);
        yield playAudio(audio, volume);
    });
}
// The user's own alert sound: chosen in the popup's tab view and kept in storage.local
// as a data: URL. The choice ("custom") syncs, the file does not, so a device without
// it plays the default alert instead.
const DEFAULT_AUDIO = "alert1.mp3";
const CUSTOM_AUDIO_VALUE = "custom";
const CUSTOM_SOUND_KEY = "customSound";
const CUSTOM_SOUND_DATA_URL_PATTERN = /^data:audio\/[\w.+-]+;base64,/;
function readCustomSoundDataUrl() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const result = yield browser.storage.local.get(CUSTOM_SOUND_KEY);
        const dataUrl = (_a = result[CUSTOM_SOUND_KEY]) === null || _a === void 0 ? void 0 : _a.dataUrl;
        return typeof dataUrl === "string" && CUSTOM_SOUND_DATA_URL_PATTERN.test(dataUrl) ? dataUrl : null;
    });
}
function getAlertSource(audio) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (audio !== CUSTOM_AUDIO_VALUE)
            return browser.runtime.getURL(`audio/${audio}`);
        return (_a = yield readCustomSoundDataUrl()) !== null && _a !== void 0 ? _a : browser.runtime.getURL(`audio/${DEFAULT_AUDIO}`);
    });
}
function playAudio(audio, volume) {
    return __awaiter(this, void 0, void 0, function* () {
        const audioUrl = yield getAlertSource(audio);
        const audioElement = new Audio(audioUrl);
        audioElement.volume = volume;
        audioElement.preload = "auto";
        audioElement.load();
        try {
            yield audioElement.play();
        }
        catch (e) {
            console.error("Audio playback failed:", e);
            yield browser.tabs.executeScript({
                code: `(function() {
                const audio = new Audio(${JSON.stringify(audioUrl)});
                audio.volume = ${volume};
                audio.play();
            })();`
            });
        }
    });
}
function handleMessages(message, sender) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (message.target !== 'background')
            return;
        switch (message.type) {
            case 'play-sound':
                yield handlePlaySound();
                sendNotification();
                break;
            case 'show-notification':
                sendNotification();
                break;
            case 'change-alert-type':
                setupTitleAlert();
                break;
            case 'new-studies':
                yield handleNewStudies(message.data);
                break;
            case 'resetValues':
                yield setInitialValues();
                break;
            case 'keep-tab-alive':
                // Stops Firefox from unloading the Prolific tab to save memory.
                if (((_a = sender.tab) === null || _a === void 0 ? void 0 : _a.id) !== undefined) {
                    yield browser.tabs.update(sender.tab.id, { autoDiscardable: false });
                }
                break;
            case 'fast-mode-paused':
                showFastModePausedNotification(message.data);
                break;
        }
    });
}
function handleNewStudies(studies) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (!studies || studies.length === 0)
            return;
        const settings = yield browser.storage.sync.get([
            SHOW_NOTIFICATION,
            AUDIO_ACTIVE,
            FOCUS_PROLIFIC,
            AUDIO,
            VOLUME,
            USE_OLD,
        ]);
        if (settings[USE_OLD] === true)
            return;
        // The notification goes first: it must not wait for the sound or be lost with it.
        if ((_a = settings[SHOW_NOTIFICATION]) !== null && _a !== void 0 ? _a : true) {
            const byReward = [...studies]
                .sort((a, b) => getFloatValueFromMoneyString(b.reward || "0") - getFloatValueFromMoneyString(a.reward || "0"));
            const named = byReward.length > MAX_NOTIFICATIONS_AT_ONCE ? byReward.slice(0, MAX_NOTIFICATIONS_AT_ONCE - 1) : byReward;
            named.forEach((study, index) => {
                setTimeout(() => sendNotification(study), index * 1000);
            });
            const unnamedCount = byReward.length - named.length;
            if (unnamedCount > 0)
                setTimeout(() => sendMoreStudiesNotification(unnamedCount), named.length * 1000);
        }
        const alert = playAlertAndFocus(settings);
        yield updateCounterAndBadge(studies.length);
        yield alert;
    });
}
// Neither step may stop the other, and this never rejects.
function playAlertAndFocus(settings) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        if ((_a = settings[AUDIO_ACTIVE]) !== null && _a !== void 0 ? _a : true) {
            try {
                yield playAudio((_b = settings[AUDIO]) !== null && _b !== void 0 ? _b : 'alert1.mp3', ((_c = settings[VOLUME]) !== null && _c !== void 0 ? _c : 100) / 100);
            }
            catch (error) {
                console.error("Prolific Studies Notifier: could not play the alert sound", error);
            }
        }
        if ((_d = settings[FOCUS_PROLIFIC]) !== null && _d !== void 0 ? _d : false) {
            try {
                yield focusProlific();
            }
            catch (error) {
                console.error("Prolific Studies Notifier: could not switch to the Prolific tab", error);
            }
        }
    });
}
function updateBadge(counter) {
    return __awaiter(this, void 0, void 0, function* () {
        yield browser.browserAction.setBadgeText({ text: counter.toString() });
        yield browser.browserAction.setBadgeBackgroundColor({ color: "#9dec14" });
    });
}
function updateCounterAndBadge() {
    return __awaiter(this, arguments, void 0, function* (count = 1) {
        const currentCounter = yield getValueFromStorageBg(COUNTER, 0);
        const newCounter = currentCounter + count;
        yield browser.storage.sync.set({ [COUNTER]: newCounter });
        yield updateBadge(count);
    });
}
// What a fresh install starts with. Updates fill in any of these that are missing
// (e.g. an install that never ran the first-install setup) without changing
// settings the user already chose.
const DEFAULT_SYNC_SETTINGS = {
    [AUDIO_ACTIVE]: true,
    [AUDIO]: "alert1.mp3",
    [SHOW_NOTIFICATION]: true,
    [FOCUS_PROLIFIC]: false,
    [USE_OLD]: false,
    [OPEN_PROLIFIC]: false,
    [VOLUME]: 100,
    [ACTIVE_TAB]: "settings",
    [TRACK_IDS]: true,
    [STUDY_HISTORY_LEN]: 100,
    [SORT_STUDIES]: "created+",
    [REFRESH_RATE]: 0,
    "reward": 0,
    "rewardPerHour": 0,
    "time": 0,
    "researcherBlacklist": [],
    "nameBlacklist": []
};
// Local, not sync: fast mode is a per-device risk decision.
const DEFAULT_LOCAL_SETTINGS = {
    [FAST_MODE_ENABLED_KEY]: false,
    [FAST_MODE_INTERVAL_KEY]: 60,
};
function setInitialValues() {
    return __awaiter(this, void 0, void 0, function* () {
        yield browser.storage.local.set(Object.assign({ [CURRENT_STUDIES]: [] }, DEFAULT_LOCAL_SETTINGS));
        yield browser.storage.sync.set(DEFAULT_SYNC_SETTINGS);
    });
}
function fillMissingSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        yield fillMissingIn(browser.storage.sync, DEFAULT_SYNC_SETTINGS);
        yield fillMissingIn(browser.storage.local, DEFAULT_LOCAL_SETTINGS);
    });
}
function fillMissingIn(area, defaults) {
    return __awaiter(this, void 0, void 0, function* () {
        const stored = yield area.get(Object.keys(defaults));
        const missing = {};
        Object.keys(defaults).forEach((key) => {
            if (stored[key] === undefined)
                missing[key] = defaults[key];
        });
        if (Object.keys(missing).length > 0) {
            yield area.set(missing);
        }
    });
}
function showFastModePausedNotification(data) {
    var _a;
    const minutes = (_a = data === null || data === void 0 ? void 0 : data.minutes) !== null && _a !== void 0 ? _a : 60;
    const reason = (data === null || data === void 0 ? void 0 : data.reason) === "restricted"
        ? "Your Prolific account has a temporary restriction."
        : "Prolific asked for fewer checks.";
    void browser.notifications.create(FAST_MODE_PAUSED_NOTIFICATION_ID, {
        type: 'basic',
        iconUrl: browser.runtime.getURL(ICON_URL),
        title: `Fast mode paused for ${minutes} minutes`,
        message: `${reason} New studies still appear every 2 minutes.`,
    });
}
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        if (yield getValueFromStorageBg(USE_OLD, false)) {
            setupTitleAlert();
        }
    });
}
function sendMoreStudiesNotification(count) {
    void browser.notifications.create(`${UNNAMED_STUDY_NOTIFICATION_PREFIX}more-${Date.now()}`, {
        type: 'basic',
        iconUrl: browser.runtime.getURL(ICON_URL),
        title: `${count} more new studies`,
        message: "Open the Studies page to see them all.",
    });
}
function sendNotification(study = null) {
    let title = TITLE;
    let message = MESSAGE;
    let id = `${UNNAMED_STUDY_NOTIFICATION_PREFIX}${Date.now()}`;
    if (study) {
        id = study.id || id;
        title = study.title && study.researcher ? `${study.title}\nBy ${study.researcher}` : TITLE;
        message = [
            study.reward && `Reward: ${study.reward}`,
            study.rewardPerHour && `Reward per hour: ${study.rewardPerHour}`,
            study.time && `Time: ${study.time}`
        ].filter(Boolean).join('\n') || MESSAGE;
    }
    void browser.notifications.create(id, {
        type: 'basic',
        iconUrl: browser.runtime.getURL(ICON_URL),
        title,
        message
    });
}
function getFloatValueFromMoneyString(value) {
    const firstWord = value.split(" ")[0];
    if (!firstWord)
        return 0;
    const amount = parseFloat(firstWord.replace(/[£$]/g, ''));
    return firstWord.startsWith('$') ? amount * 0.8 : amount;
}
