# Prolific Studies Notifier

![Prolific Studies Notifier: a sound and a desktop notification for every new study](docs/readme/banner.png)

A browser extension that alerts you with a sound and a desktop notification when a new study appears on [Prolific](https://app.prolific.com/). It only notifies: it never joins or reserves studies.

[Chrome Web Store](https://chromewebstore.google.com/detail/prolific-studies-notifier/mlicfddkgjkeajfgkihplfbgpmbonbao?utm_source=ProlificAutomaticStudies-readme) · [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/prolific-studies-notifier/?utm_source=ProlificAutomaticStudies-readme)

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

[![Sponsor on GitHub](https://img.shields.io/badge/Sponsor-GitHub-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/spin311?metadata_source=ProlificAutomaticStudies-readme)

[![Donate with PayPal button](https://www.paypalobjects.com/en_US/i/btn/btn_donateCC_LG.gif)](https://www.paypal.com/donate/?hosted_button_id=4WXEWMN3QGLGY)

### Sponsors

<!-- Cards follow the GitHub Sponsors tiers. Never list a private sponsorship.
     $25 a month (Sponsor, at most two): the first row, added only while someone sponsors at that tier. Their logo
       (or avatar), one line and one direct link, read against the rules on the tier before adding:
       <table>
         <tr>
           <td align="center" valign="top" width="240">
             <sub>Sponsor</sub><br>
             <a href="https://example.com"><img src="LOGO" height="64" alt="NAME"><br><b>NAME</b></a>
             <br><sub>Their line</sub>
           </td>
         </tr>
       </table>
       Remove the row when the sponsorship ends. The same line goes at the end of each release's notes and its Ko-fi
       post: "Sponsored by NAME: their line."
     $15 a month (Champion): a row of its own above the $5 row, added only while someone sponsors at that tier:
       <table>
         <tr>
           <td align="center" valign="top" width="200">
             <a href="https://github.com/LOGIN"><img src="https://avatars.githubusercontent.com/u/ID?v=4&s=240" width="120" height="120" alt="LOGIN"><br><b>LOGIN</b></a>
           </td>
         </tr>
       </table>
       Picture 120px (s=240), name in <b>, cell width 200, optional message and link. Their name also goes in the
       thank-you line at the end of each release's notes: "Thanks to NAME for sponsoring."
     $5 a month: picture 64px (s=128), name in <sub>, cell width 96. Name and picture only.
     Past sponsors, $50 or more once (GitHub Sponsors or PayPal): picture 96px (s=192), name in <b>, cell width 180,
       optional message and link. A PayPal donor without a GitHub name gets a card without a picture.
     Messages and links come through svitspindler.com/contact or a PayPal note. One short line in the sponsor's words,
       read before adding. Put it after the name's </a>:
       <br><sub>Their message</sub><br><sub><a href="https://example.com">example.com</a></sub>
     Every <td> gets valign="top" so the cards in a row line up. -->

Thank you to everyone who sponsors these extensions. [Become a sponsor](https://github.com/sponsors/spin311?metadata_source=ProlificAutomaticStudies-readme).

<table>
  <tr>
    <td align="center" valign="top" width="96">
      <a href="https://github.com/ThudMackie"><img src="https://avatars.githubusercontent.com/u/354200217?v=4&s=128" width="64" height="64" alt="ThudMackie"><br><sub>ThudMackie</sub></a>
    </td>
  </tr>
</table>

#### Past sponsors

<table>
  <tr>
    <td align="center" valign="top" width="180">
      <a href="https://github.com/Borsckor"><img src="https://avatars.githubusercontent.com/u/131564239?v=4&s=192" width="96" height="96" alt="Borsckor"><br><b>Borsckor</b></a>
    </td>
  </tr>
</table>

#### What sponsors get

- $5 a month (Backer): your name and avatar in this list, in all three extension READMEs.
- $15 a month (Champion): the biggest personal card in this section (your avatar, your name in bold, a short message and a link to you) and your name in the thank-you line of every release's notes.
- $25 a month (Sponsor), for an app, game, tool or company: your logo, one line and one link at the top of this section, marked "Sponsor", and the same line in every release's notes and its Ko-fi post. At most two at a time. I review each one first; the tier lists what I don't accept.
- $50 once, through [GitHub Sponsors](https://github.com/sponsors/spin311?metadata_source=ProlificAutomaticStudies-readme) or [PayPal](https://www.paypal.com/donate/?hosted_button_id=4WXEWMN3QGLGY): a card under Past sponsors, with a short message and a link.

Send your message and link, or your logo for the Sponsor tier, through the [contact form](https://svitspindler.com/contact) or in the PayPal note. I review each one before adding it.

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
