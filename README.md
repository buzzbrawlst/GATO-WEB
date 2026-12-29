# GATO website

Plain HTML, CSS and JavaScript. No build step: open `index.html`, or upload the whole folder to any static host
(GitHub Pages, Netlify, Cloudflare Pages, itch.io).

**Things you will want to change are in `assets/js/settings.js`:** your SideQuest link and your news. Every page picks them up.

| Page | What's there | Script |
| --- | --- | --- |
| `index.html` | A face made of keyboard characters that turns into the real 3D Gato. Five games, a keyboard that drops things in a pile, a face that reacts, maps, stickers | `assets/js/face.js` (the big face), `home.js`, `pile.js` |
| `play.html` | 3D playground: run, climb, swing and throw | `assets/js/play.js`, `player.js` (movement), `course.js` (the blocks), `input.js` (controls), `through.js` (see-through walls) |
| `town.html` | The 3D Sandbox: the rainy town, spawning, guns, explosions, ragdoll cats, weather | `assets/js/town/`: `main.js` (buttons, goals, water), `town.js` (light, sky, rain, lake), `toys.js` (everything you spawn), `cats.js`, plus the shared `player.js` |
| `climb.html` | Only Up: the 250 metre climb, with real falls or checkpoints | `assets/js/climb/main.js` (sky, timer, falls, finish), `climb-model.js` and `climb-textures.js` (made in Blender). Loads the town underneath through `assets/js/town/town.js` |
| `sandbox.html` | The side-on physics sandbox (3D cats on a flat stage), then a spawn menu, places in the 3D town, six things to try, controls | `assets/js/ragdoll.js` (the physics sandbox), `sandbox.js` (the rest) |
| `horror.html` | Flashlight game, a monster that only shows in your light, notice board | `assets/js/horror.js`, `board.js` |
| `maps.html` | Map tour with weather, the long fall past the Only Up zones, gallery | `assets/js/maps.js` |
| `stuff.html` | Gato as plain text to copy, stickers, faces, wallpapers | `assets/js/stuff.js` |
| `about.html` | What GATO is, news, what is in it, questions, content warning | `assets/js/about.js` |

Shared: `assets/js/site.js` (menu, sound effects, parallax), `assets/js/gato3d.js` (the 3D cat: arms, faces, lights and props),
`assets/css/site.css` (colours are the variables at the top).

- The cat is your real avatar. `assets/js/model/gato-model.js` is `CatAvatar.fbx` converted for the web (mesh, bones, face shapes, texture at 1024px).
  In your own scripts: `const cat = new Gato3D.Cat({ size: 200 }); cat.mood = "happy"; cat.reach(0, point);`
- The town was modelled in Blender. `assets/js/town/town-model.js` holds the shapes, solid parts and baked light, `town-textures.js` the textures. To add a thing you can spawn, add a line to `LIST` and `SPAWN` in `assets/js/town/toys.js`.
- How long the opening on the home page takes is in `TIMES` in `assets/js/face.js`.
- `assets/img/art` key art, `cats` cut-out sprites, `moods` faces, `gato` poses with see-through backgrounds, `items` things you can spawn, `zones` the climb, `walls` wallpapers, `heads` the toolbar icon, `maps` backgrounds without cats or logo, `props` the spawn bar in the town.
- `assets/fonts/gato-block.woff2` is a pixel font drawn to match the GATO logo. Add `font-feature-settings: "ss01"` for the O with ears.
- Any picture can be built from keyboard characters: `<img data-chars="art/town">` with `pictures.js` and `chars.js` loaded. The name is a key in `pictures.js`, which holds a tiny copy of each picture
  (a page opened straight from disk is not allowed to read its own image files). New picture: shrink it to about 150px, save it as WebP, and add it there as base64. Without a key you just get the normal picture.
- The header and footer are repeated in each page, so change links in all of them.
- The `og:image` links are full URLs to `https://buzzbrawlst.github.io/GATO-WEB/`, because Discord previews need that. If the site moves, change them in every page.

Third-party: three.js r170 (MIT), Rapier 0.14 (Apache 2.0), Matter.js (MIT), licences alongside them. Rubik (SIL Open Font License).
