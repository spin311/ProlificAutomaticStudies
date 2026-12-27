# Prolific Studies Notifier

![Prolific Studies Notifier: a sound and a desktop notification for every new study](docs/readme/banner.png)

A browser extension that alerts you with a sound and a desktop notification when a new study appears on [Prolific](https://app.prolific.com/). It only notifies: it never joins or reserves studies.

[Chrome Web Store](https://chromewebstore.google.com/detail/prolific-studies-notifier/mlicfddkgjkeajfgkihplfbgpmbonbao?utm_source=ProlificAutomaticStudies-readme) · [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/prolific-studies-notifier/?utm_source=ProlificAutomaticStudies-readme)

<!-- sponsor-line:start -->
<sub>Sponsored by <a href="https://store.steampowered.com/app/3422100/Neon_Hyperdrive/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=sponsor&amp;utm_content=spin311">Neon Hyperdrive</a> (a game on Steam) · <a href="#become-a-sponsor">Become a sponsor</a></sub>
<!-- sponsor-line:end -->

It needs an open Prolific tab, which can stay in the background.

## Features

- Six alert sounds or your own audio file, with adjustable volume.
- Desktop notifications with reward, hourly rate, duration and researcher. When several studies appear at once, the highest-paying comes first.
- Filters for minimum reward, hourly rate and duration, and keywords to skip in study or researcher names.
- Optional single alert per study.
- A study list with search, sorting, saved studies, remaining places and CSV export. Studies you have taken are marked.
- Detects studies that appear only in Prolific's Projects tab.
- Keeps the Prolific tab active and reloads it if it stops refreshing.
- Optional fast mode (unofficial, off by default): checks every 60 seconds and pauses if Prolific limits your account.
- Can open Prolific when the browser starts.

<p>
  <img src="docs/readme/screenshot-2-studies.png" width="49%" alt="Study list with sorting and search">
  <img src="docs/readme/screenshot-3-settings.png" width="49%" alt="Alert and checking settings">
</p>
<p>
  <img src="docs/readme/screenshot-4-filters.png" width="49%" alt="Filters for minimum pay and keywords">
  <img src="docs/readme/screenshot-1-alert.png" width="49%" alt="Desktop notifications for new studies">
</p>

## Setup

1. Open Prolific and keep the Studies page open in a tab.
2. Click Test in the popup to check the sound and the notification.

If notifications don't appear, allow them for your browser in the operating system: Settings > System > Notifications on Windows, System Settings > Notifications on macOS.

<details>
<summary>Notification settings screenshots</summary>

![Notification settings in Chrome](docs/imgs/enableGoogle.png)
![Notification settings in Windows](docs/imgs/enableWindows.png)

</details>

## Privacy

The extension reads only the Prolific page you have open. It makes no network requests and has no analytics or tracking. Settings stay in your browser, and a custom sound stays on the device where you added it. Permissions: storage, notifications and app.prolific.com, plus offscreen on Chrome to play sounds. On uninstall, a feedback page on svitspindler.com opens with the extension version and browser in its address (on Chrome also the browser language and install date). "Report a problem" in the popup opens a GitHub issue form with the version, browser and settings (numbers only, never your blocked words): Chrome fills them in, Firefox copies them for you to paste. Nothing is sent unless you submit the issue yourself.

## Support

I maintain Prolific Studies Notifier in my spare time. Sponsorships and donations help keep it free, and so do ratings on the [Chrome Web Store](https://chromewebstore.google.com/detail/prolific-studies-notifier/mlicfddkgjkeajfgkihplfbgpmbonbao?utm_source=ProlificAutomaticStudies-readme) and [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/prolific-studies-notifier/?utm_source=ProlificAutomaticStudies-readme).

[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor-GitHub-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/spin311?metadata_source=ProlificAutomaticStudies-readme) [![Donate with PayPal](https://img.shields.io/badge/Donate-PayPal-0070ba?style=for-the-badge&logo=paypal&logoColor=white)](https://www.paypal.com/donate/?hosted_button_id=4WXEWMN3QGLGY)

<!-- sponsors:start: written daily from GitHub Sponsors and the marketing workspace's sponsor-extras.json.
     Edits between the markers are overwritten. -->

<h4 align="center">Sponsors</h4>

<p align="center">
  <a href="https://store.steampowered.com/app/3422100/Neon_Hyperdrive/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=sponsor&amp;utm_content=spin311"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/neon-hyperdrive-dark.png"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/neon-hyperdrive.png" height="80" alt="Neon Hyperdrive"></picture></a><br>
  <b>Neon Hyperdrive</b> · a game on Steam<br>
  An action game where every level is a playable music video.<br>
  <a href="https://store.steampowered.com/app/3422100/Neon_Hyperdrive/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=sponsor&amp;utm_content=spin311"><img src="https://img.shields.io/badge/Wishlist%20on%20Steam-1b2838?style=for-the-badge&amp;logo=steam&amp;logoColor=white" alt="Wishlist on Steam"></a>
</p>

<h4 align="center">Champions</h4>

<p align="center">
  <a href="https://github.com/Angelwolf97"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/people/champion-Angelwolf97.svg" width="152" alt="Angelwolf97"></a>
</p>

<h4 align="center">Backers</h4>

<p align="center">
  <a href="https://github.com/ThudMackie"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/people/backer-ThudMackie.svg" width="104" alt="ThudMackie"></a>
  <a href="https://github.com/Mryhc"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/people/backer-Mryhc.svg" width="104" alt="Mryhc"></a>
  <a href="https://github.com/jpguz"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/people/backer-jpguz.svg" width="104" alt="jpguz"></a>
</p>

<h4 align="center">Past sponsors</h4>

<p align="center">
  <a href="https://github.com/Borsckor"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/people/past-Borsckor.svg" width="120" alt="Borsckor"></a>
  <a href="https://github.com/taka0405"><img src="https://raw.githubusercontent.com/spin311/epic-free-games-claim/main/docs/readme/sponsors/people/past-taka0405.svg" width="120" alt="taka0405"></a>
</p>

<!-- sponsors:end -->

### Become a sponsor

My extensions are free, and they never show sponsors. Sponsors pay for the time it takes to keep them working. You are credited in the READMEs of all three.

| Tier | What you get |
|---|---|
| **Backer**<br>$5&nbsp;a&nbsp;month | Your picture and name under Backers |
| **Champion**<br>$15&nbsp;a&nbsp;month | A bigger picture under Champions, with a short message and a link to you, and a thank-you in every release's notes |
| **Sponsor**<br>$100&nbsp;a&nbsp;month | For an app, game, tool or company: your logo, one line and a link at the top of the list and in every release's notes and its Ko-fi post. At most three at a time |
| **Big thanks**<br>$50&nbsp;once | Your picture under Past sponsors for good, with a short message and a link. Also through [PayPal](https://www.paypal.com/donate/?hosted_button_id=4WXEWMN3QGLGY) |

**[Choose a tier on GitHub Sponsors](https://github.com/sponsors/spin311?metadata_source=ProlificAutomaticStudies-readme)**

Send your message, link or logo through the [contact form](https://svitspindler.com/contact) or in the PayPal note. I read each one before adding it. For the Sponsor tier, ask first: I review every sponsor, and the tier lists what I don't accept.

## Development

The code exists once per browser, in `chrome/` and `firefox/`. TypeScript sources in `src/` compile with `tsc` into `dist/`, and `prod/` holds the extension as shipped, with a copy of `dist/`.

To load it, choose Load unpacked with `chrome/prod` on `chrome://extensions` (Developer mode on), or load `firefox/prod/manifest.json` from `about:debugging` in Firefox.

```bash
node --test tests/                 # tests against both compiled builds
npx web-ext lint -s firefox/prod   # Firefox checks
```

## License

[MIT License](LICENSE). It applies to every version, including those that shipped without a license file or under the PolyForm Noncommercial License 1.0.0 (4.1.0 to 4.2.2).

## Contact

Something not working? Press **Report a problem** at the bottom of the popup. Otherwise [spin311pro@gmail.com](mailto:spin311pro@gmail.com) or [GitHub issues](https://github.com/spin311/ProlificAutomaticStudies/issues).
