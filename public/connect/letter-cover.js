// Let the full-resolution photograph use the connection first. Opening the
// envelope during the download starts the inbox immediately and keeps the click.
const entry=document.querySelector('script[data-letter-app]').dataset.letterApp;
const photo=document.querySelector('.envelope-photo');
const trigger=document.getElementById('open-letter');
let loading=false,requested=false,failed=false;

function openDirectly(){
 const target=new URL(location.href);
 target.searchParams.delete('cover');
 target.searchParams.set('screen','1');
 location.replace(target);
}

async function loadInbox(){
 if(loading)return;
 loading=true;
 try{await import(entry);}
 catch{
  failed=true;
  if(requested)openDirectly();
  return;
 }
 trigger.removeEventListener('click',onOpen);
 trigger.removeAttribute('aria-busy');
 if(requested)trigger.click();
}

function onOpen(){
 requested=true;
 trigger.setAttribute('aria-busy','true');
 if(failed)openDirectly();
 else loadInbox();
}

trigger.addEventListener('click',onOpen);
if(photo.complete||location.hash)loadInbox();
else{
 photo.addEventListener('load',loadInbox,{once:true});
 photo.addEventListener('error',loadInbox,{once:true});
}
