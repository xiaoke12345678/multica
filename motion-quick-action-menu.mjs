// Scenario for scripts/motion/capture.mjs: the follow-up suggestion's
// right-click menu (Edit before sending / Copy) under an assistant reply.
// It needs a chat session titled "Search filters plan" whose assistant reply
// carries quick_actions.

const MENU = '[data-slot="context-menu-content"]';
const TARGETS = { menu: MENU };
const PILL = { name: "Implement this approach", exact: true };

function watchOpacity(page) {
  return page.evaluate((selector) => {
    const state = { values: [], stopped: false };
    window.__motionOpacity = state;
    const frame = () => {
      if (state.stopped) return;
      const el = document.querySelector(selector);
      if (el) state.values.push(Number(getComputedStyle(el).opacity) * 100);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, MENU);
}
const stopOpacity = (page) =>
  page.evaluate(() => {
    window.__motionOpacity.stopped = true;
    return window.__motionOpacity.values;
  });

async function openChat(open, sessionId, options) {
  const page = await open(`/chat?session=${sessionId}`, options);
  await page.getByRole("button", PILL).waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500); // fonts, queries, entry transitions
  return page;
}

export default async function quickActionMenu({ open, sample, record, check, checks, api, log }) {
  const { track, animated, instant, monotonic } = checks;
  const sessions = await api("GET", "/api/chat/sessions");
  const list = Array.isArray(sessions) ? sessions : (sessions?.sessions ?? sessions?.items ?? []);
  const session = list.find((s) => s.title === "Search filters plan");
  if (!session) throw new Error('seed a chat session titled "Search filters plan" first');
  log(`session ${session.id}`);

  for (const reducedMotion of [false, true]) {
    const pass = reducedMotion ? "reduced motion" : "motion";
    const page = await openChat(open, session.id, { reducedMotion });
    const pill = page.getByRole("button", PILL);

    await watchOpacity(page);
    let frames = await sample(page, `${pass}, open menu`, TARGETS, () => pill.click({ button: "right" }));
    let opacity = await stopOpacity(page);
    const openW = track(frames, "menu", "w");
    if (reducedMotion) {
      check(`${pass}, open menu: size lands at once`, instant(openW));
      check(`${pass}, open menu: appears without a fade`, instant(opacity));
    } else {
      check(`${pass}, open menu: scales in`, animated(openW));
      check(`${pass}, open menu: scale never overshoots`, monotonic(openW));
      check(`${pass}, open menu: fades in`, animated(opacity));
    }

    await watchOpacity(page);
    frames = await sample(page, `${pass}, close menu`, TARGETS, () => page.keyboard.press("Escape"));
    opacity = await stopOpacity(page);
    const closed = frames.at(-1)?.rects.menu === null;
    check(`${pass}, close menu: popup is removed after the exit`, { ok: closed, detail: closed ? "removed" : "still mounted" });
    if (reducedMotion) {
      check(`${pass}, close menu: leaves without a fade`, instant(opacity));
    } else {
      check(`${pass}, close menu: fades out`, animated(opacity));
    }
    await page.close();
  }

  // GIF pass: right-click → menu → Edit before sending → composer filled.
  const page = await openChat(open, session.id, {});
  await record(page, "follow-up-edit", "main", async () => {
    await page.getByRole("button", PILL).click({ button: "right" });
    await page.waitForTimeout(700);
    await page.getByRole("menuitem", { name: "Edit before sending" }).click();
    await page.waitForTimeout(500);
    await page.keyboard.type(", but only change the frontend", { delay: 25 });
  }, { tailMs: 900 });
}
