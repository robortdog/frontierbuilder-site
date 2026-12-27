import {toCreasedNormals} from './utils/BufferGeometryUtils.js'
﻿import * as T from './three.module.js'
const R=new T.WebGLRenderer({antialias:false,powerPreference:"high-performance"}),S=new T.Scene,C=new T.PerspectiveCamera(58,1,.06,980),M=C.clone(),rt=new T.WebGLRenderTarget(800,450)
document.body.append(R.domElement)
onresize=()=>{C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix();R.setSize(innerWidth,innerHeight);rt.setSize(Math.ceil(innerWidth*.415),Math.ceil(innerHeight*.415))};onresize()
let seed=184,r=()=> (seed=seed*16807%2147483647)/2147483647
const {sin,cos,PI,abs,atan,exp}=Math,V=T.Vector3,L=1200,X=s=>29*sin(s*PI/200)-14*sin(s*PI/100),yaw=s=>-atan((X(s+1)-X(s-1))/2)
function add(o,p=S){p.add(o);return o}
function group(p){return add(new T.Group,p)}
function tex(w,h,fn){let c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
const mats={},mat=a=>a.isMaterial?a:mats[a]??=new T.MeshBasicMaterial({color:a}),cube=new T.BoxGeometry()
function mesh(g,m,p,x=0,y=0,z=0){let o=add(new T.Mesh(g,mat(m)),p);o.position.set(x,y,z);return o}
function box(p,m,x,y,z,w,h,d,a=0){let o=mesh(cube,m,p,x,y,z);o.scale.set(w,h,d);o.rotation.y=a;return o}
function line(p,m,a,b,w){let v=new V(...a),u=new V(...b),o=box(p,m,...v.clone().lerp(u,.5).toArray(),w,w,v.distanceTo(u));o.quaternion.setFromUnitVectors(new V(0,0,1),u.sub(v).normalize());return o}
const glow=tex(128,128,c=>{let g=c.createRadialGradient(64,64,0,64,64,64);['#fff','#ffffff60','#ffffff18','#ffffff00'].forEach((v,i)=>g.addColorStop([0,.12,.45,1][i],v));c.fillStyle=g;c.fillRect(0,0,128,128)})
function halo(p,color,x,y,z,w,h=w,opacity=.65){let o=add(new T.Sprite(new T.SpriteMaterial({map:glow,color,opacity,blending:T.AdditiveBlending,depthWrite:false})),p);o.position.set(x,y,z);o.scale.set(w,h,1);return o}
S.fog=new T.FogExp2(0x334972,.0024)
const skytex=tex(2048,1024,(c,w,h)=>{let g=c.createLinearGradient(0,260,0,530);g.addColorStop(0,'#020419');g.addColorStop(.59,'#132248');g.addColorStop(.86,'#49598a');g.addColorStop(1,'#c07695');c.fillStyle=g;c.fillRect(0,0,w,h)
for(let j=0;j<7;j++){let t=document.createElement('canvas');t.width=32<<j;t.height=12<<j;let a=t.getContext('2d');for(let k=0;k<t.width*t.height;k++){a.fillStyle='rgba(0,5,24,'+r()*.48+')';a.fillRect(k%t.width,Math.floor(k/t.width),1,1)}c.globalAlpha=1/(1+j*.4);c.drawImage(t,0,0,w,h)}})
const sky=mesh(new T.SphereGeometry(800,48,32),new T.MeshBasicMaterial({map:skytex,fog:false,side:T.BackSide}))
let windows=Array.from({length:6},(_,i)=>new T.MeshBasicMaterial({map:tex(256,512,c=>{c.fillStyle=['#07142b','#131538','#111e36','#0d1931','#14243b','#192842'][i];c.fillRect(0,0,256,512)
for(let y=0;y<512;y+=10){c.fillStyle='#314157';c.fillRect(0,y,256,1);for(let x=0;x<256;x+=8){c.fillStyle=r()<.45?'#101b35':r()<.42?'#ffdd9a':['#96ddff','#b7acff','#64e8ff','#91affe','#ffca91','#fff6ca'][i];c.globalAlpha=r()**2*.95+.05;c.fillRect(x,y+2,6,6)}c.globalAlpha=1}})}))
﻿import {GLTFLoader} from './loaders/GLTFLoader.js'
import {OBJLoader} from './loaders/OBJLoader.js'
import {HDRLoader} from './loaders/HDRLoader.js'
const library={},path='./assets/live/',gltf=new GLTFLoader(),obj=new OBJLoader(),hdr=new HDRLoader(),pixels=new T.TextureLoader()
const names=['SportsCar.obj','SportsCar2.obj','Tree1.obj','Tree2.obj','Sign_NoParking.obj','sedan-sports.glb','light-curved.glb','building-a.glb','building-f.glb','building-skyscraper-b.glb','planter.glb','Building_Small_1.gltf','Building_Medium_2_001.gltf','Building_Large_2.gltf','modern_buildings_night_1k.hdr','night_bridge_1k.hdr','clark_bay_beach_night_1k.hdr','narrow_moonlit_road_1k.hdr','asphalt_track_diff_1k.webp','asphalt_track_nor_gl_1k.webp','clean_asphalt_rough_1k.webp','asphalt_pit_lane_diff_1k.webp']
await Promise.all(names.map(async n=>{
let ext=n.split('.').pop(),loader=ext==='obj'?obj:ext==='hdr'?hdr:ext==='webp'?pixels:gltf
let a=await loader.loadAsync(path+n)
if(ext==='hdr'){
a.mapping=T.EquirectangularReflectionMapping
let data=a.image.data,sum=0
for(let i=0;i<data.length;i+=4)sum+=T.DataUtils.fromHalfFloat(data[i+1])
let scale=.093/(sum*4/data.length)
for(let i=0;i<data.length;i++)if(i%4!==3)data[i]=T.DataUtils.toHalfFloat(Math.min(16,T.DataUtils.fromHalfFloat(data[i])*scale))
}
if(ext==='webp')a.wrapS=a.wrapT=T.RepeatWrapping
library[n.split('.')[0]]=a.scene||a
}))
const studio=library.modern_buildings_night_1k
function instance(name,p,x,y,z,angle,width,height,depth){
let model=library[name].clone(true),o=group(p),size=new V(),ctr=new V(),bounds=new T.Box3().setFromObject(model)
bounds.getSize(size);bounds.getCenter(ctr);model.position.sub(ctr);model.position.y+=size.y/2
o.add(model);o.position.set(x,y,z);o.rotation.y=angle;o.scale.set(width/size.x,height/size.y,depth/size.z)
return o
}


let chunks=[]
function chunk(s){let p=group();p.userData.s=s;chunks.push(p);return p}
const gold=0xffd99d,blue=0x5eeeff,red=0xff2640
for(let j=0;j<6;j++){
let p=chunk(j*200+100)
for(let i=0;i<55;i++){
let x=(r()-.5)*670,z=-j*200-r()*200,h=18+r()**2*92,w=10+r()*22
if(abs(x)<85||j===0&&abs(x)<260||j===1&&abs(x)<232)continue
let m=Math.floor(r()*5),l=[blue,0xb184ff,gold,0xff609a,0xffffff][m]
box(p,windows[m],x,h/2,z,w,h,w);box(p,l,x,h,z,w+.2,.55,w+.2)
if(r()<.65){box(p,l,x-w/2,h/2,z+w/2,.45,h,.45);box(p,0x172139,x,h+2,z,w*.7,4,w*.7);box(p,red,x,h+6,z,.6,.7,.6)}
}}
let bay=chunk(260);bay.position.y=-21
for(let i=-1;i<=1;i++){
let x=-109+i*48
box(bay,windows[5],x,42,-321,33,88,21)
for(let k=-1;k<=1;k+=2){box(bay,gold,x+k*16.5,43,-310,.7,86,.7);box(bay,0x547295,x+k*15,43,-310,1.3,86,.7)}
for(let k=0;k<43;k++)box(bay,0x927561,x,k*2,-310,32,.22,.35)
}
for(let i=0;i<4;i++){let o=mesh(new T.CylinderGeometry(1,1,1,64),[0xb27341,gold,0x674b45,0xfff2cb][i],bay,-112,86+i*1.3,-321);o.scale.set(84+i*2,1.35,15)}
for(let i=0;i<65;i++)box(bay,0x182942,-181+r()*143,91,-320,2,1+r()*4,4)
halo(bay,0xffb56a,-99,88,-304,210,20,.42)
let wheel=group(bay);wheel.position.set(133,62,-260);wheel.rotation.y=-.36
for(let z of [-2,2])for(let rad of [37,38])mesh(new T.TorusGeometry(rad,.21,5,128),rad===37?0xff529a:0xffc8e0,wheel,0,0,z)
for(let i=0;i<32;i++){let a=i*PI/16,x=38*sin(a),y=38*cos(a);line(wheel,0xba86bc,[0,0,0],[x,y,2],.115);box(wheel,0xff699a,x,y,0,1.7,1.5,5);halo(wheel,0xff2175,x,y,2,7)}
for(let k of [-1,1])line(wheel,0xffcedd,[0,0,2],[k*14,-45,2],1.3)
for(let i=-8;i<9;i++){let x=i*27,h=15+r()*45;if(abs(x)<84)continue;box(bay,windows[i%3+3],x,h/2,-375,24,h,20);box(bay,blue,x,h,-375,24,.6,21)}
const obstacles=[188,250,312,695,752,809,933]
for(let j=0;j<24;j++){
let p=chunk(j*50+25);p.userData.detail=true
for(let s=j*50;s<j*50+50;s+=5){
let x=X(s),u=X(s+5),t=s>=405&&s<610
for(let k of [-1,1]){
let rail=(off,y,w,m)=>line(p,m,[x+k*off,y,-s],[u+k*off,y,-s-5],w)
rail(7.6,.25,.54,0x293855);rail(7.6,.62,.105,0x94a5ba);rail(7.6,.84,.07,0x617c98)
box(p,s%10?gold:blue,x+k*7.34,.5,-s,.12,.15,.34)
if(t){
rail(8,3,1.3,0x28344c);for(let y of [1,2,4,5,6])rail(8,y,1.35,0x27334b)
rail(7.28,1.3,.14,k<0?0xff7722:blue);rail(5,6.5,.24,0xffe1b8)
rail(7.09,4.85,.122,0xffce85);rail(6.94,.71,.11,0x91ffff);rail(3.3,6.46,.09,0xffeaac);box(p,0x122036,x+k*7.09,3.24,-s,.47,6.53,.52);box(p,k<0?0xff9638:blue,x+k*6.83,3.61,-s,.069,3.25,.18);halo(p,k<0?0xff8822:blue,x+k*6.76,3.59,-s,1.34,4,.51);rail(7.28,3.75,.055,0x101b2f);rail(7.28,2.4,.055,0x101b2f);if(s%10===0){box(p,0x14192c,x+k*7.25,3.5,-s,.3,7,.45);halo(p,0xff794a,x+k*5,6.3,-s,6)}
}else if(s%30===15&&s!==15){
box(p,0x334563,x+k*7.65,3.8,-s,.13,7.6,.13)
line(p,0x61789a,[x+k*7.65,7.5,-s],[x+k*5.6,8.3,-s],.13)
box(p,0xfff9da,x+k*5.4,8.28,-s,1.1,.13,.36)
halo(p,k<0?0xffb770:0x8bedff,x+k*5.4,8.22,-s,7,6)
}}
if(t&&s%10===0)box(p,0x353747,x,6.56,-s,15,.17,.4);if(t)box(p,0x141b31,x,7,-s,20,.7,5.1)
}}
for(let [i,s] of obstacles.entries()){let p=chunk(s),x=X(s)+(i%2?3:-3);p.userData.detail=true
for(let j=-3;j<=3;j++){box(p,0xe33b12,x+j,.51,-s,.98,1,.65);box(p,0xfff4d8,x+j,.61,-s+.34,.38,.69,.03).rotation.z=-.4;box(p,0xffb33a,x+j,1.1,-s,.15,.19,.15);halo(p,0xff6600,x+j,1.16,-s,1.8)}}
﻿const flags=[],crowds=[]
const board=label=>new T.MeshBasicMaterial({map:tex(2048,128,c=>{
c.fillStyle='#080c23';c.fillRect(0,0,2048,128);c.fillStyle='#ff253c';for(let i=0;i<7;i++)for(let k of [0,1])c.fillRect(18+i*59+k*1620,14,34,100)
c.fillStyle='#fff';c.textAlign='center';c.font='italic 900 88px Arial';c.fillText(label,1024,96)})})
for(let d of [164,363,645,878,1100]){
let p=chunk(d),x=X(d);p.userData.detail=true
for(let k of [-1,1]){
box(p,0x273445,x+k*7.61,3.44,-d,.52,6.88,.67)
for(let j=0;j<8;j++)line(p,0x9ba9bf,[x+k*7.28,j*.82,-d+.36],[x+k*7.9,j*.82+.76,-d+.36],.069)
for(let j=0;j<6;j++)box(p,0xd8f7ff,x+k*(3+j*.52),5.66,-d,.43,.14,.5)
halo(p,0x87caff,x+k*4.36,5.52,-d+.35,8,3,.9)
}
box(p,board(({32:"B U G I S",164:"M A R I N A   B A Y",363:"G A R D E N S",645:"E S P L A N A D E",878:"C I V I C   D I S T R I C T",1100:"R A F F L E S"})[d]),x,6.51,-d,15.95,1.41,.79)
box(p,0xff364f,x,7.25,-d,16,.055,.86)
for(let j=-2;j<=2;j++){box(p,0x07111a,x+j*.59,5.37,-d,.51,.78,.28);box(p,0x52ff9f,x+j*.59,5.37,-d+.16,.26,.28,.06);halo(p,0x23ff96,x+j*.59,5.37,-d+.28,1.4)}
}
let human=new T.MeshBasicMaterial({color:0xffffff})
human.onBeforeCompile=shader=>{shader.uniforms.raceTime=crowdClock;shader.vertexShader='uniform float raceTime;\n'+shader.vertexShader.replace('#include <project_vertex>','mvPositionDummy\n#include <project_vertex>'.replace('mvPositionDummy','transformed.y+=0.21*sin(raceTime*5.+instanceMatrix[3].z*1.48+instanceMatrix[3].y*.7);'))}
let crowdClock={value:0}
for(let [d,k] of [[737,1]]){
let p=chunk(d),people=[],colors=[0xf33137,0x1971ff,0xfef6cc,0x0ed5c8,0xff9428,0xc481fd,0xeeeeff]
for(let j=-20;j<=20;j++){
let z=d+j,x=X(z)
for(let row=0;row<8;row++){
let u=x+k*(9.7+row*.87),h=1.27+row*.53
box(p,0x263451,u,h*.5,-z,.97,h,1.16)
for(let a of [-.24,.24]){
let y=h+.5+r()*.24,c=colors[Math.floor(r()*colors.length)],skin=[0x9b5432,0xffcc9a,0xd39263][Math.floor(r()*3)]
people.push([u,y,-z+a,.37,.75,.39,c],[u,y+.49,-z+a,.26,.284,.257,skin])
if(r()<.56)people.push([u,y+.65,-z+a,.29,.093,.29,c])
if(r()<.42)people.push([u-.12*k,y+.48,-z+a+.19,.13,.68,.108,c])
}}
if(j%5===0){
box(p,0x516785,x+k*8,1.97,-z,.089,3.9,.088)
box(p,0x1a293f,x+k*16,4,-z,.25,8,.24)
box(p,0x18263e,x+k*13.9,8.1,-z,6.7,.23,5.4)
box(p,0xe1efff,x+k*10.56,7.9,-z,.23,.17,5.2)
for(let y of [1.1,1.65,2.2,2.75,3.3,3.85])line(p,0x657183,[x+8*k,y,-z],[X(z+5)+8*k,y,-z-5],.021)
if(j%10===0){
for(let a=-2;a<=2;a++)box(p,0xe2f8ff,x+k*10.9,7.33,-z+a*.36,.355,.52,.286)
halo(p,0xa7daff,x+k*10.66,7.41,-z,6,5,.95)
}}
}
p.userData.detail=true;let audience=add(new T.InstancedMesh(new T.IcosahedronGeometry(.64,0),human,people.length),p),dummy=new T.Object3D()
people.forEach(([x,y,z,w,h,b,c],i)=>{dummy.position.set(x,y,z);dummy.scale.set(w,h,b);dummy.updateMatrix();audience.setMatrixAt(i,dummy.matrix);audience.setColorAt(i,new T.Color(c).multiplyScalar(.14+r()*.42))})
let x=X(d)+8.56*k
for(let a of [-.14,.14])box(p,0xf24c11,x+a,.52,-d,.21,1,.28)
box(p,0xff5c16,x,1.29,-d,.58,.73,.39);box(p,0xffffff,x,1.27,-d,.6,.095,.4)
box(p,0xffc79f,x,1.86,-d,.35,.41,.34);box(p,0xffffff,x,2.08,-d,.45,.18,.45)
line(p,0xff5913,[x,1.56,-d],[x-k*.59,1.94,-d],.21)
let flag=group(p);flag.position.set(x-k*.59,1.91,-d);flags.push([flag,k]);box(flag,0xeaeaea,0,.68,0,.045,1.38,.045);box(flag,0x21f688,-k*.52,1.1,0,1.04,.64,.041)
}
for(let d=0;d<1200;d+=50){
let p=chunk(d+25);p.userData.detail=true
for(let j=0;j<50;j+=2)for(let k of [-1,1]){
let z=d+j
line(p,j%4?0xec3044:0xf2f6ff,[X(z)+k*6.98,-.235,-z],[X(z+2)+k*6.98,-.235,-z-2],.53)
}
}


﻿const ivory=new T.MeshStandardMaterial({emissive:0x68799a,color:0xf2f7ff,roughness:.37,metalness:.18,side:T.DoubleSide})
function site(d,x){let p=chunk(d);p.position.x=x;p.userData.detail=true;return p}
function disk(p,m,x,y,z,a,b,h){let o=mesh(new T.CylinderGeometry(a,b,h,48),m,p,x,y,z);return o}
function tube(p,m,pts,w){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>new V(...a))),32,w,6,false),m,p)}
{
let d=207,p=site(d,-55)
disk(p,0x162440,0,1,-d,25,26,2);disk(p,blue,0,2,-d,25,25,.19);disk(p,0x28426e,0,5,-d,11,7,7)
for(let i=0;i<10;i++){
let a=i*PI/5,h=15+6*cos(a+.68),len=20+4*cos(a+.68),vs=[],idx=[]
function tip(t,u){let radius=5+len*t-2.6*u*u*t,ang=a+u*(.296-.18*t**6);return [radius*sin(ang),5+h*t**1.7+(1-u*u)*2.4*sin(t*PI)-1.1*u*u,-d+radius*cos(ang)]}
for(let j=0;j<=12;j++)for(let k=0;k<=8;k++){
vs.push(...tip(j/12,k/4-1));let n=j*9+k
if(j*k)idx.push(n-10,n-9,n,n-10,n,n-1)}
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setIndex(idx);g.computeVertexNormals();mesh(g,ivory,p)
for(let k of [-1,1])tube(p,0xb4ebff,[0,.25,.5,.75,1].map(t=>tip(t,k)),.128)
tube(p,0xfff3dc,[-1,-.5,0,.5,1].map(u=>tip(1,u)),.23)
halo(p,0x489bff,...tip(.42,0),11,13,.68)
}}


function orb(p,m,x,y,z,w,h,b){let o=mesh(new T.SphereGeometry(1,18,12),m,p,x,y,z);o.scale.set(w,h,b);return o}
function ring(p,m,x,y,z,rad,w){let o=mesh(new T.TorusGeometry(rad,w,5,48),m,p,x,y,z);o.rotation.x=PI/2;return o}
{
let d=122,p=site(d,3);p.userData.statue=true;let dummyMerlion=0,z=-d
disk(p,0x304972,0,1,z,9,12,2);disk(p,0xbdfaff,0,2,z,9,9,.25)
for(let i=0;i<7;i++)ring(p,i%2?0x57e7ff:ivory,0,2.4+i*.39,z,7-i*.65,.46)
let marble=new T.MeshStandardMaterial({color:0xfff8ee,emissive:0x576d91,roughness:.58})
for(let i=0;i<12;i++){
let t=i/11;orb(p,marble,-2.9*sin(t*PI),4+t*10,z,3.4-t*.9,1.7,3.3-t*.4)
for(let j=0;j<5;j++){let a=j*PI/5;orb(p,ivory,-2.9*sin(t*PI)+(3.1-t)*cos(a),4+t*9,z+(3-t*.4)*sin(a),.62,.84,.53)}}
orb(p,marble,0,15,z,3.99,4.5,3.93)
for(let i=0;i<12;i++){let a=i*PI/6;orb(p,ivory,-1.4,15+4.13*sin(a),z+3.82*cos(a),1.85,1.27,1.24)}
for(let k of [-1,1]){
orb(p,ivory,0,18.66,z+k*2.52,1,1.73,1.04);orb(p,0x17243d,2.94,16.35,z+k*2.13,.59,.46,.47)
orb(p,marble,3.35,15.09,z+k*.95,1.91,1.21,1.37)}
orb(p,0x2a3a51,4.92,15.71,z,.67,.61,.9);orb(p,0x203854,3.99,13.69,z,1.1,.69,1.54);orb(p,ivory,3.45,12.94,z,1.69,.55,1.66)
for(let i=-3;i<=3;i++)tube(p,i===0?0xffffff:0x94eeff,Array.from({length:12},(_,j)=>[4+j*1.16,13.74+j*.56-j*j*.158+i*.099,z+j*1.28+i*.14]),.115)
for(let j=0;j<10;j++)halo(p,0xb5f5ff,16+r()*3,.6+r(),z+13+r()*2,5,4,.66)
}
{
let p=site(382,24)
for(let [x,z,h] of [[0,-382,27],[21,-399,35],[-4,-415,21],[29,-362,24],[3,-346,19]]){
let m=h===27?0xff4fbe:h===35?0x25ffde:0xa26aff
disk(p,0x322645,x,h*.35,z,1.35,3,h*.7)
for(let j=0;j<16;j++){
let a=j*PI/8,pt=(w,y,b)=>[x+w*cos(a+b),h*y,z+w*sin(a+b)]
tube(p,j%3?m:gold,[pt(3,0,0),pt(1.66,.46,.37),pt(2.32,.72,.66),pt(6,.92,.87),pt(h*.35,1,1.08)],.127)
}
for(let j=0;j<4;j++)ring(p,m,x,h*(.89+.036*j),z,h*(.14+.058*j),.129)
halo(p,m,x,h*.89,z,39,24,.69)
}tube(p,gold,[[0,17,-382],[12,14,-388],[21,21,-399]],.36)
}
{
let p=site(689,-109),thorn=new T.ConeGeometry(1.92,3.2,4)
for(let [x,z,rad] of [[0,-683,24],[34,-718,21]]){
let o=mesh(new T.SphereGeometry(rad,40,18,0,2*PI,0,PI/2),windows[4],p,x,1,z);o.scale.y=.77
for(let j=0;j<11;j++){
let a=.09+j*.135,n=Math.ceil(44*cos(a))
for(let k=0;k<n;k++){
let b=(k+(j%2)*.5)*PI*2/n,u=rad*cos(a)*cos(b),v=rad*cos(a)*sin(b)
let spike=mesh(thorn,j%3?ivory:0xf1c793,p,x+u,1+rad*.77*sin(a),z+v)
spike.quaternion.setFromUnitVectors(new V(0,1,0),new V(u,rad*sin(a),v).normalize())
}}
ring(p,gold,x,1.5,z,rad,.45)
}}
{
let p=site(806,0)
box(p,0x283858,0,7.9,-806,114,.82,6)
for(let k of [-1,1]){
box(p,0xff759e,0,8.37,-806+k*3,114,.13,.13)
for(let x=-52;x<=52;x+=13)if(abs(x)>8)box(p,0x496184,x,4,-806+k*2,.62,8,.74)
for(let i=0;i<2;i++){
let pts=[]
for(let x=-56;x<=56;x+=.5){let a=k*x*.44+PI*i;pts.push([x,11.6+3.55*cos(a),-806+3.55*sin(a)])}
mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>new V(...a))),320,.155,5),k===1?0xf86498:0x70faff,p)}
}
for(let i=-55;i<56;i+=3)mesh(new T.TorusGeometry(3.54,.076,5,24),0xb8cbea,p,i,11.6,-806).rotation.y=PI/2
}
{
let p=site(960,78)
box(p,windows[4],0,11,-960,62,22,25)
for(let j=0;j<6;j++)box(p,j%2?gold:ivory,0,j*4.47,-960,64,.66,26.7)
for(let k=-14;k<=14;k++){
box(p,ivory,k*2.15,11,-946.58,.64,22,.87)
if(k%2===0){box(p,0xffedc3,k*2.15,8,-945.7,1.04,16,1.03);halo(p,gold,k*2.15,5,-944.9,4,13,.61)}}
box(p,0x354058,0,23.5,-960,52,3.4,19);box(p,gold,0,25.2,-960,53,.29,20)
for(let x of [-17,0,17])for(let k of [-1,1]){
let z=-920+k*2.68
box(p,ivory,x,3,z,17,.61,.42)
tube(p,0xffedcc,[[x-8.5,3,z],[x-5,7,z],[x,8.1,z],[x+5,7,z],[x+8.5,3,z]],.28)
box(p,ivory,x-8.5,2,z,1,4,1)
for(let j=-7;j<=7;j++)box(p,0xffc568,x+j,3+(5-j*j*.073)/2,z,.081,5-j*j*.073,.11)
}}
{
let p=site(1125,-87)
for(let i=0;i<14;i++){
let x=(i%5)*16-33,z=-1100-27*Math.floor(i/5),h=39+(i*37%76)
box(p,windows[i%5],x,h*.5,z,14,h,16)
box(p,0x173453,x,h+2,z,12,4,14)
for(let k of [-1,1])box(p,i%2?blue:gold,x+k*6.85,h*.5,z+8.1,.26,h,.31)
box(p,0xc8ffff,x,h+4,z,12,.34,14);box(p,red,x,h+6,z,.51,1.4,.51)
}}

for(let d of [84,267,385,427,477,527,577,620,755,861,1006,1157]){
let p=chunk(d);p.userData.detail=true
for(let k of [-1,1])for(let j=0;j<3;j++){
let z=d+j*9,x=X(z)+k*7.14,l=k===1?0x64edff:0xff4968
box(p,0x172136,x,2.3,-z,.27,4.6,.29)
box(p,l,x,3,-z+.17,.169,3.15,.04);halo(p,l,x,2.9,-z+.24,1.6,6,.57)
box(p,0x061126,x,1.7,-z+.18,.87,1.35,.19)
for(let h=0;h<3;h++)box(p,l,x,1.37+h*.33,-z+.31,.58,.091,.058).rotation.z=k*.44
}}



﻿const neon=[0xff2263,0x12ffff,0xff9223,0xb056ff,0xff4947],signs=new Map()
function sign(p,text,color,x,y,z,w,h,a=0){
let key=text+color
if(!signs.has(key))signs.set(key,new T.MeshBasicMaterial({map:tex(768,192,c=>{
let col='#'+color.toString(16).padStart(6,'0')
c.fillStyle='#140b21';c.fillRect(0,0,768,192);c.strokeStyle=col;c.lineWidth=8;c.strokeRect(6,6,756,180);c.fillStyle='#fff4e9';c.shadowColor=col;c.shadowBlur=19;c.textAlign='center';c.font='900 98px Microsoft YaHei,Arial';c.fillText(text,384,132,718)})}))
box(p,signs.get(key),x,y,z,w,h,.16,a)
halo(p,color,x,y,z+.23,w*1.55,h*2.3,.4)
}
{
}
﻿﻿{
const kits=['Building_Small_1','Building_Medium_2_001','Building_Large_2']
for(let [j,d] of [0,17,35,55,97,133,239,327,632,733,923,1050].entries()){
let p=chunk(d);p.userData.detail=true;p.userData.dense=true
for(let k of [-1,1]){
if(d===55||d===97||d===133||d===35&&k===-1)continue
if(d>60&&k===(j%2?1:-1))continue
let name=d<60?kits[(j+(k>0?1:0))%3]:['building-a','building-f','building-skyscraper-b'][j%3]
let w=d<60?16.9:18,h=d<60?(k<0?10.7+j*.4:12.8-j):28
let b=instance(name,p,X(d)+k*(d<60?17.24:26),0,-d,-k*PI/2+yaw(d),w,h,14)
b.traverse(o=>{if(!o.isMesh)return
let t=o.material=o.material.clone()
t.envMap=studio;t.envMapIntensity=.31
if(d<60&&/RedBrick|Trim|Concrete/.test(t.name)){
let paint=[0xfd98ac,0x77dac2,0xfcca71,0x75b9ee][(j+(k===1?2:0))%4]
t.color.setHex(/Trim/.test(t.name)?0xffe0b4:paint)
t.emissive.setHex(/Trim/.test(t.name)?0xb29b84:paint);t.emissiveIntensity=/Trim/.test(t.name)?.135:.21
t.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
 vec4 clay=texture2D(map,vMapUv);diffuseColor.rgb*=.47+.77*dot(clay.rgb,vec3(.3,.5,.2));
#endif`)}
}
else if(/glass/i.test(t.name)){t.color.setHex(0x628799);t.metalness=.64;t.roughness=.145}
else if(/interior/i.test(t.name)){t.emissiveMap=t.map;t.emissive.setHex(j%2?0xffc58b:0xffdbbe);t.emissiveIntensity=.25}
else{t.color.multiply(new T.Color([0x71605a,0x527588,0x71584c,0x756658][(j+(k===1?1:0))%4]));t.roughness=.66}
if(d<60){
const prior=t.onBeforeCompile
t.customProgramCacheKey=()=> 'arcade-'+t.name
t.onBeforeCompile=shader=>{
prior(shader)
shader.vertexShader='varying vec3 arcadeCoord;\n'+shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\narcadeCoord=(modelMatrix*vec4(transformed,1.)).xyz;')
shader.fragmentShader='varying vec3 arcadeCoord;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
float wallY=arcadeCoord.y, bayX=abs(fract((arcadeCoord.z+.36)/3.26)-.5)*3.26;
float arch=length(vec2(bayX,max(0.,wallY-1.76)));
if(wallY<3.28 && wallY>.2){
float shade=smoothstep(.23,2.64,wallY);
vec3 recess=mix(vec3(.017,.012,.014),vec3(.24,.119,.044),shade*.62);
float bars=step(.055,abs(fract(arcadeCoord.z*1.64)-.5))*step(.045,abs(fract(wallY*1.35)-.5));
recess*=.38+.62*bars;
if(arch<1.245)outgoingLight=recess;
else if(arch<1.38)outgoingLight=vec3(.54,.39,.24)*.64;
else outgoingLight*=.51;
}
#include <opaque_fragment>`)}
}
})
let lamp=instance('light-curved',p,X(d)+k*8.36,0,-d,-k*PI/2,1.82,6.65,1.62)
halo(p,k>0?0x75c6ff:0xffbf82,X(d)+k*7.84,6.18,-d,4.53,4.53,.61)
if(d<60){
let title=(k===1?['商场  JUNCTION','武吉士  BUGIS','熟食  HAWKER','夜市  MARKET']:['茶室  TEA HOUSE','咖啡  KOPI','花巷  BLOOM','织造  WEAVERS'])[j]
sign(p,title,k===1?0x5098ac:0xc47e45,X(d)+k*10.12,3.44,-d,7.2,1.12,-k*PI/2)
instance('planter',p,X(d)+k*9.13,0,-d-3.2,0,1.06,.68,1.31)
}
}}
for(let d of [118,258,672,1004,1070,1130]){
let p=chunk(d);p.userData.detail=true
let o=instance(d%4?'Tree1':'Tree2',p,X(d)+9.43,0,-d,0,3.15,5.71,4)
o.traverse(a=>{if(a.isMesh){let f=m=>new T.MeshStandardMaterial({color:m.name==='Leaves'?0x234538:0x372926});a.material=Array.isArray(a.material)?a.material.map(f):f(a.material)}})
let signpost=instance('Sign_NoParking',p,X(d)-8.27,0,-d,PI/2,.126,2.74,.65)
signpost.traverse(a=>{if(a.isMesh){let f=m=>mat(/Red/.test(m.name)?0xd43d3a:/White/.test(m.name)?0xefead8:0x343945);a.material=Array.isArray(a.material)?a.material.map(f):f(a.material)}})
}
}


// Painted shopfronts, river warehouses, and covered arcades.
let shutters=[0x353e46,0x162838,0x3a2422],lit=[0xd4a368,0x8b583d,0x524039]
function row(d,k,count,theme){
let p=chunk(d+count*3);p.userData.detail=true
let palettes=[[0x984337,0x4f8184,0xcd974f,0x304960,0xac645d],[0x745194,0x246f84,0x956045,0x39687d,0x853957],[0x8d4232,0x944b38,0x6d4035,0x82443a,0x8e703e]][theme]
for(let j=0;j<count;j++){
let z=-d-j*6.32,x=X(-z)+k*(theme===1?26:10.85),wall=palettes[j%5],h=7.86+(j%3)*.65
let u=(a,y,b,w,l,f,m)=>box(p,m,x+k*a,y,z+b,w,l,f)
u(3,h/2,0,5.84,h,6.44,wall);u(-.02,1.69,0,.19,3.36,5.88,0x111725)
for(let a of [-2.92,2.92]){u(-.68,1.84,a,.43,3.68,.38,0xab9684);u(-.68,.523,a,.55,1.04,.52,0x646161)}
u(-.65,3.61,0,1.78,.19,6.38,0x493437);u(-.08,h,0,.57,.285,6.48,0xb5a58b)
for(let q of [-1.85,0,1.85]){
u(-.17,5.79,q,.23,2.28,1.42,0xaf9881);u(-.31,5.79,q,.091,2.08,1.24,shutters[(j+1)%3])
for(let b=0;b<8;b++)u(-.38,4.98+b*.219,q,.085,.065,1.22,0x526066)
u(-.21,1.91,q,.124,2.55,1.69,lit[(j+Math.round(q+2))%3])
for(let b of [-.5,.5])u(-.31,1.94,q+b,.064,2.69,.065,0x4b3831)
u(-.27,2.78,q,.14,.095,1.75,0x332a2c)
if(theme===2){
orb(p,0xb92114,x-k*1.58,3.04,z+q,.277,.372,.286)
u(-1.58,2.63,q,.043,.31,.042,0xe68627);halo(p,0xff481c,x-k*1.62,3,z+q,1.67,1.72,.49)}
}
if(theme===0&&j%3===1){
let art=tex(512,384,c=>{c.fillStyle='#162236';c.fillRect(0,0,512,384)
for(let i=0;i<25;i++){c.fillStyle=['#ff894e','#665cac','#10777b','#eec57c','#a33c4e'][i%5];c.beginPath();c.ellipse(r()*512,r()*384,15+r()*77,9+r()*35,r()*PI,0,PI*2);c.fill()}
c.font='italic 900 107px Arial';c.fillStyle='#ffecd6';c.fillText('哈芝巷 HAJI',77,236)})
box(p,new T.MeshBasicMaterial({map:art}),x-k*.47,5.91,z,5.75,3.56,.077,-k*PI/2)}
let title=[['哈芝巷  HAJI LANE','三巷  LANE THREE','蜡染  BATIK','咖啡  KOPI','画室  STUDIO','织物  TEXTILES'],['克拉码头  CLARKE QUAY','河畔  RIVER HOUSE','码头  PIER','河岸  THE QUAY','夜航  NIGHT CRUISE'],['牛车水  CHINATOWN','南洋  SOUTH SEAS','茶馆  TEA ROOM','新春  SPRING','南街  SOUTH ST','药行  APOTHECARY']][theme]
sign(p,title[j%title.length],theme===2?0xdf502f:theme===1?0x9f83e8:0xebb075,x-k*.74,3.94,z,5.24,.894,-k*PI/2)
if(theme===1){u(-.77,.34,0,2.54,.62,6.61,0x242138);u(-2.07,.58,0,.13,.095,6.5,[0xf8659e,0x6bd4ff,0xffc177][j%3]);halo(p,0xd574b7,x-k*2,1.07,z,4.3,3.8,.52)}
}}
row(89,1,10,0);row(615,1,12,1);row(827,-1,10,2);row(845,1,6,2)
{
let d=262,p=site(d,12),z=-d
let brass=new T.MeshStandardMaterial({color:0xffb736,emissive:0x70420c,roughness:.28,metalness:.58,envMap:skytex.clone()});brass.envMap.mapping=T.EquirectangularReflectionMapping
box(p,0xc1a877,0,5.28,z,31,11,26)
for(let i=-3;i<=3;i++){
box(p,0x293444,i*3.88,4.24,z+13.2,2.74,6.48,.48)
orb(p,0x293444,i*3.88,7.45,z+13.15,1.38,1.72,.26)
box(p,gold,i*3.88+1.74,5.1,z+13.32,.19,10.19,.27)}
disk(p,0x604535,0,11.28,z,10,10,1.34)
let shape=[[.1,0],[8.61,0],[9,1.47],[9.24,3.36],[8.76,5.62],[7.12,7.49],[4.2,9.31],[1.41,10.54],[.21,12]]
mesh(new T.LatheGeometry(shape.map(v=>new T.Vector2(...v)),56),brass,p,0,11.9,z)
disk(p,gold,0,24.8,z,.094,.17,3.46);halo(p,0xffb85c,0,17,z+7,28,18,.32)
for(let k of [-1,1]){disk(p,0xe5d09d,k*14,8.3,z+10,1.41,1.7,16.6);disk(p,0x514336,k*14,15.3,z+10,2.18,2.13,.52);orb(p,brass,k*14,17.32,z+10,1.79,1.88,1.79);disk(p,gold,k*14,20,z+10,.048,.09,2.9)}
}
{
let p=chunk(308);p.userData.detail=true
for(let d=279;d<=336;d+=4){
let x=X(d)-15.8,z=-d
for(let k of [-1,1])box(p,0x607284,x+5.8*k,3.42,z,.22,6.84,.25)
tube(p,0x8a9bab,[[x-5.8,6.8,z],[x-3,9.45,z],[x,10.25,z],[x+3,9.45,z],[x+5.8,6.8,z]],.17)
for(let j=-3;j<=3;j++)line(p,j%2?0xffe7b4:0x547994,[x+j*1.8,10.2-j*j*.29,z],[X(d+4)-15.8+j*1.8,10.2-j*j*.29,z-4],.132)
}
let gl=new T.MeshBasicMaterial({color:0x638ca4,transparent:true,opacity:.35,side:T.DoubleSide})
for(let d=279;d<336;d+=4)for(let j=-3;j<3;j++){
let pts=[];for(let a of [d,d+4])for(let b of [j,j+1])pts.push(X(a)-15.8+b*1.8,10.2-b*b*.29,-a)
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex([0,1,2,1,3,2]);mesh(g,gl,p)}
sign(p,'武吉士  BUGIS JUNCTION',0x7ba9cf,X(279)-15.8,6.91,-278.9,11.12,1.39)
}
{
for(let d of [11,27,842,856,874]){
let p=chunk(d);p.userData.detail=true
let pos=i=>[X(d)+i*1.49,6.28+.057*i*i,-d]
for(let i=-6;i<=6;i++){
let [x,y,z]=pos(i)
if(i<6)line(p,0x382b2d,pos(i),pos(i+1),.024)
if(i%2===0&&d<40)continue
orb(p,0xe32d19,x,y-.32,z,.213,.283,.215)
halo(p,0xff4f19,x,y-.32,z,1.48,1.68,.58)
}}
let p=chunk(1090);p.userData.detail=true
let bark=0x49372e,greens=[0x285852,0x123c38,0x3d6154]
for(let j=0;j<18;j++){
let d=998+j*9.12,x=X(d)+12+r()*6,h=6+r()*7
let base=X(d)+19
box(p,0x756353,base,-.01,-d,19,.49,10.06,yaw(d))
tube(p,bark,[[x,.16,-d],[x-.29,2,-d],[x+.78,h*.71,-d],[x+1.58,h,-d]],.243)
for(let i=0;i<10;i++){
let a=i*.628+j,u=sin(a),v=cos(a),w=3+r()*2
let pts=[],idx=[]
for(let q=0;q<=8;q++)for(let side of [-1,1]){
let t=q/8,b=side*.57*sin(PI*t)
pts.push(x+1.58+u*w*t+v*b,h+sin(t*PI)*1.56-t*t*1.92+(i%3)*.23,-d+v*w*t-u*b)
let n=pts.length/3-1;if(q&&side===1)idx.push(n-3,n-2,n,n-3,n,n-1)}
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);let leaf=mat(greens[i%3]);leaf.side=T.DoubleSide;mesh(g,leaf,p)}
halo(p,0xffbc71,x,1,-d,3.24,4.65,.6)
if(j<5){let ds=[6,19,38,78,96][j],side=j%2?1:-1,copy=chunk(ds);copy.userData.detail=true
for(let obj of p.children.slice(-12,-1)){
let o=obj.clone();o.position.x+=X(ds)+side*9.33-x;o.position.z+=d-ds;copy.add(o)}
}
}
for(let j=0;j<12;j++)box(p,0xfcdeb3,63+r()*46,1.55,-990-j*15,.64,.14,.11)
}


// Batch static architecture by material and route segment.
for(let p of chunks){
let batches=new Map
for(let o of [...p.children])if((o.geometry===cube||o.geometry?.type==="ConeGeometry")&&!o.isInstancedMesh){let key=o.material.uuid+o.geometry.uuid,a=batches.get(key)||[];o.updateMatrix();a.push(o.matrix);a.mat=o.material;a.geo=o.geometry;batches.set(key,a);p.remove(o)}
for(let [m,a] of batches){let o=add(new T.InstancedMesh(a.geo,a.mat,a.length),p);a.forEach((v,i)=>o.setMatrixAt(i,v))}
}
let wet=new T.ShaderMaterial({uniforms:{asphalt:{value:library.asphalt_track_diff_1k},streetB:{value:library.asphalt_pit_lane_diff_1k},normalTex:{value:library.asphalt_track_nor_gl_1k},rough:{value:library.clean_asphalt_rough_1k},mirror:{value:rt.texture},size:{value:new T.Vector2()},pos:{value:new V()},angle:{value:0},time:{value:0}},vertexShader:`
varying vec3 P;
void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,fragmentShader:`
varying vec3 P;
uniform sampler2D mirror,asphalt,streetB,normalTex,rough;uniform vec2 size;uniform vec3 pos;uniform float time,angle,effects;
float hash(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
vec2 uv=gl_FragCoord.xy/size;uv.y=1.-uv.y;
vec2 q=P.xz;float d=length(P-cameraPosition);
float x=abs(q.x+29.*sin(q.y*.015707963)-14.*sin(q.y*.031415926));
bool sea=x>7.8;
float grain=noise(q*vec2(54.,106.)),puddle=noise(q*vec2(1.5,.65));
float f=(noise(q*vec2(5.,32.)+float(sea)*time)-.5)*.027+(grain-.5)*.008+(puddle-.5)*.032;
vec2 roadUV=q*.235;
float asp=mix(texture2D(asphalt,roadUV).r,texture2D(streetB,roadUV).r,smoothstep(390.,410.,-q.y)*(1.-smoothstep(600.,620.,-q.y)));
float wetness=texture2D(rough,roadUV*.5).r;
vec2 N=texture2D(normalTex,roadUV).xy-.5;
if(!sea){uv+=N*vec2(.022,.049);puddle=mix(puddle,1.-wetness,.27);}
uv+=vec2(.23,1.)*f*(sea?2.8:1.);
vec3 refl=texture2D(mirror,uv).rgb*.4;
for(int i=1;i<=3;i++){vec2 a=vec2(.0008,.011+effects*.012)*float(i);refl+=.1*(texture2D(mirror,uv+a).rgb+texture2D(mirror,uv-a).rgb);}
vec3 col=vec3(.004,.007,.012)+refl*(.095+smoothstep(.23,.85,puddle)*.32+grain*.04);
if(!sea){
float stripe=1.-smoothstep(.05,.093+d*.0009,abs(x-6.57));
vec2 v=q-pos.xz;float z=-v.y*cos(angle)-v.x*sin(angle),l=abs(v.x*cos(angle)-v.y*sin(angle));
float beam=smoothstep(1.7,4.,z)*exp(-max(z,0.)*.055)*exp(-pow(abs(l-.88)/max(1.,1.3+z*.14),2.));
col+=vec3(.15,.224,.313)*beam*(.82+grain*.12)+stripe*(.21+.5*beam)*vec3(.83,.87,.9);
col*=.65+asp*.61+grain*.073;col+=vec3(.012,.015,.018)*asp;
col*=1.-.94*exp(-pow(l/1.2,4.)-pow(abs(z)/2.55,4.));
col+=vec3(1.,.006,.009)*exp(-abs(l-.8)*4.-abs(z+2.3)*.83)*(.088+grain*.09)*step(z,-2.);
}else col*=vec3(.53,.66,.85);
gl_FragColor=vec4(mix(col,vec3(.035,.064,.15),smoothstep(60.,390.,d)),1.);
#include <colorspace_fragment>
}`})
let ground=mesh(new T.PlaneGeometry(1400,1400),wet);ground.rotation.x=-PI/2
let car=group(),body=group(car)
const env=tex(1024,512,(c,w,h)=>{c.fillStyle='#172643';c.fillRect(0,0,w,h);for(let i=0;i<220;i++){c.fillStyle=['#edfaff','#76ceff','#ffba88','#020522'][i%4];c.fillRect(r()*w,110+r()*160,r()*14,r()*110)}c.fillStyle='#080912';c.fillRect(0,282,w,230);c.fillStyle='#b6cfff';c.fillRect(0,72,w,20)})
env.mapping=T.EquirectangularReflectionMapping
const paint=new T.MeshStandardMaterial({color:0xf20009,metalness:.48,roughness:.23,envMap:env,envMapIntensity:1.1}),glass=new T.MeshStandardMaterial({color:0x0a1424,roughness:.16,metalness:.73,envMap:env,envMapIntensity:.52}),black=0x080a11
add(new T.HemisphereLight(0xfff6ff,0x694575,1.2))
let sun=add(new T.DirectionalLight(0xffebdd,1.4));sun.position.set(4,7,3)
function loft(rows,m){
let a=[],idx=[]
for(let [z,w,b,h,top] of rows){
let start=a.length/3
for(let [u,y] of [[-1,b],[-1,h-.11],[-.96,h-.035],[-.84,h],[-.58,top-.015],[0,top],[.58,top-.015],[.84,h],[.96,h-.035],[1,h-.11],[1,b]])a.push(w*u,y,z)
if(start)for(let i=start;i<start+10;i++)idx.push(i-11,i,i+1,i-11,i+1,i-10)
}
let g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setIndex(idx);g.computeVertexNormals();m.side=T.DoubleSide;mesh(g,m,body)
}
﻿const tire=new T.MeshStandardMaterial({color:0x171923,roughness:.63,metalness:.12}),carbon=0x0b0e16
const balls=new T.SphereGeometry(1,20,12)
function oval(p,m,x,y,z,w,h,d){let o=mesh(balls,m,p,x,y,z);o.scale.set(w,h,d);return o}
﻿﻿let polish=new T.MeshStandardMaterial({color:0x8a929d,roughness:.26,metalness:.86,envMap:env,envMapIntensity:1.65})
let graphite=new T.MeshStandardMaterial({color:0x191923,roughness:.36,metalness:.53,envMap:env})
let rubber=new T.MeshStandardMaterial({color:0x111219,roughness:.78,metalness:.05})
﻿function racer(color,accent,num){
let root=group(),shell=group(root),wheels=[],mist=[],trails=[]
let name=num==='07'?'SportsCar2':({12:'SportsCar',19:'SportsCar',26:'SportsCar2',33:'SportsCar2',40:'sedan-sports',47:'SportsCar',54:'SportsCar'})[num]
let ken=name==='sedan-sports'
let m=new T.MeshPhysicalMaterial({color:num==='07'?0xae0014:color,roughness:.21,metalness:.51,clearcoat:1,clearcoatRoughness:.074,envMap:studio,envMapIntensity:1.36})
let windows=new T.MeshStandardMaterial({color:0x0d1622,metalness:.7,roughness:.115,envMap:studio,envMapIntensity:1.33})
let car=instance(name,shell,0,.012,0,PI,2.19,name==='sedan-sports'?1.38:1.316,4.66)
let silver=new T.MeshStandardMaterial({color:0x9198a1,envMap:studio,roughness:.28,metalness:.87,envMapIntensity:.91})
let light=new T.MeshBasicMaterial({color:0xff182d}),head=new T.MeshBasicMaterial({color:0xc6efff})
let wheelParts=[]
car.traverse(o=>{
if(!o.isMesh)return
if(!ken&&!/wheel/i.test(o.name))o.geometry=toCreasedNormals(o.geometry.clone(),1.06);let choose=a=>{if(ken){let copy=a.clone();copy.envMap=studio;copy.envMapIntensity=1.1;copy.roughness=.32;copy.metalness=.46;return copy}
return /Tail/i.test(a.name)?light:/Head/i.test(a.name)?head:/Window/i.test(a.name)?windows:/black/i.test(a.name)?rubber:/grey/i.test(a.name)?silver:m}
o.material=Array.isArray(o.material)?o.material.map(choose):choose(o.material)
if(/wheel/i.test(o.name))wheelParts.push(o)
})
for(let part of wheelParts){
if(!ken){part.geometry=part.geometry.clone();part.geometry.computeBoundingBox();let c=part.geometry.boundingBox.getCenter(new V());part.geometry.translate(-c.x,-c.y,-c.z);part.position.add(c)}
wheels.push(part)}
for(let k of [-1,1]){
let y=name==='SportsCar2'?.841:.745,z=name==='SportsCar2'?2.19:2.14
halo(shell,0xff1628,k*.779,y,z,.98,.38,.53)
for(let j=0;j<4;j++)trails.push(halo(shell,0xff1026,k*.802,y,z+j*.115,.41,.095,.19))
for(let j=0;j<6;j++)mist.push(halo(root,0xc3d9e5,k,0,2,1,1,.16))
}
let lamp=halo(shell,0xff241b,0,.687,2.445,1.17,.12,.16)
return {root,shell,wheels,mist,lamp,trails,m,windows}
}


let player=racer(0xff0616,0xffdb86,'07');car=player.root;body=player.shell;let wheels=player.wheels
let racers=[[3,-3.85,47,0x00dcff,0xfeff37],[8,3.62,55,0xff7600,0xffde00],[15,.6,52,0x9540ff,0xff6dff],[21,-3.8,51,0xffd000,0xff4d23],[27,3,49,0x13e49a,0x70ffbe],[38,-.7,53,0x1371ff,0x64fcff],[-15,4.6,63,0xee2376,0xffdeff]].map(([d,l,speed,c,a],i)=>({...racer(c,a,String(12+i*7)),d,l,speed,start:d}))
// Merge rigid car parts once. Wheel meshes retain their separate spin axes.
function combine(parent){
let groups=new Map()
for(let o of [...parent.children]){
if(!o.isMesh||!o.geometry.attributes.uv)continue
o.updateMatrix()
let a=groups.get(o.material)||[];a.push(o);groups.set(o.material,a)
}
for(let [m,arr] of groups){
if(arr.length<2)continue
let data={position:[],normal:[],uv:[]},index=[],n=0
for(let o of arr){
let geo=o.geometry.clone().applyMatrix4(o.matrix)
for(let key in data)data[key].push(...geo.attributes[key].array)
for(let i of geo.index.array)index.push(n+i)
n+=geo.attributes.position.count;parent.remove(o);geo.dispose()
}
let g=new T.BufferGeometry()
for(let key in data)g.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='uv'?2:3))
g.setIndex(index);mesh(g,m,parent)
}}
for(let o of [player,...racers]){combine(o.shell);o.wheels.forEach(combine)}


function animateCar(o,speed,dt){
o.wheels.forEach(w=>w.rotation.x-=dt*speed/.41)
o.windows.envMapRotation.y=o.m.envMapRotation.y=.31*sin(-o.root.position.z*.118)+o.root.rotation.y; o.trails.forEach((p,j)=>p.material.opacity=(1-j%5/5)*.41*Math.min(1,speed/42));o.lamp.material.opacity=.12
o.mist.forEach((p,i)=>{let t=(i%6/6+time*1.64)%1;p.position.set((i<6?-1:1)*(1+t*.59),.2+t*(.85+.39*sin(i*9)),1.95+t*5.8);p.scale.set(.63+t*3.1,.61+t*2.3,1);p.material.opacity=(1-t)*.52*Math.min(1,speed/24)})
}
﻿// Oriented safety envelopes enclose both wings and wheel sidewalls.
function envelope(d,lane,a=yaw(s+d)){
return {d,lane,u:X(s+d)+lane,c:cos(a),t:sin(a)}
}
function intersects(a,b,pad=0){
let dx=a.u-b.u,dz=b.d-a.d
if(abs(dz)>6.4+pad||abs(dx)>6.4+pad)return false
let c=abs(a.c*b.c+a.t*b.t),t=abs(a.t*b.c-a.c*b.t)
let w=1.305*(1+c)+2.56*t+pad,h=2.56*(1+c)+1.305*t+pad
return [a,b].every(q=>abs(dx*q.c-dz*q.t)<w&&abs(dx*q.t+dz*q.c)<h)
}
﻿let shake=0,crashSound,railTime=-1,sideHits=0,rearHits=0,railHits=0,wallErrors=0,impulse=0,drag=0
let fragments=[],sparks=new Float32Array(480*12),heat=new Float32Array(480*12),sg=new T.BufferGeometry()
sg.setAttribute('position',new T.BufferAttribute(sparks,3));sg.setAttribute('color',new T.BufferAttribute(heat,3))
let sprayFX=add(new T.LineSegments(sg,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})));sprayFX.frustumCulled=false
let flare=halo(S,0xff740c,0,0,0,2.6,2.1,0),firePool=mesh(new T.PlaneGeometry(2.7,6.3),new T.MeshBasicMaterial({map:glow,color:0xff5c08,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:0}));firePool.rotation.x=-PI/2
function contact(u,d,side,strength,hard){
if(v<2)return
let a=yaw(s+d),c=cos(a),b=sin(a)
let n=hard?65:14
for(let i=0;i<n;i++){
let trail=4+r()*17,across=-side*(.15+r()*4.2)
fragments.push({u,d:s+d,h:.27+r()*.31,dx:b*trail+c*across,dz:c*trail-b*across,dy:r()*6.9-1,age:0,life:.13+r()*.39,len:.009+r()*.021})}
if(fragments.length>480)fragments.splice(0,fragments.length-480)
flare.position.set(u,.47,-s-d);firePool.position.set(u,.076,-s-d+.48);firePool.rotation.z=a
flare.material.opacity=hard?1.6:.92;firePool.material.opacity=1.12
shake=Math.max(shake,hard?.089:.023)
crashSound?.(hard,strength)
}
function drawSparks(dt){
shake*=exp(-dt*14);flare.material.opacity*=exp(-dt*16);firePool.material.opacity*=exp(-dt*9)
let j=0
fragments=fragments.filter(p=>{
p.age+=dt;p.u+=p.dx*dt;p.d-=p.dz*dt;p.dy-=19*dt;p.h+=p.dy*dt
if(p.h<0){p.h=.025;p.dy=abs(p.dy)*.36}
if(p.age>p.life)return false
let z=-s-((p.d-s+L*1.5)%L-L*.5),f=1-p.age/p.life
sparks.set([p.u,p.h,z,p.u-p.dx*p.len,p.h-p.dy*p.len,z-p.dz*p.len,p.u,.045,z,p.u-p.dx*p.len,.045,z-p.dz*p.len-.19],j)
heat.set([3*f,1.42*f,.23*f,1.2*f,.26*f,0,1.1*f,.24*f,.014,.29*f,.045*f,0],j);j+=12;return true})
sg.setDrawRange(0,j/3);sg.attributes.position.needsUpdate=sg.attributes.color.needsUpdate=true
}
function railBounds(z,a){
let left=-20,right=20,ld=0,rd=0
for(let k of [-1,1])for(let h of [-1,1]){
let u=k*1.29*cos(a)+h*2.54*sin(a),d=k*1.29*sin(a)-h*2.54*cos(a),off=X(z+d)-X(z)-u
if(off+7.14<right){right=off+7.14;rd=d}
if(off-7.14>left){left=off-7.14;ld=d}}
return {left,right,ld,rd}
}
function edge(dt){
let {left,right,ld,rd}=railBounds(s,yaw(s)-drift)
if(x>right||x<left){
let k=x>right?1:-1,d=k>0?rd:ld,hard=time-railTime>.23
x=k>0?right:left
contact(X(s+d)+k*7.13,d,k,abs(vx),hard);railHits++
v*=hard?.87:exp(-.54*dt);vx=hard?-k*abs(vx)*.21:0
railTime=time
}
if(x>right+.001||x<left-.001)wallErrors++
}
function impact(a,b,o,dt){
let dx=a.u-b.u,dz=b.d-a.d,lateral=dx*b.c-dz*b.t,long=dx*b.t+dz*b.c
let side=Math.sign(lateral)||1,rear=abs(long)>4.33,other=b.car
let hard=time-(o.hit??-1)>.21
o.hit=time
if(rear){
let ahead=long<0?1:-1,closing=(other?other.speed+(other.kick||0):v)-(o.speed+(o.kick||0))
let force=hard?Math.max(1.1,Math.min(15,abs(closing)*.61)):0
o.kick=(o.kick||0)+ahead*force
if(other)other.kick=(other.kick||0)-ahead*force
else{v=Math.max(0,v-ahead*force);drag-=ahead*force;rearHits++}
}else{
let force=hard?3.8:.39
o.shove=clamp((o.shove||0)+side*force,7)
if(other)other.shove=clamp((other.shove||0)-side*force,7)
else{impulse=clamp(impulse-side*force,7);v*=hard?.94:.998;sideHits++}
o.kick=(o.kick||0)-(hard?2:.02)
}
if(!other||abs(a.d)<16){
let ux=rear?clamp(lateral*.5,1.14):side*1.26,uz=rear?Math.sign(long)*2.46:clamp(long*.5,2.28)
contact(b.u+ux*b.c+uz*b.t,b.d+ux*b.t-uz*b.c,side,abs(long),hard)}
}


let faults=0,checks=0,peakJump=0
function race(dt){
animateCar(player,v,dt)
let occupied=[envelope(0,x,car.rotation.y)]
for(let o of racers){
o.kick=clamp((o.kick||0)*exp(-dt*1.7),16);o.shove=(o.shove||0)*exp(-dt*4);o.d=(o.d+dt*(o.speed+o.kick+2*sin(.75*time+o.start))+L)%L
o.rel=(o.d-s+L+60)%L-60;o.root.visible=o.rel<175&&o.rel> -13
}
for(let o of racers.filter(o=>o.root.visible).sort((a,b)=>b.rel-a.rel)){
let i=racers.indexOf(o),d=o.rel,old=o.lane??o.l,desired=o.l+.56*sin(i*3+time*1.48)+.45*sin(o.d*.065)
for(let [j,a] of obstacles.entries()){let t=exp(-(((o.d-a+4)/24)**2));desired=desired*(1-t)+(j%2?-1:1)*(2.67+i%3*1.28)*t}
for(let b of occupied){
let gap=b.d-d
if((b.car||auto)&&gap> -5&&gap<14&&abs(desired-b.lane)<3.35){
let side=old>=b.lane?1:-1
if(abs(b.lane+side*3.5)>5.87)side=-side
let f=Math.min(1,(14-gap)/6)
desired=desired*(1-f)+(b.lane+side*3.52)*f
}}
let aim=clamp(old+clamp(desired-old,dt*5)+o.shove*dt,5.81),placed
let proposed=envelope(d,aim)
for(let b of occupied)if(intersects(proposed,b,.018))impact(proposed,b,o,dt)
for(let j=0;j<90&&!placed;j++){
let offset=j*.28
let center=d-offset
if(d>0&&d<8&&j%2===1)center=d+offset
for(let h=0;h<=8;h++){
let l=aim+Math.ceil(h/2)*(h%2?1:-1)*.116
let edge=railBounds(s+center,yaw(s+center));l=Math.max(edge.left,Math.min(edge.right,l))
let a=envelope(center,l)
if(occupied.some(b=>intersects(a,b,.015)))continue
if(obstacles.some((z,n)=>abs((s+center+L)%L-z)<3.08&&abs(l-(n%2?3:-3))<4.92))continue
placed=a;break
}}
if(!placed){faults++;o.root.visible=false;continue}
for(let b of occupied){checks++;if(intersects(placed,b))faults++}
placed.car=o;occupied.push(placed);let lim=railBounds(s+placed.d,yaw(s+placed.d));if(placed.lane>lim.right+.001||placed.lane<lim.left-.001)wallErrors++
o.lane=placed.lane;o.d=(s+placed.d+L)%L
peakJump=Math.max(peakJump,abs(o.lane-old))
o.root.position.set(placed.u,0,-s-placed.d);o.root.rotation.y=yaw(o.d)
o.root.visible=placed.d> -6.5&&(placed.d> -3.4||abs(o.lane-x)>3.2)
animateCar(o,o.speed,dt)
}
}

﻿const capture=new T.WebGLRenderTarget(innerWidth,innerHeight,{samples:location.search==="?test"?2:0}),post=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
let lens=new T.ShaderMaterial({uniforms:{src:{value:capture.texture},power:{value:0}},vertexShader:`varying vec2 U;void main(){U=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`
uniform sampler2D src;uniform float power;varying vec2 U;
void main(){
vec2 dir=U-vec2(.5,.48);float border=smoothstep(.26,.67,length(dir));vec2 span=dir*border*power*.021;
vec3 col=texture2D(src,U).rgb*3.;vec3 bloom=vec3(0.);
for(int j=1;j<=6;j++){
vec2 p=U-span*float(j)/6.;vec3 c=texture2D(src,p).rgb;col+=c;
vec3 l=texture2D(src,U+.0035*vec2(cos(float(j)*1.047),sin(float(j)*1.047))).rgb;
bloom+=max(vec3(0.),l-.52);
}
gl_FragColor=vec4(col/9.+bloom*.027,1.);
#include <colorspace_fragment>
}`})
post.add(new T.Mesh(new T.PlaneGeometry(2,2),lens))
﻿let fx=true,scale=1,frameAvg=16,slow=0
const toggle=document.querySelector('#grade')
function flip(){fx=!fx;toggle.setAttribute('aria-pressed',String(fx));toggle.textContent='P · Effects '+(fx?'On':'Off');document.body.classList.toggle('grading',fx)}
toggle.onclick=()=>{flip();toggle.blur()}
addEventListener('keydown',e=>{if(e.code==='KeyP'&&!e.repeat)flip()})
const bright=new T.WebGLRenderTarget(320,180,{depthBuffer:false}),blur=new T.WebGLRenderTarget(320,180,{depthBuffer:false})
const quadScene=new T.Scene(),shader=(uniforms,fragmentShader)=>new T.ShaderMaterial({uniforms,vertexShader:lens.vertexShader,fragmentShader})
let down=shader({src:{value:capture.texture},px:{value:new T.Vector2()}},`
varying vec2 U;uniform sampler2D src;uniform vec2 px;
void main(){vec3 v=vec3(0.);for(int i=0;i<4;i++){
vec2 p=U+px*vec2(i%2==0?1.:-1.,i<2?1.:-1.);
vec3 a=texture2D(src,p).rgb;v+=a*smoothstep(.31,.92,max(a.r,max(a.g,a.b)));}
gl_FragColor=vec4(v*.25,1.);}`)
let diffusion=shader({src:{value:bright.texture},px:{value:new T.Vector2()}},`
varying vec2 U;uniform sampler2D src;uniform vec2 px;
void main(){vec3 total=vec3(0.);for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
total+=texture2D(src,U+vec2(float(i),float(j))*px).rgb*exp(-.29*float(i*i+j*j));}
gl_FragColor=vec4(total*.101,1.);}`)
let grade=shader({src:{value:capture.texture},soft:{value:blur.texture},power:{value:0},clock:{value:0}},`
varying vec2 U;uniform sampler2D src,soft;uniform float power,clock;
vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
vec2 uv=U-vec2(.5,.48);
float rim=smoothstep(.235,.64,length(uv));
float mask=1.-smoothstep(.105,.196,abs(uv.x));
vec2 ray=uv*power*rim*(1.-mask*.96)*.045;
vec3 a=texture2D(src,U).rgb*3.;
for(int j=1;j<=7;j++)a+=texture2D(src,U-ray*float(j)/7.).rgb;
a*=.1;
vec3 light=texture2D(soft,U).rgb;
a+=light*.21;
float l=dot(a,vec3(.2126,.7152,.0722));
a*=mix(vec3(.81,1.02,1.16),vec3(1.08,.95,.93),smoothstep(.055,.59,l));
a+=vec3(.006,.013,.021)*(1.-smoothstep(.025,.20,l));
vec3 toned=film(a*1.14);
toned=mix(toned,toned*vec3(1.042,.984,1.024),smoothstep(.1,.42,a.r-a.g));
float grain=fract(52.982*fract(dot(gl_FragCoord.xy+mod(clock,8.),vec2(.06711,.005837))))-.5;
toned=toned*(1.-.39*smoothstep(.16,.725,length(uv)))+grain*.003;
gl_FragColor=vec4(max(toned,vec3(.0006)),1.);
#include <colorspace_fragment>
}`)
let fullscreen=new T.Mesh(new T.PlaneGeometry(2,2),grade);quadScene.add(fullscreen)
function pass(material,target){fullscreen.material=material;R.setRenderTarget(target);R.render(quadScene,flat)}
function finish(){
let w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
if(capture.width!==w||capture.height!==h)capture.setSize(w,h)
lens.uniforms.power.value=Math.min(1.25,Math.max(0,(v-12)/42))
R.setRenderTarget(capture);R.render(S,C);lastStats={calls:R.info.render.calls,tri:R.info.render.triangles,fx,scale}
if(!fx){R.setRenderTarget(null);R.render(post,flat);return}
bright.setSize(Math.ceil(w/4),Math.ceil(h/4));blur.setSize(bright.width,bright.height)
down.uniforms.px.value.set(1/w,1/h);diffusion.uniforms.px.value.set(1.23/bright.width,1.23/bright.height)
grade.uniforms.clock.value=time;grade.uniforms.power.value=lens.uniforms.power.value
pass(down,bright);pass(diffusion,blur);pass(grade,null)
}
let lastStats={}

let rain=new Float32Array(1900*6),rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(rain,3))
let drops=add(new T.LineSegments(rg,new T.LineBasicMaterial({color:0xc3dfff,transparent:true,opacity:.22,depthWrite:false})));drops.frustumCulled=false
let particles=Array.from({length:1900},()=>[r(),r(),r()])
let s=0,v=51,x=0,vx=0,auto=true,time=0,keys={},drift=0,camX=0,ang=0,sound
function audio(){
if(sound)return
let a=new AudioContext(),o=a.createOscillator(),gain=a.createGain(),buf=a.createBuffer(1,a.sampleRate*2,a.sampleRate)
buf.getChannelData(0).forEach((_,i,b)=>b[i]=r()*2-1)
o.type='triangle';o.connect(gain).connect(a.destination);o.start()
let n=a.createBufferSource();n.buffer=buf;n.loop=true;n.start()
function noise(freq,q,vol){let f=a.createBiquadFilter(),g=a.createGain();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.value=vol;n.connect(f).connect(g).connect(a.destination);return g}
noise(3200,.5,.067);let skid=noise(1200,6,0)
let scrape=noise(2200,2.2,0),metal=noise(580,3,0),lastHit=-1
crashSound=(hard,power)=>{
if(time-lastHit<.033&&time>lastHit)return
lastHit=time
for(let [n,volume] of [[scrape,hard?.48:.22],[metal,hard?.73:.086]]){
n.gain.cancelScheduledValues(a.currentTime);n.gain.setValueAtTime(volume,a.currentTime);n.gain.exponentialRampToValueAtTime(.0001,a.currentTime+(hard?.32:.14))}}
sound=()=>{o.frequency.setTargetAtTime(47+v*1.8+v%14*3,a.currentTime,.07);gain.gain.value=.04+v*.001;skid.gain.value=abs(drift)*.55}
}
onpointerdown=audio
onkeydown=e=>{audio();if(e.repeat)return;keys[e.code]=true
if(e.code==='KeyR'){s=x=vx=drift=camX=ang=impulse=drag=shake=0;fragments=[];railTime=-1;time=0;racers.forEach(o=>{o.shove=o.kick=0;o.hit=-1;o.d=o.start;o.lane=o.l;o.prevLane=o.l});v=auto?51:0}
else if(e.code==='KeyC')auto=!auto
else if(/^(Arrow|Key[WASD]|Space)/.test(e.code))auto=false}
onkeyup=e=>keys[e.code]=false;onblur=()=>keys={}
let clamp=(x,m)=>Math.max(-m,Math.min(x,m))
function step(dt,start,physicsOnly=false){
if(start!==undefined){s=start;camX=x;ang=yaw(s)}
time+=dt
let steer=+(keys.ArrowRight||keys.KeyD||0)-(keys.ArrowLeft||keys.KeyA||0),slide=keys.Space&&v>6
if(auto){
v=51+drag+6*sin(s*.018)+13*exp(-(((s-611)/40)**2));let target=1.35*sin(s*.027)
obstacles.forEach((a,i)=>target+=(i%2?-4:4)*exp(-(((s-a+5)/26)**2)))
vx=(target-x)*4
}else{
v=Math.max(0,Math.min(78,v+dt*((keys.KeyW||keys.ArrowUp?14:-3)-(keys.KeyS||keys.ArrowDown?29:0)-(slide?8:0)-v*.062)))
vx+=(steer*Math.min(v*.65,8+v*.078)-vx)*(1-exp(-dt*(slide?2.6:8)))
}
drift+=((slide?steer*.53:vx*.016)-drift)*(1-exp(-dt*5))
let probe=s>980?library.clark_bay_beach_night_1k:s>610?library.night_bridge_1k:s>390?library.narrow_moonlit_road_1k:studio
for(let a of [player,...racers]){a.m.envMap=probe;a.windows.envMap=probe}
let prev=s;s+=v*dt;x+=(vx+impulse)*dt;impulse*=exp(-dt*4);drag*=exp(-dt*2)
edge(dt)
obstacles.forEach((a,i)=>{if(prev<a-2&&s>=a-2&&abs(x-(i%2?3:-3))<4.55){v*=.3;x=i%2?-1.7:1.7;vx=0}})
if(s>=L){s-=L;prev-=L}
for(let p of chunks){let d=(p.userData.s-s+L+160)%L-160;p.position.z=p.userData.s-s-d;p.visible=(!p.userData.statue||d<87)&&d<(p.userData.dense?108:p.userData.detail?190:545)&&d> (p.userData.dense?-20:p.userData.detail?-40:-130)}
car.position.set(X(s)+x,0,-s);car.rotation.y=yaw(s)-drift;body.rotation.z=-vx*.005
race(dt,prev);drawSparks(dt);if(physicsOnly)return;crowdClock.value=time;for(let [f,k] of flags)f.rotation.z=k*(.48+.41*sin(time*5+f.position.z))
let follow=1-exp(-dt*9)
ang+=(yaw(s)-ang)*follow;camX+=(x-camX)*(1-exp(-dt*10))
let bend=yaw(s+19)-yaw(s),back=C.aspect<.85?10.7:7.62,roll=clamp(-bend*.073-vx*.0015,.048)
C.position.set(X(s)+camX+back*sin(ang)+.36*cos(time*.85),3.38+shake*sin(time*150)+.043*sin(time*2.1),-s+back*cos(ang))
let focus=new V(X(s)+x-9*sin(ang)-bend*1.18,1.16,-s-9*cos(ang))
C.lookAt(focus);C.rotateZ(roll+shake*.13*cos(time*91));C.fov+=((C.aspect<.85?59:48)+v*.131-C.fov)*(1-exp(-dt*3));if(dt===0)C.fov=(C.aspect<.85?59:48)+v*.131;C.updateProjectionMatrix()
if(location.search==='?test'&&window.detail){
let k=window.detail
C.position.set(-k*1.3,2.04,1.3);C.lookAt(10*k,3.55,-8);C.fov=56;C.updateProjectionMatrix()
}
if(window.quarter){C.position.set(4.32,1.38,4.49);C.lookAt(.035,.629,.29);C.fov=36;C.updateProjectionMatrix()}
sky.position.copy(C.position);ground.position.z=-s
for(let i=0;i<particles.length;i++){
let [a,b,c]=particles[i],j=i*6,spray=i<610,t=(b+time*(spray?2.1:1.6))%1
let u=spray?(i%2?1:-1)*(.97+a*t*.99):a*30-15,y=spray?c*t*1.16:(s>412&&s<610?-20:12)*(1-t),z=spray?1.69+t*4.9:8-c*31
rain.set([u,y,z,u+(spray?u*.064:.075),y+(spray?.058:.18+a*.19),z-(spray?.12:v*.009)],j)}
drops.material.opacity=s>412&&s<610?.105:.29;drops.position.copy(car.position);drops.rotation.y=car.rotation.y;rg.attributes.position.needsUpdate=true
keyLight.position.set(X(s)+4.8,5,-s+((s+6)%17)-7);keyLight.intensity=22+10*cos(s*.088)
rimLight.position.set(X(s)-5.2,3.2,-s+((s+12)%21)-10)
let U=wet.uniforms;U.effects??={value:0};U.effects.value=fx?1:0;S.fog.density=fx?.0038:.0024;S.fog.color.set(fx?0x2e4963:0x334972);U.size.value.set(Math.round(innerWidth*scale),Math.round(innerHeight*scale));U.pos.value.copy(car.position);U.angle.value=car.rotation.y;U.time.value=time
M.copy(C);M.position.y*=-1;M.lookAt(focus.x,-focus.y,focus.z);M.rotateZ(-roll);if(location.search==="?test"&&window.detail)M.lookAt(10*window.detail,-3.55,-8)
if(window.quarter)M.lookAt(.035,-.629,.29);ground.visible=drops.visible=car.visible=false;R.setRenderTarget(rt);R.render(S,M);R.setRenderTarget(null);ground.visible=drops.visible=car.visible=true;finish()
document.querySelector('#speed').textContent=String(Math.round(v*3.6)).padStart(3,'0')
document.querySelector('#mode').textContent=auto?'◆ AUTO DRIVE  /  Steer to take over':slide?'◆ DRIFT':'◆ MANUAL'
document.querySelector('#bar').style.width=(35+v)+'%'
sound?.()
}
document.querySelector('#loading')?.remove()
R.domElement.setAttribute('aria-label','Night race in Singapore. Use WASD or arrow keys to drive, Space to drift, R to reset and C for automatic driving.')
window.step=step;window.state=()=>({s,v,x,drift,auto,railHits,sideHits,rearHits,wallErrors,faults,checks,peakJump,...lastStats})
let keyLight=add(new T.PointLight(0x8fcfff,32,16,2)),rimLight=add(new T.PointLight(0xff9756,26,13,2))
let last=performance.now()
function frame(now){frameAvg=.95*frameAvg+.05*Math.min(60,now-last);if(frameAvg>24&&++slow>50&&scale>.72){scale=Math.max(.72,scale-.14);slow=0}step(Math.max(0,Math.min((now-last)/1000,.07)));last=now;requestAnimationFrame(frame)}
if(location.search!=='?test')frame(last)











