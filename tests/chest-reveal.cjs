const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../handbook_ui.js"), "utf8");

async function check(results, highest, skipAt = -1) {
  let calls = 0, openedTier;
  let steps = 3;
  const node = () => ({
    setAttribute() {},
    insertAdjacentHTML(_,html) { assert.match(html,/bonus-step/); steps++; },
    style: {}, focus() {}, remove() {},
    classList: { add(name) { if (name === "unseal") openedTier = stage.dataset.tier; }, remove() {} },
    querySelectorAll: () => Array.from({length:steps},node),
    querySelector: () => node(),
  });
  const stage = {
    dataset: {}, prepend() {}, replaceChildren() {},
    set innerHTML(html) { this.html = html; this.elements = {}; },
    querySelector(key) { return this.elements[key] ||= node(); }
  };
  const dialog = {
    setAttribute() {}, showModal() { this.open = true; }, close() { this.open = false; this.onclose(); }
  };
  const window = { async requestAPI(route) {
    if (route === "/api/handbook/state") return null;
    assert.equal(route,"/api/handbook/chest/open");
    calls++;
    return {results};
  }};
  const card = {};
  const document = {
    addEventListener() {}, createElement: node,
    getElementById: id => ({hbChestBody:card,hbChestStage:stage,handbookChestModal:dialog})[id],
  };
  vm.runInNewContext(source.replace('  function renderChestAndInventory(data) {','  window.renderChestAndInventory = renderChestAndInventory; function renderChestAndInventory(data) {'), {window, document, console, setInterval() {}, matchMedia:()=>({matches:true}), setTimeout:fn=>fn()});
  window.renderChestAndInventory({keysCount:9});
  assert.match(card.innerHTML,/hb-loot-entry/);
  assert.match(card.innerHTML,/class="rs-lid"/);
  assert.equal((card.innerHTML.match(/viewBox="0 0 104 109"/g)||[]).length,3);
  assert.match(window.hbGetKeyIconSVG(22),/viewBox="0 0 104 109"/);
  assert.match(card.innerHTML,/hbOpenChest\('x10'\)/);
  window.hbOpenChest(results.length === 10 ? "x10" : "x1");
  const tap = stage.querySelector(".loot-tap");
  assert.equal(stage.dataset.tier,"common");
  for (let i=0;i<3;i++) {
    assert.equal(steps,3);
    assert.match(stage.html,/loot-tap/);
    await Promise.all([tap.onclick(),tap.onclick()]);
  }
  assert.equal(calls,1);
  if (highest === "mythic") {
    assert.equal(steps,4);
    assert.equal(stage.dataset.tier,"legendary");
    assert.equal(openedTier,undefined);
    assert.match(stage.html,/loot-tap/);
    await Promise.all([tap.onclick(),tap.onclick()]);
  } else assert.equal(steps,3);
  assert.equal(openedTier,highest);
  for (const [position,item] of results.entries()) {
    assert.match(stage.html,/loot-prize/);
    assert.ok(stage.html.includes('<strong>'+item.name+'</strong>'));
    assert.equal(stage.dataset.tier,item.rarity);
    assert.equal(stage.html.includes("loot-halo"), ["legendary","mythic"].includes(item.rarity));
    const button = stage.querySelector(".loot-action");
    if (results.length === 1) {
      assert.doesNotMatch(stage.html,/Bỏ qua/);
      button.onclick();
    } else {
      assert.ok(stage.html.includes(position === 9 ? "Xem 10 phần thưởng" : "Bỏ qua"));
      if (position === skipAt) {
        button.onclick();
        break;
      }
      stage.onclick({target:{closest:()=>null}});
    }
  }
  if (results.length === 10) {
    assert.equal(stage.onclick,null);
    assert.match(stage.html,/loot-grid/);
    assert.equal((stage.html.match(/data-tier=/g)||[]).length,10);
    assert.equal(stage.dataset.tier,highest);
    stage.querySelector(".loot-action").onclick();
  }
  assert.equal(dialog.open,false);
  assert.equal(calls,1);
}

(async () => {
  for (const rarity of ["common","rare","epic","legendary","mythic"]) {
    const items = Array.from({length:10},(_,i)=>({
      name:"Item "+i,itemKey:"shield_normal",rarity:i===9?rarity:"common"
    }));
    await check(items,rarity);
    await check(items,rarity,0);
    await check(items,rarity,5);
    await check(items,rarity,9);
    await check([items[9]],rarity);
  }
  console.log("Chest x1/x10: all five tiers, 3/4 taps, duplicate clicks, order, skip and summary OK");
})();
