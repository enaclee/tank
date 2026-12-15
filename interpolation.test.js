import test from 'node:test';import assert from 'node:assert/strict';import {blend,SnapshotBuffer} from './interpolation.js';
const state=(x,round=0)=>({round,clock:x,finished:false,tanks:[{id:0,x,y:0,angle:0,alive:true}],bullets:[]});
test('interpolation smooths motion without modifying state',()=>{const a=state(0),b=state(10);assert.equal(blend(a,b,.5).tanks[0].x,5);assert.equal(b.tanks[0].x,10);});
test('buffer rejects stale frames and does not extrapolate',()=>{const b=new SnapshotBuffer(100);b.push(state(0),1,0);b.push(state(10),2,100);b.push(state(900),1,150);assert.equal(b.sample(150).tanks[0].x,5);assert.equal(b.sample(900).tanks[0].x,10);b.push(state(30,1),3,1000);assert.equal(b.sample(1000).round,1);});
test('ricochet does not interpolate through walls',()=>{const a=state(0),b=state(10);a.bullets=[{id:1,x:10,y:0,bounces:0}];b.bullets=[{id:1,x:5,y:0,bounces:1}];assert.equal(blend(a,b,.5).bullets[0].x,5);});
