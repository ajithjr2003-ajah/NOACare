'use strict';
function indiaWallClock(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const v=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 return `${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}:${v.second}`;
}
module.exports={indiaWallClock};
