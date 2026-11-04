import {bootPresentation} from './boot.js';
import {readDisplayMode,navigateDisplayMode} from './display-mode.js';
if(readDisplayMode()==='static')navigateDisplayMode('static');else await bootPresentation('dynamic');
