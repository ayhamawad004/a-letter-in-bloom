# A letter in bloom

An envelope closed with a heart. Break the seal, the letter slides out and types itself; let the letter go, and it comes apart into its own characters and becomes a rose.

Everything on screen is woven from typed letters. The envelope is made of the words of the letter, the heart is made of a name, and the rose is built from those same characters. Beside it scrolls the code that is drawing it: the panel loads the real `js/scene.js` and follows along section by section.

Live: https://ayhamawad004.github.io/a-letter-in-bloom/

Plain HTML, CSS, JavaScript and WebGL. No framework, no build step, no runtime dependencies, no tracking.

## Run it

Requires Node 18 or newer.

```bash
npm start        # http://127.0.0.1:5173
```

Any static server works. Opening `index.html` straight from disk does not, because browsers block JavaScript modules on `file://`.

## Make it yours

All the words live in [`js/letter.js`](js/letter.js): the greeting, the lines of the letter, the caption over the rose and the last line of code. Keep the letter to one to four lines of about 30 characters, in a Latin alphabet (joined scripts such as Arabic would need a different text renderer).

## Deploy

The repository is the website, so any static host works as is. On GitHub Pages: **Settings > Pages > Deploy from a branch > `main` / `(root)`**.

The page asks search engines not to index it. On a public repository, both the code and the page can still be seen by anyone who has the link.

## Test

```bash
npm install
npm test                               # the local files
npm test -- https://example.com/       # a deployed copy
npm test -- --only=phone               # matching scenarios only
```

The suite plays the whole story in installed Google Chrome: mouse, touch, keyboard, replay, refresh, resize, sound, reduced motion, a lost graphics context, no WebGL, a missing font, no JavaScript, and six more screen sizes. Screenshots go to `tests/output/`.

## Structure

| File | What it does |
| --- | --- |
| `js/letter.js` | The words |
| `js/scene.js` | Shapes and motion of every character; also the text shown on screen |
| `js/gl.js` | WebGL renderer |
| `js/main.js` | Story, layout and interaction |
| `js/petals.js` | Loose petals and dust |
| `js/code.js` | The code panel |
| `js/sound.js` | Music, synthesised in the browser |

## Credits

Inspired by a "love letter in Python" reel by kinet.dev; this is an independent implementation with its own code. The rose surface adapts Paul Nylander's well-known parametric rose. Set in [Xanh Mono](https://github.com/yellow-type-foundry/xanhmono), under the SIL Open Font License (`fonts/OFL.txt`).
