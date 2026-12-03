import { canStand } from './world';
export type Point={x:number;z:number};
// The grid covers the chapel floor and the crypt below the sanctuary (z down to -32).
// The tower is beyond it: statues do not climb.
const STEP=.5,MIN_X=-16,MIN_Z=-32,N=65,NZ=97;
const encode=(x:number,z:number)=>z*N+x;
const decode=(n:number):Point=>({x:MIN_X+(n%N)*STEP,z:MIN_Z+Math.floor(n/N)*STEP});
export function pathfind(from:Point,to:Point,clear:(from:Point,to:Point)=>boolean=()=>true):Point[]{
  function cell(p:Point){return {x:Math.max(0,Math.min(N-1,Math.round((p.x-MIN_X)/STEP))),z:Math.max(0,Math.min(NZ-1,Math.round((p.z-MIN_Z)/STEP)))};}
  function nearest(p:Point,entry=false){const c=cell(p);let best=-1,dist=Infinity;for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){const x=c.x+dx,z=c.z+dz;if(x<0||x>=N||z<0||z>=NZ)continue;const n=encode(x,z),q=decode(n);if(canStand(q.x,q.z,.36)&&clear(q,q)&&(!entry||clear(p,q))){const d=(q.x-p.x)**2+(q.z-p.z)**2;if(d<dist){best=n;dist=d;}}}return best;}
  const start=nearest(from,true),end=nearest(to);if(start<0||end<0)return [];
  const queue=[start],parent=new Int32Array(N*NZ).fill(-1);parent[start]=start;
  for(let head=0;head<queue.length;head++){
    const u=queue[head];if(u===end)break;const x=u%N,z=Math.floor(u/N),p=decode(u);
    for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz;if(nx<0||nx>=N||nz<0||nz>=NZ)continue;const v=encode(nx,nz);if(parent[v]!==-1)continue;const q=decode(v);if(!canStand(q.x,q.z,.36)||!clear(p,q))continue;parent[v]=u;queue.push(v);}
  }
  if(parent[end]===-1)return [];
  const result:Point[]=[];for(let n=end;n!==start;n=parent[n])result.push(decode(n));result.reverse();
  const entry=decode(start);if(Math.hypot(entry.x-from.x,entry.z-from.z)>.08)result.unshift(entry);
  return result;
}
