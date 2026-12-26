# Chrome Web Store listing

Item ID: `mnnmkdhbbidbidcdnniknpjnckajmlbl`. Version 1.0.0 was submitted for review on 2026-12-13 and published; 1.0.1 was submitted on 2026-12-20 and published; 1.1.0 was submitted on 2026-12-26.

Everything the developer console asks for, in the order of its tabs. The name and the short
description come from `extension/_locales/*/messages.json` (`extName`, `extDescription`).

## Store listing

**Category:** Tools. **Language:** English, with a Russian listing added.

### Description (English)

Select text on any page and read it in every language you keep, in one answer.

Polyglot sends the selection to the language model you choose and shows the translations side by
side in a small note by the text: English, Russian, German, Japanese, all of them at once, in the
order you set. The language the text is already in is left out.

• One click. A small button appears where you let go of the selection. You can have the note open
  right away instead, or keep the page clean and use the right-click menu or Alt+Shift+T.
• A dictionary for short input. For a word or a phrase, up to three other translations show under
  the main one.
• Readable Chinese, Japanese and Korean. Translations into them come with pinyin, Hepburn or
  Revised Romanization.
• Wrong source language? Pick the right one from the note and it translates again.
• History. The last five translations are a click away in the toolbar window, and a full history
  page has search. It stays in your browser and can be turned off.
• Your own model. Gemini (Google AI Studio gives a free key), OpenAI, Anthropic, or any
  OpenAI-compatible server: OpenRouter, Groq, Ollama, LM Studio.

Private by design: there is no Polyglot server. Your key stays in this browser and goes only to the
provider you picked; the text you translate goes only there too. Error reports, without your text,
can be turned off.

The interface speaks English, Russian, German, French, Spanish, Italian, Portuguese, Dutch, Polish,
Turkish, Swedish, Danish, Norwegian, Finnish, Japanese, Korean and Chinese.

### Description (Russian)

Выделите текст на любой странице и прочитайте его сразу на всех своих языках, одним ответом.

Polyglot отправляет выделенное в выбранную вами языковую модель и показывает переводы рядом, в
небольшой заметке у текста: английский, немецкий, японский — все сразу, в вашем порядке. Язык
оригинала скрыт.

• Один клик. Кнопка появляется там, где вы отпустили мышь. Можно открывать перевод сразу или
  оставить страницу чистой и пользоваться контекстным меню и Alt+Shift+T.
• Словарь для коротких фраз. Для слова или фразы под основным переводом — до трёх других.
• Китайский, японский и корейский с транскрипцией: пиньинь, Хепбёрн, новая романизация.
• Язык оригинала определился неверно? Выберите правильный прямо в заметке — перевод обновится.
• История. Пять последних переводов — в окне на панели, вся история с поиском — на отдельной
  странице. Хранится только в браузере, её можно отключить.
• Своя модель. Gemini (бесплатный ключ в Google AI Studio), OpenAI, Anthropic или любой
  OpenAI-совместимый сервер: OpenRouter, Groq, Ollama, LM Studio.

Никакого сервера Polyglot нет. Ключ хранится в этом браузере и уходит только выбранному
провайдеру; текст для перевода — тоже только ему. Отчёты об ошибках — без вашего текста, их можно
отключить.

### Images

- Icon: `extension/icons/icon128.png`.
- Screenshots, 1280×800: `store/screenshots/*.png` (made by `tests/store.mjs`).
- Small promo tile, 440×280: `store/promo-small.png`.

## Privacy practices

**Single purpose:** Translate text the user selects on a web page into the user's list of
languages through the language model the user chooses.

**Permission justifications:**

- `storage` — keeps the settings, the language list, the API key (local only) and the history of
  translations.
- `contextMenus` — adds "Translate" to the right-click menu for selected text.
- `scripting` — when the toolbar window opens, reads the text selected in the current tab so it
  can be translated there; and when the right-click menu or the shortcut is used in a tab that was
  open before the extension was installed, adds the translation note to that tab.
- `activeTab` — gives that one read access to the current tab, only after the user opens the
  window or uses the shortcut.
- Host permissions (`generativelanguage.googleapis.com`, `api.openai.com`, `api.anthropic.com`,
  `openrouter.ai`, `api.groq.com`, `localhost`, `127.0.0.1`) — the model providers the user can
  choose; the request with the text and the user's own key goes straight there.
- Optional host permissions (`https://*/*`, `http://*/*`) — asked only when the user enters the
  address of another OpenAI-compatible server, for that address.
- Content script on all pages — shows the translate button and the translation by the selection on
  any page the user reads.

**Remote code:** No. All code is in the package.

**Data usage:** Website content — the selected text, sent to the model provider the user chose, to
translate it. Authentication information — the user's API key, kept in the browser and sent only to
that provider. Error reports (what failed, provider, model, versions; never the text, translations
or keys) go to the developer's Sentry project and can be turned off; no analytics.

Certify: not sold to third parties; not used for unrelated purposes; not used for creditworthiness
or lending.

**Privacy policy:** https://gist.github.com/svobnick/0de5a94e47adb480e26e76c426623fa1 (public gist of `store/privacy.md`; edit both together)

## Distribution

Public, all regions, free.
