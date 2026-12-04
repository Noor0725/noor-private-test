import {themeForRoute} from './page-theme-config.js';
import {themePreferences} from './theme-preferences.js';
import {readDisplayMode} from './display-mode.js';
let mountedStyle=document.documentElement.dataset.shellStyle||'';
export function applyPageTheme(route) {
  const theme=themePreferences.theme(route);
  if(readDisplayMode()==='dynamic'){document.title=`NOOR · ${theme.label}`;return theme;}
  document.documentElement.dataset.layout=themeForRoute(route).id;
  if(theme.id!==mountedStyle){
    const template=document.getElementById('shell-'+theme.id);
    const shell=template.content;
    // Clone every portrait/caption node without touching shared navigation or workflow state.
    document.querySelector('.identity').replaceChildren(...shell.querySelector('.identity').cloneNode(true).childNodes);
    document.querySelector('.hero').replaceChildren(...shell.querySelector('.hero').cloneNode(true).childNodes);
    document.getElementById('page-backdrop').replaceChildren(...shell.querySelector('.theme-backdrop').cloneNode(true).childNodes);
    document.getElementById('page-backdrop').hidden=theme.id==='black';
    document.documentElement.dataset.style=theme.id;
    document.querySelector('meta[name="color-scheme"]').content=theme.id==='paradise'?'light':'dark';
    document.querySelectorAll('.nav-item').forEach(button=>{
      const icon=button.querySelector('.nav-icon');
      icon.textContent='';
    });
    mountedStyle=theme.id;
  }
  document.title=`NOOR · ${theme.label} · ${theme.name}`;
  document.getElementById('page-theme-label').textContent=theme.name;
  const chapter=document.querySelector('.hero .chapter');
  if(chapter){chapter.querySelector('small').textContent=theme.chapter?'CHAPTER '+theme.chapter:'PREFERENCES';chapter.querySelector('strong').textContent=theme.label;}
  return theme;
}
