import Reason = chrome.offscreen.Reason;
import ContextType = chrome.runtime.ContextType;

type Study = {
    id: string | null;
    title: string | null;
    researcher: string | null;
    reward: string | null;
    rewardPerHour: string | null;
    time: string | null;
    timeInMinutes: number | null;
    // Missing on studies saved before 4.2.0.
    places?: string | null;
    createdAt: string | null;
};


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
const PROLIFIC_TITLE = "prolificTitle"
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
let creating: Promise<void> | null = null; // A global promise to avoid concurrency issues

initialize();
chrome.runtime.onMessage.addListener(handleMessages);

function getNotificationUrl(notificationId: string): string {
    const isStudyId = notificationId !== FAST_MODE_PAUSED_NOTIFICATION_ID
        && !notificationId.startsWith(UNNAMED_STUDY_NOTIFICATION_PREFIX);
    return isStudyId ? `${PROLIFIC_STUDIES_URL}/${notificationId}` : PROLIFIC_STUDIES_URL;
}

chrome.notifications.onClicked.addListener((notificationId: string): void => {
    void chrome.tabs.create({ url: getNotificationUrl(notificationId), active: true });
    void chrome.notifications.clear(notificationId);
});

chrome.notifications.onButtonClicked.addListener((notificationId: string, buttonIndex: number): void => {
    if (buttonIndex === 0) {
        void chrome.tabs.create({ url: getNotificationUrl(notificationId), active: true });
    }
    void chrome.notifications.clear(notificationId);
});

const WELCOME_URL = "https://svitspindler.com/prolific-studies-notifier?welcome=1";
const UNINSTALL_BASE_URL = "https://svitspindler.com/uninstall";
const EXTENSION_NAME = "Prolific Studies Notifier";
const INSTALLED_ON_KEY = "installedOn";

type BrowserName = "chrome" | "firefox" | "edge";

function detectBrowser(userAgent: string, isFirefoxBuild: boolean): BrowserName {
    if (isFirefoxBuild) return "firefox";
    return userAgent.includes("Edg/") ? "edge" : "chrome";
}

// Query order is fixed; `installed` is left out when unknown (updates from before it was saved).
function buildUninstallUrl(p: { extension: string; version: string; browser: BrowserName; lang: string; installed?: string }): string {
    const params = new URLSearchParams({extension: p.extension, v: p.version, browser: p.browser, lang: p.lang});
    if (p.installed) params.set("installed", p.installed);
    return `${UNINSTALL_BASE_URL}?${params.toString()}`;
}

function todayUtc(now: Date): string {
    return now.toISOString().slice(0, 10);
}

// Never throws: a browser that refuses the address must not stop the other install steps.
async function setUninstallPage(): Promise<void> {
    try {
        const stored = await chrome.storage.local.get([INSTALLED_ON_KEY]);
        const installed = typeof stored[INSTALLED_ON_KEY] === "string" ? stored[INSTALLED_ON_KEY] : undefined;
        const url = buildUninstallUrl({
            extension: EXTENSION_NAME,
            version: chrome.runtime.getManifest().version,
            browser: detectBrowser(navigator.userAgent, false),
            lang: chrome.i18n.getUILanguage(),
            installed,
        });
        await chrome.runtime.setUninstallURL(url);
    } catch (error) {
        console.error("Could not set the uninstall page", error);
    }
}

async function openWelcomeTab(): Promise<void> {
    try {
        await chrome.tabs.create({url: WELCOME_URL, active: true});
    } catch (error) {
        console.error("Could not open the welcome page", error);
    }
}

chrome.runtime.onInstalled.addListener(async (details: { reason: string; }): Promise<void> => {
    if(details.reason === "install"){
        // Settings sync, so a second computer can find the user's own already there.
        await fillMissingSettings();
        await fillMissingIn(chrome.storage.local, { [CURRENT_STUDIES]: [] });
        try {
            await chrome.storage.local.set({[INSTALLED_ON_KEY]: todayUtc(new Date())});
        } catch (error) {
            console.error("Could not save the install date", error);
        }
        await setUninstallPage();
        await new Promise(resolve => setTimeout(resolve, 1000));
        await openWelcomeTab();
    } else if (details.reason === "update") {
        await setUninstallPage();
        await moveSyncedStudiesToLocal();
        await chrome.storage.sync.set({[REFRESH_RATE]: 0
        });
        await fillMissingSettings();
        await chrome.action.setBadgeText({text: "New"});
    }
    // Content scripts are not re-injected into tabs that were already open, so
    // after an install or update those tabs would stay silent until reloaded.
    if (details.reason === "install" || details.reason === "update") {
        await reloadProlificStudiesTabs();
    }
});

// Before 3.5.0 the Studies list was kept in storage.sync. A list still there moves
// to storage.local once, but never replaces the one kept there since: copying it
// over on every update emptied the popup's list after each update.
// Never throws: the update must still reload the Studies tabs.
async function moveSyncedStudiesToLocal(): Promise<void> {
    try {
        const synced = await chrome.storage.sync.get(CURRENT_STUDIES);
        const syncedStudies = synced[CURRENT_STUDIES];
        if (syncedStudies === undefined) return;
        const local = await chrome.storage.local.get(CURRENT_STUDIES);
        if (!Array.isArray(local[CURRENT_STUDIES]) && Array.isArray(syncedStudies)) {
            await chrome.storage.local.set({[CURRENT_STUDIES]: syncedStudies});
        }
        await chrome.storage.sync.remove(CURRENT_STUDIES);
    } catch (error) {
        console.error("Prolific Studies Notifier: could not move the synced Studies list", error);
    }
}

async function reloadProlificStudiesTabs(): Promise<void> {
    try {
        const tabs = await chrome.tabs.query({url: "https://app.prolific.com/*"});
        const studiesTabs = tabs.filter((tab) => tab.id !== undefined && isProlificStudiesList(tab.url));
        await Promise.all(studiesTabs.map((tab) => chrome.tabs.reload(tab.id!)));
    } catch (error) {
        console.error("Prolific Studies Notifier: could not reload Prolific tabs", error);
    }
}

function isProlificStudiesList(url: string | undefined): boolean {
    if (!url) return false;
    try {
        return PROLIFIC_STUDIES_LIST_PATHS.includes(new URL(url).pathname);
    } catch {
        return false;
    }
}

function getValueFromStorage<T>(key: string, defaultValue: T): Promise<T> {
    return new Promise((resolve): void => {
        chrome.storage.sync.get(key, function (result): void {
            resolve((result[key] !== undefined) ? result[key] as T : defaultValue);
        });
    });
}

// One listener per background: choosing Tab title again (or the startup setup plus a
// popup click) must not add a second one, or every new study alerts twice.
function setupTitleAlert(): void {
    if (!chrome.tabs.onUpdated.hasListener(onProlificTabUpdated)) {
        chrome.tabs.onUpdated.addListener(onProlificTabUpdated);
    }
}

async function onProlificTabUpdated(_: number, _changeInfo: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab): Promise<void> {
    const previousTitle = await getValueFromStorage(PROLIFIC_TITLE, 'Prolific');
    if (tab.url && tab.url.includes('https://app.prolific.com/') && tab.title && tab.title !== previousTitle && tab.status === 'complete') {
        const newTitle = tab.title.trim();
        if (newTitle === 'Prolific') {
            await chrome.storage.sync.set({ [PROLIFIC_TITLE]: newTitle });
            return;
        }
        const titleStorageValues = await chrome.storage.sync.get([USE_OLD, FOCUS_PROLIFIC, SHOW_NOTIFICATION, AUDIO_ACTIVE, AUDIO, VOLUME]);
        const useOld = titleStorageValues[USE_OLD] ?? false;
        if (!useOld) {
            chrome.tabs.onUpdated.removeListener(onProlificTabUpdated);
            return;
        }
        const previousNumber: number = getNumberFromTitle(previousTitle);
        const currentNumber: number = getNumberFromTitle(tab.title);
        await chrome.storage.sync.set({ [PROLIFIC_TITLE]: newTitle });
        if (currentNumber > previousNumber) {
            const shouldSendNotification = titleStorageValues[SHOW_NOTIFICATION] ?? true;
            if (shouldSendNotification) {
                sendNotification();
            }
            const alert = playAlertAndFocus(titleStorageValues);
            await updateCounterAndBadge(currentNumber - previousNumber);
            await alert;
        }
    }
}

function getNumberFromTitle(title: string): number {
    const match: RegExpMatchArray | null = title.match(/\((\d+)\)/);
    return match ? parseInt(match[1]) : 0;
}

async function focusProlific() {
    const tabs = await chrome.tabs.query({url: "*://app.prolific.com/*"});
    if (tabs.length > 0) {
        await chrome.tabs.update(tabs[0].id!, {active: true});
    } else {
        await chrome.tabs.create({url: "https://app.prolific.com/", active: true});
    }
}

async function handlePlaySound(audio: string | null = null,  volume: number | null = null): Promise<void> {
    if (!audio || !volume) {
        const audioValues = await chrome.storage.sync.get([AUDIO, VOLUME]);
        audio = audioValues[AUDIO] ?? 'alert1.mp3';
        volume = (audioValues[VOLUME] ?? 100) / 100;
    }
    await playAudio(audio, volume);
}

async function handleMessages(message: { target: string; type: any; data?: any; }, sender: chrome.runtime.MessageSender): Promise<void> {
    // Return early if this message isn't meant for the offscreen document.
    if (message.target !== 'background') {
        return Promise.resolve();
    }
    // Dispatch the message to an appropriate handler.
    switch (message.type) {
        case 'play-sound':
            await handlePlaySound();
            sendNotification();
            break;
        case 'show-notification':
            sendNotification();
            break;
        case 'change-alert-type':
                setupTitleAlert();
            break;
        case 'new-studies':
            await handleNewStudies(message.data);
            break;
        case 'resetValues':
            await setInitialValues();
            break;
        case 'keep-tab-alive':
            // Stops Chrome from unloading the Prolific tab to save memory.
            if (sender.tab?.id !== undefined) {
                await chrome.tabs.update(sender.tab.id, {autoDiscardable: false});
            }
            break;
        case 'fast-mode-paused':
            showFastModePausedNotification(message.data);
            break;
    }
}

async function handleNewStudies(studies: Study[]) {
    if (!studies || studies.length === 0) return;
    const settings = await chrome.storage.sync.get([
        SHOW_NOTIFICATION,
        AUDIO_ACTIVE,
        FOCUS_PROLIFIC,
        AUDIO,
        VOLUME,
        USE_OLD,
    ]);
    if (settings[USE_OLD] === true) return;
    // The notification goes first: it must not wait for the sound or be lost with it.
    if (settings[SHOW_NOTIFICATION] ?? true) {
        const byReward = [...studies]
            .sort((a, b) => getFloatValueFromMoneyString(b.reward || "0") - getFloatValueFromMoneyString(a.reward || "0"));
        const named = byReward.length > MAX_NOTIFICATIONS_AT_ONCE ? byReward.slice(0, MAX_NOTIFICATIONS_AT_ONCE - 1) : byReward;
        named.forEach((study, index) => {
            setTimeout(() => sendNotification(study), index === 0 ? 0 : 1000);
        });
        const unnamedCount = byReward.length - named.length;
        if (unnamedCount > 0) setTimeout(() => sendMoreStudiesNotification(unnamedCount), named.length * 1000);
    }
    const alert = playAlertAndFocus(settings);
    await updateCounterAndBadge(studies.length);
    await alert;
}

// Neither step may stop the other, and this never rejects.
async function playAlertAndFocus(settings: Record<string, any>): Promise<void> {
    if (settings[AUDIO_ACTIVE] ?? true) {
        try {
            await playAudio(settings[AUDIO] ?? 'alert1.mp3', (settings[VOLUME] ?? 100) / 100);
        } catch (error) {
            console.error("Prolific Studies Notifier: could not play the alert sound", error);
        }
    }
    if (settings[FOCUS_PROLIFIC] ?? false) {
        try {
            await focusProlific();
        } catch (error) {
            console.error("Prolific Studies Notifier: could not switch to the Prolific tab", error);
        }
    }
}

chrome.runtime.onStartup.addListener(async function(): Promise<void> {
    await setUninstallPage();
    if (await getValueFromStorage(OPEN_PROLIFIC, false)) {
        await chrome.tabs.create({url: "https://app.prolific.com/", active: false});
    }
});

async function initialize() {
    if (await getValueFromStorage(USE_OLD, false)) {
        setupTitleAlert();
    }
}

// The user's own alert sound: chosen in the popup's tab view and kept in storage.local
// as a data: URL. The choice ("custom") syncs, the file does not, so a device without
// it plays the default alert instead.
const DEFAULT_AUDIO = "alert1.mp3";
const CUSTOM_AUDIO_VALUE = "custom";
const CUSTOM_SOUND_KEY = "customSound";
const CUSTOM_SOUND_DATA_URL_PATTERN = /^data:audio\/[\w.+-]+;base64,/;

async function readCustomSoundDataUrl(): Promise<string | null> {
    const result = await chrome.storage.local.get(CUSTOM_SOUND_KEY);
    const dataUrl: unknown = result[CUSTOM_SOUND_KEY]?.dataUrl;
    return typeof dataUrl === "string" && CUSTOM_SOUND_DATA_URL_PATTERN.test(dataUrl) ? dataUrl : null;
}

async function getAlertSource(audio: string): Promise<string> {
    if (audio !== CUSTOM_AUDIO_VALUE) return `/audio/${audio}`;
    return await readCustomSoundDataUrl() ?? `/audio/${DEFAULT_AUDIO}`;
}

async function playAudio(audio: string | null = DEFAULT_AUDIO, volume: number | null): Promise<void> {
    const src = await getAlertSource(audio ?? DEFAULT_AUDIO);
    await setupOffscreenDocument('audio/audio.html');
    const req = {
        src: src,
        volume: volume
    };
    await chrome.runtime.sendMessage({
        type: 'play-sound',
        target: 'offscreen-doc',
        data: req
    });
}

// What a fresh install starts with. Updates fill in any of these that are missing
// (e.g. an install that never ran the first-install setup) without changing
// settings the user already chose.
const DEFAULT_SYNC_SETTINGS: Record<string, unknown> = {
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
const DEFAULT_LOCAL_SETTINGS: Record<string, unknown> = {
    [FAST_MODE_ENABLED_KEY]: false,
    [FAST_MODE_INTERVAL_KEY]: 60,
};

async function setInitialValues(): Promise<void> {
    await chrome.storage.local.set({ [CURRENT_STUDIES]: [], ...DEFAULT_LOCAL_SETTINGS });
    await chrome.storage.sync.set(DEFAULT_SYNC_SETTINGS);
}

async function fillMissingSettings(): Promise<void> {
    await fillMissingIn(chrome.storage.sync, DEFAULT_SYNC_SETTINGS);
    await fillMissingIn(chrome.storage.local, DEFAULT_LOCAL_SETTINGS);
}

async function fillMissingIn(area: chrome.storage.StorageArea, defaults: Record<string, unknown>): Promise<void> {
    const stored = await area.get(Object.keys(defaults));
    const missing: Record<string, unknown> = {};
    Object.keys(defaults).forEach((key) => {
        if (stored[key] === undefined) missing[key] = defaults[key];
    });
    if (Object.keys(missing).length > 0) {
        await area.set(missing);
    }
}

function showFastModePausedNotification(data: { reason?: string; minutes?: number } | undefined): void {
    const minutes = data?.minutes ?? 60;
    const reason = data?.reason === "restricted"
        ? "Your Prolific account has a temporary restriction."
        : "Prolific asked for fewer checks.";
    chrome.notifications.create(FAST_MODE_PAUSED_NOTIFICATION_ID, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL(ICON_URL),
        title: `Fast mode paused for ${minutes} minutes`,
        message: `${reason} New studies still appear every 2 minutes.`,
    });
}

function sendMoreStudiesNotification(count: number): void {
    void chrome.notifications.create(`${UNNAMED_STUDY_NOTIFICATION_PREFIX}more-${Date.now()}`, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL(ICON_URL),
        title: `${count} more new studies`,
        message: "Open the Studies page to see them all.",
        buttons: [{ title: 'Open Studies' }, { title: 'Dismiss' }],
    });
}

function sendNotification(study: Study | null=null): void {
    let title: string = TITLE;
    let message: string = MESSAGE;
    let id: string = `${UNNAMED_STUDY_NOTIFICATION_PREFIX}${Date.now()}`;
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
async function updateBadge(counter: number): Promise<void> {
    await chrome.action.setBadgeText({text: counter.toString()});
    await chrome.action.setBadgeBackgroundColor({color: "#9dec14"});
}

async function updateCounterAndBadge(count: number = 1): Promise<void> {
    await updateBadge(count);
    let counter: number = await getValueFromStorage(COUNTER, 0) + count;
    await chrome.storage.sync.set({ [COUNTER]: counter });
}

async function setupOffscreenDocument(path: string): Promise<void> {
    // Check all windows controlled by the service worker to see if one
    // of them is the offscreen document with the given path
    const offscreenUrl: string = chrome.runtime.getURL(path);
    const existingContexts = await chrome.runtime.getContexts({
        contextTypes: [ContextType.OFFSCREEN_DOCUMENT],
        documentUrls: [offscreenUrl]
    });

    if (existingContexts.length > 0) {
        return;
    }
    if (creating) {
        await creating;
    } else {
        creating = chrome.offscreen.createDocument({
            url: path,
            reasons: [Reason.AUDIO_PLAYBACK],
            justification: 'Audio playback'
        });
        try {
            await creating;
        } finally {
            creating = null;
        }
    }
}

function getFloatValueFromMoneyString(value: string): number {
    const firstWord = value.split(" ")[0];
    if (firstWord.charAt(0) === '£') {
        return parseFloat(firstWord.slice(1));
    } else if (firstWord.charAt(0) === '$') {
        return parseFloat(firstWord.slice(1)) * 0.8;
    } else {
        return 0;
    }
}