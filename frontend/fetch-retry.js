// Mobile networks / VPNs drop big asset downloads ("Failed to fetch"). Retry same-origin GETs on network errors and 5xx before giving up.
const nativeFetch=globalThis.fetch.bind(globalThis);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
globalThis.fetch=async function(input,init){
 const url=typeof input==='string'?input:input instanceof URL?input.href:input?.url||'';
 const method=(init?.method||input?.method||'GET').toUpperCase();
 let same=false;try{same=new URL(url,location.href).origin===location.origin;}catch(e){}
 if(!same||method!=='GET'||init?.signal)return nativeFetch(input,init);
 let last;
 for(let i=0;i<4;i++){
  try{const r=await nativeFetch(input,init);if(r.status<500||i===3)return r;last=new Error('HTTP '+r.status);}
  catch(e){last=e;}
  await sleep(600*(i+1));
 }
 throw last;
};
