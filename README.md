# gh0sting.dev

The source of [gh0sting.dev](https://gh0sting.dev), written in [Blood](https://blood-lang.org).

## What to edit

| File | What it is |
| --- | --- |
| `src/page/content.blood` | The texts under the pictures, the skills, and the parts of the track |
| `src/page/page.blood` | The front page |
| `src/page/projects.blood` | The pages for Ghost and PullPatrol |
| `src/page/winrust.blood` | The page for WinRust |
| `src/page/game.blood` | The phone, the tablet and the jokes in the game |
| `src/page/now.blood` | Everything that updates itself |
| `src/collect.mjs` | Gets those numbers from GitHub and writes `src/now.json` |
| `src/page/support.blood` | The part about supporting me. The plans and the payment links are in `content.blood` |
| `src/page/frame.blood` | What all pages share: menu, lamp and footer |
| `src/wall/` | The blood: the handwriting, the drops and the light. Becomes `wall.wasm` |
| `src/city/` | The rainy city behind the fogged window |
| `src/tekk/` | The music and the speakers |
| `src/read/` | The rules of the game, Left on read |
| `style.css` | Colors and layout |
| `wall.js` | Connects the wall and the lamp to the browser |
| `rooms.js` | Connects the city and the music to the browser |
| `city.js` | Builds the city on its own thread, so scrolling stays smooth |
| `game.js`, `winrust.js` | The same for the game, and for the race on the WinRust page |
| `img/`, `font/` | Pictures and the typeface |
| `CNAME` | Connects the site to the domain, so keep it |

The `.html` and `.wasm` files are built. Change the Blood source instead, or the next build overwrites your edit.

## What updates itself

A workflow asks GitHub for new numbers and publishes the site again. It's planned three times an hour, but GitHub starts such runs late and skips some when it's busy:

- Lines of code and languages, in my public projects and in my merged WinRust pull requests. Copies like WinRust-Hybrid, generated files and empty lines don't count.
- My WinRust pull requests, with their original titles.
- My contributions, day by day.
- Versions and releases of Ghost, PullPatrol and WinRust, and WinRust's stars and downloads. Only WinRust.exe counts, in all versions. GitHub's own total is bigger, because it includes the small files WinRust reads to look for updates.

To count private projects too, make a token that may read them and save it as the repository secret `STATS_TOKEN`. Only the total and the languages show up on the site, never a name.

To get new numbers by hand, run `GH_TOKEN=$(gh auth token) node src/collect.mjs` and build. GitHub pauses the schedule after 60 days without a commit. You get an email, and can turn it on again under Actions.

## Build it yourself

You need Blood 0.0.24, a Clang that can make WebAssembly, and `wasm-ld`.

```sh
cd src
blood check
for name in wall city tekk read; do
  blood build $name.root --target wasm32-unknown-unknown --emit cdylib --opt 3 -o ../$name.wasm
done
blood run page.main
```

Then open the folder with a local web server. The links to `/ghost`, `/pullpatrol` and `/winrust` need one that adds `.html` by itself, like GitHub Pages does.

## Credits

The mascot on the orange band belongs to [HuhDept](https://github.com/HuhDept). The typeface is Hanken Grotesk, under the [Open Font License](font/OFL.txt).
