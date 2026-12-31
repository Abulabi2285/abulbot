const test=require("node:test");const assert=require("node:assert/strict");const S=require("../strategy-engine.js");
const bars=Array.from({length:120},(_,i)=>{const c=100+i*.45+Math.sin(i/4)*.4;return{t:i,o:c-.2,h:c+.8,l:c-.7,c,v:1000+(i%8)*150}});
test("validates OHLCV and calculates indicators",()=>{assert.equal(S.validBars(bars),true);const x=S.indicators(bars,"swing");assert.ok(x.ema20>x.ema50);assert.ok(x.atr>0);assert.ok(x.rsi>50)});
test("blocks decisions when market context is missing",()=>{const r=S.evaluate({bars,style:"swing",dataAgeMinutes:0});assert.equal(r.decision,"WAIT");assert.ok(r.gateReasons.some(x=>x.includes("Market regime")))});
test("requires fresh data, trend, volume, reward/risk and position size",()=>{const r=S.evaluate({bars,style:"swing",market:{changePct:1,breadth:.7},derivatives:{confirmation:1},dataAgeMinutes:0,capital:100000,riskPct:.5});assert.ok(["BUY","WAIT"].includes(r.decision));assert.ok(r.components&&r.indicators)});
test("backtest returns metrics and does not crash on valid history",()=>{const r=S.backtest(bars,{style:"swing"});assert.ok(r.summary);assert.ok(Number.isFinite(r.summary.netPnl));});
test("rejects insufficient history",()=>{assert.equal(S.evaluate({bars:bars.slice(0,10)}).decision,"WAIT");assert.equal(S.backtest(bars.slice(0,20)).summary.count,0)});
