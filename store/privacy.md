# Polyglot — privacy policy

*Effective December 26, 2026*

Polyglot is a Chrome extension that translates the text you select. It has no server of its own:
the developer receives nothing you translate, no keys, no usage statistics and no analytics. The
one thing that does reach the developer is a report when something fails, described below.

## What leaves your browser

When you ask for a translation, the text you selected or typed and the list of languages you keep
are sent to the model provider you chose in the settings, together with your API key, and to no
one else:

- Google Gemini (`generativelanguage.googleapis.com`),
- OpenAI (`api.openai.com`),
- Anthropic (`api.anthropic.com`),
- or a server whose address you entered yourself, such as OpenRouter, Groq, or Ollama and LM
  Studio running on your own computer.

That provider handles the request under its own terms and privacy policy. Nothing is sent until
you click the translate button, use the menu or the shortcut, or turn on translating right after
selecting.

## Error reports

When the model's answer cannot be used (even if a second try then works), when a provider refuses
the answer format the extension asks for, or when the extension itself breaks, a report is sent to
[Sentry](https://sentry.io), the service the developer reads errors in. It carries:

- what failed, and the place in the extension's code;
- the provider and the model, and for a server you entered yourself only whether it is
  OpenRouter, Groq, one on your computer or another;
- for an unreadable answer, its length and its punctuation, with every word replaced by the
  letter "a";
- the versions of the extension and the browser, your operating system and interface language.

It never carries the text you translate, the translations, your API keys or the address of the
page. Sentry receives your IP address with the request, as any server does; the report carries a
blank address in its place, so neither yours nor your city is recorded with it. Reports are on by
default; turn them off in the settings.

## What stays in your browser

- **API keys** are kept in the extension's local storage on this device and are not synced.
- **Settings** (provider, model, languages, when to show the button) are kept in the browser's
  extension storage, which your browser may sync between your own devices if you use its sync.
- **History of translations** is kept locally, up to the last 200. You can delete any entry, clear
  it all, or turn it off in the settings.

Removing the extension deletes all of it.

## Reading pages

The extension runs on the pages you visit only to notice a text selection and show the translate
button next to it. It does not read, store or send the rest of the page.

## Changes and contact

If this policy changes, the new version will be posted here with a new date. Questions:
svobnick@gmail.com.
