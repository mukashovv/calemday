// Theme and language switchers. Add a theme by adding an entry to THEMES (+ its stylesheet link in index.html).
import {lang,setLang,t} from './i18n.js';
import {themeAllowed,themeTier} from './plan.js';
export const THEME_KEY='calemday.theme';
export const THEMES={
  calm:{label:'Сине-сиреневая тема',sheets:['theme-calm'],color:'#f1f4fc',wordmark:'./assets/calemday-navy.svg',symbol:'./assets/calemday-symbol-navy.svg',preview:'./assets/landing-preview.jpg'},
  green:{label:'Зелёная тема',sheets:[],color:'#f5f7f3',wordmark:'./assets/calemday-primary.svg',symbol:'./assets/calemday-symbol.svg',preview:'./assets/landing-demo.jpg'},
  light:{label:'Светлая тема',sheets:['theme-calm','theme-light'],color:'#ffffff',wordmark:'./assets/calemday-mono.svg',symbol:'./assets/calemday-symbol-mono.svg',preview:'./assets/landing-preview.jpg'},
  dark:{label:'Тёмная тема',sheets:['theme-calm','theme-dark'],color:'#11151f',wordmark:'./assets/calemday-dark.svg',symbol:'./assets/calemday-symbol-dark.svg',preview:'./assets/landing-preview.jpg'},
  // Calemday + SuperTable themes.
  cloud:{label:'Облачная тема',sheets:['theme-calm','theme-cloud'],color:'#f3f0ea',wordmark:'./assets/calemday-black.svg',symbol:'./assets/calemday-symbol-mono.svg',preview:'./assets/landing-preview.jpg'},
  matcha:{label:'Тема матча',sheets:['theme-calm','theme-matcha'],color:'#eef4ec',wordmark:'./assets/calemday-primary.svg',symbol:'./assets/calemday-symbol.svg',preview:'./assets/landing-demo.jpg'},
  glacier:{label:'Ледяная тема',sheets:['theme-calm','theme-glacier'],color:'#ecf4f9',wordmark:'./assets/calemday-navy.svg',symbol:'./assets/calemday-symbol-navy.svg',preview:'./assets/landing-preview.jpg'},
  aurora:{label:'Тема «Аврора»',sheets:['theme-calm','theme-dark','theme-aurora'],color:'#0b1220',wordmark:'./assets/calemday-dark.svg',symbol:'./assets/calemday-symbol-dark.svg',preview:'./assets/landing-preview.jpg'},
};
export function theme(){try{const v=localStorage.getItem(THEME_KEY);return v in THEMES?v:'calm';}catch{return 'calm';}}
// A theme the current plan does not open falls back to calm; the saved choice is kept for when it opens.
export function applyTheme(name=theme()){
  if(!themeAllowed(name))name='calm';
  const def=THEMES[name];
  for(const link of document.querySelectorAll('link[data-theme-sheet]'))link.disabled=!def.sheets.includes(link.id);
  document.documentElement.dataset.theme=name;
  for(const img of document.querySelectorAll('[data-logo]'))img.src=def[img.dataset.logo];
  const icon=document.querySelector('link[rel=icon]');if(icon)icon.href=def.symbol;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',def.color);
  for(const b of document.querySelectorAll('[data-theme-choice]'))b.setAttribute('aria-checked',String(b.dataset.themeChoice===name));
}
export function setTheme(name){if(!themeAllowed(name)){dispatchEvent(new CustomEvent('calemday:upsell',{detail:{tier:themeTier(name),reason:'theme'}}));return;}try{localStorage.setItem(THEME_KEY,name);}catch{}applyTheme(name);}
// [data-lang-slot] gets an EN/RU button; [data-theme-slot] gets "Choose your theme" and one colour dot per theme.
export function mountPrefs(){
  for(const slot of document.querySelectorAll('[data-lang-slot]'))slot.innerHTML=`<button type="button" class="pref-lang" data-lang-toggle aria-label="${t(lang==='ru'?'Сменить язык на английский':'Сменить язык на русский')}">${lang==='ru'?'EN':'RU'}</button>`;
  const dots=Object.entries(THEMES).map(([id,d])=>`<button type="button" role="radio" class="theme-dot dot-${id}${themeAllowed(id)?'':' locked'}" data-theme-choice="${id}" aria-label="${t(d.label)}" title="${t(d.label)}"></button>`).join('');
  for(const slot of document.querySelectorAll('[data-theme-slot]'))slot.innerHTML=`<div class="theme-picker" role="radiogroup" aria-label="${t('Выбрать тему')}"><span class="theme-picker-label">${t('Выбрать тему')}</span>${dots}</div>`;
  document.querySelectorAll('[data-lang-toggle]').forEach(b=>b.onclick=()=>setLang(lang==='ru'?'en':'ru'));
  document.querySelectorAll('[data-theme-choice]').forEach(b=>b.onclick=()=>setTheme(b.dataset.themeChoice));
  applyTheme();
}
addEventListener('calemday:plan',()=>{if(globalThis.document)mountPrefs();});
