import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/three.js';
import {createView} from '../public/view.js';
import {advance, blankInput, KEY, newGame, WIDTH, HEIGHT, PITCH_MARGIN, BALL_RADIUS, playerHeight, CENTRE_RADIUS, projectedHeight} from '../public/engine.js';

// Use the actual animated geometry and camera matrices before GPU rasterization.
function bounds(scene,camera,player){
  const vertex=new T.Vector3(),matrix=new T.Matrix4();
  let top=-Infinity,bottom=Infinity;
  for(const obj of scene.children){
    if(!obj.isInstancedMesh || obj.material.transparent || !obj.visible) continue;
    const pos=obj.geometry.attributes.position;
    for(let i=0;i<obj.count;i++){
      obj.getMatrixAt(i,matrix);
      if(Math.abs(matrix.elements[12]-player.x)>10 || Math.abs(matrix.elements[14]-player.y)>10) continue;
      for(let k=0;k<pos.count;k++){
        vertex.fromBufferAttribute(pos,k).applyMatrix4(matrix);
        if(camera) vertex.project(camera);
        top=Math.max(top,vertex.y);
        bottom=Math.min(bottom,vertex.y);
      }
    }
  }
  return top-bottom;
}

for (const [width,height] of [[698,322],[1180,820],[844,390],[390,844],[1024,768],[667,375],[320,568]]) {
  test('pitch-relative silhouettes and fixed sideline camera at '+width+' × '+height,t=>{
    let resize;
    globalThis.window={innerWidth:width,innerHeight:height,devicePixelRatio:2,
      addEventListener(type,cb){if(type==='resize')resize=cb;}};
    globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
    t.after(()=>{delete globalThis.window;delete globalThis.document;});
    let camera,scene;
    const render=createView({}, {}, {
      setPixelRatio(){},setSize(){},
      render(s,c){scene=s;camera=c;c.updateMatrixWorld();s.updateMatrixWorld();}
    });
    const g=newGame();
    const runner=g.p[18];
    const points=[...g.p,g.b,...g.g.map((y,i)=>({x:g.gx[i],y}))];
    const frame=mode=>render(g,points,0,16,0,null,-1,mode);
    const screenX=(x,y,z)=>new T.Vector3(x,y,z).project(camera).x;
    frame();
    const shoes=scene.children.find(o=>o.geometry?.name==='boot' && !o.material.transparent);
    assert.equal(shoes.count,44);
    const transform=new T.Matrix4(),size=new T.Vector3();
    shoes.geometry.computeBoundingBox();
    const local=shoes.geometry.boundingBox.getSize(new T.Vector3());
    for(let i=0;i<shoes.count;i++){
      shoes.getMatrixAt(i,transform);
      size.setFromMatrixScale(transform).multiply(local);
      assert.ok(Math.abs(size.z-2.82*1.03)<.001);
      assert.ok(Math.abs(size.y-.92*1.03)<.001);
      assert.ok(Math.abs(size.x-1.06*1.03)<.001);
      assert.ok(BALL_RADIUS*2>2*size.x && BALL_RADIUS*2>2*size.y);
    }
    for (const side of [0,1]){
      const heights=Array.from({length:11},(_,slot)=>{
        const index=slot*2+side;
        const height=bounds(scene,null,points[index<20?index:index+1]);
        assert.ok(Math.abs(height-playerHeight(index)*1.03)<.01, 'standing height '+index+' = '+height);
        return height;
      });
      const mean=heights.reduce((sum,h)=>sum+h,0)/heights.length;
      assert.ok(Math.abs(mean-18.21*1.03)<.005);
    }
    const ball=scene.children.find(o=>o.geometry?.type==='IcosahedronGeometry');
    const radius=ball.geometry.parameters.radius*ball.scale.x;
    const surface=scene.children.find(o=>o.geometry?.parameters.width===WIDTH+2*PITCH_MARGIN);
    assert.equal(surface.geometry.parameters.height,HEIGHT+2*PITCH_MARGIN);
    // Compute the diameter in CSS pixels from the actual lens and transforms.
    const pixels=()=>{
      const {x,y,z}=ball.position;
      const r=ball.geometry.parameters.radius*ball.scale.x;
      const screenWidth=Math.min(window.innerWidth,window.innerHeight*camera.aspect);
      return (screenX(x+r,y,z)-screenX(x-r,y,z))*screenWidth/2;
    };
    const normal=pixels();
    assert.equal(radius,BALL_RADIUS*1.357*1.03);
    assert.ok(Math.abs(2*BALL_RADIUS*Math.PI-7)<1e-6);
    assert.equal(ball.position.y,radius);
    const pixelsHigh=Math.min(height,width/camera.aspect);
    const bodyPixels=bounds(scene,camera,runner)*pixelsHigh/2;
    // Compare objects on the same depth plane, not players on different wings.
    const centrePixels=(screenX(WIDTH/2+CENTRE_RADIUS,0,HEIGHT/2)-
      screenX(WIDTH/2-CENTRE_RADIUS,0,HEIGHT/2))*pixelsHigh*camera.aspect/2;
    assert.ok(Math.abs(normal/centrePixels-.0170)<.0001);
    assert.ok(Math.abs(bodyPixels/centrePixels-.099)<.002);
    assert.ok(Math.abs(bodyPixels/normal-5.81)<.13);
    assert.ok(Math.abs(bodyPixels/centrePixels-projectedHeight(18)*1.03/(2*CENTRE_RADIUS))<.002);
    if(width===698 && height===322){
      assert.ok(Math.abs(normal-4.81)<.2);
      assert.ok(Math.abs(bodyPixels-28)<1);
    }
    assert.equal(camera.fov,13);
    const visibleWidth=2*WIDTH/(screenX(WIDTH,0,g.b.y)-screenX(0,0,g.b.y));
    const compact=Math.max(0,Math.min(1,(600-pixelsHigh)/370));
    const reference=WIDTH*.397*(1-.2*compact)*camera.aspect/(1120/660);
    assert.ok(Math.abs(visibleWidth-reference)<.01);
    // All objects zoom together. Stale ball preferences cannot magnify the mesh.
    for(const [mode,span] of [['close',.84],['wide',1.12],['large',1],['auto',1],['normal',1]]){
      frame(mode);
      assert.deepEqual(ball.scale.toArray(),[1,1,1]);
      assert.equal(ball.position.y,radius);
      assert.ok(Math.abs(bounds(scene,null,runner)-playerHeight(18)*1.03)<.01);
      assert.ok(Math.abs(pixels()/normal-1/span)<.005);
      assert.ok(Math.abs(bounds(scene,camera,runner)*pixelsHigh/2/bodyPixels-1/span)<.01);
      const field=screenX(WIDTH,0,g.b.y)-screenX(0,0,g.b.y);
      assert.ok(Math.abs(2*WIDTH/field-reference*span)<.01);
    }
    window.devicePixelRatio=1;
    resize();frame();
    assert.ok(Math.abs(pixels()-normal)<1e-6);
    Object.assign(window,{innerWidth:390,innerHeight:844});
    resize();frame();
    assert.equal(ball.scale.x,1);
    assert.ok(Math.abs(bounds(scene,null,runner)-playerHeight(18)*1.03)<.01);
    Object.assign(window,{innerWidth:width,innerHeight:height});
    resize();frame();
    assert.ok(Math.abs(pixels()-normal)<1e-6);
    g.b.z=17;
    frame();
    assert.equal(ball.position.y,17+radius);
    g.b.z=0;
    const ratios=[];
    for(const z of [340,240,440]){
      runner.y=g.b.y=z;
      frame();
      const diameter=screenX(g.b.x+radius,radius,z)-screenX(g.b.x-radius,radius,z);
      const length=screenX(WIDTH,0,z)-screenX(0,0,z);
      const body=bounds(scene,camera,runner);
      const ratio=body/(diameter*camera.aspect);
      assert.ok(Math.abs(length/diameter-WIDTH/(2*radius))<1);
      assert.ok(Math.abs(ratio-playerHeight(18)*1.03/(2*radius))<.55);
      ratios.push(ratio);
    }
    assert.ok(Math.max(...ratios)-Math.min(...ratios)<.35);
    const distance=()=>camera.position.y;
    const initial=distance();
    g.b.holder=-1;g.b.target=0;g.selected[0]=0;
    for(const x of [1,WIDTH-1])for(const y of [1,HEIGHT-1]){
      Object.assign(g.b,{x,y});
      for(let j=0;j<60;j++){
        frame();
        const projected=ball.position.clone().project(camera);
        assert.ok(Math.abs(projected.x)<1 && Math.abs(projected.y)<1);
        assert.equal(distance(),initial);
        const direction=camera.getWorldDirection(new T.Vector3());
        assert.ok(Math.abs(direction.x)<1e-6);
        assert.ok(Math.abs(direction.y+Math.sin(25*Math.PI/180))<1e-6);
      }
    }
  });
}

test('the striking boot meets the rolling ball on close, jogging and sprint touches',t=>{
  globalThis.window={innerWidth:844,innerHeight:390,devicePixelRatio:2};
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  let shoes,ball;
  const render=createView({}, {}, {
    setPixelRatio(){},setSize(){},
    render(scene,camera){
      camera.updateMatrixWorld();
      shoes=scene.children.find(o=>o.geometry?.name==='boot' && !o.material.transparent);
      ball=scene.children.find(o=>o.geometry?.type==='IcosahedronGeometry');
    }
  });
  const matrix=new T.Matrix4(),v=new T.Vector3();
  for(const pace of [KEY.jockey,0,KEY.sprint]){
    const g=newGame(),p=g.p[18];
    g.pause=g.shield=0;
    for(let i=1;i<20;i+=2)Object.assign(g.p[i],{x:970,y:30+i*24});
    const points=[...g.p,g.b,...g.g.map((y,i)=>({x:g.gx[i],y}))];
    let hits=0,previous=0;
    for(let j=0;j<240;j++){
      advance(g,[{...blankInput(),move:KEY.right|pace},blankInput()],10);
      render(g,points,0,10,0);
      if(!j || p.touchAge!==0)continue;
      const pos=shoes.geometry.attributes.position;
      const slot=shoes.userData.players.indexOf(18);
      assert.ok(slot>=0 && shoes.count<44);
      shoes.getMatrixAt(slot*2+(p.touchFoot===1?1:0),matrix);
      let gap=Infinity;
      for(let n=0;n<pos.count;n++){
        v.fromBufferAttribute(pos,n).applyMatrix4(matrix);
        gap=Math.min(gap,v.distanceTo(ball.position)-ball.geometry.parameters.radius);
      }
      assert.ok(Math.abs(gap)<.30,'boot error in cm: '+gap*10);
      if(pace===KEY.sprint && previous)assert.equal(p.touchFoot,-previous);
      previous=p.touchFoot;
      hits++;
    }
    assert.ok(hits>=3);
  }
});

test('sustained slow frames lower 3D buffer resolution and stable frames restore it',t=>{
  globalThis.window={innerWidth:1180,innerHeight:820,devicePixelRatio:2};
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  const ratios=[];
  const render=createView({}, {}, {
    setPixelRatio(r){ratios.push(r)},setSize(){},
    render(scene,camera){camera.updateMatrixWorld()}
  });
  const g=newGame(),points=[...g.p,g.b,...g.g.map((y,i)=>({x:g.gx[i],y}))];
  for(let i=0;i<40;i++)render(g,points,0,30,0);
  assert.ok(ratios.at(-1)<ratios[0]);
  for(let i=0;i<750;i++)render(g,points,0,16,0);
  assert.equal(ratios.at(-1),ratios[0]);
});
