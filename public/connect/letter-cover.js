import {coverGestures} from './letter-gesture.js';
import {installLetterBack} from '../js/letter-navigation.js';
// Let the full-resolution photograph use the connection first. Opening the
// envelope during the download starts the inbox immediately and keeps the click.
const entry=document.querySelector('script[data-letter-app]').dataset.letterApp;
const photo=document.querySelector('.envelope-photo');
const trigger=document.getElementById('open-letter');
installLetterBack(document);
const stopGestures=coverGestures(trigger);
let loading=false,requested=trigger.hasAttribute('data-open-requested'),failed=false;
trigger.dataset.openHandler='';
trigger.removeAttribute('data-open-requested');

function openDirectly(){
 const target=new URL(location.href);
 target.searchParams.delete('cover');
 target.searchParams.set('screen','1');
 location.replace(target);
}

async function loadInbox(){
 if(loading)return;
 loading=true;
 const style=document.querySelector('link[data-paper-css]');
 const styled=style?new Promise(resolve=>{
  style.addEventListener('load',resolve,{once:true});
  style.addEventListener('error',resolve,{once:true});
  style.href=style.dataset.paperCss;
 }):Promise.resolve();
 try{await Promise.all([styled,import(entry)]);}
 catch{
  failed=true;
  if(requested)openDirectly();
  return;
 }
 stopGestures();
 trigger.removeEventListener('click',onOpen);
 trigger.removeAttribute('aria-busy');
 if(requested)trigger.click();
}

function onOpen(event){
 event.stopImmediatePropagation();
 requested=true;
 trigger.setAttribute('aria-busy','true');
 if(failed)openDirectly();
 else loadInbox();
}

trigger.addEventListener('click',onOpen);
if(requested||photo.complete||location.hash)loadInbox();
else{
 photo.addEventListener('load',loadInbox,{once:true});
 photo.addEventListener('error',loadInbox,{once:true});
}
