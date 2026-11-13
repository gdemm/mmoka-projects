import list from './prefetch.json';
// Warm the HTTP cache with the map, towers and shared effects while the player sits in the lobby,
// so pressing Start doesn't wait on ~60MB of downloads.
function run(){
  if(navigator.connection&&navigator.connection.saveData)return;
  let i=0;const next=()=>{if(i>=list.length)return;const u=list[i++];fetch(u,{priority:'low'}).then(r=>r.arrayBuffer()).catch(()=>{}).finally(next);};
  for(let k=0;k<4;k++)next();
}
if(document.readyState==='complete')setTimeout(run,1500);else addEventListener('load',()=>setTimeout(run,1500));
