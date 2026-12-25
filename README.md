# Polyglot

A Chrome extension that translates the selected text on a page through an LLM, into every saved
language at once — the old Google Translate bubble, with your own model behind it.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/mnnmkdhbbidbidcdnniknpjnckajmlbl)**
— works in Chrome, Brave, Edge and other Chromium browsers.

[![Polyglot in 75 seconds: a paragraph and a word translated into several languages at once, the settings, the toolbar window](docs/demo.gif)](docs/demo.mp4)

*The full video: [docs/demo.mp4](docs/demo.mp4). It runs on a mock model; in use, the model you
choose answers.*

## Why

Polyglot is inspired by Google's own Google Translate extension for Chrome: select a word, click,
read the translation in a bubble. That extension has gone years without real updates and still
translates into one language at a time. Polyglot keeps the gesture and puts a language model of
your choice behind it, answering in all your languages at once.

It is a non-commercial project: free, with no ads, no accounts, no tracking and no server of its
own. You bring the model and the key; the text goes from your browser straight to that provider.
When something breaks, an error report without your text goes to the developer's Sentry project;
the settings turn it off ([privacy policy](store/privacy.md)).
Polyglot is not affiliated with Google.

## Features

- Select text and a button appears beside it; click it for a bubble with the translations into
  all your languages. It can also open right after selecting.
- One request covers every language. The translation into the source language is hidden.
- For single words and short phrases, other translations are shown, as in a dictionary.
- Listen and copy buttons on every translation.
- Context menu "Translate «…»" and the `Alt+Shift+T` shortcut.
- The toolbar popup translates typed text, and picks up the page selection by itself.
- A history of translations, kept in the browser: the last five in the popup, all of them with
  search on a page of their own. It can be turned off in the settings.
- The interface follows the browser's language: English, Russian, German, French, Spanish,
  Italian, Portuguese, Dutch, Polish, Turkish, Swedish, Danish, Norwegian, Finnish, Japanese,
  Korean and Chinese (simplified and traditional).

## Providers

| Provider | Price | Key |
|---|---|---|
| Google Gemini | free tier | https://aistudio.google.com/apikey, or "Sign in with Google" ([setup](docs/google-sign-in.md)) |
| OpenRouter | free `:free` models | https://openrouter.ai/keys |
| Groq | free tier | https://console.groq.com/keys |
| Ollama, LM Studio | local, no key | — |
| OpenAI | paid API | https://platform.openai.com/api-keys |
| Anthropic | paid API | https://console.anthropic.com/settings/keys |

A ChatGPT or Claude subscription (free or paid) does not include an API key; the API is a separate
product, and their sites cannot be used by an extension. The easiest free option is Gemini.

Ollama answers the extension only when started as
`OLLAMA_ORIGINS="chrome-extension://*" ollama serve`.

## Install for development

1. Open `chrome://extensions` and turn on Developer mode.
2. Load unpacked → choose the `extension/` folder.
3. The settings page opens by itself: pick a provider, paste the key, press "Check".

## Test

```sh
cd tests && npm install && npm run e2e
```

Runs Playwright's Chromium (`npx playwright install chromium`, or set `CHROME_PATH`) with the
extension against a mock OpenAI-compatible server, walks through the bubble, the popup and the
settings page in English and in Russian, and saves screenshots to `tests/shots/<locale>/`.

`npm run demo` records a short captioned video of the extension on the same mock to
`tests/shots/demo/polyglot-demo.mp4` (needs `ffmpeg`; `LOCALE=en` for English). The one in
`docs/` is that video in English, with `docs/demo.gif` cut from its first scenes.

## License

[MIT](LICENSE). The Chrome Web Store build is the same code, packaged by `scripts/package.py`.
