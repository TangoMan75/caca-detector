![GH language](https://img.shields.io/github/languages/top/TangoMan75/caca-detector)
[![GH release](https://img.shields.io/github/v/release/TangoMan75/caca-detector)](https://github.com/TangoMan75/caca-detector/releases)
![GH license](https://img.shields.io/github/license/TangoMan75/caca-detector)
![GH stars](https://img.shields.io/github/stars/TangoMan75/caca-detector)
[![Chrome Extension CI](https://github.com/TangoMan75/caca-detector/workflows/Chrome%20Extension%20CI/badge.svg)](https://github.com/TangoMan75/caca-detector/actions/workflows/chrome-extension.yml)
![Visitors](https://api.visitorbadge.io/api/visitors?path=https%3A%2F%2Fgithub.com%2FTangoMan75%2Fcaca-detector&labelColor=%23697689&countColor=%2337d67a&style=flat)

Caca Detector
=============

<img src="./public/images/pile_of_poo_notification.png" align="left" width="96" style="margin-right: 1em">

**Catch the Code Slip-Ups Before Your Users Do**

**Caca Detector** is a Chrome extension that displays a notification when it detects the word _"caca"_ on a web page.
A project inspired by a good friend of mine. 😉

<br clear="left">

🌐 [tangoman75.github.io/caca-detector](https://tangoman75.github.io/caca-detector/)

🚀 Features
-----------

- 💩 Scans web pages for the word _"caca"_.
- 💩 Ignores false positives such as base64 data, data URIs, URLs, hashes, and words that merely contain _"caca"_ like _"cacahuete"_.
- 💩 Displays a _"pile of poo"_ emoji on the page and changes the extension icon when a match is found.
- 💩 Real-time alerts when _"caca"_ appears on any page.
- 💩 Keeps a bounded log: 30 days by default, configurable to 7, 30, 90 days, or no expiry.
- 💩 Great for teams that value clean, professional code.
- 💩 Guaranteed to cause at least one awkward chuckle.

🤔 Why "Caca Detector"?
-----------------------

Developers are human. And code is often frustrating.

And sometimes we leave behind little messages like _"here"_, _"test"_, or _"foobar"_ in the code instead of using the _"console.log()"_ function or debugging tools.

And, in moments of peak frustration, **"caca"**.

The problem is when we forget to remove those messages, and they end up in production. Which inevitably causes a rather embarrassing comedic effect. You wouldn't believe how often this happens !!!

This Chrome extension scans webpages for those accidental gems and gently notifies you when they've slipped into production. Whether you're a quality control crusader or just appreciate the comedy of human error, **Caca Detector** is here to save face (and maybe your job).

📦 Installation
---------------

1. Go to the [Caca Detector](https://chromewebstore.google.com/detail/caca-detector/bdignjhbkmhmekpkdgdhgjgegghpbcde) page on the Chrome Web Store.
2. Click on the `Add to Chrome` button.
3. Click on the `Add extension` button on the confirmation popup.

🛠️ Usage
--------

1. 🌐 Browse any web page.
2. <img src="./public/images/pile_of_poo_notification.png" alt="Caca Icon" width="18" /> If the extension detects _"caca"_ anywhere on the page or in the code, the _"pile of poo"_ icon in the toolbar will display a red spot.
3. A _"pile of poo"_ emoji will appear on the page, click on it to make it go away.
![Caca detected](./docs/assets/screenshot_caca_detected.png)
4. You can also open the extension popup to review detections for the current page, click visible matches to scroll to and highlight them, access the logs, or toggle the on-page animation.
![Popup](./docs/assets/screenshot_popup.png)
5. The extension will also log the occurrences in the <code>📜 Logs</code> panel, where you can choose how long logs are kept and clear all logs.
![Log Page](./docs/assets/screenshot_options.png)

🛠️ Developpement
----------------

1. Clone this repository:

```bash
git clone https://github.com/TangoMan75/caca-detector.git
```

2. You need to have [Node.js](https://nodejs.org/) installed.
3. Install dependencies and build the extension:

```bash
npm install
npm run build
```

   Use `npm run dev` to rebuild automatically while developing.

   To generate a distributable zip archive for the Chrome Web Store, run:

```bash
npm run package
```

   This builds the extension and writes `release/caca-detector-<version>.zip`.

4. Go to Chrome [Extensions](chrome://extensions) panel.
5. Enable `Developer mode`
6. Click `Load unpacked` button and select the generated `dist` folder.
7. Run unit tests to ensure everything is working correctly:

```bash
npm test
```

✅ How to test ?
----------------

1. Visit https://github.com/TangoMan75/caca-detector
2. A _"pile of poo"_ emoji should appear on the page.
3. The _"pile of poo"_ icon in the toolbar should display a red spot.
4. Click on the _"pile of poo"_ emoji to make it disapear.

🤝 Contributing
---------------

Thank you for your interest in contributing to **Caca Detector**.

Please review the [code of conduct](./CODE_OF_CONDUCT.md) and [contribution guidelines](./CONTRIBUTING.md) before starting to work on any features.

If you want to open an issue, please check first if it was not [reported already](https://github.com/TangoMan75/caca-detector/issues) before creating a new one.

📜 License
----------

Copyrights (c) 2025 &quot;Matthias Morin&quot; &lt;mat@tangoman.io&gt;

[![License](https://img.shields.io/badge/Licence-MIT-green.svg)](LICENSE)
Distributed under the MIT license.

If you like **Caca Detector** please star, follow or tweet:

[![GitHub stars](https://img.shields.io/github/stars/TangoMan75/caca-detector?style=social)](https://github.com/TangoMan75/caca-detector/stargazers)
[![GitHub followers](https://img.shields.io/github/followers/TangoMan75?style=social)](https://github.com/TangoMan75)
[![Twitter](https://img.shields.io/twitter/url?style=social&url=https%3A%2F%2Fgithub.com%2FTangoMan75%2Fcaca-detector)](https://twitter.com/intent/tweet?text=Wow:&url=https%3A%2F%2Fgithub.com%2FTangoMan75%2Fcaca-detector)

... And check my other cool projects.

👋 Let's Build Your Next Project Together !
-------------------------------------------

Clean code. Clear communication.

From first sketch to final launch, I've got your back.

[![tangoman.io](https://img.shields.io/badge/✉️%20Get%20in%20touch%20now%20!-FD9400?style=for-the-badge)](https://tangoman.io)
