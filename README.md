# gh0sting.dev

The source of [gh0sting.dev](https://gh0sting.dev), written in [Blood](https://blood-lang.org).

## What to edit

| File | What it is |
| --- | --- |
| `src/page/content.blood` | The texts under the pictures, and the list of pull requests |
| `src/page/page.blood` | The rest of the page. Writes `index.html` |
| `src/wall/` | The blood: the handwriting, the drops and the light. Becomes `wall.wasm` |
| `style.css` | Colors and layout |
| `wall.js` | Connects the wall to the browser |
| `img/`, `font/` | Pictures and the typeface |
| `CNAME` | Connects the site to the domain, so keep it |

`index.html` and `wall.wasm` are built files. Change the Blood source instead, or the next build overwrites your edit.

The download buttons look up the newest release by themselves. If GitHub doesn't answer, they show the version written in `page.blood` and link to the release page.

## Build it yourself

You need Blood 0.0.24, a Clang that can make WebAssembly, and `wasm-ld`.

```sh
cd src
blood check
blood build wall.root --target wasm32-unknown-unknown --emit cdylib --opt 3 -o ../wall.wasm
blood run page.main
```

Then open the folder with any local web server.

## Credits

The mascot on the orange band belongs to [HuhDept](https://github.com/HuhDept). The typeface is Hanken Grotesk, under the [Open Font License](font/OFL.txt).
