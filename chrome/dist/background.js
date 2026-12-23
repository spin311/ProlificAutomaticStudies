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
var Reason = chrome.offscreen.Reason;
var ContextType = chrome.runtime.ContextType;
const AUDIO_ACTIVE = "audioActive";
const SHOW_NOTIFICATION = "showNotification";
const OPEN_PROLIFIC = "openProlific";
const AUDIO = "audio";
const VOLUME = "volume";
const COUNTER = "counter";
const FOCUS_PROLIFIC = "focusProlific";
const ACTIVE_TAB = "activeTab";
const ICON_URL = 'imgs/logo.png';
const TITLE = 'Prolific Automatic Studies';
const MESSAGE = 'A new study is available on Prolific!';
const USE_OLD = "useOld";
const PROLIFIC_TITLE = "prolificTitle";
const TRACK_IDS = "trackIds";
const STUDY_HISTORY_LEN = "studyHistoryLen";
const SORT_STUDIES = 'sortStudies';
const REFRESH_RATE = 'refreshRate';
const CURRENT_STUDIES = 'currentStudies';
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
let creating = null; // A global promise to avoid concurrency issues
initialize();
chrome.runtime.onMessage.addListener(handleMessages);
function getNotificationUrl(notificationId) {
    const isStudyId = notificationId !== FAST_MODE_PAUSED_NOTIFICATION_ID
        && !notificationId.startsWith(UNNAMED_STUDY_NOTIFICATION_PREFIX);
    return isStudyId ? `${PROLIFIC_STUDIES_URL}/${notificationId}` : PROLIFIC_STUDIES_URL;
}
chrome.notifications.onClicked.addListener((notificationId) => {
    void chrome.tabs.create({ url: getNotificationUrl(notificationId), active: true });
    void chrome.notifications.clear(notificationId);
});
chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
    if (buttonIndex === 0) {
        void chrome.tabs.create({ url: getNotificationUrl(notificationId), active: true });
    }
    void chrome.notifications.clear(notificationId);
});
const WELCOME_URL = "https://svitspindler.com/prolific-studies-notifier?welcome=1";
const UNINSTALL_BASE_URL = "https://svitspindler.com/uninstall";
const EXTENSION_NAME = "Prolific Studies Notifier";
const INSTALLED_ON_KEY = "installedOn";
function detectBrowser(userAgent, isFirefoxBuild) {
    if (isFirefoxBuild)
        return "firefox";
    return userAgent.includes("Edg/") ? "edge" : "chrome";
}
// Query order is fixed; `installed` is left out when unknown (updates from before it was saved).
function buildUninstallUrl(p) {
    const params = new URLSearchParams({ extension: p.extension, v: p.version, browser: p.browser, lang: p.lang });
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
            const stored = yield chrome.storage.local.get([INSTALLED_ON_KEY]);
            const installed = typeof stored[INSTALLED_ON_KEY] === "string" ? stored[INSTALLED_ON_KEY] : undefined;
            const url = buildUninstallUrl({
                extension: EXTENSION_NAME,
                version: chrome.runtime.getManifest().version,
                browser: detectBrowser(navigator.userAgent, false),
                lang: chrome.i18n.getUILanguage(),
                installed,
            });
            yield chrome.runtime.setUninstallURL(url);
        }
        catch (error) {
            console.error("Could not set the uninstall page", error);
        }
    });
}
function openWelcomeTab() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield chrome.tabs.create({ url: WELCOME_URL, active: true });
        }
        catch (error) {
            console.error("Could not open the welcome page", error);
        }
    });
}
chrome.runtime.onInstalled.addListener((details) => __awaiter(void 0, void 0, void 0, function* () {
    if (details.reason === "install") {
        // Settings sync, so a second computer can find the user's own already there.
        yield fillMissingSettings();
        yield fillMissingIn(chrome.storage.local, { [CURRENT_STUDIES]: [] });
        try {
            yield chrome.storage.local.set({ [INSTALLED_ON_KEY]: todayUtc(new Date()) });
        }
        catch (error) {
            console.error("Could not save the install date", error);
        }
        yield setUninstallPage();
        yield new Promise(resolve => setTimeout(resolve, 1000));
        yield openWelcomeTab();
    }
    else if (details.reason === "update") {
        yield setUninstallPage();
        yield moveSyncedStudiesToLocal();
        yield chrome.storage.sync.set({ [REFRESH_RATE]: 0
        });
        yield fillMissingSettings();
        yield chrome.action.setBadgeText({ text: "New" });
    }
    // Content scripts are not re-injected into tabs that were already open, so
    // after an install or update those tabs would stay silent until reloaded.
    if (details.reason === "install" || details.reason === "update") {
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
            const synced = yield chrome.storage.sync.get(CURRENT_STUDIES);
            const syncedStudies = synced[CURRENT_STUDIES];
            if (syncedStudies === undefined)
                return;
            const local = yield chrome.storage.local.get(CURRENT_STUDIES);
            if (!Array.isArray(local[CURRENT_STUDIES]) && Array.isArray(syncedStudies)) {
                yield chrome.storage.local.set({ [CURRENT_STUDIES]: syncedStudies });
            }
            yield chrome.storage.sync.remove(CURRENT_STUDIES);
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not move the synced Studies list", error);
        }
    });
}
function reloadProlificStudiesTabs() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const tabs = yield chrome.tabs.query({ url: "https://app.prolific.com/*" });
            const studiesTabs = tabs.filter((tab) => tab.id !== undefined && isProlificStudiesList(tab.url));
            yield Promise.all(studiesTabs.map((tab) => chrome.tabs.reload(tab.id)));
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
function getValueFromStorage(key, defaultValue) {
    return new Promise((resolve) => {
        chrome.storage.sync.get(key, function (result) {
            resolve((result[key] !== undefined) ? result[key] : defaultValue);
        });
    });
}
// One listener per background: choosing Tab title again (or the startup setup plus a
// popup click) must not add a second one, or every new study alerts twice.
function setupTitleAlert() {
    if (!chrome.tabs.onUpdated.hasListener(onProlificTabUpdated)) {
        chrome.tabs.onUpdated.addListener(onProlificTabUpdated);
    }
}
function onProlificTabUpdated(_, _changeInfo, tab) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const previousTitle = yield getValueFromStorage(PROLIFIC_TITLE, 'Prolific');
        if (tab.url && tab.url.includes('https://app.prolific.com/') && tab.title && tab.title !== previousTitle && tab.status === 'complete') {
            const newTitle = tab.title.trim();
            if (newTitle === 'Prolific') {
                yield chrome.storage.sync.set({ [PROLIFIC_TITLE]: newTitle });
                return;
            }
            const titleStorageValues = yield chrome.storage.sync.get([USE_OLD, FOCUS_PROLIFIC, SHOW_NOTIFICATION, AUDIO_ACTIVE, AUDIO, VOLUME]);
            const useOld = (_a = titleStorageValues[USE_OLD]) !== null && _a !== void 0 ? _a : false;
            if (!useOld) {
                chrome.tabs.onUpdated.removeListener(onProlificTabUpdated);
                return;
            }
            const previousNumber = getNumberFromTitle(previousTitle);
            const currentNumber = getNumberFromTitle(tab.title);
            yield chrome.storage.sync.set({ [PROLIFIC_TITLE]: newTitle });
            if (currentNumber > previousNumber) {
                const shouldSendNotification = (_b = titleStorageValues[SHOW_NOTIFICATION]) !== null && _b !== void 0 ? _b : true;
                if (shouldSendNotification) {
                    sendNotification();
                }
                const alert = playAlertAndFocus(titleStorageValues);
                yield updateCounterAndBadge(currentNumber - previousNumber);
                yield alert;
            }
        }
    });
}
function getNumberFromTitle(title) {
    const match = title.match(/\((\d+)\)/);
    return match ? parseInt(match[1]) : 0;
}
function focusProlific() {
    return __awaiter(this, void 0, void 0, function* () {
        const tabs = yield chrome.tabs.query({ url: "*://app.prolific.com/*" });
        if (tabs.length > 0) {
            yield chrome.tabs.update(tabs[0].id, { active: true });
        }
        else {
            yield chrome.tabs.create({ url: "https://app.prolific.com/", active: true });
        }
    });
}
function handlePlaySound() {
    return __awaiter(this, arguments, void 0, function* (audio = null, volume = null) {
        var _a, _b;
        if (!audio || !volume) {
            const audioValues = yield chrome.storage.sync.get([AUDIO, VOLUME]);
            audio = (_a = audioValues[AUDIO]) !== null && _a !== void 0 ? _a : 'alert1.mp3';
            volume = ((_b = audioValues[VOLUME]) !== null && _b !== void 0 ? _b : 100) / 100;
        }
        yield playAudio(audio, volume);
    });
}
function handleMessages(message, sender) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        // Return early if this message isn't meant for the offscreen document.
        if (message.target !== 'background') {
            return Promise.resolve();
        }
        // Dispatch the message to an appropriate handler.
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
                // Stops Chrome from unloading the Prolific tab to save memory.
                if (((_a = sender.tab) === null || _a === void 0 ? void 0 : _a.id) !== undefined) {
                    yield chrome.tabs.update(sender.tab.id, { autoDiscardable: false });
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
        const settings = yield chrome.storage.sync.get([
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
                setTimeout(() => sendNotification(study), index === 0 ? 0 : 1000);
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
chrome.runtime.onStartup.addListener(function () {
    return __awaiter(this, void 0, void 0, function* () {
        yield setUninstallPage();
        if (yield getValueFromStorage(OPEN_PROLIFIC, false)) {
            yield chrome.tabs.create({ url: "https://app.prolific.com/", active: false });
        }
    });
});
function initialize() {
    return __awaiter(this, void 0, void 0, function* () {
        if (yield getValueFromStorage(USE_OLD, false)) {
            setupTitleAlert();
        }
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
        const result = yield chrome.storage.local.get(CUSTOM_SOUND_KEY);
        const dataUrl = (_a = result[CUSTOM_SOUND_KEY]) === null || _a === void 0 ? void 0 : _a.dataUrl;
        return typeof dataUrl === "string" && CUSTOM_SOUND_DATA_URL_PATTERN.test(dataUrl) ? dataUrl : null;
    });
}
function getAlertSource(audio) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (audio !== CUSTOM_AUDIO_VALUE)
            return `/audio/${audio}`;
        return (_a = yield readCustomSoundDataUrl()) !== null && _a !== void 0 ? _a : `/audio/${DEFAULT_AUDIO}`;
    });
}
function playAudio() {
    return __awaiter(this, arguments, void 0, function* (audio = DEFAULT_AUDIO, volume) {
        const src = yield getAlertSource(audio !== null && audio !== void 0 ? audio : DEFAULT_AUDIO);
        yield setupOffscreenDocument('audio/audio.html');
        const req = {
            src: src,
            volume: volume
        };
        yield chrome.runtime.sendMessage({
            type: 'play-sound',
            target: 'offscreen-doc',
            data: req
        });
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
        yield chrome.storage.local.set(Object.assign({ [CURRENT_STUDIES]: [] }, DEFAULT_LOCAL_SETTINGS));
        yield chrome.storage.sync.set(DEFAULT_SYNC_SETTINGS);
    });
}
function fillMissingSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        yield fillMissingIn(chrome.storage.sync, DEFAULT_SYNC_SETTINGS);
        yield fillMissingIn(chrome.storage.local, DEFAULT_LOCAL_SETTINGS);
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
    chrome.notifications.create(FAST_MODE_PAUSED_NOTIFICATION_ID, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL(ICON_URL),
        title: `Fast mode paused for ${minutes} minutes`,
        message: `${reason} New studies still appear every 2 minutes.`,
    });
}
function sendMoreStudiesNotification(count) {
    void chrome.notifications.create(`${UNNAMED_STUDY_NOTIFICATION_PREFIX}more-${Date.now()}`, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL(ICON_URL),
        title: `${count} more new studies`,
        message: "Open the Studies page to see them all.",
        buttons: [{ title: 'Open Studies' }, { title: 'Dismiss' }],
    });
}
function sendNotification(study = null) {
    let title = TITLE;
    let message = MESSAGE;
    let id = `${UNNAMED_STUDY_NOTIFICATION_PREFIX}${Date.now()}`;
    if (study) {
        if (study.id) {
            id = study.id;
        }
        if (study.title && study.researcher) {
            title = `${study.title}\nBy ${study.researcher}`;
        }
        if (study.reward) {
            message += `\nReward: ${study.reward}`;
        }
        if (study.rewardPerHour) {
            message += `\nReward per hour: ${study.rewardPerHour}`;
        }
        if (study.time) {
            message += `\nTime: ${study.time}`;
        }
    }
    chrome.notifications.create(id, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL(ICON_URL),
        title: title,
        message: message,
        buttons: [{ title: 'Open Study' }, { title: 'Dismiss' }],
    });
}
function updateBadge(counter) {
    return __awaiter(this, void 0, void 0, function* () {
        yield chrome.action.setBadgeText({ text: counter.toString() });
        yield chrome.action.setBadgeBackgroundColor({ color: "#9dec14" });
    });
}
function updateCounterAndBadge() {
    return __awaiter(this, arguments, void 0, function* (count = 1) {
        yield updateBadge(count);
        let counter = (yield getValueFromStorage(COUNTER, 0)) + count;
        yield chrome.storage.sync.set({ [COUNTER]: counter });
    });
}
function setupOffscreenDocument(path) {
    return __awaiter(this, void 0, void 0, function* () {
        // Check all windows controlled by the service worker to see if one
        // of them is the offscreen document with the given path
        const offscreenUrl = chrome.runtime.getURL(path);
        const existingContexts = yield chrome.runtime.getContexts({
            contextTypes: [ContextType.OFFSCREEN_DOCUMENT],
            documentUrls: [offscreenUrl]
        });
        if (existingContexts.length > 0) {
            return;
        }
        if (creating) {
            yield creating;
        }
        else {
            creating = chrome.offscreen.createDocument({
                url: path,
                reasons: [Reason.AUDIO_PLAYBACK],
                justification: 'Audio playback'
            });
            try {
                yield creating;
            }
            finally {
                creating = null;
            }
        }
    });
}
function getFloatValueFromMoneyString(value) {
    const firstWord = value.split(" ")[0];
    if (firstWord.charAt(0) === '£') {
        return parseFloat(firstWord.slice(1));
    }
    else if (firstWord.charAt(0) === '$') {
        return parseFloat(firstWord.slice(1)) * 0.8;
    }
    else {
        return 0;
    }
}
