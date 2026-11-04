// Account verification takes place on the separate, same-origin private workspace.
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-noor-connect]');
 if(!button||event.defaultPrevented)return;
 event.preventDefault();window.location.assign('/connect/');
});
