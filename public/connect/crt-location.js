// The foot and crop positions are fractions of the original photograph.
const locations = [
  { name:'booth', size:[1086,724], foot:[.48,.78], crop:[.58,.52], width:.34, yaw:-.35, sky:0x9bb4b3, ground:0x393933, sun:0xffc390, light:[-3,3,-2], exposure:.47 },
  { name:'river', size:[1182,666], foot:[.68,.91], crop:[.62,.64], width:.35, yaw:.27, sky:0xc4c9bd, ground:0x514d32, sun:0xffdb9f, light:[-3,2,-4], exposure:.66 },
  { name:'meadow', size:[1024,768], foot:[.35,.84], crop:[.4,.61], width:.33, yaw:-.31, sky:0xabbac2, ground:0x42492a, sun:0xffc580, light:[3,2,-3], exposure:.54 },
  { name:'reed', size:[1024,768], foot:[.34,.87], crop:[.42,.61], width:.34, yaw:-.23, sky:0xc6cabe, ground:0x4a4c2b, sun:0xffd397, light:[4,2,-4], exposure:.6 },
  { name:'lake', size:[1182,665], foot:[.34,.934], crop:[.39,.78], width:.32, yaw:.31, sky:0xc4d8e7, ground:0x69655a, sun:0xffebcc, light:[-4,5,2], exposure:.82 }
];

export function nextLocation(win) {
  // Only the scenery index is remembered for the next visit in this tab.
  let index=0;
  try {
    const next=Number(win.sessionStorage.getItem('noor.connect.nextScene'));
    if(Number.isInteger(next)&&next>=0&&next<locations.length)index=next;
    win.sessionStorage.setItem('noor.connect.nextScene',String((index+1)%locations.length));
  } catch {}
  return locations[index];
}

export function frameLocation(location,w,h) {
  const scale=Math.max(w/location.size[0],h/location.size[1]);
  const imageW=location.size[0]*scale,imageH=location.size[1]*scale;
  const width=Math.min(h*.48,imageH*location.width,w*.65);
  const footX=imageW*location.foot[0]+(w-imageW)*location.crop[0];
  const footY=imageH*location.foot[1]+(h-imageH)*location.crop[1];
  return {
    width,
    x:Math.max(width*.6,Math.min(w-width*.6,footX)),
    y:Math.max(width*.95+20,Math.min(h*.95,footY))
  };
}
