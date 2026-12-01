# 🎃 Merge-2 Haunted Shop

A Halloween-themed merge puzzle game built with Three.js — playable in any browser, no install needed.

**🕹️ Play online:** https://tianxiaochung-cmd.github.io/merge2-haunted-shop/

---

## What is it?

You run a haunted shop. Place items on a 6×6 3-D board, merge two identical items to create a higher-tier one, and serve ghost customers to earn coins. Put your best items on the shop shelf — it earns coins even while you're away.

**8-tier merge chain:**
🕯️ Candle → 🎃 Pumpkin → 🦇 Bat Candy → 👻 Ghost Cookie → 🧪 Witch Potion → 🏮 Haunted Lantern → 💀 Skull Cake → 🌟 Golden Jack-o'-lantern

---

## How to play

| Action | How |
|---|---|
| Place an item | Tap any empty board cell |
| Merge | Tap one item, then tap another of the same tier |
| Serve a ghost | Tap an item on the board, then tap a ghost customer card |
| Shelve an item | Select an item, then press **上架** |
| Collect shelf earnings | Press **收钱** |
| Buy an item | Press **买货** (costs coins) |
| Unlock a locked cell | Press **解锁** (starts at 50 coins before decree discounts) |
| Expand shelf | Press **扩货架** (starts at 100 coins before decree discounts) |
| Restart | Use the **再玩一次** button on the game-over screen |

**Tips:**
- Regular ghosts ask for tiers 1–4. VIPs ask for tiers 3–5, pay 2.5×, and leave after 45 seconds.
- Pick a decree for a shop bonus. During a night raid, use board items to repel the imps before they reach the shop.
- Shelved items earn coins every minute, even when the tab is closed (up to 8 hours offline).
- Locked cells (dark tiles, bottom-right area) can be unlocked with coins.
- Two tier-8 Golden Jack-o'-lanterns cannot merge further — they're the top tier.

---

## Run locally

No build step needed. Two options:

**Option A — local server (recommended, avoids file:// module restrictions):**
```bash
git clone https://github.com/tianxiaochung-cmd/merge2-haunted-shop.git
cd merge2-haunted-shop
python3 -m http.server 8080
# then open http://localhost:8080
```

**Option B — double-click:**  
Open `index.html` in Chrome or Safari to enter the Workshop Trials. The classic game remains available at `classic.html`. Engine, textures and audio are bundled locally in `vendor/`. Use Option A for the full trial visuals: browser restrictions prevent the local pixelfx ES modules from loading from `file://`, so the direct-file view keeps the basic battle cues.

---

## Tech

- **Three.js r148** (UMD build, bundled in `vendor/`) — 3-D board, lighting, shadows, particle effects
- Vanilla JS, no framework, no build step
- `localStorage` for save/load and offline earnings
- CSS flex layout, works on mobile and desktop
- [Asset credits and licenses](ASSETS-CREDITS.md)

---

## Project

Built for the **Kiroween Hackathon · Costume Contest** (Devpost submission deadline: Dec 4 2026 14:00 PT).

> Category: Costume Contest. Players merge Halloween items on a grid to stock a small haunted shop; offline earnings feed back into more merging. Haunted storefront, ghost customers, and a night-market UI — built as a playable web demo.
