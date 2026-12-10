import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
for(const [stored,systemDark,expected] of [["light",true,"light"],["dark",false,"dark"],["system",true,"dark"],["system",false,"light"],["invalid",true,"dark"]]){
  test("initial theme "+stored+" / system dark "+systemDark,()=>{
    const document={documentElement:{dataset:{},style:{}}};
    vm.runInNewContext(script,{document,localStorage:{getItem:()=>stored},matchMedia:()=>({matches:systemDark})});
    assert.equal(document.documentElement.dataset.theme,expected);
    assert.equal(document.documentElement.style.colorScheme,expected);
  });
}
test("theme works when browser storage is unavailable",()=>{
  const document={documentElement:{dataset:{},style:{}}};
  vm.runInNewContext(script,{document,localStorage:{getItem:()=>{throw Error();}},matchMedia:()=>({matches:true})});
  assert.equal(document.documentElement.dataset.theme,"dark");
});
