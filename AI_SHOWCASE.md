# Red side, first pick—and knowing when *not* to overclaim

*How executable Python tests, causal replay audits and cross-language parity shaped Last Two 2.0*

We wanted a tool that answers one real coaching question: **Cloud9 has time to practice one more jungle–mid pairing tonight. Which one keeps a Game 5 draft alive?**

## 1. The assumption our first test broke

An early prototype treated map side as a proxy for pick order. It looked clean and failed on the exact match we wanted to show: Cloud9 played **red** against FlyQuest in Game 5 on May 23, 2026, and Cloud9 **picked first**.

In **PyCharm** we separated `blue`/`red` from `first_pick` and made the rule executable inside [test_archive.py](tests/test_archive.py). Running the Python unittest suite forces the reconstructed closing order to be **Dr. Mundo → Sejuani → Swain → Azir**. That distinction changes the recommendation itself:

- **Picking first (1 denial)**: adding **Vi + Lissandra** lifts coverage from `5/21` to **`13/21`**; **Sejuani + Ahri** reaches `7/21` (prior role picks `6/1`, prior joint appearances `0/55`).
- **Picking second (1 denial)**: **Vi + Lissandra** stays at `6/21`, while **Sejuani + Ahri** jumps to **`12/21`** (prior role picks `6/1`, prior joint appearances `0/55`).

## 2. Two independent implementations with different jobs

The interactive room needs instant updates when a coach toggles a ban, so [lasttwo.ts](src/lasttwo.ts) tests surviving pairs directly. The Python checker [oracle.py](tools/oracle.py) explicitly enumerates opposing replies. In v2.0.0 we extended that dual-verification pattern to the statistical models via `npm run audit:model`: **5,414** full-draft predictions and **113,694** draft-stage prefix predictions match between Python and TypeScript to within `1.36e-6` (`0` mismatches).

## 3. Catching optimistic leaks during review

Expanding to v2.0.0 exposed three subtle bugs that aggregate accuracy charts would have hidden:

- **Optimistic replay leakage**: A first replay pass counted which pairs remained after seeing the rival's later pick. Re-running with strict causal commitment ([replay-check.ts](tools/replay-check.ts)—locking our fourth pick before revealing the opponent's) surfaced `68` conflicting perspectives that had to be excluded. Across the `1,184` comparable views, adding a fourth pair clearly helped (`1,098 → 1,143` vs. `1,138` frequency), while keeping us honest about the tiny `5`-case gap between heuristics.
- **Role-override & undo state coupling**: Independent review caught that undoing a revealed game cleared coach-edited lane pins alongside post-game revealed roles. Splitting those layers made manual overrides survive reveal and rewind (now covered in `tests/models.test.ts`).
- **Entry-point drift & selector ambiguity**: The web app defaulted to English while the primary PyCharm run configuration still opened Chinese, and the expanded 18-scene recording script hit a Playwright strict-mode duplicate match on `dialog .guide p:first-of-type`. Both were fixed and verified before packaging.

## 4. Check why you should *reject* the suggestion

Across the 55 earlier Cloud9 games, Vi jungle appeared 4 times and Lissandra mid **0** times. We surface individual role counts, joint appearances and a **Both roles seen** toggle right beside the headline gain. Likewise, Game 5 (`n = 59`) and last-3-patch slices (`n = 52`) carry explicit uncertainty warnings instead of borrowing the full-season `63.30%` test score.

Run **Archive tests**, **Case study** and the other shared configurations in [.run/](.run/) to reproduce every check. PyCharm was the JetBrains IDE used in this workflow; Codex and local terminal tools assisted with implementation, testing and audits. **No JetBrains AI product usage (Junie/Air) or measured time savings are claimed.**
