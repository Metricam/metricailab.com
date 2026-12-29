# Token Counter

Free tool at metricailab.com/tools/token-counter. Paste text and see token counts for Claude, GPT, Gemini, Ayb, DeepSeek and Qwen, with the text coloured token by token. Runs entirely in the browser: no backend, no API keys, the text never leaves the page.

- index.html, style.css, app.js: the page. CONFIG at the top of app.js has the lead form endpoint and (hidden) links to other tools.
- engine.js: counting. Exact for GPT (o200k), Ayb, DeepSeek V4 and Qwen3. Gemini uses the Gemma 3 tokenizer (very close). Claude is an estimate scaled from the GPT count by kind of text, calibrated with Anthropic's count_tokens on Claude Sonnet 5.6 (factors in engine.js).
- vendor/: gpt-tokenizer 4.1.2 (MIT, o200k only, bundled) and @huggingface/tokenizers 0.3.0 (Apache 2.0).
- tok/: tokenizer files as JS modules (Ayb 0.5, DeepSeek V4, Qwen3, Gemma 3).
