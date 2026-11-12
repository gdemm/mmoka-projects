const rnd=n=>{const a=new Uint8Array(n);crypto.getRandomValues(a);return a;};
export function randomBytes(n){const a=rnd(n);return{toString(enc){return enc==='hex'?[...a].map(b=>b.toString(16).padStart(2,'0')).join(''):String.fromCharCode(...a);}};}
export function randomInt(min,max){if(max===undefined){max=min;min=0;}const range=max-min;const buf=new Uint32Array(1);crypto.getRandomValues(buf);return min+(buf[0]%range);}
