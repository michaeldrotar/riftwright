# Riftwright

A browser game about building mechs and holding the line against alien rifts. Put a mech together in the bay, pick a front and stay on it for twenty minutes: weapons fire on their own, you do the moving, and upgrades arrive while you fight. A mech that goes down loses parts. Designs, training and mastery stay.

## Run

```sh
npm install
npm run dev    # http://localhost:5290/play
```

`npm run build` writes the site to `dist`. `npm start` previews that build at the local address above. [stay-put-games](https://github.com/michaeldrotar/stay-put-games#publishing) publishes `main` to [riftwright.stayputgames.com](https://riftwright.stayputgames.com) every night. The homepage is at `/` and the game is at [`/play`](https://riftwright.stayputgames.com/play), which also opens and plays without internet after one visit, from the [copy that Stubworks keeps](https://github.com/michaeldrotar/stubworks#play-without-internet) in the browser.

## Controls

| | Gamepad | Keyboard and mouse | Touch |
| --- | --- | --- | --- |
| Move | Left stick | WASD, arrows, or hold left click | Drag anywhere |
| Abilities | Left, bottom, right and top button | Space Q E R | Buttons |
| Take an upgrade | D-pad left, up, right | 1 2 3 | Tap the card |
| Reroll | D-pad down | 4 | Button |
| Map, pause | Left and right middle button | Tab, Esc | Buttons |
| Mute | In settings | M | In settings |

Menus work with a stick or D-pad, arrow keys, mouse or touch. On a Nintendo controller the right button (A) confirms and the bottom one (B) goes back. On all others the bottom one confirms and the right one goes back. The game shows the names that are on the controller in use. Esc and the right middle button close what is open or go back a step. On the title and in the workshop they open the settings when there is nothing left to close.

## A run

- Quests start at 2, 5, 10 and 15 minutes. The boss arrives at 20.
- Each front has three bosses. The one from its story comes until it is beaten, then any of them but the last. Aliens keep coming during the fight, and a boss can only lose so much hull each second.
- The run ends when the boss dies or the mech goes down.
- The fight goes on while you use another window or tab. Leaving the game on a phone or tablet pauses it.
- Every upgrade is one level. Its rarity sets how much it gives.
- A part's 8th level also offers a major upgrade that changes how it works. Workshop training adds more at levels 16 and 24. Once a part holds all it can, every 4th level offers a smaller tuning instead.
- Quests reward a power for the whole mech.
- Each frame wires certain mounts to the ability buttons. A part on another mount works without its ability.
- Two parts with three levels each can combine into a synergy.
- Every weapon mount left empty makes the others 20% stronger.
- Hits also wear down weapons, most of all once the hull is below 60%. A broken weapon keeps its upgrades but barely works. Standing still for a few seconds, anywhere, repairs the most worn weapon, and repair canisters help too.
- Harder fronts and higher threat pay more Valor and Insight. A win opens the next front and a higher threat.

## Everything in the game

[/admin/dev](https://riftwright.stayputgames.com/admin/dev) lists every front, alien, boss, quest, frame, part, upgrade and unlock, how they connect, and sample builds that use every part. It reads the game's own data and draws its pictures with the game's renderer. Only an admin can open it, or anyone in a local copy, like everything under [/admin](https://github.com/michaeldrotar/stay-put-games#admin-pages).

## The best mechs

[/admin/best](https://riftwright.stayputgames.com/admin/best) ranks the mechs that players keep in their Stay Put Games accounts by how far they got, and draws each with the parts it had then. Only an admin can see it, while signed in. A local copy opens without an account, but needs one to read any saves. The [studio's save store](https://github.com/michaeldrotar/stay-put-games#deploy-the-store) decides who that is.

## Counting visits and play

[count.js](https://github.com/michaeldrotar/stay-put-games#count-visits-and-play) from stayputgames.com counts visits, play time, frame rate and errors without cookies, on the live site only. [`vercel.json`](vercel.json) passes `/ingest` on to PostHog, which keeps the counts. [`privacy/index.html`](privacy/index.html) tells players what is counted, so update it whenever that changes.

The game adds these events through [`src/core/report.ts`](src/core/report.ts). Each also says how many seconds had been `played` since the page opened. Never send a name, a save or anything typed.

| Event | When | Properties |
| --- | --- | --- |
| `workshop_started` | A new workshop | `kit` |
| `run_started` | A mech goes out | `front`, `threat`, `run` (its number), `fronts_won`, `frame`, `parts` |
| `run_over` | A run ends | `front`, `threat`, `frame`, `parts`, `ended` (`won`, `lost`, `abandoned` or `closed`), `won`, `seconds`, `level`, `kills`, `quests`, `quests_won`, `boss`, `best_weapon`, `upgrades`, `synergies`. A run ended by closing the page is counted when the workshop is next opened. |
| `game_left` | Leaving, from count.js | adds the `screen`, `fronts_won`, `opened` stations |

## Saves

Three slots in the browser's local storage. Export and import codes are on the title screen. When a workshop is open in two tabs, the one that saves first keeps it and the other closes its copy ([`src/ui/tabs.tsx`](src/ui/tabs.tsx)). Saves from the game’s old address, michaeldrotar.com/riftwright, arrive through [`src/moved.ts`](src/moved.ts), which both the homepage and the game load first.

Players who sign in also keep them in their [Stay Put Games account](https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account), through [`src/ui/online.tsx`](src/ui/online.tsx). Without a connection the game keeps saving in the browser, and the account catches up by itself once it is back. Workshops are put away when their player signs out and come back when they sign in again, and the title screen says so. To try it locally, run the studio site and its save store as that link describes, then start the game with `VITE_ACCOUNT` set to the address of the local `account.js`.

## Code

| Path | Contents |
| --- | --- |
| `src/data` | Parts, families, aliens, bosses, fronts, upgrades, projects, story |
| `src/game` | Workshop, saves, what a run earns or costs |
| `src/sim` | The run itself, free of DOM and rendering |
| `src/render` | Three.js scenes, models and effects |
| `src/ui` | Menus and battle HUD |
| `src/site` | The homepage. [`shown.ts`](src/site/shown.ts) picks the mechs it shows and the parts visitors can build with |
| `src/admin` | Keeps the pages under `/admin` to admins |
| `src/best` | The page that ranks players' mechs |
| `src/dev` | The page that lists everything, and the sample builds |

`npm test` runs the tests. `npm run balance -- gunner farm 1 2` has a bot play two whole runs with the Gunner on the farm at threat 1. After using a new icon name, run `npm run icons` and list the icon under its artist in [`public/third-party-notices.txt`](public/third-party-notices.txt).

To record the demo video in `public/media` again, run `npm i --no-save playwright ffmpeg-static`, then `npm run media`. `npm run pictures` takes the homepage’s pictures again and needs the same packages.

Icons are from [game-icons.net](https://game-icons.net), CC BY 3.0.

## Copyright

© 2026 Michael Drotar. All rights reserved. You're welcome to read the code, but not to copy or reuse it. Third-party parts keep their own licenses, listed in [third-party-notices.txt](public/third-party-notices.txt).
